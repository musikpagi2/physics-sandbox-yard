// scenes.js — deterministic showcase scenes for screenshots and for the
// "Load demo" button. Each one builds a fixed scene from a seed, then the
// game pre-steps the physics so the shot catches it mid-action.
// ?shot=collapse | cart | bridge | tower   (&seed=... for the tiny jitter)
import { spawnBeam, spawnPlank, spawnBall, spawnWheel, spawnRope, spawnCart, spawnBomb, spawnWreckingBall } from './parts.js';
import { StaticSegment } from './physics.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A wobbly plank tower: staggered planks with a few loose beams on top.
export function buildTowerScene(game, rand) {
  const g = game.world.groundY;
  const cx = 450;
  let y = g;
  for (let floor = 0; floor < 6; floor++) {
    const w = 190 - floor * 14;
    const x1 = cx - w / 2 + (rand() - 0.5) * 10;
    const x2 = cx + w / 2 + (rand() - 0.5) * 10;
    game.addPart(spawnPlank(game.world, x1, y - 4, x2, y - 4));
    // Uprights at the ends of each floor.
    game.addPart(spawnBeam(game.world, x1 + 6, y - 4, x1 + 6, y - 52));
    game.addPart(spawnBeam(game.world, x2 - 6, y - 4, x2 - 6, y - 52));
    // A diagonal brace each floor, alternating direction, so the frame
    // shears far less: without it an unbraced tower topples on its own.
    if (floor % 2 === 0) game.addPart(spawnBeam(game.world, x1 + 6, y - 4, x2 - 6, y - 52));
    else game.addPart(spawnBeam(game.world, x2 - 6, y - 4, x1 + 6, y - 52));
    y -= 52;
    if (floor === 2) game.addPart(spawnBall(game.world, cx + 40, y - 30, 13));
    if (floor === 4) game.addPart(spawnBall(game.world, cx - 30, y - 28, 15));
  }
  game.addPart(spawnBeam(game.world, cx - 60, y - 4, cx + 60, y - 4));
  game.addPart(spawnBall(game.world, cx, y - 34, 14));
  return { preSteps: 55 };
}

// The wrecking ball swings into a tower mid-collapse.
export function buildCollapseScene(game, rand) {
  const built = buildTowerScene(game, rand);
  // Anchor close enough that the ball can actually reach the tower: the
  // ball's leftmost point on its arc must fall inside the tower's span.
  const wrecker = spawnWreckingBall(game.world, 700, 250, 320);
  game.addPart(wrecker);
  // Start the ball already swinging hard toward the tower.
  wrecker.ball.px = wrecker.ball.x + 34;
  wrecker.ball.py = wrecker.ball.y - 8;
  game.addPart(spawnBall(game.world, 640, game.world.groundY - 60, 18));
  game.addPart(spawnWheel(game.world, 700, game.world.groundY - 40, 20));
  return { preSteps: 85 }; // ball mid-swing into the tower, beams snapping
}

// A cart launches off a downhill ramp and flies through the air. The cart
// is staged mid-flight with a real velocity (the physics still runs it: it
// flies, lands and tumbles on its own), above the ramp it just left.
export function buildCartScene(game, rand) {
  const g = game.world;
  // Ramp: a steep descent that ends in an upward lip, so the cart picks up
  // speed and launches into the air instead of just rolling off.
  g.addSegment(new StaticSegment(120, g.groundY - 300, 360, g.groundY - 90));
  g.addSegment(new StaticSegment(360, g.groundY - 90, 470, g.groundY - 150));
  const cart = spawnCart(game.world, 500, g.groundY - 220);
  game.addPart(cart);
  cart.driving = true;
  cart.driveDirection = 1;
  // Launch velocity: 380 px/s right, 160 px/s up — the cart is already
  // airborne over the gap when the frame is taken.
  setPartVelocity(cart, 380, -160);
  // A landing table on the right: two planks held up by legs whose ends
  // snap onto the plank corners, so it stands instead of collapsing.
  const ty = g.groundY;
  game.addPart(spawnPlank(game.world, 760, ty - 4, 940, ty - 4));
  game.addPart(spawnBeam(game.world, 770, ty - 6, 770, ty - 54));
  game.addPart(spawnBeam(game.world, 930, ty - 6, 930, ty - 54));
  game.addPart(spawnPlank(game.world, 760, ty - 58, 940, ty - 58));
  game.addPart(spawnBall(game.world, 850, ty - 92, 15));
  void rand;
  return { preSteps: 35 };
}

// Give every point of a part the same velocity, verlet-style: the previous
// position trails the current one by velocity * one step.
export function setPartVelocity(part, vx, vy) {
  const dt = 1 / 60;
  const all = [...part.points];
  for (const w of part.wheels || []) all.push(...w.points);
  for (const p of all) {
    p.px = p.x - vx * dt;
    p.py = p.y - vy * dt;
  }
}

// A bridge across the gap with the cart crossing mid-span. The deck sits
// at the cliff anchors' height so its ends snap onto the anchor bolts.
export function buildBridgeScene(game, rand) {
  const gap = game.world.gap;
  const g = game.world.groundY;
  const deckY = g - 14;
  const x1 = gap.x1 - 10, x2 = gap.x2 + 10;
  // Deck of planks, trussed underneath with beams: each bay gets two
  // diagonals and a bottom chord, so the truss is a row of triangles, plus
  // two legs down to the pit floor so the deck cannot hammock. Ten short
  // bays, not six long ones: a cart wheel is 36 px across, and it wedges
  // between deck joints spaced wider than that.
  const n = 10;
  for (let i = 0; i < n; i++) {
    const ax = x1 + ((x2 - x1) * i) / n;
    const bx = x1 + ((x2 - x1) * (i + 1)) / n;
    game.addPart(spawnPlank(game.world, ax, deckY, bx, deckY));
  }
  for (let i = 0; i < n; i++) {
    const ax = x1 + ((x2 - x1) * i) / n;
    const bx = x1 + ((x2 - x1) * (i + 1)) / n;
    game.addPart(spawnBeam(game.world, ax, deckY, bx, g + 26));
    game.addPart(spawnBeam(game.world, bx, deckY, ax, g + 26));
    game.addPart(spawnBeam(game.world, ax, g + 26, bx, g + 26));
  }
  const legX1 = x1 + (x2 - x1) / 3, legX2 = x1 + ((x2 - x1) * 2) / 3;
  game.addPart(spawnBeam(game.world, legX1, deckY, legX1, 792));
  game.addPart(spawnBeam(game.world, legX2, deckY, legX2, 792));
  // A foot beam plus an X brace between the legs, so the legs cannot splay
  // and the deck stays flat under the cart instead of sagging into a dip.
  game.addPart(spawnBeam(game.world, legX1, 792, legX2, 792));
  game.addPart(spawnBeam(game.world, legX1, deckY, legX2, 792));
  game.addPart(spawnBeam(game.world, legX2, deckY, legX1, 792));
  // Rope handrails on posts at the cliff edges, high enough that the cart
  // (top at deckY-80) drives under them instead of into them.
  game.addPart(spawnBeam(game.world, x1 + 5, deckY, x1 + 5, deckY - 120));
  game.addPart(spawnBeam(game.world, x2 - 5, deckY, x2 - 5, deckY - 120));
  game.addPart(spawnRope(game.world, x1 + 5, deckY - 118, (x1 + x2) / 2, deckY - 92));
  game.addPart(spawnRope(game.world, (x1 + x2) / 2, deckY - 92, x2 - 5, deckY - 118));
  const cart = spawnCart(game.world, (x1 + x2) / 2 - 10, deckY - 54);
  game.addPart(cart);
  cart.driving = true;
  cart.driveDirection = 1;
  void rand;
  return { preSteps: 35 }; // cart mid-span on the bridge, truss holding
}

export const SCENES = {
  collapse: buildCollapseScene,
  cart: buildCartScene,
  bridge: buildBridgeScene,
  tower: buildTowerScene,
};

export function buildShotScene(game, shot, seed) {
  const rand = mulberry32(seed || 1);
  const builder = SCENES[shot] || buildCollapseScene;
  return builder(game, rand);
}
