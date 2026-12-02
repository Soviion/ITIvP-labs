import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import './combobox.css';

// Поле с выпадающим списком: можно выбрать вариант или написать своё. Заменяет <datalist>, который браузер
// рисует по-своему и который нельзя ни оформить, ни выровнять по полю.
// groups: [{ label, options: ['…'] }]. Остальные свойства (id, aria-*, autoFocus) уходят в <input>.

const MAX_HEIGHT = 300;
const GAP = 4;
const plain = (text) => text.toLowerCase().replaceAll('ё', 'е').trim();

export default function Combobox({ value, onChange, groups, emptyText = 'В списке такого нет — будет записано то, что вы ввели', ...inputProps }) {
  const listId = useId();
  const boxRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [filtering, setFiltering] = useState(false); // пока врач не печатает, показываем весь список
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState(null);

  // видимые группы и сквозная нумерация вариантов для клавиатуры
  const { shown, flat } = useMemo(() => {
    const query = filtering ? plain(value) : '';
    const items = [];
    const result = groups
      .map((group) => ({
        label: group.label,
        options: group.options
          .filter((option) => !query || plain(option).includes(query))
          .map((option) => {
            items.push(option);
            return { text: option, index: items.length - 1 };
          }),
      }))
      .filter((group) => group.options.length);
    return { shown: result, flat: items };
  }, [groups, value, filtering]);

  const show = useCallback(() => {
    setFiltering(false);
    setActive(groups.flatMap((group) => group.options).indexOf(value));
    setOpen(true);
  }, [groups, value]);

  const hide = () => {
    setOpen(false);
    setActive(-1);
  };

  const choose = (option) => {
    onChange(option);
    hide();
    inputRef.current?.focus();
  };

  // Список кладётся поверх окна (position: fixed), поэтому тело окна его не обрезает и не прокручивается из-за него.
  // Если снизу тесно, открывается вверх
  useLayoutEffect(() => {
    if (!open) return undefined;
    const update = () => {
      const rect = boxRef.current.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - GAP - 8;
      const above = rect.top - GAP - 8;
      const up = below < 220 && above > below;
      setPlace({
        left: rect.left,
        width: rect.width,
        maxHeight: Math.max(120, Math.min(MAX_HEIGHT, up ? above : below)),
        ...(up ? { bottom: window.innerHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  // выбранный стрелками вариант всегда виден
  useEffect(() => {
    if (open && place && active >= 0) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, place, active]);

  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        show();
        return;
      }
      if (!flat.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current < 0 ? (step > 0 ? 0 : flat.length - 1) : (current + step + flat.length) % flat.length));
    } else if (event.key === 'Enter' && open) {
      event.preventDefault(); // Enter выбирает вариант, а не отправляет форму
      if (active >= 0 && flat[active]) choose(flat[active]);
      else hide();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault(); // закрывается только список, окно остаётся открытым
      event.stopPropagation();
      hide();
    } else if (event.key === 'Tab') {
      hide();
    }
  }

  return (
    <div className={`cbx ${open ? 'is-open' : ''}`} ref={boxRef} onBlur={(event) => { if (!boxRef.current.contains(event.relatedTarget)) hide(); }}>
      <input
        {...inputProps}
        ref={inputRef}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setFiltering(true);
          setActive(event.target.value.trim() ? 0 : -1);
          setOpen(true);
        }}
        onClick={() => { if (!open) show(); }}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        className="cbx-toggle"
        tabIndex={-1}
        aria-label={open ? 'Скрыть список' : 'Показать список'}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          inputRef.current?.focus();
          if (open) hide();
          else show();
        }}
      >
        <Icon name="chevronDown" size={16} />
      </button>
      {open && (
        <div className="cbx-pop" style={place ?? { visibility: 'hidden' }} onMouseDown={(event) => event.preventDefault()}>
          <div className="cbx-list" id={listId} role="listbox" ref={listRef}>
            {shown.map((group) => (
              <div key={group.label} role="group" aria-label={group.label}>
                <div className="cbx-group" aria-hidden="true">{group.label}</div>
                {group.options.map((option) => (
                  <div
                    key={option.text}
                    id={`${listId}-${option.index}`}
                    data-index={option.index}
                    role="option"
                    aria-selected={option.text === value}
                    className={`cbx-option ${option.index === active ? 'is-active' : ''}`}
                    onMouseMove={() => { if (active !== option.index) setActive(option.index); }}
                    onClick={() => choose(option.text)}
                  >
                    <span>{option.text}</span>
                    {option.text === value && <Icon name="check" size={15} />}
                  </div>
                ))}
              </div>
            ))}
          </div>
          {flat.length === 0 && <p className="cbx-empty" role="status">{emptyText}</p>}
        </div>
      )}
    </div>
  );
}
