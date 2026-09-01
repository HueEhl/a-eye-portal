// src/pages/clinic/AvailabilityManager.jsx
//
// Lets the clinic publish which dates they're open for walk-in
// screenings, and how many slots each date has. Writes to
// clinics/{clin_id}.clin_availDates (the mobile app reads this same
// array to show a user which dates they can pick) and the new
// clin_slotCapacity map (date string -> max slots).
//
// clin_id comes from users/{uid}.clin_id (see src/hooks/useClinicId.js)
// rather than assuming the clinic doc ID equals the login UID — this
// lets a clinic profile exist (as a pending application) before any
// login account does.
//
// SLOT CAPACITY — new, not in your manuscript yet. clin_slotCapacity is
// a map: { "2026-08-24": 10, ... }. "Booked" count for each date is
// computed live from this clinic's real appointments (excluding
// cancelled ones, since a cancelled slot should free back up).
//
// IMPORTANT: this screen only tracks and DISPLAYS capacity — it cannot
// by itself stop a patient from booking past it. The mobile app's
// booking flow needs to check remaining slots before creating an
// appointment; that enforcement isn't built yet and isn't something
// this file can do on its own.
//
// ASSUMPTION: clin_availDates holds plain "YYYY-MM-DD" strings rather
// than Firestore Timestamps — confirmed correct, matches the
// manuscript's DATE type for appt_date and the same pattern here.

import { useEffect, useState } from 'react';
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

export default function AvailabilityManager() {
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();

  const [dates, setDates] = useState([]);
  const [slotCapacity, setSlotCapacity] = useState({}); // date -> max slots
  const [bookedCounts, setBookedCounts] = useState({}); // date -> count of active appointments
  const [loading, setLoading] = useState(true);
  const [newDate, setNewDate] = useState('');
  const [newSlots, setNewSlots] = useState(DEFAULT_SLOTS);
  const [savingDate, setSavingDate] = useState(null); // which date is mid-request, for disabling its button
  const [editingDate, setEditingDate] = useState(null); // date whose capacity is being edited inline
  const [editSlots, setEditSlots] = useState('');
  const [error, setError] = useState('');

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
        } else {
          setError('No clinic profile found for this account. Contact your administrator.');
        }
      } catch (err) {
        console.error(err);
        setError('Could not load your availability. Try refreshing the page.');
      } finally {
        setLoading(false);
      }
    }

    loadClinic();
  }, [clinId]);

  // Live count of how many active (non-cancelled) appointments exist
  // per date, so "booked / capacity" stays accurate as bookings come
  // in from the mobile app.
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

    const slots = Number(newSlots);
    if (!slots || slots < 1) {
      setError('Enter a number of slots (1 or more).');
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
      setError('Could not add that date. Try again.');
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
      setError('Could not remove that date. Try again.');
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
      setError('Enter a number of slots (1 or more).');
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
      setError('Could not update slots. Try again.');
    } finally {
      setSavingDate(null);
    }
  }

  if (loadingClinId || (loading && clinId)) {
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
    <section className="rounded-xl border border-paper-300 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
      <h3 className="font-display text-lg text-ink-900">Open dates</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Dates you add here become instantly bookable by patients in the
        mobile app — there's no approval step on their end.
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
            Slots
          </label>
          <input
            id="newSlots"
            type="number"
            min="1"
            value={newSlots}
            onChange={(e) => setNewSlots(e.target.value)}
            className="mt-1 w-20 rounded-lg border border-paper-300 bg-white px-3 py-2 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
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
            No open dates published yet. Add one above to start accepting walk-ins.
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
                    {past && <span className="text-xs">(past)</span>}
                    {!past && full && <span className="text-xs font-semibold">(full)</span>}
                  </span>

                  <div className="flex items-center gap-3">
                    {isEditing ? (
                      <>
                        <input
                          type="number"
                          min="1"
                          value={editSlots}
                          onChange={(e) => setEditSlots(e.target.value)}
                          className="w-16 rounded-lg border border-paper-300 bg-white px-2 py-1 font-sans text-xs text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveSlots(d)}
                          disabled={savingDate === d}
                          className="font-sans text-xs font-semibold text-ink-900 underline"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDate(null)}
                          className="font-sans text-xs text-slate-400 underline"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="font-sans text-xs">
                          {booked}/{capacity} booked
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditingSlots(d)}
                          className="font-sans text-xs font-medium underline opacity-70 hover:opacity-100"
                        >
                          Edit
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveDate(d)}
                      disabled={savingDate === d}
                      aria-label={`Remove ${formatDateString(d)}`}
                      className="text-slate-400 hover:text-rust-600 disabled:opacity-50"
                    >
                      ×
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