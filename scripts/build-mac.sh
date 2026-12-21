#!/bin/sh
# Builds, signs and notarizes the macOS app: dist/asta-<version>-mac.dmg, which
# opens on any Mac without a security warning, and the zip Check for Updates
# downloads. Nothing is uploaded, unless the first argument is "release": then the
# files go to a draft GitHub release v<version>, with the GitHub token kept in the
# keychain (or GH_TOKEN, if set).
# See docs/BUILDING.md.
set -eu
cd "$(dirname "$0")/.."

# The notarization credentials in the keychain. The same Apple account notarizes
# every app, so the profile made for Stempy serves; set ASTA_NOTARY_PROFILE to use another.
PROFILE=${ASTA_NOTARY_PROFILE:-stempy-notary}

# The GitHub token that uploads releases, in the login keychain. Set ASTA_GITHUB_TOKEN_ITEM
# to use another item.
TOKEN_ITEM=${ASTA_GITHUB_TOKEN_ITEM:-asta-github-token}

PUBLISH=never
[ "${1:-}" = release ] && PUBLISH=always

fail() {
  echo "build-mac: $1" >&2
  exit 1
}

# Everything checked first: the build takes several minutes.
security find-identity -v -p codesigning | grep -q "Developer ID Application" \
  || fail "no Developer ID Application certificate in the keychain."
xcrun notarytool history --keychain-profile "$PROFILE" >/dev/null 2>&1 \
  || fail "no notarization credentials under the keychain profile $PROFILE."
if [ "$PUBLISH" = always ]; then
  if [ -z "${GH_TOKEN:-}" ]; then
    GH_TOKEN=$(security find-generic-password -s "$TOKEN_ITEM" -w 2>/dev/null) \
      || fail "no GitHub token in the keychain under $TOKEN_ITEM (see docs/BUILDING.md)."
    export GH_TOKEN
  fi
  [ -z "$(git status --porcelain)" ] || fail "commit your changes before a release."
else
  [ -z "$(git status --porcelain)" ] \
    || echo "build-mac: note: uncommitted changes are in this build."
fi

# electron-builder uploads the files in parallel: with no release yet, each upload
# can make its own, leaving several drafts. Make the one draft first; they all find it.
draft_release() {
  version=$(node -p "require('./package.json').version")
  api=https://api.github.com/repos/yoankervadec/asta-md/releases
  auth="Authorization: Bearer $GH_TOKEN"
  # The list holds drafts too, which a lookup by tag does not find.
  releases=$(curl -fsS -H "$auth" "$api?per_page=100") \
    || fail "could not list the GitHub releases (is the token still valid?)."
  if printf '%s' "$releases" | node -e "
    const releases = JSON.parse(require('fs').readFileSync(0, 'utf8'))
    process.exit(releases.some((r) => r.tag_name === 'v$version') ? 0 : 1)"; then
    echo "build-mac: adding to the release v$version."
    return
  fi
  curl -fsS -o /dev/null -H "$auth" -X POST "$api" \
    -d "{\"tag_name\":\"v$version\",\"name\":\"$version\",\"draft\":true}" \
    || fail "could not create the draft release v$version."
  echo "build-mac: made the draft release v$version."
}
[ "$PUBLISH" = always ] && draft_release

export APPLE_KEYCHAIN_PROFILE="$PROFILE"
npm run build
npx electron-builder --mac --publish "$PUBLISH" -c.forceCodeSigning=true
