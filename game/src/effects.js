// effects.js — particles, floating score popups and screen shake. All of it
// is cosmetic: the physics never reads these, so a busy scene stays fair.
export class Particle {
  constructor(x, y, vx, vy, life, size, color, gravity = 500) {
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.life = life; this.maxLife = life;
    this.size = size; this.color = color; this.gravity = gravity;
  }
  step(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += this.gravity * dt;
    this.vx *= 0.99;
    this.life -= dt;
  }
  get alive() { return this.life > 0; }
  alpha() { return Math.max(0, this.life / this.maxLife); }
}

export class Effects {
  constructor() {
    this.particles = [];
    this.popups = [];
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  burst(x, y, count, colors, speed = 160, size = 4) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      this.particles.push(new Particle(
        x, y, Math.cos(a) * v, Math.sin(a) * v - 60,
        0.4 + Math.random() * 0.7, size * (0.6 + Math.random() * 0.8),
        colors[Math.floor(Math.random() * colors.length)],
      ));
    }
  }

  dust(x, y, count = 6) {
    this.burst(x, y, count, ['#cbb391', '#a98f68', '#e8dcc3'], 70, 5);
  }

  splinters(x, y, count = 10) {
    this.burst(x, y, count, ['#b07a3e', '#d9a55f', '#7d5527', '#e8b877'], 220, 4);
  }

  explosion(x, y) {
    this.burst(x, y, 26, ['#ff9d2e', '#ff5b2e', '#ffd23e', '#5c5c5c'], 340, 6);
    this.burst(x, y, 12, ['#8a8a8a', '#555555'], 120, 9);
    this.addShake(16);
  }

  popup(x, y, text, color = '#ffd23e') {
    this.popups.push({ x, y, text, color, life: 1.4, maxLife: 1.4 });
  }

  addShake(amount) {
    this.shake = Math.min(22, this.shake + amount);
  }

  impact(x, y, strength) {
    if (strength > 9) {
      this.dust(x, y, Math.min(6, Math.round(strength / 3)));
      this.addShake(Math.min(7, strength * 0.35));
    } else if (strength > 5) {
      this.dust(x, y, 2);
    }
  }

  step(dt) {
    this.particles = this.particles.filter((p) => p.alive);
    for (const p of this.particles) p.step(dt);
    this.popups = this.popups.filter((p) => p.life > 0);
    for (const p of this.popups) { p.life -= dt; p.y -= 34 * dt; }
    if (this.shake > 0.2) {
      this.shake *= Math.pow(0.02, dt);
      this.shakeX = (Math.random() - 0.5) * this.shake;
      this.shakeY = (Math.random() - 0.5) * this.shake;
    } else {
      this.shake = 0; this.shakeX = 0; this.shakeY = 0;
    }
  }

  draw(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = p.alpha();
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (const p of this.popups) {
      ctx.globalAlpha = Math.min(1, p.life / p.maxLife);
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(20,16,8,0.85)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }
}
