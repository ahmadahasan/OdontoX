import { Navigate, Outlet, NavLink, Link, useNavigate } from 'react-router';
import { useEffect, useState } from 'react';
import { Home, Users, Calendar, FileText, LogOut, MessageSquare, Mail } from 'lucide-react';
import { clearStoredToken, getStoredToken, getStoredUser } from '../lib/auth';
import { ApiError, apiRequest, toApiUrl } from '../../../app/lib/api';
import imgBe4Dd94603F94635Af36F0557Da9B75511 from '../../imports/HomeScreen/00a46689821f7494df2d25aa6b9afd3ca8cc7a2e.png';

type ProfileResponse = {
  success: boolean;
  data: {
    profile_picture_url?: string | null;
    role?: string;
  };
};

function initialsForName(name?: string | null) {
  const parts = String(name || 'Dentist')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (parts[0]?.[0] || 'D').toUpperCase() + (parts[1]?.[0] || '').toUpperCase();
}

export function Layout() {
  const navigate = useNavigate();
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [profilePictureUrl, setProfilePictureUrl] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const token = getStoredToken();
  const user = getStoredUser();

  useEffect(() => {
    if (!token || user?.role !== 'dentist') {
      clearStoredToken();
      setAuthChecked(true);
      return;
    }

    let cancelled = false;
    const refreshProfilePicture = () => {
      apiRequest<ProfileResponse>('/profile', { token })
        .then((response) => {
          if (!cancelled) {
            if (response.data.role !== 'dentist') {
              clearStoredToken();
              navigate('/dentist/login', { replace: true });
              return;
            }
            setProfilePictureUrl(response.data.profile_picture_url || null);
            setAuthChecked(true);
          }
        })
        .catch((requestError) => {
          if (!cancelled) {
            if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
              clearStoredToken();
              navigate('/dentist/login', { replace: true });
              return;
            }
            setProfilePictureUrl(null);
            setAuthChecked(true);
          }
        });
    };

    refreshProfilePicture();
    window.addEventListener('odontox:profile-updated', refreshProfilePicture);

    return () => {
      cancelled = true;
      window.removeEventListener('odontox:profile-updated', refreshProfilePicture);
    };
  }, [navigate, token, user?.role]);

  if (!authChecked) {
    return <div className="min-h-screen bg-black" />;
  }

  if (!token || user?.role !== 'dentist') {
    return <Navigate to="/dentist/login" replace />;
  }

  const handleLogout = () => {
    clearStoredToken();
    navigate('/dentist/login', { replace: true });
  };

  return (
    <div className="bg-black relative min-h-screen w-full flex">
      <aside className="bg-[rgba(217,217,217,0.35)] border border-solid border-white min-h-screen rounded-br-[32px] rounded-tr-[32px] w-[277px] flex flex-col">
        <Link to="/dentist" className="flex items-center gap-3 px-6 py-8">
          <img alt="DontoX Logo" className="size-[60px] object-contain" src={imgBe4Dd94603F94635Af36F0557Da9B75511} />
          <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[36px] text-white tracking-[-0.72px]">dontoX</h1>
        </Link>

        <div className="h-px bg-white mb-4" />

        <nav className="flex-1 flex flex-col gap-1 px-4">
          <NavLink
            to="/dentist"
            end
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                isActive ? 'bg-[#d9d9d9] text-black' : 'text-white hover:bg-white/10'
              }`
            }
          >
            <Home size={20} />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">Dashboard</span>
          </NavLink>

          <NavLink
            to="/dentist/patients"
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                isActive ? 'bg-[#d9d9d9] text-black' : 'text-white hover:bg-white/10'
              }`
            }
          >
            <Users size={20} />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">Patients</span>
          </NavLink>

          <NavLink
            to="/dentist/appointments"
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                isActive ? 'bg-[#d9d9d9] text-black' : 'text-white hover:bg-white/10'
              }`
            }
          >
            <Calendar size={20} />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">Appointments</span>
          </NavLink>

          

          <NavLink
            to="/dentist/review-queue"
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                isActive ? 'bg-[#d9d9d9] text-black' : 'text-white hover:bg-white/10'
              }`
            }
          >
            <FileText size={20} />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">Review Queue</span>
          </NavLink>

          <NavLink
            to="/dentist/chat"
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                isActive ? 'bg-[#d9d9d9] text-black' : 'text-white hover:bg-white/10'
              }`
            }
          >
            <MessageSquare size={20} />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">AI Assistant</span>
          </NavLink>

          <NavLink
            to="/dentist/messages"
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                isActive ? 'bg-[#d9d9d9] text-black' : 'text-white hover:bg-white/10'
              }`
            }
          >
            <Mail size={20} />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[16px]">Messages</span>
          </NavLink>

        
        </nav>

        <div className="h-px bg-white/20 mx-4 mb-4" />

        <div className="px-4 pb-6">
          <Link to="/dentist/profile" className="flex items-center gap-3 mb-4 hover:bg-white/10 rounded-lg p-2 transition-colors">
            {profilePictureUrl ? (
              <img
                alt={user.full_name || 'Dentist'}
                className="size-[60px] rounded-full object-cover"
                src={toApiUrl(profilePictureUrl)}
              />
            ) : (
              <div className="flex size-[60px] items-center justify-center rounded-full bg-white/15 text-lg font-bold text-white">
                {initialsForName(user.full_name)}
              </div>
            )}
            <div>
              <p className="font-['Inter:Bold',sans-serif] font-bold text-white text-[15px]">{user.full_name || 'Dentist'}</p>
              <p className="font-['Inter:Regular',sans-serif] text-white/70 text-[12px]">{user.email}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            className="flex items-center gap-2 px-4 py-2 text-white hover:bg-white/10 rounded-lg transition-colors w-full"
          >
            <LogOut size={18} />
            <span className="font-['Inter:Medium',sans-serif] text-[16px]">Logout</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
      {logoutConfirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 text-white">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="dentist-logout-confirm-title"
            aria-describedby="dentist-logout-confirm-description"
            className="w-full max-w-[420px] rounded-[18px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-6 shadow-2xl backdrop-blur-[15px]"
          >
            <h2 id="dentist-logout-confirm-title" className="text-lg font-extrabold">
              Log out?
            </h2>
            <p id="dentist-logout-confirm-description" className="mt-2 text-sm leading-5 text-white/70">
              Are you sure you want to log out of your account?
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(false)}
                className="rounded-lg border border-white/45 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogoutConfirmOpen(false);
                  handleLogout();
                }}
                className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-[#333] transition hover:bg-white/85"
              >
                Confirm logout
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
