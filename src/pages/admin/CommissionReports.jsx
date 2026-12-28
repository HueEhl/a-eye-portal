import { useEffect, useState } from 'react';
import { db } from '../../firebase';
import { formatTimestamp, formatDateString } from '../../utils/formatDate';
import ScreeningInsights from './ScreeningInsights';
import PaymentInsights from './PaymentInsights';
import { collection, query, where, onSnapshot, doc, writeBatch, serverTimestamp, getDocs, getDoc, updateDoc } from 'firebase/firestore';
import { COMMISSION_PER_APPT, isFeaturedPayment } from '../../utils/billing';
import { btn, input, card } from '../../components/ui';
import { formatPhMobile } from '../../utils/phone';

const REMINDER_NOTE_MAX = 300;

// Adds clin_firstPaymentAt to the batch if this clinic has never had a payment recorded.
async function addFirstPaymentIfMissing(batch, clinId) {
  const clinicRef = doc(db, 'clinics', clinId);
  const snap = await getDoc(clinicRef);
  if (snap.exists() && !snap.data().clin_firstPaymentAt) {
    batch.update(clinicRef, { clin_firstPaymentAt: serverTimestamp() });
  }
}

export default function CommissionReports() {
  const [clinics, setClinics] = useState([]);
  const [allAppointments, setAllAppointments] = useState([]);
  const [resolvingId, setResolvingId] = useState(null);
  const [patientEmails, setPatientEmails] = useState({}); // usr_id -> "phone · email", for open disputes only
  const [billingDocs, setBillingDocs] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [verifyingId, setVerifyingId] = useState(null);
  const [panel, setPanel] = useState(null);
  const [totalScreenings, setTotalScreenings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingClinId, setUpdatingClinId] = useState(null);
  const [reminderDrafts, setReminderDrafts] = useState({}); // { clinicId: note text } while the reminder box is open
  const [sendingReminderId, setSendingReminderId] = useState(null);

  useEffect(() => {
    const unsubClinics = onSnapshot(
      query(collection(db, 'clinics'), where('clin_status', '==', 'approved')),
      (snap) =>
        setClinics(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.clin_isDeleted !== true)
        ),
      (err) => {
        console.error(err);
        setError('We couldn’t load the clinics. Please refresh the page.');
      }
    );

    // All appointments: completed ones drive commission, the rest feed no-show rates and disputes.
    // Patient details are never read or shown here.
    const unsubAppointments = onSnapshot(
      collection(db, 'appointments'),
      (snap) => setAllAppointments(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => {
        console.error(err);
        setError('We couldn’t load the appointments. Please refresh the page.');
      }
    );

    const unsubBilling = onSnapshot(
      collection(db, 'payment'),
      (snap) => {
        setBillingDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('We couldn’t load the payments. Please refresh the page.');
        setLoading(false);
      }
    );

        const unsubSessions = onSnapshot(
      query(collection(db, 'payment_sessions'), where('status', '==', 'awaiting_verification')),
      (snap) =>
        setSessions(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.type !== 'featured')
        ),
      (err) => {
        console.error(err);
        setError('We couldn’t load the payments waiting to be checked. Please refresh the page.');
      }
    );

    getDocs(collection(db, 'screenings'))
      .then((snap) => setTotalScreenings(snap.size))
      .catch((err) => {
        console.error(err);
        setTotalScreenings(0);
      });

    return () => {
      unsubClinics();
      unsubAppointments();
      unsubBilling();
      unsubSessions();
    };
  }, []);

  const appointments = allAppointments.filter((a) => a.appt_status === 'completed');
  const settledApptIds = new Set(billingDocs.map((p) => p.appt_id));
  const reservedApptIds = new Set(sessions.flatMap((s) => s.appt_ids ?? []));

  async function handleVerify(session) {
    const ok = window.confirm(
      `Did you check this ₱${session.amount} payment on the receipt or in Stripe? If yes, it will be marked as paid.`
    );
    if (!ok) return;

    setVerifyingId(session.id);
    setError('');
    try {
      const batch = writeBatch(db);
      (session.appt_ids ?? []).forEach((apptId) => {
        if (settledApptIds.has(apptId)) return;
        batch.set(doc(collection(db, 'payment')), {
          clin_id: session.clin_id,
          appt_id: apptId,
          pay_amt: COMMISSION_PER_APPT,
          pay_date: serverTimestamp(),
          pay_method: 'stripe',
          pay_sessionId: session.id,
        });
      });
      batch.update(doc(db, 'payment_sessions', session.id), {
        status: 'verified',
        verified_at: serverTimestamp(),
      });
      await addFirstPaymentIfMissing(batch, session.clin_id);
      await batch.commit();
    } catch (err) {
      console.error(err);
      setError('We couldn’t mark that payment as paid. Please try again.');
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleMarkPaid(clinId) {
    setUpdatingClinId(clinId);
    setError('');
    try {
      const unsettled = appointments.filter(
        (a) => a.clin_id === clinId && !settledApptIds.has(a.id) && !reservedApptIds.has(a.id)
      );
      for (let i = 0; i < unsettled.length; i += 400) {
        const batch = writeBatch(db);
        unsettled.slice(i, i + 400).forEach((a) => {
          batch.set(doc(collection(db, 'payment')), {
            clin_id: clinId,
            appt_id: a.id,
            pay_amt: COMMISSION_PER_APPT,
            pay_date: serverTimestamp(),
          });
        });
        if (i === 0) await addFirstPaymentIfMissing(batch, clinId);
        await batch.commit();
      }
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that payment. Please try again.');
    } finally {
      setUpdatingClinId(null);
    }
  }

  function openReminder(clinId, owed, count) {
    setReminderDrafts((prev) => ({
      ...prev,
      [clinId]: `Please pay your ₱${owed} in A-Eye fees for ${count} visit${count === 1 ? '' : 's'}.`,
    }));
  }

  function closeReminder(clinId) {
    setReminderDrafts((prev) => {
      const next = { ...prev };
      delete next[clinId];
      return next;
    });
  }

  async function handleSendReminder(clinId) {
    setSendingReminderId(clinId);
    setError('');
    try {
      await updateDoc(doc(db, 'clinics', clinId), {
        clin_billingReminderAt: serverTimestamp(),
        clin_billingReminderNote: (reminderDrafts[clinId] ?? '').trim().slice(0, REMINDER_NOTE_MAX),
      });
      closeReminder(clinId);
    } catch (err) {
      console.error(err);
      setError('We couldn’t send that reminder. Please try again.');
    } finally {
      setSendingReminderId(null);
    }
  }

  async function handleResolveDispute(appt, countAsCompleted) {
    const ok = window.confirm(
      countAsCompleted
        ? 'Count this as a visit where the patient came? The clinic will need to pay the fee for it.'
        : 'Keep it as "did not come"? The clinic won’t pay a fee for it.'
    );
    if (!ok) return;

    setResolvingId(appt.id);
    setError('');
    try {
      await updateDoc(doc(db, 'appointments', appt.id), {
        ...(countAsCompleted ? { appt_status: 'completed', updatedAt: serverTimestamp() } : {}),
        appt_disputeResolved: true,
      });
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that. Please try again.');
    } finally {
      setResolvingId(null);
    }
  }

  const disputes = allAppointments
    .filter((a) => a.appt_disputed === true && a.appt_disputeResolved !== true)
    .sort((a, b) => (a.appt_date ?? '').localeCompare(b.appt_date ?? ''));

  // Patient email, shown only on open disputes so the admin can contact both sides
  const disputeUserIds = [...new Set(disputes.map((a) => a.usr_id).filter(Boolean))].sort().join(',');
  useEffect(() => {
    const missing = disputeUserIds.split(',').filter((id) => id && !(id in patientEmails));
    if (missing.length === 0) return;
    Promise.all(
      missing.map((id) =>
        getDoc(doc(db, 'users', id))
          .then((snap) => [id, [formatPhMobile(snap.data()?.usr_contactNum) || 'No mobile number', snap.data()?.usr_email].filter(Boolean).join(' · ')])
          .catch((err) => {
            console.error(err);
            return [id, null];
          })
      )
    ).then((pairs) => setPatientEmails((prev) => ({ ...prev, ...Object.fromEntries(pairs) })));
  }, [disputeUserIds, patientEmails]);

  // No-show rate: no-shows out of appointments dated before today, leaving out cancelled ones
  const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
  const pastCountByClinic = {};
  const noShowCountByClinic = {};
  allAppointments.forEach((a) => {
    if (!a.appt_date || a.appt_date >= today || a.appt_status === 'cancelled') return;
    pastCountByClinic[a.clin_id] = (pastCountByClinic[a.clin_id] ?? 0) + 1;
    if (a.appt_status === 'no-show') {
      noShowCountByClinic[a.clin_id] = (noShowCountByClinic[a.clin_id] ?? 0) + 1;
    }
  });

  const completedCountByClinic = {};
  const unsettledCountByClinic = {};
  appointments.forEach((a) => {
    completedCountByClinic[a.clin_id] = (completedCountByClinic[a.clin_id] ?? 0) + 1;
    if (!settledApptIds.has(a.id) && !reservedApptIds.has(a.id)) {
      unsettledCountByClinic[a.clin_id] = (unsettledCountByClinic[a.clin_id] ?? 0) + 1;
    }
  });

  const totalCompletedAppointments = appointments.length;
  const totalOwed = Object.values(unsettledCountByClinic).reduce(
    (sum, n) => sum + n * COMMISSION_PER_APPT,
    0
  );

  // Featured listing fees are not commission, so they get their own total
  const commissionDocs = billingDocs.filter((p) => !isFeaturedPayment(p));
  const featuredDocs = billingDocs.filter((p) => isFeaturedPayment(p));
  const totalFeaturedFees = featuredDocs.reduce((sum, p) => sum + (p.pay_amt ?? 0), 0);
  const featuredByClinic = featuredDocs.reduce((acc, p) => {
    acc[p.clin_id] = (acc[p.clin_id] ?? 0) + (p.pay_amt ?? 0);
    return acc;
  }, {});
  const totalEarned = commissionDocs.reduce((sum, p) => sum + (p.pay_amt ?? 0), 0);
  const earnedByClinic = commissionDocs.reduce((acc, p) => {
    acc[p.clin_id] = (acc[p.clin_id] ?? 0) + (p.pay_amt ?? 0);
    return acc;
  }, {});

  return (
    <section className={card}>
      <h3 className="font-display text-lg text-ink-900">Fees and reports</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Shows overall totals only. You can't see any single patient's eye check, appointment, or payment.
      </p>

      {error && (
        <p role="alert" className="mt-4 font-sans text-sm text-rust-600">
          {error}
        </p>
      )}

      {loading ? (
        <p className="mt-4 font-sans text-sm text-slate-600">Loading…</p>
      ) : (
        <>
          {disputes.length > 0 && (
            <div className="mt-5 rounded-lg border border-rust-500/30 bg-rust-500/10 p-4">
              <p className="font-sans text-xs font-semibold uppercase tracking-wide text-rust-600">
                Patient says they came ({disputes.length})
              </p>
              <p className="mt-1 font-sans text-xs text-slate-600">
                The clinic marked these patients as "did not come", but the patients say they came.
              </p>
              <div className="mt-3 space-y-2">
                {disputes.map((a) => {
                  const clinic = clinics.find((c) => c.id === a.clin_id);
                  return (
                    <div
                      key={a.id}
                      className="flex flex-col gap-2 rounded-lg border border-paper-300 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-sans text-sm font-semibold text-ink-900">
                          {clinic?.clin_name ?? 'Clinic'}
                        </p>
                        <p className="font-sans text-xs text-slate-600">
                          {formatDateString(a.appt_date)} · Clinic marked: did not come
                        </p>
                        <p className="mt-1 break-words font-sans text-xs text-slate-600">
                          Clinic: {[clinic?.clin_contactNum, clinic?.clin_contactEmail].filter(Boolean).join(' · ') || 'No contact saved'}
                        </p>
                        <p className="break-words font-sans text-xs text-slate-600">
                          Patient:{' '}
                          {!a.usr_id
                            ? 'No contact saved'
                            : a.usr_id in patientEmails
                            ? patientEmails[a.usr_id] || 'No contact saved'
                            : 'Loading…'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleResolveDispute(a, true)}
                          disabled={resolvingId === a.id}
                          className={btn.approve}
                        >
                          Patient came
                        </button>
                        <button
                          onClick={() => handleResolveDispute(a, false)}
                          disabled={resolvingId === a.id}
                          className={btn.secondary}
                        >
                          Did not come
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {sessions.length > 0 && (
            <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
              <p className="font-sans text-xs font-semibold uppercase tracking-wide text-amber-600">
                Payments to check ({sessions.length})
              </p>
              <div className="mt-3 space-y-2">
                {sessions.map((s) => {
                  const clinic = clinics.find((c) => c.id === s.clin_id);
                  const count = (s.appt_ids ?? []).length;
                  return (
                    <div
                      key={s.id}
                      className="flex flex-col gap-2 rounded-lg border border-paper-300 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-sans text-sm font-semibold text-ink-900">
                          {clinic?.clin_name ?? 'Clinic'} — ₱{s.amount}
                        </p>
                        <p className="font-sans text-xs text-slate-600">
                          {count} visit{count === 1 ? '' : 's'}
                          {s.paid_at ? ` · paid ${formatTimestamp(s.paid_at)}` : ''}
                        </p>
                        <p className="font-sans text-xs text-slate-400">Payment number: {s.id}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {s.receipt_url ? (
                          <a
                            href={s.receipt_url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-sans text-xs font-medium text-ink-900 underline"
                          >
                            View receipt
                          </a>
                        ) : (
                          <span className="font-sans text-xs text-slate-400">No receipt</span>
                        )}
                        <button
                          onClick={() => handleVerify(s)}
                          disabled={verifyingId === s.id}
                          className={btn.approve}
                        >
                          {verifyingId === s.id ? 'Saving…' : 'Checked, mark as paid'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <button
              type="button"
              onClick={() => setPanel(panel === 'screenings' ? null : 'screenings')}
              className="rounded-lg bg-paper-200 p-4 text-left transition hover:shadow-md"
            >
              <p className="font-sans text-xs uppercase tracking-wide text-slate-600">Eye checks done</p>
              <p className="mt-1 font-display text-2xl text-ink-900">{totalScreenings ?? '—'}</p>
              <p className="mt-1 font-sans text-xs text-slate-400">See more →</p>
            </button>
            <div className="rounded-lg bg-paper-200 p-4">
              <p className="font-sans text-xs uppercase tracking-wide text-slate-600">Patients who came</p>
              <p className="mt-1 font-display text-2xl text-ink-900">{totalCompletedAppointments}</p>
            </div>
            <div className="rounded-lg bg-amber-500/10 p-4">
              <p className="font-sans text-xs uppercase tracking-wide text-amber-600">Fees not paid yet</p>
              <p className="mt-1 font-display text-2xl text-ink-900">₱{totalOwed}</p>
            </div>
            <button
              type="button"
              onClick={() => setPanel(panel === 'payments' ? null : 'payments')}
              className="rounded-lg bg-sage-500/10 p-4 text-left transition hover:shadow-md"
            >
              <p className="font-sans text-xs uppercase tracking-wide text-sage-600">Fees collected</p>
              <p className="mt-1 font-display text-2xl text-ink-900">₱{totalEarned}</p>
              <p className="mt-1 font-sans text-xs text-slate-400">See more →</p>
            </button>
            <div className="rounded-lg bg-sage-500/10 p-4">
              <p className="font-sans text-xs uppercase tracking-wide text-sage-600">Featured clinic fees</p>
              <p className="mt-1 font-display text-2xl text-ink-900">₱{totalFeaturedFees}</p>
              <p className="mt-1 font-sans text-xs text-slate-400">
                {featuredDocs.length} checked payment{featuredDocs.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {panel === 'screenings' && <ScreeningInsights onClose={() => setPanel(null)} />}
          {panel === 'payments' && (
            <PaymentInsights payments={commissionDocs} clinics={clinics} onClose={() => setPanel(null)} />
          )}

          <div className="mt-6">
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
              Each clinic
            </p>
            <div className="mt-3 space-y-2">
              {clinics.length === 0 ? (
                <p className="font-sans text-sm text-slate-600">No approved clinics yet.</p>
              ) : (
                clinics.map((c) => {
                  const completed = completedCountByClinic[c.id] ?? 0;
                  const unsettledCount = unsettledCountByClinic[c.id] ?? 0;
                  const owed = unsettledCount * COMMISSION_PER_APPT;
                  const draft = reminderDrafts[c.id];
                  const pastCount = pastCountByClinic[c.id] ?? 0;
                  const noShowCount = noShowCountByClinic[c.id] ?? 0;
                  const noShowRate = pastCount > 0 ? Math.round((noShowCount / pastCount) * 100) : null;
                  const highNoShow = pastCount >= 5 && noShowCount / pastCount > 0.3;

                  return (
                    <div key={c.id} className="rounded-lg border border-paper-300 p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-sans text-sm font-semibold text-ink-900">{c.clin_name}</p>
                        <p className="font-sans text-xs text-slate-600">
                          {completed} patient{completed === 1 ? '' : 's'} came
                        </p>
                        {noShowRate !== null && (
                          <p
                            className={`font-sans text-xs ${
                              highNoShow ? 'font-semibold text-rust-600' : 'text-slate-600'
                            }`}
                          >
                            Did not come: {noShowRate}% ({noShowCount} of {pastCount} past appointment
                            {pastCount === 1 ? '' : 's'}){highNoShow ? ', higher than usual' : ''}
                          </p>
                        )}
                        {c.clin_billingReminderAt && (
                          <p className="font-sans text-xs text-slate-400">
                            Last reminded: {formatTimestamp(c.clin_billingReminderAt)}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {owed > 0 && draft === undefined && (
                          <button
                            onClick={() => openReminder(c.id, owed, unsettledCount)}
                            className={btn.secondary}
                          >
                            Send reminder
                          </button>
                        )}
                        <div className="text-right">
                          <p className="font-sans text-sm font-semibold text-ink-900">₱{owed} not paid yet</p>
                          <p className="font-sans text-xs text-slate-600">
                            ₱{earnedByClinic[c.id] ?? 0} collected
                          </p>
                          {featuredByClinic[c.id] > 0 && (
                            <p className="font-sans text-xs text-slate-600">
                              ₱{featuredByClinic[c.id]} featured fees
                            </p>
                          )}
                        </div>
                        {owed > 0 && (
                          <button
                            onClick={() => handleMarkPaid(c.id)}
                            disabled={updatingClinId === c.id}
                            className={btn.approve}
                          >
                            Mark as paid
                          </button>
                        )}
                      </div>
                    </div>

                    {draft !== undefined && (
                      <div className="mt-3 border-t border-paper-300 pt-3">
                        <label
                          htmlFor={`reminder-${c.id}`}
                          className="block font-sans text-xs font-medium text-ink-900"
                        >
                          Reminder the clinic will see
                        </label>
                        <textarea
                          id={`reminder-${c.id}`}
                          rows={2}
                          maxLength={REMINDER_NOTE_MAX}
                          value={draft}
                          onChange={(e) => setReminderDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                          className={`${input} mt-1`}
                        />
                        <div className="mt-2 flex gap-2">
                          <button
                            onClick={() => handleSendReminder(c.id)}
                            disabled={sendingReminderId === c.id}
                            className={btn.primary}
                          >
                            {sendingReminderId === c.id ? 'Sending…' : 'Send'}
                          </button>
                          <button
                            onClick={() => closeReminder(c.id)}
                            disabled={sendingReminderId === c.id}
                            className={btn.secondary}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}