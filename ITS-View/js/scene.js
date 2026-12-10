/* scene.js : hierarki objek (scene graph) Bundaran ITS dan jembatan penyeberangan */
(function (G) {
  'use strict';
  const { Geo, Node } = G.GL3;
  const D2R = Math.PI / 180;

  function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  const GEO = {
    box: Geo.box(), cyl: Geo.cylinder(1, 1, 20, true), cone: Geo.cylinder(0, 1, 20, true), pyr: Geo.cylinder(0, 1, 4, true),
    sph: Geo.sphere(18, 12), disc: Geo.disc(72), plane: Geo.plane(), flag: Geo.flag(2.6, 1.7, 14, 6)
  };
  const mat = (tex, o) => Object.assign({ tex: tex || 'white', color: [1, 1, 1], uv: [1, 1], spec: 0.04, shine: 12, emissive: [0, 0, 0], alphaTest: 0, wave: 0, glow: 0, unlit: 0 }, o || {});

  /* ukuran dasar bundaran */
  const R = { island: 16.8, a0: 17.0, a1: 19.2, p0: 19.4, p1: 21.4, bridge: 23.2 };
  const out = { R };
  const LETTER = [0.07, 0.15, 0.36];

  function nd(name, o) { return new Node(name, o); }
  function grp(name, pos, o) { return new Node(name, Object.assign({ pos: pos || [0, 0, 0] }, o || {})); }

  /* ---------- jalur kendaraan ---------- */
  function makePath(pts) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cum[cum.length - 1];
    return {
      L, at(s) {
        s = ((s % L) + L) % L;
        let lo = 0, hi = cum.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
        const t = (s - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
        return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
      }
    };
  }
  function bez(a, c, e, n) { const o = []; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * a[0] + 2 * u * t * c[0] + t * t * e[0], u * u * a[1] + 2 * u * t * c[1] + t * t * e[1]]); } return o; }
  function ringPath(rr) { const p = []; for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; p.push([rr * Math.cos(a), rr * Math.sin(a)]); } p.push(p[0].slice()); return makePath(p); }
  function throughPath(alpha, w, rr) {
    const d = [Math.cos(alpha), Math.sin(alpha)], n = [-Math.sin(alpha), Math.cos(alpha)];
    const dl = 0.5, k = (rr * Math.sin(dl) - w) / Math.cos(dl);
    const th = alpha + dl, E = [rr * Math.cos(th), rr * Math.sin(th)], t = [-Math.sin(th), Math.cos(th)];
    const C = [E[0] - t[0] * k, E[1] - t[1] * k], P0 = [C[0] + d[0] * k, C[1] + d[1] * k];
    const pts = [[d[0] * 135 + n[0] * w, d[1] * 135 + n[1] * w], P0];
    pts.push(...bez(P0, C, E, 14));
    const a0 = th, a1 = alpha - dl + Math.PI * 2;
    const steps = Math.ceil((a1 - a0) / (3 * D2R));
    for (let i = 1; i <= steps; i++) { const a = a0 + (a1 - a0) * i / steps; pts.push([rr * Math.cos(a), rr * Math.sin(a)]); }
    const X = pts[pts.length - 1], tx = [-Math.sin(a1), Math.cos(a1)];
    const C2 = [X[0] + tx[0] * k, X[1] + tx[1] * k], P2 = [C2[0] + d[0] * k, C2[1] + d[1] * k];
    pts.push(...bez(X, C2, P2, 14));
    pts.push([d[0] * 135 - n[0] * w, d[1] * 135 - n[1] * w]);
    const p = makePath(pts); p.through = true; return p;
  }
  out.makePath = makePath;
  const AD = 82 * D2R;    /* 2 jalur depan (keluar) */
  const AR = 28 * D2R;    /* jalan kanan */
  const AL = 152 * D2R;   /* jalan kiri */
  const AB = -108 * D2R;  /* 2 jalur belakang (masuk ke ITS) */
  const ARMS = [AD, AR, AL, AB];
  const onRoad = (al, along, lat) => [Math.cos(al) * along - Math.sin(al) * lat, Math.sin(al) * along + Math.cos(al) * lat];

  /* ---------- pohon ---------- */
  function makeTree(name, x, z, ht, cr, seed, o) {
    o = o || {};
    const r = rng(seed), ph = r() * 6.28, tint = 0.82 + r() * 0.3;
    const tree = grp(name, [x, o.y || 0, z], { kind: name, info: o.info || 'Batang silinder + tajuk dari beberapa bola pipih' });
    tree.add(nd('Batang', { cast: !o.noCast, mesh: GEO.cyl, mat: mat('bark', { color: [1, 1, 1], uv: [1, 2] }), pos: [0, ht / 2, 0], scl: [0.28 + cr * 0.05, ht, 0.28 + cr * 0.05], info: 'Silinder bertekstur kulit kayu' }));
    const crown = grp('Tajuk', [0, ht, 0], { info: 'Grup yang bergoyang pelan (animasi)' });
    crown.update = (n, t) => { n.rot[2] = 0.012 * Math.sin(t * 0.9 + ph); n.rot[0] = 0.01 * Math.sin(t * 0.7 + ph * 1.3); };
    const lm = () => mat(r() < 0.5 ? 'leaf1' : 'leaf2', { color: [tint * (0.9 + r() * 0.2), tint * (0.92 + r() * 0.16), tint * 0.9], uv: [2, 2], spec: 0.02, shine: 6 });
    crown.add(nd('Lobus tajuk tengah', { cast: !o.noCast, mesh: GEO.sph, mat: lm(), pos: [0, cr * 0.3, 0], scl: [cr, cr * 0.58, cr], kind: 'Lobus tajuk' }));
    const nl = o.lobes || 4;
    for (let k = 0; k < nl; k++) {
      const a = k * Math.PI * 2 / nl + ph;
      crown.add(nd('Lobus tajuk samping', { cast: !o.noCast, mesh: GEO.sph, mat: lm(), pos: [Math.cos(a) * cr * 0.62, cr * 0.12, Math.sin(a) * cr * 0.62], scl: [cr * 0.68, cr * 0.44, cr * 0.68], kind: 'Lobus tajuk samping' }));
    }
    tree.add(crown);
    return tree;
  }

  /* ---------- mobil ---------- */
  function makeCar(path, s0, speed, color, id) {
    const car = grp('Mobil', [0, 0.06, 0], { info: 'Grup induk: posisi dan arah mengikuti jalur' });
    car.add(nd('Bodi', { mesh: GEO.box, mat: mat(null, { color, spec: 0.7, shine: 70 }), pos: [0, 0.55, 0], scl: [2.6, 0.5, 1.15], info: 'Kotak berwarna dengan highlight spekular' }));
    const cab = grp('Kabin', [-0.15, 0.95, 0]);
    cab.add(nd('Kaca', { mesh: GEO.box, mat: mat(null, { color: [0.1, 0.15, 0.2], spec: 1, shine: 90 }), scl: [1.45, 0.45, 1.02], kind: 'Kaca' }));
    cab.add(nd('Atap', { mesh: GEO.box, mat: mat(null, { color, spec: 0.7, shine: 70 }), pos: [0, 0.25, 0], scl: [1.35, 0.06, 0.98] }));
    car.add(cab);
    const wheels = [];
    for (const [wx, wz] of [[0.85, 0.52], [0.85, -0.52], [-0.85, 0.52], [-0.85, -0.52]]) {
      const w = grp('Roda', [wx, 0.3, wz], { info: 'Pivot yang berputar sesuai jarak tempuh' });
      w.add(nd('Ban', { mesh: GEO.cyl, mat: mat(null, { color: [0.07, 0.07, 0.08] }), rot: [Math.PI / 2, 0, 0], scl: [0.3, 0.22, 0.3] }));
      w.add(nd('Pelek', { mesh: GEO.cyl, mat: mat(null, { color: [0.75, 0.76, 0.78], spec: 0.9, shine: 60 }), rot: [Math.PI / 2, 0, 0], scl: [0.17, 0.24, 0.17] }));
      car.add(w); wheels.push(w);
    }
    for (const z of [0.4, -0.4]) {
      car.add(nd('Lampu depan', { mesh: GEO.box, mat: mat(null, { color: [1, 1, 0.9], emissive: [0.9, 0.85, 0.6], glow: 1 }), pos: [1.31, 0.58, z], scl: [0.06, 0.12, 0.25] }));
      car.add(nd('Lampu belakang', { mesh: GEO.box, mat: mat(null, { color: [0.8, 0.05, 0.05], emissive: [0.6, 0, 0], glow: 1 }), pos: [-1.31, 0.58, z], scl: [0.06, 0.1, 0.22] }));
    }
    car.update = (n, t) => {
      const s = s0 + speed * t, p = path.at(s), q = path.at(s + 0.7);
      n.pos[0] = p[0]; n.pos[2] = p[1];
      n.rot[1] = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
      let sc = 1;
      if (path.through) { const m = ((s % path.L) + path.L) % path.L; sc = Math.max(0.001, Math.min(1, Math.min(m, path.L - m) / 12)); }
      n.scl[0] = n.scl[1] = n.scl[2] = sc;
      const spin = -(speed * t) / 0.3;
      for (const w of wheels) w.rot[2] = spin;
    };
    return car;
  }

  /* ---------- gedung latar ---------- */
  function building(x, z, w, h, d, tex, uv, roofed) {
    const b = grp('Gedung', [x, 0, z], { info: 'Kotak bertekstur jendela' });
    b.add(nd('Badan gedung', { mesh: GEO.box, mat: mat(tex, { uv, spec: tex === 'tower' ? 0.8 : 0.1, shine: 40 }), pos: [0, h / 2, 0], scl: [w, h, d], cast: false, kind: 'Badan gedung' }));
    if (roofed) b.add(nd('Atap genteng', { mesh: GEO.pyr, mat: mat('roof', { uv: [3, 2] }), pos: [0, h + 2, 0], rot: [0, Math.PI / 4, 0], scl: [w * 0.78, 4, d * 0.78], cast: false }));
    return b;
  }

  out.build = function () {
    const rn = rng(2024);
    const root = grp('Scene Bundaran ITS', [0, 0, 0], { info: 'Akar scene graph' });
    out.cars = []; out.lamps = [];

    /* ===== Lingkungan ===== */
    const env = grp('Lingkungan', [0, 0, 0]);
    env.add(nd('Langit prosedural', { info: 'Digambar di shader: gradasi, matahari, awan' }));
    env.add(nd('Tanah rumput', { mesh: GEO.plane, mat: mat('grass', { uv: [100, 100], spec: 0, color: [0.78, 0.84, 0.72] }), scl: [800, 1, 800], cast: false, info: 'Bidang besar dengan tekstur rumput berulang' }));
    const bld = grp('Gedung latar', [0, 0, 0]);
    const pol = (ang, rr, w, h, d, tex, uv, roofed) => bld.add(building(Math.cos(ang) * rr, Math.sin(ang) * rr, w, h, d, tex, uv, roofed));
    pol(3.42, 185, 32, 86, 28, 'tower', [3, 9], false); pol(3.25, 195, 24, 48, 22, 'office', [3, 4], false);
    pol(3.55, 205, 24, 60, 24, 'tower', [2, 7], false); pol(3.95, 205, 26, 44, 22, 'office', [3, 3], false);
    for (let i = 0; i < 16; i++) {
      const a = (190 + rn() * 140) * D2R, rr = 140 + rn() * 55;
      bld.add(building(Math.cos(a) * rr, Math.sin(a) * rr, 14 + rn() * 12, 8 + rn() * 14, 12 + rn() * 8, 'office', [2, 1.5], true));
    }
    env.add(bld);
    const bt = grp('Pohon latar', [0, 0, 0]);
    let placed = 0, guard = 0;
    while (placed < 110 && guard++ < 900) {
      const a = rn() * Math.PI * 2, rr = 28 + rn() * 72, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const nearRoad = ARMS.some(al => { const lat = Math.abs(-Math.sin(al) * x + Math.cos(al) * z), al2 = Math.cos(al) * x + Math.sin(al) * z; return al2 > 0 && lat < ((al === AD || al === AB) ? 13 : 8); });
      let dy = Math.abs(a - 1.48); dy = Math.min(dy, Math.PI * 2 - dy);
      const aDeg = ((a / D2R) % 360 + 360) % 360;
      if (nearRoad || dy < 0.75 && rr > 20 && rr < 80 || (aDeg > 150 && aDeg < 245 && rr < 62)) continue;
      bt.add(makeTree('Pohon trembesi', x, z, 4 + rn() * 3, (rr < 60 ? 2.4 + rn() * 1.4 : 3 + rn() * 2.4), 100 + placed, { lobes: 3, noCast: rr > 62, info: 'Pohon peneduh, tajuk pipih lebar' }));
      placed++;
    }
    for (let i = 0; i < 28; i++) {
      const a = (115 + rn() * 140) * D2R, rr = 27 + rn() * 22;
      if ((a / D2R) % 360 > 150 && (a / D2R) % 360 < 245 && rr < 45) continue;
      if (Math.abs(Math.atan2(Math.sin(a - AL), Math.cos(a - AL))) < 0.2 || Math.abs(Math.atan2(Math.sin(a - AB), Math.cos(a - AB))) < 0.25) continue;
      bt.add(makeTree('Pohon trembesi', Math.cos(a) * rr, Math.sin(a) * rr, 5 + rn() * 3, 3.6 + rn() * 2.2, 900 + i, { lobes: 3, info: 'Pohon peneduh, tajuk pipih lebar' }));
    }
    for (let i = 0; i < 110; i++) {
      const a = rn() * Math.PI * 2, rr = 95 + rn() * 45, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      const nearRoad = ARMS.some(al => { const lat = Math.abs(-Math.sin(al) * x + Math.cos(al) * z), al2 = Math.cos(al) * x + Math.sin(al) * z; return al2 > 0 && lat < 9; });
      if (nearRoad) continue;
      bt.add(makeTree('Pohon trembesi', x, z, 6 + rn() * 3, 5 + rn() * 3, 700 + i, { lobes: 3, noCast: true, info: 'Pohon peneduh, tajuk pipih lebar' }));
    }
    env.add(bt);
    root.add(env);

    /* ===== Bundaran ===== */
    const rb = grp('Bundaran ITS', [0, 0, 0]);
    const ringGeo = (a, b) => Geo.annulus(a, b, 96);
    rb.add(nd('Jalan aspal melingkar', { mesh: ringGeo(R.a0, R.a1), mat: mat('asphalt', { uv: [2 * R.a1 / 6, 2 * R.a1 / 6], spec: 0.05 }), pos: [0, 0.03, 0], cast: false }));
    rb.add(nd('Marka lajur lingkar', { mesh: Geo.dashedRing(18.1, 0.14, 60, 0.5), mat: mat(null, { color: [0.93, 0.93, 0.9] }), pos: [0, 0.045, 0], cast: false, info: 'Satu mesh berisi garis putus-putus' }));
    rb.add(nd('Trotoar paving', { mesh: ringGeo(R.p0, R.p1), mat: mat('pave', { uv: [2 * R.p1 / 2, 2 * R.p1 / 2] }), pos: [0, 0.04, 0], cast: false, info: 'Cincin paving merah muda' }));
    rb.add(nd('Garis tepi putih', { mesh: ringGeo(R.p1, R.p1 + 0.3), mat: mat(null, { color: [0.95, 0.95, 0.93] }), pos: [0, 0.05, 0], cast: false }));
    rb.add(nd('Garis tepi putih dalam', { mesh: ringGeo(R.p0 - 0.3, R.p0), mat: mat(null, { color: [0.95, 0.95, 0.93] }), pos: [0, 0.05, 0], cast: false, kind: 'Garis tepi putih' }));
    const isl = grp('Pulau taman', [0, 0, 0]);
    isl.add(nd('Kerb pulau', { mesh: GEO.cyl, mat: mat('concrete', { color: [0.92, 0.85, 0.7], uv: [8, 1] }), pos: [0, 0.16, 0], scl: [R.island + 0.15, 0.32, R.island + 0.15] }));
    isl.add(nd('Taman bunga', { mesh: GEO.disc, mat: mat('island', { spec: 0 }), pos: [0, 0.33, 0], scl: [16.4, 1, 16.4], cast: false, info: 'Cakram dengan tekstur bunga dan cincin dilukis di canvas' }));
    const itrees = grp('Pohon pulau', [0, 0, 0]);
    const spots = [[148, 13.0, 3.7], [170, 13.4, 3.6], [194, 13.2, 3.6], [216, 12.8, 3.4], [30, 13.0, 3.6], [8, 13.4, 3.7], [-14, 13.2, 3.6], [-36, 12.8, 3.4], [252, 13.2, 3.2], [104, 13.3, 3.1], [76, 13.3, 3.1]];
    spots.forEach((s, i) => itrees.add(makeTree('Pohon trembesi pulau', Math.cos(s[0] * D2R) * s[1], Math.sin(s[0] * D2R) * s[1], 4.2 + rn() * 0.8, s[2], 300 + i, { y: 0.3 })));
    isl.add(itrees);
    rb.add(isl);
    const lamps = grp('Tiang lampu', [0, 0, 0]);
    const lampSpots = [];
    for (const d of [112.5, 202.5, 247.5, 292.5, 337.5]) lampSpots.push([Math.cos(d * D2R) * 22, Math.sin(d * D2R) * 22]);
    lampSpots.push(onRoad(AR, 26, -5.6), onRoad(AL, 23, 5.6), onRoad(AD, 25, 0));
    for (const [x, z] of lampSpots) {
      const a = Math.atan2(z, x), lp = grp('Lampu jalan', [x, 0, z], { rot: [0, -a, 0], info: 'Tiang, lengan, dan kepala lampu (titik cahaya)' });
      lp.add(nd('Tiang', { mesh: GEO.cyl, mat: mat(null, { color: [0.5, 0.52, 0.55] }), pos: [0, 2.6, 0], scl: [0.09, 5.2, 0.09] }));
      lp.add(nd('Lengan', { mesh: GEO.box, mat: mat(null, { color: [0.5, 0.52, 0.55] }), pos: [-0.7, 5.15, 0], scl: [1.5, 0.08, 0.08] }));
      const head = nd('Kepala lampu', { mesh: GEO.sph, mat: mat(null, { color: [1, 0.95, 0.8], emissive: [1.4, 1.1, 0.6], glow: 1 }), pos: [-1.4, 5.1, 0], scl: [0.28, 0.14, 0.28] });
      head.isLamp = true; lp.add(head); out.lamps.push(head);
      lamps.add(lp);
    }
    rb.add(lamps);
    root.add(rb);

    /* ===== Jalan akses ===== */
    const rd = grp('Jalan akses', [0, 0, 0]);
    const dualRoad = (name, al, off, medW, seed) => {
      const g = grp(name, [0, 0, 0]), d = [Math.cos(al), Math.sin(al)];
      const at = (al_, lat) => onRoad(al, al_, lat);
      const pa = at(78.5, off), pb = at(78.5, -off), pm = at(80.5, 0);
      g.add(nd('Jalur ' + (al === AD ? 'keluar kanan' : 'masuk kiri'), { mesh: GEO.plane, mat: mat('roadDual', { uv: [123 / 8, 1], spec: 0.05 }), pos: [pa[0], 0.05, pa[1]], rot: [0, -al, 0], scl: [123, 1, 5.6], cast: false, info: 'Bidang beraspal, marka ada di tekstur' }));
      g.add(nd('Jalur ' + (al === AD ? 'keluar kiri' : 'masuk kanan'), { mesh: GEO.plane, mat: mat('roadDual', { uv: [123 / 8, 1], spec: 0.05 }), pos: [pb[0], 0.05, pb[1]], rot: [0, -al, 0], scl: [123, 1, 5.6], cast: false }));
      g.add(nd('Median taman', { mesh: GEO.box, mat: mat('grass', { uv: [30, 1], spec: 0 }), pos: [pm[0], 0.12, pm[1]], rot: [0, -al, 0], scl: [119, 0.24, medW], cast: false }));
      const sh = grp('Semak median', [0, 0, 0]);
      for (let x = 27; x < 110; x += 7.5) if (Math.abs(x - 23.0) > 3) { const q = at(x, (rn() - 0.5) * 1.2); sh.add(makeTree('Semak', q[0], q[1], 0.5, 1.0 + rn() * 0.5, seed + x, { y: 0.24, info: 'Semak: pohon kecil dengan bola daun' })); }
      g.add(sh);
      return g;
    };
    rd.add(dualRoad('Jalan depan: 2 jalur keluar', AD, 5.3, 5, 500));
    rd.add(dualRoad('Jalan belakang: 2 jalur masuk ke ITS', AB, 5.3, 5, 900));
    const br1 = (name, al) => {
      const d = [Math.cos(al), Math.sin(al)];
      return nd(name, { mesh: GEO.plane, mat: mat('roadTwo', { uv: [123 / 8, 1], spec: 0.05 }), pos: [d[0] * 78.5, 0.05, d[1] * 78.5], rot: [0, -al, 0], scl: [123, 1, 9], cast: false, info: 'Jalan dua arah, marka di tekstur' });
    };
    rd.add(br1('Jalan kanan', AR));
    rd.add(br1('Jalan kiri', AL));
    const zb = grp('Zebra cross', [0, 0, 0]);
    for (const [al, wd] of [[AD, 5.6], [AB, 5.6], [AR, 9], [AL, 9]]) {
      const d = [Math.cos(al), Math.sin(al)], n = [-Math.sin(al), Math.cos(al)];
      const place = (lat) => zb.add(nd('Zebra cross', { mesh: GEO.plane, mat: mat('zebra', { alphaTest: 0.5, uv: [1, 1] }), pos: [d[0] * 30.5 + n[0] * lat, 0.07, d[1] * 30.5 + n[1] * lat], rot: [0, -al + Math.PI / 2, 0], scl: [wd, 1, 2.2], cast: false }));
      if (al === AD || al === AB) { place(5.3); place(-5.3); } else place(0);
    }
    rd.add(zb);
    root.add(rd);

    /* ===== Jembatan penyeberangan ===== */
    const sk = grp('Jembatan penyeberangan ITS', [0, 0, 0], { info: 'Busur putih melengkung konsentris dengan bundaran' });
    const A0 = -85, A1 = 145, HD = 5.2, TH = 0.95, TP = 22, TP1 = 18;
    const sstp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const hAt = deg => HD * Math.min(sstp(A0, A0 + TP, deg), sstp(A1, A1 - TP1, deg));
    const deck = new Geo();
    {
      const N = 240, hw = 1.38, Rb = R.bridge, L = 2 * Math.PI * Rb * (A1 - A0) / 360;
      for (let k = 0; k < N; k++) {
        const S = [k, k + 1].map(q => { const dg = A0 + (A1 - A0) * q / N, a = dg * D2R; return { c: Math.cos(a), s: Math.sin(a), h: hAt(dg), u: q / N * L / 6 }; });
        const P = (st, o, y) => [(Rb + o) * st.c, y, (Rb + o) * st.s];
        const sy = (st, dy) => st.h + dy;
        const ring4 = (o1, d1, o2, d2, nf) => {
          const ids = [[S[0], o1, d1, 0], [S[1], o1, d1, 0], [S[1], o2, d2, 1], [S[0], o2, d2, 1]].map(([st, o, dy, vv]) => { const p = P(st, o, sy(st, dy)), n = nf(st); return deck.v(p[0], p[1], p[2], n[0], n[1], n[2], st.u, vv); });
          deck.quad(ids[0], ids[1], ids[2], ids[3]);
        };
        ring4(-hw, 0, hw, 0, () => [0, 1, 0]);
        ring4(hw, 0, hw, -TH, st => [st.c, 0, st.s]);
        ring4(-hw, 0, -hw, -TH, st => [-st.c, 0, -st.s]);
        ring4(-hw, -TH, hw, -TH, () => [0, -1, 0]);
      }
    }
    sk.add(nd('Dek jembatan (cincin putih)', { mesh: deck, mat: mat('white', { color: [0.96, 0.96, 0.94], spec: 0.25, shine: 35 }), info: 'Dek melengkung mulus sesuai rekaman video drone' }));

    /* huruf 3D "INSTITUT TEKNOLOGI SEPULUH NOPEMBER" (+ logo) di sepanjang busur */
    const buildLetters = (parent, label, Rb, y0, dep, tc, arc, logoW, gapL, inward, opt) => {
      opt = opt || {}; const TM = opt.tk || 1.1, fg = new Geo();
      const TXT = 'INSTITUT TEKNOLOGI SEPULUH NOPEMBER', dirS = inward ? -1 : 1;
      const items = [...TXT].map(ch => G.glyph(ch)); let u = 0; const gapU = 0.22;
      for (const it of items) { it.u0 = u; u += it.w + gapU; }
      const cap = (arc - logoW - gapL) / u, tot = arc, sig0 = -tot / 2;
      const hg = new Geo();
      const addBar = (c, ex, ey, ez, hx, hy, hz) => {
        const P = [];
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
          P.push([c[0] + ex[0] * hx * sx + ey[0] * hy * sy + ez[0] * hz * sz, c[1] + ex[1] * hx * sx + ey[1] * hy * sy + ez[1] * hz * sz, c[2] + ex[2] * hx * sx + ey[2] * hy * sy + ez[2] * hz * sz]);
        const F = [[ex, 1], [ex, -1], [ey, 1], [ey, -1], [ez, 1], [ez, -1]];
        for (const [ax, sg] of F) {
          const sel = P.filter((p, k) => { const sx = (k >> 2) ? 1 : -1, sy = ((k >> 1) & 1) ? 1 : -1, sz = (k & 1) ? 1 : -1; const w = ax === ex ? sx : ax === ey ? sy : sz; return w === sg; });
          const ids = [0, 1, 3, 2].map(i => hg.v(sel[i][0], sel[i][1], sel[i][2], ax[0] * sg, ax[1] * sg, ax[2] * sg, i < 2 ? 0 : 1, i % 3 ? 1 : 0));
          hg.quad(ids[0], ids[1], ids[2], ids[3]);
        }
      };
      for (const it of items) {
        if (!it.segs.length) continue;
        const sig = sig0 + logoW + gapL + (it.u0 + it.w / 2) * cap, th = tc - dirS * sig / Rb, sn = Math.sin(th), cs = Math.cos(th);
        const X = [dirS * sn, 0, -dirS * cs], Y = [0, 1, 0], Z = [dirS * cs, 0, dirS * sn], org = [Rb * cs, y0, Rb * sn];
        for (const sg of it.segs) {
          const x1 = (sg[0] - it.w / 2) * cap, y1 = sg[1] * cap, x2 = (sg[2] - it.w / 2) * cap, y2 = sg[3] * cap, tk = it.t * cap * TM;
          const len = Math.hypot(x2 - x1, y2 - y1) + tk, phi = Math.atan2(y2 - y1, x2 - x1), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          const dx = [Math.cos(phi), Math.sin(phi)], dy = [-Math.sin(phi), Math.cos(phi)];
          const ex = [X[0] * dx[0], dx[1], X[2] * dx[0]], ey = [X[0] * dy[0], dy[1], X[2] * dy[0]];
          const c = [org[0] + X[0] * mx, org[1] + my, org[2] + X[2] * mx];
          addBar(c, ex, ey, Z, len / 2, tk / 2, dep / 2);
        }
        if (opt.feet) {
          const wI = it.w * cap;
          for (const fx of [-0.28, 0.28]) {
            const cF = [org[0] + X[0] * fx * wI, org[1] - y0 / 2, org[2] + X[2] * fx * wI], P = [];
            const hxf = 0.07, hyf = y0 / 2, hzf = 0.07;
            for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) P.push([cF[0] + X[0] * hxf * sx + Z[0] * hzf * sz, cF[1] + hyf * sy, cF[2] + X[2] * hxf * sx + Z[2] * hzf * sz]);
            const quads = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
            for (const q of quads) { const ids = q.map(i => fg.v(P[i][0], P[i][1], P[i][2], 0, 1, 0, 0, 0)); fg.quad(ids[0], ids[1], ids[2], ids[3]); }
          }
        }
      }
      parent.add(nd(label, { mesh: hg, mat: mat(null, { color: opt.color || LETTER, spec: opt.color ? 0.15 : 0.06, shine: 16 }), info: 'Huruf 3D terpasang rapi di sisi luar jembatan' }));
      if (opt.feet) parent.add(nd('Kaki besi huruf', { mesh: fg, mat: mat(null, { color: [0.45, 0.5, 0.52], spec: 0.5, shine: 40 }), cast: false, info: 'Penyangga besi' }));
      if (logoW > 0) {
        const lg = new Geo(), thL = tc - dirS * (sig0 + logoW / 2) / Rb, X = [dirS * Math.sin(thL), 0, -dirS * Math.cos(thL)], Zo = [dirS * Math.cos(thL), 0, dirS * Math.sin(thL)], sz = logoW / 2, ly = y0 + 0.05;
        const cc = [Rb * Math.cos(thL) + Zo[0] * 0.02, 0, Rb * Math.sin(thL) + Zo[2] * 0.02];
        const Pt = (sx, y) => [cc[0] + X[0] * sx * sz, y, cc[2] + X[2] * sx * sz];
        const q = [[-1, ly + 2 * sz, 0, 0], [1, ly + 2 * sz, 1, 0], [1, ly, 1, 1], [-1, ly, 0, 1]].map(([sx, y, uu, vv]) => { const p = Pt(sx, y); return lg.v(p[0], p[1], p[2], Zo[0], 0, Zo[2], uu, vv); });
        lg.quad(q[0], q[1], q[2], q[3]);
        parent.add(nd('Logo ITS berdiri', { mesh: lg, mat: mat('logoR', { alphaTest: 0.4, spec: 0.0 }), cast: false, info: 'Logo ITS resmi' }));
      }
    };
    buildLetters(sk, 'Huruf 3D jembatan', R.bridge - 0.85, HD, 0.32, 79 * D2R, 38, 2.5, 0.85, false);

    const pil = grp('Pilar', [0, 0, 0]);
    for (const deg of [-62, -39, -13, 13, 42, 57, 79, 106, 115, 125, 134]) {
      const hh = hAt(deg) - TH; if (hh < 1.2) continue;
      const a = deg * D2R, p = grp('Pilar', [Math.cos(a) * R.bridge, 0, Math.sin(a) * R.bridge], { rot: [0, -a, 0] });
      p.add(nd('Tiang pilar', { mesh: GEO.cyl, mat: mat('concrete', { uv: [1, 2], spec: 0.2 }), pos: [0, hh / 2, 0], scl: [0.36, hh, 0.36], info: 'Silinder beton putih' }));
      pil.add(p);
    }
    sk.add(pil);
    root.add(sk);

    /* ===== Fasilitas sekitar ===== */
    const fs = grp('Fasilitas sekitar', [0, 0, 0]);
    const pos = grp('Pos jaga', [onRoad(AD, 31, -12.5)[0], 0, onRoad(AD, 31, -12.5)[1]], { rot: [0, -AD, 0], info: 'Pos satpam biru dengan atap putih' });
    pos.add(nd('Dinding pos', { mesh: GEO.box, mat: mat(null, { color: [0.3, 0.55, 0.85], spec: 0.5, shine: 40 }), pos: [0, 1.2, 0], scl: [3, 2.4, 2.2] }));
    pos.add(nd('Atap pos', { mesh: GEO.box, mat: mat('concrete'), pos: [0, 2.5, 0], scl: [3.5, 0.2, 2.7] }));
    pos.add(nd('Jendela pos', { mesh: GEO.box, mat: mat(null, { color: [0.12, 0.18, 0.28], spec: 1, shine: 90 }), pos: [0, 1.4, 1.11], scl: [2.2, 0.9, 0.04] }));
    fs.add(pos);

    const bb = grp('Baliho', [0, 0, 0]);
    for (const [deg, rr] of [[-8, 31]]) {
      const a = deg * D2R, b = grp('Baliho', [Math.cos(a) * rr, 0, Math.sin(a) * rr], { rot: [0, Math.PI / 2 - a, 0] });
      b.add(nd('Tiang baliho', { mesh: GEO.cyl, mat: mat(null, { color: [0.4, 0.4, 0.42] }), pos: [0, 1.8, 0], scl: [0.16, 3.6, 0.16] }));
      b.add(nd('Panel baliho', { mesh: GEO.box, mat: mat('board', { spec: 0.2 }), pos: [0, 4.3, 0], scl: [6.4, 3.0, 0.2], info: 'Papan bertekstur logo dan teks' }));
      bb.add(b);
    }
    fs.add(bb);

    const wl = grp('Pagar tembok', [onRoad(AD, 36, 18)[0], 0, onRoad(AD, 36, 18)[1]], { rot: [0, -AD, 0], info: 'Tembok bata krem dengan pilaster' });
    wl.add(nd('Tembok', { mesh: GEO.box, mat: mat('wall', { uv: [6, 1] }), pos: [0, 0.9, 0], scl: [20, 1.8, 0.5] }));
    for (let i = -4; i <= 4; i++) wl.add(nd('Pilaster', { mesh: GEO.box, mat: mat('wall'), pos: [i * 2.5, 1.1, 0], scl: [0.7, 2.2, 0.8] }));
    fs.add(wl);

    const flags = grp('Tiang bendera', [0, 0, 0]);
    for (const [x, z] of [onRoad(AD, 27, 19), onRoad(AD, 28.5, 22.5)]) {
      const f = grp('Tiang bendera', [x, 0, z], { rot: [0, 0.3, 0] });
      f.add(nd('Tiang', { mesh: GEO.cyl, mat: mat(null, { color: [0.78, 0.78, 0.8], spec: 0.5 }), pos: [0, 3.5, 0], scl: [0.08, 7, 0.08] }));
      f.add(nd('Bendera', { mesh: GEO.flag, mat: mat('flag', { wave: 0.28, spec: 0 }), pos: [0.05, 6.1, 0], cast: false, info: 'Grid kain, bergelombang lewat vertex shader' }));
      flags.add(f);
    }
    fs.add(flags);

    const tl = grp('Tiang listrik', [onRoad(AD, 33, 9)[0], 0, onRoad(AD, 33, 9)[1]]);
    tl.add(nd('Tiang beton', { mesh: GEO.cyl, mat: mat('concrete', { color: [0.7, 0.7, 0.68] }), pos: [0, 4.5, 0], scl: [0.17, 9, 0.17] }));
    tl.add(nd('Palang kabel', { mesh: GEO.box, mat: mat(null, { color: [0.3, 0.3, 0.32] }), pos: [0, 8.4, 0], scl: [0.1, 0.1, 2.4] }));
    fs.add(tl);
    root.add(fs);

    /* ===== Tulisan 3D tepi bundaran + papan reklame ===== */
    const tepi = grp('Tulisan 3D tepi bundaran + papan reklame', [0, 0, 0], { info: 'Tulisan kedua INSTITUT TEKNOLOGI SEPULUH NOPEMBER di tanah sisi barat' });
    {
      const Rt = 27, tcT = 199 * D2R, SPN = 63, arcT = SPN * D2R * Rt;
      for (let k = 0; k < 30; k++) {
        const th = tcT + (k / 29 - 0.5) * SPN * D2R, seg = arcT / 29 * 1.08;
        tepi.add(nd('Trotoar huruf', { mesh: GEO.box, mat: mat('concrete', { color: [0.5, 0.5, 0.48], uv: [1, 1] }), pos: [Rt * Math.cos(th), 0.12, Rt * Math.sin(th)], rot: [0, -th + Math.PI / 2, 0], scl: [seg, 0.24, 1.3], cast: false }));
      }
      buildLetters(tepi, 'Huruf 3D tanah', Rt, 0.62, 0.55, tcT, arcT, 0, 0, true, { color: [0.96, 0.95, 0.9], tk: 1.9, feet: true });
      const pa = 168 * D2R, pr = 37.5, bx = pr * Math.cos(pa), bz = pr * Math.sin(pa);
      const ddx = 4 - bx, ddz = 34 - bz, face = Math.atan2(ddx, ddz);
      const bd = grp('Papan reklame', [bx, 0, bz], { rot: [0, face, 0] });
      bd.add(nd('Tiang kiri', { mesh: GEO.cyl, mat: mat('concrete', { color: [0.8, 0.8, 0.8] }), pos: [-3.2, 3.2, -0.1], scl: [0.7, 6.45, 0.7] }));
      bd.add(nd('Tiang kanan', { mesh: GEO.cyl, mat: mat('concrete', { color: [0.8, 0.8, 0.8] }), pos: [3.2, 3.2, -0.1], scl: [0.7, 6.45, 0.7] }));
      bd.add(nd('Rangka papan', { mesh: GEO.box, mat: mat('concrete', { color: [0.7, 0.7, 0.72] }), pos: [0, 9.2, 0], scl: [10.6, 5.6, 0.5] }));
      bd.add(nd('Muka iklan', { mesh: GEO.box, mat: mat('ad', { spec: 0.25, shine: 30 }), pos: [0, 9.2, 0.27], scl: [10, 5, 0.06], cast: false }));
      tepi.add(bd);
    }
    fs.add(tepi);

    /* ===== Gerbang masuk ITS ===== */
    const gerbang = grp('Gerbang masuk ITS', [0, 0, 0], { info: 'Gerbang di jalan masuk ITS: menara rangka baja, spanduk, pagar tanaman' });
    {
      const tg = new Geo(), TW = 3.6, TD = 0.9, TH = 15;
      const bar = (a, b, th) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz), ex = [dx / L, dy / L, dz / L];
        let up = Math.abs(ex[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        let ey = [ex[1] * up[2] - ex[2] * up[1], ex[2] * up[0] - ex[0] * up[2], ex[0] * up[1] - ex[1] * up[0]]; const l1 = Math.hypot(...ey); ey = ey.map(v => v / l1);
        const ez = [ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], ex[0] * ey[1] - ex[1] * ey[0]];
        const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], h = [L / 2, th / 2, th / 2];
        const corner = (sx, sy, sz) => [0, 1, 2].map(k => c[k] + ex[k] * h[0] * sx + ey[k] * h[1] * sy + ez[k] * h[2] * sz);
        const faces = [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1], ex, 1], [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1], ex, -1],
          [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], ey, 1], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], ey, -1],
          [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], ez, 1], [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], ez, -1]];
        for (const f of faces) { const n = f[4], sg = f[5]; const ids = f.slice(0, 4).map((q, i) => { const p = corner(q[0], q[1], q[2]); return tg.v(p[0], p[1], p[2], n[0] * sg, n[1] * sg, n[2] * sg, i % 3 ? 1 : 0, i > 1 ? 1 : 0); }); tg.quad(ids[0], ids[1], ids[2], ids[3]); }
      };
      const xs = [-TW / 2, TW / 2], zs = [-TD / 2, TD / 2];
      for (const x of xs) for (const z of zs) bar([x, 0, z], [x, TH, z], 0.14);
      const step = 1.5, n = Math.floor(TH / step);
      for (let k = 0; k <= n; k++) { const y = k * step; for (const z of zs) bar([xs[0], y, z], [xs[1], y, z], 0.09); for (const x of xs) bar([x, y, zs[0]], [x, y, zs[1]], 0.09); }
      for (let k = 0; k < n; k++) { const y0 = k * step, y1 = (k + 1) * step, f = k % 2 ? 1 : -1;
        for (const z of zs) { bar([f * TW / 2, y0, z], [-f * TW / 2, y1, z], 0.07); bar([-f * TW / 2, y0, z], [f * TW / 2, y1, z], 0.07); }
        for (const x of xs) bar([x, y0, zs[0]], [x, y1, zs[1]], 0.06); }
      const metal = mat(null, { color: [0.78, 0.8, 0.82], spec: 0.9, shine: 60 });
      const along = 46, lats = [-12.2, 12.2];
      const tower = (nm, lat, al2, lean) => {
        const p = onRoad(AB, al2, lat), t = grp(nm, [p[0], 0, p[1]], { rot: [0, -AB + Math.PI / 2, 0] });
        t.add(nd('Alas beton', { mesh: GEO.box, mat: mat('concrete', { color: [0.9, 0.9, 0.88], uv: [2, 1] }), pos: [0, 0.6, 0], scl: [4.6, 1.2, 2.4] }));
        t.add(nd('Cincin pedestal', { mesh: GEO.box, mat: mat('concrete'), pos: [0, 1.4, 0], scl: [4.1, 0.4, 1.8] }));
        const fr = grp('Rangka menara', [0, 1.6, 0], { rot: [0, 0, lean] }); fr.add(nd('Rangka baja', { mesh: tg, mat: metal })); t.add(fr);
        return t;
      };
      gerbang.add(tower('Menara kiri luar', lats[0], along, 0.02), tower('Menara kiri dalam', lats[0], along + 6, -0.03), tower('Menara kanan luar', lats[1], along, -0.02), tower('Menara kanan dalam', lats[1], along + 6, 0.03));

      const med = grp('Tiang bendera median', [0, 0, 0]);
      ['flag', 'flag2', 'flag', 'flag2', 'flag'].forEach((tx, i) => {
        const p = onRoad(AB, along - 1.2 + (i - 2) * 0.1, (i - 2) * 1.0), f = grp('Tiang bendera', [p[0], 0, p[1]], { rot: [0, -AB + Math.PI / 2 + 0.3 * (i - 2), 0] });
        const h = 8.5 + (i % 2) * 1.2;
        f.add(nd('Tiang', { mesh: GEO.cyl, mat: mat(null, { color: [0.85, 0.86, 0.88], spec: 0.6 }), pos: [0, h / 2, 0], scl: [0.07, h, 0.07] }));
        f.add(nd('Bendera', { mesh: GEO.flag, mat: mat(tx, { wave: 0.28, spec: 0 }), pos: [0.05, h - 0.9, 0], scl: [0.8, 0.7, 1] }));
        med.add(f);
      });
      gerbang.add(med);
    }
    rd.add(gerbang);

    /* ===== Kendaraan ===== */
    const veh = grp('Kendaraan', [0, 0, 0], { info: 'Semua mobil dianimasikan lewat jalur' });
    const cols = [[0.95, 0.95, 0.95], [0.08, 0.08, 0.1], [0.62, 0.64, 0.68], [0.2, 0.3, 0.6], [0.75, 0.12, 0.12], [0.9, 0.9, 0.9]];
    let ci = 0;
    const add = (path, n, speed, off) => { for (let i = 0; i < n; i++) { const c = makeCar(path, off + i * path.L / n, speed * (0.92 + rn() * 0.16), cols[ci++ % cols.length]); veh.add(c); out.cars.push(c); } };
    const ringA = ringPath(17.7), ringB = ringPath(18.7);
    add(ringA, 2, 4.2, 3); add(ringB, 2, 5.2, 11);
    add(throughPath(AD, 4.0, 17.7), 2, 7, 10); add(throughPath(AD, 6.6, 18.7), 2, 8.5, 60);
    add(throughPath(AR, 2.3, 17.7), 1, 6.5, 80); add(throughPath(AL, 2.3, 18.7), 1, 6.8, 40);
    add(throughPath(AB, 4.2, 17.7), 2, 7.2, 30); add(throughPath(AB, 6.4, 18.7), 1, 8, 90);
    root.add(veh);

    root.finalize();
    out.root = root;
    out.followCar = out.cars[0] || root;
    return root;
  };

  G.SceneLib = out;
})(window);