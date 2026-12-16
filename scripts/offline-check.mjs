// اختبار أوفلاين حقيقي في Chrome: بينزّل الموقع محلياً، يستنى الـservice worker يخزّن الملفات،
// بعدين يقطع النت فعلياً (CDP offline) ويتأكد إن صفحة ما اتزارتش قبل كده بتفتح،
// وإن الطلب المتخزن بيظهر «مش متبعت» ومفيش إرسال لوحده.
import { spawn } from 'node:child_process';
import { readFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8099);
const DEBUG_PORT = Number(process.env.DEBUG_PORT || 9333);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(fn, { timeout = 20000, interval = 250, label = 'شرط' } = {}) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < timeout) {
    try {
      const value = await fn();
      if (value) return value;
      last = value;
    } catch (error) { last = error; }
    await sleep(interval);
  }
  throw new Error(`انتهى الوقت وأنا مستني ${label} (آخر نتيجة: ${String(last)})`);
}

function cdp(url) {
  const ws = new WebSocket(url);
  let nextId = 1;
  const pending = new Map();
  const listeners = [];
  ws.addEventListener('message', (event) => {
    const data = JSON.parse(String(event.data));
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error.message || 'cdp error'));
      else resolve(data.result);
      return;
    }
    if (data.method) listeners.forEach((fn) => fn(data));
  });
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve());
    ws.addEventListener('error', (error) => reject(error));
  });
  return {
    ready,
    send(method, params = {}, sessionId) {
      const id = nextId++;
      const payload = { id, method, params };
      if (sessionId) payload.sessionId = sessionId;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify(payload));
      });
    },
    on(fn) { listeners.push(fn); },
    close() { try { ws.close(); } catch { /* مقفول */ } },
  };
}

async function main() {
  const manifest = JSON.parse(await readFile(new URL('../assets/sw-manifest.json', import.meta.url), 'utf8'));
  const profile = await mkdtemp(path.join(tmpdir(), 'rose-offline-'));
  const server = spawn('node', ['scripts/serve.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  const chrome = spawn('google-chrome', [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, `--remote-debugging-port=${DEBUG_PORT}`, 'about:blank',
  ], { stdio: 'ignore' });

  const cleanup = () => { try { chrome.kill('SIGKILL'); } catch { /* مات */ } try { server.kill('SIGKILL'); } catch { /* مات */ } };
  const report = { steps: [], ok: false };
  try {
    const version = await waitFor(async () => {
      const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (!response.ok) return null;
      return response.json();
    }, { label: 'تشغيل كروم', timeout: 30000 });
    const browser = cdp(version.webSocketDebuggerUrl);
    await browser.ready;
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => browser.send(method, params, sessionId);
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');

    const evaluate = async (expression) => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'استثناء في الصفحة');
      return result.result.value;
    };
    const goto = async (url) => {
      await send('Page.navigate', { url });
      await waitFor(async () => {
        try { return await evaluate('document.readyState === "complete"'); } catch { return false; }
      }, { label: `تحميل ${url}` });
    };

    // ١) أول فتح مع النت: الـservice worker يتثبت ويخزّن قائمة الملفات.
    await goto(`${BASE}/index.html`);
    const swState = await waitFor(() => evaluate(`navigator.serviceWorker.ready.then((r) => r.active && r.active.state)`), { label: 'تثبيت service worker', timeout: 40000 });
    const cached = await waitFor(async () => {
      const count = await evaluate(`caches.keys().then((keys) => keys.length ? caches.open(keys[0]).then((c) => c.keys()).then((list) => list.length) : 0)`);
      return count >= manifest.files.length ? count : 0;
    }, { label: 'تخزين كل الملفات', timeout: 60000 });
    report.steps.push({ step: 'precache', swState, cached, expected: manifest.files.length });

    // ٢) قطع النت فعلياً من المتصفح.
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    // فحص حقيقي للانقطاع: ملف مش موجود في الكاش + حالة المتصفح نفسه.
    const offlineProbe = await evaluate(`(async () => {
      const miss = await fetch('${BASE}/not-cached-' + Date.now() + '.txt')
        .then((response) => (response && response.ok ? 'net' : 'offline'))
        .catch(() => 'offline');
      return miss;
    })()`);
    report.steps.push({ step: 'offline-confirmed', probe: offlineProbe });

    // ٣) صفحة ما اتزارتش قبل كده لازم تفتح من الكاش.
    await goto(`${BASE}/items.html`);
    const page = await evaluate(`({
      ready: document.documentElement.dataset.ready || '',
      title: document.title,
      heading: (document.querySelector('h1') || {}).textContent || '',
      banner: Boolean(document.querySelector('#net-banner')),
      bannerText: (document.querySelector('#net-banner') || {}).textContent || '',
      cards: document.querySelectorAll('.card, .item-card, .grid > *').length
    })`);
    report.steps.push({ step: 'offline-page-open', page });

    // ٤) طلب حقيقي من صفحة الدفع والنت مقطوع: لازم يتخزن «مش متبعت» من غير أي إرسال.
    // بنجهّز الجلسة والعنوان قبل القطع، وبنحط صنف في السلة من الواجهة نفسها.
    await goto(`${BASE}/items.html`);
    const seeded = await evaluate(`(() => {
      localStorage.setItem('demo-app:session', JSON.stringify({ phone: '01027478579', role: 'customer', name: 'وائل' }));
      localStorage.setItem('demo-app:token', JSON.stringify({ token: 'tok-offline-test-0123456789', exp: Date.now() + 86400000 }));
      localStorage.setItem('demo-app:delivery', JSON.stringify({ name: 'وائل', phone: '01027478579', city: 'ميت الديبة', address: 'بجوار المستشفى' }));
      // بنختار صنف له سعر فعلي (مش «السعر عند الطلب») عشان الطلب يبقى كامل.
      const buttons = [...document.querySelectorAll('[data-action="addToCartFromCard"]')];
      const priced = buttons.find((button) => {
        const card = button.closest('.card, article, li, .item-card') || button.parentElement;
        return card && !/عند الطلب/.test(card.textContent);
      });
      if (!priced) return { ok: false, why: 'مفيش صنف بسعر' };
      priced.click();
      return { ok: true, id: priced.dataset.id };
    })()`);
    const cartSize = await evaluate(`JSON.parse(localStorage.getItem('demo-app:cart') || '[]').length`);
    report.steps.push({ step: 'cart-seeded', seeded, cartSize });

    await goto(`${BASE}/cod.html`);
    // الصفحة بتركّب الزرار بعد ما تجهّز بياناتها، فبنستنى الجاهزية مش مجرد وجود الزرار.
    const payReady = await waitFor(() => evaluate(`Boolean(document.querySelector('[data-action="confirmPay"]')) && document.documentElement.dataset.ready === '1'`), { label: 'تجهيز صفحة الدفع', timeout: 30000 });
    await sleep(800);
    await evaluate(`window.__fxErrors = []; window.addEventListener('error', (e) => window.__fxErrors.push(String(e.message))); document.querySelector('[data-action="confirmPay"]').click()`);
    await sleep(1500);
    report.steps.push({
      step: 'after-confirm-click',
      err: await evaluate(`(document.querySelector('#pay-err') || {}).textContent || ''`),
      toast: await evaluate(`(document.querySelector('#toast') || {}).textContent || ''`),
      href: await evaluate('location.pathname'),
      cart: await evaluate(`JSON.parse(localStorage.getItem('demo-app:cart') || '[]').length`),
      errors: await evaluate('window.__fxErrors || []'),
    });
    const queued = await waitFor(async () => {
      const raw = await evaluate(`localStorage.getItem('demo-app:outbox') || '[]'`);
      const list = JSON.parse(raw);
      return list.length ? list : false;
    }, { label: 'تخزين الطلب من غير نت', timeout: 40000, interval: 500 });
    report.steps.push({
      step: 'offline-order-created',
      payReady,
      queued: queued.map((entry) => ({ id: entry.orderId, status: entry.status, attempts: entry.attempts, hasToken: Boolean(entry.payload && entry.payload.token) })),
      toast: await evaluate(`(document.querySelector('#toast') || {}).textContent || ''`),
      cartAfter: await evaluate(`JSON.parse(localStorage.getItem('demo-app:cart') || '[]').length`),
    });

    // ٥) الطلب المتخزن بيظهر في «طلباتي» وزرار الإرسال بيوقف والنت واقف.
    await goto(`${BASE}/orders.html`);
    const outbox = await evaluate(`({
      rows: document.querySelectorAll('#outbox-list .outbox-row').length,
      text: (document.querySelector('#outbox-list') || {}).textContent || '',
      button: (document.querySelector('[data-outbox-send]') || {}).textContent || '',
      banner: Boolean(document.querySelector('#outbox-banner')),
      titleOneLine: (() => {
        const el = document.querySelector('.outbox-row .title');
        if (!el) return null;
        const style = getComputedStyle(el);
        return Math.round(el.getBoundingClientRect().height) <= Math.round(parseFloat(style.fontSize) * 1.9);
      })(),
      headerTop: Math.round((document.querySelector('header') || { getBoundingClientRect: () => ({ top: -1 }) }).getBoundingClientRect().top)
    })`);
    report.steps.push({ step: 'outbox-visible', outbox });

    // ٦) دوسة الإرسال والنت واقف: مفيش إرسال، والحالة تفضل «مش متبعت».
    await evaluate(`document.querySelector('[data-outbox-send]').click()`);
    // الإرسال بيحاول يجيب الكتالوج الأول وبعدها يقف على سقف المهلة: بنستنى النتيجة الحقيقية.
    await waitFor(async () => {
      const note = await evaluate(`(document.querySelector('#outbox-note') || {}).textContent || ''`);
      return note.length > 0;
    }, { label: 'رسالة نتيجة الإرسال', timeout: 40000, interval: 500 });
    const afterClick = await evaluate(`({
      note: (document.querySelector('#outbox-note') || {}).textContent || '',
      stored: JSON.parse(localStorage.getItem('demo-app:outbox') || '[]').map((e) => ({ status: e.status, attempts: e.attempts })),
      rows: document.querySelectorAll('#outbox-list .outbox-row').length
    })`);
    report.steps.push({ step: 'send-while-offline', afterClick });

    // ٧) النت رجع: مفيش إرسال تلقائي، والطلب لسه مستني دوسة العميل.
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await sleep(3000);
    const afterOnline = await evaluate(`({
      banner: Boolean(document.querySelector('#outbox-banner')),
      note: (document.querySelector('#outbox-note') || {}).textContent || '',
      stored: JSON.parse(localStorage.getItem('demo-app:outbox') || '[]').map((e) => e.status),
      rows: document.querySelectorAll('#outbox-list .outbox-row').length
    })`);
    report.steps.push({ step: 'back-online-no-auto-send', afterOnline });

    // بنقرا الخطوات بالاسم مش بالترتيب عشان أي خطوة جديدة ما تكسرش الفحوص.
    const step = (name) => report.steps.find((item) => item.step === name) || {};
    const checks = {
      precachedAll: step('precache').cached >= manifest.files.length,
      offlineConfirmed: step('offline-confirmed').probe === 'offline',
      offlinePageOpened: Boolean((step('offline-page-open').page || {}).ready) && ((step('offline-page-open').page || {}).heading || '').length > 0,
      offlineBanner: (step('offline-page-open').page || {}).banner === true,
      offlineOrderCreated: (step('offline-order-created').queued || []).length === 1
        && (step('offline-order-created').queued || [])[0].status === 'pending',
      noTokenStored: ((step('offline-order-created').queued || [])[0] || {}).hasToken === false,
      outboxListed: step('outbox-visible').outbox.rows === 1 && /مش متبعت/.test(step('outbox-visible').outbox.text),
      outboxButton: /إرسال الطلب/.test(step('outbox-visible').outbox.button),
      layoutOneLine: step('outbox-visible').outbox.titleOneLine === true
        && step('outbox-visible').outbox.headerTop >= 0 && step('outbox-visible').outbox.headerTop < 60,
      sendBlocked: /مفيش نت|مش قادر أتأكد من السعر/.test(step('send-while-offline').afterClick.note)
        && step('send-while-offline').afterClick.stored[0].status === 'pending'
        && step('send-while-offline').afterClick.stored[0].attempts === 0,
      noAutoSend: step('back-online-no-auto-send').afterOnline.stored[0] === 'pending'
        && step('back-online-no-auto-send').afterOnline.rows === 1,
    };
    report.checks = checks;
    report.ok = Object.values(checks).every(Boolean);
    browser.close();
  } catch (error) {
    report.error = error.message;
    throw error;
  } finally {
    cleanup();
    // بنطبع اللي اتشاف لحد آخر خطوة حتى لو الاختبار فشل.
    console.log(JSON.stringify(report, null, 2));
  }
  if (!report.ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error('فشل اختبار الأوفلاين:', error.message);
  process.exitCode = 1;
});
