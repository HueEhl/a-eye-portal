import { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';

const FEATURED_LISTING_FEE = 300;

export default function FeaturedListingRequests() {
  const [awaiting, setAwaiting] = useState([]);
  const [active, setActive] = useState([]);
  const [featuredSessions, setFeaturedSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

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
        setError('Could not load listings waiting for verification.');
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
        setError('Could not load featured clinics.');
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
        setError('Could not load payments awaiting verification.');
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
      `Confirm you checked this ₱${amount} featured listing payment from "${clinic.clin_name}" (on the receipt or in your Stripe dashboard)? This records it as paid and makes the listing active.`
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
        pay_type: 'featured',
      });
      batch.update(doc(db, 'payment_sessions', session.id), {
        status: 'verified',
        verified_at: serverTimestamp(),
      });
      batch.update(doc(db, 'clinics', clinic.id), {
        clin_featuredStatus: 'active',
        clin_featuredFeeStatus: 'paid',
        clin_featuredFeeOwed: 0,
      });
      await batch.commit();
    } catch (err) {
      console.error(err);
      setError('Could not verify that payment. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleReject(clinic, session) {
    const ok = window.confirm(
      session
        ? `Reject the ₱${session.amount ?? FEATURED_LISTING_FEE} featured listing payment from "${clinic.clin_name}"? The listing will not go live. Refund the payment yourself in the Stripe dashboard; the portal cannot refund it.`
        : `Reset "${clinic.clin_name}" to not featured? No payment record was found for it.`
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
      setError('Could not reject that payment. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCancelListing(clinic) {
    const ok = window.confirm(
      `Cancel the featured listing for "${clinic.clin_name}"? It will stop appearing at the top of patient search results. To be featured again, the clinic must pay again.`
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
      setError('Could not cancel that featured listing.');
    } finally {
      setUpdatingId(null);
    }
  }

  // A row for every clinic with a payment to check, plus clinics marked as paid with no payment found.
  // Old-flow "approved" clinics without a payment are simply not featured, so they are left out.
  const awaitingRows = awaiting
    .map((clinic) => ({ clinic, session: featuredSessions.find((s) => s.clin_id === clinic.id) }))
    .filter(({ clinic, session }) => session || clinic.clin_featuredStatus === 'awaiting_verification');

  return (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Featured listing</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Clinics pay the ₱{FEATURED_LISTING_FEE} fee by card. Check each payment, then verify it to make the listing live.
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
          <div className="mt-5">
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
              Awaiting verification
            </p>
            <div className="mt-2 space-y-2">
              {awaitingRows.length === 0 ? (
                <p className="font-sans text-sm text-slate-600">No payments waiting for verification.</p>
              ) : (
                awaitingRows.map(({ clinic: c, session }) => (
                  <div
                    key={c.id}
                    className="flex flex-col gap-2 rounded-lg border border-paper-300 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-sans text-sm font-semibold text-ink-900">{c.clin_name}</p>
                      <p className="font-sans text-xs text-slate-600">
                        {session
                          ? `₱${session.amount ?? FEATURED_LISTING_FEE} paid by card — check the receipt, then verify`
                          : 'No payment record found — reset it so the clinic can pay again'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {session?.receipt_url && (
                        <a
                          href={session.receipt_url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-sans text-xs font-medium text-ink-900 underline"
                        >
                          View receipt
                        </a>
                      )}
                      {session && (
                        <button
                          onClick={() => handleVerify(c, session)}
                          disabled={updatingId === c.id}
                          className="rounded-lg border border-sage-500/40 bg-sage-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-sage-600 transition hover:bg-sage-500/20 disabled:opacity-50"
                        >
                          Verify
                        </button>
                      )}
                      <button
                        onClick={() => handleReject(c, session)}
                        disabled={updatingId === c.id}
                        className="rounded-lg border border-rust-500/40 bg-rust-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-rust-600 transition hover:bg-rust-500/20 disabled:opacity-50"
                      >
                        {session ? 'Reject' : 'Reset'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6">
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
              Currently featured
            </p>
            <div className="mt-2 space-y-2">
              {active.length === 0 ? (
                <p className="font-sans text-sm text-slate-600">No featured clinics yet.</p>
              ) : (
                active.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col gap-2 rounded-lg border border-paper-300 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="font-sans text-sm font-semibold text-ink-900">{c.clin_name}</p>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-sans text-xs font-semibold text-sage-600">Fee paid</span>
                      <button
                        onClick={() => handleCancelListing(c)}
                        disabled={updatingId === c.id}
                        className="rounded-lg border border-rust-500/40 bg-rust-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-rust-600 transition hover:bg-rust-500/20 disabled:opacity-50"
                      >
                        Cancel listing
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
