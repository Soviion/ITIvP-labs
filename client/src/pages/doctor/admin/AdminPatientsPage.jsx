import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { fetchAdminPatients } from '../../../adminApi';
import { getErrorMessage, isCanceled } from '../../../api';
import { ageText, dotDate } from '../../../components/doctor/format';
import { PatientMark } from '../../../components/doctor/PatientBadge';
import Button from '../../../ui/Button';
import Icon from '../../../ui/Icon';
import Spinner from '../../../ui/Spinner';
import '../../../admin.css';
import useSearchText from './useSearchText';

// Администратор: все пациенты клиники с поиском. Поиск и номер страницы хранятся в адресе,
// поэтому после просмотра пациента список открывается там же, где его оставили
export default function AdminPatientsPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const search = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const writeSearch = useCallback((value) => setParams(value ? { q: value } : {}, { replace: true }), [setParams]);
  const [text, setText] = useSearchText(search, writeSearch);
  // state.request — на какой запрос пришёл ответ: пока он не совпадает с текущим, идёт загрузка
  const [state, setState] = useState({ request: '', result: null, error: '' });
  const [attempt, setAttempt] = useState(0);
  const request = JSON.stringify([search, page, attempt]);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminPatients({ search, page }, controller.signal)
      .then((result) => setState({ request, result, error: '' }))
      .catch((error) => { if (!isCanceled(error)) setState((prev) => ({ ...prev, request, error: getErrorMessage(error) })); });
    return () => controller.abort();
  }, [search, page, request]);

  const goTo = (next) => setParams({ ...(search ? { q: search } : {}), ...(next > 1 ? { page: String(next) } : {}) });
  const reset = () => { setText(''); setParams({}, { replace: true }); };

  const { result } = state;
  const rows = result?.data ?? [];
  // пока грузится новая страница, прежняя остаётся на экране: таблица не мигает
  const busy = state.request !== request;
  const failed = !busy && Boolean(state.error);
  const back = { to: `/doctor/admin/patients${location.search}`, label: 'Пациенты' };

  return (
    <>
      <title>Пациенты — Моя клиника</title>
      <div className="page-head">
        <div>
          <h1>Пациенты</h1>
          <p>{result ? `${search ? 'Найдено' : 'Всего'}: ${result.total}` : 'Все пациенты клиники'}</p>
        </div>
      </div>

      <section className="card dr-list">
        <div className="dr-toolbar">
          <label className="search">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="ФИО, телефон, почта или номер карты"
              aria-label="Поиск пациента по ФИО, телефону, почте или номеру карты"
            />
          </label>
          {busy && result && <span className="adm-busy" role="status"><Spinner size={16} />Обновляем…</span>}
        </div>

        {!result && !failed && (
          <div className="state" role="status"><div className="state-loading"><Spinner size={22} /><span>Загружаем пациентов…</span></div></div>
        )}

        {failed && (
          <div className="state state-center" role="alert">
            <span className="state-icon state-icon-error"><Icon name="wifiOff" size={26} /></span>
            <h3>Не удалось загрузить пациентов</h3>
            <p>{state.error}</p>
            <Button variant="primary" icon="refresh" onClick={() => setAttempt((n) => n + 1)}>Повторить</Button>
          </div>
        )}

        {!failed && result && rows.length === 0 && (
          <div className="state state-center">
            <span className="state-icon"><Icon name="search" size={26} /></span>
            <h3>{search ? 'Никого не нашли' : 'Пациентов пока нет'}</h3>
            <p>{search ? 'Проверьте написание или поищите по части фамилии, телефона или номера карты.' : 'Здесь появятся пациенты после регистрации.'}</p>
            {search && <Button onClick={reset}>Сбросить поиск</Button>}
          </div>
        )}

        {!failed && rows.length > 0 && (
          <>
            <div className="dr-table-wrap">
              <table className={`dr-table ${busy ? 'adm-stale' : ''}`} aria-label="Пациенты" aria-busy={busy}>
                <thead>
                  <tr>
                    <th scope="col">Пациент</th>
                    <th scope="col">Телефон</th>
                    <th scope="col">Личный кабинет</th>
                    <th scope="col">№ карты</th>
                    <th scope="col"><span className="dr-sr">Действия</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((patient) => (
                    <tr key={patient.id}>
                      <td>
                        <div className="dr-person">
                          <PatientMark patient={patient} />
                          <div>
                            <strong>{patient.fullName}</strong>
                            <span className="dr-sub">{dotDate(patient.birthDate)}, {ageText(patient.birthDate)}, {patient.gender === 'female' ? 'жен.' : 'муж.'}</span>
                          </div>
                        </div>
                      </td>
                      <td className="dr-nowrap">{patient.phone}</td>
                      <td>
                        {patient.account
                          ? <span className="adm-break">{patient.account.email}</span>
                          : <span className="dr-tag">Нет кабинета</span>}
                      </td>
                      <td className="dr-nowrap adm-mono">{patient.cardNumber ?? '—'}</td>
                      <td className="dr-actions">
                        <Link className="btn btn-secondary btn-sm" to={`/doctor/patients/${patient.id}`} state={{ back }} aria-label={`Открыть: ${patient.fullName}`}>Открыть</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {result.pages > 1 && (
              <nav className="adm-pager" aria-label="Страницы списка">
                <Button size="sm" icon="arrowLeft" disabled={busy || result.page <= 1} onClick={() => goTo(result.page - 1)}>Назад</Button>
                <span>Страница {result.page} из {result.pages}</span>
                <Button size="sm" disabled={busy || result.page >= result.pages} onClick={() => goTo(result.page + 1)}>Дальше</Button>
              </nav>
            )}
          </>
        )}
      </section>
    </>
  );
}
