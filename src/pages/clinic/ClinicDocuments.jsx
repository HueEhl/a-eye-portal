import { useEffect, useState } from 'react';
import { collection, doc, setDoc, updateDoc, arrayUnion, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useClinicId } from '../../hooks/useClinicId';
import { compressImage } from '../../utils/compressImage';
import { formatTimestamp } from '../../utils/formatDate';
import { btn, card } from '../../components/ui';
import { prcKey, MAX_DOCTORS } from '../../utils/clinicDocs';

// Permit, then one PRC license per doctor (named from clin_doctors), then DOH
function slotsFor(doctors) {
  const names = Array.isArray(doctors) && doctors.length > 0 ? doctors : [null];
  return [
    { key: 'permit', label: "Mayor's / Business Permit (current year)", required: true },
    ...names.slice(0, MAX_DOCTORS).map((name, i) => ({
      key: prcKey(i),
      label: name ? `PRC license: ${name}` : 'PRC license of the attending physician',
      required: true,
    })),
    { key: 'doh', label: 'DOH License to Operate (if applicable)', required: false },
  ];
}
const ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export default function ClinicDocuments() {
  const { clinId } = useClinicId();
  const [docs, setDocs] = useState({});
  const [busyKey, setBusyKey] = useState(null);
  const [error, setError] = useState('');
  const [enlarged, setEnlarged] = useState(null);
  const [doctors, setDoctors] = useState([]);

  // Doctor names decide how many PRC license slots to show
  useEffect(() => {
    if (!clinId) return;
    return onSnapshot(
      doc(db, 'clinics', clinId),
      (snap) => setDoctors(snap.data()?.clin_doctors ?? []),
      (err) => console.error(err)
    );
  }, [clinId]);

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
        setError('Could not load your documents.');
      }
    );
    return unsubscribe;
  }, [clinId]);

  async function handleFile(key, e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Documents must be a JPG or PNG photo or scan.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Each photo must be 10 MB or smaller.');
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
    } catch (err) {
      console.error(err);
      setError('Could not save that document. Try again.');
    } finally {
      setBusyKey(null);
    }
  }

  if (!clinId) return null;

  return (
    <section className={card}>
      <h3 className="font-display text-lg text-ink-900">Submitted documents</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Replace a document if it expires or was wrong. JPG or PNG, up to 10 MB. Only A-Eye administrators can see these.
      </p>

      {error && (
        <p role="alert" className="mt-3 font-sans text-sm text-rust-600">
          {error}
        </p>
      )}

      <div className="mt-5 space-y-4">
        {slotsFor(doctors).map(({ key, label, required }) => {
          const current = docs[key];
          return (
            <div key={key} className="flex flex-wrap items-center gap-4 rounded-lg border border-paper-300 p-3">
              {current ? (
                <button type="button" onClick={() => setEnlarged({ label, src: current.doc_data })}>
                  <img
                    src={current.doc_data}
                    alt={label}
                    className="h-20 w-auto rounded-lg border border-paper-300 object-cover"
                  />
                </button>
              ) : (
                <div className="flex h-20 w-28 items-center justify-center rounded-lg bg-paper-200 font-sans text-xs text-slate-400">
                  Not submitted
                </div>
              )}

              <div className="flex-1">
                <p className="font-sans text-sm font-medium text-ink-900">
                  {label} {required ? <span className="text-rust-600">*</span> : <span className="text-xs text-slate-400">(optional)</span>}
                </p>
                {current?.doc_uploadedAt && (
                  <p className="font-sans text-xs text-slate-400">
                    Last updated {formatTimestamp(current.doc_uploadedAt)}
                  </p>
                )}
              </div>

              <label
                className={`cursor-pointer rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-semibold text-ink-900 hover:bg-paper-100 ${
                  busyKey === key ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                {busyKey === key ? 'Saving…' : current ? 'Replace' : 'Upload'}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png"
                  className="hidden"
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
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/70 p-4"
          onClick={() => setEnlarged(null)}
        >
          <p className="mb-2 font-sans text-sm font-semibold text-white">{enlarged.label}</p>
          <img src={enlarged.src} alt={enlarged.label} className="max-h-[80vh] max-w-full rounded-lg bg-white" />
          <button type="button" onClick={() => setEnlarged(null)} autoFocus className={`${btn.secondary} mt-3`}>
            Close (Esc)
          </button>
        </div>
      )}
    </section>
  );
}