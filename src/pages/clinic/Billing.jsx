import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { collection, query, where, onSnapshot, doc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';
import { formatTimestamp, formatDateString } from '../../utils/formatDate';
import { COMMISSION_PER_APPT, computeOwed, commissionDueDate, isFeaturedPayment } from '../../utils/billing';
import { banner, btn, card, empty, rowBar, text, tile } from '../../components/ui';
import PageTitle from '../../components/PageTitle';
import { SkeletonTiles } from '../../components/Skeleton';
import { useCountUp } from '../../hooks/useCountUp';

// "₱1,250"
function peso(n) {
  return `₱${(n ?? 0).toLocaleString('en-PH')}`;
}

const BILLING_URL = import.meta.env.VITE_BILLING_URL;

export default function Billing() {
  const { currentUser } = useAuth();
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();
  const [searchParams] = useSearchParams();

  const [completedIds, setCompletedIds] = useState([]);
  const [completedAppts, setCompletedAppts] = useState({}); // id -> appointment, for due dates
  const [payments, setPayments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [firstPaymentAt, setFirstPaymentAt] = useState(null);
  const [ready, setReady] = useState({ appts: false, pays: false, sess: false, clinic: false });
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [liveOk, setLiveOk] = useState(true);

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
        setCompletedAppts(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()])));
        setReady((r) => ({ ...r, appts: true }));
      },
      (err) => {
        console.error(err);
        setError('We couldn’t load your appointments. Please refresh the page.');
        setLiveOk(false);
        setReady((r) => ({ ...r, appts: true }));
      }
    );

    const unsubPays = onSnapshot(
      query(collection(db, 'payment'), where('clin_id', '==', clinId)),
      (snap) => {
        // Featured listing fees are shown on the Featured Listing page, not here
        setPayments(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => !isFeaturedPayment(p))
        );
        setReady((r) => ({ ...r, pays: true }));
      },
      (err) => {
        console.error(err);
        setError('We couldn’t load your payments. Please refresh the page.');
        setLiveOk(false);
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

  const awaiting = sessions.filter((s) => s.status === 'awaiting_verification');
  const awaitingAmount = awaiting.reduce((sum, s) => sum + (s.amount ?? 0), 0);
  const receiptBySession = {};
  sessions.forEach((s) => {
    if (s.receipt_url) receiptBySession[s.id] = s.receipt_url;
  });
  const { owed, unsettledCount, unsettledIds } = computeOwed({ completedIds, payments, sessions });

  // Unpaid appointments with their due date, earliest due first
  const todayStart = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
  const unpaidRows = unsettledIds
    .map((id) => {
      const appt = completedAppts[id];
      return { id, date: appt?.appt_date, due: commissionDueDate(appt) };
    })
    .sort((a, b) => (a.due?.getTime() ?? 0) - (b.due?.getTime() ?? 0));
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
        method: p.pay_sessionId ? 'Card (test mode)' : 'Added by an A-Eye admin',
      };
    }
    groups[key].count += 1;
    groups[key].amount += p.pay_amt ?? 0;
  });
  const history = Object.values(groups).sort((a, b) => b.millis - a.millis);

  async function handlePayNow() {
    setError('');
    if (!BILLING_URL) {
      setError('Online payment isn’t set up yet. Please contact A-Eye.');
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
          title: `A-Eye fees (${unsettledCount} visits)`,
          amount: owed * 100, // Stripe wants centavos: PHP 50 -> 5000
          success_url: `${pageUrl}?paid=1`,
          cancel_url: `${pageUrl}?canceled=1`,
          metadata: { clinic_id: clinId, type: 'commission' },
        }),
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

  const owedShown = useCountUp(owed);
  const paidShown = useCountUp(totalPaid);
  const loadingPage = loadingClinId || (clinId && !(ready.appts && ready.pays && ready.sess && ready.clinic));

  const title = (
    <PageTitle
      title="Payments"
      description={`A-Eye charges ₱${COMMISSION_PER_APPT} for each patient you mark as came. You can pay your fees here by card.`}
      live={loadingPage || clinIdError ? undefined : liveOk}
    />
  );

  if (loadingPage) {
    return (
      <div>
        {title}
        <SkeletonTiles count={2} />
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

  return (
    <div>
      {title}

      <div className="space-y-3">
        {searchParams.get('paid') && (
          <p role="status" className={banner.success}>
            We got your payment. It will show as paid after an A-Eye admin checks it.
          </p>
        )}
        {(searchParams.get('canceled') || searchParams.get('cancelled')) && (
          <p role="status" className={banner.info}>
            You cancelled the payment. You were not charged.
          </p>
        )}
        {awaitingAmount > 0 && (
          <p role="status" className={banner.attention}>
            We got your {peso(awaitingAmount)} payment. It's waiting for an A-Eye admin to check it.
            {awaiting.map(
              (s, i) =>
                s.receipt_url && (
                  <a
                    key={s.id}
                    href={s.receipt_url}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-2 font-semibold underline"
                  >
                    See receipt{awaiting.length > 1 ? ` ${i + 1}` : ''}
                  </a>
                )
            )}
          </p>
        )}
        {error && (
          <p role="alert" className={banner.error}>{error}</p>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className={tile.sunshine}>
          <p className={text.stat}>{peso(owedShown)}</p>
          <p className={`mt-2 text-sunshine-text ${text.tileTitle}`}>Fees to pay</p>
          <p className={`mt-1 ${text.sub}`}>
            {unsettledCount} visit{unsettledCount === 1 ? '' : 's'} not paid yet
          </p>
        </div>
        <div className={tile.mint}>
          <p className={text.stat}>{peso(paidShown)}</p>
          <p className={`mt-2 text-mint-text ${text.tileTitle}`}>Paid so far</p>
          <p className={`mt-1 ${text.sub}`}>
            {firstPaymentAt ? `First payment: ${formatTimestamp(firstPaymentAt)}` : 'No payments yet'}
          </p>
        </div>
      </div>

      <section className={`mt-6 ${card}`}>
        <h3 className={text.sectionTitle}>Pay your fees</h3>
        {unpaidRows.length > 0 && (
          <>
            <p className={`mt-1 ${text.sub}`}>Pay within 7 days of each visit.</p>
            <ul className="mt-4 max-h-72 overflow-y-auto rounded-3xl border border-hairline bg-white/70">
              {unpaidRows.map((r) => {
                const overdue = r.due && r.due < todayStart;
                return (
                  <li
                    key={r.id}
                    className={`flex min-h-14 flex-wrap items-center justify-between gap-2 border-t border-separator px-4 py-2 first:border-t-0 ${rowBar(overdue ? 'semi' : 'sunshine')}`}
                  >
                    <span className={`tabular-nums ${text.body}`}>
                      {r.date ? formatDateString(r.date) : 'Visit'} · {peso(COMMISSION_PER_APPT)}
                    </span>
                    <span className={overdue ? 'font-sans text-[0.9375rem] font-semibold text-semi-text' : text.sub}>
                      {r.due
                        ? `${overdue ? 'Late since' : 'Pay by'} ${r.due.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}`
                        : 'No due date'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <div className="mt-5">
          <button onClick={handlePayNow} disabled={owed === 0 || paying || confirming} className={btn.primary}>
            {paying
              ? 'Opening payment page…'
              : confirming
              ? 'Checking your payment…'
              : owed === 0
              ? 'Nothing to pay'
              : `Pay ${peso(owed)} now`}
          </button>
          <p className={`mt-2 ${text.caption}`}>
            Test mode: no real money is used. Use card number 4242 4242 4242 4242, any future date, and any 3 numbers for the security code.
          </p>
        </div>
      </section>

      <section className={`mt-6 ${card}`}>
        <h3 className={text.sectionTitle}>Payment history</h3>
        {history.length === 0 ? (
          <p className={`mt-4 ${empty}`}>No payments yet. Your payments will show here.</p>
        ) : (
          <ul className="mt-4 overflow-hidden rounded-3xl border border-hairline bg-white/70">
            {history.map((h, i) => (
              <li
                key={h.key}
                style={{ '--i': i }}
                className={`aeye-rise flex min-h-14 items-center justify-between gap-3 border-t border-separator px-4 py-3 first:border-t-0 ${rowBar('mint')}`}
              >
                <div>
                  <p className={`tabular-nums ${text.headline}`}>{peso(h.amount)}</p>
                  <p className={text.sub}>
                    {h.count} visit{h.count === 1 ? '' : 's'} · {h.method}
                  </p>
                </div>
                <div className="text-right">
                  <p className={text.caption}>{h.when}</p>
                  {receiptBySession[h.key] && (
                    <a
                      href={receiptBySession[h.key]}
                      target="_blank"
                      rel="noreferrer"
                      className="font-sans text-sm font-semibold text-primary underline underline-offset-2 hover:text-primary-dark"
                    >
                      See receipt
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
