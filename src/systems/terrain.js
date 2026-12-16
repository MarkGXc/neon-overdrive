/**
 * TerrainSystem v2.0 — Distinct per-stage tactical terrain & interactive traps:
 * - Neon Grid: Retractable Laser Spikes, Speed Boost Pads, Data Pillars
 * - Laser Foundry: Erupting Molten Flame Vents, Directional Conveyor Belts, Blast Walls
 * - Void Sector: Linked Twin Phase Portals (A <-> B), Corrosive Void Fissures, Obsidian Monoliths
 * - All Stages: Destructible Supply Crates (drop Heals / Magnet / Coins / Overdrive Buff!)
 */
export class TerrainSystem {
  constructor() {
    this.chunkSize = 580;
    this.stageId = 'neon_grid';
    this.seed = 101;
    this.cache = new Map();
    this.brokenCrates = new Set();
    this.time = 0;
  }

  reset(stage) {
    this.stageId = stage ? stage.id : 'neon_grid';
    this.seed = this.stageId === 'neon_grid' ? 101 : (this.stageId === 'laser_foundry' ? 307 : 719);
    this.cache.clear();
    this.brokenCrates.clear();
    this.time = 0;
  }

  update(dt) {
    this.time += dt;
  }

  _hash(a, b, c) {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647 + this.seed * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  /**
   * Computes current phase of a cyclic trap ('dormant' | 'warn' | 'active').
   */
  getTrapState(trap) {
    const t = (this.time + trap.phaseOffset) % trap.cycle;
    if (t < trap.dormantDur) return { state: 'dormant', progress: t / trap.dormantDur };
    if (t < trap.dormantDur + trap.warnDur) {
      return { state: 'warn', progress: (t - trap.dormantDur) / trap.warnDur };
    }
    return {
      state: 'active',
      progress: (t - trap.dormantDur - trap.warnDur) / trap.activeDur
    };
  }

  getChunk(cx, cy) {
    const key = `${cx},${cy}`;
    let chunk = this.cache.get(key);
    if (chunk) return chunk;

    if (this.cache.size > 72) {
      const firstKey = this.cache.keys().next().value;
      this.cache.delete(firstKey);
    }

    const cs = this.chunkSize;
    const ox = cx * cs;
    const oy = cy * cs;
    const isOriginChunk = cx === 0 && cy === 0;

    const obstacles = [];
    const pads = [];
    const traps = [];
    const portals = [];
    const conveyors = [];
    const crates = [];
    const decals = [];

    const labelIdx = Math.abs((cx * 7 + cy * 13) % 99);
    const prefix = this.stageId === 'neon_grid' ? 'GRID' : (this.stageId === 'laser_foundry' ? 'FORGE' : 'VOID');
    decals.push({
      kind: 'plate',
      x: ox + 40,
      y: oy + 40,
      w: cs - 80,
      h: cs - 80,
      label: isOriginChunk ? 'LAUNCH PAD // 00' : `${prefix}-${String(labelIdx).padStart(2, '0')}`
    });

    const traceY = oy + Math.floor(this._hash(cx, cy, 1) * 4 + 1) * (cs / 6);
    const traceX = ox + Math.floor(this._hash(cx, cy, 2) * 4 + 1) * (cs / 6);
    decals.push({ kind: 'conduit', x1: ox, y1: traceY, x2: ox + cs, y2: traceY });
    decals.push({ kind: 'conduit', x1: traceX, y1: oy, x2: traceX, y2: oy + cs });

    if (!isOriginChunk) {
      // 1. Solid Tactical Cover (1-2 obstacles per chunk)
      const count = this._hash(cx, cy, 10) > 0.35 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const rx = ox + 105 + this._hash(cx, cy, 20 + i * 5) * (cs - 210);
        const ry = oy + 105 + this._hash(cx, cy, 21 + i * 5) * (cs - 210);
        if (Math.hypot(rx, ry) < 260) continue;
        if (obstacles.some((o) => Math.hypot(o.x - rx, o.y - ry) < 175)) continue;

        const isWall = this._hash(cx, cy, 22 + i * 5) > 0.5;
        if (isWall) {
          const horiz = this._hash(cx, cy, 23 + i * 5) > 0.5;
          const w = horiz ? 118 : 34;
          const h = horiz ? 34 : 118;
          obstacles.push({ shape: 'rect', x: rx, y: ry, w, h, hw: w * 0.5, hh: h * 0.5, style: this.stageId });
        } else {
          const r = 30 + Math.floor(this._hash(cx, cy, 24 + i * 5) * 16);
          obstacles.push({ shape: 'circle', x: rx, y: ry, radius: r, style: this.stageId });
        }
      }

      const clearOfObstacles = (x, y, margin = 95) =>
        !obstacles.some((o) => Math.hypot(o.x - x, o.y - y) < margin);

      // 2. Stage-Specific Signature Terrain Mechanics!
      if (this.stageId === 'neon_grid') {
        // Retractable Floor Spikes (地刺阵列)
        const spikeCount = this._hash(cx, cy, 30) > 0.25 ? 2 : 1;
        for (let i = 0; i < spikeCount; i++) {
          const sx = ox + 90 + this._hash(cx, cy, 31 + i * 4) * (cs - 180);
          const sy = oy + 90 + this._hash(cx, cy, 32 + i * 4) * (cs - 180);
          if (Math.hypot(sx, sy) < 240 || !clearOfObstacles(sx, sy, 92)) continue;
          traps.push({
            kind: 'spikes',
            x: sx,
            y: sy,
            hw: 44,
            hh: 44,
            dormantDur: 2.5,
            warnDur: 0.9,
            activeDur: 1.4,
            cycle: 4.8,
            phaseOffset: this._hash(cx, cy, 33 + i * 4) * 4.8,
            damage: 20
          });
        }
        // Speed Boost Pad
        if (this._hash(cx, cy, 40) > 0.45) {
          const px = ox + 95 + this._hash(cx, cy, 41) * (cs - 190);
          const py = oy + 95 + this._hash(cx, cy, 42) * (cs - 190);
          if (clearOfObstacles(px, py, 95)) {
            pads.push({ x: px, y: py, radius: 44, kind: 'boost', angle: Math.floor(this._hash(cx, cy, 43) * 4) * (Math.PI / 2) });
          }
        }
      } else if (this.stageId === 'laser_foundry') {
        // Erupting Molten Flame Vents (喷火熔炉口)
        const ventCount = this._hash(cx, cy, 30) > 0.3 ? 2 : 1;
        for (let i = 0; i < ventCount; i++) {
          const vx = ox + 95 + this._hash(cx, cy, 31 + i * 4) * (cs - 190);
          const vy = oy + 95 + this._hash(cx, cy, 32 + i * 4) * (cs - 190);
          if (Math.hypot(vx, vy) < 240 || !clearOfObstacles(vx, vy, 98)) continue;
          traps.push({
            kind: 'flame_vent',
            x: vx,
            y: vy,
            radius: 54,
            dormantDur: 2.8,
            warnDur: 0.95,
            activeDur: 1.45,
            cycle: 5.2,
            phaseOffset: this._hash(cx, cy, 33 + i * 4) * 5.2,
            damage: 24
          });
        }
        // Directional Conveyor Belt (工业传送带)
        if (this._hash(cx, cy, 45) > 0.32) {
          const bx = ox + 120 + this._hash(cx, cy, 46) * (cs - 240);
          const by = oy + 120 + this._hash(cx, cy, 47) * (cs - 240);
          if (clearOfObstacles(bx, by, 105)) {
            const dirIdx = Math.floor(this._hash(cx, cy, 48) * 4);
            const horiz = dirIdx < 2;
            const sign = dirIdx % 2 === 0 ? 1 : -1;
            conveyors.push({
              x: bx,
              y: by,
              w: horiz ? 170 : 54,
              h: horiz ? 54 : 170,
              hw: horiz ? 85 : 27,
              hh: horiz ? 27 : 85,
              vx: horiz ? sign * 125 : 0,
              vy: horiz ? 0 : sign * 125
            });
          }
        }
      } else {
        // Void Sector: Linked Twin Phase Portals (成对相位传送门 A <-> B)
        if (this._hash(cx, cy, 50) > 0.44) {
          const ax = ox + 100 + this._hash(cx, cy, 51) * 140;
          const ay = oy + 100 + this._hash(cx, cy, 52) * 140;
          const bx = ox + cs - 100 - this._hash(cx, cy, 53) * 140;
          const by = oy + cs - 100 - this._hash(cx, cy, 54) * 140;
          if (clearOfObstacles(ax, ay, 82) && clearOfObstacles(bx, by, 82)) {
            portals.push({ id: `${cx},${cy},A`, x: ax, y: ay, targetX: bx, targetY: by, radius: 30, pairColor: '#00ff9d' });
            portals.push({ id: `${cx},${cy},B`, x: bx, y: by, targetX: ax, targetY: ay, radius: 30, pairColor: '#e040fb' });
          }
        }
        // Corrosive Void Rift Fissures (虚空腐蚀裂隙)
        const riftX = ox + 110 + this._hash(cx, cy, 56) * (cs - 220);
        const riftY = oy + 110 + this._hash(cx, cy, 57) * (cs - 220);
        if (Math.hypot(riftX, riftY) > 250 && clearOfObstacles(riftX, riftY, 95)) {
          traps.push({
            kind: 'void_rift',
            x: riftX,
            y: riftY,
            radius: 56,
            dormantDur: 2.2,
            warnDur: 0.85,
            activeDur: 2.15,
            cycle: 5.2,
            phaseOffset: this._hash(cx, cy, 58) * 5.2,
            damage: 18
          });
        }
      }

      // 3. Destructible Supply Crate (可打碎补给箱)
      if (this._hash(cx, cy, 65) > 0.38) {
        const crId = `${cx},${cy}`;
        if (!this.brokenCrates.has(crId)) {
          const crX = ox + 85 + this._hash(cx, cy, 66) * (cs - 170);
          const crY = oy + 85 + this._hash(cx, cy, 67) * (cs - 170);
          if (clearOfObstacles(crX, crY, 80)) {
            crates.push({ id: crId, x: crX, y: crY, radius: 17, hp: 38, maxHp: 38, hitFlash: 0, broken: false });
          }
        }
      }
    }

    chunk = { cx, cy, obstacles, pads, traps, portals, conveyors, crates, decals };
    this.cache.set(key, chunk);
    return chunk;
  }

  getVisibleChunks(camX, camY, halfW, halfH) {
    const cs = this.chunkSize;
    const minCx = Math.floor((camX - halfW) / cs);
    const maxCx = Math.floor((camX + halfW) / cs);
    const minCy = Math.floor((camY - halfH) / cs);
    const maxCy = Math.floor((camY + halfH) / cs);
    const list = [];
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        list.push(this.getChunk(cx, cy));
      }
    }
    return list;
  }

  getActiveCratesNear(x, y, radius) {
    const cs = this.chunkSize;
    const minCx = Math.floor((x - radius) / cs);
    const maxCx = Math.floor((x + radius) / cs);
    const minCy = Math.floor((y - radius) / cs);
    const maxCy = Math.floor((y + radius) / cs);
    const out = [];
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const ch = this.getChunk(cx, cy);
        for (let i = 0; i < ch.crates.length; i++) {
          const c = ch.crates[i];
          if (!c.broken) out.push(c);
        }
      }
    }
    return out;
  }

  damageCrate(crate, dmg) {
    if (crate.broken) return false;
    crate.hp -= dmg;
    crate.hitFlash = 0.14;
    if (crate.hp <= 0) {
      crate.broken = true;
      this.brokenCrates.add(crate.id);
      return true;
    }
    return false;
  }

  resolveCircle(entity) {
    const cs = this.chunkSize;
    const cx = Math.floor(entity.x / cs);
    const cy = Math.floor(entity.y / cs);

    for (let ox = cx - 1; ox <= cx + 1; ox++) {
      for (let oy = cy - 1; oy <= cy + 1; oy++) {
        const chunk = this.getChunk(ox, oy);
        const obs = chunk.obstacles;
        for (let i = 0; i < obs.length; i++) {
          const o = obs[i];
          if (o.shape === 'circle') {
            const dx = entity.x - o.x;
            const dy = entity.y - o.y;
            const minD = entity.radius + o.radius;
            const dSq = dx * dx + dy * dy;
            if (dSq < minD * minD) {
              const d = Math.sqrt(dSq) || 0.001;
              const overlap = minD - d;
              entity.x += (dx / d) * overlap;
              entity.y += (dy / d) * overlap;
            }
          } else {
            const closestX = Math.max(o.x - o.hw, Math.min(entity.x, o.x + o.hw));
            const closestY = Math.max(o.y - o.hh, Math.min(entity.y, o.y + o.hh));
            const dx = entity.x - closestX;
            const dy = entity.y - closestY;
            const dSq = dx * dx + dy * dy;
            if (dSq < entity.radius * entity.radius) {
              if (dSq > 0.0001) {
                const d = Math.sqrt(dSq);
                const overlap = entity.radius - d;
                entity.x += (dx / d) * overlap;
                entity.y += (dy / d) * overlap;
              } else {
                const penX = o.hw + entity.radius - Math.abs(entity.x - o.x);
                const penY = o.hh + entity.radius - Math.abs(entity.y - o.y);
                if (penX < penY) entity.x += entity.x >= o.x ? penX : -penX;
                else entity.y += entity.y >= o.y ? penY : -penY;
              }
            }
          }
        }
      }
    }
  }

  /**
   * Returns obstacle hit info + approximate surface normal (nx, ny) for wall ricochets!
   */
  hitsObstacle(x, y, radius = 4) {
    const cs = this.chunkSize;
    const cx = Math.floor(x / cs);
    const cy = Math.floor(y / cs);

    for (let ox = cx - 1; ox <= cx + 1; ox++) {
      for (let oy = cy - 1; oy <= cy + 1; oy++) {
        const chunk = this.getChunk(ox, oy);
        const obs = chunk.obstacles;
        for (let i = 0; i < obs.length; i++) {
          const o = obs[i];
          if (o.shape === 'circle') {
            const dx = x - o.x;
            const dy = y - o.y;
            const r = o.radius + radius;
            const dSq = dx * dx + dy * dy;
            if (dSq <= r * r) {
              const d = Math.sqrt(dSq) || 1;
              return { obstacle: o, nx: dx / d, ny: dy / d };
            }
          } else {
            const closestX = Math.max(o.x - o.hw, Math.min(x, o.x + o.hw));
            const closestY = Math.max(o.y - o.hh, Math.min(y, o.y + o.hh));
            const dx = x - closestX;
            const dy = y - closestY;
            const dSq = dx * dx + dy * dy;
            if (dSq <= radius * radius) {
              if (dSq > 0.0001) {
                const d = Math.sqrt(dSq);
                return { obstacle: o, nx: dx / d, ny: dy / d };
              }
              const penX = o.hw - Math.abs(x - o.x);
              const penY = o.hh - Math.abs(y - o.y);
              return penX < penY
                ? { obstacle: o, nx: x >= o.x ? 1 : -1, ny: 0 }
                : { obstacle: o, nx: 0, ny: y >= o.y ? 1 : -1 };
            }
          }
        }
      }
    }
    return null;
  }

  getFloorInteractions(x, y, radius = 14) {
    const cs = this.chunkSize;
    const cx = Math.floor(x / cs);
    const cy = Math.floor(y / cs);
    const chunk = this.getChunk(cx, cy);

    let pad = null;
    for (let i = 0; i < chunk.pads.length; i++) {
      const p = chunk.pads[i];
      if ((x - p.x) ** 2 + (y - p.y) ** 2 <= p.radius * p.radius) {
        pad = p;
        break;
      }
    }

    let conveyor = null;
    for (let i = 0; i < chunk.conveyors.length; i++) {
      const c = chunk.conveyors[i];
      if (Math.abs(x - c.x) <= c.hw + radius * 0.4 && Math.abs(y - c.y) <= c.hh + radius * 0.4) {
        conveyor = c;
        break;
      }
    }

    let activeTrap = null;
    for (let i = 0; i < chunk.traps.length; i++) {
      const tr = chunk.traps[i];
      const st = this.getTrapState(tr);
      if (st.state !== 'active') continue;
      if (tr.kind === 'spikes') {
        if (Math.abs(x - tr.x) <= tr.hw + radius * 0.35 && Math.abs(y - tr.y) <= tr.hh + radius * 0.35) {
          activeTrap = tr;
          break;
        }
      } else {
        const r = tr.radius + radius * 0.35;
        if ((x - tr.x) ** 2 + (y - tr.y) ** 2 <= r * r) {
          activeTrap = tr;
          break;
        }
      }
    }

    let portal = null;
    for (let i = 0; i < chunk.portals.length; i++) {
      const pt = chunk.portals[i];
      const r = pt.radius + radius * 0.3;
      if ((x - pt.x) ** 2 + (y - pt.y) ** 2 <= r * r) {
        portal = pt;
        break;
      }
    }

    return { pad, conveyor, activeTrap, portal };
  }
}
