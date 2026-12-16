import { MECHS, MECH_MAP } from '../data/mechs.js';
import { STAGES, STAGE_MAP } from '../data/stages.js';
import { WEAPONS, PASSIVES, EVOLUTIONS, WEAPON_LIST, EVOLUTION_LIST } from '../data/weapons.js';
import { META_UPGRADES, getUpgradeCost, getTotalSpent } from '../data/upgrades.js';

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function formatDurationLong(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}小时 ${m}分 ${r}秒`;
  if (m > 0) return `${m}分 ${r}秒`;
  return `${r}秒`;
}

export function formatDateTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${mo}-${da} ${hh}:${mm}`;
}

export class UIController {
  constructor(save, audio, callbacks) {
    this.save = save;
    this.audio = audio;
    this.cb = callbacks; // { startRun, resumeRun, quitRun, enterEndless, pickLevelChoice, onSettingsChanged, requestFullscreen }

    this.el = {
      hud: document.getElementById('hud'),
      xpFill: document.getElementById('hud-xp-fill'),
      level: document.getElementById('hud-level'),
      hpFill: document.getElementById('hud-hp-fill'),
      hpText: document.getElementById('hud-hp-text'),
      shieldBadge: document.getElementById('hud-shield-badge'),
      overdriveBadge: document.getElementById('hud-overdrive-badge'),
      slots: document.getElementById('hud-slots'),
      timer: document.getElementById('hud-timer'),
      stageTag: document.getElementById('hud-stage-tag'),
      combo: document.getElementById('hud-combo'),
      bossWrap: document.getElementById('hud-boss-wrap'),
      bossName: document.getElementById('hud-boss-name'),
      bossFill: document.getElementById('hud-boss-fill'),
      banner: document.getElementById('hud-banner'),
      kills: document.getElementById('hud-kills'),
      coins: document.getElementById('hud-coins'),
      btnDash: document.getElementById('btn-dash'),
      dashSub: document.getElementById('dash-sub'),
      controlsHint: document.getElementById('hud-controls-hint'),

      menu: document.getElementById('screen-menu'),
      menuMech: document.getElementById('menu-mech-name'),
      menuStage: document.getElementById('menu-stage-name'),
      menuCoins: document.getElementById('menu-coins'),

      modalSub: document.getElementById('modal-sub'),
      modalSubTitle: document.getElementById('modal-sub-title'),
      modalSubCoins: document.getElementById('modal-sub-coins'),
      modalSubBody: document.getElementById('modal-sub-body'),
      modalSubFooter: document.getElementById('modal-sub-footer'),

      modalLevelUp: document.getElementById('modal-levelup'),
      lvlupCards: document.getElementById('lvlup-cards'),
      lvlupSubtitle: document.getElementById('lvlup-subtitle'),
      btnLvlReroll: document.getElementById('btn-lvl-reroll'),
      btnLvlSkip: document.getElementById('btn-lvl-skip'),

      modalPause: document.getElementById('modal-pause'),
      pauseBuild: document.getElementById('pause-build-summary'),
      pauseTrackName: document.getElementById('pause-track-name'),

      modalResult: document.getElementById('modal-result'),
      resultTitle: document.getElementById('result-title'),
      resultSub: document.getElementById('result-subtitle'),
      resultStats: document.getElementById('result-stats'),
      resultDpsWrap: document.getElementById('result-dps-wrap'),
      resultActions: document.getElementById('result-actions'),

      rotateOverlay: document.getElementById('rotate-overlay'),
      rotateDesc: document.getElementById('rotate-desc'),
      btnRotateBypass: document.getElementById('btn-rotate-bypass'),

      toast: document.getElementById('toast')
    };

    this._toastTimer = null;
    this._currentChoices = [];
    this._slotsCache = '';
    this.portraitBypassMenu = false;
    this.portraitBypassGame = false;

    this._bindButtons();
    this.refreshMenuSummary();
  }

  _bindButtons() {
    const click = (id, fn) => {
      const node = document.getElementById(id);
      if (!node) return;
      node.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        fn();
      });
    };

    // Multi-touch safe HUD button binding: fire on pointerdown so tapping Pause/Sound/FS works while holding joystick!
    const hudTap = (id, fn) => {
      const node = document.getElementById(id);
      if (!node) return;
      node.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        this.audio.playUiClick();
        fn();
      });
    };

    click('btn-play', () => this.cb.startRun());
    click('btn-menu-fs', () => this.cb.requestFullscreen());
    hudTap('btn-hud-fs', () => this.cb.requestFullscreen());
    hudTap('btn-hud-pause', () => this.cb.togglePause());

    const toggleQuickSound = () => {
      const s = this.save.data.settings;
      const anyOn = s.bgmEnabled || s.sfxEnabled;
      s.bgmEnabled = !anyOn;
      s.sfxEnabled = !anyOn;
      this.save.save();
      this.cb.onSettingsChanged();
      this.syncSoundButtons();
      if (!anyOn) {
        this.audio.unlock();
        this.audio.playLevelUp();
        this.showToast('🔊 音效与赛博 BGM 已开启');
      } else {
        this.showToast('🔇 已静音');
      }
    };
    document.getElementById('btn-hud-sound')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleQuickSound();
    });
    document.getElementById('btn-menu-sound')?.addEventListener('click', toggleQuickSound);
    this.syncSoundButtons();

    click('btn-open-hangar', () => this.openHangar());
    click('btn-open-stages', () => this.openStages());
    click('btn-open-talents', () => this.openTalents());
    click('btn-open-codex', () => this.openCodex());
    click('btn-open-records', () => this.openRecords());
    click('btn-open-settings', () => this.openSettings(false));

    click('btn-close-sub', () => this.closeSubModal());
    click('btn-resume', () => this.cb.resumeRun());
    click('btn-pause-track', () => {
      const tr = this.audio.nextTrack();
      if (this.el.pauseTrackName) this.el.pauseTrackName.textContent = tr.name;
      this.showToast(`🎵 已切换 BGM：${tr.name}`);
    });
    click('btn-pause-settings', () => this.openSettings(true));
    click('btn-quit-run', () => this.cb.quitRun());

    click('btn-lvl-reroll', () => this.cb.rerollLevel());
    click('btn-lvl-skip', () => {
      this._currentChoices = [];
      this.el.modalLevelUp.classList.add('hidden');
      this.cb.skipLevel();
    });

    click('btn-rotate-fs', () => this.cb.requestFullscreen());
    click('btn-rotate-bypass', () => {
      if (this.cb.isInCombat()) {
        this.portraitBypassGame = true;
      } else {
        this.portraitBypassMenu = true;
      }
      this.el.rotateOverlay.classList.add('hidden');
    });

    // Right-half screen taps on canvas trigger Phase Dash directly (btn-dash is a non-blocking status pill)
  }

  showToast(msg, duration = 2000) {
    this.el.toast.textContent = msg;
    this.el.toast.classList.remove('hidden');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, duration);
  }

  updateOrientationGuard(inCombat) {
    const isPortrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
    if (!isPortrait) {
      this.el.rotateOverlay.classList.add('hidden');
      this.portraitBypassGame = false;
      return false;
    }

    if (inCombat) {
      if (this.portraitBypassGame) {
        this.el.rotateOverlay.classList.add('hidden');
        return false;
      }
      this.el.rotateDesc.textContent = '战斗采用横屏宽幅视野，建议将手机横握以获得最佳走位与冲刺体验。';
      this.el.btnRotateBypass.textContent = '暂时以竖屏继续战斗';
      this.el.rotateOverlay.classList.remove('hidden');
      return true;
    } else {
      if (this.portraitBypassMenu) {
        this.el.rotateOverlay.classList.add('hidden');
        return false;
      }
      this.el.rotateDesc.textContent = '本作采用横屏动作视野。建议开启横屏游玩，也可以先在竖屏浏览机库与天赋树。';
      this.el.btnRotateBypass.textContent = '竖屏继续浏览菜单';
      this.el.rotateOverlay.classList.remove('hidden');
      return false;
    }
  }

  syncSoundButtons() {
    const s = this.save.data.settings;
    const on = s.bgmEnabled || s.sfxEnabled;
    const hudBtn = document.getElementById('btn-hud-sound');
    const menuBtn = document.getElementById('btn-menu-sound');
    if (hudBtn) hudBtn.textContent = on ? '🔊' : '🔇';
    if (menuBtn) menuBtn.textContent = on ? '🔊 声音：开启' : '🔇 声音：静音';
  }

  refreshMenuSummary() {
    const d = this.save.data;
    const mech = MECH_MAP[d.selectedMech] || MECHS[0];
    const stage = STAGE_MAP[d.selectedStage] || STAGES[0];
    this.el.menuMech.textContent = mech.name;
    this.el.menuMech.style.color = mech.color;
    this.el.menuStage.textContent = stage.name;
    this.el.menuStage.style.color = stage.theme.ambient;
    this.el.menuCoins.textContent = d.coins;
    this.el.modalSubCoins.textContent = `◈ ${d.coins}`;
    this.syncSoundButtons();
  }

  showMainMenu() {
    this.refreshMenuSummary();
    this.el.menu.classList.remove('hidden');
    this.el.hud.classList.add('hidden');
    this.el.modalLevelUp.classList.add('hidden');
    this.el.modalPause.classList.add('hidden');
    this.el.modalResult.classList.add('hidden');
    this.el.modalSub.classList.add('hidden');
  }

  showHud(isTouch) {
    this.el.menu.classList.add('hidden');
    this.el.modalSub.classList.add('hidden');
    this.el.modalLevelUp.classList.add('hidden');
    this.el.modalPause.classList.add('hidden');
    this.el.modalResult.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this._slotsCache = '';
    this.el.controlsHint.textContent = isTouch
      ? '左半屏摇杆移动 · 右半屏任意位置点击冲刺'
      : 'WASD / 方向键移动 · 空格 / 右半屏点击冲刺 · Esc 暂停';
  }

  updateHud(combat, enemies, stage) {
    const p = combat.player;
    this.el.xpFill.style.width = `${Math.min(100, (p.xp / p.xpToNext) * 100)}%`;
    this.el.level.textContent = `LV.${p.level}`;

    const hpPct = Math.max(0, (p.hp / p.maxHp) * 100);
    this.el.hpFill.style.width = `${hpPct}%`;
    this.el.hpFill.style.background = hpPct > 45
      ? 'linear-gradient(90deg, #00c97a, #00ff9d)'
      : (hpPct > 25 ? 'linear-gradient(90deg, #ff9f1c, #ffbe0b)' : 'linear-gradient(90deg, #e11d48, #ff2a85)');
    this.el.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;

    if (p.hasShield) this.el.shieldBadge.classList.remove('hidden');
    else this.el.shieldBadge.classList.add('hidden');

    if (p.overdriveTimer > 0) {
      this.el.overdriveBadge.classList.remove('hidden');
      this.el.overdriveBadge.textContent = `⚡超频 ${p.overdriveTimer.toFixed(0)}s`;
    } else {
      this.el.overdriveBadge.classList.add('hidden');
    }

    if (combat.combo >= 3) {
      this.el.combo.classList.remove('hidden');
      this.el.combo.textContent = `COMBO ×${combat.combo}`;
    } else {
      this.el.combo.classList.add('hidden');
    }

    this.el.timer.textContent = formatTime(enemies.elapsed);
    if (enemies.endless) {
      this.el.stageTag.textContent = `${stage.name} · 无尽超频模式`;
      this.el.stageTag.style.color = '#ff2a85';
    } else if (enemies.boss) {
      this.el.stageTag.textContent = `${stage.name} · BOSS 决战`;
      this.el.stageTag.style.color = '#ffbe0b';
    } else {
      const rem = Math.max(0, stage.bossTime - enemies.elapsed);
      this.el.stageTag.textContent = `${stage.name} · BOSS 倒计时 ${formatTime(rem)}`;
      this.el.stageTag.style.color = stage.theme.ambient;
    }

    // Boss HP bar
    if (enemies.boss && !enemies.boss.dead) {
      this.el.bossWrap.classList.remove('hidden');
      const phaseTag = enemies.boss.phase === 2 ? ' [P2 狂暴]' : ' [P1]';
      this.el.bossName.textContent = `${enemies.boss.name}${phaseTag} (${Math.ceil(enemies.boss.hp)}/${enemies.boss.maxHp})`;
      this.el.bossFill.style.width = `${Math.max(0, (enemies.boss.hp / enemies.boss.maxHp) * 100)}%`;
    } else {
      this.el.bossWrap.classList.add('hidden');
    }

    // Event banner
    if (enemies.bannerTimer > 0 && enemies.bannerText) {
      this.el.banner.classList.remove('hidden');
      this.el.banner.textContent = enemies.bannerText;
      this.el.banner.style.borderColor = enemies.bannerColor;
    } else {
      this.el.banner.classList.add('hidden');
    }

    this.el.kills.textContent = combat.kills;
    this.el.coins.textContent = combat.coinsEarned;

    // Dash button state
    if (p.dashCooldown > 0) {
      this.el.btnDash.classList.add('cooling');
      this.el.dashSub.textContent = `${p.dashCooldown.toFixed(1)}s`;
    } else {
      this.el.btnDash.classList.remove('cooling');
      this.el.dashSub.textContent = 'READY';
    }

    // Build slots strip (diff cached so DOM doesn't thrash every frame)
    const sig = JSON.stringify([p.weapons, p.evolved, p.passives]);
    if (sig !== this._slotsCache) {
      this._slotsCache = sig;
      this.el.slots.innerHTML = this._renderSlotsHtml(p);
    }
  }

  _renderSlotsHtml(p) {
    let html = '';
    for (const [wId, lv] of Object.entries(p.weapons)) {
      const evoId = p.evolved[wId];
      if (evoId) {
        const evo = EVOLUTIONS[evoId];
        html += `<span class="slot-chip evo">${evo.icon} ${evo.name} ★</span>`;
      } else {
        const w = WEAPONS[wId];
        html += `<span class="slot-chip" style="border-color:${w.color}88;color:${w.color};">${w.icon} ${w.name} <small>Lv.${lv}</small></span>`;
      }
    }
    for (const [pId, lv] of Object.entries(p.passives)) {
      const ps = PASSIVES[pId];
      html += `<span class="slot-chip" style="opacity:0.88;">${ps.icon} ${ps.name} <small>${lv}</small></span>`;
    }
    return html;
  }

  /* ==================== SUB-MODALS (Hangar, Stages, Talents, Codex, Settings) ==================== */
  _openSub(titleHtml, bodyHtml, footerHtml = '') {
    this.el.modalSubTitle.innerHTML = titleHtml;
    this.el.modalSubCoins.textContent = `◈ ${this.save.data.coins}`;
    this.el.modalSubBody.innerHTML = bodyHtml;
    this.el.modalSubFooter.innerHTML = footerHtml;
    this.el.modalSub.classList.remove('hidden');
  }

  closeSubModal() {
    this.el.modalSub.classList.add('hidden');
    this.refreshMenuSummary();
  }

  openHangar() {
    const d = this.save.data;
    const cards = MECHS.map((m) => {
      const unlocked = d.unlockedMechs.includes(m.id);
      const selected = d.selectedMech === m.id;
      const w = WEAPONS[m.starterWeapon];
      return `
        <div class="cyber-card ${selected ? 'active' : ''}" style="border-color:${selected ? m.color : ''}">
          <div class="card-top">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="card-icon" style="color:${m.color};border:1px solid ${m.color}66;">🤖</span>
              <div>
                <div class="card-title" style="color:${m.color};">${m.name}</div>
                <div style="font-size:10px;color:#8ea7c4;">${m.en}</div>
              </div>
            </div>
            <span class="card-badge">${m.tag}</span>
          </div>
          <div class="card-desc">
            <div>初始武器：<strong style="color:${w.color};">${w.icon} ${w.name}</strong></div>
            <div style="margin-top:4px;"><strong>${m.perkTitle}</strong>：${m.perkDesc}</div>
            <div style="margin-top:6px;font-size:11px;color:#8ea7c4;">
              HP ${m.stats.maxHp} · 移速 ${m.stats.moveSpeed} · 冲刺冷却 ${m.stats.dashCooldown}s
            </div>
          </div>
          <div style="margin-top:auto;padding-top:6px;">
            ${selected
              ? `<button class="btn btn-green" style="width:100%;" disabled>✓ 当前已出战</button>`
              : unlocked
                ? `<button class="btn" data-select-mech="${m.id}" style="width:100%;">部署此机体</button>`
                : `<button class="btn btn-amber" data-unlock-mech="${m.id}" style="width:100%;" ${d.coins < m.cost ? 'disabled' : ''}>◈ ${m.cost} 解锁机体</button>`
            }
          </div>
        </div>
      `;
    }).join('');

    this._openSub(
      '机库机体 <span>MECH HANGAR</span>',
      `<div class="card-grid-2">${cards}</div>`,
      `<button class="btn" id="sub-done-btn">返回</button>`
    );

    this.el.modalSubBody.querySelectorAll('[data-select-mech]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playUiClick();
        this.save.selectMech(btn.dataset.selectMech);
        this.openHangar();
      });
    });
    this.el.modalSubBody.querySelectorAll('[data-unlock-mech]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.unlockMech;
        if (this.save.unlockMech(id)) {
          this.audio.playEvolution();
          this.showToast(`已解锁并部署：${MECH_MAP[id].name}！`);
          this.openHangar();
        }
      });
    });
    document.getElementById('sub-done-btn')?.addEventListener('click', () => this.closeSubModal());
  }

  openStages() {
    const d = this.save.data;
    const cards = STAGES.map((s) => {
      const selected = d.selectedStage === s.id;
      const rec = d.records[s.id];
      return `
        <div class="cyber-card selectable ${selected ? 'active' : ''}" data-select-stage="${s.id}" style="border-color:${selected ? s.theme.ambient : ''}">
          <div class="card-top">
            <div>
              <div class="card-title" style="color:${s.theme.ambient};">${s.name}</div>
              <div style="font-size:10px;color:#8ea7c4;">${s.en}</div>
            </div>
            <span class="card-badge" style="color:${s.theme.ambient};">${s.difficulty}</span>
          </div>
          <div class="card-desc">${s.desc}</div>
          <div class="recipe-pill" style="border-color:${s.theme.ambient}55;color:#dff6ff;">
            场地机关：<strong>${s.mechanicName}</strong><br/>
            关底 Boss：<strong style="color:${s.boss.accent};">${s.boss.name}</strong><br/>
            数据币倍率：<strong style="color:#ffbe0b;">${s.coinMult}x</strong>
          </div>
          <div style="font-size:11px;color:#8ea7c4;display:flex;justify-content:space-between;margin-top:4px;">
            <span>${rec ? `最佳存活 ${formatTime(rec.bestTime)} · 击杀 ${rec.bestKills}` : '尚无出击记录'}</span>
            <strong style="color:${rec?.cleared ? '#00ff9d' : '#8ea7c4'};">${rec?.cleared ? '★ 已通关' : (selected ? '已选定' : '')}</strong>
          </div>
        </div>
      `;
    }).join('');

    this._openSub(
      '扇区地图选择 <span>SECTOR SELECT</span>',
      `<div class="card-grid-3">${cards}</div>`,
      `<button class="btn btn-primary" id="sub-launch-btn" style="padding:9px 22px;font-size:14px;">▶ 立即出击此扇区</button>`
    );

    this.el.modalSubBody.querySelectorAll('[data-select-stage]').forEach((card) => {
      card.addEventListener('click', () => {
        this.audio.playUiClick();
        this.save.selectStage(card.dataset.selectStage);
        this.openStages();
      });
    });
    document.getElementById('sub-launch-btn')?.addEventListener('click', () => {
      this.audio.playUiClick();
      this.closeSubModal();
      this.cb.startRun();
    });
  }

  openTalents() {
    const d = this.save.data;
    const spent = getTotalSpent(d.upgrades);
    const cards = META_UPGRADES.map((u) => {
      const lv = d.upgrades[u.id] || 0;
      const maxed = lv >= u.maxLevel;
      const cost = maxed ? 0 : getUpgradeCost(u, lv);
      let pips = '';
      for (let i = 0; i < u.maxLevel; i++) {
        pips += `<span class="pip ${i < lv ? 'filled' : ''}" style="${i < lv ? `background:${u.color};box-shadow:0 0 6px ${u.color};` : ''}"></span>`;
      }
      return `
        <div class="cyber-card">
          <div class="card-top">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="card-icon" style="color:${u.color};">${u.icon}</span>
              <div>
                <div class="card-title">${u.name}</div>
                <div style="font-size:11px;color:${u.color};">Lv.${lv} / ${u.maxLevel}</div>
              </div>
            </div>
          </div>
          <div class="pip-row">${pips}</div>
          <div class="card-desc">${u.desc}</div>
          <button class="btn ${maxed ? 'btn-green' : 'btn-amber'}" data-buy-upg="${u.id}" style="margin-top:auto;width:100%;padding:7px 10px;font-size:13px;" ${maxed || d.coins < cost ? 'disabled' : ''}>
            ${maxed ? '★ 已满级' : `◈ ${cost} 升级`}
          </button>
        </div>
      `;
    }).join('');

    this._openSub(
      '局外永久天赋树 <span>NEURAL TALENTS</span>',
      `<div class="card-grid-4">${cards}</div>`,
      `<button class="btn btn-danger" id="btn-refund-talents" ${spent <= 0 ? 'disabled' : ''}>↺ 一键重置天赋（返还 ◈ ${spent}）</button>
       <button class="btn" id="sub-done-btn">返回</button>`
    );

    this.el.modalSubBody.querySelectorAll('[data-buy-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.save.buyUpgrade(btn.dataset.buyUpg)) {
          this.audio.playCoin();
          this.openTalents();
        }
      });
    });

    document.getElementById('btn-refund-talents')?.addEventListener('click', () => {
      const refunded = this.save.refundAllUpgrades();
      if (refunded > 0) {
        this.audio.playLevelUp();
        this.showToast(`已重置全部天赋，全额返还 ◈ ${refunded} 数据币！`);
        this.openTalents();
      }
    });
    document.getElementById('sub-done-btn')?.addEventListener('click', () => this.closeSubModal());
  }

  openCodex() {
    const codex = this.save.data.codex;
    const evoCards = EVOLUTION_LIST.map((evo) => {
      const w = WEAPONS[evo.baseWeapon];
      const ps = PASSIVES[evo.requiredPassive];
      const unlocked = codex.evolutions.includes(evo.id);
      return `
        <div class="cyber-card ${unlocked ? 'evo-card' : ''}">
          <div class="card-top">
            <span class="card-title" style="color:${evo.color};">${evo.icon} ${evo.name}</span>
            <span class="card-badge ${unlocked ? 'evo' : ''}">${unlocked ? '已合成' : '未合成'}</span>
          </div>
          <div class="recipe-pill ready">${w.icon} ${w.name} (Lv.5) + ${ps.icon} ${ps.name}</div>
          <div class="card-desc">${evo.desc}</div>
        </div>
      `;
    }).join('');

    const bossCards = STAGES.map((s) => {
      const beaten = codex.bosses.includes(s.boss.id);
      return `
        <div class="cyber-card" style="border-color:${beaten ? s.boss.accent : ''}">
          <div class="card-top">
            <span class="card-title" style="color:${s.boss.color};">${s.boss.name}</span>
            <span class="card-badge">${beaten ? '★ 已击破' : '未击破'}</span>
          </div>
          <div class="card-desc">出没扇区：${s.name}<br/>机制：${s.boss.desc}</div>
        </div>
      `;
    }).join('');

    this._openSub(
      '超武配方与 Boss 图鉴 <span>CODEX</span>',
      `<h3 style="font-size:14px;color:#ffbe0b;margin-bottom:8px;">★ 6 大超武进化公式（武器满级 + 任意等级配对芯片即可进化）</h3>
       <div class="card-grid-3">${evoCards}</div>
       <h3 style="font-size:14px;color:#ff2a85;margin:16px 0 8px;">☠ 扇区关底 Boss 档案</h3>
       <div class="card-grid-3">${bossCards}</div>`,
      `<button class="btn" id="sub-done-btn">返回</button>`
    );

    document.getElementById('sub-done-btn')?.addEventListener('click', () => this.closeSubModal());
  }

  openRecords() {
    const d = this.save.data;
    const c = d.career || {};
    const history = d.history || [];

    const stageRows = STAGES.map((s) => {
      const rec = d.records[s.id];
      return `
        <div class="cyber-card" style="border-color:${rec?.cleared ? '#00ff9d66' : ''};">
          <div class="card-top">
            <span class="card-title" style="color:${s.theme.ambient};font-size:14px;">${s.name}</span>
            <span class="card-badge">${rec?.cleared ? '★ 已通关' : '未通关'}</span>
          </div>
          <div class="card-desc">
            最长存活：<strong>${rec ? formatTime(rec.bestTime) : '--:--'}</strong><br/>
            单局最高击杀：<strong>${rec ? rec.bestKills : 0}</strong>
          </div>
        </div>
      `;
    }).join('');

    const historyHtml = history.length === 0
      ? `<p style="font-size:13px;color:#8ea7c4;padding:12px 0;">暂无历史对局记录，点击「立即出击」开启第一场战斗吧！</p>`
      : `<div class="history-list">${history.map((h) => {
          const st = STAGE_MAP[h.stageId] || STAGES[0];
          const mc = MECH_MAP[h.mechId] || MECHS[0];
          const tag = h.victory
            ? `<span class="card-badge" style="background:rgba(0,255,157,0.2);color:#00ff9d;">★ 通关</span>`
            : (h.abandoned
              ? `<span class="card-badge" style="background:rgba(255,190,11,0.18);color:#ffbe0b;">⏹ 退出</span>`
              : (h.endless
                ? `<span class="card-badge" style="background:rgba(255,42,133,0.2);color:#ff80b5;">🔥 无尽</span>`
                : `<span class="card-badge" style="background:rgba(255,255,255,0.1);color:#b7cae0;">✖ 阵亡</span>`));
          return `
            <div class="history-row ${h.victory ? 'win' : ''}">
              <div class="history-meta">
                ${tag}
                <strong style="color:${st.theme.ambient};">${st.name}</strong>
                <span style="color:${mc.color};">${mc.name}</span>
                ${h.topWeapon ? `<span style="color:#8ea7c4;">主力 ${h.topWeapon}</span>` : ''}
                <span style="color:#6d86a3;font-size:11px;">${formatDateTime(h.at)}</span>
              </div>
              <div class="history-nums">
                <span>⏱ <strong>${formatTime(h.duration)}</strong></span>
                <span>LV.${h.level}</span>
                <span>💀 ${h.kills}</span>
                ${h.maxCombo > 0 ? `<span style="color:#ffbe0b;">×${h.maxCombo}</span>` : ''}
                <span style="color:#ffbe0b;">+◈${h.coins}</span>
              </div>
            </div>
          `;
        }).join('')}</div>`;

    this._openSub(
      '战绩记录与总时长 <span>CAREER & HISTORY</span>',
      `<div class="career-grid">
         <div class="summary-box"><div class="lbl">⏱ 累计总游玩时长</div><div class="val" style="color:#00f5ff;font-size:17px;">${formatDurationLong(c.totalPlayTime || 0)}</div></div>
         <div class="summary-box"><div class="lbl">🚀 出击 / 通关局数</div><div class="val">${c.totalRuns || 0} <small style="font-size:12px;color:#00ff9d;">(${c.totalVictories || 0} 胜)</small></div></div>
         <div class="summary-box"><div class="lbl">💀 累计总击杀</div><div class="val">${(c.totalKills || 0).toLocaleString()}</div></div>
         <div class="summary-box"><div class="lbl">🔥 历史最高连杀</div><div class="val" style="color:#ffbe0b;">×${c.bestCombo || 0}</div></div>
         <div class="summary-box"><div class="lbl">◈ 累计获取数据币</div><div class="val" style="color:#ffbe0b;">${(c.totalCoinsEarned || 0).toLocaleString()}</div></div>
         <div class="summary-box"><div class="lbl">📘 超武图鉴收集</div><div class="val">${(d.codex?.evolutions || []).length} / 6</div></div>
       </div>
       <h3 style="font-size:13px;color:#00f5ff;margin-bottom:8px;">🗺️ 各扇区最佳纪录</h3>
       <div class="card-grid-3" style="margin-bottom:14px;">${stageRows}</div>
       <h3 style="font-size:13px;color:#ffbe0b;margin-bottom:8px;">📜 最近对局历史（最多保留 30 局）</h3>
       ${historyHtml}`,
      `<button class="btn" id="sub-done-btn">返回</button>`
    );

    document.getElementById('sub-done-btn')?.addEventListener('click', () => this.closeSubModal());
  }

  openSettings(fromPause = false) {
    const s = this.save.data.settings;
    const html = `
      <div class="setting-row">
        <span>赛博合成器 BGM</span>
        <div class="setting-controls">
          <input type="range" id="set-bgm-vol" min="0" max="100" value="${Math.round(s.bgmVolume * 100)}" />
          <button class="btn ${s.bgmEnabled ? 'btn-green' : ''}" id="set-bgm-toggle">${s.bgmEnabled ? '开启' : '静音'}</button>
        </div>
      </div>
      <div class="setting-row">
        <span>战斗打击与技能音效</span>
        <div class="setting-controls">
          <input type="range" id="set-sfx-vol" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" />
          <button class="btn ${s.sfxEnabled ? 'btn-green' : ''}" id="set-sfx-toggle">${s.sfxEnabled ? '开启' : '静音'}</button>
        </div>
      </div>
      <div class="setting-row">
        <span>受击与技能屏幕震动</span>
        <div class="setting-controls">
          <button class="btn ${s.screenShake ? 'btn-green' : ''}" id="set-shake-toggle">${s.screenShake ? '开启' : '关闭'}</button>
        </div>
      </div>
      ${!fromPause ? `
      <div style="margin-top:14px;">
        <div style="font-size:14px;font-weight:800;color:#00f5ff;">📱💻 跨设备存档码（手机与电脑离线互导进度）</div>
        <p style="font-size:12px;color:#8ea7c4;margin-top:4px;">点击导出生成存档码并复制；在另一台设备粘贴并点击导入即可同步数据币、机体、天赋与图鉴。</p>
        <textarea id="save-code-box" class="save-textarea" placeholder="在此粘贴 NO1_ 开头的存档码，或点击下方「生成并复制存档码」"></textarea>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
          <button class="btn" id="btn-export-code">📋 生成并复制存档码</button>
          <button class="btn btn-amber" id="btn-import-code">⬇ 导入存档码</button>
          <button class="btn btn-danger" id="btn-reset-save" style="margin-left:auto;">🗑 重置全部本地存档</button>
        </div>
      </div>` : ''}
    `;

    this._openSub(
      '系统设置与存档 <span>SETTINGS</span>',
      html,
      `<button class="btn" id="sub-done-btn">完成</button>`
    );

    const sync = () => {
      this.save.save();
      this.cb.onSettingsChanged();
    };

    document.getElementById('set-bgm-vol')?.addEventListener('input', (e) => {
      s.bgmVolume = Number(e.target.value) / 100;
      sync();
    });
    document.getElementById('set-sfx-vol')?.addEventListener('input', (e) => {
      s.sfxVolume = Number(e.target.value) / 100;
      sync();
    });
    document.getElementById('set-bgm-toggle')?.addEventListener('click', () => {
      s.bgmEnabled = !s.bgmEnabled;
      sync();
      this.openSettings(fromPause);
    });
    document.getElementById('set-sfx-toggle')?.addEventListener('click', () => {
      s.sfxEnabled = !s.sfxEnabled;
      sync();
      this.openSettings(fromPause);
    });
    document.getElementById('set-shake-toggle')?.addEventListener('click', () => {
      s.screenShake = !s.screenShake;
      sync();
      this.openSettings(fromPause);
    });

    document.getElementById('btn-export-code')?.addEventListener('click', async () => {
      const code = this.save.exportCode();
      const box = document.getElementById('save-code-box');
      if (box) {
        box.value = code;
        box.select();
      }
      try {
        await navigator.clipboard.writeText(code);
        this.showToast('存档码已生成并复制到剪贴板！');
      } catch (_) {
        this.showToast('存档码已生成，请手动长按/Ctrl+C 复制！');
      }
    });

    document.getElementById('btn-import-code')?.addEventListener('click', () => {
      const box = document.getElementById('save-code-box');
      const res = this.save.importCode(box ? box.value : '');
      if (res.ok) {
        this.cb.onSettingsChanged();
        this.refreshMenuSummary();
        this.audio.playEvolution();
        this.showToast('存档导入成功！进度已恢复。');
      } else {
        this.showToast(res.error, 2800);
      }
    });

    let confirmReset = false;
    document.getElementById('btn-reset-save')?.addEventListener('click', (e) => {
      if (!confirmReset) {
        confirmReset = true;
        e.currentTarget.textContent = '⚠ 再次点击确认清空全部进度';
        this.showToast('警告：再次点击将永久清空本地数据币、机体、天赋和战绩！', 3000);
        return;
      }
      this.save.resetAll();
      this.cb.onSettingsChanged();
      this.refreshMenuSummary();
      this.audio.playExplosion(false);
      this.showToast('已重置全部本地存档，欢迎重新开荒！');
      this.openSettings(false);
    });

    document.getElementById('sub-done-btn')?.addEventListener('click', () => this.closeSubModal());
  }

  /* ==================== LEVEL UP & CHEST MODALS ==================== */
  showLevelUp(choices, titleOverride = null, rerollsLeft = 0, coinsEarned = 0) {
    this._currentChoices = choices;
    this.el.lvlupSubtitle.textContent = titleOverride || '选择一项构筑强化（电脑端可按 1 / 2 / 3 快捷选择）';
    if (this.el.btnLvlReroll) {
      if (rerollsLeft > 0) {
        this.el.btnLvlReroll.disabled = false;
        this.el.btnLvlReroll.textContent = `↻ 刷新选卡（免费剩 ${rerollsLeft} 次）`;
      } else {
        this.el.btnLvlReroll.disabled = coinsEarned < 15;
        this.el.btnLvlReroll.textContent = `↻ 刷新选卡（消耗 ◈15 本局币）`;
      }
    }
    this.el.lvlupCards.innerHTML = choices.map((c, idx) => {
      const isEvo = c.kind === 'evolution';
      return `
        <div class="cyber-card selectable ${isEvo ? 'evo-card' : ''}" data-pick="${idx}" style="border-color:${isEvo ? '#ffbe0b' : c.color + '88'};">
          <div class="card-top">
            <span class="card-icon" style="color:${c.color};border:1px solid ${c.color}66;">${c.icon}</span>
            <span class="card-badge ${isEvo ? 'evo' : ''}">${c.badge}</span>
          </div>
          <div class="card-title" style="color:${c.color};">${c.name}</div>
          <div class="card-desc">${c.desc}</div>
          ${c.recipeHint ? `<div class="recipe-pill ${c.recipeReady || isEvo ? 'ready' : ''}">${c.recipeReady && !isEvo ? '★ 已集齐配对！' : ''}${c.recipeHint}</div>` : ''}
          <div class="key-hint">快捷键 [${idx + 1}]</div>
        </div>
      `;
    }).join('');

    this.el.lvlupCards.querySelectorAll('[data-pick]').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = Number(card.dataset.pick);
        this.pickLevelChoiceIndex(idx);
      });
    });

    this.el.modalLevelUp.classList.remove('hidden');
  }

  pickLevelChoiceIndex(idx) {
    if (idx < 0 || idx >= this._currentChoices.length) return;
    const choice = this._currentChoices[idx];
    this._currentChoices = [];
    this.el.modalLevelUp.classList.add('hidden');
    this.audio.playUiClick();
    this.cb.pickLevelChoice(choice);
  }

  showPause(player) {
    this.el.pauseBuild.innerHTML = this._renderSlotsHtml(player);
    if (this.el.pauseTrackName) {
      this.el.pauseTrackName.textContent = this.audio.getCurrentTrack().name;
    }
    this.el.modalPause.classList.remove('hidden');
  }

  hidePause() {
    this.el.modalPause.classList.add('hidden');
  }

  showResult({ victory, stage, elapsed, kills, maxCombo = 0, coinsEarned, bonusCoins, level, endless, weaponStats = [] }) {
    this.el.resultTitle.innerHTML = victory
      ? `扇区净化成功！ <span>VICTORY</span>`
      : `机体离线 <span>SIGNAL LOST</span>`;
    this.el.resultSub.textContent = victory
      ? `你成功击破了【${stage.boss.name}】！可立即进入「无尽超频模式」继续刷怪破纪录，或结算带走全部数据币。`
      : (endless
        ? `无尽超频挑战结束！你在高强度敌潮中坚持了 ${formatTime(elapsed)}。`
        : `在【${stage.name}】中力战倒下。强化局外天赋或尝试新的超武配对再来挑战！`);

    const totalCoins = coinsEarned + bonusCoins;
    this.el.resultStats.innerHTML = `
      <div class="summary-box"><div class="lbl">存活时间</div><div class="val">${formatTime(elapsed)}</div></div>
      <div class="summary-box"><div class="lbl">总击杀 / 最高连杀</div><div class="val">${kills} <small style="font-size:12px;color:#ffbe0b;">(×${maxCombo})</small></div></div>
      <div class="summary-box"><div class="lbl">最终等级</div><div class="val">LV.${level}</div></div>
      <div class="summary-box"><div class="lbl">本局获得数据币</div><div class="val" style="color:#ffbe0b;">+◈ ${totalCoins}${bonusCoins > 0 ? ` <small style="font-size:11px;">(含通关奖 ${bonusCoins})</small>` : ''}</div></div>
    `;

    if (this.el.resultDpsWrap) {
      if (weaponStats.length > 0) {
        this.el.resultDpsWrap.innerHTML = `
          <div class="dps-section-title">⚔ 本局武器总伤害与秒伤（DPS）统计</div>
          <div class="dps-list">
            ${weaponStats.slice(0, 6).map((w) => `
              <div class="dps-row">
                <div class="dps-row-top">
                  <span style="color:${w.color};">${w.icon} ${w.name}</span>
                  <span>${w.total.toLocaleString()} (${w.pct}%) · <strong style="color:#00f5ff;">${w.dps} DPS</strong></span>
                </div>
                <div class="dps-bar-bg"><div class="dps-bar-fill" style="width:${Math.max(4, w.pct)}%;background:${w.color};"></div></div>
              </div>
            `).join('')}
          </div>
        `;
      } else {
        this.el.resultDpsWrap.innerHTML = '';
      }
    }

    this.el.resultActions.innerHTML = victory
      ? `<button class="btn btn-primary" id="btn-go-endless">🔥 无尽超频模式</button>
         <button class="btn btn-green" id="btn-result-menu">✓ 结算回主菜单</button>`
      : `<button class="btn btn-primary" id="btn-result-retry">↻ 再来一局</button>
         <button class="btn" id="btn-result-menu">🏠 返回主菜单</button>`;

    document.getElementById('btn-go-endless')?.addEventListener('click', () => {
      this.audio.playEvolution();
      this.el.modalResult.classList.add('hidden');
      this.cb.enterEndless();
    });
    document.getElementById('btn-result-retry')?.addEventListener('click', () => {
      this.audio.playUiClick();
      this.el.modalResult.classList.add('hidden');
      this.cb.startRun();
    });
    document.getElementById('btn-result-menu')?.addEventListener('click', () => {
      this.audio.playUiClick();
      this.el.modalResult.classList.add('hidden');
      this.cb.returnToMenu();
    });

    this.el.modalResult.classList.remove('hidden');
  }
}
