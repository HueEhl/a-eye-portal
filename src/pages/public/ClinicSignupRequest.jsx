// src/pages/public/ClinicSignupRequest.jsx
//
// Public route (no login) at /clinic-signup. A clinic fills this out to
// request joining the network. This creates a clinics doc with
// clin_status: "pending" and NO login account attached yet — Admin
// reviews it in the Admin portal, and after approving, Admin manually
// creates the actual Firebase Auth login (in the Firebase Console) and
// links it by adding this clinics doc's ID as clin_id on the new
// users/{uid} doc. See EnrollmentRequests.jsx for that side.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, addDoc, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';

export default function ClinicSignupRequest() {
  const [form, setForm] = useState({
    clin_name: '',
    clin_address: '',
    clin_contactNum: '',
    clin_contactEmail: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!form.clin_name || !form.clin_address || !form.clin_contactNum || !form.clin_contactEmail) {
      setError('Please fill in every field.');
      return;
    }

        setSubmitting(true);
    try {
      const dupeQuery = query(
        collection(db, 'clinics'),
        where('clin_contactEmail', '==', form.clin_contactEmail.trim()),
        where('clin_status', 'in', ['pending', 'approved'])
      );
      const dupeSnap = await getDocs(dupeQuery);

      if (!dupeSnap.empty) {
        setError('A request with this email has already been submitted.');
        setSubmitting(false);
        return;
      }

      await addDoc(collection(db, 'clinics'), {
        ...form,
        clin_availDates: [],
        clin_status: 'pending',
        clin_appliedDate: serverTimestamp(),
      });
      setSubmitted(true);
    } catch (err) {
      console.error(err);
      setError('Something went wrong submitting your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper-100 px-6">
        <div className="max-w-sm text-center">
          <h1 className="font-display text-2xl text-ink-900">Request received</h1>
          <p className="mt-3 font-sans text-sm text-slate-600">
            Thanks! An A-Eye administrator will review your clinic details.
            If approved, you'll be contacted with login credentials for
            the clinic portal.
          </p>
          <Link
            to="/login"
            className="mt-6 inline-block font-sans text-sm font-semibold text-ink-900 underline"
          >
            Back to login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper-100 px-6 py-12">
      <div className="w-full max-w-sm">
        <h1 className="font-display text-2xl text-ink-900">Apply to join A-Eye</h1>
        <p className="mt-2 font-sans text-sm text-slate-600">
          Submit your clinic's details for review. There's no account to
          create right now — an administrator will follow up.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
          <div>
            <label htmlFor="clin_name" className="block font-sans text-sm font-medium text-ink-900">
              Clinic name
            </label>
            <input
              id="clin_name"
              name="clin_name"
              type="text"
              value={form.clin_name}
              onChange={handleChange}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
            />
          </div>

          <div>
            <label htmlFor="clin_address" className="block font-sans text-sm font-medium text-ink-900">
              Address
            </label>
            <input
              id="clin_address"
              name="clin_address"
              type="text"
              value={form.clin_address}
              onChange={handleChange}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
            />
          </div>

          <div>
            <label htmlFor="clin_contactNum" className="block font-sans text-sm font-medium text-ink-900">
              Contact number
            </label>
            <input
              id="clin_contactNum"
              name="clin_contactNum"
              type="tel"
              value={form.clin_contactNum}
              onChange={handleChange}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
            />
          </div>

          <div>
            <label htmlFor="clin_contactEmail" className="block font-sans text-sm font-medium text-ink-900">
              Contact email
            </label>
            <input
              id="clin_contactEmail"
              name="clin_contactEmail"
              type="email"
              value={form.clin_contactEmail}
              onChange={handleChange}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
              placeholder="Where we'll send your login details if approved"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-rust-500/30 bg-rust-500/10 px-4 py-3 font-sans text-sm text-rust-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-ink-900 px-4 py-2.5 font-sans text-sm font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Submitting…' : 'Submit request'}
          </button>
        </form>

        <Link to="/login" className="mt-6 block font-sans text-xs text-slate-400 underline">
          Already have an account? Sign in
        </Link>
      </div>
    </div>
  );
}
