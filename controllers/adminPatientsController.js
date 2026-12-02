const bcrypt = require('bcrypt');
const { Op } = require('sequelize');
const { Patient, MedicalRecord, User, sequelize } = require('../models');
const ApiError = require('../utils/ApiError');
const { getBody, parseId } = require('../utils/request');
const { validateName } = require('../utils/patientProfile');
const { normalizePhone } = require('../utils/phone');
const { toDisplayDate } = require('../utils/dates');
const generatePassword = require('../utils/generatePassword');
const { bcryptRounds, client } = require('../config/auth');
const { sendNewPasswordEmail } = require('../services/mailer');
const { mirror, refreshCardPatient } = require('../services/cardSync');

const PAGE_SIZE = 20;
// Всё, что администратор может изменить у пациента. noMiddleName — отметка «нет отчества»
const EDITABLE = ['lastName', 'firstName', 'middleName', 'noMiddleName', 'phone'];

const listInclude = [
  { model: MedicalRecord, as: 'medicalRecord', attributes: ['cardNumber'] },
  { model: User, as: 'user', attributes: ['id', 'email', 'twoFactorEnabled'] },
];

const view = (patient) => ({
  id: patient.id,
  lastName: patient.lastName,
  firstName: patient.firstName,
  middleName: patient.middleName,
  fullName: patient.fullName,
  birthDate: toDisplayDate(patient.birthDate),
  gender: patient.gender,
  phone: patient.phone,
  email: patient.email,
  avatar: {
    kind: patient.avatarKind ?? null,
    preset: patient.avatarPreset ?? null,
    version: patient.avatarUpdatedAt ? new Date(patient.avatarUpdatedAt).getTime() : null,
  },
  cardNumber: patient.medicalRecord?.cardNumber ?? null,
  account: patient.user ? { email: patient.user.email, twoFactorEnabled: patient.user.twoFactorEnabled } : null,
});

async function findPatient(req) {
  const patient = await Patient.findByPk(parseId(req), { include: listInclude });
  if (!patient) throw new ApiError(404, 'Пациент не найден');
  return patient;
}

const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

// Поиск по ФИО (слова в любом порядке), почте, номеру карты или телефону в любом написании
function searchWhere(raw) {
  const query = String(raw ?? '').trim().slice(0, 100);
  if (!query) return {};
  const digits = query.replace(/\D/g, '');
  if (digits.length >= 3 && /^[\d\s()+-]+$/.test(query)) {
    return {
      [Op.or]: [
        sequelize.where(sequelize.fn('regexp_replace', sequelize.col('Patient.phone'), '\\D', '', 'g'), { [Op.like]: `%${digits}%` }),
        { '$medicalRecord.card_number$': { [Op.like]: `%${escapeLike(query)}%` } },
      ],
    };
  }
  return {
    [Op.and]: query.split(/\s+/).map((word) => {
      const like = { [Op.iLike]: `%${escapeLike(word)}%` };
      return {
        [Op.or]: [
          { lastName: like }, { firstName: like }, { middleName: like }, { email: like },
          { '$medicalRecord.card_number$': like }, { '$user.email$': like },
        ],
      };
    }),
  };
}

// GET /admin/patients?search=&page=1
exports.list = async (req, res) => {
  const requested = Math.max(1, Math.floor(Number(req.query.page)) || 1);
  const options = {
    where: searchWhere(req.query.search),
    include: listInclude,
    order: [['lastName', 'ASC'], ['firstName', 'ASC'], ['id', 'ASC']],
    // связи «один к одному»: подзапрос не нужен, а условия по связанным таблицам без него работают
    subQuery: false,
  };
  const total = await Patient.count({ where: options.where, include: listInclude, distinct: true, col: 'id' });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requested, pages);
  const rows = await Patient.findAll({ ...options, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  res.json({ data: rows.map(view), total, page, pages });
};

// PATCH /admin/patients/:id { lastName?, firstName?, middleName?, noMiddleName?, phone? }
exports.update = async (req, res) => {
  const patient = await findPatient(req);
  const body = getBody(req);
  const extra = Object.keys(body).filter((key) => !EDITABLE.includes(key));
  if (extra.length) throw new ApiError(400, 'Администратор может изменить только ФИО и номер телефона');

  const has = (field) => body[field] !== undefined;
  const text = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value);
  const errors = [];
  const changes = {};

  if (has('lastName')) changes.lastName = validateName(text(body.lastName), 'фамилию', errors, 'lastName');
  if (has('firstName')) changes.firstName = validateName(text(body.firstName), 'имя', errors, 'firstName');
  if (body.noMiddleName === true) changes.middleName = null;
  else if (has('middleName')) changes.middleName = validateName(text(body.middleName), 'отчество или отметьте, что его нет', errors, 'middleName');

  // номер проверяется, только если его меняют: старые записи в другом написании не мешают исправить фамилию
  if (has('phone') && body.phone !== patient.phone) {
    const phone = normalizePhone(body.phone);
    if (!phone) errors.push({ field: 'phone', message: 'Телефон в формате +375(44)4444444' });
    // по телефону можно войти в кабинет, поэтому у двух учётных записей он не может совпадать
    else if (patient.userId && await Patient.count({ where: { phone, userId: { [Op.ne]: null }, id: { [Op.ne]: patient.id } } })) {
      errors.push({ field: 'phone', message: 'Этот номер уже привязан к другому аккаунту' });
    } else changes.phone = phone;
  }

  if (errors.length) throw new ApiError(400, 'Проверьте данные пациента', errors);
  if (!Object.keys(changes).length) return res.json(view(patient));

  await patient.update(changes, { fields: Object.keys(changes) });
  await mirror('ФИО и телефон пациента', () => refreshCardPatient(patient.id)); // в личном деле врача тоже новые данные
  console.log(`Администратор #${req.user.id} изменил пациента #${patient.id}: ${Object.keys(changes).join(', ')}`);
  return res.json(view(await findPatient(req)));
};

// POST /admin/patients/:id/reset-password — новый пароль уходит пациенту на почту, администратор его не видит
exports.resetPassword = async (req, res) => {
  const patient = await findPatient(req);
  const user = patient.userId ? await User.findByPk(patient.userId) : null;
  if (!user) throw new ApiError(409, 'У пациента нет личного кабинета: пароль сбрасывать не у чего');
  // страховка: через карточку пациента нельзя сменить пароль сотруднику, врачу или администратору
  if (user.role !== 'patient') throw new ApiError(403, 'Пароль этой учётной записи отсюда сбросить нельзя');

  const password = generatePassword({ email: user.email });
  const passwordHash = await bcrypt.hash(password, bcryptRounds);

  // сначала письмо: если оно не ушло, старый пароль остаётся рабочим и пациент не теряет доступ
  try {
    await sendNewPasswordEmail(user.email, password, `${client.origins[0]}/#login`);
  } catch (err) {
    console.error(`Письмо с новым паролем не отправлено: ${err.message}`);
    throw new ApiError(502, 'Письмо не отправилось, поэтому пароль не изменён');
  }
  // tokenVersion завершает все открытые сессии пациента
  await user.update({ passwordHash, tokenVersion: user.tokenVersion + 1 });
  console.log(`Администратор #${req.user.id} сбросил пароль пациента #${patient.id}`);

  res.json({ message: `Новый пароль отправлен на ${user.email}`, email: user.email });
};
