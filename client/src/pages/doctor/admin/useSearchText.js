import { useEffect, useState } from 'react';

const DELAY_MS = 350;

/**
 * Текст поля поиска, который запоминается в адресе страницы.
 * Поле нельзя привязывать к адресу напрямую: адрес обновляется с отставанием, и при быстром наборе пропадают буквы.
 * Поэтому у поля свой текст, а в адрес он попадает после паузы в наборе.
 *   search — значение из адреса; write(value) — записать значение в адрес (нужна постоянная ссылка, useCallback).
 */
export default function useSearchText(search, write) {
  const [text, setText] = useState(search);
  // seen — что было в адресе при прошлой отрисовке; sent — что мы записали туда сами
  const [sync, setSync] = useState({ seen: search, sent: search });

  // адрес поменялся не из этого поля (нажали ссылку в шапке или «назад» в браузере) — поле повторяет адрес
  if (sync.seen !== search) {
    if (search !== sync.sent) setText(search);
    setSync({ seen: search, sent: search });
  }

  useEffect(() => {
    const value = text.trim();
    if (value === search) return undefined;
    const timer = setTimeout(() => {
      setSync((prev) => ({ ...prev, sent: value }));
      write(value);
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, search, write]);

  return [text, setText];
}
