import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchAdminDoctors } from '../../../adminApi';
import { getErrorMessage, isCanceled } from '../../../api';
import { profileFor } from '../../../data/doctorProfiles';
import Button from '../../../ui/Button';
import DoctorPhoto from '../../../ui/DoctorPhoto';
import Icon from '../../../ui/Icon';
import Spinner from '../../../ui/Spinner';
import '../../../admin.css';
import useSearchText from './useSearchText';

const plain = (text) => String(text ?? '').toLowerCase().replaceAll('ё', 'е');

// Поиск по ФИО, почте и телефону (телефон — в любом написании)
function matches(doctor, query) {
  const text = plain(query).trim();
  if (!text) return true;
  const digits = text.replace(/\D/g, '');
  if (digits.length >= 3 && /^[\d\s()+-]+$/.test(text)) return String(doctor.phone ?? '').replace(/\D/g, '').includes(digits);
  const haystack = plain(`${doctor.fullName} ${doctor.email}`);
  return text.split(/\s+/).every((word) => haystack.includes(word));
}

// Администратор: все врачи клиники, включая тех, кто сейчас не ведёт приём. Фильтры хранятся в адресе
export default function AdminDoctorsPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const specialty = params.get('specialty') ?? '';
  const status = params.get('status') ?? '';
  const [answer, setAnswer] = useState({ attempt: -1, phase: 'loading', doctors: [], unfilled: [], error: '' });
  const [attempt, setAttempt] = useState(0);
  // после «Повторить», пока нет нового ответа, снова показывается загрузка
  const state = answer.attempt === attempt ? answer : { ...answer, phase: 'loading' };

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminDoctors(controller.signal)
      .then((result) => setAnswer({ attempt, phase: 'ready', doctors: result.data, unfilled: result.unfilled, error: '' }))
      .catch((error) => { if (!isCanceled(error)) setAnswer({ attempt, phase: 'error', doctors: [], unfilled: [], error: getErrorMessage(error) }); });
    return () => controller.abort();
  }, [attempt]);

  const setFilter = useCallback((name, value) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(name, value);
    else next.delete(name);
    return next;
  }, { replace: true }), [setParams]);
  const writeSearch = useCallback((value) => setFilter('q', value), [setFilter]);
  // список фильтруется по тому, что в поле, сразу; в адрес запрос попадает после паузы
  const [text, setText] = useSearchText(query, writeSearch);

  const specialties = useMemo(
    () => [...new Set(state.doctors.map((doctor) => doctor.specialty?.name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')),
    [state.doctors],
  );
  const visible = state.doctors.filter((doctor) => (
    matches(doctor, text)
    && (!specialty || doctor.specialty?.name === specialty)
    && (!status || (status === 'active') === Boolean(doctor.isActive))
  ));
  const filtered = Boolean(text.trim() || specialty || status);
  // «Назад» из профиля возвращает список с теми же фильтрами, даже если запрос ещё не успел попасть в адрес
  const kept = new URLSearchParams(params);
  if (text.trim()) kept.set('q', text.trim());
  else kept.delete('q');
  const back = { to: `/doctor/admin/doctors${kept.size ? `?${kept}` : ''}`, label: 'Врачи' };
  const resetFilters = () => { setText(''); setParams({}, { replace: true }); };

  return (
    <>
      <title>Врачи — Моя клиника</title>
      <div className="page-head">
        <div>
          <h1>Врачи</h1>
          <p>{state.phase === 'ready' ? `${filtered ? `Показано: ${visible.length} из ${state.doctors.length}` : `Всего: ${state.doctors.length}`}` : 'Все врачи клиники'}</p>
        </div>
        <Link className="btn btn-secondary" to="/doctor/settings"><Icon name="plus" size={16} />Открыть доступ врачу</Link>
      </div>

      <section className="card dr-list">
        <div className="dr-toolbar">
          <label className="search">
            <Icon name="search" size={16} />
            <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="ФИО, телефон или почта" aria-label="Поиск врача по ФИО, телефону или почте" />
          </label>
          <select className="select" value={specialty} onChange={(event) => setFilter('specialty', event.target.value)} aria-label="Фильтр по специальности">
            <option value="">Все специальности</option>
            {specialties.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <select className="select" value={status} onChange={(event) => setFilter('status', event.target.value)} aria-label="Фильтр по приёму">
            <option value="">Все врачи</option>
            <option value="active">Ведут приём</option>
            <option value="inactive">Не ведут приём</option>
          </select>
        </div>

        {state.phase === 'loading' && (
          <div className="state" role="status"><div className="state-loading"><Spinner size={22} /><span>Загружаем врачей…</span></div></div>
        )}

        {state.phase === 'error' && (
          <div className="state state-center" role="alert">
            <span className="state-icon state-icon-error"><Icon name="wifiOff" size={26} /></span>
            <h3>Не удалось загрузить врачей</h3>
            <p>{state.error}</p>
            <Button variant="primary" icon="refresh" onClick={() => setAttempt((n) => n + 1)}>Повторить</Button>
          </div>
        )}

        {state.phase === 'ready' && visible.length === 0 && (
          <div className="state state-center">
            <span className="state-icon"><Icon name="search" size={26} /></span>
            <h3>{filtered ? 'Никого не нашли' : 'Врачей пока нет'}</h3>
            <p>{filtered ? 'Измените запрос или фильтры.' : 'Здесь появятся врачи из справочника клиники.'}</p>
            {filtered && <Button onClick={resetFilters}>Сбросить фильтры</Button>}
          </div>
        )}

        {state.phase === 'ready' && visible.length > 0 && (
          <div className="dr-table-wrap">
            <table className="dr-table" aria-label="Врачи">
              <thead>
                <tr>
                  <th scope="col">Врач</th>
                  <th scope="col">Контакты</th>
                  <th scope="col">Приём</th>
                  <th scope="col">Вход в кабинет</th>
                  <th scope="col"><span className="dr-sr">Действия</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((doctor) => {
                  const look = profileFor(doctor);
                  return (
                    <tr key={doctor.id}>
                      <td>
                        <div className="dr-person">
                          <DoctorPhoto look={look.look} photo={look.photo} size={44} rounded={4} />
                          <div>
                            <strong>{doctor.fullName}</strong>
                            <span className="dr-sub">{doctor.specialty?.name}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="dr-nowrap">{doctor.phone}</span>
                        <span className="dr-sub adm-break">{doctor.email}</span>
                      </td>
                      <td>
                        {doctor.isActive
                          ? <span className="dr-tag dr-tag-ok"><Icon name="check" size={13} />Ведёт приём</span>
                          : <span className="dr-tag">Не ведёт</span>}
                      </td>
                      <td>
                        {doctor.account
                          ? <><span>Открыт</span><span className="dr-sub">{doctor.account.twoFactorEnabled ? 'с кодом из приложения' : 'по паролю'}</span></>
                          : <span className="dr-tag">Не открыт</span>}
                      </td>
                      <td className="dr-actions">
                        <Link className="btn btn-secondary btn-sm" to={`/doctor/admin/doctors/${doctor.id}`} state={{ back }} aria-label={`Открыть профиль: ${doctor.fullName}`}>Профиль</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {state.phase === 'ready' && state.unfilled.length > 0 && (
        <section className="card adm-unfilled">
          <header className="dr-panel-head">
            <h2>Доступ открыт, профиль не заполнен</h2>
            <span className="dr-sub">Карточка появится в списке, когда врач заполнит профиль в своём кабинете</span>
          </header>
          <ul>
            {state.unfilled.map((account) => <li key={account.id}><Icon name="mail" size={15} /><span className="adm-break">{account.email}</span></li>)}
          </ul>
        </section>
      )}
    </>
  );
}
