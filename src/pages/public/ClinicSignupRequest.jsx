import { useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, writeBatch, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';
import { geocodeAddress } from '../../utils/geocode';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // raw photo size; it gets shrunk before saving
const ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const MAX_DATA_CHARS = 600000; // keeps each document safely under Firestore's 1 MB limit

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image.'));
    };
    img.src = url;
  });
}

// Shrinks the image until it fits, returns a JPEG data URL string
async function compressImage(file) {
  const img = await loadImage(file);
  let maxDim = 1600;
  let quality = 0.75;

  for (let attempt = 0; attempt < 12; attempt++) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_DATA_CHARS) return dataUrl;

    if (quality > 0.45) quality -= 0.1;
    else maxDim = Math.round(maxDim * 0.8);
  }
  throw new Error('That image is too large to shrink.');
}

export default function ClinicSignupRequest() {
  const [form, setForm] = useState({
    clin_name: '',
    clin_address: '',
    clin_contactNum: '',
    clin_contactEmail: '',
  });
  const [files, setFiles] = useState({ permit: null, prc: null, doh: null });
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

    function handleFileChange(key, e) {
    const file = e.target.files[0] ?? null;
    if (file && !ALLOWED_TYPES.includes(file.type)) {
      setError('Documents must be a JPG or PNG photo or scan.');
      e.target.value = '';
      return;
    }
    if (file && file.size > MAX_FILE_BYTES) {
      setError('Each photo must be 10 MB or smaller.');
      e.target.value = '';
      return;
    }
    setError('');
    setFiles((prev) => ({ ...prev, [key]: file }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!form.clin_name || !form.clin_address || !form.clin_contactNum || !form.clin_contactEmail) {
      setError('Please fill in every field.');
      return;
    }

    if (!files.permit || !files.prc) {
            setError("Please attach your Business Permit and the physician's PRC license.");
      return;
    }

    if (!agreed) {
      setError('Please read and accept the Terms and Conditions to continue.');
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

      const coords = await geocodeAddress(form.clin_address);

      const clinicRef = doc(collection(db, 'clinics'));
      const clinicId = clinicRef.id;

      const keys = Object.keys(files).filter((k) => files[k]);
      const images = {};
      for (const key of keys) {
        images[key] = await compressImage(files[key]);
      }

      const batch = writeBatch(db);
      batch.set(clinicRef, {
        ...form,
        ...(coords || {}),
        clin_documents: keys,
        clin_termsAcceptedAt: serverTimestamp(),
        clin_termsVersion: '1.0',
        clin_availDates: [],
        clin_status: 'pending',
        clin_appliedDate: serverTimestamp(),
      });
      keys.forEach((key) => {
        batch.set(doc(db, 'clinics', clinicId, 'documents', key), {
          doc_type: key,
          doc_data: images[key],
          doc_uploadedAt: serverTimestamp(),
        });
      });
      await batch.commit();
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
      <div className="w-full max-w-4xl">
        <h1 className="font-display text-2xl text-ink-900">Apply to join A-Eye</h1>
        <p className="mt-2 font-sans text-sm text-slate-600">
          Submit your clinic's details for review. There's no account to
          create right now — an administrator will follow up.
        </p>

        <form onSubmit={handleSubmit} className="mt-8" noValidate>
          <div className="grid gap-8 md:grid-cols-2">
          <div className="space-y-5">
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

          </div>

          <div className="space-y-4 self-start rounded-lg border border-paper-300 bg-paper-200 p-4">
            <p className="font-sans text-xs text-slate-600">
              Upload a clear photo or scan of each document to confirm your
              clinic's eligibility. JPG or PNG, up to 10 MB each. We shrink
              them automatically.
            </p>
            {[
              { key: 'permit', label: "Mayor's / Business Permit (current year)", required: true },
              { key: 'prc', label: "PRC license of the attending physician", required: true },
              { key: 'doh', label: 'DOH License to Operate (if applicable)', required: false },
            ].map(({ key, label, required }) => (
              <div key={key}>
                <label htmlFor={`doc_${key}`} className="block font-sans text-sm font-medium text-ink-900">
                  {label} {required ? <span className="text-rust-600">*</span> : <span className="text-xs text-slate-400">(optional)</span>}
                </label>
                <input
                  id={`doc_${key}`}
                  type="file"
                  accept=".jpg,.jpeg,.png"
                  onChange={(e) => handleFileChange(key, e)}
                  className="mt-1.5 block w-full font-sans text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-900 file:px-3 file:py-1.5 file:font-sans file:text-xs file:font-semibold file:text-paper-100"
                />
              </div>
            ))}
          </div>
          </div>

          <div className="mt-6 space-y-5">
                    <label className="flex items-start gap-2 font-sans text-sm text-slate-600">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-1"
            />
            <span>
              I have read and agree to the{' '}
              <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-ink-900 underline">
                Terms and Conditions
              </a>
              .
            </span>
          </label>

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
          </div>
        </form>

        <Link to="/login" className="mt-6 block font-sans text-xs text-slate-400 underline">
          Already have an account? Sign in
        </Link>
      </div>
    </div>
  );
}
