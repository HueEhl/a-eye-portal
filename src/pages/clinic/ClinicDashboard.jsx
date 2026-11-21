import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';
import DashboardLayout from '../../components/DashboardLayout';
import ForcedPasswordChange from './ForcedPasswordChange';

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
  const [clinStatus, setClinStatus] = useState(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const firstSignInRecorded = useRef(false);

  useEffect(() => {
    if (!clinId) return;
    const unsubscribe = onSnapshot(doc(db, 'clinics', clinId), (snap) => {
      const data = snap.data();
      setClinStatus(data?.clin_status ?? null);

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

  return <DashboardLayout portalLabel="Clinic Portal" navItems={NAV_ITEMS} />;
}
