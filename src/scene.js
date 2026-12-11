function createDeckScene(host, select, onScreenFocus, onViewChange, onLabwareEvent) {
  const T = THREE,
    model = DeckModel,
    scene = new T.Scene(),
    renderer = new T.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
  host.append(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = T.AgXToneMapping ?? T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  // KeyShot-style studio IBL environment, neutral dark-slate cyclorama, horizon fog & industrial PBR library
  scene.environment = OpenPrepMaterials.createStudioEnvironment(T, renderer);
  scene.environmentIntensity = 0.95;
  scene.background = OpenPrepMaterials.createStudioBackdrop(T);
  // Keep horizon fog far beyond maximum portrait-mode camera distance (~52000mm) so the lab never darkens when zooming out
  scene.fog = new T.Fog(0x060a10, 72000, 145000);
  const mats = OpenPrepMaterials.createMaterialLibrary(T);

  // Studio WebGL2 post-processing (Depth SSAO + soft emissive bloom + AgX + FXAA)
  const postFx = OpenPrepPostFX.createPostFX(T, renderer);

  // Low-distortion telephoto PerspectiveCamera (FOV 24° — architectural isometric verticals matching Concept 3!)
  const FOV = 24;
  const HALF_TAN_Y = Math.tan(T.MathUtils.degToRad(FOV * 0.5));
  const MAX_POLAR_DEFAULT = Math.PI * 0.55; // ~99° (allows natural slight upward tilt without flipping under the diorama)
  const MAX_POLAR_VAULT = Math.PI * 0.62;   // ~111.6° (generous upward tilt for inspecting the tall 3D Labware Vault & upper shelves)
  const camera = new T.PerspectiveCamera(FOV, 1.6, 18, 150000);
  const controls = new T.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = MAX_POLAR_DEFAULT;
  controls.minDistance = 160;
  controls.maxDistance = 68000;

  function fitDist(boxW, boxH, margin = 1.08) {
    const aspect = Math.max(0.5, camera.aspect || 1.6);
    const dv = (boxH * margin) / (2 * HALF_TAN_Y);
    const dh = (boxW * margin) / (2 * HALF_TAN_Y * aspect);
    return Math.max(dv, dh);
  }

  // Octane-style crisp studio lighting rig entering through open front (+Z) & left (-X) cutaway sides!
  const keyLight = new T.DirectionalLight(0xf9fcff, 2.15);
  keyLight.position.set(-2400, 5200, 2900);
  keyLight.target.position.set(1040, 120, 220);
  scene.add(keyLight.target);
  keyLight.castShadow = true;
  Object.assign(keyLight.shadow.camera, {
    left: -6200,
    right: 6200,
    top: 5600,
    bottom: -5600,
    near: 400,
    far: 17500,
  });
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.00042;
  keyLight.shadow.normalBias = 0.85;

  // Focused overhead cleanroom spotlight under the suspended LED halo ring
  const heroSpot = new T.SpotLight(0xf6fdff, 3.05, 11800, Math.PI * 0.34, 0.86, 0.55);
  heroSpot.position.set(1040, 3200, 260);
  heroSpot.target.position.set(1040, 40, 180);
  scene.add(heroSpot, heroSpot.target);

  const rimLight = new T.DirectionalLight(0x88e6ff, 1.15);
  rimLight.position.set(-1200, 2400, -1800);
  rimLight.target.position.set(960, 160, 180);
  scene.add(rimLight.target);

  const hemiFill = new T.HemisphereLight(0xeaf5ff, 0x1d2938, 0.58);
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
  const labRoom = OpenPrepLabRoom.createLabRoom(T, renderer, mats);
  const labVault = labRoom.labVault || null;
  equipment.body.add(labRoom.group);

  // Schematic frame bounds in world millimetres
  const left = -85,
    right = 825,
    rear = -182,
    front = 465;
  const railY = 338 + model.gantryLift;
  const bounds = { left, right, rear, front, railY };

  // Fixed CNC deck sub-baseplate, margin deck plates, stainless fasteners & rear pneumatic/power bulkhead
  const laneCenters = Object.keys(DEVICE.slots)
    .filter((key) => key.endsWith("-1"))
    .map((key) => model.center(key)[0]);
  const deckSpanW = right - left + 38;
  const deckMidX = (left + right) / 2;
  const staticDeckGroup = new T.Group();
  staticDeckGroup.name = "StaticDeckFrame";
  root.add(staticDeckGroup);
  // Dark recessed structural sub-deck visible inside lane shadow-gaps and when drawers slide out
  boxMat(staticDeckGroup, deckMidX, -13.5, 183, deckSpanW, 8, 694, mats.cabinetSeamDark);
  // Subtle recessed linear drawer track grooves in the sub-deck
  for (const cx of laneCenters) {
    boxMat(staticDeckGroup, cx, -9.2, 183, 122, 1.2, 686, mats.anodizedDark);
  }
  const margins = [
    [left - 19, Math.min(...laneCenters) - 71],
    [Math.max(...laneCenters) + 71, right + 19],
  ];
  const marginBoltPts = [];
  for (const [start, end] of margins) {
    const mw = end - start;
    const mx = (start + end) / 2;
    boxMat(staticDeckGroup, mx, -3.2, 183, mw, 6.4, 686, mats.deckPlate);
    // Machined brushed-aluminum edge trim along inner lane seam & outer deck wall
    boxMat(staticDeckGroup, start + 2.2, -0.2, 183, 3.6, 1.4, 684, mats.brushedSilver);
    boxMat(staticDeckGroup, end - 2.2, -0.2, 183, 3.6, 1.4, 684, mats.brushedSilver);
    for (let bz = -130; bz <= 490; bz += 78) {
      marginBoltPts.push([mx, 0.35, bz]);
    }
  }
  if (marginBoltPts.length) {
    const boltGeo = new T.CylinderGeometry(2.0, 2.0, 1.0, 10);
    const boltMesh = new T.InstancedMesh(boltGeo, mats.chromeRail, marginBoltPts.length);
    boltMesh.userData.noShadow = true;
    boltMesh.castShadow = false;
    const bm = new T.Matrix4();
    marginBoltPts.forEach((p, idx) => {
      bm.makeTranslation(p[0], p[1], p[2]);
      boltMesh.setMatrixAt(idx, bm);
    });
    staticDeckGroup.add(boltMesh);
  }
  // Rear anodized utility bulkhead manifold (power/CAN/pneumatic bus along back deck datum)
  boxMat(staticDeckGroup, deckMidX, 5.5, rear + 10, deckSpanW - 14, 11, 14, mats.anodizedDark);
  boxMat(staticDeckGroup, deckMidX, 11.4, rear + 10, deckSpanW - 20, 1.6, 10, mats.brushedSilver);
  for (const cx of laneCenters) {
    boxMat(staticDeckGroup, cx, 5.5, rear + 17.4, 52, 7.2, 2.4, mats.anodizedCharcoal);
    const port = new T.Mesh(new T.CylinderGeometry(2.0, 2.0, 2.4, 12), mats.copperAccent);
    port.rotation.x = Math.PI / 2;
    port.position.set(cx - 16, 5.5, rear + 18.8);
    port.userData.noShadow = true;
    port.castShadow = false;
    staticDeckGroup.add(port);
    boxMat(staticDeckGroup, cx + 10, 5.5, rear + 18.7, 16, 3.6, 1.6, mats.trimDark);
  }

  // Industrial anodized gantry frame with chrome guideways & articulated drag chain
  OpenPrepRobotics.buildGantryFrame(T, mats, root, bounds);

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

  // 4 Slide-out CNC anodized deck lane drawers with laser-etched SBS pockets, pins & stainless pull bars
  const drawers = new Map();
  const handles = [];
  const laneOf = (slot) => drawers.get(slot.split("-")[0]);
  const slotPinGeo = new T.CylinderGeometry(1.4, 1.8, 3.0, 10);
  const railScrewGeo = new T.CylinderGeometry(1.5, 1.5, 0.9, 8);
  for (const key of Object.keys(DEVICE.slots)) {
    const id = key.split("-")[0];
    if (drawers.has(id)) continue;
    const x = model.center(key)[0];
    const group = new T.Group();
    root.add(group);
    const drawer = { group, target: 0, from: 0, since: 0 };
    drawers.set(id, drawer);

    // Collect exact slot footprints on this lane so engraved deck pockets match 1:1
    const laneSlotSpecs = Object.entries(DEVICE.slots)
      .filter(([sk]) => sk.split("-")[0] === id)
      .map(([sk, sa]) => {
        const sc = model.center(sk);
        return { key: sk, dx: sc[0] - x, z: sc[2], w: sa.Length, d: sa.Width };
      });

    // Solid anodized drawer plate body + laser-etched CNC top deck surface (generous depth clearance to prevent Z-fighting)
    boxMat(group, x, -2.8, 183, 139.6, 4.8, 685, mats.anodizedCharcoal);
    const laneTex = OpenPrepMaterials.createDeckLaneTexture(T, id, laneSlotSpecs);
    const laneDeckMat = new T.MeshPhysicalMaterial({
      color: 0xffffff,
      map: laneTex,
      metalness: 0.68,
      roughness: 0.38,
      clearcoat: 0.10,
      clearcoatRoughness: 0.36,
      roughnessMap: mats.textures.brushedRoughness,
      bumpMap: mats.textures.brushedBump,
      bumpScale: 0.16,
      envMapIntensity: 1.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const surface = new T.Mesh(new T.PlaneGeometry(140.4, 685), laneDeckMat);
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(x, 0.04, 183);
    surface.receiveShadow = true;
    group.add(surface);

    // Subtle dark recessed lane gap rails & chamfered stainless guide bars + socket bolts
    const screwPts = [];
    for (const offset of [-64, 64]) {
      boxMat(staticDeckGroup, x + offset, -8, 172, 10, 6, 708, mats.anodizedDark);
      boxMat(group, x + offset, -2.2, 183, 9.4, 5.2, 685, mats.brushedSilver);
      boxMat(group, x + offset * 1.07, 0.45, 183, 2.2, 1.0, 682, mats.anodizedDark);
      for (let sz = -132; sz <= 496; sz += 78) {
        screwPts.push([x + offset, 0.55, sz]);
      }
    }
    const laneScrews = new T.InstancedMesh(railScrewGeo, mats.chromeRail, screwPts.length);
    laneScrews.userData.noShadow = true;
    laneScrews.castShadow = false;
    const sm = new T.Matrix4();
    screwPts.forEach((p, idx) => {
      sm.makeTranslation(p[0], p[1], p[2]);
      laneScrews.setMatrixAt(idx, sm);
    });
    group.add(laneScrews);

    // Precision stainless corner alignment dowel pins framing each SBS station
    const pinPts = [];
    for (const s of laneSlotSpecs) {
      const px = x + s.dx;
      const hx = s.w / 2 + 2.4;
      const hz = s.d / 2 + 2.4;
      pinPts.push([px - hx, 1.5, s.z - hz], [px + hx, 1.5, s.z - hz], [px - hx, 1.5, s.z + hz], [px + hx, 1.5, s.z + hz]);
    }
    if (pinPts.length) {
      const pins = new T.InstancedMesh(slotPinGeo, mats.machinedBlockSilver, pinPts.length);
      pins.userData.noShadow = true;
      pins.castShadow = false;
      pinPts.forEach((p, idx) => {
        sm.makeTranslation(p[0], p[1], p[2]);
        pins.setMatrixAt(idx, sm);
      });
      group.add(pins);
    }

    // Precision machined front stainless & dark-anodized drawer bezel + ergonomic CNC pull handle
    boxMat(group, x, -2.2, 526.2, 139.6, 5.4, 3.2, mats.brushedSilver);
    boxMat(group, x, 0.7, 524.5, 86, 1.4, 4.0, mats.anodizedDark);

    const handleGroup = new T.Group();
    handleGroup.position.set(x, -1.0, 528.5);
    group.add(handleGroup);
    // Twin machined stainless standoffs + brushed titanium bar + recessed dark grip insert
    for (const sx of [-24, 24]) {
      boxMat(handleGroup, sx, 0, 4.2, 5.5, 4.8, 9.0, mats.anodizedDark);
      const bolt = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 1.2, 10), mats.chromeRail);
      bolt.position.set(sx, 2.6, 5.2);
      bolt.userData.noShadow = true;
      bolt.castShadow = false;
      handleGroup.add(bolt);
    }
    const pullBar = boxMat(handleGroup, 0, 0, 9.6, 58, 4.6, 4.8, mats.handleFinish);
    const gripInsert = boxMat(handleGroup, 0, 0.3, 11.4, 42, 2.2, 1.8, mats.anodizedDark);
    // Invisible generous hit proxy covering the entire CNC handle (Layer 2: raycast-only, 0 draw calls)
    const tab = new T.Mesh(
      new T.BoxGeometry(66, 12, 18),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    );
    tab.position.set(0, 1, 7.5);
    tab.userData.lane = id;
    tab.userData.noShadow = true;
    tab.castShadow = false;
    tab.layers.set(2);
    pullBar.userData.lane = id;
    gripInsert.userData.lane = id;
    handleGroup.add(tab);
    handles.push(tab);

    // Merge static drawer chassis & bezel meshes into ~4 draw calls per lane
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, group, {
      exclude: [surface, tab],
      mergeTransparent: false,
    });
  }
  window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, staticDeckGroup, { mergeTransparent: false });

  const drawersOut = () => {
    for (const d of drawers.values()) {
      if (d.target || d.group.position.z) return true;
    }
    return false;
  };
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

  // Build all deck slot modules using OpenPrepModules industrial builders
  for (const [key, a] of Object.entries(DEVICE.slots)) {
    const centerPos = model.center(key);
    const [x, , z] = centerPos;
    const kind = model.baseKey(key);
    const h = a.Height;
    let g;

    if (["high", "low"].includes(kind)) {
      g = OpenPrepModules.buildPlateCarrier(T, mats, kind, DEVICE.defs[kind], DEVICE.defs.reaction, key);
    } else if (kind === "trash") {
      g = OpenPrepModules.buildWasteBin(T, mats, a);
    } else if (kind === "pcr") {
      const pcr = OpenPrepModules.buildBioerPcr(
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
      const hs = OpenPrepModules.buildHeaterShaker(T, mats, a);
      g = hs.group;
      shakeStage = hs.shakeStage;
    } else {
      g = OpenPrepModules.buildTempControl(T, mats, a);
    }

    g.position.set(x, 0, z);
    g.userData.slot = key;
    laneOf(key).group.add(g);
    picks.push(g);
    itemGroups[key] = g;
    label(g, key, 0, h + 4, a.Width / 2 - 4);
  }

  // Build source plate, tip rack (with 96 individual translucent filter tips), deepwell stack & reaction plate
  const sourceBuild = OpenPrepModules.buildWellPlate(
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

  const tipBuild = OpenPrepModules.buildTipRack(
    T,
    mats,
    DEVICE.defs.tips,
    model.stations.tips,
    model,
    root,
  );
  const tipRack = tipBuild.group;
  const rackTips = tipBuild.rackTips;
  const tipSystem = tipBuild.tipSystem;
  laneOf(model.stations.tips).group.add(tipRack);
  picks.push(tipRack);

  // Slot 1-3: High Carrier (L1) + CNC Aluminum Deepwell Adapter D (L2) + 1.3 mL Deepwell Plate (L3)
  let deepAdapterGroup = null,
    deepPlateGroup = null;
  if (DEVICE.defs.deepAdapter && DEVICE.defs.deepPlate && model.stations.deep) {
    const loc = model.stations.deep;
    const dw = OpenPrepModules.buildDeepwellStack(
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

  const reactionBuild = OpenPrepModules.buildWellPlate(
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
    const sb = OpenPrepModules.buildStackerBank(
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
  const flexAxis = OpenPrepRobotics.buildFlex8Assembly(
    T,
    mats,
    root,
    bounds,
    model,
    openPrepCabinet,
    () => { dirty = true; },
  );
  const gripAxis = OpenPrepRobotics.buildGripperAssembly(
    T,
    mats,
    root,
    bounds,
    DEVICE.defs.reaction,
  );
  const { flex, shoes, motors = [], spindles, guides, tipLiquids, beamCenter, span } = flexAxis;
  const { grip, gripMast, fingers, mountX, gripWidth, scannerLedMat, scanBeam, scanLine } = gripAxis;

  // Apply any configured GLB overrides from window.OPENPREP_GLB_MANIFEST (zero 404s when empty)
  if (window.OPENPREP_GLB_MANIFEST) {
    OpenPrepModelSlots.applyManifest(T, window.OPENPREP_GLB_MANIFEST, () => {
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
  let inMachineView = false;
  let inLabView = true;
  let inVaultView = false;
  let vaultIsolated = false;
  let focusedLabwareLoadName = null;
  let screenFocused = false;
  let savedCamera = null;
  let camAnim = null;

  function setVaultIsolation(isolated) {
    const next = Boolean(isolated);
    if (vaultIsolated === next) return;
    vaultIsolated = next;
    // Hide foreground island workbench, researcher, laptop & OpenPrep housing/deck while inspecting the back-wall 3D vault
    labRoom.setForegroundHidden?.(next);
    for (const child of root.children) {
      if (child !== equipment.body) child.visible = !next;
    }
    for (const child of equipment.body.children) {
      if (child !== labRoom.group && !child.isLight) child.visible = !next;
    }
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
  }

  function getActiveMaxPolar() {
    return inVaultView || focusedLabwareLoadName ? MAX_POLAR_VAULT : MAX_POLAR_DEFAULT;
  }

  function setCameraPrecision(closeUp) {
    const nextNear = closeUp ? 2 : 18;
    const nextMinDist = closeUp ? 55 : 160;
    const nextMaxPolar = closeUp || inVaultView ? MAX_POLAR_VAULT : MAX_POLAR_DEFAULT;
    if (camera.near !== nextNear) {
      camera.near = nextNear;
      camera.updateProjectionMatrix();
    }
    controls.minDistance = nextMinDist;
    controls.maxPolarAngle = nextMaxPolar;
  }

  controls.addEventListener("change", () => {
    dirty = true;
  });
  controls.addEventListener("start", () => {
    if (camAnim && (camAnim.mode === "view" || camAnim.mode === "follow")) {
      camAnim = null;
      controls.maxPolarAngle = getActiveMaxPolar();
      if (follow && lastState) {
        const key = follow === "auto" ? lastState.tool : follow;
        focusLast = getFollowPose(lastState, key, bankDetail).point.clone();
      }
      dirty = true;
    }
  });

  function getLabPose() {
    const target = labRoom.roomCenter.clone();
    const dist = fitDist(10200, 7450, 1.04);
    // Symmetric front-left 45° architectural isometric angle matching Concept 3!
    const dir = new T.Vector3(-0.662, 0.368, 0.652).normalize();
    return { target, pos: target.clone().addScaledVector(dir, dist) };
  }

  function getMachinePose() {
    const target = new T.Vector3(465, 365, 165);
    const dist = fitDist(1620, 1200, 1.12);
    const dir = new T.Vector3(-0.18, 0.14, 0.97).normalize();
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
      controls.maxPolarAngle = getActiveMaxPolar();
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
        controls.maxPolarAngle = MAX_POLAR_VAULT;
        controls.enabled = false;
      } else {
        controls.maxPolarAngle = getActiveMaxPolar();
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
          inLabView = Boolean(savedCamera.inLabView);
        }
        savedCamera = null;
        onScreenFocus?.("idle");
      } else {
        onScreenFocus?.("transform", getScreenTransform());
      }
      return;
    }
    controls.maxPolarAngle = Math.max(MAX_POLAR_VAULT, controls.maxPolarAngle);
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

  const _hsCamDir = new T.Vector3();
  const _hsWorldPos = new T.Vector3();
  const _projVec = new T.Vector3();
  const _camSpaceVec = new T.Vector3();

  function getDoorHotspots() {
    const hidden = {
      upper: { visible: false },
      lower: { visible: false },
      screen: { visible: false },
      vault: { visible: false },
    };
    if (!equipment.body.visible || screenFocused || camAnim) return hidden;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return hidden;
    camera.updateMatrixWorld();
    _hsCamDir.copy(camera.position).sub(controls.target).normalize();
    if (_hsCamDir.z <= 0.05) return hidden;
    const projectAnchor = (anchor, open) => {
      anchor.getWorldPosition(_hsWorldPos);
      _hsWorldPos.project(camera);
      const x = ((_hsWorldPos.x + 1) / 2) * w;
      const y = ((1 - _hsWorldPos.y) / 2) * h;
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
      upper: inVaultView ? { visible: false } : projectAnchor(equipment.doorAnchors.upper, equipment.upperOpen),
      lower: inVaultView ? { visible: false } : projectAnchor(equipment.doorAnchors.lower, equipment.lowerTargetOpen),
      screen: inVaultView ? { visible: false } : projectAnchor(equipment.doorAnchors.screen, false),
      vault: labVault && !inVaultView ? projectAnchor(labVault.hotspotAnchor, false) : { visible: false },
      lanes,
    };
  }

  function getScreenTransform() {
    const doors = getDoorHotspots();
    if (!equipment.body.visible || vaultIsolated) return { visible: false, doors };
    const [cx, cy, cz] = equipment.screenPose.center;
    const hw = equipment.screenPose.width / 2;
    const hh = equipment.screenPose.height / 2;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return { visible: false, doors };
    camera.updateMatrixWorld();
    // Screen faces +Z; hide overlay when camera is behind or coplanar with the screen plane
    if (camera.position.z <= cz + 2) return { visible: false, doors };
    const proj = (x, y, z) => {
      _camSpaceVec.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      if (_camSpaceVec.z >= -camera.near) return null;
      _projVec.set(x, y, z).project(camera);
      return [((_projVec.x + 1) / 2) * w, ((1 - _projVec.y) / 2) * h];
    };
    const p0 = proj(cx - hw, cy + hh, cz);
    const p1 = proj(cx + hw, cy + hh, cz);
    const p2 = proj(cx - hw, cy - hh, cz);
    const p3 = proj(cx + hw, cy - hh, cz);
    if (!p0 || !p1 || !p2 || !p3) return { visible: false, doors };
    const [x0, y0] = p0;
    const [x1, y1] = p1;
    const [x2, y2] = p2;
    const [x3, y3] = p3;
    // Verify front-facing convex quad in screen coordinates (Y-down clockwise)
    const c0 = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    const c1 = (x3 - x1) * (y0 - y1) - (y3 - y1) * (x0 - x1);
    const c2 = (x0 - x2) * (y3 - y2) - (y0 - y2) * (x3 - x2);
    const c3 = (x2 - x3) * (y1 - y3) - (y2 - y3) * (x1 - x3);
    if (c0 <= 20 || c1 <= 20 || c2 <= 20 || c3 <= 20) return { visible: false, doors };
    // Exact 4-corner projective homography mapping [0, W] x [0, H] -> (p0, p1, p2, p3)
    const dx1 = x1 - x3;
    const dy1 = y1 - y3;
    const dx2 = x2 - x3;
    const dy2 = y2 - y3;
    const dx3 = x0 - x1 + x3 - x2;
    const dy3 = y0 - y1 + y3 - y2;
    const det = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(det) < 1e-6) return { visible: false, doors };
    const g = (dx3 * dy2 - dx2 * dy3) / det;
    const hp = (dx1 * dy3 - dx3 * dy1) / det;
    if (1 + g <= 1e-4 || 1 + hp <= 1e-4 || 1 + g + hp <= 1e-4) {
      return { visible: false, doors };
    }
    const a = x1 - x0 + g * x1;
    const b = x2 - x0 + hp * x2;
    const d = y1 - y0 + g * y1;
    const e = y2 - y0 + hp * y2;
    const W = 1024;
    const H = 656;
    const m0 = a / W;
    const m1 = d / W;
    const m3 = g / W;
    const m4 = b / H;
    const m5 = e / H;
    const m7 = hp / H;
    const axisAligned =
      Math.abs(g) < 1e-4 &&
      Math.abs(hp) < 1e-4 &&
      Math.abs(m1) < 0.0015 &&
      Math.abs(m4) < 0.0015;
    return {
      visible: true,
      doors,
      axisAligned,
      matrix: [m0, m1, m4, m5, x0, y0],
      matrix3d: [
        m0, m1, 0, m3,
        m4, m5, 0, m7,
        0, 0, 1, 0,
        x0, y0, 0, 1,
      ],
    };
  }

  function focusScreen() {
    if (screenFocused || camAnim?.mode === "enter") return;
    const prevBodyVisible = equipment.body.visible;
    const prevInMachineView = inMachineView;
    const prevInLabView = inLabView;
    follow = null;
    focusLast = null;
    followToolKey = null;
    inMachineView = false;
    inLabView = false;
    equipment.body.visible = true;
    savedCamera = {
      pos: camera.position.clone(),
      target: controls.target.clone(),
      bodyVisible: prevBodyVisible,
      inMachineView: prevInMachineView,
      inLabView: prevInLabView,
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
    const fallback = getLabPose();
    const restore = savedCamera || {
      target: fallback.target,
      pos: fallback.pos,
      bodyVisible: true,
      inMachineView: false,
      inLabView: true,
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
        controls.maxPolarAngle = getActiveMaxPolar();
        controls.enabled = true;
        if (savedCamera) {
          equipment.body.visible = savedCamera.bodyVisible;
          inMachineView = savedCamera.inMachineView;
          inLabView = Boolean(savedCamera.inLabView);
        }
        controls.update();
        savedCamera = null;
        onScreenFocus?.("idle");
      } else {
        controls.maxPolarAngle = getActiveMaxPolar();
        controls.enabled = true;
        controls.update();
      }
    }
    return true;
  }

  function focus(which, detail = false) {
    cancelScreenFocus(false, { restoreControls: false });
    inMachineView = false;
    inLabView = false;
    inVaultView = false;
    focusedLabwareLoadName = null;
    setVaultIsolation(false);
    setCameraPrecision(false);
    if (labVault?.hoveredLoadName) {
      labVault.setHovered(null);
      onLabwareEvent?.({ type: "hoverItem", loadName: null });
    }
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

  function viewLab(immediate = false) {
    focus(null);
    inLabView = true;
    equipment.body.visible = true;
    const { pos, target } = getLabPose();
    animateCameraTo({ toPos: pos, toTarget: target, duration: 720, mode: "view", immediate });
  }

  function viewMachine(immediate = false) {
    focus(null);
    inMachineView = true;
    equipment.body.visible = true;
    const { pos, target } = getMachinePose();
    animateCameraTo({ toPos: pos, toTarget: target, duration: 680, mode: "view", immediate });
  }

  function viewLaptop(immediate = false) {
    focus(null);
    equipment.body.visible = true;
    const { target, normal, width, height } = labRoom.getLaptopPose();
    const dist = fitDist(width, height, 1.48);
    const pos = target.clone().addScaledVector(normal, dist);
    pos.y += 28;
    animateCameraTo({ toPos: pos, toTarget: target, duration: 680, mode: "view", immediate });
  }

  function getVaultPanelFraction() {
    const w = host.clientWidth || window.innerWidth || 1280;
    return w <= 860 ? 0 : Math.min(0.46, 444 / w);
  }

  function viewVault(immediate = false, opts = {}) {
    if (!labVault) return;
    focus(null);
    inVaultView = true;
    focusedLabwareLoadName = null;
    equipment.body.visible = true;
    setVaultIsolation(true);
    if (!opts.keepSelection) labVault.setSelected(null);
    setCameraPrecision(false);
    const panelFrac = opts.panelFraction ?? getVaultPanelFraction();
    const { target, normal, width, height } = labVault.getVaultPose(panelFrac);
    const dist = fitDist(width, height, 1.15);
    const pos = target.clone().addScaledVector(normal, dist);
    animateCameraTo({ toPos: pos, toTarget: target, duration: 720, mode: "view", immediate });
    dirty = true;
  }

  function focusLabwareItem(loadName, immediate = false, opts = {}) {
    if (!labVault || !loadName) return;
    focus(null);
    inVaultView = true;
    focusedLabwareLoadName = loadName;
    equipment.body.visible = true;
    setVaultIsolation(true);
    labVault.setSelected(loadName);
    setCameraPrecision(true);
    const panelFrac = opts.panelFraction ?? getVaultPanelFraction();
    const pose = labVault.getItemPose(loadName, panelFrac);
    if (!pose) return;
    const dist = Math.max(95, fitDist(pose.width, pose.height, 1.24));
    const pos = pose.target.clone().addScaledVector(pose.normal, dist);
    animateCameraTo({ toPos: pos, toTarget: pose.target, duration: 640, mode: "view", immediate });
    dirty = true;
  }

  function clearLabwareSelection() {
    focusedLabwareLoadName = null;
    if (labVault) {
      labVault.setSelected(null);
      labVault.setHovered(null);
    }
    setVaultIsolation(false);
    setCameraPrecision(false);
    dirty = true;
  }

  function setLabwareFilter(matchedLoadNamesOrNull) {
    if (!labVault) return;
    labVault.setFilterMatches(matchedLoadNamesOrNull);
    dirty = true;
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

  let _cachedMachineDist = 0;
  let cachedHostRect = null;
  function refreshHostRect() {
    cachedHostRect = host.getBoundingClientRect();
  }
  function resize() {
    dirty = true;
    _cachedMachineDist = 0;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    refreshHostRect();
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
    if (inLabView || inMachineView) {
      const { pos, target } = inLabView ? getLabPose() : getMachinePose();
      if (camAnim?.mode === "view") {
        camAnim.toPos.copy(pos);
        camAnim.toTarget.copy(target);
      } else if (!camAnim) {
        camera.position.copy(pos);
        controls.target.copy(target);
        camera.lookAt(target);
      }
    } else if (inVaultView && labVault && !camAnim) {
      const panelFrac = getVaultPanelFraction();
      const pose = focusedLabwareLoadName
        ? labVault.getItemPose(focusedLabwareLoadName, panelFrac)
        : labVault.getVaultPose(panelFrac);
      if (pose) {
        const dist = focusedLabwareLoadName
          ? Math.max(95, fitDist(pose.width, pose.height, 1.24))
          : fitDist(pose.width, pose.height, 1.12);
        camera.position.copy(pose.target).addScaledVector(pose.normal, dist);
        controls.target.copy(pose.target);
        camera.lookAt(pose.target);
      }
    }
    controls.update();
    onScreenFocus?.("transform", getScreenTransform());
  }
  new ResizeObserver(resize).observe(host);
  resize();
  viewLab(true);

  let start;
  const _ray = new T.Raycaster();
  const _ray2 = new T.Raycaster();
  _ray2.layers.set(2);
  const _ndc = new T.Vector2();
  const _machineHitArr = equipment.machineHitbox ? [equipment.machineHitbox] : null;
  const _vaultHitArr = labVault ? [labVault.cabinetHitbox] : null;

  function makeRay(e) {
    const r = cachedHostRect && cachedHostRect.width > 0 ? cachedHostRect : (cachedHostRect = host.getBoundingClientRect());
    _ndc.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2,
    );
    _ray.setFromCamera(_ndc, camera);
    _ray2.setFromCamera(_ndc, camera);
    return _ray;
  }
  function isZoomedOutForMachineFocus() {
    if (!equipment.body.visible || screenFocused || camAnim) return false;
    if (!_cachedMachineDist) {
      const machinePose = getMachinePose();
      _cachedMachineDist = machinePose.pos.distanceTo(machinePose.target);
    }
    const curDist = camera.position.distanceTo(controls.target);
    return inLabView || curDist > _cachedMachineDist * 1.22;
  }
  function clearVaultHover() {
    if (labVault?.hoveredLoadName) {
      labVault.setHovered(null);
      dirty = true;
      onLabwareEvent?.({ type: "hoverItem", loadName: null });
    }
  }
  function canPickVaultItems() {
    if (!labVault || !equipment.body.visible || screenFocused || camAnim) return false;
    return inVaultView || camera.position.distanceTo(controls.target) < 4200;
  }
  renderer.domElement.onpointerleave = () => {
    clearVaultHover();
  };
  renderer.domElement.onpointermove = (e) => {
    if (!equipment.body.visible || screenFocused || camAnim) {
      clearVaultHover();
      if (renderer.domElement.style.cursor) renderer.domElement.style.cursor = "";
      return;
    }
    const ray = makeRay(e);
    const hitScreen = !inVaultView && ray.intersectObjects(equipment.screenTargets, false)[0];
    const hitHandle = !inVaultView && equipment.lowerOpen && _ray2.intersectObjects(handles, false)[0];

    // Check individual 3D labware items on the vault when in vault mode or zoomed close (Layer 2 fast hitboxes)
    const hitVaultItem = canPickVaultItems()
      ? _ray2.intersectObjects(labVault.itemHitboxes, false)[0]
      : null;

    if (hitVaultItem && !hitScreen && !hitHandle) {
      const ln = hitVaultItem.object.userData.labwareLoadName;
      if (labVault.setHovered(ln)) dirty = true;
      const rect = cachedHostRect || host.getBoundingClientRect();
      onLabwareEvent?.({
        type: "hoverItem",
        loadName: ln,
        meta: labVault.getSlotMeta(ln),
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
      if (renderer.domElement.style.cursor !== "pointer") renderer.domElement.style.cursor = "pointer";
      return;
    }

    clearVaultHover();

    const hitMachine =
      !inVaultView &&
      isZoomedOutForMachineFocus() &&
      (_machineHitArr
        ? _ray2.intersectObjects(_machineHitArr, false)[0]
        : ray.intersectObjects(equipment.machineTargets, true)[0]);
    const hitVaultCabinet =
      _vaultHitArr &&
      !inVaultView &&
      _ray2.intersectObjects(_vaultHitArr, false)[0];
    const nextCursor = hitScreen || hitHandle || hitMachine || hitVaultCabinet ? "pointer" : "";
    if (renderer.domElement.style.cursor !== nextCursor) renderer.domElement.style.cursor = nextCursor;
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
    if (equipment.body.visible && !inVaultView) {
      const screenHit = ray.intersectObjects(equipment.screenTargets, false)[0];
      if (screenHit) {
        focusScreen();
        return;
      }
    }
    if (equipment.body.visible && equipment.lowerOpen && !inVaultView) {
      const hit = _ray2.intersectObjects(handles, false)[0];
      if (hit) {
        const firstVis = ray.intersectObjects(root.children, true).find((h) => h.object.isMesh && h.object.visible);
        if (!firstVis || firstVis.distance >= hit.distance - 22) {
          toggleLane(hit.object.userData.lane);
          return;
        }
      }
    }
    // Picking one of the 67 consumables directly in the 3D vault!
    if (canPickVaultItems()) {
      const itemHit = _ray2.intersectObjects(labVault.itemHitboxes, false)[0];
      if (itemHit) {
        const ln = itemHit.object.userData.labwareLoadName;
        focusLabwareItem(ln);
        onViewChange?.("vaultView");
        onLabwareEvent?.({
          type: "selectItem",
          loadName: ln,
          meta: labVault.getSlotMeta(ln),
        });
        return;
      }
    }
    // Comparing machine vs labware vault click priority from lab overview
    if (equipment.body.visible && !inVaultView) {
      const machineHit = isZoomedOutForMachineFocus()
        ? (_machineHitArr
            ? _ray2.intersectObjects(_machineHitArr, false)[0]
            : ray.intersectObjects(equipment.machineTargets, true)[0])
        : null;
      const vaultHit = _vaultHitArr
        ? _ray2.intersectObjects(_vaultHitArr, false)[0]
        : null;
      if (machineHit && (!vaultHit || machineHit.distance <= vaultHit.distance)) {
        viewMachine();
        onViewChange?.("machineView");
        return;
      }
      if (vaultHit) {
        viewVault();
        onViewChange?.("vaultView");
        onLabwareEvent?.({ type: "openVault" });
        return;
      }
    }
    let hit = ray.intersectObjects(picks, true)[0]?.object;
    while (hit && !hit.userData.slot) hit = hit.parent;
    if (hit && !equipment.body.visible) select(hit.userData.slot);
  };

  // Enable cast/receive shadows on solid meshes (preserve opt-outs on glass, stickers, micro-fasteners, hitboxes & floor)
  root.traverse((obj) => {
    if (obj.isMesh) {
      const isHitboxLayer = obj.layers && (obj.layers.mask & 1) === 0;
      if (isHitboxLayer || obj.userData?.noShadow || obj.castShadow === false || obj.material?.transparent) {
        obj.castShadow = false;
      } else {
        obj.castShadow = true;
      }
      if (!isHitboxLayer && obj.receiveShadow !== false && !obj.material?.transparent) {
        obj.receiveShadow = true;
      }
    }
  });

  // Offscreen orthographic slot-stack preview renderer (skipped when stack drawer is hidden!)
  const preview = document.getElementById("stackModel");
  const previewContext = preview.getContext("2d");
  const stackPaneEl = preview?.closest?.('[data-drawer="stack"]') || null;
  const drawerEl = document.getElementById("sideDrawer");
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

  let tipsNeedSync = true;
  function syncTipsFromState(s) {
    if (!tipSystem || !s) return;
    const { tipLength, tipOverlap } = DEVICE.defs.tips.parameters;
    const tipLaneZ = laneOf(model.stations.tips).group.position.z;
    const trashLaneZ = laneOf(model.stations.trash).group.position.z;
    const [fx, , fy] = s.arms.flex;
    const homes = tipSystem.homes;
    for (let i = 0; i < homes.length; i++) {
      const h = homes[i];
      tipSystem.setTransform(i, h[0], h[1], h[2] + tipLaneZ, 0, 1);
    }
    for (let i = 0; i < s.channels.length; i++) {
      const c = s.channels[i];
      if (c.tip) {
        const rec = rackTips.get(c.tipWell);
        if (rec) tipSystem.setTransform(rec.index, fx, s.nozzleZ[i] + tipOverlap, fy + s.lanes[i], 0, 1);
      }
    }
    for (let i = 0; i < s.discardedTips.length; i++) {
      const dropped = s.discardedTips[i];
      const rec = rackTips.get(s.channels[dropped.index].tipWell);
      if (!rec) continue;
      const angle = dropped.progress * Math.PI * 0.43;
      const rimAtRelease = dropped.height + tipOverlap;
      const finalRim = 12 + Math.cos(angle) * tipLength;
      tipSystem.setTransform(
        rec.index,
        dropped.x + dropped.progress * 5,
        rimAtRelease + (finalRim - rimAtRelease) * dropped.progress ** 2,
        dropped.z + trashLaneZ,
        angle,
        1,
      );
    }
    tipSystem.commit();
    tipsNeedSync = false;
  }

  function drawSlotPreview(s, expanded = false) {
    if (!expanded && stackPaneEl && (stackPaneEl.hidden || (drawerEl && drawerEl.hidden))) return;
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
    const showInstancedTips = Boolean(isTips && !isStackBay && tipSystem);
    try {
      if (showInstancedTips) {
        const removedSet = new Set(s.removed);
        const tipLaneZ = laneOf(model.stations.tips).group.position.z;
        const tipLift = expanded ? lift : 0;
        for (let i = 0; i < tipSystem.keys.length; i++) {
          const well = tipSystem.keys[i];
          const h = tipSystem.homes[i];
          if (removedSet.has(well)) {
            tipSystem.setTransform(i, h[0], h[1], h[2] + tipLaneZ, 0, 0);
          } else {
            tipSystem.setTransform(i, h[0], h[1] + tipLift, h[2] + tipLaneZ, 0, 1);
          }
        }
        tipSystem.commit();
        for (const m of tipSystem.meshes) {
          meshes.push(m);
          m.layers.enable(1);
        }
      }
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
      if (showInstancedTips) syncTipsFromState(s);
    }
  }

  const dummy = new T.Object3D();
  let prev = "";
  let shadowSkipCounter = 0;
  let paused = false;
  let assetsSettled = false;
  let resolveReady = null;
  const whenReady = new Promise((resolve) => {
    resolveReady = resolve;
  });
  Promise.race([
    labRoom.researcherReady || Promise.resolve(),
    new Promise((resolve) => setTimeout(resolve, 4500)),
  ]).then(() => {
    assetsSettled = true;
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
    window.__openPrepBoot?.setStage?.("assets", 94, "CALIBRATING SHADERS · 渲染首帧平面反射与液态玻璃光学…");
  });

  function setPaused(flag) {
    paused = Boolean(flag);
    if (!paused) dirty = true;
  }

  function update(s, uiState = null) {
    if (paused) return;
    const now = performance.now();
    const doorMoved = equipment.advanceDoor(now);
    const drawerMoved = advanceDrawers(now);
    const vaultBuilt = labVault ? labVault.tickBuild(5) : false;
    const vaultMoved = labVault ? labVault.tickAnimations() : false;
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
    const stateMoved = s !== lastState || s.elapsed !== lastElapsed;
    if (
      !dirty &&
      !damped &&
      !drawerMoved &&
      !doorMoved &&
      !vaultBuilt &&
      !vaultMoved &&
      !camMoved &&
      !uiChanged &&
      !stateMoved
    )
      return;
    lastState = s;
    lastElapsed = s.elapsed;
    lastUiSig = uiSig;
    const geometryMoved = doorMoved || drawerMoved || stateMoved;
    if (geometryMoved) {
      shadowSkipCounter = (shadowSkipCounter + 1) % 2;
      if (shadowSkipCounter === 0 || !damped) renderer.shadowMap.needsUpdate = true;
    }

    if (equipment.body.visible) {
      equipment.update(s, uiState || undefined);
      labRoom.update(s, uiState || undefined);
    }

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

    if (geometryMoved || tipsNeedSync) {
      syncTipsFromState(s);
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
    gripAxis.bridge.visible = !vaultIsolated && focusedTool !== "flex";
    flexAxis.bridge.visible = !vaultIsolated && focusedTool !== "grip";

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
    const sig = `${s.removed.length}|${s.channels.map((c) => `${c.sourceWell}:${c.destWell}:${c.src.toFixed(1)},${c.dst.toFixed(1)}`).join(";")}`;
    if (sig !== prev) {
      prev = sig;
      const def = DEVICE.defs.reaction;
      const colEmpty = new T.Color(0xc4cfd6);
      const colSource = new T.Color(0x00a8d6);
      const colDest = new T.Color(0x0ca67e);
      for (const [k, { mesh, keys }] of Object.entries(wellGfx)) {
        const activeCol = k === "source" ? colSource : colDest;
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
            mesh.setColorAt(i, colEmpty);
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
          mesh.setColorAt(i, activeCol);
        });
        mesh.instanceColor.needsUpdate = true;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }

    drawSlotPreview(s);
    if (expandedOpen) drawSlotPreview(s, true);
    if (equipment.body.visible) {
      labRoom.renderReflection(renderer, scene, camera, root, equipment.body, {
        forceDirty: doorMoved || vaultBuilt || vaultMoved,
        vaultIsolated,
      });
    }
    postFx.render(scene, camera);
    const isAnimating = Boolean(camAnim || damped || doorMoved || drawerMoved || vaultMoved || uiState?.playing);
    window.OpenPrepLiquidGlass?.notifySceneRendered({ animating: isAnimating });
    onScreenFocus?.("transform", getScreenTransform());
    dirty = false;
    if (assetsSettled && resolveReady) {
      const done = resolveReady;
      resolveReady = null;
      done();
    }
  }

  function toggleDoor(which) {
    if (which === "lower" && drawersOut()) return true;
    return equipment.toggleDoor(which);
  }

  // Expose GLB override helper on window for quick drop-in CAD/Blender replacement
  window.openPrepScene = {
    loadGlbSlot: (slotId, urlOrBuffer) =>
      OpenPrepModelSlots.loadIntoSlot(T, slotId, urlOrBuffer, () => {
        renderer.shadowMap.needsUpdate = true;
        dirty = true;
      }),
    restoreGlbSlot: (slotId) =>
      OpenPrepModelSlots.restoreFallback(slotId, () => {
        renderer.shadowMap.needsUpdate = true;
        dirty = true;
      }),
    listGlbSlots: () => OpenPrepModelSlots.listSlots(),
    setPostFx: (flag) => {
      postFx.setEnabled(flag);
      dirty = true;
    },
    markDirty: () => {
      dirty = true;
    },
  };

  return {
    update,
    whenReady,
    setPaused,
    markDirty: () => {
      dirty = true;
    },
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
    viewLab,
    viewLaptop,
    viewVault,
    focusLabwareItem,
    clearLabwareSelection,
    setLabwareFilter,
    get inVaultView() { return inVaultView; },
    get focusedLabwareLoadName() { return focusedLabwareLoadName; },
    labVault,
    viewCarriers,
    viewMachine,
    viewModules,
    viewPcr,
    viewStacks,
  };
}
