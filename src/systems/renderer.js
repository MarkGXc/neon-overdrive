/**
 * NeonRenderer v2.0 — High-craft cyberpunk renderer featuring:
 * - Distinct per-stage traps (Spikes, Flame Vents, Conveyor Belts, Twin Portals, Void Rifts, Crates)
 * - Tactile hit-juice: scale squash/pop + white damage-drain HP bars on ALL damaged enemies
 * - Unmistakable enemy archetypes (Dasher laser aim, Shooter charge ring, Tank riot-shield, Bomber blast ring)
 * - Boss Phase 2 overdrive aura & Forge-IX interruptible Regen shield ring
 * - Sleek Corner Mini-Radar showing terrain, crates, enemies, elites, chests, EMP beacons & Boss!
 */
export class NeonRenderer {
  constructor() {
    this.time = 0;
  }

  renderMenuBackground(ctx, width, height, stage, dt) {
    this.time += dt;
    const theme = stage ? stage.theme : {
      bg: '#050814',
      grid: 'rgba(0, 245, 255, 0.09)',
      gridAccent: 'rgba(0, 245, 255, 0.22)',
      ambient: '#00f5ff',
      danger: '#ff2a85'
    };

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);
    this._drawParallaxBackdrop(ctx, width, height, this.time * 42, this.time * 24, theme);

    const gridSize = 64;
    const offX = (this.time * 36) % gridSize;
    const offY = (this.time * 22) % gridSize;

    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -offX; x < width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = -offY; y < height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    const grad = ctx.createRadialGradient(width * 0.5, height * 0.48, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.65);
    grad.addColorStop(0, `${theme.ambient}22`);
    grad.addColorStop(0.55, `${theme.danger}0c`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  renderGame(ctx, width, height, zoom, state) {
    const { combat, enemies, particles, input, stage, terrain } = state;
    const player = combat.player;
    this.time += 1 / 60;

    const theme = stage.theme;
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);

    const camX = player.x + particles.shakeX;
    const camY = player.y + particles.shakeY;

    this._drawParallaxBackdrop(ctx, width, height, camX * 0.25, camY * 0.25, theme);

    ctx.save();
    ctx.translate(width * 0.5, height * 0.5);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    const halfW = (width * 0.5) / zoom + 140;
    const halfH = (height * 0.5) / zoom + 140;

    // 1. Grid
    this._drawGrid(ctx, camX, camY, halfW, halfH, theme);

    // 2. Terrain Floor, Conveyors, Traps, Portals & Boost Pads
    const chunks = terrain ? terrain.getVisibleChunks(camX, camY, halfW, halfH) : [];
    this._drawTerrainFloor(ctx, chunks, theme, terrain);

    // 3. Dynamic Stage Hazards
    this._drawHazards(ctx, enemies.hazards, camX, camY, halfW, halfH);

    // 4. Pickups
    this._drawPickups(ctx, enemies.pickups, camX, camY, halfW, halfH);

    // 5. Dash Ghosts
    for (const g of particles.ghosts) {
      const a = g.life / g.maxLife;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      ctx.globalAlpha = a * 0.5;
      this._traceMechShape(ctx, g.shape, 17);
      ctx.fillStyle = g.color;
      ctx.fill();
      ctx.restore();
    }

    // 6. Shockwave Rings
    for (const r of particles.rings) {
      const a = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(2, r.radius), 0, Math.PI * 2);
      ctx.fillStyle = r.color;
      ctx.globalAlpha = a * r.fillAlpha;
      ctx.fill();
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * a;
      ctx.globalAlpha = a * 0.9;
      ctx.stroke();
      ctx.restore();
    }

    // 7. Solid Obstacles & Destructible Supply Crates
    this._drawTerrainObstaclesAndCrates(ctx, chunks, theme);

    // 8. Enemies & Multi-Phase Bosses
    this._drawEnemies(ctx, enemies.enemies, player, camX, camY, halfW, halfH);

    // 9. Player Hero Mech & Orbit Drones
    this._drawPlayer(ctx, player, combat);

    // 10. Friendly Lasers, Beams, Bolts & Particles (Additive Glow)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this._drawFriendlyProjectiles(ctx, combat.projectiles);
    this._drawBeamsAndBolts(ctx, particles.beams, particles.bolts);
    this._drawParticles(ctx, particles.particles);
    ctx.restore();

    // 11. High-Contrast Enemy Bullets (Normal Blend)
    this._drawEnemyBullets(ctx, enemies.enemyBullets, camX, camY, halfW, halfH);

    // 12. Floating Damage Numbers
    this._drawFloatingTexts(ctx, particles.texts);

    ctx.restore();

    // 13. Offscreen Indicators
    this._drawOffscreenIndicators(ctx, width, height, zoom, camX, camY, enemies);

    // 14. Sleek Corner Mini-Radar!
    this._drawMiniRadar(ctx, width, height, player, enemies, terrain, theme);

    // 15. Touch Virtual Joystick & Right-Half Dash Tap Ripples
    if (input.joystick.active) {
      this._drawJoystick(ctx, input.joystick);
    }
    if (input.dashRipples && input.dashRipples.length > 0) {
      for (let i = input.dashRipples.length - 1; i >= 0; i--) {
        const rp = input.dashRipples[i];
        rp.life -= 1 / 60;
        if (rp.life <= 0) {
          input.dashRipples.splice(i, 1);
          continue;
        }
        const prog = 1 - rp.life / rp.maxLife;
        ctx.save();
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 14 + prog * 34, 0, Math.PI * 2);
        ctx.strokeStyle = '#00f5ff';
        ctx.globalAlpha = (1 - prog) * 0.85;
        ctx.lineWidth = 2.5 * (1 - prog);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 16. Damage Vignette
    if (player.hitFlash > 0 || player.hp / player.maxHp < 0.28) {
      const intensity = player.hitFlash > 0 ? 0.35 : (0.16 + Math.sin(this.time * 7) * 0.08);
      const vg = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.28, width * 0.5, height * 0.5, width * 0.65);
      vg.addColorStop(0, 'rgba(255,0,60,0)');
      vg.addColorStop(1, `rgba(255,20,85,${intensity.toFixed(3)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);
    }
  }

  _drawParallaxBackdrop(ctx, width, height, px, py, theme) {
    const tile = 220;
    const startX = -((px % tile) + tile) % tile - tile;
    const startY = -((py % tile) + tile) % tile - tile;

    ctx.save();
    for (let x = startX; x < width + tile; x += tile) {
      for (let y = startY; y < height + tile; y += tile) {
        const ix = Math.round((x + px) / tile);
        const iy = Math.round((y + py) / tile);
        const h = Math.abs(Math.sin(ix * 12.9898 + iy * 78.233) * 43758.5453) % 1;

        if (h > 0.45) {
          ctx.strokeStyle = `${theme.ambient}18`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x + 80, y + 80, 26 + h * 34, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (h < 0.55) {
          ctx.fillStyle = `${theme.danger}16`;
          ctx.fillRect(x + 130, y + 40, 48, 12);
          ctx.fillStyle = `${theme.ambient}22`;
          ctx.fillRect(x + 134, y + 44, 14, 4);
        }
        ctx.fillStyle = `${theme.ambient}44`;
        ctx.fillRect(x + h * 180, y + ((h * 97) % 1) * 180, 2.5, 2.5);
      }
    }
    ctx.restore();
  }

  _drawGrid(ctx, camX, camY, halfW, halfH, theme) {
    const cell = 72;
    const startX = Math.floor((camX - halfW) / cell) * cell;
    const endX = camX + halfW;
    const startY = Math.floor((camY - halfH) / cell) * cell;
    const endY = camY + halfH;

    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += cell) {
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = startY; y <= endY; y += cell) {
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();

    const major = cell * 4;
    const mStartX = Math.floor((camX - halfW) / major) * major;
    const mStartY = Math.floor((camY - halfH) / major) * major;
    ctx.strokeStyle = theme.gridAccent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = mStartX; x <= endX; x += major) {
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = mStartY; y <= endY; y += major) {
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();
  }

  _drawTerrainFloor(ctx, chunks, theme, terrain) {
    ctx.save();
    for (const chunk of chunks) {
      // Floor plates & circuit lines
      for (const d of chunk.decals) {
        if (d.kind === 'plate') {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
          ctx.fillRect(d.x, d.y, d.w, d.h);
          ctx.strokeStyle = `${theme.ambient}22`;
          ctx.lineWidth = 1.2;
          ctx.strokeRect(d.x, d.y, d.w, d.h);

          const c = 16;
          ctx.strokeStyle = `${theme.ambient}55`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y + c); ctx.lineTo(d.x, d.y); ctx.lineTo(d.x + c, d.y);
          ctx.moveTo(d.x + d.w - c, d.y); ctx.lineTo(d.x + d.w, d.y); ctx.lineTo(d.x + d.w, d.y + c);
          ctx.moveTo(d.x, d.y + d.h - c); ctx.lineTo(d.x, d.y + d.h); ctx.lineTo(d.x + c, d.y + d.h);
          ctx.moveTo(d.x + d.w - c, d.y + d.h); ctx.lineTo(d.x + d.w, d.y + d.h); ctx.lineTo(d.x + d.w, d.y + d.h - c);
          ctx.stroke();

          ctx.font = '700 11px ui-monospace, Consolas, monospace';
          ctx.fillStyle = `${theme.ambient}48`;
          ctx.textAlign = 'left';
          ctx.fillText(d.label, d.x + 12, d.y + 20);
        } else if (d.kind === 'conduit') {
          ctx.strokeStyle = `${theme.ambient}18`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(d.x1, d.y1);
          ctx.lineTo(d.x2, d.y2);
          ctx.stroke();
        }
      }

      // Directional Conveyor Belts (Laser Foundry)
      for (const belt of chunk.conveyors) {
        ctx.save();
        ctx.translate(belt.x, belt.y);
        ctx.fillStyle = 'rgba(42, 22, 16, 0.85)';
        ctx.fillRect(-belt.hw, -belt.hh, belt.w, belt.h);
        ctx.strokeStyle = '#ffbe0b';
        ctx.lineWidth = 2;
        ctx.strokeRect(-belt.hw, -belt.hh, belt.w, belt.h);

        const horiz = belt.vx !== 0;
        const angle = Math.atan2(belt.vy, belt.vx);
        ctx.rotate(angle);
        const span = horiz ? belt.hw : belt.hh;
        const step = 22;
        const shift = (this.time * 95) % step;
        ctx.strokeStyle = 'rgba(255, 190, 11, 0.72)';
        ctx.lineWidth = 3;
        for (let pos = -span + 10 + shift; pos < span - 8; pos += step) {
          ctx.beginPath();
          ctx.moveTo(pos - 7, -11);
          ctx.lineTo(pos + 5, 0);
          ctx.lineTo(pos - 7, 11);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Stage Floor Traps (Spikes / Flame Vents / Void Rifts)
      for (const tr of chunk.traps) {
        const st = terrain.getTrapState(tr);
        ctx.save();
        ctx.translate(tr.x, tr.y);

        if (tr.kind === 'spikes') {
          // Retractable Cyber Laser Spikes!
          ctx.fillStyle = st.state === 'active'
            ? 'rgba(255, 23, 68, 0.25)'
            : (st.state === 'warn' ? 'rgba(255, 190, 11, 0.22)' : 'rgba(14, 24, 44, 0.82)');
          ctx.fillRect(-tr.hw, -tr.hh, tr.hw * 2, tr.hh * 2);
          ctx.strokeStyle = st.state === 'active' ? '#ff1744' : (st.state === 'warn' ? '#ffbe0b' : 'rgba(0, 245, 255, 0.32)');
          ctx.lineWidth = st.state === 'active' ? 2.8 : 1.6;
          ctx.strokeRect(-tr.hw, -tr.hh, tr.hw * 2, tr.hh * 2);

          // 3x3 spike sockets / erupting neon spikes
          for (let gx = -1; gx <= 1; gx++) {
            for (let gy = -1; gy <= 1; gy++) {
              const sx = gx * 24;
              const sy = gy * 24;
              if (st.state === 'dormant') {
                ctx.fillStyle = 'rgba(0, 245, 255, 0.24)';
                ctx.beginPath();
                ctx.arc(sx, sy, 4, 0, Math.PI * 2);
                ctx.fill();
              } else if (st.state === 'warn') {
                const p = 4 + Math.abs(Math.sin(this.time * 22)) * 4;
                ctx.fillStyle = '#ffbe0b';
                ctx.beginPath();
                ctx.arc(sx, sy, p, 0, Math.PI * 2);
                ctx.fill();
              } else {
                // Sharp glowing crimson laser spike!
                ctx.fillStyle = '#ff1744';
                ctx.beginPath();
                ctx.moveTo(sx, sy - 11);
                ctx.lineTo(sx + 8, sy + 6);
                ctx.lineTo(sx - 8, sy + 6);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(sx, sy - 7);
                ctx.lineTo(sx + 3.5, sy + 3);
                ctx.lineTo(sx - 3.5, sy + 3);
                ctx.closePath();
                ctx.fill();
              }
            }
          }
        } else if (tr.kind === 'flame_vent') {
          // Industrial Molten Flame Vent!
          ctx.beginPath();
          ctx.arc(0, 0, tr.radius, 0, Math.PI * 2);
          ctx.fillStyle = st.state === 'active'
            ? 'rgba(255, 70, 0, 0.42)'
            : (st.state === 'warn' ? 'rgba(255, 190, 11, 0.22)' : 'rgba(32, 14, 12, 0.8)');
          ctx.fill();
          ctx.strokeStyle = st.state === 'active' ? '#ff3d00' : (st.state === 'warn' ? '#ffbe0b' : 'rgba(255, 110, 48, 0.45)');
          ctx.lineWidth = st.state === 'active' ? 3.5 : 2;
          ctx.stroke();

          if (st.state === 'warn') {
            ctx.beginPath();
            ctx.arc(0, 0, tr.radius * st.progress, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffbe0b';
            ctx.stroke();
          } else if (st.state === 'active') {
            const flicker = 0.85 + Math.sin(this.time * 32) * 0.15;
            const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, tr.radius * flicker);
            grad.addColorStop(0, '#fff59d');
            grad.addColorStop(0.5, '#ff6b35');
            grad.addColorStop(1, 'rgba(255, 20, 0, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, tr.radius * flicker, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.strokeStyle = 'rgba(255, 120, 40, 0.35)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-22, 0); ctx.lineTo(22, 0);
            ctx.moveTo(0, -22); ctx.lineTo(0, 22);
            ctx.stroke();
          }
        } else {
          // Corrosive Void Rift Fissure
          ctx.beginPath();
          ctx.arc(0, 0, tr.radius, 0, Math.PI * 2);
          ctx.fillStyle = st.state === 'active'
            ? 'rgba(217, 70, 239, 0.30)'
            : (st.state === 'warn' ? 'rgba(180, 92, 255, 0.18)' : 'rgba(20, 8, 38, 0.65)');
          ctx.fill();
          ctx.strokeStyle = st.state === 'active' ? '#e040fb' : 'rgba(180, 92, 255, 0.4)';
          ctx.lineWidth = st.state === 'active' ? 3 : 1.5;
          ctx.setLineDash(st.state === 'active' ? [] : [8, 6]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
      }

      // Twin Phase Portals (Void Sector)
      if (chunk.portals.length === 2) {
        const [pa, pb] = chunk.portals;
        ctx.save();
        ctx.strokeStyle = 'rgba(0, 255, 157, 0.18)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 10]);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      for (const pt of chunk.portals) {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.fillStyle = `${pt.pairColor}24`;
        ctx.beginPath();
        ctx.arc(0, 0, pt.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(this.time * 3.2);
        ctx.strokeStyle = pt.pairColor;
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, pt.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.rotate(-this.time * 3.2);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('传送门', 0, -pt.radius - 7);
        ctx.restore();
      }

      // Speed Boost Pads
      for (const pad of chunk.pads) {
        ctx.save();
        ctx.translate(pad.x, pad.y);
        const pulse = 0.75 + Math.sin(this.time * 5 + pad.x * 0.02) * 0.25;
        ctx.beginPath();
        ctx.arc(0, 0, pad.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 245, 255, 0.10)';
        ctx.fill();
        ctx.strokeStyle = `rgba(0, 245, 255, ${0.55 * pulse})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.rotate(pad.angle);
        ctx.strokeStyle = '#00ff9d';
        ctx.lineWidth = 3;
        for (let k = -1; k <= 1; k++) {
          const ox = k * 13 + ((this.time * 24) % 13) - 6;
          ctx.beginPath();
          ctx.moveTo(ox - 6, -12);
          ctx.lineTo(ox + 5, 0);
          ctx.lineTo(ox - 6, 12);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // World Origin Launch Pad Emblem
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.strokeStyle = `${theme.ambient}44`;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.restore();
  }

  _drawTerrainObstaclesAndCrates(ctx, chunks, theme) {
    for (const chunk of chunks) {
      for (const o of chunk.obstacles) {
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        if (o.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(6, 8, o.radius + 2, 0, Math.PI * 2);
          ctx.fill();

          this._tracePolygon(ctx, 8, o.radius);
          ctx.fillStyle = o.style === 'laser_foundry' ? '#251412' : (o.style === 'void_sector' ? '#1a0f2e' : '#0f1b33');
          ctx.fill();
          ctx.strokeStyle = theme.ambient;
          ctx.lineWidth = 2.6;
          ctx.stroke();

          this._tracePolygon(ctx, 8, o.radius * 0.64);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
          ctx.fill();
          ctx.strokeStyle = `${theme.ambient}88`;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = o.style === 'laser_foundry' ? '#ffbe0b' : theme.ambient;
          ctx.beginPath();
          ctx.arc(0, 0, o.radius * 0.22, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-o.hw + 6, -o.hh + 8, o.w, o.h);
          ctx.fillStyle = o.style === 'laser_foundry' ? '#2a1612' : (o.style === 'void_sector' ? '#1c1033' : '#101d38');
          ctx.fillRect(-o.hw, -o.hh, o.w, o.h);
          ctx.strokeStyle = theme.ambient;
          ctx.lineWidth = 2.5;
          ctx.strokeRect(-o.hw, -o.hh, o.w, o.h);

          ctx.fillStyle = `${theme.ambient}33`;
          ctx.fillRect(-o.hw + 6, -o.hh + 6, o.w - 12, o.h - 12);
        }
        ctx.restore();
      }

      // Destructible Supply Crates
      for (const cr of chunk.crates) {
        if (cr.broken) continue;
        if (cr.hitFlash > 0) cr.hitFlash -= 1 / 60;
        ctx.save();
        ctx.translate(cr.x, cr.y);
        this._tracePolygon(ctx, 6, cr.radius);
        ctx.fillStyle = cr.hitFlash > 0 ? '#ffffff' : '#261e0c';
        ctx.fill();
        ctx.strokeStyle = '#ffbe0b';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Cross icon inside crate
        ctx.strokeStyle = '#00ff9d';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
        ctx.moveTo(0, -6); ctx.lineTo(0, 6);
        ctx.stroke();

        if (cr.hp < cr.maxHp) {
          ctx.fillStyle = 'rgba(0,0,0,0.75)';
          ctx.fillRect(-16, -cr.radius - 9, 32, 4);
          ctx.fillStyle = '#ffbe0b';
          ctx.fillRect(-16, -cr.radius - 9, 32 * Math.max(0, cr.hp / cr.maxHp), 4);
        }
        ctx.restore();
      }
    }
  }

  _drawHazards(ctx, hazards, camX, camY, halfW, halfH) {
    for (const h of hazards) {
      if (h.type === 'emp_beacon') {
        const pulse = 0.85 + Math.sin(this.time * 6) * 0.15;
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 245, 255, 0.09)';
        ctx.fill();
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = '#00f5ff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.setLineDash([]);

        const pct = Math.min(1, h.charge / h.chargeNeeded);
        if (pct > 0) {
          ctx.beginPath();
          ctx.arc(0, 0, h.radius - 5, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
          ctx.strokeStyle = '#00ff9d';
          ctx.lineWidth = 6;
          ctx.stroke();
        }

        ctx.fillStyle = '#00f5ff';
        ctx.beginPath();
        ctx.arc(0, 0, 12 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e0fbff';
        ctx.fillText(pct > 0 ? `EMP ${Math.round(pct * 100)}%` : 'EMP 信标', 0, -h.radius - 10);
        ctx.restore();
      } else if (h.type === 'laser_grid') {
        ctx.save();
        if (h.warnTimer > 0) {
          const blink = 0.4 + Math.abs(Math.sin(this.time * 18)) * 0.6;
          ctx.strokeStyle = `rgba(255, 190, 11, ${blink})`;
          ctx.lineWidth = 3;
          ctx.setLineDash([14, 10]);
          ctx.beginPath();
          if (h.horizontal) {
            ctx.moveTo(camX - halfW, h.y);
            ctx.lineTo(camX + halfW, h.y);
          } else {
            ctx.moveTo(h.x, camY - halfH);
            ctx.lineTo(h.x, camY + halfH);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = '#ff3b30';
          ctx.lineWidth = h.width * 1.45;
          ctx.beginPath();
          if (h.horizontal) {
            ctx.moveTo(camX - halfW, h.y);
            ctx.lineTo(camX + halfW, h.y);
          } else {
            ctx.moveTo(h.x, camY - halfH);
            ctx.lineTo(h.x, camY + halfH);
          }
          ctx.stroke();
          ctx.strokeStyle = '#fff3b0';
          ctx.lineWidth = h.width * 0.5;
          ctx.stroke();
        }
        ctx.restore();
      } else if (h.type === 'gravity_well') {
        ctx.save();
        ctx.translate(h.x, h.y);
        const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, h.radius);
        grad.addColorStop(0, 'rgba(180, 92, 255, 0.45)');
        grad.addColorStop(0.55, 'rgba(124, 77, 255, 0.14)');
        grad.addColorStop(1, 'rgba(124, 77, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(this.time * 2.4);
        ctx.strokeStyle = 'rgba(217, 70, 239, 0.7)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.arc(0, 0, 34 + k * 42, k * 1.2, k * 1.2 + Math.PI * 0.9);
          ctx.stroke();
        }
        ctx.fillStyle = '#090314';
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d946ef';
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  _drawPickups(ctx, pickups, camX, camY, halfW, halfH) {
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (Math.abs(p.x - camX) > halfW || Math.abs(p.y - camY) > halfH) continue;

      ctx.save();
      ctx.translate(p.x, p.y);
      const bob = Math.sin(this.time * 5 + p.x * 0.05) * 2;
      ctx.translate(0, bob);

      if (p.kind === 'xp') {
        const big = p.value >= 16;
        const med = p.value >= 8;
        const sz = big ? 7.5 : (med ? 5.8 : 4.5);
        ctx.fillStyle = big ? '#38bdf8' : (med ? '#00ff9d' : '#7dd3fc');
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.72, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.72, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'coin') {
        const big = p.value >= 6;
        const med = p.value >= 3;
        const r = big ? 8.5 : (med ? 6.8 : 5.5);
        ctx.fillStyle = big ? '#ff9f1c' : '#ffbe0b';
        ctx.strokeStyle = '#fff8d6';
        ctx.lineWidth = big ? 2 : 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Inner coin shine diamond
        ctx.fillStyle = '#fff8d6';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.48);
        ctx.lineTo(r * 0.35, 0);
        ctx.lineTo(0, r * 0.48);
        ctx.lineTo(-r * 0.35, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'heal') {
        ctx.fillStyle = '#00ff9d';
        ctx.fillRect(-7, -2.5, 14, 5);
        ctx.fillRect(-2.5, -7, 5, 14);
      } else if (p.kind === 'magnet') {
        ctx.strokeStyle = '#00f5ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'overdrive') {
        const pulse = 1 + Math.sin(this.time * 10) * 0.15;
        ctx.scale(pulse, pulse);
        ctx.fillStyle = '#ffbe0b';
        this._traceStar(ctx, 5, 11, 5);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (p.kind === 'chest') {
        const pulse = 1 + Math.sin(this.time * 8) * 0.14;
        ctx.scale(pulse, pulse);
        ctx.fillStyle = 'rgba(255, 190, 11, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();
        this._tracePolygon(ctx, 6, 14);
        ctx.fillStyle = '#ffbe0b';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawEnemies(ctx, enemies, player, camX, camY, halfW, halfH) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      if (!e.isBoss && (Math.abs(e.x - camX) > halfW || Math.abs(e.y - camY) > halfH)) continue;

      ctx.save();
      ctx.translate(e.x, e.y);

      // Dasher Telegraph Aim Sightline!
      if (e.type === 'dasher' && e.lungeWarnTimer > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 60, 0, ${0.55 + Math.abs(Math.sin(this.time * 28)) * 0.45})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(e.lungeAngle) * 260, Math.sin(e.lungeAngle) * 260);
        ctx.stroke();
        ctx.restore();
      }

      // Shooter Charge-up Ring!
      if (e.type === 'shooter' && e.chargeTimer > 0) {
        ctx.save();
        const prog = 1 - e.chargeTimer / 0.55;
        ctx.strokeStyle = '#ff2055';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 14 * (1 - prog * 0.65), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Bomber Blast-Radius Danger Ring when near player!
      if (e.type === 'bomber' && Math.hypot(player.x - e.x, player.y - e.y) < 165) {
        ctx.save();
        const blink = 0.25 + Math.abs(Math.sin(this.time * 18)) * 0.4;
        ctx.fillStyle = `rgba(255, 23, 68, ${blink * 0.35})`;
        ctx.strokeStyle = `rgba(255, 23, 68, ${blink})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, 74, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Boss Telegraphs, Lasers & Forge Regen Channel Shield!
      if (e.isBoss) {
        const beamCount = e.bossId === 'aegis_01' && e.phase === 2 ? 6 : 4;
        if (e.state === 'laser_warn') {
          ctx.save();
          ctx.strokeStyle = `rgba(255, 35, 80, ${0.45 + Math.abs(Math.sin(this.time * 22)) * 0.5})`;
          ctx.lineWidth = 3.5;
          ctx.setLineDash([12, 8]);
          for (let k = 0; k < beamCount; k++) {
            const a = e.laserAngle + (k * Math.PI * 2) / beamCount;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * 580, Math.sin(a) * 580);
            ctx.stroke();
          }
          ctx.restore();
        } else if (e.state === 'laser_sweep') {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let k = 0; k < beamCount; k++) {
            const a = e.laserAngle + (k * Math.PI * 2) / beamCount;
            ctx.strokeStyle = '#ff2055';
            ctx.lineWidth = 20;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * 580, Math.sin(a) * 580);
            ctx.stroke();
            ctx.strokeStyle = '#fff0f3';
            ctx.lineWidth = 6;
            ctx.stroke();
          }
          ctx.restore();
        } else if (e.state === 'charge_warn') {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 35, 80, 0.9)';
          ctx.lineWidth = 5;
          ctx.setLineDash([16, 10]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(e.telegraphAngle) * 440, Math.sin(e.telegraphAngle) * 440);
          ctx.stroke();
          ctx.restore();
        } else if (e.state === 'regen_channel') {
          // Forge-IX Interruptible Healing Shield Ring + Break Progress Arc!
          ctx.save();
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 22, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 255, 157, 0.16)';
          ctx.fill();
          ctx.strokeStyle = '#00ff9d';
          ctx.lineWidth = 3;
          ctx.stroke();
          const breakPct = Math.min(1, e.regenDamageTaken / (e.regenBreakGoal || 1));
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 28, -Math.PI / 2, -Math.PI / 2 + breakPct * Math.PI * 2);
          ctx.strokeStyle = '#ffbe0b';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#00ff9d';
          ctx.fillText(`回血中！输出打断 ${Math.round(breakPct * 100)}%`, 0, -e.radius - 34);
          ctx.restore();
        } else if (e.state === 'reviving') {
          ctx.save();
          const p = 1 + Math.sin(this.time * 24) * 0.25;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius * 1.6 * p, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 23, 68, 0.28)';
          ctx.fill();
          ctx.strokeStyle = '#ffbe0b';
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.font = 'bold 14px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffbe0b';
          ctx.fillText('★ 二阶段过载重生中 ★', 0, -e.radius - 28);
          ctx.restore();
        }

        // Phase 2 Boss Crimson Overdrive Aura
        if (e.phase === 2 && e.state !== 'reviving') {
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 12 + Math.sin(this.time * 12) * 3, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 23, 68, 0.72)';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }

      // Elite crown aura
      if (e.elite && !e.isBoss) {
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 8, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 190, 11, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Apply Tactile Hit Squash/Pop Scale!
      const sc = 1 + (e.hitScale || 0);
      ctx.save();
      ctx.rotate(e.angle);
      ctx.scale(sc, sc);

      const strokeCol = e.hitFlash > 0 ? '#ffffff' : e.color;

      if (e.isBoss) {
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#260614';
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 4.5;
        this._traceStar(ctx, 8, e.radius * 1.12, e.radius * 0.78);
        ctx.fill();
        ctx.stroke();

        ctx.rotate(-e.angle * 2);
        ctx.strokeStyle = '#ff2055';
        ctx.lineWidth = 3;
        this._tracePolygon(ctx, 4, e.radius * 0.58);
        ctx.stroke();

        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#ff2055';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffeb3b';
        ctx.beginPath();
        ctx.arc(4, 0, e.radius * 0.11, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const lunging = e.type === 'dasher' && (e.lungeDuration > 0 || e.lungeWarnTimer > 0);
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : (lunging ? '#ff3d00' : '#2a0714');
        ctx.strokeStyle = lunging ? '#ffeb3b' : strokeCol;
        ctx.lineWidth = e.elite ? 3.2 : 2.3;
        this._traceHostileShape(ctx, e.shape, e.radius);
        ctx.fill();
        ctx.stroke();

        // Distinct Archetype Details!
        if (e.type === 'tank') {
          // Glowing Front Energy Riot-Shield Arc!
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 5, -Math.PI * 0.38, Math.PI * 0.38);
          ctx.strokeStyle = '#ffbe0b';
          ctx.lineWidth = 4.5;
          ctx.stroke();
        } else if (e.type === 'splitter') {
          // Twin vibrating embryo cores
          const vib = Math.sin(this.time * 16) * 2;
          ctx.fillStyle = '#a3e635';
          ctx.beginPath();
          ctx.arc(-3, -4 + vib * 0.5, 3.2, 0, Math.PI * 2);
          ctx.arc(-3, 4 - vib * 0.5, 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.type === 'shooter') {
          // Triple turret barrel protruding forward
          ctx.fillStyle = '#e040fb';
          ctx.fillRect(e.radius * 0.4, -4, e.radius * 0.72, 2.6);
          ctx.fillRect(e.radius * 0.4, 1.4, e.radius * 0.72, 2.6);
        }

        // Angry yellow eyes
        ctx.fillStyle = e.hitFlash > 0 ? '#ff2055' : '#ffeb3b';
        const eyeX = e.radius * 0.34;
        const eyeY = e.radius * 0.28;
        const eyeR = Math.max(2.1, e.radius * 0.14);
        ctx.beginPath();
        ctx.arc(eyeX, -eyeY, eyeR, 0, Math.PI * 2);
        ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Tactile Mini HP Bar + White Damage-Drain Trail on ALL Damaged Enemies!
      if (!e.isBoss && (e.elite || e.hp < e.maxHp)) {
        const bw = Math.max(26, e.radius * 2.1);
        const bh = e.elite ? 5 : 4;
        const yOff = -e.radius - 11;
        const hpPct = Math.max(0, e.hp / e.maxHp);
        const trailPct = Math.max(hpPct, (e.hpTrail || e.hp) / e.maxHp);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.fillRect(-bw / 2 - 1, yOff - 1, bw + 2, bh + 2);
        // Trailing white hit chunk bar
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-bw / 2, yOff, bw * trailPct, bh);
        // Actual HP bar
        ctx.fillStyle = e.elite ? '#ffbe0b' : '#ff2255';
        ctx.fillRect(-bw / 2, yOff, bw * hpPct, bh);
      }

      ctx.restore();
    }
  }

  _traceHostileShape(ctx, shape, r) {
    ctx.beginPath();
    if (shape === 'tri') {
      ctx.moveTo(r * 1.25, 0);
      ctx.lineTo(r * 0.15, -r * 0.52);
      ctx.lineTo(-r * 0.95, -r * 0.98);
      ctx.lineTo(-r * 0.55, 0);
      ctx.lineTo(-r * 0.95, r * 0.98);
      ctx.lineTo(r * 0.15, r * 0.52);
      ctx.closePath();
    } else if (shape === 'dart') {
      ctx.moveTo(r * 1.55, 0);
      ctx.lineTo(-r * 0.25, -r * 0.85);
      ctx.lineTo(-r * 1.05, -r * 0.35);
      ctx.lineTo(-r * 0.45, 0);
      ctx.lineTo(-r * 1.05, r * 0.35);
      ctx.lineTo(-r * 0.25, r * 0.85);
      ctx.closePath();
    } else if (shape === 'hex') {
      this._traceStar(ctx, 6, r * 1.15, r * 0.74);
    } else if (shape === 'oct') {
      this._tracePolygon(ctx, 8, r * 1.06);
    } else if (shape === 'diamond') {
      this._traceStar(ctx, 4, r * 1.25, r * 0.6);
    } else {
      this._traceStar(ctx, 8, r * 1.2, r * 0.78);
    }
  }

  _traceStar(ctx, points, outerR, innerR) {
    ctx.beginPath();
    const total = points * 2;
    for (let i = 0; i < total; i++) {
      const a = (i / total) * Math.PI * 2;
      const rad = i % 2 === 0 ? outerR : innerR;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  _tracePolygon(ctx, sides, r) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  _traceMechShape(ctx, shape, r) {
    ctx.beginPath();
    if (shape === 'blade') {
      ctx.moveTo(r * 1.45, 0);
      ctx.lineTo(r * 0.15, -r * 0.55);
      ctx.lineTo(-r * 0.45, -r * 1.15);
      ctx.lineTo(-r * 0.95, -r * 0.42);
      ctx.lineTo(-r * 0.55, 0);
      ctx.lineTo(-r * 0.95, r * 0.42);
      ctx.lineTo(-r * 0.45, r * 1.15);
      ctx.lineTo(r * 0.15, r * 0.55);
      ctx.closePath();
    } else if (shape === 'hex') {
      ctx.moveTo(r * 1.32, 0);
      ctx.lineTo(r * 0.45, -r * 1.0);
      ctx.lineTo(-r * 0.75, -r * 0.95);
      ctx.lineTo(-r * 1.1, 0);
      ctx.lineTo(-r * 0.75, r * 0.95);
      ctx.lineTo(r * 0.45, r * 1.0);
      ctx.closePath();
    } else if (shape === 'wing') {
      ctx.moveTo(r * 1.4, 0);
      ctx.lineTo(r * 0.05, -r * 0.42);
      ctx.lineTo(-r * 0.95, -r * 1.25);
      ctx.lineTo(-r * 0.55, 0);
      ctx.lineTo(-r * 0.95, r * 1.25);
      ctx.lineTo(r * 0.05, r * 0.42);
      ctx.closePath();
    } else {
      ctx.moveTo(r * 1.42, 0);
      ctx.lineTo(-r * 0.1, -r * 0.52);
      ctx.lineTo(-r * 0.95, -r * 1.05);
      ctx.lineTo(-r * 0.65, 0);
      ctx.lineTo(-r * 0.95, r * 1.05);
      ctx.lineTo(-r * 0.1, r * 0.52);
      ctx.closePath();
    }
  }

  _drawPlayer(ctx, player, combat) {
    const orbs = combat.getOrbitPositions();
    if (orbs.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const o of orbs) {
        ctx.fillStyle = o.color;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.size * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(player.x, player.y);

    // Friendly Halo Ring
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 245, 255, 0.11)';
    ctx.fill();
    ctx.strokeStyle = player.overdriveTimer > 0 ? '#ffbe0b' : 'rgba(220, 252, 255, 0.58)';
    ctx.lineWidth = player.overdriveTimer > 0 ? 2.4 : 1.6;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (player.boostTimer > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, player.radius + 15, 0, Math.PI * 2);
      ctx.strokeStyle = '#00ff9d';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (player.hasShield) {
      ctx.beginPath();
      ctx.arc(0, 0, player.radius + 13, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 255, 157, 0.15)';
      ctx.fill();
      ctx.strokeStyle = '#00ff9d';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    if (player.invulnTimer > 0 && player.dashTimer <= 0 && Math.floor(this.time * 22) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    ctx.rotate(player.angle);

    // Tactical Headlight Cone
    const cone = ctx.createLinearGradient(12, 0, 74, 0);
    cone.addColorStop(0, 'rgba(200, 250, 255, 0.24)');
    cone.addColorStop(1, 'rgba(0, 245, 255, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(74, -22);
    ctx.lineTo(74, 22);
    ctx.lineTo(10, 5);
    ctx.closePath();
    ctx.fill();

    // Twin Thrusters
    const moving = Math.hypot(player.vx, player.vy) > 16;
    const flameLen = (player.dashTimer > 0 ? 32 : (moving ? 16 : 8)) + Math.random() * 6;
    ctx.fillStyle = player.overdriveTimer > 0 ? '#ffbe0b' : '#00f5ff';
    for (const ey of [-5, 5]) {
      ctx.beginPath();
      ctx.moveTo(-10, ey - 3);
      ctx.lineTo(-10 - flameLen, ey);
      ctx.lineTo(-10, ey + 3);
      ctx.closePath();
      ctx.fill();
    }

    // White-Silver Hero Chassis
    this._traceMechShape(ctx, player.mech.shape, player.radius * 1.08);
    ctx.fillStyle = player.hitFlash > 0 ? '#ff3b7f' : '#eaf7ff';
    ctx.fill();
    ctx.strokeStyle = player.hitFlash > 0 ? '#ffffff' : player.mech.color;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    ctx.fillStyle = '#0b1c36';
    ctx.beginPath();
    ctx.ellipse(5, 0, 6.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = player.mech.color;
    ctx.beginPath();
    ctx.ellipse(6, 0, 3.5, 2.0, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    const bw = 46;
    const hpPct = Math.max(0, player.hp / player.maxHp);
    ctx.fillStyle = 'rgba(5, 10, 20, 0.85)';
    ctx.fillRect(player.x - bw / 2, player.y + 27, bw, 5.5);
    ctx.fillStyle = hpPct > 0.45 ? '#00ff9d' : (hpPct > 0.25 ? '#ffbe0b' : '#ff2a85');
    ctx.fillRect(player.x - bw / 2, player.y + 27, bw * hpPct, 5.5);
  }

  _drawFriendlyProjectiles(ctx, projectiles) {
    for (let i = 0; i < projectiles.length; i++) {
      const pr = projectiles[i];
      const a = Math.atan2(pr.vy, pr.vx);
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(a);

      if (pr.kind === 'missile') {
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.moveTo(pr.size * 1.7, 0);
        ctx.lineTo(-pr.size * 1.1, -pr.size * 0.72);
        ctx.lineTo(-pr.size * 0.6, 0);
        ctx.lineTo(-pr.size * 1.1, pr.size * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-pr.size * 0.4, -1.5, pr.size * 1.4, 3);
      } else {
        const len = pr.size * 3.2;
        const thick = pr.size * 0.85;
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.roundRect(-len * 0.65, -thick * 0.55, len, thick * 1.1, thick * 0.55);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-len * 0.4, -thick * 0.28, len * 0.75, thick * 0.56, thick * 0.28);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawEnemyBullets(ctx, enemyBullets, camX, camY, halfW, halfH) {
    const spin = this.time * 7;
    const blink = Math.floor(this.time * 16) % 2 === 0;

    for (let i = 0; i < enemyBullets.length; i++) {
      const eb = enemyBullets[i];
      if (Math.abs(eb.x - camX) > halfW || Math.abs(eb.y - camY) > halfH) continue;

      const r = eb.radius + 1.5;
      ctx.save();
      ctx.translate(eb.x, eb.y);

      ctx.fillStyle = 'rgba(20, 0, 8, 0.88)';
      ctx.beginPath();
      ctx.arc(0, 0, r + 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(spin + i);
      ctx.fillStyle = '#ff1744';
      this._traceStar(ctx, 4, r + 4.2, r * 0.75);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = eb.homing ? '#d946ef' : '#ff2a3c';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = blink ? '#ffeb3b' : '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = blink ? '#ffffff' : '#ffeb3b';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  _drawBeamsAndBolts(ctx, beams, bolts) {
    for (const b of beams) {
      const a = b.life / b.maxLife;
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = a * 0.85;
      ctx.lineWidth = b.width * a;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = b.width * a * 0.42;
      ctx.stroke();
    }

    for (const l of bolts) {
      const a = l.life / l.maxLife;
      ctx.strokeStyle = l.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = l.width * 1.8;
      ctx.beginPath();
      for (let i = 0; i < l.pts.length; i++) {
        const pt = l.pts[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = l.width * 0.7;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  _drawParticles(ctx, list) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _drawFloatingTexts(ctx, texts) {
    ctx.textAlign = 'center';
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      const a = Math.min(1, (t.life / t.maxLife) * 1.5);
      ctx.globalAlpha = a;
      ctx.font = `800 ${t.size}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(t.text, t.x + 1, t.y + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  _drawOffscreenIndicators(ctx, width, height, zoom, camX, camY, enemies) {
    const targets = [];
    if (enemies.boss && !enemies.boss.dead) {
      targets.push({ x: enemies.boss.x, y: enemies.boss.y, color: '#ff2055', label: 'BOSS' });
    }
    for (const p of enemies.pickups) {
      if (p.kind === 'chest') targets.push({ x: p.x, y: p.y, color: '#ffbe0b', label: '宝箱' });
    }
    for (const h of enemies.hazards) {
      if (h.type === 'emp_beacon') targets.push({ x: h.x, y: h.y, color: '#00f5ff', label: 'EMP' });
    }

    const pad = 38;
    for (const t of targets) {
      const sx = width * 0.5 + (t.x - camX) * zoom;
      const sy = height * 0.5 + (t.y - camY) * zoom;
      if (sx > pad && sx < width - pad && sy > pad && sy < height - pad) continue;

      const angle = Math.atan2(sy - height * 0.5, sx - width * 0.5);
      const cx = Math.max(pad, Math.min(width - pad, sx));
      const cy = Math.max(pad + 24, Math.min(height - pad, sy));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -7);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.rotate(-angle);
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(t.label, 0, 20);
      ctx.restore();
    }
  }

  /**
   * Sleek Cyber Corner Mini-Radar (top-right, cleanly below HUD toolbar) displaying
   * terrain cover, portals, crates, enemy blips, elites, chests, EMP beacons, and the Boss!
   */
  _drawMiniRadar(ctx, width, height, player, enemies, terrain, theme) {
    const compact = height < 460;
    const size = compact ? 104 : 136;
    const rad = size * 0.5;
    const cx = width - 16 - rad;
    const cy = (compact ? 54 : 62) + rad;
    const worldRange = 1220;
    const scale = rad / worldRange;

    ctx.save();
    // Clip to circular radar dish
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(5, 10, 24, 0.76)';
    ctx.fill();
    ctx.strokeStyle = `${theme.ambient}88`;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.clip();

    // Crosshairs & inner range ring
    ctx.strokeStyle = `${theme.ambient}26`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.5, 0, Math.PI * 2);
    ctx.moveTo(cx - rad, cy); ctx.lineTo(cx + rad, cy);
    ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy + rad);
    ctx.stroke();

    // Rotating radar sweep line
    const sweepA = (this.time * 1.8) % (Math.PI * 2);
    ctx.strokeStyle = `${theme.ambient}44`;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweepA) * rad, cy + Math.sin(sweepA) * rad);
    ctx.stroke();

    // Terrain obstacles, portals & crates
    if (terrain) {
      const chunks = terrain.getVisibleChunks(player.x, player.y, worldRange, worldRange);
      for (const ch of chunks) {
        ctx.fillStyle = `${theme.ambient}55`;
        for (const o of ch.obstacles) {
          const rx = cx + (o.x - player.x) * scale;
          const ry = cy + (o.y - player.y) * scale;
          ctx.fillRect(rx - 2, ry - 2, 4, 4);
        }
        ctx.fillStyle = '#00ff9d';
        for (const pt of ch.portals) {
          const rx = cx + (pt.x - player.x) * scale;
          const ry = cy + (pt.y - player.y) * scale;
          ctx.beginPath();
          ctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255, 190, 11, 0.7)';
        for (const cr of ch.crates) {
          if (cr.broken) continue;
          const rx = cx + (cr.x - player.x) * scale;
          const ry = cy + (cr.y - player.y) * scale;
          ctx.fillRect(rx - 1.5, ry - 1.5, 3, 3);
        }
      }
    }

    // Hazards (EMP beacons)
    for (const h of enemies.hazards) {
      if (h.type === 'emp_beacon') {
        const rx = cx + (h.x - player.x) * scale;
        const ry = cy + (h.y - player.y) * scale;
        ctx.fillStyle = '#00f5ff';
        ctx.beginPath();
        ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Supply Chests
    for (const p of enemies.pickups) {
      if (p.kind === 'chest') {
        const rx = cx + (p.x - player.x) * scale;
        const ry = cy + (p.y - player.y) * scale;
        ctx.fillStyle = '#ffbe0b';
        ctx.beginPath();
        ctx.arc(rx, ry, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Enemies, Elites & Boss
    for (let i = 0; i < enemies.enemies.length; i++) {
      const e = enemies.enemies[i];
      if (e.dead) continue;
      const rx = cx + (e.x - player.x) * scale;
      const ry = cy + (e.y - player.y) * scale;
      if (e.isBoss) {
        ctx.fillStyle = '#ff1744';
        ctx.beginPath();
        ctx.arc(rx, ry, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffbe0b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (e.elite) {
        ctx.fillStyle = '#ffbe0b';
        ctx.beginPath();
        ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 45, 90, 0.85)';
        ctx.fillRect(rx - 1.2, ry - 1.2, 2.4, 2.4);
      }
    }

    // Player center dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawJoystick(ctx, joy) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 245, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 245, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(joy.currX, joy.currY, 24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 245, 255, 0.36)';
    ctx.fill();
    ctx.strokeStyle = '#00f5ff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
}
