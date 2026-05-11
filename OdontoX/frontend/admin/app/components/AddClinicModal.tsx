import { useState } from 'react';
import svgPaths from '../../imports/AddMedicine/svg-awcf6vz9sb';

interface AddClinicModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (clinic: { name: string; address: string; phone: string; linkedinUrl?: string; facebookUrl?: string; instagramUrl?: string }) => void;
}

export function AddClinicModal({ isOpen, onClose, onAdd }: AddClinicModalProps) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name && address && phone) {
      onAdd({ name, address, phone, linkedinUrl, facebookUrl, instagramUrl });
      setName('');
      setAddress('');
      setPhone('');
      setLinkedinUrl('');
      setFacebookUrl('');
      setInstagramUrl('');
    }
  };

  return (
    <div className="fixed inset-0 backdrop-blur-md flex items-center justify-center z-50">
      <div className="bg-[rgba(217,217,217,0.3)] border border-white rounded-[38px] p-8 w-[800px] max-h-[88vh] overflow-auto relative">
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

          {/* Address */}
          <div className="flex items-center gap-4">
            <label className="font-['Inter:Bold',sans-serif] font-bold text-[19px] text-white w-[140px]">
              Address:
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
              className="flex-1 bg-transparent border border-white rounded-[8px] px-4 py-2 text-white placeholder-[rgba(255,255,255,0.5)] font-['Inter:Light',sans-serif] font-light text-[15px] focus:outline-none"
              placeholder="Enter clinic address"
            />
          </div>

          {/* Phone */}
          <div className="flex items-center gap-4">
            <label className="font-['Inter:Bold',sans-serif] font-bold text-[19px] text-white w-[140px]">
              Phone:
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              className="flex-1 bg-transparent border border-white rounded-[8px] px-4 py-2 text-white placeholder-[rgba(255,255,255,0.5)] font-['Inter:Light',sans-serif] font-light text-[15px] focus:outline-none"
              placeholder="+971 XX XXX XXXX"
            />
          </div>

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
        </form>

        {/* Confirm Button */}
        <button
          type="submit"
          form="add-clinic-form"
          className="absolute bottom-[60px] right-[60px] bg-white px-[16px] py-[12px] rounded-[12px] cursor-pointer hover:bg-[rgba(255,255,255,0.9)] transition-colors"
        >
          <span className="font-['Inter:Medium',sans-serif] font-medium text-[18px] text-[#1e1e1e] tracking-[-0.09px]">
            Confirm
          </span>
        </button>
      </div>
    </div>
  );
}
