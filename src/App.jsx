import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import ToastProvider from './components/Toast';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import NotFound from './pages/NotFound';
import ClinicSignupRequest from './pages/public/ClinicSignupRequest';
import Terms from './pages/Terms';

import ClinicDashboard from './pages/clinic/ClinicDashboard';
import ClinicProfile from './pages/clinic/ClinicProfile';
import AvailabilityManager from './pages/clinic/AvailabilityManager';
import AppointmentsList from './pages/clinic/AppointmentsList';
import FeaturedListing from './pages/clinic/FeaturedListing';
import ClinicFeedback from './pages/clinic/ClinicFeedback';
import AccountSettings from './pages/clinic/AccountSettings';
import Billing from './pages/clinic/Billing';

import AdminDashboard from './pages/admin/AdminDashboard';
import EnrollmentRequests from './pages/admin/EnrollmentRequests';
import ConditionReferenceData from './pages/admin/ConditionReferenceData';
import CommissionReports from './pages/admin/CommissionReports';
import FeaturedListingRequests from './pages/admin/FeaturedListingRequests';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/clinic-signup" element={<ClinicSignupRequest />} />
          <Route path="/terms" element={<Terms standalone />} />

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
            <Route path="billing" element={<Billing />} />
            <Route path="feedback" element={<ClinicFeedback />} />
            <Route path="settings" element={<AccountSettings />} />
             <Route path="terms" element={<Terms />} />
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

          {/* */}
          <Route path="/" element={<Login />} />

          {/* */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}