import { useEffect, useState } from 'react';
import { badge, banner, btn, btnSmall, card, empty, input, label, text } from '../../components/ui';
import PageTitle from '../../components/PageTitle';
import { SkeletonRows } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';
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
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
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
  const showToast = useToast();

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
      showToast('Date added');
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
      showToast('Date removed');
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
      showToast('Number saved');
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that number. Please try again.');
    } finally {
      setSavingDate(null);
    }
  }

  const title = (
    <PageTitle
      title="Open dates"
      description="Add the dates your clinic can take walk-in patients. Patients can book these dates in the A-Eye app right away."
    />
  );

  if (loadingClinId || (loading && clinId)) {
    return (
      <div>
        {title}
        <SkeletonRows count={3} />
      </div>
    );
  }

  if (clinIdError) {
    return (
      <div>
        {title}
        <p role="alert" className={banner.error}>{clinIdError}</p>
      </div>
    );
  }

  return (
    <div>
      {title}

      <section className={card}>
        <h3 className={text.sectionTitle}>Add a date</h3>
        <form onSubmit={handleAddDate} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="newDate" className={label}>
              Date
            </label>
            <input
              id="newDate"
              type="date"
              min={todayDateString()}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className={`${input} w-auto`}
            />
          </div>
          <div>
            <label htmlFor="newSlots" className={label}>
              Patients per day
            </label>
            <input
              id="newSlots"
              type="number"
              min="1"
              value={newSlots}
              onChange={(e) => setNewSlots(e.target.value)}
              className={`${input} w-32`}
            />
          </div>
          <button type="submit" disabled={!newDate || savingDate === newDate} className={btn.primary}>
            Add date
          </button>
        </form>

        {error && (
          <p role="alert" className={`mt-4 ${banner.error}`}>
            {error}
          </p>
        )}
      </section>

      <div className="mt-6">
        {dates.length === 0 ? (
          <p className={empty}>
            You haven't added any open dates yet. Add one above so patients can book.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {dates.map((d, i) => {
              const past = isPastDateString(d);
              const capacity = slotCapacity[d] ?? DEFAULT_SLOTS;
              const booked = bookedCounts[d] ?? 0;
              const full = booked >= capacity;
              const left = Math.max(0, capacity - booked);
              const isEditing = editingDate === d;
              const [, , dayNum] = d.split('-').map(Number);

              return (
                <li
                  key={d}
                  style={{ '--i': i }}
                  className={`aeye-rise relative flex flex-col overflow-hidden rounded-3xl border p-5 ${
                    past
                      ? 'border-hairline bg-glass opacity-60'
                      : full
                      ? 'border-sunshine bg-glass'
                      : "border-sunshine/40 bg-sunshine-tint after:pointer-events-none after:absolute after:-right-3.5 after:-top-3.5 after:size-10 after:rounded-full after:bg-sunshine after:content-['']"
                  }`}
                >
                  <p className={`pr-8 ${text.caption}`}>{WEEKDAY_SHORT[weekdayOf(d)]}</p>
                  <p className="pr-8 font-sans text-[1.75rem] font-bold leading-tight tabular-nums text-ink">{dayNum}</p>
                  <p className={text.sub}>{formatDateString(d)}</p>

                  <div className="mt-3">
                    {past ? (
                      <span className={badge('neutral')}>Already passed</span>
                    ) : full ? (
                      <span className={badge('sunshine')}>Fully booked</span>
                    ) : (
                      <p className={`tabular-nums ${text.headline}`}>
                        {left} of {capacity} spots left
                      </p>
                    )}
                    <p className={`mt-1 tabular-nums ${text.caption}`}>{booked} booked</p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {isEditing ? (
                      <>
                        <label className="flex items-center gap-2 font-sans text-sm font-medium text-ink">
                          Patients per day
                          <input
                            type="number"
                            min="1"
                            value={editSlots}
                            onChange={(e) => setEditSlots(e.target.value)}
                            className={`${input} w-24`}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSaveSlots(d)}
                          disabled={savingDate === d}
                          className={`${btn.primary} ${btnSmall}`}
                        >
                          Save
                        </button>
                        <button type="button" onClick={() => setEditingDate(null)} className={`${btn.secondary} ${btnSmall}`}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      !past && (
                        <button type="button" onClick={() => startEditingSlots(d)} className={`${btn.secondary} ${btnSmall}`}>
                          Change number
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveDate(d)}
                      disabled={savingDate === d}
                      aria-label={`Remove ${formatDateString(d)}`}
                      className={`${btn.dangerQuiet} ${btnSmall}`}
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
    </div>
  );
}
