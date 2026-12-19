#!/usr/bin/env node
// ترقيع مؤقت لبناء الويب من تطبيق المالك (owner-app/) لحد ما الإصلاح يدخل في مصدر Expo.
//
// المشكلة اللي بيحلها (18 ديسمبر 2026): زر «+ ضيف صورة» في شاشة الصنف بينادي
// Alert.alert من React Native، وده على الويب دالة فاضية (react-native-web) —
// فمفيش أي حاجة بتحصل لما وائل يدوس. وكمان خطوة «حفظ الصورة» في شاشة الزووم
// بتعتمد على react-native-view-shot اللي مش موجود على الويب.
//
// الترقيع بيحول الزر على الويب لفتح معرض الصور مباشرة، وبيخلي حفظ الصورة يرسم
// القص على canvas بنفس التكبير والإزاحة اللي على الشاشة.
//
// الاستخدام: node scripts/patch-owner-app-web.mjs [--check]
// بيتشغل بعد أي بناء ويب جديد قبل النشر. لو الترقيع موجود بالفعل بيخرج من غير تغيير.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const OWNER = path.join(ROOT, 'owner-app');
const CHECK_ONLY = process.argv.includes('--check');

function findBundle() {
  const dir = path.join(OWNER, '_expo', 'static', 'js', 'web');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
  const html = fs.readFileSync(path.join(OWNER, 'index.html'), 'utf8');
  const named = files.filter((f) => html.includes(f));
  if (named.length !== 1) {
    throw new Error(`مش لاقي ملف البناء اللي index.html بيشاور عليه (لقيت ${named.length}).`);
  }
  return path.join(dir, named[0]);
}

// بيرجّع مكان القوس اللي بيقفل القوس اللي في index
function matchParen(src, openIndex) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = openIndex; i < src.length; i += 1) {
    const ch = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === "'") inStr = false;
      continue;
    }
    if (ch === "'") inStr = true;
    else if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  throw new Error('قوس مش مقفول');
}

const ALERT_ANCHOR = 'a.default.alert(';
const CAPTURE_ANCHOR = "'function'!=typeof R.current.capture";
const PATCHED_MARK = "('undefined'!=typeof document&&document.createElement?me(!1):";

// سقف حجم الصورة بعد التصغير: التطبيق بيرفض أي صورة أكبر من ٤٠٠ كيلو، وده صغير
// على صور الموبايل الحقيقية. السيرفر بيقبل لحد ١.٥ ميجا، فبنرفع السقف لـ١.٢ ميجا.
// صف «ربط مساعدي» في شاشة الإعدادات — بيفتح شاشة الربط المستقلة (pair.html).
const LINK_ANCHOR = "onPress:()=>we('link')})";
const LINK_PATCH = "onPress:()=>we('link')}),(0,P.jsx)(Le,{title:\"\u0631\u0628\u0637 \u0645\u0633\u0627\u0639\u062f\u064a\",sub:\"\u0643\u0648\u062f \u0627\u0644\u0631\u0628\u0637 \u0644\u062a\u0637\u0628\u064a\u0642 \u0645\u0633\u0627\u0639\u062f\u064a\",onPress:()=>{window.location.href='./pair.html'}})";
const OLD_CAP = '409600';
const NEW_CAP = '1200000';
const OLD_CAP_TEXT = "\\u0627\\u0644\\u062d\\u062f \\u0664\\u0660\\u0660 \\u0643\\u064a\\u0644\\u0648";
const NEW_CAP_TEXT = "\\u0627\\u0644\\u062d\\u062f \\u0661\\u0662\\u0660\\u0660 \\u0643\\u064a\\u0644\\u0648";

const CROP_FALLBACK = `if('function'!=typeof R.current.capture){`
  + `var _sz=e.size||1024,_k=_sz/c,_im=null;`
  + `try{_im=await new Promise(function(res,rej){var im=new Image();im.onload=function(){res(im)};`
  + `im.onerror=function(){rej(new Error('read'))};im.src=e.uri})}`
  + `catch(_e1){P(!1);return void M('\u0645\u0642\u062f\u0631\u062a\u0634 \u0623\u0642\u0631\u0627 \u0627\u0644\u0635\u0648\u0631\u0629 \u0639\u0644\u0649 \u0627\u0644\u0645\u062a\u0635\u0641\u062d. \u062c\u0631\u0651\u0628 \u062a\u062e\u062a\u0627\u0631\u0647\u0627 \u062a\u0627\u0646\u064a.')}`
  + `var _cv=document.createElement('canvas');_cv.width=_sz;_cv.height=_sz;`
  + `var _cx=_cv.getContext('2d');_cx.fillStyle='#fff';_cx.fillRect(0,0,_sz,_sz);`
  + `var _rr=Math.min(c/_im.naturalWidth,c/_im.naturalHeight),_iw=_im.naturalWidth*_rr,_ih=_im.naturalHeight*_rr;`
  + `_cx.setTransform(_k*f,0,0,_k*f,_k*(c/2+m)-_k*f*c/2,_k*(c/2+S)-_k*f*c/2);`
  + `_cx.drawImage(_im,(c-_iw)/2,(c-_ih)/2,_iw,_ih);`
  + `var _out=String(_cv.toDataURL('image/jpeg',.9)||'').split(',')[1]||'';`
  + `if(!_out){P(!1);return void M('\u0645\u0642\u062f\u0631\u062a\u0634 \u0623\u062c\u0647\u0651\u0632 \u0627\u0644\u0635\u0648\u0631\u0629 \u0639\u0644\u0649 \u0627\u0644\u0645\u062a\u0635\u0641\u062d. \u062c\u0631\u0651\u0628 \u0635\u0648\u0631\u0629 \u062a\u0627\u0646\u064a\u0629.')}`
  + `P(!1);return void e.onDone({base64:_out,uri:'data:image/jpeg;base64,'+_out,mime:'image/jpeg'})}`;

function patchSource(input) {
  let s = input;
  const alreadyAlert = s.includes(PATCHED_MARK);
  const alreadyCrop = s.includes(CROP_FALLBACK.slice(0, 60));
  const alreadyCap = !s.includes(OLD_CAP) && s.includes(NEW_CAP);
  const alreadyLink = s.includes("pair.html");
  if (alreadyAlert && alreadyCrop && alreadyCap && alreadyLink) return { src: s, changed: false };

  if (!alreadyLink) {
    const hits = s.split(LINK_ANCHOR).length - 1;
    if (hits !== 1) throw new Error(`مرساة صف «ربط مساعدي» متوقعة مرة واحدة، لقيناها ${hits}`);
    s = s.replace(LINK_ANCHOR, LINK_PATCH);
  }

  if (!alreadyCap) {
    const hits = s.split(OLD_CAP).length - 1;
    if (hits !== 2) throw new Error(`مرساة سقف الصورة متوقعة مرتين، لقيناها ${hits}`);
    s = s.split(OLD_CAP).join(NEW_CAP);
    if (s.indexOf(OLD_CAP_TEXT) >= 0) s = s.split(OLD_CAP_TEXT).join(NEW_CAP_TEXT);
  }

  if (!alreadyAlert) {
    const i = s.indexOf(ALERT_ANCHOR);
    if (i < 0 || s.indexOf(ALERT_ANCHOR, i + 1) >= 0) throw new Error('مرساة زر الصور مش موجودة مرة واحدة');
    const open = i + ALERT_ANCHOR.length - 1;
    const close = matchParen(s, open);
    s = s.slice(0, i) + PATCHED_MARK + s.slice(i, close + 1) + ')' + s.slice(close + 1);
  }

  if (!alreadyCrop) {
    let i = s.indexOf(CAPTURE_ANCHOR);
    if (i < 0 || s.indexOf(CAPTURE_ANCHOR, i + 1) >= 0) throw new Error('مرساة حفظ الصورة مش موجودة مرة واحدة');
    if (s.slice(i - 3, i) !== 'if(') throw new Error('شكل مرساة حفظ الصورة اتغير');
    i -= 3;
    const mStart = s.indexOf('M(', i);
    const close = matchParen(s, mStart + 1);
    if (s[close + 1] !== ';') throw new Error('نهاية جملة الرسالة اتغيرت');
    s = s.slice(0, i) + CROP_FALLBACK + s.slice(close + 2);
  }
  return { src: s, changed: true };
}

const bundle = findBundle();
const before = fs.readFileSync(bundle, 'utf8');
const { src, changed } = patchSource(before);
if (!changed) {
  console.log(`الترقيع موجود بالفعل في ${path.basename(bundle)} — مفيش تغيير.`);
  process.exit(0);
}
if (CHECK_ONLY) {
  console.log('البناء محتاج ترقيع (شغل السكربت من غير --check).');
  process.exit(1);
}

// اسم ملف جديد ببصمة المحتوى عشان المتصفح ما يخدمش النسخة القديمة من الكاش.
const hash = crypto.createHash('md5').update(src).digest('hex');
const outName = `index-${hash}.js`;
const dir = path.dirname(bundle);
const outPath = path.join(dir, outName);
fs.writeFileSync(outPath, src);

const htmlPath = path.join(OWNER, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
html = html.split(path.basename(bundle)).join(outName);
fs.writeFileSync(htmlPath, html);

const copyPath = path.join(OWNER, '404.html');
if (fs.existsSync(copyPath)) fs.writeFileSync(copyPath, html);

console.log(`اترقّع ${path.basename(bundle)} → ${outName} (${src.length} بايت)`);
