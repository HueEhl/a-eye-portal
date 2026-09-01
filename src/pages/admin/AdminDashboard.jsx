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