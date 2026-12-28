import DashboardLayout from '../../components/DashboardLayout';

const NAV_ITEMS = [
  { to: '/admin/enrollment', label: 'Clinic Applications' },
  { to: '/admin/conditions', label: 'Eye Condition Info' },
  { to: '/admin/reports', label: 'Fees and Reports' },
  { to: '/admin/featured', label: 'Featured Clinics' },
];

export default function AdminDashboard() {
  return <DashboardLayout portalLabel="Admin Portal" navItems={NAV_ITEMS} />;
}