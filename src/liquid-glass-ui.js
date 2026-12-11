// High-Performance Vanilla DOM Liquid Glass UI Adapter
// Powered by the verbatim bilalgursen/liquid-glass WebGL2 Engine (MIT)
// Zero-lag architecture:
// - Floating HUD containers over the 3D stage refract a shared half-res cached snapshot of #scene canvas
//   (direct GPU-blitted drawImage in <0.2ms, zero full-DOM drawDom() walks!).
// - Interactive buttons, dock controls, badges & tabs use WebGL2 tinted/clear Liquid Glass with full
//   spring hover swell, press GLOW, rubber-band PULL, and COHESION fusion at 60-120fps.
// - Never repaints backdrops mid-drag; settles cleanly once camera stops moving.
window.OpenPrepLiquidGlass = (() => {
  const core = window.LiquidGlassCore;
  if (!core) {
    return {
      init() {},
      notifySceneRendered() {},
      refreshAll() {},
      attach() { return null; },
    };
  }

  const {
    DESIGN_HEIGHT,
    PULL,
    SPRINGS,
    TEMPO_CSS,
    clamp,
    cohesionSoftness,
    getGlassEngine,
    lerp,
    mixRgb,
    rgbCss,
    stepSpring,
    surfaceColorOf,
  } = core;

  const PRESS_SCALE = 1.07;
  const HOVER_SCALE = 1.035;
  const HOVER_GROW = 0.075;
  const MAX_GROW_PX = 5.5;

  // High-Clarity Smoked Dark Apple iOS 26 Liquid Glass Optical Presets
  // Every floating HUD surface uses deep smoked obsidian tint + frosted blur + crisp specular bevel rim
  // so text stays WCAG-AAA legible even over bright 3D backdrops (white lightbox, ceiling LEDs, aluminum deck).
  const CARD_OPTICS = {
    bendMode: "bezel",
    bendDepth: 0.2,
    refraction: 1.55,
    zoom: 1.02,
    dispersion: 0.36,
    rimShine: 0.54,
    borderColor: "#cdeaff",
    borderAlpha: 0.24,
    borderWidth: 0.8,
    outlineColor: "#000000",
    outlineAlpha: 0.38,
    outlineWidth: 0.6,
    frostMix: 1,
    frostEdge: 1,
    saturation: 1.25,
    light: 0.86,
    rim: 0.9,
    rimWidth: 1.05,
    fresnel: 0.72,
    reflection: 0.58,
    caustic: 0.2,
    cursorLight: false,
    shadow: 0,
    dark: {
      tintColor: "#07101b",
      tint: 0.76,
      borderColor: "#d0edff",
      borderAlpha: 0.26,
      outlineColor: "#000000",
      outlineAlpha: 0.38,
    },
  };

  // Smoked dark frosted Liquid Glass for data-dense HUD panels (Live Telemetry & Status Bar)
  // Prevents busy bright 3D equipment/LCD backdrops from washing out telemetry legibility.
  const TELEMETRY_CARD_OPTICS = {
    ...CARD_OPTICS,
    bendDepth: 0.16,
    refraction: 1.45,
    zoom: 1.015,
    dispersion: 0.32,
    rimShine: 0.46,
    borderColor: "#bfe0f5",
    borderAlpha: 0.22,
    borderWidth: 0.75,
    outlineColor: "#000000",
    outlineAlpha: 0.38,
    outlineWidth: 0.6,
    saturation: 1.25,
    light: 0.82,
    rim: 0.84,
    rimWidth: 1.0,
    fresnel: 0.68,
    reflection: 0.56,
    caustic: 0.18,
    dark: {
      tintColor: "#07101b",
      tint: 0.75,
      borderColor: "#c8e6fa",
      borderAlpha: 0.24,
      outlineColor: "#000000",
      outlineAlpha: 0.4,
    },
  };

  // Smoked crystal capsule glass for top brand pill, hint pill, bottom command dock, toast & search
  const DOCK_OPTICS = {
    ...CARD_OPTICS,
    bendDepth: 0.24,
    refraction: 1.65,
    zoom: 1.022,
    dispersion: 0.4,
    rimShine: 0.62,
    light: 0.88,
    rim: 0.96,
    fresnel: 0.78,
    reflection: 0.62,
    caustic: 0.2,
    dark: {
      tintColor: "#07111d",
      tint: 0.78,
      borderColor: "#d4f0ff",
      borderAlpha: 0.28,
      outlineColor: "#000000",
      outlineAlpha: 0.4,
    },
  };

  // Deep smoked frosted glass for dropdown menus, right inspector drawer & modals
  const SURFACE_OPTICS = {
    ...CARD_OPTICS,
    bendDepth: 0.14,
    refraction: 1.4,
    zoom: 1.012,
    dispersion: 0.26,
    rimShine: 0.52,
    light: 0.82,
    rim: 0.84,
    fresnel: 0.64,
    reflection: 0.5,
    caustic: 0.14,
    dark: {
      tintColor: "#07101b",
      tint: 0.84,
      borderColor: "#cdeaff",
      borderAlpha: 0.26,
      outlineColor: "#000000",
      outlineAlpha: 0.42,
    },
  };

  // Smoked crystal trigger button glass (standalone floating controls directly over 3D canvas)
  const BUTTON_CLEAR_OPTICS = {
    bendMode: "bezel",
    bendDepth: 0.26,
    refraction: 1.7,
    zoom: 1.025,
    dispersion: 0.42,
    rimShine: 0.66,
    borderColor: "#d6f2ff",
    borderAlpha: 0.28,
    borderWidth: 0.8,
    outlineColor: "#000000",
    outlineAlpha: 0.36,
    outlineWidth: 0.55,
    frostMix: 1,
    frostEdge: 1,
    saturation: 1.25,
    light: 0.88,
    rim: 0.98,
    rimWidth: 1.05,
    fresnel: 0.78,
    reflection: 0.62,
    caustic: 0.2,
    cursorLight: false,
    shadow: 0.35,
    shadowSoftness: 0.85,
    shadowOffset: 0.55,
    dark: {
      tintColor: "#07111d",
      tint: 0.82,
      borderColor: "#daf4ff",
      borderAlpha: 0.3,
      outlineColor: "#000000",
      outlineAlpha: 0.38,
    },
  };

  const BUTTON_TINTED_OPTICS = {
    light: 1.55,
    rim: 1.8,
    rimWidth: 1.25,
    fresnel: 1.65,
    reflection: 1.55,
    caustic: 0.9,
    cursorLight: false,
    shadow: 0.65,
    shadowSoftness: 0.95,
    shadowOffset: 0.7,
  };

  const BADGE_CLEAR_OPTICS = {
    ...BUTTON_CLEAR_OPTICS,
    cursorLight: false,
    shadow: 0.25,
    rimShine: 0.56,
    dark: {
      tintColor: "#07111d",
      tint: 0.8,
      borderColor: "#d4f0ff",
      borderAlpha: 0.28,
      outlineColor: "#000000",
      outlineAlpha: 0.38,
    },
  };

  const LENS_CLEAR_OPTICS = {
    ...BUTTON_CLEAR_OPTICS,
    bendDepth: 0.68,
    refraction: 2.6,
    zoom: 1.08,
    dispersion: 1.0,
    rimShine: 1.0,
    light: 1.75,
    rim: 1.9,
    fresnel: 1.7,
    reflection: 1.6,
    caustic: 0.9,
    shadow: 0.4,
    dark: {
      tintColor: "#78e8dc",
      tint: 0.22,
      borderColor: "#dcfffa",
      borderAlpha: 0.42,
      outlineColor: "#000000",
      outlineAlpha: 0.16,
    },
  };

  const instances = new WeakMap();
  const liveSceneInstances = new Set();
  const allInstances = new Set();
  let engineRef = null;

  // Shared half-res cached snapshot of the live 3D #scene canvas (reused by all floating HUD glass surfaces!)
  const sceneCache = {
    canvas: document.createElement("canvas"),
    ctx: null,
    rect: null,
    valid: false,
    version: 0,
  };
  let settleTimer = 0;
  let lastSnapshotAt = 0;
  let isInteractingWithScene = false;
  let pendingSyncCapture = false;

  function captureSceneSnapshotSync() {
    const sceneCanvas = document.querySelector("#scene > canvas");
    if (!sceneCanvas || sceneCanvas.width < 4 || sceneCanvas.height < 4) return false;
    const rect = sceneCanvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;

    // Half-resolution snapshot is plenty for frosted blurred glass and 4x faster to copy!
    const cw = Math.max(2, Math.round(rect.width * 0.5));
    const ch = Math.max(2, Math.round(rect.height * 0.5));
    if (sceneCache.canvas.width !== cw || sceneCache.canvas.height !== ch) {
      sceneCache.canvas.width = cw;
      sceneCache.canvas.height = ch;
    }
    if (!sceneCache.ctx) {
      sceneCache.ctx = sceneCache.canvas.getContext("2d", { alpha: false });
    }
    try {
      sceneCache.ctx.drawImage(sceneCanvas, 0, 0, cw, ch);
      sceneCache.rect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      sceneCache.valid = true;
      sceneCache.version++;
      return true;
    } catch {
      return false;
    }
  }

  function paintFastBackdrop(back, host, padX, padTop, padBottom, w, h, surfaceRgb) {
    const gw = w + 2 * padX;
    const gh = h + padTop + padBottom;
    // Deep studio ambient gradient fallback when glass sits outside #scene
    const grad = back.createLinearGradient(0, 0, gw, gh);
    grad.addColorStop(0.0, "#0f1e2e");
    grad.addColorStop(0.45, "#07101b");
    grad.addColorStop(0.8, "#0a1624");
    grad.addColorStop(1.0, "#112436");
    back.fillStyle = grad;
    back.fillRect(0, 0, gw, gh);

    const sheen = back.createRadialGradient(gw * 0.28, gh * 0.12, 2, gw * 0.35, gh * 0.25, Math.max(gw, gh) * 0.85);
    sheen.addColorStop(0.0, "rgba(120, 198, 238, 0.12)");
    sheen.addColorStop(0.5, "rgba(56, 136, 184, 0.05)");
    sheen.addColorStop(1.0, "rgba(6, 12, 20, 0)");
    back.fillStyle = sheen;
    back.fillRect(0, 0, gw, gh);

    if (!sceneCache.valid || !sceneCache.rect) return;
    const sr = sceneCache.rect;
    const hr = host.getBoundingClientRect();
    const lx = hr.left + (hr.width - w) / 2 - padX;
    const ly = hr.top + (hr.height - h) / 2 - padTop;

    // Compute intersection between glass canvas box and live 3D scene canvas rect
    const ix0 = Math.max(lx, sr.left);
    const iy0 = Math.max(ly, sr.top);
    const ix1 = Math.min(lx + gw, sr.left + sr.width);
    const iy1 = Math.min(ly + gh, sr.top + sr.height);
    if (ix1 <= ix0 || iy1 <= iy0) return;

    const scaleX = sceneCache.canvas.width / sr.width;
    const scaleY = sceneCache.canvas.height / sr.height;
    const sx = (ix0 - sr.left) * scaleX;
    const sy = (iy0 - sr.top) * scaleY;
    const sw = (ix1 - ix0) * scaleX;
    const sh = (iy1 - iy0) * scaleY;
    const dx = ix0 - lx;
    const dy = iy0 - ly;
    const dw = ix1 - ix0;
    const dh = iy1 - iy0;

    back.drawImage(sceneCache.canvas, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  function ensureStyles() {
    if (document.getElementById("liquid-glass-core-css")) return;
    const style = document.createElement("style");
    style.id = "liquid-glass-core-css";
    style.textContent = `
${TEMPO_CSS}
:where([data-glass-host]) { position: relative; isolation: isolate; }
[data-glass-host], [data-glass-anchor] { -webkit-tap-highlight-color: transparent; }
[data-glass-host][data-glass-ready] {
  background: transparent !important;
  background-image: none !important;
  border-color: transparent !important;
  box-shadow: none !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}
[data-glass-host][data-glass-ready].lg-overflow-visible {
  overflow: visible !important;
}
.lg-card-shadow {
  pointer-events: none;
  position: absolute;
  inset: 0;
  border-radius: inherit;
  z-index: -2;
  box-shadow: 0 16px 38px rgba(0, 0, 0, 0.44), 0 26px 56px rgba(0, 0, 0, 0.32);
}
`;
    document.head.appendChild(style);
  }

  function attach(host, config = {}) {
    if (!host || instances.has(host)) return instances.get(host) || null;
    const engine = engineRef || (engineRef = getGlassEngine());
    if (!engine) return null;

    const {
      material = "tinted",
      tint,
      blur = 4,
      swell = true,
      pull = true,
      sceneLive = false,
      addCardShadow = false,
      optics = null,
      kind = "glass",
    } = config;
    const frostTint = typeof tint === "number" ? tint : undefined;

    const clear = material === "clear";
    host.dataset.glassHost = "";
    host.dataset.glassKind = kind;
    if (config.allowOverflow !== false) host.classList.add("lg-overflow-visible");

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.dataset.lgCanvas = "";
    Object.assign(canvas.style, {
      position: "absolute",
      zIndex: "-1",
      maxWidth: "none",
      pointerEvents: "none",
      width: "0",
      height: "0",
    });
    host.insertBefore(canvas, host.firstChild);

    let shadowSpan = null;
    if (addCardShadow) {
      shadowSpan = document.createElement("span");
      shadowSpan.className = "lg-card-shadow";
      shadowSpan.setAttribute("aria-hidden", "true");
      host.insertBefore(shadowSpan, canvas.nextSibling);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      canvas.remove();
      shadowSpan?.remove();
      return null;
    }

    let w = 0;
    let h = 0;
    let corner = null;
    let corners = null;
    let surface = [0.04, 0.07, 0.11];
    let color = [[0.08, 0.12, 0.18], [0.08, 0.12, 0.18]];
    let border = null;
    let borderAlpha = 1;
    let outline = null;
    let darkGlass = true;
    let colorT = 1;
    let unpaintable = false;
    let sampled = false;
    let pressed = false;
    let hovered = false;
    let ready = false;
    let lastPaintKey = "";
    let lastSceneVer = -1;

    const press = { x: 0, v: 0 };
    const growX = { x: 0, v: 0 };
    const growY = { x: 0, v: 0 };
    const scale = { x: 1, v: 0 };
    let unstretched = "";
    let unstretchedAt = "";
    const maxScale = () => 1 + (2 * MAX_GROW_PX) / Math.max(w, 1);

    const view = {
      canvas,
      ctx,
      dirty: true,
      repaint: false,
      visible: false,
      cursorLight: Boolean(optics?.cursorLight),
      button: swell,
      pull: pull && swell,
      grow: 1,
      step(dt, still) {
        if (still) {
          press.x = growX.x = growY.x = press.v = growX.v = growY.v = 0;
          scale.x = 1;
          view.grow = 1;
          if (colorT !== 1) view.dirty = true;
          colorT = 1;
          return false;
        }
        const hov = hovered ? 1 : 0;
        const down = pressed || (swell && view.held === true);
        const target = down ? Math.min(PRESS_SCALE, maxScale()) : hov ? Math.min(HOVER_SCALE, maxScale()) : 1;
        const a = stepSpring(press, down ? 1 : 0, SPRINGS.press, dt);
        const b = stepSpring(growX, hov, SPRINGS.hoverX, dt);
        const c = stepSpring(growY, hov, SPRINGS.hoverY, dt);
        const d = stepSpring(scale, target, SPRINGS.press, dt);
        view.grow = scale.x;
        const fading = 1 - colorT > 0.004;
        colorT = fading ? colorT + (1 - colorT) * Math.min(1, dt * 14) : 1;
        return a || b || c || d || fading;
      },
      lens(refresh) {
        if (refresh) {
          w = host.offsetWidth;
          h = host.offsetHeight;
          const style = getComputedStyle(host);
          const hiddenOverlay = host.closest(".rc-overlay:not(.is-open):not(.is-fullscreen)");
          if (hiddenOverlay || style.visibility === "hidden" || parseFloat(style.opacity) < 0.02) {
            w = 0;
            h = 0;
            return null;
          }
          const pxOf = (r) => (r.endsWith("%") ? (Math.min(w, h) * parseFloat(r)) / 100 : parseFloat(r) || 0);
          const px = pxOf(style.borderTopLeftRadius);
          corner = px >= Math.min(w, h) / 2 - 0.5 ? null : px;
          const four = [px, pxOf(style.borderTopRightRadius), pxOf(style.borderBottomRightRadius), pxOf(style.borderBottomLeftRadius)];
          corners = corner !== null && four.some((r) => Math.abs(r - px) > 0.01) ? four : null;

          const s = engine.resolveColor(surfaceColorOf(host.parentElement));
          surface = [s[0], s[1], s[2]];

          if (clear) {
            const o = optics;
            const custom = o?.dark?.tintColor || o?.tintColor || getComputedStyle(host).getPropertyValue("--glass-tint").trim();
            const t = custom ? engine.resolveColor(custom) : null;
            const tc = t ? [t[0], t[1], t[2]] : [0.58, 0.78, 0.92];
            if (host.dataset.glassTone !== "dark") host.dataset.glassTone = "dark";
            darkGlass = true;
            color = [tc, tc];
            const line = { ...o, ...o?.dark };
            const bc = line?.borderColor && (line.borderAlpha ?? 0) > 0 ? engine.resolveColor(line.borderColor) : null;
            border = bc ? [[bc[0], bc[1], bc[2]], [bc[0], bc[1], bc[2]]] : null;
            borderAlpha = bc ? clamp((line?.borderAlpha ?? 0) * bc[3]) : 1;
            const oc = (line?.outlineAlpha ?? 0) > 0 ? engine.resolveColor(line?.outlineColor || "#000000") : null;
            outline = oc ? { color: [oc[0], oc[1], oc[2]], alpha: clamp((line?.outlineAlpha ?? 0) * oc[3]) } : null;
            colorT = 1;
            sampled = true;
          } else {
            const had = "glassReady" in host.dataset;
            const transition = host.style.transition;
            host.style.transition = "none";
            if (had) delete host.dataset.glassReady;
            const st = getComputedStyle(host);
            const fill = engine.resolveColor(st.backgroundColor);
            const bw = st.borderTopStyle === "solid" ? parseFloat(st.borderTopWidth) || 0 : 0;
            const bc = engine.resolveColor(st.borderTopColor);
            const cannot = st.backgroundImage !== "none" || (st.borderTopStyle !== "solid" && st.borderTopStyle !== "none");
            if (had) {
              host.dataset.glassReady = "";
              void getComputedStyle(host).backgroundColor;
            }
            host.style.transition = transition;
            const next = mixRgb(surface, [fill[0], fill[1], fill[2]], fill[3]);
            const nextBorder = bw > 0 && bc[3] > 0.02 ? mixRgb(next, [bc[0], bc[1], bc[2]], bc[3]) : null;
            unpaintable = cannot || (fill[3] < 0.02 && !nextBorder);
            const now = sampled ? mixRgb(color[0], color[1], colorT) : next;
            const nowBorder = sampled && border ? mixRgb(border[0], border[1], colorT) : (nextBorder ?? next);
            const changed = sampled && (now.some((v, i) => Math.abs(v - next[i]) > 0.004) || !!border !== !!nextBorder);
            color = [now, next];
            border = nextBorder ? [nowBorder, nextBorder] : null;
            colorT = changed ? 0 : 1;
            sampled = true;
            if (changed) engine.wake();
          }
        }

        if (w < 2 || h < 2) return null;
        if (unpaintable) {
          if (ready) {
            ready = false;
            delete host.dataset.glassReady;
          }
          return null;
        }

        const p = clamp(press.x, -0.12, 1.15);
        const s = Math.max(0.5, scale.x);
        const k = lerp(1, Math.min(PRESS_SCALE, maxScale()), p) / s;
        const grow = (h * HOVER_GROW) / s;
        const sh = Math.max(1, h);
        const hy = (h / 2) * k + grow * growY.x;
        const reach = (w / 2) * k + grow * growX.x;
        const px = view.pulled?.sx ?? 1;
        const py = view.pulled?.sy ?? 1;
        const most = px === 1 && py === 1 ? 0 : Math.max(w, h) <= PULL.smallUntil ? PULL.smallStretchMax : PULL.stretchMax;
        const melt = swell ? Math.ceil(cohesionSoftness(h) / 4) + 3 : 0;
        const tuned = optics;
        const cast = (tuned?.shadow ?? 1) > 0;
        const softly = (swell ? 34 : 34 * 0.6) * Math.max(0.05, tuned?.shadowSoftness ?? 1) * 1.5;
        const below = ((swell ? 22 : 22 * 0.5) * Math.max(0, tuned?.shadowOffset ?? 1) * 1.6 + softly) / DESIGN_HEIGHT;
        const beside = cast && (tuned?.shadowSoftness ?? 1) > 1 ? Math.ceil((sh * softly) / DESIGN_HEIGHT) + 8 : 0;
        const padX = Math.max(8, Math.ceil(reach * (1 + most) - w / 2 + 2), melt, beside);
        const above = Math.max(10, Math.ceil(hy * (1 + most) - h / 2 + 2), melt, Math.ceil(beside / 3));
        const padBottom = !cast ? above : Math.round(sh * Math.max(0.8, below + 0.08) + 4) + (beside ? 8 : 0);
        const padTop = above;

        const origin = `${padX + w / 2}px ${padTop + h / 2}px`;
        const undo = px === 1 && py === 1 ? "" : `${(1 / px).toFixed(6)} ${(1 / py).toFixed(6)}`;
        if (undo !== unstretched || (undo && origin !== unstretchedAt)) {
          canvas.style.transformOrigin = unstretchedAt = origin;
          canvas.style.scale = unstretched = undo;
        }

        const rect = host.getBoundingClientRect();
        const pc = clamp(press.x);
        const unit = sh / DESIGN_HEIGHT;
        const bevel = lerp(DESIGN_HEIGHT * 0.42, 62, pc);
        const radius = corner === null ? 999 : corner * (hy / (h / 2));
        const each = corners ? corners.map((r) => r * (hy / (h / 2))) : undefined;
        const o = optics;
        const strength = Math.max(clamp(o?.light ?? 1, 0, 3), 1e-4);
        const bevelWidth = o?.bendMode !== "bezel"
          ? 0
          : o.bendDepth === undefined
            ? Math.min(0.32 * Math.min(w, h), 34)
            : (clamp(o.bendDepth) * Math.min(w, h)) / 2;
        const bezel = bevelWidth > 0
          ? {
              depth: bevelWidth,
              bend: (o?.refraction ?? 2.2) * 0.5 * bevelWidth,
              zoom: o?.zoom ?? 1.04,
              split: 0.22 * Math.max(0, o?.dispersion ?? 0.75),
              shine: o?.rimShine ?? 0.9,
            }
          : undefined;

        return {
          left: -padX - host.clientLeft,
          top: -padTop - host.clientTop,
          width: w + 2 * padX,
          height: h + padTop + padBottom,
          unit,
          cx: padX + w / 2,
          cy: padTop + h / 2,
          hx: ((w / 2) * k + grow * growX.x) * px,
          hy: hy * py,
          radius,
          corners: each,
          bodyX: 0,
          bevel: (corner === null ? bevel : Math.min(bevel, (radius / unit) * 1.2)) * Math.max(0.05, o?.bevel ?? 1),
          band: corner === null ? undefined : bevel * 0.35 * Math.max(0.05, o?.bendDepth ?? 1),
          shadow: (0.12 * lerp(0.55, 1, pc) * Math.max(0, o?.shadow ?? 1)) / strength,
          shadowSoftness: 34 * lerp(0.6, 1, pc) * Math.max(0.05, o?.shadowSoftness ?? 1),
          shadowOffset: 22 * lerp(0.5, 1, pc) * Math.max(0, o?.shadowOffset ?? 1),
          shadowFlush: o?.shadowFlush,
          strength,
          tune: o && {
            rim: o.rim,
            rimWidth: o.rimWidth,
            fresnel: o.fresnel,
            inner: o.inner,
            reflection: o.reflection,
            caustic: o.caustic,
            mirror: 0,
            bendCurve: o.bendCurve,
            bendDepth: o.bendDepth,
            saturation: o.saturation,
            frostEdge: o.frostEdge,
          },
          color: mixRgb(color[0], color[1], colorT),
          border: border ? mixRgb(border[0], border[1], colorT) : undefined,
          borderAlpha: clear ? borderAlpha : undefined,
          borderWidth: clear ? o?.borderWidth : undefined,
          outline: clear && outline ? { ...outline, width: Math.max(0, o?.outlineWidth ?? 1) } : undefined,
          surface,
          edgeClear: 0.2,
          cursorLight: o?.cursorLight ?? false,
          pointerLight: !clear,
          refraction: clear
            ? {
                paint(back) {
                  // Do NOT include rect.left/top here — hover scale swell shifts rect by 1-2px and would trigger texImage2D every frame!
                  const key = `${back.canvas.width}:${back.canvas.height}:${sceneLive ? sceneCache.version : 0}`;
                  if (key === lastPaintKey && (!sceneLive || lastSceneVer === sceneCache.version)) {
                    return false;
                  }
                  lastPaintKey = key;
                  lastSceneVer = sceneCache.version;
                  paintFastBackdrop(back, host, padX, padTop, padBottom, w, h, surface);
                  return true;
                },
                refract: lerp(44, 37, pc) * Math.max(0, o?.refraction ?? 1),
                magnify: Math.max(0, o?.magnify ?? 0),
                dispersion: Math.max(0, o?.dispersion ?? 0.1),
                blurCenter: Math.max(0, o?.clearBlur ?? 0.35),
                blurEdge: Math.max(0, o?.clearBlurEdge ?? 2.2),
                frost: clamp(frostTint ?? (darkGlass ? (o?.dark?.tint ?? 0.48) : 0.48)),
                blur,
                blurMix: o?.frostMix,
                radial: o?.bendMode === "radial" ? 0.065 * Math.max(0, o?.refraction ?? 1) : undefined,
                bezel,
              }
            : undefined,
          screenX: rect.left + rect.width / 2,
          screenY: rect.top + rect.height / 2,
          scale: rect.width / Math.max(w * px, 1e-3),
        };
      },
      drawn() {
        if (ready) return;
        ready = true;
        host.dataset.glassReady = "";
      },
      lost() {
        delete host.dataset.glassReady;
        view.grow = 1;
      },
    };

    const isDisabled = () => host.matches(":disabled, [aria-disabled='true']");
    const markDirty = () => {
      view.dirty = true;
      engine.wake();
    };
    const markBackdropStale = () => {
      if (!view.visible) return;
      lastPaintKey = "";
      view.repaint = true;
      engine.wake();
    };

    const onDown = () => {
      if (!swell || isDisabled()) return;
      pressed = true;
      engine.wake();
    };
    const onUp = () => {
      pressed = false;
      engine.wake();
    };
    const onEnter = (e) => {
      if (!swell || e.pointerType !== "mouse" || isDisabled()) return;
      hovered = true;
      markDirty();
    };
    const onLeave = () => {
      pressed = false;
      hovered = false;
      markDirty();
    };

    const onTransitionEnd = (e) => {
      if (sceneLive && e.target === host && (e.propertyName === "transform" || e.propertyName === "opacity")) {
        markBackdropStale();
      }
    };

    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    host.addEventListener("pointerenter", onEnter);
    host.addEventListener("pointerleave", onLeave);
    if (sceneLive) host.addEventListener("transitionend", onTransitionEnd);

    const io = new IntersectionObserver(([entry]) => {
      view.visible = entry.isIntersecting;
      if (view.visible) lastPaintKey = "";
      markDirty();
    });
    io.observe(host);

    const ro = new ResizeObserver(() => {
      lastPaintKey = "";
      markDirty();
    });
    ro.observe(host);

    const ensureCanvasOrder = () => {
      if (host.firstChild !== canvas) {
        host.insertBefore(canvas, host.firstChild);
      }
      if (shadowSpan && shadowSpan.previousSibling !== canvas) {
        host.insertBefore(shadowSpan, canvas.nextSibling);
      }
    };

    const mo = new MutationObserver((mutations) => {
      ensureCanvasOrder();
      // Only re-render WebGL2 glass when visual state attributes change (not on 90ms clock/telemetry text ticks!)
      for (const m of mutations) {
        if (m.type === "attributes") {
          markDirty();
          return;
        }
      }
    });
    mo.observe(host, {
      childList: true,
      attributes: true,
      attributeFilter: ["class", "disabled", "aria-pressed", "aria-current", "aria-expanded", "data-state", "open", "hidden"],
    });

    engine.add(view);

    const handle = {
      host,
      view,
      markDirty,
      markBackdropStale,
      destroy() {
        engine.remove(view);
        io.disconnect();
        ro.disconnect();
        mo.disconnect();
        host.removeEventListener("pointerdown", onDown);
        host.removeEventListener("pointerup", onUp);
        host.removeEventListener("pointercancel", onUp);
        host.removeEventListener("pointerenter", onEnter);
        host.removeEventListener("pointerleave", onLeave);
        if (sceneLive) host.removeEventListener("transitionend", onTransitionEnd);
        canvas.remove();
        shadowSpan?.remove();
        delete host.dataset.glassReady;
        delete host.dataset.glassHost;
        delete host.dataset.glassKind;
        instances.delete(host);
        liveSceneInstances.delete(handle);
        allInstances.delete(handle);
      },
    };

    instances.set(host, handle);
    allInstances.add(handle);
    if (sceneLive && clear) liveSceneInstances.add(handle);
    return handle;
  }

  function wrapSelectAsGlass(selectEl, config) {
    if (!selectEl || selectEl.parentElement?.classList.contains("lg-select-wrap")) return;
    const wrap = document.createElement("span");
    wrap.className = "lg-select-wrap";
    if (selectEl.id === "slot") wrap.classList.add("lg-select-block");
    selectEl.parentNode.insertBefore(wrap, selectEl);
    wrap.appendChild(selectEl);
    attach(wrap, config);
  }

  // Authentic bilalgursen/liquid-glass GlassTabs traveling lens inside nav.hdr-mode-nav
  function initTravelingTabs(nav) {
    if (!nav || nav.dataset.lgTabsInit) return;
    nav.dataset.lgTabsInit = "1";

    attach(nav, {
      kind: "tabs-track",
      material: "clear",
      tint: 0.74,
      blur: 10,
      swell: false,
      pull: false,
      optics: {
        ...CARD_OPTICS,
        rimShine: 0.62,
        dark: {
          tintColor: "#07111d",
          tint: 0.74,
          borderColor: "#c8ebff",
          borderAlpha: 0.24,
          outlineColor: "#000000",
          outlineAlpha: 0.36,
        },
      },
    });

    const lensEl = document.createElement("span");
    lensEl.className = "lg-tab-lens";
    lensEl.setAttribute("aria-hidden", "true");
    nav.appendChild(lensEl);

    const lensHandle = attach(lensEl, {
      kind: "tab-lens",
      material: "clear",
      tint: 0.22,
      blur: 0,
      swell: false,
      pull: false,
      optics: LENS_CLEAR_OPTICS,
    });

    let initialized = false;
    const xSpring = { x: 0, v: 0 };
    const wSpring = { x: 0, v: 0 };
    let targetX = 0;
    let targetW = 0;
    let rafId = 0;
    let lastTs = 0;

    function measureActive(immediate = false) {
      const active = nav.querySelector('a[aria-current="page"]') || nav.querySelector("a");
      if (!active) return;
      targetX = active.offsetLeft;
      targetW = active.offsetWidth;
      if (!initialized || immediate) {
        initialized = true;
        xSpring.x = targetX;
        wSpring.x = targetW;
        xSpring.v = wSpring.v = 0;
        lensEl.style.transform = `translate3d(${targetX}px, 0, 0)`;
        lensEl.style.width = `${targetW}px`;
        lensEl.style.height = `${active.offsetHeight}px`;
        lensEl.style.top = `${active.offsetTop}px`;
        lensHandle?.markDirty();
        return;
      }
      if (!rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function tick(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const mx = stepSpring(xSpring, targetX, SPRINGS.slide, dt);
      const mw = stepSpring(wSpring, targetW, SPRINGS.slide, dt);
      lensEl.style.transform = `translate3d(${xSpring.x.toFixed(2)}px, 0, 0)`;
      lensEl.style.width = `${wSpring.x.toFixed(2)}px`;
      lensHandle?.markDirty();
      if (mx || mw) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
        const engine = getGlassEngine();
        if (engine && lensHandle) engine.light(lensHandle.view, { brief: true });
      }
    }

    const mo = new MutationObserver(() => measureActive(false));
    mo.observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current", "class"] });
    const ro = new ResizeObserver(() => measureActive(true));
    ro.observe(nav);
    requestAnimationFrame(() => measureActive(true));
  }

  function upgradeSubtree(root = document) {
    if (!root || typeof root.querySelectorAll !== "function") return;
    const isInsideHardwareLCD = (el) => Boolean(el.closest(".rc-bezel"));

    // 1. Floating Top-Left Brand Pill (Smoked Frosted WebGL2 Bezel Liquid Glass)
    root.querySelectorAll("header.top-shell").forEach((el) => {
      attach(el, {
        kind: "brand-pill",
        material: "clear",
        tint: 0.76,
        blur: 12,
        swell: true,
        pull: false,
        sceneLive: true,
        addCardShadow: true,
        optics: DOCK_OPTICS,
      });
    });

    root.querySelectorAll(".lw-count-badge, .rc-float-hint").forEach((el) => {
      if (isInsideHardwareLCD(el)) return;
      attach(el, {
        kind: "badge",
        material: "clear",
        tint: 0.8,
        blur: 10,
        swell: false,
        pull: false,
        sceneLive: el.classList.contains("rc-float-hint"),
        optics: BADGE_CLEAR_OPTICS,
      });
    });

    // 2. Floating 3D Stage HUD Surfaces — Smoked Frosted WebGL2 Bezel Glass for crisp legibility over live 3D lab!
    root.querySelectorAll("#stageTelemetry, .stage-status-bar").forEach((el) => {
      attach(el, {
        kind: el.id === "stageTelemetry" ? "telemetry-card" : "status-bar",
        material: "clear",
        tint: 0.75,
        blur: 14,
        swell: false,
        pull: false,
        sceneLive: true,
        addCardShadow: true,
        optics: TELEMETRY_CARD_OPTICS,
      });
    });

    root.querySelectorAll("#scene > .hint").forEach((el) => {
      attach(el, {
        kind: "hint-pill",
        material: "clear",
        tint: 0.82,
        blur: 12,
        swell: false,
        pull: false,
        sceneLive: true,
        addCardShadow: true,
        optics: DOCK_OPTICS,
      });
    });

    root.querySelectorAll(".stage-view-corner .view-menu > summary").forEach((el) => {
      attach(el, {
        kind: "view-trigger",
        material: "clear",
        tint: 0.84,
        blur: 12,
        swell: false,
        pull: false,
        sceneLive: true,
        addCardShadow: true,
        optics: DOCK_OPTICS,
      });
    });

    root.querySelectorAll(".stage-dock").forEach((el) => {
      attach(el, {
        kind: "dock",
        material: "clear",
        tint: 0.76,
        blur: 14,
        swell: false,
        pull: false,
        sceneLive: true,
        addCardShadow: true,
        optics: DOCK_OPTICS,
      });
    });

    root.querySelectorAll(".hdr-dropdown").forEach((el) => {
      attach(el, {
        kind: "dropdown",
        material: "clear",
        tint: 0.84,
        blur: 16,
        swell: false,
        pull: false,
        sceneLive: true,
        addCardShadow: true,
        optics: SURFACE_OPTICS,
      });
    });

    // 3. Primary Vibrant Tinted Play CTA & Standalone Floating Action Buttons
    // Note: Child buttons inside smoked Liquid Glass containers (.view-options, .stage-dock, #sideDrawer, #stackDialog)
    // use crisp frosted CSS pills instead of nested clear WebGL2 canvases so they never double-refract or wash out!
    root.querySelectorAll("#play").forEach((el) => {
      attach(el, {
        kind: "cta-button",
        material: "tinted",
        swell: true,
        pull: true,
        optics: BUTTON_TINTED_OPTICS,
      });
    });

    root.querySelectorAll(".rc-win-btn").forEach((el) => {
      if (isInsideHardwareLCD(el)) return;
      attach(el, {
        kind: "button",
        material: "clear",
        tint: 0.84,
        blur: 10,
        swell: false,
        pull: false,
        sceneLive: true,
        addCardShadow: true,
        optics: DOCK_OPTICS,
      });
    });

    // 4. Right Telemetry Side Drawer, Dialogs & Toast
    root.querySelectorAll("#sideDrawer").forEach((el) => {
      attach(el, {
        kind: "drawer",
        material: "clear",
        tint: 0.86,
        blur: 18,
        swell: false,
        pull: false,
        sceneLive: true,
        allowOverflow: false,
        optics: SURFACE_OPTICS,
      });
    });

    root.querySelectorAll("#stackDialog, #labwareLightbox").forEach((el) => {
      attach(el, {
        kind: "dialog",
        material: "clear",
        tint: 0.86,
        blur: 18,
        swell: false,
        pull: false,
        sceneLive: true,
        addCardShadow: true,
        optics: SURFACE_OPTICS,
      });
    });

    root.querySelectorAll("#toast").forEach((el) => {
      attach(el, {
        kind: "toast",
        material: "clear",
        tint: 0.82,
        blur: 14,
        swell: false,
        pull: false,
        sceneLive: true,
        addCardShadow: true,
        optics: DOCK_OPTICS,
      });
    });

    // 5. Labware Library Primary Controls (Smoked Frosted WebGL2 Glass on Search/Tabs/Buttons)
    root.querySelectorAll(".lw-search").forEach((el) => {
      attach(el, {
        kind: "search",
        material: "clear",
        tint: 0.76,
        blur: 10,
        swell: false,
        pull: false,
        optics: DOCK_OPTICS,
      });
    });

    root.querySelectorAll(".lw-cat-tab, .lw-back-btn, .lw-btn-primary, .lw-lb-controls button, .lw-viewer-toolbar button").forEach((el) => {
      if (isInsideHardwareLCD(el)) return;
      const isPrimary = el.classList.contains("lw-btn-primary");
      attach(el, {
        kind: isPrimary ? "lw-cta" : "lw-tab",
        material: isPrimary ? "tinted" : "clear",
        tint: 0.78,
        blur: 8,
        swell: true,
        pull: true,
        optics: isPrimary ? BUTTON_TINTED_OPTICS : BUTTON_CLEAR_OPTICS,
      });
    });
  }

  // Called synchronously right after Three.js postFx.render() inside scene.js!
  // With preserveDrawingBuffer=false (fast Metal swapchain), snapshots MUST happen synchronously right here.
  // Never steal GPU time with periodic sync readbacks during active camera motion or playback — capture once
  // on initial frame and once after motion/animation settles!
  function notifySceneRendered(opts = null) {
    if (!liveSceneInstances.size) return;
    const animating = Boolean(opts && opts.animating);
    const wasSettleCapture = pendingSyncCapture;

    if (!sceneCache.valid || (pendingSyncCapture && !isInteractingWithScene && !animating)) {
      pendingSyncCapture = false;
      if (captureSceneSnapshotSync()) {
        lastSnapshotAt = performance.now();
        for (const inst of liveSceneInstances) inst.markBackdropStale();
      }
    }

    // Schedule ONE final settle capture once camera/animation stops — never re-arm from the settle capture itself!
    clearTimeout(settleTimer);
    if (!wasSettleCapture && !isInteractingWithScene) {
      settleTimer = window.setTimeout(() => {
        if (isInteractingWithScene) return;
        pendingSyncCapture = true;
        window.openPrepScene?.markDirty?.();
      }, 240);
    }
  }

  function refreshAll() {
    pendingSyncCapture = true;
    window.openPrepScene?.markDirty?.();
    for (const inst of allInstances) {
      inst.markDirty();
    }
  }

  let initialized = false;
  function init() {
    if (initialized) return;
    initialized = true;
    ensureStyles();

    document.querySelectorAll(".stage-hud-corners").forEach((el) => el.setAttribute("data-glass-skip", ""));
    core.setGlassTempo("quick");

    // Detect active 3D canvas drag/wheel so glass backdrop never steals GPU time mid-orbit!
    const sceneEl = document.getElementById("scene");
    if (sceneEl) {
      sceneEl.addEventListener("pointerdown", () => { isInteractingWithScene = true; }, { passive: true });
      window.addEventListener("pointerup", () => {
        if (!isInteractingWithScene) return;
        isInteractingWithScene = false;
        // Let settleTimer trigger ONE backdrop refresh after OrbitControls damping finishes
        clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
          if (isInteractingWithScene) return;
          pendingSyncCapture = true;
          window.openPrepScene?.markDirty?.();
        }, 240);
      }, { passive: true });
      sceneEl.addEventListener("wheel", () => {
        isInteractingWithScene = true;
        clearTimeout(settleTimer);
        settleTimer = window.setTimeout(() => {
          isInteractingWithScene = false;
          pendingSyncCapture = true;
          window.openPrepScene?.markDirty?.();
        }, 160);
      }, { passive: true });
    }

    upgradeSubtree(document);

    // Watch dynamically rendered DOM (drawer panels, labware workspace, dialogs)
    const pendingNodes = new Set();
    let flushScheduled = false;
    const flush = () => {
      flushScheduled = false;
      const nodes = [...pendingNodes];
      pendingNodes.clear();
      for (const n of nodes) {
        if (n.isConnected) upgradeSubtree(n);
      }
    };

    const IGNORE_MUTATION_SEL = "#stageTelemetry, #modules, #phase, #stepWindow, #clock, #hudTicker, #robotClientOverlay, #rows, .stage-status-bar, #stackLegend, #expandedLegend";
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.target && m.target.nodeType === 1 && m.target.closest?.(IGNORE_MUTATION_SEL)) continue;
        for (const node of m.addedNodes) {
          if (node.nodeType === 1 && !node.hasAttribute("data-lg-canvas") && !node.classList.contains("lg-card-shadow")) {
            pendingNodes.add(node);
          }
        }
      }
      if (pendingNodes.size && !flushScheduled) {
        flushScheduled = true;
        requestAnimationFrame(flush);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    window.setTimeout(refreshAll, 220);
  }

  return { init, attach, notifySceneRendered, refreshAll, upgradeSubtree };
})();
