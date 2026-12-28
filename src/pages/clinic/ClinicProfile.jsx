import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useClinicId } from '../../hooks/useClinicId';
import { geocodeAddress } from '../../utils/geocode';
import ClinicDocuments from './ClinicDocuments';
import { getMissingProfileItems } from '../../utils/clinicProfile';
import { btn, input, label, card, hero, text, banner } from '../../components/ui';
import PageTitle from '../../components/PageTitle';
import Burst from '../../components/Burst';
import { SkeletonRows } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';

const ABOUT_MAX = 500;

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

export default function ClinicProfile() {
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();

  const [draft, setDraft] = useState({
    clin_name: '',
    clin_address: '',
    clin_contactNum: '',
    clin_contactEmail: '',
    clin_operatingSchedule: scheduleFromDoc(null),
    clin_yearsOperating: '',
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
  const [savedName, setSavedName] = useState(''); // for the welcome strip, so it doesn't change while typing
  const wasIncomplete = useRef(false); // the saved profile still misses something
  const [burst, setBurst] = useState(0);
  const showToast = useToast();

  useEffect(() => {
    if (!clinId) return;

    const unsubscribe = onSnapshot(doc(db, 'clinics', clinId), (snap) => {
      const data = snap.data();
      setSavedAddress(data?.clin_address ?? '');
      setSavedName(data?.clin_name ?? '');
      wasIncomplete.current = snap.exists() && getMissingProfileItems(data).length > 0;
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
      setError('Years open must be a whole number, like 5.');
      return;
    }

    const { clin_operatingSchedule: schedule, ...rest } = draft;
    const badDay = DAYS.find(({ key }) => {
      const day = schedule[key];
      return day && (!day.open || !day.close || day.open >= day.close);
    });
    if (badDay) {
      setError(`Please check ${badDay.label}: the closing time must be later than the opening time.`);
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
      const firstTimeComplete =
        wasIncomplete.current &&
        getMissingProfileItems({ ...rest, ...hoursFields, clin_operatingSchedule: anyOpen ? schedule : null }).length === 0;
      if (firstTimeComplete) {
        setBurst((n) => n + 1);
        showToast('Profile finished. All pages are open now.');
      } else {
        showToast('Changes saved');
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      console.error(err);
      setError('We couldn’t save your changes. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (loadingClinId || loading) {
    return (
      <div>
        <PageTitle title="Clinic profile" />
        <SkeletonRows count={3} />
      </div>
    );
  }

  if (clinIdError) {
    return (
      <div>
        <PageTitle title="Clinic profile" />
        <p role="alert" className={banner.error}>{clinIdError}</p>
      </div>
    );
  }

  const fieldLabel = label;

  return (
    <div className="space-y-6">
    <div className={hero}>
      <p className="relative font-sans text-sm font-medium text-white/80">Clinic profile</p>
      <h2 className="relative mt-1 font-sans text-2xl font-bold leading-tight sm:text-[1.75rem]">
        Welcome{savedName ? `, ${savedName}` : ''}
      </h2>
      <p className="relative mt-2 max-w-prose font-sans text-base text-white/90">
        Patients and A-Eye admins see these details about your clinic.
      </p>
    </div>

    <div className="grid items-start gap-6 lg:grid-cols-2">
    <section className={card}>
      <h3 className={text.sectionTitle}>Contact details</h3>

      <form id="profile-form" onSubmit={handleSave} className="mt-5 space-y-5">
        <div>
          <label htmlFor="clin_name" className={fieldLabel}>Clinic name</label>
          <input
            id="clin_name"
            type="text"
            value={draft.clin_name}
            onChange={(e) => handleChange('clin_name', e.target.value)}
            className={input}
          />
        </div>

        <div>
          <label htmlFor="clin_address" className={fieldLabel}>Address</label>
          <input
            id="clin_address"
            type="text"
            value={draft.clin_address}
            onChange={(e) => handleChange('clin_address', e.target.value)}
            className={input}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="clin_contactNum" className={fieldLabel}>Contact number</label>
            <input
              id="clin_contactNum"
              type="tel"
              value={draft.clin_contactNum}
              onChange={(e) => handleChange('clin_contactNum', e.target.value)}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="clin_contactEmail" className={fieldLabel}>Email (you also use this to log in)</label>
            <input
              id="clin_contactEmail"
              type="email"
              value={draft.clin_contactEmail}
              readOnly
              aria-describedby="email-note"
              className={`${input} cursor-not-allowed text-ink-2`}
            />
            <p id="email-note" className={`mt-1.5 ${text.caption}`}>
              To change it, please contact A-Eye.
            </p>
          </div>
        </div>

      </form>
    </section>

    <ClinicDocuments />
    </div>

    <section className={card}>
      <h3 className={text.sectionTitle}>Clinic information</h3>
      <p className={`mt-1 ${text.sub}`}>
        Patients see this in the A-Eye app. Click Save changes at the bottom to save it.
      </p>

      <div className="mt-5 space-y-6">
        <fieldset>
          <legend className={fieldLabel}>Opening hours</legend>
          {!hasSchedule && legacyHours && (
            <p className={`mb-2 ${text.caption}`}>
              Patients now see: “{legacyHours}”. Set your days below to replace it.
            </p>
          )}
          <div className="divide-y divide-separator rounded-2xl border border-hairline bg-white/60">
            {DAYS.map(({ key, label: dayLabel }) => {
              const day = draft.clin_operatingSchedule[key];
              return (
                <div key={key} className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-2">
                  <label className="flex min-h-11 w-24 cursor-pointer items-center gap-2.5 font-sans text-base font-semibold text-ink">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={Boolean(day)}
                      onChange={(e) => setDayHours(key, e.target.checked ? { ...DEFAULT_DAY_HOURS } : null)}
                    />
                    {dayLabel}
                  </label>
                  {day ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="time"
                        value={day.open}
                        onChange={(e) => setDayHours(key, { ...day, open: e.target.value })}
                        aria-label={`${dayLabel} opening time`}
                        className={`${input} w-auto`}
                      />
                      <span className={text.sub}>to</span>
                      <input
                        type="time"
                        value={day.close}
                        onChange={(e) => setDayHours(key, { ...day, close: e.target.value })}
                        aria-label={`${dayLabel} closing time`}
                        className={`${input} w-auto`}
                      />
                    </div>
                  ) : (
                    <span className={text.sub}>Closed</span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={copyFirstOpenDayToAll}
              className={btn.secondary}
            >
              Use the first day's hours for all open days
            </button>
            <span className={text.sub}>
              {summarizeSchedule(draft.clin_operatingSchedule) || 'No open days set'}
            </span>
          </div>
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="clin_yearsOperating" className={fieldLabel}>Years open</label>
            <input
              id="clin_yearsOperating"
              type="number"
              min="0"
              step="1"
              value={draft.clin_yearsOperating}
              onChange={(e) => handleChange('clin_yearsOperating', e.target.value)}
              className={input}
            />
          </div>
        </div>

        <div>
          <label htmlFor="clin_about" className={fieldLabel}>About the clinic</label>
          <textarea
            id="clin_about"
            rows={4}
            maxLength={ABOUT_MAX}
            value={draft.clin_about}
            onChange={(e) => handleChange('clin_about', e.target.value)}
            className={input}
          />
          <p className={`mt-1 text-right tabular-nums ${text.caption}`}>
            {draft.clin_about.length}/{ABOUT_MAX}
          </p>
        </div>
      </div>
    </section>

    {/* Stays at the bottom of the screen while scrolling, so Save is always within reach */}
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-3xl border border-hairline bg-glass-strong px-4 py-3 shadow-glass">
      <span className="relative">
        <button type="submit" form="profile-form" disabled={saving} className={btn.primary}>
          {saved ? 'Saved!' : saving ? 'Saving…' : 'Save changes'}
        </button>
        <Burst trigger={burst} />
      </span>
      {error ? (
        <p role="alert" className="font-sans text-[0.9375rem] font-medium text-urgent-text">{error}</p>
      ) : (
        <p className={text.caption}>Saves everything on this page.</p>
      )}
    </div>
    </div>
  );
}
