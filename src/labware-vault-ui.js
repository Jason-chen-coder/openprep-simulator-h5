// In-Lab 3D Labware Vault Inspector (Catalog filter + full consumable data details synced with 3D vault)
function createLabwareVaultUI(sceneHostEl, options = {}) {
  const {
    onFocusVault,
    onSelectItem,
    onFilterChange,
    onClose,
    onRouteChange,
    onToast,
    getSlotMeta,
  } = options;

  const catalog = typeof LABWARE_CATALOG !== "undefined" ? LABWARE_CATALOG : window.LABWARE_CATALOG;
  const items = Array.isArray(catalog?.items) ? catalog.items : [];
  const byLoadName = catalog?.byLoadName || {};
  const stackingNames = catalog?.stackingDisplayNames || {};
  const lightbox = document.getElementById("labwareLightbox");

  const parsedCache = new Map();
  function getDetail(def) {
    const ln = def?.parameters?.loadName;
    if (!ln) return null;
    if (!parsedCache.has(ln)) {
      parsedCache.set(ln, LabwareDetailModel.parseLabwareDetail(def));
    }
    return parsedCache.get(ln);
  }

  const allDetails = items.map(getDetail).filter(Boolean);
  const availableWellCounts = Array.from(new Set(allDetails.map((d) => d.wellCount))).sort((a, b) => a - b);
  const availableBrands = Array.from(new Set(allDetails.map((d) => d.brand).filter(Boolean))).sort();

  const CATEGORY_TABS = [
    { id: "all", label: "全部" },
    { id: "tipRack", label: "吸头" },
    { id: "wellPlate", label: "孔板" },
    { id: "aluminumBlock", label: "铝块" },
    { id: "reservoir", label: "试剂槽" },
    { id: "tube", label: "试管" },
    { id: "adapter", label: "适配器" },
  ];

  const filterState = {
    category: "all",
    search: "",
    wellCounts: new Set(),
    bottomShapes: new Set(),
    brands: new Set(),
    gripper: "all",
  };

  let open = false;
  let mode = "list"; // "list" | "detail"
  let activeLoadName = null;
  let activeMediaIdx = 0; // 0: 2D SVG, 1..N: product photos
  let filterExpanded = false;
  let turntableViewer = null;

  // Root floating liquid-glass inspector panel (non-blocking so user can orbit & click the 3D vault!)
  const panel = document.createElement("aside");
  panel.id = "vaultInspector";
  panel.className = "vault-inspector";
  panel.setAttribute("aria-label", "3D 耗材库与数据详情");
  panel.hidden = true;
  sceneHostEl.append(panel);

  // Floating 3D hover tooltip for the 67 consumables on the vault shelves
  const hoverTip = document.createElement("div");
  hoverTip.id = "vaultHoverTip";
  hoverTip.className = "vault-hover-tip";
  hoverTip.hidden = true;
  sceneHostEl.append(hoverTip);

  function esc(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  const fmt = (v, fallback = "0") => LabwareDetailModel.formatNum(v, fallback);

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } finally {
        ta.remove();
      }
    }
    onToast?.("已复制到剪贴板");
  }

  function hasActiveFilters() {
    return (
      filterState.category !== "all" ||
      filterState.search.trim() !== "" ||
      filterState.wellCounts.size > 0 ||
      filterState.bottomShapes.size > 0 ||
      filterState.brands.size > 0 ||
      filterState.gripper !== "all"
    );
  }

  function getFilteredDetails() {
    const q = filterState.search.trim().toLowerCase();
    return allDetails.filter((d) => {
      if (filterState.category !== "all" && d.displayCategory !== filterState.category) return false;
      if (filterState.wellCounts.size > 0 && !filterState.wellCounts.has(d.wellCount)) return false;
      if (filterState.bottomShapes.size > 0 && !d.bottomShapes.some((b) => filterState.bottomShapes.has(b))) return false;
      if (filterState.brands.size > 0 && !filterState.brands.has(d.brand)) return false;
      if (filterState.gripper === "yes" && !d.isGripperCompatible) return false;
      if (filterState.gripper === "no" && d.isGripperCompatible) return false;
      if (q) {
        const hay = `${d.displayName} ${d.displayNameEn} ${d.apiName} ${d.brand} ${d.brandIds.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function notify3DFilter(filtered) {
    if (!hasActiveFilters()) {
      onFilterChange?.(null);
    } else {
      onFilterChange?.(filtered.map((d) => d.apiName));
    }
  }

  function resolveStackLabwareLabel(loadName) {
    if (stackingNames[loadName]) return stackingNames[loadName];
    if (byLoadName[loadName]) return LabwareDetailModel.resolveDisplayName(byLoadName[loadName], "zh");
    return loadName;
  }

  function renderSpecCard({ title, headingRight = "", rows = [], diagrams = [], grid = false }) {
    if (rows.length === 0) return "";
    return `
      <section class="vi-spec-card">
        <div class="vi-spec-head">
          <h3>${esc(title)}</h3>
          ${headingRight ? `<span>${esc(headingRight)}</span>` : ""}
        </div>
        ${grid
          ? `<div class="vi-stack-list">
              ${rows.map((r) => `
                <div class="vi-stack-item${r.clickableLoad ? " is-clickable" : ""}" ${r.clickableLoad ? `data-vi-jump="${esc(r.clickableLoad)}" tabindex="0" role="button"` : ""}>
                  <strong>${esc(r.label)}</strong>
                  <span>${esc(r.value)}</span>
                </div>
              `).join("")}
            </div>`
          : `<div class="vi-spec-body">
              <dl class="vi-spec-rows">
                ${rows.map((r) => `
                  <div class="vi-spec-row">
                    <dt>${esc(r.label)}</dt>
                    <dd>${esc(r.value)}</dd>
                  </div>
                `).join("")}
              </dl>
              ${diagrams.length > 0 ? `
                <div class="vi-spec-diagrams">
                  ${diagrams.map((img) => `<img loading="lazy" src="assets/labware/detail/${esc(img)}" alt="${esc(title)} 示意图">`).join("")}
                </div>
              ` : ""}
            </div>`}
      </section>
    `;
  }

  function renderListItemsHTML(filtered) {
    if (filtered.length === 0) {
      return `
        <div class="vi-empty">
          <p>没有找到符合条件的实验耗材</p>
          <button type="button" id="viEmptyReset" class="vi-btn-primary">清空筛选条件</button>
        </div>
      `;
    }
    return `
      <div class="vi-item-list">
        ${filtered.map((d) => {
          const meta = getSlotMeta?.(d.apiName);
          const bayTag = meta ? `B${meta.shelfCode}-${String(meta.slotNumber).padStart(2, "0")}` : "";
          const dims = `${fmt(d.dimensions.xDimension)}×${fmt(d.dimensions.yDimension)}×${fmt(d.dimensions.zDimension)} mm`;
          const thumbUrl = d.images[0] || "";
          const isSelected = activeLoadName === d.apiName;
          return `
            <button type="button" class="vi-item-row${isSelected ? " is-selected" : ""}" data-vi-open="${esc(d.apiName)}">
              <span class="vi-item-thumb">
                ${thumbUrl
                  ? `<img loading="lazy" src="${esc(thumbUrl)}" alt="">`
                  : `<span class="vi-item-svg">${LabwareDetailModel.buildLabwareSchematicSVG(d)}</span>`}
              </span>
              <span class="vi-item-info">
                <span class="vi-item-top">
                  <span class="vi-cat-chip">${esc(LabwareDetailModel.categoryLabel(d.displayCategory))}</span>
                  ${bayTag ? `<span class="vi-bay-chip">${esc(bayTag)}</span>` : ""}
                  <span class="vi-dim-chip">${d.wellCount}孔</span>
                </span>
                <strong title="${esc(d.displayName)}">${esc(d.displayName)}</strong>
                <small>${esc(dims)}${d.isGripperCompatible ? " · 支持抓手" : ""}</small>
              </span>
              <span class="vi-item-arrow" aria-hidden="true">›</span>
            </button>
          `;
        }).join("")}
      </div>
    `;
  }

  function bindListEvents() {
    panel.querySelector("#viCloseBtn")?.addEventListener("click", () => {
      closePanel();
      onClose?.();
    });
    panel.querySelector("#viRefocusVault")?.addEventListener("click", () => {
      activeLoadName = null;
      onFocusVault?.();
    });

    const searchInput = panel.querySelector("#viSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        filterState.search = searchInput.value;
        patchListResults();
      });
    }

    panel.querySelectorAll("[data-vi-cat]").forEach((btn) => {
      btn.onclick = () => {
        filterState.category = btn.dataset.viCat;
        renderList();
      };
    });

    panel.querySelector("#viToggleFilters")?.addEventListener("click", () => {
      filterExpanded = !filterExpanded;
      renderList();
    });

    panel.querySelector("#viResetFilters")?.addEventListener("click", clearFilters);

    panel.querySelectorAll("[data-vi-well]").forEach((btn) => {
      btn.onclick = () => {
        const v = Number(btn.dataset.viWell);
        if (filterState.wellCounts.has(v)) filterState.wellCounts.delete(v);
        else filterState.wellCounts.add(v);
        renderList();
      };
    });
    panel.querySelectorAll("[data-vi-bottom]").forEach((btn) => {
      btn.onclick = () => {
        const v = btn.dataset.viBottom;
        if (filterState.bottomShapes.has(v)) filterState.bottomShapes.delete(v);
        else filterState.bottomShapes.add(v);
        renderList();
      };
    });
    panel.querySelectorAll("[data-vi-brand]").forEach((btn) => {
      btn.onclick = () => {
        const v = btn.dataset.viBrand;
        if (filterState.brands.has(v)) filterState.brands.delete(v);
        else filterState.brands.add(v);
        renderList();
      };
    });
    panel.querySelectorAll("[data-vi-grip]").forEach((btn) => {
      btn.onclick = () => {
        filterState.gripper = btn.dataset.viGrip;
        renderList();
      };
    });

    bindListRowClicks();
  }

  function bindListRowClicks() {
    panel.querySelector("#viEmptyReset")?.addEventListener("click", clearFilters);
    panel.querySelectorAll("[data-vi-open]").forEach((btn) => {
      btn.onclick = () => {
        const ln = btn.dataset.viOpen;
        openDetail(ln, { notifyScene: true, updateRoute: true });
      };
    });
  }

  function patchListResults() {
    const filtered = getFilteredDetails();
    notify3DFilter(filtered);
    const badge = panel.querySelector(".vi-count-badge");
    if (badge) badge.textContent = `${filtered.length} / ${allDetails.length}`;
    const listWrap = panel.querySelector(".vi-list-wrap");
    if (listWrap) {
      listWrap.innerHTML = renderListItemsHTML(filtered);
      bindListRowClicks();
    }
  }

  function clearFilters() {
    filterState.category = "all";
    filterState.search = "";
    filterState.wellCounts.clear();
    filterState.bottomShapes.clear();
    filterState.brands.clear();
    filterState.gripper = "all";
    renderList();
  }

  function renderList() {
    mode = "list";
    const filtered = getFilteredDetails();
    notify3DFilter(filtered);

    const catCounts = { all: allDetails.length };
    for (const d of allDetails) {
      catCounts[d.displayCategory] = (catCounts[d.displayCategory] || 0) + 1;
    }

    const activeFilterCount =
      filterState.wellCounts.size +
      filterState.bottomShapes.size +
      filterState.brands.size +
      (filterState.gripper !== "all" ? 1 : 0);

    panel.innerHTML = `
      <div class="vi-header">
        <div class="vi-title-wrap">
          <small class="vi-kicker">3D LABWARE VAULT · 实景耗材柜</small>
          <h2>耗材库 <span class="vi-count-badge">${filtered.length} / ${allDetails.length}</span></h2>
        </div>
        <div class="vi-head-actions">
          <button type="button" id="viRefocusVault" class="vi-icon-btn" title="回正耗材柜总览">总览</button>
          <button type="button" id="viCloseBtn" class="vi-close-btn" aria-label="退出耗材库">返回实验室 ✕</button>
        </div>
      </div>

      <div class="vi-controls">
        <div class="vi-search-row">
          <label class="vi-search">
            <span aria-hidden="true">⌕</span>
            <input id="viSearchInput" type="search" value="${esc(filterState.search)}" placeholder="搜索名称 / API / 品牌" aria-label="搜索耗材">
          </label>
          <button type="button" id="viToggleFilters" class="vi-filter-toggle${filterExpanded || activeFilterCount > 0 ? " is-active" : ""}" aria-expanded="${filterExpanded}">
            筛选${activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </button>
          ${hasActiveFilters() ? `<button type="button" id="viResetFilters" class="vi-reset-btn">重置</button>` : ""}
        </div>

        <div class="vi-cat-tabs" role="tablist" aria-label="耗材分类">
          ${CATEGORY_TABS.map((t) => {
            const count = catCounts[t.id] || 0;
            const selected = filterState.category === t.id;
            return `<button type="button" class="vi-cat-tab" role="tab" aria-selected="${selected}" data-vi-cat="${esc(t.id)}">${esc(t.label)}<span>${count}</span></button>`;
          }).join("")}
        </div>

        ${filterExpanded ? `
          <div class="vi-filter-drawer">
            <div class="vi-fg">
              <span class="vi-fg-label">孔数量</span>
              <div class="vi-chip-wrap">
                ${availableWellCounts.map((wc) => `
                  <button type="button" class="vi-chip" aria-pressed="${filterState.wellCounts.has(wc)}" data-vi-well="${wc}">${wc}</button>
                `).join("")}
              </div>
            </div>
            <div class="vi-fg">
              <span class="vi-fg-label">底部形状</span>
              <div class="vi-chip-wrap">
                ${[
                  ["flat", "方形"],
                  ["u", "U形"],
                  ["v", "V形"],
                ].map(([code, lbl]) => `
                  <button type="button" class="vi-chip" aria-pressed="${filterState.bottomShapes.has(code)}" data-vi-bottom="${code}">${lbl}</button>
                `).join("")}
              </div>
            </div>
            <div class="vi-fg">
              <span class="vi-fg-label">抓手兼容</span>
              <div class="vi-chip-wrap">
                ${[
                  ["all", "全部"],
                  ["yes", "支持抓取"],
                  ["no", "不支持"],
                ].map(([code, lbl]) => `
                  <button type="button" class="vi-chip" aria-pressed="${filterState.gripper === code}" data-vi-grip="${code}">${lbl}</button>
                `).join("")}
              </div>
            </div>
            <div class="vi-fg">
              <span class="vi-fg-label">制造商</span>
              <div class="vi-chip-wrap">
                ${availableBrands.map((b) => `
                  <button type="button" class="vi-chip" aria-pressed="${filterState.brands.has(b)}" data-vi-brand="${esc(b)}">${esc(b)}</button>
                `).join("")}
              </div>
            </div>
          </div>
        ` : ""}
      </div>

      <div class="vi-tip-bar">直接点击左侧 3D 柜中任意耗材，或在下方点选查看数据详情</div>
      <div class="vi-scroll-body">
        <div class="vi-list-wrap">${renderListItemsHTML(filtered)}</div>
      </div>
    `;

    bindListEvents();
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
    lightbox.querySelector("#lwCloseLb").onclick = () => lightbox.close();
  }

  function openStandalone3DLightbox(def, title) {
    if (!lightbox || typeof createLabware3DViewer !== "function") return;
    lightbox.innerHTML = `
      <div class="lw-lb-head">
        <h3>${esc(title)} · 360° 独立检视台</h3>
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
    const lbHost = lightbox.querySelector("#lwLb3DHost");
    lightbox.showModal();
    try {
      if (!turntableViewer) {
        turntableViewer = createLabware3DViewer(lbHost);
      } else {
        turntableViewer.attachHost(lbHost);
      }
      turntableViewer.loadDefinition(def);
      turntableViewer.setActive(true);
      turntableViewer.resize();
    } catch (err) {
      console.error("[VaultUI] Standalone 3D turntable failed:", err);
      lbHost.innerHTML = `<div class="lw-empty"><p>独立 3D 检视初始化失败，请直接在左侧 3D 实验室中旋转查看。</p></div>`;
    }
    lightbox.querySelectorAll("[data-lb-preset]").forEach((b) => {
      b.onclick = () => turntableViewer?.setPreset(b.dataset.lbPreset);
    });
    lightbox.querySelector("#lwCloseLb").onclick = () => lightbox.close();
  }

  lightbox?.addEventListener("close", () => {
    turntableViewer?.setActive(false);
  });
  lightbox?.addEventListener("click", (e) => {
    if (e.target === lightbox) lightbox.close();
  });

  function renderDetail(loadName) {
    const def = byLoadName[loadName];
    if (!def) {
      renderList();
      return;
    }
    mode = "detail";
    activeLoadName = loadName;
    activeMediaIdx = 0;

    const d = getDetail(def);
    const meta = getSlotMeta?.(loadName);
    const bayText = meta ? `BAY ${meta.shelfCode} · ${meta.shelfTitle} #${String(meta.slotNumber).padStart(2, "0")}` : LabwareDetailModel.categoryLabel(d.displayCategory);

    const filtered = getFilteredDetails();
    const navPool = filtered.some((item) => item.apiName === loadName) ? filtered : allDetails;
    const curIdx = navPool.findIndex((item) => item.apiName === loadName);
    const prevItem = navPool.length > 1 ? navPool[(curIdx - 1 + navPool.length) % navPool.length] : null;
    const nextItem = navPool.length > 1 ? navPool[(curIdx + 1) % navPool.length] : null;

    const bottomShape = d.bottomShapes[0] || null;
    const bottomLabel = d.bottomShapes.length
      ? d.bottomShapes.map(LabwareDetailModel.bottomShapeLabel).join(" / ")
      : "—";
    const linkVal = (Array.isArray(d.links) ? d.links[0] : "") || "";
    const stackLabwareEntries = Object.entries(d.stackingOffsetWithLabware || {});
    const stackModuleEntries = Object.entries(d.stackingOffsetWithModule || {});

    panel.innerHTML = `
      <div class="vi-header">
        <button type="button" id="viBackList" class="vi-back-btn">← 返回列表</button>
        <div class="vi-nav-step">
          ${prevItem ? `<button type="button" id="viPrevItem" class="vi-icon-btn" title="上一件：${esc(prevItem.displayName)}">‹</button>` : ""}
          <span>${curIdx + 1} / ${navPool.length}</span>
          ${nextItem ? `<button type="button" id="viNextItem" class="vi-icon-btn" title="下一件：${esc(nextItem.displayName)}">›</button>` : ""}
        </div>
        <button type="button" id="viCloseBtn" class="vi-close-btn" aria-label="退出耗材库">✕</button>
      </div>

      <div class="vi-scroll-body vi-detail-scroll">
        <div class="vi-detail-hero">
          <div class="vi-hero-badges">
            <span class="vi-bay-pill">${esc(bayText)}</span>
            <span class="vi-cat-chip">${esc(LabwareDetailModel.categoryLabel(d.displayCategory))}</span>
          </div>
          <h2 class="vi-detail-title">${esc(d.displayName)}</h2>
          ${d.displayNameEn && d.displayNameEn !== d.displayName ? `<p class="vi-detail-sub">${esc(d.displayNameEn)}</p>` : ""}

          <div class="vi-quick-actions">
            <button type="button" id="viOpen3DLightbox" class="vi-btn-accent">360° 独立检视台 ↗</button>
            <button type="button" id="viCopyUri" class="vi-btn-ghost">复制 URI</button>
            <button type="button" id="viFocus3DShelf" class="vi-btn-ghost">聚焦 3D</button>
          </div>
        </div>

        <div class="vi-media-box">
          <div class="vi-media-stage">
            <div class="vi-media-pane" data-vi-media-pane="0">
              <div class="vi-svg-stage">${LabwareDetailModel.buildLabwareSchematicSVG(d)}</div>
            </div>
            ${d.images.map((img, i) => `
              <div class="vi-media-pane vi-photo-pane" data-vi-media-pane="${i + 1}" hidden>
                <button type="button" class="vi-photo-btn" data-vi-enlarge="${esc(img)}" title="点击放大实物图">
                  <img src="${esc(img)}" alt="${esc(d.displayName)} 实物图 ${i + 1}">
                  <span>放大实物图 ↗</span>
                </button>
              </div>
            `).join("")}
          </div>
          <div class="vi-media-tabs" role="tablist" aria-label="平面图与实物图切换">
            <button type="button" class="vi-media-tab is-active" data-vi-media-tab="0" aria-selected="true">2D 孔位图</button>
            ${d.images.map((_, i) => `
              <button type="button" class="vi-media-tab" data-vi-media-tab="${i + 1}" aria-selected="false">实物图${d.images.length > 1 ? ` ${i + 1}` : ""}</button>
            `).join("")}
          </div>
        </div>

        <div class="vi-highlight-strip">
          <div class="vi-stat">
            <b class="is-accent">${d.wellCount}</b>
            <span>孔数量</span>
          </div>
          <div class="vi-stat">
            <b>${fmt(d.maximumVolume)} µL</b>
            <span>最大容量</span>
          </div>
          <div class="vi-stat vi-stat-shape">
            <div>
              <b>${esc(bottomLabel)}</b>
              <span>底部形状</span>
            </div>
            ${bottomShape ? `<img src="assets/labware/detail/bottom_shape_${esc(bottomShape)}.png" alt="${esc(bottomLabel)}">` : ""}
          </div>
        </div>

        <div class="vi-fact-card">
          <div class="vi-fact-row"><span>制造商</span><span>${esc(d.brand || "—")}</span></div>
          <div class="vi-fact-row"><span>抓手兼容</span><span class="${d.isGripperCompatible ? "is-ok" : ""}">${d.isGripperCompatible ? "支持抓取" : "不支持"}</span></div>
          <div class="vi-fact-row"><span>制造编号</span><span>${esc(d.brandIds.join(", ") || "—")}</span></div>
          <div class="vi-fact-row">
            <span>网站</span>
            ${linkVal ? `<button type="button" class="vi-link-copy" data-vi-copy="${esc(linkVal)}">${esc(linkVal)}</button>` : `<span>—</span>`}
          </div>
          <div class="vi-api-bar">
            <span>API</span>
            <code title="${esc(d.apiName)}">${esc(d.apiName)}</code>
            <button type="button" id="viCopyApi" title="复制 API 名称">复制</button>
          </div>
        </div>

        <div class="vi-spec-stack">
          ${renderSpecCard({
            title: "是否可被抓手抓",
            headingRight: d.isGripperCompatible ? "是" : "否",
            rows: [
              { label: "X-偏移", value: `${fmt(d.gripOffset.x)} mm` },
              { label: "Y-偏移", value: `${fmt(d.gripOffset.y)} mm` },
              { label: "Z-偏移", value: `${fmt(d.gripOffset.z)} mm` },
            ],
          })}

          ${renderSpecCard({
            title: "板位面积",
            headingRight: "单位：mm",
            rows: [
              { label: "长度 (X)", value: fmt(d.dimensions.xDimension) },
              { label: "宽度 (Y)", value: fmt(d.dimensions.yDimension) },
              { label: "高度 (Z)", value: fmt(d.dimensions.zDimension) },
            ],
            diagrams: ["board_area.png", "board_elevation_height.png"],
          })}

          ${d.fields.map((field, idx) => {
            const circular = field.shape === "circular";
            const wellRows = [
              { label: field.isTiprack ? "吸头长度" : "深度", value: fmt(field.isTiprack ? field.tipLength : field.depth) },
              ...(circular
                ? [{ label: "直径", value: fmt(field.diameter) }]
                : [
                    { label: "长度", value: fmt(field.xDimension) },
                    { label: "宽度", value: fmt(field.yDimension) },
                  ]),
            ];
            const wellDiagrams = [
              field.isTiprack
                ? "tip_height.png"
                : field.bottomShape === "flat"
                  ? "well_plate_bottom_shape_flat.png"
                  : field.bottomShape === "v"
                    ? "well_plate_bottom_shape_vbottom.png"
                    : "well_plate_bottom_shape_round.png",
              circular ? "shape_side_circular.png" : "shape_side_rectangular.png",
            ];
            const spacingRows = [
              { label: "X-偏移", value: fmt(field.offsetX) },
              { label: "Y-偏移", value: fmt(field.offsetY) },
              { label: "列间距", value: fmt(field.spacingX, "—") },
              { label: "行间距", value: fmt(field.spacingY, "—") },
            ];
            const spacingDiagrams = [
              field.displayCategory === "reservoir"
                ? "reservoir_offset.png"
                : circular ? "circular_offset.png" : "rectangular_offset.png",
              circular ? "circular_well_spacing.png" : "rectangular_well_spacing.png",
            ];
            return `
              ${d.fields.length > 1 ? `<div class="vi-region-tag">区域 ${idx + 1}${field.name ? ` · ${esc(field.name)}` : ""}</div>` : ""}
              ${renderSpecCard({
                title: "孔参数",
                headingRight: "单位：mm",
                rows: wellRows,
                diagrams: wellDiagrams,
              })}
              ${renderSpecCard({
                title: "间距参数",
                headingRight: "单位：mm",
                rows: spacingRows,
                diagrams: spacingDiagrams,
              })}
            `;
          }).join("")}

          ${stackLabwareEntries.length > 0 ? renderSpecCard({
            title: "可堆叠耗材",
            headingRight: `${stackLabwareEntries.length} 项`,
            grid: true,
            rows: stackLabwareEntries.map(([k, coords]) => ({
              label: resolveStackLabwareLabel(k),
              value: `X:${fmt(coords?.x)}  Y:${fmt(coords?.y)}  Z:${fmt(coords?.z)} mm`,
              clickableLoad: byLoadName[k] ? k : null,
            })),
          }) : ""}

          ${stackModuleEntries.length > 0 ? renderSpecCard({
            title: "可堆叠模块",
            headingRight: `${stackModuleEntries.length} 项`,
            grid: true,
            rows: stackModuleEntries.map(([k, coords]) => ({
              label: LabwareDetailModel.moduleLabel(k),
              value: `X:${fmt(coords?.x)}  Y:${fmt(coords?.y)}  Z:${fmt(coords?.z)} mm`,
            })),
          }) : ""}
        </div>
      </div>
    `;

    // Bind detail events
    panel.querySelector("#viBackList")?.addEventListener("click", () => {
      activeLoadName = null;
      renderList();
      onFocusVault?.();
      onRouteChange?.("#labware-library");
    });
    panel.querySelector("#viCloseBtn")?.addEventListener("click", () => {
      closePanel();
      onClose?.();
    });
    panel.querySelector("#viPrevItem")?.addEventListener("click", () => {
      if (prevItem) openDetail(prevItem.apiName, { notifyScene: true, updateRoute: true });
    });
    panel.querySelector("#viNextItem")?.addEventListener("click", () => {
      if (nextItem) openDetail(nextItem.apiName, { notifyScene: true, updateRoute: true });
    });
    panel.querySelector("#viOpen3DLightbox")?.addEventListener("click", () => {
      openStandalone3DLightbox(def, d.displayName);
    });
    panel.querySelector("#viCopyUri")?.addEventListener("click", () => copyText(d.uri));
    panel.querySelector("#viCopyApi")?.addEventListener("click", () => copyText(d.apiName));
    panel.querySelector("#viFocus3DShelf")?.addEventListener("click", () => {
      onSelectItem?.(loadName);
    });
    panel.querySelectorAll("[data-vi-copy]").forEach((btn) => {
      btn.onclick = () => copyText(btn.dataset.viCopy);
    });
    panel.querySelectorAll("[data-vi-media-tab]").forEach((btn) => {
      btn.onclick = () => {
        activeMediaIdx = Number(btn.dataset.viMediaTab);
        panel.querySelectorAll("[data-vi-media-pane]").forEach((pane) => {
          pane.hidden = Number(pane.dataset.viMediaPane) !== activeMediaIdx;
        });
        panel.querySelectorAll("[data-vi-media-tab]").forEach((tab) => {
          const sel = Number(tab.dataset.viMediaTab) === activeMediaIdx;
          tab.classList.toggle("is-active", sel);
          tab.setAttribute("aria-selected", String(sel));
        });
      };
    });
    panel.querySelectorAll("[data-vi-enlarge]").forEach((btn) => {
      btn.onclick = () => openPhotoLightbox(btn.dataset.viEnlarge, d.displayName);
    });
    panel.querySelectorAll("[data-vi-jump]").forEach((el) => {
      const go = () => openDetail(el.dataset.viJump, { notifyScene: true, updateRoute: true });
      el.onclick = go;
      el.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          go();
        }
      };
    });
  }

  function openList({ notifyScene = false, updateRoute = false } = {}) {
    open = true;
    activeLoadName = null;
    panel.hidden = false;
    sceneHostEl.classList.add("is-vault-open");
    renderList();
    requestAnimationFrame(() => panel.classList.add("is-open"));
    if (notifyScene) onFocusVault?.();
    if (updateRoute) onRouteChange?.("#labware-library");
  }

  function openDetail(loadName, { notifyScene = false, updateRoute = false } = {}) {
    if (!byLoadName[loadName]) {
      openList({ notifyScene, updateRoute });
      return;
    }
    open = true;
    panel.hidden = false;
    sceneHostEl.classList.add("is-vault-open");
    renderDetail(loadName);
    requestAnimationFrame(() => panel.classList.add("is-open"));
    if (notifyScene) onSelectItem?.(loadName);
    if (updateRoute) onRouteChange?.(`#labware/${loadName}`);
  }

  function closePanel() {
    if (!open && panel.hidden) return;
    open = false;
    activeLoadName = null;
    hideHoverTip();
    panel.classList.remove("is-open");
    sceneHostEl.classList.remove("is-vault-open");
    onFilterChange?.(null);
    setTimeout(() => {
      if (!open) panel.hidden = true;
    }, 240);
  }

  function showHoverTip(loadName, meta, x, y) {
    const def = byLoadName[loadName];
    if (!def) {
      hideHoverTip();
      return;
    }
    const d = getDetail(def);
    const bayText = meta ? `BAY ${meta.shelfCode} · #${String(meta.slotNumber).padStart(2, "0")}` : "";
    const dims = `${fmt(d.dimensions.xDimension)}×${fmt(d.dimensions.yDimension)}×${fmt(d.dimensions.zDimension)} mm`;
    hoverTip.innerHTML = `
      <div class="vht-top">
        <span>${esc(LabwareDetailModel.categoryLabel(d.displayCategory))}</span>
        ${bayText ? `<em>${esc(bayText)}</em>` : ""}
      </div>
      <strong>${esc(d.displayName)}</strong>
      <small>${d.wellCount}孔 · ${dims} · 点击查看详情</small>
    `;
    hoverTip.hidden = false;
    const hostW = sceneHostEl.clientWidth || window.innerWidth;
    const hostH = sceneHostEl.clientHeight || window.innerHeight;
    const maxX = open ? hostW - 445 : hostW - 260;
    const left = Math.max(14, Math.min(x + 18, maxX));
    const top = Math.max(66, Math.min(y - 16, hostH - 94));
    hoverTip.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  }

  function hideHoverTip() {
    hoverTip.hidden = true;
  }

  return {
    openList,
    openDetail,
    closePanel,
    showHoverTip,
    hideHoverTip,
    hasLabware: (ln) => Boolean(byLoadName[ln]),
    get open() {
      return open;
    },
    get activeLoadName() {
      return activeLoadName;
    },
    get mode() {
      return mode;
    },
  };
}
