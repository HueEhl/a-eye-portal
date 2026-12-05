// Clinic document keys (doc IDs in clinics/{id}/documents).
// Only these are shown; older files saved under other keys are ignored.
export const CLINIC_DOCS = ['permit', 'doh'];

export function docLabel(key) {
  if (key === 'permit') return 'Business Permit';
  if (key === 'doh') return 'DOH License to Operate';
  return key;
}
