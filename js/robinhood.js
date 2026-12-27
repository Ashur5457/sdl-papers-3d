/* robinhood.js — chapters, widgets and scenarios for the RobInHood page.
   Longley et al., Digital Discovery 2026, 5, 2438 (CC BY-NC 4.0). Text is a rewrite; no figure or code is copied. */
(function () {
  'use strict';
  const SDL = window.SDL, RS = window.RS, $ = SDL.$, $$ = SDL.$$;
  const { say, sleep } = SDL;
  const PI = Math.PI;

  /* ================= 1. small text helpers ================= */
  const fig = (t) => `<span class="tag fig">${t}</span>`;
  const guess = (t = '示意') => `<span class="tag guess">${t}</span>`;
  const mine = (t = '我的解讀') => `<span class="tag mine">${t}</span>`;
  const codeT = (t = 'GitHub') => `<span class="tag code">${t}</span>`;
  const act = (name, label, ghost) => `<button type="button" class="act${ghost ? ' ghost' : ''}" data-act="${name}">${label}</button>`;
  const stats = (a) => `<div class="stats">${a.map(([l, v, d]) => `<div class="stat"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d || ''}</div></div>`).join('')}</div>`;
  const table = (head, rows, num = []) => `<div class="tw"><table class="t"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="n"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const chip = (id, t) => `<a href="#" data-card="${id}">${t}</a>`;

  /* ================= 2. the 15 devices of Fig. 1 ================= */
  const DEV = [
    ['reagents', '試劑瓶', 'Reagent bottles', [-0.7, 0.98, 0.03], '兩台幫浦共接 9 瓶試劑、2 個廢液瓶，另外有一個 40 mL 的清洗廢液瓶。瓶子放在最上層，把手臂碰得到的空間留給別的裝置。', [['數量', '9 瓶試劑＋2 瓶廢液']]],
    ['stirbar', '攪拌子分配器', 'Stir-bar dispenser', [-0.62, 0.69, 0.12], '轉盤（Geneva 輪）一次轉一格，讓一顆攪拌子沿黑色軟管掉進瓶子。瓶座移到針頭下方時會碰到微動開關，才會放料。', [['控制', 'Arduino UNO'], ['尺寸', '15 × 6 mm、10 × 6 mm']]],
    ['pumps', '兩台注射幫浦', 'Syringe pumps', [-0.7, 0.53, 0.17], '容易揮發的溶劑會經過共用的閥互相混到，所以分成兩台幫浦。', [['型號', 'Tecan Cavro XCalibur、TriContinent C3000MP']]],
    ['holder', '會移動的瓶座＋針頭', 'Actuated vial holder', [-0.52, 0.47, 0.1], '有兩個位置：「等待／清洗」時針頭在廢液瓶上方，「加液」時瓶子移到針頭下方。', [['移動時間', '程式裡每次等 6 秒']]],
    ['capper', '開關蓋機', 'Capper / decapper', [-0.5, 0.17, 0.1], '瓶子坐在滑台上，沿著橡膠軌道走。蓋子和橡膠摩擦，就被轉緊或轉鬆。旁邊斜斜的蓋子匣會供應新蓋子。', [['程式等待', '單程約 70–90 秒']]],
    ['rack', '樣品瓶架', 'Vial racks', [-0.33, 0.57, -0.18], '兩個 ABS 列印的架子，每個放 8 支，共 16 支 20 mL 樣品瓶。掛在後牆，不佔桌面。', [['容量', '16 支 20 mL']]],
    ['lightbox', '燈箱', 'Lightbox', [-0.26, 0.2, 0.21], '電動推桿打開蓋子、同時把瓶座升上來。關起來以後，底部白光 LED 照明，100° 魚眼相機在約 4 cm 的距離拍照。', [['相機', 'ELP USB，100° 魚眼'], ['照明', '底部白光 LED']]],
    ['robot', 'Panda 手臂', 'Franka Emika Panda', [0, 0.82, 0.05], '7 個關節的協作型手臂。只負責「拿起來、放下去」，專業動作交給各個裝置，這樣比較不會出錯。', [['關節', '7 軸'], ['手指', '鋁＋列印樹脂指尖＋橡膠'], ['夾持力（程式）', '20 N']]],
    ['cartridges', '加粉匣架', 'Quantos cartridge shelf', [0.21, 0.78, -0.12], '10 個加粉匣直直掛在後牆，每種固體一個。指尖上有對應的鍵槽，夾起來方向不會歪。', [['容量', '10 個']]],
    ['fstore', '濾匣座', 'Filter cartridge storage', [0.38, 0.6, -0.12], '放一個可以更換的過濾匣。用過以後要由人換新的，這是論文自己點名的限制。', [['數量', '1 個']]],
    ['ika', '加熱攪拌器', 'Hotplate stirrer', [0.39, 0.09, 0.2], 'IKA RCT digital 加熱攪拌器，上面放 10 孔的鋁塊。', [['容量', '10 支']]],
    ['quantos', '自動秤粉天平', 'Mettler Toledo Quantos', [0.6, 0.29, -0.05], '加粉匣插上去以後，天平邊秤邊轉粉匣，直到達到目標重量。瓶座是另外加的，適合 20 mL 瓶。', [['固體', '每種一個加粉匣']]],
    ['funnel', '過濾漏斗', 'Filter funnel', [0.535, 0.43, 0.155], '像布氏漏斗的真空過濾。濾紙用 O 型環壓在可更換的濾匣裡，濾液流到下面的 100 mL 瓶。', [['濾液瓶', '100 mL Duran']]],
    ['pour', '倒料手臂', 'Pouring arm', [0.63, 0.56, 0.2], '步進馬達帶齒輪轉動，把夾住的瓶子倒進漏斗。夾子用氣壓，旁邊有磁鐵把攪拌子留在瓶裡。', [['夾持', '氣動'], ['攪拌子', '磁鐵吸住']]],
    ['recv', '濾液收集座', 'Receiving vial holder', [0.51, 0.25, 0.27], '需要濾液時，針頭把濾液從瓶裡送到收集瓶；不需要時，針頭停在廢液漏斗上，清洗液直接排掉。', [['對象', '收集瓶或廢液漏斗']]],
  ];
  DEV.forEach(([id, n, en, [x, z, y], d, specs], i) => {
    SDL.INFO[id] = { n: `${i + 1}. ${n}`, k: en, specs, d, ref: '編號依論文 Fig. 1。外形是照作者 GitHub 上的照片估的，尺寸不是實測。' };
    SDL.label(id, `${i + 1} ${n}`, RS.world(y, x, z), [0, 0.03, 0]);
  });
  SDL.INFO.vial = { n: '20 mL 樣品瓶', k: 'Scintillation vial', specs: [['容量', '20 mL'], ['數量', '16 支']], d: '整個平台統一用同一種瓶子，手臂、天平、燈箱、過濾都照它設計。' };
  SDL.INFO.sash = { n: '玻璃拉門', k: 'Sash', d: '論文提到，未來希望拉門也能自動開關。' };
  SDL.onPick(SDL.pick);

  /* ================= 3. cameras ================= */
  const CAM = {
    over: [0.42, 1.82, 2.45, 0.03, 1.37, 0], left: [0.1, 1.72, 1.3, -0.5, 1.3, 0], pump: [-0.12, 1.55, 0.78, -0.57, 1.36, 0.05], cap: [-0.08, 1.45, 0.95, -0.42, 1.1, 0.06],
    right: [0.0, 1.75, 1.35, 0.45, 1.3, 0.05], quantos: [0.15, 1.62, 0.95, 0.55, 1.14, -0.02], shelf: [0.5, 1.75, 0.9, 0.24, 1.45, -0.1], ika: [0.22, 1.5, 0.95, 0.4, 1.05, 0.2], filt: [0.06, 1.66, 0.85, 0.56, 1.33, 0.18], light: [0.16, 1.66, 0.6, -0.26, 1.12, 0.15],
  };
  const fly = (k, ms = 900) => SDL.fly(CAM[k].slice(0, 3), CAM[k].slice(3), ms);

  /* ================= 4. scenarios ================= */
  const DYE = [ // name, colour on screen, [channel, readings at 1,2,4,6,8,10 ppm, curve A B C D, sampled colours]
    ['Lucifer yellow', '#d5da5a', 'A', [126, 125, 122, 121, 119, 117], [3604.261, 34.9126, 0.02666, -1.8737], ['#cccdc4', '#dcdccb', '#dfe1c4', '#d0d1aa', '#d8dcac', '#dadfa5']],
    ['Ponceau xylidine', '#e9794a', 'B', [198, 182, 156, 125, 110, 81], [3.39439, 84.5899, 3.7243e-5, -4.3895], ['#d6c5c6', '#dab8b6', '#e3ac9c', '#e39a7d', '#e8956e', '#e78751']],
    ['Methyl orange', '#e8b417', 'S', [48, 79, 151, 196, 225, 240], [-4567.107, -20.8736, 0.573463, -4.51336], ['#d8d2b0', '#d6ca94', '#e0ce5b', '#e2cb34', '#e2c81b', '#ddc00d']],
    ['Crystal violet', '#4a24d8', 'L', [181, 124, 83, 71, 64, 58], [4025.431, 68.5068, 0.282445, -3.87177], ['#b3a8d0', '#745ce6', '#4818e1', '#2e00d4', '#1e00c8', '#1700b8']],
    ['Safranin O', '#e8694a', 'gray', [199, 196, 169, 158, 155, 142], [14988.86, 119.1894, 0.121801, -3.6753], ['#ddbdbf', '#e2b7b8', '#e29386', '#e5836a', '#ec7e5b', '#e76f3f']],
    ['Acridine orange', '#e3cf3a', 'B', [187, 152, 104, 79, 50, 41], [-15709.28, -20.3225, -0.352409, -3.64618], ['#d9d5bb', '#dbd298', '#e4dc68', '#e5db4f', '#e2d732', '#e4d629']],
  ];
  const WATER = '#dfeef6', SOLID = '#9a7440';
  const S1 = () => RS.vials[2];                       // the sample that all scenarios follow
  const base = (o = {}) => { RS.reset(); S1().set({ cap: false, ...o }); };

  async function doDose(id, cart = 5) {
    fly('shelf'); say(`指尖的鍵槽對準加粉匣，從後牆取下，插到天平上。`, '固體 1/3'); await RS.loadCartridge(cart, id);
    fly('right'); say('把空瓶從架子送進天平。', '固體 2/3'); await RS.pick('rack3', id); await RS.place('quantos', id); await RS.home(id);
    fly('quantos'); say('先除靜電、關門、歸零，再邊秤邊加粉。天平讀數是示意。', '固體 3/3'); await RS.dose(S1(), 6, SOLID, id);
  }
  async function doLiquid(id, color, pump = 0) {
    fly('pump'); say('瓶座移到針頭下方時碰到微動開關，一顆攪拌子就沿軟管掉進瓶子。', '攪拌子'); await RS.infuse(true, id); await RS.stirbar(S1(), id);
    say('接著幫浦推出 9 mL 溶液，再把瓶子送回取放位置。', '液體'); await RS.dispense(S1(), 9, color, id, pump); await RS.infuse(false, id);
  }
  async function doCap(id, on) {
    fly('cap'); say(on ? '瓶子沿著橡膠軌道走，蓋子被摩擦力轉緊。' : '反過來走一趟，蓋子被轉鬆，手臂再把蓋子夾走。', on ? '關蓋' : '開蓋'); await RS.runCapper(on, id);
  }
  async function doFilter(id, color, cakeColor, keep) {
    fly('filt'); say('倒料手臂轉過去，真空把液體吸過濾紙，固體留在上面。', '過濾'); await RS.pourVial(id, { liquid: color, cakeColor });
    say(keep ? '針頭移到收集瓶上方，把濾液送過去。' : '不需要濾液，就直接排到廢液瓶。', keep ? '收集濾液' : '排掉濾液'); await RS.drainFlask(id, keep, color);
  }
  async function runOverview(id) {
    base(); RS.seatFilter(); fly('over', 600);
    await doDose(id);
    await RS.pick('quantos', id); fly('left'); await RS.place('holder', id);
    await doLiquid(id, DYE[2][1]);
    await RS.pick('holder', id); await RS.place('capper', id); await doCap(id, true);
    fly('over'); say('關好蓋子，送到加熱攪拌器。', '攪拌'); await RS.pick('capper', id); await RS.place('ika1', id);
    fly('ika'); say('論文的染料實驗要攪 24 小時，這裡只演幾秒。', '攪拌'); await RS.heat('stirring', 1800, id, false, (e) => S1().set({ color: mix(DYE[2][1], '#eef0e2', e) }));
    fly('over'); say('攪完先開蓋，才能倒。', '開蓋'); await RS.pick('ika1', id); await RS.place('capper', id); await doCap(id, false);
    fly('over'); say('把瓶子放進倒料手臂，再放一支空瓶接濾液。', '過濾'); await RS.pick('capper', id); await RS.place('pour', id);
    RS.vials[3].set({ cap: false }); await RS.pick('rack4', id); await RS.place('recv', id); await RS.home(id);
    await doFilter(id, '#eef0e2', SOLID, true);
    fly('over'); say('濾液送進燈箱，用顏色判斷染料剩多少。', '拍照'); await RS.openBox(true, id); await RS.pick('recv', id); await RS.place('light', id); fly('light'); await RS.lightboxShot(id);
    await RS.home(id); fly('over');
    SDL.lastDone = '一支樣品走完：秤粉、加液、關蓋、攪拌、開蓋、過濾、拍照。';
  }
  const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
  async function runTour(id) {
    for (const [i, d] of DEV.entries()) {
      SDL.hotLabels([d[0]]); SDL.highlight(d[0], 1500); say(d[4], `${i + 1} / 15　${d[1]}`);
      const [x, z, y] = d[3], t = RS.world(y, x, z);
      SDL.fly([t.x * 0.55, t.y + 0.28, 1.35], [t.x, t.y - 0.02, t.z], 900); await sleep(3400, id);
    }
    SDL.hotLabels(null); fly('over'); SDL.lastDone = '15 個裝置都看完了。';
  }

  /* ================= 5. widgets ================= */
  // --- arm: go to a station, compare with the authors' coordinates
  const GO = [['rack1', '瓶架 1'], ['rack16', '瓶架 16'], ['holder', '加液瓶座'], ['capper', '開關蓋機'], ['light', '燈箱'], ['quantos', '天平'], ['ika10', '加熱器 10'], ['pour', '倒料手臂'], ['recv', '收集座']];
  function mountArm(el) {
    el.innerHTML = `<div class="wt">選一個站，手臂就過去 ${codeT('座標來自 rob_in_hood.py')}</div><div class="acts">${GO.map(([k, t]) => `<button type="button" class="act ghost" data-go="${k}">${t}</button>`).join('')}</div><div id="armOut"></div>`;
    const out = $('#armOut', el);
    const draw = (name) => {
      const p = RS.rob.pose(), q = RS.rob.q, want = name && RS.spot(name);
      out.innerHTML = table(['', 'x', 'y', 'z', '朝向'], [
        ...(want ? [['程式寫的 (m)', ...want[0].map((v) => v.toFixed(3)), Math.round(SDL.deg(want[1])) + '°']] : []),
        ['手臂現在 (m)', ...p.slice(0, 3).map((v) => v.toFixed(3)), Math.round(SDL.deg(p[3])) + '°']], [1, 2, 3, 4]) +
        table(['關節', ...q.map((_, i) => 'J' + (i + 1))], [['角度 (°)', ...q.map((v) => Math.round(SDL.deg(v)))]], [1, 2, 3, 4, 5, 6, 7]);
    };
    $$('[data-go]', el).forEach((b) => b.addEventListener('click', () => SDL.runAct(async (id) => {
      if (RS.held()) base();
      const name = b.dataset.go; if (name === 'light') RS.setBox(1);
      const timer = setInterval(() => draw(name), 120);
      try { await RS.visit(name, id); draw(name); await sleep(900, id); SDL.lastDone = '手臂到站後，座標和程式寫的一樣。'; } finally { clearInterval(timer); }
    }, b)));
    draw();
  }
  // --- pump priming, step by step
  const PRIME = [['先抽 2 mL 溶劑，全部排到廢液瓶。', 2, 0], ['第 1 次潤洗：1 mL 推到清洗瓶，再抽回 2 mL 排掉。', 1, 1], ['第 2 次潤洗：同樣再做一次。', 1, 1], ['最後推出 1 mL，讓管子裡充滿新溶劑。', 1, 0]];
  function mountPrime(el) {
    let k = -1;
    const draw = () => { el.innerHTML = `<div class="wt">換溶劑前的潤洗 ${codeT('pump_prime_dispense_tubing')}</div><ol class="steps">${PRIME.map(([t], i) => `<li style="opacity:${i <= k ? 1 : 0.42}">${t}</li>`).join('')}</ol><div class="acts"><button type="button" class="act" id="pmN">${k < 3 ? '下一步' : '從頭再看'}</button></div><p>管子裡約有 0.4 mL 的舊液體。推出去再抽回來，管壁就被新溶劑洗過；程式沒有潤洗過那種溶劑，就不准加液。</p>`; $('#pmN', el).onclick = () => { k = k < 3 ? k + 1 : -1; draw(); if (k >= 0) SDL.runAct(async (id) => { fly('pump'); await RS.dispense(null, 0, WATER, id, 0); SDL.lastDone = PRIME[k][0]; }); }; };
    draw();
  }
  // --- stir bar and balance
  const BAR = { '15 × 6 mm': [-1.3, 1.6, -0.9, 1.4, 1.4, -1.3, -1.4, 1.4, 1.3, -1.9], '10 × 6 mm': [-0.8, -0.3, -0.5, 0.2, -0.6, -0.4, -0.3, -0.4, 0.4, 0.4] };
  function mountBar(el) {
    el.innerHTML = '<div id="barC"></div><div id="barO"></div>';
    SDL.chart.bars($('#barC', el), { title: '同一顆攪拌子轉 90° 再秤一次，讀數差多少（取絕對值）', sub: 'Supporting Information Table S3、S4，各 10 顆', cats: BAR['15 × 6 mm'].map((_, i) => String(i + 1)), series: Object.keys(BAR).map((n) => ({ name: n, vals: BAR[n].map(Math.abs) })), unit: 'mg', dec: 1, yLabel: 'mg', labels: false, catHead: '編號' });
    $('#barO', el).innerHTML = stats([['15 × 6 mm', '1.39 mg', '平均，± 0.25'], ['10 × 6 mm', '0.43 mg', '平均，± 0.17'], ['占 6 mg 樣品', '約 23%', '1.39 ÷ 6，我算的']]);
  }
  // --- colour -> concentration
  const ppmOf = (d, v) => { const [A, B, C, D] = DYE[d][4]; return SDL.clamp((Math.cbrt(A / v - B) - D) / C, 0.01, 10); };
  const readOf = (d, x) => { const [A, B, C, D] = DYE[d][4]; return A / (B + (C * x + D) ** 3); };
  const CHN = { A: 'LAB 的 A', B: '藍色值', S: '飽和度', L: '亮度', gray: '灰階' };
  const PPM = [1, 2, 4, 6, 8, 10];
  const S5 = [[0.978, 1.827, 4.599, 5.61, 7.788, 10.214], [1.223, 1.877, 3.306, 5.883, 7.606, 12.749], [0.54, 2.063, 4.194, 5.527, 9.321, 10.009], [0.994, 2.046, 3.996, 5.609, 7.32, 17.997], [1.447, 1.71, 3.505, 5.456, 8.169, 11.238], [1.076, 1.818, 3.648, 5.58, 9.907, 12.553]];
  const R2 = [0.9896, 0.864, 0.9635, -0.0615, 0.9608, 0.8335];
  function mountCal(el) {
    el.innerHTML = `<div class="wt">從顏色讀濃度 ${mine('我用作者公開的照片和程式邏輯重算')}</div>
      <div class="row"><label>染料 <select id="cD">${DYE.map((d, i) => `<option value="${i}">${i + 1}. ${d[0]}</option>`).join('')}</select></label></div>
      <div id="cS" style="display:flex;gap:6px;margin:8px 0"></div><div id="cC"></div>
      <div class="row"><label>相機讀數 <input type="range" id="cR"></label> <b id="cV"></b></div>`;
    const sel = $('#cD', el), r = $('#cR', el);
    const show = () => { const x = ppmOf(+sel.value, +r.value); $('#cV', el).textContent = `${r.value} → 約 ${x.toFixed(2)} ppm，${x <= 1 ? '≤ 1 ppm，算「被吸走」' : '還有顏色'}`; };
    const draw = () => {
      const i = +sel.value, d = DYE[i], lo = Math.min(...d[3]), hi = Math.max(...d[3]);
      $('#cS', el).innerHTML = PPM.map((p, k) => `<span style="flex:1;text-align:center;font-size:12px"><i style="display:block;height:30px;border-radius:6px;background:${d[5][k]};border:1px solid var(--line)"></i>${p} ppm</span>`).join('');
      $('#cC', el).innerHTML = '';
      SDL.chart.lines($('#cC', el), { title: `${d[0]}：用「${CHN[d[2]]}」當讀數`, series: [{ name: '擬合曲線', pts: Array.from({ length: 37 }, (_, k) => [1 + k / 4, readOf(i, 1 + k / 4)]) }, { name: '照片讀數', pts: PPM.map((p, k) => [p, d[3][k]]), dots: true }], xName: '濃度 (ppm)', xLabel: '濃度 (ppm)', yLabel: '讀數', xDec: 1, yDec: 0, xMin: 0, xMax: 10, yMin: Math.floor(lo * 0.9), yMax: Math.ceil(hi * 1.08), height: 200, table: false });
      r.min = lo - 2; r.max = hi + 2; r.value = d[3][0]; show();
    };
    sel.onchange = draw; r.oninput = show; draw();
  }
  // --- hits: paper's result against my recalculation, with a movable threshold
  const MAT = [ // name, hits in Table S6, hits in earlier work (Table S7), my ppm, colour of the filtrate photo
    ['CMP2_a', '000000', '000000', [7.79, 10, 6.62, 6.04, 2.53, 1.09]], ['CMP23_DMF', '000000', '000000', [10, 10, 9.98, 4.87, 3.2, 1.49]],
    ['CMP1_Toluene', '001101', '001111', [7.79, 3.81, 0.67, 0.65, 0.31, 0.51]], ['CMP2_THF', '000111', '000111', [7.79, 10, 6.43, 0.65, 0.01, 0.39]],
    ['CMP1_a', '000000', '000000', [10, 10, 10, 5.83, 5.82, 4.62]], ['Ni-BTC', '000000', '000000', [10, 3.28, 10, 1.96, 2.43, 1.15]],
    ['CC19', '000100', '000111', [10, 10, 9.04, 0.71, 0.82, 1.4]], ['MIL-68(Al)', '011001', '011111', [2.71, 0.98, 0.01, 1.04, 1.84, 0.58]],
  ];
  const count = (s) => [...s].filter((c) => c === '1').length;
  function mountHits(el) {
    el.innerHTML = `<div class="wt">判定表：6 種染料裡，至少 2 種降到門檻以下就算多孔</div>
      <div class="row"><label><input type="radio" name="hs" value="paper" checked> 論文結果</label> <label><input type="radio" name="hs" value="prior"> 之前的研究</label> <label><input type="radio" name="hs" value="mine"> 我的重算</label></div>
      <div class="row" id="hT"><label>門檻 <input type="range" id="hR" min="0.3" max="3" step="0.1" value="1"></label> <b id="hV"></b></div><div id="hO"></div>`;
    const draw = () => {
      const m = $('input[name=hs]:checked', el).value, th = +$('#hR', el).value;
      $('#hT', el).style.display = m === 'mine' ? '' : 'none'; $('#hV', el).textContent = th.toFixed(1) + ' ppm';
      const row = ([n, a, b, v]) => {
        const h = m === 'paper' ? a : m === 'prior' ? b : v.map((x) => (x <= th ? '1' : '0')).join('');
        const ok = count(h) >= 2;
        return [n, ...[...h].map((c, k) => `<span title="${DYE[k][0]}" style="display:inline-grid;place-items:center;min-width:29px;height:22px;border-radius:5px;font-size:11.5px;border:1px solid ${c === '1' ? 'var(--accent)' : 'var(--line)'};background:${c === '1' ? 'var(--accent)' : 'transparent'};color:${c === '1' ? 'var(--accent-ink)' : 'var(--muted)'}">${m === 'mine' ? (v[k] >= 10 ? '≥10' : v[k].toFixed(v[k] < 3 ? 2 : 1)) : c === '1' ? '吸走' : '—'}</span>`), `<b>${ok ? '多孔' : '不是'}</b>`];
      };
      $('#hO', el).innerHTML = table(['材料', '1', '2', '3', '4', '5', '6', '判定'], MAT.map(row));
    };
    $$('input', el).forEach((x) => x.addEventListener('input', draw)); draw();
  }
  // --- time stamps of the sample preparation
  const LOG = { 'CMP1_Toluene（11/5）': '10:53:47 11:10:34 11:27:36 11:44:29 12:02:32 12:19:34', 'CMP1_a（11/7）': '10:13:18 10:30:21 10:48:23 11:05:52 11:23:29 11:41:17', 'CMP23_DMF（10/31）': '10:27:42 11:35:54 11:53:04 12:10:38 12:28:29 12:47:49', 'CMP2_THF（11/6）': '10:00:48 10:18:19 10:45:29 11:02:33 11:45:10 12:02:06', 'Ni-BTC（11/19）': '09:41:15 09:57:48 10:14:26 10:31:08 10:47:50 11:04:34' };
  const GAPS = Object.fromEntries(Object.entries(LOG).map(([k, v]) => { const m = v.split(' ').map((t) => t.split(':').reduce((s, x) => s * 60 + +x, 0) / 60); return [k, m.slice(1).map((x, i) => x - m[i])]; }));
  function mountTime(el) {
    const all = Object.values(GAPS).flat().sort((a, b) => a - b), med = all[(all.length - 1) / 2];
    el.innerHTML = `${stats([['相鄰兩支的間隔', med.toFixed(1) + ' 分', `${all.length} 個間隔的中位數`], ['超過 20 分的', all.filter((x) => x > 20).length + ' 次', '紀錄沒寫原因'], ['一輪 6 支', '約 ' + Math.round(med * 6) + ' 分', '17.2 × 6，只算配樣']])}` +
      table(['材料', '第 1→2 支', '2→3', '3→4', '4→5', '5→6'], Object.entries(GAPS).map(([k, g]) => [k, ...g.map((x) => (x > 20 ? `<b>${x.toFixed(1)}</b>` : x.toFixed(1)))]), [1, 2, 3, 4, 5]);
  }

  /* ================= 6. chapters ================= */
  const src = '<div class="src">原文：Longley, Munguia-Galeano, Han, Clowes, Vijayakrishnan, Edwards, Pizzuto, Fakhruldeen, Cooper. <i>Digital Discovery</i> 2026, 5, 2438，<a href="https://doi.org/10.1039/d6dd00007j" target="_blank" rel="noopener">10.1039/d6dd00007j</a>，開放取用（CC BY-NC 4.0）。本頁是非商業學習用的改寫，圖全部重畫。</div>';
  const chapters = [
    {
      id: 'overview', t: '總覽：住在抽氣櫃裡的化學機器人', sec: 'Abstract · Fig. 1', en: 'Overview', cam: CAM.over, enter: () => base(),
      html: () => `
        <div class="box key"><span class="bt">一句話</span>利物浦大學把一支機器手臂和 14 個裝置塞進<b>一個普通大小的抽氣櫃</b>，讓它自己秤粉、加液、關蓋、加熱、過濾、拍照，而且全程在安全的抽風環境裡。</div>
        ${act('play', '▶ 播放一支樣品的完整流程')}
        <p>影片是濃縮版，右上角可以調 2 倍或 4 倍速。</p>
        <h3>三個示範實驗</h3>
        ${table(['實驗', '要證明什麼', '結果'], [['染料吸附篩選', '可以重複做很多支、自己判斷結果', '8 種材料有 7 種判對'], ['合成多孔籠 CC3', '可以在室溫合成並分離固體', '3 批都和 α 晶型相符'], ['高溫縮合（phthalimide）', '可以加熱過夜再純化', '產率 23–24%']])}
        <h3>關鍵數字</h3>
        ${stats([['樣品瓶', '16 支', '20 mL'], ['固體', '10 種', '一種一個加粉匣'], ['試劑', '9 瓶', '兩台幫浦'], ['加熱位', '10 個', '鋁塊'], ['手臂', '7 軸', 'Franka Panda'], ['加液 1 mL', '± 2–5 µL', '兩台幫浦，± 是 2 倍標準誤']])}
        <div class="box note"><span class="bt">怎麼用這一頁</span>左邊選章節，中間 3D 可以拖曳和點選。${guess()} 是照照片估的樣子，${mine()} 是我的判斷，${codeT()} 來自作者公開的程式碼。其他數字來自論文或補充資料。</div>${src}`,
      acts: { play: runOverview },
    },
    {
      id: 'intro', t: '動機：為什麼要放進抽氣櫃', sec: 'Introduction', en: 'Why a fume hood', cam: CAM.over, enter: () => { base(); RS.air.visible = true; }, leave: () => { RS.air.visible = false; },
      html: () => `
        <p>抽氣櫃（fume hood）像一個會往上吸氣的櫃子：空氣從前面流進去、從上面抽走，所以有毒或易燃的蒸氣不會飄到人這邊。化學家平常就在裡面做實驗。</p>
        <div class="box key"><span class="bt">問題</span>多數自動化平台做在開放桌面或特製大櫃裡。用到揮發溶劑、酸或加熱時，還是需要抽風，而每個實驗室都已經有抽氣櫃。</div>
        <h3>放進去要付出的代價</h3>
        ${table(['限制', 'RobInHood 的做法'], [['空間很小（論文寫 50 × 120 × 170 cm）', '往上長：瓶架、加粉匣、試劑都掛在牆上或架高'], ['手臂轉身會撞到東西', '用 7 個關節的手臂，不用常見的直角坐標機器人，姿勢選擇多很多'], ['手臂做複雜動作容易出錯', '手臂只負責拿和放，開蓋、倒液、秤重都交給專用裝置'], ['不能改壞原本的安全功能', '保留抽風、滅火和風速監測']])}
        <p>50 × 120 × 170 cm 論文沒寫哪個是寬、哪個是高。我對照照片和程式座標，本頁用寬約 170、深約 50 cm。${mine('推測')}</p>
        <h3>跟別人的差別</h3>
        <p>論文把另一種做法當對照：用幫浦和管路把液體從一站推到下一站。那種做法適合液體，但固體、過濾後的粉末不容易走管路。RobInHood 用手臂搬瓶子，所以固體也能處理。${mine()}</p>`,
    },
    {
      id: 'platform', t: '平台配置：15 個編號', sec: 'Overview of station · Fig. 1', en: 'The station', cam: CAM.over, enter: () => base(),
      html: () => `
        ${act('tour', '▶ 逐一介紹 15 個裝置')}
        <p>點名字可以直接看那個裝置。左邊是液體和開蓋，中間是手臂和收納，右邊是秤粉、加熱、過濾。</p>
        ${table(['#', '裝置', '一句話'], DEV.map(([id, n, , , d], i) => [i + 1, chip(id, n), d.split('。')[0] + '。']), [0])}
        <div class="box note"><span class="bt">固定方式</span>整組鋁擠型框架用螺絲鎖在抽氣櫃兩側。位置不會慢慢跑掉，手臂才能一直用同一組座標。</div>`,
      acts: { tour: runTour },
    },
    {
      id: 'arm', t: '手臂：只拿和放，但要走得過去', sec: 'Overview of station · 程式座標', en: 'Seven-axis pick and place', cam: CAM.over, enter: () => base(),
      html: () => `
        <p>人的手臂也有 7 個自由度：手掌按在桌上不動，手肘還是可以左右擺。Panda 也一樣，所以在擠滿東西的櫃子裡，它可以「換個手肘位置」繞過障礙物。</p>
        <div class="widget" id="wArm"></div>
        <div class="box key"><span class="bt">這裡的動作是真的座標</span>各站位置是作者程式裡寫的 x、y、z 和手的朝向。我另外用手臂的幾何公式驗算作者存的關節角度，算出來的手掌位置和程式座標相差約 1–5 mm。${mine('驗算')}</div>
        <h3>指尖</h3>
        <ul><li>鋁手指加上 3D 列印的樹脂指尖，內側貼橡膠防滑。</li><li>夾瓶子的地方是凹弧，夾加粉匣的地方是鍵槽。</li><li>手掌永遠朝下，手指往前伸出去夾，像用夾子從側面夾瓶頸。伸出長度我設 8 cm，因為再短手腕就會碰到瓶架。${guess('估計')}</li></ul>
        <h3>速度和力 ${codeT()}</h3>
        <p>程式預設速度比例只有 0.05，夾爪每秒 2 cm，夾力 20 N。在充滿玻璃和溶劑的小櫃子裡，慢比快重要。${mine()}</p>`,
      mount: (b) => mountArm($('#wArm', b)),
    },
    {
      id: 'liquid', t: '加液體：為什麼要兩台幫浦', sec: 'Liquid dispensing · SI', en: 'Liquid dispensing', cam: CAM.pump, hot: ['pumps', 'holder', 'reagents'],
      enter: () => { base(); RS.stand(S1(), 'holder'); },
      html: () => `
        <p>幫浦像一支電動針筒：從試劑瓶吸一段，再推到樣品瓶。接頭用旋轉閥切換，一台可以接很多瓶。</p>
        ${act('play', '▶ 加 9 mL 並放攪拌子')}
        <div class="box warn"><span class="bt">遇到的問題</span>很多瓶共用一個閥，容易揮發的溶劑會在閥附近互相混到。作者的解法很直接：再加一台幫浦，把不該碰在一起的溶劑分開。</div>
        <div class="widget" id="wPrime"></div>
        <h3>準不準？</h3>
        <div id="cAcc"></div>
        ${table(['目標 (µL)', 'XCalibur (µL)', 'C3000MP (µL)'], [['50', '48 ± 2.94', '48 ± 2.84'], ['250', '248 ± 3.42', '247 ± 1.97'], ['500', '497 ± 3.68', '496 ± 1.64'], ['750', '748 ± 1.65', '744 ± 4.14'], ['1000', '998.7 ± 2.23', '994 ± 4.69']], [0, 1, 2])}
        <p>體積越小，固定誤差占的比例越大。50 µL 少了 2 µL，就是 4%；1000 µL 只差不到 1%。± 是 2 倍標準誤，每個體積量 6 次。</p>
        <h3>有沒有洗乾淨？</h3>
        <p>先打 5 mL 的 10 ppm 甲基橙（橘色染料），潤洗，再打 10 mL 純水，用光譜儀找顏色。350–600 nm 是平的，沒有測到殘留；這個方法能看到 0.1 ppm 以下。</p>`,
      mount: (b) => { mountPrime($('#wPrime', b)); SDL.chart.bars($('#cAcc', b), { title: '平均值比目標少多少（%）', cats: ['50', '250', '500', '750', '1000'], series: [{ name: 'XCalibur', vals: [4, 0.8, 0.6, 0.27, 0.13] }, { name: 'C3000MP', vals: [4, 1.2, 0.8, 0.8, 0.6] }], unit: '%', dec: 2, yLabel: '%', catHead: '目標 (µL)' }); },
      acts: { play: async (id) => { base({ solid: 0.0035, powder: SOLID }); RS.stand(S1(), 'holder'); await doLiquid(id, DYE[2][1]); SDL.lastDone = '9 mL 加完，攪拌子也放好了。'; } },
    },
    {
      id: 'solid', t: '秤粉：攪拌子為什麼秤完才放', sec: 'Overview of station · SI', en: 'Solid dosing and stir bars', cam: CAM.right, hot: ['quantos', 'cartridges', 'stirbar'], enter: () => base(),
      html: () => `
        ${act('play', '▶ 換加粉匣、秤 6 mg')}
        <ol class="steps"><li>手臂從牆上取下那種粉的加粉匣，插到天平上。</li><li>空瓶送進天平，關門。</li><li>除靜電、歸零，再邊秤邊加粉。</li><li>量三次，記錄重量。</li></ol>
        <p>${codeT()} 染料實驗的程式把允許誤差設成 5%，每次量重量前都先除靜電 20 秒。粉末帶靜電會黏在瓶壁或飛散，讀數也會飄。</p>
        <h3>天平怕磁鐵</h3>
        <p>攪拌子裡面是磁鐵，外來的磁場會讓天平讀錯。作者把同一顆攪拌子秤一次，轉 90° 再秤一次，重量明明沒變，讀數卻不一樣：</p>
        <div class="widget" id="wBar"></div>
        <div class="box key"><span class="bt">所以順序是</span>先秤粉，到了加液站才放攪拌子和液體。改順序就避開了干擾，不用換天平。</div>
        <p>實際紀錄裡，目標 6 mg 的樣品大多落在 5.9–6.6 mg。${codeT('dataset 紀錄')}</p>`,
      mount: (b) => mountBar($('#wBar', b)),
      acts: { play: async (id) => { base(); await doDose(id); fly('right'); say('下一站是加液瓶座。', '固體'); await RS.pick('quantos', id); await RS.place('holder', id); fly('shelf'); say('用完的加粉匣掛回牆上。', '固體'); await RS.unloadCartridge(5, id); await RS.home(id); fly('right'); SDL.lastDone = '粉秤好了，加粉匣也歸位了。'; } },
    },
    {
      id: 'cap', t: '開關蓋：用摩擦力轉蓋子', sec: 'Overview of station', en: 'Capping by friction', cam: CAM.cap, hot: ['capper'],
      enter: () => { base({ vol: 9, color: DYE[2][1], solid: 0.0035, powder: SOLID, bar: true }); RS.stand(S1(), 'capper'); },
      html: () => `
        <div class="acts">${act('on', '▶ 關蓋')}${act('off', '▶ 開蓋', true)}</div>
        <p>想像把鉛筆放在兩個手掌中間，一隻手往前推，鉛筆就會轉。這台機器也一樣：瓶子被滑台帶著走，蓋子碰到固定的橡膠軌道，就跟著轉。</p>
        <p>關蓋時，瓶子先到另一頭，從斜斜的蓋子匣接一個新蓋子，回程再被軌道轉緊 ${fig('Fig. S7')}。</p>
        <div class="box key"><span class="bt">好處</span>不需要會旋轉的夾爪，也不用讓手臂做難控制的「邊轉邊壓」。一個直線動作就能開或關。${mine()}</div>
        <h3>開蓋後的蓋子去哪了 ${codeT()}</h3>
        <p>程式裡，手臂把鬆掉的蓋子夾起來、移開、直接放手。重新關蓋時，會用蓋子匣裡的新蓋子。</p>
        ${table(['動作', '程式等待時間'], [['關蓋（來回）', '90 + 90 秒'], ['開蓋（去、回）', '80 + 68 秒']])}
        <p>開關蓋是整個流程裡明顯耗時的一步。${mine()}</p>`,
      acts: {
        on: async (id) => { base({ vol: 9, color: DYE[2][1], solid: 0.0035, powder: SOLID, bar: true }); RS.stand(S1(), 'capper'); await doCap(id, true); SDL.lastDone = '蓋子轉緊了。'; },
        off: async (id) => { base({ vol: 9, color: DYE[2][1], solid: 0.0035, powder: SOLID, bar: true, cap: true }); RS.stand(S1(), 'capper'); await doCap(id, false); await RS.home(id); SDL.lastDone = '蓋子拿掉了，瓶子可以拿去倒。'; },
      },
    },
    {
      id: 'heat', t: '加熱攪拌：10 支一起', sec: 'Overview of station', en: 'Heating and stirring', cam: CAM.ika, hot: ['ika'],
      enter: () => { base(); fillPlate(); },
      html: () => `
        ${act('play', '▶ 加熱 110 °C')}
        <p>加熱攪拌器底下有旋轉的磁鐵，帶著瓶裡的攪拌子一起轉。上面的鋁塊有 10 個孔，鋁傳熱快，10 支溫度比較接近。</p>
        ${table(['實驗', '溫度', '時間'], [['染料吸附', '室溫', '24 小時'], ['phthalimide 反應', '110 °C', '18 小時'], ['phthalimide 加水後', '30 °C', '20 分鐘']])}
        <p>${codeT()} 程式會等到溫度在目標 ± 3 °C 以內才繼續。</p>
        <p>為了多做一點，作者有時會把樣品移到櫃子外的另一台加熱攪拌器，讓兩組一起跑。</p>
        <div class="box note"><span class="bt">為什麼一次做 10 支很重要</span>秤粉、加液一次只能做一支，但等待反應的時間可以大家一起等。反應越久，平行做越划算。${mine()}</div>`,
      acts: { play: async (id) => { base(); fillPlate(); fly('ika'); say('攪拌子轉動，鋁塊升溫。顏色變化是示意。', '加熱'); await RS.heat('110 °C', 5000, id, true); SDL.lastDone = '18 小時的反應，濃縮成 5 秒。'; } },
    },
    {
      id: 'filter', t: '過濾：固體留下，濾液可留可丟', sec: 'Filtration · Fig. 2', en: 'Filtration', cam: CAM.filt, hot: ['funnel', 'pour', 'recv', 'fstore'],
      enter: () => { base({ vol: 9, color: '#e6c25c', solid: 0.0035, powder: SOLID, bar: true }); RS.stand(S1(), 'pour'); RS.seatFilter(); },
      html: () => `
        <p>原理和泡咖啡一樣：濾紙擋住固體，液體流下去。差別是下面接真空，用吸的，所以比較快。</p>
        <div class="acts">${act('drop', '▶ 丟掉濾液')}${act('keep', '▶ 收集濾液', true)}${act('load', '▶ 裝上濾匣', true)}</div>
        <h3>三個階段 ${fig('Fig. 2')}</h3>
        <ol class="steps"><li><b>洗之前</b>：倒一支乾淨溶劑，把濾紙弄濕、漏斗洗乾淨。</li><li><b>過濾</b>：倒樣品。要濾液就用針頭送到收集瓶，不要就排掉。</li><li><b>洗之後</b>：再用溶劑沖管路，避免污染下一支。</li></ol>
        <h3>小細節</h3>
        <ul><li>倒的時候旁邊有<b>磁鐵</b>，把攪拌子留在瓶裡，不會跟著掉進漏斗。</li><li>瓶子用<b>氣壓夾</b>夾住，氣源是氮氣。</li><li>濾匣是白色樹脂列印的。作者泡水 7 天再做 NMR，沒有看到溶出的雜質；後來也做了 PTFE 版本，能用的溶劑更多。</li></ul>
        <div class="box warn"><span class="bt">最大的手動步驟</span>空間太小，只放得下一個濾匣，用過就要人來換。程式會停下來問「換好了嗎？(y/n)」。${codeT()} 所以過濾一次只能處理一支，除非有人在旁邊。${mine()}</div>
        <p>作者以前用「針筒加濾頭」手動過濾。這次改用真空，因為針筒累積壓力時推桿可能脫落、液體噴出來，而且固體卡在濾頭裡很難拿出來。</p>`,
      acts: {
        drop: (id) => playFilter(id, false), keep: (id) => playFilter(id, true),
        load: async (id) => { base(); fly('right'); say('從後牆拿濾匣，繞過來放到漏斗上。', '濾匣'); await RS.loadFilter(id); await RS.home(id); fly('filt'); SDL.lastDone = '濾匣裝好了。'; },
      },
    },
    {
      id: 'vision', t: '燈箱：用顏色估濃度', sec: 'Vision · SI Table S5', en: 'Colorimetry', cam: CAM.light, hot: ['lightbox'],
      enter: () => { base({ vol: 9, color: '#e0ce5b' }); RS.setBox(1); RS.stand(S1(), 'light'); },
      html: () => `
        ${act('play', '▶ 關箱、開燈、拍照')}
        <p>染料越濃，顏色越深。先拍 6 種已知濃度的標準瓶，畫出「顏色 → 濃度」的對照曲線，之後看顏色就能反推濃度。燈箱把外面的光擋掉，每張照片的光線才會一樣。</p>
        <div class="widget" id="wCal"></div>
        <h3>論文的校正結果 ${fig('Table S5')}</h3>
        ${table(['染料', ...PPM.map((p) => p + ' ppm'), 'R²'], DYE.map((d, i) => [d[0], ...S5[i].map((x) => x.toFixed(2)), R2[i].toFixed(2)]), [1, 2, 3, 4, 5, 6, 7])}
        <p>每格是「用曲線反推回來的濃度」，越接近表頭越準。1 ppm 附近不錯，10 ppm 那端常常偏高，因為顏色太深以後就分不出更深。</p>
        <div class="box note"><span class="bt">不用太準也行</span>實驗只問「有沒有低於 1 ppm」。所以只要 1 ppm 附近分得清楚，10 ppm 差一點沒關係。${mine()}</div>`,
      mount: (b) => mountCal($('#wCal', b)),
      acts: { play: async (id) => { base({ vol: 9, color: '#e0ce5b' }); RS.setBox(1); RS.stand(S1(), 'light'); fly('light'); say('瓶座降下去、蓋子關上，底部 LED 亮起來。', '拍照'); await RS.lightboxShot(id); SDL.lastDone = '拍好了。程式取照片中央 50 × 50 像素的中位數。'; } },
    },
    {
      id: 'software', t: '軟體：一張 CSV 換一組試劑', sec: 'Software · Fig. 3', en: 'Software', cam: CAM.over, enter: () => base(),
      html: () => `
        <p>整個平台用 Python 控制。每個裝置一個小程式，上面再用一個大類別包起來，實驗腳本只要寫「把 3 號瓶從架子拿到天平」。</p>
        ${table(['層', '內容'], [['實驗腳本', '一個實驗一個 Python 檔，例如染料篩選、CC3、phthalimide'], ['平台類別', '<code>RobInHood</code>：搬瓶子、加液、秤重、過濾'], ['裝置驅動', '幫浦和加熱器用 PyLabware，手臂用 frankx，其他用 Arduino 序列埠'], ['設定檔', '試劑接哪個閥口寫在 CSV；目前的狀態存在 JSON']])}
        <h3>CSV：換試劑不用改程式 ${codeT('dispense.csv')}</h3>
        <pre><code>1  Dispense
3  Water(DI)
6  Waste
9  Ethanol
14 EtOH
18 Waste_2</code></pre>
        <p>1–12 是第一台幫浦，13–18 是第二台。</p>
        <h3>JSON：關機後還記得</h3>
        <p>檔案裡記著「管子現在裝哪種溶劑」「天平上插著幾號加粉匣」。程式重開也不會忘記，就不會把乙醇當成水打出去。</p>
        <div class="box key"><span class="bt">可以學的地方</span>把「會變的東西」（試劑表、目前狀態）從程式裡拿出來，放進人看得懂的檔案。${mine()}</div>`,
    },
    {
      id: 'dye', t: '案例 1：哪種材料會吸染料', sec: 'Case study 1 · Fig. 4 · SI Table S6–S7', en: 'Dye uptake screen', cam: CAM.over, enter: () => base(),
      html: () => `
        <p>多孔材料像海綿，裡面有很多奈米大小的洞。把它丟進染料水裡，如果水變透明，表示染料被吸進洞裡，這個材料就可能是多孔的。</p>
        ${act('play', '▶ 播放一支染料樣品')}
        <ol class="steps"><li>秤 6 mg 材料，加 9 mL 染料水。</li><li>關蓋，攪拌 24 小時。</li><li>過濾，把濾液放進燈箱拍照。</li><li>染料降到 1 ppm 以下叫「命中」。6 種染料命中 2 種以上，就判定是多孔。</li></ol>
        <p>用 6 種不同的染料，是因為染料分子大小、電荷不同，有的塞不進洞，有的根本不想黏上去。</p>
        <div class="widget" id="wHits"></div>
        <div class="box warn"><span class="bt">唯一判錯的：CC19</span>CC19 其實是多孔的，但只命中 1 種染料，所以被判成「不是」。作者說 5 號和 6 號染料其實也被大量吸走，只是剛好沒低於 1 ppm，差在兩次實驗的校正不同。論文內文寫之前命中 2 種，補充資料 Table S7 卻列了 3 種（4、5、6 號），兩邊不一致。</div>
        <p><b>我的重算：</b>用作者公開的照片和同樣的演算法再算一次，48 格裡有 46 格和論文一樣，不同的兩格都在 5 號染料。在我的數字裡，CC19 的 5 號染料是 0.82 ppm，剛好過關，判定就變成多孔。切到「我的重算」拉門檻，可以看到判定有多靠近邊界。${mine('我的重算，不是論文結果')}</p>`,
      mount: (b) => mountHits($('#wHits', b)),
      acts: { play: runOverview },
    },
    {
      id: 'cc3', t: '案例 2：合成多孔籠 CC3', sec: 'Case study 2 · Fig. 5', en: 'Synthesis of CC3', cam: CAM.right, enter: () => base(),
      html: () => `
        <p>CC3 是利物浦團隊的代表作：小分子自己組成一個中空的籠子，籠子再堆成多孔晶體。</p>
        ${act('play', '▶ 播放加反溶劑和過濾')}
        <ol class="steps"><li>秤 100 mg 三醛（TFB，0.62 mmol）。</li><li>加 2 mL 二氯甲烷，裡面含少量三氟乙酸當催化劑。</li><li>加 2 mL 二胺溶液（0.62 mmol），關蓋靜置 2 天。</li><li>加 8 mL 乙醇，讓產物更完整地析出。</li><li>過濾。原本的瓶子再裝 8 mL 乙醇／二氯甲烷（95:5）倒一次，前後兩輪，把黏在瓶裡的產物也洗下來。</li><li>在濾紙上乾燥約 12 小時，再由人收集。</li></ol>
        <h3>怎麼確認做對了 ${fig('Fig. 5')}</h3>
        <p>三批的 PXRD 圖都和 CC3 的 α 晶型計算圖一致；峰的高低有差，作者認為是晶體擺放方向造成的（優選取向）。FTIR 和 NMR 也支持。</p>
        <div class="box note"><span class="bt">為什麼選這個反應</span>二氯甲烷很容易揮發，三氟乙酸有腐蝕性，正好是「一定要在抽氣櫃做」的反應。${mine()}</div>
        <p>論文也提到 NMR 有一組峰積分是 73 H，文獻是 48 H，作者歸因於殘留溶劑或二胺。</p>`,
      acts: { play: async (id) => {
        base({ vol: 4, color: '#f1f1ea', solid: 0.004, powder: '#f7f5ee', bar: false }); RS.seatFilter(); RS.stand(S1(), 'holder');
        fly('pump'); say('加 8 mL 乙醇：產物在乙醇裡溶不太下去，就會跑出來。', 'CC3'); await RS.infuse(true, id); await RS.dispense(S1(), 8, '#f4f4f0', id, 1); S1().set({ solid: 0.008 }); await RS.infuse(false, id);
        fly('right'); await RS.pick('holder', id); await RS.place('pour', id); await RS.home(id); await doFilter(id, '#f4f4f0', '#fbfaf4', false);
        fly('filt'); SDL.lastDone = '白色固體留在濾紙上，接下來由人收集、乾燥。';
      } },
    },
    {
      id: 'imide', t: '案例 3：高溫縮合反應', sec: 'Case study 3 · Fig. 6', en: 'Phthalimide condensation', cam: CAM.ika, enter: () => { base(); fillPlate(3, '#d9a441'); },
      html: () => `
        <p>目標是一個 phthalimide（鄰苯二甲醯亞胺）：酸酐和胺在醋酸裡加熱，脫掉水接在一起。這個案例證明平台可以加熱過夜，還能自己加水、過濾、清洗。</p>
        ${act('play', '▶ 播放加熱和加水')}
        ${table(['步驟', '條件'], [['固體', '4-硝基鄰苯二甲酸酐 193 mg（1 mmol），天平加入'], ['溶液', '3,4-(亞甲二氧基)苯胺 1 mmol，先溶在 9 mL 醋酸裡，幫浦加入'], ['反應', '110 °C，18 小時'], ['析出', '開蓋加 6 mL 水，再關蓋攪拌 20 分鐘'], ['清洗', '過濾，用原本的瓶子裝水 10 mL 洗 2 次'], ['乾燥', '在濾紙上放 12 小時，由人收集']])}
        ${stats([['第 1 批', '24%', '產率'], ['第 2 批', '23%', '產率'], ['第 3 批', '24%', '產率'], ['HRMS', '313.0455', '[M+H]⁺，計算值相同']])}
        <div class="box key"><span class="bt">重點不是產率高</span>作者說條件沒有最佳化，強調的是三次重複的產率和純度很一致。${fig('Fig. 6')}</div>`,
      acts: { play: async (id) => {
        base(); fillPlate(3, '#e9cf8a'); fly('ika'); say('三支一起在 110 °C 反應 18 小時。', 'phthalimide'); await RS.heat('110 °C', 3200, id, true, (e) => [0, 1, 2].forEach((i) => RS.vials[i].set({ color: mix('#e9cf8a', '#c98a2e', e) })));
        fly('over'); const v = S1(); say('冷卻後開蓋、加水，產物就析出來。', 'phthalimide'); await RS.pick('ika3', id); v.set({ cap: false }); await RS.place('holder', id);
        fly('pump'); await RS.infuse(true, id); await RS.dispense(v, 6, '#c98a2e', id); v.set({ solid: 0.007, powder: '#e8c15a', color: '#dcb974' }); await RS.infuse(false, id); await RS.home(id);
        SDL.lastDone = '黃色固體析出，下一步是過濾和清洗。開蓋動作在這裡省略。';
      } },
    },
    {
      id: 'code', t: '讀程式碼看到的事', sec: 'RobInHoodPy · RobInHoodWorkflows', en: 'What the code tells', cam: CAM.over, enter: () => base(),
      html: () => `
        <p>作者公開了兩個 repo：<a href="https://github.com/cooper-group-uol-robotics/RobInHoodPy" target="_blank" rel="noopener">RobInHoodPy</a>（平台）和 <a href="https://github.com/cooper-group-uol-robotics/RobInHoodWorkflows" target="_blank" rel="noopener">RobInHoodWorkflows</a>（實驗腳本和資料）。下面是論文沒有寫、從程式和紀錄看出來的。${mine()}</p>
        <h3>配一支染料樣品約 17 分鐘</h3>
        <div class="widget" id="wTime"></div>
        <p>兩支之間的時間由紀錄檔的時間戳記相減得到，只涵蓋配樣，不含攪拌 24 小時和過濾。</p>
        <h3>其他觀察</h3>
        ${table(['程式裡看到', '意思'], [
          ['每個位置都是手動教的座標', '優點是單純可靠；缺點是搬動一個架子就要重教'],
          ['幾乎所有搬運都先經過加液瓶座', '那裡像「轉運站」，路線種類變少，比較不會撞'],
          ['註解寫著「不照這個順序，手臂會撞到玻璃」', '安全靠寫程式的人記得順序，不是程式自動檢查'],
          ['攪拌轉速函式固定送出 500', '參數有寫但沒用到；腳本另外設定轉速'],
          ['濾匣、關蓋檢查會停下來問 y/n', '半夜遇到這一步，就會等到人來'],
          ['補充資料寫取照片區域的「平均」，程式用的是「中位數」', '中位數比較不怕反光點，結果通常很接近'],
        ])}`,
      mount: (b) => mountTime($('#wTime', b)),
    },
    {
      id: 'limits', t: '限制、安全和下一步', sec: 'Conclusions and future work', en: 'Limits and outlook', cam: CAM.over, enter: () => base(),
      html: () => `
        <h3>還需要人做的事</h3>
        <ul><li>補試劑、裝濾紙、換濾匣。</li><li>收集固體、做分析。</li><li>保養，還有定期檢查抽氣櫃的風速。</li></ul>
        <h3>作者提到的限制</h3>
        ${table(['限制', '影響'], [['空間小', '裝置數量、樣品數和產量都有上限'], ['濾匣只有一個', '過濾不能無人連續做'], ['抽氣櫃沒有通訊埠和線槽', '電腦不知道櫃子狀態，線也不好走']])}
        <h3>安全</h3>
        <p>抽氣櫃原本的抽風、滅火、風速監測都保留。過濾改用真空，避免針筒推桿脫落、液體噴出。</p>
        <h3>下一步</h3>
        <ul><li>拉門自動開關，加一個交貨口，讓移動機器人來拿樣品。</li><li>多個抽氣櫃連成網路，各做不同的事。</li><li>數位分身、深度相機回饋、閉環實驗、AI 助理和更好的介面。</li></ul>
        <div class="box key"><span class="bt">我覺得最值得帶走的三件事</span>1. 先用專用裝置把動作變簡單，再交給手臂。<br>2. 量出干擾，再用順序避開（秤完才放攪拌子）。<br>3. 老實寫出哪一步還要人。${mine()}</div>${src}`,
    },
    {
      id: 'glossary', t: '名詞速查', sec: 'Glossary', en: 'Terms', cam: CAM.over, enter: () => base(),
      html: () => table(['名詞', '白話'], [
        ['抽氣櫃 fume hood', '會把空氣從前面吸進去、往上抽走的實驗櫃'], ['7 軸手臂', '有 7 個會轉的關節，同一個位置可以有不同的手肘姿勢'], ['TCP', '工具中心點，手臂座標指的那一點'], ['反向運動學', '給手掌位置，反算每個關節要轉幾度'],
        ['Quantos', 'Mettler Toledo 的自動秤粉天平'], ['潤洗 priming', '先用新溶劑把管子洗過、灌滿，再正式加液'], ['Geneva 輪', '轉一格停一格的機構，用來一次放一顆'], ['ppm', '百萬分之一；1 ppm 的水溶液大約是 1 公升水裡有 1 毫克'],
        ['LAB、HSV', '描述顏色的不同座標，把明暗和顏色分開'], ['R²', '曲線和數據有多接近，1 是完全符合'], ['PXRD', '用 X 光看晶體排列，像晶體的指紋'], ['α 晶型', '同一種分子的其中一種排列方式'], ['反溶劑', '加進去會讓產物溶不住、跑出來的溶劑'], ['優選取向', '晶粒都朝同一邊躺，造成某些 X 光峰特別高'], ['HRMS', '很準的質譜，用來確認分子量'],
      ]),
    },
  ];
  function fillPlate(n = 10, color = '#e2b04a') { for (let i = 1; i <= n; i++) { RS.stand(RS.vials[i - 1], 'ika' + i); RS.vials[i - 1].set({ vol: 9, color, cap: true, bar: true }); } }
  async function playFilter(id, keep) {
    base({ vol: 9, color: '#e6c25c', solid: 0.0035, powder: SOLID, bar: true }); RS.stand(S1(), 'pour'); RS.seatFilter();
    if (keep) { RS.vials[3].set({ cap: false }); RS.stand(RS.vials[3], 'recv'); }
    await doFilter(id, '#e6c25c', SOLID, keep); SDL.lastDone = keep ? '固體在濾紙上，濾液在收集瓶裡。' : '固體在濾紙上，濾液已經排掉。';
  }

  SDL.initChapters(chapters, { key: 'robinhood', title: 'RobInHood 3D 導讀', reset: () => {} });
})();
