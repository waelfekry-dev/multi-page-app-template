// تصوير المتجر الحقيقي على عرض 390 + قياس قيم الهيدر المحسوبة.
// الاستخدام: node scripts/shot-live.mjs <url> <outfile.png>
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';

const URL_ = process.argv[2] || 'https://waelfekry-dev.github.io/multi-page-app-template/';
const OUT = process.argv[3] || '/downloads/live-now-390.png';
const DEBUG = 9411;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const ready = new Promise((res) => { ws.onopen = () => res(); });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  };
  return {
    ready,
    send(method, params = {}) {
      const mid = ++id;
      ws.send(JSON.stringify({ id: mid, method, params }));
      return new Promise((resolve, reject) => pending.set(mid, { resolve, reject }));
    },
    close() { ws.close(); },
  };
}

const chrome = spawn('/usr/bin/google-chrome', [
  '--headless=new', `--remote-debugging-port=${DEBUG}`, '--no-sandbox', '--disable-gpu',
  '--hide-scrollbars', '--window-size=390,844', '--user-data-dir=/tmp/shot-live-profile',
  'about:blank',
], { stdio: 'ignore' });

try {
  let target = null;
  for (let i = 0; i < 60 && !target; i += 1) {
    await sleep(300);
    try {
      const list = await (await fetch(`http://127.0.0.1:${DEBUG}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch (e) { /* لسه بيقوم */ }
  }
  if (!target) throw new Error('Chrome ما قامش');
  const page = cdp(target.webSocketDebuggerUrl);
  await page.ready;
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await page.send('Page.navigate', { url: URL_ });
  await sleep(3000);
  // استنى لحد ما الصفحة تخلص تحميل وترسم محتوى حقيقي
  for (let i = 0; i < 20; i += 1) {
    const ready = await page.send('Runtime.evaluate', {
      expression: `(() => document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 15)()`,
      returnByValue: true,
    });
    if (ready.result && ready.result.value) break;
    await sleep(1000);
  }
  await sleep(2500);

  const evaluate = async (expression) => {
    const r = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return r.result ? r.result.value : null;
  };

  const info = await evaluate(`JSON.stringify((() => {
    const line = document.querySelector('.store-line');
    const card = document.querySelector('[class*="store-card"]');
    const cs = line ? getComputedStyle(line) : null;
    const nameEl = document.querySelector('.store-line__name, .store-name, .brand-name');
    const ncs = nameEl ? getComputedStyle(nameEl) : null;
    return {
      url: location.href,
      lineClass: line ? line.className : null,
      lineText: line ? line.textContent.replace(/\\s+/g, ' ').trim() : null,
      cardClass: card ? card.className : null,
      cardRadius: card ? getComputedStyle(card).borderRadius : null,
      lineBg: cs ? cs.backgroundImage : null,
      lineColor: cs ? cs.color : null,
      lineFont: cs ? cs.fontFamily : null,
      nameFont: ncs ? ncs.fontFamily : null,
      nameSize: ncs ? ncs.fontSize : null,
      hdrElements: document.querySelectorAll('[class^="hdr"],[class*=" hdr"]').length,
      fontLinks: Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map(l => l.href).filter(h => /fonts\\.googleapis/.test(h)),
    };
  })())`);
  console.log(info);

  const shot = await page.send('Page.captureScreenshot', { format: 'png' });
  await writeFile(OUT, Buffer.from(shot.data, 'base64'));
  console.log('saved', OUT);
  page.close();
} finally {
  chrome.kill('SIGKILL');
}
