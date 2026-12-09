import { useEffect, useState } from 'react';
import { getErrorMessage, isCanceled } from '../../api';
import DoctorProfileForm from '../../components/doctor/DoctorProfileForm';
import DoctorProfileView from '../../components/doctor/DoctorProfileView';
import { fetchOwnProfile, fetchSpecialtyList, removeOwnPhoto, saveOwnProfile, uploadOwnPhoto } from '../../doctorApi';
import Banner from '../../ui/Banner';
import Button from '../../ui/Button';
import Spinner from '../../ui/Spinner';
import { useToast } from '../../ui/toastContext';

// шапка кабинета (имя и специальность) слушает это событие и перечитывает данные врача
const announceChange = (profile) => window.dispatchEvent(new CustomEvent('clinic:doctor-profile-changed', { detail: profile }));

const INITIAL = { phase: 'loading', profile: null, isAdmin: false, specialties: [], error: '' };

// Свой профиль врача: просмотр и редактирование всего, что о нём видят пациенты, вместе с фото
export default function DoctorProfilePage() {
  const toast = useToast();
  const [state, setState] = useState(INITIAL);
  const [editing, setEditing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchOwnProfile(controller.signal), fetchSpecialtyList(controller.signal)])
      .then(([{ profile, isAdmin }, specialties]) => setState({ phase: 'ready', profile, isAdmin, specialties, error: '' }))
      .catch((error) => { if (!isCanceled(error)) setState({ ...INITIAL, phase: 'error', error: getErrorMessage(error) }); });
    return () => controller.abort();
  }, [reloadKey]);

  // сохраняет ответ сервера на странице и передаёт его дальше форме
  const apply = (profile) => {
    setState((prev) => ({ ...prev, profile }));
    announceChange(profile);
    return profile;
  };

  async function save(values) {
    const created = !state.profile.id;
    const profile = apply(await saveOwnProfile(values));
    setEditing(false);
    window.scrollTo(0, 0);
    toast.success(created ? 'Профиль создан. Теперь можно добавить фото' : 'Профиль сохранён');
    return profile;
  }

  const { profile, isAdmin, phase } = state;
  const isNew = Boolean(profile) && !profile.id;

  let content;
  if (phase === 'loading') {
    content = <div className="state" role="status"><div className="state-loading"><Spinner size={22} /><span>Загружаем профиль…</span></div></div>;
  } else if (phase === 'error') {
    content = (
      <Banner kind="error" title="Не удалось загрузить профиль" action={<Button size="sm" icon="refresh" onClick={() => { setState(INITIAL); setReloadKey((key) => key + 1); }}>Повторить</Button>}>
        {state.error}
      </Banner>
    );
  } else if (isAdmin) {
    content = (
      <section className="card">
        <div className="state state-center">
          <h3>Администратор</h3>
          <p>Профиль врача для этой учётной записи не ведётся. У администратора полный доступ к записям и личным делам.</p>
        </div>
      </section>
    );
  } else if (isNew || editing) {
    content = (
      <>
        {isNew && (
          <Banner kind="info" title="Профиль ещё не заполнен">
            Укажите фамилию, имя, специальность и телефон. После сохранения вы появитесь в списке врачей на сайте для пациентов.
          </Banner>
        )}
        <DoctorProfileForm
          key={profile.id ?? 'new'}
          profile={profile}
          specialties={state.specialties}
          onSubmit={save}
          onUploadPhoto={async (file) => apply(await uploadOwnPhoto(file))}
          onRemovePhoto={async () => apply(await removeOwnPhoto())}
          onCancel={isNew ? undefined : () => setEditing(false)}
        />
      </>
    );
  } else {
    content = (
      <DoctorProfileView
        profile={profile}
        actions={(
          <>
            <Button variant="primary" icon="pencil" onClick={() => setEditing(true)}>Редактировать</Button>
            {profile.isActive && <a className="btn btn-secondary" href={`/doctors/${profile.id}`} target="_blank" rel="noreferrer">Как видят пациенты</a>}
          </>
        )}
      />
    );
  }

  return (
    <>
      <title>Профиль — Моя клиника</title>
      <div className="page-head">
        <div>
          <h1>{editing ? 'Редактирование профиля' : 'Профиль'}</h1>
          <p>{isAdmin ? 'Ваши данные в клинике' : 'Эти сведения и фото пациенты видят на сайте «Твоя клиника»'}</p>
        </div>
      </div>
      {content}
    </>
  );
}
