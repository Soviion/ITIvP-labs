const {
  Document, Packer, Paragraph, Table, TableRow, WidthType, AlignmentType, TextRun, PageNumber, Header, Footer, BorderStyle,
} = require('docx');
const { FONT, CM, formatDate, cell } = require('./common');

// Выписка из медицинской карты в Word. Вёрстка нарочно плотная (10 пт, поля 1,5 см): документ должен занимать мало листов.
// Разделы и порядок те же, что на листе в кабинете врача (client/src/components/doctor/ExtractSheet.jsx).

const SIZE = 20; // 10 пт
const SMALL = 17;
const WIDTH = 18 * CM; // A4 21 см минус поля по 1,5 см
const GENDERS = { male: 'мужской', female: 'женский' };
const SOCIAL = { student: 'студент', schoolchild: 'школьник', child: 'ребёнок', adult: 'взрослый' };
const PERIODS = { all: 'за всё время наблюдения', year: 'за последние 12 месяцев', halfyear: 'за последние 6 месяцев' };

function yearsText(age) {
  const lastTwo = age % 100;
  const last = age % 10;
  const word = lastTwo >= 11 && lastTwo <= 14 ? 'лет' : last === 1 ? 'год' : last >= 2 && last <= 4 ? 'года' : 'лет';
  return `${age} ${word}`;
}

const text = (value, options = {}) => new TextRun({ text: String(value ?? ''), font: FONT, size: SIZE, ...options });

// Абзац из кусков [подпись, значение]: подписи жирные, пустые значения пропускаются
function inline(parts, { after = 20, before = 0, keepNext = false } = {}) {
  const runs = [];
  parts.filter(([, value]) => value).forEach(([label, value], index) => {
    if (index) runs.push(text(' '));
    if (label) runs.push(text(`${label}: `, { bold: true }));
    String(value).split('\n').forEach((line, i) => runs.push(text(line, i ? { break: 1 } : {})));
    if (!/[.!?…]$/.test(String(value))) runs.push(text('.'));
  });
  return new Paragraph({ spacing: { before, after }, keepNext, children: runs });
}

const line = (value, options = {}, paragraph = {}) => new Paragraph({ spacing: { after: 20 }, ...paragraph, children: [text(value, options)] });

const title = (value) => new Paragraph({
  spacing: { before: 140, after: 60 },
  keepNext: true,
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000', space: 1 } },
  children: [text(value, { bold: true, allCaps: true })],
});

const para = (value, options = {}) => new Paragraph({ spacing: { after: 0 }, children: [text(value, options)] });

function table(widths, rows, { header = false } = {}) {
  return new Table({
    width: { size: WIDTH, type: WidthType.DXA },
    columnWidths: widths,
    rows: rows.map((row, rowIndex) => new TableRow({
      cantSplit: true,
      tableHeader: header && rowIndex === 0,
      children: row.map((value, index) => {
        const label = (header && rowIndex === 0) || (!header && index % 2 === 0);
        return cell(para(value, { bold: header && rowIndex === 0 }), { width: widths[index], shade: label ? 'F0F0F0' : undefined });
      }),
    })),
  });
}

const decimal = (value) => String(value).replace('.', ',');
const diagnosisText = (item) => [item.diagnosis, item.icdCode ? `(${item.icdCode})` : ''].filter(Boolean).join(' ');
const indicatorText = (item) => `${item.name} ${decimal(item.value)}${item.unit ? ` ${item.unit}` : ''}${item.flag ? ` — ${item.flag} нормы${item.reference ? ` (${item.reference})` : ''}` : ''}`;

function body(extract) {
  const { content } = extract;
  const { patient, health, anamnesis = {} } = content;
  const children = [];

  const patientRows = [
    ['Пациент', patient.fullName, 'Дата рождения', `${formatDate(patient.birthDate)}${patient.age !== undefined ? ` (${yearsText(patient.age)})` : ''}`],
    ['Пол', GENDERS[patient.gender] ?? '', 'Телефон', patient.phone ?? ''],
    ['Адрес', patient.address ?? '', 'Социальный статус', SOCIAL[patient.socialStatus] ?? ''],
    ['Место работы или учёбы', patient.workplace ?? '', 'Номер полиса', patient.insuranceNumber ?? ''],
  ];
  children.push(table([2.9 * CM, 7.1 * CM, 3 * CM, 5 * CM], patientRows));

  children.push(title('Состояние здоровья'));
  const measures = [
    health.bloodType ? `группа крови ${health.bloodType}` : '',
    health.heightCm ? `рост ${health.heightCm} см` : '',
    health.weightKg ? `вес ${decimal(health.weightKg)} кг` : '',
    health.bmi ? `ИМТ ${decimal(health.bmi)}` : '',
  ].filter(Boolean).join(', ');
  children.push(table([4 * CM, WIDTH - 4 * CM], [
    ['Показатели', measures || 'нет данных'],
    ['Аллергии', health.allergies?.join('; ') || 'не отмечены'],
    ['Заболевания', health.diseases?.map((item) => [item.name, item.since ? `с ${new Date(item.since).getFullYear()} г.` : '', item.note].filter(Boolean).join(', ')).join('; ') || 'не отмечены'],
    ['Постоянные препараты', health.medications?.map((item) => [item.name, item.dose, item.schedule].filter(Boolean).join(' ')).join('; ') || 'не принимает'],
  ]));
  const history = [
    ['Наследственность', anamnesis.family], ['Вредные привычки', anamnesis.habits], ['Операции и травмы', anamnesis.surgeries],
    ['Инвалидность', anamnesis.disability], ['Прочее', anamnesis.notes],
  ].filter(([, value]) => value);
  if (history.length) children.push(inline(history, { before: 60 }));

  if (content.diagnoses?.length) {
    children.push(title('Диагнозы за период'));
    children.push(table([2 * CM, 11 * CM, 5 * CM], [
      ['МКБ-10', 'Диагноз', 'Даты обращений'],
      ...content.diagnoses.map((item) => [item.icdCode ?? '—', item.diagnosis, item.dates.map(formatDate).join(', ')]),
    ], { header: true }));
  }

  children.push(title(`Приёмы (${content.visits?.length ?? 0})`));
  if (!content.visits?.length) children.push(line('За этот период приёмов нет.', { italics: true }));
  (content.visits ?? []).forEach((visit) => {
    children.push(line(`${formatDate(visit.date)} · ${visit.doctor ?? ''}`, { bold: true }, { spacing: { before: 80, after: 10 }, keepNext: true }));
    children.push(inline([['Жалобы', visit.complaints], ['Осмотр', [visit.examination?.replace(/[.;\s]+$/, ''), visit.vitals].filter(Boolean).join('; ')]]));
    children.push(inline([['Диагноз', visit.diagnosis ? diagnosisText(visit) : ''], ['Лечение', visit.treatment], ['Назначения', visit.prescriptions?.join('; ')]]));
    if (visit.recommendations) children.push(inline([['Рекомендации', visit.recommendations]]));
  });

  if (content.labs?.length) {
    children.push(title('Результаты анализов'));
    content.labs.forEach((lab) => children.push(inline([
      [`${formatDate(lab.takenAt)} ${lab.title}`, lab.indicators?.map(indicatorText).join('; ')],
      ['Заключение', lab.conclusion],
    ])));
  }

  if (content.referrals?.length) {
    children.push(title('Выданные направления'));
    content.referrals.forEach((item) => children.push(inline([
      [`№ ${item.number} от ${formatDate(item.issuedAt)}`, [`${item.toSpecialty}${item.toFacility ? `, ${item.toFacility}` : ''}${item.urgent ? ' (срочно)' : ''}`, item.purpose].filter(Boolean).join('. ')],
    ])));
  }

  if (extract.conclusion) children.push(title('Заключение'), inline([['', extract.conclusion]]));
  if (extract.recommendations) children.push(title('Рекомендации'), inline([['', extract.recommendations]]));

  children.push(
    new Paragraph({ spacing: { before: 360, after: 120 }, keepNext: true, keepLines: true, children: [text(`Врач: ${[extract.doctor?.name, extract.doctor?.specialty?.toLowerCase()].filter(Boolean).join(', ')}    ____________________  (подпись)`)] }),
    line(`Дата выдачи: ${formatDate(extract.issuedAt)}                         М.П.`),
  );
  return children;
}

async function buildExtractDocx(extract) {
  const { content } = extract;
  const { clinic } = content;
  const doc = new Document({
    creator: clinic.name,
    title: `Выписка ${extract.number}`,
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 850, left: 1.5 * CM, right: 1.5 * CM, header: 400, footer: 400 } } },
      headers: {
        default: new Header({
          children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [text(`Выписка № ${extract.number} · ${content.patient.fullName}`, { size: SMALL, color: '555555' })] })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              text('Стр. ', { size: SMALL, color: '555555' }),
              new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: SMALL, color: '555555' }),
              text(' из ', { size: SMALL, color: '555555' }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: SMALL, color: '555555' }),
            ],
          })],
        }),
      },
      children: [
        line(`${clinic.name} · ${clinic.address}, тел. ${clinic.phone}`, { size: SMALL }),
        line(`ВЫПИСКА № ${extract.number}`, { bold: true, size: 28 }, { alignment: AlignmentType.CENTER, spacing: { before: 80, after: 0 } }),
        line('из медицинской карты амбулаторного пациента', { bold: true, size: 22 }, { alignment: AlignmentType.CENTER }),
        line(`Карта № ${content.cardNumber} · ${PERIODS[extract.period]} · для предъявления: ${extract.purpose || 'по месту требования'}`, { size: SMALL, italics: true }, { alignment: AlignmentType.CENTER, spacing: { after: 100 } }),
        ...body(extract),
      ],
    }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { buildExtractDocx };
