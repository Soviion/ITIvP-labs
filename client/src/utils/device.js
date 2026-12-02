const matches = (query) => window.matchMedia?.(query).matches ?? false;

// Телефон или планшет. Смотрим на само устройство, а не на ширину окна: телефон в режиме «Версия для ПК»
// сообщает широкий экран и десктопный user agent, но управляется по-прежнему пальцем.
// Ноутбук с сенсорным экраном сюда не попадает: его основной указатель — мышь или тачпад.
export const isHandheld = () => Boolean(navigator.userAgentData?.mobile)
  || /Android|iPhone|iPad|iPod|Windows Phone|Mobile/i.test(navigator.userAgent)
  || matches('(hover: none) and (pointer: coarse)');

// Управление пальцем: экранная клавиатура, нет Shift+Enter, автофокус закрывает половину экрана
export const isTouch = () => matches('(pointer: coarse)');

// Та же граница, что и в mobile.css: уже неё показывается мобильная раскладка сайта пациентов
export const isPhoneWidth = () => matches('(max-width: 760px)');
