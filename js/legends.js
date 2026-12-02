// Lendas do mundo: estradas e alianças entre reinos, monstros lendários que vagam pelo globo,
// e a jornada do Escolhido (profecias, nêmesis e legado).
import { TILE, DAY_TICKS, O } from './config.js';
import { rng, clamp } from './util.js';
import { makeItem, equipItem, refreshMaxHp, stats, addXp, itemHist } from './items.js';
import { reviveUnit, serializeUnit } from './worldsim.js';

// ================= estradas =================
const rkey = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
const ROAD_NAME = ['', 'Uma trilha', 'Uma estrada', 'Uma estrada pavimentada'];
export function addRoadTrip(ws, a, b, n = 1) {
  if (!a || !b || a === b) return;
  ws.roads = ws.roads || {};
  const k = rkey(a.id, b.id);
  const r = ws.roads[k] || (ws.roads[k] = { a: a.id, b: b.id, trips: 0, lvl: 0 });
  r.trips += n;
  const lvl = r.trips >= 16 ? 3 : r.trips >= 8 ? 2 : r.trips >= 3 ? 1 : 0;
  if (lvl > r.lvl) { r.lvl = lvl; ws.g && ws.g.log(`${ROAD_NAME[lvl]} agora liga ${a.name} a ${b.name}`, (a.local || b.local) ? 'good' : 'info', null, 0, { tile: a.tile }); }
}
export function roadLevel(ws, a, b) { const r = ws.roads && ws.roads[rkey(a, b)]; return r ? r.lvl : 0; }
export function roadSpeed(ws, a, b) { return [1, 0.8, 0.65, 0.5][roadLevel(ws, a, b)]; }
function roadsDaily(ws) {
  for (const r of Object.values(ws.roads || {})) {
    const a = ws.factions.get(r.a), b = ws.factions.get(r.b);
    if (!a || !b || a.dead || b.dead || ws.atWar(a, b)) { r.trips = Math.max(0, r.trips - 0.4); r.lvl = r.trips >= 16 ? 3 : r.trips >= 8 ? 2 : r.trips >= 3 ? 1 : 0; }
  }
}

// ================= alianças =================
export function allied(ws, a, b) { return !!(ws.alliances && ws.alliances[rkey(a.id, b.id)]); }
export function alliesOf(ws, f) { return [...ws.factions.values()].filter(o => o !== f && !o.dead && allied(ws, f, o)); }
export function makeAlliance(ws, a, b) {
  ws.alliances = ws.alliances || {};
  ws.alliances[rkey(a.id, b.id)] = { since: ws.g ? ws.g.day : 0 };
  ws.addRel(a, b, 15);
  ws.g && ws.g.log(`${a.name} e ${b.name} firmaram uma ALIANÇA`, 'peace', null, 0, { tile: a.tile });
}
export function breakAlliance(ws, a, b, why = '') {
  if (!ws.alliances) return;
  delete ws.alliances[rkey(a.id, b.id)];
  ws.g && ws.g.log(`A aliança entre ${a.name} e ${b.name} foi rompida${why}`, 'drama', null, 0, { tile: a.tile });
}
function alliancesDaily(ws, g) {
  const ks = [...ws.factions.values()].filter(f => !f.dead && f.kind === 'kingdom');
  for (const a of ks) for (const b of ks) {
    if (a.id >= b.id) continue;
    const r = ws.getRel(a, b);
    if (allied(ws, a, b)) {
      ws.addRel(a, b, 1.2);
      if (r < 20 || ws.atWar(a, b)) breakAlliance(ws, a, b, r < 20 ? ': as relações azedaram' : '');
    } else if (!ws.atWar(a, b) && r > 62 && ws.planet.tileDist(a.tile, b.tile) < 18) {
      if (a.local || b.local) { if (rng.chance(0.06) && g.day - (ws.lastAllyOffer || 0) > 6) { ws.lastAllyOffer = g.day; g.emit('allyoffer', a.local ? b : a); } }
      else if (rng.chance(0.04)) makeAlliance(ws, a, b);
    }
  }
}
// quando alguém entra em guerra, os aliados podem honrar o pacto
export function joinAllies(ws, a, b) {
  for (const c of alliesOf(ws, a)) {
    if (c === b || c.kind !== 'kingdom' || ws.atWar(c, b) || allied(ws, c, b)) continue;
    if (c.local) continue; // o reino do jogador decide por conta própria
    if (ws.getRel(c, b) < 30 && rng.chance(0.6)) { ws.g.log(`${c.name} honra a aliança com ${a.name} e entra na guerra contra ${b.name}`, 'war', null, 0, { tile: c.tile }); ws.setWar(c, b, true, true); }
  }
}
// aliados mandam reforços quando a colônia é invadida
export function sendReinforcements(ws, g, raidFrom) {
  const lf = ws.local; if (!lf) return;
  for (const c of alliesOf(ws, lf)) {
    if (c.kind !== 'kingdom' || c === raidFrom || ws.planet.tileDist(c.tile, lf.tile) > 14 || c.soldiers < 3 || !rng.chance(0.75)) continue;
    const n = clamp(Math.round(c.soldiers * 0.2), 2, 5);
    const ang = ws.planet.bearing(lf.tile, c.tile);
    const ids = [];
    for (let i = 0; i < n; i++) {
      const p = g.edgeSpawn(ang, 2); if (!p) break;
      const u = g.spawnPerson(c.race, p.x, p.y, { kingdom: -1, faction: 'ally', age: rng.int(20, 38) });
      u.allyOf = g.colonyKid; u.role = 'soldier'; u.level = rng.int(3, 6) + Math.floor(g.day / 25); u.skills.combate = rng.int(6, 11);
      equipItem(u, makeItem({ base: c.race === 'orc' ? 'machado' : 'espada', material: 'ferro', origin: `Arma de ${c.name}`, date: g.dateShort() }));
      equipItem(u, makeItem({ base: 'cota', material: 'ferro', origin: `Armadura de ${c.name}`, date: g.dateShort() }));
      refreshMaxHp(u); u.hp = u.maxHp;
      const k = g.kingdoms.get(g.colonyKid);
      if (k && k.capital) u.setJob({ type: 'march', dest: g.world.idx(k.capital.x, k.capital.y + 3), run: true }, `Reforço de ${c.name}`);
      ids.push(u.id);
    }
    if (!ids.length) continue;
    ws.groups.push({ id: 'ally' + g.tick + c.id, kind: 'allyhelp', fid: c.id, units: ids, initial: ids.length, start: g.tick, angle: ang });
    g.log(`${c.name} enviou ${ids.length} guerreiros para defender nossa terra!`, 'good', null, 0, { tile: c.tile });
  }
}
export function updateAllyGroup(ws, g, gr) {
  const alive = gr.units.map(id => g.unitById(id)).filter(u => u && !u.dead && !u.left);
  if (!alive.length) { gr.done = true; return; }
  const raid = ws.groups.some(x => x.kind === 'raid') || g.units.some(u => !u.dead && (u.raider || u.faction === 'bandit' || u.boss));
  if (!gr.leaving && (g.tick - gr.start > DAY_TICKS * 1.5 || (!raid && g.tick - gr.start > 500))) {
    gr.leaving = true;
    for (const u of alive) { u.job = null; u.setJob({ type: 'leave', angle: gr.angle }, 'Voltando para casa'); }
    const c = ws.factions.get(gr.fid); if (c && ws.local) ws.addRel(c, ws.local, 5);
  }
}

// ================= monstros lendários =================
export const MKIND = {
  dragon: { title: 'o Dragão Ancião', names: ['Vermithrax', 'Ignaroth', 'Skarvald', 'Morgrath', 'Calcinor'], species: 'dragon', scale: 1.25, hp: 2600, power: 95, icon: 'animal:dragon', lair: 'num pico vulcânico' },
  wolf: { title: 'o Lobo Colossal', names: ['Fenrak', 'Garmor', 'Uivo-Negro', 'Lupércio'], species: 'wolf', scale: 2.3, hp: 700, power: 42, dmgMul: 2.4, icon: 'animal:wolf', lair: 'nas florestas do norte' },
  bear: { title: 'o Urso das Cavernas', names: ['Ursagor', 'Garra-de-Pedra', 'Bramador'], species: 'bear', scale: 2.1, hp: 1100, power: 55, dmgMul: 1.7, icon: 'animal:bear', lair: 'numa caverna profunda' },
  boar: { title: 'o Javali Titânico', names: ['Presa-Rubra', 'Trovão-Lamacento', 'Cerdo Rei'], species: 'boar', scale: 2.4, hp: 800, power: 40, dmgMul: 2.6, icon: 'animal:boar', lair: 'nos pântanos' },
  lich: { title: 'o Lich', names: ["Mal'Zareth", 'Necrovar', 'o Rei Sem Olhos'], species: null, hp: 1600, power: 75, icon: 'person:zombie', lair: 'numa cripta esquecida' },
};
let NEXT_M = 1;
export function spawnMonster(ws, g, kind) {
  ws.monsters = ws.monsters || [];
  kind = kind || rng.pick(Object.keys(MKIND));
  const K = MKIND[kind];
  const lf = ws.local;
  const tile = ws.freeTile(lf ? lf.tile : -1, 6, 22, false);
  if (tile < 0) return null;
  const used = new Set(ws.monsters.map(m => m.name));
  const name = K.names.find(n => !used.has(n)) || rng.pick(K.names) + ' II';
  NEXT_M = Math.max(NEXT_M, ...ws.monsters.map(m => m.id + 1), 1);
  const m = { id: NEXT_M++, kind, name, title: K.title, tile, home: tile, hp: K.hp, maxHp: K.hp, power: K.power, state: 'rest', rest: rng.int(3, 7), kills: 0, born: g.day };
  ws.monsters.push(m);
  g.log(`Lendas contam que ${name}, ${K.title}, despertou ${K.lair}`, 'danger', null, 0, { tile });
  return m;
}
export const mFull = m => `${m.name}, ${m.title}`;
function monstersDaily(ws, g) {
  ws.monsters = ws.monsters || [];
  const alive = ws.monsters.filter(m => !m.dead);
  if (alive.length < 3 && g.day > 4 && rng.chance(alive.length ? 0.03 : 0.12)) spawnMonster(ws, g);
  const P = ws.planet;
  for (const m of alive) {
    if (m.state !== 'rest') continue;
    m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.04);
    if (--m.rest > 0) continue;
    const ks = [...ws.factions.values()].filter(f => !f.dead && f.kind === 'kingdom' && P.tileDist(f.tile, m.tile) < 11);
    const lf = ws.local;
    let target = null;
    if (lf && ks.includes(lf) && g.day > 12 && (g.kingdoms.get(g.colonyKid)?.members.length || 0) >= 8 && g.day - (ws.lastMonsterLocal || 0) > 9 && rng.chance(0.35)) target = lf;
    else { const others = ks.filter(f => !f.local); if (others.length && rng.chance(0.6)) target = rng.pick(others); }
    const dest = target ? target.tile : (m.tile !== m.home && rng.chance(0.5) ? m.home : ws.freeTile(m.tile, 2, 7, false));
    if (dest < 0 || dest === m.tile) { m.rest = rng.int(2, 4); continue; }
    m.a = m.tile; m.b = dest; m.t = 0; m.dur = Math.max(600, Math.round(P.tileDist(m.tile, dest) * 330)); m.target = target ? target.id : -1; m.state = 'move';
  }
}
export function monstersTick(ws, g) {
  for (const m of ws.monsters || []) {
    if (m.dead) continue;
    if (m.state === 'move') {
      m.t += 1 / m.dur;
      if (m.t >= 1) { m.tile = m.b; m.state = 'rest'; m.rest = rng.int(3, 6); const f = m.target >= 0 ? ws.factions.get(m.target) : null; if (f && !f.dead) monsterAttack(ws, g, m, f); }
    } else if (m.state === 'visiting') {
      const u = g.unitById(m.unit);
      if (!u || u.dead) { if (!m.dead) { m.state = 'rest'; m.rest = 4; } continue; }
      const hurt = u.hp < u.maxHp * 0.4;
      if ((g.tick > m.visitUntil || hurt) && !u.left) {
        m.hp = Math.max(m.maxHp * 0.2, m.maxHp * (u.hp / u.maxHp));
        u.dead = true; u.left = true; u.deadT = 1e6;
        g.log(hurt ? `${mFull(m)} fugiu ferido para seu covil!` : `${mFull(m)} voltou para seu covil`, hurt ? 'good' : 'info');
        if (hurt) { const k = g.kingdoms.get(g.colonyKid); if (k) for (const o of k.members) o.addThought('monstro_fuga', `Pusemos ${m.name} para correr`, 8, 2, g); }
        m.state = 'rest'; m.rest = rng.int(4, 8);
      }
    }
  }
}
function monsterAttack(ws, g, m, f) {
  if (f.local) { if (g.world) monsterLocal(ws, g, m); return; }
  const dmg = m.power * rng.range(0.6, 1.2);
  const kills = Math.round(dmg * 0.18);
  f.pop = Math.max(0, f.pop - kills); f.soldiers = Math.max(0, f.soldiers - Math.round(kills * 0.6)); f.wealth = Math.max(0, f.wealth - Math.round(dmg));
  m.kills += kills;
  m.hp -= f.soldiers * 7 + 15;
  if (m.hp <= 0) {
    m.dead = true; f.wealth += 120;
    g.log(`Os guerreiros de ${f.name} mataram ${mFull(m)}!`, 'good', null, 0, { tile: f.tile });
  } else {
    const verb = m.kind === 'dragon' ? 'incendiou' : m.kind === 'lich' ? 'ergueu os mortos de' : 'devastou';
    g.log(`${mFull(m)} ${verb} ${f.name}, matando ${kills}`, 'danger', null, 0, { tile: f.tile });
    ws.news.unshift({ day: g.day, text: `${m.name} atacou ${f.name}` });
  }
  if (f.pop <= 2) ws.destroy(f, null);
}
// o monstro aparece no mapa da colônia
function monsterLocal(ws, g, m) {
  const K = MKIND[m.kind], lf = ws.local;
  const p = g.edgeSpawn(ws.planet.bearing(lf.tile, m.a ?? m.home), 2);
  if (!p) return;
  let u;
  if (K.species) {
    u = g.spawnAnimal(K.species, p.x, p.y);
    u.scale = K.scale; u.dmgMul = K.dmgMul || 1;
    u.maxHp = Math.round(m.hp * (K.species === 'dragon' ? 0.35 : 0.5)); u.hp = u.maxHp;
  } else {
    u = g.spawnPerson('zombie', p.x, p.y, { kingdom: -1, age: 300 });
    u.level = 16; u.skills.combate = 16; u.baseHp = 220; refreshMaxHp(u); u.maxHp = Math.round(m.hp * 0.3); u.hp = u.maxHp;
    equipItem(u, makeItem({ base: 'maca', material: 'aco', rarity: 3, origin: `Cetro de ${m.name}`, date: g.dateShort() }));
    for (let i = 0; i < 7; i++) g.spawnPerson('zombie', p.x + rng.int(-40, 40), p.y + rng.int(-40, 40), { kingdom: -1, age: rng.int(20, 70) });
  }
  u.boss = { mid: m.id, name: m.name, title: m.title };
  u.name = m.name; u.surname = '';
  m.state = 'visiting'; m.unit = u.id; m.visitUntil = g.tick + DAY_TICKS * 0.8;
  ws.lastMonsterLocal = g.day;
  g.log(`${mFull(m)} chegou às nossas terras!`, 'war', p, u.id);
  g.emit('story', { title: `${m.name} chegou!`, kicker: 'Monstro lendário', html: `O chão treme. <b>${mFull(m)}</b>, que já matou ${m.kills} almas pelo mundo, surgiu na fronteira de <b>${lf.name}</b>.${m.kind === 'lich' ? ' Uma horda de mortos-vivos marcha atrás dele.' : ''}<br><br>Derrotá-lo trará tesouros lendários.`, units: [], focus: u.id });
}
// abate do monstro no mapa local
export function bossSlain(ws, g, u, killer) {
  const m = (ws.monsters || []).find(x => x.id === u.boss.mid);
  if (m) { m.dead = true; m.state = 'dead'; }
  const k = g.kingdoms.get(g.colonyKid);
  const it = makeItem({ base: rng.pick(['espada', 'machado', 'maca', 'placas', 'elmo']), material: m && m.kind === 'dragon' ? 'mitril' : 'aco', rarity: 4, name: rng.pick(['Presa', 'Fúria', 'Lamento', 'Coroa', 'Sombra']) + ' de ' + u.boss.name, origin: `Tesouro de ${u.boss.name}, ${u.boss.title}`, date: g.dateShort() });
  if (killer && killer.isPerson && killer.kingdom === g.colonyKid) { killer.bag = killer.bag || []; killer.bag.push(it); itemHist(it, g.dateShort(), `Tomado por ${killer.fullName} ao abater ${u.boss.name}`); }
  else if (k) k.armory.push(it);
  if (k) { k.stock.gold += 40; for (const o of k.members) o.addThought('monstro', `${u.boss.name} foi derrotado!`, 15, 3, g); }
  g.log(`${u.boss.name}, ${u.boss.title}, foi derrotado${killer && killer.isPerson ? ' por ' + killer.fullName : ''}! Tesouro: ${it.name}`, 'good', { x: u.x, y: u.y }, killer ? killer.id : 0);
  g.emit('story', { title: `${u.boss.name} caiu!`, kicker: 'Vitória lendária', html: `${killer && killer.isPerson ? `<b>${killer.fullName}</b> desferiu o golpe final em` : 'Nosso povo derrotou'} <b>${u.boss.name}, ${u.boss.title}</b>.<br><br>No covil encontraram <b>${it.name}</b> e 40 de ouro.`, units: killer && killer.isPerson ? [killer] : [] });
  const ch = g.chosen && g.chosen();
  if (ch && (killer === ch || Math.hypot(ch.x - u.x, ch.y - u.y) < TILE * 8)) deed(g, ch, 'monster', m ? m.id : 0);
}
// caçada organizada pelo jogador
const power = u => { const st = stats(u); return (u.level || 1) * 1.6 + st.atk * 0.9 + st.def * 0.7 + (u.skills.combate || 0) * 0.4 + u.hp / 15 + (u.chosen ? 30 + (u.ascension || 0) * 15 : 0); };
export function resolveHunt(ws, g, t) {
  const m = (ws.monsters || []).find(x => x.id === t.monster);
  const party = t.units.map(reviveUnit);
  const ret = { kind: 'return', from: undefined, to: t.from, fromTile: t.b, toTile: t.a, units: [], goods: {}, mission: 'hunt', fid: t.from };
  const where = m ? (m.state === 'move' ? (m.t < 0.5 ? m.a : m.b) : m.tile) : -1;
  if (!m || m.dead || m.state === 'visiting' || ws.planet.tileDist(where, t.b) > 6) { g.log(`Os caçadores perderam o rastro de ${m ? m.name : 'sua presa'}`, 'info'); ret.units = t.units; ws.travel(ret); return; }
  if (ws.planet.tileDist(where, t.b) > 1.5) g.log(`Os caçadores seguiram o rastro de ${m.name} e o alcançaram`, 'info');
  let alive = party.slice(); const fallen = [];
  for (let r = 0; r < 4 && alive.length && m.hp > 0; r++) {
    const pp = alive.reduce((a, u) => a + power(u), 0);
    const ratio = pp / (pp + m.power * 2.2);
    m.hp -= pp * rng.range(2.5, 4.5);
    for (const u of alive) {
      if (rng.chance((1 - ratio) * 0.7)) u.hp -= rng.range(10, 30) * (1.5 - ratio) * (u.chosen ? 0.3 : 1);
      if (u.hp <= 0 && u.chosen) u.hp = 1;
      if (u.hp <= 0) fallen.push(u);
    }
    alive = alive.filter(u => u.hp > 0);
  }
  for (const u of fallen) g.log(`${u.fullName} morreu enfrentando ${m.name}`, 'death');
  if (m.hp <= 0) {
    m.dead = true; m.state = 'dead';
    const hero = alive.slice().sort((a, b) => power(b) - power(a))[0];
    const it = makeItem({ base: rng.pick(['espada', 'machado', 'maca', 'placas']), material: m.kind === 'dragon' ? 'mitril' : 'aco', rarity: 4, name: rng.pick(['Presa', 'Fúria', 'Lamento', 'Sombra']) + ' de ' + m.name, origin: `Tesouro de ${mFull(m)}`, date: g.dateShort() });
    if (hero) { hero.bag.push(it); itemHist(it, g.dateShort(), `Tomado por ${hero.fullName} ao abater ${m.name}`); }
    for (const u of alive) { addXp(u, 500, null); u.kills = (u.kills || 0) + 1; u.note(g, `Ajudou a abater ${mFull(m)}`); }
    ret.goods = { gold: 60 };
    g.log(`Nossos caçadores abateram ${mFull(m)}! Trazem ${it.name}`, 'good', null, 0, { tile: m.tile });
    const ch = alive.find(u => u.chosen); if (ch) deed(g, ch, 'monster', m.id, true);
    g.emit('story', { title: `${m.name} foi abatido!`, kicker: 'Caçada lendária', html: `Após uma batalha que será cantada por gerações, ${alive.map(u => `<b>${u.name}</b>`).join(', ')} derrubaram <b>${mFull(m)}</b>.${fallen.length ? `<br><br>Tombaram na luta: ${fallen.map(u => u.name).join(', ')}.` : ''}<br><br>Tesouro: <b>${it.name}</b> e 60 de ouro.`, units: [] });
  } else {
    for (const u of alive) { addXp(u, 120, null); u.note(g, `Enfrentou ${m.name} e sobreviveu`); }
    g.log(`Os caçadores feriram ${m.name} mas tiveram de recuar`, 'danger', null, 0, { tile: m.tile });
  }
  ret.units = alive.map(u => { u.hp = Math.max(1, u.hp); return serializeUnit(u); });
  if (ret.units.length) ws.travel(ret);
}

// ================= jornada do Escolhido =================
const PROPH = {
  kills: (g, u) => { const n = 20 + (u.ascension || 0) * 10; return { type: 'kills', goal: n, prog: 0, text: `Derrotar ${n} inimigos` }; },
  dungeon: (g, u) => ({ type: 'dungeon', goal: 2, prog: 0, text: 'Purificar 2 masmorras' }),
  level: (g, u) => { const n = (u.level || 1) + 5; return { type: 'level', goal: n, prog: u.level || 1, text: `Alcançar o nível ${n}` }; },
  monster: (g, u) => { const m = (g.ws?.monsters || []).filter(m => !m.dead).sort((a, b) => b.power - a.power)[0]; return m ? { type: 'monster', target: m.id, goal: 1, prog: 0, text: `Abater ${mFull(m)}` } : null; },
  nemesis: (g, u) => { const n = g.nemesis; return n && !n.defeated ? { type: 'nemesis', goal: 1, prog: 0, text: `Derrotar seu nêmesis, ${n.name} ${n.title}` } : null; },
};
export function newProphecy(g, u) {
  const last = u.prophecy && u.prophecy.type;
  const opts = Object.keys(PROPH).filter(k => k !== last).map(k => PROPH[k](g, u)).filter(Boolean);
  u.prophecy = rng.pick(opts);
  return u.prophecy;
}
export function deed(g, u, type, data, force) {
  const p = u && u.chosen && u.prophecy;
  if (!p || p.type !== type) return;
  if (type === 'monster' && p.target !== data && !force) { if (!(g.ws?.monsters || []).find(m => m.id === p.target && !m.dead)) { /* alvo sumiu */ } else return; }
  p.prog = Math.min(p.goal, p.prog + 1);
  if (p.prog >= p.goal) ascend(g, u);
}
export function ascend(g, u) {
  const done = u.prophecy ? u.prophecy.text : '';
  u.ascension = (u.ascension || 0) + 1;
  (u.feats || (u.feats = [])).push({ d: g.dateShort(), t: done });
  refreshMaxHp(u); u.hp = u.maxHp;
  g.fx.chosenBurst(u);
  const np = newProphecy(g, u);
  g.log(`Profecia cumprida! ${u.fullName} ascendeu (Ascensão ${u.ascension})`, 'good', { x: u.x, y: u.y }, u.id);
  g.emit('story', { title: 'Profecia cumprida', kicker: `Ascensão ${u.ascension}`, html: `<i>"${done}"</i> — assim estava escrito, e assim se fez.<br><br><b>${u.fullName}</b> ascende: mais força, mais vida, e uma aura ainda mais intensa.<br><br>Nova profecia: <b>${np ? np.text : '—'}</b>`, units: [u] });
}
function chosenDaily(g, u) {
  const p = u.prophecy;
  if (!p) newProphecy(g, u);
  else if (p.type === 'level') { p.prog = u.level || 1; if (p.prog >= p.goal) ascend(g, u); }
  else if (p.type === 'monster' && !(g.ws?.monsters || []).find(m => m.id === p.target && !m.dead)) newProphecy(g, u);
  else if (p.type === 'nemesis' && (!g.nemesis || g.nemesis.defeated)) newProphecy(g, u);
}

// ---------- nêmesis ----------
const NEM_TITLE = ['o Carniceiro', 'a Rainha Corvo', 'o Senhor das Cinzas', 'o Sem-Misericórdia', 'a Lâmina Negra', 'o Devorador de Reis', 'a Viúva Rubra'];
export function makeNemesis(g, u) {
  const title = rng.pick(NEM_TITLE), f = title.startsWith('a ');
  const race = rng.pick(['human', 'orc', 'orc', 'human', 'elf']);
  const tmp = g.spawnPerson(race, -999, -999, { kingdom: -1, sex: f ? 'f' : 'm', age: 35 });
  const name = tmp.name, surname = tmp.surname;
  const i = g.units.indexOf(tmp); if (i >= 0) g.units.splice(i, 1); g.unitMap.delete(tmp.id);
  const gear = [makeItem({ base: race === 'orc' ? 'machado' : 'espada', material: 'aco', rarity: 3, origin: `Arma de ${name} ${title}`, date: g.dateShort() }), makeItem({ base: 'placas', material: 'aco', rarity: 2, origin: `Armadura de ${name} ${title}`, date: g.dateShort() })];
  g.nemesis = { name, surname, title, race, sex: f ? 'f' : 'm', level: (u.level || 1) + 3, encounters: 0, last: g.day, gear, of: u.id };
  g.log(`Ao saber do(a) Escolhido(a), ${name} ${title} jurou destruí-lo(a). Um nêmesis nasceu.`, 'war');
  return g.nemesis;
}
function nemesisDaily(g, u) {
  const n = g.nemesis;
  if (!n || n.defeated) { if ((!n || g.day - (n.defeatedDay || 0) > 30) && rng.chance(0.15)) makeNemesis(g, u); return; }
  n.level = Math.max(n.level, (u.level || 1) + 2 + (u.ascension || 0));
  if (n.unit && g.unitById(n.unit) && !g.unitById(n.unit).dead) return;
  if (g.day - n.last < 6 || !rng.chance(0.3) || !g.world) return;
  n.last = g.day; n.encounters++;
  const p = g.edgeSpawn(rng.next() * Math.PI * 2, 2); if (!p) return;
  const v = g.spawnPerson(n.race, p.x, p.y, { kingdom: -1, faction: 'bandit', sex: n.sex, age: 35 });
  v.name = n.name; v.surname = n.surname; v.nemesis = true; v.level = n.level; v.skills.combate = Math.min(20, 10 + n.encounters * 2); v.role = 'soldier';
  v.baseHp = 110 + n.level * 7; v.traits = ['corajoso', 'agressivo'];
  for (const it of n.gear) equipItem(v, it);
  refreshMaxHp(v); v.hp = v.maxHp;
  for (let i = 0; i < 2 + Math.min(4, n.encounters); i++) { const b = g.spawnPerson('bandit', p.x + rng.int(-30, 30), p.y + rng.int(-30, 30), { kingdom: -1, faction: 'bandit', age: rng.int(18, 40) }); b.skills.combate = rng.int(3, 7); }
  n.unit = v.id;
  g.log(`${n.name} ${n.title} ataca com seu bando, em busca de ${u.fullName}!`, 'war', p, v.id);
  g.emit('story', { title: `${n.name} ${n.title}`, kicker: `Nêmesis • ${n.encounters}º encontro`, html: `${n.encounters === 1 ? `O nêmesis de <b>${u.fullName}</b> finalmente aparece` : `<b>${n.name}</b> voltou, mais forte (nível ${n.level})`}, liderando um bando sedento de sangue.<br><br><i>"Só o(a) Escolhido(a) pode me derrotar de verdade."</i>`, units: [v], focus: v.id });
}
// o nêmesis só morre pelas mãos do Escolhido; com outros, foge para voltar
export function nemesisHit(g, v, by) {
  const n = g.nemesis;
  if (!n || v.dead) return false;
  if (by && by.chosen) return false;
  if (v.hp > 0) return false;
  v.hp = 1; v.fleeing = true; v.job = null;
  for (let k = 0; k < 10; k++) g.fx.smoke(v.x + rng.int(-10, 10), v.y - rng.int(0, 20), true);
  v.dead = true; v.left = true; v.deadT = 1e6; n.unit = 0;
  n.level += 1;
  g.log(`${n.name} ${n.title} some numa nuvem de fumaça, ferido(a), jurando vingança`, 'drama', { x: v.x, y: v.y }, v.id);
  return true;
}
export function nemesisSlain(g, v, killer) {
  const n = g.nemesis; if (!n) return;
  n.defeated = true; n.defeatedDay = g.day; n.unit = 0;
  const k = g.kingdoms.get(g.colonyKid);
  for (const it of n.gear) { it.dur = 60; itemHist(it, g.dateShort(), `Tomada de ${n.name} ${n.title}`); if (k) k.armory.push(it); }
  for (const it of Object.values(v.equip || {})) delete v.equip[it.slot];
  if (k) for (const o of k.members) o.addThought('nemesis', `${n.name} ${n.title} foi derrotado(a)!`, 14, 3, g);
  g.log(`${killer ? killer.fullName : 'O Escolhido'} derrotou seu nêmesis, ${n.name} ${n.title}!`, 'good', { x: v.x, y: v.y }, killer ? killer.id : 0);
  g.emit('story', { title: 'O nêmesis caiu', kicker: 'Fim de uma rivalidade', html: `Após ${n.encounters} encontro${n.encounters > 1 ? 's' : ''}, <b>${killer ? killer.fullName : 'o(a) Escolhido(a)'}</b> derrotou <b>${n.name} ${n.title}</b> em combate.<br><br>As armas do vilão foram levadas ao arsenal como troféus.`, units: killer ? [killer] : [] });
  if (killer) deed(g, killer, 'nemesis', 0, true);
}

// ---------- legado ----------
export function chosenDied(g, u) {
  const k = g.kingdoms.get(u.kingdom);
  (g.legends || (g.legends = [])).push({ id: u.id, name: u.fullName, date: g.dateShort(), asc: u.ascension || 0, kills: u.kills || 0, feats: (u.feats || []).slice() });
  // a arma vira herança de família
  const w = u.equip && u.equip.weapon;
  let heir = null;
  if (w) {
    w.rarity = 4; if (!w.baseName) w.baseName = w.name; w.name = `${w.baseName.split(',')[0]}, Legado de ${u.name}`; w.epithet = `Legado de ${u.name}`;
    itemHist(w, g.dateShort(), `Herança de ${u.fullName}, o(a) Escolhido(a)`);
    delete u.equip.weapon;
    heir = (u.children || []).map(id => g.unitById(id)).filter(c => c && !c.dead && !c.isChild)[0];
    if (heir) { const old = equipItem(heir, w); if (old && k) k.armory.push(old); heir.note(g, `Herdou ${w.name}`); }
    else if (k) k.armory.push(w);
  }
  // estátua perto do salão
  if (k && k.capital && g.world) {
    const ww = g.world;
    const i = ww.findNear(k.capital.x, k.capital.y + 4, 6, j => !ww.obj[j] && ww.bld[j] < 0 && ww.passable(j));
    if (i >= 0) { ww.setObj(i % ww.w, (i / ww.w) | 0, O.STATUE, 0, 9); ww.regionsDirty = true; (g.statues || (g.statues = {}))[i] = u.fullName; }
  }
  if (k) for (const o of k.members) if (o !== u) o.addThought('luto_escolhido', `Chora a morte de ${u.name}, o(a) Escolhido(a)`, -10, 3, g);
  const feats = (u.feats || []).map(f => `• ${f.t}`).join('<br>');
  g.emit('story', { title: `A Lenda de ${u.name}`, kicker: 'O Escolhido caiu', html: `<b>${u.fullName}</b> tombou, mas não será esquecido(a).${u.ascension ? ` Alcançou a Ascensão ${u.ascension}.` : ''} Abateu ${u.kills || 0} inimigos.${feats ? `<br><br><b>Profecias cumpridas:</b><br>${feats}` : ''}<br><br>Uma estátua foi erguida perto do salão.${w ? ` Sua arma, <b>${w.name}</b>, ${heir ? `passou para ${heir.fullName}` : 'foi guardada no arsenal'}.` : ''}<br><br>Os deuses aguardam um novo Escolhido.`, units: heir ? [heir] : [] });
}

// ================= ganchos diários =================
export function legendsDaily(ws, g) {
  roadsDaily(ws);
  alliancesDaily(ws, g);
  monstersDaily(ws, g);
  const ch = g.chosen && g.chosen();
  if (ch && ch.kingdom === g.colonyKid) { chosenDaily(g, ch); nemesisDaily(g, ch); }
}
