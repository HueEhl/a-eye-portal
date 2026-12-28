import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { collection, query, where, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';
import { badge, banner, btn, card, empty, rowBar, text, tile } from '../../components/ui';
import PageTitle from '../../components/PageTitle';
import { SkeletonTiles } from '../../components/Skeleton';
import { formatTimestamp } from '../../utils/formatDate';

// How each payment looks in the history list
const SESSION_STATUS = {
  pending: { label: 'Not finished', kind: 'neutral' },
  awaiting_verification: { label: 'Waiting for A-Eye to check', kind: 'sunshine' },
  verified: { label: 'Accepted', kind: 'mint' },
  rejected: { label: 'Not accepted', kind: 'lilac' },
};

const BILLING_URL = import.meta.env.VITE_BILLING_URL;
const FEATURED_LISTING_FEE = 300; // display only: the billing server sets the real amount

const STATUS_COPY = {
  none: {
    label: 'Not featured',
    description: `Featured clinics show near the top when patients look for a clinic in the app. You pay ₱${FEATURED_LISTING_FEE} once. Your clinic is featured after an A-Eye admin checks your payment.`,
  },
  awaiting_verification: {
    label: 'Paid, waiting for A-Eye to check',
    description: 'We got your payment. Your clinic will be featured after an A-Eye admin checks it.',
  },
  active: {
    label: 'Featured',
    description: 'Your clinic is featured. It shows near the top when patients look for a clinic.',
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
      setError('Online payment isn’t set up yet. Please contact A-Eye.');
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
      if (!res.ok) throw new Error(data.detail || 'We couldn’t open the payment page. Please try again.');
      window.location.href = data.url;
    } catch (err) {
      console.error(err);
      setError(
        err.message === 'Failed to fetch'
          ? 'We couldn’t reach the payment page. Please try again in a minute.'
          : err.message
      );
      setPaying(false);
    }
  }

  async function handleStopFeatured() {
    const ok = window.confirm(
      'Stop being featured? Your clinic will no longer show near the top. You won’t get the ₱300 back, and you’ll need to pay again to be featured later.'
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
      setError('We couldn’t stop it. Please try again.');
    } finally {
      setStopping(false);
    }
  }

  const title = (
    <PageTitle
      title="Get featured"
      description="Featured clinics show near the top when patients look for a clinic in the A-Eye app."
    />
  );

  if (loadingClinId || (!clinIdError && !clinicData)) {
    return (
      <div>
        {title}
        <SkeletonTiles count={1} />
      </div>
    );
  }

  if (clinIdError) {
    return (
      <div>
        {title}
        <p role="alert" className={banner.error}>{clinIdError}</p>
      </div>
    );
  }

  // Older "requested" / "approved" states from the previous flow count as not featured
  const rawStatus = clinicData.clin_featuredStatus;
  const status = rawStatus === 'active' || rawStatus === 'awaiting_verification' ? rawStatus : 'none';
  const copy = STATUS_COPY[status];
  const awaitingSession = featuredSessions.find((s) => s.status === 'awaiting_verification');
  const pendingSession = featuredSessions.find((s) => s.status === 'pending');
  const sortedSessions = [...featuredSessions].sort(
    (a, b) => (b.created_at?.toMillis?.() ?? 0) - (a.created_at?.toMillis?.() ?? 0)
  );
  const verifiedSession = sortedSessions.find((s) => s.status === 'verified');
  const latestSession = sortedSessions[0];
  const lastRejected = status === 'none' && latestSession?.status === 'rejected';
  // Returned from Stripe, but the server has not recorded the payment yet
  const confirming = Boolean(searchParams.get('paid')) && status === 'none' && Boolean(pendingSession);
  const history = sortedSessions.filter((s) => s.status !== 'pending');

  return (
    <div>
      {title}

      <div className="space-y-3">
        {confirming && (
          <p role="status" className={banner.success}>
            We got your payment. Checking it now…
          </p>
        )}
        {(searchParams.get('canceled') || searchParams.get('cancelled')) && status === 'none' && (
          <p role="status" className={banner.info}>
            You cancelled the payment. You were not charged.
          </p>
        )}
        {lastRejected && (
          <p role="status" className={banner.error}>
            An A-Eye admin did not accept your last payment to be featured. Please contact A-Eye about getting your money back.
          </p>
        )}
        {error && (
          <p role="alert" className={banner.error}>
            {error}
          </p>
        )}
      </div>

      <div className={`mt-6 ${tile.sunshine}`}>
        <div className="flex flex-wrap items-center gap-3 pr-8">
          <span className={badge(status === 'active' ? 'mint' : status === 'awaiting_verification' ? 'sunshine' : 'neutral')}>
            {copy.label}
          </span>
        </div>
        <p className={`mt-3 max-w-prose ${text.body}`}>{copy.description}</p>

        {status === 'awaiting_verification' && (
          <p className={`mt-3 ${text.sub}`}>
            We got your ₱{awaitingSession?.amount ?? FEATURED_LISTING_FEE} payment. It's waiting for an A-Eye admin to check it.
            {awaitingSession?.receipt_url && (
              <a href={awaitingSession.receipt_url} target="_blank" rel="noreferrer" className="ml-2 font-semibold text-primary underline">
                See receipt
              </a>
            )}
          </p>
        )}

        {status === 'none' && (
          <div className="mt-5">
            <p className={text.caption}>Fee to be featured</p>
            <p className={`mt-1 ${text.stat}`}>₱{FEATURED_LISTING_FEE}</p>
            <button onClick={handlePayNow} disabled={paying || confirming} className={`${btn.sunshine} mt-4`}>
              {paying
                ? 'Opening payment page…'
                : confirming
                ? 'Checking your payment…'
                : `Pay ₱${FEATURED_LISTING_FEE} to be featured`}
            </button>
            <p className={`mt-2 ${text.caption}`}>
              Test mode: no real money is used. Use card number 4242 4242 4242 4242, any future date, and any 3 numbers for the security code.
            </p>
          </div>
        )}

        {status === 'active' && (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {verifiedSession?.receipt_url && (
              <a href={verifiedSession.receipt_url} target="_blank" rel="noreferrer" className={btn.secondary}>
                See your receipt
              </a>
            )}
            <button onClick={handleStopFeatured} disabled={stopping} className={btn.danger}>
              {stopping ? 'Stopping…' : 'Stop being featured'}
            </button>
          </div>
        )}
      </div>

      <section className={`mt-6 ${card}`}>
        <h3 className={text.sectionTitle}>Your payments to be featured</h3>
        {history.length === 0 ? (
          <p className={`mt-4 ${empty}`}>No payments yet. They will show here after you pay.</p>
        ) : (
          <ul className="mt-4 overflow-hidden rounded-3xl border border-hairline bg-white/70">
            {history.map((h, i) => {
              const meta = SESSION_STATUS[h.status] ?? { label: h.status, kind: 'neutral' };
              return (
                <li
                  key={h.id}
                  style={{ '--i': i }}
                  className={`aeye-rise flex min-h-14 flex-wrap items-center justify-between gap-3 border-t border-separator px-4 py-3 first:border-t-0 ${rowBar(meta.kind)}`}
                >
                  <div>
                    <p className={`tabular-nums ${text.headline}`}>₱{h.amount ?? FEATURED_LISTING_FEE}</p>
                    <p className={text.caption}>{h.created_at ? formatTimestamp(h.created_at) : ''}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    {h.receipt_url && (
                      <a href={h.receipt_url} target="_blank" rel="noreferrer" className="font-sans text-sm font-semibold text-primary underline">
                        See receipt
                      </a>
                    )}
                    <span className={badge(meta.kind)}>{meta.label}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
