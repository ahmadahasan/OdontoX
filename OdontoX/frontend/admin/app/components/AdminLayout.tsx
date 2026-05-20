import { Outlet, Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useEffect, useState } from 'react';
import { Home, Building2, Users, LogOut, Search } from 'lucide-react';
import { clearStoredToken, getStoredToken, getStoredUser } from '../lib/auth';
import { ApiError, apiRequest } from '../../../app/lib/api';
import imgLogo from "../../imports/HomeScreenFinishProfile/00a46689821f7494df2d25aa6b9afd3ca8cc7a2e.png";
import imgProfile from "../../imports/HomeScreenFinishProfile/54e46d4e5633b25d6d4cc1272bc7c76eb93a7474.png";

export function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const token = getStoredToken();
  const user = getStoredUser();
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    if (!token || user?.role !== 'admin') {
      clearStoredToken();
      setAuthChecked(true);
      return;
    }

    let cancelled = false;
    apiRequest<{ data: { role?: string } }>('/profile', { token })
      .then((response) => {
        if (cancelled) return;
        if (response.data?.role !== 'admin') {
          clearStoredToken();
          navigate('/admin/login', { replace: true });
          return;
        }
        setAuthChecked(true);
      })
      .catch((requestError) => {
        if (cancelled) return;
        if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
          clearStoredToken();
          navigate('/admin/login', { replace: true });
          return;
        }
        setAuthChecked(true);
      });

    return () => {
      cancelled = true;
    };
  }, [navigate, token, user?.role]);

  if (!authChecked) {
    return <div className="min-h-screen bg-black" />;
  }

  if (!token || user?.role !== 'admin') {
    return <Navigate to="/admin/login" replace />;
  }

  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  const handleLogout = () => {
    clearStoredToken();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="bg-black relative min-h-screen w-full">
      {/* Sidebar */}
      <div className="absolute bg-[rgba(217,217,217,0.35)] border border-solid border-white h-full left-0 rounded-br-[32px] rounded-tr-[32px] top-0 w-[277px]">
        {/* Logo Section */}
        <div className="absolute left-[23px] top-[27px]">
          <div className="flex items-center gap-3">
            <div className="h-[60px] w-[61px]">
              <img alt="DontoX Logo" className="size-full object-contain" src={imgLogo} />
            </div>
            <div className="font-['Inter:Bold',sans-serif] font-bold text-[36px] text-white tracking-[-0.72px]">
              dontoX
            </div>
          </div>
        </div>

        {/* Divider */}
        <div className="absolute h-0 left-[20px] top-[119px] w-[249px]">
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 249 1">
            <line stroke="white" x2="249" y1="0.5" y2="0.5" />
          </svg>
        </div>

        {/* Navigation */}
        <nav className="absolute left-[23px] top-[150px] w-[231px] space-y-2">
          <Link
            to="/admin"
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              isActive('/admin') && location.pathname === '/admin'
                ? 'bg-[rgba(255,255,255,0.2)]'
                : 'hover:bg-[rgba(255,255,255,0.1)]'
            }`}
          >
            <Home size={20} color="white" />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-white">
              Dashboard
            </span>
          </Link>

          <Link
            to="/admin/search"
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors relative ${
              isActive('/admin/search')
                ? 'bg-[rgba(255,255,255,0.2)]'
                : 'hover:bg-[rgba(255,255,255,0.1)]'
            }`}
          >
            {isActive('/admin/search') && (
              <div className="absolute bg-[#d9d9d9] h-[35px] left-[-23px] rounded-br-[7px] rounded-tr-[7px] top-1/2 -translate-y-1/2 w-[9px]" />
            )}
            <Search size={20} color="white" />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-white">
              Search
            </span>
          </Link>

          <Link
            to="/admin/clinics"
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors relative ${
              isActive('/admin/clinics')
                ? 'bg-[rgba(255,255,255,0.2)]'
                : 'hover:bg-[rgba(255,255,255,0.1)]'
            }`}
          >
            {isActive('/admin/clinics') && (
              <div className="absolute bg-[#d9d9d9] h-[35px] left-[-23px] rounded-br-[7px] rounded-tr-[7px] top-1/2 -translate-y-1/2 w-[9px]" />
            )}
            <Building2 size={20} color="white" />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-white">
              Clinics
            </span>
          </Link>

          <Link
            to="/admin/patients"
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              isActive('/admin/patients')
                ? 'bg-[rgba(255,255,255,0.2)]'
                : 'hover:bg-[rgba(255,255,255,0.1)]'
            }`}
          >
            <Users size={20} color="white" />
            <span className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-white">
              All Patients
            </span>
          </Link>
        </nav>

        {/* Profile Section */}
        <div className="absolute bottom-8 left-[23px] w-[231px]">
          <div className="h-0 w-[249px] mb-6">
            <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 249 1">
              <line stroke="white" strokeOpacity="0.22" x2="249" y1="0.5" y2="0.5" />
            </svg>
          </div>

          <div className="flex items-center gap-3 mb-4">
            <img alt="Admin" className="size-[60px] rounded-full" src={imgProfile} />
            <div className="font-['Inter:Bold',sans-serif] font-bold text-[18px] text-white">
              {user.full_name || 'Admin User'}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-2 hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition-colors w-full"
          >
            <LogOut size={20} color="white" />
            <span className="font-['Inter:Black',sans-serif] font-black text-[18px] text-white">
              Logout
            </span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="absolute bg-[rgba(217,217,217,0.32)] border border-solid border-white h-[calc(100%-56px)] left-[305px] rounded-tl-[32px] top-[28px] right-[28px] overflow-auto">
        <Outlet />
      </div>
    </div>
  );
}
