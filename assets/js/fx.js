// احتفال خفيف (كونفيتي) مرة واحدة في الجلسة على الرئيسية: canvas صغير، من غير صور ولا مكتبات،
// وبينتهي لوحده بعد ~٣٫٦ ثانية وبيمسح نفسه. بيحترم prefers-reduced-motion.
const SEEN_KEY = 'demo-app:celebrated';

export function reduceMotion(view) {
  try {
    const match = view && view.matchMedia ? view.matchMedia('(prefers-reduced-motion: reduce)') : null;
    return Boolean(match && match.matches);
  } catch (error) {
    return false;
  }
}

export function celebrate(doc, options = {}) {
  const view = doc && doc.defaultView ? doc.defaultView : globalThis;
  if (!doc || typeof doc.createElement !== 'function') return { skipped: 'no-doc' };
  if (options.force !== true) {
    if (reduceMotion(view)) return { skipped: 'reduced-motion' };
    const store = options.sessionStorage || view.sessionStorage;
    try {
      if (store && store.getItem(SEEN_KEY)) return { skipped: 'seen' };
      if (store) store.setItem(SEEN_KEY, '1');
    } catch (error) { /* التخزين مقفول: بنكمّل من غير علامة */ }
  }
  const raf = view.requestAnimationFrame;
  if (typeof raf !== 'function' || typeof doc.createElement('canvas').getContext !== 'function') {
    return { skipped: 'unsupported' };
  }
  const canvas = doc.createElement('canvas');
  canvas.className = 'fx-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  const width = Math.max(1, view.innerWidth || 360);
  const height = Math.max(1, view.innerHeight || 640);
  canvas.width = width;
  canvas.height = height;
  const host = doc.body;
  if (!host) return { skipped: 'no-body' };
  host.appendChild(canvas);
  const context = canvas.getContext('2d');
  if (!context) { canvas.remove(); return { skipped: 'no-ctx' }; }
  const colors = ['#ffd36a', '#f0a92c', '#fff3c4', '#7fb3ff', '#ff9db1'];
  const count = Math.min(48, Math.max(18, Math.round(width / 9)));
  const pieces = Array.from({ length: count }, (_, index) => ({
    x: Math.random() * width,
    // جزء من القصاصات بيبدأ جوه الشاشة عشان الحركة تبان من أول لحظة.
    y: Math.random() < 0.5 ? Math.random() * height * 0.35 : -20 - Math.random() * height * 0.2,
    size: 4 + Math.random() * 5,
    speed: 110 + Math.random() * 120,
    drift: (Math.random() - 0.5) * 40,
    spin: (Math.random() - 0.5) * 6,
    angle: Math.random() * Math.PI,
    color: colors[index % colors.length],
  }));
  const duration = Number(options.duration || 3600);
  const started = Date.now();
  let frame = 0;
  let last = started;
  const stop = () => {
    if (frame) view.cancelAnimationFrame(frame);
    canvas.remove();
  };
  const tick = () => {
    const now = Date.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    context.clearRect(0, 0, width, height);
    const fade = Math.max(0, 1 - Math.max(0, now - started - duration * 0.75) / (duration * 0.25));
    pieces.forEach((piece) => {
      piece.y += piece.speed * dt;
      piece.x += piece.drift * dt;
      piece.angle += piece.spin * dt;
      if (piece.y > height + 20) piece.y = -20;
      context.save();
      context.globalAlpha = fade;
      context.translate(piece.x, piece.y);
      context.rotate(piece.angle);
      context.fillStyle = piece.color;
      context.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size * 0.6);
      context.restore();
    });
    if (now - started >= duration) { stop(); return; }
    frame = raf(tick);
  };
  frame = raf(tick);
  return { ok: true, pieces: count, duration };
}
