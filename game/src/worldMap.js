import * as THREE from 'three';
import { createCoverCrateMesh, createExplosiveBarrelMesh } from './voxelBuilder.js';

export const ROOM_PITCH_X = 46;
export const ROOM_PITCH_Z = 38;
export const DOOR_HALF_W = 3.4;

export const ROOM_DEFS = [
  {
    id: 'central',
    name: 'CENTRAL COLISEUM',
    gx: 0, gz: 0, hw: 17, hd: 13,
    neighbors: { N: 'north_hall', W: 'west_foundry', E: 'east_laser' },
    waves: 2,
    theme: 'coliseum',
    crates: [[-9, -6], [9, -6], [-9, 6], [9, 6]],
    barrels: [[-5, 0], [5, 0]],
    pads: []
  },
  {
    id: 'west_foundry',
    name: 'WEST FOUNDRY',
    gx: -1, gz: 0, hw: 17, hd: 13,
    neighbors: { E: 'central', N: 'armory_wing' },
    waves: 2,
    theme: 'foundry',
    crates: [[-8, -5], [8, -5], [-8, 5], [8, 5], [0, 0]],
    barrels: [[-4, -3], [4, 3], [-4, 3], [4, -3]],
    pads: []
  },
  {
    id: 'east_laser',
    name: 'EAST LASER CORRIDOR',
    gx: 1, gz: 0, hw: 17, hd: 13,
    neighbors: { W: 'central', N: 'prize_vault' },
    waves: 2,
    theme: 'laser',
    crates: [[-7, 0], [7, 0]],
    barrels: [[0, -6], [0, 6]],
    pads: [
      { x: 0, z: -2.6, dirX: 1, dirZ: 0, w: 12, d: 2.2 },
      { x: 0, z: 2.6, dirX: -1, dirZ: 0, w: 12, d: 2.2 }
    ]
  },
  {
    id: 'north_hall',
    name: 'NORTH SPEED-LANE HALL',
    gx: 0, gz: -1, hw: 17, hd: 13,
    neighbors: { S: 'central', W: 'armory_wing', E: 'prize_vault', N: 'boss_stage' },
    waves: 2,
    theme: 'speed',
    crates: [[-10, -5], [10, -5], [-10, 5], [10, 5]],
    barrels: [[-6, 0], [6, 0]],
    pads: [
      { x: -3.2, z: 0, dirX: 0, dirZ: -1, w: 2.4, d: 12 },
      { x: 3.2, z: 0, dirX: 0, dirZ: 1, w: 2.4, d: 12 }
    ]
  },
  {
    id: 'armory_wing',
    name: 'NW ARMORY WING',
    gx: -1, gz: -1, hw: 17, hd: 13,
    neighbors: { S: 'west_foundry', E: 'north_hall' },
    waves: 2,
    theme: 'armory',
    crates: [[-6, -6], [6, -6], [-6, 6], [6, 6]],
    barrels: [[0, -4], [0, 4], [-9, 0], [9, 0]],
    pads: []
  },
  {
    id: 'prize_vault',
    name: 'NE GOLDEN PRIZE VAULT',
    gx: 1, gz: -1, hw: 17, hd: 13,
    neighbors: { S: 'east_laser', W: 'north_hall' },
    waves: 1,
    theme: 'vault',
    crates: [[-8, -5], [8, -5], [-8, 5], [8, 5]],
    barrels: [[0, 0]],
    pads: []
  },
  {
    id: 'boss_stage',
    name: 'GRAND BOSS STAGE',
    gx: 0, gz: -2, hw: 20, hd: 15,
    neighbors: { S: 'north_hall' },
    waves: 1,
    theme: 'boss',
    isBoss: true,
    crates: [[-11, -6], [11, -6], [-11, 6], [11, 6]],
    barrels: [[-12, 0], [12, 0], [0, 9]],
    pads: [
      { x: -7, z: 0, dirX: 0, dirZ: -1, w: 2.2, d: 9 },
      { x: 7, z: 0, dirX: 0, dirZ: 1, w: 2.2, d: 9 }
    ]
  }
];

function createStudioFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  // Dark slate metallic studio tiles (Image 1)
  ctx.fillStyle = '#1e232c';
  ctx.fillRect(0, 0, 512, 512);
  const step = 128;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const alt = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = alt ? '#2a303e' : '#222834';
      ctx.fillRect(x + 3, y + 3, step - 6, step - 6);
      // Inner recessed border
      ctx.strokeStyle = '#3a4356';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 7, y + 7, step - 14, step - 14);
      // Subtle rivets
      ctx.fillStyle = '#384052';
      ctx.fillRect(x + 12, y + 12, 4, 4);
      ctx.fillRect(x + step - 16, y + 12, 4, 4);
      ctx.fillRect(x + 12, y + step - 16, 4, 4);
      ctx.fillRect(x + step - 16, y + step - 16, 4, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createHazardWallTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  // Dark voxel stone top/bottom + checkered hazard yellow/black middle band (Image 1!)
  ctx.fillStyle = '#242934';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle voxel mortar grid
  ctx.strokeStyle = '#151820';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  // Checkered hazard band in center (rows 96..160)
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      const yellow = (row + col) % 2 === 0;
      ctx.fillStyle = yellow ? '#eab812' : '#151820';
      ctx.fillRect(col * 32 + 2, 96 + row * 32 + 2, 28, 28);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSpeedPadTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#101822';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 10;
  for (let y = 32; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(18, y + 26);
    ctx.lineTo(64, y - 10);
    ctx.lineTo(110, y + 26);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffdd00';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 248);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function hdrMat(hex, boost = 1.8) {
  const col = new THREE.Color(hex).multiplyScalar(boost);
  return new THREE.MeshBasicMaterial({ color: col, toneMapped: false });
}

export class WorldMap {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.rooms = new Map();
    this.props = [];       // destructible crates & explosive barrels
    this.barriers = [];    // glowing door energy walls
    this.speedPads = [];
    this.spawnGates = [];
    this.corridors = [];   // walkable corridor rectangles

    this.floorTex = createStudioFloorTexture();
    this.wallTex = createHazardWallTexture();
    this.padTex = createSpeedPadTexture();

    this.cyanMat = hdrMat(0x00e8ff, 1.85);
    this.magentaMat = hdrMat(0xff22bb, 1.85);
    this.amberMat = hdrMat(0xff8c11, 1.9);
    this.goldMat = hdrMat(0xffdd22, 1.7);
    this.wallDarkMat = new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.65, metalness: 0.25 });
    this.wallCapMat = new THREE.MeshStandardMaterial({ color: 0x353c4c, roughness: 0.55, metalness: 0.3 });

    this._buildAllRooms();
  }

  _buildAllRooms() {
    const builtCorridors = new Set();

    for (const def of ROOM_DEFS) {
      const cx = def.gx * ROOM_PITCH_X;
      const cz = def.gz * ROOM_PITCH_Z;
      const room = {
        ...def,
        cx, cz,
        discovered: def.id === 'central',
        cleared: false,
        active: false,
        currentWave: 0,
        gates: [],
        doorBarriers: []
      };
      this.rooms.set(def.id, room);

      // Floor
      const floorTex = this.floorTex.clone();
      floorTex.needsUpdate = true;
      floorTex.repeat.set(def.hw * 0.32, def.hd * 0.32);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.48,
        metalness: 0.38
      });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(def.hw * 2, def.hd * 2), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, 0, cz);
      floor.receiveShadow = true;
      this.group.add(floor);

      // Perimeter Stepped Voxel Walls + Neon Strips + Spawn/Door Portals
      this._buildRoomWalls(room);

      // Speed pads
      for (const p of def.pads) {
        const padMat = new THREE.MeshBasicMaterial({ map: this.padTex, transparent: true, opacity: 0.92, toneMapped: false });
        const padMesh = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d), padMat);
        padMesh.rotation.x = -Math.PI / 2;
        if (p.dirX !== 0) {
          padMesh.rotation.z = p.dirX > 0 ? -Math.PI / 2 : Math.PI / 2;
        } else if (p.dirZ > 0) {
          padMesh.rotation.z = Math.PI;
        }
        padMesh.position.set(cx + p.x, 0.03, cz + p.z);
        this.group.add(padMesh);
        this.speedPads.push({
          x: cx + p.x, z: cz + p.z,
          hw: p.w * 0.5, hd: p.d * 0.5,
          dirX: p.dirX, dirZ: p.dirZ
        });
      }

      // Interactive props: destructible crates & explosive barrels
      for (const [ox, oz] of def.crates) {
        const mesh = createCoverCrateMesh();
        mesh.position.set(cx + ox, 0, cz + oz);
        this.group.add(mesh);
        this.props.push({
          type: 'crate',
          roomId: def.id,
          x: cx + ox, z: cz + oz,
          radius: 1.15,
          hp: 65, maxHp: 65,
          alive: true,
          mesh
        });
      }
      for (const [ox, oz] of def.barrels) {
        const mesh = createExplosiveBarrelMesh();
        mesh.position.set(cx + ox, 0, cz + oz);
        this.group.add(mesh);
        this.props.push({
          type: 'barrel',
          roomId: def.id,
          x: cx + ox, z: cz + oz,
          radius: 0.78,
          hp: 24, maxHp: 24,
          alive: true,
          mesh
        });
      }

      // Corridors to neighbor rooms (deduplicated)
      for (const [dir, targetId] of Object.entries(def.neighbors)) {
        const key = [def.id, targetId].sort().join('--');
        if (builtCorridors.has(key)) continue;
        builtCorridors.add(key);
        const targetDef = ROOM_DEFS.find(r => r.id === targetId);
        if (!targetDef) continue;
        this._buildCorridor(def, targetDef, dir);
      }
    }
  }

  _buildRoomWalls(room) {
    const { cx, cz, hw, hd, neighbors, isBoss } = room;
    const wallH = 3.2;
    const wallT = 2.0;

    const makeWallSeg = (x, z, w, d, neonMat, neonFace) => {
      const wTex = this.wallTex.clone();
      wTex.needsUpdate = true;
      wTex.repeat.set(Math.max(1, Math.round(Math.max(w, d) / 3.5)), 1);
      const sideMat = new THREE.MeshStandardMaterial({ map: wTex, roughness: 0.58, metalness: 0.25 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), [
        sideMat, sideMat, this.wallCapMat, this.wallDarkMat, sideMat, sideMat
      ]);
      mesh.position.set(x, wallH / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      // Stepped upper voxel parapet rim for chunky silhouette
      const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.55, d + 0.2), this.wallDarkMat);
      rim.position.set(x, wallH + 0.27, z);
      this.group.add(rim);

      // Glowing dual neon strips (top & bottom of inner wall face, matching Image 1!)
      const stripLen = (neonFace === 'N' || neonFace === 'S') ? w - 0.6 : d - 0.6;
      if (stripLen > 1.2) {
        const geom = (neonFace === 'N' || neonFace === 'S')
          ? new THREE.BoxGeometry(stripLen, 0.16, 0.16)
          : new THREE.BoxGeometry(0.16, 0.16, stripLen);
        for (const sy of [0.22, wallH - 0.25]) {
          const strip = new THREE.Mesh(geom, neonMat);
          let sx = x, sz = z;
          if (neonFace === 'N') sz = z + d / 2 + 0.06;
          if (neonFace === 'S') sz = z - d / 2 - 0.06;
          if (neonFace === 'W') sx = x + w / 2 + 0.06;
          if (neonFace === 'E') sx = x - w / 2 - 0.06;
          strip.position.set(sx, sy, sz);
          this.group.add(strip);
        }
      }
    };

    const makePortalFrame = (dir, x, z, isDoor, mat) => {
      const g = new THREE.Group();
      const rotY = (dir === 'W' || dir === 'E') ? Math.PI / 2 : 0;
      g.position.set(x, 0, z);
      g.rotation.y = rotY;

      // Chunky voxel buttress pillars flanking the portal
      const pillarGeom = new THREE.BoxGeometry(1.5, 4.1, 2.5);
      const pL = new THREE.Mesh(pillarGeom, this.wallCapMat);
      pL.position.set(-DOOR_HALF_W - 0.6, 2.05, 0);
      pL.castShadow = true;
      const pR = new THREE.Mesh(pillarGeom, this.wallCapMat);
      pR.position.set(DOOR_HALF_W + 0.6, 2.05, 0);
      pR.castShadow = true;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(DOOR_HALF_W * 2 + 2.6, 0.95, 2.5), this.wallDarkMat);
      lintel.position.set(0, 3.85, 0);
      g.add(pL, pR, lintel);

      // Glowing neon portal ring (amber N/S, cyan W, magenta E — exact Image 1!)
      const frameT = 0.24;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(DOOR_HALF_W * 2 - 0.4, frameT, frameT), mat);
      topBar.position.set(0, 3.25, 0);
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(frameT, 3.2, frameT), mat);
      leftBar.position.set(-DOOR_HALF_W + 0.2, 1.65, 0);
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(frameT, 3.2, frameT), mat);
      rightBar.position.set(DOOR_HALF_W - 0.2, 1.65, 0);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(DOOR_HALF_W * 2 - 0.4, 0.14, 0.35), mat);
      botBar.position.set(0, 0.08, 0);
      g.add(topBar, leftBar, rightBar, botBar);

      if (isDoor) {
        // Retractable glowing energy barrier when room is locked in combat
        const barMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(0xff4422).multiplyScalar(1.4),
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          toneMapped: false
        });
        const barrier = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_HALF_W * 2 - 0.5, 3.1), barMat);
        barrier.position.set(0, 1.6, 0);
        g.add(barrier);
        const bObj = { mesh: barrier, roomId: room.id, dir, locked: false };
        room.doorBarriers.push(bObj);
        this.barriers.push(bObj);
      } else {
        // Solid spawn gate recess behind the glowing frame
        const back = new THREE.Mesh(new THREE.BoxGeometry(DOOR_HALF_W * 2, 3.3, 0.6), this.wallDarkMat);
        back.position.set(0, 1.65, dir === 'N' || dir === 'W' ? -0.9 : 0.9);
        g.add(back);
      }

      this.group.add(g);

      // Register spawn point just inside the gate
      let sx = x, sz = z;
      if (dir === 'N') sz += 2.2;
      if (dir === 'S') sz -= 2.2;
      if (dir === 'W') sx += 2.2;
      if (dir === 'E') sx -= 2.2;
      const gateObj = { x: sx, z: sz, dir, roomId: room.id, frameMat: mat };
      room.gates.push(gateObj);
      this.spawnGates.push(gateObj);
    };

    // North wall (split left=cyan, right=magenta like Image 1!)
    const segW = hw - DOOR_HALF_W;
    makeWallSeg(cx - hw + segW / 2, cz - hd - wallT / 2, segW, wallT, isBoss ? this.magentaMat : this.cyanMat, 'N');
    makeWallSeg(cx + hw - segW / 2, cz - hd - wallT / 2, segW, wallT, this.magentaMat, 'N');
    makePortalFrame('N', cx, cz - hd - wallT / 2, Boolean(neighbors.N), this.amberMat);

    // South wall
    makeWallSeg(cx - hw + segW / 2, cz + hd + wallT / 2, segW, wallT, this.cyanMat, 'S');
    makeWallSeg(cx + hw - segW / 2, cz + hd + wallT / 2, segW, wallT, this.magentaMat, 'S');
    makePortalFrame('S', cx, cz + hd + wallT / 2, Boolean(neighbors.S), this.amberMat);

    // West wall (Cyan neon!)
    const segD = hd - DOOR_HALF_W;
    makeWallSeg(cx - hw - wallT / 2, cz - hd + segD / 2, wallT, segD, this.cyanMat, 'W');
    makeWallSeg(cx - hw - wallT / 2, cz + hd - segD / 2, wallT, segD, this.cyanMat, 'W');
    makePortalFrame('W', cx - hw - wallT / 2, cz, Boolean(neighbors.W), this.cyanMat);

    // East wall (Magenta neon!)
    makeWallSeg(cx + hw + wallT / 2, cz - hd + segD / 2, wallT, segD, this.magentaMat, 'E');
    makeWallSeg(cx + hw + wallT / 2, cz + hd - segD / 2, wallT, segD, this.magentaMat, 'E');
    makePortalFrame('E', cx + hw + wallT / 2, cz, Boolean(neighbors.E), this.magentaMat);

    // Chamfered corner voxel columns (gives the arena Image 1's octagonal coliseum silhouette!)
    const cornerGeom = new THREE.BoxGeometry(3.8, wallH + 0.6, 3.8);
    const corners = [
      [cx - hw + 0.6, cz - hd + 0.6],
      [cx + hw - 0.6, cz - hd + 0.6],
      [cx - hw + 0.6, cz + hd - 0.6],
      [cx + hw - 0.6, cz + hd - 0.6]
    ];
    for (const [kx, kz] of corners) {
      const col = new THREE.Mesh(cornerGeom, this.wallCapMat);
      col.position.set(kx, (wallH + 0.6) / 2, kz);
      col.rotation.y = Math.PI / 4;
      col.castShadow = true;
      col.receiveShadow = true;
      this.group.add(col);
    }

    // Room ambient accent point lights (cyan left, magenta right — subtle studio bounce on floor!)
    const leftLight = new THREE.PointLight(0x00d8ff, 14, 28, 1.5);
    leftLight.position.set(cx - hw + 3, 4.2, cz);
    this.group.add(leftLight);

    const rightLight = new THREE.PointLight(0xff22bb, 14, 28, 1.5);
    rightLight.position.set(cx + hw - 3, 4.2, cz);
    this.group.add(rightLight);

    const northLight = new THREE.PointLight(isBoss ? 0xff4422 : 0xff9922, 12, 24, 1.5);
    northLight.position.set(cx, 4.0, cz - hd + 2.5);
    this.group.add(northLight);
  }

  _buildCorridor(rA, rB, dir) {
    const ax = rA.gx * ROOM_PITCH_X;
    const az = rA.gz * ROOM_PITCH_Z;
    const bx = rB.gx * ROOM_PITCH_X;
    const bz = rB.gz * ROOM_PITCH_Z;

    const horiz = (dir === 'E' || dir === 'W');
    const midX = (ax + bx) / 2;
    const midZ = (az + bz) / 2;
    const len = horiz
      ? Math.abs(bx - ax) - rA.hw - rB.hw + 1.0
      : Math.abs(bz - az) - rA.hd - rB.hd + 1.0;
    const w = horiz ? len : DOOR_HALF_W * 2;
    const d = horiz ? DOOR_HALF_W * 2 : len;

    const fMat = new THREE.MeshStandardMaterial({ color: 0x1a1f28, roughness: 0.55, metalness: 0.35 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 2, d + 2), fMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(midX, 0.01, midZ);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Glowing floor guide line inside corridor
    const guide = new THREE.Mesh(
      new THREE.PlaneGeometry(horiz ? Math.max(1, len - 3.6) : 0.45, horiz ? 0.45 : Math.max(1, len - 3.6)),
      this.amberMat
    );
    guide.rotation.x = -Math.PI / 2;
    guide.position.set(midX, 0.03, midZ);
    this.group.add(guide);

    // Side walls of corridor
    if (horiz) {
      for (const s of [-1, 1]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(len, 2.8, 1.0), this.wallDarkMat);
        sw.position.set(midX, 1.4, midZ + s * (DOOR_HALF_W + 0.5));
        this.group.add(sw);
      }
    } else {
      for (const s of [-1, 1]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.8, len), this.wallDarkMat);
        sw.position.set(midX + s * (DOOR_HALF_W + 0.5), 1.4, midZ);
        this.group.add(sw);
      }
    }

    this.corridors.push({
      minX: midX - w / 2 - 1.2, maxX: midX + w / 2 + 1.2,
      minZ: midZ - d / 2 - 1.2, maxZ: midZ + d / 2 + 1.2,
      roomA: rA.id, roomB: rB.id
    });
  }

  setRoomLocked(roomId, locked) {
    const room = this.rooms.get(roomId);
    if (!room) return;
    for (const b of room.doorBarriers) {
      b.locked = locked;
      b.mesh.visible = locked;
    }
  }

  getRoomAt(x, z) {
    for (const room of this.rooms.values()) {
      if (Math.abs(x - room.cx) <= room.hw + 1.5 && Math.abs(z - room.cz) <= room.hd + 1.5) {
        return room;
      }
    }
    return null;
  }

  isWalkable(x, z, radius = 0.65) {
    // Inside any room interior?
    for (const room of this.rooms.values()) {
      if (Math.abs(x - room.cx) <= room.hw - radius && Math.abs(z - room.cz) <= room.hd - radius) {
        return true;
      }
    }
    // Inside any doorway corridor whose connected rooms are not locked?
    for (const c of this.corridors) {
      if (this._inCorridor(c, x, z, radius)) {
        return !this._corridorLocked(c);
      }
    }
    // Doorway mouth: the seam between a room interior and its corridor, where the
    // radius-shrunk room edge and corridor edge leave a thin band. Only the doorway
    // opening itself (within DOOR_HALF_W of the door centre line) counts, so this can
    // never open a path through the solid wall segments beside a door.
    for (const c of this.corridors) {
      if (this._inDoorMouth(c, x, z, radius) && !this._corridorLocked(c)) return true;
    }
    return false;
  }

  _inCorridor(c, x, z, radius) {
    return x >= c.minX + radius && x <= c.maxX - radius && z >= c.minZ + radius && z <= c.maxZ - radius;
  }

  _corridorLocked(c) {
    const rA = this.rooms.get(c.roomA);
    const rB = this.rooms.get(c.roomB);
    return Boolean((rA && rA.active && !rA.cleared) || (rB && rB.active && !rB.cleared));
  }

  _inDoorMouth(c, x, z, radius) {
    const horiz = (c.maxX - c.minX) > (c.maxZ - c.minZ);
    if (horiz) {
      const midZ = (c.minZ + c.maxZ) / 2;
      return Math.abs(z - midZ) <= DOOR_HALF_W - radius && x >= c.minX - 3.0 && x <= c.maxX + 3.0;
    }
    const midX = (c.minX + c.maxX) / 2;
    return Math.abs(x - midX) <= DOOR_HALF_W - radius && z >= c.minZ - 3.0 && z <= c.maxZ + 3.0;
  }

  /** Nearest walkable point to (x, z), searched in expanding rings. */
  findNearestWalkable(x, z, radius = 0.72, preferRoom = null) {
    if (this.isWalkable(x, z, radius)) return { x, z };
    if (preferRoom) {
      // Prefer pushing toward the interior of the preferred room first
      const dx = preferRoom.cx - x, dz = preferRoom.cz - z;
      const d = Math.hypot(dx, dz) || 1;
      for (let s = 0.25; s <= 14; s += 0.25) {
        const px = x + (dx / d) * s, pz = z + (dz / d) * s;
        if (this.isWalkable(px, pz, radius) && this.isInsideRoom(preferRoom, px, pz, radius)) return { x: px, z: pz };
      }
    }
    for (let r = 0.25; r <= 16; r += 0.25) {
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.isWalkable(px, pz, radius)) return { x: px, z: pz };
      }
    }
    return null;
  }

  isInsideRoom(room, x, z, margin = 0) {
    return Math.abs(x - room.cx) <= room.hw - margin && Math.abs(z - room.cz) <= room.hd - margin;
  }

  /** True once the player is clearly inside the room interior (past the doorway by `margin`). */
  isDeepInsideRoom(room, x, z, margin = 3.8) {
    return this.isInsideRoom(room, x, z, margin);
  }

  /**
   * If (x, z) is inside/near a closed blast door of an active room (or otherwise not walkable),
   * return a safe interior point; otherwise null.
   */
  unstuckPoint(x, z, radius = 0.72) {
    if (this.isWalkable(x, z, radius)) return null;
    // Find the active locked room this point most likely belongs to / came from
    let best = null, bestD = Infinity;
    for (const room of this.rooms.values()) {
      if (!(room.active && !room.cleared)) continue;
      const d = Math.hypot(x - room.cx, z - room.cz);
      if (d < bestD) { bestD = d; best = room; }
    }
    return this.findNearestWalkable(x, z, radius, best);
  }

  resolveMovement(x, z, dx, dz, radius = 0.68) {
    // If the current position is somehow invalid (e.g. a door closed on top of us), escape first.
    if (!this.isWalkable(x, z, radius)) {
      const safe = this.unstuckPoint(x, z, radius);
      if (safe) { x = safe.x; z = safe.z; }
    }

    // Sub-step large moves (dash / speed pads / low FPS) so nothing tunnels through a closed door.
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / 0.3));
    const sx = dx / steps, sz = dz / steps;
    for (let i = 0; i < steps; i++) {
      const r = this._resolveStep(x, z, sx, sz, radius);
      if (r.x === x && r.z === z && steps > 1) {
        // blocked: try remaining as one slide step then stop
        const r2 = this._resolveStep(x, z, sx * (steps - i), sz * (steps - i), radius);
        x = r2.x; z = r2.z;
        break;
      }
      x = r.x; z = r.z;
    }
    return { x, z };
  }

  _resolveStep(x, z, dx, dz, radius) {
    let nx = x + dx;
    let nz = z + dz;

    // Axis-separated slide, with a small "corner slide" fallback so seams never zero movement.
    if (!this.isWalkable(nx, z, radius)) {
      nx = x;
    }
    if (!this.isWalkable(nx, nz, radius)) {
      nz = z;
    }
    if (nx === x && nz === z && (dx !== 0 || dz !== 0)) {
      // Try the other axis order (helps when sliding along diagonal contacts)
      let ax = x + dx, az = z + dz;
      if (!this.isWalkable(x, az, radius)) az = z;
      if (!this.isWalkable(ax, az, radius)) ax = x;
      if (ax !== x || az !== z) { nx = ax; nz = az; }
    }

    // Collide with intact crates/barrels
    for (const p of this.props) {
      if (!p.alive) continue;
      const vx = nx - p.x;
      const vz = nz - p.z;
      const minD = radius + p.radius;
      const d2 = vx * vx + vz * vz;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = minD - d;
        const px = nx + (vx / d) * push;
        const pz = nz + (vz / d) * push;
        if (this.isWalkable(px, pz, radius)) { nx = px; nz = pz; }
      }
    }
    return { x: nx, z: nz };
  }

  getSpeedBoostAt(x, z) {
    for (const p of this.speedPads) {
      if (Math.abs(x - p.x) <= p.hw && Math.abs(z - p.z) <= p.hd) {
        return { x: p.dirX * 14, z: p.dirZ * 14 };
      }
    }
    return null;
  }

  update(dt) {
    this.padTex.offset.y -= dt * 2.6;
  }
}
