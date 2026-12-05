const $ = (id) => document.getElementById(id),
  model = DeckModel;
const config = Array.from({ length: 8 }, (_, i) => ({
  enabled: i < 4,
  sourceWell: (i < 4 ? "ABDG"[i] : "ABCDEFGH"[i]) + "1",
  destWell: "ABCDEFGH"[i] + "2",
  bottomClearance: i < 4 ? [2, 5, 3, 6][i] : 2,
  volume: 20 + i * 2,
}));
const draftKey = 'prepall.simulator.channels.v1';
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
}
for (const key of Object.keys(DEVICE.slots))
  $("slot").add(new Option(key, key));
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
  $("modules").innerHTML =
    `<div>3-2　温控 · 源板<b>${s.temp.toFixed(1)} °C</b></div><div>2-2　加热振荡<b>${s.heat.toFixed(1)} °C　${Math.round(s.rpm)} rpm</b></div><div>4-1　PCR · ${s.lid === 1 ? "开盖" : s.lid === 0 ? "闭盖" : "盖体移动"}<b>${s.pcr.toFixed(1)} °C　${s.cycle}/2</b></div>`;
  const done = s.index === s.steps.length;
  $('runState').textContent = configError ? '配置待修正' : done ? '仿真完成' : playing ? '运行中' : s.elapsed ? '已暂停' : '待运行';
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
  $("play").textContent = playing
    ? "Ⅱ 暂停"
    : s.elapsed
      ? "▶ 继续"
      : "▶ 开始";
  $("progress").value =
    (s.index + s.time / (s.steps[s.index]?.duration || 1)) / s.steps.length;
  $("pitch").textContent =
    "相邻针距（mm）　" +
    s.lanes
      .slice(1)
      .map((v, i) => (v - s.lanes[i]).toFixed(1))
      .join(" ／ ");
  $("clock").textContent = s.elapsed.toFixed(1) + " s";
  $("phase").textContent =
    (done
      ? "运行完成"
      : `${s.index + 1} / ${s.steps.length}　${s.steps[s.index].title}`) +
    `　 ·　P01 ${s.plate === "grip" ? "在抓手上" : "位于 " + s.plate}`;
  if (configError) $("phase").textContent = configError;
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
try {
  scene = createDeckScene($("scene"), pick);
} catch (e) {
  $("scene").textContent = "三维视图需要支持 WebGL 2 的浏览器。";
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
  scene?.update(state);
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

if (["#gripper", "#grip-hold"].includes(location.hash)) {
  const approach = state.steps.findIndex((action) =>
    action.title.startsWith(location.hash === "#grip-hold" ? "抓手 XY · 搬运至" : "抓手 Z · 下降至夹持面"),
  );
  while (state.index < approach)
    model.advance(state, state.steps[state.index].duration);
  scene?.focus("grip");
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

function bindDoor(id, which, openLabel, closeLabel) {
  const button = $(id);
  button.disabled = !scene;
  button.onclick = () => {
    button.textContent = scene.toggleDoor(which) ? closeLabel : openLabel;
  };
}
bindDoor("doorToggle", "upper", "打开上门 ↑", "关闭上门 ↓");
bindDoor("lowerDoorToggle", "lower", "下翻开门 ↓", "收起下门 ↑");
if (location.hash === "#front-aspirate") $("doorToggle").click();

const laneButtons = new Map();
for (const id of scene?.drawers.keys() || []) {
  const button = document.createElement('button');
  button.onclick = () => scene.toggleLane(id);
  $('laneControls').append(button);
  laneButtons.set(id, button);
}
function syncLaneControls() {
  if (!scene) return;
  $('laneControls').hidden = !scene.lowerOpen;
  const out = scene.drawersOut();
  $('lowerDoorToggle').disabled = out;
  $('lowerDoorToggle').title = out ? '请先推回所有 Lane' : '';
  if (out && playing) { playing = false; report(); }
  $('play').disabled = $('step').disabled = out || !!configError || state.index === state.steps.length;
  for (const [id, button] of laneButtons) {
    const text = `${scene.drawers.get(id).target ? '推回' : '拉出'} Lane ${id}`;
    if (button.textContent !== text) button.textContent = text;
  }
}

$("pcrView").onclick = () => scene?.viewPcr();
if (location.hash === "#pcr") scene?.viewPcr();

const viewMenu = document.querySelector('.view-menu');
function indicateView(id) {
  for (const button of viewMenu.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.id === id));
  }
  $('viewName').textContent = $(id).textContent;
}
const initialViews = {
  '#deck': 'iso', '#modules': 'modulesView', '#pcr': 'pcrView', '#carriers': 'carrierView',
  '#channels': 'bankView', '#gripper': 'gripView', '#grip-hold': 'gripView',
  '#pipette': 'flexView', '#pickup': 'flexView', '#discard': 'flexView',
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
document.addEventListener('click', event => {
  if (!viewMenu.contains(event.target)) viewMenu.open = false;
});
viewMenu.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    viewMenu.open = false;
    viewMenu.querySelector('summary').focus();
  }
});

$('exportRun').onclick = () => {
  const record = {
    format: 'prepall-offline-run/1', exportedAt: new Date().toISOString(),
    protocol: '八通道移液与模块联动', status: $('runState').textContent,
    elapsedSeconds: state.elapsed, channels: config,
    completedSteps: state.steps.slice(0, state.index).map(({ title, duration }, i) => ({ number: i + 1, title, simulatedSeconds: duration })),
    currentStep: state.steps[state.index]?.title ?? null, secondsIntoStep: state.time,
    channelResults: state.channels, plateLocation: state.plate,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = `PrepALL-${record.exportedAt.replace(/[:.]/g, '-')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const stackDialog = $('stackDialog');
$('openStack').disabled = !scene;
$('openStack').onclick = () => {
  const key = $('slot').value;
  $('stackTitle').textContent = `板位 ${key} · 堆叠详情`;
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
  $('stackSpacing').hidden = legend.childElementCount < 2;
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
