/* ================= 1. INISIALISASI WEBGL ================= */
const W = 736,
  H = 1104;
const cv = document.getElementById("c");
const gl = cv.getContext("webgl", { alpha: false, antialias: true, stencil: true });
gl.viewport(0, 0, cv.width, cv.height);
gl.enable(gl.BLEND);
gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

// Vertex shader
const vsSrc = `attribute vec2 p; uniform mat3 m; uniform vec2 r;
void main(){ vec3 q = m*vec3(p,1.0);
  gl_Position = vec4(q.x/r.x*2.0-1.0, 1.0-q.y/r.y*2.0, 0.0, 1.0); }`;

// Fragment shader
const fsSrc = `precision mediump float; uniform vec4 c;
void main(){ gl_FragColor = c; }`;
function shader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
    throw gl.getShaderInfoLog(s);
  return s;
}
const prog = gl.createProgram();
gl.attachShader(prog, shader(gl.VERTEX_SHADER, vsSrc));
gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fsSrc));
gl.linkProgram(prog);
gl.useProgram(prog);
const aP = gl.getAttribLocation(prog, "p");
const uM = gl.getUniformLocation(prog, "m"),
  uR = gl.getUniformLocation(prog, "r"),
  uC = gl.getUniformLocation(prog, "c");
gl.uniform2f(uR, W, H);

/* ================= 2. TRANSFORMASI GEOMETRI =================
   Matriks 2D affine disimpan sebagai [a, b, c, d, tx, ty]. */
const I = [1, 0, 0, 1, 0, 0];
const T = (x, y) => [1, 0, 0, 1, x, y];
const R = (a) => [
  Math.cos(a),
  Math.sin(a),
  -Math.sin(a),
  Math.cos(a),
  0,
  0,
];
const S = (x, y) => [x, 0, 0, y, 0, 0];
// Perkalian matriks: hasilnya menerapkan n dulu, lalu m
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
// Terapkan transformasi m terhadap titik pivot (px, py)
const about = (px, py, m) => mul(T(px, py), mul(m, T(-px, -py)));
const sin = Math.sin,
  cos = Math.cos;

/* ================= 3. PRIMITIF GRAFIS ================= */
// Pseudo-random deterministik (hasil selalu sama untuk seed yang sama)
const rnd = (s) => {
  s = sin(s * 127.1) * 43758.5;
  return s - Math.floor(s);
};

function rect(x, y, w, h) {
  return [x, y, x + w, y, x, y + h, x + w, y, x + w, y + h, x, y + h];
}

// Bentuk organik: elips yang tepinya diganggu gelombang sinus (j = tingkat keriput)
function blob(cx, cy, rx, ry, j = 0.1, s = 1, ang = 0, n = 40) {
  const P = (i) => {
    const a = ((i % n) / n) * 6.2832,
      k =
        1 +
        j *
          1.2 *
          (sin(3 * a + s * 1.7) * 0.6 + sin(5 * a + s * 2.9) * 0.4);
    const px = cos(a) * rx * k,
      py = sin(a) * ry * k;
    return [
      cx + px * cos(ang) - py * sin(ang),
      cy + px * sin(ang) + py * cos(ang),
    ];
  };
  const v = [];
  for (let i = 0; i < n; i++) v.push(cx, cy, ...P(i), ...P(i + 1));
  return v;
}

// Segmen garis dengan lebar berbeda di tiap ujung (w0 -> w1), ujungnya dibulatkan
function seg(x0, y0, x1, y1, w0, w1) {
  const a = Math.atan2(y1 - y0, x1 - x0) + 1.5708,
    dx = cos(a),
    dy = sin(a);
  const A = [x0 + (dx * w0) / 2, y0 + (dy * w0) / 2],
    B = [x0 - (dx * w0) / 2, y0 - (dy * w0) / 2],
    C = [x1 + (dx * w1) / 2, y1 + (dy * w1) / 2],
    D = [x1 - (dx * w1) / 2, y1 - (dy * w1) / 2];
  return [
    ...A,
    ...B,
    ...C,
    ...C,
    ...B,
    ...D,
    ...blob(x0, y0, w0 / 2, w0 / 2, 0, 1, 0, 14),
    ...blob(x1, y1, w1 / 2, w1 / 2, 0, 1, 0, 14),
  ];
}

/* ================= 4. DAFTAR OBJEK (LAYER) =================
   Urutan `items` = urutan gambar (painter's algorithm): yang ditambah belakangan tampil di depan. */
const items = [];
function hex(h) {
  return [
    parseInt(h.substr(1, 2), 16) / 255,
    parseInt(h.substr(3, 2), 16) / 255,
    parseInt(h.substr(5, 2), 16) / 255,
  ];
}
// Tambah objek
function add(v, color, anim) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  items.push({ buf, n: v.length / 2, c: hex(color), anim });
}
// Clipping stencil
function clipBegin(v, anim) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  items.push({ buf, n: v.length / 2, c: [1, 1, 1], anim, clip: 1 });
}
function clipEnd() { items.push({ clip: 2 }); }
// Sebaran blob acak di area elips (untuk tekstur koral)
function cluster(cx, cy, rx, ry, n, r0, r1, cols, s, an) {
  for (let i = 0; i < n; i++) {
    const a = rnd(s + i) * 6.283,
      d = Math.sqrt(rnd(s + i + 50)),
      r = r0 + rnd(s + i + 99) * (r1 - r0);
    add(
      blob(
        cx + cos(a) * rx * d,
        cy + sin(a) * ry * d,
        r,
        r * 0.85,
        0.22,
        s + i,
      ),
      cols[i % cols.length],
      an,
    );
  }
}
// Pohon bercabang rekursif (d = kedalaman sisa)
function tree(x, y, a, l, w, d, s, c, an) {
  const x2 = x + cos(a) * l,
    y2 = y + sin(a) * l;
  add(seg(x, y, x2, y2, w, w * 0.75), c, an);
  if (d > 0) {
    tree(
      x2,
      y2,
      a - 0.35 - rnd(s + d) * 0.3,
      l * 0.78,
      w * 0.75,
      d - 1,
      s + 1,
      c,
      an,
    );
    tree(
      x2,
      y2,
      a + 0.35 + rnd(s + d + 7) * 0.3,
      l * 0.78,
      w * 0.75,
      d - 1,
      s + 2,
      c,
      an,
    );
  }
}
// Bunga: n kelopak melingkar + inti di tengah (a0 = sudut awal)
function flower(cx, cy, n, len, wid, cols, ctr, cr, s, an, a0 = 0) {
  for (let i = 0; i < n; i++) {
    const g = a0 + (i / n) * 6.2832;
    add(
      blob(
        cx + cos(g) * len * 0.5,
        cy + sin(g) * len * 0.5,
        len * 0.5,
        wid * 0.5,
        0.08,
        s + i,
        g,
      ),
      cols[i % cols.length],
      an,
    );
  }
  if (cr) add(blob(cx, cy, cr, cr * 0.8, 0.1, s), ctr, an);
}

// Animasi: bergoyang (rotasi) dan berdenyut (skala + rotasi) terhadap titik pivot
const sway = (px, py, amp, sp, ph) => (t) =>
  about(px, py, R(amp * sin(t * sp + ph)));
const pulse = (px, py, amp, sp, ph) => (t) =>
  about(
    px,
    py,
    mul(
      R(amp * sin(t * sp * 0.6 + ph)),
      S(1 + amp * sin(t * sp + ph), 1 + amp * sin(t * sp + ph)),
    ),
  );

/* ---------- 4a. Latar laut ---------- */
add(rect(0, 0, W, H), "#1d4fb0");
[
  [560, 40, 230, 70, "#4a88d6"],
  [420, 20, 140, 45, "#5b98dc"],
  [660, 190, 120, 60, "#2f6cc4"],
  [560, 330, 180, 60, "#1a3f9c"],
  [470, 410, 100, 60, "#123080"],
  [690, 430, 90, 80, "#152f86"],
  [300, 250, 60, 120, "#123a7a"],
  [20, 110, 70, 120, "#0f4a3a"],
].forEach(([x, y, rx, ry, c], i) =>
  add(blob(x, y, rx, ry, 0.25, i + 3), c),
);
[
  [60, 640, 120, 260, "#0f3550"],
  [300, 800, 230, 90, "#123a4a"],
  [100, 880, 140, 80, "#1b4a3c"],
  [350, 690, 60, 60, "#0e2c48"],
  [110, 990, 120, 90, "#1a2a4a"],
  [540, 670, 110, 40, "#0e3a5a"],
  [30, 940, 60, 40, "#6a5a8a"],
  [110, 830, 80, 30, "#3a4a2a"],
].forEach(([x, y, rx, ry, c], i) =>
  add(blob(x, y, rx, ry, 0.25, i + 20), c),
);

/* ---------- 4b. Koral kiri atas ---------- */
cluster(60,40,75,45,8,20,42,['#e88ab8','#d96aa0','#f0a0c8'],1);
cluster(60,40,70,40,9,8,18,['#f7b6d4','#c8508a'],160);
cluster(190,75,95,60,12,25,50,['#f5a81e','#f7bd3c','#f29a10'],2);
cluster(190,70,90,55,16,9,22,['#f9cc55','#e88a10','#fbd870'],120);

cluster(150, 180, 65, 50, 14, 14, 30, ['#f5a81e', '#f9cc55', '#f29a10', '#e88a10'], 300);
cluster(100,  140, 50, 45, 10, 12, 24, ['#e88ab8', '#f0a0c8', '#d96aa0', '#f7b6d4'], 320);
cluster(150, 140, 60, 35, 12, 10, 26, ['#e88ab8','#d96aa0','#f0a0c8'], 340);
cluster(180, 230, 55, 45, 10, 15, 28, ['#e88ab8','#d96aa0','#f0a0c8'], 360);
cluster(90,  220, 45, 45, 10, 12, 25, ['#f0a020', '#ee8a18'], 380);

cluster(45,  150, 40, 35, 8,  10, 20, ['#e88ab8', '#f0a0c8', '#f7b6d4'], 410);
cluster(100, 180, 50, 40, 10, 12, 22, ['#f5a81e', '#f7bd3c', '#f9cc55'], 430);
cluster(170, 200, 45, 40, 8,  10, 20, ['#e88a10', '#f29a10'], 450);

cluster(275,185,45,30,6,10,20,['#f5a81e','#f9cc55'],77);

cluster(50,220,55,80,9,18,35,['#f0a020','#ee8a18','#f8b830'],3);
cluster(50,220,50,75,12,8,18,['#f9c04a','#e2780f'],140);

// Koral bercabang
const swTree = sway(260, 310, 0.035, 1.2, 0.5);
tree(150,350,4.5,75,24,3,4,'#f0dc90', swTree);
tree(200,300,-1.5,60,20,3,9,'#f3e4a0', swTree);
tree(3,320,-1.9,45,17,2,14,'#efe0a0', swTree);
tree(370,370,-1.7,50,18,2,20,'#f3e4a0', swTree);
tree(310,300,-1.2,55,19,2,25,'#f0dc90', swTree);

/* ---------- 4c. Rumput laut kiri ---------- */
const swL = sway(90, 580, 0.05, 1.1, 0);
for (let i = 0; i < 9; i++) {
  const y = 545 - i * 30,
    x = 85 + i * 5;
  add(
    blob(x - 24, y, 30, 9, 0.1, i, -0.5),
    i % 2 ? "#7aa84c" : "#5f9a48",
    swL,
  );
  add(
    blob(x + 24, y - 8, 30, 9, 0.1, i + 30, 0.5),
    i % 2 ? "#8db858" : "#2d8a6c",
    swL,
  );
}
add(blob(35, 470, 38, 100, 0.15, 7, 0.15), "#2a7a62", swL);
add(blob(60, 520, 30, 70, 0.15, 8, 0.3), "#3f9a72", swL);
for (let i = 0; i < 8; i++) {
  const y = 520 - i * 34,
    x = 70 + i * 7;
  add(blob(x - 30, y - 14, 34, 10, 0.1, i + 60, -0.9), "#9cc35a", swL);
  add(blob(x + 30, y - 20, 34, 10, 0.1, i + 70, -2.2), "#7fae4c", swL);
}

/* ---------- 4d. Koral bulat tengah & kiri ---------- */
add(blob(250, 375, 118, 90, 0.1, 5), "#d93d8c");
cluster(250, 375, 105, 78, 18, 22, 46, ["#e4609f", "#c62f7c", "#ee78b0", "#d6408c"],5,);
cluster(215, 345, 60, 45, 10, 12, 26, ["#f08ac0", "#f7a6d0"], 200);
cluster(270, 415, 80, 30, 8, 12, 26, ["#a01f60", "#b82a70"], 220);
add(blob(145, 500, 58, 50, 0.1, 6), "#c4286e");
cluster(
  145,
  500,
  45,
  40,
  7,
  16,
  30,
  ["#d8407f", "#a81f5c", "#e46098"],
  40,
);
add(blob(325, 490, 98, 46, 0.1, 8), "#8c3c92");
cluster(
  325,
  490,
  85,
  36,
  10,
  18,
  34,
  ["#a04ca4", "#7a3080", "#b86cb8"],
  60,
);
cluster(300, 470, 70, 25, 8, 10, 22, ["#b878bc", "#c88cc8"], 260);
cluster(340, 512, 80, 22, 7, 10, 20, ["#5e2470"], 280);

cluster(
  400,
  340,
  65,
  45,
  12,
  14,
  28,
  ["#f5a81e", "#f29a10", "#f7bd3c", "#e88a10"],
  400,
);
cluster(
  440,
  390,
  55,
  38,
  10,
  12,
  25,
  ["#a04ca4", "#b86cb8", "#c88cc8"],
  450,
);

add(blob(90, 690, 108, 118, 0.1, 9), "#b82a62");
cluster(
  90,
  690,
  95,
  105,
  16,
  22,
  46,
  ["#e0508f", "#8f1f50", "#f06aa8", "#c4306a"],
  80,
);
cluster(90, 650, 70, 60, 10, 10, 24, ["#ee6aa8", "#f47cb6"], 240);
add(blob(390, 590, 30, 25, 0.15, 10), "#a5307a");

/* ---------- 4e. Koral pucat tengah ---------- */
add(blob(470, 525, 75, 38, 0.1, 11), "#9fbfd8");
tree(440, 525, -1.9, 55, 19, 2, 21, "#f0e6b8");
tree(475, 520, -1.5, 60, 19, 2, 25, "#f3ecc4");
tree(505, 520, -1.0, 55, 19, 2, 29, "#efe4b0");
add(blob(440, 545, 40, 25, 0.15, 12), "#b7cfe0");

/* ---------- 4f. Koral pink kanan (bergoyang) ---------- */
const swR = sway(700, 700, 0.035, 0.9, 1.5);
add(blob(700, 650, 62, 72, 0.12, 13), "#e96e9e", swR);
tree(690, 705, -1.9, 110, 42, 3, 31, "#f08cb8", swR);
tree(715, 695, -1.6, 120, 42, 3, 37, "#f39ac2", swR);
tree(660, 725, -2.3, 90, 36, 3, 43, "#e878a8", swR);
tree(730, 700, -1.3, 80, 34, 2, 49, "#f4a4c8", swR);

/* ---------- 4g. Koral teal & tanaman hijau kanan ---------- */
add(blob(668, 745, 54, 52, 0.1, 14), "#8ac6c6");
cluster(668, 745, 40, 40, 6, 12, 22, ["#6fb0b6", "#a4d6d0"], 90);
for (let i = 0; i < 10; i++) {
  const g = (i / 10) * 6.283;
  add(
    blob(668 + cos(g) * 32, 745 + sin(g) * 32, 5, 8, 0.1, i, g),
    "#e8e0a0",
  );
}
for (let i = 0; i < 8; i++) {
  const g = (i / 8) * 6.283 + 0.4;
  add(
    blob(668 + cos(g) * 16, 745 + sin(g) * 16, 4, 6, 0.1, i + 5, g),
    "#e8e0a0",
  );
}
add(blob(668, 745, 6, 6, 0, 1), "#f2e9a8");
const swG = sway(690, 940, 0.05, 1.3, 0.7);
tree(690, 940, -1.6, 75, 16, 2, 51, "#9fd05e", swG);
tree(655, 900, -1.9, 55, 14, 2, 55, "#7ab04a", swG);
tree(725, 930, -1.3, 50, 12, 2, 59, "#8fc250", swG);
for (let i = 0; i < 6; i++) {
  add(
    blob(680 + i * 4, 930 - i * 20, 16, 7, 0.1, i + 90, -1.0 - i * 0.15),
    "#a4d05a",
    swG,
  );
  add(
    blob(677 - i * 3, 925 - i * 22, 16, 7, 0.1, i + 95, -2.2),
    "#8fc250",
    swG,
  );
}

/* ---------- 4h. Anemon oranye ---------- */
const pAn = pulse(500, 860, 0.035, 1.6, 0);
flower(
  500,
  865,
  26,
  175,
  25,
  ["#f08a5a", "#f6a070", "#e8734a"],
  "#f5a020",
  0,
  70,
  pAn,
  -1.5,
);
flower(
  500,
  865,
  20,
  115,
  24,
  ["#f9b23a", "#f7a030"],
  "#f5a020",
  62,
  90,
  pAn,
  0.2,
);

/* ================= 4i. IKAN BADUT ================= */
const K = "#141c33",
  ORG = "#f26a14";

// Gelembung (mpx, mpy = posisi mulut di koordinat ikan)
function bubbles(body, s, ph, n, mpx = 148, mpy = 8) {
  for (let i = 0; i < n; i++) {
    const sp = 0.09 + rnd(i + ph) * 0.05,
      off = i / n,
      sz = (3 + rnd(i + ph * 3) * 3) * (0.7 + s * 0.6);
    // hl = 1 -> kilau putih kecil di dalam gelembung
    const mk = (t, hl) => {
      const p = (t * sp + off) % 1,   
        q = body(t - p / sp);        
      const mx = q[0] * mpx + q[2] * mpy + q[4],
        my = q[1] * mpx + q[3] * mpy + q[5];
      const r = sz * (1 + p * 1.5);   
      let m = mul(
        T(
          mx + p * 30 * s + 14 * p * sin(p * 9 + i),
          my - p * 230 * (0.7 + s * 0.3),
        ),
        S(r, r),
      );
      if (hl) m = mul(m, mul(T(-0.35, -0.35), S(0.3, 0.3)));
      m[6] = (hl ? 0.9 : 0.45) * (1 - p) * Math.min(1, p * 8);  
      return m;
    };
    add(blob(0, 0, 1, 1, 0, 1, 0, 16), "#d8ecff", (t) => mk(t, 0));
    add(blob(0, 0, 1, 1, 0, 1, 0, 10), "#ffffff", (t) => mk(t, 1));
  }
}

/* ================ GEOMETRI IKAN BADUT ================== */
function makeClownfishGeometry() {
  // Kurva Catmull-Rom: melewati semua titik kontrol (2D [x,y] atau 3D [x,y,lebar])
  function catmull(P, seg = 10) {
    const n = P.length, out = [], dim = P[0].length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = P[Math.max(i - 1, 0)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(i + 2, n - 1)];
      for (let k = 0; k < seg; k++) {
        const t = k / seg, t2 = t * t, t3 = t2 * t, pt = [];
        for (let d = 0; d < dim; d++)
          pt.push(0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t +
            (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 +
            (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3));
        out.push(pt);
      }
    }
    out.push(P[n - 1].slice());
    return out;
  }
  // Gabung beberapa kurva jadi satu 
  function path(...pieces) {
    const res = [];
    for (const piece of pieces)
      for (const p of catmull(piece)) {
        const last = res[res.length - 1];
        if (last && Math.abs(last[0] - p[0]) < 1e-6 && Math.abs(last[1] - p[1]) < 1e-6) continue;
        res.push([p[0], p[1]]);
      }
    return res;
  }
  const signedArea = (pts) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a / 2;
  };
  const cross3 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTriangle = (p, a, b, c) => {
    const d1 = cross3(a, b, p), d2 = cross3(b, c, p), d3 = cross3(c, a, p), e = 1e-6;
    return d1 > e && d2 > e && d3 > e;
  };
  // Ear clipping
  function earClip(pts) {
    let idx = pts.map((_, i) => i);
    if (signedArea(pts) < 0) idx.reverse();
    const out = [];
    const pushTri = (a, b, c) => out.push(a[0], a[1], b[0], b[1], c[0], c[1]);
    let safety = 0;
    while (idx.length > 3 && safety++ < 20000) {
      let found = false;
      for (let i = 0; i < idx.length; i++) {
        const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
        const a = pts[ia], b = pts[ib], c = pts[ic];
        if (cross3(a, b, c) <= 1e-9) continue;               
        let blocked = false;
        for (const j of idx) {
          if (j === ia || j === ib || j === ic) continue;
          if (inTriangle(pts[j], a, b, c)) { blocked = true; break; }
        }
        if (blocked) continue;
        pushTri(a, b, c);
        idx.splice(i, 1);
        found = true;
        break;
      }
      if (!found) idx.splice(0, 1);                    
    }
    if (idx.length === 3) pushTri(pts[idx[0]], pts[idx[1]], pts[idx[2]]);
    return new Float32Array(out);
  }

  function ribbon(ctrl, side = 1, seg = 10) {
    const pts = catmull(ctrl, seg), L = [], Rr = [];
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[Math.max(i - 1, 0)], p1 = pts[Math.min(i + 1, pts.length - 1)];
      let dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      const nx = dy, ny = -dx, w = Math.max(pts[i][2], 0);
      if (side === 0) {
        L.push([pts[i][0] + nx * w / 2, pts[i][1] + ny * w / 2]);
        Rr.push([pts[i][0] - nx * w / 2, pts[i][1] - ny * w / 2]);
      } else {
        L.push([pts[i][0], pts[i][1]]);
        Rr.push([pts[i][0] + nx * w * side, pts[i][1] + ny * w * side]);
      }
    }
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      out.push(...L[i], ...Rr[i], ...L[i + 1]);
      out.push(...Rr[i], ...Rr[i + 1], ...L[i + 1]);
    }
    return new Float32Array(out);
  }
  const thickLine = (pts, w) => ribbon(pts.map((p) => [p[0], p[1], w]), 0, 6);
  function ellipse(cx, cy, rx, ry, n = 64) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      out.push(cx, cy, cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry, cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry);
    }
    return new Float32Array(out);
  }
  function merge(...arrs) {
    const o = new Float32Array(arrs.reduce((sum, a) => sum + a.length, 0));
    let off = 0;
    for (const a of arrs) { o.set(a, off); off += a.length; }
    return o;
  }

  /* ---------- badan ---------- */
  const bodyMain = [
    [900, 370], [830, 330], [780, 295], [720, 262], [650, 238], [600, 222], [540, 208], [450, 202], [380, 207],
    [305, 222], [250, 245], [207, 278], [152, 326], [102, 386], [62, 443], [36, 492], [26, 530], [30, 568],
    [50, 601], [82, 632], [118, 656], [176, 702], [232, 742], [290, 765], [340, 780], [390, 790], [440, 795],
    [520, 797], [580, 790], [640, 775], [700, 755], [760, 725], [820, 685], [870, 640], [915, 585], [935, 562],
  ];
  const pedunkelArc = [[902, 372, 22], [920, 398, 18], [930, 435, 16], [933, 480, 15], [931, 525, 14], [922, 562, 12]];
  const bodyOutline = path(bodyMain, pedunkelArc.map((p) => [p[0], p[1]]).reverse());

  // Garis batas antar belang: [x, y, lebarHitam]
  const b1 = [[190, 245, 0], [215, 290, 0], [240, 332, 3], [262, 395, 8], [280, 465, 12], [290, 535, 15], [292, 600, 14], [280, 665, 10], [258, 715, 6], [232, 742, 2], [215, 765, 0]];
  const b2 = [[295, 205, 0], [300, 218, 0], [326, 250, 5], [364, 305, 11], [396, 375, 15], [412, 450, 17], [414, 530, 17], [406, 610, 15], [391, 690, 12], [366, 750, 8], [340, 782, 2], [332, 800, 0]];
  const b3 = [[530, 180, 0], [533, 205, 4], [546, 260, 9], [560, 330, 11], [574, 420, 11], [582, 485, 10], [586, 560, 10], [575, 640, 10], [550, 705, 9], [522, 760, 7], [495, 800, 4], [488, 815, 0]];
  const b4 = [[650, 215, 0], [652, 225, 5], [657, 285, 11], [667, 360, 14], [676, 440, 16], [680, 520, 16], [676, 600, 15], [665, 680, 13], [650, 745, 10], [634, 795, 5], [630, 810, 0]];
  const b5 = [[795, 285, 0], [800, 300, 6], [811, 340, 12], [828, 410, 17], [843, 480, 20], [847, 540, 19], [838, 600, 17], [818, 660, 13], [792, 705, 9], [770, 735, 4], [755, 755, 0]];
  const xy = (c) => c.map((p) => [p[0], p[1]]);
  const curveXY = (c) => catmull(xy(c)).map((p) => [p[0], p[1]]);
  const headPoly = [...curveXY(b1), [-100, 800], [-100, 200]];
  const bandBPoly = [...curveXY(b2), ...curveXY(b3).reverse()];
  const bandDPoly = [...curveXY(b4), ...curveXY(b5).reverse()];

  /* ---------- sirip punggung ---------- */
  const dorsalPath = path(
    [[392, 250], [390, 205], [390, 175], [402, 127], [432, 82], [484, 46], [542, 28], [600, 44], [640, 74], [665, 106]],
    [[665, 106], [700, 96], [758, 104], [808, 124], [840, 160], [858, 215], [858, 268], [842, 308], [822, 331]],
    [[822, 331], [760, 305], [600, 270], [395, 250]],
  );
  const dorsalRays = [
    [[440, 205], [470, 120], [497, 40]], [[505, 210], [528, 120], [548, 30]], [[562, 215], [585, 130], [604, 40]],
    [[612, 235], [640, 160], [662, 98]], [[668, 255], [690, 180], [716, 100]], [[708, 275], [742, 190], [772, 108]],
    [[748, 298], [790, 220], [816, 132]], [[790, 322], [826, 250], [854, 185]],
  ];
  /* ---------- sirip perut ---------- */
  const pelvicPath = path(
    [[336, 765], [338, 800], [352, 850], [376, 895], [404, 920], [432, 926], [465, 905], [482, 860], [480, 800], [478, 770]],
    [[478, 770], [400, 755], [330, 765]],
  );
  const pelvicRays = [[[360, 780], [368, 840], [388, 905]], [[405, 785], [415, 850], [432, 918]], [[445, 790], [455, 850], [470, 895]]];
  /* ---------- sirip bawah kanan (anal) ---------- */
  const analPath = path(
    [[830, 650], [870, 660], [888, 700], [890, 742], [872, 776], [838, 806], [790, 824], [740, 834], [700, 829], [655, 808], [612, 790], [598, 776]],
    [[598, 776], [640, 755], [700, 735], [760, 700], [830, 650]],
  );
  const analRays = [
    [[790, 700], [730, 760], [655, 795]], [[812, 690], [770, 770], [705, 820]], [[832, 685], [800, 775], [748, 830]],
    [[850, 690], [835, 770], [800, 815]], [[870, 700], [865, 765], [845, 792]],
  ];
  /* ---------- ekor ---------- */
  const tailPath = path(
    [[880, 368], [920, 372], [1000, 343], [1070, 306], [1140, 277], [1200, 274], [1240, 280], [1268, 313], [1276, 380], [1277, 470], [1266, 570], [1234, 622], [1200, 636], [1165, 636]],
    [[1165, 636], [1080, 612], [1000, 590], [940, 556], [880, 554]],
    [[880, 556], [880, 368]],
  );
  const tailCapEdge = [[1178, 278, 0], [1200, 298, 0], [1218, 325, 0], [1226, 360, 0], [1226, 450, 0], [1226, 560, 0], [1218, 598, 0], [1200, 636, 0]];
  const tailCapPoly = [...curveXY(tailCapEdge), [1400, 700], [1400, 200]];
  const tailRays = [
    [[940, 395], [1050, 365], [1165, 318]], [[945, 430], [1070, 415], [1190, 378]], [[945, 470], [1080, 455], [1195, 435]],
    [[945, 510], [1080, 497], [1195, 492]], [[948, 540], [1080, 535], [1195, 548]], [[950, 556], [1090, 570], [1190, 575]],
  ];
  /* ---------- sirip dada & mulut ---------- */
  const pectOuter = path(
    [[460, 516], [500, 500], [545, 488], [580, 485], [608, 503], [622, 545], [620, 590], [608, 630], [590, 664], [548, 684], [500, 668], [462, 645]],
    [[462, 645], [480, 580], [460, 516]],
  );
  const pectInner = path(
    [[452, 518], [500, 507], [545, 497], [576, 495], [596, 510], [607, 545], [605, 588], [592, 622], [568, 645], [535, 654], [500, 648], [452, 642]],
    [[452, 642], [440, 580], [452, 518]],
  );
  const mouthPoly = path(
    [[66, 604], [92, 604], [120, 597], [150, 583]],
    [[150, 583], [140, 603], [118, 620], [96, 630], [83, 633]],
    [[83, 633], [66, 604]],
  );

  const RAY_W = 4;
  const rays = (list) => merge(...list.map((r) => thickLine(catmull(r, 8), RAY_W)));
  const thin = (c, f) => c.map((p) => [p[0], p[1], p[2] * f]);
  const eyeOf = (x, y, rx, ry) => ({
    x, y,
    ring: ellipse(x, y, rx + 6, ry + 6, 48),
    white: ellipse(x, y, rx, ry, 48),
    pupil: ellipse(x - 6, y + 10, rx * 0.52, ry * 0.55, 40),
    shine: ellipse(x - 6 - rx * 0.14, y + 10 - ry * 0.2, rx * 0.17, rx * 0.17, 20),
  });
  const eyes = [eyeOf(190, 452, 54, 58)];
  // Area belang putih
  const whiteAPoly = [...curveXY(b1), ...curveXY(b2).reverse()];
  const whiteCPoly = [...curveXY(b3), ...curveXY(b4).reverse()];
  const whiteEPoly = [...curveXY(b5), [1000, 800], [1000, 200]];
  return {
    eyes,
    whiteA: earClip(whiteAPoly), whiteC: earClip(whiteCPoly), whiteE: earClip(whiteEPoly),
    bellyShade: ellipse(500, 860, 480, 150), topShade: ellipse(520, 195, 360, 42),
    body: earClip(bodyOutline),
    bodyEdge: ribbon(bodyOutline.map((p) => [p[0], p[1], 5]).concat([[bodyOutline[0][0], bodyOutline[0][1], 5]]), 0, 1),
    stripes: merge(ribbon(thin(b1, 0.5), +1), ribbon(thin(b2, 0.5), +1), ribbon(thin(b3, 0.5), +1), ribbon(thin(b4, 0.5), +1), ribbon(thin(b5, 0.5), -1)),
    baseArc: ribbon(thin(pedunkelArc, 0.5), +1),
    dorsal: earClip(dorsalPath), pelvic: earClip(pelvicPath), anal: earClip(analPath),
    tail: earClip(tailPath), tailCap: earClip(tailCapPoly),
    dorsalRays: rays(dorsalRays), pelvicRays: rays(pelvicRays), analRays: rays(analRays), tailRays: rays(tailRays),
    dorsalShade1: ellipse(520, 240, 135, 108), dorsalShade2: ellipse(735, 305, 125, 115),
    pelvicShade: ellipse(410, 790, 90, 58), analShade: ellipse(765, 690, 115, 78),
    pectOuter: earClip(pectOuter), pectInner: earClip(pectInner), mouth: earClip(mouthPoly),
  };
}
const FG = makeClownfishGeometry();      

/* =============IKAN BADUT============= */
const FISH_FILL = "#e45906", FISH_FIN = "#ea660d", FISH_SHADE = "#c04713", FISH_HI = "#ee6f14",
  FISH_CREAM = "#f2e0c8", FISH_NAVY = "#172446", FISH_WHITE = "#ffffff", FISH_PUPIL = "#141414";

// x, y = posisi; s = ukuran; ang = sudut; ph = fase animasi; flipX = arah hadap
function fish(x, y, s, ang, ph, flipX = 1) {
  const k = 0.31, cxF = 650, cyF = 500;                    // k = skala gambar -> dunia; (cxF, cyF) = pusat ikan
  const glideAmp = 55, glideSp = 0.35;                      
  const glide = (t) => glideAmp * sin(t * glideSp + ph);
  // Matriks badan
  const body = (t) =>
    mul(
      T(x + 12 * sin(t * 0.7 + ph), y + 8 * sin(t * 1.2 + ph)),
      mul(R(ang + 0.04 * sin(t * 1.1 + ph)),
        mul(T(glide(t), 0), mul(S(-k * s * flipX, k * s), T(-cxF, -cyF)))),
    );
  // Bagian yang berayun
  const part = (px, py, amp, sp, off, bias = 0) => (t) =>
    mul(body(t), about(px, py, R(Math.sin(t * sp + ph + off) * amp + bias)));
  const tailM = part(900, 465, 0.11, 3.2, 0);
  const dorsalM = part(610, 250, 0.035, 3.2, 0.8);
  const pelvicM = part(405, 775, 0.07, 3.2, 1.6);
  const analM = part(820, 665, 0.06, 3.2, 2.3);
  const pectM = part(470, 582, 0.14, 6.0, 0, -0.04);

  // Sirip
  const drawFin = (verts, m, off, shades, raysV) => {
    add(verts, FISH_NAVY, (t) => mul(m(t), T(off[0] * 0.5, off[1] * 0.5)));
    add(verts, FISH_FIN, m);
    clipBegin(verts, m);
    shades.forEach((sh) => add(sh, FISH_SHADE, m));
    add(raysV, FISH_SHADE, m);
    clipEnd();
  };
  drawFin(FG.dorsal, dorsalM, [12, -14], [FG.dorsalShade1, FG.dorsalShade2], FG.dorsalRays);
  drawFin(FG.pelvic, pelvicM, [30, 12], [FG.pelvicShade], FG.pelvicRays);
  drawFin(FG.anal, analM, [2, 20], [FG.analShade], FG.analRays);

  // Ekor
  add(FG.tail, FISH_NAVY, (t) => mul(tailM(t), about(900, 465, S(1.035, 1.05))));
  add(FG.tail, FISH_FIN, tailM);
  clipBegin(FG.tail, tailM);
  add(FG.tailRays, FISH_SHADE, tailM);
  add(FG.tailCap, FISH_NAVY, tailM);
  clipEnd();

  // Badan
  clipBegin(FG.body, body);
  add(FG.body, FISH_FILL, body);
  add(FG.bellyShade, FISH_SHADE, body);
  add(FG.topShade, FISH_HI, body);
  add(FG.whiteA, FISH_CREAM, body);
  add(FG.whiteC, FISH_CREAM, body);
  add(FG.whiteE, FISH_CREAM, body);
  clipEnd();
  add(FG.bodyEdge, FISH_SHADE, body);
  add(FG.baseArc, FISH_SHADE, body);
  add(FG.mouth, FISH_NAVY, body);

  // Mata
  const blink = (t) => { const p = (t + ph * 1.3) % 3.4; return p < 0.2 ? 1 - sin((p / 0.2) * Math.PI) * 0.93 : 1; };
  FG.eyes.forEach((e) => {
    const eyeM = (t) => mul(body(t), about(e.x, e.y, S(1, blink(t))));
    const pupilM = (t) => mul(eyeM(t), T(sin(t * 0.8 + ph) * 6, Math.cos(t * 0.55 + ph) * 3));
    add(e.ring, FISH_SHADE, eyeM);
    add(e.white, FISH_WHITE, eyeM);
    add(e.pupil, FISH_PUPIL, pupilM);
    add(e.shine, FISH_WHITE, pupilM);
  });

  // Sirip dada di paling depan
  add(FG.pectOuter, FISH_NAVY, pectM);
  add(FG.pectInner, FISH_FIN, (t) => mul(pectM(t), T(-16, 0)));

  bubbles(body, s, ph, 4, 70, 612);                         // gelembung keluar dari mulut
}

// fish(x, y, ukuran, sudut, fase, arah) 
fish(240, 195, 0.45, 0.08, 1.3, -1);
fish(565, 90, 0.48, -0.05, 2.6, 1);
fish(520, 370, 0.62, -0.12, 0.5, 1);
fish(268, 612, 0.86, -0.1, 0, 1);

/* ---------- 4i-b. Bintang laut ---------- */
function starfish(cx, cy, r, ang, ph) {
  // Badan
  const body = (t) =>
    about(cx, cy, mul(R(0.1 * sin(t * 0.9 + ph)), S(1 + 0.03 * sin(t * 1.6 + ph), 1 + 0.03 * sin(t * 1.6 + ph))));
  // Lengan berayun  
  const armAnim = (i) => (t) => mul(body(t), about(cx, cy, R(0.09 * sin(t * 2.0 + ph + i * 1.3))));
  const tip = (i) => [cx + cos(ang + (i / 5) * 6.2832) * r, cy + sin(ang + (i / 5) * 6.2832) * r];

  for (let i = 0; i < 5; i++) {                       // 1) kontur oranye tua
    const [x1, y1] = tip(i);
    add(seg(cx, cy, x1, y1, r * 0.7, r * 0.2), "#e07a12", armAnim(i));
  }
  for (let i = 0; i < 5; i++) {                       // 2) lengan utama oranye
    const [x1, y1] = tip(i);
    add(seg(cx, cy, x1, y1, r * 0.6, r * 0.13), "#f7a823", armAnim(i));
  }
  add(blob(cx, cy, r * 0.46, r * 0.46, 0.05, ph + 3), "#f7a823", body);   

  for (let i = 0; i < 5; i++) {                       // 3) bintik terang di sepanjang lengan
    const [x1, y1] = tip(i);
    [[0.42, 0.11], [0.64, 0.085], [0.82, 0.06]].forEach(([f, sz], k) =>
      add(blob(cx + (x1 - cx) * f, cy + (y1 - cy) * f, r * sz, r * sz, 0.1, ph + i * 3 + k, 0, 14), "#fcd47a", armAnim(i)));
  }
  [[-0.32, -0.32], [0.34, -0.3], [0.05, 0.36], [-0.3, 0.18]].forEach(([dx, dy], k) =>
    add(blob(cx + dx * r, cy + dy * r, r * 0.06, r * 0.06, 0.1, ph + 20 + k, 0, 14), "#fcd47a", body));

  // 4) mata kartun 
  [[-0.2, -0.04], [0.2, -0.08]].forEach(([dx, dy], k) => {
    const ex = cx + dx * r, ey = cy + dy * r;
    add(blob(ex, ey, r * 0.2, r * 0.22, 0.02, ph + 30 + k, 0, 24), "#ffffff", body);
    add(blob(ex - r * 0.02, ey + r * 0.05, r * 0.11, r * 0.13, 0.02, ph + 33 + k, 0, 20), "#141414", body);
    add(blob(ex - r * 0.05, ey + r * 0.0, r * 0.035, r * 0.035, 0, 1, 0, 10), "#ffffff", body);
  });
}
starfish(72, 872, 56, -1.3, 0.5);

/* ---------- 4j. Bunga latar depan ---------- */
flower(
  228,
  1025,
  15,
  175,
  44,
  ["#f487b8", "#f9a3c8", "#ee76ab"],
  "#f6a622",
  44,
  100,
  pulse(228, 1025, 0.03, 1.2, 0),
);
flower(
  490,
  1012,
  7,
  100,
  64,
  ["#7b73d0", "#6d64c8"],
  "#f4c62f",
  22,
  120,
  pulse(490, 1012, 0.04, 1.4, 1),
  0.3,
);
flower(
  490,
  1012,
  7,
  62,
  42,
  ["#9a92e0"],
  "#f4c62f",
  18,
  180,
  pulse(490, 1012, 0.04, 1.4, 1),
  0.3,
);
flower(
  640,
  968,
  7,
  95,
  60,
  ["#6c5dc6", "#8078d4"],
  "#f4c62f",
  20,
  140,
  pulse(640, 968, 0.04, 1.1, 2),
  0.1,
);
flower(
  640,
  968,
  7,
  60,
  40,
  ["#9a90de"],
  "#f4c62f",
  17,
  185,
  pulse(640, 968, 0.04, 1.1, 2),
  0.1,
);
flower(
  700,
  1090,
  7,
  90,
  60,
  ["#5f4fb8", "#7468cc"],
  "#f4c62f",
  18,
  160,
  pulse(700, 1090, 0.04, 1.3, 3),
);

/* ================= 5. LOOP ANIMASI ================= */
function frame(ms) {
  const t = ms / 1000;
  gl.clear(gl.COLOR_BUFFER_BIT);
  for (const it of items) {
    if (it.clip === 2) { gl.disable(gl.STENCIL_TEST); continue; }   
    const m = it.anim ? it.anim(t) : I;
    gl.uniformMatrix3fv(uM, false, [
      m[0],
      m[1],
      0,
      m[2],
      m[3],
      0,
      m[4],
      m[5],
      1,
    ]);
    gl.uniform4f(
      uC,
      it.c[0],
      it.c[1],
      it.c[2],
      m[6] === undefined ? 1 : m[6],                       
    );
    gl.bindBuffer(gl.ARRAY_BUFFER, it.buf);
    gl.enableVertexAttribArray(aP);
    gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 0, 0);
    if (it.clip === 1) {                                  
      gl.enable(gl.STENCIL_TEST);
      gl.clear(gl.STENCIL_BUFFER_BIT);
      gl.colorMask(false, false, false, false);
      gl.stencilFunc(gl.ALWAYS, 1, 0xff);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.drawArrays(gl.TRIANGLES, 0, it.n);
      gl.colorMask(true, true, true, true);
      gl.stencilFunc(gl.EQUAL, 1, 0xff);                  
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      continue;
    }
    gl.drawArrays(gl.TRIANGLES, 0, it.n);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);