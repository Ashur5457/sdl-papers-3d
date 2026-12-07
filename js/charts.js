/* charts.js — small SVG charts following the dataviz method:
   thin columns (<=24px) with 4px rounded data-ends, 2px gap between touching bars,
   2px lines, recessive hairline grid, legend for >=2 series, hover tooltip, table view.
   Colors: categorical slots --s1 (blue), --s2 (orange), --s3 (aqua) — max 3 series per chart. */
(function () {
  'use strict';
  const SDL = window.SDL;
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = (v, d) => SDL.fmt(v, d == null ? 2 : d);
  let tip;
  function tipEl() {
    if (!tip) { tip = document.createElement('div'); tip.id = 'vzTip'; tip.hidden = true; document.body.appendChild(tip); }
    return tip;
  }
  function showTip(e, html) {
    const t = tipEl();
    t.innerHTML = html; t.hidden = false;
    const pad = 14;
    let x = e.clientX + pad, y = e.clientY + pad;
    const r = t.getBoundingClientRect();
    if (x + r.width > window.innerWidth - 6) x = e.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 6) y = e.clientY - r.height - pad;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }
  function hideTip() { if (tip) tip.hidden = true; }
  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const m = v / p;
    const n = m <= 1 ? 1 : m <= 1.2 ? 1.2 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 3 ? 3 : m <= 4 ? 4 : m <= 5 ? 5 : m <= 6 ? 6 : m <= 8 ? 8 : 10;
    return n * p;
  }
  function ticks(min, max, n = 4) {
    const step = niceMax((max - min) / n);
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(10));
    return out;
  }
  function header(root, cfg) {
    if (cfg.title) { const d = document.createElement('div'); d.className = 'vz-title'; d.textContent = cfg.title; root.appendChild(d); }
    if (cfg.sub) { const d = document.createElement('div'); d.className = 'vz-sub'; d.innerHTML = cfg.sub; root.appendChild(d); }
    if (cfg.series && cfg.series.length > 1) {
      const lg = document.createElement('div'); lg.className = 'vz-legend';
      lg.innerHTML = cfg.series.map((s, i) => `<span><i class="s${(s.slot || i + 1)}${cfg.lineKey ? ' l' : ''}"></i>${s.name}</span>`).join('');
      root.appendChild(lg);
    }
  }
  function tableView(root, head, rows) {
    const tools = document.createElement('div'); tools.className = 'vz-tools';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = '顯示表格';
    tools.appendChild(b); root.appendChild(tools);
    const wrap = document.createElement('div'); wrap.className = 'tw'; wrap.hidden = true;
    wrap.innerHTML = `<table class="t"><thead><tr>${head.map((h, i) => `<th${i ? ' class="n"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    root.appendChild(wrap);
    b.onclick = () => { wrap.hidden = !wrap.hidden; b.textContent = wrap.hidden ? '顯示表格' : '隱藏表格'; };
  }
  function barPath(x, y0, w, h, r) {
    // column growing up from baseline y0, rounded data-end only
    if (h <= 0) return '';
    const rr = Math.min(r, w / 2, h);
    const yt = y0 - h;
    return `M${x},${y0}V${yt + rr}Q${x},${yt} ${x + rr},${yt}H${x + w - rr}Q${x + w},${yt} ${x + w},${yt + rr}V${y0}Z`;
  }

  /* Grouped columns.
     cfg: {title, sub, cats:[str], series:[{name, vals:[num], err:[num]?, slot?}], unit, yMax, dec, height, labels, yLabel} */
  function bars(container, cfg) {
    container.innerHTML = '';
    const root = document.createElement('div'); root.className = 'vz'; container.appendChild(root);
    header(root, cfg);
    const W = 420, H = cfg.height || 210;
    const m = { l: 42, r: 8, t: 16, b: cfg.catLines === 2 ? 40 : 28 };
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': cfg.title || 'chart' }, root);
    const S = cfg.series, n = S.length;
    let maxV = 0;
    S.forEach((s) => s.vals.forEach((v, i) => { maxV = Math.max(maxV, (v || 0) + ((s.err && s.err[i]) || 0)); }));
    const yMax = cfg.yMax || niceMax(maxV * 1.08);
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const y = (v) => m.t + ph - (v / yMax) * ph;
    const g = el('g', { class: 'grid' }, svg);
    const ax = el('g', { class: 'axis' }, svg);
    ticks(0, yMax, 4).forEach((t) => {
      el('line', { x1: m.l, x2: W - m.r, y1: y(t), y2: y(t) }, g);
      const tx = el('text', { x: m.l - 6, y: y(t) + 3.5, 'text-anchor': 'end' }, ax);
      tx.textContent = fmt(t, cfg.tickDec != null ? cfg.tickDec : 2);
    });
    if (cfg.yLabel) { const t = el('text', { x: 2, y: m.t - 5, class: 'lab' }, svg); t.textContent = cfg.yLabel; }
    el('line', { class: 'base', x1: m.l, x2: W - m.r, y1: y(0), y2: y(0) }, svg);
    const band = pw / cfg.cats.length;
    const bw = Math.min(24, (band * 0.78 - (n - 1) * 2) / n);
    const groupW = n * bw + (n - 1) * 2;
    const showVals = cfg.labels !== false;
    cfg.cats.forEach((cat, ci) => {
      const x0 = m.l + band * ci + (band - groupW) / 2;
      S.forEach((s, si) => {
        const v = s.vals[ci];
        if (v == null) return;
        const x = x0 + si * (bw + 2);
        const h = Math.max(0, y(0) - y(v));
        if (h > 0.5) el('path', { d: barPath(x, y(0), bw, h, 4), class: 'f' + (s.slot || si + 1) }, svg);
        else el('line', { x1: x, x2: x + bw, y1: y(0) - 0.5, y2: y(0) - 0.5, class: 'k' + (s.slot || si + 1), 'stroke-width': 2 }, svg);
        if (s.err && s.err[ci]) {
          const e = s.err[ci], cx = x + bw / 2;
          el('line', { class: 'err', x1: cx, x2: cx, y1: y(v + e), y2: y(Math.max(0, v - e)) }, svg);
          el('line', { class: 'err', x1: cx - 4, x2: cx + 4, y1: y(v + e), y2: y(v + e) }, svg);
        }
        if (showVals) {
          const top = s.err && s.err[ci] ? y(v + s.err[ci]) : y(v);
          const t = el('text', { x: x + bw / 2, y: top - 4, 'text-anchor': 'middle', class: 'val' }, svg);
          t.textContent = fmt(v, cfg.dec) + (cfg.valUnit || '');
        }
      });
      const lines = String(cat).split('\n');
      lines.forEach((ln, li) => {
        const t = el('text', { x: m.l + band * ci + band / 2, y: H - m.b + 15 + li * 13, 'text-anchor': 'middle', class: 'lab' }, svg);
        t.textContent = ln;
      });
      const hit = el('rect', { x: m.l + band * ci, y: m.t, width: band, height: ph, class: 'hit' }, svg);
      hit.addEventListener('pointermove', (e) => {
        const rows = S.map((s, si) => `<div class="tr"><i style="background:var(--s${s.slot || si + 1})"></i>${s.name}：<b>${fmt(s.vals[ci], cfg.dec)}</b>${cfg.unit ? ' ' + cfg.unit : ''}${s.err && s.err[ci] ? ' ± ' + fmt(s.err[ci], cfg.dec) : ''}</div>`).join('');
        showTip(e, `<div class="tt">${String(cat).replace('\n', ' ')}</div>${rows}`);
      });
      hit.addEventListener('pointerleave', hideTip);
    });
    tableView(root, [cfg.catHead || '項目', ...S.map((s) => s.name + (cfg.unit ? `（${cfg.unit}）` : ''))],
      cfg.cats.map((c, ci) => [String(c).replace('\n', ' '), ...S.map((s) => fmt(s.vals[ci], cfg.dec) + (s.err && s.err[ci] ? ' ± ' + fmt(s.err[ci], cfg.dec) : ''))]));
    return root;
  }

  /* Horizontal bars (single series, ranked counts) — cfg: {title, sub, items:[[label, value]], unit, slot} */
  function hbars(container, cfg) {
    container.innerHTML = '';
    const root = document.createElement('div'); root.className = 'vz'; container.appendChild(root);
    header(root, cfg);
    const rowH = 24, W = 420;
    const m = { l: cfg.labelW || 170, r: 40, t: 6, b: 6 };
    const H = m.t + m.b + rowH * cfg.items.length;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': cfg.title || 'chart' }, root);
    const maxV = cfg.max || niceMax(Math.max(...cfg.items.map((d) => d[1])));
    const pw = W - m.l - m.r;
    el('line', { class: 'base', x1: m.l, x2: m.l, y1: m.t, y2: H - m.b }, svg);
    cfg.items.forEach(([lab, v], i) => {
      const yy = m.t + i * rowH + 4, bh = Math.min(16, rowH - 8);
      const w = (v / maxV) * pw;
      const rr = Math.min(4, w / 2);
      if (w > 0) el('path', { d: `M${m.l},${yy}H${m.l + w - rr}Q${m.l + w},${yy} ${m.l + w},${yy + rr}V${yy + bh - rr}Q${m.l + w},${yy + bh} ${m.l + w - rr},${yy + bh}H${m.l}Z`, class: 'f' + (cfg.slot || 1) }, svg);
      const t = el('text', { x: m.l - 6, y: yy + bh / 2 + 4, 'text-anchor': 'end', class: 'lab' }, svg); t.textContent = lab;
      const tv = el('text', { x: m.l + w + 5, y: yy + bh / 2 + 4, class: 'val' }, svg); tv.textContent = fmt(v, cfg.dec);
      const hit = el('rect', { x: 0, y: m.t + i * rowH, width: W, height: rowH, class: 'hit' }, svg);
      hit.addEventListener('pointermove', (e) => showTip(e, `<div class="tt">${lab}</div>${fmt(v, cfg.dec)}${cfg.unit ? ' ' + cfg.unit : ''}`));
      hit.addEventListener('pointerleave', hideTip);
    });
    tableView(root, ['項目', cfg.unit || '數值'], cfg.items.map(([a, b]) => [a, fmt(b, cfg.dec)]));
    return root;
  }

  /* Lines with crosshair. cfg: {title, sub, series:[{name, pts:[[x,y]], dash, slot, area, step}], xMin,xMax,yMin,yMax,
     xLabel, yLabel, refs:[{y|x, label}], height, xDec, yDec, marks:[{x,y,label}] } */
  function lines(container, cfg) {
    container.innerHTML = '';
    const root = document.createElement('div'); root.className = 'vz'; container.appendChild(root);
    header(root, Object.assign({}, cfg, { lineKey: true }));
    const W = 420, H = cfg.height || 210;
    const m = { l: 42, r: 10, t: 16, b: 30 };
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': cfg.title || 'chart' }, root);
    const all = cfg.series.flatMap((s) => s.pts);
    const xMin = cfg.xMin != null ? cfg.xMin : Math.min(...all.map((p) => p[0]));
    const xMax = cfg.xMax != null ? cfg.xMax : Math.max(...all.map((p) => p[0]));
    const yMin = cfg.yMin != null ? cfg.yMin : 0;
    const yMax = cfg.yMax != null ? cfg.yMax : niceMax(Math.max(...all.map((p) => p[1])) * 1.05);
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const X = (v) => m.l + ((v - xMin) / (xMax - xMin || 1)) * pw;
    const Y = (v) => m.t + ph - ((v - yMin) / (yMax - yMin || 1)) * ph;
    const g = el('g', { class: 'grid' }, svg), ax = el('g', { class: 'axis' }, svg);
    ticks(yMin, yMax, 4).forEach((t) => {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }, g);
      const tx = el('text', { x: m.l - 6, y: Y(t) + 3.5, 'text-anchor': 'end' }, ax); tx.textContent = fmt(t, cfg.yDec);
    });
    ticks(xMin, xMax, 5).forEach((t) => {
      const tx = el('text', { x: X(t), y: H - m.b + 14, 'text-anchor': 'middle' }, ax); tx.textContent = fmt(t, cfg.xDec);
    });
    el('line', { class: 'base', x1: m.l, x2: W - m.r, y1: Y(yMin), y2: Y(yMin) }, svg);
    if (cfg.xLabel) { const t = el('text', { x: W - m.r, y: H - 2, 'text-anchor': 'end', class: 'lab' }, svg); t.textContent = cfg.xLabel; }
    if (cfg.yLabel) { const t = el('text', { x: 2, y: m.t - 5, class: 'lab' }, svg); t.textContent = cfg.yLabel; }
    (cfg.bands || []).forEach((b) => {
      el('rect', { x: X(b.x0), y: m.t, width: Math.max(0, X(b.x1) - X(b.x0)), height: ph, fill: 'var(--panel-2)' }, svg);
    });
    (cfg.refs || []).forEach((r) => {
      if (r.y != null) {
        el('line', { class: 'ref', x1: m.l, x2: W - m.r, y1: Y(r.y), y2: Y(r.y) }, svg);
        if (r.label) { const t = el('text', { x: W - m.r - 2, y: Y(r.y) - 4, 'text-anchor': 'end', class: 'lab' }, svg); t.textContent = r.label; }
      } else if (r.x != null) {
        el('line', { class: 'ref', x1: X(r.x), x2: X(r.x), y1: m.t, y2: m.t + ph }, svg);
        if (r.label) { const t = el('text', { x: X(r.x) + 3, y: m.t + 10, class: 'lab' }, svg); t.textContent = r.label; }
      }
    });
    cfg.series.forEach((s, si) => {
      const slot = s.slot || si + 1;
      if (!s.pts.length) return;
      let d = '';
      s.pts.forEach((p, i) => {
        if (s.step && i) d += `H${X(p[0]).toFixed(1)}V${Y(p[1]).toFixed(1)}`;
        else d += (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1);
      });
      if (s.area) el('path', { d: d + `L${X(s.pts[s.pts.length - 1][0])},${Y(yMin)}L${X(s.pts[0][0])},${Y(yMin)}Z`, class: 'wash1', style: `fill:var(--s${slot})` }, svg);
      el('path', { d, class: `ln k${slot}${s.dash ? ' dash' : ''}` }, svg);
      if (s.dots) s.pts.forEach((p) => el('circle', { cx: X(p[0]), cy: Y(p[1]), r: 4, class: 'dot f' + slot }, svg));
      if (s.endLabel) {
        const p = s.pts[s.pts.length - 1];
        const t = el('text', { x: Math.min(X(p[0]) + 4, W - m.r - 2), y: Y(p[1]) - 6, 'text-anchor': X(p[0]) > W - 60 ? 'end' : 'start', class: 'val' }, svg);
        t.textContent = s.endLabel;
      }
    });
    (cfg.marks || []).forEach((k) => {
      el('circle', { cx: X(k.x), cy: Y(k.y), r: 4.5, class: 'dot f' + (k.slot || 1) }, svg);
      if (k.label) { const t = el('text', { x: X(k.x) + 6, y: Y(k.y) - 6, class: 'val' }, svg); t.textContent = k.label; }
    });
    // crosshair
    const xh = el('line', { class: 'xh', y1: m.t, y2: m.t + ph, visibility: 'hidden' }, svg);
    const dots = cfg.series.map((s, si) => el('circle', { r: 4.5, class: 'dot f' + (s.slot || si + 1), visibility: 'hidden' }, svg));
    const hit = el('rect', { x: m.l, y: m.t, width: pw, height: ph, class: 'hit' }, svg);
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      const sx = ((e.clientX - r.left) / r.width) * W;
      const xv = xMin + ((sx - m.l) / pw) * (xMax - xMin);
      xh.setAttribute('x1', sx); xh.setAttribute('x2', sx); xh.setAttribute('visibility', 'visible');
      const rows = [];
      cfg.series.forEach((s, si) => {
        if (!s.pts.length) return;
        let best = s.pts[0], bd = Infinity;
        for (const p of s.pts) { const dd = Math.abs(p[0] - xv); if (dd < bd) { bd = dd; best = p; } }
        dots[si].setAttribute('cx', X(best[0])); dots[si].setAttribute('cy', Y(best[1])); dots[si].setAttribute('visibility', 'visible');
        rows.push(`<div class="tr"><i style="background:var(--s${s.slot || si + 1})"></i>${s.name}：<b>${fmt(best[1], cfg.yDec)}</b></div>`);
      });
      showTip(e, `<div class="tt">${cfg.xName || 'x'} = ${fmt(xv, cfg.xDec)}</div>${rows.join('')}`);
    });
    hit.addEventListener('pointerleave', () => { hideTip(); xh.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); });
    if (cfg.table !== false) {
      const s0 = cfg.series[0];
      const stride = Math.max(1, Math.ceil(s0.pts.length / 40));
      const rows = [];
      for (let i = 0; i < s0.pts.length; i += stride) {
        const xv = s0.pts[i][0];
        rows.push([fmt(xv, cfg.xDec), ...cfg.series.map((s) => { let b = null, bd = Infinity; s.pts.forEach((p) => { const dd = Math.abs(p[0] - xv); if (dd < bd) { bd = dd; b = p; } }); return b ? fmt(b[1], cfg.yDec) : '—'; })]);
      }
      tableView(root, [cfg.xName || 'x', ...cfg.series.map((s) => s.name)], rows);
    }
    return root;
  }
  SDL.chart = { bars, hbars, lines, niceMax };
})();
