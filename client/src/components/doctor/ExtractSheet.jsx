import { PrintSheet } from './PrintSheet';
import { GENDER_LABELS, PERIOD_LABELS, SOCIAL_TEXT, fmtDate } from './format';
import '../../extract.css';

const yearsText = (age) => {
  const lastTwo = age % 100;
  const last = age % 10;
  const word = lastTwo >= 11 && lastTwo <= 14 ? 'лет' : last === 1 ? 'год' : last >= 2 && last <= 4 ? 'года' : 'лет';
  return `${age} ${word}`;
};

const decimal = (value) => String(value).replace('.', ',');
const withDot = (value) => (/[.!?…]$/.test(value) ? value : `${value}.`);

// Короткие поля идут друг за другом в одном абзаце: так документ занимает меньше листов
function Inline({ parts, className = '' }) {
  const filled = parts.filter(([, value]) => value);
  if (!filled.length) return null;
  return (
    <p className={`ext-text ${className}`.trim()}>
      {filled.map(([label, value]) => (
        <span key={label || value}>{label && <b>{label}: </b>}{withDot(String(value))} </span>
      ))}
    </p>
  );
}

function Section({ title, children }) {
  return (
    <section className="ext-section">
      <h3 className="ext-h">{title}</h3>
      {children}
    </section>
  );
}

// Колонтитул печатной страницы: на каждом листе видно, чья это выписка. Текст кладётся в CSS-строку, поэтому кавычки убираются
const cssString = (value) => `"${String(value).replace(/["\\\n\r<>]/g, ' ')}"`;

// Выписка на листе A4. Всё содержимое приходит снимком из extract.content — так, как было в день выдачи
export default function ExtractSheet({ extract }) {
  const { content } = extract;
  const { patient, health = {}, anamnesis = {}, clinic } = content;
  const diagnoses = content.diagnoses ?? [];
  const visits = content.visits ?? [];
  const measures = [
    health.bloodType ? `группа крови ${health.bloodType}` : '',
    health.heightCm ? `рост ${health.heightCm} см` : '',
    health.weightKg ? `вес ${decimal(health.weightKg)} кг` : '',
    health.bmi ? `ИМТ ${decimal(health.bmi)}` : '',
  ].filter(Boolean).join(', ');
  const diseases = (health.diseases ?? [])
    .map((item) => [item.name, item.since ? `с ${new Date(item.since).getFullYear()} г.` : '', item.note].filter(Boolean).join(', '))
    .join('; ');
  const medications = (health.medications ?? [])
    .map((item) => [item.name, item.dose, item.schedule].filter(Boolean).join(' '))
    .join('; ');

  return (
    <PrintSheet id={`extract-${extract.id}`} className="is-extract">
      <style>{`@media print { @page extract { @bottom-left { content: ${cssString(`Выписка № ${extract.number} · ${patient.fullName}`)}; } } }`}</style>

      <header className="ext-top">
        <p><b>{clinic.name}</b><br />{clinic.address}, тел. {clinic.phone}</p>
        <p className="ext-meta"><b>№ {extract.number}</b><br />от {fmtDate(extract.issuedAt)}</p>
      </header>
      <h2 className="ext-title">ВЫПИСКА ИЗ МЕДИЦИНСКОЙ КАРТЫ<span>амбулаторного пациента № {content.cardNumber}, {PERIOD_LABELS[extract.period]}</span></h2>
      <p className="ext-purpose">Для предъявления: {extract.purpose || 'по месту требования'}</p>

      <table className="ext-table ext-patient">
        <colgroup><col className="ext-c1" /><col /><col className="ext-c3" /><col className="ext-c4" /></colgroup>
        <tbody>
          <tr><th scope="row">Пациент</th><td><b>{patient.fullName}</b></td><th scope="row">Дата рождения</th><td>{fmtDate(patient.birthDate)}{patient.age !== undefined ? ` (${yearsText(patient.age)})` : ''}</td></tr>
          <tr><th scope="row">Пол</th><td>{GENDER_LABELS[patient.gender]}</td><th scope="row">Телефон</th><td>{patient.phone}</td></tr>
          <tr><th scope="row">Адрес</th><td>{patient.address}</td><th scope="row">Социальный статус</th><td>{SOCIAL_TEXT[patient.socialStatus]}</td></tr>
          <tr><th scope="row">Работа / учёба</th><td>{patient.workplace}</td><th scope="row">Номер полиса</th><td>{patient.insuranceNumber}</td></tr>
        </tbody>
      </table>

      <Section title="Состояние здоровья">
        <table className="ext-table ext-health">
          <tbody>
            <tr><th scope="row">Показатели</th><td>{measures || 'нет данных'}</td></tr>
            <tr><th scope="row">Аллергии</th><td>{health.allergies?.join('; ') || 'не отмечены'}</td></tr>
            <tr><th scope="row">Заболевания</th><td>{diseases || 'не отмечены'}</td></tr>
            <tr><th scope="row">Постоянные препараты</th><td>{medications || 'не принимает'}</td></tr>
          </tbody>
        </table>
        <Inline parts={[
          ['Наследственность', anamnesis.family], ['Вредные привычки', anamnesis.habits], ['Операции и травмы', anamnesis.surgeries],
          ['Инвалидность', anamnesis.disability], ['Прочее', anamnesis.notes],
        ]}
        />
      </Section>

      {diagnoses.length > 0 && (
        <Section title="Диагнозы за период">
          <table className="ext-table ext-diagnoses">
            <thead><tr><th scope="col">МКБ-10</th><th scope="col">Диагноз</th><th scope="col">Даты обращений</th></tr></thead>
            <tbody>
              {diagnoses.map((item) => (
                <tr key={item.icdCode ?? item.diagnosis}>
                  <td>{item.icdCode ?? '—'}</td>
                  <td>{item.diagnosis}</td>
                  <td>{item.dates.map(fmtDate).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <Section title={`Приёмы (${visits.length})`}>
        {visits.length === 0 && <p className="ext-text"><i>За этот период приёмов нет.</i></p>}
        {visits.map((visit, index) => (
          <div className="ext-visit" key={`${visit.date}-${index}`}>
            <p className="ext-visit-head">{fmtDate(visit.date)} · {visit.doctor}</p>
            <Inline parts={[['Жалобы', visit.complaints], ['Осмотр', [visit.examination?.replace(/[.;\s]+$/, ''), visit.vitals].filter(Boolean).join('; ')]]} />
            <Inline parts={[
              ['Диагноз', [visit.diagnosis, visit.diagnosis && visit.icdCode ? `(${visit.icdCode})` : ''].filter(Boolean).join(' ')],
              ['Лечение', visit.treatment],
              ['Назначения', visit.prescriptions?.join('; ')],
            ]}
            />
            <Inline parts={[['Рекомендации', visit.recommendations]]} />
          </div>
        ))}
      </Section>

      {content.labs?.length > 0 && (
        <Section title="Результаты анализов">
          {content.labs.map((lab, index) => (
            <p className="ext-text" key={`${lab.takenAt}-${index}`}>
              <b>{fmtDate(lab.takenAt)} {lab.title}: </b>
              {(lab.indicators ?? []).map((item, i) => (
                <span key={`${item.name}-${i}`} className={item.flag ? 'ext-flag' : undefined}>
                  {i > 0 ? '; ' : ''}{item.name} {decimal(item.value)}{item.unit ? ` ${item.unit}` : ''}
                  {item.flag ? ` — ${item.flag} нормы${item.reference ? ` (${item.reference})` : ''}` : ''}
                </span>
              ))}
              .{lab.conclusion ? ` ${withDot(lab.conclusion)}` : ''}
            </p>
          ))}
        </Section>
      )}

      {content.referrals?.length > 0 && (
        <Section title="Выданные направления">
          {content.referrals.map((item) => (
            <p className="ext-text" key={item.number}>
              <b>№ {item.number} от {fmtDate(item.issuedAt)}: </b>
              {withDot(`${item.toSpecialty}${item.toFacility ? `, ${item.toFacility}` : ''}${item.urgent ? ' (срочно)' : ''}`)} {item.purpose ? withDot(item.purpose) : ''}
            </p>
          ))}
        </Section>
      )}

      {extract.conclusion && <Section title="Заключение"><p className="ext-text ext-pre">{extract.conclusion}</p></Section>}
      {extract.recommendations && <Section title="Рекомендации"><p className="ext-text ext-pre">{extract.recommendations}</p></Section>}

      <footer className="ext-sign">
        <div>
          <p>Врач: <b>{extract.doctor?.name}</b>{extract.doctor?.specialty ? `, ${extract.doctor.specialty.toLowerCase()}` : ''}</p>
          <p className="ext-sign-lines"><span>Подпись</span><span>Дата</span></p>
        </div>
        <div className="ext-stamp" aria-label="Место для печати">М.П.</div>
      </footer>
    </PrintSheet>
  );
}
