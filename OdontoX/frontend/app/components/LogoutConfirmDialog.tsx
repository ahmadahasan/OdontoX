import { cloneElement, isValidElement, useState } from "react";
import type { MouseEvent, ReactElement } from "react";
import { createPortal } from "react-dom";

export function LogoutConfirmDialog({
  children,
  onConfirm,
}: {
  children: ReactElement<{ onClick?: (event: MouseEvent<HTMLElement>) => void }>;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);

  const trigger = isValidElement(children)
    ? cloneElement(children, {
        onClick: (event: MouseEvent<HTMLElement>) => {
          children.props.onClick?.(event);
          if (!event.defaultPrevented) {
            setOpen(true);
          }
        },
      })
    : children;

  const dialog = open
    ? createPortal(
        <div className="fixed inset-0 z-[9999] flex min-h-screen items-center justify-center bg-[#020617]/78 px-4 text-[var(--odontox-text)] backdrop-blur-xl">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            aria-describedby="logout-confirm-description"
            className="w-full max-w-[420px] rounded-[24px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.38)] backdrop-blur-[15px]"
          >
            <h2 id="logout-confirm-title" className="text-lg font-extrabold text-[var(--odontox-text)]">
              Log out?
            </h2>
            <p id="logout-confirm-description" className="mt-2 text-sm leading-5 text-[var(--odontox-text-muted)]">
              Are you sure you want to log out of your account?
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-[var(--odontox-border-strong)] px-4 py-2 text-sm font-bold text-[var(--odontox-text)] transition hover:bg-[var(--odontox-surface-strong)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onConfirm();
                }}
                className="rounded-lg bg-[var(--odontox-primary)] px-4 py-2 text-sm font-bold text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white"
              >
                Confirm logout
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )
    : null;

  return (
    <>
      {trigger}
      {dialog}
    </>
  );
}
