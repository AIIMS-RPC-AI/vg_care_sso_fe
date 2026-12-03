import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import Page from "@/components/Page";
import { Button } from "@/components/ui/button";
import { API } from "@/utils/api";
import {
  authorizationUrl,
  newPendingSignIn,
  PENDING_KEY,
  safeRedirect,
} from "@/utils/pkce";

/** "Sign in with SSO" on the staff login card. Hidden unless the backend enables it. */
export default function SsoLoginButton() {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const { data: config } = useQuery({
    queryKey: ["vg_care_sso", "config"],
    queryFn: () => API.config(),
    staleTime: 5 * 60 * 1000,
  });

  if (!config?.enabled) return null;

  const start = async () => {
    setFailed(false);
    try {
      const origin = window.location.origin;
      const redirectTo = safeRedirect(
        new URLSearchParams(window.location.search).get("redirect"),
        origin,
      );
      const pending = newPendingSignIn(redirectTo);
      sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
      window.location.assign(await authorizationUrl(config, pending, origin));
    } catch {
      setFailed(true);
    }
  };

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
