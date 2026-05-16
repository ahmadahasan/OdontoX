import { Navigate, Routes, Route } from 'react-router';
import { AdminLayout } from './components/AdminLayout';
import { Dashboard } from './components/Dashboard';
import { SearchPage } from './components/SearchPage';
import { ClinicsPage } from './components/ClinicsPage';
import { ClinicDetailPage } from './components/ClinicDetailPage';
import { PatientsPage } from './components/PatientsPage';
import { DoctorOnboarding } from './components/DoctorOnboarding';
import { TimeslotManagement } from './components/TimeslotManagement';
import { AdminLoginPage } from './components/AdminLoginPage';

// TEMPORARY dev admin dashboard. Lives under /dev/ so the whole subfolder
// can be deleted once the production admin UI ships. Mounted at the four
// requested routes; the original (non-dev) admin pages are still reachable
// under /admin/legacy/* so nothing is lost.
import { DevAdminLayout } from './dev/DevAdminLayout';
import { DevAdminHome } from './dev/DevAdminHome';
import { DevUsersPage } from './dev/DevUsersPage';
import { DevClinicsPage } from './dev/DevClinicsPage';
import { DevSchedulesPage } from './dev/DevSchedulesPage';

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<AdminLoginPage />} />
      <Route path="onboarding/doctor" element={<DoctorOnboarding />} />

      {/* Temporary dev dashboard (the four routes asked for). */}
      <Route element={<DevAdminLayout />}>
        <Route index element={<DevAdminHome />} />
        <Route path="users" element={<DevUsersPage />} />
        <Route path="clinics" element={<DevClinicsPage />} />
        <Route path="schedules" element={<DevSchedulesPage />} />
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
