import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest } from "../lib/api";
import { getStoredToken, getStoredUser, setStoredToken, setStoredUser } from "../lib/auth";
import { getGoogleClientId, renderGoogleSignInButton } from "../lib/googleAuth";
import { OdontoXBrand } from "./OdontoXBrand";
import { PublicSupportWidget } from "./PublicSupportWidget";

type RegisterResponse = {
  success: boolean;
  data: {
    token: string;
    user: {
      id: number;
      full_name: string;
      email: string;
      role?: string;
      requires_phone_setup?: boolean;
    };
  };
};

function Navbar() {
  return (
    <div className="mx-auto flex w-full max-w-[1240px] items-center justify-between border-b border-white/30 pb-4">
      <OdontoXBrand to="/" />
      <div className="hidden gap-10 text-[18px] text-white/55 md:flex">
        <a href="/#model" className="hover:text-white">
          Our AI Model
        </a>
        <a href="/#features" className="hover:text-white">
          Features
        </a>
        <Link to="/login-form" className="hover:text-white">
          Login
        </Link>
        <Link to="/about" className="hover:text-white">
          About Us
        </Link>
      </div>
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    password: "",
    confirm_password: "",
    agree_to_terms: false,
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleConfigured = Boolean(getGoogleClientId());

  useEffect(() => {
    if (!getStoredToken()) {
      return;
    }

    const storedUser = getStoredUser();
    if (storedUser?.role === "admin") {
      navigate("/admin");
      return;
    }

    if (storedUser?.role === "dentist") {
      navigate("/dentist");
      return;
    }

    navigate("/home");
  }, [navigate]);

  const canSubmit = useMemo(
    () =>
      form.first_name &&
      form.last_name &&
      form.email &&
      form.password &&
      form.confirm_password &&
      form.agree_to_terms,
    [form],
  );

  useEffect(() => {
    if (!googleConfigured || !googleButtonRef.current) {
      return;
    }

    void renderGoogleSignInButton({
      container: googleButtonRef.current,
      text: "signup_with",
      onSuccess: (redirectPath) => {
        setGoogleSubmitting(false);
        navigate(redirectPath);
      },
      onError: (googleError) => {
        setGoogleSubmitting(false);
        setError(
          googleError instanceof Error
            ? googleError.message
            : "Unable to sign in with Google right now.",
        );
      },
    });
  }, [googleConfigured, navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const response = await apiRequest<RegisterResponse>("/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      setStoredToken(response.data.token);
      setStoredUser(response.data.user);
      navigate(response.data.user?.requires_phone_setup ? "/complete-profile" : "/home");
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to create your account right now.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="public-black-theme flex min-h-screen flex-col overflow-hidden bg-black px-6 py-6 text-white lg:px-8 lg:py-8">
        <Navbar />

        <main className="mx-auto flex w-full max-w-[1240px] flex-1 items-center justify-center py-2">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-[560px] rounded-[34px] border border-white/30 bg-white/6 px-5 py-4 shadow-[0_20px_90px_rgba(0,0,0,0.24)] backdrop-blur-2xl sm:px-7"
          >
            <p className="text-center text-[11px] uppercase tracking-[0.3em] text-white/45">
              Patient Registration
            </p>
            <h1 className="mt-1 text-center text-[clamp(1.9rem,2.8vw,3rem)] font-extrabold tracking-tight">
              SIGN UP
            </h1>
            <p className="mx-auto mt-1 max-w-[360px] text-center text-[11px] leading-4 text-white/55">
              Create your OdontoX patient account to upload X-rays and receive AI-assisted analysis.
            </p>

            <div className="mt-3 grid gap-2 md:grid-cols-2">
              <label className="space-y-0.5">
                <span className="text-xs text-white/80">Email</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, email: event.target.value }))
                  }
                  className="w-full border-b border-white/45 bg-transparent px-1 py-1.5 text-white outline-none"
                />
              </label>

              <label className="space-y-0.5">
                <span className="text-xs text-white/80">First name</span>
                <input
                  value={form.first_name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, first_name: event.target.value }))
                  }
                  className="w-full border-b border-white/45 bg-transparent px-1 py-1.5 text-white outline-none"
                />
              </label>

              <label className="space-y-0.5">
                <span className="text-xs text-white/80">Password</span>
                <input
                  type="password"
                  value={form.password}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, password: event.target.value }))
                  }
                  className="w-full border-b border-white/45 bg-transparent px-1 py-1.5 text-white outline-none"
                />
              </label>

              <label className="space-y-0.5">
                <span className="text-xs text-white/80">Last name</span>
                <input
                  value={form.last_name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, last_name: event.target.value }))
                  }
                  className="w-full border-b border-white/45 bg-transparent px-1 py-1.5 text-white outline-none"
                />
              </label>

              <label className="space-y-0.5 md:col-span-2">
                <span className="text-xs text-white/80">Confirm password</span>
                <input
                  type="password"
                  value={form.confirm_password}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      confirm_password: event.target.value,
                    }))
                  }
                  className="w-full border-b border-white/45 bg-transparent px-1 py-1.5 text-white outline-none"
                />
              </label>
            </div>

            <label className="mt-2 flex items-center gap-2.5 text-xs text-white/80">
              <input
                type="checkbox"
                checked={form.agree_to_terms}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    agree_to_terms: event.target.checked,
                  }))
                }
              />
              <span>
                I agree to the{" "}
                <Link to="/terms" className="text-[#57bfff] hover:underline">
                  Terms &amp; privacy policy
                </Link>
              </span>
            </label>

            {error ? (
              <div className="mt-2 rounded-2xl border border-rose-400/40 bg-rose-400/10 px-4 py-2 text-sm text-rose-200">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="mt-3 w-full rounded-full border border-white bg-white/20 px-8 py-2.5 text-white transition hover:bg-white/30 disabled:opacity-50"
            >
              {submitting ? "Creating account..." : "Sign Up"}
            </button>

            <div className="mt-2 border-t border-white/20 pt-2 text-center">
              {googleConfigured ? (
                <>
                  <div
                    ref={googleButtonRef}
                    className="flex justify-center"
                    onClick={() => {
                      setError("");
                      setGoogleSubmitting(true);
                    }}
                  />
                  {googleSubmitting ? (
                    <p className="mt-1 text-[11px] text-white/60">Waiting for Google...</p>
                  ) : null}
                </>
              ) : (
                <p className="mt-1 text-[11px] text-white/60">
                  Add your Google OAuth client ID to enable this button.
                </p>
              )}
            </div>

            <p className="mt-2 text-center text-xs leading-5 text-white">
              Already have an account?{" "}
              <Link to="/login-form" className="text-[#57bfff] hover:underline">
                login
              </Link>
            </p>
            <p className="mt-1 text-center text-xs leading-5 text-white/70">
              Dentist account?{" "}
              <Link to="/dentist/login" className="text-[#57bfff] hover:underline">
                dentist login
              </Link>
            </p>
          </form>
        </main>
      </div>
      <PublicSupportWidget />
    </>
  );
}
