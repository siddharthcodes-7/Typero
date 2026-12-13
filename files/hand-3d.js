(() => {
  "use strict";

  // Normalized anatomical palm cross-sections (405x673 reference) from left/palm.png
  const PALM_SLICES = [
    { y: 0.3923, x0: 0.1960, x1: 0.6074 },
    { y: 0.4160, x0: 0.1480, x1: 0.6296 },
    { y: 0.4398, x0: 0.1180, x1: 0.6519 },
    { y: 0.4636, x0: 0.1050, x1: 0.6667 },
    { y: 0.4874, x0: 0.1037, x1: 0.6691 },
    { y: 0.5111, x0: 0.1062, x1: 0.6716 },
    { y: 0.5349, x0: 0.1086, x1: 0.7457 },
    { y: 0.5587, x0: 0.1136, x1: 0.7630 },
    { y: 0.5825, x0: 0.1160, x1: 0.7778 },
    { y: 0.6062, x0: 0.1185, x1: 0.8025 },
    { y: 0.6300, x0: 0.1235, x1: 0.7926 },
    { y: 0.6538, x0: 0.1284, x1: 0.7654 },
    { y: 0.6776, x0: 0.1358, x1: 0.7383 },
    { y: 0.7013, x0: 0.1481, x1: 0.7111 },
    { y: 0.7251, x0: 0.1556, x1: 0.6864 },
    { y: 0.7489, x0: 0.1556, x1: 0.6568 },
    { y: 0.7727, x0: 0.1531, x1: 0.6099 },
    { y: 0.7964, x0: 0.1481, x1: 0.5802 },
    { y: 0.8202, x0: 0.1383, x1: 0.5630 },
    { y: 0.8440, x0: 0.1358, x1: 0.5506 },
    { y: 0.9100, x0: 0.1330, x1: 0.5460 },
    { y: 0.9850, x0: 0.1310, x1: 0.5440 }
  ];

  // Measured joint pivots, tip centers, and radii profiles in normalized sprite space (aspect = 673/405)
  const FINGER_PROFILES = {
    pinky:  { tip: [0.1037, 0.2422], piv: [0.1481, 0.4517], rads: [0.058, 0.058, 0.054, 0.051, 0.052, 0.049] },
    ring:   { tip: [0.3086, 0.1248], piv: [0.2963, 0.4101], rads: [0.064, 0.064, 0.063, 0.057, 0.056, 0.053] },
    middle: { tip: [0.4790, 0.0817], piv: [0.4420, 0.3952], rads: [0.073, 0.068, 0.068, 0.062, 0.060, 0.057] },
    index:  { tip: [0.6815, 0.1322], piv: [0.6049, 0.4131], rads: [0.072, 0.071, 0.068, 0.062, 0.061, 0.058] },
    thumb:  { tip: [0.8840, 0.4071], piv: [0.7259, 0.6122], rads: [0.072, 0.080, 0.071, 0.071, 0.067, 0.058] }
  };

  const FINGER_ORDER = ["pinky", "ring", "middle", "index", "thumb"];
  // Fixed link proportions. Home-row poses curl these links before a reach.
  const LINK_LENGTH = { pinky: 1.97, ring: 1.22, middle: 1.1, index: 1.39, thumb: 1 };
  const MAX_EXTENSION = 1.08;
  const STRIKE_MS = 90;
  const ASPECT = 673 / 405;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function sampleProfileRadius(rads, t) {
    const stops = [0.05, 0.25, 0.45, 0.65, 0.80, 0.92];
    if (t <= stops[0]) return rads[0];
    if (t >= stops[stops.length - 1]) return rads[rads.length - 1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (t <= stops[i + 1]) {
        const a = (t - stops[i]) / (stops[i + 1] - stops[i]);
        return rads[i] * (1 - a) + rads[i + 1] * a;
      }
    }
    return rads[rads.length - 1];
  }

  function makeRadialGlowTexture(THREE) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0.0, "rgba(255,255,255,1.0)");
    g.addColorStop(0.28, "rgba(255,255,255,0.75)");
    g.addColorStop(0.62, "rgba(255,255,255,0.22)");
    g.addColorStop(1.0, "rgba(255,255,255,0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function buildLoftedHandGeometry(THREE, side) {
    // Coordinate helper: map normalized image (nx, ny) -> bind-pose world (x, z)
    // X centers around palm midline (0.5), Z extends -Z toward fingertips, +Z toward wrist
    const toBindX = nx => (side === "l" ? nx - 0.5 : (1 - nx) - 0.5);
    const toBindZ = ny => (ny - 0.5) * ASPECT;
    // The source atlas shows the whole hand. Sample only its palm for the palm
    // and finger roots so the resting fingers can't be painted by those faces.
    const palmU = x => (side === "l" ? .41 : .59) + x * .68;
    const palmV = z => 1 - clamp(.50 + (z / ASPECT + .5 - PALM_SLICES[0].y) * .54, .47, .76);

    const positions = [];
    const uvs = [];
    const indices = [];
    const skinIndices = [];
    const skinWeights = [];
    const aFade = [];
    const aAO = [];
    const aMask03 = [];
    const aMask4 = [];

    // 1. Setup 16-bone skeleton in bind pose:
    // bone 0: wristBone at palm center (0, 0, toBindZ(0.62))
    // per finger fIdx (0..4): bone Base = 1 + fIdx*3 -> MCP (pivot), PIP (0.44), DIP (0.74)
    const bones = [];
    const wristBone = new THREE.Bone();
    wristBone.name = side + "_wrist";
    const wristBindZ = toBindZ(0.62);
    wristBone.position.set(0, 0, wristBindZ);
    bones.push(wristBone);

    const fingerBones = {};
    const fingerSpecs = {};

    FINGER_ORDER.forEach((fName, fIdx) => {
      const prof = FINGER_PROFILES[fName];
      const pivNx = side === "l" ? prof.piv[0] : 1 - prof.piv[0];
      const tipNx = side === "l" ? prof.tip[0] : 1 - prof.tip[0];
      const pivX = pivNx - 0.5;
      const pivZ = toBindZ(prof.piv[1]);
      const tipX = tipNx - 0.5;
      const tipZ = toBindZ(prof.tip[1]);

      const dirX = tipX - pivX;
      const dirZ = tipZ - pivZ;
      const atlasLength = Math.hypot(dirX, dirZ);
      const len = atlasLength * LINK_LENGTH[fName];
      const yaw = Math.atan2(-dirX, -dirZ); // local -Z aligns along (dirX, dirZ)

      const lProx = len * 0.44;
      const lMid = len * 0.30;
      const lDist = len * 0.26;

      const mcp = new THREE.Bone();
      mcp.name = side + "_" + fName + "_mcp";
      mcp.position.set(pivX, 0, pivZ - wristBindZ);
      mcp.rotation.set(0, yaw, 0, "YXZ");
      wristBone.add(mcp);

      const pip = new THREE.Bone();
      pip.name = side + "_" + fName + "_pip";
      pip.position.set(0, 0, -lProx);
      mcp.add(pip);

      const dip = new THREE.Bone();
      dip.name = side + "_" + fName + "_dip";
      dip.position.set(0, 0, -lMid);
      pip.add(dip);

      const tipMarker = new THREE.Object3D();
      tipMarker.position.set(0, -prof.rads[5] * 0.42, -lDist * 1.01);
      dip.add(tipMarker);

      bones.push(mcp, pip, dip);
      fingerBones[fName] = { mcp, pip, dip, tipMarker, mcpIdx: 1 + fIdx * 3 };
      fingerSpecs[fName] = {
        pivX,
        pivZ,
        dirX: dirX / atlasLength,
        dirZ: dirZ / atlasLength,
        atlasLength,
        len,
        rads: prof.rads
      };
    });

    function pushVert(x, y, z, u, v, fade, ao, bIdx, bWt, m03, m4) {
      positions.push(x, y, z);
      uvs.push(u, v);
      aFade.push(fade);
      aAO.push(ao);
      aMask03.push(m03[0], m03[1], m03[2], m03[3]);
      aMask4.push(m4);
      let sum = bWt[0] + bWt[1] + bWt[2] + bWt[3];
      if (sum < 1e-5) sum = 1;
      skinIndices.push(bIdx[0], bIdx[1], bIdx[2], bIdx[3]);
      skinWeights.push(bWt[0] / sum, bWt[1] / sum, bWt[2] / sum, bWt[3] / sum);
    }

    // 2. Sculpted continuous 3D palm + forearm mesh
    const palmRadSegs = 28;
    const palmStartV = positions.length / 3;
    for (let r = 0; r < PALM_SLICES.length; r++) {
      const s = PALM_SLICES[r];
      const ny = s.y;
      const z = toBindZ(ny);
      const rawX0 = side === "l" ? s.x0 : 1 - s.x1;
      const rawX1 = side === "l" ? s.x1 : 1 - s.x0;
      const cx = (rawX0 + rawX1) * 0.5 - 0.5;
      const rx = (rawX1 - rawX0) * 0.5;
      // Sculpted dorsal height + thenar thumb muscle mound volume
      const dorsalBulk = ny < 0.75 ? 0.088 : 0.072;
      const fade = 1 - smoothstep(0.64, 0.92, ny);

      for (let c = 0; c <= palmRadSegs; c++) {
        const theta = (c / palmRadSegs) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const lx = cosT * rx;

        // Subtle anatomical metacarpal bridge arch + plump thenar mound under thumb
        const arch = Math.cos(clamp(cosT * 0.8, -1, 1) * Math.PI * 0.5) * 0.016;
        const thenar = smoothstep(0.46, 0.62, ny) * (1 - smoothstep(0.66, 0.78, ny)) *
          smoothstep(0.05, 0.25, side === "l" ? lx : -lx);
        const ry = (sinT > 0 ? dorsalBulk + arch + thenar * 0.025 : dorsalBulk * 0.72 + thenar * 0.032);
        const ly = sinT * ry;

        const ao = sinT >= 0 ? 0.92 + 0.08 * sinT : 0.72 + 0.20 * (1 + sinT);
        const x = cx + lx;
        pushVert(x, ly, z, palmU(x), palmV(z), fade, ao, [0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], 0);
      }
    }

    // Palm ring triangles (positive outward CCW winding) + closed dorsal knuckle cap
    const ringStride = palmRadSegs + 1;
    for (let r = 0; r < PALM_SLICES.length - 1; r++) {
      for (let c = 0; c < palmRadSegs; c++) {
        const a = palmStartV + r * ringStride + c;
        const b = a + 1;
        const d = a + ringStride;
        const e = d + 1;
        indices.push(a, b, d, b, e, d);
      }
    }
    const topSlice = PALM_SLICES[0];
    const rawTopX0 = side === "l" ? topSlice.x0 : 1 - topSlice.x1;
    const rawTopX1 = side === "l" ? topSlice.x1 : 1 - topSlice.x0;
    const capCx = (rawTopX0 + rawTopX1) * 0.5 - 0.5;
    const capZ = toBindZ(topSlice.y);
    const capV = positions.length / 3;
    pushVert(capCx, 0, capZ, palmU(capCx), palmV(capZ), 1.0, 0.9, [0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], 0);
    for (let c = 0; c < palmRadSegs; c++) {
      indices.push(capV, palmStartV + c + 1, palmStartV + c);
    }

    // 3. Sculpted 3-phalanx 3D fingers (smooth weighted MCP -> PIP -> DIP tubes + curved 3D nail plate + rounded tip dome)
    const fRadSegs = 20;
    const fLenSegs = 30;
    const fStride = fRadSegs + 1;
    const rootT = -.36;
    const endT = 1.03;

    FINGER_ORDER.forEach((fName, fIdx) => {
      const sp = fingerSpecs[fName];
      const fb = fingerBones[fName];
      const base = fb.mcpIdx; // base + 0 = MCP, +1 = PIP, +2 = DIP
      const nxPerpX = -sp.dirZ;
      const nxPerpZ = sp.dirX;
      const startV = positions.length / 3;

      const m03 = [0, 0, 0, 0];
      let m4 = 0;
      if (fIdx < 4) m03[fIdx] = 1;
      else m4 = 1;

      for (let ls = 0; ls <= fLenSegs; ls++) {
        const t = rootT + ls / fLenSegs * (endT - rootT);
        const clampedT = clamp(t, 0, 1);

        // Sculpted knuckle swells at MCP (0.0), PIP (0.44), DIP (0.74) & hemispherical dome close at tip (> 0.92)
        const baseR = sampleProfileRadius(sp.rads, clampedT);
        const swellMCP = Math.exp(-Math.pow((t - 0.0) / 0.09, 2)) * 0.008;
        const swellPIP = Math.exp(-Math.pow((t - 0.44) / 0.075, 2)) * 0.008;
        const swellDIP = Math.exp(-Math.pow((t - 0.74) / 0.065, 2)) * 0.005;
        let tipCap = 1.0;
        if (t > 0.92) {
          const capT = clamp((t - 0.92) / 0.11, 0, 1);
          tipCap = Math.sqrt(Math.max(0.0001, 1 - capT * capT));
        }
        // Taper into the palm so a rotating joint can't expose a cut edge.
        const socket = smoothstep(rootT, -.07, t);
        const rx = (baseR + swellMCP + swellPIP + swellDIP) * tipCap * socket;
        const ryBase = rx * 0.78;

        // The embedded root moves with the palm. Only the exposed digit takes
        // the full knuckle rotation and axial extension.
        const wWrist = 1 - smoothstep(-.18, .16, t);
        const wPip = smoothstep(0.32, 0.54, t);
        const wDip = smoothstep(0.64, 0.84, t);
        const remMcp = Math.max(0, 1 - wWrist);
        const bW = [
          wWrist,
          remMcp * (1 - wPip),
          remMcp * wPip * (1 - wDip),
          remMcp * wPip * wDip
        ];
        const bI = [0, base, base + 1, base + 2];

        const centerX = sp.pivX + sp.dirX * (t * sp.len);
        const centerZ = sp.pivZ + sp.dirZ * (t * sp.len);
        const atlasX = sp.pivX + sp.dirX * t * sp.atlasLength;
        const atlasZ = sp.pivZ + sp.dirZ * t * sp.atlasLength;
        const fingerTexture = smoothstep(-.08, .20, t);

        // Subtle anatomical curve: slight palmar pad fullness near fingertip
        const padDrop = Math.exp(-Math.pow((t - 0.86) / 0.12, 2)) * 0.006;

        for (let c = 0; c <= fRadSegs; c++) {
          const theta = (c / fRadSegs) * Math.PI * 2;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);

          // Sculpt subtle fingernail plateau on upper dorsal tip (t in 0.78..0.98, top arc sinT > 0.45)
          const inNailZone = (t > 0.78 && t < 1.00 && sinT > 0.42);
          const nailLift = inNailZone ? 0.003 * smoothstep(0.42, 0.75, sinT) * (1 - smoothstep(0.95, 1.02, t)) : 0;

          const xOff = cosT * rx;
          const yOff = (sinT > 0 ? sinT * ryBase + nailLift : sinT * (ryBase + padDrop));

          const vx = centerX + nxPerpX * xOff;
          const vz = centerZ + nxPerpZ * xOff;
          const vy = yOff;

          // Map dorsal side accurately to painted texture; clamp underside gently inside edge skin
          const lateralCompress = sinT >= -0.1 ? 0.88 : 0.62;
          const uvx = atlasX + nxPerpX * (cosT * baseR * lateralCompress);
          const uvz = atlasZ + nxPerpZ * (cosT * baseR * lateralCompress);
          const u = THREE.MathUtils.lerp(palmU(vx), clamp(.5 + uvx, .01, .99), fingerTexture);
          const v = THREE.MathUtils.lerp(palmV(vz), clamp(.5 - uvz / ASPECT, .01, .99), fingerTexture);

          const aoJointFold = (Math.exp(-Math.pow((t - 0.44) / 0.045, 2)) + Math.exp(-Math.pow((t - 0.74) / 0.040, 2))) * (sinT > 0 ? 0.055 : 0.03);
          const ao = (sinT >= 0 ? 0.95 + 0.05 * sinT : 0.70 + 0.22 * (1 + sinT)) - aoJointFold;
          // Pass smooth distal glow intensity mask along middle -> distal phalanx
          const tipGlowMask = clamp((t - 0.18) / 0.82, 0, 1);
          const mLocal03 = [
            m03[0] * tipGlowMask,
            m03[1] * tipGlowMask,
            m03[2] * tipGlowMask,
            m03[3] * tipGlowMask
          ];
          const mLocal4 = m4 * tipGlowMask;

          pushVert(vx, vy, vz, u, v, 1.0, ao, bI, bW, mLocal03, mLocal4);
        }
      }

      for (let ls = 0; ls < fLenSegs; ls++) {
        for (let c = 0; c < fRadSegs; c++) {
          const a = startV + ls * fStride + c;
          const b = a + 1;
          const d = a + fStride;
          const e = d + 1;
          indices.push(a, d, b, b, d, e);
        }
      }
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));
    geo.setAttribute("aFade", new THREE.Float32BufferAttribute(aFade, 1));
    geo.setAttribute("aAO", new THREE.Float32BufferAttribute(aAO, 1));
    geo.setAttribute("aMask03", new THREE.Float32BufferAttribute(aMask03, 4));
    geo.setAttribute("aMask4", new THREE.Float32BufferAttribute(aMask4, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    return { geo, bones, wristBone, fingerBones };
  }

  function injectHandShader(material, sharedUniforms, isDepthPass, isGlass = false) {
    material.onBeforeCompile = shader => {
      shader.uniforms.uGlowWeights03 = sharedUniforms.uGlowWeights03;
      shader.uniforms.uGlowWeight4 = sharedUniforms.uGlowWeight4;
      shader.uniforms.uGlowColor = sharedUniforms.uGlowColor;
      shader.uniforms.uRimColor = sharedUniforms.uRimColor;

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          attribute float aFade;
          attribute float aAO;
          attribute vec4 aMask03;
          attribute float aMask4;
          varying float vFade;
          varying float vAO;
          varying vec4 vMask03;
          varying float vMask4;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vFade = aFade;
          vAO = aAO;
          vMask03 = aMask03;
          vMask4 = aMask4;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform vec4 uGlowWeights03;
          uniform float uGlowWeight4;
          uniform vec3 uGlowColor;
          uniform vec3 uRimColor;
          varying float vFade;
          varying float vAO;
          varying vec4 vMask03;
          varying float vMask4;`
        )
        .replace(
          "#include <color_fragment>",
          isDepthPass
            ? `#include <color_fragment>
              if (vFade < .002) discard;`
            : `#include <color_fragment>
              if (vFade < .002) discard;
              diffuseColor.rgb *= vAO;
              float activeGlow = dot(vMask03, uGlowWeights03) + vMask4 * uGlowWeight4;
              diffuseColor.rgb = mix(diffuseColor.rgb, uGlowColor, activeGlow * 0.30);
              ${isGlass
                ? `float fres = pow(clamp(1.0 - abs(normalize(vNormal).z), 0.0, 1.0), 2.4);
                   diffuseColor.a = (diffuseColor.a + fres * 0.42) * vFade;`
                : `diffuseColor.a *= vFade;`}`
        );

      if (!isDepthPass && !isGlass) {
        // Atlas alpha describes the source photo's silhouette. The skinned
        // surface and wrist fade supply this mesh's coverage in both passes.
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          `#ifdef USE_MAP
             vec4 pigment = mapTexelToLinear(texture2D(map, vUv));
             diffuseColor.rgb *= mix(vec3(.72, .43, .33), pigment.rgb, pigment.a);
           #endif`
        );
      }

      if (!isDepthPass) {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          float gCore = dot(vMask03, uGlowWeights03) + vMask4 * uGlowWeight4;
          totalEmissiveRadiance += uGlowColor * (gCore * 0.72);
          ${isGlass
            ? `float glassRim = pow(clamp(1.0 - abs(normalize(vNormal).z), 0.0, 1.0), 2.3);
               totalEmissiveRadiance += uRimColor * (glassRim * 0.72);`
            : ""}`
        );
      }
    };
  }

  // Build lightweight procedural HDRI studio reflection cube via PMREM for Liquid Glass reflections
  function buildStudioEnvMap(THREE, renderer) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x0b101b);
      const panelGeo = new THREE.PlaneGeometry(10, 4);
      const topPanel = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      topPanel.position.set(0, 8, 2);
      topPanel.rotation.x = Math.PI * 0.5;
      const sideWarm = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), new THREE.MeshBasicMaterial({ color: 0xffe4d6, side: THREE.DoubleSide }));
      sideWarm.position.set(-9, 3, 2);
      sideWarm.rotation.y = Math.PI * 0.5;
      const sideCool = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), new THREE.MeshBasicMaterial({ color: 0x8ad8ff, side: THREE.DoubleSide }));
      sideCool.position.set(9, 3, -1);
      sideCool.rotation.y = -Math.PI * 0.5;
      const backStrip = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.5), new THREE.MeshBasicMaterial({ color: 0xd4e8ff, side: THREE.DoubleSide }));
      backStrip.position.set(0, 4, -8);
      envScene.add(topPanel, sideWarm, sideCool, backStrip);
      const target = pmrem.fromScene(envScene, 0.035);
      panelGeo.dispose();
      topPanel.material.dispose();
      sideWarm.geometry.dispose();
      sideWarm.material.dispose();
      sideCool.geometry.dispose();
      sideCool.material.dispose();
      backStrip.geometry.dispose();
      backStrip.material.dispose();
      pmrem.dispose();
      return target;
    } catch {
      return null;
    }
  }

  function createEngine(container) {
    const THREE = window.THREE;
    if (!THREE) return null;

    const canvas = document.createElement("canvas");
    canvas.className = "hands-canvas";
    canvas.setAttribute("aria-hidden", "true");
    container.append(canvas);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance"
      });
    } catch {
      canvas.remove();
      return null;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.sortObjects = true;

    const scene = new THREE.Scene();
    // Natural ~22 deg overhead forward desk perspective so 3-joint arches & depth look unmistakably 3D
    const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 80);
    camera.position.set(0, 17.5, 7.1);
    camera.lookAt(0, 0.2, 0.25);
    camera.updateMatrixWorld(true);

    // 3-point studio lighting rig highlighting knuckles, nails, and glass/skin form
    const ambLight = new THREE.AmbientLight(0xfff5ec, 0.75);
    const hemiLight = new THREE.HemisphereLight(0xf6f8ff, 0x261d1c, 0.55);
    const keyLight = new THREE.DirectionalLight(0xfff1e6, 1.15);
    keyLight.position.set(-5.5, 13.0, 5.5);
    const rimLight = new THREE.DirectionalLight(0x64d2ff, 0.65);
    rimLight.position.set(6.5, 7.5, -8.5);
    const underLight = new THREE.PointLight(0xfe0345, 0.42, 22);
    underLight.position.set(0, -1.8, 3.2);
    scene.add(ambLight, hemiLight, keyLight, rimLight, underLight);

    const loader = new THREE.TextureLoader();
    const textures = {
      l: loader.load("./assets/hands/left-skin.png", requestRender),
      r: loader.load("./assets/hands/right-skin.png", requestRender)
    };
    textures.l.encoding = THREE.sRGBEncoding;
    textures.r.encoding = THREE.sRGBEncoding;
    textures.l.flipY = true;
    textures.r.flipY = true;

    const glowSpriteTex = makeRadialGlowTexture(THREE);
    const studioEnvTarget = buildStudioEnvMap(THREE, renderer);

    let styleMode = "skin"; // "skin" | "glass"
    let themeName = "noir";
    let reducedMotion = false;
    let disposed = false;
    let rafId = 0;

    const hands = {};
    const raycaster = new THREE.Raycaster();

    let canvasWidth = 0;
    let canvasHeight = 0;
    let keyPitch = 0;
    const keyRects = new Map();

    // Canvas-relative CSS pixels keep targets valid as the page scrolls.
    function pointOnPlane(x, y, height) {
      raycaster.setFromCamera({ x: x * 2 / canvasWidth - 1, y: 1 - y * 2 / canvasHeight }, camera);
      const { origin, direction } = raycaster.ray;
      return raycaster.ray.at((height - origin.y) / direction.y, new THREE.Vector3());
    }

    // Build both hands cleanly
    for (const side of ["l", "r"]) {
      const { geo, bones, wristBone, fingerBones } = buildLoftedHandGeometry(THREE, side);
      const uniforms = {
        uGlowWeights03: { value: new THREE.Vector4(0, 0, 0, 0) },
        uGlowWeight4: { value: 0 },
        uGlowColor: { value: new THREE.Color(0x10b981) },
        uRimColor: { value: new THREE.Color(0xc4e2ff) }
      };

      // Dual materials (skinning: true required in Three.js r128): Natural Skin and Liquid Glass
      const skinMat = new THREE.MeshStandardMaterial({
        map: textures[side],
        color: 0xfff0e6,
        emissive: 0x3b1d12,
        emissiveIntensity: 0.30,
        roughness: 0.48,
        metalness: 0.02,
        skinning: true,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        depthFunc: THREE.LessEqualDepth
      });
      injectHandShader(skinMat, uniforms, false, false);

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xbfd4f5,
        roughness: 0.14,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        reflectivity: 0.98,
        envMap: studioEnvTarget ? studioEnvTarget.texture : null,
        envMapIntensity: 1.55,
        skinning: true,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        depthFunc: THREE.LessEqualDepth
      });
      injectHandShader(glassMat, uniforms, false, true);

      // Blend the depth-selected skin only once, including at equal-depth
      // intersections where the embedded root crosses the palm surface.
      for (const material of [skinMat, glassMat]) {
        material.stencilWrite = true;
        material.stencilRef = 1;
        material.stencilFunc = THREE.NotEqualStencilFunc;
        material.stencilZPass = THREE.ReplaceStencilOp;
      }

      const depthMat = new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: true,
        skinning: true
      });
      injectHandShader(depthMat, uniforms, true);

      const handRoot = new THREE.Group();
      handRoot.add(wristBone);

      const colorMesh = new THREE.SkinnedMesh(geo, skinMat);
      colorMesh.frustumCulled = false;
      colorMesh.renderOrder = 2;

      const depthMesh = new THREE.SkinnedMesh(geo, depthMat);
      depthMesh.frustumCulled = false;
      depthMesh.renderOrder = 1;

      handRoot.add(colorMesh, depthMesh);

      const skeleton = new THREE.Skeleton(bones);
      handRoot.updateMatrixWorld(true);
      colorMesh.bind(skeleton);
      depthMesh.bind(skeleton);

      // Soft active keycap/fingertip halo sprite following the active fingertip cleanly in 3D space
      const haloMat = new THREE.SpriteMaterial({
        map: glowSpriteTex,
        color: 0x10b981,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false
      });
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.scale.set(1.2, 1.2, 1);
      haloSprite.renderOrder = 4;
      scene.add(haloSprite);

      scene.add(handRoot);

      hands[side] = {
        side,
        handRoot,
        wristBone,
        colorMesh,
        skinMat,
        glassMat,
        depthMat,
        uniforms,
        haloSprite,
        haloMat,
        fingerBones,
        home: {},
        poses: new Map(),
        restRootPos: new THREE.Vector3(),
        glowColor: new THREE.Color(0x10b981),
        activeFinger: null
      };
    }

    const homeCodes = {
      l: { pinky: "KeyA", ring: "KeyS", middle: "KeyD", index: "KeyF" },
      r: { pinky: "Semicolon", ring: "KeyL", middle: "KeyK", index: "KeyJ" }
    };
    const farPinkyKeys = new Set(["Minus", "Equal", "BracketLeft", "BracketRight", "Backslash", "Enter", "Backspace"]);

    function calibrate(keyElMap, rect) {
      keyRects.clear();
      for (const [code, element] of keyElMap) {
        const box = element.getBoundingClientRect();
        keyRects.set(code, {
          x: box.left + box.width / 2 - rect.left,
          y: box.top + box.height / 2 - rect.top,
          width: box.width,
          height: box.height
        });
      }

      const a = keyRects.get("KeyA");
      const f = keyRects.get("KeyF");
      const space = keyRects.get("Space");
      keyPitch = (f.x - a.x) / 3;
      const rowPitch = a.y - keyRects.get("KeyQ").y;
      const tipSpan = FINGER_PROFILES.index.tip[0] - FINGER_PROFILES.pinky.tip[0];
      for (const h of Object.values(hands)) {
        const home = homeCodes[h.side];
        const sign = h.side === "l" ? 1 : -1;
        const outer = keyRects.get(home.pinky);
        const inner = keyRects.get(home.index);
        const pOuter = pointOnPlane(outer.x, outer.y, 0);
        const pInner = pointOnPlane(inner.x, inner.y, 0);
        const scale = Math.abs(pOuter.x - pInner.x) * .96 / tipSpan;
        h.handRoot.scale.setScalar(scale);
        h.wristScreenX = (outer.x + inner.x) / 2 + sign * keyPitch * .18;
        h.wristScreenY = outer.y + 3.65 * rowPitch;
        h.wristOffset = h.wristBone.position.clone().multiplyScalar(scale);
        h.restRootPos.copy(pointOnPlane(h.wristScreenX, h.wristScreenY, .32).sub(h.wristOffset));
        h.restYaw = -sign * .025;
        h.wristBone.rotation.set(.05, h.restYaw, 0);
        for (const [name, code] of Object.entries(home)) {
          h.home[name] = keyRects.get(code);
        }
        h.home.thumb = { x: space.x - sign * keyPitch * .58, y: space.y };
        h.poses.clear();
        h.current = null;
        h.strike = null;
      }
    }

    // Include the pad marker in the last segment so the visible pad hits the aim point.
    function solveFinger(h, name, point) {
      const { mcp, pip, dip, tipMarker } = h.fingerBones[name];
      const local = h.wristBone.worldToLocal(point).sub(mcp.position);
      const first = -pip.position.z;
      const middle = -dip.position.z;
      const last = -tipMarker.position.z;
      const pad = tipMarker.position.y;
      const distance = local.length();
      const straight = first + middle + last;
      const stretch = clamp(Math.sqrt(Math.max(0, distance ** 2 - pad ** 2)) / straight, 1, MAX_EXTENSION);
      let curl = 0;
      let reach = straight;
      let height = pad;
      if (stretch === 1) {
        let low = 0;
        let high = 2.05;
        for (let i = 0; i < 13; i++) {
          curl = (low + high) / 2;
          const distalAngle = -curl * 1.72;
          reach = first + middle * Math.cos(curl) + last * Math.cos(distalAngle) - pad * Math.sin(distalAngle);
          height = -middle * Math.sin(curl) + last * Math.sin(distalAngle) + pad * Math.cos(distalAngle);
          if (Math.hypot(reach, height) > distance) low = curl;
          else high = curl;
        }
      }
      return {
        yaw: Math.atan2(-local.x, -local.z),
        pitch: Math.atan2(local.y, Math.hypot(local.x, local.z)) - Math.atan2(height, reach * stretch),
        pip: -curl,
        dip: -curl * .72,
        stretch
      };
    }

    function reachablePoint(h, name, aim, box) {
      const { mcp, pip, dip, tipMarker } = h.fingerBones[name];
      const pivot = mcp.getWorldPosition(new THREE.Vector3());
      const maximum = Math.hypot((pip.position.z + dip.position.z + tipMarker.position.z) * MAX_EXTENSION,
        tipMarker.position.y) * h.handRoot.scale.x;
      const desired = pointOnPlane(aim.x, aim.y, aim.lift);
      if (desired.distanceTo(pivot) <= maximum) return desired;

      // Wide or distant caps can be struck on the nearest part of their surface.
      const projected = pivot.clone().project(camera);
      const dx = box.width * .39;
      const dy = box.height * .36;
      const near = pointOnPlane(
        clamp((projected.x + 1) * canvasWidth / 2, box.x - dx, box.x + dx),
        clamp((1 - projected.y) * canvasHeight / 2, box.y - dy, box.y + dy),
        aim.lift
      );
      if (near.distanceTo(pivot) >= maximum) return near;
      const candidate = new THREE.Vector3();
      let outside = 0;
      let inside = 1;
      for (let i = 0; i < 9; i++) {
        const mix = (outside + inside) / 2;
        candidate.lerpVectors(desired, near, mix);
        if (candidate.distanceTo(pivot) > maximum) outside = mix;
        else inside = mix;
      }
      return near.lerp(desired, 1 - inside);
    }

    function buildPose(h, code, active) {
      const home = h.home[active];
      const box = keyRects.get(code);
      const shift = code === "ShiftLeft" ? -1 : code === "ShiftRight" ? 1 : 0;
      const farPinky = active === "pinky" && farPinkyKeys.has(code);
      let aim;
      if (box && home) {
        const inset = Math.min(keyPitch * .20, box.width * .36);
        const halfWidth = box.width > keyPitch * 1.2 ? box.width / 2 - inset : box.width * .20;
        const center = shift || farPinky;
        const x = center ? box.x : clamp(home.x, box.x - halfWidth, box.x + halfWidth);
        const y = center ? box.y : clamp(home.y, box.y - box.height * .21, box.y + box.height * .21);
        const lift = .16 + clamp((home.y - y) / keyPitch * .36, 0, .7);
        aim = { x, y, lift };
      }

      // The wrist stays within this rectangle even when the active key is out of reach.
      const dx = aim ? aim.x - home.x : 0;
      const dy = aim ? aim.y - home.y : 0;
      const x = shift ? shift * 14 : clamp(dx * (farPinky ? .48 : .22), -22, 22);
      const y = clamp(dy * (farPinky ? .42 : .20), -18, 18);
      const yaw = h.restYaw - THREE.MathUtils.degToRad(shift ? shift * 6 : clamp(dx * .08, -7, 7));
      const position = aim
        ? pointOnPlane(h.wristScreenX + x, h.wristScreenY + y, .32).sub(h.wristOffset)
        : h.restRootPos.clone();
      const previousPosition = h.handRoot.position.clone();
      const previousYaw = h.wristBone.rotation.y;
      h.handRoot.position.copy(position);
      h.wristBone.rotation.y = yaw;
      h.handRoot.updateMatrixWorld(true);

      const fingers = {};
      for (const name of FINGER_ORDER) {
        const rest = h.home[name];
        const point = name === active && aim
          ? reachablePoint(h, name, aim, box)
          : pointOnPlane(rest.x, rest.y, .16);
        fingers[name] = solveFinger(h, name, point);
      }
      h.handRoot.position.copy(previousPosition);
      h.wristBone.rotation.y = previousYaw;
      h.handRoot.updateMatrixWorld(true);
      return { position, fingers, yaw };
    }

    const tipPosition = new THREE.Vector3();
    let prevTime = 0;
    function requestRender() {
      if (rafId || disposed) return;
      prevTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    function tick(now) {
      rafId = 0;
      const progress = 1 - Math.exp(-Math.max(0, now - prevTime) / 27);
      prevTime = now;
      let moving = false;
      for (const h of Object.values(hands)) {
        if (!h.target) continue;
        if (h.strike && (reducedMotion || now - h.strike.start >= STRIKE_MS)) h.strike = null;
        const strike = h.strike;
        const { position, fingers, yaw } = strike?.pose ?? h.target;
        const pulse = strike ? Math.sin(Math.PI * Math.max(0, now - strike.start) / STRIKE_MS) : 0;
        if (strike) moving = true;
        if (!h.current) {
          h.current = Object.fromEntries(FINGER_ORDER.map(name => [name, { ...fingers[name] }]));
          h.handRoot.position.copy(position);
          h.wristBone.rotation.y = yaw;
        }
        if (reducedMotion || h.handRoot.position.distanceToSquared(position) < 1e-6) {
          h.handRoot.position.copy(position);
        } else {
          h.handRoot.position.lerp(position, progress);
          moving = true;
        }
        const yawDelta = yaw - h.wristBone.rotation.y;
        if (reducedMotion || Math.abs(yawDelta) < .001) h.wristBone.rotation.y = yaw;
        else {
          h.wristBone.rotation.y += yawDelta * progress;
          moving = true;
        }

        for (const name of FINGER_ORDER) {
          const current = h.current[name];
          const target = fingers[name];
          for (const joint of ["yaw", "pitch", "pip", "dip", "stretch"]) {
            const delta = target[joint] - current[joint];
            if (reducedMotion || Math.abs(delta) < .001) current[joint] = target[joint];
            else {
              current[joint] += delta * progress;
              moving = true;
            }
          }
          const { mcp, pip, dip } = h.fingerBones[name];
          const tap = strike?.finger === name ? pulse : 0;
          mcp.rotation.set(current.pitch - .042 * tap, current.yaw, 0);
          mcp.scale.z = current.stretch;
          pip.rotation.x = current.pip - .045 * tap;
          dip.rotation.x = current.dip;
        }

        const active = strike?.finger ?? h.activeFinger;
        const color = strike?.color ?? h.glowColor;
        h.uniforms.uGlowWeights03.value.set(
          Number(active === "pinky"),
          Number(active === "ring"),
          Number(active === "middle"),
          Number(active === "index")
        );
        h.uniforms.uGlowWeight4.value = Number(active === "thumb");
        h.uniforms.uGlowColor.value.copy(color);
        h.handRoot.updateMatrixWorld(true);
        if (active) {
          h.fingerBones[active].tipMarker.getWorldPosition(tipPosition);
          h.haloSprite.position.copy(tipPosition);
          h.haloMat.color.copy(color);
          h.haloMat.opacity = themeName === "paper" ? .55 : .72;
        } else {
          h.haloMat.opacity = 0;
        }
      }

      renderer.render(scene, camera);
      if (moving) rafId = requestAnimationFrame(tick);
    }

    return {
      resize(keyElMap) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        canvasWidth = rect.width;
        canvasHeight = rect.height;
        renderer.setSize(canvasWidth, canvasHeight, false);
        camera.aspect = canvasWidth / canvasHeight;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
        calibrate(keyElMap, rect);
      },

      setPose(leftKey, rightKey, leftColor, rightColor) {
        if (!keyRects.size) return;
        for (const [side, key, color] of [["l", leftKey, leftColor], ["r", rightKey, rightColor]]) {
          const h = hands[side];
          const code = key?.dataset.code;
          h.activeFinger = key?.dataset.finger.slice(2);
          if (color) h.glowColor.set(color);
          if (!h.poses.has(code)) h.poses.set(code, buildPose(h, code, h.activeFinger));
          h.target = h.poses.get(code);
        }
        requestRender();
      },

      press(key, color) {
        if (reducedMotion || !keyRects.has(key.dataset.code)) return;
        const [side, finger] = key.dataset.finger.split("-");
        const h = hands[side];
        const code = key.dataset.code;
        if (!h.poses.has(code)) h.poses.set(code, buildPose(h, code, finger));
        h.strike = { finger, pose: h.poses.get(code), start: performance.now(), color: new THREE.Color(color) };
        requestRender();
      },

      setStyle(nextStyle) {
        styleMode = nextStyle === "glass" ? "glass" : "skin";
        for (const side of ["l", "r"]) {
          const h = hands[side];
          h.colorMesh.material = styleMode === "glass" ? h.glassMat : h.skinMat;
        }
        this.applyThemeVisuals();
      },

      setTheme(nextTheme) {
        themeName = ["noir", "abyss", "paper"].includes(nextTheme) ? nextTheme : "noir";
        this.applyThemeVisuals();
      },

      applyThemeVisuals() {
        const isPaper = themeName === "paper";
        const isGlass = styleMode === "glass";
        const glassRimHex = isPaper ? 0x2e6fff : themeName === "abyss" ? 0x6ee7b7 : 0xcce4ff;
        for (const side of ["l", "r"]) {
          const h = hands[side];
          h.skinMat.opacity = isPaper ? 0.46 : 0.52;
          h.glassMat.opacity = isPaper ? 0.34 : 0.37;
          h.glassMat.color.setHex(isPaper ? 0x5c7ca8 : 0xbdd4f7);
          h.glassMat.roughness = isPaper ? 0.16 : 0.18;
          h.uniforms.uRimColor.value.setHex(glassRimHex);
        }
        rimLight.color.setHex(isGlass ? (isPaper ? 0x2e6fff : 0x64d2ff) : 0xffeedd);
        rimLight.intensity = isGlass ? 0.92 : 0.35;
        underLight.color.setHex(themeName === "abyss" ? 0x00ff88 : isPaper ? 0x2e6fff : 0xfe0345);
        underLight.intensity = isGlass ? (isPaper ? 0.28 : 0.48) : 0.18;
        requestRender();
      },

      setReducedMotion(flag) {
        reducedMotion = Boolean(flag);
        requestRender();
      },

      destroy() {
        disposed = true;
        cancelAnimationFrame(rafId);
        for (const side of ["l", "r"]) {
          const h = hands[side];
          h.colorMesh.geometry.dispose();
          h.skinMat.dispose();
          h.glassMat.dispose();
          h.depthMat.dispose();
          h.haloMat.dispose();
        }
        textures.l.dispose();
        textures.r.dispose();
        glowSpriteTex.dispose();
        studioEnvTarget?.dispose();
        renderer.dispose();
        canvas.remove();
      }
    };
  }

  window.Typero3DHands = { createEngine };
})();
