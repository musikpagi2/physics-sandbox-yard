// physics.js — the verlet point-mass engine of Wreck Yard.
// Points carry position, previous position and mass; constraints are distance
// links that can stretch, groan and snap. Nothing here knows about drawing.
export class PhysicsPoint {
  constructor(x, y, radius, mass, fixed = false) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.radius = radius;
    this.mass = mass;
    this.invMass = fixed ? 0 : 1 / mass;
    this.fixed = fixed;
    this.ax = 0;
    this.ay = 0;
  }
  velocityX() { return this.x - this.px; }
  velocityY() { return this.y - this.py; }
  speed() { return Math.hypot(this.x - this.px, this.y - this.py); }
}

export class PhysicsLink {
  // A distance constraint between two points. `kind` is 'beam' | 'plank' |
  // 'rope' | 'spoke' | 'axle' | 'cable'. `breakStrain` is the fractional
  // stretch that snaps it; Infinity means it never breaks.
  constructor(a, b, kind, breakStrain, stiffness = 1) {
    this.a = a;
    this.b = b;
    this.kind = kind;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.breakStrain = breakStrain;
    this.stiffness = stiffness;
    this.broken = false;
    this.strain = 0;
    this.partId = -1;
  }
  currentLength() { return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y); }
  measureStrain() {
    this.strain = this.rest > 0 ? (this.currentLength() - this.rest) / this.rest : 0;
    return this.strain;
  }
}

export class StaticSegment {
  // An immovable line in the world: the ground, a cliff edge, a ramp.
  constructor(x1, y1, x2, y2) {
    this.x1 = x1; this.y1 = y1; this.x2 = x2; this.y2 = y2;
  }
}

export class PhysicsWorld {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.points = [];
    this.links = [];
    this.segments = [];
    this.gravity = 900;      // px / s^2, scaled by the step
    this.wind = 0;           // px / s^2 sideways push
    this.damping = 0.999;
    this.iterations = 4;
    this.onImpact = null;    // (x, y, strength) — renderer + audio hook
    this.onLinkBreak = null; // (link) — renderer + audio hook
    this._step = 1 / 60;
  }

  addPoint(p) { this.points.push(p); return p; }
  addLink(l) { this.links.push(l); return l; }
  addSegment(s) { this.segments.push(s); return s; }

  removePoints(list) {
    const dead = new Set(list);
    this.points = this.points.filter((p) => !dead.has(p));
    this.links = this.links.filter((l) => !dead.has(l.a) && !dead.has(l.b));
  }

  applyBlast(cx, cy, radius, power) {
    for (const p of this.points) {
      if (p.invMass === 0) continue;
      const dx = p.x - cx, dy = p.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius) continue;
      const falloff = 1 - d / radius;
      const kick = power * falloff;
      p.px -= (dx / d) * kick;
      p.py -= (dy / d) * kick - kick * 0.35;
    }
  }

  step() {
    const dt = this._step;
    const dt2 = dt * dt;
    for (const p of this.points) {
      if (p.invMass === 0) continue;
      const vx = (p.x - p.px) * this.damping;
      const vy = (p.y - p.py) * this.damping;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + (p.ax + this.wind) * dt2;
      p.y += vy + (p.ay + this.gravity) * dt2;
      p.ax = 0;
      p.ay = 0;
    }
    for (let i = 0; i < this.iterations; i++) {
      this.solveLinks();
      this.solveCollisions();
    }
    this.checkBreaks();
  }

  solveLinks() {
    for (const l of this.links) {
      if (l.broken) continue;
      const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const diff = (d - l.rest) / d;
      const w = l.a.invMass + l.b.invMass;
      if (w === 0) continue;
      const offX = dx * diff * l.stiffness;
      const offY = dy * diff * l.stiffness;
      l.a.x += offX * (l.a.invMass / w);
      l.a.y += offY * (l.a.invMass / w);
      l.b.x -= offX * (l.b.invMass / w);
      l.b.y -= offY * (l.b.invMass / w);
    }
  }

  solveCollisions() {
    const pts = this.points;
    // Point vs point (circles).
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j];
        const minD = a.radius + b.radius;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (minD - d) / d;
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        const ax = dx * push * (a.invMass / w);
        const ay = dy * push * (a.invMass / w);
        const bx = dx * push * (b.invMass / w);
        const by = dy * push * (b.invMass / w);
        a.x -= ax; a.y -= ay;
        b.x += bx; b.y += by;
        const impact = Math.abs(push) * 60;
        if (impact > 2.2 && this.onImpact) this.onImpact((a.x + b.x) / 2, (a.y + b.y) / 2, impact);
      }
    }
    // Point vs static segments and world bounds.
    for (const p of pts) {
      for (const s of this.segments) {
        this.collidePointSegment(p, s);
      }
      if (p.x < p.radius) { p.x = p.radius; }
      if (p.x > this.width - p.radius) { p.x = this.width - p.radius; }
      if (p.y > this.height - p.radius) {
        if (p.py > p.y - 1.5 && this.onImpact) this.onImpact(p.x, this.height, p.speed() * 0.4);
        p.y = this.height - p.radius;
      }
      if (p.y < p.radius) { p.y = p.radius; }
    }
  }

  collidePointSegment(p, s) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
    const ox = p.x - cx, oy = p.y - cy;
    const d = Math.hypot(ox, oy);
    if (d >= p.radius || d === 0) return;
    const push = (p.radius - d) / d;
    const before = p.speed();
    p.x += ox * push;
    p.y += oy * push;
    if (before > 3.5 && this.onImpact) this.onImpact(p.x, p.y, before * 0.5);
  }

  checkBreaks() {
    for (const l of this.links) {
      if (l.broken) continue;
      const strain = l.measureStrain();
      if (strain > l.breakStrain) {
        l.broken = true;
        if (this.onLinkBreak) this.onLinkBreak(l);
      }
    }
  }

  // Average absolute strain across load-bearing links: 0 = relaxed, 1 = about to snap.
  overallStress() {
    let sum = 0, n = 0;
    for (const l of this.links) {
      if (l.broken || l.breakStrain === Infinity) continue;
      sum += Math.min(1, Math.abs(l.strain) / l.breakStrain);
      n++;
    }
    return n === 0 ? 0 : sum / n;
  }

  clearDynamic() {
    this.points = [];
    this.links = [];
  }
}
