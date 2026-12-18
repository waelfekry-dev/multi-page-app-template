#!/usr/bin/env bash
# بعد أي نشر: بيتأكد إن اللايف شغال فعلاً، ولو مش شغال بيرجع تلقائيًا للكوميت اللي قبله.
# الاستخدام: scripts/postdeploy.sh [previous-commit]
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PREV="${1:-HEAD~1}"
BASE="${BASE_URL:-https://waelfekry-dev.github.io/multi-page-app-template/}"

echo "بنفحص اللايف بعد النشر..."
# نستنى اللايف ياخد التحديث (Pages بياخد ٣٠–٥٠ ثانية)
STAMP="$(date +%s)"
for i in $(seq 1 12); do
  LIVE="$(curl -fsS --max-time 15 "${BASE}version.json?cb=${STAMP}-${i}" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).versionName||""))}catch(e){process.stdout.write("")}})' || true)"
  WANT="$(node -e 'process.stdout.write(String(require("./version.json").versionName))')"
  [ "$LIVE" = "$WANT" ] && break
  sleep 5
done

if bash scripts/health.sh "$BASE"; then
  echo "النشر سليم ✅"
  exit 0
fi

echo "النشر مش سليم — برجّع للكوميت $PREV تلقائيًا" >&2
bash scripts/rollback.sh "$PREV" --yes || true
exit 1
