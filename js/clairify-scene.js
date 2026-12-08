/* clairify-scene.js — 3D lab for Yoshikawa et al. 2023 (CLAIRify + constrained TAMP).
   Franka Panda (7-DoF) + Dynamixel servo (8th DoF) + Robotiq 2F-85 mounted parallel to the floor,
   RealSense D435i in-hand camera, IKA RET control-visc (scale + hotplate + stirrer), Sartorius Entris scale,
   beakers with AprilTag markers, and a floating "CLAIRify screen" that shows NL → XDL → plan.
   Positions and sizes are illustrative (not measured from the paper). */
(function () {
  'use strict';
  const { V, box, cyl, sphere, group, mat, glass, tween, sleep, check, rad } = SDL;
  const TY = 0.75; // table top height (m)
  const CL = (window.CL = { TY });

  SDL.initStage({ cam: [1.5, 1.55, 1.75], target: [0, 0.95, 0] });
  const scene = SDL.scene;

  /* ---------- table ---------- */
  const table = group('table', 0, 0, 0.02);
  box(1.5, 0.04, 0.9, '#cfd5da', 0, TY - 0.02, 0, table, { rough: 0.85 });
  [[-0.7, -0.4], [0.7, -0.4], [-0.7, 0.4], [0.7, 0.4]].forEach(([x, z]) => box(0.04, TY - 0.04, 0.04, '#8b949c', x, (TY - 0.04) / 2, z, table));
  SDL.tag(table, 'table');

  /* ---------- robot: Panda + 8th DoF + gripper ---------- */
  const arm = new SDL.Arm({ id: 'robot', x: 0, y: TY, z: -0.36, h0: 0.333, L1: 0.33, L2: 0.39, tool: 0.3, style: 'panda' });
  CL.arm = arm;
  box(0.2, 0.012, 0.2, '#2a2d31', 0, 0.006, 0, arm.root);
  const rollG = arm.rollG;
  // 8th DoF: Dynamixel XM540-W150 servo directly before the gripper
  const servo = new THREE.Group(); servo.name = 'servo'; rollG.add(servo); SDL.OBJ.servo = servo;
  box(0.048, 0.06, 0.05, '#1c1e21', 0, 0, 0.115, servo, { rough: 0.5 });
  cyl(0.02, 0.02, 0.012, '#3a3f45', 0, 0, 0.144, servo, { rx: Math.PI / 2 });
  const servoHorn = cyl(0.016, 0.016, 0.006, '#c9cdd1', 0, 0, 0.152, servo, { rx: Math.PI / 2, metal: 0.6 });
  // Robotiq 2F-85
  const gripper = new THREE.Group(); gripper.name = 'gripper'; rollG.add(gripper); SDL.OBJ.gripper = gripper;
  box(0.08, 0.06, 0.07, '#3d4248', 0, 0, 0.195, gripper, { rough: 0.45, metal: 0.3 });
  box(0.07, 0.04, 0.02, '#2b2f34', 0, 0, 0.237, gripper);
  const fingers = [-1, 1].map((s) => {
    const f = new THREE.Group(); gripper.add(f);
    box(0.012, 0.034, 0.06, '#1f2226', 0, 0, 0.275, f, { rough: 0.6 });
    box(0.004, 0.03, 0.035, '#5b6168', -s * 0.007, 0, 0.29, f);
    f.position.x = s * 0.045; f.userData.s = s;
    return f;
  });
  let jaw = 0.09;
  CL.setJaw = (w, ms, id) => {
    const w0 = jaw;
    return tween(ms || 300, id, (e) => { jaw = SDL.lerp(w0, w, e); fingers.forEach((f) => { f.position.x = f.userData.s * (jaw / 2 + 0.006); }); });
  };
  // RealSense D435i on top of the gripper (in-hand, active vision)
  const cam = new THREE.Group(); cam.name = 'realsense'; rollG.add(cam); SDL.OBJ.realsense = cam;
  box(0.09, 0.025, 0.026, '#202326', 0, 0.045, 0.19, cam, { rough: 0.4 });
  [-0.03, -0.01, 0.015, 0.032].forEach((x) => cyl(0.005, 0.005, 0.004, '#0b0d10', x, 0.045, 0.204, cam, { rx: Math.PI / 2 }));
  SDL.tag(cam, 'realsense'); SDL.tag(servo, 'servo'); SDL.tag(gripper, 'gripper'); SDL.tag(arm.root, 'robot');
  const HOME = V(0.05, 1.08, 0.22);
  CL.HOME = HOME;
  arm.pose(HOME, 'flat');

  /* ---------- AprilTag-like texture ---------- */
  function tagTex(seed) {
    return SDL.canvasTex(64, 64, (ctx, w) => {
      const r = SDL.rng(seed * 977 + 13);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, w);
      ctx.fillStyle = '#000'; ctx.fillRect(6, 6, 52, 52);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
        if (r() > 0.5) { ctx.fillStyle = '#fff'; ctx.fillRect(14 + i * 6, 14 + j * 6, 6, 6); }
      }
    });
  }

  /* ---------- vessels ---------- */
  // v = {g, r, h, cap(g), mass, liq, powder, setFill()}
  function vessel(id, name, x, z, o) {
    const r = o.r, h = o.h;
    const g = group(id, x, TY + (o.y0 || 0), z);
    const wall = cyl(r, r * 0.97, h, '#cfe3ee', 0, h / 2, 0, g, { open: true, material: glass(), noShadow: true });
    wall.userData.noHL = false;
    cyl(r * 0.97, r * 0.97, 0.003, '#cfe3ee', 0, 0.0015, 0, g, { material: glass('#cfe3ee', 0.35) });
    SDL.torus(r, 0.0018, '#e8f1f6', 0, h, 0, g, { rx: Math.PI / 2, opacity: 0.6 });
    const liqMat = mat('#bfe3ff', { opacity: 0.62, rough: 0.2, unique: true, depthWrite: false });
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.93, r * 0.9, 1, 28), liqMat);
    liq.position.y = 0.002; liq.scale.y = 0.0001; liq.visible = false; g.add(liq);
    const powMat = mat('#f4f4f0', { rough: 0.95, unique: true });
    const pow = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.92, 1, 24), powMat);
    pow.visible = false; g.add(pow);
    let tagMesh = null;
    if (o.tag != null) {
      tagMesh = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.9, r * 0.9), new THREE.MeshBasicMaterial({ map: tagTex(o.tag), toneMapped: false }));
      tagMesh.position.set(0, h * 0.55, -r - 0.001); tagMesh.rotation.y = Math.PI; g.add(tagMesh);
    }
    const v = { id, name, g, r, h, cap: o.cap || 100, mass: 0, powder: 0, liq, pow, liqMat, powMat, tagMesh, tagId: o.tag, home: V(x, TY + (o.y0 || 0), z), color: '#bfe3ff' };
    v.setFill = function (f) {
      if (f.color) { v.color = f.color; liqMat.color.set(f.color); }
      if (f.opacity != null) liqMat.opacity = f.opacity;
      if (f.mass != null) v.mass = f.mass;
      if (f.powder != null) v.powder = f.powder;
      if (f.powderColor) powMat.color.set(f.powderColor);
      const lv = SDL.clamp(v.mass / v.cap, 0, 1) * h * 0.92;
      liq.visible = lv > 0.0005; liq.scale.y = Math.max(0.0001, lv); liq.position.y = 0.003 + lv / 2;
      const pv = SDL.clamp(v.powder / (v.cap * 0.6), 0, 1) * h * 0.5;
      pow.visible = pv > 0.0005; pow.scale.y = Math.max(0.0001, pv); pow.position.y = 0.003 + pv / 2;
    };
    SDL.tag(g, id);
    return v;
  }
  const V_ = {};
  V_.A = vessel('vesA', '燒杯 A', -0.2, 0.2, { r: 0.034, h: 0.09, cap: 100, tag: 1 });
  V_.B = vessel('vesB', '燒杯 B', -0.02, 0.3, { r: 0.034, h: 0.09, cap: 100, tag: 2 });
  V_.C = vessel('vesC', '燒杯 C', -0.36, 0.3, { r: 0.034, h: 0.09, cap: 100, tag: 3 });
  V_.D = vessel('vesD', '燒杯 D', 0.17, 0.36, { r: 0.034, h: 0.09, cap: 100, tag: 4 });
  CL.V = V_;

  /* ---------- IKA RET control-visc (scale + hotplate + stirrer) ---------- */
  const ika = group('ika', 0.38, TY, 0.12);
  box(0.17, 0.1, 0.27, '#f2f2ef', 0, 0.05, 0, ika, { rough: 0.5 });
  box(0.17, 0.02, 0.06, '#2d3238', 0, 0.06, 0.105, ika, { rx: -0.35 });
  const plateMat = mat('#c8ccd0', { metal: 0.6, rough: 0.35, unique: true });
  cyl(0.07, 0.07, 0.012, '#c8ccd0', 0, 0.106, -0.03, ika, { material: plateMat });
  const ikaDisp = SDL.screen(0.11, 0.035, 220, 70, (ctx, w, h, s = {}) => {
    ctx.fillStyle = '#0d1a12'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7dffb0'; ctx.font = SDL.font(30, 600, 'mono'); ctx.textBaseline = 'middle';
    ctx.fillText(`${(s.g != null ? s.g : 0).toFixed(1)} g`, 10, 24);
    ctx.font = SDL.font(20, 500, 'mono'); ctx.fillStyle = s.heat ? '#ffb07a' : '#7dffb0';
    ctx.fillText(`${Math.round(s.T != null ? s.T : 25)}°C  ${s.rpm ? s.rpm + ' rpm' : 'stir off'}`, 10, 54);
  }, 0, 0.068, 0.1355, ika, { rx: -0.35 });
  SDL.tag(ika, 'ika');
  CL.ikaState = { g: 0, T: 25, rpm: 0, heat: false };
  CL.ikaShow = (patch) => { Object.assign(CL.ikaState, patch); ikaDisp.tex.redraw(CL.ikaState); };
  CL.plateGlow = (k) => { plateMat.emissive = new THREE.Color('#ff4a1c'); plateMat.emissiveIntensity = k; };

  // Target dish on the IKA plate (Petri / crystallizing dish) with stir bar
  const dish = vessel('dish', '目標容器（培養皿）', 0.38, 0.09, { r: 0.05, h: 0.05, cap: 140, y0: 0.112 });
  dish.g.position.set(0.38, TY + 0.112, 0.09);
  dish.home = dish.g.position.clone();
  const stirBar = cyl(0.004, 0.004, 0.03, '#ffffff', 0, 0.006, 0, dish.g, { rz: Math.PI / 2 });
  CL.dish = dish;
  // alum crystals (hidden until recrystallization)
  const crystals = new THREE.Group(); dish.g.add(crystals);
  const cr = SDL.rng(7);
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.0035 + cr() * 0.004), mat('#eef6fb', { rough: 0.15, opacity: 0.9 }));
    const a = cr() * Math.PI * 2, rr = Math.sqrt(cr()) * 0.042;
    m.position.set(Math.cos(a) * rr, 0.006, Math.sin(a) * rr);
    m.rotation.set(cr() * 3, cr() * 3, cr() * 3);
    m.scale.setScalar(0.001);
    crystals.add(m);
  }
  CL.crystals = (k) => crystals.children.forEach((m, i) => m.scale.setScalar(Math.max(0.001, SDL.clamp(k * 1.6 - i / 40, 0, 1))));
  let stirring = 0;
  SDL.onTick((dt) => { if (stirring) stirBar.rotation.y += dt * stirring; });
  CL.stir = (rpm) => { stirring = rpm ? rpm / 60 * Math.PI * 2 * 0.3 : 0; CL.ikaShow({ rpm }); };

  /* ---------- Sartorius Entris ---------- */
  const sart = group('sartorius', -0.5, TY, -0.18);
  box(0.2, 0.07, 0.28, '#f4f4f2', 0, 0.035, 0, sart, { rough: 0.5 });
  cyl(0.065, 0.065, 0.008, '#cfd3d6', 0, 0.075, -0.03, sart, { metal: 0.6, rough: 0.3 });
  const sDisp = SDL.screen(0.09, 0.025, 180, 50, (ctx, w, h, g = 0) => {
    ctx.fillStyle = '#1a2229'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#dfe9f2'; ctx.font = SDL.font(28, 600, 'mono'); ctx.textBaseline = 'middle';
    ctx.fillText(`${g.toFixed(2)} g`, 12, h / 2 + 2);
  }, 0, 0.05, 0.1405, sart);
  SDL.tag(sart, 'sartorius');

  /* ---------- pour stream & spill droplets ---------- */
  const streamMat = mat('#9fd3ff', { opacity: 0.7, unique: true, depthWrite: false });
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.003, 1, 10), streamMat);
  stream.visible = false; scene.add(stream);
  CL.streamBetween = (a, b, color) => {
    if (!a) { stream.visible = false; return; }
    stream.visible = true;
    if (color) streamMat.color.set(color);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    stream.position.copy(mid);
    const len = a.distanceTo(b);
    stream.scale.set(1, len, 1);
    stream.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  };
  const drops = [];
  CL.spill = (v, n, color) => {
    const lip = v.g.localToWorld(V(-v.r, v.h, 0));
    for (let i = 0; i < n; i++) {
      const m = sphere(0.0035, color || v.color, lip.x, lip.y, lip.z, scene, { opacity: 0.8 });
      drops.push({ m, vel: V((Math.random() - 0.5) * 0.25, Math.random() * 0.15, (Math.random() - 0.5) * 0.25), life: 0 });
    }
  };
  SDL.onTick((dt) => {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.life += dt;
      if (d.m.position.y > TY + 0.002) {
        d.vel.y -= 9.8 * dt * 0.5;
        d.m.position.addScaledVector(d.vel, dt);
        if (d.m.position.y <= TY + 0.002) { d.m.position.y = TY + 0.002; d.m.scale.set(2.2, 0.25, 2.2); }
      }
    }
  });
  CL.clearSpill = () => { drops.forEach((d) => scene.remove(d.m)); drops.length = 0; };

  /* ---------- floating CLAIRify screen ---------- */
  const SCR = { title: 'CLAIRify → TAMP → 機器人', cols: [], foot: '' };
  function wrapLines(ctx, text, maxW) {
    const out = []; let line = '';
    for (const ch of String(text)) {
      if (ch === '\n') { out.push(line); line = ''; continue; }
      const t = line + ch;
      if (ctx.measureText(t).width > maxW && line) { out.push(line); line = ch; } else line = t;
    }
    out.push(line);
    return out;
  }
  const screen = SDL.screen(1.16, 0.537, 1340, 620, (ctx, w, h) => {
    ctx.fillStyle = '#12161b'; SDL.roundRect(ctx, 0, 0, w, h, 24); ctx.fill();
    ctx.strokeStyle = '#3a4550'; ctx.lineWidth = 3; SDL.roundRect(ctx, 2, 2, w - 4, h - 4, 22); ctx.stroke();
    ctx.fillStyle = '#e7edf3'; ctx.font = SDL.font(30, 700); ctx.textBaseline = 'top';
    ctx.fillText(SCR.title, 28, 20);
    if (SCR.badge) {
      ctx.font = SDL.font(22, 600); const bw = ctx.measureText(SCR.badge).width + 28;
      ctx.fillStyle = SCR.badgeColor || '#5a4fcf'; SDL.roundRect(ctx, w - bw - 24, 20, bw, 38, 19); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(SCR.badge, w - bw - 10, 27);
    }
    const cols = SCR.cols, n = cols.length || 1, gap = 18, cw = (w - 56 - gap * (n - 1)) / n;
    cols.forEach((c, i) => {
      const x = 28 + i * (cw + gap), y = 72;
      ctx.fillStyle = '#1b2128'; SDL.roundRect(ctx, x, y, cw, h - y - 56, 14); ctx.fill();
      ctx.fillStyle = '#9fb0c0'; ctx.font = SDL.font(20, 600); ctx.fillText(c.h, x + 14, y + 12);
      let yy = y + 44;
      ctx.font = c.mono ? SDL.font(17, 400, 'mono') : SDL.font(20, 400);
      for (const L of c.lines || []) {
        const lines = wrapLines(ctx, L.t, cw - 30);
        for (const ln of lines) {
          if (yy > h - 80) break;
          if (L.bg) { ctx.fillStyle = L.bg; ctx.fillRect(x + 8, yy - 3, cw - 16, (c.mono ? 22 : 26)); }
          ctx.fillStyle = L.c || '#dbe4ec';
          ctx.fillText(ln, x + 14, yy);
          yy += c.mono ? 22 : 27;
        }
      }
    });
    if (SCR.foot) { ctx.fillStyle = '#9fb0c0'; ctx.font = SDL.font(20, 500); ctx.fillText(SCR.foot, 28, h - 42); }
  }, -0.8, 1.4, -0.5, null, { ry: 0.55 });
  SDL.OBJ.screen = screen;
  SDL.zoomable('screen', screen, 'CLAIRify 畫面（示意）', '自然語言 → XDL（含 verifier 錯誤）→ TAMP 計畫；動畫播放時會即時更新。不是論文的介面截圖。');
  SDL.tag(screen, 'screen');
  CL.screen = (s) => { Object.assign(SCR, s); screen.tex.redraw(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { screen.tex.redraw(); ikaDisp.tex.redraw(CL.ikaState); sDisp.tex.redraw(0); });

  /* ---------- camera frustum (turbidity) ---------- */
  const frustum = new THREE.Group(); scene.add(frustum); frustum.visible = false;
  const fMat = new THREE.LineBasicMaterial({ color: 0x5a4fcf, transparent: true, opacity: 0.9 });
  CL.showFrustum = (on) => {
    frustum.clear();
    frustum.visible = !!on;
    if (!on) return;
    const c = cam.localToWorld(V(0, 0.045, 0.2));
    const d = dish.g.localToWorld(V(0, 0.01, 0));
    const s = 0.065;
    const corners = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, b]) => d.clone().add(V(a, 0, b)));
    corners.forEach((p) => frustum.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([c, p]), fMat)));
    frustum.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...corners, corners[0]]), fMat));
  };

  /* ---------- ghost grasp samples (PDDLStream streams) ---------- */
  const ghosts = new THREE.Group(); scene.add(ghosts);
  CL.ghostGrasps = (v, n) => {
    ghosts.clear();
    if (!v) return [];
    const c = v.g.localToWorld(V(0, v.h / 2, 0));
    const base = arm.root.position;
    const toward = Math.atan2(base.x - c.x, base.z - c.z);
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = toward + (i / n) * Math.PI * 2;
      let diff = Math.abs(((a - toward + Math.PI) % (Math.PI * 2)) - Math.PI);
      const ok = diff < 0.75;
      const gG = new THREE.Group();
      const m = mat(ok ? '#2fbf71' : '#e5484d', { opacity: 0.35, depthWrite: false });
      box(0.06, 0.045, 0.05, '', 0, 0, -0.07, gG, { material: m, noShadow: true });
      box(0.01, 0.03, 0.045, '', 0.045, 0, -0.025, gG, { material: m, noShadow: true });
      box(0.01, 0.03, 0.045, '', -0.045, 0, -0.025, gG, { material: m, noShadow: true });
      gG.position.copy(c);
      gG.rotation.y = a;
      ghosts.add(gG);
      out.push({ a, ok });
    }
    return out;
  };
  CL.clearGhosts = () => ghosts.clear();

  /* ---------- AprilTag detection flash ---------- */
  const tagBoxes = new THREE.Group(); scene.add(tagBoxes);
  CL.flashTags = async (vs, id) => {
    const lm = new THREE.LineBasicMaterial({ color: 0x2fbf71 });
    vs.forEach((v) => {
      if (!v.tagMesh) return;
      const p = v.tagMesh.getWorldPosition(V(0, 0, 0));
      const s = v.r * 0.6;
      const pts = [V(-s, -s, 0), V(s, -s, 0), V(s, s, 0), V(-s, s, 0), V(-s, -s, 0)].map((q) => q.add(p).add(V(0, 0, -0.002)));
      tagBoxes.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lm));
    });
    await sleep(1400, id);
    tagBoxes.clear();
  };
  CL.clearTags = () => tagBoxes.clear();

  /* ---------- robot motions ---------- */
  const dirFromBase = (p) => { const b = arm.root.position; const d = V(p.x - b.x, 0, p.z - b.z); return d.normalize(); };
  CL.center = (v) => { v.g.updateWorldMatrix(true, false); return v.g.localToWorld(V(0, v.h / 2, 0)); };
  let held = null;
  CL.held = () => held;
  CL.home = async (id, ms = 1300) => { await arm.moveTo(HOME, ms, id, 'flat', 0); };
  CL.grasp = async (v, id) => {
    const c = CL.center(v);
    const d = dirFromBase(c);
    const pre = c.clone().addScaledVector(d, -0.13).add(V(0, 0.01, 0));
    await CL.setJaw(0.095, 250, id);
    await arm.moveTo(pre, 1000, id, 'flat', 0);
    await arm.moveLine(c, 500, id, 'flat');
    await CL.setJaw(v.r * 2 + 0.002, 300, id);
    arm.hold(v.g); held = v;
    await arm.moveLine(c.clone().add(V(0, 0.1, 0)), 450, id, 'flat');
  };
  CL.place = async (v, id, at) => {
    const p = at || v.home;
    const c = V(p.x, p.y + v.h / 2, p.z);
    await arm.moveTo(c.clone().add(V(0, 0.1, 0)), 1000, id, 'flat', 0);
    await arm.moveLine(c, 450, id, 'flat');
    arm.release(v.g, scene); held = null;
    v.g.rotation.set(0, 0, 0); v.g.position.copy(p);
    await CL.setJaw(0.095, 250, id);
    const d = dirFromBase(c);
    await arm.moveLine(c.clone().addScaledVector(d, -0.13), 450, id, 'flat');
  };
  // position the held vessel beside the dish so that rolling (+) tips the lip over the dish
  CL.pourPose = (dst, v) => {
    dst.g.updateWorldMatrix(true, false);
    const top = dst.g.localToWorld(V(0, dst.h, 0));
    let tcp = top.clone();
    for (let k = 0; k < 3; k++) {
      const b = arm.root.position;
      const yaw = Math.atan2(tcp.x - b.x, tcp.z - b.z);
      const xAxis = V(Math.cos(yaw), 0, -Math.sin(yaw));
      tcp = top.clone().addScaledVector(xAxis, v.h * 0.5 + 0.004).add(V(0, 0.075, 0));
    }
    return tcp;
  };
  // simple pour: tilt, transfer `grams`, tilt back
  CL.pour = async (v, dst, grams, id, o = {}) => {
    const tcp = CL.pourPose(dst, v);
    await arm.moveTo(tcp, 1100, id, 'flat', 0);
    const ang = rad(o.angle || 100);
    await arm.rollTo(ang * 0.6, 500, id);
    await arm.rollTo(ang, 500, id);
    const m0 = v.mass, d0 = dst.mass, p0 = v.powder, dp0 = dst.powder;
    const isPowder = !!o.powder;
    const surf = () => dst.g.localToWorld(V(0, 0.006 + SDL.clamp((dst.mass + dst.powder * 0.4) / dst.cap, 0, 1) * dst.h * 0.92, 0));
    await tween(o.ms || 1500, id, (e) => {
      const lip = v.g.localToWorld(V(-v.r, v.h, 0));
      CL.streamBetween(lip, surf(), isPowder ? '#f6f6f2' : v.color);
      if (isPowder) { v.setFill({ powder: Math.max(0, p0 - grams * e) }); dst.setFill({ powder: dp0 + grams * e }); }
      else { v.setFill({ mass: Math.max(0, m0 - grams * e) }); dst.setFill({ mass: d0 + grams * e }); }
      CL.ikaShow({ g: dst.mass + dst.powder });
      if (o.onT) o.onT(e);
    }, 'lin');
    CL.streamBetween(null);
    await arm.rollTo(0, 700, id);
  };
  // stir with the IKA magnetic stirrer
  CL.stirFor = async (sec, id, rpm = 600) => {
    CL.stir(rpm);
    SDL.say(`磁石攪拌 ${sec} 秒（動畫已加速）`, 'Stir');
    await sleep(Math.min(2600, 600 + sec * 25), id);
    CL.stir(0);
  };
  // move the in-hand camera above the dish to "measure turbidity"
  CL.lookDish = async (id) => {
    const top = dish.g.localToWorld(V(0, 0.3, -0.03));
    await arm.moveTo(top, 1400, id, 'down', 0);
    CL.showFrustum(true);
  };
  CL.colorTo = (v, hex, ms, id) => {
    const c0 = v.liqMat.color.clone(), c1 = new THREE.Color(hex);
    return tween(ms, id, (e) => { v.liqMat.color.copy(c0).lerp(c1, e); }).then(() => { v.color = hex; });
  };
  CL.cloud = (v, k) => { v.liqMat.color.set(v.color).lerp(new THREE.Color('#ffffff'), k * 0.8); v.liqMat.opacity = 0.55 + k * 0.4; };

  /* ---------- presets / reset ---------- */
  const PRESET = {
    none: {},
    ph: { A: ['紅甘藍汁', { color: '#5b2a6e', mass: 60, opacity: 0.85 }], B: ['醋酸（食用醋）', { color: '#f1e7c8', mass: 40, opacity: 0.55 }], C: ['小蘇打溶液', { color: '#eef3f6', mass: 40, opacity: 0.6 }] },
    lemon: { A: ['檸檬汁＋糖', { color: '#f2df6b', mass: 40, opacity: 0.8 }], D: ['杯子（氣泡水）', { color: '#d8f0ff', mass: 30, opacity: 0.45 }] },
    sol: { A: ['水', { color: '#bfe3ff', mass: 90, opacity: 0.5 }], B: ['溶質（食鹽）', { powder: 30, powderColor: '#f7f7f2' }] },
    recryst: { A: ['水', { color: '#bfe3ff', mass: 70, opacity: 0.5 }], B: ['明礬', { powder: 30, powderColor: '#eef4f8' }] },
    pour: { A: ['水', { color: '#bfe3ff', mass: 100, opacity: 0.5 }], B: ['食鹽（顆粒）', { powder: 60, powderColor: '#f7f7f2' }] },
  };
  CL.reset = (preset = 'none') => {
    CL.clearSpill(); CL.clearGhosts(); CL.clearTags(); CL.showFrustum(false); CL.streamBetween(null);
    if (held) { arm.release(held.g, scene); held = null; }
    Object.values(V_).forEach((v) => {
      v.g.rotation.set(0, 0, 0); v.g.position.copy(v.home);
      v.setFill({ mass: 0, powder: 0, color: '#bfe3ff', opacity: 0.55 });
      v.g.visible = false; v.label = v.name;
    });
    dish.g.rotation.set(0, 0, 0); dish.g.position.copy(dish.home);
    dish.setFill({ mass: 0, powder: 0, color: '#bfe3ff', opacity: 0.55 });
    CL.crystals(0); CL.stir(0); CL.plateGlow(0);
    CL.ikaShow({ g: 0, T: 25, rpm: 0, heat: false });
    arm.q.roll = 0; arm.pose(HOME, 'flat');
    fingers.forEach((f) => { f.position.x = f.userData.s * (0.09 / 2 + 0.006); }); jaw = 0.09;
    const P = PRESET[preset] || {};
    for (const k in P) { const v = V_[k]; v.g.visible = true; v.label = P[k][0]; v.setFill(P[k][1]); }
    if (preset === 'none') ['A', 'B', 'C'].forEach((k) => { V_[k].g.visible = true; V_[k].setFill({ mass: 50, color: '#bfe3ff', opacity: 0.5 }); });
    labelRefresh();
  };

  /* ---------- labels & info ---------- */
  const vLabels = {};
  SDL.label('robot', 'Franka Panda（7 軸）', arm.shG, [0, 0.12, 0]);
  SDL.label('servo', '第 8 軸 Dynamixel', servo, [0, 0.06, 0.12]);
  SDL.label('realsense', 'RealSense D435i', cam, [0, 0.08, 0.19]);
  SDL.label('ika', 'IKA RET（秤＋加熱＋攪拌）', ika, [0, 0.22, 0]);
  SDL.label('sartorius', 'Sartorius 天平', sart, [0, 0.13, 0]);
  SDL.label('dish', '目標容器', dish.g, [0, 0.09, 0]);
  SDL.label('screen', 'CLAIRify 畫面（示意）', screen, [0, 0.3, 0]);
  Object.values(V_).forEach((v) => { vLabels[v.id] = SDL.label(v.id, v.name, v.g, [0, v.h + 0.04, 0]); });
  function labelRefresh() { Object.values(V_).forEach((v) => { vLabels[v.id].el.textContent = v.label || v.name; }); }
  CL.labelRefresh = labelRefresh;

  Object.assign(SDL.INFO, {
    robot: { n: 'Franka Emika Panda（7 自由度）', k: '一般用途協作手臂 · §4.2.1', specs: [['控制', 'FrankaPy'], ['規劃', 'MoveIt + PDDLStream'], ['夾爪', 'Robotiq 2F-85'], ['相機', 'RealSense D435i（手上）']], d: '<p>論文刻意用「一般用途手臂」而不是專用化學設備：可以直接操作給人用的儀器，降低引進新硬體的成本。</p><p class="legend-mini">3D 模型的連桿長度近似 Panda 規格；姿勢由簡化的反向運動學算出，不是論文的實際軌跡。</p>', ref: 'Fig. 2b、§4.2.1' },
    servo: { n: '第 8 軸：Dynamixel XM540-W150', k: '加在夾爪前的旋轉關節 · §3.2.2', specs: [['用途', '倒液（只轉這一軸）'], ['安裝', '夾爪與地板平行'], ['控制', '自寫 ROS wrapper']], d: '<p>原本 7 軸手臂用「平行夾取」（夾爪水平）時常碰到關節極限，倒液動作做不出來。加一個伺服馬達後：</p><ul><li>倒液只靠最後一軸旋轉，動作快但範圍小，對旁邊的人比較安全</li><li>約束運動規劃成功率：84% → 97%（表 5，情境 1）</li></ul>', ref: 'Fig. 2b 右下、§3.2.2、Table 5' },
    gripper: { n: 'Robotiq 2F-85 夾爪', k: '平行夾取 parallel grasping', d: '<p>夾爪水平夾住燒杯側面：手不會碰到杯口，也不會擋住倒出的液體（比從上方夾更適合倒液）。</p>', ref: '§3.2.2' },
    realsense: { n: 'Intel RealSense D435i', k: '手上相機 · active vision', d: '<p>用途：偵測 AprilTag 估計容器位置；抓取前「再看一次」修正位置（離得近、手眼校正誤差較小）；量濁度（Hough 圓偵測 + HSV 的 V 平均）。</p>', ref: '§3.2.1、§3.2.3、Fig. 7' },
    ika: { n: 'IKA RET control-visc', k: '秤 + 加熱板 + 磁石攪拌 · §4.2.1', specs: [['秤延遲', '約 3 秒'], ['用途', '倒液重量回饋、加熱、攪拌']], d: '<p>一台兼具秤、加熱、攪拌。它的重量讀數<b>延遲約 3 秒</b>，這是 PD 倒液會大幅超量的主因，也是作者設計「間歇式倒液」的原因。</p>', ref: '§4.2.1、§4.4.1、§5' },
    sartorius: { n: 'Sartorius BCA2202-1S Entris', k: '高精度天平 · §4.2.1', d: '<p>論文列為實驗台上的高精度秤，透過 ROS 跟 TAMP 溝通。</p>', ref: '§4.2.1' },
    dish: { n: '目標容器', k: '培養皿／燒杯（放在 IKA 上）', d: '<p>溶解度實驗在這裡加水、攪拌、量濁度；再結晶實驗在這裡倒入熱水與明礬後冷卻。裡面有磁石攪拌子。</p>', ref: 'Fig. 7、Fig. 12、Fig. 14' },
    screen: { n: 'CLAIRify 畫面（示意）', k: '不是論文的介面截圖', d: '<p>把「自然語言 → XDL → TAMP 計畫」畫在場景上方，方便對照手臂動作。論文自己的網頁介面見 §3.1.4（左欄輸入、右欄輸出 XDL）。</p>' },
    table: { n: '實驗桌', k: '示意', d: '<p>桌面與器材位置是示意，不是論文的實際配置。</p>' },
  });
  Object.values(V_).forEach((v) => { SDL.INFO[v.id] = { n: '燒杯（貼 AprilTag）', k: '容器內容依情境改變', d: '<p>每個容器貼一個 AprilTag，ID 對應到容器；論文假設事先知道容器內容與大小。</p>', ref: '§3.2' }; });

  SDL.onPick(SDL.pick);
  CL.reset('none');
})();
