import Banner from '../../ui/Banner';
import Button from '../../ui/Button';
import Icon from '../../ui/Icon';
import Spinner from '../../ui/Spinner';
import ExtractSheet from './ExtractSheet';
import { PERIOD_LABELS, fmtDate } from './format';

export default function ExtractsTab({ extracts, selected, onSelect, readOnly, busy, onIssue, onDownload, onPrint }) {
  const { items, error, retry } = extracts;
  const current = items?.find((item) => item.id === selected) ?? items?.[0] ?? null;

  if (error) {
    return (
      <div className="dr-gap">
        <Banner kind="error" action={<Button size="sm" onClick={retry}>Повторить</Button>}>{error}</Banner>
      </div>
    );
  }
  if (!items) {
    return <div className="state" role="status"><div className="state-loading"><Spinner size={22} /><span>Загружаем выписки…</span></div></div>;
  }

  return (
    <>
      {(!readOnly || current) && (
        <div className="dr-actions-bar">
          {!readOnly && <Button variant="primary" icon="plus" onClick={onIssue}>Оформить выписку</Button>}
          {current && (
            <>
              <span className="dr-spacer" />
              <Button icon="download" loading={busy === 'extract'} onClick={() => onDownload(current.id)}>Скачать Word</Button>
              <Button icon="copy" onClick={() => onPrint(`extract-${current.id}`)}>Печать</Button>
            </>
          )}
        </div>
      )}

      {!current ? (
        <div className="state state-center">
          <span className="state-icon"><Icon name="list" size={26} /></span>
          <h3>Выписок пока нет</h3>
          <p>{readOnly
            ? 'Врачи этому пациенту выписок не оформляли.'
            : 'Выписка соберёт сведения из личного дела — приёмы, диагнозы, назначения и направления — в компактный документ для печати.'}</p>
        </div>
      ) : (
        <>
          <ul className="dr-ref-list">
            {items.map((item) => (
              <li key={item.id}>
                <button type="button" className={current.id === item.id ? 'is-active' : ''} onClick={() => onSelect(item.id)}>
                  <strong>№ {item.number}</strong>
                  <span>{PERIOD_LABELS[item.period]}</span>
                  <small>{fmtDate(item.issuedAt)} · {item.doctor?.name}</small>
                </button>
              </li>
            ))}
          </ul>
          <div className="dr-paper">
            <ExtractSheet extract={current} />
          </div>
        </>
      )}
    </>
  );
}
