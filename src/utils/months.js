const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function last12Months() {
  const now = new Date();
  const list = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    list.push({
      key: monthKey(d),
      label: `${NAMES[d.getMonth()]} ${d.getFullYear()}`,
      short: NAMES[d.getMonth()],
    });
  }
  return list;
}