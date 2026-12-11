const Labware3D = (() => {
  function num(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  // Global shared material pool for static main-scene builds (opt-in via sharedMaterials: true)
  const sharedMaterialPool = new Map();

  function matNeedsUv(m) {
    return Boolean(
      m.map ||
      m.roughnessMap ||
      m.metalnessMap ||
      m.bumpMap ||
      m.normalMap ||
      m.emissiveMap ||
      m.alphaMap ||
      m.aoMap ||
      m.clearcoatMap ||
      m.clearcoatRoughnessMap ||
      m.clearcoatNormalMap,
    );
  }

  // Losslessly merges static rigid meshes (and LineSegments) sharing identical material & render flags
  // into single indexed BufferGeometries, dramatically cutting WebGL draw calls with zero visual change.
  function mergeStaticMeshes(T, root, opts = {}) {
    if (!T || !root) return { mergedGroups: 0, removedMeshes: 0 };
    const excludeSet = opts.exclude instanceof Set ? opts.exclude : opts.exclude ? new Set(opts.exclude) : null;
    const mergeTransparent = opts.mergeTransparent !== false;
    const mergeLines = opts.mergeLines !== false;
    const disposeOriginals = opts.disposeOriginals === true;
    const onCreatedGeo = opts.onCreatedGeo;
    const onRemovedGeo = opts.onRemovedGeo;

    root.updateMatrixWorld(true);
    const invRoot = new T.Matrix4().copy(root.matrixWorld).invert();
    const relMatrix = new T.Matrix4();
    const normalMatrix = new T.Matrix3();
    const tmpVec = new T.Vector3();

    const isExcludedOrHidden = (obj) => {
      let cur = obj;
      while (cur && cur !== root) {
        if (!cur.visible) return true;
        if (excludeSet && excludeSet.has(cur)) return true;
        cur = cur.parent;
      }
      return false;
    };

    const meshBuckets = new Map();
    const lineBuckets = new Map();

    root.traverse((obj) => {
      if (obj === root || !obj.visible) return;
      if (isExcludedOrHidden(obj)) return;
      const ud = obj.userData;
      if (ud && (ud.noMerge || ud.deviceScreen || ud.lane || ud.labwareLoadName || ud.isLabwareVault)) return;

      if (obj.isMesh && !obj.isInstancedMesh && !obj.isSkinnedMesh) {
        const geo = obj.geometry;
        const mat = obj.material;
        if (!geo || !mat || Array.isArray(mat) || !geo.attributes?.position) return;
        if (!mergeTransparent && mat.transparent) return;
        if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) return;

        const needUv = matNeedsUv(mat);
        const hasUv = Boolean(geo.attributes.uv);
        const hasColor = Boolean(geo.attributes.color);
        const layersMask = obj.layers ? obj.layers.mask : 1;
        const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${obj.renderOrder || 0}|${ud?.noShadow ? 1 : 0}|${needUv ? (hasUv ? 1 : 0) : 0}|${hasColor ? 1 : 0}|${layersMask}`;
        let list = meshBuckets.get(key);
        if (!list) {
          list = { mat, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, renderOrder: obj.renderOrder || 0, noShadow: Boolean(ud?.noShadow), needUv: needUv && hasUv, hasColor, layersMask, items: [] };
          meshBuckets.set(key, list);
        }
        list.items.push(obj);
      } else if (mergeLines && obj.isLineSegments) {
        const geo = obj.geometry;
        const mat = obj.material;
        if (!geo || !mat || Array.isArray(mat) || !geo.attributes?.position) return;
        const layersMask = obj.layers ? obj.layers.mask : 1;
        const key = `${mat.uuid}|${obj.renderOrder || 0}|${layersMask}`;
        let list = lineBuckets.get(key);
        if (!list) {
          list = { mat, renderOrder: obj.renderOrder || 0, layersMask, items: [] };
          lineBuckets.set(key, list);
        }
        list.items.push(obj);
      }
    });

    const removedGeos = new Set();
    let mergedGroups = 0;
    let removedMeshes = 0;

    for (const bucket of meshBuckets.values()) {
      const items = bucket.items;
      if (items.length < 2) continue;

      let totalVerts = 0;
      let totalIndices = 0;
      const prepared = [];

      for (let i = 0; i < items.length; i++) {
        const mesh = items[i];
        const geo = mesh.geometry;
        const pos = geo.attributes.position;
        if (!pos || pos.count === 0) continue;
        let norm = geo.attributes.normal;
        if (!norm) {
          geo.computeVertexNormals();
          norm = geo.attributes.normal;
        }
        const idx = geo.index;
        const vCount = pos.count;
        const iCount = idx ? idx.count : vCount;
        prepared.push({ mesh, geo, pos, norm, uv: bucket.needUv ? geo.attributes.uv : null, col: bucket.hasColor ? geo.attributes.color : null, idx, vCount, iCount });
        totalVerts += vCount;
        totalIndices += iCount;
      }

      if (prepared.length < 2 || totalVerts === 0 || totalIndices === 0) continue;

      const positions = new Float32Array(totalVerts * 3);
      const normals = new Float32Array(totalVerts * 3);
      const uvs = bucket.needUv ? new Float32Array(totalVerts * 2) : null;
      const colors = bucket.hasColor ? new Float32Array(totalVerts * 3) : null;
      const indices = totalVerts <= 65535 ? new Uint16Array(totalIndices) : new Uint32Array(totalIndices);

      let vOff = 0;
      let iOff = 0;

      for (let p = 0; p < prepared.length; p++) {
        const { mesh, geo, pos, norm, uv, col, idx, vCount, iCount } = prepared[p];
        relMatrix.multiplyMatrices(invRoot, mesh.matrixWorld);
        normalMatrix.getNormalMatrix(relMatrix);
        const flipWinding = relMatrix.determinant() < 0;

        for (let k = 0; k < vCount; k++) {
          const dst3 = (vOff + k) * 3;
          tmpVec.fromBufferAttribute(pos, k).applyMatrix4(relMatrix);
          positions[dst3] = tmpVec.x;
          positions[dst3 + 1] = tmpVec.y;
          positions[dst3 + 2] = tmpVec.z;

          if (norm) {
            tmpVec.fromBufferAttribute(norm, k).applyMatrix3(normalMatrix).normalize();
            normals[dst3] = tmpVec.x;
            normals[dst3 + 1] = tmpVec.y;
            normals[dst3 + 2] = tmpVec.z;
          }
          if (uvs && uv) {
            const dst2 = (vOff + k) * 2;
            uvs[dst2] = uv.getX(k);
            uvs[dst2 + 1] = uv.getY(k);
          }
          if (colors && col) {
            colors[dst3] = col.getX(k);
            colors[dst3 + 1] = col.getY(k);
            colors[dst3 + 2] = col.getZ(k);
          }
        }

        if (idx) {
          if (flipWinding) {
            for (let k = 0; k < iCount; k += 3) {
              indices[iOff + k] = idx.getX(k) + vOff;
              indices[iOff + k + 1] = idx.getX(k + 2) + vOff;
              indices[iOff + k + 2] = idx.getX(k + 1) + vOff;
            }
          } else {
            for (let k = 0; k < iCount; k++) {
              indices[iOff + k] = idx.getX(k) + vOff;
            }
          }
        } else {
          if (flipWinding) {
            for (let k = 0; k < iCount; k += 3) {
              indices[iOff + k] = vOff + k;
              indices[iOff + k + 1] = vOff + k + 2;
              indices[iOff + k + 2] = vOff + k + 1;
            }
          } else {
            for (let k = 0; k < iCount; k++) {
              indices[iOff + k] = vOff + k;
            }
          }
        }

        vOff += vCount;
        iOff += iCount;

        if (mesh.parent) mesh.parent.remove(mesh);
        removedGeos.add(geo);
        removedMeshes++;
      }

      const mergedGeo = new T.BufferGeometry();
      mergedGeo.setAttribute('position', new T.BufferAttribute(positions, 3));
      mergedGeo.setAttribute('normal', new T.BufferAttribute(normals, 3));
      if (uvs) mergedGeo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
      if (colors) mergedGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
      mergedGeo.setIndex(new T.BufferAttribute(indices, 1));
      mergedGeo.computeBoundingSphere();
      mergedGeo.computeBoundingBox();

      const mergedMesh = new T.Mesh(mergedGeo, bucket.mat);
      mergedMesh.castShadow = bucket.castShadow;
      mergedMesh.receiveShadow = bucket.receiveShadow;
      mergedMesh.renderOrder = bucket.renderOrder;
      if (mergedMesh.layers && bucket.layersMask !== undefined) mergedMesh.layers.mask = bucket.layersMask;
      if (bucket.noShadow) mergedMesh.userData.noShadow = true;
      root.add(mergedMesh);
      onCreatedGeo?.(mergedGeo);
      mergedGroups++;
    }

    for (const bucket of lineBuckets.values()) {
      const items = bucket.items;
      if (items.length < 2) continue;
      let totalVerts = 0;
      for (let i = 0; i < items.length; i++) {
        const g = items[i].geometry;
        totalVerts += g.index ? g.index.count : g.attributes.position.count;
      }
      if (totalVerts === 0) continue;
      const positions = new Float32Array(totalVerts * 3);
      let vOff = 0;
      for (let i = 0; i < items.length; i++) {
        const seg = items[i];
        const geo = seg.geometry;
        const pos = geo.attributes.position;
        const idx = geo.index;
        relMatrix.multiplyMatrices(invRoot, seg.matrixWorld);
        const count = idx ? idx.count : pos.count;
        for (let k = 0; k < count; k++) {
          const vi = idx ? idx.getX(k) : k;
          tmpVec.fromBufferAttribute(pos, vi).applyMatrix4(relMatrix);
          const dst3 = (vOff + k) * 3;
          positions[dst3] = tmpVec.x;
          positions[dst3 + 1] = tmpVec.y;
          positions[dst3 + 2] = tmpVec.z;
        }
        vOff += count;
        if (seg.parent) seg.parent.remove(seg);
        removedGeos.add(geo);
        removedMeshes++;
      }
      const mergedLineGeo = new T.BufferGeometry();
      mergedLineGeo.setAttribute('position', new T.BufferAttribute(positions, 3));
      mergedLineGeo.computeBoundingSphere();
      const mergedLines = new T.LineSegments(mergedLineGeo, bucket.mat);
      mergedLines.renderOrder = bucket.renderOrder;
      if (mergedLines.layers && bucket.layersMask !== undefined) mergedLines.layers.mask = bucket.layersMask;
      mergedLines.userData.noShadow = true;
      root.add(mergedLines);
      onCreatedGeo?.(mergedLineGeo);
      mergedGroups++;
    }

    if (disposeOriginals && removedGeos.size > 0) {
      const stillReferenced = new Set();
      root.traverse((o) => {
        if (o.geometry) stillReferenced.add(o.geometry);
      });
      for (const g of removedGeos) {
        if (!stillReferenced.has(g)) {
          onRemovedGeo?.(g);
          g.dispose?.();
        }
      }
    }

    return { mergedGroups, removedMeshes };
  }

  function resolveProfile(def) {
    const ln = def?.parameters?.loadName || def?.name || '';
    const zh = def?.displayNameZh || '';
    const cat = def?.metadata?.displayCategory || '';
    const dims = def?.dimensions || {};
    const w = num(dims.xDimension, 127.76);
    const d = num(dims.yDimension, 85.48);
    const h = num(dims.zDimension, 16);
    const wells = def?.wells || {};
    const wellKeys = Object.keys(wells);
    const firstWell = wellKeys.length ? wells[wellKeys[0]] : null;
    const vol = num(firstWell?.totalLiquidVolume, 0);
    const bottomShape = (def?.groups?.[0]?.metadata?.wellBottomShape || def?.metadata?.wellBottomShape || 'flat').toLowerCase();

    if (cat === 'tipRack' || def?.parameters?.isTiprack) {
      const conductive = Boolean(def?.parameters?.conductive) || /_black/i.test(ln);
      const wideBore = /wideBore/i.test(ln);
      const filtered = /filter/i.test(ln) && !/无滤芯/.test(zh) && !/^openprep_96_tiprack_/i.test(ln);
      let rackColor = 0x15d4c6; // 300ul vivid turquoise
      if (/10ul/i.test(ln) || vol === 10) rackColor = 0xf5f7f9;
      else if (/50ul/i.test(ln) || vol === 50) rackColor = 0x4696fb;
      else if (/200ul/i.test(ln) || vol === 200) rackColor = 0x1b1d22;
      else if (/300ul/i.test(ln) || vol === 300) rackColor = 0x15d4c6;
      else if (/1000ul/i.test(ln) || vol === 1000) rackColor = 0xf7e442;
      return {
        archetype: 'tipRack',
        loadName: ln,
        rackColor,
        conductive,
        wideBore,
        filtered,
        volume: vol,
        dimensions: { w, d, h },
      };
    }

    if (/plate_carrier_(high|low)_adapter/i.test(ln) || ln === 'openprep_plate_carrier_high_adapter' || ln === 'openprep_plate_carrier_low_adapter') {
      return {
        archetype: 'plateCarrier',
        loadName: ln,
        isHigh: /high/i.test(ln) || h > 85,
        dimensions: { w, d, h },
      };
    }

    if (cat === 'aluminumBlock' || /aluminumblock/i.test(ln)) {
      let blockVariant = 'rowScalloped24';
      if (/56_aluminum|84_aluminum/i.test(ln)) blockVariant = 'epPlusPcr';
      else if (/26_aluminum/i.test(ln)) blockVariant = 'epPlus2x50ml';
      else if (/openprep_24_aluminum|24_well_aluminumBlock/i.test(ln)) blockVariant = 'flat24';
      else if (/(?:^|_)5ml(?:_|$)/i.test(ln)) blockVariant = 'cradle5ml24';
      return {
        archetype: 'aluminumBlock',
        loadName: ln,
        blockVariant,
        hasSteppedPcr: blockVariant === 'epPlusPcr',
        hasReservoirSlot: blockVariant === 'epPlus2x50ml',
        hasCapFins: blockVariant !== 'flat24',
        dimensions: { w, d, h },
      };
    }

    if (cat === 'reservoir' || /_(4|8|12)_reservoir_/i.test(ln)) {
      return {
        archetype: 'multiReservoir',
        loadName: ln,
        bottomShape,
        hasBlueTint: /12_reservoir_22ml/i.test(ln),
        dimensions: { w, d, h },
      };
    }

    if (cat === 'tube') {
      if (/1_tube_(50|100)ml_reservoir/i.test(ln)) {
        return {
          archetype: 'singleReservoir',
          loadName: ln,
          withCap: /with_cap/i.test(ln),
          volumeMl: /100ml/i.test(ln) ? 100 : 50,
          dimensions: { w, d, h },
        };
      }
      const tubeStyle = /8_tube_200ul/i.test(ln)
        ? 'pcrBlueCollar'
        : /microtube/i.test(ln)
          ? 'microtubeSnap'
          : /(?:^|_)5ml(?:_|$)/i.test(ln)
            ? 'screwRedCap'
            : 'screwClearCap';
      const tubeVolMl = /0\.5ml/i.test(ln)
        ? 0.5
        : /1\.5ml/i.test(ln)
          ? 1.5
          : /2\.?0?ml/i.test(ln)
            ? 2.0
            : /(?:^|_)5ml(?:_|$)/i.test(ln)
              ? 5.0
              : vol / 1000;
      return {
        archetype: 'singleTube',
        loadName: ln,
        tubeStyle,
        tubeVolMl,
        volumeUl: vol,
        dimensions: { w, d, h },
      };
    }

    if (cat === 'adapter') {
      return {
        archetype: 'specializedAdapter',
        loadName: ln,
        dimensions: { w, d, h },
      };
    }

    if (cat === 'wellPlate' || /wellplate|microwellplate|pcr_plate/i.test(ln)) {
      if (/biorad_96_wellplate_200ul_pcr|biorad_pcr_plate_384/i.test(ln)) {
        return {
          archetype: 'pcrHardShell',
          loadName: ln,
          is384: wellKeys.length >= 384,
          deckColor: wellKeys.length >= 384 ? 0x3e8d53 : 0xe7e5dd,
          dimensions: { w, d, h },
        };
      }
      if (/24_wellplate_10ml_deep|1\.3ml_deep|2\.2ml_deep/i.test(ln)) {
        return {
          archetype: 'deepWellPlate',
          loadName: ln,
          bottomShape: /24_wellplate_10ml_deep/i.test(ln) ? 'u' : bottomShape,
          dimensions: { w, d, h },
        };
      }
      if (/semi_skirted_pcr|corning_96_wellplate_200ul_pcr|gsbio_96_wellplate|microwellplate_40ul/i.test(ln)) {
        let pcrStyle = 'semiSkirtClear';
        if (/gsbio_96_wellplate_100ul/i.test(ln)) pcrStyle = 'nonSkirted';
        else if (/corning_96_wellplate_200ul_pcr/i.test(ln)) pcrStyle = 'semiSkirtTall';
        else if (/microwellplate_40ul/i.test(ln)) pcrStyle = 'fullSkirtVBottom';
        return {
          archetype: 'pcrSemiSkirt',
          loadName: ln,
          pcrStyle,
          hasGridPrint: /corning/i.test(ln),
          dimensions: { w, d, h },
        };
      }
      return {
        archetype: 'clearMicroplate',
        loadName: ln,
        bottomShape,
        dimensions: { w, d, h },
      };
    }

    return {
      archetype: 'specializedAdapter',
      loadName: ln,
      dimensions: { w, d, h },
    };
  }

  function build(T, def, options = {}) {
    const profile = resolveProfile(def);
    const {
      separateTips = false,
      withLiquidMesh = false,
      grainTexture = null,
      detail = 'full',
      sharedMaterials = false,
      mergeStatic = true,
    } = options;
    const isCompact = detail === 'compact';
    const { w, d, h } = profile.dimensions;
    const root = new T.Group();
    const disposables = { geometries: new Set(), materials: new Set(), textures: new Set() };
    const dispose = () => {
      root.traverse((obj) => {
        if (obj.isInstancedMesh) obj.dispose?.();
      });
      disposables.geometries.forEach((g) => g.dispose?.());
      disposables.materials.forEach((m) => m.dispose?.());
      disposables.textures.forEach((t) => t.dispose?.());
      disposables.geometries.clear();
      disposables.materials.clear();
      disposables.textures.clear();
    };

    function trackGeo(g) { disposables.geometries.add(g); return g; }
    function trackMat(m) { disposables.materials.add(m); return m; }
    function trackTex(t) { disposables.textures.add(t); return t; }

    const matCache = sharedMaterials ? sharedMaterialPool : new Map();
    const grainKey = grainTexture ? grainTexture.uuid : '0';
    function stdMat(color, opts = {}) {
      const transparent = Boolean(opts.transparent);
      const depthWrite = opts.depthWrite ?? !transparent;
      const useGrain = Boolean(opts.useGrain && grainTexture);
      const key = `std|${color}|${opts.roughness ?? 0.45}|${opts.metalness ?? 0.1}|${transparent ? 1 : 0}|${opts.opacity ?? 1}|${opts.side ?? 0}|${depthWrite ? 1 : 0}|${useGrain ? grainKey : '0'}`;
      if (matCache.has(key)) return matCache.get(key);
      const m = new T.MeshStandardMaterial({
        color,
        roughness: opts.roughness ?? 0.45,
        metalness: opts.metalness ?? 0.1,
        transparent,
        opacity: opts.opacity ?? 1,
        side: opts.side ?? T.FrontSide,
        depthWrite,
        roughnessMap: useGrain ? grainTexture : null,
      });
      if (!sharedMaterials) trackMat(m);
      matCache.set(key, m);
      return m;
    }

    function physMat(color, opts = {}) {
      const transparent = Boolean(opts.transparent);
      const depthWrite = opts.depthWrite ?? !transparent;
      const key = `phys|${color}|${opts.roughness ?? 0.16}|${opts.metalness ?? 0.02}|${opts.clearcoat ?? 0.65}|${opts.clearcoatRoughness ?? 0.12}|${opts.reflectivity ?? 0.85}|${transparent ? 1 : 0}|${opts.opacity ?? 1}|${opts.side ?? 0}|${depthWrite ? 1 : 0}`;
      if (matCache.has(key)) return matCache.get(key);
      const m = new T.MeshPhysicalMaterial({
        color,
        roughness: opts.roughness ?? 0.16,
        metalness: opts.metalness ?? 0.02,
        clearcoat: opts.clearcoat ?? 0.65,
        clearcoatRoughness: opts.clearcoatRoughness ?? 0.12,
        reflectivity: opts.reflectivity ?? 0.85,
        transparent,
        opacity: opts.opacity ?? 1,
        side: opts.side ?? T.FrontSide,
        depthWrite,
      });
      if (!sharedMaterials) trackMat(m);
      matCache.set(key, m);
      return m;
    }

    function lineMat(color, opacity) {
      const key = `line|${color}|${opacity}`;
      if (matCache.has(key)) return matCache.get(key);
      const m = new T.LineBasicMaterial({ color, transparent: true, opacity });
      if (!sharedMaterials) trackMat(m);
      matCache.set(key, m);
      return m;
    }

    function finalize(result) {
      if (mergeStatic && result && result.group) {
        mergeStaticMeshes(T, result.group, {
          mergeTransparent: true,
          mergeLines: true,
          disposeOriginals: true,
          onCreatedGeo: trackGeo,
          onRemovedGeo: (g) => disposables.geometries.delete(g),
        });
      }
      return result;
    }

    function makeClearPSMat(opacity = 0.36) {
      return physMat(0xe6f1f8, {
        roughness: 0.06,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        reflectivity: 0.96,
        transparent: true,
        opacity,
        side: T.DoubleSide,
        depthWrite: false,
      });
    }

    function makeFrostedPPMat(color = 0xdce4ea, opacity = 0.68) {
      return physMat(color, {
        roughness: 0.24,
        metalness: 0.02,
        clearcoat: 0.5,
        clearcoatRoughness: 0.18,
        transparent: true,
        opacity,
        side: T.DoubleSide,
        depthWrite: optsDepthWrite(opacity),
      });
    }

    function optsDepthWrite(op) {
      return op >= 0.68;
    }

    function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, noShadow = false) {
      trackGeo(geo);
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      if (noShadow) {
        mesh.userData.noShadow = true;
        mesh.castShadow = false;
      }
      parent.add(mesh);
      return mesh;
    }

    function addBox(parent, x, y, z, bw, bh, bd, mat, noShadow = false) {
      return addMesh(parent, new T.BoxGeometry(bw, bh, bd), mat, x, y, z, noShadow);
    }

    function addRod(parent, x, y, z, rt, rb, rh, mat, segs = 20, noShadow = false) {
      const actualSegs = isCompact ? Math.max(8, Math.round(segs * 0.65)) : segs;
      return addMesh(parent, new T.CylinderGeometry(rt, rb, rh, actualSegs), mat, x, y, z, noShadow);
    }

    // Shape is in XY; rotated -PI/2 around X puts +X -> +X (col12), -X -> -X (col1), +Y -> -Z (row A), -Y -> +Z (row H)
    // cuts can be a number (A1/tl corner) or { tl, tr, bl, br }
    function chamferedRectShape(width, depth, corner = 3, cuts = {}) {
      const hw = width / 2, hd = depth / 2;
      const c = Math.min(corner, hw * 0.4, hd * 0.4);
      const cutMap = typeof cuts === 'number' ? { tl: cuts > 0 ? cuts : 0 } : (cuts || {});
      const rBL = cutMap.bl > 0 ? Math.min(cutMap.bl, hw * 0.35, hd * 0.35) : c;
      const rBR = cutMap.br > 0 ? Math.min(cutMap.br, hw * 0.35, hd * 0.35) : c;
      const rTR = cutMap.tr > 0 ? Math.min(cutMap.tr, hw * 0.35, hd * 0.35) : c;
      const rTL = cutMap.tl > 0 ? Math.min(cutMap.tl, hw * 0.35, hd * 0.35) : c;

      const shape = new T.Shape();
      shape.moveTo(-hw + rBL, -hd);
      shape.lineTo(hw - rBR, -hd);
      if (cutMap.br > 0) shape.lineTo(hw, -hd + rBR);
      else shape.quadraticCurveTo(hw, -hd, hw, -hd + rBR);
      shape.lineTo(hw, hd - rTR);
      if (cutMap.tr > 0) shape.lineTo(hw - rTR, hd);
      else shape.quadraticCurveTo(hw, hd, hw - rTR, hd);
      shape.lineTo(-hw + rTL, hd);
      if (cutMap.tl > 0) shape.lineTo(-hw, hd - rTL);
      else shape.quadraticCurveTo(-hw, hd, -hw, hd - rTL);
      shape.lineTo(-hw, -hd + rBL);
      if (cutMap.bl > 0) shape.lineTo(-hw + rBL, -hd);
      else shape.quadraticCurveTo(-hw, -hd, -hw + rBL, -hd);
      return shape;
    }

    function rectHolePath(width, depth, corner = 2, cx = 0, cy = 0, cuts = {}) {
      const hw = width / 2, hd = depth / 2;
      const c = Math.min(corner, hw * 0.35, hd * 0.35);
      const rBL = cuts.bl > 0 ? Math.min(cuts.bl, hw * 0.35, hd * 0.35) : c;
      const rBR = cuts.br > 0 ? Math.min(cuts.br, hw * 0.35, hd * 0.35) : c;
      const rTR = cuts.tr > 0 ? Math.min(cuts.tr, hw * 0.35, hd * 0.35) : c;
      const rTL = cuts.tl > 0 ? Math.min(cuts.tl, hw * 0.35, hd * 0.35) : c;
      // Clockwise for holes
      const p = new T.Path();
      p.moveTo(cx - hw + rBL, cy - hd);
      if (cuts.bl > 0) p.lineTo(cx - hw, cy - hd + rBL);
      else p.quadraticCurveTo(cx - hw, cy - hd, cx - hw, cy - hd + rBL);
      p.lineTo(cx - hw, cy + hd - rTL);
      if (cuts.tl > 0) p.lineTo(cx - hw + rTL, cy + hd);
      else p.quadraticCurveTo(cx - hw, cy + hd, cx - hw + rTL, cy + hd);
      p.lineTo(cx + hw - rTR, cy + hd);
      if (cuts.tr > 0) p.lineTo(cx + hw, cy + hd - rTR);
      else p.quadraticCurveTo(cx + hw, cy + hd, cx + hw, cy + hd - rTR);
      p.lineTo(cx + hw, cy - hd + rBR);
      if (cuts.br > 0) p.lineTo(cx + hw - rBR, cy - hd);
      else p.quadraticCurveTo(cx + hw, cy - hd, cx + hw - rBR, cy - hd);
      p.closePath();
      return p;
    }

    function roundedRectPointsXZ(rw, rd, corner = 3, segsPerCorner = 4) {
      const hw = rw / 2, hd = rd / 2;
      const r = Math.min(corner, hw * 0.45, hd * 0.45);
      const pts = [];
      // CCW viewed from +Y looking down (X right, -Z up)
      const corners = [
        [hw - r, hd - r, 0, Math.PI / 2],          // BR (+X,+Z)
        [-hw + r, hd - r, Math.PI / 2, Math.PI],   // BL (-X,+Z)
        [-hw + r, -hd + r, Math.PI, Math.PI * 1.5], // TL (-X,-Z)
        [hw - r, -hd + r, Math.PI * 1.5, Math.PI * 2], // TR (+X,-Z)
      ];
      // Wait: check CCW in (x, z) viewed from +Y: +X -> -Z -> -X -> +Z -> +X!
      // At angle a: x = cx + r*cos(a), z = cz - r*sin(a) goes +X(0) -> -Z(PI/2) -> -X(PI) -> +Z(1.5PI)
      const ccwCorners = [
        [hw - r, -hd + r, 0, Math.PI / 2],
        [-hw + r, -hd + r, Math.PI / 2, Math.PI],
        [-hw + r, hd - r, Math.PI, Math.PI * 1.5],
        [hw - r, hd - r, Math.PI * 1.5, Math.PI * 2],
      ];
      for (const [cx, cz, a0, a1] of ccwCorners) {
        for (let i = 0; i <= segsPerCorner; i++) {
          const a = a0 + ((a1 - a0) * i) / segsPerCorner;
          pts.push([cx + Math.cos(a) * r, cz - Math.sin(a) * r]);
        }
      }
      void corners;
      return pts;
    }

    function taperedRectTubeGeo(wBot, dBot, wTop, dTop, height, wallThick = 1.6, cornerR = 3.5) {
      const segs = 4;
      const ob = roundedRectPointsXZ(wBot, dBot, cornerR, segs);
      const ot = roundedRectPointsXZ(wTop, dTop, cornerR, segs);
      const ib = roundedRectPointsXZ(Math.max(2, wBot - wallThick * 2), Math.max(2, dBot - wallThick * 2), Math.max(1, cornerR - 1), segs);
      const it = roundedRectPointsXZ(Math.max(2, wTop - wallThick * 2), Math.max(2, dTop - wallThick * 2), Math.max(1, cornerR - 1), segs);
      const n = ob.length;
      const pos = [];
      function pushTri(a, b, c) {
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      }
      function pushQuad(p0, p1, p2, p3) {
        pushTri(p0, p1, p2);
        pushTri(p0, p2, p3);
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        // Outer wall (CCW viewed from +Y -> B0, B1, T1, T0 has outward normal)
        pushQuad([ob[i][0], 0, ob[i][1]], [ob[j][0], 0, ob[j][1]], [ot[j][0], height, ot[j][1]], [ot[i][0], height, ot[i][1]]);
        // Inner wall (inward normal -> reverse order)
        pushQuad([ib[j][0], 0, ib[j][1]], [ib[i][0], 0, ib[i][1]], [it[i][0], height, it[i][1]], [it[j][0], height, it[j][1]]);
        // Top rim cap
        pushQuad([ot[i][0], height, ot[i][1]], [ot[j][0], height, ot[j][1]], [it[j][0], height, it[j][1]], [it[i][0], height, it[i][1]]);
        // Bottom rim cap
        pushQuad([ib[i][0], 0, ib[i][1]], [ib[j][0], 0, ib[j][1]], [ob[j][0], 0, ob[j][1]], [ob[i][0], 0, ob[i][1]]);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      return trackGeo(geo);
    }

    function extrudePlate(shape, thickness, bevel = false) {
      return trackGeo(new T.ExtrudeGeometry(shape, {
        depth: thickness,
        bevelEnabled: bevel,
        bevelSize: bevel ? 0.35 : 0,
        bevelThickness: bevel ? 0.35 : 0,
        bevelSegments: isCompact ? 1 : (bevel ? 2 : 1),
        curveSegments: isCompact ? 4 : 8,
      }));
    }

    function addSoftEdges(parent, geo, x = 0, y = 0, z = 0, rx = 0, color = 0x6b8293, opacity = 0.42) {
      const eGeo = trackGeo(new T.EdgesGeometry(geo, 26));
      const eMat = lineMat(color, opacity);
      const lines = new T.LineSegments(eGeo, eMat);
      lines.position.set(x, y, z);
      lines.rotation.x = rx;
      lines.userData.noShadow = true;
      parent.add(lines);
      return lines;
    }

    function makeDeckCanvasTexture(width, depth, paintFn, maxDimOverride = 0) {
      const logicalW = 512;
      const logicalH = Math.max(128, Math.min(768, Math.round(512 * depth / Math.max(1, width))));
      const baseMax = maxDimOverride || (isCompact ? 256 : 512);
      const scale = Math.min(1, baseMax / Math.max(logicalW, logicalH));
      const cw = Math.max(32, Math.round(logicalW * scale));
      const ch = Math.max(32, Math.round(logicalH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(cw / logicalW, ch / logicalH);
      paintFn(ctx, logicalW, logicalH, width, depth);
      ctx.restore();
      const tex = trackTex(new T.CanvasTexture(canvas));
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = isCompact ? 2 : 4;
      return tex;
    }

    function wellXZ(well) {
      return [num(well.x) - w / 2, d / 2 - num(well.y)];
    }

    function buildLiquidOverlay(parent, wellsObj) {
      const keys = Object.keys(wellsObj);
      if (!keys.length) return null;
      const cyl = trackGeo(new T.CylinderGeometry(1, 1, 1, 12));
      const liquidMat = stdMat(0xffffff, { roughness: 0.25, metalness: 0.05 });
      const inst = new T.InstancedMesh(cyl, liquidMat, keys.length);
      const dummy = new T.Object3D();
      keys.forEach((k, i) => {
        const wl = wellsObj[k];
        const [wx, wz] = wellXZ(wl);
        const r = (num(wl.diameter) || Math.min(num(wl.xDimension, 5), num(wl.yDimension, 5))) * 0.19;
        dummy.position.set(wx, h - num(wl.depth) + 1, wz);
        dummy.scale.set(r, 0.3, r);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, new T.Color(0xb4babb));
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.userData.noShadow = true;
      parent.add(inst);
      return { wellLiquidMesh: inst, wellKeys: keys };
    }

    // Shared 4-petal slotted tip crown geometry (origin at y=0 top rim, extending down to -crownH)
    function make4SlottedTipCrownGeo(outerR = 3.85, innerR = 3.18, crownH = 6.8) {
      const collarH = 2.0; // solid ring at bottom of crown
      const slotTop = 0;
      const slotBot = -(crownH - collarH);
      const segsPerPetal = isCompact ? 2 : 4;
      const collarSegs = isCompact ? 10 : 16;
      const pos = [];
      function pushTri(a, b, c) { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); }
      function pushQuad(p0, p1, p2, p3) { pushTri(p0, p1, p2); pushTri(p0, p2, p3); }

      function addAnnularArc(aStart, aLen, yTop, yBot, rOutTop, rOutBot, rIn, segs, closeEnds) {
        const ptsO_t = [], ptsO_b = [], ptsI_t = [], ptsI_b = [];
        for (let i = 0; i <= segs; i++) {
          const a = aStart + (aLen * i) / segs;
          const ca = Math.cos(a), sa = -Math.sin(a);
          ptsO_t.push([ca * rOutTop, yTop, sa * rOutTop]);
          ptsO_b.push([ca * rOutBot, yBot, sa * rOutBot]);
          ptsI_t.push([ca * rIn, yTop, sa * rIn]);
          ptsI_b.push([ca * rIn, yBot, sa * rIn]);
        }
        for (let i = 0; i < segs; i++) {
          pushQuad(ptsO_b[i], ptsO_b[i + 1], ptsO_t[i + 1], ptsO_t[i]);
          pushQuad(ptsI_b[i + 1], ptsI_b[i], ptsI_t[i], ptsI_t[i + 1]);
          pushQuad(ptsO_t[i], ptsO_t[i + 1], ptsI_t[i + 1], ptsI_t[i]);
          pushQuad(ptsI_b[i], ptsI_b[i + 1], ptsO_b[i + 1], ptsO_b[i]);
        }
        if (closeEnds) {
          pushQuad(ptsI_b[0], ptsO_b[0], ptsO_t[0], ptsI_t[0]);
          pushQuad(ptsO_b[segs], ptsI_b[segs], ptsI_t[segs], ptsO_t[segs]);
        }
      }

      // 4 slotted flexible petals around rim (62 deg each, 28 deg open U-slots between)
      const arcLen = (62 * Math.PI) / 180;
      const offset = (14 * Math.PI) / 180;
      for (let k = 0; k < 4; k++) {
        addAnnularArc(k * (Math.PI / 2) + offset, arcLen, slotTop, slotBot, outerR, outerR * 0.96, innerR, segsPerPetal, true);
      }
      // Solid shoulder base collar below slots
      addAnnularArc(0, Math.PI * 2, slotBot, -crownH, outerR * 0.96, outerR * 0.9, innerR, collarSegs, false);

      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      return trackGeo(geo);
    }

    // Helper for CNC star-shaped interstitial post (concave circular arcs removed at pitch/2 corners)
    function makeConcaveStarPostGeo(halfSize, rCut, height) {
      const s = new T.Shape();
      // Start at right corner tangent around 4 quadrants with concave quarter-circle cutouts of radius rCut centered at (+p, +p), etc.
      const p = halfSize;
      // Right edge between BR cut (p, -p) and TR cut (p, +p)
      const arm = Math.max(0.25, p - rCut);
      s.moveTo(arm, -p);
      s.absarc(p, -p, rCut, Math.PI, Math.PI * 0.5, true); // curve inward around BR well
      s.lineTo(p, arm);
      s.absarc(p, p, rCut, -Math.PI * 0.5, -Math.PI, true); // curve around TR well
      s.lineTo(-arm, p);
      s.absarc(-p, p, rCut, 0, -Math.PI * 0.5, true); // curve around TL well
      s.lineTo(-p, -arm);
      s.absarc(-p, -p, rCut, Math.PI * 0.5, 0, true); // curve around BL well
      s.closePath();
      return trackGeo(new T.ExtrudeGeometry(s, { depth: height, bevelEnabled: false, curveSegments: isCompact ? 4 : 8 }));
    }

    function buildBody() {
    // ==================== 1. TIP RACK ====================
    if (profile.archetype === 'tipRack') {
      const isBlackBox = profile.rackColor === 0x1b1d22;
      const rackMat = physMat(profile.rackColor, {
        roughness: isBlackBox ? 0.34 : 0.26,
        metalness: isBlackBox ? 0.06 : 0.03,
        clearcoat: isBlackBox ? 0.42 : 0.52,
      });
      const deckMat = physMat(profile.rackColor, { roughness: 0.26, metalness: 0.03, clearcoat: 0.54 });
      const stepColor = new T.Color(profile.rackColor).multiplyScalar(isBlackBox ? 0.72 : 0.93);
      const stepMat = physMat(stepColor.getHex(), { roughness: 0.34, metalness: 0.04, clearcoat: 0.35 });

      const tipLen = num(def.parameters?.tipLength, 54);
      const tipOverlap = num(def.parameters?.tipOverlap, 10);

      // Bottom protruding SBS flange (rounded corners)
      const flangeGeo = extrudePlate(chamferedRectShape(w, d, 4.2), 2.2, true);
      const flangeMesh = new T.Mesh(flangeGeo, rackMat);
      flangeMesh.rotation.x = -Math.PI / 2;
      flangeMesh.position.y = 0.2;
      root.add(flangeMesh);

      // Smooth inward-drafted tapered lower skirt body up to clean upper collar step
      const waferTop = h - 7.6;
      const shoulderY = Math.max(24, h - 14.8);
      const lowerTop = Math.min(shoulderY, waferTop - 5.2);
      const botBodyW = w - 2.4, botBodyD = d - 2.4;
      const topBodyW = w - 5.4, topBodyD = d - 5.4;
      const taperedSkirtGeo = taperedRectTubeGeo(botBodyW, botBodyD, topBodyW, topBodyD, lowerTop - 2.2, 3.4, 3.8);
      const skirtMesh = new T.Mesh(taperedSkirtGeo, rackMat);
      skirtMesh.position.y = 2.2;
      root.add(skirtMesh);

      // Crisp subtle same-color molded horizontal step line (matching OpenPrep smooth boxes)
      const seamGeo = extrudePlate(
        (() => {
          const s = chamferedRectShape(topBodyW - 0.6, topBodyD - 0.6, 3.2);
          s.holes.push(rectHolePath(topBodyW - 9.4, topBodyD - 9.4, 2.0));
          return s;
        })(),
        1.1,
        false,
      );
      const seamMesh = new T.Mesh(seamGeo, stepMat);
      seamMesh.rotation.x = -Math.PI / 2;
      seamMesh.position.y = lowerTop;
      root.add(seamMesh);

      // Clean stepped upper collar bezel framing the tip wafer
      const collarH = Math.max(2.6, waferTop - (lowerTop + 1.1) - 1.4);
      const collarW = topBodyW + (isBlackBox ? 1.6 : 0.8);
      const collarD = topBodyD + (isBlackBox ? 1.6 : 0.8);
      const cavityW = topBodyW - 8.6, cavityD = topBodyD - 8.6;
      const collarShape = chamferedRectShape(collarW, collarD, 3.4);
      collarShape.holes.push(rectHolePath(cavityW, cavityD, 2.0));
      const collarMesh = new T.Mesh(extrudePlate(collarShape, collarH, true), rackMat);
      collarMesh.rotation.x = -Math.PI / 2;
      collarMesh.position.y = lowerTop + 1.1;
      root.add(collarMesh);

      // Stepped inner upper rim bezel surrounding perforated wafer
      const rimStepH = Math.max(0.8, waferTop - (lowerTop + 1.1 + collarH));
      const innerRimW = cavityW + 2.0, innerRimD = cavityD + 2.0;
      if (rimStepH > 0.25) {
        const stepShape = chamferedRectShape(innerRimW + 2.0, innerRimD + 2.0, 2.6);
        stepShape.holes.push(rectHolePath(innerRimW - 2.4, innerRimD - 2.4, 1.8));
        const stepMesh = new T.Mesh(extrudePlate(stepShape, rimStepH, true), rackMat);
        stepMesh.rotation.x = -Math.PI / 2;
        stepMesh.position.y = lowerTop + 1.1 + collarH;
        root.add(stepMesh);
      }

      // Deep cavity floor below wafer (safely clear of short 10ul tips too)
      const floorY = Math.max(3.0, Math.min(lowerTop - 6.0, h - tipLen - 2.0));
      addBox(root, 0, floorY, 0, cavityW - 1.5, 1.4, cavityD - 1.5, stdMat(isBlackBox ? 0x101216 : 0x2a3137, { roughness: 0.86, metalness: 0.04 }));

      // Perforated top wafer insert
      const wells = def.wells || {};
      const sheet = chamferedRectShape(innerRimW + 1.2, innerRimD + 1.2, 2.0);
      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        const hole = new T.Path();
        hole.absarc(wx, -wz, num(wl.diameter, 8) / 2 - 0.1, 0, Math.PI * 2, true);
        sheet.holes.push(hole);
      }
      const insertMesh = new T.Mesh(extrudePlate(sheet, 2.2, false), deckMat);
      insertMesh.rotation.x = -Math.PI / 2;
      insertMesh.position.y = waferTop - 2.2;
      root.add(insertMesh);

      // Tip geometry: origin (0,0,0) at top rim (deck height h), extending down to -tipLen
      const orificeR = profile.wideBore ? 1.18 : 0.33;
      const neckY = -Math.min(tipLen * 0.25, 16);
      const shoulderTipY = -tipOverlap;
      const tipProfile = [
        [orificeR, -tipLen],
        [orificeR + (profile.wideBore ? 1.15 : 1.0), -tipLen * 0.56],
        [profile.wideBore ? 2.85 : 2.7, neckY],
        [3.12, shoulderTipY],
        [3.12, -2.0],
        [3.78, -1.4],
        [3.78, 0],
        [2.95, 0],
        [2.6, shoulderTipY],
        [orificeR * 0.58, -tipLen],
        [orificeR, -tipLen],
      ];
      const tipGeo = trackGeo(new T.LatheGeometry(tipProfile.map(([r, y]) => new T.Vector2(r, y)), isCompact ? 10 : 16));
      const crownGeo = make4SlottedTipCrownGeo(3.88, 3.22, 6.9);
      const boreShadowGeo = trackGeo(new T.CylinderGeometry(2.6, 2.1, 3.0, isCompact ? 8 : 12));
      const filterPlugGeo = trackGeo(new T.CylinderGeometry(2.35, 2.15, 4.4, isCompact ? 8 : 12));
      const filterY = -Math.min(tipLen * 0.34, 18);

      const tipMat = profile.conductive
        ? physMat(0x1a1d23, { roughness: 0.26, metalness: 0.1, clearcoat: 0.68 })
        : physMat(0xeaf3fa, { roughness: 0.06, metalness: 0.04, clearcoat: 1.0, transparent: true, opacity: isBlackBox ? 0.64 : 0.54, depthWrite: false });
      const crownMat = profile.conductive
        ? physMat(0x282c34, { roughness: 0.22, metalness: 0.12, clearcoat: 0.78 })
        : physMat(0xf7fbff, { roughness: 0.06, metalness: 0.16, clearcoat: 1.0, transparent: true, opacity: isBlackBox ? 0.78 : 0.68, depthWrite: false });
      const boreShadowMat = stdMat(0x0d0f12, { roughness: 0.88, metalness: 0.05 });
      const filterMat = stdMat(0xf6f8fa, { roughness: 0.82, metalness: 0 });

      const keys = Object.keys(wells);
      if (separateTips) {
        const tipsGroup = new T.Group();
        tipsGroup.name = 'InstancedMovableTips';
        const instTips = new T.InstancedMesh(tipGeo, tipMat, keys.length);
        instTips.userData.noShadow = !profile.conductive;
        instTips.castShadow = profile.conductive;
        instTips.frustumCulled = false;
        const instCrowns = new T.InstancedMesh(crownGeo, crownMat, keys.length);
        instCrowns.userData.noShadow = !profile.conductive;
        instCrowns.castShadow = profile.conductive;
        instCrowns.frustumCulled = false;
        const instBores = profile.conductive ? new T.InstancedMesh(boreShadowGeo, boreShadowMat, keys.length) : null;
        const instFilters = profile.filtered ? new T.InstancedMesh(filterPlugGeo, filterMat, keys.length) : null;
        const meshes = [instTips, instCrowns];
        if (instBores) {
          instBores.userData.noShadow = true;
          instBores.castShadow = false;
          instBores.frustumCulled = false;
          meshes.push(instBores);
        }
        if (instFilters) {
          instFilters.userData.noShadow = true;
          instFilters.castShadow = false;
          instFilters.frustumCulled = false;
          meshes.push(instFilters);
        }
        tipsGroup.add(...meshes);

        const indexByKey = new Map();
        const localPosByIdx = new Array(keys.length);
        const tipDummy = new T.Object3D();
        function setTipTransform(idx, x, y, z, rotZ = 0, scale = 1) {
          tipDummy.position.set(x, y, z);
          tipDummy.rotation.set(0, 0, rotZ);
          tipDummy.scale.setScalar(scale);
          tipDummy.updateMatrix();
          instTips.setMatrixAt(idx, tipDummy.matrix);
          instCrowns.setMatrixAt(idx, tipDummy.matrix);
          if (instBores || instFilters) {
            const sRot = rotZ ? Math.sin(rotZ) : 0;
            const cRot = rotZ ? Math.cos(rotZ) : 1;
            if (instBores) {
              tipDummy.position.set(x - sRot * -2.2 * scale, y + cRot * -2.2 * scale, z);
              tipDummy.updateMatrix();
              instBores.setMatrixAt(idx, tipDummy.matrix);
            }
            if (instFilters) {
              tipDummy.position.set(x - sRot * filterY * scale, y + cRot * filterY * scale, z);
              tipDummy.updateMatrix();
              instFilters.setMatrixAt(idx, tipDummy.matrix);
            }
          }
        }
        function commitTips() {
          instTips.instanceMatrix.needsUpdate = true;
          instCrowns.instanceMatrix.needsUpdate = true;
          if (instBores) instBores.instanceMatrix.needsUpdate = true;
          if (instFilters) instFilters.instanceMatrix.needsUpdate = true;
        }
        keys.forEach((name, idx) => {
          const wl = wells[name];
          const [wx, wz] = wellXZ(wl);
          const wy = num(wl.z) + num(wl.depth);
          indexByKey.set(name, idx);
          localPosByIdx[idx] = [wx, wy, wz];
          setTipTransform(idx, wx, wy, wz, 0, 1);
        });
        commitTips();

        const tipSystem = {
          group: tipsGroup,
          meshes,
          keys,
          indexByKey,
          localPosByIdx,
          setTransform: setTipTransform,
          commit: commitTips,
        };
        return { group: root, profile, tipSystem, dispose };
      }

      const instTips = new T.InstancedMesh(tipGeo, tipMat, keys.length);
      instTips.userData.noShadow = !profile.conductive;
      const instCrowns = new T.InstancedMesh(crownGeo, crownMat, keys.length);
      instCrowns.userData.noShadow = !profile.conductive;
      const instBores = profile.conductive ? new T.InstancedMesh(boreShadowGeo, boreShadowMat, keys.length) : null;
      const instFilters = profile.filtered ? new T.InstancedMesh(filterPlugGeo, filterMat, keys.length) : null;
      if (instBores) instBores.userData.noShadow = true;
      if (instFilters) instFilters.userData.noShadow = true;

      const m = new T.Matrix4();
      keys.forEach((name, i) => {
        const wl = wells[name];
        const [wx, wz] = wellXZ(wl);
        const wy = num(wl.z) + num(wl.depth);
        m.makeTranslation(wx, wy, wz);
        instTips.setMatrixAt(i, m);
        instCrowns.setMatrixAt(i, m);
        if (instBores) {
          m.makeTranslation(wx, wy - 2.2, wz);
          instBores.setMatrixAt(i, m);
        }
        if (instFilters) {
          m.makeTranslation(wx, wy + filterY, wz);
          instFilters.setMatrixAt(i, m);
        }
      });
      root.add(instTips, instCrowns);
      if (instBores) root.add(instBores);
      if (instFilters) root.add(instFilters);
      return { group: root, profile, dispose };
    }

    // ==================== 2. PLATE CARRIER (HIGH / LOW) ====================
    if (profile.archetype === 'plateCarrier') {
      const baseGunmetal = stdMat(0x747a81, { roughness: 0.38, metalness: 0.7, useGrain: true });
      const deckSilver = stdMat(0xa5acb4, { roughness: 0.32, metalness: 0.74, useGrain: true });
      const steelPost = stdMat(0xe4e9ee, { roughness: 0.16, metalness: 0.9 });
      const yellowGuide = stdMat(0xecd952, { roughness: 0.32, metalness: 0.08 });
      const darkHole = stdMat(0x212529, { roughness: 0.75, metalness: 0.2 });

      const deckSurface = h - 17.7; // Matches stackingOffsetWithLabware z=-17.7
      const hw = w / 2, hd = d / 2, notchLen = 46, notchIn = 5.5;
      const baseShape = new T.Shape();
      baseShape.moveTo(-hw + 3, -hd);
      baseShape.lineTo(-notchLen / 2, -hd);
      baseShape.lineTo(-notchLen / 2, -hd + notchIn);
      baseShape.lineTo(notchLen / 2, -hd + notchIn);
      baseShape.lineTo(notchLen / 2, -hd);
      baseShape.lineTo(hw - 3, -hd);
      baseShape.quadraticCurveTo(hw, -hd, hw, -hd + 3);
      baseShape.lineTo(hw, hd - 3);
      baseShape.quadraticCurveTo(hw, hd, hw - 3, hd);
      baseShape.lineTo(notchLen / 2, hd);
      baseShape.lineTo(notchLen / 2, hd - notchIn);
      baseShape.lineTo(-notchLen / 2, hd - notchIn);
      baseShape.lineTo(-notchLen / 2, hd);
      baseShape.lineTo(-hw + 3, hd);
      baseShape.quadraticCurveTo(-hw, hd, -hw, hd - 3);
      baseShape.lineTo(-hw, -hd + 3);
      baseShape.quadraticCurveTo(-hw, -hd, -hw + 3, -hd);
      const baseMesh = new T.Mesh(extrudePlate(baseShape, 14.5, true), baseGunmetal);
      baseMesh.rotation.x = -Math.PI / 2;
      baseMesh.position.y = 0.2;
      root.add(baseMesh);

      for (const sx of [-1, 1]) {
        addRod(root, sx * (w * 0.25), 14.8, 0, 3.3, 3.3, 0.7, darkHole, 14);
      }

      // 4 chrome standoff posts with base collars
      const postHeight = Math.max(4, deckSurface - 5.2 - 14.5);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addRod(root, sx * (hw - 16), 14.5 + postHeight / 2, sz * (hd - 14), 4.1, 4.1, postHeight, steelPost, 20);
          addRod(root, sx * (hw - 16), 15.0, sz * (hd - 14), 5.2, 5.2, 1.0, steelPost, 20);
        }
      }

      // Notched top deck platform
      const dw = (w - 4) / 2, dd = (d - 4) / 2;
      const topShape = new T.Shape();
      topShape.moveTo(-dw + 2, -dd);
      topShape.lineTo(-22, -dd);
      topShape.lineTo(-22, -dd + 4.5);
      topShape.lineTo(22, -dd + 4.5);
      topShape.lineTo(22, -dd);
      topShape.lineTo(dw - 2, -dd);
      topShape.quadraticCurveTo(dw, -dd, dw, -dd + 2);
      topShape.lineTo(dw, -16);
      topShape.lineTo(dw - 6.5, -16);
      topShape.lineTo(dw - 6.5, 16);
      topShape.lineTo(dw, 16);
      topShape.lineTo(dw, dd - 2);
      topShape.quadraticCurveTo(dw, dd, dw - 2, dd);
      topShape.lineTo(22, dd);
      topShape.lineTo(22, dd - 4.5);
      topShape.lineTo(-22, dd - 4.5);
      topShape.lineTo(-22, dd);
      topShape.lineTo(-dw + 2, dd);
      topShape.quadraticCurveTo(-dw, dd, -dw, dd - 2);
      topShape.lineTo(-dw, 16);
      topShape.lineTo(-dw + 6.5, 16);
      topShape.lineTo(-dw + 6.5, -16);
      topShape.lineTo(-dw, -16);
      topShape.lineTo(-dw, -dd + 2);
      topShape.quadraticCurveTo(-dw, -dd, -dw + 2, -dd);

      const topPlate = new T.Mesh(extrudePlate(topShape, 5.2, true), deckSilver);
      topPlate.rotation.x = -Math.PI / 2;
      topPlate.position.y = deckSurface - 5.2;
      root.add(topPlate);

      // Center L datum groove & 4 dowel/bolt holes
      addBox(root, -1, deckSurface + 0.15, 0, 4.5, 0.3, 1.2, darkHole);
      addBox(root, -3, deckSurface + 0.15, 2, 1.2, 0.3, 4.5, darkHole);
      for (const sx of [-1, 1]) {
        addRod(root, sx * (hw - 26), deckSurface + 0.15, -6, 1.6, 1.6, 0.4, darkHole, 12);
        addRod(root, sx * (hw - 26), deckSurface + 0.15, 6, 1.1, 1.1, 0.4, darkHole, 12);
        for (const sz of [-1, 1]) {
          addRod(root, sx * (hw - 16), deckSurface + 0.15, sz * (hd - 14), 2.1, 2.1, 0.4, steelPost, 14);
        }
      }

      // 4 single-U-slot yellow L-shaped corner guides with inner horizontal mounting feet & screws
      const guideH = Math.max(8, h - deckSurface);
      function makeSingleSlotWingShape(wingLen) {
        const s = new T.Shape();
        s.moveTo(0, 0);
        s.lineTo(wingLen, 0);
        s.lineTo(wingLen, guideH - 1.5);
        s.quadraticCurveTo(wingLen, guideH, wingLen - 1.5, guideH);
        s.lineTo(1.5, guideH);
        s.quadraticCurveTo(0, guideH, 0, guideH - 1.5);
        s.closePath();
        const slot = new T.Path();
        const cx = wingLen * 0.52;
        slot.moveTo(cx - 2.2, 3.0);
        slot.lineTo(cx + 2.2, 3.0);
        slot.lineTo(cx + 2.2, guideH - 4.2);
        slot.absarc(cx, guideH - 4.2, 2.2, 0, Math.PI, false);
        slot.closePath();
        s.holes.push(slot);
        return s;
      }
      const xWingGeo = extrudePlate(makeSingleSlotWingShape(19), 3.0, false);
      const zWingGeo = extrudePlate(makeSingleSlotWingShape(19), 3.0, false);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const xWing = new T.Mesh(xWingGeo, yellowGuide);
          xWing.position.set(sx > 0 ? dw - 19.5 : -dw + 0.5, deckSurface, sz > 0 ? dd - 3.6 : -dd + 0.6);
          root.add(xWing);

          const zWing = new T.Mesh(zWingGeo, yellowGuide);
          zWing.rotation.y = Math.PI / 2;
          zWing.position.set(sx > 0 ? dw - 3.6 : -dw + 0.6, deckSurface, sz > 0 ? dd - 0.5 : -dd + 19.5);
          root.add(zWing);

          // Inner horizontal corner foot flange + twin dark screws
          addBox(root, sx * (dw - 9), deckSurface + 1.1, sz * (dd - 9), 12, 2.2, 12, yellowGuide);
          addRod(root, sx * (dw - 7.5), deckSurface + 2.3, sz * (dd - 7.5), 1.4, 1.4, 0.5, darkHole, 12);
        }
      }
      return { group: root, profile, dispose };
    }

    // ==================== 3. HARD-SHELL PCR PLATES (96 & 384) ====================
    if (profile.archetype === 'pcrHardShell') {
      const shellMat = stdMat(profile.is384 ? profile.deckColor : 0xe5e3db, { roughness: 0.4, metalness: 0.03 });
      const tubeMat = profile.is384
        ? physMat(0x2f7543, { roughness: 0.26, metalness: 0.04, clearcoat: 0.55 })
        : makeClearPSMat(0.62);
      const boreShadeMat = profile.is384
        ? stdMat(0x1e4e2b, { roughness: 0.58, metalness: 0.02, transparent: true, opacity: 0.78 })
        : physMat(0x9eb0be, { roughness: 0.32, metalness: 0.02, transparent: true, opacity: 0.3, depthWrite: false });
      const rimMat = profile.is384 ? stdMat(0x57a66c, { roughness: 0.26 }) : physMat(0xf4f6f8, { roughness: 0.14, clearcoat: 0.85 });

      const cuts = profile.is384 ? { tr: 4.5, br: 4.5 } : { bl: 5.0 };
      const sideInset = 1.6;
      const bw = w - sideInset * 2, bd = d - sideInset * 2;
      const flangeShape = chamferedRectShape(w, d, 2.5, cuts);
      flangeShape.holes.push(rectHolePath(bw - 4, bd - 4, 1.8));
      const flangeMesh = new T.Mesh(extrudePlate(flangeShape, 1.8, false), shellMat);
      flangeMesh.rotation.x = -Math.PI / 2;
      flangeMesh.position.y = 0.2;
      root.add(flangeMesh);

      // Side walls with 2 signature top-edge gripper cutouts on long walls & 2 notches on short walls
      const wallH = h - 1.8;
      for (const sz of [-1, 1]) {
        const segs = [[-bw / 2 + 2, -32], [-25, 22], [29, bw / 2 - 2]];
        for (const [x1, x2] of segs) {
          addBox(root, (x1 + x2) / 2, 1.8 + wallH / 2, sz * (bd / 2 - 1), x2 - x1, wallH, 2.0, shellMat);
        }
        for (const nx of [-28.5, 25.5]) {
          addBox(root, nx, 1.8 + wallH * 0.34, sz * (bd / 2 - 1.5), 7, wallH * 0.68, 1.4, shellMat);
        }
      }
      for (const sx of [-1, 1]) {
        const segsZ = [[-bd / 2 + 2.5, -24], [-18, 18], [24, bd / 2 - 2.5]];
        for (const [z1, z2] of segsZ) {
          addBox(root, sx * (bw / 2 - 1), 1.8 + wallH / 2, (z1 + z2) / 2, 2.0, wallH, z2 - z1, shellMat);
        }
        for (const nz of [-21, 21]) {
          addBox(root, sx * (bw / 2 - 1.4), 1.8 + wallH * 0.34, nz, 1.4, wallH * 0.68, 6, shellMat);
        }
      }

      const wells = def.wells || {};
      const keys = Object.keys(wells);
      const first = wells[keys[0]];
      const r = num(first.diameter, 5.46) / 2;
      const sheet = chamferedRectShape(bw, bd, 2.2, cuts);
      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        const hole = new T.Path();
        hole.absarc(wx, -wz, r + 0.15, 0, Math.PI * 2, true);
        sheet.holes.push(hole);
      }
      const deckMesh = new T.Mesh(extrudePlate(sheet, 1.4, false), shellMat);
      deckMesh.rotation.x = -Math.PI / 2;
      deckMesh.position.y = h - 1.4;
      root.add(deckMesh);

      const labelTex = makeDeckCanvasTexture(bw, bd, (ctx, cw, ch, mw, md) => {
        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = profile.is384 ? '#112a18' : '#262d32';
        const rows = profile.is384 ? 'ABCDEFGHIJKLMNOP' : 'ABCDEFGH';
        const cols = profile.is384 ? 24 : 12;
        ctx.font = `bold ${profile.is384 ? 11 : 16}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let c = 0; c < cols; c++) {
          const xMm = profile.is384 ? 12.13 + c * 4.5 : 14.38 + c * 9;
          ctx.fillText(String(c + 1), ((xMm - sideInset) / mw) * cw, ch * 0.055);
        }
        for (let ri = 0; ri < rows.length; ri++) {
          const yMm = profile.is384 ? 76.49 - ri * 4.5 : 74.24 - ri * 9;
          ctx.fillText(rows[ri], cw * 0.05, ((d - yMm - sideInset) / md) * ch);
        }
        if (!profile.is384) {
          ctx.save();
          ctx.translate(cw * 0.96, ch * 0.5);
          ctx.rotate(Math.PI / 2);
          ctx.fillStyle = 'rgba(70,76,82,0.42)';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText('BIO-RAD  Hard-Shell', 0, 0);
          ctx.restore();
        }
      });
      const labelMat = trackMat(new T.MeshBasicMaterial({ map: labelTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }));
      const labelPlane = new T.Mesh(trackGeo(new T.PlaneGeometry(bw, bd)), labelMat);
      labelPlane.rotation.x = -Math.PI / 2;
      labelPlane.position.y = h + 0.06;
      labelPlane.userData.noShadow = true;
      root.add(labelPlane);

      const wellDepth = num(first.depth, 14.8);
      const pcrSegs = isCompact ? (profile.is384 ? 8 : 10) : 16;
      const boreGeo = trackGeo(new T.LatheGeometry([
        [0.2, -wellDepth],
        [r * 0.62, -wellDepth * 0.66],
        [r * 0.96, -0.5],
        [r + 0.45, 0.35],
        [r + 0.65, -0.8],
      ].map(([rx, ry]) => new T.Vector2(rx, ry)), pcrSegs));
      const shadeConeGeo = trackGeo(new T.ConeGeometry(r * 0.78, wellDepth * 0.65, isCompact ? 6 : 14));
      shadeConeGeo.rotateX(Math.PI);
      const rimGeo = trackGeo(new T.TorusGeometry(r + 0.2, 0.28, isCompact ? 4 : 6, pcrSegs));
      rimGeo.rotateX(Math.PI / 2);

      const instTubes = new T.InstancedMesh(boreGeo, tubeMat, keys.length);
      instTubes.userData.noShadow = !profile.is384;
      const instShades = new T.InstancedMesh(shadeConeGeo, boreShadeMat, keys.length);
      instShades.userData.noShadow = true;
      const instRims = new T.InstancedMesh(rimGeo, rimMat, keys.length);
      const m = new T.Matrix4();
      keys.forEach((k, i) => {
        const wl = wells[k];
        const [wx, wz] = wellXZ(wl);
        m.makeTranslation(wx, h, wz);
        instTubes.setMatrixAt(i, m);
        m.makeTranslation(wx, h - wellDepth * 0.55, wz);
        instShades.setMatrixAt(i, m);
        m.makeTranslation(wx, h + 0.25, wz);
        instRims.setMatrixAt(i, m);
      });
      root.add(instTubes, instShades, instRims);

      const extra = withLiquidMesh ? buildLiquidOverlay(root, wells) : null;
      return { group: root, profile, ...(extra || {}), dispose };
    }

    // ==================== 4. SEMI-SKIRTED / NON-SKIRTED / CLEAR PCR PLATES ====================
    if (profile.archetype === 'pcrSemiSkirt') {
      const ppMat = makeFrostedPPMat(0xecf2f7, 0.56);
      const tubeWallMat = makeFrostedPPMat(0xdce6ee, 0.68);
      const rimMat = physMat(0xf4f8fc, { roughness: 0.1, clearcoat: 0.95, transparent: true, opacity: 0.86 });
      const shadeMat = stdMat(0x9fb2c2, { roughness: 0.52, transparent: true, opacity: 0.26, depthWrite: false });
      const wells = def.wells || {};
      const keys = Object.keys(wells);
      const first = wells[keys[0]];
      const r = num(first.diameter, 5.4) / 2;
      const wellDepth = num(first.depth, 15);
      const isNonSkirt = profile.pcrStyle === 'nonSkirted';
      const isFullSkirt = profile.pcrStyle === 'fullSkirtVBottom';
      const isGsbio200 = /gsbio_96_wellplate_200ul/i.test(profile.loadName);
      const cuts = profile.hasGridPrint ? { tr: 5.5 } : isFullSkirt ? { tl: 4.0, bl: 4.0 } : { bl: 4.8 };
      const skirtH = isNonSkirt ? 1.6 : isFullSkirt ? h - 0.3 : profile.pcrStyle === 'semiSkirtTall' ? 7.8 : isGsbio200 ? 6.0 : 6.8;

      // Top perforated deck
      const sheet = chamferedRectShape(w, d, 2.5, cuts);
      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        const hole = new T.Path();
        hole.absarc(wx, -wz, r + 0.1, 0, Math.PI * 2, true);
        sheet.holes.push(hole);
      }
      const deckGeo = extrudePlate(sheet, 1.35, false);
      const deckMesh = new T.Mesh(deckGeo, ppMat);
      deckMesh.rotation.x = -Math.PI / 2;
      deckMesh.position.y = h - 1.35;
      deckMesh.userData.noShadow = true;
      root.add(deckMesh);
      addSoftEdges(root, deckGeo, 0, h - 1.35, 0, -Math.PI / 2, 0x98b0c0, 0.48);

      if (isFullSkirt) {
        const flangeGeo = extrudePlate(chamferedRectShape(w, d, 2.5, cuts), 1.4, false);
        const fMesh = new T.Mesh(flangeGeo, ppMat);
        fMesh.rotation.x = -Math.PI / 2;
        fMesh.position.y = 0.1;
        fMesh.userData.noShadow = true;
        root.add(fMesh);
        addSoftEdges(root, flangeGeo, 0, 0.1, 0, -Math.PI / 2, 0x98b0c0, 0.42);
      }

      // Perimeter skirt walls (omitted for truly non-skirted #08 gsbio_96_wellplate_100ul)
      if (!isNonSkirt && skirtH > 1.8) {
        const skirtRingShape = chamferedRectShape(w, d, 2.5, cuts);
        skirtRingShape.holes.push(rectHolePath(w - 2.8, d - 2.8, 1.8, 0, 0, cuts));
        const skirtGeo = extrudePlate(skirtRingShape, skirtH - 1.2, false);
        const skirtMesh = new T.Mesh(skirtGeo, ppMat);
        skirtMesh.rotation.x = -Math.PI / 2;
        skirtMesh.position.y = h - skirtH;
        skirtMesh.userData.noShadow = true;
        root.add(skirtMesh);
        addSoftEdges(root, skirtGeo, 0, h - skirtH, 0, -Math.PI / 2, 0x9ab2c2, 0.42);
      }

      if (profile.hasGridPrint) {
        const tex = makeDeckCanvasTexture(w, d, (ctx, cw, ch) => {
          ctx.clearRect(0, 0, cw, ch);
          ctx.fillStyle = '#11161c';
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let c = 0; c < 12; c++) ctx.fillText(String(c + 1), ((13.1 + c * 9) / w) * cw, ch * 0.055);
          for (let ri = 0; ri < 8; ri++) ctx.fillText('ABCDEFGH'[ri], cw * 0.042, ((d - (74.4 - ri * 9)) / d) * ch);
        });
        const labelPlane = new T.Mesh(trackGeo(new T.PlaneGeometry(w - 2, d - 2)), trackMat(new T.MeshBasicMaterial({ map: tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 })));
        labelPlane.rotation.x = -Math.PI / 2;
        labelPlane.position.y = h + 0.06;
        labelPlane.userData.noShadow = true;
        root.add(labelPlane);
      }

      // Conical protruding PCR wells extending cleanly down to y ~ 0.4
      const actualTubeLen = isNonSkirt ? Math.max(wellDepth, h - 1.8) : isFullSkirt ? wellDepth : Math.max(wellDepth, h - 1.8);
      const semiSegs = isCompact ? 10 : 16;
      const boreGeo = trackGeo(new T.LatheGeometry([
        [0.18, -actualTubeLen],
        [r * 0.5, -actualTubeLen * 0.62],
        [r * 0.9, -1.5],
        [r + 0.25, 0.3],
        [r + 0.48, -0.5],
      ].map(([rx, ry]) => new T.Vector2(rx, ry)), semiSegs));
      const rimGeo = trackGeo(new T.TorusGeometry(r + 0.05, 0.24, isCompact ? 4 : 6, semiSegs));
      rimGeo.rotateX(Math.PI / 2);
      const shadeConeGeo = trackGeo(new T.ConeGeometry(r * 0.72, actualTubeLen * 0.65, isCompact ? 6 : 12));
      shadeConeGeo.rotateX(Math.PI);

      const inst = new T.InstancedMesh(boreGeo, tubeWallMat, keys.length);
      const instRims = new T.InstancedMesh(rimGeo, rimMat, keys.length);
      const instShades = new T.InstancedMesh(shadeConeGeo, shadeMat, keys.length);
      inst.userData.noShadow = instRims.userData.noShadow = instShades.userData.noShadow = true;
      const m = new T.Matrix4();
      keys.forEach((k, i) => {
        const [wx, wz] = wellXZ(wells[k]);
        m.makeTranslation(wx, h, wz);
        inst.setMatrixAt(i, m);
        m.makeTranslation(wx, h + 0.15, wz);
        instRims.setMatrixAt(i, m);
        m.makeTranslation(wx, h - actualTubeLen * 0.55, wz);
        instShades.setMatrixAt(i, m);
      });
      root.add(inst, instRims, instShades);

      const extra = withLiquidMesh ? buildLiquidOverlay(root, wells) : null;
      return { group: root, profile, ...(extra || {}), dispose };
    }

    // ==================== 5. CLEAR POLYSTYRENE MICROPLATES (6-WELL / 96-WELL) ====================
    if (profile.archetype === 'clearMicroplate') {
      const clearMat = makeClearPSMat(0.38);
      const rimMat = physMat(0xdcebf5, { roughness: 0.06, clearcoat: 1.0, transparent: true, opacity: 0.84 });
      const botMat = physMat(0xd4e4f0, { roughness: 0.1, clearcoat: 1.0, transparent: true, opacity: 0.44, side: T.DoubleSide, depthWrite: false });
      const wells = def.wells || {};
      const keys = Object.keys(wells);
      const first = wells[keys[0]];
      const is6 = keys.length <= 6;
      const isCostar = /costar/i.test(profile.loadName);
      const r = num(first.diameter, 6.4) / 2;
      const wellDepth = num(first.depth, 10.7);
      const cuts = isCostar ? { tl: 4.5, bl: 4.5 } : { bl: 4.5 };

      // Bottom SBS stacking flange
      const flangeShape = chamferedRectShape(w, d, 2.2, cuts);
      flangeShape.holes.push(rectHolePath(w - 5.2, d - 5.2, 1.5, 0, 0, cuts));
      const flangeGeo = extrudePlate(flangeShape, 1.4, false);
      const flangeMesh = new T.Mesh(flangeGeo, clearMat);
      flangeMesh.rotation.x = -Math.PI / 2;
      flangeMesh.position.y = 0.15;
      flangeMesh.userData.noShadow = true;
      root.add(flangeMesh);
      addSoftEdges(root, flangeGeo, 0, 0.15, 0, -Math.PI / 2, 0xacc3d4, 0.5);

      // Outer perimeter walls (hollow shell)
      const bw = w - 2.4, bd = d - 2.4;
      const wallRingShape = chamferedRectShape(bw, bd, 2.0, cuts);
      wallRingShape.holes.push(rectHolePath(bw - 2.6, bd - 2.6, 1.4, 0, 0, cuts));
      const wallGeo = extrudePlate(wallRingShape, h - 1.4, false);
      const wallMesh = new T.Mesh(wallGeo, clearMat);
      wallMesh.rotation.x = -Math.PI / 2;
      wallMesh.position.y = 1.4;
      wallMesh.userData.noShadow = true;
      root.add(wallMesh);
      addSoftEdges(root, wallGeo, 0, 1.4, 0, -Math.PI / 2, 0xacc3d4, 0.44);

      // Horizontal connecting base/mid/top web (Costar 96 has mid-level tie web exposing proud cups; OpenPrep 96 has flush top deck)
      const webY = is6 ? num(first.z, 2.87) : isCostar ? Math.max(num(first.z, 3.0) + 1.5, h * 0.42) : h - 1.25;
      const webSheet = chamferedRectShape(bw - 1.2, bd - 1.2, 1.8, cuts);
      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        const hole = new T.Path();
        hole.absarc(wx, -wz, r + 0.15, 0, Math.PI * 2, true);
        webSheet.holes.push(hole);
      }
      const webGeo = extrudePlate(webSheet, 1.0, false);
      const webMesh = new T.Mesh(webGeo, clearMat);
      webMesh.rotation.x = -Math.PI / 2;
      webMesh.position.y = webY;
      webMesh.userData.noShadow = true;
      root.add(webMesh);
      if (!is6 && !isCostar) {
        addSoftEdges(root, webGeo, 0, webY, 0, -Math.PI / 2, 0xacc3d4, 0.4);
      }

      if (is6) {
        // 6-well Costar: standalone open-top cylindrical walls reaching full height + radial bridge struts to outer frame
        const cupOuterGeo = trackGeo(new T.CylinderGeometry(r + 1.1, r + 0.7, wellDepth, 32, 1, true));
        const cupInnerGeo = trackGeo(new T.CylinderGeometry(r, r * 0.98, wellDepth, 32, 1, true));
        const botGeo = trackGeo(new T.CircleGeometry(r * 0.98, 32));
        botGeo.rotateX(-Math.PI / 2);
        const rimGeo = trackGeo(new T.TorusGeometry(r + 0.55, 0.55, 8, 32));
        rimGeo.rotateX(Math.PI / 2);

        for (const k of keys) {
          const wl = wells[k];
          const [wx, wz] = wellXZ(wl);
          const botY = num(wl.z, 2.87);
          const cy = botY + wellDepth / 2;
          addMesh(root, cupOuterGeo, clearMat, wx, cy, wz, true);
          addMesh(root, cupInnerGeo, botMat, wx, cy, wz, true);
          addMesh(root, botGeo, botMat, wx, botY + 0.15, wz, true);
          const rm = addMesh(root, rimGeo, rimMat, wx, botY + wellDepth + 0.1, wz, true);
          void rm;
        }
        // Subtle radial tie ribs between cups & perimeter wall
        for (const sx of [-1, 1]) addBox(root, sx * (bw / 2 - 4), h * 0.45, 0, 5, h * 0.75, 1.2, clearMat, true);
        for (const bx of [-19.5, 19.5]) addBox(root, bx, h * 0.45, 0, 1.2, h * 0.75, bd - 6, clearMat, true);
      } else {
        // 96-well clear PS plate: glossy cylindrical chimneys + bright rims + flat refractive bottoms
        const cpSegs = isCompact ? 10 : 18;
        const wellWallGeo = trackGeo(new T.CylinderGeometry(r, r * 0.96, wellDepth, cpSegs, 1, true));
        const wellBotGeo = trackGeo(new T.CircleGeometry(r * 0.96, cpSegs));
        wellBotGeo.rotateX(-Math.PI / 2);
        const rimGeo = trackGeo(new T.TorusGeometry(r, 0.38, isCompact ? 4 : 8, cpSegs));
        rimGeo.rotateX(Math.PI / 2);
        const innerRingGeo = isCompact ? null : trackGeo(new T.TorusGeometry(r * 0.92, 0.22, 6, 16));
        if (innerRingGeo) innerRingGeo.rotateX(Math.PI / 2);

        const instWalls = new T.InstancedMesh(wellWallGeo, botMat, keys.length);
        const instBots = new T.InstancedMesh(wellBotGeo, botMat, keys.length);
        const instRims = new T.InstancedMesh(rimGeo, rimMat, keys.length);
        const instBotRims = innerRingGeo ? new T.InstancedMesh(innerRingGeo, rimMat, keys.length) : null;
        instWalls.userData.noShadow = instBots.userData.noShadow = instRims.userData.noShadow = true;
        if (instBotRims) instBotRims.userData.noShadow = true;
        const m = new T.Matrix4();
        keys.forEach((k, i) => {
          const wl = wells[k];
          const [wx, wz] = wellXZ(wl);
          const topY = num(wl.z) + wellDepth;
          m.makeTranslation(wx, topY - wellDepth / 2, wz);
          instWalls.setMatrixAt(i, m);
          m.makeTranslation(wx, num(wl.z) + 0.15, wz);
          instBots.setMatrixAt(i, m);
          if (instBotRims) instBotRims.setMatrixAt(i, m);
          m.makeTranslation(wx, topY + 0.15, wz);
          instRims.setMatrixAt(i, m);
        });
        root.add(instWalls, instBots, instRims);
        if (instBotRims) root.add(instBotRims);
      }

      const extra = withLiquidMesh ? buildLiquidOverlay(root, wells) : null;
      return { group: root, profile, ...(extra || {}), dispose };
    }

    // ==================== 6. DEEP WELL PLATES (24x10mL, 96x1.3mL, 96x2.2mL) ====================
    if (profile.archetype === 'deepWellPlate') {
      const wells = def.wells || {};
      const keys = Object.keys(wells);
      const first = wells[keys[0]];
      const isSquare = first.shape === 'rectangular';
      const is10ml = /24_wellplate_10ml/i.test(profile.loadName);
      const is13ml = /1\.3ml/i.test(profile.loadName);
      const is22ml = /2\.2ml/i.test(profile.loadName);
      const ppMat = makeFrostedPPMat(is10ml ? 0xf2f5f8 : 0xecf1f5, is10ml ? 0.62 : 0.48);
      const innerMat = makeFrostedPPMat(is10ml ? 0xe0e8ee : 0xcdd9e3, is10ml ? 0.78 : 0.72);
      const cuts = is13ml ? { tr: 4.5 } : is22ml ? { bl: 4.5 } : {};

      // Bottom protruding SBS flange
      const bw = w - 3.6, bd = d - 3.6;
      const flangeShape = chamferedRectShape(w, d, 2.5, cuts);
      flangeShape.holes.push(rectHolePath(bw - 4, bd - 4, 1.8, 0, 0, cuts));
      const flangeGeo = extrudePlate(flangeShape, 1.8, true);
      const flangeMesh = new T.Mesh(flangeGeo, ppMat);
      flangeMesh.rotation.x = -Math.PI / 2;
      flangeMesh.position.y = 0.2;
      root.add(flangeMesh);
      addSoftEdges(root, flangeGeo, 0, 0.2, 0, -Math.PI / 2, 0x98b0c0, 0.4);

      // Perforated top deck
      const sheet = chamferedRectShape(bw, bd, 2.0, cuts);
      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        if (isSquare) {
          const hwW = num(wl.xDimension, 8) / 2, hdW = num(wl.yDimension, 8) / 2;
          const p = new T.Path();
          p.moveTo(wx - hwW, -wz - hdW);
          p.lineTo(wx + hwW, -wz - hdW);
          p.lineTo(wx + hwW, -wz + hdW);
          p.lineTo(wx - hwW, -wz + hdW);
          p.closePath();
          sheet.holes.push(p);
        } else {
          const r = num(wl.diameter, 8) / 2;
          const p = new T.Path();
          p.absarc(wx, -wz, r, 0, Math.PI * 2, true);
          sheet.holes.push(p);
        }
      }
      const deckGeo = extrudePlate(sheet, 1.5, false);
      const topDeck = new T.Mesh(deckGeo, ppMat);
      topDeck.rotation.x = -Math.PI / 2;
      topDeck.position.y = h - 1.5;
      root.add(topDeck);
      addSoftEdges(root, deckGeo, 0, h - 1.5, 0, -Math.PI / 2, 0x98b0c0, 0.44);

      // Translucent outer skirt walls (+ interstitial ribs for 96-well plates; smooth milky-white walls for 24x10mL)
      for (const sz of [-1, 1]) {
        addBox(root, 0, h / 2, sz * (bd / 2 - 0.8), bw - 1, h - 2, 1.5, ppMat);
        if (!is10ml) {
          const ribXs = Array.from({ length: 11 }, (_, i) => (i - 5) * 9);
          for (const rx of ribXs) {
            addBox(root, rx, h / 2, sz * (bd / 2 + 0.15), 1.0, h - 2.6, 0.8, ppMat);
          }
        }
        if (is22ml) {
          // Stepped flared lower skirt band matching #40 [1/3] & [2/3]
          addBox(root, 0, h * 0.24, sz * (bd / 2 + 0.55), bw + 0.8, h * 0.46, 1.2, ppMat);
        }
      }
      for (const sx of [-1, 1]) {
        addBox(root, sx * (bw / 2 - 0.8), h / 2, 0, 1.5, h - 2, bd - 2, ppMat);
        if (!is10ml) {
          const ribZs = Array.from({ length: 7 }, (_, i) => (i - 3) * 9);
          for (const rz of ribZs) {
            addBox(root, sx * (bw / 2 + 0.15), h / 2, rz, 0.8, h - 2.6, 1.0, ppMat);
          }
        }
        if (is22ml) {
          addBox(root, sx * (bw / 2 + 0.55), h * 0.24, 0, 1.2, h * 0.46, bd + 0.8, ppMat);
        } else if (is13ml) {
          for (const sz of [-1, 1]) {
            addBox(root, sx * (bw / 2 + 0.8), h * 0.18, sz * (bd * 0.32), 1.6, h * 0.34, bd * 0.28, ppMat);
          }
        }
      }

      // Internal deep well sleeves + exact V-pyramid or U-bottom troughs
      const wellDepth = num(first.depth, h - 2);
      const coneH = isSquare ? (profile.bottomShape === 'v' ? 4.8 : 5.2) : 3.6;
      const straightH = Math.max(4, wellDepth - coneH);
      let wallGeo, botCapGeo, rimGeo = null;
      if (isSquare) {
        const wxDim = num(first.xDimension, 8);
        const wyDim = num(first.yDimension, 8);
        const rTop = (wxDim + wyDim) / (2 * Math.SQRT2);
        wallGeo = trackGeo(new T.CylinderGeometry(rTop, rTop * 0.94, straightH, 4, 1, true));
        wallGeo.rotateY(Math.PI / 4);
        if (profile.bottomShape === 'v') {
          botCapGeo = trackGeo(new T.CylinderGeometry(rTop * 0.94, 0.6, coneH, 4));
          botCapGeo.rotateY(Math.PI / 4);
        } else {
          // Smooth rounded square-to-U trough cap matching full shaft footprint (24x10mL U-bottom)
          botCapGeo = trackGeo(new T.CylinderGeometry(rTop * 0.94, rTop * 0.55, coneH, 4));
          botCapGeo.rotateY(Math.PI / 4);
        }
      } else {
        const r = num(first.diameter, 8) / 2;
        const dwSegs = isCompact ? 10 : 14;
        wallGeo = trackGeo(new T.CylinderGeometry(r, r * 0.92, straightH, dwSegs, 1, true));
        botCapGeo = trackGeo(new T.SphereGeometry(r * 0.92, dwSegs, isCompact ? 5 : 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5));
        rimGeo = trackGeo(new T.TorusGeometry(r, 0.3, isCompact ? 4 : 6, dwSegs));
        rimGeo.rotateX(Math.PI / 2);
      }

      const inst = new T.InstancedMesh(wallGeo, innerMat, keys.length);
      const instBots = new T.InstancedMesh(botCapGeo, innerMat, keys.length);
      const instRims = rimGeo ? new T.InstancedMesh(rimGeo, ppMat, keys.length) : null;
      // Internal well tubes & bottoms sit inside opaque/frosted skirt — skip shadow map rendering
      inst.userData.noShadow = true;
      instBots.userData.noShadow = true;
      if (instRims) instRims.userData.noShadow = true;
      const m = new T.Matrix4();
      keys.forEach((k, i) => {
        const wl = wells[k];
        const [wx, wz] = wellXZ(wl);
        const topY = h - 0.5;
        m.makeTranslation(wx, topY - straightH / 2, wz);
        inst.setMatrixAt(i, m);
        m.makeTranslation(wx, topY - straightH - (isSquare ? coneH / 2 : 0), wz);
        instBots.setMatrixAt(i, m);
        if (instRims) {
          m.makeTranslation(wx, h + 0.15, wz);
          instRims.setMatrixAt(i, m);
        }
      });
      root.add(inst, instBots);
      if (instRims) root.add(instRims);
      const extra = withLiquidMesh ? buildLiquidOverlay(root, wells) : null;
      return { group: root, profile, ...(extra || {}), dispose };
    }

    // ==================== 7. MULTI-CHANNEL RESERVOIRS (4, 8, 12 WELLS) ====================
    if (profile.archetype === 'multiReservoir') {
      const ppMat = makeFrostedPPMat(profile.hasBlueTint ? 0xaed4f8 : 0xebf0f4, profile.hasBlueTint ? 0.44 : 0.46);
      const dividerMat = makeFrostedPPMat(profile.hasBlueTint ? 0x62acf0 : 0xd6e0e9, 0.72);
      const innerTintMat = physMat(profile.hasBlueTint ? 0x4599ec : 0xc6d3de, {
        roughness: 0.22,
        clearcoat: 0.52,
        transparent: true,
        opacity: 0.76,
        side: T.DoubleSide,
      });
      const edgeTint = profile.hasBlueTint ? 0x68a8e4 : 0x98b0c0;
      const wells = def.wells || {};
      const keys = Object.keys(wells);
      const cuts = { bl: 4.5 };

      const flangeGeo = extrudePlate(chamferedRectShape(w, d, 2.5, cuts), 1.8, true);
      const flange = new T.Mesh(flangeGeo, ppMat);
      flange.rotation.x = -Math.PI / 2;
      flange.position.y = 0.2;
      flange.userData.noShadow = true;
      root.add(flange);
      addSoftEdges(root, flangeGeo, 0, 0.2, 0, -Math.PI / 2, edgeTint, 0.44);

      const bw = w - 4, bd = d - 4;
      const sheet = chamferedRectShape(bw, bd, 2.0, cuts);
      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        const hwW = num(wl.xDimension, 10) / 2, hdW = num(wl.yDimension, 10) / 2;
        const p = new T.Path();
        p.moveTo(wx - hwW, -wz - hdW);
        p.lineTo(wx + hwW, -wz - hdW);
        p.lineTo(wx + hwW, -wz + hdW);
        p.lineTo(wx - hwW, -wz + hdW);
        p.closePath();
        sheet.holes.push(p);
      }
      const deckGeo = extrudePlate(sheet, 1.4, false);
      const deckMesh = new T.Mesh(deckGeo, ppMat);
      deckMesh.rotation.x = -Math.PI / 2;
      deckMesh.position.y = h - 1.4;
      deckMesh.userData.noShadow = true;
      root.add(deckMesh);
      addSoftEdges(root, deckGeo, 0, h - 1.4, 0, -Math.PI / 2, edgeTint, 0.48);

      // Outer walls & external divider ribs matching well count
      for (const sz of [-1, 1]) {
        addBox(root, 0, h / 2, sz * (bd / 2 - 0.8), bw - 1, h - 2, 1.5, ppMat, true);
        const ribCount = keys.length === 4 ? 7 : 11;
        for (let i = 0; i < ribCount; i++) {
          const rx = ((i - (ribCount - 1) / 2) / Math.max(1, (ribCount - 1) / 2)) * (bw * 0.42);
          addBox(root, rx, h / 2, sz * (bd / 2 + 0.15), 1.0, h - 2.8, 0.8, ppMat, true);
        }
      }
      for (const sx of [-1, 1]) {
        addBox(root, sx * (bw / 2 - 0.8), h / 2, 0, 1.5, h - 2, bd - 2, ppMat, true);
        const endRibs = keys.length === 8 ? 7 : 3;
        for (let i = 0; i < endRibs; i++) {
          const rz = ((i - (endRibs - 1) / 2) / Math.max(1, (endRibs - 1) / 2)) * (bd * 0.38);
          addBox(root, sx * (bw / 2 + 0.15), h / 2, rz, 0.8, h - 2.8, 1.0, ppMat, true);
        }
      }

      keys.forEach((k) => {
        const wl = wells[k];
        const [wx, wz] = wellXZ(wl);
        const rx = num(wl.xDimension, 12), ry = num(wl.yDimension, 70), rDepth = num(wl.depth, h - 3);
        const botY = num(wl.z);
        addBox(root, wx - rx / 2, botY + rDepth / 2, wz, 0.8, rDepth, ry, dividerMat, true);
        addBox(root, wx + rx / 2, botY + rDepth / 2, wz, 0.8, rDepth, ry, dividerMat, true);
        addBox(root, wx, botY + rDepth / 2, wz - ry / 2, rx, rDepth, 0.8, dividerMat, true);
        addBox(root, wx, botY + rDepth / 2, wz + ry / 2, rx, rDepth, 0.8, dividerMat, true);

        if (profile.bottomShape === 'v') {
          const alongX = rx > ry * 1.5;
          const spanLen = alongX ? rx : ry;
          const halfSpan = (alongX ? ry : rx) / 2;
          const vSlope = Math.min(5.0, rDepth * 0.22);
          const angle = Math.atan2(vSlope, halfSpan);
          const panelW = Math.hypot(halfSpan, vSlope);
          for (const sgn of [-1, 1]) {
            const pMesh = addBox(
              root,
              alongX ? wx : wx + sgn * (halfSpan / 2),
              botY + vSlope / 2,
              alongX ? wz + sgn * (halfSpan / 2) : wz,
              alongX ? spanLen : panelW,
              0.8,
              alongX ? panelW : spanLen,
              innerTintMat,
              true,
            );
            if (alongX) pMesh.rotation.x = sgn * angle;
            else pMesh.rotation.z = -sgn * angle;
          }
          // Subtle longitudinal/transverse anti-dead-volume sump ridges visible in photos [3/3]
          const crossCount = alongX ? 11 : 7;
          for (let ci = 0; ci < crossCount; ci++) {
            const offset = (ci - (crossCount - 1) / 2) * (spanLen / (crossCount + 0.5));
            addBox(
              root,
              alongX ? wx + offset : wx,
              botY + vSlope * 0.38,
              alongX ? wz : wz + offset,
              alongX ? 0.55 : rx * 0.72,
              1.1,
              alongX ? ry * 0.72 : 0.55,
              innerTintMat,
              true,
            );
          }
        } else {
          addBox(root, wx, botY + 0.5, wz, rx, 0.9, ry, innerTintMat, true);
        }
      });
      return { group: root, profile, dispose };
    }

    // ==================== 8. SINGLE TUBES (SCREW-CAP / MICROTUBE / 8-TUBE PCR) ====================
    if (profile.archetype === 'singleTube') {
      const clearPP = makeFrostedPPMat(0xedf3f7, 0.54);
      const iceBluePP = physMat(0xbcdbf7, { roughness: 0.14, clearcoat: 0.85, transparent: true, opacity: 0.44, side: T.DoubleSide, depthWrite: false });
      const frostedMat = physMat(0xeaf1f6, { roughness: 0.42, clearcoat: 0.3, transparent: true, opacity: 0.82 });
      const well = Object.values(def.wells || {})[0];
      const wellDepth = num(well?.depth, h * 0.7);
      const outerR = profile.tubeStyle === 'screwRedCap' ? 8.2 : Math.min(w, d) * 0.44;

      if (profile.tubeStyle === 'pcrBlueCollar') {
        // Reconstruct photo #35: Full 12x8 blue strip rack with 12 individual 8-well blue strips + 96 clear conical PCR tubes
        const rw = 127.76, rd = 85.48;
        const bluePlastic = stdMat(0x2674e8, { roughness: 0.32, metalness: 0.04 });
        const clearTubeMat = makeClearPSMat(0.66);
        const rimMat = physMat(0xf0f6fa, { roughness: 0.1, clearcoat: 0.92, transparent: true, opacity: 0.9 });
        const deckTop = 18.5;

        // Outer slim carrier frame (left/right side rails + rear header bar + right A12 chamfer)
        addBox(root, -rw / 2 + 3.0, deckTop - 2.6, 0, 6.0, 5.2, rd, bluePlastic);
        addBox(root, rw / 2 - 3.0, deckTop - 2.6, 2.2, 6.0, 5.2, rd - 4.4, bluePlastic);
        addBox(root, -1.5, deckTop - 1.3, -rd / 2 + 3.5, rw - 5, 2.6, 7.0, bluePlastic);

        // White printed column indices 1..12 on top rail & row indices A..H on left rail
        const topTex = makeDeckCanvasTexture(rw, 10, (ctx, cw, ch) => {
          ctx.clearRect(0, 0, cw, ch);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 18px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let c = 0; c < 12; c++) {
            ctx.fillText(String(c + 1), ((14.38 + c * 9) / rw) * cw, ch * 0.55);
          }
        });
        const labelPlane = new T.Mesh(trackGeo(new T.PlaneGeometry(rw, 10)), trackMat(new T.MeshBasicMaterial({ map: topTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 })));
        labelPlane.rotation.x = -Math.PI / 2;
        labelPlane.position.set(0, deckTop + 0.08, -rd / 2 + 4.5);
        labelPlane.userData.noShadow = true;
        root.add(labelPlane);

        const leftTex = makeDeckCanvasTexture(10, rd, (ctx, cw, ch) => {
          ctx.clearRect(0, 0, cw, ch);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 42px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let r = 0; r < 8; r++) {
            const yMm = 74.24 - r * 9;
            ctx.fillText('ABCDEFGH'[r], cw * 0.5, ((rd - yMm) / rd) * ch);
          }
        }, isCompact ? 128 : 256);
        const leftPlane = new T.Mesh(trackGeo(new T.PlaneGeometry(6.0, rd)), trackMat(new T.MeshBasicMaterial({ map: leftTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 })));
        leftPlane.rotation.x = -Math.PI / 2;
        leftPlane.position.set(-rw / 2 + 3.0, deckTop + 0.08, 0);
        leftPlane.userData.noShadow = true;
        root.add(leftPlane);

        // 12 separable 8-tube strips with perforated top deck, angled front trapezoidal 'H' tabs, & 96 protruding PCR tubes
        const stripGeo = trackGeo(new T.ExtrudeGeometry((() => {
          const sw = 8.4, sd = 73.0;
          const s = new T.Shape();
          s.moveTo(-sw / 2, -sd / 2);
          s.lineTo(sw / 2, -sd / 2);
          s.lineTo(sw / 2, sd / 2);
          s.lineTo(-sw / 2, sd / 2);
          s.closePath();
          for (let r = 0; r < 8; r++) {
            const p = new T.Path();
            p.absarc(0, (3.5 - r) * 9 - 1.2, 2.8, 0, Math.PI * 2, true);
            s.holes.push(p);
          }
          return s;
        })(), { depth: 2.2, bevelEnabled: false, curveSegments: isCompact ? 4 : 8 }));
        const tubeGeo = trackGeo(new T.LatheGeometry([
          [0.2, -17.8],
          [1.6, -12.0],
          [2.7, -1.2],
          [3.15, 0.5],
          [3.45, -0.5],
        ].map(([rx, ry]) => new T.Vector2(rx, ry)), isCompact ? 10 : 14));
        const colRimGeo = trackGeo(new T.TorusGeometry(2.95, 0.45, isCompact ? 4 : 8, isCompact ? 10 : 16));
        colRimGeo.rotateX(Math.PI / 2);

        const instTubes = new T.InstancedMesh(tubeGeo, clearTubeMat, 96);
        const instRims = new T.InstancedMesh(colRimGeo, rimMat, 96);
        instTubes.userData.noShadow = instRims.userData.noShadow = true;

        const hLabelTex = makeDeckCanvasTexture(12, 12, (ctx, cw, ch) => {
          ctx.clearRect(0, 0, cw, ch);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 76px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('H', cw / 2, ch / 2);
        }, isCompact ? 64 : 128);
        const hTabMat = trackMat(new T.MeshBasicMaterial({ map: hLabelTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }));

        const m = new T.Matrix4();
        let idx = 0;
        const tabTilt = -0.38;
        const tabNormY = Math.sin(-tabTilt);
        const tabNormZ = Math.cos(-tabTilt);
        for (let c = 0; c < 12; c++) {
          const sx = 14.38 + c * 9 - rw / 2;
          const stripMesh = new T.Mesh(stripGeo, bluePlastic);
          stripMesh.rotation.x = -Math.PI / 2;
          stripMesh.position.set(sx, deckTop - 2.2, -0.6);
          root.add(stripMesh);

          // Slanted front 'H' tab (offset label plane cleanly along outward normal to avoid z-fighting)
          const tabY = deckTop - 3.6;
          const tabZ = rd / 2 - 4.8;
          const tab = addBox(root, sx, tabY, tabZ, 7.6, 5.2, 2.2, bluePlastic);
          tab.rotation.x = tabTilt;
          const hFace = new T.Mesh(trackGeo(new T.PlaneGeometry(5.2, 4.2)), hTabMat);
          hFace.position.set(sx, tabY + tabNormY * 1.18, tabZ + tabNormZ * 1.18);
          hFace.rotation.x = tabTilt;
          hFace.userData.noShadow = true;
          root.add(hFace);

          for (let r = 0; r < 8; r++) {
            const sz = rd / 2 - (74.24 - r * 9);
            m.makeTranslation(sx, deckTop, sz);
            instTubes.setMatrixAt(idx, m);
            m.makeTranslation(sx, deckTop + 0.2, sz);
            instRims.setMatrixAt(idx++, m);
          }
        }
        root.add(instTubes, instRims);
        return { group: root, profile, dispose };
      }

      if (profile.tubeStyle === 'microtubeSnap') {
        const radius = 5.4;
        const bodyH = h - 3;
        const is2ml = profile.tubeVolMl >= 1.8;
        // 1.5mL: long tapered lower cone (54%); 2.0mL: straight 86% cylinder with short blunt bottom tip (14%)
        const coneH = is2ml ? bodyH * 0.14 : bodyH * 0.54;
        const cylH = bodyH - coneH;
        const tubeLathe = trackGeo(new T.LatheGeometry([
          [1.0, 0.3],
          [is2ml ? radius * 0.55 : radius * 0.34, 1.4],
          [radius, coneH],
          [radius, bodyH - 2.2],
          [radius + 1.2, bodyH - 1.6],
          [radius + 1.2, bodyH],
          [radius - 0.65, bodyH],
          [radius - 0.65, coneH],
          [0.7, 1.4],
        ].map(([rx, ry]) => new T.Vector2(rx, ry)), 24));
        const tubeMesh = new T.Mesh(tubeLathe, clearPP);
        tubeMesh.userData.noShadow = true;
        root.add(tubeMesh);
        addSoftEdges(root, tubeLathe, 0, 0, 0, 0, 0x9bb2c2, 0.34);

        // Frosted writing/graduation zone (subtly translucent cool frosted tint; lower barrel for 2mL)
        const frostBandMat = physMat(0xdce6ee, { roughness: 0.42, clearcoat: 0.3, transparent: true, opacity: 0.42, depthWrite: false });
        const bandY = is2ml ? coneH + cylH * 0.28 : coneH + cylH * 0.5;
        addRod(root, 0, bandY, 0, radius + 0.08, radius + 0.08, cylH * 0.42, frostBandMat, 20, true);
        // Hinge strap + open snap-cap + thumb tab to the right
        addBox(root, radius + 4.8, bodyH - 0.4, 0, 8.8, 0.9, 2.2, clearPP, true);
        addBox(root, radius + 17.0, bodyH - 0.5, 0, 3.6, 0.8, 4.4, clearPP, true);
        addRod(root, radius + 11.2, bodyH - 0.3, 0, radius + 0.9, radius + 0.9, 1.3, clearPP, 20, true);
        addRod(root, radius + 11.2, bodyH + 1.2, 0, radius - 0.7, radius - 0.7, 2.3, clearPP, 18, true);
        return { group: root, profile, dispose };
      }

      // Self-standing cryotubes (0.5 / 1.5 / 2.0 mL icy-blue clear cap; 5mL crimson-red cap)
      const isRed = profile.tubeStyle === 'screwRedCap';
      const capHeight = isRed ? 11.8 : 10.6;
      const bodyH = h - capHeight;
      const capRadius = isRed ? outerR * 1.12 : outerR * 1.05;
      const bodyRadius = isRed ? outerR * 0.92 : outerR * 0.84;
      const capMat = isRed
        ? stdMat(0xd41c24, { roughness: 0.28, metalness: 0.04 })
        : physMat(0xc4dff7, { roughness: 0.18, clearcoat: 0.82, transparent: true, opacity: 0.76 });
      const vesselMat = isRed
        ? physMat(0xe2eaf2, { roughness: 0.14, clearcoat: 0.86, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false })
        : iceBluePP;
      const innerCavityMat = isRed
        ? makeFrostedPPMat(0xd4dfe8, 0.64)
        : physMat(0xdcf0fc, { roughness: 0.24, clearcoat: 0.65, transparent: true, opacity: 0.64, side: T.DoubleSide, depthWrite: false });

      // Hollow open-ended clear self-standing outer skirt + frosted base rim so inner cavity clearly shows through
      const skirtGeo = trackGeo(new T.CylinderGeometry(bodyRadius, bodyRadius, bodyH, 24, 1, true));
      addMesh(root, skirtGeo, vesselMat, 0, bodyH / 2, 0, true);
      const baseRimGeo = trackGeo(new T.TorusGeometry(bodyRadius, 0.45, 8, 24));
      baseRimGeo.rotateX(Math.PI / 2);
      addMesh(root, baseRimGeo, frostedMat, 0, 0.5, 0, true);
      // White inner O-ring / neck collar just below screw cap
      addRod(root, 0, bodyH - 1.8, 0, bodyRadius + 0.25, bodyRadius + 0.25, 3.2, frostedMat, 24, true);

      // Volume-exact inner cavity visible inside clear standing skirt:
      // 0.5ml (#21): short conical cavity ending halfway down (y=19.2)
      // 1.5ml (#23): long tapered conical bottom down to y=1.8
      // 2.0ml (#27): full-width straight U-bottom tube down to y=1.0
      // 5.0ml (#30): straight cylinder down to y=13 + blunt conical V-tip down to y=3.1
      const innerBot = Math.max(1.5, h - wellDepth);
      if (profile.tubeVolMl === 2.0) {
        const cylH = bodyH - innerBot - bodyRadius * 0.6;
        addRod(root, 0, innerBot + bodyRadius * 0.6 + cylH / 2, 0, bodyRadius * 0.78, bodyRadius * 0.78, cylH, innerCavityMat, 20, true);
        addMesh(root, new T.SphereGeometry(bodyRadius * 0.78, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), innerCavityMat, 0, innerBot + bodyRadius * 0.6, 0, true);
      } else if (isRed) {
        const coneBot = innerBot;
        const coneTop = Math.min(bodyH - 2, coneBot + 10.5);
        addRod(root, 0, (bodyH + coneTop) / 2, 0, bodyRadius * 0.8, bodyRadius * 0.8, bodyH - coneTop, innerCavityMat, 20, true);
        addRod(root, 0, (coneTop + coneBot) / 2, 0, bodyRadius * 0.8, 1.8, coneTop - coneBot, innerCavityMat, 20, true);
      } else {
        addRod(root, 0, (bodyH + innerBot) / 2, 0, bodyRadius * 0.8, 1.4, bodyH - innerBot, innerCavityMat, 20, true);
      }

      // White printed graduation ticks (volume-exact)
      const gradTex = makeDeckCanvasTexture(40, 60, (ctx, cw, ch) => {
        ctx.clearRect(0, 0, cw, ch);
        ctx.strokeStyle = isRed ? 'rgba(130,145,160,0.85)' : 'rgba(255,255,255,0.92)';
        ctx.fillStyle = isRed ? 'rgba(120,136,150,0.92)' : 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 4;
        ctx.font = 'bold 26px sans-serif';
        if (profile.tubeVolMl <= 0.6) {
          ctx.fillStyle = 'rgba(255,255,255,0.62)';
          ctx.fillRect(cw * 0.25, ch * 0.16, cw * 0.45, ch * 0.56);
        } else {
          const labels = isRed ? ['5mL', '4', '3', '2', '1'] : profile.tubeVolMl >= 1.9 ? ['1.25', '1.00', '0.75', '0.50', '0.25'] : ['0.75', '0.50', '0.25'];
          labels.forEach((lbl, idx) => {
            const y = ch * (0.22 + idx * 0.14);
            ctx.beginPath();
            ctx.moveTo(cw * 0.28, y);
            ctx.lineTo(cw * 0.54, y);
            ctx.stroke();
            ctx.fillText(lbl, cw * 0.58, y + 8);
          });
        }
      });
      const gradCyl = new T.Mesh(
        trackGeo(new T.CylinderGeometry(bodyRadius + 0.09, bodyRadius + 0.09, bodyH * 0.72, 24, 1, true)),
        trackMat(new T.MeshBasicMaterial({ map: gradTex, transparent: true, depthWrite: false })),
      );
      gradCyl.position.y = bodyH * 0.45;
      gradCyl.userData.noShadow = true;
      root.add(gradCyl);

      // Ribbed screw cap with recessed center top ring
      addRod(root, 0, bodyH + capHeight / 2, 0, capRadius, capRadius, capHeight, capMat, 24, !isRed);
      const dimpleMat = isRed ? stdMat(0xa8131a, { roughness: 0.42 }) : frostedMat;
      addRod(root, 0, h + 0.05, 0, capRadius * 0.68, capRadius * 0.68, 0.3, dimpleMat, 20, !isRed);
      const ribCount = isRed ? 22 : 18;
      for (let i = 0; i < ribCount; i++) {
        const a = (i / ribCount) * Math.PI * 2;
        const rib = addBox(root, Math.cos(a) * capRadius, bodyH + capHeight / 2, Math.sin(a) * capRadius, 0.55, capHeight * 0.84, 0.55, capMat, !isRed);
        rib.rotation.y = -a;
      }
      return { group: root, profile, dispose };
    }

    // ==================== 9. SINGLE WELL RESERVOIRS (50mL / 100mL + CAP) ====================
    if (profile.archetype === 'singleReservoir') {
      const ppMat = makeFrostedPPMat(0xedf2f6, 0.64);
      const bw = w - 3.4, bd = d - 2.6;
      const topFlangeW = w, topFlangeD = d;
      const botWallW = w - 6.8, botWallD = d - 5.2;

      // Top overhanging rectangular flange rim
      const flangeShape = chamferedRectShape(topFlangeW, topFlangeD, 2.2);
      flangeShape.holes.push(rectHolePath(bw - 2.6, bd - 2.6, 1.4));
      const topFlange = extrudePlate(flangeShape, 2.0, true);
      const flangeMesh = new T.Mesh(topFlange, ppMat);
      flangeMesh.rotation.x = -Math.PI / 2;
      flangeMesh.position.y = h - 2.0;
      flangeMesh.userData.noShadow = true;
      root.add(flangeMesh);
      addSoftEdges(root, topFlange, 0, h - 2.0, 0, -Math.PI / 2, 0x98b0c0, 0.42);

      // True slightly drafted inward hollow rectangular walls from base skirt up to flange
      const bodyGeo = taperedRectTubeGeo(botWallW, botWallD, bw, bd, h - 2.8, 1.4, 2.0);
      const bodyMesh = new T.Mesh(bodyGeo, ppMat);
      bodyMesh.position.y = 0.8;
      bodyMesh.userData.noShadow = true;
      root.add(bodyMesh);
      addSoftEdges(root, bodyGeo, 0, 0.8, 0, 0, 0x98b0c0, 0.34);

      // Standing flat base skirt + inner sloped V-trough bottom
      const botGeo = extrudePlate(chamferedRectShape(botWallW, botWallD, 2.0), 1.6, false);
      const botMesh = new T.Mesh(botGeo, ppMat);
      botMesh.rotation.x = -Math.PI / 2;
      botMesh.position.y = 0.1;
      root.add(botMesh);
      const vFloorMat = makeFrostedPPMat(0xd4dfe8, 0.7);
      const iw = botWallW - 3.2, id = botWallD - 3.2;
      for (const sgn of [-1, 1]) {
        const slope = addBox(root, sgn * iw * 0.24, 2.6, 0, iw * 0.52, 0.7, id - 0.8, vFloorMat, true);
        slope.rotation.z = -sgn * 0.16;
      }

      // Subtle embossed OpenPrep & volume scale on tapered side wall
      const gradTex = makeDeckCanvasTexture(d, h, (ctx, cw, ch) => {
        ctx.clearRect(0, 0, cw, ch);
        ctx.strokeStyle = 'rgba(235,242,247,0.72)';
        ctx.fillStyle = 'rgba(235,242,247,0.76)';
        ctx.lineWidth = 3;
        ctx.save();
        ctx.translate(cw * 0.23, ch * 0.65);
        ctx.rotate(-Math.PI / 2);
        ctx.font = 'bold 40px sans-serif';
        ctx.fillText('OPEN', 0, 0);
        ctx.restore();
        const maxMl = profile.volumeMl;
        ctx.font = 'bold 18px sans-serif';
        for (let v = 10; v <= maxMl; v += 10) {
          const py = ch * (0.86 - (v / maxMl) * 0.66);
          ctx.beginPath();
          ctx.moveTo(cw * 0.46, py);
          ctx.lineTo(cw * 0.66, py);
          ctx.stroke();
          ctx.fillText(String(v), cw * 0.7, py + 6);
        }
      });
      const gradPlane = new T.Mesh(
        trackGeo(new T.PlaneGeometry(bd * 0.9, h * 0.88)),
        trackMat(new T.MeshBasicMaterial({ map: gradTex, transparent: true })),
      );
      gradPlane.rotation.y = Math.PI / 2;
      gradPlane.rotation.z = 0.02;
      gradPlane.position.set((bw + botWallW) / 4 + 0.25, h * 0.48, 0);
      gradPlane.userData.noShadow = true;
      root.add(gradPlane);

      if (profile.withCap) {
        // Butter-yellow wrap-around silicone cap with raised perimeter ridge & single clean central slit
        const capMat = physMat(0xf3e458, { roughness: 0.26, clearcoat: 0.42, transparent: true, opacity: 0.86 });
        const slitMat = stdMat(0xcbb939, { roughness: 0.5 });
        const capGeo = extrudePlate(chamferedRectShape(w + 1.4, d + 1.4, 2.4), 3.2, true);
        const capMesh = new T.Mesh(capGeo, capMat);
        capMesh.rotation.x = -Math.PI / 2;
        capMesh.position.y = h - 1.2;
        capMesh.userData.noShadow = true;
        root.add(capMesh);

        // Raised perimeter collar rim & clean central longitudinal slit line
        const rimShape = chamferedRectShape(w + 1.4, d + 1.4, 2.4);
        rimShape.holes.push(rectHolePath(w - 2.5, d - 2.5, 1.5));
        const capRim = new T.Mesh(extrudePlate(rimShape, 0.9, false), capMat);
        capRim.rotation.x = -Math.PI / 2;
        capRim.position.y = h + 2.0;
        root.add(capRim);

        addBox(root, 0, h + 2.1, 0, 1.1, 0.35, d - 10, slitMat);
      }
      return { group: root, profile, dispose };
    }

    // ==================== 10. CNC ALUMINUM BLOCKS (MDK SERIES) ====================
    if (profile.archetype === 'aluminumBlock') {
      const aluMat = stdMat(0xdce1e6, { roughness: 0.3, metalness: 0.68, useGrain: true });
      const boreMat = stdMat(0x545a61, { roughness: 0.42, metalness: 0.66 });
      const darkHole = stdMat(0x1f2327, { roughness: 0.78, metalness: 0.18 });
      const wells = def.wells || {};

      if (profile.blockVariant === 'epPlusPcr') {
        // MDK 56 & MDK 84: EP tube block + stepped-down PCR terrace with front undercut shelf & subtle CNC alignment lip
        const pcrWells = Object.values(wells).filter((wl) => num(wl.diameter) < 6.5);
        const epWells = Object.values(wells).filter((wl) => num(wl.diameter) >= 6.5);
        const pcrMaxX = Math.max(...pcrWells.map((wl) => num(wl.x)));
        const pcrMinX = Math.min(...pcrWells.map((wl) => num(wl.x)));
        const epMaxX = Math.max(...epWells.map((wl) => num(wl.x)));
        const epMinX = Math.min(...epWells.map((wl) => num(wl.x)));
        const pcrOnLeft = pcrMinX < epMinX;
        const splitX = pcrOnLeft
          ? (pcrMaxX + epMinX) / 2 - w / 2 - 2.0
          : (epMaxX + pcrMinX) / 2 - w / 2 + 1.5;

        const epW = pcrOnLeft ? w / 2 - splitX : splitX + w / 2;
        const pcrW = w - epW;
        const epCenterX = pcrOnLeft ? splitX + epW / 2 : -w / 2 + epW / 2;
        const pcrCenterX = pcrOnLeft ? -w / 2 + pcrW / 2 : splitX + pcrW / 2;
        const blockTopH = h - 7.5; // Main EP slab top; fins protrude +7.5 to reach h
        const pcrH = blockTopH - 7.5; // PCR terrace sits cleanly stepped down (~7.5mm) matching photos #15/#16
        const boreSlice = 14;

        // Solid lower aluminum blocks + dark bore backing
        addBox(root, epCenterX, (blockTopH - boreSlice) / 2, 0, epW, blockTopH - boreSlice, d, aluMat);
        addBox(root, epCenterX, blockTopH - boreSlice + 0.5, 0, epW - 4, 1.0, d - 4, darkHole);
        // PCR lower stepped block with signature front/back horizontal undercut recess
        const pcrLowerBaseH = pcrH - 15.0;
        addBox(root, pcrCenterX, pcrLowerBaseH / 2, 0, pcrW, pcrLowerBaseH, d, aluMat);
        addBox(root, pcrCenterX, pcrLowerBaseH + 3.0, 0, pcrW - 3.5, 6.0, d - 9.0, aluMat);
        addBox(root, pcrCenterX, pcrH - boreSlice + 0.5, 0, pcrW - 6, 1.0, d - 6, darkHole);

        // Perforated EP top slab
        const epSheet = chamferedRectShape(epW, d, 2.0);
        for (const wl of epWells) {
          const [wx, wz] = wellXZ(wl);
          const p = new T.Path();
          p.absarc(wx - epCenterX, -wz, num(wl.diameter, 9) / 2, 0, Math.PI * 2, true);
          epSheet.holes.push(p);
        }
        const epTopMesh = new T.Mesh(extrudePlate(epSheet, boreSlice, false), aluMat);
        epTopMesh.rotation.x = -Math.PI / 2;
        epTopMesh.position.set(epCenterX, blockTopH - boreSlice, 0);
        root.add(epTopMesh);

        // Perforated PCR top slab overhanging the undercut recess
        const pcrSheet = chamferedRectShape(pcrW, d - 1.2, 2.0);
        for (const wl of pcrWells) {
          const [wx, wz] = wellXZ(wl);
          const p = new T.Path();
          p.absarc(wx - pcrCenterX, -wz, num(wl.diameter, 5.27) / 2, 0, Math.PI * 2, true);
          pcrSheet.holes.push(p);
        }
        const pcrTopMesh = new T.Mesh(extrudePlate(pcrSheet, boreSlice - 2, false), aluMat);
        pcrTopMesh.rotation.x = -Math.PI / 2;
        pcrTopMesh.position.set(pcrCenterX, pcrH - (boreSlice - 2), 0);
        root.add(pcrTopMesh);

        // Subtle low CNC alignment lip (~1.6mm) around PCR bay (matching #15 [3/3] & #16 [3/3], not tall boxy walls)
        const rimH = 1.6;
        addBox(root, pcrCenterX, pcrH + rimH / 2, d / 2 - 1.4, pcrW - 1.2, rimH, 1.8, aluMat);
        addBox(root, pcrCenterX, pcrH + rimH / 2, -d / 2 + 1.4, pcrW - 1.2, rimH, 1.8, aluMat);
        addBox(root, pcrOnLeft ? -w / 2 + 1.4 : w / 2 - 1.4, pcrH + rimH / 2, 0, 1.8, rimH, d - 2.4, aluMat);

        // Chamfered bores + bowtie center relief pocket in PCR grid
        for (const wl of epWells) {
          const [wx, wz] = wellXZ(wl);
          const r = num(wl.diameter, 9) / 2;
          addRod(root, wx, blockTopH + 0.05, wz, r + 0.55, r, 0.5, boreMat, 16);
        }
        for (const wl of pcrWells) {
          const [wx, wz] = wellXZ(wl);
          const r = num(wl.diameter, 5.27) / 2;
          addRod(root, wx, pcrH + 0.05, wz, r + 0.4, r, 0.45, boreMat, 14);
        }
        const pcrMidX = pcrWells.reduce((acc, wl) => acc + num(wl.x), 0) / pcrWells.length - w / 2;
        const pcrMidZ = d / 2 - pcrWells.reduce((acc, wl) => acc + num(wl.y), 0) / pcrWells.length;
        addBox(root, pcrMidX, pcrH + 0.12, pcrMidZ, 5.5, 0.4, 2.4, darkHole);
        addBox(root, pcrMidX, pcrH + 0.12, pcrMidZ, 2.4, 0.4, 5.5, darkHole);

        // Front-to-back twin-flange U-channel cap-holder rails centered in gap on left side of each EP column
        const epXs = Array.from(new Set(epWells.map((wl) => Number((num(wl.x) - w / 2).toFixed(1))))).sort((a, b) => a - b);
        const epZs = Array.from(new Set(epWells.map((wl) => Number((d / 2 - num(wl.y)).toFixed(1))))).sort((a, b) => a - b);
        for (const cx of epXs) {
          const railX = Math.max(-w / 2 + 2.4, cx - 9.4);
          for (const cz of epZs) {
            for (const dz of [-4.4, 4.4]) {
              addBox(root, railX, blockTopH + 3.4, cz + dz, 3.4, 6.8, 2.2, aluMat);
            }
            addBox(root, railX, blockTopH + 1.8, cz, 3.4, 3.6, 6.4, aluMat);
          }
        }
        // Center lift screw hole in EP section
        if (epXs.length >= 2) {
          addRod(root, (epXs[0] + epXs[1]) / 2, blockTopH + 0.08, 0, 2.2, 2.2, 0.5, darkHole, 14);
        }
        return { group: root, profile, dispose };
      }

      if (profile.blockVariant === 'epPlus2x50ml') {
        // MDK 26: Left 24 EP bores (with continuous Z-rails on left of each col) + Right 2 deep 50mL rectangular slots
        const slabH = h - 7.5; // Flat top across both EP & 50mL sections; fins protrude +7.5mm
        const epWells = Object.values(wells).filter((wl) => wl.shape !== 'rectangular');
        const rectWells = Object.values(wells).filter((wl) => wl.shape === 'rectangular');

        const sheet = chamferedRectShape(w, d, 2.0);
        for (const wl of Object.values(wells)) {
          const [wx, wz] = wellXZ(wl);
          if (wl.shape === 'rectangular') {
            const hwW = num(wl.xDimension, 16.4) / 2, hdW = num(wl.yDimension, 76.8) / 2;
            const p = new T.Path();
            p.moveTo(wx - hwW, -wz - hdW);
            p.lineTo(wx + hwW, -wz - hdW);
            p.lineTo(wx + hwW, -wz + hdW);
            p.lineTo(wx - hwW, -wz + hdW);
            p.closePath();
            sheet.holes.push(p);
          } else {
            const p = new T.Path();
            p.absarc(wx, -wz, num(wl.diameter, 9) / 2, 0, Math.PI * 2, true);
            sheet.holes.push(p);
          }
        }
        addBox(root, 0, 3.5, 0, w - 0.4, 7.0, d - 0.4, aluMat);
        addBox(root, 0, 7.2, 0, w - 6, 1.0, d - 6, darkHole);
        const topMesh = new T.Mesh(extrudePlate(sheet, slabH - 7.0, false), aluMat);
        topMesh.rotation.x = -Math.PI / 2;
        topMesh.position.y = 7.0;
        root.add(topMesh);

        for (const wl of epWells) {
          const [wx, wz] = wellXZ(wl);
          const r = num(wl.diameter, 9) / 2;
          addRod(root, wx, slabH + 0.05, wz, r + 0.55, r, 0.5, boreMat, 16);
        }
        // Small semicircular alignment notches at front/back edges of 50mL slots
        for (const wl of rectWells) {
          const [wx, wz] = wellXZ(wl);
          const hdW = num(wl.yDimension, 76.8) / 2;
          for (const sz of [-1, 1]) {
            addRod(root, wx, slabH + 0.05, wz + sz * (hdW + 0.2), 1.4, 1.4, 0.5, boreMat, 12);
          }
        }
        // 4 columns of twin-flange cap-holder rails centered cleanly in gap on left side of each EP column
        const epXs = Array.from(new Set(epWells.map((wl) => Number((num(wl.x) - w / 2).toFixed(1))))).sort((a, b) => a - b);
        const epZs = Array.from(new Set(epWells.map((wl) => Number((d / 2 - num(wl.y)).toFixed(1))))).sort((a, b) => a - b);
        for (const cx of epXs) {
          const railX = Math.max(-w / 2 + 2.4, cx - 9.2);
          for (const cz of epZs) {
            for (const dz of [-4.2, 4.2]) {
              addBox(root, railX, slabH + 3.7, cz + dz, 3.2, 7.4, 2.2, aluMat);
            }
            addBox(root, railX, slabH + 1.8, cz, 3.2, 3.6, 6.2, aluMat);
          }
        }
        return { group: root, profile, dispose };
      }

      // 24-well Aluminum Blocks (#10, #11, #12, #13, #18)
      const isFlat = profile.blockVariant === 'flat24';
      const is5ml = profile.blockVariant === 'cradle5ml24';
      const finH = isFlat ? 0 : is5ml ? 11.5 : 8.5;
      const slabH = h - finH;
      const topSheet = chamferedRectShape(w, d, 2.0);
      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        const p = new T.Path();
        p.absarc(wx, -wz, num(wl.diameter, 9.2) / 2, 0, Math.PI * 2, true);
        topSheet.holes.push(p);
      }
      addBox(root, 0, 5.0, 0, w - 0.4, 10.0, d - 0.4, aluMat);
      addBox(root, 0, Math.max(10.5, slabH - 34), 0, w - 6, 1.0, d - 6, darkHole);
      const topMesh = new T.Mesh(extrudePlate(topSheet, slabH - 10.0, isFlat), aluMat);
      topMesh.rotation.x = -Math.PI / 2;
      topMesh.position.y = 10.0;
      root.add(topMesh);

      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        const r = num(wl.diameter, 9.2) / 2;
        addRod(root, wx, slabH + 0.05, wz, r + 0.75, r, 0.55, boreMat, 18);
      }

      const xs = Array.from(new Set(Object.values(wells).map((wl) => Number((num(wl.x) - w / 2).toFixed(1))))).sort((a, b) => a - b);
      const zs = Array.from(new Set(Object.values(wells).map((wl) => Number((d / 2 - num(wl.y)).toFixed(1))))).sort((a, b) => a - b);

      if (isFlat) {
        // #13 & #18: Completely flat top, center lift hole, 6 recessed circular edge holes on front bottom wall
        addRod(root, 0, slabH + 0.06, 0, 2.8, 2.8, 0.6, darkHole, 14);
        for (let i = 0; i < 6; i++) {
          const hx = -w * 0.37 + i * ((w * 0.74) / 5);
          const hHole = addRod(root, hx, 4.5, d / 2 + 0.05, 1.9, 1.9, 0.5, darkHole, 12);
          hHole.rotation.x = Math.PI / 2;
        }
      } else if (is5ml) {
        // #12: 4 rows of sculpted CNC beveled pentagon-peak cradle walls cleanly centered between rows (cz - 10.2)
        const midXs = [-w / 2 + 4.0];
        for (let i = 0; i < xs.length - 1; i++) midXs.push((xs[i] + xs[i + 1]) / 2);
        midXs.push(w / 2 - 4.0);
        for (const cz of zs) {
          const wallZ = Math.max(-d / 2 + 2.6, cz - 10.2);
          for (let i = 0; i < midXs.length; i++) {
            const isEdge = i === 0 || i === midXs.length - 1;
            const bW = isEdge ? 4.4 : 7.4;
            const roofProfile = new T.Shape();
            const hwB = bW / 2;
            roofProfile.moveTo(-hwB, 0);
            roofProfile.lineTo(hwB, 0);
            roofProfile.lineTo(hwB, finH * 0.6);
            roofProfile.lineTo(hwB * 0.46, finH);
            roofProfile.lineTo(-hwB * 0.46, finH);
            roofProfile.lineTo(-hwB, finH * 0.6);
            roofProfile.closePath();
            const cradleMesh = new T.Mesh(extrudePlate(roofProfile, 3.6, false), aluMat);
            cradleMesh.position.set(midXs[i], slabH, wallZ - 1.8);
            root.add(cradleMesh);
          }
          // Continuous lower CNC spine with smooth concave cap cradles behind each 5mL well
          const spineShape = new T.Shape();
          spineShape.moveTo(-w / 2 + 2.0, 0);
          spineShape.lineTo(w / 2 - 2.0, 0);
          spineShape.lineTo(w / 2 - 2.0, finH * 0.62);
          for (let i = xs.length - 1; i >= 0; i--) {
            const cx = xs[i];
            spineShape.lineTo(cx + 6.4, finH * 0.62);
            spineShape.absarc(cx, finH * 0.85, 6.4, -0.36, Math.PI + 0.36, true);
            spineShape.lineTo(cx - 6.4, finH * 0.62);
          }
          spineShape.lineTo(-w / 2 + 2.0, finH * 0.62);
          spineShape.closePath();
          const spineMesh = new T.Mesh(extrudePlate(spineShape, 2.2, false), aluMat);
          spineMesh.position.set(0, slabH, wallZ - 1.1);
          root.add(spineMesh);
        }
      } else {
        // #10 & #11: True CNC-extruded continuous scalloped cap-holder rails behind each row of 6 EP wells
        const railShape = new T.Shape();
        const xLeft = -w / 2 + 1.0, xRight = w / 2 - 1.0;
        const valleyR = 6.2;
        railShape.moveTo(xLeft, 0);
        railShape.lineTo(xRight, 0);
        railShape.lineTo(xRight, finH * 0.82);
        railShape.lineTo(xRight - 1.6, finH);
        for (let i = xs.length - 1; i >= 0; i--) {
          const cx = xs[i];
          const rightPeak = Math.min(xRight - 1.6, cx + valleyR + 2.0);
          const leftPeak = Math.max(xLeft + 1.6, cx - valleyR - 2.0);
          railShape.lineTo(rightPeak, finH);
          railShape.lineTo(cx + valleyR, finH * 0.72);
          railShape.quadraticCurveTo(cx, finH * 0.14, cx - valleyR, finH * 0.72);
          railShape.lineTo(leftPeak, finH);
        }
        railShape.lineTo(xLeft + 1.6, finH);
        railShape.lineTo(xLeft, finH * 0.82);
        railShape.closePath();
        const railGeo = extrudePlate(railShape, 3.6, false);

        for (const cz of zs) {
          const wallZ = Math.max(-d / 2 + 2.4, cz - 9.8);
          const railMesh = new T.Mesh(railGeo, aluMat);
          railMesh.position.set(0, slabH, wallZ - 1.8);
          root.add(railMesh);
        }
      }
      return { group: root, profile, dispose };
    }

    // ==================== 11. SPECIALIZED ADAPTERS & LIDS (ALL 17 ITEMS) ====================
    const ln = profile.loadName;
    const blackAlu = stdMat(0x282b30, { roughness: 0.38, metalness: 0.58, useGrain: true });
    const darkAlu = stdMat(0x454a50, { roughness: 0.36, metalness: 0.62, useGrain: true });
    const multiTubeAlu = stdMat(0x5c636a, { roughness: 0.36, metalness: 0.6, useGrain: true });
    const slateBlueAlu = stdMat(0x7580aa, { roughness: 0.34, metalness: 0.54, useGrain: true });
    const slateBaseAlu = stdMat(0x525864, { roughness: 0.38, metalness: 0.6, useGrain: true });
    const gunmetalAlu = stdMat(0x6e757c, { roughness: 0.34, metalness: 0.64, useGrain: true });
    const darkTitaniumAlu = stdMat(0x4e545c, { roughness: 0.34, metalness: 0.66, useGrain: true });
    const satinGreyAlu = stdMat(0xb8bec4, { roughness: 0.34, metalness: 0.54, useGrain: true });
    const silverAlu = stdMat(0xe2e6eb, { roughness: 0.24, metalness: 0.7, useGrain: true });
    const chrome = stdMat(0xf2f6fa, { roughness: 0.14, metalness: 0.9 });
    const darkHole = stdMat(0x16191c, { roughness: 0.8, metalness: 0.15 });

    // A) Costar clear lids (6-well / 96-well) with 2 left chamfered corners & high-contrast condensation rings
    if (/costar_cell_culture_plate_lid/i.test(ln)) {
      const clearMat = makeClearPSMat(0.36);
      const ringMat = physMat(0xd4e6f2, { roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.72 });
      const cuts = { tl: 4.5, bl: 4.5 };
      const topGeo = extrudePlate(chamferedRectShape(w, d, 2.2, cuts), 1.4, false);
      const topMesh = new T.Mesh(topGeo, clearMat);
      topMesh.rotation.x = -Math.PI / 2;
      topMesh.position.y = h - 1.4;
      topMesh.userData.noShadow = true;
      root.add(topMesh);
      addSoftEdges(root, topGeo, 0, h - 1.4, 0, -Math.PI / 2, 0xacc3d4, 0.5);

      const skirtRingShape = chamferedRectShape(w, d, 2.2, cuts);
      skirtRingShape.holes.push(rectHolePath(w - 2.8, d - 2.8, 1.4, 0, 0, cuts));
      const skirtGeo = extrudePlate(skirtRingShape, h - 1.4, false);
      const skirtMesh = new T.Mesh(skirtGeo, clearMat);
      skirtMesh.rotation.x = -Math.PI / 2;
      skirtMesh.position.y = 0.1;
      skirtMesh.userData.noShadow = true;
      root.add(skirtMesh);
      addSoftEdges(root, skirtGeo, 0, 0.1, 0, -Math.PI / 2, 0xacc3d4, 0.44);

      // Stepped inner perimeter shoulder ribs
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(root, sx * (w / 2 - 4), h - 2.6, sz * (d / 2 - 4), 5, 2.4, 5, clearMat, true);
        }
      }

      const is6 = /lid_6_well/i.test(ln);
      const ringGeo = trackGeo(new T.TorusGeometry(is6 ? 17.3 : 3.4, is6 ? 0.65 : 0.3, isCompact ? 4 : 8, is6 ? (isCompact ? 18 : 32) : (isCompact ? 10 : 16)));
      ringGeo.rotateX(Math.PI / 2);
      const rows = is6 ? 2 : 8, cols = is6 ? 3 : 12;
      const inst = new T.InstancedMesh(ringGeo, ringMat, rows * cols);
      inst.userData.noShadow = true;
      const m = new T.Matrix4();
      let idx = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = (is6 ? 24.76 + c * 39.12 : 14.38 + c * 9) - w / 2;
          const z = d / 2 - (is6 ? 23.16 + r * 39.12 : 11.24 + r * 9);
          m.makeTranslation(x, h - 1.65, z);
          inst.setMatrixAt(idx++, m);
        }
      }
      root.add(inst);
      return { group: root, profile, dispose };
    }

    // B) MDK PCR Plate Adapter (General) - #17
    if (/mdk_pcrplate_plateadapter_general/i.test(ln)) {
      const topH = h - 3.0; // Base + deck up to topH, plus raised wavy ridges up to h
      const baseH = 26.5;
      // Hollow lower tunnel base (huge pass-through opening along X matching photo [2/3])
      addBox(root, 0, 2.0, 0, w, 4.0, d, silverAlu);
      for (const sz of [-1, 1]) {
        // Front & back solid walls around tunnel + inlaid silver nameplate framed by hairline seam
        addBox(root, 0, baseH / 2, sz * (d / 2 - 9.0), w, baseH, 18.0, silverAlu);
        addBox(root, 0, baseH * 0.46, sz * (d / 2 + 0.08), w * 0.62, baseH * 0.65, 0.3, darkHole);
        addBox(root, 0, baseH * 0.46, sz * (d / 2 + 0.16), w * 0.60, baseH * 0.61, 0.3, silverAlu);
      }
      // Tunnel end frame top rail & 2 inner bottom screw holes at ends
      for (const sx of [-1, 1]) {
        addBox(root, sx * (w / 2 - 5), baseH - 2.5, 0, 10, 5.0, d, silverAlu);
        for (const sz of [-16, 16]) {
          addRod(root, sx * (w / 2 - 12), 4.1, sz, 1.5, 1.5, 0.4, darkHole, 12);
        }
      }
      // Subtle seam line between lower base & stepped shoulder
      addBox(root, 0, baseH + 0.4, 0, w - 0.5, 0.8, d - 0.5, darkHole);
      addBox(root, 0, baseH + 3.4, 0, w, 5.2, d, silverAlu);

      // Upper 96-well stepped platform + perforated chamfered bores
      const blkW = w - 8.5, blkD = d - 8.5;
      const upperDeckH = topH - (baseH + 6.0);
      addBox(root, 0, baseH + 6.5, 0, blkW - 4, 1.0, blkD - 4, darkHole);
      const deckSheet = chamferedRectShape(blkW, blkD, 2.2);
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 12; c++) {
          const p = new T.Path();
          p.absarc(14.38 + c * 9 - w / 2, -(d / 2 - (74.24 - r * 9)), 2.85, 0, Math.PI * 2, true);
          deckSheet.holes.push(p);
        }
      }
      const deckMesh = new T.Mesh(extrudePlate(deckSheet, upperDeckH, false), silverAlu);
      deckMesh.rotation.x = -Math.PI / 2;
      deckMesh.position.y = baseH + 6.0;
      root.add(deckMesh);

      // 96 chamfered silver bore collars catching crisp CNC highlights (matching #17 [3/3])
      const chamferGeo = trackGeo(new T.CylinderGeometry(3.25, 2.85, 0.5, isCompact ? 10 : 16, 1, true));
      const instChamfers = new T.InstancedMesh(chamferGeo, chrome, 96);
      const m17 = new T.Matrix4();
      let idx17 = 0;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 12; c++) {
          m17.makeTranslation(14.38 + c * 9 - w / 2, topH + 0.05, d / 2 - (74.24 - r * 9));
          instChamfers.setMatrixAt(idx17++, m17);
        }
      }
      root.add(instChamfers);

      // 3 external vertical stiffening ribs on BOTH long walls and BOTH short walls
      for (const sz of [-1, 1]) {
        for (const rx of [-45, 0, 45]) {
          addBox(root, rx, baseH + 6.0 + upperDeckH / 2, sz * (blkD / 2 + 1.0), 2.2, upperDeckH, 2.2, silverAlu);
        }
      }
      for (const sx of [-1, 1]) {
        for (const rz of [-24, 0, 24]) {
          addBox(root, sx * (blkW / 2 + 1.0), baseH + 6.0 + upperDeckH / 2, rz, 2.2, upperDeckH, 2.2, silverAlu);
        }
      }
      // 3 raised wavy/scalloped vertical front-to-back divider ridges on top surface (photo [3/3])
      for (const ridgeX of [18.88 - w / 2, 63.88 - w / 2, 108.88 - w / 2]) {
        addBox(root, ridgeX, topH + 1.2, 0, 1.5, 2.4, blkD - 8, silverAlu);
      }
      // 4 interstitial pin holes
      for (const px of [36.88 - w / 2, 90.88 - w / 2]) {
        for (const pz of [d / 2 - 51.74, d / 2 - 33.74]) {
          addRod(root, px, topH + 0.08, pz, 1.2, 1.2, 0.4, darkHole, 12);
        }
      }
      return { group: root, profile, dispose };
    }

    // C) Multi-segment gunmetal tube adapters (#31 36-well I & #46 32-well H)
    if (/36_well_24_4_8_adapter|multi_tube_adapter_32_well/i.test(ln)) {
      const wells = def.wells || {};
      const is36 = /36_well/i.test(ln);
      const topH = h - 7.5;
      const bodyMat = multiTubeAlu;
      const boreRimMat = stdMat(0x3a3f45, { roughness: 0.42, metalness: 0.62 });
      const cuts = is36 ? { tr: 4.0 } : {};
      const sheet = chamferedRectShape(w, d, 2.8, cuts);
      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        const r = num(wl.diameter, 11) / 2;
        const p = new T.Path();
        p.absarc(wx, -wz, r, 0, Math.PI * 2, true);
        sheet.holes.push(p);
      }
      addBox(root, 0, 4.0, 0, w - 2, 8.0, d - 2, bodyMat);
      addBox(root, 0, topH - 12.0, 0, w - 8, 1.2, d - 8, darkHole);
      const blkMesh = new T.Mesh(extrudePlate(sheet, topH - 8.0, false), bodyMat);
      blkMesh.rotation.x = -Math.PI / 2;
      blkMesh.position.y = 8.0;
      root.add(blkMesh);

      for (const wl of Object.values(wells)) {
        const [wx, wz] = wellXZ(wl);
        const r = num(wl.diameter, 11) / 2;
        addRod(root, wx, topH + 0.05, wz, r + 0.5, r, 0.45, boreRimMat, 16);
      }

      if (is36) {
        // #31 (Adapter I): 24 monolithic CNC twin-blade pinch-slot holders in the wider Z-gap behind (-Z) each of the 24 EP wells (matching photo #31)
        const epWells = Object.values(wells).filter((wl) => Math.abs(num(wl.diameter) - 11.14) < 0.5);
        for (const wl of epWells) {
          const [wx, wz] = wellXZ(wl);
          const finZ = Math.max(-d / 2 + 2.8, wz - 9.2);
          for (const dz of [-1.65, 1.65]) {
            addBox(root, wx, topH + 3.5, finZ + dz, 6.4, 7.0, 1.5, bodyMat);
          }
        }
      } else {
        // #46 (Adapter H): 32 monolithic CNC twin-blade pinch-slot holders behind (-Z) EVERY well
        for (const wl of Object.values(wells)) {
          const [wx, wz] = wellXZ(wl);
          const finZ = Math.max(-d / 2 + 2.8, wz - 9.4);
          for (const dz of [-1.7, 1.7]) {
            addBox(root, wx, topH + 3.6, finZ + dz, 6.8, 7.2, 1.5, bodyMat);
          }
        }
      }

      const tex = makeDeckCanvasTexture(w, topH, (ctx, cw, ch) => {
        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = 'rgba(20,23,27,0.82)';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(is36 ? '多区域适配器 I' : '多区域适配器 H', cw * 0.56, ch * 0.44);
        ctx.font = '20px sans-serif';
        ctx.fillText(is36 ? 'Multi-segment Adapter I' : 'Multi-segment Adapter H', cw * 0.56, ch * 0.7);
      });
      const labelPlane = new T.Mesh(trackGeo(new T.PlaneGeometry(w * 0.85, topH * 0.65)), trackMat(new T.MeshBasicMaterial({ map: tex, transparent: true })));
      labelPlane.position.set(0, topH * 0.46, d / 2 + 0.12);
      labelPlane.userData.noShadow = true;
      root.add(labelPlane);
      return { group: root, profile, dispose };
    }

    // D) 5-Well Single-Reservoir Cradle Adapter C (#33)
    if (/5_well_reservoir_adapter_c/i.test(ln)) {
      const baseH = 9.8;
      const baseMesh = new T.Mesh(extrudePlate(chamferedRectShape(w, d, 3.0), baseH, true), gunmetalAlu);
      baseMesh.rotation.x = -Math.PI / 2;
      baseMesh.position.y = 0.2;
      root.add(baseMesh);
      for (const sx of [-1, 1]) addRod(root, sx * 25, baseH + 0.2, 0, 3.2, 3.2, 0.5, darkHole, 14);

      const floorTex = makeDeckCanvasTexture(w, d, (ctx, cw, ch) => {
        ctx.clearRect(0, 0, cw, ch);
        ctx.fillStyle = 'rgba(20,22,25,0.68)';
        ctx.textAlign = 'center';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText('单孔槽适配器 C', cw / 2, ch * 0.36);
        ctx.font = '18px sans-serif';
        ctx.fillText('Single-well Reservoir Adapter C', cw / 2, ch * 0.64);
      });
      const floorPlane = new T.Mesh(trackGeo(new T.PlaneGeometry(w * 0.85, d * 0.55)), trackMat(new T.MeshBasicMaterial({ map: floorTex, transparent: true })));
      floorPlane.rotation.x = -Math.PI / 2;
      floorPlane.position.y = baseH + 0.28;
      floorPlane.userData.noShadow = true;
      root.add(floorPlane);

      const wells = Object.values(def.wells || {});
      const xs = wells.map((wl) => num(wl.x) - w / 2).sort((a, b) => a - b);
      const wallXs = [];
      for (let i = 0; i < xs.length - 1; i++) wallXs.push((xs[i] + xs[i + 1]) / 2);
      const pillarH = h - baseH;

      // 4 inner T-shaped dividers + 2 outer L-end walls along front & back rails
      for (const sz of [-1, 1]) {
        const railZ = sz * (d / 2 - 7);
        for (const tx of wallXs) {
          addBox(root, tx, baseH + pillarH / 2, railZ, 5.2, pillarH, 13.5, gunmetalAlu);
          addBox(root, tx, baseH + pillarH / 2, sz * (d / 2 - 2.2), 11.5, pillarH, 4.4, gunmetalAlu);
        }
        for (const sx of [-1, 1]) {
          const ex = sx * (w / 2 - 2.4);
          addBox(root, ex, baseH + pillarH / 2, railZ, 4.8, pillarH, 13.5, gunmetalAlu);
          addBox(root, ex - sx * 3.5, baseH + pillarH / 2, sz * (d / 2 - 2.2), 10.5, pillarH, 4.4, gunmetalAlu);
        }
        // Horizontal stainless steel rod passing across front clamp blocks
        if (sz > 0) {
          const guideRod = addRod(root, 0, h - 10.5, railZ + 2.5, 0.75, 0.75, w - 8, chrome, 10);
          guideRod.rotation.z = Math.PI / 2;
        }
      }
      // 5 silver rollers on back (-Z) + 5 brushed silver spring clamp blocks with screws on front (+Z)
      for (const cx of xs) {
        const roller = addRod(root, cx, h - 8.5, -d / 2 + 8.5, 3.3, 3.3, 16, chrome, 16);
        roller.rotation.z = Math.PI / 2;
        addBox(root, cx, h - 12.5, d / 2 - 4.2, 10.5, 11.5, 5.5, silverAlu);
        const screw = addRod(root, cx, h - 12.5, d / 2 - 1.0, 2.2, 2.2, 1.6, darkHole, 12);
        screw.rotation.x = Math.PI / 2;
      }
      return { group: root, profile, dispose };
    }

    // E) Magnetic Adapters (#36 C, #37 Temp Module, #63 OpenPrep C)
    if (/magnetic_adapter|magnetic_module_c_adapter/i.test(ln)) {
      const isLowTemp = /for_temp_module/i.test(ln);
      if (isLowTemp) {
        // #37: Exact notched flat jet-black plate + 96 dual-beveled gleaming chrome ring magnets
        const notchShape = new T.Shape();
        const hw = w / 2, hd = d / 2;
        notchShape.moveTo(-hw + 8, -hd);
        notchShape.lineTo(-22, -hd);
        notchShape.lineTo(-22, -hd + 3.8);
        notchShape.lineTo(22, -hd + 3.8);
        notchShape.lineTo(22, -hd);
        notchShape.lineTo(hw - 8, -hd);
        notchShape.lineTo(hw - 8, -hd + 4.5);
        notchShape.lineTo(hw, -hd + 4.5);
        notchShape.lineTo(hw, hd - 4.5);
        notchShape.lineTo(hw - 8, hd - 4.5);
        notchShape.lineTo(hw - 8, hd);
        notchShape.lineTo(22, hd);
        notchShape.lineTo(22, hd - 3.8);
        notchShape.lineTo(-22, hd - 3.8);
        notchShape.lineTo(-22, hd);
        notchShape.lineTo(-hw + 8, hd);
        notchShape.lineTo(-hw + 8, hd - 4.5);
        notchShape.lineTo(-hw, hd - 4.5);
        notchShape.lineTo(-hw, -hd + 4.5);
        notchShape.lineTo(-hw + 8, -hd + 4.5);
        notchShape.closePath();
        const baseMesh = new T.Mesh(extrudePlate(notchShape, h - 3.6, true), blackAlu);
        baseMesh.rotation.x = -Math.PI / 2;
        baseMesh.position.y = 0.2;
        root.add(baseMesh);
      } else {
        // #36 & #63: Open-pass-through two-tier frame + 4 corner bolt holes + 6 raised beveled alignment walls
        const baseMesh = new T.Mesh(extrudePlate(chamferedRectShape(w - 6, d - 6, 3.0), 11, true), blackAlu);
        baseMesh.rotation.x = -Math.PI / 2;
        baseMesh.position.y = 0.2;
        root.add(baseMesh);
        // Full-width bottom frame over shelf
        const midBase = new T.Mesh(extrudePlate(chamferedRectShape(w, d, 3.0), 6, false), darkAlu);
        midBase.rotation.x = -Math.PI / 2;
        midBase.position.y = 11;
        root.add(midBase);
        // 4 corner structural pillars supporting the open C-channel gripper bay (front-to-back & side pass-through)
        const deckBotY = h - 14.5;
        const pillarH = deckBotY - 17;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            addBox(root, sx * (w / 2 - 9), 17 + pillarH / 2, sz * (d / 2 - 9), 16, pillarH, 16, darkAlu);
          }
        }
        // Upper magnet platform deck
        const deckMesh = new T.Mesh(extrudePlate(chamferedRectShape(w, d, 3.0), 9.5, true), darkAlu);
        deckMesh.rotation.x = -Math.PI / 2;
        deckMesh.position.y = deckBotY;
        root.add(deckMesh);

        // 4 exposed corner countersunk bolt holes + 6 raised perimeter alignment walls
        const deckTop = deckBotY + 9.5;
        const wallH = Math.max(4.5, h - deckTop);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            addRod(root, sx * (w / 2 - 5.5), deckTop + 0.1, sz * (d / 2 - 5.5), 2.4, 2.4, 0.5, darkHole, 14);
          }
        }
        for (const sz of [-1, 1]) {
          addBox(root, -w * 0.22, deckTop + wallH / 2, sz * (d / 2 - 2.6), 34, wallH, 4.8, blackAlu);
          addBox(root, w * 0.22, deckTop + wallH / 2, sz * (d / 2 - 2.6), 34, wallH, 4.8, blackAlu);
        }
        for (const sx of [-1, 1]) {
          addBox(root, sx * (w / 2 - 2.6), deckTop + wallH / 2, 0, 4.8, wallH, 34, blackAlu);
        }
      }

      // 96 gleaming chrome hollow-cylinder ring magnets
      const magTopY = isLowTemp ? h - 3.5 : h - 5.0;
      const magSegs = isCompact ? 10 : 18;
      const cylGeo = trackGeo(new T.CylinderGeometry(3.25, 3.45, 3.4, magSegs, 1, true));
      const rimGeo = trackGeo(new T.TorusGeometry(2.85, 0.55, isCompact ? 4 : 8, magSegs));
      rimGeo.rotateX(Math.PI / 2);
      const holeGeo = trackGeo(new T.CylinderGeometry(2.15, 2.15, 3.5, isCompact ? 8 : 14));
      const instCyls = new T.InstancedMesh(cylGeo, silverAlu, 96);
      const instRims = new T.InstancedMesh(rimGeo, chrome, 96);
      const instHoles = new T.InstancedMesh(holeGeo, darkHole, 96);
      const m = new T.Matrix4();
      let idx = 0;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 12; c++) {
          const x = (c - 5.5) * 9;
          const z = (r - 3.5) * 9;
          m.makeTranslation(x, magTopY + 1.6, z);
          instCyls.setMatrixAt(idx, m);
          m.makeTranslation(x, magTopY + 3.2, z);
          instRims.setMatrixAt(idx, m);
          m.makeTranslation(x, magTopY + 1.5, z);
          instHoles.setMatrixAt(idx++, m);
        }
      }
      root.add(instCyls, instRims, instHoles);
      return { group: root, profile, dispose };
    }

    // F) Deepwell Adapter F (#62): Gunmetal Base + Slate-Blue Anodized Core + 96 U-Cups + Hinged Bezel + Silver Hook Latch + Twin-Knuckle Hinge
    if (/deepwell_plate_adapter_f/i.test(ln)) {
      const baseMesh = new T.Mesh(extrudePlate(chamferedRectShape(w, d, 3.0), 8.5, true), slateBaseAlu);
      baseMesh.rotation.x = -Math.PI / 2;
      baseMesh.position.y = 0.2;
      root.add(baseMesh);

      const coreTop = h - 7.5;
      const coreW = w - 2.4, coreD = d - 2.4;
      addBox(root, 0, 8.7 + (coreTop - 8.7) / 2 - 4, 0, coreW, coreTop - 16.5, coreD, slateBlueAlu);
      addBox(root, 0, coreTop - 7.5, 0, coreW - 4, 1.0, coreD - 4, darkHole);

      const cupDeck = chamferedRectShape(coreW, coreD, 2.2);
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 12; c++) {
          const p = new T.Path();
          p.absarc((c - 5.5) * 9, (r - 3.5) * 9, 3.7, 0, Math.PI * 2, true);
          cupDeck.holes.push(p);
        }
      }
      const deckMesh = new T.Mesh(extrudePlate(cupDeck, 6.5, false), slateBlueAlu);
      deckMesh.rotation.x = -Math.PI / 2;
      deckMesh.position.y = coreTop - 6.5;
      root.add(deckMesh);

      // Stepped corner cutouts at top of slate body
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(root, sx * (coreW / 2 + 0.3), coreTop - 4.5, sz * (coreD / 2 - 5), 1.4, 7.0, 9.0, darkAlu);
        }
      }

      // Overhanging matte-black hinged top retaining bezel
      const bezelShape = chamferedRectShape(w + 3.2, d + 3.2, 3.0);
      bezelShape.holes.push(rectHolePath(w - 11.5, d - 11.5, 2.0));
      const bezelMesh = new T.Mesh(extrudePlate(bezelShape, 5.2, true), blackAlu);
      bezelMesh.rotation.x = -Math.PI / 2;
      bezelMesh.position.y = h - 5.2;
      root.add(bezelMesh);

      // Left spring hook-latch assembly (silver thumb hook gripping top of bezel + vertical slide plate + twin bracket ears)
      addBox(root, -w / 2 - 2.6, h - 14.0, 0, 4.2, 16.0, 12.0, silverAlu);
      addRod(root, -w / 2 - 2.6, h - 18.0, 0, 2.2, 2.2, 15.0, chrome, 12);
      root.children[root.children.length - 1].rotation.x = Math.PI / 2;
      addBox(root, -w / 2 - 3.5, h - 4.0, 0, 3.8, 12.0, 8.0, silverAlu);
      addBox(root, -w / 2 - 0.8, h + 1.8, 0, 7.2, 3.2, 8.0, chrome);

      // Right twin-knuckle stainless barrel hinge + double-screwed pivot mount
      addBox(root, w / 2 + 2.4, h - 12.0, 0, 4.5, 18.0, 14.0, silverAlu);
      const hingePin = addRod(root, w / 2 + 3.2, h - 2.2, 0, 2.1, 2.1, 18.0, chrome, 14);
      hingePin.rotation.x = Math.PI / 2;
      return { group: root, profile, dispose };
    }

    // G) Deepwell Adapter D (#61): Gleaming bright brushed CNC silver base + 7x11 concave scalloped star pillars + perimeter battlement comb
    if (/deepwell_plate_adapter_d/i.test(ln)) {
      addBox(root, 0, 1.0, 0, w, 2.0, d, silverAlu);
      // Raised outer base lips along ends
      for (const sx of [-1, 1]) addBox(root, sx * (w / 2 - 1.2), 2.8, 0, 2.4, 3.6, d, silverAlu);
      for (const sz of [-1, 1]) addBox(root, 0, 2.6, sz * (d / 2 - 1.0), w - 4, 3.2, 2.0, silverAlu);

      const postH = h - 2.0;
      const starGeo = makeConcaveStarPostGeo(4.5, 3.9, postH);
      const instStars = new T.InstancedMesh(starGeo, silverAlu, 11 * 7);
      const m = new T.Matrix4();
      const rotX = new T.Matrix4().makeRotationX(-Math.PI / 2);
      const trans = new T.Matrix4();
      let idx = 0;
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 11; c++) {
          trans.makeTranslation((c - 5) * 9, 2.0, (r - 3) * 9);
          m.multiplyMatrices(trans, rotX);
          instStars.setMatrixAt(idx++, m);
        }
      }
      root.add(instStars);

      // Fluted CNC battlement perimeter teeth between outer wells along both long & short edges
      for (const sz of [-1, 1]) {
        for (let c = -5; c <= 5; c++) {
          addBox(root, c * 9, 2.0 + postH / 2, sz * (4.0 * 9 + 1.8), 2.8, postH, 4.6, silverAlu);
        }
        addBox(root, -6 * 9 - 0.8, 2.0 + postH / 2, sz * (4.0 * 9 + 1.8), 2.4, postH, 4.6, chrome);
        addBox(root, 6 * 9 + 0.8, 2.0 + postH / 2, sz * (4.0 * 9 + 1.8), 2.4, postH, 4.6, chrome);
      }
      for (const sx of [-1, 1]) {
        for (let r = -3; r <= 3; r++) {
          addBox(root, sx * (6.0 * 9 + 1.8), 2.0 + postH / 2, r * 9, 4.6, postH, 2.8, silverAlu);
        }
      }
      return { group: root, profile, dispose };
    }

    // H) PCR Plate Adapters (#38 Adapter F & #64 Adapter E)
    if (/pcr_plate_adapter_e|96_well_pcr_plate_adapter_f/i.test(ln)) {
      const isF = /adapter_f/i.test(ln);
      const baseMat = blackAlu;
      const bodyMat = isF ? silverAlu : blackAlu;
      const wells = def.wells || {};

      // Lower SBS base (for F: bold 13.5mm matte-black base matching #38 [1/1]; for E: 5.6mm flange w/ gripper cutouts)
      const lowerBaseH = isF ? 13.5 : 5.6;
      addBox(root, 0, lowerBaseH / 2, 0, w, lowerBaseH, d, baseMat);
      if (!isF) {
        for (const sz of [-1, 1]) addBox(root, 0, 3.0, sz * (d / 2 - 1.2), 46, 5.8, 2.4, darkHole);
      }

      const blockW = isF ? w - 6 : w - 8;
      const blockD = isF ? d - 6 : d - 8;
      const topH = isF ? h - lowerBaseH - 4.0 : h - lowerBaseH;
      const pocketSlice = Math.min(11, topH);
      const lowerTopH = Math.max(0, topH - pocketSlice);
      if (lowerTopH > 0) addBox(root, 0, lowerBaseH + lowerTopH / 2, 0, blockW, lowerTopH, blockD, bodyMat);
      addBox(root, 0, lowerBaseH + lowerTopH + 0.4, 0, blockW - 5, 0.8, blockD - 5, darkHole);

      const deckSheet = chamferedRectShape(blockW, blockD, 2.0);
      const wellEntries = Object.values(wells);
      if (wellEntries.length) {
        for (const wl of wellEntries) {
          const [wx, wz] = wellXZ(wl);
          const p = new T.Path();
          p.absarc(wx, -wz, isF ? 3.2 : 3.4, 0, Math.PI * 2, true);
          deckSheet.holes.push(p);
        }
      } else {
        for (let r = 0; r < 8; r++) for (let c = 0; c < 12; c++) {
          const p = new T.Path();
          p.absarc((c - 5.5) * 9, (r - 3.5) * 9, 3.2, 0, Math.PI * 2, true);
          deckSheet.holes.push(p);
        }
      }
      const perfMesh = new T.Mesh(extrudePlate(deckSheet, pocketSlice, false), bodyMat);
      perfMesh.rotation.x = -Math.PI / 2;
      perfMesh.position.y = lowerBaseH + lowerTopH;
      root.add(perfMesh);

      if (isF) {
        // #38: Shiny double-rimmed well collars + protruding silver mid-lip + matte-black bezel + detailed hook latch & hinge
        addBox(root, 0, lowerBaseH + 1.5, 0, blockW + 4.4, 3.0, blockD + 4.4, silverAlu);
        const rimGeo = trackGeo(new T.TorusGeometry(3.3, 0.35, isCompact ? 4 : 6, isCompact ? 10 : 16));
        rimGeo.rotateX(Math.PI / 2);
        const instRims = new T.InstancedMesh(rimGeo, chrome, 96);
        const m = new T.Matrix4();
        let idx = 0;
        for (let r = 0; r < 8; r++) for (let c = 0; c < 12; c++) {
          m.makeTranslation((c - 5.5) * 9, lowerBaseH + topH + 0.15, (r - 3.5) * 9);
          instRims.setMatrixAt(idx++, m);
        }
        root.add(instRims);

        const bezel = chamferedRectShape(w, d, 3.0);
        bezel.holes.push(rectHolePath(blockW - 7, blockD - 7, 1.8));
        const bezelMesh = new T.Mesh(extrudePlate(bezel, 5.2, true), blackAlu);
        bezelMesh.rotation.x = -Math.PI / 2;
        bezelMesh.position.y = h - 5.2;
        root.add(bezelMesh);

        // Left barrel hinge + front screw
        const hingeRod = addRod(root, -w / 2 - 1.2, h - 3.5, 0, 2.2, 2.2, 18, chrome, 14);
        hingeRod.rotation.x = Math.PI / 2;
        addBox(root, -w / 2 - 1.0, h - 9.0, 0, 3.6, 8.0, 14.0, darkAlu);

        // Right detailed spring-clasp hook assembly with side U-brackets & screws
        addBox(root, w / 2 + 2.2, h - 14.0, 0, 4.6, 17.0, 15.0, silverAlu);
        addBox(root, w / 2 + 3.4, h - 4.5, 0, 3.8, 12.0, 9.0, chrome);
        addBox(root, w / 2 - 0.5, h + 1.8, 0, 8.0, 3.2, 9.0, chrome);
        for (const sz of [-6.0, 6.0]) {
          addBox(root, w / 2 + 3.2, h - 14.0, sz, 6.2, 9.0, 2.2, chrome);
          const scr = addRod(root, w / 2 + 3.5, h - 14.0, sz + Math.sign(sz) * 1.4, 1.8, 1.8, 1.0, darkHole, 12);
          scr.rotation.x = Math.PI / 2;
        }
      } else {
        // #64: Twin front stainless socket-head screws, side silver spring clip plate, 2 interstitial top datum pin holes (between col 2/3 & 10/11)
        for (const sx of [-28, 28]) {
          const fScr = addRod(root, sx, 8.5, blockD / 2 + 0.1, 1.6, 1.6, 1.0, chrome, 12);
          fScr.rotation.x = Math.PI / 2;
          addRod(root, sx, 8.5, blockD / 2 + 0.65, 0.7, 0.7, 0.4, darkHole, 8).rotation.x = Math.PI / 2;
        }
        addBox(root, blockW / 2 + 0.6, h * 0.48, 0, 1.6, 10, 12, silverAlu);
        addRod(root, blockW / 2 + 1.5, h * 0.48, 0, 1.8, 1.8, 0.8, darkHole, 12).rotation.z = Math.PI / 2;
        for (const sx of [-36, 36]) {
          addRod(root, sx, h + 0.06, 0, 2.0, 2.0, 0.5, darkHole, 12);
        }
      }
      return { group: root, profile, dispose };
    }

    // I) Anti-condensation shell (#44), anti-condensation lid (#45), PCR sealing lid (#47), sealing lid adapter (#67)
    if (/anti_condensation_shell(?!_lid)/i.test(ln)) {
      const shell = chamferedRectShape(w, d, 5.5);
      shell.holes.push(rectHolePath(w - 15, d - 15, 3.0));
      const frame = new T.Mesh(extrudePlate(shell, h - 0.5, true), satinGreyAlu);
      frame.rotation.x = -Math.PI / 2;
      frame.position.y = 0.2;
      root.add(frame);
      for (const sx of [-1, 1]) {
        addRod(root, sx * (w / 2 - 4), h + 2.2, 0, 1.2, 2.2, 4.4, chrome, 14);
        for (const sz of [-24, 24]) {
          const hole = addRod(root, sx * (w / 2 + 0.1), 5.5, sz, 1.6, 1.6, 0.6, darkHole, 12);
          hole.rotation.z = Math.PI / 2;
        }
      }
      for (const sz of [-1, 1]) {
        for (const sx of [-32, 32]) {
          const hole = addRod(root, sx, 5.5, sz * (d / 2 + 0.1), 1.6, 1.6, 0.6, darkHole, 12);
          hole.rotation.x = Math.PI / 2;
        }
      }
      return { group: root, profile, dispose };
    }

    if (/anti_condensation_shell_lid/i.test(ln)) {
      // #45: Milled satin silver-grey lid with true recessed trapezoidal gripper cutout pockets along middle ~62% of long sides
      const hw = w / 2, hd = d / 2, cutX = w * 0.31, cutIn = 6.2;
      const pocketShape = new T.Shape();
      pocketShape.moveTo(-hw + 4, -hd);
      pocketShape.lineTo(-cutX - 4, -hd);
      pocketShape.lineTo(-cutX, -hd + cutIn);
      pocketShape.lineTo(cutX, -hd + cutIn);
      pocketShape.lineTo(cutX + 4, -hd);
      pocketShape.lineTo(hw - 4, -hd);
      pocketShape.quadraticCurveTo(hw, -hd, hw, -hd + 4);
      pocketShape.lineTo(hw, hd - 4);
      pocketShape.quadraticCurveTo(hw, hd, hw - 4, hd);
      pocketShape.lineTo(cutX + 4, hd);
      pocketShape.lineTo(cutX, hd - cutIn);
      pocketShape.lineTo(-cutX, hd - cutIn);
      pocketShape.lineTo(-cutX - 4, hd);
      pocketShape.lineTo(-hw + 4, hd);
      pocketShape.quadraticCurveTo(-hw, hd, -hw, hd - 4);
      pocketShape.lineTo(-hw, -hd + 4);
      pocketShape.quadraticCurveTo(-hw, -hd, -hw + 4, -hd);

      // Lower solid perimeter base (0..h*0.38) + mid recessed pocket layer (h*0.38..h*0.84) + top overhang roof (h*0.84..h)
      const lowerMesh = new T.Mesh(extrudePlate(chamferedRectShape(w, d, 4.0), h * 0.36, true), satinGreyAlu);
      lowerMesh.rotation.x = -Math.PI / 2;
      lowerMesh.position.y = 0.2;
      root.add(lowerMesh);

      const midMesh = new T.Mesh(extrudePlate(pocketShape, h * 0.48, false), satinGreyAlu);
      midMesh.rotation.x = -Math.PI / 2;
      midMesh.position.y = h * 0.36;
      root.add(midMesh);

      const roofMesh = new T.Mesh(extrudePlate(chamferedRectShape(w, d, 4.0), h * 0.16, true), satinGreyAlu);
      roofMesh.rotation.x = -Math.PI / 2;
      roofMesh.position.y = h * 0.84;
      root.add(roofMesh);
      return { group: root, profile, dispose };
    }

    if (/pcr_sealing_lid_automation/i.test(ln)) {
      // #47: Bright brushed stainless stamped sheet-metal lid with oval end slots, corner holes, central bent clips, & angled spring leaves
      const plateThick = 1.0;
      const topY = Math.max(2.2, h - plateThick);
      const clipH = Math.max(1.8, topY - 0.1);
      const sheetShape = chamferedRectShape(w, d, 3.0);
      // 4 oval slots on left/right end ears + 4 circular corner mounting holes
      for (const sx of [-1, 1]) {
        const earX = sx * (w / 2 - 4.8);
        for (const sz of [-18, 18]) {
          sheetShape.holes.push(rectHolePath(3.2, 19.0, 1.4, earX, sz));
        }
        for (const sz of [-1, 1]) {
          const p = new T.Path();
          p.absarc(earX, sz * (d / 2 - 5.0), 1.8, 0, Math.PI * 2, true);
          sheetShape.holes.push(p);
        }
      }
      const plateGeo = extrudePlate(sheetShape, plateThick, false);
      const plateMesh = new T.Mesh(plateGeo, silverAlu);
      plateMesh.rotation.x = -Math.PI / 2;
      plateMesh.position.y = topY;
      root.add(plateMesh);
      addSoftEdges(root, plateGeo, 0, topY, 0, -Math.PI / 2, 0x5c646d, 0.45);

      // Bent-down vertical central retention flanges + angled spring leaf fingers + 4 corner tabs (cleanly grounded at y >= 0.05)
      for (const sz of [-1, 1]) {
        for (const cx of [-21, 21]) {
          addBox(root, cx, topY - clipH / 2 + 0.1, sz * (d / 2 - 0.5), 24, clipH, 1.2, silverAlu);
        }
        for (const lx of [-48, 48]) {
          const leaf = addBox(root, lx, topY - 0.75, sz * (d / 2 - 2.6), 15, 0.9, 4.6, chrome);
          leaf.rotation.x = -sz * 0.34;
        }
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(root, sx * (w / 2 - 0.8), topY - clipH / 2 + 0.1, sz * (d / 2 - 9.0), 1.2, clipH, 5.2, silverAlu);
        }
      }
      return { group: root, profile, dispose };
    }

    if (/sealing_lid_adapter/i.test(ln)) {
      // #67: Dark titanium-gunmetal anodized base + overhanging flat end ears w/ holes + double-stepped slotted fence + 2 diagonally symmetric inner support bosses
      const insetShape = chamferedRectShape(w - 14, d - 12, 3.5);
      const iw = w - 34, id = d - 28;
      insetShape.holes.push(rectHolePath(iw, id, 4.0));
      const baseMesh = new T.Mesh(extrudePlate(insetShape, 13.5, true), darkTitaniumAlu);
      baseMesh.rotation.x = -Math.PI / 2;
      baseMesh.position.y = 0.2;
      root.add(baseMesh);

      // Overhanging flat mid-flange exposing end ears with locator holes
      const midShape = chamferedRectShape(w, d, 5.0);
      midShape.holes.push(rectHolePath(iw, id, 4.0));
      const midMesh = new T.Mesh(extrudePlate(midShape, 4.5, true), darkTitaniumAlu);
      midMesh.rotation.x = -Math.PI / 2;
      midMesh.position.y = 13.7;
      root.add(midMesh);
      for (const sx of [-1, 1]) addRod(root, sx * (w / 2 - 6.0), 18.2, 0, 1.7, 1.7, 0.5, darkHole, 12);

      // Double-stepped upper retaining fence with 4 corner & side gap slits
      const fenceBot = 18.2, fenceH = Math.max(5, h - fenceBot);
      for (const sz of [-1, 1]) {
        for (const segX of [-34, 34]) {
          addBox(root, segX, fenceBot + fenceH / 2, sz * (id / 2 + 2.2), 46, fenceH, 3.8, darkTitaniumAlu);
          addBox(root, segX, fenceBot + fenceH * 0.45, sz * (id / 2 + 6.5), 42, fenceH * 0.9, 2.2, blackAlu);
        }
      }
      for (const sx of [-1, 1]) {
        addBox(root, sx * (iw / 2 + 2.2), fenceBot + fenceH / 2, 0, 3.8, fenceH, id - 8, darkTitaniumAlu);
        addBox(root, sx * (iw / 2 + 6.5), fenceBot + fenceH * 0.45, 0, 2.2, fenceH * 0.9, id - 10, blackAlu);
      }

      // 2 diagonally-symmetric inward-protruding rectangular support bosses inside window (matching photo #67)
      addBox(root, -iw / 2 + 6.5, fenceBot * 0.58, id / 2 - 9.0, 13.0, fenceBot * 0.72, 16.0, darkTitaniumAlu);
      addBox(root, iw / 2 - 6.5, fenceBot * 0.58, -id / 2 + 9.0, 13.0, fenceBot * 0.72, 16.0, darkTitaniumAlu);
      return { group: root, profile, dispose };
    }

    // Fallback (should not trigger for known OpenPrep items)
    addBox(root, 0, h / 2, 0, w, h, d, darkAlu);
    return { group: root, profile, dispose };
    }

    return finalize(buildBody());
  }

  const api = { resolveProfile, build, mergeStaticMeshes };
  if (typeof window !== 'undefined') {
    window.OpenPrepGeomOpt = { mergeStaticMeshes };
  }
  return api;
})();
