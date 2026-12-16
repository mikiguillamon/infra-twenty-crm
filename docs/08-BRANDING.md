# Twenty Branding — deployment, runtime configuration and rollback

The overlay targets the official release pinned in `branding/upstream.json`.
It retains the upstream database schema, authentication providers and jobs.

## Workspace identity and invitations in v2.50.0-branding.14

Upload the workspace logo in **Settings → Branding**. The logo saves
independently of the sign-in layout. Hiding it in that layout leaves the
browser icon, link previews, mobile shortcuts and invitation card intact.

The web service resolves the request domain before returning HTML, icons
or a manifest. Open Graph and Twitter use the canonical workspace origin
and a public 512 px PNG. These URLs contain no record paths or invitation
tokens. The file lookup uses only the resolved workspace's current core
picture. A bounded cache keys PNGs by workspace, logo file and size.
The instance domain and workspaces without a usable logo get a neutral
icon. A missing workspace name falls back to CRM. The sign-in screen can
also use initials. Existing installed shortcuts and external preview
caches can retain old images until refreshed.

The invitation uses the sender's locale for the subject, heading, body,
button and alt text. `branding/emails/invitations.json` supplies the two
new messages in every real email locale. Lingui builds its own pseudo
locale. The overlay checks for locale drift. No product masthead or footer
is included in the shared transactional email layout. Existing authenticator
entries retain their labels. New enrollments use the workspace name.
Third-party integrations, legal documents and source notices retain their
own identities.

The Compose web and worker services now use the same selected image so
scheduled and immediate messages use the same templates. Keep the existing
worker command and migration flags. The default sender name is CRM.
An explicit `EMAIL_FROM_NAME` setting takes precedence for system mail.
Invitation mail uses the inviting member's name and the configured sending
address.

After the image has passed CI and been published, select
`TWENTY_WEB_IMAGE_TAG_SUFFIX=-branding.14` with the branded repository
and `TWENTY_IMAGE_TAG=v2.50.0`. Verify both service digests. Check an
unauthenticated deep link on two domains, the manifest, a logo change
and a test invitation. Avoid submitting invitation URLs to third-party
preview debuggers. To roll back, restore the previous suffix for both
services and redeploy. No data migration is needed.

## Menu visibility and loading in v2.50.0-branding.13

In **Edit navigation**, open a workspace row's **⋮** menu, select **Admins
only** (Spanish **Solo administradores**, Catalan **Només administradors**)
and save the layout. **Show to everyone** reverses the selection. Cancelling
discards the draft. Existing rows start unrestricted. The setting follows
the row ID across renames and reordering. A restricted folder hides its
children. The shared navigation selector covers desktop, mobile cards, the
classic list and the initial desktop destination.

This is a menu preference. It does not revoke access through direct links,
other shortcuts, personal favorites, search or APIs. Use Twenty permissions
for data access. Only the standard workspace Admin can publish changes.
Other sessions receive changes on their next current-user refresh or reload.

The web process persists the restricted IDs separately in the existing
managed storage volume as `<workspace-id>.json.visibility`. Include these
files in backups. They are outside the public branding endpoints and survive
a branding reset. The writer serializes edits within the single web process.
Membership and visibility load in parallel in GetCurrentUser. An unreadable
policy hides menu entries until a successful refresh. A missing file means
there are no restricted rows. The new web client and server ship together.
No database migration or worker change is required. Rolling back to .12
disables visibility filtering and leaves the preference files in place.

On signed-in visits the app preloads the shared layouts on / and the mobile
home module on /home and narrow /. Only confirmed cards from the same
workspace can appear before revalidation. A managed storage error returns
503 so the client can retry. A genuine 404 still permits inheritance.
Unchanged metadata collections skip redundant IndexedDB writes and cross-tab
broadcasts. Changed collections retain the original refresh path.

## Navigation in v2.50.0-branding.12

Only the standard workspace Admin role sees the Settings gear, mobile
Settings item, invitation link and header command menu. The server compares
the role's universal identifier while resolving the current membership.
Delegated settings permissions and the role label do not affect this check.
Until the current session loads, the controls stay hidden.

For other members, Ctrl/Cmd+K opens record search and G then S is disabled.
Direct URLs and API authorization retain Twenty's existing permissions.
Deploy the web image as a unit because the frontend requests the new
membership field. The worker and database are unchanged.

To run the navigation checks in a disposable patched checkout with dependencies
installed, set `INFRA` to this repository's absolute path and run from the
Twenty root.

```sh
cp "$INFRA"/tests/*AdminNavigation.test.tsx packages/twenty-front/src/modules/navigation/components/__tests__/
node_modules/.bin/jest --config=packages/twenty-front/jest.config.mjs --runInBand 'AdminNavigation.test|SidePanelToggleButton.test|MainNavigationDrawerModeSwitcher.test|useMobileNavigationBarItems.test|useSwitchNavigationDrawerMode.test|SidePanelForDesktop.test'
```

## Workspace loading in v2.50.0-branding.11

An async hint uses the Vite manifest to preload a single locale. Twenty
still selects and activates it. On a known workspace URL the stored session
flag permits code downloads during IndexedDB hydration. Only the authenticated
route can start its data queries. The metadata gate still controls rendering.
On a standalone page, the route watches the layout in Apollo. A child with
the same layout ID reads that subscription from the cache. Record pages and
other layouts retain their own queries. Only active graph and front-component
widgets trigger early loading of their renderer code. The front component
widget subscribes to module readiness and keeps its fallback while loading.

The six bulk reads for objects, views and record layouts populate the Twenty
metadata store directly, avoiding a second normalized copy in Apollo. They
still read the network on invalidation. Single-item watches remain active.
The permission selector uses the shared deep comparator on the full snapshot.

The renderer requests the SDK modules used by the component's imports.
It uses the same matcher as the sandbox. Repeat visits can revalidate SDK
checksums alongside a known component. Rendering still waits for the current
component, its SDK checks and the application token.

The image build writes Brotli and gzip variants of JS and CSS outside
`dist/front`. The immutable asset handler negotiates them by encoding for
fingerprinted files, with the original file for range requests. The web
server also compresses large successful JS responses for component and SDK
routes and selected metadata reads. The allowlist checks both operation and
root field. It excludes user and token queries, mutations, event streams
and responses marked `no-transform`. There is no shared cache of API data.
The compression dependency has a separate lockfile in `branding/http`.

To run the SDK regression tests, set `INFRA` to this repository's absolute
path and use the patched Twenty checkout with dependencies installed.

```sh
cd packages/twenty-front-component-renderer
node --import tsx --test "$INFRA/tests/test_sdk_modules.mjs"
cd ../twenty-front
node --test "$INFRA/tests/test_permissions.mjs"
```

Check a fresh visit, a reload and internal navigation separately. In a
metadata-only viewer, expect one layout detail request and one metadata SDK
download on a cold visit. Confirm the login page avoids workspace modules.
To roll back the web change, restore the previous image suffix and verify
the deployed digest. This revision requires no schema or worker change.

## Mobile navigation in v2.50.0-branding.9

The mobile home waits for a valid workspace ID. While Twenty refreshes the
session, a restored workspace can supply the ID if its URL matches the
current origin. Desktop navigation and layout editing keep their native
behaviour. Login still renders immediately with a two-second request limit.

Mobile home reads the managed workspace document first. A complete mobile
configuration needs only that request. A missing document (404) allows the
hostname override and instance defaults. An explicit reset inherits instance
defaults only. A timeout, connection error, 408, 429, 5xx or unexpected HTML
response permits one retry per affected file within a shared five-second
budget.

The tab remembers the last confirmed layout, column count, card size and
card style in session storage, scoped to the origin and workspace ID. It
keeps no menu items, permissions, credentials or login text. During a slow
refresh, previous cards can appear after 1.5 seconds while the network check
continues. A cached list is never shown ahead of a pending result. If no
confirmed layout is available after a network failure, the user can retry or
open the native list for this visit. Reconnecting triggers another check.

For a smoke test, open a cards workspace at phone width, reload several
times, then interrupt the first managed request. The list should never flash
before cards. Repeat with a second workspace set to list, a reset, and a
cold offline load. Verify the retry and list actions and the desktop drawer.
Build and publish the new web image before selecting its suffix in Coolify.
The worker, stored configuration and upstream version remain unchanged.

## Release 2 (v2.50.0-branding.2)

The workspace login keeps the automatic large logo and initials fallback
introduced in branding.1, and gains four responsive layouts, scoped light/dark
appearance, configurable logo dimensions, welcome copy and a branded primary
submit button. Global login and the native authentication form are preserved.
Invitation and 2FA titles remain native. Recovery and other dedicated auth pages
are not themed in this release.

The runtime JSON engine deliberately accepts only a small, versioned schema.
There is no custom HTML, JavaScript, CSS, external image URL, authentication
override or unauthenticated write endpoint. The login never waits for branding;
missing, invalid or slow documents fall back to the previous level.

## Production activation

1. Merge only after the PR build succeeds. Keep the existing Coolify
   `TWENTY_WEB_IMAGE_TAG_SUFFIX=-branding.1` until the main workflow has
   successfully published and verified `v2.50.0-branding.2`. A Git webhook may
   deploy the Compose change early, but the currently published image remains
   selected until the operator changes the suffix.
2. Confirm the GHCR package is accessible to Coolify and verify a current
   database backup. Do not combine with an upstream version upgrade.
3. Set only `TWENTY_WEB_IMAGE_TAG_SUFFIX=-branding.2` after publication and
   redeploy. Keep `TWENTY_IMAGE_TAG=v2.50.0` and
   `TWENTY_WEB_IMAGE_REPOSITORY=ghcr.io/mikiguillamon/twenty-branded`.
4. Verify the healthy web container, workspace/global login, password flow,
   invitation, SSO/2FA if enabled, responsive layout, worker and Omnichannel.
   Image CI does not replace these functional checks.

The new volume is mounted read-only in the web service at
`/app/packages/twenty-server/dist/front/jff-branding`. It persists across image
replacements and is not mounted in the worker.

## Runtime configuration (no rebuild or redeploy)

The login reads `/jff-branding/defaults.json` and
`/jff-branding/workspaces/<exact-hostname>.json` from its own origin after
Twenty has resolved the workspace. The configuration is merged in order:
built-in defaults, instance defaults, exact hostname override. Omitted
fields inherit; a supported explicit null clears an inherited value.
All files must have `"schemaVersion": 1`. See `branding/examples/`.

These files and any assets are intentionally public static resources. An
operator able to discover a filename can read it from any workspace host:
**never put secrets, private data, customer records, unpublished drafts, or
authentication settings in this volume**. Exact hostname selection controls
appearance, not access control. The next administrative release must enforce
workspace authorization for writes and keep private drafts outside this volume.

Supported options:

| Field | Values |
| --- | --- |
| enabled | boolean (false restores native workspace logo/layout) |
| layout | minimal, split, cover, corporate |
| theme | system, light, dark |
| logoWidth | integer 96–320 px |
| logoHeight | integer 48–160 px |
| showWorkspaceLogo | boolean |
| accentColor | #RRGGBB or null |
| title, panelTitle | text up to 100 characters or null |
| subtitle, panelSubtitle | text up to 300 characters or null |
| backgroundImage | /jff-branding/assets/<safe raster filename> or null |

Background images can use operator-provisioned PNG, JPEG, WebP or AVIF assets
in the public volume. No SVG, remote URL or path traversal is accepted by the
configuration parser. The asset-upload interface is not part of this release.
The accent affects the decorative panel and the native neutral solid credential
submit button, not unrelated CRM UI. The button foreground is calculated for
contrast. Theme is scoped to the login frame, not applied to the root document.

To publish a validated JSON file as a trusted server administrator, first get
the actual Docker volume name from the deployed web container:

```bash
# Replace CONTAINER with the current production twenty-web container name.
CONTAINER=twenty-web-REPLACE_ME
VOLUME="$(docker inspect "$CONTAINER" --format '{{range .Mounts}}{{if eq .Destination "/app/packages/twenty-server/dist/front/jff-branding"}}{{.Name}}{{end}}{{end}}')"
test -n "$VOLUME"

IMAGE=ghcr.io/mikiguillamon/twenty-branded:v2.50.0-branding.2
docker run --rm -i --network none --read-only --user 0:0 \
  --mount "type=volume,source=$VOLUME,target=/config" \
  --entrypoint node "$IMAGE" --experimental-strip-types \
  /opt/jff-branding/publish-config.mjs egora-lagarriga.captia.io \
  < /path/to/validated-workspace.json
```

Use `defaults` instead of the domain to publish instance defaults.
To remove a document, add `--remove` after its scope and omit the input
redirect. The publisher rejects malformed documents and uses an atomic
rename. Reload the login to see the new configuration. Configure any CDN
to bypass caching for `/jff-branding/*.json` and its subpaths; the client
uses fetch cache=no-store. Do not expose the publisher over HTTP.

## Rollback

To roll back the dynamic release, select `-branding.1` again and redeploy.
To return to the official image, remove both `TWENTY_WEB_IMAGE_REPOSITORY`
and `TWENTY_WEB_IMAGE_TAG_SUFFIX` from the production environment and
redeploy. Keep the upstream version and data volumes unchanged.
The public branding volume may be backed up separately; it must never be
used for private data. No schema migration is introduced here.

## Registry publication and upgrading

The production target is linux/amd64. CI uses a single image manifest,
without BuildKit's automatic provenance/SBOM index, because GHCR rejected
the earlier manifest after accepting its layers. The workflow retries the
push and verifies the remote tag/digest before declaring success. The
upstream commit and branding revision remain recorded in image labels.

If GHCR returns denied, inspect the package Settings / Manage Actions
access and grant this repository write access. Public repository visibility
does not automatically make a GHCR package public. Do not deploy until the
tag has been published and Coolify can pull it.

Update the exact upstream version, commit and branding revision in the
lock file for each new release. The overlay aborts if its source anchors
no longer match. Keep web and worker upstream versions synchronized.
Use a new branding revision for each change and record the published digest.

The modified frontend is covered by Twenty's AGPLv3 terms. Keep the exact
upstream source reference, overlay, build instructions and applicable notices
available to network users as required.
