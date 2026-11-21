import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { collection, query, where, onSnapshot, doc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';
import { formatTimestamp } from '../../utils/formatDate';

const COMMISSION_PER_APPT = 50;
const BILLING_URL = import.meta.env.VITE_BILLING_URL;

export default function Billing() {
  const { currentUser } = useAuth();
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();
  const [searchParams] = useSearchParams();

  const [completedIds, setCompletedIds] = useState([]);
  const [payments, setPayments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [firstPaymentAt, setFirstPaymentAt] = useState(null);
  const [ready, setReady] = useState({ appts: false, pays: false, sess: false, clinic: false });
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!clinId) return;

    const unsubAppts = onSnapshot(
      query(
        collection(db, 'appointments'),
        where('clin_id', '==', clinId),
        where('appt_status', '==', 'completed')
      ),
      (snap) => {
        setCompletedIds(snap.docs.map((d) => d.id));
        setReady((r) => ({ ...r, appts: true }));
      },
      (err) => {
        console.error(err);
        setError('Could not load your appointments.');
        setReady((r) => ({ ...r, appts: true }));
      }
    );

    const unsubPays = onSnapshot(
      query(collection(db, 'payment'), where('clin_id', '==', clinId)),
      (snap) => {
        // Featured listing fees are shown on the Featured Listing page, not here
        setPayments(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => p.pay_type !== 'featured')
        );
        setReady((r) => ({ ...r, pays: true }));
      },
      (err) => {
        console.error(err);
        setError('Could not load your payment records.');
        setReady((r) => ({ ...r, pays: true }));
      }
    );

    const unsubSessions = onSnapshot(
      query(collection(db, 'payment_sessions'), where('clin_id', '==', clinId)),
      (snap) => {
        setSessions(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.type !== 'featured')
        );
        setReady((r) => ({ ...r, sess: true }));
      },
      (err) => {
        console.error(err);
        setReady((r) => ({ ...r, sess: true }));
      }
    );

    const unsubClinic = onSnapshot(
      doc(db, 'clinics', clinId),
      (snap) => {
        setFirstPaymentAt(snap.data()?.clin_firstPaymentAt ?? null);
        setReady((r) => ({ ...r, clinic: true }));
      },
      (err) => {
        console.error(err);
        setReady((r) => ({ ...r, clinic: true }));
      }
    );

    return () => {
      unsubAppts();
      unsubPays();
      unsubSessions();
      unsubClinic();
    };
  }, [clinId]);

  useEffect(() => {
    if (!searchParams.get('paid') || !currentUser || !BILLING_URL) return;
    let tries = 0;
    let stopped = false;

    async function sync() {
      tries += 1;
      try {
        const token = await currentUser.getIdToken();
        const res = await fetch(`${BILLING_URL}/sync-payments`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));
        if (data.recorded) stopped = true;
      } catch (err) {
        console.error(err);
      }
      if (!stopped && tries < 6) setTimeout(sync, 3000);
    }

    sync();
    return () => {
      stopped = true;
    };
  }, [searchParams, currentUser]);

  const settledIds = new Set(payments.map((p) => p.appt_id));
  const awaiting = sessions.filter((s) => s.status === 'awaiting_verification');
  const reservedIds = new Set(awaiting.flatMap((s) => s.appt_ids ?? []));
  const awaitingAmount = awaiting.reduce((sum, s) => sum + (s.amount ?? 0), 0);
  const receiptBySession = {};
  sessions.forEach((s) => {
    if (s.receipt_url) receiptBySession[s.id] = s.receipt_url;
  });
  const unsettledCount = completedIds.filter(
    (id) => !settledIds.has(id) && !reservedIds.has(id)
  ).length;
  const owed = unsettledCount * COMMISSION_PER_APPT;
  // Returned from Stripe, but the server has not recorded the payment yet
  const confirming = Boolean(searchParams.get('paid')) && awaitingAmount === 0 && owed > 0;
  const totalPaid = payments.reduce((sum, p) => sum + (p.pay_amt ?? 0), 0);

  // Group payment records into one history row per payment
  const groups = {};
  payments.forEach((p) => {
    const when = p.pay_date ? formatTimestamp(p.pay_date) : '';
    const key = p.pay_sessionId ?? `manual-${when}`;
    if (!groups[key]) {
      groups[key] = {
        key,
        when,
        millis: p.pay_date?.toMillis?.() ?? 0,
        count: 0,
        amount: 0,
        method: p.pay_sessionId ? 'Stripe (test mode)' : 'Recorded by administrator',
      };
    }
    groups[key].count += 1;
    groups[key].amount += p.pay_amt ?? 0;
  });
  const history = Object.values(groups).sort((a, b) => b.millis - a.millis);

  async function handlePayNow() {
    setError('');
    if (!BILLING_URL) {
      setError('The billing service address is not set up yet.');
      return;
    }
    setPaying(true);
    try {
      const token = await currentUser.getIdToken();
      const pageUrl = `${window.location.origin}${window.location.pathname}`;
      const res = await fetch(`${BILLING_URL}/create-checkout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: `A-Eye commission (${unsettledCount} appointments)`,
          amount: owed * 100, // Stripe wants centavos: PHP 50 -> 5000
          success_url: `${pageUrl}?paid=1`,
          cancel_url: `${pageUrl}?canceled=1`,
          metadata: { clinic_id: clinId, type: 'commission' },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not start the payment.');
      window.location.href = data.url;
    } catch (err) {
      console.error(err);
      setError(
        err.message === 'Failed to fetch'
          ? 'Please wait ...'
          : err.message
      );
      setPaying(false);
    }
  }

  if (loadingClinId || (clinId && !(ready.appts && ready.pays && ready.sess && ready.clinic))) {
    return (
      <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm">
        <p className="font-sans text-sm text-slate-600">Loading…</p>
      </section>
    );
  }

  if (clinIdError) {
    return (
      <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm">
        <p role="alert" className="font-sans text-sm text-rust-600">{clinIdError}</p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Billing</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        A-Eye charges ₱{COMMISSION_PER_APPT} for each appointment you mark as completed.
        Pay what you owe here by card.
      </p>

      {searchParams.get('paid') && (
        <p className="mt-4 rounded-lg border border-sage-500/30 bg-sage-500/10 px-4 py-3 font-sans text-sm text-sage-600">
          Payment received. It will show as paid once the administrator verifies it.
        </p>
      )}
      {searchParams.get('cancelled') && (
        <p className="mt-4 rounded-lg border border-paper-300 bg-paper-200 px-4 py-3 font-sans text-sm text-slate-600">
          Payment cancelled. Nothing was charged.
        </p>
      )}
      {awaitingAmount > 0 && (
        <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 font-sans text-sm text-amber-600">
          ₱{awaitingAmount} payment received. Waiting for the administrator to verify it.
          {awaiting.map(
            (s, i) =>
              s.receipt_url && (
                <a
                  key={s.id}
                  href={s.receipt_url}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-2 font-medium underline"
                >
                  View receipt{awaiting.length > 1 ? ` ${i + 1}` : ''}
                </a>
              )
          )}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 font-sans text-sm text-rust-600">{error}</p>
      )}

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-amber-500/10 p-4">
          <p className="font-sans text-xs uppercase tracking-wide text-amber-600">Amount owed</p>
          <p className="mt-1 font-display text-2xl text-ink-900">₱{owed}</p>
          <p className="font-sans text-xs text-slate-600">
            {unsettledCount} completed appointment{unsettledCount === 1 ? '' : 's'} unpaid
          </p>
        </div>
        <div className="rounded-lg bg-sage-500/10 p-4">
          <p className="font-sans text-xs uppercase tracking-wide text-sage-600">Paid so far</p>
          <p className="mt-1 font-display text-2xl text-ink-900">₱{totalPaid}</p>
          <p className="font-sans text-xs text-slate-600">
            {firstPaymentAt ? `First payment: ${formatTimestamp(firstPaymentAt)}` : 'No payment made yet'}
          </p>
        </div>
      </div>

      <div className="mt-5">
        <button
          onClick={handlePayNow}
          disabled={owed === 0 || paying || confirming}
          className="rounded-lg bg-ink-900 px-4 py-2 font-sans text-sm font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {paying
            ? 'Opening payment page…'
            : confirming
            ? 'Confirming your payment…'
            : owed === 0
            ? 'Nothing to pay'
            : `Pay ₱${owed} now`}
        </button>
        <p className="mt-2 font-sans text-xs text-slate-400">
          Test mode: no real money moves. Use card 4242 4242 4242 4242, any future expiry date, and any 3-digit CVC.
        </p>
      </div>

      <div className="mt-6">
        <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
          Payment history
        </p>
        {history.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-slate-600">No payments yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {history.map((h) => (
              <div
                key={h.key}
                className="flex items-center justify-between rounded-lg border border-paper-300 px-4 py-3"
              >
                <div>
                  <p className="font-sans text-sm font-semibold text-ink-900">₱{h.amount}</p>
                  <p className="font-sans text-xs text-slate-600">
                    {h.count} appointment{h.count === 1 ? '' : 's'} · {h.method}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-sans text-xs text-slate-400">{h.when}</p>
                  {receiptBySession[h.key] && (
                    <a
                      href={receiptBySession[h.key]}
                      target="_blank"
                      rel="noreferrer"
                      className="font-sans text-xs font-medium text-ink-900 underline"
                    >
                      View receipt
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}