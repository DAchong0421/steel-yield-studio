(() => {
  'use strict';

  const C = window.SteelCalc;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (className) node.className = className;
    return node;
  }

  // Persistent state
  const LEDGER_KEY = 'steel_yield_studio_ledger_v1';
  const LEDGER_LIMIT = 100;
  let memoryLedger = [];
  let storageOk = true;

  function readLedger() {
    if (storageOk) {
      try {
        const parsed = JSON.parse(localStorage.getItem(LEDGER_KEY) || '[]');
        if (Array.isArray(parsed)) memoryLedger = parsed;
      } catch {
        storageOk = false;
      }
    }
    return memoryLedger;
  }

  function writeLedger(items) {
    memoryLedger = items;
    if (storageOk) {
      try {
        localStorage.setItem(LEDGER_KEY, JSON.stringify(items));
      } catch {
        storageOk = false;
      }
    }
    updateLedgerBadge();
  }

  function updateLedgerBadge() {
    $('#ledger-count').textContent = String(readLedger().length);
  }

  // Workbench UI state
  const state = {
    grade: '4E',
    spec: '25',
    mode: 'shift',           // 'shift' | 'forecast' | 'single'
    forecastMode: 'fromBillets', // 'fromBillets' | 'fromBundles'
    forecastLen: 'nine',     // 'nine' | 'twelve'
    singleMode: 'calc',      // 'calc' | 'plan'
    planLen: 'nine',         // 'nine' | 'twelve'
    shiftTag: '白班',         // '白班' | '中班' | '夜班' | ''
    targetCustom: false,
    fcPpbCustom: false,
    refTab: 'billets',
    refScope: 'current',
    refLen: 'all',
    refGrade: 'all'
  };

  let latestSnapshot = null; // { title, resultText, lines, shareText }

  // Build top spec & grade selectors
  function buildControlDeck() {
    const gradeBar = $('#grade-bar');
    for (const g of C.STEEL_GRADES) {
      const btn = el('button', g, 'grade-btn');
      btn.type = 'button';
      btn.dataset.grade = g;
      btn.setAttribute('aria-pressed', String(g === state.grade));
      btn.addEventListener('click', () => setGrade(g));
      gradeBar.append(btn);
    }

    const matrix = $('#spec-matrix');
    for (const s of C.SPECS) {
      const btn = el('button', `Φ${s}`, 'spec-btn');
      btn.type = 'button';
      btn.dataset.spec = s;
      btn.setAttribute('aria-pressed', String(s === state.spec));
      btn.addEventListener('click', () => setSpec(s));
      matrix.append(btn);
    }
  }

  function renderSpecStats() {
    const w = C.WEIGHTS_KG[state.spec];
    const p = C.PIECES_PER_BUNDLE[state.spec];
    const u = C.UNIT_WEIGHT_G_PER_M[state.spec] / 1000;
    const t = C.TARGET_YIELD_BY_GRADE[state.grade][state.spec];
    const container = $('#spec-stats');
    container.replaceChildren();

    const items = [
      ['9米理论包重', `${w.nine} kg / ${p.nine}支`, false],
      ['12米理论包重', `${w.twelve} kg / ${p.twelve}支`, false],
      ['工艺参数', `${C.slitLabel(state.spec)} / ${u} kg/m`, false],
      [`${state.grade} 考核目标`, `${t}%`, true]
    ];
    for (const [k, v, em] of items) {
      const box = el('div', undefined, 'spec-stat');
      box.append(el('span', k), el('strong', v, em ? 'target-em' : ''));
      container.append(box);
    }
  }

  function setGrade(grade) {
    if (state.grade === grade) return;
    state.grade = grade;
    for (const b of $$('.grade-btn')) b.setAttribute('aria-pressed', String(b.dataset.grade === grade));
    if (!state.targetCustom) {
      $('#shift-target').value = C.TARGET_YIELD_BY_GRADE[state.grade][state.spec];
    }
    refreshAllSpecLinkedUI();
  }

  function setSpec(spec) {
    if (state.spec === spec) return;
    state.spec = spec;
    for (const b of $$('.spec-btn')) b.setAttribute('aria-pressed', String(b.dataset.spec === spec));
    state.targetCustom = false;
    state.fcPpbCustom = false;
    $('#shift-target').value = C.TARGET_YIELD_BY_GRADE[state.grade][state.spec];
    $('#shift-target-reset').hidden = true;
    $('#fc-ppb').value = String(C.PIECES_PER_BUNDLE[state.spec][state.forecastLen]);
    $('#fc-ppb-reset').hidden = true;
    refreshAllSpecLinkedUI();
  }

  function setMode(mode) {
    state.mode = mode;
    for (const tab of $$('.mode-tab')) {
      const active = tab.dataset.mode === mode;
      tab.setAttribute('aria-selected', String(active));
      $(`#panel-${tab.dataset.mode}`).hidden = !active;
    }
    computeAndRender();
  }

  // ---- MODE 1: SHIFT BUNDLE ROWS ----
  function renderShiftWeightChips() {
    const wrap = $('#shift-weight-chips');
    wrap.replaceChildren(el('span', '参考单重快填：', 'chip-title'));
    const presets = C.getBilletOptions(state.spec, state.grade, 'nine');
    for (const row of presets) {
      const btn = el('button', `${row.billetType} ≈${row.refBilletKgApprox}kg`, 'chip');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        const rows = $$('#shift-billet-rows .sub-row');
        let targetRow = rows.find(r => !$('[data-f="unitWeight"]', r).value.trim());
        if (!targetRow) targetRow = rows[0];
        if (targetRow) {
          const inp = $('[data-f="unitWeight"]', targetRow);
          inp.value = String(row.refBilletKgApprox);
          const qInp = $('[data-f="quantity"]', targetRow);
          if (!qInp.value.trim()) qInp.focus();
          computeAndRender();
        }
      });
      wrap.append(btn);
    }
  }

  function createShiftRow(containerId, titlePrefix, fields, minKeep) {
    const container = $(`#${containerId}`);
    const row = el('div', undefined, 'sub-row');
    const head = el('div', undefined, 'sub-row-head');
    const title = el('strong');
    const del = el('button', '删除', 'btn-del');
    del.type = 'button';
    del.addEventListener('click', () => {
      row.remove();
      relabelContainer(containerId, titlePrefix, minKeep);
      updateShiftCounts();
      computeAndRender();
    });
    head.append(title, del);

    const grid = el('div', undefined, 'field-grid');
    for (const [key, label, unit, mode, placeholder, defVal] of fields) {
      const f = el('label', undefined, 'field');
      f.append(el('span', label, 'field-label'));
      const box = el('span', undefined, 'input-box');
      const inp = el('input');
      inp.dataset.f = key;
      inp.setAttribute('inputmode', mode);
      inp.placeholder = placeholder;
      inp.autocomplete = 'off';
      if (defVal) inp.value = defVal;
      inp.addEventListener('input', computeAndRender);
      box.append(inp, el('span', unit, 'unit'));
      f.append(box);
      grid.append(f);
    }

    row.append(head, grid);
    container.append(row);
    relabelContainer(containerId, titlePrefix, minKeep);
    updateShiftCounts();
    return row;
  }

  function relabelContainer(containerId, titlePrefix, minKeep) {
    const rows = $$(`#${containerId} .sub-row`);
    rows.forEach((row, idx) => {
      $('strong', row).textContent = `第 ${idx + 1} 组${titlePrefix}`;
      const del = $('.btn-del', row);
      del.hidden = minKeep && rows.length <= 1;
    });
  }

  function updateShiftCounts() {
    const cLen = $$('#shift-custom-rows .sub-row').length;
    const tLen = $$('#shift-through-rows .sub-row').length;
    $('#shift-custom-count').textContent = `${cLen} 组`;
    $('#shift-through-count').textContent = `${tLen} 组`;
  }

  function readSubRows(containerId) {
    return $$(`#${containerId} .sub-row`).map(row => {
      const obj = {};
      for (const inp of $$('input, select', row)) obj[inp.dataset.f] = inp.value;
      return obj;
    });
  }

  function addShiftBilletRow(focus = false) {
    const row = createShiftRow('shift-billet-rows', '钢坯', [
      ['quantity', '钢坯支数', '支', 'numeric', '如 100', ''],
      ['unitWeight', '钢坯单重', 'kg', 'decimal', '如 2535', '']
    ], true);
    if (focus) $('[data-f="quantity"]', row).focus();
  }

  function addShiftCustomRow(focus = false) {
    const row = createShiftRow('shift-custom-rows', '不定尺', [
      ['length', '长度', '米', 'decimal', '如 9.7', ''],
      ['bundleCount', '包数', '包', 'numeric', '1', '1'],
      ['bundleWeight', '每包重', 'kg', 'decimal', '如 2300', ''],
      ['billetCount', '对应钢坯支数', '支', 'numeric', '1', '1'],
      ['billetWeight', '钢坯单重', 'kg', 'decimal', '如 2501', '']
    ], false);
    if (focus) $('[data-f="length"]', row).focus();
  }

  function addShiftThroughRow(focus = false) {
    const row = createShiftRow('shift-through-rows', '通尺', [
      ['quantity', '包数', '包', 'numeric', '1', '1'],
      ['unitWeight', '每包重', 'kg', 'decimal', '手填重量', '']
    ], false);
    if (focus) $('[data-f="unitWeight"]', row).focus();
  }

  // ---- MODE 2: 160/165 FORECAST ----
  function syncFcRow(row, resetPieces = true) {
    const opts = C.getBilletOptions(state.spec, state.grade, state.forecastLen);
    const sel = $('[data-f="billetType"]', row);
    const prev = sel.value;
    const valid = opts.map(o => o.billetType);
    sel.replaceChildren();
    for (const o of opts) {
      const tailTag = o.tailNinePieces > 0 ? ` +${o.tailNinePieces}支9m` : '';
      sel.add(new Option(`${o.billetType}（${o.pieces}支/坯${tailTag}）`, o.billetType));
    }
    sel.value = valid.includes(prev) ? prev : valid[0];

    const ref = C.getBilletReference(state.spec, state.grade, state.forecastLen, sel.value);
    const pcsInp = $('[data-f="piecesPerBillet"]', row);
    const tailWrap = $('[data-wrap="tailPerBillet"]', row);
    const tailInp = $('[data-f="tailPerBillet"]', row);
    if (ref && resetPieces) {
      pcsInp.value = String(ref.pieces);
      tailInp.value = state.forecastLen === 'twelve' ? String(ref.tailNinePieces) : '0';
    }
    tailWrap.hidden = state.forecastLen !== 'twelve';
    updateFcRowMeta(row);
  }

  function updateFcRowMeta(row) {
    const btype = $('[data-f="billetType"]', row).value;
    const ref = C.getBilletReference(state.spec, state.grade, state.forecastLen, btype);
    const meta = $('.sub-row-meta', row);
    if (!ref) {
      meta.textContent = '';
      return;
    }
    const ppbRaw = $('#fc-ppb').value.trim();
    const ppb = /^\d+$/.test(ppbRaw) && Number(ppbRaw) > 0
      ? Number(ppbRaw)
      : C.PIECES_PER_BUNDLE[state.spec][state.forecastLen];
    const pcsVal = Number($('[data-f="piecesPerBillet"]', row).value.trim()) || ref.pieces;
    const perBilletBundles = (pcsVal / ppb).toFixed(2);
    const tailText = ref.tailNinePieces > 0 ? `，附尾钢 9米 ${ref.tailNinePieces}支` : '';
    const customMark = pcsVal !== ref.pieces ? `（已改，原表 ${ref.pieces} 支）` : '';
    meta.replaceChildren(
      `坯长 ${ref.billetLen}m（约 ${C.formatInt(ref.refBilletKgApprox)} kg），单坯折 `,
      el('strong', `${perBilletBundles} 包`),
      `${tailText}，表内成材率 ${ref.yieldPercent}%${customMark}`
    );
  }

  function addFcBilletRow(focus = false, preferredType = null) {
    const container = $('#fc-billet-rows');
    const opts = C.getBilletOptions(state.spec, state.grade, state.forecastLen);
    const used = new Set($$('#fc-billet-rows [data-f="billetType"]').map(s => s.value));
    const defaultType = preferredType && opts.some(o => o.billetType === preferredType)
      ? preferredType
      : (opts.find(o => !used.has(o.billetType)) || opts[0]).billetType;

    const row = el('div', undefined, 'sub-row');
    const head = el('div', undefined, 'sub-row-head');
    const title = el('strong');
    const del = el('button', '删除', 'btn-del');
    del.type = 'button';
    del.addEventListener('click', () => {
      row.remove();
      relabelContainer('fc-billet-rows', '钢坯', true);
      computeAndRender();
    });
    head.append(title, del);

    const grid = el('div', undefined, 'field-grid');

    // Billet type select
    const fType = el('label', undefined, 'field');
    fType.append(el('span', '钢坯类型', 'field-label'));
    const sBox = el('span', undefined, 'input-box select-box');
    const sel = el('select');
    sel.dataset.f = 'billetType';
    for (const o of opts) {
      const tailTag = o.tailNinePieces > 0 ? ` +${o.tailNinePieces}支9m` : '';
      sel.add(new Option(`${o.billetType}（${o.pieces}支/坯${tailTag}）`, o.billetType));
    }
    sel.value = defaultType;
    sel.addEventListener('change', () => {
      syncFcRow(row, true);
      computeAndRender();
    });
    sBox.append(sel);
    fType.append(sBox);

    // Quantity input
    const fQty = el('label', undefined, 'field');
    fQty.append(el('span', '投入支数', 'field-label'));
    const qBox = el('span', undefined, 'input-box');
    const qInp = el('input');
    qInp.dataset.f = 'quantity';
    qInp.setAttribute('inputmode', 'numeric');
    qInp.placeholder = '如 100';
    qInp.autocomplete = 'off';
    qInp.addEventListener('input', computeAndRender);
    qBox.append(qInp, el('span', '支', 'unit'));
    fQty.append(qBox);

    // Pieces per billet (editable override)
    const fPcs = el('label', undefined, 'field');
    fPcs.append(el('span', '单坯定尺支数（可改）', 'field-label'));
    const pBox = el('span', undefined, 'input-box');
    const pInp = el('input');
    pInp.dataset.f = 'piecesPerBillet';
    pInp.setAttribute('inputmode', 'numeric');
    pInp.autocomplete = 'off';
    pInp.addEventListener('input', () => {
      updateFcRowMeta(row);
      computeAndRender();
    });
    pBox.append(pInp, el('span', '支', 'unit'));
    fPcs.append(pBox);

    // Tail 9m per billet (only shown on 12m)
    const fTail = el('label', undefined, 'field');
    fTail.dataset.wrap = 'tailPerBillet';
    fTail.append(el('span', '单坯尾钢 9 米（可改）', 'field-label'));
    const tBox = el('span', undefined, 'input-box');
    const tInp = el('input');
    tInp.dataset.f = 'tailPerBillet';
    tInp.setAttribute('inputmode', 'numeric');
    tInp.autocomplete = 'off';
    tInp.addEventListener('input', () => {
      updateFcRowMeta(row);
      computeAndRender();
    });
    tBox.append(tInp, el('span', '支', 'unit'));
    fTail.append(tBox);

    grid.append(fType, fQty, fPcs, fTail);
    row.append(head, grid, el('p', '', 'sub-row-meta'));
    container.append(row);
    relabelContainer('fc-billet-rows', '钢坯', true);
    syncFcRow(row, true);
    if (focus) qInp.focus();
    return row;
  }

  function updateForecastControls() {
    const isForward = state.forecastMode === 'fromBillets';
    for (const b of $$('[data-fmode]')) b.setAttribute('aria-pressed', String(b.dataset.fmode === state.forecastMode));
    for (const b of $$('[data-flen]')) b.setAttribute('aria-pressed', String(b.dataset.flen === state.forecastLen));

    $('#fc-billets-panel').hidden = !isForward;
    $('#fc-target-panel').hidden = isForward;

    const stdPpb = C.PIECES_PER_BUNDLE[state.spec][state.forecastLen];
    const stdKg = C.WEIGHTS_KG[state.spec][state.forecastLen];
    if (!state.fcPpbCustom) {
      $('#fc-ppb').value = String(stdPpb);
      $('#fc-ppb-reset').hidden = true;
    }
    $('#fc-ppb-note').textContent = `标准 ${stdPpb} 支/包（理论包重 ${stdKg} kg）`;
    const refGroup = C.gradeToRefGroup(state.grade);
    $('#fc-group-note').textContent = `查表钢种组：${refGroup}${state.grade === 'T63' ? '（仅含一区160/165）' : ''}`;

    const hasTail = state.forecastLen === 'twelve' && C.getBilletOptions(state.spec, state.grade, 'twelve').some(o => o.tailNinePieces > 0);
    $('#fc-extra-main-label').textContent = `已有 ${state.forecastLen === 'twelve' ? '12 米' : '9 米'}余支`;
    const showTailExtra = isForward && hasTail;
    $('#fc-extra-tail-wrap').hidden = !showTailExtra;
    if (!showTailExtra) $('#fc-extra-tail').value = '';

    for (const row of $$('#fc-billet-rows .sub-row')) syncFcRow(row, true);
    updateFcExtraBadge();
  }

  function updateFcExtraBadge() {
    const m = $('#fc-extra-main').value.trim();
    const t = $('#fc-extra-tail-wrap').hidden ? '' : $('#fc-extra-tail').value.trim();
    const parts = [];
    if (m && m !== '0') parts.push(`主尺 ${m}支`);
    if (t && t !== '0') parts.push(`尾钢 ${t}支`);
    $('#fc-extra-badge').textContent = parts.length ? parts.join(' + ') : '未填';
  }

  // ---- MODE 3: SINGLE BILLET & PLAN ----
  function renderSinglePresets() {
    const wrap = $('#single-preset-chips');
    wrap.replaceChildren(el('span', '对照表一键带入：', 'chip-title'));
    const rows = C.getBilletPresetsForSpec(state.spec, state.grade);
    for (const r of rows) {
      const tailTxt = r.tailNinePieces > 0 ? `+${r.tailNinePieces}尾` : '';
      const btn = el('button', `${r.billetType} ${r.lengthMeters}m (${r.pieces}支${tailTxt})`, 'chip');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        const exactKg = (r.refBilletGrams / 1000).toFixed(1);
        if (state.singleMode === 'calc') {
          $('#sg-weight').value = exactKg;
          if (r.length === 'nine') {
            $('#sg-nine').value = String(r.pieces);
            $('#sg-twelve').value = '0';
          } else {
            $('#sg-twelve').value = String(r.pieces);
            $('#sg-nine').value = String(r.tailNinePieces);
          }
        } else {
          state.planLen = r.length;
          for (const b of $$('[data-plen]')) b.setAttribute('aria-pressed', String(b.dataset.plen === state.planLen));
          $('#pl-weight').value = exactKg;
          $('#pl-target').value = r.yieldPercent;
          $('#pl-max-main').value = '';
          $('#pl-max-len').value = String(r.totalLen * r.slits);
        }
        computeAndRender();
      });
      wrap.append(btn);
    }
  }

  function updateSingleModeUI() {
    const isCalc = state.singleMode === 'calc';
    for (const b of $$('[data-smode]')) b.setAttribute('aria-pressed', String(b.dataset.smode === state.singleMode));
    $('#single-calc-fields').hidden = !isCalc;
    $('#single-plan-fields').hidden = isCalc;
  }

  // ---- REFRESH ALL SPEC-LINKED UI ----
  function refreshAllSpecLinkedUI() {
    renderSpecStats();
    const w = C.WEIGHTS_KG[state.spec];
    const p = C.PIECES_PER_BUNDLE[state.spec];
    $('#shift-bundle-hint').textContent = `Φ${state.spec} ${state.grade}，${C.slitLabel(state.spec)}`;
    $('#shift-nine-note').textContent = `每包 ${w.nine} kg（${p.nine} 支）`;
    $('#shift-twelve-note').textContent = `每包 ${w.twelve} kg（${p.twelve} 支）`;
    renderShiftWeightChips();
    updateForecastControls();
    renderSinglePresets();
    if (!$('#ref-drawer').hidden) renderRefTables();
    computeAndRender();
  }

  // ---- GAUGE HELPER ----
  function buildYieldGauge(yieldVal, targetNum, labelLeft) {
    const span = 3; // target +/- 3%
    const minV = Math.max(85, Math.floor((targetNum - span) * 2) / 2);
    const maxV = Math.ceil((targetNum + span) * 2) / 2;
    const clamp = v => Math.max(0, Math.min(100, ((v - minV) / (maxV - minV)) * 100));
    const fillPct = clamp(yieldVal);
    const pinPct = clamp(targetNum);
    const reached = yieldVal >= targetNum;

    const box = el('div', undefined, 'gauge-box');
    const head = el('div', undefined, 'gauge-head');
    head.append(el('span', labelLeft), el('strong', `目标 ${targetNum.toFixed(2)}%`));

    const track = el('div', undefined, 'gauge-track');
    const fill = el('div', undefined, `gauge-fill ${reached ? 'pass' : 'warn'}`);
    fill.style.width = `${fillPct.toFixed(1)}%`;
    const pin = el('div', undefined, 'gauge-pin');
    pin.style.left = `${pinPct.toFixed(1)}%`;
    track.append(fill, pin);

    const ticks = el('div', undefined, 'gauge-ticks');
    ticks.append(el('span', `${minV.toFixed(1)}%`), el('span', `目标 ${targetNum.toFixed(2)}%`), el('span', `${maxV.toFixed(1)}%`));

    box.append(head, track, ticks);
    return box;
  }

  function buildBundleFillGauge(remainder, ppb, fullBundles) {
    const pct = remainder === 0 ? 100 : Math.round((remainder / ppb) * 100);
    const box = el('div', undefined, 'gauge-box');
    const head = el('div', undefined, 'gauge-head');
    const rightTxt = remainder === 0
      ? '刚好满包'
      : `${remainder} / ${ppb} 支（${pct}%）`;
    head.append(el('span', '尾包填充进度'), el('strong', rightTxt));

    const track = el('div', undefined, 'gauge-track');
    const fill = el('div', undefined, `gauge-fill ${remainder === 0 ? 'pass' : 'warn'}`);
    fill.style.width = `${pct}%`;
    track.append(fill);

    const ticks = el('div', undefined, 'gauge-ticks');
    const tip = remainder === 0
      ? '当前无散支余料'
      : `再补 ${ppb - remainder} 支凑满第 ${C.formatInt(fullBundles + 1)} 包`;
    ticks.append(el('span', '0 支'), el('span', tip), el('span', `${ppb} 支`));

    box.append(head, track, ticks);
    return box;
  }

  function appendKV(parent, rows) {
    const dl = el('dl', undefined, 'kv-list');
    for (const [k, v] of rows) {
      const r = el('div', undefined, 'kv-row');
      r.append(el('dt', k), el('dd', v));
      dl.append(r);
    }
    parent.append(dl);
  }

  function appendActions(panel, canSave) {
    const strip = el('div', undefined, 'action-strip');
    const tagsRow = el('div', undefined, 'shift-tags');
    tagsRow.append(el('span', '班次标记：'));
    for (const t of ['白班', '中班', '夜班', '']) {
      const btn = el('button', t || '无', 'shift-tag-btn');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(state.shiftTag === t));
      btn.addEventListener('click', () => {
        state.shiftTag = t;
        computeAndRender();
      });
      tagsRow.append(btn);
    }

    const btns = el('div', undefined, 'action-btns');
    const saveBtn = el('button', '保存至台账', 'btn-primary-dark');
    saveBtn.type = 'button';
    saveBtn.disabled = !canSave;
    saveBtn.addEventListener('click', () => {
      if (!latestSnapshot) return;
      const rec = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        time: new Date().toISOString(),
        shiftTag: state.shiftTag,
        title: latestSnapshot.title,
        result: latestSnapshot.resultText,
        lines: latestSnapshot.lines,
        shareText: latestSnapshot.shareText
      };
      writeLedger([rec, ...readLedger()].slice(0, LEDGER_LIMIT));
      saveBtn.textContent = '已保存';
      setTimeout(() => { saveBtn.textContent = '保存至台账'; }, 1400);
    });

    const copyBtn = el('button', '复制交班单', 'btn-ghost-dark');
    copyBtn.type = 'button';
    copyBtn.disabled = !canSave;
    copyBtn.addEventListener('click', () => {
      if (!latestSnapshot) return;
      copyText(latestSnapshot.shareText, copyBtn, '复制交班单');
    });

    const clearBtn = el('button', '清空', 'btn-ghost-dark btn-clear-slot');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', clearActiveMode);

    btns.append(saveBtn, copyBtn, clearBtn);
    strip.append(tagsRow, btns);
    panel.append(strip);
  }

  function copyText(text, btn, defaultLabel) {
    const done = () => {
      btn.textContent = '已复制';
      setTimeout(() => { btn.textContent = defaultLabel; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, onDone) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    try { document.execCommand('copy'); } catch {}
    ta.remove();
    onDone();
  }

  function clearActiveMode() {
    if (state.mode === 'shift') {
      $('#shift-nine').value = '';
      $('#shift-twelve').value = '';
      state.targetCustom = false;
      $('#shift-target').value = C.TARGET_YIELD_BY_GRADE[state.grade][state.spec];
      $('#shift-target-reset').hidden = true;
      $('#shift-billet-rows').replaceChildren();
      $('#shift-custom-rows').replaceChildren();
      $('#shift-through-rows').replaceChildren();
      $('#shift-custom-details').open = false;
      $('#shift-through-details').open = false;
      addShiftBilletRow(false);
    } else if (state.mode === 'forecast') {
      state.fcPpbCustom = false;
      $('#fc-target-bundles').value = '';
      $('#fc-extra-main').value = '';
      $('#fc-extra-tail').value = '';
      $('#fc-extra-details').open = false;
      $('#fc-billet-rows').replaceChildren();
      addFcBilletRow(false);
      updateForecastControls();
    } else {
      $('#sg-weight').value = '';
      $('#sg-nine').value = '';
      $('#sg-twelve').value = '';
      $('#pl-weight').value = '';
      $('#pl-target').value = '';
      $('#pl-max-main').value = '';
      $('#pl-max-len').value = '';
    }
    computeAndRender();
  }

  function updateMobileStrip(label, val, badgeText, badgeKind) {
    $('#mls-label').textContent = label;
    $('#mls-val').textContent = val;
    const b = $('#mls-badge');
    b.textContent = badgeText;
    b.className = `mls-badge ${badgeKind}`;
  }

  // ---- MASTER LIVE COMPUTE & RENDER ----
  function computeAndRender() {
    const panel = $('#live-readout');
    panel.replaceChildren();
    latestSnapshot = null;

    if (state.mode === 'shift') {
      renderShiftReadout(panel);
    } else if (state.mode === 'forecast') {
      renderForecastReadout(panel);
    } else {
      renderSingleReadout(panel);
    }
  }

  function renderReadoutHeader(panel, title, tagText, tagKind) {
    const top = el('div', undefined, 'readout-top');
    top.append(el('span', title, 'readout-title'), el('span', tagText, `status-tag ${tagKind}`));
    panel.append(top);
  }

  function renderShiftReadout(panel) {
    const res = C.calculateShiftBundles({
      spec: state.spec,
      grade: state.grade,
      nineBundles: $('#shift-nine').value,
      twelveBundles: $('#shift-twelve').value,
      targetPercent: $('#shift-target').value,
      billets: readSubRows('shift-billet-rows'),
      customBundles: readSubRows('shift-custom-rows'),
      throughBundles: readSubRows('shift-through-rows')
    });

    if (res.status !== 'ok') {
      const isErr = res.status === 'error';
      renderReadoutHeader(panel, `当班理论成材率（${state.grade} Φ${state.spec}）`, isErr ? '输入有误' : '待补充', isErr ? 'err' : 'idle');
      panel.append(el('div', '--%', 'hero-num'), el('p', isErr ? res.error : res.hint, `hero-sub ${isErr ? 'err' : ''}`));
      updateMobileStrip(`Φ${state.spec} ${state.grade}`, '--%', isErr ? '核对输入' : '实时待算', isErr ? 'warn' : 'idle');
      appendActions(panel, false);
      return;
    }

    const d = res.data;
    const tagKind = d.target ? (d.target.reached ? 'pass' : 'warn') : 'idle';
    const tagText = d.target ? (d.target.reached ? '已达标' : '未达标') : '已计算';
    renderReadoutHeader(panel, `当班理论成材率（${d.grade} Φ${d.spec}）`, tagText, tagKind);
    panel.append(el('div', `${d.yieldPercent}%`, 'hero-num'));

    let summaryLine = `成品 ${d.productTons} 吨 / 钢坯 ${d.billetTons} 吨`;
    if (d.target) {
      const sign = Number(d.target.deltaPercent) >= 0 ? '+' : '';
      summaryLine = d.target.reached
        ? `高出目标 ${sign}${d.target.deltaPercent}%，富余成品 ${d.target.gapKg} kg`
        : `距目标差 ${d.target.deltaPercent}%，还差成品 ${d.target.gapKg} kg`;
      panel.append(el('p', summaryLine, `hero-sub ${d.target.reached ? 'pass' : 'warn'}`));
      panel.append(buildYieldGauge(d.yieldValue, d.target.percentNum, `当前 ${d.yieldPercent}%`));
    } else {
      panel.append(el('p', summaryLine, 'hero-sub'));
    }

    const rows = [
      ['成品总重', `${d.productKg} kg（${d.productTons} 吨）`],
      ['钢坯总重', `${d.billetKg} kg（${d.billetTons} 吨）`],
      ['常规包数', `9米 ${d.nineBundles} 包 / 12米 ${d.twelveBundles} 包`],
      ['钢坯总支数', `${C.formatInt(d.totalBillets)} 支`]
    ];
    if (d.hasCustom) rows.push(['不定尺成品 / 坯', `${d.customProductKg} / ${d.customBilletKg} kg`]);
    if (d.hasThrough) rows.push(['通尺成品', `${d.throughProductKg} kg`]);
    appendKV(panel, rows);

    const lines = [
      `钢种规格：${d.grade} Φ${d.spec}（${C.slitLabel(d.spec)}）`,
      `常规成品：9米 ${d.nineBundles} 包（${d.nineKg} kg），12米 ${d.twelveBundles} 包（${d.twelveKg} kg）`,
      ...d.activeBillets.map((r, i) => `钢坯第 ${i + 1} 组：${r.quantity} 支 × ${r.unitWeight} kg`),
      ...d.activeCustom.map(r => `不定尺 ${r.length}m：${r.bundleCount} 包 × ${r.bundleWeight} kg（坯 ${r.billetCount} 支 × ${r.billetWeight} kg）`),
      ...d.activeThrough.map(r => `通尺：${r.quantity} 包 × ${r.unitWeight} kg`),
      `成品合计：${d.productKg} kg（${d.productTons} 吨）`,
      `钢坯合计：${d.billetKg} kg（${d.billetTons} 吨）`,
      `理论成材率：${d.yieldPercent}%`
    ];

    if (d.target) {
      const t = d.target;
      panel.append(el('h3', '达标调包测算（按当前钢坯重不变）', 'readout-section-title'));
      const tRows = [
        ['达标所需成品', `${t.productKg} kg`],
        ...(t.reached
          ? [['只减 9 米', `最多可少 ${t.nineBundlesRemovable} 包`], ['只减 12 米', `最多可少 ${t.twelveBundlesRemovable} 包`]]
          : [['只补 9 米', `还需补 ${t.nineBundlesNeeded} 包`], ['只补 12 米', `还需补 ${t.twelveBundlesNeeded} 包`]])
      ];
      appendKV(panel, tRows);
      lines.push(summaryLine, ...tRows.map(([k, v]) => `${k}：${v}`));
    }

    const shiftPrefix = state.shiftTag ? `[${state.shiftTag}] ` : '';
    latestSnapshot = {
      title: `当班核算 ${d.grade} Φ${d.spec}`,
      resultText: `${d.yieldPercent}%`,
      lines,
      shareText: `${shiftPrefix}新棒材成材率核算\n` + lines.join('\n')
    };

    const mobileBadge = d.target ? (d.target.reached ? '已达标' : `差${d.target.gapKg}kg`) : '已算';
    updateMobileStrip(`Φ${d.spec} ${d.grade}`, `${d.yieldPercent}%`, mobileBadge, tagKind);
    appendActions(panel, true);
  }

  function renderForecastReadout(panel) {
    const extraMain = $('#fc-extra-main').value;
    const extraTail = $('#fc-extra-tail-wrap').hidden ? '' : $('#fc-extra-tail').value;

    if (state.forecastMode === 'fromBillets') {
      const res = C.estimateFromBillets({
        spec: state.spec,
        grade: state.grade,
        length: state.forecastLen,
        piecesPerBundle: $('#fc-ppb').value,
        extraMainPieces: extraMain,
        extraTailPieces: extraTail,
        billets: readSubRows('fc-billet-rows')
      });

      const lenTxt = state.forecastLen === 'twelve' ? '12米' : '9米';
      if (res.status !== 'ok') {
        const isErr = res.status === 'error';
        renderReadoutHeader(panel, `预计包数（${state.grade} Φ${state.spec} ${lenTxt}）`, isErr ? '输入有误' : '待输入', isErr ? 'err' : 'idle');
        panel.append(el('div', '-- 包', 'hero-num'), el('p', isErr ? res.error : res.hint, `hero-sub ${isErr ? 'err' : ''}`));
        updateMobileStrip(`Φ${state.spec} ${lenTxt}`, '-- 包', isErr ? '核对输入' : '输入坯数', isErr ? 'warn' : 'idle');
        appendActions(panel, false);
        return;
      }

      const d = res.data;
      const headline = d.remainderPieces > 0
        ? `${C.formatInt(d.fullBundles)} 包 余 ${d.remainderPieces} 支`
        : `${C.formatInt(d.fullBundles)} 包`;
      renderReadoutHeader(panel, `预计生产包数（${d.grade} Φ${d.spec} ${d.mainLengthMeters}米）`, d.anyCustom ? '已调单坯支数' : '对照表标准', 'pass');
      panel.append(el('div', headline, 'hero-num'));
      panel.append(el('p', `折合 ${d.exactBundles} 包，预计主产理论重 ${d.mainProductTons} 吨`, 'hero-sub pass'));
      panel.append(buildBundleFillGauge(d.remainderPieces, d.piecesPerBundle, d.fullBundles));

      const rows = [
        ['主产总支数', d.extraMainPieces > 0 ? `${C.formatInt(d.totalMainPieces)} 支（含余支 ${d.extraMainPieces}）` : `${C.formatInt(d.totalMainPieces)} 支`],
        ['每包支数', `${d.piecesPerBundle} 支/包`],
        ['投入钢坯合计', `${C.formatInt(d.totalBillets)} 支（约 ${d.refBilletTons} 吨）`],
        ['主产成品重', `${d.mainProductKg} kg（${d.mainProductTons} 吨）`],
        ['参考理论成材率', `${d.refYieldPercent}%`]
      ];
      for (const g of d.groups) {
        rows.push([`${g.billetType} × ${C.formatInt(g.quantity)} 支`, `${C.formatInt(g.mainPieces)} 支（${g.exactBundles} 包）`]);
      }
      appendKV(panel, rows);

      const lines = [
        `排产预估（按钢坯算包数）：${d.grade} Φ${d.spec} ${d.mainLengthMeters}米（${C.slitLabel(d.spec)}，${d.piecesPerBundle} 支/包）`,
        ...d.groups.map(g => `${g.billetType} ${g.quantity} 支 × ${g.piecesPerBillet} 支/坯 = ${g.mainPieces} 支（${g.exactBundles} 包）`),
        ...(d.extraMainPieces > 0 ? [`已有冷床余支：${d.extraMainPieces} 支`] : []),
        `预计整包：${headline}（折合 ${d.exactBundles} 包），主产理论重 ${d.mainProductTons} 吨`,
        `参考坯重约 ${d.refBilletTons} 吨，参考理论成材率 ${d.refYieldPercent}%`
      ];

      if (d.tail) {
        const t = d.tail;
        const tailHead = t.remainderPieces > 0
          ? `${C.formatInt(t.fullBundles)} 包 余 ${t.remainderPieces} 支`
          : `${C.formatInt(t.fullBundles)} 包`;
        const tailNote = t.extraPieces > 0
          ? `（含余支 ${t.extraPieces} 支）`
          : (t.tailBilletCount < d.totalBillets ? `（其中 ${C.formatInt(t.tailBilletCount)} 支坯带尾钢）` : `（每坯 ${d.slits} 支）`);
        panel.append(el('h3', '尾钢附加（9 米）', 'readout-section-title'));
        panel.append(el('p', `附带 9 米 ${tailHead}（折合 ${t.exactBundles} 包）`, 'hero-sub pass'));
        appendKV(panel, [
          ['9 米总支数', `${C.formatInt(t.totalPieces)} 支${tailNote}`],
          ['9 米每包支数', `${t.piecesPerBundle} 支/包`],
          ['9 米成品重', `${t.productKg} kg（${t.productTons} 吨）`],
          ['含尾钢总成品重', `${d.totalProductKg} kg（${d.totalProductTons} 吨）`]
        ]);
        lines.push(`附带尾钢 9 米：${tailHead}（${t.totalPieces} 支，${t.productTons} 吨），含尾钢总重 ${d.totalProductTons} 吨`);
      }

      if (d.whatIf.length > 1) {
        panel.append(el('h3', `同批 ${C.formatInt(d.totalBillets)} 支坯：160 / 165 纯轧对照`, 'readout-section-title'));
        const list = el('div', undefined, 'compare-stack');
        for (const w of d.whatIf) {
          const card = el('div', undefined, 'compare-card');
          const ch = el('div', undefined, 'compare-card-head');
          const bTxt = w.remainderPieces > 0 ? `${C.formatInt(w.fullBundles)} 包 余 ${w.remainderPieces} 支` : `${C.formatInt(w.fullBundles)} 包`;
          ch.append(el('strong', `${w.billetType}（${w.piecesPerBillet}支/坯）`), el('span', bTxt, 'big'));
          card.append(ch, el('div', `折合 ${w.exactBundles} 包`, 'compare-card-sub'));
          list.append(card);
        }
        panel.append(list);
      }

      const shiftPrefix = state.shiftTag ? `[${state.shiftTag}] ` : '';
      latestSnapshot = {
        title: `预计包数 ${d.grade} Φ${d.spec} ${d.mainLengthMeters}米`,
        resultText: headline,
        lines,
        shareText: `${shiftPrefix}新棒材预计生产包数\n` + lines.join('\n')
      };
      updateMobileStrip(`Φ${d.spec} ${d.mainLengthMeters}m`, headline, `折合${d.exactBundles}包`, 'pass');
      appendActions(panel, true);
      panel.append(el('p', '按对照表理论定尺支数估算，未扣切头尾与中间废损耗。', 'readout-note'));
    } else {
      const res = C.estimateForTargetBundles({
        spec: state.spec,
        grade: state.grade,
        length: state.forecastLen,
        piecesPerBundle: $('#fc-ppb').value,
        targetBundles: $('#fc-target-bundles').value,
        extraMainPieces: extraMain
      });

      const lenTxt = state.forecastLen === 'twelve' ? '12米' : '9米';
      if (res.status !== 'ok') {
        const isErr = res.status === 'error';
        renderReadoutHeader(panel, `按包算需坯（${state.grade} Φ${state.spec} ${lenTxt}）`, isErr ? '输入有误' : '待输入', isErr ? 'err' : 'idle');
        panel.append(el('div', '-- 支坯', 'hero-num'), el('p', isErr ? res.error : res.hint, `hero-sub ${isErr ? 'err' : ''}`));
        updateMobileStrip(`Φ${state.spec} ${lenTxt}`, '-- 支坯', isErr ? '核对输入' : '输入包数', isErr ? 'warn' : 'idle');
        appendActions(panel, false);
        return;
      }

      const d = res.data;
      const headline = d.minBillets === d.maxBillets
        ? `需 ${C.formatInt(d.minBillets)} 支坯`
        : `需 ${C.formatInt(d.minBillets)}～${C.formatInt(d.maxBillets)} 支坯`;
      renderReadoutHeader(panel, `按 ${C.formatInt(d.targetBundles)} 包反算需坯（${d.grade} Φ${d.spec} ${d.mainLengthMeters}米）`, '160 / 165 对比', 'pass');
      panel.append(el('div', headline, 'hero-num'));
      panel.append(el('p', `目标总支数 ${C.formatInt(d.targetMainPieces)} 支，成品理论重 ${d.targetProductTons} 吨`, 'hero-sub pass'));

      const rows = [
        ['目标包数', `${C.formatInt(d.targetBundles)} 包（${d.piecesPerBundle} 支/包）`],
        ...(d.extraMainPieces > 0 ? [['扣减已有余支', `净需轧 ${C.formatInt(d.neededNewPieces)} 支`]] : []),
        ['目标理论重', `${d.targetProductKg} kg（${d.targetProductTons} 吨）`]
      ];
      appendKV(panel, rows);

      panel.append(el('h3', '各钢坯类型所需支数对比', 'readout-section-title'));
      const list = el('div', undefined, 'compare-stack');
      const lines = [
        `按包算坯：${d.grade} Φ${d.spec} ${d.mainLengthMeters}米，目标 ${d.targetBundles} 包（共 ${d.targetMainPieces} 支，${d.targetProductTons} 吨）`,
        ...(d.extraMainPieces > 0 ? [`已扣冷床余支 ${d.extraMainPieces} 支，净需 ${d.neededNewPieces} 支`] : [])
      ];

      for (const o of d.options) {
        const card = el('div', undefined, 'compare-card');
        const ch = el('div', undefined, 'compare-card-head');
        ch.append(el('strong', `${o.billetType}（${o.piecesPerBillet} 支/坯）`), el('span', `${C.formatInt(o.billetsNeeded)} 支`, 'big'));
        let sub = `精确 ${o.exactBillets} 支，实出 ${C.formatInt(o.producedBundles)} 包${o.remainderPieces ? `余 ${o.remainderPieces} 支` : '（刚好整包）'}，约用坯 ${o.refBilletTons} 吨`;
        if (o.tailPieces > 0) sub += `；附带 9 米 ${C.formatInt(o.tailPieces)} 支（约 ${o.tailExactBundles} 包）`;
        card.append(ch, el('div', sub, 'compare-card-sub'));
        list.append(card);
        lines.push(`${o.billetType}：需 ${o.billetsNeeded} 支（${sub}）`);
      }
      panel.append(list);

      const shiftPrefix = state.shiftTag ? `[${state.shiftTag}] ` : '';
      latestSnapshot = {
        title: `按包算坯 ${d.grade} Φ${d.spec} ${d.targetBundles}包`,
        resultText: headline,
        lines,
        shareText: `${shiftPrefix}新棒材按包算需坯\n` + lines.join('\n')
      };
      updateMobileStrip(`Φ${d.spec} ${d.targetBundles}包`, headline, '160/165对比', 'pass');
      appendActions(panel, true);
      panel.append(el('p', '所需钢坯支数向上取整以确保满足目标包数。', 'readout-note'));
    }
  }

  function renderSingleReadout(panel) {
    if (state.singleMode === 'calc') {
      const res = C.calculateSingleBillet({
        spec: state.spec,
        grade: state.grade,
        billetWeight: $('#sg-weight').value,
        ninePieces: $('#sg-nine').value,
        twelvePieces: $('#sg-twelve').value
      });

      if (res.status !== 'ok') {
        const isErr = res.status === 'error';
        renderReadoutHeader(panel, `单坯成材率（${state.grade} Φ${state.spec}）`, isErr ? '输入有误' : '待输入', isErr ? 'err' : 'idle');
        panel.append(el('div', '--%', 'hero-num'), el('p', isErr ? res.error : res.hint, `hero-sub ${isErr ? 'err' : ''}`));
        updateMobileStrip(`单坯 Φ${state.spec}`, '--%', isErr ? '核对输入' : '点预设快填', isErr ? 'warn' : 'idle');
        appendActions(panel, false);
        return;
      }

      const d = res.data;
      const sign = Number(d.deltaPercent) >= 0 ? '+' : '';
      renderReadoutHeader(panel, `单坯理论成材率（${d.grade} Φ${d.spec}）`, d.reached ? '达标' : '低于考核目标', d.reached ? 'pass' : 'warn');
      panel.append(el('div', `${d.yieldPercent}%`, 'hero-num'));
      panel.append(el('p', `对比 ${d.grade} 目标 ${d.targetPercent}%：${sign}${d.deltaPercent}%`, `hero-sub ${d.reached ? 'pass' : 'warn'}`));
      panel.append(buildYieldGauge(d.yieldValue, d.targetNum, `单坯 ${d.yieldPercent}%`));

      const rows = [
        ['成品理论总重', `${d.productKg} kg`],
        ['单根钢坯重量', `${d.billetKg} kg`],
        [`9 米 × ${d.ninePieces} 支`, `${d.nineKg} kg`],
        [`12 米 × ${d.twelvePieces} 支`, `${d.twelveKg} kg`],
        ['总成品长度', `${d.totalMeters} 米（单线约 ${d.perStrandMeters} 米）`]
      ];
      appendKV(panel, rows);

      const lines = [
        `单坯核算：${d.grade} Φ${d.spec}（${C.slitLabel(d.spec)}）`,
        `单坯重量：${d.billetKg} kg`,
        `产出支数：9米 ${d.ninePieces} 支 ＋ 12米 ${d.twelvePieces} 支（共 ${d.totalMeters} 米，单线 ${d.perStrandMeters} 米）`,
        `成品重：${d.productKg} kg，理论成材率 ${d.yieldPercent}%（目标 ${d.targetPercent}%）`
      ];
      latestSnapshot = {
        title: `单坯核算 ${d.grade} Φ${d.spec}`,
        resultText: `${d.yieldPercent}%`,
        lines,
        shareText: lines.join('\n')
      };
      updateMobileStrip(`单坯 Φ${d.spec}`, `${d.yieldPercent}%`, d.reached ? '达标' : `${sign}${d.deltaPercent}%`, d.reached ? 'pass' : 'warn');
      appendActions(panel, true);
    } else {
      const res = C.planBilletPieces({
        spec: state.spec,
        length: state.planLen,
        billetWeight: $('#pl-weight').value,
        targetPercent: $('#pl-target').value,
        maxMainPieces: $('#pl-max-main').value,
        maxLengthMeters: $('#pl-max-len').value
      });

      if (res.status !== 'ok') {
        const isErr = res.status === 'error';
        renderReadoutHeader(panel, `单坯支数规划（Φ${state.spec}）`, isErr ? '输入有误' : '待输入', isErr ? 'err' : 'idle');
        panel.append(el('div', '-- 支', 'hero-num'), el('p', isErr ? res.error : res.hint, `hero-sub ${isErr ? 'err' : ''}`));
        updateMobileStrip(`配支 Φ${state.spec}`, '--', isErr ? '核对输入' : '点预设快填', isErr ? 'warn' : 'idle');
        appendActions(panel, false);
        return;
      }

      const d = res.data;
      const planStr = p => `9米 ${p.ninePieces} 支 ＋ 12米 ${p.twelvePieces} 支`;
      renderReadoutHeader(panel, `达标配支方案（Φ${d.spec} 主产${d.mainLengthMeters}米）`, `参考 ${d.targetPercent}%`, 'pass');
      panel.append(el('div', `${d.required.yieldPercent}%`, 'hero-num'));
      panel.append(el('p', `达标方案：${planStr(d.required)}`, 'hero-sub pass'));

      const rows = [
        ['单坯重量', `${d.billetKg} kg`],
        ['达标所需总长', `${d.required.totalMeters} 米（单线 ${d.required.perStrandMeters} 米）`],
        ['达标成品理论重', `${d.required.productKg} kg`],
        [`全做 ${d.mainLengthMeters} 米`, `至少 ${d.pureMain.mainPieces} 支（${d.pureMain.yieldPercent}%）`]
      ];
      appendKV(panel, rows);

      const lines = [
        `配支规划：Φ${d.spec}（${C.slitLabel(d.spec)}），坯重 ${d.billetKg} kg，主产 ${d.mainLengthMeters} 米，参考值 ${d.targetPercent}%`,
        `达标方案：${planStr(d.required)}，理论成材率 ${d.required.yieldPercent}%，总长 ${d.required.totalMeters} 米（单线 ${d.required.perStrandMeters} 米）`,
        `全做 ${d.mainLengthMeters} 米：至少 ${d.pureMain.mainPieces} 支`
      ];

      if (d.maximum) {
        panel.append(el('h3', '可切长度内的最高方案', 'readout-section-title'));
        const okTxt = d.reachesTarget ? '所填可切总长度内可达成参考成材率' : '所填可切总长度内无法达成参考成材率';
        panel.append(el('p', okTxt, `hero-sub ${d.reachesTarget ? 'pass' : 'warn'}`));
        appendKV(panel, [
          ['最高组合', planStr(d.maximum)],
          ['最高理论成材率', `${d.maximum.yieldPercent}%`],
          ['对应总长', `${d.maximum.totalMeters} 米（单线 ${d.maximum.perStrandMeters} 米）`]
        ]);
        lines.push(`限长最高方案：${planStr(d.maximum)}（${d.maximum.yieldPercent}%），${okTxt}`);
      }

      if (d.recutToNine) {
        const txt = `若把 12 米全改裁 9 米：共 ${d.recutToNine.ninePieces} 支，成材率 ${d.recutToNine.yieldPercent}%。`;
        panel.append(el('p', txt, 'readout-note'));
        lines.push(txt);
      }

      latestSnapshot = {
        title: `配支规划 Φ${d.spec} 主产${d.mainLengthMeters}米`,
        resultText: `${d.required.yieldPercent}%`,
        lines,
        shareText: lines.join('\n')
      };
      updateMobileStrip(`配支 Φ${d.spec}`, planStr(d.required), `${d.required.yieldPercent}%`, 'pass');
      appendActions(panel, true);
    }
  }

  // ---- REFERENCE TABLE DRAWER ----
  function renderRefTables() {
    $('#ref-scope-cur-btn').textContent = `仅看 Φ${state.spec}`;
    for (const b of $$('[data-reftab]')) b.setAttribute('aria-pressed', String(b.dataset.reftab === state.refTab));
    $('#ref-tab-billets').hidden = state.refTab !== 'billets';
    $('#ref-tab-standards').hidden = state.refTab !== 'standards';

    if (state.refTab === 'billets') {
      for (const b of $$('[data-ref-scope]')) b.setAttribute('aria-pressed', String(b.dataset.refScope === state.refScope));
      for (const b of $$('[data-ref-len]')) b.setAttribute('aria-pressed', String(b.dataset.refLen === state.refLen));
      for (const b of $$('[data-ref-grade]')) b.setAttribute('aria-pressed', String(b.dataset.refGrade === state.refGrade));

      const tbody = $('#ref-billet-tbody');
      tbody.replaceChildren();
      const activeGroup = C.gradeToRefGroup(state.grade);

      const filtered = C.BILLET_REFERENCE_ROWS.filter(r => {
        if (state.refScope === 'current' && r.spec !== state.spec) return false;
        if (state.refLen !== 'all' && r.length !== state.refLen) return false;
        if (state.refGrade !== 'all' && r.gradeGroup !== state.refGrade) return false;
        return true;
      });

      for (const r of filtered) {
        const tr = el('tr');
        if (r.spec === state.spec && r.gradeGroup === activeGroup && r.length === state.forecastLen) {
          tr.className = 'hl';
        }
        const ppb = C.PIECES_PER_BUNDLE[r.spec][r.length];
        const cells = [
          `Φ${r.spec}`,
          `${r.lengthMeters}米`,
          r.gradeGroup,
          r.billetType,
          `${r.billetLen}m`,
          `${r.refBilletKgApprox}kg`,
          `${r.pieces}支`,
          r.tailNinePieces > 0 ? `${r.tailNinePieces}支` : '—',
          `${(r.pieces / ppb).toFixed(2)}包`,
          `${r.totalLen}m`,
          `${r.yieldPercent}%`
        ];
        for (const text of cells) tr.append(el('td', text));
        const tdAct = el('td');
        const applyBtn = el('button', '带入估算', 'apply-row-btn');
        applyBtn.type = 'button';
        applyBtn.addEventListener('click', () => {
          const targetGrade = r.gradeGroup === 'T63' ? 'T63' : (state.grade === '500E' ? '500E' : '4E');
          state.grade = targetGrade;
          state.spec = r.spec;
          state.targetCustom = false;
          state.forecastMode = 'fromBillets';
          state.forecastLen = r.length;
          state.fcPpbCustom = false;
          $('#shift-target').value = C.TARGET_YIELD_BY_GRADE[state.grade][state.spec];
          $('#shift-target-reset').hidden = true;
          for (const b of $$('.grade-btn')) b.setAttribute('aria-pressed', String(b.dataset.grade === state.grade));
          for (const b of $$('.spec-btn')) b.setAttribute('aria-pressed', String(b.dataset.spec === state.spec));
          $('#fc-billet-rows').replaceChildren();
          const newRow = addFcBilletRow(false, r.billetType);
          refreshAllSpecLinkedUI();
          setMode('forecast');
          closeDrawer('ref-drawer');
          $('[data-f="quantity"]', newRow).focus();
        });
        tdAct.append(applyBtn);
        tr.append(tdAct);
        tbody.append(tr);
      }
    } else {
      const tbody = $('#ref-std-tbody');
      tbody.replaceChildren();
      for (const s of C.SPECS) {
        const tr = el('tr', undefined, s === state.spec ? 'hl' : '');
        const w = C.WEIGHTS_KG[s];
        const p = C.PIECES_PER_BUNDLE[s];
        const u = (C.UNIT_WEIGHT_G_PER_M[s] / 1000).toFixed(3);
        const cells = [
          `Φ${s}`,
          C.slitLabel(s),
          u,
          `${w.nine}kg`,
          `${p.nine}支`,
          `${w.twelve}kg`,
          `${p.twelve}支`,
          `${C.TARGET_YIELD_BY_GRADE['4E'][s]}%`,
          `${C.TARGET_YIELD_BY_GRADE['500E'][s]}%`,
          `${C.TARGET_YIELD_BY_GRADE['T63'][s]}%`
        ];
        for (const text of cells) tr.append(el('td', text));
        tbody.append(tr);
      }
    }
  }

  // ---- LEDGER DRAWER ----
  function renderLedgerDrawer() {
    const items = readLedger();
    const list = $('#ledger-list');
    $('#clear-ledger-btn').hidden = items.length === 0;
    list.replaceChildren();

    if (!items.length) {
      list.append(el('div', '暂未保存班次记录。在任意核算结果面板点击「保存至台账」即可归档。', 'panel panel-sub'));
      return;
    }

    for (const item of items) {
      const card = el('article', undefined, 'ledger-item');
      const head = el('div', undefined, 'ledger-item-head');
      const left = el('div');
      const title = el('div', undefined, 'ledger-title');
      if (item.shiftTag) title.append(el('span', item.shiftTag, 'ledger-tag'));
      title.append(document.createTextNode(item.title));
      const time = el('span', new Date(item.time).toLocaleString('zh-CN', { hour12: false }), 'ledger-time');
      left.append(title, time);
      head.append(left, el('strong', item.result, 'ledger-res'));

      const body = el('div', undefined, 'ledger-body');
      const ul = el('ul');
      for (const line of item.lines) ul.append(el('li', line));

      const acts = el('div', undefined, 'ledger-actions');
      const copyBtn = el('button', '复制交班单', 'btn-outline');
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', () => copyText(item.shareText || item.lines.join('\n'), copyBtn, '复制交班单'));
      const delBtn = el('button', '删除', 'btn-outline danger');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        writeLedger(readLedger().filter(r => r.id !== item.id));
        renderLedgerDrawer();
      });
      acts.append(copyBtn, delBtn);
      body.append(ul, acts);

      card.append(head, body);
      list.append(card);
    }
  }

  function openDrawer(id) {
    $(`#${id}`).hidden = false;
    document.body.style.overflow = 'hidden';
    if (id === 'ref-drawer') renderRefTables();
    if (id === 'ledger-drawer') renderLedgerDrawer();
  }

  function closeDrawer(id) {
    $(`#${id}`).hidden = true;
    document.body.style.overflow = '';
  }

  // ---- WIRE EVENTS ----
  function initEvents() {
    for (const tab of $$('.mode-tab')) {
      tab.addEventListener('click', () => setMode(tab.dataset.mode));
    }

    // Mobile live strip jump
    $('#mls-jump').addEventListener('click', () => {
      const r = $('#live-readout');
      r.scrollIntoView({ behavior: 'smooth', block: 'start' });
      r.focus({ preventScroll: true });
    });

    // Stepper buttons
    for (const btn of $$('[data-step]')) {
      btn.addEventListener('click', () => {
        const inp = $(`#${btn.dataset.step}`);
        const delta = Number(btn.dataset.delta);
        const cur = /^\d+$/.test(inp.value.trim()) ? Number(inp.value.trim()) : 0;
        const next = Math.max(0, cur + delta);
        inp.value = next === 0 ? '' : String(next);
        computeAndRender();
      });
    }

    // Shift inputs
    $('#shift-nine').addEventListener('input', computeAndRender);
    $('#shift-twelve').addEventListener('input', computeAndRender);
    $('#shift-target').addEventListener('input', () => {
      const std = C.TARGET_YIELD_BY_GRADE[state.grade][state.spec];
      state.targetCustom = $('#shift-target').value.trim() !== std;
      $('#shift-target-reset').hidden = !state.targetCustom;
      computeAndRender();
    });
    $('#shift-target-reset').addEventListener('click', () => {
      state.targetCustom = false;
      $('#shift-target').value = C.TARGET_YIELD_BY_GRADE[state.grade][state.spec];
      $('#shift-target-reset').hidden = true;
      computeAndRender();
    });
    $('#add-shift-billet').addEventListener('click', () => addShiftBilletRow(true));
    $('#add-shift-custom').addEventListener('click', () => addShiftCustomRow(true));
    $('#add-shift-through').addEventListener('click', () => addShiftThroughRow(true));

    // Forecast events
    for (const btn of $$('[data-fmode]')) {
      btn.addEventListener('click', () => {
        state.forecastMode = btn.dataset.fmode;
        updateForecastControls();
        computeAndRender();
      });
    }
    for (const btn of $$('[data-flen]')) {
      btn.addEventListener('click', () => {
        state.forecastLen = btn.dataset.flen;
        state.fcPpbCustom = false;
        updateForecastControls();
        computeAndRender();
      });
    }
    $('#fc-ppb').addEventListener('input', () => {
      const std = String(C.PIECES_PER_BUNDLE[state.spec][state.forecastLen]);
      state.fcPpbCustom = $('#fc-ppb').value.trim() !== std;
      $('#fc-ppb-reset').hidden = !state.fcPpbCustom;
      for (const row of $$('#fc-billet-rows .sub-row')) updateFcRowMeta(row);
      computeAndRender();
    });
    $('#fc-ppb-reset').addEventListener('click', () => {
      state.fcPpbCustom = false;
      $('#fc-ppb').value = String(C.PIECES_PER_BUNDLE[state.spec][state.forecastLen]);
      $('#fc-ppb-reset').hidden = true;
      for (const row of $$('#fc-billet-rows .sub-row')) updateFcRowMeta(row);
      computeAndRender();
    });
    $('#add-fc-billet').addEventListener('click', () => addFcBilletRow(true));
    $('#fc-target-bundles').addEventListener('input', computeAndRender);
    for (const btn of $$('[data-quick-bundles]')) {
      btn.addEventListener('click', () => {
        $('#fc-target-bundles').value = btn.dataset.quickBundles;
        computeAndRender();
      });
    }
    $('#fc-extra-main').addEventListener('input', () => { updateFcExtraBadge(); computeAndRender(); });
    $('#fc-extra-tail').addEventListener('input', () => { updateFcExtraBadge(); computeAndRender(); });

    // Single & Plan events
    for (const btn of $$('[data-smode]')) {
      btn.addEventListener('click', () => {
        state.singleMode = btn.dataset.smode;
        updateSingleModeUI();
        computeAndRender();
      });
    }
    for (const btn of $$('[data-plen]')) {
      btn.addEventListener('click', () => {
        state.planLen = btn.dataset.plen;
        for (const b of $$('[data-plen]')) b.setAttribute('aria-pressed', String(b.dataset.plen === state.planLen));
        computeAndRender();
      });
    }
    for (const id of ['sg-weight', 'sg-nine', 'sg-twelve', 'pl-weight', 'pl-target', 'pl-max-main', 'pl-max-len']) {
      $(`#${id}`).addEventListener('input', computeAndRender);
    }

    // Drawers
    $('#open-ref-btn').addEventListener('click', () => openDrawer('ref-drawer'));
    $('#open-ledger-btn').addEventListener('click', () => openDrawer('ledger-drawer'));
    for (const btn of $$('[data-close-drawer]')) {
      btn.addEventListener('click', () => closeDrawer(btn.dataset.closeDrawer));
    }
    for (const bd of $$('.drawer-backdrop')) {
      bd.addEventListener('click', e => { if (e.target === bd) closeDrawer(bd.id); });
    }
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (!$('#ref-drawer').hidden) closeDrawer('ref-drawer');
        if (!$('#ledger-drawer').hidden) closeDrawer('ledger-drawer');
      }
    });

    for (const btn of $$('[data-reftab]')) {
      btn.addEventListener('click', () => { state.refTab = btn.dataset.reftab; renderRefTables(); });
    }
    for (const btn of $$('[data-ref-scope]')) {
      btn.addEventListener('click', () => { state.refScope = btn.dataset.refScope; renderRefTables(); });
    }
    for (const btn of $$('[data-ref-len]')) {
      btn.addEventListener('click', () => { state.refLen = btn.dataset.refLen; renderRefTables(); });
    }
    for (const btn of $$('[data-ref-grade]')) {
      btn.addEventListener('click', () => { state.refGrade = btn.dataset.refGrade; renderRefTables(); });
    }

    $('#clear-ledger-btn').addEventListener('click', () => {
      if (!window.confirm('清空当前设备里的全部班次台账记录？')) return;
      writeLedger([]);
      renderLedgerDrawer();
    });

    // iOS install tip & offline SW
    const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const banner = $('#install-banner');
    if (isIOS && !isStandalone && banner) {
      try {
        if (localStorage.getItem('steel_studio_tip_closed') !== '1') banner.hidden = false;
      } catch {
        banner.hidden = false;
      }
      $('#close-install-banner').addEventListener('click', () => {
        banner.hidden = true;
        try { localStorage.setItem('steel_studio_tip_closed', '1'); } catch {}
      });
    }

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      });
    }
  }

  // Boot
  buildControlDeck();
  $('#shift-target').value = C.TARGET_YIELD_BY_GRADE[state.grade][state.spec];
  addShiftBilletRow(false);
  addFcBilletRow(false);
  updateLedgerBadge();
  initEvents();
  refreshAllSpecLinkedUI();
})();
