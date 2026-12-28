import { useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, writeBatch, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../firebase';
import { geocodeAddress } from '../../utils/geocode';
import { emailDomainExists } from '../../utils/emailDomain';
import { banner, btn, card, input, label, link, text } from '../../components/ui';
import Burst from '../../components/Burst';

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
  if (file && !ALLOWED_TYPES.includes(file.type)) return 'Please upload a photo or scan saved as JPG or PNG.';
  if (file && file.size > MAX_FILE_BYTES) return 'That photo is too big. Each one must be 10 MB or smaller.';
  return '';
}

// Everything the application still needs before it can be submitted, in plain words.
function getMissingItems(form, files, agreed) {
  const missing = [];
  if (!form.clin_name.trim()) missing.push('clinic name');
  if (!form.clin_address.trim()) missing.push('address');
  if (!form.clin_contactNum.trim()) missing.push('contact number');
  if (!form.clin_contactEmail.trim()) missing.push('contact email');
  else if (!EMAIL_PATTERN.test(form.clin_contactEmail.trim())) missing.push('a correct contact email');
  if (parseYears(form.clin_yearsOperating) === null) missing.push('how many years the clinic has been open (a whole number)');
  if (!files.permit) missing.push('Business Permit');
  if (!agreed) missing.push('a check in the Terms and Conditions box');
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
    clin_about: '',
  });
  const [files, setFiles] = useState({ permit: null, doh: null });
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

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const missing = getMissingItems(form, files, agreed);
    if (missing.length > 0) {
      setError(`Before you send this, please add: ${missing.join(', ')}.`);
      return;
    }

    const cleanForm = {
      clin_name: form.clin_name.trim(),
      clin_address: form.clin_address.trim(),
      clin_contactNum: form.clin_contactNum.trim(),
      clin_contactEmail: form.clin_contactEmail.trim(),
      clin_yearsOperating: parseYears(form.clin_yearsOperating),
      ...(form.clin_about.trim() ? { clin_about: form.clin_about.trim() } : {}),
    };

    setSubmitting(true);
    try {
      if (!(await emailDomainExists(cleanForm.clin_contactEmail))) {
        setError(
          `The part after the @ in "${cleanForm.clin_contactEmail}" doesn't seem to exist. Please check the contact email for typos.`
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
        setError('This email was already used to apply. Please wait for our reply, or use a different email.');
        setSubmitting(false);
        return;
      }

      const coords = await geocodeAddress(cleanForm.clin_address);

      const clinicRef = doc(collection(db, 'clinics'));
      const clinicId = clinicRef.id;

      const keys = Object.keys(files).filter((k) => files[k]);
      const images = {};
      for (const key of keys) {
        images[key] = await compressImage(files[key]);
      }

      const batch = writeBatch(db);
      batch.set(clinicRef, {
        ...cleanForm,
        ...(coords || {}),
        clin_documents: keys,
        clin_termsAcceptedAt: serverTimestamp(),
        clin_termsVersion: '1.1',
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
      setError('We couldn’t send your application. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const missing = getMissingItems(form, files, agreed);

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
        <div className={`w-full max-w-md text-center ${card}`}>
          <div className="relative mx-auto flex size-16 items-center justify-center rounded-full bg-mint-tint">
            <span aria-hidden="true" className="size-6 rounded-full bg-mint" />
            <Burst trigger={1} />
          </div>
          <h1 className={`mt-5 ${text.pageTitle}`}>We got your application</h1>
          <p className={`mt-3 ${text.body}`}>
            Thank you! An A-Eye admin will check your clinic's details. If
            your clinic is approved, we'll email your contact address a link
            to set your password.
          </p>
          <Link to="/login" className={`${btn.secondary} mt-6`}>
            Back to login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <h1 className={text.pageTitle}>Apply to join A-Eye</h1>
        <p className={`mt-1 max-w-prose ${text.sub}`}>
          Fill in your clinic's details and send them to us. You don't need
          to make an account yet. An A-Eye admin will check your application
          and get back to you.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6" noValidate>
          <section className={card}>
            <h2 className={text.sectionTitle}>About the clinic</h2>
            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor="clin_name" className={label}>Clinic name</label>
                <input id="clin_name" name="clin_name" type="text" value={form.clin_name} onChange={handleChange} className={input} />
              </div>

              <div>
                <label htmlFor="clin_yearsOperating" className={label}>How many years has the clinic been open?</label>
                <input
                  id="clin_yearsOperating"
                  name="clin_yearsOperating"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={form.clin_yearsOperating}
                  onChange={handleChange}
                  className={`${input} sm:max-w-xs`}
                  placeholder="e.g. 5 (use 0 if under a year)"
                />
              </div>

              <div>
                <label htmlFor="clin_about" className={label}>
                  About the clinic <span className="font-normal text-ink-2">(optional)</span>
                </label>
                <textarea
                  id="clin_about"
                  name="clin_about"
                  rows={4}
                  maxLength={ABOUT_MAX}
                  value={form.clin_about}
                  onChange={handleChange}
                  className={input}
                />
                <p className={`mt-1 text-right tabular-nums ${text.caption}`}>
                  {form.clin_about.length}/{ABOUT_MAX}
                </p>
              </div>
            </div>
          </section>

          <section className={card}>
            <h2 className={text.sectionTitle}>Contact</h2>
            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor="clin_address" className={label}>Address</label>
                <input id="clin_address" name="clin_address" type="text" value={form.clin_address} onChange={handleChange} className={input} />
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="clin_contactNum" className={label}>Contact number</label>
                  <input id="clin_contactNum" name="clin_contactNum" type="tel" value={form.clin_contactNum} onChange={handleChange} className={input} />
                </div>
                <div>
                  <label htmlFor="clin_contactEmail" className={label}>Contact email</label>
                  <input
                    id="clin_contactEmail"
                    name="clin_contactEmail"
                    type="email"
                    value={form.clin_contactEmail}
                    onChange={handleChange}
                    className={input}
                    placeholder="We'll send your login link here if you're approved"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className={card}>
            <h2 className={text.sectionTitle}>Documents</h2>
            <p className={`mt-1 ${text.sub}`}>
              Upload a clear photo or scan of each document so we can check
              that your clinic is real. Use JPG or PNG, up to 10 MB each. We
              make the files smaller for you.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {[
                { key: 'permit', label: "Mayor's / Business Permit (current year)", required: true },
                { key: 'doh', label: 'DOH License to Operate (only if your clinic needs one)', required: false },
              ].map(({ key, label: docLabel, required }) => (
                <div key={key} className="rounded-3xl border border-hairline bg-white/70 p-4">
                  <label htmlFor={`doc_${key}`} className={text.headline}>
                    {docLabel}{' '}
                    {required ? (
                      <span className="font-normal text-urgent-text">(needed)</span>
                    ) : (
                      <span className="font-normal text-ink-2">(optional)</span>
                    )}
                  </label>
                  <input
                    id={`doc_${key}`}
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) => handleFileChange(key, e)}
                    className="mt-3 block w-full font-sans text-sm text-ink-2 file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-full file:border-0 file:bg-primary file:px-4 file:font-sans file:text-sm file:font-semibold file:text-white hover:file:bg-primary-dark"
                  />
                  {files[key] && <p className={`mt-2 ${text.caption}`}>Chosen: {files[key].name}</p>}
                </div>
              ))}
            </div>
          </section>

          <section className={card}>
            <h2 className={text.sectionTitle}>Account</h2>
            <p className={`mt-1 ${text.sub}`}>
              If we approve your clinic, we'll make your account and email the link to your contact email.
            </p>
            <label className="mt-5 flex min-h-11 cursor-pointer items-start gap-3 font-sans text-base text-ink">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-1 size-4 shrink-0"
              />
              <span>
                I have read and agree to the{' '}
                <a href="/terms" target="_blank" rel="noreferrer" className={link}>
                  Terms and Conditions
                </a>
                .
              </span>
            </label>
          </section>

          {error && (
            <div role="alert" className={banner.error}>
              {error}
            </div>
          )}

          <div>
            <button
              type="submit"
              disabled={submitting || missing.length > 0}
              aria-describedby={missing.length > 0 ? 'submit-missing' : undefined}
              className={`${btn.primary} w-full sm:w-auto`}
            >
              {submitting ? 'Sending…' : 'Send application'}
            </button>
            {missing.length > 0 && (
              <p id="submit-missing" className={`mt-2 ${text.sub}`}>
                Still needed: {missing.join(', ')}.
              </p>
            )}
          </div>
        </form>

        <p className={`mt-6 ${text.sub}`}>
          Already have an account?{' '}
          <Link to="/login" className={link}>
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
