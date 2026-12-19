#!/usr/bin/env bash
# نشر خدمة المستخدمين بالطريقة الآمنة: من الريبو بـclasp، مش بلصق في المحرر.
#
# الفكرة:
#   الريبو هو المصدر الوحيد للكود. السكربت بيبني مجلد نشر مؤقت فيه appsscript.json
#   وملف الكود باسمه في المشروع، بيحط بصمة الـcommit في BUILD_ID، يرفع بـclasp push،
#   يعمل نسخة (version) ثابتة، وبعدها بس بيوجّه العملية المطلوبة للنسخة دي.
#
# الاستخدام:
#   scripts/deploy-users.sh test          # يرفع ويعمل نسخة ويوجّه عملية الاختبار
#   scripts/deploy-users.sh live <version> # يوجّه العملية الحقيقية لنسخة موجودة (بعد ما تفحصها)
#
# ممنوع: توجيه العملية الحقيقية من غير فحص ناجح على نفس النسخة.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGE="$ROOT/.clasp-stage/users"
SOURCE="$ROOT/apps-script/users.gs"
MANIFEST="$ROOT/apps-script/appsscript.json"

# معرّفات المشروع وعمليتي النشر (مش أسرار).
SCRIPT_ID="1CnUJuM8PZpPwC2ix94XrqO8IBZhpeE-RHLQs_kTUEecIMT9Cnhhv0xEU"
LIVE_DEPLOYMENT_ID="AKfycby93UxpyayDz17ykYzN3a6VRN8nj-2pi3AnBsqgd_ofhW5Gt5AXwdij_bkJIihSyiwx"
TEST_DEPLOYMENT_ID="AKfycbxxJol3qsfXJwCSJ-c7s6VjD11dw4UHa4b_QmZafNoOVTl_Akn7cxZVO9370k52zVds"

# اسم الملف جوه مشروع Apps Script. لازم يطابق الاسم الموجود هناك بالحرف،
# وإلا clasp هيعمل ملف تاني وتبقى فيه دوال مكررة.
REMOTE_FILE_NAME="${REMOTE_FILE_NAME:-الرمز.gs}"

mode="${1:-}"

build_stage() {
  local sha
  sha="$(git -C "$ROOT" rev-parse --short HEAD)"
  rm -rf "$STAGE"
  mkdir -p "$STAGE"
  cp "$MANIFEST" "$STAGE/appsscript.json"
  # بصمة البناء: نفس البصمة اللي الفحص بيتأكد منها بعد النشر.
  sed "s/var BUILD_ID = '[^']*';/var BUILD_ID = '$sha';/" "$SOURCE" > "$STAGE/$REMOTE_FILE_NAME"
  # صفحة معاينة الهيدر بتترفع مع نفس المشروع (بتتقدّم من ?page=header-render)
  cp "$ROOT/apps-script/header-render.html" "$STAGE/header-render.html"
  # مساعدي: أوامر المدير على المتجر — نفس المشروع ونفس البيانات، مفتاح منفصل.
  cp "$ROOT/apps-script/assistant.gs" "$STAGE/assistant.gs"
  printf '{\n  "scriptId": "%s",\n  "rootDir": "%s"\n}\n' "$SCRIPT_ID" "$STAGE" > "$ROOT/.clasp.json"
  echo "$sha"
}

case "$mode" in
  test|live)
    SHA="$(build_stage)"
    echo "بصمة البناء: $SHA"
    ( cd "$ROOT" && npx clasp push --force )
    ;;
  *)
    echo "الاستخدام: scripts/deploy-users.sh test | live <version>" >&2
    exit 2
    ;;
esac

if [ "$mode" = "test" ]; then
  VERSION="$(cd "$ROOT" && npx clasp version "$SHA" | grep -oE '[0-9]+' | head -1)"
  echo "اتعملت النسخة: $VERSION"
  ( cd "$ROOT" && npx clasp deploy -i "$TEST_DEPLOYMENT_ID" -V "$VERSION" -d "test $SHA" )
  echo ""
  echo "الخطوة الجاية: افحص نسخة الاختبار قبل أي حاجة:"
  echo "  node scripts/smoke-users.mjs https://script.google.com/macros/s/$TEST_DEPLOYMENT_ID/exec --build $SHA"
  exit 0
fi

# live: لازم رقم نسخة اتعملت واتفحصت
VERSION="${2:-}"
if [ -z "$VERSION" ]; then
  echo "لازم تحدد رقم النسخة المفحوصة: scripts/deploy-users.sh live <version>" >&2
  exit 2
fi
echo "توجيه العملية الحقيقية للنسخة $VERSION ..."
( cd "$ROOT" && npx clasp deploy -i "$LIVE_DEPLOYMENT_ID" -V "$VERSION" -d "live $VERSION" )
echo ""
echo "لازم فحص فوري بعد التوجيه:"
echo "  node scripts/smoke-users.mjs https://script.google.com/macros/s/$LIVE_DEPLOYMENT_ID/exec --build $(git -C "$ROOT" rev-parse --short HEAD)"
