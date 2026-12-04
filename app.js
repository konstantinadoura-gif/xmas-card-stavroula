/* Christmas wishes card — 1080×1920, deterministic timeline render(t).
   Every scene is a pure function of time, so the web card and the exported MP4 match. */
'use strict';

/* ======================= EDITABLE TEXT ======================= */
const CONFIG = {
  greeting: ['Καλά', 'Χριστούγεννα!'],
  salutation: 'Αγαπητές και αγαπητοί συνάδελφοι,',
  paragraphs: [
    'Με την ευκαιρία των Χριστουγέννων, θα ήθελα να σας ευχηθώ ολόψυχα Καλά Χριστούγεννα, με υγεία, αγάπη και χαρά.',
    'Εύχομαι οι ημέρες αυτές να σας δώσουν την ευκαιρία να ξεκουραστείτε, να περάσετε όμορφες στιγμές με τους ανθρώπους που αγαπάτε και να γεμίσετε τις μπαταρίες σας με δύναμη και αισιοδοξία.',
    'Σας ευχαριστώ για την καθημερινή σας προσπάθεια, τη συνεργασία και τη συμβολή του καθενός και της καθεμιάς στο κοινό μας έργο.',
    'Εύχομαι σε εσάς και στις οικογένειές σας υγεία, προσωπική και οικογενειακή ευτυχία και κάθε καλό για τη νέα χρονιά.',
  ],
  closing: 'Καλά Χριστούγεννα και ευτυχισμένο το 2027!',
  signature: 'Σταυρούλα Βαχαβιώλου',
};

/* ======================= COLOURS & FONTS ======================= */
const C = { string: '#c9a45c' };

/* ======================= SETUP ======================= */
const W = 1080, H = 1920;
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

const IMG_SCALE = { // webp px per original px (from tools/prep_art.py)
  coupe: 0.6860, 'santa-recline': 0.6764, goblet: 0.6856, 'santa-peek': 0.6855,
};
const NAMES = ['paper-burgundy', 'paper-ivory', 'bauble-burgundy', 'bauble-gold', 'bauble-ivory',
  'snowflake', 'bells', 'leaf', 'coupe', 'santa-recline', 'goblet', 'santa-peek'];
const I = {};

function loadImg(n) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(im)); im.onerror = rej; im.src = `img/${n}.webp`; I[n] = im; });
}
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }

/* ======================= MATH ======================= */
const clamp01 = x => Math.max(0, Math.min(1, x));
const prog = (t, a, b) => clamp01((t - a) / (b - a));
const lerp = (a, b, x) => a + (b - a) * x;
const eio = x => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(x));
const eout = x => 1 - Math.pow(1 - clamp01(x), 3);
const eback = x => { x = clamp01(x); const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const D2R = Math.PI / 180;
function kf(t, keys, ease = eio) { // keys: [[time, value], ...]
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i]; return lerp(v0, v1, ease((t - t0) / (t1 - t0))); }
  }
  return keys[keys.length - 1][1];
}
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function mixHex(a, b, x) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], x))).join(',')})`;
}

/* ======================= PRE-BUILT LAYERS ======================= */
let grain, santaBase, santaGlove, coupeG, gobG, gobSantaL, gobMask;

// Coupe group (native coords of the original 1312×1199 coupe artwork)
const CP = { S: 0.31, ax: 654, ay: 1100, rest: [330, 1330], b: [-150, -380, 1420, 1199],
  rim: { cx: 654, cy: 205, rx: 491, ry: 57 }, santa: { x: -119, y: -338, k: 0.894 },
  glove: [[800, 78], [1002, 78], [1002, 236], [975, 241], [800, 214]], wrist: [900, 236] };
// Goblet group (native coords of the 1199×1312 goblet artwork)
const GB = { S: 0.40, ax: 580, ay: 1270, rest: [772, 1330], b: [-80, -600, 1260, 1312],
  rim: { cx: 595, cy: 300, rx: 300, ry: 22 }, santa: { x: 41, y: -240, k: 0.72 }, pivot: [595, 336] };

function buildLayers() {
  // paper grain
  grain = mk(256, 256); { const g = grain.getContext('2d'), d = g.createImageData(256, 256), r = rng(11);
    for (let i = 0; i < d.data.length; i += 4) { const v = 110 + r() * 40; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0); }

  // Reclining Santa: base without the waving mitten + the mitten on its own layer
  const sr = I['santa-recline'], k = IMG_SCALE['santa-recline'];
  const poly = (g) => { g.beginPath(); CP.glove.forEach(([x, y], i) => i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k)); g.closePath(); };
  santaBase = mk(sr.width, sr.height); { const g = santaBase.getContext('2d'); g.drawImage(sr, 0, 0); g.globalCompositeOperation = 'destination-out'; poly(g); g.fill(); }
  santaGlove = mk(sr.width, sr.height); { const g = santaGlove.getContext('2d'); poly(g); g.clip(); g.drawImage(sr, 0, 0); }

  const gsize = (G) => [(G.b[2] - G.b[0]) * G.S, (G.b[3] - G.b[1]) * G.S];
  coupeG = mk(...gsize(CP)); gobG = mk(...gsize(GB)); gobSantaL = mk(...gsize(GB));

  // soft-edged mask: Santa is visible only above the punch-glass front lip
  gobMask = mk(gobG.width, gobG.height); {
    const g = gobMask.getContext('2d'), d = g.createImageData(gobMask.width, gobMask.height), { cx, cy, rx, ry } = GB.rim;
    const feather = 9;
    for (let px = 0; px < gobMask.width; px++) {
      const x = GB.b[0] + px / GB.S, dx = Math.abs(x - cx);
      const yb = dx <= rx ? cy + ry * Math.sqrt(1 - (dx / rx) ** 2) + 12 : Math.max(cy - 14, cy + 12 - (dx - rx) * 1.6); // never cut the hat
      for (let py = 0; py < gobMask.height; py++) {
        const y = GB.b[1] + py / GB.S;
        d.data[(py * gobMask.width + px) * 4 + 3] = 255 * clamp01((yb - y) / feather + 0.5);
      }
    }
    g.putImageData(d, 0, 0);
  }
}

function nativeDraw(g, name, x, y) { const im = I[name], k = IMG_SCALE[name] || 1; g.drawImage(im, x, y, im.width / k, im.height / k); }
function groupCtx(cv, G) { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(G.S, 0, 0, G.S, -G.b[0] * G.S, -G.b[1] * G.S); return g; }

function renderCoupe(santaDy, gloveDeg) {
  const g = groupCtx(coupeG, CP), { cx, cy, rx, ry } = CP.rim, s = CP.santa, k = IMG_SCALE['santa-recline'];
  nativeDraw(g, 'coupe', 0, 0);
  g.save(); g.translate(s.x, s.y + santaDy); g.scale(s.k / k, s.k / k);
  g.drawImage(santaBase, 0, 0);
  const [wx, wy] = CP.wrist; g.translate(wx * k, wy * k); g.rotate(gloveDeg * D2R); g.translate(-wx * k, -wy * k);
  g.drawImage(santaGlove, 0, 0); g.restore();
  // front of the bowl drawn again over Santa so he sits inside the glass
  g.save(); g.beginPath(); g.moveTo(cx - rx, cy); g.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(cx + rx, 1199); g.lineTo(cx - rx, 1199); g.closePath(); g.clip();
  g.globalAlpha = 0.94; nativeDraw(g, 'coupe', 0, 0); g.restore();
}

function renderGoblet(rise, tiltDeg) {
  const g = groupCtx(gobG, GB), s = GB.santa, sl = groupCtx(gobSantaL, GB);
  nativeDraw(g, 'goblet', 0, 0);
  const [px, py] = GB.pivot;
  sl.translate(px, py); sl.rotate(tiltDeg * D2R); sl.translate(-px, -py);
  const im = I['santa-peek'], k = IMG_SCALE['santa-peek'];
  sl.drawImage(im, s.x, s.y + rise, im.width / k * s.k, im.height / k * s.k);
  sl.setTransform(1, 0, 0, 1, 0, 0); sl.globalCompositeOperation = 'destination-in'; sl.drawImage(gobMask, 0, 0); sl.globalCompositeOperation = 'source-over';
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(gobSantaL, 0, 0);
  // rosemary & cranberries stay in front of Santa
  g.setTransform(GB.S, 0, 0, GB.S, -GB.b[0] * GB.S, -GB.b[1] * GB.S);
  g.save(); g.beginPath(); g.rect(772, 20, 330, 330); g.clip(); nativeDraw(g, 'goblet', 0, 0); g.restore();
}

function placeGroup(cv, G, dx, dy, rotDeg, alpha) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.translate(G.rest[0] + dx, G.rest[1] + dy); ctx.rotate(rotDeg * D2R);
  ctx.drawImage(cv, (G.b[0] - G.ax) * G.S, (G.b[1] - G.ay) * G.S);
  ctx.restore();
}
function groupPoint(G, nx, ny, dx, dy, rotDeg) {
  const x = (nx - G.ax) * G.S, y = (ny - G.ay) * G.S, c = Math.cos(rotDeg * D2R), s = Math.sin(rotDeg * D2R);
  return [G.rest[0] + dx + x * c - y * s, G.rest[1] + dy + x * s + y * c];
}

/* ======================= DECOR HELPERS ======================= */
const PAPER = {};
function bakePaper(name, glow) {
  const c = mk(W, H), g = c.getContext('2d');
  g.drawImage(I[name], -100, 0, 1280, 1920);
  if (glow) { const gr = g.createRadialGradient(glow[0], glow[1], 0, glow[0], glow[1], glow[2]);
    gr.addColorStop(0, `rgba(${glow[3]},${glow[4]})`); gr.addColorStop(0.45, `rgba(${glow[3]},${glow[4] * 0.55})`); gr.addColorStop(1, `rgba(${glow[3]},0)`);
    g.globalCompositeOperation = glow[5]; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
  // static paper grain
  g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.07;
  for (let y = 0; y < H; y += 256) for (let x = 0; x < W; x += 256) g.drawImage(grain, x, y);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  // soft vignette
  const vg = g.createRadialGradient(W / 2, H * 0.46, H * 0.32, W / 2, H * 0.5, H * 0.78);
  vg.addColorStop(0, 'rgba(20,4,8,0)'); vg.addColorStop(1, 'rgba(20,4,8,0.34)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  PAPER[name] = c;
}
function drawPaper(name, alpha) { if (alpha <= 0) return; ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(PAPER[name], 0, 0); ctx.restore(); }
function sprite(name, x, y, w, rotDeg = 0, alpha = 1, px = 0.5, py = 0.5, shadow = 0) {
  if (alpha <= 0) return; const im = I[name], h = w * im.height / im.width;
  ctx.save(); ctx.globalAlpha *= alpha;
  if (shadow) { ctx.shadowColor = `rgba(110,70,30,${shadow})`; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2; } ctx.translate(x, y); ctx.rotate(rotDeg * D2R); ctx.drawImage(im, -w * px, -h * py, w, h); ctx.restore();
}
function hangBauble(name, x, capY, w, deg, alpha) { // pendulum from the top edge of the frame
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, 0); ctx.rotate(deg * D2R);
  ctx.strokeStyle = C.string; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, capY + w * 0.06); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,.55)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(0.6, -30); ctx.lineTo(0.6, capY); ctx.stroke();
  const im = I[name], h = w * im.height / im.width; ctx.drawImage(im, -w / 2, capY, w, h);
  ctx.restore();
}
function sparkle(x, y, r, alpha, rotDeg = 0) {
  if (alpha <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rotDeg * D2R); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.9);
  g.addColorStop(0, `rgba(255,246,214,${0.9 * alpha})`); g.addColorStop(0.35, `rgba(236,196,120,${0.45 * alpha})`); g.addColorStop(1, 'rgba(236,196,120,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, 7); ctx.fill();
  ctx.fillStyle = `rgba(255,244,210,${alpha})`;
  for (const [len, wid, rot] of [[r, r * 0.09, 0], [r * 0.55, r * 0.06, 45]]) {
    ctx.save(); ctx.rotate(rot * D2R);
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, -wid); ctx.quadraticCurveTo(len * 0.2, 0, len, 0); ctx.quadraticCurveTo(len * 0.2, 0, 0, wid); ctx.fill(); }
    ctx.restore();
  }
  ctx.restore();
}
function bloom(x, y, r, color, alpha, op = 'source-over') {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalCompositeOperation = op; const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${alpha})`); g.addColorStop(0.45, `rgba(${color},${alpha * 0.55})`); g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}

// tiny slow snowflakes near the corners
const FLAKES = (() => { const r = rng(5), a = [];
  for (let i = 0; i < 12; i++) { const c = i % 4; a.push({ c, x: (c % 2 ? 1080 - 30 - r() * 240 : 30 + r() * 240), y0: r() * 560, v: 9 + r() * 14, sw: 8 + r() * 16, ph: r() * 6.28, w: 18 + r() * 22, rs: (r() - .5) * 30, a: 0.45 + r() * 0.35 }); }
  return a; })();
function cornerFlakes(t, alpha, textZone = 0) {
  if (alpha <= 0) return;
  for (const f of FLAKES) {
    const band = 600, yy = (f.y0 + f.v * t) % band, top = f.c < 2 ? -40 : H - band + 40;
    const edge = Math.min(yy / 80, (band - yy) / 80, 1);
    const y = top + yy, z = textZone * clamp01(Math.min(y - 470, 1790 - y) / 60);
    sprite('snowflake', f.x + Math.sin(t * 0.6 + f.ph) * f.sw, y, f.w, f.rs * t, alpha * f.a * edge * (1 - 0.85 * z));
  }
}


/* ======================= START SCREEN (before the tap) ======================= */
// burgundy paper, three baubles on gold strings, a couple of drifting leaves
function drawStartScene(ts) {
  drawPaper('paper-burgundy', 1);
  cornerFlakes(ts, 1);
  const la = (ts - 1) % 11, pa = la / 9; if (ts > 1 && pa < 1) sprite('leaf', lerp(-170, 360, pa) + 28 * Math.sin(ts * 1.3), lerp(240, 2120, pa), 140, -30 + pa * 150, 0.9);
  const lb = (ts - 4.5) % 11, pb = lb / 7.5; if (ts > 4.5 && pb < 1) sprite('leaf', lerp(1250, 740, pb) + 22 * Math.sin(ts * 1.7 + 1), lerp(700, 2120, pb), 108, 205 - pb * 130, 0.9);
  const B = [['bauble-burgundy', 250, 420, 200, 0.3, 2.2, 3.1, 0], ['bauble-gold', 540, 250, 215, 0.75, 1.7, 3.7, 1.7], ['bauble-ivory', 840, 360, 200, 1.2, 2.4, 2.8, 3.1]];
  for (const [n, x, cap, w, t0, amp, per, ph] of B) {
    const p = prog(ts, t0, t0 + 1.6); if (p <= 0) continue;
    const tau = ts - t0, capY = lerp(-w * 1.5, cap, eback(p));
    hangBauble(n, x, capY, w, amp * Math.sin(2 * Math.PI * tau / per + ph) * eio(prog(tau, 0.6, 2)) + 3.5 * Math.exp(-tau * 0.8) * Math.sin(tau * 2.2), 1);
  }
}

/* ======================= AFTER THE TAP ======================= */
// times in seconds after "Ανοίξτε την κάρτα"
const TL = { slideA: 7.6, slideB: 9.1, typeStart: 9.4 };
function drawMain(t, ts) {
  // 0–0.9 s: soft fade from the burgundy start screen into the beige paper
  const ivA = eio(prog(t, 0, 0.9));
  if (ivA < 1) drawStartScene(ts);
  drawPaper('paper-ivory', ivA);
  bloom(540, 960, lerp(300, 1400, eio(prog(t, 0, 0.9))), '255,240,208', 0.7 * kf(t, [[0, 0], [0.4, 1], [1.1, 0]]));

  // the slide: Santas move up out of view while the card rises over the background
  const slide = eio(prog(t, TL.slideA, TL.slideB));
  if (slide >= 1) return;
  ctx.save(); ctx.translate(0, -1250 * slide); ctx.globalAlpha = 1 - 0.6 * slide;

  const toast = kf(t, [[4.4, 0], [5.4, 1], [5.58, 0.8], [6.05, 0]]);
  // champagne coupe + reclining Santa (left)
  const cp = eout(prog(t, 0.8, 1.6));
  const cRot = -8 * (1 - eio(prog(t, 0.8, 1.9))) + 4 * toast, cDx = -560 * (1 - cp), cDy = 520 * (1 - cp);
  if (t >= 0.75) renderCoupe(-34 * Math.sin(Math.PI * prog(t, 1.4, 1.9)), kf(t, [[1.6, 0], [1.825, 12], [2.05, -8], [2.275, 12], [2.5, 0]]));
  // cranberry goblet + peeking Santa (right)
  const gp = eout(prog(t, 2.5, 3.2));
  const gRot = 8 * (1 - eio(prog(t, 2.5, 3.3))) - 4 * toast, gDx = 560 * (1 - gp), gDy = 520 * (1 - gp);
  const rise = t < 3.75 ? kf(t, [[3.2, 660], [3.75, 340]]) : t < 4.12 ? kf(t, [[3.82, 340], [3.96, -30], [4.12, 0]], eout) : kf(t, [[6.6, 0], [7.2, 70]]);
  if (t >= 2.4) renderGoblet(rise, kf(t, [[4.1, 0], [4.5, -6], [5.7, -6], [6.15, 0]]));
  if (t >= 0.75) placeGroup(coupeG, CP, cDx, cDy, cRot, 1);
  if (t >= 2.4) placeGroup(gobG, GB, gDx, gDy, gRot, 1);
  // clink sparkle between the rims
  const sp = kf(t, [[5.32, 0], [5.42, 1], [5.95, 0]]);
  if (sp > 0) {
    const a = groupPoint(CP, CP.rim.cx + CP.rim.rx - 6, CP.rim.cy, cDx, cDy, cRot), b = groupPoint(GB, GB.rim.cx - GB.rim.rx + 6, GB.rim.cy, gDx, gDy, gRot);
    sparkle(lerp(a[0], b[0], 0.7), lerp(a[1], b[1], 0.7) - 6, lerp(30, 80, sp), sp, t * 90);
  }
  ctx.restore();
}

function finish(t) {
  /* grain and vignette are baked into the papers (see bakePaper) */
}

function frame(main, t, ts) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  if (main) drawMain(t, ts); else drawStartScene(ts);
  finish(main ? t : ts);
  if (!main) { const blk = 1 - eio(prog(ts, 0, 1.2)); if (blk > 0) { ctx.fillStyle = `rgba(58,10,19,${blk})`; ctx.fillRect(0, 0, W, H); } }
}

/* ======================= THE CARD (DOM, word by word) ======================= */
const cardEl = document.getElementById('card'), scroller = document.getElementById('scroller');
let WORDS = [], DIVIDER = null, TYPE_END = 0;
function buildCard() {
  cardEl.innerHTML = `
    <div class="hang l" aria-hidden="true"><i></i><img src="img/bauble-gold.webp" alt=""></div>
    <div class="hang r" aria-hidden="true"><i></i><img src="img/bauble-ivory.webp" alt=""></div>
    ${[[24, 7, 0], [72, 9, .9], [14, 22, 1.7], [86, 20, 2.4], [8, 48, .5], [92, 60, 1.3], [10, 82, 2.1], [90, 90, .2]]
      .map(([x, y, d]) => `<span class="tw" style="left:${x}%;top:${y}%;animation-delay:${d}s"></span>`).join('')}`;
  WORDS = [];
  let t = TL.typeStart;
  const add = (cls, text, perWord, endPause) => {
    const el = document.createElement(cls === 'greet' ? 'h1' : 'p'); el.className = cls; cardEl.appendChild(el);
    const lines = Array.isArray(text) ? text : [text];
    lines.forEach((line, li) => {
      if (li) el.appendChild(document.createElement('br'));
      line.split(/\s+/).forEach((w, wi, arr) => {
        const s = document.createElement('span'); s.className = 'w'; s.textContent = w; el.appendChild(s);
        if (wi < arr.length - 1) el.appendChild(document.createTextNode(' '));
        WORDS.push({ el: s, t });
        t += perWord + (/[.!;]$/.test(w) ? 0.42 : /[,·]$/.test(w) ? 0.2 : 0);
      });
    });
    t += endPause; return el;
  };
  add('greet', CONFIG.greeting, 0.5, 0.3);
  DIVIDER = document.createElement('div'); DIVIDER.className = 'divider'; DIVIDER.innerHTML = '<i></i><b></b><i></i>'; cardEl.appendChild(DIVIDER);
  DIVIDER._t = t; t += 0.5;
  add('sal', CONFIG.salutation, 0.27, 0.7);
  CONFIG.paragraphs.forEach(p => add('p', p, 0.24, 0.8));
  add('close', CONFIG.closing, 0.27, 0.6);
  // handwritten signature, revealed in one stroke, with a flourish, a little heart and the bells below
  const sw = document.createElement('div'); sw.className = 'sigwrap';
  sw.innerHTML = `<div class="sig">${CONFIG.signature}</div>
    <svg viewBox="0 0 300 30" preserveAspectRatio="none" aria-hidden="true"><path d="M12 18 C 70 30, 120 4, 170 16 S 250 26, 288 8"/></svg>
    <svg class="heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.1C.9 8.6 3 5 6.6 5c2.1 0 3.6 1.2 5.4 3.2C13.8 6.2 15.3 5 17.4 5 21 5 23.1 8.6 21.6 11.9 19.5 16.4 12 21 12 21z" style="fill:#c0392b;stroke:#e7cf96;stroke-width:.8;stroke-dasharray:none;stroke-dashoffset:0;transition:none"/></svg>`;
  cardEl.appendChild(sw); WORDS.push({ el: sw, t: t + 0.2 }); t += 4;
  // a long name shrinks until it fits on one line inside the card
  const fitSig = () => {
    const sig = sw.querySelector('.sig'), cs = getComputedStyle(cardEl);
    const max = cardEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 24;
    let fs = 9.6; sig.style.fontSize = fs + 'cqw';
    while (sig.scrollWidth > max && fs > 5) { fs -= 0.2; sig.style.fontSize = fs + 'cqw'; }
  };
  fitSig(); window.addEventListener('resize', fitSig);
  const bells = document.createElement('img'); bells.src = 'img/bells.webp'; bells.alt = ''; bells.className = 'bells'; cardEl.appendChild(bells);
  TYPE_END = t;
  // snowfall layer
  const snow = document.getElementById('snow'); snow.innerHTML = ''; const r = rng(77);
  for (let i = 0; i < 10; i++) {
    const s = document.createElement('span'), w = 12 + r() * 16;
    s.style.cssText = `left:${r() * 96}%;width:${w}px;animation-duration:${14 + r() * 12}s;animation-delay:${-r() * 20}s`;
    s.innerHTML = `<img src="img/snowflake.webp" alt="" style="animation-duration:${2.5 + r() * 2.5}s">`; snow.appendChild(s);
  }
}

/* ======================= BOOT & PLAYBACK ======================= */
const music = document.getElementById('music'), openBtn = document.getElementById('open');
const replay = document.getElementById('replay'), mute = document.getElementById('mute');
let pausedByHide = false, scrollPos = 0, scrollVel = 0, bootT = 0, main = false, tapTs = 0, useAudio = false, userScrolled = false, shown = 0;

const ready = (async () => {
  await Promise.all(NAMES.map(loadImg));
  try { await Promise.all([document.fonts.load('italic 300 40px "Noto Serif Display"', 'Καλά'), document.fonts.load('300 20px "Commissioner"', 'Αυτά'), document.fonts.load('40px "Mynerve"', 'Σταυρούλα Βαχαβιώλου')]); } catch (e) {}
  buildLayers(); buildCard();
  bakePaper('paper-burgundy', [540, 420, 900, '255,196,140', 0.24, 'screen']);
  bakePaper('paper-ivory', [540, 700, 1000, '255,226,180', 0.18, 'soft-light']);
  // warm-up: draw every scene once before the visitor taps, so nothing is decoded mid-animation
  for (const t of [0.3, 1.2, 2.0, 2.8, 3.9, 5.4, 8.0]) frame(true, t, 3);
  frame(false, 0, 3);
})();

// Smooth master clock: advances with the screen's frame time and only gently leans toward the
// music's time (never jumps backwards), so a slow audio start can't make the animation stall.
let mainT = 0, lastNow = 0;
function advanceClock(now) {
  const dt = Math.min(0.1, Math.max(0, now - (lastNow || now))); lastNow = now;
  if (pausedByHide) return;
  let rate = 1;
  if (useAudio && !music.paused && !music.ended) {
    const err = music.currentTime - mainT;
    if (err > 1.5) mainT = music.currentTime;            // far behind (e.g. long stall): catch up
    else rate = 1 + Math.max(-0.12, Math.min(0.12, err * 0.6));
  }
  mainT += dt * rate;
}
function tick() {
  const now = performance.now() / 1000, ts = now - bootT;
  if (!main) frame(false, 0, ts);
  else {
    advanceClock(now);
    const t = mainT;
    frame(true, t, tapTs + t);
    const ty = `translateY(${((1 - eout(prog(t, TL.slideA + 0.15, TL.slideB + 0.35))) * 120).toFixed(2)}%)`;
    if (ty !== tick.ty) { cardEl.style.transform = ty; tick.ty = ty; }
    if (DIVIDER && t >= DIVIDER._t) DIVIDER.classList.add('on');
    while (shown < WORDS.length && WORDS[shown].t <= t) WORDS[shown++].el.classList.add('on');
    // keep the newest words in view
    // cinematic follow: a slow, eased glide that keeps the newest line around 60 % of the screen
    const dt = Math.min(0.05, now - (tick.last || now)); tick.last = now;
    if (shown && !userScrolled && t > TL.slideB) {
      const last = WORDS[shown - 1].el, r = last.getBoundingClientRect(), sr = scroller.getBoundingClientRect();
      const maxS = scroller.scrollHeight - scroller.clientHeight;
      const target = Math.min(maxS, Math.max(0, r.bottom - sr.top + scroller.scrollTop - sr.height * 0.6));
      // soft spring: velocity eases toward the distance, then the position follows the velocity
      scrollVel += ((target - scrollPos) * 0.55 - scrollVel) * (1 - Math.exp(-dt * 1.4));
      scrollPos = Math.min(maxS, Math.max(0, scrollPos + scrollVel * dt));
      scroller.scrollTop = scrollPos;
    } else scrollPos = scroller.scrollTop;
    if (t > TL.slideB) { scroller.classList.add('live'); document.getElementById('snow').classList.add('on'); }
  }
  requestAnimationFrame(tick);
}
ready.then(() => { bootT = performance.now() / 1000; document.querySelector('.frame').classList.add('ready'); requestAnimationFrame(tick); });

async function play() {
  await ready;
  WORDS.forEach(w => w.el.classList.remove('on')); DIVIDER.classList.remove('on'); shown = 0;
  tick.ty = ''; scroller.scrollTop = 0; scrollPos = 0; scrollVel = 0; scroller.classList.remove('live'); userScrolled = false; document.getElementById('snow').classList.remove('on');
  tapTs = performance.now() / 1000 - bootT; main = true; document.querySelector('.frame').classList.add('opened');
  mainT = 0; lastNow = performance.now() / 1000; pausedByHide = false;
  music.currentTime = 0;
  try { await music.play(); useAudio = true; } catch (e) { useAudio = false; }
  mute.classList.add('on'); replay.classList.add('on');
}
openBtn.addEventListener('click', () => { openBtn.classList.add('gone'); play(); });
replay.addEventListener('click', play);
mute.addEventListener('click', () => { music.muted = !music.muted; mute.textContent = music.muted ? '×' : '♪'; });
music.addEventListener('ended', () => { useAudio = false; });
// stop the music when the visitor leaves the page (other tab/app, phone locked); resume when they come back
function onHide() { if (main && useAudio && !music.paused && !music.ended) { music.pause(); pausedByHide = true; } }
function onShow() { if (pausedByHide) { pausedByHide = false; music.play().catch(() => {}); } }
document.addEventListener('visibilitychange', () => document.hidden ? onHide() : onShow());
window.addEventListener('pagehide', onHide);
window.addEventListener('pageshow', () => { if (!document.hidden) onShow(); });
['wheel', 'touchstart'].forEach(ev => scroller.addEventListener(ev, () => { userScrolled = true; }, { passive: true }));
