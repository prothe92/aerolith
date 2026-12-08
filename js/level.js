import * as THREE from 'three';

/* ==========================================================================
   AEROLITH — world construction
   A shattered archipelago in limestone, moss and sun-gold.
   All surfaces the player can touch are yaw-aligned boxes, which keeps the
   character controller crisp and predictable.
   ========================================================================== */

const PALETTE = {
  stone: 0xd6cbb0,
  stoneDeep: 0xb3a88f,
  stoneShade: 0x8f8a76,
  moss: 0x7fae90,
  mossLight: 0x9dc8a6,
  mossDeep: 0x45705e,
  pine: 0x2f5c53,
  wood: 0x8a6a4f,
  gold: 0xf2c46b,
  coral: 0xe8735a,
  cream: 0xf5eddc,
};

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.92,
    metalness: 0,
    flatShading: true,
    ...opts,
  });

const M = {
  stone: mat(PALETTE.stone),
  stoneDeep: mat(PALETTE.stoneDeep),
  stoneShade: mat(PALETTE.stoneShade),
  moss: mat(PALETTE.moss),
  mossLight: mat(PALETTE.mossLight),
  mossDeep: mat(PALETTE.mossDeep),
  pine: mat(PALETTE.pine),
  wood: mat(PALETTE.wood),
  gold: mat(PALETTE.gold, { emissive: 0x6d4d12, emissiveIntensity: 0.55, roughness: 0.45 }),
  coral: mat(PALETTE.coral, { emissive: 0x40110a, emissiveIntensity: 0.3 }),
  cream: mat(PALETTE.cream),
  crystalLocked: mat(0x6f8f86, { emissive: 0x14332e, emissiveIntensity: 0.4, roughness: 0.3 }),
};

// Shared geometries
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  rock: new THREE.IcosahedronGeometry(1, 0),
  rockLow: new THREE.DodecahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(1, 1, 7, 1),
  tuft: new THREE.ConeGeometry(0.075, 0.62, 4, 1).translate(0, 0.31, 0),
  trunk: new THREE.CylinderGeometry(0.14, 0.24, 1, 6),
  canopy: new THREE.IcosahedronGeometry(1, 0),
  shard: new THREE.OctahedronGeometry(0.34, 0),
  crystal: new THREE.OctahedronGeometry(1, 0),
  ring: new THREE.TorusGeometry(0.9, 0.075, 6, 24),
};

const TMP = new THREE.Vector3();

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,248,224,1)');
  g.addColorStop(0.28, 'rgba(255,226,158,0.72)');
  g.addColorStop(0.62, 'rgba(242,196,107,0.2)');
  g.addColorStop(1, 'rgba(242,196,107,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const GLOW_TEX = glowTexture();
const glowMaterial = (color = 0xffe0a0, opacity = 0.85) =>
  new THREE.SpriteMaterial({
    map: GLOW_TEX,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

/* ------------------------------------------------------------------ level
   top = walkable surface height. Everything else derives from that.
   ------------------------------------------------------------------ */

const LEVEL = {
  spawn: new THREE.Vector3(0, 1.2, 6),
  platforms: [
    // --- Threshold island
  { x: 0, top: 0, z: 0, w: 18, d: 18, h: 2.6, kind: 'island', seed: 1 },
    { x: 0, top: 0.85, z: -12.4, w: 5.6, d: 5.6, h: 1.5, kind: 'stone', seed: 2 },
    { x: 2.5, top: 1.7, z: -17.8, w: 4.8, d: 4.8, h: 1.4, kind: 'stone', seed: 3 },
    { x: -1.4, top: 2.55, z: -23.2, w: 4.6, d: 4.6, h: 1.4, kind: 'stone', seed: 4 },
    // --- tier 0
    { x: 0.0, top: 3.4, z: -32.0, w: 10, d: 9, h: 2.5, kind: 'island', seed: 1 },
    { x: -8.96, top: 5.2, z: -33.91, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 2 },
    { x: -14.25, top: 7.25, z: -38.56, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 3 },
    { x: -15.79, top: 9.15, z: -43.35, w: 5.4, d: 3.3, h: 1.15, kind: 'stone', seed: 4 },
    { x: -15.11, top: 11.35, z: -49.41, w: 4.2, d: 4.2, h: 1.3, kind: 'stone', seed: 5 },
    { x: -10.99, top: 13.3, z: -55.86, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 6 },
    // --- tier 6
    { x: -2.78, top: 14.20, z: -59.37, w: 4.0, d: 4.0, h: 1.3, kind: 'stone', seed: 7 },
    { x: 3.32, top: 16.3, z: -58.24, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 8 },
    { x: 8.66, top: 18.1, z: -54.5, w: 4.2, d: 4.2, h: 1.3, kind: 'stone', seed: 9 },
    { x: 11.81, top: 20.15, z: -48.65, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 10 },
    { x: 12.07, top: 22.05, z: -42.43, w: 5.4, d: 3.3, h: 1.15, kind: 'stone', seed: 11 },
    { x: 9.62, top: 24.25, z: -36.57, w: 3.6, d: 3.6, h: 1.3, kind: 'stone', seed: 12 },
    // --- tier 12
    { x: 4.97, top: 26.2, z: -31.94, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 13 },
    { x: -0.47, top: 28.05, z: -30.43, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 14 },
    // --- tier 14
    { x: -8.96, top: 29.65, z: -32.72, w: 9.5, d: 9, h: 2.5, kind: 'island', seed: 15 },
    { x: -15.19, top: 30.55, z: -41.5, w: 3.6, d: 3.6, h: 1.3, kind: 'stone', seed: 16 },
    { x: -15.06, top: 32.6, z: -47.8, w: 4.2, d: 4.2, h: 1.3, kind: 'stone', seed: 17 },
    { x: -12.02, top: 34.5, z: -53.47, w: 5.4, d: 3.3, h: 1.15, kind: 'stone', seed: 18 },
    // --- tier 18
    { x: -5.97, top: 36.7, z: -57.65, w: 4.0, d: 4.0, h: 1.3, kind: 'stone', seed: 19 },
    { x: 0.19, top: 38.65, z: -58.29, w: 3.6, d: 3.6, h: 1.3, kind: 'stone', seed: 20 },
    { x: 6.1, top: 40.50, z: -56.33, w: 4.2, d: 4.2, h: 1.3, kind: 'stone', seed: 21 },
    { x: 11.66, top: 42.60, z: -51.06, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 22 },
    { x: 13.27, top: 44.40, z: -45.61, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 23 },
    { x: 13.07, top: 46.45, z: -40.53, w: 3.6, d: 3.6, h: 1.3, kind: 'stone', seed: 24 },
    // --- tier 24
    { x: 8.83, top: 47.35, z: -33.65, w: 5.4, d: 3.3, h: 1.15, kind: 'stone', seed: 25 },
    { x: 2.38, top: 49.55, z: -30.27, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 26 },
    { x: -4.01, top: 51.50, z: -30.54, w: 4.0, d: 4.0, h: 1.3, kind: 'stone', seed: 27 },
    { x: -9.26, top: 53.35, z: -33.55, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 28 },
    { x: -12.71, top: 55.45, z: -38.8, w: 4.2, d: 4.2, h: 1.3, kind: 'stone', seed: 29 },
    // --- tier 29
    { x: -13.42, top: 57.05, z: -47.66, w: 9, d: 9, h: 2.5, kind: 'island', seed: 30 },
    // --- tier 30
    { x: -8.31, top: 59.10, z: -55.6, w: 4.0, d: 4.0, h: 1.3, kind: 'stone', seed: 31 },
    { x: -2.16, top: 61.00, z: -58.02, w: 5.4, d: 3.3, h: 1.15, kind: 'stone', seed: 32 },
    { x: 3.69, top: 63.20, z: -57.53, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 33 },
    { x: 10.54, top: 64.10, z: -53.1, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 34 },
    { x: 13.7, top: 65.95, z: -47.37, w: 4.0, d: 4.0, h: 1.3, kind: 'stone', seed: 35 },
    { x: 14.12, top: 68.05, z: -41.64, w: 3.6, d: 3.6, h: 1.3, kind: 'stone', seed: 36 },
    // --- tier 36
    { x: 11.98, top: 69.85, z: -35.97, w: 4.2, d: 4.2, h: 1.3, kind: 'stone', seed: 37 },
    { x: 6.99, top: 71.90, z: -31.37, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 38 },
    { x: 1.15, top: 73.8, z: -30.2, w: 5.4, d: 3.3, h: 1.15, kind: 'stone', seed: 39 },
    { x: -4.99, top: 76.0, z: -31.82, w: 3.6, d: 3.6, h: 1.3, kind: 'stone', seed: 40 },
    { x: -10.17, top: 77.95, z: -36.36, w: 4.2, d: 4.2, h: 1.3, kind: 'stone', seed: 41 },
    { x: -12.48, top: 79.8, z: -42.57, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 42 },
    // --- tier 42
    { x: -11.2, top: 80.7, z: -50.48, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 43 },
    { x: -7.35, top: 82.5, z: -55.49, w: 3.6, d: 3.6, h: 1.3, kind: 'stone', seed: 44 },
    // --- tier 44
    { x: 0.15, top: 84.1, z: -58.5, w: 8.5, d: 8.5, h: 2.5, kind: 'island', seed: 45 },
    { x: 8.55, top: 86.0, z: -56.37, w: 5.4, d: 3.3, h: 1.15, kind: 'stone', seed: 46 },
    { x: 13.66, top: 88.2, z: -51.33, w: 4.0, d: 4.0, h: 1.3, kind: 'stone', seed: 47 },
    { x: 15.42, top: 90.15, z: -46.18, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 48 },
    // --- tier 48
    { x: 14.92, top: 92.0, z: -40.48, w: 4.2, d: 4.2, h: 1.3, kind: 'stone', seed: 49 },
    { x: 11.25, top: 94.1, z: -34.63, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 50 },
    { x: 5.52, top: 95.90, z: -31.63, w: 4.0, d: 4.0, h: 1.3, kind: 'stone', seed: 51 },
    { x: -2.18, top: 96.8, z: -31.84, w: 3.6, d: 3.6, h: 1.3, kind: 'stone', seed: 52 },
    { x: -8.73, top: 98.7, z: -35.8, w: 5.4, d: 3.3, h: 1.15, kind: 'stone', seed: 53 },
    { x: -11.72, top: 100.9, z: -41.75, w: 4.6, d: 4.6, h: 1.3, kind: 'stone', seed: 54 },
    // --- tier 54
    { x: -11.78, top: 102.85, z: -48.39, w: 4.0, d: 4.0, h: 1.3, kind: 'stone', seed: 55 },
    { x: -9.3, top: 104.7, z: -53.84, w: 3.6, d: 3.6, h: 1.3, kind: 'stone', seed: 56 },
    { x: -4.17, top: 106.8, z: -58.51, w: 4.2, d: 4.2, h: 1.3, kind: 'stone', seed: 57 },
    { x: 1.08, top: 108.6, z: -59.95, w: 3.4, d: 3.4, h: 1.3, kind: 'stone', seed: 58 },
    // --- tier 58
    { x: 0.59, top: 111.2, z: -50.97, w: 12, d: 12, h: 2.8, kind: 'island', seed: 99 },
  ],
  moving: [
    { x: -12.32, top: 30.55, z: -27.75, w: 3.4, d: 3.4, h: 0.6, axis: 'z', amp: 2.6, speed: 0.45, phase: 4.2 },
    { x: -4.06, top: 60.0, z: -50.69, w: 3.4, d: 3.4, h: 0.6, axis: 'z', amp: 2.6, speed: 0.45, phase: 9.0 },
  ],
  pads: [
    { x: 7.02, top: 24.25, z: -38.77 },
    { x: 16.52, top: 68.05, z: -39.44 }
  ],
  checkpoints: [
    { x: 2.2, top: 3.4, z: -29.8 },
    { x: -6.76, top: 29.65, z: -30.52 },
    { x: -11.22, top: 57.05, z: -45.46 },
    { x: 2.35, top: 84.1, z: -56.3 },
  ],
  shards: [
    { x: -13.55, top: 8.4, z: -39.06 },
    { x: -14.41, top: 12.5, z: -49.91 },
    { x: -2.08, top: 15.35, z: -59.87 },
    { x: 9.36, top: 19.25, z: -55.0 },
    { x: 12.77, top: 23.2, z: -42.93 },
    { x: 0.23, top: 29.2, z: -30.93 },
    { x: -14.49, top: 31.7, z: -42.0 },
    { x: -11.32, top: 35.65, z: -53.97 },
    { x: 0.89, top: 39.8, z: -58.79 },
    { x: 12.36, top: 43.75, z: -51.56 },
    { x: 9.53, top: 48.5, z: -34.15 },
    { x: -8.56, top: 54.5, z: -34.05 },
    { x: -12.72, top: 58.2, z: -48.16 },
    { x: -1.46, top: 62.15, z: -58.52 },
    { x: 11.24, top: 65.25, z: -53.6 },
    { x: 7.69, top: 73.05, z: -31.87 },
    { x: -9.47, top: 79.1, z: -36.86 },
    { x: -6.65, top: 83.65, z: -55.99 },
    { x: 7.02, top: 31.65, z: -38.77 },
    { x: 16.52, top: 75.45, z: -39.44 },
  ],
  enemies: [
    { x: 11.81, top: 21.2, z: -48.65, axis: 'x', amp: 1.7, speed: 0.72 },
    { x: 9.62, top: 25.3, z: -36.57, axis: 'x', amp: 1.7, speed: 0.96 },
    { x: -5.97, top: 37.75, z: -57.65, axis: 'z', amp: 1.7, speed: 0.84 },
    { x: 13.07, top: 47.5, z: -40.53, axis: 'x', amp: 1.7, speed: 0.96 },
    { x: -12.71, top: 56.5, z: -38.8, axis: 'z', amp: 1.7, speed: 0.6 },
    { x: 14.12, top: 69.1, z: -41.64, axis: 'x', amp: 1.7, speed: 0.96 },
    { x: -12.48, top: 80.85, z: -42.57, axis: 'x', amp: 1.7, speed: 0.72 },
    { x: 0.15, top: 85.15, z: -58.5, axis: 'z', amp: 3.2, speed: 0.6 },
  ],
  beacon: { x: 0.59, top: 111.2, z: -50.97 },
  bounds: { minX: -49.8, maxX: 49.4, minZ: -94.0, maxZ: 3.8, floor: -24 },
  arches: [
    [0.0, 3.4, -35.24, 0.0, 4.6, 4.1],
  ],
  pillars: [
    [-0.0, 3.4, -34.7, 2.0, 0.5],
    [3.1, 3.4, -34.2, 1.2, 0.42],
    [-7.37, 29.65, -34.96, 2.6, 0.5],
    [-10.74, 57.05, -47.33, 3.2, 0.5],
    [-10.32, 57.05, -49.86, 2.0, 0.42],
    [0.12, 84.1, -55.95, 3.8, 0.5],
  ],
  trees: [
    [-1.2, 3.4, -28.48, 0.85],
    [1.2, 3.4, -30.58, 0.97],
    [-11.65, 29.65, -29.63, 0.97],
    [-9.25, 29.65, -31.73, 1.09],
    [-17.12, 57.05, -46.97, 1.09],
    [-14.72, 57.05, -49.07, 1.21],
    [-1.02, 84.1, -59.88, 1.21],
    [1.38, 84.1, -61.98, 1.33],
  ],
};

/* ------------------------------------------------------------------ utils */

function addEdgeRocks(group, w, d, top, seed) {
  let s = seed * 9301;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const count = Math.round((w + d) * 0.45);
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(G.rockLow, rnd() > 0.45 ? M.stoneDeep : M.stoneShade);
    const edge = rnd();
    let px, pz;
    if (edge < 0.5) {
      px = (rnd() - 0.5) * w * 0.98;
      pz = (rnd() > 0.5 ? 1 : -1) * d * 0.48;
    } else {
      px = (rnd() > 0.5 ? 1 : -1) * w * 0.48;
      pz = (rnd() - 0.5) * d * 0.98;
    }
    const sc = 0.35 + rnd() * 0.75;
    mesh.scale.set(sc, sc * (0.55 + rnd() * 0.4), sc);
    mesh.position.set(px, top - sc * 0.28, pz);
    mesh.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function addTufts(group, w, d, top, seed, amount = 16) {
  let s = seed * 6151 + 17;
  const rnd = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const geo = G.tuft;
  const mesh = new THREE.InstancedMesh(geo, M.mossDeep, amount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < amount; i++) {
    const px = (rnd() - 0.5) * w * 0.86;
    const pz = (rnd() - 0.5) * d * 0.86;
    const sc = 0.75 + rnd() * 1.05;
    dummy.position.set(px, top + 0.002, pz);
    dummy.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function makeTree(x, top, z, scale = 1, lean = 0) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(G.trunk, M.wood);
  trunk.scale.set(scale, 2.1 * scale, scale);
  trunk.position.y = 1.05 * scale;
  trunk.rotation.z = lean;
  trunk.castShadow = true;
  g.add(trunk);

  const offsets = [
    [0, 2.35, 0, 1.15],
    [0.55, 1.95, 0.2, 0.72],
    [-0.45, 2.6, -0.25, 0.62],
  ];
  offsets.forEach(([ox, oy, oz, sc], i) => {
    const canopy = new THREE.Mesh(G.canopy, i % 2 ? M.moss : M.mossLight);
    canopy.position.set(ox * scale, oy * scale, oz * scale);
    canopy.scale.set(sc * scale * 1.05, sc * scale * 0.92, sc * scale * 1.05);
    canopy.rotation.set(i * 1.1, i * 2.4, 0);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    g.add(canopy);
  });
  g.position.set(x, top, z);
  return g;
}

function makePillar(x, top, z, h = 4, r = 0.55, broken = true) {
  const g = new THREE.Group();
  const col = new THREE.Mesh(G.box, M.stone);
  col.scale.set(r * 2, h, r * 2);
  col.position.y = h / 2;
  col.castShadow = true;
  col.receiveShadow = true;
  g.add(col);
  const base = new THREE.Mesh(G.box, M.stoneDeep);
  base.scale.set(r * 2.6, 0.35, r * 2.6);
  base.position.y = 0.17;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);
  if (broken) {
    const cap = new THREE.Mesh(G.box, M.stoneShade);
    cap.scale.set(r * 2.15, 0.28, r * 2.15);
    cap.position.set(0.06, h + 0.08, 0);
    cap.rotation.z = 0.05;
    cap.castShadow = true;
    g.add(cap);
  }
  g.position.set(x, top, z);
  return g;
}

function makeArch(x, top, z, yaw = 0, span = 5, h = 4.6) {
  const g = new THREE.Group();
  [[-span / 2, 0], [span / 2, 0.06]].forEach(([ox, tilt]) => {
    const col = new THREE.Mesh(G.box, M.stone);
    col.scale.set(0.78, h, 0.78);
    col.position.set(ox, h / 2, 0);
    col.rotation.z = tilt;
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);
  });
  const lintel = new THREE.Mesh(G.box, M.stoneDeep);
  lintel.scale.set(span + 1.5, 0.7, 1.2);
  lintel.position.set(0, h + 0.2, 0);
  lintel.rotation.z = 0.015;
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  g.add(lintel);

  // a vine hanging from the lintel
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.9, h, 0.2),
    new THREE.Vector3(-0.6, h - 1.2, 0.35),
    new THREE.Vector3(-0.85, h - 2.2, 0.2),
    new THREE.Vector3(-0.5, h - 3.1, 0.4),
  ]);
  const vine = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.045, 4, false), M.mossDeep);
  vine.castShadow = true;
  g.add(vine);

  g.position.set(x, top, z);
  g.rotation.y = yaw;
  return g;
}

/* ------------------------------------------------------------------ build */

export function buildWorld(scene) {
  const root = new THREE.Group();
  scene.add(root);

  const colliders = [];
  const platforms = [];
  const shards = [];
  const enemies = [];
  const checkpoints = [];
  const movers = [];
  const pads = [];

  /* ---------- sky ---------- */
  const skyGeo = new THREE.SphereGeometry(330, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2d5f68) },
      mid: { value: new THREE.Color(0x9ccfc8) },
      low: { value: new THREE.Color(0xe4d8c2) },
      sunDir: { value: new THREE.Vector3(-0.55, 0.32, -0.77).normalize() },
      sunColor: { value: new THREE.Color(0xfff0cf) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; uniform vec3 sunColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 col = mix(low, mid, smoothstep(-0.05, 0.24, h));
        col = mix(col, top, smoothstep(0.18, 0.85, h));
        float sun = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), 26.0);
        col += sunColor * sun * 0.55;
        float band = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), 3.0);
        col += sunColor * band * 0.10;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  root.add(sky);

  scene.fog = new THREE.Fog(0xbcdcd3, 85, 330);

  /* ---------- sun sprite ---------- */
  const sunSprite = new THREE.Sprite(glowMaterial(0xfff2cf, 0.8));
  sunSprite.scale.set(96, 96, 1);
  sunSprite.position.set(-190, 118, -260);
  sunSprite.frustumCulled = false;
  root.add(sunSprite);

  /* ---------- lights ---------- */
  const hemi = new THREE.HemisphereLight(0xd8efe7, 0x6d6350, 0.85);
  root.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe3b8, 2.5);
  sun.position.set(-46, 58, -64);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -38;
  sun.shadow.camera.right = 38;
  sun.shadow.camera.top = 38;
  sun.shadow.camera.bottom = -38;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.035;
  root.add(sun);
  root.add(sun.target);

  const rim = new THREE.DirectionalLight(0x9fe0d6, 0.55);
  rim.position.set(60, 30, 50);
  root.add(rim);

  /* ---------- cloud sea ---------- */
  const seaGeo = new THREE.CircleGeometry(420, 48);
  const seaMat = new THREE.MeshBasicMaterial({ color: 0xd7ebe3, fog: true });
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -26;
  root.add(sea);

  const seaHaze = new THREE.Mesh(
    new THREE.CircleGeometry(340, 40),
    new THREE.MeshBasicMaterial({ color: 0xeaf3ec, transparent: true, opacity: 0.55 })
  );
  seaHaze.rotation.x = -Math.PI / 2;
  seaHaze.position.y = -25.4;
  root.add(seaHaze);

  /* ---------- platform factory ---------- */
  function addPlatform(p) {
    const { x, top, z, w, d, h = 1.4, yaw = 0, kind = 'stone', seed = 1 } = p;
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = yaw;

    const bodyMat = kind === 'island' ? M.stone : M.stoneDeep;
    const body = new THREE.Mesh(G.box, bodyMat);
    body.scale.set(w, h, d);
    body.position.y = top - 0.03 - h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // moss blanket on top
    const cap = new THREE.Mesh(G.box, kind === 'island' ? M.moss : M.mossLight);
    const capH = kind === 'island' ? 0.34 : 0.2;
    cap.scale.set(w + 0.16, capH, d + 0.16);
    cap.position.y = top - capH / 2;
    cap.receiveShadow = true;
    cap.castShadow = true;
    group.add(cap);

    // craggy underside
    if (kind === 'island' || w > 5) {
      const under = new THREE.Mesh(G.cone, M.stoneDeep);
      under.scale.set(w * 0.52, h + w * 0.42, d * 0.52);
      under.rotation.x = Math.PI;
      under.rotation.y = yaw * 2.3;
      under.position.y = top - h - (h + w * 0.42) / 2 + 0.2;
      under.castShadow = true;
      under.receiveShadow = true;
      group.add(under);
    } else {
      const under = new THREE.Mesh(G.cone, M.stoneShade);
      under.scale.set(w * 0.42, h * 1.9, d * 0.42);
      under.rotation.x = Math.PI;
      under.position.y = top - h - (h * 1.9) / 2 + 0.15;
      under.castShadow = true;
      group.add(under);
    }

    if (kind === 'island') {
      addEdgeRocks(group, w, d, top, seed);
      addTufts(group, w, d, top, seed, Math.round(w * 1.35));
    } else if (w >= 3.4 && d >= 3) {
      addEdgeRocks(group, w, d, top, seed);
      addTufts(group, w, d, top, seed, Math.round((w + d) * 0.75));
    }

    root.add(group);

    const collider = {
      center: new THREE.Vector3(x, top - h / 2, z),
      half: new THREE.Vector3(w / 2, h / 2, d / 2),
      yaw,
      top,
      mesh: body,
      moving: null,
    };
    collider.group = group;
    colliders.push(collider);
    platforms.push(collider);
    return collider;
  }

  LEVEL.platforms.forEach(addPlatform);

  /* ---------- moving platform ---------- */
  LEVEL.moving.forEach((m) => {
    const col = addPlatform({ ...m, kind: 'stone', seed: 77 });
    const dir = new THREE.Vector3(m.axis === 'x' ? 1 : 0, m.axis === 'y' ? 1 : 0, m.axis === 'z' ? 1 : 0);
    const mover = {
      ...m,
      col,
      dir,
      gx: m.x,
      gz: m.z,
      base: new THREE.Vector3(m.x, m.top - m.h / 2, m.z),
      prev: new THREE.Vector3(m.x, m.top - m.h / 2, m.z),
      delta: new THREE.Vector3(),
    };
    col.moving = mover;
    // coral rail so it reads as machinery, not scenery
    const rail = new THREE.Mesh(G.box, M.coral);
    rail.scale.set(m.w * 0.92, 0.08, 0.14);
    rail.position.set(0, m.top + 0.02, 0);
    col.mesh.parent.add(rail);
    movers.push(mover);
  });

  /* ---------- bounce pads ---------- */
  LEVEL.pads.forEach((p, i) => {
    const g = new THREE.Group();
    g.position.set(p.x, p.top, p.z);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.09, 14), M.stoneDeep);
    ring.position.y = 0.05;
    ring.castShadow = true;
    ring.receiveShadow = true;
    g.add(ring);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.3, 0.13, 14), M.coral);
    pad.position.y = 0.11;
    pad.castShadow = true;
    pad.receiveShadow = true;
    g.add(pad);
    const glow = new THREE.Sprite(glowMaterial(0xff9f85, 0.5));
    glow.scale.set(4.4, 4.4, 1);
    glow.position.y = 0.3;
    g.add(glow);
    root.add(g);
    pads.push({ group: g, pad, glow, x: p.x, z: p.z, top: p.top + 0.2, radius: 1.5, phase: i * 1.7, cooldown: 0 });
  });

  /* ---------- shards ---------- */
  LEVEL.shards.forEach((s, i) => {
    const g = new THREE.Group();
    g.position.set(s.x, s.top, s.z);
    const core = new THREE.Mesh(G.shard, M.gold);
    core.castShadow = true;
    g.add(core);
    const halo = new THREE.Sprite(glowMaterial(0xffd992, 0.9));
    halo.scale.set(2.6, 2.6, 1);
    g.add(halo);
    const ring = new THREE.Mesh(G.ring, M.gold);
    ring.rotation.x = Math.PI / 2;
    ring.scale.setScalar(0.72);
    g.add(ring);
    root.add(g);
    shards.push({ group: g, core, halo, ring, base: new THREE.Vector3(s.x, s.top, s.z), phase: i * 0.9, collected: false, anim: 0 });
  });

  /* ---------- enemies (drifters) ---------- */
  LEVEL.enemies.forEach((e, i) => {
    const g = new THREE.Group();
    g.position.set(e.x, e.top, e.z);
    const body = new THREE.Mesh(G.rock, M.pine);
    body.scale.set(0.62, 0.7, 0.62);
    body.castShadow = true;
    g.add(body);
    const eye = new THREE.Mesh(G.box, M.coral);
    eye.scale.set(0.5, 0.13, 0.13);
    eye.position.set(0, 0.06, 0.5);
    eye.rotation.z = 0.1;
    g.add(eye);
    const ring = new THREE.Mesh(G.ring, M.coral);
    ring.scale.setScalar(1.28);
    ring.rotation.x = Math.PI / 2.2;
    g.add(ring);
    const halo = new THREE.Sprite(glowMaterial(0xff8a6d, 0.42));
    halo.scale.set(3.2, 3.2, 1);
    g.add(halo);
    root.add(g);
    enemies.push({ group: g, body, ring, base: new THREE.Vector3(e.x, e.top, e.z), axis: e.axis, amp: e.amp, speed: e.speed, phase: i * 2.1 });
  });

  /* ---------- checkpoints ---------- */
  LEVEL.checkpoints.forEach((c, i) => {
    const g = new THREE.Group();
    g.position.set(c.x, c.top, c.z);
    const pedestal = new THREE.Mesh(G.box, M.stoneDeep);
    pedestal.scale.set(1.7, 0.5, 1.7);
    pedestal.position.y = 0.25;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    g.add(pedestal);
    const ring = new THREE.Mesh(G.ring, M.crystalLocked);
    ring.position.y = 1.85;
    ring.scale.setScalar(1.15);
    g.add(ring);
    const halo = new THREE.Sprite(glowMaterial(0x9ed7c6, 0.32));
    halo.scale.set(3.6, 3.6, 1);
    halo.position.y = 1.85;
    g.add(halo);
    root.add(g);
    checkpoints.push({ group: g, ring, halo, pos: new THREE.Vector3(c.x, c.top, c.z), active: false, index: i });
  });

  /* ---------- beacon ---------- */
  const b = LEVEL.beacon;
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(b.x, b.top, b.z);
  const plinth = new THREE.Mesh(G.box, M.stone);
  plinth.scale.set(3.2, 0.7, 3.2);
  plinth.position.y = 0.35;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  beaconGroup.add(plinth);

  const crystal = new THREE.Mesh(G.crystal, M.crystalLocked);
  crystal.scale.set(0.85, 2.1, 0.85);
  crystal.position.y = 2.5;
  crystal.castShadow = true;
  beaconGroup.add(crystal);

  const beaconRing = new THREE.Mesh(G.ring, M.crystalLocked);
  beaconRing.position.y = 2.5;
  beaconRing.scale.setScalar(1.55);
  beaconRing.rotation.x = Math.PI / 3;
  beaconGroup.add(beaconRing);

  const beaconHalo = new THREE.Sprite(glowMaterial(0x9ed7c6, 0.35));
  beaconHalo.scale.set(6.5, 6.5, 1);
  beaconHalo.position.y = 2.6;
  beaconGroup.add(beaconHalo);

  const beaconLight = new THREE.PointLight(0xffd992, 0, 26, 2);
  beaconLight.position.y = 2.6;
  beaconGroup.add(beaconLight);
  root.add(beaconGroup);

  /* ---------- ruins & planting ---------- */
  const deco = new THREE.Group();
  root.add(deco);

  deco.add(makeArch(0, 0, -8.1, 0, 4.4, 4.1));
  LEVEL.arches.forEach(([x, top, z, yaw, span, h]) => deco.add(makeArch(x, top, z, yaw, span, h)));

  // worn path across the starting island
  for (let i = 0; i < 6; i++) {
    const stone = new THREE.Mesh(G.box, i % 2 ? M.stoneDeep : M.stoneShade);
    stone.scale.set(1.7 + (i % 3) * 0.25, 0.06, 1.15);
    stone.position.set(Math.sin(i * 1.7) * 0.55, 0.02, 4.4 - i * 1.55);
    stone.rotation.y = Math.sin(i * 2.4) * 0.22;
    stone.receiveShadow = true;
    deco.add(stone);
  }

  LEVEL.pillars.forEach(([x, top, z, h, r], i) => deco.add(makePillar(x, top, z, h, r, i % 3 !== 0)));
  LEVEL.trees.forEach(([x, top, z, sc], i) => deco.add(makeTree(x, top, z, sc, (i % 3 - 1) * 0.04)));

  // scattered floating debris
  const debrisMat = [M.stoneDeep, M.stoneShade, M.mossDeep];
  for (let i = 0; i < 26; i++) {
    const mesh = new THREE.Mesh(G.rockLow, debrisMat[i % 3]);
    const a = (i / 26) * Math.PI * 2 + 0.4;
    const r = 26 + (i % 7) * 6;
    mesh.position.set(Math.cos(a) * r + 8, -6 + ((i * 37) % 90) * 0.55, Math.sin(a) * r - 16);
    const sc = 0.6 + ((i * 13) % 10) * 0.28;
    mesh.scale.set(sc, sc * 0.8, sc);
    mesh.rotation.set(i, i * 2.1, i * 0.7);
    deco.add(mesh);
  }

  // distant islands
  const farIslands = [
    [-120, 26, -180, 44, 16],
    [140, 8, -220, 60, 20],
    [-190, -4, 40, 52, 18],
    [210, 34, 60, 38, 14],
    [30, 12, -300, 70, 22],
  ];
  farIslands.forEach(([x, y, z, r, h], i) => {
    const g = new THREE.Group();
    const top = new THREE.Mesh(G.cone, M.mossLight);
    top.scale.set(r, h * 0.35, r);
    top.rotation.x = Math.PI;
    top.position.y = y;
    g.add(top);
    const base = new THREE.Mesh(G.cone, M.stoneDeep);
    base.scale.set(r * 0.9, h * 2.4, r * 0.9);
    base.rotation.x = Math.PI;
    base.position.y = y - h * 1.05;
    g.add(base);
    g.position.set(x, 0, z);
    g.rotation.y = i * 1.7;
    root.add(g);
  });

  // clouds
  const clouds = new THREE.Group();
  root.add(clouds);
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 1, flatShading: true, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 22; i++) {
    const c = new THREE.Group();
    const puffs = 3 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(G.rock, cloudMat);
      puff.position.set((p - puffs / 2) * 5.2, ((p * 7) % 3) * 1.1, ((p * 13) % 5) - 2);
      puff.scale.set(4.4 + (p % 3), 2.2 + (p % 2) * 0.8, 3.2 + (p % 2));
      puff.rotation.set(p, p * 2, 0);
      c.add(puff);
    }
    const a = (i / 22) * Math.PI * 2;
    const r = 62 + (i % 4) * 44;
    c.position.set(Math.cos(a) * r + 2, 22 + (i % 8) * 17, Math.sin(a) * r - 46);
    clouds.add(c);
  }

  // birds
  const birds = new THREE.Group();
  root.add(birds);
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x35534d, side: THREE.DoubleSide });
  const birdList = [];
  for (let i = 0; i < 6; i++) {
    const bird = new THREE.Group();
    const wingGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1.1, 0.15, -0.35),
      new THREE.Vector3(1.05, 0, 0.15),
    ]);
    wingGeo.computeVertexNormals();
    const l = new THREE.Mesh(wingGeo, birdMat);
    const rr = new THREE.Mesh(wingGeo, birdMat);
    rr.scale.x = -1;
    bird.add(l, rr);
    bird.position.set(-40 + i * 18, 44 + (i % 4) * 18, -80 - (i % 4) * 22);
    bird.scale.setScalar(1.1 + (i % 2) * 0.4);
    birds.add(bird);
    birdList.push({ obj: bird, l, r: rr, speed: 0.18 + i * 0.02, radius: 16 + i * 3, phase: i * 1.3, cx: -40 + i * 18, cz: -80 - (i % 4) * 22, cy: 28 + (i % 3) * 9 });
  }

  // dust motes
  const moteCount = 460;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 90;
    motePos[i * 3 + 1] = Math.random() * 135;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 90 - 20;
    moteSeed[i] = Math.random() * 10;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xfff1cd,
    size: 0.16,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    map: GLOW_TEX,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  root.add(motes);

  /* ---------- particle bursts ---------- */
  const MAX_P = 160;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(MAX_P * 3);
  const pCol = new Float32Array(MAX_P * 3);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pMat = new THREE.PointsMaterial({
    size: 0.28,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    map: GLOW_TEX,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  root.add(points);
  const particles = [];
  for (let i = 0; i < MAX_P; i++) particles.push({ life: 0, max: 1, v: new THREE.Vector3(), p: new THREE.Vector3() });

  function burst(pos, color = new THREE.Color(0xf2c46b), count = 16, power = 1) {
    const c = new THREE.Color(color);
    let spawn = 0;
    for (let i = 0; i < particles.length && spawn < count; i++) {
      const p = particles[i];
      if (p.life > 0) continue;
      p.life = 0.6 + Math.random() * 0.5;
      p.max = p.life;
      p.p.copy(pos);
      p.v.set((Math.random() - 0.5) * 5, Math.random() * 5 + 1, (Math.random() - 0.5) * 5).multiplyScalar(power);
      pCol[i * 3] = c.r;
      pCol[i * 3 + 1] = c.g;
      pCol[i * 3 + 2] = c.b;
      spawn++;
    }
    pGeo.attributes.color.needsUpdate = true;
  }

  /* ---------- runtime ---------- */
  let elapsed = 0;
  let beaconAwake = false;
  const tmpColor = new THREE.Color();

  function update(dt, t) {
    elapsed = t;

    // movers
    for (const m of movers) {
      const o = Math.sin(t * m.speed + m.phase) * m.amp;
      const nx = m.base.x + (m.dir.x ? o : 0);
      const ny = m.base.y + (m.dir.y ? o : 0);
      const nz = m.base.z + (m.dir.z ? o : 0);
      TMP.set(nx, ny, nz).sub(m.prev);
      m.delta.copy(TMP);
      m.prev.set(nx, ny, nz);
      m.col.center.set(nx, ny, nz);
      m.col.group.position.set(m.gx + (m.dir.x ? o : 0), m.dir.y ? o : 0, m.gz + (m.dir.z ? o : 0));
    }

    // shards
    for (const s of shards) {
      if (s.collected) {
        if (s.anim > 0) {
          s.anim = Math.max(0, s.anim - dt * 2.4);
          const k = 1 + (1 - s.anim) * 1.6;
          s.group.scale.setScalar(k);
          s.group.position.y = s.base.y + (1 - s.anim) * 1.2;
          if (s.anim === 0) s.group.visible = false;
        }
        continue;
      }
      s.group.position.y = s.base.y + Math.sin(t * 1.7 + s.phase) * 0.18;
      s.core.rotation.y = t * 1.1 + s.phase;
      s.core.rotation.x = Math.sin(t * 0.8 + s.phase) * 0.2;
      s.ring.rotation.z = t * 0.8 + s.phase;
      s.halo.material.opacity = 0.62 + Math.sin(t * 2.4 + s.phase) * 0.16;
    }

    // enemies
    for (const e of enemies) {
      const o = Math.sin(t * e.speed + e.phase) * e.amp;
      e.group.position.x = e.base.x + (e.axis === 'x' ? o : 0);
      e.group.position.z = e.base.z + (e.axis === 'z' ? o : 0);
      e.group.position.y = e.base.y + Math.sin(t * 1.3 + e.phase) * 0.28;
      e.body.rotation.y = t * 0.9 + e.phase;
      e.body.rotation.x = Math.sin(t * 1.7 + e.phase) * 0.12;
      e.ring.rotation.z = t * 1.6 + e.phase;
      e.ring.rotation.y = t * 0.8;
    }

    // checkpoints pulse
    for (const c of checkpoints) {
      const pulse = c.active ? 0.75 + Math.sin(t * 3) * 0.12 : 0.3 + Math.sin(t * 1.6 + c.index) * 0.05;
      c.halo.material.opacity = pulse;
      c.ring.rotation.z = t * (c.active ? 2.2 : 0.5);
      c.group.position.y = c.pos.y + (c.active ? Math.sin(t * 1.8) * 0.05 : 0);
    }

    // beacon
    crystal.rotation.y = t * 0.45;
    crystal.position.y = 2.5 + Math.sin(t * 1.1) * 0.12;
    beaconRing.rotation.z = t * (beaconAwake ? 1.4 : 0.3);
    beaconRing.rotation.y = t * 0.5;
    if (beaconAwake) {
      beaconHalo.material.opacity = 0.6 + Math.sin(t * 2.6) * 0.18;
      beaconLight.intensity = 30 + Math.sin(t * 2.6) * 8;
    }

    // pads breathe
    for (const p of pads) {
      const k = 1 + Math.sin(t * 3 + p.phase) * 0.05;
      p.pad.scale.set(k, 1, k);
      p.glow.material.opacity = 0.35 + Math.sin(t * 3 + p.phase) * 0.12;
      if (p.cooldown > 0) p.cooldown -= dt;
    }

    // motes
    const mp = moteGeo.attributes.position;
    for (let i = 0; i < moteCount; i++) {
      let y = mp.array[i * 3 + 1] + dt * (0.25 + (i % 5) * 0.05);
      if (y > 135) y = -4;
      mp.array[i * 3 + 1] = y;
      mp.array[i * 3] += Math.sin(t * 0.4 + i) * dt * 0.12;
    }
    mp.needsUpdate = true;

    // clouds drift
    clouds.rotation.y = t * 0.006;

    // birds
    for (const b of birdList) {
      const a = t * b.speed + b.phase;
      b.obj.position.x = b.cx + Math.cos(a) * b.radius;
      b.obj.position.z = b.cz + Math.sin(a) * b.radius;
      b.obj.position.y = b.cy + Math.sin(t * 0.7 + b.phase) * 1.2;
      b.obj.rotation.y = -a + Math.PI / 2;
      const flap = Math.sin(t * 7 + b.phase) * 0.55;
      b.l.rotation.z = flap;
      b.r.rotation.z = -flap;
    }

    // particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.life <= 0) {
        pPos[i * 3 + 1] = -999;
        continue;
      }
      p.life -= dt;
      p.v.y -= 9 * dt;
      p.p.addScaledVector(p.v, dt);
      pPos[i * 3] = p.p.x;
      pPos[i * 3 + 1] = p.p.y;
      pPos[i * 3 + 2] = p.p.z;
    }
    pGeo.attributes.position.needsUpdate = true;

  }

  function setBeaconAwake(v) {
    beaconAwake = v;
    crystal.material = v ? M.gold : M.crystalLocked;
    beaconRing.material = v ? M.gold : M.crystalLocked;
    beaconHalo.material.color.set(v ? 0xffe0a0 : 0x9ed7c6);
    beaconHalo.material.opacity = v ? 0.8 : 0.35;
    beaconHalo.scale.setScalar(v ? 11 : 6.5);
    beaconLight.intensity = v ? 30 : 0;
  }

  function activateCheckpoint(cp) {
    if (cp.active) return false;
    checkpoints.forEach((c) => {
      c.active = false;
      c.ring.material = M.crystalLocked;
      c.halo.material.color.set(0x9ed7c6);
      c.halo.scale.set(3.6, 3.6, 1);
    });
    cp.active = true;
    cp.ring.material = M.gold;
    cp.halo.material.color.set(0xffd992);
    cp.halo.scale.set(6, 6, 1);
    return true;
  }

  function reset() {
    shards.forEach((s) => {
      s.collected = false;
      s.anim = 0;
      s.group.visible = true;
      s.group.scale.setScalar(1);
      s.group.position.copy(s.base);
    });
    checkpoints.forEach((c) => {
      c.active = false;
      c.ring.material = M.crystalLocked;
      c.halo.material.color.set(0x9ed7c6);
      c.halo.scale.set(3.6, 3.6, 1);
    });
    setBeaconAwake(false);
    pads.forEach((p) => (p.cooldown = 0));
  }

  function followSun(target) {
    sun.position.set(target.x - 46, target.y + 58, target.z - 64);
    sun.target.position.copy(target);
    sun.target.updateMatrixWorld();
  }

  return {
    root,
    colliders,
    platforms,
    movers,
    shards,
    enemies,
    checkpoints,
    pads,
    beacon: { group: beaconGroup, crystal, pos: new THREE.Vector3(b.x, b.top, b.z), ring: beaconRing },
    spawn: LEVEL.spawn.clone(),
    bounds: LEVEL.bounds,
    update,
    burst,
    reset,
    setBeaconAwake,
    activateCheckpoint,
    followSun,
    get time() {
      return elapsed;
    },
  };
}

export const SHARD_TOTAL = LEVEL.shards.length;
export const SHARD_TARGET = 12;
