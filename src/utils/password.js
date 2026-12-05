// Password rules, the same as the A-Eye mobile app.
export const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { label: 'An uppercase letter (A–Z)', test: (p) => /[A-Z]/.test(p) },
  { label: 'A lowercase letter (a–z)', test: (p) => /[a-z]/.test(p) },
  { label: 'A number (0–9)', test: (p) => /\d/.test(p) },
  { label: 'A symbol, like ! @ # or $', test: (p) => /[^A-Za-z0-9\s]/.test(p) },
];

export function isStrongPassword(password) {
  return PASSWORD_RULES.every((r) => r.test(password));
}
