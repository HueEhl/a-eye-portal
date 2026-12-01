export const COMMISSION_PER_APPT = 50;

// A featured listing payment is the only kind of payment that isn't for an appointment
export function isFeaturedPayment(p) {
  return !p?.appt_id;
}

// What a clinic still owes in commission. Featured listing fees are never counted.
//   completedIds: ids of the clinic's completed appointments
//   payments:     the clinic's `payment` docs
//   sessions:     the clinic's `payment_sessions` docs
export function computeOwed({ completedIds, payments, sessions }) {
  const settledIds = new Set(
    payments.filter((p) => !isFeaturedPayment(p)).map((p) => p.appt_id)
  );
  // Appointments inside a card payment that is waiting for the admin to verify it
  const reservedIds = new Set(
    sessions
      .filter((s) => s.type !== 'featured' && s.status === 'awaiting_verification')
      .flatMap((s) => s.appt_ids ?? [])
  );
  const unsettledIds = completedIds.filter((id) => !settledIds.has(id) && !reservedIds.has(id));
  const unsettledCount = unsettledIds.length;
  return { owed: unsettledCount * COMMISSION_PER_APPT, unsettledCount, unsettledIds };
}

export const PAYMENT_DUE_DAYS = 7;

// When commission for a completed appointment is due: 7 days after it was marked completed.
// The completion time is the appointment's updatedAt (set when the clinic marks it completed);
// older appointments without it fall back to the appointment date.
export function commissionDueDate(appt) {
  let base = null;
  if (appt?.updatedAt?.toDate) base = appt.updatedAt.toDate();
  else if (typeof appt?.appt_date === 'string') {
    const [y, m, d] = appt.appt_date.split('-').map(Number);
    base = new Date(y, m - 1, d);
  }
  if (!base) return null;
  const due = new Date(base.getFullYear(), base.getMonth(), base.getDate() + PAYMENT_DUE_DAYS);
  return due;
}
