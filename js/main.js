// Inicialização e loop principal.
import { Game, clearTimers } from './game.js';
import { Renderer } from './render.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { preload, preloadList } from './sprites.js';
import { saveGame, loadGame, saveMeta } from './save.js';
import { coolLava } from './powers.js';
import { TILE, TICKS_PER_SEC } from './config.js';

const $ = s => document.querySelector(s);

class App {
  constructor() {
    this.speed = 1;
    this.acc = 0;
    this.last = performance.now();
    this.minimapDirty = true;
    this.mmT = 0; this.hudT = 0; this.panelT = 0;
    this.lastSaveDay = 0;
    this.shake = 0;
    this.game = new Game();
    this.renderer = new Renderer($('#game'), this.game);
    this.ui = new UI(this);
    this.input = new Input(this);
    window.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.running) this.save(true); });
    window.addEventListener('pagehide', () => { if (this.running) this.save(true); });
    try { if (localStorage.getItem('va-sound') === '0') this.game.sfx.enabled = false; } catch (_) {}
  }

  async boot() {
    const list = preloadList();
    let done = 0;
    await Promise.all(list.map(p => preload([p]).then(() => { done++; $('#loadfill').style.width = (done / list.length * 100) + '%'; })));
    $('#loadbar').classList.add('hidden');
    this.ui.paintIcons();
    $('#start-buttons').classList.remove('hidden');
    const meta = saveMeta();
    if (meta) { $('#btn-continue').classList.remove('hidden'); $('#btn-continue').textContent = `Continuar (${meta.date})`; }
    $('#btn-continue').onclick = () => this.load();
    $('#btn-new').onclick = () => { $('#start-buttons').classList.add('hidden'); $('#newworld').classList.remove('hidden'); };
    $('#btn-create').onclick = () => {
      const [w, h] = $('#nw-size').value.split('x').map(Number);
      const seedTxt = $('#nw-seed').value.trim();
      const seed = seedTxt ? (parseInt(seedTxt, 10) || [...seedTxt].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)) : (Math.random() * 1e9) | 0;
      this.newGame({ w, h, seed, kingdoms: +$('#nw-kingdoms').value });
    };
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    requestAnimationFrame(t => this.frame(t));
  }

  showStart(newWorld = false) {
    this.running = false;
    $('#start').classList.remove('hidden');
    $('#start-buttons').classList.toggle('hidden', newWorld);
    $('#newworld').classList.toggle('hidden', !newWorld);
  }

  attach(g) {
    this.game = g;
    this.renderer.setGame(g);
    this.ui.attachGame(g);
    try { if (localStorage.getItem('va-sound') === '0') g.sfx.enabled = false; } catch (_) {}
    g.on('sound', ({ name, x, y }) => {
      if (x === undefined) { g.sfx.play(name); return; }
      const c = this.renderer.cam;
      const d = Math.hypot(x - c.x, y - c.y) * c.z / this.renderer.dpr;
      const vis = Math.max(innerWidth, innerHeight) * 0.7;
      if (d < vis && c.z > 0.8) g.sfx.play(name, Math.max(0.1, 1 - d / vis));
    });
    g.on('shake', a => { this.shake = a; });
    g.on('season', () => { this.minimapDirty = true; });
    this.renderer.resize();
    this.ui.closePanel();
    this.ui.updateHud();
    this.running = true;
    this.minimapDirty = true;
    $('#start').classList.add('hidden');
  }

  newGame(opts) {
    clearTimers();
    const g = new Game();
    $('#btn-create').textContent = 'Gerando...';
    setTimeout(() => {
      g.newWorld(opts);
      this.attach(g);
      // câmera no primeiro reino
      const k = [...g.kingdoms.values()][0];
      const c = this.renderer.cam;
      if (k) { c.x = k.capital.x * TILE; c.y = k.capital.y * TILE; c.z = 1.6 * this.renderer.dpr; }
      else { c.x = g.world.w * TILE / 2; c.y = g.world.h * TILE / 2; c.z = 1 * this.renderer.dpr; }
      this.renderer.clampCam();
      $('#btn-create').textContent = 'Criar mundo';
      this.lastSaveDay = 0;
      this.ui.setSpeed(1);
      if (!localStorage.getItem('va-helped')) { try { localStorage.setItem('va-helped', '1'); } catch (_) {} this.ui.openHelp(); }
    }, 30);
  }

  async save(silent = false) {
    try { await saveGame(this.game); if (!silent) this.ui.toast('Mundo salvo'); }
    catch (e) { console.error(e); if (!silent) this.ui.toast('Não foi possível salvar: ' + e.message); }
  }
  async load() {
    try {
      const g = await loadGame();
      if (!g) { this.ui.toast('Nenhum save encontrado'); return; }
      this.attach(g);
      const k = [...g.kingdoms.values()].find(k => !k.dead && k.capital);
      const c = this.renderer.cam;
      if (k) { c.x = k.capital.x * TILE; c.y = k.capital.y * TILE; } else { c.x = g.world.w * TILE / 2; c.y = g.world.h * TILE / 2; }
      c.z = 2 * this.renderer.dpr;
      this.renderer.clampCam();
      this.lastSaveDay = g.day;
      this.ui.toast('Mundo carregado');
    } catch (e) { console.error(e); this.ui.toast('Save corrompido: ' + e.message); }
  }

  focus(x, y) {
    const c = this.renderer.cam;
    this.focusAnim = { x, y, t: 0, sx: c.x, sy: c.y };
    if (c.z < 1.8 * this.renderer.dpr) this.focusAnim.z = 2.4 * this.renderer.dpr;
    this.focusAnim.sz = c.z;
    this.minimapDirty = true;
  }

  frame(t) {
    const dt = Math.min(100, t - this.last);
    this.last = t;
    if (this.running) {
      const g = this.game;
      // simulação com passo fixo
      this.acc += dt * this.speed;
      const stepMs = 1000 / TICKS_PER_SEC;
      let n = 0;
      const maxSteps = this.speed >= 10 ? 14 : 8;
      while (this.acc >= stepMs && n < maxSteps) { g.step(); this.acc -= stepMs; n++; if (g.tick % 100 === 0) coolLava(g); }
      if (n >= maxSteps) this.acc = 0;
      // autosave a cada 2 dias
      if (g.day - this.lastSaveDay >= 2) { this.lastSaveDay = g.day; this.save(true); }
      this.input.update(dt);
      // câmera
      const c = this.renderer.cam;
      if (this.focusAnim) {
        const f = this.focusAnim; f.t = Math.min(1, f.t + dt / 450);
        const e = 1 - (1 - f.t) ** 3;
        c.x = f.sx + (f.x - f.sx) * e; c.y = f.sy + (f.y - f.sy) * e;
        if (f.z) c.z = f.sz + (f.z - f.sz) * e;
        if (f.t >= 1) this.focusAnim = null;
        this.renderer.clampCam();
      } else if (this.ui.follow && !this.ui.follow.dead) {
        c.x += (this.ui.follow.x - c.x) * 0.15; c.y += (this.ui.follow.y - 10 - c.y) * 0.15;
        this.minimapDirty = true;
      }
      let sx = 0, sy = 0;
      if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake *= 0.9; if (this.shake < 0.5) this.shake = 0; c.x += sx; c.y += sy; }
      this.renderer.draw(dt);
      if (sx || sy) { c.x -= sx; c.y -= sy; }
      this.hudT += dt; this.panelT += dt; this.mmT += dt;
      if (this.hudT > 250) { this.hudT = 0; this.ui.updateHud(); }
      if (this.panelT > 600 && this.ui.view && this.ui.view.kind !== 'chronicle' && this.ui.view.kind !== 'tile') { this.panelT = 0; this.ui.render(); }
      if (!$('#minimap').classList.contains('hidden') && (this.mmT > 1500 || (this.minimapDirty && this.mmT > 120))) { this.mmT = 0; this.minimapDirty = false; this.renderer.drawMinimap($('#minimap')); }
    }
    requestAnimationFrame(tt => this.frame(tt));
  }
}

const app = new App();
window.app = app;
app.boot();
