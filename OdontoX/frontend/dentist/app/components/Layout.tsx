import { Navigate, Outlet, NavLink, Link, useNavigate } from 'react-router';
import { Home, Users, Calendar, FileText, LogOut, MessageSquare, Mail } from 'lucide-react';
import { clearStoredToken, getStoredToken, getStoredUser } from '../../../app/lib/auth';
import imgBe4Dd94603F94635Af36F0557Da9B75511 from '../../imports/HomeScreen/00a46689821f7494df2d25aa6b9afd3ca8cc7a2e.png';
import imgEllipse9 from '../../imports/HomeScreen/54e46d4e5633b25d6d4cc1272bc7c76eb93a7474.png';

export function Layout() {
  const navigate = useNavigate();
  const token = getStoredToken();
  const user = getStoredUser();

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
        <div className="flex items-center gap-3 px-6 py-8">
          <img alt="DontoX Logo" className="size-[60px] object-contain" src={imgBe4Dd94603F94635Af36F0557Da9B75511} />
          <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[36px] text-white tracking-[-0.72px]">dontoX</h1>
        </div>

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
            <img alt="" className="size-[60px] rounded-full object-cover" src={imgEllipse9} />
            <div>
              <p className="font-['Inter:Bold',sans-serif] font-bold text-white text-[15px]">{user.full_name || 'Dentist'}</p>
              <p className="font-['Inter:Regular',sans-serif] text-white/70 text-[12px]">{user.email}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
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
    </div>
  );
}
