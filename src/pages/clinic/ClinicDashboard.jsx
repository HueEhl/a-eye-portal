// src/pages/clinic/ClinicDashboard.jsx
//
// The Clinic portal's layout: sidebar navigation (via DashboardLayout)
// plus the deactivation gate. If Admin has deactivated this clinic
// (clinics/{clinId}.clin_status == "deactivated"), this blocks the
// whole portal — none of the nested /clinic/* routes render — and
// shows a message instead. The login itself is untouched; only what
// they see after logging in is gated.

import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinicId } from '../../hooks/useClinicId';
import DashboardLayout from '../../components/DashboardLayout';

const NAV_ITEMS = [
  { to: '/clinic/profile', label: 'Profile' },
  { to: '/clinic/availability', label: 'Availability' },
  { to: '/clinic/appointments', label: 'Appointments' },
  { to: '/clinic/featured', label: 'Featured Listing' },
  { to: '/clinic/feedback', label: 'Feedback' },
  { to: '/clinic/settings', label: 'Account Settings' },
];

export default function ClinicDashboard() {
  const { logout } = useAuth();
  const { clinId } = useClinicId();
  const [clinStatus, setClinStatus] = useState(null);

  useEffect(() => {
    if (!clinId) return;
    const unsubscribe = onSnapshot(doc(db, 'clinics', clinId), (snap) => {
      setClinStatus(snap.data()?.clin_status ?? null);
    });
    return unsubscribe;
  }, [clinId]);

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

  return <DashboardLayout portalLabel="Clinic Portal" navItems={NAV_ITEMS} />;
}