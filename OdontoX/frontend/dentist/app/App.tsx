import { Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { Patients } from './components/Patients';
import { PatientDetail } from './components/PatientDetail';
import { Appointments } from './components/Appointments';
import { Schedules } from './components/Schedules';
import { ReviewQueue } from './components/ReviewQueue';
import { Chat } from './components/Chat';
import { Messages } from './components/Messages';
import { Profile } from './components/Profile';
import { DentistLoginPage } from './components/DentistLoginPage';

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<DentistLoginPage />} />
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
