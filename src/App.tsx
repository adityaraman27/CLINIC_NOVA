import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ClinicAssistantWidget } from './components/common/ClinicAssistantWidget';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminManagementPage } from './pages/admin/AdminManagementPage';
import { DoctorWorkspacePage } from './pages/doctor/DoctorWorkspacePage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { BookAppointmentPage } from './pages/patient/BookAppointmentPage';
import { BookingConfirmationPage } from './pages/patient/BookingConfirmationPage';
import { FindDoctorPage } from './pages/patient/FindDoctorPage';
import { LiveQueueTrackingPage } from './pages/patient/LiveQueueTrackingPage';
import { NotificationsFeedbackPage } from './pages/patient/NotificationsFeedbackPage';
import { PatientDashboard } from './pages/patient/PatientDashboard';
import { PrescriptionsPage } from './pages/patient/PrescriptionsPage';
import { ReceptionistAppointmentsPage } from './pages/receptionist/ReceptionistAppointmentsPage';
import { ReceptionistQueuePage } from './pages/receptionist/ReceptionistQueuePage';
import { RegisterPage } from './pages/RegisterPage';
import { WaitingRoomDisplayPage } from './pages/WaitingRoomDisplayPage';

function AppRoutes() {
  const location = useLocation();
  const isDisplayRoute = location.pathname.startsWith('/display');

  return (
    <>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/display" element={<WaitingRoomDisplayPage />} />

        {/* Patient Portal */}
        <Route
          path="/patient/dashboard"
          element={
            <ProtectedRoute allowedRoles={['PATIENT']}>
              <PatientDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/doctors"
          element={
            <ProtectedRoute allowedRoles={['PATIENT']}>
              <FindDoctorPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/book"
          element={
            <ProtectedRoute allowedRoles={['PATIENT']}>
              <BookAppointmentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/confirmation/:appointmentId"
          element={
            <ProtectedRoute allowedRoles={['PATIENT', 'RECEPTIONIST', 'ADMIN']}>
              <BookingConfirmationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/queue"
          element={
            <ProtectedRoute allowedRoles={['PATIENT']}>
              <LiveQueueTrackingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/prescriptions"
          element={
            <ProtectedRoute allowedRoles={['PATIENT']}>
              <PrescriptionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/patient/notifications"
          element={
            <ProtectedRoute allowedRoles={['PATIENT']}>
              <NotificationsFeedbackPage />
            </ProtectedRoute>
          }
        />

        {/* Receptionist Portal */}
        <Route
          path="/receptionist/queue"
          element={
            <ProtectedRoute allowedRoles={['RECEPTIONIST', 'ADMIN']}>
              <ReceptionistQueuePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/receptionist/appointments"
          element={
            <ProtectedRoute allowedRoles={['RECEPTIONIST', 'ADMIN']}>
              <ReceptionistAppointmentsPage />
            </ProtectedRoute>
          }
        />

        {/* Doctor Workspace */}
        <Route
          path="/doctor/workspace"
          element={
            <ProtectedRoute allowedRoles={['DOCTOR']}>
              <DoctorWorkspacePage />
            </ProtectedRoute>
          }
        />

        {/* Admin Portal */}
        <Route
          path="/admin/analytics"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminAnalyticsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/management"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminManagementPage />
            </ProtectedRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {!isDisplayRoute && <ClinicAssistantWidget />}
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
