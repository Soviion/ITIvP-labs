import { useState } from 'react';
import { getErrorMessage, getFieldErrors } from '../../api';
import { createExtract } from '../../doctorApi';
import Banner from '../../ui/Banner';
import Button from '../../ui/Button';
import Field from '../../ui/Field';
import Modal from '../../ui/Modal';

const PERIODS = [
  { value: 'all', label: 'Вся карта', months: null },
  { value: 'year', label: '12 месяцев', months: 12 },
  { value: 'halfyear', label: '6 месяцев', months: 6 },
];

// Сколько приёмов и направлений попадёт в выписку за выбранный срок (сервер отбирает так же)
function countFor(card, months) {
  let from = null;
  if (months) {
    from = new Date();
    from.setMonth(from.getMonth() - months);
    from.setHours(0, 0, 0, 0);
  }
  const inPeriod = (date) => !from || new Date(date) >= from;
  return {
    visits: (card.visits ?? []).filter((visit) => inPeriod(visit.date)).length,
    referrals: (card.referrals ?? []).filter((item) => inPeriod(item.issuedAt)).length,
  };
}

// Оформление выписки: врач выбирает срок и дописывает заключение, остальное берётся из личного дела
export default function ExtractModal({ open, onClose, patientId, card, onSaved }) {
  const [values, setValues] = useState({ period: 'all', purpose: '', conclusion: '', recommendations: '' });
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const count = countFor(card, PERIODS.find((item) => item.value === values.period).months);

  const setValue = (name) => (event) => {
    setValues((prev) => ({ ...prev, [name]: event.target.value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setProblem('');
    try {
      onSaved(await createExtract(patientId, {
        period: values.period,
        purpose: values.purpose.trim() || undefined,
        conclusion: values.conclusion.trim() || undefined,
        recommendations: values.recommendations.trim() || undefined,
      }));
    } catch (error) {
      setErrors(getFieldErrors(error));
      setProblem(getErrorMessage(error));
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Оформить выписку"
      subtitle="Данные личного дела соберутся в компактный документ для печати"
      dismissible={!saving}
      footer={(
        <>
          <Button onClick={onClose} disabled={saving}>Отмена</Button>
          <Button type="submit" form="extract-form" variant="primary" loading={saving}>Оформить</Button>
        </>
      )}
    >
      <form id="extract-form" onSubmit={submit} noValidate className="stack">
        {problem && <Banner kind="error">{problem}</Banner>}

        <fieldset className="ext-periods">
          <legend>За какой срок</legend>
          <div role="radiogroup" aria-label="За какой срок">
            {PERIODS.map((item) => (
              <label key={item.value} className={values.period === item.value ? 'is-active' : ''}>
                <input type="radio" name="period" value={item.value} checked={values.period === item.value} onChange={setValue('period')} />
                {item.label}
              </label>
            ))}
          </div>
          <p aria-live="polite">Приёмов: {count.visits}, направлений: {count.referrals}. Данные пациента, сведения о здоровье и анамнез входят всегда.</p>
        </fieldset>

        <Field label="Для предъявления" optional hint="Если не заполнять, будет «по месту требования»" error={errors.purpose}>
          {(props) => <input {...props} value={values.purpose} onChange={setValue('purpose')} maxLength={200} placeholder="Например, в санаторий «Приозёрный»" autoFocus />}
        </Field>
        <Field label="Заключение" optional error={errors.conclusion}>
          {(props) => <textarea {...props} rows={4} maxLength={3000} value={values.conclusion} onChange={setValue('conclusion')} />}
        </Field>
        <Field label="Рекомендации" optional error={errors.recommendations}>
          {(props) => <textarea {...props} rows={3} maxLength={3000} value={values.recommendations} onChange={setValue('recommendations')} />}
        </Field>
      </form>
    </Modal>
  );
}
