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
  const LINK_LENGTH = { pinky: 1.88, ring: 1.22, middle: 1.1, index: 1.39, thumb: 1 };
  const MAX_EXTENSION = 1.18;
  const DIP_COUPLING = .67;
  const PALM_FOLLOW_MS = 30;
  const TAP_CONTACT_MS = 60;
  const TAP_END_MS = 190;
  const restingScale = digit => digit === "thumb" ? .92 : .77;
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
    const aFingerT = [];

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
      tipMarker.position.set(0, prof.rads[5] * .50, -lDist);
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

    function pushVert(x, y, z, u, v, fade, ao, bIdx, bWt, m03, m4, along = 0) {
      positions.push(x, y, z);
      uvs.push(u, v);
      aFade.push(fade);
      aAO.push(ao);
      aMask03.push(m03[0], m03[1], m03[2], m03[3]);
      aMask4.push(m4);
      aFingerT.push(along);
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
      const rx = (rawX1 - rawX0) * 0.525;
      // Sculpted dorsal height + thenar thumb muscle mound volume
      const dorsalBulk = ny < 0.75 ? 0.088 : 0.072;
      const fade = 1 - smoothstep(0.74, 0.95, ny);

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
        const rx = (baseR * 1.12 + swellMCP + swellPIP + swellDIP) * tipCap * socket;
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
          const exposed = smoothstep(-.06, .26, t);
          const mLocal03 = [
            m03[0] * exposed,
            m03[1] * exposed,
            m03[2] * exposed,
            m03[3] * exposed
          ];
          const mLocal4 = m4 * exposed;

          pushVert(vx, vy, vz, u, v, 1.0, ao, bI, bW, mLocal03, mLocal4, clampedT);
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
    geo.setAttribute("aFingerT", new THREE.Float32BufferAttribute(aFingerT, 1));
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
      shader.uniforms.uGlassTone = sharedUniforms.uGlassTone;
      shader.uniforms.uFlex03 = sharedUniforms.uFlex03;
      shader.uniforms.uFlex4 = sharedUniforms.uFlex4;

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          attribute float aFade;
          attribute float aAO;
          attribute vec4 aMask03;
          attribute float aMask4;
          attribute float aFingerT;
          varying float vFade;
          varying float vAO;
          varying vec4 vMask03;
          varying float vMask4;
          varying float vFingerT;
          varying float vRigHeight;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vFade = aFade;
          vAO = aAO;
          vMask03 = aMask03;
          vMask4 = aMask4;
          vFingerT = aFingerT;`
        ).replace(
          "#include <project_vertex>",
          `vRigHeight = (modelMatrix * vec4(transformed, 1.0)).y;
          #include <project_vertex>`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform vec4 uGlowWeights03;
          uniform float uGlowWeight4;
          uniform vec3 uGlowColor;
          uniform vec3 uRimColor;
          uniform float uGlassTone;
          uniform vec4 uFlex03;
          uniform float uFlex4;
          varying float vFade;
          varying float vAO;
          varying vec4 vMask03;
          varying float vMask4;
          varying float vFingerT;
          varying float vRigHeight;`
        )
        .replace(
          "#include <color_fragment>",
          isDepthPass
            ? `#include <color_fragment>
              if (vFade < .002) discard;`
            : `#include <color_fragment>
              if (vFade < .002) discard;
              float flex = dot(vMask03, uFlex03) + vMask4 * uFlex4;
              float crease = 1.0 - smoothstep(.015, .085, min(abs(vFingerT - .44), abs(vFingerT - .74)));
              diffuseColor.rgb *= vAO * (1.0 - .19 * flex * crease);
              ${isGlass
                ? `float fres = pow(clamp(1.0 - abs(normalize(vNormal).z), 0.0, 1.0), 2.4);
                   diffuseColor.a = (diffuseColor.a + fres * 0.055) * vFade;`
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
          ${isGlass
            ? `float glassRim = pow(clamp(1.0 - abs(normalize(vNormal).z), 0.0, 1.0), 2.3);
               totalEmissiveRadiance += uRimColor * (glassRim * 0.13);`
            : ""}`
        ).replace(
          "#include <tonemapping_fragment>",
          `#include <tonemapping_fragment>
          vec3 surfaceNormal = normalize(vNormal);
          float edge = 1.0 - abs(surfaceNormal.z);
          float rim = smoothstep(.72, .98, edge);
          float pad = smoothstep(.68, .96, vFingerT) * (1.0 - smoothstep(.30, .80, edge));
          float cueMask = dot(vMask03, uGlowWeights03) + vMask4 * uGlowWeight4;
          float ridge = smoothstep(.28, 1.15, vRigHeight) * (1.0 - edge);
          vec3 body = gl_FragColor.rgb ${isGlass ? "* uGlassTone" : ""} * (.97 + .07 * ridge);
          body = mix(body, body * (.65 + .70 * uGlowColor), cueMask * .16);
          gl_FragColor.rgb = mix(body, uGlowColor, cueMask * (.29 * rim + .20 * pad));`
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

  function createEngine(container, keyboard) {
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
    const keyLight = new THREE.DirectionalLight(0xfff8f4, .94);
    keyLight.position.set(-5.5, 13.0, 5.5);
    const rimLight = new THREE.DirectionalLight(0x64d2ff, 0.65);
    rimLight.position.set(6.5, 7.5, -8.5);
    const underLight = new THREE.PointLight(0x00ff88, 0.24, 22);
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

    const studioEnvTarget = buildStudioEnvMap(THREE, renderer);

    let styleMode = "skin";
    let themeName = "abyss";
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
    function pointOnPlane(x, y, height, result = new THREE.Vector3()) {
      raycaster.setFromCamera({ x: x * 2 / canvasWidth - 1, y: 1 - y * 2 / canvasHeight }, camera);
      const { origin, direction } = raycaster.ray;
      return raycaster.ray.at((height - origin.y) / direction.y, result);
    }

    // Build both hands cleanly
    for (const side of ["l", "r"]) {
      const { geo, bones, wristBone, fingerBones } = buildLoftedHandGeometry(THREE, side);
      const uniforms = {
        uGlowWeights03: { value: new THREE.Vector4(0, 0, 0, 0) },
        uGlowWeight4: { value: 0 },
        uGlowColor: { value: new THREE.Color(0x10b981) },
        uRimColor: { value: new THREE.Color(0xc4e2ff) },
        uGlassTone: { value: 1 },
        uFlex03: { value: new THREE.Vector4() },
        uFlex4: { value: 0 }
      };

      // Dual materials (skinning: true required in Three.js r128): Natural Skin and Liquid Glass
      const skinMat = new THREE.MeshStandardMaterial({
        map: textures[side],
        color: 0xfff0e6,
        emissive: 0x3b1d12,
        emissiveIntensity: 0.21,
        roughness: 0.62,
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
        clearcoat: 0.35,
        clearcoatRoughness: 0.2,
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

      scene.add(handRoot);
      const shadow = document.createElement("span");
      shadow.className = "hand-contact";
      keyboard.append(shadow);

      hands[side] = {
        side,
        handRoot,
        wristBone,
        colorMesh,
        skinMat,
        glassMat,
        depthMat,
        uniforms,
        fingerBones,
        shadow,
        home: {},
        poses: new Map(),
        taps: new Map(),
        position: new THREE.Vector3(),
        fingerRoll: new Float32Array(FINGER_ORDER.length),
        restRootPos: new THREE.Vector3(),
        glowColor: new THREE.Color(0x10b981),
        activeFinger: null
      };
    }

    const homeCodes = {
      l: { pinky: "KeyA", ring: "KeyS", middle: "KeyD", index: "KeyF" },
      r: { pinky: "Semicolon", ring: "KeyL", middle: "KeyK", index: "KeyJ" }
    };
    const farKeys = /^(ShiftLeft|ShiftRight|Enter|Backspace|Tab|Digit[0-9]|Minus|Equal|BracketLeft|BracketRight|Backslash)$/;
    const neighbours = ["pinky", "ring", "middle", "index"];
    const wristInverse = new THREE.Matrix4();
    const local = new THREE.Vector3();
    const worldPad = new THREE.Vector3();
    const projectedPad = new THREE.Vector3();
    let shadowLeft = 0;
    let shadowTop = 0;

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
      const keyboardBox = keyboard.getBoundingClientRect();
      shadowLeft = keyboardBox.left - rect.left + keyboard.clientLeft;
      shadowTop = keyboardBox.top - rect.top + keyboard.clientTop;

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
        h.wristScreenY = outer.y + 3.20 * rowPitch;
        h.wristOffset = h.wristBone.position.clone().multiplyScalar(scale);
        h.restRootPos.copy(pointOnPlane(h.wristScreenX, h.wristScreenY, .32).sub(h.wristOffset));
        h.restYaw = -sign * .025;
        for (const [name, code] of Object.entries(home)) h.home[name] = keyRects.get(code);
        h.home.thumb = { x: space.x - sign * keyPitch * .58, y: space.y };
        h.poses.clear();
        h.target = null;
        h.motion = null;
        h.pads = null;
        h.fingerRoll.fill(0);
        h.taps.clear();
      }
    }

    function wrist(h, position, yaw, roll) {
      h.handRoot.position.copy(position);
      h.wristBone.rotation.set(.05, yaw, roll);
      h.wristBone.updateWorldMatrix(true, false);
      wristInverse.copy(h.wristBone.matrixWorld).invert();
    }

    // Solve the MCP direction and both coupled joints against the current wrist.
    function solveFinger(h, name, point, roll) {
      const { mcp, pip, dip, tipMarker } = h.fingerBones[name];
      local.copy(point).applyMatrix4(wristInverse).sub(mcp.position);
      const first = -pip.position.z;
      const middle = -dip.position.z;
      const last = -tipMarker.position.z;
      const pad = tipMarker.position.y;
      const distance = local.length();
      const straight = first + middle + last;
      const required = Math.sqrt(Math.max(0, distance ** 2 - pad ** 2)) / straight;
      const neutral = restingScale(name);
      const stretch = clamp(required, neutral, neutral * MAX_EXTENSION);
      let curl = 0;
      let reach = straight;
      let height = pad;
      if (stretch > required) {
        let low = 0;
        let high = 2.08;
        for (let i = 0; i < 12; i++) {
          curl = (low + high) * .5;
          const distalAngle = -curl * (1 + DIP_COUPLING);
          reach = first + middle * Math.cos(curl) + last * Math.cos(distalAngle) - pad * Math.sin(distalAngle);
          height = -middle * Math.sin(curl) + last * Math.sin(distalAngle) + pad * Math.cos(distalAngle);
          if (Math.hypot(reach * stretch, height) > distance) low = curl;
          else high = curl;
        }
      }
      // Compensate for the adjacent digit's axial roll without moving its pad.
      const cosRoll = Math.cos(roll);
      const aimingX = local.x + height * Math.sin(roll);
      const xz = Math.hypot(local.x, local.z);
      mcp.rotation.set(Math.atan2(local.y, xz) - Math.atan2(height * cosRoll, reach * stretch),
        Math.atan2(-aimingX, -local.z), roll);
      mcp.scale.z = stretch;
      pip.rotation.x = -curl;
      dip.rotation.x = -curl * DIP_COUPLING;
      return curl;
    }

    function reachablePoint(h, name, aim, box) {
      const { mcp, pip, dip, tipMarker } = h.fingerBones[name];
      const pivot = mcp.getWorldPosition(new THREE.Vector3());
      const maximum = Math.hypot((pip.position.z + dip.position.z + tipMarker.position.z) *
        restingScale(name) * MAX_EXTENSION, tipMarker.position.y) * h.handRoot.scale.x;
      const desired = pointOnPlane(aim.x, aim.y, aim.z);
      if (desired.distanceTo(pivot) <= maximum) return aim;
      // Try the nearest part of the same keycap before using more extension.
      const projected = pivot.project(camera);
      const near = new THREE.Vector3(
        clamp((projected.x + 1) * canvasWidth / 2, box.x - box.width * .44, box.x + box.width * .44),
        clamp((1 - projected.y) * canvasHeight / 2, box.y - box.height * .40, box.y + box.height * .40),
        aim.z
      );
      pivot.copy(mcp.getWorldPosition(new THREE.Vector3()));
      let outside = 0;
      let inside = 1;
      const sample = new THREE.Vector3();
      for (let i = 0; i < 8; i++) {
        const mix = (outside + inside) / 2;
        sample.lerpVectors(aim, near, mix);
        if (pointOnPlane(sample.x, sample.y, sample.z).distanceTo(pivot) > maximum) outside = mix;
        else inside = mix;
      }
      return near.lerp(aim, 1 - inside);
    }

    function buildPose(h, code, active) {
      const home = h.home[active];
      const box = keyRects.get(code);
      const far = farKeys.test(code || "");
      const pads = {};
      for (const name of FINGER_ORDER) pads[name] = new THREE.Vector3(h.home[name].x, h.home[name].y, .16);
      if (!box || !home) return { pads, position: h.restRootPos, yaw: h.restYaw, roll: 0, active, far };

      const unit = keyPitch / 53;
      const aim = pads[active];
      if (active === "thumb") {
        aim.y += 7.5 * unit;
        aim.z = .27;
      } else {
        const halfWidth = box.width * .20;
        aim.x = far ? box.x : clamp(home.x, box.x - halfWidth, box.x + halfWidth);
        aim.y = far ? box.y : clamp(home.y, box.y - box.height * .18, box.y + box.height * .18);
        aim.z = .24 + clamp((home.y - aim.y) / keyPitch * .21, 0, .52);
      }

      const dx = aim.x - home.x;
      const dy = aim.y - home.y;
      const share = active === "thumb" ? 0 : far ? .40 : .13;
      const position = pointOnPlane(h.wristScreenX + dx * share, h.wristScreenY + dy * share, .32).sub(h.wristOffset);
      const yaw = h.restYaw - THREE.MathUtils.degToRad(clamp(dx / keyPitch * (far ? 3.2 : 1.7), -8, 8));
      const roll = THREE.MathUtils.degToRad(clamp(dx / keyPitch * (far ? 2.2 : .6) + dy / keyPitch, -4, 4));

      const oldPosition = h.handRoot.position.clone();
      const oldYaw = h.wristBone.rotation.y;
      const oldRoll = h.wristBone.rotation.z;
      wrist(h, position, yaw, roll);
      pads[active] = reachablePoint(h, active, aim, box);
      wrist(h, oldPosition, oldYaw, oldRoll);
      return { pads, position, yaw, roll, active, far };
    }

    function easeReach(t, pace) {
      const learn = .19 * t + .81 * smoothstep(0, 1, t);
      return THREE.MathUtils.lerp(learn, 1 - (1 - t) ** 2, pace);
    }

    function strikeAmount(stroke, now) {
      const age = Math.max(0, now - stroke.start);
      const release = stroke.releaseAt == null ? 1 : 1 - smoothstep(0, 42, now - stroke.releaseAt);
      if (age < TAP_CONTACT_MS) return THREE.MathUtils.lerp(stroke.from, 1, smoothstep(0, TAP_CONTACT_MS, age)) * release;
      const spring = clamp((age - TAP_CONTACT_MS) / (TAP_END_MS - TAP_CONTACT_MS), 0, 1);
      return (1 - smoothstep(0, .70, spring) - .28 * Math.sin(Math.PI * smoothstep(.48, 1, spring))) * release;
    }

    function shadow(h, digit, pressure) {
      const shade = h.shadow;
      if (!digit) {
        shade.style.opacity = 0;
        return;
      }
      projectedPad.setFromMatrixPosition(h.fingerBones[digit].tipMarker.matrixWorld);
      const height = projectedPad.y;
      projectedPad.y = .025;
      projectedPad.project(camera);
      const x = (projectedPad.x + 1) * canvasWidth / 2 - shadowLeft;
      const y = (1 - projectedPad.y) * canvasHeight / 2 - shadowTop;
      const size = keyPitch * (.52 + clamp(height, 0, 1) * .2 - pressure * .17);
      shade.style.transform = "translate(" + (x - size / 2) + "px," + (y - size * .32) + "px) scale(" + (size / 40) + ")";
      shade.style.opacity = (themeName === "paper" ? .23 : .34) + pressure * .52;
    }

    function requestRender() {
      if (!rafId && !disposed) rafId = requestAnimationFrame(tick);
    }

    function tick(now) {
      rafId = 0;
      now = Math.max(now, performance.now());
      let moving = false;
      for (const h of Object.values(hands)) {
        const target = h.target;
        if (!target) continue;
        const motion = h.motion;
        const age = motion ? Math.max(0, now - motion.start) : 0;
        const progress = motion && !reducedMotion ? easeReach(clamp(age / motion.duration, 0, 1), motion.pace) : 1;
        const returning = motion && !target.far && motion.fromFar;
        const palmAge = age - (target.far || motion?.fromFar ? PALM_FOLLOW_MS : 0);
        const palmDuration = returning ? Math.min(132, motion.duration) : motion?.duration;
        const palm = motion && !reducedMotion ? easeReach(clamp(palmAge / palmDuration, 0, 1), motion.pace) : 1;
        if (palm < 1 || progress < 1) moving = true;
        else h.motion = null;

        if (!h.pads) h.pads = Object.fromEntries(FINGER_ORDER.map(name => [name, target.pads[name].clone()]));
        const fromWrist = motion?.wrist ?? target;
        h.position.lerpVectors(fromWrist.position, target.position, palm);
        h.yaw = THREE.MathUtils.lerp(fromWrist.yaw, target.yaw, palm);
        h.roll = THREE.MathUtils.lerp(fromWrist.roll, target.roll, palm);
        wrist(h, h.position, h.yaw, h.roll);

        let shadowDigit = h.activeFinger;
        let pressure = 0;
        const activeIndex = neighbours.indexOf(target.active);
        for (let i = 0; i < FINGER_ORDER.length; i++) {
          const name = FINGER_ORDER[i];
          const aim = target.pads[name];
          const from = motion?.pads[name] ?? aim;
          const returningFinger = motion && name !== target.active && name === motion.fromFinger;
          const reach = returningFinger && !reducedMotion
            ? easeReach(clamp(age / Math.min(125, motion.duration), 0, 1), motion.pace) : progress;
          const pad = h.pads[name].lerpVectors(from, aim, reach);
          const arc = Math.min(.15, Math.hypot(aim.x - from.x, aim.y - from.y) * .002) * 4 * reach * (1 - reach);
          const stroke = h.taps.get(name);
          let force = 0;
          if (stroke && !reducedMotion) {
            if (now - stroke.start < TAP_END_MS && (stroke.releaseAt == null || now - stroke.releaseAt < 42)) {
              force = strikeAmount(stroke, now);
              moving = true;
              if (force > pressure) {
                pressure = force;
                shadowDigit = name;
              }
            } else h.taps.delete(name);
          }
          const travel = Math.min(3.6, keyPitch * .07);
          const sweep = name === "thumb" ? (h.side === "l" ? 1 : -1) * travel * force : 0;
          const thumbDepth = name === "thumb" ? Math.max(0, h.home.thumb.y + 7.5 * keyPitch / 53 - pad.y) * .6 : 0;
          const roll = i < 4 && activeIndex < 2 && activeIndex >= 0 && Math.abs(i - activeIndex) === 1 && target.far
            ? (h.side === "l" ? -1 : 1) * .074 : 0;
          h.fingerRoll[i] = THREE.MathUtils.lerp(motion?.fingerRoll[i] ?? roll, roll, reach);
          const curl = solveFinger(h, name, pointOnPlane(pad.x + sweep, pad.y + (travel + thumbDepth) * force,
            Math.max(.025, pad.z + arc - .15 * force), worldPad), h.fingerRoll[i]);
          if (i < 4) h.uniforms.uFlex03.value.setComponent(i, curl / 2.08);
          else h.uniforms.uFlex4.value = curl / 2.08;
        }
        h.shadowDigit = shadowDigit;
        h.pressure = pressure;
        const active = h.activeFinger;
        h.uniforms.uGlowWeights03.value.set(
          Number(active === "pinky"), Number(active === "ring"), Number(active === "middle"), Number(active === "index")
        );
        h.uniforms.uGlowWeight4.value = Number(active === "thumb");
        h.uniforms.uGlowColor.value.copy(h.glowColor);
      }

      renderer.render(scene, camera);
      for (const h of Object.values(hands)) shadow(h, h.shadowDigit, h.pressure);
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

      setPose(leftKey, rightKey, leftColor, rightColor, wpm) {
        if (!keyRects.size) return;
        const start = performance.now();
        const pace = clamp(((wpm || 0) - 35) / 65, 0, 1);
        for (const [side, key, color] of [["l", leftKey, leftColor], ["r", rightKey, rightColor]]) {
          const h = hands[side];
          const code = key?.dataset.code;
          h.activeFinger = key?.dataset.finger.slice(2);
          if (color) h.glowColor.set(color);
          if (!h.poses.has(code)) h.poses.set(code, buildPose(h, code, h.activeFinger));
          const target = h.poses.get(code);
          if (target === h.target) continue;
          if (h.pads && !reducedMotion) {
            h.motion = {
              start, pace, duration: THREE.MathUtils.lerp(205, 100, pace), fromFar: h.target?.far, fromFinger: h.target?.active,
              pads: Object.fromEntries(FINGER_ORDER.map(name => [name, h.pads[name].clone()])),
              fingerRoll: h.fingerRoll.slice(),
              wrist: {position: h.position.clone(), yaw: h.yaw, roll: h.roll}
            };
          } else h.motion = null;
          h.target = target;
        }
        requestRender();
      },

      press(key, shift, start = performance.now()) {
        for (const h of Object.values(hands)) {
          if (!key || reducedMotion) h.taps.clear();
          else for (const stroke of h.taps.values()) stroke.releaseAt ??= start;
        }
        if (reducedMotion || !key) return;
        for (const cap of [key, shift]) {
          if (!cap || !keyRects.has(cap.dataset.code)) continue;
          const [side, finger] = cap.dataset.finger.split("-");
          const taps = hands[side].taps;
          const previous = taps.get(finger);
          taps.set(finger, { start, from: previous ? strikeAmount(previous, start) : 0 });
        }
        requestRender();
      },

      setStyle(nextStyle) {
        styleMode = ["glass", "holo", "obsidian"].includes(nextStyle) ? nextStyle : "skin";
        for (const side of ["l", "r"]) {
          const h = hands[side];
          h.colorMesh.material = styleMode === "skin" ? h.skinMat : h.glassMat;
        }
        this.applyThemeVisuals();
      },

      setTheme(nextTheme) {
        themeName = ["abyss", "paper"].includes(nextTheme) ? nextTheme : "abyss";
        this.applyThemeVisuals();
      },

      applyThemeVisuals() {
        const isPaper = themeName === "paper";
        const isGlass = styleMode !== "skin";
        const tints = { holo: 0x22dce8, obsidian: 0x8489c6 };
        const tint = tints[styleMode];
        const glassRimHex = tint ?? (isPaper ? 0x2e6fff : 0x6ee7b7);
        for (const side of ["l", "r"]) {
          const h = hands[side];
          h.skinMat.opacity = isPaper ? 0.48 : 0.51;
          h.glassMat.opacity = isPaper ? 0.48 : 0.49;
          h.glassMat.color.setHex(tint ?? (isPaper ? 0x5c7ca8 : 0xbdd4f7));
          h.glassMat.roughness = isPaper ? 0.16 : 0.18;
          h.uniforms.uRimColor.value.setHex(glassRimHex);
          h.uniforms.uGlassTone.value = isPaper ? .65 : 1;
        }
        rimLight.color.setHex(isGlass ? tint ?? (isPaper ? 0x2e6fff : 0x64d2ff) : 0xffeedd);
        rimLight.intensity = isGlass ? 0.51 : 0.28;
        underLight.color.setHex(isPaper ? 0x2e6fff : 0x00ff88);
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
          h.shadow.remove();
        }
        textures.l.dispose();
        textures.r.dispose();
        studioEnvTarget?.dispose();
        renderer.dispose();
        canvas.remove();
      }
    };
  }

  window.Typero3DHands = { createEngine, contactMs: TAP_CONTACT_MS, tapMs: TAP_END_MS };
})();
