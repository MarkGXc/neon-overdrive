/**
 * 4 Playable Cyber Mechs — distinct silhouettes, colors, starter weapons, and active/passive perks.
 */
export const MECHS = [
  {
    id: 'vanguard',
    name: '先锋号',
    en: 'VANGUARD-01',
    color: '#00f5ff',
    accent: '#ff2a85',
    cost: 0,
    starterWeapon: 'pulse',
    shape: 'arrow',
    tag: '全能均衡',
    perkTitle: '战术超频',
    perkDesc: '全武器基础伤害 +12%，冲刺无敌时间延长至 0.30s。',
    stats: {
      maxHp: 120,
      moveSpeed: 235,
      damageMult: 1.12,
      cooldownMult: 1.0,
      critChance: 0.08,
      pickupRadius: 85,
      dashCooldown: 2.2,
      dashDuration: 0.24,
      dashInvuln: 0.30,
      dashSpeed: 740,
      armor: 1
    }
  },
  {
    id: 'phantom',
    name: '幻影号',
    en: 'PHANTOM-X',
    color: '#ff2a85',
    accent: '#00f5ff',
    cost: 280,
    starterWeapon: 'lightning',
    shape: 'blade',
    tag: '极速刺客',
    perkTitle: '相位电弧',
    perkDesc: '移动速度 +14%，冲刺冷却 -30%，冲刺路径留下高压电弧灼烧敌人。',
    stats: {
      maxHp: 100,
      moveSpeed: 268,
      damageMult: 1.05,
      cooldownMult: 0.94,
      critChance: 0.14,
      pickupRadius: 90,
      dashCooldown: 1.54,
      dashDuration: 0.22,
      dashInvuln: 0.28,
      dashSpeed: 840,
      armor: 0,
      dashArcDamage: 48
    }
  },
  {
    id: 'bastion',
    name: '堡垒号',
    en: 'BASTION-HV',
    color: '#00ff9d',
    accent: '#ffbe0b',
    cost: 420,
    starterWeapon: 'orbit',
    shape: 'hex',
    tag: '重装护盾',
    perkTitle: '穹顶力场',
    perkDesc: '最大生命 +45%，每 14 秒自动生成一层可完全格挡伤害的量子护盾。',
    stats: {
      maxHp: 175,
      moveSpeed: 215,
      damageMult: 1.0,
      cooldownMult: 1.0,
      critChance: 0.06,
      pickupRadius: 95,
      dashCooldown: 2.4,
      dashDuration: 0.24,
      dashInvuln: 0.30,
      dashSpeed: 680,
      armor: 3,
      shieldInterval: 14
    }
  },
  {
    id: 'specter',
    name: '幽灵号',
    en: 'SPECTER-09',
    color: '#ffbe0b',
    accent: '#7c4dff',
    cost: 650,
    starterWeapon: 'railgun',
    shape: 'wing',
    tag: '穿透暴击',
    perkTitle: '猎杀解析',
    perkDesc: '基础暴击率 +16%，暴击伤害提升至 2.2 倍，金币与道具吸附范围 +35%。',
    stats: {
      maxHp: 110,
      moveSpeed: 245,
      damageMult: 1.08,
      cooldownMult: 0.96,
      critChance: 0.22,
      critMult: 2.2,
      pickupRadius: 115,
      dashCooldown: 2.0,
      dashDuration: 0.24,
      dashInvuln: 0.28,
      dashSpeed: 760,
      armor: 1
    }
  }
];

export const MECH_MAP = Object.fromEntries(MECHS.map((m) => [m.id, m]));
