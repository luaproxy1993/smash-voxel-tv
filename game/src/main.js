import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { createHeroModel, createPickupMesh } from './voxelBuilder.js';
import { WorldMap } from './worldMap.js';
import { EffectsManager } from './effects.js';
import { WEAPONS, ProjectileManager } from './weapons.js';
import { EnemyManager } from './enemies.js';
import { TwinStickControls } from './controls.js';
import { HudManager } from './hud.js';
import { ArcadeAudio } from './audio.js';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090c13);
scene.fog = new THREE.FogExp2(0x090c13, 0.0085);

// Image 1 exact ~54° elevated 3/4 arena camera
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 180);
const CAM_OFFSET = new THREE.Vector3(0, 26.2, 21.0);
const CAM_DIR = CAM_OFFSET.clone().normalize();
const camRig = { portrait: false, dist: CAM_OFFSET.length(), lookShiftZ: 0, focusPX: 0.42, focusPZ: 0.42 };

function viewSize() {
  const vv = window.visualViewport;
  const w = Math.round(vv && vv.width ? vv.width : window.innerWidth);
  const h = Math.round(vv && vv.height ? vv.height : window.innerHeight);
  return { w: w || window.innerWidth, h: h || window.innerHeight };
}

// Portrait: pull camera back along the same ~54° axis so left/right edges stay readable,
// and push the look target toward the camera (+Z) so the hero sits in the upper-middle (~40%).
function updateCameraRig() {
  const { w, h } = viewSize();
  const aspect = w / h;
  camera.aspect = aspect;
  camRig.portrait = h > w;
  if (camRig.portrait) {
    const t = THREE.MathUtils.clamp((0.78 - aspect) / (0.78 - 0.45), 0, 1);
    camRig.dist = CAM_OFFSET.length() * (1.06 + 0.08 * t);
    camRig.lookShiftZ = 5.4 + 0.6 * t;
    camera.fov = 52;
    camRig.focusPX = 0.62;
    camRig.focusPZ = 0.72;
  } else {
    camRig.dist = CAM_OFFSET.length();
    camRig.lookShiftZ = 0;
    camera.fov = 42;
    camRig.focusPX = 0.42;
    camRig.focusPZ = 0.42;
  }
  camera.far = Math.max(180, camRig.dist * 4);
  camera.updateProjectionMatrix();
}
updateCameraRig();
camera.position.copy(CAM_OFFSET);
camera.lookAt(0, 0, 0);

// Post-processing: crisp selective HDR Bloom
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.52, // strength
  0.38, // radius
  0.80  // threshold — only HDR emissives glow!
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Crisp Studio Lighting
const hemiLight = new THREE.HemisphereLight(0x9ec6ff, 0x222836, 1.18);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xf4f9ff, 1.78);
dirLight.position.set(14, 34, 18);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 5;
dirLight.shadow.camera.far = 95;
const d = 32;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);
scene.add(dirLight.target);

// Game Systems
const audio = new ArcadeAudio();
const worldMap = new WorldMap(scene);
const effects = new EffectsManager(scene, camera);
const projectiles = new ProjectileManager(scene, worldMap, effects, audio);
const enemyMgr = new EnemyManager(scene, worldMap, projectiles, effects, audio);

// Hero & Aim Reticle
const heroModel = createHeroModel();
scene.add(heroModel.root);

// Cyan glowing aiming reticle on the floor
const reticleGroup = new THREE.Group();
const retRing = new THREE.Mesh(
  new THREE.RingGeometry(0.45, 0.62, 20),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(0x00f5ff).multiplyScalar(1.8), side: THREE.DoubleSide, toneMapped: false })
);
retRing.rotation.x = -Math.PI / 2;
reticleGroup.add(retRing);
reticleGroup.position.y = 0.08;
scene.add(reticleGroup);

// Subtle cyan aiming guide line from hero toward reticle (twin-stick readability on touch)
const aimLineGeom = new THREE.BufferGeometry();
aimLineGeom.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 1], 3));
const aimLine = new THREE.Line(aimLineGeom, new THREE.LineBasicMaterial({
  color: new THREE.Color(0x00f0ff).multiplyScalar(1.6), transparent: true, opacity: 0.55, toneMapped: false
}));
aimLine.frustumCulled = false;
aimLine.visible = false;
scene.add(aimLine);

// Hero cyan underglow light
const heroLight = new THREE.PointLight(0x00e8ff, 10, 12, 1.6);
heroLight.position.set(0, 2.2, 0);
scene.add(heroLight);

// Game State
const state = {
  running: false,
  gameOver: false,
  victory: false,
  weaponIdx: 0,
  score: 0,
  kills: 0,
  roomsCleared: 0,
  combo: 1,
  comboTimer: 0,
  comboMax: 3.6,
  overdriveTimer: 0,
  currentRoomId: 'central',
  waveSpawnQueue: [],
  waveSpawnTimer: 0,
  pickups: [],
  fps: 60,
  player: {
    x: 0, z: 2,
    hp: 10, maxHp: 10,
    speed: 12.2,
    aimAngle: 0,
    fireCooldown: 0,
    invuln: 0,
    dashCharges: 3,
    dashTime: 0,
    dashDirX: 0, dashDirZ: 1,
    dashGhostTimer: 0,
    prevGhostX: 0, prevGhostZ: 2,
    runPhase: 0
  }
};

function selectWeapon(arg) {
  if (arg === 'next') state.weaponIdx = (state.weaponIdx + 1) % WEAPONS.length;
  else if (arg === 'prev') state.weaponIdx = (state.weaponIdx - 1 + WEAPONS.length) % WEAPONS.length;
  else if (typeof arg === 'number' && arg >= 0 && arg < WEAPONS.length) state.weaponIdx = arg;
  hud.setWeapon(state.weaponIdx);
}

function triggerDash() {
  if (!state.running || state.gameOver) return;
  const p = state.player;
  if (p.dashCharges < 1 || p.dashTime > 0) return;
  p.dashCharges -= 1;
  state.dashCount = (state.dashCount || 0) + 1;
  p.dashTime = 0.19;
  p.invuln = Math.max(p.invuln, 0.28);
  p.prevGhostX = p.x;
  p.prevGhostZ = p.z;
  p.dashGhostTimer = 0;

  const sample = controls.sample(p.x, p.z);
  if (Math.hypot(sample.moveX, sample.moveZ) > 0.15) {
    const l = Math.hypot(sample.moveX, sample.moveZ);
    p.dashDirX = sample.moveX / l;
    p.dashDirZ = sample.moveZ / l;
  } else {
    p.dashDirX = Math.sin(p.aimAngle);
    p.dashDirZ = Math.cos(p.aimAngle);
  }
  audio.playDash();
  effects.spawnFlash(p.x, 1.0, p.z, 0x00f5ff, 22, 0.12);
}

const hud = new HudManager((idx) => selectWeapon(idx));
const controls = new TwinStickControls(
  canvas,
  camera,
  selectWeapon,
  triggerDash,
  () => { audio.toggleMute(); refreshAudioBtn(); }
);

// Pickups
function spawnPickup(kind, x, z) {
  const mesh = createPickupMesh(kind);
  mesh.position.set(x, kind === 'overdrive' || kind === 'shield' ? 0.8 : 0.1, z);
  scene.add(mesh);
  state.pickups.push({ kind, x, z, mesh, age: 0 });
}

function clearPickups() {
  for (const pk of state.pickups) scene.remove(pk.mesh);
  state.pickups.length = 0;
}

// Room Wave Logic
function startRoomEncounter(room) {
  if (room.cleared || room.active) return;
  room.active = true;
  room.discovered = true;
  room.currentWave = 1;
  worldMap.setRoomLocked(room.id, true);

  if (room.isBoss) {
    audio.playBossAlarm();
    effects.spawnPopup(room.cx, 3.2, room.cz - 4, 'WARNING: MUTOID OVERLORD MK-IV!', '#ff22bb', 26);
    enemyMgr.spawn('boss', room.cx, room.cz - 1.8, room.id);
    // Support minions
    state.waveSpawnQueue = ['mutant', 'mutant', 'sawdrone', 'sawdrone', 'lasertrooper', 'lasertrooper'];
    state.waveSpawnTimer = 1.2;
    return;
  }

  // Vault bonus prizes right on entry!
  if (room.theme === 'vault') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      spawnPickup('prize', room.cx + Math.cos(a) * 5, room.cz + Math.sin(a) * 4);
    }
    spawnPickup('overdrive', room.cx, room.cz);
  }

  queueWaveForRoom(room, 1);
}

function queueWaveForRoom(room, waveNum) {
  room.currentWave = waveNum;
  const q = [];
  const baseCount = room.id === 'central' ? 22 : 26;
  const total = baseCount + waveNum * 8;
  for (let i = 0; i < total; i++) {
    const r = Math.random();
    if (r < 0.48) q.push('mutant');
    else if (r < 0.70) q.push('sawdrone');
    else if (r < 0.87) q.push('bruiser');
    else q.push('lasertrooper');
  }
  // Instant opening horde burst across all 4 gates so the arena feels electric right away!
  const openingBurst = Math.min(16, q.length);
  for (let i = 0; i < openingBurst; i++) {
    const type = q.shift();
    const gate = room.gates[i % room.gates.length];
    const spreadX = (Math.random() - 0.5) * 4.5;
    const spreadZ = (Math.random() - 0.5) * 4.5;
    const sx = gate.x + (gate.dir === 'W' ? 2.5 : gate.dir === 'E' ? -2.5 : spreadX);
    const sz = gate.z + (gate.dir === 'N' ? 2.5 : gate.dir === 'S' ? -2.5 : spreadZ);
    enemyMgr.spawn(type, sx, sz, room.id);
  }
  state.waveSpawnQueue = q;
  state.waveSpawnTimer = 0.25;
  effects.spawnPopup(room.cx, 2.5, room.cz, `WAVE ${waveNum} INCOMING!`, '#00f0ff', 22);
}

function handleExplosion(ex, ez, radius, damage, colorHex = 0xff7722) {
  audio.playExplosion(radius > 5);
  effects.spawnShockwave(ex, ez, colorHex, radius * 1.15, 0.32);
  effects.spawnVoxelBurst(ex, 1.0, ez, [0xff6600, 0xffdd22, 0xff2222, 0x333844], 26, 12);
  effects.spawnFlash(ex, 1.8, ez, colorHex, 48, 0.22);
  effects.addShake(radius > 5 ? 1.15 : 0.75, 0.22);
  if (radius > 5) effects.addHitstop(0.03);

  for (const e of enemyMgr.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - ex, e.z - ez);
    if (d <= radius + e.radius) {
      const falloff = 1 - (d / (radius + e.radius + 1)) * 0.45;
      const dx = (e.x - ex) / (d || 1);
      const dz = (e.z - ez) / (d || 1);
      onEnemyHit(e, damage * falloff, dx * 12, dz * 12, true);
    }
  }

  // Chain-detonate nearby explosive barrels & shatter crates!
  for (const p of worldMap.props) {
    if (!p.alive) continue;
    const d = Math.hypot(p.x - ex, p.z - ez);
    if (d <= radius + p.radius) {
      onPropHit(p, damage);
    }
  }
}

function onPropHit(prop, dmg) {
  if (!prop.alive) return;
  prop.hp -= dmg;
  effects.spawnVoxelBurst(prop.x, 1.0, prop.z, prop.type === 'barrel' ? [0xff4422, 0xffcc00] : [0x4b5364, 0x2c3240], 4, 6);
  if (prop.hp <= 0) {
    prop.alive = false;
    prop.mesh.visible = false;
    if (prop.type === 'barrel') {
      handleExplosion(prop.x, prop.z, 6.4, 145, 0xff5511);
      effects.spawnPopup(prop.x, 2.2, prop.z, 'BOOM!', '#ff8822', 24);
    } else {
      effects.spawnVoxelBurst(prop.x, 1.0, prop.z, [0x4b5364, 0x363d4a, 0x262c38], 18, 8);
      if (Math.random() < 0.45) spawnPickup('cash', prop.x, prop.z);
    }
  }
}

function onEnemyHit(enemy, dmg, kx, kz) {
  const killed = enemyMgr.damageEnemy(enemy, dmg, kx, kz);
  if (!killed) return;

  state.kills++;
  state.combo = Math.min(32, state.combo + 1);
  state.comboTimer = state.comboMax;
  const pts = enemy.score * state.combo;
  state.score += pts;

  if (state.combo % 6 === 0) {
    effects.spawnPopup(enemy.x, 2.4, enemy.z, `x${state.combo} COMBO!`, '#ff22bb', 22);
  }

  // Drops
  const roll = Math.random();
  if (enemy.type === 'boss') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      spawnPickup('prize', enemy.x + Math.cos(a) * 4, enemy.z + Math.sin(a) * 4);
    }
    effects.spawnPopup(enemy.x, 3.6, enemy.z, 'MUTOID DESTROYED! BIG MONEY!', '#ffdd33', 28);
  } else if (roll < 0.36) {
    spawnPickup('cash', enemy.x, enemy.z);
  } else if (roll < 0.42) {
    spawnPickup('overdrive', enemy.x, enemy.z);
  } else if (roll < 0.47 && state.player.hp < state.player.maxHp) {
    spawnPickup('medkit', enemy.x, enemy.z);
  }
}

function onPlayerHurt(dmg) {
  const p = state.player;
  if (p.invuln > 0 || !state.running || state.gameOver) return;
  p.hp = Math.max(0, p.hp - dmg);
  p.invuln = 0.72;
  state.combo = Math.max(1, Math.floor(state.combo * 0.5));
  audio.playPlayerHurt();
  effects.addShake(0.95, 0.25);
  effects.spawnFlash(p.x, 1.4, p.z, 0xff2244, 30, 0.16);
  effects.spawnVoxelBurst(p.x, 1.2, p.z, [0x00e8ff, 0xff2266], 10, 7);

  if (p.hp <= 0) {
    endRun(false);
  }
}

function endRun(victory) {
  state.running = false;
  state.gameOver = true;
  state.victory = victory;
  audio.setPlaying(false);
  audio.setOverdrive(false);
  const overlay = document.getElementById('end-overlay');
  document.getElementById('end-tag').textContent = victory ? 'LIVE BROADCAST CHAMPION!' : 'BROADCAST TERMINATED';
  document.getElementById('end-title').innerHTML = victory ? 'TOTAL <span>VICTORY</span>' : 'GAME <span>OVER</span>';
  document.getElementById('end-stats').innerHTML = `
    <div class="end-stat-box"><div class="k">FINAL SCORE</div><div class="v">${String(Math.floor(state.score)).padStart(8, '0')}</div></div>
    <div class="end-stat-box"><div class="k">HOSTILES SHREDDED</div><div class="v">${state.kills}</div></div>
    <div class="end-stat-box"><div class="k">ROOMS CLEARED</div><div class="v">${state.roomsCleared} / 7</div></div>
    <div class="end-stat-box"><div class="k">PEAK MULTIPLIER</div><div class="v">x${state.combo}</div></div>
  `;
  overlay.classList.remove('hidden');
}

function startNewGame() {
  audio.init();
  enemyMgr.clearAll();
  projectiles.clearAll();
  clearPickups();

  // Reset rooms & props
  for (const r of worldMap.rooms.values()) {
    r.discovered = r.id === 'central';
    r.cleared = false;
    r.active = false;
    r.currentWave = 0;
    worldMap.setRoomLocked(r.id, false);
  }
  for (const pr of worldMap.props) {
    pr.alive = true;
    pr.hp = pr.maxHp;
    pr.mesh.visible = true;
  }

  state.running = true;
  state.gameOver = false;
  state.victory = false;
  state.score = 0;
  state.kills = 0;
  state.roomsCleared = 0;
  state.combo = 1;
  state.comboTimer = 0;
  state.overdriveTimer = 0;
  state.currentRoomId = 'central';
  state.waveSpawnQueue = [];
  selectWeapon(0);

  Object.assign(state.player, {
    x: 0, z: 3, hp: 10, maxHp: 10,
    fireCooldown: 0, invuln: 0.5,
    dashCharges: 3, dashTime: 0
  });

  // Scatter initial iconic HoloCubes & Gold stacks in Central Coliseum (just like Image 1!)
  spawnPickup('overdrive', 9.5, 2.5);
  spawnPickup('shield', -9.2, 6.2);
  spawnPickup('cash', -7.5, 8.8);
  spawnPickup('cash', -12.2, 5.5);

  document.getElementById('start-overlay').classList.add('hidden');
  document.getElementById('end-overlay').classList.add('hidden');
  hud.show();

  startRoomEncounter(worldMap.rooms.get('central'));
}

document.getElementById('btn-start').addEventListener('click', startNewGame);
document.getElementById('btn-restart').addEventListener('click', startNewGame);

function handleResize() {
  const { w, h } = viewSize();
  updateCameraRig();
  renderer.setSize(w, h);
  composer.setSize(w, h);
}
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => { setTimeout(handleResize, 120); setTimeout(handleResize, 450); });
if (window.visualViewport) window.visualViewport.addEventListener('resize', handleResize);

// Audio / fullscreen HUD buttons
const audioBtn = document.getElementById('btn-audio');
function refreshAudioBtn() {
  if (!audioBtn) return;
  const off = !audio.bgmEnabled || audio.muted;
  audioBtn.textContent = off ? '🔇' : '🔊';
  audioBtn.classList.toggle('off', off);
}
audioBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.init();
  audio.toggleBgm();
  refreshAudioBtn();
});
document.getElementById('btn-fullscreen')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const el = document.documentElement;
  try {
    if (!document.fullscreenElement && el.requestFullscreen) {
      const p = el.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.then) p.then(() => { screen.orientation?.lock?.('portrait').catch(() => {}); }).catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  } catch (_) { /* fullscreen unsupported */ }
});
// Keep the music button icon in sync with the M key (master mute)
window.addEventListener('keydown', (e) => { if (e.code === 'KeyM') setTimeout(refreshAudioBtn, 0); });

// Debug/Verification hook
window.__SMASH_TV__ = {
  start: startNewGame,
  selectWeapon,
  dash: triggerDash,
  getState: () => ({
    running: state.running,
    fps: state.fps,
    score: state.score,
    combo: state.combo,
    weapon: WEAPONS[state.weaponIdx].id,
    room: state.currentRoomId,
    enemies: enemyMgr.enemies.length,
    bossHp: enemyMgr.boss ? enemyMgr.boss.hp : null,
    player: { x: state.player.x, z: state.player.z, hp: state.player.hp },
    heroScreen: (() => { const v = new THREE.Vector3(state.player.x, 1, state.player.z).project(camera); return [Math.round((v.x * 0.5 + 0.5) * 1000) / 10, Math.round((-v.y * 0.5 + 0.5) * 1000) / 10]; })(),
    dashCount: state.dashCount || 0,
    portrait: camRig.portrait,
    touchUI: controls.touchEnabled,
    audio: audio.getDebugState()
  }),
  jumpToRoom: (roomId) => {
    const r = worldMap.rooms.get(roomId);
    if (!r) return false;
    enemyMgr.clearAll();
    projectiles.clearAll();
    state.waveSpawnQueue = [];
    for (const rm of worldMap.rooms.values()) {
      if (rm.id !== roomId) {
        rm.active = false;
        worldMap.setRoomLocked(rm.id, false);
      }
    }
    state.player.x = r.cx;
    state.player.z = r.cz + 7;
    state.currentRoomId = r.id;
    r.cleared = false;
    r.active = false;
    startRoomEncounter(r);
    camera.position.set(r.cx + CAM_OFFSET.x, CAM_OFFSET.y, r.cz + CAM_OFFSET.z);
    camera.lookAt(r.cx, 0, r.cz);
    return true;
  },
  boostDemoAction: () => {
    state.combo = Math.max(state.combo, 12);
    state.comboTimer = state.comboMax;
    state.score += 254800;
    effects.spawnPopup(state.player.x, 2.8, state.player.z - 2, 'BIG MONEY! x12', '#ffdd33', 26);
  }
};

// Main Loop
let lastTime = performance.now();
const camTarget = new THREE.Vector3();
const camDesiredPos = new THREE.Vector3();

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (rawDt > 0) state.fps = state.fps * 0.92 + (1 / rawDt) * 0.08;

  // Hitstop freeze for heavy impacts
  if (effects.hitstop > 0) {
    effects.hitstop -= rawDt;
    composer.render();
    return;
  }
  const dt = rawDt;
  worldMap.update(dt);

  if (state.running && !state.gameOver) {
    const p = state.player;
    const input = controls.sample(p.x, p.z);
    p.aimAngle = input.aimAngle;

    // Recharge dash (3 charges max)
    if (p.dashCharges < 3) {
      p.dashCharges = Math.min(3, p.dashCharges + dt * 0.72);
    }
    if (p.invuln > 0) p.invuln -= dt;
    if (state.overdriveTimer > 0) state.overdriveTimer -= dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }

    // Player movement (Dash vs Run + Conveyor Speed Boost)
    let moveVx = 0, moveVz = 0;
    if (p.dashTime > 0) {
      p.dashTime -= dt;
      const dashSpd = 34;
      moveVx = p.dashDirX * dashSpd;
      moveVz = p.dashDirZ * dashSpd;
      p.dashGhostTimer -= dt;
      if (p.dashGhostTimer <= 0) {
        p.dashGhostTimer = 0.032;
        effects.spawnDashAfterimage(p.x, p.z, p.aimAngle, p.prevGhostX, p.prevGhostZ);
        p.prevGhostX = p.x;
        p.prevGhostZ = p.z;
      }
    } else {
      const spd = p.speed * (state.overdriveTimer > 0 ? 1.22 : 1.0);
      moveVx = input.moveX * spd;
      moveVz = input.moveZ * spd;
    }

    const boost = worldMap.getSpeedBoostAt(p.x, p.z);
    if (boost) {
      moveVx += boost.x;
      moveVz += boost.z;
    }

    const next = worldMap.resolveMovement(p.x, p.z, moveVx * dt, moveVz * dt, 0.72);
    p.x = next.x;
    p.z = next.z;

    // Run leg animation
    const moving = Math.hypot(moveVx, moveVz) > 0.8;
    if (moving) p.runPhase += dt * 16;
    heroModel.leftLeg.rotation.x = moving ? Math.sin(p.runPhase) * 0.65 : 0;
    heroModel.rightLeg.rotation.x = moving ? -Math.sin(p.runPhase) * 0.65 : 0;
    heroModel.root.position.set(p.x, moving ? Math.abs(Math.sin(p.runPhase)) * 0.1 : 0, p.z);
    heroModel.root.rotation.y = p.aimAngle;
    heroModel.root.visible = !(p.invuln > 0 && Math.floor(now / 50) % 2 === 0 && p.dashTime <= 0);
    heroLight.position.set(p.x, 2.2, p.z);

    // Reticle
    reticleGroup.position.set(input.aimWorld.x, 0.08, input.aimWorld.z);
    reticleGroup.rotation.y += dt * 3;

    // Firing
    if (p.fireCooldown > 0) p.fireCooldown -= dt;
    if (input.firing && p.fireCooldown <= 0) {
      const weap = WEAPONS[state.weaponIdx];
      const rate = weap.fireRate * (state.overdriveTimer > 0 ? 1.45 : 1.0);
      p.fireCooldown = 1 / rate;
      const mx = p.x + Math.sin(p.aimAngle) * 1.45;
      const mz = p.z + Math.cos(p.aimAngle) * 1.45;
      projectiles.fireWeapon(weap, mx, mz, p.aimAngle, state.overdriveTimer > 0, enemyMgr.enemies, onEnemyHit, onPropHit);
    }

    // Room detection & wave spawning
    // Safety net: if the player is ever inside a closed door / invalid spot, push them to safety.
    const safePt = worldMap.unstuckPoint(p.x, p.z, 0.72);
    if (safePt) { p.x = safePt.x; p.z = safePt.z; }

    const room = worldMap.getRoomAt(p.x, p.z);
    if (room) {
      state.currentRoomId = room.id;
      // Only lock the blast doors once the player is clearly inside the room interior
      // (>= ~3.8 units past the inner wall), never while still in the doorway/corridor.
      if (!room.active && !room.cleared && worldMap.isDeepInsideRoom(room, p.x, p.z, 3.8)) {
        startRoomEncounter(room);
        // Extra safety: nudge the player inward if a closing door is anywhere near them.
        if (!worldMap.isDeepInsideRoom(room, p.x, p.z, 0.72 + 1.0) || !worldMap.isWalkable(p.x, p.z, 0.72)) {
          p.x = Math.max(room.cx - room.hw + 4.0, Math.min(room.cx + room.hw - 4.0, p.x));
          p.z = Math.max(room.cz - room.hd + 4.0, Math.min(room.cz + room.hd - 4.0, p.z));
        }
      }
      if (room.active && !room.cleared) {
        if (state.waveSpawnQueue.length > 0) {
          state.waveSpawnTimer -= dt;
          if (state.waveSpawnTimer <= 0 && enemyMgr.enemies.length < 75) {
            state.waveSpawnTimer = 0.28;
            const batch = Math.min(3, state.waveSpawnQueue.length);
            for (let b = 0; b < batch; b++) {
              const type = state.waveSpawnQueue.shift();
              const gate = room.gates[Math.floor(Math.random() * room.gates.length)];
              const jx = (Math.random() - 0.5) * 2.2;
              const jz = (Math.random() - 0.5) * 2.2;
              enemyMgr.spawn(type, gate.x + jx, gate.z + jz, room.id);
            }
          }
        } else if (enemyMgr.enemies.length === 0) {
          if (room.currentWave < room.waves) {
            queueWaveForRoom(room, room.currentWave + 1);
          } else {
            room.cleared = true;
            room.active = false;
            state.roomsCleared++;
            worldMap.setRoomLocked(room.id, false);
            audio.playRoomClear();
            effects.spawnPopup(room.cx, 3.0, room.cz, 'ROOM CLEARED! GATES OPEN!', '#44ffaa', 26);
            spawnPickup('medkit', room.cx - 2, room.cz);
            spawnPickup('prize', room.cx + 2, room.cz);
            if (room.isBoss) {
              setTimeout(() => endRun(true), 1200);
            }
          }
        }
      }
    }

    // Update Pickups (with magnetic pull when close or dashing!)
    for (let i = state.pickups.length - 1; i >= 0; i--) {
      const pk = state.pickups[i];
      pk.age += dt;
      pk.mesh.rotation.y += dt * 2.8;
      if (pk.kind === 'overdrive' || pk.kind === 'shield') {
        pk.mesh.position.y = 0.75 + Math.sin(pk.age * 4) * 0.16;
      }
      const dx = p.x - pk.x;
      const dz = p.z - pk.z;
      const dist = Math.hypot(dx, dz);
      const magnetR = p.dashTime > 0 ? 9.5 : 4.2;
      if (dist < magnetR && dist > 0.1) {
        const pull = (p.dashTime > 0 ? 22 : 12) * dt;
        pk.x += (dx / dist) * pull;
        pk.z += (dz / dist) * pull;
        pk.mesh.position.x = pk.x;
        pk.mesh.position.z = pk.z;
      }
      if (dist < 1.35) {
        scene.remove(pk.mesh);
        state.pickups.splice(i, 1);
        audio.playPickup(pk.kind);
        if (pk.kind === 'cash') {
          const val = 500 * state.combo;
          state.score += val;
          effects.spawnPopup(p.x, 2.2, p.z, `+$${val}`, '#ffdd33', 18);
        } else if (pk.kind === 'prize') {
          const val = 2500 * state.combo;
          state.score += val;
          effects.spawnPopup(p.x, 2.5, p.z, 'BIG MONEY!', '#ffdd33', 24);
        } else if (pk.kind === 'medkit') {
          p.hp = Math.min(p.maxHp, p.hp + 3);
          effects.spawnPopup(p.x, 2.4, p.z, '+3 HP!', '#44ff88', 22);
        } else if (pk.kind === 'overdrive') {
          state.overdriveTimer = 8.0;
          effects.spawnPopup(p.x, 2.6, p.z, 'OVERDRIVE!', '#00f5ff', 25);
        } else {
          p.invuln = Math.max(p.invuln, 3.5);
          p.dashCharges = 3;
          effects.spawnPopup(p.x, 2.6, p.z, 'PHASE SHIELD!', '#ff22cc', 24);
        }
      }
    }

    // Update Projectiles & Enemies
    projectiles.update(dt, enemyMgr.enemies, p, onEnemyHit, onPropHit, handleExplosion, onPlayerHurt);
    enemyMgr.update(dt, p, onPlayerHurt);
    effects.update(dt);

    // Smooth camera tracking biased cleanly toward room center (frames arena just like Image 1!)
    const curRoom = worldMap.rooms.get(state.currentRoomId);
    const focusX = curRoom ? p.x * camRig.focusPX + curRoom.cx * (1 - camRig.focusPX) : p.x;
    const focusZ = curRoom ? p.z * camRig.focusPZ + curRoom.cz * (1 - camRig.focusPZ) : p.z;
    const shake = effects.getShakeOffset();
    const lookZ = focusZ + camRig.lookShiftZ;
    camDesiredPos.set(focusX + CAM_DIR.x * camRig.dist + shake.x, CAM_DIR.y * camRig.dist + shake.y, lookZ + CAM_DIR.z * camRig.dist + shake.z);
    camera.position.lerp(camDesiredPos, 1 - Math.pow(0.002, dt));
    camTarget.set(focusX, 0, lookZ);
    camera.lookAt(camTarget);

    // Music state: boss track in the Grand Boss Stage while the Overlord lives; overdrive arp layer
    const bossFight = state.currentRoomId === 'boss_stage' && enemyMgr.boss && enemyMgr.boss.alive;
    audio.setTrack(bossFight ? 'boss' : 'arena');
    audio.setOverdrive(state.overdriveTimer > 0);

    // Aim guide line
    const showAim = controls.touchEnabled || controls.usingStickAim;
    aimLine.visible = showAim;
    if (showAim) {
      const pos = aimLine.geometry.attributes.position;
      const ax = Math.sin(p.aimAngle), az = Math.cos(p.aimAngle);
      pos.setXYZ(0, p.x + ax * 1.4, 0.12, p.z + az * 1.4);
      pos.setXYZ(1, p.x + ax * 6.2, 0.12, p.z + az * 6.2);
      pos.needsUpdate = true;
    }

    // Move directional light shadow frustum with current room
    dirLight.position.set(focusX + 14, 34, focusZ + 18);
    dirLight.target.position.set(focusX, 0, focusZ);
    dirLight.target.updateMatrixWorld();

    hud.update({
      hp: p.hp,
      maxHp: p.maxHp,
      dashCharges: p.dashCharges,
      score: state.score,
      combo: state.combo,
      comboTimer: state.comboTimer,
      comboMax: state.comboMax,
      overdriveTimer: state.overdriveTimer,
      currentRoom: curRoom,
      enemies: enemyMgr.enemies,
      boss: enemyMgr.boss,
      worldMap,
      player: p,
      fps: state.fps
    });
  } else {
    // Gentle studio orbit on start screen
    const t = now * 0.00025;
    const k = camRig.dist / CAM_OFFSET.length();
    camera.position.set(Math.sin(t) * 6, 25 * k, (20 + Math.cos(t) * 3) * k + camRig.lookShiftZ * 0.5);
    camera.lookAt(0, 0, camRig.lookShiftZ * 0.5);
    if (state.gameOver) audio.setTrack('arena');
  }

  composer.render();
}

requestAnimationFrame(animate);
