import { useContext, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { START_PARAM } from "@/utils/pkce";

/**
 * "Switch user" in the user menu: ends this CARE session and sends the browser to the SSO sign-in,
 * where the login button also ends the provider's session so the next person signs in as themself.
 * The previous user's fill drafts stay on this PC only until someone else signs in; the host then
 * deletes them (`clearOtherUsersFillDrafts`), as it must on a shared device.
 */
export default function SwitchUser() {
  const { t } = useTranslation();
  const auth = useContext(window.AuthUserContext);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !auth) return;
    started.current = true;
    (async () => {
      await auth.endSessionKeepingDrafts();
      // Replaces the host's /login?redirect=<this page>, which would switch again after sign-in.
      window.location.replace(`/login?${START_PARAM}=start`);
    })();
  }, [auth]);

  return (
    <p role="status" className="p-6 text-sm text-gray-600">
      {t("sso__switching_user")}
    </p>
  );
}
