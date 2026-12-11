// High-detail Industrial 3D Builders for OpenPrep Modules, Stackers & Consumables
// Every module registers a GLB override slot via OpenPrepModelSlots while rendering
// CNC-chamfered anodized aluminum, cooling fin arrays, socket screws & translucent PP fallbacks.
window.OpenPrepModules = (() => {
  function box(T, parent, x, y, z, w, h, d, mat) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function cyl(T, parent, x, y, z, rTop, rBottom, h, mat, segs = 18) {
    const m = new T.Mesh(new T.CylinderGeometry(rTop, rBottom, h, segs), mat);
    m.position.set(x, y, z);
    if (Math.max(rTop, rBottom) <= 3.6) {
      m.userData.noShadow = true;
      m.castShadow = false;
    }
    parent.add(m);
    return m;
  }

  function roundedRectShape(T, w, d, r) {
    const s = new T.Shape();
    const hw = w / 2;
    const hd = d / 2;
    s.moveTo(-hw + r, -hd);
    s.lineTo(hw - r, -hd);
    s.quadraticCurveTo(hw, -hd, hw, -hd + r);
    s.lineTo(hw, hd - r);
    s.quadraticCurveTo(hw, hd, hw - r, hd);
    s.lineTo(-hw + r, hd);
    s.quadraticCurveTo(-hw, hd, -hw, hd - r);
    s.lineTo(-hw, -hd + r);
    s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
    return s;
  }

  // Normalize ExtrudeGeometry millimeter UVs so brushed/bead PBR maps tile realistically
  function normalizeExtrudeUVs(geo, scale = 140) {
    const uv = geo?.attributes?.uv;
    if (!uv) return geo;
    const inv = 1 / scale;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * inv, uv.getY(i) * inv);
    }
    uv.needsUpdate = true;
    return geo;
  }

  function addHardwarePlaque(T, parent, x, y, z, w, h, title, subtitle, accent, warning = false, rotY = 0, rotX = 0) {
    if (!window.OpenPrepMaterials?.createHardwarePlaqueTexture) return null;
    const tex = window.OpenPrepMaterials.createHardwarePlaqueTexture(T, title, subtitle, accent, warning);
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshStandardMaterial({
        map: tex,
        roughness: 0.36,
        metalness: 0.28,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.rotation.x = rotX;
    mesh.userData.noShadow = true;
    mesh.castShadow = false;
    parent.add(mesh);
    return mesh;
  }

  function chamferedSlab(T, parent, x, y, z, w, h, d, r, mat) {
    const b = Math.min(0.85, h * 0.25);
    const geo = normalizeExtrudeUVs(
      new T.ExtrudeGeometry(roundedRectShape(T, Math.max(2, w - b * 2), Math.max(2, d - b * 2), r), {
        depth: Math.max(0.8, h - b * 2),
        bevelEnabled: true,
        bevelSize: b,
        bevelThickness: b,
        bevelSegments: 2,
        curveSegments: 10,
      }),
      130,
    );
    const m = new T.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y - h / 2 + b, z);
    parent.add(m);
    return m;
  }

  function addCoolingFins(T, parent, count, x, y, z, spacing, alongZ, height, depth, mat) {
    const geo = new T.BoxGeometry(alongZ ? depth : 1.5, height, alongZ ? 1.5 : depth);
    const fins = new T.InstancedMesh(geo, mat, count);
    fins.userData.noShadow = true;
    fins.castShadow = false;
    const m = new T.Matrix4();
    for (let i = 0; i < count; i++) {
      m.makeTranslation(
        x + (alongZ ? 0 : i * spacing),
        y,
        z + (alongZ ? i * spacing : 0),
      );
      fins.setMatrixAt(i, m);
    }
    parent.add(fins);
    return fins;
  }

  function registerOverride(id, hostGroup, fallbackGroup, bounds) {
    window.OpenPrepModelSlots?.registerSlot(id, hostGroup, fallbackGroup, { bounds, anchor: 'bottom' });
  }

  function resolveCatalogDef(def) {
    const ln = def?.parameters?.loadName || def?.name || '';
    return (typeof LABWARE_CATALOG !== 'undefined' && LABWARE_CATALOG?.byLoadName?.[ln]) || def;
  }

  function applyLabwareShadows(obj) {
    obj.traverse((child) => {
      if (child.isMesh) {
        if (child.userData?.noShadow) {
          child.castShadow = false;
        } else {
          child.castShadow = true;
        }
        child.receiveShadow = true;
      }
    });
    return obj;
  }

  function buildPlateCarrier(T, mats, kind, def, reactionDef, slotKey) {
    const host = new T.Group();
    const { xDimension: w, yDimension: d, zDimension: height } = def.dimensions;
    const grain = mats.anodizedDark?.roughnessMap || mats.brushedSilver?.roughnessMap || null;
    const built = Labware3D.build(T, resolveCatalogDef(def), { separateTips: false, grainTexture: grain, sharedMaterials: true, mergeStatic: true });
    const g = applyLabwareShadows(built.group);
    host.add(g);

    registerOverride(`carrier_${slotKey || kind}`, host, g, { w, h: height, d });
    return host;
  }

  function buildBioerPcr(T, mats, slot, seatPos, centerPos, plateDef) {
    const host = new T.Group();
    const g = new T.Group();
    host.add(g);
    const w = slot.Length;
    const d = slot.Width;
    const h = slot.Height;
    const [seatX, seatY, seatZ] = seatPos;
    const cx = seatX - centerPos[0];
    const cz = seatZ - centerPos[2];
    const baseH = h * 0.53;

    // Lower anodized slate-blue chassis matching thermocycler.png
    chamferedSlab(T, g, 0, baseH / 2, 0, w, baseH, d, 3.5, mats.anodizedSlateBlue);
    box(T, g, 0, baseH - 1.2, 0, w - 0.5, 1.6, d - 0.5, mats.trimDark);

    // Front lower vertical heatsink louver grille
    box(T, g, -4, (baseH - 6) / 2 + 2, d / 2 - 2.5, w - 26, baseH - 10, 4, mats.trimDark);
    addCoolingFins(
      T,
      g,
      26,
      -(w - 34) / 2 - 4,
      (baseH - 6) / 2 + 2,
      d / 2 - 0.9,
      (w - 34) / 25,
      false,
      baseH - 12,
      2.6,
      mats.brushedSilver,
    );

    // 7-hole circular micro-vent cluster on front-right cheek
    const ventCx = w / 2 - 9;
    const ventCy = 15;
    for (let k = 0; k < 7; k++) {
      const ang = k === 0 ? 0 : ((k - 1) / 6) * Math.PI * 2;
      const rad = k === 0 ? 0 : 4.2;
      const hole = cyl(
        T,
        g,
        ventCx + Math.cos(ang) * rad,
        ventCy + Math.sin(ang) * rad,
        d / 2 + 0.1,
        1.0,
        1.0,
        0.5,
        mats.trimDark,
        10,
      );
      hole.rotation.x = Math.PI / 2;
    }

    // Front-left status LED bar inside recessed dark bezel + laser-etched Bioer PCR nameplate (clean Z clearance)
    box(T, g, -w / 2 + 18, baseH - 6, d / 2 + 0.15, 24, 5.0, 0.9, mats.trimDark);
    box(T, g, -w / 2 + 18, baseH - 6, d / 2 + 0.50, 20, 2.6, 0.8, mats.ledPcr);
    addHardwarePlaque(T, g, w / 2 - 36, baseH - 6.2, d / 2 + 0.65, 44, 10.5, 'BIOER PCR-96', '4–99°C · HOT', '#3b82f6', true);

    // Rear upper thermal housing cowl
    const housingDepth = d * 0.47;
    const rearCenter = (housingDepth - d) / 2;
    chamferedSlab(T, g, 0, h - 2.5, rearCenter, w - 1, 5, housingDepth, 3, mats.anodizedSlateBlue);
    box(T, g, 0, (h + baseH) / 2, -d / 2 + 2.5, w - 2, h - baseH, 5, mats.anodizedSlateBlue);
    for (const side of [-1, 1]) {
      box(T, g, side * (w / 2 - 2.5), (h + baseH) / 2, rearCenter, 5, h - baseH, housingDepth, mats.anodizedSlateBlue);
      for (const [along, heightFrac] of [
        [-0.4, 0.2],
        [0.05, 0.08],
        [0.44, 0.08],
        [-0.38, 0.50],
        [-0.08, 0.50],
        [0.24, 0.48],
      ]) {
        const screw = cyl(T, g, side * (w / 2 + 0.1), h * heightFrac, d * along, 2.2, 2.2, 0.8, mats.brushedSilver, 12);
        screw.rotation.z = Math.PI / 2;
      }
    }

    // Dark recessed tray & dual chrome linear slide rails
    box(T, g, 0, baseH + 1, d * 0.235, w - 5, 2, d * 0.53, mats.trimDark);
    for (const side of [-1, 1]) {
      box(T, g, cx + side * 50, baseH + 2.5, cz, 6, 3.5, d * 0.5, mats.chromeRail);
    }

    // CNC machined bright silver 96-well thermal block aligned strictly to model.seat('4-1','reaction')
    const bw = plateDef.dimensions.xDimension;
    const bd = plateDef.dimensions.yDimension;
    const blockShape = new T.Shape();
    blockShape.moveTo(-bw / 2, -bd / 2);
    blockShape.lineTo(bw / 2, -bd / 2);
    blockShape.lineTo(bw / 2, bd / 2);
    blockShape.lineTo(-bw / 2, bd / 2);
    blockShape.closePath();
    for (const well of Object.values(plateDef.wells)) {
      const hole = new T.Path();
      hole.absarc(well.x - bw / 2, well.y - bd / 2, well.diameter / 2, 0, Math.PI * 2, true);
      blockShape.holes.push(hole);
    }
    const thickness = seatY - baseH - 2;
    const bed = new T.Mesh(
      normalizeExtrudeUVs(new T.ExtrudeGeometry(blockShape, { depth: thickness, bevelEnabled: false, curveSegments: 8 }), 110),
      mats.machinedBlockSilver,
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(cx, seatY - thickness, cz);
    g.add(bed);

    for (const side of [-1, 1]) {
      box(T, g, cx + side * (bw / 2 + 3.2), seatY - thickness / 2 + 1.5, cz, 4.5, thickness + 3, bd + 4, mats.brushedSilver);
      cyl(T, g, cx + side * (bw / 2 + 3.2), seatY + 4.5, cz + bd / 2 - 4, 1.3, 1.3, 4, mats.chromeRail, 10);
    }

    // Sliding heated thermal lid (lives on host so it still animates cleanly)
    const lid = new T.Group();
    host.add(lid);
    chamferedSlab(T, lid, 0, 10, 0, bw + 6, 14, bd + 8, 3, mats.anodizedSlateBlue);
    box(T, lid, 0, 17.2, 0, bw - 8, 1.2, bd - 10, mats.brushedSilver);
    addHardwarePlaque(T, lid, 0, 17.95, bd * 0.22, 46, 11.5, 'HEATED LID', '105°C · DO NOT TOUCH', '#f2b824', true, 0, -Math.PI / 2);
    box(T, lid, 0, 1.5, 0, bw + 1, 3, bd + 2, mats.machinedBlockSilver);
    for (const side of [-1, 1]) {
      box(T, lid, side * (bw / 2 + 4), 7, 0, 3, 10, bd * 0.72, mats.brushedSilver);
      for (const lz of [-bd * 0.24, bd * 0.24]) {
        const s = cyl(T, lid, side * (bw / 2 + 5.6), 7, lz, 1.4, 1.4, 0.8, mats.chromeRail, 10);
        s.rotation.z = Math.PI / 2;
      }
    }

    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, g, { mergeTransparent: false });
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, lid, { mergeTransparent: false });

    const movePcrLid = (open) => {
      lid.position.set(
        cx,
        seatY + plateDef.dimensions.zDimension + 1 + 6 * Math.min(1, open * 5),
        cz - Math.max(0, (open - 0.2) / 0.8) * d * 0.52,
      );
    };

    registerOverride('pcr', host, g, { w, h, d });
    return { group: host, movePcrLid };
  }

  function buildHeaterShaker(T, mats, slot) {
    const host = new T.Group();
    const g = new T.Group();
    host.add(g);
    const w = slot.Length;
    const d = slot.Width;
    const h = slot.Height;
    const platform = h - 17;

    chamferedSlab(T, g, 0, 4.5, 0, w - 6, 9, d - 6, 3, mats.trimDark);
    chamferedSlab(T, g, 0, (platform - 10) / 2 + 4, 0, w - 3, platform - 10, d - 4, 3, mats.anodizedDark);
    box(T, g, 0, platform * 0.58, 0, w - 2.2, 1.5, d - 3.2, mats.trimDark);
    addCoolingFins(T, g, 24, -w * 0.36, platform * 0.32, d / 2 - 1.2, (w * 0.72) / 23, false, platform * 0.44, 2.2, mats.trimDark);

    for (const side of [-1, 1]) {
      for (const [pz, py] of [[-d * 0.35, platform * 0.3], [d * 0.35, platform * 0.42]]) {
        const s = cyl(T, g, side * (w / 2 - 1.2), py, pz, 1.8, 1.8, 0.8, mats.brushedSilver, 12);
        s.rotation.z = Math.PI / 2;
      }
    }
    box(T, g, -w / 2 + 16, platform * 0.68, d / 2 - 1.55, 18, 4.4, 0.9, mats.trimDark);
    box(T, g, -w / 2 + 16, platform * 0.68, d / 2 - 1.25, 14, 2.2, 0.8, mats.ledHeat);
    addHardwarePlaque(T, g, w / 2 - 30, platform * 0.70, d / 2 - 1.25, 42, 10, 'HEATER-SHAKER', '200-2000 RPM · HOT', '#12c98d', true);

    const shakeStage = new T.Group();
    g.add(shakeStage);
    // Signature white stepped orbital isolator collar matching heater_shaker.png
    chamferedSlab(T, shakeStage, 0, platform - 6.5, 0, w - 5, 6.5, d - 5, 3, mats.isolatorWhite);
    chamferedSlab(T, shakeStage, 0, platform - 0.5, 0, w - 7, 6, d - 6, 2.5, mats.anodizedCharcoal);
    box(T, shakeStage, 0, platform + 2.4, 0, w - 16, 1.2, d - 14, mats.anodizedCharcoal);

    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const cy = platform + 6.5;
        box(T, shakeStage, side * (w / 2 - 4), cy, end * (d / 2 - 9), 3, 13, 15, mats.champagneClip);
        box(T, shakeStage, side * (w / 2 - 10), cy, end * (d / 2 - 4), 15, 13, 3, mats.champagneClip);
        box(T, shakeStage, side * (w / 2 - 2.3), cy - 0.5, end * (d / 2 - 11), 0.7, 9, 2.2, mats.trimDark);
        box(T, shakeStage, side * (w / 2 - 12), cy - 0.5, end * (d / 2 - 2.3), 2.2, 9, 0.7, mats.trimDark);
      }
    }

    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, g, { exclude: [shakeStage], mergeTransparent: false });
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, shakeStage, { mergeTransparent: false });

    registerOverride('heater_shaker', host, g, { w, h, d });
    return { group: host, shakeStage };
  }

  function buildTempControl(T, mats, slot) {
    const host = new T.Group();
    const g = new T.Group();
    host.add(g);
    const w = slot.Length;
    const d = slot.Width;
    const h = slot.Height;
    const platform = h - 5;

    chamferedSlab(T, g, 0, 4.5, 0, w - 8, 9, d - 8, 3, mats.trimDark);
    chamferedSlab(T, g, 0, platform / 2 + 2, 0, w - 3, platform - 6, d - 4, 3.5, mats.anodizedGunmetal);
    // Keep front cooling fins cleanly below the upper status LED & TEMP MODULE nameplate band
    addCoolingFins(T, g, 27, -w * 0.39, platform * 0.37, d / 2 - 1.2, (w * 0.78) / 26, false, platform * 0.44, 2.2, mats.trimDark);
    addCoolingFins(T, g, 18, w / 2 - 1.2, platform * 0.48, -d * 0.38, (d * 0.76) / 17, true, platform * 0.54, 2.2, mats.trimDark);

    for (const side of [-1, 1]) {
      box(T, g, side * (w / 2 - 5), h - 4, 0, 5, 7, d - 8, mats.anodizedCharcoal);
      box(T, g, 0, h - 4, side * (d / 2 - 5), w - 8, 7, 5, mats.anodizedCharcoal);
    }
    chamferedSlab(T, g, 0, platform - 1, 0, w - 12, 5.5, d - 12, 2.5, mats.machinedBlockSilver);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(T, g, sx * (w / 2 - 16), platform + 1.8, sz * (d / 2 - 14), 1.4, 1.4, 0.5, mats.trimDark, 10);
      }
    }
    for (const side of [-1, 1]) {
      for (const [pz, py] of [[-d * 0.32, platform * 0.62], [d * 0.32, platform * 0.24]]) {
        const s = cyl(T, g, side * (w / 2 - 1.1), py, pz, 2.0, 2.0, 0.8, mats.brushedSilver, 12);
        s.rotation.z = Math.PI / 2;
      }
    }
    box(T, g, -w / 2 + 16, platform * 0.76, d / 2 - 1.55, 20, 4.4, 0.9, mats.trimDark);
    box(T, g, -w / 2 + 16, platform * 0.76, d / 2 - 1.25, 16, 2.2, 0.8, mats.ledTemp);
    addHardwarePlaque(T, g, w / 2 - 30, platform * 0.76, d / 2 - 1.25, 42, 10, 'TEMP MODULE', '4–95°C PELTIER', '#1cb2e6', true);

    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, g, { mergeTransparent: false });

    registerOverride('temp', host, g, { w, h, d });
    return host;
  }

  function buildWasteBin(T, mats, slot) {
    const host = new T.Group();
    const g = new T.Group();
    host.add(g);
    const w = slot.Length;
    const d = slot.Width;
    const h = slot.Height;

    for (const side of [-1, 1]) {
      box(T, g, side * (w / 2 - 4), h / 2, 0, 8, h, d, mats.anodizedDark);
      box(T, g, 0, h / 2, side * (d / 2 - 4), w, h, 8, mats.anodizedDark);
      box(T, g, side * (w / 2 - 4), h + 1, 0, 9.5, 3, d + 2, mats.brushedSilver);
      box(T, g, 0, h + 1, side * (d / 2 - 4), w + 2, 3, 9.5, mats.brushedSilver);
    }
    // Corner stainless socket bolts on brushed rim
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(T, g, sx * (w / 2 - 4), h + 2.8, sz * (d / 2 - 4), 1.4, 1.4, 0.8, mats.chromeRail, 10);
      }
    }
    box(T, g, 0, 3, 0, w - 8, 6, d - 8, mats.trimDark);
    const liner = box(T, g, 0, 12, 0, w - 18, 2, d - 18, mats.brushedSilver);
    liner.rotation.z = 0.08;
    box(T, g, 0, h - 10, d / 2 + 0.45, 68, 3.2, 0.8, mats.estopYellow);
    addHardwarePlaque(T, g, 0, h - 24, d / 2 + 0.65, 56, 13.5, 'TIP WASTE', 'BIO-CHUTE · EJECT', '#efc022', true);

    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, g, { mergeTransparent: false });

    registerOverride('trash', host, g, { w, h, d });
    return host;
  }

  function plateContour(T, pw, pd, r, ch = 0) {
    const s = new T.Shape();
    const hw = pw / 2;
    const hd = pd / 2;
    s.moveTo(-hw + r, -hd);
    s.lineTo(hw - r, -hd);
    s.quadraticCurveTo(hw, -hd, hw, -hd + r);
    s.lineTo(hw, hd - r);
    s.quadraticCurveTo(hw, hd, hw - r, hd);
    if (ch > 0) {
      s.lineTo(-hw + ch, hd);
      s.lineTo(-hw, hd - ch);
    } else {
      s.lineTo(-hw + r, hd);
      s.quadraticCurveTo(-hw, hd, -hw, hd - r);
    }
    s.lineTo(-hw, -hd + r);
    s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
    return s;
  }

  function hollowExtrude(T, pw, pd, wallThick, r, depth, mat, ch = 0) {
    const outer = plateContour(T, pw, pd, r, ch);
    const innerR = Math.max(1, r - wallThick * 0.45);
    const innerCh = ch > 0 ? Math.max(0, ch - wallThick * 0.5) : 0;
    const inner = plateContour(T, pw - wallThick * 2, pd - wallThick * 2, innerR, innerCh);
    outer.holes.push(inner);
    const mesh = new T.Mesh(
      normalizeExtrudeUVs(
        new T.ExtrudeGeometry(outer, {
          depth,
          bevelEnabled: true,
          bevelSize: 0.35,
          bevelThickness: 0.35,
          bevelSegments: 2,
          curveSegments: 8,
        }),
        110,
      ),
      mat,
    );
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  function buildTipRack(T, mats, def, location, model, root) {
    const catDef = resolveCatalogDef(def);
    const [w, h, d] = ['xDimension', 'zDimension', 'yDimension'].map((k) => catDef.dimensions[k]);
    const grain = mats.anodizedDark?.roughnessMap || null;
    const built = Labware3D.build(T, catDef, { separateTips: true, grainTexture: grain, sharedMaterials: true, mergeStatic: true });
    const g = applyLabwareShadows(built.group);

    // Front 1D barcode sticker aligned flush on the tapered tip box wall
    const lowerTop = Math.min(Math.max(24, h - 14.8), h - 12.8);
    const bodyH = Math.max(10, lowerTop - 2.2);
    const stickerY = 2.2 + bodyH * 0.48;
    const stickerZ = d / 2 - 1.85;
    const sticker = new T.Mesh(
      new T.PlaneGeometry(54, 13.5),
      new T.MeshStandardMaterial({
        map: mats.textures.barcodeTips,
        roughness: 0.42,
        metalness: 0.02,
      }),
    );
    sticker.position.set(0, stickerY, stickerZ);
    sticker.rotation.x = -Math.atan2(1.5, bodyH);
    sticker.userData.noShadow = true;
    sticker.castShadow = false;
    g.add(sticker);

    const tipSystem = built.tipSystem || null;
    const rackTips = new Map();
    if (tipSystem) {
      applyLabwareShadows(tipSystem.group);
      root.add(tipSystem.group);
      tipSystem.homes = new Array(tipSystem.keys.length);
      tipSystem.keys.forEach((name, idx) => {
        const home = model.well(location, 'tips', name);
        tipSystem.homes[idx] = home;
        tipSystem.setTransform(idx, home[0], home[1], home[2], 0, 1);
        rackTips.set(name, { index: idx, home });
      });
      tipSystem.commit();
    }

    g.position.fromArray(model.seat(location, 'tips'));
    g.userData.slot = location;
    return { group: g, rackTips, tipSystem };
  }

  function buildWellPlate(T, mats, type, def, location, model) {
    const catDef = resolveCatalogDef(def);
    const [w, h, d] = ['xDimension', 'zDimension', 'yDimension'].map((k) => catDef.dimensions[k]);
    const grain = mats.anodizedDark?.roughnessMap || null;
    const built = Labware3D.build(T, catDef, { separateTips: false, grainTexture: grain, sharedMaterials: true, mergeStatic: true });
    const g = applyLabwareShadows(built.group);

    // Front 1D barcode sticker flush on the hard-shell PCR skirt wall
    const plateBarcode = new T.Mesh(
      new T.PlaneGeometry(46, 9.2),
      new T.MeshStandardMaterial({
        map: type === 'source' ? mats.textures.barcodeSource : mats.textures.barcodeReaction,
        roughness: 0.42,
        metalness: 0.02,
      }),
    );
    plateBarcode.position.set(0, h * 0.52, (d - 3.2) / 2 + 0.18);
    plateBarcode.userData.noShadow = true;
    plateBarcode.castShadow = false;
    g.add(plateBarcode);

    // Dynamic sculpted concave-meniscus well liquid instanced mesh (driven by scene.js wellGfx)
    const keys = Object.keys(def.wells);
    const liquidGeo = new T.LatheGeometry(
      [
        [0, 0],
        [0.36, 0.03],
        [0.76, 0.55],
        [0.95, 0.96],
        [0.97, 1.0],
        [0.88, 0.98],
        [0.56, 0.90],
        [0, 0.87],
      ].map(([r, y]) => new T.Vector2(r, y)),
      20,
    );
    const liquidMat = new T.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.02,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      transparent: true,
      opacity: 0.94,
      depthWrite: true,
      envMapIntensity: 2.0,
    });
    const liquidMesh = new T.InstancedMesh(liquidGeo, liquidMat, keys.length);
    liquidMesh.renderOrder = 1;
    liquidMesh.castShadow = false;

    const dummy = new T.Object3D();
    const defaultCol = new T.Color(0xc4cfd6);
    keys.forEach((key, i) => {
      const well = def.wells[key];
      const x = well.x - w / 2;
      const z = d / 2 - well.y;
      dummy.position.set(x, h - well.depth + 0.3, z);
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      liquidMesh.setMatrixAt(i, dummy.matrix);
      liquidMesh.setColorAt(i, defaultCol);
    });
    g.add(liquidMesh);

    g.position.fromArray(model.seat(location, type));
    g.userData.slot = location;
    return { group: g, wellGraphic: { mesh: liquidMesh, keys } };
  }

  function buildDeepwellStack(T, mats, adapterDef, plateDef, location, model) {
    const grain = mats.anodizedDark?.roughnessMap || mats.brushedSilver?.roughnessMap || null;

    // L2: CNC-milled silver aluminum deepwell adapter D (7x11 concave star pillars + fluted perimeter teeth)
    const adapterGroup = applyLabwareShadows(
      Labware3D.build(T, resolveCatalogDef(adapterDef), { separateTips: false, grainTexture: grain, sharedMaterials: true, mergeStatic: true }).group,
    );
    adapterGroup.position.fromArray(model.seat(location, 'deepAdapter'));
    adapterGroup.userData.slot = location;

    // L3: Frosted translucent polypropylene 96-well 1.3 mL U-bottom deepwell plate
    const plateGroup = applyLabwareShadows(
      Labware3D.build(T, resolveCatalogDef(plateDef), { separateTips: false, grainTexture: grain, sharedMaterials: true, mergeStatic: true }).group,
    );
    plateGroup.position.fromArray(model.seat(location, 'deepPlate'));
    plateGroup.userData.slot = location;

    return { adapterGroup, plateGroup };
  }

  function buildStackerBank(T, mats, root, bounds, stacks, stackTypes, defs, labelFn) {
    const stackItems = {};
    const bayGroups = {};
    const picks = [];
    const stackEntries = Object.entries(stacks);
    if (!stackEntries.length) return { stackItems, bayGroups, picks };

    const { left, right, rear } = bounds;
    const midX = (left + right) / 2;
    const rackW = 114;
    const halfW = rackW / 2 - 0.15;
    const rackD = 136;
    const wallH = 212;
    const wallT = 2.4;
    const baseD = 148;
    const baseH = 8;

    const xs = stackEntries.map(([, b]) => b.x);
    const bankY = stackEntries[0][1].y;
    const bankZ = stackEntries[0][1].z;
    const railMinX = Math.min(...xs) - rackW / 2 - 12;
    const railMaxX = Math.max(...xs) + rackW / 2 + 12;
    const railD = baseD + 6;

    // Heavy anodized rear mounting beam & slotted support plate (merged static rail group)
    const railGroup = new T.Group();
    root.add(railGroup);
    box(T, railGroup, midX, bankY - baseH - 9, rear + 7, right - left, 14, 14, mats.anodizedDark);
    const railShape = new T.Shape();
    railShape.moveTo(railMinX, -railD / 2);
    railShape.lineTo(railMaxX, -railD / 2);
    railShape.lineTo(railMaxX, railD / 2);
    railShape.lineTo(railMinX, railD / 2);
    railShape.closePath();
    for (const [, bay] of stackEntries) {
      const hole = new T.Path();
      hole.moveTo(bay.x - 24, -40);
      hole.lineTo(bay.x + 24, -40);
      hole.lineTo(bay.x + 24, 40);
      hole.lineTo(bay.x - 24, 40);
      hole.closePath();
      railShape.holes.push(hole);
    }
    const railMesh = new T.Mesh(
      normalizeExtrudeUVs(
        new T.ExtrudeGeometry(railShape, { depth: 6, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.5, bevelSegments: 1 }),
        240,
      ),
      mats.anodizedCharcoal,
    );
    railMesh.rotation.x = -Math.PI / 2;
    railMesh.position.set(0, bankY - baseH - 6, bankZ + 4);
    railGroup.add(railMesh);
    // Front machined brushed-aluminum fascia strip & bolt row along stacker bank mounting rail
    box(T, railGroup, midX, bankY - baseH - 3.0, bankZ + 4 + railD / 2 + 0.6, railMaxX - railMinX - 4, 5.2, 1.4, mats.brushedSilver);
    for (const [, bay] of stackEntries) {
      for (const bx of [-36, 36]) {
        const b = cyl(T, railGroup, bay.x + bx, bankY - baseH - 3.0, bankZ + 4 + railD / 2 + 1.5, 1.4, 1.4, 0.8, mats.chromeRail, 8);
        b.rotation.x = Math.PI / 2;
      }
    }

    for (const gx of [
      railMinX + 6,
      ...xs.slice(0, -1).map((x, i) => (x + xs[i + 1]) / 2),
      railMaxX - 6,
    ]) {
      box(T, railGroup, gx, bankY - baseH - 10, bankZ - 14, 6, 8, railD - 28, mats.anodizedDark);
    }
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, railGroup, { mergeTransparent: false });

    // Reusable stack labware builder synced directly with Labware3D (compact LOD for stored rear buffer stacks)
    const stackGrain = mats.anodizedDark?.roughnessMap || null;
    function makeStackLabware(kind) {
      const def = resolveCatalogDef(defs[kind === 'tips' ? 'tips' : 'reaction']);
      const built = Labware3D.build(T, def, {
        separateTips: false,
        grainTexture: stackGrain,
        detail: 'compact',
        sharedMaterials: true,
        mergeStatic: true,
      });
      const item = applyLabwareShadows(built.group);
      item.rotation.y = Math.PI / 2;
      return item;
    }

    for (const [bayIdx, [key, bay]] of stackEntries.entries()) {
      const spec = stackTypes[bay.type];
      const host = new T.Group();
      host.position.set(bay.x, bay.y, bay.z);
      host.userData.slot = key;
      root.add(host);
      picks.push(host);
      bayGroups[key] = host;
      stackItems[key] = [];

      const g = new T.Group();
      host.add(g);

      // Dark anodized baseplate with precision central cutout
      const baseShape = new T.Shape();
      baseShape.moveTo(-halfW, -baseD / 2);
      baseShape.lineTo(halfW, -baseD / 2);
      baseShape.lineTo(halfW, baseD / 2);
      baseShape.lineTo(-halfW, baseD / 2);
      baseShape.closePath();
      const baseHole = new T.Path();
      baseHole.moveTo(-22, -38);
      baseHole.lineTo(22, -38);
      baseHole.lineTo(22, 38);
      baseHole.lineTo(-22, 38);
      baseHole.closePath();
      baseShape.holes.push(baseHole);
      const baseMesh = new T.Mesh(
        normalizeExtrudeUVs(
          new T.ExtrudeGeometry(baseShape, { depth: baseH, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.4, bevelSegments: 1 }),
          140,
        ),
        mats.anodizedDark,
      );
      baseMesh.rotation.x = -Math.PI / 2;
      baseMesh.position.set(0, -baseH, 4);
      g.add(baseMesh);
      // Permanent laser-etched metallic stacker bay ID plaque (S-1 .. S-5) cleanly proud of 0.4mm baseplate bevel
      addHardwarePlaque(
        T,
        g,
        0,
        -baseH * 0.5,
        baseD / 2 + 4.90,
        42,
        7.0,
        `STACK ${key.toUpperCase()}`,
        `${spec.layers}L BUFFER`,
        '#28c8c0',
      );

      for (const side of [-1, 1]) {
        box(T, g, side * (halfW - wallT - 1.8), 1.2, 2, 3.6, 2.4, baseD - 10, mats.trimDark);
        box(T, g, side * (halfW - wallT - 4.5), 1.2, baseD / 2 + 1, 7, 2.4, 4, mats.trimDark);
      }

      // Brushed stainless steel side walls with horizontal shelf locking slots (normalized UVs)
      const wallShape = new T.Shape();
      wallShape.moveTo(-rackD / 2, -baseH + 1);
      wallShape.lineTo(rackD / 2, -baseH + 1);
      wallShape.lineTo(rackD / 2, wallH);
      wallShape.lineTo(-rackD / 2, wallH);
      wallShape.closePath();
      for (let layer = 2; layer <= spec.layers; layer++) {
        const sy = spec.layerHeight * (layer - 1);
        const slotHole = new T.Path();
        slotHole.moveTo(-52, sy - 1);
        slotHole.lineTo(52, sy - 1);
        slotHole.lineTo(52, sy + 11);
        slotHole.lineTo(-52, sy + 11);
        slotHole.closePath();
        wallShape.holes.push(slotHole);
      }
      const wallGeo = normalizeExtrudeUVs(
        new T.ExtrudeGeometry(wallShape, {
          depth: wallT,
          bevelEnabled: true,
          bevelSize: 0.25,
          bevelThickness: 0.25,
          bevelSegments: 1,
        }),
        180,
      );
      for (const side of [-1, 1]) {
        const wall = new T.Mesh(wallGeo, mats.stackWallSilver);
        wall.rotation.y = Math.PI / 2;
        wall.position.set(side * (halfW - wallT / 2) - wallT / 2, 0, 0);
        g.add(wall);
        // Subtle chamfered front vertical edge trim & top stiffening bead
        box(T, g, side * (halfW - wallT / 2), wallH + 0.6, 0, wallT + 0.8, 1.4, rackD + 0.6, mats.brushedSilver);
        // Countersunk M4 side base bolts (matching buffer_module_s5.png)
        const exposed = (bayIdx === 0 && side === -1) || (bayIdx === stackEntries.length - 1 && side === 1);
        if (exposed) {
          for (const sz of [-44, 0, 44]) {
            const csk = cyl(T, g, side * (halfW + 0.36), -baseH / 2, sz, 3.1, 3.1, 0.55, mats.anodizedDark, 14);
            csk.rotation.z = Math.PI / 2;
            const screw = cyl(T, g, side * (halfW + 0.64), -baseH / 2, sz, 2.0, 2.0, 0.75, mats.chromeRail, 12);
            screw.rotation.z = Math.PI / 2;
          }
        }
      }

      // Rear brushed sheet metal wall, stiffening ribs, PEM standoffs & optical plate-presence sensor blocks
      box(T, g, 0, wallH / 2, -rackD / 2 + wallT / 2, halfW * 2, wallH, wallT, mats.stackWallSilver);
      for (const side of [-1, 1]) {
        box(T, g, side * (rackW / 2 - 7), wallH / 2, -rackD / 2 + wallT + 0.8, 12, wallH - 4, 1.4, mats.stackShelfSilver);
        for (const ry of [wallH - 12, wallH * 0.56, 22]) {
          const boss = cyl(T, g, side * (rackW / 2 - 8), ry, -rackD / 2 + wallT + 1.6, 3.4, 3.4, 1.4, mats.anodizedCharcoal, 14);
          boss.rotation.x = Math.PI / 2;
          const rivet = cyl(T, g, side * (rackW / 2 - 8), ry, -rackD / 2 + wallT + 2.4, 2.1, 2.1, 1.4, mats.chromeRail, 12);
          rivet.rotation.x = Math.PI / 2;
        }
      }

      const shelfW = halfW * 2 - wallT * 2 - 0.8;
      const shelfD = rackD - 2;
      for (let layer = 2; layer <= spec.layers; layer++) {
        const sy = spec.layerHeight * (layer - 1);
        box(T, g, 0, sy - 0.9, 2, shelfW, 1.8, shelfD, mats.stackShelfSilver);
        // Folded 45° front lead-in lip (matching buffer_module_s5.png)
        const lip = box(T, g, 0, sy - 0.55, shelfD / 2 + 2.5, shelfW - 8, 1.6, 3.2, mats.brushedSilver);
        lip.rotation.x = 0.28;
        // Optical presence sensor module tucked at rear center of each shelf
        box(T, g, 0, sy + 4.0, -rackD / 2 + wallT + 3.2, 12, 5.2, 4.0, mats.anodizedDark);
        for (const side of [-1, 1]) {
          box(T, g, side * (shelfW / 2 - 2.4), sy + 2.1, 0, 5.4, 4.2, 102, mats.stackWallSilver);
          for (const tz of [-28, 28]) {
            box(T, g, side * (shelfW / 2 - 2.4), sy + 4.3, tz, 2.2, 0.6, 11, mats.anodizedCharcoal);
          }
        }
      }

      window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, g, { mergeTransparent: false });
      registerOverride(`stack_${key}`, host, g, { w: rackW, h: wallH, d: baseD });

      // Occupied shelf labware sits on host so it remains visible even if frame GLB is overridden
      for (let layer = 1; layer <= spec.layers; layer++) {
        const entry = bay.labwares?.[String(layer)];
        if (!entry) continue;
        const lw = makeStackLabware(entry.type);
        lw.position.set(0, spec.layerHeight * (layer - 1), 0);
        host.add(lw);
        stackItems[key].push({ layer, group: lw });
      }
      labelFn?.(host, key.toUpperCase(), 0, wallH + 14, rackD / 2 - 4);
    }

    return { stackItems, bayGroups, picks };
  }

  return {
    buildPlateCarrier,
    buildBioerPcr,
    buildHeaterShaker,
    buildTempControl,
    buildWasteBin,
    buildTipRack,
    buildWellPlate,
    buildDeepwellStack,
    buildStackerBank,
  };
})();
