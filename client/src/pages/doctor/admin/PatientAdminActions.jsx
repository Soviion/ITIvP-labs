import { useState } from 'react';
import { resetPatientPassword, updateAdminPatient } from '../../../adminApi';
import { getErrorMessage, getFieldErrors } from '../../../api';
import Banner from '../../../ui/Banner';
import Button from '../../../ui/Button';
import Field from '../../../ui/Field';
import Modal from '../../../ui/Modal';
import PhoneInput from '../../../ui/PhoneInput';
import { useToast } from '../../../ui/toastContext';
import { formatPhone, isValidPhone } from '../../../utils/phone';
import '../../../admin.css';

const initialValues = (patient) => ({
  lastName: patient.lastName ?? '',
  firstName: patient.firstName ?? '',
  middleName: patient.middleName ?? '',
  noMiddleName: !patient.middleName,
  phone: formatPhone(patient.phone),
});

// Только то, что действительно изменили: нетронутый телефон старого пациента не должен мешать исправить фамилию
function changesFrom(values, start) {
  const changes = {};
  ['lastName', 'firstName'].forEach((field) => { if (values[field].trim() !== start[field]) changes[field] = values[field].trim(); });
  if (values.noMiddleName !== start.noMiddleName || (!values.noMiddleName && values.middleName.trim() !== start.middleName)) {
    if (values.noMiddleName) changes.noMiddleName = true;
    else changes.middleName = values.middleName.trim();
  }
  if (values.phone !== start.phone) changes.phone = values.phone;
  return changes;
}

function EditForm({ patient, onClose, onSaved }) {
  const toast = useToast();
  const [start] = useState(() => initialValues(patient));
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const changes = changesFrom(values, start);
  const changed = Object.keys(changes).length > 0;

  const set = (field, value) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  async function submit(event) {
    event.preventDefault();
    const found = {};
    if (!values.lastName.trim()) found.lastName = 'Укажите фамилию';
    if (!values.firstName.trim()) found.firstName = 'Укажите имя';
    if (!values.noMiddleName && !values.middleName.trim()) found.middleName = 'Укажите отчество или отметьте, что его нет';
    if (changes.phone !== undefined && !isValidPhone(values.phone)) found.phone = 'Телефон в формате +375(44)4444444';
    setErrors(found);
    setProblem('');
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      await updateAdminPatient(patient.id, changes);
      toast.success('Данные пациента сохранены');
      onSaved();
    } catch (error) {
      const fields = getFieldErrors(error);
      if (Object.keys(fields).length) setErrors(fields);
      else setProblem(getErrorMessage(error));
      setSaving(false);
    }
  }

  const input = (field, extra) => (props) => (
    <input {...props} value={values[field]} onChange={(event) => set(field, event.target.value)} autoComplete="off" disabled={saving} {...extra} />
  );

  return (
    <form onSubmit={submit} noValidate>
      <div className="modal-body adm-form">
        {problem && <Banner kind="error">{problem}</Banner>}
        <Field label="Фамилия" error={errors.lastName}>{input('lastName', { maxLength: 60 })}</Field>
        <Field label="Имя" error={errors.firstName}>{input('firstName', { maxLength: 60 })}</Field>
        <Field label="Отчество" error={errors.middleName}>{input('middleName', { maxLength: 60, disabled: saving || values.noMiddleName })}</Field>
        <label className="check">
          <input type="checkbox" checked={values.noMiddleName} onChange={(event) => set('noMiddleName', event.target.checked)} disabled={saving} />
          <span>У пациента нет отчества</span>
        </label>
        <Field label="Телефон" error={errors.phone} hint={patient.userId ? 'По этому номеру пациент тоже может входить в кабинет' : undefined}>
          {(props) => <PhoneInput {...props} value={values.phone} onChange={(value) => set('phone', value)} disabled={saving} />}
        </Field>
      </div>
      <footer className="modal-footer">
        <Button onClick={onClose} disabled={saving}>Отмена</Button>
        <Button type="submit" variant="primary" icon="check" loading={saving} disabled={!changed}>Сохранить</Button>
      </footer>
    </form>
  );
}

function ResetBody({ patient, account, onClose }) {
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');

  async function send() {
    setSending(true);
    setProblem('');
    try {
      const result = await resetPatientPassword(patient.id);
      toast.success(`Новый пароль отправлен на ${result.email}`);
      onClose();
    } catch (error) {
      setProblem(getErrorMessage(error) || 'Нет связи с сервером. Проверьте, пришло ли пациенту письмо, и только потом повторите');
      setSending(false);
    }
  }

  return (
    <>
      <div className="modal-body adm-form">
        {problem && <Banner kind="error">{problem}</Banner>}
        <p><strong>{patient.fullName}</strong> получит новый пароль письмом на <strong className="adm-break">{account.email}</strong>.</p>
        <ul className="adm-notes">
          <li>Прежний пароль перестанет работать сразу, пациент выйдет из кабинета на всех устройствах.</li>
          <li>Пароль создаёт сервер. Вы его не увидите.</li>
          {account.twoFactorEnabled && <li>Двухфакторная защита останется включённой: при входе понадобится и код из приложения.</li>}
        </ul>
      </div>
      <footer className="modal-footer">
        <Button onClick={onClose} disabled={sending}>Отмена</Button>
        <Button variant="primary" icon="mail" loading={sending} onClick={send}>Сбросить и отправить</Button>
      </footer>
    </>
  );
}

// Всё, что администратор может сделать с пациентом: исправить ФИО и телефон, сбросить пароль
export default function PatientAdminActions({ patient, account, onChanged }) {
  const [open, setOpen] = useState(null); // edit | reset

  return (
    <section className="card adm-actions" aria-label="Действия администратора">
      <div className="adm-actions-info">
        <strong>Личный кабинет</strong>
        <span className="adm-break">{account ? account.email : 'не заведён: пациента добавили без регистрации на сайте'}</span>
      </div>
      <div className="adm-actions-buttons">
        <Button icon="pencil" onClick={() => setOpen('edit')}>Изменить ФИО и телефон</Button>
        <Button icon="key" disabled={!account} onClick={() => setOpen('reset')}>Сбросить пароль</Button>
      </div>

      <Modal open={open === 'edit'} onClose={() => setOpen(null)} title="ФИО и телефон" subtitle="Остальные данные заполняет сам пациент" bare>
        <EditForm patient={patient} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); onChanged(); }} />
      </Modal>
      <Modal open={open === 'reset'} onClose={() => setOpen(null)} title="Сбросить пароль?" bare>
        {account && <ResetBody patient={patient} account={account} onClose={() => setOpen(null)} />}
      </Modal>
    </section>
  );
}
