// Inicialização, fluxo (planeta -> escolha do local -> colônia) e loop principal.
import { Game, clearTimers } from './game.js';
import { Renderer } from './render.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { saveGame, loadGame, saveMeta, saveSite, loadSite, deserializeLocal } from './save.js';
import { coolLava, POWERS } from './powers.js';
import { WorldSim } from './worldsim.js';
import { GlobeUI } from './globeui.js';
import { SCENARIOS, scenarioRaces, applyScenario, rollJoinRequest, seasonEvent } from './stories.js';
import { makeAlliance } from './legends.js';
import { TILE, TICKS_PER_SEC } from './config.js';
import { reseed, resetPlaces, clamp } from './util.js';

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
    this.mode = 'local';
    this.game = new Game();
    this.renderer = new Renderer($('#game'), this.game);
    this.ui = new UI(this);
    this.input = new Input(this);
    this.globeUI = null;
    window.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.running && this.game.world) this.save(true); });
    window.addEventListener('pagehide', () => { if (this.running && this.game.world) this.save(true); });
  }
  get ws() { return this.game.ws; }

  async boot() {
    $('#loadfill').style.width = '100%';
    if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]);
    $('#loadbar').classList.add('hidden');
    this.ui.paintIcons();
    $('#start-buttons').classList.remove('hidden');
    const meta = saveMeta();
    if (meta) { $('#btn-continue').classList.remove('hidden'); $('#btn-continue').textContent = `Continuar${meta.name ? ' — ' + meta.name : ''} (${meta.date})`; }
    $('#btn-continue').onclick = () => this.load();
    $('#btn-new').onclick = () => { $('#start-buttons').classList.add('hidden'); $('#newworld').classList.remove('hidden'); };
    $('#btn-create').onclick = () => {
      const [w, h] = $('#nw-size').value.split('x').map(Number);
      const seedTxt = $('#nw-seed').value.trim();
      const seed = seedTxt ? (parseInt(seedTxt, 10) || [...seedTxt].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)) >>> 0 : (Math.random() * 1e9) | 0;
      this.newPlanet({ w, h, seed, factions: +$('#nw-kingdoms').value });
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
      if (this.mode !== 'local') return;
      if (x === undefined) { g.sfx.play(name); return; }
      const c = this.renderer.cam;
      const d = Math.hypot(x - c.x, y - c.y) * c.z / this.renderer.dpr;
      const vis = Math.max(innerWidth, innerHeight) * 0.7;
      if (d < vis && c.z > 0.8) g.sfx.play(name, Math.max(0.1, 1 - d / vis));
    });
    g.on('shake', a => { this.shake = a; });
    g.on('season', () => {
      this.minimapDirty = true;
      if (!g.colonyKid) return;
      const card = seasonEvent(g, g.seasonIdx);
      if (card && this.mode === 'local' && $('#modal').classList.contains('hidden')) this.ui.openStory({ ...card, buttons: [{ label: 'Continuar', cls: 'primary' }] });
    });
    g.on('colonyFell', () => setTimeout(() => this.colonyFell(), 1500));
    g.on('combat', u => this.onCombat(u));
    g.on('hit', e => this.onHit(e));
    g.on('kill', e => this.onKill(e));
    g.on('joinreq', () => this.onJoinRequest());
    g.on('story', c => {
      if (this.mode !== 'local' || !$('#modal').classList.contains('hidden')) { this.ui.toast(c.title, 'royal'); return; }
      const btns = [{ label: 'Continuar', cls: 'primary' }];
      if (c.focus) btns.unshift({ label: 'Ver', fn: () => { const u = g.unitById(c.focus); if (u) { this.ui.selectUnit(u, true); this.ui.follow = u; } } });
      this.ui.openStory({ ...c, buttons: btns });
    });
    g.on('allyoffer', f => {
      const ws = g.ws;
      if (this.mode !== 'local' || !$('#modal').classList.contains('hidden')) return;
      const prev = this.speed; this.ui.setSpeed(0);
      const resume = () => { if (this.speed === 0) this.ui.setSpeed(prev || 1); };
      this.ui.openStory({ title: `Proposta de aliança`, kicker: 'Diplomacia', locked: true, html: `Um emissário de <b>${f.name}</b> traz uma carta selada: <i>"Nossos povos prosperam juntos. Que tal unirmos nossas espadas? Se um for atacado, o outro virá em socorro."</i><br><br>Aliados mandam reforços quando somos invadidos — mas podem nos arrastar para as guerras deles.`, buttons: [
        { label: 'Recusar', fn: () => { ws.addRel(f, ws.local, -8); g.log(`Recusamos a aliança com ${f.name}`, 'info'); resume(); } },
        { label: 'Aceitar aliança', cls: 'primary', fn: () => { makeAlliance(ws, f, ws.local); resume(); } },
      ] });
    });
    if (!this.globeUI) this.globeUI = new GlobeUI(this);
    this.renderer.resize();
    this.ui.closePanel();
    this.ui.updateHud();
    this.running = true;
    this.minimapDirty = true;
    $('#start').classList.add('hidden');
  }

  // 1) gera o planeta e pede para escolher onde nascer
  newPlanet(opts) {
    clearTimers();
    $('#btn-create').textContent = 'Gerando planeta...';
    setTimeout(() => {
      reseed(opts.seed ^ 0x9e3779b9);
      resetPlaces();
      const g = new Game();
      g.ws = new WorldSim(opts.seed);
      g.ws.g = g;
      this.planetOpts = opts;
      this.attach(g);
      this.globeUI.choose = { race: 'human' };
      // começa olhando um bom lugar
      const P = g.ws.planet;
      let start = 0; for (let i = 0; i < P.count; i++) if (P.biome[i] === 'temperate' || P.biome[i] === 'grassland') { start = i; break; }
      this.globeUI.focusTile(start); this.globeUI.sel = -1;
      this.setMode('globe');
      $('#btn-create').textContent = 'Criar mundo';
      this.ui.setSpeed(1);
    }, 30);
  }
  // 2) funda a civilização observada
  foundColony(tile, race, scenarioId = 'vila') {
    const g = this.game, ws = g.ws, o = this.planetOpts || { w: 120, h: 90, factions: 5 };
    const sc = SCENARIOS.find(s => s.id === scenarioId) || SCENARIOS[0];
    this.ui.closePanel();
    ws.factions.size === 0 && g.log('Um novo mundo desperta. Que a história comece!', 'kingdom');
    const k = g.newColony({ ws, tile, race, w: o.w, h: o.h, pop: sc.pop, races: scenarioRaces(sc, race) });
    const intro = applyScenario(g, k, sc);
    if ([...ws.factions.values()].filter(f => !f.local).length === 0) ws.populate(tile, o.factions ?? 5);
    this.globeUI.choose = null;
    this.renderer.setGame(g);
    this.renderer.resize();
    this.centerCamera(k);
    this.lastSaveDay = g.day;
    this.setMode('local');
    const help = !localStorage.getItem('va-helped');
    this.ui.openStory({ title: intro.title, kicker: 'Cenário • ' + sc.diff, html: intro.html, units: intro.units, buttons: [{ label: 'Começar', cls: 'primary', fn: () => { if (help) { try { localStorage.setItem('va-helped', '1'); } catch (_) {} this.ui.openHelp(); } } }] });
  }
  // alguém quer se juntar à colônia: pausa e pergunta ao jogador
  onJoinRequest() {
    if (this.mode !== 'local' || !$('#modal').classList.contains('hidden')) return;
    const req = rollJoinRequest(this.game);
    if (!req) return;
    const prev = this.speed; this.ui.setSpeed(0);
    const resume = () => { if (this.speed === 0) this.ui.setSpeed(prev || 1); };
    this.ui.openStory({ title: req.title, kicker: 'Pedido de entrada', html: req.text, units: req.us, locked: true, buttons: [
      { label: req.refuse, fn: () => { req.doRefuse(); resume(); } },
      { label: req.accept, cls: 'primary', fn: () => { req.doAccept(); resume(); } },
    ] });
  }
  centerCamera(k) {
    const c = this.renderer.cam, g = this.game;
    if (k && k.capital) { c.x = k.capital.x * TILE; c.y = k.capital.y * TILE; } else { c.x = g.world.w * TILE / 2; c.y = g.world.h * TILE / 2; }
    c.z = 1.6 * this.renderer.dpr;
    this.renderer.clampCam();
  }
  setMode(m) {
    if (m === 'local' && !this.game.world) return;
    this.mode = m;
    document.body.classList.toggle('globe-mode', m === 'globe');
    this.ui.closePanel(); this.ui.closeDrawer();
    if (m === 'globe') { this.ui.selectPower(POWERS[0]); if (this.ws.local && this.globeUI.sel < 0) this.globeUI.focusTile(this.ws.local.tile); this.globeUI.view.dirty = true; }
    this.ui.syncToolbar();
  }
  // câmera de combate: vai até o colono que entrou em luta e volta a velocidade para 1x
  get combatCam() { try { return localStorage.getItem('va-combatcam') !== '0'; } catch (_) { return true; } }
  onCombat(u) {
    if (!this.combatCam || !this.running || u.dead) return;
    const now = performance.now();
    const cur = this.combatFollow;
    if (cur && !cur.dead && cur.job?.type === 'fight') return;           // já acompanhando uma luta
    if (this.combatAt && now - this.combatAt < 8000) return;            // evita pular de luta em luta
    this.combatAt = now;
    const g = this.game;
    const foe = g.unitById(u.job?.target);
    const msg = `Combate! ${u.fullName} luta contra ${foe ? foe.fullName : 'um inimigo'}`;
    if (this.mode !== 'local') { this.ui.toast(msg, 'war', { pos: { x: u.x, y: u.y }, unitId: u.id }); return; }
    if (this.speed > 1) { this.speedBeforeCombat = this.speed; this.ui.setSpeed(1); } else if (!cur) this.speedBeforeCombat = 0;
    this.focusAnim = null;
    this.ui.follow = u; this.combatFollow = u; this.combatIdle = 0;
    this.setCinema(true);
    this.ui.toast(msg, 'war', { pos: { x: u.x, y: u.y }, unitId: u.id });
  }
  updateCombatCam(dt) {
    const u = this.combatFollow;
    if (!u) return;
    if (this.ui.follow !== u) { this.combatFollow = null; this.setCinema(false); return; } // o jogador mexeu na câmera
    if (u.dead || !u.job || u.job.type !== 'fight') this.combatIdle += dt; else this.combatIdle = 0;
    if (this.combatIdle > 2500) { this.ui.follow = null; this.combatFollow = null; this.setCinema(false); return; }
    // enquadra o colono e o adversário juntos
    const r = this.renderer, c = r.cam, g = this.game;
    const foe = u.job && u.job.type === 'fight' ? g.unitById(u.job.target) : null;
    let tx = u.x, ty = u.y - 14, span = 60;
    if (foe && !foe.dead && Math.hypot(foe.x - u.x, foe.y - u.y) < 9 * 32) { tx = (u.x + foe.x) / 2; ty = (u.y + foe.y) / 2 - 14; span = Math.max(60, Math.hypot(foe.x - u.x, foe.y - u.y) + 70); }
    const W = r.cv.width, H = r.cv.height;
    let tz = Math.min(W, H * 0.8) / span;
    tz = Math.max(2.2 * r.dpr, Math.min(3.6 * r.dpr, tz)) * (1 + 0.12 * (this.punch || 0));
    const k = Math.min(1, dt / 220);
    c.x += (tx - c.x) * k; c.y += (ty - c.y) * k; c.z += (tz - c.z) * k * 0.6;
    r.clampCam();
    this.punch = Math.max(0, (this.punch || 0) - dt / 400);
    this.minimapDirty = true;
  }
  setCinema(on) {
    document.body.classList.toggle('cinema', !!on);
    // fim do combate: volta à velocidade de antes (se o jogador não mudou nada durante a luta)
    if (!on && this.speedBeforeCombat) { if (this.speed === 1) this.ui.setSpeed(this.speedBeforeCombat); this.speedBeforeCombat = 0; }
  }
  inView(x, y) { const r = this.renderer, c = r.cam, W = r.cv.width / c.z / 2, H = r.cv.height / c.z / 2; return Math.abs(x - c.x) < W && Math.abs(y - c.y) < H; }
  onHit(e) {
    if (!this.combatFollow || this.mode !== 'local' || !this.inView(e.o.x, e.o.y)) return;
    if (e.crit) { this.hitstop = 95; this.shake = 7; this.punch = 0.6; this.renderer.flash = Math.max(this.renderer.flash, 0.18); }
    else if (e.blocked) { this.hitstop = 50; this.shake = 3; }
    else if (!e.evaded && e.dmg > 0) { this.hitstop = 32; this.shake = 2.2; }
  }
  onKill(e) {
    if (!this.combatFollow || this.mode !== 'local' || !e.u.isPerson && e.u.species !== 'dragon' || !this.inView(e.u.x, e.u.y)) return;
    if (!e.killer) return;
    this.slowmo = 1100; this.hitstop = 140; this.shake = 9; this.punch = 1;
    this.game.sfx.play('thud', 1);
  }
  showTile(tile) { this.setMode('globe'); this.globeUI.focusTile(tile); this.ui.openPanel('globe', tile); }

  // troca a civilização observada
  async observe(f) {
    const g = this.game, ws = g.ws;
    if (!f || f.dead || f.local || f.kind !== 'kingdom') return;
    this.ui.toast(`Viajando para ${f.name}...`);
    const old = ws.local;
    const k = g.kingdoms.get(g.colonyKid);
    if (old && !old.dead && g.world) {
      ws.syncLocal();
      if (k) old.stock = { ...k.stock };
      try { await saveSite(old.id, g); } catch (e) { console.error(e); }
    }
    // o que estava em trânsito no mapa vira viagem abstrata
    for (const gr of ws.groups) {
      if (gr.kind === 'out' && gr.left.length) ws.travel({ kind: 'expedition', mission: gr.mission, from: gr.fid, to: gr.target >= 0 ? gr.target : undefined, toTile: gr.target < 0 ? gr.targetTile : undefined, units: gr.left, goods: gr.goods });
      if (gr.kind === 'raid') { const rf = ws.factions.get(gr.fid); if (rf) rf.soldiers += gr.units.length; }
    }
    ws.groups = [];
    if (old) old.local = false;
    const ng = new Game();
    ng.tick = g.tick; ng.lastDay = g.lastDay; ng.lastSeason = g.lastSeason; ng.weather = g.weather; ng.stats = g.stats; ng.chronicle = g.chronicle;
    ng.ws = ws; ws.g = ng;
    let snap = null;
    try { snap = await loadSite(f.id); } catch (e) { snap = null; }
    if (snap) {
      deserializeLocal(snap, ng);
      f.local = true; ws.localFid = f.id;
    } else {
      const kk = ng.newColony({ ws, tile: f.tile, race: f.race, faction: f, pop: clamp(Math.round(f.pop / 5), 6, 14) });
      kk.stock = f.stock || { food: 50 + Math.round(f.wealth * 0.1), wood: 60, stone: 40, iron: Math.round(f.wealth / 40), gold: Math.round(f.wealth / 80) };
      // reconstrói uma vila do tamanho do povo
      for (let n = 0; n < Math.min(6, Math.floor(f.pop / 12)); n++) { const b = kk.place(ng, n % 3 === 0 ? 'farm' : 'house', kk.capital, true); }
      kk.updateTerritory(ng);
    }
    this.attach(ng);
    ng.log(`Agora observamos ${f.name}`, 'kingdom');
    this.centerCamera(ng.kingdoms.get(ng.colonyKid));
    this.setMode('local');
  }
  colonyFell() {
    const ws = this.ws;
    const alive = [...ws.factions.values()].filter(f => !f.dead && f.kind === 'kingdom' && !f.local);
    this.ui.openModal(`<h2>Sua civilização caiu</h2>
      <p>${alive.length ? 'A história continua em outras partes do mundo. Escolha outro povo para observar no globo.' : 'Não restou nenhum povo. Escolha um lugar para recomeçar.'}</p>
      <div class="btns"><button class="btn primary" id="fell-ok">Abrir o globo</button></div>`);
    $('#fell-ok').onclick = () => {
      this.ui.closeModal();
      if (!alive.length) this.globeUI.choose = { race: 'human' };
      this.setMode('globe');
    };
  }

  async save(silent = false) {
    if (!this.game.world || !this.game.ws) return;
    try { await saveGame(this.game); if (!silent) this.ui.toast('Mundo salvo'); }
    catch (e) { console.error(e); if (!silent) this.ui.toast('Não foi possível salvar: ' + e.message); }
  }
  async load() {
    try {
      const g = await loadGame();
      if (!g) { this.ui.toast('Nenhum save encontrado'); return; }
      this.attach(g);
      this.centerCamera(g.kingdoms.get(g.colonyKid));
      this.lastSaveDay = g.day;
      this.setMode('local');
      this.ui.toast('Mundo carregado');
    } catch (e) { console.error(e); this.ui.toast('Não foi possível carregar: ' + e.message); this.showStart(true); }
  }

  focus(x, y) {
    if (this.mode !== 'local') this.setMode('local');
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
      if (g.world) {
        let simDt = dt * this.speed;
        if (this.hitstop > 0) { this.hitstop -= dt; simDt = 0; }          // pausa de impacto
        else if (this.slowmo > 0) { this.slowmo -= dt; simDt *= 0.28; } // câmera lenta
        this.acc += simDt;
        const stepMs = 1000 / TICKS_PER_SEC;
        let n = 0;
        const maxSteps = this.speed >= 10 ? 14 : 8;
        while (this.acc >= stepMs && n < maxSteps) { g.step(); this.acc -= stepMs; n++; if (g.tick % 100 === 0) coolLava(g); }
        if (n >= maxSteps) this.acc = 0;
        if (g.day - this.lastSaveDay >= 2) { this.lastSaveDay = g.day; this.save(true); }
      }
      if (this.mode === 'globe') {
        this.globeUI.draw(dt, t);
      } else {
        this.input.update(dt);
        const c = this.renderer.cam;
        if (this.focusAnim) {
          const f = this.focusAnim; f.t = Math.min(1, f.t + dt / 450);
          const e = 1 - (1 - f.t) ** 3;
          c.x = f.sx + (f.x - f.sx) * e; c.y = f.sy + (f.y - f.sy) * e;
          if (f.z) c.z = f.sz + (f.z - f.sz) * e;
          if (f.t >= 1) this.focusAnim = null;
          this.renderer.clampCam();
        } else if (this.ui.follow && !this.ui.follow.inside && !this.combatFollow) {
          c.x += (this.ui.follow.x - c.x) * 0.15; c.y += (this.ui.follow.y - 10 - c.y) * 0.15;
          this.minimapDirty = true;
        }
        let sx = 0, sy = 0;
        if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake *= 0.9; if (this.shake < 0.5) this.shake = 0; c.x += sx; c.y += sy; }
        this.updateCombatCam(dt);
        this.renderer.draw(dt);
        if (sx || sy) { c.x -= sx; c.y -= sy; }
        this.mmT += dt;
        if (!$('#minimap').classList.contains('hidden') && (this.mmT > 1500 || (this.minimapDirty && this.mmT > 120))) { this.mmT = 0; this.minimapDirty = false; this.renderer.drawMinimap($('#minimap')); }
      }
      this.hudT += dt; this.panelT += dt;
      if (this.hudT > 250) { this.hudT = 0; this.ui.updateHud(); }
      if (this.panelT > 700 && this.ui.view && !['chronicle', 'tile', 'globe'].includes(this.ui.view.kind)) { this.panelT = 0; this.ui.render(); }
      if (this.panelT > 1500 && this.ui.view && this.ui.view.kind === 'globe' && !this.globeUI.choose) { this.panelT = 0; this.ui.render(); }
    }
    requestAnimationFrame(tt => this.frame(tt));
  }
}

const app = new App();
window.app = app;
app.boot();
