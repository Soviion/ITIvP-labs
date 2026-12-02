import { useEffect, useMemo, useRef, useState } from 'react';
import { getErrorMessage, getFieldErrors } from '../../api';
import { AVATAR_LIMITS, checkAvatarFile } from '../../avatarApi';
import { profileFor } from '../../data/doctorProfiles';
import Banner from '../../ui/Banner';
import Button from '../../ui/Button';
import DoctorPhoto from '../../ui/DoctorPhoto';
import Field from '../../ui/Field';
import PasswordField from '../../ui/PasswordField';
import PhoneInput from '../../ui/PhoneInput';
import { useToast } from '../../ui/toastContext';
import { formatPhone, isPhoneEmpty } from '../../utils/phone';
import ConfirmDialog from '../ConfirmDialog';
import '../../doctorProfile.css';

// Ограничения совпадают с серверными (services/doctorProfile.js)
const ABOUT_MAX = 2000;
const ROW_SECTIONS = [
  {
    name: 'education',
    title: 'Образование',
    add: 'Добавить учёбу',
    empty: 'Пока ничего не добавлено. Укажите вуз, интернатуру, курсы.',
    max: 15,
    layout: 'education',
    columns: [
      { key: 'year', label: 'Год', maxLength: 4, inputMode: 'numeric', placeholder: '2010' },
      { key: 'title', label: 'Учебное заведение или курс', maxLength: 200 },
      { key: 'note', label: 'Уточнение', maxLength: 200, optional: true },
    ],
  },
  {
    name: 'career',
    title: 'Опыт работы',
    add: 'Добавить место работы',
    empty: 'Пока ничего не добавлено. Укажите, где и кем вы работали.',
    max: 15,
    layout: 'career',
    columns: [
      { key: 'years', label: 'Годы', maxLength: 40, placeholder: '2015 – наст. время' },
      { key: 'place', label: 'Место работы', maxLength: 200 },
      { key: 'role', label: 'Должность', maxLength: 200, optional: true },
    ],
  },
];
const STRING_SECTIONS = [
  { name: 'focus', title: 'С чем можно обратиться', add: 'Добавить направление', item: 'Направление', max: 12, maxLength: 160 },
  { name: 'achievements', title: 'Достижения', add: 'Добавить достижение', item: 'Достижение', max: 12, maxLength: 160 },
  { name: 'languages', title: 'Языки', add: 'Добавить язык', item: 'Язык', max: 10, maxLength: 40 },
];

// У строк списков есть постоянный ключ: иначе после удаления строки React перепутает поля соседних
let rowKey = 0;
const keyed = (row) => { rowKey += 1; return { ...row, _key: rowKey }; };

const toDraft = (profile) => ({
  lastName: profile.lastName ?? '',
  firstName: profile.firstName ?? '',
  middleName: profile.middleName ?? '',
  specialtyId: String(profile.specialtyId ?? ''),
  position: profile.position ?? '',
  startYear: String(profile.startYear ?? ''),
  phone: formatPhone(profile.phone ?? ''),
  email: profile.email ?? '',
  quote: profile.quote ?? '',
  about: profile.about ?? '',
  isActive: profile.isActive ?? true,
  education: (profile.education ?? []).map((row) => keyed({ year: row.year ?? '', title: row.title ?? '', note: row.note ?? '' })),
  career: (profile.career ?? []).map((row) => keyed({ years: row.years ?? '', place: row.place ?? '', role: row.role ?? '' })),
  ...Object.fromEntries(STRING_SECTIONS.map(({ name }) => [name, (profile[name] ?? []).map((text) => keyed({ text }))])),
});

// То, что уходит на сервер. Пустые строки списков отбросит сам сервер: так номера строк в ошибках совпадают с формой
function toValues(draft, { asAdmin }) {
  const { isActive, education, career, ...fields } = draft;
  const withoutKey = (rows) => rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => key !== '_key')));
  return {
    ...fields,
    specialtyId: draft.specialtyId ? Number(draft.specialtyId) : null,
    phone: isPhoneEmpty(draft.phone) ? '' : draft.phone,
    education: withoutKey(education),
    career: withoutKey(career),
    ...Object.fromEntries(STRING_SECTIONS.map(({ name }) => [name, draft[name].map((row) => row.text)])),
    ...(asAdmin ? { isActive } : {}),
  };
}

function Card({ title, hint, children }) {
  return (
    <section className="card dr-pf-card">
      <header className="dr-panel-head">
        <h2>{title}</h2>
        {hint && <span className="dr-sub">{hint}</span>}
      </header>
      <div className="dr-pf-body">{children}</div>
    </section>
  );
}

function RowTools({ index, count, label, onMove, onRemove }) {
  return (
    <div className="dr-pf-tools">
      <Button size="sm" variant="ghost" icon="chevronDown" className="dr-pf-up" disabled={index === 0} onClick={() => onMove(index, -1)} aria-label={`${label} ${index + 1}: выше`} title="Выше" />
      <Button size="sm" variant="ghost" icon="chevronDown" disabled={index === count - 1} onClick={() => onMove(index, 1)} aria-label={`${label} ${index + 1}: ниже`} title="Ниже" />
      <Button size="sm" variant="ghost" icon="trash" className="btn-danger-ghost" onClick={() => onRemove(index)} aria-label={`${label} ${index + 1}: удалить`} title="Удалить" />
    </div>
  );
}

// Фото сохраняется сразу, отдельно от остальных полей: выбор файла → предпросмотр → «Загрузить»
function PhotoBlock({ profile, asAdmin, onUpload, onRemove, disabled }) {
  const toast = useToast();
  const inputRef = useRef(null);
  const [current, setCurrent] = useState(profile);
  const [draft, setDraft] = useState(null); // { file, url }
  const [busy, setBusy] = useState(null); // 'upload' | 'remove'
  const [error, setError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => () => { if (draft?.url) URL.revokeObjectURL(draft.url); }, [draft]);

  if (!profile.id) {
    return <p className="muted">Фото можно добавить после того, как профиль будет сохранён в первый раз.</p>;
  }

  const view = profileFor(current);
  const hasPhoto = Boolean(current.photoVersion);

  async function pick(file) {
    setError('');
    if (!file) return;
    const problem = await checkAvatarFile(file);
    if (problem) {
      setDraft(null);
      setError(problem);
      return;
    }
    setDraft({ file, url: URL.createObjectURL(file) });
  }

  async function run(kind, action, successText) {
    setBusy(kind);
    setError('');
    try {
      setCurrent(await action());
      setDraft(null);
      toast.success(successText);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="dr-pf-photo">
      {draft
        ? <img className="dr-pf-preview" src={draft.url} alt="Предпросмотр нового фото" width={120} height={120} />
        : <DoctorPhoto look={view.look} photo={view.photo} size={120} rounded={4} label={hasPhoto ? (asAdmin ? 'Фото врача' : 'Ваше фото') : 'Фото не загружено, показывается рисованный портрет'} />}
      <div className="dr-pf-photo-side">
        {error && <Banner kind="error">{error}</Banner>}
        <div className="dr-head-actions">
          {draft ? (
            <>
              <Button variant="primary" icon="check" loading={busy === 'upload'} onClick={() => run('upload', () => onUpload(draft.file), 'Фото сохранено')}>Загрузить</Button>
              <Button disabled={Boolean(busy)} onClick={() => setDraft(null)}>Отмена</Button>
            </>
          ) : (
            <>
              <Button disabled={disabled || Boolean(busy)} onClick={() => inputRef.current?.click()}>{hasPhoto ? 'Заменить фото' : 'Выбрать фото'}</Button>
              {hasPhoto && <Button icon="trash" loading={busy === 'remove'} disabled={disabled || Boolean(busy)} onClick={() => setConfirmRemove(true)}>Удалить фото</Button>}
            </>
          )}
        </div>
        <p className="field-hint">
          {AVATAR_LIMITS.typeLabel}, до {AVATAR_LIMITS.maxBytes / 1024 / 1024} МБ, не меньше {AVATAR_LIMITS.minSide}×{AVATAR_LIMITS.minSide} пикселей.
          Фото обрезается до квадрата и сохраняется сразу, кнопку «Сохранить» нажимать не нужно.
        </p>
        <input ref={inputRef} type="file" accept={AVATAR_LIMITS.types.join(',')} hidden onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ''; }} />
      </div>
      <ConfirmDialog
        open={confirmRemove}
        title="Удалить фото?"
        confirmLabel="Удалить"
        danger
        onClose={() => setConfirmRemove(false)}
        onConfirm={() => { setConfirmRemove(false); run('remove', onRemove, 'Фото удалено'); }}
      >
        <p>Вместо фото пациенты будут видеть рисованный портрет.</p>
      </ConfirmDialog>
    </div>
  );
}

/**
 * Редактирование профиля врача целиком: свой профиль в кабинете и чужой у администратора.
 *   profile — объект профиля из API (profile.id = null, если карточки ещё нет: тогда создаётся новая);
 *   specialties — [{ id, name }];
 *   asAdmin — показывает переключатель «Запись на приём» и не спрашивает пароль при смене почты;
 *   onSubmit(values) → Promise<profile>; ошибки полей берутся из отклонённого промиса;
 *   onUploadPhoto(file) → Promise<profile>, onRemovePhoto() → Promise<profile>;
 *   onCancel — если не передан, кнопки «Отмена» нет.
 * Начальные значения берутся из profile один раз: чтобы показать другого врача, задайте компоненту key={profile.id}.
 */
export default function DoctorProfileForm({ profile, specialties, asAdmin = false, onSubmit, onUploadPhoto, onRemovePhoto, onCancel }) {
  const [draft, setDraft] = useState(() => toDraft(profile));
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const [failures, setFailures] = useState(0);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const formRef = useRef(null);

  const isNew = !profile.id;
  const initial = useMemo(() => JSON.stringify(toValues(toDraft(profile), { asAdmin })), [profile, asAdmin]);
  const dirty = JSON.stringify(toValues(draft, { asAdmin })) !== initial;
  // почта — это логин: врач подтверждает её смену своим паролем
  const needsPassword = !asAdmin && !isNew && draft.email.trim().toLowerCase() !== (profile.email ?? '').toLowerCase();

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // после неудачного сохранения переходим к первому полю с ошибкой: форма длинная, и его может быть не видно
  useEffect(() => {
    if (!failures) return;
    const target = formRef.current?.querySelector('[aria-invalid="true"]') ?? formRef.current?.querySelector('.banner-error');
    target?.scrollIntoView({ block: 'center' });
    target?.focus?.({ preventScroll: true });
  }, [failures]);

  const clearErrors = (match) => setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([field]) => !match(field))));
  const setValue = (name, value) => {
    setDraft((prev) => ({ ...prev, [name]: value }));
    clearErrors((field) => field === name);
  };
  const bind = (name) => ({ value: draft[name], onChange: (event) => setValue(name, event.target.value) });

  // любое изменение состава списка сдвигает номера строк, поэтому ошибки этого списка убираются
  const changeList = (name, change) => {
    setDraft((prev) => ({ ...prev, [name]: change(prev[name]) }));
    clearErrors((field) => field === name || field.startsWith(`${name}.`));
  };
  const addRow = (name, row) => changeList(name, (rows) => [...rows, keyed(row)]);
  const removeRow = (name) => (index) => changeList(name, (rows) => rows.filter((_, i) => i !== index));
  const moveRow = (name) => (index, step) => changeList(name, (rows) => {
    const next = [...rows];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    return next;
  });
  const setCell = (name, index, key, value) => {
    setDraft((prev) => ({ ...prev, [name]: prev[name].map((row, i) => (i === index ? { ...row, [key]: value } : row)) }));
    clearErrors((field) => field === name || field === `${name}.${index}.${key}` || field === `${name}.${index}`);
  };

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setProblem('');
    setErrors({});
    try {
      await onSubmit({ ...toValues(draft, { asAdmin }), ...(needsPassword ? { currentPassword: password } : {}) });
      setSaving(false);
    } catch (error) {
      setErrors(getFieldErrors(error));
      setProblem(getErrorMessage(error));
      setSaving(false);
      setFailures((count) => count + 1);
    }
  }

  return (
    <form ref={formRef} className="dr-pf-form" onSubmit={submit} noValidate>
      <Card title="Фото">
        <PhotoBlock profile={profile} asAdmin={asAdmin} onUpload={onUploadPhoto} onRemove={onRemovePhoto} disabled={saving} />
      </Card>

      <Card title="Основные данные" hint="Фамилия, имя, специальность и должность видны пациентам">
        <div className="dr-pf-grid-3">
          <Field label="Фамилия" error={errors.lastName}>{(props) => <input {...props} {...bind('lastName')} maxLength={60} />}</Field>
          <Field label="Имя" error={errors.firstName}>{(props) => <input {...props} {...bind('firstName')} maxLength={60} />}</Field>
          <Field label="Отчество" optional error={errors.middleName}>{(props) => <input {...props} {...bind('middleName')} maxLength={60} />}</Field>
        </div>
        <div className="dr-pf-grid-2">
          <Field label="Специальность" error={errors.specialtyId}>
            {(props) => (
              <select {...props} className="select" {...bind('specialtyId')}>
                <option value="">Выберите специальность</option>
                {specialties.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            )}
          </Field>
          <Field label="Начало практики, год" optional error={errors.startYear} hint="По нему считается стаж">
            {(props) => <input {...props} value={draft.startYear} onChange={(event) => setValue('startYear', event.target.value.replace(/\D/g, ''))} inputMode="numeric" maxLength={4} />}
          </Field>
        </div>
        <Field label="Должность и категория" optional error={errors.position} hint="Например: врач-терапевт высшей квалификационной категории">
          {(props) => <input {...props} {...bind('position')} maxLength={160} />}
        </Field>
        {asAdmin && (
          <label className="dr-pf-check">
            <input type="checkbox" checked={draft.isActive} onChange={(event) => setValue('isActive', event.target.checked)} />
            <span>Запись открыта: врач показывается пациентам на сайте</span>
          </label>
        )}
      </Card>

      <Card title="Контакты">
        <div className="dr-pf-grid-2">
          <Field label="Телефон" error={errors.phone}>
            {(props) => <PhoneInput {...props} value={draft.phone} onChange={(value) => setValue('phone', value)} />}
          </Field>
          <Field
            label="Почта (логин)"
            error={errors.email}
            hint={isNew ? 'Совпадает с логином вашей учётной записи; изменить можно после сохранения профиля' : 'Этой почтой выполняется вход в кабинет врача'}
          >
            {(props) => <input {...props} {...bind('email')} type="email" maxLength={120} disabled={isNew} autoComplete="off" />}
          </Field>
        </div>
        {needsPassword && (
          <div className="dr-pf-grid-2">
            <PasswordField
              label="Текущий пароль"
              value={password}
              onChange={(value) => { setPassword(value); clearErrors((field) => field === 'currentPassword'); }}
              error={errors.currentPassword}
              autoComplete="current-password"
            />
            <p className="field-hint dr-pf-note">Вы меняете почту. После сохранения входить в кабинет нужно будет с новой почтой, пароль останется прежним.</p>
          </div>
        )}
      </Card>

      <Card title="О себе">
        <Field label="Девиз или цитата" optional error={errors.quote} hint="Показывается крупно рядом с фото">
          {(props) => <input {...props} {...bind('quote')} maxLength={200} />}
        </Field>
        <Field label="О враче" optional error={errors.about} hint={`${draft.about.length} из ${ABOUT_MAX} символов`}>
          {(props) => <textarea {...props} {...bind('about')} rows={6} maxLength={ABOUT_MAX} />}
        </Field>
      </Card>

      {ROW_SECTIONS.map((section) => (
        <Card key={section.name} title={section.title}>
          {draft[section.name].length === 0 && <p className="muted">{section.empty}</p>}
          <ol className="dr-pf-rows">
            {draft[section.name].map((row, index) => (
              <li key={row._key} className={`dr-pf-row dr-pf-row-${section.layout}`}>
                {section.columns.map((column) => (
                  <Field key={column.key} label={column.label} optional={column.optional} error={errors[`${section.name}.${index}.${column.key}`]}>
                    {(props) => (
                      <input
                        {...props}
                        value={row[column.key]}
                        onChange={(event) => setCell(section.name, index, column.key, event.target.value)}
                        maxLength={column.maxLength}
                        inputMode={column.inputMode}
                        placeholder={column.placeholder}
                      />
                    )}
                  </Field>
                ))}
                <RowTools index={index} count={draft[section.name].length} label={section.title} onMove={moveRow(section.name)} onRemove={removeRow(section.name)} />
              </li>
            ))}
          </ol>
          {errors[section.name] && <p className="field-error" role="alert">{errors[section.name]}</p>}
          <div>
            <Button
              size="sm"
              icon="plus"
              disabled={draft[section.name].length >= section.max}
              onClick={() => addRow(section.name, Object.fromEntries(section.columns.map((column) => [column.key, ''])))}
            >
              {section.add}
            </Button>
          </div>
        </Card>
      ))}

      {STRING_SECTIONS.map((section) => (
        <Card key={section.name} title={section.title}>
          {draft[section.name].length === 0 && <p className="muted">Пока ничего не добавлено.</p>}
          <ol className="dr-pf-rows">
            {draft[section.name].map((row, index) => (
              <li key={row._key} className="dr-pf-row dr-pf-row-single">
                <div className={`field ${errors[`${section.name}.${index}`] ? 'has-error' : ''}`}>
                  <input
                    value={row.text}
                    onChange={(event) => setCell(section.name, index, 'text', event.target.value)}
                    maxLength={section.maxLength}
                    aria-label={`${section.item} ${index + 1}`}
                    aria-invalid={errors[`${section.name}.${index}`] ? true : undefined}
                  />
                  {errors[`${section.name}.${index}`] && <p className="field-error" role="alert">{errors[`${section.name}.${index}`]}</p>}
                </div>
                <RowTools index={index} count={draft[section.name].length} label={section.item} onMove={moveRow(section.name)} onRemove={removeRow(section.name)} />
              </li>
            ))}
          </ol>
          {errors[section.name] && <p className="field-error" role="alert">{errors[section.name]}</p>}
          <div>
            <Button size="sm" icon="plus" disabled={draft[section.name].length >= section.max} onClick={() => addRow(section.name, { text: '' })}>{section.add}</Button>
          </div>
        </Card>
      ))}

      {/* панель сохранения всегда у нижнего края окна */}
      <div className="dr-pf-save">
        {problem
          ? <Banner kind="error">{problem}</Banner>
          : <span className="muted">{dirty ? 'Есть несохранённые изменения' : 'Изменений нет'}</span>}
        <div className="dr-head-actions">
          {onCancel && <Button disabled={saving} onClick={() => (dirty ? setConfirmLeave(true) : onCancel())}>{dirty ? 'Отмена' : 'Закрыть'}</Button>}
          <Button type="submit" variant="primary" loading={saving} disabled={!dirty}>{isNew ? 'Создать профиль' : 'Сохранить'}</Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLeave}
        title="Выйти без сохранения?"
        confirmLabel="Не сохранять"
        danger
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => { setConfirmLeave(false); onCancel(); }}
      >
        <p>Изменения в полях будут потеряны.</p>
      </ConfirmDialog>
    </form>
  );
}
