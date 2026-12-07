/* washing.js — chapters, widgets and scenarios for
   Lee H., Kim D., Lee H., Gwak N., Kim S., Kim N., Yoo H.J., Yu T., Oh N., Sohn S.S., Han S.S.
   "A fully adaptive automated system for nanoparticle washing enabled by vision and language AI",
   Chem. Eng. J. 543 (2026) 178469, doi:10.1016/j.cej.2026.178469 (CC BY-NC 4.0), with its Supporting Information.
   Code reference: github.com/KIST-CSRC/washingModule (no license file — logic is described, only short excerpts shown). */
(function () {
  'use strict';
  const { $, $$, esc, sleep, tween, V, rad, deg } = SDL;
  const fig = (s) => `<span class="tag fig">${s}</span>`;
  const guess = (s = '示意') => `<span class="tag guess">${s}</span>`;
  const mine = (s = '我的解讀') => `<span class="tag mine">${s}</span>`;
  const codeT = (s = 'GitHub') => `<span class="tag code">${s}</span>`;
  const stats = (rows) => `<div class="stats">${rows.map(([l, v, d]) => `<div class="stat"><div class="l">${l}</div><div class="v">${v}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`).join('')}</div>`;
  const act = (name, label, ghost) => `<button type="button" class="act${ghost ? ' ghost' : ''}" data-act="${name}">${label}</button>`;
  const W = (id) => `<div class="widget" id="${id}"></div>`;
  const T = WS.tubes;

  /* =====================================================================
     1. data from the paper and SI
     ===================================================================== */
  const PUMP = [ // Table S1: 5 mL × 20 times
    { s: '水 H₂O', rho: 0.997, mean: 4.786, sd: 0.00213 },
    { s: '甲苯 Toluene', rho: 0.867, mean: 4.300, sd: 0.00391 },
    { s: '乙醇 Ethanol', rho: 0.789, mean: 4.041, sd: 0.00055 },
    { s: '丙酮 Acetone', rho: 0.784, mean: 3.905, sd: 0.00397 },
  ];
  const TBL = {
    S3: { title: '表 S3　NiFe-LDH 的洗滌條件', cols: ['LLM only｜R1', 'RAG+LLM｜R1', 'Human'], rows: [['溶劑', 'EtOH / H₂O', 'EtOH / H₂O', 'EtOH / H₂O'], ['體積 (mL)', '30 / 10', '20 / 20', '20 / 20'], ['RPM', '5,000', '8,000', '8,000'], ['時間 (s)', '1,200', '1,200', '1,200'], ['次數', '3×', '3×', '3×']] },
    S4: { title: '表 S4　IrRu 奈米粒子的洗滌條件', cols: ['LLM only｜R1', 'LLM only｜R2', 'RAG+LLM｜R1', 'RAG+LLM｜R2', 'Human'], rows: [['溶劑', 'H₂O / EtOH', 'EtOH / Acetone', 'H₂O / EtOH', 'EtOH / Acetone', 'EtOH / Acetone'], ['體積 (mL)', '20 / 20', '30 / 12', '20 / 20', '30 / 10', '30 / 10'], ['RPM', '8,000', '8,000', '8,000', '8,000', '8,000'], ['時間 (s)', '600', '600', '1,200', '1,800', '1,800'], ['次數', '3×', '3×', '2×', '3×', '3×']] },
    S5: { title: '表 S5　CdSe/CdS（535 nm 副峰）', cols: ['RAG+LLM｜R1', 'RAG+LLM｜R2', 'Human'], rows: [['溶劑', 'Tol. / EtOH', 'Tol. / EtOH', 'Tol. / EtOH'], ['體積 (mL)', '20 / 20', '10 / 30', '2 / 2'], ['RPM', '3,000', '4,000', '4,000'], ['時間 (s)', '180', '240', '300'], ['次數', '3×', '3×', '2×'], ['I<sub>sub</sub>/I<sub>main</sub>', '0.037', '0.007', '0.001']] },
    S6: { title: '表 S6　CdSe/CdS（550 nm 副峰，另一批）', cols: ['LLM only｜R1', 'LLM only｜R2', 'LLM only｜R3', 'RAG+LLM｜R1', 'RAG+LLM｜R2', 'Human'], rows: [['溶劑', 'Toluene', 'Tol. / EtOH', 'Tol. / EtOH', 'Tol. / EtOH', 'Tol. / EtOH', 'Tol. / EtOH'], ['體積 (mL)', '35', '25 / 10', '20 / 5', '20 / 20', '15 / 10', '2 / 1.5'], ['RPM', '5,000', '5,000', '5,000', '3,000', '3,500', '4,000'], ['時間 (s)', '1,200', '1,200', '600', '180', '180', '300'], ['次數', '3×', '3×', '3×', '2×', '2×', '2×'], ['I<sub>sub</sub>/I<sub>main</sub>', '0.060', '0.030', '0.023', '0.029', '0.020', '0.017']] },
  };
  const tableHTML = (k) => { const t = TBL[k]; return `<div class="tw"><table class="t"><caption style="text-align:left;font-weight:600;padding:2px 0">${t.title}</caption><thead><tr><th></th>${t.cols.map((c) => `<th class="n">${c}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r) => `<tr><th>${r[0]}</th>${r.slice(1).map((c) => `<td class="n">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; };

  /* =====================================================================
     2. perception logic (ported from yolact_CentriTask.py / PreprocessRoboticArm.py)
     ===================================================================== */
  // image coordinates: x = world x, y(down) = world z; code flips y so the angle is counter-clockwise from +x
  const angleDeg = (rad_) => { let d = deg(rad_) % 360; if (d < 0) d += 360; return d; };
  // returns {hole:[{i, a}], falcon:[{i,a}]} sorted clockwise from the reference sticker (code: angle_difference)
  function detectRotor(rotY, occupied, ref = 'blue') {
    const refA = angleDeg(WS.STICK[ref] + rotY);
    const objs = WS.HOLES.map((h, i) => ({ i, a: angleDeg(h + rotY), cls: occupied.includes(i) ? 'falcon' : 'hole' }));
    objs.forEach((o) => { let d = refA - o.a; if (d < 0) d += 360; o.d = d; });
    objs.sort((p, q) => p.d - q.d);
    return { refA, hole: objs.filter((o) => o.cls === 'hole'), falcon: objs.filter((o) => o.cls === 'falcon') };
  }
  const robotPose = (task, a) => (task === 'Place' ? [-358.28, -540.6, 375.0, +a.toFixed(2), 186, 90] : [-358.28, -540.0, 190.0, +a.toFixed(2), 188.9, 90]);

  // Latent Mask R-CNN sampling model (illustrative): area-CV per class, clipped at 1, threshold 0.1
  function latentSample(kind, alphaDeg, n, rand) {
    const wrap = ((alphaDeg % 360) + 540) % 360 - 180; // -180..180, 0 = pellet facing the camera
    const visible = Math.abs(wrap) <= 110;
    const liq = [], pre = [];
    for (let k = 0; k < n; k++) {
      liq.push(40000 * (1 + 0.012 * SDL.gauss(rand)));
      if (kind === 'none') pre.push(0);
      else if (visible) pre.push(5600 * (1 + 0.02 * SDL.gauss(rand)));
      else pre.push(rand() < 0.22 ? 0 : Math.max(0, 13000 * (1 + 0.55 * SDL.gauss(rand))));
    }
    const cv = (arr) => { const m = arr.reduce((a, b) => a + b, 0) / arr.length; if (m <= 1e-6) return null; const s = Math.sqrt(arr.reduce((a, b) => a + (b - m) * (b - m), 0) / arr.length); return Math.min(1, s / m); };
    const cvL = cv(liq), cvP = cv(pre);
    const detected = cvP != null && pre.filter((x) => x > 0).length >= n / 2;
    const unc = { liquid: cvL };
    if (cvP != null) unc.precipitate = cvP;
    const high = Object.values(unc).some((v) => v >= 0.1);
    return { liq, pre, cvL, cvP, detected, high, visible, wrap, decision: high ? 'uncertain' : detected ? 'success' : 'failure' };
  }

  /* =====================================================================
     3. screen content
     ===================================================================== */
  const NB = '#0d8578';
  function scrIdle() { WS.screen({ title: '自適應奈米粒子洗滌平台', badge: 'vision + LLM', badgeColor: NB, lines: [{ t: '「Please wash my nanoparticles」', big: true }, { t: '＋「Nanoparticles synthesized with the following reagents …」' }, { t: ' ' }, { t: '① LLM（RAG）產生洗滌配方 → ② 加溶劑 → ③ 離心 → ④ 視覺判斷 → ⑤ 抽上清液', c: '#9fb3c3' }, { t: '失敗 → 把失敗資訊回饋給 LLM → 新配方', c: '#ffcf7a' }] }); }
  const RECIPE = (o) => [
    { t: '{ "process": {', mono: true },
    { t: `"Sequence": ["AddSolution","Centrifugation","RemoveLiquid"],`, mono: true, ind: 1 },
    { t: `"Solvents": ${JSON.stringify(o.solv)},`, mono: true, ind: 1, c: o.hl ? '#ffe08a' : null },
    { t: `"Solvents_Volume": ${JSON.stringify(o.vol)},`, mono: true, ind: 1, c: o.hl ? '#ffe08a' : null },
    { t: `"CentrifugationRPM": ${o.rpm}, "CentrifugationTime": ${o.time} },`, mono: true, ind: 1 },
    { t: `"ReasonofAnswer": { … }${o.fail ? ', "FailHistory": [ … ]' : ''} }`, mono: true, c: '#9fb3c3' },
  ];
  function scrRecipe(title, o, badge) { WS.screen({ title, badge: badge || 'TaskPlanner JSON', badgeColor: NB, lines: [{ t: o.desc || '', c: '#9fb3c3' }, ...RECIPE(o)] }); }

  /* =====================================================================
     4. scenarios
     ===================================================================== */
  const SOLV = { Ethanol: { k: 0, c: '#dff3ff' }, Acetone: { k: 1, c: '#f3f7d8' }, H2O: { k: 2, c: '#cfe9ff' }, Toluene: { k: 3, c: '#f2ead6' } };
  const idx = (t) => T.indexOf(t);
  // pick a tube from wherever it is; uncap it on the capping machine if needed (ends holding the tube)
  async function pickUncapped(t, id, detail = true) {
    if (WS.held() !== t) await WS.pick(t, id);
    if (t.capOn) {
      if (detail) { SDL.say('旋蓋機：管子放進夾頭，夾爪夾住蓋子、夾頭旋轉 → 蓋子放到綠色蓋子板', 'capping（示意）'); await WS.uncap(t, id, idx(t)); }
      else WS.setCap(t, false, idx(t));
    }
  }
  async function toCarriage(t, id) {
    if (WS.held() !== t) await WS.pick(t, id);
    await WS.place(t, WS.carriageSlot(), id);
    WS.carriage.attach(t.g);
  }
  async function fromCarriage(t, id) { SDL.scene.attach(t.g); await WS.pick(t, id); }
  async function recapAndStore(t, id, detail = true) {
    if (!t.capOn) {
      if (detail) { SDL.say('旋蓋機關蓋（離心、超音波前要蓋好）', 'capping（示意）'); await WS.recap(t, id, idx(t)); }
      else WS.setCap(t, true);
    }
    await WS.place(t, WS.tubeHome(idx(t)), id);
  }
  async function addSolution(id, t, solvents, o = {}) {
    await pickUncapped(t, id, o.capDetail !== false);
    SDL.say('手臂把 Falcon 管放到橫移滑軌（DeskLA）上', 'AddSolution');
    await toCarriage(t, id);
    await WS.home(id, 800);
    SDL.say('滑軌把管子送到手臂搆不到的分注站', 'DeskLA_To_Washing');
    await WS.moveLA(WS.LA.WASH, 1300, id);
    await WS.head(WS.HEAD.ADD, 700, id);
    for (const s of solvents) {
      const S = SOLV[s.n];
      SDL.say(`伺服馬達轉到「${s.n}」針頭 → 注射泵每次最多 5,000 µL，${s.ml} mL 分 ${Math.ceil(s.ml / 5)} 次打完`, 'XCaliburD.add');
      await WS.tipRotate(S.k, 400, id);
      const v0 = t.vol, d0 = t.disp;
      await tween(o.fast ? 600 : 1300, id, (e) => {
        WS.flow(WS.tipWorld(false), WS.W2(t.g, V(0, t.levelOf(t.vol) + 0.002, 0)), S.c);
        t.set({ vol: v0 + s.ml * e, disp: Math.max(d0, 0.25 + 0.75 * e) });
      }, 'lin');
      WS.flow(null);
    }
    await WS.head(WS.HEAD.UP, 600, id);
    await WS.tipRotate(0, 300, id);
    await WS.moveLA(WS.LA.HOME, 1200, id);
    await fromCarriage(t, id);
    if (o.store !== false) await recapAndStore(t, id, o.capDetail !== false);
  }
  function setRotorLabels(det) {
    const items = [];
    det.hole.forEach((o, k) => items.push({ t: 'H' + (k + 1), p: WS.rotorPos(o.i).add(V(0, 0.115, 0)) }));
    det.falcon.forEach((o, k) => items.push({ t: 'F' + (k + 1), p: WS.rotorPos(o.i).add(V(0, 0.135, 0)) }));
    WS.rotorLabels(items);
  }
  const occupied = () => T.filter((t) => t.inRotor != null).map((t) => t.inRotor);
  async function lookRotor(id) {
    const c = WS.cenCenter();
    await WS.arm.moveTo(c.clone().add(V(-0.04, 0.3, 0.0)), 1000, id, 'down', 0);
    WS.viewTo(c.clone().add(V(0, 0.005, 0)), 0.13);
  }
  async function loadCentrifuge(id, tubes, detailN = 2) {
    for (let k = 0; k < tubes.length; k++) {
      const t = tubes[k];
      const det = detectRotor(WS.rotor.rotation.y, occupied());
      const target = det.hole[0];
      if (k < detailN) {
        SDL.say(`把第 ${k + 1} 支管夾起 → 移到轉子正前方（rotor_front）拍照`, 'place_falcon_to_centri');
        await WS.pick(t, id);
        await lookRotor(id);
        setRotorLabels(det);
        SDL.say(`YOLACT 找到空孔、已放管、轉子中心；從藍色貼紙順時針排序 → 放進 H1（角度 ${target.a.toFixed(1)}°）`, 'YOLACT');
        await sleep(1300, id);
        WS.viewTo(null);
        await WS.place(t, WS.rotorPos(target.i), id);
      } else {
        t.g.position.copy(WS.rotorPos(target.i)); t.g.rotation.set(0, 0, 0);
      }
      t.inRotor = target.i;
    }
    WS.rotorLabels(null);
  }
  async function unloadCentrifuge(id, tubes, detailN = 1) {
    if (detailN > 0) { SDL.say('換成真空夾爪 VGC10（管子深陷在孔裡，從蓋子上方吸）', 'change_the_gripper_to_VCG'); await WS.changeTool('vgc10', id); }
    for (let k = 0; k < tubes.length; k++) {
      const det = detectRotor(WS.rotor.rotation.y, occupied());
      const f = det.falcon[0];
      const t = T.find((x) => x.inRotor === f.i);
      if (k < detailN) {
        await lookRotor(id);
        setRotorLabels(det);
        SDL.say(`YOLACT 找到 Falcon 管，依順時針順序先吸 F1（${f.a.toFixed(1)}°）`, 'pick_falcon_from_centri');
        await sleep(1200, id);
        WS.viewTo(null); WS.rotorLabels(null);
        t.inRotor = null;
        await WS.pick(t, id);
        SDL.say('先放進綠色漏斗對正，再吸起 → 放回管架', 'align holder');
        await WS.place(t, WS.FUNNEL, id);
        await WS.pick(t, id);
        await WS.place(t, WS.tubeHome(idx(t)), id);
      } else {
        t.inRotor = null; t.g.position.copy(WS.tubeHome(idx(t))); t.g.rotation.set(0, 0, 0);
      }
    }
    if (detailN > 0) { SDL.say('換回 RG6', 'change_the_gripper_to_RG6'); await WS.changeTool('rg6', id); }
  }
  // separation during spinning: success → clear supernatant + pellet; failure → stays turbid
  const separate = (tubes, ok) => (e) => tubes.forEach((t) => t.set(ok ? { disp: Math.max(0, 1 - e * 1.3), pellet: Math.min(1, e * 1.3) } : { disp: 1 - e * 0.12, pellet: 0 }));
  async function centrifugeRun(id, tubes, o = {}) {
    tubes.forEach((t) => { if (!t.capOn) WS.setCap(t, true); });
    await loadCentrifuge(id, tubes, o.detailIn != null ? o.detailIn : 2);
    await WS.home(id, 900);
    SDL.say(`線性致動器關門 → Arduino＋繼電器啟動離心：${o.rpm || 8000} rpm、${o.time || 1200} s（動畫加速）`, 'CentriStart');
    await WS.lid(false, 1300, id);
    await WS.spin(o.time || 1200, o.rpm || 8000, id, o.final, separate(tubes, o.ok !== false));
    SDL.say('離心結束，轉子停在隨機角度 → 開門', 'LA_OPEN');
    await WS.lid(true, 1300, id);
    await unloadCentrifuge(id, tubes, o.detailOut != null ? o.detailOut : 1);
  }
  async function viewPose(id) {
    // webcam looks down at ~35° from above-in-front of the tube (keeps the wrist clear of the pedestal and rail)
    const tube = WS.carriageSlot().add(V(0, 0.07, 0));
    const b = WS.arm.root.position;
    const dir = tube.clone().sub(b); dir.y = 0; dir.normalize();
    const tcp = tube.clone().addScaledVector(dir, -0.11).add(V(0, 0.08, 0));
    await WS.arm.moveTo(tcp, 1200, id, -rad(35), 0);
    WS.viewSide(WS.carriageSlot());
    return dir;
  }
  function pelletAlpha(t, camDir) {
    const a = t.inner.rotation.y;
    const p = V(Math.sin(a), 0, Math.cos(a));
    const toCam = camDir.clone().multiplyScalar(-1);
    return deg(Math.atan2(p.x * toCam.z - p.z * toCam.x, p.x * toCam.x + p.z * toCam.z));
  }
  async function inspect(id, t, kind, rand) {
    SDL.say('ViewPointAlgorithm：滑軌把管子送到拍照位置，手臂移到觀察姿勢', 'ViewPointAlgorithm');
    await toCarriage(t, id);
    await WS.home(id, 700);
    await WS.moveLA(WS.LA.WASH, 1200, id);
    let camDir = await viewPose(id);
    for (let attempt = 0; attempt <= 6; attempt++) {
      const r = latentSample(kind, pelletAlpha(t, camDir), 10, rand);
      const u = [`liquid ${r.cvL.toFixed(3)}`, r.cvP != null ? `precipitate ${r.cvP.toFixed(3)}` : 'precipitate —'].join('，');
      SDL.say(`Latent Mask R-CNN 取樣 10 個遮罩 → CV：${u} → ${r.decision === 'uncertain' ? '≥ 0.1，不確定' : r.decision === 'success' ? '有沉澱、確定 → 成功' : '沒有沉澱 → 失敗'}`, attempt ? `重拍第 ${attempt} 次` : '第一次拍照');
      await sleep(1700, id);
      if (r.decision !== 'uncertain') { WS.viewTo(null); return r.decision; }
      if (attempt === 6) break;
      SDL.say('不確定 → 滑軌移到手臂可及處；手臂夾住管子、最後一軸轉 60°、放回', `retry ${attempt + 1}/6`);
      WS.viewTo(null);
      await WS.home(id, 600);
      await WS.moveLA(WS.LA.VIEW, 900, id);
      SDL.scene.attach(t.g);
      await WS.pick(t, id, { local: true, lift: 0.02, ms: 900 });
      await WS.arm.rollTo(rad(60), 700, id);
      await WS.place(t, WS.carriageSlot(), id, { local: true, lift: 0.02, ms: 300 });
      t.inner.rotation.y += rad(60);
      WS.carriage.attach(t.g);
      await WS.arm.rollTo(0, 400, id);
      await WS.home(id, 600);
      await WS.moveLA(WS.LA.WASH, 900, id);
      camDir = await viewPose(id);
    }
    WS.viewTo(null);
    return 'failure';
  }
  async function removeLiquid(id, t) {
    SDL.say('成功 → 分注器下降，中央長針頭伸到沉澱上方；NEXT 泵抽走上清液（Filling 40 s，加速）', 'RemoveLiquid');
    await WS.arm.moveTo(WS.HOME, 1000, id, 'down', 0);
    await WS.head(WS.HEAD.REMOVE, 900, id);
    const v0 = t.vol, v1 = t.volAt(WS.REMOVE_LEVEL);
    await tween(1500, id, (e) => t.set({ vol: SDL.lerp(v0, v1, e) }));
    await WS.head(WS.HEAD.UP, 700, id);
  }
  async function backHome(id, t) {
    await WS.moveLA(WS.LA.HOME, 1200, id);
    await fromCarriage(t, id);
    await WS.place(t, WS.tubeHome(idx(t)), id);
  }

  async function runOverview(id) {
    WS.reset({ n: 6, vol: 6, mat: 'irru', disp: 1 });
    scrIdle(); SDL.say('使用者：「Please wash my nanoparticles」＋合成用試劑清單', 'user command'); await sleep(1600, id);
    WS.screen({ title: 'LLM：檢索文獻（RAG）', badge: 'OpenAI vector store', badgeColor: NB, lines: RAG_LINES(1), map: { k: 0 } });
    SDL.say('RAG：在向量資料庫找最相似的文獻，抽出洗滌方法', 'LLM'); await sleep(1200, id);
    WS.screen({ title: 'LLM：檢索文獻（RAG）', badge: 'cosine 相似度', badgeColor: NB, lines: RAG_LINES(2), map: { k: 6, showQ: true } }); await sleep(1600, id);
    scrRecipe('LLM 產生的洗滌配方（IrRu，CTAB）', { desc: '依程式模板與表 S4 組合的範例', solv: ['H2O', 'Ethanol'], vol: [20, 20], rpm: 8000, time: 1200 });
    await sleep(1400, id);
    await addSolution(id, T[0], [{ n: 'H2O', ml: 20 }, { n: 'Ethanol', ml: 20 }]);
    T.slice(1).forEach((t) => t.set({ vol: 46, disp: 1 }));
    SDL.say('其他 5 支管同樣開蓋、加溶劑、關蓋（略過動畫）', 'AddSolution ×6'); await sleep(700, id);
    await centrifugeRun(id, T, { detailIn: 2, detailOut: 1 });
    await pickUncapped(T[0], id);
    const res = await inspect(id, T[0], 'clear', SDL.rng(4));
    if (res === 'success') await removeLiquid(id, T[0]);
    await backHome(id, T[0]);
    await WS.home(id);
    SDL.lastDone = '一個循環：配方 → 加溶劑 → 離心（視覺放／取）→ 視覺判斷 → 抽上清液；依設定次數重複';
  }
  async function runCentrifuge(id) {
    WS.reset({ n: 6, vol: 40, disp: 1 });
    await centrifugeRun(id, T, { detailIn: 2, detailOut: 2 });
    await WS.home(id);
    SDL.lastDone = '放入 → 離心 → 停在隨機角度 → 重新偵測 → 依順時針順序取出；管內分成清澈上清液與深色沉澱';
  }
  async function runInspect(id, kind) {
    const ok = kind !== 'none';
    WS.reset({ n: 6, vol: 40, mat: 'qd', disp: ok ? 0 : 0.88, pellet: ok ? 1 : 0 });
    const t = T[0];
    const camDirGuess = WS.carriageSlot().sub(WS.arm.root.position); camDirGuess.y = 0; camDirGuess.normalize();
    const target = Math.atan2(camDirGuess.x, camDirGuess.z);
    if (kind === 'rear') t.inner.rotation.y = target + rad(10);
    if (kind === 'clear') t.inner.rotation.y = target + rad(100);
    await pickUncapped(t, id);
    const res = await inspect(id, t, ok ? 'clear' : 'none', SDL.rng(kind === 'rear' ? 9 : 2));
    if (res === 'success') await removeLiquid(id, t);
    else SDL.say('判定失敗 → 這一支不抽液，批號記進 failed_batches → 交給 LLM 產生新配方', 'failure');
    await sleep(900, id);
    await backHome(id, t);
    await WS.home(id);
    SDL.lastDone = res === 'success' ? '確認有沉澱 → 抽掉上清液' : '沒有沉澱 → 交給失敗回饋迴圈';
  }
  async function quickCentrifuge(id, tubes, ok, time) {
    tubes.forEach((t, k) => { if (!t.capOn) WS.setCap(t, true); t.inRotor = k; t.g.position.copy(WS.rotorPos(k)); t.g.rotation.set(0, 0, 0); });
    await WS.lid(false, 900, id);
    await WS.spin(time, 8000, id, null, separate(tubes, ok));
    await WS.lid(true, 900, id);
    tubes.forEach((t) => { t.inRotor = null; t.g.position.copy(WS.tubeHome(idx(t))); t.g.rotation.set(0, 0, 0); });
  }
  async function runFailure(id) {
    WS.reset({ n: 6, vol: 40, mat: 'irru', disp: 1 });
    scrRecipe('配方 1（IrRu，PVP）', { desc: '表 S4 RAG+LLM Recipe 1', solv: ['H2O', 'Ethanol'], vol: [20, 20], rpm: 8000, time: 1200 });
    SDL.say('PVP 包覆的 IrRu：照第一份配方（水＋乙醇）離心（放入與取出略過動畫）', 'Recipe 1'); await sleep(1400, id);
    await quickCentrifuge(id, T, false, 1200);
    await pickUncapped(T[0], id);
    const r1 = await inspect(id, T[0], 'none', SDL.rng(5));
    await backHome(id, T[0]);
    WS.screen({ title: '失敗回饋（Prompt C：Retry）', badge: 'FailHistory +1', badgeColor: '#b42318', lines: [{ t: 'fail_reason：Precipitate did not form', c: '#ff9a8f' }, { t: '上一次：H2O / Ethanol 20 / 20 mL，8000 rpm，1200 s', c: '#9fb3c3' }, { t: '策略：先換溶劑組合或大幅改比例（例：[20,20] → [30,10]）' }, { t: '　　　不夠再提高 RPM、延長時間' }, { t: '偏好降低膠體穩定性的極性非質子／分相溶劑系統' }] });
    SDL.say(`視覺判定：${r1 === 'failure' ? '沒有沉澱（失敗）' : r1} → 失敗原因＋上一份配方 → LLM`, 'failure feedback'); await sleep(2400, id);
    scrRecipe('配方 2（失敗回饋後）', { desc: '表 S4 RAG+LLM Recipe 2 — 丙酮介電常數較低，降低粒子間靜電排斥', solv: ['Ethanol', 'Acetone'], vol: [30, 10], rpm: 8000, time: 1800, hl: true, fail: true }, '新配方');
    SDL.say('同一批合成的另一支樣品（管 2）照新配方加乙醇＋丙酮', 'Recipe 2'); await sleep(1000, id);
    const t2 = T[1]; t2.set({ vol: 6, disp: 1 });
    await addSolution(id, t2, [{ n: 'Ethanol', ml: 30 }, { n: 'Acetone', ml: 10 }], { fast: true });
    await quickCentrifuge(id, [t2], true, 1800);
    t2.inner.rotation.y = rad(-20);
    await pickUncapped(t2, id);
    const r2 = await inspect(id, t2, 'clear', SDL.rng(6));
    if (r2 === 'success') await removeLiquid(id, t2);
    await backHome(id, t2);
    await WS.home(id);
    SDL.lastDone = '失敗 → LLM 改用乙醇＋丙酮 → 成功沉澱（Fig. 5c）';
  }
  async function runTour(id) {
    const stops = [['robot', [0.9, 1.6, 0.9, 0.02, 1.25, -0.06]], ['changer', [0.5, 1.55, 0.75, 0.0, 1.25, 0.2]], ['rack', [0.25, 1.35, 0.35, -0.14, 0.95, -0.4]], ['centrifuge', [1.35, 1.45, 0.75, 0.64, 1.0, 0.0]], ['doorAct', [1.6, 1.85, 0.75, 0.64, 1.6, -0.3]], ['rotor', [0.9, 1.45, 0.35, 0.64, 1.04, 0.0]], ['capper', [0.6, 1.05, 0.7, 0.25, 0.85, 0.2]], ['deskla', [-0.2, 1.15, 0.85, -0.45, 0.8, 0.17]], ['dispenser', [-0.25, 1.2, 0.7, -0.62, 1.0, 0.05]], ['pumps', [-0.5, 1.25, 0.35, -0.86, 0.9, -0.3]], ['bath', [-0.15, 1.2, 0.3, -0.5, 0.88, -0.27]], ['holderBlack', [0.25, 1.1, 0.95, 0.0, 0.8, 0.36]], ['funnel', [-0.05, 1.0, 0.85, -0.22, 0.82, 0.42]], ['gantry', [0.6, 1.4, 0.5, 0.3, 1.05, -0.48]]];
    for (const [k, cam] of stops) {
      SDL.showCard(k); SDL.highlight(k, 1500); SDL.say(SDL.INFO[k].n, '設備導覽');
      await SDL.fly(cam.slice(0, 3), cam.slice(3), 900);
      await sleep(2300, id);
    }
    SDL.hideCard();
    SDL.lastDone = '設備導覽結束：點任何設備可以再看說明';
  }
  async function tubeToBath(t, k, id) {
    await WS.pick(t, id);
    await WS.arm.moveTo(WS.BATH_VIA, 800, id, 'down', 0);
    await WS.place(t, WS.BATH[k], id);
    await WS.arm.moveTo(WS.BATH_VIA, 700, id, 'down', 0);
  }
  async function tubeFromBath(t, k, id) {
    await WS.arm.moveTo(WS.BATH_VIA, 800, id, 'down', 0);
    await WS.pick(t, id);
    await WS.arm.moveTo(WS.BATH_VIA, 700, id, 'down', 0);
    await WS.place(t, WS.tubeHome(idx(t)), id);
  }
  async function runSonic(id) {
    WS.reset({ n: 6, vol: 46, disp: 0.4, pellet: 0.6 });
    SDL.say('加溶劑後（蓋好）：把管子放進超音波槽，打散沉澱、溶出殘留雜質', 'sonicTask / Video S1 Disperse');
    for (let i = 0; i < 2; i++) await tubeToBath(T[i], i, id);
    for (let i = 2; i < 6; i++) T[i].g.position.copy(WS.BATH[i]);
    await WS.home(id, 900);
    WS.sonic(true); WS.screen({ title: 'SonorexDigitec.operate(set_time)', badge: 'sonication', badgeColor: NB, lines: [{ t: 'SI 的時間比較：每次 6 支、超音波 5 分鐘、離心 30 分鐘' }, { t: '沉澱重新分散到新溶劑 → 殘留物溶出', c: '#9fb3c3' }] });
    await tween(2200, id, (e) => T.forEach((t) => t.set({ disp: SDL.lerp(0.4, 1, e), pellet: 0.6 * (1 - e) })));
    WS.sonic(false);
    for (let i = 0; i < 2; i++) await tubeFromBath(T[i], i, id);
    for (let i = 2; i < 6; i++) T[i].g.position.copy(WS.tubeHome(i));
    await WS.home(id);
    SDL.lastDone = '沉澱重新分散在新溶劑中，準備下一次離心';
  }
  const RAG_LINES = (k) => [
    ['Step 1　用試劑組成查詢句', 'nanoparticles synthesized with the following reagents'],
    ['Step 2　vector store：cosine 相似度最高的文獻', '新文獻只要切塊、嵌入、加入索引'],
    ['Step 3　contextual compression 只留洗滌步驟', 'LLMChainExtractor（GPT-4o-mini，T = 0）'],
    ['Step 4　RAG 提示詞 → JSON 配方', '找不到文獻 → 只用 LLM 內部知識'],
  ].flatMap(([a, b], j) => [{ t: a, c: j + 1 === k ? '#ffe08a' : j + 1 < k ? '#7dffb0' : '#d6e0e8', bg: j + 1 === k ? '#3a3417' : null }, { t: b, c: '#9fb3c3', ind: 1 }]);
  async function runRAG(id) {
    WS.reset({ n: 6, vol: 6 });
    for (let k = 1; k <= 4; k++) {
      WS.screen({ title: 'RAG 配方生成', badge: `Step ${k}/4`, badgeColor: NB, lines: RAG_LINES(k), map: { k: k >= 2 ? 6 : 0, showQ: k >= 1 } });
      SDL.say(RAG_LINES(k)[(k - 1) * 2].t, 'Fig. 5a');
      await sleep(2600, id);
    }
    scrRecipe('輸出：TaskPlanner JSON', { desc: '依 WashingPrompt_RAG.txt 模板（示意）', solv: ['H2O', 'Ethanol'], vol: [20, 20], rpm: 8000, time: 1200 });
    SDL.lastDone = 'RAG 四步驟：查詢 → 檢索 → 壓縮抽取 → 生成 JSON';
  }
  // Video S1 order: Add Solution → Disperse → Centrifugation → Remove Supernatant
  async function runVideoS1(id) {
    WS.reset({ n: 6, vol: 6, mat: 'irru', disp: 1 });
    scrIdle();
    SDL.say('Video S1 0:05–1:30「Add Solution」', 'Video S1'); await sleep(1200, id);
    await addSolution(id, T[0], [{ n: 'H2O', ml: 20 }, { n: 'Ethanol', ml: 20 }]);
    T.slice(1).forEach((t) => t.set({ vol: 46, disp: 1 }));
    SDL.say('Video S1 1:35–2:30「Disperse」：管子放進超音波槽', 'Video S1'); await sleep(1000, id);
    for (let i = 0; i < 2; i++) await tubeToBath(T[i], i, id);
    for (let i = 2; i < 6; i++) T[i].g.position.copy(WS.BATH[i]);
    await WS.home(id, 900); WS.sonic(true); await sleep(1800, id); WS.sonic(false);
    for (let i = 0; i < 2; i++) await tubeFromBath(T[i], i, id);
    for (let i = 2; i < 6; i++) T[i].g.position.copy(WS.tubeHome(i));
    SDL.say('Video S1 2:35–5:35「Centrifugation」：放入 → 關門（致動器伸長）→ 離心時手臂待機 → 開門 → 取出', 'Video S1'); await sleep(1200, id);
    await centrifugeRun(id, T, { detailIn: 1, detailOut: 1 });
    SDL.say('Video S1 5:40–6:41「Remove Supernatant」：管子送到分注站抽上清液', 'Video S1'); await sleep(1000, id);
    await pickUncapped(T[0], id);
    await toCarriage(T[0], id);
    await WS.home(id, 700);
    await WS.moveLA(WS.LA.WASH, 1200, id);
    await removeLiquid(id, T[0]);
    await backHome(id, T[0]);
    await WS.home(id);
    SDL.lastDone = 'Video S1 的四段：Add Solution → Disperse → Centrifugation → Remove Supernatant';
  }

  /* =====================================================================
     5. widgets
     ===================================================================== */
  function mountRotor(el) {
    el.innerHTML = `<div class="wt">轉子影像 → 取放順序 ${codeT('照 yolact_CentriTask.py 的算法')}</div>
      <div class="ws">YOLACT 給出 hole／falcon／rotor 的方框；顏色用 HSV 閾值找貼紙。以轉子中心為原點算每個物件的角度，從參考貼紙<b>順時針</b>排序。</div>
      <canvas class="cv" width="760" height="460" id="roC"></canvas>
      <div class="row" style="margin-top:6px"><button class="act" id="roSpin" type="button">離心後隨機停下</button>
      <label>管數 <input type="range" id="roN" min="0" max="6" value="3"> <span id="roNv">3</span></label>
      <label>參考色 <select id="roRef"><option value="blue">藍（程式預設）</option><option value="red">紅</option><option value="yellow">黃</option></select></label>
      <label>任務 <select id="roTask"><option value="Place">Place（找空孔）</option><option value="Pick">Pick（找管子）</option></select></label></div>
      <div class="tw" id="roT"></div>`;
    const cv = $('#roC', el), ctx = cv.getContext('2d');
    let rot = 0.4;
    const draw = () => {
      const n = +$('#roN', el).value; $('#roNv', el).textContent = n;
      const ref = $('#roRef', el).value, task = $('#roTask', el).value;
      const occ = [...Array(n).keys()];
      const det = detectRotor(rot, occ, ref);
      const cx = 380, cy = 230, R = 150;
      ctx.fillStyle = '#2b2f33'; ctx.fillRect(0, 0, 760, 460);
      const gr = ctx.createRadialGradient(cx, cy, 40, cx, cy, 230); gr.addColorStop(0, '#d9dde0'); gr.addColorStop(1, '#7c858c');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, 225, 0, 7); ctx.fill();
      ctx.fillStyle = '#141619'; ctx.beginPath(); ctx.arc(cx, cy, 200, 0, 7); ctx.fill();
      const P = (a, r) => [cx + Math.cos(a) * r, cy - Math.sin(a) * r];
      // stickers
      const sc = { red: '#e5484d', blue: '#2f6fd6', yellow: '#f2c200' };
      Object.entries(WS.STICK).forEach(([k, a]) => { const [x, y] = P(a + rot, 178); ctx.fillStyle = sc[k]; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); if (k === ref) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); } });
      // holes / falcons
      const label = {};
      det.hole.forEach((o, k) => { label[o.i] = 'H' + (k + 1); });
      det.falcon.forEach((o, k) => { label[o.i] = 'F' + (k + 1); });
      WS.HOLES.forEach((h, i) => {
        const [x, y] = P(h + rot, R);
        const isF = occ.includes(i);
        ctx.fillStyle = isF ? '#25b39b' : '#050607'; ctx.beginPath(); ctx.arc(x, y, 34, 0, 7); ctx.fill();
        if (isF) { ctx.strokeStyle = '#1b8f7c'; ctx.lineWidth = 4; ctx.stroke(); }
        const want = (task === 'Place' && !isF) || (task === 'Pick' && isF);
        ctx.strokeStyle = isF ? '#7aa7ff' : '#b78cff'; ctx.lineWidth = 2; ctx.strokeRect(x - 40, y - 40, 80, 80);
        ctx.fillStyle = want ? '#7dffb0' : '#9aa6b2'; ctx.font = SDL.font(want ? 28 : 22, 700); ctx.textAlign = 'center'; ctx.fillText(label[i], x, y + 9); ctx.textAlign = 'left';
      });
      ctx.fillStyle = '#e18be0'; ctx.beginPath(); ctx.arc(cx, cy, 30, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = SDL.font(16, 600); ctx.textAlign = 'center'; ctx.fillText('rotor', cx, cy + 5); ctx.textAlign = 'left';
      // clockwise arrow from reference
      const ra = WS.STICK[ref] + rot;
      ctx.strokeStyle = 'rgba(214,224,120,.9)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(cx, cy, 212, -ra, -ra + 1.6, false); ctx.stroke();
      const [ax, ay] = [cx + Math.cos(-ra + 1.6) * 212, cy + Math.sin(-ra + 1.6) * 212];
      ctx.fillStyle = 'rgba(214,224,120,.9)'; ctx.beginPath(); ctx.arc(ax, ay, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#cfd6dc'; ctx.font = SDL.font(17, 500); ctx.fillText(`參考色 ${ref} 的角度 θ_ref = ${det.refA.toFixed(1)}°`, 16, 440);
      const list = task === 'Place' ? det.hole : det.falcon;
      $('#roT', el).innerHTML = list.length ? `<table class="t"><thead><tr><th>順序</th><th class="n">物件角度 θ</th><th class="n">Δθ = θ_ref − θ（負的 +360）</th><th>機器人姿勢 posx（程式）</th></tr></thead><tbody>${list.map((o, k) => `<tr${k === 0 ? ' style="background:var(--ok-soft)"' : ''}><td>${task === 'Place' ? 'H' : 'F'}${k + 1}</td><td class="n">${o.a.toFixed(2)}°</td><td class="n">${o.d.toFixed(2)}°</td><td><code>(${robotPose(task, o.a).join(', ')})</code></td></tr>`).join('')}</tbody></table><p class="legend-mini">綠色列 = 程式取 <code>[0]</code>，也就是這一次要放／取的位置。</p>` : '<p class="legend-mini">沒有符合的物件。</p>';
    };
    $('#roSpin', el).onclick = () => { rot = Math.random() * Math.PI * 2; draw(); };
    $$('input,select', el).forEach((x) => x.addEventListener('input', draw));
    draw();
  }
  function mountLatent(el) {
    el.innerHTML = `<div class="wt">Latent Mask R-CNN：取樣多個遮罩 → 量化不確定度 ${guess('合成影像與取樣模型；判斷流程照程式')}</div>
      <div class="ws">潛變數 z 取樣 n 次得到 n 個可能的遮罩；算每類的變異係數 CV = σ/μ。任何一類 CV ≥ 0.1 → 不確定 → 把管子轉 60° 再拍（程式最多重試 6 次）。</div>
      <div class="row"><label>情況 <select id="laK"><option value="rear">沉澱在背面（模糊）</option><option value="clear">沉澱在側面（清楚）</option><option value="none">沒有沉澱（離心失敗）</option></select></label>
      <label><input type="checkbox" id="laM" checked> 顯示遮罩</label><button class="act" id="laS" type="button">重新取樣</button><button class="act ghost" id="laR" type="button">轉 60° 再拍</button><button class="act ghost" id="laA" type="button">照程式自動跑</button></div>
      <canvas class="cv" width="760" height="420" id="laC" style="margin-top:6px"></canvas>
      <div id="laOut"></div><div id="laChart"></div>`;
    const cv = $('#laC', el), ctx = cv.getContext('2d');
    let alpha = 180, seed = 1, tries = 0, log = [];
    const setup = () => { const k = $('#laK', el).value; alpha = k === 'rear' ? 170 : 75; tries = 0; log = []; };
    const draw = () => {
      const kind = $('#laK', el).value === 'none' ? 'none' : 'p';
      const r = latentSample(kind, alpha, 10, SDL.rng(seed));
      const showM = $('#laM', el).checked;
      ctx.fillStyle = '#3a3d40'; ctx.fillRect(0, 0, 760, 420);
      [[150, '原始影像'], [520, 'Latent Mask R-CNN 推論']].forEach(([x0, title], panel) => {
        ctx.fillStyle = '#cfd6dc'; ctx.font = SDL.font(18, 600); ctx.textAlign = 'center'; ctx.fillText(title, x0 + 40, 26); ctx.textAlign = 'left';
        const x = x0, top = 50, w = 80, bodyH = 250, coneH = 40;
        // holder
        ctx.fillStyle = '#f3f3f1'; ctx.fillRect(x - 20, top + 170, w + 40, 150);
        // liquid: failure = still turbid (particle colour); success = clear, pale supernatant
        ctx.fillStyle = kind === 'none' ? '#e8762b' : '#f6d2ae'; ctx.globalAlpha = kind === 'none' ? 0.92 : 0.7;
        ctx.beginPath(); ctx.moveTo(x, top + 60); ctx.lineTo(x + w, top + 60); ctx.lineTo(x + w, top + bodyH); ctx.lineTo(x + w / 2, top + bodyH + coneH); ctx.lineTo(x, top + bodyH); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 2, top + 60); ctx.lineTo(x + w - 2, top + 60); ctx.stroke();
        // pellet streak (side) or blurred (rear)
        if (kind === 'none' && panel === 0) { ctx.fillStyle = '#ffffff'; ctx.font = SDL.font(16, 700); ctx.textAlign = 'right'; ctx.fillText('整管混濁、沒有沉澱', x - 10, top + 150); ctx.textAlign = 'left'; }
        if (kind !== 'none') {
          const side = Math.sin(rad(alpha));
          const px = x + w / 2 + side * (w / 2 - 8);
          ctx.globalAlpha = r.visible ? 1 : 0.4;
          ctx.fillStyle = '#8f2408';
          if (!r.visible) ctx.filter = 'blur(5px)';
          ctx.beginPath(); ctx.moveTo(px - 8, top + 170); ctx.lineTo(px + 8, top + 170); ctx.lineTo(x + w / 2 + 6, top + bodyH + coneH - 3); ctx.lineTo(x + w / 2 - 6, top + bodyH + coneH - 3); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(x + 6, top + bodyH + 6); ctx.lineTo(x + w - 6, top + bodyH + 6); ctx.lineTo(x + w / 2, top + bodyH + coneH - 2); ctx.closePath(); ctx.fill();
          if (r.visible) { ctx.strokeStyle = '#3a0d02'; ctx.lineWidth = 1.5; ctx.stroke(); }
          ctx.filter = 'none'; ctx.globalAlpha = 1;
          if (panel === 0) {
            ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.font = SDL.font(16, 700);
            ctx.beginPath(); ctx.moveTo(x - 4, top + 110); ctx.lineTo(x - 50, top + 110); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText('上清液', x - 54, top + 116);
            ctx.beginPath(); ctx.moveTo(x - 4, top + bodyH + 14); ctx.lineTo(x - 50, top + bodyH + 30); ctx.stroke(); ctx.fillText(r.visible ? '沉澱' : '沉澱（背面）', x - 54, top + bodyH + 36); ctx.textAlign = 'left';
          }
        }
        // tube outline + cap
        ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + bodyH); ctx.lineTo(x + w / 2, top + bodyH + coneH); ctx.lineTo(x + w, top + bodyH); ctx.lineTo(x + w, top); ctx.stroke();
        ctx.fillStyle = 'rgba(230,240,245,.8)'; ctx.fillRect(x - 6, top - 26, w + 12, 26);
        if (panel === 1 && showM) {
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = '#3ce06a'; ctx.fillRect(x - 6, top - 26, w + 12, 86);
          ctx.fillStyle = '#5a6cf0'; ctx.fillRect(x + 2, top + 60, w - 4, bodyH - 60);
          ctx.fillStyle = '#ff7a3a'; ctx.fillRect(x - 20, top + 170, 18, 150); ctx.fillRect(x + w + 2, top + 170, 18, 150);
          ctx.globalAlpha = 1;
          if (kind !== 'none') {
            const side = Math.sin(rad(alpha));
            r.pre.forEach((a, k) => {
              if (a <= 0) return;
              const s = Math.sqrt(a / 5600);
              const px = x + w / 2 + side * (w / 2 - 8);
              ctx.strokeStyle = `rgba(240,244,255,${r.visible ? 0.9 : 0.6})`; ctx.lineWidth = 1.5;
              ctx.beginPath(); ctx.moveTo(px - 7 * s, top + 250 - 100 * s); ctx.lineTo(px + 7 * s, top + 250 - 100 * s); ctx.lineTo(x + w / 2 + 4, top + bodyH + coneH - 4); ctx.lineTo(x + w / 2 - 4, top + bodyH + coneH - 4); ctx.closePath(); ctx.stroke();
            });
          }
          ctx.fillStyle = '#fff'; ctx.font = SDL.font(15, 600);
          ctx.fillText('falcon', x + w + 26, top - 6); ctx.fillText('liquid', x + w + 26, top + 90); ctx.fillText('holder', x + w + 26, top + 200);
          if (r.detected) ctx.fillText('precipitate', x + w + 26, top + 270);
          if (r.cvP != null) { ctx.fillStyle = r.cvP >= 0.1 ? '#ffd166' : '#9ff0c0'; ctx.font = SDL.font(18, 700); ctx.fillText(`Precipitate Uncertainty : ${r.cvP.toFixed(2)}`, x - 110, 400); }
        }
      });
      const pill = r.decision === 'uncertain' ? '<span class="pill mid">不確定（≥ 0.1）→ 轉 60° 再拍</span>' : r.decision === 'success' ? '<span class="pill ok">有沉澱 → 成功，抽上清液</span>' : '<span class="pill bad">沒有沉澱 → 失敗，交給 LLM</span>';
      $('#laOut', el).innerHTML = `<p>${pill}　沉澱相對相機的方位 ${r.wrap.toFixed(0)}°（|角度| ≤ 110° 看得清楚）　CV：liquid ${r.cvL.toFixed(3)}，precipitate ${r.cvP == null ? '—（沒有偵測到）' : r.cvP.toFixed(3)}${tries ? `　已重拍 ${tries} 次` : ''}</p>${log.length ? `<div class="out">${log.join('\n')}</div>` : ''}`;
      SDL.chart.lines($('#laChart', el), { title: '10 個取樣遮罩的沉澱面積（像素）— 對照 Fig. S13b', series: [{ name: '沉澱面積', pts: r.pre.map((a, k) => [k, a]), dots: true }], xName: '取樣編號', xLabel: '取樣編號', yDec: 0, xDec: 0, yMin: 0, yMax: 45000, height: 170, table: true });
      return r;
    };
    $('#laK', el).onchange = () => { setup(); seed++; draw(); };
    $('#laM', el).onchange = draw;
    $('#laS', el).onclick = () => { seed++; draw(); };
    $('#laR', el).onclick = () => { alpha += 60; tries++; seed++; draw(); };
    $('#laA', el).onclick = () => {
      setup();
      for (let k = 0; k <= 6; k++) {
        const r = latentSample($('#laK', el).value === 'none' ? 'none' : 'p', alpha, 10, SDL.rng(seed + k));
        log.push(`${k === 0 ? '第一次' : `retry ${k}/6`}：方位 ${(((alpha % 360) + 540) % 360 - 180).toFixed(0)}°，CV_pre = ${r.cvP == null ? '—' : r.cvP.toFixed(3)} → ${r.decision}`);
        if (r.decision !== 'uncertain') { log.push(r.decision === 'success' ? '→ return "success"' : '→ return "failure"'); break; }
        if (k === 6) { log.push('6 次仍不確定 → return "failure"'); break; }
        alpha += 60; tries++;
      }
      seed += tries; draw();
    };
    setup(); draw();
  }
  // RAG: tiny bag-of-words cosine similarity over illustrative documents
  const DOCS = [
    { t: '文獻 A：IrRu 合金觸媒（PVP，NaBH₄ 還原）', k: ['ruthenium', 'iridium', 'pvp', 'nabh4', 'ethanol', 'acetone'], wash: 'collected by centrifugation and washed three times with ethanol and acetone' },
    { t: '文獻 B：IrRu 奈米粒子（CTAB）', k: ['ruthenium', 'iridium', 'ctab', 'nabh4', 'water', 'ethanol'], wash: 'washed with water and ethanol, centrifuged at 8000 rpm' },
    { t: '文獻 C：NiFe LDH（PVP，共沉澱）', k: ['nickel', 'iron', 'nitrate', 'pvp', 'naoh', 'carbonate', 'water', 'ethanol'], wash: 'washed three times using deionized water and ethanol' },
    { t: '文獻 D：CdSe/CdS 量子點（oleate）', k: ['cadmium', 'selenium', 'oleic', 'octadecene', 'octanethiol', 'toluene', 'ethanol'], wash: 'precipitated with ethanol and redispersed in toluene' },
    { t: '文獻 E：Au 奈米粒子（檸檬酸）', k: ['gold', 'citrate', 'water'], wash: 'centrifuged and redispersed in water' },
  ];
  const MATS = {
    irru_pvp: { n: 'IrRu（PVP）', k: ['ruthenium', 'iridium', 'pvp', 'nabh4'], r: 'RuCl₃·xH₂O、IrCl₃·xH₂O、PVP、NaBH₄', recipe: { solv: ['H2O', 'Ethanol'], vol: [20, 20], rpm: 8000, time: 1200 } },
    irru_ctab: { n: 'IrRu（CTAB）', k: ['ruthenium', 'iridium', 'ctab', 'nabh4'], r: 'RuCl₃、IrCl₃、CTAB、NaBH₄（程式範例）', recipe: { solv: ['Ethanol', 'H2O'], vol: [20, 20], rpm: 8000, time: 1200 } },
    nife: { n: 'NiFe-LDH（PVP）', k: ['nickel', 'iron', 'nitrate', 'pvp', 'naoh', 'carbonate'], r: 'Ni(NO₃)₂、Fe(NO₃)₃、PVP、NaOH、Na₂CO₃', recipe: { solv: ['Ethanol', 'H2O'], vol: [20, 20], rpm: 8000, time: 1200 } },
    qd: { n: 'CdSe/CdS QD', k: ['cadmium', 'selenium', 'oleic', 'octadecene', 'octanethiol'], r: 'CdO、oleic acid、1-octanethiol、ODE、Cd-oleate', recipe: { solv: ['Toluene', 'Ethanol'], vol: [20, 20], rpm: 3000, time: 180 } },
  };
  function cosine(a, b) { const A = new Set(a), B = new Set(b); let dot = 0; A.forEach((x) => { if (B.has(x)) dot++; }); return dot / Math.sqrt(A.size * B.size); }
  function mountRAG(el) {
    el.innerHTML = `<div class="wt">RAG 四步驟互動 ${guess('文件與向量是示意；流程與提示詞選擇照程式')}</div>
      <div class="row"><label>材料 <select id="rgM">${Object.entries(MATS).map(([k, m]) => `<option value="${k}">${m.n}</option>`).join('')}</select></label>
      <label><input type="checkbox" id="rgU" checked> use_rag</label><label><input type="checkbox" id="rgF"> 有上一份失敗配方</label></div>
      <div id="rgO"></div>`;
    const draw = () => {
      const m = MATS[$('#rgM', el).value], useRag = $('#rgU', el).checked, failed = $('#rgF', el).checked;
      const sims = DOCS.map((d) => ({ d, s: cosine(m.k, d.k) })).sort((a, b) => b.s - a.s);
      const top = sims[0];
      const found = top.s > 0.2;
      const mode = failed ? 'C（Retry：WashingPrompt_failureloop.txt）' : useRag && found ? 'A（RAG：WashingPrompt_RAG.txt）' : 'B（Only LLM：WashingPrompt_Non.txt）';
      const doc = 6000, size = 800, stride = 400, nChunks = Math.ceil((doc - size) / stride) + 1, hit = 7;
      $('#rgO', el).innerHTML = `
        <h4>Step 1　查詢</h4><div class="out">The material was synthesized using precursors: ${esc(m.r)}</div>
        <h4>Step 2　向量檢索（cosine 相似度）</h4>
        <table class="t"><tbody>${sims.map((x, i) => `<tr${i === 0 ? ' style="background:var(--ok-soft)"' : ''}><td>${x.d.t}</td><td class="n">${x.s.toFixed(3)}</td></tr>`).join('')}</tbody></table>
        <p class="legend-mini">這裡用關鍵字集合的 cosine 相似度示範；實際是 OpenAI 嵌入向量（程式用 text-embedding-3-large）。</p>
        <h4>切塊：800 tokens、重疊 400</h4>
        <svg viewBox="0 0 420 ${30 + nChunks * 7}" style="width:100%;height:auto">${[...Array(nChunks)].map((_, i) => `<rect x="${10 + (i * stride / doc) * 400}" y="${8 + i * 7}" width="${(size / doc) * 400}" height="5" rx="2" style="fill:${i === hit || i === hit + 1 ? 'var(--s3)' : 'var(--s1)'};opacity:${i === hit || i === hit + 1 ? 1 : 0.35}"></rect>`).join('')}<text x="10" y="${24 + nChunks * 7}" class="lab" style="fill:var(--muted);font-size:11px">一篇 ${doc} tokens 的文獻 → ${nChunks} 塊；綠色 = 含洗滌步驟的塊（重疊讓句子不被切斷）</text></svg>
        <h4>Step 3　Contextual compression 抽出</h4><div class="out">${useRag && found ? esc(top.d.wash) : '（use_rag = False 或找不到 → cited_text 不使用）'}</div>
        <h4>Step 4　選提示詞 → 生成</h4>
        <p>程式的判斷：有 previous_recipe → <b>C</b>；否則 use_rag 且找到文獻 → <b>A</b>；否則 → <b>B</b>。這次：<span class="pill ok">${mode}</span></p>
        <div class="out">{
  "metadata": { "subject": "CentrifugationTask", "BatchSize": 6, "NumberofCentrifugation": 3,
                "PriorityReferenceColor": "Blue", "Constraints_Solvents_Volume": 40,
                "InstalledSolvent": [ … ], "mode_type": "virtual" },
  "process":  { "Sequence": ["AddSolution", "Centrifugation", "RemoveLiquid"],
                "Solvents": ${JSON.stringify(m.recipe.solv)}, "Solvents_Volume": ${JSON.stringify(m.recipe.vol)},
                "CentrifugationRPM": ${m.recipe.rpm}, "CentrifugationTime": ${m.recipe.time} },
  "ReasonofAnswer": { "Solvents": "…", "Solvents_Volume": "…", "CentrifugationRPM": "…", "CentrifugationTime": "…" },
  "Reference": { "Document": "…", "Cited_Text": "…" }
}</div><p class="legend-mini">JSON 欄位照程式模板；數值取自 SI 表 S3–S5 的第一份配方，用來示範格式。</p>`;
    };
    $$('input,select', el).forEach((x) => x.addEventListener('input', draw)); draw();
  }
  function mountFail(el) {
    const S = [
      { h: '輸入（IrRu，PVP）', b: 'RuCl₃·xH₂O 0.053 mmol、IrCl₃·xH₂O 0.106 mmol、PVP 45 mg、乙醇（反溶劑）8 mL、0.3 M NaBH₄ 4 mL（SI 合成步驟）。' },
      { h: '配方 1（RAG+LLM）', b: 'H₂O / EtOH 20 / 20 mL，8,000 rpm，1,200 s，2×（表 S4）' },
      { h: '離心 → 視覺：沒有沉澱', b: 'Latent Mask R-CNN 沒有偵測到 precipitate，不確定度低 → <b>失敗</b>。程式把 <code>"Precipitate did not form"</code>（或 failed_batches）當成 fail_reason。' },
      { h: '失敗提示詞（Prompt C）', b: '上一份 TaskPlanner JSON ＋ fail_reason ＋ FailHistory（累積的失敗紀錄）。策略：先換溶劑組合或大幅改比例（不重複完全相同的組合與比例），不夠再提高 RPM／時間；部分聚集 → 保留溶劑、加 RPM／時間。' },
      { h: '配方 2', b: 'EtOH / Acetone 30 / 10 mL，8,000 rpm，1,800 s，3× → <b>成功沉澱</b>。理由：丙酮介電常數較低，降低粒子間的靜電排斥，有利沉降。' },
    ];
    let k = 0;
    const draw = () => {
      el.innerHTML = `<div class="wt">IrRu（PVP）失敗回饋：逐步看 ${fig('Fig. 5c')} ${fig('表 S4')}</div>
      <div class="row"><button class="act ghost" data-d="-1" type="button" ${k === 0 ? 'disabled' : ''}>← 上一步</button><button class="act" data-d="1" type="button" ${k === S.length - 1 ? 'disabled' : ''}>下一步 →</button><span class="legend-mini">${k + 1} / ${S.length}</span></div>
      <ol class="steps">${S.map((s, i) => `<li style="opacity:${i <= k ? 1 : 0.35}"><b>${s.h}</b><br>${s.b}</li>`).join('')}</ol>`;
      $$('[data-d]', el).forEach((b) => (b.onclick = () => { k = SDL.clamp(k + +b.dataset.d, 0, S.length - 1); draw(); }));
    };
    draw();
  }
  function mountPL(el) {
    el.innerHTML = `<div class="wt">PL 光譜與 I<sub>sub</sub>/I<sub>main</sub> ${guess('峰形是示意：只用表 S5、S6 的比值畫高斯峰')}</div>
      <div class="row"><label>批次與配方 <select id="plS">
        <option value="535|0.037|RAG+LLM R1">535 nm 批：RAG+LLM 配方 1（0.037）</option>
        <option value="535|0.007|RAG+LLM R2">535 nm 批：RAG+LLM 配方 2（0.007）</option>
        <option value="535|0.001|Human">535 nm 批：人工（0.001）</option>
        <option value="550|0.060|未洗 / LLM only R1">550 nm 批：未洗 ≈ LLM only R1（0.060）</option>
        <option value="550|0.030|LLM only R2">550 nm 批：LLM only 配方 2（0.030）</option>
        <option value="550|0.023|LLM only R3">550 nm 批：LLM only 配方 3（0.023）</option>
        <option value="550|0.020|RAG+LLM R2">550 nm 批：RAG+LLM 配方 2（0.020）</option>
        <option value="550|0.017|Human">550 nm 批：人工（0.017）</option></select></label></div><div id="plC"></div>`;
    const draw = () => {
      const [sub, ratio, name] = $('#plS', el).value.split('|');
      const g = (x, mu, s) => Math.exp(-0.5 * ((x - mu) / s) ** 2);
      const pts = []; for (let x = 480; x <= 680; x += 2) pts.push([x, g(x, 605, 14) + +ratio * g(x, +sub, 11)]);
      SDL.chart.lines($('#plC', el), { title: `正規化 PL（${name}）`, sub: `副峰 ${sub} nm 高度 = I<sub>sub</sub>/I<sub>main</sub> = ${ratio}；主峰 605 nm`, series: [{ name: 'PL', pts, area: true }], refs: [{ x: +sub, label: `${sub} nm` }, { x: 605, label: '605 nm' }], xName: '波長 (nm)', xLabel: '波長 (nm)', yLabel: '正規化強度', xDec: 0, yDec: 2, yMax: 1.1, xMin: 480, xMax: 680, height: 200, table: false });
    };
    $('#plS', el).onchange = draw; draw();
  }
  function mountThroughput(el) {
    el.innerHTML = `<div class="wt">累計處理量：自動（24/7）vs 人工（平日 9–18 點）${guess('依 SI Fig. S10 的文字假設重算')}</div>
      <div class="row"><label>自動一輪 <input type="number" id="tpA" value="93" min="30" max="200" style="width:60px"> 分</label><label>人工一輪 <input type="number" id="tpM" value="60" min="20" max="200" style="width:60px"> 分</label><label>每輪 <input type="number" id="tpN" value="6" min="1" max="12" style="width:50px"> 支</label></div>
      <div id="tpC"></div><div id="tpO"></div>`;
    const draw = () => {
      const a = +$('#tpA', el).value, mm = +$('#tpM', el).value, n = +$('#tpN', el).value;
      const H = 24 * 7, auto = [], man = [];
      let ca = 0, cm = 0;
      for (let h = 0; h <= H; h += 0.5) {
        ca = Math.floor((h * 60) / a) * n;
        const day = Math.floor(h / 24), hr = h % 24;
        let done = 0;
        for (let d = 0; d <= Math.min(day, 4); d++) {
          const startH = d * 24 + 9, endH = d * 24 + 18;
          const t = Math.min(h, endH) - startH;
          if (t > 0) done += Math.floor((t * 60) / mm);
        }
        cm = done * n;
        auto.push([h / 24, ca]); man.push([h / 24, cm]);
      }
      SDL.chart.lines($('#tpC', el), { title: '一週累計處理的樣品數', series: [{ name: '自動平台', pts: auto }, { name: '人工', pts: man }], bands: [0, 1, 2, 3, 4].map((d) => ({ x0: d + 18 / 24, x1: d + 1 + 9 / 24 })).concat([{ x0: 4 + 18 / 24, x1: 7 }]), xName: '天', xLabel: '天（週一 0 點起；灰底 = 非上班時間）', xDec: 1, yDec: 0, xMin: 0, xMax: 7, height: 200 });
      $('#tpO', el).innerHTML = stats([['自動：一週', `${ca} 支`, `${a} 分／輪`], ['人工：一週', `${cm} 支`, `${mm} 分／輪，平日`], ['倍數', `${(ca / Math.max(1, cm)).toFixed(1)}×`, '需要持續有樣品供應']]);
    };
    $$('input', el).forEach((x) => x.addEventListener('input', draw)); draw();
  }

  /* =====================================================================
     6. chapters
     ===================================================================== */
  const CAM = {
    over: [1.45, 1.75, 1.75, 0.0, 0.98, 0.0], cen: [1.25, 1.65, 0.95, 0.55, 1.0, 0.0], rotor: [0.85, 1.55, 0.45, 0.64, 1.02, 0.0],
    disp: [-0.1, 1.3, 0.9, -0.52, 0.95, 0.1], screen: [-0.3, 1.6, 0.85, -0.3, 1.55, -0.54], llm: [-0.62, 1.62, 0.72, -0.3, 1.68, -0.54],
    bench: [0.9, 1.35, 1.35, 0.0, 0.9, 0.2], bath: [-0.05, 1.3, 0.55, -0.48, 0.9, -0.2],
  };
  const chapters = [
    {
      id: 'overview', t: '總覽：會看、會想的洗滌平台', sec: 'Abstract · Fig. 1', en: 'Overview', cam: CAM.over,
      enter: () => { WS.reset({ vol: 6 }); scrIdle(); },
      html: () => `
        <div class="box key"><span class="bt">一句話</span>把奈米粒子的<b>離心洗滌</b>（加溶劑 → 離心 → 抽上清液，重複）做成全自動、而且能隨情況調整：用<b>視覺 AI</b>處理「看」的變化（離心機孔位每次不同、沉澱看不清楚），用<b>LLM</b>處理「想」的變化（配方怎麼定、失敗了怎麼改）。</div>
        ${act('play', '▶ 播放一個完整循環（濃縮版）')}
        <h3>兩種「適應力」</h3>
        <table class="t"><tr><th>視覺適應 visual adaptivity</th><td>偵測分散液或沉澱外觀的細微變化：YOLACT 即時找離心機孔位；Latent Mask R-CNN 判斷有沒有沉澱並量化不確定度。</td></tr>
        <tr><th>認知適應 cognitive adaptivity</th><td>處理沉降不完全、分相等失敗：RAG 檢索文獻產生配方，失敗時把結果回饋給 LLM 修正。</td></tr></table>
        <h3>流程 ${fig('Fig. 1')}</h3>
        <ol class="steps"><li>使用者：「Please wash my nanoparticles」＋「Nanoparticles synthesized with the following reagents」</li><li>LLM 用 RAG 檢索相關文獻 → 產生洗滌配方（溶劑種類與體積、離心轉速與時間）</li><li>規劃動作並執行：加溶劑 → 離心 → 抽上清液，依使用者設定的次數重複</li><li>視覺系統：找 Falcon 管位置、判斷分相是否成功</li><li>失敗 → 結果回饋給 LLM → 修正配方（閉環，不需人介入）</li></ol>
        <h3>關鍵數字</h3>
        ${stats([['離心機取放成功率', '100%', '60 次（10 輪 × 6 支）'], ['YOLACT mAP', '99.99%', 'IoU 0.5'], ['沉澱判斷', '45 張', '各種沉澱影像都正確處理'], ['Latent 分割 mAP', '86.3%', '386 張測試影像'], ['文獻檢索命中', '96%', '洗滌方法 94%、溶劑 90%'], ['驗證材料', '3 類', 'NiFe-LDH、IrRu、CdSe/CdS QD']])}
        <div class="box note"><span class="bt">怎麼用這一頁</span>左邊依論文章節（含 Supporting Information）排；中間 3D 可拖曳、點設備看說明；標 ${guess()} 是本頁的示意，${mine()} 是我的解讀，${codeT()} 來自官方程式碼。</div>
        <div class="src">原文：Lee, Kim, Lee, Gwak, Kim, Kim, Yoo, Yu, Oh, Sohn, Han. <i>Chemical Engineering Journal</i> 543 (2026) 178469。開放取用（CC BY-NC 4.0）。本頁為非商業學習用的改寫與示意。</div>`,
      acts: { play: runOverview },
    },
    {
      id: 'intro', t: '動機：為什麼洗滌很難自動化', sec: '§1 Introduction', en: 'Why washing needs adaptivity', cam: CAM.bench,
      enter: () => { WS.reset({ vol: 40, pellet: 1, disp: 0 }); scrIdle(); },
      html: () => `
        <h3>現況</h3>
        <p>自動化在反應篩選、材料合成這類<b>預先定義、重複</b>的工作最成功；真實實驗需要依情況做決定，規則式自動化很難做到。</p>
        <h3>兩個障礙</h3>
        <ul><li><b>成本</b>：自動化硬體很貴，多數實驗室負擔不起。全自動離心機有市售，但貴又不彈性。</li>
        <li><b>偏離實務</b>：為了配合自動化而改實驗步驟，會讓結果的可靠性與可解釋性受質疑。</li></ul>
        <p>→ 不要用固定、高成本的自動化，而是建立能隨環境調整的「自適應實驗環境」。化學實驗室是動態的：物體位置、光線、容器方向、分離效率每次都不同，單純的 XYZ 平台或預錄的手臂動作不夠。</p>
        <h3>為什麼是離心洗滌</h3>
        <p>合成後的樣品要先處理才能準確表徵；其中<b>離心洗滌</b>直接影響後續表徵的準確度。洗滌方法還有過濾、透析、磁分離，效率取決於粒徑、表面性質、聚集傾向；<b>離心</b>依粒徑與密度差分離、效率高，適合需要高純度的觸媒與量子點，所以本研究採用離心。</p>
        <h3>看起來簡單，其實要求很高</h3>
        <ul><li>每次離心後，轉子停的位置不同 → 要能偵測<b>孔位</b>。</li><li>要分辨 Falcon 管裡的<b>上清液與沉澱</b>。</li><li>遇到沉降不完全、分相失敗 → 要能<b>推理並調整</b>。</li></ul>
        <h3>這篇的做法與驗證</h3>
        <p>整合電腦視覺、LLM、機器人運動規劃；以 NiFe-LDH、IrRu 雙金屬粒子、CdSe/CdS 量子點驗證，和人工洗滌、未洗滌比較：再現性相當或更好、殘留有機／無機物去除更好、材料性能提升。</p>`,
    },
    {
      id: 'hardware', t: '硬體平台', sec: '§2.1 · Fig. 2 · SI Fig. S1–S9 · Table S1', en: 'Automated hardware platform', cam: CAM.over,
      enter: () => { WS.reset({ vol: 6 }); scrIdle(); },
      html: () => `
        ${act('tour', '▶ 設備導覽（逐一飛過去看說明）')}
        <table class="t"><thead><tr><th>設備</th><th>型號／做法</th></tr></thead><tbody>
        <tr><td><a href="#" data-card="robot">6 軸手臂</a></td><td>Doosan Robotics M0609（Fig. S1）</td></tr>
        <tr><td><a href="#" data-card="changer">工具交換器</a></td><td>TripleA Robotics WINGMAN：<a href="#" data-card="rg6">OnRobot RG6</a> ↔ <a href="#" data-card="vgc10">VGC10 真空夾爪</a>（Fig. S2a）</td></tr>
        <tr><td><a href="#" data-card="webcam">相機</a></td><td>Logitech BRIO 4K，裝在手臂上（Fig. S2b）</td></tr>
        <tr><td><a href="#" data-card="dispenser">多頭分注器</a></td><td>線性致動器（垂直 350 mm）＋ MG996R 伺服旋轉針頭座；中央 1 支抽液、周圍 4 支注液；Cavro XCalibur 注射泵、NEXT 液體泵（Fig. S3）</td></tr>
        <tr><td><a href="#" data-card="deskla">橫移致動器</a></td><td>把容器送到手臂搆不到的分注站（Fig. S4）</td></tr>
        <tr><td><a href="#" data-card="centrifuge">離心機</a></td><td>Hanil Scientific Combi R515；Arduino＋繼電器序列控制；<a href="#" data-card="doorAct">牆上線性致動器</a>開關門（Fig. S5）：開門時縮短、貼著打開的門；關門時伸長成斜線（Video S1）</td></tr>
        <tr><td><a href="#" data-card="gantry">XYZ 致動器</a></td><td>Video S1 手臂後方的黑色龍門架；程式 <code>transfer_liquid()</code> 經 TCP 呼叫它轉移樣品（正文未描述）</td></tr>
        <tr><td><a href="#" data-card="bath">超音波槽</a></td><td>BANDELIN SONOREX DIGITEC；3D 列印架一次 6 支（Fig. S6）</td></tr>
        <tr><td>架子</td><td><a href="#" data-card="funnel">綠：對正漏斗</a>、<a href="#" data-card="holderBlack">黑：Falcon 管</a>、<a href="#" data-card="holderOrange">橘：小瓶</a>（Fig. S7）</td></tr>
        <tr><td><a href="#" data-card="capper">旋蓋機</a></td><td>藍色夾頭固定、黑色本體旋轉開關蓋、綠色板放蓋子（Fig. S8）</td></tr></tbody></table>
        <h3>分注精度 ${fig('Fig. S9')} ${fig('Table S1')}</h3>
        <p>四種溶劑各打 5 mL、重複 20 次，秤重再用密度換算體積。內文：標準差 &lt; 0.004 mL。</p>
        <div class="tw"><table class="t"><thead><tr><th>溶劑</th><th class="n">密度 (g/mL)</th><th class="n">平均 (g)</th><th class="n">SD (g)</th><th class="n">→ 平均體積 (mL)</th><th class="n">→ SD (mL)</th></tr></thead><tbody>
        ${PUMP.map((p) => `<tr><td>${p.s}</td><td class="n">${p.rho}</td><td class="n">${p.mean}</td><td class="n">${p.sd}</td><td class="n">${(p.mean / p.rho).toFixed(3)}</td><td class="n">${(p.sd / p.rho).toFixed(4)}</td></tr>`).join('')}</tbody></table></div>
        <div id="cPump"></div>
        <div class="box note"><span class="bt">${mine('細節觀察（最後兩欄是我換算的）')}</span>表 S1 的 SD 以<b>克</b>計時都 &lt; 0.004 g；換算成 mL 後甲苯 0.0045、丙酮 0.0051 mL，略高於內文的 0.004 mL。另外平均值換算成體積是 4.80–5.12 mL，跟 5 mL 有幾 % 的差：表 S1 主要展示<b>重複性</b>（precision），不是準確度。</div>`,
      mount: (b) => SDL.chart.bars($('#cPump', b), { title: '每次 5 mL 的重複性（SD，換算成 µL）', cats: ['水', '甲苯', '乙醇', '丙酮'], series: [{ name: 'SD', vals: PUMP.map((p) => +(1000 * p.sd / p.rho).toFixed(2)) }], unit: 'µL', dec: 2, yLabel: 'µL' }),
      acts: { tour: runTour },
    },
    {
      id: 'workflow', t: '工作流程：加液 → 離心 → 抽液', sec: '§2.1 · Fig. 2 · WashingTask', en: 'Three-step washing loop', cam: CAM.bench,
      enter: () => { WS.reset({ vol: 6 }); scrIdle(); },
      html: () => `
        <p>${fig('Fig. 2')} 三步驟洗滌：<b>加溶液 → 離心 → 移除上清液</b>；視覺確認容器是否正確放進離心機、離心是否成功，才進行下一步。這個循環依使用者設定的次數重複。超音波槽在加溶劑後打散沉澱。</p>
        <div class="acts">${act('add', '▶ 加溶劑（一支管）')}${act('sonic', '▶ 超音波分散', true)}</div>
        <h3>程式的主流程 ${codeT('PreprocessingIntegrateScripts_Agent.py')}</h3>
        <ol class="steps">
        <li><b>transfer_liquid</b>：小瓶 → XYZ 致動器，透過 TCP 呼叫 <code>PRE_XYZ_Actuator/TransferLiquid/…</code></li>
        <li><b>add_solution</b>（每支管）：管架 → 滑軌 → 分注站 → 分注器下降 → 伺服轉到該溶劑的針頭 → XCalibur 注射泵（每次最多 5,000 µL，流速 40,000）→ 回原位 → 放回管架</li>
        <li><b>centrifugation</b>：6 支用視覺放進轉子 → 關門 → <code>CentriStart(set_time)</code> → 開門 → 換 VGC10 → 用視覺取出 → 換回 RG6</li>
        <li><b>remove_liquid</b>（每支管）：滑軌送到拍照位置 → <code>ViewPointAlgorithm</code> → 成功就抽上清液（<code>Filling(target_time=40, target_volume=60)</code>），失敗記下批號</li>
        <li>有失敗 → <code>handle_failure_with_LLM()</code> 產生新配方（存成 JSON）→ 用新配方再跑一次</li></ol>
        <div class="box note"><span class="bt">開關蓋 ${guess()}</span>分注針頭要伸進管口，所以加溶劑、抽上清液前要開蓋；離心與超音波時管子要蓋好（SI Fig. S6、S11 與 Video S1、S3 的管子都有紅蓋）。論文沒寫開關蓋的時機，本頁用旋蓋機（Fig. S8）在這兩個時間點開／關蓋。</div>
        <div class="box note"><span class="bt">${mine('程式觀察')}</span><code>sonicTask()</code> 有寫但主程式沒呼叫；配方的 <code>NumberofCentrifugation</code>（3 次）在這支腳本裡也沒有明確的迴圈，主程式是「跑一輪＋失敗時重跑一輪」。實際的循環次數控制可能在其他排程程式。</div>
        <h3>溶劑對應 ${codeT()}</h3>
        <table class="t"><tr><th>Ethanol</th><td>XCalibur 位址 1</td></tr><tr><th>Acetone</th><td>位址 2</td></tr><tr><th>H₂O</th><td>位址 5</td></tr></table>`,
      acts: { add: async (id) => { WS.reset({ vol: 6 }); await addSolution(id, T[0], [{ n: 'H2O', ml: 20 }, { n: 'Ethanol', ml: 20 }]); await WS.home(id); SDL.lastDone = '加溶劑完成：H₂O 20 mL + Ethanol 20 mL'; }, sonic: runSonic },
    },
    {
      id: 'videos', t: 'SI 影片 S1–S3', sec: 'Supporting Information · Video S1–S3', en: 'Supplementary videos', cam: CAM.over,
      enter: () => { WS.reset({ vol: 6, disp: 1 }); scrIdle(); },
      html: () => `
        <p>論文附了三支影片（mmc2–mmc4）。影片本身不放在本站，請到<a href="https://doi.org/10.1016/j.cej.2026.178469" target="_blank" rel="noopener">論文頁面</a>的 Appendix A（Supplementary data）觀看；這裡整理每支影片的內容與時間點，並用 3D 依相同順序重演。</p>
        ${act('s1', '▶ 依 Video S1 的順序播放（4 段）')}
        <h3>Video S1：NANOPARTICLE WASHING SYSTEM DEMO（6 分 41 秒）</h3>
        <p class="legend-mini">直式手機畫面，左下角有段落標題。對應內文「Video S1 shows the operation of each hardware component」。</p>
        <div class="tw"><table class="t"><thead><tr><th>時間</th><th>段落</th><th>影片中的動作</th></tr></thead><tbody>
        <tr><td>0:00</td><td>標題</td><td>NANOPARTICLE WASHING SYSTEM DEMO</td></tr>
        <tr><td>0:05–1:30</td><td><b>Add Solution</b></td><td>手臂從前方管架取管 → 放到滑軌的容器座 → 滑軌把管子送到左前方的分注器注入溶劑 → 送回、放回；多支管依序進行</td></tr>
        <tr><td>1:35–2:30</td><td><b>Disperse</b></td><td>手臂把管子放進左後方的超音波槽（槽緣貼黃色膠帶），超音波後取回</td></tr>
        <tr><td>2:35–2:50</td><td><b>Centrifugation</b>：放入、關門</td><td>手臂把管子放進轉子；牆上的致動器<b>伸長</b>，把門往前推下關上</td></tr>
        <tr><td>2:50–4:30</td><td>離心中</td><td>門關著、致動器呈長斜線；手臂停在超音波槽上方的待機姿勢</td></tr>
        <tr><td>4:35–5:35</td><td>開門、取出</td><td>致動器<b>縮回</b>把門拉開（打開後致動器幾乎貼著門）；手臂伸進離心機逐支取出、放到前方的架子</td></tr>
        <tr><td>5:40–6:41</td><td><b>Remove Supernatant</b></td><td>管子放到滑軌 → 送到分注器抽上清液 → 送回</td></tr></tbody></table></div>
        <div class="box note"><span class="bt">${mine('影片觀察')}</span>影片解析度只有 560 × 412、主體是直式畫面，取出時用的是哪一支夾爪、針頭的深度等細節看不清楚，本頁不從影片下結論，這些仍依論文與程式碼。影片中的管子都戴紅色蓋子；手臂後方還有一座黑色 XYZ 龍門架（3D 已加入）。</div>
        <h3>Video S2：即時偵測與排序（6 秒）</h3>
        <p>2 × 2 畫面：左邊 YOLACT 推論（紫色遮罩、F／H 編號與角度），右邊原始影像；夾爪手指在畫面下緣。細節見 <a href="#" data-ch="centri">離心機視覺</a>。</p>
        <h3>Video S3：Centrifugation Task 反覆測試（49 秒，縮時）</h3>
        <p>標題「Cycle 1–5」：每輪放入 6 支 → 關門 → 離心 → 開門 → 取出。對應內文 10 輪 × 6 支、100% 成功的可靠度測試（影片呈現到第 5 輪）。見 <a href="#" data-ch="vision-eval">視覺模型：訓練與評估</a>。</p>`,
      acts: { s1: runVideoS1 },
    },
    {
      id: 'centri', t: '離心機視覺：找孔位與取放順序', sec: '§2.2 · §4.2 · Fig. 3 · SI Fig. S12', en: 'Vision-based motion planning: centrifugation', cam: CAM.cen,
      enter: () => { WS.reset({ vol: 40 }); scrIdle(); },
      html: () => `
        <p>每次離心後轉子停的角度都不同，但手臂從固定位置看；而且轉子<b>左右對稱</b>，離心後分不出哪支是哪支。解法：轉子內側貼<b>紅、藍、黃</b>三色貼紙（選和管蓋顏色對比明顯的），用顏色辨識決定取放順序。</p>
        ${act('play', '▶ 放入 → 離心 → 取出（含 YOLACT 偵測）')}
        <h3>三階段 ${fig('Fig. 3')}</h3>
        <ol class="steps"><li><b>感知</b>：YOLACT 即時實例分割，3 類：<b>空孔（hole）、已放管（falcon）、轉子中心（rotor）</b>。</li><li><b>運動規劃</b>：轉子中心當固定參考點，映射到手臂座標；算各物件的相對位置與順序。</li><li><b>執行</b>：放入或取出。</li></ol>
        <h3>排序公式 §4.2</h3>
        <div class="eq">θ = atan2(y<sub>color</sub> − y<sub>object</sub>, x<sub>color</sub> − x<sub>object</sub>)<span class="no">(1)</span></div>
        <div class="eq">θ<sub>deg</sub> = θ × 180/π（負的加 360）<span class="no">(2)</span></div>
        <div class="eq">Δθ = θ<sub>color</sub> − θ<sub>object</sub><span class="no">(3)</span></div>
        <p>依 Δθ 排序 = 從參考貼紙開始<b>順時針</b>。再把物件的影像座標加到「轉子中心在手臂座標系的位置」上，得到取放位置。</p>
        ${W('wRotor')}
        <div class="box key"><span class="bt">Video S2（6 秒）</span>2 × 2 畫面：左邊是 YOLACT 即時推論（紫色遮罩、綠色 F1–F5／H1–H2 編號，編號下方是各物件的角度數字），右邊是同一時刻的原始影像（紅蓋的 Falcon 管、轉子中心、色貼紙）。上下兩列是不同的擺放狀態。畫面下方看得到夾爪手指 → 相機確實裝在手臂上、從轉子正前上方往下拍。上面的互動元件就是在重現這個畫面的計算。</div>
        <div class="box code"><span class="bt">論文 vs 程式 ${codeT()} ${mine()}</span><ul>
        <li>程式 <code>calculate_angle()</code> 是算每個物件（和貼紙）<b>相對轉子中心</b>的角度，再相減；論文式 (1) 寫成貼紙與物件的相對向量。排序結果都是從參考色順時針。</li>
        <li>參考色在配方 JSON 裡：<code>"PriorityReferenceColor": "Blue"</code>。</li>
        <li><code>convert_robot_coordinates()</code>：Place 用基準姿勢 <code>(-358.28, -540.6, 375.0, A, 186, 90)</code>、Pick 用 <code>z = 190, B = 188.9</code>，把排序後的角度填進 A，也就是用<b>轉動角度</b>去對準孔位。</li>
        <li>HSV 閾值：紅 H 0–10 與 170–180；藍 H 100–140；黃 H 25–30。</li>
        <li>放入用 RG6 從孔位上方 45 mm（工具座標）下降；取出用 VGC10 下降 40 mm 吸起、上提 60 mm。</li></ul></div>`,
      mount: (b) => mountRotor($('#wRotor', b)),
      acts: { play: runCentrifuge },
    },
    {
      id: 'super', t: '上清液移除與不確定度', sec: '§2.3 · §4.3 · Fig. 4 · SI Fig. S13–S16', en: 'Vision-based motion planning: supernatant removal', cam: CAM.disp,
      enter: () => { WS.reset({ vol: 40, pellet: 1, disp: 0, mat: 'qd' }); scrIdle(); },
      html: () => `
        <p>離心後先判斷「<b>有沒有沉澱、有沒有分相</b>」（detect the precipitate），再抽上清液。這一步用 <b>Latent Mask R-CNN</b>：它能偵測並量化不確定度。</p>
        <div class="acts">${act('rear', '▶ 沉澱在背面（會重拍）')}${act('clear', '▶ 清楚的成功', true)}${act('none', '▶ 沒有沉澱', true)}</div>
        <h3>為什麼不用 YOLACT ${fig('Fig. 4')}</h3>
        <p>YOLACT 對靜態、形狀簡單的物體（轉子零件）又快又好；但沉澱的形狀複雜不規則，YOLACT 不適合。</p>
        <h3>誤判從哪來</h3>
        <ul><li><b>Epistemic（認知）不確定性</b>：訓練資料沒涵蓋足夠多的容器方向。</li><li><b>Aleatoric（隨機）不確定性</b>：相機角度固定、離心後容器方向不定造成的影像扭曲、環境因素。</li></ul>
        <p>結果：成功分離的樣品偶爾被誤判為失敗 → 要重做或改參數，拖慢後續流程。</p>
        <h3>主動回饋：轉 60° 再看</h3>
        <p>不確定度高時，手臂把樣品<b>轉 60°</b> 換一個視角重新分析。比起整支轉一圈，減少不必要的動作 → 提高產能、減少揮發性溶劑（丙酮、乙醇、IPA）蒸發。</p>
        <h3>不確定度怎麼算 §4.3</h3>
        <p>在遮罩預測中加入潛變數 z → 機率式模型，可以產生多個合理遮罩。取樣 n 個遮罩，算逐像素平均 μ 與變異數 σ²：</p>
        <div class="eq">CV = σ / μ<span class="no">(4)</span></div>
        <p>上清液與沉澱兩類分開算。<b>CV ≥ 0.1</b>（遮罩之間變異超過 10%）→ 判為不確定。</p>
        ${W('wLat')}
        <div class="box code"><span class="bt">程式的判斷流程 ${codeT('ViewPointAlgorithm')}</span><ol>
        <li>滑軌把管子送到拍照位置 → 拍照 → 推論，取得各類不確定度。</li>
        <li><code>any(value &gt;= 0.1)</code> → 高不確定：最多重試 <b>6 次</b>，每次手臂最後一軸多轉 <b>60°</b>（超過 ±180° 就 ∓360），夾著管子轉、放回、再拍。</li>
        <li>某次不確定度變低且有 precipitate → <code>"success"</code>；6 次都不確定 → <code>"failure"</code>。</li>
        <li>一開始就低不確定度：有 precipitate → success，否則 failure。</li></ol>
        <p class="legend-mini">論文沒寫逐像素 CV 怎麼匯總成一個分數；SI 提到 IrRu 模糊案例的沉澱不確定度是 1（最大值）、QD 模糊案例是 0.66。本頁用「遮罩面積的 CV，上限 1」示範 ${mine()}。</p></div>`,
      mount: (b) => mountLatent($('#wLat', b)),
      acts: { rear: (id) => runInspect(id, 'rear'), clear: (id) => runInspect(id, 'clear'), none: (id) => runInspect(id, 'none') },
    },
    {
      id: 'vision-eval', t: '視覺模型：訓練與評估', sec: '§2.2–2.3 · §4.1 · SI Fig. S11, S14, S17', en: 'Training datasets and evaluation', cam: CAM.rotor,
      enter: () => { WS.reset({ vol: 40 }); scrIdle(); },
      html: () => `
        <h3>YOLACT（離心機任務）§4.1.1</h3>
        <table class="t"><tr><th>資料</th><td>295 張原始影像 → 用管蓋顏色轉換（紅、紫色覆蓋）增強 → 885 張</td></tr>
        <tr><th>模型</th><td>自訂 <code>yolact_base_config</code>（源自 COCO 設定），ResNet-101 骨幹，輸入 550 × 550，最多 1,000 次迭代</td></tr>
        <tr><th>硬體／分割</th><td>NVIDIA RTX A4000；訓練 80%、驗證 20%；其他參數用預設</td></tr></table>
        ${stats([['mAP @ IoU 0.5', '99.99%', 'Fig. S11'], ['取放實測', '60 / 60', '1,000 rpm、1 分鐘 × 10 輪 × 6 支']])}
        <p>${fig('Fig. S11a')} falcon、hole、rotor 的 AP 在 IoU 0.5 到約 0.85 幾乎都是 100%，0.9 開始下降，0.95 時大幅下降（hole 最低）。${fig('Fig. S11b')} 放入與取出各 60 次：感知 60/60、執行 60/60、任務成功 60/60。</p>
        <p><b>Video S3（49 秒，縮時）</b>：標題「Cycle 1–5 · Centrifugation Task」。每一輪：從黑色管架把紅蓋管放進轉子 → 致動器關門 → 離心 → 開門 → 取出放回。影片呈現到第 5 輪；論文的可靠度測試是 10 輪 × 6 支 = 60 次。</p>
        <p class="legend-mini">相機固定在面對轉子的位置，所以影像彼此相似；作者說明這反映實際操作環境，不是資料蒐集造成的假象。</p>
        <div class="box note"><span class="bt">${mine('程式觀察')}</span>repo 的權重檔名是 <code>yolact_base_34_3000.pth</code>（第 34 epoch、第 3000 次迭代），和論文「最多 1,000 次迭代」的寫法不同。</div>
        <h3>Latent Mask R-CNN（上清液）§4.1.2</h3>
        <table class="t"><tr><th>資料</th><td>1,926 張人工標註實驗影像</td></tr><tr><th>模型</th><td>Detectron2 的 <code>mask_rcnn_R_50_FPN_1x</code></td></tr><tr><th>訓練</th><td>學習率 1 × 10⁻⁴、batch 4、RTX 3060 Ti、80:20</td></tr></table>
        <p>潛變數表示提升了對上清液外觀、沉澱形狀、管架、管子位置等變化的泛化能力。${fig('Fig. S13a')} 架構：骨幹＋FPN → 先驗 𝒩(μ,σ²)；訓練時另有用標註 y 的編碼器 q(z|x,y)，以 KL 散度對齊；z 送進 ROI 的遮罩頭。repo 的權重資料夾叫 <code>Latent_20250109_KL_Washing_LDH_IR</code>。</p>
        <h3>45 張影像比較 ${fig('Fig. S14')}</h3>
        <div class="tw"><table class="t"><thead><tr><th>影像組</th><th class="n">張數</th><th>Latent Mask R-CNN</th><th>Mask R-CNN</th></tr></thead><tbody>
        <tr><td>離心成功</td><td class="n">25</td><td>25 張全對</td><td>2 張誤判</td></tr>
        <tr><td>沒有可見沉澱</td><td class="n">10</td><td>全對</td><td>全對</td></tr>
        <tr><td>肉眼也難判斷</td><td class="n">10</td><td>10 張都回報<b>高不確定</b>（→ 再看或人工確認）</td><td>5 張誤判成「沒有沉澱」（假陰性）</td></tr></tbody></table></div>
        <h3>定量：386 張測試影像（COCO 方式）</h3>
        ${stats([['Latent 分割 mAP', '86.3%', '各類 AP 見 Fig. S17']])}
        <p>三個模型（Latent、Mask R-CNN、YOLACT）的<b>沉澱</b>類 AP 都比較低：形狀不規則，而且沉澱在管子後側時會被管壁與溶液扭曲。</p>`,
    },
    {
      id: 'llm', t: 'LLM 配方推薦（RAG）', sec: '§2.3 · §4.4 · §4.6 · Fig. 5a · SI Fig. S18–S21, Table S2', en: 'Adaptive washing parameter recommendation', cam: CAM.llm,
      enter: () => { WS.reset({ vol: 6 }); WS.screen({ title: 'RAG 配方生成', badge: 'vector store', badgeColor: NB, lines: RAG_LINES(0), map: { k: 6, showQ: true } }); },
      html: () => `
        <p>目標不只是根據試劑推薦參數（溶劑種類與體積、離心轉速與時間），還要在<b>第一次失敗時</b>也能確保沉澱成功。核心是 <b>RAG</b>（retrieval-augmented generation）：用使用者給的合成試劑，查詢<b>使用者自己的文獻資料庫</b>，找出適合的洗滌方法。</p>
        ${act('play', '▶ 播放 RAG 四步驟')}
        <div class="box note"><span class="bt">向量資料庫畫在哪裡？</span>向量資料庫是 OpenAI 雲端上的 vector store，不是實驗室裡的實體物件，所以本頁把它畫在牆上的控制畫面：右半邊是「每段文獻切塊的嵌入向量」投影到 2D 的示意圖，橘點是查詢、綠線連到 cosine 相似度最高的幾塊。下方的互動元件會用真的 cosine 計算（關鍵字向量）示範同一件事。${guess()}</div>
        <h3>四步驟 ${fig('Fig. 5a')}</h3>
        <ol class="steps"><li>用輸入的試劑組查詢句：「nanoparticles synthesized with the following reagents」。</li>
        <li>OpenAI Assistant 在 <b>OpenAI vector store</b> 找最相關的文獻（嵌入向量的 cosine 相似度最高者）。新文獻只要切塊、嵌入、加入索引；<b>不用重訓 LLM，也不用重算整個語料的嵌入</b>。</li>
        <li><b>Contextual compression retriever</b> 精煉搜尋，從選到的文獻抽出洗滌步驟。</li>
        <li>把抽到的洗滌參數放進 RAG 提示詞（Fig. S20），由 LLM 產生最佳洗滌建議。</li></ol>
        <p>沒有相關文獻或不用 RAG 時，只用 LLM 內部知識產生參數（Fig. S21）。</p>
        ${W('wRag')}
        <h3>實作細節 §4.4、§4.6</h3>
        <ul><li>模型：<b>GPT-4o-mini</b>（LangChain），<b>temperature 0</b>（確定性輸出）。</li>
        <li>輸入：結構化實驗資料（試劑名稱、體積、濃度）＋檢索到的文獻文字＋過去失敗紀錄（如果有）。</li>
        <li>三種提示詞：RAG（有文獻）、失敗回饋（上次失敗）、只有資料（兩者都沒有）。輸出 <b>JSON</b>，經前處理確保格式。</li>
        <li>向量資料庫：PDF 上傳後由 OpenAI API 自動嵌入；切塊 <b>800 tokens、重疊 400</b>。</li>
        <li>兩階段檢索：Assistant API 初步檢索 → <code>ContextualCompressionRetriever</code>＋<code>LLMChainExtractor</code>（GPT-4o-mini，T = 0）只留洗滌相關段落。</li></ul>
        <h3>檢索效能 ${fig('Table S2')}</h3>
        <div id="cS2"></div>
        <p>錯誤來源：化學上相似的試劑可能過度匹配；一篇文獻寫了多種洗滌方法時只抽到一部分；水與乙醇在不同句子分別出現卻被合併成同一組溶劑。</p>
        <div class="box code"><span class="bt">提示詞裡的規則 ${codeT('WashingPrompt_RAG.txt')}</span><ul>
        <li>只能用已安裝的溶劑 <code>InstalledSolvent</code>；文獻用到沒安裝的溶劑就換成最相容的。偏好替換：氯仿、己烷 → 甲苯；丙酮 → 乙醇；甲醇、石蠟 → 乙醇。</li>
        <li>文獻沒寫轉速、時間才用預設 <b>8000 rpm、20 分鐘</b>。</li>
        <li>要依合成試劑的量推估沉澱量、洗滌強度、極性需求，決定溶劑種類與比例；總體積受 <code>Constraints_Solvents_Volume</code>（40 mL）限制。</li>
        <li>每個參數都要在 <code>ReasonofAnswer</code> 寫理由，並附文獻與引用文字。</li></ul>
        <p class="legend-mini">${mine('程式觀察')}提示詞範本的 InstalledSolvent 是 H₂O／Ethanol／Toluene，還寫「Acetone → Ethanol」；但主程式範例（IrRu）的 InstalledSolvent 有 Acetone。可見範本會依實驗調整。同一範本裡也同時出現「≤ 40」和「within 35」兩個體積上限。</p></div>`,
      mount: (b) => { mountRAG($('#wRag', b)); SDL.chart.bars($('#cS2', b), { title: '檢索系統的準確度', cats: ['文獻比對', '洗滌方法比對', '溶劑抽取'], series: [{ name: '準確度', vals: [96, 94, 90] }], unit: '%', yMax: 100, dec: 0, yLabel: '%' }); },
      acts: { play: runRAG },
    },
    {
      id: 'fail', t: '失敗回饋迴圈', sec: '§2.3 · §4.5 · Fig. 5b–c · SI Fig. S22, S25, S27', en: 'Cognitive failure feedback', cam: CAM.disp,
      enter: () => { WS.reset({ vol: 40, mat: 'irru', disp: 1 }); scrIdle(); },
      html: () => `
        <p>推薦的參數失敗時，系統觸發<b>認知適應的失敗回饋</b>：分析上一次的嘗試與失敗模式，讓 LLM 提出替代配方——不重訓、不需要外部資料集（提示詞見 Fig. S22）。</p>
        ${act('play', '▶ IrRu（PVP）：失敗 → 修正 → 成功')}
        <h3>兩種失敗</h3>
        <table class="t"><tr><th>① 離心後沒有沉澱</th><td>抽上清液前，Latent Mask R-CNN 判斷有沒有沉澱；沒有 → precipitation failure。把「Precipitate did not form」＋上一份配方＋實驗資料放進下一個提示詞 → 產生修正配方，在洗滌序列中閉環更新。</td></tr>
        <tr><th>② 洗完後光譜不合格</th><td>例：CdSe/CdS 的 PL 副峰還在。PL 由研究者手動量，把觀察到的副峰＋上一份配方＋情境給 LLM → <b>人在迴路中（human-in-the-loop）</b>，不是全自動的表徵→決策管線。</td></tr></table>
        <h3>案例：IrRu 奈米粒子 ${fig('Fig. 5b–c')}</h3>
        <ul><li>界面活性劑用 <b>CTAB</b>：LLM 第一次建議（水＋乙醇）就成功沉澱，反映對溶劑極性與粒子溶解度的考量。</li>
        <li>換成 <b>PVP</b>、同樣條件 → <b>沒有沉澱</b>。回饋後建議極性較低的<b>乙醇＋丙酮</b> → 成功。</li>
        <li>符合化學原理：丙酮的介電常數較低，降低粒子間靜電排斥，有利沉降。</li></ul>
        ${W('wFail')}
        <div class="box key">比起「單純提高轉速或時間」，失敗回饋能更有針對性、更有效率地最佳化實驗條件。</div>
        <div class="box code"><span class="bt">程式怎麼做 ${codeT()}</span><ul>
        <li><code>remove_liquid()</code> 逐支判斷；有失敗就把 <code>"Centrifugation failed in batches [...]"</code> 當失敗原因呼叫 LLM（是否用 RAG 由配方的 <code>use_rag</code> 決定）。</li>
        <li><code>generate_recipe()</code>：只要有 previous_recipe 就用 Prompt C；把這次的溶劑、體積、RPM、時間、失敗原因追加到 <code>FailHistory</code>，並列出所有失敗過的溶劑組合。</li>
        <li>失敗提示詞的策略：沒沉澱 → 先換溶劑組合或改比例（如 [20,20] → [30,10] 或 [10,30]），偏好能降低膠體穩定性的極性非質子／分相系統；還不夠才加 RPM、時間。部分聚集 → 保留溶劑、加 RPM 或時間、微調比例。不要重複完全相同的組合與比例。</li></ul></div>
        <p class="legend-mini">補充（一般化學數據，不是論文內容）：25 °C 時介電常數大約是水 78、乙醇 25、丙酮 21。</p>`,
      mount: (b) => mountFail($('#wFail', b)),
      acts: { play: runFailure },
    },
    {
      id: 'val-cat', t: '驗證 1：NiFe-LDH 與 IrRu', sec: '§2.4.1–2.4.2 · Fig. 6a–d · SI Table S3–S4, Fig. S29–S31', en: 'Validation: electrocatalysts', cam: CAM.bench,
      enter: () => { WS.reset({ vol: 40, pellet: 1, disp: 0, mat: 'nife' }); scrIdle(); },
      html: () => `
        <p>每種材料比較三種條件：<b>不洗（基準）、人工洗、自動系統用 LLM 推薦參數洗</b>，看洗滌對結構、化學、功能的影響。</p>
        <h3>NiFe-LDH（PVP）§2.4.1</h3>
        <p>典型層狀結構觸媒；合成後殘留 PVP 等界面活性劑與前驅物副產物會影響觸媒性能。每個樣品洗 3 次（表 S3），用電化學與 FT-IR 看重複洗滌的效果。</p>
        ${tableHTML('S3')}
        <ul><li>${fig('Fig. 6a')} OER 過電位：不洗的較高（效率差）；人工與自動洗都明顯降低，兩者沒有可辨別的差異。</li>
        <li>${fig('Fig. S31')} FT-IR：殘留有機物的吸收隨洗滌次數逐漸下降。PVP：約 1658 cm⁻¹（C=O 伸縮）、1346 cm⁻¹（C–N 伸縮／C–H 彎曲）；CTAB：約 2920／2850 cm⁻¹（C–H 伸縮）、1470 cm⁻¹（C–H 彎曲）。<b>第一次洗下降最多</b>，之後持續但較小。</li>
        <li>${fig('Fig. 6b')} SEM：洗過的樣品出現 LDH 特有的片狀形貌；不洗的沒有 → 表面污染物遮住或抑制了典型形貌。</li></ul>
        <h3>IrRu 奈米粒子（PVP）§2.4.2</h3>
        <p>IrRu 合金是優秀的 OER 電觸媒。每個樣品洗 3 次（表 S4）。</p>
        ${tableHTML('S4')}
        <ul><li>${fig('Fig. 6c')} 人工與自動洗的 OER 活性都明顯優於不洗；不洗的過電位高、電流密度低 → 絕緣的有機殘留阻礙電荷轉移。</li>
        <li>${fig('Fig. S29–S30')} 過電位隨洗滌次數下降，<b>第一次洗改善最大</b>。</li>
        <li>${fig('Fig. 6d')} TEM：不洗有密集的表面殘留；洗後表面乾淨、粒子分散更均勻。</li></ul>
        <div class="box note">過電位的具體數值只在圖中，內文沒有給，所以這裡不列數字。表 S4 的 LLM only 路線也示範了失敗回饋：配方 1（H₂O/EtOH）→ 配方 2（EtOH/Acetone 30/12）。</div>`,
    },
    {
      id: 'val-qd', t: '驗證 2：CdSe/CdS 量子點', sec: '§2.4.3 · Fig. 6e–f · SI Table S5–S6, Fig. S32–S33', en: 'Validation: quantum dots', cam: CAM.bench,
      enter: () => { WS.reset({ vol: 40, pellet: 1, disp: 0, mat: 'qd' }); scrIdle(); },
      html: () => `
        <p>量子點的光學與電子性質對<b>粒徑分佈</b>非常敏感 → 純化直接影響均一性、純度、再現性，而純化效果取決於洗滌參數（表 S5）。</p>
        <h3>535 nm 副峰的批次 ${fig('Fig. 6e')}</h3>
        <ul><li>不洗：535 nm 與 605 nm 兩個發光峰 → 有兩種粒徑族群。</li>
        <li>LLM 初始配方：535 nm 峰明顯下降（部分去除小顆粒），但還在 → 純化不完全。</li>
        <li>失敗回饋修正參數 → 535 nm 峰<b>完全消失</b>；光譜與人工洗的幾乎相同。</li>
        <li>副峰的位置與強度每批不同，而且這個系統<b>沒有標準洗滌流程</b> → 需要能逐批調整的自適應方法。</li></ul>
        ${tableHTML('S5')}
        ${W('wPL')}
        <h3>另一批：550 nm 副峰 ${fig('Table S6')} ${fig('Fig. S32')}</h3>
        ${tableHTML('S6')}
        <div id="cS6"></div>
        <ul><li><b>LLM only 配方 1</b> 只用甲苯、沒有反溶劑 → 副峰幾乎沒降（0.060）。作者把它當成實驗設計中的 <b>LLM 幻覺</b>例子。</li>
        <li>研究者看 PL、把持續存在的副峰回饋 → 配方 2 改成甲苯／乙醇（0.030）→ 配方 3 再調比例與時間（0.023）。</li>
        <li><b>RAG+LLM</b> 兩次就達到相近效果（0.020）→ 文獻資訊能加快收斂。</li>
        <li>每個最終配方從同一批樣品做 3 次獨立洗滌，表中是平均。</li></ul>
        <h3>隨洗滌次數 ${fig('Fig. S33')}</h3>
        <div id="cS33"></div>
        <p>第一次洗減少 50%（0.060 → 0.030），第二次再減 37%（→ 0.019）：純化效率可以逐次定量追蹤。</p>
        <p class="legend-mini">${mine('細節觀察')}Fig. S33 圖說寫「550 nm 副峰、RAG+LLM Recipe 2（Table S5）」，但 550 nm 批次的條件在表 S6，可能是筆誤。</p>
        <h3>TEM ${fig('Fig. 6f')}</h3>
        <p>不洗的量子點薄膜有許多暗斑與聚集區（殘留界面活性劑、分散差）；洗後更乾淨、更均一；高倍率插圖顯示分散良好、粒徑一致。</p>`,
      mount: (b) => {
        mountPL($('#wPL', b));
        SDL.chart.hbars($('#cS6', b), { title: '表 S6：各配方的 I_sub / I_main（越小越好）', items: [['LLM only　配方 1', 0.06], ['LLM only　配方 2', 0.03], ['RAG+LLM　配方 1', 0.029], ['LLM only　配方 3', 0.023], ['RAG+LLM　配方 2', 0.02], ['人工', 0.017]], dec: 3, labelW: 140 });
        SDL.chart.lines($('#cS33', b), { title: 'I_sub / I_main 隨洗滌次數（Fig. S33）', series: [{ name: 'I_sub/I_main', pts: [[0, 0.06], [1, 0.03], [2, 0.019]], dots: true }], xName: '洗滌次數', xLabel: '洗滌次數（0 = 未洗）', xDec: 0, yDec: 3, xMin: 0, xMax: 2, yMax: 0.07, height: 170, table: true });
      },
    },
    {
      id: 'throughput', t: '產能與成本', sec: 'SI Fig. S10 · §2.1', en: 'Manual vs automated', cam: CAM.over,
      enter: () => { WS.reset({ vol: 40 }); scrIdle(); },
      html: () => `
        <p>${fig('Fig. S10a')} 同樣條件（6 支樣品、離心 30 分鐘、超音波 5 分鐘）下，一輪的時間：</p>
        ${stats([['人工', '≈ 60 分', '人實際操作 ≈ 20 分＋設備運轉 ≈ 40 分'], ['自動平台', '≈ 93 分', '加液、離心、抽液、超音波']])}
        <p>單輪自動反而比較慢；但如果有持續的樣品供應（接上自動合成或表徵），自動平台可以 24/7 運作，人工受限於平日上班時間（9–18 點）→ <b>累計產能</b>可能更高 ${fig('Fig. S10b')}。</p>
        ${W('wTp')}
        <h3>為什麼重視成本</h3>
        <p>全自動離心機有市售，但高成本、低彈性；本平台用一般桌上型離心機＋Arduino 控制＋3D 列印零件，讓視覺回饋處理動態環境。</p>
        <p class="legend-mini">作者另有專利申請中（10-2024-0170078，自動奈米粒子洗滌系統與方法）。</p>`,
      mount: (b) => mountThroughput($('#wTp', b)),
    },
    {
      id: 'si-syn', t: 'SI：合成與電化學細節', sec: 'Supporting Information §4', en: 'Materials and synthesis details', cam: CAM.bench,
      enter: () => { WS.reset({ vol: 40, pellet: 1, disp: 0, mat: 'nife' }); scrIdle(); },
      html: () => `
        <h3>NiFe-LDH</h3>
        <p>Ni(NO₃)₂·6H₂O 6 mmol、Fe(NO₃)₃·9H₂O 2 mmol、PVP 1 g 溶於 50 mL 去離子水（室溫攪拌）。另配鹼液：NaOH 12 mmol＋Na₂CO₃ 6 mmol 溶於 10 mL 水，逐滴加入，再攪拌 30 分鐘。離心收集，<b>用去離子水＋乙醇洗 3 次</b>，70 °C 烘箱過夜。</p>
        <h3>IrRu 奈米粒子（反溶劑還原法）</h3>
        <p>RuCl₃·xH₂O 0.053 mmol、IrCl₃·xH₂O 0.106 mmol 分散於 2 mL 水，加入含 45 mg PVP 的 4 mL 水，室溫攪拌 30 分鐘；加 8 mL 乙醇（反溶劑）再攪拌 30 分鐘；加 4 mL 0.3 M NaBH₄ 水溶液還原，攪拌 1 小時。離心收集，<b>用乙醇與丙酮洗 3 次</b>，70 °C 烘箱過夜。</p>
        <h3>CdSe/CdS 量子點</h3>
        <ul><li><b>CdSe 核</b>：CdO 0.06 g、十八烷基膦酸 0.28 g、TOPO 3 g → 150 °C 除氣 1 h → N₂ 下 340 °C 至無色 → 快速注入 1 mL TOP → 升到 380 °C → 注入 0.5 mL 1.52 M TOP:Se，保持 10 秒 → 冷卻。</li>
        <li><b>Cd-oleate＋1-辛硫醇</b>：CdO 0.26 g、OA 6.4 mL、ODE 10 mL，100 °C 除氣 1 h → N₂ 下 250 °C 30 分鐘 → 冷卻 → 注入 0.42 mL 1-辛硫醇。</li>
        <li><b>核殼</b>：300 nmol CdSe 核溶於 30 mL ODE，100 °C 除氣 1 h → 加熱到 300 °C；到 240 °C 時以 9 mL/h 注入 9 mL Cd-oleate（含辛硫醇）→ 退火 1 h → 冷卻。</li></ul>
        <h3>電化學量測</h3>
        <table class="t">
        <tr><th>電解液</th><td>1.0 M KOH；三電極；VersaSTAT 3（AMETEK）</td></tr>
        <tr><th>電極</th><td>工作：塗觸媒的碳紙（幾何面積 0.5 cm²）；對電極：石墨棒；參考：Hg/HgO</td></tr>
        <tr><th>換算</th><td>E(RHE) = E(Hg/HgO) + 0.098 + 0.0592 × pH</td></tr>
        <tr><th>觸媒墨水</th><td>3.0 mg 產物＋0.30 mL 水＋0.68 mL 乙醇＋0.02 mL Nafion（5 wt%），超音波 30 分鐘；滴塗到約 0.255 mg cm⁻²，室溫乾燥</td></tr>
        <tr><th>活化</th><td>CV：0.2–0.6 V vs Hg/HgO，50 mV s⁻¹，30 圈</td></tr>
        <tr><th>量測</th><td>LSV：5 mV s⁻¹，電流以幾何面積正規化；室溫大氣下</td></tr></table>`,
    },
    {
      id: 'concl', t: '結論與限制', sec: '§3 Conclusions', en: 'Conclusions', cam: CAM.over,
      enter: () => { WS.reset({ vol: 6 }); scrIdle(); },
      html: () => `
        <h3>結論</h3>
        <ul><li>整合電腦視覺與 LLM，做出離心洗滌的自適應自動化系統。</li>
        <li>視覺：YOLACT 即時偵測、定位離心管；離心後 Latent Mask R-CNN 分類上清液與沉澱並量化不確定度；不確定時重新擺放樣品換視角。</li>
        <li>決策：GPT-4o-mini＋RAG 建議初始參數，並依實驗回饋（特別是失敗）迭代修正。</li>
        <li>三類材料驗證：即時視覺感知＋LLM 推理能把原本死板、規則式的後處理流程，變成<b>自適應、會自我修正</b>的流程。</li>
        <li>展望：LLM 的多模態理解與領域推理進步後，可以從單一操作擴展到整條合成與表徵管線的自主管理。</li></ul>
        <h3>論文自己承認或可以看出的限制 ${mine()}</h3>
        <table class="t">
        <tr><th>光譜回饋</th><td>QD 的 PL 是研究者手動量、手動回饋 → human-in-the-loop，不是全自動閉環。</td></tr>
        <tr><th>單輪時間</th><td>自動 ≈ 93 分 vs 人工 ≈ 60 分；優勢要靠 24/7 與持續供樣。</td></tr>
        <tr><th>LLM 幻覺</th><td>LLM only 也會給出不合理配方（只用甲苯），要靠回饋迴圈收斂；RAG 能加快收斂。</td></tr>
        <tr><th>檢索</th><td>相似試劑可能過度匹配；多種方法只抽到部分；溶劑合併錯誤。</td></tr>
        <tr><th>視覺</th><td>沉澱類 AP 較低；沉澱在後側時受管壁與溶液扭曲影響。</td></tr></table>`,
    },
    {
      id: 'code', t: 'GitHub 程式碼對照', sec: 'KIST-CSRC/washingModule', en: 'Code walkthrough', cam: CAM.over,
      enter: () => { WS.reset({ vol: 6 }); scrIdle(); },
      html: () => `
        <p>論文的 Data availability 指向 <a href="https://github.com/KIST-CSRC/washingModule" target="_blank" rel="noopener">KIST-CSRC/washingModule</a>（部分結果資料、程式與說明）。repo 沒有放授權檔，所以這裡只描述邏輯、引用很短的片段。</p>
        <table class="t"><thead><tr><th>資料夾</th><th>內容</th></tr></thead><tbody>
        <tr><td><code>yolact_vision/</code></td><td>YOLACT 離心機任務：<code>yolact_CentriTask.py</code>（HSV 找貼紙、角度排序、轉成手臂座標）、<code>data/config_centri.py</code></td></tr>
        <tr><td><code>DETECTRON/detectron2_Latent/</code></td><td>Latent Mask R-CNN（Detectron2 改版）、訓練與評估腳本、權重資料夾 <code>Latent_20250109_KL_Washing_LDH_IR</code></td></tr>
        <tr><td><code>LLMforwashing/</code>、<code>Robot_Arm/WashingLLM/</code></td><td><code>Assistant_Based_RAG.py</code>、三種提示詞 <code>WashingPrompt_RAG／Non／failureloop.txt</code></td></tr>
        <tr><td><code>Robot_Arm/</code></td><td><code>PreprocessRoboticArm.py</code>（夾爪、換夾爪、離心取放、ViewPointAlgorithm、旋蓋）、<code>PreprocessingIntegrateScripts_Agent.py</code>（主流程）、<code>Doosan_Robot.py</code></td></tr>
        <tr><td><code>LabWare/</code></td><td>Arduino（離心機門、分注器、滑軌、伺服）、泵（XCalibur、NEXT）、超音波、秤（Sartorius）、旋蓋機 STL</td></tr>
        <tr><td><code>Log/</code></td><td>記錄與通知（Dooray 訊息 API）</td></tr>
        <tr><td><code>DemoExampleImgData/</code></td><td>離心機與抽液的示範影像</td></tr></tbody></table>
        <h3>RAG 的實作 ${codeT('Assistant_Based_RAG.py')}</h3>
        <ul><li>檢索：OpenAI Responses API 的 <code>file_search</code> 工具（指定 vector_store_id），取第一個 <code>file_citation</code> 的檔名與引用文字。</li>
        <li>抽取：把那篇 PDF（PyMuPDF）放進臨時的 Chroma 向量庫（<code>text-embedding-3-large</code>），用 <code>ContextualCompressionRetriever</code>＋<code>LLMChainExtractor</code> 以固定查詢「how to washing the nanoparticle using by centrifugation?」抽出洗滌段落。</li>
        <li>生成：依情況選 Prompt A／B／C → <code>LLMChain</code>（gpt-4o-mini, T = 0）→ 清理字串 → <code>json.loads</code>；解析失敗就存 <code>failed_response.json</code>。</li></ul>
        <h3>ViewPointAlgorithm 的核心</h3>
        <pre><code>increments = 60
high = any(v &gt;= 0.1 for v in uncertainty.values())
if high:
    for attempt in range(6):
        new_posj[-1] += increments * (attempt + 1)   # 最後一軸
        ...  # 夾管、轉、放回、再拍
        if not high and "precipitate" in classes: return "success"
    return "failure"</code></pre>
        <h3>論文 vs 程式 ${mine('程式觀察')}</h3>
        <ul>
        <li>論文寫 NEXT <b>50FJ</b> 液體泵；程式類別是 <code>Next3000FJ</code>。</li>
        <li>論文：YOLACT 最多 1,000 次迭代；權重檔 <code>yolact_base_34_3000.pth</code>。</li>
        <li>論文的 RAG 用「OpenAI Assistant」；程式用的是 Responses API 的 file_search（較新的介面）。</li>
        <li>主程式範例配方是 IrRu＋<b>CTAB</b>（論文 Fig. 5b 的成功案例），溶劑 Ethanol/H₂O 20/20、8000 rpm、1200 s。</li>
        <li><code>sonicTask()</code>、<code>CappingProtocol()</code> 存在，但主流程腳本沒有呼叫。</li></ul>`,
    },
    {
      id: 'glossary', t: '名詞速查', sec: 'Glossary', en: 'Terms', cam: CAM.over,
      enter: () => { WS.reset({ vol: 6 }); scrIdle(); },
      html: () => `
        <table class="t">
        <tr><th>SDL</th><td>自駕實驗室</td></tr>
        <tr><th>NP</th><td>Nanoparticle，奈米粒子</td></tr>
        <tr><th>上清液／沉澱</th><td>離心後上層液體（要抽掉）／下層固體（要保留）</td></tr>
        <tr><th>Falcon 管</th><td>50 mL 錐形離心管</td></tr>
        <tr><th>YOLACT</th><td>即時實例分割模型（速度快）</td></tr>
        <tr><th>Mask R-CNN</th><td>經典實例分割模型（確定性輸出）</td></tr>
        <tr><th>Latent Mask R-CNN</th><td>在遮罩預測加入潛變數 z，可取樣多個遮罩 → 估計不確定度</td></tr>
        <tr><th>Epistemic／Aleatoric</th><td>模型知識不足的不確定性／資料本身雜訊的不確定性</td></tr>
        <tr><th>CV</th><td>變異係數 σ/μ；本文 ≥ 0.1 視為不確定</td></tr>
        <tr><th>mAP、IoU</th><td>平均精度；預測與標註的交集除以聯集</td></tr>
        <tr><th>RAG</th><td>檢索增強生成：先查文獻再讓 LLM 回答</td></tr>
        <tr><th>Vector store</th><td>存放文件嵌入向量的資料庫</td></tr>
        <tr><th>Cosine 相似度</th><td>兩向量夾角的餘弦，越接近 1 越相似</td></tr>
        <tr><th>Contextual compression</th><td>從檢索到的文件只留下跟問題相關的段落</td></tr>
        <tr><th>TaskPlanner JSON</th><td>LLM 輸出的配方格式（metadata、process、ReasonofAnswer、Reference）</td></tr>
        <tr><th>介電常數</th><td>溶劑屏蔽電荷的能力；越低 → 粒子間靜電排斥越弱 → 容易聚集沉降</td></tr>
        <tr><th>OER、過電位</th><td>析氧反應；達到某電流所需的額外電壓，越低越好</td></tr>
        <tr><th>LSV</th><td>線性掃描伏安法</td></tr>
        <tr><th>PL、I<sub>sub</sub>/I<sub>main</sub></th><td>光致發光光譜；副峰對主峰的強度比，越小代表粒徑越均一</td></tr>
        <tr><th>LDH</th><td>層狀雙氫氧化物</td></tr>
        <tr><th>PVP、CTAB</th><td>常見的界面活性劑／包覆劑</td></tr></table>`,
    },
  ];

  SDL.initChapters(chapters, { key: 'washing', title: '奈米粒子洗滌 3D 導讀', reset: () => {} });
  window.WASH = { detectRotor, latentSample };
})();
