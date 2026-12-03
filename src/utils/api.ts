import type { SsoConfig } from "@/utils/pkce";

const STAFF_TOKEN_KEY = "care_access_token";
const PATIENT_TOKEN_KEY = "care_patient_token";
const BASE_PATH = "/api/vg_care_sso";

/** The patient portal authenticates with an OTP token instead of a staff one. */
function getPatientToken(): string | null {
  try {
    const stored = JSON.parse(
      localStorage.getItem(PATIENT_TOKEN_KEY) || "null",
    );
    return stored?.token ?? null;
  } catch {
    return null;
  }
}

export function isPatientSession() {
  return !localStorage.getItem(STAFF_TOKEN_KEY) && !!getPatientToken();
}

function getAuthToken() {
  return localStorage.getItem(STAFF_TOKEN_KEY) ?? getPatientToken();
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(status: number, data: unknown, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

function readErrorMessage(status: number, data: unknown) {
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    const detail = record.detail ?? record.non_field_errors;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && typeof detail[0] === "string")
      return detail[0];
  }
  return `Request failed with status ${status}`;
}

export async function request<T>(
  endpoint: string,
  method: Method = "GET",
  body?: unknown,
  queryParams?: Record<string, string | number | boolean | undefined | null>,
): Promise<T> {
  let url = `${window.CARE_API_URL}${BASE_PATH}${endpoint}`;

  if (queryParams) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(queryParams)) {
      if (value !== undefined && value !== null && value !== "") {
        search.append(key, String(value));
      }
    }
    const qs = search.toString();
    if (qs) url += `?${qs}`;
  }

  const token = getAuthToken();

  const response = await fetch(url, {
    method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // Parse text-then-JSON so empty 204 bodies don't throw.
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data,
      readErrorMessage(response.status, data),
    );
  }

  return data as T;
}

export interface CareTokens {
  access: string;
  refresh: string;
}

export const API = {
  config: () => request<SsoConfig>("/config/"),
  /** Trade the SSO provider's tokens for a CARE session (verified server-side). */
  token: (body: { id_token: string; access_token: string; nonce: string }) =>
    request<CareTokens>("/token/", "POST", body),
};

/** Code-for-token exchange at the SSO provider (public client, PKCE). */
export async function exchangeCode(
  config: SsoConfig,
  code: string,
  verifier: string,
  redirectUri: string,
): Promise<{ id_token: string; access_token: string }> {
  if (!config.token_endpoint || !config.client_id) {
    throw new Error("SSO is not configured");
  }
  const response = await fetch(config.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: config.client_id,
      code_verifier: verifier,
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.id_token || !data?.access_token) {
    throw new ApiError(response.status, data, "SSO token exchange failed");
  }
  return { id_token: data.id_token, access_token: data.access_token };
}
