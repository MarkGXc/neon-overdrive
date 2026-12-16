/**
 * 6 Base Weapons + 6 Passive Chips + 6 Overclocked Evolutions (v2.0 balanced scaling)
 * Flattened late-game runaway power so late waves & 2-phase Bosses remain genuinely exciting!
 */

export const PASSIVES = {
  overclock: {
    id: 'overclock',
    name: '超频核心',
    en: 'OVERCLOCK CORE',
    icon: '⚡',
    color: '#00f5ff',
    maxLevel: 5,
    pairsWith: 'pulse',
    desc: '所有武器攻击冷却缩短 +6% / 级',
    statPerLevel: { cooldownMult: -0.06 }
  },
  amplifier: {
    id: 'amplifier',
    name: '扩域增幅',
    en: 'AREA AMPLIFIER',
    icon: '◎',
    color: '#7c4dff',
    maxLevel: 5,
    pairsWith: 'orbit',
    desc: '武器攻击范围与弹体尺寸 +10% / 级',
    statPerLevel: { areaMult: 0.10 }
  },
  crit_matrix: {
    id: 'crit_matrix',
    name: '暴击矩阵',
    en: 'CRIT MATRIX',
    icon: '✦',
    color: '#ff2a85',
    maxLevel: 5,
    pairsWith: 'lightning',
    desc: '全伤害 +8%，暴击率 +4% / 级',
    statPerLevel: { damageMult: 0.08, critChance: 0.04 }
  },
  nano_shield: {
    id: 'nano_shield',
    name: '纳米护盾',
    en: 'NANO SHIELD',
    icon: '◈',
    color: '#00ff9d',
    maxLevel: 5,
    pairsWith: 'nova',
    desc: '最大生命 +18，每秒生命回复 +0.6 / 级',
    statPerLevel: { maxHpFlat: 18, hpRegen: 0.6 }
  },
  thruster: {
    id: 'thruster',
    name: '量子推进器',
    en: 'QUANTUM THRUSTER',
    icon: '»',
    color: '#ffbe0b',
    maxLevel: 5,
    pairsWith: 'railgun',
    desc: '移动速度 +7%，弹体穿透 +1（1/3/5级）',
    statPerLevel: { moveSpeedMult: 0.07, pierceEveryTwo: true }
  },
  magnet_core: {
    id: 'magnet_core',
    name: '磁力核心',
    en: 'MAGNET CORE',
    icon: '❂',
    color: '#ff6b35',
    maxLevel: 5,
    pairsWith: 'swarm',
    desc: '金币与道具吸附范围 +26%，弹幕数量 +1（3级）',
    statPerLevel: { pickupMult: 0.26, bonusProjAt: [3] }
  }
};

export const WEAPONS = {
  pulse: {
    id: 'pulse',
    name: '脉冲速射炮',
    en: 'PULSE BLASTER',
    icon: '⌖',
    color: '#00f5ff',
    maxLevel: 5,
    passivePair: 'overclock',
    evolvedId: 'photon_storm',
    desc: '锁定最近目标发射高能脉冲弹，穿透弹撞墙可反弹',
    levels: [
      { damage: 17, cooldown: 0.56, count: 1, speed: 650, pierce: 1, size: 6, desc: '发射 1 发高能脉冲弹' },
      { damage: 21, cooldown: 0.51, count: 2, speed: 670, pierce: 1, size: 6.5, desc: '弹幕 +1，伤害与射速提升' },
      { damage: 25, cooldown: 0.47, count: 2, speed: 690, pierce: 2, size: 7, desc: '穿透 +1（可撞墙反弹）' },
      { damage: 30, cooldown: 0.43, count: 3, speed: 715, pierce: 2, size: 7.5, desc: '扇形 3 连发，射速提升' },
      { damage: 36, cooldown: 0.39, count: 3, speed: 740, pierce: 3, size: 8, desc: '3 连发高穿透脉冲齐射（可超武进化）' }
    ]
  },
  orbit: {
    id: 'orbit',
    name: '轨道浮游炮',
    en: 'ORBITAL DRONES',
    icon: '◉',
    color: '#9d7bff',
    maxLevel: 5,
    passivePair: 'amplifier',
    evolvedId: 'aegis_ring',
    desc: '围绕机体旋转的等离子切割刃（无视掩体）',
    levels: [
      { damage: 15, count: 2, radius: 88, rotSpeed: 2.5, size: 11, desc: '部署 2 枚环绕浮游刃' },
      { damage: 19, count: 3, radius: 95, rotSpeed: 2.75, size: 12, desc: '浮游刃 +1，转速提升' },
      { damage: 23, count: 3, radius: 102, rotSpeed: 3.0, size: 12.5, desc: '切割伤害与范围提升' },
      { damage: 28, count: 4, radius: 108, rotSpeed: 3.3, size: 13.5, desc: '4 枚高能浮游刃形成防线' },
      { damage: 34, count: 5, radius: 115, rotSpeed: 3.6, size: 14, desc: '5 枚极速浮游刃全向绞杀（可超武进化）' }
    ]
  },
  lightning: {
    id: 'lightning',
    name: '相控闪电链',
    en: 'ARC LIGHTNING',
    icon: '⚡',
    color: '#ff2a85',
    maxLevel: 5,
    passivePair: 'crit_matrix',
    evolvedId: 'hyper_tempest',
    desc: '随机劈落高压雷击并在敌群间连锁跳跃',
    levels: [
      { damage: 24, cooldown: 1.65, strikes: 1, chains: 2, range: 205, desc: '劈落 1 道闪电，连锁 2 次' },
      { damage: 30, cooldown: 1.50, strikes: 1, chains: 3, range: 220, desc: '连锁次数 +1，伤害提升' },
      { damage: 36, cooldown: 1.38, strikes: 2, chains: 3, range: 235, desc: '同时劈落 2 道链雷' },
      { damage: 43, cooldown: 1.24, strikes: 2, chains: 4, range: 250, desc: '伤害与连锁跳跃增强' },
      { damage: 52, cooldown: 1.10, strikes: 3, chains: 5, range: 270, desc: '3 道 5 连跳高压雷电（可超武进化）' }
    ]
  },
  nova: {
    id: 'nova',
    name: '等离子新星',
    en: 'PLASMA NOVA',
    icon: '◌',
    color: '#00ff9d',
    maxLevel: 5,
    passivePair: 'nano_shield',
    evolvedId: 'singularity_pulse',
    desc: '以自身为中心周期释放击退型环形冲击波',
    levels: [
      { damage: 18, cooldown: 2.25, radius: 122, knockback: 110, desc: '释放环形等离子震荡波' },
      { damage: 23, cooldown: 2.05, radius: 140, knockback: 125, desc: '冲击范围扩大，伤害提升' },
      { damage: 29, cooldown: 1.88, radius: 158, knockback: 138, desc: '冷却缩短，击退加强' },
      { damage: 36, cooldown: 1.70, radius: 176, knockback: 150, desc: '大范围高能震荡清场' },
      { damage: 44, cooldown: 1.52, radius: 195, knockback: 168, desc: '巨幅新星波高频爆发（可超武进化）' }
    ]
  },
  railgun: {
    id: 'railgun',
    name: '电磁轨道炮',
    en: 'RAILGUN PIERCE',
    icon: '━',
    color: '#ffbe0b',
    maxLevel: 5,
    passivePair: 'thruster',
    evolvedId: 'rift_annihilator',
    desc: '发射无视掩体的高穿透直线电磁光束',
    levels: [
      { damage: 44, cooldown: 2.1, width: 12, length: 540, beams: 1, desc: '发射 1 道高伤穿透电磁束' },
      { damage: 56, cooldown: 1.92, width: 15, length: 590, beams: 1, desc: '光束加粗，伤害提升' },
      { damage: 68, cooldown: 1.75, width: 17, length: 640, beams: 2, desc: '前后双向齐射双轨道炮' },
      { damage: 82, cooldown: 1.58, width: 19, length: 700, beams: 2, desc: '冷却缩减，穿透杀伤提升' },
      { damage: 98, cooldown: 1.42, width: 22, length: 760, beams: 3, desc: '三向电磁炮齐射（可超武进化）' }
    ]
  },
  swarm: {
    id: 'swarm',
    name: '追踪蜂群导弹',
    en: 'HOMING SWARM',
    icon: '❖',
    color: '#ff6b35',
    maxLevel: 5,
    passivePair: 'magnet_core',
    evolvedId: 'swarm_omega',
    desc: '释放追踪爆破导弹，命中敌人或掩体均会触发爆炸',
    levels: [
      { damage: 22, cooldown: 1.55, count: 2, speed: 390, splash: 42, desc: '齐射 2 枚追踪爆破导弹' },
      { damage: 27, cooldown: 1.42, count: 3, speed: 410, splash: 46, desc: '导弹 +1，爆炸范围扩大' },
      { damage: 33, cooldown: 1.30, count: 3, speed: 430, splash: 52, desc: '伤害与爆破半径增强' },
      { damage: 40, cooldown: 1.18, count: 4, speed: 450, splash: 58, desc: '4 枚高爆追踪导弹覆盖' },
      { damage: 48, cooldown: 1.05, count: 5, speed: 475, splash: 64, desc: '5 枚极速蜂群齐射（可超武进化）' }
    ]
  }
};

export const EVOLUTIONS = {
  photon_storm: {
    id: 'photon_storm',
    baseWeapon: 'pulse',
    requiredPassive: 'overclock',
    name: '光子暴雨',
    en: 'PHOTON STORM',
    icon: '✦',
    color: '#00ffff',
    desc: '【超武】高速 4 道光子束，命中敌军自动弹射并可在掩体墙壁间跳弹！',
    stats: { damage: 46, cooldown: 0.24, count: 4, speed: 840, pierce: 2, bounce: 2, size: 8.5 }
  },
  aegis_ring: {
    id: 'aegis_ring',
    baseWeapon: 'orbit',
    requiredPassive: 'amplifier',
    name: '星环护盾阵',
    en: 'AEGIS RING',
    icon: '❂',
    color: '#c084ff',
    desc: '【超武】内外双层高速激光环常驻护体，并可拦截摧毁敌方弹幕！',
    stats: { damage: 44, innerCount: 5, outerCount: 5, innerRadius: 94, outerRadius: 156, rotSpeed: 4.2, size: 15 }
  },
  hyper_tempest: {
    id: 'hyper_tempest',
    baseWeapon: 'lightning',
    requiredPassive: 'crit_matrix',
    name: '天罚雷暴',
    en: 'HYPER TEMPEST',
    icon: '⚡',
    color: '#ff3da6',
    desc: '【超武】高频轰降 4 道 6 连跳狂雷，每次落雷引发麻痹电磁爆破！',
    stats: { damage: 68, cooldown: 0.78, strikes: 4, chains: 6, range: 310, blastRadius: 52 }
  },
  singularity_pulse: {
    id: 'singularity_pulse',
    baseWeapon: 'nova',
    requiredPassive: 'nano_shield',
    name: '坍缩脉冲场',
    en: 'SINGULARITY PULSE',
    icon: '◉',
    color: '#00ffaa',
    desc: '【超武】高频引力脉冲场牵引敌群，每次命中回复微量生命！',
    stats: { damage: 56, cooldown: 1.05, radius: 230, pullForce: 90, healPerPulse: 1.8 }
  },
  rift_annihilator: {
    id: 'rift_annihilator',
    baseWeapon: 'railgun',
    requiredPassive: 'thruster',
    name: '次元裂解光束',
    en: 'RIFT ANNIHILATOR',
    icon: '━',
    color: '#ffe047',
    desc: '【超武】四向十字贯穿全屏的超宽裂解激光，穿透一切掩体！',
    stats: { damage: 132, cooldown: 1.02, width: 30, length: 940, beams: 4 }
  },
  swarm_omega: {
    id: 'swarm_omega',
    baseWeapon: 'swarm',
    requiredPassive: 'magnet_core',
    name: '蜂巢终焉',
    en: 'SWARM OMEGA',
    icon: '❖',
    color: '#ff8a3d',
    desc: '【超武】齐射 7 枚追踪终焉导弹，击杀敌人时分裂 2 枚子飞弹二次追杀！',
    stats: { damage: 60, cooldown: 0.80, count: 7, speed: 520, splash: 74, splitCount: 2 }
  }
};

export const WEAPON_LIST = Object.values(WEAPONS);
export const PASSIVE_LIST = Object.values(PASSIVES);
export const EVOLUTION_LIST = Object.values(EVOLUTIONS);
