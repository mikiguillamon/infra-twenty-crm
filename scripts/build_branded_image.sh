#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
source_dir="$(realpath "${1:?Twenty source checkout required}")"
image="${2:?Local image name required}"
read -r version commit revision < <(python3 - "$root/branding/upstream.json" <<'PY'
import json
import re
import sys
lock = json.load(open(sys.argv[1]))
assert re.fullmatch(r"v\d+\.\d+\.\d+", lock["upstreamVersion"])
assert re.fullmatch(r"[a-f0-9]{40}", lock["upstreamCommit"])
assert type(lock["brandingRevision"]) is int and lock["brandingRevision"] > 0
print(lock["upstreamVersion"], lock["upstreamCommit"], lock["brandingRevision"])
PY
)
test "$(git -C "$source_dir" rev-parse HEAD)" = "$commit"
git -C "$source_dir" diff --quiet HEAD
test ! -d "$source_dir/packages/twenty-front/build"

python3 "$root/scripts/apply_branding.py" "$source_dir"
python3 "$root/scripts/apply_branding.py" "$source_dir"
git -C "$source_dir" diff --check

base="twentycrm/twenty:$version"
docker pull --platform linux/amd64 "$base"
base_digest="$(docker image inspect "$base" --format '{{index .RepoDigests 0}}')"
[[ "$base_digest" == twentycrm/twenty@sha256:* ]]

# Use the official image Node runtime to test the same parser shipped to browsers.
docker run --rm --network none --mount "type=bind,source=$root,target=/jff-src,readonly" \
  --entrypoint node "$base_digest" --experimental-strip-types --test /jff-src/tests/test_branding_config.mjs /jff-src/tests/test_locale_preload.mjs

mkdir -p "$source_dir/jff-branding-tools"
mkdir -p "$source_dir/jff-http"
cp "$root/branding/http/"{package.json,package-lock.json,identity.cjs,responses.cjs,precompress.cjs,locale.cjs} "$source_dir/jff-http/"
cp "$root/branding/frontend/WorkspaceBrandingConfig.ts" "$root/branding/runtime/publish-config.mjs" "$source_dir/jff-branding-tools/"

upstream_dockerfile="$source_dir/packages/twenty-docker/twenty/Dockerfile"
grep -q '^FROM front-deps AS twenty-front-build$' "$upstream_dockerfile"
dockerfile="$source_dir/Dockerfile.jff-branding"
# Keep the upstream frontend and server dependency/build stages intact. BuildKit skips
# stages that are not dependencies of the selected target.
{
  printf 'ARG TWENTY_BASE_IMAGE=%s\n' "$base"
  cat "$upstream_dockerfile"
  printf '\n'
  cat "$root/branding/Dockerfile.runtime"
} > "$dockerfile"

DOCKER_BUILDKIT=1 docker build \
  --platform linux/amd64 \
  --provenance=false \
  --sbom=false \
  --target jff-branded \
  --build-arg "TWENTY_BASE_IMAGE=$base_digest" \
  --build-arg "TWENTY_UPSTREAM_VERSION=$version" \
  --build-arg "TWENTY_UPSTREAM_COMMIT=$commit" \
  --build-arg "BRANDING_REVISION=$revision" \
  --tag "$image" \
  --file "$dockerfile" \
  "$source_dir"

# Check the actual image, not just the patched source.
test "$(docker image inspect "$image" --format '{{.Os}}/{{.Architecture}}')" = "linux/amd64"
test "$(docker image inspect "$image" --format '{{.Config.User}}')" = "1000"
test "$(docker image inspect "$image" --format '{{json .Config.Entrypoint}}')" = '["/app/entrypoint.sh"]'
test "$(docker image inspect "$image" --format '{{.Config.WorkingDir}}')" = "/app/packages/twenty-server"
docker run --rm --entrypoint /bin/sh "$image" -ec '
  front=/app/packages/twenty-server/dist/front
  test -s "$front/index.html"
  test -s "$front/.vite/manifest.json"
  engine="$front/../engine"
  grep -q updateNavigationVisibility "$engine/core-modules/user/user.resolver.js"
  grep -q adminOnlyNavigationItemIds "$engine/core-modules/user-workspace/user-workspace.entity.js"
  grep -q isWorkspaceAdmin "$engine/core-modules/user-workspace/user-workspace.entity.js"
  grep -q isWorkspaceAdmin "$engine/metadata-modules/permissions/permissions.service.js"
  grep -q isWorkspaceAdmin "$engine/metadata-modules/role/utils/fromUserWorkspacePermissionsToUserWorkspacePermissionsDto.js"
  grep -q "renderIdentity" "$engine/core-modules/frontend/frontend.service.js"
  grep -q "getInvitationTitle" "$engine/core-modules/workspace-invitation/services/workspace-invitation.service.js"
  grep -q "<title>CRM</title>" "$front/index.html"
  test ! -f "$front/manifest.json"
  test ! -d "$front/images/icons"
  test -s "$front/../jff-http/responses.cjs"
  grep -q "jff-http/responses.cjs" "$front/../main.js"
  grep -q "/assets/locale-" "$front/index.html"
  node -e "
    const fs = require(\"node:fs\");
    const path = require(\"node:path\");
    const root = process.argv[1];
    const manifest = JSON.parse(fs.readFileSync(path.join(root, \".vite/manifest.json\"), \"utf8\"));
    const seen = new Set();
    function visit(key) {
      if (seen.has(key)) return;
      seen.add(key);
      const chunk = manifest[key];
      if (!chunk || !fs.existsSync(path.join(root, chunk.file))) throw Error(\"Missing manifest asset: \" + key);
      for (const dep of chunk.imports || []) visit(dep);
    }
    const entries = Object.keys(manifest).filter(key => manifest[key].isEntry);
    if (!entries.length) throw Error(\"Missing frontend entry\");
    entries.forEach(visit);
    const entry = manifest[\"index.html\"].file;
    const original = fs.readFileSync(path.join(root, entry));
    const zlib = require(\"node:zlib\");
    for (const [encoding, decode] of [[\"br\", zlib.brotliDecompressSync], [\"gzip\", zlib.gunzipSync]]) {
      const file = path.join(root, \"..\", \"jff-encoded\", encoding, path.basename(entry));
      if (!decode(fs.readFileSync(file)).equals(original)) throw Error(\"Invalid entry encoding: \" + encoding);
    }
    const bytes = [...seen].reduce((sum, key) => sum + fs.statSync(path.join(root, manifest[key].file)).size, 0);
    console.log(JSON.stringify({staticEntryModules:seen.size,staticEntryBytes:bytes,totalManifestEntries:Object.keys(manifest).length}));
    if (seen.size > 5 || bytes > 5200000) throw Error(\"Initial module group too large or fragmented\");
    for (const name of [\"RecordIndexPage.tsx\", \"StandalonePageLayoutPage.tsx\", \"SidePanelRouter.tsx\"]) {
      const key = Object.keys(manifest).find(key => key.endsWith(\"/\" + name));
      if (!key || seen.has(key)) throw Error(\"Expected an on-demand route: \" + name);
    }
    seen.clear();
    const catalog = Object.keys(manifest).find(key => /[/]AllIcons[-.]/.test(manifest[key].file));
    if (!catalog) throw Error(\"Missing icon catalog\");
    visit(catalog);
    console.log(JSON.stringify({iconModules:seen.size}));
    if (seen.size > 12) throw Error(\"Icon catalog still fragmented\");
    seen.clear();
    const route = [\"index.html\", \"DefaultLayout.tsx\", \"MainAppLayoutWithSidePanel.tsx\", \"StandalonePageLayoutPage.tsx\"];
    for (const name of route) {
      const key = Object.keys(manifest).find(key => key === name || key.endsWith(\"/\" + name));
      if (!key) throw Error(\"Missing dashboard entry: \" + name);
      visit(key);
    }
    const dashboardBytes = [...seen].reduce((sum, key) => sum + fs.statSync(path.join(root, manifest[key].file)).size, 0);
    console.log(JSON.stringify({dashboardModules:seen.size,dashboardBytes}));
    for (const name of [\"FieldsWidget.tsx\", \"WorkflowWidget.tsx\", \"GraphWidgetRenderer.tsx\", \"FrontComponentRenderer.tsx\"]) {
      const key = Object.keys(manifest).find(key => key.endsWith(\"/\" + name));
      if (!key || seen.has(key)) throw Error(\"Expected an on-demand widget: \" + name);
    }
    for (const [key, chunk] of Object.entries(manifest)) {
      if (!fs.existsSync(path.join(root, chunk.file))) throw Error(\"Missing asset: \" + key);
      for (const dep of [...(chunk.imports || []), ...(chunk.dynamicImports || [])]) {
        if (!manifest[dep]) throw Error(\"Missing manifest dependency: \" + dep);
      }
    }
  " "$front"
  test -x /app/entrypoint.sh
  test -d "$front/jff-branding"
  test -f /opt/jff-branding/publish-config.mjs
  test -f /opt/jff-branding/WorkspaceBrandingConfig.ts
  node -e "
    const fs = require(\"node:fs\");
    const path = require(\"node:path\");
    const markers = new Set([\"data-jff-workspace-logo\", \"data-jff-branding-frame\", \"/jff-branding\", \"data-jff-mobile-navigation-loading\", \"data-jff-desktop-sidebar\", \"default-workspace\"]);
    function checkMarkers(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) checkMarkers(file);
        if (entry.isFile() && entry.name.endsWith(\".js\")) {
          const content = fs.readFileSync(file, \"utf8\");
          for (const marker of markers) {
            if (content.includes(marker)) {
              console.log(\"Branding marker verified:\", marker, file);
              markers.delete(marker);
            }
          }
        }
        if (markers.size === 0) return;
      }
    }
    checkMarkers(process.argv[1]);
    if (markers.size) {
      console.error(\"Branding markers missing from compiled JavaScript:\", [...markers]);
      process.exit(1);
    }
  " "$front"
'
docker run --rm --network none --mount "type=bind,source=$root,target=/jff-src,readonly" \
  --entrypoint node "$image" --test /jff-src/tests/test_branding_runtime.mjs /jff-src/tests/test_transfer.mjs /jff-src/tests/test_identity.mjs

echo "Validated $image based on $base_digest"
