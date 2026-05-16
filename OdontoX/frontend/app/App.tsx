import { Routes, Route } from 'react-router';
import Desktop from '../imports/Desktop2';
import { FAQPage } from './components/FAQPage';
import { LoginPage } from './components/LoginPage';
import { LoginFormPage } from './components/LoginFormPage';
import { ChatAssistantPage } from './components/ChatAssistantPage';
import { CompleteProfilePage } from './components/CompleteProfilePage';
import { ProfilePage } from './components/ProfilePage';
import { UserHomePage } from './components/UserHomePage';
import { ClinicMessagesPage } from './components/ClinicMessagesPage';
import { PatientTreatmentPlanPage } from './components/PatientTreatmentPlanPage';
import { UserAppointmentsPage } from './components/UserAppointmentsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Desktop />} />
      <Route path="/faq" element={<FAQPage />} />
      <Route path="/signup" element={<LoginPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/login-form" element={<LoginFormPage />} />
      <Route path="/home" element={<UserHomePage />} />
      <Route path="/chat" element={<ChatAssistantPage />} />
      <Route path="/messages" element={<ClinicMessagesPage />} />
      <Route path="/appointments" element={<UserAppointmentsPage />} />
      <Route path="/treatment-plan" element={<PatientTreatmentPlanPage />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/complete-profile" element={<CompleteProfilePage />} />
    </Routes>
  );
}
