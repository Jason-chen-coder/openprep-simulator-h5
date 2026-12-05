function createDeckScene(host, select) {
  const T = THREE,
    model = DeckModel,
    scene = new T.Scene(),
    renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  host.append(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
  renderer.setClearColor(0xdce3e4);
  const camera = new T.OrthographicCamera(),
    controls = new T.OrbitControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.minZoom = 0.65;
  controls.maxZoom = 4;
  const mat = new Map();
  const grainBytes = new Uint8Array(64 * 64 * 4);
  let seed = 71;
  for (let i = 0; i < grainBytes.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const value = 165 + (seed >>> 26);
    grainBytes.set([value, value, value, 255], i);
  }
  const grain = new T.DataTexture(grainBytes, 64, 64);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.repeat.set(3, 3);
  grain.needsUpdate = true;
  const metals = new Set([
    0x9aadb7, 0xc7cece, 0x898e91, 0xa5abad, 0x686b6c, 0x757878, 0xb7824d,
    0x697888,
  ]);
  function material(color) {
    if (!mat.has(color))
      mat.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: metals.has(color) ? 0.43 : 0.68,
          metalness: metals.has(color) ? 0.69 : 0.14,
          roughnessMap: grain,
        }),
      );
    return mat.get(color);
  }
  function box(parent, x, y, z, w, h, d, color) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), material(color));
    parent.add(m);
    m.position.set(x, y, z);
    return m;
  }
  const light = new T.DirectionalLight(0xffffff, 2.25);
  light.position.set(-180, 900, 480);
  light.target.position.set(330, 45, 140);
  scene.add(light.target);
  light.castShadow = true;
  Object.assign(light.shadow.camera, {
    left: -580,
    right: 580,
    top: 540,
    bottom: -540,
    far: 1800,
  });
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.normalBias = 0.45;
  scene.add(light, new T.HemisphereLight(0xffffff, 0x98abbb, 2));
  const root = new T.Group();
  scene.add(root);
  const equipment = createEquipmentAppearance(T, scene, renderer, root, box);
  const charcoal = 0x354752,
    steel = 0x9aadb7,
    ice = 0xd4e0e5,
    mint = 0x2caf9b;
  // Schematic frame in world millimetres. Axes are attached in travel order.
  const left = -85,
    right = 825,
    rear = -182,
    front = 465;
  const railY = 338 + model.gantryLift,
    midX = (left + right) / 2,
    midZ = (rear + front) / 2;
  // Lane tops and the chassis floor share Y=0. Fixed floor strips fill
  // the margins outside the four removable panels.
  const laneCenters = Object.keys(DEVICE.slots)
    .filter(key => key.endsWith('-1')).map(key => model.center(key)[0]);
  const margins = [[left - 19, Math.min(...laneCenters) - 71],
    [Math.max(...laneCenters) + 71, right + 19]];
  for (const [start, end] of margins)
    box(root, (start + end) / 2, -3, 183, end - start, 6, 686, steel);
  // Support both moving bridges from the upper frame behind the door opening.
  const gantryRails = [rear, front];
  for (const x of [left, right]) {
    box(root, x, railY / 2, rear, 22, railY, 22, steel);
    box(root, x, railY, midZ, 22, 20, front - rear - 22, charcoal);
  }
  for (const z of gantryRails) {
    box(root, midX, railY, z, right - left + 24, 20, 22, charcoal);
    box(root, midX, railY + 11, z, right - left, 4, 13, steel);
  }
  function makeBridge() {
    const bridge = new T.Group();
    root.add(bridge);
    for (const z of gantryRails)
      box(bridge, 0, railY + 19, z, 32, 15, 32, steel);
    box(bridge, 0, railY + 33, midZ, 21, 21, front - rear + 22, charcoal);
    const slide = new T.Group();
    bridge.add(slide);
    box(slide, 0, railY + 33, 0, 30, 31, 39, steel);
    return { bridge, slide };
  }
  const flexAxis = { bridge: new T.Group(), slide: new T.Group() };
  root.add(flexAxis.bridge);
  flexAxis.bridge.add(flexAxis.slide);
  for (const z of gantryRails)
    box(flexAxis.bridge, 0, railY + 17, z, 44, 12, 40, steel);
  const gripAxis = makeBridge();
  const picks = [],
    itemGroups = {},
    wellGfx = {},
    rackGfx = {};
  let movePcrLid, plateGroup;
  function label(parent, name, x, y, z) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 48;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#183641";
    ctx.fillRect(0, 0, 128, 48);
    ctx.fillStyle = "white";
    ctx.font = "bold 32px monospace";
    ctx.textAlign = "center";
    ctx.fillText(name, 64, 34);
    const texture = new T.CanvasTexture(c);
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: texture, depthTest: false }),
    );
    sprite.position.set(x, y, z);
    sprite.scale.set(35, 13, 1);
    sprite.renderOrder = 3;
    sprite.onBeforeRender = () => {
      sprite.material.opacity = equipment.body.visible ? 0 : 1;
    };
    sprite.material.transparent = true;
    parent.add(sprite);
  }
  const drawers = new Map();
  const handles = [];
  const laneOf = slot => drawers.get(slot.split('-')[0]);
  for (const key of Object.keys(DEVICE.slots)) {
    const id = key.split('-')[0];
    if (drawers.has(id)) continue;
    const x = model.center(key)[0];
    const group = new T.Group();
    root.add(group);
    const drawer = { group, target: 0, from: 0, since: 0 };
    drawers.set(id, drawer);
    const surface = new T.Mesh(new T.PlaneGeometry(142, 686), material(steel));
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(x, 0, 183);
    group.add(surface);
    // Only the edge guides remain in the bay when its floor slides forward.
    for (const offset of [-64, 64]) {
      box(root, x + offset, -8, 172, 10, 6, 708, charcoal);
      box(group, x + offset, -2.5, 183, 10, 5, 686, steel);
    }
    const tag = document.createElement('canvas');
    tag.width = 160;
    tag.height = 48;
    const ink = tag.getContext('2d');
    ink.fillStyle = '#d4e0e5';
    ink.fillRect(0, 0, 160, 48);
    ink.fillStyle = '#172b33';
    ink.font = 'bold 32px monospace';
    ink.fillText(`LANE ${id}`, 15, 35);
    const badge = new T.Mesh(new T.PlaneGeometry(64, 19), new T.MeshBasicMaterial({map: new T.CanvasTexture(tag)}));
    badge.rotation.x = -Math.PI / 2;
    badge.position.set(x, 0.1, 503);
    group.add(badge);
    // A single radiused pull tab projects from the leading edge.
    const outline = new T.Shape();
    outline.moveTo(-10, 0);
    outline.lineTo(-10, 8);
    outline.absarc(0, 8, 10, Math.PI, 0, true);
    outline.lineTo(10, 0);
    outline.closePath();
    const tab = new T.Mesh(new T.ExtrudeGeometry(outline, {
      depth: 2, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.5,
    }), material(charcoal));
    tab.rotation.x = Math.PI / 2;
    tab.position.set(x, 0, 526);
    tab.userData.lane = id;
    group.add(tab);
    handles.push(tab);
  }
  const drawersOut = () => [...drawers.values()].some(d => d.target || d.group.position.z);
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
  for (const [key, a] of Object.entries(DEVICE.slots)) {
    const [x, , z] = model.center(key),
      kind = model.baseKey(key),
      h = a.Height;
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.userData.slot = key;
    laneOf(key).group.add(g);
    picks.push(g);
    itemGroups[key] = g;
    if (["high", "low"].includes(kind)) {
      const {
        xDimension: w,
        yDimension: d,
        zDimension: height,
      } = DEVICE.defs[kind].dimensions;
      const deckSurface =
        height +
        DEVICE.defs.reaction.stackingOffsetWithLabware[DEVICE.defs[kind].name]
          .z;
      box(g, 0, 7, 0, w, 14, d, 0x4d5152);
      box(g, 0, deckSurface - 2.5, 0, w - 5, 5, d - 5, 0x686b6c);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const postHeight = deckSurface - 5 - 14;
          rod(
            g,
            sx * (w / 2 - 13),
            14 + postHeight / 2,
            sz * (d / 2 - 12),
            3.3,
            3.3,
            postHeight,
            0xa5abad,
          );
          const guideHeight = height - deckSurface,
            y = deckSurface + guideHeight / 2;
          box(
            g,
            sx * (w / 2 - 4),
            y,
            sz * (d / 2 - 10),
            3,
            guideHeight,
            17,
            0xddb52e,
          );
          box(
            g,
            sx * (w / 2 - 11),
            y,
            sz * (d / 2 - 3.5),
            17,
            guideHeight,
            3,
            0xddb52e,
          );
          rod(
            g,
            sx * (w / 2 - 18),
            deckSurface + 0.25,
            sz * (d / 2 - 16),
            1.3,
            1.3,
            0.5,
            0x373c3d,
          );
        }
    } else if (kind === "trash") {
      for (const side of [-1, 1]) {
        box(g, side * (a.Length / 2 - 4), h / 2, 0, 7, h, a.Width, charcoal);
        box(g, 0, h / 2, side * (a.Width / 2 - 4), a.Length, h, 7, charcoal);
      }
    } else if (kind === "pcr") {
      const w = a.Length, d = a.Width;
      const [seatX, seatY, seatZ] = model.seat(key, "reaction");
      const cx = seatX - x, cz = seatZ - z;
      const graphite = 0x37383d, silver = 0xc7cece;
      const baseH = h * 0.53;
      box(g, 0, baseH / 2, 0, w, baseH, d, graphite);
      // Rear housing and open-front plate bed follow Studio's Bioer side view.
      const housingDepth = d * 0.47;
      const rearCenter = (housingDepth - d) / 2;
      box(g, 0, h - 2, rearCenter, w - 2, 4, housingDepth, graphite);
      box(g, 0, (h + baseH) / 2, -d / 2 + 2, w - 2, h - baseH, 4, graphite);
      for (const side of [-1, 1])
        box(g, side * (w / 2 - 3), (h + baseH) / 2, rearCenter, 4, h - baseH, housingDepth, graphite);
      box(g, 0, baseH + 1, d * 0.235, w - 3, 2, d * 0.53, 0x242529);
      for (const side of [-1, 1]) {
        box(g, side * (w / 2 - 3), (baseH + h - 13) / 2, d / 2 - 4, 6, h - 13 - baseH, 8, graphite);
        for (const [along, height] of [[-0.4,0.2],[0.05,0.07],[0.46,0.07],[-0.39,0.51],[-0.08,0.51]]) {
          const screw = rod(g, side * w / 2, h * height, d * along, 2.5, 2.5, 1, silver);
          screw.rotation.z = Math.PI / 2;
        }
      }
      const plate = DEVICE.defs.reaction;
      const block = new T.Shape();
      const bw = plate.dimensions.xDimension, bd = plate.dimensions.yDimension;
      block.moveTo(-bw/2,-bd/2); block.lineTo(bw/2,-bd/2);
      block.lineTo(bw/2,bd/2); block.lineTo(-bw/2,bd/2); block.closePath();
      for (const well of Object.values(plate.wells)) {
        const hole = new T.Path();
        hole.absarc(well.x - bw/2, well.y - bd/2, well.diameter/2, 0, Math.PI*2, true);
        block.holes.push(hole);
      }
      const thickness = seatY - baseH - 2;
      const bed = new T.Mesh(new T.ExtrudeGeometry(block, { depth: thickness, bevelEnabled:false, curveSegments:7 }), material(silver));
      bed.rotation.x = -Math.PI / 2;
      bed.position.set(cx, seatY - thickness, cz);
      g.add(bed);
      const lid = new T.Group();
      g.add(lid);
      box(lid, 0, 9, 0, bw+5, 16, bd+6, graphite);
      box(lid, 0, 0, 0, bw, 2, bd, silver);
      movePcrLid = open => {
        lid.position.set(cx, seatY + plate.dimensions.zDimension + 1 + 6*Math.min(1, open*5), cz - Math.max(0,(open-0.2)/0.8)*d*0.52);
      };
    } else {
      const w = a.Length,
        d = a.Width,
        platform = kind === "heat" ? h - 17 : h - 5;
      const shell = 0x464a4c;
      box(g, 0, 4, 0, w - 8, 8, d - 8, 0x303438);
      box(g, 0, platform / 2, 0, w - 3, platform - 5, d - 4, shell);
      const slotMetal = 0x898e91;
      function ribs(count, x, y, z, spacing, alongZ) {
        const fins = new T.InstancedMesh(
          new T.BoxGeometry(
            alongZ ? 1.7 : 1.5,
            platform * 0.54,
            alongZ ? 1.5 : 2,
          ),
          material(0x24292c),
          count,
        );
        for (let i = 0; i < count; i++) {
          const m = new T.Matrix4().makeTranslation(
            x + (alongZ ? 0 : i * spacing),
            y,
            z + (alongZ ? i * spacing : 0),
          );
          fins.setMatrixAt(i, m);
        }
        g.add(fins);
      }
      ribs(27, -w * 0.39, platform * 0.45, d / 2 - 1, (w * 0.78) / 26, false);
      if (kind === "temp")
        ribs(18, w / 2 - 1, platform * 0.53, -d * 0.38, (d * 0.76) / 17, true);
      const plateZ = 0;
      box(
        g,
        0,
        platform - 1,
        plateZ,
        w - 9,
        5,
        d - 8,
        slotMetal,
      );
      if (kind === "heat") {
        box(g, 0, platform - 6, 0, w - 6, 4, d - 6, 0x22282a);
        for (const side of [-1, 1])
          for (const end of [-1, 1]) {
            box(
              g,
              side * (w / 2 - 4),
              platform + 5,
              end * (d / 2 - 9),
              3,
              13,
              15,
              0xd4ac49,
            );
            box(
              g,
              side * (w / 2 - 10),
              platform + 5,
              end * (d / 2 - 4),
              15,
              13,
              3,
              0xd4ac49,
            );
          }
      } else {
        for (const side of [-1, 1]) {
          box(g, side * (w / 2 - 5), h - 4, 0, 4, 6, d - 10, 0x414649);
          box(g, 0, h - 4, side * (d / 2 - 5), w - 10, 6, 4, 0x414649);
        }
      }
    }
    label(g, key, 0, h + 4, a.Width / 2 - 4);
  }
  const rackTips = new Map();
  const circle = new T.CylinderGeometry(1, 1, 1, 10),
    dummy = new T.Object3D();
  function plate(type, location) {
    const def = DEVICE.defs[type === "source" ? "reaction" : type],
      isTip = type === "tips",
      g = new T.Group();
    (type === "reaction" ? root : laneOf(location).group).add(g);
    const [w, h, d] = ["xDimension", "zDimension", "yDimension"].map(
      (k) => def.dimensions[k],
    );
    if (isTip) {
      const top = h - 5;
      box(g, 0, 2, 0, w, 4, d, 0x139a97);
      for (const side of [-1, 1]) {
        box(g, side * (w / 2 - 1.5), top / 2, 0, 3, top, d, 0x21afaa);
        box(g, 0, top / 2, side * (d / 2 - 1.5), w, top, 3, 0x21afaa);
      }
      const sheet = new T.Shape();
      sheet.moveTo(-w / 2, -d / 2);
      sheet.lineTo(w / 2, -d / 2);
      sheet.lineTo(w / 2, d / 2);
      sheet.lineTo(-w / 2, d / 2);
      sheet.closePath();
      const tipLength = def.parameters.tipLength;
      const profile = [
        [0.35, -tipLength],
        [1.35, -32],
        [2.8, -16],
        [3.2, -13],
        [3.2, -2],
        [3.8, -1.6],
        [3.8, 0],
        [2.85, 0],
        [2.6, -11],
        [0.18, -tipLength],
        [0.35, -tipLength],
      ];
      const tipPlastic = new T.MeshPhysicalMaterial({ color: 0xe6ebdf, transparent: true, opacity: 0.44, roughness: 0.2, clearcoat: 0.65, depthWrite: false });
      const tipGeo = new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        20,
      );
      for (const [name, well] of Object.entries(def.wells)) {
        const x = well.x - w / 2,
          z = d / 2 - well.y;
        const hole = new T.Path();
        hole.absarc(x, -z, well.diameter / 2, 0, 2 * Math.PI, true);
        sheet.holes.push(hole);
        const tip = new T.Mesh(tipGeo, tipPlastic);
        root.add(tip);
        const home = model.well(location, type, name);
        tip.position.fromArray(home);
        rackTips.set(name, { tip, home });
      }
      const insert = new T.Mesh(
        new T.ExtrudeGeometry(sheet, {
          depth: 2,
          bevelEnabled: false,
          curveSegments: 6,
        }),
        material(0x75ccca),
      );
      insert.rotation.x = -Math.PI / 2;
      insert.position.y = top - 2;
      g.add(insert);
      g.position.fromArray(model.seat(location, type));
      g.userData.slot = location;
      picks.push(g);
      return g;
    }
    const surface = new T.Shape();
    surface.moveTo(-w / 2, -d / 2);
    surface.lineTo(w / 2, -d / 2);
    surface.lineTo(w / 2, d / 2);
    surface.lineTo(-w / 2, d / 2);
    surface.closePath();
    const keys = Object.keys(def.wells);
    const plastic = new T.MeshStandardMaterial({
      color: 0xe6e8e3,
      roughness: 0.38,
      metalness: 0.02,
      side: T.DoubleSide,
    });
    const first = def.wells[keys[0]],
      radius = first.diameter / 2;
    const boreGeo = new T.LatheGeometry(
      [
        [0.2, -first.depth],
        [radius * 0.7, -first.depth * 0.7],
        [radius, -0.5],
        [radius + 0.5, 0],
        [radius + 0.7, -1],
      ].map(([r, y]) => new T.Vector2(r, y)),
      16,
    );
    const walls = new T.InstancedMesh(boreGeo, plastic, keys.length);
    const mesh = new T.InstancedMesh(circle, material(0xffffff), keys.length);
    keys.forEach((key, i) => {
      const well = def.wells[key],
        x = well.x - w / 2,
        z = d / 2 - well.y,
        r = well.diameter / 2;
      const opening = new T.Path();
      opening.absarc(x, -z, r + 0.35, 0, Math.PI * 2, true);
      surface.holes.push(opening);
      walls.setMatrixAt(i, new T.Matrix4().makeTranslation(x, h, z));
      dummy.position.set(x, h - well.depth + 1, z);
      dummy.scale.set(r * 0.38, 0.3, r * 0.38);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, new T.Color(0xb4babb));
    });
    const flange = new T.Mesh(
      new T.ExtrudeGeometry(surface, {
        depth: 1.3,
        bevelEnabled: false,
        curveSegments: 5,
      }),
      plastic,
    );
    flange.rotation.x = -Math.PI / 2;
    flange.position.y = h - 1.3;
    g.add(flange, walls, mesh);
    for (const side of [-1, 1]) {
      box(g, side * (w / 2 - 0.7), h / 2, 0, 1.4, h, d, 0xd6d9d7);
      box(g, 0, h / 2, side * (d / 2 - 0.7), w, h, 1.4, 0xd6d9d7);
    }
    wellGfx[type] = { mesh, keys };
    g.position.fromArray(model.seat(location, type));
    g.userData.slot = location;
    picks.push(g);
    return g;
  }
  const sourcePlate = plate("source", model.stations.source);
  const tipRack = plate("tips", model.stations.tips);
  plateGroup = plate("reaction", model.stations.reaction);
  const flex = new T.Group(),
    grip = new T.Group();
  flexAxis.slide.add(flex);
  gripAxis.slide.add(grip);
  const gunmetal = 0x40484a,
    alloy = 0xc7cece,
    black = 0x252e31,
    copper = 0xb7824d;
  function rod(parent, x, y, z, rTop, rBottom, h, color) {
    const mesh = new T.Mesh(
      new T.CylinderGeometry(rTop, rBottom, h, 16),
      material(color),
    );
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  // The bridge spans cabinet depth. Its carriage and channel spacing both run front to back.
  const graphite = 0x343738, shaftBlack = 0x17191b;
  const beam = new T.Group();
  flexAxis.bridge.add(beam);
  beam.position.y = model.gantryLift;
  beam.rotation.y = Math.PI / 2;
  const span = prepAllCabinet.depth;
  const beamLeft = -(prepAllCabinet.rear + span);
  const beamCenter = beamLeft + span / 2;
  const shellDepth = 108;
  const shellMid = 17 - shellDepth / 2;
  box(beam, beamCenter, 363, shellMid, span, 6, shellDepth, graphite);
  box(beam, beamCenter, 319, 19 - shellDepth, span, 82, 4, graphite);
  box(beam, beamCenter, 279, shellMid, span, 2, shellDepth, graphite);
  for (const end of [beamLeft + 2, beamLeft + span - 2])
    box(beam, end, 319, shellMid, 4, 82, shellDepth, graphite);
  const endMarkings = new T.TextureLoader().load('assets/hardware/flex-end-markings.jpg', () => { dirty = true; });
  endMarkings.colorSpace = T.SRGBColorSpace;
  const endLabel = new T.Mesh(new T.PlaneGeometry(88, 38), new T.MeshBasicMaterial({ map: endMarkings }));
  endLabel.rotation.y = -Math.PI / 2;
  endLabel.position.set(beamLeft - 0.15, 307, shellMid);
  beam.add(endLabel);
  const face = new T.Shape();
  face.moveTo(0, 278); face.lineTo(span, 278);
  face.lineTo(span, 360); face.lineTo(0, 360); face.closePath();
  for (let col = 0; col < 8; col++) {
    for (const y of [291, 312, 333]) {
      const x = (col + 0.5) * span / 8;
      const slot = new T.Path();
      slot.absarc(x + 17, y, 4, -Math.PI / 2, Math.PI / 2, false);
      slot.absarc(x - 17, y, 4, Math.PI / 2, Math.PI * 1.5, false);
      slot.closePath(); face.holes.push(slot);
    }
  }
  const cheek = new T.Mesh(new T.ExtrudeGeometry(face, {depth: 4, bevelEnabled: false}), material(0x26282a));
  cheek.position.set(beamLeft, 0, 13);
  beam.add(cheek);
  for (const y of [265, 274]) box(beam, beamCenter, y, 7, span, 5, 12, alloy);
  box(flexAxis.slide, 0, 270 + model.gantryLift, 2, 24, 17, 22, graphite);
  box(flex, 0, 55, 45, 43, 8, 130, graphite);
  for (const side of [-1, 1])
    box(flex, side * 18, 50, 45, 8, 6, 130, alloy);
  const boardTexture = new T.TextureLoader().load('assets/hardware/flex-board.jpg', () => { dirty = true; });
  boardTexture.colorSpace = T.SRGBColorSpace;
  const boardFinish = new T.MeshStandardMaterial({ map: boardTexture, roughness: 0.72 });
  const shoes = [], spindles = [], guides = [];
  for (let i = 0; i < 8; i++) {
    const shoe = new T.Group();
    flex.add(shoe);
    shoes.push(shoe);
    // Mirrored four-channel banks feed one common nozzle centreline.
    const side = i % 2 === 0 ? -1 : 1;
    const driveX = side * 18;
    box(shoe, driveX + side * 3, 30, 0, 4.5, 57, 8.4, shaftBlack);
    box(shoe, driveX, 31, -2, 6, 50, 3, graphite);
    const boardX = side * 5;
    box(shoe, boardX, 30, 0, 5.6, 42, 2, 0x253955);
    const boardFace = new T.Mesh(new T.PlaneGeometry(5.6, 42), boardFinish);
    boardFace.position.set(boardX, 30, 1.04);
    shoe.add(boardFace);
    box(shoe, boardX, 14, 1.7, 3.6, 2.3, 1.5, alloy);
    harness(shoe, [[boardX, 14, 2.6], [boardX, 10, 3], [side * 3, 8, 3]], 0.45, 0xaa6031);
    box(shoe, side * 15.6, 31, 1.5, 2.5, 39, 2, alloy);
    rod(shoe, side * 11, 42, 0, 3, 3, 16, alloy);
    rod(shoe, side * 11, 29.5, 0, 3.2, 3.2, 9, graphite);
    rod(shoe, side * 11, 24, 0, 3, 3, 2, alloy);
    box(shoe, side * 10, 19, 0, 8, 2.5, 5, copper);
    rod(shoe, side * 11, 18, 0, 1, 1, 15, copper);
    box(shoe, side * 15, 45, 0, 10, 3, 7, graphite);
    box(shoe, driveX / 2, 8, 0, 23, 5, 7.5, graphite);
    rod(shoe, 0, 6, 0, 3.3, 3.3, 4, shaftBlack);
    for (const y of [9, 14]) {
      const screw = rod(shoe, driveX + side * 4.7, y, 0, 1.5, 1.5, 0.65, alloy);
      screw.rotation.z = Math.PI / 2;
      const recess = rod(shoe, driveX + side * 5.1, y, 0, 0.6, 0.6, 0.2, graphite);
      recess.rotation.z = Math.PI / 2;
    }
    const spindle = new T.Group();
    flex.add(spindle);
    spindles.push(spindle);
    rod(spindle, 0, 2.5, 0, 2.2, 1.1, 5, alloy);
    guides.push(rod(flex, 0, 0, 0, 2.9, 2.9, 1, shaftBlack));
  }
  // TCP is the centre of the opposing pads. The wrist lies outside the plate.
  const wristX = 112,
    mountX = 130;
  function harness(parent, points, thickness, color) {
    const curve = new T.CatmullRomCurve3(
      points.map((v) => new T.Vector3(...v)),
    );
    parent.add(
      new T.Mesh(
        new T.TubeGeometry(curve, 24, thickness, 6, false),
        material(color),
      ),
    );
  }
  const gripWidth = DEVICE.defs.reaction.dimensions.yDimension;
  box(grip, mountX, 101, 0, 33, 63, 43, shaftBlack);
  box(grip, wristX - 4, 74, 0, 66, 8, 86, graphite);
  box(grip, wristX - 8, 67, 0, 56, 5, 119, gunmetal);
  for (const x of [wristX - 30, wristX + 16]) {
    box(grip, x, 64, 0, 5, 4, 119, alloy);
    for (const z of [-34, 34]) rod(grip, x, 78, z, 1.4, 1.4, 1, steel);
  }
  harness(grip, [[141,127,14],[149,112,24],[158,95,36],[152,82,41],[137,89,26]],1.8,shaftBlack);
  box(grip, 145, 116, 22, 5, 3, 5, alloy);
  box(gripAxis.slide, 0, railY + 9, 0, 28, 34, 33, gunmetal);
  const gripMast = box(grip, mountX, 0, 0, 14, 1, 15, steel);
  // The two bent strip fingers straddle the long edges. Only their pads touch.
  const fingers = [-1, 1].map((side) => {
    const g = new T.Group();
    grip.add(g);
    const shape = new T.Shape();
    // One bent metal strip, traced from the jaw slide down to the pad.
    shape.moveTo(128, 65);
    shape.lineTo(70, 65);
    shape.quadraticCurveTo(63, 65, 62, 58);
    shape.lineTo(59, 24);
    shape.quadraticCurveTo(59, 21, 56, 21);
    shape.lineTo(28, 21);
    shape.lineTo(14, 7);
    shape.lineTo(-17, 7);
    shape.lineTo(-17, 1);
    shape.lineTo(17, 1);
    shape.lineTo(31, 15);
    shape.lineTo(60, 15);
    shape.quadraticCurveTo(65, 15, 65, 21);
    shape.lineTo(68, 56);
    shape.quadraticCurveTo(68, 59, 72, 59);
    shape.lineTo(128, 59);
    shape.closePath();
    const strip = new T.Mesh(
      new T.ExtrudeGeometry(shape, {
        depth: 3.6,
        bevelEnabled: true,
        bevelSize: 0.5,
        bevelThickness: 0.5,
        bevelSegments: 1,
      }),
      material(alloy),
    );
    strip.position.z = -1.8;
    g.add(strip);
    box(g, wristX - 7, 65, 0, 57, 7, 9, graphite);
    box(g, 0, 3, 0, 34, 5, 5, steel);
    box(g, 0, 0, -side * 2, 34, 6, 4, gunmetal);
    return g;
  });
  let follow = null,
    focusLast = null;
  let dirty=true, lastState=null, lastElapsed=-1;
  controls.addEventListener("change",()=>{dirty=true});
  let bankDetail = false;
  function focus(which, detail = false) {
    bankDetail = detail;
    dirty=true;
    equipment.body.visible = false;
    follow = which;
    focusLast = null;
  }
  function view(top) {
    focus(null);
    controls.target.set(360, 165, 145);
    camera.position.set(...(top ? [360, 1300, 420] : [855, 790, 1110]));
    camera.zoom = 1;
    camera.lookAt(controls.target);
    camera.updateProjectionMatrix();
    controls.update();
  }
  function viewMachine() {
    focus(null);
    equipment.body.visible = true;
    controls.target.set(430, 335, 130);
    camera.position.copy(controls.target).add(new T.Vector3(350, 190, 1500));
    camera.zoom = Math.min(
      0.79,
      Math.max(0.49, (host.clientWidth / host.clientHeight) * 0.64),
    );
    camera.lookAt(controls.target);
    camera.updateProjectionMatrix();
    controls.update();
  }
  function viewModules() {
    focus(null);
    controls.target.set(362, 80, 34);
    camera.position.copy(controls.target).add(new T.Vector3(-240, 510, 540));
    camera.zoom = 1.85;
    camera.updateProjectionMatrix();
    controls.update();
  }
  function viewPcr() {
    focus(null);
    const [x, , z] = model.center(model.stations.pcr);
    controls.target.set(x, 77, z + laneOf(model.stations.pcr).group.position.z);
    camera.position.copy(controls.target).add(new T.Vector3(500, 180, 205));
    camera.zoom = 2.6;
    camera.updateProjectionMatrix();
    controls.update();
  }
  function viewCarriers() {
    focus(null);
    const high = model.center("1-2"),
      low = model.center("1-1");
    controls.target.set(high[0], 65, (high[2] + low[2]) / 2);
    camera.position.copy(controls.target).add(new T.Vector3(-390, 290, 340));
    camera.zoom = 2.8;
    camera.updateProjectionMatrix();
    controls.update();
  }
  function resize() {
    dirty=true;
    const w = host.clientWidth,
      h = host.clientHeight;
    renderer.setSize(w, h, false);
    const span = Math.max(880, (950 * h) / w);
    camera.left = (-span * w) / h / 2;
    camera.right = -camera.left;
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.near = 1;
    camera.far = 4000;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();
  viewMachine();
  let start;
  renderer.domElement.onpointerdown = (e) => (start = [e.clientX, e.clientY]);
  renderer.domElement.onpointerup = (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5)
      return;
    const r = host.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      camera,
    );
    if (equipment.body.visible && equipment.lowerOpen) {
      const hit = ray.intersectObjects(handles)[0];
      if (hit && ray.intersectObjects(root.children, true).find(h => h.object.isMesh && h.object.visible)?.object === hit.object) toggleLane(hit.object.userData.lane);
    }
    let hit = ray.intersectObjects(picks, true)[0]?.object;
    while (hit && !hit.userData.slot) hit = hit.parent;
    if (hit && !equipment.body.visible) select(hit.userData.slot);
  };
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  const preview = document.getElementById('stackModel');
  const previewContext = preview.getContext('2d');
  const previewCamera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
  previewCamera.layers.set(1);
  scene.traverse(obj => { if (obj.isLight) obj.layers.enable(1); });
  let inspectedSlot = model.stations.reaction, previewKey = '';
  function inspectSlot(key) {
    if (inspectedSlot === key) return;
    inspectedSlot = key;
    dirty = true;
  }
  const expandedCanvas = document.getElementById('expandedStack');
  const expandedContext = expandedCanvas.getContext('2d');
  let expandedOpen = false, separation = 1, expandedKey = '';
  function setSeparation(fraction) {
    separation = fraction;
    expandedKey = '';
    dirty = true;
  }
  function setExpanded(open) {
    expandedOpen = open;
    expandedKey = '';
    dirty = true;
  }
  function drawSlotPreview(s, expanded = false) {
    const key = inspectedSlot;
    const isTips = key === model.stations.tips;
    const occupied = s.plate === key;
    const signature = JSON.stringify([key, occupied, isTips && s.removed,
      key === model.stations.pcr && s.lid,
      (occupied || key === model.stations.source) && s.channels.map(c => [c.src,c.dst])]);
    if (expanded) {
      if (expandedKey === signature) return;
      expandedKey = signature;
    } else {
      if (previewKey === signature) return;
      previewKey = signature;
    }
    const objects = [itemGroups[key]];
    if (key === model.stations.source) objects.push(sourcePlate);
    if (isTips) {
      objects.push(tipRack);
      for (const [well, {tip}] of rackTips) if (!s.removed.includes(well)) objects.push(tip);
    }
    if (occupied) objects.push(plateGroup);
    // The independent tip meshes travel with their rack as a single layer.
    const overlays = expanded ? objects.slice(1) : [];
    const restY = overlays.map(obj => obj.position.y);
    const lift = 75 * separation;
    overlays.forEach((obj, i) => { const layer = obj === plateGroup && (isTips || key === model.stations.source) ? 2 : 1;
      obj.position.y = restY[i] + layer * lift; });
    const viewport = renderer.getViewport(new T.Vector4());
    const meshes = [];
    try {
      scene.updateMatrixWorld(true);
      const bounds = new T.Box3();
      for (const group of objects) group.traverse(mesh => {
        if (!mesh.isMesh) return;
        meshes.push(mesh);
        mesh.layers.enable(1);
        bounds.expandByObject(mesh);
      });
      const size = bounds.getSize(new T.Vector3());
      const target = bounds.getCenter(new T.Vector3());
      const half = Math.max(size.y * 0.86 + (size.x + size.z) * 0.19,
        (size.x + size.z) * 0.32) * 0.65;
      previewCamera.position.copy(target).add(new T.Vector3(380,285,460));
      previewCamera.lookAt(target);
      previewCamera.top = half; previewCamera.bottom = -half;
      previewCamera.right = half * 4/3; previewCamera.left = -previewCamera.right;
      previewCamera.updateProjectionMatrix();
      const w = Math.min(viewport.z, viewport.w * 4/3), h = w * 3/4;
      renderer.setViewport(0, 0, w, h);
      renderer.render(scene, previewCamera);
      const ratio = renderer.getPixelRatio();
      const context = expanded ? expandedContext : previewContext;
      context.drawImage(renderer.domElement, 0, renderer.domElement.height-h*ratio, w*ratio, h*ratio, 0, 0, context.canvas.width, context.canvas.height);
    } finally {
      renderer.setViewport(viewport);
      meshes.forEach(mesh => mesh.layers.disable(1));
      overlays.forEach((obj, i) => { obj.position.y = restY[i]; });
    }
  }
  let prev = "";
  function update(s) {
    const doorMoved = equipment.advanceDoor(performance.now());
    const drawerMoved = advanceDrawers(performance.now());
    if (!dirty && !drawerMoved && !doorMoved && s===lastState && s.elapsed===lastElapsed) return;
    lastState=s; lastElapsed=s.elapsed;
    if (equipment.body.visible) equipment.update(s);
    const [fx, , fy] = s.arms.flex;
    flexAxis.bridge.position.x = fx;
    flexAxis.slide.position.z = fy;
    flex.position.set(0, model.parkHeight, 0);
    const [gx, gz, gy] = s.arms.grip;
    gripAxis.bridge.position.x = gx + mountX;
    gripAxis.slide.position.z = gy;
    grip.position.set(-mountX, gz, 0);
    const mastTop = railY + 12 - gz;
    gripMast.position.y = (mastTop + 120) / 2;
    gripMast.scale.y = mastTop - 120;
    for (const [i, c] of s.channels.entries()) {
      shoes[i].position.z = s.lanes[i];
      spindles[i].position.set(0, s.nozzleZ[i] - model.parkHeight, s.lanes[i]);
    }
    const { tipLength, tipOverlap } = DEVICE.defs.tips.parameters;
    for (const { tip, home } of rackTips.values()) {
      tip.position.fromArray(home);
      tip.position.z += laneOf(model.stations.tips).group.position.z;
      tip.rotation.z = 0;
    }
    for (const [i, c] of s.channels.entries())
      if (c.tip) {
        rackTips
          .get(c.tipWell)
          .tip.position.set(fx, s.nozzleZ[i] + tipOverlap, fy + s.lanes[i]);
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
      const lower = g.position.y + 5,
        upper = 6;
      guides[i].position.set(0, (lower + upper) / 2, g.position.z);
      guides[i].scale.y = upper - lower;
    }
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      fingers[i].position.set(0, 0, side * (gripWidth / 2 + 4 + s.jaw * 10));
    }
    const focusedTool = follow === "auto" ? s.tool : follow;
    gripAxis.bridge.visible = focusedTool !== "flex";
    flexAxis.bridge.visible = focusedTool !== "grip";
    if (follow) {
      const key = follow === "auto" ? s.tool : follow;
      const point = new T.Vector3().fromArray(s.arms[key]);
      if (key === "flex")
        { point.y = (model.parkHeight + Math.min(...s.nozzleZ)) / 2 + 38; point.z = bankDetail ? point.z + (s.lanes[0] + s.lanes[7]) / 2 : -beamCenter; }
      else {
        point.y += 40;
        point.x += 55;
      }
      
      if (!focusLast) {
        controls.target.copy(point);
        camera.position
          .copy(point)
          .add(
            key === "flex"
              ? (bankDetail ? new T.Vector3(220, 35, 660) : new T.Vector3(950, 140, 250))
              : new T.Vector3(-245, 205, 500),
          );
        camera.zoom = bankDetail ? 4 : key === "flex" ? Math.min(1.75, (camera.right - camera.left) / (span * 1.12)) : 2.8;
        camera.updateProjectionMatrix();
      } else {
        const delta = point.clone().sub(focusLast);
        controls.target.add(delta);
        camera.position.add(delta);
      }
      controls.update();
      focusLast = point;
    }
    movePcrLid(s.lid);
    plateGroup.userData.slot = s.plate;
    const p =
      s.plate === "grip"
        ? [
            s.arms.grip[0],
            Math.max(s.plateSupportY, s.arms.grip[1] - s.gripHeight),
            s.arms.grip[2],
          ]
        : model.seat(s.plate, "reaction");
    plateGroup.position.fromArray(p);
    if (s.plate !== "grip") plateGroup.position.z += laneOf(s.plate).group.position.z;
    if (s.plate === model.stations.heat)
      plateGroup.position.x += (Math.sin(s.elapsed * 30) * s.rpm) / 240;
    const sig = JSON.stringify([
      s.removed,
      s.channels.map((c) => [c.sourceWell, c.destWell, c.src, c.dst]),
    ]);
    if (sig !== prev) {
      prev = sig;
      for (const [k, { mesh, keys }] of Object.entries(wellGfx)) {
        keys.forEach((well, i) => {
          let color = 0xb4babb;
          if (k === "tips")
            color = s.removed.includes(well) ? 0x344c58 : 0xe5f2f0;
          else if (
            s.channels.some((c) =>
              k === "source"
                ? c.sourceWell === well && c.src > 0
                : c.destWell === well && c.dst > 0,
            )
          )
            color = k === "source" ? 0x009dbe : 0x009e7d;
          const amount = s.channels.find(
            (c) => (k === "source" ? c.sourceWell : c.destWell) === well,
          );
          const volume = amount
            ? k === "source"
              ? amount.src
              : amount.dst
            : 0;
          const def = DEVICE.defs.reaction,
            w = def.wells[well],
            fraction = Math.cbrt(Math.min(1, volume / w.totalLiquidVolume));
          dummy.position.set(
            w.x - def.dimensions.xDimension / 2,
            def.dimensions.zDimension -
              w.depth +
              Math.max(0.5, fraction * w.depth * 0.84),
            def.dimensions.yDimension / 2 - w.y,
          );
          const radius = (w.diameter / 2) * (0.28 + fraction * 0.62);
          dummy.scale.set(radius, 0.22, radius);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          mesh.setColorAt(i, new T.Color(color));
        });
        mesh.instanceColor.needsUpdate = true;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    drawSlotPreview(s);
    if (expandedOpen) drawSlotPreview(s, true);
    renderer.render(scene, camera);
    dirty=false;
  }
  function toggleDoor(which) {
    if (which === "lower" && drawersOut()) return true;
    return equipment.toggleDoor(which);
  }
  return { update, setSeparation, setExpanded, inspectSlot, toggleDoor, toggleLane, drawers, drawersOut, get lowerOpen() { return equipment.lowerOpen; }, view, focus, viewCarriers, viewMachine, viewModules, viewPcr };
}
