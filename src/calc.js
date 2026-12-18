(function (global) {
  'use strict';

  const WEIGHTS_KG = Object.freeze({
    '12': Object.freeze({ nine: 2597, twelve: 2344 }),
    '14': Object.freeze({ nine: 2603, twelve: 2468 }),
    '16': Object.freeze({ nine: 2560, twelve: 2465 }),
    '18': Object.freeze({ nine: 2520, twelve: 2400 }),
    '20': Object.freeze({ nine: 2556, twelve: 2519 }),
    '22': Object.freeze({ nine: 2575, twelve: 2146 }),
    '25': Object.freeze({ nine: 2564, twelve: 2541 }),
    '28': Object.freeze({ nine: 2565, twelve: 2434 }),
    '32': Object.freeze({ nine: 2556, twelve: 2499 })
  });

  const UNIT_WEIGHT_G_PER_M = Object.freeze({
    '12': 888, '14': 1210, '16': 1580,
    '18': 2000, '20': 2470, '22': 2980,
    '25': 3850, '28': 4830, '32': 6310
  });

  const PIECES_PER_BUNDLE = Object.freeze({
    '12': Object.freeze({ nine: 325, twelve: 220 }),
    '14': Object.freeze({ nine: 239, twelve: 170 }),
    '16': Object.freeze({ nine: 180, twelve: 130 }),
    '18': Object.freeze({ nine: 140, twelve: 100 }),
    '20': Object.freeze({ nine: 115, twelve: 85 }),
    '22': Object.freeze({ nine: 96,  twelve: 60 }),
    '25': Object.freeze({ nine: 74,  twelve: 55 }),
    '28': Object.freeze({ nine: 59,  twelve: 42 }),
    '32': Object.freeze({ nine: 45,  twelve: 33 })
  });

  const SLIT_LINES = Object.freeze({
    '12': 5, '14': 4, '16': 3, '18': 3,
    '20': 2, '22': 2, '25': 2, '28': 1, '32': 1
  });

  const SPECS = Object.freeze(Object.keys(WEIGHTS_KG));
  const STEEL_GRADES = Object.freeze(['4E', '500E', 'T63']);

  const TARGET_YIELD_BY_GRADE = Object.freeze({
    '4E': Object.freeze({
      '12': '102.42', '14': '101.86', '16': '101.86',
      '18': '101.86', '20': '101.86', '22': '100.82',
      '25': '100.84', '28': '100.82', '32': '100.81'
    }),
    '500E': Object.freeze({
      '12': '102.32', '14': '101.76', '16': '101.76',
      '18': '101.76', '20': '101.76', '22': '100.72',
      '25': '100.74', '28': '100.72', '32': '100.50'
    }),
    'T63': Object.freeze({
      '12': '100.50', '14': '100.00', '16': '100.00',
      '18': '100.00', '20': '100.00', '22': '99.70',
      '25': '99.70',  '28': '99.70',  '32': '99.70'
    })
  });

  // 《新棒材各规格钢坯、坯料、定尺、理论成材率对照表（暂定）》全部 90 行
  // [规格, 定尺, 钢种组, 钢坯, 坯长(m), 单坯支数, 尾钢附加(m), 单线总长(m), 理论成材率(%)]
  const RAW_BILLET_ROWS = [
    ['12', 'nine',   'T63',   '一区160', '11.92', 300, 0, 540, '102.181'],
    ['12', 'twelve', 'T63',   '一区160', '11.92', 225, 0, 540, '102.181'],
    ['12', 'nine',   'T63',   '一区165', '11.95', 325, 0, 585, '102.273'],
    ['12', 'twelve', 'T63',   '一区165', '12',    245, 0, 588, '102.370'],
    ['12', 'nine',   '4E/5E', '一区160', '11.86', 300, 0, 540, '102.698'],
    ['12', 'twelve', '4E/5E', '一区160', '11.86', 225, 0, 540, '102.698'],
    ['12', 'nine',   '4E/5E', '二区160', '11.82', 300, 0, 540, '102.735'],
    ['12', 'twelve', '4E/5E', '二区160', '11.82', 225, 0, 540, '102.735'],
    ['12', 'nine',   '4E/5E', '一区165', '11.87', 325, 0, 585, '102.963'],
    ['12', 'twelve', '4E/5E', '一区165', '11.91', 245, 0, 588, '103.143'],

    ['14', 'nine',   'T63',   '一区160', '12.02', 220, 0, 495, '101.255'],
    ['14', 'twelve', 'T63',   '一区160', '11.94', 164, 0, 492, '101.316'],
    ['14', 'nine',   'T63',   '一区165', '11.95', 236, 0, 531, '101.196'],
    ['14', 'twelve', 'T63',   '一区165', '11.87', 176, 0, 528, '101.303'],
    ['14', 'nine',   '4E/5E', '一区160', '11.93', 220, 0, 495, '102.019'],
    ['14', 'twelve', '4E/5E', '一区160', '11.86', 164, 0, 492, '101.999'],
    ['14', 'nine',   '4E/5E', '二区160', '11.89', 220, 0, 495, '102.053'],
    ['14', 'twelve', '4E/5E', '二区160', '11.82', 164, 0, 492, '102.035'],
    ['14', 'nine',   '4E/5E', '一区165', '11.85', 236, 0, 531, '102.050'],
    ['14', 'twelve', '4E/5E', '一区165', '11.98', 176, 9, 537, '102.083'],

    ['16', 'nine',   'T63',   '一区160', '11.99', 168, 0, 504, '101.219'],
    ['16', 'twelve', 'T63',   '一区160', '11.99', 126, 0, 504, '101.219'],
    ['16', 'nine',   'T63',   '一区165', '11.9',  180, 0, 540, '101.209'],
    ['16', 'twelve', 'T63',   '一区165', '11.9',  135, 0, 540, '101.209'],
    ['16', 'nine',   '4E/5E', '一区160', '11.88', 168, 0, 504, '102.156'],
    ['16', 'twelve', '4E/5E', '一区160', '11.88', 126, 0, 504, '102.156'],
    ['16', 'nine',   '4E/5E', '二区160', '11.84', 168, 0, 504, '102.192'],
    ['16', 'twelve', '4E/5E', '二区160', '11.84', 126, 0, 504, '102.192'],
    ['16', 'nine',   '4E/5E', '一区165', '12',    183, 0, 549, '102.038'],
    ['16', 'twelve', '4E/5E', '一区165', '12',    135, 9, 549, '102.038'],

    ['18', 'nine',   'T63',   '一区160', '11.94', 132, 0, 396, '101.091'],
    ['18', 'twelve', 'T63',   '一区160', '11.94', 99,  0, 396, '101.091'],
    ['18', 'nine',   'T63',   '一区165', '12.00', 144, 0, 432, '101.636'],
    ['18', 'twelve', 'T63',   '一区165', '12.00', 108, 0, 432, '101.636'],
    ['18', 'nine',   '4E/5E', '一区160', '11.81', 132, 0, 396, '102.204'],
    ['18', 'twelve', '4E/5E', '一区160', '11.81', 99,  0, 396, '102.204'],
    ['18', 'nine',   '4E/5E', '二区160', '11.78', 132, 0, 396, '102.155'],
    ['18', 'twelve', '4E/5E', '二区160', '11.78', 99,  0, 396, '102.155'],
    ['18', 'nine',   '4E/5E', '一区165', '11.96', 144, 0, 432, '101.975'],
    ['18', 'twelve', '4E/5E', '一区165', '11.96', 108, 0, 432, '101.975'],

    ['20', 'nine',   'T63',   '一区160', '11.84', 106, 0, 477, '101.103'],
    ['20', 'twelve', 'T63',   '一区160', '11.89', 80,  0, 480, '101.311'],
    ['20', 'nine',   'T63',   '一区165', '12',    116, 0, 522, '101.113'],
    ['20', 'twelve', 'T63',   '一区165', '12',    86,  9, 525, '101.694'],
    ['20', 'nine',   '4E/5E', '一区160', '11.94', 108, 0, 486, '102.148'],
    ['20', 'twelve', '4E/5E', '一区160', '11.81', 80,  0, 480, '101.997'],
    ['20', 'nine',   '4E/5E', '二区160', '11.9',  108, 0, 486, '102.182'],
    ['20', 'twelve', '4E/5E', '二区160', '11.98', 80,  9, 489, '102.126'],
    ['20', 'nine',   '4E/5E', '一区165', '11.90', 116, 0, 522, '101.963'],
    ['20', 'twelve', '4E/5E', '一区165', '11.97', 86,  9, 525, '101.949'],

    ['22', 'nine',   'T63',   '一区160', '11.95', 88,  0, 396, '100.333'],
    ['22', 'twelve', 'T63',   '一区160', '11.95', 66,  0, 396, '100.333'],
    ['22', 'nine',   'T63',   '一区165', '11.81', 94,  0, 423, '100.445'],
    ['22', 'twelve', 'T63',   '一区165', '11.98', 70,  9, 429, '100.424'],
    ['22', 'nine',   '4E/5E', '一区160', '11.86', 88,  0, 396, '101.095'],
    ['22', 'twelve', '4E/5E', '一区160', '11.86', 66,  0, 396, '101.095'],
    ['22', 'nine',   '4E/5E', '二区160', '11.82', 88,  0, 396, '101.131'],
    ['22', 'twelve', '4E/5E', '二区160', '11.82', 66,  0, 396, '101.131'],
    ['22', 'nine',   '4E/5E', '一区165', '11.98', 96,  0, 432, '101.127'],
    ['22', 'twelve', '4E/5E', '一区165', '11.98', 72,  0, 432, '101.127'],

    ['25', 'nine',   'T63',   '一区160', '11.94', 68,  0, 306, '100.249'],
    ['25', 'twelve', 'T63',   '一区160', '11.71', 50,  0, 300, '100.214'],
    ['25', 'nine',   'T63',   '一区165', '12',    74,  0, 333, '100.542'],
    ['25', 'twelve', 'T63',   '一区165', '12',    54,  9, 333, '100.542'],
    ['25', 'nine',   '4E/5E', '一区160', '11.86', 68,  0, 306, '100.925'],
    ['25', 'twelve', '4E/5E', '一区160', '11.94', 50,  9, 309, '101.232'],
    ['25', 'nine',   '4E/5E', '二区160', '11.82', 68,  0, 306, '100.961'],
    ['25', 'twelve', '4E/5E', '二区160', '12.03', 52,  0, 312, '101.143'],
    ['25', 'nine',   '4E/5E', '一区165', '11.94', 74,  0, 333, '101.047'],
    ['25', 'twelve', '4E/5E', '一区165', '11.94', 54,  9, 333, '101.047'],

    ['28', 'nine',   'T63',   '一区160', '11.89', 54,  0, 486, '100.293'],
    ['28', 'twelve', 'T63',   '一区160', '12.02', 41,  0, 492, '100.434'],
    ['28', 'nine',   'T63',   '一区165', '12.00', 59,  0, 531, '100.566'],
    ['28', 'twelve', 'T63',   '一区165', '11.93', 44,  0, 528, '100.585'],
    ['28', 'nine',   '4E/5E', '一区160', '12.01', 55,  0, 495, '101.130'],
    ['28', 'twelve', '4E/5E', '一区160', '11.93', 41,  0, 492, '101.191'],
    ['28', 'nine',   '4E/5E', '二区160', '11.98', 55,  0, 495, '101.077'],
    ['28', 'twelve', '4E/5E', '二区160', '11.89', 41,  0, 492, '101.225'],
    ['28', 'nine',   '4E/5E', '一区165', '11.94', 59,  0, 531, '101.072'],
    ['28', 'twelve', '4E/5E', '一区165', '11.87', 44,  0, 528, '101.093'],

    ['32', 'nine',   'T63',   '一区160', '11.8',  41,  0, 369, '100.240'],
    ['32', 'twelve', 'T63',   '一区160', '11.89', 31,  0, 372, '100.290'],
    ['32', 'nine',   'T63',   '一区165', '11.98', 45,  0, 405, '100.370'],
    ['32', 'twelve', 'T63',   '一区165', '11.98', 33,  9, 405, '100.370'],
    ['32', 'nine',   '4E/5E', '一区160', '11.97', 42,  0, 378, '101.230'],
    ['32', 'twelve', '4E/5E', '一区160', '11.79', 31,  0, 372, '101.140'],
    ['32', 'nine',   '4E/5E', '二区160', '11.95', 42,  0, 378, '101.091'],
    ['32', 'twelve', '4E/5E', '二区160', '12.03', 31,  9, 381, '101.215'],
    ['32', 'nine',   '4E/5E', '一区165', '11.91', 45,  0, 405, '100.964'],
    ['32', 'twelve', '4E/5E', '一区165', '12.00', 34,  0, 408, '100.949']
  ];

  const BILLET_REFERENCE_ROWS = Object.freeze(RAW_BILLET_ROWS.map(row => {
    const [spec, length, gradeGroup, billetType, billetLen, pieces, tailNineMeters, totalLen, yieldPercent] = row;
    const lengthMeters = length === 'twelve' ? 12 : 9;
    const slits = SLIT_LINES[spec];
    const tailNinePieces = tailNineMeters === 9 ? slits : 0;
    const unitGrams = UNIT_WEIGHT_G_PER_M[spec];
    const refProdGrams = (pieces * lengthMeters + tailNinePieces * 9) * unitGrams;
    const refBilletGrams = Math.round(refProdGrams / (Number(yieldPercent) / 100));
    return Object.freeze({
      spec,
      length,
      lengthMeters,
      gradeGroup,
      billetType,
      billetLen,
      pieces,
      tailNineMeters,
      tailNinePieces,
      totalLen,
      yieldPercent,
      slits,
      refProdGrams,
      refBilletGrams,
      refBilletKgApprox: Math.round(refBilletGrams / 1000)
    });
  }));

  function gradeToRefGroup(grade) {
    return String(grade) === 'T63' ? 'T63' : '4E/5E';
  }

  function getBilletOptions(spec, grade, length) {
    const group = gradeToRefGroup(grade);
    return BILLET_REFERENCE_ROWS.filter(r => r.spec === String(spec) && r.gradeGroup === group && r.length === String(length));
  }

  function getBilletReference(spec, grade, length, billetType) {
    const group = gradeToRefGroup(grade);
    return BILLET_REFERENCE_ROWS.find(r =>
      r.spec === String(spec) &&
      r.gradeGroup === group &&
      r.length === String(length) &&
      r.billetType === String(billetType)
    ) || null;
  }

  function getBilletPresetsForSpec(spec, grade) {
    const group = gradeToRefGroup(grade);
    return BILLET_REFERENCE_ROWS.filter(r => r.spec === String(spec) && r.gradeGroup === group);
  }

  function slitLabel(spec) {
    const n = SLIT_LINES[String(spec)];
    return n === 1 ? '单线' : `${n}切分`;
  }

  function parseIntField(value, label, allowZero) {
    const raw = String(value == null ? '' : value).trim();
    if (allowZero && raw === '') return 0;
    if (!/^\d+$/.test(raw)) {
      throw new Error(`${label}请填写${allowZero ? '非负' : '正'}整数`);
    }
    const num = Number(raw);
    if (!Number.isSafeInteger(num) || (!allowZero && num === 0)) {
      throw new Error(`${label}请填写${allowZero ? '非负' : '正'}整数`);
    }
    return num;
  }

  function parseWeightGrams(value, label) {
    const raw = String(value == null ? '' : value).trim();
    if (!/^\d+(?:\.\d{1,3})?$/.test(raw)) {
      throw new Error(`${label}请填写大于 0 的重量（最多 3 位小数）`);
    }
    const grams = Math.round(Number(raw) * 1000);
    if (!Number.isSafeInteger(grams) || grams <= 0) {
      throw new Error(`${label}请填写大于 0 的重量（最多 3 位小数）`);
    }
    return grams;
  }

  function parseMeters(value, label) {
    const raw = String(value == null ? '' : value).trim();
    if (!/^\d+(?:\.\d{1,3})?$/.test(raw) || Number(raw) <= 0) {
      throw new Error(`${label}请填写大于 0 的米数（最多 3 位小数）`);
    }
    return Number(raw);
  }

  function safeAdd(total, part) {
    const sum = total + part;
    if (!Number.isSafeInteger(part) || !Number.isSafeInteger(sum)) {
      throw new Error('输入数值超出计算范围，请核对');
    }
    return sum;
  }

  function formatInt(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatKg(grams, minDecimals) {
    const dec = minDecimals || 0;
    const neg = grams < 0;
    const abs = Math.abs(grams);
    const whole = Math.floor(abs / 1000);
    let frac = String(abs % 1000).padStart(3, '0');
    while (frac.length > dec && frac.endsWith('0')) frac = frac.slice(0, -1);
    const grouped = formatInt(whole);
    return (neg ? '-' : '') + (frac ? `${grouped}.${frac}` : grouped);
  }

  function formatTons(grams) {
    return (grams / 1000000).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // 1. 当班按包核算
  function calculateShiftBundles(input) {
    try {
      const spec = String(input.spec);
      const grade = String(input.grade);
      const weights = WEIGHTS_KG[spec];
      if (!weights) return { status: 'error', error: '请选择有效规格' };

      const nineRaw = String(input.nineBundles == null ? '' : input.nineBundles).trim();
      const twelveRaw = String(input.twelveBundles == null ? '' : input.twelveBundles).trim();
      const billets = Array.isArray(input.billets) ? input.billets : [];
      const customBundles = Array.isArray(input.customBundles) ? input.customBundles : [];
      const throughBundles = Array.isArray(input.throughBundles) ? input.throughBundles : [];

      const activeBillets = billets.filter(r => String(r.quantity || '').trim() || String(r.unitWeight || '').trim());
      const activeCustom = customBundles.filter(r =>
        String(r.length || '').trim() || String(r.bundleCount || '').trim() ||
        String(r.bundleWeight || '').trim() || String(r.billetCount || '').trim() || String(r.billetWeight || '').trim()
      );
      const activeThrough = throughBundles.filter(r => String(r.quantity || '').trim() || String(r.unitWeight || '').trim());

      const nineBundles = parseIntField(nineRaw, '9 米包数', true);
      const twelveBundles = parseIntField(twelveRaw, '12 米包数', true);
      const hasStandard = nineBundles > 0 || twelveBundles > 0;
      const hasAnyProduct = hasStandard || activeCustom.length > 0 || activeThrough.length > 0;

      if (!hasAnyProduct && activeBillets.length === 0) {
        return { status: 'empty', hint: '输入 9 米 / 12 米包数与钢坯投入，实时查看成材率与达标差额。' };
      }
      if (!hasAnyProduct) {
        return { status: 'incomplete', hint: '已填入钢坯投入，请填写 9 米包数、12 米包数、不定尺或通尺。' };
      }

      let standardBilletGrams = 0;
      let standardBilletCount = 0;
      activeBillets.forEach((row, idx) => {
        const label = `第 ${idx + 1} 组钢坯`;
        const q = parseIntField(row.quantity, `${label}支数`, false);
        const w = parseWeightGrams(row.unitWeight, `${label}单重`);
        standardBilletCount = safeAdd(standardBilletCount, q);
        standardBilletGrams = safeAdd(standardBilletGrams, q * w);
      });

      let customProductGrams = 0;
      let customBilletGrams = 0;
      let customBilletCount = 0;
      activeCustom.forEach((row, idx) => {
        const label = `第 ${idx + 1} 组不定尺`;
        parseMeters(row.length, `${label}长度`);
        const bc = parseIntField(row.bundleCount, `${label}包数`, false);
        const bw = parseWeightGrams(row.bundleWeight, `${label}每包重`);
        const bq = parseIntField(row.billetCount, `${label}钢坯支数`, false);
        const bunit = parseWeightGrams(row.billetWeight, `${label}钢坯单重`);
        customProductGrams = safeAdd(customProductGrams, bc * bw);
        customBilletGrams = safeAdd(customBilletGrams, bq * bunit);
        customBilletCount = safeAdd(customBilletCount, bq);
      });

      let throughProductGrams = 0;
      activeThrough.forEach((row, idx) => {
        const label = `第 ${idx + 1} 组通尺`;
        const q = parseIntField(row.quantity, `${label}包数`, false);
        const w = parseWeightGrams(row.unitWeight, `${label}每包重`);
        throughProductGrams = safeAdd(throughProductGrams, q * w);
      });

      if (hasStandard && activeBillets.length === 0) {
        return { status: 'incomplete', hint: '已填成品包数，请在下方补充钢坯支数和单重（可一键带入 160 / 165 参考单重）。' };
      }

      const nineGrams = safeAdd(0, nineBundles * weights.nine * 1000);
      const twelveGrams = safeAdd(0, twelveBundles * weights.twelve * 1000);
      const standardProductGrams = safeAdd(nineGrams, twelveGrams);
      const productGrams = safeAdd(safeAdd(standardProductGrams, customProductGrams), throughProductGrams);
      const billetGrams = safeAdd(standardBilletGrams, customBilletGrams);
      if (billetGrams === 0) {
        return { status: 'incomplete', hint: '通尺共用已投钢坯，请先在钢坯投入中填写支数与单重。' };
      }

      const yieldValue = (productGrams / billetGrams) * 100;
      const targetRaw = String(input.targetPercent == null ? '' : input.targetPercent).trim();
      let target = null;
      if (targetRaw !== '') {
        if (!/^\d+(?:\.\d{1,3})?$/.test(targetRaw)) {
          return { status: 'error', error: '目标成材率请填写数字（最多 3 位小数）' };
        }
        const targetMilli = Math.round(Number(targetRaw) * 1000);
        if (targetMilli <= 0 || targetMilli > 200000) {
          return { status: 'error', error: '目标成材率须大于 0 且不超过 200' };
        }
        const targetProductScaled = billetGrams * targetMilli;
        if (!Number.isSafeInteger(targetProductScaled)) {
          return { status: 'error', error: '输入数值过大，请核对' };
        }
        const targetGrams = Math.ceil(targetProductScaled / 100000);
        const gapGrams = targetGrams - productGrams;
        const nineBundleGrams = weights.nine * 1000;
        const twelveBundleGrams = weights.twelve * 1000;
        const targetNum = Number(targetRaw);
        target = {
          percent: targetRaw,
          percentNum: targetNum,
          deltaPercent: (yieldValue - targetNum).toFixed(2),
          productKg: formatKg(targetGrams, 2),
          reached: gapGrams <= 0,
          gapKg: formatKg(Math.abs(gapGrams), 2),
          nineBundlesNeeded: gapGrams > 0 ? Math.ceil(gapGrams / nineBundleGrams) : 0,
          twelveBundlesNeeded: gapGrams > 0 ? Math.ceil(gapGrams / twelveBundleGrams) : 0,
          nineBundlesRemovable: gapGrams <= 0 ? Math.min(nineBundles, Math.floor(-gapGrams / nineBundleGrams)) : 0,
          twelveBundlesRemovable: gapGrams <= 0 ? Math.min(twelveBundles, Math.floor(-gapGrams / twelveBundleGrams)) : 0
        };
      }

      return {
        status: 'ok',
        data: {
          spec,
          grade,
          nineBundles,
          twelveBundles,
          totalBillets: safeAdd(standardBilletCount, customBilletCount),
          yieldValue,
          yieldPercent: yieldValue.toFixed(2),
          productKg: formatKg(productGrams),
          productTons: formatTons(productGrams),
          billetKg: formatKg(billetGrams),
          billetTons: formatTons(billetGrams),
          standardProductKg: formatKg(standardProductGrams),
          nineKg: formatKg(nineGrams),
          twelveKg: formatKg(twelveGrams),
          customProductKg: formatKg(customProductGrams),
          customBilletKg: formatKg(customBilletGrams),
          throughProductKg: formatKg(throughProductGrams),
          hasCustom: activeCustom.length > 0,
          hasThrough: activeThrough.length > 0,
          target,
          activeBillets,
          activeCustom,
          activeThrough
        }
      };
    } catch (err) {
      return { status: 'error', error: err.message || '输入格式有误' };
    }
  }

  // 2A. 160/165 正向预计包数
  function estimateFromBillets(input) {
    try {
      const spec = String(input.spec);
      const grade = String(input.grade);
      const length = input.length === 'twelve' ? 'twelve' : 'nine';
      const mainLengthMeters = length === 'twelve' ? 12 : 9;
      const unitGrams = UNIT_WEIGHT_G_PER_M[spec];
      const bundleDef = PIECES_PER_BUNDLE[spec];
      if (!unitGrams || !bundleDef) return { status: 'error', error: '请选择有效规格' };

      const ppbRaw = String(input.piecesPerBundle == null ? '' : input.piecesPerBundle).trim();
      const piecesPerBundle = ppbRaw === '' ? bundleDef[length] : parseIntField(ppbRaw, '每包支数', false);
      const extraMainPieces = parseIntField(input.extraMainPieces, '已有主定尺余支', true);
      const extraTailPieces = length === 'twelve' ? parseIntField(input.extraTailPieces, '已有尾钢 9 米余支', true) : 0;

      const rawRows = Array.isArray(input.billets) ? input.billets : [];
      const activeRows = rawRows.filter(r => String(r.quantity || '').trim() !== '');
      if (activeRows.length === 0) {
        return { status: 'empty', hint: '填入 160 或 165 钢坯投入支数，实时测算预计包数、余支与尾钢。' };
      }

      const slits = SLIT_LINES[spec];
      let totalBillets = 0;
      let shiftMainPieces = 0;
      let shiftTailPieces = 0;
      let totalRefBilletGrams = 0;
      let tailBilletCount = 0;
      let anyCustom = false;
      const groups = [];

      activeRows.forEach((row, idx) => {
        const label = `第 ${idx + 1} 组钢坯`;
        const ref = getBilletReference(spec, grade, length, row.billetType);
        if (!ref) throw new Error(`${label}类型在当前钢种对照表中不存在`);
        const quantity = parseIntField(row.quantity, `${label}支数`, false);
        const pcsRaw = String(row.piecesPerBillet == null ? '' : row.piecesPerBillet).trim();
        const piecesPerBillet = pcsRaw === '' ? ref.pieces : parseIntField(pcsRaw, `${label}单坯支数`, false);
        const tailRaw = String(row.tailPerBillet == null ? '' : row.tailPerBillet).trim();
        const tailPerBillet = length === 'twelve'
          ? (tailRaw === '' ? ref.tailNinePieces : parseIntField(tailRaw, `${label}单坯尾钢`, true))
          : 0;

        if (piecesPerBillet !== ref.pieces || tailPerBillet !== ref.tailNinePieces) anyCustom = true;
        const mainPieces = safeAdd(0, quantity * piecesPerBillet);
        const tailPieces = safeAdd(0, quantity * tailPerBillet);
        const refBilletGrams = safeAdd(0, quantity * ref.refBilletGrams);

        totalBillets = safeAdd(totalBillets, quantity);
        shiftMainPieces = safeAdd(shiftMainPieces, mainPieces);
        shiftTailPieces = safeAdd(shiftTailPieces, tailPieces);
        totalRefBilletGrams = safeAdd(totalRefBilletGrams, refBilletGrams);
        if (tailPieces > 0) tailBilletCount = safeAdd(tailBilletCount, quantity);

        groups.push({
          billetType: ref.billetType,
          billetLen: ref.billetLen,
          yieldPercent: ref.yieldPercent,
          quantity,
          piecesPerBillet,
          refPieces: ref.pieces,
          tailPerBillet,
          refTail: ref.tailNinePieces,
          mainPieces,
          tailPieces,
          exactBundles: (mainPieces / piecesPerBundle).toFixed(2)
        });
      });

      const totalMainPieces = safeAdd(shiftMainPieces, extraMainPieces);
      const fullBundles = Math.floor(totalMainPieces / piecesPerBundle);
      const remainderPieces = totalMainPieces % piecesPerBundle;
      const toNextBundle = remainderPieces === 0 ? 0 : piecesPerBundle - remainderPieces;
      const fillPercent = remainderPieces === 0 ? 100 : Math.round((remainderPieces / piecesPerBundle) * 100);
      const exactBundles = (totalMainPieces / piecesPerBundle).toFixed(2);
      const mainProductGrams = safeAdd(0, totalMainPieces * mainLengthMeters * unitGrams);

      const totalTailPieces = safeAdd(shiftTailPieces, extraTailPieces);
      let tail = null;
      let tailProductGrams = 0;
      if (totalTailPieces > 0) {
        const tailPpb = bundleDef.nine;
        tailProductGrams = safeAdd(0, totalTailPieces * 9 * unitGrams);
        const tailRem = totalTailPieces % tailPpb;
        tail = {
          totalPieces: totalTailPieces,
          extraPieces: extraTailPieces,
          tailBilletCount,
          piecesPerBundle: tailPpb,
          fullBundles: Math.floor(totalTailPieces / tailPpb),
          remainderPieces: tailRem,
          toNextBundle: tailRem === 0 ? 0 : tailPpb - tailRem,
          exactBundles: (totalTailPieces / tailPpb).toFixed(2),
          productKg: formatKg(tailProductGrams, 2),
          productTons: formatTons(tailProductGrams)
        };
      }

      const totalProductGrams = safeAdd(mainProductGrams, tailProductGrams);
      const shiftProductGrams = safeAdd(
        safeAdd(0, shiftMainPieces * mainLengthMeters * unitGrams),
        safeAdd(0, shiftTailPieces * 9 * unitGrams)
      );
      const refYieldPercent = (shiftProductGrams / totalRefBilletGrams * 100).toFixed(3);

      // 同批钢坯支数下，各钢坯类型纯轧产量对照
      const whatIf = getBilletOptions(spec, grade, length).map(opt => {
        const pcs = safeAdd(extraMainPieces, totalBillets * opt.pieces);
        return {
          billetType: opt.billetType,
          piecesPerBillet: opt.pieces,
          fullBundles: Math.floor(pcs / piecesPerBundle),
          remainderPieces: pcs % piecesPerBundle,
          exactBundles: (pcs / piecesPerBundle).toFixed(2)
        };
      });

      return {
        status: 'ok',
        data: {
          spec,
          grade,
          gradeGroup: gradeToRefGroup(grade),
          length,
          mainLengthMeters,
          slits,
          piecesPerBundle,
          defaultPiecesPerBundle: bundleDef[length],
          extraMainPieces,
          totalBillets,
          totalMainPieces,
          fullBundles,
          remainderPieces,
          toNextBundle,
          fillPercent,
          exactBundles,
          mainProductKg: formatKg(mainProductGrams, 2),
          mainProductTons: formatTons(mainProductGrams),
          refBilletKg: formatKg(totalRefBilletGrams),
          refBilletTons: formatTons(totalRefBilletGrams),
          refYieldPercent,
          anyCustom,
          tail,
          totalProductKg: formatKg(totalProductGrams, 2),
          totalProductTons: formatTons(totalProductGrams),
          groups,
          whatIf
        }
      };
    } catch (err) {
      return { status: 'error', error: err.message || '输入格式有误' };
    }
  }

  // 2B. 按目标包数反算 160/165 需坯
  function estimateForTargetBundles(input) {
    try {
      const spec = String(input.spec);
      const grade = String(input.grade);
      const length = input.length === 'twelve' ? 'twelve' : 'nine';
      const mainLengthMeters = length === 'twelve' ? 12 : 9;
      const unitGrams = UNIT_WEIGHT_G_PER_M[spec];
      const bundleDef = PIECES_PER_BUNDLE[spec];
      if (!unitGrams || !bundleDef) return { status: 'error', error: '请选择有效规格' };

      const targetRaw = String(input.targetBundles == null ? '' : input.targetBundles).trim();
      if (targetRaw === '') {
        return { status: 'empty', hint: '输入计划生产包数，立即对比一区 160、二区 160 与一区 165 各需多少支钢坯。' };
      }

      const targetBundles = parseIntField(targetRaw, '目标包数', false);
      const ppbRaw = String(input.piecesPerBundle == null ? '' : input.piecesPerBundle).trim();
      const piecesPerBundle = ppbRaw === '' ? bundleDef[length] : parseIntField(ppbRaw, '每包支数', false);
      const extraMainPieces = parseIntField(input.extraMainPieces, '已有主定尺余支', true);

      const targetMainPieces = safeAdd(0, targetBundles * piecesPerBundle);
      const neededNewPieces = Math.max(0, targetMainPieces - extraMainPieces);
      const targetProductGrams = safeAdd(0, targetMainPieces * mainLengthMeters * unitGrams);
      const tailPpb = bundleDef.nine;

      const options = getBilletOptions(spec, grade, length).map(ref => {
        const billetsNeeded = neededNewPieces === 0 ? 0 : Math.ceil(neededNewPieces / ref.pieces);
        const exactBillets = (neededNewPieces / ref.pieces).toFixed(2);
        const producedPieces = safeAdd(extraMainPieces, billetsNeeded * ref.pieces);
        const producedBundles = Math.floor(producedPieces / piecesPerBundle);
        const remainderPieces = producedPieces % piecesPerBundle;
        const tailPieces = safeAdd(0, billetsNeeded * ref.tailNinePieces);
        const refBilletGrams = safeAdd(0, billetsNeeded * ref.refBilletGrams);
        return {
          billetType: ref.billetType,
          billetLen: ref.billetLen,
          piecesPerBillet: ref.pieces,
          yieldPercent: ref.yieldPercent,
          billetsNeeded,
          exactBillets,
          producedPieces,
          producedBundles,
          remainderPieces,
          tailPieces,
          tailFullBundles: tailPieces > 0 ? Math.floor(tailPieces / tailPpb) : 0,
          tailRemainderPieces: tailPieces > 0 ? tailPieces % tailPpb : 0,
          tailExactBundles: tailPieces > 0 ? (tailPieces / tailPpb).toFixed(2) : '0.00',
          refBilletTons: formatTons(refBilletGrams)
        };
      });

      const counts = options.map(o => o.billetsNeeded);
      return {
        status: 'ok',
        data: {
          spec,
          grade,
          gradeGroup: gradeToRefGroup(grade),
          length,
          mainLengthMeters,
          slits: SLIT_LINES[spec],
          targetBundles,
          piecesPerBundle,
          extraMainPieces,
          targetMainPieces,
          neededNewPieces,
          targetProductKg: formatKg(targetProductGrams, 2),
          targetProductTons: formatTons(targetProductGrams),
          minBillets: Math.min.apply(null, counts),
          maxBillets: Math.max.apply(null, counts),
          options
        }
      };
    } catch (err) {
      return { status: 'error', error: err.message || '输入格式有误' };
    }
  }

  // 3A. 单坯按支核算
  function calculateSingleBillet(input) {
    try {
      const spec = String(input.spec);
      const grade = String(input.grade);
      const unitGrams = UNIT_WEIGHT_G_PER_M[spec];
      if (!unitGrams) return { status: 'error', error: '请选择有效规格' };

      const bwRaw = String(input.billetWeight == null ? '' : input.billetWeight).trim();
      const nineRaw = String(input.ninePieces == null ? '' : input.ninePieces).trim();
      const twelveRaw = String(input.twelvePieces == null ? '' : input.twelvePieces).trim();

      if (!bwRaw && !nineRaw && !twelveRaw) {
        return { status: 'empty', hint: '填写单坯重量与 9 米 / 12 米支数，或点上方 160 / 165 预设一键带入。' };
      }
      if (!bwRaw) return { status: 'incomplete', hint: '请填写单坯重量（kg），或点击上方对照表预设自动填入。' };

      const billetGrams = parseWeightGrams(bwRaw, '单坯重量');
      const ninePieces = parseIntField(nineRaw, '9 米支数', true);
      const twelvePieces = parseIntField(twelveRaw, '12 米支数', true);
      if (ninePieces === 0 && twelvePieces === 0) {
        return { status: 'incomplete', hint: '请填写 9 米或 12 米成品支数。' };
      }

      const nineGrams = safeAdd(0, ninePieces * 9 * unitGrams);
      const twelveGrams = safeAdd(0, twelvePieces * 12 * unitGrams);
      const productGrams = safeAdd(nineGrams, twelveGrams);
      const totalMeters = ninePieces * 9 + twelvePieces * 12;
      const slits = SLIT_LINES[spec];
      const yieldValue = (productGrams / billetGrams) * 100;
      const targetStr = TARGET_YIELD_BY_GRADE[grade][spec];
      const targetNum = Number(targetStr);

      return {
        status: 'ok',
        data: {
          spec,
          grade,
          slits,
          ninePieces,
          twelvePieces,
          totalMeters,
          perStrandMeters: (totalMeters / slits).toFixed(1),
          billetKg: formatKg(billetGrams, 2),
          nineKg: formatKg(nineGrams, 2),
          twelveKg: formatKg(twelveGrams, 2),
          productKg: formatKg(productGrams, 2),
          yieldValue,
          yieldPercent: yieldValue.toFixed(2),
          targetPercent: targetStr,
          targetNum,
          reached: yieldValue >= targetNum,
          deltaPercent: (yieldValue - targetNum).toFixed(2)
        }
      };
    } catch (err) {
      return { status: 'error', error: err.message || '输入格式有误' };
    }
  }

  // 3B. 单坯支数规划
  function planBilletPieces(input) {
    try {
      const spec = String(input.spec);
      const unitGrams = UNIT_WEIGHT_G_PER_M[spec];
      if (!unitGrams) return { status: 'error', error: '请选择有效规格' };
      const mainLengthMeters = input.length === 'twelve' ? 12 : 9;
      const otherLengthMeters = mainLengthMeters === 9 ? 12 : 9;

      const bwRaw = String(input.billetWeight == null ? '' : input.billetWeight).trim();
      const targetRaw = String(input.targetPercent == null ? '' : input.targetPercent).trim();
      if (!bwRaw && !targetRaw) {
        return { status: 'empty', hint: '填入单坯重量与参考成材率，或点上方 160 / 165 预设直接推算达标支数方案。' };
      }
      if (!bwRaw) return { status: 'incomplete', hint: '请填写单坯重量（kg）。' };
      if (!targetRaw) return { status: 'incomplete', hint: '请填写参考成材率（%）。' };

      const billetGrams = parseWeightGrams(bwRaw, '单坯重量');
      if (!/^\d+(?:\.\d{1,3})?$/.test(targetRaw)) {
        return { status: 'error', error: '参考成材率请填写数字（最多 3 位小数）' };
      }
      const targetPercent = Number(targetRaw);
      if (!(targetPercent > 0 && targetPercent <= 200)) {
        return { status: 'error', error: '参考成材率须大于 0 且不超过 200' };
      }

      const slits = SLIT_LINES[spec];
      const targetGrams = (billetGrams * targetPercent) / 100;
      const mainPieceGrams = mainLengthMeters * unitGrams;
      const otherPieceGrams = otherLengthMeters * unitGrams;

      function makePlan(mainPieces, otherPieces) {
        const ninePieces = mainLengthMeters === 9 ? mainPieces : otherPieces;
        const twelvePieces = mainLengthMeters === 12 ? mainPieces : otherPieces;
        const totalMeters = ninePieces * 9 + twelvePieces * 12;
        const productGrams = totalMeters * unitGrams;
        return {
          ninePieces,
          twelvePieces,
          mainPieces,
          totalMeters,
          perStrandMeters: (totalMeters / slits).toFixed(1),
          productKg: formatKg(productGrams, 2),
          yieldValue: (productGrams / billetGrams) * 100,
          yieldPercent: (productGrams / billetGrams * 100).toFixed(3),
          productGrams
        };
      }

      const pureMainPieces = Math.max(1, Math.ceil(targetGrams / mainPieceGrams));
      const pureMain = makePlan(pureMainPieces, 0);

      const capRaw = String(input.maxMainPieces == null ? '' : input.maxMainPieces).trim();
      const maxMainPieces = capRaw === '' ? null : parseIntField(capRaw, '主产最多支数', true);
      if (maxMainPieces !== null && maxMainPieces > 5000) {
        return { status: 'error', error: '主产最多支数请不超过 5000' };
      }

      let required = pureMain;
      if (maxMainPieces !== null) {
        required = null;
        for (let mp = 0; mp <= Math.min(maxMainPieces, pureMainPieces); mp += 1) {
          const missing = Math.max(0, targetGrams - mp * mainPieceGrams);
          const op = Math.ceil(missing / otherPieceGrams);
          const cand = makePlan(mp, op);
          if (required === null || cand.totalMeters < required.totalMeters ||
              (cand.totalMeters === required.totalMeters && cand.mainPieces > required.mainPieces)) {
            required = cand;
          }
        }
      }

      const lengthRaw = String(input.maxLengthMeters == null ? '' : input.maxLengthMeters).trim();
      let maximum = null;
      if (lengthRaw !== '') {
        const lm = parseMeters(lengthRaw, '可切总长度');
        const lengthMm = Math.round(lm * 1000);
        if (lengthMm > 30000000) return { status: 'error', error: '可切总长度请不超过 30000 米' };
        const mainLimit = Math.min(maxMainPieces === null ? 5000 : maxMainPieces, Math.floor(lengthMm / (mainLengthMeters * 1000)));
        for (let mp = 0; mp <= mainLimit; mp += 1) {
          const remMm = lengthMm - mp * mainLengthMeters * 1000;
          const op = Math.floor(remMm / (otherLengthMeters * 1000));
          const cand = makePlan(mp, op);
          if (maximum === null || cand.totalMeters > maximum.totalMeters ||
              (cand.totalMeters === maximum.totalMeters && cand.mainPieces > maximum.mainPieces)) {
            maximum = cand;
          }
        }
      }

      const recutToNine = mainLengthMeters === 9 && required.twelvePieces > 0
        ? makePlan(required.ninePieces + required.twelvePieces, 0)
        : null;

      return {
        status: 'ok',
        data: {
          spec,
          slits,
          mainLengthMeters,
          usedMainCap: maxMainPieces !== null,
          pureMain,
          required,
          maximum,
          recutToNine,
          targetPercentNum: targetPercent,
          targetPercent: targetPercent.toFixed(3),
          reachesTarget: maximum ? maximum.productGrams >= targetGrams : null,
          billetKg: formatKg(billetGrams, 2)
        }
      };
    } catch (err) {
      return { status: 'error', error: err.message || '输入格式有误' };
    }
  }

  const api = {
    WEIGHTS_KG,
    UNIT_WEIGHT_G_PER_M,
    PIECES_PER_BUNDLE,
    SLIT_LINES,
    SPECS,
    STEEL_GRADES,
    TARGET_YIELD_BY_GRADE,
    BILLET_REFERENCE_ROWS,
    gradeToRefGroup,
    getBilletOptions,
    getBilletReference,
    getBilletPresetsForSpec,
    slitLabel,
    formatInt,
    formatKg,
    formatTons,
    calculateShiftBundles,
    estimateFromBillets,
    estimateForTargetBundles,
    calculateSingleBillet,
    planBilletPieces
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.SteelCalc = api;
})(typeof window !== 'undefined' ? window : globalThis);
