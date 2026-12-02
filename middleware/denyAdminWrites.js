const ApiError = require('../utils/ApiError');

const READ_METHODS = new Set(['GET', 'HEAD', 'QUERY']);

// Для старых общих маршрутов (/patients, /mongo), куда администратор попадает наравне с регистратурой:
// читать можно всё, а изменить у пациента администратор может только ФИО и телефон — через /admin/patients
module.exports = function denyAdminWrites(req, res, next) {
  if (req.user?.role === 'admin' && !READ_METHODS.has(req.method)) {
    return next(new ApiError(403, 'Администратор может изменить у пациента только ФИО и номер телефона в разделе «Пациенты»'));
  }
  return next();
};
