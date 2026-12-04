# Care SSO (frontend)

Sign in to CARE through an OpenID Connect provider (vg_sso Keycloak), with department and role sync

A [care_fe](https://github.com/ohcnetwork/care_fe) plugin, loaded at runtime through Vite
Module Federation. It is a separate build; it never imports from `care_fe`.
This directory is an independent Git repository, with no initial commit or remote.
Publish it as its own repo; never add it as a scaffold submodule. By default it lives at
`$WORKSPACE/vg_care_sso_fe`, where `$WORKSPACE` is the scaffold checkout. The scaffold ignores
this directory; run Git commands in this repository to track and publish its source.

## Shared PCs: switch user

**Switch user** in the user menu (shown inside a facility) ends the CARE session and sends the browser to
`/login?vg_sso=start`.

The SSO button ends the provider's session before every SSO sign-in in this browser, so the next person must enter
their own credentials. It uses RP-initiated logout, with the last sign-in's id_token as `id_token_hint`, stored in
`localStorage` under `vg_care_sso_id_token`. After a plain **Log out**, the next SSO click does the same.

Without this, the next SSO click signs the previous user back in silently. Keycloak's `prompt=login` doesn't help:
it re-authenticates the same user.

The previous user's unsaved form drafts survive only until someone else signs in on that PC. Then the host deletes
them (`clearOtherUsersFillDrafts`).

## Develop

```bash
npm install
npm run dev        # initial build, then preview :5273 + build watcher
```

After bootstrap Phase 6, enable it through the host process environment:

```bash
source "$WORKSPACE/care-scaffold.env"
cd "$CARE_FE"
REACT_ENABLED_APPS="ohcnetwork/vg_care_sso_fe@localhost:5273/assets/remoteEntry.js" \
  REACT_CARE_API_URL="$CARE_API_URL" \
  npm run dev -- --host 127.0.0.1 --port "$CARE_FE_PORT" --strictPort
```

Preserve existing enabled plugins as a comma-separated list when restarting the host.
All implementation work belongs in this plugin repository. Do not edit either core checkout,
including `care_fe/.env.local`, routes, extension points, or locale files. If an existing
extension point cannot support the feature, document the blocker in a `care_scaffold` issue
and continue the supported plugin work. Template fixes belong in a separate `care_scaffold`
change.

The preview binds only to localhost and requires port **5273**. If another
service takes that port, startup fails instead of silently changing the remote URL.
The standalone harness uses `http://127.0.0.1:9000`; inside CARE the host supplies its API URL.

When generating into a configured workspace, `new-plugin.sh` reads `care-scaffold.env`
for its API URL and first plugin port. Later plugins receive another available port if
that port is already recorded in another frontend plugin in the workspace. `--port` and
`--api-url` override these defaults; generated settings stay in this plugin until you edit them.

> There is no HMR across the federation boundary. After the plugin rebuilds, **hard-reload**
> `care_fe`.

## Structure

| Path | Purpose |
| --- | --- |
| `src/manifest.tsx` | The only module federation exposes. Routes, components, nav items, side-effect registrations. |
| `src/utils/api.ts` | Fetch client. Uses `window.CARE_API_URL` and the staff/OTP token, with the `/otp` prefix applied automatically. |
| `src/components/Page.tsx` | Tailwind scoping wrapper. Wrap every rendered root. |
| `public/locale/en.json` | i18n keys, all prefixed `sso__`. |

## Conventions

- Every entry in `components` and `routes` must be `lazy()` — the manifest chunk loads on
  every page of `care_fe`.
- Every user-facing string is `t("sso__key")`, defined in this repo's `en.json`.
  Never add keys to `care_fe`'s locale files.
- `cssCodeSplit: false` and remote CSS is not auto-injected: do not depend on packages that
  ship their own stylesheets.
- Prop types are structural mirrors of `care_fe/src/pluginTypes.ts`, never imports.
