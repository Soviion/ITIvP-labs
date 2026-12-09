import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { fetchDoctor, getErrorMessage, isCanceled } from '../api';
import { experienceText, profileFor } from '../data/doctorProfiles';
import { fullName, shortName } from '../utils/appointments';
import { readPendingSlot, updatePendingSlot } from '../utils/pendingSlot';
import AskDoctorButton from '../components/questions/AskDoctorButton';
import Banner from '../ui/Banner';
import Button from '../ui/Button';
import DoctorPhoto from '../ui/DoctorPhoto';
import Icon from '../ui/Icon';
import Spinner from '../ui/Spinner';
import '../doctorProfile.css';

function Section({ title, children }) {
  return (
    <section className="card section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Timeline({ items, render }) {
  return (
    <ol className="timeline">
      {items.map((item, index) => (
        <li key={index}>
          <span className="timeline-year">{render.when(item)}</span>
          <div>
            <strong>{render.title(item)}</strong>
            {render.note(item) && <span>{render.note(item)}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

// Профиль врача: кто это, где учился и работал, чем может помочь. Сведения и фото врач заполняет в своём кабинете,
// незаполненные разделы не показываются.
// Выбранные на главной врач, дата и время сохраняются, поэтому вернуться можно по хлебным крошкам или кнопке «Назад».
export default function DoctorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState({ status: 'loading', doctor: null, error: '' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchDoctor(id, controller.signal)
      .then((doctor) => setState({ status: 'ready', doctor, error: '' }))
      .catch((error) => { if (!isCanceled(error)) setState({ status: 'error', doctor: null, error: getErrorMessage(error) }); });
    return () => controller.abort();
  }, [id, reloadKey]);

  // при прямом заходе по ссылке имя врача в хлебных крошках появляется после загрузки
  const loadedName = state.doctor ? shortName(state.doctor) : null;
  useEffect(() => {
    if (loadedName && location.state?.name !== loadedName) navigate(location.pathname, { replace: true, state: { name: loadedName } });
  }, [loadedName, location.pathname, location.state?.name, navigate]);

  if (state.status === 'loading') {
    return <section className="card"><div className="state"><div className="state-loading"><Spinner size={22} /><span>Загружаем профиль врача…</span></div></div></section>;
  }
  if (state.status === 'error') {
    return (
      <Banner kind="error" title="Не удалось загрузить профиль" action={<Button size="sm" onClick={() => { setState({ status: 'loading', doctor: null, error: '' }); setReloadKey((k) => k + 1); }}>Повторить</Button>}>
        {state.error}
      </Banner>
    );
  }

  const { doctor } = state;
  const profile = profileFor(doctor);
  const experience = experienceText(profile);

  // две колонки: слева о враче, справа учёба и работа; пустая колонка не занимает места
  const story = [
    profile.about && <Section key="about" title="О враче"><p className="section-text dr-pf-about">{profile.about}</p></Section>,
    profile.focus.length > 0 && (
      <Section key="focus" title="С чем можно обратиться">
        <ul className="check-list">
          {profile.focus.map((item) => <li key={item}><Icon name="check" size={15} strokeWidth={3} />{item}</li>)}
        </ul>
      </Section>
    ),
    profile.achievements.length > 0 && (
      <Section key="achievements" title="Достижения">
        <ul className="check-list star">
          {profile.achievements.map((item) => <li key={item}><Icon name="award" size={15} />{item}</li>)}
        </ul>
      </Section>
    ),
  ].filter(Boolean);
  const path = [
    profile.education.length > 0 && (
      <Section key="education" title="Образование">
        <Timeline items={profile.education} render={{ when: (i) => i.year, title: (i) => i.title, note: (i) => i.note }} />
      </Section>
    ),
    profile.career.length > 0 && (
      <Section key="career" title="Опыт работы">
        <Timeline items={profile.career} render={{ when: (i) => i.years, title: (i) => i.place, note: (i) => i.role }} />
      </Section>
    ),
  ].filter(Boolean);
  const columns = [story, path].filter((column) => column.length > 0);

  // «Записаться к этому врачу»: подставляем врача в черновик (дату и время сохраняем, если врач тот же)
  function chooseDoctor() {
    const draft = readPendingSlot();
    updatePendingSlot(draft?.doctorId === doctor.id ? draft : { doctorId: doctor.id, date: null, time: null });
    navigate('/');
  }

  return (
    <>
      <title>{`${fullName(doctor)} — Твоя клиника`}</title>
      <section className="card doctor-hero">
        <DoctorPhoto look={profile.look} photo={profile.photo} size={168} rounded={20} label={fullName(doctor)} />
        <div className="doctor-hero-main">
          <span className="doctor-badge">{doctor.specialty?.name}</span>
          <h1>{fullName(doctor)}</h1>
          <p className="doctor-position">{profile.position}</p>
          {profile.quote && <blockquote>«{profile.quote}»</blockquote>}
          {(experience || profile.languages.length > 0) && (
            <div className="doctor-facts">
              {experience && <span><Icon name="award" size={15} /> {experience}</span>}
              {profile.startYear && <span><Icon name="clock" size={15} /> Практика с {profile.startYear} года</span>}
              {profile.languages.length > 0 && <span><Icon name="user" size={15} /> {profile.languages.join(', ')}</span>}
            </div>
          )}
          <div className="doctor-actions">
            <Button variant="primary" icon="calendar" onClick={chooseDoctor}>Записаться к врачу</Button>
            <AskDoctorButton doctor={doctor} />
            <Link to="/" className="btn btn-secondary"><Icon name="arrowLeft" size={16} />Назад к записи</Link>
          </div>
        </div>
      </section>

      {columns.length > 0 && (
        <div className={`doctor-cols ${columns.length === 1 ? 'is-single' : ''}`}>
          {columns.map((column) => <div key={column[0].key} className="stack">{column}</div>)}
        </div>
      )}
    </>
  );
}
