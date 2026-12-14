#!/usr/bin/env bash
# يبني APK للتطبيق بدون Gradle: aapt2 + javac + d8 + zipalign + apksigner.
set -euo pipefail
cd "$(dirname "$0")"

: "${ANDROID_HOME:=/home/sandbox/android/sdk}"
BUILD_TOOLS="${ANDROID_HOME}/build-tools/34.0.0"
PLATFORM="${ANDROID_HOME}/platforms/android-34/android.jar"
OUT="out"
VERSION_CODE="${1:-1}"
VERSION_NAME="${2:-1.0.0}"

rm -rf "$OUT"
mkdir -p "$OUT/compiled" "$OUT/gen" "$OUT/classes" "$OUT/dex"

"$BUILD_TOOLS/aapt2" compile --dir app/res -o "$OUT/compiled/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest app/AndroidManifest.xml \
  --java "$OUT/gen" \
  --min-sdk-version 21 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -R "$OUT/compiled/res.zip" \
  --auto-add-overlay

javac -encoding UTF-8 -source 8 -target 8 -nowarn -bootclasspath "$PLATFORM" \
  -d "$OUT/classes" \
  $(find app/java "$OUT/gen" -name '*.java')

"$BUILD_TOOLS/d8" --lib "$PLATFORM" --min-api 21 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')

cd "$OUT"
zip -q -u base.apk -j dex/classes.dex
cd ..
"$BUILD_TOOLS/zipalign" -f -p 4 "$OUT/base.apk" "$OUT/aligned.apk"

KS="keystore/release.jks"
if [ ! -f "$KS" ]; then
  mkdir -p keystore
  keytool -genkeypair -v -keystore "$KS" -alias app -keyalg RSA -keysize 2048 -validity 10950 \
    -storepass shellapp -keypass shellapp \
    -dname "CN=App Shell, OU=App, O=App, L=City, S=State, C=EG" >/dev/null
fi

"$BUILD_TOOLS/apksigner" sign --ks "$KS" --ks-key-alias app \
  --ks-pass pass:shellapp --key-pass pass:shellapp \
  --out "$OUT/app.apk" "$OUT/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --print-certs "$OUT/app.apk" | head -5
echo "built $OUT/app.apk (versionCode=$VERSION_CODE versionName=$VERSION_NAME)"
