const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function isFilled(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function hasNonEmptyItem(list) {
  return Array.isArray(list) && list.some(isFilled);
}

// What a clinic's profile still needs before the rest of the portal unlocks, in plain words.
// An empty list means the profile is complete.
export function getMissingProfileItems(clinic) {
  const missing = [];
  if (!isFilled(clinic?.clin_name)) missing.push('clinic name');
  if (!isFilled(clinic?.clin_address)) missing.push('address');
  if (!isFilled(clinic?.clin_contactNum)) missing.push('contact number');
  if (!isFilled(clinic?.clin_contactEmail) || !EMAIL_PATTERN.test(clinic.clin_contactEmail.trim())) {
    missing.push('a valid contact email');
  }

  const schedule = clinic?.clin_operatingSchedule;
  const anyOpenDay = DAY_KEYS.some((key) => {
    const day = schedule?.[key];
    return day && isFilled(day.open) && isFilled(day.close);
  });
  if (!anyOpenDay) missing.push('operating hours (at least one open day)');

  if (!hasNonEmptyItem(clinic?.clin_services)) missing.push('at least one service');
  if (!hasNonEmptyItem(clinic?.clin_doctors)) missing.push('at least one doctor');
  return missing;
}
