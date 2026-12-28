import { useEffect, useState } from 'react';
import { db } from '../../firebase';
import { formatTimestamp, formatDateString } from '../../utils/formatDate';
import ScreeningInsights from './ScreeningInsights';
import PaymentInsights from './PaymentInsights';
import { collection, query, where, onSnapshot, doc, writeBatch, serverTimestamp, getDocs, getDoc, updateDoc } from 'firebase/firestore';
import { COMMISSION_PER_APPT, isFeaturedPayment } from '../../utils/billing';
import { badge, banner, btn, btnSmall, card, empty, input, label, rowBar, text, tile, tileButton } from '../../components/ui';
import PageTitle from '../../components/PageTitle';
import Burst from '../../components/Burst';
import { SkeletonTiles } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';
import { useCountUp } from '../../hooks/useCountUp';

// "₱1,250"
function peso(n) {
  return `₱${(n ?? 0).toLocaleString('en-PH')}`;
}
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
  const [burst, setBurst] = useState(0);
  const showToast = useToast();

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
      setBurst((n) => n + 1);
      showToast('Payment marked as paid');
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
      setBurst((n) => n + 1);
      showToast('Payment marked as paid');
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
      showToast('Reminder sent');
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

  const screeningsShown = useCountUp(totalScreenings ?? undefined);
  const cameShown = useCountUp(totalCompletedAppointments);
  const owedShown = useCountUp(totalOwed);
  const earnedShown = useCountUp(totalEarned);
  const featuredShown = useCountUp(totalFeaturedFees);

  return (
    <div className="relative">
      <Burst trigger={burst} />
      <PageTitle
        title="Fees and reports"
        description="Shows overall totals only. You can't see any single patient's eye check, appointment, or payment."
      />

      {error && (
        <p role="alert" className={`mb-4 ${banner.error}`}>
          {error}
        </p>
      )}

      {loading ? (
        <SkeletonTiles count={4} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-5">
            <button
              type="button"
              onClick={() => setPanel(panel === 'screenings' ? null : 'screenings')}
              aria-expanded={panel === 'screenings'}
              className={`${tile.sky} ${tileButton}`}
            >
              <p className={text.stat}>{totalScreenings == null ? '—' : screeningsShown}</p>
              <p className={`mt-2 text-sky-text ${text.tileTitle}`}>Eye checks done</p>
              <p className={`mt-1 ${text.caption}`}>{panel === 'screenings' ? 'Hide chart' : 'See chart'}</p>
            </button>
            <div className={tile.mint}>
              <p className={text.stat}>{cameShown}</p>
              <p className={`mt-2 text-mint-text ${text.tileTitle}`}>Patients who came</p>
            </div>
            <div className={tile.sunshine}>
              <p className={text.stat}>{peso(owedShown)}</p>
              <p className={`mt-2 text-sunshine-text ${text.tileTitle}`}>Fees not paid yet</p>
            </div>
            <button
              type="button"
              onClick={() => setPanel(panel === 'payments' ? null : 'payments')}
              aria-expanded={panel === 'payments'}
              className={`${tile.mint} ${tileButton}`}
            >
              <p className={text.stat}>{peso(earnedShown)}</p>
              <p className={`mt-2 text-mint-text ${text.tileTitle}`}>Fees collected</p>
              <p className={`mt-1 ${text.caption}`}>{panel === 'payments' ? 'Hide chart' : 'See chart'}</p>
            </button>
            <div className={tile.sunshine}>
              <p className={text.stat}>{peso(featuredShown)}</p>
              <p className={`mt-2 text-sunshine-text ${text.tileTitle}`}>Featured clinic fees</p>
              <p className={`mt-1 ${text.caption}`}>
                {featuredDocs.length} checked payment{featuredDocs.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {panel === 'screenings' && <ScreeningInsights onClose={() => setPanel(null)} />}
          {panel === 'payments' && (
            <PaymentInsights payments={commissionDocs} clinics={clinics} onClose={() => setPanel(null)} />
          )}

          {disputes.length > 0 && (
            <section className={`mt-6 ${card}`}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={text.sectionTitle}>Patient says they came</h3>
                <span className={badge('sunshine')}>{disputes.length}</span>
              </div>
              <p className={`mt-1 ${text.sub}`}>
                The clinic marked these patients as "did not come", but the patients say they came.
              </p>
              <ul className="mt-4 overflow-hidden rounded-3xl border border-hairline bg-white/70">
                {disputes.map((a, i) => {
                  const clinic = clinics.find((c) => c.id === a.clin_id);
                  return (
                    <li
                      key={a.id}
                      style={{ '--i': i }}
                      className={`aeye-rise flex flex-col gap-3 border-t border-separator px-4 py-4 first:border-t-0 sm:px-5 md:flex-row md:items-center md:justify-between ${rowBar('sunshine')}`}
                    >
                      <div className="min-w-0">
                        <p className={text.headline}>{clinic?.clin_name ?? 'Clinic'}</p>
                        <p className={text.sub}>{formatDateString(a.appt_date)} · Clinic marked: did not come</p>
                        <p className={`mt-1 break-words ${text.sub}`}>
                          Clinic: {[clinic?.clin_contactNum, clinic?.clin_contactEmail].filter(Boolean).join(' · ') || 'No contact saved'}
                        </p>
                        <p className={`break-words ${text.sub}`}>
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
                          className={`${btn.approve} ${btnSmall}`}
                        >
                          Patient came
                        </button>
                        <button
                          onClick={() => handleResolveDispute(a, false)}
                          disabled={resolvingId === a.id}
                          className={`${btn.secondary} ${btnSmall}`}
                        >
                          Did not come
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {sessions.length > 0 && (
            <section className={`mt-6 ${card}`}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={text.sectionTitle}>Payments to check</h3>
                <span className={badge('sunshine')}>{sessions.length}</span>
              </div>
              <ul className="mt-4 overflow-hidden rounded-3xl border border-hairline bg-white/70">
                {sessions.map((s, i) => {
                  const clinic = clinics.find((c) => c.id === s.clin_id);
                  const count = (s.appt_ids ?? []).length;
                  return (
                    <li
                      key={s.id}
                      style={{ '--i': i }}
                      className={`aeye-rise flex flex-col gap-3 border-t border-separator px-4 py-4 first:border-t-0 sm:px-5 md:flex-row md:items-center md:justify-between ${rowBar('sunshine')}`}
                    >
                      <div className="min-w-0">
                        <p className={text.headline}>
                          {clinic?.clin_name ?? 'Clinic'} · <span className="tabular-nums">{peso(s.amount)}</span>
                        </p>
                        <p className={text.sub}>
                          {count} visit{count === 1 ? '' : 's'}
                          {s.paid_at ? ` · paid ${formatTimestamp(s.paid_at)}` : ''}
                        </p>
                        <p className={`break-all ${text.caption}`}>Payment number: {s.id}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {s.receipt_url ? (
                          <a href={s.receipt_url} target="_blank" rel="noreferrer" className={`${btn.secondary} ${btnSmall}`}>
                            See receipt
                          </a>
                        ) : (
                          <span className={text.caption}>No receipt</span>
                        )}
                        <button
                          onClick={() => handleVerify(s)}
                          disabled={verifyingId === s.id}
                          className={`${btn.approve} ${btnSmall}`}
                        >
                          {verifyingId === s.id ? 'Saving…' : 'Checked, mark as paid'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className={`mt-6 ${card}`}>
            <h3 className={text.sectionTitle}>Each clinic</h3>
            <div className="mt-4">
              {clinics.length === 0 ? (
                <p className={empty}>No approved clinics yet.</p>
              ) : (
                <ul className="overflow-hidden rounded-3xl border border-hairline bg-white/70">
                  {clinics.map((c, i) => {
                    const completed = completedCountByClinic[c.id] ?? 0;
                    const unsettledCount = unsettledCountByClinic[c.id] ?? 0;
                    const owed = unsettledCount * COMMISSION_PER_APPT;
                    const draft = reminderDrafts[c.id];
                    const pastCount = pastCountByClinic[c.id] ?? 0;
                    const noShowCount = noShowCountByClinic[c.id] ?? 0;
                    const noShowRate = pastCount > 0 ? Math.round((noShowCount / pastCount) * 100) : null;
                    const highNoShow = pastCount >= 5 && noShowCount / pastCount > 0.3;

                    return (
                      <li
                        key={c.id}
                        style={{ '--i': i }}
                        className={`aeye-rise border-t border-separator px-4 py-4 first:border-t-0 sm:px-5 ${rowBar(owed > 0 ? 'sunshine' : 'mint')}`}
                      >
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                          <div className="min-w-0">
                            <p className={text.headline}>{c.clin_name}</p>
                            <p className={text.sub}>
                              {completed} patient{completed === 1 ? '' : 's'} came
                            </p>
                            {noShowRate !== null && (
                              <p className={highNoShow ? 'font-sans text-[0.9375rem] font-semibold text-semi-text' : text.sub}>
                                Did not come: {noShowRate}% ({noShowCount} of {pastCount} past appointment
                                {pastCount === 1 ? '' : 's'}){highNoShow ? ', higher than usual' : ''}
                              </p>
                            )}
                            {c.clin_billingReminderAt && (
                              <p className={text.caption}>Last reminded: {formatTimestamp(c.clin_billingReminderAt)}</p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <div className="md:text-right">
                              <p className={`tabular-nums ${text.headline}`}>{peso(owed)} not paid yet</p>
                              <p className={`tabular-nums ${text.sub}`}>{peso(earnedByClinic[c.id] ?? 0)} collected</p>
                              {featuredByClinic[c.id] > 0 && (
                                <p className={`tabular-nums ${text.sub}`}>{peso(featuredByClinic[c.id])} featured fees</p>
                              )}
                            </div>
                            {owed > 0 && draft === undefined && (
                              <button onClick={() => openReminder(c.id, owed, unsettledCount)} className={`${btn.secondary} ${btnSmall}`}>
                                Send reminder
                              </button>
                            )}
                            {owed > 0 && (
                              <button
                                onClick={() => handleMarkPaid(c.id)}
                                disabled={updatingClinId === c.id}
                                className={`${btn.approve} ${btnSmall}`}
                              >
                                Mark as paid
                              </button>
                            )}
                          </div>
                        </div>

                        {draft !== undefined && (
                          <div className="mt-4 border-t border-separator pt-4">
                            <label htmlFor={`reminder-${c.id}`} className={label}>
                              Reminder the clinic will see
                            </label>
                            <textarea
                              id={`reminder-${c.id}`}
                              rows={2}
                              maxLength={REMINDER_NOTE_MAX}
                              value={draft}
                              onChange={(e) => setReminderDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                              className={input}
                            />
                            <div className="mt-3 flex gap-2">
                              <button
                                onClick={() => handleSendReminder(c.id)}
                                disabled={sendingReminderId === c.id}
                                className={`${btn.primary} ${btnSmall}`}
                              >
                                {sendingReminderId === c.id ? 'Sending…' : 'Send'}
                              </button>
                              <button
                                onClick={() => closeReminder(c.id)}
                                disabled={sendingReminderId === c.id}
                                className={`${btn.plain} ${btnSmall}`}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
