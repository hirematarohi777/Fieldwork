import * as THREE from './vendor/three.module.js';

const container = document.querySelector('[data-scene-container]');
const canvas = document.getElementById('register-canvas');

if (container && canvas && !window.__FIELDWORK_FORCE_FALLBACK) {
  initScene(container, canvas);
}

function createRibbonGeometry(rows, sides) {
  const cols = sides + 1;
  const rings = rows + 1;
  const vertexCount = rings * cols;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = [];

  const up = new THREE.Vector3(0, 0, 1);
  const center = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const first = new THREE.Vector3();
  const second = new THREE.Vector3();
  const pos = new THREE.Vector3();

  for (let i = 0; i < rings; i++) {
    const uFrac = (i % rows) / rows;
    const t = uFrac * Math.PI * 2;

    center.set(1.57 * Math.sin(2 * t), 0.91 * Math.sin(t), 0.48 * Math.cos(t));
    tangent.set(3.14 * Math.cos(2 * t), 0.91 * Math.cos(t), -0.48 * Math.sin(t)).normalize();
    first.crossVectors(tangent, up).normalize();
    second.crossVectors(tangent, first);

    const envelope = 1 + 0.11 * Math.cos(2 * t);
    for (let j = 0; j < cols; j++) {
      const vFrac = (j % sides) / sides;
      const a = vFrac * Math.PI * 2;
      const angle = a + 2 * t;
      const radius = (0.28 + 0.064 * Math.cos(3 * a)) * envelope;

      pos
        .copy(center)
        .addScaledVector(first, radius * Math.cos(angle))
        .addScaledVector(second, radius * Math.sin(angle));

      const idx = i * cols + j;
      positions[idx * 3] = pos.x;
      positions[idx * 3 + 1] = pos.y;
      positions[idx * 3 + 2] = pos.z;
      uvs[idx * 2] = i / rows;
      uvs[idx * 2 + 1] = j / sides;
    }
  }

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * cols + j;
      const b = i * cols + (j + 1);
      const c = (i + 1) * cols + (j + 1);
      const d = (i + 1) * cols + j;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Weld seam normals across wrap boundaries so specular highlights flow smoothly.
  const normals = geometry.attributes.normal.array;
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  for (let i = 0; i < rings; i++) {
    const start = (i * cols) * 3;
    const end = (i * cols + sides) * 3;
    nA.set(normals[start], normals[start + 1], normals[start + 2]);
    nB.set(normals[end], normals[end + 1], normals[end + 2]);
    nA.add(nB).normalize();
    normals[start] = normals[end] = nA.x;
    normals[start + 1] = normals[end + 1] = nA.y;
    normals[start + 2] = normals[end + 2] = nA.z;
  }
  for (let j = 0; j < cols; j++) {
    const start = j * 3;
    const end = (rows * cols + j) * 3;
    nA.set(normals[start], normals[start + 1], normals[start + 2]);
    nB.set(normals[end], normals[end + 1], normals[end + 2]);
    nA.add(nB).normalize();
    normals[start] = normals[end] = nA.x;
    normals[start + 1] = normals[end + 1] = nA.y;
    normals[start + 2] = normals[end + 2] = nA.z;
  }
  geometry.attributes.normal.needsUpdate = true;

  return geometry;
}

function createGlowTexture() {
  const size = 64;
  const texCanvas = document.createElement('canvas');
  texCanvas.width = size;
  texCanvas.height = size;
  const ctx = texCanvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(232, 206, 255, 0.72)');
  grad.addColorStop(0.65, 'rgba(182, 134, 248, 0.16)');
  grad.addColorStop(1, 'rgba(182, 134, 248, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(texCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createGlassPrism(geometry, material, edgeOpacity = 0.22) {
  const holder = new THREE.Group();
  const mesh = new THREE.Mesh(geometry, material);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color: 0xe6d4ff, transparent: true, opacity: edgeOpacity })
  );
  holder.add(mesh, edges);
  return holder;
}

function initScene(container, canvas) {
  const mobileQuery = window.matchMedia('(max-width: 959px)');
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isMobile = () => mobileQuery.matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: !isMobile(),
      powerPreference: 'high-performance',
    });
    if (!renderer.getContext()) {
      renderer.dispose();
      return;
    }
  } catch {
    return;
  }

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x160f24, 0.06);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 40);
  camera.position.set(0, 0.1, 6.9);

  // Studio 3-point lighting echoing tools/render_hero.py
  const ambient = new THREE.AmbientLight(0x3a2468, 0.95);
  const hemi = new THREE.HemisphereLight(0xd9c6ff, 0x160e26, 0.75);
  const keyLight = new THREE.DirectionalLight(0xeadfff, 2.5);
  keyLight.position.set(-3.4, 2.4, 5.2);
  const pinkRim = new THREE.PointLight(0xff6eb9, 18, 16, 1.6);
  pinkRim.position.set(3.1, 2.2, 3.0);
  const coolFill = new THREE.PointLight(0x74a3ff, 13, 15, 1.6);
  coolFill.position.set(1.2, -3.5, 2.4);
  scene.add(ambient, hemi, keyLight, pinkRim, coolFill);

  const sculptureRoot = new THREE.Group();
  scene.add(sculptureRoot);

  // Tier 1: Primary folded lavender ribbon
  const ribbonGeo = createRibbonGeometry(isMobile() ? 128 : 220, isMobile() ? 28 : 50);
  const ribbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x6f3fd4,
    emissive: 0x1d0d3e,
    emissiveIntensity: 0.42,
    roughness: 0.27,
    metalness: 0.44,
    clearcoat: 0.58,
    clearcoatRoughness: 0.22,
    iridescence: isMobile() ? 0 : 0.34,
    iridescenceIOR: 1.32,
  });
  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.rotation.set(0.24, -0.18, 0.46);
  sculptureRoot.add(ribbonMesh);

  // Tier 2: Quieter glass-like supporting forms
  const glassGroup = new THREE.Group();
  sculptureRoot.add(glassGroup);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe9dcff,
    emissive: 0x2c1657,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.06,
    transparent: true,
    opacity: 0.26,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const haloRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.12, 0.018, 12, isMobile() ? 64 : 112),
    new THREE.MeshBasicMaterial({ color: 0xd6b8ff, transparent: true, opacity: 0.26 })
  );
  haloRing.rotation.set(Math.PI * 0.38, -0.28, 0.2);
  glassGroup.add(haloRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.74, 0.011, 10, isMobile() ? 48 : 88),
    new THREE.MeshBasicMaterial({ color: 0xa7c0ff, transparent: true, opacity: 0.16 })
  );
  innerRing.rotation.set(-Math.PI * 0.32, 0.42, -0.15);
  if (!isMobile()) {
    glassGroup.add(innerRing);
  }

  const prismSpecs = isMobile()
    ? [{ geo: new THREE.OctahedronGeometry(0.26, 0), pos: [1.52, 0.72, 0.48], speed: 0.4 }]
    : [
        { geo: new THREE.OctahedronGeometry(0.28, 0), pos: [1.58, 0.78, 0.45], speed: 0.4 },
        { geo: new THREE.IcosahedronGeometry(0.19, 0), pos: [-1.52, -0.68, 0.65], speed: -0.32 },
        { geo: new THREE.IcosahedronGeometry(0.14, 0), pos: [0.68, -1.28, -0.35], speed: 0.28 },
      ];

  const prisms = prismSpecs.map(spec => {
    const prism = createGlassPrism(spec.geo, glassMat, 0.26);
    prism.position.set(...spec.pos);
    prism.userData = { basePos: new THREE.Vector3(...spec.pos), speed: spec.speed };
    glassGroup.add(prism);
    return prism;
  });

  // Tier 2: Orbiting light particles
  const particleCount = isMobile() ? 28 : 72;
  const particlePositions = new Float32Array(particleCount * 3);
  const particleColors = new Float32Array(particleCount * 3);
  const particleOrbit = [];
  const palette = [
    new THREE.Color(0xdcc4ff),
    new THREE.Color(0xf3addb),
    new THREE.Color(0x9fbaff),
  ];

  for (let i = 0; i < particleCount; i++) {
    const radius = 1.65 + ((i * 37) % 100) / 100 * 1.45;
    const angle = (i / particleCount) * Math.PI * 2 + (i % 5) * 0.4;
    const tilt = ((i % 7) - 3) * 0.22;
    const yOffset = Math.sin(i * 1.7) * 0.85;
    const speed = (0.09 + ((i * 19) % 10) * 0.014) * (i % 2 === 0 ? 1 : -1);
    particleOrbit.push({ radius, angle, tilt, yOffset, speed });

    const color = palette[i % palette.length];
    particleColors[i * 3] = color.r;
    particleColors[i * 3 + 1] = color.g;
    particleColors[i * 3 + 2] = color.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(particleColors, 3));

  const glowTexture = createGlowTexture();
  const particleMat = new THREE.PointsMaterial({
    size: isMobile() ? 0.14 : 0.16,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const particlePoints = new THREE.Points(particleGeo, particleMat);
  glassGroup.add(particlePoints);

  const layoutState = { baseX: -1.68, baseY: -0.34, baseZ: 0, scale: 1 };
  function syncLayout() {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const dprCap = isMobile() ? 1.25 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();

    if (isMobile()) {
      layoutState.baseX = 0;
      layoutState.baseY = 0.62;
      layoutState.baseZ = -1.35;
      layoutState.scale = width < 420 ? 0.62 : 0.72;
      particleMat.opacity = 0.42;
    } else {
      layoutState.baseX = -1.62;
      layoutState.baseY = -0.36;
      layoutState.baseZ = 0;
      layoutState.scale = width < 1180 ? 0.88 : 1.02;
      particleMat.opacity = 0.72;
    }
    sculptureRoot.scale.setScalar(layoutState.scale);
  }

  function updateParticles(elapsed) {
    const posAttr = particleGeo.attributes.position;
    for (let i = 0; i < particleCount; i++) {
      const p = particleOrbit[i];
      const a = p.angle + elapsed * p.speed;
      const x = Math.cos(a) * p.radius;
      const z = Math.sin(a) * p.radius * 0.72;
      const y = p.yOffset + Math.sin(a + p.tilt) * 0.42;
      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  }

  const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 };
  const stage = container.closest('.register-stage');
  if (stage) {
    stage.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || isMobile() || reducedQuery.matches) return;
      const rect = stage.getBoundingClientRect();
      pointer.targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointer.targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    });
    stage.addEventListener('pointerleave', () => {
      pointer.targetX = 0;
      pointer.targetY = 0;
    });
  }

  let elapsed = 0;
  let lastTime = null;
  let rafId = 0;

  function applyPose(dt) {
    const damping = 1 - Math.exp(-4.5 * dt);
    pointer.currentX += (pointer.targetX - pointer.currentX) * damping;
    pointer.currentY += (pointer.targetY - pointer.currentY) * damping;

    // Tier 1: Main folded ribbon rotation + gentle float + pointer parallax
    ribbonMesh.rotation.y = -0.18 + elapsed * 0.22;
    ribbonMesh.rotation.x = 0.24 + Math.sin(elapsed * 0.48) * 0.08;
    ribbonMesh.position.y = Math.sin(elapsed * 0.65) * 0.085;

    // Tier 2: Quieter supporting glass forms & particles
    glassGroup.rotation.y = -elapsed * 0.075;
    glassGroup.rotation.z = Math.sin(elapsed * 0.32) * 0.06;
    haloRing.rotation.z = 0.2 + elapsed * 0.06;

    for (let i = 0; i < prisms.length; i++) {
      const prism = prisms[i];
      const { basePos, speed } = prism.userData;
      prism.position.y = basePos.y + Math.sin(elapsed * 0.8 + i * 2.1) * 0.1;
      prism.rotation.x += dt * speed;
      prism.rotation.y += dt * speed * 0.8;
    }

    updateParticles(elapsed);

    sculptureRoot.position.set(
      layoutState.baseX + pointer.currentX * 0.22,
      layoutState.baseY - pointer.currentY * 0.14,
      layoutState.baseZ
    );
    glassGroup.position.set(-pointer.currentX * 0.09, pointer.currentY * 0.06, 0);
  }

  function renderStaticFrame() {
    pointer.currentX = 0;
    pointer.currentY = 0;
    applyPose(0);
    renderer.render(scene, camera);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTime = null;
  }

  function frame(now) {
    rafId = 0;
    if (document.hidden || reducedQuery.matches) {
      lastTime = null;
      return;
    }
    if (lastTime === null) {
      lastTime = now;
    }
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;

    applyPose(dt);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (reducedQuery.matches) {
      stopLoop();
      renderStaticFrame();
      return;
    }
    if (!rafId && !document.hidden) {
      lastTime = null;
      rafId = requestAnimationFrame(frame);
    }
  }

  syncLayout();
  renderStaticFrame();
  container.setAttribute('data-webgl', 'ready');
  startLoop();

  new ResizeObserver(() => {
    syncLayout();
    if (reducedQuery.matches) {
      renderStaticFrame();
    }
  }).observe(container);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopLoop();
    } else {
      startLoop();
    }
  });

  reducedQuery.addEventListener('change', () => {
    if (reducedQuery.matches) {
      stopLoop();
      renderStaticFrame();
    } else {
      startLoop();
    }
  });
}
