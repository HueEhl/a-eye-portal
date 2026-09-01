// src/utils/formatDate.js

// Turns a Firestore Timestamp (or a JS Date, just in case) into
// "Aug 20, 2026". Returns "" if given nothing.
export function formatTimestamp(value) {
  if (!value) return '';
  const date = typeof value.toDate === 'function' ? value.toDate() : value;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// Turns a "YYYY-MM-DD" string into "Aug 20, 2026".
export function formatDateString(dateStr) {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// Today as "YYYY-MM-DD", used as the min value on the date picker so
// clinics can't accidentally add a date in the past.
export function todayDateString() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// Whether a "YYYY-MM-DD" string is before today.
export function isPastDateString(dateStr) {
  return dateStr < todayDateString();
}
