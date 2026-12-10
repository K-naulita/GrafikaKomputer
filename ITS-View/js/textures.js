/* textures.js : tekstur prosedural via canvas 2D */
(function (G) {
  'use strict';
  function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
  function noiseField(N, cells, seed) {
    const r = rng(seed), g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i++) g[i] = r();
    const out = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      const fy = y / N * cells, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % cells;
      for (let x = 0; x < N; x++) {
        const fx = x / N * cells, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cells;
        const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
        out[y * N + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
      }
    }
    return out;
  }
  function fbm(N, seed, cells, w) {
    const out = new Float32Array(N * N); let tw = 0;
    cells.forEach((c, i) => { const f = noiseField(N, c, seed + i * 17); tw += w[i]; for (let k = 0; k < out.length; k++) out[k] += f[k] * w[i]; });
    for (let k = 0; k < out.length; k++) out[k] /= tw;
    return out;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function paint(N, M, fn) {
    const c = cv(N, M), x = c.getContext('2d'), id = x.createImageData(N, M), d = id.data;
    for (let y = 0; y < M; y++) for (let xx = 0; xx < N; xx++) {
      const o = (y * N + xx) * 4, col = fn(xx, y, y * N + xx);
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = col.length > 3 ? col[3] : 255;
    }
    x.putImageData(id, 0, 0);
    return c;
  }

  function grass() {
    const N = 512, f = fbm(N, 3, [4, 8, 16, 64], [.35, .3, .2, .15]), f2 = fbm(N, 91, [3, 6], [.6, .4]), r = rng(5);
    return paint(N, N, (x, y, k) => {
      const t = f[k], sp = (r() - .5) * 34, yel = sstep(.62, .85, f2[k]);
      return [lerp(48, 100, t) + sp * .6 + yel * 22, lerp(86, 140, t) + sp + yel * 10, lerp(30, 52, t) + sp * .3];
    });
  }
  function asphaltCanvas(N, seed) {
    const f = fbm(N, seed, [4, 8, 32], [.5, .3, .2]), r = rng(seed + 3);
    return paint(N, N, (x, y, k) => {
      let v = 74 + (f[k] - .5) * 34 + (r() - .5) * 18;
      if (r() < .02) v += 38;
      return [v - 2, v, v + 4];
    });
  }
  function pave() {
    const N = 512, c = cv(N), x = c.getContext('2d'), r = rng(11), n = 4, b = N / n;
    x.fillStyle = '#e6d6cc'; x.fillRect(0, 0, N, N);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = r();
      x.fillStyle = `rgb(${Math.round(186 + v * 26)},${Math.round(118 + v * 22)},${Math.round(112 + v * 20)})`;
      x.fillRect(i * b + 3, j * b + 3, b - 6, b - 6);
    }
    const id = x.getImageData(0, 0, N, N), d = id.data;
    for (let k = 0; k < N * N; k++) { const dv = (r() - .5) * 16; d[k * 4] += dv; d[k * 4 + 1] += dv; d[k * 4 + 2] += dv; }
    x.putImageData(id, 0, 0);
    return c;
  }
  function concrete() {
    const N = 256, f = fbm(N, 21, [4, 16, 64], [.4, .4, .2]);
    return paint(N, N, (x, y, k) => { const v = 232 + (f[k] - .5) * 16; return [v, v, v - 2]; });
  }
  function leaf(seed, hue) {
    const N = 512, f = fbm(N, seed, [8, 16, 32, 64], [.3, .3, .25, .15]), r = rng(seed);
    return paint(N, N, (x, y, k) => {
      const t = sstep(.32, .72, f[k]), sp = r();
      const d = [14, 50, 20], l = hue ? [80, 116, 34] : [48, 100, 36];
      let col = [lerp(d[0], l[0], t), lerp(d[1], l[1], t), lerp(d[2], l[2], t)];
      if (sp < .12) col = col.map(v => v * .7);
      return col;
    });
  }
  function bark() {
    const N = 128, f = fbm(N, 33, [4, 16], [.6, .4]);
    return paint(N, N, (x, y, k) => { const s = .5 + .5 * Math.sin(x * .55 + f[k] * 9); const v = 70 + s * 40 + f[k] * 20; return [v + 20, v * .75, v * .55]; });
  }
  function island() {
    const N = 1024, c = cv(N), x = c.getContext('2d'), K = N / 32.8, C = N / 2, r = rng(77);
    x.fillStyle = '#6d983a'; x.fillRect(0, 0, N, N);
    const circle = (rad, col) => { x.beginPath(); x.arc(C, C, rad * K, 0, 7); x.fillStyle = col; x.fill(); };
    const ring = (rad, w, col) => { x.beginPath(); x.arc(C, C, rad * K, 0, 7); x.lineWidth = w * K; x.strokeStyle = col; x.stroke(); };
    circle(16.4, '#d9c9a0');
    circle(15.9, '#6a9238');
    for (let i = 0; i < 1500; i++) { x.fillStyle = r() < .5 ? '#5a8630' : '#7fa843'; const a = r() * 7, rr = 12.4 + r() * 3.4; x.fillRect(C + Math.cos(a) * rr * K, C + Math.sin(a) * rr * K, 4, 4); }
    circle(12.9, '#8d8a34');
    const petals = (count, r0, r1, w, cols, rot, stroke) => {
      for (let i = 0; i < count; i++) {
        x.save(); x.translate(C, C); x.rotate(rot + i * Math.PI * 2 / count);
        x.beginPath(); x.moveTo(r0 * K, 0);
        x.bezierCurveTo((r0 + (r1 - r0) * .25) * K, -w * K, (r1 - (r1 - r0) * .2) * K, -w * .85 * K, r1 * K, 0);
        x.bezierCurveTo((r1 - (r1 - r0) * .2) * K, w * .85 * K, (r0 + (r1 - r0) * .25) * K, w * K, r0 * K, 0);
        x.fillStyle = cols[i % cols.length]; x.fill(); x.lineWidth = 1.5; x.strokeStyle = stroke; x.stroke();
        x.restore();
      }
    };
    /* kelopak anak panah (mandala) */
    const arrow = (count, r0, r1, w, fill, edge, rot, lw) => {
      for (let i = 0; i < count; i++) {
        x.save(); x.translate(C, C); x.rotate(rot + i * Math.PI * 2 / count);
        const L = r1 - r0;
        x.beginPath();
        x.moveTo(r1 * K, 0);
        x.lineTo((r0 + L * .5) * K, -w * K);
        x.lineTo((r0 + L * .02) * K, -w * .62 * K);
        x.lineTo((r0 + L * .36) * K, 0);
        x.lineTo((r0 + L * .02) * K, w * .62 * K);
        x.lineTo((r0 + L * .5) * K, w * K);
        x.closePath();
        x.fillStyle = fill[i % fill.length]; x.fill(); x.lineWidth = lw; x.strokeStyle = edge; x.stroke();
        x.restore();
      }
    };
    arrow(14, 7.4, 13.0, 2.0, ['#d6d94e'], '#f6f2a0', -Math.PI / 2 + .1, 3);
    arrow(14, 8.4, 12.2, 1.25, ['#6f7a2c', '#7d6a2a'], '#4f5a1c', -Math.PI / 2 + .1, 2);
    arrow(14, 9.2, 11.4, .6, ['#c2c94a'], '#e8e48a', -Math.PI / 2 + .1, 1.5);
    for (let i = 0; i < 14; i++) {
      const a = -Math.PI / 2 + .1 + i * Math.PI * 2 / 14;
      x.fillStyle = '#e08a22'; x.beginPath(); x.arc(C + Math.cos(a) * 9.6 * K, C + Math.sin(a) * 9.6 * K, .38 * K, 0, 7); x.fill();
    }
    for (let i = 0; i < 700; i++) {
      const a = r() * 7, rr = 7.6 + r() * 5.2;
      x.fillStyle = r() < .5 ? '#f7ef9a' : '#3d7a2c';
      x.fillRect(C + Math.cos(a) * rr * K, C + Math.sin(a) * rr * K, 3, 3);
    }
    circle(7.4, '#8fb55a');
    ring(7.3, .24, '#f4f4ee');
    circle(7.1, '#a6c76a'); circle(6.0, '#37a04a'); circle(5.0, '#2f8f45');
    ring(4.3, .18, '#f2f2ec');
    circle(4.2, '#7c8a68');
    for (let i = 0; i < 700; i++) { x.fillStyle = r() < .5 ? '#8a9876' : '#6c7a5a'; const a = r() * 7, rr = r() * 4.1; x.fillRect(C + Math.cos(a) * rr * K, C + Math.sin(a) * rr * K, 3, 3); }
    x.strokeStyle = '#f4f4ee'; x.lineWidth = .14 * K;
    const line = (deg, a, b) => { const t = deg * Math.PI / 180; x.beginPath(); x.moveTo(C + Math.cos(t) * a * K, C + Math.sin(t) * a * K); x.lineTo(C + Math.cos(t) * b * K, C + Math.sin(t) * b * K); x.stroke(); };
    line(12, -4.2, 4.2); line(102, -4.2, 4.2); line(20, 0, 7.2);
    return c;
  }

  /* logo ITS vektor */
  function drawITSLogo(g, S, quarter, noWhite) {
    const DARK = '#2F2E2C', BLUE = '#0078C0', LBLUE = '#84C1E3', GRAY = '#EEEEEF', YELLOW = '#FFF000', WHITE = '#FFFFFF', W = 20;
    const cubic = (p0, p1, p2, p3, n = 24) => { const o = []; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]) } return o };
    const bp = (st, segs) => { const pts = [st]; for (const q of segs) { const l = pts[pts.length - 1]; if (Array.isArray(q[0])) pts.push(...cubic(l, q[0], q[1], q[2])); else pts.push(q) } return pts };
    const flipX = p => p.map(([x, y]) => [1556 - x, y]), mir = p => flipX(p).reverse();
    const poly = (pts, closed) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (closed) g.closePath() };
    const stroke = (pts, closed) => { poly(pts, closed); g.strokeStyle = DARK; g.lineWidth = W; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke() };
    const shape = (pts, f1, f2) => { poly(pts, true); g.fillStyle = f1; g.fill(); if (f2) { g.save(); poly(pts, true); g.clip(); g.fillStyle = f2; g.fillRect(778, 0, 900, 1600); g.restore() } stroke(pts, true) };
    g.clearRect(0, 0, S, S); g.save(); g.translate(S / 2, S / 2); g.rotate(quarter * Math.PI / 2); g.scale(S / 2 / 782, S / 2 / 782); g.translate(-778, -780);
    // 1. gear 8 gigi
    {
      const rOut = 770, rVal = 684, hw = 182, teeth = 8, aOut = Math.asin(hw / rOut), aVal = Math.asin(hw / rVal), pts = [];
      const add = (a, r) => pts.push([778 + r * Math.sin(a), 780 - r * Math.cos(a)]);
      for (let k = 0; k < teeth; k++) {
        const th = k * Math.PI * 2 / teeth; add(th - aVal, rVal); add(th - aOut, rOut); for (let i = 1; i <= 8; i++) add(th - aOut + 2 * aOut * i / 8, rOut); add(th + aVal, rVal);
        const from = th + aVal, to = th + Math.PI * 2 / teeth - aVal; for (let i = 1; i < 12; i++) add(from + (to - from) * i / 12, rVal)
      }
      shape(pts, BLUE, LBLUE)
    }
    stroke([[778, 12], [778, 60]], false); stroke([[778, 1214], [778, 1546]], false);
    // 2. lingkaran putih
    {
      const pts = []; for (let i = 0; i < 160; i++) { const a = i / 160 * Math.PI * 2; pts.push([778 + 556 * Math.cos(a), 780 + 556 * Math.sin(a)]) }
      if (noWhite) { g.save(); g.globalCompositeOperation = 'destination-out'; poly(pts, true); g.fillStyle = '#000'; g.fill(); g.restore(); stroke(pts, true) } else shape(pts, WHITE)
    }
    // 3. alas abu-abu
    const baseL = bp([500, 1257], [[[585, 1258], [640, 1215], [662, 1168]], [735, 1197], [778, 1218], [778, 1340], [537, 1340]]);
    shape(baseL, GRAY); shape(flipX(baseL), GRAY);
    const divL = bp([735, 1202], [[[700, 1245], [655, 1262], [632, 1275]], [666, 1340]]);
    stroke(divL, false); stroke(flipX(divL), false); stroke([[778, 1214], [778, 1546]], false);
    // 4. tugu
    shape([[729, 98], [778, 46], [827, 98], [827, 163], [729, 163]], GRAY);
    shape([[719, 163], [838, 163], [868, 705], [688, 705]], GRAY);
    stroke([[712, 163], [844, 163]], false); stroke([[750, 173], [745, 640]], false); stroke([[806, 173], [811, 640]], false); stroke([[778, 173], [778, 585]], false);
    // 5. teratai kuning
    const petal3 = bp([386, 664], [[[432, 730], [450, 790], [446, 850]], [[440, 930], [425, 990], [450, 1040]], [[490, 1100], [560, 1135], [640, 1162]], [735, 1195], [700, 1000], [600, 800], [556, 750], [[510, 710], [450, 675], [386, 664]]]);
    shape(petal3, YELLOW); shape(flipX(petal3), YELLOW);
    const petal2 = bp([530, 626], [[[555, 680], [560, 722], [558, 755]], [[545, 850], [520, 900], [525, 950]], [[530, 1050], [640, 1130], [738, 1197]], [730, 1000], [715, 720], [692, 692], [[665, 655], [600, 628], [530, 626]]]);
    shape(petal2, YELLOW); shape(flipX(petal2), YELLOW);
    const petal1L = bp([778, 585], [[[690, 690], [618, 790], [620, 920]], [[622, 1060], [700, 1140], [778, 1208]]]);
    shape(petal1L.concat(mir(petal1L)), YELLOW);
    g.restore()
  }
  function drawLogo(x, cx, cy, r) { const c = cv(512, 512); drawITSLogo(c.getContext('2d'), 512, 0); x.drawImage(c, cx - r, cy - r, 2 * r, 2 * r); }
  function logoTexR() { const c = cv(1024, 1024); drawITSLogo(c.getContext('2d'), 1024, 0, true); return c; }
  function logoTex() { const c = cv(1024, 1024); drawITSLogo(c.getContext('2d'), 1024, 0); return c; }
  function signText() {
    const W = 4096, H = 128, c = cv(W, H), x = c.getContext('2d');
    const txt = 'INSTITUT TEKNOLOGI SEPULUH NOPEMBER';
    x.textBaseline = 'middle';
    drawLogo(x, 66, H / 2, 62);
    const STR = 7, x0 = 150, avail = W - 40 - x0;
    let fs = 150;
    const meas = f => { x.font = '900 ' + f + 'px "Arial Black", "Helvetica Neue", Arial, sans-serif'; return [...txt].map(ch => x.measureText(ch).width + STR); };
    let ws = meas(fs), total = ws.reduce((a, b) => a + b, 0);
    while (total + (txt.length - 1) * 8 > avail && fs > 60) { fs -= 2; ws = meas(fs); total = ws.reduce((a, b) => a + b, 0); }
    const gap = (avail - total) / (txt.length - 1); let px = x0;
    x.lineJoin = 'round'; x.lineWidth = STR; x.strokeStyle = '#101c3d'; x.fillStyle = '#101c3d';
    [...txt].forEach((ch, i) => { x.strokeText(ch, px, H / 2 + 4); x.fillText(ch, px, H / 2 + 4); px += ws[i] + gap; });
    return c;
  }
  function tower() {
    const N = 256, r = rng(8);
    return paint(N, N, (x, y) => {
      const g = lerp(190, 120, y / N), lines = (x % 32 < 2 || y % 32 < 2);
      if (lines) return [150, 170, 225];
      const cell = ((x >> 5) * 7 + (y >> 5) * 13) % 5 === 0;
      return cell ? [g * .55 + 40, g * .6 + 50, 215] : [g * .32 + 20, g * .38 + 30, 170];
    });
  }
  function office() {
    const N = 256, c = cv(N), x = c.getContext('2d');
    x.fillStyle = '#e8e3da'; x.fillRect(0, 0, N, N);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.fillStyle = '#6f879f'; x.fillRect(i * 64 + 8, j * 64 + 12, 48, 36); x.fillStyle = '#c9d4de'; x.fillRect(i * 64 + 8, j * 64 + 12, 48, 5); }
    return c;
  }
  function roof() {
    const N = 256, c = cv(N), x = c.getContext('2d'), r = rng(4);
    x.fillStyle = '#c4572f'; x.fillRect(0, 0, N, N);
    for (let j = 0; j < 16; j++) { x.fillStyle = `rgba(80,20,10,${.25 + r() * .15})`; x.fillRect(0, j * 16, N, 2); }
    for (let i = 0; i < 600; i++) { x.fillStyle = r() < .5 ? 'rgba(255,140,80,.2)' : 'rgba(60,15,5,.2)'; x.fillRect(r() * N, r() * N, 4, 3); }
    return c;
  }
  function wall() {
    const N = 256, c = cv(N), x = c.getContext('2d'), r = rng(6);
    x.fillStyle = '#e3cfa5'; x.fillRect(0, 0, N, N);
    for (let j = 0; j < 8; j++) { x.fillStyle = 'rgba(120,95,55,.35)'; x.fillRect(0, j * 32, N, 2); for (let i = 0; i < 4; i++) x.fillRect(i * 64 + (j % 2) * 32, j * 32, 2, 32); }
    for (let i = 0; i < 800; i++) { x.fillStyle = r() < .5 ? 'rgba(255,240,200,.18)' : 'rgba(90,70,40,.15)'; x.fillRect(r() * N, r() * N, 3, 3); }
    return c;
  }
  function sign() {
    const c = cv(256, 128), x = c.getContext('2d');
    x.fillStyle = '#1f4fa3'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#fff'; x.fillRect(0, 100, 256, 6); x.fillStyle = '#f2c21b'; x.fillRect(0, 108, 256, 6);
    drawLogo(x, 46, 52, 34); x.font = '900 54px "Arial Black", Arial'; x.textAlign = 'left'; x.fillText('ITS', 96, 66); x.textAlign = 'center';
    x.font = '14px Arial'; x.fillText('Institut Teknologi Sepuluh Nopember', 128, 90);
    return c;
  }
  function flagTex() { const c = cv(64, 64), x = c.getContext('2d'); x.fillStyle = '#d3161d'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#fafafa'; x.fillRect(0, 32, 64, 32); return c; }
  function flagTex2() { const c = cv(64, 64), x = c.getContext('2d'); x.fillStyle = '#1b3f9a'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#fafafa'; for (let i = 0; i < 4; i++) x.fillRect(0, i * 16 + 4, 64, 6); x.fillStyle = '#d3161d'; x.fillRect(0, 0, 26, 26); return c; }
  function adTex() {
    const c = cv(1024, 512), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 1024, 512);
    gr.addColorStop(0, '#0a3d91'); gr.addColorStop(1, '#1d7fd1'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#ffd23a'; g.fillRect(0, 400, 1024, 18); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = 'bold 92px Arial,Helvetica,sans-serif'; g.fillText('SELAMAT DATANG', 512, 200);
    g.font = 'bold 68px Arial,Helvetica,sans-serif'; g.fillText('KAMPUS ITS SURABAYA', 512, 320);
    g.font = '56px Arial,Helvetica,sans-serif'; g.fillText('Sepuluh Nopember', 512, 480);
    return c;
  }
  function zebra() {
    const c = cv(256, 64), x = c.getContext('2d');
    x.clearRect(0, 0, 256, 64); x.fillStyle = '#f3f3f3';
    for (let i = 0; i < 8; i++) x.fillRect(i * 32 + 4, 0, 16, 64);
    return c;
  }
  function road(dual) {
    const N = 256, c = cv(N), x = c.getContext('2d');
    x.drawImage(asphaltCanvas(N, dual ? 41 : 43), 0, 0);
    x.fillStyle = '#efefea';
    x.fillRect(0, 6, N, 6); x.fillRect(0, N - 12, N, 6);
    if (dual) { x.fillRect(0, N / 2 - 3, N / 2, 6); }
    else { x.fillRect(0, N / 2 - 3, N / 2, 6); }
    return c;
  }

  G.glyph = (function () {
    function glyph(ch) {
      const t = .16, w = .62, xL = t / 2, xR = w - t / 2, yT = 1 - t / 2, yB = t / 2, c = .13;
      const P = (pts) => pts.map((a, i) => { const b = pts[(i + 1) % pts.length]; return [a[0], a[1], b[0], b[1]] });
      const oct = [[xL + c, yT], [xR - c, yT], [xR, yT - c], [xR, yB + c], [xR - c, yB], [xL + c, yB], [xL, yB + c], [xL, yT - c]];
      switch (ch) {
        case 'I': return { w: .16, t, segs: [[.08, yB, .08, yT]] };
        case 'N': return { w, t, segs: [[xL, yB, xL, yT], [xR, yB, xR, yT], [xL, yT, xR, yB]] };
        case 'S': return { w, t, segs: [[xR, yT, xL, yT], [xL, yT, xL, .5], [xL, .5, xR, .5], [xR, .5, xR, yB], [xR, yB, xL, yB]] };
        case 'T': return { w, t, segs: [[xL, yT, xR, yT], [w / 2, yB, w / 2, yT]] };
        case 'U': return { w, t, segs: [[xL, yT, xL, yB], [xL, yB, xR, yB], [xR, yB, xR, yT]] };
        case 'K': return { w, t, segs: [[xL, yB, xL, yT], [xL, .42, xR, yT], [xL + .1, .58, xR, yB]] };
        case 'E': return { w, t, segs: [[xL, yB, xL, yT], [xL, yT, xR, yT], [xL, .5, xR - .05, .5], [xL, yB, xR, yB]] };
        case 'O': return { w, t, segs: P(oct) };
        case 'L': return { w, t, segs: [[xL, yB, xL, yT], [xL, yB, xR, yB]] };
        case 'G': { const sg = P(oct); sg.splice(2, 1); sg.push([xR, .5, xR, yB + c], [xR, .5, .3, .5]); return { w, t, segs: sg } }
        case 'P': return { w, t, segs: [[xL, yB, xL, yT], [xL, yT, xR, yT], [xR, yT, xR, .5], [xR, .5, xL, .5]] };
        case 'H': return { w, t, segs: [[xL, yB, xL, yT], [xR, yB, xR, yT], [xL, .5, xR, .5]] };
        case 'M': { const W2 = .82, xr = W2 - t / 2; return { w: W2, t, segs: [[xL, yB, xL, yT], [xr, yB, xr, yT], [xL, yT, W2 / 2, .4], [W2 / 2, .4, xr, yT]] } }
        case 'B': return { w, t, segs: [[xL, yB, xL, yT], [xL, yT, xR, yT], [xR, yT, xR, .5], [xL, .5, xR, .5], [xR, .5, xR, yB], [xL, yB, xR, yB]] };
        case 'W': { const W2 = .9; return { w: W2, t, segs: [[xL, yT, .28, yB], [.28, yB, .45, .6], [.45, .6, .62, yB], [.62, yB, W2 - xL, yT]] } }
        case '1': return { w: .4, t, segs: [[.2, yB, .2, yT], [.2, yT, .03, .78]] };
        case 'R': return { w, t, segs: [[xL, yB, xL, yT], [xL, yT, xR, yT], [xR, yT, xR, .5], [xL, .5, xR, .5], [xL + .1, .5, xR, yB]] };
      }
      return { w: .45, t, segs: [] }
    }
    return glyph;
  })();

  function rektorTex() {
    const c = cv(1024, 128), x = c.getContext('2d');
    x.clearRect(0, 0, 1024, 128); x.fillStyle = '#12306b'; x.strokeStyle = '#12306b'; x.lineWidth = 6; x.lineJoin = 'round';
    x.font = '900 112px "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.strokeText('REKTORAT', 512, 68); x.fillText('REKTORAT', 512, 68); return c;
  }
  function waterTex() {
    const N = 256, c = cv(N), x = c.getContext('2d'), r = rng(77);
    x.fillStyle = '#2f86b8'; x.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) { x.strokeStyle = r() < .5 ? 'rgba(255,255,255,.16)' : 'rgba(10,50,90,.18)'; x.lineWidth = 1 + r() * 2; const px = r() * N, py = r() * N, l = 10 + r() * 30; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + l / 2, py + 4 * (r() - .5), px + l, py); x.stroke(); x.beginPath(); x.moveTo(px - N, py); x.lineTo(px - N + l, py); x.stroke(); }
    return c;
  }

  G.makeTextures = function () {
    const white = cv(2); white.getContext('2d').fillStyle = '#fff'; white.getContext('2d').fillRect(0, 0, 2, 2);
    return {
      white: { c: white }, grass: { c: grass() }, asphalt: { c: asphaltCanvas(512, 31) }, pave: { c: pave() },
      concrete: { c: concrete() }, leaf1: { c: leaf(51, 0) }, leaf2: { c: leaf(52, 1) }, bark: { c: bark() },
      island: { c: island(), clamp: true }, sign: { c: signText(), clamp: true }, tower: { c: tower() }, office: { c: office() },
      roof: { c: roof() }, wall: { c: wall() }, board: { c: sign(), clamp: true }, flag: { c: flagTex(), clamp: true }, flag2: { c: flagTex2(), clamp: true }, logo: { c: logoTex(), clamp: true }, logoR: { c: logoTexR(), clamp: true }, ad: { c: adTex(), clamp: true },
      zebra: { c: zebra() }, rektor: { c: rektorTex(), clamp: true }, water: { c: waterTex() }, roadDual: { c: road(true) }, roadTwo: { c: road(false) }
    };
  };
})(window);