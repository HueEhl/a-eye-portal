import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { collection, doc, onSnapshot, query, where, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';
import { getMissingProfileItems } from '../../utils/clinicProfile';
import { computeOwed, isFeaturedPayment } from '../../utils/billing';
import DashboardLayout from '../../components/DashboardLayout';
import ForcedPasswordChange from './ForcedPasswordChange';
import { btn } from '../../components/ui';

const PROFILE_PATH = '/clinic/profile';
const BILLING_PATH = '/clinic/billing';

const NAV_ITEMS = [
  { to: '/clinic/profile', label: 'Clinic Profile' },
  { to: '/clinic/availability', label: 'Open Dates' },
  { to: '/clinic/appointments', label: 'Appointments' },
    { to: '/clinic/featured', label: 'Get Featured' },
  { to: '/clinic/billing', label: 'Payments' },
  { to: '/clinic/feedback', label: 'Send Feedback' },
  { to: '/clinic/settings', label: 'My Account' },
   { to: '/clinic/terms', label: 'Terms & Conditions' },
];

export default function ClinicDashboard() {
  const { currentUser, logout } = useAuth();
  const { clinId } = useClinicId();
  const location = useLocation();
  const [clinStatus, setClinStatus] = useState(null);
  const [missingProfile, setMissingProfile] = useState(null); // null until the clinic doc has loaded
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [reminder, setReminder] = useState(null); // { at, note } from the admin's last payment reminder
  const [completedIds, setCompletedIds] = useState([]);
  const [payments, setPayments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const firstSignInRecorded = useRef(false);

  // What the clinic owes, for the Billing badge and the reminder banner
  useEffect(() => {
    if (!clinId) return;
    const unsubAppts = onSnapshot(
      query(collection(db, 'appointments'), where('clin_id', '==', clinId), where('appt_status', '==', 'completed')),
      (snap) => setCompletedIds(snap.docs.map((d) => d.id)),
      (err) => console.error(err)
    );
    const unsubPays = onSnapshot(
      query(collection(db, 'payment'), where('clin_id', '==', clinId)),
      (snap) => setPayments(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error(err)
    );
    const unsubSessions = onSnapshot(
      query(collection(db, 'payment_sessions'), where('clin_id', '==', clinId)),
      (snap) => setSessions(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error(err)
    );
    return () => {
      unsubAppts();
      unsubPays();
      unsubSessions();
    };
  }, [clinId]);

  useEffect(() => {
    if (!clinId) return;
    const unsubscribe = onSnapshot(doc(db, 'clinics', clinId), (snap) => {
      const data = snap.data();
      setClinStatus(data?.clin_status ?? null);
      setMissingProfile(snap.exists() ? getMissingProfileItems(data) : []);
      setReminder(
        data?.clin_billingReminderAt
          ? { at: data.clin_billingReminderAt, note: data.clin_billingReminderNote ?? '' }
          : null
      );

      // Lets the admin see this clinic has signed in, which hides "Resend login email" on their side.
      if (snap.exists() && !data?.clin_firstSignInAt && !firstSignInRecorded.current) {
        firstSignInRecorded.current = true;
        updateDoc(snap.ref, { clin_firstSignInAt: serverTimestamp() }).catch((err) => console.error(err));
      }
    });
    return unsubscribe;
  }, [clinId]);

  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = onSnapshot(doc(db, 'users', currentUser.uid), (snap) => {
      setMustChangePassword(snap.data()?.mustChangePassword === true);
    });
    return unsubscribe;
  }, [currentUser]);

  if (clinStatus === 'deactivated') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper-100 px-6 text-center">
        <div>
          <h2 className="font-display text-xl text-ink-900">Your clinic account is suspended</h2>
          <p className="mt-3 font-sans text-sm text-slate-600">
            An A-Eye admin has suspended your clinic account, so you can't use the portal for now.
            Please contact A-Eye to find out why.
          </p>
          <button
            onClick={logout}
            className="mt-6 rounded-lg border border-paper-300 px-4 py-2 font-sans text-sm font-medium text-ink-900 hover:bg-paper-100"
          >
            Log out
          </button>
        </div>
      </div>
    );
  }

  if (mustChangePassword) {
    return <ForcedPasswordChange />;
  }

  const profileIncomplete = missingProfile !== null && missingProfile.length > 0;

  if (profileIncomplete && location.pathname !== PROFILE_PATH) {
    return <Navigate to={PROFILE_PATH} replace />;
  }

  const { owed } = computeOwed({ completedIds, payments, sessions });

  const navItems = NAV_ITEMS.map((item) => ({
    ...item,
    disabled: profileIncomplete && item.to !== PROFILE_PATH,
    badge: item.to === BILLING_PATH && owed > 0 ? `₱${owed}` : null,
  }));

  // Show the reminder only if it was sent after the clinic's latest commission payment
  const lastPaidMillis = Math.max(
    0,
    ...payments.filter((p) => !isFeaturedPayment(p)).map((p) => p.pay_date?.toMillis?.() ?? 0)
  );
  const showReminder = owed > 0 && reminder && (reminder.at.toMillis?.() ?? 0) > lastPaidMillis;

  const banner =
    profileIncomplete || showReminder ? (
      <>
        {profileIncomplete && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 font-sans text-sm text-amber-600"
          >
            <p className="font-semibold">Complete your profile to continue</p>
            <p className="mt-1">Still needed: {missingProfile.join(', ')}. Then click Save changes.</p>
          </div>
        )}
        {showReminder && (
          <div
            role="status"
            className="mb-6 flex flex-col gap-2 rounded-lg border border-rust-500/30 bg-rust-500/10 px-4 py-3 font-sans text-sm text-rust-600 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-semibold">Reminder: you have ₱{owed} in A-Eye fees to pay</p>
              {reminder.note && <p className="mt-1">{reminder.note}</p>}
            </div>
            {location.pathname !== BILLING_PATH && !profileIncomplete && (
              <Link
                to={BILLING_PATH}
                className={`${btn.primary} shrink-0`}
              >
                Go to Payments
              </Link>
            )}
          </div>
        )}
      </>
    ) : null;

  return <DashboardLayout portalLabel="Clinic Portal" navItems={navItems} banner={banner} />;
}
