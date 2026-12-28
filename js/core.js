/* core.js — shared engine for sdl-papers-3d
   - Stage: three.js renderer, camera, OrbitControls, lights, floor
   - Abortable timing (sleep / tween) driven by the render loop, with a speed multiplier
   - Primitives, labels, picking, info card, camera fly-to
   - Arm: generic serial arm (base yaw, shoulder, elbow, wrist pitch, tool roll) with 2-link IK
   - Chapters: left nav, reading panel, prev/next, URL hash
   Plain <script>, no modules, so pages also open from file:// */
(function () {
  'use strict';
  const SDL = (window.SDL = {});
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  SDL.$ = $; SDL.$$ = $$;
  SDL.esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  SDL.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  SDL.lerp = (a, b, t) => a + (b - a) * t;
  SDL.deg = (r) => (r * 180) / Math.PI;
  SDL.rad = (d) => (d * Math.PI) / 180;
  SDL.fmt = (v, d = 2) => (v == null || isNaN(v) ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
  // Seeded RNG (mulberry32) so "random" demos are reproducible when needed
  SDL.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  SDL.gauss = function (rand) { // Box–Muller
    let u = 0, v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  /* ---------------- theme ---------------- */
  const THEME_KEY = 'sdlp-theme';
  function storedTheme() { try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; } }
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
  }
  applyTheme(storedTheme());
  SDL.isDark = function () {
    const t = document.documentElement.getAttribute('data-theme');
    if (t) return t === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  };
  const themeListeners = [];
  SDL.onTheme = (fn) => themeListeners.push(fn);
  function fireTheme() { themeListeners.forEach((f) => { try { f(SDL.isDark()); } catch (e) { console.error(e); } }); }
  SDL.toggleTheme = function () {
    const next = SDL.isDark() ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* private mode */ }
    fireTheme();
  };
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(fireTheme);
  }
  SDL.cssVar = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();

  /* ---------------- abortable timing ---------------- */
  class Abort extends Error {}
  SDL.Abort = Abort;
  let runId = 0;
  let speed = 1;
  const waiters = []; // {left, id, res, rej}
  const tweens = [];  // {t, ms, fn, ease, id, res, rej}
  SDL.newRun = () => ++runId;
  SDL.cancel = () => { runId++; };
  SDL.alive = (id) => id === runId;
  SDL.check = (id) => { if (id != null && id !== runId) throw new Abort(); };
  SDL.isAbort = (e) => e instanceof Abort;
  SDL.setSpeed = (v) => { speed = v; };
  SDL.getSpeed = () => speed;
  SDL.sleep = (ms, id) => new Promise((res, rej) => {
    if (id != null && id !== runId) return rej(new Abort());
    waiters.push({ left: ms, id, res, rej });
  });
  const EASE = {
    lin: (t) => t,
    io: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    out: (t) => 1 - Math.pow(1 - t, 3),
    in: (t) => t * t * t,
  };
  SDL.EASE = EASE;
  // tween(ms, id, fn(e), ease) : fn receives eased progress 0..1. id null = not abortable (camera etc.)
  SDL.tween = (ms, id, fn, ease = 'io') => new Promise((res, rej) => {
    if (id != null && id !== runId) return rej(new Abort());
    if (ms <= 0) { fn(1); return res(); }
    tweens.push({ t: 0, ms, fn, ease: EASE[ease] || ease, id, res, rej });
  });
  function stepTiming(dtMs) {
    const sdt = dtMs * speed;
    for (let i = waiters.length - 1; i >= 0; i--) {
      const w = waiters[i];
      if (w.id != null && w.id !== runId) { waiters.splice(i, 1); w.rej(new Abort()); continue; }
      w.left -= sdt;
      if (w.left <= 0) { waiters.splice(i, 1); w.res(); }
    }
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      if (tw.id != null && tw.id !== runId) { tweens.splice(i, 1); tw.rej(new Abort()); continue; }
      tw.t += (tw.id == null ? dtMs : sdt) / tw.ms;
      const p = Math.min(1, tw.t);
      try { tw.fn(tw.ease(p)); } catch (e) { console.error(e); }
      if (p >= 1) { tweens.splice(i, 1); tw.res(); }
    }
  }
  SDL.tick = stepTiming; // exposed for debugging

  /* ---------------- stage ---------------- */
  const tickFns = [];
  SDL.onTick = (fn) => tickFns.push(fn);
  const OBJ = (SDL.OBJ = {});
  const pickables = [];
  let renderer, scene, camera, controls, floorMat, gridHelper, stageEl;

  SDL.initStage = function (opts = {}) {
    stageEl = $('#stage');
    const canvas = $('#scene');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(38, 1, 0.01, 60);
    camera.position.set(...(opts.cam || [2.4, 2, 2.4]));
    controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 0.12;
    controls.maxDistance = 9;
    controls.target.set(...(opts.target || [0, 0.8, 0]));
    controls.update();

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8d969f, 0.72));
    const key = new THREE.DirectionalLight(0xffffff, 0.78);
    key.position.set(2.6, 4.2, 2.8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera;
    sc.left = -2.6; sc.right = 2.6; sc.top = 2.6; sc.bottom = -2.6; sc.near = 0.5; sc.far = 12;
    key.shadow.bias = -0.0006;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.28);
    fill.position.set(-3, 2.2, -1.5);
    scene.add(fill);

    floorMat = new THREE.MeshStandardMaterial({ color: 0xdde3e8, roughness: 1 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    gridHelper = new THREE.GridHelper(14, 28, 0xc3ccd4, 0xc3ccd4);
    gridHelper.position.y = 0.001;
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = 0.55;
    scene.add(gridHelper);

    const applyBg = () => {
      const bg = new THREE.Color(SDL.cssVar('--bg') || '#e8ecef');
      scene.background = bg;
      floorMat.color.set(SDL.cssVar('--floor') || '#dde3e8');
      gridHelper.material.color.set(SDL.cssVar('--grid') || '#c3ccd4');
    };
    applyBg();
    SDL.onTheme(applyBg);

    const resize = () => {
      const w = stageEl.clientWidth, h = stageEl.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(stageEl);
    else window.addEventListener('resize', resize);

    initPicking(canvas);

    let last = performance.now();
    function loop(now) {
      const dt = Math.min(250, now - last);
      last = now;
      stepTiming(dt);
      for (const f of tickFns) { try { f(dt / 1000, now / 1000); } catch (e) { console.error(e); } }
      controls.update();
      renderer.render(scene, camera);
      updateLabels();
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    SDL.scene = scene; SDL.camera = camera; SDL.controls = controls; SDL.renderer = renderer;
    return { scene, camera, controls, renderer };
  };

  /* ---------------- materials & primitives ---------------- */
  const matCache = new Map();
  SDL.mat = function (color, o = {}) {
    const key = [color, o.rough, o.metal, o.opacity, o.emissive, o.side, o.flat, o.depthWrite].join('|');
    if (matCache.has(key) && !o.unique) return matCache.get(key);
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: o.rough != null ? o.rough : 0.62,
      metalness: o.metal != null ? o.metal : 0.05,
      transparent: o.opacity != null && o.opacity < 1,
      opacity: o.opacity != null ? o.opacity : 1,
      side: o.side || THREE.FrontSide,
      flatShading: !!o.flat,
    });
    if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei != null ? o.ei : 1; }
    if (o.depthWrite === false) m.depthWrite = false;
    if (!o.unique) matCache.set(key, m);
    return m;
  };
  SDL.glass = (color = '#cfe3ee', opacity = 0.28) => SDL.mat(color, { rough: 0.08, metal: 0, opacity, depthWrite: false, side: THREE.DoubleSide });
  function place(mesh, x, y, z, parent, o) {
    mesh.position.set(x || 0, y || 0, z || 0);
    if (o) {
      if (o.rx) mesh.rotation.x = o.rx;
      if (o.ry) mesh.rotation.y = o.ry;
      if (o.rz) mesh.rotation.z = o.rz;
      if (o.name) mesh.name = o.name;
    }
    const sh = !(o && o.noShadow);
    mesh.castShadow = sh; mesh.receiveShadow = true;
    (parent || scene).add(mesh);
    return mesh;
  }
  SDL.box = (w, h, d, color, x, y, z, parent, o) =>
    place(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), o && o.material ? o.material : SDL.mat(color, o)), x, y, z, parent, o);
  SDL.cyl = (rt, rb, h, color, x, y, z, parent, o) =>
    place(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, (o && o.seg) || 28, 1, !!(o && o.open)), o && o.material ? o.material : SDL.mat(color, o)), x, y, z, parent, o);
  SDL.sphere = (r, color, x, y, z, parent, o) =>
    place(new THREE.Mesh(new THREE.SphereGeometry(r, (o && o.seg) || 22, 16), o && o.material ? o.material : SDL.mat(color, o)), x, y, z, parent, o);
  SDL.torus = (r, tube, color, x, y, z, parent, o) =>
    place(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 40), o && o.material ? o.material : SDL.mat(color, o)), x, y, z, parent, o);
  SDL.group = function (id, x, y, z, parent) {
    const g = new THREE.Group();
    g.position.set(x || 0, y || 0, z || 0);
    (parent || scene).add(g);
    if (id) { g.name = id; OBJ[id] = g; }
    return g;
  };
  // Rounded-rectangle canvas texture with redraw()
  SDL.canvasTex = function (w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.redraw = (...a) => { ctx.clearRect(0, 0, w, h); draw(ctx, w, h, ...a); tex.needsUpdate = true; };
    tex.redraw();
    tex.canvas = c;
    return tex;
  };
  SDL.screen = function (w, h, pxW, pxH, draw, x, y, z, parent, o) {
    const tex = SDL.canvasTex(pxW, pxH, draw);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: !!(o && o.transparent), side: THREE.DoubleSide, toneMapped: false }));
    place(m, x, y, z, parent, Object.assign({ noShadow: true }, o || {}));
    m.tex = tex;
    return m;
  };

  /* ---------------- screen viewer: show a 3D screen's canvas large, live ---------------- */
  const zoomables = {};
  let openZoom = null;
  SDL.zoomable = (id, mesh, title, note) => { zoomables[id] = { mesh, title, note }; };
  SDL.hasZoomable = () => Object.keys(zoomables).length > 0;
  function viewerEl() {
    let v = $('#scrView');
    if (v) return v;
    v = document.createElement('section');
    v.id = 'scrView'; v.hidden = true; v.setAttribute('aria-label', '螢幕放大檢視');
    v.innerHTML = '<div class="sv-head"><b class="sv-title"></b><span class="sv-note"></span>' +
      '<div class="seg sv-mode" role="group" aria-label="大小"><button type="button" data-m="fit" aria-pressed="true">符合視窗</button><button type="button" data-m="full" aria-pressed="false">原始大小</button></div>' +
      '<button type="button" class="sv-x" aria-label="關閉放大檢視" title="關閉（Esc）">×</button></div><div class="sv-body fit"></div>';
    $('#stage').appendChild(v);
    v.querySelector('.sv-x').onclick = () => SDL.closeScreen();
    v.querySelectorAll('.sv-mode button').forEach((b) => b.addEventListener('click', () => {
      v.querySelectorAll('.sv-mode button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      v.querySelector('.sv-body').classList.toggle('fit', b.dataset.m === 'fit');
    }));
    return v;
  }
  SDL.openScreen = function (id) {
    const Z = zoomables[id || Object.keys(zoomables)[0]];
    if (!Z) return;
    SDL.hideCard();
    const v = viewerEl();
    v.querySelector('.sv-title').textContent = Z.title;
    v.querySelector('.sv-note').textContent = Z.note || '';
    const body = v.querySelector('.sv-body');
    const c = Z.mesh.tex.canvas;
    if (c.parentNode !== body) { body.innerHTML = ''; body.appendChild(c); } // the texture canvas itself: redraws show up live
    v.hidden = false; openZoom = id;
    const b = $('#btnScreen'); if (b) b.setAttribute('aria-pressed', 'true');
  };
  SDL.closeScreen = function () {
    const v = $('#scrView');
    if (v) { v.hidden = true; const c = v.querySelector('canvas'); if (c) c.remove(); }
    openZoom = null;
    const b = $('#btnScreen'); if (b) b.setAttribute('aria-pressed', 'false');
  };
  SDL.toggleScreen = () => (openZoom ? SDL.closeScreen() : SDL.openScreen());
  SDL.font =(px, weight = 500, fam = 'body') =>
    `${weight} ${px}px ${fam === 'mono' ? '"JetBrains Mono",Consolas,monospace' : '"Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif'}`;
  SDL.roundRect = function (ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  };

  /* ---------------- picking, labels, info card ---------------- */
  let onPick = null;
  SDL.onPick = (fn) => { onPick = fn; };
  SDL.tag = function (obj, id) {
    obj.traverse((o) => {
      if (o.isMesh && !o.userData.pick) { o.userData.pick = id; pickables.push(o); }
    });
    return obj;
  };
  function initPicking(canvas) {
    const ray = new THREE.Raycaster();
    const v = new THREE.Vector2();
    let down = null;
    const hit = (e) => {
      const r = canvas.getBoundingClientRect();
      v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v, camera);
      const vis = pickables.filter((m) => { let o = m; while (o) { if (!o.visible) return false; o = o.parent; } return true; });
      const hs = ray.intersectObjects(vis, false);
      return hs.length ? hs[0].object.userData.pick : null;
    };
    canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointerup', (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]);
      down = null;
      if (moved > 6) return;
      const id = hit(e);
      if (id && onPick) onPick(id);
      else if (!id) SDL.hideCard(); // click on empty space closes the info card
    });
    let lastHover = 0;
    canvas.addEventListener('pointermove', (e) => {
      if (e.buttons) return;
      const now = performance.now();
      if (now - lastHover < 60) return;
      lastHover = now;
      canvas.classList.toggle('hovering', !!hit(e));
    });
  }
  const labels = [];
  SDL.label = function (id, text, target, off = [0, 0.06, 0], o = {}) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'lbl' + (o.keep ? ' keep' : '');
    el.textContent = text;
    el.addEventListener('click', () => onPick && onPick(o.pick || id));
    $('#labels').appendChild(el);
    const L = { id, el, target, off: new THREE.Vector3(...off), show: true };
    labels.push(L);
    return L;
  };
  SDL.removeLabel = function (L) {
    const i = labels.indexOf(L);
    if (i >= 0) labels.splice(i, 1);
    L.el.remove();
  };
  SDL.labelVisible = function (ids, on) {
    labels.forEach((L) => { if (ids.includes(L.id)) L.show = on; });
  };
  SDL.hotLabels = function (ids) {
    labels.forEach((L) => L.el.classList.toggle('hot', !!ids && ids.includes(L.id)));
  };
  const tmpV = new THREE.Vector3();
  function updateLabels() {
    if (!labels.length) return;
    const w = stageEl.clientWidth, h = stageEl.clientHeight;
    for (const L of labels) {
      let vis = L.show;
      if (vis && L.target && !L.target.isVector3) {
        let o = L.target;
        while (o) { if (!o.visible) { vis = false; break; } o = o.parent; }
      }
      if (!vis) { L.el.style.display = 'none'; continue; }
      if (L.target.isVector3) tmpV.copy(L.target); else L.target.getWorldPosition(tmpV);
      tmpV.add(L.off).project(camera);
      if (tmpV.z > 1 || tmpV.z < -1) { L.el.style.display = 'none'; continue; }
      L.el.style.display = '';
      L.el.style.left = ((tmpV.x + 1) / 2) * w + 'px';
      L.el.style.top = ((1 - tmpV.y) / 2) * h + 'px';
    }
  }
  SDL.INFO = {};
  SDL.showCard = function (id) {
    const I = SDL.INFO[id];
    const card = $('#card');
    if (!I) { card.hidden = true; return; }
    let html = `<button class="x" type="button" aria-label="關閉">×</button><h3>${I.n}</h3>`;
    if (I.k) html += `<div class="sub">${I.k}</div>`;
    if (I.specs && I.specs.length) html += '<dl>' + I.specs.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('') + '</dl>';
    if (I.d) html += `<div>${I.d}</div>`;
    if (I.ref) html += `<div class="ref">${I.ref}</div>`;
    card.innerHTML = html;
    card.hidden = false;
    card.querySelector('.x').onclick = () => { card.hidden = true; };
  };
  SDL.hideCard = () => { $('#card').hidden = true; };
  // Temporary emissive glow (clones materials so shared ones are not affected)
  SDL.highlight = function (id, ms = 1800) {
    const g = OBJ[id];
    if (!g) return;
    const accent = new THREE.Color(SDL.cssVar('--accent') || '#2f6fd6');
    const touched = [];
    g.traverse((o) => {
      if (!o.isMesh || o.userData.noHL) return;
      const orig = o.material;
      const m = orig.clone();
      m.emissive = accent.clone();
      m.emissiveIntensity = 0.0;
      o.material = m;
      touched.push([o, orig, m]);
    });
    SDL.tween(ms, null, (p) => {
      const k = Math.sin(p * Math.PI * 3) * 0.5 + 0.5;
      touched.forEach(([, , m]) => { m.emissiveIntensity = 0.55 * k * (1 - p * 0.3); });
    }, 'lin').then(() => {
      touched.forEach(([o, orig, m]) => { o.material = orig; m.dispose(); });
    });
  };
  // Camera flight
  SDL.fly = function (pos, tgt, ms = 900) {
    if (!camera) return Promise.resolve();
    const p0 = camera.position.clone(), t0 = controls.target.clone();
    const p1 = new THREE.Vector3(...pos), t1 = new THREE.Vector3(...tgt);
    // narrow stages (phones, split panes): back the camera off so the framed subject still fits
    const k = Math.pow(Math.max(1, 1.45 / (camera.aspect || 1.45)), 0.8);
    if (k > 1) p1.sub(t1).multiplyScalar(k).add(t1);
    return SDL.tween(ms, null, (e) => {
      camera.position.lerpVectors(p0, p1, e);
      controls.target.lerpVectors(t0, t1, e);
    });
  };
  // Fly to frame an object (by OBJ id) from the current viewing direction
  SDL.focus = function (id, dist) {
    const g = OBJ[id];
    if (!g) return;
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3());
    const s = box.getSize(new THREE.Vector3()).length();
    const d = dist || Math.max(0.35, s * 1.6);
    const dir = camera.position.clone().sub(controls.target).normalize();
    if (dir.y < 0.25) { dir.y = 0.35; dir.normalize(); }
    SDL.fly(c.clone().add(dir.multiplyScalar(d)).toArray(), c.toArray());
  };

  /* ---------------- caption & run badge ---------------- */
  SDL.say = function (html, k) {
    const cap = $('#caption .cap');
    if (!cap) return;
    cap.innerHTML = html ? (k ? `<span class="k">${k}</span>` : '') + html : '';
  };

  /* ---------------- Arm ---------------- */
  // Frame: arm reaches along local +z of yaw group. Elevation angles measured from horizontal.
  class Arm {
    constructor(o) {
      this.o = o;
      this.h0 = o.h0; this.L1 = o.L1; this.L2 = o.L2; this.T = o.tool;
      this.root = SDL.group(o.id || 'arm', o.x, o.y, o.z, o.parent);
      this.yawG = new THREE.Group(); this.root.add(this.yawG);
      this.shG = new THREE.Group(); this.shG.position.y = this.h0; this.yawG.add(this.shG);
      this.elG = new THREE.Group(); this.elG.position.z = this.L1; this.shG.add(this.elG);
      this.wrG = new THREE.Group(); this.wrG.position.z = this.L2; this.elG.add(this.wrG);
      this.rollG = new THREE.Group(); this.wrG.add(this.rollG);
      this.tcp = new THREE.Group(); this.tcp.position.z = this.T; this.rollG.add(this.tcp);
      this.q = { yaw: o.yaw0 || 0, sh: 1.2, el: 2.2, wr: 0, roll: 0 };
      this.mode = 'down';
      this.build(o.style || 'panda');
      this.apply();
    }
    build(style) {
      const W = style === 'doosan' ? '#f2f3f1' : '#f4f4f2';
      const J = style === 'doosan' ? '#3a4148' : '#2a2d31';
      const s = style === 'doosan' ? 1.18 : 1;
      const yawG = this.yawG, shG = this.shG, elG = this.elG, wrG = this.wrG;
      SDL.cyl(0.085 * s, 0.095 * s, 0.05, J, 0, 0.025, 0, yawG);
      SDL.cyl(0.062 * s, 0.07 * s, this.h0 - 0.02, W, 0, (this.h0 - 0.02) / 2 + 0.03, 0, yawG);
      SDL.cyl(0.066 * s, 0.066 * s, 0.13 * s, W, 0, 0, 0, shG, { rz: Math.PI / 2 });
      SDL.cyl(0.067 * s, 0.067 * s, 0.022, J, 0.07 * s, 0, 0, shG, { rz: Math.PI / 2 });
      SDL.cyl(0.052 * s, 0.056 * s, this.L1, W, 0, 0, this.L1 / 2, shG, { rx: Math.PI / 2 });
      SDL.cyl(0.058 * s, 0.058 * s, 0.12 * s, W, 0, 0, 0, elG, { rz: Math.PI / 2 });
      SDL.cyl(0.059 * s, 0.059 * s, 0.02, J, -0.062 * s, 0, 0, elG, { rz: Math.PI / 2 });
      SDL.cyl(0.044 * s, 0.05 * s, this.L2, W, 0, 0, this.L2 / 2, elG, { rx: Math.PI / 2 });
      SDL.cyl(0.046 * s, 0.046 * s, 0.1 * s, W, 0, 0, 0, wrG, { rz: Math.PI / 2 });
      SDL.cyl(0.047 * s, 0.047 * s, 0.018, J, 0.052 * s, 0, 0, wrG, { rz: Math.PI / 2 });
      // flange along tool axis
      SDL.cyl(0.04 * s, 0.04 * s, 0.05, W, 0, 0, 0.045, this.wrG, { rx: Math.PI / 2 });
      SDL.cyl(0.041 * s, 0.041 * s, 0.012, J, 0, 0, 0.075, this.wrG, { rx: Math.PI / 2 });
    }
    apply() {
      const q = this.q;
      this.yawG.rotation.y = q.yaw;
      this.shG.rotation.x = -q.sh;
      this.elG.rotation.x = q.el;
      this.wrG.rotation.x = q.wr;
      this.rollG.rotation.z = q.roll;
    }
    // tool angle phi: 0 = horizontal outward, -PI/2 = pointing down
    static phiOf(mode) { return mode === 'flat' ? 0 : mode === 'down' ? -Math.PI / 2 : typeof mode === 'number' ? mode : -Math.PI / 2; }
    ik(worldTarget, mode = 'down') {
      this.root.updateMatrixWorld();
      const p = this.root.worldToLocal(worldTarget.clone());
      const yaw = Math.atan2(p.x, p.z);
      const phi = Arm.phiOf(mode);
      const dirH = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const W = p.clone().sub(dirH.clone().multiplyScalar(this.T * Math.cos(phi))).sub(new THREE.Vector3(0, this.T * Math.sin(phi), 0));
      const r = Math.hypot(W.x, W.z) * Math.sign(W.x * dirH.x + W.z * dirH.z || 1);
      const zz = W.y - this.h0;
      let d = Math.hypot(r, zz);
      const L1 = this.L1, L2 = this.L2;
      const reach = d > L1 + L2 - 1e-4;
      d = SDL.clamp(d, Math.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4);
      const c2 = SDL.clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
      const a2 = Math.acos(c2);
      const a1 = Math.atan2(zz, r) + Math.atan2(L2 * Math.sin(a2), L1 + L2 * Math.cos(a2));
      const phi2 = a1 - a2;
      return { yaw, sh: a1, el: a2, wr: phi2 - phi, roll: this.q.roll, reach };
    }
    pose(target, mode = 'down') {
      const s = this.ik(target, mode);
      this.mode = mode;
      Object.assign(this.q, { yaw: s.yaw, sh: s.sh, el: s.el, wr: s.wr });
      this.apply();
    }
    tcpWorld() { this.root.updateMatrixWorld(true); return this.tcp.getWorldPosition(new THREE.Vector3()); }
    // joint interpolation (movej-like)
    moveTo(target, ms, id, mode = 'down', roll) {
      const s = this.ik(target, mode);
      const q0 = Object.assign({}, this.q);
      let dyaw = s.yaw - q0.yaw;
      while (dyaw > Math.PI) dyaw -= 2 * Math.PI;
      while (dyaw < -Math.PI) dyaw += 2 * Math.PI;
      const r1 = roll != null ? roll : q0.roll;
      this.mode = mode;
      return SDL.tween(ms, id, (e) => {
        this.q.yaw = q0.yaw + dyaw * e;
        this.q.sh = SDL.lerp(q0.sh, s.sh, e);
        this.q.el = SDL.lerp(q0.el, s.el, e);
        this.q.wr = SDL.lerp(q0.wr, s.wr, e);
        this.q.roll = SDL.lerp(q0.roll, r1, e);
        this.apply();
      });
    }
    // straight line of the tool point (movel-like)
    moveLine(target, ms, id, mode) {
      const m = mode || this.mode;
      const p0 = this.tcpWorld();
      const p1 = target.clone();
      const tmp = new THREE.Vector3();
      this.mode = m;
      return SDL.tween(ms, id, (e) => {
        tmp.lerpVectors(p0, p1, e);
        const s = this.ik(tmp, m);
        this.q.yaw = s.yaw; this.q.sh = s.sh; this.q.el = s.el; this.q.wr = s.wr;
        this.apply();
      });
    }
    rollTo(angle, ms, id, ease = 'io') {
      const r0 = this.q.roll;
      return SDL.tween(ms, id, (e) => { this.q.roll = SDL.lerp(r0, angle, e); this.apply(); }, ease);
    }
    joints(qt, ms, id) {
      const q0 = Object.assign({}, this.q);
      return SDL.tween(ms, id, (e) => {
        for (const k in qt) this.q[k] = SDL.lerp(q0[k], qt[k], e);
        this.apply();
      });
    }
    hold(obj) { this.tcp.attach(obj); }
    release(obj, parent) { (parent || scene).attach(obj); }
  }
  SDL.Arm = Arm;
  SDL.V = (x, y, z) => new THREE.Vector3(x, y, z);

  /* ---------------- chapters & reading panel ---------------- */
  const CH = { list: [], idx: -1, opts: {} };
  SDL.CH = CH;
  const SEEN_KEY = () => 'sdlp-seen-' + (CH.opts.key || 'x');
  function loadSeen() { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY()) || '[]')); } catch (e) { return new Set(); } }
  function saveSeen(s) { try { localStorage.setItem(SEEN_KEY(), JSON.stringify([...s])); } catch (e) { /* ignore */ } }

  // 中文影片：沒有 JS 時連結直接開 mp4；有 JS 時在頁面上播放，關閉就卸載影片
  function openVideo(e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const d = document.createElement('dialog');
    d.id = 'videoDlg';
    d.innerHTML = '<form method="dialog"><button class="tbtn">✕ 關閉</button></form><video controls autoplay playsinline></video>';
    d.lastChild.src = e.currentTarget.href;
    d.onkeydown = (k) => k.stopPropagation(); // ← → 留給影片，不切換章節
    d.onclick = (c) => { if (c.target === d) d.close(); };
    d.onclose = () => d.remove();
    document.body.append(d);
    d.showModal();
  }

  SDL.initChapters = function (list, opts = {}) {
    CH.list = list; CH.opts = opts;
    const seen = loadSeen();
    const ol = $('#nav ol');
    const sel = $('#navSelect');
    list.forEach((c, i) => {
      const li = document.createElement('li');
      if (seen.has(c.id)) li.classList.add('seen');
      li.innerHTML = `<button type="button" data-i="${i}"><span class="no">${c.no != null ? c.no : i}</span><span class="nt"><b>${c.t}</b><small>${c.sec || ''}</small></span></button>`;
      li.querySelector('button').onclick = () => SDL.go(i);
      ol.appendChild(li);
      const op = document.createElement('option');
      op.value = i; op.textContent = `${c.no != null ? c.no : i}. ${c.t}`;
      sel.appendChild(op);
    });
    sel.onchange = () => SDL.go(+sel.value);
    $('#prevBtn').onclick = () => SDL.go(CH.idx - 1);
    $('#nextBtn').onclick = () => SDL.go(CH.idx + 1);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { SDL.closeScreen(); SDL.hideCard(); return; }
      if (e.target.closest('input,textarea,select,[contenteditable]')) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { SDL.go(CH.idx + 1); e.preventDefault(); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { SDL.go(CH.idx - 1); e.preventDefault(); }
    });
    window.addEventListener('hashchange', () => {
      const i = idxFromHash();
      if (i >= 0 && i !== CH.idx) SDL.go(i);
    });
    // stage toolbar
    $('#btnStop').onclick = () => { SDL.cancel(); hideBadge(); SDL.say(''); if (CH.opts.reset) CH.opts.reset(); const c = CH.list[CH.idx]; if (c && c.enter) c.enter(); };
    $('#btnView').onclick = () => { const c = CH.list[CH.idx]; if (c && c.cam) SDL.fly(c.cam.slice(0, 3), c.cam.slice(3)); };
    const lb = $('#btnLabels');
    lb.onclick = () => { const off = $('#labels').classList.toggle('off'); lb.setAttribute('aria-pressed', String(!off)); };
    $$('#speed button').forEach((b) => {
      b.onclick = () => {
        SDL.setSpeed(+b.dataset.v);
        $$('#speed button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      };
    });
    $('#btnTheme').onclick = SDL.toggleTheme;
    $('#btnVideo').onclick = openVideo;
    if (SDL.hasZoomable() && !$('#btnScreen')) {
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'btnScreen'; b.className = 'tbtn'; b.textContent = '📺 螢幕'; b.setAttribute('aria-pressed', 'false');
      b.title = '放大檢視場景中的螢幕內容（Esc 關閉）';
      b.onclick = SDL.toggleScreen;
      $('#btnStop').before(b);
    }
    initReaderTools();
    const start = idxFromHash();
    SDL.go(start >= 0 ? start : 0, true);
  };
  // Reading panel: drag the left edge to resize (saved per browser), A− / A+ to zoom the text
  function initReaderTools() {
    const app = $('#app'), reader = $('#reader');
    const KW = 'sdlp-readW', KZ = 'sdlp-readZoom';
    const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const set = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* ignore */ } };
    const navW = () => { const n = $('#nav'); return n && getComputedStyle(n).display !== 'none' ? n.offsetWidth : 0; };
    const clampW = (w) => SDL.clamp(w, 300, Math.max(320, window.innerWidth - navW() - 280));
    const applyW = (w) => { if (w == null) app.style.removeProperty('--readW'); else app.style.setProperty('--readW', Math.round(clampW(w)) + 'px'); };
    const w0 = +get(KW); if (w0) applyW(w0);
    const sp = document.createElement('div');
    sp.id = 'splitter'; sp.tabIndex = 0; sp.setAttribute('role', 'separator'); sp.setAttribute('aria-orientation', 'vertical');
    sp.setAttribute('aria-label', '拖曳調整閱讀欄寬度（雙擊還原）'); sp.title = '拖曳調整閱讀欄寬度（雙擊還原）';
    reader.appendChild(sp);
    let drag = null;
    sp.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, w: reader.offsetWidth }; sp.setPointerCapture(e.pointerId); sp.classList.add('drag'); document.body.classList.add('resizing'); e.preventDefault(); });
    sp.addEventListener('pointermove', (e) => { if (!drag) return; applyW(drag.w + (drag.x - e.clientX)); });
    const end = () => { if (!drag) return; drag = null; sp.classList.remove('drag'); document.body.classList.remove('resizing'); set(KW, reader.offsetWidth); };
    sp.addEventListener('pointerup', end); sp.addEventListener('pointercancel', end);
    sp.addEventListener('dblclick', () => { applyW(null); set(KW, null); });
    sp.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault(); e.stopPropagation();
      applyW(reader.offsetWidth + (e.key === 'ArrowLeft' ? 30 : -30)); set(KW, reader.offsetWidth);
    });
    window.addEventListener('resize', () => { const w = +get(KW); if (w) applyW(w); });
    const tools = document.createElement('div'); tools.id = 'rtools';
    tools.innerHTML = '<button type="button" data-z="-1" title="縮小文字">A−</button><button type="button" data-z="0" title="原始大小">100%</button><button type="button" data-z="1" title="放大文字">A+</button>';
    reader.appendChild(tools);
    let z = +get(KZ) || 1;
    const applyZ = () => { app.style.setProperty('--readZoom', z); tools.querySelector('[data-z="0"]').textContent = Math.round(z * 100) + '%'; };
    applyZ();
    tools.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      const d = +b.dataset.z; z = d === 0 ? 1 : SDL.clamp(Math.round((z + d * 0.1) * 10) / 10, 0.8, 1.6); applyZ(); set(KZ, z);
    }));
  }
  function idxFromHash() {
    const m = /(?:^#|&)c=([\w-]+)/.exec(location.hash);
    if (!m) return -1;
    return CH.list.findIndex((c) => c.id === m[1]);
  }
  function hideBadge() { const b = $('#runbadge'); if (b) b.hidden = true; }
  SDL.go = function (i, first) {
    if (i < 0 || i >= CH.list.length) return;
    SDL.cancel(); hideBadge(); SDL.say(''); SDL.hideCard();
    const prev = CH.list[CH.idx];
    if (prev && prev.leave) prev.leave();
    if (CH.opts.reset) CH.opts.reset();
    CH.idx = i;
    const c = CH.list[i];
    $$('#nav li button').forEach((b, j) => b.setAttribute('aria-current', String(j === i)));
    const cur = $$('#nav li')[i];
    if (cur) { cur.classList.add('seen'); cur.scrollIntoView({ block: 'nearest' }); }
    const seen = loadSeen(); seen.add(c.id); saveSeen(seen);
    $('#navSelect').value = i;
    $('#rhead').innerHTML = `<div class="sec">${c.sec || ''}</div><h2>${c.t}</h2>${c.en ? `<div class="en">${c.en}</div>` : ''}`;
    const body = $('#rbody');
    body.innerHTML = typeof c.html === 'function' ? c.html() : c.html || '';
    body.scrollTop = 0;
    if (c.mount) { try { c.mount(body); } catch (e) { console.error(e); } }
    bindBody(body, c);
    const pv = CH.list[i - 1], nx = CH.list[i + 1];
    $('#prevBtn').disabled = !pv; $('#nextBtn').disabled = !nx;
    $('#prevBtn').innerHTML = pv ? `<small>← 上一章</small><span>${pv.t}</span>` : '<small>← 上一章</small><span>—</span>';
    $('#nextBtn').innerHTML = nx ? `<small>下一章 →</small><span>${nx.t}</span>` : '<small>下一章 →</small><span>—</span>';
    const h = '#c=' + c.id;
    if (location.hash !== h) history.replaceState(null, '', h);
    if (c.enter) { try { c.enter(); } catch (e) { console.error(e); } }
    SDL.hotLabels(c.hot || null);
    if (c.cam) SDL.fly(c.cam.slice(0, 3), c.cam.slice(3), first ? 10 : 1000);
    document.title = `${c.t} · ${CH.opts.title || ''}`;
  };
  SDL.runAct = async function (fn, btn) {
    const id = SDL.newRun();
    const badge = $('#runbadge');
    badge.hidden = false; badge.textContent = '▶ 播放中（■ 停止可中斷）';
    if (btn) btn.disabled = true;
    try { await fn(id); if (SDL.alive(id)) SDL.say(SDL.lastDone || '', '完成'); }
    catch (e) { if (!SDL.isAbort(e)) console.error(e); }
    finally { if (SDL.alive(id)) badge.hidden = true; if (btn) btn.disabled = false; }
  };
  function bindBody(body, c) {
    $$('[data-act]', body).forEach((b) => {
      const fn = c.acts && c.acts[b.dataset.act];
      if (!fn) { b.disabled = true; return; }
      b.addEventListener('click', () => SDL.runAct(fn, b));
    });
    $$('[data-fly]', body).forEach((b) => {
      b.addEventListener('click', () => { const v = b.dataset.fly.split(',').map(Number); SDL.fly(v.slice(0, 3), v.slice(3)); });
    });
    $$('[data-card]', body).forEach((b) => {
      b.addEventListener('click', (e) => { e.preventDefault(); const id = b.dataset.card; SDL.showCard(id); SDL.highlight(id); SDL.focus(id); });
    });
    $$('[data-ch]', body).forEach((b) => {
      b.addEventListener('click', (e) => { e.preventDefault(); const j = CH.list.findIndex((x) => x.id === b.dataset.ch); if (j >= 0) SDL.go(j); });
    });
  }
  SDL.pick = function (id) {
    if (zoomables[id]) { SDL.openScreen(id); return; } // screens open the large live viewer instead of a card
    SDL.showCard(id); SDL.highlight(id);
  };
})();
