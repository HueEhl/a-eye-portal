import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { collection, query, where, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';

const BILLING_URL = import.meta.env.VITE_BILLING_URL;

const STATUS_COPY = {
  none: {
    label: 'Not featured',
    description: 'Featured clinics appear higher in patient search results.',
  },
  requested: {
    label: 'Requested — pending review',
    description: "We'll let you know once an administrator reviews your request.",
  },
  approved: {
    label: 'Approved — payment pending',
    description: 'Your request was approved. Settle the listing fee to go live as featured.',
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
  const [requesting, setRequesting] = useState(false);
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
      const pageUrl = `${window.location.origin}${window.location.pathname}`;
      const res = await fetch(`${BILLING_URL}/create-featured-checkout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clinic_id: clinId,
          success_url: `${pageUrl}?paid=1`,
          cancel_url: `${pageUrl}?canceled=1`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Could not start the payment.');
      window.location.href = data.url;
    } catch (err) {
      console.error(err);
      setError(err.message === 'Failed to fetch' ? 'Please wait ...' : err.message);
      setPaying(false);
    }
  }

  async function handleRequest() {
    setRequesting(true);
    setError('');
    try {
      await updateDoc(doc(db, 'clinics', clinId), {
        clin_featuredStatus: 'requested',
      });
    } catch (err) {
      console.error(err);
      setError('Could not submit your request. Try again.');
    } finally {
      setRequesting(false);
    }
  }

  async function handleStopFeatured() {
    const ok = window.confirm(
      'Stop being featured? Your clinic will no longer appear at the top of patient search results. The listing fee is not refunded, and featuring again needs a new request and fee.'
    );
    if (!ok) return;

    setRequesting(true);
    setError('');
    try {
      await updateDoc(doc(db, 'clinics', clinId), {
        clin_featuredStatus: 'none',
      });
    } catch (err) {
      console.error(err);
      setError('Could not stop your featured listing. Try again.');
    } finally {
      setRequesting(false);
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

  const status = clinicData.clin_featuredStatus || 'none';
  const copy = STATUS_COPY[status];
  const feeOwed = clinicData.clin_featuredFeeOwed || 0;
  const feeStatus = clinicData.clin_featuredFeeStatus;
  const awaitingSession = featuredSessions.find((s) => s.status === 'awaiting_verification');
  const verifiedSession = featuredSessions.find((s) => s.status === 'verified');
  // Returned from Stripe, but the server has not recorded the payment yet
  const confirming = Boolean(searchParams.get('paid')) && !awaitingSession;

  return (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Featured listing</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">{copy.description}</p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span
          className={`rounded-full border px-3 py-1 font-sans text-xs font-semibold ${
            status === 'active'
              ? 'border-sage-500/30 bg-sage-500/10 text-sage-600'
              : status === 'requested' || status === 'approved'
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-600'
              : 'border-paper-300 bg-paper-200 text-slate-600'
          }`}
        >
          {copy.label}
        </span>

        {status === 'none' && (
          <button
            onClick={handleRequest}
            disabled={requesting}
            className="rounded-lg bg-ink-900 px-4 py-2 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {requesting ? 'Submitting…' : 'Request featured listing'}
          </button>
        )}

        {status === 'active' && (
          <button
            onClick={handleStopFeatured}
            disabled={requesting}
            className="rounded-lg border border-rust-500/40 bg-rust-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-rust-600 transition hover:bg-rust-500/20 disabled:opacity-50"
          >
            {requesting ? 'Stopping…' : 'Stop being featured'}
          </button>
        )}
      </div>

      {searchParams.get('paid') && (
        <p className="mt-4 rounded-lg border border-sage-500/30 bg-sage-500/10 px-4 py-3 font-sans text-sm text-sage-600">
          Payment received. Your listing goes live once the administrator verifies it.
        </p>
      )}
      {searchParams.get('cancelled') && (
        <p className="mt-4 rounded-lg border border-paper-300 bg-paper-200 px-4 py-3 font-sans text-sm text-slate-600">
          Payment cancelled. Nothing was charged.
        </p>
      )}

      {status === 'approved' && feeStatus === 'owed' && (
        awaitingSession ? (
          <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 font-sans text-sm text-amber-600">
            ₱{awaitingSession.amount} payment received. Waiting for the administrator to verify it.
            {awaitingSession.receipt_url && (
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
        ) : (
          <div className="mt-5 rounded-lg bg-amber-500/10 p-4">
            <p className="font-sans text-xs uppercase tracking-wide text-amber-600">Listing fee owed</p>
            <p className="mt-1 font-display text-2xl text-ink-900">₱{feeOwed}</p>
            <button
              onClick={handlePayNow}
              disabled={paying || confirming || feeOwed <= 0}
              className="mt-3 rounded-lg bg-ink-900 px-4 py-2 font-sans text-sm font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {paying ? 'Opening payment page…' : confirming ? 'Confirming your payment…' : 'Pay now'}
            </button>
            <p className="mt-2 font-sans text-xs text-slate-400">
              Test mode: no real money moves. Use card 4242 4242 4242 4242, any future expiry date, and any 3-digit CVC.
            </p>
          </div>
        )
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
