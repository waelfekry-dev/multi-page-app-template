#!/usr/bin/env bash
# رجوع بأمر واحد: بنوجّه فرع main على كوميت سليم، وبنتأكد إن اللايف رجّع النسخة الصح.
# الاستخدام: scripts/rollback.sh <commit> [--yes]
# التوكن: بياخده من GITHUB_TOKEN_FILE (مسار ملف فيه التوكن) أو من إعدادات git الموجودة.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-}"
CONFIRM="${2:-}"
BASE="${BASE_URL:-https://waelfekry-dev.github.io/multi-page-app-template/}"
[ -n "$BASE" ] && case "$BASE" in */) ;; *) BASE="$BASE/" ;; esac

if [ -z "$TARGET" ]; then
  echo "الاستخدام: scripts/rollback.sh <commit> [--yes]" >&2
  echo "مثال: scripts/rollback.sh b2b7f00 --yes" >&2
  exit 2
fi

cd "$ROOT"
if ! git cat-file -e "${TARGET}^{commit}" 2>/dev/null; then
  echo "خطأ: الكوميت «$TARGET» مش موجود في الريبو." >&2
  exit 2
fi
FULL="$(git rev-parse "${TARGET}^{commit}")"
SHORT="$(git rev-parse --short "$FULL")"

# رقم النسخة اللي هنرجع لها (من version.json في الكوميت نفسه)
TARGET_VERSION="$(git show "${FULL}:version.json" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).versionName||"?"))}catch(e){process.stdout.write("?")}})')"
CURRENT="$(git rev-parse --short HEAD)"

echo "الرجوع من $CURRENT إلى $SHORT (نسخة $TARGET_VERSION)"
if [ "$CONFIRM" != "--yes" ]; then
  printf 'متأكد؟ اكتب yes: '
  read -r answer
  [ "$answer" = "yes" ] || { echo "اتلغى."; exit 1; }
fi

# التوكن (اختياري): ملف توكن، وإلا إعدادات git الحالية
GIT_ARGS=()
if [ -n "${GITHUB_TOKEN_FILE:-}" ] && [ -f "$GITHUB_TOKEN_FILE" ]; then
  CRED="$(mktemp)"
  chmod 600 "$CRED"
  { printf 'https://x-access-token:'; cat "$GITHUB_TOKEN_FILE"; printf '@github.com\n'; } > "$CRED"
  GIT_ARGS+=(-c "credential.helper=store --file=$CRED")
  trap 'rm -f "$CRED"' EXIT
fi

git "${GIT_ARGS[@]}" push --force origin "${FULL}:main" >/dev/null
echo "اتعمل push — بنستنى GitHub Pages..."

# الانتظار لحد ما اللايف يرجع النسخة المطلوبة
STAMP="$(date +%s)"
for i in $(seq 1 30); do
  LIVE="$(curl -fsS --max-time 15 "${BASE}version.json?cb=${STAMP}-${i}" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).versionName||""))}catch(e){process.stdout.write("")}})' || true)"
  if [ "$LIVE" = "$TARGET_VERSION" ]; then
    echo "✔ اللايف رجع النسخة $TARGET_VERSION (كوميت $SHORT)"
    exit 0
  fi
  sleep 5
done

echo "✘ اللايف لسه مش راجع النسخة $TARGET_VERSION بعد ١٥٠ ثانية — افتحه يدويًا وتأكد." >&2
exit 1
