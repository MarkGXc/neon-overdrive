import { Engine } from './core/engine.js';
import { InputManager } from './core/input.js';
import { MECH_MAP, MECHS } from './data/mechs.js';
import { STAGE_MAP, STAGES } from './data/stages.js';
import { SaveManager } from './systems/save.js';
import { SynthAudio } from './audio/synth.js';
import { ParticleSystem } from './systems/particles.js';
import { TerrainSystem } from './systems/terrain.js';
import { EnemyDirector } from './systems/enemies.js';
import { CombatSystem } from './systems/combat.js';
import { NeonRenderer } from './systems/renderer.js';
import { UIController } from './ui/screens.js';

/**
 * NEON OVERDRIVE — Main Game Orchestrator
 */
class GameApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.save = new SaveManager();
    this.audio = new SynthAudio();
    this.particles = new ParticleSystem();
    this.terrain = new TerrainSystem();
    this.enemies = new EnemyDirector(this.particles, this.audio, this.terrain);
    this.combat = new CombatSystem(this.particles, this.audio, this.enemies, this.terrain);
    this.renderer = new NeonRenderer();

    this.state = 'menu'; // 'menu' | 'playing' | 'levelup' | 'paused' | 'result'
    this.pendingLevelUps = 0;
    this.activeStage = STAGE_MAP[this.save.data.selectedStage] || STAGES[0];
    this.runSettled = false;

    this.applySettings();

    this.input = new InputManager(this.canvas, () => {
      this.audio.unlock();
    });

    this.ui = new UIController(this.save, this.audio, {
      startRun: () => this.startRun(),
      resumeRun: () => this.resumeRun(),
      togglePause: () => this.togglePause(),
      quitRun: () => this.quitRun(),
      enterEndless: () => this.enterEndless(),
      returnToMenu: () => this.returnToMenu(),
      pickLevelChoice: (choice) => this.handleLevelChoice(choice),
      rerollLevel: () => this.handleLevelReroll(),
      skipLevel: () => this.handleLevelSkip(),
      onSettingsChanged: () => this.applySettings(),
      requestFullscreen: () => this.requestFullscreenLandscape(),
      triggerDash: () => this.input.triggerDash(),
      isInCombat: () => this.state === 'playing' || this.state === 'levelup' || this.state === 'paused'
    });

    this.engine = new Engine(
      this.canvas,
      (dt, rawDt) => this.update(dt, rawDt),
      (ctx, w, h, zoom) => this.render(ctx, w, h, zoom)
    );

    window.addEventListener('resize', () => this._checkOrientation());
    window.addEventListener('orientationchange', () => setTimeout(() => this._checkOrientation(), 140));

    // Recover any interrupted run from a previously killed mobile/desktop tab
    const recovered = this.save.consumePendingRun();
    if (recovered) {
      this.ui.refreshMenuSummary();
      this.ui.showToast(`已自动补录上次中断的对局战绩（+◈${recovered.coins || 0}）`, 3000);
    }

    // Auto-settle active run on tab close/refresh, and checkpoint on mobile background switch
    const settleOnExit = () => {
      if ((this.state === 'playing' || this.state === 'paused' || this.state === 'levelup') && !this.runSettled && this.enemies.elapsed >= 2) {
        this._settleRun(false, true);
      }
    };
    window.addEventListener('pagehide', settleOnExit);
    window.addEventListener('beforeunload', settleOnExit);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && (this.state === 'playing' || this.state === 'paused' || this.state === 'levelup') && !this.runSettled && this.enemies.elapsed >= 2) {
        const stats = this.combat.getWeaponDamageBreakdown(this.enemies.elapsed);
        this.save.savePendingRun({
          at: Date.now(),
          stageId: this.activeStage.id,
          mechId: this.combat.player.mech.id,
          duration: Math.floor(this.enemies.elapsed),
          kills: this.combat.kills,
          level: this.combat.player.level,
          maxCombo: this.combat.maxCombo,
          coins: this.combat.coinsEarned,
          endless: this.enemies.endless,
          topWeapon: stats.length > 0 ? `${stats[0].icon} ${stats[0].name}` : ''
        });
      }
    });

    this._checkOrientation();
    this._registerServiceWorker();
    this.audio.startMenuBgm();

    this.engine.start();
  }

  _registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  applySettings() {
    const s = this.save.data.settings;
    this.audio.applySettings(s);
    this.particles.shakeEnabled = s.screenShake !== false;
  }

  async requestFullscreenLandscape() {
    this.audio.unlock();
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        } else if (document.documentElement.webkitRequestFullscreen) {
          document.documentElement.webkitRequestFullscreen();
        }
        if (screen.orientation && screen.orientation.lock) {
          await screen.orientation.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
      }
    } catch (_) {
      this.ui.showToast('请在手机系统控制中心开启自动旋转并横握屏幕');
    }
    setTimeout(() => {
      this.engine.resize();
      this._checkOrientation();
    }, 180);
  }

  _checkOrientation() {
    const blocked = this.ui.updateOrientationGuard(this.state === 'playing');
    if (blocked && this.state === 'playing') {
      this.input.reset();
    }
  }

  startRun() {
    const mech = MECH_MAP[this.save.data.selectedMech] || MECHS[0];
    this.activeStage = STAGE_MAP[this.save.data.selectedStage] || STAGES[0];
    this.runSettled = false;
    this.pendingLevelUps = 0;

    this.particles.clear();
    this.terrain.reset(this.activeStage);
    this.enemies.reset(this.activeStage);
    this.combat.initRun(mech, this.save.data.upgrades, this.activeStage);
    this.save.recordCodex('weapons', mech.starterWeapon);

    this.input.reset();
    this.input.enabled = true;
    this.state = 'playing';

    this.audio.unlock();
    this.audio.setBossMode(0);
    this.audio.startBgm(true);
    const track = this.audio.getCurrentTrack();
    this.enemies.showBanner(`${this.activeStage.name} // 🎵 ${track.name}`, this.activeStage.theme.ambient, 3.0);

    this.ui.showHud(this.input.isTouchDevice);
    this.ui.updateHud(this.combat, this.enemies, this.activeStage);
    this._checkOrientation();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.input.enabled = false;
      this.input.reset();
      this.ui.showPause(this.combat.player);
    } else if (this.state === 'paused') {
      this.resumeRun();
    }
  }

  resumeRun() {
    if (this.state !== 'paused') return;
    this.ui.hidePause();
    this.ui.closeSubModal();
    this.state = 'playing';
    this.input.enabled = true;
  }

  quitRun() {
    this._settleRun(false, true);
    this.returnToMenu();
  }

  returnToMenu() {
    this.state = 'menu';
    this.input.enabled = false;
    this.input.reset();
    this.audio.setBossMode(0);
    this.audio.startMenuBgm();
    this.ui.showMainMenu();
    this._checkOrientation();
  }

  enterEndless() {
    this.enemies.enterEndless();
    this.runSettled = false;
    this.state = 'playing';
    this.input.enabled = true;
    this.audio.startBgm();
  }

  _settleRun(victory, abandoned = false) {
    if (this.runSettled) return 0;
    this.runSettled = true;
    const bonus = victory ? Math.round(120 * (this.activeStage.coinMult || 1)) : 0;
    const total = this.combat.coinsEarned + bonus;
    const weaponStats = this.combat.getWeaponDamageBreakdown(this.enemies.elapsed);
    const topWeapon = weaponStats.length > 0 ? `${weaponStats[0].icon} ${weaponStats[0].name}` : '';
    this.save.addCoins(total);
    this.save.recordRun(
      this.activeStage.id,
      this.enemies.elapsed,
      this.combat.kills,
      victory,
      victory ? this.activeStage.boss.id : null,
      {
        mechId: this.combat.player.mech.id,
        level: this.combat.player.level,
        maxCombo: this.combat.maxCombo,
        coins: total,
        endless: this.enemies.endless,
        abandoned,
        topWeapon
      }
    );
    return bonus;
  }

  _openNextLevelUp(titleOverride = null) {
    this.state = 'levelup';
    this.input.enabled = false;
    this.input.reset();
    const choices = this.combat.generateLevelUpChoices();
    this.ui.showLevelUp(choices, titleOverride, this.combat.rerollsLeft, this.combat.coinsEarned);
  }

  handleLevelReroll() {
    if (this.state !== 'levelup') return;
    const res = this.combat.useReroll();
    if (!res.ok) {
      this.ui.showToast('刷新次数不足且本局数据币不足 15');
      return;
    }
    const choices = this.combat.generateLevelUpChoices();
    this.ui.showLevelUp(choices, '已刷新强化选卡！', this.combat.rerollsLeft, this.combat.coinsEarned);
  }

  handleLevelSkip() {
    if (this.state !== 'levelup') return;
    this.combat.applySkipBonus();
    if (this.pendingLevelUps > 0) {
      this.pendingLevelUps -= 1;
      this._openNextLevelUp();
    } else {
      this.state = 'playing';
      this.input.enabled = true;
    }
  }

  handleLevelChoice(choice) {
    const res = this.combat.applyChoice(choice);
    if (res.weaponId) this.save.recordCodex('weapons', res.weaponId);
    if (res.evolvedId) {
      this.save.recordCodex('evolutions', res.evolvedId);
      this.engine.triggerSlowMo(0.28, 0.35);
      this.enemies.showBanner(`★ 超武进化成功：${choice.name} ★`, choice.color, 3.0);
    }

    if (this.pendingLevelUps > 0) {
      this.pendingLevelUps -= 1;
      this._openNextLevelUp();
    } else {
      this.state = 'playing';
      this.input.enabled = true;
    }
  }

  _handleChestCollected() {
    const readyEvos = this.combat.getAvailableEvolutions();
    if (readyEvos.length > 0) {
      this.audio.playEvolution();
      const evo = readyEvos[0];
      const choice = {
        kind: 'evolution',
        id: evo.id,
        name: evo.name,
        en: evo.en,
        icon: evo.icon,
        color: evo.color,
        badge: '宝箱超武进化 ★',
        desc: evo.desc,
        recipeHint: '精英补给箱直接激活超武质变！'
      };
      this.handleLevelChoice(choice);
      this.combat.coinsEarned += 35;
      this.ui.showToast(`★ 精英宝箱激活超武：${evo.name} (+◈35)`, 2800);
    } else {
      // Open level-up selection with bonus coins & heal!
      this.audio.playLevelUp();
      this.combat.coinsEarned += 40;
      const p = this.combat.player;
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.25));
      this._openNextLevelUp('精英补给箱已开启！（已附加 +◈40 数据币与 25% 修复）');
    }
  }

  _onVictory() {
    this.engine.triggerSlowMo(0.22, 0.55);
    const bonusCoins = this._settleRun(true);
    this.state = 'result';
    this.input.enabled = false;
    this.input.reset();
    this.ui.showResult({
      victory: true,
      stage: this.activeStage,
      elapsed: this.enemies.elapsed,
      kills: this.combat.kills,
      maxCombo: this.combat.maxCombo,
      coinsEarned: this.combat.coinsEarned,
      bonusCoins,
      level: this.combat.player.level,
      endless: this.enemies.endless,
      weaponStats: this.combat.getWeaponDamageBreakdown(this.enemies.elapsed)
    });
  }

  _onGameOver() {
    this.audio.playExplosion(true);
    this.audio.stopBgm();
    this.audio.setBossMode(0);
    this._settleRun(false);
    this.state = 'result';
    this.input.enabled = false;
    this.input.reset();
    this.ui.showResult({
      victory: false,
      stage: this.activeStage,
      elapsed: this.enemies.elapsed,
      kills: this.combat.kills,
      maxCombo: this.combat.maxCombo,
      coinsEarned: this.combat.coinsEarned,
      bonusCoins: 0,
      level: this.combat.player.level,
      endless: this.enemies.endless,
      weaponStats: this.combat.getWeaponDamageBreakdown(this.enemies.elapsed)
    });
  }

  update(dt, rawDt) {
    // Handle pause shortcut
    if (this.input.consumePause()) {
      if (this.state === 'playing' || this.state === 'paused') {
        this.togglePause();
      }
    }

    // Handle keyboard 1/2/3 level-up choice
    if (this.state === 'levelup') {
      const pick = this.input.consumeChoice();
      if (pick >= 0) this.ui.pickLevelChoiceIndex(pick);
      return;
    } else {
      this.input.consumeChoice();
    }

    if (this.state !== 'playing') return;

    // Auto-pause physics if mobile portrait guard is visible
    if (!this.ui.el.rotateOverlay.classList.contains('hidden')) return;

    this.input.update();
    this.terrain.update(dt);

    let died = false;
    let triggerLevelUpNow = false;
    let triggerChestNow = false;

    const onPlayerHit = (dmg, sx, sy) => {
      this.combat.handlePlayerHit(dmg, sx, sy, () => {
        died = true;
      });
    };

    const onLevelUp = () => {
      if (!triggerLevelUpNow) triggerLevelUpNow = true;
      else this.pendingLevelUps += 1;
    };

    // Direct XP gain on every enemy death (no XP gems to pick up!)
    this.enemies.onXpReward = (xpAmt) => {
      this.combat.grantXp(xpAmt, onLevelUp);
    };

    this.combat.update(dt, this.input, onPlayerHit);

    this.enemies.update(
      dt,
      this.combat.player,
      onPlayerHit,
      (pickup) => {
        this.combat.handlePickup(
          pickup,
          onLevelUp,
          () => {
            triggerChestNow = true;
          }
        );
      }
    );

    this.particles.update(dt);
    this.ui.updateHud(this.combat, this.enemies, this.activeStage);

    if (died) {
      this._onGameOver();
      return;
    }

    if (this.enemies.bossDefeated && !this.enemies.endless) {
      this.enemies.bossDefeated = false;
      this._onVictory();
      return;
    }

    if (triggerChestNow) {
      this._handleChestCollected();
    } else if (triggerLevelUpNow) {
      this._openNextLevelUp();
    }
  }

  render(ctx, width, height, zoom) {
    if (this.state === 'menu') {
      const previewStage = STAGE_MAP[this.save.data.selectedStage] || STAGES[0];
      this.renderer.renderMenuBackground(ctx, width, height, previewStage, 1 / 60);
      return;
    }

    this.renderer.renderGame(ctx, width, height, zoom, {
      combat: this.combat,
      enemies: this.enemies,
      particles: this.particles,
      input: this.input,
      stage: this.activeStage,
      terrain: this.terrain
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new GameApp();
});
