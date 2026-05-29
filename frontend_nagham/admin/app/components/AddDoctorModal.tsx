import { useState } from 'react';
import { Mail, CheckCircle } from 'lucide-react';
import svgPaths from '../../imports/AddMedicine/svg-awcf6vz9sb';
import { emptyLocationValue, LocationFields, LocationValue, toLocationPayload, validateLocationValue } from './LocationFields';

interface AddDoctorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (doctor: {
    name: string;
    email: string;
    clinic: string;
    licenseNumber: string;
    linkedinUrl?: string;
    facebookUrl?: string;
    instagramUrl?: string;
    address_label?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    google_place_id?: string | null;
  }) => Promise<unknown>;
  clinicName: string;
}

export function AddDoctorModal({ isOpen, onClose, onAdd, clinicName }: AddDoctorModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [error, setError] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [location, setLocation] = useState<LocationValue>(emptyLocationValue);
  const [locationError, setLocationError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextLocationError = validateLocationValue(location);
    setLocationError(nextLocationError);
    if (name && email && licenseNumber && !nextLocationError && !submitting) {
      try {
        setSubmitting(true);
        setError('');
        const result = await onAdd({
          name,
          email,
          clinic: clinicName,
          licenseNumber,
          linkedinUrl,
          facebookUrl,
          instagramUrl,
          ...toLocationPayload(location),
        }) as any;
        setInviteUrl(result?.invitation?.invite_url || '');
        setShowSuccess(true);

        setTimeout(() => {
          setName('');
          setEmail('');
          setLicenseNumber('');
          setLinkedinUrl('');
          setFacebookUrl('');
          setInstagramUrl('');
          setLocation(emptyLocationValue());
          setInviteUrl('');
          setShowSuccess(false);
          onClose();
        }, 7000);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to send invitation');
      } finally {
        setSubmitting(false);
      }
    }
  };

  if (showSuccess) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-xl">
        <div className="w-full max-w-[600px] rounded-[38px] border border-white/45 bg-[rgba(217,217,217,0.22)] p-12 text-center">
          <div className="flex justify-center mb-6">
            <div className="bg-green-500 rounded-full p-4">
              <CheckCircle size={48} color="white" />
            </div>
          </div>
          <h2 className="font-['Inter:Bold',sans-serif] font-bold text-[28px] text-white mb-4">
            Doctor Added Successfully!
          </h2>
          <div className="flex items-center justify-center gap-3 mb-6">
            <Mail size={24} color="white" opacity={0.7} />
            <p className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[rgba(255,255,255,0.8)]">
              An email has been sent to {email}
            </p>
          </div>
          <p className="font-['Inter:Medium',sans-serif] font-medium text-[16px] text-[rgba(255,255,255,0.6)]">
            The doctor will receive a link to complete their profile setup
          </p>
          {inviteUrl && (
            <div className="mt-6 rounded-[12px] border border-white/40 bg-black/30 p-3 text-left">
              <p className="mb-2 text-[13px] text-white/60">Dev invite link</p>
              <a className="break-all text-[14px] text-white underline" href={inviteUrl}>
                {inviteUrl}
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-xl">
      <div className="relative w-full max-w-[800px] max-h-[88vh] overflow-auto rounded-[38px] border border-white/45 bg-[rgba(217,217,217,0.22)] p-8">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute left-6 top-6 cursor-pointer size-[20px]"
        >
          <svg className="block size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 20 20">
            <path d={svgPaths.p1f70b180} fill="white" />
          </svg>
        </button>

        <form id="add-doctor-form" onSubmit={handleSubmit} className="mt-[56px] mx-[40px] space-y-6 pb-[90px]">
          {/* Full Name */}
          <div className="flex items-center gap-4">
            <label className="font-['Inter:Bold',sans-serif] font-bold text-[19px] text-white w-[140px]">
              Full Name:
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="flex-1 bg-transparent border border-white rounded-[8px] px-4 py-2 text-white placeholder-[rgba(255,255,255,0.5)] font-['Inter:Light',sans-serif] font-light text-[15px] focus:outline-none"
              placeholder="Enter doctor's full name"
            />
          </div>

          {[
            ['LinkedIn:', linkedinUrl, setLinkedinUrl, 'https://linkedin.com/in/doctor'],
            ['Facebook:', facebookUrl, setFacebookUrl, 'https://facebook.com/doctor'],
            ['Instagram:', instagramUrl, setInstagramUrl, 'https://instagram.com/doctor'],
          ].map(([label, value, setter, placeholder]) => (
            <div key={label as string} className="flex items-center gap-4">
              <label className="font-['Inter:Bold',sans-serif] font-bold text-[19px] text-white w-[140px]">
                {label as string}
              </label>
              <input
                type="url"
                value={value as string}
                onChange={(e) => (setter as React.Dispatch<React.SetStateAction<string>>)(e.target.value)}
                className="flex-1 bg-transparent border border-white rounded-[8px] px-4 py-2 text-white placeholder-[rgba(255,255,255,0.5)] font-['Inter:Light',sans-serif] font-light text-[15px] focus:outline-none"
                placeholder={placeholder as string}
              />
            </div>
          ))}

          {/* Email */}
          <div className="flex items-center gap-4">
            <label className="font-['Inter:Bold',sans-serif] font-bold text-[19px] text-white w-[140px]">
              Email:
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="flex-1 bg-transparent border border-white rounded-[8px] px-4 py-2 text-white placeholder-[rgba(255,255,255,0.5)] font-['Inter:Light',sans-serif] font-light text-[15px] focus:outline-none"
              placeholder="doctor@email.com"
            />
          </div>

          {/* Clinic */}
          <div className="flex items-center gap-4">
            <label className="font-['Inter:Bold',sans-serif] font-bold text-[19px] text-white w-[140px]">
              Clinic:
            </label>
            <input
              type="text"
              value={clinicName}
              disabled
              className="flex-1 bg-transparent border border-white rounded-[8px] px-4 py-2 text-[rgba(255,255,255,0.5)] font-['Inter:Light',sans-serif] font-light text-[15px] cursor-not-allowed"
            />
          </div>

          {/* License Number */}
          <div className="flex items-center gap-4">
            <label className="font-['Inter:Bold',sans-serif] font-bold text-[19px] text-white w-[140px]">
              License No:
            </label>
            <input
              type="text"
              value={licenseNumber}
              onChange={(e) => setLicenseNumber(e.target.value)}
              required
              className="flex-1 bg-transparent border border-white rounded-[8px] px-4 py-2 text-white placeholder-[rgba(255,255,255,0.5)] font-['Inter:Light',sans-serif] font-light text-[15px] focus:outline-none"
              placeholder="Enter license number"
            />
          </div>

          {/* Info Text */}
          <p className="font-['Inter:Light',sans-serif] font-light text-[14px] text-[rgba(255,255,255,0.6)] italic">
            An email invitation will be sent to the doctor to complete their profile setup
          </p>
          {error && (
            <p className="rounded-[10px] border border-red-300 bg-red-950/40 p-3 text-[14px] text-red-100">
              {error}
            </p>
          )}
          <LocationFields value={location} onChange={setLocation} disabled={submitting} error={locationError} />
        </form>

        {/* Confirm Button */}
        <button
          type="submit"
          form="add-doctor-form"
          disabled={submitting}
          className="absolute bottom-[60px] right-[60px] bg-white px-[16px] py-[12px] rounded-[12px] cursor-pointer hover:bg-[rgba(255,255,255,0.9)] transition-colors flex items-center gap-2 disabled:cursor-wait disabled:opacity-60"
        >
          <Mail size={18} />
          <span className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[#1e1e1e] tracking-[-0.09px]">
            {submitting ? 'Sending...' : 'Send Invitation'}
          </span>
        </button>
      </div>
    </div>
  );
}
