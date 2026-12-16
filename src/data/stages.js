/**
 * 3 Distinct Stages (v2.0):
 * - 8:00 (480s) smooth difficulty arc: forgiving early game, tense mid-to-late game!
 * - Truly distinct map mechanics (Spikes / Flame Vents & Conveyors / Twin Portals & Void Rifts)
 * - 3 Multi-Phase Bosses (Revive Phase 2 / Thermal Regen Shield / Void Curtain Phase 2)
 */
export const STAGES = [
  {
    id: 'neon_grid',
    name: '霓虹矩阵',
    en: 'SECTOR 01 // NEON GRID',
    difficulty: '标准 · ★★☆',
    unlockHint: '初始开放',
    bossTime: 480, // 8:00 smooth arc
    coinMult: 1.0,
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    desc: '经典赛博数据矩阵。遍布可周期弹出的【激光地刺阵列】、加速光带、掩体立柱与【EMP 充能信标】，可引怪踩地刺！',
    mechanicName: '激光地刺 + 加速光带 + EMP 信标',
    mechanicType: 'emp_beacon',
    theme: {
      bg: '#050814',
      grid: 'rgba(0, 245, 255, 0.085)',
      gridAccent: 'rgba(0, 245, 255, 0.22)',
      ambient: '#00f5ff',
      danger: '#ff2255'
    },
    boss: {
      id: 'aegis_01',
      name: '核心守卫者 AEGIS-01',
      title: '双阶段复活重构 Boss',
      color: '#ff2255',
      accent: '#ffbe0b',
      hp: 8200,
      speed: 112,
      radius: 48,
      damage: 30,
      desc: '【二阶段死亡复活】首次击毁后会过载重生为狂暴形态，展开六向旋转激光与全屏交错弹幕网！'
    },
    enemyPool: [
      { time: 0, types: ['swarmer'], rate: 1.35, maxCount: 42 },
      { time: 40, types: ['swarmer', 'dasher'], rate: 1.9, maxCount: 65 },
      { time: 95, types: ['swarmer', 'dasher', 'shooter'], rate: 2.6, maxCount: 95 },
      { time: 175, types: ['swarmer', 'dasher', 'shooter', 'tank'], rate: 3.4, maxCount: 130 },
      { time: 265, types: ['dasher', 'shooter', 'tank', 'splitter'], rate: 4.3, maxCount: 165 },
      { time: 360, types: ['dasher', 'shooter', 'tank', 'splitter', 'bomber'], rate: 5.2, maxCount: 205 }
    ]
  },
  {
    id: 'laser_foundry',
    name: '激光工厂',
    en: 'SECTOR 02 // LASER FOUNDRY',
    difficulty: '高危 · ★★★',
    unlockHint: '工业高危扇区（数据币 1.4x）',
    bossTime: 480,
    coinMult: 1.4,
    enemyHpMult: 1.32,
    enemyDmgMult: 1.22,
    desc: '炽热工业熔炉扇区。内设【定向工业传送带】与周期喷发的【喷火熔炉口】，同时面临全屏【扫描激光栅格】压迫！',
    mechanicName: '喷火口 + 传送带 + 扫描激光',
    mechanicType: 'laser_grid',
    theme: {
      bg: '#130709',
      grid: 'rgba(255, 110, 48, 0.095)',
      gridAccent: 'rgba(255, 190, 11, 0.22)',
      ambient: '#ff7b35',
      danger: '#ff2055'
    },
    boss: {
      id: 'forge_ix',
      name: '熔炉构筑体 FORGE-IX',
      title: '定时回血 + 全屏火雨 Boss',
      color: '#ff6b35',
      accent: '#ffbe0b',
      hp: 11200,
      speed: 104,
      radius: 52,
      damage: 36,
      desc: '【熔核回血协议】周期性进入修复态快速回血（需持续火力打断），半血后释放全屏交叉火雨弹幕！'
    },
    enemyPool: [
      { time: 0, types: ['swarmer', 'bomber'], rate: 1.5, maxCount: 48 },
      { time: 45, types: ['swarmer', 'bomber', 'dasher'], rate: 2.15, maxCount: 75 },
      { time: 100, types: ['swarmer', 'bomber', 'shooter', 'dasher'], rate: 2.9, maxCount: 108 },
      { time: 185, types: ['bomber', 'shooter', 'tank', 'dasher'], rate: 3.8, maxCount: 145 },
      { time: 280, types: ['bomber', 'shooter', 'tank', 'splitter'], rate: 4.7, maxCount: 185 },
      { time: 375, types: ['bomber', 'tank', 'splitter', 'shooter', 'dasher'], rate: 5.7, maxCount: 220 }
    ]
  },
  {
    id: 'void_sector',
    name: '虚空边界',
    en: 'SECTOR 03 // VOID SECTOR',
    difficulty: '噩梦 · ★★★★',
    unlockHint: '量子深渊（高收益 1.85x）',
    bossTime: 480,
    coinMult: 1.85,
    enemyHpMult: 1.65,
    enemyDmgMult: 1.4,
    desc: '空间失真的量子深渊。分布着可瞬间脱困的【成对相位传送门】与【腐蚀虚空裂隙】，伴随周期性【重力奇点】！',
    mechanicName: '成对传送门 + 腐蚀裂隙 + 重力奇点',
    mechanicType: 'gravity_well',
    theme: {
      bg: '#0a0518',
      grid: 'rgba(168, 85, 247, 0.10)',
      gridAccent: 'rgba(255, 42, 133, 0.24)',
      ambient: '#b45cff',
      danger: '#ff2255'
    },
    boss: {
      id: 'nyx_omega',
      name: '虚空织网者 NYX-Ω',
      title: '二阶段黑洞全屏弹幕 Boss',
      color: '#e040fb',
      accent: '#ff2055',
      hp: 14200,
      speed: 120,
      radius: 48,
      damage: 42,
      desc: '【虚空重生二阶段】瞬移奇袭与追踪黑洞，二阶段复活后开启中心引力场并倾泻全屏双螺旋弹幕风暴！'
    },
    enemyPool: [
      { time: 0, types: ['swarmer', 'dasher'], rate: 1.65, maxCount: 54 },
      { time: 45, types: ['dasher', 'swarmer', 'splitter'], rate: 2.35, maxCount: 84 },
      { time: 105, types: ['dasher', 'splitter', 'shooter', 'bomber'], rate: 3.2, maxCount: 120 },
      { time: 190, types: ['dasher', 'splitter', 'shooter', 'tank', 'bomber'], rate: 4.1, maxCount: 160 },
      { time: 285, types: ['splitter', 'shooter', 'tank', 'bomber', 'dasher'], rate: 5.1, maxCount: 200 },
      { time: 380, types: ['splitter', 'tank', 'bomber', 'shooter', 'dasher'], rate: 6.1, maxCount: 235 }
    ]
  }
];

export const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.id, s]));
