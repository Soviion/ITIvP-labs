const ApiError = require('../utils/ApiError');
const { getBody } = require('../utils/request');
const sendDocx = require('../utils/sendDocx');
const LabResult = require('../mongo/models/LabResult');
const MedicalExtract = require('../mongo/models/MedicalExtract');
const { buildExtractContent, PERIOD_MONTHS } = require('../services/medicalExtract');
const { buildExtractDocx } = require('../services/documents/extractDocx');
const { ownPatientId, loadCard, assertCanWriteCard, doctorBrief } = require('./doctorPortalController').shared;

// Выписки из медицинской карты. Права те же, что у личного дела: врач — только свои пациенты,
// администратор смотрит и скачивает, но не выписывает.

const NUMBER_ATTEMPTS = 5;
const optionalText = (value) => (typeof value === 'string' && value.trim() ? value.replace(/\r\n?/g, '\n').trim() : undefined);

const view = (extract) => {
  const { _id, card, ...rest } = extract.toObject();
  return { id: String(_id), ...rest };
};

// GET /doctor/patients/:patientId/extracts — новые сверху
exports.list = async (req, res) => {
  const card = await loadCard(await ownPatientId(req));
  const extracts = await MedicalExtract.find({ card: card._id }).sort({ issuedAt: -1 });
  res.json({ data: extracts.map(view) });
};

// POST /doctor/patients/:patientId/extracts { period: all|year|halfyear, purpose?, conclusion?, recommendations? }
exports.create = async (req, res) => {
  assertCanWriteCard(req);
  const patientId = await ownPatientId(req);
  const card = await loadCard(patientId);
  const body = getBody(req);
  const period = body.period ?? 'all';
  if (!Object.hasOwn(PERIOD_MONTHS, period)) throw new ApiError(400, 'Выберите период, за который нужна выписка');

  const now = new Date();
  const labs = await LabResult.find({ card: card._id }).lean();
  const data = {
    card: card._id,
    patientId,
    issuedAt: now,
    doctor: doctorBrief(req.doctor),
    period,
    purpose: optionalText(body.purpose),
    conclusion: optionalText(body.conclusion),
    recommendations: optionalText(body.recommendations),
    content: buildExtractContent(card.toObject(), labs, { period, now }),
  };

  // номер вида В-2026-0007-02. Если две выписки оформляют одновременно, уникальный индекс не даст им один номер
  const prefix = `В-${now.getFullYear()}-${String(patientId).padStart(4, '0')}-`;
  let order = await MedicalExtract.countDocuments({ patientId, number: { $regex: `^${prefix}` } });
  for (let attempt = 1; ; attempt += 1) {
    order += 1;
    try {
      const created = await MedicalExtract.create({ ...data, number: `${prefix}${String(order).padStart(2, '0')}` });
      return res.status(201).json(view(created));
    } catch (err) {
      if (err.code !== 11000 || attempt >= NUMBER_ATTEMPTS) throw err;
    }
  }
};

// GET /doctor/patients/:patientId/extracts/:extractId.docx
exports.download = async (req, res) => {
  const card = await loadCard(await ownPatientId(req));
  const extract = await MedicalExtract.findOne({ _id: req.params.extractId, card: card._id });
  if (!extract) throw new ApiError(404, 'Выписка не найдена');
  sendDocx(res, await buildExtractDocx(view(extract)), `Выписка ${extract.number}.docx`);
};
