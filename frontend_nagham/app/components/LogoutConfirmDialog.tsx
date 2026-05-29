import { cloneElement, isValidElement, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { MouseEvent, ReactElement } from "react";

export function LogoutConfirmDialog({
  children,
  onConfirm,
  }: {
  children: ReactElement<{ onClick?: (event: MouseEvent<HTMLElement>) => void }>;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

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

  return (
    <>
      {trigger}
      {open && mounted
        ? createPortal(
            <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-white/6 px-4 text-white backdrop-blur-xl">
              <section
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="logout-confirm-title"
                aria-describedby="logout-confirm-description"
                className="w-full max-w-[420px] rounded-[24px] border border-white/25 bg-white/10 p-6 shadow-2xl backdrop-blur-2xl"
              >
                <h2 id="logout-confirm-title" className="text-lg font-extrabold">
                  Log out?
                </h2>
                <p id="logout-confirm-description" className="mt-2 text-sm leading-5 text-white/70">
                  Are you sure you want to log out of your account?
                </p>
                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-lg border border-white/45 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onConfirm();
                    }}
                    className="logout-confirm-accept rounded-lg bg-white px-4 py-2 text-sm font-bold text-[#333] transition hover:bg-white/85"
                  >
                    Confirm logout
                  </button>
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
