import DashboardLayout from '../../components/DashboardLayout';

const NAV_ITEMS = [
  { to: '/admin/enrollment', label: 'Clinic applications' },
  { to: '/admin/conditions', label: 'Eye condition info' },
  { to: '/admin/reports', label: 'Fees and reports' },
  { to: '/admin/featured', label: 'Featured clinics' },
];

export default function AdminDashboard() {
  return <DashboardLayout portalLabel="Admin portal" navItems={NAV_ITEMS} />;
}