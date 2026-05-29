import { createBrowserRouter } from 'react-router';
import Desktop from '../imports/Desktop2';
import { AboutUsPage } from './components/AboutUsPage';
import { FAQPage } from './components/FAQPage';
import { LoginPage } from './components/LoginPage';
import { LoginFormPage } from './components/LoginFormPage';
import { ChatAssistantPage } from './components/ChatAssistantPage';
import { CompleteProfilePage } from './components/CompleteProfilePage';
import { ProfilePage } from './components/ProfilePage';
import { UserHomePage } from './components/UserHomePage';
import { UserAppointmentsPage } from './components/UserAppointmentsPage';

export const router = createBrowserRouter([
  {
    path: '/',
    Component: Desktop,
  },
  {
    path: '/faq',
    Component: FAQPage,
  },
  {
    path: '/about',
    Component: AboutUsPage,
  },
  {
    path: '/signup',
    Component: LoginPage,
  },
  {
    path: '/login',
    Component: LoginPage,
  },
  {
    path: '/login-form',
    Component: LoginFormPage,
  },
  {
    path: '/home',
    Component: UserHomePage,
  },
  {
    path: '/chat',
    Component: ChatAssistantPage,
  },
  {
    path: '/appointments',
    Component: UserAppointmentsPage,
  },
  {
    path: '/profile',
    Component: ProfilePage,
  },
  {
    path: '/complete-profile',
    Component: CompleteProfilePage,
  },
]);
