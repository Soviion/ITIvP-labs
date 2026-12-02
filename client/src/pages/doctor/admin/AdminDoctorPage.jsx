import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  fetchAdminDoctor, fetchSpecialties, removeAdminDoctorPhoto, updateAdminDoctor, uploadAdminDoctorPhoto,
} from '../../../adminApi';
import { getErrorMessage, getStatus, isCanceled } from '../../../api';
import DoctorProfileForm from '../../../components/doctor/DoctorProfileForm';
import DoctorProfileView from '../../../components/doctor/DoctorProfileView';
import Button from '../../../ui/Button';
import Icon from '../../../ui/Icon';
import Spinner from '../../../ui/Spinner';
import { useToast } from '../../../ui/toastContext';
import '../../../admin.css';

// Администратор: профиль любого врача — просмотр и изменение всех данных. Вид и форма те же, что в кабинете врача
export default function AdminDoctorPage() {
  const { doctorId } = useParams();
  const location = useLocation();
  const toast = useToast();
  const [answer, setAnswer] = useState({ request: '', phase: 'loading', doctor: null, specialties: [], error: '' });
  const [attempt, setAttempt] = useState(0);
  const request = `${doctorId}:${attempt}`;
  // ответ на другой запрос (другой врач или повтор) не показывается: вместо него загрузка
  const state = answer.request === request ? answer : { ...answer, phase: 'loading', doctor: null };
  // изменяется только тот врач, у которого нажали «Изменить»
  const [editingId, setEditingId] = useState(null);
  const editing = editingId === doctorId;
  const setEditing = (on) => setEditingId(on ? doctorId : null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchAdminDoctor(doctorId, controller.signal), fetchSpecialties(controller.signal)])
      .then(([doctor, specialties]) => setAnswer({ request, phase: 'ready', doctor, specialties, error: '' }))
      .catch((error) => {
        if (isCanceled(error)) return;
        setAnswer({ request, phase: getStatus(error) === 404 ? 'missing' : 'error', doctor: null, specialties: [], error: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [doctorId, request]);

  const origin = location.state?.back ?? { to: '/doctor/admin/doctors', label: 'Врачи' };
  const back = <Link to={origin.to} className="dr-back"><Icon name="arrowLeft" size={16} />{origin.label}</Link>;
  const { doctor } = state;

  // свежий профиль с сервера: и после сохранения, и после замены фото
  const keep = (fresh) => {
    setAnswer((prev) => ({ ...prev, doctor: fresh }));
    return fresh;
  };

  async function save(values) {
    keep(await updateAdminDoctor(doctor.id, values));
    setEditing(false);
    window.scrollTo(0, 0);
    toast.success('Профиль врача сохранён');
  }

  if (state.phase === 'loading') {
    return (
      <>
        {back}
        <div className="state" role="status"><div className="state-loading"><Spinner size={22} /><span>Загружаем профиль…</span></div></div>
      </>
    );
  }

  if (!doctor) {
    return (
      <>
        {back}
        <section className="card">
          <div className="state state-center" role="alert">
            <span className="state-icon state-icon-error"><Icon name={state.phase === 'missing' ? 'user' : 'wifiOff'} size={26} /></span>
            <h3>{state.phase === 'missing' ? 'Врач не найден' : 'Не удалось загрузить профиль'}</h3>
            <p>{state.error}</p>
            {state.phase === 'error'
              ? <Button variant="primary" icon="refresh" onClick={() => setAttempt((n) => n + 1)}>Повторить</Button>
              : <Link className="btn btn-secondary" to={origin.to}>Вернуться к списку</Link>}
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <title>{`${doctor.fullName} — Моя клиника`}</title>
      {back}
      <div className="page-head">
        <div>
          <h1>{editing ? 'Изменение профиля' : 'Профиль врача'}</h1>
          <p>{doctor.fullName}</p>
        </div>
      </div>

      <section className="card adm-actions" aria-label="Вход врача в кабинет">
        <div className="adm-actions-info">
          <strong>Вход в кабинет</strong>
          <span className="adm-break">
            {doctor.account
              ? `${doctor.account.email}${doctor.account.twoFactorEnabled ? ', с кодом из приложения' : ''}`
              : 'доступ не открыт: врач не может войти в кабинет'}
          </span>
        </div>
        {!doctor.account && <Link className="btn btn-secondary" to="/doctor/settings"><Icon name="key" size={16} />Открыть доступ</Link>}
      </section>

      {editing ? (
        <DoctorProfileForm
          key={doctor.id}
          profile={doctor}
          specialties={state.specialties}
          asAdmin
          onSubmit={save}
          onUploadPhoto={async (file) => keep(await uploadAdminDoctorPhoto(doctor.id, file))}
          onRemovePhoto={async () => keep(await removeAdminDoctorPhoto(doctor.id))}
          onCancel={() => { setEditing(false); window.scrollTo(0, 0); }}
        />
      ) : (
        <DoctorProfileView
          profile={doctor}
          actions={<Button variant="primary" icon="pencil" onClick={() => { setEditing(true); window.scrollTo(0, 0); }}>Редактировать</Button>}
        />
      )}
    </>
  );
}
