import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router';

const Layout = lazy(() => import('./components/Layout').then((module) => ({ default: module.Layout })));
const Dashboard = lazy(() => import('./components/Dashboard').then((module) => ({ default: module.Dashboard })));
const Patients = lazy(() => import('./components/Patients').then((module) => ({ default: module.Patients })));
const PatientDetail = lazy(() => import('./components/PatientDetail').then((module) => ({ default: module.PatientDetail })));
const Appointments = lazy(() => import('./components/Appointments').then((module) => ({ default: module.Appointments })));
const Schedules = lazy(() => import('./components/Schedules').then((module) => ({ default: module.Schedules })));
const ReviewQueue = lazy(() => import('./components/ReviewQueue').then((module) => ({ default: module.ReviewQueue })));
const Chat = lazy(() => import('./components/Chat').then((module) => ({ default: module.Chat })));
const Messages = lazy(() => import('./components/Messages').then((module) => ({ default: module.Messages })));
const Profile = lazy(() => import('./components/Profile').then((module) => ({ default: module.Profile })));
const DentistLoginPage = lazy(() => import('./components/DentistLoginPage').then((module) => ({ default: module.DentistLoginPage })));
const PasswordResetPage = lazy(() => import('../../app/components/PasswordResetPage').then((module) => ({ default: module.PasswordResetPage })));

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<DentistLoginPage />} />
      <Route
        path="forgot-password"
        element={
          <PasswordResetPage
            role="dentist"
            title="Reset Dentist Password"
            subtitle="Enter your dentist account email. The response is the same whether or not an account exists."
            loginPath="/dentist/login"
          />
        }
      />
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="patients" element={<Patients />} />
        <Route path="patients/:patientId" element={<PatientDetail />} />
        <Route path="appointments" element={<Appointments />} />
        <Route path="schedules" element={<Schedules />} />
        <Route path="review-queue" element={<ReviewQueue />} />
        <Route path="chat" element={<Chat />} />
        <Route path="messages" element={<Messages />} />
        <Route path="profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<Navigate to="/dentist" replace />} />
    </Routes>
  );
}
