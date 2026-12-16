/**
 * Engine — Fixed-timestep loop with DPR capping (<=2) and fair landscape camera scaling.
 */
export class Engine {
  constructor(canvas, updateFn, renderFn) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.updateFn = updateFn;
    this.renderFn = renderFn;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = 1;
    // Virtual world height ~ 700 units in landscape for consistent reaction radius
    this.zoom = 1;

    this.running = false;
    this.lastTime = 0;
    this.accumulator = 0;
    this.fixedDt = 1 / 60;
    this.timeScale = 1;
    this.slowMoTimer = 0;

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', () => {
      setTimeout(this._onResize, 120);
    });
    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement
      ? this.canvas.parentElement.getBoundingClientRect()
      : { width: window.innerWidth, height: window.innerHeight };

    this.width = Math.max(320, Math.floor(rect.width || window.innerWidth));
    this.height = Math.max(240, Math.floor(rect.height || window.innerHeight));
    // Cap DPR at 2 for crisp mobile rendering without GPU fillrate bottlenecks
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);

    // Keep roughly ~680 vertical world units visible in landscape, clamped sensibly
    const baseHeight = 680;
    const baseWidth = 1160;
    const scaleH = this.height / baseHeight;
    const scaleW = this.width / baseWidth;
    this.zoom = Math.max(0.55, Math.min(1.45, Math.min(scaleH, scaleW * 1.08)));
  }

  triggerSlowMo(scale = 0.25, duration = 0.35) {
    this.timeScale = Math.min(this.timeScale, scale);
    this.slowMoTimer = Math.max(this.slowMoTimer, duration);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _loop(now) {
    if (!this.running) return;
    let rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (rawDt > 0.1) rawDt = 0.1;

    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      if (this.slowMoTimer <= 0) {
        this.slowMoTimer = 0;
        this.timeScale = 1;
      }
    }

    const scaledDt = rawDt * this.timeScale;
    this.accumulator += scaledDt;

    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < 4) {
      this.updateFn(this.fixedDt, rawDt);
      this.accumulator -= this.fixedDt;
      steps++;
    }

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.renderFn(this.ctx, this.width, this.height, this.zoom);

    requestAnimationFrame((t) => this._loop(t));
  }
}
