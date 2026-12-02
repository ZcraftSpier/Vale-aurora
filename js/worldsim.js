// Simulação do planeta: facções (outras civilizações, bandidos, mortos-vivos), diplomacia,
// viajantes no globo (caravanas, exércitos, colonos) e a ponte com o mapa local observado.
import { TILE, HT, FT, DAY_TICKS, T, isWater, RACES } from './config.js';
import { rng, makePlace, makeKingdomName, KINGDOM_COLORS, clamp } from './util.js';
import { Planet, BIOMES } from './planet.js';
import { Unit } from './units.js';
import { makeItem, equipItem, randomLoot, stats, addXp, itemPower, refreshMaxHp } from './items.js';
import { legendsDaily, monstersTick, addRoadTrip, roadSpeed, joinAllies, sendReinforcements, updateAllyGroup, resolveHunt, deed, spawnMonster } from './legends.js';

let NEXT_FID = 100, NEXT_TRAV = 1, NEXT_GROUP = 1;
export function setWsIds(o) { NEXT_FID = o.fid; NEXT_TRAV = o.trav; NEXT_GROUP = o.group; }
export function getWsIds() { return { fid: NEXT_FID, trav: NEXT_TRAV, group: NEXT_GROUP }; }

const KIND_NAME = { kingdom: 'Reino', bandits: 'Bandidos', undead: 'Mortos-vivos' };
const PRICE = { food: 1, wood: 1, stone: 1.2, iron: 4, gold: 10 };
const BANDIT_NAMES = ['Bando do Corvo Negro', 'Irmandade da Adaga', 'Saqueadores da Névoa', 'Lobos da Estrada', 'Clã do Machado Rubro', 'Foras-da-lei do Pântano'];
const UNDEAD_NAMES = ['Necrópole de Ossomorto', 'Cripta do Rei Pálido', 'Túmulos Sussurrantes'];
const DIRS = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];

export function serializeUnit(u) {
  const o = {};
  for (const [k, v] of Object.entries(u)) {
    if (k.startsWith('_') || k === 'unreach' || k === 'path' || k === 'pendingHit' || k === 'job') continue;
    o[k] = v;
  }
  return o;
}
export function reviveUnit(d) {
  const u = Object.create(Unit.prototype);
  Object.assign(u, d);
  u.path = null; u.dest = -1; u.pendingHit = null; u.job = null; u.dead = false; u.deadT = 0; u.inside = false; u.lock = 0; u.left = false; u.butchered = false;
  return u;
}

export class WorldSim {
  constructor(seed, freq = 16) {
    this.seed = seed; this.freq = freq;
    this.planet = new Planet(seed, freq);
    this.factions = new Map();
    this.travelers = [];
    this.groups = [];
    this.localFid = 0;
    this.news = [];
    this.dungeons = [];
  }
  get local() { return this.factions.get(this.localFid); }
  fname(f) { return f ? f.name : '?'; }

  // ---------------- criação ----------------
  createFaction(o) {
    const f = Object.assign({ id: NEXT_FID++, kind: 'kingdom', race: 'human', pop: 40, soldiers: 8, wealth: 150, rel: {}, wars: [], founded: 0, dead: false, local: false, aggression: 0.4, history: [] }, o);
    if (!f.color) { const used = new Set([...this.factions.values()].map(x => x.color)); f.color = KINGDOM_COLORS.find(c => !used.has(c)) || rng.pick(KINGDOM_COLORS); }
    if (!f.name) {
      const used = new Set([...this.factions.values()].map(x => x.name));
      const pickFree = list => { const free = list.filter(n => !used.has(n)); return free.length ? rng.pick(free) : rng.pick(list) + ' ' + rng.pick(['II', 'do Norte', 'do Sul', 'Renascido']); };
      if (f.kind === 'bandits') f.name = pickFree(BANDIT_NAMES);
      else if (f.kind === 'undead') f.name = pickFree(UNDEAD_NAMES);
      else { f.place = makePlace(f.race); f.name = makeKingdomName(f.race, f.place); }
    }
    if (f.kind === 'kingdom' && f.aggression === 0.4) f.aggression = ({ orc: 0.75, elf: 0.25, dwarf: 0.35, lizard: 0.5 }[f.race] ?? 0.45) + rng.range(-0.15, 0.15);
    this.factions.set(f.id, f);
    return f;
  }
  freeTile(near, minD, maxD, needHab = true) {
    const P = this.planet;
    for (let t = 0; t < 4000; t++) {
      const i = rng.int(0, P.count - 1);
      if (needHab ? !P.habitable(i) : !P.isLand(i)) continue;
      if (near >= 0) { const d = P.tileDist(near, i); if (d < minD || d > maxD) continue; }
      let ok = true;
      for (const f of this.factions.values()) if (!f.dead && P.tileDist(f.tile, i) < 2.5) { ok = false; break; }
      if (ok) return i;
    }
    return -1;
  }
  // povoa o planeta ao redor do local escolhido pelo jogador
  populate(colonyTile, nKingdoms = 5) {
    const races = ['human', 'elf', 'orc', 'dwarf', 'lizard', 'human', 'elf', 'orc'];
    for (let k = 0; k < nKingdoms; k++) {
      const near = k < Math.ceil(nKingdoms * 0.6);
      const tile = this.freeTile(colonyTile, near ? 3 : 8, near ? 11 : 40);
      if (tile < 0) continue;
      const bio = this.planet.biome[tile];
      const race = (bio === 'swamp' || bio === 'jungle') && rng.chance(0.6) ? 'lizard' : (bio === 'mountains' || bio === 'tundra' || bio === 'boreal') && rng.chance(0.5) ? 'dwarf' : races[k % races.length];
      this.createFaction({ kind: 'kingdom', race, tile, pop: rng.int(30, 90), wealth: rng.int(100, 400) });
    }
    for (let k = 0; k < 2; k++) { const tile = this.freeTile(colonyTile, 3, 9, false); if (tile >= 0) this.createFaction({ kind: 'bandits', race: 'bandit', tile, pop: rng.int(8, 18), aggression: 1 }); }
    { const tile = this.freeTile(colonyTile, 6, 18, false); if (tile >= 0) this.createFaction({ kind: 'undead', race: 'zombie', tile, pop: rng.int(10, 25), aggression: 1 }); }
    this.spawnDungeons(colonyTile, 6);
    if (this.g) { spawnMonster(this, this.g, 'dragon'); spawnMonster(this, this.g); }
    for (const f of this.factions.values()) this.updateSoldiers(f);
    // relações iniciais
    const all = [...this.factions.values()];
    for (const a of all) for (const b of all) {
      if (a === b) continue;
      this.setRel(a, b, this.baseRel(a, b));
      if (this.getRel(a, b) <= -100 && (a.kind === 'kingdom' || b.kind === 'kingdom')) this.setWar(a, b, true, true);
    }
  }
  baseRel(a, b) {
    if (a.kind !== 'kingdom' || b.kind !== 'kingdom') return -100;
    let v = a.race === b.race ? 25 : -5;
    if ((a.race === 'orc') !== (b.race === 'orc')) v -= 25;
    if ((a.race === 'dwarf' && b.race === 'orc') || (a.race === 'orc' && b.race === 'dwarf')) v -= 20;
    if ((a.race === 'dwarf' && b.race === 'elf') || (a.race === 'elf' && b.race === 'dwarf')) v -= 8;
    return v + rng.int(-15, 15);
  }
  getRel(a, b) { return a.rel[b.id] ?? 0; }
  setRel(a, b, v) { a.rel[b.id] = clamp(v, -100, 100); b.rel[a.id] = clamp(v, -100, 100); }
  addRel(a, b, d) { this.setRel(a, b, this.getRel(a, b) + d); }
  atWar(a, b) { return a.wars.includes(b.id); }
  setWar(a, b, on, silent = false) {
    if (on === this.atWar(a, b)) return;
    if (on) { a.wars.push(b.id); b.wars.push(a.id); if (!this._joining) { this._joining = true; try { joinAllies(this, a, b); joinAllies(this, b, a); } finally { this._joining = false; } } }
    else { a.wars = a.wars.filter(x => x !== b.id); b.wars = b.wars.filter(x => x !== a.id); }
    if (silent) return;
    const g = this.g;
    if (on) g.log(`${a.name} declarou GUERRA contra ${b.name}!`, 'war', null, 0, { tile: a.tile });
    else g.log(`${a.name} e ${b.name} assinaram a paz`, 'peace', null, 0, { tile: a.tile });
    // reflete no reino local
    const k = this.localKingdom();
    if (k && (a.local || b.local)) {
      const other = a.local ? b : a;
      for (const u of k.members) u.addThought(on ? 'guerra' : 'paz', on ? `Em guerra com ${other.name}` : 'A guerra acabou', on ? -5 : 8, 3, g);
      if (on) g.sound('horn');
    }
  }
  updateSoldiers(f) {
    if (f.local) return;
    f.soldiers = Math.round(f.pop * (f.kind === 'bandits' || f.kind === 'undead' ? 0.9 : f.race === 'orc' ? 0.35 : 0.22));
  }
  localKingdom() { const g = this.g; return g && g.kingdoms.get(g.colonyKid); }
  syncLocal() {
    const f = this.local, k = this.localKingdom();
    if (!f || !k) return;
    f.pop = k.pop + this.awayCount();
    f.soldiers = k.members.filter(u => u.role === 'soldier' || u.role === 'king').length;
    f.wealth = Math.round(Object.entries(k.stock).reduce((a, [r, v]) => a + v * (PRICE[r] || 1), 0));
    f.name = k.name; f.color = k.color; f.race = k.race;
  }
  awayCount() { let n = 0; for (const t of this.travelers) if (t.units) n += t.units.length; for (const gr of this.groups) if (gr.kind === 'out') n += gr.left.length; return n; }

  // ---------------- tempo ----------------
  tick(g) {
    this.g = g;
    for (const t of this.travelers) {
      t.t += 1 / t.dur;
      if (t.t >= 1 && !t.done) { t.done = true; this.arrive(g, t); }
    }
    this.travelers = this.travelers.filter(t => !t.done);
    monstersTick(this, g);
    if (g.tick % 20 === 0) this.updateGroups(g);
  }
  daily(g) {
    this.g = g;
    this.syncLocal();
    const all = [...this.factions.values()].filter(f => !f.dead);
    const P = this.planet;
    for (const f of all) {
      if (f.local) continue;
      if (f.kind === 'kingdom') {
        const hab = BIOMES[P.biome[f.tile]].hab;
        const cap = 60 + hab * 140;
        f.pop = Math.max(0, Math.round(f.pop + f.pop * 0.015 * hab * (1 - f.pop / cap) * rng.range(0.3, 1.5) + rng.range(-1, 1.5)));
        f.wealth += Math.round(f.pop * 0.4);
      } else f.pop = clamp(f.pop + rng.int(-1, 2), 0, f.kind === 'undead' ? 60 : 35);
      this.updateSoldiers(f);
      if (f.pop <= 2) this.destroy(f, null);
    }
    // diplomacia
    for (const a of all) for (const b of all) {
      if (a.id >= b.id || a.dead || b.dead) continue;
      if (a.kind !== 'kingdom' || b.kind !== 'kingdom') continue;
      const d = P.tileDist(a.tile, b.tile);
      let delta = rng.range(-2, 2);
      if (d < 6) delta -= 1.5; else if (d > 18) delta += 0.8;
      if (a.race !== b.race) delta -= (a.race === 'orc' || b.race === 'orc') ? 1.6 : 0.4; else delta += 0.8;
      delta -= ((a.aggression ?? 0.4) + (b.aggression ?? 0.4)) * 0.8;
      for (const e of a.wars) if (b.wars.includes(e)) delta += 2.5;
      this.addRel(a, b, delta);
      const r = this.getRel(a, b);
      if (!this.atWar(a, b) && r < -50 && d < 16) {
        const agg = a.local ? (this.localKingdom()?.aggression ?? 0.4) : a.aggression;
        const bgg = b.local ? (this.localKingdom()?.aggression ?? 0.4) : b.aggression;
        if (rng.chance(Math.max(agg, bgg) * 0.25)) this.setWar(a, b, true);
      } else if (this.atWar(a, b) && rng.chance(0.08 + (r > -30 ? 0.15 : 0))) { this.setWar(a, b, false); this.setRel(a, b, -15); }
    }
    // ações das facções
    for (const f of all) {
      if (f.local || f.dead) continue;
      for (const eid of f.wars) {
        const e = this.factions.get(eid);
        if (!e || e.dead) continue;
        if (e.kind !== 'kingdom') continue;
        const d = P.tileDist(f.tile, e.tile);
        if (d > (e.local ? 20 : 10)) continue;
        const pRaid = (f.kind === 'bandits' ? 0.2 : f.kind === 'undead' ? 0.12 : 0.28) * (e.local ? 1 : 0.3);
        if (e.local && (this.g.day < 8 || this.travelers.some(t => t.to === e.id && t.kind === 'raid') || this.groups.some(gr => gr.kind === 'raid'))) continue;
        if (rng.chance(pRaid) && f.soldiers >= 3 && !this.travelers.some(t => t.from === f.id && t.to === e.id && t.kind === 'raid')) {
          const cap = e.local ? clamp(Math.round(e.pop * 0.35), 2, 12) : 30;
          const size = clamp(Math.round(f.soldiers * rng.range(0.2, 0.45)), 2, cap);
          f.soldiers -= size;
          this.travel({ kind: 'raid', from: f.id, to: e.id, size });
        }
      }
      if (f.kind === 'kingdom') {
        for (const o of all) {
          if (o === f || o.dead || o.kind !== 'kingdom' || this.atWar(f, o) || this.getRel(f, o) < 0) continue;
          const d = P.tileDist(f.tile, o.tile);
          if (d > 16) continue;
          if (rng.chance((o.local ? 0.2 : 0.06) / roadSpeed(this, f.id, o.id))) this.travel({ kind: 'caravan', from: f.id, to: o.id });
          if (o.local && rng.chance(0.04)) this.travel({ kind: 'envoy', from: f.id, to: o.id });
        }
      }
    }
    // novas facções de vez em quando
    if (rng.chance(0.05) && all.filter(f => f.kind === 'bandits').length < 4) {
      const lf = this.local; const tile = this.freeTile(lf ? lf.tile : -1, 3, 10, false);
      if (tile >= 0) { const f = this.createFaction({ kind: 'bandits', race: 'bandit', tile, pop: rng.int(6, 14), aggression: 1 }); this.updateSoldiers(f); for (const o of all) if (o !== f) { this.setRel(f, o, -100); if (o.kind === 'kingdom') this.setWar(f, o, true, true); } g.log(`Um novo covil de bandidos surgiu: ${f.name}`, 'danger', null, 0, { tile }); }
    }
    if (rng.chance(0.02) && all.filter(f => f.kind === 'kingdom').length < 9) {
      const tile = this.freeTile(-1, 0, 99, true);
      if (tile >= 0) { const f = this.createFaction({ kind: 'kingdom', race: rng.pick(['human', 'elf', 'orc', 'dwarf', 'lizard']), tile, pop: rng.int(15, 30), founded: g.day }); this.updateSoldiers(f); for (const o of all) if (o !== f) this.setRel(f, o, this.baseRel(f, o)); g.log(`Colonos fundaram um novo reino distante: ${f.name}`, 'kingdom', null, 0, { tile }); }
    }
    for (const d of this.dungeons) if (d.cleared && g.day - d.clearedDay > 24 && rng.chance(0.1)) { d.cleared = false; d.level = Math.min(6, d.level + 1); d.rooms = 3 + d.level; g.log(`Criaturas voltaram a habitar ${d.name}, mais perigosas que antes`, 'danger', null, 0, { tile: d.tile }); }
    legendsDaily(this, g);
    this.localDecisions(g);
  }

  // decisões do reino observado (expedições)
  localDecisions(g) {
    const k = this.localKingdom(), lf = this.local;
    if (!k || !lf || k.dead) return;
    const P = this.planet, s = k.stock;
    const busy = kind => this.groups.some(gr => gr.kind === 'out' && gr.mission === kind) || this.travelers.some(t => t.from === lf.id && t.mission === kind);
    const adults = k.members.filter(u => !u.isChild && u.role !== 'king' && !u.groupId);
    // caravana comercial
    const surplus = Math.max(0, s.wood - 90) + Math.max(0, s.stone - 70) + Math.max(0, s.food - k.pop * 10);
    if (k.pop >= 10 && surplus > 40 && !busy('trade') && rng.chance(0.35)) {
      const target = [...this.factions.values()].filter(f => !f.dead && !f.local && f.kind === 'kingdom' && !this.atWar(f, lf) && this.getRel(f, lf) > -20 && P.tileDist(f.tile, lf.tile) < 14).sort((a, b) => P.tileDist(a.tile, lf.tile) - P.tileDist(b.tile, lf.tile))[0];
      if (target) {
        const traders = adults.filter(u => u.role === 'worker').sort((a, b) => b.skills.social - a.skills.social).slice(0, 2);
        const guard = adults.find(u => u.role === 'soldier');
        if (traders.length) {
          const goods = {};
          const take = (r, keep) => { const v = Math.min(60, Math.max(0, Math.floor(s[r] - keep))); if (v > 0) { goods[r] = v; s[r] -= v; } };
          take('wood', 90); take('stone', 70); take('food', k.pop * 10);
          this.sendOut(g, 'trade', target, guard ? [...traders, guard] : traders, goods);
        }
      }
    }
    // expedição de guerra
    for (const eid of lf.wars) {
      if (busy('war')) break;
      const e = this.factions.get(eid);
      if (!e || e.dead || P.tileDist(e.tile, lf.tile) > 14) continue;
      const soldiers = adults.filter(u => u.role === 'soldier' && u.hp > u.maxHp * 0.7);
      const myStr = soldiers.reduce((a, u) => a + 1 + u.skills.combate / 8, 0);
      if (k.pop >= 12 && soldiers.length >= 5 && myStr > e.soldiers * 1.1 && rng.chance(e.kind === 'bandits' ? 0.4 : 0.25)) {
        const army = soldiers.slice(0, soldiers.length - 2);
        this.sendOut(g, 'war', e, army, {});
        break;
      }
    }
    // aventura em masmorras
    if (k.pop >= 9 && !busy('dungeon') && rng.chance(0.18)) {
      const heroes = adults.filter(u => u.hp > u.maxHp * 0.8 && u.id !== k.smith).sort((a, b) => ((b.level || 1) + (b.role === 'soldier' ? 2 : 0)) - ((a.level || 1) + (a.role === 'soldier' ? 2 : 0))).slice(0, 4);
      const avg = heroes.reduce((a, u) => a + (u.level || 1), 0) / Math.max(1, heroes.length);
      const d = this.dungeons.filter(d => !d.cleared && P.tileDist(d.tile, lf.tile) < 13 && d.level <= 1 + avg / 3).sort((a, b) => P.tileDist(a.tile, lf.tile) - P.tileDist(b.tile, lf.tile))[0];
      if (d && heroes.length >= 3) this.sendOut(g, 'dungeon', { id: -1, tile: d.tile, name: d.name, dungeon: d.id }, heroes, {});
    }
    // colonização
    if (k.pop >= 26 && !busy('settle') && rng.chance(0.08) && s.food > 40 && s.wood > 40) {
      const tile = this.freeTile(lf.tile, 3, 7, true);
      if (tile >= 0) {
        const settlers = adults.filter(u => u.role === 'worker').slice(0, 5);
        if (settlers.length >= 4) { s.food -= 30; s.wood -= 30; this.sendOut(g, 'settle', { tile, id: -1, name: 'novas terras' }, settlers, {}); }
      }
    }
  }

  // ---------------- viajantes ----------------
  travel(o) {
    const P = this.planet;
    const from = this.factions.get(o.from), to = o.toTile !== undefined ? null : this.factions.get(o.to);
    const a = o.fromTile ?? from.tile, b = o.toTile ?? to.tile;
    const d = P.tileDist(a, b);
    const rs = from && to ? roadSpeed(this, from.id, to.id) : 1;
    const tv = Object.assign({ id: NEXT_TRAV++, t: 0, dur: Math.max(400, Math.round(d * (o.kind === 'raid' || o.mission === 'war' ? 200 : 260) * rs)), a, b }, o);
    this.travelers.push(tv);
    return tv;
  }
  arrive(g, t) {
    const from = this.factions.get(t.from), to = t.to !== undefined ? this.factions.get(t.to) : null;
    if (t.kind === 'return') { this.returnHome(g, t); return; }
    if (t.kind === 'expedition') { this.resolveExpedition(g, t, from, to); return; }
    if (!to || to.dead) { if (from && t.size) from.soldiers += t.size; return; }
    if (to.local) { this.arriveLocal(g, t, from, to); return; }
    // entre facções abstratas
    if (t.kind === 'raid' && from && !from.dead) {
      const atk = t.size * (from.race === 'orc' ? 1.2 : 1), def = to.soldiers + to.pop * 0.05;
      const ratio = atk / (atk + def);
      const kill = Math.round(to.soldiers * ratio * 0.5 + to.pop * ratio * 0.05);
      to.pop = Math.max(0, to.pop - kill); to.soldiers = Math.max(0, to.soldiers - kill);
      const lost = Math.round(t.size * (1 - ratio) * 0.6);
      from.soldiers += t.size - lost; from.pop = Math.max(0, from.pop - lost);
      const loot = Math.round(to.wealth * ratio * 0.2); to.wealth -= loot; from.wealth += loot;
      if (to.kind === 'kingdom' && (to.pop < 8 || (ratio > 0.75 && rng.chance(0.3)))) this.destroy(to, from);
      else if (rng.chance(0.3)) this.news.unshift({ day: g.day, text: `${from.name} atacou ${to.name}` });
    }
    if (t.kind === 'caravan' && from && !from.dead) { this.addRel(from, to, 2); from.wealth += 10; to.wealth += 10; addRoadTrip(this, from, to); }
  }
  destroy(f, by) {
    if (f.dead) return;
    f.dead = true;
    for (const o of this.factions.values()) { o.wars = o.wars.filter(x => x !== f.id); }
    const g = this.g;
    if (f.local) return; // o reino local cai pelo próprio mapa
    const txt = f.kind === 'kingdom' ? (by ? `${f.name} foi arrasado por ${by.name}` : `${f.name} desapareceu da história`) : (by ? `${f.name} foi destruído por ${by.name}` : `${f.name} se dispersou`);
    g.log(txt, f.kind === 'kingdom' ? 'kingdom' : 'good', null, 0, { tile: f.tile });
    if (by) by.wealth += Math.round(f.wealth * 0.5);
  }

  // chegada ao mapa observado
  arriveLocal(g, t, from, to) {
    if (!from || from.dead) return;
    const ang = this.planet.bearing(to.tile, from.tile);
    const dir = DIRS[Math.round(((ang / (Math.PI * 2)) * 8 + 8)) % 8];
    if (t.kind === 'raid') {
      const units = [];
      for (let i = 0; i < t.size; i++) {
        const race = from.kind === 'bandits' ? 'bandit' : from.kind === 'undead' ? 'zombie' : from.race;
        const p = g.edgeSpawn(ang, 3);
        if (!p) break;
        const u = g.spawnPerson(race, p.x, p.y, { kingdom: -1, faction: race === 'bandit' ? 'bandit' : race === 'zombie' ? 'undead' : 'raider', age: rng.int(18, 40) });
        u.raider = true; u.wf = from.id; u.role = 'soldier';
        u.skills.combate = Math.min(20, u.skills.combate + rng.int(0, 3));
        u.level = rng.int(1, 3) + Math.floor(g.day / 20);
        if (race !== 'zombie' && race !== 'bandit') {
          const mat = rng.pick(['bronze', 'ferro', 'ferro', 'aco']);
          equipItem(u, makeItem({ base: from.race === 'orc' ? 'machado' : rng.pick(['espada', 'maca']), material: mat, rarity: rng.chance(0.1) ? 1 : 0, origin: `Forjado em ${from.name}` }));
          if (rng.chance(0.7)) equipItem(u, makeItem({ base: rng.pick(['broquel', 'escudo']), material: mat, rarity: 0, origin: `Forjado em ${from.name}` }));
          if (rng.chance(0.5)) equipItem(u, makeItem({ base: rng.pick(['gibao', 'cota']), material: rng.chance(0.5) ? 'couro' : 'ferro', rarity: 0, origin: `Forjado em ${from.name}` }));
        }
        refreshMaxHp(u); u.hp = u.maxHp;
        units.push(u);
      }
      if (!units.length) return;
      const gr = this.newGroup({ kind: 'raid', fid: from.id, units: units.map(u => u.id), initial: units.length, state: 'assault', angle: ang });
      units.forEach(u => { u.groupId = gr.id; });
      g.log(`Uma força de ${units.length} guerreiros de ${from.name} invadiu pelo ${dir}!`, 'war', { x: units[0].x, y: units[0].y });
      g.raidAlarm(units);
      sendReinforcements(this, g, from);
      g.sound('horn');
      g.emit('alert', { x: units[0].x, y: units[0].y });
    } else if (t.kind === 'caravan' || t.kind === 'envoy') {
      const units = [];
      const n = t.kind === 'envoy' ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const p = g.edgeSpawn(ang, 2); if (!p) break;
        const u = g.spawnPerson(from.race, p.x, p.y, { kingdom: -1, faction: 'trader', age: rng.int(20, 45) });
        u.wf = from.id;
        if (i > 0) { equipItem(u, makeItem({ base: 'espada', material: 'ferro', rarity: 0 })); equipItem(u, makeItem({ base: 'escudo', material: 'ferro', rarity: 0 })); u.role = 'soldier'; u.hp = u.maxHp; }
        else if (t.kind === 'envoy') u.look.hat = 'pnty';
        units.push(u);
      }
      if (!units.length) return;
      let mule = null;
      if (t.kind === 'caravan') { addRoadTrip(this, from, to); mule = g.spawnAnimal('mule', units[0].x + 10, units[0].y); mule.wf = from.id; mule.leader = units[0].id; }
      const gr = this.newGroup({ kind: t.kind, fid: from.id, units: units.map(u => u.id), initial: units.length, state: 'go', angle: ang, mule: mule && mule.id });
      units.forEach(u => { u.groupId = gr.id; }); if (mule) mule.groupId = gr.id;
      g.log(t.kind === 'envoy' ? `Um emissário de ${from.name} chegou pelo ${dir}` : `Uma caravana de mercadores de ${from.name} chegou pelo ${dir}`, 'good', { x: units[0].x, y: units[0].y });
    }
  }
  newGroup(o) { const gr = Object.assign({ id: NEXT_GROUP++, start: this.g.tick, left: [] }, o); this.groups.push(gr); return gr; }

  // envia unidades do mapa local para fora (caravana, exército, colonos)
  sendOut(g, mission, target, units, goods) {
    const lf = this.local;
    if (!lf || !units.length) return;
    const ang = this.planet.bearing(lf.tile, target.tile);
    const gr = this.newGroup({ kind: 'out', mission, dungeon: target.dungeon, monster: target.monster, fid: lf.id, target: target.id, targetTile: target.tile, units: units.map(u => u.id), initial: units.length, state: 'leave', angle: ang, goods, left: [] });
    for (const u of units) { u.groupId = gr.id; u.job = null; u.home = -1; u.setJob({ type: 'leave', angle: ang }, mission === 'war' ? `Marchando contra ${target.name}` : mission === 'trade' ? `Partindo em caravana para ${target.name}` : mission === 'hunt' ? `Partindo para caçar ${target.name}` : mission === 'dungeon' ? `Partindo para ${target.name}` : 'Partindo para fundar uma colônia'); }
    const txt = mission === 'hunt' ? `${units.length} caçadores partiram atrás de ${target.name}` : mission === 'dungeon' ? `${units.length} aventureiros partiram para explorar ${target.name}` : mission === 'war' ? `Um exército de ${units.length} soldados partiu para atacar ${target.name}` : mission === 'trade' ? `Uma caravana partiu para negociar com ${target.name}` : mission === 'rebels' ? `Os rebeldes deixaram a cidade` : `${units.length} colonos partiram para fundar uma nova colônia`;
    g.log(txt, mission === 'war' ? 'war' : 'info', { x: units[0].x, y: units[0].y });
  }
  onUnitLeft(g, u) {
    const gr = this.groups.find(x => x.id === u.groupId);
    if (!gr) return;
    (gr.leftIds ||= []).push(u.id);
    if (gr.kind === 'out') gr.left.push(serializeUnit(u));
    if (gr.kind === 'raid') { const f = this.factions.get(gr.fid); if (f) f.soldiers += 1; }
  }

  updateGroups(g) {
    const k = this.localKingdom();
    for (const gr of this.groups) {
      const alive = gr.units.map(id => g.unitById(id)).filter(u => u && !u.dead);
      const f = this.factions.get(gr.fid);
      if (gr.kind === 'raid') {
        const lostRatio = 1 - alive.length / gr.initial;
        if (gr.state === 'assault' && (lostRatio >= 0.5 || g.tick - gr.start > DAY_TICKS * 1.2)) {
          gr.state = 'retreat';
          for (const u of alive) { u.job = null; u.setJob({ type: 'leave', angle: gr.angle, run: true }, 'Recuando'); }
          if (alive.length) g.log(`Os invasores de ${f ? f.name : '?'} estão recuando!`, 'good', { x: alive[0].x, y: alive[0].y });
          if (k) for (const u of k.members) u.addThought('defesa', 'Repelimos os invasores', 8, 2, g);
          if (f && this.local) this.addRel(f, this.local, -5);
        }
        if (!alive.length) gr.done = true;
      } else if (gr.kind === 'caravan' || gr.kind === 'envoy') {
        const killed = gr.initial - alive.length - (gr.leftIds || []).length;
        if (!alive.length) { gr.done = true; if (f && this.local && killed > 0 && !(gr.leftIds || []).length) { this.addRel(f, this.local, -30); g.log(`A comitiva de ${f.name} foi atacada em nossas terras. Eles não vão esquecer.`, 'drama'); } continue; }
        const lead = alive[0];
        if (gr.state === 'go') {
          const store = k && k.nearestStore(g, lead);
          if (!store) { gr.state = 'leave'; continue; }
          if (!lead.job || lead.job.type !== 'march') for (const u of alive) if (!u.job || u.job.type === 'wander') u.setJob({ type: 'march', dest: store.door, run: false }, gr.kind === 'envoy' ? 'Indo ao salão' : 'Indo ao armazém');
          if (Math.hypot((store.door % g.world.w) * TILE - lead.x, ((store.door / g.world.w) | 0) * TILE - lead.y) < TILE * 2) { gr.state = 'stay'; gr.stayT = g.tick; }
        } else if (gr.state === 'stay') {
          for (const u of alive) if (!u.job) u.setJob({ type: 'wander', near: false }, gr.kind === 'envoy' ? 'Conversando com o soberano' : 'Negociando');
          if (g.tick - gr.stayT > 260) { this.doTrade(g, gr, f); gr.state = 'leave'; }
        } else if (gr.state === 'leave' && !gr.leaving) {
          gr.leaving = true;
          for (const u of alive) { u.job = null; u.setJob({ type: 'leave', angle: gr.angle }, 'Partindo'); }
        }
        if (gr.leaving && alive.every(u => u.left || u.dead)) gr.done = true;
      } else if (gr.kind === 'allyhelp') {
        updateAllyGroup(this, g, gr);
      } else if (gr.kind === 'out') {
        // todos saíram do mapa (ou morreram) -> viajante no globo
        if (alive.length === 0) {
          gr.done = true;
          if (!gr.left.length) continue;
          if (gr.mission === 'rebels') { this.foundRebels(g, gr); continue; }
          this.travel({ kind: 'expedition', mission: gr.mission, from: gr.fid, to: gr.target >= 0 ? gr.target : undefined, toTile: gr.target < 0 ? gr.targetTile : undefined, units: gr.left, goods: gr.goods, dungeon: gr.dungeon, monster: gr.monster });
        }
      }
    }
    this.groups = this.groups.filter(gr => !gr.done);
  }

  doTrade(g, gr, f) {
    const k = this.localKingdom();
    if (!k || !f) return;
    if (gr.kind === 'envoy') {
      this.addRel(f, this.local, 12);
      const gift = rng.int(1, 3);
      k.stock.gold += gift;
      g.log(`O emissário de ${f.name} trouxe presentes (${gift} ouro) e boas palavras. Relações melhoraram.`, 'good');
      return;
    }
    const s = k.stock;
    const sold = {}; let value = 0;
    const sell = (r, keep) => { const v = Math.min(40, Math.max(0, Math.floor(s[r] - keep))); if (v > 0) { sold[r] = v; s[r] -= v; value += v * PRICE[r]; } };
    sell('wood', 80); sell('stone', 60); sell('food', k.pop * 9);
    value *= 1.1;
    const bought = {};
    const buy = (r, max) => { const n = Math.min(max, Math.floor(value / PRICE[r])); if (n > 0) { bought[r] = n; s[r] += n; value -= n * PRICE[r]; } };
    if (s.food < k.pop * 5) buy('food', 50);
    if (s.iron < 25) buy('iron', 15);
    buy('gold', 6);
    const fmt = o => Object.entries(o).map(([r, v]) => `${v} ${({ food: 'comida', wood: 'madeira', stone: 'pedra', iron: 'ferro', gold: 'ouro' })[r]}`).join(', ');
    this.addRel(f, this.local, 4);
    if (Object.keys(sold).length) g.log(`Comércio com ${f.name}: vendemos ${fmt(sold)} e compramos ${fmt(bought) || 'nada'}`, 'good');
  }

  resolveExpedition(g, t, from, to) {
    const P = this.planet;
    if (t.mission === 'dungeon') { this.resolveDungeon(g, t); return; }
    if (t.mission === 'hunt') { resolveHunt(this, g, t); return; }
    const units = t.units;
    const ret = { kind: 'return', from: t.to, to: t.from, fromTile: t.b, toTile: t.a, units, goods: {}, mission: t.mission, fid: t.from };
    const dead = [];
    if (t.mission === 'settle') {
      if (!P.habitable(t.b) || [...this.factions.values()].some(f => !f.dead && f.tile === t.b)) { ret.note = 'não encontraram terras livres'; this.travel(ret); return; }
      const nf = this.createFaction({ kind: 'kingdom', race: from ? from.race : 'human', tile: t.b, pop: units.length * 3, wealth: 60, founded: g.day });
      if (from) { nf.color = undefined; }
      this.updateSoldiers(nf);
      for (const o of this.factions.values()) if (o !== nf) this.setRel(nf, o, o === from ? 70 : this.baseRel(nf, o));
      g.log(`Colonos de ${from ? from.name : '?'} fundaram ${nf.name}, uma nova civilização aliada`, 'kingdom', null, 0, { tile: t.b });
      return;
    }
    if (!to || to.dead) { ret.note = 'encontraram apenas ruínas'; this.travel(ret); return; }
    if (t.mission === 'trade') {
      if (from && to) addRoadTrip(this, from, to, 2);
      let value = Object.entries(t.goods || {}).reduce((a, [r, v]) => a + v * PRICE[r], 0) * 1.25;
      const got = {};
      for (const [r, max] of [['iron', 20], ['gold', 8], ['food', 60]]) { const n = Math.min(max, Math.floor(value / PRICE[r])); if (n > 0) { got[r] = n; value -= n * PRICE[r]; } }
      ret.goods = got;
      this.addRel(to, from, 8);
      for (const u of units) { u.skills.social = Math.min(20, u.skills.social + 0.5); }
      g.log(`Nossa caravana chegou a ${to.name} e fez bons negócios`, 'good', null, 0, { tile: to.tile });
    } else if (t.mission === 'war') {
      const atk = units.reduce((a, u) => { const st = stats(u); return a + 1 + u.skills.combate / 8 + (u.level || 1) * 0.12 + st.atk * 0.08 + st.def * 0.05 + (u.chosen ? 6 : 0); }, 0);
      const def = to.soldiers * (to.kind === 'bandits' ? 0.9 : 1.1) + (to.kind === 'kingdom' ? 3 : 0);
      const ratio = atk / (atk + def + 0.01);
      for (const u of units) {
        if (!u.chosen && rng.chance((1 - ratio) * 0.55)) { dead.push(u); continue; }
        u.skills.combate = Math.min(20, u.skills.combate + 1); u.kills = (u.kills || 0) + rng.int(0, 2);
        u.hp = Math.max(5, u.hp - rng.int(0, 15));
      }
      const kills = Math.round(to.soldiers * ratio * 0.7);
      to.soldiers = Math.max(0, to.soldiers - kills); to.pop = Math.max(0, to.pop - kills);
      const victory = ratio > 0.55;
      if (victory) {
        const loot = Math.round(to.wealth * 0.3);
        to.wealth -= loot;
        ret.goods = { gold: Math.round(loot / 10), food: Math.min(60, loot), iron: Math.round(loot / 15) };
        if (to.kind !== 'kingdom' || to.pop < 10) this.destroy(to, from);
        g.log(`VITÓRIA! Nosso exército venceu ${to.name}${to.dead ? ' e arrasou o lugar' : ''}. ${dead.length} caíram em batalha.`, 'war', null, 0, { tile: to.tile });
      } else g.log(`Derrota! Nosso exército foi repelido por ${to.name}. ${dead.length} caíram em batalha.`, 'war', null, 0, { tile: to.tile });
      if (to.kind === 'kingdom' && !to.dead) this.addRel(to, from, -15);
      ret.units = units.filter(u => !dead.includes(u));
      for (const u of dead) g.log(`${u.name} ${u.surname} morreu em batalha em ${to.name}`, 'death');
      ret.victory = victory;
    }
    if (ret.units.length) this.travel(ret);
  }

  returnHome(g, t) {
    const lf = this.factions.get(t.to);
    if (!lf || !lf.local) { // a terra natal não está sendo observada: viram população abstrata
      if (lf) lf.pop += t.units.length;
      return;
    }
    const k = this.localKingdom();
    const ang = this.planet.bearing(lf.tile, t.fromTile);
    const back = [];
    for (const d of t.units) {
      const p = g.edgeSpawn(ang, 2); if (!p) continue;
      const u = reviveUnit(d);
      u.x = p.x; u.y = p.y; u.groupId = null; u.kingdom = k ? k.id : -1;
      g.addUnit(u); back.push(u);
      if (u.bag && u.bag.length) {
        for (const it of u.bag) { const cur = u.equip?.[it.slot]; if (itemPower(it) > itemPower(cur)) { const old = equipItem(u, it); if (old && k) k.armory.push(old); } else if (k) k.armory.push(it); }
        u.bag = [];
      }
      u.note(g, t.mission === 'war' ? 'Voltou da guerra' : 'Voltou de viagem');
    }
    if (k && t.goods) for (const [r, v] of Object.entries(t.goods)) k.stock[r] = (k.stock[r] || 0) + v;
    const fmt = Object.entries(t.goods || {}).filter(([, v]) => v > 0).map(([r, v]) => `${v} ${({ food: 'comida', wood: 'madeira', stone: 'pedra', iron: 'ferro', gold: 'ouro' })[r]}`).join(', ');
    if (back.length) g.log(`${t.mission === 'war' ? 'O exército voltou' : t.mission === 'dungeon' ? 'Os aventureiros voltaram' : 'A caravana voltou'} para casa${fmt ? ' trazendo ' + fmt : ''}${t.note ? ' (' + t.note + ')' : ''}`, 'good', { x: back[0].x, y: back[0].y }, back[0].id);
  }

  foundRebels(g, gr) {
    const lf = this.local;
    const tile = this.freeTile(lf.tile, 2.5, 6, true);
    if (tile < 0) return;
    const nf = this.createFaction({ kind: 'kingdom', race: lf.race, tile, pop: gr.left.length * 3 + 5, wealth: 50, founded: g.day, aggression: 0.8 });
    this.updateSoldiers(nf);
    for (const o of this.factions.values()) if (o !== nf) this.setRel(nf, o, o === lf ? -80 : this.baseRel(nf, o));
    this.setWar(nf, lf, true, true);
    g.log(`Os rebeldes fundaram ${nf.name} e juraram vingança`, 'war', null, 0, { tile });
  }

  // ---------------- poderes sobre facções ----------------
  godWar(f) { const lf = this.local; if (!lf || f === lf) return; this.setRel(f, lf, -80); this.setWar(f, lf, true); }
  godPeace(f) { const lf = this.local; if (!lf) return; if (this.atWar(f, lf)) this.setWar(f, lf, false); this.setRel(f, lf, 20); }
  godRaidNow(f) { const lf = this.local; if (!lf || f.dead) return; const size = clamp(Math.round(Math.max(f.soldiers, 6) * 0.4), 3, 12); this.travel({ kind: 'raid', from: f.id, to: lf.id, size }); this.g.log(`Uma força de ${f.name} marcha contra nós!`, 'war', null, 0, { tile: f.tile }); }
  godCaravan(f) { const lf = this.local; if (!lf || f.dead) return; this.travel({ kind: 'caravan', from: f.id, to: lf.id }); }
  godFound(g, tile, race) {
    const f = this.createFaction({ kind: 'kingdom', race, tile, pop: rng.int(15, 30), founded: g.day });
    this.updateSoldiers(f);
    for (const o of this.factions.values()) if (o !== f) this.setRel(f, o, this.baseRel(f, o));
    g.log(`Por vontade divina nasce ${f.name}`, 'kingdom', null, 0, { tile });
    return f;
  }

  // ---------------- masmorras ----------------
  spawnDungeons(near, n) {
    const P = this.planet;
    const TYPES = [
      { type: 'cripta', names: ['Cripta de Ossomorto', 'Catacumbas do Rei Esquecido', 'Mausoléu Sombrio'], mobs: ['esqueletos', 'carniçais', 'espectros'], boss: 'um Lich ancião' },
      { type: 'caverna', names: ['Caverna das Aranhas', 'Toca do Troll', 'Gruta Uivante'], mobs: ['aranhas gigantes', 'morcegos vampiros', 'goblins'], boss: 'um Troll das cavernas' },
      { type: 'ruina', names: ['Torre Arruinada do Mago', 'Fortaleza Caída', 'Templo Afundado'], mobs: ['cultistas', 'gárgulas', 'cavaleiros amaldiçoados'], boss: 'um Cavaleiro da Morte' },
      { type: 'mina', names: ['Mina Abandonada dos Anões', 'Fendas de Mitril', 'Poço Profundo'], mobs: ['kobolds', 'golens de pedra', 'vermes da rocha'], boss: 'um Golem de mitril' },
      { type: 'covil', names: ['Covil do Dragão Vermelho', 'Ninho das Serpes', 'Pico do Wyvern'], mobs: ['kobolds', 'serpes', 'dragonetes'], boss: 'um Dragão jovem' },
    ];
    for (let i = 0; i < n; i++) {
      let tile = -1;
      for (let t = 0; t < 2000 && tile < 0; t++) {
        const c = rng.int(0, P.count - 1);
        if (!P.isLand(c)) continue;
        if (near >= 0) { const d = P.tileDist(near, c); if (d < 2 || d > (i < 4 ? 9 : 25)) continue; }
        if ([...this.factions.values()].some(f => f.tile === c) || this.dungeons.some(d => d.tile === c)) continue;
        tile = c;
      }
      if (tile < 0) continue;
      const T = rng.pick(TYPES);
      const level = Math.min(6, 1 + Math.floor(i / 2) + rng.int(0, 1));
      this.dungeons.push({ id: this.dungeons.length + 1, tile, type: T.type, name: rng.pick(T.names.filter(nm => !this.dungeons.some(d => d.name === nm))) || T.names[0], mobs: T.mobs, boss: T.boss, level, rooms: 3 + level, cleared: false, visits: 0, gold: 20 + level * 25 });
    }
  }
  resolveDungeon(g, t) {
    const d = this.dungeons.find(x => x.id === t.dungeon);
    const party = t.units.map(reviveUnit);
    const ret = { kind: 'return', from: undefined, to: t.from, fromTile: t.b, toTile: t.a, units: [], goods: {}, mission: 'dungeon', fid: t.from };
    if (!d) { ret.units = t.units; this.travel(ret); return; }
    d.visits++;
    const power = u => { const st = stats(u); return (u.level || 1) * 1.6 + st.atk * 0.9 + st.def * 0.7 + (u.skills.combate || 0) * 0.4 + u.hp / 15 + (u.chosen ? 30 : 0); };
    const found = []; let gold = 0, rooms = 0; const fallen = [];
    let alive = party.slice();
    for (let r = 1; r <= d.rooms && alive.length; r++) {
      const boss = r === d.rooms;
      const mlevel = d.level * 3 + r;
      const mpower = mlevel * 2.4 * rng.range(0.75, 1.25) * (boss ? 2.4 : 1) * (1 + alive.length * 0.15);
      const pp = alive.reduce((a, u) => a + power(u), 0);
      const ratio = pp / (pp + mpower);
      for (const u of alive) {
        if (rng.chance((1 - ratio) * 0.6)) u.hp -= rng.range(6, 22) * (1.4 - ratio) * (boss ? 1.5 : 1) * (u.chosen ? 0.3 : 1);
        if (u.hp <= 0 && u.chosen) u.hp = 1;
        if (u.hp <= 0) { fallen.push(u); continue; }
        addXp(u, Math.round(mlevel * 9 * (boss ? 3 : 1)), null);
        u.kills = (u.kills || 0) + rng.int(0, 2);
      }
      alive = alive.filter(u => u.hp > 0);
      if (!alive.length) break;
      if (ratio < 0.33 && !boss) break; // recuam
      rooms = r;
      if (rng.chance(0.45 + (boss ? 1 : 0))) {
        const finder = rng.pick(alive);
        const it = randomLoot(d.level + (boss ? 2 : 0), `Encontrado em ${d.name} por ${finder.name} ${finder.surname}`, g.dateShort());
        if (boss && it.rarity < 2) it.rarity = 2;
        finder.bag.push(it); found.push(it);
      }
      gold += rng.int(2, 6) * d.level;
      if (boss) { d.cleared = true; d.clearedDay = g.day; gold += d.gold; }
    }
    for (const u of alive) { u.hp = Math.max(1, u.hp); u.note(g, `Explorou ${d.name}`); }
    for (const u of fallen) g.log(`${u.fullName} morreu nas profundezas de ${d.name}`, 'death');
    ret.units = alive.map(serializeUnit);
    ret.goods = { gold };
    const loot = found.map(it => `${it.name} (${['comum', 'incomum', 'raro', 'épico', 'LENDÁRIO'][it.rarity]})`).join(', ');
    const enemy = rng.pick(d.mobs);
    if (d.cleared) { const ch = alive.find(u => u.chosen); if (ch) { deed(g, ch, 'dungeon'); const live = g.unitById(ch.id); if (live && live !== ch) live.prophecy = ch.prophecy; } }
    if (d.cleared) g.log(`Nossos aventureiros enfrentaram ${enemy} e derrotaram ${d.boss} em ${d.name}! ${loot ? 'Encontraram: ' + loot + '.' : ''}`, 'good', null, 0, { tile: d.tile });
    else g.log(`A expedição em ${d.name} lutou contra ${enemy} e ${rooms ? `atravessou ${rooms} de ${d.rooms} salões antes de recuar` : 'foi repelida logo na entrada'}. ${loot ? 'Trouxeram: ' + loot + '.' : ''}`, rooms ? 'info' : 'danger', null, 0, { tile: d.tile });
    if (alive.length) this.travel(ret);
  }

  serialize() {
    return { dungeons: this.dungeons, seed: this.seed, freq: this.freq, factions: [...this.factions.values()], travelers: this.travelers, groups: this.groups, localFid: this.localFid, news: this.news.slice(0, 50), ids: getWsIds(), roads: this.roads || {}, alliances: this.alliances || {}, monsters: this.monsters || [], lastMonsterLocal: this.lastMonsterLocal || 0, lastAllyOffer: this.lastAllyOffer || 0 };
  }
  static deserialize(d) {
    const ws = new WorldSim(d.seed, d.freq);
    for (const f of d.factions) ws.factions.set(f.id, f);
    ws.dungeons = d.dungeons || [];
    ws.travelers = d.travelers || []; ws.groups = d.groups || []; ws.localFid = d.localFid; ws.news = d.news || [];
    ws.roads = d.roads || {}; ws.alliances = d.alliances || {}; ws.monsters = d.monsters || []; ws.lastMonsterLocal = d.lastMonsterLocal || 0; ws.lastAllyOffer = d.lastAllyOffer || 0;
    setWsIds(d.ids);
    return ws;
  }
}
export { KIND_NAME };
