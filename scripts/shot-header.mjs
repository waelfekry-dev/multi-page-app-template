// تصوير محرر الهيدر والمتجر على عرض 390 عبر CDP.
// بيعترض طلبات خدمة المستخدمين الخاصة بالهيدر بس (header.get/save) ويرد عليها محليًا،
// وأي طلب تاني (الكتالوج) بيمشي على النت الحقيقي.
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

const PORT = 8123;
const DEBUG = 9401;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = '/downloads';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const HEADER = {
  header_line1: 'روز سويتس',
  header_line2: 'عام سعيد ٢٠٢٧',
  header_font: 'reemkufi',
  header_size: '28',
  header_weight: 'black',
  header_line1_color: '#ffd36a',
  header_line1_colors: '',
  header_line2_color: '#ff9db1',
  header_typing: 'on',
  header_typing_speed: '70',
  header_wave: 'on',
  header_wave_speed: '2400',
  header_sparkle: 'on',
  header_sparkle_speed: '2000',
  header_rise: 'on',
  header_rise_speed: '800',
  header_ornament: 'on',
  header_stickers: 'confetti,star,sparkle',
  header_bubble: 'ribbon',
  header_bubble_color: '#16224a',
  header_bubble_alpha: '70',
  header_frame_width: '1',
  header_frame_color: '#ff9db1',
  header_shadow_offset: '3',
  header_shadow_color: '#000000',
  header_extra_image: 'https://drive.google.com/thumbnail?id=1cro49JbK-1lXWsSgVVB8y1geK47VQLbG&sz=w900',
  header_extra_where: 'beside',
  header_extra_size: '40',
  header_bg_color: '#1a1230',
  header_particles: 'snow,stars',
  header_particles_density: 'medium',
  header_particles_speed: '3',
  header_particles_size: '12',
  header_particles_color: '#ffffff',
  header_highlight: 'on',
  header_highlight_color: '#ffe066',
  header_neon: 'on',
  header_neon_color: '#ff9db1',
  header_anim_in: 'bounce_up',
  header_anim_in_ms: '800',
  header_anim_loop: 'pulse',
  header_anim_loop_ms: '2400',
  header_blend: '100'
};

function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 1;
  const waiting = new Map();
  const events = [];
  ws.addEventListener('message', (event) => {
    const data = JSON.parse(event.data);
    if (data.id && waiting.has(data.id)) {
      const { resolve, reject } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) reject(new Error(data.error.message));
      else resolve(data.result);
    } else if (data.method) events.push(data);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = id++;
    waiting.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  return { ws, send, events, ready: new Promise((r) => ws.addEventListener('open', r)) };
}

async function main() {
  const server = spawn('node', ['scripts/serve.mjs'], {
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
  });
  const chrome = spawn('/usr/bin/google-chrome', [
    '--headless=new', `--remote-debugging-port=${DEBUG}`, '--no-sandbox', '--disable-gpu',
    '--hide-scrollbars', '--window-size=390,844', '--user-data-dir=/tmp/shot-profile',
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
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    });

    const seed = `(() => {
      const header = ${JSON.stringify(HEADER)};
      try {
        localStorage.setItem('demo-app:session', JSON.stringify({ phone: '01027478579', name: 'وائل', role: 'owner' }));
        localStorage.setItem('demo-app:token', JSON.stringify({ token: 'tok-shot', exp: Date.now() + 3600000 }));
        localStorage.setItem('demo-app:store-header', JSON.stringify({ values: header, savedAt: Date.now() }));
      } catch (e) {}
      const original = window.fetch ? window.fetch.bind(window) : null;
      if (!original) return;
      window.fetch = (url, options) => {
        const target = String(url && url.url ? url.url : url);
        const body = String((options && options.body) || '');
        if (target.includes('script.google.com')) {
          const params = new URLSearchParams(body);
          const action = params.get('action');
          if (action === 'header.get') {
            return Promise.resolve(new Response(JSON.stringify({ ok: true, header }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
          }
          if (action === 'header.save') {
            const saved = { ...header };
            for (const [key, value] of params.entries()) if (key !== 'action' && key !== 'token') saved[key] = value;
            return Promise.resolve(new Response(JSON.stringify({ ok: true, header: saved }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
          }
        }
        return original(url, options);
      };
    })();`;
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: seed });

    const shot = async (name, fullPage = false) => {
      const params = { format: 'png', captureBeyondViewport: fullPage };
      if (fullPage) {
        const metrics = await page.send('Page.getLayoutMetrics');
        const height = Math.ceil(metrics.cssContentSize.height);
        await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height, deviceScaleFactor: 2, mobile: true });
        params.clip = { x: 0, y: 0, width: 390, height, scale: 2 };
        const result = await page.send('Page.captureScreenshot', params);
        await writeFile(`${OUT}/${name}`, Buffer.from(result.data, 'base64'));
        await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
        return `${OUT}/${name}`;
      }
      const result = await page.send('Page.captureScreenshot', params);
      await writeFile(`${OUT}/${name}`, Buffer.from(result.data, 'base64'));
      return `${OUT}/${name}`;
    };

    const go = async (url) => {
      await page.send('Page.navigate', { url });
      await sleep(4500);
    };
    const evaluate = async (expression) => {
      const result = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      return result.result ? result.result.value : null;
    };

    await go(`${BASE}/header-editor.html`);
    const info = await evaluate(`JSON.stringify({
      formHidden: document.querySelector('#he-form').hidden,
      line1: document.querySelector('#he-line1').value,
      font: document.querySelector('#he-font').value,
      words: document.querySelectorAll('#he-words1 input[type="color"]').length,
      previewWords: document.querySelectorAll('#he-preview .w').length,
      status: document.querySelector('#he-status').textContent,
      phoneWidth: document.querySelector('.he-phone').getBoundingClientRect().width
    })`);
    console.log('EDITOR', info);
    console.log('SHOT1', await shot('header-editor-390.png'));
    console.log('SHOT2', await shot('header-editor-full-390.png', true));

    // تغيير الخط والحجم ثم الحفظ من الزرار
    await evaluate(`(() => {
      document.querySelector('#he-line1').value = 'روز سويتس';
      document.querySelector('#he-size').value = '30';
      document.querySelector('#he-line1').dispatchEvent(new Event('input', { bubbles: true }));
      const chip = [...document.querySelectorAll('.he-font')].find((b) => b.dataset.font === 'changa');
      chip.click();
      document.querySelector('[data-action="saveHeader"]').click();
    })()`);
    await sleep(1200);
    console.log('AFTER SAVE', await evaluate(`document.querySelector('#he-status').textContent`));
    console.log('SHOT3', await shot('header-editor-saved-390.png'));

    await go(`${BASE}/index.html`);
    await sleep(2500);
    console.log('STORE', await evaluate(`JSON.stringify({
      hasHeader: !!document.querySelector('#store-line'),
      line1: (document.querySelector('#store-line .hdr-line1')||{}).textContent || '',
      font: (document.querySelector('#store-line')||{getAttribute:()=>''}).getAttribute('style') || '',
      fontLink: !!document.getElementById('store-header-font')
    })`));
    console.log('SHOT4', await shot('store-header-390.png'));
    console.log('SHOT5', await shot('store-header-full-390.png', true));
  } finally {
    chrome.kill('SIGKILL');
    server.kill('SIGKILL');
  }
}

main().catch((error) => { console.error('FAILED', error); process.exit(1); });
