// Lightweight offline glTF 2.0 (.glb) override slot registry.
// Allows dropping real CAD/Blender/AI-generated GLB models into assets/models/
// to seamlessly replace procedural fallback parts while preserving exact slot coordinates & animation bindings.
window.OpenPrepModelSlots = (() => {
  const slots = new Map();
  const cache = new Map();

  const COMPONENT_TYPES = {
    5120: Int8Array,
    5121: Uint8Array,
    5122: Int16Array,
    5123: Uint16Array,
    5125: Uint32Array,
    5126: Float32Array,
  };
  const TYPE_COUNTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

  function readAccessor(json, bin, accessorIndex) {
    const acc = json.accessors[accessorIndex];
    const bv = json.bufferViews[acc.bufferView];
    const Ctor = COMPONENT_TYPES[acc.componentType];
    const numComp = TYPE_COUNTS[acc.type];
    if (!Ctor || !numComp) return null;
    const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const elemSize = Ctor.BYTES_PER_ELEMENT;
    const stride = bv.byteStride || numComp * elemSize;
    const total = acc.count * numComp;
    if (stride === numComp * elemSize) {
      return new Ctor(bin, byteOffset, total).slice();
    }
    const out = new Ctor(total);
    const view = new DataView(bin);
    for (let i = 0; i < acc.count; i++) {
      const base = byteOffset + i * stride;
      for (let c = 0; c < numComp; c++) {
        const off = base + c * elemSize;
        if (acc.componentType === 5126) out[i * numComp + c] = view.getFloat32(off, true);
        else if (acc.componentType === 5123) out[i * numComp + c] = view.getUint16(off, true);
        else if (acc.componentType === 5125) out[i * numComp + c] = view.getUint32(off, true);
        else if (acc.componentType === 5121) out[i * numComp + c] = view.getUint8(off);
        else if (acc.componentType === 5122) out[i * numComp + c] = view.getInt16(off, true);
        else if (acc.componentType === 5120) out[i * numComp + c] = view.getInt8(off);
      }
    }
    return out;
  }

  async function decodeGlbImage(json, bin, binOffset, sourceIndex, maxTextureSize = 0) {
    const imgDef = json.images?.[sourceIndex];
    if (!imgDef || imgDef.bufferView == null) return null;
    const bv = json.bufferViews[imgDef.bufferView];
    const bytes = new Uint8Array(bin, binOffset + (bv.byteOffset || 0), bv.byteLength);
    const blob = new Blob([bytes], { type: imgDef.mimeType || 'image/png' });
    if (typeof createImageBitmap === 'function') {
      try {
        let bmp = await createImageBitmap(blob, { imageOrientation: 'none', premultiplyAlpha: 'none' });
        if (maxTextureSize > 0 && Math.max(bmp.width, bmp.height) > maxTextureSize) {
          const scale = maxTextureSize / Math.max(bmp.width, bmp.height);
          const rw = Math.max(1, Math.round(bmp.width * scale));
          const rh = Math.max(1, Math.round(bmp.height * scale));
          const resized = await createImageBitmap(bmp, {
            resizeWidth: rw,
            resizeHeight: rh,
            resizeQuality: 'high',
          });
          bmp.close?.();
          bmp = resized;
        }
        return bmp;
      } catch {
        // Fallback to HTMLImageElement below
      }
    }
    const url = URL.createObjectURL(blob);
    try {
      return await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function makeTextureFromDecoded(T, json, decodedImages, texInfo, isSRGB) {
    if (!texInfo || texInfo.index == null) return null;
    const texDef = json.textures?.[texInfo.index];
    if (!texDef || texDef.source == null) return null;
    const img = decodedImages.get(texDef.source);
    if (!img) return null;
    const texture = new T.Texture(img);
    texture.flipY = false;
    texture.colorSpace = isSRGB ? T.SRGBColorSpace : T.NoColorSpace;
    texture.wrapS = T.RepeatWrapping;
    texture.wrapT = T.RepeatWrapping;
    const xform = texInfo.extensions?.KHR_texture_transform;
    if (xform) {
      if (xform.offset) texture.offset.set(xform.offset[0] || 0, xform.offset[1] || 0);
      if (xform.scale) texture.repeat.set(xform.scale[0] ?? 1, xform.scale[1] ?? 1);
      if (xform.rotation) texture.rotation = xform.rotation;
    }
    texture.needsUpdate = true;
    return texture;
  }

  async function parseGlbBuffer(T, buffer, options = {}) {
    if (T.GLTFLoader) {
      return new Promise((resolve, reject) => {
        new T.GLTFLoader().parse(buffer.slice(0), '', (gltf) => resolve(gltf.scene), reject);
      });
    }
    const header = new DataView(buffer, 0, 12);
    const magic = header.getUint32(0, true);
    if (magic !== 0x46546c67) throw new Error('Invalid GLB magic header');
    let offset = 12;
    let json = null;
    let binStart = 0;
    let binLen = 0;
    const dv = new DataView(buffer);
    while (offset < buffer.byteLength) {
      const chunkLen = dv.getUint32(offset, true);
      const chunkType = dv.getUint32(offset + 4, true);
      const start = offset + 8;
      if (chunkType === 0x4e4f534a) {
        const text = new TextDecoder('utf-8').decode(new Uint8Array(buffer, start, chunkLen));
        json = JSON.parse(text);
      } else if (chunkType === 0x004e4942) {
        binStart = start;
        binLen = chunkLen;
      }
      offset = start + chunkLen;
    }
    if (!json) throw new Error('GLB missing JSON chunk');
    const bin = binLen > 0 ? buffer.slice(binStart, binStart + binLen) : null;

    // Decode all referenced embedded images in parallel off-main-thread via createImageBitmap
    const usedSources = new Set();
    for (const mDef of json.materials || []) {
      const pbr = mDef.pbrMetallicRoughness || {};
      for (const ti of [pbr.baseColorTexture, pbr.metallicRoughnessTexture, mDef.normalTexture, mDef.emissiveTexture]) {
        const src = ti?.index != null ? json.textures?.[ti.index]?.source : null;
        if (src != null) usedSources.add(src);
      }
    }
    const decodedImages = new Map();
    const maxTextureSize = options.maxTextureSize || 0;
    if (bin && usedSources.size > 0) {
      await Promise.all(
        [...usedSources].map(async (srcIdx) => {
          const img = await decodeGlbImage(json, bin, 0, srcIdx, maxTextureSize);
          if (img) decodedImages.set(srcIdx, img);
        }),
      );
    }

    const materials = [];
    for (const mDef of json.materials || []) {
      const pbr = mDef.pbrMetallicRoughness || {};
      const baseColor = pbr.baseColorFactor || [1, 1, 1, 1];
      const map = makeTextureFromDecoded(T, json, decodedImages, pbr.baseColorTexture, true);
      const mrMap = makeTextureFromDecoded(T, json, decodedImages, pbr.metallicRoughnessTexture, false);
      const normalMap = makeTextureFromDecoded(T, json, decodedImages, mDef.normalTexture, false);
      const emissiveMap = makeTextureFromDecoded(T, json, decodedImages, mDef.emissiveTexture, true);
      const normalScale = mDef.normalTexture?.scale ?? 1.0;
      const mat = new T.MeshStandardMaterial({
        name: mDef.name || '',
        color: new T.Color(baseColor[0], baseColor[1], baseColor[2]),
        opacity: baseColor[3] ?? 1,
        transparent: mDef.alphaMode === 'BLEND' || (baseColor[3] ?? 1) < 0.99,
        alphaTest: mDef.alphaMode === 'MASK' ? (mDef.alphaCutoff ?? 0.5) : 0,
        metalness: pbr.metallicFactor ?? 0.2,
        roughness: pbr.roughnessFactor ?? 0.5,
        side: mDef.doubleSided ? T.DoubleSide : T.FrontSide,
        map: map || null,
        metalnessMap: mrMap || null,
        roughnessMap: mrMap || null,
        normalMap: normalMap || null,
        normalScale: new T.Vector2(normalScale, normalScale),
        emissive: mDef.emissiveFactor ? new T.Color(...mDef.emissiveFactor) : new T.Color(0x000000),
        emissiveMap: emissiveMap || null,
        envMapIntensity: 0.72,
      });
      materials.push(mat);
    }

    const defaultMat = new T.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.3 });

    // Identify all node indices referenced as skeleton joints
    const jointSet = new Set();
    for (const sk of json.skins || []) {
      for (const jIdx of sk.joints || []) jointSet.add(jIdx);
    }

    const skinnedBindings = [];

    function readNormalizedWeights(jsonObj, binBuf, accIdx) {
      const acc = jsonObj.accessors[accIdx];
      const raw = readAccessor(jsonObj, binBuf, accIdx);
      if (!raw) return null;
      if (acc.componentType === 5126) return raw; // Float32
      const out = new Float32Array(raw.length);
      const denom = acc.componentType === 5121 ? 255 : acc.componentType === 5123 ? 65535 : 1;
      for (let i = 0; i < raw.length; i++) out[i] = raw[i] / denom;
      return out;
    }

    function buildMesh(meshIndex, skinIndex) {
      const mDef = json.meshes[meshIndex];
      const isSkinned = skinIndex != null && json.skins?.[skinIndex];
      const group = new T.Group();
      group.name = mDef.name || `mesh_${meshIndex}`;
      for (const prim of mDef.primitives || []) {
        const geo = new T.BufferGeometry();
        const pos = prim.attributes.POSITION != null ? readAccessor(json, bin, prim.attributes.POSITION) : null;
        if (!pos) continue;
        geo.setAttribute('position', new T.BufferAttribute(pos, 3));
        if (prim.attributes.NORMAL != null) {
          const norm = readAccessor(json, bin, prim.attributes.NORMAL);
          if (norm) geo.setAttribute('normal', new T.BufferAttribute(norm, 3));
        }
        if (prim.attributes.TEXCOORD_0 != null) {
          const uv = readAccessor(json, bin, prim.attributes.TEXCOORD_0);
          if (uv) geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
        }
        if (isSkinned && prim.attributes.JOINTS_0 != null && prim.attributes.WEIGHTS_0 != null) {
          const jointsRaw = readAccessor(json, bin, prim.attributes.JOINTS_0);
          const weightsRaw = readNormalizedWeights(json, bin, prim.attributes.WEIGHTS_0);
          if (jointsRaw && weightsRaw) {
            geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Uint16Array(jointsRaw), 4));
            geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weightsRaw, 4));
          }
        }
        if (prim.indices != null) {
          const idx = readAccessor(json, bin, prim.indices);
          if (idx) geo.setIndex(new T.BufferAttribute(idx, 1));
        }
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const mat = prim.material != null && materials[prim.material] ? materials[prim.material] : defaultMat;
        const mesh = isSkinned && geo.attributes.skinIndex
          ? new T.SkinnedMesh(geo, mat)
          : new T.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.isSkinnedMesh) {
          mesh.frustumCulled = false;
          skinnedBindings.push({ mesh, skinIndex });
        }
        group.add(mesh);
      }
      return group;
    }

    const nodeObjs = (json.nodes || []).map((nDef, i) => {
      let obj;
      if (jointSet.has(i)) {
        obj = new T.Bone();
      } else if (nDef.mesh != null) {
        obj = buildMesh(nDef.mesh, nDef.skin);
      } else {
        obj = new T.Group();
      }
      if (nDef.name) obj.name = nDef.name;
      // Per glTF 2.0 spec, transform of a skinned mesh node is ignored (skeleton drives world verts)
      if (nDef.skin == null) {
        if (nDef.matrix) {
          const m = new T.Matrix4().fromArray(nDef.matrix);
          m.decompose(obj.position, obj.quaternion, obj.scale);
        } else {
          if (nDef.translation) obj.position.fromArray(nDef.translation);
          if (nDef.rotation) obj.quaternion.fromArray(nDef.rotation);
          if (nDef.scale) obj.scale.fromArray(nDef.scale);
        }
      }
      return obj;
    });

    const root = new T.Group();
    const skinnedMeshNodes = new Set();
    (json.nodes || []).forEach((nDef, i) => {
      if (nDef.skin != null && nDef.mesh != null) {
        skinnedMeshNodes.add(i);
        root.add(nodeObjs[i]);
      }
    });

    (json.nodes || []).forEach((nDef, i) => {
      for (const childIdx of nDef.children || []) {
        if (skinnedMeshNodes.has(childIdx)) continue; // Already mounted directly on root
        nodeObjs[i].add(nodeObjs[childIdx]);
      }
    });

    const sceneDef = json.scenes?.[json.scene || 0];
    for (const rootIdx of sceneDef?.nodes || []) {
      if (!skinnedMeshNodes.has(rootIdx)) root.add(nodeObjs[rootIdx]);
    }

    if (skinnedBindings.length > 0) {
      root.updateMatrixWorld(true);
      const skinCache = new Map();
      for (const { mesh, skinIndex } of skinnedBindings) {
        let skeleton = skinCache.get(skinIndex);
        if (!skeleton) {
          const sDef = json.skins[skinIndex];
          const bones = (sDef.joints || []).map((ji) => nodeObjs[ji]);
          let boneInverses = [];
          if (sDef.inverseBindMatrices != null) {
            const rawMats = readAccessor(json, bin, sDef.inverseBindMatrices);
            for (let k = 0; k < bones.length; k++) {
              const m4 = new T.Matrix4();
              m4.fromArray(rawMats, k * 16);
              boneInverses.push(m4);
            }
          }
          skeleton = new T.Skeleton(bones, boneInverses);
          skinCache.set(skinIndex, skeleton);
        }
        mesh.bind(skeleton, new T.Matrix4());
      }
    }

    return root;
  }

  function fitToBounds(T, model, bounds, anchor = 'bottom') {
    if (!bounds) return;
    model.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(model);
    const size = box.getSize(new T.Vector3());
    if (size.x <= 0 || size.y <= 0 || size.z <= 0) return;
    const scale = Math.min(
      bounds.w ? bounds.w / size.x : Infinity,
      bounds.h ? bounds.h / size.y : Infinity,
      bounds.d ? bounds.d / size.z : Infinity,
    );
    if (Number.isFinite(scale) && scale > 0) {
      model.scale.multiplyScalar(scale);
    }
    model.updateMatrixWorld(true);
    const fitted = new T.Box3().setFromObject(model);
    const center = fitted.getCenter(new T.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    if (anchor === 'bottom') {
      model.position.y -= fitted.min.y;
    } else {
      model.position.y -= center.y;
    }
    if (bounds.offset) {
      model.position.x += bounds.offset[0] || 0;
      model.position.y += bounds.offset[1] || 0;
      model.position.z += bounds.offset[2] || 0;
    }
  }

  function registerSlot(id, hostGroup, fallbackGroup, options = {}) {
    const slot = {
      id,
      hostGroup,
      fallbackGroup,
      overrideGroup: null,
      options,
    };
    slots.set(id, slot);
    return slot;
  }

  async function loadIntoSlot(T, id, urlOrBuffer, onLoaded) {
    const slot = slots.get(id);
    if (!slot) return false;
    let buffer = urlOrBuffer;
    if (typeof urlOrBuffer === 'string') {
      if (cache.has(urlOrBuffer)) {
        buffer = cache.get(urlOrBuffer);
      } else {
        const res = await fetch(urlOrBuffer);
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${urlOrBuffer}`);
        buffer = await res.arrayBuffer();
        cache.set(urlOrBuffer, buffer);
      }
    }
    const model = await parseGlbBuffer(T, buffer.slice(0));
    if (slot.options.rotationY) model.rotation.y = slot.options.rotationY;
    fitToBounds(T, model, slot.options.bounds, slot.options.anchor || 'bottom');
    if (slot.overrideGroup) {
      slot.hostGroup.remove(slot.overrideGroup);
    }
    slot.overrideGroup = model;
    slot.hostGroup.add(model);
    if (slot.fallbackGroup) slot.fallbackGroup.visible = false;
    onLoaded?.(id, model);
    return true;
  }

  function restoreFallback(id, onChanged) {
    const slot = slots.get(id);
    if (!slot) return;
    if (slot.overrideGroup) {
      slot.hostGroup.remove(slot.overrideGroup);
      slot.overrideGroup = null;
    }
    if (slot.fallbackGroup) slot.fallbackGroup.visible = true;
    onChanged?.(id);
  }

  async function applyManifest(T, manifest, onLoaded) {
    if (!manifest || typeof manifest !== 'object') return;
    for (const [id, url] of Object.entries(manifest)) {
      if (!url || !slots.has(id)) continue;
      try {
        await loadIntoSlot(T, id, url, onLoaded);
      } catch (err) {
        console.warn(`[OpenPrepModelSlots] Failed to load override for "${id}" (${url}):`, err);
      }
    }
  }

  function listSlots() {
    return [...slots.keys()];
  }

  async function loadGlbUrl(T, url, options = {}) {
    let buffer;
    if (cache.has(url)) {
      buffer = cache.get(url);
    } else {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      buffer = await res.arrayBuffer();
      cache.set(url, buffer);
    }
    return parseGlbBuffer(T, buffer, options);
  }

  return {
    registerSlot,
    loadIntoSlot,
    loadGlbUrl,
    restoreFallback,
    applyManifest,
    listSlots,
  };
})();
