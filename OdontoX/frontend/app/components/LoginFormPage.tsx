import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest } from "../lib/api";
import { getStoredToken, getStoredUser, setStoredToken, setStoredUser } from "../lib/auth";
import { getGoogleClientId, signInWithGoogle } from "../lib/googleAuth";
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
      <Link to="/" className="text-[32px] font-bold text-white">
        dontoX
      </Link>
      <div className="hidden gap-10 text-[18px] text-white/55 md:flex">
        <Link to="/" className="hover:text-white">
          Our AI Model
        </Link>
        <Link to="/" className="hover:text-white">
          Features
        </Link>
        <Link to="/login" className="hover:text-white">
          Sign Up
        </Link>
        <Link to="/" className="hover:text-white">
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const response = await apiRequest<LoginResponse>("/auth/login", {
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

      if (response.data.user?.role === "admin") {
        navigate("/admin");
        return;
      }

      if (response.data.user?.role === "dentist") {
        navigate("/dentist");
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

  async function handleGoogleSignIn() {
    setError("");
    setGoogleSubmitting(true);

    try {
      navigate(await signInWithGoogle());
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to sign in with Google right now.",
      );
    } finally {
      setGoogleSubmitting(false);
    }
  }

  return (
    <>
      <div className="min-h-screen bg-black px-8 py-8 text-white">
        <Navbar />

        <div className="mx-auto mt-20 max-w-[760px] rounded-[32px] border border-white/30 bg-white/5 px-16 py-14 backdrop-blur-sm">
          <h1 className="text-center text-[54px] font-extrabold tracking-tight">LOGIN</h1>

          <form onSubmit={handleSubmit} className="mx-auto mt-16 max-w-[320px] space-y-10">
            <label className="space-y-3">
              <span className="text-sm text-white/80">Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full border-b border-white bg-transparent pb-3 text-white outline-none"
              />
            </label>

            <label className="space-y-3">
              <span className="text-sm text-white/80">Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full border-b border-white bg-transparent pb-3 text-white outline-none"
              />
            </label>

            <div className="text-right text-xs text-white/55">Forgot Password?</div>

            {error ? (
              <div className="rounded-2xl border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={!email || !password || submitting}
              className="w-full rounded-full border border-white bg-white/20 px-8 py-3 text-white transition hover:bg-white/30 disabled:opacity-50"
            >
              {submitting ? "Logging in..." : "Login"}
            </button>

            <div className="border-t border-white/20 pt-8 text-center">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleSubmitting || !googleConfigured}
                className="rounded-full bg-white px-8 py-3 text-sm font-medium text-black"
              >
                {googleConfigured
                  ? googleSubmitting
                    ? "Opening Google..."
                    : "Login with Google"
                  : "Google setup needed"}
              </button>
              {!googleConfigured ? (
                <p className="mt-3 text-xs text-white/60">
                  Add your Google OAuth client ID to enable this button.
                </p>
              ) : null}
            </div>

            <p className="text-center text-sm text-white">
              Don&apos;t have an account?{" "}
              <Link to="/login" className="text-[#57bfff] hover:underline">
                Sign up
              </Link>
            </p>
            <p className="text-center text-sm text-white/70">
              Dentist?{" "}
              <Link to="/dentist/login" className="text-[#57bfff] hover:underline">
                Use dentist login
              </Link>
            </p>
          </form>
        </div>
      </div>
      <PublicSupportWidget />
    </>
  );
}
