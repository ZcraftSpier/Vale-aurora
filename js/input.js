// Entrada: toque (arrastar, pinça, tocar), mouse (arrastar, roda) e teclado.
import { TILE } from './config.js';
import { POWERS } from './powers.js';

export class Input {
  constructor(app) {
    this.app = app;
    this.cv = app.renderer.cv;
    this.pts = new Map();
    this.drag = null;
    this.pinch = null;
    this.lastApply = null;
    this.keys = new Set();
    const cv = this.cv;
    cv.addEventListener('pointerdown', e => this.down(e));
    cv.addEventListener('pointermove', e => this.move(e));
    cv.addEventListener('pointerup', e => this.up(e));
    cv.addEventListener('pointercancel', e => this.up(e, true));
    cv.addEventListener('wheel', e => { e.preventDefault(); const f = Math.exp(-e.deltaY * 0.0015); if (this.globe) this.app.globeUI.zoom(f); else this.zoomAt(e.clientX, e.clientY, f); }, { passive: false });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => this.key(e, true));
    window.addEventListener('keyup', e => this.key(e, false));
    document.addEventListener('gesturestart', e => e.preventDefault());
  }
  get r() { return this.app.renderer; }
  get globe() { return this.app.mode === 'globe'; }
  get ui() { return this.app.ui; }

  zoomAt(sx, sy, f) {
    const r = this.r, c = r.cam;
    const before = r.screenToWorld(sx, sy);
    c.z *= f;
    r.clampCam();
    const after = r.screenToWorld(sx, sy);
    c.x += before.x - after.x; c.y += before.y - after.y;
    r.clampCam();
    this.app.minimapDirty = true;
  }

  down(e) {
    this.app.game.sfx.unlock();
    this.cv.setPointerCapture(e.pointerId);
    this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
    if (this.pts.size === 2) {
      const [a, b] = [...this.pts.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      this.drag = null;
      this.r.brush = null;
      return;
    }
    if (this.pts.size === 1) {
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, painting: false };
      const p = this.ui.power;
      if (p.brush && !this.globe) { this.drag.painting = true; this.applyAt(e.clientX, e.clientY, true); }
    }
  }
  move(e) {
    const p = this.pts.get(e.pointerId);
    // mostrar pincel com mouse
    if (!p) {
      if (e.pointerType === 'mouse' && this.ui.power.brush) { const w = this.r.screenToWorld(e.clientX, e.clientY); this.r.brush = { x: w.x, y: w.y, r: this.ui.power.r || 1 }; }
      return;
    }
    p.x = e.clientX; p.y = e.clientY;
    if (this.pts.size === 2 && this.pinch) {
      const [a, b] = [...this.pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (this.globe) { if (this.pinch.d > 10) this.app.globeUI.zoom(d / this.pinch.d); this.app.globeUI.drag(mx - this.pinch.mx, my - this.pinch.my); this.pinch.d = d; this.pinch.mx = mx; this.pinch.my = my; return; }
      const c = this.r.cam;
      c.x -= (mx - this.pinch.mx) * this.r.dpr / c.z;
      c.y -= (my - this.pinch.my) * this.r.dpr / c.z;
      if (this.pinch.d > 10) this.zoomAt(mx, my, d / this.pinch.d);
      this.pinch.d = d; this.pinch.mx = mx; this.pinch.my = my;
      this.ui.follow = null;
      this.app.minimapDirty = true;
      return;
    }
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
    this.drag.moved += Math.abs(dx) + Math.abs(dy);
    this.drag.x = e.clientX; this.drag.y = e.clientY;
    if (this.drag.painting) { this.applyAt(e.clientX, e.clientY, false); return; }
    if (this.drag.moved > 6 && this.globe) { this.app.globeUI.drag(dx, dy); return; }
    if (this.drag.moved > 6) {
      const c = this.r.cam;
      c.x -= dx * this.r.dpr / c.z; c.y -= dy * this.r.dpr / c.z;
      this.r.clampCam();
      this.ui.follow = null;
      this.app.minimapDirty = true;
    }
  }
  up(e, cancel = false) {
    const p = this.pts.get(e.pointerId);
    this.pts.delete(e.pointerId);
    if (this.pts.size < 2) this.pinch = null;
    if (!p) return;
    if (this.pts.size === 0 && this.drag && !cancel) {
      const tap = this.drag.moved < 10 && performance.now() - p.t < 450;
      if (tap && !this.drag.painting) this.tap(e.clientX, e.clientY);
    }
    if (this.pts.size === 0) { this.drag = null; if (e.pointerType !== 'mouse') this.r.brush = null; this.lastApply = null; }
  }

  applyAt(sx, sy, first) {
    const p = this.ui.power;
    const w = this.r.screenToWorld(sx, sy);
    this.r.brush = { x: w.x, y: w.y, r: p.r || 1 };
    const tx = (w.x / TILE) | 0, ty = (w.y / TILE) | 0;
    const key = tx + ',' + ty;
    const now = performance.now();
    if (!first && this.lastApply && (this.lastApply.key === key || now - this.lastApply.t < 90)) return;
    this.lastApply = { key, t: now };
    if (!this.app.game.world.inb(tx, ty)) return;
    p.apply(this.app.game, w.x, w.y);
  }

  tap(sx, sy) {
    if (this.globe) { this.app.globeUI.tap(sx, sy); return; }
    const g = this.app.game, ui = this.ui;
    const cp = this.r.chosenPtr;
    if (cp && Math.hypot(cp.x - sx, cp.y - sy) < 30) { ui.goToChosen(); return; }
    const w = this.r.screenToWorld(sx, sy);
    const p = ui.power;
    if (p.id !== 'inspect') {
      if (!g.world.inb((w.x / TILE) | 0, (w.y / TILE) | 0)) return;
      const ok = p.apply(g, w.x, w.y);
      if (ok !== false) g.sfx.play(p.id === 'lightning' ? 'thunder' : p.id === 'meteor' ? 'boom' : 'spawn');
      if (p.once && ok !== false) ui.selectPower(ui.power); // mantém ativo para repetir
      return;
    }
    // inspecionar: unidade mais próxima do toque (considerando a altura do sprite)
    let best = null, bd = Infinity;
    const r = 14 / Math.min(1, this.r.cam.z / this.r.dpr) ;
    for (const u of g.queryUnits(w.x, w.y + 12, Math.max(24, r + 12))) {
      if (u.inside) continue;
      const cy = u.y - (u.isPerson ? 12 : 6) - (u.fly ? 26 : 0);
      const d = (u.x - w.x) ** 2 + (cy - w.y) ** 2;
      if (d < bd) { bd = d; best = u; }
    }
    // também mortos
    if (best && bd < (Math.max(16, r)) ** 2) { ui.selectUnit(best); g.sfx.play('click'); return; }
    const tx = (w.x / TILE) | 0, ty = (w.y / TILE) | 0;
    const world = g.world;
    if (!world.inb(tx, ty)) return;
    // construção (incluindo telhado acima da pegada)
    for (let dy = 0; dy <= 1; dy++) {
      if (!world.inb(tx, ty + dy)) continue;
      const bid = world.bld[world.idx(tx, ty + dy)];
      if (bid >= 0) {
        const b = g.buildings.get(bid);
        if (b && !b.def.field || (b && dy === 0)) {
          this.r.selected = null; this.r.selectedBuilding = b;
          ui.openPanel('building', b); g.sfx.play('click'); return;
        }
      }
    }
    this.r.selected = null; this.r.selectedBuilding = null;
    ui.openPanel('tile', { x: tx, y: ty });
  }

  key(e, down) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const k = e.key.toLowerCase();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (!down) return;
    if (k === ' ') { e.preventDefault(); this.ui.setSpeed(this.app.speed === 0 ? (this.app.prevSpeed || 1) : (this.app.prevSpeed = this.app.speed, 0)); }
    const sp = { '1': 1, '2': 2, '3': 5, '4': 10, '5': 10 }[k];
    if (sp) this.ui.setSpeed(sp);
    if (this.globe) { if (k === '+' || k === '=') this.app.globeUI.zoom(1.2); if (k === '-') this.app.globeUI.zoom(0.83); return; }
    if (k === '+' || k === '=') this.zoomAt(innerWidth / 2, innerHeight / 2, 1.25);
    if (k === '-') this.zoomAt(innerWidth / 2, innerHeight / 2, 0.8);
    if (k === 'escape') { this.ui.selectPower(POWERS[0]); this.ui.closePanel(); this.ui.closeDrawer(); }
  }
  update(dt) {
    const c = this.r.cam, s = 0.6 * dt / c.z * this.r.dpr;
    let mx = 0, my = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) my -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) my += 1;
    if (mx || my) { c.x += mx * s; c.y += my * s; this.r.clampCam(); this.ui.follow = null; this.app.minimapDirty = true; }
  }
}
