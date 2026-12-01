// Clinic document keys (doc IDs in clinics/{id}/documents).
// Each doctor in clin_doctors has their own PRC license photo:
// the first doctor's is "prc" (as before), the 2nd is "prc_2", the 3rd "prc_3", and so on.
export const MAX_DOCTORS = 10;

export function prcKey(index) {
  return index === 0 ? 'prc' : `prc_${index + 1}`;
}

// 0-based doctor index for a PRC key, or -1 if it isn't one
export function prcIndex(key) {
  if (key === 'prc') return 0;
  const m = /^prc_(\d+)$/.exec(key);
  return m ? Number(m[1]) - 1 : -1;
}

export function docLabel(key, doctors) {
  if (key === 'permit') return 'Business Permit';
  if (key === 'doh') return 'DOH License to Operate';
  const i = prcIndex(key);
  if (i < 0) return key;
  const name = Array.isArray(doctors) ? doctors[i] : null;
  return name ? `PRC license: ${name}` : `PRC license (doctor ${i + 1})`;
}

// Permit first, then PRC licenses in doctor order, then DOH
export function docSortValue(key) {
  if (key === 'permit') return 0;
  if (key === 'doh') return 1000;
  const i = prcIndex(key);
  return i >= 0 ? 1 + i : 2000;
}
