import { PASSWORD_RULES } from '../utils/password';

// Live checklist under a "New password" box: each rule turns green once it's met.
export default function PasswordChecklist({ password }) {
  return (
    <ul className="mt-1.5 space-y-0.5">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <li key={rule.label} className={`font-sans text-xs ${met ? 'font-semibold text-sage-600' : 'text-slate-400'}`}>
            {rule.label}
            {met && <span className="sr-only"> (done)</span>}
          </li>
        );
      })}
    </ul>
  );
}
