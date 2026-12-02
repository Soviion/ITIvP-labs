import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/context';
import { useUnread } from '../realtime/hooks';
import Icon from '../ui/Icon';
import NotificationBadge from '../ui/NotificationBadge';

const PATIENT = [
  { to: '/', icon: 'calendar', label: 'Запись' },
  { to: '/cabinet/tickets', icon: 'ticket', label: 'Талоны' },
  { to: '/cabinet/card', icon: 'user', label: 'Карта' },
  { to: '/cabinet/history', icon: 'list', label: 'История' },
  { to: '/cabinet/questions', icon: 'message', label: 'Вопросы', badge: true },
];
const STAFF = [
  { to: '/', icon: 'calendar', label: 'Запись' },
  { to: '/staff', icon: 'list', label: 'Регистратура' },
  { to: '/cabinet/settings', icon: 'shield', label: 'Настройки' },
];
// «Войти» ведёт на главную к окну входа (/#login)
const GUEST = [
  { to: '/', icon: 'calendar', label: 'Запись' },
  { to: '/contacts', icon: 'info', label: 'Контакты' },
  { to: '/#login', icon: 'user', label: 'Войти' },
];

// Нижняя панель разделов на телефоне (на широком экране скрыта: там те же ссылки в шапке, см. mobile.css)
export default function MobileNav() {
  const { status, isStaff } = useAuth();
  const { pathname, hash } = useLocation();
  const unread = useUnread();
  const items = status !== 'authed' ? GUEST : isStaff ? STAFF : PATIENT;
  const current = hash === '#login' && status !== 'authed' ? '/#login' : pathname;
  // «Запись» и «Войти» ведут на одну страницу, поэтому подсветку считаем сами, а не через NavLink
  const isActive = (to) => current === to || (to !== '/' && current.startsWith(`${to}/`));

  return (
    <nav className="mobile-nav" aria-label="Разделы сайта">
      {items.map((item) => (
        <Link key={item.to} to={item.to} className={isActive(item.to) ? 'is-active' : ''} aria-current={isActive(item.to) ? 'page' : undefined}>
          <span className="mobile-nav-icon">
            <Icon name={item.icon} size={22} />
            {item.badge && <NotificationBadge count={unread.total} unit="непрочитанных бесед" />}
          </span>
          <span className="mobile-nav-label">{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}
