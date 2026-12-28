import { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { badge, banner, btn, btnSmall, card, empty, rowBar, tab, tabCount, tabList, text } from '../../components/ui';
import PageTitle from '../../components/PageTitle';
import Burst from '../../components/Burst';
import { SkeletonRows } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';

const FEATURED_LISTING_FEE = 300;

export default function FeaturedListingRequests() {
  const [awaiting, setAwaiting] = useState([]);
  const [active, setActive] = useState([]);
  const [featuredSessions, setFeaturedSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [view, setView] = useState('check'); // 'check' = payments to check, 'active' = featured now
  const [liveOk, setLiveOk] = useState(true);
  const [burst, setBurst] = useState(0);
  const showToast = useToast();

  useEffect(() => {
    // "approved" is included for clinics that paid under the old two-step flow
    const unsubAwaiting = onSnapshot(
      query(collection(db, 'clinics'), where('clin_featuredStatus', 'in', ['awaiting_verification', 'approved'])),
      (snap) =>
        setAwaiting(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.clin_isDeleted !== true)
        ),
      (err) => {
        console.error(err);
        setError('We couldn’t load the clinics waiting to be checked. Please refresh the page.');
        setLiveOk(false);
      }
    );

    const unsubActive = onSnapshot(
      query(collection(db, 'clinics'), where('clin_featuredStatus', '==', 'active')),
      (snap) => {
        setActive(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.clin_isDeleted !== true)
        );
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('We couldn’t load the featured clinics. Please refresh the page.');
        setLiveOk(false);
        setLoading(false);
      }
    );

    const unsubSessions = onSnapshot(
      query(collection(db, 'payment_sessions'), where('status', '==', 'awaiting_verification')),
      (snap) =>
        setFeaturedSessions(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((s) => s.type === 'featured')
        ),
      (err) => {
        console.error(err);
        setError('We couldn’t load the payments waiting to be checked. Please refresh the page.');
      }
    );

    return () => {
      unsubAwaiting();
      unsubActive();
      unsubSessions();
    };
  }, []);

  async function handleVerify(clinic, session) {
    const amount = session.amount ?? FEATURED_LISTING_FEE;
    const ok = window.confirm(
      `Did you check the ₱${amount} payment from "${clinic.clin_name}" on the receipt or in Stripe? If yes, it will be marked as paid and the clinic will be featured.`
    );
    if (!ok) return;

    setUpdatingId(clinic.id);
    setError('');
    try {
      const batch = writeBatch(db);
      batch.set(doc(collection(db, 'payment')), {
        clin_id: clinic.id,
        pay_amt: amount,
        pay_date: serverTimestamp(),
        pay_method: 'stripe',
        pay_sessionId: session.id,
      });
      batch.update(doc(db, 'payment_sessions', session.id), {
        status: 'verified',
        verified_at: serverTimestamp(),
      });
      batch.update(doc(db, 'clinics', clinic.id), {
        clin_featuredStatus: 'active',
        clin_featuredFeeStatus: 'paid',
      });
      await batch.commit();
      setBurst((n) => n + 1);
      showToast(`${clinic.clin_name} is featured now`);
    } catch (err) {
      console.error(err);
      setError('We couldn’t mark that payment as paid. Please try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleReject(clinic, session) {
    const ok = window.confirm(
      session
        ? `Don't accept the ₱${session.amount ?? FEATURED_LISTING_FEE} payment from "${clinic.clin_name}"? The clinic won't be featured. You need to give the money back yourself in Stripe; this website can't do it.`
        : `Set "${clinic.clin_name}" back to not featured? We couldn't find a payment for it.`
    );
    if (!ok) return;

    setUpdatingId(clinic.id);
    setError('');
    try {
      const batch = writeBatch(db);
      if (session) {
        batch.update(doc(db, 'payment_sessions', session.id), {
          status: 'rejected',
          rejected_at: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'clinics', clinic.id), {
        clin_featuredStatus: 'none',
        clin_featuredFeeStatus: 'none',
      });
      await batch.commit();
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that. Please try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCancelListing(clinic) {
    const ok = window.confirm(
      `Stop featuring "${clinic.clin_name}"? It will no longer show near the top for patients. To be featured again, the clinic must pay again.`
    );
    if (!ok) return;

    setUpdatingId(clinic.id);
    setError('');
    try {
      await updateDoc(doc(db, 'clinics', clinic.id), {
        clin_featuredStatus: 'none',
        clin_featuredFeeStatus: 'none',
      });
    } catch (err) {
      console.error(err);
      setError('We couldn’t stop featuring that clinic. Please try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  // A row for every clinic with a payment to check, plus clinics marked as paid with no payment found.
  // Old-flow "approved" clinics without a payment are simply not featured, so they are left out.
  const awaitingRows = awaiting
    .map((clinic) => ({ clinic, session: featuredSessions.find((s) => s.clin_id === clinic.id) }))
    .filter(({ clinic, session }) => session || clinic.clin_featuredStatus === 'awaiting_verification');

  const rows = view === 'check' ? awaitingRows : active.map((clinic) => ({ clinic, session: null }));

  return (
    <div>
      <PageTitle
        title="Featured clinics"
        description={`Clinics pay ₱${FEATURED_LISTING_FEE} by card to be featured. Check each payment, then mark it as paid so the clinic is featured.`}
        live={loading ? undefined : liveOk}
      />

      {error && (
        <p role="alert" className={`mb-4 ${banner.error}`}>
          {error}
        </p>
      )}

      <section className={`relative ${card}`}>
        <Burst trigger={burst} />
        <div className={`${tabList} mt-0`} role="tablist" aria-label="Show featured clinics">
          {[
            { value: 'check', label: 'Payments to check', count: awaitingRows.length },
            { value: 'active', label: 'Featured now', count: active.length },
          ].map((t) => (
            <button
              key={t.value}
              role="tab"
              aria-selected={view === t.value}
              onClick={() => setView(t.value)}
              className={tab(view === t.value)}
            >
              {t.label} <span className={tabCount(view === t.value)}>{t.count}</span>
            </button>
          ))}
        </div>

        <div className="mt-5">
          {loading ? (
            <SkeletonRows count={2} />
          ) : rows.length === 0 ? (
            <p className={empty}>{view === 'check' ? 'No payments to check right now.' : 'No featured clinics yet.'}</p>
          ) : (
            <ul key={view} className="overflow-hidden rounded-3xl border border-hairline bg-white/70">
              {rows.map(({ clinic: c, session }, i) => (
                <li
                  key={c.id}
                  style={{ '--i': i }}
                  className={`aeye-rise flex min-h-14 flex-col gap-3 border-t border-separator px-4 py-4 first:border-t-0 sm:px-5 md:flex-row md:items-center md:justify-between ${rowBar(
                    view === 'check' ? 'sunshine' : 'mint'
                  )}`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={text.headline}>{c.clin_name}</p>
                      {view === 'check' ? (
                        <span className={badge('sunshine')}>Waiting</span>
                      ) : (
                        <span className={badge('mint')}>Featured, fee paid</span>
                      )}
                    </div>
                    {view === 'check' && (
                      <p className={`mt-1 ${text.sub}`}>
                        {session
                          ? `Paid ₱${session.amount ?? FEATURED_LISTING_FEE} by card. Check the receipt, then mark as paid.`
                          : 'We couldn’t find a payment. Set it back so the clinic can pay again.'}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {session?.receipt_url && (
                      <a href={session.receipt_url} target="_blank" rel="noreferrer" className={`${btn.secondary} ${btnSmall}`}>
                        See receipt
                      </a>
                    )}
                    {view === 'check' && session && (
                      <button onClick={() => handleVerify(c, session)} disabled={updatingId === c.id} className={`${btn.approve} ${btnSmall}`}>
                        Mark as paid
                      </button>
                    )}
                    {view === 'check' ? (
                      <button onClick={() => handleReject(c, session)} disabled={updatingId === c.id} className={`${btn.danger} ${btnSmall}`}>
                        {session ? 'Don’t accept' : 'Set back'}
                      </button>
                    ) : (
                      <button onClick={() => handleCancelListing(c)} disabled={updatingId === c.id} className={`${btn.danger} ${btnSmall}`}>
                        Stop featuring
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
