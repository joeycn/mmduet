export class ParticleSystem {
  constructor() {
    this.items = [];
  }

  spawn(x, y, color, count, opts = {}) {
    const minSpeed = opts.minSpeed ?? 80;
    const maxSpeed = opts.maxSpeed ?? 370;
    const minLife = opts.minLife ?? 0.25;
    const maxLife = opts.maxLife ?? 0.6;
    const minSize = opts.minSize ?? 2;
    const maxSize = opts.maxSize ?? 5.5;

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = minSpeed + Math.random() * (maxSpeed - minSpeed);
      const life = minLife + Math.random() * (maxLife - minLife);
      this.items.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life,
        maxLife,
        size: minSize + Math.random() * (maxSize - minSize),
        color,
      });
    }
  }

  update(dt, drag = 1) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (drag !== 1) {
        p.vx *= drag;
        p.vy *= drag;
      }
      p.life -= dt;
      if (p.life <= 0) this.items.splice(i, 1);
    }
  }

  draw(ctx) {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  clear() {
    this.items.length = 0;
  }
}
