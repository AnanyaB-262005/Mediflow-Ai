import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ClinicProvider } from './context/ClinicContext';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import ToastContainer from './components/ui/ToastContainer';
import AppointmentDetailDrawer from './components/appointments/AppointmentDetailDrawer';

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

function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex text-[#172B3A]">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopHeader onOpenMobile={() => setMobileOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          <Routes>
            <Route path="/" element={<Navigate to="/overview" replace />} />
            <Route path="/overview" element={<AdminDashboard />} />
            <Route path="/calendar" element={<AppointmentCalendar />} />
            <Route path="/book" element={<AppointmentBooking />} />
            <Route path="/history" element={<AppointmentHistory />} />
            <Route path="/patients" element={<PatientsDirectory />} />
            <Route path="/patients/register" element={<PatientRegistration />} />
            <Route path="/patients/:id" element={<PatientProfile />} />
            <Route path="/doctors" element={<DoctorManagement />} />
            <Route path="/doctors/:id" element={<DoctorProfile />} />
            <Route path="/no-show" element={<NoShowPrediction />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/assistant" element={<AIAssistant />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="*" element={<Navigate to="/overview" replace />} />
          </Routes>
        </main>
      </div>
      <AppointmentDetailDrawer />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ClinicProvider>
        <AppLayout />
      </ClinicProvider>
    </BrowserRouter>
  );
}
