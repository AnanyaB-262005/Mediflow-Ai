import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ClinicProvider } from './context/ClinicContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import PatientLayout from './components/layout/PatientLayout';
import DoctorLayout from './components/layout/DoctorLayout';
import ToastContainer from './components/ui/ToastContainer';
import AppointmentDetailDrawer from './components/appointments/AppointmentDetailDrawer';

import PortalLanding from './pages/auth/PortalLanding';
import AdminLogin from './pages/auth/AdminLogin';
import PatientLogin from './pages/auth/PatientLogin';
import PatientRegister from './pages/auth/PatientRegister';
import DoctorLogin from './pages/auth/DoctorLogin';

import AdminDashboard from './pages/AdminDashboard';
import AppointmentCalendar from './pages/AppointmentCalendar';
import AppointmentBooking from './pages/AppointmentBooking';
import AppointmentHistory from './pages/AppointmentHistory';
import PatientsDirectory from './pages/PatientsDirectory';
import PatientRegistration from './pages/PatientRegistration';
import PatientProfile from './pages/PatientProfile';
import DoctorManagement from './pages/DoctorManagement';
import DoctorProfile from './pages/DoctorProfile';
import NoShowPrediction from './pages/NoShowPrediction';
import Analytics from './pages/AnalyticsWithHistory';
import AIAssistant from './pages/AIAssistant';
import Reports from './pages/Reports';
import AdminSettings from './pages/admin/AdminSettings';

import PatientDashboard from './pages/patient/PatientDashboard';
import PatientBookAppointment from './pages/patient/PatientBookAppointment';
import PatientAppointments from './pages/patient/PatientAppointments';
import PatientNotifications from './pages/patient/PatientNotifications';
import PatientHelpFAQ from './pages/patient/PatientHelpFAQ';
import PatientMyProfile from './pages/patient/PatientMyProfile';

import DoctorDashboard from './pages/doctor/DoctorDashboard';
import DoctorAppointments from './pages/doctor/DoctorAppointments';
import DoctorSchedule from './pages/doctor/DoctorSchedule';
import DoctorNotifications from './pages/doctor/DoctorNotifications';
import DoctorMyProfile from './pages/doctor/DoctorProfile';

function AdminLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex text-[#172B3A]">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopHeader onOpenMobile={() => setMobileOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          <Routes>
            <Route path="/" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="calendar" element={<AppointmentCalendar />} />
            <Route path="book" element={<AppointmentBooking />} />
            <Route path="history" element={<AppointmentHistory />} />
            <Route path="patients" element={<PatientsDirectory />} />
            <Route path="patients/register" element={<PatientRegistration />} />
            <Route path="patients/:id" element={<PatientProfile />} />
            <Route path="doctors" element={<DoctorManagement />} />
            <Route path="doctors/:id" element={<DoctorProfile />} />
            <Route path="no-show" element={<NoShowPrediction />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="assistant" element={<AIAssistant />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
          </Routes>
        </main>
      </div>
      <AppointmentDetailDrawer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ClinicProvider>
          <Routes>
            {/* Public Entry & Auth Routes */}
            <Route path="/" element={<PortalLanding />} />
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/patient/login" element={<PatientLogin />} />
            <Route path="/patient/register" element={<PatientRegister />} />
            <Route path="/doctor/login" element={<DoctorLogin />} />

            {/* Protected Admin Portal */}
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute requiredRole="admin">
                  <AdminLayout />
                </ProtectedRoute>
              }
            />

            {/* Protected Patient Portal */}
            <Route
              path="/patient"
              element={
                <ProtectedRoute requiredRole="patient">
                  <PatientLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/patient/dashboard" replace />} />
              <Route path="dashboard" element={<PatientDashboard />} />
              <Route path="book" element={<PatientBookAppointment />} />
              <Route path="appointments" element={<PatientAppointments />} />
              <Route path="notifications" element={<PatientNotifications />} />
              <Route path="help" element={<PatientHelpFAQ />} />
              <Route path="profile" element={<PatientMyProfile />} />
              <Route path="*" element={<Navigate to="/patient/dashboard" replace />} />
            </Route>

            {/* Protected Doctor Portal */}
            <Route
              path="/doctor"
              element={
                <ProtectedRoute requiredRole="doctor">
                  <DoctorLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/doctor/dashboard" replace />} />
              <Route path="dashboard" element={<DoctorDashboard />} />
              <Route path="appointments" element={<DoctorAppointments />} />
              <Route path="schedule" element={<DoctorSchedule />} />
              <Route path="notifications" element={<DoctorNotifications />} />
              <Route path="profile" element={<DoctorMyProfile />} />
              <Route path="*" element={<Navigate to="/doctor/dashboard" replace />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ToastContainer />
        </ClinicProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
