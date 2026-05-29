import { CalendarCheck2, ClipboardList, Home, LogOut, MessageCircle, MessageSquare, PlusSquare } from "lucide-react";
import { NavLink, useNavigate } from "react-router";
import type { ReactNode } from "react";
import { toApiUrl } from "../lib/api";
import { LogoutConfirmDialog } from "./LogoutConfirmDialog";
import { OdontoXBrand } from "./OdontoXBrand";

type Chat = {
  id: number;
  title: string;
};

type Profile = {
  first_name?: string | null;
  full_name?: string | null;
  phone?: string | null;
  profile_picture_url?: string | null;
};

export function PatientSidebar({
  profile,
  chats = [],
  clinicLabel,
  onCreateChat,
  onLogout,
  children,
}: {
  profile?: Profile | null;
  chats?: Chat[];
  clinicLabel?: string;
  onCreateChat?: () => void;
  onLogout: () => void;
  children?: ReactNode;
}) {
  const navigate = useNavigate();

  return (
    <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-white/30 bg-white/12 backdrop-blur-2xl">
      <OdontoXBrand to="/home" className="px-4 py-5" logoClassName="size-9" textClassName="text-[22px]" />

      <div className="mx-3 border-t border-white/25 py-3 text-center text-[11px] text-white/78">
        {clinicLabel || (profile?.phone ? "Clinic connected" : "No clinic")}
      </div>

      <nav className="mt-12 border-b border-white/12">
        <NavLink
          to="/home"
          className={({ isActive }) =>
            `relative flex h-9 items-center gap-2 border-t border-white/12 px-4 text-[13px] transition hover:bg-white/10 hover:text-white ${
              isActive ? "bg-white/10 text-white" : "text-white/82"
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? <span className="absolute -left-1 h-7 w-2 rounded-r-md bg-white" /> : null}
              <Home size={14} strokeWidth={1.8} />
              Home page
            </>
          )}
        </NavLink>

        <NavLink
          to="/messages"
          className={({ isActive }) =>
            `relative flex h-9 items-center gap-2 border-t border-white/12 px-4 text-[13px] transition hover:bg-white/10 hover:text-white ${
              isActive ? "bg-white/10 text-white" : "text-white/82"
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? <span className="absolute -left-1 h-7 w-2 rounded-r-md bg-white" /> : null}
              <MessageCircle size={15} strokeWidth={1.8} />
              Messages
            </>
          )}
        </NavLink>

        <NavLink
          to="/appointments"
          className={({ isActive }) =>
            `relative flex h-9 items-center gap-2 border-t border-white/12 px-4 text-[13px] transition hover:bg-white/10 hover:text-white ${
              isActive ? "bg-white/10 text-white" : "text-white/82"
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? <span className="absolute -left-1 h-7 w-2 rounded-r-md bg-white" /> : null}
              <CalendarCheck2 size={15} strokeWidth={1.8} />
              View Appointments
            </>
          )}
        </NavLink>

        <div className="px-5 py-2 text-[11px] text-white/78">AI-Assistant</div>

        <button
          type="button"
          onClick={onCreateChat}
          className="flex h-9 w-full items-center gap-2 px-5 text-left text-[13px] font-bold text-white transition hover:bg-white/10"
        >
          <PlusSquare size={15} strokeWidth={1.8} />
          New chat
        </button>

        <NavLink
          to="/treatment-plan"
          className={({ isActive }) =>
            `relative flex h-9 items-center gap-2 border-t border-white/12 px-4 text-[13px] transition hover:bg-white/10 hover:text-white ${
              isActive ? "bg-white/10 text-white" : "text-white/82"
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? <span className="absolute -left-1 h-7 w-2 rounded-r-md bg-white" /> : null}
              <ClipboardList size={15} strokeWidth={1.8} />
              Treatment Plan
            </>
          )}
        </NavLink>
      </nav>

      <div className="flex min-h-0 flex-1 flex-col">
        <p className="px-6 py-2 text-[11px] text-white/85">Your chats</p>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pr-1">
          {chats.map((chat) => (
            <button
              key={chat.id}
              type="button"
              onClick={() => navigate("/chat", { state: { chatId: chat.id } })}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[12px] text-white/65 transition hover:bg-white/10 hover:text-white"
            >
              <MessageSquare size={13} strokeWidth={1.8} />
              <span className="truncate">{chat.title}</span>
            </button>
          ))}
          {children}
        </div>
      </div>

      <div className="mx-3 border-t border-white/18 px-2 py-4">
        <button
          type="button"
          onClick={() => navigate("/profile")}
          className="flex w-full items-center gap-2 rounded-md text-left transition hover:bg-white/10"
        >
          {profile?.profile_picture_url ? (
            <img
              src={toApiUrl(profile.profile_picture_url)}
              alt={profile.full_name || "User"}
              className="h-9 w-9 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-sm font-bold text-white">
              {(profile?.first_name || "U").charAt(0).toUpperCase()}
            </div>
          )}
          <p className="min-w-0 flex-1 truncate text-[12px] font-bold text-white">
            {profile?.full_name || "User"}
          </p>
        </button>
        <LogoutConfirmDialog onConfirm={onLogout}>
          <button
            type="button"
            className="mt-5 flex w-full items-center justify-center gap-2 text-[13px] font-extrabold text-white transition hover:text-white/80"
          >
            Logout
            <LogOut size={16} strokeWidth={2.2} />
          </button>
        </LogoutConfirmDialog>
      </div>
    </aside>
  );
}
