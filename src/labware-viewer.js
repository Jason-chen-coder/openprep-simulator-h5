function createLabware3DViewer(initialHost) {
  const T = THREE;
  let host = initialHost;
  const scene = new T.Scene();
  scene.background = new T.Color(0x09111b);

  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  host.append(renderer.domElement);

  // High-contrast studio softbox environment for glossy clearcoat & anodized metal reflections
  const softbox = new T.Scene();
  softbox.background = new T.Color(0x687684);
  for (const [x, y, z, w, h, color] of [
    [0, 8, 0, 12, 12, 0xffffff],
    [-6, 4.5, 5, 6, 8, 0xffffff],
    [6, 4, -5, 5, 7, 0xf2f8ff],
    [7, 2.5, 4, 4, 6, 0xffffff],
    [-7, 0.2, -3, 4, 5, 0x242c33],
    [0, -5, 0, 11, 11, 0xb0bcc6],
  ]) {
    const card = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ color, side: T.DoubleSide }),
    );
    card.position.set(x, y, z);
    card.lookAt(0, 0, 0);
    softbox.add(card);
  }
  const pmrem = new T.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(softbox, 0.03, 0.1, 30);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.92;
  pmrem.dispose();
  softbox.children.forEach((o) => {
    o.geometry.dispose();
    o.material.dispose();
  });

  // Subtle roughness texture shared across built models
  const grainBytes = new Uint8Array(64 * 64 * 4);
  let seed = 42;
  for (let i = 0; i < grainBytes.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = 185 + (seed >>> 27);
    grainBytes.set([v, v, v, 255], i);
  }
  const grain = new T.DataTexture(grainBytes, 64, 64);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.repeat.set(3, 3);
  grain.needsUpdate = true;

  // Lighting rig
  const hemi = new T.HemisphereLight(0xf8fbff, 0x8a99a6, 0.85);
  const keyLight = new T.DirectionalLight(0xffffff, 2.15);
  keyLight.position.set(160, 260, 190);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.normalBias = 0.35;
  keyLight.shadow.bias = -0.0005;
  Object.assign(keyLight.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 20, far: 700 });

  const fillLight = new T.DirectionalLight(0xe4effa, 0.72);
  fillLight.position.set(-190, 110, -150);
  const rimLight = new T.DirectionalLight(0xeaf5ff, 0.96);
  rimLight.position.set(150, 95, -180);
  scene.add(hemi, keyLight, keyLight.target, fillLight, rimLight);

  // Precision obsidian inspection turntable pad with dual cyan calibration rings
  const floorGeo = new T.CircleGeometry(280, 64);
  const floorMat = new T.MeshStandardMaterial({ color: 0x0d1623, roughness: 0.68, metalness: 0.22, envMapIntensity: 0.45 });
  const floor = new T.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  const ringGeo = new T.RingGeometry(114, 116.5, 72);
  const ringMat = new T.MeshBasicMaterial({ color: 0x22e5c5, transparent: true, opacity: 0.34, side: T.DoubleSide });
  const ring = new T.Mesh(ringGeo, ringMat);
  ring.position.z = 0.06;
  floor.add(ring);
  const outerRingGeo = new T.RingGeometry(132, 133.4, 72);
  const outerRingMat = new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.2, side: T.DoubleSide });
  const outerRing = new T.Mesh(outerRingGeo, outerRingMat);
  outerRing.position.z = 0.06;
  floor.add(outerRing);
  scene.add(floor);

  const modelPivot = new T.Group();
  scene.add(modelPivot);

  const camera = new T.PerspectiveCamera(34, 4 / 3, 0.5, 4000);
  const controls = new T.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minPolarAngle = 0.04;
  controls.autoRotateSpeed = 1.65;

  let currentBuild = null;
  let fitRadius = 60;
  let centerY = 15;
  let autoRotate = true;
  let active = true;
  let disposed = false;
  let rafId = 0;

  controls.addEventListener('start', () => {
    // Pause auto-rotate when the user takes manual control
    if (autoRotate) {
      autoRotate = false;
      controls.autoRotate = false;
      onAutoRotateChange?.(false);
    }
  });

  let onAutoRotateChange = null;
  function setAutoRotateCallback(fn) {
    onAutoRotateChange = fn;
  }

  function frameModel(preset = 'iso') {
    const fovRad = (camera.fov * Math.PI) / 180;
    const aspect = Math.max(0.5, camera.aspect || 1);
    const vDist = fitRadius / Math.sin(fovRad / 2);
    const hDist = fitRadius / Math.sin(Math.atan(Math.tan(fovRad / 2) * aspect));
    const dist = Math.max(vDist, hDist) * 1.18;

    controls.target.set(0, centerY, 0);
    const dirs = {
      iso: new T.Vector3(0.72, 0.58, 0.86),
      top: new T.Vector3(0.0, 1.0, 0.08),
      front: new T.Vector3(0.0, 0.25, 1.0),
      side: new T.Vector3(1.0, 0.28, 0.0),
    };
    const dir = (dirs[preset] || dirs.iso).clone().normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    camera.near = Math.max(0.2, dist * 0.02);
    camera.far = Math.max(1200, dist * 12);
    camera.updateProjectionMatrix();
    controls.minDistance = Math.max(8, fitRadius * 0.65);
    controls.maxDistance = Math.max(200, dist * 4.5);
    controls.update();
  }

  function loadDefinition(def) {
    if (currentBuild) {
      modelPivot.remove(currentBuild.group);
      currentBuild.dispose();
      currentBuild = null;
    }
    if (!def) return;
    currentBuild = Labware3D.build(T, def, { separateTips: false, grainTexture: grain });
    currentBuild.group.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = !obj.userData.noShadow;
        obj.receiveShadow = true;
      }
    });
    modelPivot.add(currentBuild.group);
    modelPivot.updateMatrixWorld(true);

    const box = new T.Box3().setFromObject(currentBuild.group);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    // Center XZ around origin and seat lowest point at y = 0
    currentBuild.group.position.set(-center.x, -box.min.y, -center.z);
    centerY = Math.max(1, size.y * 0.48);
    fitRadius = Math.max(12, Math.hypot(size.x, size.y, size.z) * 0.52);

    const sRange = Math.max(40, fitRadius * 1.6);
    Object.assign(keyLight.shadow.camera, {
      left: -sRange,
      right: sRange,
      top: sRange,
      bottom: -sRange,
      far: Math.max(500, sRange * 6),
    });
    keyLight.position.set(sRange * 1.2, sRange * 1.8, sRange * 1.4);
    keyLight.target.position.set(0, centerY * 0.5, 0);
    keyLight.shadow.camera.updateProjectionMatrix();
    floor.scale.setScalar(Math.max(0.25, fitRadius / 45));

    controls.autoRotate = autoRotate;
    resize();
    frameModel('iso');
    renderer.render(scene, camera);
  }

  function setPreset(mode) {
    if (mode === 'reset') {
      autoRotate = true;
      controls.autoRotate = true;
      onAutoRotateChange?.(true);
      frameModel('iso');
      return;
    }
    frameModel(mode);
  }

  function setAutoRotate(enabled) {
    autoRotate = Boolean(enabled);
    controls.autoRotate = autoRotate;
    onAutoRotateChange?.(autoRotate);
  }

  function resize() {
    if (!host || disposed) return;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (w <= 0 || h <= 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (currentBuild) renderer.render(scene, camera);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  function attachHost(nextHost) {
    if (!nextHost) return;
    if (nextHost === host) {
      if (renderer.domElement.parentNode !== host) host.append(renderer.domElement);
      resize();
      return;
    }
    if (host) ro.unobserve(host);
    host = nextHost;
    host.append(renderer.domElement);
    ro.observe(host);
    resize();
  }

  function detachHost() {
    if (host) {
      ro.unobserve(host);
      host = null;
    }
    renderer.domElement.remove();
  }

  function setActive(flag) {
    active = Boolean(flag);
    if (active && !disposed && !rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function tick() {
    rafId = 0;
    if (disposed || !active) return;
    controls.update();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  }

  rafId = requestAnimationFrame(tick);

  function dispose() {
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    ro.disconnect();
    if (currentBuild) {
      currentBuild.dispose();
      currentBuild = null;
    }
    controls.dispose();
    floorGeo.dispose();
    floorMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    outerRingGeo.dispose();
    outerRingMat.dispose();
    envRT.dispose();
    grain.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return {
    loadDefinition,
    setPreset,
    setAutoRotate,
    setAutoRotateCallback,
    attachHost,
    detachHost,
    resize,
    setActive,
    dispose,
    get autoRotate() { return autoRotate; },
  };
}
