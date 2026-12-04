import { Users } from "lucide-react";
import { lazy } from "react";

import Page from "./components/Page";

// Keep heavy imports out of this module — it loads on every care_fe page load, for every user.
const SsoCallback = lazy(() => import("./pages/SsoCallback"));
const SwitchUser = lazy(() => import("./pages/SwitchUser"));

/**
 * Structural mirror of the host's manifest fields this plugin uses.
 * Plugins are separate builds, so `care_fe` types cannot be imported.
 * Verify against `care_fe/src/pluginTypes.ts` (`publicRoutes`, `loginProviders`, `userNavItems`).
 */
interface Manifest {
  plugin: string;
  routes: Record<string, () => React.ReactNode>;
  publicRoutes: Record<string, () => React.ReactNode>;
  loginProviders: {
    id: string;
    component: React.LazyExoticComponent<React.FC>;
  }[];
  userNavItems: {
    id: string;
    name: string;
    url: string;
    icon?: React.ReactNode;
  }[];
  extends: string[];
  components: Record<string, never>;
}

const manifest: Manifest = {
  plugin: "vg_care_sso_fe",
  // The user menu links to `/facility/:facilityId/users/:username/<url>`.
  routes: {
    "/facility/:facilityId/users/:username/switch-user": () => (
      <Page>
        <SwitchUser />
      </Page>
    ),
  },
  userNavItems: [
    {
      id: "vg_care_sso.switch_user",
      name: "sso__switch_user",
      url: "switch-user",
      icon: <Users />,
    },
  ],
  publicRoutes: {
    "/public/sso/callback": () => (
      <Page>
        <SsoCallback />
      </Page>
    ),
  },
  loginProviders: [
    { id: "sso", component: lazy(() => import("./components/SsoLoginButton")) },
  ],
  extends: [],
  components: {},
};

export default manifest;
