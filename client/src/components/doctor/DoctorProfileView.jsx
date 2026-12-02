import { experienceText, profileFor } from '../../data/doctorProfiles';
import DoctorPhoto from '../../ui/DoctorPhoto';
import '../../doctorProfile.css';

const NOT_SET = <span className="not-set">не указано</span>;

function Row({ label, children }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children || NOT_SET}</dd>
    </div>
  );
}

// Раздел показывается всегда: по пустому видно, что его ещё можно заполнить
function Block({ title, children, empty }) {
  return (
    <section className="dr-profile-block">
      <h3 className="dr-subhead">{title}</h3>
      {empty ? <p className="dr-profile-text">{NOT_SET}</p> : children}
    </section>
  );
}

function List({ title, items }) {
  return (
    <Block title={title} empty={!items.length}>
      <ul className="dr-profile-list">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
    </Block>
  );
}

// Профиль врача для чтения: свой в кабинете врача и чужой у администратора. actions — кнопки в шапке
export default function DoctorProfileView({ profile, actions }) {
  const view = profileFor(profile);
  const experience = experienceText(view);

  return (
    <section className="card dr-profile-card dr-pf-view">
      <div className="dr-profile-top">
        <DoctorPhoto look={view.look} photo={view.photo} size={120} rounded={4} label={profile.fullName} />
        <div>
          <h2>{profile.fullName || NOT_SET}</h2>
          <p className="muted">{view.position || NOT_SET}</p>
          {experience && <p className="dr-sub">{experience}</p>}
          {view.quote && <blockquote className="dr-pf-quote">«{view.quote}»</blockquote>}
        </div>
        {actions && <div className="dr-pf-actions">{actions}</div>}
      </div>

      <h3 className="dr-subhead">Основные данные</h3>
      <dl className="dr-info dr-info-wide">
        <Row label="Специальность">{profile.specialty?.name}</Row>
        <Row label="Почта (логин)">{profile.email}</Row>
        <Row label="Телефон">{profile.phone}</Row>
        <Row label="Начало практики">{view.startYear ? `${view.startYear} год` : null}</Row>
        <Row label="Запись на приём">{profile.isActive ? 'Открыта, врач виден пациентам' : 'Закрыта, врач не показывается пациентам'}</Row>
      </dl>

      <Block title="О враче" empty={!view.about}>
        <p className="dr-profile-text dr-pf-about">{view.about}</p>
      </Block>
      <List title="С чем можно обратиться" items={view.focus} />
      <List title="Образование" items={view.education.map((item) => `${item.year} — ${item.title}${item.note ? `, ${item.note}` : ''}`)} />
      <List title="Опыт работы" items={view.career.map((item) => `${item.years} — ${item.place}${item.role ? `, ${item.role}` : ''}`)} />
      <List title="Достижения" items={view.achievements} />
      <List title="Языки" items={view.languages} />
    </section>
  );
}
