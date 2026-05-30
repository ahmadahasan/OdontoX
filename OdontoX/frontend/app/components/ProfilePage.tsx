import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import { useNavigate } from "react-router";
import { ApiError, apiRequest, toApiUrl } from "../lib/api";
import { clearStoredToken, getStoredToken } from "../lib/auth";
import { validatePhoneValue } from "../lib/countryCodes";
import { CountryPhoneInput } from "./CountryPhoneInput";
import { PatientSidebar } from "./PatientSidebar";

type Profile = {
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone: string | null;
  date_of_birth?: string | null;
  medical_conditions?: string | null;
  current_medications?: string | null;
  profile_picture_url: string | null;
  role?: string | null;
};

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-[14px] font-extrabold text-white">{label}</p>
      <p className="mt-2 min-h-5 text-[13px] text-white/68">{value || "Not added"}</p>
    </div>
  );
}

function splitMedicalItems(value?: string | null) {
  if (!value?.trim()) {
    return [];
  }

  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinMedicalItems(items: string[]) {
  return items.map((item) => item.trim()).filter(Boolean).join("\n");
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
  const [medicalItemDraft, setMedicalItemDraft] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreviewUrl, setSelectedFilePreviewUrl] = useState("");
  const [cropZoom, setCropZoom] = useState(1);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [medicalModal, setMedicalModal] = useState<"condition" | "medication" | null>(null);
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
    medicalConditions,
    currentMedications,
  }: {
    file?: File | null;
    phone?: string;
    dateOfBirth?: string;
    medicalConditions?: string;
    currentMedications?: string;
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
      formData.append("medical_conditions", medicalConditions ?? (profile.medical_conditions || ""));
      formData.append("current_medications", currentMedications ?? (profile.current_medications || ""));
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
      setMedicalItemDraft("");
      setSelectedFile(null);
      setSelectedFilePreviewUrl("");
      setCropZoom(1);
      setUploadOpen(false);
      setMedicalModal(null);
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

  async function handleMedicalItemSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!medicalModal) {
      return;
    }

    const nextItem = medicalItemDraft.trim();
    if (!nextItem) {
      setError("Enter an item before saving.");
      return;
    }

    if (nextItem.length > 120) {
      setError("Each item must be 120 characters or fewer.");
      return;
    }

    const currentItems =
      medicalModal === "condition"
        ? splitMedicalItems(profile?.medical_conditions)
        : splitMedicalItems(profile?.current_medications);
    const duplicate = currentItems.some((item) => item.toLocaleLowerCase() === nextItem.toLocaleLowerCase());
    if (duplicate) {
      setError("This item is already listed.");
      return;
    }

    const nextValue = joinMedicalItems([...currentItems, nextItem]);
    if (nextValue.length > 2000) {
      setError("Medical information must be 2000 characters or fewer.");
      return;
    }

    await saveProfile(
      medicalModal === "condition"
        ? { medicalConditions: nextValue }
        : { currentMedications: nextValue },
    );
  }

  async function removeMedicalItem(type: "condition" | "medication", index: number) {
    const currentItems =
      type === "condition"
        ? splitMedicalItems(profile?.medical_conditions)
        : splitMedicalItems(profile?.current_medications);
    const nextItems = currentItems.filter((_, itemIndex) => itemIndex !== index);

    await saveProfile(
      type === "condition"
        ? { medicalConditions: joinMedicalItems(nextItems) }
        : { currentMedications: joinMedicalItems(nextItems) },
    );
  }

  function openMedicalModal(type: "condition" | "medication") {
    setError("");
    setMedicalItemDraft("");
    setMedicalModal(type);
  }

  function closeMedicalModal() {
    setMedicalItemDraft("");
    setMedicalModal(null);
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
  const conditionItems = splitMedicalItems(profile?.medical_conditions);
  const medicationItems = splitMedicalItems(profile?.current_medications);
  const canSaveMedicalItem = !saving && medicalItemDraft.trim().length > 0 && medicalItemDraft.trim().length <= 120;

  return (
    <div className="min-h-screen bg-[image:var(--odontox-page-bg)] p-[6px] text-[var(--odontox-text)]">
      <div className="grid min-h-[calc(100vh-12px)] grid-cols-[210px_1fr] gap-8">
        <PatientSidebar
          profile={profile}
          chats={[]}
          clinicLabel={profile?.phone ? "Clinic connected" : "No clinic"}
          onCreateChat={() => navigate("/chat")}
          onLogout={handleLogout}
        />

        <main className="flex h-[calc(100vh-12px)] flex-col overflow-y-auto rounded-tl-[24px] border border-[var(--odontox-border)] bg-[var(--odontox-surface)] backdrop-blur-[15px]">
          <div className="mx-auto w-[92%] border-b border-[var(--odontox-border)] px-8 py-9">
            <h1 className="text-[28px] font-extrabold">profile</h1>
          </div>

          <div className="mx-auto mt-8 grid w-[86%] max-w-[1040px] grid-cols-[160px_1px_minmax(0,1fr)] gap-8 pb-10">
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
                className="mt-4 rounded bg-[var(--odontox-primary)] px-4 py-1.5 text-[10px] font-bold text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white"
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

            <div className="flex min-w-0 flex-col gap-6 pt-3">
              <div className="grid gap-x-14 gap-y-6 md:grid-cols-2">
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
                      className="mt-2 w-full border-b border-[var(--odontox-border-strong)] bg-transparent pb-3 text-[13px] text-white outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={!dateOfBirthDraft || dateOfBirthDraft === profile?.date_of_birth || saving}
                    className="mt-4 rounded bg-[var(--odontox-primary)] px-4 py-2 text-[12px] font-bold text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white disabled:opacity-45"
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
                    className="mt-4 rounded bg-[var(--odontox-primary)] px-4 py-2 text-[12px] font-bold text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white disabled:opacity-45"
                  >
                    {saving ? "Saving..." : profile?.phone ? "Update mobile number" : "Add mobile number"}
                  </button>
                </form>
                <Field label="Dental Clinic:" value={profile?.phone ? "Connected clinic" : "Not connected"} />
                <Field label="Dentist:" value={profile?.role === "dentist" ? profile.full_name : "Not assigned"} />
              </div>

              <section className="rounded-[22px] border border-[var(--odontox-border)] bg-[var(--odontox-surface-strong)] p-5 shadow-[0_18px_60px_rgba(14,42,68,0.28)] backdrop-blur-[15px]">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[16px] font-extrabold text-white">Medical information</h2>
                    <p className="mt-1 text-[12px] text-white/55">Private details shared only with your authorized dentist.</p>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="rounded-[16px] border border-white/8 bg-white/[0.03] p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[13px] font-extrabold text-white">Medical conditions</p>
                      <button
                        type="button"
                        onClick={() => openMedicalModal("condition")}
                        className="inline-flex items-center gap-1.5 rounded bg-[var(--odontox-primary)] px-3 py-2 text-[11px] font-bold text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white disabled:opacity-45"
                        disabled={saving}
                      >
                        <Plus size={14} strokeWidth={2.5} />
                        Add condition
                      </button>
                    </div>
                    {conditionItems.length ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {conditionItems.map((condition, index) => (
                          <div
                            key={`${condition}-${index}`}
                            className="inline-flex max-w-full items-center gap-2 rounded-full border border-sky-300/20 bg-sky-400/10 px-3 py-2 text-[12px] font-semibold text-slate-100"
                          >
                            <span className="max-w-[220px] truncate">{condition}</span>
                            <button
                              type="button"
                              onClick={() => void removeMedicalItem("condition", index)}
                              disabled={saving}
                              className="text-white/65 transition hover:text-white disabled:opacity-40"
                              aria-label={`Remove ${condition}`}
                            >
                              <Trash2 size={14} strokeWidth={2.4} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-4 rounded-[12px] border border-white/8 bg-white/[0.02] px-3 py-3 text-[13px] text-white/58">
                        No conditions added
                      </p>
                    )}
                  </div>

                  <div className="rounded-[16px] border border-white/8 bg-white/[0.03] p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[13px] font-extrabold text-white">Current medications</p>
                      <button
                        type="button"
                        onClick={() => openMedicalModal("medication")}
                        className="inline-flex items-center gap-1.5 rounded bg-[var(--odontox-primary)] px-3 py-2 text-[11px] font-bold text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white disabled:opacity-45"
                        disabled={saving}
                      >
                        <Plus size={14} strokeWidth={2.5} />
                        Add medication
                      </button>
                    </div>
                    {medicationItems.length ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {medicationItems.map((medication, index) => (
                          <div
                            key={`${medication}-${index}`}
                            className="inline-flex max-w-full items-center gap-2 rounded-full border border-sky-300/20 bg-sky-400/10 px-3 py-2 text-[12px] font-semibold text-slate-100"
                          >
                            <span className="max-w-[220px] truncate">{medication}</span>
                            <button
                              type="button"
                              onClick={() => void removeMedicalItem("medication", index)}
                              disabled={saving}
                              className="text-white/65 transition hover:text-white disabled:opacity-40"
                              aria-label={`Remove ${medication}`}
                            >
                              <Trash2 size={14} strokeWidth={2.4} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-4 rounded-[12px] border border-white/8 bg-white/[0.02] px-3 py-3 text-[13px] text-white/58">
                        No medications added
                      </p>
                    )}
                  </div>
                </div>
              </section>
              {error ? (
                <div className="rounded-lg border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">
                  {error}
                </div>
              ) : null}
            </div>
          </div>
        </main>
      </div>

      {medicalModal ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#020617]/82 px-5 backdrop-blur-xl">
          <form
            onSubmit={handleMedicalItemSubmit}
            className="relative w-full max-w-[520px] rounded-[28px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] p-7 shadow-[0_24px_90px_rgba(14,42,68,0.5)] backdrop-blur-[15px]"
          >
            <button
              type="button"
              onClick={closeMedicalModal}
              className="absolute right-5 top-5 text-white transition hover:text-white/75"
              aria-label="Close medical information"
            >
              <X size={24} strokeWidth={2.5} />
            </button>

            <h2 className="pr-10 text-[20px] font-extrabold text-white">
              {medicalModal === "condition" ? "Add medical condition" : "Add current medication"}
            </h2>

            <input
              type="text"
              value={medicalItemDraft}
              onChange={(event) => setMedicalItemDraft(event.target.value.slice(0, 120))}
              maxLength={120}
              disabled={saving}
              placeholder={medicalModal === "condition" ? "Example: Diabetes" : "Example: Metformin 500 mg"}
              className="mt-6 w-full rounded-[18px] border border-[var(--odontox-border)] bg-[var(--odontox-input-bg)] px-4 py-3 text-[14px] leading-6 text-[var(--odontox-text)] outline-none placeholder:text-[rgba(203,213,225,0.62)] focus:border-sky-300/45 focus:ring-2 focus:ring-sky-400/20 disabled:opacity-50"
            />
            <div className="mt-2 flex items-center justify-between gap-4">
              <span className="text-[11px] text-white/50">{medicalItemDraft.trim().length}/120</span>
            </div>

            <div className="mt-7 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={closeMedicalModal}
                className="rounded border border-white/25 px-5 py-2.5 text-[13px] font-bold text-white transition hover:bg-white/10 disabled:opacity-45"
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSaveMedicalItem}
                className="rounded bg-[var(--odontox-primary)] px-5 py-2.5 text-[13px] font-bold text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white disabled:opacity-45"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {uploadOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020617]/85 px-6 backdrop-blur-xl">
          <div className="relative w-full max-w-[560px] rounded-[32px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface)] px-8 py-10 text-center shadow-2xl backdrop-blur-[15px]">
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

            <label className="mx-auto mt-12 flex h-[270px] w-[325px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[28px] border border-[var(--odontox-border-strong)] bg-[var(--odontox-surface-strong)] text-white/45 transition hover:bg-white/10">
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
              className="mt-8 rounded-xl bg-[var(--odontox-primary)] px-8 py-4 text-[16px] font-bold text-[#020617] transition hover:bg-[var(--odontox-primary-strong)] hover:text-white disabled:opacity-45"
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
