import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute({ requiredRole, children }) {
  const { authLoading, isAuthenticated, role } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7FAFA] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl px-6 py-5 shadow-card text-center">
          <div className="w-7 h-7 border-2 border-[#0D9488] border-t-transparent rounded-full animate-spin mx-auto mb-2.5" />
          <p className="text-xs font-semibold text-[#172B3A]">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const loginPath =
      requiredRole === 'admin'
        ? '/admin/login'
        : requiredRole === 'doctor'
        ? '/doctor/login'
        : '/patient/login';
    return <Navigate to={loginPath} replace />;
  }

  if (requiredRole && role !== requiredRole) {
    const homePath =
      role === 'admin'
        ? '/admin/dashboard'
        : role === 'doctor'
        ? '/doctor/dashboard'
        : '/patient/dashboard';
    return <Navigate to={homePath} replace />;
  }

  return children;
}
