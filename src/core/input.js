/**
 * InputManager — Unified Keyboard (WASD/Arrows + Space/Shift) and Mobile Touch
 * (left-half floating virtual joystick + right dash button).
 */
export class InputManager {
  constructor(canvas, onUserGesture = null) {
    this.canvas = canvas;
    this.onUserGesture = onUserGesture;

    this.keys = new Set();
    this.dashQueued = false;
    this.pauseQueued = false;
    this.choiceQueued = -1; // 0, 1, 2 for keyboard 1/2/3

    // Floating virtual joystick state (in CSS pixels relative to canvas)
    this.joystick = {
      active: false,
      pointerId: null,
      originX: 0,
      originY: 0,
      currX: 0,
      currY: 0,
      dx: 0,
      dy: 0,
      maxRadius: 56
    };

    // Visual ripple for right-half screen dash taps
    this.dashRipples = [];

    this.isTouchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    this.moveX = 0;
    this.moveY = 0;
    this.enabled = false;

    this._bindEvents();
  }

  _notifyGesture() {
    if (this.onUserGesture) {
      this.onUserGesture();
    }
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this._notifyGesture();
      const code = e.code;

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        if (this.enabled) e.preventDefault();
      }

      if (code === 'Escape' || code === 'KeyP') {
        this.pauseQueued = true;
      }

      if (code === 'Digit1' || code === 'Numpad1') this.choiceQueued = 0;
      if (code === 'Digit2' || code === 'Numpad2') this.choiceQueued = 1;
      if (code === 'Digit3' || code === 'Numpad3') this.choiceQueued = 2;

      if ((code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') && !this.keys.has(code)) {
        this.dashQueued = true;
      }

      this.keys.add(code);
    }, { passive: false });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.reset();
    });

    // Pointer events for responsive multi-touch joystick on canvas
    this.canvas.addEventListener('pointerdown', (e) => {
      this._notifyGesture();
      if (!this.enabled) return;
      if (e.pointerType === 'touch') {
        this.isTouchDevice = true;
      }
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Left half of screen = locked-origin virtual joystick; Right half = tap anywhere to Phase Dash!
      if (x <= rect.width * 0.5) {
        if (!this.joystick.active) {
          this.joystick.active = true;
          this.joystick.pointerId = e.pointerId;
          this.joystick.originX = x;
          this.joystick.originY = y;
          this.joystick.currX = x;
          this.joystick.currY = y;
          this.joystick.dx = 0;
          this.joystick.dy = 0;
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch (_) {
            // ignore if capture not supported
          }
        }
      } else {
        this.dashQueued = true;
        this.dashRipples.push({ x, y, life: 0.28, maxLife: 0.28 });
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.joystick.active || e.pointerId !== this.joystick.pointerId) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      let vx = x - this.joystick.originX;
      let vy = y - this.joystick.originY;
      const dist = Math.hypot(vx, vy);
      const maxR = this.joystick.maxRadius;

      if (dist > maxR) {
        // Keep joystick origin strictly locked while finger remains down
        const nx = vx / dist;
        const ny = vy / dist;
        vx = nx * maxR;
        vy = ny * maxR;
      }

      this.joystick.currX = this.joystick.originX + vx;
      this.joystick.currY = this.joystick.originY + vy;

      if (dist < 6) {
        this.joystick.dx = 0;
        this.joystick.dy = 0;
      } else {
        const mag = Math.min(1, dist / maxR);
        this.joystick.dx = (vx / (Math.hypot(vx, vy) || 1)) * mag;
        this.joystick.dy = (vy / (Math.hypot(vx, vy) || 1)) * mag;
      }
    });

    const releasePointer = (e) => {
      if (this.joystick.active && e.pointerId === this.joystick.pointerId) {
        this.joystick.active = false;
        this.joystick.pointerId = null;
        this.joystick.dx = 0;
        this.joystick.dy = 0;
      }
    };

    this.canvas.addEventListener('pointerup', releasePointer);
    this.canvas.addEventListener('pointercancel', releasePointer);
  }

  triggerDash() {
    this._notifyGesture();
    this.dashQueued = true;
  }

  consumeDash() {
    const val = this.dashQueued;
    this.dashQueued = false;
    return val;
  }

  consumePause() {
    const val = this.pauseQueued;
    this.pauseQueued = false;
    return val;
  }

  consumeChoice() {
    const val = this.choiceQueued;
    this.choiceQueued = -1;
    return val;
  }

  reset() {
    this.keys.clear();
    this.dashQueued = false;
    this.joystick.active = false;
    this.joystick.pointerId = null;
    this.joystick.dx = 0;
    this.joystick.dy = 0;
    this.moveX = 0;
    this.moveY = 0;
  }

  update() {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;

    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      this.moveX = kx / len;
      this.moveY = ky / len;
    } else if (this.joystick.active) {
      this.moveX = this.joystick.dx;
      this.moveY = this.joystick.dy;
    } else {
      this.moveX = 0;
      this.moveY = 0;
    }
  }
}
