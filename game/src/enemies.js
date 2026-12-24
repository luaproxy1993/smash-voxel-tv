import * as THREE from 'three';
import {
  createMutantModel,
  createBruiserModel,
  createSawDroneModel,
  createLaserTrooperModel,
  createBossModel
} from './voxelBuilder.js';

export const ENEMY_SPECS = {
  mutant: {
    hp: 34, speed: 6.4, radius: 0.72, score: 150, touchDmg: 1,
    palette: [0x55ff22, 0x4c5830, 0x9c805c, 0x2c2a24]
  },
  bruiser: {
    hp: 115, speed: 4.1, radius: 0.96, score: 350, touchDmg: 2, fireCd: 2.3,
    palette: [0xe82430, 0xb81822, 0x282c36, 0xff8822]
  },
  sawdrone: {
    hp: 46, speed: 8.5, radius: 0.76, score: 250, touchDmg: 1,
    palette: [0xffcc00, 0xcc9600, 0xd8e2ee, 0xff4422]
  },
  lasertrooper: {
    hp: 62, speed: 5.0, radius: 0.75, score: 300, touchDmg: 1, fireCd: 1.75,
    palette: [0xff22bb, 0x2c283c, 0xaa167a, 0x464c62]
  },
  boss: {
    hp: 2600, speed: 3.4, radius: 2.6, score: 10000, touchDmg: 2,
    palette: [0xd81e30, 0x363d4e, 0xff22bb, 0x00f5ff, 0xffcc00]
  }
};

export class EnemyManager {
  constructor(scene, worldMap, projectiles, effects, audio) {
    this.scene = scene;
    this.worldMap = worldMap;
    this.projectiles = projectiles;
    this.effects = effects;
    this.audio = audio;
    this.enemies = [];
    this.boss = null;
    this.time = 0;
  }

  spawn(type, x, z, roomId) {
    const spec = ENEMY_SPECS[type];
    let model;
    if (type === 'mutant') model = createMutantModel();
    else if (type === 'bruiser') model = createBruiserModel();
    else if (type === 'sawdrone') model = createSawDroneModel();
    else if (type === 'lasertrooper') model = createLaserTrooperModel();
    else model = createBossModel();

    model.root.position.set(x, 0, z);
    this.scene.add(model.root);

    const enemy = {
      type,
      roomId,
      x, z,
      vx: 0, vz: 0,
      hp: spec.hp,
      maxHp: spec.hp,
      speed: spec.speed * (0.92 + Math.random() * 0.16),
      radius: spec.radius,
      score: spec.score,
      touchDmg: spec.touchDmg,
      palette: spec.palette,
      alive: true,
      hitFlash: 0,
      fireTimer: (spec.fireCd || 2.0) * (0.4 + Math.random() * 0.7),
      phaseTimer: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      model
    };
    this.enemies.push(enemy);
    if (type === 'boss') this.boss = enemy;
    return enemy;
  }

  damageEnemy(e, dmg, kx = 0, kz = 0) {
    if (!e.alive) return false;
    e.hp -= dmg;
    e.hitFlash = 0.09;
    if (e.type !== 'boss') {
      e.vx += kx * 0.45;
      e.vz += kz * 0.45;
    }
    this.audio.playHit();
    this.effects.spawnVoxelBurst(e.x, 1.1, e.z, e.palette, e.type === 'boss' ? 4 : 3, 5.5);

    if (e.hp <= 0) {
      e.alive = false;
      this.scene.remove(e.model.root);
      const isBoss = e.type === 'boss';
      this.effects.spawnVoxelBurst(e.x, 1.2, e.z, e.palette, isBoss ? 65 : 16, isBoss ? 14 : 8.5);
      if (isBoss) {
        this.effects.spawnShockwave(e.x, e.z, 0xff22bb, 14, 0.55);
        this.effects.spawnFlash(e.x, 2.5, e.z, 0xffaa22, 60, 0.4);
        this.effects.addShake(1.6, 0.45);
        this.effects.addHitstop(0.06);
        this.audio.playExplosion(true);
        this.boss = null;
      } else {
        this.audio.playKill();
      }
      return true;
    }
    return false;
  }

  update(dt, player, onPlayerTouch) {
    this.time += dt;
    const count = this.enemies.length;

    for (let i = count - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }

      const dx = player.x - e.x;
      const dz = player.z - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const dirX = dx / dist;
      const dirZ = dz / dist;

      // Steering per enemy archetype
      let moveX = dirX * e.speed;
      let moveZ = dirZ * e.speed;

      if (e.type === 'sawdrone') {
        // Fast erratic weaving flanker
        const perpX = -dirZ * e.strafeDir;
        const perpZ = dirX * e.strafeDir;
        const wave = Math.sin(this.time * 5.2 + i) * 0.65;
        moveX = (dirX + perpX * wave) * e.speed;
        moveZ = (dirZ + perpZ * wave) * e.speed;
        if (e.model.leftBlade) {
          e.model.leftBlade.rotation.y += dt * 24;
          e.model.rightBlade.rotation.y -= dt * 24;
        }
      } else if (e.type === 'lasertrooper') {
        // Keeps medium range and fires readable glowing plasma orbs
        if (dist < 10) {
          moveX = (-dirZ * e.strafeDir * 0.85 - dirX * 0.25) * e.speed;
          moveZ = (dirX * e.strafeDir * 0.85 - dirZ * 0.25) * e.speed;
        }
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && dist < 24) {
          e.fireTimer = 1.65;
          const spd = 12.5;
          this.projectiles.spawnEnemyBullet(e.x, e.z, dirX * spd, dirZ * spd, 1);
        }
      } else if (e.type === 'bruiser') {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && dist < 20) {
          e.fireTimer = 2.4;
          const baseA = Math.atan2(dirX, dirZ);
          for (const off of [-0.2, 0, 0.2]) {
            this.projectiles.spawnEnemyBullet(e.x, e.z, Math.sin(baseA + off) * 11, Math.cos(baseA + off) * 11, 1);
          }
        }
      } else if (e.type === 'boss') {
        this._updateBoss(e, dt, player, dirX, dirZ, dist);
        moveX = dirX * e.speed * (dist > 9 ? 1 : 0.25);
        moveZ = dirZ * e.speed * (dist > 9 ? 1 : 0.25);
      }

      // Lightweight neighbor separation so hordes stay readable
      let sepX = 0, sepZ = 0;
      const checkLimit = Math.min(count, i + 18);
      for (let j = Math.max(0, i - 18); j < checkLimit; j++) {
        if (i === j) continue;
        const o = this.enemies[j];
        if (!o || !o.alive) continue;
        const sx = e.x - o.x;
        const sz = e.z - o.z;
        const minD = e.radius + o.radius;
        const d2 = sx * sx + sz * sz;
        if (d2 < minD * minD && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const push = (minD - d) * 6.5;
          sepX += (sx / d) * push;
          sepZ += (sz / d) * push;
        }
      }

      // Apply knockback decay
      e.vx *= Math.pow(0.04, dt);
      e.vz *= Math.pow(0.04, dt);

      const stepX = (moveX + sepX + e.vx) * dt;
      const stepZ = (moveZ + sepZ + e.vz) * dt;
      const next = this.worldMap.resolveMovement(e.x, e.z, stepX, stepZ, e.radius);
      e.x = next.x;
      e.z = next.z;

      // Animate voxel bounce + hit punch
      const bob = e.type === 'sawdrone'
        ? 0.32 + Math.sin(this.time * 7 + i) * 0.14
        : Math.abs(Math.sin(this.time * 10 + i)) * 0.12;
      e.model.root.position.set(e.x, bob, e.z);
      e.model.root.rotation.y = Math.atan2(dirX, dirZ);

      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        const s = 1.0 + (e.hitFlash / 0.09) * 0.16;
        e.model.root.scale.set(s, 1 / Math.sqrt(s), s);
      } else {
        e.model.root.scale.set(1, 1, 1);
      }

      // Touch damage to player
      if (dist <= e.radius + 0.72) {
        onPlayerTouch(e.touchDmg);
      }
    }
  }

  _updateBoss(boss, dt, player, dirX, dirZ, dist) {
    const hpRatio = boss.hp / boss.maxHp;
    const rage = hpRatio < 0.4 ? 1.45 : hpRatio < 0.7 ? 1.2 : 1.0;
    boss.phaseTimer += dt * rage;

    // Cannon arm sway
    if (boss.model.leftArm) {
      boss.model.leftArm.rotation.x = Math.sin(this.time * 4) * 0.22;
      boss.model.rightArm.rotation.x = -Math.sin(this.time * 4) * 0.22;
    }

    boss.fireTimer -= dt * rage;
    if (boss.fireTimer <= 0) {
      const pattern = Math.floor(boss.phaseTimer / 3.2) % 3;
      if (pattern === 0) {
        // Radial neon bullet ring (dash right through it!)
        boss.fireTimer = 1.35;
        const count = hpRatio < 0.5 ? 16 : 12;
        const spin = this.time * 0.8;
        for (let k = 0; k < count; k++) {
          const a = spin + (k / count) * Math.PI * 2;
          this.projectiles.spawnEnemyBullet(boss.x, boss.z, Math.sin(a) * 11.5, Math.cos(a) * 11.5, 1, 3.6);
        }
        this.effects.spawnFlash(boss.x, 2.8, boss.z, 0xff22bb, 35, 0.14);
      } else if (pattern === 1) {
        // Aimed 5-way heavy crimson spread
        boss.fireTimer = 0.85;
        const baseA = Math.atan2(dirX, dirZ);
        for (const off of [-0.34, -0.17, 0, 0.17, 0.34]) {
          this.projectiles.spawnEnemyBullet(boss.x, boss.z, Math.sin(baseA + off) * 14.5, Math.cos(baseA + off) * 14.5, 1, 3.2);
        }
      } else {
        // Summon flanker drones + shockwave
        boss.fireTimer = 2.1;
        if (this.enemies.length < 18) {
          this.spawn('sawdrone', boss.x - 5, boss.z + 2, boss.roomId);
          this.spawn('sawdrone', boss.x + 5, boss.z + 2, boss.roomId);
        }
        this.effects.spawnShockwave(boss.x, boss.z, 0xffaa00, 7.5, 0.35);
      }
    }
  }

  clearAll() {
    for (const e of this.enemies) this.scene.remove(e.model.root);
    this.enemies.length = 0;
    this.boss = null;
  }
}
