import * as THREE from 'three';

export const WEAPONS = [
  {
    id: 'minigun',
    name: 'PLASMA MINIGUN',
    short: 'PLASMA',
    color: '#00f0ff',
    hex: 0x00f0ff,
    fireRate: 14.5,
    damage: 14,
    speed: 38,
    spread: 0.065,
    shake: 0.18
  },
  {
    id: 'scattergun',
    name: 'SCATTERGUN',
    short: 'SCATTER',
    color: '#ffaa22',
    hex: 0xffaa22,
    fireRate: 2.5,
    damage: 16,
    pellets: 9,
    speed: 33,
    spread: 0.38,
    shake: 0.55
  },
  {
    id: 'rail',
    name: 'RAIL LASER',
    short: 'RAIL',
    color: '#44ffff',
    hex: 0x44ffff,
    fireRate: 1.75,
    damage: 88,
    speed: 0,
    spread: 0,
    shake: 0.65
  },
  {
    id: 'missiles',
    name: 'HOMING MISSILES',
    short: 'MISSILE',
    color: '#ff6622',
    hex: 0xff6622,
    fireRate: 3.1,
    damage: 58,
    aoe: 4.4,
    speed: 24,
    spread: 0.25,
    shake: 0.45
  },
  {
    id: 'sawblade',
    name: 'RICOCHET SAWBLADE',
    short: 'SAW',
    color: '#ff22cc',
    hex: 0xff22cc,
    fireRate: 3.6,
    damage: 42,
    speed: 28,
    bounces: 4,
    spread: 0.04,
    shake: 0.28
  }
];

export class ProjectileManager {
  constructor(scene, worldMap, effects, audio) {
    this.scene = scene;
    this.worldMap = worldMap;
    this.effects = effects;
    this.audio = audio;

    this.bullets = [];      // player projectiles
    this.enemyBullets = []; // enemy projectiles

    // Shared geometries/materials
    this.plasmaGeom = new THREE.BoxGeometry(0.24, 0.24, 0.95);
    this.plasmaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x00f5ff).multiplyScalar(2.0), toneMapped: false });

    this.pelletGeom = new THREE.BoxGeometry(0.22, 0.22, 0.55);
    this.pelletMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffbb33).multiplyScalar(2.0), toneMapped: false });

    this.missileGeom = new THREE.BoxGeometry(0.28, 0.28, 0.85);
    this.missileMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6611).multiplyScalar(2.0), toneMapped: false });

    this.sawGeom = new THREE.CylinderGeometry(0.62, 0.62, 0.14, 8);
    this.sawMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff22cc).multiplyScalar(2.0), toneMapped: false });

    this.enemyOrbGeom = new THREE.OctahedronGeometry(0.36, 0);
    this.enemyOrbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2266).multiplyScalar(2.0), toneMapped: false });
  }

  fireWeapon(weapon, ox, oz, aimAngle, overdrive, enemies, onHitEnemy, onHitProp) {
    const dmgMul = overdrive ? 1.45 : 1.0;
    this.audio.playShot(weapon.id);
    this.effects.addShake(weapon.shake, 0.1);
    this.effects.spawnFlash(ox, 1.1, oz, weapon.hex, 22, 0.08);

    if (weapon.id === 'minigun') {
      const streams = overdrive ? [-0.11, 0, 0.11] : [0];
      for (const off of streams) {
        const a = aimAngle + off + (Math.random() - 0.5) * weapon.spread;
        this._spawnPlayerBullet('minigun', ox, oz, a, weapon.speed, weapon.damage * dmgMul, 1.1);
      }
    } else if (weapon.id === 'scattergun') {
      const count = overdrive ? 13 : weapon.pellets;
      for (let i = 0; i < count; i++) {
        const frac = (i / (count - 1)) - 0.5;
        const a = aimAngle + frac * weapon.spread + (Math.random() - 0.5) * 0.06;
        this._spawnPlayerBullet('scattergun', ox, oz, a, weapon.speed * (0.9 + Math.random() * 0.2), weapon.damage * dmgMul, 0.55);
      }
    } else if (weapon.id === 'rail') {
      // Piercing instant hitscan laser beam!
      const dx = Math.sin(aimAngle);
      const dz = Math.cos(aimAngle);
      let endX = ox, endZ = oz;
      const step = 0.6;
      const hitSet = new Set();
      for (let d = 0.6; d <= 38; d += step) {
        const px = ox + dx * d;
        const pz = oz + dz * d;
        if (!this.worldMap.isWalkable(px, pz, 0.15)) {
          endX = px; endZ = pz;
          this.effects.spawnVoxelBurst(px, 1.0, pz, [0x00f5ff, 0xffffff, 0x38d8ff], 8, 7);
          break;
        }
        endX = px; endZ = pz;
        for (const e of enemies) {
          if (!e.alive || hitSet.has(e)) continue;
          const dist = Math.hypot(e.x - px, e.z - pz);
          if (dist <= e.radius + 0.65) {
            hitSet.add(e);
            onHitEnemy(e, weapon.damage * dmgMul, dx * 9, dz * 9, true);
          }
        }
        for (const p of this.worldMap.props) {
          if (!p.alive || hitSet.has(p)) continue;
          if (Math.hypot(p.x - px, p.z - pz) <= p.radius + 0.4) {
            hitSet.add(p);
            onHitProp(p, weapon.damage * dmgMul);
          }
        }
      }
      this.effects.spawnRailBeam(ox, oz, endX, endZ, overdrive ? 0xffdd22 : 0x00f5ff);
    } else if (weapon.id === 'missiles') {
      const sal = overdrive ? [-0.28, 0, 0.28] : [-0.18, 0.18];
      for (const off of sal) {
        this._spawnPlayerBullet('missiles', ox, oz, aimAngle + off, weapon.speed, weapon.damage * dmgMul, 2.2, { aoe: weapon.aoe });
      }
    } else if (weapon.id === 'sawblade') {
      const count = overdrive ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const off = count === 2 ? (i === 0 ? -0.1 : 0.1) : 0;
        this._spawnPlayerBullet('sawblade', ox, oz, aimAngle + off, weapon.speed, weapon.damage * dmgMul, 2.6, { bounces: weapon.bounces, hitCooldown: new Map() });
      }
    }
  }

  _spawnPlayerBullet(kind, x, z, angle, speed, damage, life, extra = {}) {
    let mesh;
    if (kind === 'minigun') mesh = new THREE.Mesh(this.plasmaGeom, this.plasmaMat);
    else if (kind === 'scattergun') mesh = new THREE.Mesh(this.pelletGeom, this.pelletMat);
    else if (kind === 'missiles') mesh = new THREE.Mesh(this.missileGeom, this.missileMat);
    else mesh = new THREE.Mesh(this.sawGeom, this.sawMat);

    mesh.position.set(x, 1.05, z);
    mesh.rotation.y = angle;
    this.scene.add(mesh);

    this.bullets.push({
      kind, mesh, x, z,
      vx: Math.sin(angle) * speed,
      vz: Math.cos(angle) * speed,
      speed, damage, life,
      ...extra
    });
  }

  spawnEnemyBullet(x, z, vx, vz, damage = 1, life = 3.2) {
    const mesh = new THREE.Mesh(this.enemyOrbGeom, this.enemyOrbMat);
    mesh.position.set(x, 1.05, z);
    this.scene.add(mesh);
    this.enemyBullets.push({ mesh, x, z, vx, vz, damage, life });
  }

  update(dt, enemies, player, onHitEnemy, onHitProp, onExplode, onHitPlayer) {
    // Player projectiles
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      if (b.life <= 0) {
        this._removeBullet(i);
        continue;
      }

      // Homing logic for missiles
      if (b.kind === 'missiles') {
        let nearest = null, bestD = 18;
        for (const e of enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - b.x, e.z - b.z);
          if (d < bestD) { bestD = d; nearest = e; }
        }
        if (nearest) {
          const desired = Math.atan2(nearest.x - b.x, nearest.z - b.z);
          const cur = Math.atan2(b.vx, b.vz);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const turn = Math.max(-7.5 * dt, Math.min(7.5 * dt, diff));
          const na = cur + turn;
          b.vx = Math.sin(na) * b.speed;
          b.vz = Math.cos(na) * b.speed;
          b.mesh.rotation.y = na;
        }
      } else if (b.kind === 'sawblade') {
        b.mesh.rotation.y += dt * 22;
      }

      const nx = b.x + b.vx * dt;
      const nz = b.z + b.vz * dt;

      // Wall collision / Ricochet
      if (!this.worldMap.isWalkable(nx, nz, 0.22)) {
        if (b.kind === 'sawblade' && b.bounces > 0) {
          const okX = this.worldMap.isWalkable(nx, b.z, 0.22);
          const okZ = this.worldMap.isWalkable(b.x, nz, 0.22);
          if (!okX) b.vx = -b.vx;
          if (!okZ) b.vz = -b.vz;
          if (okX && okZ) { b.vx = -b.vx; b.vz = -b.vz; }
          b.bounces--;
          this.audio.playRicochet();
          this.effects.spawnVoxelBurst(b.x, 1.0, b.z, [0xff22cc, 0xffffff], 5, 6);
        } else {
          if (b.kind === 'missiles') {
            onExplode(b.x, b.z, b.aoe, b.damage, 0xff6622);
          } else {
            this.effects.spawnVoxelBurst(b.x, 1.0, b.z, [0x00f0ff, 0xffdd55], 3, 5);
          }
          this._removeBullet(i);
          continue;
        }
      } else {
        b.x = nx;
        b.z = nz;
      }
      b.mesh.position.set(b.x, 1.05, b.z);

      // Hit props
      let consumed = false;
      for (const p of this.worldMap.props) {
        if (!p.alive) continue;
        if (Math.hypot(p.x - b.x, p.z - b.z) <= p.radius + 0.35) {
          if (b.kind === 'missiles') {
            onExplode(b.x, b.z, b.aoe, b.damage, 0xff6622);
            consumed = true;
          } else {
            onHitProp(p, b.damage);
            if (b.kind !== 'sawblade') consumed = true;
          }
          break;
        }
      }
      if (consumed) { this._removeBullet(i); continue; }

      // Hit enemies
      for (const e of enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - b.x, e.z - b.z) <= e.radius + (b.kind === 'sawblade' ? 0.65 : 0.38)) {
          if (b.kind === 'missiles') {
            onExplode(b.x, b.z, b.aoe, b.damage, 0xff6622);
            consumed = true;
            break;
          } else if (b.kind === 'sawblade') {
            const last = b.hitCooldown.get(e) || 0;
            const now = performance.now();
            if (now - last > 180) {
              b.hitCooldown.set(e, now);
              onHitEnemy(e, b.damage, b.vx * 0.2, b.vz * 0.2, false);
            }
          } else {
            onHitEnemy(e, b.damage, b.vx * 0.22, b.vz * 0.22, false);
            consumed = true;
            break;
          }
        }
      }
      if (consumed) this._removeBullet(i);
    }

    // Enemy projectiles
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const eb = this.enemyBullets[i];
      eb.life -= dt;
      eb.x += eb.vx * dt;
      eb.z += eb.vz * dt;
      eb.mesh.position.set(eb.x, 1.05, eb.z);
      eb.mesh.rotation.y += dt * 7;

      if (eb.life <= 0 || !this.worldMap.isWalkable(eb.x, eb.z, 0.2)) {
        this.scene.remove(eb.mesh);
        this.enemyBullets.splice(i, 1);
        continue;
      }

      if (Math.hypot(player.x - eb.x, player.z - eb.z) <= 0.85) {
        onHitPlayer(eb.damage);
        this.scene.remove(eb.mesh);
        this.enemyBullets.splice(i, 1);
      }
    }
  }

  _removeBullet(idx) {
    const b = this.bullets[idx];
    this.scene.remove(b.mesh);
    this.bullets.splice(idx, 1);
  }

  clearAll() {
    for (const b of this.bullets) this.scene.remove(b.mesh);
    for (const eb of this.enemyBullets) this.scene.remove(eb.mesh);
    this.bullets.length = 0;
    this.enemyBullets.length = 0;
  }
}
