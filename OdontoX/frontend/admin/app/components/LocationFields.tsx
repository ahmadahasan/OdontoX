import { useEffect, useRef, useState } from 'react';
import { MapPin, Search } from 'lucide-react';

export type LocationValue = {
  addressLabel: string;
  latitude: string;
  longitude: string;
  googlePlaceId: string;
};

type GoogleLocation = {
  places?: {
    Autocomplete?: new (input: HTMLInputElement, options?: Record<string, unknown>) => LegacyAutocomplete;
  };
};

type LegacyAutocomplete = {
  addListener: (eventName: string, handler: () => void) => { remove?: () => void };
  getPlace: () => {
    formatted_address?: string;
    name?: string;
    place_id?: string;
    geometry?: { location?: { lat?: () => number; lng?: () => number } };
  };
};

declare global {
  interface Window {
    google?: { maps?: GoogleLocation };
    __odontoxPlacesMapsLoader__?: Promise<void>;
    __odontoXGoogleMapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}

type MapsDiagnostics = {
  hasGoogleMapsKey: boolean;
  keyPrefix: string;
  mapsLoaded: boolean;
  placesAutocompleteAvailable: boolean;
  scriptSrcIncludesPlaces: boolean;
  autocompleteMode: "legacy" | "manual";
  loadError: string | null;
};

const inputClass =
  "w-full rounded-[8px] border border-white bg-transparent px-4 py-2 text-[15px] text-white placeholder-white/45 focus:outline-none";

export const emptyLocationValue = (): LocationValue => ({
  addressLabel: '',
  latitude: '',
  longitude: '',
  googlePlaceId: '',
});

const mapsKey = () => (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

const keyDiagnostics = () => {
  const apiKey = mapsKey();
  return {
    hasGoogleMapsKey: Boolean(apiKey),
    keyPrefix: apiKey ? apiKey.slice(0, 6) : '',
  };
};

const logMapsDiagnostics = (diagnostics: MapsDiagnostics) => {
  console.info('[OdontoX Google Places]', diagnostics);
};

const MAPS_SCRIPT_ID = "odontox-google-maps-places-script";
const MAPS_CALLBACK = "__odontoXGoogleMapsReady";

const placesAutocompleteAvailable = () => Boolean(window.google?.maps?.places?.Autocomplete);

const scriptSrcIncludesPlaces = () => {
  const script = document.getElementById(MAPS_SCRIPT_ID) as HTMLScriptElement | null;
  return Boolean(script?.src.includes("libraries=places"));
};

const loadPlacesCompatibleMaps = async () => {
  if (placesAutocompleteAvailable()) return;
  const apiKey = mapsKey();
  if (!apiKey) {
    throw new Error('Google Maps search is not configured.');
  }
  if (!window.__odontoxPlacesMapsLoader__) {
    window.__odontoxPlacesMapsLoader__ = new Promise<void>((resolve, reject) => {
      const existingScript = document.getElementById(MAPS_SCRIPT_ID) as HTMLScriptElement | null;
      if (existingScript) {
        if (existingScript.dataset.loaded === "true" && placesAutocompleteAvailable()) {
          resolve();
          return;
        }
        if (existingScript.dataset.loaded === "true" || !existingScript.src.includes("libraries=places")) {
          existingScript.remove();
        } else {
          existingScript.addEventListener('load', () => resolve(), { once: true });
          existingScript.addEventListener('error', () => reject(new Error('Google Maps failed to load.')), { once: true });
          return;
        }
      }
      const script = document.createElement('script');
      const previousCallback = window.__odontoXGoogleMapsReady;
      const onReady = () => {
        previousCallback?.();
        script.dataset.loaded = "true";
        if (placesAutocompleteAvailable()) {
          resolve();
          return;
        }
        reject(new Error('Google Places Autocomplete did not load.'));
      };
      window.__odontoXGoogleMapsReady = onReady;
      script.id = MAPS_SCRIPT_ID;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&v=weekly&callback=${MAPS_CALLBACK}`;
      script.async = true;
      script.defer = true;
      script.onload = () => {
        script.dataset.loaded = "true";
      };
      script.onerror = () => reject(new Error('Google Maps failed to load.'));
      document.head.appendChild(script);
    });
  }
  await window.__odontoxPlacesMapsLoader__;
  if (!placesAutocompleteAvailable()) {
    throw new Error('Google Places Autocomplete is unavailable.');
  }
};

const clearFailedPlacesLoader = () => {
  if (!placesAutocompleteAvailable()) {
    window.__odontoxPlacesMapsLoader__ = undefined;
  }
};

export function validateLocationValue(value: LocationValue) {
  const latitude = value.latitude.trim();
  const longitude = value.longitude.trim();

  if (latitude) {
    const parsed = Number(latitude);
    if (!Number.isFinite(parsed) || parsed < -90 || parsed > 90) {
      return 'Latitude must be a number between -90 and 90.';
    }
  }
  if (longitude) {
    const parsed = Number(longitude);
    if (!Number.isFinite(parsed) || parsed < -180 || parsed > 180) {
      return 'Longitude must be a number between -180 and 180.';
    }
  }
  if ((latitude && !longitude) || (!latitude && longitude)) {
    return 'Latitude and longitude must be saved together.';
  }
  return '';
}

export function toLocationPayload(value: LocationValue) {
  return {
    address_label: value.addressLabel.trim() || null,
    latitude: value.latitude.trim() ? Number(value.latitude) : null,
    longitude: value.longitude.trim() ? Number(value.longitude) : null,
    google_place_id: value.googlePlaceId.trim() || null,
  };
}

function GooglePlaceSearch({
  disabled,
  onSelect,
  tone,
}: {
  disabled?: boolean;
  onSelect: (value: LocationValue) => void;
  tone: "dark" | "light";
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const legacyInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<MapsDiagnostics["autocompleteMode"]>("manual");
  const initialKeyDiagnostics = keyDiagnostics();
  const [status, setStatus] = useState(
    initialKeyDiagnostics.hasGoogleMapsKey
      ? 'Loading Google Places...'
      : 'Google Maps key not loaded. Restart frontend after editing .env.',
  );

  useEffect(() => {
    const initialDiagnostics: MapsDiagnostics = {
      ...keyDiagnostics(),
      mapsLoaded: Boolean(window.google?.maps),
      placesAutocompleteAvailable: placesAutocompleteAvailable(),
      scriptSrcIncludesPlaces: scriptSrcIncludesPlaces(),
      autocompleteMode: "manual",
      loadError: null,
    };
    logMapsDiagnostics(initialDiagnostics);

    if (!initialDiagnostics.hasGoogleMapsKey) {
      setStatus('Google Maps key not loaded. Restart frontend after editing .env.');
      return;
    }
    if (disabled || !hostRef.current) {
      return;
    }

    let legacyListener: { remove?: () => void } | null = null;
    let disposed = false;
    const previousAuthFailure = window.gm_authFailure;
    window.gm_authFailure = () => {
      previousAuthFailure?.();
      const loadError = 'Google Maps rejected the API key or its project configuration.';
      logMapsDiagnostics({
        ...keyDiagnostics(),
        mapsLoaded: Boolean(window.google?.maps),
        placesAutocompleteAvailable: placesAutocompleteAvailable(),
        scriptSrcIncludesPlaces: scriptSrcIncludesPlaces(),
        autocompleteMode: "manual",
        loadError,
      });
      setStatus(loadError);
    };

    const mount = async () => {
      try {
        await loadPlacesCompatibleMaps();
        const LegacyAutocomplete = window.google?.maps?.places?.Autocomplete;
        logMapsDiagnostics({
          ...keyDiagnostics(),
          mapsLoaded: Boolean(window.google?.maps),
          placesAutocompleteAvailable: Boolean(LegacyAutocomplete),
          scriptSrcIncludesPlaces: scriptSrcIncludesPlaces(),
          autocompleteMode: LegacyAutocomplete ? "legacy" : "manual",
          loadError: null,
        });
        if (disposed) {
          return;
        }

        if (LegacyAutocomplete && legacyInputRef.current) {
          const legacy = new LegacyAutocomplete(legacyInputRef.current, {
            fields: ['formatted_address', 'geometry', 'name', 'place_id'],
          });
          legacyListener = legacy.addListener('place_changed', () => {
            const place = legacy.getPlace();
            const latitude = place.geometry?.location?.lat?.();
            const longitude = place.geometry?.location?.lng?.();
            onSelect({
              addressLabel: place.formatted_address || place.name || legacyInputRef.current?.value || '',
              latitude: Number.isFinite(latitude) ? String(latitude) : '',
              longitude: Number.isFinite(longitude) ? String(longitude) : '',
              googlePlaceId: place.place_id || '',
            });
          });
          setMode("legacy");
          setStatus('');
          return;
        }

        throw new Error('Google Places autocomplete is unavailable.');
      } catch (error) {
        const loadError = error instanceof Error ? error.message : 'Google Places failed to load.';
        logMapsDiagnostics({
          ...keyDiagnostics(),
          mapsLoaded: Boolean(window.google?.maps),
          placesAutocompleteAvailable: placesAutocompleteAvailable(),
          scriptSrcIncludesPlaces: scriptSrcIncludesPlaces(),
          autocompleteMode: "manual",
          loadError,
        });
        clearFailedPlacesLoader();
        setStatus(loadError);
      }
    };

    void mount();
    return () => {
      disposed = true;
      window.gm_authFailure = previousAuthFailure;
      legacyListener?.remove?.();
    };
  }, [disabled, onSelect]);

  return (
    <div>
      <div className={`mb-2 flex items-center gap-2 text-[13px] ${tone === "light" ? "text-slate-600" : "text-white/72"}`}>
        <Search size={15} />
        Google Places
      </div>
      <div ref={hostRef} />
      <input
        ref={legacyInputRef}
        aria-label="Search Google Places legacy autocomplete"
        placeholder="Search for a place"
        disabled={disabled}
        className={`mt-2 block w-full rounded-[8px] border px-3 py-2 text-[14px] ${
          tone === "light"
            ? "border-slate-300 bg-white text-slate-900 placeholder-slate-400"
            : "border-white/45 bg-white text-[#202124] placeholder-[#5f6368]"
        }`}
      />
      {status ? <p className={`mt-2 text-[12px] ${tone === "light" ? "text-slate-500" : "text-white/58"}`}>{status}</p> : null}
    </div>
  );
}

export function LocationFields({
  value,
  onChange,
  disabled = false,
  error = '',
  tone = "dark",
}: {
  value: LocationValue;
  onChange: (value: LocationValue) => void;
  disabled?: boolean;
  error?: string;
  tone?: "dark" | "light";
}) {
  const update = (field: keyof LocationValue, next: string) => onChange({ ...value, [field]: next });
  const fieldClass = tone === "light"
    ? "w-full rounded-[8px] border border-slate-300 bg-white px-4 py-2 text-[15px] text-slate-900 placeholder-slate-400 focus:outline-none"
    : inputClass;
  const labelClass = tone === "light" ? "grid gap-1 text-[13px] text-slate-600" : "grid gap-1 text-[13px] text-white/75";

  return (
    <section className={`rounded-[14px] border p-4 ${
      tone === "light" ? "border-slate-200 bg-slate-50" : "border-white/35 bg-black/15"
    }`}>
      <div className={`mb-4 flex items-center gap-2 text-[16px] font-semibold ${tone === "light" ? "text-slate-900" : "text-white"}`}>
        <MapPin size={17} />
        Location
      </div>
      <GooglePlaceSearch disabled={disabled} onSelect={onChange} tone={tone} />
      <div className="mt-4 grid gap-3">
        <label className={labelClass}>
          Address label
          <input
            value={value.addressLabel}
            onChange={(event) => update('addressLabel', event.target.value)}
            disabled={disabled}
            className={fieldClass}
            placeholder="Clinic or doctor address"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>
            Latitude
            <input
              inputMode="decimal"
              value={value.latitude}
              onChange={(event) => update('latitude', event.target.value)}
              disabled={disabled}
              className={fieldClass}
              placeholder="31.9539000"
            />
          </label>
          <label className={labelClass}>
            Longitude
            <input
              inputMode="decimal"
              value={value.longitude}
              onChange={(event) => update('longitude', event.target.value)}
              disabled={disabled}
              className={fieldClass}
              placeholder="35.9106000"
            />
          </label>
        </div>
        <label className={labelClass}>
          Google place ID
          <input
            value={value.googlePlaceId}
            onChange={(event) => update('googlePlaceId', event.target.value)}
            disabled={disabled}
            className={fieldClass}
            placeholder="Optional place id"
          />
        </label>
      </div>
      {error ? <p className={`mt-3 rounded-[8px] border p-2 text-[13px] ${
        tone === "light" ? "border-rose-300 bg-rose-50 text-rose-700" : "border-red-300/50 bg-red-950/35 text-red-100"
      }`}>{error}</p> : null}
    </section>
  );
}
