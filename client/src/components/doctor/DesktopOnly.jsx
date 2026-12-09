import { useState } from 'react';
import { isHandheld } from '../../utils/device';
import Icon from '../../ui/Icon';
import { ClinicMark } from './DoctorLayout';
import '../../doctor.css';

function Notice({ narrow = false }) {
  return (
    <main className="dr-gate" id={narrow ? undefined : 'main-content'} tabIndex={-1}>
      {!narrow && <title>Кабинет врача открывается на компьютере — Моя клиника</title>}
      <div className="dr-gate-card">
        <div className="dr-gate-brand">
          <ClinicMark size={30} />
          <span>Моя клиника</span>
        </div>
        <Icon name="monitor" size={56} strokeWidth={1.4} className="dr-gate-icon" />
        <h1>Кабинет врача открывается только на компьютере</h1>
        <p>Это стационарное рабочее место: личные дела, оформление приёма и печать документов рассчитаны на экран компьютера.</p>
        {narrow && <p className="dr-gate-hint">Если вы за компьютером, разверните окно браузера или уменьшите масштаб (Ctrl и «−»). Введённые данные не пропадут.</p>}
        {/* обычная ссылка, а не Link: сайт пациентов открывается с чистого листа, вне кабинета врача */}
        <a href="/" className="btn btn-primary btn-block">Перейти на сайт «Твоя клиника»</a>
      </div>
    </main>
  );
}

// Мобильной версии кабинета врача нет.
//  — телефон или планшет: кабинет вообще не запускается (ни формы входа, ни запросов, ни сокета), только это сообщение;
//  — компьютер с очень узким окном: кабинет скрывается стилями, но остаётся смонтированным,
//    чтобы недописанный приём не пропал, пока окно не развернут обратно.
// Это ограничение интерфейса, а не защита: доступ к данным по-прежнему проверяет сервер.
export default function DesktopOnly({ children }) {
  const [handheld] = useState(isHandheld);
  if (handheld) return <Notice />;
  return (
    <>
      <div className="dr-desktop">{children}</div>
      <div className="dr-narrow"><Notice narrow /></div>
    </>
  );
}
