function createLabwareLibrary(rootEl, options = {}) {
  const { onRouteChange, onToast } = options;
  const items = Array.isArray(LABWARE_CATALOG?.items) ? LABWARE_CATALOG.items : [];
  const byLoadName = LABWARE_CATALOG?.byLoadName || {};
  const stackingNames = LABWARE_CATALOG?.stackingDisplayNames || {};

  const parsedCache = new Map();
  function getDetail(def) {
    const ln = def?.parameters?.loadName;
    if (!parsedCache.has(ln)) {
      parsedCache.set(ln, LabwareDetailModel.parseLabwareDetail(def));
    }
    return parsedCache.get(ln);
  }

  const allDetails = items.map(getDetail);
  const availableWellCounts = Array.from(new Set(allDetails.map((d) => d.wellCount))).sort((a, b) => a - b);
  const availableBrands = Array.from(new Set(allDetails.map((d) => d.brand).filter(Boolean))).sort();

  const CATEGORY_TABS = [
    { id: 'all', label: '全部' },
    { id: 'tipRack', label: '吸头' },
    { id: 'tube', label: '试管' },
    { id: 'wellPlate', label: '孔板' },
    { id: 'reservoir', label: '试剂槽' },
    { id: 'aluminumBlock', label: '铝块' },
    { id: 'adapter', label: '板类适配器/垫高块' },
  ];

  const filterState = {
    category: 'all',
    search: '',
    wellCounts: new Set(),
    bottomShapes: new Set(),
    brands: new Set(),
    gripper: 'all', // 'all' | 'yes' | 'no'
  };

  let mode = 'list'; // 'list' | 'detail'
  let activeLoadName = null;
  let activeSlide = 0; // 0: 3D, 1: 2D SVG, 2..N: product images
  let viewer = null;
  let viewerInlineHost = null;
  let scrollSpyObserver = null;
  let detailScrollContainer = null;

  const lightbox = document.getElementById('labwareLightbox');

  function esc(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } finally {
        ta.remove();
      }
    }
    onToast?.('已复制到剪贴板');
  }

  function hasActiveFilters() {
    return (
      filterState.category !== 'all' ||
      filterState.search.trim() !== '' ||
      filterState.wellCounts.size > 0 ||
      filterState.bottomShapes.size > 0 ||
      filterState.brands.size > 0 ||
      filterState.gripper !== 'all'
    );
  }

  function clearFilters() {
    filterState.category = 'all';
    filterState.search = '';
    filterState.wellCounts.clear();
    filterState.bottomShapes.clear();
    filterState.brands.clear();
    filterState.gripper = 'all';
    renderList();
  }

  function getFilteredDetails() {
    const q = filterState.search.trim().toLowerCase();
    return allDetails.filter((d) => {
      if (filterState.category !== 'all' && d.displayCategory !== filterState.category) return false;
      if (filterState.wellCounts.size > 0 && !filterState.wellCounts.has(d.wellCount)) return false;
      if (filterState.bottomShapes.size > 0 && !d.bottomShapes.some((b) => filterState.bottomShapes.has(b))) return false;
      if (filterState.brands.size > 0 && !filterState.brands.has(d.brand)) return false;
      if (filterState.gripper === 'yes' && !d.isGripperCompatible) return false;
      if (filterState.gripper === 'no' && d.isGripperCompatible) return false;
      if (q) {
        const hay = `${d.displayName} ${d.displayNameEn} ${d.apiName} ${d.brand} ${d.brandIds.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  const groupOpenState = { well: null, bottom: null, brand: null, grip: null };

  function renderGridAreaHTML(filtered) {
    if (filtered.length === 0) {
      return `
        <div class="lw-empty">
          <p>没有找到符合条件的实验耗材</p>
          <button type="button" id="lwEmptyReset" class="lw-btn-primary">清空筛选条件</button>
        </div>
      `;
    }
    return `
      <div class="lw-card-grid">
        ${filtered.map((d) => {
          const dims = `${LabwareDetailModel.formatNum(d.dimensions.xDimension)}×${LabwareDetailModel.formatNum(d.dimensions.yDimension)}×${LabwareDetailModel.formatNum(d.dimensions.zDimension)} mm`;
          const thumbUrl = d.images[0] || '';
          return `
            <article class="lw-card" data-loadname="${esc(d.apiName)}">
              <button type="button" class="lw-card-preview" data-open-detail="${esc(d.apiName)}" aria-label="查看 ${esc(d.displayName)} 详情">
                <div class="lw-card-svg">${LabwareDetailModel.buildLabwareSchematicSVG(d)}</div>
                <div class="lw-card-photo">
                  ${thumbUrl ? `<img loading="lazy" src="${esc(thumbUrl)}" alt="${esc(d.displayName)}">` : `<span class="lw-no-photo">3D 模型预览</span>`}
                </div>
              </button>
              <div class="lw-card-body">
                <div class="lw-card-meta">
                  <span class="lw-cat-pill">${esc(LabwareDetailModel.categoryLabel(d.displayCategory))}</span>
                  <span class="lw-dim-text">${d.wellCount}孔 · ${dims}</span>
                </div>
                <h3 title="${esc(d.displayName)}">${esc(d.displayName)}</h3>
                <div class="lw-card-actions">
                  <button type="button" class="lw-btn-detail" data-open-detail="${esc(d.apiName)}">查看 3D 详情 →</button>
                  <button type="button" class="lw-btn-copy" data-copy-uri="${esc(d.uri)}" title="复制耗材 URI">复制 URI</button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function bindGridAreaEvents() {
    rootEl.querySelector('#lwEmptyReset')?.addEventListener('click', clearFilters);
    rootEl.querySelectorAll('[data-open-detail]').forEach((btn) => {
      btn.onclick = () => {
        const ln = btn.dataset.openDetail;
        openDetail(ln);
        onRouteChange?.(`#labware/${ln}`);
      };
    });
    rootEl.querySelectorAll('[data-copy-uri]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        copyText(btn.dataset.copyUri);
      };
    });
  }

  function patchListResults() {
    const filtered = getFilteredDetails();
    const countBadge = rootEl.querySelector('.lw-count-badge');
    if (countBadge) countBadge.textContent = `${filtered.length} / ${allDetails.length}`;
    const filterHead = rootEl.querySelector('.lw-filter-head');
    if (filterHead) {
      const existingReset = filterHead.querySelector('#lwResetFilters');
      if (hasActiveFilters() && !existingReset) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'lwResetFilters';
        btn.className = 'lw-link-btn';
        btn.textContent = '重置';
        btn.addEventListener('click', clearFilters);
        filterHead.append(btn);
      } else if (!hasActiveFilters() && existingReset) {
        existingReset.remove();
      }
    }
    const gridArea = rootEl.querySelector('.lw-grid-area');
    if (gridArea) {
      gridArea.innerHTML = renderGridAreaHTML(filtered);
      bindGridAreaEvents();
    }
  }

  function renderList() {
    if (lightbox?.open) lightbox.close();
    rootEl.querySelectorAll('.lw-filter-group[data-fg]').forEach((el) => {
      groupOpenState[el.dataset.fg] = el.open;
    });
    const defaultOpen = typeof window === 'undefined' || window.innerWidth > 900;
    const isGroupOpen = (k) => (groupOpenState[k] === null ? defaultOpen : groupOpenState[k]);

    mode = 'list';
    activeLoadName = null;
    viewer?.setActive(false);
    viewer?.detachHost?.();
    viewerInlineHost = null;
    cleanupDetailListeners();

    const filtered = getFilteredDetails();
    const catCounts = { all: allDetails.length };
    for (const d of allDetails) {
      catCounts[d.displayCategory] = (catCounts[d.displayCategory] || 0) + 1;
    }

    rootEl.innerHTML = `
      <div class="lw-lib-shell">
        <div class="lw-lib-head">
          <div>
            <small>OPENPREP LABWARE CATALOG · 点击查看参数与 3D 模型</small>
            <h1>耗材库 <span class="lw-count-badge">${filtered.length} / ${allDetails.length}</span></h1>
          </div>
          <div class="lw-lib-tools">
            <label class="lw-search">
              <span class="lw-search-icon" aria-hidden="true">⌕</span>
              <input id="lwSearchInput" type="search" value="${esc(filterState.search)}" placeholder="搜索耗材名称 / API / 品牌" aria-label="搜索实验耗材">
            </label>
          </div>
        </div>
        <div class="lw-cat-bar" role="tablist" aria-label="耗材分类">
          ${CATEGORY_TABS.map((t) => {
            const count = catCounts[t.id] || 0;
            const selected = filterState.category === t.id;
            return `<button type="button" class="lw-cat-tab" role="tab" aria-selected="${selected}" data-cat="${esc(t.id)}">${esc(t.label)}<span>${count}</span></button>`;
          }).join('')}
        </div>
        <div class="lw-lib-body">
          <aside class="lw-filter-pane" aria-label="耗材筛选条件">
            <div class="lw-filter-head">
              <h2>筛选</h2>
              ${hasActiveFilters() ? `<button type="button" id="lwResetFilters" class="lw-link-btn">重置</button>` : ''}
            </div>
            <details ${isGroupOpen('well') ? 'open' : ''} data-fg="well" class="lw-filter-group">
              <summary>孔数量</summary>
              <div class="lw-chip-grid lw-chip-grid-4">
                ${availableWellCounts.map((wc) => `
                  <button type="button" class="lw-chip" aria-pressed="${filterState.wellCounts.has(wc)}" data-filter-well="${wc}">${wc}孔</button>
                `).join('')}
              </div>
            </details>
            <details ${isGroupOpen('bottom') ? 'open' : ''} data-fg="bottom" class="lw-filter-group">
              <summary>底部形状</summary>
              <div class="lw-chip-grid lw-chip-grid-3">
                ${[['v', 'V形'], ['u', 'U形'], ['flat', '方形']].map(([val, lbl]) => `
                  <button type="button" class="lw-chip" aria-pressed="${filterState.bottomShapes.has(val)}" data-filter-bottom="${val}">${lbl}</button>
                `).join('')}
              </div>
            </details>
            <details ${isGroupOpen('brand') ? 'open' : ''} data-fg="brand" class="lw-filter-group">
              <summary>制造商</summary>
              <div class="lw-chip-grid lw-chip-grid-2">
                ${availableBrands.map((b) => `
                  <button type="button" class="lw-chip" aria-pressed="${filterState.brands.has(b)}" data-filter-brand="${esc(b)}">${esc(b)}</button>
                `).join('')}
              </div>
            </details>
            <details ${isGroupOpen('grip') ? 'open' : ''} data-fg="grip" class="lw-filter-group">
              <summary>抓手兼容</summary>
              <div class="lw-chip-grid lw-chip-grid-3">
                ${[['all', '全部'], ['yes', '支持抓取'], ['no', '不支持']].map(([val, lbl]) => `
                  <button type="button" class="lw-chip" aria-pressed="${filterState.gripper === val}" data-filter-grip="${val}">${lbl}</button>
                `).join('')}
              </div>
            </details>
          </aside>
          <div class="lw-grid-area">
            ${renderGridAreaHTML(filtered)}
          </div>
        </div>
      </div>
    `;

    bindListEvents();
  }

  function bindListEvents() {
    const searchEl = rootEl.querySelector('#lwSearchInput');
    if (searchEl) {
      let composing = false;
      searchEl.addEventListener('compositionstart', () => {
        composing = true;
      });
      searchEl.addEventListener('compositionend', (e) => {
        composing = false;
        filterState.search = e.target.value;
        patchListResults();
      });
      searchEl.oninput = (e) => {
        if (composing || e.isComposing) return;
        filterState.search = e.target.value;
        patchListResults();
      };
    }

    rootEl.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.onclick = () => {
        filterState.category = btn.dataset.cat;
        renderList();
      };
    });

    rootEl.querySelector('#lwResetFilters')?.addEventListener('click', clearFilters);

    rootEl.querySelectorAll('[data-filter-well]').forEach((btn) => {
      btn.onclick = () => {
        const v = Number(btn.dataset.filterWell);
        if (filterState.wellCounts.has(v)) filterState.wellCounts.delete(v);
        else filterState.wellCounts.add(v);
        renderList();
      };
    });

    rootEl.querySelectorAll('[data-filter-bottom]').forEach((btn) => {
      btn.onclick = () => {
        const v = btn.dataset.filterBottom;
        if (filterState.bottomShapes.has(v)) filterState.bottomShapes.delete(v);
        else filterState.bottomShapes.add(v);
        renderList();
      };
    });

    rootEl.querySelectorAll('[data-filter-brand]').forEach((btn) => {
      btn.onclick = () => {
        const v = btn.dataset.filterBrand;
        if (filterState.brands.has(v)) filterState.brands.delete(v);
        else filterState.brands.add(v);
        renderList();
      };
    });

    rootEl.querySelectorAll('[data-filter-grip]').forEach((btn) => {
      btn.onclick = () => {
        filterState.gripper = btn.dataset.filterGrip;
        renderList();
      };
    });

    bindGridAreaEvents();
  }

  function cleanupDetailListeners() {
    if (scrollSpyObserver) {
      scrollSpyObserver.disconnect();
      scrollSpyObserver = null;
    }
    if (detailScrollContainer) {
      detailScrollContainer.onscroll = null;
      detailScrollContainer = null;
    }
  }

  function renderPanelCard({ id, title, headingRight = '', rows = [], diagrams = [], grid = false }) {
    return `
      <section id="lw-sec-${esc(id)}" class="lw-panel-card" data-section-id="${esc(id)}">
        <div class="lw-panel-main">
          <div class="lw-panel-head">
            <h3>${esc(title)}</h3>
            ${headingRight ? `<span>${esc(headingRight)}</span>` : ''}
          </div>
          <div class="lw-panel-rows${grid ? ' lw-panel-rows--grid' : ''}">
            ${rows.map((r) => `
              <div class="lw-metric-row${r.clickableLoad ? ' is-clickable' : ''}" ${r.clickableLoad ? `data-jump-labware="${esc(r.clickableLoad)}"` : ''}>
                <span class="lw-metric-label">${esc(r.label)}</span>
                <span class="lw-metric-value">${esc(r.value)}</span>
              </div>
            `).join('')}
          </div>
        </div>
        ${diagrams.length > 0 ? `
          <div class="lw-panel-diagrams">
            ${diagrams.map((d) => `<img src="assets/labware/detail/${esc(d)}" alt="" loading="lazy">`).join('')}
          </div>
        ` : ''}
      </section>
    `;
  }

  function resolveStackLabwareLabel(key) {
    if (byLoadName[key]) return LabwareDetailModel.resolveDisplayName(byLoadName[key], 'zh');
    if (stackingNames[key]?.zh) return stackingNames[key].zh;
    return key;
  }

  function openDetail(loadName) {
    if (lightbox?.open) lightbox.close();
    const def = byLoadName[loadName];
    if (!def) {
      renderList();
      return;
    }
    mode = 'detail';
    activeLoadName = loadName;
    activeSlide = 0;
    cleanupDetailListeners();
    rootEl.scrollTop = 0;

    const d = getDetail(def);
    const fmt = LabwareDetailModel.formatNum;
    const bottomShape = d.bottomShapes[0] || null;
    const bottomLabel = LabwareDetailModel.bottomShapeLabel(bottomShape);
    const stackLabwareEntries = Object.entries(d.stackingWithLabware);
    const stackModuleEntries = Object.entries(d.stackingWithModule);

    const sections = [
      { id: 'summary', label: '概要' },
      { id: 'plate', label: '板位面积' },
    ];
    if (d.fields.length > 0) {
      sections.push({ id: 'wells', label: '孔参数' });
      sections.push({ id: 'spacing', label: '间距参数' });
    }
    if (stackLabwareEntries.length > 0) sections.push({ id: 'stackLabware', label: '可堆叠耗材' });
    if (stackModuleEntries.length > 0) sections.push({ id: 'stackModule', label: '可堆叠模块' });

    const totalSlides = 2 + d.images.length;
    const linkVal = d.links[0] || '';

    rootEl.innerHTML = `
      <div class="lw-detail-shell">
        <div class="lw-detail-topbar">
          <div class="lw-topbar-left">
            <button type="button" id="lwBackToLib" class="lw-back-btn">← 返回耗材库</button>
            <div class="lw-detail-crumb" aria-label="当前位置">
              <span>${esc(LabwareDetailModel.categoryLabel(d.displayCategory))}</span>
              <span class="lw-crumb-sep" aria-hidden="true">/</span>
              <code title="${esc(d.apiName)}">${esc(d.apiName)}</code>
            </div>
          </div>
          <nav class="lw-detail-nav" aria-label="详情章节导航">
            ${sections.map((s, idx) => `
              <button type="button" class="lw-nav-item${idx === 0 ? ' is-active' : ''}" data-nav-sec="${esc(s.id)}">${esc(s.label)}</button>
            `).join('')}
          </nav>
          <button type="button" id="lwCopyDetailUri" class="lw-btn-copy-sm">复制 URI</button>
        </div>
        <div class="lw-detail-content">
          <section id="lw-sec-summary" class="lw-summary-section" data-section-id="summary">
            <div class="lw-overview-grid">
              <div class="lw-gallery-col">
                <div class="lw-stage-wrap">
                  <div id="lwSlide3D" class="lw-stage-slide">
                    <div id="lwViewerHost" class="lw-viewer-host" aria-label="${esc(d.displayName)} 三维模型展示"></div>
                    <div class="lw-viewer-toolbar">
                      <button type="button" data-view-preset="iso" title="等轴视角">等轴</button>
                      <button type="button" data-view-preset="top" title="俯视">俯视</button>
                      <button type="button" data-view-preset="front" title="正视">正视</button>
                      <button type="button" id="lwAutoRotateBtn" aria-pressed="true" title="自动旋转">旋转</button>
                      <button type="button" id="lwExpand3DBtn" title="放大 3D 模型">放大 ↗</button>
                    </div>
                    <div class="lw-viewer-hint">拖动旋转 · 滚轮缩放</div>
                  </div>
                  <div id="lwSlide2D" class="lw-stage-slide" hidden>
                    <div class="lw-stage-svg">${LabwareDetailModel.buildLabwareSchematicSVG(d)}</div>
                  </div>
                  ${d.images.map((img, i) => `
                    <div class="lw-stage-slide lw-stage-photo" data-slide-photo="${i}" hidden>
                      <button type="button" class="lw-photo-enlarge-btn" data-enlarge-photo="${esc(img)}" title="放大查看实物图">
                        <img src="${esc(img)}" alt="${esc(d.displayName)} 实物图 ${i + 1}">
                        <span class="lw-zoom-pill">点击放大 ↗</span>
                      </button>
                    </div>
                  `).join('')}
                  <button type="button" id="lwPrevSlide" class="lw-slide-arrow lw-arrow-prev" aria-label="上一项">‹</button>
                  <button type="button" id="lwNextSlide" class="lw-slide-arrow lw-arrow-next" aria-label="下一项">›</button>
                </div>
                <div class="lw-thumb-strip" role="tablist" aria-label="耗材视图切换">
                  <button type="button" class="lw-thumb is-active" data-slide-idx="0" role="tab" aria-selected="true">
                    <span class="lw-thumb-3d-badge">3D</span>
                    <small>3D 模型</small>
                  </button>
                  <button type="button" class="lw-thumb" data-slide-idx="1" role="tab" aria-selected="false">
                    <span class="lw-thumb-svg">${LabwareDetailModel.buildLabwareSchematicSVG(d)}</span>
                    <small>2D 平面图</small>
                  </button>
                  ${d.images.map((img, i) => `
                    <button type="button" class="lw-thumb" data-slide-idx="${2 + i}" role="tab" aria-selected="false">
                      <img src="${esc(img)}" alt="实物图 ${i + 1}">
                      <small>实物图${d.images.length > 1 ? ` ${i + 1}` : ''}</small>
                    </button>
                  `).join('')}
                </div>
              </div>
              <div class="lw-facts-col">
                <div class="lw-summary-title-block">
                  <span class="lw-cat-badge">${esc(LabwareDetailModel.categoryLabel(d.displayCategory))}</span>
                  <h1>${esc(d.displayName)}</h1>
                  ${d.displayNameEn && d.displayNameEn !== d.displayName ? `<p class="lw-sub-en">${esc(d.displayNameEn)}</p>` : ''}
                </div>
                <div class="lw-highlight-box">
                  <div class="lw-stat-col">
                    <b class="is-accent">${d.wellCount}</b>
                    <span>孔数量</span>
                  </div>
                  <div class="lw-stat-col">
                    <b>${fmt(d.maximumVolume)} µL</b>
                    <span>最大容量</span>
                  </div>
                  <div class="lw-stat-col lw-stat-shape">
                    <div>
                      <b>${esc(bottomLabel)}</b>
                      <span>底部形状</span>
                    </div>
                    ${bottomShape ? `
                      <div class="lw-bottom-icon">
                        <img src="assets/labware/detail/bottom_shape_${esc(bottomShape)}.png" alt="${esc(bottomLabel)}">
                      </div>
                    ` : ''}
                  </div>
                </div>
                <div class="lw-fact-list">
                  <div class="lw-fact-row">
                    <span>制造商</span>
                    <span>${esc(d.brand || '—')}</span>
                  </div>
                  <div class="lw-fact-row">
                    <span>抓手兼容</span>
                    <span>${d.isGripperCompatible ? '支持抓取' : '不支持'}</span>
                  </div>
                  <div class="lw-fact-row">
                    <span>制造编号</span>
                    <span>${esc(d.brandIds.join(', ') || '—')}</span>
                  </div>
                  <div class="lw-fact-row">
                    <span>网站</span>
                    ${linkVal ? `<button type="button" class="lw-link-copy" data-copy-text="${esc(linkVal)}">${esc(linkVal)}</button>` : `<span>—</span>`}
                  </div>
                </div>
                <div class="lw-api-box">
                  <span>API 名称</span>
                  <code title="${esc(d.apiName)}">${esc(d.apiName)}</code>
                  <button type="button" id="lwCopyApiBtn" aria-label="复制 API 名称" title="复制 API 名称">❐</button>
                </div>
              </div>
            </div>
          </section>

          <div class="lw-spec-grid">
            ${renderPanelCard({
              id: 'gripper',
              title: '是否可被抓手抓',
              headingRight: d.isGripperCompatible ? '是' : '否',
              rows: [
                { label: 'X-偏移', value: fmt(d.gripOffset.x) },
                { label: 'Y-偏移', value: fmt(d.gripOffset.y) },
                { label: 'Z-偏移', value: fmt(d.gripOffset.z) },
              ],
            })}

            ${renderPanelCard({
              id: 'plate',
              title: '板位面积',
              headingRight: '单位：mm',
              rows: [
                { label: '长度', value: fmt(d.dimensions.xDimension) },
                { label: '宽度', value: fmt(d.dimensions.yDimension) },
                { label: '高度', value: fmt(d.dimensions.zDimension) },
              ],
              diagrams: ['board_area.png', 'board_elevation_height.png'],
            })}

            ${d.fields.map((field, idx) => {
              const circular = field.shape === 'circular';
              const wellRows = [
                { label: field.isTiprack ? '吸头长度' : '深度', value: fmt(field.isTiprack ? field.tipLength : field.depth) },
                ...(circular
                  ? [{ label: '直径', value: fmt(field.diameter) }]
                  : [
                      { label: '长度', value: fmt(field.xDimension) },
                      { label: '宽度', value: fmt(field.yDimension) },
                    ]),
              ];
              const wellDiagrams = [
                field.isTiprack
                  ? 'tip_height.png'
                  : field.bottomShape === 'flat'
                    ? 'well_plate_bottom_shape_flat.png'
                    : field.bottomShape === 'v'
                      ? 'well_plate_bottom_shape_vbottom.png'
                      : 'well_plate_bottom_shape_round.png',
                circular ? 'shape_side_circular.png' : 'shape_side_rectangular.png',
              ];
              const spacingRows = [
                { label: 'X-偏移', value: fmt(field.offsetX) },
                { label: 'Y-偏移', value: fmt(field.offsetY) },
                { label: '列间距', value: fmt(field.spacingX, '—') },
                { label: '行间距', value: fmt(field.spacingY, '—') },
              ];
              const spacingDiagrams = [
                field.displayCategory === 'reservoir'
                  ? 'reservoir_offset.png'
                  : circular ? 'circular_offset.png' : 'rectangular_offset.png',
                circular ? 'circular_well_spacing.png' : 'rectangular_well_spacing.png',
              ];
              return `
                ${d.fields.length > 1 ? `<h2 class="lw-region-heading">区域 ${idx + 1}${field.name ? ` · ${esc(field.name)}` : ''}</h2>` : ''}
                ${renderPanelCard({
                  id: idx === 0 ? 'wells' : `wells-${idx + 1}`,
                  title: '孔参数',
                  headingRight: '单位：mm',
                  rows: wellRows,
                  diagrams: wellDiagrams,
                })}
                ${renderPanelCard({
                  id: idx === 0 ? 'spacing' : `spacing-${idx + 1}`,
                  title: '间距参数',
                  headingRight: '单位：mm',
                  rows: spacingRows,
                  diagrams: spacingDiagrams,
                })}
              `;
            }).join('')}

            ${stackLabwareEntries.length > 0 ? renderPanelCard({
              id: 'stackLabware',
              title: '可堆叠耗材',
              grid: true,
              rows: stackLabwareEntries.map(([k, coords]) => ({
                label: resolveStackLabwareLabel(k),
                value: `X: ${fmt(coords?.x)}mm   Y: ${fmt(coords?.y)}mm   Z: ${fmt(coords?.z)}mm`,
                clickableLoad: byLoadName[k] ? k : null,
              })),
            }) : ''}

            ${stackModuleEntries.length > 0 ? renderPanelCard({
              id: 'stackModule',
              title: '可堆叠模块',
              grid: true,
              rows: stackModuleEntries.map(([k, coords]) => ({
                label: LabwareDetailModel.moduleLabel(k),
                value: `X: ${fmt(coords?.x)}mm   Y: ${fmt(coords?.y)}mm   Z: ${fmt(coords?.z)}mm`,
              })),
            }) : ''}
          </div>
        </div>
      </div>
    `;

    viewerInlineHost = rootEl.querySelector('#lwViewerHost');
    try {
      if (!viewer) {
        viewer = createLabware3DViewer(viewerInlineHost);
        viewer.setAutoRotateCallback((val) => {
          const btn = rootEl.querySelector('#lwAutoRotateBtn');
          if (btn) btn.setAttribute('aria-pressed', String(val));
        });
      } else {
        viewer.attachHost(viewerInlineHost);
      }
      viewer.setActive(!rootEl.hidden && activeSlide === 0);
      viewer.loadDefinition(def);
    } catch (err) {
      console.error('[LabwareLibrary] 3D viewer initialization failed:', err);
      if (viewerInlineHost) {
        viewerInlineHost.innerHTML = '<div class="lw-empty" role="alert"><p>3D 模型预览需要支持 WebGL 的浏览器，可切换至 2D 平面图或实物图查看。</p></div>';
      }
      const expandBtn = rootEl.querySelector('#lwExpand3DBtn');
      if (expandBtn) expandBtn.disabled = true;
    }

    bindDetailEvents(d, totalSlides);
  }

  function switchSlide(index, totalSlides) {
    activeSlide = ((index % totalSlides) + totalSlides) % totalSlides;
    const s3d = rootEl.querySelector('#lwSlide3D');
    const s2d = rootEl.querySelector('#lwSlide2D');
    const photoSlides = rootEl.querySelectorAll('[data-slide-photo]');
    if (s3d) s3d.hidden = activeSlide !== 0;
    if (s2d) s2d.hidden = activeSlide !== 1;
    photoSlides.forEach((el) => {
      el.hidden = Number(el.dataset.slidePhoto) !== activeSlide - 2;
    });
    if (viewer) {
      viewer.setActive(activeSlide === 0);
      if (activeSlide === 0) viewer.resize();
    }
    rootEl.querySelectorAll('.lw-thumb').forEach((btn) => {
      const sel = Number(btn.dataset.slideIdx) === activeSlide;
      btn.classList.toggle('is-active', sel);
      btn.setAttribute('aria-selected', String(sel));
    });
  }

  function openPhotoLightbox(imgSrc, title) {
    if (!lightbox) return;
    lightbox.innerHTML = `
      <div class="lw-lb-head">
        <h3>${esc(title)} · 实物图</h3>
        <button type="button" id="lwCloseLb">关闭</button>
      </div>
      <div class="lw-lb-photo-body">
        <img id="lwLbImg" src="${esc(imgSrc)}" alt="${esc(title)}">
      </div>
    `;
    lightbox.showModal();
    lightbox.querySelector('#lwCloseLb').onclick = () => lightbox.close();
  }

  function open3DLightbox(title) {
    if (!lightbox || !viewer) return;
    lightbox.innerHTML = `
      <div class="lw-lb-head">
        <h3>${esc(title)} · 3D 交互模型</h3>
        <div class="lw-lb-controls">
          <button type="button" data-lb-preset="iso">等轴</button>
          <button type="button" data-lb-preset="top">俯视</button>
          <button type="button" data-lb-preset="front">正视</button>
          <button type="button" data-lb-preset="side">侧视</button>
          <button type="button" data-lb-preset="reset">重置</button>
          <button type="button" id="lwCloseLb">关闭</button>
        </div>
      </div>
      <div id="lwLb3DHost" class="lw-lb-3d-host"></div>
    `;
    const lbHost = lightbox.querySelector('#lwLb3DHost');
    lightbox.showModal();
    viewer.attachHost(lbHost);
    viewer.setActive(true);
    viewer.resize();

    lightbox.querySelectorAll('[data-lb-preset]').forEach((b) => {
      b.onclick = () => viewer.setPreset(b.dataset.lbPreset);
    });
    lightbox.querySelector('#lwCloseLb').onclick = () => lightbox.close();
  }

  lightbox?.addEventListener('close', () => {
    if (viewer && viewerInlineHost && mode === 'detail') {
      viewer.attachHost(viewerInlineHost);
      const shouldRun = !rootEl.hidden && activeSlide === 0;
      viewer.setActive(shouldRun);
      if (shouldRun) viewer.resize();
    }
  });
  lightbox?.addEventListener('click', (e) => {
    if (e.target === lightbox) lightbox.close();
  });

  function bindDetailEvents(detail, totalSlides) {
    rootEl.querySelector('#lwBackToLib')?.addEventListener('click', () => {
      renderList();
      onRouteChange?.('#labware-library');
    });
    rootEl.querySelector('#lwCopyDetailUri')?.addEventListener('click', () => copyText(detail.uri));
    rootEl.querySelector('#lwCopyApiBtn')?.addEventListener('click', () => copyText(detail.apiName));
    rootEl.querySelectorAll('[data-copy-text]').forEach((btn) => {
      btn.onclick = () => copyText(btn.dataset.copyText);
    });

    rootEl.querySelector('#lwPrevSlide')?.addEventListener('click', () => switchSlide(activeSlide - 1, totalSlides));
    rootEl.querySelector('#lwNextSlide')?.addEventListener('click', () => switchSlide(activeSlide + 1, totalSlides));
    rootEl.querySelectorAll('.lw-thumb').forEach((btn) => {
      btn.onclick = () => switchSlide(Number(btn.dataset.slideIdx), totalSlides);
    });

    rootEl.querySelectorAll('[data-view-preset]').forEach((btn) => {
      btn.onclick = () => viewer?.setPreset(btn.dataset.viewPreset);
    });
    const autoBtn = rootEl.querySelector('#lwAutoRotateBtn');
    if (autoBtn && viewer) {
      autoBtn.setAttribute('aria-pressed', String(viewer.autoRotate));
      autoBtn.onclick = () => {
        const next = !viewer.autoRotate;
        viewer.setAutoRotate(next);
        autoBtn.setAttribute('aria-pressed', String(next));
      };
    }
    rootEl.querySelector('#lwExpand3DBtn')?.addEventListener('click', () => open3DLightbox(detail.displayName));
    rootEl.querySelectorAll('[data-enlarge-photo]').forEach((btn) => {
      btn.onclick = () => openPhotoLightbox(btn.dataset.enlargePhoto, detail.displayName);
    });

    // Stackable labware cross-links
    rootEl.querySelectorAll('[data-jump-labware]').forEach((el) => {
      el.onclick = () => {
        const ln = el.dataset.jumpLabware;
        openDetail(ln);
        onRouteChange?.(`#labware/${ln}`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });

    // Section navigation + scroll spy
    const navButtons = Array.from(rootEl.querySelectorAll('[data-nav-sec]'));
    const setActiveNav = (id) => {
      navButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.navSec === id));
    };
    navButtons.forEach((btn) => {
      btn.onclick = () => {
        const targetId = btn.dataset.navSec;
        setActiveNav(targetId);
        const sec = rootEl.querySelector(`#lw-sec-${targetId}`);
        sec?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });

    if ('IntersectionObserver' in window) {
      const tracked = Array.from(rootEl.querySelectorAll('[data-section-id]')).filter((el) =>
        ['summary', 'plate', 'wells', 'spacing', 'stackLabware', 'stackModule'].includes(el.dataset.sectionId),
      );
      scrollSpyObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (visible.length > 0) {
            const sid = visible[0].target.dataset.sectionId;
            setActiveNav(sid === 'gripper' ? 'summary' : sid);
          }
        },
        { rootMargin: '-80px 0px -60% 0px', threshold: 0.01 },
      );
      tracked.forEach((el) => scrollSpyObserver.observe(el));
    }
  }

  function setVisible(visible) {
    rootEl.hidden = !visible;
    if (!visible) {
      if (lightbox?.open) lightbox.close();
      viewer?.setActive(false);
    } else if (mode === 'detail' && activeSlide === 0) {
      viewer?.setActive(true);
      viewer?.resize();
    } else if (mode === 'list' && !rootEl.firstElementChild) {
      renderList();
    }
  }

  renderList();

  return {
    openList: () => {
      renderList();
    },
    openDetail,
    setVisible,
    hasLabware: (ln) => Boolean(byLoadName[ln]),
    dispose: () => {
      cleanupDetailListeners();
      viewer?.dispose();
    },
  };
}
