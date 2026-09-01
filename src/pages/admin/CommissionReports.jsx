// src/pages/admin/CommissionReports.jsx
//
// Admin's aggregated-only view, per the privacy-protective scope: total
// screenings (app-wide — screenings aren't linked to a clinic, so this
// is one overall number, not per-clinic), total completed appointments
// per clinic, and total commission owed per clinic with a Mark as Paid
// action. Never touches individual screening images, per-user
// appointment details, or individual payment records.
//
// Commission amounts are read from commission_billing, not recomputed
// here — AppointmentsList.jsx (clinic side) is the only place that adds
// to bill_amountOwed, when a clinic marks an appointment Completed.
// Marking Paid here just closes out the open period; the next
// completed appointment for that clinic starts a fresh one.

import { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';

export default function CommissionReports() {
  const [clinics, setClinics] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [billingDocs, setBillingDocs] = useState([]);
  const [totalScreenings, setTotalScreenings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingClinId, setUpdatingClinId] = useState(null);

  useEffect(() => {
    const unsubClinics = onSnapshot(
      query(collection(db, 'clinics'), where('clin_status', '==', 'approved')),
      (snap) => setClinics(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => {
        console.error(err);
        setError('Could not load clinics.');
      }
    );

    const unsubAppointments = onSnapshot(
      query(collection(db, 'appointments'), where('appt_status', '==', 'completed')),
      (snap) => setAppointments(snap.docs.map((d) => d.data())),
      (err) => {
        console.error(err);
        setError('Could not load appointments.');
      }
    );

    const unsubBilling = onSnapshot(
      collection(db, 'commission_billing'),
      (snap) => {
        setBillingDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('Could not load commission billing.');
        setLoading(false);
      }
    );

    // One-time count — screenings aren't tied to a clinic, so this is
    // just a single app-wide total, not something we filter or listen
    // to live.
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
    };
  }, []);

  async function handleMarkPaid(billingDocId) {
    setUpdatingClinId(billingDocId);
    try {
      await updateDoc(doc(db, 'commission_billing', billingDocId), {
        bill_status: 'paid',
        bill_periodEnd: serverTimestamp(),
      });
    } catch (err) {
      console.error(err);
      setError('Could not update that billing record. Try again.');
    } finally {
      setUpdatingClinId(null);
    }
  }

  // --- Derived, per-clinic numbers ---

  const completedCountByClinic = appointments.reduce((acc, appt) => {
    acc[appt.clin_id] = (acc[appt.clin_id] ?? 0) + 1;
    return acc;
  }, {});

  const openBillingByClinic = billingDocs.reduce((acc, b) => {
    if (b.bill_status === 'owed') acc[b.clin_id] = b;
    return acc;
  }, {});

  const totalCompletedAppointments = appointments.length;
  const totalOwed = Object.values(openBillingByClinic).reduce(
    (sum, b) => sum + (b.bill_amountOwed ?? 0),
    0
  );

  return (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Reports</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Aggregated totals only — no individual screening, appointment, or payment records.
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
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-paper-200 p-4">
              <p className="font-sans text-xs uppercase tracking-wide text-slate-600">Total screenings</p>
              <p className="mt-1 font-display text-2xl text-ink-900">{totalScreenings ?? '—'}</p>
            </div>
            <div className="rounded-lg bg-paper-200 p-4">
              <p className="font-sans text-xs uppercase tracking-wide text-slate-600">Completed appointments</p>
              <p className="mt-1 font-display text-2xl text-ink-900">{totalCompletedAppointments}</p>
            </div>
            <div className="rounded-lg bg-amber-500/10 p-4">
              <p className="font-sans text-xs uppercase tracking-wide text-amber-600">Commission owed</p>
              <p className="mt-1 font-display text-2xl text-ink-900">₱{totalOwed}</p>
            </div>
          </div>

          <div className="mt-6">
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
              Per clinic
            </p>
            <div className="mt-3 space-y-2">
              {clinics.length === 0 ? (
                <p className="font-sans text-sm text-slate-600">No approved clinics yet.</p>
              ) : (
                clinics.map((c) => {
                  const completed = completedCountByClinic[c.id] ?? 0;
                  const openBilling = openBillingByClinic[c.id];
                  const owed = openBilling?.bill_amountOwed ?? 0;

                  return (
                    <div
                      key={c.id}
                      className="flex flex-col gap-2 rounded-lg border border-paper-300 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-sans text-sm font-semibold text-ink-900">{c.clin_name}</p>
                        <p className="font-sans text-xs text-slate-600">
                          {completed} completed appointment{completed === 1 ? '' : 's'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-sans text-sm font-semibold text-ink-900">₱{owed} owed</span>
                        {owed > 0 && (
                          <button
                            onClick={() => handleMarkPaid(openBilling.id)}
                            disabled={updatingClinId === openBilling.id}
                            className="rounded-lg border border-sage-500/40 bg-sage-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-sage-600 transition hover:bg-sage-500/20 disabled:opacity-50"
                          >
                            Mark as Paid
                          </button>
                        )}
                      </div>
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
