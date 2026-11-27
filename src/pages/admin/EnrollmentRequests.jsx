import { useEffect, useState } from 'react';
import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, setDoc, getDocs, deleteDoc, serverTimestamp, deleteField } from 'firebase/firestore';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { db } from '../../firebase';
import { secondaryAuth } from '../../firebaseSecondary';
import { formatTimestamp } from '../../utils/formatDate';
import { geocodeAddress, wait } from '../../utils/geocode';
import { btn, input, card, tabList, tab } from '../../components/ui';

const TABS = ['pending', 'approved', 'deactivated', 'rejected', 'deleted'];

function isSoftDeleted(clinic) {
  return clinic.clin_isDeleted === true;
}

function shortList(items, max = 3) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return 'Not provided';
  const extra = list.length - max;
  return list.slice(0, max).join(', ') + (extra > 0 ? ` +${extra} more` : '');
}

function inTab(clinic, tab) {
  if (tab === 'deleted') return isSoftDeleted(clinic);
  return !isSoftDeleted(clinic) && clinic.clin_status === tab;
}

// After setting their password, clinics get a "Continue" link back to the portal's login page.
const LOGIN_CONTINUE_URL = 'https://aeye-portal.web.app/login';
const PASSWORD_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+';

// Throwaway password for a new login. Never shown or stored: the clinic sets its own from the emailed link.
function generatePassword(length = 24) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => PASSWORD_CHARS[b % PASSWORD_CHARS.length]).join('');
}

// Why a login email failed to send, as a short sentence.
function loginEmailFailureReason(err) {
  if (err?.code === 'auth/unauthorized-continue-uri') {
    return 'aeye-portal.web.app is not listed under Firebase Authentication > Settings > Authorized domains.';
  }
  if (err?.code === 'auth/too-many-requests') {
    return 'Too many emails were sent to this address recently. Wait a while before resending.';
  }
  return 'Check your connection and try again.';
}

const REQUIRED_DOCS = ['permit', 'prc'];
const DOC_ORDER = ['permit', 'prc', 'doh'];
const DOC_LABELS = {
  permit: "Business Permit",
  prc: 'PRC License',
  doh: 'DOH License to Operate',
};

function hasRequiredDocs(clinic) {
  const keys = Array.isArray(clinic.clin_documents) ? clinic.clin_documents : [];
  return REQUIRED_DOCS.every((k) => keys.includes(k));
}

function ApplicationDocuments({ clinic }) {
  const [open, setOpen] = useState(false);
  const [images, setImages] = useState(null);
  const [loadingImages, setLoadingImages] = useState(false);
  const [docError, setDocError] = useState('');
  const [enlarged, setEnlarged] = useState(null);

  // Esc closes the enlarged document
  useEffect(() => {
    if (!enlarged) return;
    const onKey = (e) => e.key === 'Escape' && setEnlarged(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enlarged]);

  const keys = Array.isArray(clinic.clin_documents) ? clinic.clin_documents : [];
  const missingRequired = clinic.clin_status === 'pending' && !hasRequiredDocs(clinic);

  async function handleToggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (images) return;

    setLoadingImages(true);
    setDocError('');
    try {
      const snap = await getDocs(collection(db, 'clinics', clinic.id, 'documents'));
      const loaded = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      loaded.sort((a, b) => DOC_ORDER.indexOf(a.id) - DOC_ORDER.indexOf(b.id));
      setImages(loaded);
    } catch (err) {
      console.error(err);
      setDocError('Could not load the documents.');
    } finally {
      setLoadingImages(false);
    }
  }

  return (
    <div className="mt-3">
      {keys.length === 0 ? (
        <p className="font-sans text-xs text-slate-400">No documents on file for this clinic.</p>
      ) : (
        <button type="button" onClick={handleToggle} aria-expanded={open} className={btn.secondary}>
          {open ? '▾ Hide documents' : `▸ View documents (${keys.length})`}
        </button>
      )}

      {missingRequired && (
        <p className="mt-2 font-sans text-xs text-rust-600">
          The Business Permit and PRC license are both required before this application can be approved.
        </p>
      )}

      {open && (
        <div className="mt-3">
          {loadingImages && <p className="font-sans text-xs text-slate-600">Loading documents…</p>}
          {docError && <p className="font-sans text-xs text-rust-600">{docError}</p>}
          {images && (
            <div className="flex flex-wrap gap-3">
              {images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setEnlarged(img)}
                  className="text-left"
                >
                  <img
                    src={img.doc_data}
                    alt={DOC_LABELS[img.id] ?? img.id}
                    className="h-28 w-auto rounded-lg border border-paper-300 object-cover transition hover:shadow-md"
                  />
                  <span className="mt-1 block font-sans text-xs text-slate-600">
                    {DOC_LABELS[img.id] ?? img.id}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {enlarged && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={DOC_LABELS[enlarged.id] ?? enlarged.id}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/70 p-4"
          onClick={() => setEnlarged(null)}
        >
          <p className="mb-2 font-sans text-sm font-semibold text-white">
            {clinic.clin_name} — {DOC_LABELS[enlarged.id] ?? enlarged.id}
          </p>
          <img
            src={enlarged.doc_data}
            alt={DOC_LABELS[enlarged.id] ?? enlarged.id}
            className="max-h-[80vh] max-w-full rounded-lg bg-white"
          />
          <button type="button" onClick={() => setEnlarged(null)} autoFocus className={`${btn.secondary} mt-3`}>
            Close (Esc)
          </button>
        </div>
      )}
    </div>
  );
}

export default function EnrollmentRequests() {
  const [clinics, setClinics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('pending');
  const [updatingId, setUpdatingId] = useState(null);
  const [accountBusyId, setAccountBusyId] = useState(null);
  const [accountMessages, setAccountMessages] = useState({}); // clinicId -> { type: 'ok' | 'error', text }
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editDrafts, setEditDrafts] = useState({});
  const [savingEditId, setSavingEditId] = useState(null);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillStatus, setBackfillStatus] = useState('');
  const [search, setSearch] = useState('');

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

  async function handleSoftDelete(clinic) {
    const ok = window.confirm(
      `Move "${clinic.clin_name}" to Deleted? It stays deactivated and can be restored from the Deleted tab.`
    );
    if (!ok) return;

    setUpdatingId(clinic.id);
    setError('');
    try {
      await updateDoc(doc(db, 'clinics', clinic.id), {
        clin_isDeleted: true,
        clin_deletedAt: serverTimestamp(),
        clin_status: 'deactivated',
      });
    } catch (err) {
      console.error(err);
      setError('Could not delete that clinic. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleRestore(clinic) {
    setUpdatingId(clinic.id);
    setError('');
    try {
      await updateDoc(doc(db, 'clinics', clinic.id), {
        clin_isDeleted: deleteField(),
        clin_deletedAt: deleteField(),
        clin_status: 'deactivated',
      });
    } catch (err) {
      console.error(err);
      setError('Could not restore that clinic. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDeleteClinic(clinic) {
    const ok = window.confirm(
      `Permanently delete "${clinic.clin_name}"? This removes the clinic, its documents and its login record. This cannot be undone.`
    );
    if (!ok) return;

    setUpdatingId(clinic.id);
    setError('');
    try {
      const docsSnap = await getDocs(collection(db, 'clinics', clinic.id, 'documents'));
      await Promise.all(docsSnap.docs.map((d) => deleteDoc(d.ref)));

      const usersSnap = await getDocs(query(collection(db, 'users'), where('clin_id', '==', clinic.id)));
      await Promise.all(usersSnap.docs.map((d) => deleteDoc(d.ref)));

      await deleteDoc(doc(db, 'clinics', clinic.id));
    } catch (err) {
      console.error(err);
      setError('Could not delete that clinic. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  function setAccountMessage(clinicId, type, text) {
    setAccountMessages((prev) => ({ ...prev, [clinicId]: text ? { type, text } : null }));
  }

  // Creates the clinic's login on the secondary app (so the admin stays signed in), links it to the
  // clinic, then emails a set-your-password link. With approve: true the clinic is approved only once
  // its login exists, so a failure leaves it pending for another try.
  async function handleCreateLogin(clinic, { approve }) {
    const email = (clinic.clin_contactEmail || '').trim();
    setNotice('');
    setAccountMessage(clinic.id, null, '');
    if (!email) {
      setAccountMessage(clinic.id, 'error', 'This clinic has no contact email. Edit the clinic to add one first.');
      return;
    }

    setAccountBusyId(clinic.id);
    let loginCreated = false;
    try {
      const credential = await createUserWithEmailAndPassword(secondaryAuth, email, generatePassword());
      loginCreated = true;

      await setDoc(doc(db, 'users', credential.user.uid), {
        role: 'clinic',
        clin_id: clinic.id,
        mustChangePassword: false,
      });

      await updateDoc(doc(db, 'clinics', clinic.id), {
        ...(approve ? { clin_status: 'approved' } : {}),
        clin_accountCreated: true,
        clin_loginEmail: email,
      });
    } catch (err) {
      console.error(err);
      let message = 'Could not create the login. Try again.';
      if (err.code === 'auth/email-already-in-use') {
        message = `${email} already has an A-Eye login, probably left over from a deleted clinic. Remove it in Firebase Console > Authentication > Users, then try again.`;
      } else if (err.code === 'auth/invalid-email') {
        message = `${email} is not a valid email address. Edit the clinic to fix the contact email.`;
      } else if (loginCreated) {
        message = `A login for ${email} was created but could not be linked to this clinic. Remove it in Firebase Console > Authentication > Users, then try again.`;
      }
      setAccountMessage(clinic.id, 'error', message);
      await signOut(secondaryAuth).catch(() => {});
      setAccountBusyId(null);
      return;
    }

    try {
      await sendPasswordResetEmail(secondaryAuth, email, { url: LOGIN_CONTINUE_URL });
      if (approve) {
        setNotice(`${clinic.clin_name} approved. A login email was sent to ${email}.`);
      } else {
        setAccountMessage(clinic.id, 'ok', `Login created. A login email was sent to ${email}.`);
      }
    } catch (err) {
      console.error(err);
      const text = `Login created${approve ? ' and clinic approved' : ''}, but the login email could not be sent. ${loginEmailFailureReason(err)} Then use "Resend login email" on the Approved tab.`;
      if (approve) setNotice(text);
      setAccountMessage(clinic.id, 'error', text);
    } finally {
      await signOut(secondaryAuth).catch(() => {});
      setAccountBusyId(null);
    }
  }

  async function handleResendLoginEmail(clinic) {
    const email = clinic.clin_loginEmail;
    setAccountMessage(clinic.id, null, '');
    if (!email) {
      setAccountMessage(clinic.id, 'error', 'No login email is recorded for this clinic.');
      return;
    }
    setAccountBusyId(clinic.id);
    try {
      await sendPasswordResetEmail(secondaryAuth, email, { url: LOGIN_CONTINUE_URL });
      setAccountMessage(clinic.id, 'ok', `Login email sent to ${email}.`);
    } catch (err) {
      console.error(err);
      setAccountMessage(clinic.id, 'error', `The login email could not be sent. ${loginEmailFailureReason(err)}`);
    } finally {
      setAccountBusyId(null);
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

  async function handleBackfillCoordinates() {
    setBackfilling(true);
    const missing = clinics.filter(
      (c) =>
        !isSoftDeleted(c) &&
        (c.clin_status === 'approved' || c.clin_status === 'deactivated') &&
        c.clin_address &&
        (c.clin_latitude == null || c.clin_longitude == null)
    );

    let done = 0;
    let found = 0;
    for (const clinic of missing) {
      const coords = await geocodeAddress(clinic.clin_address);
      if (coords) {
        await updateDoc(doc(db, 'clinics', clinic.id), coords);
        found += 1;
      }
      done += 1;
      setBackfillStatus(`Checking ${done} of ${missing.length}…`);
      await wait(1100);
    }

    const notFound = missing.length - found;
    setBackfillStatus(
      missing.length === 0
        ? 'All clinics already have a map location.'
        : `Done. Added ${found} map location(s).${
            notFound > 0 ? ` ${notFound} address(es) could not be found. Fix them with Edit.` : ''
          }`
    );
    setBackfilling(false);
  }

  // Display only: narrows what's already loaded, no extra reads
  const searchTerm = search.trim().toLowerCase();
  const visible = clinics
    .filter((c) => inTab(c, activeTab))
    .filter(
      (c) =>
        !searchTerm ||
        [c.clin_name, c.clin_address, c.clin_contactEmail, c.clin_loginEmail].some((v) =>
          String(v || '').toLowerCase().includes(searchTerm)
        )
    );
  const isManageable = activeTab === 'approved' || activeTab === 'deactivated';

  return (
    <section className={card}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="font-display text-lg text-ink-900">Clinic enrollment</h3>
          <p className="mt-1 font-sans text-sm text-slate-600">
            Review clinics applying to join. Approving creates the clinic's
            login and emails them a link to set their password.
          </p>
        </div>
        <div className="shrink-0 sm:text-right">
          <button
            onClick={handleBackfillCoordinates}
            disabled={backfilling}
            title="Puts approved clinics without a map pin on the patient app's map, using their address."
            className={btn.secondary}
          >
            {backfilling ? 'Adding map locations…' : 'Add missing map locations'}
          </button>
          <p className="mt-1 max-w-[16rem] font-sans text-xs text-slate-400 sm:ml-auto">
            {backfillStatus || 'For approved clinics without a map pin.'}
          </p>
        </div>
      </div>

      <div className={tabList} role="tablist">
        {TABS.map((t) => {
          const count = clinics.filter((c) => inTab(c, t)).length;
          return (
            <button
              key={t}
              role="tab"
              aria-selected={activeTab === t}
              onClick={() => setActiveTab(t)}
              className={`${tab(activeTab === t)} capitalize`}
            >
              {t} <span className="text-xs">({count})</span>
            </button>
          );
        })}
      </div>

      <div className="relative mt-4">
        <label htmlFor="clinicSearch" className="sr-only">Search clinics</label>
        <input
          id="clinicSearch"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search clinic name, address, or email…"
          className={`${input} pr-9`}
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1.5 font-sans text-sm text-slate-400 hover:text-ink-900"
          >
            ×
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-4 font-sans text-sm text-rust-600">
          {error}
        </p>
      )}

      {notice && (
        <p role="status" className="mt-4 rounded-lg border border-sage-500/30 bg-sage-500/10 px-4 py-3 font-sans text-sm text-sage-600">
          {notice}
        </p>
      )}

      <div className="mt-4 space-y-3">
        {loading ? (
          <p className="font-sans text-sm text-slate-600">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="font-sans text-sm text-slate-600">
            {searchTerm ? `No ${activeTab} clinics match "${search.trim()}".` : `No ${activeTab} requests.`}
          </p>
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
                        className={input}
                      />
                      <input
                        type="text"
                        value={draft.clin_address}
                        onChange={(e) => handleEditFieldChange(clinic.id, 'clin_address', e.target.value)}
                        placeholder="Address"
                        className={input}
                      />
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="tel"
                          value={draft.clin_contactNum}
                          onChange={(e) => handleEditFieldChange(clinic.id, 'clin_contactNum', e.target.value)}
                          placeholder="Contact number"
                          className={input}
                        />
                        <input
                          type="email"
                          value={draft.clin_contactEmail}
                          onChange={(e) => handleEditFieldChange(clinic.id, 'clin_contactEmail', e.target.value)}
                          placeholder="Contact email"
                          className={input}
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleSaveEdit(clinic.id)}
                          disabled={savingEditId === clinic.id}
                          className={btn.primary}
                        >
                          {savingEditId === clinic.id ? 'Saving…' : 'Save'}
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className={btn.secondary}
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
                      <p className="mt-1 font-sans text-xs text-slate-600">
                        Years in operation:{' '}
                        {typeof clinic.clin_yearsOperating === 'number'
                          ? clinic.clin_yearsOperating
                          : 'Not provided'}
                      </p>
                      {/* Pending requests show the full lists so the admin can check them before approving */}
                      <p className="font-sans text-xs text-slate-600">
                        Doctors: {shortList(clinic.clin_doctors, activeTab === 'pending' ? Infinity : 3)}
                      </p>
                      <p className="font-sans text-xs text-slate-600">
                        Services: {shortList(clinic.clin_services, activeTab === 'pending' ? Infinity : 3)}
                      </p>
                      {activeTab === 'pending' && clinic.clin_about && (
                        <p className="mt-1 max-w-prose whitespace-pre-line font-sans text-xs text-slate-600">
                          About: {clinic.clin_about}
                        </p>
                      )}
                      {clinic.clin_status === 'approved' && (
                        <p className="font-sans text-xs text-slate-600">
                          {clinic.clin_firstPaymentAt
                            ? `First payment: ${formatTimestamp(clinic.clin_firstPaymentAt)}`
                            : 'No payment made yet'}
                        </p>
                      )}
                      <p className="mt-1 font-sans text-xs text-slate-400">
                        Applied {formatTimestamp(clinic.clin_appliedDate)}
                        {activeTab === 'deleted' && clinic.clin_deletedAt
                          ? ` · Deleted ${formatTimestamp(clinic.clin_deletedAt)}`
                          : ''}
                      </p>
                    </div>
                  )}

                  {activeTab === 'pending' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleCreateLogin(clinic, { approve: true })}
                        disabled={updatingId === clinic.id || accountBusyId === clinic.id || !hasRequiredDocs(clinic)}
                        title={hasRequiredDocs(clinic) ? 'Approves the clinic and emails them a link to set their password' : 'Business Permit and PRC license required'}
                        className={btn.approve}
                      >
                        {accountBusyId === clinic.id ? 'Approving…' : 'Approve'}
                      </button>
                      <button
                        onClick={() => handleDecision(clinic.id, 'rejected')}
                        disabled={updatingId === clinic.id || accountBusyId === clinic.id}
                        className={btn.danger}
                      >
                        Reject
                      </button>
                    </div>
                  )}

                  {isManageable && !isEditing && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => startEdit(clinic)}
                        className={btn.secondary}
                      >
                        Edit
                      </button>
                      {activeTab === 'approved' ? (
                        <button
                          onClick={() => handleDecision(clinic.id, 'deactivated')}
                          disabled={updatingId === clinic.id}
                          className={btn.danger}
                        >
                          Deactivate
                        </button>
                      ) : (
                        <button
                          onClick={() => handleDecision(clinic.id, 'approved')}
                          disabled={updatingId === clinic.id}
                          className={btn.approve}
                        >
                          Reactivate
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <ApplicationDocuments clinic={clinic} />

                {isManageable && (
                  <div className="mt-3 rounded-lg bg-paper-200 px-3 py-3">
                    {clinic.clin_accountCreated ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-sans text-xs text-slate-600">
                          Login email: <strong className="text-ink-900">{clinic.clin_loginEmail}</strong>
                          {' · '}
                          {clinic.clin_firstSignInAt
                            ? `First signed in ${formatTimestamp(clinic.clin_firstSignInAt)}`
                            : "Hasn't signed in yet"}
                        </p>
                        {activeTab === 'approved' && !clinic.clin_firstSignInAt && (
                          <button
                            onClick={() => handleResendLoginEmail(clinic)}
                            disabled={accountBusyId === clinic.id}
                            className={btn.secondary}
                          >
                            {accountBusyId === clinic.id ? 'Sending…' : 'Resend login email'}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-sans text-xs text-slate-600">
                          No login yet. This sends a link to <strong className="text-ink-900">{clinic.clin_contactEmail || 'the contact email'}</strong> so the clinic can set its own password.
                        </p>
                        {activeTab === 'approved' && (
                          <button
                            onClick={() => handleCreateLogin(clinic, { approve: false })}
                            disabled={accountBusyId === clinic.id}
                            className={btn.primary}
                          >
                            {accountBusyId === clinic.id ? 'Creating…' : 'Create login & send email'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {accountMessages[clinic.id] && (
                  <p
                    role={accountMessages[clinic.id].type === 'error' ? 'alert' : 'status'}
                    className={`mt-2 font-sans text-xs ${
                      accountMessages[clinic.id].type === 'error' ? 'text-rust-600' : 'text-sage-600'
                    }`}
                  >
                    {accountMessages[clinic.id].text}
                  </p>
                )}

                {(activeTab === 'deactivated' || activeTab === 'rejected') && (
                  <div className="mt-4 flex items-center justify-between border-t border-paper-300/60 pt-3">
                    <span className="font-sans text-xs text-slate-400">Move to Deleted (can be restored)</span>
                    <button
                      onClick={() => handleSoftDelete(clinic)}
                      disabled={updatingId === clinic.id}
                      className={btn.dangerQuiet}
                    >
                      Delete
                    </button>
                  </div>
                )}

                {activeTab === 'deleted' && (
                  <div className="mt-4 flex items-center justify-between border-t border-paper-300/60 pt-3">
                    <span className="font-sans text-xs text-slate-400">Restore returns it to Deactivated</span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleRestore(clinic)}
                        disabled={updatingId === clinic.id}
                        className={btn.approve}
                      >
                        Restore
                      </button>
                      <button
                        onClick={() => handleDeleteClinic(clinic)}
                        disabled={updatingId === clinic.id}
                        className={btn.dangerQuiet}
                      >
                        Delete permanently
                      </button>
                    </div>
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