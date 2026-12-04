/**
 * Authorization-code + PKCE helpers (RFC 7636). Pure functions over Web Crypto,
 * so they run unchanged in the browser and under `node --test`.
 */

export interface SsoConfig {
  enabled: boolean;
  issuer?: string;
  client_id?: string;
  scope?: string;
  label?: string;
  authorization_endpoint?: string;
  token_endpoint?: string;
  end_session_endpoint?: string;
}

/** What the browser remembers between leaving for the SSO page and coming back. */
export interface PendingSignIn {
  state: string;
  nonce: string;
  verifier: string;
  redirectTo: string | null;
  createdAt: number;
}

export const CALLBACK_PATH = "/public/sso/callback";
export const PENDING_KEY = "vg_care_sso_pending";
/**
 * The id_token of the last SSO sign-in in this browser, kept only as the `id_token_hint` that lets
 * the provider end its own session without a "Do you want to log out?" page. The backend refuses a
 * replayed id_token, so it can't be traded for CARE tokens again.
 */
export const ID_TOKEN_HINT_KEY = "vg_care_sso_id_token";
/** `/login?vg_sso=start` starts the SSO sign-in as soon as the login page loads. */
export const START_PARAM = "vg_sso";
/** A sign-in not finished within this time is discarded. */
export const PENDING_MAX_AGE_MS = 10 * 60 * 1000;

export function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function randomToken(byteLength = 32): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export async function codeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return base64Url(new Uint8Array(digest));
}

export function newPendingSignIn(redirectTo: string | null): PendingSignIn {
  return {
    state: randomToken(),
    nonce: randomToken(),
    verifier: randomToken(48),
    redirectTo,
    createdAt: Date.now(),
  };
}

export async function authorizationUrl(
  config: SsoConfig,
  pending: PendingSignIn,
  origin: string,
): Promise<string> {
  if (!config.authorization_endpoint || !config.client_id) {
    throw new Error("SSO is not configured");
  }
  const url = new URL(config.authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: config.client_id,
    redirect_uri: origin + CALLBACK_PATH,
    scope: config.scope || "openid",
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: await codeChallenge(pending.verifier),
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

/**
 * RP-initiated logout (OpenID Connect RP-Initiated Logout 1.0). Without it, the provider's own session
 * survives a CARE log out on a shared PC, and the next "Sign in with SSO" silently signs the previous
 * user back in; `prompt=login` doesn't help, as Keycloak re-authenticates that same user.
 */
export function logoutUrl(
  config: SsoConfig,
  idTokenHint: string,
  postLogoutRedirect: string,
): string | null {
  if (!config.end_session_endpoint || !config.client_id) return null;
  const url = new URL(config.end_session_endpoint);
  url.search = new URLSearchParams({
    client_id: config.client_id,
    id_token_hint: idTokenHint,
    post_logout_redirect_uri: postLogoutRedirect,
  }).toString();
  return url.toString();
}

/** Only same-origin paths may be used as a post-sign-in destination. */
export function safeRedirect(
  value: string | null,
  origin: string,
): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, origin);
    return url.origin === origin ? url.pathname + url.search : null;
  } catch {
    return null;
  }
}

export type CallbackCheck =
  | { ok: true; code: string }
  | {
      ok: false;
      reason:
        | "provider_error"
        | "no_pending"
        | "expired"
        | "state_mismatch"
        | "no_code";
    };

export function checkCallback(
  params: URLSearchParams,
  pending: PendingSignIn | null,
  now = Date.now(),
): CallbackCheck {
  if (params.get("error")) return { ok: false, reason: "provider_error" };
  if (!pending) return { ok: false, reason: "no_pending" };
  if (now - pending.createdAt > PENDING_MAX_AGE_MS) {
    return { ok: false, reason: "expired" };
  }
  if (params.get("state") !== pending.state) {
    return { ok: false, reason: "state_mismatch" };
  }
  const code = params.get("code");
  return code ? { ok: true, code } : { ok: false, reason: "no_code" };
}
