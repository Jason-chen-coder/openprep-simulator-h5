const openPrepCabinet = { left: -123, width: 994, rear: -214, depth: 755 };
// Coordinates use the simulator's X/right, Y/up and Z/front convention.
function createEquipmentAppearance(T, scene, renderer, root, mats) {
  const body = new T.Group();
  root.add(body);

  function contour(path, x, y, w, h, r) {
    path.moveTo(x + r, y);
    path.lineTo(x + w - r, y);
    path.quadraticCurveTo(x + w, y, x + w, y + r);
    path.lineTo(x + w, y + h - r);
    path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    path.lineTo(x + r, y + h);
    path.quadraticCurveTo(x, y + h, x, y + h - r);
    path.lineTo(x, y + r);
    path.quadraticCurveTo(x, y, x + r, y);
    return path;
  }

  function panel(parent, x, y, z, w, h, depth, r, mat, hole, bevel = true) {
    const shape = contour(new T.Shape(), 0, 0, w, h, r);
    if (hole) shape.holes.push(contour(new T.Path(), ...hole));
    const m = new T.Mesh(
      new T.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevel,
        bevelSize: bevel ? 1.5 : 0,
        bevelThickness: bevel ? 1.4 : 0,
        bevelSegments: bevel ? 4 : 1,
        curveSegments: 16,
      }),
      mat,
    );
    parent.add(m);
    m.position.set(x, y, z);
    return m;
  }

  function box(parent, x, y, z, w, h, d, mat) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    parent.add(m);
    m.position.set(x, y, z);
    return m;
  }

  function cyl(parent, x, y, z, rTop, rBottom, h, mat, segs = 24) {
    const m = new T.Mesh(new T.CylinderGeometry(rTop, rBottom, h, segs), mat);
    parent.add(m);
    m.position.set(x, y, z);
    return m;
  }

  // Outer pearl-white monocoque shell (true industrial contours matching prepall.png)
  panel(
    body,
    openPrepCabinet.left,
    -12,
    openPrepCabinet.rear,
    openPrepCabinet.width,
    887,
    openPrepCabinet.depth,
    58,
    mats.cabinetBody,
    [55, 7, 884, 820, 12],
  );
  // Rear structural closure panel + cleanroom interior liner with HEPA louver ribs
  panel(body, -118, -10, -216, 984, 879, 10, 54, mats.cabinetBody);
  box(body, 374, 404, -202, 880, 816, 4, mats.cabinetInterior);
  const louverGeo = new T.BoxGeometry(10, 128, 3);
  const louverInst = new T.InstancedMesh(louverGeo, mats.anodizedDark, 14);
  for (let i = 0; i < 14; i++) {
    louverInst.setMatrixAt(i, new T.Matrix4().makeTranslation(166 + i * 32, 678, -199));
  }
  body.add(louverInst);

  // Dark anodized recessed door perimeter seal frame (creates crisp shadow reveal around door)
  panel(body, -71, -6, 538, 890, 826, 5, 14, mats.trimDark, [4, 4, 882, 818, 10], false);

  // Overhead cleanroom LED diffuser bars + dedicated interior fill light (wired to ui.lightOn)
  const interiorLightBarF = box(body, 374, 800, 240, 660, 6, 32, mats.interiorLedBar);
  interiorLightBarF.castShadow = false;
  const interiorLightBarR = box(body, 374, 800, 30, 660, 6, 26, mats.interiorLedBar);
  interiorLightBarR.castShadow = false;
  const interiorLight = new T.PointLight(0xf4f9ff, 0.95, 1300, 0.35);
  interiorLight.position.set(374, 780, 185);
  body.add(interiorLight);

  // Rear upper UV-C sterilizer quartz lamp + dynamic violet glow (wired to ui.uvOn)
  const uvBar = cyl(body, 374, 796, -120, 6, 6, 520, mats.uvLedBar, 16);
  uvBar.rotation.z = Math.PI / 2;
  uvBar.castShadow = false;
  const uvLight = new T.PointLight(0x7c5cff, 0, 1300, 0);
  uvLight.position.set(374, 770, 90);
  body.add(uvLight);

  // Lower service flap hinged along bottom front edge (two-tone silver-white apron)
  const lowerHinge = new T.Group();
  lowerHinge.position.set(-120, -3, 544);
  body.add(lowerHinge);
  panel(lowerHinge, 0, 0, 0, 988, 154, 12, 34, mats.cabinetApron);
  // Subtle dark horizontal reveal strip & hinge barrels along lower edge
  box(lowerHinge, 494, 152, 7, 946, 2.5, 12, mats.trimDark);
  for (const hx of [80, 494, 908]) {
    const barrel = cyl(lowerHinge, hx, 2, 2, 4.5, 4.5, 36, mats.anodizedCharcoal, 16);
    barrel.rotation.z = Math.PI / 2;
  }
  const lowerDotAnchor = new T.Object3D();
  lowerDotAnchor.position.set(64, 34, 16);
  lowerHinge.add(lowerDotAnchor);

  // Upper vertical sliding sash door (true 1:1 un-squished proportions matching prepall.png)
  const door = new T.Group();
  body.add(door);
  const sash = new T.Group();
  door.add(sash);

  // Door spans Y = 156..871 (height 715), X = -102..850 (width 952)
  // Window opening sits cleanly at Y = 220..568 (height 348), X = -18..768 (width 786)
  panel(sash, -102, 156, 543, 952, 715, 6, 40, mats.cabinetDoor, [84, 64, 786, 348, 16]);
  // Dark recessed window bezel trim
  panel(sash, -24, 214, 546, 798, 360, 5, 18, mats.trimDark, [6, 6, 786, 348, 14]);
  // Real smoked PMMA acrylic glass panel + subtle diagonal studio glare sheen
  const windowPanel = panel(sash, -18, 220, 547, 786, 348, 2.5, 14, mats.smokedGlass, null, false);
  windowPanel.castShadow = false;
  windowPanel.receiveShadow = false;
  windowPanel.renderOrder = 4;

  // Signature brushed-aluminum capsule door handle with dark recessed grip channel (matches prepall.png)
  panel(sash, 150, 232, 550, 448, 30, 14, 15, mats.handleFinish, [7, 7, 434, 16, 8]);
  panel(sash, 157, 239, 554, 434, 16, 4, 8, mats.trimDark, null, false);
  box(sash, 374, 247, 560, 408, 4.5, 3, mats.chromeRail);

  const upperDotAnchor = new T.Object3D();
  upperDotAnchor.position.set(-56, 326, 556);
  door.add(upperDotAnchor);

  // Signature wrap-around glowing cyan-teal side LED status strips (HDR emissive for subtle bloom)
  for (const x of [-121, 869]) {
    const strip = box(body, x, 466, 536, 13, 668, 22, mats.statusLedStrip);
    strip.castShadow = false;
  }

  function doorMotion(apply, duration) {
    let current = 0, start = 0, target = 0, startedAt = 0;
    function advance(now) {
      if (current === target) return false;
      const progress = Math.min(1, (now - startedAt) / (duration * Math.abs(target - start)));
      const eased = progress * progress * (3 - 2 * progress);
      current = progress === 1 ? target : start + (target - start) * eased;
      apply(current);
      return true;
    }
    function toggle() {
      const now = performance.now();
      advance(now);
      start = current;
      startedAt = now;
      target = 1 - target;
      return Boolean(target);
    }
    return {
      advance,
      toggle,
      get fullyOpen() { return current === 1 && target === 1; },
      get isOpen() { return target === 1 || current > 0.05; },
    };
  }
  const upper = doorMotion(fraction => { door.position.y = 365 * fraction; }, 1200);
  const lower = doorMotion(fraction => { lowerHinge.rotation.x = Math.PI / 2 * fraction; }, 900);
  function advanceDoor(now) {
    const upperMoved = upper.advance(now);
    const lowerMoved = lower.advance(now);
    return upperMoved || lowerMoved;
  }
  function toggleDoor(which) {
    return (which === 'lower' ? lower : upper).toggle();
  }

  // 4 Industrial rubber-padded leveling feet with steel threaded studs & hex locknuts
  for (const x of [-66, 812]) {
    for (const z of [-151, 494]) {
      cyl(body, x, -19, z, 28, 30, 8, mats.rubberBlack, 24);
      cyl(body, x, -13.5, z, 18, 20, 4, mats.anodizedCharcoal, 18);
      cyl(body, x, -10, z, 10, 10, 6, mats.chromeRail, 6);
    }
  }

  // Left-side Emergency Stop (E-Stop) mushroom button with yellow protective collar (visible in prepall.png)
  const estopY = 92;
  const estopZ = 505;
  const collar = cyl(body, -124, estopY, estopZ, 18, 19, 10, mats.estopYellow, 24);
  collar.rotation.z = Math.PI / 2;
  const stem = cyl(body, -132, estopY, estopZ, 9, 9, 10, mats.anodizedDark, 18);
  stem.rotation.z = Math.PI / 2;
  const cap = cyl(body, -140, estopY, estopZ, 17, 15, 11, mats.estopRed, 28);
  cap.rotation.z = Math.PI / 2;

  // Articulated CNC aluminum tablet mount arm & sleek beveled terminal bezel
  box(body, 868, 439, 548, 34, 48, 28, mats.anodizedDark);
  const armJoint = cyl(body, 886, 439, 562, 13, 13, 28, mats.brushedSilver, 20);
  armJoint.rotation.x = Math.PI / 2;
  box(body, 898, 439, 566, 46, 30, 16, mats.anodizedCharcoal);
  const screenBezel = panel(body, 753, 335, 579, 313, 209, 13, 10, mats.trimDark);
  screenBezel.userData.deviceScreen = true;

  function canvasPlane(x, y, z, w, h, paintCanvas, parent = body, cw = 640, ch = 320) {
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d");
    paintCanvas(ctx);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map: texture,
        transparent: true,
        toneMapped: false,
      }),
    );
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return { ctx, texture, mesh, canvas };
  }

  // Crisp laser-etched metallic-silver OpenPrep wordmark on upper-left of sliding door
  canvasPlane(78, 768, 551.6, 232, 84, (c) => {
    c.clearRect(0, 0, 640, 232);
    c.font = "700 88px system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
    c.fillStyle = "rgba(255, 255, 255, 0.85)";
    c.fillText("OpenPrep", 20, 155);
    c.fillStyle = "#7e8e9f";
    c.fillText("OpenPrep", 20, 152);
  }, sash, 640, 232);

  const screen = canvasPlane(909, 439, 594, 286, 183, (c) =>
    c.clearRect(0, 0, 1024, 656),
    body, 1024, 656,
  );
  screen.mesh.userData.deviceScreen = true;
  screen.mesh.castShadow = false;

  // Anti-glare glossy glass sheen directly over tablet screen
  const screenGlass = new T.Mesh(new T.PlaneGeometry(288, 185), mats.screenGlassClear);
  screenGlass.position.set(909, 439, 595.2);
  screenGlass.castShadow = false;
  screenGlass.renderOrder = 5;
  body.add(screenGlass);

  const screenDotAnchor = new T.Object3D();
  screenDotAnchor.position.set(909, 439, 596);
  body.add(screenDotAnchor);

  let lastSignature = "";

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function paintClientScreen(s, ui = {}) {
    const dark = (ui.theme ?? "dark") !== "light";
    const bg = dark ? "#08121F" : "#FFFFFF";
    const panelBg = dark ? "#18202E" : "#F8F8F8";
    const cardBg = dark ? "#232C3C" : "#FFFFFF";
    const border = dark ? "#2E3543" : "#EEEEEE";
    const ink = dark ? "#FFFFFF" : "#333333";
    const subInk = dark ? "#ABB4C5" : "#666666";
    const mutedInk = dark ? "#68768E" : "#999999";
    const green = "#31DA9F";
    const cyan = "#4CCDF0";
    const blue = "#1484FC";
    const amber = "#F4BE59";

    const W = 1024, H = 656;
    const c = screen.ctx;
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    // 1. Top Status Bar (matches _HomeTabsOuterBody._buildStatusBar)
    // Logo badge
    roundRect(c, 22, 16, 36, 36, 8);
    c.fillStyle = dark ? "#0D2340" : "#0057FF";
    c.fill();
    c.strokeStyle = dark ? "#31DA9F" : "#FFFFFF";
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(40, 34, 10, 0.35, Math.PI * 1.65);
    c.stroke();
    c.beginPath();
    c.arc(40, 34, 4.5, 0, Math.PI * 2);
    c.stroke();

    const done = s.index >= s.steps.length;
    const running = Boolean(ui.playing);
    const paused = !running && s.elapsed > 0 && !done;
    const statusText = running ? "运行中" : paused ? "已暂停" : done ? "已完成" : "空闲";
    const statusColor = running ? blue : paused ? amber : green;

    function pill(x, y, w, h, color, text, fillAlpha = 0.2) {
      roundRect(c, x, y, w, h, 8);
      c.fillStyle = color;
      c.globalAlpha = fillAlpha;
      c.fill();
      c.globalAlpha = 1;
      c.fillStyle = color;
      c.font = "600 15px system-ui, 'PingFang SC', sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, x + w / 2, y + h / 2 + 1);
      c.textAlign = "left";
      c.textBaseline = "alphabetic";
    }

    pill(74, 19, 82, 30, statusColor, statusText, 0.22);
    const doorOpen = upper.isOpen || lower.isOpen;
    pill(168, 19, 128, 30, doorOpen ? amber : green, doorOpen ? "安全门已打开" : "安全门已关闭", 0.18);
    // Circular lighting & buzzer buttons (exact match to TopLightingButton / TopBuzzerButton)
    for (const [cx, active] of [[322, ui.lightOn !== false], [368, !ui.muted]]) {
      c.beginPath();
      c.arc(cx, 34, 16, 0, Math.PI * 2);
      c.fillStyle = active ? "rgba(49,218,159,0.16)" : "rgba(102,102,102,0.16)";
      c.fill();
      c.beginPath();
      c.arc(cx, 34, 6, 0, Math.PI * 2);
      c.fillStyle = active ? green : "#666666";
      c.fill();
    }

    // Right status bar: clock, connected dot, avatar
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    c.fillStyle = ink;
    c.font = "600 16px system-ui, monospace";
    c.textAlign = "right";
    c.fillText(hhmm, 855, 40);
    c.fillStyle = green;
    c.beginPath();
    c.arc(882, 34, 5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = subInk;
    c.font = "500 14px system-ui, 'PingFang SC', sans-serif";
    c.fillText("已连接", 944, 39);
    // Avatar circle
    c.beginPath();
    c.arc(984, 34, 16, 0, Math.PI * 2);
    const avGrad = c.createLinearGradient(968, 18, 1000, 50);
    avGrad.addColorStop(0, green);
    avGrad.addColorStop(1, cyan);
    c.fillStyle = avGrad;
    c.fill();
    c.fillStyle = "#FFFFFF";
    c.font = "700 15px system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText("A", 984, 39);
    c.textAlign = "left";

    // 2. Top Row: FrequentOperationsContentWidget (y: 66..196)
    // Init gradient button
    roundRect(c, 22, 68, 102, 124, 12);
    const initGrad = c.createLinearGradient(22, 68, 134, 192);
    initGrad.addColorStop(0, green);
    initGrad.addColorStop(1, cyan);
    c.fillStyle = initGrad;
    c.fill();
    c.fillStyle = "#FFFFFF";
    c.font = "700 22px system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText("↻", 73, 120);
    c.font = "600 17px system-ui, 'PingFang SC', sans-serif";
    c.fillText("初始化", 73, 154);
    c.textAlign = "left";

    // Region 2: Laminar Hood, UV Lamp, Cleaning
    roundRect(c, 138, 68, 340, 124, 10);
    c.fillStyle = panelBg;
    c.fill();
    const hoodOn = Boolean(ui.hoodOn);
    const uvOn = Boolean(ui.uvOn);
    for (const [idx, item] of [
      { title: "层流罩", on: hoodOn, time: hoodOn ? "00:12:40" : "—:—:—" },
      { title: "灭菌灯", on: uvOn, time: uvOn ? "00:15:00" : "—:—:—" },
    ].entries()) {
      const cx = 150 + idx * 124;
      roundRect(c, cx, 80, 114, 100, 8);
      c.fillStyle = cardBg;
      c.fill();
      pill(cx + 52, 88, 54, 22, item.on ? blue : mutedInk, item.on ? "运行中" : "已关闭", 0.2);
      c.fillStyle = ink;
      c.font = "600 15px system-ui, 'PingFang SC', sans-serif";
      c.fillText(item.title, cx + 10, 136);
      c.fillStyle = subInk;
      c.font = "13px monospace";
      c.fillText(item.time, cx + 10, 162);
    }
    roundRect(c, 398, 80, 68, 100, 8);
    c.fillStyle = cardBg;
    c.fill();
    c.fillStyle = cyan;
    c.font = "20px system-ui, sans-serif";
    c.textAlign = "center";
    c.fillText("✦", 432, 122);
    c.fillStyle = ink;
    c.font = "600 15px system-ui, 'PingFang SC', sans-serif";
    c.fillText("清洁", 432, 154);
    c.textAlign = "left";

    // Region 3: ModuleStatusPanel (exact 2-row pill ModuleStatusCard style)
    roundRect(c, 492, 68, 510, 124, 10);
    c.fillStyle = panelBg;
    c.fill();
    const mods = [
      { name: "温控模块", slot: "3-2", cur: `${s.temp.toFixed(1)}°C`, tgt: "--°C", active: Math.abs(s.temp - 22) > 0.5 },
      { name: "加热振荡", slot: "2-2", cur: `${s.heat.toFixed(1)}°C`, tgt: `${Math.round(s.rpm)} rpm`, active: s.rpm > 0 || s.heat > 25 },
      { name: "PCR 模块", slot: "4-1", cur: `${s.pcr.toFixed(1)}°C`, tgt: `循环 ${s.cycle}/2`, active: s.cycle > 0 || s.pcr > 30 },
    ];
    mods.forEach((m, i) => {
      const mx = 504 + i * 164;
      roundRect(c, mx, 80, 154, 100, 8);
      c.fillStyle = bg;
      c.fill();
      c.fillStyle = ink;
      c.font = "500 14px system-ui, 'PingFang SC', sans-serif";
      c.fillText(m.name, mx + 10, 104);
      // Row 1: current reading pill
      roundRect(c, mx + 10, 114, 134, 24, 4);
      c.fillStyle = panelBg;
      c.fill();
      c.fillStyle = subInk;
      c.font = "12px monospace";
      c.fillText(m.slot, mx + 16, 130);
      c.textAlign = "right";
      c.fillText(m.cur, mx + 138, 130);
      c.textAlign = "left";
      // Row 2: target reading pill
      roundRect(c, mx + 10, 144, 134, 24, 4);
      c.fillStyle = m.active ? "rgba(20,132,252,0.16)" : panelBg;
      c.fill();
      c.fillStyle = m.active ? blue : subInk;
      c.fillText(m.slot, mx + 16, 160);
      c.textAlign = "right";
      c.fillText(m.tgt, mx + 138, 160);
      c.textAlign = "left";
    });

    // 3. Bottom Section: KindReminder (left) + RecentTasks (right) (y: 210..568)
    c.fillStyle = ink;
    c.font = "700 18px system-ui, 'PingFang SC', sans-serif";
    c.fillText("温馨提醒", 22, 234);
    c.fillText(running ? "运行中任务" : "最近任务", 416, 234);

    // KindReminder Card
    roundRect(c, 22, 248, 374, 320, 10);
    c.fillStyle = panelBg;
    c.fill();
    const reminders = [
      { title: "灵活八通道移液器", sub: "已校准 · 2026-12-09", ok: true },
      { title: "侧向夹持抓手", sub: "已校准 · 2026-12-09", ok: true },
      { title: "5 位堆栈模块", sub: "已校准 · S-1 ~ S-5", ok: true },
    ];
    reminders.forEach((r, i) => {
      const ry = 264 + i * 96;
      roundRect(c, 38, ry, 342, 82, 8);
      c.fillStyle = cardBg;
      c.fill();
      roundRect(c, 50, ry + 16, 48, 48, 8);
      c.fillStyle = dark ? "#142436" : "#EDF4F6";
      c.fill();
      c.fillStyle = green;
      c.font = "700 18px system-ui, sans-serif";
      c.textAlign = "center";
      c.fillText(["8CH", "GRIP", "STK"][i], 74, ry + 46);
      c.textAlign = "left";
      c.fillStyle = ink;
      c.font = "600 15px system-ui, 'PingFang SC', sans-serif";
      c.fillText(r.title, 110, ry + 35);
      c.fillStyle = subInk;
      c.font = "13px system-ui, 'PingFang SC', sans-serif";
      c.fillText(r.sub, 110, ry + 59);
      pill(296, ry + 26, 72, 28, green, "已校准", 0.16);
    });

    // RecentTasks Card
    roundRect(c, 416, 248, 586, 320, 10);
    c.fillStyle = panelBg;
    c.fill();
    const stepText = done ? "运行完成" : (s.steps[s.index]?.title || "待运行");
    const progress = Math.max(0, Math.min(1, (s.index + s.time / (s.steps[s.index]?.duration || 1)) / Math.max(1, s.steps.length)));
    c.fillStyle = ink;
    c.font = "700 18px system-ui, 'PingFang SC', sans-serif";
    c.fillText("八通道移液与模块联动", 438, 282);
    c.fillStyle = subInk;
    c.font = "14px system-ui, 'PingFang SC', sans-serif";
    c.fillText(stepText, 438, 306, 540);

    // Gradient progress bar
    roundRect(c, 438, 322, 542, 10, 5);
    c.fillStyle = dark ? "#313743" : "#E5ECEF";
    c.fill();
    if (progress > 0) {
      const pw = Math.max(12, 542 * progress);
      roundRect(c, 438, 322, pw, 10, 5);
      const pGrad = c.createLinearGradient(438, 322, 438 + pw, 322);
      pGrad.addColorStop(0, running ? "rgba(20,132,252,0.35)" : "rgba(49,218,159,0.35)");
      pGrad.addColorStop(1, running ? blue : green);
      c.fillStyle = pGrad;
      c.fill();
    }

    // 3 info cols
    const infoCols = [
      ["执行人", "Admin"],
      ["步骤数", `${s.index} / ${s.steps.length}`],
      ["已用时长", `${s.elapsed.toFixed(1)} s`],
    ];
    infoCols.forEach(([k, v], i) => {
      const ix = 438 + i * 182;
      c.fillStyle = mutedInk;
      c.font = "13px system-ui, 'PingFang SC', sans-serif";
      c.fillText(k, ix, 358);
      c.fillStyle = ink;
      c.font = "600 15px monospace";
      c.fillText(v, ix, 380);
    });

    // Divider
    c.fillStyle = border;
    c.fillRect(438, 396, 542, 1);

    // Mini 4x4 deck thumbnail on left + Action button on right
    roundRect(c, 438, 412, 332, 138, 8);
    c.fillStyle = cardBg;
    c.fill();
    const cellW = 70, cellH = 26;
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        const slotKey = `${col + 1}-${4 - row}`;
        const sx = 450 + col * 79;
        const sy = 422 + row * 31;
        const isPlate = s.plate === slotKey;
        const isSpecial = slotKey === "3-2" || slotKey === "2-2" || slotKey === "4-1";
        roundRect(c, sx, sy, cellW, cellH, 4);
        c.fillStyle = isPlate ? "rgba(49,218,159,0.28)" : isSpecial ? "rgba(20,132,252,0.2)" : (dark ? "#18202E" : "#F0F3F5");
        c.fill();
        c.strokeStyle = isPlate ? green : isSpecial ? blue : border;
        c.lineWidth = isPlate ? 1.5 : 1;
        c.stroke();
        c.fillStyle = isPlate ? green : subInk;
        c.font = "600 11px monospace";
        c.textAlign = "center";
        c.fillText(slotKey, sx + cellW / 2, sy + 17);
      }
    }
    c.textAlign = "left";

    // Right CTA buttons
    roundRect(c, 792, 430, 186, 44, 22);
    const btnGrad = c.createLinearGradient(792, 430, 978, 474);
    btnGrad.addColorStop(0, green);
    btnGrad.addColorStop(1, cyan);
    c.fillStyle = btnGrad;
    c.fill();
    c.fillStyle = "#FFFFFF";
    c.font = "600 15px system-ui, 'PingFang SC', sans-serif";
    c.textAlign = "center";
    c.fillText(running ? "进入工作台" : "点击屏幕操控", 885, 457);

    roundRect(c, 792, 488, 186, 44, 22);
    c.fillStyle = cardBg;
    c.fill();
    c.strokeStyle = border;
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = subInk;
    c.fillText("放大聚焦视图 ↗", 885, 515);
    c.textAlign = "left";

    // 4. Bottom Navigation Bar (matches _buildHomeTabsNavigation)
    c.fillStyle = dark ? "#0C1726" : "#F8F9FA";
    c.fillRect(0, 584, W, 72);
    c.fillStyle = border;
    c.fillRect(0, 584, W, 1);

    const tabs = running
      ? [
          { id: "home", label: "首页" },
          { id: "device", label: "设备" },
          { id: "workbench", label: "工作台" },
          { id: "protocol", label: "协议" },
          { id: "record", label: "记录" },
          { id: "settings", label: "设置" },
        ]
      : [
          { id: "home", label: "首页" },
          { id: "device", label: "设备" },
          { id: "protocol", label: "协议" },
          { id: "record", label: "记录" },
          { id: "settings", label: "设置" },
        ];
    const activeTab = ui.activeTab || "home";
    const tabSpan = (W - 140) / tabs.length;
    tabs.forEach((t, i) => {
      const tx = 70 + i * tabSpan + tabSpan / 2;
      const isSelected = t.id === activeTab;
      if (isSelected) {
        roundRect(c, tx - 56, 598, 112, 44, 22);
        const tGrad = c.createLinearGradient(tx - 56, 598, tx + 56, 598);
        tGrad.addColorStop(0, green);
        tGrad.addColorStop(1, cyan);
        c.fillStyle = tGrad;
        c.fill();
      }
      c.fillStyle = isSelected ? "#FFFFFF" : subInk;
      c.font = `${isSelected ? "700" : "500"} 16px system-ui, 'PingFang SC', sans-serif`;
      c.textAlign = "center";
      c.fillText(t.label, tx, 626);
    });
    c.textAlign = "left";

    screen.texture.needsUpdate = true;
  }

  function update(s, ui = {}) {
    // Sync physical cabin LED lighting & UV sterilizer lamp with live client UI toggles
    const lightActive = ui.lightOn !== false;
    const uvActive = Boolean(ui.uvOn);
    interiorLight.intensity = lightActive ? 0.95 : 0.08;
    mats.interiorLedBar.emissiveIntensity = lightActive ? 1.85 : 0.05;
    uvLight.intensity = uvActive ? 3.2 : 0;
    mats.uvLedBar.emissiveIntensity = uvActive ? 2.4 : 0.0;

    const sig = JSON.stringify([
      s.index,
      Math.floor(s.elapsed * 2),
      s.plate,
      Math.round(s.temp * 10),
      Math.round(s.heat * 10),
      Math.round(s.rpm),
      Math.round(s.pcr * 10),
      s.cycle,
      upper.isOpen,
      lower.isOpen,
      Boolean(ui.playing),
      ui.theme || "dark",
      Boolean(ui.hoodOn),
      uvActive,
      lightActive,
      Boolean(ui.muted),
      ui.activeTab || "home",
    ]);
    if (sig === lastSignature) return;
    lastSignature = sig;
    paintClientScreen(s, ui);
  }

  // Seamless obsidian optical bench floor + illuminated coordinate grid + precision halo ring + soft contact shadow
  const floor = new T.Mesh(
    new T.PlaneGeometry(8600, 8600),
    new T.MeshStandardMaterial({
      color: 0x070d16,
      roughness: 0.56,
      metalness: 0.2,
      envMapIntensity: 0.24,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(374, -23, 165);
  floor.receiveShadow = true;
  floor.castShadow = false;
  body.add(floor);

  const benchGrid = new T.Mesh(
    new T.PlaneGeometry(3400, 3400),
    new T.MeshBasicMaterial({
      map: mats.textures.benchGridTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  benchGrid.rotation.x = -Math.PI / 2;
  benchGrid.position.set(374, -22.2, 165);
  benchGrid.castShadow = false;
  body.add(benchGrid);

  if (mats.textures.stageHaloTex) {
    const stageHalo = new T.Mesh(
      new T.PlaneGeometry(1780, 1780),
      new T.MeshBasicMaterial({
        map: mats.textures.stageHaloTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.95,
      }),
    );
    stageHalo.rotation.x = -Math.PI / 2;
    stageHalo.position.set(
      openPrepCabinet.left + openPrepCabinet.width / 2,
      -22.0,
      openPrepCabinet.rear + openPrepCabinet.depth / 2 + 12,
    );
    stageHalo.castShadow = false;
    body.add(stageHalo);
  }

  const contactShadow = new T.Mesh(
    new T.PlaneGeometry(openPrepCabinet.width * 1.42, openPrepCabinet.depth * 1.48),
    new T.MeshBasicMaterial({
      map: mats.textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 1.0,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(
    openPrepCabinet.left + openPrepCabinet.width / 2,
    -21.8,
    openPrepCabinet.rear + openPrepCabinet.depth / 2 + 12,
  );
  contactShadow.castShadow = false;
  body.add(contactShadow);

  return {
    body,
    update,
    toggleDoor,
    advanceDoor,
    doorAnchors: { upper: upperDotAnchor, lower: lowerDotAnchor, screen: screenDotAnchor },
    screenTargets: [screen.mesh, screenBezel],
    screenPose: { center: [909, 439, 594], width: 286, height: 183 },
    get lowerOpen() { return lower.fullyOpen; },
    get lowerTargetOpen() { return lower.isOpen; },
    get upperOpen() { return upper.isOpen; },
    get doorOpen() { return upper.isOpen || lower.isOpen; },
  };
}
