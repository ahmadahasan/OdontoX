import { useState } from 'react';
import svgPaths from '../../imports/AddMedicine/svg-awcf6vz9sb';
import { validatePhoneValue } from '../../../app/lib/countryCodes';
import { CountryPhoneInput } from '../../../app/components/CountryPhoneInput';
import { emptyLocationValue, LocationFields, LocationValue, toLocationPayload, validateLocationValue } from './LocationFields';

interface AddClinicModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (clinic: {
    name: string;
    phone: string;
    linkedinUrl?: string;
    facebookUrl?: string;
    instagramUrl?: string;
    address_label?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    google_place_id?: string | null;
  }) => Promise<void>;
}

export function AddClinicModal({ isOpen, onClose, onAdd }: AddClinicModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [location, setLocation] = useState<LocationValue>(emptyLocationValue);
  const [locationError, setLocationError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextLocationError = validateLocationValue(location);
    const phoneValidation = validatePhoneValue(phone, { required: true });
    setLocationError(nextLocationError);
    setPhoneError(phoneValidation.valid ? '' : phoneValidation.message);
    if (name && phoneValidation.valid && !nextLocationError && !submitting) {
      setSubmitting(true);
      try {
        await onAdd({ name, phone: phoneValidation.value, linkedinUrl, facebookUrl, instagramUrl, ...toLocationPayload(location) });
        setName('');
        setPhone('');
        setLinkedinUrl('');
        setFacebookUrl('');
        setInstagramUrl('');
        setLocation(emptyLocationValue());
      } finally {
        setSubmitting(false);
      }
    }
  };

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

        <form id="add-clinic-form" onSubmit={handleSubmit} className="mt-[56px] mx-[40px] space-y-6 pb-[90px]">
          {/* Clinic Name */}
          <div className="flex items-center gap-4">
            <label className="font-['Inter:Bold',sans-serif] font-bold text-[19px] text-white w-[140px]">
              Name:
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="flex-1 bg-transparent border border-white rounded-[8px] px-4 py-2 text-white placeholder-[rgba(255,255,255,0.5)] font-['Inter:Light',sans-serif] font-light text-[15px] focus:outline-none"
              placeholder="Enter clinic name"
            />
          </div>

          {/* Phone */}
          <div className="flex items-start gap-4">
            <div className="w-[140px] pt-1 font-['Inter:Bold',sans-serif] text-[19px] font-bold text-white">
              Phone:
            </div>
            <CountryPhoneInput
              label="Clinic phone"
              value={phone}
              onChange={(value) => {
                setPhone(value);
                setPhoneError('');
              }}
              required
              disabled={submitting}
              className="flex-1"
            />
          </div>
          {phoneError ? <p className="pl-[156px] text-sm text-red-100">{phoneError}</p> : null}

          {[
            ['LinkedIn:', linkedinUrl, setLinkedinUrl, 'https://linkedin.com/company/clinic'],
            ['Facebook:', facebookUrl, setFacebookUrl, 'https://facebook.com/clinic'],
            ['Instagram:', instagramUrl, setInstagramUrl, 'https://instagram.com/clinic'],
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
          <LocationFields value={location} onChange={setLocation} disabled={submitting} error={locationError} />
        </form>

        {/* Confirm Button */}
        <button
          type="submit"
          form="add-clinic-form"
          disabled={submitting}
          className="absolute bottom-[60px] right-[60px] bg-white px-[16px] py-[12px] rounded-[12px] cursor-pointer hover:bg-[rgba(255,255,255,0.9)] transition-colors disabled:cursor-wait disabled:opacity-60"
        >
          <span className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[#1e1e1e] tracking-[-0.09px]">
            {submitting ? 'Saving...' : 'Confirm'}
          </span>
        </button>
      </div>
    </div>
  );
}
