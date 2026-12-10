function createRobotClientUI(host, actions) {
  const uiState = {
    route: "/home",
    prevRoute: "/home",
    theme: "dark",
    lang: "zh",
    hoodOn: false,
    uvOn: false,
    lightOn: true,
    ledOn: true,
    buzzerOn: false,
    muted: false,
    deviceEndpoint: "127.0.0.1:41960",
    doorProtection: true,
    autoLock: "10m",
    wifiEnabled: true,
    wifiSsid: "OpenPrep-Lab-5G",
    engineerUnlocked: false,
    fullscreen: false,
    notifOpen: false,
    hoodStartedAt: 0,
    uvStartedAt: 0,
    searchQuery: "",
    recordQuery: "",
    previewProtocolId: "builtin-8ch",
    previewTab: "overview",
    previewMenuOpen: false,
    previewExpandedSteps: new Set(),
    previewAllExpanded: false,
    previewActiveStepId: "",
    protoMenuId: "",
    checkingProtocol: false,
    runTab: "deck",
    runDeckSegment: "deck",
    runDeckFullscreen: false,
    runExpandedSteps: new Set(),
    runAutoExpandedSteps: new Set(),
    runAllExpanded: false,
    runSelectionMode: false,
    runSelectedSteps: new Set(),
    runModuleMenuId: "",
    modCtrl: {
      tempActive: false,
      tempTarget: 4.0,
      tempComp: 0.0,
      hsHeatActive: false,
      hsTempTarget: 37.0,
      hsComp: 0.0,
      hsShakeActive: false,
      hsRpm: 600,
      hsDir: "cw",
      pcrRunning: false,
      pcrMethod: "PCR_2Cycle_Demo",
      pcrLidOverride: null,
      drawer: null,
    },
    runLogView: "terminal",
    runLogLevels: new Set(["TRACE", "DEBUG", "INFO", "WARN", "ERROR", "FATAL"]),
    runLogSearch: "",
    runCancelled: false,
    runStartedAt: "",
    calStep: 1,
    calOffset: { x: 0.0, y: 0.0, z: 0.0 },
    users: [
      { name: "Admin", role: "管理员", enabled: true, email: "admin@openprep.local" },
      { name: "Operator_01", role: "操作员", enabled: true, email: "operator@openprep.local" },
      { name: "Engineer_01", role: "维护工程师", enabled: true, email: "engineer@openprep.local" },
    ],
    toast: "",
    toastTimer: 0,
  };

  const PROTOCOLS = [
    {
      id: "builtin-8ch",
      name: "八通道移液与模块联动",
      version: "v1.0.0.0",
      isPython: false,
      desc: "S-5 扫码出料 → 3-1 八通道移液 → 2-2 加热振荡 → 4-1 博日 PCR → 回堆栈",
      updatedAt: "2026-12-09 14:20:00",
      importTime: "2026-12-09 14:20:00",
      author: "Admin",
      runCount: 12,
      builtin: true,
      pipettes: ["灵活八通道移液器 (P1000 Flex-8)", "侧向夹持抓手 (Gripper)"],
      modules: [
        { slot: "3-2", name: "温控模块 (Temperature Module)" },
        { slot: "2-2", name: "加热振荡模块 (Heater-Shaker)" },
        { slot: "4-1", name: "博日 PCR 模块 (Thermocycler)" },
        { slot: "S-5", name: "5 位堆栈模块 (Stacker)" },
      ],
      deckSlots: [
        { slot: "1-2", item: "300 µL 滤芯吸头盒", sub: "96 孔吸头架 · 满载" },
        { slot: "1-3", item: "1.3 mL 深孔板 + 适配器", sub: "高载架 · 深孔板" },
        { slot: "2-2", item: "加热振荡模块", sub: "32.0°C · 450 rpm" },
        { slot: "3-1", item: "反应工作位", sub: "待入料 P01 96孔反应板" },
        { slot: "3-2", item: "温控模块 + 96孔源板", sub: "12.0°C 预冷试剂" },
        { slot: "4-1", item: "博日 PCR 模块", sub: "自动开合盖 · 2 循环" },
      ],
      stackItems: [
        { bay: "S-1", cap: "s2", status: "空置", items: [] },
        { bay: "S-2", cap: "s5", status: "3 块耗材", items: ["L1 · PCR 板 A1544-01", "L2 · PCR 板 A1544-02", "L3 · PCR 板 NPX01"] },
        { bay: "S-3", cap: "s2", status: "2 块耗材", items: ["L1 · 300 µL 吸头盒", "L2 · PCR 板 S3-L2"] },
        { bay: "S-4", cap: "s3", status: "3 块耗材", items: ["L1 · PCR 板 S4-L1", "L2 · 300 µL 吸头盒", "L3 · PCR 板 NPX02"] },
        { bay: "S-5", cap: "s2", status: "1 块耗材", items: ["L1 · P01 96孔反应板"] },
      ],
    },
    {
      id: "demo-lib",
      name: "96 孔文库构建标准流程",
      version: "v1.2.0.0",
      isPython: false,
      desc: "内置演示模板 · 双板梯度稀释、磁珠纯化与洗脱",
      updatedAt: "2026-12-06 09:45:00",
      importTime: "2026-12-06 09:45:00",
      author: "Admin",
      runCount: 5,
      builtin: false,
      stepCount: 48,
      pipettes: ["prepall_p96", "侧向夹持抓手 (Gripper)"],
      modules: [
        { slot: "3-2", name: "温控模块 (Temperature Module)" },
        { slot: "2-2", name: "磁力架模块 (Magnetic Block)" },
        { slot: "4-1", name: "博日 PCR 模块 (Thermocycler)" },
      ],
      deckSlots: [
        { slot: "1-3", item: "200 µL 滤芯吸头盒", sub: "96 孔吸头架" },
        { slot: "2-2", item: "磁力架 + 深孔纯化板", sub: "磁珠吸附位" },
        { slot: "3-2", item: "温控模块 + 试剂槽", sub: "4.0°C 酶反应体系" },
        { slot: "4-1", item: "博日 PCR 模块", sub: "文库扩增程序" },
      ],
      stackItems: [
        { bay: "S-1", cap: "s2", status: "1 块耗材", items: ["L1 · 文库产物板"] },
        { bay: "S-2", cap: "s3", status: "空置", items: [] },
        { bay: "S-3", cap: "s5", status: "空置", items: [] },
        { bay: "S-4", cap: "s5", status: "空置", items: [] },
        { bay: "S-5", cap: "s5", status: "空置", items: [] },
      ],
    },
    {
      id: "demo-extract",
      name: "核酸提取与温控洗脱协议",
      version: "v1.0.3.0",
      isPython: false,
      desc: "内置演示模板 · 深孔板裂解、多次清洗与温控洗脱",
      updatedAt: "2026-12-02 18:10:00",
      importTime: "2026-12-02 18:10:00",
      author: "Operator_01",
      runCount: 3,
      builtin: false,
      stepCount: 66,
      pipettes: ["灵活八通道移液器 (P1000 Flex-8)"],
      modules: [
        { slot: "2-2", name: "加热振荡模块 (Heater-Shaker)" },
        { slot: "3-2", name: "温控模块 (Temperature Module)" },
      ],
      deckSlots: [
        { slot: "1-3", item: "1000 µL 滤芯吸头盒", sub: "裂解与清洗吸头" },
        { slot: "2-2", item: "加热振荡 + 2.2 mL 深孔板", sub: "56.0°C 裂解振荡" },
        { slot: "3-2", item: "温控模块 + 洗脱板", sub: "4.0°C 产物保存" },
      ],
      stackItems: [
        { bay: "S-1", cap: "s2", status: "空置", items: [] },
        { bay: "S-2", cap: "s3", status: "空置", items: [] },
        { bay: "S-3", cap: "s5", status: "1 块耗材", items: ["L1 · 深孔样本板"] },
        { bay: "S-4", cap: "s5", status: "空置", items: [] },
        { bay: "S-5", cap: "s5", status: "空置", items: [] },
      ],
    },
  ];

  const SVG_BASE = "assets/client/svgs";
  const IMG_BASE = "assets/client/images";
  const svgIcon = (name, cls = "") => {
    const url = new URL(`${SVG_BASE}/${name}`, document.baseURI).href;
    return `<i class="rc-svg ${cls}" style="--rc-icon:url('${url}')" aria-hidden="true"></i>`;
  };
  const LOGO_MARK = svgIcon("ic_alab.svg", "rc-logo-svg");

  const overlay = document.createElement("div");
  overlay.id = "robotClientOverlay";
  overlay.className = "rc-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "OpenPrep 设备端屏幕");
  overlay.innerHTML = `
    <div class="rc-float-controls">
      <span class="rc-float-hint">点击屏幕外空白处或按 Esc 返回 3D 整机</span>
      <button type="button" class="rc-win-btn" data-rc-action="toggle-fullscreen" title="切换全屏显示">全屏 ⤢</button>
      <button type="button" class="rc-win-btn rc-win-exit" data-rc-action="exit" title="返回 3D 设备视图 (Esc)">返回 3D 视图 ✕</button>
    </div>
    <div class="rc-bezel" data-theme="dark">
      <div class="rc-screen">
        <div class="rc-statusbar"></div>
        <div class="rc-body-stage">
          <div class="rc-body"></div>
        </div>
        <nav class="rc-tabbar" aria-label="设备端主导航"></nav>
        <div class="rc-notif-popover" hidden></div>
        <div class="rc-alab-drawer-host" hidden></div>
        <div class="rc-toast" hidden role="status"></div>
      </div>
    </div>
  `;
  host.append(overlay);

  const bezel = overlay.querySelector(".rc-bezel");
  const statusbar = overlay.querySelector(".rc-statusbar");
  const bodyStage = overlay.querySelector(".rc-body-stage");
  const body = overlay.querySelector(".rc-body");
  const tabbar = overlay.querySelector(".rc-tabbar");
  const notifPopover = overlay.querySelector(".rc-notif-popover");
  const drawerHost = overlay.querySelector(".rc-alab-drawer-host");
  const toastEl = overlay.querySelector(".rc-toast");
  const fsBtn = overlay.querySelector('[data-rc-action="toggle-fullscreen"]');

  const TAB_ORDER = { home: 0, device: 1, protocol: 2, record: 3, settings: 4 };
  let pendingTabAnim = null;
  let tabAnimTimer = 0;
  let lastTabBarMode = null;

  let lastTransform = null;
  let lastAppliedTransform = "";
  let screenVisible = false;

  function applyScreenTransform() {
    if (uiState.fullscreen) {
      if (bezel.style.display !== "block") bezel.style.display = "block";
      if (lastAppliedTransform !== "") {
        bezel.style.transform = "";
        lastAppliedTransform = "";
      }
      return;
    }
    if (!lastTransform || !lastTransform.visible) {
      if (bezel.style.display !== "none") bezel.style.display = "none";
      return;
    }
    if (bezel.style.display !== "block") bezel.style.display = "block";
    const [a, b, c, d, tx, ty] = lastTransform.matrix;
    const axisAligned = Math.abs(b) < 0.0015 && Math.abs(c) < 0.0015;
    const nextTransform = axisAligned
      ? `translate(${Math.round(tx)}px,${Math.round(ty)}px) scale(${a.toFixed(4)},${d.toFixed(4)})`
      : `matrix(${a.toFixed(5)},${b.toFixed(5)},${c.toFixed(5)},${d.toFixed(5)},${tx.toFixed(2)},${ty.toFixed(2)})`;
    if (nextTransform !== lastAppliedTransform) {
      bezel.style.transform = nextTransform;
      lastAppliedTransform = nextTransform;
    }
  }

  function setScreenTransform(tf) {
    lastTransform = tf;
    screenVisible = Boolean(tf && tf.visible);
    applyScreenTransform();
  }

  let visible = false;
  let lastRenderSig = "";
  let lastState = null;

  function showToast(msg) {
    uiState.toast = msg;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(uiState.toastTimer);
    uiState.toastTimer = setTimeout(() => {
      uiState.toast = "";
      toastEl.hidden = true;
    }, 2400);
  }

  let startProtocolTimer = 0;
  function cancelStartProtocolTimer() {
    if (startProtocolTimer) {
      clearTimeout(startProtocolTimer);
      startProtocolTimer = 0;
    }
    uiState.checkingProtocol = false;
  }

  function go(route) {
    if (route === uiState.route) return;
    cancelStartProtocolTimer();
    const prevTab = activeMainTab(uiState.route);
    const nextTab = activeMainTab(route);
    if (
      isShellRoute(uiState.route) &&
      isShellRoute(route) &&
      prevTab !== nextTab &&
      Object.hasOwn(TAB_ORDER, prevTab) &&
      Object.hasOwn(TAB_ORDER, nextTab) &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      pendingTabAnim = {
        forward: TAB_ORDER[nextTab] > TAB_ORDER[prevTab],
        snapshotHtml: body.innerHTML,
        scrollTop: body.scrollTop,
      };
    } else {
      pendingTabAnim = null;
    }
    if (!["/lock", "/login"].includes(uiState.route)) uiState.prevRoute = uiState.route;
    uiState.route = route;
    uiState.notifOpen = false;
    uiState.previewMenuOpen = false;
    uiState.protoMenuId = "";
    if (route.startsWith("/calibration/")) {
      uiState.calStep = 1;
      uiState.calOffset = { x: 0.0, y: 0.0, z: 0.0 };
    }
    if (lastState) render(lastState, actions.getContext(), true);
  }

  function isShellRoute(route) {
    return (
      route === "/home" ||
      route === "/device" ||
      route === "/protocol" ||
      route === "/record" ||
      route.startsWith("/settings/")
    ) && route !== "/settings/common/wifi";
  }

  function activeMainTab(route) {
    if (route.startsWith("/device") || route.startsWith("/calibration")) return "device";
    if (route.startsWith("/protocol")) return "protocol";
    if (route.startsWith("/record")) return "record";
    if (route.startsWith("/settings")) return "settings";
    if (route === "/workbench") return "workbench";
    return "home";
  }

  function formatTimer(startedAt) {
    if (!startedAt) return "—:—:—";
    const sec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const h = String(Math.floor(sec / 3600)).padStart(2, "0");
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }

  function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m > 0 ? `${m}分${String(s).padStart(2, "0")}秒` : `${seconds.toFixed(1)} 秒`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderDeckGrid(s, compact = false) {
    const cells = [];
    for (let row = 4; row >= 1; row--) {
      for (let col = 1; col <= 4; col++) {
        const key = `${col}-${row}`;
        const hasPlate = s.plate === key;
        let tag = "";
        let cls = "rc-deck-cell";
        if (key === "3-2") { tag = "温控"; cls += " is-mod"; }
        else if (key === "2-2") { tag = "振荡"; cls += " is-mod"; }
        else if (key === "4-1") { tag = "PCR"; cls += " is-mod"; }
        else if (key === "1-3") { tag = "吸头"; }
        else if (key === "1-4") { tag = "弃头"; }
        if (hasPlate) { tag = "P01"; cls += " is-plate"; }
        cells.push(`<div class="${cls}"><b>${key}</b>${compact ? (tag ? `<span>${tag}</span>` : "") : `<span>${tag || "空载"}</span>`}</div>`);
      }
    }
    return `<div class="rc-deck-grid${compact ? " is-compact" : ""}">${cells.join("")}</div>`;
  }

  function formatElapsedHms(seconds) {
    const total = Math.max(0, Math.floor(seconds || 0));
    const h = String(Math.floor(total / 3600)).padStart(2, "0");
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `${h} : ${m} : ${s}`;
  }

  function formatFullDateTime(date = new Date()) {
    const y = date.getFullYear();
    const mo = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    const h = String(date.getHours()).padStart(2, "0");
    const mi = String(date.getMinutes()).padStart(2, "0");
    const s = String(date.getSeconds()).padStart(2, "0");
    return `${y}/${mo}/${d} ${h}:${mi}:${s}`;
  }

  function formatHeaderClock(date = new Date()) {
    const days = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    const h = String(date.getHours()).padStart(2, "0");
    const mi = String(date.getMinutes()).padStart(2, "0");
    const s = String(date.getSeconds()).padStart(2, "0");
    const y = date.getFullYear();
    const mo = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${h}:${mi}:${s}  ${y}/${mo}/${d}  ${days[date.getDay()]}`;
  }

  function renderPaPlateSvg({
    kind = "wellplate",
    active = false,
    usedCols = 0,
    liquidCols = 0,
    liquidColor = "#4CCDF0",
    activeCols = 0,
  } = {}) {
    const isDark = uiState.theme !== "light";
    const cols = 12;
    const rows = 8;
    const padX = 11;
    const padY = 9;
    const stepX = (128 - padX * 2) / (cols - 1);
    const stepY = (86 - padY * 2) / (rows - 1);
    const rWell = kind === "tiprack" ? 3.2 : 3.0;
    const wells = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = (padX + c * stepX).toFixed(1);
        const cy = (padY + r * stepY).toFixed(1);
        if (kind === "tiprack") {
          const empty = c < usedCols;
          if (isDark) {
            wells.push(
              empty
                ? `<circle cx="${cx}" cy="${cy}" r="${rWell}" fill="#232D39" stroke="#5B6E82" stroke-opacity="0.45" stroke-width="0.9" />`
                : `<circle cx="${cx}" cy="${cy}" r="${rWell}" fill="#536579" stroke="#8CA3BA" stroke-width="0.9" /><circle cx="${cx}" cy="${cy}" r="1.25" fill="#1D2733" />`,
            );
          } else {
            wells.push(
              empty
                ? `<circle cx="${cx}" cy="${cy}" r="${rWell}" fill="none" stroke="#94A3B8" stroke-opacity="0.32" stroke-width="0.9" />`
                : `<circle cx="${cx}" cy="${cy}" r="${rWell}" fill="#CBD5E1" stroke="#64748B" stroke-width="0.9" /><circle cx="${cx}" cy="${cy}" r="1.25" fill="#475569" />`,
            );
          }
        } else {
          const isHighlighted = active && (activeCols === 0 || c < activeCols);
          const hasLiquid = c < liquidCols;
          const fill = isHighlighted
            ? "#31DA9F"
            : hasLiquid
              ? liquidColor
              : isDark
                ? "#222C38"
                : "none";
          const stroke = isHighlighted
            ? "#5EF0BC"
            : hasLiquid
              ? isDark
                ? "#7CD8F8"
                : "#64B5D6"
              : isDark
                ? "#61758B"
                : "#9CA3AF";
          const fillOp = isHighlighted ? "0.88" : hasLiquid ? (isDark ? "0.8" : "0.7") : "1";
          wells.push(
            `<circle cx="${cx}" cy="${cy}" r="${rWell}" fill="${fill}" fill-opacity="${fillOp}" stroke="${stroke}" stroke-width="0.95" />`,
          );
        }
      }
    }

    // Matches prepall-robot-client pa_plate_view.dart (dark: #313D4B, light: #FFFFFF / #E2E8F0)
    const plateFill = isDark ? "#313D4B" : kind === "tiprack" ? "#E2E8F0" : "#FFFFFF";
    const borderStroke = active ? "#31DA9F" : isDark ? "#465669" : "#B8B8B8";
    const bevelStroke = isDark ? "#53657B" : "#94A3B8";
    const borderW = active ? "3.2" : "1.4";
    return `
      <svg class="rc-pa-plate-svg${active ? " is-active" : ""}" viewBox="0 0 128 86" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <rect x="1.5" y="1.5" width="125" height="83" rx="5" fill="${plateFill}" stroke="${borderStroke}" stroke-width="${borderW}" />
        <path d="M1.5 11 L11 1.5" stroke="${bevelStroke}" stroke-width="1.2" opacity="0.7" />
        ${wells.join("")}
      </svg>
    `;
  }

  function formatDurationClock(totalSeconds) {
    const t = Math.max(0, Math.floor(totalSeconds || 0));
    const h = String(Math.floor(t / 3600)).padStart(2, "0");
    const m = String(Math.floor((t % 3600) / 60)).padStart(2, "0");
    const s = String(t % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }

  let cachedStepsRef = null;
  let cachedStepGroups = [];
  function buildRunStepGroups(steps) {
    if (steps === cachedStepsRef && cachedStepGroups.length) return cachedStepGroups;
    cachedStepsRef = steps;
    const list = Array.isArray(steps) ? steps : [];
    const groups = [];
    let current = null;
    let pipettePhase = "";
    let gripperMoveCount = 0;

    const classify = (title, idx) => {
      if (title.startsWith("温控模块")) {
        return {
          id: "step-temp-precool",
          name: "温控模块",
          desc: "板位 3-2 · 目标温度 12.0°C",
          icon: "ic_temperature_control.png",
        };
      }
      if (title.startsWith("抓手扫码")) {
        return {
          id: "step-scanner",
          name: "扫码",
          desc: "扫描堆栈 S-5 L1 反应板条码",
          icon: "ic_scan.png",
        };
      }
      if (title.startsWith("出料") || title === "抓手 · 进入避让位" || (title.startsWith("放板") && current?.id === "step-load-stack")) {
        return {
          id: "step-load-stack",
          name: "载入耗材",
          desc: "S-5 L1 → 板位 3-1 · P01 96孔反应板",
          icon: "ic_move_labware.png",
        };
      }
      if (title.startsWith("取头")) {
        pipettePhase = "pick";
        return {
          id: "step-pick-tip",
          name: "吸取吸头",
          desc: "板位 1-2 · 300 µL 滤芯吸头盒",
          icon: "ic_pickUpTip.png",
        };
      }
      if (title.startsWith("吸液")) {
        pipettePhase = "aspirate";
        return {
          id: "step-aspirate",
          name: "吸液",
          desc: "板位 3-2 · 96孔源板八通道吸液",
          icon: "ic_aspirate.png",
        };
      }
      if (title.startsWith("排液")) {
        pipettePhase = "dispense";
        return {
          id: "step-dispense",
          name: "排液",
          desc: "板位 3-1 · P01 96孔反应板排液",
          icon: "ic_dispense.png",
        };
      }
      if (title.startsWith("弃头")) {
        pipettePhase = "drop";
        return {
          id: "step-drop-tip",
          name: "丢弃吸头",
          desc: "移液器丢弃吸头至右侧垃圾桶",
          icon: "ic_dropTip.png",
        };
      }
      if (title.startsWith("移液器 ·") || title.startsWith("移液 ·")) {
        if (title === "移液器 · 全通道回安全高度") {
          const nextTitle = list[idx + 1]?.title || "";
          if (nextTitle.startsWith("取头")) {
            pipettePhase = "pick";
            return {
              id: "step-pick-tip",
              name: "吸取吸头",
              desc: "板位 1-2 · 300 µL 滤芯吸头盒",
              icon: "ic_pickUpTip.png",
            };
          }
          if (nextTitle.startsWith("吸液")) {
            pipettePhase = "aspirate";
            return {
              id: "step-aspirate",
              name: "吸液",
              desc: "板位 3-2 · 96孔源板八通道吸液",
              icon: "ic_aspirate.png",
            };
          }
          if (nextTitle.startsWith("排液")) {
            pipettePhase = "dispense";
            return {
              id: "step-dispense",
              name: "排液",
              desc: "板位 3-1 · P01 96孔反应板排液",
              icon: "ic_dispense.png",
            };
          }
          if (nextTitle.startsWith("弃头")) {
            pipettePhase = "drop";
            return {
              id: "step-drop-tip",
              name: "丢弃吸头",
              desc: "移液器丢弃吸头至右侧垃圾桶",
              icon: "ic_dropTip.png",
            };
          }
        }
        if (pipettePhase === "aspirate") {
          return {
            id: "step-aspirate",
            name: "吸液",
            desc: "板位 3-2 · 96孔源板八通道吸液",
            icon: "ic_aspirate.png",
          };
        }
        if (pipettePhase === "dispense") {
          return {
            id: "step-dispense",
            name: "排液",
            desc: "板位 3-1 · P01 96孔反应板排液",
            icon: "ic_dispense.png",
          };
        }
        if (pipettePhase === "drop") {
          return {
            id: "step-drop-tip",
            name: "丢弃吸头",
            desc: "移液器丢弃吸头至右侧垃圾桶",
            icon: "ic_dropTip.png",
          };
        }
        return {
          id: "step-pick-tip",
          name: "吸取吸头",
          desc: "板位 1-2 · 300 µL 滤芯吸头盒",
          icon: "ic_pickUpTip.png",
        };
      }
      if (title.startsWith("加热振荡")) {
        return {
          id: "step-heater-shaker",
          name: "加热振荡模块",
          desc: "板位 2-2 · 32.0°C / 450 rpm",
          icon: "ic_heated_shaker.png",
        };
      }
      if (title.startsWith("PCR")) {
        return {
          id: "step-pcr",
          name: "热循环仪",
          desc: "板位 4-1 · 闭盖 · 2 轮温度循环 · 开盖",
          icon: "ic_thermocycler_2.png",
        };
      }
      if (title.startsWith("回堆栈") || title === "抓手 · 返回停靠位") {
        return {
          id: "step-store-stack",
          name: "存入堆栈",
          desc: "板位 4-1 → S-5 L1 · P01 96孔反应板",
          icon: "ic_move_labware.png",
        };
      }
      if (title.startsWith("抓手") || title.startsWith("放板")) {
        if (!current || !current.id.startsWith("step-move-")) {
          gripperMoveCount += 1;
        }
        if (gripperMoveCount <= 1) {
          return {
            id: "step-move-heat",
            name: "移动耗材",
            desc: "板位 3-1 → 2-2 加热振荡模块",
            icon: "ic_move_labware.png",
          };
        }
        return {
          id: "step-move-pcr",
          name: "移动耗材",
          desc: "板位 2-2 → 4-1 热循环模块B",
          icon: "ic_move_labware.png",
        };
      }
      return {
        id: `step-other-${idx}`,
        name: title,
        desc: "",
        icon: "ic_init_device.png",
      };
    };

    for (let i = 0; i < list.length; i++) {
      const meta = classify(list[i].title || "", i);
      if (!current || current.id !== meta.id) {
        current = {
          id: meta.id,
          name: meta.name,
          desc: meta.desc,
          icon: meta.icon,
          start: i,
          count: 0,
        };
        groups.push(current);
      }
      current.count += 1;
    }
    cachedStepGroups = groups;
    return groups;
  }

  function renderPaDeckFullscreenButton(title = "进入全屏") {
    return `
      <button type="button" class="rc-pa-fs-btn" data-rc-action="open-deck-fullscreen" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4"/>
        </svg>
      </button>
    `;
  }

  function renderPrepAllDeckBoard(s, proto, live = false, { inFullscreen = false, thumbnail = false } = {}) {
    const slotMap = new Map((proto?.deckSlots || []).map((item) => [item.slot, item]));
    const mountedTips = s.channels ? s.channels.filter((c) => c.tip).length : 0;
    const usedTipCols = live ? Math.min(12, Math.floor(s.index / 14) + (mountedTips > 0 ? 1 : 0)) : 0;
    const stepTitle = s.steps?.[s.index]?.title || "";
    const trashActive = live && stepTitle.includes("弃头");

    const moduleMeta = {
      "3-2": {
        iconImg: `${IMG_BASE}/ic_temperature.png`,
        name: "温控模块",
        active: live && Math.abs(s.temp - 22) > 0.5,
      },
      "2-2": {
        iconImg: `${IMG_BASE}/ic_heater_shaker.png`,
        name: "加热振荡模块",
        active: live && (s.rpm > 0 || s.heat > 25),
      },
      "4-1": {
        iconImg: `${IMG_BASE}/ic_thermocycler.png`,
        name: "热循环仪",
        active: live && (s.cycle > 0 || s.pcr > 30),
      },
    };

    const buildSlot = (key, { activeLane = false } = {}) => {
      const configured = slotMap.get(key);
      const mod = moduleMeta[key];
      const hasPlate = live && s.plate === key;
      const isTip = key === "1-2";
      const isSource = key === "3-2";
      const isPcr = key === "4-1";

      let plateHtml = "";
      let caption = "";

      if (isTip) {
        const tipActive = live && (stepTitle.includes("取头") || stepTitle.includes("吸头"));
        plateHtml = renderPaPlateSvg({ kind: "tiprack", active: tipActive, usedCols: usedTipCols });
        caption = configured?.item || "300 µL 滤芯吸头盒";
      } else if (hasPlate) {
        const activeCols = live && (stepTitle.includes("排液") || stepTitle.includes("移液")) ? 12 : 12;
        plateHtml = renderPaPlateSvg({
          kind: isPcr ? "pcr" : "wellplate",
          active: true,
          liquidCols: 12,
          activeCols,
          liquidColor: "#31DA9F",
        });
        caption = "P01 96孔反应板";
      } else if (isSource) {
        const srcActive = live && (stepTitle.includes("吸液") || stepTitle.includes("3-2"));
        plateHtml = renderPaPlateSvg({
          kind: "wellplate",
          active: srcActive,
          liquidCols: 12,
          liquidColor: "#38BDF8",
        });
        caption = "96孔源板";
      } else if (!live && configured && !mod) {
        plateHtml = renderPaPlateSvg({
          kind: "wellplate",
          active: false,
          liquidCols: key === "3-1" ? 0 : 6,
          liquidColor: "#38BDF8",
        });
        caption = configured.item;
      }

      const hasLabware = Boolean(plateHtml);
      const guideCls = `${hasLabware ? " has-labware" : ""}${activeLane ? " is-active-lane-slot" : ""}`;

      if (mod) {
        const modActive = mod.active || hasPlate;
        return `
          <div class="rc-pa-slot is-module-slot${guideCls}${modActive ? " is-active" : ""}">
            <span class="rc-pa-slot-top-bar" aria-hidden="true"></span>
            <span class="rc-pa-slot-side-bars" aria-hidden="true"></span>
            <div class="rc-pa-mod-tag">
              <img class="rc-pa-mod-tag-ico" src="${mod.iconImg}" alt="" />
              <span class="rc-pa-mod-tag-name">${mod.name}</span>
            </div>
            <div class="rc-pa-mod-body${hasPlate ? " has-plate" : ""}">
              ${
                plateHtml
                  ? `<div class="rc-pa-plate-wrap">${plateHtml}<span class="rc-pa-caption">${escapeHtml(caption)}</span></div>`
                  : `<span class="rc-pa-slot-id is-in-mod">${key}</span>`
              }
            </div>
          </div>
        `;
      }

      if (plateHtml) {
        return `
          <div class="rc-pa-slot has-plate${guideCls}${hasPlate ? " is-active" : ""}">
            <span class="rc-pa-slot-top-bar" aria-hidden="true"></span>
            <div class="rc-pa-plate-wrap">
              ${plateHtml}
              <span class="rc-pa-caption">${escapeHtml(caption)}</span>
            </div>
          </div>
        `;
      }

      return `
        <div class="rc-pa-slot is-empty${guideCls}">
          <span class="rc-pa-slot-top-bar" aria-hidden="true"></span>
          <span class="rc-pa-slot-side-bars" aria-hidden="true"></span>
          ${activeLane ? `<span class="rc-pa-slot-circle" aria-hidden="true"></span><span class="rc-pa-slot-pin" aria-hidden="true"></span>` : ""}
          <span class="rc-pa-slot-id">${key}</span>
        </div>
      `;
    };

    const col1 = ["1-1", "1-2", "1-3", "1-4"].map((k) => buildSlot(k)).join("");
    const col2 = ["2-1", "2-2", "2-3", "2-4"].map((k) => buildSlot(k, { activeLane: true })).join("");
    const col3 = ["3-1", "3-2", "3-3", "3-4"].map((k) => buildSlot(k, { activeLane: true })).join("");
    const col4 = ["4-1", "4-2", "4-3"].map((k) => buildSlot(k)).join("");

    return `
      <div class="rc-pa-deck-frame${inFullscreen ? " is-fs-inner" : ""}${thumbnail ? " is-thumbnail" : ""}">
        ${inFullscreen || !live || thumbnail ? "" : renderPaDeckFullscreenButton("进入全屏")}
        <div class="rc-pa-deck-canvas">
          <div class="rc-pa-deck-grid">
            <div class="rc-pa-lane rc-pa-lane-full" style="grid-column:1;grid-row:1/3">${col1}<span class="rc-pa-lane-bottom-bar" aria-hidden="true"></span></div>
            <div class="rc-pa-lane rc-pa-lane-full" style="grid-column:2;grid-row:1/3">${col2}<span class="rc-pa-lane-bottom-bar" aria-hidden="true"></span></div>
            <div class="rc-pa-lane rc-pa-lane-full" style="grid-column:3;grid-row:1/3">${col3}<span class="rc-pa-lane-bottom-bar" aria-hidden="true"></span></div>
            <div class="rc-pa-lane rc-pa-lane-short" style="grid-column:4;grid-row:1">${col4}<span class="rc-pa-lane-bottom-bar" aria-hidden="true"></span></div>
            <div class="rc-pa-ext-slot" style="grid-column:5;grid-row:1"><span>可扩展板位</span></div>
            <div class="rc-pa-trash-bar${trashActive ? " is-active" : ""}" style="grid-column:4/6;grid-row:2">
              <span class="rc-pa-trash-strip is-left" aria-hidden="true"></span>
              <span class="rc-pa-trash-half">垃圾桶</span>
              <span class="rc-pa-trash-strip is-mid" aria-hidden="true"></span>
              <span class="rc-pa-trash-half">垃圾桶</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPrepAllStackBoard(s, proto, live = false, { inFullscreen = false } = {}) {
    const items = proto?.stackItems || [
      { bay: "S-1", cap: "s2", status: "空置", items: [] },
      { bay: "S-2", cap: "s3", status: "空置", items: [] },
      { bay: "S-3", cap: "s5", status: "空置", items: [] },
      { bay: "S-4", cap: "s5", status: "空置", items: [] },
      { bay: "S-5", cap: "s5", status: "1 块耗材", items: ["L1 · P01 96孔反应板"] },
    ];
    const stepTitle = s.steps?.[s.index]?.title || "";
    return `
      <div class="rc-pa-deck-frame rc-pa-stack-frame${inFullscreen ? " is-fs-inner" : ""}">
        ${inFullscreen || !live ? "" : renderPaDeckFullscreenButton("进入全屏")}
        <div class="rc-pa-deck-canvas rc-pa-stack-canvas">
          <div class="rc-pa-stack-grid">
            ${items
              .map((st) => {
                const count = Number(st.cap.replace(/\D/g, "")) || 5;
                const bayKey = st.bay.toLowerCase();
                const liveHasPlate = live && (s.plate === bayKey || s.plate === `${bayKey}:1`);
                const showPlate = live ? liveHasPlate : st.items.length > 0;
                const isScanningThis = live && s.scanning && bayKey === "s-5";
                const isActiveThis = isScanningThis || (live && showPlate && (stepTitle.includes("出料") || stepTitle.includes("回堆栈") || stepTitle.includes("扫码")));
                const layers = [];
                for (let l = count; l >= 1; l--) {
                  const occupied = l === 1 && showPlate;
                  if (occupied) {
                    const codeText = s.scannedBarcode || "P01-S5L1";
                    layers.push(`
                      <div class="rc-pa-stack-plate is-occupied">
                        <span class="rc-pa-stack-code">${escapeHtml(codeText)}</span>
                        <div class="rc-pa-stack-mini-plate${isActiveThis ? " is-active" : ""}">
                          ${renderPaPlateSvg({
                            kind: "wellplate",
                            active: isActiveThis,
                            liquidCols: live && s.index > 45 ? 12 : 0,
                            liquidColor: "#31DA9F",
                          })}
                        </div>
                      </div>
                    `);
                  } else {
                    layers.push(`
                      <div class="rc-pa-stack-plate is-empty">
                        <span class="rc-pa-stack-layer-lbl">L${l}</span>
                      </div>
                    `);
                  }
                }
                return `<div class="rc-pa-stack-lane">${layers.join("")}</div>`;
              })
              .join("")}
          </div>
        </div>
      </div>
    `;
  }

  const RADIAL_PALETTES = {
    running: {
      ringStart: "#3175DA",
      ringEnd: "#4CCDF0",
      trackMid: "#3FA1E5",
      tickActive: "#3F96FB",
      dotStart: "#3155DA",
      dotEnd: "#4CCDF0",
      valueColor: "#4CCDF0",
    },
    paused: {
      ringStart: "#DA7731",
      ringEnd: "#F0D04C",
      trackMid: "#E5A43E",
      tickActive: "#FB8E3F",
      dotStart: "#DA7A31",
      dotEnd: "#F0964C",
      valueColor: "#FB8E3F",
    },
    done: {
      ringStart: "#31DA9F",
      ringEnd: "#4CCDF0",
      trackMid: "#3FD3C7",
      tickActive: "#31DA6F",
      dotStart: "#28B55A",
      dotEnd: "#4CF08A",
      valueColor: "#31DA6F",
    },
    cancelled: {
      ringStart: "#8E8E93",
      ringEnd: "#AEAEB2",
      trackMid: "#9E9EA3",
      tickActive: "#8E8E93",
      dotStart: "#8E8E93",
      dotEnd: "#AEAEB2",
      valueColor: "#8E8E93",
    },
    idle: {
      ringStart: "#8E8E93",
      ringEnd: "#AEAEB2",
      trackMid: "#9E9EA3",
      tickActive: "#8E8E93",
      dotStart: "#8E8E93",
      dotEnd: "#AEAEB2",
      valueColor: "#8E8E93",
    },
  };

  function parseHexRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function lerpHex(a, b, t) {
    const [r1, g1, b1] = parseHexRgb(a);
    const [r2, g2, b2] = parseHexRgb(b);
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const bl = Math.round(b1 + (b2 - b1) * t);
    return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
  }
  function lerpRadialPalette(a, b, t) {
    return {
      ringStart: lerpHex(a.ringStart, b.ringStart, t),
      ringEnd: lerpHex(a.ringEnd, b.ringEnd, t),
      trackMid: lerpHex(a.trackMid, b.trackMid, t),
      tickActive: lerpHex(a.tickActive, b.tickActive, t),
      dotStart: lerpHex(a.dotStart, b.dotStart, t),
      dotEnd: lerpHex(a.dotEnd, b.dotEnd, t),
      valueColor: lerpHex(a.valueColor, b.valueColor, t),
    };
  }
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  const radialAnim = {
    initialized: false,
    displayedRatio: 0,
    displayedVal: 0,
    displayedPalette: { ...RADIAL_PALETTES.idle },
    fromRatio: 0,
    fromVal: 0,
    fromPalette: { ...RADIAL_PALETTES.idle },
    targetRatio: 0,
    targetVal: 0,
    targetPalette: { ...RADIAL_PALETTES.idle },
    total: 105,
    statusKey: "idle",
    startTime: 0,
    duration: 600,
    rafId: 0,
  };

  function paintRadialSvgInPlace(svg, ratio, displayVal, total, pal, statusKey) {
    if (!svg) return;
    const isDark = uiState.theme !== "light";
    const bgCut = isDark ? "#08121F" : "#FFFFFF";
    const cx = 163;
    const cy = 163;
    const trackCenterRadius = 133;
    const startDeg = 120;
    const sweepDeg = 300;
    const tickCount = 80;

    svg.classList.toggle("is-running", statusKey === "running");
    svg.setAttribute("aria-label", `执行进度 ${Math.round(displayVal)}/${total}`);

    const rs0 = svg.querySelector("[data-rc-ring-s0]");
    const rs1 = svg.querySelector("[data-rc-ring-s1]");
    const ds0 = svg.querySelector("[data-rc-dot-s0]");
    const ds1 = svg.querySelector("[data-rc-dot-s1]");
    const trk = svg.querySelector("[data-rc-track]");
    if (rs0) rs0.setAttribute("stop-color", pal.ringStart);
    if (rs1) rs1.setAttribute("stop-color", pal.ringEnd);
    if (ds0) ds0.setAttribute("stop-color", pal.dotStart);
    if (ds1) ds1.setAttribute("stop-color", pal.dotEnd);
    if (trk) trk.setAttribute("stroke", pal.trackMid);

    const exactTicks = ratio * tickCount;
    const activeTickCount = Math.ceil(exactTicks);
    const tickNodes = svg.querySelectorAll("[data-rc-ticks] line");
    for (let i = 0; i < tickNodes.length; i++) {
      const line = tickNodes[i];
      if (ratio > 0.0005 && i < activeTickCount) {
        const t = activeTickCount > 1 ? i / (activeTickCount - 1) : 1.0;
        // Smooth sub-tick fade-in on the leading tick so ticks glide on smoothly
        const edgeFade = i === activeTickCount - 1 ? Math.max(0.15, Math.min(1, exactTicks - i)) : 1;
        const op = ((0.3 + 0.7 * t) * edgeFade).toFixed(3);
        line.setAttribute("stroke", pal.tickActive);
        line.setAttribute("stroke-opacity", op);
      } else {
        line.setAttribute("stroke", bgCut);
        line.setAttribute("stroke-opacity", "1");
      }
    }

    const dotGroup = svg.querySelector("[data-rc-dot-group]");
    if (dotGroup) {
      if (ratio > 0.0005) {
        const dotDeg = startDeg + sweepDeg * ratio;
        const rad = (dotDeg * Math.PI) / 180;
        const dotX = (cx + trackCenterRadius * Math.cos(rad)).toFixed(2);
        const dotY = (cy + trackCenterRadius * Math.sin(rad)).toFixed(2);
        dotGroup.setAttribute("transform", `translate(${dotX},${dotY})`);
        dotGroup.setAttribute("opacity", String(Math.min(1, ratio * 25).toFixed(2)));
        const halo = dotGroup.querySelector(".rc-radial-dot-halo");
        const outer = dotGroup.querySelector(".rc-radial-dot-outer");
        if (halo) halo.setAttribute("fill", pal.ringEnd);
        if (outer) outer.setAttribute("fill", bgCut);
      } else {
        dotGroup.setAttribute("opacity", "0");
      }
    }

    const valEl = svg.querySelector("[data-rc-val]");
    const totEl = svg.querySelector("[data-rc-tot]");
    if (valEl) {
      valEl.textContent = String(Math.round(displayVal));
      valEl.setAttribute("fill", pal.valueColor);
    }
    if (totEl) {
      totEl.textContent = `/ ${total}`;
    }
  }

  function stepRadialAnimation(now) {
    radialAnim.rafId = 0;
    const svg = body.querySelector(".rc-run-radial-slot .rc-radial-svg");
    if (!svg) return;
    const elapsed = now - radialAnim.startTime;
    const rawT = radialAnim.duration > 0 ? Math.min(1, Math.max(0, elapsed / radialAnim.duration)) : 1;
    const t = easeInOutCubic(rawT);

    radialAnim.displayedRatio = radialAnim.fromRatio + (radialAnim.targetRatio - radialAnim.fromRatio) * t;
    radialAnim.displayedVal = radialAnim.fromVal + (radialAnim.targetVal - radialAnim.fromVal) * t;
    radialAnim.displayedPalette = lerpRadialPalette(radialAnim.fromPalette, radialAnim.targetPalette, t);

    paintRadialSvgInPlace(
      svg,
      radialAnim.displayedRatio,
      radialAnim.displayedVal,
      radialAnim.total,
      radialAnim.displayedPalette,
      radialAnim.statusKey,
    );

    if (rawT < 1) {
      radialAnim.rafId = requestAnimationFrame(stepRadialAnimation);
    }
  }

  function syncRadialGauge(slot, current, total, statusKey) {
    const safeTotal = Math.max(1, total);
    const nextRatio = Math.max(0, Math.min(1, current / safeTotal));
    const nextPal = RADIAL_PALETTES[statusKey] || RADIAL_PALETTES.running;
    const svg = slot?.querySelector(".rc-radial-svg");
    if (!svg) return;

    const changed =
      !radialAnim.initialized ||
      Math.abs(radialAnim.targetRatio - nextRatio) > 1e-4 ||
      radialAnim.targetVal !== current ||
      radialAnim.total !== safeTotal ||
      radialAnim.statusKey !== statusKey;

    if (!radialAnim.initialized) {
      radialAnim.initialized = true;
      radialAnim.displayedRatio = 0;
      radialAnim.displayedVal = 0;
      radialAnim.displayedPalette = { ...nextPal };
    }

    if (changed) {
      radialAnim.fromRatio = radialAnim.displayedRatio;
      radialAnim.fromVal = radialAnim.displayedVal;
      radialAnim.fromPalette = { ...radialAnim.displayedPalette };
      radialAnim.targetRatio = nextRatio;
      radialAnim.targetVal = current;
      radialAnim.targetPalette = { ...nextPal };
      radialAnim.total = safeTotal;
      radialAnim.statusKey = statusKey;
      radialAnim.startTime = performance.now();
      radialAnim.duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 600;
      if (radialAnim.rafId) cancelAnimationFrame(radialAnim.rafId);
      radialAnim.rafId = requestAnimationFrame(stepRadialAnimation);
    } else {
      paintRadialSvgInPlace(
        svg,
        radialAnim.displayedRatio,
        radialAnim.displayedVal,
        radialAnim.total,
        radialAnim.displayedPalette,
        radialAnim.statusKey,
      );
    }
  }

  function renderRadialProgressSvg(current, total, statusKey) {
    const safeTotal = Math.max(1, total);
    const targetRatio = Math.max(0, Math.min(1, current / safeTotal));
    const isDark = uiState.theme !== "light";
    const bgCut = isDark ? "#08121F" : "#FFFFFF";
    const p = radialAnim.initialized ? radialAnim.displayedPalette : RADIAL_PALETTES[statusKey] || RADIAL_PALETTES.running;
    const ratio = radialAnim.initialized ? radialAnim.displayedRatio : targetRatio;
    const shownVal = radialAnim.initialized ? Math.round(radialAnim.displayedVal) : current;

    // Strictly mirrors AlabRadialProgressIndicator (_kBaseSize = 326, gapAngle = pi/3)
    const cx = 163;
    const cy = 163;
    const outerRadius = 163;
    const outerRingWidth = 5;
    const outerRingRadius = outerRadius - outerRingWidth / 2; // 160.5
    const trackWidth = 50;
    const trackOuterRadius = outerRadius - outerRingWidth; // 158
    const trackInnerRadius = trackOuterRadius - trackWidth; // 108
    const trackCenterRadius = (trackOuterRadius + trackInnerRadius) / 2; // 133
    const tickCount = 80;
    const tickWidth = 4.6;
    const tickHeight = 18;
    const tickInnerR = trackCenterRadius - tickHeight / 2; // 124
    const tickOuterR = trackCenterRadius + tickHeight / 2; // 142
    const dotOuterR = 16; // dotOuterSize 32 / 2
    const dotInnerR = 12.5; // dotInnerSize 25 / 2

    // gapAngle = 60deg at bottom -> startAngle = 90 + 30 = 120deg, sweep = 300deg
    const startDeg = 120;
    const sweepDeg = 300;
    const endDeg = startDeg + sweepDeg;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const polar = (r, deg) => [cx + r * Math.cos(toRad(deg)), cy + r * Math.sin(toRad(deg))];
    const arcPath = (r, a0, a1) => {
      const [x0, y0] = polar(r, a0);
      const [x1, y1] = polar(r, a1);
      const large = a1 - a0 > 180 ? 1 : 0;
      return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
    };

    const tickGapDeg = sweepDeg / tickCount;
    const exactTicks = ratio * tickCount;
    const activeTickCount = Math.ceil(exactTicks);
    const ticks = [];
    for (let i = 0; i < tickCount; i++) {
      const deg = startDeg + tickGapDeg * i + tickGapDeg / 2;
      const [x1, y1] = polar(tickInnerR, deg);
      const [x2, y2] = polar(tickOuterR, deg);
      const isActive = i < activeTickCount && ratio > 0.0005;
      if (isActive) {
        const t = activeTickCount > 1 ? i / (activeTickCount - 1) : 1.0;
        const edgeFade = i === activeTickCount - 1 ? Math.max(0.15, Math.min(1, exactTicks - i)) : 1;
        const op = ((0.3 + 0.7 * t) * edgeFade).toFixed(3);
        ticks.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${p.tickActive}" stroke-opacity="${op}" stroke-width="${tickWidth}" />`);
      } else {
        ticks.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${bgCut}" stroke-opacity="1" stroke-width="${tickWidth}" />`);
      }
    }

    const dotDeg = startDeg + sweepDeg * ratio;
    const [dotX, dotY] = polar(trackCenterRadius, dotDeg);
    const dotOp = ratio > 0.0005 ? Math.min(1, ratio * 25).toFixed(2) : "0";

    return `
      <svg class="rc-radial-svg${statusKey === "running" ? " is-running" : ""}" viewBox="0 0 326 326" aria-label="执行进度 ${shownVal}/${safeTotal}">
        <defs>
          <linearGradient id="rcRingGradLive" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop data-rc-ring-s0 offset="0%" stop-color="${p.ringStart}" />
            <stop data-rc-ring-s1 offset="100%" stop-color="${p.ringEnd}" />
          </linearGradient>
          <linearGradient id="rcDotGradLive" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop data-rc-dot-s0 offset="0%" stop-color="${p.dotStart}" />
            <stop data-rc-dot-s1 offset="100%" stop-color="${p.dotEnd}" />
          </linearGradient>
        </defs>
        <circle data-rc-track cx="${cx}" cy="${cy}" r="${trackCenterRadius}" fill="none" stroke="${p.trackMid}" stroke-opacity="0.22" stroke-width="${trackWidth}" />
        <path class="rc-radial-outer-arc" d="${arcPath(outerRingRadius, startDeg, endDeg)}" fill="none" stroke="url(#rcRingGradLive)" stroke-width="${outerRingWidth}" stroke-linecap="round" />
        <g data-rc-ticks>${ticks.join("")}</g>
        <g data-rc-dot-group transform="translate(${dotX.toFixed(2)},${dotY.toFixed(2)})" opacity="${dotOp}">
          <circle class="rc-radial-dot-halo" cx="0" cy="0" r="${dotOuterR + 4}" fill="${p.ringEnd}" />
          <circle class="rc-radial-dot-outer" cx="0" cy="0" r="${dotOuterR}" fill="${bgCut}" />
          <circle class="rc-radial-dot-inner" cx="0" cy="0" r="${dotInnerR}" fill="url(#rcDotGradLive)" />
        </g>
        <text data-rc-val x="${cx}" y="${cy + 4}" text-anchor="middle" fill="${p.valueColor}" font-size="62" font-weight="700" font-family="Inter, sans-serif">${shownVal}</text>
        <text data-rc-tot x="${cx}" y="${cy + 42}" text-anchor="middle" fill="#AAAAAA" font-size="28" font-weight="500" font-family="Inter, sans-serif">/ ${safeTotal}</text>
      </svg>
    `;
  }

  function renderStatusBar(s, ctx) {
    const done = s.index >= s.steps.length;
    const running = ctx.playing;
    const paused = !running && s.elapsed > 0 && !done;
    const statusCls = running || paused ? "is-cyan" : "is-green";
    const statusText = paused ? "暂停" : running ? "运行中" : "空闲";
    const doorOpen = ctx.doorOpen;
    const doorText = doorOpen ? "门未关" : !uiState.doorProtection ? "保护已关闭" : "门已关";
    const doorTone = doorOpen ? "is-orange" : !uiState.doorProtection ? "is-blue" : "is-green";
    const now = new Date();
    const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    const yyyy = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const clock = `${hh}:${mm}:${ss} ${yyyy}/${mo}/${dd} ${weekdays[now.getDay()]}`;

    const bellOutlineSvg = `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
    const wifiSvg = uiState.wifiEnabled
      ? `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`
      : `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`;

    statusbar.hidden = false;
    statusbar.innerHTML = `
      <div class="rc-logo-box" title="OpenPrep">${LOGO_MARK}</div>
      <div class="rc-status-pills">
        <span class="rc-status-tag ${statusCls}">${statusText}</span>
        <button type="button" class="rc-door-entry ${doorTone}" data-rc-action="toggle-door" title="点击切换设备安全门">
          ${doorText}
        </button>
        <button type="button" class="rc-circle-btn${uiState.lightOn ? " is-active" : ""}" data-rc-action="toggle-light" title="${uiState.lightOn ? "照明已开启" : "照明已关闭"}">
          ${svgIcon("ic_sun.svg", "rc-svg-md")}
        </button>
        <button type="button" class="rc-circle-btn${uiState.buzzerOn ? " is-active" : ""}" data-rc-action="toggle-buzzer" title="${uiState.buzzerOn ? "蜂鸣器已开启" : "蜂鸣器已关闭"}">
          ${svgIcon("ic_pulse.svg", "rc-svg-md")}
        </button>
      </div>
      <div class="rc-status-right">
        <span class="rc-clock">${clock}</span>
        <button type="button" class="rc-bell-btn" data-rc-action="toggle-notif" title="通知中心">
          ${bellOutlineSvg}
        </button>
        <button type="button" class="rc-wifi-btn${uiState.wifiEnabled ? " is-connected" : ""}" data-rc-go="/settings/common/wifi" title="${uiState.wifiEnabled ? "网络已连接" : "网络未连接"}">
          ${wifiSvg}
        </button>
      </div>
      <button type="button" class="rc-avatar" data-rc-go="/settings/common" title="Admin · 账户设置">AD</button>
    `;
  }

  function renderNotifications(s, ctx) {
    notifPopover.hidden = !uiState.notifOpen;
    if (!uiState.notifOpen) return;
    notifPopover.innerHTML = `
      <div class="rc-notif-head">
        <strong>通知中心</strong>
        <button type="button" class="rc-text-btn" data-rc-action="toggle-notif">关闭</button>
      </div>
      <div class="rc-notif-list">
        <div class="rc-notif-item">
          <span class="rc-pill is-green">状态</span>
          <div>
            <b>OpenPrep 离线仿真服务已就绪</b>
            <small>8 通道移液器、侧向抓手与 5 位堆栈在线</small>
          </div>
        </div>
        <div class="rc-notif-item">
          <span class="rc-pill ${ctx.doorOpen ? "is-amber" : "is-blue"}">安全</span>
          <div>
            <b>${ctx.doorOpen ? "安全门当前处于开启状态" : "安全门保护已启用"}</b>
            <small>当前步骤：${escapeHtml(s.steps[s.index]?.title || "运行完成")}</small>
          </div>
        </div>
      </div>
    `;
  }

  function renderAlabDrawer(s) {
    const d = uiState.modCtrl.drawer;
    drawerHost.hidden = !d;
    if (!d) {
      drawerHost.innerHTML = "";
      return;
    }
    const mc = uiState.modCtrl;
    const closeSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    let title = "";
    let bodyHtml = "";
    let footerHtml = `<button type="button" class="rc-grad-btn rc-drawer-submit" data-rc-drawer-action="close">确认</button>`;

    if (d.kind === "pipette-comp") {
      title = "移液补偿";
      bodyHtml = `
        <p class="rc-drawer-desc">灵活八通道移液器（Flex-8）各通道体积线性补偿系数，当前均处于出厂校准基准。</p>
        <div class="rc-drawer-table">
          <div class="rc-drawer-tr is-head"><span>通道</span><span>K 系数</span><span>B 截距 (µL)</span><span>状态</span></div>
          ${Array.from({ length: 8 }, (_, i) => `<div class="rc-drawer-tr"><b>CH${i + 1}</b><span>1.000</span><span>0.00</span><span class="rc-dc-status is-green">正常</span></div>`).join("")}
        </div>
      `;
    } else if (d.kind === "pipette-safety") {
      title = "传感器状态";
      bodyHtml = `
        <div class="rc-drawer-status-banner is-ok">全部检测已通过</div>
        <div class="rc-drawer-kv"><span>温度检测</span><b>已启用</b></div>
        <div class="rc-drawer-kv"><span>吸头检测</span><b>已启用</b></div>
        <div class="rc-drawer-kv"><span>允许温度范围</span><b>15.0 ℃ ~ 55.0 ℃</b></div>
        <div class="rc-drawer-table">
          <div class="rc-drawer-tr is-head"><span>通道</span><span>电机温度</span><span>吸头在位</span><span>故障</span></div>
          ${s.channels
            .map(
              (c, i) => `<div class="rc-drawer-tr"><b>CH${i + 1}</b><span>${(26.4 + i * 0.2).toFixed(1)} ℃</span><span>${c.tip ? "已挂载" : "空"}</span><span class="rc-dc-status is-green">无</span></div>`,
            )
            .join("")}
        </div>
      `;
      footerHtml = `<button type="button" class="rc-grad-btn rc-drawer-submit" data-rc-drawer-action="refresh-safety">刷新状态</button>`;
    } else if (d.kind === "temp-set") {
      title = "设置温度";
      bodyHtml = `
        <p class="rc-drawer-desc">输入温控模块（板位 3-2）目标温度，范围 4 ~ 95 ℃。</p>
        <label class="rc-drawer-field">
          <span>目标温度</span>
          <div class="rc-drawer-input-unit">
            <input type="number" id="rcDrawerTempInput" min="4" max="95" step="0.5" value="${mc.tempTarget.toFixed(1)}" />
            <i>℃</i>
          </div>
          <small>有效范围：4 - 95 ℃</small>
        </label>
      `;
      footerHtml = `<button type="button" class="rc-grad-btn rc-drawer-submit" data-rc-drawer-action="apply-temp-set">确认</button>`;
    } else if (d.kind === "temp-comp" || d.kind === "hs-comp") {
      const isHs = d.kind === "hs-comp";
      title = "温度补偿";
      bodyHtml = `
        <p class="rc-drawer-desc">${isHs ? "加热振荡模块（2-2）" : "温控模块（3-2）"}板面温度偏置补偿设置。</p>
        <label class="rc-drawer-field">
          <span>温度偏置</span>
          <div class="rc-drawer-input-unit">
            <input type="number" id="rcDrawerCompInput" min="-5" max="5" step="0.1" value="${(isHs ? mc.hsComp : mc.tempComp).toFixed(1)}" />
            <i>℃</i>
          </div>
          <small>有效范围：-5.0 ~ +5.0 ℃</small>
        </label>
      `;
      footerHtml = `<button type="button" class="rc-grad-btn rc-drawer-submit" data-rc-drawer-action="${isHs ? "apply-hs-comp" : "apply-temp-comp"}">保存补偿</button>`;
    } else if (d.kind === "hs-temp") {
      title = "设置温控";
      bodyHtml = `
        <p class="rc-drawer-desc">输入加热振荡模块（板位 2-2）目标加热温度，范围 30 ~ 95 ℃。</p>
        <label class="rc-drawer-field">
          <span>目标温度</span>
          <div class="rc-drawer-input-unit">
            <input type="number" id="rcDrawerHsTempInput" min="30" max="95" step="0.5" value="${mc.hsTempTarget.toFixed(1)}" />
            <i>℃</i>
          </div>
          <small>有效范围：30 - 95 ℃</small>
        </label>
      `;
      footerHtml = `<button type="button" class="rc-grad-btn rc-drawer-submit" data-rc-drawer-action="apply-hs-temp">确认</button>`;
    } else if (d.kind === "hs-speed") {
      title = "设置震荡";
      bodyHtml = `
        <p class="rc-drawer-desc">输入加热振荡模块（板位 2-2）目标转速及旋转方向，范围 200 ~ 3000 rpm。</p>
        <label class="rc-drawer-field">
          <span>目标转速</span>
          <div class="rc-drawer-input-unit">
            <input type="number" id="rcDrawerHsRpmInput" min="200" max="3000" step="50" value="${Math.round(mc.hsRpm)}" />
            <i>rpm</i>
          </div>
          <small>有效范围：200 - 3000 rpm</small>
        </label>
        <label class="rc-drawer-field">
          <span>旋转方向</span>
          <select id="rcDrawerHsDirSelect" class="rc-drawer-select">
            <option value="cw"${mc.hsDir === "cw" ? " selected" : ""}>顺时针</option>
            <option value="ccw"${mc.hsDir === "ccw" ? " selected" : ""}>逆时针</option>
          </select>
        </label>
      `;
      footerHtml = `<button type="button" class="rc-grad-btn rc-drawer-submit" data-rc-drawer-action="apply-hs-speed">确认</button>`;
    } else if (d.kind === "pcr-run") {
      title = "运行温度程序";
      const profiles = ["PCR_2Cycle_Demo", "95°C 预变性标准扩增", "恒温孵育 37°C 30min"];
      bodyHtml = `
        <p class="rc-drawer-desc">选择热循环模块B（板位 4-1）预置温度程序并启动运行：</p>
        <div class="rc-drawer-radio-list">
          ${profiles
            .map(
              (name) => `
            <label class="rc-drawer-radio-item${mc.pcrMethod === name ? " is-selected" : ""}">
              <input type="radio" name="rcPcrMethod" value="${escapeHtml(name)}"${mc.pcrMethod === name ? " checked" : ""} />
              <span>${escapeHtml(name)}</span>
            </label>
          `,
            )
            .join("")}
        </div>
      `;
      footerHtml = `<button type="button" class="rc-grad-btn rc-drawer-submit" data-rc-drawer-action="apply-pcr-run">开始运行</button>`;
    } else if (d.kind === "pcr-methods") {
      title = "PCR温度程序文件管理";
      const files = [
        { name: "PCR_2Cycle_Demo", meta: "盖温 105°C · 2 循环 · 24 s" },
        { name: "95°C 预变性标准扩增", meta: "盖温 105°C · 30 循环 · 45 min" },
        { name: "恒温孵育 37°C 30min", meta: "盖温 42°C · 恒温 · 30 min" },
      ];
      bodyHtml = `
        <p class="rc-drawer-desc">当前热循环模块B（4-1）内置温度程序文件列表：</p>
        <div class="rc-drawer-list">
          ${files
            .map(
              (f) => `<div class="rc-drawer-list-item"><div><strong>${escapeHtml(f.name)}</strong><small>${escapeHtml(f.meta)}</small></div><span class="rc-dc-status is-green">就绪</span></div>`,
            )
            .join("")}
        </div>
      `;
    } else if (d.kind === "scanner-params") {
      title = "扫码参数";
      bodyHtml = `
        <p class="rc-drawer-desc">机械臂扫码模块（2-1）光学成像与条码解码参数：</p>
        <div class="rc-drawer-kv"><span>曝光时间</span><b>12.0 ms</b></div>
        <div class="rc-drawer-kv"><span>图像增益</span><b>2.0 ×</b></div>
        <div class="rc-drawer-kv"><span>解码超时</span><b>1500 ms</b></div>
        <div class="rc-drawer-kv"><span>支持码制</span><b>Code128 / DataMatrix / QR</b></div>
      `;
    } else if (d.kind === "scanner-loc") {
      title = "板位策略";
      bodyHtml = `
        <p class="rc-drawer-desc">配置机械臂扫码模块自动扫描覆盖的堆栈位：</p>
        <div class="rc-drawer-list">
          ${["S-1 (2层)", "S-2 (5层)", "S-3 (2层)", "S-4 (3层)", "S-5 (2层)"]
            .map((bay) => `<div class="rc-drawer-list-item"><strong>${bay}</strong><span class="rc-dc-status is-green">已启用</span></div>`)
            .join("")}
        </div>
      `;
    } else if (d.kind === "scanner-retry") {
      title = "重试策略";
      bodyHtml = `
        <p class="rc-drawer-desc">扫码识别失败时的自动重试配置：</p>
        <div class="rc-drawer-kv"><span>最大重试次数</span><b>3 次</b></div>
        <div class="rc-drawer-kv"><span>重试微调步距</span><b>±1.5 mm</b></div>
        <div class="rc-drawer-kv"><span>失败处理策略</span><b>弹窗提示人工确认</b></div>
      `;
    }

    drawerHost.innerHTML = `
      <div class="rc-alab-drawer-backdrop" data-rc-drawer-action="close"></div>
      <aside class="rc-alab-drawer" role="dialog" aria-label="${escapeHtml(title)}">
        <div class="rc-alab-drawer-head">
          <h4>${escapeHtml(title)}</h4>
          <button type="button" class="rc-alab-drawer-close" data-rc-drawer-action="close" aria-label="关闭">${closeSvg}</button>
        </div>
        <div class="rc-alab-drawer-body">${bodyHtml}</div>
        <div class="rc-alab-drawer-foot">${footerHtml}</div>
      </aside>
    `;
  }

  function renderTabBar(ctx) {
    tabbar.hidden = false;
    const tabs = ctx.playing
      ? [
          { route: "/home", id: "home", icon: "ic_tab_home.svg", label: "首页" },
          { route: "/device", id: "device", icon: "ic_tab_device.svg", label: "设备" },
          { route: "/workbench", id: "workbench", icon: "ic_tab_workbench.svg", label: "工作台" },
          { route: "/protocol", id: "protocol", icon: "ic_tab_protocol.svg", label: "协议" },
          { route: "/record", id: "record", icon: "ic_record.svg", label: "记录" },
          { route: "/settings/common", id: "settings", icon: "ic_tab_settings.svg", label: "设置" },
        ]
      : [
          { route: "/home", id: "home", icon: "ic_tab_home.svg", label: "首页" },
          { route: "/device", id: "device", icon: "ic_tab_device.svg", label: "设备" },
          { route: "/protocol", id: "protocol", icon: "ic_tab_protocol.svg", label: "协议" },
          { route: "/record", id: "record", icon: "ic_record.svg", label: "记录" },
          { route: "/settings/common", id: "settings", icon: "ic_tab_settings.svg", label: "设置" },
        ];
    const currentTab = activeMainTab(uiState.route);
    const modeKey = ctx.playing ? "running" : "idle";
    if (lastTabBarMode !== modeKey) {
      lastTabBarMode = modeKey;
      tabbar.innerHTML = tabs
        .map(
          (t) => `<div class="rc-tab-slot"><button type="button" class="rc-tab" data-rc-tab-id="${t.id}" data-rc-go="${t.route}">${svgIcon(t.icon, "rc-svg-tab")}<b>${t.label}</b></button></div>`,
        )
        .join("");
    }
    for (const btn of tabbar.querySelectorAll(".rc-tab")) {
      btn.classList.toggle("is-active", btn.dataset.rcTabId === currentTab);
    }
  }

  // ── 1. 首页 (/home) ──
  function renderHome(s, ctx) {
    const done = s.index >= s.steps.length;
    const running = ctx.playing;
    const stepText = done ? "运行完成" : s.steps[s.index]?.title || "待运行";
    const progress = Math.max(
      0,
      Math.min(1, (s.index + s.time / (s.steps[s.index]?.duration || 1)) / Math.max(1, s.steps.length)),
    );
    const pct = Math.round(progress * 100);
    const playLabel = running ? "Ⅱ 暂停任务" : done ? "↻ 再次运行" : s.elapsed > 0 ? "▶ 继续运行" : "▶ 开始运行";

    return `
      <div class="rc-home">
        <div class="rc-freq-row">
          <button type="button" class="rc-init-btn" data-rc-action="init-device">
            ${svgIcon("ic_refresh.svg", "rc-svg-lg")}
            <strong>初始化</strong>
          </button>
          <div class="rc-panel rc-env-panel">
            <button type="button" class="rc-env-card${uiState.hoodOn ? " is-running" : ""}" data-rc-action="toggle-hood">
              <span class="rc-corner-tag ${uiState.hoodOn ? "is-blue" : "is-muted"}">${uiState.hoodOn ? "运行中" : "已关闭"}</span>
              <span class="rc-env-icon">${svgIcon("ic_wind.svg", "rc-svg-md")}</span>
              <strong>层流罩</strong>
              <small>${svgIcon("ic_shalou.svg", "rc-svg-xs")} ${formatTimer(uiState.hoodStartedAt)}</small>
            </button>
            <button type="button" class="rc-env-card${uiState.uvOn ? " is-running" : ""}" data-rc-action="toggle-uv">
              <span class="rc-corner-tag ${uiState.uvOn ? "is-blue" : "is-muted"}">${uiState.uvOn ? "运行中" : "已关闭"}</span>
              <span class="rc-env-icon">${svgIcon("ic_sun.svg", "rc-svg-md")}</span>
              <strong>灭菌灯</strong>
              <small>${svgIcon("ic_shalou.svg", "rc-svg-xs")} ${formatTimer(uiState.uvStartedAt)}</small>
            </button>
            <button type="button" class="rc-clean-card" data-rc-action="clean">
              ${svgIcon("ic_besom.svg", "rc-svg-md")}
              <strong>清洁</strong>
            </button>
          </div>
          <div class="rc-panel rc-mod-panel">
            <div class="rc-mod-card">
              <div class="rc-mod-head"><span>温控模块</span>${svgIcon("ic_module_temp.svg", "rc-svg-sm")}</div>
              <div class="rc-mod-row"><span>3-2</span><b>${s.temp.toFixed(1)}°C</b></div>
              <div class="rc-mod-row${Math.abs(s.temp - 22) > 0.5 ? " is-active" : ""}"><span>3-2</span><b>${Math.abs(s.temp - 22) > 0.5 ? "12.0°C" : "--°C"}</b></div>
            </div>
            <div class="rc-mod-card">
              <div class="rc-mod-head"><span>加热振荡</span>${svgIcon("ic_module_heatShaker.svg", "rc-svg-sm")}</div>
              <div class="rc-mod-row"><span>2-2</span><b>${s.heat.toFixed(1)}°C | ${s.rpm > 0 ? `${Math.round(s.rpm)} rpm` : "-- rpm"}</b></div>
              <div class="rc-mod-row${s.rpm > 0 || s.heat > 25 ? " is-active" : ""}"><span>2-2</span><b>${s.rpm > 0 || s.heat > 25 ? "32.0°C | 450 rpm" : "--°C | -- rpm"}</b></div>
            </div>
            <div class="rc-mod-card">
              <div class="rc-mod-head"><span>PCR 模块</span>${svgIcon("ic_module_pcr.svg", "rc-svg-sm")}</div>
              <div class="rc-mod-row"><span>4-1</span><b>${s.pcr.toFixed(1)}°C | ${s.lid === 1 ? "开盖" : "闭盖"}</b></div>
              <div class="rc-mod-row${s.cycle > 0 || s.pcr > 30 ? " is-active" : ""}"><span>4-1</span><b>${s.cycle > 0 ? `循环 ${s.cycle}/2` : "--°C | --°C"}</b></div>
            </div>
          </div>
        </div>

        <div class="rc-home-bottom">
          <section class="rc-col-reminder">
            <h3>温馨提醒</h3>
            <div class="rc-panel rc-reminder-list">
              <div class="rc-reminder-item">
                <div class="rc-rem-img"><img src="${IMG_BASE}/ic_pipette.png" alt="灵活八通道移液器" /></div>
                <div class="rc-rem-info">
                  <strong>灵活八通道移液器</strong>
                  <small>${svgIcon("ic_clock.svg", "rc-svg-xs")} 2026-12-09 10:15</small>
                </div>
                <button type="button" class="rc-rem-action" data-rc-go="/calibration/pipette">重新校准 ›</button>
              </div>
              <div class="rc-reminder-item">
                <div class="rc-rem-img"><img src="${IMG_BASE}/ic_gripper.png" alt="侧向夹持抓手" /></div>
                <div class="rc-rem-info">
                  <strong>侧向夹持抓手</strong>
                  <small>${svgIcon("ic_clock.svg", "rc-svg-xs")} 2026-12-09 10:18</small>
                </div>
                <button type="button" class="rc-rem-action" data-rc-go="/calibration/gripper">重新校准 ›</button>
              </div>
              <div class="rc-reminder-item">
                <div class="rc-rem-img"><img src="${IMG_BASE}/buffer_module.png" alt="5 位堆栈模块" /></div>
                <div class="rc-rem-info">
                  <strong>5 位堆栈模块</strong>
                  <small>${svgIcon("ic_clock.svg", "rc-svg-xs")} S-1 ~ S-5 已校准</small>
                </div>
                <button type="button" class="rc-rem-action" data-rc-go="/calibration/gripper">重新校准 ›</button>
              </div>
            </div>
          </section>

          <section class="rc-col-tasks">
            <h3>${running ? "运行中任务" : "最近任务"}</h3>
            <div class="rc-panel rc-task-card">
              <div class="rc-task-head">
                <div>
                  <strong>八通道移液与模块联动</strong>
                  <p>${escapeHtml(stepText)}</p>
                </div>
                <span class="rc-pct">${pct}%</span>
              </div>
              <div class="rc-progress-track">
                <div class="rc-progress-fill ${running ? "is-blue" : "is-green"}" style="width:${pct}%"></div>
              </div>
              <div class="rc-task-meta">
                <div><small>执行人</small><b>Admin</b></div>
                <div><small>步骤数</small><b>${s.index} / ${s.steps.length}</b></div>
                <div><small>已用时长</small><b>${formatDuration(s.elapsed)}</b></div>
              </div>
              <div class="rc-task-split">
                <div class="rc-task-deck-thumb">
                  ${renderPrepAllDeckBoard(s, PROTOCOLS[0], true, { thumbnail: true })}
                </div>
                <div class="rc-task-actions">
                  <button type="button" class="rc-grad-btn" data-rc-action="${done ? "restart-run" : "toggle-play"}">${playLabel}</button>
                  <button type="button" class="rc-outline-btn" data-rc-go="/record/run-detail">查看详情</button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    `;
  }

  // ── 2. 设备页 (/device) — 严格对齐 prepall-robot-client DevicePage ──
  function renderDevice(s, ctx) {
    const hoodTimer = uiState.hoodOn && uiState.hoodStartedAt ? formatTimer(uiState.hoodStartedAt) : "风速：3";
    const uvTimer = uiState.uvOn && uiState.uvStartedAt ? formatTimer(uiState.uvStartedAt) : "关";
    const opItem = ({ flex, cls = "", label, icon, on, statusHtml, showSwitch = true, action }) => `
      <div class="rc-dev-op-item${cls ? ` ${cls}` : ""}${on ? " is-on" : ""}" style="flex:${flex} 1 0" data-rc-action="${action}" role="button" tabindex="0">
        <div class="rc-dev-op-top">
          <span class="rc-dev-op-label">${label}</span>
          ${svgIcon(icon, `rc-dev-op-ico${on ? " is-active" : ""}`)}
        </div>
        <div class="rc-dev-op-bot">
          <div class="rc-dev-op-status">${statusHtml}</div>
          ${showSwitch ? `<span class="rc-switch rc-dev-switch${on ? " is-on" : ""}" aria-hidden="true"></span>` : ""}
        </div>
      </div>
    `;

    return `
      <div class="rc-page rc-device-page">
        <div class="rc-dev-top-row" data-key="device-top-operations-row">
          <button type="button" class="rc-dev-home-all" style="flex:10 1 0" data-rc-action="reset-run">
            ${svgIcon("ic_tab_reset.svg", "rc-dev-home-ico")}
            <span>复位</span>
          </button>
          ${opItem({
            flex: 16,
            label: "状态灯",
            icon: "ic_bulb.svg",
            on: uiState.ledOn,
            showSwitch: uiState.ledOn,
            action: "toggle-led",
            statusHtml: uiState.ledOn
              ? `<span class="rc-dev-led-bar" style="background:${ctx.playing ? "#1484fc" : "#31da9f"}"></span>`
              : `<span class="rc-dev-op-val">关</span>`,
          })}
          ${opItem({
            flex: 14,
            label: "照明",
            icon: "ic_sun.svg",
            on: uiState.lightOn,
            action: "toggle-light",
            statusHtml: `<span class="rc-dev-op-val">${uiState.lightOn ? "常开" : "关"}</span>`,
          })}
          ${opItem({
            flex: 14,
            label: "蜂鸣",
            icon: "ic_pulse.svg",
            on: uiState.buzzerOn,
            action: "toggle-buzzer",
            statusHtml: `<span class="rc-dev-op-val">${uiState.buzzerOn ? "开启" : "关"}</span>`,
          })}
          ${opItem({
            flex: 14,
            label: "层流罩",
            icon: "ic_wind.svg",
            on: uiState.hoodOn,
            action: "toggle-hood",
            statusHtml: `<span class="rc-dev-op-val">${uiState.hoodOn ? hoodTimer : "关"}</span>`,
          })}
          ${opItem({
            flex: 14,
            label: "灭菌灯",
            icon: "ic_sunrise.svg",
            on: uiState.uvOn,
            action: "toggle-uv",
            statusHtml: `<span class="rc-dev-op-val">${uvTimer}</span>`,
          })}
        </div>

        ${renderDeviceDetailSections(s, "devicePage")}
      </div>
    `;
  }

  // ── 3. 协议页 (/protocol) ──
  function renderProtocolListHtml() {
    const q = (uiState.searchQuery || "").trim().toLowerCase();
    const list = PROTOCOLS.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q),
    );
    const jsonBadgeSvg =
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M8.5 5C7.1 5 6.5 5.8 6.5 7.2V9.5C6.5 10.6 5.9 11.5 4.8 12C5.9 12.5 6.5 13.4 6.5 14.5V16.8C6.5 18.2 7.1 19 8.5 19" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M15.5 5C16.9 5 17.5 5.8 17.5 7.2V9.5C17.5 10.6 18.1 11.5 19.2 12C18.1 12.5 17.5 13.4 17.5 14.5V16.8C17.5 18.2 16.9 19 15.5 19" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="12" r="1.6" fill="currentColor" opacity="0.75"/></svg>';
    if (list.length === 0) {
      return `<div class="rc-empty-note" style="padding:28px;text-align:center;opacity:0.7;">未找到匹配的协议</div>`;
    }
    return list
      .map(
        (p) => `
      <div class="rc-proto-item" data-rc-preview="${p.id}">
        <span class="rc-proto-corner-badge ${p.isPython ? "is-py" : "is-json"}">${jsonBadgeSvg}<span>${p.isPython ? "PY" : "JSON"}</span></span>
        <div class="rc-proto-main">
          <strong class="rc-proto-name">${escapeHtml(p.name)}</strong>
          <div class="rc-proto-grid">
            <span>创建人：${escapeHtml(p.author)}</span>
            <span>描述：${escapeHtml(p.desc)}</span>
          </div>
          <div class="rc-proto-grid">
            <span>运行次数：${p.runCount}</span>
            <span>最近运行：${escapeHtml(p.updatedAt)}</span>
          </div>
        </div>
        <div class="rc-proto-actions">
          <button type="button" class="rc-grad-btn rc-proto-btn" data-rc-preview="${p.id}">▶ 执行</button>
          <div class="rc-proto-more-wrap">
            <button type="button" class="rc-proto-more" data-rc-proto-menu="${p.id}">⋯ 更多</button>
            ${
              uiState.protoMenuId === p.id
                ? `
              <div class="rc-dropdown-menu" data-rc-stop>
                <button type="button" class="rc-dropdown-item" data-rc-action="export-protocol">⤓ 导出协议</button>
                <button type="button" class="rc-dropdown-item is-danger" data-rc-action="delete-protocol">🗑 删除</button>
              </div>
            `
                : ""
            }
          </div>
        </div>
      </div>
    `,
      )
      .join("");
  }

  function renderProtocol(s, ctx) {
    return `
      <div class="rc-page rc-proto-page">
        <div class="rc-page-head">
          <h3>协议</h3>
          <div class="rc-btn-group">
            <input type="search" class="rc-search" placeholder="搜索协议名称…" value="${escapeHtml(uiState.searchQuery)}" data-rc-search="protocol" />
            <button type="button" class="rc-upload-sq" data-rc-action="import-tip" title="导入协议">${svgIcon("ic_upload_prepall.svg", "rc-svg-md")}</button>
          </div>
        </div>
        <div class="rc-panel rc-proto-container">
          <div class="rc-proto-list" data-rc-list="protocol">
            ${renderProtocolListHtml()}
          </div>
        </div>
      </div>
    `;
  }

  // ── 3b. 协议检查 / 预览页 (/protocol/preview) — 严格对齐 prepall-robot-client ProtocolPreviewPage ──
  function renderProtocolPreview(s, ctx) {
    const proto = PROTOCOLS.find((p) => p.id === uiState.previewProtocolId) || PROTOCOLS[0];
    const stepCount = proto.builtin ? s.steps.length : (proto.stepCount || s.steps.length);
    const tabs = [
      { id: "overview", label: "概览" },
      { id: "params", label: "实验参数" },
      { id: "deck", label: "台面" },
      { id: "stack", label: "堆栈" },
      { id: "steps", label: "步骤" },
    ];

    let tabBody = "";
    if (uiState.previewTab === "overview") {
      tabBody = `
        <div class="rc-pv-overview">
          <div class="rc-pv-sec-title"><i class="rc-pv-sec-bar"></i><span>协议信息</span></div>
          <div class="rc-pv-card">
            <div class="rc-pv-info-row">
              <span class="rc-pv-info-label">协议描述</span>
              <span class="rc-pv-info-val">${escapeHtml(proto.desc)}</span>
            </div>
            <div class="rc-pv-info-row">
              <span class="rc-pv-info-label">实验步骤数</span>
              <span class="rc-pv-info-val"><b class="rc-pv-step-pill">${stepCount}</b></span>
            </div>
            <div class="rc-pv-info-row">
              <span class="rc-pv-info-label">导入人员</span>
              <span class="rc-pv-info-val">${escapeHtml(proto.author)}</span>
            </div>
            <div class="rc-pv-info-row">
              <span class="rc-pv-info-label">导入时间</span>
              <span class="rc-pv-info-val is-tabular">${escapeHtml(proto.importTime || proto.updatedAt)}</span>
            </div>
          </div>

          <div class="rc-pv-sec-title"><i class="rc-pv-sec-bar"></i><span>设备配置</span></div>
          <div class="rc-pv-card rc-pv-device-card">
            <div class="rc-pv-dev-group">
              <div class="rc-pv-dev-head">
                <strong>移液器&amp;抓手</strong>
                <span class="rc-pv-count-pill">${proto.pipettes.length}</span>
              </div>
              <div class="rc-pv-dev-list">
                ${proto.pipettes.map((p) => `<div class="rc-pv-dev-item">${escapeHtml(p)}</div>`).join("")}
              </div>
            </div>
            <div class="rc-pv-divider"></div>
            <div class="rc-pv-dev-group">
              <div class="rc-pv-dev-head">
                <strong>模块</strong>
                <span class="rc-pv-count-pill">${proto.modules.length}</span>
              </div>
              <div class="rc-pv-dev-list">
                ${proto.modules
                  .map(
                    (m) => `
                  <div class="rc-pv-dev-item rc-pv-mod-row">
                    <span class="rc-pv-slot-badge">${escapeHtml(m.slot)}</span>
                    <span>${escapeHtml(m.name)}</span>
                  </div>
                `,
                  )
                  .join("")}
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (uiState.previewTab === "params") {
      tabBody = `
        <div class="rc-pv-empty">
          <div class="rc-pv-empty-icon">☰</div>
          <strong>暂无实验参数</strong>
          <small>当前 JSON 协议未配置运行前可变参数</small>
        </div>
      `;
    } else if (uiState.previewTab === "deck") {
      tabBody = `
        <div class="rc-pv-split">
          <div class="rc-pv-split-left">
            <div class="rc-pv-subhead"><strong>台面槽位明细</strong><span>${proto.deckSlots.length} 项</span></div>
            <div class="rc-pv-slot-list">
              ${proto.deckSlots
                .map(
                  (d) => `
                <div class="rc-pv-dev-item rc-pv-mod-row">
                  <span class="rc-pv-slot-badge">${escapeHtml(d.slot)}</span>
                  <div class="rc-pv-slot-meta">
                    <b>${escapeHtml(d.item)}</b>
                    <small>${escapeHtml(d.sub)}</small>
                  </div>
                </div>
              `,
                )
                .join("")}
            </div>
          </div>
          <div class="rc-pv-split-right">
            ${renderPrepAllDeckBoard(s, proto, false)}
          </div>
        </div>
      `;
    } else if (uiState.previewTab === "stack") {
      tabBody = `
        <div class="rc-pv-split">
          <div class="rc-pv-split-left">
            <div class="rc-pv-subhead"><strong>堆栈配置明细</strong><span>5 位堆栈</span></div>
            <div class="rc-pv-slot-list">
              ${proto.stackItems
                .map(
                  (st) => `
                <div class="rc-pv-dev-item rc-pv-mod-row">
                  <span class="rc-pv-slot-badge">${escapeHtml(st.bay)}</span>
                  <div class="rc-pv-slot-meta">
                    <b>${escapeHtml(st.bay)} (${escapeHtml(st.cap)}) · ${escapeHtml(st.status)}</b>
                    <small>${escapeHtml(st.items.length ? st.items.join(" / ") : "无初始耗材")}</small>
                  </div>
                </div>
              `,
                )
                .join("")}
            </div>
          </div>
          <div class="rc-pv-split-right">
            ${renderPrepAllStackBoard(s, proto, false)}
          </div>
        </div>
      `;
    } else {
      const groups = buildRunStepGroups(s.steps);
      const totalDur = s.steps.reduce((acc, st) => acc + (st.duration || 0), 0);
      const waitIcoUrl = new URL(`${IMG_BASE}/ic_waiting.png`, document.baseURI).href;

      const pillItems = groups
        .map((g, gi) => {
          const isCur = uiState.previewActiveStepId === g.id || (!uiState.previewActiveStepId && gi === 0);
          return `
            <button type="button" class="rc-step-pill ${isCur ? "is-active" : "is-pending"}" data-rc-pv-step-locate="${g.id}" title="${escapeHtml(`${gi + 1}. ${g.name}`)}">
              ${gi + 1}
            </button>
          `;
        })
        .join("");

      const stepCards = groups
        .map((g, gi) => {
          const stepNumber = gi + 1;
          const isExpanded = uiState.previewExpandedSteps.has(g.id);
          let groupDur = 0;
          for (let offset = 0; offset < g.count; offset++) {
            groupDur += s.steps[g.start + offset]?.duration || 0;
          }

          let childrenHtml = "";
          if (isExpanded) {
            const cmdRows = [];
            for (let offset = 0; offset < g.count; offset++) {
              const cmd = s.steps[g.start + offset];
              cmdRows.push(`
                <div class="rc-step-cmd-row is-pending is-preview-cmd">
                  <span class="rc-step-cmd-ico">
                    <span class="rc-cmd-ico-mask is-pending" style="--rc-cmd-ico:url('${waitIcoUrl}')" aria-hidden="true"></span>
                  </span>
                  <span class="rc-step-cmd-text">${stepNumber}.${offset + 1} ${escapeHtml(cmd?.title || "")}</span>
                  <small class="rc-pv-step-dur">${(cmd?.duration || 0).toFixed(1)}s</small>
                </div>
              `);
            }
            childrenHtml = `<div class="rc-step-cmd-list">${cmdRows.join("")}</div>`;
          }

          return `
            <section class="rc-step-group is-pending is-preview-group${isExpanded ? " is-expanded" : ""}" data-rc-pv-step-card="${g.id}">
              <div class="rc-step-group-head" data-rc-pv-step-toggle="${g.id}" role="button" tabindex="0" aria-expanded="${isExpanded}">
                <div class="rc-step-group-main">
                  <div class="rc-step-group-title-row">
                    <img class="rc-step-type-ico is-pending" src="${IMG_BASE}/${g.icon}" alt="" />
                    <span class="rc-step-group-title">${stepNumber}. ${escapeHtml(g.name)}</span>
                  </div>
                  ${g.desc ? `<div class="rc-step-group-desc is-preview-desc">${escapeHtml(g.desc)}</div>` : ""}
                </div>
                <div class="rc-pv-group-meta">
                  <span class="rc-pv-group-badge">${g.count} 条 · ${groupDur.toFixed(1)}s</span>
                  <span class="rc-step-chevron" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="6 9 12 15 18 9"/>
                    </svg>
                  </span>
                </div>
              </div>
              ${childrenHtml}
            </section>
          `;
        })
        .join("");

      tabBody = `
        <div class="rc-step-split rc-pv-steps-split">
          <div class="rc-step-rail-wrap">
            <div class="rc-step-rail" data-rc-scroll-key="pv-step-rail">${pillItems}</div>
          </div>
          <div class="rc-step-panel">
            <div class="rc-step-toolbar rc-pv-step-toolbar">
              <button type="button" class="rc-step-expand-btn" data-rc-action="pv-step-toggle-expand-all">
                ${svgIcon(uiState.previewAllExpanded ? "ic_col.svg" : "ic_expan.svg", "rc-step-expand-ico")}
                <span>${uiState.previewAllExpanded ? "全部收起" : "全部展开"}</span>
              </button>
              <span class="rc-pv-step-summary">共 ${groups.length} 个步骤 · ${s.steps.length} 条指令 · 预计 ${totalDur.toFixed(1)}s</span>
            </div>
            <div class="rc-step-groups-scroll" data-rc-scroll-key="pv-step-cards">${stepCards}</div>
          </div>
        </div>
      `;
    }

    return `
      <div class="rc-pv-page">
        <div class="rc-pv-topbar">
          <button type="button" class="rc-pv-back-btn" data-rc-go="/protocol" title="返回协议列表">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M15 18L9 12L15 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <div class="rc-pv-title-strip">
            <strong class="rc-pv-title-text">${escapeHtml(proto.name)}</strong>
            <span class="rc-pv-ver-badge">${escapeHtml(proto.version || "v1.0.0.0")}</span>
            <div class="rc-pv-more-wrap">
              <button type="button" class="rc-pv-more-btn" data-rc-action="toggle-preview-menu" title="更多">⋮</button>
              ${
                uiState.previewMenuOpen
                  ? `
                <div class="rc-dropdown-menu" data-rc-stop>
                  <button type="button" class="rc-dropdown-item is-danger" data-rc-action="delete-protocol">🗑 删除</button>
                </div>
              `
                  : ""
              }
            </div>
          </div>
          <button type="button" class="rc-pv-start-btn" data-rc-action="start-protocol-run" ${uiState.checkingProtocol ? "disabled" : ""}>
            ▶ 开始执行
          </button>
        </div>

        <div class="rc-pv-panel">
          <div class="rc-pv-tabbar" role="tablist">
            ${tabs
              .map(
                (t) => `<button type="button" role="tab" aria-selected="${uiState.previewTab === t.id}" class="rc-pv-tab${uiState.previewTab === t.id ? " is-active" : ""}" data-rc-pv-tab="${t.id}">${t.label}</button>`,
              )
              .join("")}
          </div>
          <div class="rc-pv-body${uiState.previewTab === "steps" ? " is-steps-tab" : ""}">${tabBody}</div>
        </div>

        ${
          uiState.checkingProtocol
            ? `<div class="rc-loading-mask"><div class="rc-loading-box"><i class="rc-spinner"></i><span>正在校验协议并准备执行…</span></div></div>`
            : ""
        }
      </div>
    `;
  }

  // ── 4. 执行记录页 (/record) ──
  function renderRecordListHtml(s, ctx) {
    const done = s.index >= s.steps.length;
    const statusText = ctx.playing ? "运行中" : done ? "已完成" : s.elapsed > 0 ? "已暂停" : "待运行";
    const statusCls = ctx.playing ? "is-blue" : done ? "is-green" : s.elapsed > 0 ? "is-amber" : "is-muted";
    const progress = Math.round(
      ((s.index + s.time / (s.steps[s.index]?.duration || 1)) / Math.max(1, s.steps.length)) * 100,
    );
    const entries = [
      {
        title: "八通道移液与模块联动",
        statusText,
        statusCls,
        checked: true,
        label: "选择当前记录",
        stepText: `${s.index}/${s.steps.length}`,
        startedAt: "2026-12-09 16:10",
        duration: formatDuration(s.elapsed),
        progress,
        fillCls: ctx.playing ? "is-blue" : "is-green",
      },
      {
        title: "八通道移液与模块联动",
        statusText: "已完成",
        statusCls: "is-green",
        checked: false,
        label: "选择历史记录",
        stepText: `${s.steps.length}/${s.steps.length}`,
        startedAt: "2026-12-09 11:32",
        duration: "01:48",
        progress: 100,
        fillCls: "is-green",
      },
    ];
    const q = (uiState.recordQuery || "").trim().toLowerCase();
    const filtered = q
      ? entries.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.statusText.toLowerCase().includes(q) ||
            item.startedAt.toLowerCase().includes(q),
        )
      : entries;
    if (filtered.length === 0) {
      return `<div class="rc-empty-note" style="padding:28px;text-align:center;opacity:0.7;">未找到匹配的执行记录</div>`;
    }
    return filtered
      .map(
        (item) => `
      <div class="rc-record-item" data-rc-go="/record/run-detail">
        <input type="checkbox" class="rc-rec-check" ${item.checked ? "checked" : ""} aria-label="${item.label}" />
        <div class="rc-rec-main">
          <div class="rc-detail-head">
            <strong>${escapeHtml(item.title)}</strong>
            <span class="rc-pill ${item.statusCls}">${escapeHtml(item.statusText)}</span>
          </div>
          <div class="rc-rec-meta">
            <span>步骤进度：<b>${item.stepText}</b></span>
            <span>开始时间：<b>${item.startedAt}</b></span>
            <span>运行时长：<b>${item.duration}</b></span>
          </div>
          <div class="rc-progress-track">
            <div class="rc-progress-fill ${item.fillCls}" style="width:${item.progress}%"></div>
          </div>
        </div>
      </div>
    `,
      )
      .join("");
  }

  function renderRecord(s, ctx) {
    return `
      <div class="rc-page">
        <div class="rc-page-head">
          <h3>执行记录</h3>
          <div class="rc-btn-group">
            <input type="search" class="rc-search" placeholder="搜索执行记录…" value="${escapeHtml(uiState.recordQuery)}" data-rc-search="record" />
            <button type="button" class="rc-outline-btn rc-sm" data-rc-action="export-run" ${s.elapsed > 0 ? "" : "disabled"}>导出仿真记录</button>
          </div>
        </div>
        <div class="rc-proto-list" data-rc-list="record">
          ${renderRecordListHtml(s, ctx)}
        </div>
      </div>
    `;
  }

  // ── 4b. 工作台 / 运行详情页 (/workbench, /record/run-detail) — 严格对齐 prepall-robot-client PrepAllRunDetailPage ──
  function renderRunStepsLeft(s, ctx, statusKey) {
    const groups = buildRunStepGroups(s.steps);
    const totalSteps = s.steps.length;
    const done = s.index >= totalSteps;
    const running = ctx.playing;
    const isIdle = statusKey === "idle";
    const currentIdx = Math.min(totalSteps - 1, Math.max(0, s.index));

    const activeGroup = !done
      ? groups.find((g) => currentIdx >= g.start && currentIdx < g.start + g.count)
      : null;

    if (activeGroup && !uiState.runAutoExpandedSteps.has(activeGroup.id)) {
      uiState.runAutoExpandedSteps.add(activeGroup.id);
      uiState.runExpandedSteps.add(activeGroup.id);
    }

    const validIds = new Set(groups.map((g) => g.id));
    const selectedCount = [...uiState.runSelectedSteps].filter((id) => validIds.has(id)).length;
    const canRunSelected = isIdle && selectedCount > 0;

    const pillItems = groups
      .map((g, gi) => {
        const isCompleted = done || g.start + g.count <= s.index;
        const isActive = !isCompleted && activeGroup?.id === g.id;
        const cls = isActive ? "is-active" : isCompleted ? "is-done" : "is-pending";
        return `
          <button type="button" class="rc-step-pill ${cls}" data-rc-step-locate="${g.id}" title="${escapeHtml(`${gi + 1}. ${g.name}`)}">
            ${gi + 1}
          </button>
        `;
      })
      .join("");

    const stepCards = groups
      .map((g, gi) => {
        const stepNumber = gi + 1;
        const endIdx = g.start + g.count;
        const isCompleted = done || endIdx <= s.index;
        const isActive = !isCompleted && activeGroup?.id === g.id;
        const isExpanded = uiState.runExpandedSteps.has(g.id);
        const isSelected = uiState.runSelectedSteps.has(g.id);
        const stateCls = isCompleted ? "is-done" : isActive ? "is-active" : "is-pending";

        const leadingControl = uiState.runSelectionMode
          ? `
            <label class="rc-step-check-wrap" data-rc-stop="1">
              <input type="checkbox" class="rc-step-checkbox" data-rc-step-check="${g.id}" ${isSelected ? "checked" : ""} ${isIdle ? "" : "disabled"} />
            </label>
          `
          : `
            <button type="button" class="rc-step-single-play${isIdle ? "" : " is-disabled"}" data-rc-step-play="${g.id}" data-rc-stop="1" title="${isIdle ? `单步执行：${escapeHtml(g.name)}` : "运行中不可单步执行"}" ${isIdle ? "" : "disabled"}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9.5"/>
                <polygon points="10,8.2 16,12 10,15.8" fill="currentColor" stroke="none"/>
              </svg>
            </button>
          `;

        const typeIconHtml =
          isActive && running
            ? `<span class="rc-step-spinner" aria-hidden="true"></span>`
            : `<img class="rc-step-type-ico ${stateCls}" src="${IMG_BASE}/${g.icon}" alt="" />`;

        let childrenHtml = "";
        if (isExpanded) {
          const cmdRows = [];
          for (let offset = 0; offset < g.count; offset++) {
            const globalIndex = g.start + offset;
            const cmd = s.steps[globalIndex];
            const isCmdDone = done || globalIndex < s.index;
            const isCmdCurrent = !isCmdDone && globalIndex === s.index;
            const cmdCls = isCmdDone ? "is-done" : isCmdCurrent ? "is-active" : "is-pending";
            const cmdIcon = isCmdCurrent && running
              ? `<span class="rc-cmd-spinner" aria-hidden="true"></span>`
              : isCmdDone
                ? `<span class="rc-cmd-ico-mask is-done" style="--rc-cmd-ico:url('${new URL(`${IMG_BASE}/ic_checked.png`, document.baseURI).href}')" aria-hidden="true"></span>`
                : `<span class="rc-cmd-ico-mask ${cmdCls}" style="--rc-cmd-ico:url('${new URL(`${IMG_BASE}/ic_waiting.png`, document.baseURI).href}')" aria-hidden="true"></span>`;

            cmdRows.push(`
              <div class="rc-step-cmd-row ${cmdCls}" data-rc-cmd-idx="${globalIndex}">
                <span class="rc-step-cmd-ico">${cmdIcon}</span>
                <span class="rc-step-cmd-text">${stepNumber}.${offset + 1} ${escapeHtml(cmd?.title || "")}</span>
              </div>
            `);
          }
          childrenHtml = `<div class="rc-step-cmd-list">${cmdRows.join("")}</div>`;
        }

        return `
          <section class="rc-step-group ${stateCls}${isExpanded ? " is-expanded" : ""}" data-rc-step-card="${g.id}">
            <div class="rc-step-group-head" data-rc-step-toggle="${g.id}" role="button" tabindex="0" aria-expanded="${isExpanded}">
              <div class="rc-step-group-main">
                <div class="rc-step-group-title-row">
                  ${leadingControl}
                  ${typeIconHtml}
                  <span class="rc-step-group-title">${stepNumber}. ${escapeHtml(g.name)}</span>
                </div>
                ${g.desc ? `<div class="rc-step-group-desc${uiState.runSelectionMode ? " is-select" : ""}">${escapeHtml(g.desc)}</div>` : ""}
              </div>
              <span class="rc-step-chevron" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 12 15 18 9"/>
                </svg>
              </span>
            </div>
            ${childrenHtml}
          </section>
        `;
      })
      .join("");

    return `
      <div class="rc-step-split">
        <div class="rc-step-rail-wrap">
          <div class="rc-step-rail" data-rc-scroll-key="step-rail">${pillItems}</div>
          <div class="rc-step-rail-fade is-top" aria-hidden="true"></div>
          <div class="rc-step-rail-fade is-bottom" aria-hidden="true"></div>
        </div>
        <div class="rc-step-panel">
          <div class="rc-step-toolbar">
            ${
              uiState.runSelectionMode && selectedCount > 0
                ? `
                  <button type="button" class="rc-step-tool-ico${canRunSelected ? "" : " is-disabled"}" data-rc-action="step-run-selected" title="执行选中步骤" ${canRunSelected ? "" : "disabled"}>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="9.5"/>
                      <polygon points="10,8.2 16,12 10,15.8" fill="currentColor" stroke="none"/>
                    </svg>
                  </button>
                `
                : ""
            }
            <button type="button" class="rc-step-tool-ico" data-rc-action="step-toggle-select" title="${uiState.runSelectionMode ? "退出多选" : "多选步骤"}">
              ${
                uiState.runSelectionMode
                  ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>`
                  : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.5l1.6 1.6L7.5 5"/><path d="M11 6.5h10"/><path d="M3 12.5l1.6 1.6L7.5 11"/><path d="M11 12.5h10"/><path d="M3 18.5l1.6 1.6L7.5 17"/><path d="M11 18.5h10"/></svg>`
              }
            </button>
            <button type="button" class="rc-step-expand-btn" data-rc-action="step-toggle-expand-all">
              ${svgIcon(uiState.runAllExpanded ? "ic_col.svg" : "ic_expan.svg", "rc-step-expand-ico")}
              <span>${uiState.runAllExpanded ? "全部收起" : "全部展开"}</span>
            </button>
          </div>
          <div class="rc-step-groups-scroll" data-rc-scroll-key="step-list">
            ${stepCards}
          </div>
        </div>
      </div>
    `;
  }

  function renderRunModulesLeft(s) {
    return renderDeviceDetailSections(s, "runDetail");
  }

  function renderDeviceDetailSections(s, layout = "runDetail") {
    const isDevicePage = layout === "devicePage";
    const mc = uiState.modCtrl;
    const simTempActive = Math.abs(s.temp - 22) > 0.5;
    const tempActive = simTempActive || mc.tempActive;
    const tempTarget = simTempActive ? "12.0℃" : mc.tempActive ? `${mc.tempTarget.toFixed(1)}℃` : "--";
    const tempCurrent = `${s.temp.toFixed(1)}℃`;
    const tempDur = tempActive ? formatDurationClock(Math.max(1, Math.min(s.elapsed || 42, 180))) : "00:00:00";

    const simHsHeat = s.heat > 23.5;
    const simHsShake = s.rpm > 1;
    const hsHeatActive = simHsHeat || mc.hsHeatActive;
    const hsShakeActive = simHsShake || mc.hsShakeActive;
    const hsRunning = hsHeatActive || hsShakeActive;
    const hsTargetTemp = simHsHeat ? "32.0℃" : mc.hsHeatActive ? `${mc.hsTempTarget.toFixed(1)}℃` : "--";
    const hsCurrTemp = `${s.heat.toFixed(1)}℃`;
    const hsHeatDur = hsHeatActive ? formatDurationClock(Math.max(1, Math.floor((s.elapsed || 120) * 0.25))) : "00:00:00";
    const hsRpmText = simHsShake ? `${Math.round(s.rpm)}rpm` : mc.hsShakeActive ? `${Math.round(mc.hsRpm)}rpm` : "--rpm";
    const hsShakeDur = hsShakeActive ? formatDurationClock(Math.max(1, Math.floor((s.elapsed || 90) * 0.15))) : "00:00:00";

    const pcrRunning = s.cycle > 0 || s.pcr > 25 || mc.pcrRunning;
    const effectiveLid = mc.pcrLidOverride !== null ? mc.pcrLidOverride : s.lid;
    const pcrLidClosed = effectiveLid < 0.5;
    const pcrLidLabel = pcrLidClosed ? "盖子关闭" : "盖子打开";
    const pcrLidCls = pcrLidClosed ? "is-green" : "is-orange";
    const pcrMethodName = pcrRunning ? (mc.pcrMethod || "PCR_2Cycle_Demo") : "";
    const pcrLidTemp = pcrRunning ? "105.0 °C" : "22.0 °C";
    const pcrBlockTemp = `${s.pcr.toFixed(1)} °C`;

    const scanRunning = Boolean(s.scanning);

    const renderMoreDropdown = (menuId, items, { openUp = false } = {}) => {
      const open = uiState.runModuleMenuId === menuId;
      return `
        <div class="rc-dc-more-wrap" data-rc-stop="1">
          <button type="button" class="rc-dc-more-btn" data-rc-mod-menu="${menuId}" title="更多操作" aria-expanded="${open}">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
            </svg>
          </button>
          ${
            open
              ? `
                <div class="rc-dc-more-menu${openUp ? " is-up" : ""}" data-rc-stop="1">
                  ${items
                    .map((it) => {
                      const dis = it.enabled === false;
                      return `<button type="button" class="${it.danger ? "is-danger" : ""}"${dis ? " disabled" : ""} data-rc-mod-cmd="${escapeHtml(it.cmd)}" data-rc-mod-label="${escapeHtml(it.label)}">${escapeHtml(it.label)}</button>`;
                    })
                    .join("")}
                </div>
              `
              : ""
          }
        </div>
      `;
    };

    const clockSvg = `<svg class="rc-dc-metric-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2" stroke-linecap="round"/></svg>`;
    const speedSvg = `<svg class="rc-dc-metric-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4.5 16.5a8.5 8.5 0 1 1 15 0"/><path d="M12 13l4-4"/><circle cx="12" cy="13" r="1.4" fill="currentColor"/></svg>`;

    const sectionsBody = `
        <div class="${isDevicePage ? "rc-dc-actuator-row" : "rc-dc-actuator-col"}">
          <div class="rc-dc-actuator-card">
            <div class="rc-dc-actuator-top">
              <img class="rc-dc-actuator-img" src="${IMG_BASE}/ic_pipette.png" alt="移液器" />
              <div class="rc-dc-actuator-info">
                <strong>移液器</strong>
                <span>0.5~1200uL</span>
              </div>
              <span class="rc-dc-status is-green">已校准</span>
              ${renderMoreDropdown("act-pipette", [
                { cmd: "open-pipette-comp", label: "移液补偿" },
                { cmd: "open-pipette-safety", label: "传感器状态" },
                { cmd: "go-cal-pipette", label: "重新校准" },
              ])}
            </div>
            <div class="rc-dc-pill-row">
              <button type="button" class="rc-dc-pill-btn" data-rc-mod-cmd="demo-mod" data-rc-mod-label="移液器 · 移动到">移动到</button>
              <button type="button" class="rc-dc-pill-btn" data-rc-mod-cmd="reset-run" data-rc-mod-label="移液器 · 复位">复位</button>
              <button type="button" class="rc-dc-pill-btn is-emphasis" data-rc-mod-cmd="demo-mod" data-rc-mod-label="移液器 · 退吸头">退吸头</button>
              <button type="button" class="rc-dc-pill-btn is-emphasis" data-rc-mod-cmd="demo-mod" data-rc-mod-label="移液器 · 吹出">吹出</button>
            </div>
          </div>

          <div class="rc-dc-actuator-card">
            <div class="rc-dc-actuator-top">
              <img class="rc-dc-actuator-img" src="${IMG_BASE}/ic_gripper.png" alt="抓手" />
              <div class="rc-dc-actuator-info">
                <strong>抓手</strong>
                <span>0~270°</span>
              </div>
              <span class="rc-dc-status is-green">已校准</span>
              ${renderMoreDropdown("act-gripper", [
                { cmd: "go-cal-gripper", label: "重新校准" },
              ])}
            </div>
            <div class="rc-dc-pill-row">
              <button type="button" class="rc-dc-pill-btn" data-rc-mod-cmd="demo-mod" data-rc-mod-label="抓手 · 移动到">移动到</button>
              <button type="button" class="rc-dc-pill-btn" data-rc-mod-cmd="reset-run" data-rc-mod-label="抓手 · 复位">复位</button>
              <button type="button" class="rc-dc-pill-btn is-emphasis" data-rc-mod-cmd="demo-mod" data-rc-mod-label="抓手 · 夹取">夹取</button>
              <button type="button" class="rc-dc-pill-btn is-emphasis" data-rc-mod-cmd="demo-mod" data-rc-mod-label="抓手 · 释放">释放</button>
            </div>
          </div>
        </div>

        <div class="rc-dc-mod-grid${isDevicePage ? " is-device-page" : ""}">
          <div class="rc-dc-mod-card">
            <div class="rc-dc-mod-head">
              <img class="rc-dc-mod-img" src="${IMG_BASE}/temperature_module.png" alt="温控模块" />
              <div class="rc-dc-mod-meta">
                <strong>温控模块</strong>
                <div class="rc-dc-badge-wrap">
                  <span class="rc-dc-loc-badge">3-2</span>
                  <span class="rc-dc-status ${tempActive ? "is-blue" : "is-green"}">${tempActive ? "运行中" : "空闲"}</span>
                </div>
              </div>
              ${renderMoreDropdown(
                "mod-temp",
                [
                  {
                    cmd: tempActive ? "temp-deactivate" : "open-temp-set",
                    label: tempActive ? "停用" : "设置温度",
                    danger: tempActive,
                  },
                  { cmd: "open-temp-comp", label: "温度补偿" },
                ],
                { openUp: isDevicePage },
              )}
            </div>
            <div class="rc-dc-metric-list">
              <div class="rc-dc-metric-row">
                ${svgIcon("ic_module_temp.svg", "rc-dc-metric-svg")}
                <span class="rc-dc-metric-val${tempActive ? " is-blue" : ""}">${tempTarget} / ${tempCurrent}</span>
              </div>
              <div class="rc-dc-metric-row">
                ${clockSvg}
                <span class="rc-dc-metric-val">${tempDur}</span>
              </div>
            </div>
          </div>

          <div class="rc-dc-mod-card">
            <div class="rc-dc-mod-head">
              <img class="rc-dc-mod-img" src="${IMG_BASE}/heater_shaker_module.png" alt="加热振荡模块" />
              <div class="rc-dc-mod-meta">
                <strong>加热振荡模块</strong>
                <div class="rc-dc-badge-wrap">
                  <span class="rc-dc-loc-badge">2-2</span>
                  <span class="rc-dc-status ${hsRunning ? "is-blue" : "is-green"}">${hsRunning ? "运行中" : "空闲"}</span>
                </div>
              </div>
              ${renderMoreDropdown(
                "mod-hs",
                [
                  {
                    cmd: hsHeatActive ? "hs-deactivate-heater" : "open-hs-temp",
                    label: hsHeatActive ? "停用温度" : "设置温控",
                    danger: hsHeatActive,
                  },
                  {
                    cmd: hsShakeActive ? "hs-deactivate-shaker" : "open-hs-speed",
                    label: hsShakeActive ? "停用震荡" : "设置震荡",
                    danger: hsShakeActive,
                  },
                  { cmd: "open-hs-comp", label: "温度补偿" },
                ],
                { openUp: isDevicePage },
              )}
            </div>
            <div class="rc-dc-metric-list">
              <div class="rc-dc-metric-row">
                ${svgIcon("ic_module_temp.svg", "rc-dc-metric-svg")}
                <span class="rc-dc-metric-val${hsHeatActive ? " is-blue" : ""}">${hsTargetTemp} / ${hsCurrTemp}</span>
              </div>
              <div class="rc-dc-metric-row">
                ${clockSvg}
                <span class="rc-dc-metric-val">${hsHeatDur}</span>
              </div>
              <div class="rc-dc-metric-row">
                ${speedSvg}
                <span class="rc-dc-metric-val${hsShakeActive ? " is-blue" : ""}">${hsRpmText}</span>
              </div>
              <div class="rc-dc-metric-row">
                ${clockSvg}
                <span class="rc-dc-metric-val">${hsShakeDur}</span>
              </div>
            </div>
          </div>

          <div class="rc-dc-mod-card">
            <div class="rc-dc-mod-head">
              <img class="rc-dc-mod-img" src="${IMG_BASE}/thermocycler_module.png" alt="热循环模块B" />
              <div class="rc-dc-mod-meta">
                <strong>热循环模块B</strong>
                <div class="rc-dc-badge-wrap">
                  <span class="rc-dc-loc-badge">4-1</span>
                  <span class="rc-dc-status ${pcrRunning ? "is-blue" : "is-green"}">${pcrRunning ? "运行中" : "空闲"}</span>
                  <span class="rc-dc-status ${pcrLidCls}">${pcrLidLabel}</span>
                </div>
              </div>
              ${renderMoreDropdown(
                "mod-pcr",
                [
                  { cmd: "pcr-init", label: "初始化", enabled: !pcrRunning },
                  { cmd: "pcr-open-lid", label: "打开盖子", enabled: !pcrRunning },
                  { cmd: "pcr-close-lid", label: "关闭盖子", enabled: !pcrRunning && !pcrLidClosed },
                  { cmd: "pcr-prepare-open", label: "翻盖准备", enabled: !pcrRunning },
                  { cmd: "open-pcr-run", label: "运行温度程序", enabled: !pcrRunning },
                  { cmd: "pcr-disable", label: "停用热循环模块", danger: true },
                  { cmd: "open-pcr-methods", label: "PCR温度程序文件管理", enabled: !pcrRunning },
                ],
                { openUp: isDevicePage },
              )}
            </div>
            <div class="rc-dc-metric-list">
              <div class="rc-dc-data-row">
                <span>温度程序:</span>
                <b>${escapeHtml(pcrMethodName)}</b>
              </div>
              <div class="rc-dc-data-row">
                <span>盖子：</span>
                <b>${pcrLidTemp}</b>
              </div>
              <div class="rc-dc-data-row">
                <span>主体：</span>
                <b>${pcrBlockTemp}</b>
              </div>
            </div>
          </div>

          <div class="rc-dc-mod-card">
            <div class="rc-dc-mod-head">
              <img class="rc-dc-mod-img" src="${IMG_BASE}/scanner_module.png" alt="机械臂扫码模块" />
              <div class="rc-dc-mod-meta">
                <strong>机械臂扫码模块</strong>
                <div class="rc-dc-badge-wrap">
                  <span class="rc-dc-loc-badge">2-1</span>
                  <span class="rc-dc-status ${scanRunning ? "is-blue" : "is-green"}">${scanRunning ? "扫码中" : "空闲"}</span>
                </div>
              </div>
              ${renderMoreDropdown(
                "mod-scanner",
                [
                  { cmd: "open-scanner-params", label: "扫码参数" },
                  { cmd: "open-scanner-loc", label: "板位策略" },
                  { cmd: "open-scanner-retry", label: "重试策略" },
                ],
                { openUp: isDevicePage },
              )}
            </div>
            <div class="rc-dc-mod-spacer"></div>
            <div class="rc-dc-mod-footer">
              <button type="button" class="rc-dc-pill-btn rc-dc-scanner-btn" data-rc-mod-cmd="demo-mod" data-rc-mod-label="${scanRunning ? "机械臂扫码 · 查看扫码任务" : "机械臂扫码 · 扫码"}">
                ${scanRunning ? "查看扫码任务" : "扫码"}
              </button>
            </div>
          </div>
        </div>
    `;
    return isDevicePage
      ? `<div class="rc-dc-sections">${sectionsBody}</div>`
      : `<div class="rc-dc-scroll" data-rc-scroll-key="modules-scroll">${sectionsBody}</div>`;
  }

  function buildRunLogEntries(s, ctx, statusKey) {
    const startBase = uiState.runStartedAt || "2026/12/09 16:10:00";
    const parsedBase = new Date(startBase.replace(/\//g, "-").replace(" ", "T"));
    const baseMs = Number.isNaN(parsedBase.getTime()) ? Date.now() - 60000 : parsedBase.getTime();
    const fmtTs = (offsetMs) => {
      const dt = new Date(baseMs + offsetMs);
      const y = dt.getFullYear();
      const mo = String(dt.getMonth() + 1).padStart(2, "0");
      const d = String(dt.getDate()).padStart(2, "0");
      const h = String(dt.getHours()).padStart(2, "0");
      const mi = String(dt.getMinutes()).padStart(2, "0");
      const sec = String(dt.getSeconds()).padStart(2, "0");
      const ms = String(dt.getMilliseconds()).padStart(3, "0");
      return { date: `${y}-${mo}-${d}`, hms: `${h}:${mi}:${sec}`, ms };
    };

    const entries = [];
    const pushLog = (offsetMs, level, msg) => {
      const t = fmtTs(offsetMs);
      entries.push({ ...t, level, msg });
    };

    pushLog(0, "INFO", `Protocol run created: 八通道移液与模块联动 (${s.steps.length} commands)`);
    pushLog(140, "DEBUG", "Attached instruments: left=flex_8channel_1000ul (calibrated), right=prepall_gripper (calibrated)");
    pushLog(295, "DEBUG", "Deck modules ready: 3-2=temperatureModule, 2-2=heaterShakerModule, 4-1=thermocyclerModule(BIOER), 2-1=gripperScanner");
    pushLog(420, "TRACE", "Firmware heartbeat OK · door_interlock=closed · stack_bays=S-1..S-5 synced");

    const count = Math.min(s.steps.length, s.index + (ctx.playing || s.elapsed > 0 ? 1 : 0));
    let accMs = 800;
    for (let i = 0; i < count; i++) {
      const st = s.steps[i];
      const isDone = i < s.index;
      const num = `#${String(i + 1).padStart(3, "0")}`;
      const isMotionDetail =
        st.title.includes("进入旋转走廊") ||
        st.title.includes("对准") ||
        st.title.includes("XY 定位") ||
        st.title.includes("到达孔口") ||
        st.title.includes("退至孔口") ||
        st.title.includes("安全高度") ||
        st.title.includes("下降") ||
        st.title.includes("抬离") ||
        st.title.includes("退出");
      const lvl = isMotionDetail ? "DEBUG" : "INFO";
      pushLog(accMs, lvl, `[${num}] ${st.title} (${st.duration.toFixed(1)}s)`);
      if (isDone && st.title.includes("横向扫读")) {
        pushLog(accMs + 950, "INFO", `[${num}] Scanner decoded barcode: ${s.scannedBarcode || "P01-S5L1"} (slot S-5 L1)`);
      }
      if (isDone && st.title.includes("温控模块")) {
        pushLog(accMs + 1400, "TRACE", `[${num}] TemperatureModule(3-2) target=12.0°C actual=${s.temp.toFixed(1)}°C`);
      }
      accMs += Math.max(300, Math.round(st.duration * 1000));
    }

    if (statusKey === "paused") {
      pushLog(accMs + 120, "WARN", "Run paused by operator request · waiting for resume");
    } else if (statusKey === "cancelled") {
      pushLog(accMs + 120, "WARN", "Run stopped by operator · actuators returning to safe home");
    } else if (statusKey === "done") {
      pushLog(accMs + 180, "INFO", "Protocol run completed successfully (status=RUN_STATUS_SUCCEEDED)");
    } else if (statusKey === "idle") {
      pushLog(680, "INFO", `Run ready (status=RUN_STATUS_IDLE) · next command #001 ${s.steps[0]?.title || ""}`);
    }

    return entries;
  }

  function renderRunLogBodyHtml(s, ctx, statusKey) {
    const allEntries = buildRunLogEntries(s, ctx, statusKey);
    const q = (uiState.runLogSearch || "").trim().toLowerCase();
    const filtered = allEntries.filter(
      (l) =>
        uiState.runLogLevels.has(l.level) &&
        (!q || l.msg.toLowerCase().includes(q) || l.level.toLowerCase().includes(q) || l.hms.includes(q)),
    );

    if (!filtered.length) {
      return `
        <div class="rc-log-empty">
          <div class="rc-empty-ico">⌕</div>
          <strong>暂无日志记录</strong>
          <small>${q ? "未匹配到符合当前搜索条件或日志级别的记录" : "当前筛选级别下暂无日志输出"}</small>
        </div>
      `;
    }

    const mode = uiState.runLogView;
    if (mode === "card") {
      const cards = filtered
        .map((l, idx) => {
          const lv = l.level.toLowerCase();
          return `
            <div class="rc-log-card is-${lv}">
              <span class="rc-log-card-bar" aria-hidden="true"></span>
              <span class="rc-log-card-time">${l.date} ${l.hms}<i class="rc-log-ms">.${l.ms}</i></span>
              <span class="rc-log-card-badge is-${lv}">${l.level}</span>
              <span class="rc-log-card-msg">${escapeHtml(l.msg)}</span>
              <span class="rc-log-card-idx">#${String(idx + 1).padStart(4, "0")}</span>
            </div>
          `;
        })
        .reverse()
        .join("");
      return `<div class="rc-log-card-list">${cards}</div>`;
    }

    if (mode === "timeline") {
      const total = filtered.length;
      const rows = filtered
        .map((l, realIdx) => {
          const lv = l.level.toLowerCase();
          const filled = !["trace", "debug"].includes(lv);
          const isFirst = realIdx === 0;
          const isLast = realIdx === total - 1;
          return `
            <div class="rc-log-tl-row is-${lv}${isFirst ? " is-first" : ""}${isLast ? " is-last" : ""}">
              <div class="rc-log-tl-time">
                <span>${l.date}</span>
                <b>${l.hms}<i class="rc-log-ms">.${l.ms}</i></b>
              </div>
              <div class="rc-log-tl-axis">
                <span class="rc-log-tl-line" aria-hidden="true"></span>
                <span class="rc-log-tl-dot is-${lv}${filled ? " is-filled" : ""}" aria-hidden="true"></span>
              </div>
              <div class="rc-log-tl-content is-${lv}">
                <div class="rc-log-tl-meta">
                  <span class="rc-log-tl-badge is-${lv}">${l.level}</span>
                  <span class="rc-log-tl-date">${l.date}</span>
                </div>
                <div class="rc-log-tl-msg">${escapeHtml(l.msg)}</div>
              </div>
            </div>
          `;
        })
        .reverse()
        .join("");
      return `<div class="rc-log-timeline">${rows}</div>`;
    }

    // Default: terminal view (newest first or bottom-anchored; matches Flutter reverse:true showing latest immediately)
    const rows = filtered
      .map((l) => {
        const lv = l.level.toLowerCase();
        return `
          <div class="rc-log-term-row is-${lv}">
            <span class="rc-log-term-time">${l.date} ${l.hms}<i class="rc-log-ms">.${l.ms}</i></span>
            <span class="rc-log-term-level is-${lv}">${l.level}</span>
            <span class="rc-log-term-msg">${escapeHtml(l.msg)}</span>
          </div>
        `;
      })
      .reverse()
      .join("");
    return `<div class="rc-log-terminal">${rows}</div>`;
  }

  function renderRunLogsLeft(s, ctx, statusKey) {
    const levels = ["TRACE", "DEBUG", "INFO", "WARN", "ERROR", "FATAL"];
    const viewMeta = {
      terminal: {
        label: "终端",
        svg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>`,
      },
      card: {
        label: "卡片",
        svg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/></svg>`,
      },
      timeline: {
        label: "时间轴",
        svg: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="18" r="2"/><circle cx="10" cy="10" r="2"/><circle cx="15" cy="14" r="2"/><circle cx="20" cy="6" r="2"/><path d="M6.2 16.3L8.8 11.7M11.6 11.3l1.8 1.4M16.2 12.3l2.6-4.6"/></svg>`,
      },
    }[uiState.runLogView];

    return `
      <div class="rc-log-box">
        <div class="rc-log-toolbar">
          <label class="rc-log-search">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>
            </svg>
            <input type="text" data-rc-search="run-log" value="${escapeHtml(uiState.runLogSearch)}" placeholder="搜索日志内容、关键字…" autocomplete="off" />
          </label>
          <span class="rc-log-divider" aria-hidden="true"></span>
          <div class="rc-log-chips">
            ${levels
              .map((lv) => {
                const active = uiState.runLogLevels.has(lv);
                return `
                  <button type="button" class="rc-log-chip is-${lv.toLowerCase()}${active ? "" : " is-off"}" data-rc-log-level="${lv}" aria-pressed="${active}">
                    <i class="rc-log-chip-dot"></i>
                    <span>${lv}</span>
                  </button>
                `;
              })
              .join("")}
          </div>
          <span class="rc-log-divider" aria-hidden="true"></span>
          <div class="rc-log-actions">
            <button type="button" class="rc-log-ico-btn" data-rc-action="log-refresh" title="刷新">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
            </button>
            <button type="button" class="rc-log-ico-btn" data-rc-action="log-export" title="导出日志">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><polyline points="7 10 12 15 17 10"/><path d="M4 19h16"/></svg>
            </button>
            <button type="button" class="rc-log-ico-btn" data-rc-action="log-view-cycle" title="切换视图：当前 ${viewMeta.label}">
              ${viewMeta.svg}
            </button>
          </div>
        </div>
        <div class="rc-log-body is-mode-${uiState.runLogView}" data-rc-scroll-key="log-body">
          ${renderRunLogBodyHtml(s, ctx, statusKey)}
        </div>
      </div>
    `;
  }

  function renderRunDetail(s, ctx) {
    const proto = PROTOCOLS.find((p) => p.id === "builtin-8ch") || PROTOCOLS[0];
    const totalSteps = s.steps.length;
    const done = s.index >= totalSteps;
    const running = ctx.playing;
    const cancelled = !running && uiState.runCancelled && !done;
    const paused = !running && !done && !cancelled && s.elapsed > 0;
    const statusKey = running ? "running" : done ? "done" : cancelled ? "cancelled" : paused ? "paused" : "idle";
    const statusMap = {
      running: { label: "运行中", pill: "is-blue", colorCls: "is-blue" },
      paused: { label: "已暂停", pill: "is-amber", colorCls: "is-amber" },
      done: { label: "已完成", pill: "is-green", colorCls: "is-green" },
      cancelled: { label: "已取消", pill: "is-muted", colorCls: "is-muted" },
      idle: { label: "未开始", pill: "is-muted", colorCls: "is-muted" },
    };
    const stInfo = statusMap[statusKey];
    const currentStepNum = Math.min(totalSteps, s.index + (running || paused ? 1 : 0));
    const groups = buildRunStepGroups(s.steps);
    const activeGroup = !done
      ? groups.find((g) => s.index >= g.start && s.index < g.start + g.count)
      : null;
    const currentStepName = done
      ? "已完成"
      : cancelled
        ? "已取消"
        : activeGroup?.name || s.steps[s.index]?.title || "初始化";
    const backTarget =
      uiState.route === "/record/run-detail"
        ? "/record"
        : uiState.prevRoute === "/home"
          ? "/home"
          : "/protocol";
    const startDateStr = uiState.runStartedAt || "2026/12/09 16:10:00";

    const runTabs = [
      { id: "steps", label: "步骤详情" },
      { id: "deck", label: "台面详情" },
      { id: "modules", label: "模块详情" },
      { id: "logs", label: "日志记录" },
    ];

    let leftContent = "";
    if (uiState.runTab === "steps") {
      leftContent = renderRunStepsLeft(s, ctx, statusKey);
    } else if (uiState.runTab === "deck") {
      leftContent = `
        <div class="rc-run-deck-pane">
          <div class="rc-run-seg-center">
            <div class="rc-run-seg">
              <button type="button" class="${uiState.runDeckSegment === "deck" ? "is-active" : ""}" data-rc-run-deck="deck">台面</button>
              <button type="button" class="${uiState.runDeckSegment === "stack" ? "is-active" : ""}" data-rc-run-deck="stack">堆栈</button>
            </div>
          </div>
          <div class="rc-run-board-frame">
            ${
              uiState.runDeckSegment === "deck"
                ? renderPrepAllDeckBoard(s, proto, true)
                : renderPrepAllStackBoard(s, proto, true)
            }
          </div>
        </div>
      `;
    } else if (uiState.runTab === "modules") {
      leftContent = renderRunModulesLeft(s);
    } else {
      leftContent = renderRunLogsLeft(s, ctx, statusKey);
    }

    let actionBtns = "";
    if (running) {
      actionBtns = `
        <button type="button" class="rc-run-btn-pause" data-rc-action="toggle-play">Ⅱ 暂停</button>
        <button type="button" class="rc-run-btn-cancel" data-rc-action="cancel-run">✕ 取消</button>
      `;
    } else if (paused) {
      actionBtns = `
        <button type="button" class="rc-run-btn-primary" data-rc-action="toggle-play">▶ 继续</button>
        <button type="button" class="rc-run-btn-cancel" data-rc-action="cancel-run">✕ 取消</button>
      `;
    } else if (done || cancelled) {
      actionBtns = `
        <button type="button" class="rc-run-btn-primary" data-rc-action="restart-run">↻ 重新执行</button>
      `;
    } else {
      actionBtns = `
        <button type="button" class="rc-run-btn-primary" data-rc-action="toggle-play">▶ 开始</button>
      `;
    }

    const fullscreenOverlay = uiState.runDeckFullscreen
      ? `
        <div class="rc-pa-fs-modal" role="dialog" aria-label="${uiState.runDeckSegment === "stack" ? "堆栈全屏" : "台面全屏"}">
          <div class="rc-pa-fs-topbar">
            <button type="button" class="rc-run-back-btn" data-rc-action="close-deck-fullscreen" title="退出全屏">
              ${svgIcon("ic_return.svg", "rc-svg-md")}
            </button>
            <strong>${uiState.runDeckSegment === "stack" ? "堆栈" : "台面"}</strong>
          </div>
          <div class="rc-pa-fs-body">
            ${
              uiState.runDeckSegment === "deck"
                ? renderPrepAllDeckBoard(s, proto, true, { inFullscreen: true })
                : renderPrepAllStackBoard(s, proto, true, { inFullscreen: true })
            }
          </div>
        </div>
      `
      : "";

    const locUrl = new URL(`${IMG_BASE}/ic_location.png`, document.baseURI).href;

    const wifiSvg = uiState.wifiEnabled
      ? `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`
      : `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>`;

    return `
      <div class="rc-run-page" data-rc-run-shell="${uiState.route}|${uiState.theme}|${uiState.runTab}|${uiState.runDeckSegment}|${uiState.runDeckFullscreen ? 1 : 0}|${statusKey}">
        <div class="rc-run-header" role="banner">
          <div class="rc-run-header-left">
            <button type="button" class="rc-run-back-btn" data-rc-go="${backTarget}" title="返回">
              ${svgIcon("ic_return.svg", "rc-svg-md")}
            </button>
            <strong class="rc-run-title">实验运行中: ${escapeHtml(proto.name)}</strong>
            <span class="rc-pill ${stInfo.pill}">${stInfo.label}</span>
          </div>
          <div class="rc-run-header-right">
            <span class="rc-run-clock">${formatHeaderClock()}</span>
            <span class="rc-wifi-btn${uiState.wifiEnabled ? " is-connected" : ""}" title="${uiState.wifiEnabled ? "网络已连接" : "网络未连接"}">${wifiSvg}</span>
            <span class="rc-avatar" title="Admin">AD</span>
          </div>
        </div>

        <div class="rc-run-main">
          <div class="rc-run-left">${leftContent}</div>
          <div class="rc-run-right">
            <div class="rc-run-tabs" role="tablist">
              ${runTabs
                .map(
                  (t) => `<button type="button" role="tab" aria-selected="${uiState.runTab === t.id}" class="rc-run-tab${uiState.runTab === t.id ? " is-active" : ""}" data-rc-run-tab="${t.id}">${t.label}</button>`,
                )
                .join("")}
            </div>
            <div class="rc-run-progress-panel">
              <div class="rc-run-radial-slot" data-rc-radial-sig="${currentStepNum}/${totalSteps}/${statusKey}">${renderRadialProgressSvg(currentStepNum, totalSteps, statusKey)}</div>
              <div class="rc-run-timer ${stInfo.colorCls}">${formatElapsedHms(s.elapsed)}</div>
              <div class="rc-run-meta">
                <div>执行人：Admin</div>
                <div>开始时间：${escapeHtml(startDateStr)}</div>
              </div>
            </div>
          </div>
        </div>

        <footer class="rc-run-bottom">
          <div class="rc-run-cur-step">
            <span class="rc-run-cur-label">当前步骤：</span>
            <strong class="rc-run-cur-name ${stInfo.colorCls}">${escapeHtml(currentStepName)}</strong>
            <button type="button" class="rc-run-locate-btn" data-rc-action="locate-current-step" title="定位到步骤详情">
              <i class="rc-locate-ico" style="--rc-loc-ico:url('${locUrl}')" aria-hidden="true"></i>
            </button>
          </div>
          <div class="rc-run-actions">${actionBtns}</div>
        </footer>
        ${fullscreenOverlay}
      </div>
    `;
  }

  // ── 5. 校准页 (/calibration/pipette, /calibration/gripper) ──
  function renderCalibration() {
    const isPipette = uiState.route === "/calibration/pipette";
    const title = isPipette ? "灵活八通道移液器校准" : "侧向夹持抓手校准";
    const steps = ["1. 安全准备", "2. 定位基准槽", "3. XYZ 微调", "4. 保存校准"];
    return `
      <div class="rc-page">
        <div class="rc-subpage-bar">
          <button type="button" class="rc-outline-btn rc-sm" data-rc-go="/device">← 退出校准</button>
          <strong>${title}</strong>
          <span class="rc-pill is-green">步骤 ${uiState.calStep} / 4</span>
        </div>
        <div class="rc-stepper">
          ${steps.map((st, i) => `<span class="${i + 1 === uiState.calStep ? "is-now" : i + 1 < uiState.calStep ? "is-done" : ""}">${st}</span>`).join("")}
        </div>
        <div class="rc-card-grid-2">
          <div class="rc-panel rc-settings-card">
            <div class="rc-detail-head"><strong>当前校准偏移量 (mm)</strong><span class="rc-pill is-cyan">OpenPrep</span></div>
            <div class="rc-kv-grid">
              <div><small>X 轴偏移</small><b>${uiState.calOffset.x.toFixed(2)} mm</b></div>
              <div><small>Y 轴偏移</small><b>${uiState.calOffset.y.toFixed(2)} mm</b></div>
              <div><small>Z 轴偏移</small><b>${uiState.calOffset.z.toFixed(2)} mm</b></div>
              <div><small>目标基准位</small><b>${isPipette ? "板位 1-2 (吸头盒)" : "板位 3-1 (反应板)"}</b></div>
            </div>
            <div class="rc-btn-group">
              <button type="button" class="rc-outline-btn rc-sm" data-rc-cal-step="-1" ${uiState.calStep <= 1 ? "disabled" : ""}>上一步</button>
              <button type="button" class="rc-grad-btn rc-sm" data-rc-cal-step="1">${uiState.calStep < 4 ? "下一步" : "保存并完成"}</button>
            </div>
          </div>
          <div class="rc-panel rc-jog-panel">
            <div class="rc-detail-head"><strong>点动微调 (±0.1 mm)</strong></div>
            <div class="rc-jog-grid">
              <button type="button" class="rc-outline-btn rc-xs" data-rc-jog="y:0.1">Y +</button>
              <button type="button" class="rc-outline-btn rc-xs" data-rc-jog="z:0.1">Z ↑</button>
              <button type="button" class="rc-outline-btn rc-xs" data-rc-jog="x:-0.1">X −</button>
              <button type="button" class="rc-outline-btn rc-xs" data-rc-jog="x:0.1">X +</button>
              <button type="button" class="rc-outline-btn rc-xs" data-rc-jog="y:-0.1">Y −</button>
              <button type="button" class="rc-outline-btn rc-xs" data-rc-jog="z:-0.1">Z ↓</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ── 6. 设置壳 + 6 个子页面 (/settings/*) — 严格对齐 prepall-robot-client SettingsOutletTab ──
  function renderSettingsShell(ctx) {
    const navItems = [
      { route: "/settings/common", label: "通用设置" },
      { route: "/settings/users", label: "用户管理" },
      { route: "/settings/system-version", label: "系统版本" },
      { route: "/settings/maintenance", label: "设备维护" },
      { route: "/settings/user-agreement", label: "服务协议" },
      { route: "/settings/privacy-policy", label: "隐私政策" },
    ];
    let content = "";
    if (uiState.route === "/settings/users") content = renderSettingsUsers();
    else if (uiState.route === "/settings/system-version") content = renderSettingsVersion();
    else if (uiState.route === "/settings/maintenance") content = renderSettingsMaintenance(ctx);
    else if (uiState.route === "/settings/user-agreement") content = renderLegalDoc("OpenPrep 服务协议");
    else if (uiState.route === "/settings/privacy-policy") content = renderLegalDoc("OpenPrep 隐私政策");
    else content = renderSettingsCommon(ctx);

    const logoutSvg = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`;

    return `
      <div class="rc-settings-shell">
        <aside class="rc-settings-nav">
          <div class="rc-settings-nav-list">
            ${navItems
              .map(
                (item) => `<button type="button" class="rc-snav-btn${uiState.route === item.route ? " is-active" : ""}" data-rc-go="${item.route}">${item.label}</button>`,
              )
              .join("")}
          </div>
          <div class="rc-settings-nav-foot">
            <button type="button" class="rc-alab-btn rc-logout-btn" data-rc-go="/login">${logoutSvg}<span>退出登录</span></button>
          </div>
        </aside>
        <div class="rc-settings-content" data-rc-scroll-key="settings-scroll">${content}</div>
      </div>
    `;
  }

  function renderSettingsCommon(ctx) {
    const locks = [
      { id: "5m", label: "5 分钟" },
      { id: "10m", label: "10 分钟" },
      { id: "30m", label: "30 分钟" },
      { id: "never", label: "永不" },
    ];
    const chevronSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>`;
    const lockSvg = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
    const fsSvg = uiState.fullscreen
      ? `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`
      : `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
    const checkCircleSvg = `<svg class="rc-theme-check" viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm-1.1 14.2-3.7-3.7 1.4-1.4 2.3 2.3 5-5 1.4 1.4z"/></svg>`;

    return `
      <div class="rc-set-stack">
        <div class="rc-set-top-grid">
          <div class="rc-set-card rc-set-info-card">
            <span class="rc-set-card-label">用户</span>
            <span class="rc-set-card-sub">Admin</span>
          </div>
          <button type="button" class="rc-set-card rc-set-net-card" data-rc-go="/settings/common/wifi">
            <div class="rc-set-info-card">
              <span class="rc-set-card-label">网络</span>
              <span class="rc-set-card-sub">${escapeHtml(uiState.wifiEnabled ? uiState.wifiSsid : "未连接")}</span>
            </div>
            <span class="rc-set-chevron">${chevronSvg}</span>
          </button>
        </div>

        <div class="rc-set-card rc-set-server-card">
          <div class="rc-set-server-left">
            <h4 class="rc-set-sec-title">设备服务</h4>
            <span class="rc-set-server-addr">${escapeHtml(uiState.deviceEndpoint)}</span>
          </div>
          <button type="button" class="rc-alab-btn" data-rc-action="change-server">修改地址</button>
        </div>

        <section class="rc-set-section">
          <div class="rc-set-sec-head">
            <h4 class="rc-set-sec-title">门保护</h4>
          </div>
          <div class="rc-set-card rc-set-inline-row">
            <span class="rc-set-field-label">视窗检查</span>
            <button type="button" class="rc-switch${uiState.doorProtection ? " is-on" : ""}" data-rc-action="toggle-door-protect" aria-pressed="${uiState.doorProtection}"></button>
          </div>
        </section>

        <section class="rc-set-section">
          <div class="rc-set-sec-head">
            <h4 class="rc-set-sec-title">锁屏</h4>
            <button type="button" class="rc-alab-btn" data-rc-go="/lock">${lockSvg}<span>锁屏</span></button>
          </div>
          <div class="rc-set-card rc-set-lock-row">
            <span class="rc-set-field-label">自动锁屏时间</span>
            <div class="rc-set-lock-chips">
              ${locks
                .map(
                  (l) => `<button type="button" class="rc-set-action-chip${uiState.autoLock === l.id ? " is-selected" : ""}" data-rc-autolock="${l.id}">${l.label}</button>`,
                )
                .join("")}
            </div>
          </div>
        </section>

        <section class="rc-set-section">
          <div class="rc-set-sec-head">
            <h4 class="rc-set-sec-title">界面</h4>
            <button type="button" class="rc-alab-btn" data-rc-action="toggle-fullscreen">${fsSvg}<span>${uiState.fullscreen ? "退出全屏" : "进入全屏"}</span></button>
          </div>
          <div class="rc-set-card rc-set-display-card">
            <div class="rc-set-inline-row">
              <span class="rc-set-field-label">语言</span>
              <div class="rc-alab-segments">
                <button type="button" class="${uiState.lang === "zh" ? "is-selected" : ""}" data-rc-lang="zh">简体中文</button>
                <button type="button" class="${uiState.lang === "en" ? "is-selected" : ""}" data-rc-lang="en">English</button>
              </div>
            </div>
            <span class="rc-set-field-label">显示主题</span>
            <div class="rc-theme-chips">
              <button type="button" class="rc-theme-chip is-light-card${uiState.theme === "light" ? " is-active" : ""}" data-rc-theme="light">
                <div class="rc-theme-chip-head">
                  ${svgIcon("ic_theme_light.svg", "rc-svg-sm")}
                  <span>浅色模式</span>
                  ${uiState.theme === "light" ? checkCircleSvg : '<i class="rc-theme-radio"></i>'}
                </div>
                <img src="${SVG_BASE}/theme_light_preview.svg" alt="浅色模式预览" />
              </button>
              <button type="button" class="rc-theme-chip is-dark-card${uiState.theme === "dark" ? " is-active" : ""}" data-rc-theme="dark">
                <div class="rc-theme-chip-head">
                  ${svgIcon("ic_theme_dark.svg", "rc-svg-sm")}
                  <span>深色模式</span>
                  ${uiState.theme === "dark" ? checkCircleSvg : '<i class="rc-theme-radio"></i>'}
                </div>
                <img src="${SVG_BASE}/theme_dark_preview.svg" alt="深色模式预览" />
              </button>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  function renderSettingsWifi() {
    const networks = ["OpenPrep-Lab-5G", "OpenPrep-Guest", "Lab-Instrument-LAN"];
    return `
      <div class="rc-page">
        <div class="rc-subpage-bar">
          <button type="button" class="rc-outline-btn rc-sm" data-rc-go="/settings/common">← 返回通用设置</button>
          <strong>网络管理 (Wi-Fi)</strong>
          <button type="button" class="rc-switch${uiState.wifiEnabled ? " is-on" : ""}" data-rc-action="toggle-wifi" aria-pressed="${uiState.wifiEnabled}"></button>
        </div>
        <div class="rc-panel rc-settings-card">
          ${networks
            .map(
              (ssid) => `
            <div class="rc-setting-row">
              <div><strong>${ssid}</strong><small>${uiState.wifiEnabled && uiState.wifiSsid === ssid ? "已连接 · IP 127.0.0.1" : "信号良好 · WPA2"}</small></div>
              <button type="button" class="${uiState.wifiEnabled && uiState.wifiSsid === ssid ? "rc-pill is-green" : "rc-outline-btn rc-xs"}" data-rc-wifi="${ssid}">
                ${uiState.wifiEnabled && uiState.wifiSsid === ssid ? "已连接" : "连接"}
              </button>
            </div>
          `,
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function renderSettingsUsers() {
    return `
      <div class="rc-set-stack">
        <div class="rc-set-users-bar">
          <button type="button" class="rc-grad-btn rc-sm" data-rc-action="add-user">＋ 添加用户</button>
        </div>
        <div class="rc-set-user-grid">
          ${uiState.users
            .map(
              (u) => `
            <div class="rc-set-card rc-set-user-card">
              <div class="rc-set-user-head">
                <strong class="rc-set-user-name">${escapeHtml(u.name)}</strong>
                <span class="rc-dc-status ${u.enabled ? "is-blue" : "is-orange"}">${u.enabled ? "已启用" : "已禁用"}</span>
              </div>
              <span class="rc-set-user-email">${escapeHtml(u.email)}</span>
              <div class="rc-set-user-role-wrap">
                <span class="rc-set-role-pill">${escapeHtml(u.role)}</span>
              </div>
            </div>
          `,
            )
            .join("")}
        </div>
      </div>
    `;
  }

  function renderSettingsVersion() {
    const deviceInfo = [
      ["设备名称", "OpenPrep · OP-2026-SIM"],
      ["客户端版本", "v3.29.2"],
      ["构建日期", "2026-12-09"],
      ["设备 IP 及端口", uiState.deviceEndpoint],
    ];
    const firmwareInfo = [
      ["固件版本", "v2.8.0"],
      ["系统序列号", "OP2026-SIM-0001"],
    ];
    const hwGroups = [
      ["抓手", "FW v1.9.0 / HW v1.2"],
      ["移液器", "FW v2.4.1 / HW v1.3"],
      ["热循环模块", "热循环模块B (4-1) · FW v3.1.4 / HW v2.0"],
      ["温控模块", "温控模块 (3-2) · FW v1.6.2 / HW v1.1"],
      ["加热振荡模块", "加热振荡模块 (2-2) · FW v2.0.5 / HW v1.2"],
      ["主控与 IO 板", "FW v4.2.0 / HW v2.1"],
    ];
    return `
      <div class="rc-set-stack">
        <section class="rc-set-section">
          <div class="rc-set-sec-head"><h4 class="rc-set-sec-title">设备信息</h4></div>
          <div class="rc-set-kv-stack">
            ${deviceInfo.map(([k, v]) => `<div class="rc-set-card rc-set-inline-row"><span class="rc-set-field-label">${k}</span><span class="rc-set-field-val">${escapeHtml(v)}</span></div>`).join("")}
          </div>
        </section>
        <section class="rc-set-section">
          <div class="rc-set-sec-head"><h4 class="rc-set-sec-title">固件信息</h4></div>
          <div class="rc-set-kv-stack">
            ${firmwareInfo.map(([k, v]) => `<div class="rc-set-card rc-set-inline-row"><span class="rc-set-field-label">${k}</span><span class="rc-set-field-val">${escapeHtml(v)}</span></div>`).join("")}
          </div>
        </section>
        <section class="rc-set-section">
          <div class="rc-set-sec-head">
            <h4 class="rc-set-sec-title">系统日志</h4>
            <button type="button" class="rc-alab-btn" data-rc-action="export-run">导出系统日志</button>
          </div>
          <div class="rc-set-card rc-set-inline-row">
            <span class="rc-set-field-label">当前离线仿真环境暂无历史日志文件</span>
            <span class="rc-set-card-sub">支持点击右上角导出运行日志</span>
          </div>
        </section>
        <section class="rc-set-section">
          <div class="rc-set-sec-head"><h4 class="rc-set-sec-title">硬件信息</h4></div>
          <div class="rc-set-kv-stack">
            ${hwGroups.map(([k, v]) => `<div class="rc-set-card rc-set-inline-row"><span class="rc-set-field-label">${k}</span><span class="rc-set-field-val">${escapeHtml(v)}</span></div>`).join("")}
          </div>
        </section>
      </div>
    `;
  }

  function renderSettingsMaintenance(ctx) {
    if (!uiState.engineerUnlocked) {
      return `
        <div class="rc-page">
          <div class="rc-panel rc-auth-card">
            <h3>设备维护 · 工程师权限验证</h3>
            <p>维护模式包含底板风扇、安全门联锁及轴运动检测功能。</p>
            <button type="button" class="rc-grad-btn" data-rc-action="unlock-engineer">进入工程师维护面板</button>
          </div>
        </div>
      `;
    }
    return `
      <div class="rc-page">
        <div class="rc-page-head">
          <h3>设备维护（工程师模式）</h3>
          <button type="button" class="rc-outline-btn rc-sm" data-rc-action="lock-engineer">退出维护模式</button>
        </div>
        <div class="rc-panel rc-settings-card">
          <div class="rc-setting-row"><div><strong>整机运动轴归位</strong><small>执行 Flex-8 移液器与 Gripper 抓手安全回零</small></div><button type="button" class="rc-outline-btn rc-xs" data-rc-action="reset-run">执行归位</button></div>
          <div class="rc-setting-row"><div><strong>安全门联锁检测</strong><small>当前状态：${ctx.doorOpen ? "已开启" : "已闭合"}</small></div><button type="button" class="rc-outline-btn rc-xs" data-rc-action="toggle-door">切换测试</button></div>
          <div class="rc-setting-row"><div><strong>底板散热风扇</strong><small>运行正常 · 2400 RPM</small></div><span class="rc-pill is-green">正常</span></div>
        </div>
      </div>
    `;
  }

  function renderLegalDoc(title) {
    return `
      <div class="rc-page">
        <div class="rc-panel rc-legal-doc">
          <h3>${title}</h3>
          <p>欢迎使用 OpenPrep 自动化移液工作站及配套设备端控制软件。本页面为 OpenPrep 离线仿真终端内嵌的合规声明视图。</p>
          <p>1. 设备操作规范：在真实设备上运行移液、加热振荡、PCR 及堆栈转运流程前，请确认台面耗材摆放与校准状态准确无误。</p>
          <p>2. 数据与隐私：当前仿真模式所有通道配置与执行记录均仅保存在本地浏览器，不会上传至外部服务器。</p>
        </div>
      </div>
    `;
  }

  // ── 7. 锁屏页 (/lock) & 登录页 (/login) ──
  function renderLockScreen() {
    const now = new Date();
    const clock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    return `
      <div class="rc-full-auth">
        <div class="rc-auth-top">
          <button type="button" class="rc-outline-btn rc-sm" data-rc-go="/login">↪ 退出登录</button>
          <span class="rc-clock">${clock}</span>
        </div>
        <div class="rc-panel rc-auth-card">
          <div class="rc-avatar rc-avatar-lg">A</div>
          <h3>Admin · 屏幕已锁定</h3>
          <p>请输入密码或点击下方按钮解锁返回 OpenPrep 终端</p>
          <input type="password" class="rc-input" placeholder="输入锁屏密码 (仿真模式可直接解锁)" value="••••••" />
          <button type="button" class="rc-grad-btn" data-rc-action="unlock-screen">解锁屏幕</button>
        </div>
      </div>
    `;
  }

  function renderLoginScreen() {
    return `
      <div class="rc-full-auth rc-login-bg" style="background-image:url('${IMG_BASE}/login_background.png')">
        <div class="rc-panel rc-auth-card">
          <div class="rc-logo-box rc-logo-lg">${LOGO_MARK}</div>
          <h3>OpenPrep 设备端登录</h3>
          <p>自动化移液工作站本地触摸屏控制终端</p>
          <input type="text" class="rc-input" value="Admin" aria-label="账号" />
          <input type="password" class="rc-input" value="123456" aria-label="密码" />
          <button type="button" class="rc-grad-btn" data-rc-go="/home">登录 OpenPrep</button>
          <small class="rc-agree-line">登录即表示已阅读并同意 <button type="button" class="rc-text-btn" data-rc-go="/settings/user-agreement">《服务协议》</button> 与 <button type="button" class="rc-text-btn" data-rc-go="/settings/privacy-policy">《隐私政策》</button></small>
        </div>
      </div>
    `;
  }

  let pointerActive = false;
  overlay.addEventListener("pointerdown", (e) => {
    if (e.button === 0) pointerActive = true;
  });
  const clearPointerActive = () => {
    if (!pointerActive) return;
    pointerActive = false;
  };
  window.addEventListener("pointerup", clearPointerActive);
  window.addEventListener("pointercancel", clearPointerActive);
  window.addEventListener("blur", clearPointerActive);
  overlay.addEventListener("contextmenu", clearPointerActive);

  function captureScrollMap(root) {
    const map = new Map();
    if (!root) return map;
    for (const el of root.querySelectorAll("[data-rc-scroll-key]")) {
      map.set(el.dataset.rcScrollKey, el.scrollTop);
    }
    return map;
  }

  function restoreScrollMap(root, map) {
    if (!root || !map.size) return;
    for (const el of root.querySelectorAll("[data-rc-scroll-key]")) {
      const key = el.dataset.rcScrollKey;
      if (map.has(key)) el.scrollTop = map.get(key);
    }
  }

  function locateRunStepCard(stepId, { commandIndex = null } = {}) {
    requestAnimationFrame(() => {
      const card = body.querySelector(`[data-rc-step-card="${CSS.escape(stepId)}"]`);
      const cmdEl =
        commandIndex != null
          ? body.querySelector(`[data-rc-cmd-idx="${commandIndex}"]`)
          : null;
      const target = cmdEl || card;
      if (target) target.scrollIntoView({ behavior: "smooth", block: "nearest" });
      const pill = body.querySelector(`[data-rc-step-locate="${CSS.escape(stepId)}"]`);
      if (pill) pill.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  function tryPatchRunDetailInPlace(s, ctx) {
    const runPage = body.querySelector(".rc-run-page");
    if (!runPage) return false;
    const totalSteps = s.steps.length;
    const done = s.index >= totalSteps;
    const running = ctx.playing;
    const cancelled = !running && uiState.runCancelled && !done;
    const paused = !running && !done && !cancelled && s.elapsed > 0;
    const statusKey = running ? "running" : done ? "done" : cancelled ? "cancelled" : paused ? "paused" : "idle";
    const expectedShell = `${uiState.route}|${uiState.theme}|${uiState.runTab}|${uiState.runDeckSegment}|${uiState.runDeckFullscreen ? 1 : 0}|${statusKey}`;
    if (runPage.dataset.rcRunShell !== expectedShell) return false;

    const proto = PROTOCOLS.find((p) => p.id === "builtin-8ch") || PROTOCOLS[0];
    const currentStepNum = Math.min(totalSteps, s.index + (running || paused ? 1 : 0));
    const groups = buildRunStepGroups(s.steps);
    const activeGroup = !done
      ? groups.find((g) => s.index >= g.start && s.index < g.start + g.count)
      : null;
    const currentStepName = done
      ? "已完成"
      : cancelled
        ? "已取消"
        : activeGroup?.name || s.steps[s.index]?.title || "初始化";

    const clockEl = runPage.querySelector(".rc-run-clock");
    if (clockEl) clockEl.textContent = formatHeaderClock();
    const timerEl = runPage.querySelector(".rc-run-timer");
    if (timerEl) timerEl.textContent = formatElapsedHms(s.elapsed);
    const curNameEl = runPage.querySelector(".rc-run-cur-name");
    if (curNameEl && curNameEl.textContent !== currentStepName) {
      curNameEl.textContent = currentStepName;
    }

    const radialSlot = runPage.querySelector(".rc-run-radial-slot");
    const radialSig = `${currentStepNum}/${totalSteps}/${statusKey}`;
    if (radialSlot) {
      radialSlot.dataset.rcRadialSig = radialSig;
      syncRadialGauge(radialSlot, currentStepNum, totalSteps, statusKey);
    }

    // Patch fullscreen deck modal if open
    if (uiState.runDeckFullscreen) {
      const fsBody = runPage.querySelector(".rc-pa-fs-body");
      if (fsBody) {
        fsBody.innerHTML =
          uiState.runDeckSegment === "deck"
            ? renderPrepAllDeckBoard(s, proto, true, { inFullscreen: true })
            : renderPrepAllStackBoard(s, proto, true, { inFullscreen: true });
      }
    }

    // Patch left dynamic panel only (never touches header, right tabs, search input focus, or bottom buttons)
    const leftHost = runPage.querySelector(".rc-run-left");
    if (leftHost) {
      const leftSig = JSON.stringify([
        uiState.runTab,
        uiState.runDeckSegment,
        uiState.runAllExpanded,
        uiState.runSelectionMode,
        [...uiState.runExpandedSteps].sort(),
        [...uiState.runSelectedSteps].sort(),
        uiState.runModuleMenuId,
        uiState.runLogView,
        [...uiState.runLogLevels].sort(),
        uiState.runLogSearch,
        s.index,
        Math.floor(s.elapsed),
        s.plate,
        Math.round(s.temp * 10),
        Math.round(s.heat * 10),
        Math.round(s.rpm),
        Math.round(s.pcr * 10),
        s.cycle,
        s.lid,
        s.scanning,
        s.scannedBarcode,
      ]);
      if (leftHost.dataset.rcLeftSig !== leftSig) {
        leftHost.dataset.rcLeftSig = leftSig;
        const scrolls = captureScrollMap(leftHost);
        if (uiState.runTab === "deck") {
          const boardFrame = leftHost.querySelector(".rc-run-board-frame");
          if (boardFrame) {
            boardFrame.innerHTML =
              uiState.runDeckSegment === "deck"
                ? renderPrepAllDeckBoard(s, proto, true)
                : renderPrepAllStackBoard(s, proto, true);
          }
        } else if (uiState.runTab === "logs") {
          const logBody = leftHost.querySelector(".rc-log-body");
          if (logBody) {
            logBody.className = `rc-log-body is-mode-${uiState.runLogView}`;
            logBody.innerHTML = renderRunLogBodyHtml(s, ctx, statusKey);
            restoreScrollMap(leftHost, scrolls);
          } else {
            leftHost.innerHTML = renderRunLogsLeft(s, ctx, statusKey);
            restoreScrollMap(leftHost, scrolls);
          }
        } else if (uiState.runTab === "steps") {
          leftHost.innerHTML = renderRunStepsLeft(s, ctx, statusKey);
          restoreScrollMap(leftHost, scrolls);
        } else if (uiState.runTab === "modules") {
          leftHost.innerHTML = renderRunModulesLeft(s);
          restoreScrollMap(leftHost, scrolls);
        }
      }
    }
    return true;
  }

  function render(s, ctx, force = false) {
    lastState = s;
    if (uiState.runCancelled && (ctx.playing || s.elapsed > 0)) {
      uiState.runCancelled = false;
    }
    bezel.dataset.theme = uiState.theme;
    if (!visible && !screenVisible && !uiState.fullscreen) return;
    const sig = JSON.stringify([
      uiState.route,
      uiState.theme,
      uiState.lang,
      uiState.hoodOn,
      uiState.uvOn,
      uiState.lightOn,
      uiState.ledOn,
      uiState.buzzerOn,
      uiState.muted,
      uiState.fullscreen,
      uiState.deviceEndpoint,
      uiState.doorProtection,
      uiState.autoLock,
      uiState.wifiEnabled,
      uiState.wifiSsid,
      uiState.engineerUnlocked,
      uiState.notifOpen,
      uiState.searchQuery,
      uiState.recordQuery,
      uiState.previewProtocolId,
      uiState.previewTab,
      uiState.previewMenuOpen,
      uiState.protoMenuId,
      uiState.checkingProtocol,
      uiState.runTab,
      uiState.runDeckSegment,
      uiState.runDeckFullscreen,
      uiState.runAllExpanded,
      uiState.runSelectionMode,
      uiState.runExpandedSteps.size,
      uiState.runSelectedSteps.size,
      uiState.runModuleMenuId,
      uiState.modCtrl,
      uiState.runLogView,
      uiState.runLogLevels.size,
      uiState.runLogSearch,
      uiState.runCancelled,
      uiState.runStartedAt,
      uiState.calStep,
      uiState.calOffset,
      uiState.users.length,
      ctx.playing,
      ctx.doorOpen,
      ctx.lowerOpen,
      ctx.speed,
      s.index,
      Math.floor(s.elapsed),
      s.plate,
      Math.round(s.temp * 10),
      Math.round(s.heat * 10),
      Math.round(s.rpm),
      Math.round(s.pcr * 10),
      s.cycle,
      s.lid,
      s.scanning,
      s.scannedBarcode,
      uiState.hoodOn || uiState.uvOn || uiState.route === "/workbench" || uiState.route === "/record/run-detail"
        ? Math.floor(Date.now() / 1000)
        : 0,
    ]);
    if (!force && sig === lastRenderSig) return;

    // Defer full DOM rebuild while user is holding a pointer down so clicks are never swallowed.
    if (!force && pointerActive) return;

    lastRenderSig = sig;

    if (
      !force &&
      (uiState.route === "/workbench" || uiState.route === "/record/run-detail") &&
      tryPatchRunDetailInPlace(s, ctx)
    ) {
      return;
    }

    if (
      !force &&
      (uiState.route === "/protocol" || uiState.route === "/record") &&
      document.activeElement &&
      body.contains(document.activeElement) &&
      document.activeElement.matches('[data-rc-search="protocol"], [data-rc-search="record"]')
    ) {
      renderStatusBar(s, ctx);
      renderTabBar(ctx);
      renderNotifications(s, ctx);
      const listEl = body.querySelector(`[data-rc-list="${uiState.route === "/protocol" ? "protocol" : "record"}"]`);
      if (listEl) {
        listEl.innerHTML = uiState.route === "/protocol" ? renderProtocolListHtml() : renderRecordListHtml(s, ctx);
      }
      return;
    }

    const showShell = isShellRoute(uiState.route);
    if (showShell) {
      renderStatusBar(s, ctx);
      renderTabBar(ctx);
      renderNotifications(s, ctx);
    } else {
      statusbar.hidden = true;
      tabbar.hidden = true;
      notifPopover.hidden = true;
    }
    renderAlabDrawer(s);

    const isSettingsShellRoute =
      uiState.route.startsWith("/settings/") && uiState.route !== "/settings/common/wifi";
    body.classList.toggle("is-settings-route", isSettingsShellRoute);

    const prevRunScrolls =
      uiState.route === "/record/run-detail" ||
      uiState.route === "/workbench" ||
      uiState.route === "/protocol/preview" ||
      isSettingsShellRoute
        ? captureScrollMap(body)
        : new Map();

    const isRunDetailRoute = uiState.route === "/record/run-detail" || uiState.route === "/workbench";
    if (!isRunDetailRoute) {
      if (radialAnim.rafId) {
        cancelAnimationFrame(radialAnim.rafId);
        radialAnim.rafId = 0;
      }
      radialAnim.initialized = false;
    }

    if (uiState.route === "/home") body.innerHTML = renderHome(s, ctx);
    else if (uiState.route === "/device") body.innerHTML = renderDevice(s, ctx);
    else if (uiState.route === "/protocol") body.innerHTML = renderProtocol(s, ctx);
    else if (uiState.route === "/protocol/preview") {
      body.innerHTML = renderProtocolPreview(s, ctx);
      restoreScrollMap(body, prevRunScrolls);
    }
    else if (uiState.route === "/record") body.innerHTML = renderRecord(s, ctx);
    else if (uiState.route === "/record/run-detail" || uiState.route === "/workbench") {
      body.innerHTML = renderRunDetail(s, ctx);
      restoreScrollMap(body, prevRunScrolls);
      const radialSlot = body.querySelector(".rc-run-radial-slot");
      if (radialSlot) {
        const totalSteps = s.steps.length;
        const done = s.index >= totalSteps;
        const running = ctx.playing;
        const cancelled = !running && uiState.runCancelled && !done;
        const paused = !running && !done && !cancelled && s.elapsed > 0;
        const statusKey = running ? "running" : done ? "done" : cancelled ? "cancelled" : paused ? "paused" : "idle";
        const currentStepNum = Math.min(totalSteps, s.index + (running || paused ? 1 : 0));
        syncRadialGauge(radialSlot, currentStepNum, totalSteps, statusKey);
      }
    }
    else if (uiState.route.startsWith("/calibration/")) body.innerHTML = renderCalibration();
    else if (uiState.route === "/settings/common/wifi") body.innerHTML = renderSettingsWifi();
    else if (uiState.route.startsWith("/settings/")) {
      body.innerHTML = renderSettingsShell(ctx);
      restoreScrollMap(body, prevRunScrolls);
    }
    else if (uiState.route === "/lock") body.innerHTML = renderLockScreen();
    else if (uiState.route === "/login") body.innerHTML = renderLoginScreen();

    if (pendingTabAnim) {
      const anim = pendingTabAnim;
      pendingTabAnim = null;
      body.scrollTop = 0;
      clearTimeout(tabAnimTimer);
      for (const old of bodyStage.querySelectorAll(".rc-tab-ghost")) old.remove();
      const ghost = document.createElement("div");
      ghost.className = `rc-body rc-tab-ghost ${anim.forward ? "is-out-fwd" : "is-out-bwd"}`;
      ghost.innerHTML = anim.snapshotHtml;
      bodyStage.append(ghost);
      ghost.scrollTop = anim.scrollTop;
      body.classList.remove("is-in-fwd", "is-in-bwd");
      void body.offsetWidth;
      body.classList.add(anim.forward ? "is-in-fwd" : "is-in-bwd");
      tabAnimTimer = setTimeout(() => {
        ghost.remove();
        body.classList.remove("is-in-fwd", "is-in-bwd");
      }, 360);
    }
  }

  overlay.addEventListener("change", (e) => {
    const stepCheck = e.target.closest("[data-rc-step-check]");
    if (stepCheck) {
      const id = stepCheck.dataset.rcStepCheck;
      if (stepCheck.checked) uiState.runSelectedSteps.add(id);
      else uiState.runSelectedSteps.delete(id);
      if (lastState) render(lastState, actions.getContext(), true);
    }
  });

  overlay.addEventListener("click", (e) => {
    if (uiState.fullscreen && e.target === overlay) {
      setFullscreen(false);
      actions.onExit();
      return;
    }
    if (e.target.matches('input[type="checkbox"]') || e.target.matches('input[type="radio"]')) return;

    const drawerAct = e.target.closest("[data-rc-drawer-action]");
    if (drawerAct) {
      const a = drawerAct.dataset.rcDrawerAction;
      const mc = uiState.modCtrl;
      if (a === "close") {
        mc.drawer = null;
      } else if (a === "refresh-safety") {
        showToast("移液器传感器状态已刷新：全部正常");
      } else if (a === "apply-temp-set") {
        const v = Number(drawerHost.querySelector("#rcDrawerTempInput")?.value);
        if (!Number.isFinite(v) || v < 4 || v > 95) {
          showToast("请输入 4 ~ 95 ℃ 之间的有效温度");
          return;
        }
        mc.tempTarget = v;
        mc.tempActive = true;
        mc.drawer = null;
        showToast(`温控模块 (3-2) 已设置目标温度 ${v.toFixed(1)} ℃`);
      } else if (a === "apply-temp-comp") {
        const v = Number(drawerHost.querySelector("#rcDrawerCompInput")?.value) || 0;
        mc.tempComp = Math.max(-5, Math.min(5, v));
        mc.drawer = null;
        showToast(`温控模块温度补偿已保存：${mc.tempComp >= 0 ? "+" : ""}${mc.tempComp.toFixed(1)} ℃`);
      } else if (a === "apply-hs-comp") {
        const v = Number(drawerHost.querySelector("#rcDrawerCompInput")?.value) || 0;
        mc.hsComp = Math.max(-5, Math.min(5, v));
        mc.drawer = null;
        showToast(`加热振荡温度补偿已保存：${mc.hsComp >= 0 ? "+" : ""}${mc.hsComp.toFixed(1)} ℃`);
      } else if (a === "apply-hs-temp") {
        const v = Number(drawerHost.querySelector("#rcDrawerHsTempInput")?.value);
        if (!Number.isFinite(v) || v < 30 || v > 95) {
          showToast("请输入 30 ~ 95 ℃ 之间的有效温度");
          return;
        }
        mc.hsTempTarget = v;
        mc.hsHeatActive = true;
        mc.drawer = null;
        showToast(`加热振荡模块 (2-2) 已启动加热至 ${v.toFixed(1)} ℃`);
      } else if (a === "apply-hs-speed") {
        const v = Number(drawerHost.querySelector("#rcDrawerHsRpmInput")?.value);
        if (!Number.isFinite(v) || v < 200 || v > 3000) {
          showToast("请输入 200 ~ 3000 rpm 之间的有效转速");
          return;
        }
        mc.hsRpm = Math.round(v);
        mc.hsDir = drawerHost.querySelector("#rcDrawerHsDirSelect")?.value || "cw";
        mc.hsShakeActive = true;
        mc.drawer = null;
        showToast(`加热振荡模块 (2-2) 已启动震荡 ${mc.hsRpm} rpm`);
      } else if (a === "apply-pcr-run") {
        const chosen = drawerHost.querySelector('input[name="rcPcrMethod"]:checked')?.value || mc.pcrMethod;
        mc.pcrMethod = chosen;
        mc.pcrRunning = true;
        mc.pcrLidOverride = 0;
        mc.drawer = null;
        showToast(`热循环模块B (4-1) 已开始运行：${chosen}`);
      }
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    if (uiState.runModuleMenuId && !e.target.closest(".rc-dc-more-wrap")) {
      uiState.runModuleMenuId = "";
      if (lastState) render(lastState, actions.getContext(), true);
    }

    const pvStepLocateBtn = e.target.closest("[data-rc-pv-step-locate]");
    if (pvStepLocateBtn) {
      const id = pvStepLocateBtn.dataset.rcPvStepLocate;
      uiState.previewActiveStepId = id;
      uiState.previewExpandedSteps.add(id);
      if (lastState) render(lastState, actions.getContext(), true);
      requestAnimationFrame(() => {
        const card = body.querySelector(`[data-rc-pv-step-card="${CSS.escape(id)}"]`);
        if (card) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      return;
    }

    const pvStepToggleBtn = e.target.closest("[data-rc-pv-step-toggle]");
    if (pvStepToggleBtn && !e.target.closest("[data-rc-stop]")) {
      const id = pvStepToggleBtn.dataset.rcPvStepToggle;
      uiState.previewActiveStepId = id;
      if (uiState.previewExpandedSteps.has(id)) uiState.previewExpandedSteps.delete(id);
      else uiState.previewExpandedSteps.add(id);
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    const stepLocateBtn = e.target.closest("[data-rc-step-locate]");
    if (stepLocateBtn) {
      const id = stepLocateBtn.dataset.rcStepLocate;
      uiState.runExpandedSteps.add(id);
      if (lastState) render(lastState, actions.getContext(), true);
      locateRunStepCard(id);
      return;
    }

    const stepPlayBtn = e.target.closest("[data-rc-step-play]");
    if (stepPlayBtn) {
      if (stepPlayBtn.disabled) return;
      const id = stepPlayBtn.dataset.rcStepPlay;
      const grp = lastState ? buildRunStepGroups(lastState.steps).find((g) => g.id === id) : null;
      showToast(`离线仿真模式：已触发单步执行「${grp?.name || "步骤"}」`);
      return;
    }

    const stepToggleBtn = e.target.closest("[data-rc-step-toggle]");
    if (stepToggleBtn && !e.target.closest("[data-rc-stop]")) {
      const id = stepToggleBtn.dataset.rcStepToggle;
      if (uiState.runExpandedSteps.has(id)) {
        uiState.runExpandedSteps.delete(id);
        uiState.runAutoExpandedSteps.add(id);
      } else {
        uiState.runExpandedSteps.add(id);
      }
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    const modMenuBtn = e.target.closest("[data-rc-mod-menu]");
    if (modMenuBtn) {
      const id = modMenuBtn.dataset.rcModMenu;
      uiState.runModuleMenuId = uiState.runModuleMenuId === id ? "" : id;
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    const modCmdBtn = e.target.closest("[data-rc-mod-cmd]");
    if (modCmdBtn) {
      if (modCmdBtn.disabled) return;
      const cmd = modCmdBtn.dataset.rcModCmd;
      const label = modCmdBtn.dataset.rcModLabel || "模块操作";
      const mc = uiState.modCtrl;
      uiState.runModuleMenuId = "";
      if (cmd === "go-cal-pipette") {
        go("/calibration/pipette");
        return;
      }
      if (cmd === "go-cal-gripper") {
        go("/calibration/gripper");
        return;
      }
      if (cmd === "reset-run") {
        actions.resetRun();
        showToast(`${label}：各轴已复位`);
      } else if (cmd === "open-pipette-comp") {
        mc.drawer = { kind: "pipette-comp" };
      } else if (cmd === "open-pipette-safety") {
        mc.drawer = { kind: "pipette-safety" };
      } else if (cmd === "open-temp-set") {
        mc.drawer = { kind: "temp-set" };
      } else if (cmd === "temp-deactivate") {
        mc.tempActive = false;
        showToast("温控模块 (3-2) 已停用");
      } else if (cmd === "open-temp-comp") {
        mc.drawer = { kind: "temp-comp" };
      } else if (cmd === "open-hs-temp") {
        mc.drawer = { kind: "hs-temp" };
      } else if (cmd === "hs-deactivate-heater") {
        mc.hsHeatActive = false;
        showToast("加热振荡模块 (2-2) 已停用温度");
      } else if (cmd === "open-hs-speed") {
        mc.drawer = { kind: "hs-speed" };
      } else if (cmd === "hs-deactivate-shaker") {
        mc.hsShakeActive = false;
        showToast("加热振荡模块 (2-2) 已停用震荡");
      } else if (cmd === "open-hs-comp") {
        mc.drawer = { kind: "hs-comp" };
      } else if (cmd === "pcr-init") {
        showToast("热循环模块B (4-1) 初始化完成");
      } else if (cmd === "pcr-open-lid") {
        mc.pcrLidOverride = 1;
        showToast("热循环模块B (4-1) 已打开盖子");
      } else if (cmd === "pcr-close-lid") {
        mc.pcrLidOverride = 0;
        showToast("热循环模块B (4-1) 已关闭盖子");
      } else if (cmd === "pcr-prepare-open") {
        mc.pcrLidOverride = 1;
        showToast("热循环模块B (4-1) 已完成翻盖准备");
      } else if (cmd === "open-pcr-run") {
        mc.drawer = { kind: "pcr-run" };
      } else if (cmd === "pcr-disable") {
        mc.pcrRunning = false;
        showToast("热循环模块B (4-1) 已停用");
      } else if (cmd === "open-pcr-methods") {
        mc.drawer = { kind: "pcr-methods" };
      } else if (cmd === "open-scanner-params") {
        mc.drawer = { kind: "scanner-params" };
      } else if (cmd === "open-scanner-loc") {
        mc.drawer = { kind: "scanner-loc" };
      } else if (cmd === "open-scanner-retry") {
        mc.drawer = { kind: "scanner-retry" };
      } else {
        showToast(`离线仿真模式：${label}`);
      }
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    const logLevelBtn = e.target.closest("[data-rc-log-level]");
    if (logLevelBtn) {
      const lv = logLevelBtn.dataset.rcLogLevel;
      if (uiState.runLogLevels.has(lv)) uiState.runLogLevels.delete(lv);
      else uiState.runLogLevels.add(lv);
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    const protoMenuBtn = e.target.closest("[data-rc-proto-menu]");
    if (protoMenuBtn) {
      const id = protoMenuBtn.dataset.rcProtoMenu;
      uiState.protoMenuId = uiState.protoMenuId === id ? "" : id;
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    const pvTabBtn = e.target.closest("[data-rc-pv-tab]");
    if (pvTabBtn) {
      uiState.previewTab = pvTabBtn.dataset.rcPvTab;
      uiState.previewMenuOpen = false;
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    const runTabBtn = e.target.closest("[data-rc-run-tab]");
    if (runTabBtn) {
      uiState.runTab = runTabBtn.dataset.rcRunTab;
      uiState.runModuleMenuId = "";
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    const runDeckBtn = e.target.closest("[data-rc-run-deck]");
    if (runDeckBtn) {
      uiState.runDeckSegment = runDeckBtn.dataset.rcRunDeck;
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }

    if ((uiState.protoMenuId || uiState.previewMenuOpen || uiState.runModuleMenuId) && !e.target.closest("[data-rc-stop]") && !e.target.closest('[data-rc-action="toggle-preview-menu"]')) {
      uiState.protoMenuId = "";
      uiState.previewMenuOpen = false;
      uiState.runModuleMenuId = "";
      if (!e.target.closest("[data-rc-action]") && !e.target.closest("[data-rc-go]") && !e.target.closest("[data-rc-preview]")) {
        if (lastState) render(lastState, actions.getContext(), true);
        return;
      }
    }

    if (e.target.closest("[data-rc-action]") && e.target.closest("[data-rc-preview]")) {
      // Let action button inside a previewable card handle its own click without navigating to preview.
    } else if (e.target.closest("[data-rc-stop]")) {
      // Let dropdown menu items handle their own click without triggering card navigation.
    } else {
      const goBtn = e.target.closest("[data-rc-go]");
      if (goBtn) {
        go(goBtn.dataset.rcGo);
        return;
      }
      const prevBtn = e.target.closest("[data-rc-preview]");
      if (prevBtn) {
        uiState.previewProtocolId = prevBtn.dataset.rcPreview;
        uiState.previewTab = "overview";
        uiState.previewMenuOpen = false;
        uiState.protoMenuId = "";
        go("/protocol/preview");
        return;
      }
    }
    const themeBtn = e.target.closest("[data-rc-theme]");
    if (themeBtn) {
      uiState.theme = themeBtn.dataset.rcTheme;
      showToast(uiState.theme === "dark" ? "已切换深色主题" : "已切换浅色主题");
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }
    const langBtn = e.target.closest("[data-rc-lang]");
    if (langBtn) {
      uiState.lang = langBtn.dataset.rcLang;
      showToast(uiState.lang === "zh" ? "界面语言：简体中文" : "Language: English (Demo)");
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }
    const lockBtn = e.target.closest("[data-rc-autolock]");
    if (lockBtn) {
      uiState.autoLock = lockBtn.dataset.rcAutolock;
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }
    const speedBtn = e.target.closest("[data-rc-speed]");
    if (speedBtn) {
      actions.setSpeed(Number(speedBtn.dataset.rcSpeed));
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }
    const wifiBtn = e.target.closest("[data-rc-wifi]");
    if (wifiBtn) {
      uiState.wifiEnabled = true;
      uiState.wifiSsid = wifiBtn.dataset.rcWifi;
      showToast(`已连接网络 ${uiState.wifiSsid}`);
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }
    const jogBtn = e.target.closest("[data-rc-jog]");
    if (jogBtn) {
      const [axis, delta] = jogBtn.dataset.rcJog.split(":");
      uiState.calOffset[axis] = Number((uiState.calOffset[axis] + Number(delta)).toFixed(2));
      if (lastState) render(lastState, actions.getContext(), true);
      return;
    }
    const calStepBtn = e.target.closest("[data-rc-cal-step]");
    if (calStepBtn) {
      const next = uiState.calStep + Number(calStepBtn.dataset.rcCalStep);
      if (next > 4) {
        showToast("校准参数已保存至 OpenPrep");
        go("/device");
      } else {
        uiState.calStep = Math.max(1, next);
        if (lastState) render(lastState, actions.getContext(), true);
      }
      return;
    }

    const actBtn = e.target.closest("[data-rc-action]");
    if (!actBtn) return;
    const act = actBtn.dataset.rcAction;
    if (act === "exit") {
      setFullscreen(false);
      actions.onExit();
    } else if (act === "toggle-fullscreen") {
      setFullscreen(!uiState.fullscreen);
    } else if (act === "toggle-notif") {
      uiState.notifOpen = !uiState.notifOpen;
    } else if (act === "toggle-play") {
      uiState.runCancelled = false;
      if (!uiState.runStartedAt) uiState.runStartedAt = formatFullDateTime();
      actions.togglePlay();
    } else if (act === "toggle-preview-menu") {
      uiState.previewMenuOpen = !uiState.previewMenuOpen;
    } else if (act === "start-protocol-run") {
      const proto = PROTOCOLS.find((p) => p.id === uiState.previewProtocolId) || PROTOCOLS[0];
      if (!proto.builtin) {
        showToast("当前离线仿真仅支持运行内置演示协议，可预览其配置");
      } else if (!uiState.checkingProtocol) {
        uiState.checkingProtocol = true;
        if (lastState) render(lastState, actions.getContext(), true);
        startProtocolTimer = setTimeout(() => {
          startProtocolTimer = 0;
          uiState.checkingProtocol = false;
          if (!visible && !uiState.fullscreen) return;
          uiState.runCancelled = false;
          uiState.runStartedAt = formatFullDateTime();
          uiState.runTab = "deck";
          uiState.runDeckSegment = "deck";
          let st = actions.getState ? actions.getState() : lastState;
          const isDone = st && st.index >= st.steps.length;
          if (isDone) {
            const next = actions.resetRun();
            if (next) {
              st = next;
              lastState = next;
            }
          }
          if (!actions.getContext().playing) {
            const started = actions.togglePlay();
            if (started === false) {
              showToast("无法开始执行：请先关闭拉出的抽屉或修正通道配置");
              if (lastState) render(lastState, actions.getContext(), true);
              return;
            }
          }
          go("/workbench");
        }, 420);
        return;
      }
    } else if (act === "cancel-run") {
      cancelStartProtocolTimer();
      if (actions.getContext().playing) actions.togglePlay();
      const next = actions.resetRun();
      if (next) lastState = next;
      uiState.runCancelled = true;
      showToast("实验任务已取消");
    } else if (act === "export-protocol") {
      uiState.protoMenuId = "";
      showToast("协议 JSON 已导出（离线仿真）");
    } else if (act === "delete-protocol") {
      uiState.protoMenuId = "";
      uiState.previewMenuOpen = false;
      showToast("内置演示协议不可删除");
    } else if (act === "run-and-workbench") {
      uiState.runCancelled = false;
      if (!uiState.runStartedAt) uiState.runStartedAt = formatFullDateTime();
      if (!actions.getContext().playing) actions.togglePlay();
      go("/workbench");
      return;
    } else if (act === "restart-run") {
      cancelStartProtocolTimer();
      uiState.runCancelled = false;
      uiState.runDeckFullscreen = false;
      uiState.runAutoExpandedSteps.clear();
      uiState.runStartedAt = formatFullDateTime();
      const next = actions.resetRun();
      if (next) lastState = next;
      actions.togglePlay();
    } else if (act === "step-once") {
      actions.stepOnce();
    } else if (act === "reset-run") {
      cancelStartProtocolTimer();
      const next = actions.resetRun();
      if (next) lastState = next;
      showToast("OpenPrep 仿真协议与各轴已复位");
    } else if (act === "init-device") {
      cancelStartProtocolTimer();
      const next = actions.resetRun();
      if (next) lastState = next;
      showToast("OpenPrep 设备初始化完成");
    } else if (act === "toggle-door") {
      actions.toggleUpperDoor();
    } else if (act === "toggle-lower-door") {
      actions.toggleLowerDoor();
    } else if (act === "toggle-door-protect") {
      uiState.doorProtection = !uiState.doorProtection;
      showToast(uiState.doorProtection ? "已启用安全门保护" : "已关闭安全门保护");
    } else if (act === "toggle-wifi") {
      uiState.wifiEnabled = !uiState.wifiEnabled;
    } else if (act === "toggle-hood") {
      uiState.hoodOn = !uiState.hoodOn;
      uiState.hoodStartedAt = uiState.hoodOn ? Date.now() : 0;
      showToast(uiState.hoodOn ? "层流罩已开启" : "层流罩已关闭");
    } else if (act === "toggle-uv") {
      uiState.uvOn = !uiState.uvOn;
      uiState.uvStartedAt = uiState.uvOn ? Date.now() : 0;
      showToast(uiState.uvOn ? "灭菌灯已开启" : "灭菌灯已关闭");
    } else if (act === "clean") {
      showToast("离线仿真模式：台面清洁任务已记录");
    } else if (act === "toggle-light") {
      uiState.lightOn = !uiState.lightOn;
      showToast(uiState.lightOn ? "照明已开启" : "照明已关闭");
    } else if (act === "toggle-led") {
      uiState.ledOn = !uiState.ledOn;
      showToast(uiState.ledOn ? "状态灯已开启" : "状态灯已关闭");
    } else if (act === "toggle-buzzer") {
      uiState.buzzerOn = !uiState.buzzerOn;
      uiState.muted = !uiState.buzzerOn;
      showToast(uiState.buzzerOn ? "蜂鸣已开启" : "蜂鸣已关闭");
    } else if (act === "change-server") {
      showToast(`当前离线仿真内核地址：${uiState.deviceEndpoint}`);
    } else if (act === "toggle-mute") {
      uiState.muted = !uiState.muted;
      uiState.buzzerOn = !uiState.muted;
    } else if (act === "unlock-engineer") {
      uiState.engineerUnlocked = true;
      showToast("已进入工程师维护模式");
    } else if (act === "lock-engineer") {
      uiState.engineerUnlocked = false;
    } else if (act === "unlock-screen") {
      go(uiState.prevRoute || "/home");
      return;
    } else if (act === "add-user") {
      const idx = uiState.users.length + 1;
      uiState.users.push({ name: `User_0${idx}`, role: "操作员", enabled: true, email: `user0${idx}@openprep.local` });
      showToast(`已新增操作员 User_0${idx}`);
    } else if (act === "import-tip" || act === "demo-only") {
      showToast("当前离线仿真仅运行内置协议");
    } else if (act === "open-deck-fullscreen") {
      uiState.runDeckFullscreen = true;
    } else if (act === "close-deck-fullscreen") {
      uiState.runDeckFullscreen = false;
    } else if (act === "step-toggle-select") {
      if (uiState.runSelectionMode) uiState.runSelectedSteps.clear();
      uiState.runSelectionMode = !uiState.runSelectionMode;
    } else if (act === "step-run-selected") {
      const cnt = uiState.runSelectedSteps.size;
      if (cnt > 0) showToast(`离线仿真模式：已下发执行选中的 ${cnt} 个步骤`);
    } else if (act === "pv-step-toggle-expand-all") {
      uiState.previewAllExpanded = !uiState.previewAllExpanded;
      const groups = lastState ? buildRunStepGroups(lastState.steps) : [];
      if (uiState.previewAllExpanded) {
        for (const g of groups) uiState.previewExpandedSteps.add(g.id);
      } else {
        uiState.previewExpandedSteps.clear();
      }
    } else if (act === "step-toggle-expand-all") {
      uiState.runAllExpanded = !uiState.runAllExpanded;
      const groups = lastState ? buildRunStepGroups(lastState.steps) : [];
      if (uiState.runAllExpanded) {
        for (const g of groups) uiState.runExpandedSteps.add(g.id);
      } else {
        uiState.runExpandedSteps.clear();
        for (const g of groups) uiState.runAutoExpandedSteps.add(g.id);
      }
    } else if (act === "locate-current-step") {
      uiState.runTab = "steps";
      uiState.runModuleMenuId = "";
      const groups = lastState ? buildRunStepGroups(lastState.steps) : [];
      const curIdx = lastState ? Math.min(lastState.steps.length - 1, Math.max(0, lastState.index)) : 0;
      const grp = groups.find((g) => curIdx >= g.start && curIdx < g.start + g.count) || groups[0];
      if (grp) {
        uiState.runExpandedSteps.add(grp.id);
        if (lastState) render(lastState, actions.getContext(), true);
        locateRunStepCard(grp.id, { commandIndex: curIdx });
        return;
      }
    } else if (act === "log-refresh") {
      showToast("日志已刷新");
    } else if (act === "log-export") {
      const exported = actions.exportRun();
      showToast(exported === false ? "暂无可导出的运行日志" : "运行日志已导出");
    } else if (act === "log-view-cycle") {
      const modes = ["terminal", "card", "timeline"];
      uiState.runLogView = modes[(modes.indexOf(uiState.runLogView) + 1) % modes.length];
    } else if (act === "export-run") {
      const exported = actions.exportRun();
      if (exported === false) showToast("暂无可导出的仿真记录");
    }
    if (lastState) render(lastState, actions.getContext(), true);
  });

  overlay.addEventListener("input", (e) => {
    if (e.target.matches('[data-rc-search="protocol"]')) {
      uiState.searchQuery = e.target.value;
      const listEl = body.querySelector('[data-rc-list="protocol"]');
      if (listEl) listEl.innerHTML = renderProtocolListHtml();
      else if (lastState) render(lastState, actions.getContext(), true);
    } else if (e.target.matches('[data-rc-search="record"]')) {
      uiState.recordQuery = e.target.value;
      const listEl = body.querySelector('[data-rc-list="record"]');
      if (listEl && lastState) listEl.innerHTML = renderRecordListHtml(lastState, actions.getContext());
      else if (lastState) render(lastState, actions.getContext(), true);
    } else if (e.target.matches('[data-rc-search="run-log"]')) {
      uiState.runLogSearch = e.target.value;
      if (lastState) tryPatchRunDetailInPlace(lastState, actions.getContext());
    }
  });

  function setFullscreen(flag) {
    uiState.fullscreen = flag;
    overlay.classList.toggle("is-fullscreen", flag);
    fsBtn.textContent = flag ? "还原屏幕 ⤡" : "全屏 ⤢";
    applyScreenTransform();
  }

  function setOpen(open) {
    visible = open;
    overlay.classList.toggle("is-open", open);
    bezel.classList.toggle("is-interactive", open);
    if (open) {
      applyScreenTransform();
      if (lastState) render(lastState, actions.getContext(), true);
    } else {
      cancelStartProtocolTimer();
      setFullscreen(false);
      uiState.notifOpen = false;
      uiState.modCtrl.drawer = null;
      uiState.runDeckFullscreen = false;
      uiState.protoMenuId = "";
      uiState.previewMenuOpen = false;
      uiState.runModuleMenuId = "";
      if (lastState) render(lastState, actions.getContext(), true);
      applyScreenTransform();
    }
  }

  function getSnapshot() {
    return {
      playing: actions.getContext().playing,
      theme: uiState.theme,
      hoodOn: uiState.hoodOn,
      uvOn: uiState.uvOn,
      lightOn: uiState.lightOn,
      muted: uiState.muted,
      activeTab: activeMainTab(uiState.route),
    };
  }

  function formatStatusBarClock() {
    const now = new Date();
    const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    const yyyy = now.getFullYear();
    const mo = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${hh}:${mm}:${ss} ${yyyy}/${mo}/${dd} ${weekdays[now.getDay()]}`;
  }

  setInterval(() => {
    if (!visible && !screenVisible && !uiState.fullscreen) return;
    const text = formatStatusBarClock();
    if (!statusbar.hidden) {
      const clockEl = statusbar.querySelector(".rc-clock");
      if (clockEl) clockEl.textContent = text;
    }
    const runClockEl = body.querySelector(".rc-run-clock");
    if (runClockEl) runClockEl.textContent = text;
  }, 1000);

  return { setOpen, setScreenTransform, render, getSnapshot, get open() { return visible; } };
}
