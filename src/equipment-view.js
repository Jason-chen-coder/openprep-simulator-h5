const prepAllCabinet = { left: -123, width: 994, rear: -214, depth: 755 };
// Coordinates use the simulator's X/right, Y/up and Z/front convention.
function createEquipmentAppearance(T, scene, renderer, root, box) {
  const softbox = new T.Scene();
  softbox.background = new T.Color(0x9098a2);
  for (const [x, y, z, w, h] of [
    [-3, 3, 2, 3, 5],
    [4, 1, 2, 2, 6],
    [0, 5, -2, 6, 2],
  ]) {
    const card = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        color: new T.Color(3, 3, 3),
        side: T.DoubleSide,
      }),
    );
    card.position.set(x, y, z);
    card.lookAt(0, 0, 0);
    softbox.add(card);
  }
  const bake = new T.PMREMGenerator(renderer);
  scene.environment = bake.fromScene(softbox, 0.025, 0.1, 30).texture;
  bake.dispose();
  softbox.children.forEach((o) => {
    o.geometry.dispose();
    o.material.dispose();
  });
  scene.environmentIntensity = 0.62;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const body = new T.Group();
  root.add(body);
  function contour(path, x, y, w, h, r) {
    path.moveTo(x + r, y);
    path.lineTo(x + w - r, y);
    path.quadraticCurveTo(x + w, y, x + w, y + r);
    path.lineTo(x + w, y + h - r);
    path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    path.lineTo(x + r, y + h);
    path.quadraticCurveTo(x, y + h, x, y + h - r);
    path.lineTo(x, y + r);
    path.quadraticCurveTo(x, y, x + r, y);
    return path;
  }
  const paint = new T.MeshPhysicalMaterial({
    color: 0xaaa8a5,
    metalness: 0.23,
    roughness: 0.38,
    clearcoat: 0.28,
    clearcoatRoughness: 0.35,
  });
  const doorPaint = paint.clone();
  doorPaint.color.setHex(0xc1c1d2);
  const handleFinish = new T.MeshStandardMaterial({ color: 0xececea, metalness: 0.32, roughness: 0.28 });
  const trim = new T.MeshStandardMaterial({
    color: 0x161519,
    metalness: 0.4,
    roughness: 0.35,
  });
  function panel(x, y, z, w, h, depth, r, mat, hole) {
    const shape = contour(new T.Shape(), 0, 0, w, h, r);
    if (hole) shape.holes.push(contour(new T.Path(), ...hole));
    const m = new T.Mesh(
      new T.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelSize: 1.2,
        bevelThickness: 1.1,
        bevelSegments: 3,
        curveSegments: 10,
      }),
      mat,
    );
    body.add(m);
    m.position.set(x, y, z);
    return m;
  }
  // Front outline, inset front door and window follow the Studio product portrait.
  panel(prepAllCabinet.left, -12, prepAllCabinet.rear, prepAllCabinet.width, 887, prepAllCabinet.depth, 58, paint, [55, 7, 884, 820, 7]);
  panel(-118, -10, -216, 984, 879, 8, 54, paint);
  const lowerHinge = new T.Group();
  lowerHinge.position.set(-120, -3, 544);
  body.add(lowerHinge);
  const lowerPanel = panel(0, 0, 0, 988, 154, 12, 34, paint);
  lowerHinge.add(lowerPanel);
  const frontPanel = panel(-102, -18, 543, 952, 871, 5, 43, doorPaint, [83, 78, 785, 425, 15]);
  const door = new T.Group();
  body.add(door);
  const bezel = panel(-25, 56, 545, 798, 435, 5, 17, trim, [6, 6, 786, 423, 13]);
  const glass = new T.MeshPhysicalMaterial({
    color: 0x191820,
    roughness: 0.13,
    metalness: 0.08,
    transparent: true,
    opacity: 0.77,
    depthWrite: false,
    clearcoat: 0.25,
    envMapIntensity: 0.18,
  });
  const windowPanel = panel(-19, 62, 546, 786, 423, 1, 13, glass);
  windowPanel.castShadow = false;
  for (const x of [-114, 862]) {
    const strip = box(body, x, 385, 546, 11, 733, 3, 0x1bc6cb);
    strip.material = new T.MeshStandardMaterial({
      color: 0x29adb6,
      emissive: 0x05a4a9,
      emissiveIntensity: 0.23,
    });
  }
  const handle = panel(141, 76, 550, 448, 29, 13, 13, handleFinish, [7, 7, 434, 15, 7]);
  const sash = new T.Group();
  sash.scale.y = 0.8;
  sash.position.y = 171;
  door.add(sash);
  sash.add(frontPanel, bezel, windowPanel, handle);
  function doorMotion(apply, duration) {
    let current = 0, start = 0, target = 0, startedAt = 0;
    function advance(now) {
      if (current === target) return false;
      const progress = Math.min(1, (now - startedAt) / (duration * Math.abs(target - start)));
      const eased = progress * progress * (3 - 2 * progress);
      current = progress === 1 ? target : start + (target - start) * eased;
      apply(current);
      return true;
    }
    function toggle() {
      const now = performance.now();
      advance(now);
      start = current;
      startedAt = now;
      target = 1 - target;
      return Boolean(target);
    }
    return { advance, toggle, get fullyOpen() { return current === 1 && target === 1; } };
  }
  const upper = doorMotion(fraction => { door.position.y = 365 * fraction; }, 1200);
  const lower = doorMotion(fraction => { lowerHinge.rotation.x = Math.PI / 2 * fraction; }, 900);
  function advanceDoor(now) {
    const upperMoved = upper.advance(now);
    const lowerMoved = lower.advance(now);
    return upperMoved || lowerMoved;
  }
  function toggleDoor(which) {
    return (which === 'lower' ? lower : upper).toggle();
  }
  for (const x of [-66, 812])
    for (const z of [-151, 494]) box(body, x, -16, z, 52, 8, 58, 0x262b2f);
  box(body, 833, 435, 551, 94, 40, 52, 0x333b41);
  panel(753, 335, 579, 313, 209, 13, 9, trim);
  function canvasPlane(x, y, z, w, h, paintCanvas, parent = body) {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 320;
    const ctx = canvas.getContext("2d");
    paintCanvas(ctx);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const screen = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map: texture,
        transparent: true,
        toneMapped: false,
      }),
    );
    screen.position.set(x, y, z);
    parent.add(screen);
    return { ctx, texture };
  }
  canvasPlane(79, 757, 551, 225, 111, (c) => {
    c.fillStyle = "#fff";
    c.font = "bold 96px Arial";
    c.fillText("PrepALL", 20, 194);
  }, sash);
  const screen = canvasPlane(909, 439, 594, 286, 183, (c) =>
    c.clearRect(0, 0, 640, 320),
  );
  let lastText = "";
  const stop = box(body, -129, 63, 510, 26, 25, 28, 0xa72220);
  stop.rotation.z = 0.07;
  function update(s) {
    const text = s.steps[s.index]?.title || "运行完成";
    if (text === lastText) return;
    lastText = text;
    const c = screen.ctx;
    c.fillStyle = "#f1f4f7";
    c.fillRect(0, 0, 640, 320);
    c.fillStyle = "#344956";
    c.fillRect(0, 0, 640, 61);
    c.fillStyle = "white";
    c.font = "bold 27px Arial";
    c.fillText("PrepALL", 24, 40);
    c.fillStyle = "#273e4a";
    c.font = "26px system-ui";
    c.fillText(text, 24, 142, 590);
    c.fillStyle = "#cdd9df";
    c.fillRect(26, 194, 582, 9);
    c.fillStyle = "#288f9b";
    c.fillRect(26, 194, (582 * s.index) / s.steps.length, 9);
    c.font = "22px monospace";
    c.fillText(`${s.index} / ${s.steps.length}`, 26, 254);
    screen.texture.needsUpdate = true;
  }
  const floor = new T.Mesh(
    new T.PlaneGeometry(6500, 6500),
    new T.MeshStandardMaterial({ color: 0xabb4b8, roughness: 0.88 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(330, -20, 140);
  floor.receiveShadow = true;
  body.add(floor);
  return { body, update, toggleDoor, advanceDoor, get lowerOpen() { return lower.fullyOpen; } };
}
