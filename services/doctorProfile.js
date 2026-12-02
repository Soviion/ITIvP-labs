const bcrypt = require('bcrypt');
const { Op, fn, col, where } = require('sequelize');
const { Doctor, Specialty, User, sequelize } = require('../models');
const ApiError = require('../utils/ApiError');
const { normalizePhone } = require('../utils/phone');
const { processAvatar } = require('./avatarImage');

// Профиль врача: то, что видят пациенты (ФИО, специальность, описание, фото), и контакты.
// Одни и те же правила для кабинета врача и для администратора, поэтому проверки живут здесь, а не в контроллерах.

const INCLUDE = [{ model: Specialty, as: 'specialty', attributes: ['id', 'name'] }];
const NAME_RE = /^\p{L}[\p{L}'’ -]*$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIRST_YEAR = 1950;
const ABOUT_MAX = 2000;

const REQUIRED_FOR_NEW = ['lastName', 'firstName', 'specialtyId', 'phone'];

// строки таблиц «Образование» и «Опыт работы»: какие поля, их названия, длина и обязательность
const ROW_LISTS = {
  education: {
    label: 'Образование',
    max: 15,
    columns: {
      year: { label: 'год', max: 4, required: true, year: true },
      title: { label: 'учебное заведение или курс', max: 200, required: true },
      note: { label: 'уточнение', max: 200 },
    },
  },
  career: {
    label: 'Опыт работы',
    max: 15,
    columns: {
      years: { label: 'годы', max: 40, required: true },
      place: { label: 'место работы', max: 200, required: true },
      role: { label: 'должность', max: 200 },
    },
  },
};

const STRING_LISTS = {
  focus: { label: 'Направления работы', max: 12, itemMax: 160 },
  achievements: { label: 'Достижения', max: 12, itemMax: 160 },
  languages: { label: 'Языки', max: 10, itemMax: 40 },
};

const line = (value) => String(value).trim().replace(/\s+/g, ' ');
const isBlank = (value) => value === undefined || value === null || (typeof value === 'string' && !value.trim());

// ---------- представление ----------

function doctorProfileView(doctor) {
  return {
    id: doctor.id,
    lastName: doctor.lastName,
    firstName: doctor.firstName,
    middleName: doctor.middleName ?? null,
    fullName: doctor.fullName,
    specialtyId: doctor.specialtyId,
    specialty: doctor.specialty ? { id: doctor.specialty.id, name: doctor.specialty.name } : null,
    phone: doctor.phone,
    email: doctor.email,
    isActive: doctor.isActive,
    position: doctor.position ?? null,
    startYear: doctor.startYear ?? null,
    quote: doctor.quote ?? null,
    about: doctor.about ?? null,
    education: doctor.education ?? [],
    career: doctor.career ?? [],
    focus: doctor.focus ?? [],
    achievements: doctor.achievements ?? [],
    languages: doctor.languages ?? [],
    photoVersion: doctor.photoVersion ?? null,
  };
}

// Пустой профиль для врача, у аккаунта которого ещё нет карточки в справочнике
const emptyProfile = (email) => ({
  id: null, lastName: '', firstName: '', middleName: null, fullName: '', specialtyId: null, specialty: null,
  phone: '', email, isActive: true, position: null, startYear: null, quote: null, about: null,
  education: [], career: [], focus: [], achievements: [], languages: [], photoVersion: null,
});

async function loadProfileDoctor(id, options = {}) {
  const doctor = await Doctor.findByPk(id, { include: INCLUDE, ...options });
  if (!doctor) throw new ApiError(404, 'Врач не найден');
  return doctor;
}

// ---------- проверка ----------

function checkName(value, field, label, errors, { required }) {
  if (isBlank(value)) {
    if (required) errors.push({ field, message: field === 'lastName' ? 'Укажите фамилию' : 'Укажите имя' });
    return null;
  }
  const text = typeof value === 'string' ? line(value) : '';
  if (text.length < 2 || text.length > 60 || !NAME_RE.test(text)) {
    errors.push({ field, message: `${label}: только буквы, пробел и дефис, от 2 до 60 символов` });
    return null;
  }
  return text;
}

function checkText(value, field, label, max, errors) {
  if (isBlank(value)) return null;
  if (typeof value !== 'string') {
    errors.push({ field, message: `${label}: введите текст` });
    return null;
  }
  const text = line(value);
  if (text.length > max) errors.push({ field, message: `${label}: не больше ${max} символов` });
  return text;
}

// В описании переносы строк сохраняются (абзацы)
function checkAbout(value, errors) {
  if (isBlank(value)) return null;
  if (typeof value !== 'string') {
    errors.push({ field: 'about', message: 'О враче: введите текст' });
    return null;
  }
  const text = value.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length > ABOUT_MAX) errors.push({ field: 'about', message: `О враче: не больше ${ABOUT_MAX} символов` });
  return text;
}

// Пустые строки отбрасываются. Номер в имени поля (education.2.title) — номер строки в присланном списке
function checkRows(value, name, errors) {
  const { label, max, columns } = ROW_LISTS[name];
  if (value === null) return [];
  if (!Array.isArray(value)) {
    errors.push({ field: name, message: `${label}: ожидается список` });
    return [];
  }
  const rows = [];
  value.forEach((item, index) => {
    if (Object.keys(columns).every((key) => isBlank(item?.[key]))) return;
    const row = {};
    Object.entries(columns).forEach(([key, rule]) => {
      const field = `${name}.${index}.${key}`;
      const raw = item?.[key];
      const text = isBlank(raw) ? '' : line(raw);
      if (!text) {
        if (rule.required) errors.push({ field, message: `Укажите ${rule.label}` });
      } else if (rule.year) {
        const year = Number(text);
        if (!/^\d{4}$/.test(text) || year < FIRST_YEAR || year > new Date().getFullYear()) {
          errors.push({ field, message: `Год от ${FIRST_YEAR} до ${new Date().getFullYear()}` });
        }
      } else if (text.length > rule.max) {
        errors.push({ field, message: `Не больше ${rule.max} символов` });
      }
      row[key] = text;
    });
    rows.push(row);
  });
  if (rows.length > max) errors.push({ field: name, message: `${label}: не больше ${max} записей` });
  return rows;
}

// Пустые и повторяющиеся (без учёта регистра) пункты отбрасываются
function checkStrings(value, name, errors) {
  const { label, max, itemMax } = STRING_LISTS[name];
  if (value === null) return [];
  if (!Array.isArray(value)) {
    errors.push({ field: name, message: `${label}: ожидается список` });
    return [];
  }
  const seen = new Set();
  const items = [];
  value.forEach((item, index) => {
    if (isBlank(item)) return;
    if (typeof item !== 'string') {
      errors.push({ field: `${name}.${index}`, message: 'Введите текст' });
      return;
    }
    const text = line(item);
    if (text.length > itemMax) errors.push({ field: `${name}.${index}`, message: `Не больше ${itemMax} символов` });
    if (seen.has(text.toLowerCase())) return;
    seen.add(text.toLowerCase());
    items.push(text);
  });
  if (items.length > max) errors.push({ field: name, message: `${label}: не больше ${max} пунктов` });
  return items;
}

/**
 * Проверяет присланные поля (проверяются и меняются только те, что есть в input) и возвращает готовые значения.
 * creating — создаётся новая карточка: обязательные поля должны присутствовать.
 */
async function validateProfile(input, { asAdmin = false, creating = false } = {}) {
  const errors = [];
  const data = {};
  const has = (field) => input[field] !== undefined || (creating && REQUIRED_FOR_NEW.includes(field));

  if (has('lastName')) data.lastName = checkName(input.lastName, 'lastName', 'Фамилия', errors, { required: true });
  if (has('firstName')) data.firstName = checkName(input.firstName, 'firstName', 'Имя', errors, { required: true });
  if (has('middleName')) data.middleName = checkName(input.middleName, 'middleName', 'Отчество', errors, { required: false });

  if (has('specialtyId')) {
    const id = Number(input.specialtyId);
    if (Number.isInteger(id) && id > 0 && await Specialty.count({ where: { id } })) data.specialtyId = id;
    else errors.push({ field: 'specialtyId', message: 'Выберите специальность из списка' });
  }

  if (has('phone')) {
    const phone = isBlank(input.phone) ? null : normalizePhone(input.phone);
    if (phone) data.phone = phone;
    else errors.push({ field: 'phone', message: 'Телефон в формате +375(44)4444444' });
  }

  if (has('email')) {
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    if (email && email.length <= 120 && EMAIL_RE.test(email)) data.email = email;
    else errors.push({ field: 'email', message: 'Укажите корректную почту' });
  }

  if (has('position')) data.position = checkText(input.position, 'position', 'Должность', 160, errors);
  if (has('quote')) data.quote = checkText(input.quote, 'quote', 'Девиз', 200, errors);
  if (has('about')) data.about = checkAbout(input.about, errors);

  if (has('startYear')) {
    if (isBlank(input.startYear)) {
      data.startYear = null;
    } else {
      const year = Number(input.startYear);
      if (Number.isInteger(year) && year >= FIRST_YEAR && year <= new Date().getFullYear()) data.startYear = year;
      else errors.push({ field: 'startYear', message: `Год от ${FIRST_YEAR} до ${new Date().getFullYear()}` });
    }
  }

  Object.keys(ROW_LISTS).forEach((name) => { if (has(name)) data[name] = checkRows(input[name], name, errors); });
  Object.keys(STRING_LISTS).forEach((name) => { if (has(name)) data[name] = checkStrings(input[name], name, errors); });

  // показывать ли врача пациентам, решает только администратор; от врача это поле не принимается
  if (asAdmin && input.isActive !== undefined) {
    if (typeof input.isActive === 'boolean') data.isActive = input.isActive;
    else errors.push({ field: 'isActive', message: 'Укажите, показывать ли врача пациентам' });
  }

  if (errors.length) throw new ApiError(400, 'Проверьте данные профиля', errors);
  return data;
}

const fieldError = (status, field, message) => new ApiError(status, message, [{ field, message }]);

const emailEquals = (email) => where(fn('lower', col('email')), email);

// ---------- сохранение ----------

/**
 * Изменяет карточку врача. input — любое подмножество полей профиля.
 * asAdmin разрешает менять isActive и не требует пароль при смене почты.
 * Почта врача — это и логин: при смене обновляется учётная запись. Сам врач должен подтвердить смену полем currentPassword.
 */
async function updateDoctorProfile(doctor, input, { asAdmin = false } = {}) {
  const data = await validateProfile(input, { asAdmin });
  const emailChanged = data.email !== undefined && data.email !== String(doctor.email).toLowerCase();
  if (!emailChanged) delete data.email;

  await sequelize.transaction(async (transaction) => {
    if (emailChanged) {
      const account = await User.findOne({ where: { doctorId: doctor.id }, transaction });
      if (await User.count({ where: { email: data.email, ...(account ? { id: { [Op.ne]: account.id } } : {}) }, transaction })) {
        throw fieldError(409, 'email', 'Эта почта уже занята другой учётной записью');
      }
      if (await Doctor.count({ where: { [Op.and]: [emailEquals(data.email), { id: { [Op.ne]: doctor.id } }] }, transaction })) {
        throw fieldError(409, 'email', 'Врач с такой почтой уже есть в справочнике');
      }
      if (account) {
        if (!asAdmin) {
          const password = typeof input.currentPassword === 'string' ? input.currentPassword : '';
          if (!password) throw fieldError(400, 'currentPassword', 'Для смены почты введите текущий пароль');
          if (!(await bcrypt.compare(password, account.passwordHash))) throw fieldError(403, 'currentPassword', 'Текущий пароль указан неверно');
        }
        await account.update({ email: data.email }, { transaction });
      }
    }
    if (Object.keys(data).length) {
      const row = await loadProfileDoctor(doctor.id, { transaction, include: [] });
      await row.update(data, { transaction });
    }
  });

  return loadProfileDoctor(doctor.id);
}

/**
 * Врач, приглашённый по почте, у которого ещё нет карточки: создаёт её из профиля и привязывает к аккаунту.
 * Почта карточки всегда равна логину аккаунта.
 */
async function createDoctorProfile(userId, input) {
  const user = await User.findByPk(userId);
  if (!user || user.role !== 'doctor') throw new ApiError(403, 'Профиль врача заполняет только врач');

  const data = await validateProfile({ ...input, email: undefined }, { creating: true });
  data.email = user.email;

  const id = await sequelize.transaction(async (transaction) => {
    const account = await User.findByPk(user.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (account.doctorId) throw new ApiError(409, 'Профиль уже создан. Обновите страницу');

    // карточку с этой почтой могли завести в справочнике уже после приглашения: тогда привязываем её, а не создаём вторую
    let row = await Doctor.findOne({ where: emailEquals(user.email), transaction });
    if (row) {
      if (await User.count({ where: { doctorId: row.id }, transaction })) {
        throw new ApiError(409, 'Карточка врача с вашей почтой привязана к другой учётной записи. Обратитесь к администратору');
      }
      // незаполненные в форме поля не стирают то, что уже есть в карточке
      const filled = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== null && !(Array.isArray(value) && !value.length)));
      await row.update(filled, { transaction });
    } else {
      row = await Doctor.create(data, { transaction });
    }
    await account.update({ doctorId: row.id }, { transaction });
    return row.id;
  });

  return loadProfileDoctor(id);
}

// ---------- фото ----------

// buffer — присланный файл (JPEG, PNG, WebP); в базу попадает только уменьшенный квадратный JPEG
async function setDoctorPhoto(doctor, buffer) {
  const photo = await processAvatar(buffer);
  await Doctor.update({ photo, photoUpdatedAt: new Date() }, { where: { id: doctor.id } });
  return loadProfileDoctor(doctor.id);
}

async function removeDoctorPhoto(doctor) {
  await Doctor.update({ photo: null, photoUpdatedAt: null }, { where: { id: doctor.id } });
  return loadProfileDoctor(doctor.id);
}

module.exports = {
  doctorProfileView,
  emptyProfile,
  loadProfileDoctor,
  updateDoctorProfile,
  createDoctorProfile,
  setDoctorPhoto,
  removeDoctorPhoto,
};
