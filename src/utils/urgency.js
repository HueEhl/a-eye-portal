// Friendlier urgency wording, matching the A-Eye mobile app.
// Display only: Firestore keeps the raw values (Urgent, Semi-Urgent, Routine),
// and any logic should keep comparing against those raw values.
const URGENCY_LABELS = {
  Urgent: 'Visit a clinic soon',
  'Semi-Urgent': 'Check-up Recommended',
  Routine: 'Routine Monitoring',
};

// Unknown values are shown as they are
export function urgencyLabel(level) {
  return URGENCY_LABELS[level] ?? level;
}

// Badge colors, chosen from the raw value: Urgent red, Semi-Urgent orange, Routine green
const URGENCY_BADGE = {
  Urgent: 'border-rust-500/30 bg-rust-500/10 text-rust-600',
  'Semi-Urgent': 'border-amber-500/30 bg-amber-500/10 text-amber-600',
  Routine: 'border-sage-500/30 bg-sage-500/10 text-sage-600',
};

export function urgencyBadgeClass(level) {
  return URGENCY_BADGE[level] ?? 'border-paper-300 bg-paper-200 text-slate-600';
}
