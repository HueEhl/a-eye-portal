// src/pages/clinic/FeaturedListing.jsx
//
// Lets a clinic request featured-listing status, and shows where the
// request stands. All Admin approves/fee-tracking logic lives in
// FeaturedListingRequests.jsx (Admin side) — this component only ever
// reads clin_featuredStatus / clin_featuredFeeOwed / clin_featuredFeeStatus
// and, once, writes clin_featuredStatus: "requested".
//
// ASSUMPTION — flagged for you to confirm against the manuscript: this
// whole featured-listing flow (request → Admin approves → flat fee
// owed → Admin marks paid) is my best guess at the intended design,
// since it wasn't specified beyond "clinics pay an optional featured-
// listing fee." Tell me if the real flow differs and I'll rebuild this.

import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useClinicId } from '../../hooks/useClinicId';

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
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();

  const [clinicData, setClinicData] = useState(null);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!clinId) return;

    const unsubscribe = onSnapshot(doc(db, 'clinics', clinId), (snap) => {
      setClinicData(snap.data());
    });

    return unsubscribe;
  }, [clinId]);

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
      </div>

      {status === 'approved' && feeStatus === 'owed' && (
        <p className="mt-3 font-sans text-sm text-amber-600">
          ₱{feeOwed} listing fee due — please settle this with your administrator. You'll show as featured once it's marked paid.
        </p>
      )}

      {error && (
        <p role="alert" className="mt-3 font-sans text-sm text-rust-600">
          {error}
        </p>
      )}
    </section>
  );
}
