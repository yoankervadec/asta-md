#!/bin/sh
# Builds, signs and notarizes the macOS app: dist/asta-<version>-mac.dmg, which
# opens on any Mac without a security warning. Nothing is uploaded.
# See docs/BUILDING.md.
set -eu
cd "$(dirname "$0")/.."

# The notarization credentials in the keychain. The same Apple account notarizes
# every app, so the profile made for Stempy serves; set ASTA_NOTARY_PROFILE to use another.
PROFILE=${ASTA_NOTARY_PROFILE:-stempy-notary}

fail() {
  echo "build-mac: $1" >&2
  exit 1
}

# Everything checked first: the build takes several minutes.
security find-identity -v -p codesigning | grep -q "Developer ID Application" \
  || fail "no Developer ID Application certificate in the keychain."
xcrun notarytool history --keychain-profile "$PROFILE" >/dev/null 2>&1 \
  || fail "no notarization credentials under the keychain profile $PROFILE."
[ -z "$(git status --porcelain)" ] \
  || echo "build-mac: note: uncommitted changes are in this build."

export APPLE_KEYCHAIN_PROFILE="$PROFILE"
npm run build
npx electron-builder --mac --publish never -c.forceCodeSigning=true
