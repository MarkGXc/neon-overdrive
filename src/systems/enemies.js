import { SpatialHash } from '../core/spatialHash.js';

const ENEMY_TYPES = {
  swarmer: {
    name: 'SWARMER',
    hp: 38,
    speed: 122,
    radius: 13,
    damage: 13,
    xp: 3,
    coinValue: 1,
    color: '#ff2255',
    shape: 'tri'
  },
  dasher: {
    name: 'DASHER',
    hp: 56,
    speed: 146,
    radius: 14,
    damage: 18,
    xp: 5,
    coinValue: 1,
    color: '#ff5a1f',
    shape: 'dart'
  },
  shooter: {
    name: 'TURRET',
    hp: 78,
    speed: 96,
    radius: 17,
    damage: 16,
    xp: 6,
    coinValue: 2,
    color: '#e040fb',
    shape: 'hex',
    shootCooldown: 2.35
  },
  tank: {
    name: 'SHIELD-BOT',
    hp: 235,
    speed: 78,
    radius: 24,
    damage: 24,
    xp: 12,
    coinValue: 4,
    color: '#ff9f1c',
    shape: 'oct'
  },
  splitter: {
    name: 'MITOSIS',
    hp: 102,
    speed: 112,
    radius: 17,
    damage: 17,
    xp: 7,
    coinValue: 2,
    color: '#a3e635',
    shape: 'diamond'
  },
  bomber: {
    name: 'VOLATILE',
    hp: 66,
    speed: 144,
    radius: 16,
    damage: 32,
    xp: 6,
    coinValue: 2,
    color: '#ff1744',
    shape: 'orb'
  }
};

/**
 * EnemyDirector v2.0:
 * - Smooth asymptotic speed curve (0.70x early -> caps at 1.14x late)
 * - Anti-clumping Boids steering + flanking angles + hard circle separation
 * - Unmistakable per-enemy behaviors (Dasher aim laser, Shooter charge, Tank front shield, Bomber blast zone)
 * - Multi-Phase Bosses (Revive Phase 2, Interruptible Thermal Regen, Full-Screen Bullet Curtains)
 */
export class EnemyDirector {
  constructor(particles, audio, terrain) {
    this.particles = particles;
    this.audio = audio;
    this.terrain = terrain;
    this.hash = new SpatialHash(86);

    this.enemies = [];
    this.enemyBullets = [];
    this.pickups = [];
    this.hazards = [];
    this.boss = null;

    this.stage = null;
    this.elapsed = 0;
    this.endless = false;
    this.spawnTimer = 0;
    this.nextEliteTime = 88;
    this.nextSurgeTime = 78;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.nextHazardTime = 24;
    this.bannerText = '';
    this.bannerColor = '#00f5ff';
    this.bannerTimer = 0;
    this.onXpReward = null; // Direct XP grant on enemy death!

    this._queryBuf = [];
    this._nextId = 1;
  }

  reset(stage) {
    this.stage = stage;
    this.enemies.length = 0;
    this.enemyBullets.length = 0;
    this.pickups.length = 0;
    this.hazards.length = 0;
    this.boss = null;

    this.elapsed = 0;
    this.endless = false;
    this.spawnTimer = 0.4;
    this.nextEliteTime = 88;
    this.nextSurgeTime = 78;
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.nextHazardTime = 24;
    this.bannerText = `${stage.name} // 8分钟生存任务启动`;
    this.bannerColor = stage.theme.ambient;
    this.bannerTimer = 2.8;
    this.hash.clear();
  }

  enterEndless() {
    this.endless = true;
    this.bossDefeated = false;
    this.bossSpawned = false;
    this.nextEliteTime = this.elapsed + 45;
    this.nextSurgeTime = this.elapsed + 36;
    this.nextHazardTime = this.elapsed + 15;
    this.showBanner('无尽超频模式已激活 // OVERDRIVE ENGAGED', '#ff2255', 3.5);
  }

  showBanner(text, color = '#00f5ff', duration = 2.6) {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = duration;
  }

  _getWaveConfig() {
    const pools = this.stage.enemyPool;
    let active = pools[0];
    for (let i = 0; i < pools.length; i++) {
      if (this.elapsed >= pools[i].time) active = pools[i];
    }
    return active;
  }

  // Smooth HP scaling over 8 minutes so early is comfortable and late enemies still feel chunky!
  _hpDifficultyScale() {
    const mins = this.elapsed / 60;
    const base = 0.88 + mins * 0.42 + Math.pow(Math.max(0, mins - 2), 1.6) * 0.24;
    return this.endless ? base * 1.38 : base;
  }

  // Asymptotic speed curve: 0.70x at start -> smoothly approaches 1.14x cap!
  _speedFactor() {
    const raw = 0.70 + 0.44 * (1 - Math.exp(-this.elapsed / 220));
    return this.endless ? Math.min(1.22, raw * 1.05) : raw;
  }

  spawnEnemy(typeKey, player, options = {}) {
    const def = ENEMY_TYPES[typeKey] || ENEMY_TYPES.swarmer;
    const hpScale = this._hpDifficultyScale();
    const isElite = !!options.elite;

    let x = options.x;
    let y = options.y;
    if (x === undefined || y === undefined) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 520 + Math.random() * 140;
      x = player.x + Math.cos(angle) * dist;
      y = player.y + Math.sin(angle) * dist;
    }

    const hpMult = (this.stage.enemyHpMult || 1) * hpScale * (isElite ? 9.5 : 1) * (options.hpScale || 1);
    const dmgMult = (this.stage.enemyDmgMult || 1) * (0.9 + (this.elapsed / 480) * 0.65) * (isElite ? 1.45 : 1);
    const maxHp = Math.round(def.hp * hpMult);

    const enemy = {
      id: this._nextId++,
      type: typeKey,
      x,
      y,
      vx: 0,
      vy: 0,
      knockVx: 0,
      knockVy: 0,
      angle: 0,
      hp: maxHp,
      maxHp,
      hpTrail: maxHp,
      baseSpeed: def.speed * (isElite ? 1.08 : 1) * (options.speedScale || 1),
      radius: def.radius * (isElite ? 1.5 : 1) * (options.sizeScale || 1),
      damage: Math.round(def.damage * dmgMult),
      xp: Math.round(def.xp * (isElite ? 6 : 1)),
      coinValue: isElite ? 12 : (def.coinValue || 1),
      color: isElite ? '#ffbe0b' : def.color,
      shape: def.shape,
      elite: isElite,
      isBoss: false,
      dead: false,
      hitFlash: 0,
      hitScale: 0,
      stunTimer: 0,
      trapCooldown: 0,
      mini: !!options.mini,

      // Anti-clumping flanking & personality timers
      flankAngle: (Math.random() - 0.5) * 1.15,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      zigPhase: Math.random() * Math.PI * 2,

      // Shooter charge
      shootTimer: (def.shootCooldown || 2.3) * (0.5 + Math.random() * 0.6),
      chargeTimer: 0,

      // Dasher telegraphed lunge
      lungeCooldown: 2.0 + Math.random() * 1.6,
      lungeWarnTimer: 0,
      lungeDuration: 0,
      lungeAngle: 0
    };

    if (this.terrain) this.terrain.resolveCircle(enemy);
    this.enemies.push(enemy);
    return enemy;
  }

  _spawnEncirclementSurge(player) {
    const wave = this._getWaveConfig();
    const count = Math.min(18, 9 + Math.floor(this.elapsed / 55));
    const ringRadius = 480;
    const pickType = wave.types[Math.floor(Math.random() * Math.min(3, wave.types.length))];

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.spawnEnemy(pickType, player, {
        x: player.x + Math.cos(a) * ringRadius,
        y: player.y + Math.sin(a) * ringRadius
      });
    }
    this.audio.playBossAlarm();
    this.showBanner('⚠ 敌群合围来袭！利用地形与冲刺突围！', '#ff2255', 2.6);
  }

  spawnBoss(player) {
    const b = this.stage.boss;
    const endlessBoost = this.endless ? 1 + Math.max(0, (this.elapsed - 480) / 180) * 0.85 : 1;
    const angle = Math.random() * Math.PI * 2;
    const x = player.x + Math.cos(angle) * 440;
    const y = player.y + Math.sin(angle) * 440;
    const maxHp = Math.round(b.hp * endlessBoost);

    const boss = {
      id: this._nextId++,
      type: 'boss',
      bossId: b.id,
      name: b.name,
      title: b.title,
      x,
      y,
      vx: 0,
      vy: 0,
      knockVx: 0,
      knockVy: 0,
      angle: 0,
      hp: maxHp,
      maxHp,
      hpTrail: maxHp,
      speed: b.speed,
      radius: b.radius,
      damage: Math.round(b.damage * endlessBoost),
      color: b.color,
      accent: b.accent,
      shape: 'boss',
      elite: true,
      isBoss: true,
      dead: false,
      hitFlash: 0,
      hitScale: 0,
      stunTimer: 0,

      // Multi-phase Boss mechanics!
      phase: 1, // 1 -> 2 (Revive for AEGIS & NYX; <55% Enrage for FORGE)
      reviveUsed: false,
      state: 'chase',
      stateTimer: 1.8,
      attackIndex: 0,
      laserAngle: 0,
      chargeVx: 0,
      chargeVy: 0,
      telegraphAngle: 0,
      spiralAngle: 0,
      spiralTick: 0,
      curtainTick: 0,
      // Forge-IX interruptible Regen mechanic
      regenDamageTaken: 0,
      regenBreakGoal: Math.round(maxHp * 0.085),
      regenCooldown: 14
    };

    this.boss = boss;
    this.bossSpawned = true;
    this.enemies.push(boss);

    this.audio.playBossAlarm();
    this.audio.setBossMode(1);
    this.particles.shake(15);
    this.particles.ring(x, y, 240, b.accent, 0.7, 6, 0.22);
    this.showBanner(`⚠ 警告：${b.name} 已降临！`, b.accent, 4.0);
  }

  spawnPickup(x, y, kind, value = 1) {
    // Merge nearby coins if count grows high so mobile stays 60fps
    if (kind === 'coin' && this.pickups.length > 150) {
      for (let i = this.pickups.length - 1; i >= Math.max(0, this.pickups.length - 45); i--) {
        const p = this.pickups[i];
        if (p.kind === 'coin' && !p.magnetized && Math.hypot(p.x - x, p.y - y) < 88) {
          p.value += value;
          return;
        }
      }
    }

    this.pickups.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y + (Math.random() - 0.5) * 18,
      kind, // 'coin' | 'heal' | 'magnet' | 'chest' | 'overdrive'
      value,
      magnetized: false,
      age: 0
    });
  }

  _spawnStageHazard(player) {
    const type = this.stage.mechanicType;
    if (type === 'emp_beacon') {
      if (this.hazards.some((h) => h.type === 'emp_beacon')) return;
      const a = Math.random() * Math.PI * 2;
      const dist = 250 + Math.random() * 170;
      const hx = player.x + Math.cos(a) * dist;
      const hy = player.y + Math.sin(a) * dist;
      if (this.terrain && this.terrain.hitsObstacle(hx, hy, 56)) return;
      this.hazards.push({
        type: 'emp_beacon',
        x: hx,
        y: hy,
        radius: 68,
        charge: 0,
        chargeNeeded: 2.3,
        life: 34
      });
      this.showBanner('检测到 EMP 充能信标！站入光圈充能引爆', '#00f5ff', 2.4);
    } else if (type === 'laser_grid') {
      const count = 2 + (this.elapsed > 200 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const horizontal = i % 2 === 0;
        const offset = (Math.random() - 0.5) * 300;
        this.hazards.push({
          type: 'laser_grid',
          horizontal,
          x: player.x + (horizontal ? 0 : offset),
          y: player.y + (horizontal ? offset : 0),
          width: 26,
          warnTimer: 1.4,
          activeTimer: 0.9,
          fired: false
        });
      }
      this.showBanner('⚠ 熔炉扫描激光启动 — 走位或相位冲刺穿过！', '#ffbe0b', 2.2);
    } else if (type === 'gravity_well') {
      const a = Math.random() * Math.PI * 2;
      const dist = 180 + Math.random() * 140;
      this.hazards.push({
        type: 'gravity_well',
        x: player.x + Math.cos(a) * dist,
        y: player.y + Math.sin(a) * dist,
        radius: 185,
        pull: 165,
        life: 6.2,
        maxLife: 6.2
      });
      this.showBanner('检测到虚空重力奇点！', '#e040fb', 2.0);
    }
  }

  /**
   * High-juice damage handling: front-shield mitigation on Tanks, Boss Regen break tracking,
   * directional impact sparks, hit recoil & scale bounce, crunchy SFX, and Phase 2 Boss Revives!
   */
  damageEnemy(enemy, amount, isCrit, knockX = 0, knockY = 0, onKill = null, hitColor = '#ffffff') {
    if (enemy.dead) return false;
    if (enemy.isBoss && enemy.state === 'reviving') return false;

    let finalDmg = amount;

    // Tank front riot-shield mitigates frontal hits by 28% (encourages flanking / piercing!)
    if (enemy.type === 'tank' && (knockX !== 0 || knockY !== 0)) {
      const kLen = Math.hypot(knockX, knockY) || 1;
      const fx = Math.cos(enemy.angle);
      const fy = Math.sin(enemy.angle);
      // Incoming projectile heading opposite enemy facing means frontal hit
      const dot = (knockX / kLen) * fx + (knockY / kLen) * fy;
      if (dot < -0.45) {
        finalDmg *= 0.72;
        this.particles.spark(enemy.x + fx * enemy.radius, enemy.y + fy * enemy.radius, -knockX * 4, -knockY * 4, '#ffbe0b', 3, 0.2);
      }
    }

    enemy.hp -= finalDmg;
    enemy.hitFlash = 0.14;
    enemy.hitScale = isCrit ? 0.28 : 0.18;

    // Tactile hit-confirm SFX & directional hit sparks!
    this.audio.playImpact(isCrit);
    const sparkCount = isCrit ? 6 : 3;
    for (let s = 0; s < sparkCount; s++) {
      const baseA = (knockX || knockY) ? Math.atan2(knockY, knockX) : Math.random() * Math.PI * 2;
      const a = baseA + (Math.random() - 0.5) * 1.1;
      const sp = (isCrit ? 170 : 110) + Math.random() * 140;
      this.particles.spark(enemy.x, enemy.y, Math.cos(a) * sp, Math.sin(a) * sp, isCrit ? '#ffbe0b' : hitColor, isCrit ? 3.4 : 2.5, 0.24);
    }
    if (isCrit) {
      this.particles.ring(enemy.x, enemy.y, enemy.radius + 18, '#ffbe0b', 0.16, 2.5, 0.08);
    }

    // Smooth knockback impulse
    if (!enemy.isBoss) {
      const kbResist = enemy.elite ? 0.18 : (enemy.type === 'tank' ? 0.28 : 1.0);
      enemy.knockVx += knockX * 12 * kbResist;
      enemy.knockVy += knockY * 12 * kbResist;
    }

    // Track FORGE-IX interruptible Regen break!
    if (enemy.isBoss && enemy.state === 'regen_channel') {
      enemy.regenDamageTaken += finalDmg;
      if (enemy.regenDamageTaken >= enemy.regenBreakGoal) {
        enemy.state = 'chase';
        enemy.stateTimer = 1.8;
        enemy.stunTimer = 1.4;
        enemy.regenDamageTaken = 0;
        this.audio.playShieldBreak();
        this.particles.shake(12);
        this.particles.ring(enemy.x, enemy.y, 180, '#00ff9d', 0.45, 6, 0.22);
        this.particles.floatText(enemy.x, enemy.y - 44, '★ 熔核修复已打断！瘫痪！', '#00ff9d', 17, 1.3);
        this.showBanner('★ 成功打断熔炉回血！BOSS 进入瘫痪！', '#00ff9d', 2.4);
      }
    }

    // Floating damage number
    this.particles.floatText(
      enemy.x,
      enemy.y - enemy.radius * 0.65,
      isCrit ? `${Math.round(finalDmg)}!` : Math.round(finalDmg),
      isCrit ? '#ffbe0b' : '#ffffff',
      isCrit ? 19 : 14,
      isCrit ? 0.72 : 0.48
    );

    if (enemy.hp <= 0) {
      // Check Boss Phase 2 Death-Revive (AEGIS-01 & NYX-Ω)!
      if (enemy.isBoss && !enemy.reviveUsed && (enemy.bossId === 'aegis_01' || enemy.bossId === 'nyx_omega')) {
        enemy.reviveUsed = true;
        enemy.phase = 2;
        enemy.hp = 1;
        enemy.state = 'reviving';
        enemy.stateTimer = 1.75;
        this.enemyBullets.length = 0; // Clear bullets for dramatic transition
        this.audio.playExplosion(true);
        this.audio.setBossMode(2);
        this.particles.shake(18);
        this.particles.ring(enemy.x, enemy.y, 280, '#ff2055', 0.85, 8, 0.25);
        this.particles.burst(enemy.x, enemy.y, enemy.accent, 42, 90, 360, 5, 0.75);
        // Drop a tactical heal pack for the player!
        this.spawnPickup(enemy.x, enemy.y, 'heal', 40);
        this.showBanner(`⚠ 警告：${enemy.name} 启动过载重构 — 进入二阶段狂暴！`, '#ff2055', 4.0);
        return false;
      }

      enemy.dead = true;
      this._handleEnemyDeath(enemy);
      if (onKill) onKill(enemy);
      return true;
    }
    return false;
  }

  _handleEnemyDeath(enemy) {
    this.particles.burst(
      enemy.x,
      enemy.y,
      enemy.color,
      enemy.isBoss ? 56 : (enemy.elite ? 24 : 9),
      70,
      enemy.isBoss ? 440 : 230,
      enemy.isBoss ? 6 : 3.5,
      enemy.isBoss ? 0.95 : 0.42
    );

    if (enemy.isBoss) {
      this.audio.playExplosion(true);
      this.audio.setBossMode(0);
      this.particles.shake(22);
      this.particles.ring(enemy.x, enemy.y, 350, enemy.accent, 0.8, 9, 0.28);
      if (this.onXpReward) this.onXpReward(160);
      for (let i = 0; i < 14; i++) this.spawnPickup(enemy.x, enemy.y, 'coin', 6);
      this.spawnPickup(enemy.x, enemy.y, 'chest', 1);
      this.boss = null;
      this.bossDefeated = true;
      return;
    }

    // Grant XP directly on every kill (no need to pick up XP gems!)
    if (this.onXpReward && enemy.xp > 0) {
      this.onXpReward(enemy.xp);
    }

    if (enemy.elite) {
      this.audio.playExplosion(false);
      this.particles.shake(9);
      this.particles.ring(enemy.x, enemy.y, 120, '#ffbe0b', 0.45, 5, 0.2);
      this.spawnPickup(enemy.x, enemy.y, 'chest', 1);
      for (let c = 0; c < 3; c++) this.spawnPickup(enemy.x, enemy.y, 'coin', 4);
      return;
    }

    this.audio.playEnemyPop();

    if (enemy.type === 'splitter' && !enemy.mini && this.enemies.length < 240) {
      for (let i = 0; i < 2; i++) {
        this.spawnEnemy('swarmer', enemy, {
          x: enemy.x + (Math.random() - 0.5) * 32,
          y: enemy.y + (Math.random() - 0.5) * 32,
          hpScale: 0.48,
          sizeScale: 0.78,
          speedScale: 1.15,
          mini: true
        });
      }
    }

    if (enemy.type === 'bomber') {
      this.particles.ring(enemy.x, enemy.y, 82, '#ff1744', 0.3, 4, 0.2);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.random() * 0.4;
        this._fireEnemyBullet(enemy.x, enemy.y, Math.cos(a) * 210, Math.sin(a) * 210, enemy.damage * 0.6, '#ff1744', 5.5, false, 1.35);
      }
    }

    // Every killed enemy drops collectible Gold Data Coins!
    this.spawnPickup(enemy.x, enemy.y, 'coin', enemy.coinValue || 1);
    const r = Math.random();
    if (r < 0.011) {
      this.spawnPickup(enemy.x, enemy.y, 'heal', 26);
    } else if (r < 0.016) {
      this.spawnPickup(enemy.x, enemy.y, 'magnet', 1);
    }
  }

  _fireEnemyBullet(x, y, vx, vy, damage, color = '#ff2055', radius = 6.5, homing = false, life = 4.5) {
    if (this.enemyBullets.length > 220) return;
    this.enemyBullets.push({ x, y, vx, vy, damage, color, radius, homing, life });
  }

  // Full-screen sweeping bullet curtain (with rhythmic dodgeable gaps!)
  _fireScreenCurtain(player, damage, horizontal, gapPhase) {
    const span = 520;
    const count = 13;
    const speed = 225;
    for (let i = 0; i < count; i++) {
      // Leave clear safe corridor gaps every 4th lane
      if ((i + gapPhase) % 4 === 0) continue;
      const offset = -span + (i / (count - 1)) * span * 2;
      if (horizontal) {
        const fromLeft = gapPhase % 2 === 0;
        const sx = player.x + (fromLeft ? -560 : 560);
        const sy = player.y + offset;
        this._fireEnemyBullet(sx, sy, fromLeft ? speed : -speed, 0, damage, '#ff2055', 7, false, 5.5);
      } else {
        const fromTop = gapPhase % 2 === 0;
        const sx = player.x + offset;
        const sy = player.y + (fromTop ? -400 : 400);
        this._fireEnemyBullet(sx, sy, 0, fromTop ? speed : -speed, damage, '#ff6b35', 7, false, 5.2);
      }
    }
  }

  _updateBoss(boss, dt, player, onPlayerHit) {
    const dx = player.x - boss.x;
    const dy = player.y - boss.y;
    const dist = Math.hypot(dx, dy) || 1;
    const dirX = dx / dist;
    const dirY = dy / dist;

    boss.stateTimer -= dt;
    boss.angle += dt * (boss.phase === 2 ? 1.8 : 1.0);

    // Phase 2 Dramatic Revive Sequence!
    if (boss.state === 'reviving') {
      const targetHp = Math.round(boss.maxHp * (boss.bossId === 'aegis_01' ? 0.65 : 0.60));
      const prog = Math.min(1, 1 - Math.max(0, boss.stateTimer) / 1.75);
      boss.hp = Math.max(1, Math.round(targetHp * prog));
      boss.hpTrail = boss.hp;
      if (Math.random() < 0.5) {
        this.particles.spark(boss.x + (Math.random() - 0.5) * 120, boss.y + (Math.random() - 0.5) * 120, 0, 0, '#ff2055', 4, 0.3);
      }
      if (boss.stateTimer <= 0) {
        boss.hp = targetHp;
        boss.hpTrail = targetHp;
        boss.speed *= 1.18;
        boss.color = '#ff1744';
        boss.state = 'chase';
        boss.stateTimer = 1.1;
        this.particles.ring(boss.x, boss.y, 260, '#ff1744', 0.5, 7, 0.25);
        this.particles.shake(14);
      }
      return;
    }

    if (boss.bossId === 'aegis_01') {
      if (boss.state === 'chase') {
        boss.x += dirX * boss.speed * dt;
        boss.y += dirY * boss.speed * dt;
        if (boss.stateTimer <= 0) {
          const cycleLen = boss.phase === 2 ? 4 : 3;
          boss.attackIndex = (boss.attackIndex + 1) % cycleLen;
          if (boss.attackIndex === 0) {
            const bullets = boss.phase === 2 ? 22 : 16;
            for (let i = 0; i < bullets; i++) {
              const a = (i / bullets) * Math.PI * 2 + boss.angle;
              this._fireEnemyBullet(boss.x, boss.y, Math.cos(a) * 245, Math.sin(a) * 245, boss.damage * 0.72, '#ff2055', 7);
            }
            this.particles.ring(boss.x, boss.y, 140, '#ff2055', 0.4, 4, 0.18);
            boss.state = 'chase';
            boss.stateTimer = boss.phase === 2 ? 1.4 : 1.8;
          } else if (boss.attackIndex === 1) {
            boss.state = 'laser_warn';
            boss.stateTimer = 1.0;
            boss.laserAngle = Math.atan2(dy, dx);
          } else if (boss.attackIndex === 2) {
            boss.state = 'charge_warn';
            boss.stateTimer = 0.8;
            boss.telegraphAngle = Math.atan2(dy, dx);
            boss.chargeVx = Math.cos(boss.telegraphAngle) * 580;
            boss.chargeVy = Math.sin(boss.telegraphAngle) * 580;
          } else {
            // Phase 2 Signature: Full-Screen Alternating Curtain Barrage!
            boss.state = 'curtain';
            boss.stateTimer = 2.6;
            boss.curtainTick = 0;
            this.showBanner('⚠ AEGIS-01 释放全屏交错弹幕矩阵！', '#ff2055', 2.4);
          }
        }
      } else if (boss.state === 'curtain') {
        boss.curtainTick -= dt;
        if (boss.curtainTick <= 0) {
          boss.curtainTick = 0.78;
          const waveNum = Math.floor(boss.stateTimer * 2);
          this._fireScreenCurtain(player, boss.damage * 0.72, waveNum % 2 === 0, waveNum);
          this.audio.playMissile();
        }
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          boss.stateTimer = 1.6;
        }
      } else if (boss.state === 'laser_warn') {
        if (boss.stateTimer <= 0) {
          boss.state = 'laser_sweep';
          boss.stateTimer = 2.1;
          this.audio.playRailgun();
        }
      } else if (boss.state === 'laser_sweep') {
        const beams = boss.phase === 2 ? 6 : 4;
        boss.laserAngle += dt * (boss.phase === 2 ? 0.85 : 0.98);
        for (let k = 0; k < beams; k++) {
          const a = boss.laserAngle + (k * Math.PI * 2) / beams;
          if (this._pointToRayDist(player.x, player.y, boss.x, boss.y, a, 580) < player.radius + 11) {
            onPlayerHit(boss.damage * 0.8, boss.x, boss.y);
          }
        }
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          boss.stateTimer = 1.5;
        }
      } else if (boss.state === 'charge_warn') {
        if (boss.stateTimer <= 0) {
          boss.state = 'charging';
          boss.stateTimer = 0.62;
          this.audio.playDash();
        }
      } else if (boss.state === 'charging') {
        boss.x += boss.chargeVx * dt;
        boss.y += boss.chargeVy * dt;
        if (Math.random() < 0.6) {
          this.particles.spark(boss.x, boss.y, -boss.chargeVx * 0.2, -boss.chargeVy * 0.2, boss.accent, 4, 0.3);
        }
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          boss.stateTimer = 1.45;
        }
      }
    } else if (boss.bossId === 'forge_ix') {
      // Transition to Phase 2 Enrage at <= 55% HP
      if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.55) {
        boss.phase = 2;
        this.audio.setBossMode(2);
        this.particles.ring(boss.x, boss.y, 240, '#ffbe0b', 0.6, 7, 0.24);
        this.showBanner('⚠ FORGE-IX 过载狂暴！解锁全屏火雨弹幕！', '#ffbe0b', 3.2);
      }

      boss.regenCooldown -= dt;

      if (boss.state === 'regen_channel') {
        // Regenerate 4.5% Max HP/sec unless player breaks the threshold!
        const healAmt = boss.maxHp * 0.045 * dt;
        boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
        boss.hpTrail = Math.max(boss.hpTrail, boss.hp);
        if (Math.random() < 0.4) {
          this.particles.spark(boss.x + (Math.random() - 0.5) * 90, boss.y + (Math.random() - 0.5) * 90, 0, -60, '#00ff9d', 3.5, 0.35);
        }
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          boss.stateTimer = 1.6;
          boss.regenCooldown = 16;
          this.showBanner('FORGE-IX 熔核修复完成！', '#ff6b35', 2.0);
        }
        return;
      }

      if (boss.state === 'chase') {
        boss.x += dirX * boss.speed * dt;
        boss.y += dirY * boss.speed * dt;

        // Periodic Interruptible Regen Channel when below 85% HP!
        if (boss.regenCooldown <= 0 && boss.hp < boss.maxHp * 0.85) {
          boss.state = 'regen_channel';
          boss.stateTimer = 4.6;
          boss.regenDamageTaken = 0;
          boss.regenCooldown = 18;
          this.audio.playBossAlarm();
          this.showBanner('⚠ FORGE-IX 启动熔核回血！集中火力打破护盾打断！', '#00ff9d', 3.4);
          return;
        }

        if (boss.stateTimer <= 0) {
          const cycleLen = boss.phase === 2 ? 4 : 3;
          boss.attackIndex = (boss.attackIndex + 1) % cycleLen;
          if (boss.attackIndex === 0) {
            for (let i = 0; i < 4; i++) {
              const a = (i / 4) * Math.PI * 2 + boss.angle;
              this.spawnEnemy('bomber', player, {
                x: boss.x + Math.cos(a) * 85,
                y: boss.y + Math.sin(a) * 85,
                hpScale: 0.68
              });
            }
            this.particles.ring(boss.x, boss.y, 130, '#ffbe0b', 0.4, 4, 0.2);
            boss.state = 'chase';
            boss.stateTimer = 1.9;
          } else if (boss.attackIndex === 1) {
            boss.state = 'laser_warn';
            boss.stateTimer = 1.0;
            boss.laserAngle = Math.atan2(dy, dx);
          } else if (boss.attackIndex === 2) {
            for (let w = 0; w < 2; w++) {
              const count = 16;
              const spd = w === 0 ? 225 : 300;
              for (let i = 0; i < count; i++) {
                const a = (i / count) * Math.PI * 2 + w * 0.2;
                this._fireEnemyBullet(boss.x, boss.y, Math.cos(a) * spd, Math.sin(a) * spd, boss.damage * 0.72, '#ff6b35', 7.5);
              }
            }
            this.particles.ring(boss.x, boss.y, 200, '#ff6b35', 0.45, 6, 0.22);
            this.particles.shake(8);
            boss.state = 'chase';
            boss.stateTimer = 1.8;
          } else {
            boss.state = 'curtain';
            boss.stateTimer = 2.6;
            boss.curtainTick = 0;
            this.showBanner('⚠ FORGE-IX 倾泻全屏交叉火雨！', '#ff6b35', 2.2);
          }
        }
      } else if (boss.state === 'curtain') {
        boss.curtainTick -= dt;
        if (boss.curtainTick <= 0) {
          boss.curtainTick = 0.82;
          const waveNum = Math.floor(boss.stateTimer * 2);
          this._fireScreenCurtain(player, boss.damage * 0.72, false, waveNum);
          this.audio.playMissile();
        }
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          boss.stateTimer = 1.7;
        }
      } else if (boss.state === 'laser_warn') {
        if (boss.stateTimer <= 0) {
          boss.state = 'laser_sweep';
          boss.stateTimer = 1.65;
          this.audio.playRailgun();
        }
      } else if (boss.state === 'laser_sweep') {
        boss.laserAngle += dt * 0.65;
        for (let k = 0; k < 4; k++) {
          const a = boss.laserAngle + (k * Math.PI) / 2;
          if (this._pointToRayDist(player.x, player.y, boss.x, boss.y, a, 590) < player.radius + 13) {
            onPlayerHit(boss.damage * 0.82, boss.x, boss.y);
          }
        }
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          boss.stateTimer = 1.6;
        }
      }
    } else {
      // NYX-Ω: Phase 1 Teleport + Homing + Spiral; Phase 2 Revive + Gravity Pull + Full-Screen Dual Spiral Storm!
      if (boss.state === 'chase') {
        boss.x += dirX * boss.speed * dt;
        boss.y += dirY * boss.speed * dt;
        if (boss.stateTimer <= 0) {
          const cycleLen = boss.phase === 2 ? 4 : 3;
          boss.attackIndex = (boss.attackIndex + 1) % cycleLen;
          if (boss.attackIndex === 0) {
            this.particles.burst(boss.x, boss.y, '#e040fb', 20, 80, 240, 4, 0.45);
            const a = Math.random() * Math.PI * 2;
            boss.x = player.x + Math.cos(a) * 290;
            boss.y = player.y + Math.sin(a) * 290;
            this.particles.ring(boss.x, boss.y, 120, '#ff2055', 0.4, 5, 0.22);
            this.audio.playDash();
            const orbs = boss.phase === 2 ? 6 : 4;
            for (let i = 0; i < orbs; i++) {
              const oa = (i / orbs) * Math.PI * 2;
              this._fireEnemyBullet(boss.x, boss.y, Math.cos(oa) * 180, Math.sin(oa) * 180, boss.damage * 0.72, '#e040fb', 8, true, 4.4);
            }
            boss.state = 'chase';
            boss.stateTimer = 1.7;
          } else if (boss.attackIndex === 1) {
            boss.state = 'spiral';
            boss.stateTimer = boss.phase === 2 ? 2.8 : 2.2;
            boss.spiralAngle = Math.atan2(dy, dx);
            boss.spiralTick = 0;
          } else if (boss.attackIndex === 2) {
            boss.state = 'charge_warn';
            boss.stateTimer = 0.72;
            boss.telegraphAngle = Math.atan2(dy, dx);
            boss.chargeVx = Math.cos(boss.telegraphAngle) * 620;
            boss.chargeVy = Math.sin(boss.telegraphAngle) * 620;
          } else {
            boss.state = 'curtain';
            boss.stateTimer = 2.6;
            boss.curtainTick = 0;
            this.showBanner('⚠ NYX-Ω 展开虚空全屏弹幕风暴！', '#e040fb', 2.4);
          }
        }
      } else if (boss.state === 'curtain') {
        boss.curtainTick -= dt;
        // Gentle void pull toward boss during storm
        if (player.dashTimer <= 0 && dist > 90 && dist < 460) {
          player.x -= dirX * 70 * dt;
          player.y -= dirY * 70 * dt;
        }
        if (boss.curtainTick <= 0) {
          boss.curtainTick = 0.76;
          const waveNum = Math.floor(boss.stateTimer * 2);
          this._fireScreenCurtain(player, boss.damage * 0.7, waveNum % 2 === 0, waveNum);
          this.audio.playMissile();
        }
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          boss.stateTimer = 1.6;
        }
      } else if (boss.state === 'spiral') {
        boss.spiralTick -= dt;
        boss.spiralAngle += dt * (boss.phase === 2 ? 4.4 : 3.4);
        if (boss.spiralTick <= 0) {
          boss.spiralTick = 0.13;
          const arms = boss.phase === 2 ? 5 : 3;
          for (let k = 0; k < arms; k++) {
            const a = boss.spiralAngle + (k * Math.PI * 2) / arms;
            this._fireEnemyBullet(boss.x, boss.y, Math.cos(a) * 265, Math.sin(a) * 265, boss.damage * 0.66, '#ff2055', 6.5);
          }
        }
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          boss.stateTimer = 1.6;
        }
      } else if (boss.state === 'charge_warn') {
        if (boss.stateTimer <= 0) {
          boss.state = 'charging';
          boss.stateTimer = 0.52;
          this.audio.playDash();
        }
      } else if (boss.state === 'charging') {
        boss.x += boss.chargeVx * dt;
        boss.y += boss.chargeVy * dt;
        if (boss.stateTimer <= 0) {
          boss.state = 'chase';
          boss.stateTimer = 1.45;
        }
      }
    }
  }

  _pointToRayDist(px, py, ox, oy, angle, length) {
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const vx = px - ox;
    const vy = py - oy;
    const proj = vx * ux + vy * uy;
    if (proj < 0 || proj > length) return 99999;
    return Math.abs(vx * -uy + vy * ux);
  }

  update(dt, player, onPlayerHit, onPickupCollected) {
    this.elapsed += dt;
    if (this.bannerTimer > 0) this.bannerTimer -= dt;

    // Boss spawn at 8:00 (and periodically in Endless)
    if (!this.endless && !this.bossSpawned && this.elapsed >= this.stage.bossTime) {
      this.spawnBoss(player);
    } else if (this.endless && !this.boss && this.elapsed >= this.nextEliteTime + 60) {
      this.spawnBoss(player);
    }

    // Encirclement Surge Wave
    if (this.elapsed >= this.nextSurgeTime && !this.boss) {
      this._spawnEncirclementSurge(player);
      this.nextSurgeTime += this.endless ? 38 : 62;
    }

    // Elite spawn
    if (this.elapsed >= this.nextEliteTime && !this.boss) {
      const cfg = this._getWaveConfig();
      const pick = cfg.types[Math.floor(Math.random() * cfg.types.length)];
      this.spawnEnemy(pick, player, { elite: true });
      this.showBanner('⚠ 精英单位接近 — 击杀掉落超武补给箱！', '#ffbe0b', 2.8);
      this.nextEliteTime += this.endless ? 48 : 78;
    }

    // Stage dynamic hazard
    if (this.elapsed >= this.nextHazardTime) {
      this._spawnStageHazard(player);
      this.nextHazardTime += this.stage.mechanicType === 'emp_beacon' ? 38 : 22;
    }

    // Smooth wave spawning — dispersed spawn angles to prevent clumping right at spawn!
    const wave = this._getWaveConfig();
    const maxAllowed = this.boss ? Math.floor(wave.maxCount * 0.38) : wave.maxCount;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < maxAllowed) {
      const rate = wave.rate * (this.endless ? 1.35 : 1);
      this.spawnTimer = 1 / rate;
      const batch = this.elapsed > 210 ? 3 : (this.elapsed > 75 ? 2 : 1);
      for (let b = 0; b < batch; b++) {
        if (this.enemies.length >= maxAllowed) break;
        const typeKey = wave.types[Math.floor(Math.random() * wave.types.length)];
        const a = Math.random() * Math.PI * 2;
        const dist = 520 + Math.random() * 140;
        this.spawnEnemy(typeKey, player, {
          x: player.x + Math.cos(a) * dist,
          y: player.y + Math.sin(a) * dist
        });
      }
    }

    // Rebuild spatial hash
    this.hash.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      if (!this.enemies[i].dead) this.hash.insert(this.enemies[i]);
    }

    // Update stage dynamic hazards
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      if (h.type === 'emp_beacon') {
        h.life -= dt;
        const dist = Math.hypot(player.x - h.x, player.y - h.y);
        if (dist <= h.radius + player.radius) {
          h.charge += dt;
          if (Math.random() < 0.35) {
            this.particles.spark(h.x, h.y, (Math.random() - 0.5) * 90, (Math.random() - 0.5) * 90, '#00f5ff', 2.5, 0.25);
          }
          if (h.charge >= h.chargeNeeded) {
            this.audio.playExplosion(true);
            this.particles.shake(12);
            this.particles.ring(h.x, h.y, 440, '#00f5ff', 0.65, 8, 0.22);
            for (const e of this.enemies) {
              if (e.dead) continue;
              if (Math.hypot(e.x - h.x, e.y - h.y) <= 440) {
                e.stunTimer = e.isBoss ? 0.4 : 1.6;
                this.damageEnemy(e, e.isBoss ? 360 : e.maxHp * 0.8, true, 0, 0, null, '#00f5ff');
              }
            }
            this.spawnPickup(h.x, h.y, 'heal', 30);
            for (let c = 0; c < 4; c++) this.spawnPickup(h.x, h.y, 'coin', 5);
            this.showBanner('EMP 信标已引爆！全屏敌军遭受电磁瘫痪', '#00f5ff', 2.4);
            this.hazards.splice(i, 1);
            continue;
          }
        }
        if (h.life <= 0) this.hazards.splice(i, 1);
      } else if (h.type === 'laser_grid') {
        if (h.warnTimer > 0) {
          h.warnTimer -= dt;
          if (h.warnTimer <= 0 && !h.fired) {
            h.fired = true;
            this.audio.playRailgun();
            this.particles.shake(5);
          }
        } else {
          h.activeTimer -= dt;
          const dist = h.horizontal ? Math.abs(player.y - h.y) : Math.abs(player.x - h.x);
          if (dist < h.width * 0.5 + player.radius * 0.72) {
            onPlayerHit(24 * (this.stage.enemyDmgMult || 1), h.x, h.y);
          }
          if (h.activeTimer <= 0) this.hazards.splice(i, 1);
        }
      } else if (h.type === 'gravity_well') {
        h.life -= dt;
        const pdx = h.x - player.x;
        const pdy = h.y - player.y;
        const pDist = Math.hypot(pdx, pdy) || 1;
        if (pDist < h.radius && pDist > 16 && player.dashTimer <= 0) {
          const factor = (1 - pDist / h.radius) * h.pull * 0.52;
          player.x += (pdx / pDist) * factor * dt;
          player.y += (pdy / pDist) * factor * dt;
        }
        const near = this.hash.query(h.x, h.y, h.radius, this._queryBuf);
        for (let j = 0; j < near.length; j++) {
          const e = near[j];
          if (e.dead || e.isBoss) continue;
          const edx = h.x - e.x;
          const edy = h.y - e.y;
          const ed = Math.hypot(edx, edy) || 1;
          if (ed < h.radius && ed > 14) {
            e.x += (edx / ed) * h.pull * 0.42 * dt;
            e.y += (edy / ed) * h.pull * 0.42 * dt;
          }
        }
        if (h.life <= 0) {
          this.particles.ring(h.x, h.y, 130, '#e040fb', 0.35, 4, 0.16);
          this.hazards.splice(i, 1);
        }
      }
    }

    const spdFactor = this._speedFactor();

    // Update enemies with smooth asymptotic speed + anti-clumping steering!
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.hitScale > 0) e.hitScale = Math.max(0, e.hitScale - dt * 2.2);
      if (e.trapCooldown > 0) e.trapCooldown -= dt;

      // Smooth white trailing HP bar decay!
      if (e.hpTrail > e.hp) {
        e.hpTrail = Math.max(e.hp, e.hpTrail - e.maxHp * 0.85 * dt);
      } else {
        e.hpTrail = e.hp;
      }

      // Apply decaying knockback recoil
      if (Math.abs(e.knockVx) > 2 || Math.abs(e.knockVy) > 2) {
        e.x += e.knockVx * dt;
        e.y += e.knockVy * dt;
        const decay = Math.pow(0.002, dt);
        e.knockVx *= decay;
        e.knockVy *= decay;
      }

      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        continue;
      }

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (!e.isBoss && !e.elite && dist > 1100) {
        const a = Math.random() * Math.PI * 2;
        e.x = player.x + Math.cos(a) * 580;
        e.y = player.y + Math.sin(a) * 580;
        continue;
      }

      if (e.isBoss) {
        this._updateBoss(e, dt, player, onPlayerHit);
      } else {
        const baseAngle = Math.atan2(dy, dx);
        const curSpeed = e.baseSpeed * spdFactor;
        let moveVx = 0;
        let moveVy = 0;

        // Flanking angle tapers to 0 near player so enemies spread wide instead of clumping!
        const flankWeight = Math.min(1, Math.max(0, (dist - 125) / 260));
        let steerAngle = baseAngle + e.flankAngle * flankWeight;

        if (e.type === 'swarmer') {
          e.zigPhase += dt * 5.2;
          steerAngle += Math.sin(e.zigPhase) * 0.34 * flankWeight;
          moveVx = Math.cos(steerAngle) * curSpeed;
          moveVy = Math.sin(steerAngle) * curSpeed;
          e.angle = steerAngle;
        } else if (e.type === 'shooter') {
          // Shooters orbit/strafe around player at mid-range instead of clumping with melee!
          e.angle = baseAngle;
          const tangent = baseAngle + e.strafeDir * (Math.PI / 2);
          if (dist < 230) {
            moveVx = -Math.cos(baseAngle) * curSpeed * 0.55 + Math.cos(tangent) * curSpeed * 0.7;
            moveVy = -Math.sin(baseAngle) * curSpeed * 0.55 + Math.sin(tangent) * curSpeed * 0.7;
          } else if (dist < 330) {
            moveVx = Math.cos(tangent) * curSpeed * 0.85;
            moveVy = Math.sin(tangent) * curSpeed * 0.85;
          } else {
            moveVx = Math.cos(steerAngle) * curSpeed;
            moveVy = Math.sin(steerAngle) * curSpeed;
          }

          if (e.chargeTimer > 0) {
            e.chargeTimer -= dt;
            moveVx *= 0.25;
            moveVy *= 0.25;
            if (e.chargeTimer <= 0) {
              const shots = e.elite ? 5 : 2;
              for (let s = 0; s < shots; s++) {
                const spread = (s - (shots - 1) / 2) * 0.16;
                const a = baseAngle + spread;
                this._fireEnemyBullet(e.x, e.y, Math.cos(a) * 265, Math.sin(a) * 265, e.damage * 0.85, '#ff2055', 6.5);
              }
              e.shootTimer = e.elite ? 1.65 : 2.35;
            }
          } else {
            e.shootTimer -= dt;
            if (e.shootTimer <= 0 && dist < 520) {
              e.chargeTimer = 0.55; // Visible purple charge ring telegraph!
            }
          }
        } else if (e.type === 'dasher') {
          if (e.lungeWarnTimer > 0) {
            // Telegraph phase: brake, lock red laser sightline!
            e.lungeWarnTimer -= dt;
            e.angle = e.lungeAngle;
            moveVx = 0;
            moveVy = 0;
            if (e.lungeWarnTimer <= 0) {
              e.lungeDuration = 0.46;
              this.audio.playDash();
            }
          } else if (e.lungeDuration > 0) {
            e.lungeDuration -= dt;
            e.angle = e.lungeAngle;
            moveVx = Math.cos(e.lungeAngle) * curSpeed * 2.35;
            moveVy = Math.sin(e.lungeAngle) * curSpeed * 2.35;
            if (Math.random() < 0.5) {
              this.particles.spark(e.x, e.y, -moveVx * 0.15, -moveVy * 0.15, '#ff5a1f', 2.8, 0.2);
            }
          } else {
            e.lungeCooldown -= dt;
            e.angle = baseAngle;
            moveVx = Math.cos(steerAngle) * curSpeed;
            moveVy = Math.sin(steerAngle) * curSpeed;
            if (e.lungeCooldown <= 0 && dist < 340) {
              e.lungeWarnTimer = 0.62;
              e.lungeAngle = baseAngle;
              e.lungeCooldown = 2.8;
            }
          }
        } else {
          e.angle = baseAngle;
          moveVx = Math.cos(steerAngle) * curSpeed;
          moveVy = Math.sin(steerAngle) * curSpeed;
        }

        if (e.elite && e.type !== 'shooter') {
          e.shootTimer -= dt;
          if (e.shootTimer <= 0 && dist < 480) {
            e.shootTimer = 2.8;
            for (let k = 0; k < 8; k++) {
              const a = (k / 8) * Math.PI * 2 + e.angle;
              this._fireEnemyBullet(e.x, e.y, Math.cos(a) * 225, Math.sin(a) * 225, e.damage * 0.7, '#ff2055', 6.5);
            }
          }
        }

        // Strong Boids anti-clumping + hard circle depenetration!
        let sepX = 0;
        let sepY = 0;
        const searchR = e.radius * 2.9;
        const neighbors = this.hash.query(e.x, e.y, searchR, this._queryBuf);
        for (let j = 0; j < neighbors.length; j++) {
          const other = neighbors[j];
          if (other === e || other.dead) continue;
          const ox = e.x - other.x;
          const oy = e.y - other.y;
          const minSep = e.radius + other.radius + 7; // Keep comfortable personal space!
          const dSq = ox * ox + oy * oy;
          if (dSq < minSep * minSep) {
            const d = Math.sqrt(dSq) || 0.01;
            const nx = ox / d;
            const ny = oy / d;
            const overlap = minSep - d;
            // Direct positional separation stops overlapping stacks instantly!
            e.x += nx * overlap * 0.36;
            e.y += ny * overlap * 0.36;
            const push = overlap / minSep;
            sepX += nx * push * 260;
            sepY += ny * push * 260;
          }
        }

        // Terrain conveyor belt push & active floor traps hurting lured enemies!
        if (this.terrain) {
          const fl = this.terrain.getFloorInteractions(e.x, e.y, e.radius);
          if (fl.conveyor) {
            moveVx += fl.conveyor.vx * 0.85;
            moveVy += fl.conveyor.vy * 0.85;
          }
          if (fl.activeTrap && e.trapCooldown <= 0) {
            e.trapCooldown = 0.65;
            this.damageEnemy(e, fl.activeTrap.damage * 0.85, false, 0, 0, null, '#ff6b35');
          }
        }

        e.x += (moveVx + sepX) * dt;
        e.y += (moveVy + sepY) * dt;

        if (this.terrain) this.terrain.resolveCircle(e);
      }

      const touchDist = e.radius + player.radius;
      if (dx * dx + dy * dy < touchDist * touchDist) {
        onPlayerHit(e.damage, e.x, e.y);
        if (e.type === 'bomber' && !e.elite) {
          e.dead = true;
          this._handleEnemyDeath(e);
        }
      }
    }

    // Update enemy bullets (terrain cover blocks them!)
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.enemyBullets.splice(i, 1);
        continue;
      }
      if (b.homing) {
        const dx = player.x - b.x;
        const dy = player.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        b.vx += (dx / d) * 200 * dt;
        b.vy += (dy / d) * 200 * dt;
        const sp = Math.hypot(b.vx, b.vy) || 1;
        if (sp > 235) {
          b.vx = (b.vx / sp) * 235;
          b.vy = (b.vy / sp) * 235;
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (this.terrain && this.terrain.hitsObstacle(b.x, b.y, b.radius)) {
        this.particles.burst(b.x, b.y, '#ff2055', 4, 40, 120, 2.5, 0.22);
        this.enemyBullets.splice(i, 1);
        continue;
      }

      const hitR = b.radius + player.radius * 0.85;
      const dx = player.x - b.x;
      const dy = player.y - b.y;
      if (dx * dx + dy * dy < hitR * hitR) {
        onPlayerHit(b.damage, b.x, b.y);
        this.particles.burst(b.x, b.y, '#ff2055', 6, 40, 130, 2.8, 0.25);
        this.enemyBullets.splice(i, 1);
      }
    }

    // Update pickups
    const pickR = player.pickupRadius;
    const pickRSq = pickR * pickR;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;
      const dx = player.x - p.x;
      const dy = player.y - p.y;
      const dSq = dx * dx + dy * dy;

      if (p.kind !== 'chest' && dSq < pickRSq) {
        p.magnetized = true;
      }

      if (p.magnetized) {
        const d = Math.sqrt(dSq) || 1;
        const speed = 560 + Math.min(350, p.age * 160);
        p.x += (dx / d) * speed * dt;
        p.y += (dy / d) * speed * dt;
      }

      const collectR = p.kind === 'chest' ? player.radius + 22 : player.radius + 14;
      if (dSq < collectR * collectR) {
        if (p.kind === 'magnet') {
          for (const other of this.pickups) {
            if (other.kind === 'xp' || other.kind === 'coin') other.magnetized = true;
          }
          this.particles.ring(player.x, player.y, 260, '#00f5ff', 0.45, 5, 0.14);
        }
        onPickupCollected(p);
        this.pickups.splice(i, 1);
      }
    }
  }
}
