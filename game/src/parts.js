// parts.js — every buildable thing in Wreck Yard, and how it is assembled
// from physics points and links. A "part" is a small group of points + links
// with a material, so the renderer can draw it as one object and the eraser
// can remove it as one object.
import { PhysicsPoint, PhysicsLink } from './physics.js';

let nextPartId = 1;

export const MATERIALS = {
  wood:   { color: '#b07a3e', dark: '#7d5527', light: '#d9a55f', label: 'Timber' },
  plank:  { color: '#c98f4a', dark: '#8a5f2c', light: '#e8b877', label: 'Plank' },
  steel:  { color: '#8d99a8', dark: '#5d6875', light: '#c3cedb', label: 'Steel' },
  rubber: { color: '#3a3f46', dark: '#23262b', light: '#5c636e', label: 'Rubber' },
  rope:   { color: '#d8c08a', dark: '#a68d55', light: '#efe0b0', label: 'Rope' },
  bomb:   { color: '#2b2f36', dark: '#17191d', light: '#4a505c', label: 'Powder keg' },
};

export class BuiltPart {
  constructor(kind, material, points, links) {
    this.id = nextPartId++;
    this.kind = kind;           // 'beam' | 'plank' | 'ball' | 'wheel' | 'rope' | 'cart' | 'bomb' | 'wreckingball'
    this.material = material;
    this.points = points;
    this.links = links;
    for (const l of links) l.partId = this.id;
    this.bornAt = performance.now();
    // Points other parts may snap to when placed nearby, so dragged beams
    // join into one connected structure instead of floating apart.
    this.joints = points;
  }
  centerX() { return this.points.reduce((s, p) => s + p.x, 0) / this.points.length; }
  centerY() { return this.points.reduce((s, p) => s + p.y, 0) / this.points.length; }
  topY() { return Math.min(...this.points.map((p) => p.y)); }
  isBroken() { return this.links.length > 0 && this.links.every((l) => l.broken); }
}

function link(world, a, b, kind, breakStrain, stiffness = 1) {
  const l = new PhysicsLink(a, b, kind, breakStrain, stiffness);
  world.addLink(l);
  return l;
}

// A beam: two heavy timber ends joined by one stiff, snappable link.
export function spawnBeam(world, x1, y1, x2, y2) {
  const a = world.addPoint(new PhysicsPoint(x1, y1, 7, 3));
  const b = world.addPoint(new PhysicsPoint(x2, y2, 7, 3));
  const l = link(world, a, b, 'beam', 0.22, 1);
  return new BuiltPart('beam', 'wood', [a, b], [l]);
}

// A plank: a stiff rectangle of four points with a cross brace. Holds weight
// far better than a beam, but its braces snap under a hard hit.
export function spawnPlank(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const w = Math.min(26, Math.max(14, len * 0.22));
  const ux = (x2 - x1) / (len || 1), uy = (y2 - y1) / (len || 1);
  const nx = -uy * w / 2, ny = ux * w / 2;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const p1 = world.addPoint(new PhysicsPoint(x1 + nx, y1 + ny, 8, 2));
  const p2 = world.addPoint(new PhysicsPoint(x2 + nx, y2 + ny, 8, 2));
  const p3 = world.addPoint(new PhysicsPoint(x2 - nx, y2 - ny, 8, 2));
  const p4 = world.addPoint(new PhysicsPoint(x1 - nx, y1 - ny, 8, 2));
  const links = [
    link(world, p1, p2, 'plank', 0.30, 1),
    link(world, p2, p3, 'plank', 0.30, 1),
    link(world, p3, p4, 'plank', 0.30, 1),
    link(world, p4, p1, 'plank', 0.30, 1),
    link(world, p1, p3, 'plank', 0.30, 0.9),
    link(world, p2, p4, 'plank', 0.30, 0.9),
  ];
  // A center spine keeps long planks from sagging like rope.
  const c = world.addPoint(new PhysicsPoint(mx, my, 5, 2));
  links.push(link(world, p1, c, 'plank', 0.30, 1));
  links.push(link(world, p3, c, 'plank', 0.30, 1));
  const part = new BuiltPart('plank', 'plank', [p1, p2, p3, p4, c], links);
  part.joints = [p1, p2, p3, p4]; // corners snap; the spine point stays free
  return part;
}

// A loose ball: steel by default, heavy, great for knocking things down.
export function spawnBall(world, x, y, radius = 16, material = 'steel') {
  const p = world.addPoint(new PhysicsPoint(x, y, radius, radius * 0.55));
  const part = new BuiltPart('ball', material, [p], []);
  part.joints = []; // balls stay loose — they roll, they never join a frame
  return part;
}

// A wheel: a hub with a ring of rim points and spokes. Rolls, bounces, and
// carries a cart when two of them share an axle.
export function spawnWheel(world, x, y, radius = 22) {
  const hub = world.addPoint(new PhysicsPoint(x, y, 6, 4));
  const rim = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    rim.push(world.addPoint(new PhysicsPoint(x + Math.cos(a) * radius, y + Math.sin(a) * radius, 5, 1.2)));
  }
  const links = [];
  for (let i = 0; i < n; i++) {
    links.push(link(world, rim[i], rim[(i + 1) % n], 'spoke', 0.45, 1));
    links.push(link(world, hub, rim[i], 'spoke', 0.45, 1));
  }
  const part = new BuiltPart('wheel', 'rubber', [hub, ...rim], links);
  part.joints = []; // wheels roll free; only a cart's axle links to a hub
  part.radius = radius;
  return part;
}

// A rope: a sagging chain of light points, pinned at the drag start.
export function spawnRope(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(4, Math.min(14, Math.round(len / 16)));
  const points = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = world.addPoint(new PhysicsPoint(
      x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * 6, 3.5, 0.7, i === 0,
    ));
    points.push(p);
  }
  const links = [];
  for (let i = 0; i < n; i++) links.push(link(world, points[i], points[i + 1], 'rope', 0.6, 0.9));
  const part = new BuiltPart('rope', 'rope', points, links);
  part.joints = [points[0], points[points.length - 1]]; // only the ends tie on
  return part;
}

// A cart: a timber chassis on two wheels, with a little motor. Drive it with
// the Send Cart button or the arrow keys.
export function spawnCart(world, x, y) {
  const chassisA = world.addPoint(new PhysicsPoint(x - 34, y - 6, 6, 3));
  const chassisB = world.addPoint(new PhysicsPoint(x + 34, y - 6, 6, 3));
  const chassisC = world.addPoint(new PhysicsPoint(x + 26, y - 26, 6, 3));
  const chassisD = world.addPoint(new PhysicsPoint(x - 26, y - 26, 6, 3));
  const wheelL = spawnWheel(world, x - 24, y + 12, 18);
  const wheelR = spawnWheel(world, x + 24, y + 12, 18);
  const hubL = wheelL.points[0], hubR = wheelR.points[0];
  const links = [
    link(world, chassisA, chassisB, 'plank', 0.30, 1),
    link(world, chassisB, chassisC, 'plank', 0.30, 1),
    link(world, chassisC, chassisD, 'plank', 0.30, 1),
    link(world, chassisD, chassisA, 'plank', 0.30, 1),
    link(world, chassisA, chassisC, 'plank', 0.30, 0.9),
    link(world, chassisB, chassisD, 'plank', 0.30, 0.9),
    link(world, chassisA, hubL, 'axle', Infinity, 1),
    link(world, chassisB, hubR, 'axle', Infinity, 1),
    link(world, chassisD, hubL, 'axle', Infinity, 1),
    link(world, chassisC, hubR, 'axle', Infinity, 1),
  ];
  const cart = new BuiltPart('cart', 'plank', [chassisA, chassisB, chassisC, chassisD], links);
  cart.joints = [chassisA, chassisB, chassisC, chassisD];
  cart.wheels = [wheelL, wheelR];
  cart.driving = false;
  cart.driveDirection = 1;
  return cart;
}

// A powder keg: sits still until its fuse burns down, then blows apart
// everything nearby. Its fuse is drawn by the renderer.
export function spawnBomb(world, x, y) {
  const p = world.addPoint(new PhysicsPoint(x, y, 15, 6));
  const part = new BuiltPart('bomb', 'bomb', [p], []);
  part.joints = [];
  part.fuse = 2.2; // seconds
  part.armed = true;
  return part;
}

// A wrecking ball: a heavy steel ball hung by a cable from a fixed crane
// point high above. Give it a push and watch a tower fall.
export function spawnWreckingBall(world, anchorX, anchorY, length = 260) {
  const anchor = world.addPoint(new PhysicsPoint(anchorX, anchorY, 4, 1, true));
  const ball = world.addPoint(new PhysicsPoint(anchorX + length * 0.7, anchorY + length * 0.7, 26, 26));
  const cable = link(world, anchor, ball, 'cable', Infinity, 1);
  const part = new BuiltPart('wreckingball', 'steel', [anchor, ball], [cable]);
  part.joints = [anchor];
  part.ball = ball;
  part.anchor = anchor;
  return part;
}

// Drive a cart: push its wheel hubs forward and spin the rims by nudging
// each rim point tangentially around its hub. The hub also gets a motor
// that holds a target road speed: a plain acceleration cannot beat the
// bump-by-bump resistance of a deck built from points, so the motor blends
// the hub's velocity toward its cruising speed each step instead.
export function driveCart(world, cart, direction, strength = 1) {
  const cruiseSpeed = 300; // px/s along the ground
  for (const wheel of cart.wheels || []) {
    const hub = wheel.points[0];
    hub.ax += 700 * direction * strength;
    // Motor cruise control: ease the hub's per-step velocity toward the
    // target so the cart keeps rolling over plank seams instead of
    // stalling on them.
    const want = (cruiseSpeed * direction * strength) / 60;
    const cur = hub.x - hub.px;
    hub.px = hub.x - (cur + (want - cur) * 0.25);
    for (let i = 1; i < wheel.points.length; i++) {
      const rim = wheel.points[i];
      const dx = rim.x - hub.x, dy = rim.y - hub.y;
      const d = Math.hypot(dx, dy) || 1;
      // Tangential nudge: rolling forward means the bottom of the wheel
      // moves backward relative to the hub.
      rim.ax += (-dy / d) * 320 * direction * strength;
      rim.ay += (dx / d) * 320 * direction * strength;
    }
  }
}
