// Studio IBL Environment, Seamless Backdrop & Industrial PBR Material Library
// Designed for KeyShot-grade photorealism on anodized aluminum, brushed steel,
// satin powder-coated enclosures, smoked PMMA glass, and translucent PP labware.
window.PrepAllMaterials = (() => {
  function makeCanvas(width, height, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    draw(ctx, width, height);
    return canvas;
  }

  // Feathered studio softbox texture (avoids harsh boxy reflections on metal & glass)
  function createSoftboxTexture(T, r, g, b, peak = 1.0) {
    const canvas = makeCanvas(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const gx = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w * 0.5);
      const cr = Math.min(255, Math.round(r * 255));
      const cg = Math.min(255, Math.round(g * 255));
      const cb = Math.min(255, Math.round(b * 255));
      gx.addColorStop(0, `rgba(${cr},${cg},${cb},${peak})`);
      gx.addColorStop(0.55, `rgba(${cr},${cg},${cb},${peak * 0.82})`);
      gx.addColorStop(0.82, `rgba(${cr},${cg},${cb},${peak * 0.3})`);
      gx.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = gx;
      ctx.fillRect(0, 0, w, h);
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function createStudioEnvironment(T, renderer) {
    const envScene = new T.Scene();
    envScene.background = new T.Color(0xdde5ee);

    // 360-degree industrial product studio dome with crisp horizon separation
    // (dark horizon band gives chrome & brushed steel rich KeyShot contrast!)
    const domeCanvas = makeCanvas(64, 512, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#ffffff');
      grad.addColorStop(0.18, '#f1f5fa');
      grad.addColorStop(0.38, '#dce5ef');
      grad.addColorStop(0.49, '#8c99a8');
      grad.addColorStop(0.52, '#3b4654'); // crisp studio horizon dark band
      grad.addColorStop(0.60, '#62707f');
      grad.addColorStop(0.78, '#95a3b2');
      grad.addColorStop(1.0, '#5a6674');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    });
    const domeTex = new T.CanvasTexture(domeCanvas);
    domeTex.colorSpace = T.SRGBColorSpace;
    const domeMat = new T.MeshBasicMaterial({ map: domeTex, side: T.BackSide });
    const dome = new T.Mesh(new T.SphereGeometry(28, 32, 20), domeMat);
    envScene.add(dome);

    const softTexWarm = createSoftboxTexture(T, 1.0, 0.98, 0.95);
    const softTexCool = createSoftboxTexture(T, 0.90, 0.96, 1.0);
    const softTexCyan = createSoftboxTexture(T, 0.55, 0.95, 1.0);
    const disposables = [dome.geometry, domeMat, domeTex, softTexWarm, softTexCool, softTexCyan];

    // Feathered overhead & side softbox light strips
    const panels = [
      // Large overhead studio softbox
      { pos: [0, 14, 2], size: [18, 12], color: [3.2, 3.2, 3.15], tex: softTexWarm },
      // Key front-left tall vertical strip light (creates sleek reflections on vertical bevels)
      { pos: [-11, 5, 8], size: [7, 13], color: [3.6, 3.55, 3.4], tex: softTexWarm },
      // Cool fill strip on front-right
      { pos: [12, 4, 7], size: [8, 11], color: [2.3, 2.5, 2.75], tex: softTexCool },
      // Strong back-top rim strip (separates dark anodized modules & rails)
      { pos: [0, 9, -13], size: [20, 4.5], color: [4.2, 4.35, 4.6], tex: softTexCool },
      // Subtle cyan-teal laboratory accent reflection
      { pos: [-12, 1.8, -5], size: [6, 8], color: [0.85, 2.5, 2.8], tex: softTexCyan },
      { pos: [11, 2.2, -6], size: [5, 7], color: [0.65, 1.9, 2.6], tex: softTexCyan },
    ];
    for (const p of panels) {
      const geo = new T.PlaneGeometry(p.size[0], p.size[1]);
      const mat = new T.MeshBasicMaterial({
        map: p.tex,
        color: new T.Color(p.color[0], p.color[1], p.color[2]),
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
      });
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set(...p.pos);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
      disposables.push(geo, mat);
    }

    // Studio black negative-fill flags (creates sharp specular definition on glass & chrome)
    for (const flag of [
      { pos: [9, 1.5, -9], size: [7, 10] },
      { pos: [-8, -2.5, 9], size: [6, 5] },
    ]) {
      const geo = new T.PlaneGeometry(flag.size[0], flag.size[1]);
      const mat = new T.MeshBasicMaterial({ color: 0x0b1017, side: T.DoubleSide });
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set(...flag.pos);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
      disposables.push(geo, mat);
    }

    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader?.();
    const target = pmrem.fromScene(envScene, 0.03, 0.1, 70);
    pmrem.dispose();
    for (const d of disposables) d.dispose();
    return target.texture;
  }

  function createStudioBackdrop(T) {
    const canvas = makeCanvas(512, 512, (ctx, w, h) => {
      // Deep silky obsidian-slate studio cyclorama matching Concept 3's moody dark studio space
      const base = ctx.createLinearGradient(0, 0, 0, h);
      base.addColorStop(0, '#0a1017');
      base.addColorStop(0.5, '#070b11');
      base.addColorStop(1, '#04070b');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);

      const halo = ctx.createRadialGradient(w * 0.5, h * 0.47, w * 0.04, w * 0.5, h * 0.48, w * 0.58);
      halo.addColorStop(0, 'rgba(68, 102, 130, 0.22)');
      halo.addColorStop(0.45, 'rgba(30, 48, 68, 0.10)');
      halo.addColorStop(0.8, 'rgba(10, 16, 24, 0.03)');
      halo.addColorStop(1, 'rgba(4, 7, 11, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function createBrushedTextures(T) {
    const roughCanvas = makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#8e8e8e';
      ctx.fillRect(0, 0, w, h);
      let seed = 1337;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let y = 0; y < h; y++) {
        const shade = Math.round(132 + (rand() - 0.5) * 38);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(0, y, w, 1);
      }
      for (let i = 0; i < 900; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const len = 32 + rand() * 140;
        const shade = rand() > 0.5 ? 176 : 108;
        ctx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
        ctx.fillRect(x, y, len, 1);
      }
    });

    const bumpCanvas = makeCanvas(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      let seed = 4242;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let y = 0; y < h; y++) {
        const shade = Math.round(128 + (rand() - 0.5) * 28);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(0, y, w, 1);
      }
    });

    const brushedRoughness = new T.CanvasTexture(roughCanvas);
    brushedRoughness.wrapS = brushedRoughness.wrapT = T.RepeatWrapping;
    brushedRoughness.repeat.set(3, 3);
    brushedRoughness.anisotropy = 4;

    const brushedBump = new T.CanvasTexture(bumpCanvas);
    brushedBump.wrapS = brushedBump.wrapT = T.RepeatWrapping;
    brushedBump.repeat.set(3, 3);
    brushedBump.anisotropy = 4;

    return { brushedRoughness, brushedBump };
  }

  function createBeadTextures(T) {
    const size = 256;
    const roughData = new Uint8Array(size * size * 4);
    const bumpData = new Uint8Array(size * size * 4);
    let seed = 9187;
    for (let i = 0; i < roughData.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const rVal = 128 + ((seed >>> 24) & 27);
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const bVal = 120 + ((seed >>> 25) & 15);
      roughData[i] = roughData[i + 1] = roughData[i + 2] = rVal;
      roughData[i + 3] = 255;
      bumpData[i] = bumpData[i + 1] = bumpData[i + 2] = bVal;
      bumpData[i + 3] = 255;
    }

    const beadRoughness = new T.DataTexture(roughData, size, size);
    beadRoughness.wrapS = beadRoughness.wrapT = T.RepeatWrapping;
    beadRoughness.repeat.set(5, 5);
    beadRoughness.needsUpdate = true;

    const beadBump = new T.DataTexture(bumpData, size, size);
    beadBump.wrapS = beadBump.wrapT = T.RepeatWrapping;
    beadBump.repeat.set(5, 5);
    beadBump.needsUpdate = true;

    return { beadRoughness, beadBump };
  }

  function createContactShadowTexture(T) {
    const canvas = makeCanvas(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const layers = [
        { insetX: 34, insetY: 50, blur: 42, alpha: 0.38 },
        { insetX: 62, insetY: 78, blur: 22, alpha: 0.54 },
        { insetX: 88, insetY: 104, blur: 9, alpha: 0.72 },
      ];
      for (const layer of layers) {
        ctx.save();
        ctx.filter = `blur(${layer.blur}px)`;
        ctx.fillStyle = `rgba(2, 6, 12, ${layer.alpha})`;
        const rx = layer.insetX;
        const ry = layer.insetY;
        const rw = w - rx * 2;
        const rh = h - ry * 2;
        const rad = 42;
        ctx.beginPath();
        ctx.moveTo(rx + rad, ry);
        ctx.lineTo(rx + rw - rad, ry);
        ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
        ctx.lineTo(rx + rw, ry + rh - rad);
        ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
        ctx.lineTo(rx + rad, ry + rh);
        ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
        ctx.lineTo(rx, ry + rad);
        ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function createBenchGridTexture(T) {
    const canvas = makeCanvas(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(56, 200, 232, 0.11)';
      ctx.lineWidth = 1;
      const step = w / 5;
      for (let i = 1; i < 5; i++) {
        const p = Math.round(i * step) + 0.5;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(34, 229, 197, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0.75, 0.75, w - 1.5, h - 1.5);
      // Subtle optical-bench corner reticle ticks
      ctx.strokeStyle = 'rgba(80, 242, 224, 0.56)';
      ctx.lineWidth = 2;
      const t = 14;
      ctx.beginPath();
      ctx.moveTo(0, t); ctx.lineTo(0, 0); ctx.lineTo(t, 0);
      ctx.moveTo(w - t, 0); ctx.lineTo(w, 0); ctx.lineTo(w, t);
      ctx.moveTo(0, h - t); ctx.lineTo(0, h); ctx.lineTo(t, h);
      ctx.moveTo(w - t, h); ctx.lineTo(w, h); ctx.lineTo(w, h - t);
      ctx.stroke();
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(20, 20);
    tex.anisotropy = 4;
    return tex;
  }

  function createStageHaloTexture(T) {
    const canvas = makeCanvas(512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      // Soft radial cyan-blue floor illumination under the instrument
      const glow = ctx.createRadialGradient(cx, cy, w * 0.08, cx, cy, w * 0.48);
      glow.addColorStop(0, 'rgba(34, 229, 197, 0.16)');
      glow.addColorStop(0.45, 'rgba(56, 189, 248, 0.075)');
      glow.addColorStop(0.78, 'rgba(14, 48, 76, 0.025)');
      glow.addColorStop(1, 'rgba(6, 12, 21, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Subtle holographic calibration ring around the workstation footprint
      ctx.strokeStyle = 'rgba(34, 229, 197, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.415, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.lineWidth = 1;
      ctx.setLineDash([8, 10]);
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.445, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 cardinal optical ticks
      ctx.strokeStyle = 'rgba(34, 229, 197, 0.52)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const r0 = w * 0.402, r1 = w * 0.456;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function createPlateMarkingTexture(T, plateCode = 'P01 · PCR-96') {
    const canvas = makeCanvas(1024, 684, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const plateW = 127.76;
      const plateD = 85.48;
      const xStart = 14.38;
      const yTop = 74.24;
      const pitch = 9.0;

      ctx.strokeStyle = 'rgba(54, 74, 92, 0.22)';
      ctx.lineWidth = 1.5;
      for (let c = 1; c < 12; c++) {
        const lx = ((xStart + (c - 0.5) * pitch) / plateW) * w;
        const y0 = ((plateD - (yTop + 4.8)) / plateD) * h;
        const y1 = ((plateD - (yTop - 7 * pitch - 4.8)) / plateD) * h;
        ctx.beginPath();
        ctx.moveTo(lx, y0);
        ctx.lineTo(lx, y1);
        ctx.stroke();
      }
      for (let r = 1; r < 8; r++) {
        const ly = ((plateD - (yTop - (r - 0.5) * pitch)) / plateD) * h;
        const x0 = ((xStart - 4.8) / plateW) * w;
        const x1 = ((xStart + 11 * pitch + 4.8) / plateW) * w;
        ctx.beginPath();
        ctx.moveTo(x0, ly);
        ctx.lineTo(x1, ly);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(34, 52, 68, 0.85)';
      ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let c = 0; c < 12; c++) {
        const xMm = xStart + c * pitch;
        const cx = (xMm / plateW) * w;
        const cy = ((plateD - (yTop + 6.4)) / plateD) * h;
        ctx.fillText(String(c + 1), cx, cy);
      }

      const rows = 'ABCDEFGH';
      for (let r = 0; r < 8; r++) {
        const yMm = yTop - r * pitch;
        const cx = ((xStart - 7.5) / plateW) * w;
        const cy = ((plateD - yMm) / plateD) * h;
        ctx.fillText(rows[r], cx, cy);
      }

      const ax = (4.6 / plateW) * w;
      const ay = (5.0 / plateD) * h;
      ctx.beginPath();
      ctx.moveTo(ax, ay + 20);
      ctx.lineTo(ax + 20, ay);
      ctx.lineTo(ax, ay);
      ctx.closePath();
      ctx.fillStyle = plateCode.startsWith('S01')
        ? 'rgba(14, 165, 198, 0.92)'
        : 'rgba(16, 185, 129, 0.92)';
      ctx.fill();

      ctx.fillStyle = 'rgba(42, 60, 76, 0.72)';
      ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${plateCode} · 200 µL`, w - 36, h - 18);
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function createTipWaferMarkingTexture(T) {
    const canvas = makeCanvas(1024, 684, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const plateW = 127.8;
      const plateD = 85.6;
      const xStart = 14.38;
      const yTop = 74.24;
      const pitch = 9.0;

      ctx.fillStyle = 'rgba(248, 253, 255, 0.92)';
      ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let c = 0; c < 12; c++) {
        const cx = ((xStart + c * pitch) / plateW) * w;
        const cy = ((plateD - (yTop + 6.6)) / plateD) * h;
        ctx.fillText(String(c + 1), cx, cy);
      }

      const rows = 'ABCDEFGH';
      for (let r = 0; r < 8; r++) {
        const cy = ((plateD - (yTop - r * pitch)) / plateD) * h;
        const cx = ((xStart - 7.6) / plateW) * w;
        ctx.fillText(rows[r], cx, cy);
      }

      ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(240, 252, 252, 0.88)';
      ctx.fillText('300 µL FILTER · STERILE', w - 34, h - 18);
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function createBarcodeStickerTexture(T, code, subtitle, accentHex) {
    const canvas = makeCanvas(512, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(4, 4, w - 8, h - 8, 12);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.roundRect(4, 4, 22, h - 8, [12, 0, 0, 12]);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      let bx = 42;
      let seed = 0;
      for (let i = 0; i < code.length; i++) seed = (seed * 31 + code.charCodeAt(i)) >>> 0;
      while (bx < 292) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const barW = 2 + ((seed >>> 28) % 5);
        const gapW = 2 + ((seed >>> 24) % 4);
        if (bx + barW <= 294) ctx.fillRect(bx, 18, barW, 56);
        bx += barW + gapW;
      }

      ctx.fillStyle = '#0f172a';
      ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(code, 42, 98);

      ctx.fillStyle = '#334155';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(subtitle, w - 22, 42);

      ctx.fillStyle = '#64748b';
      ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('STERILE · DNase/RNase Free', w - 22, 92);
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Procedural CNC-milled anodized deck lane surface with laser-etched SBS slot frames & coordinates
  function createDeckLaneTexture(T, laneId, slotSpecs = []) {
    const laneW = 142;
    const laneD = 686;
    const centerZ = 183;
    const zMin = centerZ - laneD / 2; // -160
    const canvas = makeCanvas(256, 1024, (ctx, physW, physH) => {
      const w = 512;
      const h = 2048;
      ctx.save();
      ctx.scale(physW / w, physH / h);
      // Base satin bead-blasted titanium-slate anodized aluminum
      const base = ctx.createLinearGradient(0, 0, w, 0);
      base.addColorStop(0.0, '#626d7a');
      base.addColorStop(0.06, '#768392');
      base.addColorStop(0.5, '#7f8c9b');
      base.addColorStop(0.94, '#758290');
      base.addColorStop(1.0, '#5f6a77');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);

      // Subtle directional CNC brushed grain along the drawer slide axis
      let seed = 7001 + Number(laneId || 1) * 97;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 420; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const len = 40 + rand() * 220;
        const bright = rand() > 0.5;
        ctx.fillStyle = bright ? 'rgba(235, 244, 252, 0.045)' : 'rgba(18, 26, 36, 0.055)';
        ctx.fillRect(x, y, 1.4, len);
      }

      // Machined dark side rail drainage channels
      ctx.fillStyle = 'rgba(20, 27, 36, 0.42)';
      ctx.fillRect(0, 0, 14, h);
      ctx.fillRect(w - 14, 0, 14, h);
      ctx.fillStyle = 'rgba(220, 232, 245, 0.20)';
      ctx.fillRect(14, 0, 2, h);
      ctx.fillRect(w - 16, 0, 2, h);

      // Precision laser-etched millimeter scale ticks along left/right margins
      const mmToY = (zMm) => ((zMm - zMin) / laneD) * h;
      const mmToX = (dxMm) => ((dxMm + laneW / 2) / laneW) * w;
      ctx.fillStyle = 'rgba(226, 236, 245, 0.28)';
      for (let z = -140; z <= 480; z += 10) {
        const py = mmToY(z);
        const major = z % 50 === 0;
        const len = major ? 12 : 6;
        ctx.fillRect(18, py, len, major ? 2 : 1.2);
        ctx.fillRect(w - 18 - len, py, len, major ? 2 : 1.2);
      }

      // Recessed SBS slot pockets + corner alignment fiducials + laser-etched slot coordinates
      for (const s of slotSpecs) {
        const pw = (s.w / laneW) * w;
        const pd = (s.d / laneD) * h;
        const px = mmToX(s.dx || 0) - pw / 2;
        const py = mmToY(s.z) - pd / 2;

        // Subtle milled pocket recessed shadow & chamfer ring
        ctx.fillStyle = 'rgba(26, 34, 44, 0.34)';
        ctx.beginPath();
        ctx.roundRect(px - 6, py - 6, pw + 12, pd + 12, 10);
        ctx.fill();

        ctx.strokeStyle = 'rgba(226, 238, 248, 0.30)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(px - 4, py - 4, pw + 8, pd + 8, 8);
        ctx.stroke();

        // Corner fiducial L-ticks
        ctx.strokeStyle = 'rgba(116, 232, 224, 0.44)';
        ctx.lineWidth = 3;
        const t = 18;
        ctx.beginPath();
        ctx.moveTo(px + t, py - 8); ctx.lineTo(px - 8, py - 8); ctx.lineTo(px - 8, py + t);
        ctx.moveTo(px + pw - t, py - 8); ctx.lineTo(px + pw + 8, py - 8); ctx.lineTo(px + pw + 8, py + t);
        ctx.moveTo(px + t, py + pd + 8); ctx.lineTo(px - 8, py + pd + 8); ctx.lineTo(px - 8, py + pd - t);
        ctx.moveTo(px + pw - t, py + pd + 8); ctx.lineTo(px + pw + 8, py + pd + 8); ctx.lineTo(px + pw + 8, py + pd - t);
        ctx.stroke();

        // Laser-etched slot code just in front of the pocket
        ctx.fillStyle = 'rgba(232, 242, 250, 0.72)';
        ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`SLOT ${s.key}`, px + 4, py + pd + 12);

        ctx.fillStyle = 'rgba(195, 212, 228, 0.45)';
        ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'right';
        ctx.fillText('SBS-ANSI', px + pw - 4, py + pd + 14);
      }

      // Rear docking datum stripe
      ctx.fillStyle = 'rgba(20, 28, 38, 0.48)';
      ctx.fillRect(16, 12, w - 32, 26);
      ctx.fillStyle = 'rgba(220, 234, 246, 0.48)';
      ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`DATUM RAIL · DECK BAY 0${laneId}`, w / 2, 25);

      // Front laser-etched anodized lane identification plate (integrated flush, not a cartoon sticker)
      const fy = mmToY(496);
      ctx.fillStyle = 'rgba(18, 25, 34, 0.86)';
      ctx.beginPath();
      ctx.roundRect(42, fy - 36, w - 84, 72, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190, 210, 228, 0.42)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Accent teal bar on left of lane plate
      ctx.fillStyle = '#28c8c0';
      ctx.beginPath();
      ctx.roundRect(52, fy - 22, 7, 44, 3);
      ctx.fill();

      ctx.fillStyle = '#e8f1f8';
      ctx.font = '700 34px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`LANE 0${laneId}`, 74, fy - 6);

      ctx.fillStyle = 'rgba(168, 192, 212, 0.72)';
      ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('SLIDE CARRIER · LOCKED', 76, fy + 20);

      // Micro alignment chevron on right of plate
      ctx.fillStyle = 'rgba(206, 222, 236, 0.52)';
      ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('▼', w - 58, fy);
      ctx.restore();
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Crisp laser-etched anodized aluminum hardware identification nameplate (PCR, Temp, HS, Stackers, Pipettor)
  function createHardwarePlaqueTexture(T, title, subtitle = '', accent = '#28c8c0', warning = false) {
    const canvas = makeCanvas(512, 128, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#18202a');
      grad.addColorStop(0.5, '#202a36');
      grad.addColorStop(1, '#141b24');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(4, 4, w - 8, h - 8, 10);
      ctx.fill();

      ctx.strokeStyle = 'rgba(196, 214, 230, 0.36)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Left accent stripe
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(14, 18, 10, h - 36, 4);
      ctx.fill();

      // Title
      ctx.fillStyle = '#eef5fb';
      ctx.font = '700 38px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 38, subtitle ? 46 : h / 2);

      if (subtitle) {
        ctx.fillStyle = 'rgba(176, 198, 218, 0.80)';
        ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(subtitle, 38, 90);
      }

      // Optional ISO hot-surface / laser caution icon on right
      if (warning) {
        const cx = w - 56;
        const cy = h / 2;
        ctx.fillStyle = '#f2b824';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 30);
        ctx.lineTo(cx + 32, cy + 26);
        ctx.lineTo(cx - 32, cy + 26);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#141920';
        ctx.font = '800 34px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', cx, cy + 7);
      }
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function createMaterialLibrary(T) {
    const { brushedRoughness, brushedBump } = createBrushedTextures(T);
    const { beadRoughness, beadBump } = createBeadTextures(T);
    const contactShadowMap = createContactShadowTexture(T);
    const barcodeSource = createBarcodeStickerTexture(T, 'S01-200UL', 'SOURCE PLATE', '#0ea5c6');
    const barcodeReaction = createBarcodeStickerTexture(T, 'P01-PCR96', 'REACTION PCR', '#10b981');
    const barcodeTips = createBarcodeStickerTexture(T, 'MGI-300F-ST', '300 µL FILTER', '#14b8a6');

    return {
      // Precision powder-coated architectural pearl-titanium shell (rich tonal depth, subtle bead grain)
      cabinetBody: new T.MeshPhysicalMaterial({
        color: 0xd4dce5,
        metalness: 0.20,
        roughness: 0.30,
        clearcoat: 0.44,
        clearcoatRoughness: 0.22,
        roughnessMap: beadRoughness,
        bumpMap: beadBump,
        bumpScale: 0.16,
        envMapIntensity: 1.28,
      }),
      // Machined brushed titanium-silver lower service apron for unmistakable two-tone industrial contrast
      cabinetApron: new T.MeshPhysicalMaterial({
        color: 0xb2becb,
        metalness: 0.48,
        roughness: 0.30,
        clearcoat: 0.34,
        clearcoatRoughness: 0.24,
        roughnessMap: brushedRoughness,
        bumpMap: brushedBump,
        bumpScale: 0.22,
        envMapIntensity: 1.32,
      }),
      // Satin powder-coated pearl-white sliding sash door (crisp clearcoat reflection & bevel highlights)
      cabinetDoor: new T.MeshPhysicalMaterial({
        color: 0xe3e9f0,
        metalness: 0.14,
        roughness: 0.24,
        clearcoat: 0.58,
        clearcoatRoughness: 0.15,
        roughnessMap: beadRoughness,
        bumpMap: beadBump,
        bumpScale: 0.10,
        envMapIntensity: 1.32,
      }),
      // Recessed anodized titanium-grey side service & roof panels
      cabinetAccentMetal: new T.MeshPhysicalMaterial({
        color: 0x8d9aa8,
        metalness: 0.62,
        roughness: 0.28,
        clearcoat: 0.28,
        clearcoatRoughness: 0.22,
        roughnessMap: brushedRoughness,
        bumpMap: brushedBump,
        bumpScale: 0.20,
        envMapIntensity: 1.36,
      }),
      // Deep architectural shadow-gap seam & recessed mechanical housing
      cabinetSeamDark: new T.MeshStandardMaterial({
        color: 0x0d1218,
        metalness: 0.35,
        roughness: 0.68,
        envMapIntensity: 0.45,
      }),
      handleFinish: new T.MeshPhysicalMaterial({
        color: 0xdce3eb,
        metalness: 0.84,
        roughness: 0.18,
        clearcoat: 0.60,
        clearcoatRoughness: 0.12,
        roughnessMap: brushedRoughness,
        envMapIntensity: 1.55,
      }),
      // Architectural cool-slate anodized cleanroom chamber liner (creates dramatic contrast behind bright silver gantry!)
      cabinetInterior: new T.MeshStandardMaterial({
        color: 0x4b5866,
        metalness: 0.38,
        roughness: 0.44,
        roughnessMap: brushedRoughness,
        envMapIntensity: 0.92,
      }),
      // Automotive-grade smoked laminated PMMA safety glass with crisp specular highlight
      smokedGlass: new T.MeshPhysicalMaterial({
        color: 0x0b1520,
        metalness: 0.08,
        roughness: 0.03,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        clearcoat: 1.0,
        clearcoatRoughness: 0.025,
        reflectivity: 0.96,
        envMapIntensity: 2.6,
      }),
      screenGlassClear: new T.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.02,
        roughness: 0.04,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.75,
      }),
      trimDark: new T.MeshStandardMaterial({
        color: 0x11151c,
        metalness: 0.52,
        roughness: 0.28,
        envMapIntensity: 1.24,
      }),
      // CNC brushed 6061-T6 aluminum with subtle satin clearcoat & crisp anisotropic micro-grain
      brushedSilver: new T.MeshPhysicalMaterial({
        color: 0xd5dce4,
        metalness: 0.90,
        roughness: 0.24,
        clearcoat: 0.22,
        clearcoatRoughness: 0.26,
        roughnessMap: brushedRoughness,
        bumpMap: brushedBump,
        bumpScale: 0.26,
        envMapIntensity: 1.48,
      }),
      // Mirror-milled billet aluminum block (thermal beds, jaw carriers, pulleys)
      machinedBlockSilver: new T.MeshPhysicalMaterial({
        color: 0xe2e8ee,
        metalness: 0.94,
        roughness: 0.16,
        clearcoat: 0.30,
        clearcoatRoughness: 0.14,
        roughnessMap: brushedRoughness,
        envMapIntensity: 1.60,
      }),
      // Hard-chrome linear guideway & precision stainless shafts
      chromeRail: new T.MeshPhysicalMaterial({
        color: 0xf4f8fc,
        metalness: 0.98,
        roughness: 0.08,
        clearcoat: 0.45,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.85,
      }),
      // Type-III hard-coat matte black anodized CNC aluminum
      anodizedDark: new T.MeshPhysicalMaterial({
        color: 0x1a2028,
        metalness: 0.68,
        roughness: 0.34,
        clearcoat: 0.28,
        clearcoatRoughness: 0.28,
        roughnessMap: beadRoughness,
        bumpMap: beadBump,
        bumpScale: 0.14,
        envMapIntensity: 1.32,
      }),
      // Bead-blasted dark charcoal anodized aluminum
      anodizedCharcoal: new T.MeshPhysicalMaterial({
        color: 0x38414d,
        metalness: 0.64,
        roughness: 0.32,
        clearcoat: 0.24,
        clearcoatRoughness: 0.26,
        roughnessMap: beadRoughness,
        bumpMap: beadBump,
        bumpScale: 0.12,
        envMapIntensity: 1.30,
      }),
      // Bioer PCR anodized slate-blue chassis matching thermocycler.png
      anodizedSlateBlue: new T.MeshPhysicalMaterial({
        color: 0x5b708f,
        metalness: 0.66,
        roughness: 0.28,
        clearcoat: 0.34,
        clearcoatRoughness: 0.22,
        roughnessMap: beadRoughness,
        bumpMap: beadBump,
        bumpScale: 0.10,
        envMapIntensity: 1.44,
      }),
      // Bead-blasted gunmetal aluminum (Temp Control module housing)
      anodizedGunmetal: new T.MeshPhysicalMaterial({
        color: 0x525b66,
        metalness: 0.72,
        roughness: 0.29,
        clearcoat: 0.25,
        clearcoatRoughness: 0.24,
        roughnessMap: beadRoughness,
        bumpMap: beadBump,
        bumpScale: 0.12,
        envMapIntensity: 1.38,
      }),
      // Precision bead-blasted titanium-slate CNC deck plate (rich tonal contrast, controlled specular without bloom glare)
      deckPlate: new T.MeshPhysicalMaterial({
        color: 0x626e7c,
        metalness: 0.72,
        roughness: 0.38,
        clearcoat: 0.10,
        clearcoatRoughness: 0.36,
        roughnessMap: brushedRoughness,
        bumpMap: brushedBump,
        bumpScale: 0.20,
        envMapIntensity: 1.12,
      }),
      // Brushed 304 stainless sheet metal for 5-bay stacker walls (matching buffer_module_s5.png)
      stackWallSilver: new T.MeshPhysicalMaterial({
        color: 0xd0d8e0,
        metalness: 0.86,
        roughness: 0.27,
        clearcoat: 0.20,
        clearcoatRoughness: 0.26,
        roughnessMap: brushedRoughness,
        bumpMap: brushedBump,
        bumpScale: 0.20,
        envMapIntensity: 1.44,
      }),
      // Precision folded stainless stacker shelves
      stackShelfSilver: new T.MeshPhysicalMaterial({
        color: 0xc0c9d3,
        metalness: 0.88,
        roughness: 0.22,
        clearcoat: 0.24,
        clearcoatRoughness: 0.22,
        roughnessMap: brushedRoughness,
        envMapIntensity: 1.46,
      }),
      // Satin champagne-gold anodized aluminum locking clips (authentic metallic sheen)
      champagneClip: new T.MeshPhysicalMaterial({
        color: 0xd7c580,
        metalness: 0.72,
        roughness: 0.26,
        clearcoat: 0.28,
        clearcoatRoughness: 0.24,
        roughnessMap: brushedRoughness,
        envMapIntensity: 1.42,
      }),
      isolatorWhite: new T.MeshPhysicalMaterial({
        color: 0xe6ebf1,
        metalness: 0.06,
        roughness: 0.26,
        clearcoat: 0.32,
        clearcoatRoughness: 0.22,
      }),
      copperAccent: new T.MeshPhysicalMaterial({
        color: 0xc68550,
        metalness: 0.84,
        roughness: 0.22,
        clearcoat: 0.24,
        envMapIntensity: 1.42,
      }),
      timingBeltOrange: new T.MeshStandardMaterial({
        color: 0xc66b38,
        metalness: 0.08,
        roughness: 0.56,
        bumpMap: brushedBump,
        bumpScale: 0.24,
      }),
      rubberBlack: new T.MeshStandardMaterial({
        color: 0x14181e,
        metalness: 0.05,
        roughness: 0.82,
        bumpMap: beadBump,
        bumpScale: 0.18,
      }),
      estopRed: new T.MeshPhysicalMaterial({
        color: 0xd62424,
        metalness: 0.08,
        roughness: 0.22,
        clearcoat: 0.72,
        clearcoatRoughness: 0.16,
      }),
      estopYellow: new T.MeshStandardMaterial({
        color: 0xefc022,
        metalness: 0.08,
        roughness: 0.34,
      }),
      liquidSource: new T.MeshPhysicalMaterial({
        color: 0x00a8d6,
        metalness: 0.04,
        roughness: 0.06,
        transparent: true,
        opacity: 0.92,
        clearcoat: 1.0,
        envMapIntensity: 1.8,
      }),
      liquidReaction: new T.MeshPhysicalMaterial({
        color: 0x0ca67e,
        metalness: 0.04,
        roughness: 0.06,
        transparent: true,
        opacity: 0.88,
        clearcoat: 1.0,
        envMapIntensity: 1.8,
      }),
      // Refined optical frosted acrylic side status diffuser (nested inside machined dark aluminum channel)
      statusLedStrip: new T.MeshStandardMaterial({
        color: 0x9cf0f8,
        emissive: 0x2ec8dc,
        emissiveIntensity: 1.18,
        roughness: 0.14,
        metalness: 0.08,
      }),
      interiorLedBar: new T.MeshStandardMaterial({
        color: 0xf8fcff,
        emissive: 0xeef8ff,
        emissiveIntensity: 1.65,
        roughness: 0.18,
      }),
      uvLedBar: new T.MeshStandardMaterial({
        color: 0x3b3556,
        emissive: 0x6d4aff,
        emissiveIntensity: 0.0,
        roughness: 0.22,
      }),
      ledTemp: new T.MeshStandardMaterial({
        color: 0x4cc9f0,
        emissive: 0x1cb2e6,
        emissiveIntensity: 1.25,
        roughness: 0.2,
      }),
      ledHeat: new T.MeshStandardMaterial({
        color: 0x62d9b8,
        emissive: 0x12c98d,
        emissiveIntensity: 1.15,
        roughness: 0.2,
      }),
      ledPcr: new T.MeshStandardMaterial({
        color: 0x60a5fa,
        emissive: 0x2b74ff,
        emissiveIntensity: 1.25,
        roughness: 0.2,
      }),
      textures: {
        contactShadowMap,
        barcodeSource,
        barcodeReaction,
        barcodeTips,
        brushedRoughness,
        brushedBump,
        beadRoughness,
        beadBump,
      },
    };
  }

  return {
    createStudioEnvironment,
    createStudioBackdrop,
    createMaterialLibrary,
    createDeckLaneTexture,
    createHardwarePlaqueTexture,
  };
})();
