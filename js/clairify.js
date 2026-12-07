/* clairify.js — chapters, widgets and scenarios for
   Yoshikawa N., Skreta M., Darvish K., et al. "Large language models for chemistry robotics",
   Autonomous Robots 47:1057–1086 (2023), doi:10.1007/s10514-023-10136-2 (CC BY 4.0).
   Code reference: github.com/ac-rad/xdl-generation (MIT). The verifier below is a JavaScript port of
   verifier/verify.py; quirks of the original are kept and pointed out in the text. */
(function () {
  'use strict';
  const { $, $$, esc, sleep, tween, V, rad } = SDL;
  const fig = (s) => `<span class="tag fig">${s}</span>`;
  const guess = (s = '示意') => `<span class="tag guess">${s}</span>`;
  const mine = (s = '我的解讀') => `<span class="tag mine">${s}</span>`;
  const codeT = (s = 'GitHub') => `<span class="tag code">${s}</span>`;
  const stats = (rows) => `<div class="stats">${rows.map(([l, v, d]) => `<div class="stat"><div class="l">${l}</div><div class="v">${v}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`).join('')}</div>`;
  const act = (name, label, ghost) => `<button type="button" class="act${ghost ? ' ghost' : ''}" data-act="${name}">${label}</button>`;
  const W = (id) => `<div class="widget" id="${id}"></div>`;

  /* =====================================================================
     1. verify.py → JavaScript (ac-rad/xdl-generation, MIT)
     ===================================================================== */
  const MANDATORY = {
    Add: ['vessel', 'reagent'], Separate: ['purpose', 'product_phase', 'from_vessel', 'separation_vessel', 'to_vessel'],
    Transfer: ['from_vessel', 'to_vessel'], StartStir: ['vessel'], Stir: ['vessel', 'time'], StopStir: ['vessel'],
    HeatChill: ['vessel', 'temp', 'time'], HeatChillToTemp: ['vessel', 'temp'], StartHeatChill: ['vessel', 'temp'], StopHeatChill: ['vessel'],
    EvacuateAndRefill: ['vessel'], Purge: ['vessel'], StartPurge: ['vessel'], StopPurge: ['vessel'], Filter: ['vessel'],
    FilterThrough: ['from_vessel', 'to_vessel', 'through'], WashSolid: ['vessel', 'solvent', 'volume'], Wait: ['time'], Repeat: ['repeats'],
    CleanVessel: ['vessel'], Crystallize: ['vessel'], Dissolve: ['vessel', 'solvent'], Dry: ['vessel'], Evaporate: ['vessel'],
    Irradiate: ['vessel', 'time'], Precipitate: ['vessel'], ResetHandling: [], RunColumn: ['from_vessel', 'to_vessel'],
  };
  const OPTIONAL = {
    Add: ['vessel', 'reagent', 'volume', 'mass', 'amount', 'dropwise', 'time', 'stir', 'stir_speed', 'viscous', 'purpose'],
    Separate: ['purpose', 'product_phase', 'from_vessel', 'separation_vessel', 'to_vessel', 'waste_phase_to_vessel', 'solvent', 'solvent_volume', 'through', 'repeats', 'stir_time', 'stir_speed', 'settling_time'],
    Transfer: ['from_vessel', 'to_vessel', 'volume', 'amount', 'time', 'viscous', 'rinsing_solvent', 'rinsing_volume', 'rinsing_repeats', 'solid'],
    StartStir: ['vessel', 'stir_speed', 'purpose'], Stir: ['vessel', 'time', 'stir_speed', 'continue_stirring', 'purpose'], StopStir: ['vessel'],
    HeatChill: ['vessel', 'temp', 'time', 'stir', 'stir_speed', 'purpose'], HeatChillToTemp: ['vessel', 'temp', 'active', 'continue_heatchill', 'stir', 'stir_speed', 'purpose'],
    StartHeatChill: ['vessel', 'temp', 'purpose'], StopHeatChill: ['vessel'], EvacuateAndRefill: ['vessel', 'gas', 'repeats'],
    Purge: ['vessel', 'gas', 'time', 'pressure', 'flow_rate'], StartPurge: ['vessel', 'gas', 'pressure', 'flow_rate'], StopPurge: ['vessel'],
    Filter: ['vessel', 'filtrate_vessel', 'stir', 'stir_speed', 'temp', 'continue_heatchill', 'volume'],
    FilterThrough: ['from_vessel', 'to_vessel', 'through', 'eluting_solvent', 'eluting_volume', 'eluting_repeats', 'residence_time'],
    WashSolid: ['vessel', 'solvent', 'volume', 'filtrate_vessel', 'temp', 'stir', 'stir_speed', 'time', 'repeats'], Wait: ['time'],
    Repeat: ['repeats', 'children', 'loop_variables', 'iterative'], CleanVessel: ['vessel', 'solvent', 'volume', 'temp', 'repeats'],
    Crystallize: ['vessel', 'ramp_time', 'ramp_temp'], Dissolve: ['vessel', 'solvent', 'volume', 'amount', 'temp', 'time', 'stir_speed'],
    Dry: ['vessel', 'time', 'pressure', 'temp', 'continue_heatchill'], Evaporate: ['vessel', 'time', 'pressure', 'temp', 'stir_speed'],
    Irradiate: ['vessel', 'time', 'wavelegth', 'color', 'temp', 'stir', 'stir_speed', 'cooling_power'],
    Precipitate: ['vessel', 'time', 'temp', 'stir_speed', 'reagent', 'volume', 'amount', 'add_time'], ResetHandling: ['solvent', 'volume', 'repeats'],
    RunColumn: ['from_vessel', 'to_vessel', 'column'],
  };
  const REAGENT_PROPS = ['name', 'inchi', 'cas', 'role', 'preserve', 'use_for_cleaning', 'clean_with', 'stir', 'temp', 'atmosphere', 'purity'];
  // Python: ', '.join(lst)[:-2]  — the list came from f.read().split('\n'), whose last item is '' (trailing newline)
  const pyJoinCut = (lst) => [...lst, ''].join(', ').slice(0, -2);
  function stepStr(el) {
    if (!el.children.length) {
      const attrs = Array.from(el.attributes).map((a) => ` ${a.name}="${esc(a.value)}"`).join('');
      return `<${el.tagName}${attrs} />`;
    }
    return new XMLSerializer().serializeToString(el).replace(/\s+/g, ' ').replace(/ xmlns="[^"]*"/, '');
  }
  function verifyXDL(xdl, hw, rg) {
    const doc = new DOMParser().parseFromString(xdl, 'application/xml');
    const perr = doc.getElementsByTagName('parsererror')[0];
    if (perr) {
      const t = perr.textContent.toLowerCase();
      const kind = /mismatch|end tag|closing tag|expected '>'|does not match/.test(t) ? 'mismatched tag'
        : /extra content|junk|after the document/.test(t) ? 'junk after document element'
        : /premature|unclosed|end of|eof/.test(t) ? 'no element found' : 'not well-formed (invalid token)';
      return [{ errors: [`Input XDL cannot be parsed as XML, there is ${kind} error`] }];
    }
    const errorList = [];
    // parse_hardware
    const hardware = [];
    let hwErr = '';
    for (const item of doc.getElementsByTagName('Hardware')) {
      for (const e of [item, ...item.getElementsByTagName('*')]) if (!['Hardware', 'Component'].includes(e.tagName)) hwErr = 'The Hardware section should only contain Component tags';
      for (const comp of item.getElementsByTagName('Component')) {
        const cid = comp.getAttribute('id');
        if (cid == null) { errorList.push({ step: 'Hardware definition', errors: ['（Python 原版在這裡會 KeyError：Component 沒有 id）'] }); continue; }
        if (hw && hw.length && !hw.includes(cid)) errorList.push({ step: 'Hardware definition', errors: [`${cid} is not defined in the given Hardware list. The available Hardware is: ${pyJoinCut(hw)}.`] });
        hardware.push(cid);
      }
    }
    if (hwErr) errorList.push({ step: 'Hardware definition', errors: [hwErr] });
    // parse_reagents
    const reagents = [];
    for (const rs of doc.getElementsByTagName('Reagents')) {
      for (const r of rs.getElementsByTagName('Reagent')) {
        const name = r.getAttribute('name');
        if (rg && rg.length) {
          if (name == null) { errorList.push({ step: 'Reagents definition', errors: ['（Python 原版在這裡會 KeyError：Reagent 沒有 name）'] }); continue; }
          if (!rg.includes(name)) errorList.push({ step: 'Reagents definition', errors: [`${name} is not defined in the given Reagents list. The available reagents are: ${pyJoinCut(rg)}.`] });
        }
        const errs = [];
        if (name == null) errs.push("You must have 'name' property in Reagent"); else reagents.push(name);
        for (const a of r.attributes) if (!REAGENT_PROPS.includes(a.name)) errs.push(`The ${a.name} property in Reagent is not allowed`);
        if (errs.length) errorList.push({ step: stepStr(r), errors: errs });
      }
    }
    // verify_procedure
    for (const proc of doc.getElementsByTagName('Procedure')) {
      for (const step of proc.children) {
        const errs = [];
        const action = step.tagName;
        if (!(action in MANDATORY)) errs.push(`There is no ${action} action in XDL`);
        else {
          for (const p of MANDATORY[action]) if (!step.hasAttribute(p)) errs.push(`You must have '${p}' property when doing '${action}'`);
          for (const a of step.attributes) {
            if (!OPTIONAL[action].includes(a.name)) {
              const allowed = [...new Set([...OPTIONAL[action], ...MANDATORY[action]])];
              errs.push(`The ${a.name} property in the ${action} procedure is not allowed. The allowed properties are: ${allowed.join(', ')}.`);
            }
          }
          // original condition `"Hardware" not in step.lower()` is always true, so this check always runs
          for (const a of ['vessel', 'from_vessel', 'to_vessel']) if (step.hasAttribute(a) && !hardware.includes(step.getAttribute(a))) errs.push(`${step.getAttribute(a)} is not defined in Hardware`);
          if (step.hasAttribute('reagent') && !reagents.includes(step.getAttribute('reagent'))) errs.push(`${step.getAttribute('reagent')} is not defined in Reagents`);
        }
        if (errs.length) errorList.push({ step: stepStr(step), errors: errs });
      }
    }
    return errorList;
  }
  // nlp2xdl.py: error_list = set(all messages); abl == 2 message
  function feedbackMessage(prevXdl, errs) {
    const set = []; errs.forEach((e) => e.errors.forEach((m) => { if (!set.includes(m)) set.push(m); }));
    return `\n${prevXdl}\nThis XDL was not correct. These were the errors\n${set.join('\n')}\nPlease fix the errors.`;
  }
  function renderErrors(list) {
    if (!list.length) return '<span class="ok">[]  ← 空清單 = 語法正確，可以交給 TAMP</span>';
    return list.map((e) => `${e.step ? `<b>step:</b> ${esc(e.step)}\n` : ''}${e.errors.map((m) => `<span class="e">  • ${esc(m)}</span>`).join('\n')}`).join('\n\n');
  }

  /* ---------- iteration example (illustrative, reconstructed from the description of Fig. 9) ---------- */
  const NL0 = 'Add 30 g of red cabbage soup into a beaker. Add 10 g of acetic acid into the beaker, then stir the solution for 10 seconds.';
  const HW0 = ['beaker'];
  const ITER = [
`<XDL>
<Synthesis>
  <Hardware>
    <Component id="beaker"/>
  </Hardware>
  <Reagents>
    <Reagent name="red cabbage soup"/>
    <Reagent name="acetic acid"/>
  </Reagents>
  <Procedure>
    <Add vessel="beaker" reagent="red cabbage soup" quantity="30 g"/>
    <Add vessel="beaker" reagent="acetic acid" quantity="10 g"/>
    <Mix vessel="beaker" time="10 s"/>
  </Procedure>
</Synthesis>
</XDL>`,
`<XDL>
<Synthesis>
  <Hardware>
    <Component id="flask"/>
  </Hardware>
  <Reagents>
    <Reagent name="red cabbage soup"/>
    <Reagent name="acetic acid"/>
  </Reagents>
  <Procedure>
    <Add vessel="flask" reagent="red cabbage soup" amount="30 g"/>
    <Add vessel="flask" reagent="acetic acid" amount="10 g"/>
    <Stir vessel="flask" time="10 s"/>
  </Procedure>
</Synthesis>
</XDL>`,
`<XDL>
<Synthesis>
  <Hardware>
    <Component id="beaker"/>
  </Hardware>
  <Reagents>
    <Reagent name="red cabbage soup"/>
    <Reagent name="acetic acid"/>
  </Reagents>
  <Procedure>
    <Add vessel="beaker" reagent="red cabbage soup" amount="30 g"/>
    <Add vessel="beaker" reagent="acetic acid" amount="10 g"/>
    <Stir vessel="beaker" time="10 s"/>
  </Procedure>
</Synthesis>
</XDL>`];

  function screenXdl(k, errs) {
    const lines = ITER[k].split('\n').map((t) => ({ t }));
    const errLines = [];
    errs.forEach((e) => e.errors.forEach((m) => errLines.push({ t: '✗ ' + m, c: '#ff9a8f' })));
    CL.screen({
      title: `CLAIRify：第 ${k + 1} 次迭代`, badge: errs.length ? `verifier：${errLines.length} 個錯誤` : 'verifier：通過 ✓', badgeColor: errs.length ? '#b42318' : '#137a3e',
      cols: [
        { h: '自然語言（Chem-EDU exp0）', lines: [{ t: NL0 }, { t: ' ' }, { t: '可用硬體：beaker', c: '#9fb0c0' }] },
        { h: 'Generator（LLM）輸出的 XDL', mono: true, lines },
        { h: 'Verifier 回饋', mono: true, lines: errLines.length ? errLines.slice(0, 16) : [{ t: '[]  語法正確 → 交給 TAMP', c: '#7dffb0' }] },
      ],
      foot: errs.length ? '錯誤清單 + 上一版 XDL 一起放回提示詞，再問一次 LLM' : '通過：XDL → PDDLStream 目標 → 手臂動作',
    });
  }
  const PLAN_PH = ['perception：偵測 AprilTag（燒杯 A/B、目標容器）', 'pick(燒杯 A：紅甘藍汁)', 'move(→ 目標容器旁，約束：杯子保持直立)', 'pour(30 g → 目標容器)', 'place(燒杯 A)', 'pick(燒杯 B：醋酸)', 'move + pour(10 g)', 'place(燒杯 B)', 'stir(10 s，磁石攪拌)'];
  function screenPlan(k, title) {
    CL.screen({ title: title || 'TAMP：PDDLStream 依序完成每個目標', badge: k >= 0 ? `目前：第 ${k + 1} 步` : 'plan', badgeColor: '#5a4fcf',
      cols: [
        { h: 'XDL Procedure（目標 Goals）', mono: true, lines: ITER[2].split('\n').slice(9, 13).map((t) => ({ t: t.trim() })) },
        { h: 'Plan（動作序列）', lines: PLAN_PH.map((t, i) => ({ t: (i === k ? '▶ ' : '  ') + t, c: i === k ? '#ffe08a' : i < k ? '#7dffb0' : '#dbe4ec', bg: i === k ? '#3a3417' : null })) },
      ], foot: '在執行中：抓取前用手上相機重新估計位置（motion refinement）' });
  }
  function screenIdle() {
    CL.screen({ title: 'CLAIRify → TAMP → 機器人', badge: null,
      cols: [
        { h: '① 自然語言', lines: [{ t: '化學家用一般句子描述實驗' }, { t: ' ' }, { t: NL0, c: '#9fb0c0' }] },
        { h: '② CLAIRify', lines: [{ t: 'LLM 產生 XDL' }, { t: 'verifier 檢查語法與環境限制' }, { t: '有錯 → 錯誤回饋 → 重新產生' }, { t: '最多 10 次', c: '#9fb0c0' }] },
        { h: '③ 約束 TAMP + 技能', lines: [{ t: 'XDL → PDDLStream 目標' }, { t: '防灑約束運動規劃' }, { t: '倒液、攪拌、濁度量測' }, { t: '視覺回饋閉環', c: '#9fb0c0' }] },
      ], foot: '畫面是本頁的示意，不是論文介面' });
  }

  /* =====================================================================
     2. scenarios (3D)
     ===================================================================== */
  CL.say = SDL.say;
  async function runPH(id, base) {
    CL.reset('ph'); screenIdle();
    const src = CL.V.A, add = base ? CL.V.C : CL.V.B;
    SDL.say('① 感知：手上相機偵測每個容器上的 AprilTag，ID 對應到容器', 'perception');
    await CL.flashTags([CL.V.A, CL.V.B, CL.V.C], id);
    for (let k = 0; k < 3; k++) { screenXdl(k, verifyXDL(ITER[k], HW0)); SDL.say(`② CLAIRify 第 ${k + 1} 次：${k < 2 ? 'verifier 抓到錯誤 → 回饋給 LLM' : 'verifier 通過'}`, 'generator ⇄ verifier'); await sleep(1700, id); }
    screenPlan(1); SDL.say('③ pick：平行夾取燒杯 A（紅甘藍汁）', 'pick');
    await CL.grasp(src, id);
    screenPlan(2); SDL.say('③ move：帶著液體移動，末端姿態保持直立（約束運動規劃）', 'move');
    screenPlan(3); SDL.say('③ pour：只轉第 8 軸倒入目標容器', 'pour');
    await CL.pour(src, CL.dish, 40, id);
    screenPlan(4); await CL.place(src, id);
    screenPlan(5); SDL.say(base ? '加入小蘇打（鹼）' : '加入醋酸（酸）', 'pick');
    await CL.grasp(add, id);
    screenPlan(6);
    await CL.pour(add, CL.dish, 10, id);
    screenPlan(7); await CL.place(add, id);
    screenPlan(8); SDL.say('stir：IKA 磁石攪拌 10 秒；花青素（anthocyanin）遇酸變粉紅、遇鹼變藍', 'stir');
    CL.stir(500);
    await CL.colorTo(CL.dish, base ? '#3e6fd1' : '#e0559a', 2200, id);
    CL.stir(0);
    await CL.home(id);
    SDL.lastDone = base ? '紅甘藍汁 + 小蘇打 → 藍色（鹼）' : '紅甘藍汁 + 醋酸 → 粉紅色（酸）';
  }
  async function runLemon(id) {
    CL.reset('lemon'); screenIdle();
    CL.dish.g.visible = false;
    const cup = CL.V.D;
    SDL.say('Add 15 g of lemon juice and sugar mixture to a cup containing 30 g of sparkling water.', 'Chem-EDU · 廚房化學');
    await CL.grasp(CL.V.A, id);
    await CL.pour(CL.V.A, cup, 15, id);
    await CL.place(CL.V.A, id);
    SDL.say('Stir vigorously for 20 sec. → 食物不能碰攪拌子，改成「搖杯子」的攪拌動作', 'stir');
    await CL.grasp(cup, id);
    for (let i = 0; i < 6; i++) { await CL.arm.rollTo(rad(i % 2 ? -14 : 14), 260, id); }
    await CL.arm.rollTo(0, 260, id);
    await CL.place(cup, id);
    CL.dish.g.visible = true;
    await CL.home(id);
    SDL.lastDone = '檸檬汽水完成：攪拌方式換成搖杯（不接觸內容物）';
  }
  async function runTAMP(id) {
    CL.reset('ph');
    screenPlan(-1, 'Algorithm 2：TampForLabAutomation');
    SDL.say('line 1：xdlParser → Hardware/Reagents 變成物件 O，Procedure 變成一串目標 Goals', 'Alg. 2');
    await sleep(1500, id);
    SDL.say('line 2：perception(H, O) → 用 AprilTag 估計位置，建立初始狀態 I', 'Alg. 2');
    await CL.flashTags([CL.V.A, CL.V.B, CL.V.C], id);
    SDL.say('line 7：optimistic PDDLStream — 先假設 stream 會成功，用 Fast Downward 找出符號計畫；stream 產生候選夾取姿態', 'streams');
    const g = CL.ghostGrasps(CL.V.A, 10);
    await sleep(1800, id);
    SDL.say(`line 8：isStreamFeasible — 實際檢查：${g.filter((x) => x.ok).length} 個朝向手臂的夾取可行（綠），其餘被 IK／碰撞檢查淘汰（紅）`, 'streams');
    await sleep(2200, id);
    CL.clearGhosts();
    screenPlan(1);
    SDL.say('執行 pick → move → pour → place；抓取前用手上相機再估計一次位置（motion refinement）', 'execute');
    await CL.grasp(CL.V.A, id);
    screenPlan(3);
    await CL.pour(CL.V.A, CL.dish, 30, id);
    screenPlan(4);
    await CL.place(CL.V.A, id);
    SDL.say('line 12：updateSceneRepresentation — 依計畫結果更新狀態，再處理下一個目標', 'Alg. 2');
    await CL.home(id);
    SDL.lastDone = 'Algorithm 2 一個目標的循環：感知 → 樂觀規劃 → 檢查 stream → 執行 → 更新狀態';
  }
  async function runCarry(id, constrained) {
    CL.reset('ph');
    const v = CL.V.A;
    await CL.grasp(v, id);
    const a = V(-0.25, 1.05, 0.18), b = V(0.3, 1.02, 0.2);
    await CL.arm.moveTo(a, 1000, id, 'flat', 0);
    if (constrained) {
      SDL.say('有約束：每個取樣點都投影到 |pitch|、|roll| ≤ 0.1 rad 的流形上，杯子全程直立', 'constrained');
      await CL.arm.moveTo(b, 2600, id, 'flat', 0);
    } else {
      SDL.say('沒有約束：規劃器只保證起點與終點，路徑中間的姿態不受控，杯子傾斜就會灑出來', 'unconstrained');
      const p0 = CL.arm.tcpWorld();
      let spilled = false;
      await tween(2600, id, (e) => {
        const p = p0.clone().lerp(b, e);
        const s = CL.arm.ik(p, 'flat');
        Object.assign(CL.arm.q, { yaw: s.yaw, sh: s.sh, el: s.el, wr: s.wr + Math.sin(e * Math.PI) * 0.7, roll: Math.sin(e * Math.PI) * 0.9 });
        CL.arm.apply();
        if (e > 0.35 && !spilled) { spilled = true; CL.spill(v, 26, v.color); v.setFill({ mass: v.mass * 0.6 }); }
      });
    }
    await sleep(500, id);
    await CL.arm.joints({ roll: 0 }, 300, id);
    await CL.place(v, id);
    await CL.home(id);
    SDL.lastDone = constrained ? '有約束：沒有灑出' : '沒有約束：中途傾斜而灑出（示意）';
  }
  async function run8dof(id) {
    CL.reset('pour');
    SDL.highlight('servo', 2400);
    SDL.say('第 8 軸（Dynamixel 伺服馬達）只負責「沿夾爪軸旋轉」= 倒液', '8-DoF');
    await CL.grasp(CL.V.A, id);
    await CL.arm.moveTo(CL.pourPose(CL.dish, CL.V.A), 1400, id, 'flat', 0);
    for (let i = 0; i < 2; i++) { await CL.arm.rollTo(rad(70), 700, id); await CL.arm.rollTo(0, 700, id); }
    SDL.say('平行夾取：夾爪水平夾杯身，不碰杯口、不擋液流；7 軸版本在這種姿勢常卡到關節極限', 'parallel grasp');
    await sleep(1200, id);
    await CL.place(CL.V.A, id);
    await CL.home(id);
    SDL.lastDone = '第 8 軸：倒液只動這一軸';
  }
  let lastPour = null;
  async function runPourTrace(id) {
    const sim = lastPour || pourSim({ kind: 'shape', material: 'water', target: 50 });
    CL.reset('pour');
    const v = sim.material === 'salt' ? CL.V.B : CL.V.A;
    if (sim.material === 'salt') { v.setFill({ powder: 60 }); }
    await CL.grasp(v, id);
    await CL.arm.moveTo(CL.pourPose(CL.dish, v), 1400, id, 'flat', 0);
    SDL.say(`${sim.kind === 'pd' ? 'PD 控制' : 'shaping × PD'}：目標 ${sim.target} g（模擬軌跡，播放 2 倍速）`, sim.material === 'salt' ? '倒鹽' : '倒水');
    const T = sim.t[sim.t.length - 1];
    let lastI = 0;
    const p0 = v.mass, pw0 = v.powder;
    await tween(T * 500, id, (e) => {
      const tt = e * T;
      let i = lastI; while (i < sim.t.length - 1 && sim.t[i + 1] <= tt) i++; lastI = i;
      CL.arm.q.roll = rad(sim.th[i]); CL.arm.apply();
      const flowing = i > 0 && sim.m[i] > sim.m[i - 1] + 1e-4;
      const lip = v.g.localToWorld(V(-v.r, v.h, 0));
      const surf = CL.dish.g.localToWorld(V(0, 0.006 + SDL.clamp((CL.dish.mass + CL.dish.powder * 0.4) / CL.dish.cap, 0, 1) * CL.dish.h * 0.92, 0));
      CL.streamBetween(flowing ? lip : null, surf, sim.material === 'salt' ? '#f7f7f2' : '#9fd3ff');
      if (sim.material === 'salt') { v.setFill({ powder: Math.max(0, pw0 - sim.m[i]) }); CL.dish.setFill({ powder: sim.m[i] }); }
      else { v.setFill({ mass: Math.max(0, p0 - sim.m[i]) }); CL.dish.setFill({ mass: sim.m[i] }); }
      CL.ikaShow({ g: sim.r[i] });
      SDL.say(`t = ${sim.t[i].toFixed(1)} s · 傾角 ${sim.th[i].toFixed(0)}° · 實際倒入 ${sim.m[i].toFixed(1)} g · 秤顯示 ${sim.r[i].toFixed(1)} g（延遲）`, sim.kind === 'pd' ? 'PD' : 'shaping');
    }, 'lin');
    CL.streamBetween(null);
    await CL.arm.rollTo(0, 500, id);
    await CL.place(v, id);
    await CL.home(id);
    SDL.lastDone = `結束：實際 ${sim.final.toFixed(1)} g，誤差 ${sim.err >= 0 ? '+' : ''}${sim.err.toFixed(1)} g（示意模型）`;
  }
  async function runTurb(id) {
    CL.reset('sol');
    CL.dish.setFill({ mass: 30, color: '#bfe3ff', opacity: 0.6 }); CL.dish.powder = 10; CL.dish.setFill({});
    CL.cloud(CL.dish, 0.8);
    SDL.say('手上相機移到培養皿上方，往下拍', 'Fig. 7');
    await CL.lookDish(id);
    SDL.say('Hough Circle Transform 找最大的圓 = 培養皿 → 取外接正方形 → 轉 HSV → 平均 V（亮度）= 濁度', 'turbidity');
    await sleep(1800, id);
    CL.stir(600);
    for (let k = 0; k <= 10; k++) { CL.cloud(CL.dish, 0.8 * (1 - k / 10)); await sleep(160, id); }
    CL.stir(0);
    SDL.say('攪拌後殘留固體溶掉 → 變透明 → V 下降。比較「攪拌前後」的相對變化，而不是跟純水比', 'turbidity');
    await sleep(1600, id);
    CL.showFrustum(false);
    await CL.home(id);
    SDL.lastDone = '濁度：用亮度當代理指標，看攪拌前後的相對變化';
  }
  async function runSol(id, solute = 'salt') {
    const S = SOLUTES[solute];
    CL.reset('sol');
    CL.V.B.label = `溶質（${S.n}）`; CL.labelRefresh();
    CL.V.A.setFill({ mass: 100 });
    const sim = solSim(solute, 3);
    SDL.say(`Add ${S.g} g of ${S.en} to the dish.（論文表 3 的量）`, '溶解度');
    await CL.grasp(CL.V.B, id);
    await CL.pour(CL.V.B, CL.dish, Math.min(40, S.g), id, { powder: true, angle: 115, ms: 1300 });
    await CL.place(CL.V.B, id);
    CL.dish.powder = S.g; CL.dish.setFill({});
    // first round: show the full measurement motion once; later rounds keep holding the water beaker
    await CL.lookDish(id);
    SDL.say('先量一次：手上相機往下拍培養皿（之後每輪都量，動畫省略移動）', '濁度');
    await sleep(900, id);
    CL.showFrustum(false);
    await CL.grasp(CL.V.A, id);
    for (const row of sim.rows) {
      SDL.say(`第 ${row.n} 次：倒約 10 g 水（實際 ${row.add.toFixed(1)} g，累計 ${row.W.toFixed(1)} g）→ 量濁度 ${row.before.toFixed(1)}`, '溶解度');
      await CL.pour(CL.V.A, CL.dish, row.add * 0.4, id, { ms: 700 });
      CL.cloud(CL.dish, row.before / 100);
      CL.stir(600);
      SDL.say(`攪拌 90 秒（已加速）→ 濁度 ${row.before.toFixed(1)} → ${row.after.toFixed(1)}（下降 ${row.drop.toFixed(1)}%）`, '溶解度');
      await tween(1000, id, (e) => CL.cloud(CL.dish, SDL.lerp(row.before, row.after, e) / 100));
      CL.stir(0);
      if (row.drop < 5) { SDL.say(`下降 < 5% → 停止。N = ${row.n}，所需水量介於第 ${row.n - 2} 與第 ${row.n - 1} 次之間`, '判斷'); await sleep(1600, id); break; }
    }
    await CL.place(CL.V.A, id);
    await CL.home(id);
    SDL.lastDone = `估計水量 ${sim.water.toFixed(1)} g → 溶解度 ${sim.sol.toFixed(1)} g/100 g 水（文獻 ${S.lit}；示意模擬）`;
  }
  async function runRecryst(id) {
    CL.reset('recryst');
    SDL.say('Add 50 g of water to beaker. Heat the beaker filled with water for 1 min to 60 C.', '再結晶');
    await CL.grasp(CL.V.A, id);
    await CL.pour(CL.V.A, CL.dish, 50, id);
    await CL.place(CL.V.A, id);
    await tween(2200, id, (e) => { CL.plateGlow(0.7 * Math.sin(e * Math.PI * 0.5)); CL.ikaShow({ T: 25 + 35 * e, heat: true, g: 50 }); });
    SDL.say('Add 20 g of alum ...（論文 Fig. 14：機器人把明礬倒進容器、倒入熱水、加熱並攪拌）', '再結晶');
    await CL.grasp(CL.V.B, id);
    await CL.pour(CL.V.B, CL.dish, 20, id, { powder: true, angle: 115, ms: 1300 });
    await CL.place(CL.V.B, id);
    CL.stir(500);
    await tween(1500, id, (e) => { CL.dish.powder = 20 * (1 - e); CL.dish.setFill({}); });
    CL.stir(0);
    SDL.say('Cool the beaker for 30 min to 20 C. → 溶解度隨溫度下降，多出來的明礬析出成晶體', '冷卻');
    await tween(3000, id, (e) => { CL.plateGlow(0.7 * (1 - e)); CL.ikaShow({ T: 60 - 40 * e, heat: e < 0.2 }); CL.crystals(e); });
    await CL.home(id);
    SDL.lastDone = '明礬再結晶：加熱溶解 → 冷卻析出';
  }

  /* =====================================================================
     3. simulations (illustrative models — not the paper's code)
     ===================================================================== */
  // Pouring: delayed scale (3 s), flow above an onset angle that rises as the source empties.
  function pourSim(o) {
    const dt = 0.05, delay = o.delay != null ? o.delay : 3, target = o.target || 50, kind = o.kind;
    const kp = o.kp != null ? o.kp : 0.45, kd = o.kd != null ? o.kd : 0.2;
    const Td = o.Td != null ? o.Td : 1.0, Ti = o.Ti != null ? o.Ti : 2.0, Ta = o.Ta != null ? o.Ta : 1.2;
    const salt = o.material === 'salt';
    const k = salt ? 0.18 : 0.3, qmax = salt ? 4 : 7, src0 = 120;
    let th = 0, m = 0, t = 0, prevE = target, phase = 'fast', ph = 0, src = src0, pre = 0;
    const hist = [], out = { t: [], th: [], m: [], r: [], s: [], kind, material: o.material, target };
    const reading = (tt) => { const td = tt - delay; if (td <= 0) return 0; const i = Math.min(Math.floor(td / dt), hist.length - 1); return Math.round(hist[i] * 10) / 10; };
    while (t < 160) {
      const theta0 = 50 + 35 * (1 - src / src0);
      const r = reading(t), e = target - r, de = (e - prevE) / dt; prevE = e;
      const vpd = kp * e + kd * de;
      let w = 0, s = 0;
      if (kind === 'pd') { w = e > 0 ? vpd : -40; s = e > 0 ? 1 : -1; }
      else {
        const mag = Math.min(12, Math.max(3, Math.abs(vpd)));
        if (phase === 'fast') { w = 25; s = 1; if (th >= 40) phase = 'pre'; }
        else if (phase === 'pre') { w = 4; s = 1; pre += dt; if (r > 0.2) { phase = 'deact'; ph = 0; } }
        else {
          ph += dt;
          if (e <= (o.tol != null ? o.tol : 2)) phase = 'stop';
          if (phase === 'deact') { w = -mag; s = -1; if (ph >= Td) { phase = 'idle'; ph = 0; } }
          else if (phase === 'idle') { w = 0; s = 0; if (ph >= Ti) { phase = 'act'; ph = 0; } }
          else if (phase === 'act') { w = mag; s = 1; if (ph >= Ta) { phase = 'deact'; ph = 0; } }
          else { w = -40; s = -1; }
        }
      }
      w = SDL.clamp(w, -40, 40);
      th = SDL.clamp(th + w * dt, 0, 125);
      const q = th > theta0 ? Math.min(qmax, k * (th - theta0)) : 0;
      const dm = Math.min(src, q * dt); m += dm; src -= dm; hist.push(m);
      if (Math.round(t / dt) % 4 === 0) { out.t.push(+t.toFixed(2)); out.th.push(+th.toFixed(1)); out.m.push(+m.toFixed(2)); out.r.push(r); out.s.push(s); }
      t += dt;
      const stopped = kind === 'pd' ? e <= 0 : phase === 'stop';
      if (stopped && th <= 0.01 && reading(t) >= m - 0.05) break;
    }
    return Object.assign(out, { final: m, err: m - target, time: t, pre });
  }
  // Solubility: turbidity before/after stirring each pour, stop when the decrease < 5 %
  const SOLUTES = {
    salt: { n: '食鹽', en: 'salt', g: 13.9, lit: 35.8, paper: { W: 41.8, S: 33.2, err: 7.2 } },
    sugar: { n: '蔗糖', en: 'sugar', g: 60.0, lit: 203.9, paper: { W: 26.46, S: 226.8, err: 11.2 } },
    alum: { n: '明礬', en: 'alum', g: 3.0, lit: 11.4, paper: { W: 29.87, S: 10.0, err: 12.3 } },
  };
  function solSim(key, seed = 3) {
    const S = SOLUTES[key], rand = SDL.rng(seed);
    const rows = []; let W = 0, Uprev = S.g;
    const tb = (U) => 18 + 70 * Math.min(1, U / S.g) + SDL.gauss(rand) * 0.4;
    for (let n = 1; n <= 12; n++) {
      const add = 10 + SDL.gauss(rand) * 1.2;
      W += add;
      const before = tb(Uprev);
      const U = Math.max(0, S.g - (W * S.lit) / 100);
      const after = tb(U);
      const drop = Math.max(0, ((before - after) / before) * 100);
      rows.push({ n, add, W, before, after, drop, U });
      Uprev = U;
      if (drop < 5 && n >= 2) break;
    }
    const N = rows.length;
    const Wn2 = N >= 2 ? (rows[N - 3] ? rows[N - 3].W : 0) : 0, Wn1 = rows[N - 2] ? rows[N - 2].W : rows[N - 1].W;
    const water = (Wn2 + Wn1) / 2;
    const sol = (S.g / water) * 100;
    return { rows, N, Wn2, Wn1, water, sol, err: (Math.abs(sol - S.lit) / S.lit) * 100 };
  }

  /* =====================================================================
     4. widgets
     ===================================================================== */
  function mountStepper(el) {
    let k = 0;
    const draw = () => {
      const errs = verifyXDL(ITER[k], HW0);
      const constraints = `\nThe available Hardware is: ${pyJoinCut(HW0)}\n`;
      let instructions = NL0;
      if (k > 0) instructions = NL0 + ' ' + feedbackMessage(ITER[k - 1], verifyXDL(ITER[k - 1], HW0));
      const prompt = '‹XDL_description.txt 全文›' + constraints + '\nConvert to XDL:\n' + instructions;
      el.innerHTML = `<div class="wt">Algorithm 1 逐步看：第 ${k + 1} / 3 次迭代 ${guess('示意：XDL 是依 Fig. 9 的描述重建')}</div>
        <div class="ws">錯誤訊息由本頁移植的 <code>verify.py</code> 即時算出（可用硬體 = <code>beaker</code>，對應 Chem-EDU 的環境限制）。</div>
        <div class="row"><button class="act ghost" data-k="-1" type="button" ${k === 0 ? 'disabled' : ''}>← 上一次</button><button class="act" data-k="1" type="button" ${k === 2 ? 'disabled' : ''}>下一次 →</button><span class="pill ${errs.length ? 'bad' : 'ok'}">${errs.length ? `verifier：${errs.reduce((a, e) => a + e.errors.length, 0)} 個錯誤` : 'verifier：通過'}</span></div>
        <details class="more"${k > 0 ? ' open' : ''}><summary>這一次送給 LLM 的提示詞（照 <code>nlp2xdl.py</code> 組合）</summary><div class="out">${esc(prompt)}</div></details>
        <div class="wt" style="margin-top:6px">LLM 輸出（Generator）</div><div class="out">${esc(ITER[k])}</div>
        <div class="wt">Verifier 輸出</div><div class="out">${renderErrors(errs)}</div>`;
      $$('[data-k]', el).forEach((b) => (b.onclick = () => { k = SDL.clamp(k + +b.dataset.k, 0, 2); draw(); screenXdl(k, verifyXDL(ITER[k], HW0)); }));
    };
    draw(); screenXdl(0, verifyXDL(ITER[0], HW0));
  }
  const SAMPLES = {
    '迭代 1（有錯）': ITER[0], '迭代 2（環境限制錯）': ITER[1], '迭代 3（通過）': ITER[2],
    'repo 的 test01.xml': `<Synthesis>
  <Hardware>
    <Component id="beaker" type="beaker"/>
    <Component id="beaker2" type="beaker"/>
  </Hardware>

  <Reagents>
    <Reagent name="water"/>
    <Reagent name="sugar"/>
  </Reagents>

  <Procedure>
    <Add vessel="beaker" reagent="water" amount="10 mL"/>
    <Add vessel="beaker" reagent="sugar" amount="10 g"/>
    <Stir vessel="beaker" time="10 s"/>
    <Transfer from_vessel="beaker" to_vessel="beaker2"/>
  </Procedure>
</Synthesis>`,
    '模糊值（論文例）': `<XDL><Synthesis>
  <Hardware><Component id="V1"/></Hardware>
  <Reagents><Reagent name="solution"/></Reagents>
  <Procedure>
    <HeatChill vessel="V1" temp="boiling point" time="until it becomes white"/>
  </Procedure>
</Synthesis></XDL>`,
    '壞掉的 XML': `<XDL><Synthesis><Hardware><Component id="beaker"></Hardware></Synthesis></XDL>`,
  };
  function mountSandbox(el) {
    el.innerHTML = `<div class="wt">Verifier 沙盒（<code>verify.py</code> 的 JavaScript 移植）</div>
      <div class="ws">改下面的 XDL，按「執行」。可用硬體／試劑留空 = 不限制（論文：沒給清單就假設全部可用）。</div>
      <div class="row" style="margin-bottom:6px">${Object.keys(SAMPLES).map((k) => `<button type="button" class="act ghost" data-s="${esc(k)}">${k}</button>`).join('')}</div>
      <textarea rows="12" spellcheck="false" id="sbX"></textarea>
      <div class="row" style="margin:6px 0"><label>可用硬體 <input type="text" id="sbH" value="beaker" size="16"></label><label>可用試劑 <input type="text" id="sbR" value="" size="16" placeholder="逗號分隔"></label><button class="act" type="button" id="sbRun">執行 verify_xdl()</button></div>
      <div class="out" id="sbOut"></div>
      <details class="more"><summary>回饋給 LLM 的字串（<code>abl = 2</code>，論文表 4 最好的設計）</summary><div class="out" id="sbFb"></div></details>`;
    const X = $('#sbX', el);
    X.value = ITER[0];
    const run = () => {
      const split = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
      const errs = verifyXDL(X.value, split($('#sbH', el).value), split($('#sbR', el).value));
      $('#sbOut', el).innerHTML = renderErrors(errs);
      $('#sbFb', el).textContent = errs.length ? feedbackMessage(X.value, errs) : '（沒有錯誤，不需要回饋）';
    };
    $$('[data-s]', el).forEach((b) => (b.onclick = () => { X.value = SAMPLES[b.dataset.s]; run(); }));
    $('#sbRun', el).onclick = run;
    run();
  }
  function mountTags(el) {
    const tags = Object.keys(MANDATORY);
    el.innerHTML = `<div class="wt">XDL 動作標籤查詢（從 <code>verify.py</code> 的表格）</div>
      <div class="row"><select id="tgS">${tags.map((t) => `<option>${t}</option>`).join('')}</select><span class="legend-mini">共 ${tags.length} 個動作</span></div><div id="tgO"></div>`;
    const draw = () => {
      const t = $('#tgS', el).value;
      const man = MANDATORY[t], opt = OPTIONAL[t].filter((x) => !man.includes(x));
      $('#tgO', el).innerHTML = `<table class="t"><tr><th>必填（mandatory）</th><td>${man.length ? man.map((x) => `<code>${x}</code>`).join(' ') : '（無）'}</td></tr><tr><th>選填（optional）</th><td>${opt.length ? opt.map((x) => `<code>${x}</code>`).join(' ') : '（無）'}</td></tr></table>
      <div class="out">&lt;${t}${man.map((x) => ` ${x}="…"`).join('')} /&gt;</div>`;
    };
    $('#tgS', el).onchange = draw; draw();
  }
  function mountProjection(el) {
    el.innerHTML = `<div class="wt">投影式取樣：把隨機樣本「拉」到約束流形上 ${guess('2D 概念示意')}</div>
      <div class="ws">左：組態空間 (q₁, q₂)；藍線是約束流形 F(q) = 0（這裡用「平面 2 連桿的末端高度 = 0.9」當例子）。右：對應的手臂姿勢。論文的實際問題是 8 維、約束是末端 pitch 與 roll。</div>
      <canvas class="cv" width="840" height="440" id="pjC"></canvas>
      <div class="row" style="margin-top:6px"><button class="act" id="pjS" type="button">取一個樣本並投影</button><button class="act ghost" id="pjP" type="button">撒 40 點 → 連成 PRM</button><button class="act ghost" id="pjR" type="button">清除</button></div>
      <div class="out" id="pjO">Δq = J(q)⁺ F(q)，q ← q − Δq，重複直到 ‖F(q)‖ ≤ ε</div>`;
    const cv = $('#pjC', el), ctx = cv.getContext('2d');
    const L1 = 1, L2 = 0.8, C = 0.9;
    const F = (q) => L1 * Math.sin(q[0]) + L2 * Math.sin(q[0] + q[1]) - C;
    const J = (q) => [L1 * Math.cos(q[0]) + L2 * Math.cos(q[0] + q[1]), L2 * Math.cos(q[0] + q[1])];
    const S = 420, PI = Math.PI;
    const toPx = (q) => [((q[0] + PI) / (2 * PI)) * S, S - ((q[1] + PI) / (2 * PI)) * S];
    let pts = [], paths = [], edges = [], cur = null;
    let bg = null;
    const css = (n) => SDL.cssVar(n);
    function drawBg() {
      const img = ctx.createImageData(S, S);
      const N = S;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const q = [(i / N) * 2 * PI - PI, ((N - j) / N) * 2 * PI - PI];
        const f = F(q), k = 4 * (j * S + i);
        const near = Math.abs(f) < 0.012;
        const dark = SDL.isDark();
        const base = dark ? [26, 33, 40] : [241, 244, 246];
        const c = near ? (dark ? [51, 140, 237] : [37, 125, 224]) : f > 0 ? base.map((v) => v + (dark ? 6 : -6)) : base;
        img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
      }
      bg = img;
    }
    function draw() {
      if (!bg) drawBg();
      ctx.putImageData(bg, 0, 0);
      ctx.fillStyle = css('--panel'); ctx.fillRect(S, 0, cv.width - S, S);
      ctx.strokeStyle = css('--line'); ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
      ctx.fillStyle = css('--muted'); ctx.font = SDL.font(20, 500); ctx.fillText('q₁ →', S - 60, S - 10); ctx.fillText('q₂ ↑', 8, 24);
      ctx.strokeStyle = css('--s1'); ctx.globalAlpha = 0.5; ctx.lineWidth = 2;
      edges.forEach(([a, b]) => { const A = toPx(a), B = toPx(b); ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.stroke(); });
      ctx.globalAlpha = 1;
      paths.forEach((p) => {
        ctx.strokeStyle = css('--s2'); ctx.lineWidth = 2; ctx.beginPath();
        p.forEach((q, i) => { const P = toPx(q); i ? ctx.lineTo(...P) : ctx.moveTo(...P); }); ctx.stroke();
        const A = toPx(p[0]); ctx.fillStyle = css('--s2'); ctx.beginPath(); ctx.arc(...A, 6, 0, 7); ctx.fill();
      });
      pts.forEach((q) => { const P = toPx(q); ctx.fillStyle = css('--s1'); ctx.strokeStyle = css('--panel'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(...P, 6, 0, 7); ctx.fill(); ctx.stroke(); });
      // arm view
      const ox = S + 210, oy = 330, sc = 120;
      ctx.strokeStyle = css('--muted'); ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(S + 20, oy - C * sc); ctx.lineTo(cv.width - 20, oy - C * sc); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = css('--muted'); ctx.font = SDL.font(18, 500); ctx.fillText('約束：末端高度 = 0.9', S + 24, oy - C * sc - 10);
      const q = cur || [0.6, 1.0];
      const e1 = [ox + L1 * sc * Math.cos(q[0]), oy - L1 * sc * Math.sin(q[0])];
      const e2 = [e1[0] + L2 * sc * Math.cos(q[0] + q[1]), e1[1] - L2 * sc * Math.sin(q[0] + q[1])];
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(...e1); ctx.lineTo(...e2); ctx.stroke();
      ctx.fillStyle = Math.abs(F(q)) < 1e-3 ? css('--s3') : css('--s2'); ctx.beginPath(); ctx.arc(...e2, 10, 0, 7); ctx.fill();
      ctx.fillStyle = css('--ink'); ctx.fillRect(ox - 22, oy, 44, 12);
    }
    function project(q, log) {
      const path = [q.slice()];
      for (let it = 0; it < 50; it++) {
        const f = F(q); if (Math.abs(f) < 1e-4) break;
        const j = J(q), n2 = j[0] * j[0] + j[1] * j[1]; if (n2 < 1e-9) break;
        q = [q[0] - (j[0] / n2) * f, q[1] - (j[1] / n2) * f];
        q = q.map((v) => ((v + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI);
        path.push(q.slice());
        if (log) log.push(`iter ${it + 1}: F(q) = ${F(q).toExponential(2)}`);
      }
      return path;
    }
    $('#pjS', el).onclick = () => {
      const q0 = [Math.random() * 2 * PI - PI, Math.random() * 2 * PI - PI];
      const log = [`樣本 q = (${q0[0].toFixed(2)}, ${q0[1].toFixed(2)})，F(q) = ${F(q0).toFixed(3)}`];
      const p = project(q0, log);
      paths.push(p); const qe = p[p.length - 1]; pts.push(qe); cur = qe;
      $('#pjO', el).textContent = log.join('\n') + `\n→ 投影後 q = (${qe[0].toFixed(3)}, ${qe[1].toFixed(3)})，在流形上 ✓（${p.length - 1} 次牛頓迭代）`;
      draw();
    };
    $('#pjP', el).onclick = () => {
      for (let i = 0; i < 40; i++) { const p = project([Math.random() * 2 * PI - PI, Math.random() * 2 * PI - PI]); pts.push(p[p.length - 1]); }
      edges = [];
      pts.forEach((a, i) => pts.forEach((b, j) => {
        if (j <= i) return;
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d > 0.7) return;
        const mid = project([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        const m = mid[mid.length - 1];
        if (Math.hypot(m[0] - (a[0] + b[0]) / 2, m[1] - (a[1] + b[1]) / 2) < 0.12) edges.push([a, b]);
      }));
      paths = []; $('#pjO', el).textContent = `${pts.length} 個流形上的點，${edges.length} 條邊（相鄰且中點投影後仍靠近 → 視為可連）。PRM* 在這張圖上找路徑。`;
      draw();
    };
    $('#pjR', el).onclick = () => { pts = []; paths = []; edges = []; cur = null; $('#pjO', el).textContent = 'Δq = J(q)⁺ F(q)，q ← q − Δq，重複直到 ‖F(q)‖ ≤ ε'; draw(); };
    SDL.onTheme(() => { bg = null; if (document.body.contains(cv)) draw(); });
    draw();
  }
  function mountPour(el) {
    el.innerHTML = `<div class="wt">倒液控制器模擬 ${guess('示意模型：自己寫的簡化物理，不是論文程式')}</div>
      <div class="ws">秤的讀數延遲 <b>3 秒</b>（論文 §4.4.1、§5）。PD 直接追秤的讀數；shaping 則「倒一點 → 退回 → 等 → 再倒」。</div>
      <div class="row"><label>材料 <select id="pdM"><option value="water">水</option><option value="salt">鹽（顆粒）</option></select></label>
      <label>控制 <select id="pdK"><option value="shape">shaping × PD</option><option value="pd">只用 PD（基準）</option></select></label>
      <label>目標 <input type="number" id="pdT" value="50" min="10" max="80" step="5" style="width:60px"> g</label></div>
      <div class="row"><label>秤延遲 <input type="range" id="pdD" min="0" max="5" step="0.5" value="3"> <span id="pdDv">3</span> s</label>
      <label>T<sub>deactive</sub> <input type="range" id="pdTd" min="0.4" max="2" step="0.1" value="1.0"> <span id="pdTdv">1.0</span></label>
      <label>T<sub>idle</sub> <input type="range" id="pdTi" min="0" max="4" step="0.2" value="2.0"> <span id="pdTiv">2.0</span></label>
      <label>T<sub>activate</sub> <input type="range" id="pdTa" min="0.4" max="2" step="0.1" value="1.2"> <span id="pdTav">1.2</span></label></div>
      <div class="row" style="margin:6px 0"><button class="act" id="pdRun" type="button">模擬</button>${act('pourplay', '▶ 在 3D 播放這條軌跡', true)}</div>
      <div id="pdStat"></div><div id="pdC1"></div><div id="pdC2"></div>`;
    const go = () => {
      ['D', 'Td', 'Ti', 'Ta'].forEach((k) => { $(`#pd${k}v`, el).textContent = $(`#pd${k}`, el).value; });
      const sim = pourSim({ kind: $('#pdK', el).value, material: $('#pdM', el).value, target: +$('#pdT', el).value, delay: +$('#pdD', el).value, Td: +$('#pdTd', el).value, Ti: +$('#pdTi', el).value, Ta: +$('#pdTa', el).value });
      lastPour = sim;
      $('#pdStat', el).innerHTML = stats([['實際倒入', sim.final.toFixed(1) + ' g', `目標 ${sim.target} g`], ['誤差', (sim.err >= 0 ? '+' : '') + sim.err.toFixed(1) + ' g', (100 * sim.err / sim.target).toFixed(1) + '%'], ['時間', sim.time.toFixed(1) + ' s', sim.kind === 'shape' ? `預倒 ${sim.pre.toFixed(1)} s` : '']]);
      SDL.chart.lines($('#pdC1', el), { title: '重量（g）', series: [{ name: '實際倒入', pts: sim.t.map((t, i) => [t, sim.m[i]]) }, { name: '秤的讀數（延遲）', pts: sim.t.map((t, i) => [t, sim.r[i]]), step: true }], refs: [{ y: sim.target, label: '目標' }], xName: 't (s)', xLabel: '時間 (s)', yDec: 1, xDec: 1, height: 190 });
      SDL.chart.lines($('#pdC2', el), { title: '手腕傾角 θ（°）— 第 8 軸', series: [{ name: '傾角', pts: sim.t.map((t, i) => [t, sim.th[i]]) }], xName: 't (s)', xLabel: '時間 (s)', yDec: 0, xDec: 1, height: 160 });
    };
    $$('select,input', el).forEach((x) => x.addEventListener('input', go));
    $('#pdRun', el).onclick = go;
    go();
  }
  function mountTurb(el) {
    el.innerHTML = `<div class="wt">濁度 = 培養皿區域的平均亮度 V ${guess('合成影像')}</div>
      <div class="ws">拖動「未溶固體」→ 影像變混濁 → 程式真的逐像素算 HSV 的 V = max(R,G,B)，取正方形 ROI 平均。</div>
      <canvas class="cv" width="640" height="360" id="tbC"></canvas>
      <div class="row" style="margin-top:6px"><label>未溶固體 <input type="range" id="tbK" min="0" max="100" value="70"></label><span class="pill mid" id="tbV"></span></div>`;
    const cv = $('#tbC', el), ctx = cv.getContext('2d');
    const draw = () => {
      const k = +$('#tbK', el).value / 100;
      ctx.fillStyle = '#2b2f33'; ctx.fillRect(0, 0, 640, 360);
      // stir plate
      ctx.fillStyle = '#8f969c'; ctx.beginPath(); ctx.arc(320, 180, 160, 0, 7); ctx.fill();
      // dish
      ctx.fillStyle = '#5d6a74'; ctx.beginPath(); ctx.arc(320, 180, 120, 0, 7); ctx.fill();
      const rnd = SDL.rng(5);
      for (let i = 0; i < 900 * k; i++) { const a = rnd() * 7, r = Math.sqrt(rnd()) * 115; ctx.fillStyle = `rgba(245,245,240,${0.25 + rnd() * 0.5})`; ctx.beginPath(); ctx.arc(320 + Math.cos(a) * r, 180 + Math.sin(a) * r, 2 + rnd() * 4, 0, 7); ctx.fill(); }
      ctx.fillStyle = `rgba(235,238,240,${0.55 * k})`; ctx.beginPath(); ctx.arc(320, 180, 118, 0, 7); ctx.fill();
      ctx.fillStyle = '#fafafa'; ctx.save(); ctx.translate(320, 180); ctx.rotate(0.4); ctx.fillRect(-28, -6, 56, 12); ctx.restore();
      // measure V over ROI (square bounding the detected circle)
      const x0 = 200, y0 = 60, s = 240;
      const d = ctx.getImageData(x0, y0, s, s).data;
      let sum = 0; for (let i = 0; i < d.length; i += 4) sum += Math.max(d[i], d[i + 1], d[i + 2]);
      const Vavg = sum / (d.length / 4);
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(320, 180, 120, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#ff5a5a'; ctx.strokeRect(x0, y0, s, s);
      ctx.fillStyle = '#ffd34d'; ctx.font = SDL.font(18, 600); ctx.fillText('Hough 圓', 446, 70); ctx.fillStyle = '#ff7a7a'; ctx.fillText('ROI（外接正方形）', 448, 300);
      $('#tbV', el).textContent = `平均 V = ${Vavg.toFixed(1)} / 255`;
    };
    $('#tbK', el).oninput = draw; draw();
  }
  function mountSol(el) {
    el.innerHTML = `<div class="wt">溶解度判斷流程 ${guess('示意模擬：溶解量用文獻溶解度、每次倒水加上隨機誤差')}</div>
      <div class="row"><label>溶質 <select id="slS"><option value="salt">食鹽 13.9 g</option><option value="sugar">蔗糖 60.00 g</option><option value="alum">明礬 3.00 g</option></select></label><label>亂數種子 <input type="number" id="slR" value="3" style="width:56px"></label>${act('solplay', '▶ 在 3D 播放', true)}</div>
      <div class="tw" id="slT"></div><div class="out" id="slO"></div>`;
    const draw = () => {
      const key = $('#slS', el).value, S = SOLUTES[key], r = solSim(key, +$('#slR', el).value);
      $('#slT', el).innerHTML = `<table class="t"><thead><tr><th>N</th><th class="n">這次加水 (g)</th><th class="n">累計水 (g)</th><th class="n">濁度 攪拌前</th><th class="n">攪拌後</th><th class="n">下降</th></tr></thead><tbody>${r.rows.map((x) => `<tr${x.drop < 5 ? ' style="background:var(--ok-soft)"' : ''}><td>${x.n}</td><td class="n">${x.add.toFixed(1)}</td><td class="n">${x.W.toFixed(1)}</td><td class="n">${x.before.toFixed(1)}</td><td class="n">${x.after.toFixed(1)}</td><td class="n">${x.drop.toFixed(1)}%</td></tr>`).join('')}</tbody></table>`;
      $('#slO', el).textContent = `第 ${r.N} 次下降 < 5% → 第 ${r.N} 次倒水前已經沒有殘留\n所需水量介於 W(N−2) = ${r.Wn2.toFixed(1)} g 與 W(N−1) = ${r.Wn1.toFixed(1)} g → 取平均 ${r.water.toFixed(1)} g\n溶解度 = ${S.g} / ${r.water.toFixed(1)} × 100 = ${r.sol.toFixed(1)} g/100 g 水（文獻 20 °C：${S.lit}，誤差 ${r.err.toFixed(1)}%）\n論文實測：水 ${S.paper.W} g → ${S.paper.S}，誤差 ${S.paper.err}%`;
    };
    $$('select,input', el).forEach((x) => x.addEventListener('input', draw)); draw();
  }

  /* =====================================================================
     5. chapters
     ===================================================================== */
  const CAM = {
    over: [1.5, 1.55, 1.75, 0, 0.98, -0.05], screen: [-0.12, 1.45, 0.62, -0.8, 1.38, -0.5], bench: [1.05, 1.25, 1.2, 0.1, 0.85, 0.12],
    tool: [0.95, 1.2, 0.85, 0.2, 0.95, 0.15], ika: [0.85, 1.12, 0.85, 0.36, 0.86, 0.12], dish: [0.62, 1.15, 0.6, 0.36, 0.88, 0.1],
  };
  const chapters = [
    {
      id: 'overview', no: 0, t: '總覽：從一句話到機器人', sec: 'Abstract · Fig. 1–2', en: 'Overview', cam: CAM.over,
      enter: () => { CL.reset('ph'); screenIdle(); },
      html: () => `
        <div class="box key"><span class="bt">一句話</span>讓化學家用<b>自然語言</b>下指令：LLM 把句子翻成化學實驗語言 <b>XDL</b>，用 <b>verifier</b> 反覆抓錯直到語法正確（CLAIRify）；再用<b>約束任務與運動規劃（TAMP）</b>算出「不會灑」的手臂動作，配合倒液、濁度量測等技能，在一般用途手臂上做完實驗。</div>
        ${act('play', '▶ 播放完整流程（紅甘藍 pH 變色）')}
        <h3>整體流程 ${fig('Fig. 1')} ${fig('Fig. 2')}</h3>
        <ol class="steps">
          <li><b>輸入</b>：自然語言實驗描述（＋可選的環境限制：有哪些器材、試劑）。</li>
          <li><b>CLAIRify</b>：Generator（LLM）產生 XDL → Verifier（規則式語法檢查）→ 有錯就把錯誤清單和上一版 XDL 放回提示詞，再生成一次。</li>
          <li><b>TAMP</b>：XDL 的 Procedure 變成 PDDLStream 的目標；感知（AprilTag）建立初始狀態；規劃出動作序列與軌跡，運動中保持杯子直立（防灑約束）。</li>
          <li><b>技能</b>：倒液（shaping 函數 + PD）、攪拌、加熱、濁度量測；執行時用視覺回饋修正。</li>
        </ol>
        <h3>關鍵數字</h3>
        ${stats([['XDL 成功產生（Chem-RnD）', '105/108', 'SynthReader 92/108'], ['專家偏好', '75 : 13', 'CLAIRify : SynthReader（20 個差不多）'], ['verifier 平均呼叫', '2.58 次', 'Chem-RnD（Chem-EDU 1.14）'], ['約束規劃成功率', '97%', '8 軸；7 軸 84%'], ['倒液相對誤差', '8.1% / 8.8%', '水／鹽；PD 81.4% / 24.1%'], ['食鹽溶解度誤差', '7.2%', '對文獻值']])}
        <h3>兩個「閉環」</h3>
        <ul><li><b>化學任務層</b>：線上視覺回饋估計實驗進度（例：溶解了沒）。</li><li><b>運動／技能層</b>：執行時用視覺回饋修正計畫（例：抓之前再看一次位置）。</li></ul>
        <div class="box note"><span class="bt">怎麼用這一頁</span>左邊依論文章節排；右邊是重點與互動元件；中間 3D 可以拖曳旋轉、點器材看說明。標 ${guess()} 的是本頁為了說明而做的示意，標 ${mine()} 的是我對論文的解讀，標 ${codeT()} 的內容來自官方程式碼。</div>
        <div class="src">原文：Yoshikawa, Skreta, Darvish, Arellano-Rubach, Ji, Kristensen, Li, Zhao, Xu, Kuramshin, Aspuru-Guzik, Shkurti, Garg. <i>Autonomous Robots</i> 47, 1057–1086 (2023). 開放取用（CC BY 4.0）。本頁為學習用的改寫與示意。</div>`,
      acts: { play: (id) => runPH(id, false) },
    },
    {
      id: 'intro', no: 1, t: '動機與貢獻', sec: '§1 Introduction', en: 'Why natural language + general-purpose robots', cam: CAM.bench,
      enter: () => { CL.reset('none'); screenIdle(); },
      html: () => `
        <h3>背景：自駕實驗室（SDL）</h3>
        <p>化學實驗多半靠專家手做：再現性差、耗資源、難放大。SDL 把實驗自動化。作者主張用<b>一般用途手臂</b>而不是專用設備：可以操作給人用的現有儀器、比較好改配置、少買硬體。</p>
        <h3>要解決的問題</h3>
        <table class="t"><tr><th>層級</th><th>挑戰</th></tr>
        <tr><td>NLP</td><td>把自然語言轉成機器可執行的指令。LLM 輸出常有語法錯；對<b>資料很少的領域專用語言（DSL）</b>零樣本表現差，微調又需要模型權重與資料、成本高。</td></tr>
        <tr><td>規劃</td><td>用 NLP 給的中間目標＋感知資訊，規劃考慮安全的任務與動作。</td></tr>
        <tr><td>感知</td><td>辨識透明／不透明物體、估計姿態、監測合成狀態（例：溶了沒）。</td></tr>
        <tr><td>操作</td><td>帶液體移動不灑、倒液、使用工具；高精度與再現性。</td></tr>
        <tr><td>安全</td><td>多層：高層（實驗步驟順序）＋低層（搬運不灑）。</td></tr></table>
        <h3>貢獻</h3>
        <ol>
          <li>端到端閉環框架：自然語言 → 結構化長程任務計畫 → 約束 TAMP 執行，整合感知、操作技能與視覺評估。</li>
          <li><b>(I)</b> 規則式迭代 verifier：檢查語法與環境限制，改善資料稀少領域的零樣本生成。</li>
          <li><b>(II)</b> 在 PDDLStream 裡加入約束運動規劃，搬液體與粉末時不灑；加第 8 軸後成功率 97%（7 軸 84%）。</li>
          <li>仿人倒液技能：水 8.1%、鹽 8.8% 相對誤差（基準 81.4%、24.1%），不用複雜感測器。</li>
          <li>XDL 生成勝過 SynthReader；也比 ARChemist（固定物體、靜態工作區的有限狀態機）更彈性。</li>
          <li>溶解度（食鹽誤差 7.2%）與明礬再結晶實驗成功。</li>
        </ol>
        <div class="box key"><span class="bt">為什麼選 XDL？</span>XDL（Chemical Description Language，Mehr et al. 2020）是 XML 格式、<b>與硬體無關</b>的化學步驟語言；人看得懂、機器可解析，適合當「自然語言 ↔ 機器人」的中間層。</div>`,
    },
    {
      id: 'related', no: 2, t: '相關研究', sec: '§2 Related work', en: 'Where CLAIRify sits', cam: CAM.over,
      enter: () => { CL.reset('none'); screenIdle(); },
      html: () => `
        <table class="t">
        <tr><th>主題</th><th>代表研究</th><th>本論文的差異</th></tr>
        <tr><td>§2.1 實驗室自動化</td><td>Chemputer（文獻 → XDL → 合成）、行動機器人化學家（Burger 2020）、ARChemist（溶解度、結晶）、力感測吸管、刮粉末、模仿人類動作、薄膜最佳化</td><td>以往多是預先寫死的 pick &amp; place、靜態且手調的環境，沒有約束滿足保證</td></tr>
        <tr><td>§2.2 化學 LLM</td><td>MolT5、Chemformer、Galactica；GPT-3 免訓練、貝氏最佳化、ChemCrow、Boiko 2023</td><td>不訓練模型，用迭代提示＋TAMP 提高可靠度</td></tr>
        <tr><td>§2.3 LLM＋外部知識</td><td>Mind's Eye（物理模擬）、Toolformer（API，需微調）、LEVER（訓練過的 verifier，SQL）、LLM-Augmenter（最接近）</td><td>不微調、不需要模型先懂目標語言；知識放在 verifier 與提示詞裡</td></tr>
        <tr><td>§2.4 LLM 任務規劃</td><td>SayCan、Inner Monologue、Code as Policies、ProgPrompt、PaLM-E、Text2Motion、LLM-GROP、Inagaki 2023</td><td>它們多生成 Python（網路上很多）；DSL 必須把語言規則放進提示詞。本文還接上 TAMP 處理機器人本體與場景</td></tr>
        <tr><td>§2.5 有約束的 TAMP</td><td>Toussaint、PDDLStream（Garrett 2020）、幾何加速、學習式搜尋</td><td>PDDLStream 本身不處理「不灑」這類約束 → 加入投影式取樣（Kingston 2019）</td></tr>
        <tr><td>§2.6 技能與儀器</td><td>Kennedy 2019（最佳軌跡＋系統辨識）、Huang 2021（自監督學習倒水）、HeinSight（濁度）</td><td>用延遲的商用秤、免模型，也能倒顆粒固體；用相對濁度變化判斷溶解</td></tr>
        </table>`,
    },
    {
      id: 'clairify', no: 3, t: 'CLAIRify：Generator × Verifier', sec: '§3.1 · Algorithm 1 · Fig. 3–4, 9', en: 'Verifier-assisted iterative prompting', cam: CAM.screen,
      enter: () => { CL.reset('ph'); },
      html: () => `
        <div class="box key"><span class="bt">核心想法</span>「錯誤是有用的提示」：verifier 只負責<b>指出</b>哪裡錯（規則式，不懂語意），<b>修正</b>交給 LLM（懂語意）。把錯誤清單＋錯的 XDL 放回提示詞，就能在不微調的情況下產生合法的 DSL。</div>
        <h3>Algorithm 1</h3>
        <pre><code>IterativePrompting(L, x):          # L = 結構化語言說明, x = 自然語言指令
  y = Generator(L, x)
  errors = Verifier(y)
  while len(errors) &gt; 0 and not timeout:
      y = Generator(L, x, y, errors)  # 帶著上一版與錯誤
      errors = Verifier(y)
  return y</code></pre>
        <h3>Generator 的提示詞 ${fig('Fig. 3')}</h3>
        <ul><li><b>Snippet 1（第一次）</b>：XDL 說明（檔案結構、可用動作＝函式、參數、文件）＋「Convert to XDL」＋自然語言指令。</li>
        <li><b>Snippet 2（之後）</b>：同上，再接上一版 XDL 與錯誤清單。錯誤訊息刻意寫得精簡，節省 context 長度。</li></ul>
        ${W('wStep')}
        <h3>網頁介面 ${fig('Fig. 4')} §3.1.4</h3>
        <p>瀏覽器左欄輸入實驗描述、按 Translate，右欄顯示執行紀錄與有語法上色的 XDL；後端是 Python Flask。以 Chem-EDU 的 Experiment 0 在不同日期時段量 3 次：<b>每次迭代約 33 ± 3 秒，共呼叫 generator 2 次</b>；時間主要取決於 OpenAI 伺服器回應與迭代次數。</p>
        <div class="box code"><span class="bt">程式碼 ${codeT()}</span><code>web-interface/main.py</code>：Flask＋SocketIO 即時推送訊息；除了論文用的 <code>text-davinci-003</code>，還能選 <code>gpt-3.5-turbo</code>／<code>gpt-4</code>（ChatCompletion，加了 system prompt）。</div>`,
      mount: (b) => mountStepper($('#wStep', b)),
    },
    {
      id: 'verifier', no: 4, t: 'Verifier 與環境限制', sec: '§3.1.2–3.1.3 · verify.py', en: 'Syntax checker, static analysis, resource constraints', cam: CAM.screen,
      enter: () => { CL.reset('ph'); screenXdl(1, verifyXDL(ITER[1], HW0)); },
      html: () => `
        <h3>Verifier 檢查什麼（論文 §3.1.2）</h3>
        <ol><li>能不能被解析成 XML</li><li>動作標籤是否存在</li><li>必填屬性有沒有</li><li>選填屬性是否允許</li><li>Procedure 用到的器材／試劑有沒有在 Hardware／Reagents 宣告（基本的靜態分析）</li><li>有給環境限制時：是否用了限制清單以外的資源</li></ol>
        <p>任何一項失敗就判定無效，回傳錯誤清單；<b>verifier 不提修正方法</b>，因為那需要語意理解。</p>
        <h3>環境限制 §3.1.3</h3>
        <p>機器人工作區的資源有限：把「可用器材、試劑」放進 generator 的提示詞，verifier 也檢查有沒有用清單外的東西。沒給清單就假設全部可用。Chem-EDU 的例子：機器人只有一種混合容器叫 <code>beaker</code>。</p>
        ${W('wSand')}
        <h3>讀 <code>verify.py</code> 發現的細節 ${codeT()} ${mine('程式觀察')}</h3>
        <ul>
        <li>錯誤以 <code>{"step": 那一行, "errors": [...]}</code> 回傳；<code>nlp2xdl.py</code> 再把所有訊息<b>去重</b>（Python <code>set</code>）接成一串。</li>
        <li>Procedure 只檢查<b>直接子元素</b>；論文的 XDL 說明允許 <code>&lt;Prep&gt;</code>、<code>&lt;Reaction&gt;</code> 分段，但 verifier 會把它們當成「沒有這個動作」。</li>
        <li>器材檢查前的條件 <code>"Hardware" not in step.lower()</code> 永遠成立（小寫字串裡不會有大寫 H），所以這個檢查一定會跑。</li>
        <li><code>', '.join(list)[:-2]</code> 會切掉最後 2 個字元；原本是因為清單從檔案 <code>split("\\n")</code> 讀進來、最後多一個空字串，剛好切掉 <code>", "</code>。</li>
        <li>Component 沒有 <code>id</code>、或有限制時 Reagent 沒有 <code>name</code>，Python 版會直接 <code>KeyError</code>（沙盒裡用訊息代替）。</li>
        <li>「允許的屬性」用 <code>set</code> 串接，Python 版每次順序可能不同；本頁固定順序。</li></ul>`,
      mount: (b) => mountSandbox($('#wSand', b)),
    },
    {
      id: 'xdl', no: 5, t: 'XDL 語言', sec: 'Appendix B · §3.2.1', en: 'Chemical Description Language', cam: CAM.screen,
      enter: () => { CL.reset('ph'); screenXdl(2, []); },
      html: () => `
        <p>XDL 是 XML 語法，三個必要區段：</p>
        <table class="t"><tr><th>區段</th><th>內容</th><th>TAMP 怎麼用</th></tr>
        <tr><td><code>&lt;Hardware&gt;</code></td><td>宣告虛擬容器（<code>Component id</code>）；每個試劑原則上有自己的容器</td><td>→ 初始物件 O</td></tr>
        <tr><td><code>&lt;Reagents&gt;</code></td><td>宣告試劑（<code>Reagent name</code>）；事先混好的東西當成一個試劑（例：「檸檬汁加糖」）</td><td>→ 初始物件 O</td></tr>
        <tr><td><code>&lt;Procedure&gt;</code></td><td>依序列出步驟（可分 Prep／Reaction／Workup／Purification）</td><td>→ 一串目標 Goals</td></tr></table>
        <h3>可用動作（附錄 B 的分類）</h3>
        <ul><li>液體處理：Add、Separate、Transfer</li><li>攪拌：StartStir、Stir、StopStir</li><li>溫度：HeatChill、HeatChillToTemp、StartHeatChill、StopHeatChill</li><li>惰性氣體：EvacuateAndRefill、Purge、StartPurge、StopPurge</li><li>過濾：Filter、FilterThrough、WashSolid</li><li>特殊：Wait、Repeat</li><li>其他：CleanVessel、Crystallize、Dissolve、Dry、Evaporate、Irradiate、Precipitate、ResetHandling、RunColumn</li></ul>
        ${W('wTags')}
        <h3>擴充：<code>&lt;Monitor&gt;</code> 量濁度</h3>
        <p>當時的 XDL 2.0.1 標準只支援監測溫度與 pH。作者在給 LLM 的 XDL 說明裡加了「可以監測濁度」，LLM 就能正確把它用在溶解度實驗的計畫中——新技能只要<b>把說明附加到提示詞</b>即可。</p>
        <div class="box note"><span class="bt">取捨（§5）</span>用 XDL 當中間語言讓人可以檢查 LLM 的理解，但 XDL 的表達力限制了機器人能做的動作；直接生成機器人程式可以更彈性，但可讀性會下降。</div>`,
      mount: (b) => mountTags($('#wTags', b)),
    },
    {
      id: 'tamp', no: 6, t: 'TAMP 與 PDDLStream', sec: '§3.2–3.2.1 · Algorithm 2 · Fig. 2b', en: 'Task and motion planning for chemistry', cam: CAM.bench,
      enter: () => { CL.reset('ph'); screenPlan(-1, 'Algorithm 2：TampForLabAutomation'); },
      html: () => `
        <p>執行框架三部分：<b>感知</b>、<b>TAMP</b>、<b>操作技能</b>。感知用 AprilTag 估計位置（假設事先知道容器內容與大小，每個容器對應一個 tag ID）；TAMP 同時產生高階動作序列與軌跡；技能透過 ROS 呼叫實驗室儀器。</p>
        ${act('play', '▶ 播放 Algorithm 2（感知 → stream → 執行）')}
        <h3>Algorithm 2</h3>
        <pre><code> 1: Goals, O ← xdlParser(χ)            # Procedure→目標, Hardware/Reagents→物件
 2: I ← perception(H, O)                # 感知→初始狀態
 3: if not passConditions(I, O): return ∅
 4: plan = ∅, P = ∅
 5: for G in Goals:
 6:   while time() ≤ t_max:
 7:     P = optimisticPddlStreamPlan(I, G, D)
 8:     if P ≠ ∅ and isStreamFeasible(P): break
10:   if P = ∅: return ∅
11:   plan ← plan ∪ P
12:   I = updateSceneRepresentation(I, P)
14: return plan</code></pre>
        <h3>PDDLStream</h3>
        <p>問題是一組 <b>(P, A, S, O, I, G)</b>：謂詞 P（物件關係的布林函數）、動作 A（前提與效果）、<b>stream S</b>、初始物件 O、初始狀態 I、目標 G。Stream 是「條件取樣器」：產生滿足條件的連續量物件，例如可行的夾取姿態、無碰撞路徑；產生的 certified 謂詞會擴充 I，當作其他動作的前提。</p>
        <p>定義 4 種動作：<b>pick、move、place、pour</b>。move 用約束運動規劃把末端從夾取姿態移到放置／倒液姿態。</p>
        <p>求解：先「樂觀地」實例化 stream（假設會成功），用古典 PDDL 規劃器（Fast Downward）找符號計畫；找到後才真的評估計畫裡的 stream 是否可行；不行就擴大樂觀 stream 的集合再找。</p>
        <h3>執行時修正計畫</h3>
        <ul><li><b>Motion refinement</b>：放下再夾、碰撞都會讓物體位置變；手上相機離物體越近、手眼校正誤差越小 → <b>抓取前再估一次姿態</b>並修正軌跡（假設擾動有界，不改變邏輯狀態）。</li>
        <li><b>Task refinement</b>：「加酸直到 pH = 7」這種條件步驟，重複次數在規劃時未知 → 執行時依感知回饋重複。</li></ul>
        <div class="box note">圖中綠／紅的半透明夾爪是 stream 產生的候選夾取 ${guess()}：朝向手臂、IK 可解的留下。</div>`,
      acts: { play: runTAMP },
    },
    {
      id: 'constraint', no: 7, t: '防灑：約束運動規劃', sec: '§3.2.2 · Algorithm 3', en: 'Constrained motion planning for spillage prevention', cam: CAM.tool,
      enter: () => { CL.reset('ph'); screenIdle(); },
      html: () => `
        <p>搬液體、粉末或顆粒時，<b>末端姿態必須維持在小範圍內</b>（杯子直立），並假設速度、加速度有上限。實驗上只要約束滿足、在一般速度下、杯子沒有裝滿，就沒有觀察到灑出。</p>
        <div class="acts">${act('free', '▶ 沒有約束（示意）', true)}${act('cons', '▶ 有約束')}</div>
        <h3>問題定義</h3>
        <div class="eq">𝓜 = { q ∈ 𝒬 | F(q) = 0 }，F(q): 𝒬 → ℝᵏ，J(q) = ∂F/∂q</div>
        <p>在自由組態空間 𝒬<sub>free</sub> = 𝒬 − 𝒬<sub>obs</sub> 中，從 q₀ 到目標末端姿態 (ᴵp<sub>B</sub>, ᴵR<sub>B</sub>)，整條路徑都要滿足等式約束 F(q)=0。流形是隱式的、維度比 𝒬 低，直接在 𝒬 隨機取樣幾乎不可能剛好落在上面。</p>
        <h3>Algorithm 3：投影式取樣（Kingston et al.）</h3>
        <pre><code> 1: for trials:
 2:   q_g ← solveIK(ᴵp_B, ᴵR_B)
 3:   pathPlanner.init(q₀, q_g)
 4:   while path is ∅:
 5:     q ← sample()
 6:     while ‖F(q)‖ &gt; ε:          # 牛頓法投影到流形
 7:       Δq ← J(q)⁺ F(q)
 8:       q ← q − Δq
10:     path ← pathPlanner(q)       # PRM*，8 維組態空間
12:   if path ≠ ∅: return path</code></pre>
        ${W('wProj')}
        <h3>起點／終點很關鍵</h3>
        <p>約束很嚴時，任意 IK 解之間可能根本連不起來。三個對策：</p>
        <ol><li>多執行緒 IK（迭代＋隨機），用 TRAC-IK 回傳讓目標函數最小的解；夾取、放置時只最小化起終點笛卡兒誤差。</li><li>複雜動作（例：跨工作區搬液體）把目標函數改成<b>最大化可操作度橢球</b>（manipulability, Yoshikawa 1985）。</li><li>目標組態不只一個：Algorithm 3 可以跑好幾次換不同的 q<sub>g</sub>。</li></ol>
        <p>評估時的約束：末端 <b>pitch 與 roll ≤ 0.1 rad</b>（§4.4.2）。</p>`,
      mount: (b) => mountProjection($('#wProj', b)),
      acts: { free: (id) => runCarry(id, false), cons: (id) => runCarry(id, true) },
    },
    {
      id: 'dof8', no: 8, t: '第 8 軸：為什麼加一個關節', sec: '§3.2.2 · §4.4.2 · Table 5', en: '8-DoF robot arm', cam: CAM.tool,
      enter: () => { CL.reset('pour'); screenIdle(); },
      hot: ['servo'],
      html: () => `
        <p>作者在 7 軸 Franka 的末端加一個旋轉關節（Dynamixel XM540-W150），並讓夾爪<b>與地板平行</b>。</p>
        ${act('play', '▶ 看第 8 軸怎麼倒液')}
        <h3>平行夾取的好處</h3>
        <ul><li>手不碰杯口、不擋住液流 → 比從上方夾適合倒液。</li><li>但 7 軸手臂在平行夾取姿勢做約束規劃時，常碰到<b>關節極限</b>，倒液動作做不出來。</li></ul>
        <h3>考慮過的替代方案</h3>
        <table class="t"><tr><th>方案</th><th>結果</th></tr>
        <tr><td>用固定角度的剛性連桿接夾爪</td><td>可行，但伺服馬達能用<b>單一馬達完成倒液</b>；把倒液的快速旋轉限制在最後一軸，對旁邊的人比較安全</td></tr>
        <tr><td>把手臂底座裝在牆上</td><td>製造商不支援</td></tr>
        <tr><td><b>加第 8 軸（採用）</b></td><td>倒液好控制，約束規劃成功率更高</td></tr></table>
        <h3>表 5：7 軸 vs 8 軸（各 50 次，IK 隨機種子）</h3>
        <div id="c5"></div>
        <p class="legend-mini">情境 1：單一步，固定姿態從隨機起點到終點。情境 2：中間多一個隨機中繼點；任何一步失敗就從第一步重來。約束：pitch、roll ≤ 0.1 rad。</p>`,
      mount: (b) => SDL.chart.bars($('#c5', b), { cats: ['情境 1\nIK', '情境 1\n規劃', '情境 2\nIK', '情境 2\n規劃'], catLines: 2, series: [{ name: '7 軸', vals: [99, 84, 99, 70] }, { name: '8 軸', vals: [100, 97, 100, 84] }], unit: '%', yMax: 100, dec: 0, yLabel: '成功率 %' }),
      acts: { play: run8dof },
    },
    {
      id: 'pour', no: 9, t: '倒液技能', sec: '§3.2.3 · Appendix A · §4.4.1 · Fig. 5–6, 15', en: 'Pouring controller inspired by chemists', cam: CAM.ika,
      enter: () => { CL.reset('pour'); screenIdle(); },
      html: () => `
        <p>倒液在化學實驗室很常見，但變化很多：目標（到某重量？到某 pH？）、材料（液體或顆粒）、器皿、精度、回饋快慢都不同。而且<b>倒出去收不回來</b>（不可逆），不能靠反向修正超量。</p>
        <h3>模仿化學家</h3>
        <p>感測器有延遲、反應需要時間 → 化學家會保守地倒一點、停下來看、再倒一點點。控制器輸入秤的重量回饋與目標值，輸出手腕（第 8 軸）的角速度：</p>
        <div class="eq">v<sub>PD</sub>(t) = k<sub>p</sub> e + k<sub>d</sub> ė，e(t) = x<sub>ref</sub> − x<sub>fb</sub><span class="no">(1)</span></div>
        <div class="eq">s(t) = u(t) − 2u(t−t₀) + Σ<sub>k=1..N</sub>{ u(t−(t₀+kT<sub>deactive</sub>)) + u(t−(t₀+k(T<sub>deactive</sub>+T<sub>idle</sub>))) − 2u(t−(t₀+k(T<sub>deactive</sub>+T<sub>idle</sub>+T<sub>activate</sub>))) }<span class="no">(2)</span></div>
        <p>u 是單位步階；t₀ = 誤差開始變化的時刻（材料開始進入目標容器）。T<sub>deactive</sub>、T<sub>idle</sub>、T<sub>activate</sub> 由使用者設定，描述末端的週期動作，持續到倒到目標量。輸出速度是 v<sub>PD</sub> 與 s(t) 的「混合」（blending）。</p>
        <div class="box note"><span class="bt">${mine()}</span>式 (2) 的索引寫法看起來不完全一致（k 只乘了部分時間）。依文字描述，我把 s(t) 實作成：t₀ 前 = +1（慢慢傾斜）；t₀ 後週期重複「往回轉 −1（T<sub>deactive</sub>）→ 停 0（T<sub>idle</sub>）→ 往前 +1（T<sub>activate</sub>）」，速度大小取 |v<sub>PD</sub>|。</div>
        ${W('wPour')}
        <h3>論文結果 ${fig('Fig. 15')}</h3>
        <div id="c15a"></div><div id="c15b"></div>
        <ul><li>PD 超量主要因為<b>秤延遲 3 秒</b>；間歇倒液補償了延遲。</li><li>shaping 的誤差與相對誤差<b>不太隨目標量變化</b>；PD 則會變。</li><li>倒 50 g：水 25.1 s、鹽 36.8 s。</li></ul>
        <h3>跟人比</h3>
        ${stats([['人：倒 50 g 水', '0.8 g', '16.4 s'], ['人：倒 50 g 鹽', '1.0 g', '18.6 s'], ['機器人預倒階段', '≈ 6 s', '人幾乎 0']])}
        <p>3 位受試者各重複 5 次。差距主要在「預倒」：人靠視覺很快轉到要出水的角度；機器人刻意慢慢轉以免超量。</p>`,
      mount: (b) => {
        mountPour($('#wPour', b));
        SDL.chart.bars($('#c15a', b), { title: '倒液誤差（g，平均 ± 標準差）', cats: ['水', '鹽'], series: [{ name: 'shaping（本文）', vals: [2.2, 2.1], err: [1.5, 1.4] }, { name: 'PD 基準', vals: [24.5, 7.7], err: [12.0, 4.3] }], unit: 'g', dec: 1, yLabel: 'g' });
        SDL.chart.bars($('#c15b', b), { title: '相對誤差（%）', cats: ['水', '鹽'], series: [{ name: 'shaping（本文）', vals: [8.1, 8.8], err: [4.8, 6.2] }, { name: 'PD 基準', vals: [81.4, 24.1], err: [4.5, 5.2] }], unit: '%', dec: 1, yLabel: '%' });
      },
      acts: { pourplay: runPourTrace },
    },
    {
      id: 'turbidity', no: 10, t: '濁度量測', sec: '§3.2.3 · Fig. 7, 13', en: 'Turbidity-based solubility measurement', cam: CAM.dish,
      enter: () => { CL.reset('sol'); screenIdle(); },
      html: () => `
        <p>溶解度 = 在某溫度、平衡狀態下，把溶質全部溶掉所需的最少溶劑量。溶質全溶時溶液變透明，所以用<b>濁度</b>（不透明程度）判斷是否完成。</p>
        ${act('play', '▶ 手上相機量濁度')}
        <ol class="steps"><li>手上相機看向培養皿，用 OpenCV 的 <b>Hough Circle Transform</b> 找最大的圓 = 培養皿。</li><li>取包住圓的正方形區域，轉成 HSV。</li><li>V（亮度）的平均值 = 濁度值（參考 HeinSight）。</li><li>培養皿與攪拌子在每次量測都一樣，是固定偏差，不影響<b>相對</b>值。</li></ol>
        ${W('wTurb')}
        <div class="box key"><span class="bt">跟 HeinSight 的差別</span>HeinSight 拿目前值跟參考值（純溶劑）比；本文比較<b>目前與上一次量測的相對變化</b>。</div>`,
      mount: (b) => mountTurb($('#wTurb', b)),
      acts: { play: runTurb },
    },
    {
      id: 'xdleval', no: 11, t: '實驗：XDL 生成評估', sec: '§4.1 · Table 1–2 · Fig. 8–9', en: 'XDL generation', cam: CAM.screen,
      enter: () => { CL.reset('ph'); screenXdl(0, verifyXDL(ITER[0], HW0)); },
      html: () => `
        <p>假設：(i) 自動迭代提示能提高陌生語言的生成成功率；(ii) 計畫品質比現有方法好。比較對象 <b>SynthReader</b>（Mehr 2020，規則式標記＋文法剖析）。</p>
        <h3>設定</h3>
        <ul><li>模型：<code>text-davinci-003</code>（2023 年 2 月最強的 GPT-3.5 API）；不用 <code>code-davinci-002</code> 是因為查詢與 token 限制；當時 ChatGPT 還沒有 API。</li>
        <li><b>Chem-RnD</b>：108 個有機合成步驟（Organic Syntheses 第 77 卷），因 token 限制只取 &lt; 1000 字元；只當概念驗證，不實際執行，不加環境限制。</li>
        <li><b>Chem-EDU</b>：42 個只用可食用安全化學品的教育／廚房實驗（酸鹼、食物準備），原則上機器人能做；加入環境限制（只有 <code>beaker</code>）。</li></ul>
        <h3>① 能不能生成 ${fig('Table 1')}</h3>
        <p>CLAIRify 迭代超過 10 次算失敗；SynthReader 在 ChemIDE 發生致命錯誤算失敗；只有空的 XDL 標籤也算失敗。</p>
        <div id="cT1"></div>
        <p>SynthReader 在 Chem-EDU 一個也生不出來：那些描述是簡單的動作句，跟一般化學步驟寫法不同 → 顯示 CLAIRify 對不同文體的泛化能力。</p>
        <h3>② 專家偏好（Chem-RnD）</h3>
        <div id="cPref"></div>
        <p>10 位化學專家（多倫多大學、ETH Zürich 的研究生與博士後）匿名比較兩份計畫；前 20 題一起標註以統一標準，其餘每人約 9 題，用 LightTag 工具。</p>
        <h3>③ Verifier 介入次數 ${fig('Table 2')}</h3>
        ${stats([['Chem-RnD 平均', '2.58 ± 2.00', '最多 10、最少 1'], ['Chem-EDU 平均', '1.14 ± 0.47', '最多 3、最少 1（內文寫 1.15）']])}
        <div id="cT2a"></div><div id="cT2b"></div>
        <p>Chem-EDU 最常見的錯誤是「用了清單外的器材」——因為這個資料集加了環境限制。${fig('Fig. 9')} 示範一次 3 輪才通過的例子：第 1 輪修正標籤後，第 2 輪才浮現「用到環境裡沒有的容器」這類限制錯誤。</p>`,
      mount: (b) => {
        SDL.chart.bars($('#cT1', b), { title: '成功產生 XDL 的數量', cats: ['Chem-RnD（108）', 'Chem-EDU（42）'], series: [{ name: 'SynthReader', vals: [92, 0] }, { name: 'CLAIRify', vals: [105, 42] }], unit: '個', dec: 0 });
        SDL.chart.hbars($('#cPref', b), { title: '108 個實驗，專家比較兩份 XDL', items: [['偏好 CLAIRify', 75], ['差不多', 20], ['偏好 SynthReader', 13]], unit: '個', dec: 0, labelW: 130 });
        SDL.chart.hbars($('#cT2a', b), { title: 'Chem-RnD：verifier 抓到的錯誤類型（次數）', items: [['Missing property in action', 306], ['Property not allowed', 174], ['Wrong tag', 120], ['Action does not exist', 21], ['Item not defined (HW/reagents)', 15], ['Cannot be parsed as XML', 6]], unit: '次', dec: 0, labelW: 190 });
        SDL.chart.hbars($('#cT2b', b), { title: 'Chem-EDU：verifier 抓到的錯誤類型（次數）', items: [['Item not defined (HW/reagents)', 47], ['Wrong tag', 40], ['Property not allowed', 26], ['Missing property in action', 3]], unit: '次', dec: 0, labelW: 190, slot: 2 });
      },
    },
    {
      id: 'quality', no: 12, t: '計畫品質：錯誤類型與例子', sec: '§4.1.2 · Fig. 8', en: 'Quality of the predicted plans', cam: CAM.screen,
      enter: () => { CL.reset('ph'); screenIdle(); },
      html: () => `
        <p>專家把錯誤分 6 類：<b>Missing action、Missing parameter、Wrong action、Wrong parameter、Ambiguous value、Other</b>。動作 = 高階步驟（例：<code>&lt;Add reagent="acetic acid"&gt;</code>）；參數 = 試劑、器材、數量、描述（例：<code>&lt;HeatChill vessel="beaker" temp="100C"&gt;</code> 的 vessel、temp）。</p>
        <p>${fig('Fig. 8')} 6 類中有 4 類 CLAIRify 的平均與中位數 ≤ 基準，且 0 錯誤的實驗更多。</p>
        <h3>優點 1：少漏動作、會拆解</h3>
        <p class="legend-mini">原文：m-CPBA（200 mg）溶在二氯甲烷 10 mL、冷到 0 °C，再逐滴加入另一化合物的二氯甲烷溶液。</p>
        <div class="out">CLAIRify：
&lt;Add vessel="V1" reagent="m-CPBA" amount="200 mg"/&gt;
&lt;Add vessel="V1" reagent="dichloromethane" volume="10 mL"/&gt;
&lt;HeatChill vessel="V1" temp="0 C" time="3 min"/&gt;
&lt;Add vessel="V2" reagent="5-chloro-10-oxa-3-thia-tricyclo[...]dec-8-ene" amount="150 mg"/&gt;
&lt;Add vessel="V2" reagent="dichloromethane" volume="10 mL"/&gt;
&lt;Transfer from_vessel="V2" to_vessel="V1"/&gt;

SynthReader：
&lt;Add vessel="reactor" reagent="5-chloro-10-oxa-3-thia-tricyclo" volume="0" speed="40.0"/&gt;</div>
        <p>CLAIRify 在兩個燒杯分別配溶液再 Transfer；SynthReader 只剩一行。</p>
        <h3>優點 2：理解隱含動作</h3>
        <p class="legend-mini">原文：L-Ornithine 加到 KOH、水、THF 的混合物中。</p>
        <p>SynthReader 把「混合物」整串當成一個試劑；CLAIRify 把 4 種東西分別 Add 進同一容器。</p>
        <h3>弱點（Wrong action 較多）</h3>
        <ul><li><b>缺領域知識</b>：「Dry solution over magnesium sulfate」被寫成 <code>&lt;Dry/&gt;</code>，實際上是讓溶液流過裝硫酸鎂的小管柱。</li>
        <li><b>重複使用容器</b>：同一容器用在兩步之間沒有清洗。</li>
        <li><b>模糊值</b>：「加熱到沸點直到變白」→ <code>temp="boiling point" time="until it becomes white"</code>。</li>
        <li><b>記號</b>：「Wash with EtOAc (2 × 10 mL)」應是兩次 WashSolid，LLM 常只做一次 10 mL（或 20 mL），甚至漏掉。</li>
        <li><b>沒寫量</b>：「wash product in EtOAc」→ 預設寫 0 mL。</li></ul>
        <p>改善方向：在 XDL 說明與 verifier 加更多領域知識、視覺回饋、常見沸點查表、檢查容器重用。</p>
        <div class="box key">專家挑偏好時，<b>漏動作</b>比模糊或錯誤動作嚴重得多 → 這是 CLAIRify 勝出的主因。</div>
        <h3>Chem-EDU 的錯誤</h3>
        <p>分佈跟 Chem-RnD 類似：有條件的描述產生模糊值；少數 Wrong parameter 是沒寫單位（可在 verifier 加檢查）。</p>`,
    },
    {
      id: 'robot', no: 13, t: '實機：硬體、pH 變色、檸檬汽水', sec: '§4.2.1–4.2.3 · Fig. 10–11', en: 'Robot execution', cam: CAM.bench,
      enter: () => { CL.reset('ph'); screenIdle(); },
      html: () => `
        <h3>硬體與軟體 §4.2.1</h3>
        <table class="t">
        <tr><th>手臂</th><td>Franka Emika Panda ＋ Dynamixel XM540-W150（第 8 軸）</td></tr>
        <tr><th>夾爪</th><td>Robotiq 2F-85</td></tr><tr><th>相機</th><td>Intel RealSense D435i，裝在夾爪上（active vision）</td></tr>
        <tr><th>儀器</th><td>IKA RET control-visc（秤＋加熱板＋攪拌）、Sartorius BCA2202-1S Entris（高精度秤），都跟 TAMP 溝通</td></tr>
        <tr><th>軟體</th><td>FrankaPy、伺服馬達的 ROS wrapper、AprilTag、MoveIt（TAMP solver 與 streams）、約束規劃延伸自 elion</td></tr></table>
        <h3>pH 變色 §4.2.2 ${fig('Fig. 10')}</h3>
        <p>紅甘藍煮水 → 深紫紅色溶液；其中的花青素是 pH 指示劑：加酸（食用醋，醋酸）→ 亮粉紅；加鹼（小蘇打，碳酸氫鈉）→ 藍。兩句輸入：</p>
        <div class="out">[1] Add 40 g of red cabbage solution into a beaker. Add 10 g of acetic acid into the beaker, then stir the solution for 10 seconds.
[2] Add 40 g of red cabbage solution into a beaker. Add 10 g of baking soda into the beaker, then stir the solution for 10 seconds.</div>
        <div class="acts">${act('acid', '▶ [1] 加醋酸')}${act('base', '▶ [2] 加小蘇打', true)}</div>
        <p>XDL 正確描述實驗 → TAMP 產生低階動作 → 機器人執行；攪拌用燒杯裡轉動的攪拌子。</p>
        <h3>廚房化學 §4.2.3 ${fig('Fig. 11')}</h3>
        <div class="out">Add 15 g of lemon juice and sugar mixture to a cup containing 30 g of sparkling water. Stir vigorously for 20 sec.</div>
        <p>因為是可以吃的東西，攪拌改成<b>不接觸內容物</b>的方式：手臂搖杯子。</p>
        ${act('lemon', '▶ 做檸檬汽水', true)}`,
      acts: { acid: (id) => runPH(id, false), base: (id) => runPH(id, true), lemon: runLemon },
    },
    {
      id: 'solubility', no: 14, t: '溶解度實驗', sec: '§4.2.4 · Fig. 12–13 · Table 3', en: 'Solubility measurement', cam: CAM.dish,
      enter: () => { CL.reset('sol'); screenIdle(); },
      html: () => `
        <p>適合當自動化化學實驗的基準：(i) 需要倒液、加固體、觀察溶液狀態等基本操作；(ii) 可用食鹽、糖這類食品安全材料；(iii) 結果能和文獻值定量比較。三種溶質：食鹽、蔗糖、明礬（硫酸鋁鉀）。</p>
        <div class="out">Add 10 g of salt to the beaker. Repeat the following steps for five times. Add 10 g of water into the beaker, and measure the turbidity. After stirring for 90 seconds, measure the turbidity again.</div>
        <p class="legend-mini">溶質量與攪拌時間依溶質調整；室溫 25 °C；每次倒約 10 g 水。</p>
        <h3>判斷規則 ${fig('Fig. 13')}</h3>
        <ul><li>倒水後量濁度，攪拌後再量：殘留固體溶解 → 濁度下降；沒有殘留 → 幾乎不變。</li>
        <li>第 N 次倒水後的下降 &lt; 5% → 第 N 次倒水<b>前</b>就沒有殘留 → 所需水量介於第 N−2 與第 N−1 次累計水量之間，取平均。</li></ul>
        ${W('wSol')}
        <h3>表 3：結果</h3>
        <div class="tw"><table class="t"><thead><tr><th>溶質</th><th class="n">溶質 (g)</th><th class="n">水 (g)</th><th class="n">溶解度</th><th class="n">文獻（20 °C）</th><th class="n">誤差</th></tr></thead><tbody>
        <tr><td>食鹽</td><td class="n">13.9</td><td class="n">41.8</td><td class="n">33.2</td><td class="n">35.8</td><td class="n">7.2%</td></tr>
        <tr><td>蔗糖</td><td class="n">60.00</td><td class="n">26.46</td><td class="n">226.8</td><td class="n">203.9</td><td class="n">11.2%</td></tr>
        <tr><td>明礬</td><td class="n">3.00</td><td class="n">29.87</td><td class="n">10.0</td><td class="n">11.4</td><td class="n">12.3%</td></tr></tbody></table></div>
        <p class="legend-mini">溶解度 = 每 100 g 水能溶的溶質 g；文獻值取自或算自 NAOJ（2022）。</p>
        <div id="cT3"></div>
        <h3>誤差從哪來</h3>
        <p>主因是<b>倒水的解析度</b>：只能知道「第 2 次不夠、第 3 次夠」，不知道精確值。倒少於 10 g 很難，因為秤有延遲又有最小解析度；作者建議做給機器人用的吸管提高精度。</p>
        <div class="box note"><span class="bt">${mine('細節觀察')}</span>實驗在室溫 25 °C 做，表 3 的文獻值是 20 °C；溫度差也會貢獻一點差異（論文沒討論）。</div>`,
      mount: (b) => { mountSol($('#wSol', b)); SDL.chart.bars($('#cT3', b), { title: '相對文獻值的誤差', cats: ['食鹽', '蔗糖', '明礬'], series: [{ name: '誤差', vals: [7.2, 11.2, 12.3] }], unit: '%', dec: 1, yLabel: '%' }); },
      acts: { solplay: (id) => runSol(id, ($('#slS') || {}).value || 'salt') },
    },
    {
      id: 'recryst', no: 15, t: '再結晶實驗', sec: '§4.2.5 · Fig. 14', en: 'Recrystallization of alum', cam: CAM.ika,
      enter: () => { CL.reset('recryst'); screenIdle(); },
      html: () => `
        <p>再結晶是利用「溶解度隨溫度改變」純化固體：熱溶劑能溶更多溶質，冷卻時多出來的溶質析出成晶體。選<b>明礬</b>是因為它的溶解度隨水溫變化很大。設定延伸自溶解度實驗，多了預熱溶劑：</p>
        <div class="out">Add 50g of water to beaker. Heat the beaker filled with water for 1 min to 60 C. Add 20 g of alum into an empty beaker, and add 50 g of the heated water into the beaker. Cool the beaker for 30 min to 20 C.</div>
        ${act('play', '▶ 播放再結晶')}
        <p>${fig('Fig. 14')} 加熱板上加熱水 → 機器人把明礬倒進容器 → 倒入熱水，加熱攪拌 → 冷卻後出現沉澱 → 乾燥的晶體裝在小瓶中。</p>
        <div class="box note">3D 的晶體只是示意 ${guess()}；加熱與冷卻時間已大幅加速。</div>`,
      acts: { play: runRecryst },
    },
    {
      id: 'ablation', no: 16, t: '消融實驗：提示詞怎麼設計', sec: '§4.3 · Table 4', en: 'Ablation studies', cam: CAM.screen,
      enter: () => { CL.reset('ph'); screenXdl(1, verifyXDL(ITER[1], HW0)); },
      html: () => `
        <p>用 10 個不在測試集裡的 Chem-RnD 實驗當驗證集，算「10 輪內成功產生 XDL」的比例。</p>
        <h3>沒有 XDL 說明會怎樣 §4.3.1</h3>
        <p>只給「Convert to XDL: ＋指令」：10 個<b>全部失敗</b>。多半只是把句子改寫；最好的情況也只是 S-expression 或 XML 標籤，跟 XDL 差很遠、與化學無關。換 <code>code-davinci-002</code> 結構多一點但仍沒意義 → LLM 不懂這個語言，<b>提示詞裡一定要有語言說明</b>。</p>
        <h3>回饋要給多少 §4.3.2</h3>
        <div id="cT4"></div>
        <ul><li>只說「這份 XDL 不對，請修正」→ 資訊不足，0%。</li><li>只給錯誤清單、不給上一版 XDL → 缺上下文，成功率低。</li><li><b>上一版 XDL ＋ 上一輪錯誤清單</b> → 100%。</li></ul>
        <div class="box code"><span class="bt">對照程式碼 ${codeT()}</span><code>nlp2xdl.py</code> 用變數 <code>abl</code> 切換三種回饋：<code>abl=0</code>（Naive）、<code>abl=1</code>（只有錯誤清單）、<code>abl=2</code>（XDL＋錯誤，註解寫 <code>#### BEST ONE</code>，預設值）。表 4 的「累積所有錯誤」不在這支程式裡。每一輪的 instructions 都是「原始指令 ＋ 這一輪的回饋」，不會把更早的回饋疊上去。</div>`,
      mount: (b) => SDL.chart.bars($('#cT4', b), { title: '10 個驗證實驗中成功產生的比例', cats: ['Naive', '只有上一輪\n錯誤', '累積所有\n錯誤', 'XDL＋上一輪\n錯誤'], catLines: 2, series: [{ name: '成功率', vals: [0, 30, 50, 100] }], unit: '%', yMax: 100, dec: 0, yLabel: '%' }),
    },
    {
      id: 'discussion', no: 17, t: '討論、限制與結論', sec: '§5–6 · Appendix C–D', en: 'Discussion and conclusions', cam: CAM.over,
      enter: () => { CL.reset('none'); screenIdle(); },
      html: () => `
        <h3>做到了什麼</h3>
        <ul><li>LLM 不微調就能把自然語言翻成 DSL；拿自己的錯誤提示它，就能自我修正到語法正確。</li>
        <li>對不同寫法穩健 ${fig('Appendix D')}：用 ChatGPT 改寫 Chem-EDU 的兩個實驗，產生的 XDL 語意相同（Fig. 16 多了多餘的 StartStir／StopStir，因為 Stir 本身就會開關攪拌；Fig. 17 完全相同）。</li>
        <li>XDL ＋ TAMP 能在真實世界做多步驟化學實驗。</li></ul>
        <h3>限制</h3>
        <table class="t"><tr><th>面向</th><th>限制 → 方向</th></tr>
        <tr><td>技能</td><td>技能種類少 → 只能做少數實驗。加入不靠 AprilTag 的 3D 玻璃器皿感知等；新技能把描述加進提示詞即可（已用 &lt;Monitor&gt; 示範）。</td></tr>
        <tr><td>規劃速度</td><td>PDDLStream 效率低，無法即時反應動態環境 → 學習式搜尋啟發法；約束規劃無法即時；可考慮杯中液體動力學。</td></tr>
        <tr><td>倒液精度</td><td>約 8% 誤差；秤延遲 3 秒 → 更快的秤、機器人用吸管（Digital Pipette）、倒液時加視覺回饋。</td></tr>
        <tr><td>語意正確</td><td>語法正確且滿足限制，但仍有錯；純 LLM 的語意規劃能力有限 → 人在迴路中、或考慮場景的多模態基礎模型。</td></tr>
        <tr><td>XDL 表達力</td><td>可讀性好但限制動作種類；直接生成機器人程式更彈性但較難讀。</td></tr></table>
        <h3>結論</h3>
        <p>CLAIRify 把自然語言對應到人可讀、標準化的 XDL；XDL 再轉成約束 TAMP 的子目標，由各種技能執行並用視覺監測進度。降低了非專家指揮機器人的門檻，自主完成溶解度與再結晶實驗。</p>
        <h3>附錄 C：Chem-EDU 例子</h3>
        <div class="out">Exp 0：Add 30 g of red cabbage soup into a beaker. Add 10 g of acetic acid into the beaker, then stir the solution for 10 seconds.
Exp 13：Acacia Honey Syrup — Add 200g of hot water to a beaker. Add 430g acacia honey to the beaker. Stir for 10 minutes while heating.
Exp 30：Add 250g water to beaker. Heat until it reaches 100 degrees C. Add 40 g of pasta. Heat for 6 minutes at 100 degrees C.</div>`,
    },
    {
      id: 'code', no: 18, t: 'GitHub 程式碼對照', sec: 'ac-rad/xdl-generation', en: 'Code walkthrough', cam: CAM.screen,
      enter: () => { CL.reset('ph'); screenIdle(); },
      html: () => `
        <p><a href="https://github.com/ac-rad/xdl-generation" target="_blank" rel="noopener">ac-rad/xdl-generation</a>（MIT 授權）。標題就是 CLAIRify 的另一個名字：<i>Errors are Useful Prompts</i>。</p>
        <table class="t"><thead><tr><th>路徑</th><th>內容</th></tr></thead><tbody>
        <tr><td><code>XDL_description.txt</code></td><td>放進提示詞的 XDL 說明（附錄 B 那段）</td></tr>
        <tr><td><code>xdlgenerator/nlp2xdl.py</code></td><td>Generator 迴圈（Algorithm 1）</td></tr>
        <tr><td><code>verifier/verify.py</code></td><td>Verifier（本頁有 JS 移植）＋ 測試資料 <code>test01–09.xml</code></td></tr>
        <tr><td><code>web-interface/</code></td><td>Flask ＋ SocketIO 網頁介面（Fig. 4），有 prism 語法上色、<code>speechtotext.js</code></td></tr>
        <tr><td><code>datasets/</code></td><td>Chem-EDU 40 個檔、Chem-RnD 620 個檔、前處理腳本（<code>subselect_data.py</code> 等）</td></tr>
        <tr><td><code>tutorial.ipynb</code></td><td>Colab 教學</td></tr></tbody></table>
        <h3><code>nlp2xdl.py</code> 的重點</h3>
        <pre><code>prompt = description + constraints + "\\nConvert to XDL:\\n" + instructions
# model="text-davinci-003", temperature=0, max_tokens=1000（超長時改 750）
for step in range(10):                      # 最多 10 輪
    out = prompt(...)
    out = out[out.index("&lt;XDL&gt;"):]           # 丟掉 &lt;XDL&gt; 之前的文字
    errs = verify.verify_xdl(out, hw, reagents)
    if len(errs) == 0: break                # 通過
    error_list = set(所有錯誤訊息)
    instructions = 原始指令 + " " + "\\n{out}\\nThis XDL was not correct. These were the errors\\n{errors}\\nPlease fix the errors."</code></pre>
        <h3>跟論文對照的細節 ${mine('程式觀察')}</h3>
        <ul>
        <li>Chem-EDU：論文寫 42 個，repo 有 40 個檔（exp0–exp39）。</li>
        <li>Chem-RnD：論文用 108 個（&lt; 1000 字元），repo 放了 620 個原始檔，篩選腳本在 <code>preprocessing_scripts</code>。</li>
        <li>輸出沒有 <code>&lt;XDL&gt;</code> 時 <code>index()</code> 會丟例外，在主程式被 <code>except</code> 吃掉、記為 error。</li>
        <li>README 註明：原始程式跟現在的 OpenAI API 不相容，更新版在 <code>develop</code> 分支。</li>
        <li>機器人端（TAMP、技能）不在這個 repo；TAMP 另見作者的 <i>Chemistry lab automation via constrained task and motion planning</i>。</li></ul>`,
    },
    {
      id: 'glossary', no: 19, t: '名詞速查', sec: 'Glossary', en: 'Terms', cam: CAM.over,
      enter: () => { CL.reset('none'); screenIdle(); },
      html: () => `
        <table class="t">
        <tr><th>SDL</th><td>Self-driving lab，自駕實驗室：AI 規劃＋自動化實驗</td></tr>
        <tr><th>DSL</th><td>Domain-specific language，領域專用語言（這裡是 XDL）</td></tr>
        <tr><th>XDL</th><td>Chemical Description Language，XML 格式的化學步驟語言，與硬體無關</td></tr>
        <tr><th>CLAIRify</th><td>本文的 NL → XDL 方法：generator（LLM）＋ verifier 迭代提示</td></tr>
        <tr><th>Zero-shot</th><td>不給範例、不微調，直接用</td></tr>
        <tr><th>TAMP</th><td>Task and Motion Planning，同時決定動作序列（符號）與軌跡（連續）</td></tr>
        <tr><th>PDDL</th><td>經典規劃語言，描述離散狀態與動作</td></tr>
        <tr><th>PDDLStream</th><td>在 PDDL 加上 stream（條件取樣器）處理連續量</td></tr>
        <tr><th>Stream</th><td>產生滿足條件的物件，例：可行夾取姿態、無碰撞路徑</td></tr>
        <tr><th>Fast Downward</th><td>古典 PDDL 規劃器</td></tr>
        <tr><th>約束流形 𝓜</th><td>滿足 F(q)=0 的組態集合（杯子直立）</td></tr>
        <tr><th>投影取樣</th><td>隨機取樣後用牛頓法拉回流形</td></tr>
        <tr><th>PRM*</th><td>機率路線圖（漸近最佳版本）</td></tr>
        <tr><th>TRAC-IK</th><td>反向運動學求解器</td></tr>
        <tr><th>Manipulability</th><td>可操作度橢球，衡量各方向運動能力</td></tr>
        <tr><th>平行夾取</th><td>夾爪與地板平行、夾杯身</td></tr>
        <tr><th>Shaping function</th><td>決定倒液往前／往回／停的週期函數 s(t)</td></tr>
        <tr><th>AprilTag</th><td>貼在物體上的二維標記，用來估計位置</td></tr>
        <tr><th>濁度</th><td>溶液的混濁程度；這裡用影像亮度 V 代替</td></tr>
        <tr><th>HSV</th><td>色相、飽和度、亮度色彩空間；V = max(R,G,B)</td></tr>
        <tr><th>Hough Circle Transform</th><td>從影像找圓的方法</td></tr>
        </table>`,
    },
  ];

  SDL.initChapters(chapters, { key: 'clairify', title: 'CLAIRify 3D 導讀', reset: () => {} });
  window.CLAIRIFY = { verifyXDL, pourSim, solSim };
})();
