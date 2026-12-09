#!/usr/bin/env bash
# Archive, sign and upload the iOS app to TestFlight.
#
# Needs: Xcode, an App Store Connect API key known to `asc` (`asc auth status --validate`),
# the key's .p8 in ~/.asc/keys, and the "Job Bot" app record (bundle ID com.kessenma.jobbot).
#
#   ASC_KEY_ID=... ASC_ISSUER_ID=... scripts/testflight.sh            # archive, export, upload
#   ASC_KEY_ID=... ASC_ISSUER_ID=... scripts/testflight.sh --no-upload # stop after the .ipa
set -euo pipefail

cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
export PATH="$HOME/.bun/bin:$PATH"

BUNDLE_ID=com.kessenma.jobbot
: "${ASC_KEY_ID:?Set ASC_KEY_ID}"
: "${ASC_ISSUER_ID:?Set ASC_ISSUER_ID}"
KEY_PATH="${ASC_KEY_PATH:-$(ls "$HOME"/.asc/keys/AuthKey_"$ASC_KEY_ID".p8)}"
OUT="${OUT:-$PWD/.nitro/release}"
UPLOAD=1
[ "${1:-}" = "--no-upload" ] && UPLOAD=0

SIGN=(-allowProvisioningUpdates -authenticationKeyPath "$KEY_PATH"
  -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")

bun run typecheck
bunx nitro-ui prepare

BUILD=1
if [ $UPLOAD = 1 ]; then
  BUILD=$(asc builds next-build-number --app "$BUNDLE_ID" --platform IOS | python3 -c 'import json,sys; print(json.load(sys.stdin)["nextBuildNumber"])')
fi
echo "Build number $BUILD"

rm -rf "$OUT" && mkdir -p "$OUT"
xcodebuild archive -project ios/NitroUI.xcodeproj -scheme NitroUI -configuration Release \
  -destination generic/platform=iOS -archivePath "$OUT/JobBot.xcarchive" \
  CURRENT_PROJECT_VERSION="$BUILD" "${SIGN[@]}" -quiet
xcodebuild -exportArchive -archivePath "$OUT/JobBot.xcarchive" -exportPath "$OUT/export" \
  -exportOptionsPlist ios/ExportOptions.plist "${SIGN[@]}" -quiet
IPA=$(ls "$OUT"/export/*.ipa)
echo "Signed: $IPA"

if [ $UPLOAD = 1 ]; then
  asc builds upload --app "$BUNDLE_ID" --ipa "$IPA"
  echo "Uploaded build $BUILD. It shows in TestFlight after Apple finishes processing (about 10-30 min)."
fi
