/* ==========================================================================
   LIQUID - fond marbré animé (WebGL)
   Inspiré de « Nekokoi rouge » : aplats rouge / crème, veines et flaques d'encre.

   Modèle « peintures non miscibles » :
   - R : frontière rouge / crème. Le champ est re-contrasté à chaque image autour
         d'un pivot, ce qui garde des bords nets malgré la diffusion.
   - G : bruit doux (non contrasté) qui module veines, poches et reflets.
   - B : flaques d'encre, re-contrastées autour de leur propre pivot.
   Le tout est advecté par des tourbillons anti-horaires aléatoires (la
   « rotation vers la gauche »), une dérive vers la gauche, un léger
   cisaillement et la souris - comme l'outil Fluidité > Tourbillon de
   Photoshop appliqué en continu. Des gouttes tombent au hasard (et au clic)
   puis se font enrouler. Une mini-passe de mesure 32×32 régule l'équilibre.
   ========================================================================== */
(function () {
  'use strict';

  const canvas = document.getElementById('liquid');
  if (!canvas) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const noop = { setPalette() {}, stir() {}, chaos() {}, drop() {}, onPalette() {}, ready: false };

  /* ---------- contexte ---------- */
  let gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false });
  const isGL2 = !!gl;
  if (!gl) gl = canvas.getContext('webgl', { antialias: false, alpha: false }) || canvas.getContext('experimental-webgl');
  if (!gl) { document.documentElement.classList.add('no-webgl'); window.Liquid = noop; return; }

  /* ---------- format de texture (demi-flottant si possible) ---------- */
  let texType = gl.UNSIGNED_BYTE, texInternal = gl.RGBA, needsDither = true;
  if (isGL2) {
    if (gl.getExtension('EXT_color_buffer_float')) { texType = gl.HALF_FLOAT; texInternal = gl.RGBA16F; needsDither = false; }
  } else {
    const hf = gl.getExtension('OES_texture_half_float');
    const hfl = gl.getExtension('OES_texture_half_float_linear');
    if (hf && hfl) { texType = hf.HALF_FLOAT_OES; needsDither = false; }
  }

  /* ---------- shaders ---------- */
  const VERT = `
    attribute vec2 aPos;
    void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  const NOISE = `
    vec3 mod289(vec3 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
    vec2 mod289(vec2 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
    vec3 permute(vec3 x){ return mod289(((x*34.0)+1.0)*x); }
    float snoise(vec2 v){
      const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
      vec2 i  = floor(v + dot(v, C.yy));
      vec2 x0 = v -   i + dot(i, C.xx);
      vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 x12 = x0.xyxy + C.xxzz;
      x12.xy -= i1;
      i = mod289(i);
      vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 )) + i.x + vec3(0.0, i1.x, 1.0 ));
      vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
      m = m*m; m = m*m;
      vec3 x = 2.0 * fract(p * C.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 ox = floor(x + 0.5);
      vec3 a0 = x - ox;
      m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
      vec3 g;
      g.x  = a0.x  * x0.x  + h.x  * x0.y;
      g.yz = a0.yz * x12.xz + h.yz * x12.yw;
      return 130.0 * dot(m, g);
    }
    float fbm(vec2 p){
      float s = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++){ s += a * snoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; }
      return s;
    }
  `;

  const SIM = `
    precision highp float;
    uniform sampler2D uState;
    uniform vec2  uSimRes;
    uniform float uAspect;
    uniform float uTime;
    uniform float uDt;
    uniform vec4  uVort[6];
    uniform vec2  uDrift;
    uniform vec3  uMouse;
    uniform vec2  uMouseVel;
    uniform vec3  uInject;
    uniform float uInit;
    uniform float uDither;
    uniform float uScale;
    uniform vec3  uPivot;
    uniform float uSharp;
    uniform vec4  uDrop[3];
    uniform vec3  uDropVal[3];
    uniform float uMorph;
    uniform float uViewH;
    ${NOISE}
    // ondulation du mode lisible (même dessin que le fond CSS : tuile de 240 px)
    // r < 0,5 = rouge, r > 0,5 = crème ; b > 0,5 = encre
    vec3 waveTarget(vec2 uv){
      float t = mod((1.0 - uv.y) * uViewH, 240.0);
      float w = -20.0 * sin(6.2831853 * uv.x);
      float red = step(70.0 + w, t) * (1.0 - step(150.0 + w, t));
      float ink = step(150.0 + w, t) * (1.0 - step(164.0 + w, t));
      return vec3(1.0 - red, 0.5, ink);
    }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
    vec3 field(vec2 p){
      vec2 q = p * uScale;
      vec2 w = vec2(fbm(q * 0.6 + vec2(uTime * 0.013, 3.1)), fbm(q * 0.6 + vec2(8.7, -uTime * 0.011)));
      q += 1.8 * w;
      return vec3(
        fbm(q + vec2(uTime * 0.021, 0.0)),
        fbm(q * 1.4 + vec2(31.7, uTime * 0.017)),
        fbm(q * 1.9 + vec2(-uTime * 0.019, 57.3)) * 2.6
      ) * vec3(0.9, 0.8, 1.0) + 0.5;
    }
    void main(){
      vec2 uv = gl_FragCoord.xy / uSimRes;
      vec2 p  = vec2(uv.x * uAspect, uv.y);
      if (uInit > 0.5) { gl_FragColor = vec4(field(p), 1.0); return; }

      vec2 vel = uDrift;
      // cisaillement doux : étire la matière en rubans (peigne de marbrure)
      vel += vec2(sin(p.y * 3.3 + uTime * 0.21), 0.55 * sin(p.x * 2.4 - uTime * 0.17)) * 0.05;
      for (int i = 0; i < 6; i++){
        vec4 v = uVort[i];
        vec2 d = p - v.xy;
        d.x -= uAspect * floor(d.x / uAspect + 0.5);
        // rotation anti-horaire (vers la gauche) : vitesse tangentielle (-dy, dx)
        vel += v.z * vec2(-d.y, d.x) * exp(-dot(d, d) / (v.w * v.w));
      }
      vec2 dm = p - uMouse.xy;
      float mf = exp(-dot(dm, dm) / (uMouse.z * uMouse.z));
      vel += uMouseVel * mf;
      vel += 1.6 * vec2(-dm.y, dm.x) * mf * length(uMouseVel);

      // transition vers le mode lisible : les tourbillons s'apaisent,
      // la matière glisse vers les bandes de l'ondulation
      vel *= 1.0 - 0.85 * uMorph;
      vec3 tg = waveTarget(uv);
      float tUp = waveTarget(uv + vec2(0.0, 6.0 / uViewH)).r, tDn = waveTarget(uv - vec2(0.0, 6.0 / uViewH)).r;
      vel.y += uMorph * (1.0 - uMorph) * 0.9 * (tUp - tDn);

      vec2 prev = p - vel * uDt;
      vec4 s = texture2D(uState, fract(vec2(prev.x / uAspect, prev.y)));
      vec3 o = mix(s.rgb, field(p), uInject);

      // gouttes : disque qui s'étale
      for (int i = 0; i < 3; i++){
        vec4 dr = uDrop[i];
        if (dr.z > 0.0) {
          vec2 dd = p - dr.xy;
          float m = 1.0 - smoothstep(dr.z * 0.82, dr.z, length(dd));
          m *= dr.w;
          o = mix(o, uDropVal[i], m * step(0.0, uDropVal[i]));
        }
      }

      o = mix(o, tg, clamp(uMorph * uMorph * uDt * 6.0, 0.0, 1.0));

      // re-contraste : garde des frontières franches (peintures non miscibles)
      float k = 1.0 + uSharp * uDt;
      o.r = clamp(uPivot.x + (o.r - uPivot.x) * k, 0.0, 1.0);
      o.b = clamp(uPivot.z + (o.b - uPivot.z) * k, 0.0, 1.0);
      o += (hash(gl_FragCoord.xy) - 0.5) * uDither / 255.0;
      gl_FragColor = vec4(o, 1.0);
    }
  `;

  const DISPLAY = `
    precision highp float;
    uniform sampler2D uState;
    uniform vec2  uRes;
    uniform vec3  uC1;
    uniform vec3  uC2;
    uniform vec3  uC3;
    uniform vec3  uC4;
    uniform float uTime;
    uniform float uVein;
    uniform vec2  uGNorm;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(41.31, 289.17))) * 15731.743); }
    void main(){
      vec2 uv = gl_FragCoord.xy / uRes;
      vec2 px = 1.0 / uRes;
      vec4 s   = texture2D(uState, uv);
      vec4 gx = (texture2D(uState, uv + vec2(px.x, 0.0)) - texture2D(uState, uv - vec2(px.x, 0.0))) * 0.5;
      vec4 gy = (texture2D(uState, uv + vec2(0.0, px.y)) - texture2D(uState, uv - vec2(0.0, px.y))) * 0.5;
      float gr = max(length(vec2(gx.r, gy.r)), 1e-5);
      float gb = max(length(vec2(gx.b, gy.b)), 1e-5);
      float gn = (s.g - uGNorm.x) * uGNorm.y + 0.5;
      float gg = max(length(vec2(gx.g, gy.g)) * uGNorm.y, 1e-5);
      float af = gr * 1.1, ab = gb * 1.1, ag = gg * 1.1;

      // aplat principal : couleur 1 / couleur 2
      float m1 = smoothstep(0.5 - af, 0.5 + af, s.r);
      vec3 col = mix(uC1, uC2, m1);

      // poches profondes dans la couleur 1
      float m4 = (1.0 - smoothstep(0.24 - ag, 0.24 + ag, gn)) * (1.0 - m1);
      col = mix(col, uC4, m4);

      // reflets teintés dans la couleur 2
      float mHi = smoothstep(0.80 - ag, 0.80 + ag, gn) * m1;
      col = mix(col, mix(uC2, uC1, 0.2), mHi * 0.6);

      // veines d'encre le long des frontières : épaisseur en pixels, modulée par g
      float w = uVein * smoothstep(0.42, 0.9, gn);
      float dist = abs(s.r - 0.5) / gr;           // distance au contour, en pixels
      float vein = 1.0 - smoothstep(w - 0.8, w + 0.8, dist);
      col = mix(col, uC3, vein * step(0.35, w));

      // flaques d'encre
      float m3 = smoothstep(0.5 - ab, 0.5 + ab, s.b);
      col = mix(col, uC3, m3);

      // grain papier très léger
      col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.03;
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const COPY = `
    precision highp float;
    uniform sampler2D uState;
    uniform vec2 uRes;
    void main(){ gl_FragColor = vec4(clamp(texture2D(uState, gl_FragCoord.xy / uRes).rgb, 0.0, 1.0), 1.0); }
  `;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(sh)); throw new Error('shader'); }
    return sh;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(p)); throw new Error('link'); }
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }

  let simProg, dispProg, copyProg;
  try {
    simProg = program(VERT, SIM);
    dispProg = program(VERT, DISPLAY);
    copyProg = program(VERT, COPY);
  } catch (e) {
    document.documentElement.classList.add('no-webgl');
    window.Liquid = noop;
    return;
  }

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  /* ---------- cibles de rendu ---------- */
  let simW = 0, simH = 0, targets = [];
  function makeTarget(w, h, internal, type) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    return { tex, fb, ok };
  }
  const freeTarget = t => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); };
  function buildTargets() {
    targets.forEach(freeTarget);
    targets = [makeTarget(simW, simH, texInternal, texType), makeTarget(simW, simH, texInternal, texType)];
    if (!targets[0].ok && texType !== gl.UNSIGNED_BYTE) {
      texType = gl.UNSIGNED_BYTE; texInternal = gl.RGBA; needsDither = true;   // repli 8 bits tramé
      targets.forEach(freeTarget);
      targets = [makeTarget(simW, simH, texInternal, texType), makeTarget(simW, simH, texInternal, texType)];
    }
  }
  const PROBE = 32;
  const probe = makeTarget(PROBE, PROBE, gl.RGBA, gl.UNSIGNED_BYTE);
  const probePx = new Uint8Array(PROBE * PROBE * 4);

  /* ---------- tourbillons aléatoires ---------- */
  let aspect = 1;
  const rand = (a, b) => a + Math.random() * (b - a);
  const vortices = [];
  function spawn(v, initial) {
    v.x = rand(0, aspect);
    v.y = rand(0.05, 0.95);
    v.vx = rand(-0.035, 0.008);          // ils dérivent plutôt vers la gauche
    v.vy = rand(-0.015, 0.015);
    v.omega = rand(0.9, 2.3);            // rad/s, positif = anti-horaire
    v.radius = rand(0.09, 0.24);
    v.life = initial ? rand(0, 1) : 0;
    v.span = rand(6, 14);                // secondes
  }
  for (let i = 0; i < 6; i++) vortices.push({});

  /* ---------- gouttes ---------- */
  const drops = [0, 1, 2].map(() => ({ t: 1, dur: 1, x: 0, y: 0, r: 0, val: [-1, -1, -1] }));
  let dropTimer = 1.5, dropFlip = 0;
  function drop(x, y, kind) {
    const d = drops.reduce((a, b) => (a.t >= a.dur ? a : b.t >= b.dur ? b : (a.t / a.dur > b.t / b.dur ? a : b)));
    d.x = x; d.y = y; d.t = 0; d.dur = rand(0.9, 1.6);
    d.r = rand(0.05, 0.12);
    // val : -1 = canal inchangé
    if (kind === 'ink') d.val = [-1, -1, 1];
    else if (kind === 'red') d.val = [0, -1, 0];
    else d.val = [1, -1, 0];
  }
  function updateDrops(dt) {
    dropTimer -= dt;
    if (dropTimer <= 0) {
      dropTimer = rand(1.4, 3.2);
      const r = Math.random();
      dropFlip++;
      drop(rand(0.05, aspect - 0.05), rand(0.08, 0.92), r < 0.32 ? 'ink' : (dropFlip % 2 ? 'cream' : 'red'));
    }
    drops.forEach(d => { if (d.t < d.dur) d.t += dt; });
  }

  /* ---------- palettes ---------- */
  const hex = h => { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; };
  const DEFAULT = ['#f20202', '#fee7e7', '#0b0203', '#8f0a0c'];
  const VEIN = 2.6;
  let palFrom = DEFAULT.map(hex), palTo = DEFAULT.map(hex), palCur = DEFAULT.map(hex), palT = 1;
  let veinFrom = VEIN, veinTo = VEIN, veinCur = VEIN;
  const listeners = [];
  function setPalette(colors, opts) {
    opts = opts || {};
    palFrom = palCur.map(c => c.slice());
    palTo = colors.map(hex);
    palT = 0;
    veinFrom = veinCur; veinTo = opts.vein != null ? opts.vein : VEIN;
    listeners.forEach(fn => fn(colors));
  }
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  /* ---------- interaction ---------- */
  // hauteur de référence stable (celle du canevas, en 100lvh) : sur mobile,
  // window.innerHeight varie quand la barre d'adresse se masque, ce qui
  // décalait le pointeur et la vitesse de défilement.
  let refH = window.innerHeight;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const mouse = { x: -10, y: -10, vx: 0, vy: 0, tx: -10, ty: -10, lastT: 0, has: false };
  window.addEventListener('pointermove', e => {
    const nx = e.clientX / refH, ny = 1 - e.clientY / refH;
    const now = performance.now();
    if (mouse.has && now - mouse.lastT < 100) {
      const dt = Math.max(8, now - mouse.lastT) / 1000;
      mouse.vx += ((nx - mouse.tx) / dt - mouse.vx) * 0.35;
      mouse.vy += ((ny - mouse.ty) / dt - mouse.vy) * 0.35;
    }
    mouse.tx = nx; mouse.ty = ny; mouse.lastT = now; mouse.has = true;
  }, { passive: true });

  const BLOCK = 'a, button, input, [data-cursor], .card, .project, .terminal, .gitlog, .inventory, .lightbox, .vcard, .frame, .studio, .live, .presse, .figurine, .hero-card, .nav';
  let downPt = null;
  window.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') {
      // doigt posé : on « téléporte » le pointeur sans créer de vitesse fantôme
      const nx = e.clientX / refH, ny = 1 - e.clientY / refH;
      mouse.x = mouse.tx = nx; mouse.y = mouse.ty = ny;
      mouse.vx = mouse.vy = 0; mouse.lastT = performance.now(); mouse.has = true;
    }
    if (e.target.closest(BLOCK)) { downPt = null; return; }
    downPt = { x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType, shift: e.shiftKey };
    // souris : goutte immédiate ; tactile : seulement sur un vrai tap (voir pointerup)
    if (e.pointerType === 'mouse') { addDrop(downPt); downPt = null; }
  });
  window.addEventListener('pointerup', e => {
    if (!downPt) return;
    const moved = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
    if (moved < 10 && performance.now() - downPt.t < 400) addDrop(downPt);
    downPt = null;
  });
  window.addEventListener('pointercancel', () => {
    downPt = null;
    if (coarse) { mouse.vx = mouse.vy = 0; mouse.tx = mouse.ty = -10; mouse.x = mouse.y = -10; mouse.has = false; }
  });
  function addDrop(p) {
    dropFlip++;
    drop(p.x / refH, 1 - p.y / refH, p.shift ? 'ink' : (dropFlip % 2 ? 'cream' : 'red'));
  }

  let scrollVel = 0, lastScroll = window.scrollY, lastScrollT = performance.now();
  window.addEventListener('scroll', () => {
    const now = performance.now();
    const dt = Math.max(16, now - lastScrollT) / 1000;
    const dy = window.scrollY - lastScroll;
    lastScroll = window.scrollY; lastScrollT = now;
    if (dt > 0.25) return;   // reprise après une pause : pas de pic artificiel
    scrollVel += (dy / dt / refH - scrollVel) * (coarse ? 0.15 : 0.3);
  }, { passive: true });

  let stirBoost = 0, chaosMode = false;
  function stir(amount) { stirBoost = Math.min(3, stirBoost + (amount || 1)); }
  function chaos(on) { chaosMode = on == null ? !chaosMode : on; return chaosMode; }

  /* ---------- régulation (mesure 32×32) ---------- */
  const ctl = { pivR: 0.5, pivB: 0.72, gMean: 0.5, gGain: 2.5, red: 0, ink: 0, gStd: 0 };
  const TARGET_RED = 0.5, TARGET_INK = 0.075;
  function measure() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, probe.fb);
    gl.viewport(0, 0, PROBE, PROBE);
    gl.useProgram(copyProg.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, targets[cur].tex);
    gl.uniform1i(copyProg.u.uState, 0);
    gl.uniform2f(copyProg.u.uRes, PROBE, PROBE);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.readPixels(0, 0, PROBE, PROBE, gl.RGBA, gl.UNSIGNED_BYTE, probePx);
    const n = PROBE * PROBE;
    let red = 0, ink = 0, gs = 0, gq = 0;
    for (let i = 0; i < n; i++) {
      const r = probePx[i * 4], g = probePx[i * 4 + 1] / 255, b = probePx[i * 4 + 2];
      if (r < 128) red++;
      if (b >= 128) ink++;
      gs += g; gq += g * g;
    }
    red /= n; ink /= n;
    const gm = gs / n, gstd = Math.sqrt(Math.max(1e-6, gq / n - gm * gm));
    ctl.red = red; ctl.ink = ink; ctl.gStd = gstd;
    ctl.pivR = Math.min(0.57, Math.max(0.43, ctl.pivR - (red - TARGET_RED) * 0.025));
    ctl.pivB = Math.min(0.85, Math.max(0.5, ctl.pivB + (ink - TARGET_INK) * 0.12));
    ctl.gMean += (gm - ctl.gMean) * 0.3;
    ctl.gGain += (Math.min(9, Math.max(1.2, 0.2 / gstd)) - ctl.gGain) * 0.3;
  }

  /* ---------- redimensionnement ---------- */
  let dispW = 0, dispH = 0, lastW = 0, lastH = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5);
    // taille réelle du canevas (100lvh) : stable quand la barre d'adresse bouge
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    // sur mobile, une simple variation de hauteur (barre d'adresse, clavier)
    // ne doit ni étirer ni réinitialiser le liquide
    if (targets.length && w === lastW && Math.abs(h - lastH) < 160 && coarse) return;
    lastW = w; lastH = h; refH = h;
    dispW = Math.max(1, Math.floor(w * dpr));
    dispH = Math.max(1, Math.floor(h * dpr));
    canvas.width = dispW; canvas.height = dispH;
    aspect = w / h;
    const base = w < 700 ? 400 : 560;     // résolution de simulation (le seuillage fait le reste)
    const nW = Math.round(base * Math.min(1.8, Math.max(0.6, aspect)));
    const nH = Math.round(nW / aspect);
    if (Math.abs(nW - simW) > 40 || Math.abs(nH - simH) > 40 || !targets.length) {
      simW = nW; simH = nH;
      buildTargets();
      initField();
    }
  }

  let cur = 0, time = rand(0, 100);
  const vortArr = new Float32Array(24), dropArr = new Float32Array(12), dropValArr = new Float32Array(9);
  function simStep(dt, init) {
    const src = targets[cur], dst = targets[1 - cur];
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
    gl.viewport(0, 0, simW, simH);
    gl.useProgram(simProg.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    const u = simProg.u;
    gl.uniform1i(u.uState, 0);
    gl.uniform2f(u.uSimRes, simW, simH);
    gl.uniform1f(u.uAspect, aspect);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uDt, dt);
    gl.uniform1f(u.uInit, init ? 1 : 0);
    gl.uniform1f(u.uDither, needsDither ? 1.0 : 0.0);
    gl.uniform1f(u.uScale, 2.0);
    const f = dt * 60;
    gl.uniform3f(u.uInject, 0.0012 * f, 0.006 * f, 0.0008 * f);
    gl.uniform3f(u.uPivot, ctl.pivR, 0.5, ctl.pivB);
    gl.uniform1f(u.uSharp, 3.2);
    const boost = 1 + stirBoost * 0.8 + (chaosMode ? 2.2 : 0);
    vortices.forEach((v, i) => {
      const env = Math.sin(Math.PI * Math.min(1, Math.max(0, v.life)));
      vortArr[i * 4] = v.x; vortArr[i * 4 + 1] = v.y;
      vortArr[i * 4 + 2] = v.omega * env * boost; vortArr[i * 4 + 3] = v.radius;
    });
    gl.uniform4fv(u.uVort, vortArr);
    drops.forEach((d, i) => {
      const t = d.t / d.dur, active = t < 1;
      const grow = 1 - Math.pow(1 - Math.min(1, t * 1.4), 3);
      dropArr[i * 4] = d.x; dropArr[i * 4 + 1] = d.y;
      dropArr[i * 4 + 2] = active ? d.r * (0.25 + 0.75 * grow) : 0;
      dropArr[i * 4 + 3] = active ? 0.35 * (1 - t) : 0;
      dropValArr[i * 3] = d.val[0]; dropValArr[i * 3 + 1] = d.val[1]; dropValArr[i * 3 + 2] = d.val[2];
    });
    gl.uniform4fv(u.uDrop, dropArr);
    gl.uniform3fv(u.uDropVal, dropValArr);
    gl.uniform1f(u.uMorph, morph);
    gl.uniform1f(u.uViewH, refH);
    const sv = Math.max(-2.5, Math.min(2.5, scrollVel));
    gl.uniform2f(u.uDrift, -0.03 * (chaosMode ? 4 : 1), 0.004 + sv * 0.35);
    gl.uniform3f(u.uMouse, mouse.x, mouse.y, 0.085);
    const mv = Math.hypot(mouse.vx, mouse.vy), cap = 2.4, k = mv > cap ? cap / mv : 1;
    gl.uniform2f(u.uMouseVel, mouse.vx * k, mouse.vy * k);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    cur = 1 - cur;
  }

  function initField() {
    vortices.forEach(v => spawn(v, true));
    simStep(1 / 60, true);
    // pré-chauffe : le liquide tourne déjà au premier affichage
    for (let i = 0; i < 160; i++) {
      updateVortices(1 / 30); updateDrops(1 / 30); time += 1 / 30;
      simStep(1 / 30, false);
      if (i % 20 === 19) measure();
    }
  }

  function updateVortices(dt) {
    vortices.forEach(v => {
      v.life += dt / v.span;
      v.x += v.vx * dt; v.y += v.vy * dt;
      if (v.x < -0.2) v.x += aspect + 0.4;
      if (v.life >= 1) spawn(v, false);
    });
  }

  function draw() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, dispW, dispH);
    gl.useProgram(dispProg.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, targets[cur].tex);
    const u = dispProg.u;
    gl.uniform1i(u.uState, 0);
    gl.uniform2f(u.uRes, dispW, dispH);
    gl.uniform3fv(u.uC1, palCur[0]);
    gl.uniform3fv(u.uC2, palCur[1]);
    gl.uniform3fv(u.uC3, palCur[2]);
    gl.uniform3fv(u.uC4, palCur[3]);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uVein, veinCur * (dispH / refH));
    gl.uniform2f(u.uGNorm, ctl.gMean, ctl.gGain);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  let last = performance.now(), running = true, frameN = 0, smoothDt = 1 / 60;
  const MORPH_DUR = 1.8;
  let morph = document.documentElement.classList.contains('a11y') ? 1 : 0;
  if (morph) { canvas.style.transition = 'none'; canvas.style.opacity = '0'; requestAnimationFrame(() => { canvas.style.transition = ''; }); }
  function frame(now) {
    if (!running) return;
    const rawDt = (now - last) / 1000;
    last = now;
    // longue pause (scroll inertiel, onglet, GC) : on ne rattrape pas d'un coup
    // pas de temps lissé : vitesse constante même si le mobile saute des images
    smoothDt += (Math.min(0.05, rawDt > 0.25 ? smoothDt : rawDt) - smoothDt) * 0.15;
    let dt = smoothDt;
    // mode lisible : le liquide coule jusqu'à l'ondulation (1,8 s), puis le canevas
    // laisse la place au fond CSS identique et la simulation se met en pause
    const wantA11y = document.documentElement.classList.contains('a11y');
    const realDt = dt;
    morph = Math.max(0, Math.min(1, morph + (wantA11y ? 1 : -1) * realDt / MORPH_DUR));
    if (wantA11y && morph >= 1) {
      if (canvas.style.opacity !== '0') canvas.style.opacity = '0';
      if (getComputedStyle(canvas).opacity === '0') { requestAnimationFrame(frame); return; }
    } else if (canvas.style.opacity === '0') canvas.style.opacity = '';
    if (reduceMotion) dt *= 0.15;
    if (wantA11y && palT >= 1 && palTo.some((c, i) => c.join() !== hex(DEFAULT[i]).join())) setPalette(DEFAULT);
    time += dt;

    // amortissements indépendants de la fréquence d'affichage (60/90/120 Hz)
    const f60 = realDt > 0.25 ? 1 : Math.min(3, realDt * 60);
    const lerp = 1 - Math.pow(0.5, f60);
    mouse.x += (mouse.tx - mouse.x) * lerp;
    mouse.y += (mouse.ty - mouse.y) * lerp;
    const d9 = Math.pow(0.9, f60);
    mouse.vx *= d9; mouse.vy *= d9;
    scrollVel *= d9;
    stirBoost *= Math.pow(0.97, f60);

    if (palT < 1) {
      palT = Math.min(1, palT + dt / 1.1);
      const e = ease(palT);
      for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) palCur[i][c] = palFrom[i][c] + (palTo[i][c] - palFrom[i][c]) * e;
      veinCur = veinFrom + (veinTo - veinFrom) * e;
    }
    if (chaosMode && Math.random() < 0.006 && window.PORTFOLIO) {
      const all = window.PORTFOLIO.vectoriel;
      const v = all[Math.floor(Math.random() * all.length)];
      setPalette(v.pal, { vein: v.vein });
    }

    updateVortices(dt * (chaosMode ? 2 : 1));
    if (!reduceMotion) updateDrops(dt * (chaosMode ? 3 : 1));
    simStep(dt, false);
    if (++frameN % 30 === 0) measure();
    draw();
    requestAnimationFrame(frame);
  }

  resize();
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) running = false;
    else if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  });
  requestAnimationFrame(frame);

  window.Liquid = {
    ready: true,
    setPalette,
    stir,
    chaos,
    drop,
    onPalette(fn) { listeners.push(fn); },
    _stats() { return { sim: simW + 'x' + simH, float: texType !== gl.UNSIGNED_BYTE, red: +ctl.red.toFixed(3), ink: +ctl.ink.toFixed(3), pivR: +ctl.pivR.toFixed(3), pivB: +ctl.pivB.toFixed(3), gStd: +ctl.gStd.toFixed(3), gGain: +ctl.gGain.toFixed(2) }; },
    get palette() { return palTo.map(c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')); }
  };
})();
