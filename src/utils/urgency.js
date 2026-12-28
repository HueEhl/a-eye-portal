import { badge } from '../components/ui';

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
const URGENCY_KIND = {
  Urgent: 'urgent',
  'Semi-Urgent': 'semi',
  Routine: 'routine',
};

export function urgencyBadgeClass(level) {
  return badge(URGENCY_KIND[level] ?? 'neutral');
}
