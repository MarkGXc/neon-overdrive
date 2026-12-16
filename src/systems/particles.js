/**
 * ParticleSystem — Pooled/capped neon particles, rings, lightning bolts, beams,
 * ghost trails, floating damage text, and screen shake.
 */
export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.bolts = [];
    this.beams = [];
    this.ghosts = [];
    this.texts = [];

    this.shakeMag = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeEnabled = true;

    this.maxParticles = 420;
    this.maxTexts = 80;
  }

  clear() {
    this.particles.length = 0;
    this.rings.length = 0;
    this.bolts.length = 0;
    this.beams.length = 0;
    this.ghosts.length = 0;
    this.texts.length = 0;
    this.shakeMag = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  shake(amount) {
    if (!this.shakeEnabled) return;
    this.shakeMag = Math.min(22, Math.max(this.shakeMag, amount));
  }

  burst(x, y, color, count = 8, speedMin = 60, speedMax = 220, size = 3, life = 0.4) {
    const budget = Math.min(count, Math.max(0, this.maxParticles - this.particles.length));
    for (let i = 0; i < budget; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        color,
        size: size * (0.65 + Math.random() * 0.7),
        life: life * (0.65 + Math.random() * 0.6),
        maxLife: life
      });
    }
  }

  spark(x, y, vx, vy, color, size = 2.5, life = 0.28) {
    if (this.particles.length >= this.maxParticles) return;
    this.particles.push({ x, y, vx, vy, color, size, life, maxLife: life });
  }

  ring(x, y, maxRadius, color, duration = 0.35, lineWidth = 4, fillAlpha = 0.14) {
    this.rings.push({
      x,
      y,
      radius: 8,
      maxRadius,
      color,
      life: duration,
      maxLife: duration,
      lineWidth,
      fillAlpha
    });
  }

  bolt(x1, y1, x2, y2, color = '#ff2a85', width = 2.6, duration = 0.22) {
    const pts = [];
    const steps = 6;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    pts.push({ x: x1, y: y1 });
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const jitter = (Math.random() - 0.5) * Math.min(34, len * 0.16);
      pts.push({
        x: x1 + dx * t + nx * jitter,
        y: y1 + dy * t + ny * jitter
      });
    }
    pts.push({ x: x2, y: y2 });
    this.bolts.push({ pts, color, width, life: duration, maxLife: duration });
  }

  beam(x1, y1, x2, y2, color = '#ffbe0b', width = 18, duration = 0.24) {
    this.beams.push({ x1, y1, x2, y2, color, width, life: duration, maxLife: duration });
  }

  ghost(x, y, angle, shape, color, duration = 0.26) {
    this.ghosts.push({ x, y, angle, shape, color, life: duration, maxLife: duration });
  }

  floatText(x, y, text, color = '#ffffff', size = 14, duration = 0.65) {
    if (this.texts.length >= this.maxTexts) {
      this.texts.shift();
    }
    this.texts.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y - 8,
      vy: -52,
      text: String(text),
      color,
      size,
      life: duration,
      maxLife: duration
    });
  }

  update(dt) {
    // Screen shake decay
    if (this.shakeMag > 0.15) {
      this.shakeMag *= Math.pow(0.001, dt);
      const a = Math.random() * Math.PI * 2;
      this.shakeX = Math.cos(a) * this.shakeMag;
      this.shakeY = Math.sin(a) * this.shakeMag;
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.08, dt);
      p.vy *= Math.pow(0.08, dt);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - prog, 3);
      r.radius = r.maxRadius * eased;
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life -= dt;
      if (this.bolts[i].life <= 0) this.bolts.splice(i, 1);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].life -= dt;
      if (this.ghosts[i].life <= 0) this.ghosts.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.25, dt);
    }
  }
}
