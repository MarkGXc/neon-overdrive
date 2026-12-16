import { META_UPGRADES, getUpgradeCost, getTotalSpent } from '../data/upgrades.js';
import { MECH_MAP } from '../data/mechs.js';

const SAVE_KEY = 'neon_overdrive_save_v1';
const PENDING_RUN_KEY = 'neon_overdrive_pending_run_v1';

function defaultSave() {
  return {
    version: 1,
    coins: 60, // Small starter gift so player can test Talent Tree right away
    selectedMech: 'vanguard',
    selectedStage: 'neon_grid',
    unlockedMechs: ['vanguard'],
    upgrades: {},
    records: {}, // stageId -> { bestTime, bestKills, cleared }
    career: {
      totalPlayTime: 0,
      totalRuns: 0,
      totalVictories: 0,
      totalKills: 0,
      bestCombo: 0,
      totalCoinsEarned: 0
    },
    history: [], // recent 30 runs
    codex: {
      weapons: ['pulse'],
      evolutions: [],
      bosses: []
    },
    settings: {
      bgmEnabled: true,
      sfxEnabled: true,
      bgmVolume: 0.52,
      sfxVolume: 0.78,
      screenShake: true
    }
  };
}

export class SaveManager {
  constructor() {
    this.data = this._load();
  }

  _load() {
    const base = defaultSave();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      return {
        ...base,
        ...parsed,
        upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
        records: { ...base.records, ...(parsed.records || {}) },
        career: { ...base.career, ...(parsed.career || {}) },
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 30) : [],
        codex: {
          weapons: Array.isArray(parsed.codex?.weapons) ? parsed.codex.weapons : base.codex.weapons,
          evolutions: Array.isArray(parsed.codex?.evolutions) ? parsed.codex.evolutions : [],
          bosses: Array.isArray(parsed.codex?.bosses) ? parsed.codex.bosses : []
        },
        settings: { ...base.settings, ...(parsed.settings || {}) }
      };
    } catch (_) {
      return base;
    }
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch (_) {
      // ignore storage quota errors
    }
  }

  addCoins(amount) {
    this.data.coins = Math.max(0, Math.round((this.data.coins || 0) + amount));
    this.save();
  }

  unlockMech(mechId) {
    const mech = MECH_MAP[mechId];
    if (!mech) return false;
    if (this.data.unlockedMechs.includes(mechId)) return true;
    if (this.data.coins < mech.cost) return false;
    this.data.coins -= mech.cost;
    this.data.unlockedMechs.push(mechId);
    this.data.selectedMech = mechId;
    this.recordCodex('weapons', mech.starterWeapon);
    this.save();
    return true;
  }

  selectMech(mechId) {
    if (!this.data.unlockedMechs.includes(mechId)) return false;
    this.data.selectedMech = mechId;
    this.save();
    return true;
  }

  selectStage(stageId) {
    this.data.selectedStage = stageId;
    this.save();
  }

  buyUpgrade(upgradeId) {
    const def = META_UPGRADES.find((u) => u.id === upgradeId);
    if (!def) return false;
    const cur = this.data.upgrades[upgradeId] || 0;
    if (cur >= def.maxLevel) return false;
    const cost = getUpgradeCost(def, cur);
    if (this.data.coins < cost) return false;
    this.data.coins -= cost;
    this.data.upgrades[upgradeId] = cur + 1;
    this.save();
    return true;
  }

  refundAllUpgrades() {
    const spent = getTotalSpent(this.data.upgrades);
    if (spent <= 0) return 0;
    this.data.coins += spent;
    this.data.upgrades = {};
    this.save();
    return spent;
  }

  recordCodex(category, id) {
    if (!id || !this.data.codex[category]) return;
    if (!this.data.codex[category].includes(id)) {
      this.data.codex[category].push(id);
      this.save();
    }
  }

  recordRun(stageId, timeSec, kills, cleared, bossId = null, details = {}) {
    const dur = Math.max(0, Math.floor(timeSec));
    const prev = this.data.records[stageId] || { bestTime: 0, bestKills: 0, cleared: false };
    this.data.records[stageId] = {
      bestTime: Math.max(prev.bestTime, dur),
      bestKills: Math.max(prev.bestKills, kills),
      cleared: prev.cleared || cleared
    };
    if (cleared && bossId) {
      this.recordCodex('bosses', bossId);
    }

    // Update career lifetime totals
    const c = this.data.career;
    c.totalPlayTime = (c.totalPlayTime || 0) + dur;
    c.totalRuns = (c.totalRuns || 0) + 1;
    if (cleared) c.totalVictories = (c.totalVictories || 0) + 1;
    c.totalKills = (c.totalKills || 0) + kills;
    c.bestCombo = Math.max(c.bestCombo || 0, details.maxCombo || 0);
    c.totalCoinsEarned = (c.totalCoinsEarned || 0) + (details.coins || 0);

    // Prepend run history entry (keep latest 30 runs)
    const entry = {
      at: details.at || Date.now(),
      stageId,
      mechId: details.mechId || this.data.selectedMech,
      duration: dur,
      kills,
      level: details.level || 1,
      maxCombo: details.maxCombo || 0,
      coins: details.coins || 0,
      victory: !!cleared,
      endless: !!details.endless,
      abandoned: !!details.abandoned,
      topWeapon: details.topWeapon || ''
    };
    if (!Array.isArray(this.data.history)) this.data.history = [];
    this.data.history.unshift(entry);
    if (this.data.history.length > 30) this.data.history.length = 30;

    this.clearPendingRun();
    this.save();
  }

  savePendingRun(snapshot) {
    try {
      localStorage.setItem(PENDING_RUN_KEY, JSON.stringify(snapshot));
    } catch (_) {
      // ignore storage errors
    }
  }

  clearPendingRun() {
    try {
      localStorage.removeItem(PENDING_RUN_KEY);
    } catch (_) {
      // ignore
    }
  }

  consumePendingRun() {
    try {
      const raw = localStorage.getItem(PENDING_RUN_KEY);
      if (!raw) return null;
      localStorage.removeItem(PENDING_RUN_KEY);
      const snap = JSON.parse(raw);
      if (!snap || typeof snap.duration !== 'number' || snap.duration < 2) return null;
      this.addCoins(snap.coins || 0);
      this.recordRun(snap.stageId, snap.duration, snap.kills || 0, false, null, {
        at: snap.at || Date.now(),
        mechId: snap.mechId,
        level: snap.level || 1,
        maxCombo: snap.maxCombo || 0,
        coins: snap.coins || 0,
        endless: !!snap.endless,
        abandoned: true,
        topWeapon: snap.topWeapon || ''
      });
      return snap;
    } catch (_) {
      return null;
    }
  }

  resetAll() {
    this.clearPendingRun();
    this.data = defaultSave();
    this.save();
  }

  exportCode() {
    const json = JSON.stringify(this.data);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'NO1_' + btoa(bin);
  }

  importCode(code) {
    try {
      const trimmed = (code || '').trim();
      if (!trimmed.startsWith('NO1_')) return { ok: false, error: '存档码格式无效（应以 NO1_ 开头）' };
      const bin = atob(trimmed.slice(4));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const json = new TextDecoder().decode(bytes);
      const parsed = JSON.parse(json);
      if (typeof parsed.coins !== 'number' || !Array.isArray(parsed.unlockedMechs)) {
        return { ok: false, error: '存档数据损坏或结构不完整' };
      }
      const base = defaultSave();
      this.data = {
        ...base,
        ...parsed,
        upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
        records: { ...base.records, ...(parsed.records || {}) },
        career: { ...base.career, ...(parsed.career || {}) },
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 30) : [],
        codex: { ...base.codex, ...(parsed.codex || {}) },
        settings: { ...base.settings, ...(parsed.settings || {}) }
      };
      this.save();
      return { ok: true };
    } catch (_) {
      return { ok: false, error: '解析失败，请检查存档码是否复制完整' };
    }
  }
}
