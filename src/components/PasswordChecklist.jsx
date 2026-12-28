import { PASSWORD_RULES } from '../utils/password';

// Live checklist under a "New password" box: each rule's dot turns mint once it's met.
export default function PasswordChecklist({ password }) {
  return (
    <ul className="mt-2 space-y-1">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <li
            key={rule.label}
            className={`flex items-center gap-2 font-sans text-sm ${met ? 'font-semibold text-mint-text' : 'text-ink-2'}`}
          >
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full transition-colors ${met ? 'bg-mint' : 'bg-ink-3/60'}`}
            />
            {rule.label}
            {met && <span className="sr-only"> (done)</span>}
          </li>
        );
      })}
    </ul>
  );
}
