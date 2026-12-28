import { useEffect, useState } from 'react';
import { collection, doc, setDoc, updateDoc, arrayUnion, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useClinicId } from '../../hooks/useClinicId';
import { compressImage } from '../../utils/compressImage';
import { formatTimestamp } from '../../utils/formatDate';
import { badge, banner, btn, card, dialog, text } from '../../components/ui';
import { useToast } from '../../components/toastContext';

const SLOTS = [
  { key: 'permit', label: "Mayor's / Business Permit (current year)", required: true },
  { key: 'doh', label: 'DOH License to Operate (only if your clinic needs one)', required: false },
];
const ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export default function ClinicDocuments() {
  const { clinId } = useClinicId();
  const [docs, setDocs] = useState({});
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState('');
  const [enlarged, setEnlarged] = useState(null);
  const showToast = useToast();

  // Esc closes the enlarged document
  useEffect(() => {
    if (!enlarged) return;
    const onKey = (e) => e.key === 'Escape' && setEnlarged(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enlarged]);

  useEffect(() => {
    if (!clinId) return;
    const unsubscribe = onSnapshot(
      collection(db, 'clinics', clinId, 'documents'),
      (snap) => {
        const next = {};
        snap.docs.forEach((d) => {
          next[d.id] = d.data();
        });
        setDocs(next);
      },
      (err) => {
        console.error(err);
        setError('We couldn’t load your documents. Please refresh the page.');
      }
    );
    return unsubscribe;
  }, [clinId]);

  async function handleFile(key, e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Please upload a photo or scan saved as JPG or PNG.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('That photo is too big. Each one must be 10 MB or smaller.');
      return;
    }

    setError('');
    setBusyKey(key);
    try {
      const dataUrl = await compressImage(file);
      await setDoc(doc(db, 'clinics', clinId, 'documents', key), {
        doc_type: key,
        doc_data: dataUrl,
        doc_uploadedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'clinics', clinId), { clin_documents: arrayUnion(key) });
      showToast('Document saved');
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that document. Please try again.');
    } finally {
      setBusyKey(null);
    }
  }

  if (!clinId) return null;

  return (
    <section className={card}>
      <h3 className={text.sectionTitle}>Your documents</h3>
      <p className={`mt-1 ${text.sub}`}>
        If a document expires or is wrong, upload a new one (JPG or PNG, up to 10 MB). Only A-Eye admins can see these.
      </p>

      {error && (
        <p role="alert" className={`mt-4 ${banner.error}`}>
          {error}
        </p>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {SLOTS.map(({ key, label, required }) => {
          const current = docs[key];
          return (
            <div key={key} className="flex flex-col rounded-3xl border border-hairline bg-white/70 p-4">
              {current ? (
                <button
                  type="button"
                  onClick={() => setEnlarged({ label, src: current.doc_data })}
                  className="block overflow-hidden rounded-2xl border border-hairline focus:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45"
                >
                  <img src={current.doc_data} alt={`${label}: click to see it bigger`} className="h-32 w-full bg-white object-cover" />
                </button>
              ) : (
                <div className="flex h-32 items-center justify-center rounded-2xl border border-dashed border-hairline bg-surface-tint/60 px-3 text-center font-sans text-sm text-ink-2">
                  Not uploaded yet
                </div>
              )}

              <p className={`mt-3 ${text.headline}`}>{label}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {current ? (
                  <span className={badge('mint')}>Uploaded</span>
                ) : required ? (
                  <span className={badge('sunshine')}>Needed</span>
                ) : (
                  <span className={badge('neutral')}>Optional</span>
                )}
              </div>
              {current?.doc_uploadedAt && (
                <p className={`mt-2 ${text.caption}`}>Last updated {formatTimestamp(current.doc_uploadedAt)}</p>
              )}

              <label
                className={`${btn.secondary} mt-4 w-full cursor-pointer focus-within:ring-[3px] focus-within:ring-primary/45 ${
                  busyKey === key ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                {busyKey === key ? 'Saving…' : current ? 'Upload a new one' : 'Upload'}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png"
                  aria-label={`Upload ${label}`}
                  className="sr-only"
                  onChange={(e) => handleFile(key, e)}
                />
              </label>
            </div>
          );
        })}
      </div>

      {enlarged && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={enlarged.label}
          className={dialog.viewer}
          onClick={() => setEnlarged(null)}
        >
          <p className="mb-3 font-sans text-base font-semibold text-white">{enlarged.label}</p>
          <img
            src={enlarged.src}
            alt={enlarged.label}
            className="aeye-pop max-h-[78vh] max-w-full rounded-2xl bg-white"
            onClick={(e) => e.stopPropagation()}
          />
          <button type="button" onClick={() => setEnlarged(null)} autoFocus className={`${btn.secondary} mt-4`}>
            Close (Esc)
          </button>
        </div>
      )}
    </section>
  );
}
