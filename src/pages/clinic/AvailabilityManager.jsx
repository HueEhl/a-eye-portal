import { useEffect, useState } from 'react';
import { btn, card } from '../../components/ui';
import {
  doc,
  getDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  deleteField,
  collection,
  query,
  where,
  onSnapshot,
} from 'firebase/firestore';
import { db } from '../../firebase';
import { useClinicId } from '../../hooks/useClinicId';
import { formatDateString, todayDateString, isPastDateString } from '../../utils/formatDate';

const DEFAULT_SLOTS = 10;

// Same day keys the Profile page saves in clin_operatingSchedule (getDay(): 0 = Sunday)
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

// Weekday of a "YYYY-MM-DD" string, read in local time
function weekdayOf(dateString) {
  const [y, m, d] = dateString.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

function isOpenOn(schedule, dateString) {
  const day = schedule?.[DAY_KEYS[weekdayOf(dateString)]];
  return Boolean(day && day.open && day.close);
}

export default function AvailabilityManager() {
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();

  const [dates, setDates] = useState([]);
  const [slotCapacity, setSlotCapacity] = useState({});
  const [bookedCounts, setBookedCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [newDate, setNewDate] = useState('');
  const [newSlots, setNewSlots] = useState(DEFAULT_SLOTS);
  const [savingDate, setSavingDate] = useState(null);
  const [editingDate, setEditingDate] = useState(null);
  const [editSlots, setEditSlots] = useState('');
  const [error, setError] = useState('');
  const [schedule, setSchedule] = useState(null); // clin_operatingSchedule, null if never set

  useEffect(() => {
    if (!clinId) return;

    async function loadClinic() {
      try {
        const clinicRef = doc(db, 'clinics', clinId);
        const clinicSnap = await getDoc(clinicRef);

        if (clinicSnap.exists()) {
          const data = clinicSnap.data();
          const list = data.clin_availDates ?? [];
          setDates([...list].sort());
          setSlotCapacity(data.clin_slotCapacity ?? {});
          setSchedule(data.clin_operatingSchedule ?? null);
        } else {
          setError('This account isn’t linked to a clinic yet. Please contact A-Eye.');
        }
      } catch (err) {
        console.error(err);
        setError('We couldn’t load your open dates. Please refresh the page.');
      } finally {
        setLoading(false);
      }
    }

    loadClinic();
  }, [clinId]);

  useEffect(() => {
    if (!clinId) return;

    const appointmentsQuery = query(collection(db, 'appointments'), where('clin_id', '==', clinId));

    const unsubscribe = onSnapshot(appointmentsQuery, (snapshot) => {
      const counts = {};
      snapshot.docs.forEach((d) => {
        const appt = d.data();
        if (appt.appt_status === 'cancelled') return;
        counts[appt.appt_date] = (counts[appt.appt_date] ?? 0) + 1;
      });
      setBookedCounts(counts);
    });

    return unsubscribe;
  }, [clinId]);

  async function handleAddDate(e) {
    e.preventDefault();
    setError('');

    if (!newDate) return;

    if (dates.includes(newDate)) {
      setError('That date is already on your list.');
      return;
    }

    if (schedule && !isOpenOn(schedule, newDate)) {
      setError(
        `Your clinic is closed on ${DAY_NAMES[weekdayOf(newDate)]}. Pick another date, or first change your opening hours in Clinic Profile.`
      );
      return;
    }

    const slots = Number(newSlots);
    if (!slots || slots < 1) {
      setError('Please type how many patients you can take (1 or more).');
      return;
    }

    setSavingDate(newDate);
    try {
      const clinicRef = doc(db, 'clinics', clinId);
      await updateDoc(clinicRef, {
        clin_availDates: arrayUnion(newDate),
        [`clin_slotCapacity.${newDate}`]: slots,
      });
      setDates((prev) => [...prev, newDate].sort());
      setSlotCapacity((prev) => ({ ...prev, [newDate]: slots }));
      setNewDate('');
      setNewSlots(DEFAULT_SLOTS);
    } catch (err) {
      console.error(err);
      setError('We couldn’t add that date. Please try again.');
    } finally {
      setSavingDate(null);
    }
  }

  async function handleRemoveDate(dateStr) {
    setError('');
    setSavingDate(dateStr);
    try {
      const clinicRef = doc(db, 'clinics', clinId);
      await updateDoc(clinicRef, {
        clin_availDates: arrayRemove(dateStr),
        [`clin_slotCapacity.${dateStr}`]: deleteField(),
      });
      setDates((prev) => prev.filter((d) => d !== dateStr));
      setSlotCapacity((prev) => {
        const next = { ...prev };
        delete next[dateStr];
        return next;
      });
    } catch (err) {
      console.error(err);
      setError('We couldn’t remove that date. Please try again.');
    } finally {
      setSavingDate(null);
    }
  }

  function startEditingSlots(dateStr) {
    setEditingDate(dateStr);
    setEditSlots(String(slotCapacity[dateStr] ?? DEFAULT_SLOTS));
  }

  async function handleSaveSlots(dateStr) {
    const slots = Number(editSlots);
    if (!slots || slots < 1) {
      setError('Please type how many patients you can take (1 or more).');
      return;
    }

    setSavingDate(dateStr);
    setError('');
    try {
      const clinicRef = doc(db, 'clinics', clinId);
      await updateDoc(clinicRef, {
        [`clin_slotCapacity.${dateStr}`]: slots,
      });
      setSlotCapacity((prev) => ({ ...prev, [dateStr]: slots }));
      setEditingDate(null);
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that number. Please try again.');
    } finally {
      setSavingDate(null);
    }
  }

  if (loadingClinId || (loading && clinId)) {
    return (
      <section className={card}>
        <p className="font-sans text-sm text-slate-600">Loading…</p>
      </section>
    );
  }

  if (clinIdError) {
    return (
      <section className={card}>
        <p role="alert" className="font-sans text-sm text-rust-600">{clinIdError}</p>
      </section>
    );
  }

  return (
    <section className={card}>
      <h3 className="font-display text-lg text-ink-900">Open dates</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Add the dates your clinic can take walk-in patients. Patients can book
        these dates in the A-Eye app right away.
      </p>

      <form onSubmit={handleAddDate} className="mt-5 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="newDate" className="block font-sans text-xs font-medium text-ink-900">
            Add a date
          </label>
          <input
            id="newDate"
            type="date"
            min={todayDateString()}
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="mt-1 rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
          />
        </div>
        <div>
          <label htmlFor="newSlots" className="block font-sans text-xs font-medium text-ink-900">
            Patients per day
          </label>
          <input
            id="newSlots"
            type="number"
            min="1"
            value={newSlots}
            onChange={(e) => setNewSlots(e.target.value)}
            className="mt-1 w-28 rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
          />
        </div>
        <button
          type="submit"
          disabled={!newDate || savingDate === newDate}
          className="rounded-lg bg-ink-900 px-4 py-2 font-sans text-sm font-semibold text-paper-100 transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Add
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-3 font-sans text-sm text-rust-600">
          {error}
        </p>
      )}

      <div className="mt-5">
        {dates.length === 0 ? (
          <p className="font-sans text-sm text-slate-600">
            You haven't added any open dates yet. Add one above so patients can book.
          </p>
        ) : (
          <ul className="space-y-2">
            {dates.map((d) => {
              const past = isPastDateString(d);
              const capacity = slotCapacity[d] ?? DEFAULT_SLOTS;
              const booked = bookedCounts[d] ?? 0;
              const full = booked >= capacity;
              const isEditing = editingDate === d;

              return (
                <li
                  key={d}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 font-sans text-sm ${
                    past
                      ? 'border-paper-300 bg-paper-200 text-slate-400'
                      : full
                      ? 'border-rust-500/30 bg-rust-500/10 text-rust-600'
                      : 'border-sage-500/30 bg-sage-500/10 text-sage-600'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {formatDateString(d)}
                    {past && <span className="text-xs">(already passed)</span>}
                    {!past && full && <span className="text-xs font-semibold">(fully booked)</span>}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    {isEditing ? (
                      <>
                        <label className="flex items-center gap-2 font-sans text-xs text-ink-900">
                          Patients per day
                          <input
                            type="number"
                            min="1"
                            value={editSlots}
                            onChange={(e) => setEditSlots(e.target.value)}
                            className="w-16 rounded-lg border border-paper-300 bg-white px-2 py-1.5 font-sans text-xs text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSaveSlots(d)}
                          disabled={savingDate === d}
                          className={btn.primary}
                        >
                          Save
                        </button>
                        <button type="button" onClick={() => setEditingDate(null)} className={btn.secondary}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="mr-1 font-sans text-xs font-medium">
                          {booked} of {capacity} spots booked
                        </span>
                        {!past && (
                          <button type="button" onClick={() => startEditingSlots(d)} className={btn.secondary}>
                            Change number
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveDate(d)}
                      disabled={savingDate === d}
                      aria-label={`Remove ${formatDateString(d)}`}
                      className={btn.dangerQuiet}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}