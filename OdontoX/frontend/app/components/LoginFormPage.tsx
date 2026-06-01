import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest } from "../lib/api";
import { setStoredToken, setStoredUser } from "../lib/auth";
import { getGoogleClientId, renderGoogleSignInButton } from "../lib/googleAuth";
import { OdontoXBrand } from "./OdontoXBrand";
import { PublicSupportWidget } from "./PublicSupportWidget";

type LoginResponse = {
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
        <Link to="/login" className="hover:text-white">
          Sign Up
        </Link>
        <Link to="/about" className="hover:text-white">
          About Us
        </Link>
      </div>
    </div>
  );
}

export function LoginFormPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleConfigured = Boolean(getGoogleClientId());

  // NOTE: this page is the public/patient login entry (the "Use OdontoX AI
  // tool" CTA on the landing page links here). We intentionally do NOT
  // auto-redirect based on a stale `odontox_user` in localStorage — doing so
  // would silently grant access to the admin dashboard from a non-admin
  // entry point. Admin access is only via /admin/login.

  useEffect(() => {
    if (!googleConfigured || !googleButtonRef.current) {
      return;
    }

    void renderGoogleSignInButton({
      container: googleButtonRef.current,
      text: "signin_with",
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
      const response = await apiRequest<LoginResponse>("/auth/patient/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      setStoredToken(response.data.token);
      setStoredUser(response.data.user);

      if (response.data.user?.requires_phone_setup) {
        navigate("/complete-profile");
        return;
      }

      navigate("/home");
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : "Unable to log in right now.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="public-black-theme flex min-h-screen flex-col overflow-hidden bg-black px-6 py-6 text-white lg:px-8 lg:py-8">
        <Navbar />

        <main className="mx-auto flex w-full max-w-[1240px] flex-1 items-center justify-center py-6">
          <div className="w-full max-w-[460px] rounded-[34px] border border-white/20 bg-white/10 px-6 py-7 shadow-[0_20px_90px_rgba(0,0,0,0.28)] backdrop-blur-2xl sm:px-10">
            <div className="mx-auto max-w-[360px]">
              <p className="text-center text-xs uppercase tracking-[0.28em] text-white/45">Patient Access</p>
              <h1 className="mt-2 text-center text-[clamp(2.4rem,3.5vw,4rem)] font-extrabold tracking-tight">
                LOGIN
              </h1>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-sm text-white/80">Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="w-full border-b border-white/45 bg-transparent px-1 py-2.5 text-white outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-sm text-white/80">Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full border-b border-white/45 bg-transparent px-1 py-2.5 text-white outline-none"
                  />
                </label>

                <div className="text-right text-xs">
                  <Link to="/forgot-password" className="text-white/55 hover:text-white">
                    Forgot Password?
                  </Link>
                </div>

                {error ? (
                  <div className="rounded-2xl border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                    {error}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={!email || !password || submitting}
                  className="w-full rounded-full border border-white/20 bg-white/18 px-8 py-2.5 text-white transition hover:bg-white/25 disabled:opacity-50"
                >
                  {submitting ? "Logging in..." : "Login"}
                </button>

                <div className="border-t border-white/20 pt-4 text-center">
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
                        <p className="mt-1.5 text-xs text-white/60">Waiting for Google...</p>
                      ) : null}
                    </>
                  ) : (
                    <p className="mt-1.5 text-xs text-white/60">
                      Add your Google OAuth client ID to enable this button.
                    </p>
                  )}
                </div>

                <p className="text-center text-sm leading-6 text-white">
                  Don&apos;t have an account?{" "}
                  <Link to="/login" className="text-[#57bfff] hover:underline">
                    Sign up
                  </Link>
                </p>
                <p className="text-center text-sm leading-6 text-white/70">
                  Dentist?{" "}
                  <Link to="/dentist/login" className="text-[#57bfff] hover:underline">
                    Use dentist login
                  </Link>
                </p>
              </form>
            </div>
          </div>
        </main>
      </div>
      <PublicSupportWidget />
    </>
  );
}
