import { useCallback, useEffect, useRef, useState } from 'react';
import { ToastContext } from './toastContext';

const SHOW_MS = 4000;

// Short mint success messages ("Date saved") at the bottom-right, or bottom-center on phones.
export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);
  const timers = useRef([]);

  const showToast = useCallback((message) => {
    const id = nextId.current++;
    setToasts((prev) => [...prev.slice(-2), { id, message }]);
    timers.current.push(setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), SHOW_MS));
  }, []);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
      >
        {toasts.map((t) => (
          <p
            key={t.id}
            className="aeye-toast pointer-events-auto max-w-sm rounded-full border border-mint/40 bg-mint-tint px-5 py-3 font-sans text-[0.9375rem] font-semibold text-mint-text shadow-glass"
          >
            {t.message}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
