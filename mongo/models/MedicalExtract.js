const mongoose = require('mongoose');

// Выписка из медицинской карты. Это выданный документ: его содержимое сохраняется снимком на день выдачи,
// поэтому новые приёмы и правки личного дела уже распечатанную выписку не меняют.
const extractSchema = new mongoose.Schema({
  card: { type: mongoose.Schema.Types.ObjectId, ref: 'MedicalCard', required: [true, 'Не указана карта'] },
  patientId: { type: Number, required: [true, 'Не указан пациент'] },
  number: { type: String, required: true, unique: true },
  issuedAt: { type: Date, default: Date.now },
  doctor: {
    id: Number,
    name: { type: String, required: [true, 'Укажите врача'], trim: true },
    specialty: { type: String, trim: true },
  },
  period: { type: String, enum: { values: ['all', 'year', 'halfyear'], message: 'Выберите период' }, default: 'all' },
  purpose: { type: String, trim: true, maxlength: [200, 'Не больше 200 символов'] },
  conclusion: { type: String, trim: true, maxlength: [3000, 'Не больше 3000 символов'] },
  recommendations: { type: String, trim: true, maxlength: [3000, 'Не больше 3000 символов'] },
  content: { type: mongoose.Schema.Types.Mixed, required: true }, // собирается services/medicalExtract.js
}, { minimize: false, versionKey: false });

extractSchema.index({ patientId: 1, issuedAt: -1 }); // список выписок пациента, новые сверху
extractSchema.index({ card: 1 }); // удаление вместе с личным делом

module.exports = mongoose.models.MedicalExtract || mongoose.model('MedicalExtract', extractSchema);
