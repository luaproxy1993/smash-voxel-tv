import * as THREE from 'three';

const MAX_GIBS = 460;

export class EffectsManager {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    // Pooled InstancedMesh of 3D voxel gibs (zero GC stutter!)
    const gibGeom = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const gibMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.25 });
    this.gibMesh = new THREE.InstancedMesh(gibGeom, gibMat, MAX_GIBS);
    this.gibMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.gibMesh.castShadow = false;
    this.gibMesh.receiveShadow = true;
    this.gibMesh.frustumCulled = false;
    scene.add(this.gibMesh);

    this.gibs = [];
    this.gibCursor = 0;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    for (let i = 0; i < MAX_GIBS; i++) {
      this.gibs.push({
        active: false, x: 0, y: -50, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        scale: 0, life: 0, maxLife: 1
      });
      this._dummy.position.set(0, -50, 0);
      this._dummy.scale.setScalar(0.001);
      this._dummy.updateMatrix();
      this.gibMesh.setMatrixAt(i, this._dummy.matrix);
      this.gibMesh.setColorAt(i, this._color.setHex(0xffffff));
    }

    // Shockwave rings, dash ghosts, lasers, flashes
    this.rings = [];
    this.ghosts = [];
    this.beams = [];
    this.flashes = [];
    this.popups = [];
    this.popupsLayer = document.getElementById('popups-layer');

    // Pooled explosion dynamic PointLights
    this.lightPool = [];
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight(0xffaa33, 0, 14, 1.8);
      l.position.set(0, -20, 0);
      scene.add(l);
      this.lightPool.push({ light: l, life: 0, maxLife: 0.2, peak: 25 });
    }

    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.hitstop = 0;
  }

  addShake(intensity, duration = 0.14) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  addHitstop(duration = 0.035) {
    this.hitstop = Math.max(this.hitstop, duration);
  }

  spawnFlash(x, y, z, colorHex, peak = 28, duration = 0.16) {
    const slot = this.lightPool.find(s => s.life <= 0) || this.lightPool[0];
    slot.light.color.setHex(colorHex);
    slot.light.position.set(x, y, z);
    slot.light.intensity = peak;
    slot.peak = peak;
    slot.life = duration;
    slot.maxLife = duration;
  }

  spawnVoxelBurst(x, y, z, palette, count = 14, speed = 8) {
    for (let i = 0; i < count; i++) {
      const g = this.gibs[this.gibCursor];
      const idx = this.gibCursor;
      this.gibCursor = (this.gibCursor + 1) % MAX_GIBS;

      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      g.active = true;
      g.x = x + (Math.random() - 0.5) * 0.7;
      g.y = y + Math.random() * 0.9;
      g.z = z + (Math.random() - 0.5) * 0.7;
      g.vx = Math.cos(ang) * spd;
      g.vy = 3.5 + Math.random() * (speed * 0.8);
      g.vz = Math.sin(ang) * spd;
      g.rx = Math.random() * 6; g.ry = Math.random() * 6; g.rz = Math.random() * 6;
      g.vrx = (Math.random() - 0.5) * 14;
      g.vry = (Math.random() - 0.5) * 14;
      g.vrz = (Math.random() - 0.5) * 14;
      g.scale = 0.65 + Math.random() * 0.75;
      g.maxLife = 1.6 + Math.random() * 1.4;
      g.life = g.maxLife;

      const hex = palette[i % palette.length];
      this.gibMesh.setColorAt(idx, this._color.setHex(hex));
    }
    this.gibMesh.instanceColor.needsUpdate = true;
  }

  spawnShockwave(x, z, colorHex = 0xff8822, maxRadius = 5.5, duration = 0.28) {
    const geom = new THREE.RingGeometry(0.45, 0.85, 24);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(1.8),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.14, z);
    this.scene.add(mesh);
    this.rings.push({ mesh, life: duration, maxLife: duration, maxRadius });
  }

  // Sleek cyan holographic speed-streak ribbons & voxel sparks (Image 1!)
  spawnDashAfterimage(x, z, yaw, prevX, prevZ) {
    if (prevX !== undefined) {
      const dx = x - prevX;
      const dz = z - prevZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.08) {
        const ang = Math.atan2(dx, dz);
        const lanes = [
          { off: -0.45, y: 0.35, w: 0.09, op: 0.65 },
          { off: -0.18, y: 0.85, w: 0.13, op: 0.85 },
          { off: 0.18,  y: 1.15, w: 0.13, op: 0.85 },
          { off: 0.45,  y: 0.45, w: 0.09, op: 0.65 }
        ];
        for (const l of lanes) {
          const ribbonMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(0x00f2ff).multiplyScalar(1.85),
            transparent: true,
            opacity: l.op,
            toneMapped: false
          });
          const rib = new THREE.Mesh(new THREE.BoxGeometry(l.w, 0.07, dist + 0.45), ribbonMat);
          rib.position.set(
            (x + prevX) / 2 + Math.cos(ang) * l.off,
            l.y,
            (z + prevZ) / 2 - Math.sin(ang) * l.off
          );
          rib.rotation.y = ang;
          this.scene.add(rib);
          this.ghosts.push({ mesh: rib, life: 0.42, maxLife: 0.42 });
        }
      }
    }
    this.spawnVoxelBurst(x, 0.8, z, [0x00f5ff, 0x66ffff], 2, 3.2);
  }

  spawnRailBeam(x1, z1, x2, z2, colorHex = 0x00f5ff) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return;

    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, len, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(2.0), transparent: true, opacity: 1, toneMapped: false })
    );
    const halo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, len, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(1.8), transparent: true, opacity: 0.65, toneMapped: false })
    );
    core.rotation.x = Math.PI / 2;
    halo.rotation.x = Math.PI / 2;
    group.add(core, halo);
    group.position.set((x1 + x2) / 2, 1.05, (z1 + z2) / 2);
    group.rotation.y = Math.atan2(dx, dz);
    this.scene.add(group);
    this.beams.push({ group, core, halo, life: 0.22, maxLife: 0.22 });
  }

  spawnPopup(worldX, worldY, worldZ, text, color = '#ffe066', size = 20) {
    if (!this.popupsLayer) return;
    const el = document.createElement('div');
    el.className = 'arcade-popup';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = `${size}px`;
    this.popupsLayer.appendChild(el);
    this.popups.push({
      el, wx: worldX, wy: worldY, wz: worldZ,
      life: 0.95, maxLife: 0.95, vy: 2.2
    });
  }

  update(dt) {
    // Update gibs
    let gibDirty = false;
    for (let i = 0; i < MAX_GIBS; i++) {
      const g = this.gibs[i];
      if (!g.active) continue;
      gibDirty = true;
      g.life -= dt;
      if (g.life <= 0) {
        g.active = false;
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.setScalar(0.001);
        this._dummy.updateMatrix();
        this.gibMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      g.vy -= 26 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      if (g.y < 0.14) {
        g.y = 0.14;
        g.vy = -g.vy * 0.42;
        g.vx *= 0.72;
        g.vz *= 0.72;
        if (Math.abs(g.vy) < 0.6) g.vy = 0;
      }
      g.rx += g.vrx * dt; g.ry += g.vry * dt; g.rz += g.vrz * dt;
      const fade = Math.min(1, g.life / 0.35);
      this._dummy.position.set(g.x, g.y, g.z);
      this._dummy.rotation.set(g.rx, g.ry, g.rz);
      this._dummy.scale.setScalar(g.scale * fade);
      this._dummy.updateMatrix();
      this.gibMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (gibDirty) this.gibMesh.instanceMatrix.needsUpdate = true;

    // Update shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
      } else {
        const t = 1 - r.life / r.maxLife;
        r.mesh.scale.setScalar(0.5 + t * r.maxRadius);
        r.mesh.material.opacity = (1 - t) * 0.9;
      }
    }

    // Update dash ghosts & streaks
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const gh = this.ghosts[i];
      gh.life -= dt;
      if (gh.life <= 0) {
        this.scene.remove(gh.mesh);
        gh.mesh.geometry.dispose();
        gh.mesh.material.dispose();
        this.ghosts.splice(i, 1);
      } else {
        gh.mesh.material.opacity = (gh.life / gh.maxLife) * 0.65;
      }
    }

    // Update rail beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.group);
        b.core.geometry.dispose(); b.core.material.dispose();
        b.halo.geometry.dispose(); b.halo.material.dispose();
        this.beams.splice(i, 1);
      } else {
        const t = b.life / b.maxLife;
        b.core.material.opacity = t;
        b.halo.material.opacity = t * 0.6;
        b.halo.scale.set(t, 1, t);
      }
    }

    // Update light flashes
    for (const s of this.lightPool) {
      if (s.life > 0) {
        s.life -= dt;
        s.light.intensity = Math.max(0, (s.life / s.maxLife) * s.peak);
      }
    }

    // Update floating world-to-screen popups
    const v = new THREE.Vector3();
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.el.remove();
        this.popups.splice(i, 1);
      } else {
        p.wy += p.vy * dt;
        v.set(p.wx, p.wy, p.wz).project(this.camera);
        const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
        p.el.style.left = `${sx}px`;
        p.el.style.top = `${sy}px`;
        p.el.style.opacity = Math.min(1, p.life / 0.35);
      }
    }

    // Screen shake decay
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime <= 0) this.shakeIntensity = 0;
    }
  }

  getShakeOffset() {
    if (this.shakeTime <= 0 || this.shakeIntensity <= 0) return { x: 0, y: 0, z: 0 };
    const mag = this.shakeIntensity * (this.shakeTime / 0.16);
    return {
      x: (Math.random() - 0.5) * mag,
      y: (Math.random() - 0.5) * mag * 0.5,
      z: (Math.random() - 0.5) * mag
    };
  }
}
