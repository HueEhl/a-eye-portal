import { useEffect, useRef, useState } from 'react';
import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useClinicId } from '../../hooks/useClinicId';
import { btn, input, card, tabList, tab } from '../../components/ui';
import { formatTimestamp, formatDateString, todayDateString } from '../../utils/formatDate';
import { urgencyLabel, urgencyBadgeClass } from '../../utils/urgency';
import { formatPhMobile, telHref } from '../../utils/phone';

const STATUS_META = [
  { value: 'booked', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'no-show', label: 'No-show' },
  { value: 'cancelled', label: 'Cancelled' },
];

const STATUS_STYLES = {
  booked: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
  completed: 'bg-sage-500/10 text-sage-600 border-sage-500/30',
  'no-show': 'bg-rust-500/10 text-rust-600 border-rust-500/30',
  cancelled: 'bg-paper-300 text-slate-600 border-paper-300',
};

function labelFor(value) {
  return STATUS_META.find((s) => s.value === value)?.label || value;
}

const MISSING = '—';

// The prediction server stores confidence as 0–1 (e.g. 0.87). Values above 1 are
// treated as already being a percentage, in case any older records were saved that way.
function formatConfidence(value) {
  if (typeof value !== 'number') return MISSING;
  return `${Math.round(value <= 1 ? value * 100 : value)}%`;
}

const SCAN_PHOTO_BASE_URL = 'https://ayxnueaertbnjlzahypk.supabase.co/storage/v1/object/public/app_images/';

function scanPhotoUrl(imgPath) {
  return SCAN_PHOTO_BASE_URL + imgPath.split('/').map(encodeURIComponent).join('/');
}

function patientFromUserDoc(data) {
  const joined = [data?.usr_firstName, data?.usr_lastName].filter(Boolean).join(' ');
  return {
    name: data?.usr_fullName || joined || MISSING,
    age: typeof data?.usr_age === 'number' ? data.usr_age : MISSING,
    sex: data?.usr_sex || MISSING,
    email: data?.usr_email || '',
    mobile: formatPhMobile(data?.usr_contactNum),
  };
}

export default function AppointmentsList() {
  const { clinId, loading: loadingClinId, error: clinIdError } = useClinicId();

  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState({});
  const requestedPatientIds = useRef(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('booked');
  const [updatingId, setUpdatingId] = useState(null);
  const [expandedApptId, setExpandedApptId] = useState(null);
  const [screeningCache, setScreeningCache] = useState({});
  const [search, setSearch] = useState('');
  const [newestFirst, setNewestFirst] = useState(false);

  useEffect(() => {
    if (!clinId) return;

    const appointmentsQuery = query(
      collection(db, 'appointments'),
      where('clin_id', '==', clinId),
      orderBy('appt_date', 'asc')
    );

    const unsubscribe = onSnapshot(
      appointmentsQuery,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setAppointments(rows);
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('Could not load appointments.');
        setLoading(false);
      }
    );

    return unsubscribe;
  }, [clinId]);

  useEffect(() => {
    const missingIds = [...new Set(appointments.map((a) => a.usr_id))].filter(
      (id) => id && !requestedPatientIds.current.has(id)
    );

    missingIds.forEach(async (usrId) => {
      requestedPatientIds.current.add(usrId);
      try {
        const userSnap = await getDoc(doc(db, 'users', usrId));
        setPatients((prev) => ({ ...prev, [usrId]: patientFromUserDoc(userSnap.data()) }));
      } catch (err) {
        console.error(err);
        setPatients((prev) => ({ ...prev, [usrId]: patientFromUserDoc(null) }));
      }
    });
  }, [appointments]);

  async function handleSetStatus(appointmentId, status) {
    if (status === 'no-show') {
      const ok = window.confirm(
        'Mark this appointment as a no-show? The patient will be asked to confirm they did not attend.'
      );
      if (!ok) return;
    }

    setUpdatingId(appointmentId);
    setError('');
    try {
      await updateDoc(doc(db, 'appointments', appointmentId), {
        appt_status: status,
        // When it was marked; Billing counts the 7-day payment due date from this
        updatedAt: serverTimestamp(),
        // The patient app uses this to ask the patient whether they really missed it
        ...(status === 'no-show' ? { appt_noShowAt: serverTimestamp() } : {}),
      });
    } catch (err) {
      console.error(err);
      setError('Could not update that appointment. Try again.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function toggleScreening(appt) {
    const apptId = appt.id;

    if (expandedApptId === apptId) {
      setExpandedApptId(null);
      return;
    }
    setExpandedApptId(apptId);

    if (screeningCache[apptId]) return;

    if (!appt.scr_id) {
      setScreeningCache((prev) => ({ ...prev, [apptId]: 'not-linked' }));
      return;
    }

    setScreeningCache((prev) => ({ ...prev, [apptId]: 'loading' }));
    try {
      const screeningSnap = await getDoc(doc(db, 'screenings', appt.scr_id));
      if (!screeningSnap.exists()) {
        setScreeningCache((prev) => ({ ...prev, [apptId]: 'not-linked' }));
        return;
      }
      const screening = screeningSnap.data();

      let condition = null;
      if (screening.scr_condition) {
        const condSnap = await getDoc(doc(db, 'conditions', screening.scr_condition));
        if (condSnap.exists()) condition = condSnap.data();
      }

      // Photo is shown only if the patient shared this image with this clinic.
      // A permission error (not shared, per Firestore rules) also means "no photo".
      let photoUrl = null;
      const noPhoto = (reason) => {
        if (import.meta.env.DEV) console.warn(`[scan photo] appt ${apptId}: ${reason}`);
      };
      if (!screening.img_id) {
        noPhoto(`screening ${appt.scr_id} has no img_id`);
      } else {
        try {
          const imgSnap = await getDoc(doc(db, 'images', screening.img_id));
          const img = imgSnap.data();
          const sharedWith = Array.isArray(img?.img_sharedWith) ? img.img_sharedWith : [];
          if (!imgSnap.exists()) {
            noPhoto(`images/${screening.img_id} does not exist`);
          } else if (!sharedWith.includes(clinId)) {
            noPhoto(
              `clinic ${clinId} not in images/${screening.img_id}.img_sharedWith ` +
                `(raw value: ${JSON.stringify(img.img_sharedWith)}, type: ${Array.isArray(img.img_sharedWith) ? 'array' : typeof img.img_sharedWith}; ` +
                `fields on doc: ${Object.keys(img).join(', ')})`
            );
          } else if (!img.img_path) {
            noPhoto(`images/${screening.img_id} has no img_path`);
          } else {
            photoUrl = scanPhotoUrl(img.img_path);
          }
        } catch (err) {
          if (err?.code === 'permission-denied') {
            noPhoto(`permission denied on images/${screening.img_id} (rule not published, or clinic ${clinId} not in img_sharedWith)`);
          } else {
            console.error(err);
          }
        }
      }

      setScreeningCache((prev) => ({
        ...prev,
        [apptId]: { screening, condition, photoUrl },
      }));
    } catch (err) {
      console.error(err);
      setScreeningCache((prev) => ({ ...prev, [apptId]: 'error' }));
    }
  }

  // Display only: narrows and orders what's already loaded, no extra reads
  const searchTerm = search.trim().toLowerCase();
  const inTabList = appointments.filter((a) => (a.appt_status || 'booked') === activeTab);
  const matched = searchTerm
    ? inTabList.filter((a) => (patients[a.usr_id]?.name || '').toLowerCase().includes(searchTerm))
    : inTabList;
  const visible = newestFirst ? [...matched].reverse() : matched;

  if (loadingClinId) {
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
      <h3 className="font-display text-lg text-ink-900">Appointments</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Mark each appointment's outcome after the visit. A doctor is
        assigned informally at check-in — this list doesn't track that.
      </p>

      <div className={tabList} role="tablist">
        {STATUS_META.map(({ value, label }) => {
          const count = appointments.filter((a) => (a.appt_status || 'booked') === value).length;
          return (
            <button
              key={value}
              role="tab"
              aria-selected={activeTab === value}
              onClick={() => setActiveTab(value)}
              className={tab(activeTab === value)}
            >
              {label} <span className="text-xs">({count})</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <label htmlFor="apptSearch" className="sr-only">Search patient name</label>
          <input
            id="apptSearch"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient name…"
            className={`${input} pr-9`}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1.5 font-sans text-sm text-slate-400 hover:text-ink-900"
            >
              ×
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setNewestFirst((v) => !v)}
          title="Change the order of the list"
          className={`${btn.secondary} self-start sm:self-auto`}
        >
          {newestFirst ? 'Newest first ↓' : 'Oldest first ↑'}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 font-sans text-sm text-rust-600">
          {error}
        </p>
      )}

      <div className="mt-4 space-y-3">
        {loading ? (
          <p className="font-sans text-sm text-slate-600">Loading…</p>
        ) : visible.length === 0 ? (
          <p className="font-sans text-sm text-slate-600">
            {searchTerm
              ? `No ${labelFor(activeTab).toLowerCase()} appointments match "${search.trim()}".`
              : activeTab === 'booked'
              ? 'No upcoming appointments. Once a patient books an open date, it shows up here.'
              : `No ${labelFor(activeTab).toLowerCase()} appointments.`}
          </p>
        ) : (
          visible.map((appt) => {
            const cacheEntry = screeningCache[appt.id];
            const isExpanded = expandedApptId === appt.id;
            const patient = patients[appt.usr_id];

            return (
              <div key={appt.id} className="rounded-lg border border-paper-300 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-sans text-sm font-semibold text-ink-900">
                      {patient ? patient.name : appt.usr_id ? 'Loading…' : MISSING}
                    </p>
                    <p className="font-sans text-xs text-slate-600">
                      Age: {patient?.age ?? MISSING} · Sex: {patient?.sex ?? MISSING}
                    </p>
                    <p className="font-sans text-xs text-slate-600">
                      Mobile:{' '}
                      {patient?.mobile ? (
                        <a href={telHref(patient.mobile)} className="text-ink-900 underline hover:no-underline">
                          {patient.mobile}
                        </a>
                      ) : (
                        'No mobile number'
                      )}
                    </p>
                    <p className="font-sans text-xs text-slate-600">
                      Email:{' '}
                      {patient?.email ? (
                        <a href={`mailto:${patient.email}`} className="text-ink-900 underline hover:no-underline">
                          {patient.email}
                        </a>
                      ) : (
                        MISSING
                      )}
                    </p>
                    <p className="font-sans text-xs text-slate-600">
                      {formatDateString(appt.appt_date)}
                    </p>
                  </div>

                  {activeTab === 'booked' ? (
                    // An outcome can only be marked on or after the appointment date
                    appt.appt_date && appt.appt_date > todayDateString() ? (
                      <p className="font-sans text-xs text-slate-400 sm:text-right">
                        You can mark the outcome on {formatDateString(appt.appt_date)}.
                      </p>
                    ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleSetStatus(appt.id, 'completed')}
                        disabled={updatingId === appt.id}
                        className={btn.approve}
                      >
                        Completed
                      </button>
                      <button
                        onClick={() => handleSetStatus(appt.id, 'no-show')}
                        disabled={updatingId === appt.id}
                        className={btn.danger}
                      >
                        No-show
                      </button>
                    </div>
                    )
                  ) : (
                    <div className="flex flex-col items-start gap-1 sm:items-end">
                      <span
                        className={`w-fit rounded-full border px-3 py-1 font-sans text-xs font-semibold ${STATUS_STYLES[appt.appt_status]}`}
                      >
                        {labelFor(appt.appt_status)}
                      </span>
                      {appt.appt_status === 'no-show' && appt.appt_disputed === true && (
                        <span className="font-sans text-xs text-amber-600">
                          {appt.appt_disputeResolved === true
                            ? 'Reviewed by A-Eye: patient did not attend'
                            : 'Patient says they attended — under review by A-Eye'}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => toggleScreening(appt)}
                  aria-expanded={isExpanded}
                  className={`${btn.secondary} mt-3`}
                >
                  {isExpanded ? '▾ Hide screening result' : '▸ View screening result'}
                </button>

                {isExpanded && (
                  <div className="mt-3 rounded-lg bg-paper-200 p-4">
                    {cacheEntry === 'loading' && (
                      <p className="font-sans text-sm text-slate-600">Loading…</p>
                    )}
                    {cacheEntry === 'not-linked' && (
                      <p className="font-sans text-sm text-slate-600">
                        No screening result is linked to this appointment yet.
                      </p>
                    )}
                    {cacheEntry === 'error' && (
                      <p role="alert" className="font-sans text-sm text-rust-600">
                        Could not load the screening result.
                      </p>
                    )}
                    {cacheEntry && typeof cacheEntry === 'object' && (
                      <div className="space-y-2">
                        {cacheEntry.photoUrl ? (
                          <a href={cacheEntry.photoUrl} target="_blank" rel="noreferrer" className="block w-fit">
                            <img
                              src={cacheEntry.photoUrl}
                              alt="Eye scan shared by the patient"
                              className="h-40 w-auto rounded-lg border border-paper-300 object-cover transition hover:shadow-md"
                            />
                          </a>
                        ) : (
                          <p className="font-sans text-xs text-slate-400">No photo shared</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-sans text-sm font-semibold text-ink-900">
                            {cacheEntry.condition?.cond_name || cacheEntry.screening.scr_condition}
                          </span>
                          {cacheEntry.screening.scr_urgencyLevel && (
                            <span
                              title={`Urgency: ${urgencyLabel(cacheEntry.screening.scr_urgencyLevel)}`}
                              className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 font-sans text-xs font-semibold ${urgencyBadgeClass(cacheEntry.screening.scr_urgencyLevel)}`}
                            >
                              {urgencyLabel(cacheEntry.screening.scr_urgencyLevel)}
                            </span>
                          )}
                        </div>
                        <p className="font-sans text-xs text-slate-600">
                          Confidence: {formatConfidence(cacheEntry.screening.scr_confidence)} · Scanned {formatTimestamp(cacheEntry.screening.scr_date)}
                        </p>
                        {cacheEntry.condition?.cond_description && (
                          <p className="font-sans text-sm text-ink-900">{cacheEntry.condition.cond_description}</p>
                        )}
                        {cacheEntry.condition?.cond_recommendation && (
                          <p className="font-sans text-sm text-slate-600">
                            <strong>Recommendation:</strong> {cacheEntry.condition.cond_recommendation}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}