// main.js — Wreck Yard: wires the world, the renderer, the toolbar and the
// challenges into one game loop. The game runs from static files only.
import { PhysicsWorld, PhysicsPoint, StaticSegment } from './physics.js';
import { YardRenderer } from './renderer.js';
import { Effects } from './effects.js';
import { SoundBank } from './audio.js';
import { ChallengeManager, CHALLENGE_LIST } from './challenges.js';
import { Toolbar } from './toolbar.js';
import { buildShotScene } from './scenes.js';
import { driveCart, spawnCart, spawnWreckingBall, spawnPlank, spawnBeam } from './parts.js';

const WORLD_WIDTH = 1280;
const WORLD_HEIGHT = 800;

export class WreckYardGame {
  constructor(canvas) {
    this.canvas = canvas;
    this.world = new PhysicsWorld(WORLD_WIDTH, WORLD_HEIGHT);
    this.world.groundY = 712;
    // The gap: a pit in the floor that the bridge challenge must span.
    this.world.gap = { x1: 560, x2: 760 };
    this.parts = [];
    this.renderer = new YardRenderer(canvas);
    this.effects = new Effects();
    this.sounds = new SoundBank();
    this.challenges = new ChallengeManager(this);
    this.paused = false;
    this.time = 0;
    this.lastTick = performance.now();
    this._stressCreakAt = 0;
    this.setupWorld();
    this.setupWorldCallbacks();
    this.buildHud();
    this.toolbar = new Toolbar(this, document.getElementById('toolbar'));
    this.bindControls();
    const params = new URLSearchParams(location.search);
    const shot = params.get('shot');
    if (shot) {
      const seed = parseInt(params.get('seed') || '1', 10);
      // Pick the matching challenge FIRST so scoring during the pre-steps
      // counts (a collapsing tower scores its snaps in the demolition shot).
      const want = shot === 'bridge' ? 'bridge' : shot === 'tower' ? 'tower' : 'demolition';
      this.challenges.current = CHALLENGE_LIST.find((c) => c.id === want) || this.challenges.current;
      document.getElementById('challenge-select').value = this.challenges.current.id;
      const scene = buildShotScene(this, shot, seed);
      // ?steps=N overrides the scene's pre-step count (handy for framing).
      const steps = parseInt(params.get('steps') || '', 10);
      const preSteps = Number.isFinite(steps) && steps >= 0 ? steps : scene.preSteps;
      for (let i = 0; i < preSteps; i++) this.stepPhysics(1 / 60);
      // ?photo=1 freezes the physics at the pre-stepped moment so a
      // screenshot catches the exact mid-action frame, reproducibly.
      this.photoHold = params.get('photo') === '1';
      document.getElementById('challenge-name').textContent = this.challenges.current.name;
    } else {
      this.loadStarterYard();
    }
    this.renderer.resize(WORLD_WIDTH, WORLD_HEIGHT);
    this.fitCanvas();
    window.addEventListener('resize', () => this.fitCanvas());
    requestAnimationFrame((t) => this.loop(t));
  }

  fitCanvas() {
    const wrap = document.getElementById('stage');
    const w = wrap.clientWidth || WORLD_WIDTH;
    const h = wrap.clientHeight || WORLD_HEIGHT;
    // Keep the world 16:10; letterbox inside the stage.
    const scale = Math.min(w / WORLD_WIDTH, h / WORLD_HEIGHT);
    this.canvas.style.width = `${Math.floor(WORLD_WIDTH * scale)}px`;
    this.canvas.style.height = `${Math.floor(WORLD_HEIGHT * scale)}px`;
  }

  setupWorld() {
    const g = this.world.groundY;
    // Ground on both sides of the gap.
    this.world.addSegment(new StaticSegment(0, g, this.world.gap.x1, g));
    this.world.addSegment(new StaticSegment(this.world.gap.x2, g, WORLD_WIDTH, g));
    // A gentle hill on the far right for carts to roll down.
    this.world.addSegment(new StaticSegment(1020, g, 1160, g - 46));
    this.world.addSegment(new StaticSegment(1160, g - 46, WORLD_WIDTH, g - 46));
    // Cliff-edge anchor bolts: fixed points a bridge can snap onto. They
    // are NOT in world.points (they never move or collide); links and the
    // snap search still see them, and clearParts never removes them.
    this.groundAnchors = [
      new PhysicsPoint(this.world.gap.x1, g - 14, 5, 1, true),
      new PhysicsPoint(this.world.gap.x2, g - 14, 5, 1, true),
    ];
  }

  setupWorldCallbacks() {
    this.world.onImpact = (x, y, strength) => {
      this.effects.impact(x, y, strength);
      this.sounds.thud(strength);
    };
    this.world.onLinkBreak = (link) => {
      const mx = (link.a.x + link.b.x) / 2, my = (link.a.y + link.b.y) / 2;
      this.effects.splinters(mx, my, 12);
      this.sounds.crack();
      this.challenges.onLinkBroken(link);
    };
  }

  buildHud() {
    const select = document.getElementById('challenge-select');
    for (const c of CHALLENGE_LIST) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      this.challenges.setChallenge(select.value);
      this.refreshHud();
    });
  }

  bindControls() {
    document.getElementById('pause-btn').addEventListener('click', () => this.togglePause());
    document.getElementById('clear-btn').addEventListener('click', () => this.clearParts());
    document.getElementById('cart-btn').addEventListener('click', () => this.sendCart());
    document.getElementById('demo-btn').addEventListener('click', () => this.loadDemoYard());
    document.getElementById('sound-btn').addEventListener('click', (evt) => {
      this.sounds.enabled = !this.sounds.enabled;
      evt.target.textContent = this.sounds.enabled ? '🔊 Sound on' : '🔇 Sound off';
    });
    document.getElementById('stress-btn').addEventListener('click', (evt) => {
      this.renderer.showStress = !this.renderer.showStress;
      evt.target.textContent = this.renderer.showStress ? '🌡️ Stress on' : '🌡️ Stress off';
    });
    const gravity = document.getElementById('gravity-slider');
    gravity.addEventListener('input', () => {
      this.world.gravity = Number(gravity.value);
      document.getElementById('gravity-value').textContent = `${Math.round(Number(gravity.value) / 9)}%`;
    });
    const wind = document.getElementById('wind-slider');
    wind.addEventListener('input', () => {
      this.world.wind = Number(wind.value);
      document.getElementById('wind-value').textContent = wind.value > 0 ? `→ ${wind.value}` : wind.value < 0 ? `← ${-wind.value}` : '0';
    });
  }

  addPart(part) {
    this.snapPart(part);
    this.parts.push(part);
    this.refreshHud();
    return part;
  }

  // Joinery: a new part's joints snap onto a nearby joint of an existing
  // part (or a cliff anchor) so dragged beams connect into one structure
  // instead of lying side by side as separate pieces.
  snapPart(part) {
    const SNAP = 18;
    for (const joint of [...(part.joints || [])]) {
      let best = null, bestD = SNAP;
      const consider = (candidate) => {
        if (candidate === joint || part.points.includes(candidate)) return;
        const d = Math.hypot(candidate.x - joint.x, candidate.y - joint.y);
        if (d < bestD) { bestD = d; best = candidate; }
      };
      for (const other of this.parts) {
        for (const oj of other.joints || []) consider(oj);
      }
      for (const a of this.groundAnchors) consider(a);
      if (!best) continue;
      for (const l of part.links) {
        if (l.a === joint) l.a = best;
        if (l.b === joint) l.b = best;
      }
      const idx = part.points.indexOf(joint);
      if (idx !== -1) part.points[idx] = best;
      const jidx = part.joints.indexOf(joint);
      if (jidx !== -1) part.joints[jidx] = best;
      // The discarded point leaves the world; nothing else references it.
      this.world.points = this.world.points.filter((p) => p !== joint);
      // Keep rest lengths honest after the snap moved the joint.
      for (const l of part.links) {
        l.rest = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
      }
    }
  }

  eraseAt(x, y) {
    let best = null, bestD = 48;
    for (const part of this.parts) {
      const d = Math.hypot(part.centerX() - x, part.centerY() - y);
      if (d < bestD) { bestD = d; best = part; }
    }
    if (!best) return;
    this.effects.dust(best.centerX(), best.centerY(), 8);
    // Only remove points no other part shares: snapped joints belong to
    // their neighbours too, and the cliff anchors belong to the world.
    const shared = new Set();
    for (const p of this.parts) {
      if (p === best) continue;
      for (const pt of p.points) shared.add(pt);
      for (const w of p.wheels || []) for (const pt of w.points) shared.add(pt);
    }
    const owned = [...best.points];
    for (const w of best.wheels || []) owned.push(...w.points);
    const pts = owned.filter((pt) => !shared.has(pt) && !this.groundAnchors.includes(pt));
    this.world.removePoints(pts);
    this.parts = this.parts.filter((p) => p !== best && !(best.wheels || []).includes(p));
    this.sounds.click();
    this.refreshHud();
  }

  clearParts() {
    this.world.clearDynamic();
    this.parts = [];
    this.effects.particles = [];
    this.challenges.cartCrossed = false;
    this.refreshHud();
  }

  resetForChallenge(id) {
    if (id === 'bridge') {
      this.clearParts();
      this.addPart(spawnCart(this.world, 240, this.world.groundY - 80));
    } else if (id === 'demolition') {
      this.clearParts();
      const wrecker = spawnWreckingBall(this.world, 700, 250, 320);
      this.addPart(wrecker);
      wrecker.ball.px = wrecker.ball.x + 20;
    } else if (id === 'tower') {
      this.clearParts();
    }
    this.refreshHud();
  }

  sendCart() {
    let cart = this.parts.find((p) => p.kind === 'cart');
    if (!cart) {
      cart = this.addPart(spawnCart(this.world, 240, this.world.groundY - 80));
    }
    cart.driving = true;
    cart.driveDirection = 1;
    this.sounds.ensure();
    this.sounds.click();
    this.announce('Cart rolling! Build it a road.');
  }

  nudgeCarts(direction) {
    for (const cart of this.parts.filter((p) => p.kind === 'cart')) {
      cart.driving = true;
      cart.driveDirection = direction;
    }
  }

  loadStarterYard() {
    // A friendly first scene: a small tower, a cart by the gap, a wrecker.
    this.clearParts();
    const g = this.world.groundY;
    const cx = 430;
    for (let floor = 0; floor < 3; floor++) {
      const y = g - floor * 52;
      this.addPart(this.spawnPlankPair(cx, y));
    }
    this.addPart(spawnCart(this.world, 240, g - 80));
    const wrecker = spawnWreckingBall(this.world, 700, 250, 320);
    this.addPart(wrecker);
  }

  spawnPlankPair(cx, y) {
    // One floor of the starter tower: a plank with two beam uprights.
    const plank = spawnPlank(this.world, cx - 80, y - 4, cx + 80, y - 4);
    this.addPart(spawnBeam(this.world, cx - 72, y - 4, cx - 72, y - 52));
    this.addPart(spawnBeam(this.world, cx + 72, y - 4, cx + 72, y - 52));
    return plank;
  }

  loadDemoYard() {
    this.clearParts();
    buildShotScene(this, 'collapse', 7);
    this.challenges.setChallenge('demolition');
    this.announce('Demo yard loaded — the wrecker is swinging!');
  }

  togglePause() {
    this.paused = !this.paused;
    document.getElementById('pause-btn').textContent = this.paused ? '▶ Play' : '⏸ Pause';
  }

  announce(text) {
    const el = document.getElementById('announce');
    if (el) {
      el.textContent = text;
      el.classList.add('show');
      clearTimeout(this._announceTimer);
      this._announceTimer = setTimeout(() => el.classList.remove('show'), 3600);
    }
  }

  refreshHud() {
    document.getElementById('score-value').textContent = this.challenges.score;
    document.getElementById('parts-value').textContent = this.parts.length;
    document.getElementById('challenge-name').textContent = this.challenges.current.name;
    document.getElementById('challenge-status').textContent = this.challenges.statusLine();
    const stress = Math.round(this.world.overallStress() * 100);
    const bar = document.getElementById('stress-fill');
    bar.style.width = `${stress}%`;
    bar.style.background = stress > 70 ? '#ff4030' : stress > 40 ? '#ffbe28' : '#5da24a';
    document.getElementById('stress-value').textContent = `${stress}%`;
  }

  stepPhysics(dt) {
    // Drive carts before stepping.
    for (const cart of this.parts.filter((p) => p.kind === 'cart' && p.driving)) {
      driveCart(this.world, cart, cart.driveDirection, 1);
      if (cart.centerX() > WORLD_WIDTH - 60) cart.driving = false;
    }
    this.world.step();
    // Bombs: burn the fuse, then blow.
    for (const part of [...this.parts]) {
      if (part.kind !== 'bomb' || !part.armed) continue;
      part.fuse -= dt;
      if (part.fuse <= 0) {
        part.armed = false;
        const p = part.points[0];
        this.world.applyBlast(p.x, p.y, 190, 26);
        this.effects.explosion(p.x, p.y);
        this.sounds.boom();
        this.world.removePoints([p]);
        this.parts = this.parts.filter((q) => q !== part);
      }
    }
    // Creak when the yard is under heavy strain.
    const stress = this.world.overallStress();
    if (stress > 0.55 && this.time - this._stressCreakAt > 0.5) {
      this._stressCreakAt = this.time;
      this.sounds.creak();
    }
    this.challenges.update(dt, this.time);
  }

  loop(t) {
    const dt = Math.min(0.05, (t - this.lastTick) / 1000);
    this.lastTick = t;
    this.time += dt;
    if (!this.paused && !this.photoHold) {
      // Fixed-step physics for a stable, fair simulation.
      const steps = Math.max(1, Math.round(dt / (1 / 60)));
      for (let i = 0; i < steps; i++) this.stepPhysics(1 / 60);
    }
    // Effects always age, even in a frozen photo frame, so old dust fades
    // instead of piling up along the cart's whole path.
    if (!this.paused) this.effects.step(dt);
    this.renderer.draw(this.world, this.parts, this.effects, this.time, this.paused);
    this.refreshHud();
    requestAnimationFrame((nt) => this.loop(nt));
  }
}

const canvas = document.getElementById('game-canvas');
const game = new WreckYardGame(canvas);
window.__wreckYard = game;
