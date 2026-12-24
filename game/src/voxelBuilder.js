import * as THREE from 'three';

// Shared PBR materials for crisp chunky voxels + HDR emissive accents
export const VOXEL_SOLID_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.48,
  metalness: 0.24
});

export const VOXEL_EMISSIVE_MAT = new THREE.MeshBasicMaterial({
  vertexColors: true,
  toneMapped: false
});

const FACE_DIRS = [
  { dir: [1, 0, 0],  shade: 0.92, corners: [[1,0,1],[1,0,0],[1,1,0],[1,1,1]] },
  { dir: [-1, 0, 0], shade: 0.78, corners: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]] },
  { dir: [0, 1, 0],  shade: 1.08, corners: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]] },
  { dir: [0, -1, 0], shade: 0.55, corners: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] },
  { dir: [0, 0, 1],  shade: 0.96, corners: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]] },
  { dir: [0, 0, -1], shade: 0.72, corners: [[1,0,0],[0,0,0],[0,1,0],[1,1,0]] },
];

/**
 * Builds a single merged BufferGeometry from an array of { x, y, z, color } voxels.
 * Performs hidden-face culling, subtle per-face directional bevel shading, and neighbor AO
 * so every model reads as authentic chunky 3D voxels at 60fps.
 */
export function buildVoxelMesh(voxels, voxelSize = 0.22, opts = {}) {
  const { emissive = false, boost = 1.65, castShadow = !emissive, receiveShadow = !emissive } = opts;
  const occ = new Set();
  for (const v of voxels) occ.add(`${v.x},${v.y},${v.z}`);

  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  const tmpColor = new THREE.Color();
  let vertCount = 0;

  for (const v of voxels) {
    tmpColor.set(v.color);
    // Slight deterministic per-voxel micro-variation for rich tactile look
    const hash = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) * 43758.5453;
    const jitter = 0.95 + (hash - Math.floor(hash)) * 0.10;

    for (const face of FACE_DIRS) {
      const nx = v.x + face.dir[0];
      const ny = v.y + face.dir[1];
      const nz = v.z + face.dir[2];
      if (occ.has(`${nx},${ny},${nz}`)) continue;

      // Subtle neighbor AO check on top/side faces
      let ao = 1.0;
      if (!emissive) {
        if (face.dir[1] === 1) {
          let n = 0;
          if (occ.has(`${v.x+1},${v.y+1},${v.z}`)) n++;
          if (occ.has(`${v.x-1},${v.y+1},${v.z}`)) n++;
          if (occ.has(`${v.x},${v.y+1},${v.z+1}`)) n++;
          if (occ.has(`${v.x},${v.y+1},${v.z-1}`)) n++;
          ao = 1.0 - n * 0.08;
        }
      }

      const mul = emissive ? boost : face.shade * jitter * ao;
      const r = tmpColor.r * mul;
      const g = tmpColor.g * mul;
      const b = tmpColor.b * mul;

      for (const c of face.corners) {
        positions.push(
          (v.x + c[0] - 0.5) * voxelSize,
          (v.y + c[1]) * voxelSize,
          (v.z + c[2] - 0.5) * voxelSize
        );
        normals.push(face.dir[0], face.dir[1], face.dir[2]);
        colors.push(r, g, b);
      }

      indices.push(vertCount, vertCount + 1, vertCount + 2, vertCount, vertCount + 2, vertCount + 3);
      vertCount += 4;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);

  const mesh = new THREE.Mesh(geom, emissive ? VOXEL_EMISSIVE_MAT : VOXEL_SOLID_MAT);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

function boxVoxels(arr, x0, x1, y0, y1, z0, z1, color) {
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        arr.push({ x, y, z, color });
      }
    }
  }
}

// ---------- HERO: Electric Cyan Armored Voxel Trooper (Image 1) ----------
export function createHeroModel() {
  const root = new THREE.Group();
  const vs = 0.22;

  const torso = [];
  const torsoEm = [];
  // Torso armor
  boxVoxels(torso, -2, 2, 3, 6, -1, 1, 0x0088cc);
  boxVoxels(torso, -2, 2, 4, 6, 1, 1, 0x00b8ff);
  // Shoulder pads
  boxVoxels(torso, -3, -3, 5, 6, -1, 1, 0x00d8ff);
  boxVoxels(torso, 3, 3, 5, 6, -1, 1, 0x00d8ff);
  // Backpack thruster
  boxVoxels(torso, -1, 1, 4, 6, -2, -2, 0x1a2638);
  torsoEm.push({ x: -1, y: 4, z: -2, color: 0x00f0ff }, { x: 1, y: 4, z: -2, color: 0x00f0ff });
  // Head + Helmet
  boxVoxels(torso, -1, 1, 7, 9, -1, 1, 0x00aaff);
  boxVoxels(torso, -1, 1, 9, 9, -1, 1, 0x22ddff);
  // Glowing Cyan Visor
  boxVoxels(torsoEm, -1, 1, 8, 8, 2, 2, 0x44ffff);

  const bodyGroup = new THREE.Group();
  bodyGroup.add(buildVoxelMesh(torso, vs));
  bodyGroup.add(buildVoxelMesh(torsoEm, vs, { emissive: true, boost: 1.85 }));
  root.add(bodyGroup);

  // Legs (articulated for punchy run cycle)
  const leftLegVox = [];
  boxVoxels(leftLegVox, -2, -1, 0, 2, -1, 1, 0x16263a);
  boxVoxels(leftLegVox, -2, -1, 0, 0, -1, 1, 0x0099dd);
  const leftLeg = buildVoxelMesh(leftLegVox, vs);
  root.add(leftLeg);

  const rightLegVox = [];
  boxVoxels(rightLegVox, 1, 2, 0, 2, -1, 1, 0x16263a);
  boxVoxels(rightLegVox, 1, 2, 0, 0, -1, 1, 0x0099dd);
  const rightLeg = buildVoxelMesh(rightLegVox, vs);
  root.add(rightLeg);

  // Chunky Voxel Plasma Minigun
  const gunGroup = new THREE.Group();
  const gunVox = [];
  const gunEm = [];
  boxVoxels(gunVox, 2, 3, 4, 5, 1, 5, 0x2a3444);
  boxVoxels(gunVox, 2, 3, 4, 5, 5, 6, 0x56647a);
  gunEm.push({ x: 2, y: 5, z: 6, color: 0x00f5ff }, { x: 3, y: 5, z: 6, color: 0x00f5ff });
  gunGroup.add(buildVoxelMesh(gunVox, vs));
  gunGroup.add(buildVoxelMesh(gunEm, vs, { emissive: true, boost: 2.0 }));
  root.add(gunGroup);

  const muzzlePos = new THREE.Vector3(2.5 * vs, 4.8 * vs, 7.2 * vs);
  return { root, bodyGroup, leftLeg, rightLeg, gunGroup, muzzlePos };
}

// ---------- ENEMY 1: Green-Mohawk Mutant Swarmer (Image 1) ----------
let cachedMutantGeom = null;
let cachedMutantEmGeom = null;
export function createMutantModel() {
  const vs = 0.21;
  if (!cachedMutantGeom) {
    const solid = [];
    const em = [];
    // Boots & legs
    boxVoxels(solid, -2, -1, 0, 2, -1, 1, 0x2c2a24);
    boxVoxels(solid, 1, 2, 0, 2, -1, 1, 0x2c2a24);
    // Olive tactical vest torso
    boxVoxels(solid, -2, 2, 3, 6, -1, 1, 0x4c5830);
    boxVoxels(solid, -1, 1, 4, 5, 1, 1, 0x6c6640);
    // Arms reaching forward
    boxVoxels(solid, -3, -3, 4, 6, 0, 2, 0x8e7250);
    boxVoxels(solid, 3, 3, 4, 6, 0, 2, 0x8e7250);
    // Head
    boxVoxels(solid, -1, 1, 7, 8, -1, 1, 0x9c805c);
    // Iconic Bright Neon Green Mohawk (Image 1!)
    boxVoxels(solid, 0, 0, 9, 10, -1, 2, 0x38dd18);
    boxVoxels(em, 0, 0, 10, 10, -1, 1, 0x66ff33);
    // Angry eyes
    em.push({ x: -1, y: 8, z: 2, color: 0xffee44 }, { x: 1, y: 8, z: 2, color: 0xffee44 });
    cachedMutantGeom = buildVoxelMesh(solid, vs).geometry;
    cachedMutantEmGeom = buildVoxelMesh(em, vs, { emissive: true, boost: 1.55 }).geometry;
  }
  const root = new THREE.Group();
  const m1 = new THREE.Mesh(cachedMutantGeom, VOXEL_SOLID_MAT);
  m1.castShadow = true; m1.receiveShadow = true;
  const m2 = new THREE.Mesh(cachedMutantEmGeom, VOXEL_EMISSIVE_MAT);
  root.add(m1, m2);
  return { root, solidMesh: m1 };
}

// ---------- ENEMY 2: Red Armored Bruiser Heavy (Image 1) ----------
let cachedBruiserGeom = null;
let cachedBruiserEmGeom = null;
export function createBruiserModel() {
  const vs = 0.25;
  if (!cachedBruiserGeom) {
    const solid = [];
    const em = [];
    boxVoxels(solid, -2, -1, 0, 2, -1, 1, 0x261a1e);
    boxVoxels(solid, 1, 2, 0, 2, -1, 1, 0x261a1e);
    boxVoxels(solid, -3, 3, 3, 7, -2, 2, 0xb81822);
    boxVoxels(solid, -2, 2, 4, 6, 2, 2, 0x282c36);
    // Heavy shoulder armor
    boxVoxels(solid, -4, -3, 5, 7, -1, 1, 0xe82430);
    boxVoxels(solid, 3, 4, 5, 7, -1, 1, 0xe82430);
    // Arms + heavy blaster
    boxVoxels(solid, -4, -3, 3, 5, 1, 3, 0x9c1620);
    boxVoxels(solid, 3, 4, 3, 5, 1, 4, 0x3a404c);
    // Helmet
    boxVoxels(solid, -1, 1, 8, 9, -1, 1, 0xd8202a);
    boxVoxels(em, -1, 1, 8, 8, 2, 2, 0xff8822);
    cachedBruiserGeom = buildVoxelMesh(solid, vs).geometry;
    cachedBruiserEmGeom = buildVoxelMesh(em, vs, { emissive: true, boost: 1.8 }).geometry;
  }
  const root = new THREE.Group();
  const m1 = new THREE.Mesh(cachedBruiserGeom, VOXEL_SOLID_MAT);
  m1.castShadow = true; m1.receiveShadow = true;
  const m2 = new THREE.Mesh(cachedBruiserEmGeom, VOXEL_EMISSIVE_MAT);
  root.add(m1, m2);
  return { root, solidMesh: m1 };
}

// ---------- ENEMY 3: Yellow Buzzsaw Hover-Drone (Image 1) ----------
let cachedDroneBodyGeom = null;
let cachedDroneEmGeom = null;
let cachedBladeGeom = null;
export function createSawDroneModel() {
  const vs = 0.20;
  if (!cachedDroneBodyGeom) {
    const solid = [];
    const em = [];
    boxVoxels(solid, -2, 2, 2, 5, -2, 2, 0xffcc00);
    boxVoxels(solid, -1, 1, 5, 6, -1, 1, 0x323844);
    boxVoxels(solid, -3, 3, 3, 4, -1, 1, 0xcc9600);
    em.push(
      { x: 0, y: 4, z: 3, color: 0xff3322 },
      { x: -1, y: 4, z: 3, color: 0xff6600 },
      { x: 1, y: 4, z: 3, color: 0xff6600 }
    );
    cachedDroneBodyGeom = buildVoxelMesh(solid, vs).geometry;
    cachedDroneEmGeom = buildVoxelMesh(em, vs, { emissive: true, boost: 1.85 }).geometry;

    const blade = [];
    boxVoxels(blade, -2, 2, 0, 0, -1, 1, 0xd8e2ee);
    boxVoxels(blade, -1, 1, 0, 0, -2, 2, 0x9aa6b8);
    cachedBladeGeom = buildVoxelMesh(blade, vs).geometry;
  }
  const root = new THREE.Group();
  const body = new THREE.Mesh(cachedDroneBodyGeom, VOXEL_SOLID_MAT);
  body.castShadow = true;
  const emMesh = new THREE.Mesh(cachedDroneEmGeom, VOXEL_EMISSIVE_MAT);
  const leftBlade = new THREE.Mesh(cachedBladeGeom, VOXEL_SOLID_MAT);
  leftBlade.position.set(-0.78, 0.7, 0.15);
  const rightBlade = new THREE.Mesh(cachedBladeGeom, VOXEL_SOLID_MAT);
  rightBlade.position.set(0.78, 0.7, 0.15);
  root.add(body, emMesh, leftBlade, rightBlade);
  return { root, solidMesh: body, leftBlade, rightBlade };
}

// ---------- ENEMY 4: Magenta Laser Trooper ----------
let cachedLaserGeom = null;
let cachedLaserEmGeom = null;
export function createLaserTrooperModel() {
  const vs = 0.22;
  if (!cachedLaserGeom) {
    const solid = [];
    const em = [];
    boxVoxels(solid, -2, -1, 0, 2, -1, 1, 0x1e202c);
    boxVoxels(solid, 1, 2, 0, 2, -1, 1, 0x1e202c);
    boxVoxels(solid, -2, 2, 3, 6, -1, 1, 0x2c283c);
    boxVoxels(solid, -3, -3, 5, 6, -1, 1, 0xaa167a);
    boxVoxels(solid, 3, 3, 5, 6, -1, 1, 0xaa167a);
    boxVoxels(solid, -1, 1, 7, 9, -1, 1, 0x242634);
    boxVoxels(solid, 2, 2, 4, 5, 1, 5, 0x3b3f52);
    boxVoxels(em, -1, 1, 8, 8, 2, 2, 0xff22cc);
    em.push({ x: 2, y: 5, z: 6, color: 0xff33dd });
    cachedLaserGeom = buildVoxelMesh(solid, vs).geometry;
    cachedLaserEmGeom = buildVoxelMesh(em, vs, { emissive: true, boost: 1.9 }).geometry;
  }
  const root = new THREE.Group();
  const m1 = new THREE.Mesh(cachedLaserGeom, VOXEL_SOLID_MAT);
  m1.castShadow = true; m1.receiveShadow = true;
  const m2 = new THREE.Mesh(cachedLaserEmGeom, VOXEL_EMISSIVE_MAT);
  root.add(m1, m2);
  return { root, solidMesh: m1 };
}

// ---------- BOSS: MUTOID OVERLORD MK-IV (Giant CRT Voxel Mech) ----------
export function createBossModel() {
  const root = new THREE.Group();
  const vs = 0.34;
  const solid = [];
  const em = [];

  // Heavy mech legs
  boxVoxels(solid, -5, -2, 0, 4, -2, 2, 0x2c3240);
  boxVoxels(solid, 2, 5, 0, 4, -2, 2, 0x2c3240);
  boxVoxels(solid, -5, -2, 0, 1, -2, 3, 0x4b5366);
  boxVoxels(solid, 2, 5, 0, 1, -2, 3, 0x4b5366);

  // Armored chest chassis
  boxVoxels(solid, -5, 5, 5, 11, -3, 3, 0x363d4e);
  boxVoxels(solid, -4, 4, 6, 10, 3, 4, 0x8e1828);
  // Crimson shoulder pauldrons
  boxVoxels(solid, -7, -5, 9, 12, -3, 3, 0xd81e30);
  boxVoxels(solid, 5, 7, 9, 12, -3, 3, 0xd81e30);
  // Hazard yellow trim on waist
  for (let x = -4; x <= 4; x++) {
    solid.push({ x, y: 5, z: 4, color: x % 2 === 0 ? 0xffcc00 : 0x181a22 });
  }
  // Glowing reactor core on chest
  boxVoxels(em, -1, 1, 7, 9, 5, 5, 0xff22bb);

  // Giant CRT TV Head
  boxVoxels(solid, -4, 4, 12, 17, -3, 3, 0x464e60);
  boxVoxels(solid, -3, 3, 13, 16, 3, 3, 0x111520);
  // TV Antennas
  boxVoxels(solid, -3, -3, 18, 20, 0, 0, 0x8894aa);
  boxVoxels(solid, 3, 3, 18, 20, 0, 0, 0x8894aa);
  em.push({ x: -3, y: 21, z: 0, color: 0xff22bb }, { x: 3, y: 21, z: 0, color: 0x00f0ff });

  // Glowing CRT Screen Face (angry pixel eyes + jagged mouth)
  boxVoxels(em, -2, -1, 15, 15, 4, 4, 0x00f5ff);
  boxVoxels(em, 1, 2, 15, 15, 4, 4, 0x00f5ff);
  boxVoxels(em, -2, 2, 13, 13, 4, 4, 0xffaa00);

  const bodyMesh = buildVoxelMesh(solid, vs);
  const emMesh = buildVoxelMesh(em, vs, { emissive: true, boost: 1.9 });
  root.add(bodyMesh, emMesh);

  // Dual Cannon Arms
  const makeArm = (side) => {
    const g = new THREE.Group();
    const aVox = [];
    const aEm = [];
    boxVoxels(aVox, -1, 1, -2, 1, 0, 6, 0x3b4354);
    boxVoxels(aVox, -1, 1, -1, 1, 6, 8, 0xb81a28);
    boxVoxels(aEm, -1, 1, 0, 0, 9, 9, 0xff33cc);
    g.add(buildVoxelMesh(aVox, vs));
    g.add(buildVoxelMesh(aEm, vs, { emissive: true, boost: 2.0 }));
    g.position.set(side * 6.8 * vs, 8.8 * vs, 0.5 * vs);
    return g;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  root.add(leftArm, rightArm);

  return { root, solidMesh: bodyMesh, leftArm, rightArm };
}

// ---------- PROPS & PICKUPS ----------
let cachedCrateGeom = null;
export function createCoverCrateMesh() {
  if (!cachedCrateGeom) {
    const vox = [];
    for (let x = -2; x <= 2; x++) {
      for (let y = 0; y <= 4; y++) {
        for (let z = -2; z <= 2; z++) {
          const edge = Math.abs(x) === 2 || Math.abs(z) === 2 || y === 0 || y === 4;
          const col = edge ? 0x4a5366 : 0x677288;
          vox.push({ x, y, z, color: col });
        }
      }
    }
    cachedCrateGeom = buildVoxelMesh(vox, 0.42).geometry;
  }
  const m = new THREE.Mesh(cachedCrateGeom, VOXEL_SOLID_MAT);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

let cachedBarrelGeom = null;
let cachedBarrelEmGeom = null;
export function createExplosiveBarrelMesh() {
  if (!cachedBarrelGeom) {
    const vox = [];
    const em = [];
    for (let x = -1; x <= 1; x++) {
      for (let y = 0; y <= 4; y++) {
        for (let z = -1; z <= 1; z++) {
          const isBand = y === 2;
          vox.push({ x, y, z, color: isBand ? 0xffcc00 : 0xd82028 });
        }
      }
    }
    em.push({ x: 0, y: 5, z: 0, color: 0xff6600 });
    cachedBarrelGeom = buildVoxelMesh(vox, 0.36).geometry;
    cachedBarrelEmGeom = buildVoxelMesh(em, 0.36, { emissive: true, boost: 2.0 }).geometry;
  }
  const g = new THREE.Group();
  const m1 = new THREE.Mesh(cachedBarrelGeom, VOXEL_SOLID_MAT);
  m1.castShadow = true; m1.receiveShadow = true;
  const m2 = new THREE.Mesh(cachedBarrelEmGeom, VOXEL_EMISSIVE_MAT);
  g.add(m1, m2);
  return g;
}

export function createPickupMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'cash' || kind === 'prize') {
    const vox = [];
    const col1 = kind === 'prize' ? 0xffee33 : 0xffbb00;
    const col2 = kind === 'prize' ? 0xff9900 : 0xd48800;
    boxVoxels(vox, -1, 1, 0, 1, -1, 1, col1);
    boxVoxels(vox, -1, 0, 2, 2, -1, 0, col2);
    g.add(buildVoxelMesh(vox, 0.24, { emissive: false }));
    const glow = buildVoxelMesh([{ x: 0, y: 2, z: 0, color: 0xffe855 }], 0.24, { emissive: true, boost: 1.7 });
    g.add(glow);
  } else if (kind === 'medkit') {
    const vox = [];
    const em = [];
    boxVoxels(vox, -1, 1, 0, 2, -1, 1, 0xeef6ff);
    em.push({ x: 0, y: 3, z: 0, color: 0x22ff88 }, { x: -1, y: 3, z: 0, color: 0x22ff88 }, { x: 1, y: 3, z: 0, color: 0x22ff88 });
    g.add(buildVoxelMesh(vox, 0.26));
    g.add(buildVoxelMesh(em, 0.26, { emissive: true, boost: 1.8 }));
  } else {
    // Glowing Holographic Cube (exactly like the floating cyan/magenta cubes in Image 1!)
    const col = kind === 'overdrive' ? 0x00f5ff : 0xff22cc;
    const box = new THREE.BoxGeometry(0.85, 0.85, 0.85);
    const wire = new THREE.EdgesGeometry(box);
    const line = new THREE.LineSegments(
      wire,
      new THREE.LineBasicMaterial({ color: col, toneMapped: false })
    );
    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.55, 0.55),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, toneMapped: false })
    );
    g.add(line, inner);
    g.position.y = 0.7;
  }
  return g;
}
