// Concept 3: Futuristic Sci-Fi Digital Twin Bio-Laboratory Diorama (High-Fidelity Octane-Grade Pass)
// Matches Concept 3 reference:
// - Brightly lit mottled polished concrete/terrazzo floor with 13-tap creamy frosted planar reflections & multi-source LED bounce pools
// - Sculpted 2-tone chamfered concrete architectural plinth base + floating studio ground shadow
// - Bright satin brushed-silver cleanroom wall armor with 45° faceted dark-gunmetal upper hoods, louvered return-air vents & baked cyan GI wash
// - Double-layered 45° chamfered structural ribs with vertical glowing ice-cyan light tubes
// - 45°-beveled recessed glowing frosted-glass "αLab Studio" lightbox wall + 3 chamfered lower cabinets + continuous floor cyan wash
// - Brilliant pure-white suspended rectangular LED halo ring luminaire
// - Sculpted futuristic T-sled leg workbench (silver C-frame legs, glowing cyan under-lip, twin floating 2-drawer pods, power/LAN dock)
// - Precision 16" workstation laptop running live αLab Studio desktop interface
window.OpenPrepLabRoom = (() => {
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

  function createBeveledBoxGeo(T, w, h, d, radius = 4, bevel = 2.2) {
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
      bevelSegments: 3,
      curveSegments: 8,
    });
    geo.translate(0, 0, -rd / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const u = Math.abs(w) >= Math.abs(d) ? (x + w / 2) / Math.max(1, w) : (z + d / 2) / Math.max(1, d);
        const v = (y + h / 2) / Math.max(1, h);
        uv.setXY(i, u, v);
      }
      uv.needsUpdate = true;
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createBeveledSlabGeo(T, w, h, d, radius = 12, bevel = 2.5) {
    const rw = Math.max(2, w - bevel * 2);
    const rd = Math.max(2, d - bevel * 2);
    const rh = Math.max(0.6, h - bevel * 2);
    const r = Math.min(radius, rw * 0.45, rd * 0.45);
    const shape = new T.Shape();
    shape.moveTo(-rw / 2 + r, -rd / 2);
    shape.lineTo(rw / 2 - r, -rd / 2);
    shape.quadraticCurveTo(rw / 2, -rd / 2, rw / 2, -rd / 2 + r);
    shape.lineTo(rw / 2, rd / 2 - r);
    shape.quadraticCurveTo(rw / 2, rd / 2, rw / 2 - r, rd / 2);
    shape.lineTo(-rw / 2 + r, rd / 2);
    shape.quadraticCurveTo(-rw / 2, rd / 2, -rw / 2, rd / 2 - r);
    shape.lineTo(-rw / 2, -rd / 2 + r);
    shape.quadraticCurveTo(-rw / 2, -rd / 2, -rw / 2 + r, -rd / 2);
    const geo = new T.ExtrudeGeometry(shape, {
      depth: rh,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
      curveSegments: 10,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -rh / 2, 0);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) + w / 2) / Math.max(1, w), (pos.getZ(i) + d / 2) / Math.max(1, d));
      }
      uv.needsUpdate = true;
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Faceted 45° sci-fi structural rib / buttress column (extruded along Z width, +X protrudes into room)
  // Matches reference bulkhead ribs: wide top & bottom 45° mechanical elbows tapering into clean vertical mid-shaft
  function createSciFiRibGeo(T, height, depth, width, haunchH = 340, haunchOut = 92) {
    const s = new T.Shape();
    const h2 = height / 2;
    s.moveTo(0, -h2);
    s.lineTo(depth + haunchOut, -h2);
    s.lineTo(depth + haunchOut, -h2 + haunchH * 0.36);
    s.lineTo(depth, -h2 + haunchH);
    s.lineTo(depth, h2 - haunchH);
    s.lineTo(depth + haunchOut, h2 - haunchH * 0.36);
    s.lineTo(depth + haunchOut, h2);
    s.lineTo(0, h2);
    s.closePath();
    const geo = new T.ExtrudeGeometry(s, {
      depth: width,
      bevelEnabled: true,
      bevelSize: 4.5,
      bevelThickness: 4.5,
      bevelSegments: 3,
    });
    geo.translate(0, 0, -width / 2);
    geo.computeVertexNormals();
    return geo;
  }

  // Rounded-corner flat panel geometry (XY plane, UV mapped 0..1 cleanly for lightbox display)
  function createRoundedRectGeo(T, w, h, radius = 56) {
    const r = Math.min(radius, w * 0.45, h * 0.45);
    const shape = new T.Shape();
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const geo = new T.ShapeGeometry(shape, 14);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
    }
    uv.needsUpdate = true;
    return geo;
  }

  // Faceted 45° chamfered upper cornice hood / lower vent pod (profile in XY: +X protrudes into room, extruded along Z length)
  function createFacetedPodGeo(T, length, height, depth, slopeTop = true) {
    const s = new T.Shape();
    const h2 = height / 2;
    const bevelCut = Math.min(height * 0.54, depth * 0.62);
    if (slopeTop) {
      // Lower vent plinth: vertical face with 45° chamfered top shoulder
      s.moveTo(0, -h2);
      s.lineTo(depth, -h2);
      s.lineTo(depth, h2 - bevelCut);
      s.lineTo(depth - bevelCut, h2);
      s.lineTo(0, h2);
      s.closePath();
    } else {
      // Upper cornice hood: 45° chamfered bottom underside
      s.moveTo(0, -h2);
      s.lineTo(depth - bevelCut, -h2);
      s.lineTo(depth, -h2 + bevelCut);
      s.lineTo(depth, h2);
      s.lineTo(0, h2);
      s.closePath();
    }
    const geo = new T.ExtrudeGeometry(s, {
      depth: length,
      bevelEnabled: true,
      bevelSize: 3,
      bevelThickness: 3,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -length / 2);
    geo.computeVertexNormals();
    return geo;
  }

  // True 3D Hollow Recessed Lightbox Surround Frame (outer rectangle with smooth rounded-rectangle cutout hole)
  // Extruded along +Z (depth), then rotated to sit on +X wall facing -X so the lightbox sits genuinely DEEP inside a beveled pocket!
  function createRecessedLightboxFrameGeo(T, outerW, outerH, innerW, innerH, innerR = 88, depth = 84, bevel = 12) {
    const ow2 = outerW / 2;
    const oh2 = outerH / 2;
    const shape = new T.Shape();
    shape.moveTo(-ow2, -oh2);
    shape.lineTo(ow2, -oh2);
    shape.lineTo(ow2, oh2);
    shape.lineTo(-ow2, oh2);
    shape.closePath();

    const iw2 = innerW / 2;
    const ih2 = innerH / 2;
    const r = Math.min(innerR, iw2 * 0.45, ih2 * 0.45);
    const hole = new T.Path();
    hole.moveTo(-iw2 + r, -ih2);
    hole.lineTo(iw2 - r, -ih2);
    hole.quadraticCurveTo(iw2, -ih2, iw2, -ih2 + r);
    hole.lineTo(iw2, ih2 - r);
    hole.quadraticCurveTo(iw2, ih2, iw2 - r, ih2);
    hole.lineTo(-iw2 + r, ih2);
    hole.quadraticCurveTo(-iw2, ih2, -iw2, ih2 - r);
    hole.lineTo(-iw2, -ih2 + r);
    hole.quadraticCurveTo(-iw2, -ih2, -iw2 + r, -ih2);
    shape.holes.push(hole);

    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 4,
      curveSegments: 18,
    });
    geo.computeVertexNormals();
    return geo;
  }

  // 2048x1024 Multi-Channel Backlit Typography Mask Texture for Custom GLSL SDF Lightbox Shader:
  // - R channel: razor-sharp vector "OpenPrep" letterform alpha
  // - G channel: tight optical backlit diffusion directly hugging each letter stroke
  // - B channel: soft wider frosted-glass subsurface aura around typography
  function createLightboxTextMaskTexture(T, maxAniso = 8) {
    const W = 2048;
    const H = 1024;
    const sharpCanvas = makeCanvas(W, H, (ctx, w, h) => {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "500 224px 'SF Pro Display', 'Inter', 'Helvetica Neue', system-ui, -apple-system, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("OpenPrep", w * 0.5, h * 0.50);
    });
    const tightCanvas = makeCanvas(W / 2, H / 2, (ctx, w, h) => {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, w, h);
      ctx.filter = "blur(6px)";
      ctx.drawImage(sharpCanvas, 0, 0, w, h);
      ctx.filter = "none";
    });
    const wideCanvas = makeCanvas(W / 4, H / 4, (ctx, w, h) => {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, w, h);
      ctx.filter = "blur(10px)";
      ctx.drawImage(sharpCanvas, 0, 0, w, h);
      ctx.filter = "none";
    });

    // Pack R=sharp, G=tight halo, B=wide aura into one texture (one GPU sample per pixel!)
    const packed = makeCanvas(W, H, (ctx, w, h) => {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      const tmp = document.createElement("canvas");
      tmp.width = w;
      tmp.height = h;
      const tctx = tmp.getContext("2d");

      // Red channel: sharp vector text
      tctx.globalCompositeOperation = "source-over";
      tctx.clearRect(0, 0, w, h);
      tctx.drawImage(sharpCanvas, 0, 0);
      tctx.globalCompositeOperation = "multiply";
      tctx.fillStyle = "#ff0000";
      tctx.fillRect(0, 0, w, h);
      ctx.drawImage(tmp, 0, 0);

      // Green channel: tight backlit halo
      tctx.globalCompositeOperation = "source-over";
      tctx.clearRect(0, 0, w, h);
      tctx.drawImage(tightCanvas, 0, 0, w, h);
      tctx.globalCompositeOperation = "multiply";
      tctx.fillStyle = "#00ff00";
      tctx.fillRect(0, 0, w, h);
      ctx.drawImage(tmp, 0, 0);

      // Blue channel: wide subsurface frosted aura
      tctx.globalCompositeOperation = "source-over";
      tctx.clearRect(0, 0, w, h);
      tctx.drawImage(wideCanvas, 0, 0, w, h);
      tctx.globalCompositeOperation = "multiply";
      tctx.fillStyle = "#0000ff";
      tctx.fillRect(0, 0, w, h);
      ctx.drawImage(tmp, 0, 0);

      ctx.globalCompositeOperation = "source-over";
    });

    const tex = new T.CanvasTexture(packed);
    tex.colorSpace = T.NoColorSpace; // Linear mask channels!
    tex.anisotropy = Math.min(8, maxAniso || 8);
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    return tex;
  }

  // Architectural large-format polished micro-cement concrete slab textures (4x4 clean slabs + broad soft troweled patina)
  // Avoids tight noisy swirls; delivers the smooth satin concrete slab look from Concept 3!
  function createPolishedConcreteFloorTextures(T) {
    const perm = new Uint8Array(512);
    let seed = 4093;
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const j = seed % (i + 1);
      const tmp = p[i]; p[i] = p[j]; p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + (b - a) * t;
    function vnoise(x, y, period) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = fade(x - xi);
      const yf = fade(y - yi);
      const x0 = ((xi % period) + period) % period;
      const y0 = ((yi % period) + period) % period;
      const x1 = (x0 + 1) % period;
      const y1 = (y0 + 1) % period;
      const aa = perm[(perm[x0 & 255] + (y0 & 255)) & 255] / 255;
      const ba = perm[(perm[x1 & 255] + (y0 & 255)) & 255] / 255;
      const ab = perm[(perm[x0 & 255] + (y1 & 255)) & 255] / 255;
      const bb = perm[(perm[x1 & 255] + (y1 & 255)) & 255] / 255;
      return lerp(lerp(aa, ba, xf), lerp(ab, bb, xf), yf);
    }
    function fbmBroad(u, v) {
      let val = 0, amp = 0.56, freq = 2;
      for (let o = 0; o < 4; o++) {
        val += vnoise(u * freq, v * freq, freq) * amp;
        freq *= 2;
        amp *= 0.46;
      }
      return val;
    }

    const size = 512;
    const albedoCanvas = document.createElement("canvas");
    albedoCanvas.width = size;
    albedoCanvas.height = size;
    const actx = albedoCanvas.getContext("2d");
    const aImg = actx.createImageData(size, size);

    const roughCanvas = document.createElement("canvas");
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rctx = roughCanvas.getContext("2d");
    const rImg = rctx.createImageData(size, size);

    // Subtle per-slab tonal offset for 4x4 architectural concrete tiles
    const tileTone = [
      0.012, -0.015, 0.008, -0.01,
      -0.01, 0.016, -0.012, 0.014,
      0.014, -0.008, 0.018, -0.014,
      -0.012, 0.01, -0.015, 0.008,
    ];

    for (let y = 0; y < size; y++) {
      const v = y / size;
      const ty = Math.min(3, Math.floor(v * 4));
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const tx = Math.min(3, Math.floor(u * 4));
        const slabShift = tileTone[ty * 4 + tx];

        // Gentle broad troweled concrete cloudiness (no tight marble swirls!)
        const broad = fbmBroad(u + 0.13, v + 0.27);
        const medium = fbmBroad(u * 2.0 + 0.53, v * 2.0 + 0.19);
        const fineGrain = vnoise(u * 64, v * 64, 64);

        // Smooth medium-dark slate-concrete tonal palette (sRGB ~54..118)
        const tone = Math.max(0.08, Math.min(0.88, 0.28 + slabShift + (broad - 0.5) * 0.26 + (medium - 0.5) * 0.11 + (fineGrain - 0.5) * 0.035));
        const r = Math.round(tone * 188 + 20);
        const g = Math.round(tone * 198 + 23);
        const b = Math.round(tone * 208 + 27);

        const idx = (y * size + x) * 4;
        aImg.data[idx] = Math.min(255, r);
        aImg.data[idx + 1] = Math.min(255, g);
        aImg.data[idx + 2] = Math.min(255, b);
        aImg.data[idx + 3] = 255;

        // Smooth satin concrete gloss variation + ultra-gentle troweled micro-slope
        const gloss = Math.max(0.15, Math.min(0.95, 0.54 + (broad - 0.48) * 0.58 + (medium - 0.5) * 0.22));
        const sx = Math.max(0, Math.min(1, 0.5 + (medium - 0.5) * 0.42));
        const sy = Math.max(0, Math.min(1, 0.5 + (broad - 0.5) * 0.42));
        rImg.data[idx] = Math.round(gloss * 255);
        rImg.data[idx + 1] = Math.round(sx * 255);
        rImg.data[idx + 2] = Math.round(sy * 255);
        rImg.data[idx + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);
    rctx.putImageData(rImg, 0, 0);

    // Crisp hairline 4x4 concrete slab expansion joints + subtle bevel highlight
    const step = size / 4;
    actx.strokeStyle = "rgba(8, 12, 18, 0.72)";
    actx.lineWidth = 1.4;
    for (let i = 0; i <= 4; i++) {
      const pos = Math.round(i * step) + 0.5;
      actx.beginPath();
      actx.moveTo(pos, 0); actx.lineTo(pos, size);
      actx.moveTo(0, pos); actx.lineTo(size, pos);
      actx.stroke();
    }
    actx.strokeStyle = "rgba(210, 228, 244, 0.14)";
    actx.lineWidth = 0.9;
    for (let i = 0; i < 4; i++) {
      const pos = Math.round(i * step) + 1.5;
      actx.beginPath();
      actx.moveTo(pos, 0); actx.lineTo(pos, size);
      actx.moveTo(0, pos); actx.lineTo(size, pos);
      actx.stroke();
    }

    const albedoTex = new T.CanvasTexture(albedoCanvas);
    albedoTex.colorSpace = T.SRGBColorSpace;
    albedoTex.wrapS = albedoTex.wrapT = T.RepeatWrapping;
    albedoTex.anisotropy = 8;

    const roughSlopeTex = new T.CanvasTexture(roughCanvas);
    roughSlopeTex.wrapS = roughSlopeTex.wrapT = T.RepeatWrapping;
    roughSlopeTex.anisotropy = 4;

    return { albedoTex, roughSlopeTex };
  }

  // Brushed bright silver-grey cleanroom armor wall texture WITH baked cyan top/bottom LED grazing wash (Octane GI look!)
  function createCleanroomArmorTexture(T) {
    const canvas = makeCanvas(512, 1024, (ctx, w, h) => {
      // Bright satin brushed silver-grey base matching Concept 3's end wall panels
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, "#a6b3c0");
      grad.addColorStop(0.11, "#cde4ee"); // Crisp cyan-white GI bounce right under upper hood LED
      grad.addColorStop(0.26, "#a4b1be");
      grad.addColorStop(0.72, "#8e9ba9");
      grad.addColorStop(0.86, "#abc9d6"); // Soft cyan GI wash above sloped lower vent shoulder
      grad.addColorStop(1.0, "#707c8a");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle vertical brushed aluminum grain
      let seed = 5519;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let x = 0; x < w; x += 2) {
        const a = 0.010 + rand() * 0.016;
        ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(12,18,26,${a})`;
        ctx.fillRect(x, 0, 1.5, h);
      }
      // Crisp recessed vertical center architectural panel seam (signature detail on both end walls!)
      ctx.fillStyle = "rgba(18, 26, 36, 0.44)";
      ctx.fillRect(w * 0.5 - 2, 0, 4, h);
      ctx.fillStyle = "rgba(235, 248, 255, 0.18)";
      ctx.fillRect(w * 0.5 + 2, 0, 2, h);
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Fine dark obsidian-slate countertop textures (fast DataTexture generation, zero fillRect overhead)
  function createCountertopTextures(T) {
    const size = 256;
    const colorBytes = new Uint8Array(size * size * 4);
    const roughBytes = new Uint8Array(size * size * 4);
    let seed = 7731;
    for (let i = 0; i < colorBytes.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n1 = (seed >>> 24) / 255;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n2 = (seed >>> 24) / 255;
      const delta = n1 < 0.08 ? (n2 > 0.45 ? 6 : -5) : 0;
      colorBytes[i] = Math.max(0, Math.min(255, 28 + delta));
      colorBytes[i + 1] = Math.max(0, Math.min(255, 35 + delta));
      colorBytes[i + 2] = Math.max(0, Math.min(255, 45 + delta));
      colorBytes[i + 3] = 255;

      const rv = 84 + Math.round(n2 * 24);
      roughBytes[i] = roughBytes[i + 1] = roughBytes[i + 2] = rv;
      roughBytes[i + 3] = 255;
    }
    const map = new T.DataTexture(colorBytes, size, size);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(3, 2);
    map.anisotropy = 4;
    map.needsUpdate = true;

    const roughnessMap = new T.DataTexture(roughBytes, size, size);
    roughnessMap.wrapS = roughnessMap.wrapT = T.RepeatWrapping;
    roughnessMap.repeat.set(3, 2);
    roughnessMap.anisotropy = 4;
    roughnessMap.needsUpdate = true;
    return { map, roughnessMap };
  }

  function createKeyboardTexture(T) {
    const canvas = makeCanvas(1024, 440, (ctx, w, h) => {
      roundRect(ctx, 0, 0, w, h, 14);
      ctx.fillStyle = "#0e131b";
      ctx.fill();
      const rows = [
        { count: 14, h: 40, widths: [1.3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.3] },
        { count: 14, h: 56, widths: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.6] },
        { count: 14, h: 56, widths: [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.1] },
        { count: 13, h: 56, widths: [1.8, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.8] },
        { count: 12, h: 56, widths: [2.3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.3] },
        { count: 9, h: 58, widths: [1.1, 1.1, 1.1, 1.4, 5.2, 1.4, 1.1, 1.1, 1.1] },
      ];
      const padX = 18;
      const gap = 8;
      let y = 18;
      for (const row of rows) {
        const totalUnits = row.widths.reduce((a, b) => a + b, 0);
        const usableW = w - padX * 2 - gap * (row.widths.length - 1);
        const unitW = usableW / totalUnits;
        let x = padX;
        for (const uw of row.widths) {
          const kw = uw * unitW;
          roundRect(ctx, x - 1, y - 1, kw + 2, row.h + 2, 7);
          ctx.fillStyle = "rgba(160, 232, 248, 0.14)";
          ctx.fill();
          roundRect(ctx, x, y, kw, row.h, 6);
          ctx.fillStyle = "#19202a";
          ctx.fill();
          ctx.strokeStyle = "rgba(220, 238, 250, 0.10)";
          ctx.lineWidth = 1;
          ctx.stroke();
          x += kw + gap;
        }
        y += row.h + gap + 2;
      }
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function createSoftShadowTex(T) {
    const canvas = makeCanvas(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.06, w / 2, h / 2, w * 0.49);
      grad.addColorStop(0, "rgba(2, 5, 10, 0.72)");
      grad.addColorStop(0.5, "rgba(2, 5, 10, 0.34)");
      grad.addColorStop(1, "rgba(2, 5, 10, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    });
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  // High-DPI live αLab Studio desktop screen renderer (1280 x 800)
  function paintAlabStudioScreen(ctx, s, ui = {}) {
    const W = 1280;
    const H = 800;

    const deskBg = ctx.createLinearGradient(0, 0, W, H);
    deskBg.addColorStop(0, "#07101c");
    deskBg.addColorStop(0.5, "#0a1728");
    deskBg.addColorStop(1, "#07111e");
    ctx.fillStyle = deskBg;
    ctx.fillRect(0, 0, W, H);

    const winX = 12;
    const winY = 12;
    const winW = W - 24;
    const winH = H - 24;
    roundRect(ctx, winX, winY, winW, winH, 14);
    ctx.fillStyle = "#0b1422";
    ctx.fill();
    ctx.strokeStyle = "rgba(86, 198, 232, 0.24)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const done = s.index >= s.steps.length;
    const running = Boolean(ui.playing);
    const paused = !running && s.elapsed > 0 && !done;
    const green = "#22e5c5";
    const sky = "#38bdf8";
    const blue = "#1d8cff";
    const amber = "#f5b841";
    const ink = "#eaf4fc";
    const sub = "#8ea8bf";
    const muted = "#5d768c";
    const panelBg = "#111d2e";
    const cardBg = "#162438";
    const border = "rgba(110, 196, 234, 0.16)";

    function pill(x, y, w, h, color, text, alpha = 0.2) {
      roundRect(ctx, x, y, w, h, h / 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.font = "600 14px system-ui, 'PingFang SC', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    ctx.fillStyle = "#0f1b2c";
    roundRect(ctx, winX + 1, winY + 1, winW - 2, 54, 13);
    ctx.fill();
    ctx.fillStyle = "#0f1b2c";
    ctx.fillRect(winX + 1, winY + 34, winW - 2, 22);
    ctx.fillStyle = border;
    ctx.fillRect(winX + 1, winY + 55, winW - 2, 1.5);

    for (const [idx, col] of ["#ff5f57", "#febc2e", "#28c840"].entries()) {
      ctx.beginPath();
      ctx.arc(winX + 26 + idx * 20, winY + 28, 6, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    }

    roundRect(ctx, winX + 94, winY + 12, 32, 32, 8);
    const brandGrad = ctx.createLinearGradient(winX + 94, winY + 12, winX + 126, winY + 44);
    brandGrad.addColorStop(0, green);
    brandGrad.addColorStop(1, sky);
    ctx.fillStyle = brandGrad;
    ctx.fill();
    ctx.fillStyle = "#06111c";
    ctx.font = "800 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("OP", winX + 110, winY + 28);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    ctx.fillStyle = ink;
    ctx.font = "700 18px system-ui, -apple-system, sans-serif";
    ctx.fillText("OpenPrep", winX + 136, winY + 34);
    ctx.fillStyle = muted;
    ctx.font = "500 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("v2.4  /  Protocol Designer  /  八通道移液与模块联动.openprep", winX + 236, winY + 33);

    const statusLabel = running ? "● 协议推演中" : paused ? "● 已暂停" : done ? "● 推演完成" : "● 本地编辑";
    const statusCol = running ? sky : paused ? amber : green;
    pill(winX + winW - 350, winY + 14, 134, 28, statusCol, statusLabel, 0.18);
    pill(winX + winW - 204, winY + 14, 184, 28, sky, "离线工作区 · 独立运行", 0.16);

    const railW = 62;
    ctx.fillStyle = "#0d1726";
    ctx.fillRect(winX + 1, winY + 57, railW, winH - 58);
    ctx.fillStyle = border;
    ctx.fillRect(winX + railW, winY + 57, 1.5, winH - 58);

    const railIcons = [
      { sym: "⊞", active: true },
      { sym: "◈", active: false },
      { sym: "◫", active: false },
      { sym: "⚡", active: false },
      { sym: "⚙", active: false },
    ];
    railIcons.forEach((it, idx) => {
      const iy = winY + 80 + idx * 62;
      if (it.active) {
        roundRect(ctx, winX + 10, iy - 4, 42, 42, 10);
        ctx.fillStyle = "rgba(34, 229, 197, 0.16)";
        ctx.fill();
        ctx.fillStyle = green;
        roundRect(ctx, winX + 2, iy + 5, 4, 24, 2);
        ctx.fill();
      }
      ctx.fillStyle = it.active ? green : muted;
      ctx.font = "600 22px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(it.sym, winX + 31, iy + 17);
    });
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    const leftX = winX + railW + 14;
    const leftY = winY + 72;
    const leftW = 276;
    const bodyH = winH - 118;

    roundRect(ctx, leftX, leftY, leftW, bodyH, 10);
    ctx.fillStyle = panelBg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = sky;
    ctx.font = "700 12px ui-monospace, monospace";
    ctx.fillText("PROTOCOL WORKFLOW", leftX + 16, leftY + 26);
    ctx.fillStyle = ink;
    ctx.font = "700 17px system-ui, 'PingFang SC', sans-serif";
    ctx.fillText("实验流程编排", leftX + 16, leftY + 50);

    const stages = [
      { name: "1. 堆栈取板扫码", tag: "S-5 → 3-1", range: [0, 12] },
      { name: "2. 灵活八通道移液", tag: "3-2 → 3-1", range: [12, 45] },
      { name: "3. 加热振荡混匀", tag: "2-2 · 450rpm", range: [45, 56] },
      { name: "4. 博日 PCR 扩增", tag: "4-1 · 2 CYC", range: [56, 65] },
      { name: "5. 反应板回库归位", tag: "4-1 → S-5", range: [65, 999] },
    ];
    stages.forEach((st, idx) => {
      const sy = leftY + 68 + idx * 62;
      const isCur = !done && s.index >= st.range[0] && s.index < st.range[1];
      const isDone = done || s.index >= st.range[1];
      roundRect(ctx, leftX + 12, sy, leftW - 24, 52, 8);
      ctx.fillStyle = isCur ? "rgba(34, 229, 197, 0.14)" : cardBg;
      ctx.fill();
      ctx.strokeStyle = isCur ? green : isDone ? "rgba(34,229,197,0.28)" : border;
      ctx.lineWidth = isCur ? 1.8 : 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(leftX + 28, sy + 26, 5, 0, Math.PI * 2);
      ctx.fillStyle = isCur ? green : isDone ? sky : muted;
      ctx.fill();

      ctx.fillStyle = isCur ? "#ffffff" : ink;
      ctx.font = `${isCur ? "700" : "500"} 14px system-ui, 'PingFang SC', sans-serif`;
      ctx.fillText(st.name, leftX + 42, sy + 23);
      ctx.fillStyle = isCur ? green : sub;
      ctx.font = "500 12px ui-monospace, monospace";
      ctx.fillText(st.tag, leftX + 42, sy + 41);
    });

    const curStepTitle = done ? "全部步骤执行完成" : (s.steps[s.index]?.title || "等待开始运行");
    const stepBoxY = leftY + 392;
    roundRect(ctx, leftX + 12, stepBoxY, leftW - 24, bodyH - 404, 8);
    ctx.fillStyle = "#0c1624";
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = green;
    ctx.font = "700 11px ui-monospace, monospace";
    ctx.fillText(`STEP ${Math.min(s.index + 1, s.steps.length)} / ${s.steps.length}`, leftX + 24, stepBoxY + 24);
    ctx.fillStyle = ink;
    ctx.font = "600 14px system-ui, 'PingFang SC', sans-serif";
    ctx.fillText(curStepTitle, leftX + 24, stepBoxY + 50, leftW - 48);

    const progress = Math.max(
      0,
      Math.min(1, (s.index + s.time / (s.steps[s.index]?.duration || 1)) / Math.max(1, s.steps.length)),
    );
    roundRect(ctx, leftX + 24, stepBoxY + 72, leftW - 48, 9, 4.5);
    ctx.fillStyle = "#1d2c40";
    ctx.fill();
    if (progress > 0) {
      const pw = Math.max(10, (leftW - 48) * progress);
      roundRect(ctx, leftX + 24, stepBoxY + 72, pw, 9, 4.5);
      const pg = ctx.createLinearGradient(leftX + 24, 0, leftX + 24 + pw, 0);
      pg.addColorStop(0, sky);
      pg.addColorStop(1, green);
      ctx.fillStyle = pg;
      ctx.fill();
    }

    ctx.fillStyle = sub;
    ctx.font = "500 12px ui-monospace, monospace";
    ctx.fillText(`ELAPSED  ${s.elapsed.toFixed(1)} s`, leftX + 24, stepBoxY + 108);
    ctx.fillText(`PROGRESS ${Math.round(progress * 100)}%`, leftX + 24, stepBoxY + 130);
    ctx.fillText(`PLATE    P01 @ ${s.plate === "grip" ? "GRIPPER" : String(s.plate).toUpperCase()}`, leftX + 24, stepBoxY + 152);

    const midX = leftX + leftW + 14;
    const midY = leftY;
    const midW = 564;

    roundRect(ctx, midX, midY, midW, bodyH, 10);
    ctx.fillStyle = panelBg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = sky;
    ctx.font = "700 12px ui-monospace, monospace";
    ctx.fillText("OPENPREP DECK TOPOLOGY · DIGITAL TWIN", midX + 18, midY + 26);
    ctx.fillStyle = ink;
    ctx.font = "700 17px system-ui, 'PingFang SC', sans-serif";
    ctx.fillText("OpenPrep 台面与 5 位堆栈实时映射", midX + 18, midY + 50);

    const canvasX = midX + 16;
    const canvasY = midY + 66;
    const canvasW = midW - 32;
    const canvasH = bodyH - 84;
    roundRect(ctx, canvasX, canvasY, canvasW, canvasH, 10);
    ctx.fillStyle = "#0a1320";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
    ctx.stroke();

    ctx.fillStyle = "rgba(120, 185, 225, 0.12)";
    for (let gy = canvasY + 20; gy < canvasY + canvasH - 12; gy += 28) {
      for (let gx = canvasX + 20; gx < canvasX + canvasW - 12; gx += 28) {
        ctx.fillRect(gx, gy, 2, 2);
      }
    }

    ctx.fillStyle = sub;
    ctx.font = "600 12px ui-monospace, monospace";
    ctx.fillText("REAR STACKER BANK (S-1 ~ S-5)", canvasX + 18, canvasY + 28);
    const stW = 92;
    const stH = 56;
    const stGap = 10;
    for (let i = 0; i < 5; i++) {
      const bayId = `s-${i + 1}`;
      const bx = canvasX + 18 + i * (stW + stGap);
      const by = canvasY + 38;
      const isP01Here = String(s.plate || "").startsWith(bayId);
      roundRect(ctx, bx, by, stW, stH, 7);
      ctx.fillStyle = isP01Here ? "rgba(34, 229, 197, 0.22)" : "#132032";
      ctx.fill();
      ctx.strokeStyle = isP01Here ? green : "rgba(110, 185, 225, 0.22)";
      ctx.lineWidth = isP01Here ? 2 : 1;
      ctx.stroke();

      ctx.fillStyle = isP01Here ? green : ink;
      ctx.font = "700 13px ui-monospace, monospace";
      ctx.fillText(`S-${i + 1}`, bx + 10, by + 22);
      ctx.fillStyle = isP01Here ? "#ffffff" : muted;
      ctx.font = "500 11px system-ui, 'PingFang SC', sans-serif";
      ctx.fillText(isP01Here ? "P01 反应板" : ["空置", "3 块耗材", "2 块耗材", "3 块耗材", "就绪"][i], bx + 10, by + 42);
    }

    ctx.fillStyle = sub;
    ctx.font = "600 12px ui-monospace, monospace";
    ctx.fillText("4×4 DECK LANES (LANE 1 ~ LANE 4)", canvasX + 18, canvasY + 122);
    const slotLabels = {
      "1-2": { name: "300µL 吸头盒", accent: "#14b8a6" },
      "1-3": { name: "1.3mL 深孔板", accent: "#64748b" },
      "1-4": { name: "废料槽", accent: "#475569" },
      "2-2": { name: "加热振荡", accent: "#22e5c5" },
      "3-1": { name: "反应工作位", accent: "#38bdf8" },
      "3-2": { name: "温控源板", accent: "#0ea5e9" },
      "4-1": { name: "博日 PCR", accent: "#60a5fa" },
    };
    const cellW = 114;
    const cellH = 82;
    const gapX = 14;
    const gapY = 12;
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        const key = `${col + 1}-${4 - row}`;
        const cx = canvasX + 18 + col * (cellW + gapX);
        const cy = canvasY + 134 + row * (cellH + gapY);
        const meta = slotLabels[key];
        const hasPlate = s.plate === key;

        roundRect(ctx, cx, cy, cellW, cellH, 8);
        ctx.fillStyle = hasPlate
          ? "rgba(34, 229, 197, 0.24)"
          : meta
            ? "rgba(24, 41, 64, 0.92)"
            : "#101a28";
        ctx.fill();
        ctx.strokeStyle = hasPlate
          ? green
          : meta
            ? meta.accent
            : "rgba(95, 140, 175, 0.18)";
        ctx.lineWidth = hasPlate ? 2.2 : 1.2;
        ctx.stroke();

        ctx.fillStyle = hasPlate ? green : sub;
        ctx.font = "700 12px ui-monospace, monospace";
        ctx.fillText(key, cx + 10, cy + 20);

        if (hasPlate) {
          roundRect(ctx, cx + cellW - 42, cy + 7, 34, 18, 4);
          ctx.fillStyle = green;
          ctx.fill();
          ctx.fillStyle = "#06131f";
          ctx.font = "700 11px ui-monospace, monospace";
          ctx.textAlign = "center";
          ctx.fillText("P01", cx + cellW - 25, cy + 20);
          ctx.textAlign = "left";
        }

        if (key === "1-2" || key === "3-2" || hasPlate) {
          const dotCol = key === "1-2" ? "#14b8a6" : key === "3-2" ? "#38bdf8" : green;
          ctx.fillStyle = dotCol;
          for (let wy = 0; wy < 3; wy++) {
            for (let wx = 0; wx < 6; wx++) {
              ctx.beginPath();
              ctx.arc(cx + 16 + wx * 15, cy + 36 + wy * 10, 2.3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        ctx.fillStyle = meta || hasPlate ? ink : muted;
        ctx.font = "500 12px system-ui, 'PingFang SC', sans-serif";
        ctx.fillText(meta ? meta.name : "空位", cx + 10, cy + cellH - 10);
      }
    }

    const toolName = s.tool === "grip" ? "侧向抓手活跃 · GRIPPER" : "灵活八通道移液器 · FLEX-8";
    pill(canvasX + 18, canvasY + canvasH - 42, 236, 28, s.tool === "grip" ? sky : green, toolName, 0.18);
    if (s.scannedBarcode) {
      pill(canvasX + 268, canvasY + canvasH - 42, 196, 28, amber, `BARCODE: ${s.scannedBarcode}`, 0.18);
    }

    const rightX = midX + midW + 14;
    const rightY = leftY;
    const rightW = winX + winW - rightX - 14;

    roundRect(ctx, rightX, rightY, rightW, bodyH, 10);
    ctx.fillStyle = panelBg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = sky;
    ctx.font = "700 12px ui-monospace, monospace";
    ctx.fillText("LIVE DEVICE TELEMETRY", rightX + 16, rightY + 26);
    ctx.fillStyle = ink;
    ctx.font = "700 17px system-ui, 'PingFang SC', sans-serif";
    ctx.fillText("硬件模块与通道监控", rightX + 16, rightY + 50);

    const modCards = [
      { slot: "3-2", name: "温控模块", val: `${s.temp.toFixed(1)} °C`, sub: "源板预冷", color: sky, active: Math.abs(s.temp - 22) > 0.5 },
      { slot: "2-2", name: "加热振荡", val: `${s.heat.toFixed(1)} °C · ${Math.round(s.rpm)} rpm`, sub: s.rpm > 0 ? "振荡中" : "待机", color: green, active: s.rpm > 0 || s.heat > 25 },
      { slot: "4-1", name: "博日 PCR", val: `${s.pcr.toFixed(1)} °C · ${s.cycle}/2 CYC`, sub: s.lid === 0 ? "热盖闭合" : "热盖打开", color: blue, active: s.cycle > 0 || s.pcr > 30 },
    ];
    modCards.forEach((m, idx) => {
      const cy = rightY + 68 + idx * 82;
      roundRect(ctx, rightX + 14, cy, rightW - 28, 70, 8);
      ctx.fillStyle = cardBg;
      ctx.fill();
      ctx.strokeStyle = m.active ? m.color : border;
      ctx.lineWidth = m.active ? 1.6 : 1;
      ctx.stroke();

      ctx.fillStyle = m.color;
      ctx.font = "700 12px ui-monospace, monospace";
      ctx.fillText(m.slot, rightX + 26, cy + 23);
      ctx.fillStyle = ink;
      ctx.font = "600 14px system-ui, 'PingFang SC', sans-serif";
      ctx.fillText(m.name, rightX + 62, cy + 23);
      ctx.fillStyle = sub;
      ctx.font = "500 12px system-ui, 'PingFang SC', sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(m.sub, rightX + rightW - 26, cy + 23);
      ctx.textAlign = "left";

      ctx.fillStyle = "#ffffff";
      ctx.font = "700 18px ui-monospace, monospace";
      ctx.fillText(m.val, rightX + 26, cy + 53);
    });

    const chBoxY = rightY + 324;
    roundRect(ctx, rightX + 14, chBoxY, rightW - 28, 224, 8);
    ctx.fillStyle = "#0c1624";
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = sky;
    ctx.font = "700 12px ui-monospace, monospace";
    ctx.fillText("FLEX-8 CHANNELS (CH1–CH8)", rightX + 26, chBoxY + 24);

    const barAreaW = rightW - 56;
    const barSlotW = barAreaW / 8;
    for (let i = 0; i < 8; i++) {
      const ch = s.channels[i];
      const bx = rightX + 28 + i * barSlotW;
      const trackY = chBoxY + 42;
      const trackH = 128;
      roundRect(ctx, bx + 4, trackY, barSlotW - 10, trackH, 5);
      ctx.fillStyle = ch?.enabled ? "#17263a" : "#101a28";
      ctx.fill();

      const frac = ch ? Math.min(1, Math.max(0, (ch.liquid || ch.dst || 0) / 80)) : 0;
      if (ch?.enabled && (frac > 0.02 || ch.tip)) {
        const fh = Math.max(10, trackH * Math.max(0.12, frac));
        roundRect(ctx, bx + 5, trackY + trackH - fh, barSlotW - 12, fh, 4);
        ctx.fillStyle = ch.liquid > 0 ? sky : green;
        ctx.fill();
      }
      ctx.fillStyle = ch?.enabled ? ink : muted;
      ctx.font = "600 11px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`C${i + 1}`, bx + barSlotW / 2 - 1, trackY + trackH + 18);
      ctx.fillStyle = ch?.tip ? green : muted;
      ctx.fillText(ch?.tip ? "●" : "○", bx + barSlotW / 2 - 1, trackY + trackH + 34);
    }
    ctx.textAlign = "left";

    const footY = rightY + 562;
    roundRect(ctx, rightX + 14, footY, rightW - 28, bodyH - 574, 8);
    ctx.fillStyle = "rgba(86, 198, 255, 0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(86, 198, 255, 0.28)";
    ctx.stroke();
    ctx.fillStyle = sky;
    ctx.font = "700 12px ui-monospace, monospace";
    ctx.fillText("LOCAL WORKSPACE · STANDALONE", rightX + 26, footY + 30, rightW - 52);
    ctx.fillStyle = sub;
    ctx.font = "500 13px system-ui, 'PingFang SC', sans-serif";
    ctx.fillText("独立离线协议编辑 · 未连接外部设备", rightX + 26, footY + 56, rightW - 52);

    ctx.fillStyle = "#0c1523";
    ctx.fillRect(winX + 2, winY + winH - 34, winW - 4, 32);
    ctx.fillStyle = border;
    ctx.fillRect(winX + 2, winY + winH - 34, winW - 4, 1);
    ctx.fillStyle = muted;
    ctx.font = "500 12px ui-monospace, monospace";
    ctx.fillText("OpenPrep Desktop · Standalone Protocol Designer", winX + 20, winY + winH - 13);
    ctx.textAlign = "right";
    ctx.fillStyle = sub;
    ctx.fillText("LOCAL MODE  ·  OPENPREP STUDIO", winX + winW - 20, winY + winH - 13);
    ctx.textAlign = "left";
  }

  // High-DPI live OpenPrep Pad tablet dashboard renderer (768 x 560)
  function paintOpenPrepPadScreen(ctx, s, ui = {}) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const total = Math.max(1, s.steps.length);
    const stepIdx = Math.min(s.index, total - 1);
    const curStep = s.steps[stepIdx] || { title: "系统待机", detail: "准备就绪" };
    const pct = Math.max(0, Math.min(1, s.index / total));
    const running = Boolean(ui.playing) && s.index < total;

    // Deep sapphire tablet wallpaper gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#08121e");
    bg.addColorStop(0.55, "#0d1b2d");
    bg.addColorStop(1, "#07101b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle ambient cyan radial glow
    const glow = ctx.createRadialGradient(W * 0.25, H * 0.22, 10, W * 0.28, H * 0.28, W * 0.52);
    glow.addColorStop(0, "rgba(44, 224, 210, 0.16)");
    glow.addColorStop(1, "rgba(8, 18, 30, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Top iPadOS-style status bar
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
    ctx.fillRect(0, 0, W, 44);
    ctx.fillStyle = "#e8f6ff";
    ctx.font = "700 17px system-ui, -apple-system, sans-serif";
    ctx.fillText("OpenPrep Pad", 26, 28);

    ctx.fillStyle = "rgba(170, 212, 236, 0.85)";
    ctx.font = "600 14px ui-monospace, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${running ? "RUNNING" : "STANDBY"}  ·  98%`, W - 26, 27);
    ctx.textAlign = "left";

    // Left glass hero card: Radial progress ring + active step
    const leftX = 24;
    const cardY = 64;
    const leftW = 310;
    const cardH = 446;
    roundRect(ctx, leftX, cardY, leftW, cardH, 22);
    ctx.fillStyle = "rgba(20, 36, 56, 0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(160, 226, 255, 0.26)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const cx = leftX + leftW / 2;
    const cy = cardY + 148;
    const rr = 82;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(130, 196, 234, 0.18)";
    ctx.lineWidth = 14;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.06, pct));
    ctx.strokeStyle = running ? "#22e5c5" : "#4cc3ff";
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 38px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(pct * 100)}%`, cx, cy + 8);
    ctx.fillStyle = "#8fc4e2";
    ctx.font = "600 13px ui-monospace, Menlo, monospace";
    ctx.fillText(`STEP ${Math.min(s.index + 1, total)} / ${total}`, cx, cy + 34);

    // Step title block
    ctx.textAlign = "left";
    ctx.fillStyle = "#76e8d8";
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.fillText("当前步骤", leftX + 24, cardY + 286);
    ctx.fillStyle = "#f2f9ff";
    ctx.font = "700 21px system-ui, 'PingFang SC', sans-serif";
    ctx.fillText(curStep.title.slice(0, 14), leftX + 24, cardY + 320, leftW - 48);
    ctx.fillStyle = "#95b8d2";
    ctx.font = "500 15px ui-monospace, Menlo, monospace";
    ctx.fillText(`ELAPSED  ${s.elapsed.toFixed(1)} s`, leftX + 24, cardY + 358);

    // Quick status pill at bottom of left card
    roundRect(ctx, leftX + 22, cardY + 382, leftW - 44, 42, 14);
    ctx.fillStyle = running ? "rgba(34, 229, 197, 0.22)" : "rgba(76, 195, 255, 0.16)";
    ctx.fill();
    ctx.strokeStyle = running ? "rgba(34, 229, 197, 0.55)" : "rgba(128, 214, 255, 0.42)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#e8fdff";
    ctx.font = "600 15px system-ui, 'PingFang SC', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(running ? "● 自动化流程运行中" : "● 实验台监控就绪", cx, cardY + 408);
    ctx.textAlign = "left";

    // Right column: 3 live module telemetry cards + 8-channel bar strip
    const rightX = leftX + leftW + 20;
    const rightW = W - rightX - 24;
    const modCards = [
      { label: "3-2 温控源板", value: `${s.temp.toFixed(1)} °C`, accent: "#48d0ff" },
      { label: "2-2 加热振荡", value: `${s.heat.toFixed(1)} °C · ${Math.round(s.rpm)} rpm`, accent: "#22e5c5" },
      { label: "4-1 博日 PCR", value: `${s.pcr.toFixed(1)} °C · ${s.cycle}/2`, accent: "#6eb6ff" },
    ];
    modCards.forEach((m, idx) => {
      const my = cardY + idx * 96;
      roundRect(ctx, rightX, my, rightW, 82, 18);
      ctx.fillStyle = "rgba(20, 36, 56, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(160, 226, 255, 0.22)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = m.accent;
      ctx.fillRect(rightX + 18, my + 20, 4, 42);
      ctx.fillStyle = "#95bcd6";
      ctx.font = "600 14px system-ui, 'PingFang SC', sans-serif";
      ctx.fillText(m.label, rightX + 34, my + 34);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 22px ui-monospace, Menlo, monospace";
      ctx.fillText(m.value, rightX + 34, my + 64);
    });

    // Bottom right card: 8-channel visual bars
    const chY = cardY + 292;
    const chH = 154;
    roundRect(ctx, rightX, chY, rightW, chH, 18);
    ctx.fillStyle = "rgba(20, 36, 56, 0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(160, 226, 255, 0.22)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#95bcd6";
    ctx.font = "600 13px system-ui, 'PingFang SC', sans-serif";
    ctx.fillText("8 通道液量监看", rightX + 20, chY + 28);

    const slotW = (rightW - 40) / 8;
    for (let i = 0; i < 8; i++) {
      const ch = s.channels[i];
      const bx = rightX + 20 + i * slotW + 5;
      const bw = slotW - 10;
      const trackY = chY + 42;
      const trackH = 78;
      roundRect(ctx, bx, trackY, bw, trackH, 6);
      ctx.fillStyle = "rgba(11, 20, 32, 0.85)";
      ctx.fill();
      const frac = ch ? Math.min(1, Math.max(0, (ch.liquid || ch.dst || 0) / 80)) : 0;
      if (ch?.enabled && (frac > 0.02 || ch.tip)) {
        const fh = Math.max(12, trackH * Math.max(0.18, frac));
        roundRect(ctx, bx + 1, trackY + trackH - fh, bw - 2, fh, 5);
        ctx.fillStyle = ch.liquid > 0 ? "#4cc3ff" : "#22e5c5";
        ctx.fill();
      }
      ctx.fillStyle = ch?.enabled ? "#e2f4ff" : "#627d96";
      ctx.font = "600 11px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${i + 1}`, bx + bw / 2, trackY + trackH + 18);
    }
    ctx.textAlign = "left";

    // iPadOS home indicator bar at bottom center
    roundRect(ctx, W / 2 - 74, H - 16, 148, 5, 3);
    ctx.fillStyle = "rgba(218, 240, 255, 0.45)";
    ctx.fill();
  }

  function createLabRoom(T, renderer, mats) {
    const group = new T.Group();
    group.name = "LabRoomDiorama";

    // Key dimensions (mm) — OpenPrep leveling feet rest at Y = -23 mm (benchtop surface)
    const BENCH_TOP_Y = -23;
    const BENCH_THICK = 46;
    const BENCH_HEIGHT = 760;
    const FLOOR_Y = BENCH_TOP_Y - BENCH_HEIGHT; // -783 mm
    const SLAB_THICK = 210;

    // Spacious flagship cleanroom diorama footprint (6.6m × 6.4m × 2.76m tall — generous aisles & airy headroom!)
    const ROOM_CX = 1040;
    const ROOM_CZ = 220;
    const ROOM_W = 6600;
    const ROOM_D = 6400;
    const ROOM_MIN_X = ROOM_CX - ROOM_W / 2; // -2260
    const ROOM_MAX_X = ROOM_CX + ROOM_W / 2; // +4340
    const ROOM_MIN_Z = ROOM_CZ - ROOM_D / 2; // -2980
    const ROOM_MAX_Z = ROOM_CZ + ROOM_D / 2; // +3420

    const WALL_THICK = 195;
    const WALL_H = 2760; // FLOOR_Y (-783) -> +1977 mm (tall airy cleanroom proportions)

    // Textures
    const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 8;
    const { albedoTex: concreteFloorTex, roughSlopeTex: concreteRoughTex } = createPolishedConcreteFloorTextures(T);
    const armorMetalTex = createCleanroomArmorTexture(T);
    const lightboxTextMaskTex = createLightboxTextMaskTexture(T, maxAniso);
    const counterTex = createCountertopTextures(T);
    const keyboardTex = createKeyboardTexture(T);
    const softShadowTex = createSoftShadowTex(T);

    // Concept 3 High-Contrast Architectural PBR Materials
    const plinthConcreteMat = new T.MeshStandardMaterial({
      color: 0x4c5866,
      roughness: 0.58,
      metalness: 0.14,
      envMapIntensity: 0.85,
    });
    const plinthBorderMat = new T.MeshStandardMaterial({
      color: 0x202730,
      roughness: 0.42,
      metalness: 0.35,
      envMapIntensity: 0.9,
    });
    const wallCapConcreteMat = new T.MeshStandardMaterial({
      color: 0x8996a4,
      roughness: 0.40,
      metalness: 0.24,
      envMapIntensity: 1.0,
    });
    const wallSilverArmorMat = new T.MeshPhysicalMaterial({
      map: armorMetalTex,
      color: 0xe2ebf4,
      roughness: 0.32,
      metalness: 0.48,
      clearcoat: 0.22,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.25,
    });
    const ventShoulderMat = new T.MeshPhysicalMaterial({
      color: 0x768595,
      roughness: 0.24,
      metalness: 0.68,
      clearcoat: 0.34,
      clearcoatRoughness: 0.20,
      envMapIntensity: 1.42,
    });
    const br3CleanArmorMat = new T.MeshPhysicalMaterial({
      color: 0xaab6c2,
      roughness: 0.34,
      metalness: 0.44,
      clearcoat: 0.22,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.22,
    });
    const seamHairlineMat = new T.MeshStandardMaterial({
      color: 0x3b4754,
      roughness: 0.45,
      metalness: 0.35,
      envMapIntensity: 0.6,
    });
    const louverLightMat = new T.MeshStandardMaterial({
      color: 0x768596,
      roughness: 0.42,
      metalness: 0.48,
      envMapIntensity: 0.85,
    });
    const wallDarkPanelMat = new T.MeshPhysicalMaterial({
      color: 0x3b4654,
      roughness: 0.38,
      metalness: 0.56,
      clearcoat: 0.18,
      clearcoatRoughness: 0.30,
      envMapIntensity: 1.15,
    });
    const ribDarkArmorMat = new T.MeshPhysicalMaterial({
      color: 0x202731,
      roughness: 0.26,
      metalness: 0.78,
      clearcoat: 0.34,
      clearcoatRoughness: 0.20,
      envMapIntensity: 1.48,
    });
    const ribInnerChannelMat = new T.MeshPhysicalMaterial({
      color: 0x5c6a7a,
      roughness: 0.28,
      metalness: 0.72,
      clearcoat: 0.28,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.35,
    });
    const hoodDarkMat = new T.MeshPhysicalMaterial({
      color: 0x2d3743,
      roughness: 0.30,
      metalness: 0.70,
      clearcoat: 0.26,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.32,
    });
    const recessDarkMat = new T.MeshStandardMaterial({
      color: 0x0b1017,
      roughness: 0.48,
      metalness: 0.40,
      envMapIntensity: 0.55,
    });
    const cabDarkDoorMat = new T.MeshPhysicalMaterial({
      color: 0x414d5c,
      roughness: 0.34,
      metalness: 0.54,
      clearcoat: 0.24,
      clearcoatRoughness: 0.26,
      envMapIntensity: 1.2,
    });
    const suspensionWireMat = new T.MeshStandardMaterial({
      color: 0x6c7d8e,
      roughness: 0.30,
      metalness: 0.80,
      envMapIntensity: 1.25,
    });

    // HDR Emissive Lighting Materials
    const cyanLedBrightMat = new T.MeshStandardMaterial({
      color: 0xe6ffff,
      emissive: 0x7cf0ff,
      emissiveIntensity: 2.35,
      roughness: 0.10,
    });
    const cyanLedSoftMat = new T.MeshStandardMaterial({
      color: 0xc2f8ff,
      emissive: 0x58e2f5,
      emissiveIntensity: 1.15,
      roughness: 0.16,
    });
    const ringHaloLedMat = new T.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf4fcff,
      emissiveIntensity: 3.05,
      roughness: 0.08,
    });
    // Custom Physically-Inspired GLSL SDF Edge-Lit Frosted Acrylic Lightbox Shader!
    // Renders infinite-resolution curved perimeter cove light-guide falloff + sandblasted frosted glass + 4K crisp radiant white "OpenPrep"!
    const lightboxShaderMat = new T.ShaderMaterial({
      uniforms: {
        tText: { value: lightboxTextMaskTex },
        uAspect: { value: 2440 / 1110 },
        uRadius: { value: 96 / 1110 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tText;
        uniform float uAspect;
        uniform float uRadius;
        varying vec2 vUv;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        void main() {
          // Exact Signed Distance Field (SDF) inside the rounded-rectangle glass aperture
          vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
          vec2 halfBox = vec2(uAspect * 0.5, 0.5) - uRadius;
          vec2 q = abs(p) - halfBox;
          float sdf = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
          float d = max(0.0, -sdf); // 0.0 right on the curved glass edge -> ~0.50 at center

          // 1. Cool frosted opal-mint-slate acrylic base (exact hue match to close-up reference!)
          vec3 centerTone = mix(vec3(0.42, 0.58, 0.65), vec3(0.62, 0.79, 0.86), (1.0 - vUv.y) * 0.62 + vUv.x * 0.18);

          // Ultra-fine sandblasted frosted-glass micro-grain (tactile real glass feel)
          float grain = (hash12(floor(vUv * vec2(1280.0, 600.0))) - 0.5) * 0.026;

          // Subtle diagonal frosted-glass architectural reflection bands & hairline specular (seen in close-up reference!)
          float diagBand = exp(-pow((vUv.x * 0.55 - vUv.y + 0.06) * 3.6, 2.0)) * 0.085;
          float diagHairline = exp(-pow((vUv.x * 0.58 - vUv.y - 0.11) * 48.0, 2.0)) * 0.045;

          // 2. Authentic Physical Edge-Lit Perimeter Cove Light-Guide Falloff!
          float leftBoost = mix(1.26, 0.88, smoothstep(0.0, 0.55, vUv.x));
          float botBoost  = mix(1.20, 0.90, smoothstep(0.0, 0.72, vUv.y));
          float asym = leftBoost * botBoost;

          float coveCore  = exp(-d / 0.024) * 2.95;   // Crisp radiant white-cyan perimeter cove light bar!
          float coveInner = exp(-d / 0.105) * 1.32;   // Silky frosted subsurface light diffusion!
          float coveWash  = exp(-d / 0.25)  * 0.36;   // Broad gentle backlit glow across panel
          float edgeLight = (coveCore + coveInner + coveWash) * asym;

          // Combine linear HDR frosted glass radiance
          vec3 glassHdr = centerTone * (0.94 + grain + diagBand)
                        + vec3(0.90, 0.985, 1.0) * (edgeLight + diagHairline);

          // Crisp dark silicone gasket seat right at d=0..0.011 so glass sits cleanly inside the metallic bezel without outer bleed!
          float gasket = smoothstep(0.0, 0.011, d);
          glassHdr *= mix(0.16, 1.0, gasket);

          // 3. 4K Razor-Sharp Backlit "OpenPrep" Lettering + Tight Optical Subsurface Aura
          vec3 txt = texture2D(tText, vUv).rgb; // R=sharp vector alpha, G=tight halo, B=wide aura
          glassHdr += vec3(0.92, 0.99, 1.0) * (txt.g * 1.35 + txt.b * 0.38);
          vec3 letterHdr = vec3(6.2, 6.5, 6.8); // Pure radiant white #ffffff after AgX!
          vec3 finalHdr = mix(glassHdr, letterHdr, txt.r);

          gl_FragColor = vec4(finalHdr, 1.0);
        }
      `,
    });

    // Futuristic Bench & Laptop Materials
    const benchTopMat = new T.MeshPhysicalMaterial({
      map: counterTex.map,
      roughnessMap: counterTex.roughnessMap,
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.18,
      clearcoat: 0.42,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.2,
    });
    const benchSilverTrimMat = new T.MeshPhysicalMaterial({
      color: 0x9aa8b8,
      roughness: 0.24,
      metalness: 0.84,
      clearcoat: 0.26,
      clearcoatRoughness: 0.20,
      envMapIntensity: 1.5,
    });
    const benchPodBodyMat = new T.MeshPhysicalMaterial({
      color: 0x252e39,
      roughness: 0.38,
      metalness: 0.50,
      clearcoat: 0.20,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.1,
    });
    const benchDrawerFaceMat = new T.MeshPhysicalMaterial({
      color: 0x4d5a6a,
      roughness: 0.32,
      metalness: 0.56,
      clearcoat: 0.26,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.25,
    });
    const deskMatMaterial = new T.MeshStandardMaterial({
      color: 0x10161e,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.22,
    });
    const laptopAluminumMat = new T.MeshPhysicalMaterial({
      color: 0x627082,
      metalness: 0.86,
      roughness: 0.22,
      clearcoat: 0.28,
      clearcoatRoughness: 0.20,
      envMapIntensity: 1.55,
    });
    const laptopBezelMat = new T.MeshStandardMaterial({
      color: 0x080c12,
      metalness: 0.14,
      roughness: 0.14,
      envMapIntensity: 1.15,
    });

    function addBeveled(parent, x, y, z, w, h, d, mat, { r = 4, bevel = 2.2, castShadow = true, receiveShadow = true } = {}) {
      const m = new T.Mesh(createBeveledBoxGeo(T, w, h, d, r, bevel), mat);
      m.position.set(x, y, z);
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
      parent.add(m);
      return m;
    }

    function addBeveledSlab(parent, x, y, z, w, h, d, mat, { r = 12, bevel = 2.4, castShadow = true, receiveShadow = true } = {}) {
      const m = new T.Mesh(createBeveledSlabGeo(T, w, h, d, r, bevel), mat);
      m.position.set(x, y, z);
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
      parent.add(m);
      return m;
    }

    function addBox(parent, x, y, z, w, h, d, mat, opts = {}) {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      if (opts.castShadow !== undefined) m.castShadow = opts.castShadow;
      if (opts.receiveShadow !== undefined) m.receiveShadow = opts.receiveShadow;
      parent.add(m);
      return m;
    }

    // -------------------------------------------------------------------------
    // 1. ARCHITECTURAL POLISHED CONCRETE FLOOR + CRISP FROSTED PLANAR REFLECTION + 2-TONE PLINTH
    // -------------------------------------------------------------------------
    const floorPlinthGroup = new T.Group();
    floorPlinthGroup.name = "FloorAndPlinth";
    group.add(floorPlinthGroup);

    const END_PILASTER = 88;
    const slabTotalW = ROOM_W + WALL_THICK + END_PILASTER;
    const slabTotalD = ROOM_D + WALL_THICK + END_PILASTER;
    const slabCX = ROOM_CX + (WALL_THICK - END_PILASTER) / 2;
    const slabCZ = ROOM_CZ + (END_PILASTER - WALL_THICK) / 2;

    // Multi-layered soft studio floor contact shadow beneath the diorama plinth
    const dioramaShadowOuter = new T.Mesh(
      new T.PlaneGeometry(slabTotalW * 1.42, slabTotalD * 1.42),
      new T.MeshBasicMaterial({ map: softShadowTex, transparent: true, depthWrite: false, opacity: 0.62 }),
    );
    dioramaShadowOuter.rotation.x = -Math.PI / 2;
    dioramaShadowOuter.position.set(slabCX - 80, FLOOR_Y - SLAB_THICK - 32, slabCZ + 80);
    dioramaShadowOuter.castShadow = false;
    floorPlinthGroup.add(dioramaShadowOuter);

    const dioramaShadowTight = new T.Mesh(
      new T.PlaneGeometry(slabTotalW * 1.08, slabTotalD * 1.08),
      new T.MeshBasicMaterial({ map: softShadowTex, transparent: true, depthWrite: false, opacity: 0.85 }),
    );
    dioramaShadowTight.rotation.x = -Math.PI / 2;
    dioramaShadowTight.position.set(slabCX - 25, FLOOR_Y - SLAB_THICK - 18, slabCZ + 25);
    dioramaShadowTight.castShadow = false;
    floorPlinthGroup.add(dioramaShadowTight);

    // Sculpted 2-tone architectural slate plinth slab flush with cutaway pilasters
    addBeveledSlab(
      floorPlinthGroup,
      slabCX,
      FLOOR_Y - SLAB_THICK / 2 - 8,
      slabCZ,
      slabTotalW,
      SLAB_THICK,
      slabTotalD,
      plinthConcreteMat,
      { r: 5, bevel: 5, castShadow: false, receiveShadow: true },
    );
    // Crisp recessed dark perimeter reveal separating floor lip from plinth fascia
    addBox(floorPlinthGroup, slabCX, FLOOR_Y - 12, ROOM_MAX_Z + END_PILASTER + 1, slabTotalW + 2, 16, 6, recessDarkMat, { castShadow: false });
    addBox(floorPlinthGroup, ROOM_MIN_X - END_PILASTER - 1, FLOOR_Y - 12, slabCZ, 6, 16, slabTotalD + 2, recessDarkMat, { castShadow: false });

    // Clean dark-slate architectural floor framing border flush to outer cutaway pilaster edges
    const borderW = 72 + END_PILASTER;
    addBox(floorPlinthGroup, slabCX - WALL_THICK / 2, FLOOR_Y + 0.9, ROOM_MAX_Z + END_PILASTER - borderW / 2, ROOM_W + END_PILASTER, 2.2, borderW, plinthBorderMat, { castShadow: false });
    addBox(floorPlinthGroup, ROOM_MIN_X - END_PILASTER + borderW / 2, FLOOR_Y + 0.9, slabCZ + WALL_THICK / 2, borderW, 2.2, ROOM_D + END_PILASTER, plinthBorderMat, { castShadow: false });

    // Subtle recessed architectural metallic accent slot along front-right floor perimeter (+Z)
    const floorTrimMat = new T.MeshStandardMaterial({
      color: 0x4b5c6e,
      emissive: 0x2a667c,
      emissiveIntensity: 0.22,
      roughness: 0.30,
      metalness: 0.68,
    });
    addBox(floorPlinthGroup, ROOM_CX + 620, FLOOR_Y + 1.6, ROOM_MAX_Z - 180, 3100, 1.4, 10, recessDarkMat, { castShadow: false });
    addBox(floorPlinthGroup, ROOM_CX + 620, FLOOR_Y + 2.2, ROOM_MAX_Z - 180, 2650, 1.0, 3.5, floorTrimMat, { castShadow: false });

    // Real-Time Linear HDR Planar Reflection RenderTargets (tuned for silky 60fps orbiting!):
    // (1) 384x384 Polished Concrete Floor reflection (frosted-blurred — visually identical at 44% lower fillrate)
    // (2) 320x200 Smoked-Glass Back-Left Wall mirror reflection
    const reflectRT = new T.WebGLRenderTarget(384, 384, {
      type: T.HalfFloatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: true,
    });
    const glassReflectRT = new T.WebGLRenderTarget(320, 200, {
      type: T.HalfFloatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: true,
    });
    const virtualCamera = new T.PerspectiveCamera();
    const textureMatrix = new T.Matrix4();
    const glassTextureMatrix = new T.Matrix4();
    const biasMatrix = new T.Matrix4().set(
      0.5, 0, 0, 0.5,
      0, 0.5, 0, 0.5,
      0, 0, 0.5, 0.5,
      0, 0, 0, 1,
    );

    const reflectiveFloorMat = new T.ShaderMaterial({
      uniforms: {
        tReflect: { value: reflectRT.texture },
        tDiffuse: { value: concreteFloorTex },
        tRoughSlope: { value: concreteRoughTex },
        uTextureMatrix: { value: textureMatrix },
        uRoomCenter: { value: new T.Vector2(ROOM_CX, ROOM_CZ) },
        uRoomMin: { value: new T.Vector2(ROOM_MIN_X, ROOM_MIN_Z) },
        uRoomMax: { value: new T.Vector2(ROOM_MAX_X, ROOM_MAX_Z) },
        uBenchCenter: { value: new T.Vector2(1020, 165) },
        uBenchHalf: { value: new T.Vector2(1400, 545) },
      },
      vertexShader: /* glsl */ `
        uniform mat4 uTextureMatrix;
        varying vec2 vUv;
        varying vec4 vReflectUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vReflectUv = uTextureMatrix * worldPos;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tReflect;
        uniform sampler2D tDiffuse;
        uniform sampler2D tRoughSlope;
        uniform vec2 uRoomCenter;
        uniform vec2 uRoomMin;
        uniform vec2 uRoomMax;
        uniform vec2 uBenchCenter;
        uniform vec2 uBenchHalf;

        varying vec2 vUv;
        varying vec4 vReflectUv;
        varying vec3 vWorldPos;

        vec3 sampleFrostedReflection(vec2 uv, float s) {
          // Silky 9-tap Gaussian-weighted frosted concrete blur (tight radius eliminates discrete stepping/ghosting!)
          vec3 acc = texture2D(tReflect, uv).rgb * 0.28;
          acc += texture2D(tReflect, uv + vec2( s, 0.0)).rgb * 0.11;
          acc += texture2D(tReflect, uv + vec2(-s, 0.0)).rgb * 0.11;
          acc += texture2D(tReflect, uv + vec2(0.0,  s)).rgb * 0.11;
          acc += texture2D(tReflect, uv + vec2(0.0, -s)).rgb * 0.11;
          float d1 = s * 0.72;
          acc += texture2D(tReflect, uv + vec2( d1,  d1)).rgb * 0.07;
          acc += texture2D(tReflect, uv + vec2(-d1,  d1)).rgb * 0.07;
          acc += texture2D(tReflect, uv + vec2( d1, -d1)).rgb * 0.07;
          acc += texture2D(tReflect, uv + vec2(-d1, -d1)).rgb * 0.07;
          return acc;
        }

        void main() {
          vec3 texSample = texture2D(tDiffuse, vUv * 1.5).rgb;
          vec3 roughSlope = texture2D(tRoughSlope, vUv * 1.65).rgb;
          float glossMask = smoothstep(0.15, 0.88, roughSlope.r);
          vec2 microSlope = (roughSlope.gb - 0.5) * 0.0055;

          vec3 concreteLin = pow(texSample, vec3(2.2)) * 1.48;

          // 1. Soft wide overhead illumination pool from the suspended rectangular LED halo ring
          vec2 rel = (vWorldPos.xz - vec2(1020.0, 180.0)) / vec2(4650.0, 4450.0);
          float ringPool = mix(0.66, 1.64, exp(-dot(rel, rel) * 0.92));

          // 2. Hero frosted ice-cyan light pool spilling onto floor from the -Z "OpenPrep" lightbox wall & base LED
          vec2 lbRel = (vWorldPos.xz - vec2(1040.0, uRoomMin.y + 540.0)) / vec2(2650.0, 2250.0);
          float lightboxPool = exp(-dot(lbRel, lbRel) * 1.0);

          // 2B. Soft cyan floor bounce from the +X 3D Labware Vault
          vec2 vaultRel = (vWorldPos.xz - vec2(uRoomMax.x - 420.0, 200.0)) / vec2(1450.0, 1850.0);
          float vaultPool = exp(-dot(vaultRel, vaultRel) * 1.15);

          // 3. Left & Right end-vent cyan floor grazing pools
          vec2 flRel = (vWorldPos.xz - vec2(uRoomMin.x + 560.0, uRoomMin.y + 420.0)) / vec2(1280.0, 1220.0);
          float flPool = exp(-dot(flRel, flRel) * 1.2);
          vec2 rrRel = (vWorldPos.xz - vec2(uRoomMax.x - 420.0, uRoomMax.y - 580.0)) / vec2(1220.0, 1280.0);
          float rrPool = exp(-dot(rrRel, rrRel) * 1.2);

          // 4. Tactile broad sheen catching overhead ring light across polished concrete patches
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 lightDir = normalize(vec3(1020.0, 1760.0, 80.0) - vWorldPos);
          vec3 halfVec = normalize(viewDir + lightDir);
          float spec = pow(max(0.0, halfVec.y), mix(16.0, 44.0, glossMask)) * mix(0.08, 0.28, glossMask);

          vec3 directLight = vec3(0.95, 0.99, 1.04) * ringPool
                           + vec3(0.56, 0.90, 1.02) * lightboxPool * 0.86
                           + vec3(0.42, 0.92, 1.04) * vaultPool * 0.56
                           + vec3(0.46, 0.92, 1.06) * (flPool * 0.68 + rrPool * 0.68);

          vec3 baseLit = concreteLin * directLight + vec3(0.78, 0.88, 0.96) * spec * ringPool;

          // Baked architectural AO at wall junctions & deep grounded shadow under island bench
          float distRear = max(0.0, vWorldPos.z - uRoomMin.y);
          float distRight = max(0.0, uRoomMax.x - vWorldPos.x);
          float wallAo = mix(0.58, 1.0, smoothstep(0.0, 310.0, distRear))
                       * mix(0.58, 1.0, smoothstep(0.0, 310.0, distRight));

          vec2 bDist = max(abs(vWorldPos.xz - uBenchCenter) - uBenchHalf * 0.84, vec2(0.0));
          float benchDist = length(bDist);
          float benchAo = mix(0.26, 1.0, smoothstep(0.0, 480.0, benchDist));

          baseLit *= wallAo * benchAo;

          // Crisp satin-polished concrete planar reflection (shows vertical cyan tubes, lightbox, bench legs & LED ring!)
          float ndotv = clamp(viewDir.y, 0.0, 1.0);
          float fresnel = (0.12 + 0.26 * pow(1.0 - ndotv, 2.2)) * mix(0.50, 1.12, glossMask);

          vec2 ruv = vReflectUv.xy / max(0.0001, vReflectUv.w) + microSlope;
          float edgeMask = smoothstep(0.0, 0.03, ruv.x) * smoothstep(0.0, 0.03, 1.0 - ruv.x)
                         * smoothstep(0.0, 0.03, ruv.y) * smoothstep(0.0, 0.03, 1.0 - ruv.y);

          float blurSpread = mix(0.0038, 0.0088, 1.0 - glossMask * 0.72);
          vec3 refl = sampleFrostedReflection(clamp(ruv, 0.002, 0.998), blurSpread);

          vec3 floorCol = baseLit + refl * fresnel * edgeMask * mix(0.42, 1.0, benchAo) * wallAo * 0.46;

          // Subtle architectural border shadow along open cutaway edges (-X & +Z)
          float frontRim = smoothstep(0.0, 26.0, uRoomMax.y - vWorldPos.z);
          float leftRim = smoothstep(0.0, 26.0, vWorldPos.x - uRoomMin.x);
          floorCol *= mix(0.84, 1.0, frontRim * leftRim);

          gl_FragColor = vec4(floorCol, 1.0);
        }
      `,
    });

    const floorMesh = new T.Mesh(new T.PlaneGeometry(ROOM_W, ROOM_D), reflectiveFloorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(ROOM_CX, FLOOR_Y + 0.5, ROOM_CZ);
    floorMesh.castShadow = false;
    floorMesh.receiveShadow = false;
    floorPlinthGroup.add(floorMesh);

    const shadowCatcher = new T.Mesh(
      new T.PlaneGeometry(ROOM_W, ROOM_D),
      new T.ShadowMaterial({
        opacity: 0.36,
        color: 0x050911,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.set(ROOM_CX, FLOOR_Y + 1.4, ROOM_CZ);
    shadowCatcher.receiveShadow = true;
    shadowCatcher.castShadow = false;
    floorPlinthGroup.add(shadowCatcher);

    // Custom Real-Time Mirrored Smoked-Glass Wall Shader (for Back-Left -Z observation wall!)
    const smokedMirrorGlassMat = new T.ShaderMaterial({
      uniforms: {
        tReflect: { value: glassReflectRT.texture },
        uTextureMatrix: { value: glassTextureMatrix },
      },
      vertexShader: /* glsl */ `
        uniform mat4 uTextureMatrix;
        varying vec2 vUv;
        varying vec4 vReflectUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vReflectUv = uTextureMatrix * worldPos;
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tReflect;
        varying vec2 vUv;
        varying vec4 vReflectUv;
        varying vec3 vWorldPos;

        void main() {
          // Deep architectural smoked obsidian-slate glass backing
          vec3 glassBase = mix(vec3(0.012, 0.019, 0.028), vec3(0.024, 0.035, 0.048), vUv.y * 0.70 + 0.15);

          // Crisp real-time planar mirror reflection of bench, OpenPrep, LED ring & "αLab Studio" lightbox!
          vec2 ruv = vReflectUv.xy / max(0.0001, vReflectUv.w);
          float inBounds = smoothstep(0.0, 0.025, ruv.x) * smoothstep(0.0, 0.025, 1.0 - ruv.x)
                         * smoothstep(0.0, 0.025, ruv.y) * smoothstep(0.0, 0.025, 1.0 - ruv.y);
          vec2 cuv = clamp(ruv, 0.003, 0.997);
          float s = 0.0018;
          vec3 refl = texture2D(tReflect, cuv).rgb * 0.48
                    + texture2D(tReflect, cuv + vec2( s, 0.0)).rgb * 0.13
                    + texture2D(tReflect, cuv + vec2(-s, 0.0)).rgb * 0.13
                    + texture2D(tReflect, cuv + vec2(0.0,  s)).rgb * 0.13
                    + texture2D(tReflect, cuv + vec2(0.0, -s)).rgb * 0.13;
          refl = pow(max(refl, vec3(0.0)), vec3(1.12));

          // Physical Fresnel reflection factor on vertical dark smoked glass (+X wall, normal = -X)
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float ndotv = clamp(-viewDir.x, 0.0, 1.0);
          float fresnel = 0.14 + 0.30 * pow(1.0 - ndotv, 2.2);

          // Subtle soft cyan grazing highlight near top cornice & bottom curb
          float topGlow = exp(-pow((1.0 - vUv.y) * 11.0, 2.0)) * 0.12;
          float botGlow = exp(-pow(vUv.y * 14.0, 2.0)) * 0.04;

          // Dark recessed edge vignette around glass perimeter
          float edgeAo = smoothstep(0.0, 0.04, vUv.x) * smoothstep(0.0, 0.04, 1.0 - vUv.x)
                       * smoothstep(0.0, 0.05, vUv.y) * smoothstep(0.0, 0.06, 1.0 - vUv.y);

          vec3 col = glassBase
                   + refl * fresnel * inBounds * 0.48
                   + vec3(0.42, 0.88, 1.0) * (topGlow + botGlow);
          col *= mix(0.62, 1.0, edgeAo);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const cornerGlassMat = new T.MeshPhysicalMaterial({
      color: 0x0b1622,
      metalness: 0.18,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.95,
      envMapIntensity: 1.45,
    });

    // -------------------------------------------------------------------------
    // 2. CONCEPT 3 SCULPTED SCI-FI CLEANROOM WALLS (SWAPPED HERO LAYOUT)
    //    - Back-Left Wall (-Z): Left silver armor bay + HERO Rounded "OpenPrep" Lightbox + 4 Cabinets + Back Corner Bay
    //    - Back-Right Wall (+X, rightGlassWallGroup): Wide Reflective Smoked Glass Curtain Wall (hosting 3D Labware Vault) + Right silver armor bay
    // -------------------------------------------------------------------------
    const rightGlassWallGroup = new T.Group();
    rightGlassWallGroup.name = "RightGlassWallGroup";
    group.add(rightGlassWallGroup);

    const cornerX = ROOM_MAX_X + WALL_THICK / 2;
    const cornerZ = ROOM_MIN_Z - WALL_THICK / 2;
    const wallCY = FLOOR_Y + WALL_H / 2;
    const topCapH = 84;
    const topCapY = FLOOR_Y + WALL_H - topCapH / 2;
    const bayH = WALL_H - topCapH - 8;
    const bayCY = FLOOR_Y + bayH / 2;

    const ribOuterGeo = createSciFiRibGeo(T, WALL_H - topCapH - 4, 72, 134, 345, 92);
    const ribInnerGeo = createSciFiRibGeo(T, WALL_H - topCapH - 96, 82, 54, 290, 74);

    // Sculpted double-flange S-curve armor rib geometry for the HERO OpenPrep Lightbox Wall!
    const heroRibOuterGeo = createSciFiRibGeo(T, WALL_H - topCapH - 4, 80, 172, 410, 102);
    const heroRibFlangeGeo = createSciFiRibGeo(T, WALL_H - topCapH - 22, 86, 128, 392, 98);
    const heroRibGrooveGeo = createSciFiRibGeo(T, WALL_H - topCapH - 44, 89, 72, 376, 95);

    // Back-Right Top-Center Structural Corner Junction Block (+X, -Z)
    addBeveled(group, cornerX, wallCY, cornerZ, WALL_THICK + 6, WALL_H, WALL_THICK + 6, wallCapConcreteMat, { r: 5, bevel: 3 });

    // Helper: multi-layered sculpted S-curve gunmetal rib along Back-Left Wall (-Z) protruding +Z with recessed glowing vertical cyan LED bar!
    function addHeroRearRib(parent, x) {
      const outer = new T.Mesh(heroRibOuterGeo, ribDarkArmorMat);
      outer.rotation.y = -Math.PI / 2;
      outer.position.set(x, bayCY + 2, ROOM_MIN_Z);
      outer.castShadow = true;
      outer.receiveShadow = true;
      parent.add(outer);

      const flange = new T.Mesh(heroRibFlangeGeo, ribInnerChannelMat);
      flange.rotation.y = -Math.PI / 2;
      flange.position.set(x, bayCY + 2, ROOM_MIN_Z + 2);
      flange.castShadow = false;
      parent.add(flange);

      const channel = new T.Mesh(heroRibGrooveGeo, hoodDarkMat);
      channel.rotation.y = -Math.PI / 2;
      channel.position.set(x, bayCY + 2, ROOM_MIN_Z + 4);
      channel.castShadow = false;
      parent.add(channel);

      const ledH = WALL_H - topCapH - 835;
      addBeveled(parent, x, bayCY + 6, ROOM_MIN_Z + 96, 38, ledH + 28, 10, recessDarkMat, { r: 8, bevel: 1.4, castShadow: false });
      addBeveled(parent, x, bayCY + 6, ROOM_MIN_Z + 103, 22, ledH, 10, cyanLedBrightMat, { r: 9, bevel: 1.2, castShadow: false });
    }

    // Helper: double-layered sculpted 45° bulkhead rib along Back-Right Wall (+X) protruding -X
    function addRightGlassRib(parent, z) {
      const outer = new T.Mesh(ribOuterGeo, ribDarkArmorMat);
      outer.rotation.y = Math.PI;
      outer.position.set(ROOM_MAX_X, bayCY + 2, z);
      outer.castShadow = true;
      outer.receiveShadow = true;
      parent.add(outer);

      const spine = new T.Mesh(ribInnerGeo, ribInnerChannelMat);
      spine.rotation.y = Math.PI;
      spine.position.set(ROOM_MAX_X - 4, bayCY + 2, z);
      spine.castShadow = false;
      parent.add(spine);
    }

    // Compact recessed lower micro-louver grille matching Concept 3's subtle lower return-air vents
    function addReturnVentLouvers(parent, cx, cy, cz, span, axis = "x") {
      if (axis === "x") {
        addBox(parent, cx, cy, cz - 2, span - 16, 34, 8, recessDarkMat, { castShadow: false });
      } else {
        addBox(parent, cx + 2, cy, cz, 8, 34, span - 16, recessDarkMat, { castShadow: false });
      }
      const slatCount = 30;
      const step = (span - 36) / slatCount;
      for (let i = 0; i < slatCount; i++) {
        const offset = -span / 2 + 18 + (i + 0.5) * step;
        if (axis === "x") {
          addBox(parent, cx + offset, cy, cz + 2.5, 4.2, 22, 5, louverLightMat, { castShadow: false });
        } else {
          addBox(parent, cx - 2.5, cy, cz + offset, 5, 22, 4.2, louverLightMat, { castShadow: false });
        }
      }
    }

    // =========================================================================
    // BACK-LEFT WALL (-Z, facing +Z into room — HERO "OpenPrep" LIGHTBOX WALL!)
    // =========================================================================
    addBeveled(group, ROOM_CX, topCapY, cornerZ, ROOM_W + 6, topCapH, WALL_THICK, wallCapConcreteMat, { r: 4, bevel: 2.5 });
    // Continuous clean outer pale-concrete left cutaway end pilaster (aligned flush with plinth!)
    addBeveled(group, ROOM_MIN_X - END_PILASTER / 2, wallCY, cornerZ, END_PILASTER, WALL_H, WALL_THICK, wallCapConcreteMat, { r: 4, bevel: 2.5 });

    const blArmorEnd = ROOM_MIN_X + 1220; // -1040 mm
    const blLightboxEnd = ROOM_MAX_X - 1220; // +3120 mm

    addHeroRearRib(group, blArmorEnd);
    addHeroRearRib(group, blLightboxEnd);

    // Bay BL-1 (Leftmost cut end): Bright Brushed-Silver Cleanroom Armor Module + Return-Air Vent Pod
    const bl1W = blArmorEnd - ROOM_MIN_X; // 1220 mm
    const bl1CX = (ROOM_MIN_X + blArmorEnd) / 2;
    const bl1InnerSpan = bl1W - 110;
    const bl1PodCX = bl1CX - 42;
    addBeveled(group, bl1CX, bayCY, cornerZ, bl1W, bayH, WALL_THICK, wallSilverArmorMat, { r: 4, bevel: 2 });

    const bl1Hood = new T.Mesh(createFacetedPodGeo(T, bl1InnerSpan, 176, 168, false), hoodDarkMat);
    bl1Hood.rotation.y = -Math.PI / 2;
    bl1Hood.position.set(bl1PodCX, FLOOR_Y + WALL_H - 178, ROOM_MIN_Z);
    bl1Hood.castShadow = true;
    group.add(bl1Hood);
    addBox(group, bl1PodCX, FLOOR_Y + WALL_H - 126, ROOM_MIN_Z + 168, bl1InnerSpan - 8, 6, 4, recessDarkMat, { castShadow: false });
    addBox(group, bl1PodCX, FLOOR_Y + WALL_H - 274, ROOM_MIN_Z + 104, bl1InnerSpan - 12, 22, 28, recessDarkMat, { castShadow: false });
    addBox(group, bl1PodCX, FLOOR_Y + WALL_H - 278, ROOM_MIN_Z + 114, bl1InnerSpan - 20, 15, 14, cyanLedBrightMat, { castShadow: false });

    const bl1VentShoulder = new T.Mesh(createFacetedPodGeo(T, bl1InnerSpan, 198, 168, true), ventShoulderMat);
    bl1VentShoulder.rotation.y = -Math.PI / 2;
    bl1VentShoulder.position.set(bl1PodCX, FLOOR_Y + 258, ROOM_MIN_Z);
    bl1VentShoulder.castShadow = true;
    bl1VentShoulder.receiveShadow = true;
    group.add(bl1VentShoulder);

    addBeveled(group, bl1PodCX, FLOOR_Y + 80, ROOM_MIN_Z + 78, bl1InnerSpan - 4, 160, 156, hoodDarkMat, { r: 3, bevel: 2 });
    addBox(group, bl1PodCX, FLOOR_Y + 144, ROOM_MIN_Z + 154, bl1InnerSpan - 14, 22, 18, recessDarkMat, { castShadow: false });
    addBox(group, bl1PodCX, FLOOR_Y + 142, ROOM_MIN_Z + 160, bl1InnerSpan - 22, 15, 12, cyanLedBrightMat, { castShadow: false });
    addReturnVentLouvers(group, bl1PodCX, FLOOR_Y + 62, ROOM_MIN_Z + 156, bl1InnerSpan - 230, "x");
    addBox(group, bl1PodCX, FLOOR_Y + 16, ROOM_MIN_Z + 158, bl1InnerSpan - 12, 12, 10, ventShoulderMat, { castShadow: false });

    // Bay BL-2: HERO Edge-Lit Rounded-Corner "OpenPrep" Lightbox Wall + Flush Upper Cornice + 4 Sloped-Shoulder Cabinets!
    const bl2Len = blLightboxEnd - blArmorEnd; // 4160 mm
    const bl2CX = (blArmorEnd + blLightboxEnd) / 2; // +1040 mm (dead-centered behind OpenPrep & workbench!)
    const bl2InnerSpan = bl2Len - 164;
    addBeveled(group, bl2CX, bayCY, cornerZ, bl2Len, bayH, WALL_THICK, wallDarkPanelMat, { r: 4, bevel: 2 });

    // 1. Top Flush Faceted Gunmetal Upper Header Beam
    const bl2TopBeam = new T.Mesh(createFacetedPodGeo(T, bl2InnerSpan, 176, 168, false), hoodDarkMat);
    bl2TopBeam.rotation.y = -Math.PI / 2;
    bl2TopBeam.position.set(bl2CX, FLOOR_Y + WALL_H - 178, ROOM_MIN_Z);
    bl2TopBeam.castShadow = true;
    group.add(bl2TopBeam);
    addBox(group, bl2CX, FLOOR_Y + WALL_H - 126, ROOM_MIN_Z + 168, bl2InnerSpan - 8, 6, 4, recessDarkMat, { castShadow: false });
    addBox(group, bl2CX, FLOOR_Y + WALL_H - 274, ROOM_MIN_Z + 104, bl2InnerSpan - 10, 22, 28, recessDarkMat, { castShadow: false });
    addBox(group, bl2CX, FLOOR_Y + WALL_H - 278, ROOM_MIN_Z + 114, bl2InnerSpan - 18, 15, 14, cyanLedBrightMat, { castShadow: false });
    addBox(group, bl2CX, FLOOR_Y + WALL_H - 332, ROOM_MIN_Z + 42, bl2InnerSpan - 6, 34, 84, recessDarkMat, { castShadow: false });

    // 2. Four Precision Lower Architectural Cabinets along -Z
    const wallCabToeH = 74;
    const wallCabDoorH = 316;
    const wallCabSlopeH = 132;
    const wallCabDoorBot = FLOOR_Y + wallCabToeH;
    const wallCabDoorCY = wallCabDoorBot + wallCabDoorH / 2;
    const wallCabSlopeCY = wallCabDoorBot + wallCabDoorH + wallCabSlopeH / 2 + 6;

    addBox(group, bl2CX, FLOOR_Y + wallCabToeH / 2, ROOM_MIN_Z + 58, bl2InnerSpan - 4, wallCabToeH, 116, recessDarkMat, { castShadow: false });
    addBox(group, bl2CX, FLOOR_Y + wallCabToeH - 18, ROOM_MIN_Z + 150, bl2InnerSpan - 14, 20, 16, cyanLedBrightMat, { castShadow: false });
    addBox(group, bl2CX, FLOOR_Y + 12, ROOM_MIN_Z + 162, bl2InnerSpan - 18, 14, 14, cyanLedSoftMat, { castShadow: false });

    const wallDoorCount = 4;
    const wallDoorGap = 18;
    const wallDoorSpan = bl2InnerSpan - 14;
    const wallDoorW = (wallDoorSpan - wallDoorGap * (wallDoorCount - 1)) / wallDoorCount;
    const cabShoulderGeo = createFacetedPodGeo(T, wallDoorW, wallCabSlopeH, 168, true);

    for (let i = 0; i < wallDoorCount; i++) {
      const dx = bl2CX - wallDoorSpan / 2 + wallDoorW / 2 + i * (wallDoorW + wallDoorGap);
      addBeveled(group, dx, wallCabDoorCY, ROOM_MIN_Z + 84, wallDoorW, wallCabDoorH, 166, cabDarkDoorMat, { r: 4, bevel: 2.4 });
      addBox(group, dx, wallCabDoorBot + wallCabDoorH + 3, ROOM_MIN_Z + 166, wallDoorW + 4, 10, 16, recessDarkMat, { castShadow: false });
      addBox(group, dx, wallCabDoorBot + wallCabDoorH - 38, ROOM_MIN_Z + 169, wallDoorW * 0.42, 12, 6, recessDarkMat, { castShadow: false });
      const shoulder = new T.Mesh(cabShoulderGeo, ventShoulderMat);
      shoulder.rotation.y = -Math.PI / 2;
      shoulder.position.set(dx, wallCabSlopeCY, ROOM_MIN_Z);
      shoulder.castShadow = true;
      shoulder.receiveShadow = true;
      group.add(shoulder);
      addBox(group, dx, wallCabSlopeCY + 8, ROOM_MIN_Z + 122, wallDoorW * 0.36, 8, 8, recessDarkMat, { castShadow: false });
    }

    const cabTopY = wallCabDoorBot + wallCabDoorH + wallCabSlopeH + 12;

    // 3. DOUBLE-STEPPED 3D BEVELED LIGHTBOX SURROUND + CUSTOM GLSL SDF EDGE-LIT FROSTED GLASS (facing +Z!)
    const cavityBotY = cabTopY + 4;
    const cavityTopY = FLOOR_Y + WALL_H - 314;
    const cavityH = cavityTopY - cavityBotY;
    const lbCY = (cavityBotY + cavityTopY) / 2;
    const lbW = 3360;
    const lbH = Math.min(1380, cavityH - 150);
    const lbCornerR = 112;

    lightboxShaderMat.uniforms.uAspect.value = lbW / lbH;
    lightboxShaderMat.uniforms.uRadius.value = lbCornerR / lbH;

    const outerStepGeo = createRecessedLightboxFrameGeo(
      T,
      bl2InnerSpan - 4,
      cavityH,
      lbW + 108,
      lbH + 92,
      lbCornerR + 28,
      26,
      6,
    );
    const outerStepMesh = new T.Mesh(outerStepGeo, hoodDarkMat);
    outerStepMesh.position.set(bl2CX, lbCY, ROOM_MIN_Z + 4);
    outerStepMesh.castShadow = true;
    outerStepMesh.receiveShadow = true;
    group.add(outerStepMesh);

    const innerBevelGeo = createRecessedLightboxFrameGeo(
      T,
      lbW + 112,
      lbH + 96,
      lbW - 6,
      lbH - 6,
      lbCornerR,
      24,
      7,
    );
    const innerBevelMesh = new T.Mesh(innerBevelGeo, ribDarkArmorMat);
    innerBevelMesh.position.set(bl2CX, lbCY, ROOM_MIN_Z + 32);
    innerBevelMesh.castShadow = true;
    innerBevelMesh.receiveShadow = true;
    group.add(innerBevelMesh);

    const lbMesh = new T.Mesh(createRoundedRectGeo(T, lbW, lbH, lbCornerR), lightboxShaderMat);
    lbMesh.position.set(bl2CX, lbCY, ROOM_MIN_Z + 24);
    lbMesh.castShadow = false;
    group.add(lbMesh);

    const lbGlareMat = new T.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.02,
      transparent: true,
      opacity: 0.032,
      depthWrite: false,
      clearcoat: 0.95,
      clearcoatRoughness: 0.10,
      envMapIntensity: 0.72,
    });
    const lbGlareMesh = new T.Mesh(createRoundedRectGeo(T, lbW - 4, lbH - 4, lbCornerR - 2), lbGlareMat);
    lbGlareMesh.position.set(bl2CX, lbCY, ROOM_MIN_Z + 25.5);
    lbGlareMesh.castShadow = false;
    lbGlareMesh.renderOrder = 4;
    group.add(lbGlareMesh);

    const lightboxGlow = new T.PointLight(0xdafaff, 4.1, 7400, 1.1);
    lightboxGlow.position.set(bl2CX, lbCY - 20, ROOM_MIN_Z + 340);
    group.add(lightboxGlow);

    // Bay BL-3 (Back Corner Panel Bay meeting 90° back corner):
    const bl3Len = ROOM_MAX_X - blLightboxEnd; // 1220 mm
    const bl3CX = (blLightboxEnd + ROOM_MAX_X) / 2;
    const br1PanelMat = new T.MeshPhysicalMaterial({
      color: 0xbdc8d4,
      roughness: 0.22,
      metalness: 0.24,
      clearcoat: 0.58,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.35,
    });
    addBeveled(group, bl3CX, bayCY, cornerZ, bl3Len, bayH, WALL_THICK, br1PanelMat, { r: 4, bevel: 2 });
    for (const seamFrac of [0.34, 0.72]) {
      const sx = blLightboxEnd + bl3Len * seamFrac;
      addBox(group, sx, bayCY - 20, ROOM_MIN_Z + 1.5, 4.5, bayH - 360, 3, seamHairlineMat, { castShadow: false });
    }
    const bl3Hood = new T.Mesh(createFacetedPodGeo(T, bl3Len - 84, 152, 138, false), hoodDarkMat);
    bl3Hood.rotation.y = -Math.PI / 2;
    bl3Hood.position.set(bl3CX + 20, FLOOR_Y + WALL_H - 166, ROOM_MIN_Z);
    bl3Hood.castShadow = true;
    group.add(bl3Hood);
    addBox(group, bl3CX + 22, FLOOR_Y + WALL_H - 252, ROOM_MIN_Z + 96, bl3Len - 102, 18, 18, recessDarkMat, { castShadow: false });
    addBox(group, bl3CX + 22, FLOOR_Y + WALL_H - 256, ROOM_MIN_Z + 102, bl3Len - 106, 14, 12, cyanLedBrightMat, { castShadow: false });
    addBeveled(group, bl3CX, FLOOR_Y + 62, ROOM_MIN_Z + 54, bl3Len - 90, 124, 108, hoodDarkMat, { r: 4, bevel: 2, castShadow: false });
    addBox(group, bl3CX, FLOOR_Y + 124, ROOM_MIN_Z + 110, bl3Len - 120, 8, 8, cyanLedSoftMat, { castShadow: false });

    // =========================================================================
    // BACK-RIGHT WALL (+X, facing -X — SMOKED-GLASS CURTAIN WALL + 3D LABWARE VAULT!)
    // Placed in rightGlassWallGroup so Pass A mirror reflection can hide it cleanly!
    // =========================================================================
    addBeveled(rightGlassWallGroup, cornerX, topCapY, ROOM_CZ, WALL_THICK, topCapH, ROOM_D + 6, wallCapConcreteMat, { r: 4, bevel: 2.5 });
    // Continuous clean outer pale-concrete right cutaway end pilaster (aligned flush with plinth!)
    addBeveled(rightGlassWallGroup, cornerX, wallCY, ROOM_MAX_Z + END_PILASTER / 2, WALL_THICK, WALL_H, END_PILASTER, wallCapConcreteMat, { r: 4, bevel: 2.5 });

    const rightArmorStart = ROOM_MAX_Z - 1140; // +2280 mm
    const brGlassLen = rightArmorStart - ROOM_MIN_Z; // 5260 mm
    const brGlassCZ = (ROOM_MIN_Z + rightArmorStart) / 2; // -350 mm

    // Continuous glowing ice-cyan upper cornice light bar along the Back-Right Smoked Glass Wall
    addBox(rightGlassWallGroup, ROOM_MAX_X - 22, FLOOR_Y + WALL_H - 114, brGlassCZ, 42, 32, brGlassLen - 40, recessDarkMat, { castShadow: false });
    addBox(rightGlassWallGroup, ROOM_MAX_X - 44, FLOOR_Y + WALL_H - 120, brGlassCZ, 14, 15, brGlassLen - 70, cyanLedBrightMat, { castShadow: false });

    addRightGlassRib(rightGlassWallGroup, rightArmorStart);

    // Tall vertical glowing cyan light tube nestled inside the glass-facing groove of Right Rib!
    addBox(rightGlassWallGroup, ROOM_MAX_X - 16, bayCY, rightArmorStart - 82, 20, WALL_H - 720, 26, recessDarkMat, { castShadow: false });
    addBox(rightGlassWallGroup, ROOM_MAX_X - 24, bayCY, rightArmorStart - 82, 10, WALL_H - 750, 13, cyanLedBrightMat, { castShadow: false });

    // Bay BR-1: Wide Panoramic Mirrored Smoked-Glass Curtain Wall hosting the 3D Labware Vault!
    addBeveled(rightGlassWallGroup, cornerX, FLOOR_Y + 58, brGlassCZ, WALL_THICK, 116, brGlassLen, hoodDarkMat, { r: 4, bevel: 2 });
    const brGlassH = WALL_H - 245;
    const brGlassCY = FLOOR_Y + 116 + brGlassH / 2;

    addBox(rightGlassWallGroup, cornerX + WALL_THICK * 0.25, brGlassCY, brGlassCZ, WALL_THICK * 0.5, brGlassH, brGlassLen, ribDarkArmorMat, { castShadow: false });

    const brGlassPane = new T.Mesh(new T.PlaneGeometry(brGlassLen - 16, brGlassH), smokedMirrorGlassMat);
    brGlassPane.rotation.y = -Math.PI / 2;
    brGlassPane.position.set(ROOM_MAX_X - 14, brGlassCY, brGlassCZ);
    brGlassPane.castShadow = false;
    brGlassPane.receiveShadow = false;
    rightGlassWallGroup.add(brGlassPane);

    for (let i = 1; i < 4; i++) {
      const mz = ROOM_MIN_Z + (brGlassLen * i) / 4;
      addBox(rightGlassWallGroup, ROOM_MAX_X - 16, brGlassCY, mz, 28, brGlassH, 22, recessDarkMat, { castShadow: false });
    }
    addBox(rightGlassWallGroup, ROOM_MAX_X - 16, FLOOR_Y + 120, brGlassCZ, 6, 6, brGlassLen - 120, cyanLedSoftMat, { castShadow: false });

    // Bay BR-2 (Front-Right Cut End Armor Module): Bright Brushed-Silver Cleanroom Armor + Jogged Seam + Return-Air Vent
    const br2ArmorLen = ROOM_MAX_Z - rightArmorStart; // 1140 mm
    const br2ArmorCZ = (rightArmorStart + ROOM_MAX_Z) / 2;
    const br2ArmorInnerSpan = br2ArmorLen - 110;
    const br2ArmorPodCZ = br2ArmorCZ + 42;

    addBeveled(rightGlassWallGroup, cornerX, bayCY, br2ArmorCZ, WALL_THICK, bayH, br2ArmorLen, br3CleanArmorMat, { r: 4, bevel: 2 });

    const seamBaseZ = rightArmorStart + 440;
    const seamTopY = FLOOR_Y + WALL_H - 295;
    const seamBotY = FLOOR_Y + 340;
    const seamJogY = seamBotY + (seamTopY - seamBotY) * 0.45;
    const seamJogDist = 54;
    const upperSeamH = seamTopY - (seamJogY + seamJogDist / 2);
    addBox(rightGlassWallGroup, ROOM_MAX_X - 2.2, seamJogY + seamJogDist / 2 + upperSeamH / 2, seamBaseZ, 3.6, upperSeamH, 7.5, seamHairlineMat, { castShadow: false });
    const jogDiagLen = Math.hypot(seamJogDist, seamJogDist) + 5;
    const jogMesh = addBox(rightGlassWallGroup, ROOM_MAX_X - 2.2, seamJogY, seamBaseZ - seamJogDist / 2, 3.6, jogDiagLen, 7.5, seamHairlineMat, { castShadow: false });
    jogMesh.rotation.x = Math.PI / 4;
    const lowerSeamH = (seamJogY - seamJogDist / 2) - seamBotY;
    addBox(rightGlassWallGroup, ROOM_MAX_X - 2.2, seamBotY + lowerSeamH / 2, seamBaseZ - seamJogDist, 3.6, lowerSeamH, 7.5, seamHairlineMat, { castShadow: false });
    addBox(rightGlassWallGroup, ROOM_MAX_X - 2, bayCY, ROOM_MAX_Z - 6, 4, bayH - 12, 6, recessDarkMat, { castShadow: false });

    const br2EndHood = new T.Mesh(createFacetedPodGeo(T, br2ArmorInnerSpan, 186, 112, false), hoodDarkMat);
    br2EndHood.rotation.y = Math.PI;
    br2EndHood.position.set(ROOM_MAX_X, FLOOR_Y + WALL_H - 196, br2ArmorPodCZ);
    br2EndHood.castShadow = true;
    rightGlassWallGroup.add(br2EndHood);
    addBox(rightGlassWallGroup, ROOM_MAX_X - 84, FLOOR_Y + WALL_H - 294, br2ArmorPodCZ, 14, 15, br2ArmorInnerSpan - 18, cyanLedBrightMat, { castShadow: false });

    const br2VentShoulder = new T.Mesh(createFacetedPodGeo(T, br2ArmorInnerSpan, 175, 114, true), ventShoulderMat);
    br2VentShoulder.rotation.y = Math.PI;
    br2VentShoulder.position.set(ROOM_MAX_X, FLOOR_Y + 215, br2ArmorPodCZ);
    br2VentShoulder.castShadow = true;
    br2VentShoulder.receiveShadow = true;
    rightGlassWallGroup.add(br2VentShoulder);

    addBeveled(rightGlassWallGroup, ROOM_MAX_X - 56, FLOOR_Y + 74, br2ArmorPodCZ, 112, 130, br2ArmorInnerSpan - 4, hoodDarkMat, { r: 3, bevel: 2 });
    addReturnVentLouvers(rightGlassWallGroup, ROOM_MAX_X - 112, FLOOR_Y + 46, br2ArmorPodCZ, br2ArmorInnerSpan - 120, "z");
    addBox(rightGlassWallGroup, ROOM_MAX_X - 114, FLOOR_Y + 14, br2ArmorPodCZ, 10, 13, br2ArmorInnerSpan - 20, cyanLedBrightMat, { castShadow: false });

    // -------------------------------------------------------------------------
    // 3. ARCHITECTURAL SUSPENDED RECTANGULAR LED HALO RING + 4 STEEL SUSPENSION WIRES
    //    Hovers cleanly INSIDE upper room volume (below top wall cap), centered over workbench!
    // -------------------------------------------------------------------------
    const ringGroup = new T.Group();
    ringGroup.name = "FloatingLedRing";
    const RING_Y = 1760;
    const RING_CX = 1040;
    const RING_CZ = 80;
    const RING_W = 3600;
    const RING_D = 2000;
    const RING_BAR = 48;
    const RING_H = 40;

    const ringSides = [
      { x: RING_CX, z: RING_CZ - RING_D / 2, w: RING_W + RING_BAR, d: RING_BAR, ledW: RING_W - 8, ledD: 18, innerOffX: 0, innerOffZ: 12 },
      { x: RING_CX, z: RING_CZ + RING_D / 2, w: RING_W + RING_BAR, d: RING_BAR, ledW: RING_W - 8, ledD: 18, innerOffX: 0, innerOffZ: -12 },
      { x: RING_CX - RING_W / 2, z: RING_CZ, w: RING_BAR, d: RING_D - RING_BAR, ledW: 18, ledD: RING_D - 8, innerOffX: 12, innerOffZ: 0 },
      { x: RING_CX + RING_W / 2, z: RING_CZ, w: RING_BAR, d: RING_D - RING_BAR, ledW: 18, ledD: RING_D - 8, innerOffX: -12, innerOffZ: 0 },
    ];
    for (const side of ringSides) {
      addBeveled(ringGroup, side.x, RING_Y + 9, side.z, side.w, RING_H - 18, side.d, ribDarkArmorMat, { r: 2, bevel: 1.5, castShadow: false, receiveShadow: false });
      addBox(ringGroup, side.x, RING_Y - RING_H / 2 + 8, side.z, side.w - 4, 18, side.d - 4, ringHaloLedMat, { castShadow: false });
      addBox(ringGroup, side.x + side.innerOffX, RING_Y - 1, side.z + side.innerOffZ, side.ledW, 22, side.ledD, ringHaloLedMat, { castShadow: false });
    }

    // Continuous fine vertical steel suspension wires rising gracefully from the ring
    const wireLen = 2800;
    const wireGeo = new T.CylinderGeometry(2.1, 2.1, wireLen, 8);
    for (const [wx, wz] of [
      [RING_CX, RING_CZ - RING_D / 2 + 12],
      [RING_CX, RING_CZ + RING_D / 2 - 12],
    ]) {
      const wire = new T.Mesh(wireGeo, suspensionWireMat);
      wire.position.set(wx, RING_Y + RING_H / 2 + wireLen / 2 - 4, wz);
      wire.castShadow = false;
      ringGroup.add(wire);
    }

    const ringDownLight = new T.PointLight(0xf6fcff, 2.75, 8200, 1.0);
    ringDownLight.position.set(RING_CX, RING_Y - 140, RING_CZ + 140);
    ringGroup.add(ringDownLight);
    group.add(ringGroup);

    // -------------------------------------------------------------------------
    // 4. CONCEPT 3 FUTURISTIC T-SLED WORKBENCH (Top surface precisely at Y = -23 mm)
    //    Extended length (2800 mm) so OpenPrep sits on left half and 16" laptop sits unobstructed on right half!
    // -------------------------------------------------------------------------
    const BENCH_MIN_X = -380;
    const BENCH_MAX_X = 2420;
    const BENCH_MIN_Z = -380;
    const BENCH_MAX_Z = 710;
    const BENCH_W = BENCH_MAX_X - BENCH_MIN_X; // 2800 mm
    const BENCH_D = BENCH_MAX_Z - BENCH_MIN_Z; // 1090 mm
    const BENCH_CX = (BENCH_MIN_X + BENCH_MAX_X) / 2; // 1020 mm
    const BENCH_CZ = (BENCH_MIN_Z + BENCH_MAX_Z) / 2; // 165 mm

    const benchGroup = new T.Group();
    benchGroup.name = "LabWorkbench";
    group.add(benchGroup);

    addBeveledSlab(
      benchGroup,
      BENCH_CX,
      BENCH_TOP_Y - BENCH_THICK / 2,
      BENCH_CZ,
      BENCH_W,
      BENCH_THICK,
      BENCH_D,
      benchTopMat,
      { r: 18, bevel: 4.2 },
    );
    addBox(benchGroup, BENCH_CX, BENCH_TOP_Y - BENCH_THICK - 3, BENCH_MAX_Z - 4, BENCH_W - 44, 7.5, 6, cyanLedBrightMat, { castShadow: false });
    addBox(benchGroup, BENCH_MIN_X + 4, BENCH_TOP_Y - BENCH_THICK - 3, BENCH_CZ, 6, 7.5, BENCH_D - 44, cyanLedBrightMat, { castShadow: false });
    addBox(benchGroup, BENCH_MAX_X - 4, BENCH_TOP_Y - BENCH_THICK - 3, BENCH_CZ, 6, 7.5, BENCH_D - 44, cyanLedBrightMat, { castShadow: false });

    const apronY = BENCH_TOP_Y - BENCH_THICK - 26;
    addBeveled(benchGroup, BENCH_CX, apronY, BENCH_CZ, BENCH_W - 120, 44, BENCH_D - 120, ribDarkArmorMat, { r: 6, bevel: 2 });

    const legH = BENCH_TOP_Y - BENCH_THICK - FLOOR_Y - 58;
    const legCY = FLOOR_Y + 58 + legH / 2;
    for (const lx of [BENCH_MIN_X + 185, BENCH_MAX_X - 185]) {
      addBeveled(benchGroup, lx, FLOOR_Y + 34, BENCH_CZ, 84, 38, BENCH_D - 105, benchSilverTrimMat, { r: 8, bevel: 3.5 });
      for (const fz of [BENCH_MIN_Z + 100, BENCH_MAX_Z - 100]) {
        const puck = new T.Mesh(new T.CylinderGeometry(30, 34, 16, 20), mats.rubberBlack);
        puck.position.set(lx, FLOOR_Y + 8, fz);
        benchGroup.add(puck);
      }
      addBeveled(benchGroup, lx, legCY, BENCH_CZ, 62, legH, 276, ribDarkArmorMat, { r: 5, bevel: 2 });
      addBeveled(benchGroup, lx - 33, legCY + 65, BENCH_CZ, 4, 58, 58, benchPodBodyMat, { r: 3, bevel: 1, castShadow: false });
      for (const fz of [-122, 122]) {
        addBeveled(benchGroup, lx, legCY, BENCH_CZ + fz, 78, legH - 10, 36, benchSilverTrimMat, { r: 4, bevel: 2.2 });
      }
    }

    addBeveled(benchGroup, BENCH_CX, apronY - 218, BENCH_CZ - 52, BENCH_W - 860, 412, 640, benchPodBodyMat, { r: 6, bevel: 2 });
    for (const sx of [BENCH_CX - 310, BENCH_CX + 310]) {
      addBox(benchGroup, sx, apronY - 218, BENCH_CZ + 270, 5, 396, 4, recessDarkMat, { castShadow: false });
    }

    const podTopY = apronY - 22;
    const podH = 356;
    const podCY = podTopY - podH / 2;
    const podD = 810;
    const podCZ = 225;
    const podConfigs = [
      { cx: BENCH_MIN_X + 545, w: 540 },
      { cx: BENCH_MAX_X - 515, w: 520 },
    ];
    for (const pod of podConfigs) {
      addBeveled(benchGroup, pod.cx, podCY, podCZ, pod.w, podH, podD, benchPodBodyMat, { r: 6, bevel: 2 });
      const drH = 156;
      const faceZ = podCZ + podD / 2 + 11;
      for (let dIdx = 0; dIdx < 2; dIdx++) {
        const dy = podTopY - 18 - drH / 2 - dIdx * (drH + 16);
        addBeveled(benchGroup, pod.cx, dy, faceZ, pod.w - 22, drH, 18, benchDrawerFaceMat, { r: 5, bevel: 2.5 });
        addBox(benchGroup, pod.cx, dy + drH / 2 - 36, faceZ + 10, pod.w * 0.44, 12, 6, recessDarkMat, { castShadow: false });
      }
    }

    // -------------------------------------------------------------------------
    // 4B. STUDIO-GRADE RIGGED LAB RESEARCHER (MICROSOFT ROCKETBOX) HOLDING LIVE OPENPREP PAD
    // -------------------------------------------------------------------------
    const researcherGroup = new T.Group();
    researcherGroup.name = "LabResearcherWithPad";
    const RESEARCHER_X = 2640;
    const RESEARCHER_Z = 1720;
    const RESEARCHER_ROT_Y = -2.28; // Stands near front-right of workbench facing OpenPrep; keeps grand +X Labware Vault unobstructed
    researcherGroup.position.set(RESEARCHER_X, FLOOR_Y, RESEARCHER_Z);
    researcherGroup.rotation.y = RESEARCHER_ROT_Y;
    group.add(researcherGroup);

    // Soft grounded floor contact shadow directly beneath the researcher
    const researcherShadow = new T.Mesh(
      new T.PlaneGeometry(580, 540),
      new T.MeshBasicMaterial({ map: softShadowTex, transparent: true, depthWrite: false, opacity: 0.64 }),
    );
    researcherShadow.rotation.x = -Math.PI / 2;
    researcherShadow.position.set(0, 1.4, 16);
    researcherShadow.castShadow = false;
    researcherGroup.add(researcherShadow);

    // Live high-DPI OpenPrep Pad screen texture (768 x 560)
    const padCanvas = document.createElement("canvas");
    padCanvas.width = 768;
    padCanvas.height = 560;
    const padCtx = padCanvas.getContext("2d");
    const padTex = new T.CanvasTexture(padCanvas);
    padTex.colorSpace = T.SRGBColorSpace;
    padTex.anisotropy = Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() || 4);

    // Ultra-sleek CNC aluminum OpenPrep Pro Pad held in front of the researcher's chest
    const padGroup = new T.Group();
    padGroup.name = "HeldOpenPrepPad";
    padGroup.position.set(0, 1142, 316);
    padGroup.rotation.order = "YXZ";
    padGroup.rotation.y = Math.PI; // Screen faces back toward researcher's eyes
    padGroup.rotation.x = -T.MathUtils.degToRad(50); // Ergonomic 40° reading tilt
    padGroup.rotation.z = T.MathUtils.degToRad(1.5);
    researcherGroup.add(padGroup);

    const PAD_W = 276;
    const PAD_H = 196;
    const PAD_T = 8.4;

    addBeveled(padGroup, 0, 0, 0, PAD_W, PAD_H, PAD_T, laptopAluminumMat, { r: 15, bevel: 1.3 });
    addBox(padGroup, PAD_W / 2 - 42, PAD_H / 2 + 1.1, 0, 22, 2.0, 4.0, mats.brushedSilver, { castShadow: false });
    addBox(padGroup, PAD_W / 2 - 70, PAD_H / 2 + 1.1, 0, 22, 2.0, 4.0, mats.brushedSilver, { castShadow: false });
    addBeveled(padGroup, -PAD_W / 2 + 34, PAD_H / 2 - 34, -5.0, 32, 32, 3.0, mats.anodizedDark, { r: 6.5, bevel: 0.7, castShadow: false });
    for (const [cxOff, cyOff] of [[-6.5, 6.5], [-6.5, -6.5]]) {
      const lens = new T.Mesh(new T.CylinderGeometry(5.0, 5.0, 2.0, 16), mats.brushedSilver);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(-PAD_W / 2 + 34 + cxOff, PAD_H / 2 - 34 + cyOff, -6.5);
      padGroup.add(lens);
    }

    const padBezel = new T.Mesh(new T.BoxGeometry(PAD_W - 6, PAD_H - 6, 1.8), laptopBezelMat);
    padBezel.position.set(0, 0, 4.2);
    padBezel.castShadow = false;
    padGroup.add(padBezel);

    const PAD_DISP_W = PAD_W - 20;
    const PAD_DISP_H = PAD_H - 20;
    const padScreenMesh = new T.Mesh(
      new T.PlaneGeometry(PAD_DISP_W, PAD_DISP_H),
      new T.MeshBasicMaterial({
        map: padTex,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    padScreenMesh.position.set(0, 0, 5.7);
    padScreenMesh.castShadow = false;
    padGroup.add(padScreenMesh);

    const padScreenGlassMat = new T.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.02,
      roughness: 0.05,
      transparent: true,
      opacity: 0.03,
      depthWrite: false,
      clearcoat: 0.92,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.62,
    });
    const padScreenGlare = new T.Mesh(new T.PlaneGeometry(PAD_DISP_W, PAD_DISP_H), padScreenGlassMat);
    padScreenGlare.position.set(0, 0, 6.3);
    padScreenGlare.castShadow = false;
    padScreenGlare.renderOrder = 5;
    padGroup.add(padScreenGlare);

    // Coordinate-agnostic bone aiming & analytical 2-bone IK solver for Rocketbox Bip01 skeleton
    function applyWorldDeltaRotation(bone, deltaWorldQ) {
      if (!bone || !bone.parent) return;
      bone.parent.updateMatrixWorld(true);
      const parentQ = bone.parent.getWorldQuaternion(new T.Quaternion());
      const invParentQ = parentQ.clone().invert();
      const localDelta = invParentQ.multiply(deltaWorldQ).multiply(parentQ);
      bone.quaternion.premultiply(localDelta).normalize();
      bone.updateMatrixWorld(true);
    }

    function aimBoneToWorld(bone, childBone, targetWorld) {
      if (!bone || !childBone) return;
      bone.updateMatrixWorld(true);
      const pBone = bone.getWorldPosition(new T.Vector3());
      const pChild = childBone.getWorldPosition(new T.Vector3());
      const curDir = pChild.sub(pBone);
      const desDir = targetWorld.clone().sub(pBone);
      if (curDir.lengthSq() < 1e-6 || desDir.lengthSq() < 1e-6) return;
      curDir.normalize();
      desDir.normalize();
      const dq = new T.Quaternion().setFromUnitVectors(curDir, desDir);
      applyWorldDeltaRotation(bone, dq);
    }

    function solveTwoBoneIK(upperBone, foreBone, handBone, targetHandWorld, poleHintWorld) {
      if (!upperBone || !foreBone || !handBone) return;
      upperBone.updateMatrixWorld(true);
      const pU = upperBone.getWorldPosition(new T.Vector3());
      const pF = foreBone.getWorldPosition(new T.Vector3());
      const pH = handBone.getWorldPosition(new T.Vector3());
      const L1 = pF.distanceTo(pU);
      const L2 = pH.distanceTo(pF);
      const toT = targetHandWorld.clone().sub(pU);
      const dist = Math.max(Math.abs(L1 - L2) + 2, Math.min(L1 + L2 - 2, toT.length()));
      const dir = toT.normalize();
      const cosA = T.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
      const along = L1 * cosA;
      const perp = L1 * Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const poleVec = poleHintWorld.clone().sub(pU);
      poleVec.addScaledVector(dir, -poleVec.dot(dir));
      if (poleVec.lengthSq() < 1e-6) poleVec.set(0, -1, 0);
      poleVec.normalize();
      const pElbow = pU.clone().addScaledVector(dir, along).addScaledVector(poleVec, perp);
      aimBoneToWorld(upperBone, foreBone, pElbow);
      aimBoneToWorld(foreBone, handBone, targetHandWorld);
    }

    function orientHandForPad(handBone, midFingerBone, indexBone, pinkyBone, targetForwardWorld, targetUpWorld) {
      if (!handBone || !midFingerBone || !indexBone || !pinkyBone) return;
      handBone.updateMatrixWorld(true);
      const pH = handBone.getWorldPosition(new T.Vector3());
      const pM = midFingerBone.getWorldPosition(new T.Vector3());
      const curFwd = pM.sub(pH).normalize();
      const q1 = new T.Quaternion().setFromUnitVectors(curFwd, targetForwardWorld.clone().normalize());
      applyWorldDeltaRotation(handBone, q1);

      handBone.updateMatrixWorld(true);
      const pIdx = indexBone.getWorldPosition(new T.Vector3());
      const pPnk = pinkyBone.getWorldPosition(new T.Vector3());
      const fwd = targetForwardWorld.clone().normalize();
      const curUp = pIdx.sub(pPnk);
      curUp.addScaledVector(fwd, -curUp.dot(fwd));
      const desUp = targetUpWorld.clone();
      desUp.addScaledVector(fwd, -desUp.dot(fwd));
      if (curUp.lengthSq() > 1e-6 && desUp.lengthSq() > 1e-6) {
        curUp.normalize();
        desUp.normalize();
        const q2 = new T.Quaternion().setFromUnitVectors(curUp, desUp);
        applyWorldDeltaRotation(handBone, q2);
      }
    }

    // Load Microsoft Rocketbox studio rigged lab-coat researcher GLB (MIT license)
    let reflectionDirty = true;
    let researcherReady = Promise.resolve();
    if (window.OpenPrepModelSlots?.loadGlbUrl) {
      researcherReady = window.OpenPrepModelSlots.loadGlbUrl(T, "assets/models/lab-researcher-pad.glb?v=2", { maxTextureSize: 1024 })
        .then((model) => {
          model.name = "LabResearcherModel";
          model.updateMatrixWorld(true);

          // Scale to true architectural 1740 mm height and ground feet precisely at y = 0
          const rawBox = new T.Box3().setFromObject(model);
          const rawSize = rawBox.getSize(new T.Vector3());
          const TARGET_HEIGHT_MM = 1740;
          const scaleFactor = rawSize.y > 0 ? TARGET_HEIGHT_MM / rawSize.y : 1000;
          model.scale.multiplyScalar(scaleFactor);
          model.updateMatrixWorld(true);

          const fittedBox = new T.Box3().setFromObject(model);
          const fittedCenter = fittedBox.getCenter(new T.Vector3());
          model.position.x -= fittedCenter.x;
          model.position.z -= fittedCenter.z;
          model.position.y -= fittedBox.min.y;

          // Tune real photographed body/head/hair materials for cleanroom studio lighting
          model.traverse((obj) => {
            if (!obj.isMesh) return;
            obj.castShadow = true;
            obj.receiveShadow = true;
            const m = obj.material;
            if (!m) return;
            const mName = (m.name || "").toLowerCase();
            if (mName.includes("body")) {
              m.roughness = 0.74;
              m.metalness = 0.02;
              m.envMapIntensity = 0.50;
              if (m.normalScale) m.normalScale.set(0.85, 0.85);
            } else if (mName.includes("head")) {
              m.roughness = 0.56;
              m.metalness = 0.0;
              m.envMapIntensity = 0.42;
              if (m.normalScale) m.normalScale.set(0.75, 0.75);
            } else if (mName.includes("opacity")) {
              m.roughness = 0.65;
              m.metalness = 0.02;
              m.envMapIntensity = 0.42;
              m.alphaTest = 0.18;
              m.transparent = false;
              m.depthWrite = true;
            }
          });

          researcherGroup.add(model);
          researcherGroup.updateMatrixWorld(true);

          // Pose Rocketbox Bip01 skeleton cleanly so both hands grip the OpenPrep Pad!
          const lClav = model.getObjectByName("Bip01 L Clavicle");
          const lUpper = model.getObjectByName("Bip01 L UpperArm");
          const lFore = model.getObjectByName("Bip01 L Forearm");
          const lHand = model.getObjectByName("Bip01 L Hand");
          const rClav = model.getObjectByName("Bip01 R Clavicle");
          const rUpper = model.getObjectByName("Bip01 R UpperArm");
          const rFore = model.getObjectByName("Bip01 R Forearm");
          const rHand = model.getObjectByName("Bip01 R Hand");
          const neck = model.getObjectByName("Bip01 Neck");
          const head = model.getObjectByName("Bip01 Head");
          const spine2 = model.getObjectByName("Bip01 Spine2");

          // Helper: convert researcherGroup local coords into world coords for IK
          const toWorld = (v) => v.clone().applyMatrix4(researcherGroup.matrixWorld);
          const dirToWorld = (v) =>
            v.clone().applyQuaternion(researcherGroup.getWorldQuaternion(new T.Quaternion())).normalize();
          const padToWorld = (v) => v.clone().applyMatrix4(padGroup.matrixWorld);
          const padDirToWorld = (v) =>
            v.clone().applyQuaternion(padGroup.getWorldQuaternion(new T.Quaternion())).normalize();

          // Slight natural forward torso & downward head gaze toward the held Pad
          const rightAxisWorld = dirToWorld(new T.Vector3(1, 0, 0));
          const upAxisWorld = dirToWorld(new T.Vector3(0, 1, 0));
          if (spine2) applyWorldDeltaRotation(spine2, new T.Quaternion().setFromAxisAngle(rightAxisWorld, 0.06));
          if (neck) applyWorldDeltaRotation(neck, new T.Quaternion().setFromAxisAngle(rightAxisWorld, 0.14));
          if (head) {
            applyWorldDeltaRotation(head, new T.Quaternion().setFromAxisAngle(rightAxisWorld, 0.16));
            applyWorldDeltaRotation(head, new T.Quaternion().setFromAxisAngle(upAxisWorld, 0.06));
          }

          // Slightly drop & roll clavicles forward from A-pose so shoulders drape naturally
          if (lClav) {
            applyWorldDeltaRotation(lClav, new T.Quaternion().setFromAxisAngle(dirToWorld(new T.Vector3(0, 0, 1)), -0.14));
            applyWorldDeltaRotation(lClav, new T.Quaternion().setFromAxisAngle(upAxisWorld, 0.10));
          }
          if (rClav) {
            applyWorldDeltaRotation(rClav, new T.Quaternion().setFromAxisAngle(dirToWorld(new T.Vector3(0, 0, 1)), 0.14));
            applyWorldDeltaRotation(rClav, new T.Quaternion().setFromAxisAngle(upAxisWorld, -0.10));
          }

          // Compute exact world grip targets on the Left (-X in padGroup) & Right (+X in padGroup) edges of Pad
          padGroup.updateMatrixWorld(true);
          const lWristWorld = padToWorld(new T.Vector3(-PAD_W / 2 - 14, -46, -12));
          const rWristWorld = padToWorld(new T.Vector3(PAD_W / 2 + 14, -44, -12));
          const lElbowPole = toWorld(new T.Vector3(330, 960, 20));
          const rElbowPole = toWorld(new T.Vector3(-330, 960, 20));

          solveTwoBoneIK(lUpper, lFore, lHand, lWristWorld, lElbowPole);
          solveTwoBoneIK(rUpper, rFore, rHand, rWristWorld, rElbowPole);

          // Align palms & fingers cleanly along the Pad edges (mirrored symmetrically for L & R)
          orientHandForPad(
            lHand,
            model.getObjectByName("Bip01 L Finger2"),
            model.getObjectByName("Bip01 L Finger1"),
            model.getObjectByName("Bip01 L Finger4"),
            padDirToWorld(new T.Vector3(0.42, 0.88, -0.18)),
            padDirToWorld(new T.Vector3(-0.18, 0.22, 0.95)),
          );
          orientHandForPad(
            rHand,
            model.getObjectByName("Bip01 R Finger2"),
            model.getObjectByName("Bip01 R Finger1"),
            model.getObjectByName("Bip01 R Finger4"),
            padDirToWorld(new T.Vector3(-0.42, 0.88, -0.18)),
            padDirToWorld(new T.Vector3(0.18, 0.22, 0.95)),
          );

          // Gently curl fingers around the rear casing & thumbs onto the outer bezel
          for (const side of ["L", "R"]) {
            const sign = side === "L" ? 1 : -1;
            const padUp = padDirToWorld(new T.Vector3(0, 1, 0));
            const padRight = padDirToWorld(new T.Vector3(1, 0, 0));
            for (const fIdx of [1, 2, 3, 4]) {
              const b1 = model.getObjectByName(`Bip01 ${side} Finger${fIdx}`);
              const b2 = model.getObjectByName(`Bip01 ${side} Finger${fIdx}1`);
              const b3 = model.getObjectByName(`Bip01 ${side} Finger${fIdx}2`);
              if (b1) applyWorldDeltaRotation(b1, new T.Quaternion().setFromAxisAngle(padUp, sign * 0.28));
              if (b2) applyWorldDeltaRotation(b2, new T.Quaternion().setFromAxisAngle(padUp, sign * 0.44));
              if (b3) applyWorldDeltaRotation(b3, new T.Quaternion().setFromAxisAngle(padUp, sign * 0.36));
            }
            const t1 = model.getObjectByName(`Bip01 ${side} Finger01`);
            if (t1) applyWorldDeltaRotation(t1, new T.Quaternion().setFromAxisAngle(padRight, -0.22));
          }

          model.updateMatrixWorld(true);
          reflectionDirty = true;
          renderer.shadowMap.needsUpdate = true;
          window.openPrepScene?.markDirty();
        })
        .catch((err) => {
          console.warn("[OpenPrepLabRoom] Failed to load lab-researcher-pad.glb:", err);
        });
    }

    // -------------------------------------------------------------------------
    // 5. PRECISION 16" STANDALONE WORKSTATION LAPTOP (NO CABLES OR EXTERNAL CONNECTIONS)
    // -------------------------------------------------------------------------
    const laptopStation = new T.Group();
    laptopStation.name = "OpenPrepLaptop";
    const LAPTOP_X = 2015;
    const LAPTOP_Z = 245;
    const LAPTOP_ROT_Y = -0.22;
    laptopStation.position.set(LAPTOP_X, BENCH_TOP_Y, LAPTOP_Z);
    laptopStation.rotation.y = LAPTOP_ROT_Y;
    group.add(laptopStation);

    addBeveledSlab(laptopStation, 34, 1.8, 16, 668, 3.6, 412, deskMatMaterial, { r: 22, bevel: 0.8, castShadow: false, receiveShadow: true });

    const laptopShadow = new T.Mesh(
      new T.PlaneGeometry(510, 360),
      new T.MeshBasicMaterial({ map: softShadowTex, transparent: true, depthWrite: false, opacity: 0.64 }),
    );
    laptopShadow.rotation.x = -Math.PI / 2;
    laptopShadow.position.set(-28, 3.8, 4);
    laptopShadow.castShadow = false;
    laptopStation.add(laptopShadow);

    const laptopBody = new T.Group();
    laptopBody.position.set(-30, 4.0, 4);
    laptopStation.add(laptopBody);

    const LW = 436;
    const LD = 296;
    const LH = 14.5;

    for (const fx of [-LW / 2 + 30, LW / 2 - 30]) {
      for (const fz of [-LD / 2 + 28, LD / 2 - 28]) {
        const rf = new T.Mesh(new T.CylinderGeometry(8.5, 8.5, 2.5, 16), mats.rubberBlack);
        rf.position.set(fx, 1.25, fz);
        laptopBody.add(rf);
      }
    }

    addBeveledSlab(laptopBody, 0, LH / 2 + 2.2, 0, LW, LH, LD, laptopAluminumMat, { r: 16, bevel: 1.8 });
    addBox(laptopBody, 0, LH + 1.8, LD / 2 + 0.4, 78, 4.5, 4, mats.anodizedDark, { castShadow: false });

    const kbPlane = new T.Mesh(
      new T.PlaneGeometry(346, 148),
      new T.MeshStandardMaterial({
        map: keyboardTex,
        roughness: 0.55,
        metalness: 0.12,
        emissive: 0x38a4c8,
        emissiveMap: keyboardTex,
        emissiveIntensity: 0.16,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    kbPlane.rotation.x = -Math.PI / 2;
    kbPlane.position.set(0, LH + 2.6, -30);
    kbPlane.castShadow = false;
    laptopBody.add(kbPlane);

    const trackpad = new T.Mesh(
      new T.BoxGeometry(144, 0.8, 90),
      new T.MeshPhysicalMaterial({
        color: 0x2c3644,
        metalness: 0.35,
        roughness: 0.16,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
      }),
    );
    trackpad.position.set(0, LH + 2.2, 92);
    trackpad.castShadow = false;
    laptopBody.add(trackpad);

    for (const sx of [-192, 192]) {
      addBox(laptopBody, sx, LH + 2.25, -30, 24, 0.6, 136, mats.anodizedDark, { castShadow: false });
    }

    const hinge = new T.Mesh(new T.CylinderGeometry(6, 6, 276, 20), mats.anodizedDark);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(0, LH + 2.6, -LD / 2 + 8);
    laptopBody.add(hinge);

    const lidPivot = new T.Group();
    lidPivot.position.set(0, LH + 3.6, -LD / 2 + 8);
    lidPivot.rotation.x = -T.MathUtils.degToRad(16);
    laptopBody.add(lidPivot);

    const SCREEN_LID_H = 286;
    const SCREEN_LID_T = 6.5;

    addBeveled(lidPivot, 0, SCREEN_LID_H / 2 + 3, -SCREEN_LID_T / 2, LW, SCREEN_LID_H, SCREEN_LID_T, laptopAluminumMat, { r: 10, bevel: 1.2 });

    const lidLogo = new T.Mesh(
      new T.CircleGeometry(15, 28),
      new T.MeshStandardMaterial({
        color: 0xd0e8f8,
        metalness: 0.9,
        roughness: 0.14,
        envMapIntensity: 1.6,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    lidLogo.rotation.y = Math.PI;
    lidLogo.position.set(0, SCREEN_LID_H * 0.56, -SCREEN_LID_T - 1.5);
    lidLogo.castShadow = false;
    lidPivot.add(lidLogo);

    const bezel = new T.Mesh(new T.BoxGeometry(LW - 5, SCREEN_LID_H - 5, 2.0), laptopBezelMat);
    bezel.position.set(0, SCREEN_LID_H / 2 + 3, 0.6);
    bezel.castShadow = false;
    lidPivot.add(bezel);

    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = 1280;
    screenCanvas.height = 800;
    const screenCtx = screenCanvas.getContext("2d");
    const screenTex = new T.CanvasTexture(screenCanvas);
    screenTex.colorSpace = T.SRGBColorSpace;
    screenTex.anisotropy = Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() || 4);

    const DISPLAY_W = 412;
    const DISPLAY_H = 258;
    const screenMesh = new T.Mesh(
      new T.PlaneGeometry(DISPLAY_W, DISPLAY_H),
      new T.MeshBasicMaterial({
        map: screenTex,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    screenMesh.position.set(0, SCREEN_LID_H / 2 + 6, 2.25);
    screenMesh.castShadow = false;
    lidPivot.add(screenMesh);

    const laptopScreenGlassMat = new T.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.02,
      roughness: 0.06,
      transparent: true,
      opacity: 0.024,
      depthWrite: false,
      clearcoat: 0.85,
      clearcoatRoughness: 0.06,
      envMapIntensity: 0.52,
    });
    const screenGlare = new T.Mesh(new T.PlaneGeometry(DISPLAY_W, DISPLAY_H), laptopScreenGlassMat);
    screenGlare.position.set(0, SCREEN_LID_H / 2 + 6, 2.85);
    screenGlare.castShadow = false;
    screenGlare.renderOrder = 5;
    lidPivot.add(screenGlare);

    const mouseGroup = new T.Group();
    mouseGroup.position.set(256, 3.8, 60);
    mouseGroup.rotation.y = 0.08;
    laptopStation.add(mouseGroup);

    const mouseBody = new T.Mesh(
      new T.SphereGeometry(36, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      mats.anodizedCharcoal,
    );
    mouseBody.scale.set(0.95, 0.72, 1.58);
    mouseBody.position.set(0, 2, 0);
    mouseGroup.add(mouseBody);
    const mouseWheel = new T.Mesh(new T.CylinderGeometry(3.6, 3.6, 10, 12), mats.brushedSilver);
    mouseWheel.rotation.z = Math.PI / 2;
    mouseWheel.position.set(0, 22, -19);
    mouseGroup.add(mouseWheel);

    // -------------------------------------------------------------------------
    // 6. 3D CLEANROOM LABWARE VAULT (GRAND TALL SHOWCASE — ALL 67 OPENPREP CONSUMABLES ON +X WALL)
    // -------------------------------------------------------------------------
    const labVault = window.OpenPrepLabVault?.createLabVault?.(T, renderer, mats, {
      floorY: FLOOR_Y,
      roomMinZ: ROOM_MIN_Z,
      position: [ROOM_MAX_X - 42, 0, -160],
      rotationY: -Math.PI / 2,
      vaultW: 3360,
      vaultD: 420,
      vaultH: 2480,
      itemScale: 1.32,
    }) || null;
    if (labVault) {
      group.add(labVault.group);
    }

    // Merge static architectural groups by material (collapses ~299 static room/bench/louver/laptop meshes into ~38 draw calls!)
    const mergeStatic = window.OpenPrepGeomOpt?.mergeStaticMeshes;
    if (mergeStatic) {
      mergeStatic(T, floorPlinthGroup, { exclude: [floorMesh, shadowCatcher], mergeTransparent: false });
      mergeStatic(T, rightGlassWallGroup, { exclude: [brGlassPane], mergeTransparent: false });
      mergeStatic(T, ringGroup, { exclude: [ringDownLight], mergeTransparent: false });
      mergeStatic(T, benchGroup, { mergeTransparent: false });
      mergeStatic(T, padGroup, { exclude: [padScreenMesh, padScreenGlare], mergeTransparent: false });
      mergeStatic(T, lidPivot, { exclude: [screenMesh, screenGlare, lidLogo], mergeTransparent: false });
      mergeStatic(T, laptopBody, { exclude: [lidPivot, kbPlane, trackpad], mergeTransparent: false });
      mergeStatic(T, group, {
        exclude: [
          floorPlinthGroup,
          rightGlassWallGroup,
          ringGroup,
          benchGroup,
          researcherGroup,
          laptopStation,
          lbMesh,
          lbGlareMesh,
          lightboxGlow,
          ...(labVault ? [labVault.group] : []),
        ],
        mergeTransparent: false,
      });
    }

    // Real-time dual planar reflection passes with exact AABB frustum culling & camera/state caching:
    // (1) Back-Right Smoked Glass Curtain Wall (X = ROOM_MAX_X - 14)
    // (2) Polished Concrete Floor (Y = FLOOR_Y)
    const _camPos = new T.Vector3();
    const _camQuat = new T.Quaternion();
    const _lookDir = new T.Vector3();
    const _target = new T.Vector3();
    const _up = new T.Vector3();
    const _frustum = new T.Frustum();
    const _projScreenMat = new T.Matrix4();
    const _glassBox = new T.Box3();
    const _floorBox = new T.Box3();
    let _boundsReady = false;
    let _lastReflKey = "";

    const _hiddenScratch = [];

    function renderReflection(r, mainScene, mainCamera, rootGroup = null, keepChild = null, opts = null) {
      if (!group.visible) return;
      mainCamera.updateMatrixWorld();
      mainCamera.getWorldPosition(_camPos);
      mainCamera.getWorldQuaternion(_camQuat);

      if (!_boundsReady) {
        group.updateMatrixWorld(true);
        _glassBox.setFromObject(brGlassPane);
        _floorBox.setFromObject(floorMesh);
        _boundsReady = true;
      }

      _projScreenMat.multiplyMatrices(mainCamera.projectionMatrix, mainCamera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_projScreenMat);

      const glassPlaneX = ROOM_MAX_X - 14;
      const needGlass = _camPos.x < glassPlaneX - 40 && _frustum.intersectsBox(_glassBox);
      const needFloor = _camPos.y > FLOOR_Y + 8 && _frustum.intersectsBox(_floorBox);
      if (!needGlass && !needFloor) return;

      const me = mainCamera.matrixWorld.elements;
      const pe = mainCamera.projectionMatrix.elements;
      const reflKey = `${Math.round(me[12] * 2)},${Math.round(me[13] * 2)},${Math.round(me[14] * 2)}|${Math.round(me[8] * 1000)},${Math.round(me[9] * 1000)},${Math.round(me[10] * 1000)},${Math.round(me[4] * 1000)}|${Math.round(pe[0] * 1000)},${Math.round(pe[5] * 1000)}|${needGlass ? 1 : 0}${needFloor ? 1 : 0}|${opts?.vaultIsolated ? 1 : 0}`;
      if (!reflectionDirty && !opts?.forceDirty && reflKey === _lastReflKey) {
        return;
      }
      _lastReflKey = reflKey;
      reflectionDirty = false;

      // Hide tiny internal liquid-handling deck/pipettor meshes inside `rootGroup` (~80% of draw calls, invisible in reflections!)
      // Swap 67 detailed 3D vault items to a 1-draw-call colored InstancedMesh proxy during reflection passes!
      labVault?.setReflectionMode(true);
      _hiddenScratch.length = 0;
      if (rootGroup && keepChild) {
        const kids = rootGroup.children;
        for (let i = 0; i < kids.length; i++) {
          const c = kids[i];
          if (c !== keepChild && c.visible) {
            c.visible = false;
            _hiddenScratch.push(c);
          }
        }
      }

      const prevRT = r.getRenderTarget();
      const prevTone = r.toneMapping;
      const prevShadowAuto = r.shadowMap.autoUpdate;

      r.shadowMap.autoUpdate = false;
      r.toneMapping = T.NoToneMapping;

      // Pass A: Back-Right Smoked Glass Wall Reflection (across X = ROOM_MAX_X - 14)
      if (needGlass) {
        _lookDir.set(0, 0, -1).applyQuaternion(_camQuat);
        _target.copy(_camPos).addScaledVector(_lookDir, 1000);
        _up.set(0, 1, 0).applyQuaternion(_camQuat);

        virtualCamera.fov = mainCamera.fov;
        virtualCamera.aspect = mainCamera.aspect;
        virtualCamera.near = mainCamera.near;
        virtualCamera.far = mainCamera.far;
        virtualCamera.position.set(2 * glassPlaneX - _camPos.x, _camPos.y, _camPos.z);
        _target.x = 2 * glassPlaneX - _target.x;
        _up.x = -_up.x;
        virtualCamera.up.copy(_up);
        virtualCamera.lookAt(_target);
        virtualCamera.updateMatrixWorld(true);
        virtualCamera.updateProjectionMatrix();

        glassTextureMatrix.copy(biasMatrix);
        glassTextureMatrix.multiply(virtualCamera.projectionMatrix);
        glassTextureMatrix.multiply(virtualCamera.matrixWorldInverse);

        rightGlassWallGroup.visible = false;
        const vaultPrevVis = labVault ? labVault.group.visible : false;
        if (labVault) labVault.group.visible = false;
        r.setRenderTarget(glassReflectRT);
        r.clear();
        r.render(mainScene, virtualCamera);
        if (labVault) labVault.group.visible = vaultPrevVis;
        rightGlassWallGroup.visible = true;
      }

      // Pass B: Polished Concrete Floor Reflection (across Y = FLOOR_Y)
      if (needFloor) {
        _lookDir.set(0, 0, -1).applyQuaternion(_camQuat);
        _target.copy(_camPos).addScaledVector(_lookDir, 1000);
        _up.set(0, 1, 0).applyQuaternion(_camQuat);

        virtualCamera.fov = mainCamera.fov;
        virtualCamera.aspect = mainCamera.aspect;
        virtualCamera.near = mainCamera.near;
        virtualCamera.far = mainCamera.far;
        virtualCamera.position.set(_camPos.x, 2 * FLOOR_Y - _camPos.y, _camPos.z);
        _target.y = 2 * FLOOR_Y - _target.y;
        _up.y = -_up.y;
        virtualCamera.up.copy(_up);
        virtualCamera.lookAt(_target);
        virtualCamera.updateMatrixWorld(true);
        virtualCamera.updateProjectionMatrix();

        textureMatrix.copy(biasMatrix);
        textureMatrix.multiply(virtualCamera.projectionMatrix);
        textureMatrix.multiply(virtualCamera.matrixWorldInverse);

        floorPlinthGroup.visible = false;
        r.setRenderTarget(reflectRT);
        r.clear();
        r.render(mainScene, virtualCamera);
        floorPlinthGroup.visible = true;
      }

      for (let i = 0; i < _hiddenScratch.length; i++) {
        _hiddenScratch[i].visible = true;
      }
      _hiddenScratch.length = 0;
      labVault?.setReflectionMode(false);

      r.setRenderTarget(prevRT);
      r.toneMapping = prevTone;
      r.shadowMap.autoUpdate = prevShadowAuto;
    }

    let lastSig = "";
    function update(s, ui = {}) {
      if (!laptopStation.visible && !researcherGroup.visible) return;
      let chSig = "";
      for (let i = 0; i < s.channels.length; i++) {
        const c = s.channels[i];
        chSig += `${c.enabled ? 1 : 0}${c.tip ? 1 : 0},${Math.round(c.liquid)},${Math.round(c.dst)};`;
      }
      const sig = `${s.index}|${Math.floor(s.elapsed * 2)}|${s.plate}|${s.tool}|${s.scannedBarcode || ""}|${Math.round(s.temp * 10)}|${Math.round(s.heat * 10)}|${Math.round(s.rpm)}|${Math.round(s.pcr * 10)}|${s.cycle}|${s.lid}|${ui.playing ? 1 : 0}|${chSig}`;
      if (sig === lastSig) return;
      lastSig = sig;
      paintAlabStudioScreen(screenCtx, s, ui);
      screenTex.needsUpdate = true;
      paintOpenPrepPadScreen(padCtx, s, ui);
      padTex.needsUpdate = true;
    }

    function getLaptopPose() {
      group.updateMatrixWorld(true);
      const target = new T.Vector3();
      screenMesh.getWorldPosition(target);
      const normal = new T.Vector3(0, 0, 1).applyQuaternion(
        screenMesh.getWorldQuaternion(new T.Quaternion()),
      ).normalize();
      return { target, normal, width: DISPLAY_W, height: DISPLAY_H };
    }

    function setForegroundHidden(hidden) {
      const vis = !hidden;
      benchGroup.visible = vis;
      laptopStation.visible = vis;
      researcherGroup.visible = vis;
      reflectionDirty = true;
    }

    return {
      group,
      update,
      renderReflection,
      getLaptopPose,
      setForegroundHidden,
      labVault,
      researcherReady,
      roomCenter: new T.Vector3(ROOM_CX + 40, 140, ROOM_CZ - 40),
      benchTopY: BENCH_TOP_Y,
      floorY: FLOOR_Y,
    };
  }

  return { createLabRoom };
})();
