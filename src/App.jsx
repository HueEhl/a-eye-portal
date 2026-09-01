// src/App.jsx
//
// Each dashboard is now a parent route (ClinicDashboard / AdminDashboard
// render the sidebar shell via DashboardLayout) with individual section
// pages nested underneath as children. The parent's <Outlet /> renders
// whichever child route matches — see components/DashboardLayout.jsx.

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import NotFound from './pages/NotFound';
import ClinicSignupRequest from './pages/public/ClinicSignupRequest';

import ClinicDashboard from './pages/clinic/ClinicDashboard';
import ClinicProfile from './pages/clinic/ClinicProfile';
import AvailabilityManager from './pages/clinic/AvailabilityManager';
import AppointmentsList from './pages/clinic/AppointmentsList';
import FeaturedListing from './pages/clinic/FeaturedListing';
import ClinicFeedback from './pages/clinic/ClinicFeedback';
import AccountSettings from './pages/clinic/AccountSettings';

import AdminDashboard from './pages/admin/AdminDashboard';
import EnrollmentRequests from './pages/admin/EnrollmentRequests';
import ConditionReferenceData from './pages/admin/ConditionReferenceData';
import CommissionReports from './pages/admin/CommissionReports';
import FeaturedListingRequests from './pages/admin/FeaturedListingRequests';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/clinic-signup" element={<ClinicSignupRequest />} />

          <Route
            path="/clinic"
            element={
              <ProtectedRoute allowedRoles={['clinic']}>
                <ClinicDashboard />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="profile" replace />} />
            <Route path="profile" element={<ClinicProfile />} />
            <Route path="availability" element={<AvailabilityManager />} />
            <Route path="appointments" element={<AppointmentsList />} />
            <Route path="featured" element={<FeaturedListing />} />
            <Route path="feedback" element={<ClinicFeedback />} />
            <Route path="settings" element={<AccountSettings />} />
          </Route>

          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="enrollment" replace />} />
            <Route path="enrollment" element={<EnrollmentRequests />} />
            <Route path="conditions" element={<ConditionReferenceData />} />
            <Route path="reports" element={<CommissionReports />} />
            <Route path="featured" element={<FeaturedListingRequests />} />
          </Route>

          {/* Root URL sends people to login, which will redirect further
              if they're already signed in */}
          <Route path="/" element={<Login />} />

          {/* Any other unknown URL gets a real 404, not a silent redirect */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}