/* panda.js — Franka Emika Panda, 7 joints, in the robot frame (x forward, y left-hand side of the page = right, z up; metres).
   Pure maths first (forward kinematics, inverse kinematics), then the three.js body.
   Link parameters: modified DH table published by Franka. The scene maps robot (x, y, z) to three.js (y, z, x). */
(function () {
  'use strict';
  const PI = Math.PI;
  // [a, d, alpha] of joints 1-7
  const DH = [[0, 0.333, 0], [0, 0, -PI / 2], [0, 0.316, PI / 2], [0.0825, 0, PI / 2], [-0.0825, 0.384, -PI / 2], [0, 0, PI / 2], [0.088, 0, PI / 2]];
  const LO = [-2.8973, -1.7628, -2.8973, -3.0718, -2.8973, -0.0175, -2.8973];
  const HI = [2.8973, 1.7628, 2.8973, -0.0698, 2.8973, 3.7525, 2.8973];
  const FLANGE = 0.107, TCP = 0.1034, HAND_ROT = -PI / 4;

  // A frame is {r: 3x3 row-major, p: [x, y, z]}
  const mul = (A, B) => {
    const r = [], p = [];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) r.push(A.r[3 * i] * B.r[j] + A.r[3 * i + 1] * B.r[3 + j] + A.r[3 * i + 2] * B.r[6 + j]);
      p.push(A.r[3 * i] * B.p[0] + A.r[3 * i + 1] * B.p[1] + A.r[3 * i + 2] * B.p[2] + A.p[i]);
    }
    return { r, p };
  };
  const col = (F, j) => [F.r[j], F.r[3 + j], F.r[6 + j]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  function link(i, q) {
    const [a, d, al] = DH[i], c = Math.cos(q), s = Math.sin(q), ca = Math.cos(al), sa = Math.sin(al);
    return { r: [c, -s, 0, s * ca, c * ca, -sa, s * sa, c * sa, ca], p: [a, -d * sa, d * ca] };
  }
  const HAND = { r: [Math.cos(HAND_ROT), -Math.sin(HAND_ROT), 0, Math.sin(HAND_ROT), Math.cos(HAND_ROT), 0, 0, 0, 1], p: [0, 0, FLANGE + TCP] };

  // frames of the 7 joints + the tool centre point
  function fk(q) {
    const out = [];
    let T = { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], p: [0, 0, 0] };
    for (let i = 0; i < 7; i++) { T = mul(T, link(i, q[i])); out.push(T); }
    out.push(mul(T, HAND));
    return out;
  }
  // pose = [x, y, z, yaw]: hand points straight down, fingers reach out along (cos yaw, sin yaw)
  function goal(pose) {
    const c = Math.cos(pose[3]), s = Math.sin(pose[3]);
    return { p: pose, ax: [[c, s, 0], [s, -c, 0], [0, 0, -1]] };
  }
  function error(F, g) {
    const e = [...sub(g.p, F.p), 0, 0, 0];
    for (let j = 0; j < 3; j++) { const w = cross(col(F, j), g.ax[j]); for (let k = 0; k < 3; k++) e[3 + k] += 0.5 * w[k]; }
    return e;
  }
  function solve6(A, b) { // Gaussian elimination, partial pivoting
    const M = A.map((r, i) => [...r, b[i]]);
    for (let i = 0; i < 6; i++) {
      let m = i;
      for (let r = i + 1; r < 6; r++) if (Math.abs(M[r][i]) > Math.abs(M[m][i])) m = r;
      [M[i], M[m]] = [M[m], M[i]];
      for (let r = i + 1; r < 6; r++) { const f = M[r][i] / M[i][i]; for (let c = i; c < 7; c++) M[r][c] -= f * M[i][c]; }
    }
    const x = Array(6).fill(0);
    for (let i = 5; i >= 0; i--) { let s = M[i][6]; for (let c = i + 1; c < 6; c++) s -= M[i][c] * x[c]; x[i] = s / M[i][i]; }
    return x;
  }
  // Damped least squares from a starting posture; the spare 7th degree of freedom stays near that posture.
  function ik(pose, q0, iters = 120) {
    const g = goal(pose);
    let q = q0.slice(), n = Infinity;
    for (let it = 0; it < iters; it++) {
      const F = fk(q), tip = F[7], e = error(tip, g);
      n = Math.hypot(...e);
      if (n < 1e-5) break;
      const J = F.slice(0, 7).map((f) => { const z = col(f, 2); return [...cross(z, sub(tip.p, f.p)), ...z]; }); // 7 columns
      const A = Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_, c) => J.reduce((s, j) => s + j[r] * j[c], r === c ? 4e-4 : 0)));
      const pull = q0.map((v, i) => 0.05 * (v - q[i]));
      const rhs = e.map((v, r) => v - J.reduce((s, j, i) => s + j[r] * pull[i], 0));
      const y = solve6(A, rhs);
      q = q.map((v, i) => {
        const dq = pull[i] + J[i].reduce((s, jr, r) => s + jr * y[r], 0);
        return Math.min(HI[i], Math.max(LO[i], v + Math.max(-0.25, Math.min(0.25, dq))));
      });
    }
    return { q, err: n };
  }
  const Panda = (window.Panda = { DH, LO, HI, fk, ik, col });
  if (!window.SDL) return; // maths only (tests)

  /* ---------------- body ---------------- */
  const SDL = window.SDL;
  const WHITE = '#f3f3f0', JOINT = '#34383d', GREEN = '#2f6f43', DARK = '#23272b';
  const m4 = (F) => new THREE.Matrix4().set(F.r[0], F.r[1], F.r[2], F.p[0], F.r[3], F.r[4], F.r[5], F.p[1], F.r[6], F.r[7], F.r[8], F.p[2], 0, 0, 0, 1);
  const alongZ = { rx: PI / 2 };

  class PandaArm {
    // base: a group whose axes are the robot frame
    constructor(base) {
      this.base = base;
      this.links = Array.from({ length: 8 }, () => { const g = new THREE.Group(); g.matrixAutoUpdate = false; base.add(g); return g; });
      this.tcp = this.links[7];
      this.width = 0.05;
      this.buildLinks();
      this.buildHand();
      this.set([0.05, -0.37, -0.03, -1.09, -0.02, 0.62, 0.78]);
    }
    buildLinks() {
      const L = this.links, c = SDL.cyl, s = SDL.sphere;
      // base plate and shoulder tower
      SDL.box(0.21, 0.19, 0.012, DARK, -0.03, 0, -0.006, this.base);
      SDL.box(0.2, 0.15, 0.09, WHITE, -0.035, 0, 0.045, this.base);
      c(0.06, 0.075, 0.1, WHITE, 0, 0, 0.13, this.base, alongZ);
      c(0.055, 0.06, 0.15, WHITE, 0, 0, -0.09, L[0], alongZ);
      // joint 2: horizontal barrel, joint 3 tower
      c(0.056, 0.056, 0.19, WHITE, 0, 0, 0, L[1], alongZ);
      [-1, 1].forEach((k) => c(0.057, 0.05, 0.012, WHITE, 0, 0, k * 0.1, L[1], { rx: k * PI / 2 }));
      c(0.052, 0.055, 0.2, WHITE, 0, -0.12, 0, L[1]);
      c(0.0555, 0.0555, 0.012, GREEN, 0, -0.17, 0, L[1]);
      // upper arm to the elbow
      c(0.05, 0.052, 0.12, WHITE, 0, 0, -0.06, L[2], alongZ);
      s(0.054, WHITE, 0, 0, 0, L[2]);
      c(0.05, 0.05, 0.13, WHITE, 0.0825, 0, 0, L[2]);
      SDL.box(0.085, 0.09, 0.09, WHITE, 0.042, 0, 0, L[2]);
      // elbow barrel with the dark caps, forearm
      [-1, 1].forEach((k) => c(0.056, 0.05, 0.03, JOINT, 0, 0, k * 0.08, L[3], { rx: k * PI / 2 }));
      SDL.box(0.085, 0.09, 0.09, WHITE, -0.042, 0.005, 0, L[3]);
      c(0.05, 0.052, 0.14, WHITE, -0.0825, 0.06, 0, L[3]);
      s(0.0515, WHITE, -0.0825, -0.005, 0, L[3]);
      c(0.04, 0.05, 0.22, WHITE, 0, 0, -0.15, L[4], { rx: -PI / 2 });
      c(0.0505, 0.0505, 0.012, GREEN, 0, 0, -0.245, L[4], alongZ);
      // wrist
      s(0.05, WHITE, 0, 0, 0, L[5]);
      c(0.05, 0.05, 0.1, WHITE, 0, 0, 0, L[5], alongZ);
      SDL.box(0.09, 0.075, 0.075, WHITE, 0.045, 0, 0, L[5]);
      [-1, 1].forEach((k) => c(0.051, 0.046, 0.012, JOINT, 0, 0, k * 0.056, L[5], { rx: k * PI / 2 }));
      c(0.042, 0.046, 0.12, WHITE, 0, 0, 0.03, L[6], alongZ);
      c(0.043, 0.043, 0.014, DARK, 0, 0, 0.098, L[6], alongZ);
    }
    buildHand() { // tool frame: z down, x = the way the fingers reach, y = opening direction
      const g = this.tcp;
      SDL.box(0.062, 0.2, 0.062, WHITE, 0, 0, -0.072, g);
      SDL.box(0.04, 0.16, 0.012, DARK, 0, 0, -0.036, g);
      this.fingers = [-1, 1].map((k) => {
        const f = new THREE.Group(); g.add(f);
        SDL.box(0.02, 0.012, 0.03, '#b9bec2', 0, k * 0.012, -0.018, f);          // aluminium upright
        SDL.box(0.066, 0.008, 0.016, '#8fb7d8', 0.03, k * 0.01, 0, f);          // printed resin tip reaching out
        SDL.box(0.022, 0.004, 0.016, DARK, 0.058, k * 0.004, 0, f);             // rubber pad
        return f;
      });
      this.grip(this.width);
    }
    grip(w) { this.width = w; this.fingers.forEach((f, i) => { f.position.y = (i ? 1 : -1) * w / 2; }); }
    set(q) { this.q = q.slice(); this.frames = fk(q); this.frames.forEach((F, i) => { this.links[i].matrix.copy(m4(F)); this.links[i].matrixWorldNeedsUpdate = true; }); }
    // smooth joint-space path through waypoints (Catmull-Rom, one continuous motion); time follows the distance
    path(list, id) {
      const P = [this.q, ...list], n = P.length - 1;
      const len = P.slice(1).map((q, i) => Math.max(0.05, Math.hypot(...q.map((v, k) => v - P[i][k]))));
      const at = [0]; len.forEach((l) => at.push(at[at.length - 1] + l));
      return SDL.tween(300 + 360 * at[n], id, (e) => {
        const s = e * at[n];
        let i = 0; while (i < n - 1 && s > at[i + 1]) i++;
        const u = (s - at[i]) / len[i], a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)];
        const la = i ? len[i - 1] : len[i], ld = i < n - 1 ? len[i + 1] : len[i];
        this.set(b.map((v, k) => {
          const mb = (c[k] - a[k]) / (la + len[i]) * len[i] * (i ? 1 : 0), mc = (d[k] - v) / (len[i] + ld) * len[i] * (i < n - 1 ? 1 : 0);
          const u2 = u * u, u3 = u2 * u;
          return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * mb + (3 * u2 - 2 * u3) * c[k] + (u3 - u2) * mc;
        }));
      });
    }
    pose() { const T = this.frames[7]; const x = col(T, 0); return [...T.p, Math.atan2(x[1], x[0])]; }
    // straight line of the tool point, yaw turned the short way
    line(to, ms, id) {
      const a = this.pose();
      let dy = to[3] - a[3];
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      return SDL.tween(ms + 380 * Math.abs(dy), id, (e) => {
        this.set(ik([0, 1, 2].map((k) => a[k] + (to[k] - a[k]) * e).concat(a[3] + dy * e), this.q, 12).q);
      });
    }
    gripTo(w, ms, id) { const w0 = this.width; return SDL.tween(ms, id, (e) => this.grip(w0 + (w - w0) * e)); }
  }
  Panda.Arm = PandaArm;
})();
