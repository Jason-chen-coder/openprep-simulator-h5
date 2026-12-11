// Studio WebGL2 Post-Processing Pipeline:
// - Depth-based Screen-Space Ambient Occlusion (SSAO) with edge-preserving bilateral blur
// - Soft Highlight Bloom (Dual-stage separable Gaussian) for emissive status strips & cabin LEDs
// - AgX Filmic Tone Mapping + subtle studio vignette + FXAA edge smoothing
// 100% self-contained, zero external CDN dependencies, automatic graceful fallback.
window.OpenPrepPostFX = (() => {
  function createPostFX(T, renderer) {
    const gl = renderer.getContext();
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    if (!isWebGL2) {
      return {
        resize() {},
        render(scene, camera) {
          renderer.render(scene, camera);
        },
        setEnabled() {},
        dispose() {},
        supported: false,
      };
    }

    let enabled = true;
    let width = 1;
    let height = 1;

    const fsQuadGeo = new T.PlaneGeometry(2, 2);
    const fsCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const makeScene = (mat) => {
      const s = new T.Scene();
      const mesh = new T.Mesh(fsQuadGeo, mat);
      mesh.frustumCulled = false;
      s.add(mesh);
      return { scene: s, mat };
    };

    const vertexShader = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;

    // 1. Main HDR scene render target with DepthTexture
    const depthTex = new T.DepthTexture(1, 1);
    depthTex.type = T.FloatType;
    depthTex.format = T.DepthFormat;
    depthTex.minFilter = T.NearestFilter;
    depthTex.magFilter = T.NearestFilter;

    const sceneRT = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthTexture: depthTex,
      depthBuffer: true,
    });

    // Half-res targets for AO & Bloom
    const halfOpts = {
      type: T.HalfFloatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
    };
    const aoRawRT = new T.WebGLRenderTarget(1, 1, halfOpts);
    const aoBlurHRT = new T.WebGLRenderTarget(1, 1, halfOpts);
    const aoBlurVRT = new T.WebGLRenderTarget(1, 1, halfOpts);

    const bloomRT1 = new T.WebGLRenderTarget(1, 1, halfOpts);
    const bloomRT2 = new T.WebGLRenderTarget(1, 1, halfOpts);

    // 2. Depth-based SSAO shader (reconstructs view-space pos + face normal from screen derivatives)
    const ssaoPass = makeScene(
      new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tDepth: { value: depthTex },
          uResolution: { value: new T.Vector2(1, 1) },
          uInvProj: { value: new T.Matrix4() },
          uProj: { value: new T.Matrix4() },
          uRadius: { value: 36.0 },
          uBias: { value: 1.2 },
          uStrength: { value: 1.05 },
        },
        vertexShader,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D tDepth;
          uniform vec2 uResolution;
          uniform mat4 uInvProj;
          uniform mat4 uProj;
          uniform float uRadius;
          uniform float uBias;
          uniform float uStrength;

          vec3 getViewPos(vec2 uv) {
            float z = texture2D(tDepth, uv).r;
            vec4 clip = vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
            vec4 view = uInvProj * clip;
            return view.xyz / view.w;
          }

          float hash12(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
          }

          void main() {
            float centerDepth = texture2D(tDepth, vUv).r;
            if (centerDepth >= 0.9999) {
              gl_FragColor = vec4(1.0, centerDepth, 0.0, 1.0);
              return;
            }

            vec3 p = getViewPos(vUv);
            vec2 texel = 1.0 / uResolution;

            // Robust normal from closest neighbor finite differences (avoids silhouettes bleeding)
            vec3 px1 = getViewPos(vUv + vec2(texel.x, 0.0));
            vec3 px2 = getViewPos(vUv - vec2(texel.x, 0.0));
            vec3 py1 = getViewPos(vUv + vec2(0.0, texel.y));
            vec3 py2 = getViewPos(vUv - vec2(0.0, texel.y));

            vec3 dx = abs(px1.z - p.z) < abs(p.z - px2.z) ? (px1 - p) : (p - px2);
            vec3 dy = abs(py1.z - p.z) < abs(p.z - py2.z) ? (py1 - p) : (p - py2);
            vec3 n = normalize(cross(dx, dy));

            vec3 up = abs(n.z) < 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
            vec3 tangent = normalize(cross(up, n));
            vec3 bitangent = cross(n, tangent);

            float randAngle = hash12(gl_FragCoord.xy) * 6.2831853;
            float ca = cos(randAngle);
            float sa = sin(randAngle);

            // 8-tap Vogel-disk hemisphere kernel (bilateral-blurred — 33% faster than 12-tap with identical grounding)
            float occ = 0.0;
            const int SAMPLES = 8;
            for (int i = 0; i < SAMPLES; i++) {
              float fi = float(i) + 0.5;
              float r = sqrt(fi / float(SAMPLES));
              float theta = fi * 2.3999632 + randAngle;
              float h = mix(0.18, 0.95, fract(fi * 0.6180339));
              vec3 hemi = vec3(cos(theta) * r * sqrt(1.0 - h * h), sin(theta) * r * sqrt(1.0 - h * h), h);
              vec3 dir = tangent * hemi.x + bitangent * hemi.y + n * hemi.z;
              float scale = mix(0.22, 1.0, r * r);
              vec3 samplePos = p + dir * (uRadius * scale);

              vec4 projPos = uProj * vec4(samplePos, 1.0);
              vec2 sampleUv = (projPos.xy / projPos.w) * 0.5 + 0.5;
              if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) continue;

              float sDepth = texture2D(tDepth, sampleUv).r;
              if (sDepth >= 0.9999) continue;
              vec3 actualPos = getViewPos(sampleUv);
              float dz = actualPos.z - samplePos.z;
              float rangeCheck = smoothstep(0.0, 1.0, uRadius / (abs(p.z - actualPos.z) + 0.001));
              occ += (dz > uBias ? 1.0 : 0.0) * rangeCheck;
            }

            float ao = 1.0 - clamp((occ / float(SAMPLES)) * uStrength, 0.0, 0.74);
            gl_FragColor = vec4(ao, centerDepth, 0.0, 1.0);
          }
        `,
      }),
    );

    // 3. Edge-preserving bilateral blur for SSAO
    const aoBlurPass = makeScene(
      new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tInput: { value: null },
          uTexelStep: { value: new T.Vector2(1, 0) },
        },
        vertexShader,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D tInput;
          uniform vec2 uTexelStep;

          void main() {
            vec2 center = texture2D(tInput, vUv).rg;
            float aoSum = center.r * 0.227027;
            float wSum = 0.227027;
            float weights[4];
            weights[0] = 0.1945946;
            weights[1] = 0.1216216;
            weights[2] = 0.054054;
            weights[3] = 0.016216;

            for (int i = 1; i <= 4; i++) {
              vec2 off = uTexelStep * float(i) * 1.35;
              vec2 s1 = texture2D(tInput, vUv + off).rg;
              vec2 s2 = texture2D(tInput, vUv - off).rg;
              float w1 = weights[i - 1] * exp(-abs(s1.g - center.g) * 650.0);
              float w2 = weights[i - 1] * exp(-abs(s2.g - center.g) * 650.0);
              aoSum += s1.r * w1 + s2.r * w2;
              wSum += w1 + w2;
            }
            gl_FragColor = vec4(aoSum / wSum, center.g, 0.0, 1.0);
          }
        `,
      }),
    );

    // 4. Bloom bright-pass extract
    const bloomExtractPass = makeScene(
      new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tScene: { value: sceneRT.texture },
          uThreshold: { value: 1.08 },
          uKnee: { value: 0.35 },
        },
        vertexShader,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D tScene;
          uniform float uThreshold;
          uniform float uKnee;

          void main() {
            vec3 c = texture2D(tScene, vUv).rgb;
            float lum = max(c.r, max(c.g, c.b));
            float soft = clamp((lum - uThreshold + uKnee) / (2.0 * uKnee + 0.0001), 0.0, 1.0);
            float contrib = max(lum - uThreshold, 0.0) + soft * soft * uKnee;
            vec3 bloom = c * (contrib / max(lum, 0.0001));
            gl_FragColor = vec4(min(bloom, vec3(3.0)), 1.0);
          }
        `,
      }),
    );

    // 5. Separable Gaussian blur for Bloom
    const bloomBlurPass = makeScene(
      new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tInput: { value: null },
          uStep: { value: new T.Vector2(1, 0) },
        },
        vertexShader,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D tInput;
          uniform vec2 uStep;

          void main() {
            vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
            sum += texture2D(tInput, vUv + uStep * 1.384615).rgb * 0.316216;
            sum += texture2D(tInput, vUv - uStep * 1.384615).rgb * 0.316216;
            sum += texture2D(tInput, vUv + uStep * 3.230769).rgb * 0.070270;
            sum += texture2D(tInput, vUv - uStep * 3.230769).rgb * 0.070270;
            gl_FragColor = vec4(sum, 1.0);
          }
        `,
      }),
    );

    // 6. Final Composite: SSAO + Soft Bloom + AgX Tone Mapping + sRGB + subtle studio vignette + FXAA
    const compositePass = makeScene(
      new T.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tScene: { value: sceneRT.texture },
          tAO: { value: aoBlurVRT.texture },
          tBloom: { value: bloomRT1.texture },
          uResolution: { value: new T.Vector2(1, 1) },
          uExposure: { value: 1.04 },
          uBloomStrength: { value: 0.24 },
          uAoIntensity: { value: 0.90 },
        },
        vertexShader,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D tScene;
          uniform sampler2D tAO;
          uniform sampler2D tBloom;
          uniform vec2 uResolution;
          uniform float uExposure;
          uniform float uBloomStrength;
          uniform float uAoIntensity;

          // AgX minimalist filmic tone mapping (crisp highlight roll-off, neutral whites)
          vec3 agxDefaultContrastApprox(vec3 x) {
            vec3 x2 = x * x;
            vec3 x4 = x2 * x2;
            return + 15.5     * x4 * x2
                   - 40.14    * x4 * x
                   + 31.96    * x4
                   - 6.868    * x2 * x
                   + 0.4298   * x2
                   + 0.1191   * x
                   - 0.00232;
          }

          vec3 toneMapAgX(vec3 val) {
            const mat3 agx_mat = mat3(
              0.842479062253094, 0.0423282422610123, 0.0423756549057051,
              0.0784335999999992, 0.878468636469772, 0.0784336,
              0.0792237451477643, 0.0791661274605434, 0.879142973793104
            );
            const mat3 agx_mat_inv = mat3(
              1.19687900512017, -0.0528968517574562, -0.0529716355144438,
              -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
              -0.0990297440797205, -0.0989611768448433, 1.15107367264116
            );
            const float min_ev = -12.47393;
            const float max_ev = 4.026069;
            val = agx_mat * max(val, vec3(0.0));
            val = clamp(log2(max(val, vec3(1e-6))), min_ev, max_ev);
            val = (val - min_ev) / (max_ev - min_ev);
            val = agxDefaultContrastApprox(val);
            val = agx_mat_inv * val;
            return clamp(val, 0.0, 1.0);
          }

          vec3 linearToSrgb(vec3 c) {
            return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
          }

          float fastLuma(vec3 hdr) {
            // Fast perceptual Reinhard-compressed luma proxy for edge detection (avoids running AgX 9x/px!)
            vec3 c = hdr / (1.0 + hdr);
            return dot(sqrt(max(c, vec3(0.0))), vec3(0.299, 0.587, 0.114));
          }

          void main() {
            // Fast 5-tap FXAA on HDR scene first, then apply AO + Bloom + AgX ONCE per pixel (~7x faster!)
            vec2 texel = 1.0 / uResolution;
            vec3 hdrM  = texture2D(tScene, vUv).rgb;
            vec3 hdrNW = texture2D(tScene, vUv + vec2(-texel.x, -texel.y)).rgb;
            vec3 hdrNE = texture2D(tScene, vUv + vec2( texel.x, -texel.y)).rgb;
            vec3 hdrSW = texture2D(tScene, vUv + vec2(-texel.x,  texel.y)).rgb;
            vec3 hdrSE = texture2D(tScene, vUv + vec2( texel.x,  texel.y)).rgb;

            float lumaM  = fastLuma(hdrM);
            float lumaNW = fastLuma(hdrNW);
            float lumaNE = fastLuma(hdrNE);
            float lumaSW = fastLuma(hdrSW);
            float lumaSE = fastLuma(hdrSE);

            float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
            float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
            float range = lumaMax - lumaMin;

            vec3 col = hdrM;
            if (range > max(0.045, lumaMax * 0.11)) {
              vec2 dir;
              dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
              dir.y =  ((lumaNW + lumaSW) - (lumaNE + lumaSE));
              float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
              float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
              dir = clamp(dir * rcpDirMin, vec2(-2.25), vec2(2.25)) * texel;

              vec3 rgbA = 0.5 * (
                texture2D(tScene, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
                texture2D(tScene, vUv + dir * (2.0 / 3.0 - 0.5)).rgb
              );
              vec3 rgbB = rgbA * 0.5 + 0.25 * (
                texture2D(tScene, vUv + dir * -0.5).rgb +
                texture2D(tScene, vUv + dir *  0.5).rgb
              );
              float lumaB = fastLuma(rgbB);
              col = (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
            }

            float ao = texture2D(tAO, vUv).r;
            float lum = max(col.r, max(col.g, col.b));
            float aoFactor = mix(mix(1.0, ao, uAoIntensity), 1.0, smoothstep(0.95, 1.45, lum));
            vec3 bloom = texture2D(tBloom, vUv).rgb * uBloomStrength;
            vec3 hdr = col * aoFactor + bloom;

            vec3 outCol = toneMapAgX(hdr * uExposure);
            outCol = clamp((outCol - 0.5) * 1.06 + 0.5, 0.0, 1.0);
            float outLuma = dot(outCol, vec3(0.2126, 0.7152, 0.0722));
            outCol = clamp(mix(vec3(outLuma), outCol, 1.08), 0.0, 1.0);

            // Very gentle studio corner vignette (keeps attention centered on the workstation)
            vec2 centered = vUv - 0.5;
            float vig = 1.0 - dot(centered, centered) * 0.14;
            gl_FragColor = vec4(outCol * vig, 1.0);
          }
        `,
      }),
    );

    function resize(w, h) {
      const pr = Math.min(2.0, Math.max(1.0, renderer.getPixelRatio()));
      width = Math.max(2, Math.floor(w * pr));
      height = Math.max(2, Math.floor(h * pr));
      sceneRT.setSize(width, height);

      // Cap half-res AO / quarter-res Bloom dimensions for 60fps even at 2x Retina sharpness
      const aoScale = Math.min(0.5, 960 / Math.max(1, width));
      const hw = Math.max(2, Math.floor(width * aoScale));
      const hh = Math.max(2, Math.floor(height * aoScale));
      aoRawRT.setSize(hw, hh);
      aoBlurHRT.setSize(hw, hh);
      aoBlurVRT.setSize(hw, hh);

      const bloomScale = Math.min(0.25, 480 / Math.max(1, width));
      const bw = Math.max(2, Math.floor(width * bloomScale));
      const bh = Math.max(2, Math.floor(height * bloomScale));
      bloomRT1.setSize(bw, bh);
      bloomRT2.setSize(bw, bh);

      ssaoPass.mat.uniforms.uResolution.value.set(hw, hh);
      compositePass.mat.uniforms.uResolution.value.set(width, height);
    }

    function render(scene, camera) {
      if (!enabled || width < 4 || height < 4) {
        renderer.render(scene, camera);
        return;
      }

      const prevToneMapping = renderer.toneMapping;
      const prevExposure = renderer.toneMappingExposure;

      try {
        // Render linear HDR scene into sceneRT (disable renderer toneMapping during offscreen pass)
        renderer.toneMapping = T.NoToneMapping;
        renderer.setRenderTarget(sceneRT);
        renderer.clear();
        renderer.render(scene, camera);

        // Pass 1: Depth SSAO
        ssaoPass.mat.uniforms.uProj.value.copy(camera.projectionMatrix);
        ssaoPass.mat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
        renderer.setRenderTarget(aoRawRT);
        renderer.render(ssaoPass.scene, fsCamera);

        // Pass 2: Bilateral Blur H & V
        aoBlurPass.mat.uniforms.tInput.value = aoRawRT.texture;
        aoBlurPass.mat.uniforms.uTexelStep.value.set(1 / aoRawRT.width, 0);
        renderer.setRenderTarget(aoBlurHRT);
        renderer.render(aoBlurPass.scene, fsCamera);

        aoBlurPass.mat.uniforms.tInput.value = aoBlurHRT.texture;
        aoBlurPass.mat.uniforms.uTexelStep.value.set(0, 1 / aoRawRT.height);
        renderer.setRenderTarget(aoBlurVRT);
        renderer.render(aoBlurPass.scene, fsCamera);

        // Pass 3: Soft Bloom extract & separable Gaussian blur
        renderer.setRenderTarget(bloomRT1);
        renderer.render(bloomExtractPass.scene, fsCamera);

        const blurRadii = [1.5, 3.0];
        for (let i = 0; i < blurRadii.length; i++) {
          const rad = blurRadii[i];
          bloomBlurPass.mat.uniforms.tInput.value = bloomRT1.texture;
          bloomBlurPass.mat.uniforms.uStep.value.set(rad / bloomRT1.width, 0);
          renderer.setRenderTarget(bloomRT2);
          renderer.render(bloomBlurPass.scene, fsCamera);

          bloomBlurPass.mat.uniforms.tInput.value = bloomRT2.texture;
          bloomBlurPass.mat.uniforms.uStep.value.set(0, rad / bloomRT1.height);
          renderer.setRenderTarget(bloomRT1);
          renderer.render(bloomBlurPass.scene, fsCamera);
        }

        // Pass 4: Composite to screen
        renderer.setRenderTarget(null);
        renderer.render(compositePass.scene, fsCamera);
      } catch (err) {
        console.warn('[OpenPrepPostFX] Fallback to direct render:', err);
        enabled = false;
        renderer.setRenderTarget(null);
        renderer.toneMapping = prevToneMapping;
        renderer.toneMappingExposure = prevExposure;
        renderer.render(scene, camera);
        return;
      } finally {
        renderer.toneMapping = prevToneMapping;
        renderer.toneMappingExposure = prevExposure;
      }
    }

    function setEnabled(flag) {
      enabled = Boolean(flag);
    }

    function dispose() {
      sceneRT.dispose();
      aoRawRT.dispose();
      aoBlurHRT.dispose();
      aoBlurVRT.dispose();
      bloomRT1.dispose();
      bloomRT2.dispose();
      fsQuadGeo.dispose();
    }

    return { resize, render, setEnabled, dispose, supported: true };
  }

  return { createPostFX };
})();
