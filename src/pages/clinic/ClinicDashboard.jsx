import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { doc, onSnapshot, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';
import { getMissingProfileItems } from '../../utils/clinicProfile';
import DashboardLayout from '../../components/DashboardLayout';
import ForcedPasswordChange from './ForcedPasswordChange';

const PROFILE_PATH = '/clinic/profile';

const NAV_ITEMS = [
  { to: '/clinic/profile', label: 'Profile' },
  { to: '/clinic/availability', label: 'Availability' },
  { to: '/clinic/appointments', label: 'Appointments' },
    { to: '/clinic/featured', label: 'Featured Listing' },
  { to: '/clinic/billing', label: 'Billing' },
  { to: '/clinic/feedback', label: 'Feedback' },
  { to: '/clinic/settings', label: 'Account Settings' },
   { to: '/clinic/terms', label: 'Terms & Conditions' },
];

export default function ClinicDashboard() {
  const { currentUser, logout } = useAuth();
  const { clinId } = useClinicId();
  const location = useLocation();
  const [clinStatus, setClinStatus] = useState(null);
  const [missingProfile, setMissingProfile] = useState(null); // null until the clinic doc has loaded
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const firstSignInRecorded = useRef(false);

  useEffect(() => {
    if (!clinId) return;
    const unsubscribe = onSnapshot(doc(db, 'clinics', clinId), (snap) => {
      const data = snap.data();
      setClinStatus(data?.clin_status ?? null);
      setMissingProfile(snap.exists() ? getMissingProfileItems(data) : []);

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
          <h2 className="font-display text-xl text-ink-900">Account deactivated</h2>
          <p className="mt-3 font-sans text-sm text-slate-600">
            Your clinic's access has been deactivated by an administrator.
            Please contact them for more information.
          </p>
          <button
            onClick={logout}
            className="mt-6 rounded-lg border border-paper-300 px-4 py-2 font-sans text-sm font-medium text-ink-900 hover:bg-paper-100"
          >
            Sign out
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

  const navItems = profileIncomplete
    ? NAV_ITEMS.map((item) => ({ ...item, disabled: item.to !== PROFILE_PATH }))
    : NAV_ITEMS;

  const banner = profileIncomplete ? (
    <div
      role="status"
      className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 font-sans text-sm text-amber-600"
    >
      <p className="font-semibold">Complete your profile to continue</p>
      <p className="mt-1">Still needed: {missingProfile.join(', ')}. Then click Save changes.</p>
    </div>
  ) : null;

  return <DashboardLayout portalLabel="Clinic Portal" navItems={navItems} banner={banner} />;
}
