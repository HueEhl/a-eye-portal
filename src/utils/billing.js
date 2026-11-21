export const COMMISSION_PER_APPT = 50;

// What a clinic still owes in commission. Featured listing fees are never counted.
//   completedIds: ids of the clinic's completed appointments
//   payments:     the clinic's `payment` docs
//   sessions:     the clinic's `payment_sessions` docs
export function computeOwed({ completedIds, payments, sessions }) {
  const settledIds = new Set(
    payments.filter((p) => p.pay_type !== 'featured').map((p) => p.appt_id)
  );
  // Appointments inside a card payment that is waiting for the admin to verify it
  const reservedIds = new Set(
    sessions
      .filter((s) => s.type !== 'featured' && s.status === 'awaiting_verification')
      .flatMap((s) => s.appt_ids ?? [])
  );
  const unsettledCount = completedIds.filter((id) => !settledIds.has(id) && !reservedIds.has(id)).length;
  return { owed: unsettledCount * COMMISSION_PER_APPT, unsettledCount };
}
