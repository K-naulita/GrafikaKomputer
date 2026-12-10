/* app.js : renderer WebGL (Phong + shadow map), kamera, pencahayaan siang/malam, UI */
(function (G) {
  "use strict";
  const { M4 } = G.GL3;
  const $ = (s) => document.querySelector(s);
  const canvas = $("#glcanvas");
  const gl = canvas.getContext("webgl", { antialias: true, alpha: false });
  if (!gl) {
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<p style="color:red;padding:1rem">WebGL tidak tersedia di browser ini.</p>',
    );
    return;
  }
  const depthExt = gl.getExtension("WEBGL_depth_texture");
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const SH = 2048;

  /* shader */
  const VS = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUV;
uniform mat4 uModel; uniform mat3 uNM; uniform mat4 uVP; uniform mat4 uLVP; uniform float uTime; uniform float uWave;
varying vec3 vW; varying vec3 vN; varying vec2 vUV; varying vec4 vLP;
void main(){
  vec3 p=aPos;
  if(uWave>0.0){ p.z += sin(aUV.x*9.0-uTime*4.0+aUV.y*2.5)*aUV.x*uWave; p.y += sin(aUV.x*7.0-uTime*3.0)*aUV.x*0.05; }
  vec4 w=uModel*vec4(p,1.0);
  vW=w.xyz; vN=uNM*aNor; vUV=aUV; vLP=uLVP*w;
  gl_Position=uVP*w;
}`;
  const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vW; varying vec3 vN; varying vec2 vUV; varying vec4 vLP;
uniform sampler2D uTex; uniform sampler2D uShadow;
uniform float uOne; uniform vec4 uColor; uniform vec2 uUVS; uniform float uSpec,uShine,uAlphaTest,uGlow,uLamp,uUnlit,uShadowOn,uTexel,uFogDen,uPLOn,uPLRange;
uniform vec3 uEmis,uCam,uLDir,uLCol,uAmbS,uAmbG,uFog,uPLCol; uniform vec3 uPLPos[8];
float shadowAt(vec3 N,vec3 L){
  vec3 p=vLP.xyz/vLP.w*0.5+0.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z>1.0) return 1.0;
  float ndl=max(dot(N,L),0.0);
  float bias=0.0007+0.0030*(1.0-ndl);
  float s=0.0;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){
    float d=texture2D(uShadow,p.xy+vec2(float(x),float(y))*uTexel).r;
    s+=(p.z-bias>d)?0.0:1.0;
  }
  return s/9.0;
}
void main(){
  vec4 tex=texture2D(uTex,vUV*uUVS);
  if(tex.a<uAlphaTest) discard;
  vec3 alb=tex.rgb*uColor.rgb;
  vec3 N=normalize(vN);
  vec3 V=normalize(uCam-vW); if(uOne>0.5&&dot(N,V)<0.0) discard; if(dot(N,V)<0.0) N=-N; vec3 L=normalize(uLDir);
  float ndl=max(dot(N,L),0.0);
  float sh=uShadowOn>0.5?shadowAt(N,L):1.0;
  vec3 amb=mix(uAmbG,uAmbS,N.y*0.5+0.5);
  vec3 H=normalize(L+V);
  float sp=pow(max(dot(N,H),0.0),uShine)*uSpec*step(0.0,ndl);
  vec3 col=alb*(amb+uLCol*ndl*sh)+uLCol*sp*sh;
  if(uPLOn>0.001){
    for(int i=0;i<8;i++){
      vec3 d=uPLPos[i]-vW; float dist=length(d); float att=clamp(1.0-dist/uPLRange,0.0,1.0); att*=att;
      vec3 Ld=d/max(dist,0.001); float nl=max(dot(N,Ld),0.0);
      col+=alb*uPLCol*nl*att*uPLOn*1.7;
      col+=uPLCol*pow(max(dot(N,normalize(Ld+V)),0.0),uShine)*uSpec*att*uPLOn*step(0.0,nl);
    }
  }
  col+=uEmis*(uGlow>0.5?uLamp:1.0);
  if(uUnlit>0.5) col=alb;
  float dd=length(uCam-vW); float f=1.0-exp(-pow(dd*uFogDen,2.0));
  col=mix(col,uFog,clamp(f,0.0,1.0));
  gl_FragColor=vec4(col,1.0);
}`;
  const VS_SH = `attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUV; uniform mat4 uModel; uniform mat4 uLVP; void main(){ gl_Position=uLVP*uModel*vec4(aPos,1.0); }`;
  const FS_SH = `precision mediump float; void main(){ gl_FragColor=vec4(1.0); }`;
  const VS_SKY = `attribute vec2 aP; varying vec2 vP; void main(){ vP=aP; gl_Position=vec4(aP,0.9999,1.0); }`;
  const FS_SKY = `
precision highp float;
varying vec2 vP;
uniform vec3 uF,uR,uU,uSun,uZen,uHor,uSunCol; uniform float uTY,uAsp,uTime,uNight;
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*vn(p); p*=2.03; a*=0.5; } return s; }
void main(){
  vec3 d=normalize(uF+vP.x*uR*uTY*uAsp+vP.y*uU*uTY);
  float h=clamp(d.y,0.0,1.0);
  vec3 col=mix(uHor,uZen,pow(h,0.55));
  float s=max(dot(d,uSun),0.0);
  col+=uSunCol*(pow(s,600.0)*3.0+pow(s,12.0)*0.18);
  if(d.y>0.01){
    vec2 q=d.xz/(d.y+0.18)*0.9+vec2(uTime*0.012,0.0);
    float n=fb(q*1.7);
    float c=smoothstep(0.5,0.78,n)*smoothstep(0.0,0.25,d.y);
    vec3 cc=mix(vec3(1.0),vec3(0.18,0.2,0.3),uNight)*mix(1.0,0.75,smoothstep(0.62,0.9,n));
    col=mix(col,cc*mix(vec3(1.0),uHor*1.2,0.15),c*0.85);
  }
  if(uNight>0.3&&d.y>0.0){ float st=step(0.9975,h21(floor(d.xz/(d.y+0.2)*220.0))); col+=st*(uNight-0.3)*0.9; }
  gl_FragColor=vec4(col,1.0);
}`;
  function prog(vs, fs, binds) {
    const mk = (t, s) => {
      const sh = gl.createShader(t);
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    (binds || []).forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const nm = gl.getActiveUniform(p, i).name.replace("[0]", "");
      u[nm] = gl.getUniformLocation(p, nm);
    }
    return { p, u };
  }
  const P = prog(VS, FS, ["aPos", "aNor", "aUV"]);
  const PS = prog(VS_SH, FS_SH, ["aPos", "aNor", "aUV"]);
  const PK = prog(VS_SKY, FS_SKY, ["aP"]);

  /* tekstur  */
  const texDefs = G.makeTextures(),
    TEX = {};
  for (const k in texDefs) {
    const t = gl.createTexture(),
      d = texDefs[k];
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d.c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = d.clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (aniso)
      gl.texParameterf(
        gl.TEXTURE_2D,
        aniso.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)),
      );
    TEX[k] = t;
  }

  /* shadow map */
  let shadowFBO = null,
    shadowTex = null;
  if (depthExt) {
    shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT,
      SH,
      SH,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const col = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, col);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      SH,
      SH,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    shadowFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      col,
      0,
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      shadowTex,
      0,
    );
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      shadowFBO = null;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const shadowOK = !!shadowFBO;
  if (!shadowOK) {
    const c = $("#chkShadow");
    if (c) {
      c.checked = false;
      c.disabled = true;
    }
  }

  /* scene */
  const root = G.SceneLib.build();
  const drawList = [];
  let nodeCount = 0,
    meshCount = 0,
    tris = 0;
  root.walk((n) => {
    nodeCount++;
    if (n.mesh) {
      drawList.push(n);
      meshCount++;
      tris += n.mesh.i.length / 3;
    }
  });
  drawList.forEach((n) => n.mesh.upload(gl));
  const castList = drawList.filter((n) => n.cast);
  const skyBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );

  /*pencahayaan siang/malam*/
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const sm = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  function lighting(h) {
    const a = ((h - 6) / 12) * Math.PI,
      sinA = Math.sin(a);
    let sd = [Math.cos(a), Math.sin(a), 0.3];
    const l = Math.hypot(...sd);
    sd = sd.map((v) => v / l);
    const day = sm(-0.04, 0.22, sinA);
    const sunset = 1 - sm(0.05, 0.45, sinA);
    const warm = mix([1.0, 0.95, 0.86], [1.0, 0.55, 0.28], sunset);
    const moonDir = [-sd[0], Math.abs(sd[1]) + 0.35, sd[2]];
    const ml = Math.hypot(...moonDir);
    const dir = day > 0.15 ? sd : moonDir.map((v) => v / ml);
    const lcol = mix(
      [0.2, 0.26, 0.45],
      warm.map((v) => v * 0.95),
      day,
    );
    const horDay = mix([0.84, 0.91, 0.97], [1.0, 0.62, 0.38], sunset * 0.85);
    return {
      sunDir: sd,
      dir,
      lcol,
      day,
      lamp: sm(0.35, 0.02, sinA),
      ambS: mix([0.06, 0.08, 0.18], [0.5, 0.6, 0.78], day).map(
        (v) => v * mix([1], [1.0], 0)[0],
      ),
      ambG: mix([0.03, 0.03, 0.05], [0.36, 0.34, 0.26], day),
      zen: mix([0.01, 0.02, 0.08], [0.2, 0.46, 0.88], day),
      hor: mix([0.04, 0.06, 0.14], horDay, day),
      sunCol: mix([0, 0, 0], warm, day),
    };
  }

  /* kamera */
  const PT = G.SceneLib.points,
    yawTo = (p) => Math.atan2(-p[1], -p[0]);
  const PRE = {
    front: { yaw: 1.48, pitch: 0.32, dist: 46, tx: 2, ty: 3, tz: 10, fov: 44 },
    top: {
      yaw: Math.PI / 2,
      pitch: 1.55,
      dist: 47,
      tx: 0,
      ty: 0,
      tz: 0,
      fov: 45,
    },
    tulisan: {
      yaw: 0.42 + 0.55,
      pitch: 0.1,
      dist: 17,
      tx: -24.6,
      ty: 1.4,
      tz: -11,
      fov: 50,
    },
    rektor: {
      yaw: yawTo(PT.rektor) + 0.35,
      pitch: 0.34,
      dist: 66,
      tx: PT.rektor[0] + -PT.rektor[0] * 0.18,
      ty: 6,
      tz: PT.rektor[1] + -PT.rektor[1] * 0.18,
      fov: 50,
    },
    tower: {
      yaw: yawTo(PT.tower) - 0.25,
      pitch: 0.28,
      dist: 150,
      tx: PT.tower[0],
      ty: 22,
      tz: PT.tower[1],
      fov: 50,
    },
    kota: { yaw: 1.2, pitch: 0.1, dist: 60, tx: 0, ty: 24, tz: -150, fov: 55 },
  };
  const cam = Object.assign({}, PRE.front),
    goal = Object.assign({}, PRE.front);
  let mode = "preset",
    camEye = [0, 0, 0],
    camFov = 52;
  const tourKeys = [
    [0, PRE.front],
    [4, Object.assign({}, PRE.front, { yaw: 0.8, dist: 52 })],
    [7, PRE.top],
    [11, Object.assign({}, PRE.top, { yaw: Math.PI / 2 + 0.5, dist: 46 })],
    [15, Object.assign({}, PRE.front, { yaw: 1.9, pitch: 0.25, dist: 70 })],
    [21, PRE.rektor],
    [
      26,
      Object.assign({}, PRE.rektor, { yaw: PRE.rektor.yaw - 0.7, dist: 52 }),
    ],
    [32, PRE.tower],
    [37, PRE.kota],
    [42, PRE.front],
  ];
  const ease = (t) => t * t * (3 - 2 * t);
  function tourState(t) {
    const T = tourKeys[tourKeys.length - 1][0];
    t = t % T;
    let i = 0;
    while (i < tourKeys.length - 2 && t >= tourKeys[i + 1][0]) i++;
    const [t0, a] = tourKeys[i],
      [t1, b] = tourKeys[i + 1],
      k = ease(Math.max(0, Math.min(1, (t - t0) / (t1 - t0))));
    const o = {};
    for (const key in a) o[key] = a[key] + (b[key] - a[key]) * k;
    return o;
  }
  function setMode(m, preset) {
    mode = m;
    if (preset) Object.assign(goal, PRE[preset]);
    document
      .querySelectorAll("[data-cam]")
      .forEach((b) =>
        b.classList.toggle(
          "on",
          b.dataset.cam === (m === "preset" ? preset : m),
        ),
      );
    const ph = $("#realPhoto");
    if (preset === "top") ph.src = "assets/foto-atas.jpg";
    else if (preset === "front" || m === "tour")
      ph.src = "assets/foto-depan.jpg";
    if (ph)
      $("#photoCap").textContent =
        preset === "top" ? "Foto asli, tampak atas" : "Foto asli, tampak depan";
  }

  /* input kamera */
  let drag = null;
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
    if (mode !== "free") {
      Object.assign(goal, mode === "tour" ? tourState(simT) : cam);
      mode = "free";
      document
        .querySelectorAll("[data-cam]")
        .forEach((b) => b.classList.toggle("on", b.dataset.cam === "free"));
    }
  });
  canvas.addEventListener("pointerup", () => (drag = null));
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.pan) {
      const s = goal.dist * 0.0016,
        cy = Math.cos(goal.yaw),
        sy = Math.sin(goal.yaw);
      goal.tx += sy * dx * s - cy * dy * s;
      goal.tz += -cy * dx * s - sy * dy * s;
    } else {
      goal.yaw -= dx * 0.006;
      goal.pitch = Math.max(0.03, Math.min(1.55, goal.pitch + dy * 0.005));
    }
    Object.assign(cam, goal);
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (mode !== "free") {
        Object.assign(goal, mode === "tour" ? tourState(simT) : cam);
        mode = "free";
      }
      goal.dist = Math.max(
        8,
        Math.min(220, goal.dist * Math.exp(e.deltaY * 0.001)),
      );
    },
    { passive: false },
  );
  /* keyboard: PgUp = maju, PgDown = mundur, panah = geser (aktif saat kursor di atas canvas) */
  let overCanvas = false;
  canvas.addEventListener("pointerenter", () => (overCanvas = true));
  canvas.addEventListener("pointerleave", () => (overCanvas = false));
  window.addEventListener("keydown", (e) => {
    if (!overCanvas && document.activeElement !== canvas) return;
    const K = {
      PageUp: [1, 0],
      PageDown: [-1, 0],
      ArrowUp: [1, 0],
      ArrowDown: [-1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }[e.key];
    if (!K) return;
    e.preventDefault();
    if (mode !== "free") {
      Object.assign(goal, mode === "tour" ? tourState(simT) : cam);
      mode = "free";
      document
        .querySelectorAll("[data-cam]")
        .forEach((b) => b.classList.toggle("on", b.dataset.cam === "free"));
    }
    const s = goal.dist * (e.shiftKey ? 0.12 : 0.05),
      cy = Math.cos(goal.yaw),
      sy = Math.sin(goal.yaw);
    goal.tx += -cy * K[0] * s - sy * K[1] * s;
    goal.tz += -sy * K[0] * s + cy * K[1] * s;
  });
  /* UI*/
  document.querySelectorAll("[data-cam]").forEach((b) =>
    b.addEventListener("click", () => {
      const m = b.dataset.cam;
      if (PRE[m]) setMode("preset", m);
      else if (m === "tour") {
        tourT0 = simT;
        setMode("tour");
      } else if (m === "follow") setMode("follow");
      else setMode("free");
      if (m === "free") {
        Object.assign(goal, cam);
      }
    }),
  );
  const timeEl = $("#time"),
    timeLab = $("#timeLabel");
  let hour = 10;
  function fmtH(h) {
    const hh = Math.floor(h),
      mm = Math.floor((h - hh) * 60);
    return String(hh).padStart(2, "0") + "." + String(mm).padStart(2, "0");
  }
  timeEl.addEventListener("input", () => {
    hour = parseFloat(timeEl.value);
    timeLab.textContent = fmtH(hour);
  });
  timeLab.textContent = fmtH(hour);

  /* render */
  let simT = 0,
    tourT0 = 0,
    last = 0,
    fpsAcc = 0,
    fpsN = 0;
  const lightV = new Float32Array(24);
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2),
      w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (
      canvas.width !== Math.round(w * dpr) ||
      canvas.height !== Math.round(h * dpr)
    ) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
  }
  function bindMesh(m) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
  }

  function frame(now) {
    now /= 1000;
    const dt = Math.min(0.1, now - last || 0.016);
    last = now;
    if ($("#chkAnim").checked) simT += dt;
    if ($("#chkCycle").checked) {
      hour += dt * 0.35;
      if (hour > 19.5) hour = 5.5;
      timeEl.value = hour;
      timeLab.textContent = fmtH(hour);
    }
    resize();
    root.updateWorld(null, false, simT, dt);

    /* kamera */
    const aspect = canvas.width / canvas.height;
    let eye, tgt, fov;
    const k = 1 - Math.exp(-dt * 3.2);
    if (mode === "tour") {
      Object.assign(cam, tourState(simT - tourT0));
    } else if (mode === "preset" || mode === "free") {
      let dy = goal.yaw - cam.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      cam.yaw += dy * k;
      for (const key of ["pitch", "dist", "tx", "ty", "tz", "fov"])
        cam[key] += (goal[key] - cam[key]) * k;
    }
    if (mode === "follow") {
      const w = G.SceneLib.followCar.world,
        hx = w[0],
        hz = w[2];
      const px = w[12],
        pz = w[14];
      eye = [px - hx * 6.5, 2.8, pz - hz * 6.5];
      tgt = [px + hx * 5, 1.2, pz + hz * 5];
      fov = 62;
    } else {
      const cp = Math.cos(cam.pitch);
      tgt = [cam.tx, cam.ty, cam.tz];
      fov = cam.fov;
      eye = [
        tgt[0] + cam.dist * cp * Math.cos(cam.yaw),
        tgt[1] + cam.dist * Math.sin(cam.pitch),
        tgt[2] + cam.dist * cp * Math.sin(cam.yaw),
      ];
    }
    const V = M4.lookAt(eye, tgt, [0, 1, 0]),
      Pm = M4.perspective((fov * Math.PI) / 180, aspect, 0.5, 700),
      VP = M4.mul(Pm, V);

    const L = lighting(hour);
    const useShadow = shadowOK && $("#chkShadow").checked && L.dir[1] > 0.12;
    /* matriks cahaya */
    const ld = L.dir,
      lc = [0, 0, 0],
      le = [lc[0] + ld[0] * 110, lc[1] + ld[1] * 110, lc[2] + ld[2] * 110];
    const LVP = M4.mul(
      M4.ortho(-62, 62, -62, 62, 1, 260),
      M4.lookAt(le, lc, Math.abs(ld[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0]),
    );

    if (useShadow) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
      gl.viewport(0, 0, SH, SH);
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.useProgram(PS.p);
      gl.uniformMatrix4fv(PS.u.uLVP, false, LVP);
      for (const n of castList) {
        gl.uniformMatrix4fv(PS.u.uModel, false, n.world);
        const m = n.mesh.gpu;
        bindMesh(m);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(L.hor[0], L.hor[1], L.hor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    /* langit */
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(PK.p);
    const f = [tgt[0] - eye[0], tgt[1] - eye[1], tgt[2] - eye[2]],
      fl = Math.hypot(...f);
    f[0] /= fl;
    f[1] /= fl;
    f[2] /= fl;
    let r = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0];
    const rl = Math.hypot(...r);
    r = r.map((v) => v / rl);
    const u = [
      r[1] * f[2] - r[2] * f[1],
      r[2] * f[0] - r[0] * f[2],
      r[0] * f[1] - r[1] * f[0],
    ];
    gl.uniform3fv(PK.u.uF, f);
    gl.uniform3fv(PK.u.uR, r);
    gl.uniform3fv(PK.u.uU, u);
    gl.uniform3fv(PK.u.uSun, L.sunDir);
    gl.uniform3fv(PK.u.uZen, L.zen);
    gl.uniform3fv(PK.u.uHor, L.hor);
    gl.uniform3fv(PK.u.uSunCol, L.sunCol);
    gl.uniform1f(PK.u.uTY, Math.tan((fov * Math.PI) / 360));
    gl.uniform1f(PK.u.uAsp, aspect);
    gl.uniform1f(PK.u.uTime, simT);
    gl.uniform1f(PK.u.uNight, 1 - L.day);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    /* objek */
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(P.p);
    const U = P.u;
    gl.uniformMatrix4fv(U.uVP, false, VP);
    gl.uniformMatrix4fv(U.uLVP, false, LVP);
    gl.uniform3fv(U.uCam, eye);
    gl.uniform3fv(U.uLDir, L.dir);
    gl.uniform3fv(
      U.uLCol,
      L.lcol.map((v) => v * 1.05),
    );
    gl.uniform3fv(U.uAmbS, L.ambS);
    gl.uniform3fv(U.uAmbG, L.ambG);
    gl.uniform3fv(U.uFog, L.hor);
    gl.uniform1f(U.uFogDen, 0.0042);
    gl.uniform1f(U.uTime, simT);
    gl.uniform1f(U.uLamp, L.lamp);
    gl.uniform1f(U.uShadowOn, useShadow ? 1 : 0);
    gl.uniform1f(U.uTexel, 1 / SH);
    const on = L.lamp > 0.02 ? 1 : 0;
    gl.uniform1f(U.uPLOn, L.lamp);
    gl.uniform3f(U.uPLCol, 1.0, 0.8, 0.5);
    gl.uniform1f(U.uPLRange, 17);
    G.SceneLib.lamps.forEach((n, i) => {
      lightV[i * 3] = n.world[12];
      lightV[i * 3 + 1] = n.world[13];
      lightV[i * 3 + 2] = n.world[14];
    });
    gl.uniform3fv(U.uPLPos, lightV);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, shadowTex || TEX.white);
    gl.uniform1i(U.uShadow, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(U.uTex, 0);
    let curTex = null,
      curMesh = null;
    for (const n of drawList) {
      const m = n.mat;
      if (m.tex !== curTex) {
        gl.bindTexture(gl.TEXTURE_2D, TEX[m.tex]);
        curTex = m.tex;
      }
      gl.uniformMatrix4fv(U.uModel, false, n.world);
      gl.uniformMatrix3fv(U.uNM, false, n.nmat);
      gl.uniform4f(U.uColor, m.color[0], m.color[1], m.color[2], 1);
      gl.uniform2f(U.uUVS, m.uv[0], m.uv[1]);
      gl.uniform1f(U.uSpec, m.spec);
      gl.uniform1f(U.uShine, m.shine);
      gl.uniform3fv(U.uEmis, m.emissive);
      gl.uniform1f(U.uAlphaTest, m.alphaTest);
      gl.uniform1f(U.uGlow, m.glow);
      gl.uniform1f(U.uUnlit, m.unlit);
      gl.uniform1f(U.uWave, m.wave);
      gl.uniform1f(U.uOne, m.one || 0);
      const g = n.mesh.gpu;
      if (g !== curMesh) {
        bindMesh(g);
        curMesh = g;
      }
      gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0);
    }
    fpsAcc += dt;
    fpsN++;
    if (fpsAcc > 0.5) {
      $("#fps").textContent = Math.round(fpsN / fpsAcc) + " fps";
      fpsAcc = 0;
      fpsN = 0;
    }
    requestAnimationFrame(frame);
  }
  setMode("preset", "front");
  $("#stats").textContent =
    `${nodeCount} node, ${meshCount} mesh, ${Math.round(tris / 1000)} ribu segitiga, ${G.SceneLib.cars.length} mobil`;
  G.__app = {
    setMode,
    PRE,
    cam,
    goal,
    setHour: (h) => {
      hour = h;
      timeEl.value = h;
      timeLab.textContent = fmtH(h);
    },
    setTime: (t) => {
      simT = t;
    },
  };
  requestAnimationFrame(frame);

  /* hubungan antar objek */
  function treeHTML(node, depth) {
    const groups = [],
      map = {};
    for (const c of node.children) {
      const key = c.kind;
      if (!map[key]) {
        map[key] = { node: c, n: 0 };
        groups.push(map[key]);
      }
      map[key].n++;
    }
    const ul = document.createElement("ul");
    for (const g of groups) {
      const li = document.createElement("li"),
        c = g.node;
      const label = document.createElement("span");
      label.className = "lbl" + (c.mesh ? " leaf" : " grp");
      label.innerHTML = `${c.kind}${g.n > 1 ? ` <b>×${g.n}</b>` : ""}${c.info ? ` <i>${c.info}</i>` : ""}`;
      if (c.children.length) {
        const d = document.createElement("details");
        d.open = depth < 1;
        const s = document.createElement("summary");
        s.appendChild(label);
        d.appendChild(s);
        d.appendChild(treeHTML(c, depth + 1));
        li.appendChild(d);
      } else li.appendChild(label);
      ul.appendChild(li);
    }
    return ul;
  }
  const tr = $("#tree");
  if (tr) {
    const top = document.createElement("div");
    top.className = "rootlbl";
    top.textContent = root.name;
    tr.appendChild(top);
    tr.appendChild(treeHTML(root, 0));
  }
})(window);
