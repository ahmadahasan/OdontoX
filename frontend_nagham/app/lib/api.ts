declare global {
  interface Window {
    __ODONTOX_CONFIG__?: Record<string, string | undefined>;
  }
}

function getDefaultApiBaseUrl() {
  if (typeof window === "undefined" || !window.location) {
    return "http://127.0.0.1:5000/api";
  }

  const { protocol, hostname } = window.location;
  const isLoopback = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";

  if (isLoopback) {
    return `${protocol}//localhost:5000/api`;
  }

  return `${protocol}//${hostname}:5000/api`;
}

function normalizeApiBaseUrl(value?: string) {
  const trimmed = value?.trim().replace(/\/+$/, "") || getDefaultApiBaseUrl();
  if (trimmed.endsWith("/api")) {
    return trimmed;
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return `${trimmed}/api`;
  }

  return `/${trimmed.replace(/^\/+/, "")}/api`;
}

const runtimeApiBaseUrl =
  typeof window !== "undefined"
    ? window.__ODONTOX_CONFIG__?.VITE_API_BASE_URL
    : undefined;

const API_BASE_URL = normalizeApiBaseUrl(
  runtimeApiBaseUrl ||
    (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL,
);

export type ApiRequestOptions = {
  method?: string;
  token?: string | null;
  body?: BodyInit | null;
  headers?: Record<string, string>;
};

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function toApiUrl(path: string) {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }

  const normalizedPath = `/${path.replace(/^\/+/, "")}`;
  const apiPath = API_BASE_URL.endsWith("/api") && normalizedPath.startsWith("/api/")
    ? normalizedPath.slice(4)
    : normalizedPath;

  return `${API_BASE_URL}${apiPath}`;
}

export async function apiRequest<T>(
  path: string,
  { method = "GET", token, body = null, headers = {} }: ApiRequestOptions = {},
): Promise<T> {
  const finalHeaders = new Headers(headers);

  if (token) {
    finalHeaders.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(toApiUrl(path), {
    method,
    headers: finalHeaders,
    body,
  });

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json() : null;

  if (!response.ok) {
    throw new ApiError(response.status, payload?.message || "Request failed");
  }

  return payload as T;
}

export { API_BASE_URL };
