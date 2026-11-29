// toolbar.js — the build toolbar and the mouse: tool choice, drag-to-place
// with a live ghost preview, erase, and the world controls (gravity, wind,
// play/pause, clear). Keyboard: 1-9 pick tools, Space pauses, C clears.
import { spawnBeam, spawnPlank, spawnBall, spawnWheel, spawnRope, spawnCart, spawnBomb, spawnWreckingBall } from './parts.js';

export const TOOLS = [
  { id: 'beam', label: '🪵 Beam', hint: 'Drag to lay a timber beam' },
  { id: 'plank', label: '▬ Plank', hint: 'Drag to lay a stiff plank' },
  { id: 'ball', label: '● Ball', hint: 'Click to drop a steel ball' },
  { id: 'wheel', label: '◎ Wheel', hint: 'Click to drop a rolling wheel' },
  { id: 'rope', label: '〰 Rope', hint: 'Drag to hang a rope (pinned at start)' },
  { id: 'cart', label: '🛒 Cart', hint: 'Click to place a motor cart' },
  { id: 'bomb', label: '💣 Keg', hint: 'Click to place a powder keg (2.2 s fuse)' },
  { id: 'wreckingball', label: '🏗️ Wrecker', hint: 'Click to hang a wrecking ball' },
  { id: 'erase', label: '⌫ Erase', hint: 'Click a part to remove it' },
];

export class Toolbar {
  constructor(game, barEl) {
    this.game = game;
    this.barEl = barEl;
    this.tool = 'beam';
    this.dragStart = null;
    this.dragCurrent = null;
    this.buildBar();
    this.bindCanvas(game.canvas);
    this.bindKeys();
  }

  buildBar() {
    this.barEl.innerHTML = '';
    for (const t of TOOLS) {
      const btn = document.createElement('button');
      btn.className = 'tool-btn';
      btn.dataset.tool = t.id;
      btn.textContent = t.label;
      btn.title = t.hint;
      btn.addEventListener('click', () => {
        this.selectTool(t.id);
        this.game.sounds.ensure();
        this.game.sounds.click();
      });
      this.barEl.appendChild(btn);
    }
    this.refreshActive();
  }

  refreshActive() {
    for (const btn of this.barEl.querySelectorAll('.tool-btn')) {
      btn.classList.toggle('active', btn.dataset.tool === this.tool);
    }
    const tool = TOOLS.find((t) => t.id === this.tool);
    const hint = document.getElementById('tool-hint');
    if (hint && tool) hint.textContent = tool.hint;
  }

  selectTool(id) {
    this.tool = id;
    this.dragStart = null;
    this.game.renderer.ghost = null;
    this.refreshActive();
  }

  canvasPos(evt) {
    const rect = this.game.canvas.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  }

  bindCanvas(canvas) {
    canvas.addEventListener('pointerdown', (evt) => {
      this.game.sounds.ensure();
      const p = this.canvasPos(evt);
      if (this.tool === 'erase') {
        this.game.eraseAt(p.x, p.y);
        return;
      }
      this.dragStart = p;
      this.dragCurrent = p;
      canvas.setPointerCapture(evt.pointerId);
      // Click-to-place tools fire on pointerdown so a tap works.
      if (this.tool === 'ball' || this.tool === 'wheel' || this.tool === 'cart' || this.tool === 'bomb' || this.tool === 'wreckingball') {
        this.placeAt(p.x, p.y);
        this.dragStart = null;
      }
    });
    canvas.addEventListener('pointermove', (evt) => {
      if (!this.dragStart) return;
      this.dragCurrent = this.canvasPos(evt);
      const g = this.game.renderer.ghost;
      const kind = this.tool;
      if (kind === 'beam' || kind === 'plank' || kind === 'rope') {
        this.game.renderer.ghost = { kind, x1: this.dragStart.x, y1: this.dragStart.y, x2: this.dragCurrent.x, y2: this.dragCurrent.y };
      }
    });
    canvas.addEventListener('pointerup', (evt) => {
      if (!this.dragStart) return;
      const end = this.canvasPos(evt);
      const start = this.dragStart;
      this.dragStart = null;
      this.game.renderer.ghost = null;
      const len = Math.hypot(end.x - start.x, end.y - start.y);
      if (this.tool === 'beam' && len >= 24) this.game.addPart(spawnBeam(this.game.world, start.x, start.y, end.x, end.y));
      else if (this.tool === 'plank' && len >= 24) this.game.addPart(spawnPlank(this.game.world, start.x, start.y, end.x, end.y));
      else if (this.tool === 'rope' && len >= 24) this.game.addPart(spawnRope(this.game.world, start.x, start.y, end.x, end.y));
      else if (this.tool === 'beam' || this.tool === 'plank' || this.tool === 'rope') {
        // A too-short drag still drops something useful at the click point.
        this.placeAt(start.x, start.y);
      }
    });
  }

  placeAt(x, y) {
    const g = this.game;
    if (this.tool === 'ball') g.addPart(spawnBall(g.world, x, y, 16));
    else if (this.tool === 'wheel') g.addPart(spawnWheel(g.world, x, y, 22));
    else if (this.tool === 'cart') g.addPart(spawnCart(g.world, x, y));
    else if (this.tool === 'bomb') g.addPart(spawnBomb(g.world, x, y));
    else if (this.tool === 'wreckingball') g.addPart(spawnWreckingBall(g.world, x, Math.max(90, y - 260), 240));
    else if (this.tool === 'beam') g.addPart(spawnBeam(g.world, x - 40, y, x + 40, y));
    else if (this.tool === 'plank') g.addPart(spawnPlank(g.world, x - 45, y, x + 45, y));
    else if (this.tool === 'rope') g.addPart(spawnRope(g.world, x, y, x + 60, y + 40));
    g.sounds.click();
  }

  bindKeys() {
    window.addEventListener('keydown', (evt) => {
      if (evt.target && (evt.target.tagName === 'INPUT' || evt.target.tagName === 'SELECT')) return;
      const n = parseInt(evt.key, 10);
      if (n >= 1 && n <= TOOLS.length) this.selectTool(TOOLS[n - 1].id);
      else if (evt.key === ' ') { evt.preventDefault(); this.game.togglePause(); }
      else if (evt.key === 'c' || evt.key === 'C') this.game.clearParts();
      else if (evt.key === 'ArrowRight') this.game.nudgeCarts(1);
      else if (evt.key === 'ArrowLeft') this.game.nudgeCarts(-1);
    });
  }
}
