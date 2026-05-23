import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { CheckCircle, Lock, Stethoscope } from 'lucide-react';
import { apiRequest } from '../../../app/lib/api';
import { validatePhoneValue } from '../../../app/lib/countryCodes';
import { CountryPhoneInput } from '../../../app/components/CountryPhoneInput';
import { setStoredToken, setStoredUser } from '../lib/auth';
import imgLogo from "../../imports/HomeScreenFinishProfile/00a46689821f7494df2d25aa6b9afd3ca8cc7a2e.png";

type Invitation = {
  full_name: string;
  email: string;
  phone?: string | null;
  clinic_name?: string | null;
  license_number: string;
  specialization?: string | null;
  bio?: string | null;
  linkedin_url?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
  completed: boolean;
};

type AuthResponse = {
  success: boolean;
  data: {
    token: string;
    user: {
      id: number;
      full_name: string;
      email: string;
      phone?: string | null;
      role: string;
      requires_phone_setup?: boolean;
    };
  };
};

export function DoctorOnboarding() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';

  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [phone, setPhone] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [bio, setBio] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Invitation token is missing.');
      setLoading(false);
      return;
    }

    apiRequest<{ success: boolean; data: Invitation }>(`/dentists/invitations/${token}`)
      .then((res) => {
        setInvitation(res.data);
        setPhone(res.data.phone || '');
        setSpecialization(res.data.specialization || '');
        setBio(res.data.bio || '');
        setLinkedinUrl(res.data.linkedin_url || '');
        setFacebookUrl(res.data.facebook_url || '');
        setInstagramUrl(res.data.instagram_url || '');
      })
      .catch((err) => setError(err.message || 'Invitation could not be loaded.'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const phoneValidation = validatePhoneValue(phone, { required: true });
    if (!phoneValidation.valid) {
      setError(phoneValidation.message);
      return;
    }

    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<AuthResponse>(`/dentists/invitations/${token}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phoneValidation.value,
          specialization,
          bio,
          password,
          linkedin_url: linkedinUrl || null,
          facebook_url: facebookUrl || null,
          instagram_url: instagramUrl || null,
        }),
      });
      setStoredToken(res.data.token);
      setStoredUser(res.data.user);
      setShowSuccess(true);
      setTimeout(() => navigate('/dentist'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-black text-white">Loading invitation...</div>;
  }

  if (showSuccess) {
    return (
      <div className="bg-black min-h-screen flex items-center justify-center">
        <div className="bg-[rgba(30,30,30,0.95)] border-2 border-white rounded-[24px] p-12 max-w-[600px] text-center">
          <div className="flex justify-center mb-6">
            <div className="bg-green-500 rounded-full p-6">
              <CheckCircle size={64} color="white" />
            </div>
          </div>
          <h2 className="font-['Inter:Bold',sans-serif] font-bold text-[36px] text-white mb-4">
            Profile Complete
          </h2>
          <p className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[rgba(255,255,255,0.8)]">
            Taking you to the dentist workspace.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-black min-h-screen py-12 px-4">
      <div className="max-w-[820px] mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <img alt="DontoX Logo" className="h-[60px] w-[61px] object-contain" src={imgLogo} />
          <div className="font-['Inter:Bold',sans-serif] font-bold text-[36px] text-white tracking-[-0.72px]">
            dontoX
          </div>
        </div>

        <div className="bg-[rgba(217,217,217,0.35)] border border-white rounded-[32px] p-12">
          <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white tracking-[-0.64px] mb-2">
            Complete Your Dentist Profile
          </h1>
          {invitation && (
            <>
              <p className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[rgba(255,255,255,0.8)] mb-1">
                Welcome, {invitation.full_name}
              </p>
              <p className="font-['Inter:Medium',sans-serif] font-medium text-[16px] text-[rgba(255,255,255,0.65)] mb-8">
                {invitation.clinic_name || 'Clinic'} • License {invitation.license_number}
              </p>
            </>
          )}

          <div className="h-[1px] bg-white/80 w-full mb-8" />

          {error && (
            <div className="mb-6 rounded-[14px] border border-red-300 bg-red-950/40 p-4 text-red-100">
              {error}
            </div>
          )}

          {invitation?.completed ? (
            <div className="rounded-[18px] border border-white/40 bg-black/25 p-8 text-white">
              This invitation has already been completed. Please sign in with the password you created.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-white mb-2 text-[14px]">Full name</label>
                  <input
                    value={invitation?.full_name || ''}
                    disabled
                    className="w-full rounded-[12px] border border-white/50 bg-black/30 px-4 py-3 text-white/70"
                  />
                </div>
                <div>
                  <label className="block text-white mb-2 text-[14px]">Email</label>
                  <input
                    value={invitation?.email || ''}
                    disabled
                    className="w-full rounded-[12px] border border-white/50 bg-black/30 px-4 py-3 text-white/70"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <CountryPhoneInput
                  label="Mobile number"
                  value={phone}
                  onChange={setPhone}
                  required
                  disabled={saving}
                />
                <div>
                  <label className="block text-white mb-2 text-[14px]">Specialization</label>
                  <div className="relative">
                    <Stethoscope className="absolute left-4 top-1/2 -translate-y-1/2 text-white/45" size={18} />
                    <input
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      required
                      className="w-full rounded-[12px] border border-white/50 bg-black/30 px-11 py-3 text-white placeholder:text-white/45"
                      placeholder="General Dentistry"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-white mb-2 text-[14px]">Create password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-white/45" size={18} />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      className="w-full rounded-[12px] border border-white/50 bg-black/30 px-11 py-3 text-white placeholder:text-white/45"
                      placeholder="At least 6 characters"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-white mb-2 text-[14px]">Confirm password</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full rounded-[12px] border border-white/50 bg-black/30 px-4 py-3 text-white placeholder:text-white/45"
                    placeholder="Repeat password"
                  />
                </div>
              </div>

              <div>
                <label className="block text-white mb-2 text-[14px]">Professional bio</label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={4}
                  className="w-full rounded-[12px] border border-white/50 bg-black/30 px-4 py-3 text-white placeholder:text-white/45 resize-none"
                  placeholder="Tell patients and clinic admins about your dental practice."
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <label className="block">
                  <span className="mb-2 block text-[14px] text-white">LinkedIn</span>
                  <input
                    type="url"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    className="w-full rounded-[12px] border border-white/50 bg-black/30 px-4 py-3 text-white placeholder:text-white/45"
                    placeholder="https://linkedin.com/in/..."
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-[14px] text-white">Facebook</span>
                  <input
                    type="url"
                    value={facebookUrl}
                    onChange={(e) => setFacebookUrl(e.target.value)}
                    className="w-full rounded-[12px] border border-white/50 bg-black/30 px-4 py-3 text-white placeholder:text-white/45"
                    placeholder="https://facebook.com/..."
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-[14px] text-white">Instagram</span>
                  <input
                    type="url"
                    value={instagramUrl}
                    onChange={(e) => setInstagramUrl(e.target.value)}
                    className="w-full rounded-[12px] border border-white/50 bg-black/30 px-4 py-3 text-white placeholder:text-white/45"
                    placeholder="https://instagram.com/..."
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-white px-6 py-4 rounded-[12px] font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[#1e1e1e] hover:bg-[rgba(255,255,255,0.9)] disabled:opacity-60 transition-colors"
              >
                {saving ? 'Completing profile...' : 'Complete Profile Setup'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
