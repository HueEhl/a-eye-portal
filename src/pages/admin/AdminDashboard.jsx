// src/pages/admin/AdminDashboard.jsx
//
// The Admin portal's layout: just sidebar navigation via
// DashboardLayout. No deactivation gate needed here — that's a
// clinic-only concept.

import DashboardLayout from '../../components/DashboardLayout';

const NAV_ITEMS = [
  { to: '/admin/enrollment', label: 'Clinic Enrollment' },
  { to: '/admin/conditions', label: 'Condition Reference' },
  { to: '/admin/reports', label: 'Reports' },
  { to: '/admin/featured', label: 'Featured Listing' },
];

export default function AdminDashboard() {
  return <DashboardLayout portalLabel="Admin Portal" navItems={NAV_ITEMS} />;
}