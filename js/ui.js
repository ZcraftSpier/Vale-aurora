import { lineageName, bloodText, DONS } from './genes.js';
import { SCHOOLS, SPELLS, ENCH, maxMana, knownSpells, isApt } from './magic.js';
// Interface: barras, gaveta de poderes, painéis de inspeção, reinos e crônica.
import { POWERS, CATS } from './powers.js';
import { TILE, TRAITS, SKILLS, SKILL_LABEL, RACES, TILE_NAMES, OBJ_NAMES, RES_ICON, RES_NAMES, BUILDINGS, DAY_TICKS } from './config.js';
import { chars3d, specFor } from './chars3d.js';
import { ANIMAL_NAMES } from './units.js';
import { ico, iconURL, LOG_ICON, itemIconURL } from './icons.js';
import { stats, xpNext, SLOT_NAME, RARITY, MATERIALS, partInfo, partLabel } from './items.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROLE = { worker: 'Trabalhador(a)', soldier: 'Soldado', king: 'Soberano(a)', child: 'Criança' };
const RACE_SING = { human: 'Humano', elf: 'Elfo', orc: 'Orc', dwarf: 'Anão', lizard: 'Lagarto', zombie: 'Zumbi', bandit: 'Bandido' };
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
    $('#chosen-btn').addEventListener('click', () => this.goToChosen());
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
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !this.modalLocked) this.closeModal(); });
    document.addEventListener('pointerdown', e => { if (this.ttRef && !e.target.closest('[data-item]') && !e.target.closest('#tooltip')) this.hideTooltip(); });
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
    this.hideTooltip();
    this.view = null; this.follow = null;
    $('#panel').classList.add('hidden');
    this.app.renderer.selected = null; this.app.renderer.selectedBuilding = null;
    this.syncToolbar();
  }
  render(force = false) {
    if (!this.view) return;
    const body = $('#panel-body');
    // evita perder o scroll/seleção enquanto o usuário interage
    if (!force && ((body.matches(':hover') && this.view.kind === 'chronicle') || this.ttRef)) return;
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
    if (pc && v.kind === 'unit' && v.ref.isPerson) chars3d.portrait(pc, specFor(v.ref, this.g.kingdoms.get(v.ref.kingdom)?.color), { full: false, px: 64 });
    else if (pc && v.kind === 'unit') this.animalPortrait(pc, v.ref);
    body.querySelectorAll('[data-unit]').forEach(el => el.addEventListener('click', () => { const u = this.g.unitById(+el.dataset.unit); if (u) this.selectUnit(u, true); }));
    body.querySelectorAll('[data-kingdom]').forEach(el => el.addEventListener('click', () => { const k = this.g.kingdoms.get(+el.dataset.kingdom); if (k) { this.openPanel('kingdom', k); if (k.capital) this.app.focus(k.capital.x * TILE, k.capital.y * TILE); } }));
    body.querySelectorAll('[data-goto]').forEach(el => el.addEventListener('click', () => { const [x, y, uid] = el.dataset.goto.split(',').map(Number); const u = uid ? this.g.unitById(uid) : null; if (u && !u.dead) this.selectUnit(u, true); else if (!isNaN(x)) this.app.focus(x, y); }));
    body.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('click', () => { this.chronFilter = el.dataset.filter; this.render(true); }));
    if (v.kind === 'globe') this.app.globeUI.bindPanel(body, v.ref, gf);
    body.querySelectorAll('[data-tab]').forEach(el => el.addEventListener('click', () => { this.unitTab = el.dataset.tab; this.hideTooltip(); this.render(true); }));
    body.querySelectorAll('[data-item]').forEach(el => {
      const show = () => { const it = this.findItem(el.dataset.item); if (it) this.showTooltip(it, el); };
      el.addEventListener('click', e => { e.stopPropagation(); if (this.ttRef === el.dataset.item) this.hideTooltip(); else show(); });
      el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); }); el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') this.hideTooltip(); });
    });
    const dc = body.querySelector('canvas.dollcv');
    if (dc && v.kind === 'unit') chars3d.portrait(dc, specFor(v.ref, this.g.kingdoms.get(v.ref.kingdom)?.color), { full: true, px: 72, yaw: 0.35 });
    body.querySelectorAll('[data-tile]').forEach(el => el.addEventListener('click', () => this.app.showTile(+el.dataset.tile)));
    const fb = body.querySelector('#btn-follow');
    if (fb) fb.addEventListener('click', () => { this.follow = this.follow ? null : v.ref; this.render(); });
    const tb = body.querySelector('#btn-tree'); if (tb) tb.addEventListener('click', () => this.openFamilyTree(v.ref.id));
    const chb = body.querySelector('#btn-charts'); if (chb) chb.addEventListener('click', () => this.openCharts());
    const cb = body.querySelector('#btn-chosen');
    if (cb) cb.addEventListener('click', () => {
      const u = v.ref, g = this.g;
      if (u.chosen) g.unmakeChosen(u);
      else { const prev = g.chosen(); if (prev && !confirm(`${prev.fullName} já é o(a) Escolhido(a). Passar a bênção para ${u.fullName}?`)) return; g.makeChosen(u); g.sfx.play('magic'); g.sfx.play('bell'); }
      this._chosenKey = null; this.updateChosenBtn(); this.render(true);
    });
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
      return [u.boss ? `${u.boss.name}, ${u.boss.title}` : `${ANIMAL_NAMES[u.species] || u.name}`, `
        <div class="row"><canvas class="portrait" width="72" height="72"></canvas>
        <div><div class="big">${u.boss ? esc(u.boss.name) + ' <span class="muted">' + esc(u.boss.title) + '</span>' : esc(ANIMAL_NAMES[u.species]) + (u.sex === 'm' ? ' (macho)' : ' (fêmea)')}</div><div class="muted">${Math.floor(u.age)} anos • ${esc(st)}</div></div></div>
        <div class="bars">${this.bar('Vida', u.hp / u.maxHp * 100, '#4cd964', Math.ceil(u.hp))}${u.species !== 'dragon' ? this.bar('Fome', u.food, '#e0a040') : ''}</div>
        ${u.kills ? `<div class="muted">Abates: ${u.kills}</div>` : ''}
        <div class="btns"><button class="btn" id="btn-follow">${this.follow === u ? 'Parar de seguir' : 'Seguir com a câmera'}</button></div>`];
    }
    const k = g.kingdoms.get(u.kingdom);
    const tab = this.unitTab || 'ficha';
    const mood = u.mood;
    const moodTxt = mood > 75 ? 'Feliz' : mood > 50 ? 'Contente' : mood > 30 ? 'Estressado' : mood > 15 ? 'Infeliz' : 'À beira do colapso';
    const st = stats(u);
    const lvl = u.level || 1, need = xpNext(lvl), xpPct = Math.min(100, (u.xp || 0) / need * 100);
    const status = u.dead ? `Morto(a) (${u.deathCause || '?'})` : u.inside ? (u.job?.type === 'sleep' ? 'Dormindo em casa' : 'Dentro de uma construção') : (u.job ? u.status : 'Parado(a)');
    const prof = u.prof === 'ferreiro' ? 'Ferreiro(a)' : (ROLE[u.isChild ? 'child' : u.role] || '');
    const head = `
      <div class="sheet-head">
        <div class="frame-portrait"><canvas class="portrait" width="72" height="72"></canvas><span class="lvl-badge">${lvl}</span></div>
        <div style="min-width:0;flex:1">
          <div class="big">${u.role === 'king' ? ico('crown') + ' ' : ''}${esc(u.fullName)}</div>
          ${u.chosen ? `<div class="chosen-tag"><i></i>${u.sex === 'f' ? 'A Escolhida' : 'O Escolhido'} dos deuses</div>` : ''}
          <div class="muted">${esc(lineageName(u))} • ${u.sex === 'm' ? 'Homem' : 'Mulher'} • ${Math.floor(u.age)} anos • ${prof}</div>
          <div style="margin-top:4px">${this.kchip(k)}</div>
          <div class="xpbar" title="Experiência"><b style="width:${xpPct}%"></b><span>Nível ${lvl} • ${Math.floor(u.xp || 0)}/${need} XP</span></div>
        </div>
      </div>
      <div class="hpline">${this.seg('Vida', u.hp / u.maxHp * 100, '#4cd964', `${Math.ceil(u.hp)}/${u.maxHp}`)}</div>
      <div class="tabs">${[['ficha', 'Ficha'], ['equip', 'Equipamento'], ['hab', 'Habilidades'], ['social', 'Vida social']].map(([id, n]) => `<button data-tab="${id}" class="${tab === id ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    let body = '';
    if (tab === 'ficha') {
      const traits = (u.traits || []).map(t => `<span class="chip" title="${esc(TRAITS[t]?.desc || '')}">${esc(TRAITS[t]?.name || t)}</span>`).join('');
      const thoughts = u.thoughts.map(t => `<span class="chip ${t.val >= 0 ? 'good' : 'bad'}">${esc(t.text)} ${t.val > 0 ? '+' : ''}${t.val}</span>`).join('')
        + (u.food < 25 ? '<span class="chip bad">Com fome -12</span>' : '') + (u.rest < 20 ? '<span class="chip bad">Exausto(a) -8</span>' : '')
        + (u.blessed > 0 ? '<span class="chip good">Abençoado(a) +15</span>' : '');
      body = `
        <div class="muted" style="margin:8px 0">${ico('scroll')} ${esc(status)}${u.pregnant ? ' • ' + ico('baby') + ' Grávida' : ''}${u.disease > 0 ? ' • ' + ico('plague') + ' Doente' : ''}</div>
        <div class="attrs">
          <div><span>${ico('swords')}</span><b>${((3.5 + st.atk * 0.9) * (u.chosen ? 2.4 : 1)).toFixed(1)}</b><small>Ataque</small></div>
          <div><span>${ico('shield')}</span><b>${st.def.toFixed(1)}</b><small>Defesa</small></div>
          <div><span>${ico('heart')}</span><b>${u.maxHp}</b><small>Vida máx.</small></div>
          <div><span>${ico('skull')}</span><b>${u.kills || 0}</b><small>Abates</small></div>
        </div>
        ${u.race !== 'zombie' ? `<div class="bars">${this.bar('Fome', u.food, '#e0a040')}${this.bar('Energia', u.rest, '#6aa8ff')}${this.bar('Humor', mood, mood > 50 ? '#6cc25a' : mood > 25 ? '#f2c14e' : '#e05a4a', mood)}</div><div class="muted">Humor: ${moodTxt}</div>` : ''}
        ${u.backstory ? `<div class="backstory">${ico('scroll')} ${esc(u.backstory)}</div>` : ''}
        ${u.chosen ? this.chosenJourneyHtml(u) : ''}
        ${u.chosen ? `<h4>Bênçãos do Escolhido</h4><div class="chips chosen-perks">${['Dano ×2,4', 'Dano recebido −60%', `+${90 + lvl * 6} de vida`, 'Cura 6× mais rápido', 'Não morre de velhice', 'Imune a doenças', 'Fome e fogo quase não ferem', 'Proteção divina contra a morte' + (this.g.tick - (u.wardT ?? -1e9) > DAY_TICKS * 2 ? ' (pronta)' : ' (recarregando)'), 'XP em dobro', '+30% de velocidade', 'Nunca foge', 'Inspira aliados próximos'].map(t => `<span class="chip">${t}</span>`).join('')}</div>` : ''}
        ${isApt(u) ? this.magicHtml(u) : ''}
        ${u.genes && u.race !== 'zombie' ? `<h4>Linhagem</h4><div class="lineage"><div class="lg-blood">${this.bloodBar(u)}<small>${esc(bloodText(u))}</small></div>${u.genes.dons.length ? `<div class="chips">${u.genes.dons.map(d => `<span class="chip don ${d === u.genes.mutation ? 'mut' : ''}" title="${esc(DONS[d]?.desc || '')}">${esc(DONS[d]?.name || d)}${d === u.genes.mutation ? ' ✧' : ''}</span>`).join('')}</div>` : ''}</div>` : ''}
        ${traits ? `<h4>Traços</h4><div class="chips">${traits}</div>` : ''}
        ${u.race !== 'zombie' ? `<h4>Pensamentos</h4><div class="chips">${thoughts || '<span class="muted">Nada em mente</span>'}</div>` : ''}`;
    } else if (tab === 'equip') {
      const slot = sl => { const it = u.equip?.[sl]; return `<div class="slot ${sl} ${it ? 'r' + it.rarity : 'empty'}" ${it ? `data-item="${u.id}:${sl}"` : ''}>${it ? `<img src="${itemIconURL(it)}" alt="">` : `<i>${SLOT_NAME[sl]}</i>`}</div>`; };
      const bag = (u.bag || []).map((it, i) => `<div class="slot r${it.rarity}" data-item="${u.id}:bag${i}"><img src="${itemIconURL(it)}" alt=""></div>`);
      while (bag.length < 6) bag.push('<div class="slot empty"></div>');
      body = `
        <div class="paperdoll">
          ${slot('helmet')}${slot('weapon')}
          <div class="doll"><canvas class="dollcv" width="96" height="96"></canvas></div>
          ${slot('shield')}${slot('armor')}${slot('trinket')}
        </div>
        <div class="muted center">Toque num item para ver detalhes</div>
        <h4>Mochila</h4><div class="bag">${bag.join('')}</div>
        <div class="coins">${ico('gold')} ${u.coins || 0} moedas</div>`;
    } else if (tab === 'hab') {
      body = `<div class="bars" style="margin-top:10px">${SKILLS.map(sk => this.bar(SKILL_LABEL[sk], (u.skills[sk] || 0) / 20 * 100, '#8fb8ff', Math.floor(u.skills[sk] || 0))).join('')}</div>`;
    } else {
      const partner = u.partner ? g.unitById(u.partner) : null;
      const children = u.children.map(id => g.unitById(id)).filter(Boolean);
      const rels = Object.entries(u.rel).map(([id, v]) => [g.unitById(+id), v]).filter(([o]) => o && !o.dead).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
      const relHtml = rels.map(([o, v]) => {
        let tagv = v > 60 ? 'Melhor amigo(a)' : v > 25 ? 'Amigo(a)' : v < -50 ? 'Rival' : v < -20 ? 'Desafeto' : 'Conhecido(a)';
        if (o.id === u.partner) tagv = 'Cônjuge'; else if (u.children.includes(o.id)) tagv = 'Filho(a)'; else if (u.parents.includes(o.id)) tagv = 'Pai/Mãe';
        return `<div class="li click" data-unit="${o.id}"><span>${esc(o.fullName)}</span><span class="muted">${tagv} (${v > 0 ? '+' : ''}${Math.round(v)})</span></div>`;
      }).join('');
      body = `
        ${partner || children.length ? `<h4>Família</h4><div class="list">${partner ? `<div class="li click" data-unit="${partner.id}"><span>${ico('heart')} ${esc(partner.fullName)}</span><span class="muted">${partner.dead ? 'falecido(a)' : 'cônjuge'}</span></div>` : ''}${children.map(c => `<div class="li click" data-unit="${c.id}"><span>${esc(c.fullName)}</span><span class="muted">${c.dead ? 'falecido(a)' : Math.floor(c.age) + ' anos'}</span></div>`).join('')}</div>` : ''}
        <div class="btns" style="margin-top:8px"><button class="btn" id="btn-tree">${ico('people')} Árvore genealógica</button></div>
        ${relHtml ? `<h4>Relações</h4><div class="list">${relHtml}</div>` : '<div class="muted" style="margin-top:10px">Ainda sem laços.</div>'}
        ${u.log.length ? `<h4>História</h4><div class="list">${u.log.slice(0, 14).map(l => `<div class="li"><span>${esc(l)}</span></div>`).join('')}</div>` : ''}`;
    }
    const canChoose = !u.dead && u.race !== 'zombie' && !u.isChild;
    return [u.fullName, head + body + `<div class="btns"><button class="btn" id="btn-follow">${this.follow === u ? 'Parar de seguir' : 'Seguir com a câmera'}</button>${canChoose ? `<button class="btn ${u.chosen ? '' : 'gold'}" id="btn-chosen">${u.chosen ? 'Retirar a bênção' : '✦ Tornar o Escolhido'}</button>` : ''}</div>`];
  }
  seg(label, v, color, txt) { return `<div class="seg-bar"><span>${label}</span><div class="bar hpseg"><b style="width:${Math.max(0, Math.min(100, v))}%;background:${color}"></b></div><em>${txt}</em></div>`; }

  // ---------- tooltip de item ----------
  findItem(ref) {
    const [uid, key] = ref.split(':');
    if (uid === 'k') { const k = this.g.kingdoms.get(this.g.colonyKid); return k?.armory.find(it => it.id === +key); }
    const u = this.g.unitById(+uid);
    if (!u) return null;
    if (key.startsWith('bag')) return u.bag?.[+key.slice(3)];
    return u.equip?.[key];
  }
  itemTooltipHtml(it) {
    const R = RARITY[it.rarity], M = MATERIALS[it.material];
    const line = (icon, v, name) => v ? `<div class="tt-stat">${ico(icon)}<b>+${v}</b> ${name}</div>` : '';
    const stars = Math.max(1, Math.min(5, Math.round((it.quality - 0.75) / 0.12)));
    return `<div class="tt" style="--rc:${R.color}">
      <div class="tt-head"><div class="tt-icon r${it.rarity}"><img src="${itemIconURL(it)}" alt=""></div>
        <div><div class="tt-name">${esc(it.name)}</div><div class="tt-type">${it.typeName && it.typeName !== it.name ? esc(it.typeName) + ' • ' : ''}${SLOT_NAME[it.slot]}</div><div class="tt-rar">${R.name}</div></div></div>
      <div class="tt-sep"></div>
      ${line('swords', it.atk, 'Ataque')}${line('shield', it.def, 'Defesa')}${line('heart', it.hp, 'Vida')}
      ${(it.parts || []).length ? `<div class="tt-parts">${it.parts.map(p => { const I = partInfo(it.base, p); return I ? `<div><span>${esc(I.def.name)}</span><b>${esc(partLabel(it.base, p))}</b></div>` : ''; }).join('')}</div>` : ''}
      ${it.ench ? `<div class="tt-ench" style="--ec:${SCHOOLS[it.ench.s].color}">✦ Encantamento ${esc(it.ench.name)} <small>${esc(it.slot === 'weapon' ? ENCH[it.ench.s].wdesc : ENCH[it.ench.s].adesc)}</small></div>` : ''}
      <div class="tt-q">Qualidade ${'<i class="on"></i>'.repeat(stars)}${'<i></i>'.repeat(5 - stars)}</div>
      <div class="tt-dur ${it.broken ? 'broken' : (it.dur ?? 100) < 50 ? 'low' : ''}"><span>${it.broken ? 'QUEBRADO — precisa de reparo' : 'Integridade'}</span><div class="bar"><b style="width:${it.broken ? 0 : Math.round(it.dur ?? 100)}%"></b></div><em>${it.broken ? '' : Math.round(it.dur ?? 100) + '%'}</em></div>
      ${it.kills || it.guards ? `<div class="tt-fame">${it.kills ? `${ico('skull')} <b>${it.kills}</b> abate${it.kills > 1 ? 's' : ''}` : ''}${it.guards ? ` ${ico('shield')} <b>${it.guards}</b> golpes aguentados` : ''}</div>` : ''}
      ${(it.hist || []).length ? `<div class="tt-hist"><div class="tt-hh">Feitos</div>${it.hist.slice(0, 5).map(h => `<div><small>${esc(h.d)}</small> ${esc(h.t)}</div>`).join('')}</div>` : ''}
      <div class="tt-flavor">“${esc(it.flavor || '')}”</div>
      <div class="tt-sep"></div>
      ${it.crafter ? `<div class="tt-maker">${ico('hammer')} Forjado por <b>${esc(it.crafter.name)}</b></div><div class="tt-sub">na Ferraria de ${esc(it.forge || '?')}${it.date ? ' • ' + esc(it.date) : ''}</div>` : `<div class="tt-maker">${ico('scroll')} ${esc(it.origin || 'Origem desconhecida')}</div>${it.date ? `<div class="tt-sub">${esc(it.date)}</div>` : ''}`}
      ${it.looter ? `<div class="tt-sub">Tomado em batalha por ${esc(it.looter)}</div>` : ''}
      <div class="tt-val">${ico('gold')} ${it.value} de valor • ${esc(M ? M.name : '')}</div>
    </div>`;
  }
  showTooltip(it, el) {
    const tt = $('#tooltip');
    tt.innerHTML = this.itemTooltipHtml(it);
    tt.classList.remove('hidden');
    const r = el.getBoundingClientRect(), tw = tt.offsetWidth, th = tt.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 10;
    if (y < 8) y = r.bottom + 10;
    x = Math.max(8, Math.min(innerWidth - tw - 8, x)); y = Math.max(8, Math.min(innerHeight - th - 8, y));
    tt.style.left = x + 'px'; tt.style.top = y + 'px';
    this.ttRef = el.dataset.item;
  }
  hideTooltip() { $('#tooltip').classList.add('hidden'); this.ttRef = null; }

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
      ${(b.type === 'hall' || b.type === 'storage') && k ? `<h4>Estoque do reino</h4>${this.stockHtml(k)}` : ''}
      ${b.type === 'smithy' && k ? this.armoryHtml(k) : ''}
      ${b.type === 'arcane' && k ? `<h4>Magos e aprendizes</h4><div class="list">${k.members.filter(m => isApt(m) && !m.isChild).map(m => `<div class="li click" data-unit="${m.id}"><span>${m.mage ? '✦ ' : ''}${esc(m.fullName)}</span><span class="muted">${m.mage ? SCHOOLS[m.mage.school].name : 'aprendiz'} • magia ${Math.floor(m.skills.magia || 0)}</span></div>`).join('') || '<div class="muted">Ninguém com sangue arcano.</div>'}</div><div class="muted" style="margin-top:4px">Cristais arcanos: ${Math.floor(k.stock.arcane || 0)}</div>` : ''}`];
  }
  stockHtml(k) {
    return `<div class="stock">${['food', 'wood', 'stone', 'iron', 'gold', 'copper', 'tin', 'coal', 'silver', 'gems', 'mithril', 'adamant', 'arcane'].filter(r => ['food', 'wood', 'stone', 'iron', 'gold'].includes(r) || (k.stock[r] || 0) >= 1).map(r => `<div title="${RES_NAMES[r]}">${ico(RES_ICON[r])}<b>${Math.floor(k.stock[r] || 0)}</b></div>`).join('')}</div>`;
  }
  armoryHtml(k) {
    const smith = this.g.unitById(k.smith);
    const items = (k.armory || []).map(it => `<div class="slot r${it.rarity}${it.broken ? ' broken' : ''}" data-item="k:${it.id}"><img src="${itemIconURL(it)}" alt=""></div>`).join('');
    return `<h4>Ferraria e arsenal</h4>
      <div class="li ${smith ? 'click' : ''}" ${smith ? `data-unit="${smith.id}"` : ''}><span>${ico('hammer')} ${smith ? esc(smith.fullName) : 'Sem ferreiro'}</span><span class="muted">${smith ? `Ferraria ${Math.floor(smith.skills.forja || 0)} • ${k.forged || 0} itens forjados` : (k.findBuilding('smithy') ? '' : 'construa uma ferraria')}</span></div>
      ${items ? `<div class="bag" style="margin-top:6px">${items}</div>` : '<div class="muted" style="margin-top:6px">Arsenal vazio.</div>'}`;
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
      ${k.id === this.g.colonyKid && (this.g.history || []).length > 1 ? `<div class="btns"><button class="btn" id="btn-charts">${ico('scroll')} Gráficos do reino</button></div>` : ''}
      <h4>Cidades</h4><div class="list">${k.towns.map(t => `<div class="li click" data-goto="${t.x * TILE},${t.y * TILE}"><span>${ico('house')} ${esc(t.name)}</span><span class="muted">raio ${t.r}</span></div>`).join('')}</div>
      <h4>Construções</h4><div class="chips">${Object.entries(counts).map(([t, n]) => `<span class="chip">${BUILDINGS[t].name} ×${n}</span>`).join('')}</div>
      ${this.armoryHtml(k)}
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
    this.updateChosenBtn();
    const pop = g.units.filter(u => !u.dead && u.isPerson && u.race !== 'zombie' && u.faction !== 'bandit').length;
    const ws = g.ws;
    const ks = ws ? [...ws.factions.values()].filter(f => !f.dead && f.kind === 'kingdom').length : [...g.kingdoms.values()].filter(k => !k.dead).length;
    const wars = ws && ws.local ? ws.local.wars.length : 0;
    $('#substats').innerHTML = `${ico('people')} ${pop} &nbsp;${ico('castle')} ${ks}${wars ? ` &nbsp;${ico('swords')} ${wars}` : ''} &nbsp;${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  }

  // botão do Escolhido: mostra quem é e leva a câmera até ele
  findChosen() {
    const g = this.g; if (!g.world) return null;
    const u = g.chosen(); if (u) return { u };
    const ws = g.ws;
    if (ws) { for (const t of ws.travelers) for (const d of t.units || []) if (d.chosen) return { away: d }; for (const gr of ws.groups) for (const d of gr.left || []) if (d.chosen) return { away: d }; }
    return null;
  }
  updateChosenBtn() {
    const btn = $('#chosen-btn'); if (!btn) return;
    const f = this.app.mode === 'local' ? this.findChosen() : null;
    btn.classList.toggle('hidden', !f); document.body.classList.toggle('has-chosen', !!f);
    if (!f) { this._chosenKey = null; return; }
    const u = f.u || f.away;
    const key = u.id + ':' + !!f.away + ':' + JSON.stringify(u.equip ? Object.values(u.equip).map(i => i.id) : []);
    $('#chosen-name').textContent = u.name;
    $('#chosen-sub').textContent = f.away ? 'Em viagem' : `Nv ${u.level || 1} • ${Math.ceil(u.hp)}/${u.maxHp}`;
    btn.classList.toggle('away', !!f.away);
    if (this._chosenKey !== key) { this._chosenKey = key; if (f.u) chars3d.portrait($('#chosen-cv'), specFor(f.u, this.g.kingdoms.get(f.u.kingdom)?.color), { px: 40 }); }
  }
  goToChosen() {
    const f = this.findChosen();
    if (!f) return;
    if (f.away) { this.toast(`${f.away.name} ${f.away.surname || ''} está viajando pelo mundo`, 'info'); return; }
    this.unitTab = 'ficha'; this.selectUnit(f.u, true); this.follow = f.u;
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
  openModal(html) { this.modalLocked = false; $('#modal-card').innerHTML = html; $('#modal').classList.remove('hidden'); }
  closeModal() { this.modalLocked = false; $('#modal').classList.add('hidden'); }
  magicHtml(u) {
    if (!u.mage) return `<h4>Magia</h4><div class="magic apprentice"><b>${u.skills.magia >= 1 ? 'Aprendiz arcano' : 'Sangue arcano adormecido'}</b><small>${this.g.kingdoms.get(u.kingdom)?.findBuilding('arcane') ? `Estudando na Torre Arcana • magia ${Math.floor(u.skills.magia || 0)}/3 para despertar` : 'Precisa de uma Torre Arcana (pedra, madeira e 3 cristais arcanos)'}</small></div>`;
    const S = SCHOOLS[u.mage.school], mm = maxMana(u), known = knownSpells(u);
    return `<h4>Magia</h4><div class="magic" style="--mc:${S.color}">
      <div class="mg-h"><b>${esc(S.mage[u.sex === 'f' ? 1 : 0])}</b><small>${S.name} • magia ${Math.floor(u.skills.magia || 0)}</small></div>
      <div class="mg-mana"><span>Mana</span><div class="bar"><b style="width:${Math.round(u.mage.mana / mm * 100)}%"></b></div><em>${Math.floor(u.mage.mana)}/${mm}</em></div>
      <div class="mg-spells">${Object.entries(SPELLS).filter(([, s]) => s.school === u.mage.school).map(([k, s]) => `<span class="${known.includes(k) ? 'on' : ''}">${esc(s.name)}<small>${known.includes(k) ? `${s.mana} mana` : `magia ${s.min}`}</small></span>`).join('')}</div>
    </div>`;
  }
  bloodBar(u) {
    const COL = { human: '#e0b070', elf: '#9be3b0', orc: '#6c9b3a', dwarf: '#c08a5a', lizard: '#4aa0a0', zombie: '#7f998e' };
    return `<div class="lg-bar">${Object.entries(u.genes.blood).sort((a, b) => b[1] - a[1]).map(([r, v]) => `<b style="width:${v * 100}%;background:${COL[r] || '#999'}"></b>`).join('')}</div>`;
  }
  chosenJourneyHtml(u) {
    const p = u.prophecy, n = this.g.nemesis;
    const pct = p ? Math.round(p.prog / p.goal * 100) : 0;
    return `<h4>Jornada do Escolhido</h4>
      <div class="journey">
        <div class="jr-row"><span class="jr-k">Ascensão</span><b class="jr-asc">${'✦'.repeat(u.ascension || 0) || '—'}</b></div>
        ${p ? `<div class="jr-proph"><small>Profecia</small><b>${esc(p.text)}</b><div class="bar"><b style="width:${pct}%"></b></div><em>${p.type === 'level' ? `nível ${p.prog}/${p.goal}` : `${p.prog}/${p.goal}`}</em></div>` : ''}
        ${n ? `<div class="jr-nem ${n.defeated ? 'done' : ''}"><small>Nêmesis</small><b>${esc(n.name)} ${esc(n.title)}</b><em>${n.defeated ? 'Derrotado(a)' : `Nível ${n.level} • ${n.encounters} encontro${n.encounters === 1 ? '' : 's'} • só cai pelas mãos do Escolhido`}</em></div>` : ''}
        ${(u.feats || []).length ? `<div class="jr-feats">${u.feats.map(f => `<div>✦ ${esc(f.t)} <small>${esc(f.d)}</small></div>`).join('')}</div>` : ''}
      </div>`;
  }

  // ---------- árvore genealógica ----------
  openFamilyTree(id) {
    const g = this.g, P = i => g.person(i);
    const me = P(id); if (!me) return;
    const ids = a => [...new Set((a || []).filter(Boolean))];
    const parents = ids(me.parents);
    const grand = ids(parents.flatMap(p => P(p)?.parents || []));
    const all = [...g.units.filter(u => u.isPerson), ...Object.values(g.lineage || {})];
    const sibs = ids(all.filter(o => o.id !== me.id && parents.length && (o.parents || []).some(p => parents.includes(p))).map(o => o.id));
    const kids = ids(me.children);
    const grandkids = ids(kids.flatMap(c => P(c)?.children || []));
    const partner = me.partner && P(me.partner) ? me.partner : 0;
    const card = (i, cls = '') => {
      const p = P(i); if (!p) return '';
      const live = g.unitById(i) && !g.unitById(i).dead;
      const e = g.lineage?.[i];
      const age = live ? Math.floor(g.unitById(i).age) : e?.age;
      const anos = n => `${n} ano${n === 1 ? '' : 's'}`;
      const sub = live ? anos(age) : `† ${esc(e?.died || '?')}${age !== undefined ? ` • ${anos(age)}` : ''}`;
      return `<div class="ft-card ${cls} ${live ? '' : 'dead'} ${p.chosen ? 'chosen' : ''}" data-ft="${i}">${live ? `<canvas width="44" height="44" data-ftc="${i}"></canvas>` : `<i class="ft-grave"></i>`}<b>${esc(p.name)}</b><small>${esc(p.surname || '')}</small><em>${esc(p.genes ? lineageName(p) : (RACE_SING[p.race] || p.race))} • ${sub}</em></div>`;
    };
    const row = (label, list, cls) => list.length ? `<div class="ft-label">${label}</div><div class="ft-row">${list.map(i => card(i, cls)).join('')}</div>` : '';
    const self = `<div class="ft-label">${esc(me.name)} ${partner ? '& cônjuge' : ''}${sibs.length ? ' • irmãos' : ''}</div><div class="ft-row">${card(me.id, 'me')}${partner ? `<span class="ft-heart">${ico('heart')}</span>` + card(partner) : ''}${sibs.length ? '<span class="ft-sep"></span>' + sibs.map(i => card(i, 'sib')).join('') : ''}</div>`;
    const live = g.unitById(me.id) && !g.unitById(me.id).dead;
    this.openModal(`<div class="ftree"><h2>Árvore de ${esc(me.name)} ${esc(me.surname || '')}</h2>
      <div class="muted" style="margin:-4px 0 8px">Toque em alguém para ver a família dele(a)</div>
      ${row('Avós', grand)}${row('Pais', parents)}${self}${row('Filhos', kids)}${row('Netos', grandkids)}
      ${!parents.length && !kids.length && !partner && !sibs.length ? '<div class="muted" style="margin:12px 0">Ainda sem família registrada.</div>' : ''}
      <div class="st-btns">${live ? '<button class="btn" id="ft-sheet">Ver ficha</button>' : ''}<button class="btn primary" id="ft-close">Fechar</button></div></div>`);
    const mc = $('#modal-card');
    mc.querySelectorAll('[data-ftc]').forEach(cv => { const u = g.unitById(+cv.dataset.ftc); if (u) chars3d.portrait(cv, specFor(u, g.kingdoms.get(u.kingdom)?.color), { px: 44 }); });
    mc.querySelectorAll('[data-ft]').forEach(el => el.addEventListener('click', () => { if (+el.dataset.ft !== me.id) this.openFamilyTree(+el.dataset.ft); }));
    $('#ft-close').onclick = () => this.closeModal();
    const sb = $('#ft-sheet'); if (sb) sb.onclick = () => { this.closeModal(); this.unitTab = 'social'; this.selectUnit(g.unitById(me.id), true); };
  }

  // ---------- gráficos do reino (uma série por vez) ----------
  openCharts(metric = this.chartMetric || 'pop') {
    this.chartMetric = metric;
    const M = [['pop', 'População'], ['soldiers', 'Soldados'], ['food', 'Comida'], ['wood', 'Madeira'], ['stone', 'Pedra'], ['metal', 'Metais'], ['gold', 'Ouro'], ['mood', 'Humor médio'], ['gear', 'Itens forjados']];
    const h = this.g.history || [];
    const vals = h.map(e => e[metric] ?? 0);
    const last = vals[vals.length - 1] ?? 0, first = vals[0] ?? 0, peak = Math.max(0, ...vals);
    const delta = last - first;
    const name = M.find(m => m[0] === metric)[1];
    this.openModal(`<div class="charts"><h2>${ico('castle')} Histórico do reino</h2>
      <div class="filters ch-tabs">${M.map(([id, n]) => `<button data-chm="${id}" class="${id === metric ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="ch-hero"><div><small>${name} agora</small><b>${last}</b></div><div><small>Desde o início</small><b class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : ''}${delta}</b></div><div><small>Recorde</small><b>${peak}</b></div></div>
      <div class="ch-wrap"><canvas id="chart-cv"></canvas><div id="chart-tip" class="hidden"></div></div>
      <div class="muted" style="font-size:12px;margin-top:4px">${h.length} dias registrados • toque e arraste no gráfico para ver cada dia</div>
      <div class="st-btns"><button class="btn primary" id="ch-close">Fechar</button></div></div>`);
    $('#modal-card').querySelectorAll('[data-chm]').forEach(b => b.addEventListener('click', () => this.openCharts(b.dataset.chm)));
    $('#ch-close').onclick = () => this.closeModal();
    this.drawChart($('#chart-cv'), h, metric, name);
  }
  drawChart(cv, h, metric, name) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const Wc = cv.parentElement.clientWidth, Hc = 200;
    cv.width = Wc * dpr; cv.height = Hc * dpr; cv.style.width = Wc + 'px'; cv.style.height = Hc + 'px';
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const pad = { l: 34, r: 10, t: 10, b: 22 };
    const vals = h.map(e => e[metric] ?? 0);
    const max = Math.max(1, ...vals);
    // passo redondo (1, 2, 5 × 10ⁿ) para umas 4 linhas de grade
    const raw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 5, 10].map(m => m * mag).find(v => v >= raw);
    const ticks = Math.ceil(max / step), niceMax = ticks * step;
    const X = i => pad.l + (Wc - pad.l - pad.r) * (h.length < 2 ? 0.5 : i / (h.length - 1));
    const Y = v => Hc - pad.b - (Hc - pad.t - pad.b) * (v / niceMax);
    const draw = (hi = -1) => {
      ctx.clearRect(0, 0, Wc, Hc);
      ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#9a907e'; ctx.textAlign = 'right';
      for (let k = 0; k <= ticks; k++) { const v = step * k, y = Y(v); ctx.strokeStyle = 'rgba(255,240,210,0.07)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pad.l, y + 0.5); ctx.lineTo(Wc - pad.r, y + 0.5); ctx.stroke(); ctx.fillText(Math.round(v), pad.l - 6, y + 4); }
      // anos no eixo x
      ctx.textAlign = 'center';
      let lastYear = null;
      h.forEach((e, i) => { const yr = (e.date || '').split(' ')[0]; if (yr !== lastYear) { lastYear = yr; const x = X(i); ctx.strokeStyle = 'rgba(255,240,210,0.05)'; ctx.beginPath(); ctx.moveTo(x + 0.5, pad.t); ctx.lineTo(x + 0.5, Hc - pad.b); ctx.stroke(); ctx.fillText(yr.replace('A', 'Ano '), Math.min(Wc - 24, Math.max(pad.l + 18, x)), Hc - 6); } });
      if (h.length < 2) return;
      // área suave + linha de 2px
      const gr = ctx.createLinearGradient(0, pad.t, 0, Hc - pad.b); gr.addColorStop(0, 'rgba(224,160,64,0.28)'); gr.addColorStop(1, 'rgba(224,160,64,0)');
      ctx.beginPath(); ctx.moveTo(X(0), Y(0)); vals.forEach((v, i) => ctx.lineTo(X(i), Y(v))); ctx.lineTo(X(vals.length - 1), Y(0)); ctx.closePath(); ctx.fillStyle = gr; ctx.fill();
      ctx.beginPath(); vals.forEach((v, i) => i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))); ctx.strokeStyle = '#e0a040'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
      const li = hi >= 0 ? hi : vals.length - 1;
      if (hi >= 0) { ctx.strokeStyle = 'rgba(255,240,210,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(hi) + 0.5, pad.t); ctx.lineTo(X(hi) + 0.5, Hc - pad.b); ctx.stroke(); }
      ctx.fillStyle = '#1c1712'; ctx.beginPath(); ctx.arc(X(li), Y(vals[li]), 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e0a040'; ctx.beginPath(); ctx.arc(X(li), Y(vals[li]), 4, 0, Math.PI * 2); ctx.fill();
    };
    draw();
    const tip = $('#chart-tip');
    const pick = e => {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left;
      const i = Math.max(0, Math.min(h.length - 1, Math.round((x - pad.l) / (Wc - pad.l - pad.r) * (h.length - 1))));
      draw(i);
      tip.innerHTML = `<small>${esc(h[i].date || '')}</small><b>${vals[i]}</b> ${esc(name.toLowerCase())}`;
      tip.classList.remove('hidden');
      tip.style.left = Math.max(0, Math.min(Wc - tip.offsetWidth, X(i) - tip.offsetWidth / 2)) + 'px';
      tip.style.top = Math.max(0, Y(vals[i]) - 46) + 'px';
    };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pick(e); });
    cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) pick(e); });
    cv.addEventListener('pointerleave', () => { tip.classList.add('hidden'); draw(); });
  }

  // carta de história: texto, retratos 3D dos envolvidos e botões de escolha
  openStory({ title, kicker = '', html, units = [], buttons = [], locked = false }) {
    const card = u => `<div class="st-unit"><canvas width="64" height="64" data-su="${u.id}"></canvas><b>${esc(u.name)}</b><small>${esc(u.genes ? lineageName(u) : (RACE_SING[u.race] || u.race))} • ${Math.floor(u.age)} anos</small>${(u.traits || []).length ? `<em>${u.traits.slice(0, 2).map(t => esc(TRAITS[t]?.name || t)).join(', ')}</em>` : ''}</div>`;
    this.openModal(`<div class="story">${kicker ? `<div class="st-kicker">${esc(kicker)}</div>` : ''}<h2>${esc(title)}</h2>
      ${units.length ? `<div class="st-units">${units.map(card).join('')}</div>` : ''}
      <p class="st-text">${html}</p>
      <div class="st-btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-sb="${i}">${esc(b.label)}</button>`).join('')}</div></div>`);
    this.modalLocked = locked;
    for (const u of units) { const cv = $('#modal-card').querySelector(`[data-su="${u.id}"]`); if (cv) chars3d.portrait(cv, specFor(u, this.g.kingdoms.get(u.kingdom)?.color), { px: 64 }); }
    $('#modal-card').querySelectorAll('[data-sb]').forEach(el => el.addEventListener('click', () => { const b = buttons[+el.dataset.sb]; this.closeModal(); b.fn && b.fn(); }));
  }
  openMenu() {
    const a = this.app;
    this.openModal(`<h2>Menu</h2>
      <div class="menu-list">
        <button id="m-save">${ico('disk')} Salvar mundo</button>
        <button id="m-load">${ico('folder')} Carregar último save</button>
        <button id="m-new">${ico('globe')} Novo mundo</button>
        <label class="toggle"><span>${ico('speaker')} Som</span> <input type="checkbox" id="m-sound" ${a.game.sfx.enabled ? 'checked' : ''}></label>
        <label class="toggle"><span>${ico('swords')} Câmera segue combates</span> <input type="checkbox" id="m-ccam" ${a.combatCam ? 'checked' : ''}></label>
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
    $('#m-ccam').onchange = e => { try { localStorage.setItem('va-combatcam', e.target.checked ? '1' : '0'); } catch (_) {} if (!e.target.checked) { a.combatFollow = null; a.ui.follow = null; a.setCinema(false); } };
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
