import { lazy } from 'react';
import { Navigate, Routes, Route } from 'react-router';
import '../styles/index.css';

// TEMPORARY dev admin dashboard. Lives under /dev/ so the whole subfolder
// can be deleted once the production admin UI ships. Mounted at the four
// requested routes; the original (non-dev) admin pages are still reachable
// under /admin/legacy/* so nothing is lost.
const AdminLayout = lazy(() => import('./components/AdminLayout').then((module) => ({ default: module.AdminLayout })));
const Dashboard = lazy(() => import('./components/Dashboard').then((module) => ({ default: module.Dashboard })));
const SearchPage = lazy(() => import('./components/SearchPage').then((module) => ({ default: module.SearchPage })));
const ClinicsPage = lazy(() => import('./components/ClinicsPage').then((module) => ({ default: module.ClinicsPage })));
const ClinicDetailPage = lazy(() => import('./components/ClinicDetailPage').then((module) => ({ default: module.ClinicDetailPage })));
const PatientsPage = lazy(() => import('./components/PatientsPage').then((module) => ({ default: module.PatientsPage })));
const DoctorOnboarding = lazy(() => import('./components/DoctorOnboarding').then((module) => ({ default: module.DoctorOnboarding })));
const TimeslotManagement = lazy(() => import('./components/TimeslotManagement').then((module) => ({ default: module.TimeslotManagement })));
const AdminLoginPage = lazy(() => import('./components/AdminLoginPage').then((module) => ({ default: module.AdminLoginPage })));
const PasswordResetPage = lazy(() => import('../../app/components/PasswordResetPage').then((module) => ({ default: module.PasswordResetPage })));
const DevAdminLayout = lazy(() => import('./dev/DevAdminLayout').then((module) => ({ default: module.DevAdminLayout })));
const DevAdminHome = lazy(() => import('./dev/DevAdminHome').then((module) => ({ default: module.DevAdminHome })));
const DevUsersPage = lazy(() => import('./dev/DevUsersPage').then((module) => ({ default: module.DevUsersPage })));
const DevClinicsPage = lazy(() => import('./dev/DevClinicsPage').then((module) => ({ default: module.DevClinicsPage })));
const DevSchedulesPage = lazy(() => import('./dev/DevSchedulesPage').then((module) => ({ default: module.DevSchedulesPage })));
const DevDoctorControlPage = lazy(() => import('./dev/DevDoctorControlPage').then((module) => ({ default: module.DevDoctorControlPage })));
const DevDoctorAiFeedbackPage = lazy(() => import('./dev/DevDoctorAiFeedbackPage').then((module) => ({ default: module.DevDoctorAiFeedbackPage })));
const DevCustomerCareFeedbackPage = lazy(() => import('./dev/DevCustomerCareFeedbackPage').then((module) => ({ default: module.DevCustomerCareFeedbackPage })));

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<AdminLoginPage />} />
      <Route
        path="forgot-password"
        element={
          <PasswordResetPage
            role="admin"
            title="Reset Admin Password"
            subtitle="Enter your admin account email. The response is the same whether or not an account exists."
            loginPath="/admin/login"
          />
        }
      />
      <Route path="onboarding/doctor" element={<DoctorOnboarding />} />

      {/* Temporary dev dashboard (the four routes asked for). */}
      <Route element={<DevAdminLayout />}>
        <Route index element={<DevAdminHome />} />
        <Route path="users" element={<DevUsersPage />} />
        <Route path="clinics" element={<DevClinicsPage />} />
        <Route path="schedules" element={<DevSchedulesPage />} />
        <Route path="doctor-control" element={<DevDoctorControlPage />} />
        <Route path="doctor-ai-feedback" element={<DevDoctorAiFeedbackPage />} />
        <Route path="customer-care-feedback" element={<DevCustomerCareFeedbackPage />} />
      </Route>

      {/* Legacy designer admin UI — preserved under /admin/legacy. */}
      <Route path="legacy" element={<AdminLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="clinics" element={<ClinicsPage />} />
        <Route path="clinics/:clinicId" element={<ClinicDetailPage />} />
        <Route path="clinics/:clinicId/timeslots" element={<TimeslotManagement />} />
        <Route path="patients" element={<PatientsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}
