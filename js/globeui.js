import { MKIND, mFull, allied, roadLevel, makeAlliance, breakAlliance } from './legends.js';
import { SCENARIOS } from './stories.js';
// Visão do planeta: globo girável com facções, viajantes, guerras e ações sobre outras civilizações.
import { GlobeView, BIOMES } from './planet.js';
import { icon, ico } from './icons.js';
import { RACES } from './config.js';
import { KIND_NAME } from './worldsim.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const RACE_NAME = { human: 'Humanos', elf: 'Elfos', orc: 'Orcs', dwarf: 'Anões', lizard: 'Povo-Lagarto', bandit: 'Bandidos', zombie: 'Mortos-vivos' };
const TRAV_ICON = { raid: 'swords', caravan: 'chest', envoy: 'scroll', expedition: 'swords', return: 'chest' };

export class GlobeUI {
  constructor(app) {
    this.app = app;
    this.view = new GlobeView();
    this.sel = -1;
    this.choose = null; // { race } quando o jogador está escolhendo onde fundar
    this.ownerKey = null;
    this.owner = new Map();
  }
  get ws() { return this.app.ws; }
  get cv() { return this.app.renderer.cv; }

  ownerMap() {
    const ws = this.ws, P = ws.planet;
    const key = [...ws.factions.values()].filter(f => !f.dead).map(f => f.id + ':' + f.tile + f.color).join('|');
    if (key === this.ownerKey) return this.owner;
    this.ownerKey = key;
    this.owner = new Map();
    for (const f of ws.factions.values()) {
      if (f.dead) continue;
      this.owner.set(f.tile, f);
      if (f.kind === 'kingdom') for (const n of P.nb[f.tile]) if (!this.owner.has(n) && P.isLand(n)) this.owner.set(n, f);
    }
    this.view.dirty = true;
    return this.owner;
  }
  colorOf(i) {
    const P = this.ws.planet, f = this.owner.get(i);
    const base = BIOMES[P.biome[i]].color;
    if (!f || f.kind !== 'kingdom') return base;
    return mix(base, f.color, f.tile === i ? 0.75 : 0.4);
  }

  draw(dt, time) {
    const ctx = this.cv.getContext('2d'), W = this.cv.width, H = this.cv.height;
    const ws = this.ws, P = ws.planet, dpr = this.app.renderer.dpr;
    this.ownerMap();
    const panelUp = this.app.ui.view && W < H * 1.1;
    const tcy = panelUp ? 0.3 : 0.5;
    this.view.cy += (tcy - this.view.cy) * 0.2;
    this.view.draw(ctx, P, W, H, i => this.colorOf(i), time);
    // tile selecionado
    if (this.sel >= 0) this.outline(ctx, this.sel, W, H, '#ffe14a', 2 * dpr);
    const lf = ws.local;
    // estradas entre reinos (trilha, estrada, pavimentada)
    for (const r of Object.values(ws.roads || {})) {
      if (!r.lvl) continue;
      const a = ws.factions.get(r.a), b = ws.factions.get(r.b);
      if (!a || !b || a.dead || b.dead) continue;
      if (r.lvl === 1) ctx.setLineDash([2 * dpr, 3 * dpr]);
      if (r.lvl === 3) this.arc(ctx, a.tile, b.tile, W, H, 'rgba(40,30,20,0.6)', dpr * 3.6);
      this.arc(ctx, a.tile, b.tile, W, H, ['', 'rgba(200,170,120,0.75)', 'rgba(220,190,130,0.9)', 'rgba(236,228,210,0.95)'][r.lvl], dpr * [0, 1.2, 1.8, 2.2][r.lvl]);
      ctx.setLineDash([]);
    }
    // alianças: fio dourado
    for (const [key] of Object.entries(ws.alliances || {})) {
      const [ia, ib] = key.split('-').map(Number); const a = ws.factions.get(ia), b = ws.factions.get(ib);
      if (!a || !b || a.dead || b.dead) continue;
      ctx.setLineDash([1 * dpr, 4 * dpr]); this.arc(ctx, a.tile, b.tile, W, H, 'rgba(255,215,80,0.95)', dpr * 2.2); ctx.setLineDash([]);
    }
    // linhas de guerra
    ctx.setLineDash([4 * dpr, 4 * dpr]);
    for (const f of ws.factions.values()) {
      if (f.dead) continue;
      for (const eid of f.wars) {
        if (eid < f.id) continue;
        const e = ws.factions.get(eid);
        if (!e || e.dead || P.tileDist(f.tile, e.tile) > 22) continue;
        if (f.kind !== 'kingdom' && e.kind !== 'kingdom') continue;
        this.arc(ctx, f.tile, e.tile, W, H, (f.local || e.local) ? 'rgba(255,70,60,0.85)' : 'rgba(255,90,80,0.35)', dpr * ((f.local || e.local) ? 1.6 : 1));
      }
    }
    ctx.setLineDash([]);
    // viajantes
    for (const t of ws.travelers) {
      const p = P.slerp(t.a, t.b, t.t);
      const [x, y, z] = this.view.project(p, W, H);
      if (z <= 0.05) continue;
      this.arc(ctx, null, t.b, W, H, t.kind === 'raid' || t.mission === 'war' ? 'rgba(255,80,70,0.6)' : 'rgba(255,240,180,0.45)', dpr, p);
      const s = 16 * dpr;
      ctx.drawImage(icon(t.mission === 'dungeon' ? 'dungeon' : TRAV_ICON[t.kind] || (t.mission === 'settle' ? 'people' : 'chest')), Math.round(x - s / 2), Math.round(y - s / 2), s, s);
    }
    // masmorras
    for (const d of ws.dungeons) {
      const [x, y, z] = this.view.project(P.pos[d.tile], W, H);
      if (z <= 0.05) continue;
      const s = 18 * dpr * Math.min(1.4, 0.8 + this.view.zoom * 0.25);
      ctx.globalAlpha = d.cleared ? 0.45 : 1;
      ctx.drawImage(icon('dungeon'), Math.round(x - s / 2), Math.round(y - s), s, s);
      ctx.globalAlpha = 1;
      if (this.sel === d.tile || this.view.zoom > 2) { ctx.font = `${Math.round(10 * dpr)}px 'Pixelify Sans', sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(10,12,20,0.75)'; const tw = ctx.measureText(d.name).width; ctx.fillRect(x - tw / 2 - 3 * dpr, y + 2 * dpr, tw + 6 * dpr, 13 * dpr); ctx.fillStyle = '#ff9a7a'; ctx.fillText(d.name, x, y + 12 * dpr); }
    }
    // monstros lendários
    for (const m of ws.monsters || []) {
      if (m.dead || m.state === 'visiting') continue;
      const pos = m.state === 'move' ? P.slerp(m.a, m.b, m.t) : P.pos[m.tile];
      const [x, y, z] = this.view.project(pos, W, H);
      if (z <= 0.05) continue;
      const s = 20 * dpr * Math.min(1.4, 0.8 + this.view.zoom * 0.25), pulse = 0.5 + Math.sin(time / 250) * 0.5;
      if (m.state === 'move') this.arc(ctx, null, m.b, W, H, 'rgba(255,60,60,0.35)', dpr, pos);
      ctx.fillStyle = `rgba(255,40,30,${0.25 + pulse * 0.25})`; ctx.beginPath(); ctx.arc(x, y - s / 2, s * 0.75, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 1.5 * dpr; ctx.beginPath(); ctx.arc(x, y - s / 2, s * 0.62, 0, Math.PI * 2); ctx.stroke();
      ctx.drawImage(icon(MKIND[m.kind].icon), Math.round(x - s / 2), Math.round(y - s), s, s);
      if (this.sel === m.tile || this.view.zoom > 1.8) { ctx.font = `${Math.round(10 * dpr)}px 'Pixelify Sans', sans-serif`; ctx.textAlign = 'center'; const tw = ctx.measureText(m.name).width; ctx.fillStyle = 'rgba(30,6,6,0.8)'; ctx.fillRect(x - tw / 2 - 3 * dpr, y + 2 * dpr, tw + 6 * dpr, 13 * dpr); ctx.fillStyle = '#ff8a7a'; ctx.fillText(m.name, x, y + 12 * dpr); }
    }
    // assentamentos
    ctx.textAlign = 'center';
    for (const f of ws.factions.values()) {
      if (f.dead) continue;
      const [x, y, z] = this.view.project(P.pos[f.tile], W, H);
      if (z <= 0.05) continue;
      const s = (f.local ? 26 : 20) * dpr * Math.min(1.4, 0.8 + this.view.zoom * 0.25);
      const img = f.kind === 'bandits' ? icon('skull') : f.kind === 'undead' ? icon('person:zombie') : icon('castle');
      if (f.kind === 'kingdom') { ctx.fillStyle = f.color; ctx.fillRect(Math.round(x - s / 2 - dpr), Math.round(y - s - dpr), Math.round(s + 2 * dpr), Math.round(s + 2 * dpr)); ctx.fillStyle = '#1a1410'; ctx.fillRect(Math.round(x - s / 2), Math.round(y - s), Math.round(s), Math.round(s)); }
      ctx.drawImage(img, Math.round(x - s / 2), Math.round(y - s), s, s);
      if (f.local) ctx.drawImage(icon('crown'), Math.round(x - s * 0.35), Math.round(y - s * 1.55), s * 0.7, s * 0.7);
      if (f.local || this.view.zoom > 1.6 || this.sel === f.tile) {
        ctx.font = `${Math.round(11 * dpr)}px 'Pixelify Sans', sans-serif`;
        const tw = ctx.measureText(f.name).width;
        ctx.fillStyle = 'rgba(10,12,20,0.75)'; ctx.fillRect(x - tw / 2 - 4 * dpr, y + 2 * dpr, tw + 8 * dpr, 15 * dpr);
        ctx.fillStyle = f.local ? '#ffe14a' : '#ece6d6'; ctx.fillText(f.name, x, y + 13 * dpr);
      }
    }
    if (this.choose) {
      ctx.font = `${Math.round(15 * dpr)}px 'Pixelify Sans', sans-serif`;
      ctx.fillStyle = 'rgba(10,12,20,0.8)';
      const msg = 'Toque num lugar para sua civilização nascer';
      const tw = ctx.measureText(msg).width;
      ctx.fillRect(W / 2 - tw / 2 - 12 * dpr, 70 * dpr, tw + 24 * dpr, 28 * dpr);
      ctx.fillStyle = '#ffe14a'; ctx.fillText(msg, W / 2, 89 * dpr);
    }
  }
  outline(ctx, i, W, H, col, lw) {
    const P = this.ws.planet;
    const poly = P.poly[i];
    ctx.beginPath();
    let ok = true;
    poly.forEach((v, k) => { const [x, y, z] = this.view.project(v, W, H); if (z < 0) ok = false; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    if (!ok) return;
    ctx.closePath(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
  }
  arc(ctx, a, b, W, H, col, lw, start = null) {
    const P = this.ws.planet;
    ctx.strokeStyle = col; ctx.lineWidth = lw;
    ctx.beginPath();
    let pen = false;
    const pa = start || P.pos[a], pb = P.pos[b];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      const v = [pa[0] * (1 - t) + pb[0] * t, pa[1] * (1 - t) + pb[1] * t, pa[2] * (1 - t) + pb[2] * t];
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      const [x, y, z] = this.view.project([v[0] / l * 1.01, v[1] / l * 1.01, v[2] / l * 1.01], W, H);
      if (z < 0) { pen = false; continue; }
      if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
    }
    ctx.stroke();
  }

  // ---------- entrada ----------
  drag(dx, dy) {
    const v = this.view, k = 0.006 / v.zoom;
    v.yaw -= dx * k * this.app.renderer.dpr; v.pitch = Math.max(-1.4, Math.min(1.4, v.pitch + dy * k * this.app.renderer.dpr));
    v.dirty = true;
  }
  zoom(f) { const v = this.view; v.zoom = Math.max(0.7, Math.min(4, v.zoom * f)); v.dirty = true; }
  tap(sx, sy) {
    const dpr = this.app.renderer.dpr;
    const i = this.view.pick(this.ws.planet, sx * dpr, sy * dpr, this.cv.width, this.cv.height);
    if (i < 0) return;
    this.sel = i;
    this.app.ui.openPanel('globe', i);
  }
  focusTile(i) { this.view.lookAt(this.ws.planet, i); this.sel = i; }

  // ---------- painel ----------
  panel(i) {
    const ws = this.ws, P = ws.planet, lf = ws.local;
    const b = BIOMES[P.biome[i]];
    const f = [...ws.factions.values()].find(x => !x.dead && x.tile === i);
    const dg = ws.dungeons.find(d => d.tile === i);
    const days = lf ? (P.tileDist(lf.tile, i) * 260 / 1200).toFixed(1) : '?';
    let html = `<div class="list">
      <div class="li"><span>Bioma</span><span>${b.name}</span></div>
      <div class="li"><span>Temperatura</span><span>${tempTxt(P.temp[i])}</span></div>
      <div class="li"><span>Chuvas</span><span>${P.rain[i] > 0.66 ? 'Abundantes' : P.rain[i] > 0.33 ? 'Moderadas' : 'Escassas'}</span></div>
      ${lf && !this.choose ? `<div class="li"><span>Distância</span><span>${days} dias de viagem</span></div>` : ''}
    </div>`;
    let title = b.name;
    const btns = [];
    const mon = (ws.monsters || []).find(m => !m.dead && m.state !== 'visiting' && (m.tile === i || (m.state === 'move' && m.b === i)));
    if (mon && !this.choose) {
      const away = ws.travelers.some(t => t.monster === mon.id) || ws.groups.some(gr => gr.monster === mon.id);
      html = `<div class="mon-card"><div class="mon-h">${ico(MKIND[mon.kind].icon)}<div><b>${esc(mFull(mon))}</b><small>Monstro lendário • ${mon.state === 'move' ? 'em movimento' : 'descansando'}</small></div></div>
        <div class="mon-hp"><div class="bar"><b style="width:${Math.max(0, mon.hp / mon.maxHp * 100)}%"></b></div><em>${Math.max(0, Math.round(mon.hp))}/${mon.maxHp}</em></div>
        <div class="mon-st"><span>Poder <b>${mon.power}</b></span><span>Vítimas <b>${mon.kills}</b></span></div></div>` + html;
      if (lf && !away) btns.push(`<button class="btn primary" data-act="hunt" data-mid="${mon.id}">${ico('swords')} Caçar ${esc(mon.name)}</button>`);
      else if (away) html += '<div class="muted" style="margin-top:6px">Nossos caçadores estão a caminho.</div>';
    }
    if (this.choose) {
      title = 'Fundar civilização';
      if (P.habitable(i) && !f) {
        html += `<h4>Raça</h4><div class="filters">${['human', 'elf', 'orc', 'dwarf', 'lizard'].map(r => `<button data-race="${r}" class="${this.choose.race === r ? 'on' : ''}">${ico('person:' + r)} ${RACE_NAME[r]}</button>`).join('')}</div>`;
        html += `<h4>Cenário</h4><div class="scen">${SCENARIOS.map(s => `<button data-scen="${s.id}" class="${(this.choose.scen || 'vila') === s.id ? 'on' : ''}"><i>${s.diff}</i><b>${s.name} • ${s.pop} colono${s.pop > 1 ? 's' : ''}</b><small>${s.blurb}</small></button>`).join('')}</div>`;
        btns.push(`<button class="btn primary" data-act="found">${ico('castle')} Fundar aqui</button>`);
      } else html += `<div class="muted" style="margin-top:8px">${f ? 'Já existe um povo aqui.' : 'Lugar inóspito demais para uma civilização.'}</div>`;
    } else if (f) {
      title = f.name;
      const rel = lf && f !== lf ? Math.round(ws.getRel(f, lf)) : null;
      const war = lf && ws.atWar(f, lf);
      html = `<div class="row" style="gap:8px;flex-wrap:wrap">${f.kind === 'kingdom' ? `<span class="kchip"><i style="background:${f.color}"></i>${RACE_NAME[f.race]}</span>` : `<span class="kchip">${KIND_NAME[f.kind]}</span>`}${f.local ? `<span class="kchip">${ico('crown')} Observada agora</span>` : ''}</div>` + html;
      html += `<h4>Povo</h4><div class="list">
        <div class="li"><span>${ico('people')} População</span><span>${f.pop}</span></div>
        <div class="li"><span>${ico('swords')} Guerreiros</span><span>${f.soldiers}</span></div>
        <div class="li"><span>${ico('gold')} Riqueza</span><span>${f.wealth}</span></div>
        ${rel !== null ? `<div class="li"><span>Relação conosco</span><span>${war ? ico('swords') + ' GUERRA' : rel > 30 ? ico('heart') + ' Amigável' : rel < -30 ? ico('anger') + ' Hostil' : 'Neutra'} (${rel})</span></div>` : ''}
        ${lf && f !== lf && allied(ws, f, lf) ? `<div class="li"><span>${ico('flag')} Aliança</span><span style="color:#ffd84a">Aliados</span></div>` : ''}
        ${lf && f !== lf && roadLevel(ws, f.id, lf.id) ? `<div class="li"><span>Ligação</span><span>${['', 'Trilha', 'Estrada', 'Estrada pavimentada'][roadLevel(ws, f.id, lf.id)]}</span></div>` : ''}
        ${f.wars.length ? `<div class="li"><span>Em guerra com</span><span>${f.wars.map(id => esc(ws.factions.get(id)?.name || '?')).slice(0, 4).join(', ')}</span></div>` : ''}
      </div>`;
      if (f.local) btns.push(`<button class="btn primary" data-act="local">${ico('house')} Ver a colônia</button>`);
      else {
        if (f.kind === 'kingdom') btns.push(`<button class="btn primary" data-act="observe">${ico('inspect')} Observar esta civilização</button>`);
        if (lf && f.kind === 'kingdom' && !war) btns.push(`<button class="btn" data-act="trade">${ico('chest')} Enviar caravana</button>`);
        if (lf && f.kind === 'kingdom' && !war) btns.push(allied(ws, f, lf) ? `<button class="btn" data-act="unally">${ico('flag')} Romper aliança</button>` : `<button class="btn" data-act="ally">${ico('flag')} Propor aliança</button>`);
        if (lf) btns.push(`<button class="btn" data-act="army">${ico('swords')} Enviar exército</button>`);
        html += `<h4>Poderes divinos</h4>`;
        if (lf && f.kind === 'kingdom') btns.push(war ? `<button class="btn" data-act="peace">${ico('flag')} Impor paz</button>` : `<button class="btn" data-act="war">${ico('swords')} Semear guerra</button>`);
        if (lf) btns.push(`<button class="btn" data-act="raid">${ico('alert')} Forçar ataque contra nós</button>`);
        if (lf && f.kind === 'kingdom') btns.push(`<button class="btn" data-act="caravan">${ico('chest')} Atrair caravana</button>`);
        btns.push(`<button class="btn" data-act="smite">${ico('meteor')} Cataclismo</button>`);
      }
    } else if (dg) {
      title = dg.name;
      const lf2 = ws.local;
      const away = ws.travelers.some(t => t.dungeon === dg.id) || ws.groups.some(gr => gr.dungeon === dg.id);
      html = `<div class="row" style="gap:8px"><span class="kchip">${ico('dungeon')} Masmorra</span><span class="kchip">${'<span class="star on"></span>'.repeat(dg.level)}${'<span class="star"></span>'.repeat(Math.max(0, 6 - dg.level))}</span></div>` + html;
      html += `<h4>Exploração</h4><div class="list">
        <div class="li"><span>Situação</span><span>${dg.cleared ? 'Saqueada (por enquanto)' : 'Inexplorada'}</span></div>
        <div class="li"><span>Salões</span><span>${dg.rooms}</span></div>
        <div class="li"><span>Habitantes</span><span>${esc(dg.mobs.join(', '))}</span></div>
        <div class="li"><span>Guardião</span><span>${esc(dg.boss)}</span></div>
        <div class="li"><span>Expedições</span><span>${dg.visits}${away ? ' (uma a caminho)' : ''}</span></div>
      </div>`;
      if (lf2 && !dg.cleared && !away) btns.push(`<button class="btn primary" data-act="dungeon">${ico('swords')} Enviar aventureiros</button>`);
    } else if (P.habitable(i)) {
      btns.push(`<button class="btn" data-act="godfound">${ico('sparkle')} Criar um novo povo aqui</button>`);
    }
    if (ws.news.length && !this.choose) html += `<h4>Notícias do mundo</h4><div class="list">${ws.news.slice(0, 5).map(n => `<div class="li"><span>${esc(n.text)}</span></div>`).join('')}</div>`;
    html += `<div class="btns">${btns.join('')}</div>`;
    return [title, html, f];
  }
  bindPanel(body, i, f) {
    const app = this.app, ws = this.ws, g = app.game, lf = ws.local;
    body.querySelectorAll('[data-race]').forEach(b => b.addEventListener('click', () => { this.choose.race = b.dataset.race; app.ui.render(true); }));
    body.querySelectorAll('[data-scen]').forEach(b => b.addEventListener('click', () => { this.choose.scen = b.dataset.scen; app.ui.render(true); }));
    body.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.act;
      const k = g && g.kingdoms.get(g.colonyKid);
      if (a === 'found') { app.foundColony(i, this.choose.race, this.choose.scen || 'vila'); return; }
      if (a === 'local') { app.setMode('local'); return; }
      if (a === 'observe') { app.observe(f); return; }
      if (a === 'trade' && k) {
        const traders = k.members.filter(u => u.role === 'worker' && !u.isChild && !u.groupId).slice(0, 2);
        if (!traders.length) { app.ui.toast('Ninguém disponível para viajar'); return; }
        const goods = {}; for (const r of ['wood', 'stone', 'food']) { const v = Math.floor(Math.max(0, k.stock[r] - 30) * 0.5); if (v > 0) { goods[r] = v; k.stock[r] -= v; } }
        ws.sendOut(g, 'trade', f, traders, goods); app.ui.toast('A caravana está se preparando para partir'); app.setMode('local');
      }
      if (a === 'army' && k) {
        const army = k.members.filter(u => u.role === 'soldier' && !u.groupId);
        if (army.length < 2) { app.ui.toast('Soldados insuficientes (mínimo 2)'); return; }
        if (f.kind === 'kingdom' && !ws.atWar(f, ws.local)) ws.godWar(f);
        ws.sendOut(g, 'war', f, army, {}); app.setMode('local');
      }
      if (a === 'dungeon' && k) {
        const dg = ws.dungeons.find(d => d.tile === i);
        const heroes = k.members.filter(u => !u.isChild && !u.groupId && u.role !== 'king' && u.id !== k.smith && u.hp > u.maxHp * 0.6).sort((a, b) => ((b.level || 1) + (b.role === 'soldier' ? 2 : 0)) - ((a.level || 1) + (a.role === 'soldier' ? 2 : 0))).slice(0, 4);
        if (heroes.length < 2) { app.ui.toast('Aventureiros insuficientes (mínimo 2)'); return; }
        ws.sendOut(g, 'dungeon', { id: -1, tile: dg.tile, name: dg.name, dungeon: dg.id }, heroes, {});
        app.setMode('local'); return;
      }
      if (a === 'hunt' && k) {
        const mon = (ws.monsters || []).find(m => m.id === +b.dataset.mid);
        const heroes = k.members.filter(u => !u.isChild && !u.groupId && u.id !== k.smith && u.hp > u.maxHp * 0.6).sort((x, y) => ((y.chosen ? 99 : 0) + (y.level || 1) + (y.role === 'soldier' ? 2 : 0)) - ((x.chosen ? 99 : 0) + (x.level || 1) + (x.role === 'soldier' ? 2 : 0))).slice(0, 5);
        if (!mon || heroes.length < 2) { app.ui.toast('Caçadores insuficientes (mínimo 2)'); return; }
        ws.sendOut(g, 'hunt', { id: -1, tile: mon.tile, name: mon.name, monster: mon.id }, heroes, {});
        app.setMode('local'); return;
      }
      if (a === 'ally' && f && lf) {
        const r = ws.getRel(f, lf);
        if (r < 35) { app.ui.toast(`${f.name} não confia em nós o bastante (relação ${Math.round(r)})`); return; }
        if (Math.random() < (r - 25) / 50) makeAlliance(ws, f, lf); else { ws.addRel(f, lf, -5); g.log(`${f.name} recusou nossa proposta de aliança`, 'info'); }
      }
      if (a === 'unally' && f && lf) { breakAlliance(ws, f, lf, ' por nossa decisão'); ws.addRel(f, lf, -25); }
      if (a === 'war') ws.godWar(f);
      if (a === 'peace') ws.godPeace(f);
      if (a === 'raid') ws.godRaidNow(f);
      if (a === 'caravan') { ws.godCaravan(f); app.ui.toast('Uma caravana está a caminho'); }
      if (a === 'smite') { f.pop = Math.floor(f.pop * 0.4); f.soldiers = Math.floor(f.soldiers * 0.4); f.wealth = Math.floor(f.wealth * 0.5); g.log(`Um cataclismo atingiu ${f.name}!`, 'disaster', null, 0, { tile: f.tile }); if (f.pop < 3) ws.destroy(f, null); }
      if (a === 'godfound') { ws.godFound(g, i, ['human', 'elf', 'orc', 'dwarf', 'lizard'][Math.floor(Math.random() * 5)]); }
      g && g.sfx.play('magic');
      app.ui.render(true);
    }));
  }
}

function tempTxt(t) { return t < 0.12 ? 'Congelante' : t < 0.3 ? 'Fria' : t < 0.55 ? 'Amena' : t < 0.75 ? 'Quente' : 'Escaldante'; }
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map(s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
