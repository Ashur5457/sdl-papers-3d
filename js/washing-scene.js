/* washing-scene.js — 3D platform for Lee et al., Chem. Eng. J. 543 (2026) 178469.
   Layout follows the photos in the Supporting Information (Fig. S1–S8): Doosan M0609 on a pedestal,
   WINGMAN tool changer with OnRobot RG6 and VGC10, Logitech BRIO webcam on the wrist, Hanil Combi R515
   centrifuge with a wall-mounted door actuator, 6-hole rotor with red/blue/yellow stickers, lateral linear
   actuator ("DeskLA") to the multi-dispenser station, syringe pumps, ultrasonic bath, 3D-printed holders,
   capping machine. Dimensions and exact positions are estimated (illustrative). */
(function () {
  'use strict';
  const { V, box, cyl, sphere, group, mat, glass, tween, sleep, rad } = SDL;
  const TY = 0.75;
  const WS = (window.WS = { TY });
  SDL.initStage({ cam: [1.55, 1.7, 1.7], target: [0, 0.95, 0] });
  const scene = SDL.scene;

  /* ---------- room & optical breadboard ---------- */
  const wall = box(2.6, 1.6, 0.02, '#dfe5dc', 0, 0.8 + 0.8, -0.56, null, { rough: 0.95 });
  wall.receiveShadow = true;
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
  box(0.2, PED_H, 0.2, '#1e2833', 0, PED_H / 2, 0, ped, { rough: 0.5 });
  const arm = new SDL.Arm({ id: 'robot', x: 0.02, y: TY + PED_H, z: -0.06, h0: 0.155, L1: 0.411, L2: 0.368, tool: 0.245, style: 'doosan', yaw0: 0 });
  WS.arm = arm;
  SDL.tag(ped, 'robot');
  const rollG = arm.rollG;
  // WINGMAN tool changer (blue ring) + webcam
  const changer = new THREE.Group(); rollG.add(changer); changer.name = 'changer'; SDL.OBJ.changer = changer;
  cyl(0.042, 0.042, 0.018, '#2f6fd6', 0, 0, 0.094, changer, { rx: Math.PI / 2, rough: 0.4 });
  cyl(0.04, 0.04, 0.02, '#1c2026', 0, 0, 0.113, changer, { rx: Math.PI / 2 });
  const webcam = new THREE.Group(); rollG.add(webcam); webcam.name = 'webcam'; SDL.OBJ.webcam = webcam;
  box(0.026, 0.09, 0.03, '#15181c', 0.062, 0, 0.07, webcam, { rough: 0.4 });
  cyl(0.008, 0.008, 0.004, '#3d6fb8', 0.062, 0, 0.087, webcam, { rx: Math.PI / 2, emissive: '#1d3d6b', ei: 0.4 });
  SDL.tag(webcam, 'webcam'); SDL.tag(changer, 'changer');
  // RG6 2-finger gripper
  const rg6 = new THREE.Group(); rg6.name = 'rg6'; rollG.add(rg6); SDL.OBJ.rg6 = rg6;
  box(0.07, 0.055, 0.075, '#c7cbcf', 0, 0, 0.16, rg6, { metal: 0.4, rough: 0.35 });
  cyl(0.03, 0.03, 0.01, '#2f6fd6', 0, 0, 0.123, rg6, { rx: Math.PI / 2 });
  const rgF = [-1, 1].map((s) => {
    const f = new THREE.Group(); rg6.add(f);
    box(0.012, 0.022, 0.07, '#2a2e33', 0, 0, 0.225, f);
    f.position.x = s * 0.03; f.userData.s = s; return f;
  });
  // VGC10 vacuum gripper (single suction cup on a rod, as in Fig. S2a)
  const vgc = new THREE.Group(); vgc.name = 'vgc10'; rollG.add(vgc); SDL.OBJ.vgc10 = vgc;
  box(0.085, 0.085, 0.07, '#d7dadd', 0, 0, 0.16, vgc, { metal: 0.3, rough: 0.35 });
  cyl(0.03, 0.03, 0.01, '#2f6fd6', 0, 0, 0.123, vgc, { rx: Math.PI / 2 });
  cyl(0.006, 0.006, 0.04, '#9aa1a8', 0, 0, 0.215, vgc, { rx: Math.PI / 2, metal: 0.5 });
  cyl(0.013, 0.008, 0.012, '#e7d9b3', 0, 0, 0.24, vgc, { rx: Math.PI / 2, rough: 0.8 });
  vgc.visible = false;
  SDL.tag(rg6, 'rg6'); SDL.tag(vgc, 'vgc10');
  let jaw = 0.06;
  WS.setJaw = (w, ms, id) => { const w0 = jaw; return tween(ms || 250, id, (e) => { jaw = SDL.lerp(w0, w, e); rgF.forEach((f) => { f.position.x = f.userData.s * (jaw / 2 + 0.006); }); }); };
  WS.tool = 'rg6';
  const HOME = V(0.0, 1.32, 0.3);
  WS.HOME = HOME;
  arm.pose(HOME, 'down');

  // tool rack (spare gripper parks here)
  const rack = group('rack', -0.28, TY, -0.4);
  box(0.03, 0.42, 0.03, '#a9b1b8', -0.08, 0.21, 0, rack, { metal: 0.5 });
  box(0.03, 0.42, 0.03, '#a9b1b8', 0.08, 0.21, 0, rack, { metal: 0.5 });
  box(0.2, 0.02, 0.1, '#1d232a', 0, 0.42, 0.03, rack);
  const parked = new THREE.Group(); parked.position.set(0, 0.36, 0.05); rack.add(parked);
  const parkedVGC = new THREE.Group(); parked.add(parkedVGC);
  box(0.085, 0.07, 0.085, '#d7dadd', 0, 0, 0, parkedVGC, { metal: 0.3 });
  cyl(0.006, 0.006, 0.04, '#9aa1a8', 0, -0.055, 0, parkedVGC);
  cyl(0.013, 0.008, 0.012, '#e7d9b3', 0, -0.08, 0, parkedVGC);
  const parkedRG6 = new THREE.Group(); parked.add(parkedRG6); parkedRG6.visible = false;
  box(0.07, 0.075, 0.055, '#c7cbcf', 0, 0, 0, parkedRG6, { metal: 0.4 });
  box(0.012, 0.07, 0.022, '#2a2e33', -0.03, -0.065, 0, parkedRG6); box(0.012, 0.07, 0.022, '#2a2e33', 0.03, -0.065, 0, parkedRG6);
  SDL.tag(rack, 'rack');

  /* ---------- Falcon tube (50 mL conical) ---------- */
  const TUBE = { r: 0.0145, h: 0.115, cone: 0.02 };
  WS.TUBE = TUBE;
  function falcon(id, capColor) {
    const g = new THREE.Group(); g.name = id; scene.add(g);
    const inner = new THREE.Group(); g.add(inner); // rotates about the tube axis (viewpoint rotation)
    cyl(TUBE.r, TUBE.r, TUBE.h - TUBE.cone, '', 0, TUBE.cone + (TUBE.h - TUBE.cone) / 2, 0, inner, { open: true, material: glass('#e9f0f3', 0.3), noShadow: true });
    const coneM = new THREE.Mesh(new THREE.ConeGeometry(TUBE.r, TUBE.cone, 24, 1, true), glass('#e9f0f3', 0.3));
    coneM.rotation.x = Math.PI; coneM.position.y = TUBE.cone / 2; inner.add(coneM);
    const capM = mat(capColor || '#25b39b', { rough: 0.5, unique: true });
    const cap = cyl(TUBE.r + 0.0022, TUBE.r + 0.0022, 0.014, '', 0, TUBE.h + 0.006, 0, inner, { material: capM });
    const liqMat = mat('#e98a2b', { opacity: 0.78, rough: 0.25, unique: true, depthWrite: false });
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(TUBE.r * 0.93, TUBE.r * 0.93, 1, 20), liqMat);
    const liqCone = new THREE.Mesh(new THREE.ConeGeometry(TUBE.r * 0.93, TUBE.cone * 0.95, 20), liqMat);
    liqCone.rotation.x = Math.PI; liqCone.position.y = TUBE.cone * 0.5;
    inner.add(liq); inner.add(liqCone);
    // pellet: a streak along one wall (fixed-angle rotor) at local azimuth 0 (+z side)
    const pelMat = mat('#a8431a', { rough: 0.9, unique: true });
    const pel = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.034, 0.004), pelMat);
    pel.position.set(0, 0.03, TUBE.r * 0.82); pel.rotation.x = -0.25; inner.add(pel);
    const pelTip = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.014, 12), pelMat);
    pelTip.rotation.x = Math.PI; pelTip.position.set(0, 0.009, 0.003); inner.add(pelTip);
    const t = { id, g, inner, cap, capM, liq, liqCone, liqMat, pel, pelTip, pelMat, vol: 0, pellet: 0, dispersed: 0 };
    t.set = function (o) {
      if (o.vol != null) t.vol = o.vol; // mL (0..50)
      if (o.pellet != null) t.pellet = o.pellet; // 0..1 visible pellet
      if (o.color) liqMat.color.set(o.color);
      if (o.pelColor) pelMat.color.set(o.pelColor);
      if (o.opacity != null) liqMat.opacity = o.opacity;
      const coneVol = 3; // mL in the conical tip (approx.)
      liqCone.visible = t.vol > 0.2;
      const hBody = Math.max(0, t.vol - coneVol) / 50 * (TUBE.h - TUBE.cone - 0.01);
      liq.visible = hBody > 0.0005;
      liq.scale.y = Math.max(0.0001, hBody); liq.position.y = TUBE.cone + hBody / 2;
      pel.visible = pelTip.visible = t.pellet > 0.02;
      pel.scale.set(1, Math.max(0.05, t.pellet), 1); pelTip.scale.setScalar(Math.max(0.05, t.pellet));
    };
    t.set({ vol: 0 });
    SDL.OBJ[id] = g; SDL.tag(g, id);
    return t;
  }

  /* ---------- holders ---------- */
  const blackH = group('holderBlack', 0.0, TY, 0.36);
  box(0.26, 0.07, 0.16, '#1b1e22', 0, 0.035, 0, blackH, { rough: 0.7 });
  const BLK = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
    const x = -0.1 + c * 0.05, z = -0.05 + r * 0.05;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.016, 20), mat('#050607'));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.0705, z); blackH.add(m);
    BLK.push(V(0.0 + x, TY + 0.012, 0.36 + z));
  }
  SDL.tag(blackH, 'holderBlack');
  const orangeH = group('holderOrange', 0.27, TY, 0.4);
  box(0.2, 0.06, 0.12, '#ff7a1a', 0, 0.03, 0, orangeH, { rough: 0.6 });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { const m = new THREE.Mesh(new THREE.CircleGeometry(0.011, 16), mat('#b44c0a')); m.rotation.x = -Math.PI / 2; m.position.set(-0.08 + c * 0.04, 0.0605, -0.04 + r * 0.04); orangeH.add(m); }
  SDL.tag(orangeH, 'holderOrange');
  const funnel = group('funnel', -0.22, TY, 0.42);
  box(0.08, 0.01, 0.08, '#1f7a46', 0, 0.005, 0, funnel);
  cyl(0.022, 0.022, 0.05, '#239b57', 0, 0.035, 0, funnel);
  const fc = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.02, 0.05, 28, 1, true), mat('#2bb067', { side: THREE.DoubleSide }));
  fc.position.y = 0.085; funnel.add(fc); fc.castShadow = true;
  SDL.tag(funnel, 'funnel');
  const FUNNEL_POS = V(-0.22, TY + 0.04, 0.42);

  /* ---------- capping machine + cap plate ---------- */
  const capper = group('capper', 0.3, TY, 0.17);
  box(0.12, 0.11, 0.12, '#c6cbd0', 0, 0.055, 0, capper, { metal: 0.6, rough: 0.3 });
  cyl(0.055, 0.055, 0.07, '#1a1d21', 0, 0.145, 0, capper);
  [0, 2.1, 4.2].forEach((a) => box(0.014, 0.05, 0.02, '#2f6fd6', Math.cos(a) * 0.035, 0.2, Math.sin(a) * 0.035, capper, { ry: -a }));
  SDL.tag(capper, 'capper');
  const capPlate = group('capPlate', 0.1, TY, 0.2);
  box(0.14, 0.012, 0.09, '#4cbc5c', 0, 0.006, 0, capPlate);
  for (let i = 0; i < 6; i++) cyl(0.014, 0.014, 0.01, '#3fae50', -0.045 + (i % 3) * 0.045, 0.016, -0.022 + Math.floor(i / 3) * 0.044, capPlate);
  SDL.tag(capPlate, 'capper');

  /* ---------- centrifuge (Hanil Combi R515) with door actuator ---------- */
  const CEN = V(0.64, TY, 0.0);
  const cen = group('centrifuge', CEN.x, TY, CEN.z);
  // lower body + top frame around a round bowl opening (so the rotor is visible when the lid is open)
  const bodyC = '#c3c8cc', bodyO = { metal: 0.25, rough: 0.45 };
  box(0.5, 0.2, 0.6, bodyC, 0, 0.1, 0, cen, bodyO);
  box(0.05, 0.13, 0.6, bodyC, -0.225, 0.265, 0, cen, bodyO);
  box(0.05, 0.13, 0.6, bodyC, 0.225, 0.265, 0, cen, bodyO);
  box(0.4, 0.13, 0.1, bodyC, 0, 0.265, 0.25, cen, bodyO);
  box(0.4, 0.13, 0.1, bodyC, 0, 0.265, -0.25, cen, bodyO);
  const corner = new THREE.Shape(); // top plate with a round hole
  corner.moveTo(-0.2, -0.2); corner.lineTo(0.2, -0.2); corner.lineTo(0.2, 0.2); corner.lineTo(-0.2, 0.2); corner.lineTo(-0.2, -0.2);
  const holePath = new THREE.Path(); holePath.absarc(0, 0, 0.19, 0, Math.PI * 2, true); corner.holes.push(holePath);
  const topPlate = new THREE.Mesh(new THREE.ShapeGeometry(corner, 40), mat(bodyC, bodyO));
  topPlate.rotation.x = -Math.PI / 2; topPlate.position.y = 0.33; cen.add(topPlate);
  const bowlWall = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.13, 48, 1, true), mat('#9da5ab', { metal: 0.85, rough: 0.22, side: THREE.DoubleSide }));
  bowlWall.position.y = 0.265; cen.add(bowlWall);
  cyl(0.19, 0.19, 0.004, '#7f878d', 0, 0.202, 0, cen, { metal: 0.85, rough: 0.25 });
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
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.017, 20), mat('#050607'));
    m.rotation.x = -Math.PI / 2; m.position.set(Math.cos(a) * ROTOR_R, 0.0015, -Math.sin(a) * ROTOR_R); rotor.add(m);
    WS.HOLES.push(a);
  }
  // colored stickers between holes (positions estimated from Fig. S12)
  WS.STICK = { red: rad(270), blue: rad(30), yellow: rad(150) };
  const stickerCol = { red: '#e5484d', blue: '#2f6fd6', yellow: '#f2c200' };
  Object.entries(WS.STICK).forEach(([k, a]) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.008, 16), new THREE.MeshBasicMaterial({ color: stickerCol[k] }));
    m.rotation.x = -Math.PI / 2; m.position.set(Math.cos(a) * 0.1, 0.0025, -Math.sin(a) * 0.1); rotor.add(m);
  });
  SDL.tag(rotor, 'rotor');
  // lid hinged at the back edge
  const lidPivot = group('lid', CEN.x, TY + 0.33, CEN.z - 0.3);
  const lid = box(0.5, 0.018, 0.6, '#cfd4d8', 0, 0.009, 0.3, lidPivot, { metal: 0.3, rough: 0.35 });
  const lidRing = SDL.torus(0.16, 0.006, '#b8bec3', 0, 0.019, 0.3, lidPivot, { rx: Math.PI / 2 });
  SDL.tag(lidPivot, 'centrifuge');
  let lidOpen = 1;
  const setLid = (k) => { lidOpen = k; lidPivot.rotation.x = -rad(78) * k; };
  setLid(1);
  WS.lid = (open, ms, id) => { const k0 = lidOpen, k1 = open ? 1 : 0; return tween(ms || 1600, id, (e) => setLid(SDL.lerp(k0, k1, e))); };
  // wall-mounted linear actuator pushing the lid (Fig. S5b)
  const act = group('doorAct', 0, 0, 0);
  const bracket = box(0.06, 0.06, 0.03, '#b9bfc4', CEN.x, 1.86, -0.535, act);
  const actTube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 14), mat('#e7e9eb', { metal: 0.4, rough: 0.35 }));
  const actRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 10), mat('#9aa1a8', { metal: 0.7 }));
  act.add(actTube); act.add(actRod); actTube.castShadow = true;
  const motor = cyl(0.022, 0.022, 0.07, '#1b1e22', CEN.x, 1.86, -0.5, act, { rx: Math.PI / 2 });
  SDL.tag(act, 'doorAct');
  const P_TOP = V(CEN.x, 1.84, -0.52);
  SDL.onTick(() => {
    const attach = lidPivot.localToWorld(V(0, 0.02, 0.5));
    const total = attach.clone().sub(P_TOP);
    const L = total.length();
    const tubeL = 0.55;
    const dir = total.clone().normalize();
    actTube.position.copy(P_TOP.clone().addScaledVector(dir, tubeL / 2)); actTube.scale.set(1, tubeL, 1);
    actTube.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
    const rodL = Math.max(0.05, L - tubeL + 0.05);
    actRod.position.copy(attach.clone().addScaledVector(dir, -rodL / 2)); actRod.scale.set(1, rodL, 1);
    actRod.quaternion.copy(actTube.quaternion);
  });
  let rpm = 0;
  WS.cenShow = (s) => cDisp.tex.redraw(s);
  WS.cenShow({ rpm: 0, msg: 'Ready' });

  /* ---------- lateral linear actuator (DeskLA) ---------- */
  const RAIL_Z = 0.17, LA_HOME = -0.3, LA_WASH = -0.62, LA_VIEW = -0.42;
  WS.LA = { HOME: LA_HOME, WASH: LA_WASH, VIEW: LA_VIEW };
  const rail = group('deskla', 0, TY, RAIL_Z);
  box(0.62, 0.025, 0.07, '#b3bac0', -0.47, 0.0125, 0, rail, { metal: 0.6, rough: 0.3 });
  cyl(0.008, 0.008, 0.6, '#d4d8db', -0.47, 0.035, 0, rail, { rz: Math.PI / 2, metal: 0.8, rough: 0.2 });
  box(0.04, 0.05, 0.06, '#202428', -0.79, 0.025, 0, rail);
  box(0.04, 0.05, 0.06, '#202428', -0.15, 0.025, 0, rail);
  const carriage = new THREE.Group(); carriage.position.set(LA_HOME, 0, 0); rail.add(carriage);
  box(0.06, 0.03, 0.07, '#24292e', 0, 0.04, 0, carriage);
  const holderHalf = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 20, 1, true, Math.PI * 0.25, Math.PI * 1.5), mat('#c4ced6', { side: THREE.DoubleSide }));
  holderHalf.position.set(0, 0.085, 0); carriage.add(holderHalf);
  SDL.tag(rail, 'deskla');
  WS.carriage = carriage;
  WS.carriageSlot = () => carriage.localToWorld(V(0, 0.058, 0));
  WS.moveLA = (x, ms, id) => { const x0 = carriage.position.x; return tween(ms || 1400, id, (e) => { carriage.position.x = SDL.lerp(x0, x, e); }); };

  /* ---------- multi-dispenser (vertical actuator + servo tip head) ---------- */
  const disp = group('dispenser', LA_WASH, TY, -0.07);
  box(0.06, 0.48, 0.06, '#aab2b9', 0, 0.24, 0, disp, { metal: 0.6, rough: 0.3 });
  box(0.07, 0.06, 0.07, '#1b1e22', 0, 0.51, 0, disp);
  const dHead = new THREE.Group(); disp.add(dHead);
  box(0.05, 0.05, 0.27, '#d9dde0', 0, 0, 0.12, dHead, { metal: 0.2 });
  box(0.045, 0.04, 0.05, '#1c1f23', 0.04, 0, 0.21, dHead); // MG996R servo
  const tipHead = new THREE.Group(); tipHead.position.set(0, -0.03, RAIL_Z + 0.07); dHead.add(tipHead);
  cyl(0.03, 0.03, 0.012, '#e9ecee', 0, 0, 0, tipHead);
  const tips = [];
  const centerTip = cyl(0.0022, 0.0015, 0.16, '#2a2e33', 0, -0.08, 0, tipHead);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; tips.push(cyl(0.002, 0.0014, 0.07, '#4a4f55', Math.cos(a) * 0.018, -0.035, Math.sin(a) * 0.018, tipHead)); }
  SDL.tag(disp, 'dispenser');
  let headY = 0.4;
  const setHead = (y) => { headY = y; dHead.position.y = y; };
  setHead(0.4);
  WS.head = (y, ms, id) => { const y0 = headY; return tween(ms || 900, id, (e) => setHead(SDL.lerp(y0, y, e))); };
  WS.HEAD = { UP: 0.4, ADD: 0.27, REMOVE: 0.215 };
  WS.tipRotate = (k, ms, id) => { const r0 = tipHead.rotation.y, r1 = k * Math.PI / 2; return tween(ms || 500, id, (e) => { tipHead.rotation.y = SDL.lerp(r0, r1, e); }); };
  WS.tipWorld = (center) => (center ? centerTip.localToWorld(V(0, -0.08, 0)) : tips[0].localToWorld(V(0, -0.035, 0)));

  /* ---------- syringe pumps, bottles, NEXT pump, waste ---------- */
  const pumps = group('pumps', -0.82, TY, -0.38);
  ['Ethanol', 'Acetone', 'H₂O'].forEach((n, i) => {
    const x = i * 0.1;
    box(0.075, 0.26, 0.09, '#f2f3f1', x, 0.13, 0, pumps, { rough: 0.5 });
    cyl(0.011, 0.011, 0.09, '', x, 0.19, 0.05, pumps, { material: glass('#e8f3f8', 0.45) });
    cyl(0.03, 0.03, 0.12, '', x, 0.06, 0.12, pumps, { material: glass('#d9ecf5', 0.35) });
    SDL.label('pump' + i, n, pumps, [x, 0.3, 0], { pick: 'pumps' });
  });
  box(0.1, 0.12, 0.12, '#2b3137', 0.33, 0.06, 0, pumps); // NEXT pump (supernatant removal)
  cyl(0.035, 0.035, 0.15, '', 0.33, 0.075, 0.12, pumps, { material: glass('#8e7a5b', 0.4) });
  SDL.tag(pumps, 'pumps');

  /* ---------- ultrasonic bath (BANDELIN SONOREX DIGITEC) ---------- */
  const bath = group('bath', -0.5, TY, -0.27);
  box(0.3, 0.2, 0.18, '#c9cfd4', 0, 0.1, 0, bath, { metal: 0.7, rough: 0.25 });
  const water = box(0.27, 0.01, 0.15, '#bfe3ff', 0, 0.18, 0, bath, { opacity: 0.55, unique: true });
  const BATH_SLOTS = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = -0.06 + i * 0.06, z = -0.03 + j * 0.06;
    box(0.05, 0.004, 0.05, '#f2cf1d', x, 0.2, z, bath);
    BATH_SLOTS.push(V(-0.5 + x, TY + 0.06, -0.27 + z));
  }
  SDL.tag(bath, 'bath');
  let sonic = 0;
  SDL.onTick((dt, t) => { if (sonic) water.position.y = 0.18 + Math.sin(t * 60) * 0.0012; });
  WS.sonic = (on) => { sonic = on ? 1 : 0; water.position.y = 0.18; };

  /* ---------- wall screen + vector-store cloud ---------- */
  const SCR = { title: '', lines: [], badge: '' };
  const screen = SDL.screen(1.0, 0.5, 1200, 600, (ctx, w, h) => {
    ctx.fillStyle = '#10161b'; SDL.roundRect(ctx, 0, 0, w, h, 22); ctx.fill();
    ctx.strokeStyle = '#33424e'; ctx.lineWidth = 3; SDL.roundRect(ctx, 2, 2, w - 4, h - 4, 20); ctx.stroke();
    ctx.textBaseline = 'top'; ctx.fillStyle = '#e8eef3'; ctx.font = SDL.font(32, 700); ctx.fillText(SCR.title || '', 28, 22);
    if (SCR.badge) { ctx.font = SDL.font(22, 600); const bw = ctx.measureText(SCR.badge).width + 26; ctx.fillStyle = SCR.badgeColor || '#0d8578'; SDL.roundRect(ctx, w - bw - 24, 22, bw, 38, 19); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(SCR.badge, w - bw - 11, 29); }
    let y = 82;
    (SCR.lines || []).forEach((L) => {
      ctx.font = L.mono ? SDL.font(21, 400, 'mono') : SDL.font(L.big ? 28 : 23, L.b ? 700 : 400);
      if (L.bg) { ctx.fillStyle = L.bg; ctx.fillRect(20, y - 4, w - 40, L.mono ? 28 : 32); }
      ctx.fillStyle = L.c || '#d6e0e8'; ctx.fillText(L.t, 30 + (L.ind || 0) * 26, y); y += L.mono ? 28 : L.big ? 40 : 33;
    });
  }, -0.3, 1.72, -0.54);
  SDL.OBJ.screen = screen; SDL.tag(screen, 'screen');
  WS.screen = (s) => { Object.assign(SCR, s); screen.tex.redraw(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { screen.tex.redraw(); WS.cenShow({ rpm: 0, msg: 'Ready' }); });
  const cloud = group('vstore', -0.62, 1.38, 0.12);
  const rr = SDL.rng(11);
  WS.DOCS = [];
  const docMat = mat('#8aa0b3', { rough: 0.4 });
  for (let i = 0; i < 90; i++) {
    const p = V(SDL.gauss(rr) * 0.09, SDL.gauss(rr) * 0.07, SDL.gauss(rr) * 0.09);
    const m = sphere(0.006, '', p.x, p.y, p.z, cloud, { material: docMat, seg: 8, noShadow: true });
    WS.DOCS.push(m);
  }
  const qMat = mat('#f47230', { emissive: '#f47230', ei: 0.5 });
  const qDot = sphere(0.011, '', 0.05, 0.03, 0.04, cloud, { material: qMat, noShadow: true });
  const hitMat = mat('#00b894', { emissive: '#00b894', ei: 0.6 });
  const lineMat = new THREE.LineBasicMaterial({ color: 0x00b894 });
  const qLines = new THREE.Group(); cloud.add(qLines);
  cloud.visible = false;
  WS.cloud = (on, k = 0) => {
    cloud.visible = !!on;
    qLines.clear();
    WS.DOCS.forEach((m) => { m.material = docMat; });
    if (!on || !k) return;
    const sorted = WS.DOCS.map((m) => [m, m.position.distanceTo(qDot.position)]).sort((a, b) => a[1] - b[1]).slice(0, k);
    sorted.forEach(([m], i) => {
      if (i === 0) m.material = hitMat;
      qLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([qDot.position.clone(), m.position.clone()]), lineMat));
    });
  };
  SDL.tag(cloud, 'vstore');

  /* ---------- tubes ---------- */
  WS.tubes = [];
  for (let i = 0; i < 6; i++) WS.tubes.push(falcon('tube' + i, '#25b39b'));
  WS.tubeHome = (i) => BLK[[5, 6, 7, 8, 9, 0][i]];
  WS.BLK = BLK; WS.BATH = BATH_SLOTS; WS.FUNNEL = FUNNEL_POS;

  /* ---------- robot primitives ---------- */
  let held = null;
  WS.held = () => held;
  WS.gripTop = (t) => t.g.localToWorld(V(0, TUBE.h - 0.012, 0));
  WS.capTop = (t) => t.g.localToWorld(V(0, TUBE.h + 0.013, 0));
  WS.home = (id, ms = 1200) => arm.moveTo(HOME, ms, id, 'down', arm.q.roll);
  const grabPoint = (t) => (WS.tool === 'rg6' ? WS.gripTop(t) : WS.capTop(t));
  WS.pick = async (t, id, o = {}) => {
    const p = grabPoint(t);
    if (WS.tool === 'rg6') await WS.setJaw(0.06, 200, id);
    await arm.moveTo(p.clone().add(V(0, 0.1, 0)), o.ms || 1100, id, 'down');
    await arm.moveLine(p, 450, id, 'down');
    if (WS.tool === 'rg6') await WS.setJaw(TUBE.r * 2 + 0.003, 250, id); else await sleep(300, id);
    arm.hold(t.g); held = t;
    await arm.moveLine(p.clone().add(V(0, o.lift || 0.13, 0)), 500, id, 'down');
  };
  WS.place = async (t, at, id, o = {}) => {
    const off = (WS.tool === 'rg6' ? TUBE.h - 0.012 : TUBE.h + 0.013);
    const p = at.clone().add(V(0, off, 0));
    await arm.moveTo(p.clone().add(V(0, o.lift || 0.13, 0)), o.ms || 1100, id, 'down');
    await arm.moveLine(p, 450, id, 'down');
    arm.release(t.g, scene); held = null;
    t.g.rotation.set(0, 0, 0); t.g.position.copy(at);
    if (WS.tool === 'rg6') await WS.setJaw(0.06, 200, id); else await sleep(250, id);
    await arm.moveLine(p.clone().add(V(0, 0.1, 0)), 400, id, 'down');
  };
  WS.changeTool = async (to, id) => {
    if (WS.tool === to) return;
    const slot = rack.localToWorld(V(0, 0.36, 0.05));
    await arm.moveTo(slot.clone().add(V(0, 0.32, 0.1)), 1200, id, 'down');
    await arm.moveLine(slot.clone().add(V(0, 0.27, 0)), 500, id, 'down');
    await sleep(400, id);
    rg6.visible = to === 'rg6'; vgc.visible = to === 'vgc10';
    parkedRG6.visible = to !== 'rg6'; parkedVGC.visible = to !== 'vgc10';
    WS.tool = to;
    await sleep(300, id);
    await arm.moveLine(slot.clone().add(V(0, 0.32, 0.1)), 500, id, 'down');
  };
  WS.rotorPos = (i, rotY) => {
    const a = WS.HOLES[i] + (rotY != null ? rotY : rotor.rotation.y);
    return V(CEN.x + Math.cos(a) * ROTOR_R, ROTOR_Y - 0.09, CEN.z - Math.sin(a) * ROTOR_R);
  };
  WS.rotor = rotor;
  WS.spin = async (sec, rpmShow, id, finalAngle) => {
    WS.tubes.forEach((t) => { if (t.inRotor != null) rotor.attach(t.g); });
    const a0 = rotor.rotation.y, total = Math.PI * 2 * 9 + (finalAngle != null ? finalAngle : Math.random() * Math.PI * 2);
    WS.cenShow({ rpm: rpmShow, msg: `${Math.round(sec / 60)} min (加速)` });
    await tween(3200, id, (e) => { rotor.rotation.y = a0 + total * e; }, 'io');
    WS.tubes.forEach((t) => { if (t.inRotor != null) scene.attach(t.g); });
    WS.cenShow({ rpm: 0, msg: 'Mission Successful!' });
  };
  // camera view lines (perception)
  const viewLines = new THREE.Group(); scene.add(viewLines);
  const vMat = new THREE.LineBasicMaterial({ color: 0x0d8578 });
  WS.viewTo = (p, s = 0.06) => {
    viewLines.clear();
    if (!p) return;
    const c = webcam.localToWorld(V(0.062, 0, 0.09));
    const pts = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, b]) => p.clone().add(V(a, 0, b)));
    pts.forEach((q) => viewLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([c, q]), vMat)));
    viewLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...pts, pts[0]]), vMat));
  };
  WS.viewSide = (p) => {
    viewLines.clear();
    if (!p) return;
    const c = webcam.localToWorld(V(0.062, 0, 0.09));
    const pts = [[-0.03, 0], [0.03, 0], [0.03, 0.14], [-0.03, 0.14]].map(([a, b]) => p.clone().add(V(a * 0.8, b, a * 0.6)));
    pts.forEach((q) => viewLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([c, q]), vMat)));
    viewLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...pts, pts[0]]), vMat));
  };
  // 3D tags H1/F1… over the rotor after detection
  const rotorTags = [];
  WS.rotorLabels = (list) => {
    rotorTags.forEach((L) => SDL.removeLabel(L)); rotorTags.length = 0;
    (list || []).forEach((it) => rotorTags.push(SDL.label('rtag', it.t, it.p, [0, 0.03, 0], { keep: true })));
  };
  WS.cenCenter = () => V(CEN.x, ROTOR_Y, CEN.z);
  WS.flow = (() => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 1, 8), mat('#bfe3ff', { opacity: 0.8, unique: true }));
    m.visible = false; scene.add(m);
    return (a, b, color) => {
      if (!a) { m.visible = false; return; }
      m.visible = true; if (color) m.material.color.set(color);
      m.position.copy(a.clone().add(b).multiplyScalar(0.5)); m.scale.set(1, a.distanceTo(b), 1);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    };
  })();

  /* ---------- reset ---------- */
  WS.reset = (o = {}) => {
    if (held) { arm.release(held.g, scene); held = null; }
    rotor.rotation.y = 0; setLid(1); WS.sonic(false); WS.flow(null); WS.viewTo(null); WS.rotorLabels(null);
    carriage.position.x = LA_HOME; setHead(WS.HEAD.UP); tipHead.rotation.y = 0;
    rg6.visible = true; vgc.visible = false; parkedRG6.visible = false; parkedVGC.visible = true; WS.tool = 'rg6';
    WS.cloud(false);
    const n = o.n != null ? o.n : 6;
    WS.tubes.forEach((t, i) => {
      t.inRotor = null; t.inner.rotation.y = 0;
      t.g.visible = i < n; t.g.rotation.set(0, 0, 0); t.g.position.copy(WS.tubeHome(i));
      t.capM.color.set(o.cap || '#25b39b');
      t.set({ vol: o.vol != null ? o.vol : 12, pellet: o.pellet || 0, color: o.color || '#e98a2b', pelColor: o.pelColor || '#a8431a', opacity: o.opacity != null ? o.opacity : 0.78 });
    });
    WS.cenShow({ rpm: 0, msg: 'Ready' });
    arm.q.roll = 0; arm.pose(HOME, 'down');
    rgF.forEach((f) => { f.position.x = f.userData.s * (0.06 / 2 + 0.006); }); jaw = 0.06;
  };

  /* ---------- labels & info cards ---------- */
  SDL.label('robot', 'Doosan M0609（6 軸）', arm.shG, [0, 0.14, 0]);
  SDL.label('changer', '工具交換器 WINGMAN', changer, [0, 0.06, 0.1]);
  SDL.label('webcam', '網路攝影機 BRIO', webcam, [0.06, 0.06, 0.07]);
  SDL.label('rack', '備用夾爪架', rack, [0, 0.5, 0]);
  SDL.label('centrifuge', '離心機 Combi R515', cen, [0, 0.4, 0.2]);
  SDL.label('rotor', '轉子＋色貼紙', rotor, [0, 0.06, 0]);
  SDL.label('doorAct', '門用線性致動器', act, [CEN.x, 1.9, -0.5]);
  SDL.label('deskla', '橫移滑軌（DeskLA）', rail, [-0.47, 0.08, 0]);
  SDL.label('dispenser', '多頭分注器', disp, [0, 0.58, 0]);
  SDL.label('pumps', '注射泵／NEXT 泵', pumps, [0.15, 0.36, 0]);
  SDL.label('bath', '超音波槽', bath, [0, 0.27, 0]);
  SDL.label('holderBlack', 'Falcon 管架', blackH, [0, 0.14, 0]);
  SDL.label('holderOrange', '小瓶架', orangeH, [0, 0.1, 0]);
  SDL.label('funnel', '對正漏斗', funnel, [0, 0.14, 0]);
  SDL.label('capper', '旋蓋機', capper, [0, 0.26, 0]);
  SDL.label('screen', 'LLM 畫面（示意）', screen, [0, 0.29, 0]);
  SDL.label('vstore', '向量資料庫（示意）', cloud, [0, 0.17, 0]);

  Object.assign(SDL.INFO, {
    robot: { n: 'Doosan Robotics M0609', k: '6 軸協作手臂 · Fig. S1–S2', specs: [['控制', 'Doosan ROS（DRCF）'], ['工具', 'WINGMAN 交換器 + RG6 / VGC10'], ['相機', 'Logitech BRIO 4K（手腕）']], d: '<p>6 軸提高自由度、能做更多種任務；工具交換器讓它自己換夾爪。程式中常數 <code>ROBOT_MODEL = "m0609"</code>。</p><p class="legend-mini">3D 的連桿長度近似規格；姿勢由簡化 IK 算出，不是實際座標。</p>', ref: '§2.1、Fig. S1–S2' },
    changer: { n: 'TripleA Robotics WINGMAN 工具交換器', k: 'Fig. S2b', d: '<p>在 2 指夾爪 RG6 與真空夾爪 VGC10 之間自動切換。程式 <code>changetheGripper()</code>：放下目前的夾爪 → 接上另一個，各移動點之間停 1–3 秒。</p>', ref: 'Fig. S2' },
    webcam: { n: 'Logitech BRIO 4K 網路攝影機', k: '裝在手臂上 · Fig. S2b', d: '<p>即時視覺辨識：手臂移到固定的觀察姿勢（例如轉子正前方 <code>rotor_front</code>）拍照，因此每張影像外觀相近。</p>', ref: '§2.1–2.3' },
    rg6: { n: 'OnRobot RG6（2 指夾爪）', k: 'Fig. S2a', d: '<p>夾 Falcon 管側面：放進離心機、放到滑軌、放進超音波槽。</p>' },
    vgc10: { n: 'OnRobot VGC10（真空夾爪）', k: 'Fig. S2a', d: '<p>離心後管子深陷轉子孔中，改用真空從蓋子上方吸起；先放進綠色漏斗對正，再吸起放回管架（程式 <code>pick_falcon_from_centri</code>）。</p>' },
    rack: { n: '備用夾爪架', k: '示意', d: '<p>不用的夾爪停放處（位置示意）。</p>' },
    centrifuge: { n: 'Hanil Scientific Combi R515', k: '一般桌上型離心機 · Fig. S5', d: '<p>不支援外部通訊 → 用 <b>Arduino + 繼電器</b>做序列埠控制；門用牆上的線性致動器＋3D 列印零件開關。程式：<code>Centri_LA.LA_OPEN/LA_CLOSE</code>、<code>CentrifugeManager.CentriStart(set_time)</code>。</p>', ref: '§2.1、Fig. S5' },
    rotor: { n: '轉子與色貼紙', k: '§2.2 · Fig. S12', d: '<p>每次離心停下的角度都不同，而且轉子左右對稱 → 分不出哪支管是哪支。內側貼<b>紅、藍、黃</b>三色貼紙，選和管蓋顏色不衝突的一色當參考，依角度順時針排序取放順序。</p><p class="legend-mini">貼紙位置依 Fig. S12 估計。</p>' },
    doorAct: { n: '離心機門的線性致動器', k: 'Fig. S5b–e', d: '<p>壁掛式線性致動器＋3D 列印支架、連接件、後支架，推拉離心機的門。</p>' },
    deskla: { n: '橫移線性致動器（DeskLA）', k: 'Fig. S4', d: '<p>把容器橫向送到手臂搆不到的分注站；容器座保持容器穩定，同時讓相機看得到。程式：<code>DeskLA_To_Washing()</code>、<code>DeskLA_To_HOME()</code>。</p>' },
    dispenser: { n: '多頭分注器', k: 'Fig. S3', specs: [['垂直行程', '350 mm'], ['旋轉', 'MG996R 伺服'], ['針頭', '中央 1 支（抽上清液）+ 周圍 4 支（注溶劑）']], d: '<p>注射泵（Cavro XCalibur）精準注入／抽出溶劑；液體泵（NEXT）抽上清液。最多 5 個針頭，對準錐形管內；每次用完以乙醇沖洗避免交叉污染。用泵抽上清液比手動倒掉更不易損失沉澱。</p>', ref: '§2.1、Fig. S3' },
    pumps: { n: '注射泵與液體泵', k: 'Cavro XCalibur ×3、NEXT 泵', d: '<p>程式的設定：Ethanol → 位址 1、Acetone → 2、H₂O → 5。每次最多 5000 µL（大於就分次），流速 40000。抽上清液：<code>Filling(target_time=40, target_volume=60)</code>。</p><p class="legend-mini">論文寫 NEXT 50FJ；程式類別名稱是 <code>Next3000FJ</code>。</p>', ref: 'Fig. S3、washingModule' },
    bath: { n: 'BANDELIN SONOREX DIGITEC（510）', k: '超音波槽 · Fig. S6', d: '<p>加溶劑後打散沉澱、幫助溶出殘留雜質。槽內 3D 列印架可同時放 6 個樣品，確保超音波均勻傳遞。程式：<code>SonorexDigitec.operate(set_time)</code>。</p>' },
    holderBlack: { n: 'Falcon 管儲存架（黑）', k: 'Fig. S7', d: '<p>固定排列存放 Falcon 管。</p>' },
    holderOrange: { n: '小瓶架（橘）', k: 'Fig. S7', d: '<p>放合成好的樣品小瓶。</p>' },
    funnel: { n: '對正漏斗（綠）', k: 'Fig. S7', d: '<p>離心後用 VGC10 吸起的管子先放進漏斗對正，再精準地吸起。</p>' },
    capper: { n: '旋蓋機', k: 'Fig. S8', d: '<p>藍色夾頭固定容器，黑色本體旋轉開關蓋；綠色板暫放蓋子。程式有 <code>CappingProtocol()</code>，但主流程腳本沒有呼叫。</p>' },
    screen: { n: 'LLM 畫面（示意）', k: '不是論文介面', d: '<p>顯示 RAG 流程、配方 JSON 與失敗回饋。</p>' },
    vstore: { n: '向量資料庫（示意）', k: 'OpenAI vector store', d: '<p>每個點代表一段文獻的嵌入向量；橘點是查詢，綠點是 cosine 相似度最高的那一段。點的位置是示意。</p>' },
    table: { n: '光學平台', k: '示意', d: '<p>器材位置依 SI 照片估計，非實測。</p>' },
  });
  WS.tubes.forEach((t) => { SDL.INFO[t.id] = { n: '50 mL Falcon 錐形管', k: '樣品容器', d: '<p>管蓋顏色要避開參考貼紙的顏色（YOLACT 訓練時把管蓋改成紅、紫色做資料增強）。</p>' }; });
  SDL.onPick(SDL.pick);
  WS.reset();
})();
