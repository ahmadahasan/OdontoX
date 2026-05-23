import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import {
  ClipboardList,
  Home,
  LogOut,
  PlusSquare,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiRequest, toApiUrl } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";
import { validatePhoneValue } from "../lib/countryCodes";
import { CountryPhoneInput } from "./CountryPhoneInput";
import { LogoutConfirmDialog } from "./LogoutConfirmDialog";
import { OdontoXBrand } from "./OdontoXBrand";

type Profile = {
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone: string | null;
  date_of_birth?: string | null;
  profile_picture_url: string | null;
  role?: string | null;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

function LogoMark() {
  return (
    <OdontoXBrand to="/home" className="px-4 py-5" logoClassName="size-9" textClassName="text-[22px]" />
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-[14px] font-extrabold text-white">{label}</p>
      <p className="mt-2 min-h-5 text-[13px] text-white/68">{value || "Not added"}</p>
    </div>
  );
}

async function cropProfileImage(file: File, zoom: number) {
  const imageUrl = URL.createObjectURL(file);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = imageUrl;
    });

    const outputSize = 512;
    const canvas = document.createElement("canvas");
    canvas.width = outputSize;
    canvas.height = outputSize;
    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Unable to prepare image crop.");
    }

    const sourceSize = Math.min(image.naturalWidth, image.naturalHeight) / zoom;
    const sourceX = (image.naturalWidth - sourceSize) / 2;
    const sourceY = (image.naturalHeight - sourceSize) / 2;

    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceSize,
      sourceSize,
      0,
      0,
      outputSize,
      outputSize,
    );

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((nextBlob) => {
        if (nextBlob) {
          resolve(nextBlob);
        } else {
          reject(new Error("Unable to crop image."));
        }
      }, "image/png");
    });

    return new File([blob], "profile-picture.png", { type: "image/png" });
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export function ProfilePage() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [phoneDraft, setPhoneDraft] = useState("");
  const [dateOfBirthDraft, setDateOfBirthDraft] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreviewUrl, setSelectedFilePreviewUrl] = useState("");
  const [cropZoom, setCropZoom] = useState(1);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) {
      navigate("/login-form");
      return;
    }

    async function loadProfile() {
      try {
        const response = await apiRequest<ApiEnvelope<Profile>>("/profile", { token });
        setProfile(response.data);
        setPhoneDraft(response.data.phone || "");
        setDateOfBirthDraft(response.data.date_of_birth || "");
      } catch (requestError) {
        if (requestError instanceof ApiError && (requestError.status === 401 || requestError.status === 403)) {
          clearStoredToken();
          setToken(null);
          navigate("/login-form");
          return;
        }

        setError(requestError instanceof Error ? requestError.message : "Failed to load profile.");
      }
    }

    void loadProfile();
  }, [navigate, token]);

  async function saveProfile({
    file,
    phone,
    dateOfBirth,
  }: {
    file?: File | null;
    phone?: string;
    dateOfBirth?: string;
  }) {
    if (!token || !profile) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("first_name", profile.first_name);
      formData.append("last_name", profile.last_name);
      formData.append("email", profile.email);
      const nextPhone = phone ?? profile.phone;
      if (nextPhone) {
        formData.append("phone", nextPhone);
      }
      const nextDateOfBirth = dateOfBirth ?? (profile.date_of_birth || "");
      if (nextDateOfBirth) {
        formData.append("date_of_birth", nextDateOfBirth);
      }
      if (file) {
        formData.append("profile_picture", file);
      }

      const response = await apiRequest<ApiEnvelope<Profile>>("/profile", {
        method: "PUT",
        token,
        body: formData,
      });

      setProfile(response.data);
      setPhoneDraft(response.data.phone || "");
      setDateOfBirthDraft(response.data.date_of_birth || "");
      setSelectedFile(null);
      setSelectedFilePreviewUrl("");
      setCropZoom(1);
      setUploadOpen(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePhoneSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const phoneValidation = validatePhoneValue(phoneDraft, { required: true });
    if (!phoneValidation.valid) {
      setError(phoneValidation.message);
      return;
    }
    if (phoneValidation.value === profile?.phone) {
      return;
    }

    await saveProfile({ phone: phoneValidation.value });
  }

  async function handleDateOfBirthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!dateOfBirthDraft || dateOfBirthDraft === profile?.date_of_birth) {
      return;
    }

    await saveProfile({ dateOfBirth: dateOfBirthDraft });
  }

  async function confirmPictureUpload() {
    if (!selectedFile) {
      return;
    }

    const croppedFile = await cropProfileImage(selectedFile, cropZoom);
    await saveProfile({ file: croppedFile });
  }

  async function deleteProfilePicture() {
    if (!token || !profile?.profile_picture_url) {
      return;
    }

    const confirmed = window.confirm("Delete your profile picture?");
    if (!confirmed) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      const response = await apiRequest<ApiEnvelope<Profile>>("/profile/picture", {
        method: "DELETE",
        token,
      });

      setProfile(response.data);
      setSelectedFile(null);
      setSelectedFilePreviewUrl("");
      setCropZoom(1);
      setUploadOpen(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to delete profile picture.");
    } finally {
      setSaving(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    if (selectedFilePreviewUrl) {
      URL.revokeObjectURL(selectedFilePreviewUrl);
    }

    setSelectedFile(file);
    setSelectedFilePreviewUrl(file ? URL.createObjectURL(file) : "");
    setCropZoom(1);
  }

  function handleLogout() {
    clearStoredToken();
    setToken(null);
    navigate("/login-form");
  }

  const phoneValidation = validatePhoneValue(phoneDraft, { required: true });
  const canSavePhone = phoneValidation.valid && phoneValidation.value !== profile?.phone && !saving;

  return (
    <div className="min-h-screen bg-[#050505] p-[6px] text-white">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[210px_1fr] gap-8">
        <aside className="flex max-h-[calc(100vh-12px)] flex-col overflow-hidden rounded-r-[28px] border border-white/45 bg-[#464646]">
          <LogoMark />

          <div className="mx-3 border-t border-white/35 py-3 text-center text-[12px] text-white/78">
            {profile?.phone ? "Clinic connected" : "No clinic"}
          </div>

          <div className="mt-10 border-b border-white/12">
            <Link to="/home" className="flex h-9 items-center gap-2 border-t border-white/12 px-4 text-[13px] text-white/82">
              <Home size={14} strokeWidth={1.8} />
              Home page
            </Link>
            <div className="px-5 py-2 text-[11px] text-white/78">AI-Assistant</div>
            <Link to="/chat" className="flex h-9 items-center gap-2 px-5 text-[13px] font-bold text-white">
              <PlusSquare size={15} strokeWidth={1.8} />
              New chat
            </Link>
            <div className="flex h-9 items-center gap-2 px-5 text-[13px] font-bold text-white/55">
              <ClipboardList size={15} strokeWidth={1.8} />
              Treatment Plan
            </div>
          </div>

          <div className="flex-1 px-6 py-2 text-[11px] text-white/85">Your chats</div>

          <div className="mx-3 border-t border-white/18 px-2 py-4">
            <div className="flex items-center gap-2">
              {profile?.profile_picture_url ? (
                <img
                  src={toApiUrl(profile.profile_picture_url)}
                  alt={profile.full_name || "User"}
                  className="h-9 w-9 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#b8afa2] text-sm font-bold text-[#423b33]">
                  {(profile?.first_name || "U").charAt(0).toUpperCase()}
                </div>
              )}
              <p className="min-w-0 flex-1 truncate text-[12px] font-bold text-white">
                {profile?.full_name || "User"}
              </p>
            </div>
            <LogoutConfirmDialog onConfirm={handleLogout}>
              <button
                type="button"
                className="mt-5 flex w-full items-center justify-center gap-2 text-[13px] font-extrabold text-white transition hover:text-white/80"
              >
                Logout
                <LogOut size={16} strokeWidth={2.2} />
              </button>
            </LogoutConfirmDialog>
          </div>
        </aside>

        <main className="flex h-[calc(100vh-12px)] flex-col rounded-tl-[24px] border border-white/45 bg-[#454545]">
          <div className="mx-auto w-[92%] border-b border-white/45 px-8 py-9">
            <h1 className="text-[28px] font-extrabold">profile</h1>
          </div>

          <div className="mx-auto mt-12 grid w-[70%] grid-cols-[180px_1px_1fr] gap-10">
            <div className="flex flex-col items-center">
              <div className="flex h-28 w-28 items-center justify-center rounded-full border border-white/18 bg-white/5">
                {profile?.profile_picture_url ? (
                  <img
                    src={toApiUrl(profile.profile_picture_url)}
                    alt={profile.full_name || "Profile"}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <UserRound size={72} className="text-white" strokeWidth={1.7} />
                )}
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="mt-4 rounded bg-white px-4 py-1.5 text-[10px] font-bold text-[#202020] transition hover:bg-white/85"
              >
                Edit Picture
              </button>
              {profile?.profile_picture_url ? (
                <button
                  type="button"
                  onClick={deleteProfilePicture}
                  disabled={saving}
                  className="mt-2 rounded border border-white/45 px-4 py-1.5 text-[10px] font-bold text-white transition hover:bg-white/10 disabled:opacity-45"
                >
                  Delete Picture
                </button>
              ) : null}
              {selectedFile ? <p className="mt-2 max-w-[150px] truncate text-[10px] text-white/55">{selectedFile.name}</p> : null}
            </div>

            <div className="bg-white/45" />

            <div className="grid gap-x-16 gap-y-8 pt-8 md:grid-cols-2">
              <Field label="First name:" value={profile?.first_name} />
              <Field label="Last name:" value={profile?.last_name} />
              <Field label="Email Address:" value={profile?.email} />
              <form onSubmit={handleDateOfBirthSubmit} className="max-w-[260px]">
                <label className="block">
                  <span className="text-[14px] font-extrabold text-white">Date of birth:</span>
                  <input
                    type="date"
                    value={dateOfBirthDraft}
                    onChange={(event) => setDateOfBirthDraft(event.target.value)}
                    className="mt-2 w-full border-b border-white/45 bg-[#070a14] pb-3 text-[13px] text-white outline-none"
                  />
                </label>
                <button
                  type="submit"
                  disabled={!dateOfBirthDraft || dateOfBirthDraft === profile?.date_of_birth || saving}
                  className="mt-4 rounded bg-white px-4 py-2 text-[12px] font-bold text-[#202020] transition hover:bg-white/85 disabled:opacity-45"
                >
                  {saving ? "Saving..." : profile?.date_of_birth ? "Update date of birth" : "Add date of birth"}
                </button>
              </form>
              <form onSubmit={handlePhoneSubmit} className="md:col-span-2 max-w-[360px]">
                <CountryPhoneInput
                  label="Mobile number:"
                  value={phoneDraft}
                  onChange={setPhoneDraft}
                  required
                  disabled={saving}
                />
                <button
                  type="submit"
                  disabled={!canSavePhone}
                  className="mt-4 rounded bg-white px-4 py-2 text-[12px] font-bold text-[#202020] transition hover:bg-white/85 disabled:opacity-45"
                >
                  {saving ? "Saving..." : profile?.phone ? "Update mobile number" : "Add mobile number"}
                </button>
              </form>
              <Field label="Dental Clinic:" value={profile?.phone ? "Connected clinic" : "Not connected"} />
              <Field label="Dentist:" value={profile?.role === "dentist" ? profile.full_name : "Not assigned"} />
              {error ? (
                <div className="md:col-span-2 rounded-lg border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                  {error}
                </div>
              ) : null}
            </div>
          </div>
        </main>
      </div>

      {uploadOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 px-6">
          <div className="relative w-full max-w-[560px] rounded-[32px] border border-white bg-[#7b7b78] px-8 py-10 text-center shadow-2xl">
            <button
              type="button"
              onClick={() => {
                setUploadOpen(false);
                setSelectedFile(null);
                setSelectedFilePreviewUrl("");
                setCropZoom(1);
              }}
              className="absolute right-6 top-5 text-white transition hover:text-white/75"
              aria-label="Close upload"
            >
              <X size={30} strokeWidth={3} />
            </button>

            <label className="mx-auto mt-12 flex h-[270px] w-[325px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[28px] border border-[#aeb7c5]/70 bg-[#7f7f7c] text-white/45 transition hover:bg-[#858581]">
              {selectedFilePreviewUrl ? (
                <div className="flex h-full w-full items-center justify-center">
                  <div className="h-[230px] w-[230px] overflow-hidden rounded-full border border-white/70">
                    <img
                      src={selectedFilePreviewUrl}
                      alt={selectedFile?.name || "Selected profile"}
                      className="h-full w-full object-cover"
                      style={{ transform: `scale(${cropZoom})` }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <Upload size={84} strokeWidth={1.3} />
                  <span className="mt-5 text-[18px]">Upload your picture</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={saving}
                onChange={handleFileChange}
              />
            </label>

            {selectedFilePreviewUrl ? (
              <label className="mx-auto mt-5 block w-[325px] text-left text-[12px] font-bold text-white/70">
                Zoom
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={cropZoom}
                  onChange={(event) => setCropZoom(Number(event.target.value))}
                  className="mt-2 w-full accent-white"
                />
              </label>
            ) : null}

            <button
              type="button"
              onClick={confirmPictureUpload}
              disabled={!selectedFile || saving}
              className="mt-8 rounded-xl bg-[#eef4fd] px-8 py-4 text-[16px] font-bold text-[#020817] transition hover:bg-white disabled:opacity-45"
            >
              {saving ? "saving..." : "confirm"}
            </button>
            {selectedFile ? (
              <p className="mt-4 truncate text-[13px] text-white/65">{selectedFile.name}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
