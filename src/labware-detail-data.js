const LabwareDetailModel = (() => {
  const CATEGORY_LABELS = {
    all: '全部',
    tipRack: '吸头',
    tube: '试管',
    tubeRack: '试管架',
    wellPlate: '孔板',
    reservoir: '试剂槽',
    aluminumBlock: '铝块',
    adapter: '板类适配器/垫高块',
    trash: '废弃槽',
    other: '其他',
  };

  const BOTTOM_SHAPE_LABELS = {
    flat: '方形',
    u: 'U形',
    v: 'V形',
  };

  const MODULE_LABELS = {
    magneticModuleV2: '磁力架模块(AlphaTool)',
    heaterShakerModuleV1: '加热振荡模块(AlphaTool)',
    temperatureModuleV2: '温控模块(AlphaTool)',
    thermocyclerModuleV2: '热循环模块(AlphaTool)',
    transportModuleSenderV1: '级联发送模块(AlphaTool)',
    transportModuleReceiverV1: '级联接收模块(AlphaTool)',
    openPrepTiltModuleV1: '倾斜模块(OpenPrep)',
    openPrepTemperatureModuleV1: '温控模块(OpenPrep)',
    openPrepThermocyclerModuleV1: '热循环模块(OpenPrep)',
    openPrepHeaterShakerModuleV1: '加热振荡模块(OpenPrep)',
  };

  function toNum(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string' && value.trim() !== '') {
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  }

  function toText(value) {
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
  }

  function formatNum(value, absent = '0') {
    const n = toNum(value);
    if (n === null) return absent;
    return n.toFixed(6).replace(/\.?0+$/, '');
  }

  function parseLocalizedField(raw) {
    if (!raw) return { zh: '', en: '' };
    if (typeof raw === 'object') {
      const zh = toText(raw.zh || raw.zh_CN || raw.en) || '';
      const en = toText(raw.en || raw.zh) || '';
      return { zh, en };
    }
    if (typeof raw === 'string') {
      const s = raw.trim();
      if (s.startsWith('{')) {
        try {
          const parsed = JSON.parse(s);
          if (parsed && typeof parsed === 'object') {
            return {
              zh: toText(parsed.zh || parsed.zh_CN || parsed.en) || s,
              en: toText(parsed.en || parsed.zh) || s,
            };
          }
        } catch (_) {
          // Fallback to literal string
        }
      }
      return { zh: s, en: s };
    }
    return { zh: '', en: '' };
  }

  function resolveDisplayName(def, lang = 'zh') {
    if (!def) return '';
    if (lang === 'zh' && toText(def.displayNameZh)) return def.displayNameZh.trim();
    if (lang === 'en' && toText(def.displayNameEn)) return def.displayNameEn.trim();
    if (toText(def.name)) return def.name.trim();
    const loc = parseLocalizedField(def.metadata?.displayName);
    const picked = lang === 'en' ? (loc.en || loc.zh) : (loc.zh || loc.en);
    return picked || def.parameters?.loadName || '';
  }

  function getLabwareUri(def) {
    if (!def) return '';
    const ns = def.namespace || 'custom_beta';
    const ln = def.parameters?.loadName || '';
    const ver = def.version ?? 1;
    return `${ns}/${ln}/${ver}`;
  }

  function categoryLabel(cat) {
    return CATEGORY_LABELS[cat] || CATEGORY_LABELS.other;
  }

  function bottomShapeLabel(shape) {
    if (!shape) return '—';
    return BOTTOM_SHAPE_LABELS[String(shape).toLowerCase()] || String(shape);
  }

  function moduleLabel(key) {
    return MODULE_LABELS[key] || key;
  }

  function normalizeWell(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const x = toNum(raw.x);
    const y = toNum(raw.y);
    if (x === null || y === null) return null;
    return {
      x,
      y,
      z: toNum(raw.z) ?? 0,
      depth: toNum(raw.depth) ?? 0,
      totalLiquidVolume: toNum(raw.totalLiquidVolume) ?? 0,
      shape: String(raw.shape || 'circular').toLowerCase() === 'rectangular' ? 'rectangular' : 'circular',
      diameter: toNum(raw.diameter),
      xDimension: toNum(raw.xDimension),
      yDimension: toNum(raw.yDimension),
    };
  }

  function uniqueSorted(values) {
    return Array.from(new Set(values.filter((v) => typeof v === 'number' && Number.isFinite(v)))).sort((a, b) => a - b);
  }

  function uniformSpacing(positions) {
    if (positions.length < 2) return 0;
    const spacing = positions[1] - positions[0];
    for (let i = 2; i < positions.length; i++) {
      if (Math.abs(positions[i] - positions[i - 1] - spacing) > 0.011) return null;
    }
    return Math.round(spacing * 1000) / 1000;
  }

  function buildFieldFromWells(definition, wells, opts) {
    const { wrapper = {}, useWrapperGrid = false, name = null, bottomShape = null, category = 'other' } = opts;
    const wellEntries = Object.entries(wells);
    const firstWell = wellEntries[0][1];
    const xs = uniqueSorted(wellEntries.map(([, w]) => w.x));
    const ys = uniqueSorted(wellEntries.map(([, w]) => w.y));

    const offset = wrapper.offset && typeof wrapper.offset === 'object' ? wrapper.offset : {};
    const spacing = useWrapperGrid && wrapper.spacing && typeof wrapper.spacing === 'object' ? wrapper.spacing : {};
    const params = wrapper.parameters && typeof wrapper.parameters === 'object' ? wrapper.parameters : {};

    const providedOrdering = Array.isArray(wrapper.ordering) ? wrapper.ordering : [];
    const sourceOrdering = providedOrdering.length > 0 ? providedOrdering : (definition.ordering || []);

    const columns = [];
    const orderedNames = new Set();
    for (const col of sourceOrdering) {
      if (!Array.isArray(col)) continue;
      const filtered = col.filter((n) => Object.hasOwn(wells, n) && !orderedNames.has(n));
      for (const n of filtered) orderedNames.add(n);
      if (filtered.length > 0) columns.push(filtered);
    }

    const remainingColumns = new Map();
    for (const [wName, wVal] of wellEntries) {
      if (orderedNames.has(wName)) continue;
      if (!remainingColumns.has(wVal.x)) remainingColumns.set(wVal.x, []);
      remainingColumns.get(wVal.x).push([wName, wVal]);
    }
    const sortedXs = Array.from(remainingColumns.keys()).sort((a, b) => a - b);
    for (const x of sortedXs) {
      const colEntries = remainingColumns.get(x).sort((a, b) => b[1].y - a[1].y);
      columns.push(colEntries.map(([wName]) => wName));
    }

    const dimY = toNum(definition.dimensions?.yDimension) ?? 0;
    const isTiprack = typeof params.isTiprack === 'boolean'
      ? params.isTiprack
      : Boolean(definition.parameters?.isTiprack);
    const tipLength = toNum(params.tipLength) ?? toNum(definition.parameters?.tipLength);

    return {
      name,
      wells,
      ordering: columns,
      rowCount: columns.reduce((max, c) => Math.max(max, c.length), 0),
      columnCount: columns.length,
      shape: firstWell.shape,
      bottomShape,
      displayCategory: category,
      isTiprack,
      tipLength,
      volume: firstWell.totalLiquidVolume,
      depth: firstWell.depth,
      diameter: firstWell.diameter,
      xDimension: firstWell.xDimension,
      yDimension: firstWell.yDimension,
      offsetX: toNum(offset.x) ?? (xs.length === 0 ? 0 : xs[0]),
      offsetY: toNum(offset.y) ?? (ys.length === 0 ? 0 : dimY - ys[ys.length - 1]),
      spacingX: toNum(spacing.column) ?? uniformSpacing(xs),
      spacingY: toNum(spacing.row) ?? uniformSpacing(ys),
      wellCount: wellEntries.length,
    };
  }

  function parseLabwareDetail(def) {
    const fields = [];
    const used = new Set();
    const topWells = {};
    for (const [k, v] of Object.entries(def.wells || {})) {
      const nw = normalizeWell(v);
      if (nw) topWells[k] = nw;
    }

    function addField(wells, { wrapper = {}, group = null } = {}) {
      const available = {};
      for (const [k, v] of Object.entries(wells)) {
        if (!used.has(k)) available[k] = v;
      }
      const availKeys = Object.keys(available);
      if (availKeys.length === 0) return;

      const meta = wrapper.metadata && typeof wrapper.metadata === 'object' ? wrapper.metadata : {};
      const groupMeta = wrapper.group?.metadata && typeof wrapper.group.metadata === 'object' ? wrapper.group.metadata : {};
      const bottom =
        toText(groupMeta.wellBottomShape) ||
        toText(group?.metadata?.wellBottomShape) ||
        toText(def.metadata?.wellBottomShape);

      const variants = new Map();
      for (const [k, w] of Object.entries(available)) {
        const sig = JSON.stringify([
          w.shape,
          w.depth,
          w.totalLiquidVolume,
          w.diameter ?? null,
          w.xDimension ?? null,
          w.yDimension ?? null,
        ]);
        if (!variants.has(sig)) variants.set(sig, {});
        variants.get(sig)[k] = w;
      }

      const rawName = toText(meta.displayName) || toText(group?.metadata?.displayName);
      const parsedName = rawName ? parseLocalizedField(rawName).zh : null;
      const cat =
        toText(meta.displayCategory) ||
        toText(group?.metadata?.displayCategory) ||
        def.metadata?.displayCategory ||
        'other';

      for (const variantWells of variants.values()) {
        fields.push(
          buildFieldFromWells(def, variantWells, {
            wrapper,
            useWrapperGrid: variants.size === 1,
            name: parsedName,
            bottomShape: bottom ? bottom.toLowerCase() : null,
            category: cat,
          }),
        );
      }
      for (const k of availKeys) used.add(k);
    }

    for (const rawWrapper of def.fieldWrappers || []) {
      if (!rawWrapper || typeof rawWrapper !== 'object') continue;
      const wells = {};
      if (rawWrapper.wells && typeof rawWrapper.wells === 'object') {
        for (const [k, v] of Object.entries(rawWrapper.wells)) {
          const nw = normalizeWell(v) || topWells[k];
          if (nw) wells[k] = nw;
        }
      }
      if (Array.isArray(rawWrapper.ordering)) {
        for (const col of rawWrapper.ordering) {
          if (!Array.isArray(col)) continue;
          for (const wName of col) {
            if (!Object.hasOwn(wells, wName) && topWells[wName]) {
              wells[wName] = topWells[wName];
            }
          }
        }
      }
      const group = (def.groups || []).find((g) => Array.isArray(g.wells) && g.wells.some((wn) => Object.hasOwn(wells, wn))) || null;
      addField(wells, { wrapper: rawWrapper, group });
    }

    for (const group of def.groups || []) {
      const gWells = {};
      for (const wName of group.wells || []) {
        if (topWells[wName]) gWells[wName] = topWells[wName];
      }
      addField(gWells, { group });
    }

    addField(topWells);

    const wellCount = fields.reduce((acc, f) => acc + f.wellCount, 0);
    const maximumVolume = fields.reduce((max, f) => (f.volume > max ? f.volume : max), 0);
    const bottomShapes = Array.from(new Set(fields.map((f) => f.bottomShape).filter(Boolean)));
    const dims = {
      xDimension: toNum(def.dimensions?.xDimension) ?? 0,
      yDimension: toNum(def.dimensions?.yDimension) ?? 0,
      zDimension: toNum(def.dimensions?.zDimension) ?? 0,
    };
    const gripOffset = {
      x: toNum(def.parameters?.gripOffset?.x) ?? 0,
      y: toNum(def.parameters?.gripOffset?.y) ?? 0,
      z: toNum(def.parameters?.gripOffset?.z) ?? 0,
    };

    return {
      definition: def,
      fields,
      wellCount,
      maximumVolume,
      bottomShapes,
      brand: def.brand?.brand || '',
      brandIds: Array.isArray(def.brand?.brandId) ? def.brand.brandId : [],
      links: Array.isArray(def.brand?.links) ? def.brand.links : [],
      apiName: def.parameters?.loadName || '',
      uri: getLabwareUri(def),
      displayName: resolveDisplayName(def, 'zh'),
      displayNameEn: resolveDisplayName(def, 'en'),
      displayCategory: def.metadata?.displayCategory || 'other',
      dimensions: dims,
      isGripperCompatible: Boolean(def.parameters?.isGripperCompatible),
      gripOffset,
      defaultStackingOffset: def.defaultStackingOffset || null,
      stackingWithLabware: def.stackingOffsetWithLabware || {},
      stackingWithModule: def.stackingOffsetWithModule || {},
      images: Array.isArray(def.images) ? def.images : [],
    };
  }

  function buildLabwareSchematicSVG(detail, opts = {}) {
    const def = detail.definition || detail;
    const parsed = detail.fields ? detail : parseLabwareDetail(def);
    const width = parsed.dimensions.xDimension;
    const height = parsed.dimensions.yDimension;
    if (!(width > 0 && height > 0)) {
      return '<svg viewBox="0 0 128 86" xmlns="http://www.w3.org/2000/svg"></svg>';
    }
    const isTiprack = Boolean(def.parameters?.isTiprack);
    const loadName = parsed.apiName || '';
    const isCarrier = /plate_carrier_(high|low)_adapter/i.test(loadName);
    const strokeScale = Math.max(0.45, Math.min(width, height) / 86);
    const rx = Math.min(6, width * 0.14, height * 0.14);
    const parts = [];
    const bgFill = isTiprack ? '#212e3a' : '#18222c';

    parts.push(
      `<rect x="1" y="1" width="${Math.max(0, width - 2).toFixed(2)}" height="${Math.max(0, height - 2).toFixed(2)}" rx="${rx.toFixed(2)}" fill="${bgFill}" stroke="#79bbc6" stroke-width="${strokeScale.toFixed(2)}"/>`,
    );

    if (isCarrier) {
      const cLen = 15;
      const cThick = 3.5;
      const corners = [
        [3, 3, cLen, cThick],
        [3, 3, cThick, cLen],
        [width - 3 - cLen, 3, cLen, cThick],
        [width - 3 - cThick, 3, cThick, cLen],
        [3, height - 3 - cThick, cLen, cThick],
        [3, height - 3 - cLen, cThick, cLen],
        [width - 3 - cLen, height - 3 - cThick, cLen, cThick],
        [width - 3 - cThick, height - 3 - cLen, cThick, cLen],
      ];
      for (const [cx, cy, cw, ch] of corners) {
        parts.push(`<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="1" fill="#e5cf4d"/>`);
      }
      parts.push(`<rect x="14" y="10" width="${(width - 28).toFixed(2)}" height="${(height - 20).toFixed(2)}" rx="2" fill="none" stroke="#5d7a89" stroke-width="0.9" stroke-dasharray="3 2"/>`);
    }

    for (const field of parsed.fields) {
      const strokeColor = field.isTiprack ? '#6c98a6' : '#8dc9d3';
      const sw = (field.isTiprack ? 0.55 : 0.65) * Math.max(0.55, Math.min(1.15, strokeScale));
      for (const well of Object.values(field.wells)) {
        const cx = well.x;
        const cy = height - well.y; // Invert Y to match Flutter Canvas bottom-up coordinates
        if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue;
        if (well.shape === 'circular') {
          const r = (well.diameter || 0) / 2;
          if (!(r > 0)) continue;
          parts.push(
            `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="#111820" stroke="${strokeColor}" stroke-width="${sw.toFixed(2)}"/>`,
          );
          if (field.isTiprack && r > 1.2) {
            parts.push(
              `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${(r - 1).toFixed(2)}" fill="none" stroke="${strokeColor}" stroke-width="${(sw * 0.85).toFixed(2)}"/>`,
            );
          }
        } else {
          const wx = well.xDimension || 0;
          const wy = well.yDimension || 0;
          if (!(wx > 0 && wy > 0)) continue;
          const x = cx - wx / 2;
          const y = cy - wy / 2;
          parts.push(
            `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${wx.toFixed(2)}" height="${wy.toFixed(2)}" rx="${Math.min(1.5, wx * 0.08, wy * 0.08).toFixed(2)}" fill="#111820" stroke="${strokeColor}" stroke-width="${sw.toFixed(2)}"/>`,
          );
        }
      }
    }

    // Visual-only decorations for well-less lid / adapter items so 2D schematic matches physical shape
    if (parsed.wellCount === 0 && !isCarrier) {
      const m = 6;
      if (/magnetic_adapter/i.test(loadName)) {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 12; c++) {
            const cx = 14.38 + c * 9;
            const cy = 11.24 + r * 9;
            if (cx < width - 5 && cy < height - 5) {
              parts.push(`<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="3.4" fill="#1d2834" stroke="#7392a2" stroke-width="0.65"/>`);
            }
          }
        }
      } else if (/deepwell_plate_adapter_f/i.test(loadName)) {
        parts.push(`<rect x="10" y="9" width="${(width - 20).toFixed(2)}" height="${(height - 18).toFixed(2)}" rx="3" fill="#1d2834" stroke="#6c8c9c" stroke-width="1"/>`);
      } else if (/anti_condensation_shell(?!_lid)/i.test(loadName) || /sealing_lid_adapter/i.test(loadName)) {
        parts.push(`<rect x="10" y="10" width="${(width - 20).toFixed(2)}" height="${(height - 20).toFixed(2)}" rx="3" fill="#1d2834" stroke="#6c8c9c" stroke-width="0.9"/>`);
      } else if (/lid_6_well/i.test(loadName)) {
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 3; c++) {
            parts.push(`<circle cx="${(24.76 + c * 39.12).toFixed(2)}" cy="${(23.16 + r * 39.12).toFixed(2)}" r="17.4" fill="none" stroke="#6d8a98" stroke-width="0.8"/>`);
          }
        }
      } else if (/lid_96_well/i.test(loadName)) {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 12; c++) {
            parts.push(`<circle cx="${(14.38 + c * 9).toFixed(2)}" cy="${(11.24 + r * 9).toFixed(2)}" r="3.4" fill="none" stroke="#6d8a98" stroke-width="0.5"/>`);
          }
        }
      } else {
        parts.push(`<rect x="${m}" y="${m}" width="${Math.max(0, width - m * 2).toFixed(2)}" height="${Math.max(0, height - m * 2).toFixed(2)}" rx="2" fill="none" stroke="#6d8a98" stroke-width="0.6" stroke-dasharray="3 2"/>`);
      }
    }

    const cls = opts.className ? ` class="${opts.className}"` : '';
    const pad = 1.5;
    return `<svg${cls} viewBox="${-pad} ${-pad} ${(width + pad * 2).toFixed(2)} ${(height + pad * 2).toFixed(2)}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${parts.join('')}</svg>`;
  }

  return {
    CATEGORY_LABELS,
    BOTTOM_SHAPE_LABELS,
    MODULE_LABELS,
    formatNum,
    resolveDisplayName,
    getLabwareUri,
    categoryLabel,
    bottomShapeLabel,
    moduleLabel,
    parseLabwareDetail,
    buildLabwareSchematicSVG,
  };
})();
