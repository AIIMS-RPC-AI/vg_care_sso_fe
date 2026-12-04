import { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { API, exchangeCode } from "@/utils/api";
import {
  CALLBACK_PATH,
  checkCallback,
  ID_TOKEN_HINT_KEY,
  PENDING_KEY,
  type PendingSignIn,
} from "@/utils/pkce";

type Status = "working" | "failed";

function readPending(): PendingSignIn | null {
  try {
    return JSON.parse(sessionStorage.getItem(PENDING_KEY) || "null");
  } catch {
    return null;
  }
}

/** Where the SSO provider sends the browser back. Finishes the sign-in. */
export default function SsoCallback() {
  const { t } = useTranslation();
  const auth = useContext(window.AuthUserContext);
  const [status, setStatus] = useState<Status>("working");
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !auth) return;
    started.current = true;

    const params = new URLSearchParams(window.location.search);
    const pending = readPending();
    sessionStorage.removeItem(PENDING_KEY); // one attempt per pending sign-in
    const check = checkCallback(params, pending);
    if (!check.ok || !pending) {
      setStatus("failed");
      return;
    }

    (async () => {
      try {
        const config = await API.config();
        const provider = await exchangeCode(
          config,
          check.code,
          pending.verifier,
          window.location.origin + CALLBACK_PATH,
        );
        const tokens = await API.token({ ...provider, nonce: pending.nonce });
        localStorage.setItem(ID_TOKEN_HINT_KEY, provider.id_token);
        await auth.signInWithTokens(tokens, pending.redirectTo ?? "/");
      } catch {
        setStatus("failed");
      }
    })();
  }, [auth]);

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      {status === "working" ? (
        <p role="status" className="text-sm text-gray-600">
          {t("sso__signing_in")}
        </p>
      ) : (
        <div role="alert" className="grid gap-3 text-center">
          <p className="text-sm">{t("sso__sign_in_failed")}</p>
          <a className="text-sm underline" href="/login">
            {t("sso__back_to_login")}
          </a>
        </div>
      )}
    </div>
  );
}
