import { lazy } from 'react';
import type { ReactNode } from 'react';
import { Navigate, Routes, Route } from 'react-router';
import { getStoredToken, getStoredUser } from './lib/auth';

const Desktop = lazy(() => import('../imports/Desktop2'));
const AboutUsPage = lazy(() => import('./components/AboutUsPage').then((module) => ({ default: module.AboutUsPage })));
const FAQPage = lazy(() => import('./components/FAQPage').then((module) => ({ default: module.FAQPage })));
const LoginPage = lazy(() => import('./components/LoginPage').then((module) => ({ default: module.LoginPage })));
const LoginFormPage = lazy(() => import('./components/LoginFormPage').then((module) => ({ default: module.LoginFormPage })));
const ChatAssistantPage = lazy(() => import('./components/ChatAssistantPage').then((module) => ({ default: module.ChatAssistantPage })));
const CompleteProfilePage = lazy(() => import('./components/CompleteProfilePage').then((module) => ({ default: module.CompleteProfilePage })));
const ProfilePage = lazy(() => import('./components/ProfilePage').then((module) => ({ default: module.ProfilePage })));
const UserHomePage = lazy(() => import('./components/UserHomePage').then((module) => ({ default: module.UserHomePage })));
const ClinicMessagesPage = lazy(() => import('./components/ClinicMessagesPage').then((module) => ({ default: module.ClinicMessagesPage })));
const PatientTreatmentPlanPage = lazy(() => import('./components/PatientTreatmentPlanPage').then((module) => ({ default: module.PatientTreatmentPlanPage })));
const UserAppointmentsPage = lazy(() => import('./components/UserAppointmentsPage').then((module) => ({ default: module.UserAppointmentsPage })));
const PasswordResetPage = lazy(() => import('./components/PasswordResetPage').then((module) => ({ default: module.PasswordResetPage })));
const TermsPrivacyPage = lazy(() => import('./components/TermsPrivacyPage').then((module) => ({ default: module.TermsPrivacyPage })));

function PatientProtectedRoute({ children }: { children: ReactNode }) {
  const token = getStoredToken();
  const user = getStoredUser();
  const role = String(user?.role || '').toLowerCase();

  if (!token || !user || (role && role !== 'patient' && role !== 'user')) {
    return <Navigate to="/login-form" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Desktop />} />
      <Route path="/about" element={<AboutUsPage />} />
      <Route path="/faq" element={<FAQPage />} />
      <Route path="/terms" element={<TermsPrivacyPage />} />
      <Route path="/signup" element={<LoginPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/login-form" element={<LoginFormPage />} />
      <Route
        path="/forgot-password"
        element={
          <PasswordResetPage
            role="patient"
            title="Reset Patient Password"
            subtitle="Enter your patient account email. The response is the same whether or not an account exists."
            loginPath="/login-form"
          />
        }
      />
      <Route path="/home" element={<PatientProtectedRoute><UserHomePage /></PatientProtectedRoute>} />
      <Route path="/chat" element={<PatientProtectedRoute><ChatAssistantPage /></PatientProtectedRoute>} />
      <Route path="/messages" element={<PatientProtectedRoute><ClinicMessagesPage /></PatientProtectedRoute>} />
      <Route path="/appointments" element={<PatientProtectedRoute><UserAppointmentsPage /></PatientProtectedRoute>} />
      <Route path="/treatment-plan" element={<PatientProtectedRoute><PatientTreatmentPlanPage /></PatientProtectedRoute>} />
      <Route path="/profile" element={<PatientProtectedRoute><ProfilePage /></PatientProtectedRoute>} />
      <Route path="/complete-profile" element={<PatientProtectedRoute><CompleteProfilePage /></PatientProtectedRoute>} />
    </Routes>
  );
}
