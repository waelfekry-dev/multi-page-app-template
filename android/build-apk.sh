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

# التوقيع: المفتاح وكلمة السر من برّه الريبو (ملف محلي مستثنى أو متغيرات بيئة).
# ممنوع أي كلمة سر أو ملف مفتاح جوه الريبو.
KS="${ROSE_KEYSTORE:-$HOME/.rose-keys/release.jks}"
KS_ALIAS="${ROSE_KEY_ALIAS:-rose}"
KS_PASS_FILE="${ROSE_KEY_PASS_FILE:-$HOME/.rose-keys/pass.txt}"
if [ ! -f "$KS" ]; then
  echo "خطأ: مفتاح التوقيع مش موجود في $KS. حدّد ROSE_KEYSTORE بمسار المفتاح (برّه الريبو)." >&2
  exit 2
fi
if [ ! -f "$KS_PASS_FILE" ]; then
  echo "خطأ: ملف كلمة سر المفتاح مش موجود في $KS_PASS_FILE. حدّد ROSE_KEY_PASS_FILE." >&2
  exit 2
fi

"$BUILD_TOOLS/apksigner" sign --ks "$KS" --ks-key-alias "$KS_ALIAS" \
  --ks-pass "file:$KS_PASS_FILE" --key-pass "file:$KS_PASS_FILE" \
  --out "$OUT/app.apk" "$OUT/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --print-certs "$OUT/app.apk" | head -5
echo "built $OUT/app.apk (versionCode=$VERSION_CODE versionName=$VERSION_NAME)"
