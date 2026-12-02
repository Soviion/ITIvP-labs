const { Doctor, Specialty } = require('../models');
const createCrudController = require('./createCrudController');
const { ensureExists } = require('../utils/validators');
const ApiError = require('../utils/ApiError');
const { parseId } = require('../utils/request');

module.exports = createCrudController({
  Model: Doctor,
  itemKey: 'doctor',
  messages: {
    notFound: (id) => `Врач с id=${id} не найден`,
    deleted: 'Врач удалён (перенесён в архив)',
  },
  fields: ['specialtyId', 'lastName', 'firstName', 'middleName', 'phone', 'email', 'isActive'],
  required: ['specialtyId', 'lastName', 'firstName', 'phone', 'email'],
  include: [{ model: Specialty, as: 'specialty', attributes: ['id', 'name'] }],
  async prepare(data) {
    if (data.specialtyId != null) {
      await ensureExists(Specialty, data.specialtyId, 'specialtyId', 'Специальность');
    }
    return data;
  },
});

// GET /doctors/:id/photo — фото врача, открыто всем, как и остальной справочник
module.exports.getPhoto = async (req, res) => {
  const doctor = await Doctor.unscoped().findByPk(parseId(req), { attributes: ['id', 'photo', 'photoUpdatedAt'] });
  if (!doctor?.photo) throw new ApiError(404, 'Фото не загружено');
  // в адресе с актуальной версией картинка не меняется никогда, без версии или со старой — кэш короткий
  const current = req.query.v === String(doctor.photoVersion);
  res.set({
    'Content-Type': 'image/jpeg',
    'Cache-Control': current ? 'public, max-age=31536000, immutable' : 'public, max-age=60',
    'X-Content-Type-Options': 'nosniff',
  }).send(doctor.photo);
};
