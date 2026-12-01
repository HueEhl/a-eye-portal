import { useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, writeBatch, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';
import { geocodeAddress } from '../../utils/geocode';
import ListEditor from '../../components/ListEditor';
import { emailDomainExists } from '../../utils/emailDomain';
import { prcKey, MAX_DOCTORS } from '../../utils/clinicDocs';
import { btn } from '../../components/ui';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // raw photo size; it gets shrunk before saving
const ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const MAX_DATA_CHARS = 600000; // keeps each document safely under Firestore's 1 MB limit
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ABOUT_MAX = 500;

// Whole number of years from the text box, or null if it isn't one
function parseYears(text) {
  const t = text.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n <= 200 ? n : null;
}

// Why a chosen document photo can't be used, or '' if it's fine
function fileProblem(file) {
  if (file && !ALLOWED_TYPES.includes(file.type)) return 'Documents must be a JPG or PNG photo or scan.';
  if (file && file.size > MAX_FILE_BYTES) return 'Each photo must be 10 MB or smaller.';
  return '';
}

// Everything the application still needs before it can be submitted, in plain words.
function getMissingItems(form, files, doctors, agreed) {
  const missing = [];
  if (!form.clin_name.trim()) missing.push('clinic name');
  if (!form.clin_address.trim()) missing.push('address');
  if (!form.clin_contactNum.trim()) missing.push('contact number');
  if (!form.clin_contactEmail.trim()) missing.push('contact email');
  else if (!EMAIL_PATTERN.test(form.clin_contactEmail.trim())) missing.push('a valid contact email');
  if (parseYears(form.clin_yearsOperating) === null) missing.push('years in operation (a whole number)');
  if (form.clin_services.length === 0) missing.push('at least one service');
  if (!files.permit) missing.push('Business Permit');
  doctors.forEach((d, i) => {
    const who = d.name.trim() || `doctor ${i + 1}`;
    if (!d.name.trim()) missing.push(`name of doctor ${i + 1}`);
    if (!d.file) missing.push(`PRC license of ${who}`);
  });
  if (!agreed) missing.push('agreement to the Terms and Conditions');
  return missing;
}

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
    clin_yearsOperating: '',
    clin_services: [],
    clin_about: '',
  });
  const [files, setFiles] = useState({ permit: null, doh: null });
  // Each doctor comes with their own PRC license photo
  const [doctors, setDoctors] = useState([{ id: 1, name: '', file: null }]);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  function handleFileChange(key, e) {
    const file = e.target.files[0] ?? null;
    const problem = fileProblem(file);
    if (problem) e.target.value = '';
    setError(problem);
    setFiles((prev) => ({ ...prev, [key]: problem ? null : file }));
  }

  function updateDoctor(id, changes) {
    setDoctors((prev) => prev.map((d) => (d.id === id ? { ...d, ...changes } : d)));
  }

  function handleDoctorFile(id, e) {
    const file = e.target.files[0] ?? null;
    const problem = fileProblem(file);
    if (problem) e.target.value = '';
    setError(problem);
    updateDoctor(id, { file: problem ? null : file });
  }

  function addDoctor() {
    setDoctors((prev) => [...prev, { id: Math.max(...prev.map((d) => d.id)) + 1, name: '', file: null }]);
  }

  function removeDoctor(id) {
    setDoctors((prev) => prev.filter((d) => d.id !== id));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const missing = getMissingItems(form, files, doctors, agreed);
    if (missing.length > 0) {
      setError(`Before submitting, please add: ${missing.join(', ')}.`);
      return;
    }

    const cleanForm = {
      clin_name: form.clin_name.trim(),
      clin_address: form.clin_address.trim(),
      clin_contactNum: form.clin_contactNum.trim(),
      clin_contactEmail: form.clin_contactEmail.trim(),
      clin_yearsOperating: parseYears(form.clin_yearsOperating),
      clin_services: form.clin_services,
      clin_doctors: doctors.map((d) => d.name.trim()),
      ...(form.clin_about.trim() ? { clin_about: form.clin_about.trim() } : {}),
    };

    setSubmitting(true);
    try {
      if (!(await emailDomainExists(cleanForm.clin_contactEmail))) {
        setError(
          `The email domain "${cleanForm.clin_contactEmail.split('@').pop()}" doesn't seem to exist. Check the contact email for typos.`
        );
        setSubmitting(false);
        return;
      }

      const dupeQuery = query(
        collection(db, 'clinics'),
        where('clin_contactEmail', '==', cleanForm.clin_contactEmail),
        where('clin_status', 'in', ['pending', 'approved'])
      );
      const dupeSnap = await getDocs(dupeQuery);

      if (!dupeSnap.empty) {
        setError('A request with this email has already been submitted.');
        setSubmitting(false);
        return;
      }

      const coords = await geocodeAddress(cleanForm.clin_address);

      const clinicRef = doc(collection(db, 'clinics'));
      const clinicId = clinicRef.id;

      // Doctor 1's license is saved as "prc", doctor 2's as "prc_2", and so on
      const allFiles = { ...files };
      doctors.forEach((d, i) => {
        allFiles[prcKey(i)] = d.file;
      });
      const keys = Object.keys(allFiles).filter((k) => allFiles[k]);
      const images = {};
      for (const key of keys) {
        images[key] = await compressImage(allFiles[key]);
      }

      const batch = writeBatch(db);
      batch.set(clinicRef, {
        ...cleanForm,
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

  const missing = getMissingItems(form, files, doctors, agreed);

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper-100 px-6">
        <div className="max-w-sm text-center">
          <h1 className="font-display text-2xl text-ink-900">Request received</h1>
          <p className="mt-3 font-sans text-sm text-slate-600">
            Thanks! An A-Eye administrator will review your clinic details.
            If approved, you'll get an email at your contact address with a
            link to set your password for the clinic portal.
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

          <div>
            <label htmlFor="clin_yearsOperating" className="block font-sans text-sm font-medium text-ink-900">
              Years in operation
            </label>
            <input
              id="clin_yearsOperating"
              name="clin_yearsOperating"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={form.clin_yearsOperating}
              onChange={handleChange}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
              placeholder="e.g. 5 (use 0 if under a year)"
            />
          </div>

          <ListEditor
            label="Eye services offered"
            items={form.clin_services}
            onChange={(items) => setForm((prev) => ({ ...prev, clin_services: items }))}
            placeholder="e.g. Eye exam"
          />

          <div>
            <label htmlFor="clin_about" className="block font-sans text-sm font-medium text-ink-900">
              About the clinic <span className="text-xs font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="clin_about"
              name="clin_about"
              rows={3}
              maxLength={ABOUT_MAX}
              value={form.clin_about}
              onChange={handleChange}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
            />
            <p className="mt-1 text-right font-sans text-xs text-slate-400">
              {form.clin_about.length}/{ABOUT_MAX}
            </p>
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

            <div className="space-y-3 rounded-lg border border-paper-300 bg-white p-3">
              <p className="font-sans text-sm font-medium text-ink-900">
                Doctors and their PRC licenses <span className="text-rust-600">*</span>
              </p>
              <p className="font-sans text-xs text-slate-600">
                Add each doctor or ophthalmologist with a photo of their PRC license.
              </p>
              {doctors.map((d, i) => (
                <div key={d.id} className="space-y-1.5 border-t border-paper-300 pt-3 first:border-t-0 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`doctor_${d.id}`} className="font-sans text-xs font-medium text-ink-900">
                      Doctor {i + 1}
                    </label>
                    {doctors.length > 1 && (
                      <button type="button" onClick={() => removeDoctor(d.id)} className={btn.dangerQuiet}>
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    id={`doctor_${d.id}`}
                    type="text"
                    maxLength={80}
                    value={d.name}
                    onChange={(e) => updateDoctor(d.id, { name: e.target.value })}
                    placeholder="e.g. Dr. Maria Santos"
                    className="w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                  />
                  <label htmlFor={`doctor_prc_${d.id}`} className="block font-sans text-xs text-slate-600">
                    PRC license photo
                  </label>
                  <input
                    id={`doctor_prc_${d.id}`}
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) => handleDoctorFile(d.id, e)}
                    className="mt-1.5 block w-full font-sans text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-ink-900 file:px-3 file:py-1.5 file:font-sans file:text-xs file:font-semibold file:text-paper-100"
                  />
                </div>
              ))}
              {doctors.length < MAX_DOCTORS && (
                <button type="button" onClick={addDoctor} className={btn.secondary}>
                  + Add another doctor
                </button>
              )}
            </div>

            {[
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

          <div>
            <button
              type="submit"
              disabled={submitting || missing.length > 0}
              aria-describedby={missing.length > 0 ? 'submit-missing' : undefined}
              className="w-full rounded-lg bg-ink-900 px-4 py-2.5 font-sans text-sm font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Submitting…' : 'Submit request'}
            </button>
            {missing.length > 0 && (
              <p id="submit-missing" className="mt-2 font-sans text-xs text-slate-600">
                Still needed: {missing.join(', ')}.
              </p>
            )}
          </div>
          </div>
        </form>

        <Link to="/login" className="mt-6 block font-sans text-xs text-slate-400 underline">
          Already have an account? Sign in
        </Link>
      </div>
    </div>
  );
}
