/* robinhood-scene.js — the RobInHood fume hood in 3D: hood, 15 devices, vials, robot motions.
   All coordinates are in the robot frame (x = towards the viewer, y = right, z = up, metres), taken from the
   waypoints in the authors' code where they exist. Shapes and sizes of the devices are estimated from Fig. 1. */
(function () {
  'use strict';
  const SDL = window.SDL, PI = Math.PI;
  const H = 0.95;                                    // height of the robot base above the room floor
  const REACH = 0.08;                                // finger tips reach out this far from the tool centre point (estimate: with less, the wrist would touch the vial racks at the decapper)
  const C = { cream: '#efe5cd', white: '#f1f1ec', navy: '#16263c', alu: '#b7bdc2', blue: '#2350c9', red: '#c32a3c', black: '#1d2023', grey: '#8b9298', steel: '#d5d9dc' };

  SDL.initStage({ cam: [0.55, 1.95, 2.35], target: [0, 1.35, 0] });
  SDL.scene.traverse((o) => { if (o.isLight) o.intensity *= 0.76; }); // mostly white equipment: keep the shading readable
  const hood = SDL.group('hood', 0, H, 0);
  // robot (x, y, z) -> three.js (y, z, x)
  const box = (dx, dy, dz, color, x, y, z, parent = hood, o) => SDL.box(dy, dz, dx, color, y, z, x, parent, o);
  const rod = (r1, r2, h, color, x, y, z, parent = hood, o) => SDL.cyl(r1, r2, h, color, y, z, x, parent, o);
  const grp = (id, x, y, z, parent = hood) => SDL.group(id, y, z, x, parent);
  const world = (x, y, z) => SDL.V(y, z + H, x);
  const tube = (pts, r, color, parent = hood, o) => {
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => SDL.V(y, z, x))), 28, r, 6), SDL.mat(color, o));
    m.castShadow = true; m.userData.noHL = true; parent.add(m); return m;
  };
  const obst = [];                                   // [x0, x1, y0, y1, z0, z1, name]: fixed boxes used by the clipping audit
  const solid = (name, dx, dy, dz, x, y, z) => obst.push([x - dx / 2, x + dx / 2, y - dy / 2, y + dy / 2, z - dz / 2, z + dz / 2, name]);
  const sbox = (name, dx, dy, dz, color, x, y, z, parent, o) => { solid(name, dx, dy, dz, x, y, z); return box(dx, dy, dz, color, x, y, z, parent, o); };

  /* ---------------- hood ---------------- */
  const FLOOR = -0.045, BACK = -0.225, FRONT = 0.29, SIDE = 0.9, TOP = 1.12;
  const cab = grp('cabinet', 0, 0, 0);
  box(0.56, 1.9, 0.06, '#dfe3e6', 0.04, 0, FLOOR - 0.03, cab);
  box(0.5, 1.84, 0.84, '#c9d0d6', 0.04, 0, FLOOR - 0.48, cab);
  [-0.46, 0.46].forEach((y) => { box(0.01, 0.88, 0.74, '#dbe0e4', FRONT + 0.005, y, FLOOR - 0.47, cab); box(0.02, 0.12, 0.014, C.grey, FRONT + 0.018, y, FLOOR - 0.16, cab); });
  sbox('back', 0.02, 1.84, TOP - FLOOR, '#f3eedf', BACK - 0.01, 0, (TOP + FLOOR) / 2, cab);
  [-1, 1].forEach((k) => box(0.5, 0.02, TOP - FLOOR, '#e9e6da', 0.04, k * (SIDE + 0.01), (TOP + FLOOR) / 2, cab, { material: SDL.glass('#dfe6e6', 0.2), noShadow: true }));
  box(0.03, 1.9, 0.09, '#c9d0d6', FRONT, 0, TOP + 0.02, cab);
  [-1, 1].forEach((k) => box(0.03, 0.04, TOP - FLOOR, '#c9d0d6', FRONT, k * (SIDE + 0.02), (TOP + FLOOR) / 2, cab));
  rod(0.11, 0.11, 0.3, C.alu, -0.1, 0, TOP + 0.15, cab, { noShadow: true });
  box(0.5, 1.84, 0.02, '#d7dcdf', 0.04, 0, TOP, cab, { material: SDL.glass('#dfe6e6', 0.25), noShadow: true });
  // sliding glass doors with round handles, pushed to the sides
  const sash = grp('sash', 0, 0, 0);
  [-0.68, 0.68].forEach((y) => {
    box(0.008, 0.42, TOP - FLOOR - 0.06, '#cfe0ea', FRONT - 0.02, y, (TOP + FLOOR) / 2, sash, { material: SDL.glass('#a9cbe0', 0.09), noShadow: true });
    SDL.torus(0.028, 0.005, '#8d979e', y + Math.sign(y) * 0.16, 0.45, FRONT - 0.012, sash);
  });
  // extraction: small arrows that drift in through the opening and up the duct
  const air = grp('air', 0, 0, 0); air.visible = false;
  const puffs = Array.from({ length: 42 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.045, 8), SDL.mat('#4aa3df', { opacity: 0.75 }));
    m.userData = { y: ((i % 7) - 3) * 0.2, z: 0.12 + Math.floor(i / 7) * 0.15, t: (i * 0.37) % 1 }; air.add(m); return m;
  });
  SDL.onTick((dt) => {
    if (!air.visible) return;
    puffs.forEach((m) => {
      const u = m.userData; u.t = (u.t + dt * 0.28) % 1;
      const a = Math.min(1, u.t / 0.55), b = Math.max(0, (u.t - 0.55) / 0.45);
      const p = [0.5 - 0.62 * a, u.y * (1 - b * 0.9), u.z + (TOP - u.z) * b];
      m.position.set(p[1], p[2], p[0]); m.rotation.x = b > 0 ? 0 : -PI / 2; m.scale.setScalar(0.4 + 0.6 * Math.sin(PI * u.t));
    });
  });

  /* ---------------- vials ---------------- */
  // Origin = where the fingers hold it (neck). 20 mL scintillation vial, about 28 x 61 mm.
  const V_R = 0.0135, V_BOT = -0.045, LIQ_MAX = 0.04;
  function makeVial(id) {
    const g = new THREE.Group(); hood.add(g);
    rod(V_R, V_R, 0.043, '#fff', 0, 0, V_BOT + 0.0215, g, { material: SDL.glass('#d8e8f0', 0.34) });
    rod(0.0095, V_R, 0.006, '#fff', 0, 0, 0.001, g, { material: SDL.glass('#d8e8f0', 0.34) });
    const liq = rod(V_R - 0.0012, V_R - 0.0012, 1, '#fff', 0, 0, 0, g, { unique: true, opacity: 0.8, rough: 0.2, noShadow: true });
    const sol = rod(V_R - 0.0015, V_R - 0.0015, 1, '#fff', 0, 0, 0, g, { unique: true, rough: 0.95, noShadow: true });
    const cap = rod(0.0115, 0.0115, 0.013, '#fafafa', 0, 0, 0.0105, g);
    const bar = rod(0.0028, 0.0028, 0.013, '#fdfdfd', 0, 0, V_BOT + 0.004, g, { rz: PI / 2 });
    const v = { g, liq, sol, cap, bar, id, vol: 0 };
    v.set = (o) => {
      if (o.vol != null) { v.vol = o.vol; const h = Math.max(0.0001, LIQ_MAX * o.vol / 20); liq.scale.y = h; liq.position.y = V_BOT + 0.001 + h / 2; liq.visible = o.vol > 0.05; }
      if (o.color) { liq.material.color.set(o.color); }
      if (o.opacity != null) liq.material.opacity = o.opacity;
      if (o.solid != null) { const h = Math.max(0.0001, o.solid); sol.scale.y = h; sol.position.y = V_BOT + 0.001 + h / 2; sol.visible = o.solid > 0; }
      if (o.powder) sol.material.color.set(o.powder);
      if (o.cap != null) cap.visible = o.cap;
      if (o.bar != null) bar.visible = o.bar;
      return v;
    };
    SDL.tag(g, 'vial');
    return v;
  }
  const vials = Array.from({ length: 16 }, (_, i) => makeVial(i + 1));

  /* ---------------- robot ---------------- */
  const base = new THREE.Group(); base.name = 'robot'; hood.add(base); SDL.OBJ.robot = base;
  base.matrixAutoUpdate = false;
  base.matrix.set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
  const rob = new Panda.Arm(base);
  box(0.36, 0.34, 0.03, '#eef0f2', 0, 0, -0.03, hood);
  SDL.tag(base, 'robot');

  /* ---------------- 6 vial racks (back wall) ---------------- */
  // tool-point y of vials 1-8 (front row) and 9-16 (rear row), from the code
  const RY = [-0.151, -0.203, -0.251, -0.302, -0.351, -0.403, -0.453, -0.503];
  const rackTcp = (n) => (n <= 8 ? [-0.075, RY[n - 1], 0.444] : [-0.115, RY[n - 9], 0.517]);
  const rack = grp('rack', 0, 0, 0);
  [-0.227, -0.428].forEach((y) => {
    sbox('rack', 0.045, 0.194, 0.022, C.cream, -0.1995, y, 0.459, rack);
    sbox('rack', 0.034, 0.194, 0.03, C.cream, -0.155, y, 0.3825, rack);
    box(0.034, 0.194, 0.02, C.cream, -0.155, y, 0.4075, rack, { opacity: 0.55 });
    box(0.006, 0.194, 0.12, C.cream, -0.22, y, 0.42, rack);
    [-0.085, 0, 0.085].forEach((d) => box(0.045, 0.004, 0.08, C.cream, -0.196, y + d, 0.41, rack));
  });
  SDL.tag(rack, 'rack');

  /* ---------------- 1-4 liquid side (left) ---------------- */
  function bottle(x, y, z, k, color, vol, parent) { // k = size, k = 1: 250 mL
    const g = grp(null, x, y, z, parent), r = 0.034 * k, h = 0.09 * k;
    rod(r, r, h, '#fff', 0, 0, h / 2, g, { material: SDL.glass('#dbe9f0', 0.36) });
    rod(0.017 * k, r, 0.022 * k, '#fff', 0, 0, h + 0.011 * k, g, { material: SDL.glass('#dbe9f0', 0.36) });
    const liq = rod(r - 0.002, r - 0.002, h * vol, '#fff', 0, 0, h * vol / 2 + 0.002, g, { material: SDL.mat(color, { opacity: 0.7, rough: 0.2 }), noShadow: true });
    rod(0.021 * k, 0.021 * k, 0.022 * k, C.blue, 0, 0, h + 0.032 * k, g);
    rod(0.0065, 0.0065, 0.018, C.red, 0, -0.009 * k, h + 0.05 * k, g);
    rod(0.0065, 0.0065, 0.018, C.blue, 0, 0.009 * k, h + 0.05 * k, g);
    rod(0.012, 0.012, 0.004, '#fff', 0, -0.009 * k, h + 0.075 * k, g);
    g.userData.liq = liq;
    return g;
  }
  const frameL = grp('frameL', 0, 0, 0);
  const post = (x, y, z0, z1, parent, color = C.navy) => sbox('post', 0.03, 0.03, z1 - z0, color, x, y, (z0 + z1) / 2, parent);
  [0.22, -0.17].forEach((x) => { post(x, -0.63, FLOOR, 0.72, frameL); post(x, -0.86, FLOOR, 0.72, frameL); });
  sbox('shelf', 0.46, 0.27, 0.02, C.navy, 0.025, -0.745, 0.72, frameL);
  sbox('shelf', 0.42, 0.24, 0.015, C.navy, 0.025, -0.755, 0.33, frameL);
  sbox('shelf', 0.42, 0.24, 0.015, C.alu, 0.025, -0.755, 0.14, frameL);
  const reagents = grp('reagents', 0, 0, 0);
  const SOLV = ['#e9f3f8', '#f2efcf', '#ef8a3c', '#7d4fc0', '#e2566b', '#f3b233', '#e9f3f8'];
  [[0.18, -0.68], [0.08, -0.68], [-0.02, -0.68], [-0.12, -0.68], [0.13, -0.8], [0.02, -0.8], [-0.09, -0.8]].forEach(([x, y], i) => bottle(x, y, 0.735, 1.15, SOLV[i], 0.75, reagents));
  [[0.13, -0.655], [0.03, -0.655], [-0.07, -0.655]].forEach(([x, y]) => box(0.09, 0.035, 0.05, C.white, x, y + 0.03, 0.755, reagents));
  [[-0.04, -0.72], [-0.13, -0.72]].forEach(([x, y]) => bottle(x, y, 0.34, 0.95, '#e9f3f8', 0.6, reagents));
  SDL.tag(reagents, 'reagents');
  const pumps = grp('pumps', 0, 0, 0);
  const plungers = [[0.42, '#a7adb3', 'Tecan'], [0.23, C.black, 'TriContinent']].map(([z, color]) => {
    box(0.13, 0.12, 0.155, color, 0.14, -0.72, z, pumps);
    rod(0.009, 0.009, 0.07, '#fff', 0.216, -0.69, z + 0.02, pumps, { material: SDL.glass('#dcebf2', 0.45) });
    box(0.02, 0.03, 0.02, C.steel, 0.216, -0.69, z + 0.065, pumps);
    const p = rod(0.0075, 0.0075, 0.06, '#5b636a', 0.216, -0.69, z - 0.045, pumps);
    p.userData.z0 = z - 0.045; return p;
  });
  SDL.tag(pumps, 'pumps');
  // stir-bar carousel above the vial holder, black hose down to the vial
  const stirrer = grp('stirbar', 0.1, -0.63, 0.6);
  box(0.09, 0.09, 0.06, C.black, 0.03, -0.03, 0.06, stirrer);
  box(0.05, 0.05, 0.02, C.black, 0, 0, 0.03, stirrer);
  const wheel = grp(null, 0, 0, 0, stirrer);
  rod(0.052, 0.052, 0.018, C.white, 0, 0, 0, wheel);
  for (let i = 0; i < 12; i++) { const a = i * PI / 6; rod(0.0055, 0.0055, 0.019, '#cfc9b8', Math.cos(a) * 0.041, Math.sin(a) * 0.041, 0.001, wheel); }
  tube([[0.06, -0.61, 0.585], [0.055, -0.6, 0.53], [0.062, -0.57, 0.48], [0.062, -0.549, 0.446]], 0.0075, C.black);
  SDL.tag(stirrer, 'stirbar');
  // actuated holder: vial seat + 40 mL waste vial slide under a fixed needle
  const HOLD = [0.0212, -0.4653, 0.394], NEEDLE_X = 0.071, HY = HOLD[1] - REACH;
  const holder = grp('holder', 0, 0, 0);
  box(0.11, 0.05, 0.008, C.white, 0.046, HY, 0.366, holder);
  rod(0.0175, 0.0165, 0.03, C.white, 0.0212, HY, 0.349, holder, { open: true, side: THREE.DoubleSide });
  rod(0.0135, 0.0135, 0.09, '#fff', NEEDLE_X, HY, 0.335, holder, { material: SDL.glass('#d8e8f0', 0.4) });
  const wasteLiq = rod(0.0122, 0.0122, 0.03, '#c9b26a', NEEDLE_X, HY, 0.306, holder, { opacity: 0.7, noShadow: true });
  const bench = grp('bench4', 0, 0, 0);
  sbox('holderBack', 0.16, 0.02, 0.08, C.white, 0.05, -0.622, 0.39, bench);
  box(0.02, 0.06, 0.02, C.alu, 0.046, -0.6, 0.35, bench);
  box(0.17, 0.12, 0.004, '#fff', 0.05, HY, 0.225, bench, { material: SDL.glass('#eef2f2', 0.5) });
  [[0.17, 0.004, 0, -0.06], [0.17, 0.004, 0, 0.06], [0.004, 0.12, 0.085, 0], [0.004, 0.12, -0.085, 0]].forEach(([a, b, x, y]) => box(a, b, 0.08, '#fff', 0.05 + x, HY + y, 0.265, bench, { material: SDL.glass('#eef2f2', 0.45) }));
  box(0.02, 0.08, 0.012, C.alu, NEEDLE_X, HY - 0.03, 0.455, bench);
  rod(0.003, 0.003, 0.025, C.steel, NEEDLE_X + 0.005, HY, 0.45, bench);
  rod(0.0011, 0.0011, 0.035, C.steel, NEEDLE_X + 0.005, HY, 0.425, bench);
  SDL.tag(holder, 'holder'); SDL.tag(bench, 'holder');
  // PTFE lines: bottles -> pumps -> needle
  [[0.18, -0.68, 0.9], [0.08, -0.68, 0.9], [-0.02, -0.68, 0.9]].forEach(([x, y, z], i) => tube([[x, y, z], [0.26, y + 0.02, 0.86], [0.262, -0.62 - i * 0.02, 0.62], [0.24, -0.69, 0.5 - (i === 2 ? 0.19 : 0)], [0.216, -0.69, 0.49 - (i === 2 ? 0.19 : 0)]], 0.0016, '#f7f9fa'));
  tube([[0.216, -0.69, 0.49], [0.23, -0.62, 0.55], [0.14, -0.56, 0.52], [NEEDLE_X, HY, 0.462]], 0.0016, '#f7f9fa');
  tube([[0.216, -0.69, 0.3], [0.25, -0.61, 0.38], [0.16, -0.555, 0.5], [NEEDLE_X, HY, 0.462]], 0.0016, '#f7f9fa');
  const drip = rod(0.0012, 0.0012, 0.03, '#7ec3e8', NEEDLE_X, HY, 0.392, hood, { unique: true, opacity: 0.9, noShadow: true }); drip.visible = false;

  /* ---------------- 5 capper / decapper ---------------- */
  // the carriage carries the vial along a slanted rubber rail; friction turns the cap
  const CAP_IN = [0.1923, -0.4174, 0.125], CAP_OUT = [-0.0923, -0.4074, 0.145];
  const capper = grp('capper', 0, 0, 0);
  [-0.4, -0.58].forEach((y) => box(0.44, 0.02, 0.02, C.alu, 0.05, y, 0.0, capper));
  [0.26, -0.16].forEach((x) => { box(0.02, 0.2, 0.02, C.alu, x, -0.49, 0, capper); [-0.4, -0.58].forEach((y) => box(0.02, 0.02, 0.05, C.alu, x, y, -0.022, capper)); });
  [0.1, -0.05].forEach((x) => box(0.02, 0.02, 0.1, C.alu, x, -0.57, 0.06, capper));
  const rail = grp(null, 0.02, CAP_IN[1] - REACH - 0.0225, 0.13, capper);
  box(0.22, 0.008, 0.02, C.alu, 0, -0.012, 0, rail); box(0.22, 0.007, 0.012, C.black, 0, -0.0045, 0, rail); rail.rotation.x = 0.045;
  box(0.02, 0.05, 0.02, C.alu, 0.1, -0.545, 0.115, capper); box(0.02, 0.05, 0.02, C.alu, -0.05, -0.545, 0.115, capper);
  rod(0.02, 0.02, 0.07, C.steel, -0.1, -0.56, 0.03, capper, { rx: PI / 2 });
  const mag = grp(null, CAP_OUT[0], CAP_IN[1] - REACH - 0.016, 0.153, capper); // slanted magazine that hands out fresh caps
  const slope = new THREE.Group(); slope.rotation.z = -0.75; mag.add(slope);
  SDL.box(0.12, 0.004, 0.034, C.alu, -0.068, -0.006, 0, slope); [-1, 1].forEach((k) => SDL.box(0.12, 0.018, 0.003, C.alu, -0.068, 0.003, k * 0.0155, slope));
  for (let i = 0; i < 4; i++) SDL.cyl(0.0115, 0.0115, 0.012, '#fafafa', -0.022 - i * 0.027, 0.003, 0, slope);
  box(0.02, 0.02, 0.13, C.alu, CAP_OUT[0], -0.585, 0.1, capper);
  const carriage = grp(null, 0, 0, 0, capper);   // x offset 0 = loading position
  box(0.09, 0.075, 0.018, C.white, CAP_IN[0], CAP_IN[1] - REACH, 0.022, carriage);
  rod(0.02, 0.02, 0.05, C.white, CAP_IN[0], CAP_IN[1] - REACH, 0.05, carriage, { open: true, side: THREE.DoubleSide });
  rod(0.0165, 0.0165, 0.052, C.black, CAP_IN[0], CAP_IN[1] - REACH, 0.05, carriage, { open: true, side: THREE.DoubleSide });
  SDL.tag(capper, 'capper');

  /* ---------------- 7 lightbox ---------------- */
  const LB = [0.1342, -0.2603, 0.2233];
  const light = grp('lightbox', 0, 0, 0);
  const lbx = LB[0] + REACH, lby = LB[1];
  sbox('lightbox', 0.15, 0.13, 0.004, C.alu, lbx, lby, FLOOR + 0.012, light);
  [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => box(0.012, 0.012, 0.19, C.alu, lbx + a * 0.069, lby + b * 0.059, 0.05, light));
  box(0.004, 0.12, 0.17, '#23405f', lbx + 0.066, lby, 0.045, light);
  for (let i = 0; i < 6; i++) box(0.012, 0.02, 0.018, '#2d6fc4', lbx + 0.074, lby - 0.025, -0.02 + i * 0.026, light);
  [-1, 1].forEach((k) => box(0.13, 0.003, 0.17, C.black, lbx, lby + k * 0.062, 0.045, light));
  const camEye = grp(null, lbx - 0.055, lby, 0.105, light); // fish-eye camera about 4 cm from the vial
  box(0.012, 0.03, 0.03, C.black, 0, 0, 0, camEye); rod(0.008, 0.008, 0.012, '#30343a', 0.011, 0, 0, camEye, { rx: PI / 2 });
  const led = box(0.09, 0.09, 0.004, '#f7f4dc', lbx, lby, FLOOR + 0.018, light, { unique: true, noShadow: true });
  // open: lid folds up and the actuator lifts the vial seat to the top; closed: seat 10 cm lower, lid flat
  const lift = grp(null, 0, 0, 0, light), DROP = 0.1;
  rod(0.0165, 0.0165, 0.02, C.black, lbx, lby, 0.186, lift, { open: true, side: THREE.DoubleSide });
  rod(0.0165, 0.0165, 0.003, C.black, lbx, lby, 0.1755, lift);
  box(0.02, 0.05, 0.004, C.steel, lbx, lby + 0.03, 0.174, lift);
  rod(0.004, 0.004, 0.12, C.steel, lbx, lby + 0.05, 0.115, lift);
  const lid = grp(null, lbx + 0.075, lby, 0.147, light);
  box(0.15, 0.13, 0.006, C.black, -0.075, 0, 0, lid);
  function setBox(o) { lift.position.y = -DROP * (1 - o); lid.rotation.x = 2 * o; }
  SDL.tag(light, 'lightbox');

  /* ---------------- 9 Quantos cartridges, 10 filter cartridge ---------------- */
  const CART = Array.from({ length: 10 }, (_, i) => (i < 5 ? [-0.06, 0.1895, [0.693, 0.621, 0.55, 0.479, 0.407][i]] : [-0.06, 0.234, [0.694, 0.622, 0.551, 0.48, 0.408][i - 5]]));
  const shelf = grp('cartridges', 0, 0, 0);
  sbox('profile', 0.03, 0.11, 0.86, C.navy, -0.205, 0.212, 0.38, shelf);
  sbox('profile', 0.012, 0.13, 0.08, '#1d3f73', -0.18, 0.212, 0.33, shelf);
  sbox('profile', 0.03, 0.05, 0.5, C.navy, -0.205, 0.31, 0.2, shelf);
  sbox('profile', 0.025, 0.4, 0.03, C.navy, -0.21, -0.02, 0.34, shelf);
  const carts = CART.map(([x, y, z], i) => {
    const g = new THREE.Group(); hood.add(g);
    box(0.022, 0.024, 0.034, '#26418f', 0, 0, 0.004, g); rod(0.0085, 0.0085, 0.02, '#e9e4d4', 0, 0, -0.022, g);
    box(0.012, 0.016, 0.018, '#d6dadd', 0, 0, 0.03, g);
    box(0.05, 0.03, 0.003, C.black, -0.165, y, z - 0.0145, shelf);
    SDL.tag(g, 'cartridges');
    return { g, tcp: [x, y, z] };
  });
  SDL.tag(shelf, 'cartridges');
  const FC = [-0.042, 0.376, 0.526];
  const fstore = grp('fstore', 0, 0, 0);
  sbox('fstore', 0.09, 0.09, 0.012, C.cream, -0.165, 0.376, 0.488, fstore); box(0.012, 0.045, 0.07, C.cream, -0.21, 0.33, 0.51, fstore);
  SDL.tag(fstore, 'fstore');
  const filt = new THREE.Group(); hood.add(filt);    // filter cartridge (origin = grip point)
  rod(0.024, 0.024, 0.034, C.white, 0, 0, 0.004, filt, { open: true, side: THREE.DoubleSide });
  rod(0.031, 0.031, 0.014, C.black, 0, 0, -0.02, filt);
  const paper = rod(0.0225, 0.0225, 0.003, '#ffffff', 0, 0, -0.011, filt, { unique: true, noShadow: true });
  const cake = rod(0.019, 0.021, 0.004, '#fff', 0, 0, -0.0075, filt, { unique: true, rough: 0.95, noShadow: true }); cake.visible = false;
  SDL.tag(filt, 'fstore');

  /* ---------------- 11 hotplate + aluminium block ---------------- */
  const IKA = [[0.148, 0.344], [0.193, 0.359], [0.238, 0.34], [0.146, 0.31], [0.193, 0.3255], [0.235, 0.3065], [0.145, 0.278], [0.191, 0.292], [0.235, 0.273], [0.189, 0.2585]];
  const ikaTcp = (n) => [IKA[n - 1][0], IKA[n - 1][1], 0.108];
  const IKY = 0.308 + REACH, ika = grp('ika', 0, 0, 0);
  sbox('ika', 0.17, 0.17, 0.05, C.black, 0.195, IKY, -0.015, ika);
  box(0.004, 0.11, 0.028, '#2d6f9a', 0.282, IKY, -0.015, ika);
  rod(0.076, 0.076, 0.014, C.steel, 0.191, IKY, 0.017, ika);
  const block = grp(null, 0.191, IKY, 0, ika);
  const blockMat = SDL.mat('#c3c8cc', { unique: true, metal: 0.45, rough: 0.35 });
  { // round plate with ten real holes
    const s = new THREE.Shape(); s.absarc(0, 0, 0.078, 0, 2 * PI);
    IKA.forEach(([x, y]) => { const h = new THREE.Path(); h.absarc(y + REACH - IKY, x - 0.191, 0.0152, 0, 2 * PI, true); s.holes.push(h); });
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.034, bevelEnabled: false, curveSegments: 24 }), blockMat);
    m.rotation.x = PI / 2; m.position.y = 0.058; m.castShadow = m.receiveShadow = true; block.add(m);
    rod(0.076, 0.076, 0.002, '#9aa1a6', 0, 0, 0.026, block);
  }
  solid('ikablock', 0.13, 0.13, 0.03, 0.191, IKY, 0.043);
  const ikaTex = SDL.screen(0.09, 0.02, 360, 80, (c, w, h, a) => { c.fillStyle = '#0d1c26'; c.fillRect(0, 0, w, h); c.fillStyle = '#9fe0ff'; c.font = SDL.font(40, 600, 'mono'); c.textAlign = 'center'; c.fillText(a || '—', w / 2, 54, w - 16); }, IKY, -0.015, 0.2845, ika);
  SDL.tag(ika, 'ika');

  /* ---------------- 12 Quantos ---------------- */
  const Q_VIAL = [-0.0184, 0.4755, 0.0894], Q_CART = [-0.0206, 0.463, 0.1535];
  const QVY = Q_VIAL[1] + REACH, quantos = grp('quantos', 0, 0, 0);
  sbox('quantos', 0.24, 0.25, 0.06, '#c4cace', -0.05, 0.655, FLOOR + 0.03, quantos);
  sbox('quantos', 0.2, 0.1, 0.33, '#b4bcc2', -0.06, 0.735, 0.18, quantos);
  [-0.155, 0.055].forEach((x) => box(0.003, 0.155, 0.22, '#cfe0ea', x, 0.607, 0.125, quantos, { material: SDL.glass('#c7dbe6', 0.22), noShadow: true }));
  sbox('quantos', 0.2, 0.09, 0.02, '#b4bcc2', -0.05, 0.64, 0.245, quantos);
  const qdoor = box(0.2, 0.003, 0.22, '#cfe0ea', -0.05, 0.528, 0.125, quantos, { material: SDL.glass('#c7dbe6', 0.3), noShadow: true });
  rod(0.022, 0.022, 0.006, C.steel, -0.0184, QVY, 0.018, quantos); rod(0.006, 0.006, 0.02, C.steel, -0.0184, QVY, 0.007, quantos);
  rod(0.0165, 0.0165, 0.014, C.white, -0.0184, QVY, 0.028, quantos, { open: true, side: THREE.DoubleSide }); rod(0.008, 0.012, 0.022, C.white, -0.0184, QVY, 0.0322, quantos);
  box(0.05, 0.09, 0.05, '#c3c8cc', -0.0206, 0.61, 0.17, quantos); box(0.05, 0.03, 0.012, '#c3c8cc', -0.0206, 0.56, 0.198, quantos);
  const qTex = SDL.screen(0.12, 0.06, 480, 240, (c, w, h, a = '—', b = '') => {
    c.fillStyle = '#0e1b2a'; c.fillRect(0, 0, w, h); c.fillStyle = '#8fd3ff'; c.font = SDL.font(30, 500); c.textAlign = 'center'; c.fillText('Quantos', w / 2, 48);
    c.fillStyle = '#fff'; c.font = SDL.font(76, 700, 'mono'); c.fillText(a, w / 2, 142); c.fillStyle = '#9fb3c2'; c.font = SDL.font(30, 500); c.fillText(b, w / 2, 204);
  }, 0.735, 0.29, 0.0415, quantos);
  SDL.tag(quantos, 'quantos');

  /* ---------------- 13-15 filtration ---------------- */
  const FUN = [0.155, 0.456, 0.403], POUR = [0.1675, 0.5228, 0.4798], FVIAL = [0.2423, 0.4256, 0.247], POUR_YAW = 0.852;
  const fx = FUN[0], fy = FUN[1] + REACH;
  const funnel = grp('funnel', 0, 0, 0);
  rod(0.044, 0.044, 0.018, C.white, fx, fy, 0.372, funnel, { open: true, side: THREE.DoubleSide }); rod(0.044, 0.044, 0.006, C.white, fx, fy, 0.362, funnel);
  rod(0.046, 0.046, 0.006, C.steel, fx, fy, 0.357, funnel); rod(0.036, 0.008, 0.05, C.cream, fx, fy, 0.33, funnel);
  solid('funnel', 0.07, 0.07, 0.05, fx, fy, 0.35);
  rod(0.006, 0.006, 0.11, C.white, fx, fy, 0.25, funnel); rod(0.01, 0.01, 0.03, C.steel, fx, fy, 0.18, funnel);
  const flask = bottle(fx, fy + 0.012, 0.0 + FLOOR + 0.045, 0.95, '#ffffff', 0.02, funnel);
  const flaskLiq = flask.userData.liq; flaskLiq.material = SDL.mat('#e9c25a', { unique: true, opacity: 0.75, rough: 0.2 });
  box(0.05, 0.1, 0.012, C.navy, fx, fy + 0.08, 0.357, funnel);
  tube([[fx, fy + 0.03, 0.1], [fx - 0.02, fy + 0.09, 0.16], [fx, fy + 0.18, 0.1], [0.12, 0.8, 0.05]], 0.003, C.blue);
  SDL.tag(funnel, 'funnel');
  const frameR = grp('frameR', 0, 0, 0);
  post(0.25, 0.7, FLOOR, 0.72, frameR); post(0.1, 0.7, FLOOR, 0.72, frameR); post(-0.18, 0.85, FLOOR, 0.72, frameR);
  box(0.2, 0.02, 0.09, '#1d3f73', 0.17, 0.72, 0.29, frameR);
  // pouring arm: gears turn the clamp that holds the vial over the funnel
  const dir = [Math.cos(POUR_YAW), Math.sin(POUR_YAW)];
  const vPour = [POUR[0] + REACH * dir[0], POUR[1] + REACH * dir[1], POUR[2]];
  const pour = grp('pour', 0, 0, 0);
  box(0.05, 0.15, 0.05, C.white, 0.262, 0.665, 0.5, pour);
  const away = [vPour[0] - fx, vPour[1] - fy], far = Math.hypot(...away), pourDir = Math.atan2(away[1], away[0]); // funnel -> vial
  const pivot = [vPour[0] - 0.012 * away[0] / far, vPour[1] - 0.012 * away[1] / far, POUR[2] + 0.004];
  const tilt = grp(null, ...pivot, pour); tilt.rotation.y = pourDir; // local z (robot x) points from the funnel to the vial
  const tiltIn = new THREE.Group(); tilt.add(tiltIn);
  // inside tiltIn: +z = away from the funnel, y = up
  SDL.box(0.044, 0.008, 0.008, C.black, 0, -0.012, 0.03, tiltIn); [-1, 1].forEach((k) => SDL.box(0.006, 0.012, 0.03, C.black, k * 0.018, -0.012, 0.013, tiltIn));
  SDL.cyl(0.004, 0.004, 0.09, C.steel, 0.045, 0, 0, tiltIn, { rz: PI / 2 });
  SDL.box(0.006, 0.02, 0.036, C.black, 0.024, -0.006, 0.015, tiltIn);
  const gear = (r, color, x, y, z, parent) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); SDL.cyl(r, r, 0.012, color, 0, 0, 0, g, { rz: PI / 2 }); for (let i = 0; i < 14; i++) { const a = i * PI / 7; SDL.box(0.012, 0.007, 0.007, color, 0, Math.cos(a) * r, Math.sin(a) * r, g, { rx: a }); } return g; };
  const g1 = gear(0.026, C.white, 0.092, 0, 0, tilt), g2 = gear(0.026, C.black, 0.092, 0.056, 0, tilt);
  SDL.cyl(0.02, 0.02, 0.05, C.black, 0.122, 0.056, 0, tilt, { rz: PI / 2 });
  SDL.tag(pour, 'pour');
  // receiving-vial holder: seat + waste funnel, needle head slides between the two
  const recv = grp('recv', 0, 0, 0);
  const rvx = FVIAL[0], rvy = FVIAL[1] + REACH;
  box(0.05, 0.12, 0.008, C.white, rvx, rvy + 0.03, 0.212, recv); rod(0.018, 0.018, 0.012, C.black, rvx, rvy, 0.218, recv, { open: true, side: THREE.DoubleSide });
  rod(0.0165, 0.013, 0.04, C.cream, rvx, rvy + 0.05, 0.236, recv, { open: true, side: THREE.DoubleSide });
  box(0.02, 0.09, 0.06, C.white, rvx + 0.01, rvy + 0.13, 0.21, recv);
  tube([[rvx, rvy + 0.05, 0.21], [rvx - 0.01, rvy + 0.06, 0.12], [0.225, 0.6, 0.06]], 0.005, '#cfe3ee');
  bottle(0.225, 0.6, FLOOR, 0.95, '#c9b26a', 0.3, recv);
  box(0.012, 0.13, 0.012, C.navy, rvx + 0.02, rvy + 0.12, 0.33, recv);
  const nHead = grp(null, rvx, rvy + 0.05, 0.33, recv); // resting over the waste funnel
  box(0.034, 0.028, 0.05, C.cream, 0, 0, 0, nHead); rod(0.0045, 0.0045, 0.014, '#2f7f4a', 0, 0, -0.032, nHead); rod(0.0012, 0.0012, 0.045, C.steel, 0, 0, -0.055, nHead);
  tube([[rvx, rvy + 0.05, 0.355], [0.2, 0.62, 0.44], [0.18, 0.63, 0.3], [fx + 0.02, fy + 0.03, 0.12]], 0.0018, '#f7f9fa');
  SDL.tag(recv, 'recv');
  const stream = SDL.cyl(0.0022, 0.0015, 1, '#e9c25a', 0, 0, 0, hood, { unique: true, opacity: 0.85, noShadow: true }); stream.visible = false;

  /* ---------------- state ---------------- */
  const tilt0 = { a: 0 };
  function setTilt(a) { tilt0.a = a; tiltIn.rotation.x = -a; g1.rotation.x = -a; g2.rotation.x = a; }
  const slot = {};                                   // where each vial stands: name -> vial
  // where an object's origin goes when it is put down at a tool pose
  const seat = (t, yaw) => [t[0] + REACH * Math.cos(yaw), t[1] + REACH * Math.sin(yaw), t[2]];
  function put(obj, parent, p) { parent.add(obj); obj.rotation.set(0, 0, 0); obj.position.set(p[1], p[2], p[0]); }
  const NAMES = { holder: [HOLD, -PI / 2], capper: [CAP_IN, -PI / 2], light: [LB, 0], quantos: [Q_VIAL, PI / 2], pour: [POUR, POUR_YAW], recv: [FVIAL, PI / 2] };
  const PARENT = { holder, capper: carriage, light: lift, pour: tiltIn };
  function spot(name) { // [tool position, yaw] of a station: 'rack3', 'ika1', 'holder', ...
    const m = /^(rack|ika)(\d+)$/.exec(name);
    if (!m) return NAMES[name];
    return m[1] === 'rack' ? [rackTcp(+m[2]), PI] : [ikaTcp(+m[2]), PI / 2];
  }
  function stand(v, name) {
    for (const k in slot) if (slot[k] === v) delete slot[k];
    slot[name] = v;
    const [t, yaw] = spot(name), parent = PARENT[name] || hood;
    if (name === 'pour') { tiltIn.add(v.g); v.g.rotation.set(0, 0, 0); v.g.position.set(0, -0.004, 0.012); return; }
    put(v.g, parent, seat(t, yaw));
  }
  let held = null;
  const HOME = [0.05, -0.37, -0.03, -1.09, -0.02, 0.62, 0.78];
  const parkFilter = () => put(filt, hood, seat(FC, PI));
  function reset(o = {}) {
    held = null;
    Object.keys(slot).forEach((k) => delete slot[k]);
    setTilt(0); drip.visible = stream.visible = false;
    holder.position.z = carriage.position.z = 0; setBox(0); qdoor.position.y = 0.125 + 0.2;
    nHead.position.x = rvy + 0.05; nHead.position.y = 0.33;
    vials.forEach((v, i) => { stand(v, 'rack' + (i + 1)); v.set({ vol: 0, solid: 0, cap: i < 8 ? false : true, bar: false, color: '#e9f3f8', opacity: 0.75 }); v.g.visible = true; });
    carts.forEach((c) => put(c.g, hood, seat(c.tcp, PI)));
    parkFilter(); cake.visible = false; paper.material.color.set('#ffffff');
    flaskLiq.scale.y = 0.05; led.material.emissive = new THREE.Color('#000'); blockMat.color.set('#c3c8cc'); spin = 0; plungers.forEach((p) => { p.position.y = p.userData.z0; });
    ikaTex.tex.redraw(); qTex.tex.redraw(); wheel.rotation.y = 0;
    rob.set(o.q || HOME); rob.grip(0.034);
  }
  let spin = 0;
  SDL.onTick((dt) => { if (spin) vials.forEach((v) => { if (v.bar.visible && /^ika/.test(Object.keys(slot).find((k) => slot[k] === v) || '')) v.bar.rotation.y += dt * spin; }); });

  /* ---------------- robot motions ----------------
     Each station is a list of authors' joint waypoints that lead to it ("via") and the straight-line poses at the end. */
  const LEFT = [-1.68, -0.75, 0.1, -1.48, 0.05, 0.75, 0.97], RIGHT = [1.75, -0.44, -0.23, -1.39, -0.01, 0.91, 0.87];
  const VIA = {
    rack: [[-1.74, -0.75, 0.22, -1.52, 0.01, 0.8, 0.68], [-1.94, -1.36, 0.11, -2.68, 0.12, 1.32, 2.05]],
    holder: [LEFT],
    ika: [[1.55, -0.55, -0.2, -1.42, -0.07, 0.78, 0.73], [1.46, -0.37, -0.27, -2.73, -0.16, 2.35, 0.48]],
    quantos: [[1.54, -0.85, -0.02, -2.32, -0.03, 1.47, 0.71], [1.613, -0.853, -0.054, -2.697, -0.098, 1.86, 0.848], [1.615, -0.3, -0.097, -2.776, -0.095, 2.497, 0.84]],
    pour: [RIGHT, [1.672, -0.883, -0.267, -2.299, -0.219, 1.441, 1.481], [1.742, -0.007, -0.468, -1.56, -0.025, 1.555, 1.232]],
    recv: [RIGHT, [1.501, -0.653, -0.204, -2.3, -0.134, 1.608, 0.521]],
    cart: [[1.641, -0.89, -0.124, -1.843, -0.009, 0.968, 0.793], [1.829, -0.851, -0.14, -1.805, -0.036, 0.98, -0.622]],
    filt: [RIGHT, [1.746, -0.544, -0.16, -2.074, -0.092, 1.5, -0.725]],
  };
  const pose = (t, yaw, d = [0, 0, 0]) => [t[0] + d[0], t[1] + d[1], t[2] + d[2], yaw];
  // approach poses, listed from far to near; the way out is the same list backwards
  function approach(name, lifted) {
    const [t, yaw] = spot(name), k = name.replace(/\d+$/, '');
    const up = lifted ? 0.02 : 0;
    if (k === 'rack') return [[-0.013, t[1], t[2] + up, yaw], pose(t, yaw, [0, 0, up])];
    if (k === 'holder') return [[t[0], -0.265, 0.46, yaw], [t[0], -0.367, 0.434, yaw], pose(t, yaw, [0, 0, 0.04])];
    if (k === 'ika') return [[t[0], t[1], 0.22, yaw]];
    if (k === 'quantos') return [[t[0], 0.325, t[2] + 0.008, yaw], pose(t, yaw, [0, 0, lifted ? 0.008 : 0])];
    if (k === 'pour') return [pose(t, yaw, [0, 0, 0.03])];
    if (k === 'recv') return [[t[0], 0.3756, 0.29, yaw], [t[0], 0.3756, t[2] + (lifted ? 0.02 : 0), yaw], pose(t, yaw, [0, 0, up])];
    if (k === 'capper') return [[0.02, -0.367, 0.434, yaw], [0.1723, -0.3674, 0.4189, yaw], [0.1723, -0.3674, 0.155, yaw], pose(t, yaw, [0, 0, 0.03])];
    if (k === 'light') return [[0.0242, -0.2863, 0.44, -PI / 2], [0.0242, -0.2863, 0.44, 0], [0.0242, -0.2863, 0.2248, 0], [0.1242, -0.2863, 0.2248, 0], pose(t, yaw)];
    return [];
  }
  const side = () => (Math.abs(rob.q[0]) < 0.6 ? 0 : Math.sign(rob.q[0]));
  // joint-space travel to the first waypoint of a station, through the tall postures when crossing sides
  function travel(name, id, first) {
    const out = at && ['ika', 'quantos', 'recv', 'pour'].find((k) => at.startsWith(k));
    const k = name.replace(/\d+$/, ''), via = VIA[k] || VIA.holder, want = Math.sign(via[0][0]);
    const cross = side() !== want ? [...(side() ? [want > 0 ? LEFT : RIGHT] : []), HOME, want > 0 ? RIGHT : LEFT] : [];
    const near = k === 'rack' || k === 'ika' || k === 'quantos' ? via : side() === want ? via.slice(-1) : via;
    const wp = [...(out ? VIA[out].slice().reverse() : []), ...cross, ...near.filter((q) => !cross.includes(q))].filter((q, i, a) => q !== a[i - 1]);
    const last = Panda.ik(first, wp[wp.length - 1], 300).q;
    return rob.path([...wp, last], id);
  }
  // consecutive stations that the authors link with straight moves instead of going back to a tall posture
  const LINKED = { holder: ['capper', 'light'], capper: ['holder'], light: ['holder'] };
  let at = null;
  async function reachFor(name, id, lifted) {
    const A = approach(name, lifted), linked = at && (LINKED[at] || []).includes(name);
    if (linked) { if (at !== 'holder') await rob.line(approach(at)[0], 420, id); }
    else if (at !== name) await travel(name, id, A[0]);
    for (let i = linked || at === name ? 0 : 1; i < A.length; i++) await rob.line(A[i], 340, id);
    at = name;
  }
  async function leave(name, id, lifted) {
    const A = approach(name, lifted).reverse();
    for (const p of A) await rob.line(p, 260, id);
  }
  function hold(obj) { held = obj; rob.tcp.attach(obj); }
  async function pick(name, id) {
    const v = slot[name];
    await rob.gripTo(0.036, 120, id);
    await reachFor(name, id, false);
    const [t, yaw] = spot(name);
    await rob.line(pose(t, yaw), 260, id);
    await rob.gripTo(0.0215, 220, id);
    delete slot[name]; hold(v.g); v.g.userData.v = v;
    await leave(name, id, true);
    return v;
  }
  async function place(name, id) {
    const g = held, v = g.userData.v;
    await reachFor(name, id, true);
    const [t, yaw] = spot(name);
    await rob.line(pose(t, yaw), 260, id);
    stand(v, name); held = null;
    await rob.gripTo(0.036, 200, id);
    await leave(name, id, false);
    return v;
  }
  async function visit(name, id) { // empty-handed: go to a station and stop there
    await reachFor(name, id, false); const [t, yaw] = spot(name); await rob.line(pose(t, yaw), 260, id);
  }
  async function home(id) {
    const out = at && ['ika', 'quantos', 'recv', 'pour'].find((k) => at.startsWith(k));
    const wp = [...(out ? VIA[out].slice().reverse() : []), ...(side() > 0 ? [RIGHT] : side() < 0 ? [LEFT] : []), HOME].filter((q, i, a) => q !== a[i - 1]);
    at = null; await rob.path(wp, id);
  }

  /* ---------------- device actions ---------------- */
  const lerp = SDL.lerp;
  const infuse = (on, id) => { const a = holder.position.z, b = on ? NEEDLE_X - HOLD[0] : 0; return SDL.tween(700, id, (e) => { holder.position.z = lerp(a, b, e); }); };
  async function dispense(v, vol, color, id, pump = 0) {
    const p = plungers[pump], from = v ? v.vol : 0;
    if (v && !from) v.set({ color });
    await SDL.tween(500, id, (e) => { p.position.y = p.userData.z0 - 0.028 * e; });
    drip.material.color.set(color); drip.visible = true;
    try {
      await SDL.tween(900, id, (e) => {
        p.position.y = p.userData.z0 - 0.028 * (1 - e);
        if (v) v.set({ vol: from + vol * e }); else wasteLiq.scale.y = 1 + 0.6 * e;
      }, 'lin');
    } finally { drip.visible = false; }
  }
  async function stirbar(v, id) {
    const a = wheel.rotation.y;
    await SDL.tween(500, id, (e) => { wheel.rotation.y = a + e * PI / 6; });
    v.set({ bar: true }); const y0 = V_BOT + 0.004;
    await SDL.tween(450, id, (e) => { v.bar.position.y = lerp(0.07, y0, e); }, 'in');
  }
  // on: fetch a cap at the far end, the rail tightens it on the way back; off: the rail loosens it on the way out
  async function runCapper(on, id) {
    const v = slot.capper, dx = CAP_OUT[0] - CAP_IN[0];
    const turn = (e, dir) => { v.cap.rotation.y = dir * e * 14; v.cap.position.y = 0.0105 + 0.004 * (dir < 0 ? 1 - e : e); };
    if (!on) v.cap.visible = true;
    await SDL.tween(1500, id, (e) => { carriage.position.z = dx * e; if (!on) turn(e, 1); }, 'lin');
    if (on) { v.cap.visible = true; turn(0, -1); await SDL.sleep(300, id); } // a cap drops out of the magazine
    if (!on) { // the robot takes the loose cap away
      const yaw = -PI / 2;
      if (side() === 0) await rob.path([LEFT], id);
      await rob.line([0.1723, -0.3674, 0.4189, yaw], 220, id);
      await rob.line([0.1723, -0.3674, 0.205, yaw], 300, id);
      const over = [CAP_OUT[0], -0.367, 0.205, yaw];
      await rob.path([Panda.ik(over, [-1.82, -0.35, 0, -2.45, 0, 2.1, 0.8], 300).q], id); // turned so the wrist stays clear of the racks
      await rob.line([CAP_OUT[0], CAP_OUT[1] - 0.01, 0.205, yaw], 220, id);
      await rob.line([CAP_OUT[0], CAP_IN[1], 0.1375, yaw], 260, id);
      await rob.gripTo(0.024, 180, id);
      const c = v.cap.clone(); v.cap.visible = false; v.cap.position.y = 0.0105; carriage.attach(c); v.cap.parent.localToWorld(c.position.set(0, 0.0145, 0)); hood.worldToLocal(c.position); hood.add(c); loose.push(c);
      rob.tcp.attach(c);
      await rob.line([CAP_OUT[0], CAP_IN[1], 0.19, yaw], 260, id);
      await rob.line([CAP_OUT[0], -0.337, 0.175, yaw], 260, id);
      await rob.gripTo(0.036, 140, id);
      hood.attach(c); const y0 = c.position.y;
      await SDL.tween(320, id, (e) => { c.position.y = lerp(y0, FLOOR + 0.008, e); }, 'in');
      await rob.line([CAP_OUT[0], -0.367, 0.205, yaw], 260, id);
      await rob.line([CAP_IN[0], -0.3674, 0.205, yaw], 420, id);
      await rob.line([0.1723, -0.3674, 0.4189, yaw], 300, id);
      await rob.line([0.02, -0.367, 0.434, yaw], 260, id);
    }
    await SDL.tween(on ? 1500 : 1100, id, (e) => { carriage.position.z = dx * (1 - e); if (on) turn(e, -1); }, 'lin');
  }
  const loose = [];                                  // caps lying on the bench
  const sweep = () => loose.splice(0).forEach((c) => c.parent && c.parent.remove(c));

  const openBox = (open, id) => SDL.tween(900, id, (e) => setBox(open ? e : 1 - e));
  async function lightboxShot(id, onShot) {
    await openBox(false, id);
    led.material.emissive.set('#fff6cf'); led.material.emissiveIntensity = 1;
    await SDL.sleep(500, id); if (onShot) onShot(); await SDL.sleep(700, id);
    led.material.emissive.set('#000');
    await openBox(true, id);
  }
  async function door(open, id) { const a = qdoor.position.y, b = open ? 0.325 : 0.125; await SDL.tween(450, id, (e) => { qdoor.position.y = lerp(a, b, e); }); }
  async function loadCartridge(n, id) {
    const c = carts[n - 1], t = c.tcp;
    await rob.gripTo(0.038, 120, id);
    await travel('cart', id, [0.0, t[1], t[2], PI]);
    await rob.line([t[0], t[1], t[2], PI], 420, id); await rob.gripTo(0.025, 200, id); hold(c.g);
    await rob.line([t[0], t[1], t[2] + 0.008, PI], 160, id); await rob.line([0.02, t[1], t[2] + 0.008, PI], 320, id);
    at = null;
    await travel('quantos', id, [Q_CART[0], 0.343, 0.17, PI / 2]);
    await rob.line([...Q_CART.slice(0, 2), 0.17, PI / 2], 420, id); await rob.line([...Q_CART, PI / 2], 180, id);
    put(c.g, hood, seat(Q_CART, PI / 2)); held = null; await rob.gripTo(0.038, 160, id);
    await rob.line([Q_CART[0], 0.343, Q_CART[2], PI / 2], 360, id); at = 'quantos';
  }
  async function unloadCartridge(n, id) {
    const c = carts[n - 1], t = c.tcp;
    await rob.gripTo(0.038, 100, id);
    await travel('quantos', id, [Q_CART[0], 0.343, Q_CART[2], PI / 2]);
    await rob.line([...Q_CART, PI / 2], 360, id); await rob.gripTo(0.025, 160, id); hold(c.g);
    await rob.line([...Q_CART.slice(0, 2), 0.17, PI / 2], 160, id); await rob.line([Q_CART[0], 0.343, 0.17, PI / 2], 320, id);
    at = 'quantos';
    await travel('cart', id, [0.02, t[1], t[2] + 0.008, PI]);
    await rob.line([t[0], t[1], t[2] + 0.008, PI], 320, id); await rob.line([...t, PI], 160, id);
    put(c.g, hood, seat(t, PI)); held = null; await rob.gripTo(0.038, 160, id);
    await rob.line([0.02, t[1], t[2], PI], 300, id); at = null;
  }
  async function dose(v, mg, powder, id) {
    await door(false, id);
    qTex.tex.redraw('ion', '除靜電'); await SDL.sleep(350, id); qTex.tex.redraw('0.0 mg', '歸零'); await SDL.sleep(300, id);
    v.set({ powder });
    await SDL.tween(1300, id, (e) => { v.set({ solid: 0.0035 * Math.min(2.4, Math.sqrt(mg / 6)) * e + 0.0002 }); qTex.tex.redraw((mg * e).toFixed(1) + ' mg', '目標 ' + mg + ' mg'); }, 'out');
    await SDL.sleep(300, id); await door(true, id);
  }
  async function heat(label, ms, id, hot, onStep) {
    ikaTex.tex.redraw(label); spin = 26;
    const c0 = new THREE.Color('#c3c8cc'), c1 = new THREE.Color(hot ? '#d98a5a' : '#c3c8cc');
    try { await SDL.tween(ms, id, (e) => { blockMat.color.copy(c0).lerp(c1, Math.sin(PI * e)); if (onStep) onStep(e); }, 'lin'); } finally { spin = 0; blockMat.color.copy(c0); ikaTex.tex.redraw(); }
  }
  async function loadFilter(id) {
    await rob.gripTo(0.066, 120, id);
    await travel('filt', id, [0.022, FC[1], FC[2], PI]);
    await rob.line([...FC, PI], 380, id); await rob.gripTo(0.049, 160, id); hold(filt);
    await rob.line([FC[0], FC[1], 0.5407, PI], 160, id); await rob.line([0.17, FC[1], 0.5407, PI], 500, id);
    await rob.line([0.1655, 0.376, 0.5474, PI / 2], 500, id); await rob.line([0.1455, 0.451, 0.5474, PI / 2], 260, id);
    await rob.line([0.155, 0.456, 0.4274, PI / 2], 360, id); await rob.line([...FUN, PI / 2], 180, id);
    put(filt, hood, seat(FUN, PI / 2)); held = null; await rob.gripTo(0.066, 160, id);
    await rob.line([FUN[0], 0.4, 0.4034, PI / 2], 260, id); await rob.line([FUN[0], 0.36, 0.5, PI / 2], 300, id);
    await rob.path([RIGHT], id); at = null;
  }
  function placeStream(color, on) {
    stream.visible = on; if (!on) return;
    stream.material.color.set(color);
    const top = SDL.V(0, 0, 0); slot.pour.g.localToWorld(top.set(0, 0.004, 0)); hood.worldToLocal(top);
    const bot = SDL.V(fy, 0.4, fx), d = bot.clone().sub(top);
    stream.position.copy(top).addScaledVector(d, 0.5); stream.scale.y = d.length();
    stream.quaternion.setFromUnitVectors(SDL.V(0, 1, 0), d.normalize());
  }
  // pour the clamped vial through the filter. cakeColor = null for a wash
  async function pourVial(id, { liquid, cakeColor }) {
    const v = slot.pour, vol = v.vol;
    await SDL.tween(900, id, (e) => setTilt(1.95 * e));
    try {
      await SDL.tween(1700, id, (e) => {
        placeStream(liquid, e < 0.9); v.set({ vol: vol * (1 - e) });
        if (cakeColor) { v.set({ solid: 0.0035 * (1 - e) }); cake.visible = true; cake.material.color.set(cakeColor); cake.scale.y = 0.2 + 0.9 * e; }
        flaskLiq.material.color.set(liquid); flaskLiq.scale.y = lerp(0.05, 1, e) * Math.max(1, vol * 1.6);
        flaskLiq.position.y = 0.0855 * 0.02 * flaskLiq.scale.y / 2 + 0.002;
      }, 'lin');
    } finally { placeStream(liquid, false); }
    await SDL.tween(800, id, (e) => setTilt(1.95 * (1 - e)));
  }
  async function drainFlask(id, toVial, color) {
    const s0 = flaskLiq.scale.y, v = slot.recv;
    if (toVial) {
      await SDL.tween(350, id, (e) => { nHead.position.x = lerp(rvy + 0.05, rvy, e); }); await SDL.tween(250, id, (e) => { nHead.position.y = 0.33 - 0.012 * e; });
      v.set({ color });
    }
    await SDL.tween(1200, id, (e) => { flaskLiq.scale.y = lerp(s0, 0.05, e); flaskLiq.position.y = 0.0855 * 0.02 * flaskLiq.scale.y / 2 + 0.002; if (toVial) v.set({ vol: 8 * e }); }, 'lin');
    if (toVial) { await SDL.tween(250, id, (e) => { nHead.position.y = 0.318 + 0.012 * e; }); await SDL.tween(350, id, (e) => { nHead.position.x = lerp(rvy, rvy + 0.05, e); }); }
  }
  const seatFilter = () => put(filt, hood, seat(FUN, PI / 2));

  window.RS = {
    H, C, world, rob, vials, carts, slot, obst, air, hood, HOME, FLOOR, spot, seat, IKA, CART, REACH, plungers, filt, holder, carriage, tiltIn,
    reset: (o) => { at = null; sweep(); reset(o); }, seatFilter, stand, pick, place, visit, home, infuse, dispense, stirbar, runCapper, openBox, setBox, lightboxShot, door, loadCartridge, unloadCartridge,
    dose, heat, loadFilter, pourVial, drainFlask, travel, qTex, ikaTex, held: () => held, cake,
  };
  reset();
})();
