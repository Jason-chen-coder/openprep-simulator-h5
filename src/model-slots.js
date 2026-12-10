// Lightweight offline glTF 2.0 (.glb) override slot registry.
// Allows dropping real CAD/Blender/AI-generated GLB models into assets/models/
// to seamlessly replace procedural fallback parts while preserving exact slot coordinates & animation bindings.
window.PrepAllModelSlots = (() => {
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

  async function loadImageTexture(T, json, bin, texIndex, isSRGB) {
    if (texIndex == null) return null;
    const texDef = json.textures?.[texIndex];
    if (!texDef || texDef.source == null) return null;
    const imgDef = json.images?.[texDef.source];
    if (!imgDef || imgDef.bufferView == null) return null;
    const bv = json.bufferViews[imgDef.bufferView];
    const bytes = new Uint8Array(bin, bv.byteOffset || 0, bv.byteLength);
    const blob = new Blob([bytes], { type: imgDef.mimeType || 'image/png' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      const texture = new T.Texture(img);
      texture.flipY = false;
      texture.colorSpace = isSRGB ? T.SRGBColorSpace : T.NoColorSpace;
      texture.wrapS = T.RepeatWrapping;
      texture.wrapT = T.RepeatWrapping;
      texture.needsUpdate = true;
      return texture;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function parseGlbBuffer(T, buffer) {
    if (T.GLTFLoader) {
      return new Promise((resolve, reject) => {
        new T.GLTFLoader().parse(buffer, '', (gltf) => resolve(gltf.scene), reject);
      });
    }
    const header = new DataView(buffer, 0, 12);
    const magic = header.getUint32(0, true);
    if (magic !== 0x46546c67) throw new Error('Invalid GLB magic header');
    let offset = 12;
    let json = null;
    let bin = null;
    const dv = new DataView(buffer);
    while (offset < buffer.byteLength) {
      const chunkLen = dv.getUint32(offset, true);
      const chunkType = dv.getUint32(offset + 4, true);
      const start = offset + 8;
      if (chunkType === 0x4e4f534a) {
        const text = new TextDecoder('utf-8').decode(new Uint8Array(buffer, start, chunkLen));
        json = JSON.parse(text);
      } else if (chunkType === 0x004e4942) {
        bin = buffer.slice(start, start + chunkLen);
      }
      offset = start + chunkLen;
    }
    if (!json) throw new Error('GLB missing JSON chunk');

    const materials = [];
    for (const mDef of json.materials || []) {
      const pbr = mDef.pbrMetallicRoughness || {};
      const baseColor = pbr.baseColorFactor || [1, 1, 1, 1];
      const map = await loadImageTexture(T, json, bin, pbr.baseColorTexture?.index, true);
      const mrMap = await loadImageTexture(T, json, bin, pbr.metallicRoughnessTexture?.index, false);
      const normalMap = await loadImageTexture(T, json, bin, mDef.normalTexture?.index, false);
      const emissiveMap = await loadImageTexture(T, json, bin, mDef.emissiveTexture?.index, true);
      const mat = new T.MeshStandardMaterial({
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
        emissive: mDef.emissiveFactor ? new T.Color(...mDef.emissiveFactor) : new T.Color(0x000000),
        emissiveMap: emissiveMap || null,
        envMapIntensity: 1.15,
      });
      materials.push(mat);
    }

    const defaultMat = new T.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.3 });

    function buildMesh(meshIndex) {
      const mDef = json.meshes[meshIndex];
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
        if (prim.indices != null) {
          const idx = readAccessor(json, bin, prim.indices);
          if (idx) geo.setIndex(new T.BufferAttribute(idx, 1));
        }
        if (!geo.attributes.normal) geo.computeVertexNormals();
        const mat = prim.material != null && materials[prim.material] ? materials[prim.material] : defaultMat;
        const mesh = new T.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      return group;
    }

    function buildNode(nodeIndex) {
      const nDef = json.nodes[nodeIndex];
      const obj = nDef.mesh != null ? buildMesh(nDef.mesh) : new T.Group();
      if (nDef.name) obj.name = nDef.name;
      if (nDef.matrix) {
        const m = new T.Matrix4().fromArray(nDef.matrix);
        m.decompose(obj.position, obj.quaternion, obj.scale);
      } else {
        if (nDef.translation) obj.position.fromArray(nDef.translation);
        if (nDef.rotation) obj.quaternion.fromArray(nDef.rotation);
        if (nDef.scale) obj.scale.fromArray(nDef.scale);
      }
      for (const childIdx of nDef.children || []) {
        obj.add(buildNode(childIdx));
      }
      return obj;
    }

    const root = new T.Group();
    const sceneDef = json.scenes?.[json.scene || 0];
    for (const rootIdx of sceneDef?.nodes || []) {
      root.add(buildNode(rootIdx));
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
        console.warn(`[PrepAllModelSlots] Failed to load override for "${id}" (${url}):`, err);
      }
    }
  }

  function listSlots() {
    return [...slots.keys()];
  }

  return {
    registerSlot,
    loadIntoSlot,
    restoreFallback,
    applyManifest,
    listSlots,
  };
})();
