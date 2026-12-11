// 3D Cleanroom Labware Vault (6 illuminated shelves holding all 67 real-scale OpenPrep consumables)
window.OpenPrepLabVault = (() => {
  const getCatalog = () =>
    typeof LABWARE_CATALOG !== "undefined" ? LABWARE_CATALOG : window.LABWARE_CATALOG;
  const getLabware3D = () =>
    typeof Labware3D !== "undefined" ? Labware3D : window.Labware3D;
  const getDetailModel = () =>
    typeof LabwareDetailModel !== "undefined" ? LabwareDetailModel : window.LabwareDetailModel;

  function makeCanvas(width, height, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    draw(ctx, width, height);
    return canvas;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function createBeveledBoxGeo(T, w, h, d, radius = 4, bevel = 2.0) {
    const rw = Math.max(2, w - bevel * 2);
    const rh = Math.max(2, h - bevel * 2);
    const rd = Math.max(1, d - bevel * 2);
    const r = Math.min(radius, rw * 0.45, rh * 0.45);
    const shape = new T.Shape();
    shape.moveTo(-rw / 2 + r, -rh / 2);
    shape.lineTo(rw / 2 - r, -rh / 2);
    shape.quadraticCurveTo(rw / 2, -rh / 2, rw / 2, -rh / 2 + r);
    shape.lineTo(rw / 2, rh / 2 - r);
    shape.quadraticCurveTo(rw / 2, rh / 2, rw / 2 - r, rh / 2);
    shape.lineTo(-rw / 2 + r, rh / 2);
    shape.quadraticCurveTo(-rw / 2, rh / 2, -rw / 2, rh / 2 - r);
    shape.lineTo(-rw / 2, -rh / 2 + r);
    shape.quadraticCurveTo(-rw / 2, -rh / 2, -rw / 2 + r, -rh / 2);
    const geo = new T.ExtrudeGeometry(shape, {
      depth: rd,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
      curveSegments: 6,
    });
    geo.translate(0, 0, -rd / 2);
    geo.computeVertexNormals();
    return geo;
  }

  function buildShelfPlan(catalogItems) {
    const byCat = {
      tipRack: [],
      wellPlate: [],
      aluminumBlock: [],
      reservoir: [],
      tube: [],
      adapter: [],
      other: [],
    };
    for (const def of catalogItems) {
      const cat = def?.metadata?.displayCategory || "other";
      if (byCat[cat]) byCat[cat].push(def);
      else byCat.other.push(def);
    }

    // Sort each category nicely so similar volumes / sizes sit neatly together
    const sortByName = (a, b) =>
      String(a?.displayNameZh || a?.parameters?.loadName || "").localeCompare(
        String(b?.displayNameZh || b?.parameters?.loadName || ""),
        "zh-CN",
      );
    for (const list of Object.values(byCat)) list.sort(sortByName);

    // Split adapters cleanly into upper (10) & lower (rest, prioritizing taller carriers on lower shelf)
    const adaptersSorted = [...byCat.adapter].sort((a, b) => {
      const ha = Number(a?.dimensions?.zDimension || 0);
      const hb = Number(b?.dimensions?.zDimension || 0);
      return ha - hb;
    });
    const splitIdx = Math.ceil(adaptersSorted.length / 2);
    const adapterUpper = adaptersSorted.slice(0, splitIdx);
    const adapterLower = adaptersSorted.slice(splitIdx);

    return [
      {
        index: 0,
        code: "01",
        title: "吸头",
        subtitle: "TIP RACKS",
        categories: ["tipRack"],
        accentHex: "#2ee8d0",
        items: byCat.tipRack,
      },
      {
        index: 1,
        code: "02",
        title: "孔板",
        subtitle: "WELL PLATES",
        categories: ["wellPlate"],
        accentHex: "#4cc9ff",
        items: byCat.wellPlate,
      },
      {
        index: 2,
        code: "03",
        title: "铝块 · 试剂槽",
        subtitle: "BLOCKS & RES",
        categories: ["aluminumBlock", "reservoir"],
        accentHex: "#7cd8ff",
        items: [...byCat.aluminumBlock, ...byCat.reservoir],
      },
      {
        index: 3,
        code: "04",
        title: "试管",
        subtitle: "TUBES",
        categories: ["tube"],
        accentHex: "#5ef2e6",
        items: byCat.tube,
      },
      {
        index: 4,
        code: "05",
        title: "适配器 · A",
        subtitle: "ADAPTERS A",
        categories: ["adapter"],
        accentHex: "#62baff",
        items: adapterUpper,
      },
      {
        index: 5,
        code: "06",
        title: "适配器 · B",
        subtitle: "ADAPTERS B",
        categories: ["adapter"],
        accentHex: "#46d8e8",
        items: [...adapterLower, ...byCat.other],
      },
    ];
  }

  function proxyColorForDef(def) {
    const profile = getLabware3D()?.resolveProfile?.(def);
    if (!profile) return 0x8ea4b8;
    if (profile.archetype === "tipRack") return profile.rackColor || 0x15d4c6;
    if (profile.archetype === "aluminumBlock") return 0xc8d4df;
    if (profile.archetype === "plateCarrier") return 0x3b4858;
    if (profile.archetype === "specializedAdapter") return 0x4b5c70;
    if (profile.archetype === "multiReservoir" || profile.archetype === "singleReservoir") return 0xb8dce8;
    if (profile.archetype === "singleTube") return 0x74d4ee;
    if (profile.archetype === "pcrHardShell") return 0xdce6f0;
    return 0xa8c6da;
  }

  const HEADER_LOGICAL_W = 3840;
  const HEADER_LOGICAL_H = 200;

  function paintHeaderCanvas(ctx, physW, physH, state = {}) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, physW, physH);
    ctx.scale(physW / HEADER_LOGICAL_W, physH / HEADER_LOGICAL_H);
    const w = HEADER_LOGICAL_W;
    const h = HEADER_LOGICAL_H;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0b1623");
    bg.addColorStop(0.5, "#102336");
    bg.addColorStop(1, "#0b1623");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Crisp top & bottom cyan hairlines
    ctx.fillStyle = "rgba(88, 224, 245, 0.48)";
    ctx.fillRect(42, 12, w - 84, 4);
    ctx.fillStyle = "rgba(88, 224, 245, 0.24)";
    ctx.fillRect(42, h - 16, w - 84, 3);

    // Left hexagonal brand mark (1:1 true-aspect strokes)
    ctx.save();
    ctx.translate(124, h / 2);
    ctx.strokeStyle = "#4fe6d8";
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const px = Math.cos(a) * 48;
      const py = Math.sin(a) * 48;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = "#4fe6d8";
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Large, crisp 1:1 true-aspect single-line title
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#e6f5ff";
    ctx.font = "700 106px 'PingFang SC', 'SF Pro Display', 'Inter', system-ui, sans-serif";
    ctx.fillText("OpenPrep 耗材库", 210, h * 0.52);

    // Right status pill (1:1 true-aspect typography)
    const total = state.total ?? 67;
    const matched = state.matched ?? total;
    const statusText = state.selectedName
      ? `当前选中 · ${state.selectedName}`
      : matched < total
        ? `已筛选 ${matched} / ${total} 款`
        : `共 ${total} 款耗材`;
    ctx.font = "600 68px 'PingFang SC', 'SF Pro Display', system-ui, sans-serif";
    const maxPillW = 1560;
    let label = statusText;
    while (ctx.measureText(label).width > maxPillW - 120 && label.length > 6) {
      label = label.slice(0, -2) + "…";
    }
    const pillW = Math.min(maxPillW, Math.max(500, ctx.measureText(label).width + 124));
    const pillH = 120;
    const pillX = w - pillW - 64;
    const pillY = (h - pillH) / 2;
    roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = state.selectedName ? "rgba(34, 212, 186, 0.22)" : "rgba(52, 168, 224, 0.16)";
    ctx.fill();
    ctx.strokeStyle = state.selectedName ? "rgba(86, 232, 216, 0.78)" : "rgba(104, 200, 238, 0.5)";
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.fillStyle = state.selectedName ? "#7cf5e6" : "#ccecff";
    ctx.textAlign = "center";
    ctx.fillText(label, pillX + pillW / 2, h * 0.52);
    ctx.restore();
  }

  function createLabVault(T, renderer, mats, roomConfig = {}) {
    const FLOOR_Y = roomConfig.floorY ?? -783;
    const ROOM_MIN_Z = roomConfig.roomMinZ ?? -2020;
    const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 8;
    const catalog = getCatalog();
    const catalogItems = Array.isArray(catalog?.items) ? catalog.items : [];
    const shelfPlan = buildShelfPlan(catalogItems);

    const group = new T.Group();
    group.name = "LabwareVault";

    // Frame group participates in reflections; itemsGroup is hidden during planar reflection passes for 60fps
    const frameGroup = new T.Group();
    frameGroup.name = "LabwareVaultFrame";
    const itemsGroup = new T.Group();
    itemsGroup.name = "LabwareVaultItems";
    group.add(frameGroup, itemsGroup);

    // Build vault cleanly in local space (X centered at 0, back at Z=0, front at Z=+VAULT_D)
    // Grand tall architectural showcase proportions (3.36m wide × 2.48m tall × 0.42m deep)
    const VAULT_W = roomConfig.vaultW ?? 3360;
    const VAULT_D = roomConfig.vaultD ?? 420;
    const VAULT_H = roomConfig.vaultH ?? 2480;
    const ITEM_SCALE = roomConfig.itemScale ?? 1.32;
    const VAULT_CX = 0;
    const VAULT_BACK_Z = 0;
    const VAULT_FRONT_Z = VAULT_D;
    const VAULT_CZ = VAULT_D / 2;

    if (Array.isArray(roomConfig.position)) {
      group.position.set(roomConfig.position[0], roomConfig.position[1], roomConfig.position[2]);
    } else {
      group.position.set(roomConfig.vaultCX ?? 760, 0, ROOM_MIN_Z + 38);
    }
    group.rotation.y = roomConfig.rotationY ?? 0;

    const TOE_H = 84;
    const BASE_H = 400;
    const SHOULDER_H = 52;
    const CAVITY_BOT_Y = FLOOR_Y + TOE_H + BASE_H + SHOULDER_H;
    const CROWN_H = 212;
    const CAVITY_TOP_Y = FLOOR_Y + VAULT_H - CROWN_H;
    const CAVITY_H = CAVITY_TOP_Y - CAVITY_BOT_Y;
    const PILLAR_W = 74;
    const INNER_W = VAULT_W - PILLAR_W * 2;
    const ITEM_SPAN_LEFT = VAULT_CX - INNER_W / 2 + 44;
    const ITEM_SPAN_RIGHT = VAULT_CX + INNER_W / 2 - 44;
    const ITEM_SPAN_W = ITEM_SPAN_RIGHT - ITEM_SPAN_LEFT;

    // Cleanroom materials harmonious with Concept 3 LabRoom
    const darkArmorMat = new T.MeshPhysicalMaterial({
      color: 0x26303d,
      roughness: 0.34,
      metalness: 0.66,
      clearcoat: 0.24,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.25,
    });
    const satinTitaniumMat = new T.MeshPhysicalMaterial({
      color: 0x768696,
      roughness: 0.26,
      metalness: 0.68,
      clearcoat: 0.32,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.38,
    });
    const backWallMat = new T.MeshStandardMaterial({
      color: 0x16202b,
      roughness: 0.42,
      metalness: 0.44,
      envMapIntensity: 0.9,
    });
    const shelfDeckMat = new T.MeshPhysicalMaterial({
      color: 0x2b3746,
      roughness: 0.26,
      metalness: 0.54,
      clearcoat: 0.42,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.18,
    });
    const shelfGlassTopMat = new T.MeshPhysicalMaterial({
      color: 0xbce8f6,
      roughness: 0.14,
      metalness: 0.12,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      clearcoat: 0.85,
      envMapIntensity: 1.2,
    });
    const recessMat = new T.MeshStandardMaterial({
      color: 0x0b1016,
      roughness: 0.72,
      metalness: 0.2,
    });
    const cyanLedMat = new T.MeshBasicMaterial({ color: 0x8ef7ff, toneMapped: false });
    const coolStripMat = new T.MeshBasicMaterial({ color: 0xdef7ff, toneMapped: false });
    const cradleBodyMat = new T.MeshStandardMaterial({
      color: 0x1b2430,
      roughness: 0.42,
      metalness: 0.55,
      envMapIntensity: 0.95,
    });
    const tubePuckMat = new T.MeshPhysicalMaterial({
      color: 0x162230,
      roughness: 0.22,
      metalness: 0.48,
      clearcoat: 0.55,
      envMapIntensity: 1.1,
    });
    const sideGlassMat = new T.MeshPhysicalMaterial({
      color: 0xcbeeff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      clearcoat: 0.95,
      envMapIntensity: 1.25,
    });

    function addBox(parent, x, y, z, w, h, d, mat, cast = false) {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = cast;
      m.receiveShadow = false;
      parent.add(m);
      return m;
    }

    function addBeveled(parent, x, y, z, w, h, d, mat, { r = 4, bevel = 2.0, cast = true } = {}) {
      const m = new T.Mesh(createBeveledBoxGeo(T, w, h, d, r, bevel), mat);
      m.position.set(x, y, z);
      m.castShadow = cast;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    // 1. Recessed toe-kick + glowing cyan floor-wash LED strip
    addBox(frameGroup, VAULT_CX, FLOOR_Y + TOE_H / 2, VAULT_CZ - 18, VAULT_W - 44, TOE_H, VAULT_D - 54, recessMat);
    addBox(frameGroup, VAULT_CX, FLOOR_Y + TOE_H - 12, VAULT_FRONT_Z - 20, VAULT_W - 60, 12, 12, cyanLedMat);
    addBox(frameGroup, VAULT_CX, FLOOR_Y + 10, VAULT_FRONT_Z - 26, VAULT_W - 80, 10, 10, new T.MeshBasicMaterial({ color: 0x52d8ee, toneMapped: false }));

    // 2. Lower storage cabinet base (4 flush cleanroom drawers matching room cabinets)
    const baseCY = FLOOR_Y + TOE_H + BASE_H / 2;
    addBeveled(frameGroup, VAULT_CX, baseCY, VAULT_CZ - 10, VAULT_W - 8, BASE_H, VAULT_D - 20, darkArmorMat, { r: 5, bevel: 2.4 });
    const drawerCount = 4;
    const drawerGap = 14;
    const drawerSpan = VAULT_W - 36;
    const drawerW = (drawerSpan - drawerGap * (drawerCount - 1)) / drawerCount;
    for (let i = 0; i < drawerCount; i++) {
      const dx = VAULT_CX - drawerSpan / 2 + drawerW / 2 + i * (drawerW + drawerGap);
      addBeveled(frameGroup, dx, baseCY, VAULT_FRONT_Z - 14, drawerW, BASE_H - 24, 24, darkArmorMat, { r: 4, bevel: 2.0, cast: false });
      addBox(frameGroup, dx, FLOOR_Y + TOE_H + BASE_H - 42, VAULT_FRONT_Z - 1, drawerW * 0.42, 10, 6, recessMat);
      addBox(frameGroup, dx, FLOOR_Y + TOE_H + BASE_H - 42, VAULT_FRONT_Z - 3, drawerW * 0.36, 3, 4, cyanLedMat);
    }

    // Brushed titanium counter sill above lower cabinet
    addBeveled(frameGroup, VAULT_CX, CAVITY_BOT_Y - SHOULDER_H / 2, VAULT_CZ + 4, VAULT_W, SHOULDER_H, VAULT_D + 8, satinTitaniumMat, { r: 4, bevel: 2.2 });

    // 3. Structural back panel + left & right chamfered side pillars + subtle vertical cyan side tubes
    const cavityCY = (CAVITY_BOT_Y + CAVITY_TOP_Y) / 2;
    addBox(frameGroup, VAULT_CX, cavityCY, VAULT_BACK_Z + 14, INNER_W + 12, CAVITY_H + 12, 26, backWallMat);
    // Subtle vertical architectural hairline grooves on back panel
    for (const frac of [0.25, 0.5, 0.75]) {
      const gx = VAULT_CX - INNER_W / 2 + INNER_W * frac;
      addBox(frameGroup, gx, cavityCY, VAULT_BACK_Z + 28, 3, CAVITY_H - 16, 4, recessMat);
    }

    for (const sx of [-1, 1]) {
      const px = VAULT_CX + sx * (VAULT_W / 2 - PILLAR_W / 2);
      addBeveled(frameGroup, px, cavityCY, VAULT_CZ, PILLAR_W, CAVITY_H + 16, VAULT_D, darkArmorMat, { r: 4, bevel: 2.2 });
      // Metallic inner accent trim strip + glowing vertical cyan light tube facing into shelves
      const innerX = px - sx * (PILLAR_W / 2 - 4);
      addBox(frameGroup, innerX, cavityCY, VAULT_FRONT_Z - 26, 8, CAVITY_H - 36, 12, recessMat);
      addBox(frameGroup, innerX - sx * 3, cavityCY, VAULT_FRONT_Z - 26, 6, CAVITY_H - 44, 6, cyanLedMat);
      // Slim low-iron glass side return accent
      addBox(frameGroup, px - sx * (PILLAR_W / 2 + 2), cavityCY, VAULT_FRONT_Z - 10, 4, CAVITY_H - 18, 18, sideGlassMat);
    }

    // 4. Upper crown hood + live high-DPI backlit header marquee
    const crownCY = CAVITY_TOP_Y + CROWN_H / 2;
    addBeveled(frameGroup, VAULT_CX, crownCY, VAULT_CZ + 6, VAULT_W + 12, CROWN_H, VAULT_D + 16, darkArmorMat, { r: 5, bevel: 2.6 });
    addBox(frameGroup, VAULT_CX, CAVITY_TOP_Y + 4, VAULT_FRONT_Z + 8, VAULT_W - 24, 8, 8, cyanLedMat);

    const headerCanvas = document.createElement("canvas");
    headerCanvas.width = 2048;
    headerCanvas.height = 128;
    const headerCtx = headerCanvas.getContext("2d");
    paintHeaderCanvas(headerCtx, headerCanvas.width, headerCanvas.height, { total: catalogItems.length });
    const headerTex = new T.CanvasTexture(headerCanvas);
    headerTex.colorSpace = T.SRGBColorSpace;
    headerTex.anisotropy = Math.min(8, maxAniso);

    const headerDisplay = new T.Mesh(
      new T.PlaneGeometry(VAULT_W - 140, 168),
      new T.MeshBasicMaterial({ map: headerTex, toneMapped: false }),
    );
    headerDisplay.position.set(VAULT_CX, crownCY + 4, VAULT_FRONT_Z + 16);
    headerDisplay.castShadow = false;
    headerDisplay.receiveShadow = false;
    frameGroup.add(headerDisplay);

    // Soft interior cleanroom downlight illuminating the 67 consumables evenly
    const vaultLightL = new T.PointLight(0xeefaff, 1.45, 2800, 1.15);
    vaultLightL.position.set(VAULT_CX - 540, CAVITY_TOP_Y - 120, VAULT_FRONT_Z + 380);
    const vaultLightR = new T.PointLight(0xeefaff, 1.45, 2800, 1.15);
    vaultLightR.position.set(VAULT_CX + 540, CAVITY_TOP_Y - 120, VAULT_FRONT_Z + 380);
    frameGroup.add(vaultLightL, vaultLightR);

    // 5. Build 6 shelves + register all 67 item slots
    const shelfPitch = CAVITY_H / shelfPlan.length; // 215 mm
    const shelfThickness = 12;
    const shelfDepth = VAULT_D - 56; // 284 mm
    const shelfCZ = VAULT_BACK_Z + 28 + shelfDepth / 2;

    const shelfRecords = [];
    const slotMap = new Map(); // loadName -> slot record
    const slotList = [];
    const itemHitboxes = [];

    // Shared grain texture for Labware3D builds
    const grainBytes = new Uint8Array(64 * 64 * 4);
    let seed = 42;
    for (let i = 0; i < grainBytes.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = 185 + (seed >>> 27);
      grainBytes.set([v, v, v, 255], i);
    }
    const sharedGrain = new T.DataTexture(grainBytes, 64, 64);
    sharedGrain.wrapS = sharedGrain.wrapT = T.RepeatWrapping;
    sharedGrain.repeat.set(3, 3);
    sharedGrain.needsUpdate = true;

    // Shared invisible hitbox material (raycastable, zero render cost)
    const hitboxMat = new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });

    // Reflection proxy instanced mesh (1 draw call showing colored silhouettes of all 67 items in floor/glass reflections)
    const proxyGeo = new T.BoxGeometry(1, 1, 1);
    const proxyMat = new T.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.18,
    });
    const reflectionProxyMesh = new T.InstancedMesh(proxyGeo, proxyMat, Math.max(1, catalogItems.length));
    reflectionProxyMesh.name = "LabwareVaultReflectionProxy";
    reflectionProxyMesh.castShadow = false;
    reflectionProxyMesh.receiveShadow = false;
    reflectionProxyMesh.visible = false; // Only enabled during reflection passes!
    frameGroup.add(reflectionProxyMesh);
    const proxyDummy = new T.Object3D();
    const proxyColor = new T.Color();
    let proxyIdx = 0;

    // Cabinet-level hitbox for clicking the vault from overview labView (Layer 2: raycast-only, zero render draw calls)
    const cabinetHitbox = new T.Mesh(
      new T.BoxGeometry(VAULT_W + 40, VAULT_H + 40, VAULT_D + 80),
      hitboxMat,
    );
    cabinetHitbox.position.set(VAULT_CX, FLOOR_Y + VAULT_H / 2, VAULT_CZ);
    cabinetHitbox.userData.isLabwareVault = true;
    cabinetHitbox.layers.set(2);
    frameGroup.add(cabinetHitbox);

    // Instanced cradle bases + instanced front LED rims + 2 shared selection/hover halo frames
    const maxSlots = Math.max(1, catalogItems.length);
    const unitBoxGeo = new T.BoxGeometry(1, 1, 1);
    const sharedTubePuckGeo = new T.CylinderGeometry(28, 32, 6, 16);

    const cradleInst = new T.InstancedMesh(unitBoxGeo, cradleBodyMat, maxSlots);
    cradleInst.name = "VaultCradleBases";
    cradleInst.castShadow = false;
    cradleInst.receiveShadow = false;
    itemsGroup.add(cradleInst);

    const sharedRimMat = new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });
    const rimInst = new T.InstancedMesh(unitBoxGeo, sharedRimMat, maxSlots);
    rimInst.name = "VaultCradleRims";
    rimInst.castShadow = false;
    rimInst.receiveShadow = false;
    itemsGroup.add(rimInst);

    const selectedHaloMat = new T.MeshBasicMaterial({
      color: 0x64ffe6,
      transparent: true,
      opacity: 0.82,
      toneMapped: false,
    });
    const selectedHaloMesh = new T.Mesh(unitBoxGeo, selectedHaloMat);
    selectedHaloMesh.castShadow = false;
    selectedHaloMesh.receiveShadow = false;
    selectedHaloMesh.visible = false;
    itemsGroup.add(selectedHaloMesh);

    const hoveredHaloMat = new T.MeshBasicMaterial({
      color: 0x74dcff,
      transparent: true,
      opacity: 0.48,
      toneMapped: false,
    });
    const hoveredHaloMesh = new T.Mesh(unitBoxGeo, hoveredHaloMat);
    hoveredHaloMesh.castShadow = false;
    hoveredHaloMesh.receiveShadow = false;
    hoveredHaloMesh.visible = false;
    itemsGroup.add(hoveredHaloMesh);

    const _instDummy = new T.Object3D();
    const _instColor = new T.Color();
    const _whiteColor = new T.Color(0xffffff);
    let slotInstIdx = 0;
    let hoveredLoadName = null;
    let selectedLoadName = null;
    let activeFilterSet = null; // Set<loadName> | null

    function syncSlotInstTransform(rec) {
      const z = rec.slotBaseZ + rec.slideZ;
      _instDummy.rotation.set(0, 0, 0);
      _instDummy.position.set(rec.slotX, rec.deckTopY + rec.cradleH / 2, z);
      _instDummy.scale.set(rec.cradleW, rec.cradleH, rec.cradleD);
      _instDummy.updateMatrix();
      cradleInst.setMatrixAt(rec.instanceIndex, _instDummy.matrix);

      _instDummy.position.set(rec.slotX, rec.deckTopY + rec.cradleH / 2, z + rec.cradleD / 2 + 1.4);
      _instDummy.scale.set(rec.cradleW - 4, 3.2, 4.2);
      _instDummy.updateMatrix();
      rimInst.setMatrixAt(rec.instanceIndex, _instDummy.matrix);

      if (rec.loadName === selectedLoadName) {
        selectedHaloMesh.position.set(rec.slotX, rec.deckTopY + 1.4, z);
        selectedHaloMesh.scale.set(rec.cradleW + 8, 2.4, rec.cradleD + 8);
      } else if (rec.loadName === hoveredLoadName) {
        hoveredHaloMesh.position.set(rec.slotX, rec.deckTopY + 1.4, z);
        hoveredHaloMesh.scale.set(rec.cradleW + 8, 2.4, rec.cradleD + 8);
      }
    }

    // Floating hotspot anchor in front of upper center of the vault
    const hotspotAnchor = new T.Object3D();
    hotspotAnchor.position.set(VAULT_CX, CAVITY_TOP_Y + 40, VAULT_FRONT_Z + 30);
    frameGroup.add(hotspotAnchor);

    for (const shelf of shelfPlan) {
      // Shelf 0 is top shelf, Shelf 5 is bottom shelf
      const rowFromBottom = shelfPlan.length - 1 - shelf.index;
      const deckTopY = CAVITY_BOT_Y + rowFromBottom * shelfPitch + 14;
      const deckCY = deckTopY - shelfThickness / 2;

      // Brushed metal shelf plank + frosted top glass inlay
      addBox(frameGroup, VAULT_CX, deckCY, shelfCZ, INNER_W, shelfThickness, shelfDepth, shelfDeckMat);
      addBox(frameGroup, VAULT_CX, deckTopY + 0.6, shelfCZ, INNER_W - 8, 1.2, shelfDepth - 10, shelfGlassTopMat);

      // Front-edge programmable cyan LED strip per shelf
      const ledMat = new T.MeshBasicMaterial({
        color: new T.Color(shelf.accentHex),
        toneMapped: false,
      });
      const ledBar = addBox(frameGroup, VAULT_CX, deckCY, shelfCZ + shelfDepth / 2 + 2.5, INNER_W - 8, 5.5, 4.5, ledMat);

      // Subtle cool-white under-shelf downlight strip illuminating the shelf below
      addBox(frameGroup, VAULT_CX, deckTopY + shelfPitch - shelfThickness - 2, shelfCZ - 26, INNER_W - 60, 2.6, 10, coolStripMat);

      const shelfRec = {
        ...shelf,
        deckTopY,
        ledMat,
        ledBar,
        baseColor: new T.Color(shelf.accentHex),
        slots: [],
      };
      shelfRecords.push(shelfRec);

      // Place every single item in this shelf evenly across ITEM_SPAN_W
      const count = shelf.items.length;
      const pitchX = count > 0 ? ITEM_SPAN_W / count : ITEM_SPAN_W;

      shelf.items.forEach((def, idx) => {
        const ln = def?.parameters?.loadName;
        if (!ln) return;
        const dims = def.dimensions || {};
        const rawW = Number(dims.xDimension) || 127.76;
        const rawD = Number(dims.yDimension) || 85.48;
        const rawH = Number(dims.zDimension) || 20;
        const w = rawW * ITEM_SCALE;
        const d = rawD * ITEM_SCALE;
        const h = rawH * ITEM_SCALE;
        const cat = def?.metadata?.displayCategory || "other";
        const isTube = cat === "tube";

        const slotX = ITEM_SPAN_LEFT + pitchX * (idx + 0.5);
        const slotBaseZ = shelfCZ + 18;
        const cradleW = isTube ? Math.min(108, Math.max(76, w + 42)) : Math.min(pitchX - 14, Math.max(w + 14, 126));
        const cradleD = isTube ? Math.min(146, Math.max(96, d + 24)) : Math.min(172, Math.max(d + 18, 124));
        const cradleH = 8;
        const tiltRad = isTube ? 0.09 : rawH > 72 ? 0.14 : 0.22;

        // Per-slot movable group (slides forward smoothly when selected!)
        const slotGroup = new T.Group();
        slotGroup.position.set(slotX, deckTopY, slotBaseZ);
        itemsGroup.add(slotGroup);

        // Tilted mount pivot where the scaled showcase Labware3D model sits
        const tiltPivot = new T.Group();
        const frontLift = Math.sin(tiltRad) * (d / 2) + 2;
        tiltPivot.position.set(0, cradleH + frontLift, 0);
        tiltPivot.rotation.x = tiltRad;
        tiltPivot.scale.setScalar(ITEM_SCALE);
        slotGroup.add(tiltPivot);

        if (isTube) {
          // Museum specimen pedestal disc for slender tubes/bottles
          const puck = new T.Mesh(sharedTubePuckGeo, tubePuckMat);
          puck.position.set(0, -2.5, 0);
          puck.castShadow = false;
          puck.receiveShadow = false;
          tiltPivot.add(puck);
        }

        // Fast raycast hitbox enveloping the slot & item (Layer 2: raycast-only, zero render draw calls)
        const hitW = Math.max(cradleW, Math.min(pitchX - 4, w + 16));
        const hitH = Math.max(54, h + 26);
        const hitD = Math.max(cradleD + 14, d + 24);
        const hitbox = new T.Mesh(new T.BoxGeometry(hitW, hitH, hitD), hitboxMat);
        hitbox.position.set(0, hitH / 2, 4);
        hitbox.userData.labwareLoadName = ln;
        hitbox.layers.set(2);
        slotGroup.add(hitbox);
        itemHitboxes.push(hitbox);

        // Populate reflection proxy instance (lightweight colored block for reflections)
        proxyDummy.position.set(slotX, deckTopY + cradleH + h / 2, slotBaseZ);
        proxyDummy.rotation.set(tiltRad, 0, 0);
        proxyDummy.scale.set(Math.max(24, w), Math.max(12, h), Math.max(24, d));
        proxyDummy.updateMatrix();
        reflectionProxyMesh.setMatrixAt(proxyIdx, proxyDummy.matrix);
        proxyColor.setHex(proxyColorForDef(def));
        reflectionProxyMesh.setColorAt(proxyIdx, proxyColor);
        proxyIdx++;

        const instanceIndex = slotInstIdx++;
        const rec = {
          loadName: ln,
          def,
          shelfIndex: shelf.index,
          shelfCode: shelf.code,
          shelfTitle: shelf.title,
          slotNumber: idx + 1,
          instanceIndex,
          cradleW,
          cradleD,
          cradleH,
          w,
          d,
          h,
          slotX,
          deckTopY,
          slotBaseZ,
          slotGroup,
          tiltPivot,
          hitbox,
          built: false,
          builtModel: null,
          dimmed: false,
          slideZ: 0,
          targetSlideZ: 0,
        };
        syncSlotInstTransform(rec);
        _instColor.setHex(0x275f72);
        rimInst.setColorAt(instanceIndex, _instColor);

        slotMap.set(ln, rec);
        slotList.push(rec);
        shelfRec.slots.push(rec);
      });
    }

    cradleInst.count = slotInstIdx;
    cradleInst.instanceMatrix.needsUpdate = true;
    cradleInst.computeBoundingSphere?.();
    if (cradleInst.boundingSphere) cradleInst.boundingSphere.radius += 72;
    rimInst.count = slotInstIdx;
    rimInst.instanceMatrix.needsUpdate = true;
    if (rimInst.instanceColor) rimInst.instanceColor.needsUpdate = true;
    rimInst.computeBoundingSphere?.();
    if (rimInst.boundingSphere) rimInst.boundingSphere.radius += 72;

    reflectionProxyMesh.count = proxyIdx;
    reflectionProxyMesh.instanceMatrix.needsUpdate = true;
    if (reflectionProxyMesh.instanceColor) reflectionProxyMesh.instanceColor.needsUpdate = true;
    reflectionProxyMesh.computeBoundingSphere?.();

    // Merge static cabinet frame meshes by material to cut ~55 draw calls to ~8
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, frameGroup, {
      exclude: [headerDisplay, cabinetHitbox, reflectionProxyMesh, ...shelfRecords.map((s) => s.ledBar)],
      mergeTransparent: true,
    });

    // Progressive chunked building so initial page load stays instant (builds all 67 in ~0.35s)
    let buildCursor = 0;
    function buildSlotModel(rec) {
      const lw3d = getLabware3D();
      if (rec.built || !lw3d?.build) return;
      rec.built = true;
      try {
        const built = lw3d.build(T, rec.def, {
          grainTexture: sharedGrain,
          detail: "compact",
          sharedMaterials: true,
          mergeStatic: true,
        });
        built.group.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = false;
            obj.receiveShadow = false;
          }
        });
        rec.tiltPivot.add(built.group);
        rec.builtModel = built;
        if (rec.dimmed) applySlotDimState(rec, true);
      } catch (err) {
        console.warn("[OpenPrepLabVault] Failed to build 3D labware:", rec.loadName, err);
      }
    }

    function tickBuild(budgetCount = 5) {
      if (buildCursor >= slotList.length) return false;
      const end = Math.min(slotList.length, buildCursor + budgetCount);
      for (let i = buildCursor; i < end; i++) {
        buildSlotModel(slotList[i]);
      }
      buildCursor = end;
      return true;
    }

    function ensureBuilt(loadName) {
      const rec = slotMap.get(loadName);
      if (rec && !rec.built) buildSlotModel(rec);
      return rec;
    }

    function applySlotDimState(rec, dimmed) {
      rec.dimmed = dimmed;
      if (!rec.builtModel) return;
      rec.builtModel.group.visible = true;
      rec.tiltPivot.scale.setScalar(dimmed ? ITEM_SCALE * 0.84 : ITEM_SCALE);
    }

    let lastHeaderKey = `${slotList.length}|${slotList.length}|`;

    function refreshHeader() {
      const selRec = selectedLoadName ? slotMap.get(selectedLoadName) : null;
      const selName = selRec
        ? getDetailModel()?.resolveDisplayName?.(selRec.def, "zh") || selRec.loadName
        : null;
      const matched = activeFilterSet ? activeFilterSet.size : slotList.length;
      const headerKey = `${slotList.length}|${matched}|${selName || ""}`;
      if (headerKey === lastHeaderKey) return;
      lastHeaderKey = headerKey;
      paintHeaderCanvas(headerCtx, headerCanvas.width, headerCanvas.height, {
        total: slotList.length,
        matched,
        selectedName: selName,
      });
      headerTex.needsUpdate = true;
    }

    function syncVisualStates(skipHeader = false) {
      const hasFilter = activeFilterSet !== null;
      let selRec = null;
      let hovRec = null;
      for (const shelf of shelfRecords) {
        let shelfHasMatch = !hasFilter;
        let shelfHasSelected = false;
        for (const rec of shelf.slots) {
          const isSelected = rec.loadName === selectedLoadName;
          const isHovered = rec.loadName === hoveredLoadName;
          const isMatched = !hasFilter || activeFilterSet.has(rec.loadName);
          if (isMatched) shelfHasMatch = true;
          if (isSelected) {
            shelfHasSelected = true;
            selRec = rec;
          } else if (isHovered) {
            hovRec = rec;
          }

          applySlotDimState(rec, hasFilter && !isMatched && !isSelected);
          rec.targetSlideZ = isSelected ? 54 : isHovered ? 20 : 0;

          if (isSelected) {
            _instColor.setHex(0x64ffe6);
          } else if (isHovered) {
            _instColor.setHex(0xa8f6ff);
          } else if (hasFilter && !isMatched) {
            _instColor.setHex(0x1b2430);
          } else {
            _instColor.setHex(hasFilter ? 0x45d6ee : 0x275f72);
          }
          rimInst.setColorAt(rec.instanceIndex, _instColor);
        }

        // Shelf LED intensity reflects active filter / selection
        if (shelfHasSelected) {
          shelf.ledMat.color.copy(shelf.baseColor).lerp(_whiteColor, 0.32);
        } else if (shelfHasMatch) {
          shelf.ledMat.color.copy(shelf.baseColor);
        } else {
          shelf.ledMat.color.copy(shelf.baseColor).multiplyScalar(0.24);
        }
      }
      if (rimInst.instanceColor) rimInst.instanceColor.needsUpdate = true;

      if (selRec) {
        selectedHaloMesh.visible = true;
        selectedHaloMesh.position.set(selRec.slotX, selRec.deckTopY + 1.4, selRec.slotBaseZ + selRec.slideZ);
        selectedHaloMesh.scale.set(selRec.cradleW + 8, 2.4, selRec.cradleD + 8);
      } else {
        selectedHaloMesh.visible = false;
      }

      if (hovRec) {
        hoveredHaloMesh.visible = true;
        hoveredHaloMesh.position.set(hovRec.slotX, hovRec.deckTopY + 1.4, hovRec.slotBaseZ + hovRec.slideZ);
        hoveredHaloMesh.scale.set(hovRec.cradleW + 8, 2.4, hovRec.cradleD + 8);
      } else {
        hoveredHaloMesh.visible = false;
      }

      if (!skipHeader) refreshHeader();
    }

    function setFilterMatches(matchedLoadNamesOrNull) {
      activeFilterSet = matchedLoadNamesOrNull ? new Set(matchedLoadNamesOrNull) : null;
      syncVisualStates(false);
    }

    function setSelected(loadName) {
      const next = loadName && slotMap.has(loadName) ? loadName : null;
      if (next === selectedLoadName) return false;
      selectedLoadName = next;
      if (next) ensureBuilt(next);
      syncVisualStates(false);
      return true;
    }

    function setHovered(loadName) {
      const next = loadName && slotMap.has(loadName) ? loadName : null;
      if (next === hoveredLoadName) return false;
      hoveredLoadName = next;
      syncVisualStates(true);
      return true;
    }

    function tickAnimations() {
      let moved = false;
      for (const rec of slotList) {
        const diff = rec.targetSlideZ - rec.slideZ;
        if (Math.abs(diff) > 0.25) {
          rec.slideZ += diff * 0.22;
          rec.slotGroup.position.z = rec.slotBaseZ + rec.slideZ;
          syncSlotInstTransform(rec);
          moved = true;
        } else if (rec.slideZ !== rec.targetSlideZ) {
          rec.slideZ = rec.targetSlideZ;
          rec.slotGroup.position.z = rec.slotBaseZ + rec.slideZ;
          syncSlotInstTransform(rec);
          moved = true;
        }
      }
      if (moved) {
        cradleInst.instanceMatrix.needsUpdate = true;
        rimInst.instanceMatrix.needsUpdate = true;
      }
      return moved;
    }

    function setReflectionMode(inReflection) {
      itemsGroup.visible = !inReflection;
      reflectionProxyMesh.visible = inReflection;
    }

    function getVaultPose(panelOpenFraction = 0.28) {
      group.updateMatrixWorld(true);
      const worldQuat = group.getWorldQuaternion(new T.Quaternion());
      // Exact screen-space framing: fit entire VAULT_W inside the visible left (1 - panelFrac) viewport with balanced margins!
      const p = Math.max(0, Math.min(0.48, panelOpenFraction));
      const totalWidth = (VAULT_W * 1.08) / Math.max(0.5, 1 - p);
      const shiftX = 0.5 * p * totalWidth;
      const target = group.localToWorld(
        new T.Vector3(VAULT_CX + shiftX, (CAVITY_BOT_Y + CAVITY_TOP_Y) / 2 + 12, VAULT_FRONT_Z - 60),
      );
      const normal = new T.Vector3(-0.015, 0.03, 1).normalize().applyQuaternion(worldQuat).normalize();
      return {
        target,
        normal,
        width: totalWidth,
        height: VAULT_H * 1.04,
      };
    }

    function getItemPose(loadName, panelOpenFraction = 0.28) {
      const rec = ensureBuilt(loadName);
      if (!rec) return null;
      group.updateMatrixWorld(true);
      const worldQuat = group.getWorldQuaternion(new T.Quaternion());
      const localCenter = new T.Vector3(
        rec.slotX,
        rec.deckTopY + 12 + rec.h * 0.52,
        rec.slotBaseZ + Math.max(rec.targetSlideZ, 48),
      );
      const spanW = Math.max(115, rec.w * 1.48);
      const spanH = Math.max(92, rec.h * 1.65 + 42);
      // Offset target slightly right (local +X) so the selected item sits neatly centered to the left of the right detail drawer
      const shiftX = panelOpenFraction > 0 ? spanW * panelOpenFraction * 0.95 : 0;
      const itemCenter = group.localToWorld(localCenter.clone());
      const target = group.localToWorld(localCenter.clone().add(new T.Vector3(shiftX, 0, 0)));
      const normal = new T.Vector3(0.16, 0.36, 0.92).normalize().applyQuaternion(worldQuat).normalize();
      return {
        target,
        normal,
        width: spanW * (1 + panelOpenFraction * 0.72),
        height: spanH,
        itemCenter,
        meta: rec,
      };
    }

    function getSlotMeta(loadName) {
      return slotMap.get(loadName) || null;
    }

    return {
      group,
      frameGroup,
      itemsGroup,
      cabinetHitbox,
      itemHitboxes,
      hotspotAnchor,
      shelfPlan,
      slotList,
      tickBuild,
      tickAnimations,
      ensureBuilt,
      setReflectionMode,
      setFilterMatches,
      setSelected,
      setHovered,
      getVaultPose,
      getItemPose,
      getSlotMeta,
      get buildComplete() {
        return buildCursor >= slotList.length;
      },
      get selectedLoadName() {
        return selectedLoadName;
      },
      get hoveredLoadName() {
        return hoveredLoadName;
      },
    };
  }

  return { createLabVault };
})();
