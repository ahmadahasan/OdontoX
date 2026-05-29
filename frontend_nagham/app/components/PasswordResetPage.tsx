import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router";
import { ApiError, apiRequest } from "../lib/api";
import { OdontoXBrand } from "./OdontoXBrand";

type PasswordResetPageProps = {
  role: "patient" | "dentist" | "admin";
  title: string;
  subtitle: string;
  loginPath: string;
};

type RequestResponse = {
  success: boolean;
  message: string;
  data?: {
    expires_in_seconds?: number;
    resend_cooldown_seconds?: number;
  };
};

type VerifyResponse = {
  success: boolean;
  data: {
    reset_token: string;
    expires_in_seconds: number;
  };
};

const genericRequestMessage =
  "If an account matches that email, a password reset code has been sent.";

export function PasswordResetPage({ role, title, subtitle, loginPath }: PasswordResetPageProps) {
  const [step, setStep] = useState<"request" | "verify" | "complete" | "done">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const resetPath = `/auth/${role}/password-reset`;

  async function requestCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      const response = await apiRequest<RequestResponse>(`${resetPath}/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      setMessage(response.message || genericRequestMessage);
      setCooldown(response.data?.resend_cooldown_seconds || 60);
      setStep("verify");
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to request a reset code right now.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      const response = await apiRequest<VerifyResponse>(`${resetPath}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });

      setResetToken(response.data.reset_token);
      setMessage("Code verified. Set a new password to finish.");
      setStep("complete");
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to verify that code right now.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function completeReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setSubmitting(true);

    try {
      await apiRequest(`${resetPath}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          reset_token: resetToken,
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });

      setMessage("Password reset successfully. Use your new password to log in.");
      setStep("done");
      setCode("");
      setResetToken("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to reset your password right now.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-black px-6 py-8 text-white">
      <div className="mx-auto flex w-full max-w-[1180px] items-center justify-between border-b border-white/30 pb-5">
        <OdontoXBrand to="/" />
        <Link to={loginPath} className="text-sm text-white/65 hover:text-white">
          Back to login
        </Link>
      </div>

      <main className="mx-auto flex min-h-[calc(100vh-120px)] max-w-[1180px] items-center justify-center">
        <section className="w-full max-w-[520px] rounded-[28px] border border-white/30 bg-white/5 px-8 py-10 shadow-2xl backdrop-blur-sm">
          <p className="mb-3 text-center text-[13px] font-medium uppercase tracking-[0.18em] text-white/50">
            Password recovery
          </p>
          <h1 className="text-center text-[36px] font-bold tracking-tight">{title}</h1>
          <p className="mx-auto mt-4 max-w-[360px] text-center text-sm leading-6 text-white/60">
            {subtitle}
          </p>

          {step === "request" ? (
            <form onSubmit={requestCode} className="mt-9 space-y-7">
              <label className="block">
                <span className="mb-2 block text-sm text-white/75">Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full border-b border-white/70 bg-transparent px-1 py-3 text-white outline-none"
                  required
                />
              </label>

              <button
                type="submit"
                disabled={!email || submitting}
                className="w-full rounded-full border border-white/50 bg-white px-8 py-3 font-medium text-black transition hover:bg-white/90 disabled:opacity-50"
              >
                {submitting ? "Sending..." : "Send reset code"}
              </button>
            </form>
          ) : null}

          {step === "verify" ? (
            <form onSubmit={verifyCode} className="mt-9 space-y-7">
              <label className="block">
                <span className="mb-2 block text-sm text-white/75">Verification code</span>
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  className="w-full border-b border-white/70 bg-transparent px-1 py-3 text-center text-[24px] tracking-[0.35em] text-white outline-none"
                  required
                />
              </label>

              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={submitting || cooldown > 0}
                  onClick={() => void requestCode()}
                  className="flex-1 rounded-full border border-white/30 px-4 py-3 text-sm text-white transition hover:bg-white/10 disabled:opacity-45"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                </button>
                <button
                  type="submit"
                  disabled={code.length !== 6 || submitting}
                  className="flex-1 rounded-full border border-white/50 bg-white px-4 py-3 font-medium text-black transition hover:bg-white/90 disabled:opacity-50"
                >
                  {submitting ? "Checking..." : "Verify"}
                </button>
              </div>
            </form>
          ) : null}

          {step === "complete" ? (
            <form onSubmit={completeReset} className="mt-9 space-y-7">
              <label className="block">
                <span className="mb-2 block text-sm text-white/75">New password</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="w-full border-b border-white/70 bg-transparent px-1 py-3 text-white outline-none"
                  required
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-sm text-white/75">Confirm new password</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="w-full border-b border-white/70 bg-transparent px-1 py-3 text-white outline-none"
                  required
                />
              </label>

              <button
                type="submit"
                disabled={!newPassword || !confirmPassword || submitting}
                className="w-full rounded-full border border-white/50 bg-white px-8 py-3 font-medium text-black transition hover:bg-white/90 disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Set new password"}
              </button>
            </form>
          ) : null}

          {step === "done" ? (
            <div className="mt-9">
              <Link
                to={loginPath}
                className="block w-full rounded-full border border-white/50 bg-white px-8 py-3 text-center font-medium text-black transition hover:bg-white/90"
              >
                Return to login
              </Link>
            </div>
          ) : null}

          {message ? (
            <div className="mt-7 rounded-[16px] border border-emerald-300/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
              {message}
            </div>
          ) : null}
          {error ? (
            <div className="mt-7 rounded-[16px] border border-rose-300/50 bg-rose-500/15 px-4 py-3 text-sm text-rose-100">
              {error}
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
