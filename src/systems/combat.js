import { WEAPONS, PASSIVES, EVOLUTIONS, WEAPON_LIST, PASSIVE_LIST } from '../data/weapons.js';

/**
 * CombatSystem v2.0:
 * - Balanced 8-minute player growth & XP curve
 * - Per-weapon damage & DPS tracking + Kill Combo Streak
 * - Wall-bouncing Pulse/Photon bolts & wall-exploding Missiles
 * - Destructible Supply Crates, Floor Traps, Conveyor Belts, Twin Portals & Overdrive Buff
 * - Level-up Reroll & Skip support
 */
export class CombatSystem {
  constructor(particles, audio, enemies, terrain) {
    this.particles = particles;
    this.audio = audio;
    this.enemies = enemies;
    this.terrain = terrain;

    this.player = null;
    this.projectiles = [];
    this.orbitAngle = 0;
    this.orbitHitCooldowns = new Map();
    this.weaponTimers = {};

    this.kills = 0;
    this.coinsEarned = 0;
    this.damageDealt = 0;
    this.weaponDamage = {}; // weaponId/evoId -> total damage
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.rerollsLeft = 3;

    this._queryBuf = [];
  }

  initRun(mech, metaUpgrades, stage) {
    this.projectiles.length = 0;
    this.orbitAngle = 0;
    this.orbitHitCooldowns.clear();
    this.weaponTimers = {};
    this.kills = 0;
    this.coinsEarned = 0;
    this.damageDealt = 0;
    this.weaponDamage = {};
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.rerollsLeft = 3;

    const lv = (id) => metaUpgrades[id] || 0;
    const m = mech.stats;

    const maxHp = Math.round(m.maxHp + lv('vitality') * 18);
    this.player = {
      mech,
      stage,
      meta: metaUpgrades,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: 15,

      hp: maxHp,
      maxHp,
      hpRegen: 0,
      armor: (m.armor || 0) + lv('armor') * 1.5,
      revivesLeft: lv('revival'),

      baseMoveSpeed: m.moveSpeed * (1 + lv('mobility') * 0.05),
      moveSpeed: m.moveSpeed * (1 + lv('mobility') * 0.05),
      baseDamageMult: m.damageMult * (1 + lv('firepower') * 0.06),
      damageMult: m.damageMult * (1 + lv('firepower') * 0.06),
      baseCooldownMult: m.cooldownMult * Math.max(0.72, 1 - lv('haste') * 0.045),
      cooldownMult: m.cooldownMult * Math.max(0.72, 1 - lv('haste') * 0.045),
      areaMult: 1.0,
      baseCritChance: m.critChance,
      critChance: m.critChance,
      critMult: m.critMult || 1.85,
      basePickupRadius: m.pickupRadius * (1 + lv('magnet') * 0.18),
      pickupRadius: m.pickupRadius * (1 + lv('magnet') * 0.18),
      bonusPierce: 0,
      bonusProj: 0,
      coinMult: (stage.coinMult || 1) * (1 + lv('greed') * 0.15),

      // Phase Dash
      dashCooldownBase: m.dashCooldown * Math.max(0.72, 1 - lv('haste') * 0.045),
      dashCooldown: 0,
      dashDuration: m.dashDuration,
      dashTimer: 0,
      dashInvuln: m.dashInvuln,
      dashSpeed: m.dashSpeed,
      dashDirX: 1,
      dashDirY: 0,
      dashArcDamage: m.dashArcDamage || 0,
      dashGhostTick: 0,

      // Shield (Bastion)
      shieldInterval: m.shieldInterval || 0,
      shieldTimer: m.shieldInterval ? 2 : 0,
      hasShield: !!m.shieldInterval,

      invulnTimer: 0,
      hitFlash: 0,
      boostTimer: 0,
      overdriveTimer: 0,
      portalCooldown: 0,

      // Smooth 8-min Leveling curve
      level: 1,
      xp: 0,
      xpToNext: 38,
      weapons: { [mech.starterWeapon]: 1 },
      evolved: {},
      passives: {}
    };

    this.recalcStats();
  }

  recalcStats() {
    const p = this.player;
    const lv = (id) => p.passives[id] || 0;

    const prevMax = p.maxHp;
    const metaHp = (p.meta.vitality || 0) * 18;
    p.maxHp = Math.round(p.mech.stats.maxHp + metaHp + lv('nano_shield') * 18);
    if (p.maxHp > prevMax) {
      p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - prevMax));
    }

    p.hpRegen = lv('nano_shield') * 0.6;
    // Flattened late-game cap so late waves stay exciting!
    p.cooldownMult = Math.max(0.50, p.baseCooldownMult * (1 - lv('overclock') * 0.06));
    p.areaMult = 1 + lv('amplifier') * 0.10;
    p.damageMult = p.baseDamageMult * (1 + lv('crit_matrix') * 0.08);
    p.critChance = Math.min(0.80, p.baseCritChance + lv('crit_matrix') * 0.04);
    p.moveSpeed = p.baseMoveSpeed * (1 + lv('thruster') * 0.07);
    p.bonusPierce = Math.ceil(lv('thruster') / 2);
    p.pickupRadius = p.basePickupRadius * (1 + lv('magnet_core') * 0.26);
    p.bonusProj = lv('magnet_core') >= 3 ? 1 : 0;
  }

  _addWeaponDamage(sourceKey, amount) {
    this.damageDealt += amount;
    this.weaponDamage[sourceKey] = (this.weaponDamage[sourceKey] || 0) + amount;
  }

  getWeaponDamageBreakdown(elapsedSec) {
    const dur = Math.max(1, elapsedSec);
    const list = Object.entries(this.weaponDamage)
      .map(([key, total]) => {
        const evo = EVOLUTIONS[key];
        const w = WEAPONS[key];
        const meta = evo || w || { name: '相位电弧', icon: '⚡', color: '#00f5ff' };
        return {
          key,
          name: meta.name,
          icon: meta.icon,
          color: meta.color,
          total: Math.round(total),
          dps: Math.round(total / dur),
          pct: this.damageDealt > 0 ? Math.round((total / this.damageDealt) * 100) : 0
        };
      })
      .sort((a, b) => b.total - a.total);
    return list;
  }

  getAvailableEvolutions() {
    const p = this.player;
    const ready = [];
    for (const [wId, lv] of Object.entries(p.weapons)) {
      if (lv >= 5 && !p.evolved[wId]) {
        const w = WEAPONS[wId];
        if (w && (p.passives[w.passivePair] || 0) >= 1) {
          ready.push(EVOLUTIONS[w.evolvedId]);
        }
      }
    }
    return ready;
  }

  useReroll() {
    if (this.rerollsLeft > 0) {
      this.rerollsLeft -= 1;
      return { ok: true, free: true };
    }
    if (this.coinsEarned >= 15) {
      this.coinsEarned -= 15;
      return { ok: true, free: false };
    }
    return { ok: false };
  }

  applySkipBonus() {
    const p = this.player;
    const heal = Math.round(p.maxHp * 0.15);
    p.hp = Math.min(p.maxHp, p.hp + heal);
    this.coinsEarned += 12;
    this.particles.floatText(p.x, p.y - 24, `+${heal} HP / +12◈`, '#00ff9d', 15, 0.9);
  }

  applyChoice(choice) {
    const p = this.player;
    if (choice.kind === 'evolution') {
      const evo = EVOLUTIONS[choice.id];
      p.evolved[evo.baseWeapon] = evo.id;
      this.audio.playEvolution();
      this.particles.ring(p.x, p.y, 260, evo.color, 0.7, 8, 0.25);
      this.particles.burst(p.x, p.y, evo.color, 34, 90, 320, 4.5, 0.7);
      this.particles.floatText(p.x, p.y - 36, `★ 超武进化：${evo.name} ★`, evo.color, 18, 1.4);
      return { evolvedId: evo.id };
    }

    if (choice.kind === 'weapon') {
      p.weapons[choice.id] = Math.min(5, (p.weapons[choice.id] || 0) + 1);
      return { weaponId: choice.id };
    }

    if (choice.kind === 'passive') {
      p.passives[choice.id] = Math.min(5, (p.passives[choice.id] || 0) + 1);
      this.recalcStats();
      return {};
    }

    if (choice.kind === 'bonus') {
      if (choice.id === 'heal_full') {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.4));
      } else {
        this.coinsEarned += 40;
      }
      return {};
    }
    return {};
  }

  generateLevelUpChoices() {
    const p = this.player;
    const pool = [];

    const evos = this.getAvailableEvolutions();
    for (const evo of evos) {
      pool.push({
        kind: 'evolution',
        id: evo.id,
        name: evo.name,
        en: evo.en,
        icon: evo.icon,
        color: evo.color,
        badge: '超武进化 ★',
        desc: evo.desc,
        recipeHint: `${WEAPONS[evo.baseWeapon].name} Lv.5 + ${PASSIVES[evo.requiredPassive].name}`,
        priority: 100
      });
    }

    const weaponCount = Object.keys(p.weapons).length;
    const passiveCount = Object.keys(p.passives).length;

    for (const w of WEAPON_LIST) {
      const curLv = p.weapons[w.id] || 0;
      if (curLv >= 5) continue;
      if (curLv === 0 && weaponCount >= 6) continue;
      const nextDef = w.levels[curLv];
      const pair = PASSIVES[w.passivePair];
      const hasPair = (p.passives[w.passivePair] || 0) >= 1;
      const evo = EVOLUTIONS[w.evolvedId];

      pool.push({
        kind: 'weapon',
        id: w.id,
        name: w.name,
        en: w.en,
        icon: w.icon,
        color: w.color,
        badge: curLv === 0 ? '新武器' : `Lv.${curLv} → Lv.${curLv + 1}`,
        desc: nextDef.desc,
        recipeHint: `进化配方：+ ${pair.name} → ${evo.name}`,
        recipeReady: hasPair
      });
    }

    for (const ps of PASSIVE_LIST) {
      const curLv = p.passives[ps.id] || 0;
      if (curLv >= 5) continue;
      if (curLv === 0 && passiveCount >= 6) continue;
      const pairWeapon = WEAPONS[ps.pairsWith];
      const hasWeapon = (p.weapons[ps.pairsWith] || 0) >= 1;
      const evo = EVOLUTIONS[pairWeapon.evolvedId];

      pool.push({
        kind: 'passive',
        id: ps.id,
        name: ps.name,
        en: ps.en,
        icon: ps.icon,
        color: ps.color,
        badge: curLv === 0 ? '新芯片' : `Lv.${curLv} → Lv.${curLv + 1}`,
        desc: ps.desc,
        recipeHint: `进化配对：${pairWeapon.name} → ${evo.name}`,
        recipeReady: hasWeapon
      });
    }

    const evoCards = pool.filter((c) => c.kind === 'evolution');
    const rest = pool.filter((c) => c.kind !== 'evolution');
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    rest.sort((a, b) => (b.recipeReady ? 1 : 0) - (a.recipeReady ? 1 : 0) + (Math.random() - 0.5) * 1.4);

    const picked = [...evoCards, ...rest].slice(0, 3);
    while (picked.length < 3) {
      if (picked.length % 2 === 0) {
        picked.push({
          kind: 'bonus',
          id: 'heal_full',
          name: '紧急纳米修复',
          en: 'NANO REPAIR',
          icon: '♥',
          color: '#00ff9d',
          badge: '补给',
          desc: '立即回复 40% 最大生命值。',
          recipeHint: ''
        });
      } else {
        picked.push({
          kind: 'bonus',
          id: 'coin_cache',
          name: '加密数据包',
          en: 'DATA CACHE',
          icon: '◈',
          color: '#ffbe0b',
          badge: '奖励',
          desc: '立即获得 +40 局外数据币。',
          recipeHint: ''
        });
      }
    }
    return picked;
  }

  _rollDamage(baseDamage) {
    const p = this.player;
    const isCrit = Math.random() < p.critChance;
    const dmg = baseDamage * p.damageMult * (isCrit ? p.critMult : 1);
    return { dmg, isCrit };
  }

  _onEnemyKilled(enemy, extraCallback = null) {
    this.kills += 1;
    this.combo += 1;
    this.comboTimer = 3.2;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (extraCallback) extraCallback(enemy);
  }

  _hitCratesInArea(x, y, radius, damage) {
    if (!this.terrain) return;
    const crates = this.terrain.getActiveCratesNear(x, y, radius + 24);
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if ((c.x - x) ** 2 + (c.y - y) ** 2 <= (radius + c.radius) ** 2) {
        this._damageCrate(c, damage);
      }
    }
  }

  _damageCrate(crate, dmg) {
    const broken = this.terrain.damageCrate(crate, dmg);
    this.particles.spark(crate.x, crate.y, (Math.random() - 0.5) * 140, (Math.random() - 0.5) * 140, '#ffbe0b', 3, 0.25);
    if (broken) {
      this.audio.playCrateBreak();
      this.particles.burst(crate.x, crate.y, '#ffbe0b', 14, 60, 210, 3.5, 0.4);
      this.particles.ring(crate.x, crate.y, 56, '#ffbe0b', 0.28, 3, 0.16);
      const r = Math.random();
      if (r < 0.40) {
        this.enemies.spawnPickup(crate.x, crate.y, 'heal', 30);
      } else if (r < 0.70) {
        this.enemies.spawnPickup(crate.x, crate.y, 'coin', 10);
      } else if (r < 0.85) {
        this.enemies.spawnPickup(crate.x, crate.y, 'magnet', 1);
      } else {
        this.enemies.spawnPickup(crate.x, crate.y, 'overdrive', 8);
      }
    }
  }

  handlePlayerHit(rawDamage, srcX, srcY, onPlayerDied) {
    const p = this.player;
    if (p.invulnTimer > 0 || p.dashTimer > 0) return;

    if (p.hasShield) {
      p.hasShield = false;
      p.shieldTimer = p.shieldInterval;
      p.invulnTimer = 0.55;
      this.audio.playShieldBreak();
      this.particles.ring(p.x, p.y, 85, '#00ff9d', 0.35, 5, 0.22);
      this.particles.floatText(p.x, p.y - 24, 'SHIELD BLOCK!', '#00ff9d', 15, 0.8);
      return;
    }

    const finalDmg = Math.max(3, Math.round(rawDamage - p.armor));
    p.hp -= finalDmg;
    p.invulnTimer = 0.35;
    p.hitFlash = 0.22;
    this.audio.playHit();
    this.particles.shake(8);
    this.particles.floatText(p.x, p.y - 20, `-${finalDmg}`, '#ff3b7f', 15, 0.65);

    if (p.hp <= 0) {
      if (p.revivesLeft > 0) {
        p.revivesLeft -= 1;
        p.hp = p.maxHp;
        p.invulnTimer = 2.2;
        this.audio.playEvolution();
        this.particles.shake(16);
        this.particles.ring(p.x, p.y, 320, '#00ff9d', 0.65, 8, 0.25);
        this.particles.floatText(p.x, p.y - 34, '✦ 应急重构复活 ✦', '#00ff9d', 18, 1.3);
        for (const e of this.enemies.enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 300) {
            this.enemies.damageEnemy(e, e.isBoss ? 260 : e.maxHp, true, (dx / d) * 14, (dy / d) * 14, (k) => this._onEnemyKilled(k), '#00ff9d');
          }
        }
      } else {
        p.hp = 0;
        onPlayerDied();
      }
    }
  }

  grantXp(amount, onLevelUp) {
    const p = this.player;
    if (!p || amount <= 0) return;
    p.xp += amount;
    while (p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level += 1;
      p.xpToNext = Math.round(30 + p.level * 20 + Math.pow(p.level, 1.55) * 4.5);
      this.audio.playLevelUp();
      this.particles.ring(p.x, p.y, 130, '#00f5ff', 0.45, 5, 0.16);
      if (onLevelUp) onLevelUp();
    }
  }

  handlePickup(pickup, onLevelUp, onChestCollected) {
    const p = this.player;
    if (pickup.kind === 'xp') {
      this.grantXp(pickup.value, onLevelUp);
      this.audio.playXpGem();
    } else if (pickup.kind === 'coin') {
      const gained = Math.max(1, Math.round(pickup.value * p.coinMult));
      this.coinsEarned += gained;
      this.audio.playCoin();
      this.particles.floatText(p.x, p.y - 18, `+${gained}◈`, '#ffbe0b', 13, 0.55);
    } else if (pickup.kind === 'heal') {
      const healed = Math.min(p.maxHp - p.hp, Math.round(pickup.value));
      p.hp = Math.min(p.maxHp, p.hp + pickup.value);
      this.audio.playCoin();
      this.particles.floatText(p.x, p.y - 20, `+${healed || pickup.value} HP`, '#00ff9d', 15, 0.7);
    } else if (pickup.kind === 'magnet') {
      this.audio.playLevelUp();
      this.particles.floatText(p.x, p.y - 24, '全图金币磁吸！', '#ffbe0b', 16, 0.9);
    } else if (pickup.kind === 'overdrive') {
      p.overdriveTimer = Math.max(p.overdriveTimer, pickup.value || 8);
      this.audio.playEvolution();
      this.particles.ring(p.x, p.y, 140, '#ffbe0b', 0.45, 5, 0.2);
      this.particles.floatText(p.x, p.y - 26, '⚡ 超频暴走 8s!', '#ffbe0b', 17, 1.1);
    } else if (pickup.kind === 'chest') {
      onChestCollected();
    }
  }

  _fireWeapons(dt) {
    const p = this.player;
    const odMult = p.overdriveTimer > 0 ? 0.72 : 1.0;

    for (const [wId, lv] of Object.entries(p.weapons)) {
      const evoId = p.evolved[wId];
      if (wId === 'orbit') {
        this._updateOrbit(dt, lv, evoId);
        continue;
      }

      if (this.weaponTimers[wId] === undefined) this.weaponTimers[wId] = 0.08;
      this.weaponTimers[wId] -= dt;
      if (this.weaponTimers[wId] > 0) continue;

      if (wId === 'pulse') {
        const st = evoId ? EVOLUTIONS[evoId].stats : WEAPONS.pulse.levels[lv - 1];
        this.weaponTimers[wId] = st.cooldown * p.cooldownMult * odMult;
        this._firePulse(st, evoId || 'pulse');
      } else if (wId === 'lightning') {
        const st = evoId ? EVOLUTIONS[evoId].stats : WEAPONS.lightning.levels[lv - 1];
        this.weaponTimers[wId] = st.cooldown * p.cooldownMult * odMult;
        this._fireLightning(st, evoId || 'lightning');
      } else if (wId === 'nova') {
        const st = evoId ? EVOLUTIONS[evoId].stats : WEAPONS.nova.levels[lv - 1];
        this.weaponTimers[wId] = st.cooldown * p.cooldownMult * odMult;
        this._fireNova(st, evoId || 'nova');
      } else if (wId === 'railgun') {
        const st = evoId ? EVOLUTIONS[evoId].stats : WEAPONS.railgun.levels[lv - 1];
        this.weaponTimers[wId] = st.cooldown * p.cooldownMult * odMult;
        this._fireRailgun(st, evoId || 'railgun');
      } else if (wId === 'swarm') {
        const st = evoId ? EVOLUTIONS[evoId].stats : WEAPONS.swarm.levels[lv - 1];
        this.weaponTimers[wId] = st.cooldown * p.cooldownMult * odMult;
        this._fireSwarm(st, evoId || 'swarm');
      }
    }
  }

  _firePulse(st, sourceKey) {
    const p = this.player;
    const isEvo = sourceKey !== 'pulse';
    const target = this.enemies.hash.findNearest(p.x, p.y, 560);
    const baseAngle = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.angle;
    const count = st.count + p.bonusProj;
    const spread = count > 1 ? 0.14 : 0;

    this.audio.playPulse(isEvo);

    for (let i = 0; i < count; i++) {
      const a = baseAngle + (i - (count - 1) / 2) * spread;
      this.projectiles.push({
        kind: 'pulse',
        sourceKey,
        x: p.x + Math.cos(a) * 14,
        y: p.y + Math.sin(a) * 14,
        vx: Math.cos(a) * st.speed,
        vy: Math.sin(a) * st.speed,
        damage: st.damage,
        pierce: st.pierce + p.bonusPierce,
        bounce: st.bounce || 0,
        wallBounces: (st.pierce + p.bonusPierce > 1 || isEvo) ? (isEvo ? 2 : 1) : 0,
        size: st.size * p.areaMult,
        color: isEvo ? '#00ffff' : '#00f5ff',
        life: 1.5,
        hitIds: new Set()
      });
    }
  }

  _updateOrbit(dt, lv, evoId) {
    const p = this.player;
    const isEvo = !!evoId;
    const sourceKey = evoId || 'orbit';
    const st = isEvo ? EVOLUTIONS[evoId].stats : WEAPONS.orbit.levels[lv - 1];
    this.orbitAngle += st.rotSpeed * (1 / Math.max(0.65, p.cooldownMult)) * dt;

    for (const [id, t] of this.orbitHitCooldowns.entries()) {
      if (t - dt <= 0) this.orbitHitCooldowns.delete(id);
      else this.orbitHitCooldowns.set(id, t - dt);
    }

    const orbs = this.getOrbitPositions();
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      this._hitCratesInArea(o.x, o.y, o.size + 4, st.damage * 0.4);

      const near = this.enemies.hash.query(o.x, o.y, o.size + 32, this._queryBuf);
      for (let j = 0; j < near.length; j++) {
        const e = near[j];
        if (e.dead || this.orbitHitCooldowns.has(e.id)) continue;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const r = o.size + e.radius;
        if (dx * dx + dy * dy <= r * r) {
          this.orbitHitCooldowns.set(e.id, 0.25);
          const { dmg, isCrit } = this._rollDamage(st.damage);
          this._addWeaponDamage(sourceKey, dmg);
          const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
          this.enemies.damageEnemy(e, dmg, isCrit, ((e.x - p.x) / d) * 10, ((e.y - p.y) / d) * 10, (k) => this._onEnemyKilled(k), o.color);
        }
      }

      if (isEvo) {
        const bullets = this.enemies.enemyBullets;
        for (let b = bullets.length - 1; b >= 0; b--) {
          const eb = bullets[b];
          const dx = eb.x - o.x;
          const dy = eb.y - o.y;
          const r = o.size + eb.radius + 6;
          if (dx * dx + dy * dy <= r * r) {
            this.particles.burst(eb.x, eb.y, '#c084ff', 4, 40, 120, 2.5, 0.2);
            bullets.splice(b, 1);
          }
        }
      }
    }
  }

  getOrbitPositions() {
    const p = this.player;
    if (!p || !p.weapons.orbit) return [];
    const evoId = p.evolved.orbit;
    const list = [];

    if (evoId) {
      const st = EVOLUTIONS[evoId].stats;
      const inCount = st.innerCount + p.bonusProj;
      const outCount = st.outerCount + p.bonusProj;
      const rIn = st.innerRadius * p.areaMult;
      const rOut = st.outerRadius * p.areaMult;
      const sz = st.size * p.areaMult;
      for (let i = 0; i < inCount; i++) {
        const a = this.orbitAngle + (i / inCount) * Math.PI * 2;
        list.push({ x: p.x + Math.cos(a) * rIn, y: p.y + Math.sin(a) * rIn, size: sz, color: '#c084ff', evo: true });
      }
      for (let i = 0; i < outCount; i++) {
        const a = -this.orbitAngle * 0.78 + (i / outCount) * Math.PI * 2;
        list.push({ x: p.x + Math.cos(a) * rOut, y: p.y + Math.sin(a) * rOut, size: sz * 0.9, color: '#00f5ff', evo: true });
      }
    } else {
      const st = WEAPONS.orbit.levels[p.weapons.orbit - 1];
      const count = st.count + p.bonusProj;
      const r = st.radius * p.areaMult;
      const sz = st.size * p.areaMult;
      for (let i = 0; i < count; i++) {
        const a = this.orbitAngle + (i / count) * Math.PI * 2;
        list.push({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, size: sz, color: '#9d7bff', evo: false });
      }
    }
    return list;
  }

  _fireLightning(st, sourceKey) {
    const p = this.player;
    const isEvo = sourceKey !== 'lightning';
    const candidates = this.enemies.hash.query(p.x, p.y, 480, this._queryBuf).filter((e) => !e.dead);
    if (candidates.length === 0) return;

    this.audio.playLightning(isEvo);
    const strikes = st.strikes + p.bonusProj;

    for (let s = 0; s < strikes; s++) {
      let cur = candidates[Math.floor(Math.random() * candidates.length)];
      if (!cur || cur.dead) continue;

      const visited = new Set();
      let prevX = p.x;
      let prevY = p.y;

      for (let hop = 0; hop <= st.chains; hop++) {
        if (!cur || cur.dead) break;
        visited.add(cur.id);
        const boltCol = isEvo ? '#ff3da6' : '#ff2a85';
        this.particles.bolt(prevX, prevY, cur.x, cur.y, boltCol, isEvo ? 3.5 : 2.5, 0.24);
        const { dmg, isCrit } = this._rollDamage(st.damage * Math.pow(0.92, hop));
        this._addWeaponDamage(sourceKey, dmg);
        if (isEvo) cur.stunTimer = Math.max(cur.stunTimer, cur.isBoss ? 0.05 : 0.28);
        this.enemies.damageEnemy(cur, dmg, isCrit, 0, 0, (k) => this._onEnemyKilled(k), boltCol);

        if (isEvo && st.blastRadius) {
          this.particles.ring(cur.x, cur.y, st.blastRadius * p.areaMult, '#ff3da6', 0.22, 2.5, 0.14);
          const splash = this.enemies.hash.query(cur.x, cur.y, st.blastRadius * p.areaMult, []);
          for (const se of splash) {
            if (se !== cur && !se.dead && Math.hypot(se.x - cur.x, se.y - cur.y) <= st.blastRadius * p.areaMult) {
              const { dmg: sd, isCrit: sc } = this._rollDamage(st.damage * 0.42);
              this._addWeaponDamage(sourceKey, sd);
              this.enemies.damageEnemy(se, sd, sc, 0, 0, (k) => this._onEnemyKilled(k), '#ff3da6');
            }
          }
        }

        prevX = cur.x;
        prevY = cur.y;
        cur = this.enemies.hash.findNearest(prevX, prevY, st.range * p.areaMult, (e) => !visited.has(e.id));
      }
    }
  }

  _fireNova(st, sourceKey) {
    const p = this.player;
    const isEvo = sourceKey !== 'nova';
    const radius = st.radius * p.areaMult;
    const col = isEvo ? '#00ffaa' : '#00ff9d';
    this.audio.playNova(isEvo);
    this.particles.ring(p.x, p.y, radius, col, 0.36, isEvo ? 6 : 4, 0.16);
    if (isEvo) this.particles.ring(p.x, p.y, radius * 0.65, '#00f5ff', 0.28, 3, 0.12);

    this._hitCratesInArea(p.x, p.y, radius, st.damage);

    const hits = this.enemies.hash.query(p.x, p.y, radius + 30, this._queryBuf);
    let hitAny = false;
    for (let i = 0; i < hits.length; i++) {
      const e = hits[i];
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d <= radius + e.radius) {
        hitAny = true;
        const { dmg, isCrit } = this._rollDamage(st.damage);
        this._addWeaponDamage(sourceKey, dmg);
        const force = isEvo ? -(st.pullForce || 80) * 0.25 : (st.knockback || 110) * 0.18;
        this.enemies.damageEnemy(e, dmg, isCrit, (dx / d) * force, (dy / d) * force, (k) => this._onEnemyKilled(k), col);
      }
    }

    if (isEvo && hitAny && st.healPerPulse) {
      p.hp = Math.min(p.maxHp, p.hp + st.healPerPulse);
    }
  }

  _fireRailgun(st, sourceKey) {
    const p = this.player;
    const isEvo = sourceKey !== 'railgun';
    const target = this.enemies.hash.findNearest(p.x, p.y, 640);
    const baseAngle = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.angle;
    const beams = st.beams;
    const width = st.width * p.areaMult;
    const length = st.length * p.areaMult;
    const col = isEvo ? '#ffe047' : '#ffbe0b';

    this.audio.playRailgun();
    this.particles.shake(isEvo ? 7 : 4);

    for (let b = 0; b < beams; b++) {
      const a = baseAngle + (b * Math.PI * 2) / beams;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const x2 = p.x + ux * length;
      const y2 = p.y + uy * length;

      this.particles.beam(p.x, p.y, x2, y2, col, width, isEvo ? 0.30 : 0.24);

      // Slice crates along beam
      if (this.terrain) {
        const crates = this.terrain.getActiveCratesNear(p.x + ux * length * 0.5, p.y + uy * length * 0.5, length * 0.55);
        for (const c of crates) {
          const vx = c.x - p.x;
          const vy = c.y - p.y;
          const proj = vx * ux + vy * uy;
          if (proj < -c.radius || proj > length + c.radius) continue;
          if (Math.abs(vx * -uy + vy * ux) <= width * 0.55 + c.radius) this._damageCrate(c, st.damage);
        }
      }

      for (const e of this.enemies.enemies) {
        if (e.dead) continue;
        const vx = e.x - p.x;
        const vy = e.y - p.y;
        const proj = vx * ux + vy * uy;
        if (proj < -e.radius || proj > length + e.radius) continue;
        const perp = Math.abs(vx * -uy + vy * ux);
        if (perp <= width * 0.55 + e.radius) {
          const { dmg, isCrit } = this._rollDamage(st.damage);
          this._addWeaponDamage(sourceKey, dmg);
          this.enemies.damageEnemy(e, dmg, isCrit, ux * 16, uy * 16, (k) => this._onEnemyKilled(k), col);
        }
      }
    }
  }

  _fireSwarm(st, sourceKey) {
    const p = this.player;
    const isEvo = sourceKey !== 'swarm';
    const count = st.count + p.bonusProj;
    this.audio.playMissile();

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      this.projectiles.push({
        kind: 'missile',
        sourceKey,
        x: p.x + Math.cos(a) * 14,
        y: p.y + Math.sin(a) * 14,
        vx: Math.cos(a) * st.speed * 0.65,
        vy: Math.sin(a) * st.speed * 0.65,
        speed: st.speed,
        damage: st.damage,
        splash: st.splash * p.areaMult,
        splitCount: isEvo ? st.splitCount : 0,
        size: (isEvo ? 7.5 : 6) * p.areaMult,
        color: isEvo ? '#ff8a3d' : '#ff6b35',
        life: 3.0
      });
    }
  }

  _detonateMissile(pr) {
    this.particles.ring(pr.x, pr.y, pr.splash, pr.color, 0.26, 3.5, 0.2);
    this.particles.burst(pr.x, pr.y, pr.color, 8, 60, 180, 3.2, 0.32);
    this.audio.playExplosion(false);
    this._hitCratesInArea(pr.x, pr.y, pr.splash, pr.damage);

    const splashHits = this.enemies.hash.query(pr.x, pr.y, pr.splash + 26, []);
    for (const se of splashHits) {
      if (se.dead) continue;
      const dx = se.x - pr.x;
      const dy = se.y - pr.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d <= pr.splash + se.radius) {
        const { dmg, isCrit } = this._rollDamage(pr.damage);
        this._addWeaponDamage(pr.sourceKey, dmg);
        const killed = this.enemies.damageEnemy(se, dmg, isCrit, (dx / d) * 12, (dy / d) * 12, (k) => this._onEnemyKilled(k), pr.color);
        if (killed && pr.splitCount > 0 && this.projectiles.length < 180) {
          for (let sp = 0; sp < pr.splitCount; sp++) {
            const sa = Math.random() * Math.PI * 2;
            this.projectiles.push({
              kind: 'missile',
              sourceKey: pr.sourceKey,
              x: se.x,
              y: se.y,
              vx: Math.cos(sa) * 420,
              vy: Math.sin(sa) * 420,
              speed: 520,
              damage: pr.damage * 0.65,
              splash: pr.splash * 0.72,
              splitCount: 0,
              size: 5.5,
              color: '#ffbe0b',
              life: 1.8
            });
          }
        }
      }
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (pr.kind === 'missile') {
        const target = this.enemies.hash.findNearest(pr.x, pr.y, 520);
        if (target) {
          const dx = target.x - pr.x;
          const dy = target.y - pr.y;
          const d = Math.hypot(dx, dy) || 1;
          pr.vx += (dx / d) * pr.speed * 5.2 * dt;
          pr.vy += (dy / d) * pr.speed * 5.2 * dt;
          const sp = Math.hypot(pr.vx, pr.vy) || 1;
          pr.vx = (pr.vx / sp) * pr.speed;
          pr.vy = (pr.vy / sp) * pr.speed;
        }
        if (Math.random() < 0.45) {
          this.particles.spark(pr.x, pr.y, -pr.vx * 0.12, -pr.vy * 0.12, pr.color, 2.2, 0.2);
        }
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // Solid Terrain Cover Interaction: Missiles EXPLODE on cover; Pulse/Photon RICOCHET off walls!
      if (this.terrain) {
        const hit = this.terrain.hitsObstacle(pr.x, pr.y, pr.size * 0.55);
        if (hit) {
          if (pr.kind === 'missile') {
            this._detonateMissile(pr);
            this.projectiles.splice(i, 1);
            continue;
          } else if (pr.wallBounces > 0) {
            // Reflect velocity across wall normal
            const dot = pr.vx * hit.nx + pr.vy * hit.ny;
            if (dot < 0) {
              pr.vx -= 2 * dot * hit.nx;
              pr.vy -= 2 * dot * hit.ny;
            }
            pr.x += hit.nx * 8;
            pr.y += hit.ny * 8;
            pr.wallBounces -= 1;
            pr.hitIds.clear();
            this.particles.burst(pr.x, pr.y, '#00ffff', 5, 50, 140, 2.5, 0.2);
            continue;
          } else {
            this.particles.burst(pr.x, pr.y, pr.color, 4, 40, 120, 2.2, 0.18);
            this.projectiles.splice(i, 1);
            continue;
          }
        }

        // Check destructible supply crates
        const crates = this.terrain.getActiveCratesNear(pr.x, pr.y, pr.size + 20);
        let hitCrate = false;
        for (const c of crates) {
          if ((c.x - pr.x) ** 2 + (c.y - pr.y) ** 2 <= (pr.size + c.radius) ** 2) {
            if (pr.kind === 'missile') {
              this._detonateMissile(pr);
              hitCrate = true;
              break;
            } else {
              this._damageCrate(c, pr.damage);
              pr.pierce -= 1;
              if (pr.pierce <= 0) {
                hitCrate = true;
                break;
              }
            }
          }
        }
        if (hitCrate) {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      const near = this.enemies.hash.query(pr.x, pr.y, pr.size + 32, this._queryBuf);
      let consumed = false;

      for (let j = 0; j < near.length; j++) {
        const e = near[j];
        if (e.dead) continue;
        if (pr.hitIds && pr.hitIds.has(e.id)) continue;

        const dx = e.x - pr.x;
        const dy = e.y - pr.y;
        const r = pr.size + e.radius;
        if (dx * dx + dy * dy <= r * r) {
          if (pr.kind === 'missile') {
            this._detonateMissile(pr);
            consumed = true;
            break;
          } else {
            pr.hitIds.add(e.id);
            const { dmg, isCrit } = this._rollDamage(pr.damage);
            this._addWeaponDamage(pr.sourceKey, dmg);
            const spd = Math.hypot(pr.vx, pr.vy) || 1;
            this.enemies.damageEnemy(e, dmg, isCrit, (pr.vx / spd) * 14, (pr.vy / spd) * 14, (k) => this._onEnemyKilled(k), pr.color);

            if (pr.bounce > 0) {
              const nextTarget = this.enemies.hash.findNearest(pr.x, pr.y, 260, (cand) => !pr.hitIds.has(cand.id));
              if (nextTarget) {
                const ba = Math.atan2(nextTarget.y - pr.y, nextTarget.x - pr.x);
                pr.vx = Math.cos(ba) * spd;
                pr.vy = Math.sin(ba) * spd;
                pr.bounce -= 1;
                continue;
              }
            }

            pr.pierce -= 1;
            if (pr.pierce <= 0) {
              consumed = true;
              break;
            }
          }
        }
      }

      if (consumed) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  update(dt, input, onPlayerHit) {
    const p = this.player;
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.hitFlash > 0) p.hitFlash -= dt;
    if (p.boostTimer > 0) p.boostTimer -= dt;
    if (p.overdriveTimer > 0) p.overdriveTimer -= dt;
    if (p.portalCooldown > 0) p.portalCooldown -= dt;
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    if (p.hpRegen > 0 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + p.hpRegen * dt);
    }

    if (p.shieldInterval > 0 && !p.hasShield) {
      p.shieldTimer -= dt;
      if (p.shieldTimer <= 0) {
        p.hasShield = true;
        this.particles.ring(p.x, p.y, 52, '#00ff9d', 0.35, 3, 0.15);
      }
    }

    // Trigger Phase Dash
    if (input.consumeDash() && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      p.dashTimer = p.dashDuration;
      p.invulnTimer = Math.max(p.invulnTimer, p.dashInvuln);
      p.dashCooldown = p.dashCooldownBase;
      const mx = input.moveX;
      const my = input.moveY;
      if (Math.hypot(mx, my) > 0.1) {
        const l = Math.hypot(mx, my);
        p.dashDirX = mx / l;
        p.dashDirY = my / l;
      } else {
        p.dashDirX = Math.cos(p.angle);
        p.dashDirY = Math.sin(p.angle);
      }
      p.angle = Math.atan2(p.dashDirY, p.dashDirX);
      this.audio.playDash();
      this.particles.ring(p.x, p.y, 46, p.mech.color, 0.25, 3, 0.16);
    }

    // Movement
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDirX * p.dashSpeed;
      p.vy = p.dashDirY * p.dashSpeed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      p.dashGhostTick -= dt;
      if (p.dashGhostTick <= 0) {
        p.dashGhostTick = 0.04;
        this.particles.ghost(p.x, p.y, p.angle, p.mech.shape, p.mech.color, 0.28);

        if (p.dashArcDamage > 0) {
          const near = this.enemies.hash.query(p.x, p.y, 92, this._queryBuf);
          for (const e of near) {
            if (e.dead) continue;
            const { dmg, isCrit } = this._rollDamage(p.dashArcDamage);
            this._addWeaponDamage('dash_arc', dmg);
            this.particles.bolt(p.x, p.y, e.x, e.y, '#00f5ff', 2.4, 0.18);
            this.enemies.damageEnemy(e, dmg, isCrit, 0, 0, (k) => this._onEnemyKilled(k), '#00f5ff');
          }
        }
      }
    } else {
      const speedMult = (p.boostTimer > 0 ? 1.35 : 1.0) * (p.overdriveTimer > 0 ? 1.18 : 1.0);
      p.vx = input.moveX * p.moveSpeed * speedMult;
      p.vy = input.moveY * p.moveSpeed * speedMult;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (Math.hypot(input.moveX, input.moveY) > 0.08) {
        p.angle = Math.atan2(input.moveY, input.moveX);
      }
      if ((p.boostTimer > 0 || p.overdriveTimer > 0) && Math.random() < 0.38) {
        this.particles.spark(p.x, p.y, -p.vx * 0.2, -p.vy * 0.2, p.overdriveTimer > 0 ? '#ffbe0b' : '#00ff9d', 2.6, 0.22);
      }
    }

    // Terrain interactions: Solid Cover, Boost Pads, Conveyors, Active Traps & Twin Portals!
    if (this.terrain) {
      this.terrain.resolveCircle(p);
      const fl = this.terrain.getFloorInteractions(p.x, p.y, p.radius);

      if (fl.pad && fl.pad.kind === 'boost') {
        if (p.boostTimer < 0.4) {
          this.audio.playDash();
          this.particles.ring(fl.pad.x, fl.pad.y, 64, '#00ff9d', 0.3, 3, 0.14);
        }
        p.boostTimer = 1.8;
      }

      if (fl.conveyor && p.dashTimer <= 0) {
        p.x += fl.conveyor.vx * dt;
        p.y += fl.conveyor.vy * dt;
        this.terrain.resolveCircle(p);
      }

      if (fl.activeTrap && onPlayerHit) {
        onPlayerHit(fl.activeTrap.damage, fl.activeTrap.x, fl.activeTrap.y);
      }

      if (fl.portal && p.portalCooldown <= 0) {
        this.particles.ring(p.x, p.y, 72, fl.portal.pairColor, 0.35, 5, 0.22);
        p.x = fl.portal.targetX;
        p.y = fl.portal.targetY;
        p.invulnTimer = Math.max(p.invulnTimer, 0.55);
        p.portalCooldown = 3.2;
        this.audio.playPortal();
        this.particles.ring(p.x, p.y, 88, '#00ff9d', 0.4, 5, 0.25);
        this.particles.floatText(p.x, p.y - 24, '相位跃迁！', '#00ff9d', 15, 0.85);
      }
    }

    this._fireWeapons(dt);
    this._updateProjectiles(dt);
  }
}
