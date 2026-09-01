// src/components/ProtectedRoute.jsx
//
// Wrap any page that requires login with this. Pass allowedRoles to also
// restrict by role, e.g.:
//
//   <ProtectedRoute allowedRoles={['admin']}>
//     <AdminDashboard />
//   </ProtectedRoute>

import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { currentUser, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper-100">
        <p className="font-sans text-sm text-slate-600">Loading…</p>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    // Logged in, but wrong role for this page — send them to their own
    // dashboard instead of showing an error.
    return <Navigate to={role === 'admin' ? '/admin' : '/clinic'} replace />;
  }

  return children;
}
