const ApiError = require('../utils/ApiError');
const { getBody } = require('../utils/request');
const profiles = require('../services/doctorProfile');

// Свой профиль врача в кабинете. Врач берётся только из токена (req.doctor, middleware/doctor): чужой профиль отсюда не изменить

const send = (res, doctor, status = 200) => res.status(status).json({ profile: profiles.doctorProfileView(doctor) });

function assertNotAdmin(req) {
  if (req.doctor.isAdmin) throw new ApiError(403, 'Для администратора профиль врача не ведётся');
}

// Фото можно добавить только к существующей карточке
function ownCard(req) {
  assertNotAdmin(req);
  if (!req.doctor.id) throw new ApiError(409, 'Сначала сохраните профиль, потом добавьте фото');
  return req.doctor;
}

// GET /doctor/profile → { profile, isAdmin }. У врача без карточки profile.id = null, у администратора profile = null
exports.getProfile = async (req, res) => {
  const { doctor } = req;
  if (doctor.isAdmin) return res.json({ profile: null, isAdmin: true });
  if (!doctor.id) return res.json({ profile: profiles.emptyProfile(doctor.email), isAdmin: false });
  return res.json({ profile: profiles.doctorProfileView(await profiles.loadProfileDoctor(doctor.id)), isAdmin: false });
};

// PUT /doctor/profile — поля профиля; при смене почты нужен ещё currentPassword
exports.saveProfile = async (req, res) => {
  assertNotAdmin(req);
  const body = getBody(req);
  if (!req.doctor.id) return send(res, await profiles.createDoctorProfile(req.user.id, body), 201);
  return send(res, await profiles.updateDoctorProfile(req.doctor, body));
};

// PUT /doctor/profile/photo — тело запроса: сам файл (image/jpeg, image/png, image/webp)
exports.uploadPhoto = async (req, res) => {
  send(res, await profiles.setDoctorPhoto(ownCard(req), req.body));
};

exports.removePhoto = async (req, res) => {
  send(res, await profiles.removeDoctorPhoto(ownCard(req)));
};
