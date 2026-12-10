/* lib.js : matematika matriks, pembuat geometri, dan scene graph (tanpa library luar) */
(function (G) {
  "use strict";

  /* Matriks 4x4 */
  const M4 = {
    identity() {
      const m = new Float32Array(16);
      m[0] = m[5] = m[10] = m[15] = 1;
      return m;
    },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        const b0 = b[c * 4],
          b1 = b[c * 4 + 1],
          b2 = b[c * 4 + 2],
          b3 = b[c * 4 + 3];
        for (let r = 0; r < 4; r++)
          o[c * 4 + r] =
            a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3;
      }
      return o;
    },
    translation(x, y, z) {
      const m = M4.identity();
      m[12] = x;
      m[13] = y;
      m[14] = z;
      return m;
    },
    scaling(x, y, z) {
      const m = M4.identity();
      m[0] = x;
      m[5] = y;
      m[10] = z;
      return m;
    },
    rotX(a) {
      const m = M4.identity(),
        c = Math.cos(a),
        s = Math.sin(a);
      m[5] = c;
      m[6] = s;
      m[9] = -s;
      m[10] = c;
      return m;
    },
    rotY(a) {
      const m = M4.identity(),
        c = Math.cos(a),
        s = Math.sin(a);
      m[0] = c;
      m[2] = -s;
      m[8] = s;
      m[10] = c;
      return m;
    },
    rotZ(a) {
      const m = M4.identity(),
        c = Math.cos(a),
        s = Math.sin(a);
      m[0] = c;
      m[1] = s;
      m[4] = -s;
      m[5] = c;
      return m;
    },
    perspective(fovy, aspect, n, f) {
      const m = new Float32Array(16),
        t = 1 / Math.tan(fovy / 2);
      m[0] = t / aspect;
      m[5] = t;
      m[10] = (f + n) / (n - f);
      m[11] = -1;
      m[14] = (2 * f * n) / (n - f);
      return m;
    },
    ortho(l, r, b, t, n, f) {
      const m = M4.identity();
      m[0] = 2 / (r - l);
      m[5] = 2 / (t - b);
      m[10] = -2 / (f - n);
      m[12] = -(r + l) / (r - l);
      m[13] = -(t + b) / (t - b);
      m[14] = -(f + n) / (f - n);
      return m;
    },
    lookAt(e, t, up) {
      let zx = e[0] - t[0],
        zy = e[1] - t[1],
        zz = e[2] - t[2];
      let l = Math.hypot(zx, zy, zz) || 1;
      zx /= l;
      zy /= l;
      zz /= l;
      let xx = up[1] * zz - up[2] * zy,
        xy = up[2] * zx - up[0] * zz,
        xz = up[0] * zy - up[1] * zx;
      l = Math.hypot(xx, xy, xz) || 1;
      xx /= l;
      xy /= l;
      xz /= l;
      const yx = zy * xz - zz * xy,
        yy = zz * xx - zx * xz,
        yz = zx * xy - zy * xx;
      const m = new Float32Array(16);
      m[0] = xx;
      m[1] = yx;
      m[2] = zx;
      m[4] = xy;
      m[5] = yy;
      m[6] = zy;
      m[8] = xz;
      m[9] = yz;
      m[10] = zz;
      m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
      m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
      m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
      m[15] = 1;
      return m;
    },
    /* inverse transpose 3x3 untuk normal */
    normalMat(m) {
      const c0 = [m[0], m[1], m[2]],
        c1 = [m[4], m[5], m[6]],
        c2 = [m[8], m[9], m[10]];
      const cr = (a, b) => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      ];
      const n0 = cr(c1, c2),
        n1 = cr(c2, c0),
        n2 = cr(c0, c1);
      let det = c0[0] * n0[0] + c0[1] * n0[1] + c0[2] * n0[2];
      const o = new Float32Array(9);
      if (Math.abs(det) < 1e-12) {
        o[0] = o[4] = o[8] = 1;
        return o;
      }
      det = 1 / det;
      for (let i = 0; i < 3; i++) {
        o[i] = n0[i] * det;
        o[3 + i] = n1[i] * det;
        o[6 + i] = n2[i] * det;
      }
      return o;
    },
  };

  /* Geometri */
  class Geo {
    constructor() {
      this.p = [];
      this.n = [];
      this.t = [];
      this.i = [];
      this.gpu = null;
    }
    v(x, y, z, nx, ny, nz, u, v) {
      this.p.push(x, y, z);
      this.n.push(nx, ny, nz);
      this.t.push(u, v);
      return this.p.length / 3 - 1;
    }
    quad(a, b, c, d) {
      this.i.push(a, b, c, a, c, d);
    }
    upload(gl) {
      if (this.gpu) return this.gpu;
      const n = this.p.length / 3;
      if (n > 65535) throw new Error("Mesh terlalu besar");
      const data = new Float32Array(n * 8);
      for (let k = 0; k < n; k++) {
        data.set(
          [
            this.p[k * 3],
            this.p[k * 3 + 1],
            this.p[k * 3 + 2],
            this.n[k * 3],
            this.n[k * 3 + 1],
            this.n[k * 3 + 2],
            this.t[k * 2],
            this.t[k * 2 + 1],
          ],
          k * 8,
        );
      }
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(this.i),
        gl.STATIC_DRAW,
      );
      this.gpu = { vbo, ibo, count: this.i.length };
      return this.gpu;
    }
    get vertCount() {
      return this.p.length / 3;
    }

    /* kotak 1x1x1 di pusat */
    static box() {
      const g = new Geo();
      const F = [
        [
          [1, 0, 0],
          [0, 0, -1],
          [0, 1, 0],
        ],
        [
          [-1, 0, 0],
          [0, 0, 1],
          [0, 1, 0],
        ],
        [
          [0, 1, 0],
          [1, 0, 0],
          [0, 0, -1],
        ],
        [
          [0, -1, 0],
          [1, 0, 0],
          [0, 0, 1],
        ],
        [
          [0, 0, 1],
          [1, 0, 0],
          [0, 1, 0],
        ],
        [
          [0, 0, -1],
          [-1, 0, 0],
          [0, 1, 0],
        ],
      ];
      for (const [n, a, b] of F) {
        const cs = [
          [-1, -1, 0, 0],
          [1, -1, 1, 0],
          [1, 1, 1, 1],
          [-1, 1, 0, 1],
        ];
        const ids = cs.map(([s, t, u, v]) =>
          g.v(
            (n[0] + a[0] * s + b[0] * t) * 0.5,
            (n[1] + a[1] * s + b[1] * t) * 0.5,
            (n[2] + a[2] * s + b[2] * t) * 0.5,
            n[0],
            n[1],
            n[2],
            u,
            1 - v,
          ),
        );
        g.quad(ids[0], ids[1], ids[2], ids[3]);
      }
      return g;
    }
    /* silinder/kerucut tinggi 1 (y -0.5..0.5) */
    static cylinder(rt, rb, seg, caps) {
      const g = new Geo();
      const ny = rb - rt;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a);
        const l = Math.hypot(1, ny);
        g.v(rb * c, -0.5, rb * s, c / l, ny / l, s / l, i / seg, 0);
        g.v(rt * c, 0.5, rt * s, c / l, ny / l, s / l, i / seg, 1);
      }
      for (let i = 0; i < seg; i++)
        g.quad(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1);
      if (caps) {
        for (const [y, r, ny2] of [
          [0.5, rt, 1],
          [-0.5, rb, -1],
        ]) {
          if (r <= 0) continue;
          const c0 = g.v(0, y, 0, 0, ny2, 0, 0.5, 0.5);
          const first = g.p.length / 3;
          for (let i = 0; i <= seg; i++) {
            const a = (i / seg) * Math.PI * 2,
              c = Math.cos(a),
              s = Math.sin(a);
            g.v(r * c, y, r * s, 0, ny2, 0, 0.5 + 0.5 * c, 0.5 + 0.5 * s);
          }
          for (let i = 0; i < seg; i++) g.i.push(c0, first + i, first + i + 1);
        }
      }
      return g;
    }
    /* bola */
    static sphere(seg, rings) {
      const g = new Geo();
      for (let j = 0; j <= rings; j++) {
        const ph = (j / rings) * Math.PI,
          y = Math.cos(ph),
          r = Math.sin(ph);
        for (let i = 0; i <= seg; i++) {
          const th = (i / seg) * Math.PI * 2,
            x = r * Math.cos(th),
            z = r * Math.sin(th);
          g.v(x, y, z, x, y, z, i / seg, j / rings);
        }
      }
      for (let j = 0; j < rings; j++)
        for (let i = 0; i < seg; i++) {
          const a = j * (seg + 1) + i,
            b = a + seg + 1;
          g.quad(a, b, b + 1, a + 1);
        }
      return g;
    }
    /* cakram radius 1 menghadap +Y, uv planar */
    static disc(seg) {
      const g = new Geo();
      const c0 = g.v(0, 0, 0, 0, 1, 0, 0.5, 0.5);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a);
        g.v(c, 0, s, 0, 1, 0, 0.5 + 0.5 * c, 0.5 + 0.5 * s);
      }
      for (let i = 0; i < seg; i++) g.i.push(c0, 1 + i, 2 + i);
      return g;
    }
    /* cincin datar r0..r1, uv planar terhadap diameter luar */
    static annulus(r0, r1, seg) {
      const g = new Geo();
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a);
        g.v(
          r0 * c,
          0,
          r0 * s,
          0,
          1,
          0,
          0.5 + (r0 * c) / (2 * r1),
          0.5 + (r0 * s) / (2 * r1),
        );
        g.v(r1 * c, 0, r1 * s, 0, 1, 0, 0.5 + c * 0.5, 0.5 + s * 0.5);
      }
      for (let i = 0; i < seg; i++)
        g.quad(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      return g;
    }
    /* bidang datar 1x1 di XZ, uv 0..1 */
    static plane() {
      const g = new Geo();
      g.quad(
        g.v(-0.5, 0, -0.5, 0, 1, 0, 0, 0),
        g.v(0.5, 0, -0.5, 0, 1, 0, 1, 0),
        g.v(0.5, 0, 0.5, 0, 1, 0, 1, 1),
        g.v(-0.5, 0, 0.5, 0, 1, 0, 0, 1),
      );
      return g;
    }
    /* bendera */
    static flag(w, h, nx, ny) {
      const g = new Geo();
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++)
          g.v((i / nx) * w, (0.5 - j / ny) * h, 0, 0, 0, 1, i / nx, j / ny);
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i;
          g.quad(a, a + 1, a + nx + 2, a + nx + 1);
        }
      return g;
    }
    /* marka jalan pada y=0 */
    static dashedRing(r, w, count, fill) {
      const g = new Geo();
      for (let k = 0; k < count; k++) {
        const a0 = (k / count) * Math.PI * 2,
          a1 = a0 + (fill / count) * Math.PI * 2;
        const pts = [
          [r - w / 2, a0],
          [r + w / 2, a0],
          [r + w / 2, a1],
          [r - w / 2, a1],
        ];
        const ids = pts.map(([rr, a]) =>
          g.v(rr * Math.cos(a), 0, rr * Math.sin(a), 0, 1, 0, 0.5, 0.5),
        );
        g.quad(ids[0], ids[1], ids[2], ids[3]);
      }
      return g;
    }
    /* profil persegi sweep */
    static roundRect(w, h, rad, seg) {
      const pts = [];
      const cs = [
        [w / 2 - rad, h / 2 - rad, 0],
        [-w / 2 + rad, h / 2 - rad, Math.PI / 2],
        [-w / 2 + rad, -h / 2 + rad, Math.PI],
        [w / 2 - rad, -h / 2 + rad, Math.PI * 1.5],
      ];
      for (const [cx, cy, a0] of cs)
        for (let s = 0; s <= seg; s++) {
          const a = a0 + ((s / seg) * Math.PI) / 2;
          pts.push({
            dr: cx + rad * Math.cos(a),
            y: cy + rad * Math.sin(a),
            nr: Math.cos(a),
            ny: Math.sin(a),
          });
        }
      pts.push(Object.assign({}, pts[0]));
      return pts;
    }
    /* sapu profil (jembatan melengkung) */
    static sweepArc(profile, R, yc, a0, a1, segs, uLen) {
      const g = new Geo(),
        K = profile.length;
      for (let s = 0; s <= segs; s++) {
        const th = a0 + ((a1 - a0) * s) / segs,
          ct = Math.cos(th),
          st = Math.sin(th);
        profile.forEach((p, k) => {
          const r = R + p.dr;
          g.v(
            r * ct,
            yc + p.y,
            r * st,
            p.nr * ct,
            p.ny,
            p.nr * st,
            (s / segs) * uLen,
            k / (K - 1),
          );
        });
      }
      for (let s = 0; s < segs; s++)
        for (let k = 0; k < K - 1; k++) {
          const a = s * K + k,
            b = (s + 1) * K + k;
          g.quad(a, b, b + 1, a + 1);
        }

      for (const [th, sign] of [
        [a0, -1],
        [a1, 1],
      ]) {
        const ct = Math.cos(th),
          st = Math.sin(th),
          nx = -st * sign,
          nz = ct * sign;
        const mid = g.v(R * ct, yc, R * st, nx, 0, nz, 0.5, 0.5);
        const first = g.p.length / 3;
        profile.forEach((p) =>
          g.v((R + p.dr) * ct, yc + p.y, (R + p.dr) * st, nx, 0, nz, 0.5, 0.5),
        );
        for (let k = 0; k < K - 1; k++) g.i.push(mid, first + k, first + k + 1);
      }
      return g;
    }
    /* pita vertikal mengikuti busur (untuk tulisan) */
    static ribbon(R, y0, y1, a0, a1, segs, flipU, inward) {
      const sg = inward ? -1 : 1;
      const g = new Geo();
      for (let s = 0; s <= segs; s++) {
        const th = a0 + ((a1 - a0) * s) / segs,
          ct = Math.cos(th),
          st = Math.sin(th);
        const u = flipU ? 1 - s / segs : s / segs;
        g.v(R * ct, y0, R * st, sg * ct, 0, sg * st, u, 1);
        g.v(R * ct, y1, R * st, sg * ct, 0, sg * st, u, 0);
      }
      for (let s = 0; s < segs; s++)
        g.quad(s * 2, s * 2 + 2, s * 2 + 3, s * 2 + 1);
      return g;
    }
  }

  /* Scene graph */
  class Node {
    constructor(name, o) {
      o = o || {};
      this.name = name;
      this.kind = o.kind || name;
      this.info = o.info || "";
      this.mesh = o.mesh || null;
      this.mat = o.mat || null;
      this.pos = o.pos || [0, 0, 0];
      this.rot = o.rot || [0, 0, 0];
      this.scl = o.scl || [1, 1, 1];
      this.cast = this.mesh ? o.cast !== false : false;
      this.update = o.update || null;
      this.children = [];
      this.parent = null;
      this.world = M4.identity();
      this.nmat = M4.normalMat(this.world);
      this._done = false;
      this.subDyn = false;
    }
    add() {
      for (const c of arguments) {
        c.parent = this;
        this.children.push(c);
      }
      return this;
    }
    local() {
      let m = M4.translation(this.pos[0], this.pos[1], this.pos[2]);
      if (this.rot[1]) m = M4.mul(m, M4.rotY(this.rot[1]));
      if (this.rot[0]) m = M4.mul(m, M4.rotX(this.rot[0]));
      if (this.rot[2]) m = M4.mul(m, M4.rotZ(this.rot[2]));
      const s = this.scl;
      if (s[0] !== 1 || s[1] !== 1 || s[2] !== 1)
        m = M4.mul(m, M4.scaling(s[0], s[1], s[2]));
      return m;
    }
    finalize() {
      this.subDyn = !!this.update;
      for (const c of this.children) {
        c.finalize();
        if (c.subDyn) this.subDyn = true;
      }
      return this.subDyn;
    }
    updateWorld(pw, force, t, dt) {
      let changed = force;
      if (this.update) {
        this.update(this, t, dt);
        changed = true;
      }
      if (!this._done || changed) {
        const l = this.local();
        this.world = pw ? M4.mul(pw, l) : l;
        if (this.mesh) this.nmat = M4.normalMat(this.world);
        this._done = true;
        changed = true;
      } else if (!this.subDyn) return;
      for (const c of this.children) c.updateWorld(this.world, changed, t, dt);
    }
    walk(fn) {
      fn(this);
      for (const c of this.children) c.walk(fn);
    }
  }

  G.GL3 = { M4, Geo, Node };
})(window);
