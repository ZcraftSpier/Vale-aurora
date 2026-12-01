// Interface: barras, gaveta de poderes, painéis de inspeção, reinos e crônica.
import { POWERS, CATS } from './powers.js';
import { TILE, TRAITS, SKILLS, SKILL_LABEL, RACES, TILE_NAMES, OBJ_NAMES, RES_ICON, RES_NAMES, BUILDINGS, DAY_TICKS } from './config.js';
import { drawPortrait } from './sprites.js';
import { ANIMAL_NAMES } from './units.js';
import { ico, iconURL, LOG_ICON } from './icons.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROLE = { worker: 'Trabalhador(a)', soldier: 'Soldado', king: 'Soberano(a)', child: 'Criança' };
const RACE_SING = { human: 'Humano', elf: 'Elfo', orc: 'Orc', zombie: 'Zumbi', bandit: 'Bandido' };
const WEATHER_ICON = { clear: '', rain: 'rain', storm: 'storm', snow: 'snow' };

export class UI {
  constructor(app) {
    this.app = app;
    this.power = POWERS[0];
    this.view = null; // painel aberto: {kind, ref}
    this.follow = null;
    this.chronFilter = 'all';
    this.unread = 0;
    this.bind();
  }
  get g() { return this.app.game; }

  paintIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = ico(el.dataset.icon); });
  }
  bind() {
    document.querySelectorAll('#speeds button').forEach(b => b.addEventListener('click', () => this.setSpeed(+b.dataset.speed)));
    $('#btn-menu').addEventListener('click', () => this.openMenu());
    $('#panel-close').addEventListener('click', () => this.closePanel());
    $('#power-cancel').addEventListener('click', () => this.selectPower(POWERS[0]));
    document.querySelectorAll('#toolbar button').forEach(b => b.addEventListener('click', () => {
      this.app.game.sfx.unlock();
      if (b.dataset.tool) { this.selectPower(POWERS[0]); this.closeDrawer(); }
      if ((b.dataset.cat || b.dataset.tool) && this.app.mode === 'globe') this.app.setMode('local');
      if (b.dataset.cat) this.toggleDrawer(b.dataset.cat);
      if (b.dataset.view === 'kingdoms') { this.closeDrawer(); this.toggleView('kingdoms'); }
      if (b.dataset.view === 'chronicle') { this.closeDrawer(); this.toggleView('chronicle'); }
      if (b.dataset.view === 'globe') { this.app.setMode(this.app.mode === 'globe' ? 'local' : 'globe'); }
    }));
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') this.closeModal(); });
    const mm = $('#minimap');
    const mmMove = e => {
      const r = mm.getBoundingClientRect();
      const w = this.g.world;
      this.app.renderer.cam.x = (e.clientX - r.left) / r.width * w.w * TILE;
      this.app.renderer.cam.y = (e.clientY - r.top) / r.height * w.h * TILE;
      this.follow = null;
      this.app.minimapDirty = true;
    };
    mm.addEventListener('pointerdown', e => { e.stopPropagation(); mm.setPointerCapture(e.pointerId); mmMove(e); mm._drag = true; });
    mm.addEventListener('pointermove', e => { if (mm._drag) mmMove(e); });
    mm.addEventListener('pointerup', () => { mm._drag = false; });
  }

  attachGame(g) {
    g.on('log', e => this.onLog(e));
    g.on('toast', t => this.toast(t));
    g.on('kingdoms', () => { if (this.view?.kind === 'kingdoms') this.render(); });
  }

  setSpeed(s) {
    this.app.speed = s;
    document.querySelectorAll('#speeds button').forEach(b => b.classList.toggle('on', +b.dataset.speed === s));
  }

  // ---------- poderes ----------
  toggleDrawer(cat) {
    const d = $('#drawer');
    if (!d.classList.contains('hidden') && d.dataset.cat === cat) { this.closeDrawer(); return; }
    d.dataset.cat = cat;
    const c = CATS.find(c => c.id === cat);
    $('#drawer-title').textContent = c.name;
    const grid = $('#drawer-grid');
    grid.innerHTML = '';
    for (const p of POWERS.filter(p => p.cat === cat)) {
      const b = document.createElement('button');
      b.innerHTML = `<span>${ico(p.icon, 'big')}</span><small>${esc(p.name)}</small>`;
      if (this.power === p) b.classList.add('on');
      b.addEventListener('click', () => { this.selectPower(p); this.closeDrawer(); });
      grid.appendChild(b);
    }
    d.classList.remove('hidden');
    document.querySelectorAll('#toolbar button').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
    if (window.innerWidth < 900) this.closePanel();
  }
  closeDrawer() {
    $('#drawer').classList.add('hidden');
    this.syncToolbar();
  }
  syncToolbar() {
    const cat = this.power.id === 'inspect' ? null : this.power.cat;
    document.querySelectorAll('#toolbar button').forEach(b => {
      if (b.dataset.tool) b.classList.toggle('on', !cat);
      else if (b.dataset.cat) b.classList.toggle('on', b.dataset.cat === cat);
      else if (b.dataset.view === 'kingdoms' || b.dataset.view === 'chronicle') b.classList.toggle('on', this.view?.kind === b.dataset.view);
      else if (b.dataset.view === 'globe') b.classList.toggle('on', this.app.mode === 'globe');
    });
  }
  selectPower(p) {
    this.power = p;
    const chip = $('#power-chip');
    if (p.id === 'inspect') chip.classList.add('hidden');
    else { chip.classList.remove('hidden'); $('#power-chip-label').innerHTML = `${ico(p.icon)} ${esc(p.name)}<small>${p.brush ? ' — arraste para pintar' : ' — toque no mapa'}</small>`; }
    this.app.renderer.brush = null;
    this.syncToolbar();
  }

  // ---------- painel ----------
  openPanel(kind, ref) {
    this.view = { kind, ref };
    $('#panel').classList.remove('hidden');
    this.render(true);
    this.syncToolbar();
    if (window.innerWidth < 900) this.closeDrawer();
  }
  toggleView(kind) {
    if (this.view?.kind === kind) this.closePanel(); else this.openPanel(kind);
    if (kind === 'chronicle') { this.unread = 0; $('#chron-dot').classList.add('hidden'); }
  }
  closePanel() {
    this.view = null; this.follow = null;
    $('#panel').classList.add('hidden');
    this.app.renderer.selected = null; this.app.renderer.selectedBuilding = null;
    this.syncToolbar();
  }
  render(force = false) {
    if (!this.view) return;
    const body = $('#panel-body');
    // evita perder o scroll/seleção enquanto o usuário interage
    if (!force && (body.matches(':hover') && this.view.kind === 'chronicle')) return;
    const st = body.scrollTop;
    const v = this.view;
    let title = '', html = '';
    if (v.kind === 'unit') [title, html] = this.unitHtml(v.ref);
    else if (v.kind === 'building') [title, html] = this.buildingHtml(v.ref);
    else if (v.kind === 'kingdom') [title, html] = this.kingdomHtml(v.ref);
    else if (v.kind === 'kingdoms') [title, html] = this.kingdomsHtml();
    else if (v.kind === 'chronicle') [title, html] = this.chronicleHtml();
    else if (v.kind === 'tile') [title, html] = this.tileHtml(v.ref);
    let gf = null;
    if (v.kind === 'globe') [title, html, gf] = this.app.globeUI.panel(v.ref);
    $('#panel-title').textContent = title;
    body.innerHTML = html;
    body.scrollTop = force ? 0 : st;
    // pós-processamento
    const pc = body.querySelector('canvas.portrait');
    if (pc && v.kind === 'unit' && v.ref.isPerson) drawPortrait(pc, v.ref.look, v.ref.gear);
    else if (pc && v.kind === 'unit') this.animalPortrait(pc, v.ref);
    body.querySelectorAll('[data-unit]').forEach(el => el.addEventListener('click', () => { const u = this.g.unitById(+el.dataset.unit); if (u) this.selectUnit(u, true); }));
    body.querySelectorAll('[data-kingdom]').forEach(el => el.addEventListener('click', () => { const k = this.g.kingdoms.get(+el.dataset.kingdom); if (k) { this.openPanel('kingdom', k); if (k.capital) this.app.focus(k.capital.x * TILE, k.capital.y * TILE); } }));
    body.querySelectorAll('[data-goto]').forEach(el => el.addEventListener('click', () => { const [x, y, uid] = el.dataset.goto.split(',').map(Number); const u = uid ? this.g.unitById(uid) : null; if (u && !u.dead) this.selectUnit(u, true); else if (!isNaN(x)) this.app.focus(x, y); }));
    body.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('click', () => { this.chronFilter = el.dataset.filter; this.render(true); }));
    if (v.kind === 'globe') this.app.globeUI.bindPanel(body, v.ref, gf);
    body.querySelectorAll('[data-tile]').forEach(el => el.addEventListener('click', () => this.app.showTile(+el.dataset.tile)));
    const fb = body.querySelector('#btn-follow');
    if (fb) fb.addEventListener('click', () => { this.follow = this.follow ? null : v.ref; this.render(); });
  }
  animalPortrait(cv, u) {
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, cv.width, cv.height);
    const spr = this.app.renderer.animalArt.get(u.species, 0, u.sex === 'm');
    const s = Math.min(cv.width / spr.width, cv.height / spr.height) * 0.8;
    ctx.drawImage(spr, (cv.width - spr.width * s) / 2, (cv.height - spr.height * s) / 2, spr.width * s, spr.height * s);
  }

  selectUnit(u, focus = false) {
    this.app.renderer.selected = u; this.app.renderer.selectedBuilding = null;
    this.openPanel('unit', u);
    if (focus) this.app.focus(u.x, u.y);
  }

  bar(label, v, color, txt) { return `<div>${label}</div><div class="bar"><b style="width:${Math.max(0, Math.min(100, v))}%;background:${color}"></b></div><div>${txt ?? Math.round(v)}</div>`; }
  kchip(k) { return k ? `<span class="kchip" data-kingdom="${k.id}"><i style="background:${k.color}"></i>${esc(k.name)}</span>` : '<span class="kchip">Sem reino</span>'; }

  unitHtml(u) {
    const g = this.g;
    if (!u.isPerson) {
      const st = u.dead ? 'Morto' : u.job ? u.status : 'Parado';
      return [`${ANIMAL_NAMES[u.species] || u.name}`, `
        <div class="row"><canvas class="portrait" width="72" height="72"></canvas>
        <div><div class="big">${esc(ANIMAL_NAMES[u.species])}${u.sex === 'm' ? ' (macho)' : ' (fêmea)'}</div><div class="muted">${Math.floor(u.age)} anos • ${esc(st)}</div></div></div>
        <div class="bars">${this.bar('Vida', u.hp / u.maxHp * 100, '#4cd964', Math.ceil(u.hp))}${u.species !== 'dragon' ? this.bar('Fome', u.food, '#e0a040') : ''}</div>
        ${u.kills ? `<div class="muted">Abates: ${u.kills}</div>` : ''}
        <div class="btns"><button class="btn" id="btn-follow">${this.follow === u ? 'Parar de seguir' : 'Seguir com a câmera'}</button></div>`];
    }
    const k = g.kingdoms.get(u.kingdom);
    const mood = u.mood;
    const moodTxt = mood > 75 ? 'Feliz' : mood > 50 ? 'Contente' : mood > 30 ? 'Estressado' : mood > 15 ? 'Infeliz' : 'À beira do colapso';
    const partner = u.partner ? g.unitById(u.partner) : null;
    const traits = (u.traits || []).map(t => `<span class="chip" title="${esc(TRAITS[t]?.desc || '')}">${esc(TRAITS[t]?.name || t)}</span>`).join('');
    const skills = SKILLS.map(s => this.bar(SKILL_LABEL[s], u.skills[s] / 20 * 100, '#8fb8ff', Math.floor(u.skills[s]))).join('');
    const rels = Object.entries(u.rel).map(([id, v]) => [g.unitById(+id), v]).filter(([o]) => o && !o.dead).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
    const relHtml = rels.map(([o, v]) => {
      let tag = v > 60 ? 'Melhor amigo(a)' : v > 25 ? 'Amigo(a)' : v < -50 ? 'Rival' : v < -20 ? 'Desafeto' : 'Conhecido(a)';
      if (o.id === u.partner) tag = 'Cônjuge';
      else if (u.children.includes(o.id)) tag = 'Filho(a)';
      else if (u.parents.includes(o.id)) tag = 'Pai/Mãe';
      return `<div class="li click" data-unit="${o.id}"><span>${esc(o.fullName)}</span><span class="muted">${tag} (${v > 0 ? '+' : ''}${Math.round(v)})</span></div>`;
    }).join('');
    const thoughts = u.thoughts.map(t => `<span class="chip ${t.val >= 0 ? 'good' : 'bad'}">${esc(t.text)} ${t.val > 0 ? '+' : ''}${t.val}</span>`).join('')
      + (u.food < 25 ? '<span class="chip bad">Com fome -12</span>' : '') + (u.rest < 20 ? '<span class="chip bad">Exausto(a) -8</span>' : '')
      + (u.blessed > 0 ? '<span class="chip good">Abençoado(a) +15</span>' : '');
    const children = u.children.map(id => g.unitById(id)).filter(Boolean);
    const status = u.dead ? `Morto(a) (${u.deathCause || '?'})` : u.inside ? (u.job?.type === 'sleep' ? 'Dormindo em casa' : 'Dentro de uma construção') : (u.job ? u.status : 'Parado(a)');
    const gear = u.gear?.weapon ? ({ sw01: 'Espada', ax01: 'Machado', mc01: 'Maça' }[u.gear.weapon] + (u.gear.shield ? ' e escudo' : '')) : 'Desarmado(a)';
    return [u.fullName, `
      <div class="row"><canvas class="portrait" width="72" height="72"></canvas>
      <div style="min-width:0">
        <div class="big">${u.role === 'king' ? ico('crown') + ' ' : ''}${esc(u.fullName)}</div>
        <div class="muted">${RACE_SING[u.race] || u.race} • ${u.sex === 'm' ? 'Homem' : 'Mulher'} • ${Math.floor(u.age)} anos • ${ROLE[u.isChild ? 'child' : u.role] || ''}</div>
        <div style="margin-top:4px">${this.kchip(k)}</div>
      </div></div>
      <div class="muted" style="margin-top:8px">${ico('scroll')} ${esc(status)}${u.pregnant ? ' • ' + ico('baby') + ' Grávida' : ''}${u.disease > 0 ? ' • ' + ico('plague') + ' Doente' : ''}</div>
      <div class="bars">
        ${this.bar('Vida', u.hp / u.maxHp * 100, '#4cd964', `${Math.ceil(u.hp)}`)}
        ${u.race !== 'zombie' ? this.bar('Fome', u.food, '#e0a040') + this.bar('Energia', u.rest, '#6aa8ff') + this.bar('Humor', mood, mood > 50 ? '#6cc25a' : mood > 25 ? '#f2c14e' : '#e05a4a', mood) : ''}
      </div>
      ${u.race !== 'zombie' ? `<div class="muted">Humor: ${moodTxt} • ${ico('swords')} ${gear} • Abates: ${u.kills}</div>` : ''}
      ${traits ? `<h4>Traços</h4><div class="chips">${traits}</div>` : ''}
      ${u.race !== 'zombie' ? `<h4>Pensamentos</h4><div class="chips">${thoughts || '<span class="muted">Nada em mente</span>'}</div>` : ''}
      <h4>Habilidades</h4><div class="bars">${skills}</div>
      ${partner || children.length ? `<h4>Família</h4><div class="list">${partner ? `<div class="li click" data-unit="${partner.id}"><span>${ico('heart')} ${esc(partner.fullName)}</span><span class="muted">${partner.dead ? 'falecido(a)' : 'cônjuge'}</span></div>` : ''}${children.map(c => `<div class="li click" data-unit="${c.id}"><span>${esc(c.fullName)}</span><span class="muted">${c.dead ? 'falecido(a)' : Math.floor(c.age) + ' anos'}</span></div>`).join('')}</div>` : ''}
      ${relHtml ? `<h4>Relações</h4><div class="list">${relHtml}</div>` : ''}
      ${u.log.length ? `<h4>História</h4><div class="list">${u.log.slice(0, 12).map(l => `<div class="li"><span>${esc(l)}</span></div>`).join('')}</div>` : ''}
      <div class="btns"><button class="btn" id="btn-follow">${this.follow === u ? 'Parar de seguir' : 'Seguir com a câmera'}</button></div>`];
  }

  buildingHtml(b) {
    const g = this.g;
    const k = g.kingdoms.get(b.kingdom);
    const residents = g.units.filter(u => !u.dead && u.home === b.id);
    const pct = Math.round(b.progress / b.def.work * 100);
    const town = k?.townById(b.town);
    return [b.def.name, `
      <div>${this.kchip(k)} ${town ? `<span class="muted">em ${esc(town.name)}</span>` : ''}</div>
      <div class="bars">${b.done ? this.bar('Integridade', b.hp / b.maxHp * 100, '#4cd964', Math.ceil(b.hp)) : this.bar('Construção', pct, '#e0a040', pct + '%')}</div>
      ${b.def.beds ? `<div class="muted">Camas: ${residents.length}/${b.def.beds}</div>` : ''}
      ${residents.length ? `<h4>Moradores</h4><div class="list">${residents.map(u => `<div class="li click" data-unit="${u.id}"><span>${u.role === 'king' ? ico('crown') + ' ' : ''}${esc(u.fullName)}</span><span class="muted">${Math.floor(u.age)} anos</span></div>`).join('')}</div>` : ''}
      ${(b.type === 'hall' || b.type === 'storage') && k ? `<h4>Estoque do reino</h4>${this.stockHtml(k)}` : ''}`];
  }
  stockHtml(k) {
    return `<div class="stock">${['food', 'wood', 'stone', 'iron', 'gold'].map(r => `<div title="${RES_NAMES[r]}">${ico(RES_ICON[r])}<b>${Math.floor(k.stock[r] || 0)}</b></div>`).join('')}</div>`;
  }
  kingdomHtml(k) {
    const g = this.g;
    if (k.dead) return [k.name, '<div class="muted">Este reino caiu.</div>'];
    const king = g.unitById(k.king);
    const soldiers = k.members.filter(u => u.role === 'soldier').length;
    const children = k.members.filter(u => u.isChild).length;
    const rels = [...g.kingdoms.values()].filter(o => o !== k && !o.dead).map(o => {
      const v = Math.round(k.rel[o.id] || 0);
      const st = k.wars.has(o.id) ? ico('swords') + ' Guerra' : v > 40 ? ico('heart') + ' Amigável' : v < -30 ? ico('anger') + ' Hostil' : 'Neutro';
      return `<div class="li click" data-kingdom="${o.id}"><span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${o.color}"></i> ${esc(o.name)}</span><span class="muted">${st} (${v})</span></div>`;
    }).join('');
    const counts = {};
    for (const id of k.buildingIds) { const b = g.buildings.get(id); if (b && b.done) counts[b.type] = (counts[b.type] || 0) + 1; }
    return [k.name, `
      <div class="row"><span class="kchip"><i style="background:${k.color}"></i>${RACES[k.race].name}</span><span class="muted">Fundado no dia ${k.founded + 1}</span></div>
      ${king ? `<div class="li click" data-unit="${king.id}" style="margin-top:8px"><span>${ico('crown')} ${esc(king.fullName)}</span><span class="muted">${Math.floor(king.age)} anos</span></div>` : ''}
      <div class="bars">
        <div>População</div><div></div><div>${k.pop}</div>
        <div>Soldados</div><div></div><div>${soldiers}</div>
        <div>Crianças</div><div></div><div>${children}</div>
        ${this.bar('Humor', k.avgMood ?? 50, '#6cc25a', Math.round(k.avgMood ?? 50))}
        ${this.bar('Força', Math.min(100, k.strength(g) * 4), '#e05a4a', k.strength(g).toFixed(1))}
      </div>
      ${this.stockHtml(k)}
      <h4>Cidades</h4><div class="list">${k.towns.map(t => `<div class="li click" data-goto="${t.x * TILE},${t.y * TILE}"><span>${ico('house')} ${esc(t.name)}</span><span class="muted">raio ${t.r}</span></div>`).join('')}</div>
      <h4>Construções</h4><div class="chips">${Object.entries(counts).map(([t, n]) => `<span class="chip">${BUILDINGS[t].name} ×${n}</span>`).join('')}</div>
      ${rels ? `<h4>Diplomacia</h4><div class="list">${rels}</div>` : ''}`];
  }
  kingdomsHtml() {
    const g = this.g;
    const ks = [...g.kingdoms.values()].filter(k => !k.dead).sort((a, b) => b.pop - a.pop);
    const fallen = [...g.kingdoms.values()].filter(k => k.dead);
    const wild = g.units.filter(u => !u.dead && !u.isPerson).length;
    const threats = g.units.filter(u => !u.dead && (u.race === 'zombie' || u.faction === 'bandit')).length;
    return ['Reinos', `
      <div class="muted" style="margin-bottom:8px">População total: ${g.units.filter(u => !u.dead && u.isPerson).length} • Animais: ${wild} • Ameaças: ${threats} • Nascimentos: ${g.stats.births} • Mortes: ${g.stats.deaths}</div>
      ${ks.length ? ks.map(k => {
        const king = g.unitById(k.king);
        return `<div class="kcard" style="border-color:${k.color}" data-kingdom="${k.id}">
          <div class="t">${esc(k.name)} ${k.wars.size ? ico('swords') : ''}</div>
          <div class="muted">${RACES[k.race].name} • ${ico('people')} ${k.pop} • ${ico('house')} ${k.towns.length} • ${ico('crown')} ${king ? esc(king.name) : '—'}</div>
          ${k.wars.size ? `<div class="muted">Em guerra com: ${[...k.wars].map(id => esc(g.kingdoms.get(id)?.name || '?')).join(', ')}</div>` : ''}
        </div>`;
      }).join('') : '<div class="muted">Nenhum reino ainda. Use Vida → Vila para fundar um.</div>'}
      ${fallen.length ? `<h4>Reinos caídos</h4><div class="chips">${fallen.map(k => `<span class="chip">${esc(k.name)}</span>`).join('')}</div>` : ''}`];
  }
  chronicleHtml() {
    const g = this.g;
    const F = { all: 'Tudo', war: ico('swords') + ' Guerra', royal: ico('crown') + ' Realeza', life: ico('heart') + ' Vida', disaster: ico('fire') + ' Desastres' };
    const match = e => this.chronFilter === 'all' || (this.chronFilter === 'war' && (e.type === 'war' || e.type === 'peace')) || (this.chronFilter === 'royal' && (e.type === 'royal' || e.type === 'kingdom')) || (this.chronFilter === 'life' && ['birth', 'love', 'death', 'drama'].includes(e.type)) || (this.chronFilter === 'disaster' && ['disaster', 'danger', 'weather'].includes(e.type));
    const items = g.chronicle.filter(match).slice(0, 160);
    return ['Crônica do Mundo', `
      <div class="filters">${Object.entries(F).map(([k, v]) => `<button data-filter="${k}" class="${this.chronFilter === k ? 'on' : ''}">${v}</button>`).join('')}</div>
      ${items.map(e => `<div class="chron ${e.type}" ${e.pos ? `data-goto="${Math.round(e.pos.x)},${Math.round(e.pos.y)},${e.unitId || 0}"` : e.tile !== undefined ? `data-tile="${e.tile}"` : ''}>${ico(LOG_ICON[e.type] || 'scroll')}<span class="d">${esc(e.date)}</span>${esc(e.text)}</div>`).join('') || '<div class="muted">Nada aconteceu ainda...</div>'}`];
  }
  tileHtml(t) {
    const g = this.g, w = g.world;
    const i = w.idx(t.x, t.y);
    const o = w.obj[i];
    const k = w.owner[i] >= 0 ? g.kingdoms.get(w.owner[i]) : null;
    let extra = '';
    if (o === 8) extra = ` (${w.oval[i]}% maduro)`;
    if ((o === 1 || o === 2 || o === 3) && w.oval[i] < 200) extra = ' (jovem)';
    return [TILE_NAMES[w.tiles[i]], `
      <div class="list">
        <div class="li"><span>Terreno</span><span>${TILE_NAMES[w.tiles[i]]}</span></div>
        ${o ? `<div class="li"><span>Objeto</span><span>${OBJ_NAMES[o]}${extra}</span></div>` : ''}
        ${w.fire[i] ? `<div class="li"><span>${ico('fire')}</span><span>Em chamas!</span></div>` : ''}
        <div class="li"><span>Território</span><span>${k ? esc(k.name) : 'Terra selvagem'}</span></div>
        <div class="li"><span>Coordenadas</span><span>${t.x}, ${t.y}</span></div>
      </div>`];
  }

  // ---------- HUD ----------
  updateHud() {
    const g = this.g;
    if (!g.world) { $('#date').textContent = 'Escolha onde sua civilização vai nascer'; $('#substats').textContent = 'Gire o globo com o dedo'; return; }
    const h = g.hour;
    const icon = g.isNight ? 'moon' : (h < 8 || h > 18) ? 'dawn' : 'sun';
    const key = icon + g.weather.type;
    if (this._todKey !== key) { this._todKey = key; $('#tod-icon').innerHTML = ico(icon) + (WEATHER_ICON[g.weather.type] ? ico(WEATHER_ICON[g.weather.type]) : ''); }
    $('#date').textContent = g.dateStr();
    const pop = g.units.filter(u => !u.dead && u.isPerson && u.race !== 'zombie' && u.faction !== 'bandit').length;
    const ws = g.ws;
    const ks = ws ? [...ws.factions.values()].filter(f => !f.dead && f.kind === 'kingdom').length : [...g.kingdoms.values()].filter(k => !k.dead).length;
    const wars = ws && ws.local ? ws.local.wars.length : 0;
    $('#substats').innerHTML = `${ico('people')} ${pop} &nbsp;${ico('castle')} ${ks}${wars ? ` &nbsp;${ico('swords')} ${wars}` : ''} &nbsp;${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  }

  onLog(e) {
    if (this.view?.kind === 'chronicle') this.render();
    else if (['war', 'royal', 'kingdom', 'disaster', 'danger', 'peace', 'love', 'birth', 'drama', 'death', 'good'].includes(e.type)) { this.unread++; $('#chron-dot').classList.remove('hidden'); }
    if (['war', 'royal', 'kingdom', 'disaster', 'danger', 'peace'].includes(e.type) || (e.type === 'good' && Math.random() < 0.5)) this.toast(e.text, e.type, e);
  }
  toast(text, type = '', e = null) {
    const box = $('#toasts');
    while (box.children.length >= (innerWidth < 600 ? 2 : 3)) box.firstChild.remove();
    const d = document.createElement('div');
    d.className = 'toast ' + type;
    d.innerHTML = (LOG_ICON[type] ? ico(LOG_ICON[type]) + ' ' : '') + esc(text);
    if (e && e.tile !== undefined && !e.pos) d.addEventListener('click', () => { this.app.showTile(e.tile); d.remove(); });
    if (e && e.pos) d.addEventListener('click', () => { const u = e.unitId ? this.g.unitById(e.unitId) : null; if (u && !u.dead) this.selectUnit(u, true); else this.app.focus(e.pos.x, e.pos.y); d.remove(); });
    box.appendChild(d);
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 450); }, 4200);
  }

  // ---------- menu ----------
  openModal(html) { $('#modal-card').innerHTML = html; $('#modal').classList.remove('hidden'); }
  closeModal() { $('#modal').classList.add('hidden'); }
  openMenu() {
    const a = this.app;
    this.openModal(`<h2>Menu</h2>
      <div class="menu-list">
        <button id="m-save">${ico('disk')} Salvar mundo</button>
        <button id="m-load">${ico('folder')} Carregar último save</button>
        <button id="m-new">${ico('globe')} Novo mundo</button>
        <label class="toggle"><span>${ico('speaker')} Som</span> <input type="checkbox" id="m-sound" ${a.game.sfx.enabled ? 'checked' : ''}></label>
        <label class="toggle"><span>${ico('flag')} Mostrar territórios</span> <input type="checkbox" id="m-terr" ${a.renderer.showTerritory ? 'checked' : ''}></label>
        <button id="m-mini">${ico('map')} Minimapa</button>
        <button id="m-full">${ico('full')} Tela cheia</button>
        <button id="m-help">${ico('help')} Como jogar</button>
        <button id="m-close">Fechar</button>
      </div>`);
    $('#m-save').onclick = async () => { await a.save(); this.closeModal(); };
    $('#m-load').onclick = async () => { this.closeModal(); await a.load(); };
    $('#m-new').onclick = () => { this.closeModal(); a.showStart(true); };
    $('#m-sound').onchange = e => { a.game.sfx.enabled = e.target.checked; try { localStorage.setItem('va-sound', e.target.checked ? '1' : '0'); } catch (_) {} };
    $('#m-terr').onchange = e => { a.renderer.showTerritory = e.target.checked; a.game.world.markAllDirty(); };
    $('#m-mini').onclick = () => { $('#minimap').classList.toggle('hidden'); this.app.minimapDirty = true; this.closeModal(); };
    $('#m-full').onclick = () => { const el = document.documentElement; if (!document.fullscreenElement) (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); else document.exitFullscreen?.(); this.closeModal(); };
    $('#m-help').onclick = () => this.openHelp();
    $('#m-close').onclick = () => this.closeModal();
  }
  openHelp() {
    this.openModal(`<h2>Como jogar</h2>
      <p>Vale Aurora é um <b>simulador de mundo</b>: reinos de humanos, elfos e orcs nascem, constroem, plantam, caçam, se casam, têm filhos, se rebelam e guerreiam sozinhos. Você é um deus observador.</p>
      <ul>
        <li><b>Arrastar</b>: mover a câmera • <b>Pinça</b> ou roda do mouse: zoom</li>
        <li><b>Tocar</b> num aldeão, animal ou construção para inspecionar (necessidades, humor, traços, família, história)</li>
        <li>${ico('person:human')} <b>Vida</b>: criar vilas, pessoas, animais, monstros e até um dragão</li>
        <li>${ico('bolt')} <b>Natureza</b>: chuva, raios, fogo, meteoros, bênçãos e pragas</li>
        <li>${ico('mountain')} <b>Terreno</b>: erguer/afundar terra, pintar biomas e minérios</li>
        <li>${ico('crown')} <b>Poder</b>: semear guerras, impor a paz, dar dádivas ou enlouquecer aldeões</li>
        <li>Com um poder de pincel ativo, use <b>dois dedos</b> para mover a câmera</li>
        <li>${ico('globe')} <b>Mundo</b>: o planeta inteiro. Cada mapa mostra só uma civilização; as outras vivem em outras partes do globo e mandam caravanas, emissários e exércitos. Toque num povo para negociar, guerrear ou passar a observá-lo</li>
        <li>${ico('scroll')} A <b>Crônica</b> guarda toda a história — toque num evento para ir até ele</li>
        <li>Teclado: espaço pausa, 1–5 velocidades, WASD/setas movem</li>
      </ul>
      <p class="muted">O mundo é salvo automaticamente no seu navegador.</p>
      <div class="btns"><button class="btn primary" id="h-ok">Entendi</button></div>`);
    $('#h-ok').onclick = () => this.closeModal();
  }
}
