import { createBrowserRouter } from 'react-router';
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

export const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    children: [
      { index: true, Component: Dashboard },
      { path: 'patients', Component: Patients },
      { path: 'patients/:patientId', Component: PatientDetail },
      { path: 'appointments', Component: Appointments },
      { path: 'schedules', Component: Schedules },
      { path: 'review-queue', Component: ReviewQueue },
      { path: 'chat', Component: Chat },
      { path: 'messages', Component: Messages },
      { path: 'profile', Component: Profile },
    ],
  },
]);
