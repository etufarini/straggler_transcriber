/*
 * Select.tsx
 * A compact, keyboard-operated single selection for short settings lists.
 */
import { useId, useState, useRef } from 'react';
import Icon from './Icon';

// Keep focus on the combobox and commit a highlighted value only on acceptance.
export default function Select<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  const id = useId();
  const keys = Object.keys(options) as T[];
  const [index, highlight] = useState(-1);
  const [above, setAbove] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const open = !disabled && index >= 0;
  // Flip a short menu above its trigger near the lower window edge.
  function expand() {
    const rect = button.current!.getBoundingClientRect();
    setAbove(
      window.innerHeight - rect.bottom < keys.length * 40 + 20 &&
        rect.top > window.innerHeight - rect.bottom,
    );
    highlight(keys.indexOf(value));
  }
  // Pointer selection and keyboard acceptance use the same path.
  function choose(key: T) {
    highlight(-1);
    onChange(key);
  }
  return (
    <div className="field">
      <span id={id + '-label'}>{label}</span>
      <button
        type="button"
        ref={button}
        className="select"
        role="combobox"
        aria-labelledby={id + '-label'}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? id + index : undefined}
        disabled={disabled}
        onBlur={() => highlight(-1)}
        onClick={() => {
          button.current?.focus();
          if (open) highlight(-1);
          else expand();
        }}
        onKeyDown={(event) => {
          const key = event.key;
          if (key === 'Tab') {
            highlight(-1);
            return;
          }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End', ' ', 'Enter', 'Escape'].includes(key)) {
            if (key.length === 1 && !event.metaKey && !event.ctrlKey) {
              const match = keys.findIndex((k) =>
                options[k].toLowerCase().startsWith(key.toLowerCase()),
              );
              if (match >= 0) {
                if (open) highlight(match);
                else choose(keys[match]);
              }
            }
            return;
          }
          event.preventDefault();
          if (key === 'Escape') highlight(-1);
          else if (!open) expand();
          else if (key === ' ' || key === 'Enter') choose(keys[index]);
          else if (key === 'Home') highlight(0);
          else if (key === 'End') highlight(keys.length - 1);
          else
            highlight(
              Math.min(keys.length - 1, Math.max(0, index + (key === 'ArrowDown' ? 1 : -1))),
            );
        }}
      >
        {options[value]}
        <Icon name="down" size={14} />
      </button>
      {open && (
        <div
          role="listbox"
          id={id}
          aria-labelledby={id + '-label'}
          className={above ? 'above' : ''}
        >
          {keys.map((key, i) => (
            <div
              role="option"
              key={key}
              id={id + i}
              aria-selected={value === key}
              className={i === index ? 'highlight' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => highlight(i)}
              onClick={() => choose(key)}
            >
              {options[key]}
              {value === key && <Icon name="check" size={16} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
