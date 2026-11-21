import { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';

const FEATURED_LISTING_FEE = 300;

export default function FeaturedListingRequests() {
  const [requested, setRequested] = useState([]);
  const [active, setActive] = useState([]);
  const [approved, setApproved] = useState([]);
  const [featuredSessions, setFeaturedSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    const unsubRequested = onSnapshot(
      query(collection(db, 'clinics'), where('clin_featuredStatus', '==', 'requested')),
      (snap) =>
        setRequested(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.clin_isDeleted !== true)
        ),
      (err) => {
        console.error(err);
        setError('Could not load featured listing requests.');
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

    const unsubApproved = onSnapshot(
      query(collection(db, 'clinics'), where('clin_featuredStatus', '==', 'approved')),
      (snap) =>
        setApproved(
          snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.clin_isDeleted !== true)
        ),
      (err) => {
        console.error(err);
        setError('Could not load approved requests.');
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
      unsubRequested();
      unsubActive();
      unsubApproved();
      unsubSessions();
    };
  }, []);

  async function handleApprove(clinicId) {
    setUpdatingId(clinicId);
    try {
      // Approved, not yet live: the listing becomes active only after the fee is verified.
      await updateDoc(doc(db, 'clinics', clinicId), {
        clin_featuredStatus: 'approved',
        clin_featuredFeeOwed: FEATURED_LISTING_FEE,
        clin_featuredFeeStatus: 'owed',
      });
    } catch (err) {
      console.error(err);
      setError('Could not approve that request.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCancelListing(clinic) {
    const ok = window.confirm(
      `Cancel the featured listing for "${clinic.clin_name}"? It will stop appearing at the top of patient search results. To be featured again, the clinic must send a new request.`
    );
    if (!ok) return;

    setUpdatingId(clinic.id);
    setError('');
    try {
      await updateDoc(doc(db, 'clinics', clinic.id), {
        clin_featuredStatus: 'none',
      });
    } catch (err) {
      console.error(err);
      setError('Could not cancel that featured listing.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleVerifyFeatured(clinic, session) {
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
        clin_featuredFeeOwed: 0,
        clin_featuredFeeStatus: 'paid',
      });
      await batch.commit();
    } catch (err) {
      console.error(err);
      setError('Could not verify that payment. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDeny(clinicId) {
    setUpdatingId(clinicId);
    try {
      await updateDoc(doc(db, 'clinics', clinicId), {
        clin_featuredStatus: 'none',
      });
    } catch (err) {
      console.error(err);
      setError('Could not deny that request.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleMarkFeeePaid(clinicId) {
    setUpdatingId(clinicId);
    try {
      await updateDoc(doc(db, 'clinics', clinicId), {
        clin_featuredFeeOwed: 0,
        clin_featuredFeeStatus: 'paid',
      });
    } catch (err) {
      console.error(err);
      setError('Could not update that fee.');
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Featured listing</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Approve requests and track the ₱{FEATURED_LISTING_FEE} listing fee.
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
              Pending requests
            </p>
            <div className="mt-2 space-y-2">
              {requested.length === 0 ? (
                <p className="font-sans text-sm text-slate-600">No pending requests.</p>
              ) : (
                requested.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col gap-2 rounded-lg border border-paper-300 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="font-sans text-sm font-semibold text-ink-900">{c.clin_name}</p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleApprove(c.id)}
                        disabled={updatingId === c.id}
                        className="rounded-lg border border-sage-500/40 bg-sage-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-sage-600 transition hover:bg-sage-500/20 disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleDeny(c.id)}
                        disabled={updatingId === c.id}
                        className="rounded-lg border border-rust-500/40 bg-rust-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-rust-600 transition hover:bg-rust-500/20 disabled:opacity-50"
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6">
            <p className="font-sans text-xs font-semibold uppercase tracking-wide text-slate-600">
              Approved — awaiting payment
            </p>
            <div className="mt-2 space-y-2">
              {approved.length === 0 ? (
                <p className="font-sans text-sm text-slate-600">No approved requests waiting for payment.</p>
              ) : (
                approved.map((c) => {
                  const session = featuredSessions.find((s) => s.clin_id === c.id);
                  return (
                    <div
                      key={c.id}
                      className="flex flex-col gap-2 rounded-lg border border-paper-300 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-sans text-sm font-semibold text-ink-900">{c.clin_name}</p>
                        <p className="font-sans text-xs text-slate-600">
                          {session
                            ? `₱${session.amount ?? FEATURED_LISTING_FEE} paid by card — check the receipt, then verify`
                            : `₱${c.clin_featuredFeeOwed ?? FEATURED_LISTING_FEE} owed — waiting for the clinic to pay`}
                        </p>
                      </div>
                      {session && (
                        <div className="flex items-center gap-3">
                          {session.receipt_url && (
                            <a
                              href={session.receipt_url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-sans text-xs font-medium text-ink-900 underline"
                            >
                              View receipt
                            </a>
                          )}
                          <button
                            onClick={() => handleVerifyFeatured(c, session)}
                            disabled={updatingId === c.id}
                            className="rounded-lg border border-sage-500/40 bg-sage-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-sage-600 transition hover:bg-sage-500/20 disabled:opacity-50"
                          >
                            Verify &amp; mark as paid
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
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
                      {c.clin_featuredFeeStatus === 'owed' ? (
                        <>
                          <span className="font-sans text-sm text-amber-600">
                            ₱{c.clin_featuredFeeOwed} owed
                          </span>
                          <button
                            onClick={() => handleMarkFeeePaid(c.id)}
                            disabled={updatingId === c.id}
                            className="rounded-lg border border-sage-500/40 bg-sage-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-sage-600 transition hover:bg-sage-500/20 disabled:opacity-50"
                          >
                            Mark as Paid
                          </button>
                        </>
                      ) : (
                        <span className="font-sans text-xs font-semibold text-sage-600">Fee paid</span>
                      )}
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
