import { WEAPONS } from './weapons.js';
import { ROOM_PITCH_X, ROOM_PITCH_Z } from './worldMap.js';

const WEAPON_SVGS = {
  minigun: `<svg width="42" height="30" viewBox="0 0 42 30" fill="none"><rect x="4" y="9" width="14" height="12" rx="2" stroke="#00f0ff" stroke-width="2"/><line x1="18" y1="11" x2="39" y2="11" stroke="#00f0ff" stroke-width="2.5"/><line x1="18" y1="15" x2="39" y2="15" stroke="#00f0ff" stroke-width="2.5"/><line x1="18" y1="19" x2="39" y2="19" stroke="#00f0ff" stroke-width="2.5"/><rect x="27" y="8" width="4" height="14" fill="#00f0ff"/></svg>`,
  scattergun: `<svg width="42" height="30" viewBox="0 0 42 30" fill="none"><rect x="4" y="11" width="24" height="8" rx="1.5" stroke="#ffaa22" stroke-width="2.2"/><path d="M29 10L39 6M29 15L40 15M29 20L39 24" stroke="#ffdd55" stroke-width="2.2"/></svg>`,
  rail: `<svg width="42" height="30" viewBox="0 0 42 30" fill="none"><rect x="3" y="10" width="22" height="10" stroke="#44ffff" stroke-width="2"/><line x1="25" y1="15" x2="41" y2="15" stroke="#ffffff" stroke-width="3"/><line x1="25" y1="15" x2="41" y2="15" stroke="#00f5ff" stroke-width="6" stroke-opacity="0.45"/></svg>`,
  missiles: `<svg width="42" height="30" viewBox="0 0 42 30" fill="none"><path d="M7 11H28L36 15L28 19H7V11Z" stroke="#ff6622" stroke-width="2.2"/><path d="M5 9L10 11M5 21L10 19" stroke="#ffaa22" stroke-width="2.2"/></svg>`,
  sawblade: `<svg width="42" height="30" viewBox="0 0 42 30" fill="none"><circle cx="21" cy="15" r="9" stroke="#ff22cc" stroke-width="2.5" stroke-dasharray="5 3"/><circle cx="21" cy="15" r="3" fill="#ffffff"/></svg>`
};

export class HudManager {
  constructor(onWeaponClick) {
    this.hudEl = document.getElementById('hud');
    this.hpPipsEl = document.getElementById('hp-pips');
    this.dashPipsEl = document.getElementById('dash-pips');
    this.scoreEl = document.getElementById('score-display');
    this.comboEl = document.getElementById('combo-display');
    this.comboFillEl = document.getElementById('combo-bar-fill');
    this.overdriveEl = document.getElementById('overdrive-badge');
    this.roomBannerEl = document.getElementById('room-banner');
    this.waveStatusEl = document.getElementById('wave-status');
    this.bossHudEl = document.getElementById('boss-hud');
    this.bossSegsEl = document.getElementById('boss-hp-segments');
    this.weaponIconEl = document.getElementById('weapon-icon-box');
    this.weaponNameEl = document.getElementById('weapon-name');
    this.weaponHotbarEl = document.getElementById('weapon-hotbar');
    this.fpsEl = document.getElementById('fps-badge');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.hpPips = [];
    for (let i = 0; i < 10; i++) {
      const d = document.createElement('div');
      d.className = 'pip filled';
      this.hpPipsEl.appendChild(d);
      this.hpPips.push(d);
    }

    this.dashPips = [];
    for (let i = 0; i < 6; i++) {
      const d = document.createElement('div');
      d.className = 'pip filled';
      this.dashPipsEl.appendChild(d);
      this.dashPips.push(d);
    }

    this.bossSegs = [];
    for (let i = 0; i < 20; i++) {
      const d = document.createElement('div');
      d.className = 'boss-seg filled';
      this.bossSegsEl.appendChild(d);
      this.bossSegs.push(d);
    }

    this.slotEls = [];
    WEAPONS.forEach((w, idx) => {
      const slot = document.createElement('div');
      slot.className = 'weap-slot' + (idx === 0 ? ' active' : '');
      slot.dataset.idx = String(idx);
      const LONG = { minigun: 'MINIGUN', scattergun: 'SHOTGUN', rail: 'RAIL', missiles: 'MISSILE', sawblade: 'SAW' };
      slot.innerHTML = `<span class="slot-key">${idx + 1}</span><span class="slot-short">${w.short}</span><span class="slot-long">${LONG[w.id] || w.short}</span>`;
      slot.addEventListener('click', () => onWeaponClick(idx));
      this.weaponHotbarEl.appendChild(slot);
      this.slotEls.push(slot);
    });

    this.setWeapon(0);
  }

  show() { this.hudEl.classList.remove('hidden'); }
  hide() { this.hudEl.classList.add('hidden'); }

  setWeapon(idx) {
    const w = WEAPONS[idx];
    this.weaponNameEl.textContent = w.name;
    this.weaponNameEl.style.color = w.color;
    this.weaponIconEl.innerHTML = WEAPON_SVGS[w.id] || '';
    this.slotEls.forEach((el, i) => el.classList.toggle('active', i === idx));
  }

  update(state) {
    const {
      hp, maxHp, dashCharges, score, combo, comboTimer, comboMax,
      overdriveTimer, currentRoom, enemies, boss, worldMap, player, fps
    } = state;

    // HP Pips
    const filledHp = Math.ceil((hp / maxHp) * 10);
    for (let i = 0; i < 10; i++) {
      this.hpPips[i].classList.toggle('filled', i < filledHp);
    }

    // DASH 6 segments (3 charges * 2 segments)
    const filledDash = Math.floor(dashCharges * 2);
    for (let i = 0; i < 6; i++) {
      this.dashPips[i].classList.toggle('filled', i < filledDash);
      this.dashPips[i].classList.toggle('charging', i === filledDash && dashCharges < 3);
    }

    this.scoreEl.textContent = String(Math.floor(score)).padStart(8, '0');
    this.comboEl.textContent = `x${combo}`;
    this.comboFillEl.style.width = `${Math.max(0, Math.min(100, (comboTimer / comboMax) * 100))}%`;
    this.overdriveEl.classList.toggle('hidden', overdriveTimer <= 0);

    if (currentRoom) {
      this.roomBannerEl.textContent = currentRoom.name;
      if (currentRoom.cleared) {
        this.waveStatusEl.textContent = 'ROOM CLEARED · PROCEED THROUGH OPEN GATES';
        this.waveStatusEl.style.color = '#44ffaa';
      } else {
        this.waveStatusEl.textContent = `WAVE ${currentRoom.currentWave} / ${currentRoom.waves} · ${enemies.length} HOSTILES`;
        this.waveStatusEl.style.color = '#ffdd66';
      }
    }

    if (boss && boss.alive) {
      this.bossHudEl.classList.remove('hidden');
      const segs = Math.ceil((boss.hp / boss.maxHp) * 20);
      for (let i = 0; i < 20; i++) {
        this.bossSegs[i].classList.toggle('filled', i < segs);
      }
    } else {
      this.bossHudEl.classList.add('hidden');
    }

    this.fpsEl.textContent = `${Math.round(fps)} FPS`;
    this.updateDashButton(dashCharges);
    this._drawMinimap(worldMap, player, enemies, currentRoom);
  }

  _drawMinimap(worldMap, player, enemies, currentRoom) {
    const ctx = this.minimapCtx;
    const W = this.minimapCanvas.width;
    const H = this.minimapCanvas.height;
    ctx.clearRect(0, 0, W, H);

    // Subtle dark radar grid
    ctx.fillStyle = 'rgba(6, 10, 18, 0.9)';
    ctx.fillRect(0, 0, W, H);

    const scale = 1.02;
    const offX = W / 2;
    const offY = H * 0.78;
    const toMapX = (wx) => offX + wx * scale;
    const toMapY = (wz) => offY + wz * scale;

    // Draw corridors
    ctx.fillStyle = 'rgba(255, 34, 187, 0.45)';
    for (const c of worldMap.corridors) {
      const x1 = toMapX(c.minX);
      const y1 = toMapY(c.minZ);
      const x2 = toMapX(c.maxX);
      const y2 = toMapY(c.maxZ);
      ctx.fillRect(x1, y1, Math.max(2, x2 - x1), Math.max(2, y2 - y1));
    }

    // Draw rooms
    for (const room of worldMap.rooms.values()) {
      const x = toMapX(room.cx - room.hw);
      const y = toMapY(room.cz - room.hd);
      const rw = room.hw * 2 * scale;
      const rh = room.hd * 2 * scale;

      const isCur = currentRoom && currentRoom.id === room.id;
      ctx.fillStyle = isCur
        ? 'rgba(0, 232, 255, 0.20)'
        : room.cleared
          ? 'rgba(34, 255, 136, 0.14)'
          : room.isBoss
            ? 'rgba(255, 34, 80, 0.22)'
            : 'rgba(255, 34, 187, 0.08)';
      ctx.fillRect(x, y, rw, rh);

      ctx.strokeStyle = isCur
        ? '#00f0ff'
        : room.isBoss
          ? '#ff4466'
          : room.theme === 'vault'
            ? '#ffdd33'
            : '#ff22bb';
      ctx.lineWidth = isCur ? 2 : 1.3;
      ctx.strokeRect(x, y, rw, rh);

      if (room.isBoss) {
        ctx.fillStyle = '#ff5577';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BOSS', toMapX(room.cx), toMapY(room.cz) + 3);
      } else if (room.theme === 'vault' && !room.cleared) {
        ctx.fillStyle = '#ffdd33';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('$$$', toMapX(room.cx), toMapY(room.cz) + 3);
      }
    }

    // Enemy red dots
    ctx.fillStyle = '#ff3355';
    for (const e of enemies) {
      if (!e.alive) continue;
      const ex = toMapX(e.x);
      const ey = toMapY(e.z);
      ctx.fillRect(ex - 1.5, ey - 1.5, e.type === 'boss' ? 5 : 3, e.type === 'boss' ? 5 : 3);
    }

    // Player glowing cyan diamond (Image 1!)
    const px = toMapX(player.x);
    const py = toMapY(player.z);
    ctx.fillStyle = '#00f5ff';
    ctx.beginPath();
    ctx.moveTo(px, py - 4.5);
    ctx.lineTo(px + 4, py);
    ctx.lineTo(px, py + 4.5);
    ctx.lineTo(px - 4, py);
    ctx.closePath();
    ctx.fill();
  }
}

HudManager.prototype.updateDashButton = function (charges) {
  if (!this.dashRing) {
    this.dashRing = document.getElementById('dash-ring-fill');
    this.dashDots = Array.from(document.querySelectorAll('#dash-charge-dots i'));
    this.dashBtnEl = document.getElementById('touch-dash-btn');
    if (this.dashRing) {
      this.dashCirc = 2 * Math.PI * 32;
      this.dashRing.style.strokeDasharray = String(this.dashCirc);
    }
  }
  if (!this.dashRing) return;
  const frac = Math.max(0, Math.min(1, charges / 3));
  this.dashRing.style.strokeDashoffset = String(this.dashCirc * (1 - frac));
  const full = Math.floor(charges + 0.001);
  this.dashDots.forEach((d, i) => d.classList.toggle('on', i < full));
  if (this.dashBtnEl) this.dashBtnEl.classList.toggle('empty', charges < 1);
};
