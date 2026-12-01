// Shows a Philippine mobile number the same way whether it was saved as
// 09XXXXXXXXX or +639XXXXXXXXX: "0917 123 4567". Anything else is shown as saved.
export function formatPhMobile(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const digits = value.replace(/[^\d+]/g, '');
  const local = digits.startsWith('+63') ? '0' + digits.slice(3) : digits;
  if (/^09\d{9}$/.test(local)) return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  return value.trim();
}

// For a tel: link, e.g. "+639171234567"
export function telHref(value) {
  const shown = formatPhMobile(value).replace(/\s/g, '');
  return /^09\d{9}$/.test(shown) ? `tel:+63${shown.slice(1)}` : `tel:${shown}`;
}
