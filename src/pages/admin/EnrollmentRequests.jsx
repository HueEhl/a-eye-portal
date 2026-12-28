import { useEffect, useState } from 'react';
import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, setDoc, getDocs, deleteDoc, serverTimestamp, deleteField } from 'firebase/firestore';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { db } from '../../firebase';
import { secondaryAuth } from '../../firebaseSecondary';
import { formatTimestamp } from '../../utils/formatDate';
import { geocodeAddress, wait } from '../../utils/geocode';
import { CLINIC_DOCS, docLabel } from '../../utils/clinicDocs';
import { isStrongPassword } from '../../utils/password';
import {
  badge, banner, btn, btnSmall, card, dialog, empty, hero, input, rowBar, tab, tabCount, tabList, text, tile, tileButton,
} from '../../components/ui';
import { LiveDot } from '../../components/PageTitle';
import Burst from '../../components/Burst';
import { SkeletonRows } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';
import { useCountUp } from '../../hooks/useCountUp';
import { useChangedKeys } from '../../hooks/useChangedKeys';

const TABS = ['pending', 'approved', 'deactivated', 'rejected', 'deleted'];
// What each tab is called on screen (the values above are what Firestore stores)
const TAB_LABELS = {
  pending: 'Waiting for review',
  approved: 'Approved',
  deactivated: 'Suspended',
  rejected: 'Not approved',
  deleted: 'Removed',
};
// Badge and row bar color of each tab (DESIGN.md)
const TAB_KIND = {
  pending: 'sunshine',
  approved: 'mint',
  deactivated: 'neutral',
  rejected: 'lilac',
  deleted: 'neutral',
};

function isSoftDeleted(clinic) {
  return clinic.clin_isDeleted === true;
}

function inTab(clinic, tab) {
  if (tab === 'deleted') return isSoftDeleted(clinic);
  return !isSoftDeleted(clinic) && clinic.clin_status === tab;
}

// After setting their password, clinics get a "Continue" link back to the portal's login page.
const LOGIN_CONTINUE_URL = 'https://aeye-portal.web.app/login';
const PASSWORD_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+';

// Throwaway password for a new login. Never shown or stored: the clinic sets its own from the emailed link.
// Retries until it meets the password rules, so it's accepted if those rules are also set in Firebase.
function generatePassword(length = 24) {
  let password = '';
  do {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    password = Array.from(bytes, (b) => PASSWORD_CHARS[b % PASSWORD_CHARS.length]).join('');
  } while (!isStrongPassword(password));
  return password;
}

// Why a login email failed to send, as a short sentence.
function loginEmailFailureReason(err) {
  if (err?.code === 'auth/unauthorized-continue-uri') {
    return 'aeye-portal.web.app is not listed under Firebase Authentication > Settings > Authorized domains.';
  }
  if (err?.code === 'auth/too-many-requests') {
    return 'Too many emails were sent to this address. Please wait a while before sending again.';
  }
  return 'Please check your internet connection and try again.';
}

// The documents a clinic has on file that are still shown
function docKeys(clinic) {
  const keys = Array.isArray(clinic.clin_documents) ? clinic.clin_documents : [];
  return keys.filter((k) => CLINIC_DOCS.includes(k));
}

function hasRequiredDocs(clinic) {
  return docKeys(clinic).includes('permit');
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

  const keys = docKeys(clinic);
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
      const loaded = snap.docs
        .filter((d) => CLINIC_DOCS.includes(d.id))
        .map((d) => ({ id: d.id, ...d.data() }));
      loaded.sort((a, b) => CLINIC_DOCS.indexOf(a.id) - CLINIC_DOCS.indexOf(b.id));
      setImages(loaded);
    } catch (err) {
      console.error(err);
      setDocError('We couldn’t load the documents. Please try again.');
    } finally {
      setLoadingImages(false);
    }
  }

  return (
    <div className="mt-4">
      {keys.length === 0 ? (
        <p className={text.caption}>This clinic hasn't uploaded any documents.</p>
      ) : (
        <button type="button" onClick={handleToggle} aria-expanded={open} className={`${btn.secondary} ${btnSmall}`}>
          {open ? 'Hide documents' : `See documents (${keys.length})`}
        </button>
      )}

      {missingRequired && (
        <p className={`mt-3 ${banner.attention}`}>
          This clinic needs to upload a Business Permit before you can approve it.
        </p>
      )}

      {open && (
        <div className="mt-3">
          {loadingImages && <SkeletonRows count={1} />}
          {docError && <p role="alert" className={banner.error}>{docError}</p>}
          {images && (
            <div className="flex flex-wrap gap-3">
              {images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setEnlarged(img)}
                  className="w-40 rounded-2xl border border-hairline bg-white/70 p-2 text-left transition hover:-translate-y-0.5 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                >
                  <img
                    src={img.doc_data}
                    alt={`${docLabel(img.id)}: click to see it bigger`}
                    className="h-28 w-full rounded-xl bg-white object-cover"
                  />
                  <span className="mt-2 block font-sans text-sm font-medium text-ink">{docLabel(img.id)}</span>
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
          aria-label={docLabel(enlarged.id)}
          className={dialog.viewer}
          onClick={() => setEnlarged(null)}
        >
          <p className="mb-3 font-sans text-base font-semibold text-white">
            {clinic.clin_name}: {docLabel(enlarged.id)}
          </p>
          <img
            src={enlarged.doc_data}
            alt={docLabel(enlarged.id)}
            className="aeye-pop max-h-[78vh] max-w-full rounded-2xl bg-white"
            onClick={(e) => e.stopPropagation()}
          />
          <button type="button" onClick={() => setEnlarged(null)} autoFocus className={`${btn.secondary} mt-4`}>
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
  const [backfilling, setBackfilling] = useState(false);
  const [backfillStatus, setBackfillStatus] = useState('');
  const [search, setSearch] = useState('');
  const [liveOk, setLiveOk] = useState(true);
  const [burst, setBurst] = useState(0);
  const showToast = useToast();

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
        setError('We couldn’t load the clinic applications. Please refresh the page.');
        setLiveOk(false);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  // A clinic has a login when a users document with role "clinic" points at it
  const [clinicIdsWithLogin, setClinicIdsWithLogin] = useState(() => new Set());
  useEffect(() => {
    return onSnapshot(
      query(collection(db, 'users'), where('role', '==', 'clinic')),
      (snap) => setClinicIdsWithLogin(new Set(snap.docs.map((d) => d.data().clin_id).filter(Boolean))),
      (err) => console.error(err)
    );
  }, []);

  async function handleDecision(clinicId, status) {
    // Turning a clinic down or suspending it asks first
    const name = clinics.find((c) => c.id === clinicId)?.clin_name ?? 'this clinic';
    const question = {
      rejected: `Don't approve "${name}"? It moves to the Not approved tab.`,
      deactivated: `Suspend "${name}"? It can't log in or get new bookings until you bring it back.`,
    }[status];
    if (question && !window.confirm(question)) return;

    setUpdatingId(clinicId);
    try {
      await updateDoc(doc(db, 'clinics', clinicId), { clin_status: status });
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that. Please try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleSoftDelete(clinic) {
    const ok = window.confirm(
      `Move "${clinic.clin_name}" to Removed? It stays suspended, and you can bring it back from the Removed tab.`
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
      setError('We couldn’t remove that clinic. Please try again.');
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
      setError('We couldn’t bring back that clinic. Please try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDeleteClinic(clinic) {
    const ok = window.confirm(
      `Delete "${clinic.clin_name}" for good? This deletes the clinic, its documents, and its login. You can't undo this.`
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
      setError('We couldn’t remove that clinic. Please try again.');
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
      setAccountMessage(clinic.id, 'error', 'This clinic has no email saved.');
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

      if (approve) {
        await updateDoc(doc(db, 'clinics', clinic.id), { clin_status: 'approved' });
      }
    } catch (err) {
      console.error(err);
      let message = 'We couldn’t make the login. Please try again.';
      if (err.code === 'auth/email-already-in-use') {
        message = `${email} already has an A-Eye login, probably left over from a deleted clinic. Remove it in Firebase Console > Authentication > Users, then try again.`;
      } else if (err.code === 'auth/invalid-email') {
        message = `${email} is not a correct email address.`;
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
        setNotice(`${clinic.clin_name} is approved. We emailed a login link to ${email}.`);
        setBurst((n) => n + 1);
        showToast('Clinic approved');
      } else {
        setAccountMessage(clinic.id, 'ok', `Login made. We emailed a login link to ${email}.`);
      }
    } catch (err) {
      console.error(err);
      const text = `Login made${approve ? ' and clinic approved' : ''}, but we couldn't send the login email. ${loginEmailFailureReason(err)} Then click "Send login email again" on the Approved tab.`;
      if (approve) setNotice(text);
      setAccountMessage(clinic.id, 'error', text);
    } finally {
      await signOut(secondaryAuth).catch(() => {});
      setAccountBusyId(null);
    }
  }

  async function handleResendLoginEmail(clinic) {
    const email = (clinic.clin_contactEmail || '').trim();
    setAccountMessage(clinic.id, null, '');
    if (!email) {
      setAccountMessage(clinic.id, 'error', 'This clinic has no email saved.');
      return;
    }
    setAccountBusyId(clinic.id);
    try {
      await sendPasswordResetEmail(secondaryAuth, email, { url: LOGIN_CONTINUE_URL });
      setAccountMessage(clinic.id, 'ok', `We emailed a login link to ${email}.`);
    } catch (err) {
      console.error(err);
      setAccountMessage(clinic.id, 'error', `We couldn't send the login email. ${loginEmailFailureReason(err)}`);
    } finally {
      setAccountBusyId(null);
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
        ? 'All clinics are already on the map.'
        : `Done. Put ${found} clinic(s) on the map.${
            notFound > 0 ? ` We couldn't find ${notFound} address(es). Ask those clinics to check their address.` : ''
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
        [c.clin_name, c.clin_address, c.clin_contactEmail].some((v) =>
          String(v || '').toLowerCase().includes(searchTerm)
        )
    );
  const isManageable = activeTab === 'approved' || activeTab === 'deactivated';
  const waitingCount = useCountUp(clinics.filter((c) => inTab(c, 'pending')).length);
  const changed = useChangedKeys(
    clinics,
    (c) => c.id,
    (c) => `${c.clin_status}|${c.clin_isDeleted === true}`,
    !loading
  );

  return (
    <div className="space-y-6">
      <div className={hero}>
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="font-sans text-2xl font-bold leading-tight sm:text-[1.75rem]">Clinic applications</h2>
              {!loading && <LiveDot ok={liveOk} onDark />}
            </div>
            <p className="mt-2 max-w-prose font-sans text-base text-white/90">
              Check the clinics that want to join A-Eye. When you approve a
              clinic, we make its login and email it a link to set a password.
            </p>
          </div>
          <div className="shrink-0 sm:max-w-[16rem] sm:text-right">
            <button
              onClick={handleBackfillCoordinates}
              disabled={backfilling}
              title="Uses the address of approved clinics that are not on the map yet to put them on the map in the patient app."
              className={`${btn.secondary} ${btnSmall}`}
            >
              {backfilling ? 'Adding to map…' : 'Put missing clinics on the map'}
            </button>
            <p className="mt-1.5 font-sans text-sm text-white/80">
              {backfillStatus || 'For approved clinics not on the map yet.'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button type="button" onClick={() => setActiveTab('pending')} className={`${tile.sunshine} ${tileButton}`}>
          <p className={text.stat}>{waitingCount}</p>
          <p className={`mt-2 text-sunshine-text ${text.tileTitle}`}>Waiting for review</p>
        </button>
      </div>

      {error && (
        <p role="alert" className={banner.error}>
          {error}
        </p>
      )}

      {notice && (
        <p role="status" className={`relative ${banner.success}`}>
          {notice}
          <Burst trigger={burst} />
        </p>
      )}

      <section className={card}>
        <div className={`${tabList} mt-0`} role="tablist" aria-label="Show clinics">
          {TABS.map((t) => {
            const count = clinics.filter((c) => inTab(c, t)).length;
            return (
              <button
                key={t}
                role="tab"
                aria-selected={activeTab === t}
                onClick={() => setActiveTab(t)}
                className={tab(activeTab === t)}
              >
                {TAB_LABELS[t]} <span className={tabCount(activeTab === t)}>{count}</span>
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
            className={`${input} pr-12`}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full font-sans text-lg text-ink-2 hover:bg-surface-tint hover:text-ink"
            >
              ×
            </button>
          )}
        </div>

        <div className="mt-5">
          {loading ? (
            <SkeletonRows count={3} />
          ) : visible.length === 0 ? (
            <p className={empty}>
              {searchTerm
                ? `No clinics in "${TAB_LABELS[activeTab]}" match "${search.trim()}".`
                : `No clinics in "${TAB_LABELS[activeTab]}".`}
            </p>
          ) : (
            <ul key={activeTab} className="overflow-hidden rounded-3xl border border-hairline bg-white/70">
              {visible.map((clinic, i) => (
                <li
                  key={clinic.id}
                  style={{ '--i': i }}
                  className={`aeye-rise border-t border-separator px-4 py-5 first:border-t-0 sm:px-5 ${rowBar(TAB_KIND[activeTab])} ${
                    changed.has(clinic.id) ? 'aeye-flash' : ''
                  }`}
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={text.headline}>{clinic.clin_name}</p>
                        <span className={badge(TAB_KIND[activeTab])}>{TAB_LABELS[activeTab]}</span>
                      </div>
                      <p className={`mt-1 ${text.sub}`}>{clinic.clin_address}</p>
                      <p className={`break-words ${text.sub}`}>
                        {clinic.clin_contactNum} · {clinic.clin_contactEmail}
                      </p>
                      <p className={text.sub}>
                        Years open:{' '}
                        {typeof clinic.clin_yearsOperating === 'number'
                          ? clinic.clin_yearsOperating
                          : 'Not provided'}
                      </p>
                      {activeTab === 'pending' && clinic.clin_about && (
                        <p className={`mt-1 max-w-prose whitespace-pre-line ${text.sub}`}>
                          About: {clinic.clin_about}
                        </p>
                      )}
                      {clinic.clin_status === 'approved' && (
                        <p className={text.sub}>
                          {clinic.clin_firstPaymentAt
                            ? `First payment: ${formatTimestamp(clinic.clin_firstPaymentAt)}`
                            : 'No payments yet'}
                        </p>
                      )}
                      <p className={`mt-1 ${text.caption}`}>
                        Applied {formatTimestamp(clinic.clin_appliedDate)}
                        {activeTab === 'deleted' && clinic.clin_deletedAt
                          ? ` · Removed ${formatTimestamp(clinic.clin_deletedAt)}`
                          : ''}
                      </p>
                    </div>

                    {activeTab === 'pending' && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleCreateLogin(clinic, { approve: true })}
                          disabled={updatingId === clinic.id || accountBusyId === clinic.id || !hasRequiredDocs(clinic)}
                          title={hasRequiredDocs(clinic) ? 'Approves the clinic and emails it a link to set a password' : 'Needs a Business Permit first'}
                          className={`${btn.approve} ${btnSmall}`}
                        >
                          {accountBusyId === clinic.id ? 'Approving…' : 'Approve clinic'}
                        </button>
                        <button
                          onClick={() => handleDecision(clinic.id, 'rejected')}
                          disabled={updatingId === clinic.id || accountBusyId === clinic.id}
                          className={`${btn.danger} ${btnSmall}`}
                        >
                          Don't approve
                        </button>
                      </div>
                    )}

                    {isManageable && (
                      <div className="flex flex-wrap gap-2">
                        {activeTab === 'approved' ? (
                          <button
                            onClick={() => handleDecision(clinic.id, 'deactivated')}
                            disabled={updatingId === clinic.id}
                            className={`${btn.danger} ${btnSmall}`}
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            onClick={() => handleDecision(clinic.id, 'approved')}
                            disabled={updatingId === clinic.id}
                            className={`${btn.approve} ${btnSmall}`}
                          >
                            Bring back
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <ApplicationDocuments clinic={clinic} />

                  {isManageable && (
                    <div className="mt-4 rounded-2xl border border-hairline bg-surface-tint/50 px-4 py-3">
                      {clinicIdsWithLogin.has(clinic.id) ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className={`break-words ${text.sub}`}>
                            Login email: <strong className="font-semibold text-ink">{clinic.clin_contactEmail}</strong>
                            {' · '}
                            {clinic.clin_firstSignInAt
                              ? `First logged in ${formatTimestamp(clinic.clin_firstSignInAt)}`
                              : "Hasn't logged in yet"}
                          </p>
                          {activeTab === 'approved' && !clinic.clin_firstSignInAt && (
                            <button
                              onClick={() => handleResendLoginEmail(clinic)}
                              disabled={accountBusyId === clinic.id}
                              className={`${btn.secondary} ${btnSmall}`}
                            >
                              {accountBusyId === clinic.id ? 'Sending…' : 'Send login email again'}
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className={`break-words ${text.sub}`}>
                            No login yet. This emails a link to <strong className="font-semibold text-ink">{clinic.clin_contactEmail || 'the clinic email'}</strong> so the clinic can set its own password.
                          </p>
                          {activeTab === 'approved' && (
                            <button
                              onClick={() => handleCreateLogin(clinic, { approve: false })}
                              disabled={accountBusyId === clinic.id}
                              className={`${btn.primary} ${btnSmall}`}
                            >
                              {accountBusyId === clinic.id ? 'Making…' : 'Make login and send email'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {accountMessages[clinic.id] && (
                    <p
                      role={accountMessages[clinic.id].type === 'error' ? 'alert' : 'status'}
                      className={`mt-3 ${accountMessages[clinic.id].type === 'error' ? banner.error : banner.success}`}
                    >
                      {accountMessages[clinic.id].text}
                    </p>
                  )}

                  {(activeTab === 'deactivated' || activeTab === 'rejected') && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-separator pt-3">
                      <span className={text.caption}>Move to Removed (you can bring it back)</span>
                      <button
                        onClick={() => handleSoftDelete(clinic)}
                        disabled={updatingId === clinic.id}
                        className={`${btn.dangerQuiet} ${btnSmall}`}
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  {activeTab === 'deleted' && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-separator pt-3">
                      <span className={text.caption}>Bringing it back moves it to Suspended</span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleRestore(clinic)}
                          disabled={updatingId === clinic.id}
                          className={`${btn.approve} ${btnSmall}`}
                        >
                          Bring back
                        </button>
                        <button
                          onClick={() => handleDeleteClinic(clinic)}
                          disabled={updatingId === clinic.id}
                          className={`${btn.dangerQuiet} ${btnSmall}`}
                        >
                          Delete for good
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
