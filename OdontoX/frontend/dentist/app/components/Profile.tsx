import { useEffect, useState } from 'react';
import { User, Save, Link as LinkIcon } from 'lucide-react';
import { mockApi, DentistProfile } from '../services/mockApi';

export function Profile() {
  const [profile, setProfile] = useState<DentistProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    mockApi.getProfile().then((data) => {
      setProfile(data);
      setLoading(false);
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    const updatedProfile = await mockApi.updateProfile({
      name: formData.get('name') as string,
      email: formData.get('email') as string,
      specialty: formData.get('specialty') as string,
      licenseNumber: formData.get('licenseNumber') as string,
      phone: formData.get('phone') as string,
      clinicName: formData.get('clinicName') as string || undefined,
      bio: formData.get('bio') as string || undefined,
      linkedinUrl: formData.get('linkedinUrl') as string || undefined,
      facebookUrl: formData.get('facebookUrl') as string || undefined,
      instagramUrl: formData.get('instagramUrl') as string || undefined,
    });

    setProfile(updatedProfile);
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  if (loading || !profile) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-4xl">
      <div className="flex justify-between items-center mb-6">
        <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white">Profile</h1>
        {!editing && (
          <button
            onClick={() => setEditing(true)}
            className="px-4 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90 transition-colors"
          >
            Edit Profile
          </button>
        )}
      </div>

      {saved && (
        <div className="mb-6 bg-green-500/20 border border-green-500/50 rounded-lg p-4 text-green-300">
          Profile updated successfully!
        </div>
      )}

      {!editing ? (
        <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-8">
          <div className="flex items-start gap-6 mb-8">
            <div className="bg-white/20 rounded-full p-6">
              <User className="text-white" size={48} />
            </div>
            <div className="flex-1">
              <h2 className="font-['Inter:Bold',sans-serif] text-[28px] text-white mb-2">{profile.name}</h2>
              <p className="text-white/70 text-[18px] mb-1">{profile.specialty}</p>
              {profile.clinicName && (
                <p className="text-white/70 text-[16px]">{profile.clinicName}</p>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-6">
              <div>
                <p className="text-white/70 text-[14px] mb-1">Email</p>
                <p className="text-white text-[16px]">{profile.email}</p>
              </div>
              <div>
                <p className="text-white/70 text-[14px] mb-1">Phone</p>
                <p className="text-white text-[16px]">{profile.phone}</p>
              </div>
              <div>
                <p className="text-white/70 text-[14px] mb-1">License Number</p>
                <p className="text-white text-[16px]">{profile.licenseNumber}</p>
              </div>
              <div>
                <p className="text-white/70 text-[14px] mb-1">Specialty</p>
                <p className="text-white text-[16px]">{profile.specialty}</p>
              </div>
            </div>

            {profile.bio && (
              <div className="pt-4 border-t border-white/20">
                <p className="text-white/70 text-[14px] mb-2">Bio</p>
                <p className="text-white text-[16px] leading-relaxed">{profile.bio}</p>
              </div>
            )}
            {(profile.linkedinUrl || profile.facebookUrl || profile.instagramUrl) && (
              <div className="pt-4 border-t border-white/20">
                <p className="text-white/70 text-[14px] mb-2">Social links</p>
                <div className="flex flex-wrap gap-4 text-white text-[16px]">
                  <LinkIcon size={18} />
                  {profile.linkedinUrl && <a className="underline" href={profile.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn</a>}
                  {profile.facebookUrl && <a className="underline" href={profile.facebookUrl} target="_blank" rel="noreferrer">Facebook</a>}
                  {profile.instagramUrl && <a className="underline" href={profile.instagramUrl} target="_blank" rel="noreferrer">Instagram</a>}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-8">
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="block text-white mb-2 text-[14px]">Full Name</label>
                <input
                  name="name"
                  defaultValue={profile.name}
                  required
                  className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>
              <div>
                <label className="block text-white mb-2 text-[14px]">Email</label>
                <input
                  name="email"
                  type="email"
                  defaultValue={profile.email}
                  required
                  className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>
              <div>
                <label className="block text-white mb-2 text-[14px]">Phone</label>
                <input
                  name="phone"
                  type="tel"
                  defaultValue={profile.phone}
                  required
                  className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>
              <div>
                <label className="block text-white mb-2 text-[14px]">License Number</label>
                <input
                  name="licenseNumber"
                  defaultValue={profile.licenseNumber}
                  required
                  className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>
              <div>
                <label className="block text-white mb-2 text-[14px]">Specialty</label>
                <input
                  name="specialty"
                  defaultValue={profile.specialty}
                  required
                  className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>
              <div>
                <label className="block text-white mb-2 text-[14px]">Clinic Name (Optional)</label>
                <input
                  name="clinicName"
                  defaultValue={profile.clinicName}
                  className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-white mb-2 text-[14px]">Bio (Optional)</label>
              <textarea
                name="bio"
                defaultValue={profile.bio}
                rows={4}
                className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                placeholder="Tell us about yourself..."
              />
            </div>

            <div className="grid grid-cols-3 gap-6">
              <div>
                <label className="block text-white mb-2 text-[14px]">LinkedIn (Optional)</label>
                <input
                  name="linkedinUrl"
                  type="url"
                  defaultValue={profile.linkedinUrl}
                  className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>
              <div>
                <label className="block text-white mb-2 text-[14px]">Facebook (Optional)</label>
                <input
                  name="facebookUrl"
                  type="url"
                  defaultValue={profile.facebookUrl}
                  className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>
              <div>
                <label className="block text-white mb-2 text-[14px]">Instagram (Optional)</label>
                <input
                  name="instagramUrl"
                  type="url"
                  defaultValue={profile.instagramUrl}
                  className="w-full bg-white/10 border border-white/50 rounded-lg px-4 py-2 text-white placeholder:text-white/50"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <button
                type="submit"
                className="px-6 py-2 bg-white text-black rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/90 transition-colors flex items-center gap-2"
              >
                <Save size={18} />
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-6 py-2 bg-white/10 text-white rounded-lg font-['Inter:Medium',sans-serif] hover:bg-white/20 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
