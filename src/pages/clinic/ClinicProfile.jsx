// src/pages/clinic/ClinicProfile.jsx
//
// Lets a clinic view and edit their own business details — the same
// fields collected on the public /clinic-signup form, editable here
// after their account exists. This is separate from login credentials
// (email/password) — see AccountSettings.jsx for that.
//
// clin_id comes from users/{uid}.clin_id (see src/hooks/useClinicId.js),
// same pattern as AvailabilityManager.jsx and AppointmentsList.jsx.

import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useClinicId } from '../../hooks/useClinicId';

export default function ClinicProfile() {
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();

  const [draft, setDraft] = useState({
    clin_name: '',
    clin_address: '',
    clin_contactNum: '',
    clin_contactEmail: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false); // true once the person has typed something, so we don't clobber their edits with live updates

  useEffect(() => {
    if (!clinId) return;

    const unsubscribe = onSnapshot(doc(db, 'clinics', clinId), (snap) => {
      if (!dirty) {
        const data = snap.data();
        setDraft({
          clin_name: data?.clin_name ?? '',
          clin_address: data?.clin_address ?? '',
          clin_contactNum: data?.clin_contactNum ?? '',
          clin_contactEmail: data?.clin_contactEmail ?? '',
        });
      }
      setLoading(false);
    });

    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinId]);

  function handleChange(field, value) {
    setDirty(true);
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateDoc(doc(db, 'clinics', clinId), draft);
      setDirty(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      console.error(err);
      setError('Could not save your changes. Try again.');
    } finally {
      setSaving(false);
    }
  }

  if (loadingClinId || loading) {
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

  return (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Clinic profile</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        This is what patients and the administrator see for your clinic.
      </p>

      <form onSubmit={handleSave} className="mt-5 space-y-4">
        <div>
          <label className="block font-sans text-xs font-medium text-ink-900">Clinic name</label>
          <input
            type="text"
            value={draft.clin_name}
            onChange={(e) => handleChange('clin_name', e.target.value)}
            className="mt-1 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
          />
        </div>

        <div>
          <label className="block font-sans text-xs font-medium text-ink-900">Address</label>
          <input
            type="text"
            value={draft.clin_address}
            onChange={(e) => handleChange('clin_address', e.target.value)}
            className="mt-1 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block font-sans text-xs font-medium text-ink-900">Contact number</label>
            <input
              type="tel"
              value={draft.clin_contactNum}
              onChange={(e) => handleChange('clin_contactNum', e.target.value)}
              className="mt-1 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
            />
          </div>
          <div>
            <label className="block font-sans text-xs font-medium text-ink-900">Contact email</label>
            <input
              type="email"
              value={draft.clin_contactEmail}
              onChange={(e) => handleChange('clin_contactEmail', e.target.value)}
              className="mt-1 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="font-sans text-sm text-rust-600">{error}</p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-ink-900 px-4 py-2 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saved ? 'Saved!' : saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </section>
  );
}