import { useEffect, useState } from 'react';
import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, setDoc } from 'firebase/firestore';
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { db } from '../../firebase';
import { secondaryAuth } from '../../firebaseSecondary';
import { formatTimestamp } from '../../utils/formatDate';
import { geocodeAddress, wait } from '../../utils/geocode';

const TABS = ['pending', 'approved', 'deactivated', 'rejected'];

export default function EnrollmentRequests() {
  const [clinics, setClinics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('pending');
  const [updatingId, setUpdatingId] = useState(null);
  const [accountForms, setAccountForms] = useState({});
  const [creatingId, setCreatingId] = useState(null);
  const [accountErrors, setAccountErrors] = useState({});
  const [editingId, setEditingId] = useState(null); // clinic whose business info is being edited
  const [editDrafts, setEditDrafts] = useState({}); // clinicId -> { clin_name, clin_address, clin_contactNum, clin_contactEmail }
  const [savingEditId, setSavingEditId] = useState(null);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillStatus, setBackfillStatus] = useState('');

  useEffect(() => {
    const clinicsQuery = query(
      collection(db, 'clinics'),
      where('clin_status', 'in', ['pending', 'approved', 'deactivated', 'rejected']),
      orderBy('clin_appliedDate', 'desc')
    );

    const unsubscribe = onSnapshot(
      clinicsQuery,
      (snapshot) => {
        setClinics(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('Could not load enrollment requests.');
        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  async function handleDecision(clinicId, status) {
    setUpdatingId(clinicId);
    try {
      await updateDoc(doc(db, 'clinics', clinicId), { clin_status: status });
    } catch (err) {
      console.error(err);
      setError('Could not update that request. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  function handleAccountFieldChange(clinicId, field, value) {
    setAccountForms((prev) => ({
      ...prev,
      [clinicId]: { ...prev[clinicId], [field]: value },
    }));
  }

  async function handleCreateAccount(clinicId) {
    const { email, password } = accountForms[clinicId] || {};

    if (!email || !password) {
      setAccountErrors((prev) => ({ ...prev, [clinicId]: 'Enter an email and password.' }));
      return;
    }
    if (password.length < 6) {
      setAccountErrors((prev) => ({ ...prev, [clinicId]: 'Password must be at least 6 characters.' }));
      return;
    }

    setCreatingId(clinicId);
    setAccountErrors((prev) => ({ ...prev, [clinicId]: '' }));

    try {
      const credential = await createUserWithEmailAndPassword(secondaryAuth, email.trim(), password);
      const newUid = credential.user.uid;

      await setDoc(doc(db, 'users', newUid), {
        role: 'clinic',
        clin_id: clinicId,
        mustChangePassword: true,
      });

      await updateDoc(doc(db, 'clinics', clinicId), {
        clin_accountCreated: true,
        clin_loginEmail: email.trim(),
      });

      await signOut(secondaryAuth);
    } catch (err) {
      console.error(err);
      const message =
        err.code === 'auth/email-already-in-use'
          ? 'That email is already registered to another account.'
          : 'Could not create the account. Try again.';
      setAccountErrors((prev) => ({ ...prev, [clinicId]: message }));
    } finally {
      setCreatingId(null);
    }
  }

  function startEdit(clinic) {
    setEditingId(clinic.id);
    setEditDrafts((prev) => ({
      ...prev,
      [clinic.id]: {
        clin_name: clinic.clin_name ?? '',
        clin_address: clinic.clin_address ?? '',
        clin_contactNum: clinic.clin_contactNum ?? '',
        clin_contactEmail: clinic.clin_contactEmail ?? '',
      },
    }));
  }

  function handleEditFieldChange(clinicId, field, value) {
    setEditDrafts((prev) => ({
      ...prev,
      [clinicId]: { ...prev[clinicId], [field]: value },
    }));
  }

  async function handleSaveEdit(clinicId) {
    setSavingEditId(clinicId);
    setError('');
    try {
      const original = clinics.find((c) => c.id === clinicId);
      const addressChanged = editDrafts[clinicId].clin_address !== original?.clin_address;
      const coords = addressChanged ? await geocodeAddress(editDrafts[clinicId].clin_address) : null;

      await updateDoc(doc(db, 'clinics', clinicId), { ...editDrafts[clinicId], ...(coords || {}) });
      setEditingId(null);
    } catch (err) {
      console.error(err);
      setError('Could not save changes. Try again.');
    } finally {
      setSavingEditId(null);
    }
  }

  // One-time backfill for clinics that existed before coordinates were
  // tracked. Deliberately single-threaded with a 1.1s pause between
  // each request — Nominatim's usage policy allows a smaller one-time
  // bulk task like this, but only run one at a time with caching (each
  // result is written to Firestore immediately, so a re-run skips
  // anything already done).
  async function handleBackfillCoordinates() {
    setBackfilling(true);
    const missing = clinics.filter(
      (c) =>
        (c.clin_status === 'approved' || c.clin_status === 'deactivated') &&
        c.clin_address &&
        (c.clin_latitude == null || c.clin_longitude == null)
    );

    let done = 0;
    for (const clinic of missing) {
      const coords = await geocodeAddress(clinic.clin_address);
      if (coords) {
        await updateDoc(doc(db, 'clinics', clinic.id), coords);
      }
      done += 1;
      setBackfillStatus(`Geocoded ${done} of ${missing.length}…`);
      await wait(1100);
    }

    setBackfillStatus(missing.length === 0 ? 'Nothing to backfill.' : `Done — ${done} clinic(s) processed.`);
    setBackfilling(false);
  }

  const visible = clinics.filter((c) => c.clin_status === activeTab);
  const isManageable = activeTab === 'approved' || activeTab === 'deactivated';

  return (
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Clinic enrollment</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Review clinics applying to join. Approving here does not create
        their login — see the note below.
      </p>

      <div className="mt-3 flex items-center gap-3">
        <button
          onClick={handleBackfillCoordinates}
          disabled={backfilling}
          className="rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-medium text-ink-900 hover:bg-paper-100 disabled:opacity-50"
        >
          {backfilling ? 'Backfilling…' : 'Backfill missing coordinates'}
        </button>
        {backfillStatus && <span className="font-sans text-xs text-slate-600">{backfillStatus}</span>}
      </div>

      <div className="mt-5 flex gap-1 border-b border-paper-300">
        {TABS.map((tab) => {
          const count = clinics.filter((c) => c.clin_status === tab).length;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-2 font-sans text-sm font-medium capitalize transition ${
                activeTab === tab
                  ? 'border-b-2 border-ink-900 text-ink-900'
                  : 'text-slate-400 hover:text-ink-900'
              }`}
            >
              {tab} <span className="text-xs">({count})</span>
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="mt-4 font-sans text-sm text-rust-600">
          {error}
        </p>
      )}

      <div className="mt-4 space-y-3">
        {loading ? (
          <p className="font-sans text-sm text-slate-600">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="font-sans text-sm text-slate-600">No {activeTab} requests.</p>
        ) : (
          visible.map((clinic) => {
            const isEditing = editingId === clinic.id;
            const draft = editDrafts[clinic.id];

            return (
              <div key={clinic.id} className="rounded-lg border border-paper-300 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  {isEditing ? (
                    <div className="flex-1 space-y-2">
                      <input
                        type="text"
                        value={draft.clin_name}
                        onChange={(e) => handleEditFieldChange(clinic.id, 'clin_name', e.target.value)}
                        placeholder="Clinic name"
                        className="w-full rounded-lg border border-paper-300 bg-white px-3 py-1.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                      />
                      <input
                        type="text"
                        value={draft.clin_address}
                        onChange={(e) => handleEditFieldChange(clinic.id, 'clin_address', e.target.value)}
                        placeholder="Address"
                        className="w-full rounded-lg border border-paper-300 bg-white px-3 py-1.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                      />
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="tel"
                          value={draft.clin_contactNum}
                          onChange={(e) => handleEditFieldChange(clinic.id, 'clin_contactNum', e.target.value)}
                          placeholder="Contact number"
                          className="w-full rounded-lg border border-paper-300 bg-white px-3 py-1.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                        />
                        <input
                          type="email"
                          placeholder="Login email"
                          value={
                            accountForms[clinic.id]?.email !== undefined
                              ? accountForms[clinic.id].email
                              : clinic.clin_contactEmail || ''
                          }
                          onChange={(e) => handleAccountFieldChange(clinic.id, 'email', e.target.value)}
                          className="rounded-lg border border-paper-300 bg-white px-3 py-1.5 font-sans text-xs text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleSaveEdit(clinic.id)}
                          disabled={savingEditId === clinic.id}
                          className="rounded-lg bg-ink-900 px-3 py-1.5 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700 disabled:opacity-50"
                        >
                          {savingEditId === clinic.id ? 'Saving…' : 'Save'}
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-medium text-slate-600 hover:bg-paper-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <p className="font-sans text-sm font-semibold text-ink-900">{clinic.clin_name}</p>
                      <p className="font-sans text-xs text-slate-600">{clinic.clin_address}</p>
                      <p className="mt-1 font-sans text-xs text-slate-600">
                        {clinic.clin_contactNum} · {clinic.clin_contactEmail}
                      </p>
                      <p className="mt-1 font-sans text-xs text-slate-400">
                        Applied {formatTimestamp(clinic.clin_appliedDate)}
                      </p>
                    </div>
                  )}

                  {activeTab === 'pending' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleDecision(clinic.id, 'approved')}
                        disabled={updatingId === clinic.id}
                        className="rounded-lg border border-sage-500/40 bg-sage-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-sage-600 transition hover:bg-sage-500/20 disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleDecision(clinic.id, 'rejected')}
                        disabled={updatingId === clinic.id}
                        className="rounded-lg border border-rust-500/40 bg-rust-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-rust-600 transition hover:bg-rust-500/20 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}

                  {isManageable && !isEditing && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => startEdit(clinic)}
                        className="rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-medium text-ink-900 hover:bg-paper-100"
                      >
                        Edit
                      </button>
                      {activeTab === 'approved' ? (
                        <button
                          onClick={() => handleDecision(clinic.id, 'deactivated')}
                          disabled={updatingId === clinic.id}
                          className="rounded-lg border border-rust-500/40 bg-rust-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-rust-600 transition hover:bg-rust-500/20 disabled:opacity-50"
                        >
                          Deactivate
                        </button>
                      ) : (
                        <button
                          onClick={() => handleDecision(clinic.id, 'approved')}
                          disabled={updatingId === clinic.id}
                          className="rounded-lg border border-sage-500/40 bg-sage-500/10 px-3 py-1.5 font-sans text-xs font-semibold text-sage-600 transition hover:bg-sage-500/20 disabled:opacity-50"
                        >
                          Reactivate
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isManageable && (
                  <div className="mt-3 rounded-lg bg-paper-200 px-3 py-3">
                    {clinic.clin_accountCreated ? (
                      <p className="font-sans text-xs text-sage-600">
                        Account created — login email: <strong>{clinic.clin_loginEmail}</strong>. Send these credentials to the clinic.
                      </p>
                    ) : (
                      <>
                        <p className="font-sans text-xs text-slate-600">
                          Create this clinic's login. They'll use this email and password to sign in.
                        </p>
                        <div className="mt-2 flex flex-wrap items-end gap-2">
                          <input
                            type="email"
                            placeholder="Login email"
                            value={accountForms[clinic.id]?.email || ''}
                            onChange={(e) => handleAccountFieldChange(clinic.id, 'email', e.target.value)}
                            className="rounded-lg border border-paper-300 bg-white px-3 py-1.5 font-sans text-xs text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                          />
                          <input
                            type="text"
                            placeholder="Temporary password"
                            value={accountForms[clinic.id]?.password || ''}
                            onChange={(e) => handleAccountFieldChange(clinic.id, 'password', e.target.value)}
                            className="rounded-lg border border-paper-300 bg-white px-3 py-1.5 font-sans text-xs text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                          />
                          <button
                            onClick={() => handleCreateAccount(clinic.id)}
                            disabled={creatingId === clinic.id}
                            className="rounded-lg bg-ink-900 px-3 py-1.5 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {creatingId === clinic.id ? 'Creating…' : 'Create Account'}
                          </button>
                        </div>
                        {accountErrors[clinic.id] && (
                          <p role="alert" className="mt-2 font-sans text-xs text-rust-600">
                            {accountErrors[clinic.id]}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}