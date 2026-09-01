// src/pages/admin/FeaturedListingRequests.jsx
//
// Admin reviews clin_featuredStatus == "requested" clinics, approves
// (sets a flat fee owed) or denies them, and marks the fee Paid once
// settled — same Owed/Paid pattern as commission billing, but tracked
// directly on the clinics doc rather than a separate collection, since
// it's a one-time flat fee rather than a recurring accumulating total.
//
// FEATURED_LISTING_FEE — confirmed with Ayn: ₱300, roughly equivalent
// to the commission from 6 completed appointments.

import { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';

const FEATURED_LISTING_FEE = 300;

export default function FeaturedListingRequests() {
  const [requested, setRequested] = useState([]);
  const [active, setActive] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    const unsubRequested = onSnapshot(
      query(collection(db, 'clinics'), where('clin_featuredStatus', '==', 'requested')),
      (snap) => setRequested(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => {
        console.error(err);
        setError('Could not load featured listing requests.');
      }
    );

    const unsubActive = onSnapshot(
      query(collection(db, 'clinics'), where('clin_featuredStatus', '==', 'active')),
      (snap) => {
        setActive(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('Could not load featured clinics.');
        setLoading(false);
      }
    );

    return () => {
      unsubRequested();
      unsubActive();
    };
  }, []);

  async function handleApprove(clinicId) {
    setUpdatingId(clinicId);
    try {
      await updateDoc(doc(db, 'clinics', clinicId), {
        clin_featuredStatus: 'active',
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
                    {c.clin_featuredFeeStatus === 'owed' ? (
                      <div className="flex items-center gap-3">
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
                      </div>
                    ) : (
                      <span className="font-sans text-xs font-semibold text-sage-600">Fee paid</span>
                    )}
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
