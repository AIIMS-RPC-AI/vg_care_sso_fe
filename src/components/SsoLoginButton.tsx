import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import Page from "@/components/Page";
import { Button } from "@/components/ui/button";
import { API } from "@/utils/api";
import {
  authorizationUrl,
  ID_TOKEN_HINT_KEY,
  logoutUrl,
  newPendingSignIn,
  PENDING_KEY,
  safeRedirect,
  START_PARAM,
} from "@/utils/pkce";

/**
 * "Sign in with SSO" on the staff login card. Hidden unless the backend enables it.
 * If an earlier SSO user's provider session may still be open in this browser, it is ended first, so
 * the next person is asked for their own credentials; the provider then returns here with
 * `?vg_sso=start`, which starts the sign-in without a second click. "Switch user" lands here the same way.
 */
export default function SsoLoginButton() {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const autoStarted = useRef(false);
  const { data: config } = useQuery({
    queryKey: ["vg_care_sso", "config"],
    queryFn: () => API.config(),
    staleTime: 5 * 60 * 1000,
  });

  const start = async () => {
    if (!config?.enabled) return;
    setFailed(false);
    try {
      const origin = window.location.origin;
      const params = new URLSearchParams(window.location.search);
      const hint = localStorage.getItem(ID_TOKEN_HINT_KEY);
      if (hint) {
        localStorage.removeItem(ID_TOKEN_HINT_KEY); // one attempt; a failed logout must not loop
        const back = new URL("/login", origin);
        back.searchParams.set(START_PARAM, "start");
        const redirect = params.get("redirect");
        if (redirect) back.searchParams.set("redirect", redirect);
        const logout = logoutUrl(config, hint, back.toString());
        if (logout) {
          window.location.assign(logout);
          return;
        }
      }
      const redirectTo = safeRedirect(params.get("redirect"), origin);
      const pending = newPendingSignIn(redirectTo);
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
      window.location.assign(await authorizationUrl(config, pending, origin));
    } catch {
      setFailed(true);
    }
  };

  useEffect(() => {
    if (!config?.enabled || autoStarted.current) return;
    if (
      new URLSearchParams(window.location.search).get(START_PARAM) !== "start"
    )
      return;
    autoStarted.current = true;
    start();
  });

  if (!config?.enabled) return null;

  return (
    <Page>
      <div className="grid gap-2">
        <Button type="button" variant="outline" onClick={start}>
          {config.label || t("sso__sign_in")}
        </Button>
        {failed && (
          <p role="alert" className="text-sm text-red-600">
            {t("sso__start_failed")}
          </p>
        )}
      </div>
    </Page>
  );
}
