import { Outlet } from 'react-router-dom';

// Обёртка разделов личного кабинета. Своего меню у неё нет: переходы — в шапке сайта и в хлебных крошках
export default function CabinetLayout() {
  return (
    <div className="cabinet">
      <Outlet />
    </div>
  );
}
