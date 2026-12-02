const { Doctor, Specialty, User } = require('../models');
const ApiError = require('../utils/ApiError');
const { getBody, parseId } = require('../utils/request');
// проверка и сохранение профиля — общие с редактированием врачом своего профиля
const doctorProfile = require('../services/doctorProfile');

const withSpecialty = [{ model: Specialty, as: 'specialty', attributes: ['id', 'name'] }];

async function findDoctor(req) {
  const doctor = await Doctor.findByPk(parseId(req), { include: withSpecialty });
  if (!doctor) throw new ApiError(404, 'Врач не найден');
  return doctor;
}

const accountView = (user) => (user ? { email: user.email, twoFactorEnabled: user.twoFactorEnabled } : null);
const doctorUser = (doctorId) => User.findOne({ where: { doctorId, role: 'doctor' }, attributes: ['email', 'twoFactorEnabled'] });

// профиль врача и сведения о его входе в кабинет
const fullView = async (doctor) => ({
  ...(await doctorProfile.doctorProfileView(doctor)),
  account: accountView(await doctorUser(doctor.id)),
});

// GET /admin/doctors — все врачи справочника, включая тех, кто не ведёт приём,
// и учётные записи врачей, у которых карточка ещё не заполнена
exports.list = async (req, res) => {
  const [doctors, users] = await Promise.all([
    Doctor.findAll({ include: withSpecialty, order: [['lastName', 'ASC'], ['firstName', 'ASC'], ['id', 'ASC']] }),
    User.findAll({ where: { role: 'doctor' }, attributes: ['id', 'email', 'doctorId', 'twoFactorEnabled'], order: [['email', 'ASC']] }),
  ]);
  const byDoctor = new Map(users.filter((user) => user.doctorId).map((user) => [user.doctorId, user]));
  const known = new Set(doctors.map((doctor) => doctor.id));

  res.json({
    data: await Promise.all(doctors.map(async (doctor) => ({
      ...(await doctorProfile.doctorProfileView(doctor)),
      account: accountView(byDoctor.get(doctor.id)),
    }))),
    unfilled: users.filter((user) => !known.has(user.doctorId)).map((user) => ({ id: user.id, email: user.email })),
  });
};

exports.getById = async (req, res) => {
  res.json(await fullView(await findDoctor(req)));
};

// PUT /admin/doctors/:id — любые данные врача, включая специальность, почту и «ведёт приём»
exports.update = async (req, res) => {
  const doctor = await findDoctor(req);
  const fresh = await doctorProfile.updateDoctorProfile(doctor, getBody(req), { asAdmin: true });
  console.log(`Администратор #${req.user.id} изменил профиль врача #${doctor.id}`);
  res.json(await fullView(fresh));
};

exports.uploadPhoto = async (req, res) => {
  const doctor = await findDoctor(req);
  if (!Buffer.isBuffer(req.body) && req.headers['content-type']) {
    throw new ApiError(415, 'Такой тип файла не поддерживается. Допустимо: JPEG, PNG, WebP');
  }
  await doctorProfile.setDoctorPhoto(doctor, req.body);
  res.json(await fullView(await findDoctor(req)));
};

exports.removePhoto = async (req, res) => {
  const doctor = await findDoctor(req);
  await doctorProfile.removeDoctorPhoto(doctor);
  res.json(await fullView(await findDoctor(req)));
};
