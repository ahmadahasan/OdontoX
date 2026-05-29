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
      <div className="min-h-screen bg-black px-8 py-8 text-white">
        <Navbar />

        <div className="mx-auto mt-16 grid max-w-[1100px] gap-14 lg:grid-cols-[1fr_640px]">
          <div className="pt-12">
            <h1 className="text-[54px] font-extrabold tracking-tight">SIGN UP</h1>
            <p className="mt-6 max-w-[420px] text-[18px] leading-8 text-white/55">
              Create your OdontoX patient account to upload X-rays, receive AI-assisted
              analysis, and continue the conversation in the assistant workspace.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="rounded-[32px] border border-white/30 bg-white/5 p-10 backdrop-blur-sm">
            <div className="grid gap-8 md:grid-cols-2">
              <label className="space-y-3">
                <span className="text-sm text-white/80">Email</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, email: event.target.value }))
                  }
                  className="w-full border-b border-white bg-transparent pb-3 text-white outline-none"
                />
              </label>

              <label className="space-y-3">
                <span className="text-sm text-white/80">First name</span>
                <input
                  value={form.first_name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, first_name: event.target.value }))
                  }
                  className="w-full border-b border-white bg-transparent pb-3 text-white outline-none"
                />
              </label>

              <label className="space-y-3">
                <span className="text-sm text-white/80">Password</span>
                <input
                  type="password"
                  value={form.password}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, password: event.target.value }))
                  }
                  className="w-full border-b border-white bg-transparent pb-3 text-white outline-none"
                />
              </label>

              <label className="space-y-3">
                <span className="text-sm text-white/80">Last name</span>
                <input
                  value={form.last_name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, last_name: event.target.value }))
                  }
                  className="w-full border-b border-white bg-transparent pb-3 text-white outline-none"
                />
              </label>

              <label className="space-y-3 md:col-span-2">
                <span className="text-sm text-white/40">Confirm password</span>
                <input
                  type="password"
                  value={form.confirm_password}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      confirm_password: event.target.value,
                    }))
                  }
                  className="w-full border-b border-white bg-transparent pb-3 text-white outline-none"
                />
              </label>
            </div>

            <label className="mt-10 flex items-center gap-3 text-sm text-white/80">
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
                I agree on the <span className="text-[#57bfff]">Terms & privacy policy</span>
              </span>
            </label>

            {error ? (
              <div className="mt-6 rounded-2xl border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="mt-8 rounded-full border border-white bg-white/20 px-8 py-3 text-white transition hover:bg-white/30 disabled:opacity-50"
            >
              {submitting ? "Creating account..." : "Sign Up"}
            </button>

            <div className="mt-10 border-t border-white/20 pt-8 text-center">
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
                    <p className="mt-3 text-xs text-white/60">Waiting for Google...</p>
                  ) : null}
                </>
              ) : (
                <p className="mt-3 text-xs text-white/60">
                  Add your Google OAuth client ID to enable this button.
                </p>
              )}
            </div>

            <p className="mt-5 text-center text-sm text-white">
              Already have an account?{" "}
              <Link to="/login-form" className="text-[#57bfff] hover:underline">
                login
              </Link>
            </p>
            <p className="mt-2 text-center text-sm text-white/70">
              Dentist account?{" "}
              <Link to="/dentist/login" className="text-[#57bfff] hover:underline">
                dentist login
              </Link>
            </p>
          </form>
        </div>
      </div>
      <PublicSupportWidget />
    </>
  );
}
