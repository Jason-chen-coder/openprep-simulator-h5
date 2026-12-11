// High-detail Industrial 3D Builders for OpenPrep Gantry, Flex-8 Pipettor & Rotating Barcode Gripper
// Strictly aligned to DeckModel's gantryLift, parkHeight, nozzle TCP, gripper rotation (s.gripR),
// and barcode scanner optics.
window.OpenPrepRobotics = (() => {
  function box(T, parent, x, y, z, w, h, d, mat) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function rod(T, parent, x, y, z, rTop, rBottom, h, mat, segs = 16) {
    const m = new T.Mesh(new T.CylinderGeometry(rTop, rBottom, h, segs), mat);
    m.position.set(x, y, z);
    if (Math.max(rTop, rBottom) <= 2.6) {
      m.userData.noShadow = true;
      m.castShadow = false;
    }
    parent.add(m);
    return m;
  }

  function harness(T, parent, points, thickness, mat) {
    const curve = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
    const m = new T.Mesh(new T.TubeGeometry(curve, 24, thickness, 8, false), mat);
    parent.add(m);
    return m;
  }

  function stadium(shape, cx, cy, halfLen, r) {
    const slot = new shape.constructor();
    slot.absarc(cx + halfLen, cy, r, -Math.PI / 2, Math.PI / 2, false);
    slot.absarc(cx - halfLen, cy, r, Math.PI / 2, Math.PI * 1.5, false);
    slot.closePath();
    return slot;
  }

  function instanced(T, parent, geo, mat, positions, noShadow = false) {
    const mesh = new T.InstancedMesh(geo, mat, positions.length);
    if (noShadow) {
      mesh.userData.noShadow = true;
      mesh.castShadow = false;
    }
    const m = new T.Matrix4();
    positions.forEach((p, i) => {
      m.makeTranslation(p[0], p[1], p[2]);
      mesh.setMatrixAt(i, m);
    });
    parent.add(mesh);
    return mesh;
  }

  // Normalize ExtrudeGeometry millimeter UVs so brushed/bead PBR maps tile at realistic scale
  function normalizeExtrudeUVs(geo, scale = 180) {
    const uv = geo?.attributes?.uv;
    if (!uv) return geo;
    const inv = 1 / scale;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * inv, uv.getY(i) * inv);
    }
    uv.needsUpdate = true;
    return geo;
  }

  function buildGantryFrame(T, mats, root, bounds) {
    const gantryGroup = new T.Group();
    gantryGroup.name = 'GantryStaticFrame';
    root.add(gantryGroup);
    const { left, right, rear, front, railY } = bounds;
    const midX = (left + right) / 2;
    const midZ = (rear + front) / 2;
    const spanX = right - left;
    const spanZ = front - rear;

    // Rear structural extruded 4040 aluminum columns + rear cantilevered X-axis rail (matching real machine)
    // Upper side/front frame rails sit at topRailY (582mm), cleanly above the 568mm front window & Flex-8 beam.
    const topRailY = Math.max(railY + 118, 582);
    const gussetBoltGeo = new T.CylinderGeometry(1.6, 1.6, 1.2, 8);
    gussetBoltGeo.rotateZ(Math.PI / 2);
    const gussetBoltPts = [];
    for (const x of [left, right]) {
      const inwardX = x === left ? 1 : -1;
      box(T, gantryGroup, x, (topRailY + 14) / 2, rear, 32, topRailY + 14, 32, mats.anodizedCharcoal);
      // 4040 T-slot machined recessed channels along column faces
      box(T, gantryGroup, x, (topRailY + 10) / 2, rear + 16.2, 6, topRailY - 12, 1.2, mats.cabinetSeamDark);
      box(T, gantryGroup, x + inwardX * 16.2, (topRailY + 10) / 2, rear, 1.2, topRailY - 12, 6, mats.cabinetSeamDark);
      box(T, gantryGroup, x, (topRailY + 10) / 2, rear + 16.8, 12, topRailY - 14, 1.0, mats.brushedSilver);
      // Heavy anodized flange footplate with chamfered collar & stainless hex anchor bolts
      box(T, gantryGroup, x, 5, rear, 52, 10, 52, mats.anodizedDark);
      box(T, gantryGroup, x, 11.2, rear, 40, 2.6, 40, mats.brushedSilver);
      for (const bx of [-18, 18]) {
        for (const bz of [-18, 18]) {
          rod(T, gantryGroup, x + bx, 11.4, rear + bz, 2.5, 2.5, 2.4, mats.chromeRail, 6);
        }
      }
      // Side upper structural 4040 frame beams above the window opening with T-slot groove
      box(T, gantryGroup, x, topRailY, midZ, 24, 24, spanZ - 18, mats.anodizedDark);
      box(T, gantryGroup, x + inwardX * 12.2, topRailY, midZ, 1.0, 5.5, spanZ - 24, mats.cabinetSeamDark);
      box(T, gantryGroup, x, topRailY + 13, midZ, 14, 2.4, spanZ - 22, mats.brushedSilver);
      // CNC machined corner gusset plates & bolt pairs at rear X-rail height
      box(T, gantryGroup, x, railY - 22, rear + 22, 24, 28, 22, mats.brushedSilver);
      box(T, gantryGroup, x + inwardX * 12.2, railY - 22, rear + 22, 1.6, 20, 14, mats.anodizedCharcoal);
      for (const gy of [railY - 28, railY - 16]) {
        gussetBoltPts.push([x + inwardX * 13.2, gy, rear + 22]);
      }
    }
    instanced(T, gantryGroup, gussetBoltGeo, mats.chromeRail, gussetBoltPts, true);
    // Upper front structural tie-beam hidden above the 568mm front glass window opening
    box(T, gantryGroup, midX, topRailY, front, spanX + 24, 22, 22, mats.anodizedDark);

    // Heavy rear X-axis beam with brushed rail backing, chrome linear guideway & bolt array
    const boltGeo = new T.CylinderGeometry(1.9, 1.9, 1.2, 8);
    boltGeo.rotateX(Math.PI / 2);
    const topBoltGeo = new T.CylinderGeometry(1.5, 1.5, 0.9, 8);
    const sensorLedMat = new T.MeshStandardMaterial({
      color: 0xffb020,
      emissive: 0xff8c00,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    {
      const z = rear;
      const inward = 1;
      box(T, gantryGroup, midX, railY, z, spanX + 26, 28, 26, mats.anodizedDark);
      box(T, gantryGroup, midX, railY + 1, z + inward * 13.6, spanX - 10, 18, 1.8, mats.brushedSilver);
      box(T, gantryGroup, midX, railY - 10, z + inward * 13.4, spanX - 14, 3.2, 1.4, mats.cabinetSeamDark);
      const pts = [];
      const topPts = [];
      for (let x = left + 20; x < right - 10; x += 36) {
        pts.push([x, railY + 1, z + inward * 14.8]);
        topPts.push([x, railY + 21.3, z]);
      }
      instanced(T, gantryGroup, boltGeo, mats.trimDark, pts, true);
      instanced(T, gantryGroup, topBoltGeo, mats.anodizedDark, topPts, true);
      // Polished hard-chrome HIWIN linear profile rail + shoulder steps
      box(T, gantryGroup, midX, railY + 14.2, z, spanX, 3.4, 15, mats.anodizedCharcoal);
      box(T, gantryGroup, midX, railY + 18.2, z, spanX, 6.2, 11.4, mats.chromeRail);
      // Inductive home/limit end-stop bumper assemblies
      for (const ex of [left + 12, right - 12]) {
        box(T, gantryGroup, ex, railY + 16, z, 9, 13, 19, mats.anodizedDark);
        box(T, gantryGroup, ex, railY + 17, z + 9.8, 7.5, 7, 1.6, mats.estopRed);
        box(T, gantryGroup, ex, railY + 22.8, z + 5.5, 2.6, 2.2, 2.6, sensorLedMat);
      }
    }

    // Rear articulated igus-style cable drag chain with cross-ribs & braided umbilical
    const chainZ = rear + 18;
    const chainX0 = 40;
    const chainX1 = 460;
    const midChain = (chainX0 + chainX1) / 2;
    box(T, gantryGroup, midChain, railY + 26, chainZ, chainX1 - chainX0, 3.5, 21, mats.anodizedDark);
    box(T, gantryGroup, midChain, railY + 48, chainZ, chainX1 - chainX0 - 60, 3.5, 21, mats.anodizedDark);
    const links = [];
    for (let x = chainX0 + 6; x < chainX1; x += 9) links.push([x, railY + 34, chainZ]);
    for (let x = chainX0 + 36; x < chainX1 - 30; x += 9) links.push([x, railY + 42, chainZ]);
    instanced(T, gantryGroup, new T.BoxGeometry(5.2, 12.4, 21.4), mats.rubberBlack, links.slice(0, 62), true);
    // Internal flexible umbilical hose visible inside drag chain curve
    harness(
      T,
      gantryGroup,
      [
        [chainX1 - 32, railY + 42, chainZ],
        [chainX0 + 18, railY + 45, chainZ],
        [chainX0 - 8, railY + 37, chainZ],
        [chainX0 + 18, railY + 29, chainZ],
        [chainX1 - 12, railY + 29, chainZ],
      ],
      2.6,
      mats.anodizedCharcoal,
    );
    const loop = new T.Mesh(new T.TorusGeometry(11, 3.2, 8, 18, Math.PI), mats.rubberBlack);
    loop.rotation.z = Math.PI / 2;
    loop.scale.set(1, 1, 3.2);
    loop.position.set(chainX0, railY + 37, chainZ);
    gantryGroup.add(loop);

    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, gantryGroup, { mergeTransparent: false });
  }

  function buildFlex8Assembly(T, mats, root, bounds, model, cabinet, onTextureReady) {
    const { rear, front, railY } = bounds;
    const bridge = new T.Group();
    const slide = new T.Group();
    root.add(bridge);
    bridge.add(slide);

    // Precision rear X-rail cantilevered linear carriage with crimson wiper seals (matching real machine)
    box(T, bridge, 0, railY + 21, rear, 76, 18, 46, mats.brushedSilver);
    for (const sx of [-1, 1]) box(T, bridge, sx * 39.5, railY + 21, rear, 3, 16, 44, mats.estopRed);
    box(T, bridge, 10, railY + 34, rear + 4, 62, 14, 38, mats.anodizedCharcoal);
    // Heavy rear cantilever bracket bolting the Flex-8 beam squarely to the rear X-carriage
    box(T, bridge, 10, railY - 12, rear + 14, 98, 96, 20, mats.anodizedDark);
    box(T, bridge, 10, railY + 24, rear + 18, 86, 28, 16, mats.brushedSilver);

    // Open-top ventilated cantilevered Flex-8 bridge beam aligned to DeckModel.gantryLift
    // Beam local axes (after rotation.y = +PI/2): +X -> -Z(rear), -X -> +Z(front), +Z -> +X(right), -Z -> -X(left)
    const beam = new T.Group();
    bridge.add(beam);
    beam.position.y = model.gantryLift;
    beam.rotation.y = Math.PI / 2;

    const beamFrontWorldZ = 458; // Covers row 4-4 (z=389) with generous margin while staying clear inside the 543mm front glass
    const beamRearWorldZ = rear + 16; // Bolts cleanly onto the rear X-rail cantilever bracket (-166mm)
    const span = beamFrontWorldZ - beamRearWorldZ; // 624mm cantilevered length
    const beamLeft = -beamFrontWorldZ;
    const beamCenter = beamLeft + span / 2;
    const shellLeftZ = -42;
    const shellRightZ = 62;
    const shellDepth = shellRightZ - shellLeftZ; // 104mm sleek body centered near nozzle axis while clearing left cabinet wall
    const shellMid = (shellLeftZ + shellRightZ) / 2; // +10
    const beamBot = 248;
    const beamTop = 368;
    const beamH = beamTop - beamBot; // 120mm
    const beamMidY = (beamBot + beamTop) / 2;

    const bbox = (x, y, z, w, h, d, mat) => box(T, beam, x, y, z, w, h, d, mat);

    // Open-top U-channel chassis: internal dark lower tray + rear end-plate (NO closed top lid so upper motors & rails show!)
    bbox(beamCenter, beamBot + 2, shellMid, span - 10, 4, shellDepth - 10, mats.anodizedDark);
    bbox(beamLeft + span - 3, beamMidY, shellMid, 6, beamH, shellDepth, mats.anodizedDark);

    // Internal chrome Y-axis guide rail & machined ball screw visible through both ventilated cheeks & open top
    bbox(beamCenter, beamMidY + 18, shellMid, span - 24, 9, 10, mats.chromeRail);
    bbox(beamCenter, beamMidY - 8, shellMid - 12, span - 24, 8, 8, mats.brushedSilver);
    const leadScrew = rod(T, beam, beamCenter, beamMidY - 22, shellMid + 10, 4.2, 4.2, span - 24, mats.machinedBlockSilver, 16);
    leadScrew.rotation.z = Math.PI / 2;

    // Twin ventilated glossy-black anodized side cheeks: 3 rows x 8 oblong stadium slots + silver micro-pin array
    const cheekShape = new T.Shape();
    cheekShape.moveTo(0, beamBot);
    cheekShape.lineTo(span, beamBot);
    cheekShape.lineTo(span, beamTop);
    cheekShape.lineTo(0, beamTop);
    cheekShape.closePath();
    for (let col = 0; col < 8; col++) {
      const slotCx = ((col + 0.5) * span) / 8;
      for (const y of [beamBot + 26, beamBot + 56, beamBot + 86]) {
        cheekShape.holes.push(stadium(new T.Path(), slotCx, y, 16, 5.2));
      }
    }
    const cheekGeo = normalizeExtrudeUVs(
      new T.ExtrudeGeometry(cheekShape, {
        depth: 4.5,
        bevelEnabled: true,
        bevelSize: 0.45,
        bevelThickness: 0.45,
        bevelSegments: 1,
      }),
      200,
    );
    const cheekMat = new T.MeshPhysicalMaterial({
      color: 0x181d25,
      roughness: 0.28,
      metalness: 0.66,
      clearcoat: 0.30,
      clearcoatRoughness: 0.24,
      roughnessMap: mats.textures?.beadRoughness || null,
      bumpMap: mats.textures?.beadBump || null,
      bumpScale: 0.14,
      envMapIntensity: 1.38,
    });
    for (const cz of [shellLeftZ, shellRightZ - 4.5]) {
      const cheek = new T.Mesh(cheekGeo, cheekMat);
      cheek.position.set(beamLeft, 0, cz);
      beam.add(cheek);
    }

    // Signature triple V-groove Delrin/stainless bearing roller carriage at front-top of Flex-8 beam (robot1-pipette.png)
    const rollerX = beamLeft + 18;
    const rollerY = beamTop + 20;
    bbox(rollerX + 4, rollerY - 4, shellMid, 32, 16, shellDepth - 14, mats.anodizedCharcoal);
    for (const [rx, ry] of [
      [rollerX - 6, rollerY + 2],
      [rollerX + 6, rollerY + 8],
      [rollerX + 18, rollerY + 2],
    ]) {
      for (const rz of [shellLeftZ + 12, shellRightZ - 12]) {
        const wheel = rod(T, beam, rx, ry, rz, 7.2, 7.2, 5.2, mats.isolatorWhite, 18);
        wheel.rotation.x = Math.PI / 2;
        const hub = rod(T, beam, rx, ry, rz, 3.6, 3.6, 6.2, mats.chromeRail, 14);
        hub.rotation.x = Math.PI / 2;
        const axle = rod(T, beam, rx, ry, rz, 1.8, 1.8, 7.0, mats.trimDark, 10);
        axle.rotation.x = Math.PI / 2;
      }
    }

    // Gleaming micro-pin fastener dots dotted between ventilation slot rows on both cheeks (matching close-up photo)
    const pinGeo = new T.CylinderGeometry(1.1, 1.1, 0.9, 8);
    pinGeo.rotateX(Math.PI / 2);
    const pinPts = [];
    for (let col = 0; col < 8; col++) {
      const px = beamLeft + ((col + 0.5) * span) / 8;
      for (const py of [beamBot + 12, beamBot + 41, beamBot + 71]) {
        pinPts.push([px - 10, py, shellRightZ + 0.55], [px + 10, py, shellRightZ + 0.55]);
        pinPts.push([px - 10, py, shellLeftZ - 0.55], [px + 10, py, shellLeftZ - 0.55]);
      }
    }
    instanced(T, beam, pinGeo, mats.chromeRail, pinPts, true);

    // Signature gleaming brushed-silver horizontal top linear-rail ledge overhanging BOTH beveled cheeks
    for (const sz of [shellLeftZ + 2.5, shellRightZ - 2.5]) {
      bbox(beamCenter, beamTop + 6, sz, span, 12, 7.6, mats.brushedSilver);
      bbox(beamCenter, beamTop + 13.5, sz, span - 8, 3.2, 4.5, mats.chromeRail);
    }
    // Upper left structural perforated silver side rail with circular weight-relief cutouts (matching video frame 3)
    const upperTruss = new T.Shape();
    upperTruss.moveTo(0, beamTop + 12);
    upperTruss.lineTo(span - 16, beamTop + 12);
    upperTruss.lineTo(span - 16, beamTop + 56);
    upperTruss.lineTo(0, beamTop + 56);
    upperTruss.closePath();
    for (let i = 0; i < 10; i++) {
      const hole = new T.Path();
      hole.absarc(34 + i * ((span - 84) / 9), beamTop + 34, 11, 0, Math.PI * 2, true);
      upperTruss.holes.push(hole);
    }
    const trussMesh = new T.Mesh(
      normalizeExtrudeUVs(new T.ExtrudeGeometry(upperTruss, { depth: 4, bevelEnabled: false }), 180),
      mats.brushedSilver,
    );
    trussMesh.position.set(beamLeft + 8, 0, shellLeftZ + 3);
    beam.add(trussMesh);

    // Subtle flush underside guide rails & bottom-edge screw heads (clean flush bottom edge, no bulky dangling bar)
    for (const sz of [shellLeftZ + 7, shellRightZ - 7]) {
      bbox(beamCenter, beamBot - 1.5, sz, span - 14, 3.2, 6, mats.brushedSilver);
    }

    // Front anodized-black end fascia with twin vertical side mechanical cutout windows & yellow hazard decals (matching video frames 1-3)
    const frontW = shellDepth + 12;
    const frontH = beamH + 14;
    const frontShape = new T.Shape();
    frontShape.moveTo(-frontW / 2, -frontH / 2);
    frontShape.lineTo(frontW / 2, -frontH / 2);
    frontShape.lineTo(frontW / 2, frontH / 2);
    frontShape.lineTo(-frontW / 2, frontH / 2);
    frontShape.closePath();
    // Left & right vertical mechanical inspection cutout windows near outer edges
    for (const side of [-1, 1]) {
      const wx = side * (frontW / 2 - 12);
      const win = new T.Path();
      win.moveTo(wx - 5.5, -frontH / 2 + 12);
      win.lineTo(wx + 5.5, -frontH / 2 + 12);
      win.lineTo(wx + 5.5, -frontH / 2 + 64);
      win.lineTo(wx - 5.5, -frontH / 2 + 64);
      win.closePath();
      frontShape.holes.push(win);
    }
    const frontPlate = new T.Mesh(
      normalizeExtrudeUVs(
        new T.ExtrudeGeometry(frontShape, {
          depth: 5,
          bevelEnabled: true,
          bevelSize: 0.45,
          bevelThickness: 0.45,
          bevelSegments: 1,
        }),
        140,
      ),
      cheekMat,
    );
    frontPlate.rotation.y = -Math.PI / 2;
    frontPlate.position.set(beamLeft + 4, beamMidY + 5, shellMid);
    beam.add(frontPlate);
    // Machined brushed-stainless mounting latch clip centered at upper front fascia (robot1-pipette.png)
    bbox(beamLeft - 1.8, beamTop - 6, shellMid, 2.4, 24, 30, mats.brushedSilver);
    for (const sz of [-9, -3, 3, 9]) {
      bbox(beamLeft - 3.2, beamTop - 13, shellMid + sz, 1.0, 5.5, 2.2, mats.trimDark);
    }
    const latchPin = rod(T, beam, beamLeft - 3.2, beamTop + 2, shellMid, 3.0, 3.0, 1.4, mats.chromeRail, 12);
    latchPin.rotation.z = Math.PI / 2;

    // Visible gleaming silver internal linear hardware inside left/right front cutout windows
    for (const side of [-1, 1]) {
      const wz = shellMid + side * (frontW / 2 - 12);
      bbox(beamLeft + 8, beamBot + 36, wz, 5, 48, 8, mats.brushedSilver);
      for (const py of [beamBot + 24, beamBot + 48]) {
        bbox(beamLeft + 6, py, wz, 4, 8, 9, mats.chromeRail);
      }
    }

    // Crisp dual yellow-black triangular hazard decals centered cleanly proud of beveled front fascia (zero Z-fighting)
    const endLabelMat = new T.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const endMarkings = new T.TextureLoader().load('assets/hardware/flex-end-markings.jpg', (tex) => {
      tex.colorSpace = T.SRGBColorSpace;
      endLabelMat.map = tex;
      endLabelMat.needsUpdate = true;
      onTextureReady?.();
    });
    endMarkings.colorSpace = T.SRGBColorSpace;
    endLabelMat.map = endMarkings;
    const endLabel = new T.Mesh(new T.PlaneGeometry(frontW - 34, 48), endLabelMat);
    endLabel.rotation.y = -Math.PI / 2;
    endLabel.position.set(beamLeft - 1.9, beamBot + 42, shellMid);
    endLabel.userData.noShadow = true;
    endLabel.castShadow = false;
    beam.add(endLabel);

    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, bridge, { exclude: [slide, beam], mergeTransparent: false });
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, beam, { exclude: [endLabel], mergeTransparent: false });

    // Internal Y-carriage slide block tucked inside beam
    box(T, slide, 0, beamBot + 24 + model.gantryLift, 32, 42, 22, 64, mats.anodizedCharcoal);

    // 8-channel flexible pipettor head (lives in slide; flex.position.y = model.parkHeight = 258)
    // Dynamic local vertical references so upper motors/cassettes always align flush to beamTop regardless of parkHeight
    const beamBotLocal = beamBot + model.gantryLift - model.parkHeight; // +115mm above parked nozzle tip
    const beamTopLocal = beamTop + model.gantryLift - model.parkHeight; // +235mm above parked nozzle tip
    const flex = new T.Group();
    slide.add(flex);

    const headFallback = new T.Group();
    flex.add(headFallback);

    // Upper black electronic controller cassettes + laser-etched FLEX-8 badge + cooling fins
    const tagBlueMat = new T.MeshStandardMaterial({ color: 0x1d7ef2, roughness: 0.34, metalness: 0.08 });
    box(T, headFallback, 4, beamTopLocal + 35, 22, 46, 56, 58, cheekMat);
    box(T, headFallback, 27.5, beamTopLocal + 53, 8, 2, 14, 18, tagBlueMat);
    box(T, headFallback, 4, beamTopLocal + 5, 32, 54, 8, 86, mats.brushedSilver);
    // CNC cooling ribs on top of electronic cassette
    for (let fi = -2; fi <= 2; fi++) {
      box(T, headFallback, 4 + fi * 8.5, beamTopLocal + 64.5, 22, 2.2, 3.6, 54, mats.anodizedCharcoal);
    }
    if (window.OpenPrepMaterials?.createHardwarePlaqueTexture) {
      const flexPlaqueTex = window.OpenPrepMaterials.createHardwarePlaqueTexture(
        T,
        'FLEX-8 PIPETTOR',
        '8-CH INDEPENDENT · 1-1000 µL',
        '#28c8c0',
      );
      const flexPlaque = new T.Mesh(
        new T.PlaneGeometry(46, 11.5),
        new T.MeshStandardMaterial({
          map: flexPlaqueTex,
          roughness: 0.36,
          metalness: 0.25,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      flexPlaque.rotation.y = Math.PI / 2;
      flexPlaque.position.set(27.8, beamTopLocal + 28, 22);
      flexPlaque.userData.noShadow = true;
      flexPlaque.castShadow = false;
      headFallback.add(flexPlaque);
    }
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, headFallback, { mergeTransparent: false });

    const boardFinish = new T.MeshStandardMaterial({
      color: 0x1c4a6e,
      roughness: 0.44,
      metalness: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const boardTexture = new T.TextureLoader().load('assets/hardware/flex-board.jpg', (tex) => {
      tex.colorSpace = T.SRGBColorSpace;
      boardFinish.map = tex;
      boardFinish.color.setHex(0xffffff);
      boardFinish.needsUpdate = true;
      onTextureReady?.();
    });
    boardTexture.colorSpace = T.SRGBColorSpace;
    boardFinish.map = boardTexture;

    const statusLedMat = new T.MeshStandardMaterial({
      color: 0x35f088,
      emissive: 0x22e870,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const bladeMat = new T.MeshPhysicalMaterial({
      color: 0x181d25,
      roughness: 0.30,
      metalness: 0.62,
      clearcoat: 0.26,
      clearcoatRoughness: 0.26,
      roughnessMap: mats.textures?.beadRoughness || null,
      bumpMap: mats.textures?.beadBump || null,
      bumpScale: 0.12,
      envMapIntensity: 1.35,
    });

    // Dynamic translucent liquid column inside picked-up tips
    const liquidConeGeo = new T.CylinderGeometry(2.05, 0.32, 26, 14);
    liquidConeGeo.translate(0, 13, 0);

    const shoes = [];
    const motors = [];
    const spindles = [];
    const guides = [];
    const tipLiquids = [];

    // Stationary hanging channel housing spans from local y = 12 up into beam interior (beamBotLocal + 14)
    const housingBot = 12;
    const housingTop = beamBotLocal + 14; // ~129mm (103mm hangs cleanly below beamBot, matching real video 1:1)
    const housingH = housingTop - housingBot;
    const housingMidY = (housingBot + housingTop) / 2;

    for (let i = 0; i < 8; i++) {
      // Opposing 4+4 staggered CNC vertical channel housings flanking the common nozzle centerline (x = 0)
      const side = i % 2 === 0 ? -1 : 1;

      // A) Upper syringe/plunger stepper cylinder riding above the silver top rail (moves only along Y with s.lanes[i])
      const motor = new T.Group();
      flex.add(motor);
      motors.push(motor);
      const motorX = side * 16;
      rod(T, motor, motorX, beamTopLocal + 13, 0, 4.1, 4.1, 14, mats.machinedBlockSilver, 16);
      rod(T, motor, motorX, beamTopLocal + 39, 0, 4.0, 4.0, 38, mats.anodizedCharcoal, 16);
      // Machined cooling groove rings + stainless encoder cap + micro wire connector
      rod(T, motor, motorX, beamTopLocal + 29, 0, 4.35, 4.35, 2.2, mats.brushedSilver, 16);
      rod(T, motor, motorX, beamTopLocal + 47, 0, 4.35, 4.35, 2.2, mats.brushedSilver, 16);
      rod(T, motor, motorX, beamTopLocal + 59.5, 0, 3.6, 3.6, 4.2, mats.trimDark, 14);
      rod(T, motor, motorX, beamTopLocal + 62.2, 0, 2.1, 2.1, 1.4, mats.chromeRail, 12);
      box(T, motor, motorX, beamTopLocal + 6, 0, 9.5, 4, 7.6, mats.brushedSilver);
      box(T, motor, motorX + side * 3.8, beamTopLocal + 52, 0, 2.4, 5.2, 3.2, mats.isolatorWhite);
      window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, motor, { mergeTransparent: false });

      // B) Stationary hanging 4+4 CNC vertical channel housing + chrome MGN rail + PCB + syringe barrel (moves only in Y!)
      const shoe = new T.Group();
      flex.add(shoe);
      shoes.push(shoe);

      // Outer precision matte-black vertical CNC housing blade (~103mm visible below beamBot, matching f35/f37 crops)
      const bladeX = side * 20.5;
      box(T, shoe, bladeX, housingMidY, 0, 10.2, housingH, 6.8, bladeMat);
      // Chamfered brushed-titanium structural spine strip along outer edge of blade
      box(T, shoe, bladeX + side * 5.05, housingMidY + 12, 0, 0.9, housingH - 36, 3.6, mats.anodizedCharcoal);
      // Inner structural web & lower beveled foot block
      box(T, shoe, side * 14.0, housingMidY + 2, 0, 5.2, housingH - 6, 4.2, mats.anodizedDark);
      box(T, shoe, side * 17.5, housingBot + 4, 0, 14.5, 9, 6.8, bladeMat);

      // Gleaming polished-steel miniature vertical linear guide rail (MGN-style) running down the hanging blade
      box(T, shoe, side * 14.5, housingMidY - 2, 3.3, 2.8, housingH - 16, 1.8, mats.chromeRail);
      for (let ry = housingBot + 10; ry < housingTop - 16; ry += 16) {
        const railPin = rod(T, shoe, side * 14.5, ry, 4.3, 0.7, 0.7, 0.4, mats.trimDark, 8);
        railPin.rotation.x = Math.PI / 2;
      }

      // Signature gleaming lower silver pulley/bearing wheel visible at bottom-inner edge of each housing (f35_crop)
      const pulley = rod(T, shoe, side * 11.2, housingBot + 4.5, 0, 3.4, 3.4, 4.4, mats.chromeRail, 16);
      pulley.rotation.z = Math.PI / 2;
      const pulleyHub = rod(T, shoe, side * 11.2, housingBot + 4.5, 0, 1.4, 1.4, 5.2, mats.trimDark, 10);
      pulleyHub.rotation.z = Math.PI / 2;

      // 3 gleaming stainless micro-screws aligned vertically on outer lower face of each black blade (matching user photo)
      for (const sy of [housingBot + 5, housingBot + 12, housingBot + 19]) {
        const scr = rod(T, shoe, bladeX + side * 5.2, sy, 0, 1.25, 1.25, 0.7, mats.chromeRail, 10);
        scr.rotation.z = Math.PI / 2;
      }

      // Vertical inner silver syringe barrel, bronze anti-backlash nut & cream nylon collar block inside central cavity
      rod(T, shoe, side * 8.6, housingMidY + 14, 0, 2.3, 2.3, 46, mats.chromeRail, 14);
      rod(T, shoe, side * 8.6, housingBot + 34, 0, 3.1, 3.1, 4.8, mats.copperAccent, 14);
      box(T, shoe, side * 8.6, housingBot + 24, 0, 5.6, 5.4, 6.2, mats.isolatorWhite);

      // Vertical dark blue-teal driver PCB facing forward/inward between blade banks (clean clearance from substrate)
      const pcbX = side * 7.8;
      box(T, shoe, pcbX, housingMidY - 6, 0, 4.6, 66, 1.8, mats.anodizedSlateBlue);
      const pcbFace = new T.Mesh(new T.PlaneGeometry(4.6, 66), boardFinish);
      pcbFace.position.set(pcbX, housingMidY - 6, 1.15);
      shoe.add(pcbFace);
      const pcbBack = new T.Mesh(new T.PlaneGeometry(4.6, 66), boardFinish);
      pcbBack.rotation.y = Math.PI;
      pcbBack.position.set(pcbX, housingMidY - 6, -1.15);
      shoe.add(pcbBack);
      box(T, shoe, pcbX, housingBot + 12, 1.3, 3.2, 2.4, 1.4, mats.brushedSilver);
      if (i < 2) {
        box(T, shoe, pcbX, housingBot + 34, 1.2, 1.8, 1.8, 0.8, statusLedMat);
      }

      // Lower anodized nozzle guide collar bridging housing to centerline (x = 0)
      box(T, shoe, side * 9.5, housingBot + 3.5, 0, 19, 5.4, 6.4, mats.anodizedDark);
      rod(T, shoe, 0, housingBot + 3.5, 0, 3.8, 3.8, 5.8, mats.trimDark, 16);
      rod(T, shoe, 0, housingBot + 0.6, 0, 3.4, 3.4, 1.2, mats.brushedSilver, 16);
      window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, shoe, { mergeTransparent: false });

      // C) Compact nozzle sleeve, Viton O-ring seal & chrome stepped mandrel (bottom tip at exact local y = 0; moves in Y and Z!)
      const spindle = new T.Group();
      flex.add(spindle);
      spindles.push(spindle);
      rod(T, spindle, 0, 10.5, 0, 3.1, 3.1, 6.2, bladeMat, 16);
      rod(T, spindle, 0, 6.4, 0, 3.3, 3.3, 2.0, mats.brushedSilver, 16);
      rod(T, spindle, 0, 4.7, 0, 2.55, 2.55, 0.9, mats.rubberBlack, 16);
      rod(T, spindle, 0, 2.5, 0, 2.35, 1.15, 5.0, mats.chromeRail, 18);

      const tipLiquid = new T.Mesh(liquidConeGeo, mats.liquidSource);
      tipLiquid.position.set(0, -43.0, 0);
      tipLiquid.visible = false;
      tipLiquid.castShadow = false;
      tipLiquid.renderOrder = 1;
      spindle.add(tipLiquid);
      tipLiquids.push(tipLiquid);

      // D) Solid matte-black rectangular vertical Z-slide pipetting shaft extending out of the bottom of the hanging housing
      // Matches the ribbed flat black vertical blocks emerging from center in f35_crop (~110mm max stroke, zero skinny stilts!)
      const guideRail = new T.Group();
      box(T, guideRail, 0, 0, 0, 7.6, 1, 6.0, bladeMat);
      box(T, guideRail, side * 3.9, 0, 0, 1.4, 1, 4.2, mats.anodizedCharcoal);
      box(T, guideRail, 0, 0, 3.1, 1.8, 1, 0.8, mats.brushedSilver);
      flex.add(guideRail);
      guides.push(guideRail);
    }

    window.OpenPrepModelSlots?.registerSlot('pipette_head', flex, headFallback, {
      bounds: { w: 68, h: 66, d: 120, offset: [0, 34, 32] },
      anchor: 'bottom',
    });

    return { bridge, slide, flex, shoes, motors, spindles, guides, tipLiquids, beamCenter, span };
  }

  function buildGripperAssembly(T, mats, root, bounds, reactionDef) {
    const { rear, front, railY } = bounds;
    const midZ = (rear + front) / 2;
    const bridgeLen = front - rear + 22;

    const bridge = new T.Group();
    const slide = new T.Group();
    root.add(bridge);
    bridge.add(slide);

    // Rear X-rail cantilevered linear carriage with crimson wiper end-caps (matching real machine)
    box(T, bridge, 0, railY + 21, rear, 48, 18, 44, mats.brushedSilver);
    for (const sx of [-1, 1]) box(T, bridge, sx * 25.5, railY + 21, rear, 3, 16, 42, mats.estopRed);

    // Brushed aluminum bridge housing with recessed fastener array, chrome Y-guide & orange timing belt (robot2-gripper.png)
    box(T, bridge, 0, railY + 34, midZ, 22, 24, bridgeLen, mats.brushedSilver);
    box(T, bridge, 11.4, railY + 34, midZ, 1.8, 8.5, bridgeLen - 26, mats.chromeRail);
    box(T, bridge, -11.2, railY + 23.5, midZ, 1.2, 2.8, bridgeLen - 14, mats.anodizedCharcoal);
    const recessPts = [];
    for (let i = 0; i < 16; i++) {
      recessPts.push([-11.4, railY + 36, rear + 26 + (i * (bridgeLen - 64)) / 15]);
    }
    const bridgeScrewGeo = new T.CylinderGeometry(1.5, 1.5, 1.2, 8);
    bridgeScrewGeo.rotateZ(Math.PI / 2);
    instanced(T, bridge, bridgeScrewGeo, mats.trimDark, recessPts, true);

    // Signature orange timing belt, flanged CNC pulleys & rear NEMA Y-axis drive motor
    box(T, bridge, -9.5, railY + 51, midZ, 3.8, 8.2, bridgeLen - 36, mats.timingBeltOrange);
    for (const pz of [rear + 14, front - 14]) {
      const pulley = rod(T, bridge, -9.5, railY + 51, pz, 7.6, 7.6, 9.2, mats.machinedBlockSilver, 20);
      pulley.rotation.z = Math.PI / 2;
      const flangeL = rod(T, bridge, -14.2, railY + 51, pz, 9.0, 9.0, 1.0, mats.chromeRail, 20);
      flangeL.rotation.z = Math.PI / 2;
      const axle = rod(T, bridge, -14.8, railY + 51, pz, 2.2, 2.2, 1.6, mats.trimDark, 10);
      axle.rotation.z = Math.PI / 2;
    }
    // Rear NEMA stepper motor block driving the Y timing belt
    box(T, bridge, 0, railY + 54, rear + 18, 28, 34, 28, mats.anodizedDark);
    box(T, bridge, 0, railY + 72.5, rear + 18, 24, 3.2, 24, mats.machinedBlockSilver);

    // Upper structural cross-bar + iconic twin curved white-silver FFC ribbon loops (matching robot2-gripper.png)
    box(T, bridge, 0, railY + 64, midZ, 22, 12, bridgeLen, mats.brushedSilver);
    box(T, bridge, 0, railY + 70.4, midZ, 12, 1.4, bridgeLen - 18, mats.anodizedCharcoal);
    for (const ez of [rear + 9, front - 9]) {
      box(T, bridge, 0, railY + 50, ez, 22, 42, 16, mats.brushedSilver);
      box(T, bridge, -11.3, railY + 46, ez, 1.2, 24, 9, mats.anodizedCharcoal);
    }
    // Twin arched flexible ribbon cable loops gliding above the bridge
    for (const z0 of [midZ - 85, midZ + 125]) {
      harness(
        T,
        bridge,
        [
          [0, railY + 71, z0],
          [0, railY + 95, z0 - 24],
          [0, railY + 106, z0 - 66],
          [0, railY + 105, z0 - 115],
        ],
        1.5,
        mats.isolatorWhite,
      );
    }

    // Y-carriage slide block straddling the bridge with machined bevel collars
    box(T, slide, 0, railY + 24, 0, 38, 46, 46, mats.anodizedDark);
    box(T, slide, 0, railY + 48, 0, 34, 4, 42, mats.brushedSilver);
    for (const sz of [-1, 1]) box(T, slide, 0, railY + 24, sz * 23.5, 34, 38, 2, mats.estopRed);

    const grip = new T.Group();
    slide.add(grip);

    // Exact TCP geometry matching DeckModel (mountX = 130 so Z-mast stays centered under slide during R rotation)
    const wristX = 112;
    const mountX = 130;
    const gripWidth = reactionDef.dimensions.yDimension;

    // Multi-layered CNC Z-mast column (height=1 group scaled in update() to connect wrist to slide cleanly)
    const gripMast = new T.Group();
    gripMast.position.set(mountX, 0, 0);
    grip.add(gripMast);
    box(T, gripMast, 0, 0, 0, 18, 1, 18, mats.brushedSilver);
    box(T, gripMast, -9.2, 0, 0, 1.4, 1, 8, mats.anodizedDark);
    box(T, gripMast, 9.2, 0, 0, 1.8, 1, 6.5, mats.chromeRail);
    box(T, gripMast, 0, 0, 9.2, 7.2, 1, 1.2, mats.anodizedCharcoal);
    box(T, gripMast, 0, 0, -9.2, 7.2, 1, 1.2, mats.anodizedCharcoal);

    // Wrist servo housing, finned rotary gearbox & graduated encoder collar
    box(T, grip, mountX, 102, 0, 36, 64, 46, mats.anodizedDark);
    box(T, grip, mountX, 102, 0, 37.2, 6, 47.2, mats.anodizedCharcoal);
    for (const fy of [84, 92, 112, 120]) {
      box(T, grip, mountX, fy, 0, 37.6, 1.6, 47.4, mats.trimDark);
    }
    for (const sy of [76, 128]) {
      for (const sz of [-18, 18]) {
        const bolt = rod(T, grip, mountX + 18.4, sy, sz, 1.5, 1.5, 1.0, mats.chromeRail, 8);
        bolt.rotation.z = Math.PI / 2;
      }
    }
    rod(T, grip, wristX + 6, 134, 0, 13, 13, 30, mats.rubberBlack, 20);
    rod(T, grip, wristX + 6, 118, 0, 15.2, 15.2, 3.8, mats.brushedSilver, 20);
    rod(T, grip, wristX + 6, 149.5, 0, 10.5, 10.5, 2.2, mats.machinedBlockSilver, 18);
    rod(T, grip, wristX - 2, 82, 0, 18.5, 18.5, 10.5, mats.anodizedCharcoal, 24);
    rod(T, grip, wristX - 2, 82, 0, 19.2, 19.2, 2.2, mats.chromeRail, 24);
    box(T, grip, wristX - 4, 74, 0, 68, 8, 92, mats.anodizedDark);
    box(T, grip, wristX - 4, 78.4, 0, 64, 1.4, 88, mats.brushedSilver);
    box(T, grip, wristX - 8, 67, 0, 58, 5, 124, mats.anodizedCharcoal);

    // Dual chrome jaw guide rails & socket screws
    for (const x of [wristX - 30, wristX + 16]) {
      box(T, grip, x, 64, 0, 5, 4, 122, mats.chromeRail);
      for (const z of [-48, -24, 0, 24, 48]) {
        rod(T, grip, x, 79.4, z, 1.5, 1.5, 1.4, mats.chromeRail, 10);
      }
    }

    // Dual curved black braided cable harnesses with metallic strain-relief gland & nylon clamp
    harness(T, grip, [[141, 127, 14], [149, 112, 24], [158, 95, 36], [152, 82, 41], [137, 89, 26]], 2.0, mats.rubberBlack);
    harness(T, grip, [[141, 123, -10], [148, 108, -19], [154, 92, -26], [145, 81, -24], [134, 87, -15]], 1.45, mats.anodizedCharcoal);
    box(T, grip, 145, 116, 22, 5.5, 3.5, 6, mats.isolatorWhite);
    rod(T, grip, 141, 127, 14, 3.2, 3.2, 4.5, mats.machinedBlockSilver, 12);

    // Gripper-mounted barcode scanner + metallic hood bezel + optics lens + status LED + green scan fan + red laser aimer
    box(T, grip, wristX - 28, 52, 0, 19, 16.5, 29, mats.anodizedDark);
    box(T, grip, wristX - 37.8, 52, 0, 2.2, 13.5, 23.5, mats.brushedSilver);
    box(T, grip, wristX - 39.0, 52, 0, 1.4, 9.6, 18.6, mats.smokedGlass);
    const lens = rod(T, grip, wristX - 36.8, 52, 0, 3.4, 3.4, 2.6, mats.trimDark, 14);
    lens.rotation.z = Math.PI / 2;
    const scannerLedMat = new T.MeshStandardMaterial({
      color: 0xff5a2b,
      emissive: 0xff4518,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const scannerLed = new T.Mesh(new T.BoxGeometry(1.6, 2.8, 2.8), scannerLedMat);
    scannerLed.position.set(mountX + 18.5, 94, 0);
    grip.add(scannerLed);

    const beamShape = new T.Shape();
    beamShape.moveTo(0, 0);
    beamShape.lineTo(-108, -28);
    beamShape.lineTo(-108, 28);
    beamShape.closePath();
    const scanBeam = new T.Mesh(
      new T.ShapeGeometry(beamShape),
      new T.MeshBasicMaterial({
        color: 0x35e87a,
        transparent: true,
        opacity: 0.26,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    scanBeam.rotation.x = Math.PI / 2;
    scanBeam.rotation.z = 0.36;
    scanBeam.position.set(wristX - 38, 49, 0);
    scanBeam.visible = false;
    grip.add(scanBeam);

    const scanLine = new T.Mesh(
      new T.BoxGeometry(1.6, 2.0, 44),
      new T.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.92 }),
    );
    scanLine.position.set(wristX - 142, 8, 0);
    scanLine.visible = false;
    grip.add(scanLine);

    const greenCap = new T.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.42, metalness: 0.1 });

    // Opposing CNC aluminum side-grip fingers with normalized bevel UVs & ribbed nitrile rubber pads
    const fingers = [-1, 1].map((side) => {
      const g = new T.Group();
      grip.add(g);
      // HIWIN linear carriage block with stainless mounting bolts
      box(T, g, wristX - 7, 65, 0, 26, 8, 12, mats.estopRed);
      box(T, g, wristX + 6.5, 65, 0, 2, 7.5, 11, greenCap);
      for (const sx of [-8, 4]) {
        rod(T, g, wristX - 7 + sx, 69.3, 0, 1.3, 1.3, 0.9, mats.chromeRail, 10);
      }

      const shape = new T.Shape();
      shape.moveTo(128, 65);
      shape.lineTo(86, 65);
      shape.quadraticCurveTo(79, 65, 78, 58);
      shape.lineTo(75, 24);
      shape.quadraticCurveTo(75, 21, 72, 21);
      shape.lineTo(28, 21);
      shape.lineTo(14, 7);
      shape.lineTo(-17, 7);
      shape.lineTo(-17, 1);
      shape.lineTo(17, 1);
      shape.lineTo(31, 15);
      shape.lineTo(76, 15);
      shape.quadraticCurveTo(81, 15, 81, 21);
      shape.lineTo(84, 56);
      shape.quadraticCurveTo(84, 59, 88, 59);
      shape.lineTo(128, 59);
      shape.closePath();

      const strip = new T.Mesh(
        normalizeExtrudeUVs(
          new T.ExtrudeGeometry(shape, {
            depth: 4.4,
            bevelEnabled: true,
            bevelSize: 0.55,
            bevelThickness: 0.55,
            bevelSegments: 2,
          }),
          90,
        ),
        mats.machinedBlockSilver,
      );
      strip.position.z = -2.2;
      g.add(strip);

      box(T, g, wristX - 7, 65, 0, 57, 7, 9, mats.anodizedDark);
      box(T, g, 0, 3, 0, 36, 5.5, 5.2, mats.brushedSilver);
      // High-friction ribbed black nitrile rubber pad (inner face lands flush at -side * 4)
      box(T, g, 0, 0, -side * 2, 36, 7, 4, mats.rubberBlack);
      for (let gx = -14; gx <= 14; gx += 4) {
        box(T, g, gx, 0, -side * 4.05, 1.4, 6.2, 0.35, mats.anodizedCharcoal);
      }
      for (const bx of [-12, 0, 12]) {
        rod(T, g, bx, 6.2, 0, 1.35, 1.35, 1.3, mats.chromeRail, 10);
      }
      window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, g, { mergeTransparent: false });
      return g;
    });

    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, bridge, { exclude: [slide], mergeTransparent: false });
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, slide, { exclude: [grip], mergeTransparent: false });
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, gripMast, { mergeTransparent: false });
    window.OpenPrepGeomOpt?.mergeStaticMeshes?.(T, grip, {
      exclude: [gripMast, scannerLed, scanBeam, scanLine, ...fingers],
      mergeTransparent: false,
    });

    return {
      bridge,
      slide,
      grip,
      gripMast,
      fingers,
      mountX,
      gripWidth,
      scannerLedMat,
      scanBeam,
      scanLine,
    };
  }

  return {
    buildGantryFrame,
    buildFlex8Assembly,
    buildGripperAssembly,
  };
})();
