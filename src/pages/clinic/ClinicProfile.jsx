import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useClinicId } from '../../hooks/useClinicId';
import { geocodeAddress } from '../../utils/geocode';
import ClinicDocuments from './ClinicDocuments';

const ABOUT_MAX = 500;
const LIST_ITEM_MAX = 80;

const DAYS = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];
const DEFAULT_DAY_HOURS = { open: '08:00', close: '17:00' };

// Every day is present: { open: 'HH:MM', close: 'HH:MM' } when open, null when closed.
function scheduleFromDoc(value) {
  const schedule = {};
  DAYS.forEach(({ key }) => {
    const day = value?.[key];
    schedule[key] =
      day && typeof day.open === 'string' && typeof day.close === 'string'
        ? { open: day.open, close: day.close }
        : null;
  });
  return schedule;
}

function formatTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

// e.g. "Mon–Fri 8:00 AM–5:00 PM; Sat 9:00 AM–12:00 PM" (consecutive days with the same hours are grouped)
function summarizeSchedule(schedule) {
  const parts = [];
  let i = 0;
  while (i < DAYS.length) {
    const day = schedule[DAYS[i].key];
    if (!day) {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < DAYS.length) {
      const next = schedule[DAYS[j + 1].key];
      if (!next || next.open !== day.open || next.close !== day.close) break;
      j += 1;
    }
    const days = i === j ? DAYS[i].label : `${DAYS[i].label}–${DAYS[j].label}`;
    parts.push(`${days} ${formatTime(day.open)}–${formatTime(day.close)}`);
    i = j + 1;
  }
  return parts.join('; ');
}

const inputClass =
  'mt-1 w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20';

function ListEditor({ label, items, onChange, placeholder }) {
  const [value, setValue] = useState('');

  function addItem() {
    const text = value.trim();
    if (!text) return;
    if (!items.some((i) => i.toLowerCase() === text.toLowerCase())) {
      onChange([...items, text]);
    }
    setValue('');
  }

  return (
    <div>
      <label className="block font-sans text-xs font-medium text-ink-900">{label}</label>
      <div className="mt-1 flex gap-2">
        <input
          type="text"
          value={value}
          maxLength={LIST_ITEM_MAX}
          placeholder={placeholder}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem();
            }
          }}
          className="w-full rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
        />
        <button
          type="button"
          onClick={addItem}
          className="rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-medium text-ink-900 hover:bg-paper-100"
        >
          Add
        </button>
      </div>
      {items.length === 0 ? (
        <p className="mt-2 font-sans text-xs text-slate-400">None added yet.</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {items.map((item) => (
            <li
              key={item}
              className="flex items-center gap-1.5 rounded-full border border-paper-300 bg-paper-200 py-1 pl-3 pr-1.5 font-sans text-xs text-ink-900"
            >
              {item}
              <button
                type="button"
                onClick={() => onChange(items.filter((i) => i !== item))}
                aria-label={`Remove ${item}`}
                className="rounded-full px-1.5 text-slate-600 hover:bg-paper-300 hover:text-rust-600"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ClinicProfile() {
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();

  const [draft, setDraft] = useState({
    clin_name: '',
    clin_address: '',
    clin_contactNum: '',
    clin_contactEmail: '',
    clin_operatingSchedule: scheduleFromDoc(null),
    clin_yearsOperating: '',
    clin_services: [],
    clin_doctors: [],
    clin_about: '',
  });
  const [hasSchedule, setHasSchedule] = useState(false); // false = clinic has never saved a per-day schedule
  const [legacyHours, setLegacyHours] = useState(''); // free-text hours typed before the per-day schedule existed
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const dirty = useRef(false); // true once the person has typed something, so we don't clobber their edits with live updates
  const [savedAddress, setSavedAddress] = useState(''); // the address as it actually is in Firestore, used to detect a real change

  useEffect(() => {
    if (!clinId) return;

    const unsubscribe = onSnapshot(doc(db, 'clinics', clinId), (snap) => {
      const data = snap.data();
      setSavedAddress(data?.clin_address ?? '');
      setHasSchedule(data?.clin_operatingSchedule != null);
      setLegacyHours(data?.clin_operatingHrs ?? '');
      if (!dirty.current) {
        setDraft({
          clin_name: data?.clin_name ?? '',
          clin_address: data?.clin_address ?? '',
          clin_contactNum: data?.clin_contactNum ?? '',
          clin_contactEmail: data?.clin_contactEmail ?? '',
          clin_operatingSchedule: scheduleFromDoc(data?.clin_operatingSchedule),
          clin_yearsOperating: typeof data?.clin_yearsOperating === 'number' ? String(data.clin_yearsOperating) : '',
          clin_services: Array.isArray(data?.clin_services) ? data.clin_services : [],
          clin_doctors: Array.isArray(data?.clin_doctors) ? data.clin_doctors : [],
          clin_about: data?.clin_about ?? '',
        });
      }
      setLoading(false);
    });

    return unsubscribe;
  }, [clinId]);

  function handleChange(field, value) {
    dirty.current = true;
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  function setDayHours(dayKey, hours) {
    handleChange('clin_operatingSchedule', { ...draft.clin_operatingSchedule, [dayKey]: hours });
  }

  function copyFirstOpenDayToAll() {
    const schedule = draft.clin_operatingSchedule;
    const first = DAYS.map((d) => schedule[d.key]).find(Boolean);
    if (!first) return;
    const next = {};
    DAYS.forEach(({ key }) => {
      next[key] = schedule[key] ? { ...first } : null;
    });
    handleChange('clin_operatingSchedule', next);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');

    const yearsText = draft.clin_yearsOperating.trim();
    const years = yearsText === '' ? null : Number(yearsText);
    if (years !== null && (!Number.isInteger(years) || years < 0 || years > 200)) {
      setError('Years of operation must be a whole number.');
      return;
    }

    const { clin_operatingSchedule: schedule, ...rest } = draft;
    const badDay = DAYS.find(({ key }) => {
      const day = schedule[key];
      return day && (!day.open || !day.close || day.open >= day.close);
    });
    if (badDay) {
      setError(`Check ${badDay.label}: the closing time must be later than the opening time.`);
      return;
    }

    // Leave old free-text hours alone until the clinic actually sets a schedule
    const anyOpen = DAYS.some(({ key }) => schedule[key]);
    const hoursFields =
      anyOpen || hasSchedule
        ? { clin_operatingSchedule: schedule, clin_operatingHrs: summarizeSchedule(schedule) }
        : {};

    setSaving(true);
    try {
      const addressChanged = draft.clin_address !== savedAddress;
      const coords = addressChanged ? await geocodeAddress(draft.clin_address) : null;

      await updateDoc(doc(db, 'clinics', clinId), {
        ...rest,
        ...hoursFields,
        clin_about: draft.clin_about.trim(),
        clin_yearsOperating: years,
        ...(coords || {}),
      });
      dirty.current = false;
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
    <div className="space-y-6">
    <div className="grid items-start gap-6 lg:grid-cols-2">
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Clinic profile</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        This is what patients and the administrator see for your clinic.
      </p>

      <form id="profile-form" onSubmit={handleSave} className="mt-5 space-y-4">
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

      </form>
    </section>

    <ClinicDocuments />
    </div>

    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Clinic information</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Shown to patients in the A-Eye app. Saved with the Save changes button below.
      </p>

      <div className="mt-5 space-y-4">
        <div>
          <label className="block font-sans text-xs font-medium text-ink-900">Operating hours</label>
          {!hasSchedule && legacyHours && (
            <p className="mt-1 font-sans text-xs text-slate-400">
              Currently shown to patients: “{legacyHours}”. Set your days below to replace it.
            </p>
          )}
          <div className="mt-2 space-y-2">
            {DAYS.map(({ key, label }) => {
              const day = draft.clin_operatingSchedule[key];
              return (
                <div key={key} className="flex flex-wrap items-center gap-3">
                  <label className="flex w-20 items-center gap-2 font-sans text-sm text-ink-900">
                    <input
                      type="checkbox"
                      checked={Boolean(day)}
                      onChange={(e) => setDayHours(key, e.target.checked ? { ...DEFAULT_DAY_HOURS } : null)}
                    />
                    {label}
                  </label>
                  {day ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={day.open}
                        onChange={(e) => setDayHours(key, { ...day, open: e.target.value })}
                        aria-label={`${label} opening time`}
                        className="rounded-lg border border-paper-300 bg-white px-2 py-1 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                      />
                      <span className="font-sans text-xs text-slate-600">to</span>
                      <input
                        type="time"
                        value={day.close}
                        onChange={(e) => setDayHours(key, { ...day, close: e.target.value })}
                        aria-label={`${label} closing time`}
                        className="rounded-lg border border-paper-300 bg-white px-2 py-1 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                      />
                    </div>
                  ) : (
                    <span className="font-sans text-xs text-slate-400">Closed</span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={copyFirstOpenDayToAll}
              className="rounded-lg border border-paper-300 px-3 py-1.5 font-sans text-xs font-medium text-ink-900 hover:bg-paper-100"
            >
              Copy first open day's hours to all open days
            </button>
            <span className="font-sans text-xs text-slate-600">
              {summarizeSchedule(draft.clin_operatingSchedule) || 'No open days set'}
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block font-sans text-xs font-medium text-ink-900">Years of operation</label>
            <input
              type="number"
              min="0"
              step="1"
              value={draft.clin_yearsOperating}
              onChange={(e) => handleChange('clin_yearsOperating', e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <ListEditor
          label="Services offered"
          items={draft.clin_services}
          onChange={(items) => handleChange('clin_services', items)}
          placeholder="e.g. Eye exam"
        />

        <ListEditor
          label="Doctors"
          items={draft.clin_doctors}
          onChange={(items) => handleChange('clin_doctors', items)}
          placeholder="e.g. Dr. Maria Santos"
        />

        <div>
          <label className="block font-sans text-xs font-medium text-ink-900">About the clinic</label>
          <textarea
            rows={3}
            maxLength={ABOUT_MAX}
            value={draft.clin_about}
            onChange={(e) => handleChange('clin_about', e.target.value)}
            className={inputClass}
          />
          <p className="mt-1 text-right font-sans text-xs text-slate-400">
            {draft.clin_about.length}/{ABOUT_MAX}
          </p>
        </div>
      </div>
    </section>

    <div className="flex items-center gap-3">
      <button
        type="submit"
        form="profile-form"
        disabled={saving}
        className="rounded-lg bg-ink-900 px-4 py-2 font-sans text-xs font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saved ? 'Saved!' : saving ? 'Saving…' : 'Save changes'}
      </button>
      {error && (
        <p role="alert" className="font-sans text-sm text-rust-600">{error}</p>
      )}
    </div>
    </div>
  );
}