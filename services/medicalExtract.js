const { normalize } = require('../utils/text');
const clinic = require('./documents/clinic');

// Собирает из личного дела всё содержимое выписки и группирует его так, чтобы оно занимало как можно меньше листов:
// повторяющиеся диагнозы сводятся в одну строку с датами обращений, пустые поля не попадают вовсе.
// Результат — обычный объект: он сохраняется в выписке и из него строятся и лист на экране, и файл Word.

const PERIOD_MONTHS = { all: null, year: 12, halfyear: 6 };

const clean = (value) => (typeof value === 'string' ? value.trim() : value);

// убирает пустые строки, null и пустые списки
const compact = (object) => Object.fromEntries(Object.entries(object)
  .map(([key, value]) => [key, clean(value)])
  .filter(([, value]) => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length)));

function periodStart(period, now) {
  const months = PERIOD_MONTHS[period];
  if (!months) return null;
  const from = new Date(now);
  from.setMonth(from.getMonth() - months);
  from.setHours(0, 0, 0, 0);
  return from;
}

function ageOn(birthDate, now) {
  if (!birthDate) return null;
  const born = new Date(birthDate);
  let years = now.getFullYear() - born.getFullYear();
  if (now < new Date(now.getFullYear(), born.getMonth(), born.getDate())) years -= 1;
  return years;
}

function vitalsText(vitals) {
  const pressure = vitals?.pressure?.systolic ? `${vitals.pressure.systolic}/${vitals.pressure.diastolic ?? '—'}` : '';
  return [
    vitals?.temperature ? `t ${String(vitals.temperature).replace('.', ',')} °C` : '',
    vitals?.pulse ? `пульс ${vitals.pulse}` : '',
    pressure ? `АД ${pressure}` : '',
  ].filter(Boolean).join(', ');
}

const prescriptionText = (item) => [item.drug, item.dose, item.days ? `${item.days} дн.` : ''].filter(Boolean).join(' ');

// Один диагноз — одна строка: по коду МКБ-10, а без кода — по тексту без учёта регистра. Название берётся из последнего приёма
function groupDiagnoses(visits) {
  const groups = new Map();
  visits.forEach((visit) => {
    if (!visit.diagnosis) return;
    const key = visit.icdCode || normalize(visit.diagnosis);
    const group = groups.get(key) ?? { dates: [] };
    group.diagnosis = visit.diagnosis;
    group.icdCode = visit.icdCode || undefined;
    group.dates.push(visit.date);
    groups.set(key, group);
  });
  // сначала то, с чем обращались чаще и позже
  return [...groups.values()]
    .map((group) => compact(group))
    .sort((a, b) => b.dates.length - a.dates.length || new Date(b.dates.at(-1)) - new Date(a.dates.at(-1)));
}

function indicatorView(indicator) {
  const { refMin, refMax, value } = indicator;
  const has = (number) => number !== undefined && number !== null;
  const reference = has(refMin) && has(refMax) ? `${refMin}–${refMax}` : has(refMin) ? `от ${refMin}` : has(refMax) ? `до ${refMax}` : '';
  const low = has(refMin) && value < refMin;
  const high = has(refMax) && value > refMax;
  return compact({ name: indicator.name, value, unit: indicator.unit, reference, flag: high ? 'выше' : low ? 'ниже' : '' });
}

const byDate = (field) => (a, b) => new Date(a[field]) - new Date(b[field]);

// card — обычный объект личного дела (toObject), labs — анализы этой карты
function buildExtractContent(card, labs, { period = 'all', now = new Date() } = {}) {
  const from = periodStart(period, now);
  const inPeriod = (date) => !from || new Date(date) >= from;
  const patient = card.patient ?? {};
  const allVisits = card.visits ?? [];
  const visits = allVisits.filter((visit) => inPeriod(visit.date)).sort(byDate('date'));
  const bmi = card.heightCm && card.weightKg ? Math.round((card.weightKg / ((card.heightCm / 100) ** 2)) * 10) / 10 : null;

  return {
    clinic: { name: clinic.name, address: clinic.address, phone: clinic.phone },
    cardNumber: card.cardNumber,
    cardOpenedAt: card.createdAt,
    from,
    totalVisits: allVisits.length,
    patient: compact({
      fullName: [patient.lastName, patient.firstName, patient.middleName].filter(Boolean).join(' '),
      birthDate: patient.birthDate,
      age: ageOn(patient.birthDate, now),
      gender: patient.gender,
      address: patient.address,
      phone: patient.phone,
      socialStatus: patient.socialStatus,
      workplace: patient.workplace,
      insuranceNumber: patient.insuranceNumber,
      trustedPerson: patient.trustedPerson,
    }),
    // постоянные сведения о здоровье не зависят от периода
    health: compact({
      bloodType: card.bloodType,
      heightCm: card.heightCm,
      weightKg: card.weightKg,
      bmi,
      allergies: (card.allergies ?? []).filter(Boolean),
      diseases: (card.diseases ?? []).map((item) => compact({ name: item.name, since: item.since, note: item.note })),
      medications: (card.medications ?? []).filter((item) => item.active !== false)
        .map((item) => compact({ name: item.name, dose: item.dose, schedule: item.schedule })),
    }),
    anamnesis: compact({ ...(card.anamnesis ?? {}) }),
    diagnoses: groupDiagnoses(visits),
    visits: visits.map((visit) => compact({
      date: visit.date,
      doctor: [visit.doctor?.name, visit.doctor?.specialty?.toLowerCase()].filter(Boolean).join(', '),
      complaints: visit.complaints,
      examination: visit.examination,
      vitals: vitalsText(visit.vitals),
      diagnosis: visit.diagnosis,
      icdCode: visit.icdCode,
      treatment: visit.treatment,
      prescriptions: (visit.prescriptions ?? []).map(prescriptionText),
      recommendations: visit.recommendations,
    })),
    labs: (labs ?? []).filter((lab) => inPeriod(lab.takenAt)).sort(byDate('takenAt')).map((lab) => compact({
      title: lab.title,
      takenAt: lab.takenAt,
      indicators: (lab.indicators ?? []).map(indicatorView),
      conclusion: lab.conclusion,
    })),
    referrals: (card.referrals ?? []).filter((item) => inPeriod(item.issuedAt)).sort(byDate('issuedAt')).map((item) => compact({
      number: item.number,
      issuedAt: item.issuedAt,
      urgent: item.urgency === 'urgent' ? true : undefined,
      toSpecialty: item.toSpecialty,
      toFacility: item.toFacility,
      purpose: item.purpose,
      doctor: item.doctor?.name,
    })),
  };
}

module.exports = { buildExtractContent, PERIOD_MONTHS };
