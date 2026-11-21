import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { collection, query, where, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';

const BILLING_URL = import.meta.env.VITE_BILLING_URL;
const FEATURED_LISTING_FEE = 300; // display only: the billing server sets the real amount

const STATUS_COPY = {
  none: {
    label: 'Not featured',
    description: `Featured clinics appear higher in patient search results. It's a one-time ₱${FEATURED_LISTING_FEE} fee, and your listing goes live once an administrator verifies the payment.`,
  },
  awaiting_verification: {
    label: 'Paid — waiting for verification',
    description: 'We received your payment. Your listing goes live once an administrator verifies it.',
  },
  active: {
    label: 'Featured',
    description: 'Your clinic is currently featured and appears at the top of clinic listings.',
  },
};

export default function FeaturedListing() {
  const { currentUser } = useAuth();
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();
  const [searchParams] = useSearchParams();

  const [clinicData, setClinicData] = useState(null);
  const [featuredSessions, setFeaturedSessions] = useState([]);
  const [stopping, setStopping] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!clinId) return;

    const unsubscribe = onSnapshot(doc(db, 'clinics', clinId), (snap) => {
      setClinicData(snap.data());
    });

    const unsubSessions = onSnapshot(
      query(collection(db, 'payment_sessions'), where('clin_id', '==', clinId)),
      (snap) =>
        setFeaturedSessions(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.type === 'featured')
        ),
      (err) => console.error(err)
    );

    return () => {
      unsubscribe();
      unsubSessions();
    };
  }, [clinId]);

  // Back from Stripe: ask the billing server to record the payment in case the webhook is slow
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

  async function handlePayNow() {
    setError('');
    if (!BILLING_URL) {
      setError('The billing service address is not set up yet.');
      return;
    }
    setPaying(true);
    try {
      const token = await currentUser.getIdToken();
      // The server decides the clinic, the amount and the return pages; nothing else is sent.
      const res = await fetch(`${BILLING_URL}/create-featured-checkout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not start the payment.');
      window.location.href = data.url;
    } catch (err) {
      console.error(err);
      setError(
        err.message === 'Failed to fetch'
          ? 'Could not reach the payment service. It may be starting up, so try again in a minute.'
          : err.message
      );
      setPaying(false);
    }
  }

  async function handleStopFeatured() {
    const ok = window.confirm(
      'Stop being featured? Your clinic will no longer appear at the top of patient search results. The listing fee is not refunded, and featuring again needs a new payment.'
    );
    if (!ok) return;

    setStopping(true);
    setError('');
    try {
      await updateDoc(doc(db, 'clinics', clinId), {
        clin_featuredStatus: 'none',
        clin_featuredFeeStatus: 'none',
      });
    } catch (err) {
      console.error(err);
      setError('Could not stop your featured listing. Try again.');
    } finally {
      setStopping(false);
    }
  }

  if (loadingClinId) {
    return (
      <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
        <p className="font-sans text-sm text-slate-600">Loading…</p>
      </section>
    );
  }

  if (clinIdError) {
    return (
      <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
        <p role="alert" className="font-sans text-sm text-rust-600">{clinIdError}</p>
      </section>
    );
  }

  if (!clinicData) {
    return (
      <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
        <p className="font-sans text-sm text-slate-600">Loading…</p>
      </section>
    );
  }

  // Older "requested" / "approved" states from the previous flow count as not featured
  const rawStatus = clinicData.clin_featuredStatus;
  const status = rawStatus === 'active' || rawStatus === 'awaiting_verification' ? rawStatus : 'none';
  const copy = STATUS_COPY[status];
  const awaitingSession = featuredSessions.find((s) => s.status === 'awaiting_verification');
  const pendingSession = featuredSessions.find((s) => s.status === 'pending');
  const verifiedSession = featuredSessions
    .filter((s) => s.status === 'verified')
    .sort((a, b) => (b.created_at?.toMillis?.() ?? 0) - (a.created_at?.toMillis?.() ?? 0))[0];
  const latestSession = [...featuredSessions].sort(
    (a, b) => (b.created_at?.toMillis?.() ?? 0) - (a.created_at?.toMillis?.() ?? 0)
  )[0];
  const lastRejected = status === 'none' && latestSession?.status === 'rejected';
  // Returned from Stripe, but the server has not recorded the payment yet
  const confirming = Boolean(searchParams.get('paid')) && status === 'none' && Boolean(pendingSession);

  return (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Featured listing</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">{copy.description}</p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span
          className={`rounded-full border px-3 py-1 font-sans text-xs font-semibold ${
            status === 'active'
              ? 'border-sage-500/30 bg-sage-500/10 text-sage-600'
              : status === 'awaiting_verification'
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-600'
              : 'border-paper-300 bg-paper-200 text-slate-600'
          }`}
        >
          {copy.label}
        </span>

        {status === 'active' && (
          <button
            onClick={handleStopFeatured}
            disabled={stopping}
            className="rounded-lg border border-rust-500/40 bg-rust-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-rust-600 transition hover:bg-rust-500/20 disabled:opacity-50"
          >
            {stopping ? 'Stopping…' : 'Stop being featured'}
          </button>
        )}
      </div>

      {confirming && (
        <p className="mt-4 rounded-lg border border-sage-500/30 bg-sage-500/10 px-4 py-3 font-sans text-sm text-sage-600">
          Payment received. Confirming it with the payment service…
        </p>
      )}
      {searchParams.get('cancelled') && status === 'none' && (
        <p className="mt-4 rounded-lg border border-paper-300 bg-paper-200 px-4 py-3 font-sans text-sm text-slate-600">
          Payment cancelled. Nothing was charged.
        </p>
      )}
      {lastRejected && (
        <p className="mt-4 rounded-lg border border-rust-500/30 bg-rust-500/10 px-4 py-3 font-sans text-sm text-rust-600">
          Your last featured listing payment was not accepted by the administrator. Please contact them about a refund.
        </p>
      )}

      {status === 'awaiting_verification' && (
        <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 font-sans text-sm text-amber-600">
          ₱{awaitingSession?.amount ?? FEATURED_LISTING_FEE} payment received. Waiting for the administrator to verify it.
          {awaitingSession?.receipt_url && (
            <a
              href={awaitingSession.receipt_url}
              target="_blank"
              rel="noreferrer"
              className="ml-2 font-medium underline"
            >
              View receipt
            </a>
          )}
        </p>
      )}

      {status === 'none' && (
        <div className="mt-5 rounded-lg bg-amber-500/10 p-4">
          <p className="font-sans text-xs uppercase tracking-wide text-amber-600">Listing fee</p>
          <p className="mt-1 font-display text-2xl text-ink-900">₱{FEATURED_LISTING_FEE}</p>
          <button
            onClick={handlePayNow}
            disabled={paying || confirming}
            className="mt-3 rounded-lg bg-ink-900 px-4 py-2 font-sans text-sm font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {paying
              ? 'Opening payment page…'
              : confirming
              ? 'Confirming your payment…'
              : `Pay ₱${FEATURED_LISTING_FEE} to be featured`}
          </button>
          <p className="mt-2 font-sans text-xs text-slate-400">
            Test mode: no real money moves. Use card 4242 4242 4242 4242, any future expiry date, and any 3-digit CVC.
          </p>
        </div>
      )}

      {status === 'active' && verifiedSession?.receipt_url && (
        <a
          href={verifiedSession.receipt_url}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-block font-sans text-xs font-medium text-ink-900 underline"
        >
          View listing fee receipt
        </a>
      )}

      {error && (
        <p role="alert" className="mt-3 font-sans text-sm text-rust-600">
          {error}
        </p>
      )}
    </section>
  );
}
