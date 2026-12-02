# Twenty Branding — deployment and rollback

This overlay changes only the presentation of the standard sign-in page. It uses
the workspace's existing public name and logo resolved by Twenty, including custom
domains. It reserves a 180 × 96 px area, preserves aspect ratio, uses initials if
the logo is missing/broken, and does not display the Twenty logo while a workspace
is loading. Global login retains the upstream logo and flow. The workspace logo
button resets the current sign-in step; it does not redirect to the global domain.

## Release 1

- Upstream source: Twenty v2.50.0, commit in `branding/upstream.json`.
- Official image: twentycrm/twenty:v2.50.0 (digest resolved at build).
- Derived image: ghcr.io/mikiguillamon/twenty-branded:v2.50.0-branding.1.
- The worker remains on the official image. No database or backend changes are
  introduced by this overlay. Existing entrypoint and storage settings remain
  unchanged.

## Registry publication

The production target is linux/amd64. The build uses a single image manifest,
without BuildKit's automatic provenance/SBOM index, because GHCR rejected the
previous manifest upload after accepting its layers. The workflow retries the
push and verifies the remote tag and digest before declaring success. The exact
upstream commit and branding revision remain recorded in the image labels.

If GHCR still returns `denied`, inspect the package's Settings / Manage Actions
access and grant this repository write access. The workflow already declares
`packages: write` and uses the repository's `GITHUB_TOKEN`. Public repository
visibility does not automatically make its GHCR package public. Do not retry a
production deployment until the tag has been published and Coolify can pull it.

## Production activation

1. Merge only after the PR build succeeds. The main-branch workflow publishes the
   image; check the successful run and record the pushed digest. If GHCR is private,
   configure Coolify registry access with a read-only token, or make the package
   public if appropriate. Never place tokens in Git.
2. Confirm production currently uses v2.50.0 and take a verified backup before
   redeployment. Do not combine this activation with a Twenty version upgrade.
3. In the production Coolify application's environment, set:

       TWENTY_IMAGE_TAG=v2.50.0
       TWENTY_WEB_IMAGE_REPOSITORY=ghcr.io/mikiguillamon/twenty-branded
       TWENTY_WEB_IMAGE_TAG_SUFFIX=-branding.1

   The first variable should already be set. Only the web image changes.
   Deploy after confirming the resolved Compose image matches the published tag.
4. Verify the web health check, global login, workspace login for at least two
   distinct custom domains (with and without a logo), email/password,
   password reset, invitation links, SSO and 2FA where enabled, mobile layout,
   logged-in CRM, worker, marketplace and Omnichannel. A successful image build
   does not certify these production flows. Revert on any regression.

## Rollback

Remove both TWENTY_WEB_IMAGE_REPOSITORY and TWENTY_WEB_IMAGE_TAG_SUFFIX
from the production application's environment and redeploy. The web service
returns to the official v2.50.0 image without reverting data or changing the
worker. If the Compose change itself needs rollback, redeploy the previous
infrastructure commit. Avoid downgrading the database across upstream releases.

## Upgrading Twenty

Update upstreamVersion, upstreamCommit and brandingRevision in the lock file
after reviewing the new official release. Use the exact release commit, not main
or latest. The overlay aborts if its source anchors no longer match. The CI
builds the official frontend stage and replaces only the static frontend of the
matching official image. Keep the web and worker version synchronized. Wait
for a validated published image before changing the version and suffix in
Coolify. Use a new branding revision for each change; do not overwrite deployed
release tags. Record the image digest for operational audit.

## Scope and next steps

The first release is intentionally limited to workspace logos on standard
sign-in. It is not a full authentication or CRM theme engine. Password reset
and invitation-specific layouts, per-workspace colors, assets, templates,
favicons and a visual editor are separate work. The upstream authentication
state, form logic and providers are not replaced.

The modified frontend is covered by Twenty's AGPLv3 terms. Keep the exact
upstream source reference, overlay, build instructions and applicable notices
available to network users as required; verify any additional distribution or
trademark obligations before offering the branded instance to clients.
