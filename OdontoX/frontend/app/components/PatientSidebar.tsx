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

type PatientSidebarNavItem = "home" | "messages" | "appointments" | "treatment-plan";

export function PatientSidebar({
  profile,
  chats = [],
  clinicLabel,
  onCreateChat,
  onLogout,
  hiddenNavItems = [],
  disabledNavItems = [],
  disableNewChat = false,
  children,
}: {
  profile?: Profile | null;
  chats?: Chat[];
  clinicLabel?: string;
  onCreateChat?: () => void;
  onLogout: () => void;
  hiddenNavItems?: PatientSidebarNavItem[];
  disabledNavItems?: PatientSidebarNavItem[];
  disableNewChat?: boolean;
  children?: ReactNode;
}) {
  const navigate = useNavigate();
  const hiddenNavItemsSet = new Set(hiddenNavItems);
  const disabledNavItemsSet = new Set(disabledNavItems);

  function renderNavItem({
    id,
    to,
    icon,
    label,
  }: {
    id: PatientSidebarNavItem;
    to: string;
    icon: ReactNode;
    label: string;
  }) {
    if (hiddenNavItemsSet.has(id)) {
      return null;
    }

    if (disabledNavItemsSet.has(id)) {
      return (
        <button
          type="button"
          disabled
            className="relative flex h-9 w-full cursor-not-allowed items-center gap-2 border-t border-[var(--odontox-border)] px-4 text-left text-[13px] text-[var(--odontox-text-soft)]/65"
        >
          {icon}
          {label}
        </button>
      );
    }

    return (
      <NavLink
        to={to}
        className={({ isActive }) =>
          `relative flex h-9 items-center gap-2 border-t border-[var(--odontox-border)] px-4 text-[13px] transition hover:bg-[var(--odontox-surface-strong)] hover:text-[var(--odontox-text)] ${
            isActive ? "bg-[var(--odontox-primary-strong)] text-white" : "text-[var(--odontox-text-muted)]"
          }`
        }
      >
        {({ isActive }) => (
          <>
            {isActive ? <span className="absolute -left-1 h-7 w-2 rounded-r-md bg-[var(--odontox-primary)]" /> : null}
            {icon}
            {label}
          </>
        )}
      </NavLink>
    );
  }

  return (
    <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-[var(--odontox-border)] bg-[var(--odontox-surface)] shadow-[0_24px_80px_rgba(0,0,0,0.28)] backdrop-blur-[15px]">
      <OdontoXBrand to="/home" className="px-4 py-5" logoClassName="size-9" textClassName="text-[22px]" />

      <div className="mx-3 border-t border-[var(--odontox-border)] py-3 text-center text-[11px] text-[var(--odontox-text-muted)]">
        {clinicLabel || (profile?.phone ? "Clinic connected" : "No clinic")}
      </div>

      <nav className="mt-12 border-b border-[var(--odontox-border)]">
        {renderNavItem({
          id: "home",
          to: "/home",
          icon: <Home size={14} strokeWidth={1.8} />,
          label: "Home page",
        })}

        {renderNavItem({
          id: "messages",
          to: "/messages",
          icon: <MessageCircle size={15} strokeWidth={1.8} />,
          label: "Messages",
        })}

        {renderNavItem({
          id: "appointments",
          to: "/appointments",
          icon: <CalendarCheck2 size={15} strokeWidth={1.8} />,
          label: "View Appointments",
        })}

        <div className="px-5 py-2 text-[11px] text-[var(--odontox-text-muted)]">AI-Assistant</div>

        <button
          type="button"
          onClick={onCreateChat}
          disabled={disableNewChat}
          className={`flex h-9 w-full items-center gap-2 px-5 text-left text-[13px] font-bold transition ${
            disableNewChat
              ? "cursor-not-allowed text-[var(--odontox-text-soft)]/65"
              : "text-[var(--odontox-text)] hover:bg-[var(--odontox-surface-strong)]"
          }`}
        >
          <PlusSquare size={15} strokeWidth={1.8} />
          New chat
        </button>

        {renderNavItem({
          id: "treatment-plan",
          to: "/treatment-plan",
          icon: <ClipboardList size={15} strokeWidth={1.8} />,
          label: "Treatment Plan",
        })}
      </nav>

      <div className="flex min-h-0 flex-1 flex-col">
        <p className="px-6 py-2 text-[11px] text-[var(--odontox-text-muted)]">Your chats</p>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pr-1">
          {chats.map((chat) => (
            <button
              key={chat.id}
              type="button"
              onClick={() => navigate("/chat", { state: { chatId: chat.id } })}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[12px] text-[var(--odontox-text-muted)] transition hover:bg-[var(--odontox-surface-strong)] hover:text-[var(--odontox-text)]"
            >
              <MessageSquare size={13} strokeWidth={1.8} />
              <span className="truncate">{chat.title}</span>
            </button>
          ))}
          {children}
        </div>
      </div>

      <div className="mx-3 border-t border-[var(--odontox-border)] px-2 py-4">
        <button
          type="button"
          onClick={() => navigate("/profile")}
          className="flex w-full items-center gap-2 rounded-md text-left transition hover:bg-[var(--odontox-surface-strong)]"
        >
          {profile?.profile_picture_url ? (
            <img
              src={toApiUrl(profile.profile_picture_url)}
              alt={profile.full_name || "User"}
              className="h-9 w-9 rounded-full border border-[var(--odontox-border-strong)] object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface-strong)] text-sm font-bold text-[var(--odontox-text)]">
              {(profile?.first_name || "U").charAt(0).toUpperCase()}
            </div>
          )}
          <p className="min-w-0 flex-1 truncate text-[12px] font-bold text-[var(--odontox-text)]">
            {profile?.full_name || "User"}
          </p>
        </button>
        <LogoutConfirmDialog onConfirm={onLogout}>
          <button
            type="button"
            className="mt-5 flex w-full items-center justify-center gap-2 text-[13px] font-extrabold text-[var(--odontox-text)] transition hover:text-[var(--odontox-primary)]"
          >
            Logout
            <LogOut size={16} strokeWidth={2.2} />
          </button>
        </LogoutConfirmDialog>
      </div>
    </aside>
  );
}
