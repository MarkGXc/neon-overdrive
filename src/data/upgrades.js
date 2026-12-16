/**
 * Permanent Meta-Progression Talent Tree (stored locally, 1-click full refund supported).
 */
export const META_UPGRADES = [
  {
    id: 'vitality',
    name: '装甲重构',
    icon: '♥',
    color: '#00ff9d',
    maxLevel: 6,
    baseCost: 45,
    costScale: 1.55,
    desc: '初始最大生命 +18 / 级',
    perLevel: '+18 HP'
  },
  {
    id: 'firepower',
    name: '核心超载',
    icon: '⚔',
    color: '#ff2a85',
    maxLevel: 6,
    baseCost: 55,
    costScale: 1.6,
    desc: '全武器伤害 +8% / 级',
    perLevel: '+8% 伤害'
  },
  {
    id: 'haste',
    name: '冷却矩阵',
    icon: '⚡',
    color: '#00f5ff',
    maxLevel: 5,
    baseCost: 65,
    costScale: 1.65,
    desc: '攻击与冲刺冷却 -5% / 级',
    perLevel: '-5% 冷却'
  },
  {
    id: 'mobility',
    name: '矢量喷口',
    icon: '»',
    color: '#ffbe0b',
    maxLevel: 5,
    baseCost: 45,
    costScale: 1.5,
    desc: '移动速度 +5% / 级',
    perLevel: '+5% 移速'
  },
  {
    id: 'magnet',
    name: '量子磁吸',
    icon: '❂',
    color: '#9d7bff',
    maxLevel: 5,
    baseCost: 40,
    costScale: 1.5,
    desc: '金币与道具拾取范围 +18% / 级',
    perLevel: '+18% 吸附'
  },
  {
    id: 'greed',
    name: '数据挖掘',
    icon: '◈',
    color: '#ff9f1c',
    maxLevel: 5,
    baseCost: 60,
    costScale: 1.65,
    desc: '局内数据币获取与结算奖励 +15% / 级',
    perLevel: '+15% 收益'
  },
  {
    id: 'armor',
    name: '偏转护板',
    icon: '⛨',
    color: '#38bdf8',
    maxLevel: 5,
    baseCost: 55,
    costScale: 1.6,
    desc: '固定减免每次受到的伤害 +1.5 / 级',
    perLevel: '+1.5 减伤'
  },
  {
    id: 'revival',
    name: '应急备份',
    icon: '✦',
    color: '#f43f5e',
    maxLevel: 2,
    baseCost: 260,
    costScale: 2.3,
    desc: '每局致命伤时触发紧急重构复活 +1 次（满血并清屏周围敌人）',
    perLevel: '+1 复活'
  }
];

export function getUpgradeCost(upg, currentLevel) {
  return Math.round(upg.baseCost * Math.pow(upg.costScale, currentLevel));
}

export function getTotalSpent(upgradesObj) {
  let total = 0;
  for (const u of META_UPGRADES) {
    const lv = upgradesObj[u.id] || 0;
    for (let i = 0; i < lv; i++) {
      total += getUpgradeCost(u, i);
    }
  }
  return total;
}
