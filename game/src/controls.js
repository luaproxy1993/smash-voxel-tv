import * as THREE from 'three';

export function isTouchLayoutWanted() {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const hasTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  const narrowPortrait = window.innerWidth <= 820 && window.innerHeight > window.innerWidth;
  return Boolean(coarse || hasTouch || narrowPortrait);
}

/**
 * True twin-stick controls:
 *  - Keyboard + mouse, Gamepad API (unchanged desktop behaviour)
 *  - Floating multi-touch dual sticks: left half = MOVE, right half = AIM + AUTO-FIRE,
 *    plus DASH button and weapon strip taps, each tracked by its own touch identifier.
 */
export class TwinStickControls {
  constructor(canvas, camera, onWeaponSelect, onDash, onMute) {
    this.canvas = canvas;
    this.camera = camera;
    this.onWeaponSelect = onWeaponSelect;
    this.onDash = onDash;
    this.onMute = onMute;

    this.keys = new Set();
    this.mouseDown = false;
    this.autoFire = false;
    this.mouseNdc = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.aimWorld = new THREE.Vector3(0, 0, 5);
    this.usingStickAim = false;
    this.stickAimX = 0;
    this.stickAimZ = 1;
    this.lastStickAimAngle = 0;
    this.hasStickAim = false;

    // Touch virtual sticks
    this.touchMove = { x: 0, z: 0 };
    this.touchAim = { x: 0, z: 0, active: false, firing: false };
    this.prevPadButtons = [];
    this.touchEnabled = false;
    this.stickRadius = 52;

    this._bindEvents();
    this._setupTouch();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        this.onDash();
      }
      if (code === 'Digit1') this.onWeaponSelect(0);
      if (code === 'Digit2') this.onWeaponSelect(1);
      if (code === 'Digit3') this.onWeaponSelect(2);
      if (code === 'Digit4') this.onWeaponSelect(3);
      if (code === 'Digit5') this.onWeaponSelect(4);
      if (code === 'KeyQ') this.onWeaponSelect('prev');
      if (code === 'KeyE') this.onWeaponSelect('next');
      if (code === 'KeyF') this.autoFire = !this.autoFire;
      if (code === 'KeyM') this.onMute();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.usingStickAim = false;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 0) this.mouseDown = true;
      if (e.button === 2) this.onWeaponSelect('next');
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > 4) {
        this.onWeaponSelect(e.deltaY > 0 ? 'next' : 'prev');
      }
    }, { passive: true });
  }

  _setupTouch() {
    this.layer = document.getElementById('touch-controls');
    if (!this.layer) return;
    this.sticks = {
      left: {
        el: document.getElementById('stick-left'),
        knob: document.querySelector('#stick-left .stick-knob'),
        id: null, ox: 0, oy: 0
      },
      right: {
        el: document.getElementById('stick-right'),
        knob: document.querySelector('#stick-right .stick-knob'),
        id: null, ox: 0, oy: 0
      }
    };
    this.dashBtn = document.getElementById('touch-dash-btn');
    this.dashTouchId = null;
    this.weaponTouchIds = new Map();

    const refresh = () => this.setTouchVisible(isTouchLayoutWanted());
    refresh();
    window.addEventListener('resize', refresh);
    window.addEventListener('orientationchange', refresh);

    // Any first touch on a non-touch desktop with a touchscreen reveals controls
    window.addEventListener('touchstart', () => {
      if (!this.touchEnabled) this.setTouchVisible(true);
    }, { passive: true, capture: true });

    const opts = { passive: false };
    window.addEventListener('touchstart', (e) => this._onTouchStart(e), opts);
    window.addEventListener('touchmove', (e) => this._onTouchMove(e), opts);
    window.addEventListener('touchend', (e) => this._onTouchEnd(e), opts);
    window.addEventListener('touchcancel', (e) => this._onTouchEnd(e), opts);

    // Block gesture zoom / long-press menus on the play surface
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => { if (this.touchEnabled) e.preventDefault(); });
    document.addEventListener('contextmenu', (e) => {
      if (this.touchEnabled && e.target && e.target.closest && e.target.closest('#game-root')) e.preventDefault();
    });
  }

  setTouchVisible(on) {
    this.touchEnabled = on;
    document.body.classList.toggle('touch-ui', on);
    if (this.layer) this.layer.classList.toggle('hidden', !on);
    if (!on) this._releaseAll();
    else this._resetStickVisual('left'), this._resetStickVisual('right');
  }

  _releaseAll() {
    for (const side of ['left', 'right']) {
      this.sticks[side].id = null;
      this._resetStickVisual(side);
    }
    this.touchMove.x = 0; this.touchMove.z = 0;
    this.touchAim.active = false; this.touchAim.firing = false;
    this.dashTouchId = null;
  }

  _isInteractiveTarget(target) {
    if (!target || !target.closest) return false;
    return Boolean(target.closest('button, .weap-slot, .hud-icon-btn, .modal-overlay, a, input'));
  }

  _stickHome(side) {
    const el = this.sticks[side].el;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
  }

  _placeStick(side, x, y) {
    const s = this.sticks[side];
    const w = window.innerWidth, h = window.innerHeight;
    const pad = this.stickRadius + 14;
    const half = w / 2;
    let cx = Math.max(pad, Math.min(w - pad, x));
    let cy = Math.max(h * 0.36, Math.min(h - pad, y));
    if (side === 'left') cx = Math.min(cx, half - 8);
    else cx = Math.max(cx, half + 8);
    s.ox = cx; s.oy = cy;
    s.el.style.left = `${cx}px`;
    s.el.style.top = `${cy}px`;
    s.el.style.right = 'auto';
    s.el.style.bottom = 'auto';
    s.el.classList.add('active');
    s.knob.style.transform = 'translate(0px, 0px)';
  }

  _resetStickVisual(side) {
    const s = this.sticks && this.sticks[side];
    if (!s || !s.el) return;
    s.el.classList.remove('active', 'firing');
    s.el.style.left = '';
    s.el.style.top = '';
    s.el.style.right = '';
    s.el.style.bottom = '';
    s.knob.style.transform = 'translate(0px, 0px)';
  }

  _updateStick(side, t) {
    const s = this.sticks[side];
    let dx = t.clientX - s.ox;
    let dy = t.clientY - s.oy;
    const R = this.stickRadius;
    let d = Math.hypot(dx, dy);
    // Floating follow: if the thumb drags beyond the ring, drag the base along
    if (d > R * 1.35) {
      const pull = d - R * 1.35;
      s.ox += (dx / d) * pull;
      s.oy += (dy / d) * pull;
      const w = window.innerWidth, h = window.innerHeight, pad = R + 10;
      s.ox = Math.max(pad * 0.6, Math.min(w - pad * 0.6, s.ox));
      s.oy = Math.max(h * 0.3, Math.min(h - pad * 0.6, s.oy));
      s.el.style.left = `${s.ox}px`;
      s.el.style.top = `${s.oy}px`;
      dx = t.clientX - s.ox;
      dy = t.clientY - s.oy;
      d = Math.hypot(dx, dy);
    }
    const kx = d > R ? (dx / d) * R : dx;
    const ky = d > R ? (dy / d) * R : dy;
    s.knob.style.transform = `translate(${kx}px, ${ky}px)`;
    const nx = dx / R, ny = dy / R;
    const mag = Math.min(1, Math.hypot(nx, ny));
    if (side === 'left') {
      if (mag < 0.1) { this.touchMove.x = 0; this.touchMove.z = 0; }
      else {
        // rescale past deadzone for smooth ramp
        const k = ((mag - 0.1) / 0.9) / mag;
        this.touchMove.x = nx * k;
        this.touchMove.z = ny * k;
      }
    } else {
      this.touchAim.active = true;
      const fire = mag > 0.18;
      this.touchAim.firing = fire;
      s.el.classList.toggle('firing', fire);
      if (mag > 0.12) {
        this.touchAim.x = dx / (d || 1);
        this.touchAim.z = dy / (d || 1);
        this.usingStickAim = true;
        this.hasStickAim = true;
        this.lastStickAimAngle = Math.atan2(this.touchAim.x, this.touchAim.z);
      }
    }
  }

  _onTouchStart(e) {
    if (!this.touchEnabled) return;
    const gameplay = !document.getElementById('hud').classList.contains('hidden');
    for (const t of e.changedTouches) {
      const target = document.elementFromPoint(t.clientX, t.clientY) || t.target;

      // DASH button (independent id)
      if (target && target.closest && target.closest('#touch-dash-btn')) {
        e.preventDefault();
        this.dashTouchId = t.identifier;
        this.dashBtn.classList.add('pressed');
        this.onDash();
        continue;
      }
      // Weapon strip / HUD buttons: handle on touchstart for zero-latency switching
      const slot = target && target.closest ? target.closest('.weap-slot') : null;
      if (slot) {
        e.preventDefault();
        const idx = Number(slot.dataset.idx);
        if (!Number.isNaN(idx)) this.onWeaponSelect(idx);
        this.weaponTouchIds.set(t.identifier, true);
        continue;
      }
      if (this._isInteractiveTarget(target)) {
        // Let buttons (start, audio, fullscreen) receive their normal click
        continue;
      }
      if (!gameplay) continue;

      const side = t.clientX < window.innerWidth / 2 ? 'left' : 'right';
      const s = this.sticks[side];
      if (s.id !== null) continue; // this stick already owned by another finger
      e.preventDefault();
      s.id = t.identifier;
      this._placeStick(side, t.clientX, t.clientY);
      if (side === 'right') {
        // Touch down on aim stick: keep last aim direction, don't fire until dragged past deadzone
        this.touchAim.active = true;
        this.touchAim.firing = false;
      }
      this._updateStick(side, t);
    }
  }

  _onTouchMove(e) {
    if (!this.touchEnabled) return;
    for (const t of e.changedTouches) {
      for (const side of ['left', 'right']) {
        if (this.sticks[side].id === t.identifier) {
          e.preventDefault();
          this._updateStick(side, t);
        }
      }
    }
  }

  _onTouchEnd(e) {
    if (!this.touchEnabled) return;
    for (const t of e.changedTouches) {
      for (const side of ['left', 'right']) {
        const s = this.sticks[side];
        if (s.id === t.identifier) {
          s.id = null;
          this._resetStickVisual(side);
          if (side === 'left') { this.touchMove.x = 0; this.touchMove.z = 0; }
          else { this.touchAim.active = false; this.touchAim.firing = false; }
        }
      }
      if (this.dashTouchId === t.identifier) {
        this.dashTouchId = null;
        this.dashBtn.classList.remove('pressed');
      }
      this.weaponTouchIds.delete(t.identifier);
    }
  }

  sample(playerX, playerZ) {
    let mx = 0, mz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    // Touch move
    if (Math.hypot(this.touchMove.x, this.touchMove.z) > 0.02) {
      mx = this.touchMove.x;
      mz = this.touchMove.z;
    }

    let firing = this.mouseDown || this.autoFire;
    let aimAngle = Math.atan2(this.stickAimX, this.stickAimZ);

    // Gamepad API (True Dual-Stick!)
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    if (pad) {
      const dead = 0.18;
      if (Math.hypot(pad.axes[0], pad.axes[1]) > dead) {
        mx = pad.axes[0];
        mz = pad.axes[1];
      }
      const rx = pad.axes[2] || 0;
      const ry = pad.axes[3] || 0;
      if (Math.hypot(rx, ry) > 0.24) {
        this.usingStickAim = true;
        this.stickAimX = rx;
        this.stickAimZ = ry;
        firing = true;
      }
      if (pad.buttons[7]?.pressed) firing = true; // RT
      const dashNow = Boolean(pad.buttons[6]?.pressed || pad.buttons[0]?.pressed); // LT / A
      const lbNow = Boolean(pad.buttons[4]?.pressed);
      const rbNow = Boolean(pad.buttons[5]?.pressed);
      if (dashNow && !this.prevPadButtons[0]) this.onDash();
      if (lbNow && !this.prevPadButtons[4]) this.onWeaponSelect('prev');
      if (rbNow && !this.prevPadButtons[5]) this.onWeaponSelect('next');
      this.prevPadButtons[0] = dashNow;
      this.prevPadButtons[4] = lbNow;
      this.prevPadButtons[5] = rbNow;
    }

    if (this.touchAim.active) {
      this.usingStickAim = true;
      if (this.touchAim.firing) {
        this.stickAimX = this.touchAim.x;
        this.stickAimZ = this.touchAim.z;
        firing = true;
      } else if (this.hasStickAim) {
        this.stickAimX = Math.sin(this.lastStickAimAngle);
        this.stickAimZ = Math.cos(this.lastStickAimAngle);
      }
    } else if (this.touchEnabled && this.hasStickAim && this.usingStickAim) {
      // Keep facing last touch-aim direction after release
      this.stickAimX = Math.sin(this.lastStickAimAngle);
      this.stickAimZ = Math.cos(this.lastStickAimAngle);
    }

    if (!this.usingStickAim) {
      this.raycaster.setFromCamera(this.mouseNdc, this.camera);
      this.raycaster.ray.intersectPlane(this.groundPlane, this.aimWorld);
      aimAngle = Math.atan2(this.aimWorld.x - playerX, this.aimWorld.z - playerZ);
    } else {
      aimAngle = Math.atan2(this.stickAimX, this.stickAimZ);
      this.aimWorld.set(playerX + Math.sin(aimAngle) * 7, 0, playerZ + Math.cos(aimAngle) * 7);
    }

    const mLen = Math.hypot(mx, mz);
    if (mLen > 1) { mx /= mLen; mz /= mLen; }

    return { moveX: mx, moveZ: mz, aimAngle, firing, aimWorld: this.aimWorld };
  }
}
