function createDeckScene(host, select, onScreenFocus) {
  const T = THREE,
    model = DeckModel,
    scene = new T.Scene(),
    renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  host.append(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = T.AgXToneMapping ?? T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  // KeyShot-style studio IBL environment, obsidian high-tech backdrop, horizon fog & industrial PBR library
  scene.environment = PrepAllMaterials.createStudioEnvironment(T, renderer);
  scene.environmentIntensity = 0.78;
  scene.background = PrepAllMaterials.createStudioBackdrop(T);
  scene.fog = new T.Fog(0x070d16, 2600, 6200);
  const mats = PrepAllMaterials.createMaterialLibrary(T);

  // Studio WebGL2 post-processing (Depth SSAO + soft emissive bloom + AgX + FXAA)
  const postFx = PrepAllPostFX.createPostFX(T, renderer);

  // Low-distortion telephoto PerspectiveCamera (FOV 28° — product photography proportion with true depth)
  const FOV = 28;
  const HALF_TAN_Y = Math.tan(T.MathUtils.degToRad(FOV * 0.5));
  const camera = new T.PerspectiveCamera(FOV, 1.6, 12, 9500);
  const controls = new T.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.475;
  controls.minDistance = 160;
  controls.maxDistance = 4200;

  function fitDist(boxW, boxH, margin = 1.08) {
    const aspect = Math.max(0.5, camera.aspect || 1.6);
    const dv = (boxH * margin) / (2 * HALF_TAN_Y);
    const dh = (boxW * margin) / (2 * HALF_TAN_Y * aspect);
    return Math.max(dv, dh);
  }

  // Studio 3-point lighting rig (warm-neutral key + crisp ice-cyan rim + deep slate floor bounce)
  const keyLight = new T.DirectionalLight(0xfffaf3, 1.75);
  keyLight.position.set(-240, 1080, 620);
  keyLight.target.position.set(360, 110, 150);
  scene.add(keyLight.target);
  keyLight.castShadow = true;
  Object.assign(keyLight.shadow.camera, {
    left: -660,
    right: 660,
    top: 640,
    bottom: -640,
    near: 120,
    far: 2400,
  });
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.55;

  const rimLight = new T.DirectionalLight(0x7ee8ff, 0.96);
  rimLight.position.set(780, 720, -680);
  rimLight.target.position.set(360, 140, 140);
  scene.add(rimLight.target);

  const hemiFill = new T.HemisphereLight(0xdceeff, 0x1b293b, 0.44);
  scene.add(keyLight, rimLight, hemiFill);

  const root = new T.Group();
  scene.add(root);

  function boxMat(parent, x, y, z, w, h, d, mat) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    parent.add(m);
    m.position.set(x, y, z);
    return m;
  }

  const equipment = createEquipmentAppearance(T, scene, renderer, root, mats);

  // Schematic frame bounds in world millimetres
  const left = -85,
    right = 825,
    rear = -182,
    front = 465;
  const railY = 338 + model.gantryLift;
  const bounds = { left, right, rear, front, railY };

  // Fixed deck floor margin strips outside the four removable drawer lanes
  const laneCenters = Object.keys(DEVICE.slots)
    .filter((key) => key.endsWith("-1"))
    .map((key) => model.center(key)[0]);
  const margins = [
    [left - 19, Math.min(...laneCenters) - 71],
    [Math.max(...laneCenters) + 71, right + 19],
  ];
  for (const [start, end] of margins) {
    boxMat(root, (start + end) / 2, -3, 183, end - start, 6, 686, mats.deckPlate);
  }

  // Industrial anodized gantry frame with chrome guideways & articulated drag chain
  PrepAllRobotics.buildGantryFrame(T, mats, root, bounds);

  const picks = [],
    itemGroups = {},
    wellGfx = {};
  let movePcrLid = () => {},
    shakeStage = null,
    plateGroup;

  function label(parent, name, x, y, z) {
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 56;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(18, 36, 48, 0.88)";
    ctx.beginPath();
    ctx.roundRect(4, 4, 152, 48, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(160, 210, 228, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#f4f9fc";
    ctx.font = "700 30px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name, 80, 29);
    const texture = new T.CanvasTexture(c);
    texture.colorSpace = T.SRGBColorSpace;
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: texture, depthTest: false, transparent: true }),
    );
    sprite.position.set(x, y, z);
    sprite.scale.set(36, 13, 1);
    sprite.renderOrder = 6;
    sprite.onBeforeRender = () => {
      sprite.material.opacity = equipment.body.visible ? 0 : 0.92;
    };
    parent.add(sprite);
  }

  // 4 Slide-out anodized deck lane drawers with brushed aluminum pull tabs
  const drawers = new Map();
  const handles = [];
  const laneOf = (slot) => drawers.get(slot.split("-")[0]);
  for (const key of Object.keys(DEVICE.slots)) {
    const id = key.split("-")[0];
    if (drawers.has(id)) continue;
    const x = model.center(key)[0];
    const group = new T.Group();
    root.add(group);
    const drawer = { group, target: 0, from: 0, since: 0 };
    drawers.set(id, drawer);

    const surface = new T.Mesh(new T.PlaneGeometry(142, 686), mats.deckPlate);
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(x, 0, 183);
    group.add(surface);

    // Subtle dark recessed lane gap lines & machined edge guide rails
    for (const offset of [-64, 64]) {
      boxMat(root, x + offset, -8, 172, 10, 6, 708, mats.anodizedDark);
      boxMat(group, x + offset, -2.5, 183, 10, 5, 686, mats.brushedSilver);
    }

    const tag = document.createElement("canvas");
    tag.width = 192;
    tag.height = 56;
    const ink = tag.getContext("2d");
    ink.fillStyle = "#e6eef3";
    ink.beginPath();
    ink.roundRect(2, 2, 188, 52, 8);
    ink.fill();
    ink.strokeStyle = "#8a9aa8";
    ink.lineWidth = 2;
    ink.stroke();
    ink.fillStyle = "#1a2b36";
    ink.font = "700 30px ui-monospace, SFMono-Regular, Menlo, monospace";
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    ink.fillText(`LANE ${id}`, 96, 29);
    const badgeTex = new T.CanvasTexture(tag);
    badgeTex.colorSpace = T.SRGBColorSpace;
    badgeTex.anisotropy = 4;
    const badge = new T.Mesh(
      new T.PlaneGeometry(64, 19),
      new T.MeshStandardMaterial({ map: badgeTex, roughness: 0.45, metalness: 0.08 }),
    );
    badge.rotation.x = -Math.PI / 2;
    badge.position.set(x, 0.15, 503);
    group.add(badge);

    const outline = new T.Shape();
    outline.moveTo(-11, 0);
    outline.lineTo(-11, 8);
    outline.absarc(0, 8, 11, Math.PI, 0, true);
    outline.lineTo(11, 0);
    outline.closePath();
    const tab = new T.Mesh(
      new T.ExtrudeGeometry(outline, {
        depth: 2.6,
        bevelEnabled: true,
        bevelSize: 0.6,
        bevelThickness: 0.6,
        bevelSegments: 2,
      }),
      mats.anodizedCharcoal,
    );
    tab.rotation.x = Math.PI / 2;
    tab.position.set(x, 0.2, 526);
    tab.userData.lane = id;
    group.add(tab);
    handles.push(tab);
  }

  const drawersOut = () => [...drawers.values()].some((d) => d.target || d.group.position.z);
  function toggleLane(id) {
    if (!equipment.lowerOpen) return;
    const d = drawers.get(id);
    d.from = d.group.position.z;
    d.target = d.target ? 0 : 465;
    d.since = performance.now();
  }
  function advanceDrawers(now) {
    let moved = false;
    for (const d of drawers.values()) {
      if (d.group.position.z === d.target) continue;
      const t = Math.min(1, (now - d.since) / (2.4 * Math.abs(d.target - d.from)));
      d.group.position.z = t === 1 ? d.target : d.from + (d.target - d.from) * t * t * (3 - 2 * t);
      moved = true;
    }
    return moved;
  }

  // Build all deck slot modules using PrepAllModules industrial builders
  for (const [key, a] of Object.entries(DEVICE.slots)) {
    const centerPos = model.center(key);
    const [x, , z] = centerPos;
    const kind = model.baseKey(key);
    const h = a.Height;
    let g;

    if (["high", "low"].includes(kind)) {
      g = PrepAllModules.buildPlateCarrier(T, mats, kind, DEVICE.defs[kind], DEVICE.defs.reaction, key);
    } else if (kind === "trash") {
      g = PrepAllModules.buildWasteBin(T, mats, a);
    } else if (kind === "pcr") {
      const pcr = PrepAllModules.buildBioerPcr(
        T,
        mats,
        a,
        model.seat(key, "reaction"),
        centerPos,
        DEVICE.defs.reaction,
      );
      g = pcr.group;
      movePcrLid = pcr.movePcrLid;
    } else if (kind === "heat") {
      const hs = PrepAllModules.buildHeaterShaker(T, mats, a);
      g = hs.group;
      shakeStage = hs.shakeStage;
    } else {
      g = PrepAllModules.buildTempControl(T, mats, a);
    }

    g.position.set(x, 0, z);
    g.userData.slot = key;
    laneOf(key).group.add(g);
    picks.push(g);
    itemGroups[key] = g;
    label(g, key, 0, h + 4, a.Width / 2 - 4);
  }

  // Build source plate, tip rack (with 96 individual translucent filter tips), deepwell stack & reaction plate
  const sourceBuild = PrepAllModules.buildWellPlate(
    T,
    mats,
    "source",
    DEVICE.defs.reaction,
    model.stations.source,
    model,
  );
  const sourcePlate = sourceBuild.group;
  laneOf(model.stations.source).group.add(sourcePlate);
  wellGfx.source = sourceBuild.wellGraphic;
  picks.push(sourcePlate);

  const tipBuild = PrepAllModules.buildTipRack(
    T,
    mats,
    DEVICE.defs.tips,
    model.stations.tips,
    model,
    root,
  );
  const tipRack = tipBuild.group;
  const rackTips = tipBuild.rackTips;
  laneOf(model.stations.tips).group.add(tipRack);
  picks.push(tipRack);

  // Slot 1-3: High Carrier (L1) + CNC Aluminum Deepwell Adapter D (L2) + 1.3 mL Deepwell Plate (L3)
  let deepAdapterGroup = null,
    deepPlateGroup = null;
  if (DEVICE.defs.deepAdapter && DEVICE.defs.deepPlate && model.stations.deep) {
    const loc = model.stations.deep;
    const dw = PrepAllModules.buildDeepwellStack(
      T,
      mats,
      DEVICE.defs.deepAdapter,
      DEVICE.defs.deepPlate,
      loc,
      model,
    );
    deepAdapterGroup = dw.adapterGroup;
    deepPlateGroup = dw.plateGroup;
    laneOf(loc).group.add(deepAdapterGroup, deepPlateGroup);
    picks.push(deepAdapterGroup, deepPlateGroup);
  }

  const reactionBuild = PrepAllModules.buildWellPlate(
    T,
    mats,
    "reaction",
    DEVICE.defs.reaction,
    model.stations.reaction,
    model,
  );
  plateGroup = reactionBuild.group;
  root.add(plateGroup);
  wellGfx.reaction = reactionBuild.wellGraphic;
  picks.push(plateGroup);

  // Side-edge 1D barcode sticker on P01 (faces +Z toward gripper scanner when seated in stacker at R=90°)
  {
    const bcMesh = new T.Mesh(
      new T.PlaneGeometry(38, 9.5),
      new T.MeshStandardMaterial({ map: mats.textures.barcodeReaction, roughness: 0.42, metalness: 0.02 }),
    );
    const pDim = DEVICE.defs.reaction.dimensions;
    bcMesh.rotation.y = -Math.PI / 2;
    bcMesh.position.set(-pDim.xDimension / 2 + 1.45, pDim.zDimension * 0.52, 0);
    bcMesh.castShadow = false;
    plateGroup.add(bcMesh);
  }

  // Rear 5-bay brushed stainless stacker bank (S-1 ~ S-5)
  let stackItems = {};
  if (DEVICE.stacks) {
    const sb = PrepAllModules.buildStackerBank(
      T,
      mats,
      root,
      bounds,
      DEVICE.stacks,
      DEVICE.stackTypes,
      DEVICE.defs,
      label,
    );
    stackItems = sb.stackItems;
    Object.assign(itemGroups, sb.bayGroups);
    picks.push(...sb.picks);
  }

  // Industrial Flex-8 Pipettor & Rotating Barcode-Scanning Gripper Assemblies
  let dirty = true;
  const flexAxis = PrepAllRobotics.buildFlex8Assembly(
    T,
    mats,
    root,
    bounds,
    model,
    openPrepCabinet,
    () => { dirty = true; },
  );
  const gripAxis = PrepAllRobotics.buildGripperAssembly(
    T,
    mats,
    root,
    bounds,
    DEVICE.defs.reaction,
  );
  const { flex, shoes, motors = [], spindles, guides, tipLiquids, beamCenter, span } = flexAxis;
  const { grip, gripMast, fingers, mountX, gripWidth, scannerLedMat, scanBeam, scanLine } = gripAxis;

  // Apply any configured GLB overrides from window.PREPALL_GLB_MANIFEST (zero 404s when empty)
  if (window.PREPALL_GLB_MANIFEST) {
    PrepAllModelSlots.applyManifest(T, window.PREPALL_GLB_MANIFEST, () => {
      dirty = true;
    });
  }

  let follow = null,
    focusLast = null,
    followToolKey = null;
  let lastState = null,
    lastElapsed = -1,
    lastUiSig = "";
  let bankDetail = false;
  let inMachineView = true;
  let screenFocused = false;
  let savedCamera = null;
  let camAnim = null;

  controls.addEventListener("change", () => {
    dirty = true;
  });
  controls.addEventListener("start", () => {
    if (camAnim && (camAnim.mode === "view" || camAnim.mode === "follow")) {
      camAnim = null;
      controls.maxPolarAngle = Math.PI * 0.475;
      if (follow && lastState) {
        const key = follow === "auto" ? lastState.tool : follow;
        focusLast = getFollowPose(lastState, key, bankDetail).point.clone();
      }
      dirty = true;
    }
  });

  function getMachinePose() {
    const target = new T.Vector3(445, 398, 165);
    const dist = fitDist(1520, 1180, 1.12);
    const dir = new T.Vector3(0.22, 0.11, 0.969).normalize();
    return { target, pos: target.clone().addScaledVector(dir, dist) };
  }

  function getFollowPose(s, key, detail) {
    const point = new T.Vector3().fromArray(s.arms[key]);
    if (key === "flex") {
      point.y = (model.parkHeight + Math.min(...s.nozzleZ)) / 2 + (detail ? 28 : 58);
      point.z = detail ? point.z + (s.lanes[0] + s.lanes[7]) / 2 : -beamCenter;
    } else {
      point.y += 42;
      point.x += 55;
    }
    const dir =
      key === "flex"
        ? detail
          ? new T.Vector3(240, 45, 660).normalize()
          : new T.Vector3(900, 95, 360).normalize()
        : new T.Vector3(-245, 205, 500).normalize();
    const dist = detail
      ? fitDist(260, 220, 1.15)
      : key === "flex"
        ? fitDist(span * 1.12, 540, 1.15)
        : fitDist(360, 300, 1.12);
    return { point, pos: point.clone().addScaledVector(dir, dist) };
  }

  function cancelScreenFocus(silent = false, { restoreControls = true } = {}) {
    const wasActive =
      screenFocused || camAnim?.mode === "enter" || camAnim?.mode === "exit";
    camAnim = null;
    screenFocused = false;
    savedCamera = null;
    if (restoreControls) {
      controls.maxPolarAngle = Math.PI * 0.475;
      controls.enabled = true;
    }
    renderer.domElement.style.cursor = "";
    if (wasActive && !silent) onScreenFocus?.("idle");
  }

  function animateCameraTo({
    toPos,
    toTarget,
    duration = 640,
    mode = "view",
    lockControls = false,
    immediate = false,
  }) {
    const reduced =
      immediate || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      controls.target.copy(toTarget);
      camera.position.copy(toPos);
      if (mode === "enter") {
        controls.maxPolarAngle = Math.PI * 0.56;
        controls.enabled = false;
      } else {
        controls.maxPolarAngle = Math.PI * 0.475;
        controls.enabled = true;
      }
      camera.lookAt(controls.target);
      camera.updateProjectionMatrix();
      if (!lockControls || mode !== "enter") controls.update();
      camAnim = null;
      dirty = true;
      if (mode === "enter") {
        screenFocused = true;
        onScreenFocus?.("focused", getScreenTransform());
      } else if (mode === "exit") {
        if (savedCamera) {
          equipment.body.visible = savedCamera.bodyVisible;
          inMachineView = savedCamera.inMachineView;
        }
        savedCamera = null;
        onScreenFocus?.("idle");
      } else {
        onScreenFocus?.("transform", getScreenTransform());
      }
      return;
    }
    controls.maxPolarAngle = Math.max(Math.PI * 0.56, controls.maxPolarAngle);
    controls.enabled = !lockControls;
    camAnim = {
      mode,
      fromPos: camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: controls.target.clone(),
      toTarget: toTarget.clone(),
      since: performance.now(),
      duration,
    };
    dirty = true;
  }

  function getScreenFocusPose() {
    const [sx, sy, sz] = equipment.screenPose.center;
    const { width, height } = equipment.screenPose;
    // Frame the screen cleanly at ~84% of viewport while keeping the 3D bezel & cabinet rim visible.
    const dist = fitDist(width, height, 1.18);
    return {
      target: new T.Vector3(sx, sy, sz),
      pos: new T.Vector3(sx, sy, sz + dist),
    };
  }

  function getDoorHotspots() {
    const hidden = {
      upper: { visible: false },
      lower: { visible: false },
      screen: { visible: false },
    };
    if (!equipment.body.visible || screenFocused || camAnim) return hidden;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return hidden;
    scene.updateMatrixWorld(true);
    const camDir = camera.position.clone().sub(controls.target).normalize();
    if (camDir.z <= 0.05) return hidden;
    const projectAnchor = (anchor, open) => {
      const worldPos = new T.Vector3();
      anchor.getWorldPosition(worldPos);
      const ndc = worldPos.project(camera);
      const x = ((ndc.x + 1) / 2) * w;
      const y = ((1 - ndc.y) / 2) * h;
      const visible = x > 14 && x < w - 14 && y > 14 && y < h - 14;
      return { visible, x, y, open };
    };
    const lanes = {};
    if (equipment.lowerOpen) {
      for (const tab of handles) {
        const id = tab.userData.lane;
        const d = drawers.get(id);
        lanes[id] = projectAnchor(tab, Boolean(d?.target));
      }
    }
    return {
      upper: projectAnchor(equipment.doorAnchors.upper, equipment.upperOpen),
      lower: projectAnchor(equipment.doorAnchors.lower, equipment.lowerTargetOpen),
      screen: projectAnchor(equipment.doorAnchors.screen, false),
      lanes,
    };
  }

  function getScreenTransform() {
    const doors = getDoorHotspots();
    if (!equipment.body.visible) return { visible: false, doors };
    const [cx, cy, cz] = equipment.screenPose.center;
    const hw = equipment.screenPose.width / 2;
    const hh = equipment.screenPose.height / 2;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return { visible: false, doors };
    const proj = (x, y, z) => {
      const v = new T.Vector3(x, y, z).project(camera);
      return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
    };
    const [x0, y0] = proj(cx - hw, cy + hh, cz);
    const [x1, y1] = proj(cx + hw, cy + hh, cz);
    const [x2, y2] = proj(cx - hw, cy - hh, cz);
    const cross = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    if (cross <= 20) return { visible: false, doors };
    const W = 1024;
    const H = 656;
    return {
      visible: true,
      doors,
      matrix: [
        (x1 - x0) / W,
        (y1 - y0) / W,
        (x2 - x0) / H,
        (y2 - y0) / H,
        x0,
        y0,
      ],
    };
  }

  function focusScreen() {
    if (screenFocused || camAnim?.mode === "enter") return;
    const prevBodyVisible = equipment.body.visible;
    const prevInMachineView = inMachineView;
    follow = null;
    focusLast = null;
    followToolKey = null;
    inMachineView = false;
    equipment.body.visible = true;
    savedCamera = {
      pos: camera.position.clone(),
      target: controls.target.clone(),
      bodyVisible: prevBodyVisible,
      inMachineView: prevInMachineView,
    };
    const { pos, target } = getScreenFocusPose();
    renderer.domElement.style.cursor = "";
    onScreenFocus?.("entering");
    animateCameraTo({
      toPos: pos,
      toTarget: target,
      duration: 640,
      mode: "enter",
      lockControls: true,
    });
  }

  function exitScreen(immediate = false) {
    if (!screenFocused && camAnim?.mode !== "enter") return;
    const fallback = getMachinePose();
    const restore = savedCamera || {
      target: fallback.target,
      pos: fallback.pos,
      bodyVisible: true,
      inMachineView: true,
    };
    savedCamera = restore;
    screenFocused = false;
    onScreenFocus?.("exiting");
    animateCameraTo({
      toPos: restore.pos,
      toTarget: restore.target,
      duration: 540,
      mode: "exit",
      lockControls: true,
      immediate,
    });
  }

  function advanceCamera(now) {
    if (!camAnim) return false;
    const raw = Math.min(1, (now - camAnim.since) / camAnim.duration);
    const t = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, t);
    controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, t);
    camera.lookAt(controls.target);
    camera.updateProjectionMatrix();
    if (raw >= 1) {
      const finishedMode = camAnim.mode;
      camAnim = null;
      if (finishedMode === "enter") {
        screenFocused = true;
        onScreenFocus?.("focused", getScreenTransform());
      } else if (finishedMode === "exit") {
        controls.maxPolarAngle = Math.PI * 0.475;
        controls.enabled = true;
        if (savedCamera) {
          equipment.body.visible = savedCamera.bodyVisible;
          inMachineView = savedCamera.inMachineView;
        }
        controls.update();
        savedCamera = null;
        onScreenFocus?.("idle");
      } else {
        controls.maxPolarAngle = Math.PI * 0.475;
        controls.enabled = true;
        controls.update();
      }
    }
    return true;
  }

  function focus(which, detail = false) {
    cancelScreenFocus(false, { restoreControls: false });
    inMachineView = false;
    bankDetail = detail;
    dirty = true;
    equipment.body.visible = false;
    follow = which;
    focusLast = null;
    followToolKey = null;
    if (which && lastState) {
      const key = which === "auto" ? lastState.tool : which;
      const pose = getFollowPose(lastState, key, detail);
      followToolKey = key;
      focusLast = pose.point.clone();
      animateCameraTo({
        toPos: pose.pos,
        toTarget: pose.point,
        duration: 640,
        mode: "follow",
      });
    }
  }

  function view(top, immediate = false) {
    focus(null);
    const toTarget = new T.Vector3(360, 145, 145);
    const dir = top
      ? new T.Vector3(0, 1, 0.24).normalize()
      : new T.Vector3(0.42, 0.56, 0.71).normalize();
    const dist = fitDist(1140, 820, 1.08);
    animateCameraTo({
      toPos: toTarget.clone().addScaledVector(dir, dist),
      toTarget,
      duration: 640,
      mode: "view",
      immediate,
    });
  }

  function viewMachine(immediate = false) {
    focus(null);
    inMachineView = true;
    equipment.body.visible = true;
    const { pos, target } = getMachinePose();
    animateCameraTo({ toPos: pos, toTarget: target, duration: 680, mode: "view", immediate });
  }

  function viewModules(immediate = false) {
    focus(null);
    const toTarget = new T.Vector3(368, 66, 52);
    const dir = new T.Vector3(0.36, 0.62, 0.70).normalize();
    const dist = fitDist(620, 440, 1.08);
    animateCameraTo({
      toPos: toTarget.clone().addScaledVector(dir, dist),
      toTarget,
      duration: 640,
      mode: "view",
      immediate,
    });
  }

  function viewPcr(immediate = false) {
    focus(null);
    const [x, , z] = model.center(model.stations.pcr);
    const toTarget = new T.Vector3(x, 70, z + laneOf(model.stations.pcr).group.position.z);
    const dir = new T.Vector3(0.76, 0.42, 0.50).normalize();
    const dist = fitDist(340, 260, 1.15);
    animateCameraTo({
      toPos: toTarget.clone().addScaledVector(dir, dist),
      toTarget,
      duration: 640,
      mode: "view",
      immediate,
    });
  }

  function viewCarriers(immediate = false) {
    focus(null);
    const high = model.center("1-2"),
      low = model.center("1-1");
    const toTarget = new T.Vector3(high[0], 62, (high[2] + low[2]) / 2);
    const dir = new T.Vector3(-0.62, 0.48, 0.62).normalize();
    const dist = fitDist(340, 260, 1.12);
    animateCameraTo({
      toPos: toTarget.clone().addScaledVector(dir, dist),
      toTarget,
      duration: 640,
      mode: "view",
      immediate,
    });
  }

  function viewStacks(immediate = false) {
    focus(null);
    const toTarget = new T.Vector3(428, 250, -102);
    const dir = new T.Vector3(0.32, 0.22, 0.92).normalize();
    const dist = fitDist(740, 390, 1.1);
    animateCameraTo({
      toPos: toTarget.clone().addScaledVector(dir, dist),
      toTarget,
      duration: 640,
      mode: "view",
      immediate,
    });
  }

  function resize() {
    dirty = true;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    postFx.resize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (screenFocused) {
      const { pos, target } = getScreenFocusPose();
      camera.position.copy(pos);
      controls.target.copy(target);
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      onScreenFocus?.("transform", getScreenTransform());
      return;
    }
    if (inMachineView) {
      const { pos, target } = getMachinePose();
      if (camAnim?.mode === "view") {
        camAnim.toPos.copy(pos);
        camAnim.toTarget.copy(target);
      } else if (!camAnim) {
        camera.position.copy(pos);
        controls.target.copy(target);
        camera.lookAt(target);
      }
    }
    controls.update();
    onScreenFocus?.("transform", getScreenTransform());
  }
  new ResizeObserver(resize).observe(host);
  resize();
  viewMachine(true);

  let start;
  function makeRay(e) {
    const r = host.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      camera,
    );
    return ray;
  }
  renderer.domElement.onpointermove = (e) => {
    if (!equipment.body.visible || screenFocused || camAnim) {
      if (renderer.domElement.style.cursor) renderer.domElement.style.cursor = "";
      return;
    }
    const ray = makeRay(e);
    const hitScreen = ray.intersectObjects(equipment.screenTargets, false)[0];
    const hitHandle = equipment.lowerOpen && ray.intersectObjects(handles, false)[0];
    renderer.domElement.style.cursor = hitScreen || hitHandle ? "pointer" : "";
  };
  renderer.domElement.onpointerdown = (e) => (start = [e.clientX, e.clientY]);
  renderer.domElement.onpointerup = (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
    if (camAnim) return;
    if (screenFocused) {
      const ray = makeRay(e);
      if (!ray.intersectObjects(equipment.screenTargets, false)[0]) exitScreen();
      return;
    }
    const ray = makeRay(e);
    if (equipment.body.visible) {
      const screenHit = ray.intersectObjects(equipment.screenTargets, false)[0];
      if (screenHit) {
        focusScreen();
        return;
      }
    }
    if (equipment.body.visible && equipment.lowerOpen) {
      const hit = ray.intersectObjects(handles)[0];
      if (
        hit &&
        ray.intersectObjects(root.children, true).find((h) => h.object.isMesh && h.object.visible)
          ?.object === hit.object
      )
        toggleLane(hit.object.userData.lane);
    }
    let hit = ray.intersectObjects(picks, true)[0]?.object;
    while (hit && !hit.userData.slot) hit = hit.parent;
    if (hit && !equipment.body.visible) select(hit.userData.slot);
  };

  // Enable cast/receive shadows on solid meshes (preserve opt-outs on glass, stickers, tips & floor)
  root.traverse((obj) => {
    if (obj.isMesh) {
      if (obj.castShadow !== false && !obj.material?.transparent) obj.castShadow = true;
      if (obj.receiveShadow !== false && !obj.material?.transparent) obj.receiveShadow = true;
    }
  });

  // Offscreen orthographic slot-stack preview renderer (unchanged API)
  const preview = document.getElementById("stackModel");
  const previewContext = preview.getContext("2d");
  const previewCamera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  previewCamera.layers.set(1);
  scene.traverse((obj) => {
    if (obj.isLight) obj.layers.enable(1);
  });
  let inspectedSlot = model.stations.reaction,
    previewKey = "";
  function inspectSlot(key) {
    if (inspectedSlot === key) return;
    inspectedSlot = key;
    dirty = true;
  }
  const expandedCanvas = document.getElementById("expandedStack");
  const expandedContext = expandedCanvas.getContext("2d");
  let expandedOpen = false,
    separation = 1,
    expandedKey = "";
  function setSeparation(fraction) {
    separation = fraction;
    expandedKey = "";
    dirty = true;
  }
  function setExpanded(open) {
    expandedOpen = open;
    expandedKey = "";
    dirty = true;
  }

  function drawSlotPreview(s, expanded = false) {
    const key = inspectedSlot;
    const isTips = key === model.stations.tips;
    const occupied = s.plate === key || model.parseStackLoc(s.plate)?.bay === key;
    const signature = JSON.stringify([
      key,
      occupied,
      isTips && s.removed,
      key === model.stations.pcr && s.lid,
      (occupied || key === model.stations.source) && s.channels.map((c) => [c.src, c.dst]),
    ]);
    if (expanded) {
      if (expandedKey === signature) return;
      expandedKey = signature;
    } else {
      if (previewKey === signature) return;
      previewKey = signature;
    }
    const isStackBay = model.isStack(key);
    const stackPlateHere = isStackBay && model.parseStackLoc(s.plate)?.bay === key;
    const objects = [itemGroups[key]];
    if (stackPlateHere) objects.push(plateGroup);
    if (!isStackBay) {
      if (key === model.stations.source) objects.push(sourcePlate);
      if (key === model.stations.deep && deepAdapterGroup && deepPlateGroup) {
        objects.push(deepAdapterGroup, deepPlateGroup);
      }
      if (isTips) {
        objects.push(tipRack);
        for (const [well, { tip }] of rackTips)
          if (!s.removed.includes(well)) objects.push(tip);
      }
      if (occupied) objects.push(plateGroup);
    }
    const overlays = expanded && !isStackBay ? objects.slice(1) : [];
    const restY = overlays.map((obj) => obj.position.y);
    const lift = 75 * separation;
    overlays.forEach((obj, i) => {
      const layer =
        obj === deepPlateGroup ||
        (obj === plateGroup && (isTips || key === model.stations.source))
          ? 2
          : 1;
      obj.position.y = restY[i] + layer * lift;
    });
    const bayItems =
      expanded && isStackBay
        ? [
            ...(stackItems[key] || []).map(({ group }) => ({ group, restZ: group.position.z })),
            ...(stackPlateHere ? [{ group: plateGroup, restZ: plateGroup.position.z }] : []),
          ]
        : [];
    bayItems.forEach(({ group, restZ }) => {
      group.position.z = restZ + 68 * separation;
    });
    const viewport = renderer.getViewport(new T.Vector4());
    const meshes = [];
    try {
      scene.updateMatrixWorld(true);
      const boundsBox = new T.Box3();
      for (const group of objects)
        group.traverse((mesh) => {
          if (!mesh.isMesh) return;
          meshes.push(mesh);
          mesh.layers.enable(1);
          boundsBox.expandByObject(mesh);
        });
      const size = boundsBox.getSize(new T.Vector3());
      const target = boundsBox.getCenter(new T.Vector3());
      const half =
        Math.max(size.y * 0.86 + (size.x + size.z) * 0.19, (size.x + size.z) * 0.32) * 0.65;
      previewCamera.position
        .copy(target)
        .add(isStackBay ? new T.Vector3(310, 210, 490) : new T.Vector3(380, 285, 460));
      previewCamera.lookAt(target);
      previewCamera.top = half;
      previewCamera.bottom = -half;
      previewCamera.right = (half * 4) / 3;
      previewCamera.left = -previewCamera.right;
      previewCamera.updateProjectionMatrix();
      const w = Math.min(viewport.z, (viewport.w * 4) / 3),
        h = (w * 3) / 4;
      renderer.setRenderTarget(null);
      renderer.setViewport(0, 0, w, h);
      renderer.render(scene, previewCamera);
      const ratio = renderer.getPixelRatio();
      const context = expanded ? expandedContext : previewContext;
      context.drawImage(
        renderer.domElement,
        0,
        renderer.domElement.height - h * ratio,
        w * ratio,
        h * ratio,
        0,
        0,
        context.canvas.width,
        context.canvas.height,
      );
    } finally {
      renderer.setViewport(viewport);
      meshes.forEach((mesh) => mesh.layers.disable(1));
      overlays.forEach((obj, i) => {
        obj.position.y = restY[i];
      });
      bayItems.forEach(({ group, restZ }) => {
        group.position.z = restZ;
      });
    }
  }

  const dummy = new T.Object3D();
  let prev = "";
  let paused = false;
  function setPaused(flag) {
    paused = Boolean(flag);
    if (!paused) dirty = true;
  }

  function update(s, uiState = null) {
    if (paused) return;
    const now = performance.now();
    const doorMoved = equipment.advanceDoor(now);
    const drawerMoved = advanceDrawers(now);
    if (follow) {
      const key = follow === "auto" ? s.tool : follow;
      const pose = getFollowPose(s, key, bankDetail);
      if (!followToolKey || key !== followToolKey) {
        followToolKey = key;
        focusLast = pose.point.clone();
        animateCameraTo({
          toPos: pose.pos,
          toTarget: pose.point,
          duration: 640,
          mode: "follow",
        });
      } else if (camAnim?.mode === "follow") {
        camAnim.toTarget.copy(pose.point);
        camAnim.toPos.copy(pose.pos);
        focusLast = pose.point.clone();
      }
    }
    const camMoved = advanceCamera(now);
    const damped = !camAnim && controls.enabled && controls.update();
    const uiSig = uiState
      ? `${uiState.playing}|${uiState.theme}|${uiState.hoodOn}|${uiState.uvOn}|${uiState.lightOn}|${uiState.muted}|${uiState.activeTab}`
      : "";
    const uiChanged = uiSig !== lastUiSig;
    if (
      !dirty &&
      !damped &&
      !drawerMoved &&
      !doorMoved &&
      !camMoved &&
      !uiChanged &&
      s === lastState &&
      s.elapsed === lastElapsed
    )
      return;
    lastState = s;
    lastElapsed = s.elapsed;
    lastUiSig = uiSig;

    if (equipment.body.visible) equipment.update(s, uiState || undefined);

    const [fx, , fy] = s.arms.flex;
    flexAxis.bridge.position.x = fx;
    flexAxis.slide.position.z = fy;
    flex.position.set(0, model.parkHeight, 0);

    const [gx, gz, gy] = s.arms.grip;
    const gr = s.gripR || 0;
    const cosR = Math.cos(gr),
      sinR = Math.sin(gr);
    gripAxis.bridge.position.x = gx + mountX * cosR;
    gripAxis.slide.position.z = gy - mountX * sinR;
    grip.position.set(-mountX * cosR, gz, mountX * sinR);
    grip.rotation.y = gr;

    scanBeam.visible = scanLine.visible = Boolean(s.scanning);
    scannerLedMat.color.setHex(s.scanning ? 0x35e87a : 0xff5a2b);
    scannerLedMat.emissive.setHex(s.scanning ? 0x22e870 : 0xff4518);
    if (s.scanning) {
      const pulse = 0.2 + 0.14 * Math.abs(Math.sin(s.elapsed * 14));
      scanBeam.material.opacity = pulse;
      scanLine.position.y = 6 + Math.sin(s.elapsed * 12) * 2.5;
    }

    const mastTop = railY + 22 - gz;
    gripMast.position.y = (mastTop + 120) / 2;
    gripMast.scale.y = Math.max(10, mastTop - 120);

    for (const [i, c] of s.channels.entries()) {
      const zDrop = s.nozzleZ[i] - model.parkHeight;
      shoes[i].position.set(0, 0, s.lanes[i]);
      if (motors[i]) motors[i].position.set(0, 0, s.lanes[i]);
      spindles[i].position.set(0, zDrop, s.lanes[i]);
      const tl = tipLiquids[i];
      if (tl) {
        const hasLiq = Boolean(c.tip && c.liquid > 0);
        tl.visible = hasLiq;
        if (hasLiq) {
          const frac = Math.max(0.18, Math.min(1, c.liquid / 80));
          tl.scale.set(0.65 + 0.35 * frac, frac, 0.65 + 0.35 * frac);
        }
      }
    }

    const { tipLength, tipOverlap } = DEVICE.defs.tips.parameters;
    for (const { tip, home } of rackTips.values()) {
      tip.position.fromArray(home);
      tip.position.z += laneOf(model.stations.tips).group.position.z;
      tip.rotation.z = 0;
    }
    for (const [i, c] of s.channels.entries()) {
      if (c.tip) {
        rackTips
          .get(c.tipWell)
          .tip.position.set(fx, s.nozzleZ[i] + tipOverlap, fy + s.lanes[i]);
      }
    }
    for (const dropped of s.discardedTips) {
      const mesh = rackTips.get(s.channels[dropped.index].tipWell).tip;
      const angle = dropped.progress * Math.PI * 0.43;
      const rimAtRelease = dropped.height + tipOverlap;
      const finalRim = 12 + Math.cos(angle) * tipLength;
      mesh.position.set(
        dropped.x + dropped.progress * 5,
        rimAtRelease + (finalRim - rimAtRelease) * dropped.progress ** 2,
        dropped.z + laneOf(model.stations.trash).group.position.z,
      );
      mesh.rotation.z = angle;
    }
    for (const [i, g] of spindles.entries()) {
      // Solid matte-black rectangular Z-slide shaft extending cleanly from stationary hanging CNC housing (y = +18) down to lowered nozzle collar (g.position.y + 12)
      const shaftBot = g.position.y + 12;
      const shaftTop = 18;
      if (g.position.y < -1 && shaftBot < shaftTop) {
        guides[i].visible = true;
        guides[i].position.set(0, (shaftBot + shaftTop) / 2, g.position.z);
        guides[i].scale.y = Math.max(1, shaftTop - shaftBot);
      } else {
        guides[i].visible = false;
      }
    }
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      fingers[i].position.set(0, 0, side * (gripWidth / 2 + 4 + s.jaw * 4));
    }

    const focusedTool = follow === "auto" ? s.tool : follow;
    gripAxis.bridge.visible = focusedTool !== "flex";
    flexAxis.bridge.visible = focusedTool !== "grip";

    if (follow && !camAnim) {
      const key = follow === "auto" ? s.tool : follow;
      const { point } = getFollowPose(s, key, bankDetail);
      if (focusLast) {
        const delta = point.clone().sub(focusLast);
        controls.target.add(delta);
        camera.position.add(delta);
        controls.update();
      }
      focusLast = point;
    }

    movePcrLid(s.lid);

    // Orbital shake animation on heater-shaker stage & seated plate
    let shakeDx = 0,
      shakeDz = 0;
    if (s.rpm > 0) {
      const amp = Math.min(2.2, s.rpm / 320);
      shakeDx = Math.sin(s.elapsed * 32) * amp;
      shakeDz = Math.cos(s.elapsed * 32) * amp;
    }
    if (shakeStage) {
      shakeStage.position.set(shakeDx, 0, shakeDz);
    }

    const stackLoc = model.parseStackLoc(s.plate);
    plateGroup.userData.slot = stackLoc ? stackLoc.bay : s.plate;
    const p =
      s.plate === "grip"
        ? [
            s.arms.grip[0],
            Math.max(s.plateSupportY, s.arms.grip[1] - s.gripHeight),
            s.arms.grip[2],
          ]
        : model.locationSeat(s.plate, "reaction");
    plateGroup.position.fromArray(p);
    plateGroup.rotation.y = s.plate === "grip" ? gr : stackLoc ? Math.PI / 2 : 0;
    if (s.plate !== "grip" && !stackLoc)
      plateGroup.position.z += laneOf(s.plate).group.position.z;
    if (s.plate === model.stations.heat && s.rpm > 0) {
      plateGroup.position.x += shakeDx;
      plateGroup.position.z += shakeDz;
    }

    // Update sculpted concave-meniscus well liquids
    const sig = JSON.stringify([
      s.removed,
      s.channels.map((c) => [c.sourceWell, c.destWell, c.src, c.dst]),
    ]);
    if (sig !== prev) {
      prev = sig;
      const def = DEVICE.defs.reaction;
      for (const [k, { mesh, keys }] of Object.entries(wellGfx)) {
        keys.forEach((well, i) => {
          const amount = s.channels.find(
            (c) => (k === "source" ? c.sourceWell : c.destWell) === well,
          );
          const volume = amount ? (k === "source" ? amount.src : amount.dst) : 0;
          const w = def.wells[well];
          if (volume <= 0) {
            dummy.position.set(
              w.x - def.dimensions.xDimension / 2,
              def.dimensions.zDimension - w.depth + 0.3,
              def.dimensions.yDimension / 2 - w.y,
            );
            dummy.scale.set(0, 0, 0);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            mesh.setColorAt(i, new T.Color(0xc4cfd6));
            return;
          }
          const fraction = Math.cbrt(Math.min(1, volume / w.totalLiquidVolume));
          const colH = Math.max(1.2, fraction * w.depth * 0.82);
          const radius = (w.diameter / 2) * (0.42 + fraction * 0.50);
          dummy.position.set(
            w.x - def.dimensions.xDimension / 2,
            def.dimensions.zDimension - w.depth + 0.45,
            def.dimensions.yDimension / 2 - w.y,
          );
          dummy.scale.set(radius, colH, radius);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          mesh.setColorAt(i, new T.Color(k === "source" ? 0x00a8d6 : 0x0ca67e));
        });
        mesh.instanceColor.needsUpdate = true;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }

    drawSlotPreview(s);
    if (expandedOpen) drawSlotPreview(s, true);
    postFx.render(scene, camera);
    onScreenFocus?.("transform", getScreenTransform());
    dirty = false;
  }

  function toggleDoor(which) {
    if (which === "lower" && drawersOut()) return true;
    return equipment.toggleDoor(which);
  }

  // Expose GLB override helper on window for quick drop-in CAD/Blender replacement
  window.openPrepScene = {
    loadGlbSlot: (slotId, urlOrBuffer) =>
      PrepAllModelSlots.loadIntoSlot(T, slotId, urlOrBuffer, () => { dirty = true; }),
    restoreGlbSlot: (slotId) =>
      PrepAllModelSlots.restoreFallback(slotId, () => { dirty = true; }),
    listGlbSlots: () => PrepAllModelSlots.listSlots(),
    setPostFx: (flag) => {
      postFx.setEnabled(flag);
      dirty = true;
    },
  };

  return {
    update,
    setPaused,
    setSeparation,
    setExpanded,
    inspectSlot,
    toggleDoor,
    toggleLane,
    drawers,
    drawersOut,
    focusScreen,
    exitScreen,
    get screenFocused() { return screenFocused; },
    get lowerOpen() { return equipment.lowerOpen; },
    get lowerTargetOpen() { return equipment.lowerTargetOpen; },
    get upperOpen() { return equipment.upperOpen; },
    get doorOpen() { return equipment.doorOpen; },
    view,
    focus,
    viewCarriers,
    viewMachine,
    viewModules,
    viewPcr,
    viewStacks,
  };
}
