import assert from "node:assert/strict";
import { test } from "node:test";

import {
  authorizationUrl,
  base64Url,
  checkCallback,
  codeChallenge,
  logoutUrl,
  newPendingSignIn,
  PENDING_MAX_AGE_MS,
  safeRedirect,
} from "./pkce.ts";

test("code challenge matches the RFC 7636 appendix B example", async () => {
  assert.equal(
    await codeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  );
  assert.equal(base64Url(new Uint8Array([251, 255])), "-_8");
});

test("authorization URL carries PKCE, state and nonce", async () => {
  const pending = newPendingSignIn(null);
  const url = new URL(
    await authorizationUrl(
      {
        enabled: true,
        client_id: "care",
        scope: "openid profile",
        authorization_endpoint: "http://sso.test/auth",
      },
      pending,
      "http://care.test",
    ),
  );
  assert.equal(
    url.searchParams.get("redirect_uri"),
    "http://care.test/public/sso/callback",
  );
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("state"), pending.state);
  assert.equal(url.searchParams.get("nonce"), pending.nonce);
  assert.notEqual(url.searchParams.get("code_challenge"), pending.verifier);
});

test("callback is refused unless state matches a fresh pending sign-in", () => {
  const pending = newPendingSignIn(null);
  const ok = new URLSearchParams({ state: pending.state, code: "abc" });
  assert.deepEqual(checkCallback(ok, pending), { ok: true, code: "abc" });
  assert.equal(checkCallback(ok, null).ok, false);
  assert.deepEqual(
    checkCallback(
      new URLSearchParams({ state: "forged", code: "abc" }),
      pending,
    ),
    { ok: false, reason: "state_mismatch" },
  );
  assert.deepEqual(
    checkCallback(ok, pending, pending.createdAt + PENDING_MAX_AGE_MS + 1),
    { ok: false, reason: "expired" },
  );
  assert.deepEqual(
    checkCallback(new URLSearchParams({ error: "access_denied" }), pending),
    { ok: false, reason: "provider_error" },
  );
});

test("post-sign-in redirects stay on this origin", () => {
  assert.equal(
    safeRedirect("/facility/1?x=2", "http://care.test"),
    "/facility/1?x=2",
  );
  assert.equal(safeRedirect("http://evil.test/x", "http://care.test"), null);
  assert.equal(safeRedirect("//evil.test/x", "http://care.test"), null);
  assert.equal(safeRedirect(null, "http://care.test"), null);
});

test("logout URL carries the hint and the return address", () => {
  const url = new URL(
    logoutUrl(
      {
        enabled: true,
        client_id: "care",
        end_session_endpoint: "https://sso.example/logout",
      },
      "hint.jwt",
      "https://care.example/login?vg_sso=start",
    ) ?? "",
  );
  assert.equal(url.origin + url.pathname, "https://sso.example/logout");
  assert.equal(url.searchParams.get("client_id"), "care");
  assert.equal(url.searchParams.get("id_token_hint"), "hint.jwt");
  assert.equal(
    url.searchParams.get("post_logout_redirect_uri"),
    "https://care.example/login?vg_sso=start",
  );
});

test("no logout URL when the provider has no end-session endpoint", () => {
  assert.equal(logoutUrl({ enabled: true, client_id: "care" }, "h", "x"), null);
});
