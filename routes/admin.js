const express = require('express');
const patients = require('../controllers/adminPatientsController');
const doctors = require('../controllers/adminDoctorsController');
const limiters = require('../middleware/rateLimit');
const { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } = require('../services/avatarImage');

// Раздел администратора. Подключается в server.js после auth и requireRole('admin')
const router = express.Router();
const rawImage = express.raw({ type: ACCEPTED_TYPES, limit: MAX_UPLOAD_BYTES });

// Пациенты: список и две разрешённые операции. Профиль и медкарта читаются через /doctor/patients/:id
router.get('/patients', patients.list);
router.patch('/patients/:id', patients.update);
router.post('/patients/:id/reset-password', limiters.adminReset, patients.resetPassword);

// Врачи: администратор видит всех и меняет любые данные профиля
router.get('/doctors', doctors.list);
router.get('/doctors/:id', doctors.getById);
router.put('/doctors/:id', doctors.update);
router.put('/doctors/:id/photo', rawImage, doctors.uploadPhoto);
router.delete('/doctors/:id/photo', doctors.removePhoto);

module.exports = router;
