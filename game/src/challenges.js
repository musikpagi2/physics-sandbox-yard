// challenges.js — goals beyond free play. Each challenge watches the world
// and awards points when the player actually achieves something.
export const CHALLENGE_LIST = [
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    goal: 'Build a bridge across the gap, then send the cart over it. +150 pts for the crossing, +50 if nothing breaks.',
    target: 'cart-crosses-gap',
  },
  {
    id: 'tower',
    name: 'Tallest Tower',
    goal: 'Stack timber as high as you can. Every 100 px of height held for 3 seconds scores +25 pts. Beware the wind.',
    target: 'tower-height',
  },
  {
    id: 'demolition',
    name: 'Demolition Day',
    goal: 'The wrecking ball is yours: swing it and smash the tower. Every beam you snap scores +10 pts.',
    target: 'break-beams',
  },
  {
    id: 'freeplay',
    name: 'Free Play',
    goal: 'No goal, no timer — just build, break and rebuild. Score still counts every snap and crossing.',
    target: 'free',
  },
];

export class ChallengeManager {
  constructor(game) {
    this.game = game;
    this.current = CHALLENGE_LIST[0];
    this.score = 0;
    this.bestTowerHeight = 0;
    this.towerHoldTime = 0;
    this.cartCrossed = false;
    this.brokenCount = 0;
    this.message = '';
    this.messageUntil = 0;
    this._lastTowerAward = 0;
  }

  setChallenge(id) {
    const found = CHALLENGE_LIST.find((c) => c.id === id);
    if (!found) return;
    this.current = found;
    this.cartCrossed = false;
    this.towerHoldTime = 0;
    this._lastTowerAward = 0;
    this.announce(`${found.name} — ${found.goal}`);
    this.game.resetForChallenge(id);
  }

  announce(text) {
    this.message = text;
    this.messageUntil = performance.now() + 4200;
  }

  addScore(points, x, y, label) {
    this.score += points;
    if (x !== undefined) this.game.effects.popup(x, y, `+${points} ${label || ''}`.trim());
  }

  onLinkBroken(link) {
    this.brokenCount++;
    if (this.current.id === 'demolition' || this.current.id === 'freeplay') {
      this.addScore(10, (link.a.x + link.b.x) / 2, (link.a.y + link.b.y) / 2, 'SNAP!');
    }
  }

  onCartCrossed(cartX, gapX2) {
    if (this.cartCrossed) return;
    this.cartCrossed = true;
    const intact = this.game.parts.filter((p) => p.kind === 'beam' || p.kind === 'plank')
      .every((p) => !p.isBroken());
    this.addScore(150, cartX, 300, 'CROSSED!');
    if (intact) this.addScore(50, cartX, 260, 'NO BREAKS!');
    this.game.sounds.chime();
    this.announce('The cart crossed the gap! Brilliant building.');
  }

  // Called every frame: tower height scoring + cart crossing detection.
  update(dt, now) {
    const g = this.game;
    if (this.current.id === 'tower' || this.current.id === 'freeplay') {
      let top = g.world.groundY;
      for (const part of g.parts) {
        if (part.kind === 'beam' || part.kind === 'plank') top = Math.min(top, part.topY());
      }
      const height = Math.max(0, g.world.groundY - top);
      if (height > this.bestTowerHeight) this.bestTowerHeight = height;
      if (height >= 100) {
        this.towerHoldTime += dt;
        if (this.towerHoldTime - this._lastTowerAward >= 3) {
          this._lastTowerAward = this.towerHoldTime;
          const award = Math.round(height / 100) * 25;
          this.addScore(award, g.world.width / 2, top - 10, `${Math.round(height)}px TOWER`);
        }
      } else {
        this.towerHoldTime = 0;
        this._lastTowerAward = 0;
      }
    }
    // Cart crossing: any cart whose center passes the far edge of the gap.
    if (g.world.gap) {
      for (const part of g.parts) {
        if (part.kind !== 'cart') continue;
        if (part.centerX() > g.world.gap.x2 + 20 && part.centerY() < g.world.groundY - 10) {
          this.onCartCrossed(part.centerX(), g.world.gap.x2);
        }
      }
    }
  }

  statusLine() {
    const lines = {
      bridge: this.cartCrossed ? 'Crossed! Build it stronger, or try a heavier cart.' : 'Bridge the gap, then press Send Cart.',
      tower: `Best tower: ${Math.round(this.bestTowerHeight)} px — hold 100+ px for 3 s to score.`,
      demolition: `${this.brokenCount} beams snapped. Keep swinging!`,
      freeplay: `${this.brokenCount} beams snapped · score ${this.score}`,
    };
    return lines[this.current.id] || '';
  }
}
