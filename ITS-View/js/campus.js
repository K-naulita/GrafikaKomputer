/* campus.js : kawasan kampus ITS di belakang bundaran (Rektorat + kolam, gedung tinggi, atap oranye, kota jauh)
   Ditambahkan ke scene graph milik scene.js. Bangunan massal digabung (static batching) agar tetap ringan. */
(function (G) {
  'use strict';
  const { Geo, Node } = G.GL3, SL = G.SceneLib, D2R = Math.PI / 180;
  const rng = seed => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
  const mat = (tex, o) => Object.assign({ tex: tex || 'white', color: [1, 1, 1], uv: [1, 1], spec: 0.04, shine: 12, emissive: [0, 0, 0], alphaTest: 0, wave: 0, glow: 0, unlit: 0 }, o || {});
  const nd = (name, o) => new Node(name, o);
  const grp = (name, pos, o) => new Node(name, Object.assign({ pos: pos || [0, 0, 0] }, o || {}));
  const GEO = { box: Geo.box(), cyl: Geo.cylinder(1, 1, 20, true), cone: Geo.cylinder(0, 1, 16, true), pyr: Geo.cylinder(0, 1, 4, true), sph: Geo.sphere(14, 10), disc: Geo.disc(64), flag: Geo.flag(2.6, 1.7, 14, 6) };

  /* ---------- geometri langsung (tanpa transform), dipakai untuk batching ---------- */
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function face(g, pts, uvs) {                         /* poligon datar 3 atau 4 titik, normal dari titik */
    const a = pts[0], b = pts[1], c = pts[2];
    let n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    const id = pts.map((p, i) => g.v(p[0], p[1], p[2], n[0], n[1], n[2], uvs[i][0], uvs[i][1]));
    if (id.length === 4) g.quad(id[0], id[1], id[2], id[3]); else g.i.push(id[0], id[1], id[2]);
  }
  const rot = (x, z, c, s) => [x * c + z * s, -x * s + z * c];
  function addBox(g, cx, cz, w, h, d, ry, uk) {        /* kotak dari y=0, ditarik u/v sesuai ukuran dunia */
    const c = Math.cos(ry), s = Math.sin(ry), P = (x, y, z) => { const r = rot(x, z, c, s); return [cx + r[0], y, cz + r[1]]; };
    const x = w / 2, z = d / 2, U = (a) => a / uk[0], V = h / uk[1];
    face(g, [P(-x, 0, z), P(x, 0, z), P(x, h, z), P(-x, h, z)], [[0, V], [U(w), V], [U(w), 0], [0, 0]]);
    face(g, [P(x, 0, -z), P(-x, 0, -z), P(-x, h, -z), P(x, h, -z)], [[0, V], [U(w), V], [U(w), 0], [0, 0]]);
    face(g, [P(x, 0, z), P(x, 0, -z), P(x, h, -z), P(x, h, z)], [[0, V], [U(d), V], [U(d), 0], [0, 0]]);
    face(g, [P(-x, 0, -z), P(-x, 0, z), P(-x, h, z), P(-x, h, -z)], [[0, V], [U(d), V], [U(d), 0], [0, 0]]);
    face(g, [P(-x, h, z), P(x, h, z), P(x, h, -z), P(-x, h, -z)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  function addHip(g, cx, y, cz, w, d, h, ridge, ry) {  /* atap limas pancung, bubungan sejajar sumbu x lokal */
    const c = Math.cos(ry), s = Math.sin(ry), P = (x, yy, z) => { const r = rot(x, z, c, s); return [cx + r[0], y + yy, cz + r[1]]; };
    const x = w / 2, z = d / 2, r = ridge / 2, T = 0.12;
    const fz = Math.hypot(h, z) * T, fx = Math.hypot(h, x - r) * T, wu = w * T;
    face(g, [P(-x, 0, z), P(x, 0, z), P(r, h, 0), P(-r, h, 0)], [[0, fz], [wu, fz], [wu * .8, 0], [wu * .2, 0]]);
    face(g, [P(x, 0, -z), P(-x, 0, -z), P(-r, h, 0), P(r, h, 0)], [[0, fz], [wu, fz], [wu * .8, 0], [wu * .2, 0]]);
    face(g, [P(x, 0, z), P(x, 0, -z), P(r, h, 0)], [[0, fx], [d * T, fx], [d * T / 2, 0]]);
    face(g, [P(-x, 0, -z), P(-x, 0, z), P(-r, h, 0)], [[0, fx], [d * T, fx], [d * T / 2, 0]]);
  }
  const hipNode = (name, w, d, h, ridge, mt, pos, ry) => { const g = new Geo(); addHip(g, 0, 0, 0, w, d, h, ridge, 0); return nd(name, { mesh: g, mat: mt, pos, rot: [0, ry || 0, 0], cast: false, kind: name }); };

  /* ---------- Rektorat + kolam + pohon berbunga ---------- */
  function rektorat(P, S) {
    const white = mat('office', { uv: [6, 1.6], color: [1, 1, 0.98], spec: 0.1 }), plain = mat('concrete', { color: [0.95, 0.95, 0.93] }), roofM = mat('roof', { uv: [1, 1], spec: 0.08 });
    const th = Math.atan2(-P[1], P[0]);
    const g = grp('Gedung Rektorat ITS', [P[0], 0, P[1]], { rot: [0, th, 0], scl: [S, S, S], info: 'Gedung Rektorat: badan, atap joglo, sayap, portico, kolom, tulisan, bendera' });
    const bx = (name, pos, scl, m, o) => nd(name, Object.assign({ mesh: GEO.box, mat: m, pos: [pos[0], pos[1] + scl[1] / 2, pos[2]], scl, cast: false }, o || {}));
    g.add(bx('Badan utama', [0, 0, 0], [24, 12, 72], white), bx('Blok tengah (3 lantai)', [-0.5, 0, 0], [25, 17, 30], white, { mat: mat('office', { uv: [3, 2.2], color: [1, 1, 0.98], spec: 0.1 }) }));
    g.add(hipNode('Atap rendah tengah', 34, 29, 3.5, 20, roofM, [-0.5, 17, 0], Math.PI / 2));
    g.add(nd('Atap limas (joglo)', { mesh: GEO.pyr, mat: roofM, pos: [-0.5, 23.75, 0], rot: [0, Math.PI / 4, 0], scl: [11.3, 6.5, 11.3], cast: false }));
    for (const sz of [-1, 1]) g.add(hipNode(sz < 0 ? 'Atap sayap utara' : 'Atap sayap selatan', 26, 28, 5, 14, roofM, [0, 12, sz * 25.2], Math.PI / 2));
    const por = grp('Portico & kanopi', [0, 0, 0]);
    por.add(bx('Plat kanopi', [-16.5, 4.6, 0], [6, 1.4, 14], plain), nd('Papan REKTORAT', { mesh: GEO.box, mat: mat('rektor', { alphaTest: 0.4, uv: [1, 1] }), pos: [-19.55, 5.3, 0], scl: [0.12, 1.5, 11.5], cast: false }));
    for (let k = 0; k < 6; k++) por.add(nd('Kolom portico', { mesh: GEO.cyl, mat: plain, pos: [-18.6, 2.3, -5.75 + k * 2.3], scl: [0.55, 4.6, 0.55] }));
    por.add(bx('Tangga depan', [-21, 0, 0], [5, 0.7, 22], mat('concrete', { color: [0.85, 0.85, 0.83] })), bx('Tangga atas', [-19.8, 0, 0], [3, 1.3, 18], mat('concrete', { color: [0.9, 0.9, 0.88] })));
    g.add(por);
    g.add(nd('Logo ITS di fasad', { mesh: GEO.box, mat: mat('logo', { alphaTest: 0.3 }), pos: [-12.6, 14, 0], scl: [0.12, 4.6, 4.6], cast: false }));
    const hr = grp('Huruf 3D REKTORAT', [-27.5, 0, 0]);
    hr.add(bx('Alas huruf', [0, 0, 0], [3, 0.7, 19.5], mat('concrete')));
    for (let k = 0; k < 3; k++) hr.add(nd('Lapisan huruf', { mesh: GEO.box, mat: mat('rektor', { alphaTest: 0.4, color: k ? [0.35, 0.4, 0.55] : [1, 1, 1] }), pos: [0.9 + k * 0.28, 2.2, 0], scl: [0.12, 2.3, 18.4], cast: false }));
    g.add(hr);
    const fl = grp('Tiang bendera', [-24, 0, 19], {});
    fl.add(nd('Tiang', { mesh: GEO.cyl, mat: mat(null, { color: [0.85, 0.86, 0.88], spec: 0.6 }), pos: [0, 6, 0], scl: [0.18, 12, 0.18] }), nd('Bendera', { mesh: GEO.flag, mat: mat('flag', { wave: 0.28, spec: 0 }), pos: [0.1, 11, 0], rot: [0, -Math.PI / 2, 0], scl: [1.6, 1.4, 1] }));
    g.add(fl);

    /* pohon berbunga merah muda dan kuning di taman depan */
    const fr = grp('Pohon berbunga (pink & kuning)', [0, 0, 0]);
    const FL = { pink: [[1.3, 0.62, 0.85], [1.2, 0.5, 0.75]], kuning: [[1.35, 1.15, 0.3], [1.25, 1.0, 0.25]] };
    const ft = (x, z, kind, sc) => {
      const [c1, c2] = FL[kind], t = grp('Pohon ' + kind, [x, 0, z], { scl: [sc, sc, sc], kind: 'Pohon berbunga' }), cr = grp('Tajuk (bergoyang)', [0, 0, 0], { kind: 'Tajuk berbunga' });
      cr.update = (n, tt) => { n.rot[2] = 0.012 * Math.sin(tt * 0.8 + x); };
      t.add(nd('Batang', { mesh: GEO.cyl, mat: mat('bark', { uv: [1, 2] }), pos: [0, 2.1, 0], scl: [0.9, 4.2, 0.9], cast: false }));
      const lobe = (nm, c, p, s) => cr.add(nd(nm, { mesh: GEO.sph, mat: mat(c === 0 ? 'leaf1' : null, c === 0 ? { uv: [2, 2] } : { color: c, spec: 0.03 }), pos: p, scl: s, cast: false }));
      lobe('Kanopi hijau', 0, [0, 5, 0], [3.4, 2.4, 3.4]); lobe('Bunga A', c1, [-1.2, 6.6, 0.6], [2.7, 2.2, 2.7]); lobe('Bunga B', c2, [1.4, 6.3, -0.8], [2.4, 2, 2.4]); lobe('Bunga C', c1, [0.2, 7.6, 0.2], [2, 1.7, 2]);
      t.add(cr); fr.add(t);
    };
    [[-62, -23, 1.5], [-45, -27, 1.6], [-29, -23, 1.4], [-54, -36, 1.7], [-18, -34, 1.5], [-8, -44, 1.6]].forEach(p => ft(p[0], p[1], 'pink', p[2]));
    [[-62, 23, 1.5], [-45, 27, 1.6], [-29, 23, 1.4], [-52, 36, 1.7], [-17, 33, 1.5], [-8, 44, 1.5]].forEach(p => ft(p[0], p[1], 'kuning', p[2]));
    g.add(fr);

    /* kolam elips dengan air mancur (air beranimasi lewat pancuran, tepi paving) */
    const kol = grp('Kolam & air mancur', [-52, 0, 0], { info: 'Tepi paving, air bertekstur, lima pancuran yang naik turun' });
    kol.add(nd('Tepi paving', { mesh: GEO.disc, mat: mat('pave', { uv: [5, 5] }), pos: [0, 0.15, 0], scl: [21, 1, 13.5], cast: false }));
    kol.add(nd('Air kolam', { mesh: GEO.disc, mat: mat('water', { uv: [3, 2], spec: 0.9, shine: 90 }), pos: [0, 0.3, 0], scl: [18.4, 1, 11.4], cast: false }));
    [[0, 0, 7], [-4.5, 4.5, 4.5], [4.5, 4.5, 4.5], [0, 2.8, 4.5], [0, -2.8, 4.5]].forEach((q, k) => {
      const jet = nd('Pancuran', { mesh: GEO.cone, mat: mat(null, { color: [1.3, 1.4, 1.5], spec: 0.8 }), pos: [q[0], 0.3 + q[2] / 2, q[1]], scl: [0.9, q[2], 0.9], cast: false });
      jet.update = (n, t) => { const h = q[2] * (1 + 0.25 * Math.sin(t * 3 + k * 2)); n.scl[1] = h; n.pos[1] = 0.3 + h / 2; };
      kol.add(jet);
    });
    g.add(kol);
    return g;
  }

  /* ---------- gedung tinggi (Tower, menara kaca) ---------- */
  function towers(env) {
    const T = grp('Gedung & menara tinggi', [0, 0, 0], { info: 'Tower 1 ITS (dua gedung menyatu) dan dua menara kaca' });
    const at = (ang, r) => [Math.cos(ang * D2R) * r, Math.sin(ang * D2R) * r];
    const faceC = p => Math.atan2(-p[1], p[0]) + Math.PI / 2 * 0;
    const glass = (uv) => mat('tower', { uv, spec: 0.85, shine: 60 });
    const p1 = at(340, 205), t1 = grp('Tower 1 ITS', [p1[0], 0, p1[1]], { rot: [0, faceC(p1) + Math.PI / 2, 0] });
    t1.add(nd('Gedung A (kaca biru + putih)', { mesh: GEO.box, mat: glass([3, 3]), pos: [0, 13, 10], scl: [28, 26, 22], cast: false }));
    t1.add(nd('Atap A', { mesh: GEO.box, mat: mat('concrete'), pos: [-6, 27.5, 10], scl: [10, 3, 10], cast: false }));
    t1.add(nd('Gedung B (lebih tinggi)', { mesh: GEO.box, mat: glass([3, 8]), pos: [4, 30, -14], scl: [30, 60, 24], cast: false }));
    t1.add(nd('Mesin atap', { mesh: GEO.box, mat: mat('concrete'), pos: [4, 62, -14], scl: [12, 4, 10], cast: false }));
    t1.add(nd('Logo ITS Tower', { mesh: GEO.box, mat: mat('logo', { alphaTest: 0.3 }), pos: [0, 22, 21.2], scl: [7, 7, 0.15], cast: false }));
    T.add(t1);
    const mk = (nm, ang, r, w, h, d, uv) => { const p = at(ang, r), n = grp(nm, [p[0], 0, p[1]], { rot: [0, faceC(p), 0] });
      n.add(nd('Badan', { mesh: GEO.box, mat: glass(uv), pos: [0, h / 2, 0], scl: [w, h, d], cast: false }), nd('Antena', { mesh: GEO.cyl, mat: mat(null, { color: [0.6, 0.6, 0.62] }), pos: [0, h + 4, 0], scl: [0.3, 8, 0.3], cast: false })); T.add(n); };
    mk('Menara kaca 1', 275, 235, 22, 80, 22, [2, 9]); mk('Menara kaca 2', 300, 250, 18, 62, 18, [2, 7]); mk('Menara kaca 3', 8, 260, 20, 56, 20, [2, 6]);
    return T;
  }

  /* ---------- static batching: kampus atap oranye + kota jauh ---------- */
  function batchBuildings(R, P, AR_ARMS) {
    const rects = [], K = new Set();
    const near = (x, z, pad) => {
      if (Math.hypot(x - P[0], z - P[1]) < 90 + pad) return true;            /* area Rektorat + kolam + taman */
      for (const al of AR_ARMS) { const lat = Math.abs(-Math.sin(al) * x + Math.cos(al) * z), a2 = Math.cos(al) * x + Math.sin(al) * z; if (a2 > 0 && lat < 20 + pad) return true; }
      for (const q of rects) if (Math.abs(x - q[0]) < q[2] + pad && Math.abs(z - q[1]) < q[3] + pad) return true;
      return false;
    };
    const mkBatch = () => [new Geo()], put = (arr, fn) => { let a = arr[arr.length - 1]; if (a.p.length / 3 > 58000) { a = new Geo(); arr.push(a); } fn(a); };
    const tints = [[1, 1, 1], [0.93, 0.9, 0.86], [0.86, 0.9, 0.95]], W = tints.map(mkBatch), RF = [mkBatch(), mkBatch()], CW = mkBatch(), CR = mkBatch();
    let nb = 0;
    for (let i = 0; i < 1400 && nb < 170; i++) {
      const a = R() * Math.PI * 2, r = 135 + R() * 210, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 12 + R() * 16, d = 9 + R() * 8, h = 7 + R() * 12, ry = R() < 0.5 ? 0 : Math.PI / 2;
      const hx = Math.max(w, d) / 2 + 3;
      if (near(x, z, hx)) continue;
      rects.push([x, z, hx, hx]); nb++;
      put(W[nb % 3], g => addBox(g, x, z, w, h, d, ry, [10, 6]));
      const rr = R() < 0.9 ? 0 : 1;
      put(RF[rr], g => addHip(g, x, h, z, w + 3, d + 3, 4 + R() * 3, (w + 3) * 0.45, ry));
    }
    let nc = 0;
    for (let i = 0; i < 700; i++) {
      const a = R() * Math.PI * 2, r = 330 + Math.pow(R(), 0.8) * 330, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 18 + R() * 40, d = 16 + R() * 26, h = 7 + R() * (R() < 0.05 ? 50 : 20);
      put(CW, g => addBox(g, x, z, w, h, d, R() * 3, [14, 7])); nc++;
      if (h < 26) put(CR, g => addHip(g, x, h, z, w + 2, d + 2, 4, (w + 2) * 0.4, 0));
    }
    return { W, RF, CW, CR, nb, nc };
  }

  /* ---------- sisipkan ke scene graph hasil scene.js ---------- */
  const orig = SL.build;
  SL.build = function () {
    const root = orig();
    const env = root.children.find(c => c.name === 'Lingkungan');
    const bld = env.children.find(c => c.name === 'Gedung latar');
    bld.children = bld.children.slice(0, 4);                       /* buang gedung acak lama, diganti batch kampus */
    const R = rng(4242), P = [Math.cos(305 * D2R) * 150, Math.sin(305 * D2R) * 150];
    const bt = env.children.find(c => c.name === 'Pohon latar');   /* kosongkan pohon latar di area Rektorat + kolam */
    if (bt) bt.children = bt.children.filter(t => Math.hypot(t.pos[0] - P[0], t.pos[2] - P[1]) > 95);
    SL.points = { rektor: P, tower: [Math.cos(340 * D2R) * 205, Math.sin(340 * D2R) * 205] };
    const kampus = grp('Kawasan kampus ITS', [0, 0, 0], { info: 'Rektorat + kolam, gedung tinggi, kawasan atap oranye, kota jauh' });
    kampus.add(rektorat(P, 0.65), towers(env));
    const b = batchBuildings(R, P, [28 * D2R, 82 * D2R, 152 * D2R, -108 * D2R]);
    const addB = (nm, arrs, mats) => { const gp = grp(nm, [0, 0, 0]); arrs.forEach((arr, k) => arr.forEach((geo, j) => { if (geo.i.length) gp.add(nd(nm + ' (chunk)', { mesh: geo, mat: mats[k], cast: false, kind: nm + ' (chunk)' })); })); return gp; };
    const wallM = [0, 1, 2].map(k => mat('office', { uv: [1, 1], color: [[1, 1, 1], [0.93, 0.9, 0.86], [0.86, 0.9, 0.95]][k], spec: 0.08 }));
    const gw = addB('Dinding gedung kampus', b.W, wallM); gw.info = 'static batching: ' + b.nb + ' gedung digabung per tint';
    const gr = addB('Atap oranye kampus', b.RF, [mat('roof', { spec: 0.08 }), mat('roof', { spec: 0.08, color: [0.62, 0.64, 0.7] })]); gr.info = 'static batching';
    const gcw = addB('Kota jauh (dinding)', [b.CW], [mat('office', { color: [0.9, 0.9, 0.88] })]), gcr = addB('Kota jauh (atap)', [b.CR], [mat('roof', { color: [0.95, 0.8, 0.7] })]);
    gcw.info = 'static batching: ' + b.nc + ' bangunan cakrawala';
    kampus.add(gw, gr, gcw, gcr);
    env.add(kampus);
    root.finalize();
    return root;
  };
})(window);
