// renderer.js — draws the whole yard on one canvas: sky, ground, every part
// with its material texture, and stress as a visible glow on strained links.
// Stress color: calm timber -> amber -> red as a link nears its snap point.
import { MATERIALS } from './parts.js';

export function stressColor(strainRatio) {
  // strainRatio 0..1, where 1 is about to snap.
  if (strainRatio < 0.25) return null;
  if (strainRatio < 0.55) return `rgba(255, 190, 40, ${0.25 + strainRatio * 0.5})`;
  return `rgba(255, 64, 32, ${0.35 + strainRatio * 0.55})`;
}

export class YardRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.showStress = true;
    this.ghost = null; // {kind, x1, y1, x2, y2} drag preview
    this.clouds = [
      { x: 120, y: 90, s: 1.1 }, { x: 520, y: 60, s: 0.8 },
      { x: 900, y: 110, s: 1.3 }, { x: 1150, y: 70, s: 0.7 },
    ];
  }

  resize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  drawSky(ctx, w, h, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#7ec3ee');
    sky.addColorStop(0.55, '#a8d8f5');
    sky.addColorStop(1, '#f6e3b8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // Sun with a soft halo.
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(w - 130, 84, 34, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.18;
    ctx.beginPath(); ctx.arc(w - 130, 84, 62, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of this.clouds) {
      const cx = ((c.x + time * 6) % (w + 240)) - 120;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 58 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34 * c.s, c.y + 6, 40 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 36 * c.s, c.y + 8, 36 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#8fbf7f';
    ctx.beginPath();
    ctx.moveTo(0, h - 180);
    ctx.quadraticCurveTo(w * 0.25, h - 260, w * 0.5, h - 190);
    ctx.quadraticCurveTo(w * 0.75, h - 250, w, h - 185);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#79ab6d';
    ctx.beginPath();
    ctx.moveTo(0, h - 130);
    ctx.quadraticCurveTo(w * 0.3, h - 190, w * 0.6, h - 135);
    ctx.quadraticCurveTo(w * 0.85, h - 175, w, h - 130);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  }

  drawGround(ctx, world, w, h) {
    // Dirt below the play floor, grass on top, and the cliff faces of the gap.
    const gy = world.groundY;
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(0, gy, w, h - gy);
    ctx.fillStyle = '#5a3d22';
    for (let x = 0; x < w; x += 46) {
      ctx.fillRect(x + 12, gy + 26 + ((x * 7) % 40), 22, 7);
    }
    ctx.fillStyle = '#5da24a';
    ctx.fillRect(0, gy - 6, w, 12);
    ctx.fillStyle = '#4c8a3d';
    ctx.fillRect(0, gy + 4, w, 4);
    // Grass tufts.
    ctx.strokeStyle = '#3f7a33';
    ctx.lineWidth = 2;
    for (let x = 14; x < w; x += 34) {
      const sway = Math.sin(x * 0.4) * 2;
      ctx.beginPath();
      ctx.moveTo(x, gy - 5);
      ctx.lineTo(x + sway, gy - 16);
      ctx.moveTo(x + 6, gy - 5);
      ctx.lineTo(x + 6 - sway, gy - 14);
      ctx.stroke();
    }
    // The gap: dark pit walls where the bridge challenge lives.
    if (world.gap) {
      const { x1, x2 } = world.gap;
      ctx.fillStyle = '#241708';
      ctx.fillRect(x1, gy, x2 - x1, h - gy);
      ctx.fillStyle = '#3a2a16';
      ctx.fillRect(x1, gy, 10, h - gy);
      ctx.fillRect(x2 - 10, gy, 10, h - gy);
      ctx.fillStyle = 'rgba(255,210,62,0.9)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▼ THE GAP ▼', (x1 + x2) / 2, gy + 34);
    }
  }

  drawLink(ctx, l, time) {
    if (l.broken) return;
    const mat = MATERIALS[l.kind === 'rope' || l.kind === 'cable' ? 'rope' : 'wood'];
    const a = l.a, b = l.b;
    const width = l.kind === 'beam' ? 13 : l.kind === 'plank' ? 11 : l.kind === 'rope' || l.kind === 'cable' ? 3 : l.kind === 'axle' ? 5 : 4;
    ctx.save();
    ctx.lineCap = 'round';
    // Timber body with a darker edge and a light grain line.
    if (l.kind === 'beam' || l.kind === 'plank' || l.kind === 'axle') {
      ctx.strokeStyle = mat.dark;
      ctx.lineWidth = width + 2;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = mat.color;
      ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = mat.light;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.moveTo(a.x, a.y - width * 0.22); ctx.lineTo(b.x, b.y - width * 0.22); ctx.stroke();
      ctx.globalAlpha = 1;
      // Bolts at both ends.
      ctx.fillStyle = mat.dark;
      ctx.beginPath(); ctx.arc(a.x, a.y, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(b.x, b.y, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = mat.light;
      ctx.beginPath(); ctx.arc(a.x - 1, a.y - 1, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(b.x - 1, b.y - 1, 1.4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = l.kind === 'cable' ? '#4a4f57' : mat.color;
      ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // Stress glow: the hotter the link, the brighter the warning halo.
    if (this.showStress && l.breakStrain !== Infinity) {
      const ratio = Math.min(1, Math.abs(l.strain) / l.breakStrain);
      const glow = stressColor(ratio);
      if (glow) {
        ctx.strokeStyle = glow;
        ctx.lineWidth = width + 6;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (ratio > 0.8) {
          ctx.fillStyle = `rgba(255,60,30,${0.5 + 0.4 * Math.sin(time * 14)})`;
          ctx.font = 'bold 15px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('!', (a.x + b.x) / 2, (a.y + b.y) / 2 - 12);
        }
      }
    }
    ctx.restore();
  }

  drawBall(ctx, p, material, label) {
    const mat = MATERIALS[material] || MATERIALS.steel;
    const g = ctx.createRadialGradient(p.x - p.radius * 0.35, p.y - p.radius * 0.4, p.radius * 0.15, p.x, p.y, p.radius);
    g.addColorStop(0, mat.light);
    g.addColorStop(0.55, mat.color);
    g.addColorStop(1, mat.dark);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius - 1, 0, Math.PI * 2); ctx.stroke();
    if (label) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = `bold ${Math.max(10, p.radius * 0.7)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, p.x, p.y + 1);
      ctx.textBaseline = 'alphabetic';
    }
  }

  drawWheel(ctx, part) {
    const hub = part.points[0];
    const rim = part.points.slice(1);
    const R = part.radius || 22;
    // Tyre ring.
    ctx.fillStyle = '#23262b';
    ctx.beginPath(); ctx.arc(hub.x, hub.y, R, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3f46';
    ctx.beginPath(); ctx.arc(hub.x, hub.y, R * 0.78, 0, Math.PI * 2); ctx.fill();
    // Spokes.
    ctx.strokeStyle = '#c3cedb';
    ctx.lineWidth = 2.5;
    for (const r of rim) {
      ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.lineTo(r.x, r.y); ctx.stroke();
    }
    // Hub cap.
    ctx.fillStyle = '#8d99a8';
    ctx.beginPath(); ctx.arc(hub.x, hub.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d6875';
    ctx.beginPath(); ctx.arc(hub.x, hub.y, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  drawBomb(ctx, part, time) {
    const p = part.points[0];
    this.drawBall(ctx, p, 'bomb');
    // Sparking fuse.
    const fuse = Math.max(0, part.fuse || 0);
    const fx = p.x + 8, fy = p.y - p.radius - 2;
    ctx.strokeStyle = '#d8c08a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x + 2, p.y - p.radius + 3);
    ctx.quadraticCurveTo(p.x + 12, p.y - p.radius - 8, fx, fy);
    ctx.stroke();
    const sparkR = 3 + Math.sin(time * 30) * 1.5;
    ctx.fillStyle = fuse < 0.7 ? '#ff5b2e' : '#ffd23e';
    ctx.beginPath(); ctx.arc(fx, fy, sparkR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fuse.toFixed(1), p.x, p.y - p.radius - 12);
  }

  drawWreckingBall(ctx, part) {
    const ball = part.ball;
    const anchor = part.anchor;
    // Crane mast and jib.
    ctx.strokeStyle = '#e8a13a';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(anchor.x, anchor.y - 150); ctx.lineTo(anchor.x, anchor.y + 6); ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(anchor.x - 70, anchor.y - 150); ctx.lineTo(anchor.x + 90, anchor.y - 150); ctx.stroke();
    ctx.fillStyle = '#c77f1d';
    ctx.fillRect(anchor.x - 12, anchor.y - 162, 24, 24);
    // Cable + ball.
    ctx.strokeStyle = '#4a4f57';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(anchor.x, anchor.y); ctx.lineTo(ball.x, ball.y); ctx.stroke();
    this.drawBall(ctx, ball, 'steel', '💥');
  }

  drawCart(ctx, part) {
    for (const w of part.wheels || []) this.drawWheel(ctx, w);
    const [a, b, c, d] = part.points;
    ctx.fillStyle = '#c98f4a';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7d5527';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.stroke();
    // Little flag on the cart.
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x, c.y - 22); ctx.stroke();
    ctx.fillStyle = '#ff5b2e';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 22); ctx.lineTo(c.x + 16, c.y - 17); ctx.lineTo(c.x, c.y - 12);
    ctx.closePath(); ctx.fill();
  }

  drawGhost(ctx) {
    const g = this.ghost;
    if (!g) return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = '#1c6dd9';
    ctx.lineWidth = 4;
    if (g.kind === 'beam' || g.kind === 'plank' || g.kind === 'rope') {
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#1c6dd9';
      ctx.beginPath(); ctx.arc(g.x1, g.y1, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(g.x2, g.y2, 5, 0, Math.PI * 2); ctx.fill();
      const len = Math.hypot(g.x2 - g.x1, g.y2 - g.y1);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(len)} px`, (g.x1 + g.x2) / 2, (g.y1 + g.y2) / 2 - 12);
    } else {
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(g.x2, g.y2, g.radius || 16, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  draw(world, parts, effects, time, paused) {
    const ctx = this.ctx;
    const w = this.canvas.width, h = this.canvas.height;
    ctx.save();
    ctx.translate(effects.shakeX, effects.shakeY);
    this.drawSky(ctx, w, h, time);
    this.drawGround(ctx, world, w, h);
    // Cliff anchor bolts: small steel plates the bridge snaps onto.
    if (world.gap) {
      for (const ax of [world.gap.x1, world.gap.x2]) {
        ctx.fillStyle = '#3f454e';
        ctx.fillRect(ax - 8, world.groundY - 20, 16, 7);
        ctx.fillStyle = '#c3cedb';
        ctx.beginPath(); ctx.arc(ax, world.groundY - 14, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Static segments: ramps and ledges.
    for (const s of world.segments) {
      if (s.y1 === world.groundY && s.y2 === world.groundY) continue;
      ctx.strokeStyle = '#8a5f2c';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
      ctx.strokeStyle = '#c98f4a';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    }
    // Links first (under the joints), then part bodies.
    for (const part of parts) {
      for (const l of part.links) this.drawLink(ctx, l, time);
    }
    for (const part of parts) {
      if (part.kind === 'ball') this.drawBall(ctx, part.points[0], part.material);
      else if (part.kind === 'wheel') this.drawWheel(ctx, part);
      else if (part.kind === 'bomb') this.drawBomb(ctx, part, time);
      else if (part.kind === 'wreckingball') this.drawWreckingBall(ctx, part);
      else if (part.kind === 'cart') this.drawCart(ctx, part);
    }
    this.drawGhost(ctx);
    effects.draw(ctx);
    ctx.restore();
    if (paused) {
      ctx.fillStyle = 'rgba(10, 20, 40, 0.35)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('❚❚ PAUSED — press Space to resume', w / 2, h / 2);
    }
  }
}
