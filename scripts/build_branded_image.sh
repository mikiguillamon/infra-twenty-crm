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

upstream_dockerfile="$source_dir/packages/twenty-docker/twenty/Dockerfile"
grep -q '^FROM front-deps AS twenty-front-build$' "$upstream_dockerfile"
dockerfile="$source_dir/Dockerfile.jff-branding"
# Keep the upstream frontend dependency/build stages intact. BuildKit skips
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
  test -x /app/entrypoint.sh
  node -e "
    const fs = require(\"node:fs\");
    const path = require(\"node:path\");
    function containsMarker(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory() && containsMarker(file)) return true;
        if (entry.isFile() && entry.name.endsWith(\".js\") &&
            fs.readFileSync(file, \"utf8\").includes(\"data-jff-workspace-logo\")) {
          console.log(\"Branding marker verified:\", file);
          return true;
        }
      }
      return false;
    }
    if (!containsMarker(process.argv[1])) {
      console.error(\"Branding marker missing from compiled JavaScript\");
      process.exit(1);
    }
  " "$front"
'
echo "Validated $image based on $base_digest"
