import { useState } from 'react';
import { btn, input } from './ui';

const LIST_ITEM_MAX = 80;

// Type an item, press Add (or Enter), and it shows as a removable chip.
// Used for services and doctors on the clinic Profile and the signup form.
export default function ListEditor({ label, items, onChange, placeholder }) {
  const [value, setValue] = useState('');

  function addItem() {
    const text = value.trim();
    if (!text) return;
    if (!items.some((i) => i.toLowerCase() === text.toLowerCase())) {
      onChange([...items, text]);
    }
    setValue('');
  }

  return (
    <div>
      <label className="block font-sans text-xs font-medium text-ink-900">{label}</label>
      <div className="mt-1 flex gap-2">
        <input
          type="text"
          value={value}
          maxLength={LIST_ITEM_MAX}
          placeholder={placeholder}
          aria-label={label}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem();
            }
          }}
          className={input}
        />
        <button type="button" onClick={addItem} className={btn.secondary}>
          Add
        </button>
      </div>
      {items.length === 0 ? (
        <p className="mt-2 font-sans text-xs text-slate-400">None added yet.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {items.map((item) => (
            <li
              key={item}
              className="flex items-center gap-1.5 rounded-full border border-paper-300 bg-paper-200 py-1 pl-3 pr-1.5 font-sans text-xs text-ink-900"
            >
              {item}
              <button
                type="button"
                onClick={() => onChange(items.filter((i) => i !== item))}
                aria-label={`Remove ${item}`}
                className="rounded-full px-1.5 text-slate-600 hover:bg-paper-300 hover:text-rust-600"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
