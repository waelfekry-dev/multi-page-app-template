#!/usr/bin/env bash
# نشر نسخة الويب من تطبيق المالك على GitHub Pages في مجلد فرعي.
#
# الاستخدام:
#   scripts/deploy-owner-app.sh /path/to/web-build
#
# الشرط: المجلد يكون ناتج بناء ويب جاهز (فيه index.html وملفات _expo/ أو assets/).
# السكربت بينسخه في owner-app/ ويضيف 404.html (نسخة من index.html) عشان أي مسار جوه
# التطبيق يفتح على نفس الصفحة (تطبيقات Expo Router ويب بتشتغل كده).
# بعد النسخ بيعمل كوميت ويدفع، والمفروض تفحص اللينك بعد ما Pages يبني.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE="${1:-}"
TARGET="$ROOT/owner-app"

if [ -z "$SOURCE" ] || [ ! -d "$SOURCE" ]; then
  echo "الاستخدام: scripts/deploy-owner-app.sh /path/to/web-build" >&2
  exit 2
fi
if [ ! -f "$SOURCE/index.html" ]; then
  echo "المجلد $SOURCE مفيهوش index.html — ده مش ناتج بناء ويب." >&2
  exit 2
fi

echo "بننسخ $SOURCE إلى owner-app/ ..."
rm -rf "$TARGET"
mkdir -p "$TARGET"
cp -R "$SOURCE"/. "$TARGET"/
# مسار أساسي للموقع الفرعي: لو البناء اتعمل من غير base url، الملفات هتطلب من الجذر.
if grep -q 'src="/_expo' "$TARGET/index.html" 2>/dev/null; then
  echo "تحذير: البناء بيطلب ملفاته من الجذر (/_expo). لازم يتبني بـ base url:" >&2
  echo "  npx expo export --platform web --base-url /multi-page-app-template/owner-app" >&2
fi
cp "$TARGET/index.html" "$TARGET/404.html"

# ترقيع إجباري: زر «ضيف صورة» وحفظ القص مش بيشتغلوا على الويب في البناء الأصلي.
# من غير السكربت ده الصور مش بتترفع خالص من تطبيق المالك على المتصفح. التفاصيل في docs/OWNER-APP.md.
node "$ROOT/scripts/patch-owner-app-web.mjs"

cd "$ROOT"
git add owner-app
if git diff --cached --quiet; then
  echo "مفيش تغيير في owner-app — النسخة المنشورة هي نفسها."
  exit 0
fi
git -c user.name="R7 Studio" -c user.email="wael53381@gmail.com" commit -q -m "owner app web build"
echo "اتعمل كوميت. ادفعه بـ: git push origin HEAD:main"
echo "اللينك بعد ما Pages يبني: https://waelfekry-dev.github.io/multi-page-app-template/owner-app/"
