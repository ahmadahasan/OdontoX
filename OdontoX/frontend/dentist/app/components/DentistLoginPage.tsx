import { FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { LockKeyhole, Mail, Stethoscope } from 'lucide-react';
import { ApiError, apiRequest } from '../../../app/lib/api';
import { getStoredToken, getStoredUser, setStoredToken, setStoredUser } from '../lib/auth';
import imgLogo from "../../imports/HomeScreen/00a46689821f7494df2d25aa6b9afd3ca8cc7a2e.png";

type LoginResponse = {
  success: boolean;
  data: {
    token: string;
    user: {
      id: number;
      full_name: string;
      email: string;
      phone?: string | null;
      role?: string;
      requires_phone_setup?: boolean;
    };
  };
};

export function DentistLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const storedUser = getStoredUser();

  useEffect(() => {
    if (getStoredToken() && storedUser?.role === 'dentist') {
      navigate('/dentist', { replace: true });
    }
  }, [navigate, storedUser?.role]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const response = await apiRequest<LoginResponse>('/auth/dentist/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (response.data.user.role !== 'dentist') {
        setError('This login is only for dentist accounts.');
        return;
      }

      if (response.data.user.requires_phone_setup) {
        setError('Finish your dentist invitation setup before logging in.');
        return;
      }

      setStoredToken(response.data.token);
      setStoredUser(response.data.user);
      navigate('/dentist', { replace: true });
    } catch (requestError) {
      setError(
        requestError instanceof ApiError
          ? requestError.message
          : 'Unable to log in right now.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (getStoredToken() && storedUser?.role === 'dentist') {
    return <Navigate to="/dentist" replace />;
  }

  return (
    <div className="min-h-screen bg-black px-6 py-8 text-white">
      <div className="mx-auto flex w-full max-w-[1180px] items-center gap-3 border-b border-white/30 pb-5">
        <Link to="/" className="flex items-center gap-3 text-white">
          <img alt="DontoX Logo" className="h-[52px] w-[53px] object-contain" src={imgLogo} />
          <div className="font-['Inter:Bold',sans-serif] text-[34px] font-bold tracking-[-0.68px]">
            dontoX
          </div>
        </Link>
      </div>

      <main className="mx-auto flex min-h-[calc(100vh-120px)] max-w-[1180px] items-center justify-center">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-[520px] rounded-[32px] border border-white/35 bg-[rgba(217,217,217,0.18)] px-10 py-12 shadow-2xl backdrop-blur-sm"
        >
          <div className="mx-auto mb-5 flex size-[58px] items-center justify-center rounded-full border border-white/30 bg-white/10">
            <Stethoscope size={28} />
          </div>
          <p className="mb-3 text-center text-[14px] font-medium uppercase tracking-[0.18em] text-white/55">
            Dentist workspace
          </p>
          <h1 className="mb-10 text-center font-['Inter:Bold',sans-serif] text-[42px] font-bold tracking-[-0.84px]">
            Dentist Login
          </h1>

          <div className="space-y-7">
            <label className="block">
              <span className="mb-2 block text-[14px] text-white/75">Email</span>
              <div className="flex items-center gap-3 border-b border-white/70 bg-[#050814] px-3 py-3">
                <Mail size={18} className="text-white/60" />
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full bg-transparent text-white outline-none placeholder:text-white/35"
                  placeholder="doctor@email.com"
                  required
                />
              </div>
            </label>

            <label className="block">
              <span className="mb-2 block text-[14px] text-white/75">Password</span>
              <div className="flex items-center gap-3 border-b border-white/70 bg-[#050814] px-3 py-3">
                <LockKeyhole size={18} className="text-white/60" />
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full bg-transparent text-white outline-none placeholder:text-white/35"
                  placeholder="Enter dentist password"
                  required
                />
              </div>
            </label>
          </div>

          <div className="mt-4 text-right text-[13px]">
            <Link to="/dentist/forgot-password" className="text-white/55 hover:text-white">
              Forgot Password?
            </Link>
          </div>

          {error ? (
            <div className="mt-7 rounded-[16px] border border-rose-300/50 bg-rose-500/15 px-4 py-3 text-[14px] text-rose-100">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={!email || !password || submitting}
            className="mt-9 w-full rounded-full border border-white/50 bg-white px-8 py-4 font-['Inter:Medium',sans-serif] text-[18px] font-medium text-black transition hover:bg-white/90 disabled:opacity-50"
          >
            {submitting ? 'Logging in...' : 'Login as Dentist'}
          </button>
        </form>
      </main>
    </div>
  );
}
