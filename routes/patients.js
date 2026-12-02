const express = require('express');
const controller = require('../controllers/patientsController');
const denyAdminWrites = require('../middleware/denyAdminWrites');

const router = express.Router();

router.get('/', controller.getAll);
router.get('/:id', controller.getById);
router.post('/', controller.create);
// администратор меняет у пациента только ФИО и телефон, и только через /admin/patients
router.put('/:id', denyAdminWrites, controller.update);
router.patch('/:id', denyAdminWrites, controller.patch);
router.delete('/:id', denyAdminWrites, controller.remove);

module.exports = router;
