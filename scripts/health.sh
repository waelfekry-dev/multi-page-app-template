#!/usr/bin/env bash
# فحص سريع: المتجر شغال دلوقتي ولا لأ؟ (بيستخدم في أي وقت، وبيستخدمه postdeploy)
# الاستخدام: scripts/health.sh [base-url]
set -uo pipefail

BASE="${1:-${BASE_URL:-https://waelfekry-dev.github.io/multi-page-app-template/}}"
case "$BASE" in */) ;; *) BASE="$BASE/" ;; esac
FAIL=0
STAMP="$(date +%s)"

say_ok() { printf '✔ %s\n' "$1"; }
say_bad() { printf '✘ %s\n' "$1"; FAIL=1; }

# ١) ملف الإصدار
VJSON="$(curl -fsS --max-time 20 "${BASE}version.json?cb=${STAMP}" 2>/dev/null)"
if [ -z "$VJSON" ]; then
  say_bad "version.json مش بيرد"
else
  VNAME="$(printf '%s' "$VJSON" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);process.stdout.write(String(j.versionName||""))}catch(e){process.stdout.write("")}})')"
  if [ -n "$VNAME" ]; then say_ok "version.json شغال — النسخة $VNAME"; else say_bad "version.json رد مش مفهوم"; fi
fi

# ٢) الصفحة الرئيسية
PAGE="$(curl -fsS --max-time 20 "${BASE}?cb=${STAMP}" 2>/dev/null)"
if [ -z "$PAGE" ]; then
  say_bad "الصفحة الرئيسية مش بترد"
else
  if printf '%s' "$PAGE" | grep -q 'type="module" src="assets/js/'; then say_ok "الصفحة الرئيسية اتحملت"; else say_bad "الصفحة الرئيسية ناقصة (مفيش سكربت التطبيق)"; fi
  if printf '%s' "$PAGE" | grep -q 'id="home-items"'; then say_ok "هيكل المتجر موجود في الصفحة"; else say_bad "هيكل المتجر مش موجود في الصفحة"; fi
fi

# ٣) خدمة المستخدمين (الهيدر جزء منها) — GET مسموح لـheader.get
SVC="${USERS_URL:-https://script.google.com/macros/s/AKfycby93UxpyayDz17ykYzN3a6VRN8nj-2pi3AnBsqgd_ofhW5Gt5AXwdij_bkJIihSyiwx/exec}"
HDR="$(curl -fsSL --max-time 25 "${SVC}?action=header.get&cb=${STAMP}" 2>/dev/null)"
if printf '%s' "$HDR" | grep -q '"ok":true'; then say_ok "خدمة المستخدمين بترد (header.get)"; else say_bad "خدمة المستخدمين مش بترد"; fi

# ٤) الـAPK
APK_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 -r 0-1024 "${BASE}android/app.apk" 2>/dev/null)"
if [ "$APK_CODE" = "200" ] || [ "$APK_CODE" = "206" ]; then say_ok "ملف الـAPK موجود ($APK_CODE)"; else say_bad "ملف الـAPK مش موجود ($APK_CODE)"; fi

if [ "$FAIL" -eq 0 ]; then
  printf '\nالمتجر شغال تمام ✅\n'
  exit 0
fi
printf '\nفيه حاجة مش شغالة ❌\n'
exit 1
