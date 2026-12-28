import { useEffect, useRef, useState } from 'react';
import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useClinicId } from '../../hooks/useClinicId';
import { badge, banner, btn, btnSmall, card, empty, input, link, rowBar, tabCount, tabList, tab, text, tile } from '../../components/ui';
import PageTitle from '../../components/PageTitle';
import { SkeletonRows } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';
import { useCountUp } from '../../hooks/useCountUp';
import { useChangedKeys } from '../../hooks/useChangedKeys';
import { formatTimestamp, formatDateString, todayDateString } from '../../utils/formatDate';
import { urgencyLabel, urgencyBadgeClass } from '../../utils/urgency';
import { formatPhMobile, telHref } from '../../utils/phone';

const STATUS_META = [
  { value: 'booked', label: 'Upcoming' },
  { value: 'completed', label: 'Came' },
  { value: 'no-show', label: 'Did not come' },
  { value: 'cancelled', label: 'Cancelled' },
];

// Color of each status (DESIGN.md): Upcoming sky, Came mint, Did not come neutral, Cancelled lilac
const STATUS_KIND = {
  booked: 'sky',
  completed: 'mint',
  'no-show': 'neutral',
  cancelled: 'lilac',
};

// "YYYY-MM-DD" for today plus n days, in local time
function dateStringInDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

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
  const [liveOk, setLiveOk] = useState(true);
  const showToast = useToast();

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
        setLiveOk(true);
        setLoading(false);
      },
      (err) => {
        console.error(err);
        setError('We couldn’t load your appointments. Please refresh the page.');
        setLiveOk(false);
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
        'Mark that this patient did not come? We will ask the patient to confirm.'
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
      showToast(status === 'completed' ? 'Marked: patient came' : 'Marked: patient did not come');
    } catch (err) {
      console.error(err);
      setError('We couldn’t save that. Please try again.');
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

  // Number tiles: upcoming visits today and in the next 7 days
  const today = todayDateString();
  const weekEnd = dateStringInDays(6);
  const upcoming = appointments.filter((a) => (a.appt_status || 'booked') === 'booked');
  const todayCount = useCountUp(upcoming.filter((a) => a.appt_date === today).length);
  const weekCount = useCountUp(upcoming.filter((a) => a.appt_date >= today && a.appt_date <= weekEnd).length);
  const changed = useChangedKeys(appointments, (a) => a.id, (a) => a.appt_status || 'booked', !loading);

  const title = (
    <PageTitle
      title="Appointments"
      description="After each visit, mark whether the patient came."
      live={loadingClinId || clinIdError ? undefined : liveOk}
    />
  );

  if (loadingClinId) {
    return (
      <div>
        {title}
        <SkeletonRows count={4} />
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

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className={tile.sky}>
          <p className={text.stat}>{todayCount}</p>
          <p className={`mt-2 text-sky-text ${text.tileTitle}`}>Coming today</p>
        </div>
        <div className={tile.sky}>
          <p className={text.stat}>{weekCount}</p>
          <p className={`mt-2 text-sky-text ${text.tileTitle}`}>Coming in the next 7 days</p>
        </div>
      </div>

      <section className={`mt-6 ${card}`}>
        <div className={`${tabList} mt-0`} role="tablist" aria-label="Show appointments">
          {STATUS_META.map(({ value, label }) => {
            const count = appointments.filter((a) => (a.appt_status || 'booked') === value).length;
            const active = activeTab === value;
            return (
              <button
                key={value}
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(value)}
                className={tab(active)}
              >
                {label} <span className={tabCount(active)}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <label htmlFor="apptSearch" className="sr-only">Search patient name</label>
            <input
              id="apptSearch"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient name…"
              className={`${input} pr-12`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full font-sans text-lg text-ink-2 hover:bg-surface-tint hover:text-ink"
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
          <p role="alert" className={`mt-4 ${banner.error}`}>
            {error}
          </p>
        )}

        <div className="mt-5">
          {loading ? (
            <SkeletonRows count={3} />
          ) : visible.length === 0 ? (
            <p className={empty}>
              {searchTerm
                ? `No ${labelFor(activeTab).toLowerCase()} appointments match "${search.trim()}".`
                : activeTab === 'booked'
                ? 'No upcoming appointments yet. When a patient books one of your open dates, it will show here.'
                : `No ${labelFor(activeTab).toLowerCase()} appointments.`}
            </p>
          ) : (
            <ul key={activeTab} className="overflow-hidden rounded-3xl border border-hairline bg-white/70">
              {visible.map((appt, i) => {
                const cacheEntry = screeningCache[appt.id];
                const isExpanded = expandedApptId === appt.id;
                const patient = patients[appt.usr_id];
                const status = appt.appt_status || 'booked';

                return (
                  <li
                    key={appt.id}
                    style={{ '--i': i }}
                    className={`aeye-rise border-t border-separator px-4 py-4 first:border-t-0 sm:px-5 ${rowBar(STATUS_KIND[status])} ${
                      changed.has(appt.id) ? 'aeye-flash' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-3 md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-center md:gap-6">
                      <div className="min-w-0">
                        <p className={text.headline}>
                          {patient ? patient.name : appt.usr_id ? 'Loading…' : MISSING}
                        </p>
                        <p className={text.sub}>
                          Age: {patient?.age ?? MISSING} · Sex: {patient?.sex ?? MISSING}
                        </p>
                        <p className={`break-words ${text.sub}`}>
                          Mobile:{' '}
                          {patient?.mobile ? (
                            <a href={telHref(patient.mobile)} className={link}>
                              {patient.mobile}
                            </a>
                          ) : (
                            'No mobile number'
                          )}
                        </p>
                        <p className={`break-words ${text.sub}`}>
                          Email:{' '}
                          {patient?.email ? (
                            <a href={`mailto:${patient.email}`} className={link}>
                              {patient.email}
                            </a>
                          ) : (
                            MISSING
                          )}
                        </p>
                      </div>

                      <div>
                        <p className={`tabular-nums ${text.body}`}>{formatDateString(appt.appt_date)}</p>
                        <span className={`mt-1.5 ${badge(STATUS_KIND[status])}`}>{labelFor(status)}</span>
                        {status === 'no-show' && appt.appt_disputed === true && (
                          <p className="mt-1.5 font-sans text-sm font-medium text-sunshine-text">
                            {appt.appt_disputeResolved === true
                              ? 'A-Eye checked: the patient did not come'
                              : 'The patient says they came. A-Eye is checking.'}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col gap-2 md:items-end">
                        {activeTab === 'booked' &&
                          // An outcome can only be marked on or after the appointment date
                          (appt.appt_date && appt.appt_date > today ? (
                            <p className={`md:text-right ${text.caption}`}>
                              You can mark if the patient came on {formatDateString(appt.appt_date)}.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              <button
                                onClick={() => handleSetStatus(appt.id, 'completed')}
                                disabled={updatingId === appt.id}
                                className={`${btn.approve} ${btnSmall}`}
                              >
                                Patient came
                              </button>
                              <button
                                onClick={() => handleSetStatus(appt.id, 'no-show')}
                                disabled={updatingId === appt.id}
                                className={`${btn.secondary} ${btnSmall}`}
                              >
                                Did not come
                              </button>
                            </div>
                          ))}
                        <button
                          onClick={() => toggleScreening(appt)}
                          aria-expanded={isExpanded}
                          className={`${btn.secondary} ${btnSmall} self-start md:self-end`}
                        >
                          {isExpanded ? 'Hide eye check result' : 'See eye check result'}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 rounded-2xl border border-hairline bg-surface-tint/50 p-4">
                        {cacheEntry === 'loading' && <SkeletonRows count={1} />}
                        {cacheEntry === 'not-linked' && (
                          <p className={text.sub}>This appointment has no eye check result yet.</p>
                        )}
                        {cacheEntry === 'error' && (
                          <p role="alert" className={banner.error}>
                            We couldn’t load the eye check result. Please try again.
                          </p>
                        )}
                        {cacheEntry && typeof cacheEntry === 'object' && (
                          <div className="flex flex-col gap-4 sm:flex-row">
                            {cacheEntry.photoUrl ? (
                              <a href={cacheEntry.photoUrl} target="_blank" rel="noreferrer" className="block w-fit shrink-0">
                                <img
                                  src={cacheEntry.photoUrl}
                                  alt="Eye photo shared by the patient"
                                  className="h-40 w-auto rounded-2xl border border-hairline object-cover"
                                />
                              </a>
                            ) : (
                              <p className={text.caption}>The patient did not share a photo</p>
                            )}
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={text.headline}>
                                  {cacheEntry.condition?.cond_name || cacheEntry.screening.scr_condition}
                                </span>
                                {cacheEntry.screening.scr_urgencyLevel && (
                                  <span
                                    title={`How soon to visit: ${urgencyLabel(cacheEntry.screening.scr_urgencyLevel)}`}
                                    className={urgencyBadgeClass(cacheEntry.screening.scr_urgencyLevel)}
                                  >
                                    {urgencyLabel(cacheEntry.screening.scr_urgencyLevel)}
                                  </span>
                                )}
                              </div>
                              <p className={text.caption}>
                                How sure the AI is: {formatConfidence(cacheEntry.screening.scr_confidence)} · Checked on {formatTimestamp(cacheEntry.screening.scr_date)}
                              </p>
                              {cacheEntry.condition?.cond_description && (
                                <p className={text.body}>{cacheEntry.condition.cond_description}</p>
                              )}
                              {cacheEntry.condition?.cond_recommendation && (
                                <p className={text.sub}>
                                  <strong className="font-semibold text-ink">What to do:</strong> {cacheEntry.condition.cond_recommendation}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
