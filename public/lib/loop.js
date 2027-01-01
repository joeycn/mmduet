export function createGameLoop({ update, draw, maxDt = 0.032 }) {
  let running = false;
  let rafId = 0;
  let lastTime = 0;

  function frame(now) {
    if (!running) return;
    const dt = Math.min(maxDt, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    if (running) {
      draw();
      rafId = requestAnimationFrame(frame);
    }
  }

  return {
    get running() {
      return running;
    },
    start() {
      running = true;
      lastTime = performance.now();
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(rafId);
    },
  };
}

export class ScreenShake {
  constructor() {
    this.timer = 0;
  }

  trigger(duration) {
    this.timer = Math.max(this.timer, duration);
  }

  update(dt) {
    if (this.timer > 0) {
      this.timer = Math.max(0, this.timer - dt);
    }
  }

  apply(ctx, intensity = 28) {
    if (this.timer > 0) {
      const mag = this.timer * intensity;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
  }

  reset() {
    this.timer = 0;
  }
}
