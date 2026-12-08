/* washing-scene.js — 3D platform for Lee et al., Chem. Eng. J. 543 (2026) 178469.
   Layout follows the Supporting Information photos (Fig. S1–S8) and Video S1–S3: Doosan M0609 on a pedestal,
   WINGMAN tool changer with OnRobot RG6 / VGC10 and two docking slots, Logitech BRIO webcam on the wrist,
   Hanil Combi R515 centrifuge with a wall-mounted door actuator (short when the lid is open, extended when closed),
   6-hole rotor with red/blue/yellow stickers, lateral linear actuator ("DeskLA") to the multi-dispenser, syringe
   pumps, ultrasonic bath, 3D-printed holders, capping machine and cap plate, XYZ gantry of the synthesis side.
   Dimensions and exact positions are estimated (illustrative). Geometry is laid out so that tools, tips and tubes
   do not pass through other parts during the scripted motions (checked with a point-in-box audit). */
(function () {
  'use strict';
  const { V, box, cyl, sphere, group, mat, glass, tween, sleep, rad } = SDL;
  const TY = 0.75;
  const WS = (window.WS = { TY });
  // world position of a local point, with the object's matrices refreshed first (positions may have just been set)
  const W2 = (o, v) => { o.updateWorldMatrix(true, false); return o.localToWorld(v); };
  WS.W2 = W2;
  SDL.initStage({ cam: [1.55, 1.7, 1.7], target: [0, 0.95, 0] });
  const scene = SDL.scene;
  WS.OBST = []; // static obstacles for the clipping audit: {name, obj}
  const obst = (name, obj) => { WS.OBST.push({ name, obj }); return obj; };

  /* ---------- room & optical breadboard ---------- */
  box(2.6, 1.6, 0.02, '#dfe5dc', 0, 1.6, -0.56, null, { rough: 0.95 });
  const table = group('table', 0, 0, 0);
  box(2.0, 0.04, 1.06, '#b9c0c6', 0, TY - 0.02, -0.02, table, { metal: 0.35, rough: 0.55 });
  [[-0.95, -0.5], [0.95, -0.5], [-0.95, 0.46], [0.95, 0.46]].forEach(([x, z]) => box(0.05, TY - 0.04, 0.05, '#5b636b', x, (TY - 0.04) / 2, z, table));
  const holeMat = mat('#7d868e', { rough: 0.6 });
  for (let i = -18; i <= 18; i++) for (let j = -9; j <= 9; j++) {
    if ((i + j) % 2) continue;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.0035, 8), holeMat);
    m.rotation.x = -Math.PI / 2; m.position.set(i * 0.05, TY + 0.0006, j * 0.05); table.add(m);
  }
  SDL.tag(table, 'table');

  /* ---------- Doosan M0609 on pedestal ---------- */
  const PED_H = 0.34;
  const ped = group('pedestal', 0.02, TY, -0.06);
  obst('pedestal', box(0.2, PED_H, 0.2, '#1e2833', 0, PED_H / 2, 0, ped, { rough: 0.5 }));
  const arm = new SDL.Arm({ id: 'robot', x: 0.02, y: TY + PED_H, z: -0.06, h0: 0.155, L1: 0.411, L2: 0.368, tool: 0.245, style: 'doosan', yaw0: 0 });
  WS.arm = arm;
  SDL.tag(ped, 'robot');
  const rollG = arm.rollG;
  const changer = new THREE.Group(); rollG.add(changer); changer.name = 'changer'; SDL.OBJ.changer = changer;
  cyl(0.042, 0.042, 0.018, '#2f6fd6', 0, 0, 0.094, changer, { rx: Math.PI / 2, rough: 0.4 });
  cyl(0.04, 0.04, 0.02, '#1c2026', 0, 0, 0.113, changer, { rx: Math.PI / 2 });
  const webcam = new THREE.Group(); rollG.add(webcam); webcam.name = 'webcam'; SDL.OBJ.webcam = webcam;
  box(0.026, 0.09, 0.03, '#15181c', 0.062, 0, 0.07, webcam, { rough: 0.4 });
  cyl(0.008, 0.008, 0.004, '#3d6fb8', 0.062, 0, 0.087, webcam, { rx: Math.PI / 2, emissive: '#1d3d6b', ei: 0.4 });
  SDL.tag(webcam, 'webcam'); SDL.tag(changer, 'changer');
  // RG6 (tool frame: +z along the tool axis; TCP at z = 0.245)
  const rg6 = new THREE.Group(); rg6.name = 'rg6'; rollG.add(rg6); SDL.OBJ.rg6 = rg6;
  box(0.07, 0.055, 0.075, '#c7cbcf', 0, 0, 0.16, rg6, { metal: 0.4, rough: 0.35 });
  cyl(0.03, 0.03, 0.01, '#2f6fd6', 0, 0, 0.123, rg6, { rx: Math.PI / 2 });
  const rgF = [-1, 1].map((s) => {
    const f = new THREE.Group(); rg6.add(f);
    box(0.012, 0.022, 0.07, '#2a2e33', 0, 0, 0.225, f);
    f.position.x = s * 0.036; f.userData.s = s; return f;
  });
  // VGC10 (single suction cup on a rod, Fig. S2a)
  const vgc = new THREE.Group(); vgc.name = 'vgc10'; rollG.add(vgc); SDL.OBJ.vgc10 = vgc;
  box(0.085, 0.085, 0.07, '#d7dadd', 0, 0, 0.16, vgc, { metal: 0.3, rough: 0.35 });
  cyl(0.03, 0.03, 0.01, '#2f6fd6', 0, 0, 0.123, vgc, { rx: Math.PI / 2 });
  cyl(0.006, 0.006, 0.04, '#9aa1a8', 0, 0, 0.215, vgc, { rx: Math.PI / 2, metal: 0.5 });
  cyl(0.013, 0.008, 0.012, '#e7d9b3', 0, 0, 0.239, vgc, { rx: Math.PI / 2, rough: 0.8 });
  SDL.tag(rg6, 'rg6'); SDL.tag(vgc, 'vgc10');
  let jaw = 0.06;
  WS.setJaw = (w, ms, id) => { const w0 = jaw; return tween(ms || 250, id, (e) => { jaw = SDL.lerp(w0, w, e); rgF.forEach((f) => { f.position.x = f.userData.s * (jaw / 2 + 0.006); }); }); };
  const setJawNow = (w) => { jaw = w; rgF.forEach((f) => { f.position.x = f.userData.s * (jaw / 2 + 0.006); }); };
  WS.tool = 'rg6';
  const HOME = V(0.0, 1.32, 0.3);
  WS.HOME = HOME;

  /* ---------- tool docking slots (two cradles; tools really move between arm and dock) ---------- */
  const SLOT = { rg6: V(-0.21, TY + 0.14, -0.4), vgc10: V(-0.07, TY + 0.14, -0.42) };
  const DOCK = {};
  const rack = group('rack', 0, 0, 0);
  for (const k of ['rg6', 'vgc10']) {
    arm.pose(SLOT[k], 'down'); arm.root.updateMatrixWorld(true);
    const d = new THREE.Group();
    arm.rollG.matrixWorld.decompose(d.position, d.quaternion, d.scale);
    rack.add(d); DOCK[k] = d;
    const zTop = 0.2025, zTable = SLOT[k].y + 0.245 - TY;
    [-1, 1].forEach((s) => box(0.13, 0.008, 0.008, '#9aa3ab', 0, s * 0.022, zTop, d, { metal: 0.6 }));
    [-1, 1].forEach((s) => { box(0.012, 0.052, 0.008, '#9aa3ab', s * 0.065, 0, zTop, d, { metal: 0.6 }); obst('dock post', box(0.012, 0.012, zTable - zTop, '#7f8992', s * 0.065, 0, (zTop + zTable) / 2, d, { metal: 0.5 })); });
  }
  box(0.28, 0.006, 0.12, '#2a3038', -0.14, TY + 0.003, -0.41, rack);
  SDL.tag(rack, 'rack');
  WS.SLOT = SLOT;

  /* ---------- Falcon tube (50 mL conical) ---------- */
  const TUBE = { r: 0.0145, h: 0.115, cone: 0.02, cap: 0.0167 };
  WS.TUBE = TUBE;
  const MATERIALS = {
    irru: { n: 'IrRu', part: '#2a2a2a', sup: '#eee6c9', pel: '#161616' },
    qd: { n: 'CdSe/CdS QD', part: '#e8762b', sup: '#f8dcc0', pel: '#a8300a' },
    nife: { n: 'NiFe-LDH', part: '#7f914f', sup: '#edf2dc', pel: '#4c5c22' },
  };
  WS.MAT = MATERIALS;
  function pelletShape() { // annular sector hugging the wall
    const s = new THREE.Shape(), a0 = -1.05, a1 = 1.05, ro = TUBE.r * 0.92, ri = TUBE.r * 0.32;
    s.absarc(0, 0, ro, a0, a1, false); s.absarc(0, 0, ri, a1, a0, true); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 12 });
    g.rotateX(-Math.PI / 2); g.rotateY(-Math.PI / 2); // extrude upward; sector centred on +z
    return g;
  }
  const PEL_GEO = pelletShape();
  function falcon(id) {
    const g = new THREE.Group(); g.name = id; scene.add(g);
    const inner = new THREE.Group(); g.add(inner);
    const gm = glass('#eef4f6', 0.16);
    cyl(TUBE.r, TUBE.r, TUBE.h - TUBE.cone, '', 0, TUBE.cone + (TUBE.h - TUBE.cone) / 2, 0, inner, { open: true, material: gm, noShadow: true });
    const coneM = new THREE.Mesh(new THREE.ConeGeometry(TUBE.r, TUBE.cone, 24, 1, true), gm);
    coneM.rotation.x = Math.PI; coneM.position.y = TUBE.cone / 2; inner.add(coneM);
    SDL.torus(TUBE.r, 0.0012, '#f4f8fa', 0, TUBE.h, 0, inner, { rx: Math.PI / 2, opacity: 0.8 });
    // graduation marks help reading the level
    for (let k = 1; k <= 4; k++) { const m = box(0.006, 0.0008, 0.0008, '#ffffff', 0, TUBE.cone + k * 0.02, TUBE.r + 0.0004, inner, { noShadow: true, opacity: 0.85 }); m.userData.noHL = true; }
    const capG = new THREE.Group(); capG.position.y = TUBE.h + 0.007; inner.add(capG);
    const capM = mat('#d8342c', { rough: 0.5, unique: true });
    cyl(TUBE.cap, TUBE.cap, 0.014, '', 0, 0, 0, capG, { material: capM });
    // contents: supernatant / dispersion (transparent) + pellet (opaque)
    const liqMat = mat('#2a2a2a', { opacity: 0.9, rough: 0.35, unique: true, depthWrite: false });
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(TUBE.r * 0.93, TUBE.r * 0.93, 1, 20), liqMat);
    const liqCone = new THREE.Mesh(new THREE.ConeGeometry(TUBE.r * 0.93, TUBE.cone * 0.95, 20), liqMat);
    liqCone.rotation.x = Math.PI; liqCone.position.y = TUBE.cone * 0.5;
    inner.add(liq); inner.add(liqCone);
    liq.renderOrder = liqCone.renderOrder = 1;
    const surf = new THREE.Mesh(new THREE.CircleGeometry(TUBE.r * 0.93, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    surf.rotation.x = -Math.PI / 2; inner.add(surf);
    const pelMat = mat('#161616', { rough: 0.95, unique: true });
    const pel = new THREE.Mesh(PEL_GEO, pelMat); pel.position.y = TUBE.cone * 0.55; inner.add(pel); pel.castShadow = false;
    const pelTip = new THREE.Mesh(new THREE.ConeGeometry(TUBE.r * 0.88, TUBE.cone * 0.88, 20), pelMat);
    pelTip.rotation.x = Math.PI; pelTip.position.y = TUBE.cone * 0.46; inner.add(pelTip);
    const t = { id, g, inner, capG, capM, liq, liqCone, liqMat, surf, pel, pelTip, pelMat, vol: 0, pellet: 0, disp: 1, capOn: true, mat: MATERIALS.irru };
    const LCONE = 3, LBODY = TUBE.h - TUBE.cone - 0.008;
    t.levelOf = (vol) => (vol <= LCONE ? TUBE.cone * (vol / LCONE) : TUBE.cone + ((vol - LCONE) / 47) * LBODY);
    t.volAt = (y) => (y <= TUBE.cone ? LCONE * (y / TUBE.cone) : LCONE + ((y - TUBE.cone) / LBODY) * 47);
    t.set = function (o) {
      if (o.mat) t.mat = MATERIALS[o.mat] || o.mat;
      if (o.vol != null) t.vol = o.vol;
      if (o.pellet != null) t.pellet = o.pellet;
      if (o.disp != null) t.disp = o.disp;
      const M = t.mat;
      // dispersed = particles everywhere (opaque, particle colour); separated = clear supernatant + pellet
      liqMat.color.set(M.sup).lerp(new THREE.Color(M.part), t.disp);
      liqMat.opacity = SDL.lerp(0.3, 0.96, t.disp);
      pelMat.color.set(M.pel);
      const y = t.levelOf(t.vol);
      liqCone.visible = t.vol > 0.05;
      const hb = Math.max(0, y - TUBE.cone);
      liq.visible = hb > 0.0005; liq.scale.y = Math.max(0.0001, hb); liq.position.y = TUBE.cone + hb / 2;
      surf.visible = t.vol > 0.05; surf.position.y = Math.max(0.002, y);
      const p = t.pellet * (1 - t.disp * 0.95);
      pel.visible = pelTip.visible = p > 0.03;
      pel.scale.set(1, Math.max(0.05, p), 1); pelTip.scale.set(Math.max(0.4, p), Math.max(0.2, p), Math.max(0.4, p));
    };
    t.set({ vol: 0 });
    SDL.OBJ[id] = g; SDL.tag(g, id);
    return t;
  }

  /* ---------- holders ---------- */
  const blackH = group('holderBlack', 0.0, TY, 0.36);
  obst('black holder', box(0.26, 0.045, 0.16, '#1b1e22', 0, 0.0225, 0, blackH, { rough: 0.7 }));
  const BLK = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
    const x = -0.1 + c * 0.05, z = -0.05 + r * 0.05;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.016, 20), mat('#050607'));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.0455, z); blackH.add(m);
    BLK.push(V(x, TY + 0.03, 0.36 + z));
  }
  SDL.tag(blackH, 'holderBlack');
  const orangeH = group('holderOrange', 0.27, TY, 0.4);
  obst('orange holder', box(0.2, 0.06, 0.12, '#ff7a1a', 0, 0.03, 0, orangeH, { rough: 0.6 }));
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.011, 16), mat('#b44c0a')); m.rotation.x = -Math.PI / 2; m.position.set(-0.08 + c * 0.04, 0.0605, -0.04 + r * 0.04); orangeH.add(m); }
  SDL.tag(orangeH, 'holderOrange');
  const funnel = group('funnel', -0.22, TY, 0.42);
  box(0.08, 0.01, 0.08, '#1f7a46', 0, 0.005, 0, funnel);
  cyl(0.022, 0.022, 0.05, '#239b57', 0, 0.035, 0, funnel);
  const fc = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.02, 0.05, 28, 1, true), mat('#2bb067', { side: THREE.DoubleSide }));
  fc.position.y = 0.085; funnel.add(fc); fc.castShadow = true;
  SDL.tag(funnel, 'funnel');
  const FUNNEL_POS = V(-0.22, TY + 0.07, 0.42);

  /* ---------- capping machine + cap plate ---------- */
  const capper = group('capper', 0.3, TY, 0.17);
  obst('capper base', box(0.12, 0.11, 0.12, '#c6cbd0', 0, 0.055, 0, capper, { metal: 0.6, rough: 0.3 }));
  const capBody = new THREE.Group(); capBody.position.y = 0.145; capper.add(capBody);
  obst('capper chuck', cyl(0.05, 0.05, 0.07, '#1a1d21', 0, 0, 0, capBody));
  [0, 2.1, 4.2].forEach((a) => box(0.012, 0.04, 0.016, '#2f6fd6', Math.cos(a) * 0.022, 0.055, Math.sin(a) * 0.022, capBody, { ry: -a }));
  SDL.tag(capper, 'capper');
  const CAPPER_POS = V(0.3, TY + 0.15, 0.17);
  WS.capperSpin = (turns, ms, id) => { const r0 = capBody.rotation.y; return tween(ms, id, (e) => { capBody.rotation.y = r0 + turns * Math.PI * 2 * e; }, 'lin'); };
  const capPlate = group('capPlate', 0.1, TY, 0.24);
  box(0.19, 0.012, 0.13, '#4cbc5c', 0, 0.006, 0, capPlate);
  const CAP_SLOTS = [];
  for (let i = 0; i < 6; i++) {
    const x = -0.06 + (i % 3) * 0.06, z = -0.032 + Math.floor(i / 3) * 0.064;
    cyl(0.014, 0.014, 0.01, '#3fae50', x, 0.017, z, capPlate);
    CAP_SLOTS.push(V(0.1 + x, TY + 0.029, 0.24 + z));
  }
  SDL.tag(capPlate, 'capper');

  /* ---------- centrifuge (Hanil Combi R515) ---------- */
  const CEN = V(0.64, TY, 0.0);
  const cen = group('centrifuge', CEN.x, TY, CEN.z);
  const bodyC = '#c3c8cc', bodyO = { metal: 0.25, rough: 0.45 };
  obst('centrifuge base', box(0.5, 0.19, 0.6, bodyC, 0, 0.095, 0, cen, bodyO));
  obst('centrifuge frame L', box(0.05, 0.14, 0.6, bodyC, -0.225, 0.26, 0, cen, bodyO));
  obst('centrifuge frame R', box(0.05, 0.14, 0.6, bodyC, 0.225, 0.26, 0, cen, bodyO));
  obst('centrifuge frame F', box(0.4, 0.14, 0.1, bodyC, 0, 0.26, 0.25, cen, bodyO));
  obst('centrifuge frame B', box(0.4, 0.14, 0.1, bodyC, 0, 0.26, -0.25, cen, bodyO));
  const sq = new THREE.Shape(); sq.moveTo(-0.2, -0.2); sq.lineTo(0.2, -0.2); sq.lineTo(0.2, 0.2); sq.lineTo(-0.2, 0.2); sq.lineTo(-0.2, -0.2);
  const hp = new THREE.Path(); hp.absarc(0, 0, 0.19, 0, Math.PI * 2, true); sq.holes.push(hp);
  const topPlate = new THREE.Mesh(new THREE.ShapeGeometry(sq, 40), mat(bodyC, bodyO));
  topPlate.rotation.x = -Math.PI / 2; topPlate.position.y = 0.33; cen.add(topPlate);
  const bowlWall = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.14, 48, 1, true), mat('#9da5ab', { metal: 0.85, rough: 0.22, side: THREE.DoubleSide }));
  bowlWall.position.y = 0.26; cen.add(bowlWall);
  cyl(0.19, 0.19, 0.004, '#7f878d', 0, 0.192, 0, cen, { metal: 0.85, rough: 0.25 });
  box(0.5, 0.07, 0.12, '#2a3036', 0, 0.2, 0.26, cen, { rx: -0.5 });
  const cDisp = SDL.screen(0.12, 0.045, 240, 90, (ctx, w, h, s = {}) => {
    ctx.fillStyle = '#c5d7a8'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#1d2a12'; ctx.font = SDL.font(26, 600, 'mono');
    ctx.fillText(`${s.rpm || 0} rpm`, 10, 34); ctx.font = SDL.font(22, 500, 'mono'); ctx.fillText(s.msg || 'Ready', 10, 72);
  }, -0.08, 0.215, 0.322, cen, { rx: -0.5 });
  SDL.tag(cen, 'centrifuge');
  const ROTOR_Y = TY + 0.29;
  const rotor = group('rotor', CEN.x, ROTOR_Y, CEN.z);
  const rotorBody = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.13, 0.08, 40), mat('#16181b', { rough: 0.45 }));
  rotorBody.position.y = -0.04; rotor.add(rotorBody); rotorBody.castShadow = true;
  cyl(0.025, 0.025, 0.012, '#c9cdd1', 0, 0.004, 0, rotor, { metal: 0.8, rough: 0.2 });
  const ROTOR_R = 0.085;
  WS.HOLES = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.0175, 20), mat('#050607'));
    m.rotation.x = -Math.PI / 2; m.position.set(Math.cos(a) * ROTOR_R, 0.0015, -Math.sin(a) * ROTOR_R); rotor.add(m);
    WS.HOLES.push(a);
  }
  WS.STICK = { red: rad(270), blue: rad(30), yellow: rad(150) };
  const stickerCol = { red: '#e5484d', blue: '#2f6fd6', yellow: '#f2c200' };
  Object.entries(WS.STICK).forEach(([k, a]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.008, 16), new THREE.MeshBasicMaterial({ color: stickerCol[k] }));
    m.rotation.x = -Math.PI / 2; m.position.set(Math.cos(a) * 0.105, 0.0025, -Math.sin(a) * 0.105); rotor.add(m);
  });
  SDL.tag(rotor, 'rotor');
  // lid hinged at the back edge
  const lidPivot = group('lid', CEN.x, TY + 0.33, CEN.z - 0.3);
  const lidPanel = box(0.5, 0.018, 0.6, '#cfd4d8', 0, 0.009, 0.3, lidPivot, { metal: 0.3, rough: 0.35 });
  SDL.torus(0.16, 0.006, '#b8bec3', 0, 0.019, 0.3, lidPivot, { rx: Math.PI / 2 });
  box(0.06, 0.03, 0.05, '#b9bfc4', 0, 0.033, 0.5, lidPivot, { metal: 0.5 }); // actuator bracket on the lid
  WS.lidPanel = lidPanel;
  SDL.tag(lidPivot, 'centrifuge');
  let lidOpen = 1;
  const setLid = (k) => { lidOpen = k; lidPivot.rotation.x = -rad(78) * k; };
  WS.lid = (open, ms, id) => { const k0 = lidOpen, k1 = open ? 1 : 0; return tween(ms || 1600, id, (e) => setLid(SDL.lerp(k0, k1, e))); };
  // wall-mounted linear actuator: fixed body from the wall bracket, rod extends to the lid bracket (Fig. S5, Video S1)
  const act = group('doorAct', 0, 0, 0);
  const P_TOP = V(CEN.x, 2.22, -0.525);
  box(0.07, 0.07, 0.03, '#b9bfc4', CEN.x, 2.22, -0.54, act, { metal: 0.5 });
  const BODY_L = 0.64;
  const actTube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 1, 16), mat('#eceeef', { metal: 0.35, rough: 0.35 }));
  const actRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 12), mat('#9aa1a8', { metal: 0.75, rough: 0.25 }));
  const actMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.08, 16), mat('#1b1e22'));
  act.add(actTube); act.add(actRod); act.add(actMotor); actTube.castShadow = actRod.castShadow = true;
  SDL.tag(act, 'doorAct');
  function updateActuator() {
    lidPivot.updateMatrixWorld(true);
    const attach = lidPivot.localToWorld(V(0, 0.04, 0.5));
    const v = attach.clone().sub(P_TOP), L = v.length(), dir = v.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
    const bodyL = Math.min(BODY_L, L - 0.05);
    actTube.position.copy(P_TOP).addScaledVector(dir, bodyL / 2); actTube.scale.set(1, bodyL, 1); actTube.quaternion.copy(q);
    actMotor.position.copy(P_TOP).addScaledVector(dir, 0.06); actMotor.quaternion.copy(q);
    const rodL = L - bodyL + 0.02;
    actRod.position.copy(attach).addScaledVector(dir, -rodL / 2); actRod.scale.set(1, rodL, 1); actRod.quaternion.copy(q);
  }
  SDL.onTick(updateActuator);
  WS.cenShow = (s) => cDisp.tex.redraw(s);

  /* ---------- XYZ gantry of the synthesis side (seen behind the arm in Video S1) ---------- */
  const gantry = group('gantry', 0.3, TY, -0.48);
  [-0.17, 0.17].forEach((x) => obst('gantry post', box(0.04, 0.56, 0.04, '#1c1f24', x, 0.28, 0, gantry)));
  box(0.4, 0.05, 0.05, '#1c1f24', 0, 0.56, 0, gantry);
  box(0.06, 0.08, 0.07, '#2a2f36', 0.05, 0.56, 0.05, gantry);
  box(0.03, 0.22, 0.03, '#2a2f36', 0.05, 0.44, 0.08, gantry);
  SDL.tag(gantry, 'gantry');

  /* ---------- lateral linear actuator (DeskLA) ---------- */
  const RAIL_Z = 0.17, LA_HOME = -0.3, LA_WASH = -0.62, LA_VIEW = -0.42;
  WS.LA = { HOME: LA_HOME, WASH: LA_WASH, VIEW: LA_VIEW };
  const rail = group('deskla', 0, TY, RAIL_Z);
  obst('rail', box(0.62, 0.025, 0.07, '#b3bac0', -0.47, 0.0125, 0, rail, { metal: 0.6, rough: 0.3 }));
  cyl(0.008, 0.008, 0.6, '#d4d8db', -0.47, 0.035, 0, rail, { rz: Math.PI / 2, metal: 0.8, rough: 0.2 });
  box(0.04, 0.05, 0.06, '#202428', -0.79, 0.025, 0, rail);
  box(0.04, 0.05, 0.06, '#202428', -0.15, 0.025, 0, rail);
  const carriage = new THREE.Group(); carriage.position.set(LA_HOME, 0, 0); rail.add(carriage);
  box(0.06, 0.03, 0.07, '#24292e', 0, 0.04, 0, carriage);
  const holderHalf = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 20, 1, true, Math.PI * 0.4, Math.PI * 1.2), mat('#c4ced6', { side: THREE.DoubleSide }));
  holderHalf.position.set(0, 0.085, 0); holderHalf.rotation.y = rad(110); carriage.add(holderHalf);
  SDL.tag(rail, 'deskla');
  WS.carriage = carriage;
  WS.carriageSlot = () => W2(carriage, V(0, 0.058, 0));
  WS.moveLA = (x, ms, id) => { const x0 = carriage.position.x; return tween(ms || 1400, id, (e) => { carriage.position.x = SDL.lerp(x0, x, e); }); };

  /* ---------- multi-dispenser: vertical actuator + servo-rotated tip holder ----------
     Tips sit inside the 29 mm tube mouth (r = 9 mm). Centre tip (supernatant removal) is longer. */
  const disp = group('dispenser', LA_WASH, TY, -0.07);
  obst('dispenser column', box(0.06, 0.52, 0.06, '#aab2b9', 0, 0.26, 0, disp, { metal: 0.6, rough: 0.3 }));
  box(0.07, 0.06, 0.07, '#1b1e22', 0, 0.55, 0, disp);
  const dHead = new THREE.Group(); disp.add(dHead);
  box(0.05, 0.05, 0.27, '#d9dde0', 0, 0, 0.12, dHead, { metal: 0.2 });
  box(0.045, 0.04, 0.05, '#1c1f23', 0.04, 0, 0.21, dHead);
  const tipHead = new THREE.Group(); tipHead.position.set(0, -0.03, RAIL_Z + 0.07); dHead.add(tipHead);
  cyl(0.026, 0.026, 0.012, '#e9ecee', 0, 0, 0, tipHead);
  const LC = 0.13, LO = 0.085, RT = 0.009;
  const centerTip = cyl(0.0022, 0.0015, LC, '#2a2e33', 0, -LC / 2, 0, tipHead);
  const tips = [];
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; tips.push(cyl(0.0018, 0.0013, LO, '#4a4f55', Math.cos(a) * RT, -LO / 2, Math.sin(a) * RT, tipHead)); }
  SDL.tag(disp, 'dispenser');
  let headY = 0.42;
  const setHead = (y) => { headY = y; dHead.position.y = y; };
  WS.head = (y, ms, id) => { const y0 = headY; return tween(ms || 900, id, (e) => setHead(SDL.lerp(y0, y, e))); };
  // tube in carriage: bottom TY+0.058, mouth TY+0.173. ADD: outer tips just above the mouth; REMOVE: centre tip 28 mm above the bottom
  WS.HEAD = { UP: 0.42, ADD: 0.3, REMOVE: 0.246 };
  WS.REMOVE_LEVEL = 0.028; // liquid left above the tube bottom after removal (m)
  WS.tipRotate = (k, ms, id) => { const r0 = tipHead.rotation.y, r1 = k * Math.PI / 2; return tween(ms || 500, id, (e) => { tipHead.rotation.y = SDL.lerp(r0, r1, e); }); };
  WS.tipWorld = (center) => (center ? W2(centerTip, V(0, -LC / 2, 0)) : W2(tips[0], V(0, -LO / 2, 0)));
  WS.tipMeshes = () => [centerTip, ...tips];

  /* ---------- syringe pumps, bottles, NEXT pump ---------- */
  const pumps = group('pumps', -0.95, TY, -0.38);
  ['Ethanol', 'Acetone', 'H₂O'].forEach((n, i) => {
    const x = i * 0.09;
    obst('pump', box(0.075, 0.26, 0.09, '#f2f3f1', x, 0.13, 0, pumps, { rough: 0.5 }));
    cyl(0.011, 0.011, 0.09, '', x, 0.19, 0.05, pumps, { material: glass('#e8f3f8', 0.45) });
    cyl(0.03, 0.03, 0.12, '', x, 0.06, 0.12, pumps, { material: glass('#d9ecf5', 0.35) });
    SDL.label('pump' + i, n, pumps, [x, 0.3, 0], { pick: 'pumps' });
  });
  obst('NEXT pump', box(0.1, 0.12, 0.1, '#2b3137', 0.08, 0.06, 0.25, pumps)); // supernatant pump, left of the dispenser column
  cyl(0.03, 0.03, 0.14, '', -0.02, 0.07, 0.25, pumps, { material: glass('#8e7a5b', 0.4) }); // waste
  SDL.tag(pumps, 'pumps');

  /* ---------- ultrasonic bath (hollow tank + water + yellow lattice holder) ---------- */
  const BATH = V(-0.5, TY, -0.27);
  const bath = group('bath', BATH.x, TY, BATH.z);
  const steel = { metal: 0.75, rough: 0.25 };
  obst('bath floor', box(0.3, 0.02, 0.18, '#c9cfd4', 0, 0.01, 0, bath, steel));
  obst('bath wall', box(0.3, 0.2, 0.008, '#c9cfd4', 0, 0.1, -0.086, bath, steel));
  obst('bath wall', box(0.3, 0.2, 0.008, '#c9cfd4', 0, 0.1, 0.086, bath, steel));
  obst('bath wall', box(0.008, 0.2, 0.18, '#c9cfd4', -0.146, 0.1, 0, bath, steel));
  obst('bath wall', box(0.008, 0.2, 0.18, '#c9cfd4', 0.146, 0.1, 0, bath, steel));
  box(0.32, 0.012, 0.2, '#f2cf1d', 0, 0.195, 0, bath, { opacity: 0.9 }).userData.noHL = true; // yellow tape around the rim
  const water = box(0.284, 0.004, 0.164, '#bfe3ff', 0, 0.16, 0, bath, { opacity: 0.45, unique: true });
  const BATH_SLOTS = [];
  const lat = mat('#f2cf1d', { rough: 0.6 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = -0.08 + i * 0.08, z = -0.04 + j * 0.08;
    BATH_SLOTS.push(V(BATH.x + x, TY + 0.1, BATH.z + z));
  }
  [-0.12, -0.04, 0.04, 0.12].forEach((x) => box(0.004, 0.06, 0.16, '', x, 0.14, 0, bath, { material: lat }));
  [-0.08, 0, 0.08].forEach((z) => box(0.24, 0.06, 0.004, '', 0, 0.14, z, bath, { material: lat }));
  SDL.tag(bath, 'bath');
  let sonic = 0;
  SDL.onTick((dt, t) => { if (sonic) water.position.y = 0.16 + Math.sin(t * 60) * 0.0012; });
  WS.sonic = (on) => { sonic = on ? 1 : 0; water.position.y = 0.16; };

  /* ---------- wall screen (LLM output + embedding map of the vector store) ---------- */
  const SCR = { title: '', lines: [], badge: '', map: null };
  const screen = SDL.screen(1.0, 0.5, 1200, 600, (ctx, w, h) => {
    ctx.fillStyle = '#10161b'; SDL.roundRect(ctx, 0, 0, w, h, 22); ctx.fill();
    ctx.strokeStyle = '#33424e'; ctx.lineWidth = 3; SDL.roundRect(ctx, 2, 2, w - 4, h - 4, 20); ctx.stroke();
    ctx.textBaseline = 'top'; ctx.fillStyle = '#e8eef3'; ctx.font = SDL.font(32, 700); ctx.fillText(SCR.title || '', 28, 22);
    if (SCR.badge) { ctx.font = SDL.font(22, 600); const bw = ctx.measureText(SCR.badge).width + 26; ctx.fillStyle = SCR.badgeColor || '#0d8578'; SDL.roundRect(ctx, w - bw - 24, 22, bw, 38, 19); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(SCR.badge, w - bw - 11, 29); }
    const textW = SCR.map ? 640 : w;
    let y = 82;
    (SCR.lines || []).forEach((L) => {
      ctx.font = L.mono ? SDL.font(21, 400, 'mono') : SDL.font(L.big ? 28 : 23, L.b ? 700 : 400);
      if (L.bg) { ctx.fillStyle = L.bg; ctx.fillRect(20, y - 4, textW - 40, L.mono ? 28 : 32); }
      ctx.fillStyle = L.c || '#d6e0e8';
      let t = L.t; while (ctx.measureText(t).width > textW - 50 - (L.ind || 0) * 26 && t.length > 4) t = t.slice(0, -2);
      if (t !== L.t) t += '…';
      ctx.fillText(t, 30 + (L.ind || 0) * 26, y); y += L.mono ? 28 : L.big ? 40 : 33;
    });
    if (SCR.map) drawMap(ctx, 660, 80, 512, 490, SCR.map);
  }, -0.3, 1.72, -0.54);
  // 2D projection of chunk embeddings: clusters = papers; query point; top-k by cosine similarity
  const MR = SDL.rng(21);
  const CL = [[0.25, 0.3, '#5b8def'], [0.72, 0.28, '#e0a040'], [0.3, 0.75, '#a578e0'], [0.75, 0.72, '#4fb58a'], [0.52, 0.52, '#d0647a']];
  const MAP_PTS = [];
  CL.forEach(([cx, cy], k) => { for (let i = 0; i < 26; i++) MAP_PTS.push([cx + SDL.gauss(MR) * 0.07, cy + SDL.gauss(MR) * 0.065, k]); });
  WS.MAP_PTS = MAP_PTS; WS.MAP_CL = CL;
  function drawMap(ctx, x0, y0, w, h, m) {
    ctx.fillStyle = '#161e25'; SDL.roundRect(ctx, x0, y0, w, h, 14); ctx.fill();
    ctx.fillStyle = '#9fb3c3'; ctx.font = SDL.font(20, 600); ctx.fillText('向量資料庫（嵌入的 2D 投影，示意）', x0 + 16, y0 + 12);
    const P = (p) => [x0 + 20 + p[0] * (w - 40), y0 + 50 + p[1] * (h - 80)];
    const q = m.q || [0.27, 0.36];
    const d2 = (p) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
    const ranked = MAP_PTS.map((p, i) => [i, d2(p)]).sort((a, b) => a[1] - b[1]).slice(0, m.k || 0).map((r) => r[0]);
    MAP_PTS.forEach((p, i) => { const [x, y] = P(p); ctx.globalAlpha = m.k && !ranked.includes(i) ? 0.45 : 0.95; ctx.fillStyle = CL[p[2]][2]; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
    if (m.showQ) {
      const [qx, qy] = P(q);
      ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 2;
      ranked.forEach((i, r) => { const [x, y] = P(MAP_PTS[i]); ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(x, y); ctx.stroke(); if (r === 0) { ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); } });
      ctx.fillStyle = '#f47230'; ctx.beginPath(); ctx.arc(qx, qy, 11, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd6bf'; ctx.font = SDL.font(18, 600); ctx.fillText('查詢', qx + 14, qy - 10);
    }
    ctx.fillStyle = '#9fb3c3'; ctx.font = SDL.font(16, 500);
    ['文獻 A', '文獻 B', '文獻 C', '文獻 D', '文獻 E'].forEach((t, k) => { const [x, y] = P([CL[k][0], CL[k][1] - 0.17]); ctx.fillText(t, x - 26, y); });
    ctx.fillText('每點 = 一段 800 tokens 的切塊', x0 + 16, y0 + h - 26);
  }
  SDL.OBJ.screen = screen;
  SDL.zoomable('screen', screen, '控制畫面（示意）', 'RAG 步驟、向量資料庫的 2D 投影、配方 JSON、失敗回饋；動畫播放時會即時更新。不是論文的介面。'); SDL.tag(screen, 'screen');
  WS.screen = (s) => { SCR.map = null; Object.assign(SCR, s); screen.tex.redraw(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { screen.tex.redraw(); WS.cenShow({ rpm: 0, msg: 'Ready' }); });

  /* ---------- tubes ---------- */
  WS.tubes = [];
  for (let i = 0; i < 6; i++) WS.tubes.push(falcon('tube' + i));
  WS.tubeHome = (i) => BLK[[5, 6, 7, 8, 9, 0][i]];
  WS.BLK = BLK; WS.BATH = BATH_SLOTS; WS.FUNNEL = FUNNEL_POS; WS.CAPPER = CAPPER_POS; WS.CAP_SLOTS = CAP_SLOTS;

  /* ---------- robot primitives ---------- */
  const TRANSIT = 1.28; // TCP height for travel: a carried tube clears the centrifuge (top 1.08) and all holders
  // via point close to the base on the bath side: lets the arm swing to the bath inside the dispenser column (r ≈ 0.64)
  WS.BATH_VIA = V(-0.26, TRANSIT, -0.16);
  let held = null;
  WS.held = () => held;
  const capTopY = TUBE.h + 0.014;
  WS.gripLocal = (t) => (WS.tool === 'vgc10' ? capTopY : t.capOn ? TUBE.h + 0.007 : TUBE.h - 0.01);
  WS.gripPoint = (t) => W2(t.g, V(0, WS.gripLocal(t), 0));
  WS.home = (id, ms = 1200) => arm.moveTo(HOME, ms, id, 'down', 0);
  const jawFor = (t) => (t.capOn ? TUBE.cap * 2 + 0.001 : TUBE.r * 2 + 0.002);
  WS.pick = async (t, id, o = {}) => {
    const p = WS.gripPoint(t);
    if (WS.tool === 'rg6') await WS.setJaw(0.072, 180, id);
    const up = o.local ? p.y + (o.lift || 0.06) : Math.max(TRANSIT, p.y + 0.12);
    await arm.moveTo(V(p.x, up, p.z), o.ms || 1100, id, 'down', o.roll != null ? o.roll : 0);
    await arm.moveLine(p, 450, id, 'down');
    if (WS.tool === 'rg6') await WS.setJaw(jawFor(t), 220, id); else await sleep(300, id);
    arm.hold(t.g); held = t;
    await arm.moveLine(V(p.x, up, p.z), 500, id, 'down');
  };
  WS.place = async (t, at, id, o = {}) => {
    const p = at.clone().add(V(0, WS.gripLocal(t), 0));
    const up = o.local ? p.y + (o.lift || 0.06) : Math.max(TRANSIT, p.y + 0.12);
    await arm.moveTo(V(p.x, up, p.z), o.ms || 1100, id, 'down', arm.q.roll);
    await arm.moveLine(p, 450, id, 'down');
    arm.release(t.g, scene); held = null;
    t.g.rotation.set(0, 0, 0); t.g.position.copy(at);
    if (WS.tool === 'rg6') await WS.setJaw(0.072, 180, id); else await sleep(250, id);
    await arm.moveLine(V(p.x, up, p.z), 400, id, 'down');
  };
  // tool change through the two docking cradles
  WS.changeTool = async (to, id) => {
    if (WS.tool === to) return;
    const from = WS.tool, cur = from === 'rg6' ? rg6 : vgc, next = to === 'rg6' ? rg6 : vgc;
    const a = SLOT[from], b = SLOT[to];
    // go round the front (HOME) so the arm never sweeps over the gantry, the open lid or the wall
    await arm.moveTo(HOME, 900, id, 'down', 0);
    await arm.moveTo(V(a.x, a.y + 0.16, a.z), 1100, id, 'down', 0);
    await arm.moveLine(a, 600, id, 'down');
    DOCK[from].attach(cur); cur.position.set(0, 0, 0); cur.rotation.set(0, 0, 0);
    await sleep(300, id);
    await arm.moveLine(V(a.x, a.y + 0.16, a.z), 500, id, 'down');
    await arm.moveTo(V(b.x, b.y + 0.16, b.z), 800, id, 'down', 0);
    await arm.moveLine(b, 600, id, 'down');
    rollG.attach(next); next.position.set(0, 0, 0); next.rotation.set(0, 0, 0);
    WS.tool = to;
    if (to === 'rg6') setJawNow(0.072);
    await sleep(300, id);
    await arm.moveLine(V(b.x, b.y + 0.16, b.z), 500, id, 'down');
    await arm.moveTo(HOME, 900, id, 'down', 0);
  };
  // capping machine: tube into the chuck, gripper holds the cap while the chuck turns, cap goes to the green plate
  WS.uncap = async (t, id, slot) => {
    await WS.place(t, CAPPER_POS, id);
    const cp = W2(t.g, V(0, TUBE.h + 0.007, 0));
    await WS.setJaw(0.072, 150, id);
    await arm.moveLine(cp, 350, id, 'down');
    await WS.setJaw(jawFor(t), 200, id);
    const cap = t.capG;
    arm.hold(cap);
    await Promise.all([WS.capperSpin(-3, 1300, id), arm.moveLine(cp.clone().add(V(0, 0.012, 0)), 1300, id, 'down')]);
    t.capOn = false;
    const dst = CAP_SLOTS[slot];
    const above = V(dst.x, TRANSIT, dst.z);
    await arm.moveLine(cp.clone().add(V(0, 0.1, 0)), 400, id, 'down');
    await arm.moveTo(above, 900, id, 'down', 0);
    await arm.moveLine(dst.clone().add(V(0, 0.003, 0)), 450, id, 'down');
    arm.release(cap, scene); cap.rotation.set(0, 0, 0); cap.position.copy(dst);
    await WS.setJaw(0.072, 150, id);
    await arm.moveLine(above, 400, id, 'down');
    await WS.pick(t, id);
  };
  WS.recap = async (t, id, slot) => {
    await WS.place(t, CAPPER_POS, id);
    const cap = t.capG, src = CAP_SLOTS[slot];
    await arm.moveTo(V(src.x, TRANSIT, src.z), 900, id, 'down', 0);
    await arm.moveLine(src.clone().add(V(0, 0.003, 0)), 400, id, 'down');
    await WS.setJaw(TUBE.cap * 2 + 0.001, 200, id);
    arm.hold(cap);
    await arm.moveLine(V(src.x, TRANSIT, src.z), 400, id, 'down');
    const cp = W2(t.g, V(0, TUBE.h + 0.007, 0));
    await arm.moveTo(V(cp.x, TRANSIT, cp.z), 800, id, 'down', 0);
    await arm.moveLine(cp.clone().add(V(0, 0.012, 0)), 400, id, 'down');
    await Promise.all([WS.capperSpin(3, 1300, id), arm.moveLine(cp, 1300, id, 'down')]);
    t.inner.attach(cap); cap.position.set(0, TUBE.h + 0.007, 0); cap.rotation.set(0, 0, 0);
    t.capOn = true;
    await WS.setJaw(0.072, 150, id);
    await arm.moveLine(cp.clone().add(V(0, 0.08, 0)), 350, id, 'down');
    await WS.pick(t, id);
  };
  WS.setCap = (t, on, slot) => {
    const cap = t.capG;
    if (on) { t.inner.attach(cap); cap.position.set(0, TUBE.h + 0.007, 0); cap.rotation.set(0, 0, 0); }
    else { scene.attach(cap); cap.rotation.set(0, 0, 0); cap.position.copy(CAP_SLOTS[slot]); }
    t.capOn = on;
  };
  WS.rotorPos = (i, rotY) => {
    const a = WS.HOLES[i] + (rotY != null ? rotY : rotor.rotation.y);
    return V(CEN.x + Math.cos(a) * ROTOR_R, ROTOR_Y - 0.09, CEN.z - Math.sin(a) * ROTOR_R);
  };
  WS.rotor = rotor;
  WS.spin = async (sec, rpmShow, id, finalAngle, onProgress) => {
    WS.tubes.forEach((t) => { if (t.inRotor != null) rotor.attach(t.g); });
    const a0 = rotor.rotation.y, total = Math.PI * 2 * 9 + (finalAngle != null ? finalAngle : Math.random() * Math.PI * 2);
    WS.cenShow({ rpm: rpmShow, msg: `${Math.round(sec / 60)} min (加速)` });
    await tween(3200, id, (e) => { rotor.rotation.y = a0 + total * e; if (onProgress) onProgress(e); }, 'io');
    WS.tubes.forEach((t) => { if (t.inRotor != null) scene.attach(t.g); });
    WS.cenShow({ rpm: 0, msg: 'Mission Successful!' });
  };
  const viewLines = new THREE.Group(); scene.add(viewLines);
  const vMat = new THREE.LineBasicMaterial({ color: 0x0d8578 });
  const camPt = () => W2(webcam, V(0.062, 0, 0.09));
  WS.viewTo = (p, s = 0.06) => {
    viewLines.clear();
    if (!p) return;
    const c = camPt();
    const pts = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, b]) => p.clone().add(V(a, 0, b)));
    pts.forEach((q) => viewLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([c, q]), vMat)));
    viewLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...pts, pts[0]]), vMat));
  };
  WS.viewSide = (p) => {
    viewLines.clear();
    if (!p) return;
    const c = camPt();
    const pts = [[-0.03, 0], [0.03, 0], [0.03, 0.14], [-0.03, 0.14]].map(([a, b]) => p.clone().add(V(a * 0.8, b, a * 0.6)));
    pts.forEach((q) => viewLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([c, q]), vMat)));
    viewLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...pts, pts[0]]), vMat));
  };
  const rotorTags = [];
  WS.rotorLabels = (list) => {
    rotorTags.forEach((L) => SDL.removeLabel(L)); rotorTags.length = 0;
    (list || []).forEach((it) => rotorTags.push(SDL.label('rtag', it.t, it.p, [0, 0.03, 0], { keep: true })));
  };
  WS.cenCenter = () => V(CEN.x, ROTOR_Y, CEN.z);
  WS.flow = (() => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 1, 8), mat('#bfe3ff', { opacity: 0.8, unique: true }));
    m.visible = false; scene.add(m);
    return (a, b, color) => {
      if (!a) { m.visible = false; return; }
      m.visible = true; if (color) m.material.color.set(color);
      m.position.copy(a.clone().add(b).multiplyScalar(0.5)); m.scale.set(1, Math.max(0.001, a.distanceTo(b)), 1);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    };
  })();

  /* ---------- reset ---------- */
  WS.reset = (o = {}) => {
    if (held) { arm.release(held.g, scene); held = null; }
    rotor.rotation.y = 0; setLid(1); WS.sonic(false); WS.flow(null); WS.viewTo(null); WS.rotorLabels(null);
    carriage.position.x = LA_HOME; setHead(WS.HEAD.UP); tipHead.rotation.y = 0; capBody.rotation.y = 0;
    rollG.attach(rg6); rg6.position.set(0, 0, 0); rg6.rotation.set(0, 0, 0);
    DOCK.vgc10.attach(vgc); vgc.position.set(0, 0, 0); vgc.rotation.set(0, 0, 0);
    WS.tool = 'rg6';
    const n = o.n != null ? o.n : 6;
    WS.tubes.forEach((t, i) => {
      t.inRotor = null; t.inner.rotation.y = 0;
      if (t.capG.parent !== t.inner) WS.setCap(t, true);
      t.capOn = true; t.capM.color.set(o.cap || '#d8342c');
      t.g.visible = i < n; t.g.rotation.set(0, 0, 0); t.g.position.copy(WS.tubeHome(i));
      t.set({ mat: o.mat || 'irru', vol: o.vol != null ? o.vol : 12, pellet: o.pellet != null ? o.pellet : 0, disp: o.disp != null ? o.disp : 1 });
    });
    WS.cenShow({ rpm: 0, msg: 'Ready' });
    arm.q.roll = 0; arm.pose(HOME, 'down'); setJawNow(0.072);
  };

  /* ---------- labels & info cards ---------- */
  SDL.label('robot', 'Doosan M0609（6 軸）', arm.shG, [0, 0.14, 0]);
  SDL.label('changer', '工具交換器 WINGMAN', changer, [0, 0.06, 0.1]);
  SDL.label('webcam', '網路攝影機 BRIO', webcam, [0.06, 0.06, 0.07]);
  SDL.label('rack', '夾爪停放座', rack, [-0.14, TY + 0.32, -0.41]);
  SDL.label('centrifuge', '離心機 Combi R515', cen, [0, 0.4, 0.2]);
  SDL.label('rotor', '轉子＋色貼紙', rotor, [0, 0.06, 0]);
  SDL.label('doorAct', '門用線性致動器', act, [CEN.x, 2.3, -0.5]);
  SDL.label('deskla', '橫移滑軌（DeskLA）', rail, [-0.47, 0.08, 0]);
  SDL.label('dispenser', '多頭分注器', disp, [0, 0.62, 0]);
  SDL.label('pumps', '注射泵／NEXT 泵', pumps, [0.09, 0.36, 0]);
  SDL.label('bath', '超音波槽', bath, [0, 0.27, 0]);
  SDL.label('holderBlack', 'Falcon 管架', blackH, [0, 0.14, 0]);
  SDL.label('holderOrange', '小瓶架', orangeH, [0, 0.1, 0]);
  SDL.label('funnel', '對正漏斗', funnel, [0, 0.14, 0]);
  SDL.label('capper', '旋蓋機', capper, [0, 0.26, 0]);
  SDL.label('gantry', 'XYZ 致動器', gantry, [0, 0.66, 0]);
  SDL.label('screen', '控制畫面（示意）', screen, [0, 0.29, 0]);

  Object.assign(SDL.INFO, {
    robot: { n: 'Doosan Robotics M0609', k: '6 軸協作手臂 · Fig. S1–S2', specs: [['控制', 'Doosan ROS（DRCF）'], ['工具', 'WINGMAN 交換器 + RG6 / VGC10'], ['相機', 'Logitech BRIO 4K（手腕）']], d: '<p>6 軸提高自由度、能做更多種任務；工具交換器讓它自己換夾爪。程式中常數 <code>ROBOT_MODEL = "m0609"</code>。Video S1 中離心時手臂停在超音波槽上方的待機姿勢。</p><p class="legend-mini">3D 的連桿長度近似規格；姿勢由簡化 IK 算出，不是實際座標。</p>', ref: '§2.1、Fig. S1–S2、Video S1' },
    changer: { n: 'TripleA Robotics WINGMAN 工具交換器', k: 'Fig. S2b', d: '<p>在 2 指夾爪 RG6 與真空夾爪 VGC10 之間自動切換。程式 <code>changetheGripper()</code>：把目前的夾爪放回停放座 → 接上另一個，各移動點之間停 1–3 秒。</p>', ref: 'Fig. S2' },
    webcam: { n: 'Logitech BRIO 4K 網路攝影機', k: '裝在手臂上 · Fig. S2b', d: '<p>手臂移到固定的觀察姿勢（例如轉子正前方 <code>rotor_front</code>）拍照，所以影像外觀相近。Video S2 看得到夾爪手指也入鏡。</p>', ref: '§2.1–2.3、Video S2' },
    rg6: { n: 'OnRobot RG6（2 指夾爪）', k: 'Fig. S2a', d: '<p>夾管子上端（有蓋時夾蓋子一帶）：放進離心機、放到滑軌、放進超音波槽、旋蓋時夾住蓋子。</p>' },
    vgc10: { n: 'OnRobot VGC10（真空夾爪）', k: 'Fig. S2a', d: '<p>離心後管子深陷轉子孔中，改用真空從蓋子上方吸起；先放進綠色漏斗對正，再吸起放回管架（程式 <code>pick_falcon_from_centri</code>）。</p>' },
    rack: { n: '夾爪停放座', k: '示意', d: '<p>兩個托架各停一支夾爪；換夾爪時手臂把目前的夾爪放進空托架、再到另一個托架接上。位置與形狀是示意。</p>' },
    centrifuge: { n: 'Hanil Scientific Combi R515', k: '一般桌上型離心機 · Fig. S5', d: '<p>不支援外部通訊 → 用 <b>Arduino + 繼電器</b>做序列埠控制；門用牆上的線性致動器＋3D 列印零件開關。程式：<code>Centri_LA.LA_OPEN/LA_CLOSE</code>、<code>CentrifugeManager.CentriStart(set_time)</code>。</p>', ref: '§2.1、Fig. S5、Video S1、S3' },
    rotor: { n: '轉子與色貼紙', k: '§2.2 · Fig. S12 · Video S2', d: '<p>每次離心停下的角度都不同，而且轉子左右對稱 → 分不出哪支管是哪支。內側貼<b>紅、藍、黃</b>三色貼紙，選和管蓋顏色不衝突的一色當參考，依角度順時針排序取放順序。</p><p class="legend-mini">貼紙位置依 Fig. S12 估計。</p>' },
    doorAct: { n: '離心機門的線性致動器', k: 'Fig. S5 · Video S1', d: '<p>牆上支架固定致動器本體，伸縮桿接到門前緣的 3D 列印支架：<b>開門時縮短、幾乎貼著打開的門；關門時伸長成斜線</b>（Video S1 2:50、4:36）。</p>' },
    deskla: { n: '橫移線性致動器（DeskLA）', k: 'Fig. S4', d: '<p>把容器橫向送到手臂搆不到的分注站；容器座保持容器穩定，同時讓相機看得到。程式：<code>DeskLA_To_Washing()</code>、<code>DeskLA_To_HOME()</code>。</p>' },
    dispenser: { n: '多頭分注器', k: 'Fig. S3', specs: [['垂直行程', '350 mm'], ['旋轉', 'MG996R 伺服'], ['針頭', '中央 1 支（抽上清液）+ 周圍 4 支（注溶劑）']], d: '<p>針頭對準錐形管內。注溶劑時周圍針頭在管口；抽上清液時中央長針頭伸到沉澱上方，NEXT 泵抽走液體，比手動倒掉更不易損失沉澱。每次用完以乙醇沖洗。</p><p class="legend-mini">針頭長度與下降深度是示意。</p>', ref: '§2.1、Fig. S3' },
    pumps: { n: '注射泵與液體泵', k: 'Cavro XCalibur ×3、NEXT 泵', d: '<p>程式的設定：Ethanol → 位址 1、Acetone → 2、H₂O → 5。每次最多 5000 µL（大於就分次），流速 40000。抽上清液：<code>Filling(target_time=40, target_volume=60)</code>。</p><p class="legend-mini">論文寫 NEXT 50FJ；程式類別名稱是 <code>Next3000FJ</code>。</p>', ref: 'Fig. S3、washingModule' },
    bath: { n: 'BANDELIN SONOREX DIGITEC（510）', k: '超音波槽 · Fig. S6', d: '<p>加溶劑後打散沉澱、幫助溶出殘留雜質。槽內黃色 3D 列印格架可同時放 6 個樣品（管子穿過格架、蓋子露在槽緣上方）。Video S1 的 Disperse 段（約 1:35–2:30）。</p>' },
    holderBlack: { n: 'Falcon 管儲存架（黑）', k: 'Fig. S7', d: '<p>固定排列存放 Falcon 管。</p>' },
    holderOrange: { n: '小瓶架（橘）', k: 'Fig. S7', d: '<p>放合成好的樣品小瓶。</p>' },
    funnel: { n: '對正漏斗（綠）', k: 'Fig. S7', d: '<p>離心後用 VGC10 吸起的管子先放進漏斗對正，再精準地吸起。</p>' },
    capper: { n: '旋蓋機與蓋子板', k: 'Fig. S8', d: '<p>藍色夾頭固定容器，黑色本體旋轉開關蓋；綠色板暫放蓋子。本頁的流程：加溶劑、抽上清液前開蓋，離心、超音波前關蓋。</p><p class="legend-mini">論文沒寫何時開關蓋；程式有 <code>CappingProtocol()</code> 但主流程腳本沒有呼叫 → 開關蓋時機是示意。</p>' },
    gantry: { n: 'XYZ 致動器', k: 'Video S1 背景 · 示意', d: '<p>影片中手臂後方的黑色龍門架。程式 <code>transfer_liquid()</code> 透過 TCP 呼叫 <code>PRE_XYZ_Actuator/TransferLiquid</code>，把合成好的樣品轉移過來；論文正文沒有描述它。</p>' },
    screen: { n: '控制畫面（示意）', k: '不是論文介面', d: '<p>顯示 LLM 的 RAG 流程、配方 JSON 與失敗回饋。向量資料庫在雲端（OpenAI vector store），所以畫成畫面上的嵌入向量 2D 投影，而不是實驗室裡的實體物件。</p>' },
    table: { n: '光學平台', k: '示意', d: '<p>器材位置依 SI 照片與影片估計，非實測。</p>' },
  });
  WS.tubes.forEach((t) => { SDL.INFO[t.id] = { n: '50 mL Falcon 錐形管', k: '樣品容器', d: '<p>分散時整管混濁（粒子顏色）；離心成功後上清液變清澈、管底與一側管壁出現深色沉澱（固定角轉子造成的斜向沉積）。</p>' }; });
  SDL.onPick(SDL.pick);
  WS.reset();
})();
