const $ = (id) => document.getElementById(id),
  model = DeckModel;
const config = Array.from({ length: 8 }, (_, i) => ({
  enabled: i < 4,
  sourceWell: (i < 4 ? "ABDG"[i] : "ABCDEFGH"[i]) + "1",
  destWell: "ABCDEFGH"[i] + "2",
  bottomClearance: i < 4 ? [2, 5, 3, 6][i] : 2,
  volume: 20 + i * 2,
}));
const draftKey = 'openprep.simulator.channels.v1';
function validDraft(rows) {
  return Array.isArray(rows) && rows.length === config.length && rows.every(row => row &&
    typeof row.enabled === 'boolean' && Object.hasOwn(DEVICE.defs.reaction.wells, row.sourceWell) &&
    Object.hasOwn(DEVICE.defs.reaction.wells, row.destWell) && Number.isFinite(row.volume) &&
    row.volume >= 1 && row.volume <= 100 && Number.isFinite(row.bottomClearance) && row.bottomClearance >= 0);
}
try {
  const raw = localStorage.getItem(draftKey);
  if (raw) {
    const saved = JSON.parse(raw);
    if (!validDraft(saved)) throw Error();
    model.make(saved);
    config.splice(0, config.length, ...saved);
    $('draftStatus').textContent = '已恢复本浏览器保存的通道配置。';
  }
} catch {
  $('draftStatus').textContent = '无法读取本地配置，已载入默认值。';
}
let stepWindowKey = '';
let state = model.make(config),
  playing = false,
  previous = 0,
  stamp = "",
  configError = "",
  scene;
function pick(key) {
  if (key === "grip") return;
  $("slot").value = key;
  report();
  if (typeof openDrawer === "function") openDrawer("stack", "板位与堆叠");
}
const deckGroup = document.createElement("optgroup");
deckGroup.label = "台面板位 (1-1 ~ 4-4)";
for (const key of Object.keys(DEVICE.slots))
  deckGroup.append(new Option(key, key));
$("slot").append(deckGroup);
if (DEVICE.stacks) {
  const stackGroup = document.createElement("optgroup");
  stackGroup.label = "堆栈位 (S-1 ~ S-5)";
  for (const [key, bay] of Object.entries(DEVICE.stacks))
    stackGroup.append(new Option(`${key.toUpperCase()} (${bay.type})`, key));
  $("slot").append(stackGroup);
}
$("slot").value = model.stations.reaction;
$("slot").onchange = report;
for (const [i, c] of config.entries()) {
  const row = document.createElement("tr");
  $("rows").append(row);
  const letter = "ABCDEFGH"[i];
  row.innerHTML = `<td>CH ${i + 1}</td><td><input type="checkbox" aria-label="启用 CH ${i + 1}" checked></td>`;
  const enabled = row.querySelector("input");
  enabled.checked = c.enabled;
  enabled.onchange = () => {
    c.enabled = enabled.checked;
    configure();
  };
  for (const field of ["sourceWell", "destWell"]) {
    const cell = row.insertCell(),
      sel = document.createElement("select");
    sel.ariaLabel = `CH ${i + 1} ${field === "sourceWell" ? "源孔" : "目的孔"}`;
    cell.append(sel);
    for (const well of Object.keys(DEVICE.defs.reaction.wells))
      sel.add(new Option(well, well));
    sel.value = c[field];
    sel.onchange = () => {
      c[field] = sel.value;
      configure();
    };
  }
  const vol = document.createElement("input");
  vol.type = "number";
  vol.min = 1;
  vol.max = 100;
  vol.value = c.volume;
  vol.ariaLabel = `CH ${i + 1} 转移体积`;
  row.insertCell().append(vol);
  vol.oninput = () => {
    c.volume = vol.valueAsNumber;
    configure();
  };
  const depth = document.createElement("input");
  depth.type = "number";
  depth.min = 0;
  depth.step = "0.1";
  depth.value = c.bottomClearance;
  depth.ariaLabel = `CH ${i + 1} 针尖离底高度`;
  row.insertCell().append(depth);
  depth.oninput = () => {
    c.bottomClearance = depth.valueAsNumber;
    configure();
  };
  for (let j = 0; j < 4; j++) row.insertCell();
}
function configure() {
  try {
    state = model.make(config);
    configError = "";
    try {
      if (validDraft(config)) {
        localStorage.setItem(draftKey, JSON.stringify(config));
        $('draftStatus').textContent = '通道配置已保存在本浏览器。';
      } else $('draftStatus').textContent = '请检查各通道参数，当前编辑尚未保存。';
    } catch {
      $('draftStatus').textContent = '当前浏览器无法保存配置，本次编辑仍可使用。';
    }
    stamp = "";
    report();
  } catch (e) {
    configError = e.message;
    $('draftStatus').textContent = '请检查通道参数，当前编辑尚未保存。';
    $('runState').textContent = '配置待修正';
    $('runState').dataset.state = 'error';
    if ($('hudTickerText')) $('hudTickerText').textContent = configError;
    $('stepWindow').replaceChildren();
    stepWindowKey = '';
    $('exportRun').disabled = true;
    $("phase").textContent = configError;
    $("play").disabled = $("step").disabled = true;
  }
}
function report() {
  const s = state,
    k = $("slot").value;
  renderSlotStack($("stackLegend"), k, s, model);
  scene?.inspectSlot(k);
  if ($("stackDialog").open) updateExpandedLayers(k);
  const lidLabel = s.lid === 1 ? "开盖" : s.lid === 0 ? "闭盖" : "盖体移动";
  const tempActive = Math.abs(s.temp - 22) > 0.5;
  const heatActive = Math.abs(s.heat - 22) > 0.5 || s.rpm > 0;
  const pcrActive = Math.abs(s.pcr - 22) > 0.5 || s.cycle > 0 || s.lid === 0;
  $("modules").innerHTML = `
    <div class="mod-telemetry-card${tempActive ? " is-active" : ""}">
      <div class="mod-card-head">
        <span class="mod-slot-tag">3-2</span>
        <span class="mod-name">温控 · 源板</span>
        <span class="mod-status-dot"></span>
      </div>
      <div class="mod-card-metrics">
        <b>${s.temp.toFixed(1)} <small>°C</small></b>
      </div>
    </div>
    <div class="mod-telemetry-card${heatActive ? " is-active" : ""}">
      <div class="mod-card-head">
        <span class="mod-slot-tag">2-2</span>
        <span class="mod-name">加热振荡</span>
        <span class="mod-status-dot"></span>
      </div>
      <div class="mod-card-metrics">
        <b>${s.heat.toFixed(1)} <small>°C</small></b>
        <b>${Math.round(s.rpm)} <small>rpm</small></b>
      </div>
    </div>
    <div class="mod-telemetry-card${pcrActive ? " is-active" : ""}">
      <div class="mod-card-head">
        <span class="mod-slot-tag">4-1</span>
        <span class="mod-name">PCR · ${lidLabel}</span>
        <span class="mod-status-dot"></span>
      </div>
      <div class="mod-card-metrics">
        <b>${s.pcr.toFixed(1)} <small>°C</small></b>
        <b>${s.cycle}/2 <small>CYC</small></b>
      </div>
    </div>
  `;
  const done = s.index === s.steps.length;
  const runStateKey = configError ? 'error' : done ? 'done' : playing ? 'running' : s.elapsed ? 'paused' : 'idle';
  $('runState').textContent = configError ? '配置待修正' : done ? '仿真完成' : playing ? '运行中' : s.elapsed ? '已暂停' : '待运行';
  $('runState').dataset.state = runStateKey;
  $('play').classList.toggle('is-playing', playing);
  $('exportRun').disabled = !!configError || !s.elapsed;
  const first = Math.max(0, Math.min(s.index - 1, s.steps.length - 4));
  const windowSteps = s.steps.slice(first, first + 4);
  const windowKey = JSON.stringify([s.index, windowSteps.map(step => step.title)]);
  if (!configError && stepWindowKey !== windowKey) {
    stepWindowKey = windowKey;
    $('stepWindow').replaceChildren(...windowSteps.map((step, offset) => {
      const index = first + offset;
      const li = document.createElement('li');
      li.value = index + 1;
      if (index === s.index) li.setAttribute('aria-current', 'step');
      li.textContent = step.title;
      return li;
    }));
  }
  $("play").disabled = $("step").disabled = done || Boolean(configError);
  const playLabel = playing ? "暂停" : s.elapsed ? "继续" : "开始";
  const playIcon = playing
    ? '<svg class="dock-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3.5" y="3" width="3.2" height="10" rx="1"/><rect x="9.3" y="3" width="3.2" height="10" rx="1"/></svg>'
    : '<svg class="dock-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.5 3.1v9.8a.6.6 0 0 0 .92.51l7.9-4.9a.6.6 0 0 0 0-1.02l-7.9-4.9a.6.6 0 0 0-.92.51Z"/></svg>';
  if ($("play").dataset.mode !== playLabel) {
    $("play").dataset.mode = playLabel;
    $("play").innerHTML = `${playIcon}<span>${playLabel}</span>`;
    $("play").setAttribute("aria-label", `${playLabel}仿真`);
  }
  const progressRatio = Math.min(1, Math.max(0, (s.index + s.time / (s.steps[s.index]?.duration || 1)) / s.steps.length));
  $("progress").value = progressRatio;
  if ($("hudProgressPct")) $("hudProgressPct").textContent = `${Math.round(progressRatio * 100)}%`;
  $("pitch").textContent =
    "相邻针距（mm）　" +
    s.lanes
      .slice(1)
      .map((v, i) => (v - s.lanes[i]).toFixed(1))
      .join(" ／ ");
  $("clock").textContent = s.elapsed.toFixed(1) + " s";
  const plateStatus = s.plate === "grip" ? "在抓手上" : "位于 " + model.formatLoc(s.plate);
  const scanBadge = s.scanning
    ? "　 ·　扫码中…"
    : s.scannedBarcode
      ? `　 ·　条码 ${s.scannedBarcode}`
      : "";
  const phaseText =
    (done
      ? "运行完成"
      : `${s.index + 1} / ${s.steps.length}　${s.steps[s.index].title}`) +
    `　 ·　P01 ${plateStatus}${scanBadge}`;
  $("phase").textContent = configError || phaseText;
  const hudTickerText = $("hudTickerText");
  if (hudTickerText) {
    hudTickerText.textContent = configError
      ? configError
      : done
        ? `完成 · ${s.steps.length}/${s.steps.length}`
        : `${String(s.index + 1).padStart(2, "0")}/${s.steps.length} · ${s.steps[s.index].title}`;
  }
  const hudTicker = $("hudTicker");
  if (hudTicker) hudTicker.dataset.state = runStateKey;
  if ($("hudTemp")) {
    $("hudTemp").innerHTML = `${s.temp.toFixed(1)} <small>°C</small>`;
    $("teleTempCard")?.classList.toggle("is-active", tempActive);
  }
  if ($("hudHeat")) {
    $("hudHeat").innerHTML = `${s.heat.toFixed(1)} <small>°C</small> · ${Math.round(s.rpm)} <small>rpm</small>`;
    $("teleHeatCard")?.classList.toggle("is-active", heatActive);
  }
  if ($("hudPcr")) {
    $("hudPcr").innerHTML = `${s.pcr.toFixed(1)} <small>°C</small> · ${s.cycle}/2`;
    $("telePcrCard")?.classList.toggle("is-active", pcrActive);
  }
  if ($("hudPlate")) {
    $("hudPlate").textContent = s.plate === "grip" ? "抓手搬运中" : model.formatLoc(s.plate);
  }
  if ($("hudChannels")) {
    const activeCh = s.channels.filter((c) => c.enabled).length;
    $("hudChannels").textContent = `${activeCh} / ${s.channels.length} CH`;
  }
  const key = JSON.stringify([s.channels, playing || s.elapsed > 0]);
  if (key !== stamp) {
    stamp = key;
    for (const [i, c] of s.channels.entries()) {
      const row = $("rows").children[i];
      row
        .querySelectorAll("input,select")
        .forEach((e) => (e.disabled = playing || s.elapsed > 0));
      [c.src, c.liquid, c.dst, c.tip ? "挂载" : "空"].forEach(
        (v, j) => (row.cells[6 + j].textContent = v),
      );
    }
  }
}
$("play").onclick = () => {
  playing = !playing;
  previous = 0;
  report();
};
$("step").onclick = () => {
  playing = false;
  const a = state.steps[state.index];
  model.advance(state, a.duration - state.time);
  report();
};
$("reset").onclick = () => {
  playing = false;
  previous = 0;
  configure();
};
$("iso").onclick = () => scene?.view(false);
$("top").onclick = () => scene?.view(true);

function getClientContext() {
  return {
    playing,
    doorOpen: Boolean(scene?.doorOpen),
    lowerOpen: Boolean(scene?.lowerOpen),
    speed: Number($("speed").value),
  };
}

const robotClient = createRobotClientUI($("scene"), {
  getContext: getClientContext,
  getState: () => state,
  onExit: () => scene?.exitScreen(),
  togglePlay: () => {
    if ($("play").disabled) return false;
    $("play").click();
    return true;
  },
  stepOnce: () => {
    if ($("step").disabled) return false;
    $("step").click();
    return true;
  },
  resetRun: () => {
    $("reset").click();
    return state;
  },
  toggleUpperDoor: () => scene?.toggleDoor("upper"),
  toggleLowerDoor: () => {
    if (!scene?.drawersOut()) scene?.toggleDoor("lower");
  },
  setSpeed: (val) => {
    $("speed").value = String(val);
  },
  exportRun: () => {
    if ($("exportRun").disabled) return false;
    $("exportRun").click();
    return true;
  },
});

const doorHotspots = {
  upper: (() => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "upperDoorHotspot";
    btn.className = "door-hotspot";
    btn.hidden = true;
    btn.innerHTML = `<span class="door-dot-ring"></span><span class="door-dot-core"></span><span class="door-dot-tip">打开上门 ↑</span>`;
    btn.onclick = () => scene?.toggleDoor("upper");
    $("scene").append(btn);
    return btn;
  })(),
  lower: (() => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "lowerDoorHotspot";
    btn.className = "door-hotspot";
    btn.hidden = true;
    btn.innerHTML = `<span class="door-dot-ring"></span><span class="door-dot-core"></span><span class="door-dot-tip">下翻开门 ↓</span>`;
    btn.onclick = () => {
      if (!scene?.drawersOut()) scene?.toggleDoor("lower");
    };
    $("scene").append(btn);
    return btn;
  })(),
  screen: (() => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "screenHotspot";
    btn.className = "door-hotspot screen-hotspot";
    btn.hidden = true;
    btn.innerHTML = `<span class="door-dot-ring"></span><span class="door-dot-core"></span><span class="door-dot-tip">点击操控终端 ↗</span>`;
    btn.onclick = () => scene?.focusScreen();
    $("scene").append(btn);
    return btn;
  })(),
};

const laneHotspots = new Map();
function getLaneHotspot(id) {
  if (!laneHotspots.has(id)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "door-hotspot lane-hotspot";
    btn.hidden = true;
    btn.innerHTML = `<span class="door-dot-ring"></span><span class="door-dot-core"></span><span class="door-dot-tip">拉出 Lane ${id}</span>`;
    btn.onclick = () => scene?.toggleLane(id);
    $("scene").append(btn);
    laneHotspots.set(id, btn);
  }
  return laneHotspots.get(id);
}

function updateDoorHotspots(doors) {
  if (!doors) return;
  const blocked = Boolean(scene?.drawersOut());
  for (const [which, btn] of Object.entries(doorHotspots)) {
    const info = doors[which];
    if (!info || !info.visible) {
      btn.hidden = true;
      continue;
    }
    btn.hidden = false;
    btn.style.transform = `translate3d(${info.x}px, ${info.y}px, 0)`;
    const isBlocked = which === "lower" && blocked;
    btn.disabled = isBlocked;
    btn.classList.toggle("is-open", Boolean(info.open));
    const tip = which === "screen"
      ? "点击操控终端 ↗"
      : isBlocked
        ? "请先推回 Lane"
        : which === "upper"
          ? info.open ? "关闭上门 ↓" : "打开上门 ↑"
          : info.open ? "收起下门 ↑" : "下翻开门 ↓";
    btn.querySelector(".door-dot-tip").textContent = tip;
    btn.setAttribute("aria-label", tip);
  }
  const laneMap = doors.lanes || {};
  for (const [id, info] of Object.entries(laneMap)) {
    const btn = getLaneHotspot(id);
    if (!info || !info.visible) {
      btn.hidden = true;
      continue;
    }
    btn.hidden = false;
    btn.style.transform = `translate3d(${info.x}px, ${info.y}px, 0)`;
    btn.classList.toggle("is-open", Boolean(info.open));
    const tip = info.open ? `推回 Lane ${id} ↑` : `拉出 Lane ${id} ↓`;
    btn.querySelector(".door-dot-tip").textContent = tip;
    btn.setAttribute("aria-label", tip);
  }
  for (const [id, btn] of laneHotspots) {
    if (!Object.hasOwn(laneMap, id)) btn.hidden = true;
  }
}

function handleScreenFocus(phase, tf) {
  if (phase === "transform") {
    if (tf) {
      robotClient.setScreenTransform(tf);
      updateDoorHotspots(tf.doors);
    }
    return;
  }
  if (phase === "entering") {
    if (typeof closeDrawer === "function") closeDrawer();
    updateDoorHotspots({ upper: { visible: false }, lower: { visible: false }, screen: { visible: false } });
    $("scene").classList.add("is-screen-transitioning");
    if (typeof indicateView === "function") indicateView("screenView");
  } else if (phase === "focused") {
    $("scene").classList.remove("is-screen-transitioning");
    $("scene").classList.add("is-screen-focused");
    if (tf) {
      robotClient.setScreenTransform(tf);
      updateDoorHotspots(tf.doors);
    }
    robotClient.setOpen(true);
    if (typeof indicateView === "function") indicateView("screenView");
  } else if (phase === "exiting") {
    $("scene").classList.remove("is-screen-focused");
    $("scene").classList.add("is-screen-transitioning");
    robotClient.setOpen(false);
  } else if (phase === "idle") {
    $("scene").classList.remove("is-screen-focused", "is-screen-transitioning");
    robotClient.setOpen(false);
    if (typeof indicateView === "function" && $("viewName").textContent === "设备屏幕") {
      indicateView(lastNonScreenViewId || "machineView");
    }
  }
}

try {
  scene = createDeckScene($("scene"), pick, handleScreenFocus);
} catch (e) {
  const fallback = document.createElement("div");
  fallback.className = "scene-fallback";
  fallback.setAttribute("role", "alert");
  fallback.textContent = "三维视图需要支持 WebGL 2 的浏览器。";
  $("scene").prepend(fallback);
  console.error(e);
}
let last = 0;
function frame(t) {
  if (playing) {
    if (previous)
      model.advance(
        state,
        Math.min(0.15, (t - previous) / 1000) * Number($("speed").value),
      );
    if (state.index === state.steps.length) playing = false;
    if (t - last > 90 || !playing) {
      report();
      last = t;
    }
  }
  previous = t;
  scene?.update(state, robotClient.getSnapshot());
  robotClient.render(state, getClientContext());
  syncLaneControls();
  requestAnimationFrame(frame);
}
report();
requestAnimationFrame(frame);

for (const [id, mode] of [
  ["flexView", "flex"],
  ["gripView", "grip"],
  ["follow", "auto"],
])
  $(id).onclick = () => scene?.focus(mode);

// Open the normal simulation at the release phase for visual review.
if (location.hash === "#discard") {
  const release = state.steps.findIndex(
    (action) => action.title === "弃头 · 推离吸头",
  );
  while (state.index < release)
    model.advance(state, state.steps[state.index].duration);
  scene?.focus("flex");
  report();
}

if (["#gripper", "#grip-hold", "#scan"].includes(location.hash)) {
  const approach = state.steps.findIndex((action) =>
    location.hash === "#scan"
      ? action.title.startsWith("抓手扫码 · 横向扫读")
      : action.title.startsWith(location.hash === "#grip-hold" ? "抓手 XY · 搬运至" : "抓手 Z · 下降至夹持面"),
  );
  while (state.index < approach)
    model.advance(state, state.steps[state.index].duration);
  if (location.hash === "#scan") {
    model.advance(state, 0.35);
    scene?.viewStacks();
  } else {
    scene?.focus("grip");
  }
  report();
}

$("bankView").onclick = () => scene?.focus("flex", true);
if (["#pipette", "#channels", "#front-aspirate"].includes(location.hash)) {
  const aspirate = state.steps.findIndex(action => action.title.startsWith("吸液 · CH"));
  while (state.index < aspirate) model.advance(state, state.steps[state.index].duration);
  if (location.hash === "#front-aspirate") scene?.viewMachine();
  else scene?.focus("flex", location.hash === "#channels");
  report();
}

if (location.hash === "#pickup") {
  const opening = state.steps.findIndex(
    (action) =>
      action.title.startsWith("取头") && action.title.includes("到达孔口"),
  );
  while (state.index < opening)
    model.advance(state, state.steps[state.index].duration);
  scene?.focus("flex");
  report();
}

$("carrierView").onclick = () => scene?.viewCarriers();
if (location.hash === "#carriers") scene?.viewCarriers();

$("machineView").onclick = () => scene?.viewMachine();
$("modulesView").onclick = () => scene?.viewModules();
if (location.hash === "#modules") scene?.viewModules();
if (location.hash === "#deck") scene?.view(false);

if (location.hash === "#front-aspirate") scene?.toggleDoor("upper");

function syncLaneControls() {
  if (!scene) return;
  const out = scene.drawersOut();
  if (out && playing) { playing = false; report(); }
  $('play').disabled = $('step').disabled = out || !!configError || state.index === state.steps.length;
}

$("stackView").onclick = () => scene?.viewStacks();
if (location.hash === "#stacks") scene?.viewStacks();
$("pcrView").onclick = () => scene?.viewPcr();
if (location.hash === "#pcr") scene?.viewPcr();
$("screenView").onclick = () => scene?.focusScreen();

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && (robotClient.open || scene?.screenFocused)) {
    scene?.exitScreen();
  }
});

const viewMenu = document.querySelector('.view-menu');
let lastNonScreenViewId = 'machineView';
function indicateView(id) {
  if (id !== 'screenView') lastNonScreenViewId = id;
  for (const button of viewMenu.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.id === id));
  }
  $('viewName').textContent = $(id).textContent;
}
const initialViews = {
  '#deck': 'iso', '#modules': 'modulesView', '#pcr': 'pcrView', '#carriers': 'carrierView', '#stacks': 'stackView',
  '#channels': 'bankView', '#gripper': 'gripView', '#grip-hold': 'gripView',
  '#pipette': 'flexView', '#pickup': 'flexView', '#discard': 'flexView', '#screen': 'screenView',
};
indicateView(initialViews[location.hash] || 'machineView');
viewMenu.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button) {
    indicateView(button.id);
    viewMenu.open = false;
    viewMenu.querySelector('summary').focus();
  }
});
const headerPopovers = [...document.querySelectorAll('.hdr-pop')];
for (const pop of headerPopovers) {
  pop.addEventListener('toggle', () => {
    if (!pop.open) return;
    for (const other of headerPopovers) {
      if (other !== pop) other.open = false;
    }
  });
}
document.addEventListener('click', event => {
  for (const pop of headerPopovers) {
    if (pop.open && !pop.contains(event.target)) pop.open = false;
  }
});
const sideDrawer = $('sideDrawer');
const drawerBackdrop = $('drawerBackdrop');
const drawerTitle = $('drawerTitle');
const drawerPanes = [...document.querySelectorAll('.drawer-pane')];
const dockTabs = [...document.querySelectorAll('.dock-tab[data-open-drawer]')];
let drawerOpen = false;
let activeDrawerName = '';

function syncDockTabs() {
  for (const tab of dockTabs) {
    const active = drawerOpen && tab.dataset.openDrawer === activeDrawerName;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-pressed', String(active));
  }
}

function openDrawer(name, title, { toggle = false } = {}) {
  if (toggle && drawerOpen && activeDrawerName === name) {
    closeDrawer();
    return;
  }
  for (const pop of headerPopovers) pop.open = false;
  for (const pane of drawerPanes) {
    pane.hidden = pane.dataset.drawer !== name;
  }
  drawerTitle.textContent = title || '面板';
  sideDrawer.classList.toggle('is-wide', name === 'channels' || name === 'refs');
  activeDrawerName = name;
  drawerOpen = true;
  syncDockTabs();
  sideDrawer.hidden = false;
  drawerBackdrop.hidden = false;
  requestAnimationFrame(() => {
    sideDrawer.classList.add('is-open');
    drawerBackdrop.classList.add('is-open');
  });
}

function closeDrawer() {
  if (!drawerOpen) return;
  drawerOpen = false;
  activeDrawerName = '';
  syncDockTabs();
  sideDrawer.classList.remove('is-open');
  drawerBackdrop.classList.remove('is-open');
  setTimeout(() => {
    if (!drawerOpen) {
      sideDrawer.hidden = true;
      drawerBackdrop.hidden = true;
    }
  }, 240);
}

$('closeDrawer').onclick = closeDrawer;
drawerBackdrop.onclick = closeDrawer;
for (const btn of document.querySelectorAll('[data-open-drawer]')) {
  const isToggleBtn = btn.classList.contains('dock-tab') || btn.id === 'hudTicker';
  btn.onclick = () => openDrawer(btn.dataset.openDrawer, btn.dataset.drawerTitle, { toggle: isToggleBtn });
}
const toggleTelemetryBtn = $('toggleTelemetry');
const stageTelemetry = $('stageTelemetry');
if (toggleTelemetryBtn && stageTelemetry) {
  toggleTelemetryBtn.onclick = () => {
    const collapsed = stageTelemetry.classList.toggle('is-collapsed');
    toggleTelemetryBtn.setAttribute('aria-expanded', String(!collapsed));
  };
}
if (location.hash === "#screen") scene?.focusScreen();

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    for (const pop of headerPopovers) pop.open = false;
    if (drawerOpen) closeDrawer();
  }
});
viewMenu.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    viewMenu.open = false;
    viewMenu.querySelector('summary').focus();
  }
});

$('exportRun').onclick = () => {
  const record = {
    format: 'openprep-offline-run/1', exportedAt: new Date().toISOString(),
    protocol: '八通道移液与模块联动', status: $('runState').textContent,
    elapsedSeconds: state.elapsed, channels: config,
    completedSteps: state.steps.slice(0, state.index).map(({ title, duration }, i) => ({ number: i + 1, title, simulatedSeconds: duration })),
    currentStep: state.steps[state.index]?.title ?? null, secondsIntoStep: state.time,
    channelResults: state.channels, plateLocation: state.plate,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = `OpenPrep-${record.exportedAt.replace(/[:.]/g, '-')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const stackDialog = $('stackDialog');
$('openStack').disabled = !scene;
$('openStack').onclick = () => {
  const key = $('slot').value;
  $('stackTitle').textContent = model.isStack(key)
    ? `堆栈 ${key.toUpperCase()} (${DEVICE.stacks[key].type}) · 层位详情`
    : `板位 ${key} · 堆叠详情`;
  updateExpandedLayers(key);
  stackDialog.showModal();
  scene.setExpanded(true);
  if (!$("stackSpacing").hidden) {
    changeGap(0);
    animateGap(100);
  }
};
$('closeStack').onclick = () => stackDialog.close();
stackDialog.addEventListener('close', () => {
  cancelAnimationFrame(gapFrame);
  scene?.setExpanded(false);
});
stackDialog.addEventListener('click', event => {
  if (event.target !== stackDialog) return;
  const rect = stackDialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) stackDialog.close();
});

function updateExpandedLayers(key) {
  const legend = $('expandedLegend');
  renderSlotStack(legend, key, state, model);
  if (model.isStack(key)) {
    const hasStatic = Object.values(DEVICE.stacks[key].labwares || {}).some(Boolean);
    const hasDyn = model.parseStackLoc(state.plate)?.bay === key;
    $('stackSpacing').hidden = !(hasStatic || hasDyn);
  } else {
    $('stackSpacing').hidden = legend.childElementCount < 2;
  }
}
function changeGap(percent) {
  $('layerGap').value = percent;
  $('gapValue').value = `${percent}%`;
  $('layerGap').setAttribute('aria-valuetext', `${percent}%`);
  scene.setSeparation(percent / 100);
}
let gapFrame = 0;
function animateGap(target) {
  cancelAnimationFrame(gapFrame);
  const start = $('layerGap').valueAsNumber;
  if (start === target || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    changeGap(target);
    return;
  }
  const duration = 720 * Math.sqrt(Math.abs(target - start) / 100);
  let elapsed = 0;
  let previousFrame;
  function tick(now) {
    elapsed += Math.min(65, now - (previousFrame ?? now));
    previousFrame = now;
    const t = Math.min(1, elapsed / duration);
    const eased = t * t * (3 - 2 * t);
    changeGap(Math.round(start + (target - start) * eased));
    if (t < 1) gapFrame = requestAnimationFrame(tick);
  }
  gapFrame = requestAnimationFrame(tick);
}
$('layerGap').onpointerdown = () => cancelAnimationFrame(gapFrame);
$('layerGap').oninput = event => {
  cancelAnimationFrame(gapFrame);
  changeGap(event.target.valueAsNumber);
};
$('seatLayers').onclick = () => animateGap(0);
$('liftLayers').onclick = () => animateGap(100);

let toastTimer = 0;
function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

const labwareWorkspace = $('labwareWorkspace');
const stationMain = $('station');
const modeLinks = Array.from(document.querySelectorAll('.hdr-mode-nav a'));
let labwareLib = null;

function ensureLabwareLibrary() {
  if (!labwareLib && labwareWorkspace && typeof createLabwareLibrary === 'function') {
    labwareLib = createLabwareLibrary(labwareWorkspace, {
      onRouteChange: (nextHash) => {
        if (location.hash !== nextHash) history.pushState(null, '', nextHash);
        updateModeHighlight(nextHash);
      },
      onToast: showToast,
    });
  }
  return labwareLib;
}

function updateModeHighlight(hash) {
  const isLabware = hash === '#labware-library' || hash.startsWith('#labware/');
  for (const link of modeLinks) {
    const active = (isLabware && link.dataset.nav === 'labware') || (!isLabware && link.dataset.nav === 'station');
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function syncWorkspaceRoute() {
  const hash = location.hash || '';
  updateModeHighlight(hash);
  if (hash === '#labware-library' || hash.startsWith('#labware/')) {
    if (stackDialog.open) stackDialog.close();
    closeDrawer();
    for (const pop of headerPopovers) pop.open = false;
    if (playing) { playing = false; report(); }
    scene?.exitScreen?.(true);
    robotClient.setOpen(false);
    document.body.classList.add('is-labware-mode');
    stationMain.hidden = true;
    scene?.setPaused(true);
    const lib = ensureLabwareLibrary();
    lib?.setVisible(true);
    if (hash.startsWith('#labware/')) {
      let ln = '';
      try {
        ln = decodeURIComponent(hash.slice('#labware/'.length));
      } catch {
        ln = '';
      }
      if (ln && lib?.hasLabware(ln)) lib.openDetail(ln);
      else lib?.openList();
    } else {
      lib?.openList();
    }
    labwareWorkspace.scrollTop = 0;
  } else {
    document.body.classList.remove('is-labware-mode');
    labwareLib?.setVisible(false);
    stationMain.hidden = false;
    scene?.setPaused(false);
  }
}

window.addEventListener('hashchange', syncWorkspaceRoute);
document.addEventListener('click', (e) => {
  const link = e.target.closest('a.stack-detail-link');
  if (link) {
    if (stackDialog.open) stackDialog.close();
    closeDrawer();
    for (const pop of headerPopovers) pop.open = false;
  }
});
syncWorkspaceRoute();
