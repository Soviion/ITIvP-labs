const express = require('express');
const mongoose = require('mongoose');
const controller = require('../controllers/doctorPortalController');
const ApiError = require('../utils/ApiError');
const access = require('../controllers/doctorAccessController');
const limiters = require('../middleware/rateLimit');
const assistant = require('../controllers/assistantController');
const profile = require('../controllers/doctorProfileController');
const extracts = require('../controllers/extractController');
const { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } = require('../services/avatarImage');

// Кабинет врача. Подключается в server.js после auth, requireRole('doctor') и middleware/doctor
const router = express.Router();
const rawImage = express.raw({ type: ACCEPTED_TYPES, limit: MAX_UPLOAD_BYTES });
// смена почты требует текущий пароль: неудачные попытки ограничены так же, как при входе
const limitPasswordGuessing = (req, res, next) => (req.body?.currentPassword ? limiters.credentials(req, res, next) : next());

router.param('referralId', (req, res, next, value) => (
  mongoose.isValidObjectId(value) ? next() : next(new ApiError(400, 'Некорректная ссылка на направление'))
));

router.param('extractId', (req, res, next, value) => (
  mongoose.isValidObjectId(value) ? next() : next(new ApiError(400, 'Некорректная ссылка на выписку'))
));

router.get('/me', controller.getMe);

// Свой профиль врача: то, что видят пациенты, контакты и фото
router.get('/profile', profile.getProfile);
router.put('/profile', limitPasswordGuessing, profile.saveProfile);
router.put('/profile/photo', rawImage, profile.uploadPhoto);
router.delete('/profile/photo', profile.removePhoto);

// Подсказка по лечению от ИИ: только обезличенные данные, решение за врачом
router.post('/assistant/hint', limiters.assistantDoctor, assistant.doctorHint);

// Открыть доступ новому врачу: пароль создаётся на сервере и уходит письмом
router.post('/access', limiters.mail, access.grantAccess);

router.get('/appointments', controller.listAppointments);

router.get('/patients/:patientId', controller.getPatient);
router.get('/patients/:patientId/avatar', controller.getPatientAvatar);

router.get('/patients/:patientId/card', controller.getCard);
router.post('/patients/:patientId/card', controller.createCard);
router.patch('/patients/:patientId/card', controller.updateCard);
router.post('/patients/:patientId/card/visits', controller.addVisit);
router.post('/patients/:patientId/card/referrals', controller.addReferral);

// Выписки из личного дела
router.get('/patients/:patientId/extracts', extracts.list);
router.post('/patients/:patientId/extracts', extracts.create);
router.get('/patients/:patientId/extracts/:extractId.docx', extracts.download);

router.get('/patients/:patientId/card.docx', controller.downloadCard);
router.get('/patients/:patientId/referrals/:referralId.docx', controller.downloadReferral);

module.exports = router;
