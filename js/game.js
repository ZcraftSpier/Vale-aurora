// Núcleo da simulação: tempo, clima, eventos, reinos, mortes, nascimentos e poderes.
import { TILE, HT, FT, DAY_TICKS, DAYS_PER_SEASON, SEASONS, YEAR_DAYS, T, O, isTree, isWater, BUILDINGS, TILE_COST, RACES, ORES } from './config.js';
import { World } from './world.js';
import { Unit, makeLook } from './units.js';
import { makeItem, equipItem, randomLoot, refreshMaxHp } from './items.js';
import { Kingdom, Building, newKingdomColor, makePlace, makeKingdomName } from './kingdoms.js';
import { FX, Sfx } from './fx.js';
import { rng, reseed, clamp, resetPlaces } from './util.js';
import { inheritGenes, gStat, hasDon, lineageName, DONS } from './genes.js';
import { makeName } from './util.js';
import { bossSlain, nemesisSlain, chosenDied, deed, newProphecy, makeNemesis } from './legends.js';

const PREY = new Set(['deer', 'boar', 'sheep', 'chicken']);
let NEXT_TOWN = 1;
export function setTownId(n) { NEXT_TOWN = n; }
export function getTownId() { return NEXT_TOWN; }

class Claims {
  constructor(g) { this.g = g; this.m = new Map(); }
  set(i, uid) { this.m.set(i, uid); }
  delete(i) { this.m.delete(i); }
  has(i) {
    const id = this.m.get(i);
    if (id === undefined) return false;
    const u = this.g.unitById(id);
    if (!u || u.dead || !u.job || u.job.tile !== i) { this.m.delete(i); return false; }
    return true;
  }
}

export class Game {
  constructor() {
    this.units = []; this.unitMap = new Map();
    this.kingdoms = new Map(); this.buildings = new Map();
    this.tick = 0; this.chronicle = [];
    this.claims = new Claims(this);
    this.homeCount = new Map();
    this.fx = new FX(); this.sfx = new Sfx();
    this.grid = new Map(); this.gridSize = 256;
    this.weather = { type: 'clear', until: 0, intensity: 0, snow: 0, wet: 0 };
    this.lineage = {}; this.history = [];
    this.listeners = {};
    this.pathBudget = 0;
    this.lastDay = 0; this.lastSeason = 0;
    this.stats = { births: 0, deaths: 0, wars: 0 };
  }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  emit(ev, data) { for (const f of this.listeners[ev] || []) f(data); }

  // ---------- tempo ----------
  get day() { return Math.floor(this.tick / DAY_TICKS); }
  get hour() { return (6 + (this.tick % DAY_TICKS) / DAY_TICKS * 24) % 24; }
  get seasonIdx() { return Math.floor((this.day % YEAR_DAYS) / DAYS_PER_SEASON); }
  get year() { return Math.floor(this.day / YEAR_DAYS) + 1; }
  get isNight() { const h = this.hour; return h >= 20.5 || h < 5.5; }
  darkness() {
    const h = this.hour;
    let d = 0;
    if (h >= 19 && h < 21.5) d = (h - 19) / 2.5;
    else if (h >= 21.5 || h < 4.5) d = 1;
    else if (h >= 4.5 && h < 7) d = 1 - (h - 4.5) / 2.5;
    return d * 0.72;
  }
  dateStr() { return `Dia ${this.day % DAYS_PER_SEASON + 1} de ${SEASONS[this.seasonIdx]}, Ano ${this.year}`; }
  dateShort() { return `A${this.year} ${SEASONS[this.seasonIdx].slice(0, 3)} D${this.day % DAYS_PER_SEASON + 1}`; }

  // ---------- criação ----------
  // gera o mapa local para um tile do planeta e funda (ou recria) a civilização observada
  newColony({ ws, tile, race, w = 120, h = 90, faction = null, pop = 8, races = null }) {
    this.ws = ws; ws.g = this;
    const seed = (ws.seed * 7919 + tile * 104729) >>> 0;
    this.seed = seed;
    this.world = new World(w, h, seed);
    this.world.generate(ws.planet.climate(tile));
    const spot = this.findSettleSpot(0) || { x: w >> 1, y: h >> 1 };
    let founders = null;
    if (races) {
      const ww = this.world; founders = [];
      for (const r of races) { const sp = ww.findNear(spot.x + rng.int(-3, 3), spot.y + 3 + rng.int(0, 2), 6, j => ww.passable(j) && !isWater(ww.tiles[j])); if (sp >= 0) founders.push(this.spawnPerson(r, (sp % ww.w) * TILE + HT, ((sp / ww.w) | 0) * TILE + FT, { age: rng.int(17, 38) })); }
    }
    const k = this.foundKingdom(race, spot.x, spot.y, pop, founders);
    this.colonyKid = k.id;
    if (faction) { k.name = faction.name; k.color = faction.color; faction.local = true; ws.localFid = faction.id; if (faction.stock) k.stock = faction.stock; }
    else {
      const f = ws.createFaction({ kind: 'kingdom', race, tile, pop, local: true, name: k.name, color: k.color, founded: this.day });
      ws.localFid = f.id;
    }
    this.populateAnimals(1);
    return k;
  }
  newWorld({ w = 144, h = 108, seed = 12345, kingdoms = 4, animals = 1 }) {
    reseed(seed ^ 0x9e3779b9);
    this.seed = seed;
    this.world = new World(w, h, seed);
    this.world.generate();
    resetPlaces();
    this.log('Um novo mundo desperta. Que a história comece!', 'kingdom');
    const races = ['human', 'elf', 'orc', 'dwarf', 'lizard', 'human', 'elf', 'orc'];
    for (let k = 0; k < kingdoms; k++) {
      const spot = this.findSettleSpot(24);
      if (!spot) break;
      this.foundKingdom(races[k % races.length], spot.x, spot.y, 7 + rng.int(0, 3));
    }
    this.populateAnimals(animals);
  }
  findSettleSpot(minDist) {
    const w = this.world;
    const big = w.biggestRegion();
    for (let t = 0; t < 600; t++) {
      const x = rng.int(8, w.w - 9), y = rng.int(8, w.h - 9);
      const i = w.idx(x, y + 2);
      if (w.region[i] !== big && t < 400) continue;
      const tt = w.tiles[w.idx(x, y)];
      if (tt === T.SNOW && t < 300) continue;
      if (!w.isBuildableArea(x - 2, y - 1, 4, 3, 2)) continue;
      let ok = true;
      for (const k of this.kingdoms.values()) for (const tw of k.towns) if (Math.hypot(tw.x - x, tw.y - y) < minDist) ok = false;
      if (!ok) continue;
      // precisa de recursos por perto
      let trees = 0;
      for (let yy = y - 10; yy <= y + 10; yy += 2) for (let xx = x - 10; xx <= x + 10; xx += 2) if (w.inb(xx, yy) && isTree(w.obj[w.idx(xx, yy)])) trees++;
      if (trees < 3 && t < 450) continue;
      return { x, y };
    }
    return null;
  }
  newTown(k, x, y) {
    const t = { id: NEXT_TOWN++, name: makePlace(k.race), x, y, r: 7, hallId: 0, kingdom: k.id };
    k.towns.push(t);
    return t;
  }
  foundKingdom(race, x, y, n = 7, founders = null) {
    const place = makePlace(race);
    const k = new Kingdom({ race, color: newKingdomColor(this), name: makeKingdomName(race, place), founded: this.day });
    k._g = this;
    this.kingdoms.set(k.id, k);
    const town = this.newTown(k, x, y);
    town.name = place;
    const hall = new Building({ type: 'hall', x: x - 2, y: y - 1, kingdom: k.id, town: town.id, done: true });
    this.addBuilding(hall); k.buildingIds.add(hall.id); town.hallId = hall.id;
    hall.silent = true; hall.complete(this);
    k.updateTerritory(this);
    const w = this.world;
    const list = founders || [];
    for (let i = list.length; i < n; i++) {
      const sp = w.findNear(x + rng.int(-3, 3), y + 3 + rng.int(0, 2), 6, j => w.passable(j) && !isWater(w.tiles[j]));
      if (sp < 0) break;
      list.push(this.spawnPerson(race, (sp % w.w) * TILE + HT, ((sp / w.w) | 0) * TILE + FT, { age: rng.int(17, 38) }));
    }
    for (const u of list) { u.kingdom = k.id; u.faction = 'kingdom'; u.home = -1; }
    // casais iniciais
    const singles = list.filter(u => !u.partner);
    for (let i = 0; i + 1 < singles.length; i++) {
      const a = singles[i], b = singles.find(o => o !== a && !o.partner && o.sex !== a.sex);
      if (a.partner || !b || !rng.chance(0.65)) continue;
      a.partner = b.id; b.partner = a.id; a.changeOpinion(b.id, 60); b.changeOpinion(a.id, 60);
    }
    k.members = list; k.pop = list.length;
    k.starterArmory(this);
    k.crownNew(this);
    this.log(`Nasce um novo reino: ${k.name} (${RACES[race].name})`, 'kingdom', { x: x * TILE, y: y * TILE });
    this.sfx.play('horn');
    return k;
  }
  addBuilding(b) { this.buildings.set(b.id, b); b.occupy(this); }

  spawnPerson(race, x, y, o = {}) {
    const u = new Unit({ kind: 'person', race, x, y, born: this.day - Math.round((o.age ?? 20) * YEAR_DAYS), ...o });
    this.addUnit(u);
    return u;
  }
  spawnAnimal(species, x, y, o = {}) {
    const u = new Unit({ kind: 'animal', species, x, y, ...o });
    if (rng.chance(0.5)) u.sex = 'm';
    this.addUnit(u);
    return u;
  }
  addUnit(u) { u._gref = this; this.units.push(u); this.unitMap.set(u.id, u); return u; }
  unitById(id) { return this.unitMap.get(id); }

  populateAnimals(mult = 1) {
    const w = this.world;
    const area = w.w * w.h;
    const counts = { deer: area / 900, boar: area / 2200, sheep: area / 2500, wolf: area / 3000, bear: area / 6000, chicken: area / 4000 };
    for (const [sp, n] of Object.entries(counts)) {
      for (let k = 0; k < Math.round(n * mult); k++) this.spawnAnimalSomewhere(sp, sp === 'wolf' ? 3 : 1);
    }
  }
  spawnAnimalSomewhere(sp, pack = 1) {
    const w = this.world;
    for (let t = 0; t < 40; t++) {
      const x = rng.int(2, w.w - 3), y = rng.int(2, w.h - 3), i = w.idx(x, y);
      if (!w.passable(i) || isWater(w.tiles[i]) || w.owner[i] >= 0) continue;
      const tt = w.tiles[i];
      if (sp === 'bear' && tt !== T.FOREST && tt !== T.SNOW) continue;
      if ((sp === 'sheep' || sp === 'chicken') && tt !== T.GRASS) continue;
      for (let p = 0; p < pack; p++) this.spawnAnimal(sp, x * TILE + HT + rng.int(-32, 32), y * TILE + FT);
      return true;
    }
    return false;
  }

  // ---------- consultas ----------
  rebuildGrid() {
    this.grid.clear();
    const gs = this.gridSize;
    for (const u of this.units) {
      if (u.dead) continue;
      const key = ((u.x / gs) | 0) + ((u.y / gs) | 0) * 1000;
      let a = this.grid.get(key);
      if (!a) { a = []; this.grid.set(key, a); }
      a.push(u);
    }
  }
  queryUnits(x, y, r) {
    const gs = this.gridSize, out = [];
    const x0 = ((x - r) / gs) | 0, x1 = ((x + r) / gs) | 0, y0 = ((y - r) / gs) | 0, y1 = ((y + r) / gs) | 0;
    const r2 = r * r;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const a = this.grid.get(cx + cy * 1000);
      if (!a) continue;
      for (const u of a) if (!u.dead && (u.x - x) ** 2 + (u.y - y) ** 2 <= r2) out.push(u);
    }
    return out;
  }
  isHostile(self, o) {
    if (o.dead || self === o) return false;
    if (o.id === self.lastAttacker && this.tick - self.lastAttackT < 300) return true;
    if (self.race === 'zombie') return o.isPerson && o.race !== 'zombie';
    if (o.race === 'zombie') return self.isPerson;
    if (o.species === 'dragon') return self.isPerson;
    if (o.boss) return self.isPerson;
    if (self.boss) return o.isPerson;
    if (self.allyOf) return (o.raider || o.faction === 'bandit' || o.race === 'zombie') && !o.dead;
    if (o.allyOf && (self.raider || self.faction === 'bandit')) return true;
    if (self.raider) return o.isPerson && !o.raider && o.kingdom === this.colonyKid;
    if (o.raider) return self.isPerson && !self.raider && self.kingdom === this.colonyKid;
    if (self.faction === 'bandit') return o.isPerson && o.faction !== 'bandit';
    if (o.faction === 'bandit') return self.isPerson;
    if (self.isPerson && o.isPerson) {
      if (self.kingdom >= 0 && o.kingdom >= 0 && self.kingdom !== o.kingdom) {
        const k = this.kingdoms.get(self.kingdom);
        if (k && k.wars.has(o.kingdom)) return true;
      }
    }
    if (self.isPerson && !o.isPerson && o.job && o.job.type === 'fight') {
      const t = this.unitById(o.job.target);
      if (t && (t === self || (t.isPerson && t.kingdom === self.kingdom && self.kingdom >= 0))) return true;
    }
    if (self.isPerson && o.job && o.job.type === 'fight' && o.kingdom !== self.kingdom) {
      const t = this.unitById(o.job.target);
      if (t && t.isPerson && t.kingdom === self.kingdom && self.kingdom >= 0) return true;
    }
    return false;
  }
  findPrey(u, rTiles) {
    let best = null, bd = Infinity;
    const w = this.world, reg = w.region[u.tileIndex(w)];
    for (const o of this.queryUnits(u.x, u.y, rTiles * TILE)) {
      if (o.dead || !PREY.has(o.species)) continue;
      if (w.region[o.tileIndex(w)] !== reg) continue;
      const d = (o.x - u.x) ** 2 + (o.y - u.y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  nearestLiving(u, r) {
    let best = null, bd = Infinity;
    for (const o of this.queryUnits(u.x, u.y, r)) {
      if (o.dead || !o.isPerson || o.race === 'zombie' || o.inside) continue;
      const d = (o.x - u.x) ** 2 + (o.y - u.y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  nearestStoreAny(u) {
    let best = null, bd = Infinity;
    for (const b of this.buildings.values()) {
      if (!b.done || (b.type !== 'storage' && b.type !== 'hall')) continue;
      const d = (b.x * TILE - u.x) ** 2 + (b.y * TILE - u.y) ** 2;
      if (d < bd && this.world.sameRegion(u.tileIndex(this.world), b.door)) { bd = d; best = b; }
    }
    return best;
  }
  nextToWater(i) {
    const w = this.world, x = i % w.w, y = (i / w.w) | 0;
    return (x > 0 && isWater(w.tiles[i - 1])) || (x < w.w - 1 && isWater(w.tiles[i + 1])) || (y > 0 && isWater(w.tiles[i - w.w])) || (y < w.h - 1 && isWater(w.tiles[i + w.w]));
  }
  edgeTile(angle) {
    const w = this.world, k = this.kingdoms.get(this.colonyKid);
    const c = k && k.capital ? k.capital : { x: w.w >> 1, y: w.h >> 1 };
    const dx = Math.sin(angle), dy = -Math.cos(angle);
    let x = c.x, y = c.y, lx = c.x, ly = c.y;
    while (w.inb(Math.round(x), Math.round(y))) { lx = Math.round(x); ly = Math.round(y); x += dx; y += dy; }
    const reg = w.region[w.idx(c.x, Math.min(w.h - 1, c.y + 2))];
    return w.findNear(lx, ly, 14, i => w.passable(i) && !isWater(w.tiles[i]) && (reg < 0 || w.region[i] === reg));
  }
  edgeSpawn(angle, spread = 2) {
    const w = this.world;
    let i = -1;
    for (let k = 0; k < 10 && i < 0; k++) i = this.edgeTile(angle + rng.range(-0.12, 0.12) * spread + (k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35 : 0));
    if (i < 0) return null;
    return { x: (i % w.w) * TILE + HT, y: ((i / w.w) | 0) * TILE + FT };
  }
  nearestColonist(u, r) {
    let best = null, bd = Infinity;
    for (const o of this.queryUnits(u.x, u.y, r)) {
      if (o.dead || !o.isPerson || o.inside || o.kingdom !== this.colonyKid) continue;
      const d = (o.x - u.x) ** 2 + (o.y - u.y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  colonyBuilding(u) {
    const k = this.kingdoms.get(this.colonyKid);
    if (!k) return null;
    let best = null, bd = Infinity;
    for (const id of k.buildingIds) {
      const b = this.buildings.get(id);
      if (!b || b.destroyed || b.def.field) continue;
      const d = (b.x * TILE - u.x) ** 2 + (b.y * TILE - u.y) ** 2 - (b.type === 'hall' ? 4e5 : 0) - (b.type === 'storage' ? 2e5 : 0);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  // alarme: os adultos corajosos pegam em armas, os demais se abrigam
  raidAlarm(raiders) {
    const k = this.kingdoms.get(this.colonyKid);
    if (!k) return;
    for (const u of k.members) {
      if (u.groupId || u.inside && u.job?.type === 'sleep' && !u.has('corajoso')) continue;
      if (u.isChild || u.has('covarde')) { if (u.home >= 0) { const b = this.buildings.get(u.home); if (b) { u.job = null; u.setJob({ type: 'flee', fx: raiders[0].x, fy: raiders[0].y }, 'Abrigando-se'); } } continue; }
      if (u.role === 'soldier' || u.role === 'king' || u.hp > u.maxHp * 0.6) {
        const t = rng.pick(raiders);
        u.job = null; u.setJob({ type: 'fight', target: t.id, persist: true }, `Defendendo o lar contra ${t.name}`);
      }
    }
  }
  // torres e o salão disparam flechas em inimigos próximos
  towersFire() {
    const k = this.kingdoms.get(this.colonyKid);
    if (!k) return;
    for (const id of k.buildingIds) {
      const b = this.buildings.get(id);
      if (!b || !b.done || (b.type !== 'tower' && b.type !== 'hall' && b.type !== 'barracks')) continue;
      const range = (b.type === 'tower' ? 8 : 5) * TILE;
      const bx = (b.x + b.w / 2) * TILE, by = b.y * TILE + (b.type === 'tower' ? 4 : 16);
      let best = null, bd = Infinity;
      for (const o of this.queryUnits(bx, by + b.h * TILE / 2, range)) {
        if (o.dead || o.inside) continue;
        const hostile = o.raider || o.faction === 'bandit' || o.race === 'zombie' || o.species === 'dragon' || ((o.species === 'wolf' || o.species === 'bear') && o.job?.type === 'fight' && this.unitById(o.job.target)?.kingdom === k.id);
        if (!hostile) continue;
        const d = (o.x - bx) ** 2 + (o.y - by) ** 2;
        if (d < bd) { bd = d; best = o; }
      }
      if (!best) continue;
      this.fx.arrow(bx, by, best.x, best.y - 14);
      const o = best;
      setTimeoutTick(this, 4, () => { if (!o.dead) o.damage(this, b.type === 'tower' ? 7 : 4, null, 'flecha'); });
    }
  }
  markUnreachable(u, i) { (u.unreach ||= new Map()).set(i, this.tick + 2000); }
  unreachable(u, i) { if (!u.unreach) return false; const t = u.unreach.get(i); if (t === undefined) return false; if (t < this.tick) { u.unreach.delete(i); return false; } return true; }

  // ---------- registro ----------
  log(text, type = 'info', pos = null, unitId = 0, extra = null) {
    const e = { day: this.day, date: this.dateShort(), text, type, pos, unitId, tile: extra ? extra.tile : undefined };
    this.chronicle.unshift(e);
    if (this.chronicle.length > 400) this.chronicle.pop();
    this.emit('log', e);
  }
  sound(name, x, y) { this.emit('sound', { name, x, y }); }

  // ---------- loop ----------
  step() {
    this.tick++;
    this.pathBudget = 28;
    const w = this.world;
    this.rebuildGrid();
    const list = this.units;
    // ordem rotativa: todos recebem sua vez no orçamento de pathfinding
    const n = list.length, off = n ? (this.tick * 7) % n : 0;
    for (let k = 0; k < n; k++) list[(k + off) % n].update(this);
    // limpeza de corpos
    if (this.tick % 20 === 0) this.cleanupDead();
    for (const k of this.kingdoms.values()) if (!k.dead && (this.tick + k.id * 7) % 20 === 0) k.update(this);
    if (this.tick % 5 === 0) this.updateFires();
    if (this.tick % 18 === 0 && this.colonyKid) this.towersFire();
    if (this.tick % 20 === 0) this.updateNature();
    if (this.tick % 100 === 0) this.recountHomes();
    if (w.regionsDirty && this.tick % 30 === 0) w.computeRegions();
    if (this.day !== this.lastDay) { this.lastDay = this.day; this.daily(); }
    if (this.seasonIdx !== this.lastSeason) { this.lastSeason = this.seasonIdx; w.markAllDirty(); this.log(`Começa a estação: ${SEASONS[this.seasonIdx]}`, 'season'); this.emit('season'); }
    this.updateWeather();
    if (this.ws) this.ws.tick(this);
    runTimers(this);
    this.fx.update();
  }

  cleanupDead() {
    const keep = [];
    const w = this.world;
    for (const u of this.units) {
      if (!u.dead) { keep.push(u); continue; }
      const limit = u.isPerson ? 500 : 700;
      if (u.deadT < limit && !u.butchered) { keep.push(u); continue; }
      if (u.isPerson && u.kingdom >= 0 && u.race !== 'zombie' && !u.left) {
        const i = w.findNear(u.tx(), u.ty(), 2, j => w.obj[j] === O.NONE && w.bld[j] < 0 && w.passable(j) && !isWater(w.tiles[j]) && w.tiles[j] !== T.FARM && w.tiles[j] !== T.ROAD);
        if (i >= 0 && w.owner[i] >= 0) w.setObj(i % w.w, (i / w.w) | 0, O.GRAVE);
      }
      this.unitMap.delete(u.id);
    }
    this.units = keep;
  }
  recountHomes() {
    this.homeCount.clear();
    for (const u of this.units) if (!u.dead && u.home >= 0) {
      const b = this.buildings.get(u.home);
      if (!b || b.kingdom !== u.kingdom) { u.home = -1; continue; }
      this.homeCount.set(u.home, (this.homeCount.get(u.home) || 0) + 1);
    }
  }

  // ---------- fogo ----------
  ignite(x, y, intensity = 160) {
    const w = this.world;
    if (!w.inb(x, y)) return;
    const i = w.idx(x, y);
    if (isWater(w.tiles[i])) return;
    w.fire[i] = Math.max(w.fire[i], intensity);
    w.fires.add(i);
  }
  updateFires() {
    const w = this.world;
    if (!w.fires.size) return;
    const rain = this.weather.type === 'rain' || this.weather.type === 'storm' || this.weather.type === 'snow';
    const dry = this.seasonIdx === 1;
    const add = [];
    for (const i of w.fires) {
      const x = i % w.w, y = (i / w.w) | 0;
      let f = w.fire[i];
      f -= rain ? 9 : 3;
      const o = w.obj[i];
      if (isTree(o) || o === O.BUSH || o === O.CROP || o === O.SAPLING) {
        if (rng.chance(0.06)) { w.setObj(x, y, isTree(o) ? O.STUMP : O.NONE); f += 40; }
      }
      if (w.bld[i] >= 0) { const b = this.buildings.get(w.bld[i]); if (b) { b.damage(this, 2.5, null); f += 4; } }
      if (rng.chance(0.3)) this.fx.smoke(x * TILE + HT, y * TILE + 8, true);
      if (rng.chance(0.2)) this.fx.ember(x * TILE + HT, y * TILE + 12);
      // espalha
      if (f > 60 && rng.chance(rain ? 0.05 : 0.35)) {
        const nx = x + rng.int(-1, 1), ny = y + rng.int(-1, 1);
        if (w.inb(nx, ny)) {
          const j = w.idx(nx, ny);
          if (!w.fire[j]) {
            const t = w.tiles[j], oo = w.obj[j];
            let p = 0;
            if (isTree(oo)) p = 0.45; else if (oo === O.BUSH || oo === O.CROP) p = 0.4;
            else if (w.bld[j] >= 0) p = 0.3;
            else if (t === T.DRY) p = 0.25; else if (t === T.GRASS || t === T.FOREST) p = 0.1;
            if (dry) p *= 1.5;
            if (rng.chance(p)) add.push(j);
          }
        }
      }
      if (f <= 0) {
        w.fire[i] = 0; w.fires.delete(i);
        const t = w.tiles[i];
        if (t === T.GRASS || t === T.FOREST || t === T.DRY || t === T.FARM && w.bld[i] < 0) w.setTile(x, y, T.ASH);
      } else w.fire[i] = Math.min(255, f);
    }
    for (const j of add) { w.fire[j] = 150; w.fires.add(j); }
  }

  // ---------- natureza ----------
  updateNature() {
    const w = this.world;
    const season = this.seasonIdx, winter = season === 3;
    const rain = this.weather.type === 'rain' || this.weather.type === 'storm';
    // plantações
    for (const b of this.buildings.values()) {
      if (b.type !== 'farm' || !b.done) continue;
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
        const i = w.idx(x, y);
        if (w.obj[i] !== O.CROP) continue;
        const v = w.oval[i];
        if (winter) { if (v < 100 && rng.chance(0.02)) w.setObj(x, y, O.NONE); continue; }
        if (v >= 100) continue;
        const nv = Math.min(100, v + (rain ? 2 : 1) + (b.blessed ? 1 : 0));
        w.oval[i] = nv;
        if ((v < 25) !== (nv < 25) || (v < 55) !== (nv < 55) || (v < 90) !== (nv < 90) || nv === 100) w.markDirty(x, y);
      }
    }
    // amostragem aleatória do mapa
    const N = w.w * w.h;
    for (let k = 0; k < 220; k++) {
      const i = rng.int(0, N - 1), x = i % w.w, y = (i / w.w) | 0;
      const o = w.obj[i], t = w.tiles[i];
      if (isTree(o) && w.oval[i] < 255) { if (!winter) { w.oval[i] = Math.min(255, w.oval[i] + 12); if (w.oval[i] >= 120 && w.oval[i] - 12 < 120 || w.oval[i] === 255) { w.markDirty(x, y); if (w.oval[i] >= 200) w.ohp[i] = 4; } } }
      else if (o === O.STUMP && rng.chance(0.08)) w.setObj(x, y, O.NONE);
      else if (o === O.BUSH && w.oval[i] < 3 && !winter && rng.chance(0.3)) { w.oval[i]++; w.markDirty(x, y); }
      else if (o === O.NONE && w.bld[i] < 0 && !winter) {
        if (t === T.ASH && rng.chance(0.08)) w.setTile(x, y, T.GRASS);
        else if ((t === T.FOREST || t === T.GRASS || t === T.SNOW) && w.owner[i] < 0 && rng.chance(t === T.FOREST ? 0.25 : 0.03)) {
          // espalhamento de árvores
          let near = 0;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (w.inb(x + dx, y + dy) && isTree(w.obj[w.idx(x + dx, y + dy)])) near++;
          if (near >= 1 && near < 8) w.setObj(x, y, t === T.SNOW ? O.PINE : (rng.chance(0.8) ? O.OAK : O.PINE), 10, 1);
        } else if (t === T.ROAD && w.owner[i] < 0 && rng.chance(0.05)) w.setTile(x, y, T.GRASS);
        else if (t === T.GRASS && rng.chance(0.004) && season === 0) w.setObj(x, y, O.FLOWER);
      }
    }
  }

  // ---------- clima ----------
  updateWeather() {
    const wt = this.weather;
    if (this.tick >= wt.until) {
      const winter = this.seasonIdx === 3 || (this.seasonIdx === 2 && this.day % DAYS_PER_SEASON === DAYS_PER_SEASON - 1), summer = this.seasonIdx === 1;
      const r = rng.next();
      let type = 'clear';
      if (r < (summer ? 0.12 : 0.26)) type = winter ? 'snow' : 'rain';
      else if (r < (summer ? 0.18 : 0.32) && !winter) type = 'storm';
      wt.type = type; wt.until = this.tick + rng.int(400, 1400);
      if (type === 'storm') this.log('Uma tempestade se aproxima', 'weather');
    }
    const target = wt.type === 'clear' ? 0 : wt.type === 'storm' ? 1 : 0.7;
    wt.intensity += (target - wt.intensity) * 0.01;
    // neve acumula no chão e derrete fora do inverno; chuva e degelo deixam poças
    wt.snow = wt.snow || 0; wt.wet = wt.wet || 0;
    if (wt.type === 'snow') wt.snow = Math.min(1, wt.snow + 0.0007 * wt.intensity);
    else if (this.seasonIdx !== 3 && wt.snow > 0) { const melt = this.seasonIdx === 1 ? 0.002 : 0.0006; wt.snow = Math.max(0, wt.snow - melt); wt.wet = Math.min(1, wt.wet + melt * 0.6); }
    if (wt.type === 'rain' || wt.type === 'storm') wt.wet = Math.min(1, wt.wet + 0.0016 * wt.intensity);
    else wt.wet = Math.max(0, wt.wet - (this.seasonIdx === 1 ? 0.0009 : 0.0004));
    if (wt.type === 'storm' && rng.chance(0.004)) {
      const w = this.world;
      this.lightning(rng.int(0, w.w - 1), rng.int(0, w.h - 1), true);
    }
  }
  lightning(x, y, natural = false) {
    const w = this.world;
    if (!w.inb(x, y)) return;
    const px = x * TILE + HT, py = y * TILE + HT;
    this.fx.lightning(px, py);
    this.emit('flash');
    this.sound('thunder', px, py);
    for (const u of this.queryUnits(px, py, 40)) u.damage(this, natural ? 30 : 60, null, 'raio');
    if (rng.chance(natural ? 0.5 : 0.9)) this.ignite(x, y, 200);
  }

  // ---------- genealogia e histórico ----------
  // guarda um registro de cada colono (vivo ou morto) para a árvore genealógica
  recordLineage(u) {
    const L = this.lineage || (this.lineage = {});
    const e = L[u.id] || (L[u.id] = { id: u.id });
    e.name = u.name; e.surname = u.surname; e.race = u.race; e.sex = u.sex; e.born = u.born;
    e.parents = (u.parents || []).filter(Boolean); e.children = (u.children || []).slice();
    if (u.partner) e.partner = u.partner;
    e.chosen = !!u.chosen; e.role = u.role; e.age = Math.floor(u.age);
    if (u.dead) { e.died = this.dateShort(); e.cause = u.deathCause; }
  }
  person(id) { return this.unitById(id) || (this.lineage && this.lineage[id]) || null; }
  recordHistory() {
    const k = this.kingdoms.get(this.colonyKid);
    if (!k) return;
    const s = k.stock, m = k.members.filter(u => !u.dead);
    const h = this.history || (this.history = []);
    h.push({ d: this.day, date: this.dateShort(), pop: m.length, soldiers: m.filter(u => u.role === 'soldier').length,
      food: Math.round(s.food || 0), wood: Math.round(s.wood || 0), stone: Math.round(s.stone || 0),
      metal: Math.round((s.iron || 0) + (s.copper || 0) + (s.tin || 0) + (s.silver || 0) + (s.mithril || 0) + (s.adamant || 0)),
      gold: Math.round(s.gold || 0), mood: m.length ? Math.round(m.reduce((a, u) => a + (u.mood || 0), 0) / m.length) : 0,
      gear: (k.forged || 0) });
    if (h.length > 360) h.shift();
  }

  // ---------- o Escolhido ----------
  chosen() { return this.units.find(u => u.chosen && !u.dead) || null; }
  makeChosen(u) {
    for (const o of this.units) if (o.chosen && o !== u) { o.chosen = false; refreshMaxHp(o); o.hp = Math.min(o.hp, o.maxHp); o.note(this, 'Perdeu a bênção dos deuses'); }
    u.chosen = true; u.chosenDate = this.dateShort(); u.wardT = -1e9;
    u.disease = 0; u.food = Math.max(u.food, 80); u.rest = Math.max(u.rest, 80);
    refreshMaxHp(u); u.hp = u.maxHp;
    if (u.age > u.lifespan - 5) u.lifespan = u.age + 5; // não morre de velhice de qualquer forma
    u.addThought('escolhido', 'Foi tocado(a) pelos deuses', 25, 6, this);
    u.note(this, 'Foi escolhido(a) pelos deuses');
    this.fx.chosenBurst(u);
    this.log(`Os deuses escolheram ${u.fullName}! Uma luz dourada desce dos céus.`, 'good', { x: u.x, y: u.y }, u.id);
    if (!this.nemesis || this.nemesis.defeated) makeNemesis(this, u); else this.nemesis.of = u.id;
    const p = newProphecy(this, u);
    if (p) this.emit('story', { title: 'Uma profecia', kicker: 'O Escolhido', html: `Os sábios leram as estrelas: <i>"${u.fullName} deverá <b>${p.text.toLowerCase()}</b>. Só então sua luz crescerá."</i><br><br>Mas toda luz projeta uma sombra: <b>${this.nemesis.name} ${this.nemesis.title}</b> jurou destruir o(a) Escolhido(a).`, units: [u] });
  }
  unmakeChosen(u) { u.chosen = false; refreshMaxHp(u); u.hp = Math.min(u.hp, u.maxHp); u.note(this, 'Perdeu a bênção dos deuses'); this.log(`${u.fullName} deixou de ser o(a) Escolhido(a)`, 'info', { x: u.x, y: u.y }, u.id); }

  // ---------- diário ----------
  daily() {
    const g = this;
    if (this.colonyKid) { this.recordHistory(); for (const u of this.units) if (!u.dead && u.isPerson && u.kingdom === this.colonyKid) this.recordLineage(u); }
    // alguém pede para se juntar à colônia
    if (this.ws && this.colonyKid && this.day > 2 && this.day - (this.lastJoinReq || 0) >= 3 && rng.chance(0.2)) { this.lastJoinReq = this.day; this.emit('joinreq'); }
    // o Escolhido inspira quem está por perto
    const ch = this.chosen();
    if (ch) for (const o of this.queryUnits(ch.x, ch.y, TILE * 8)) if (o !== ch && o.isPerson && !o.dead && o.kingdom === ch.kingdom && o.race !== 'zombie') o.addThought('inspirado', `Inspirado(a) por ${ch.name}, o(a) Escolhido(a)`, 8, 1, this);
    for (const u of this.units) {
      if (u.dead) continue;
      u.age += 1 / YEAR_DAYS;
      u.thoughts = u.thoughts.filter(t => t.until > g.tick);
      if (u.isPerson && u.race !== 'zombie') {
        if (u.age > u.lifespan && !u.chosen && rng.chance(0.35)) { u.die(g, 'velhice', null); continue; }
        if (Math.floor(u.age) === 14 && u.age - 1 / YEAR_DAYS < 14) { u.role = 'worker'; u.note(g, 'Tornou-se adulto(a)'); }
        // gravidez
        if (u.pregnant && g.tick >= u.pregnant) this.birth(u);
        else if (!u.pregnant && u.sex === 'f' && u.partner && u.age >= 16 && u.age < (gStat(u, 'life') > 1.5 ? 45 * gStat(u, 'life') * 0.8 : 45)) {
          const p = this.unitById(u.partner);
          const k = this.kingdoms.get(u.kingdom);
          if (p && !p.dead && k && k.stock.food > k.pop * 2 && rng.chance(0.38 * gStat(u, 'fert') * (p ? (gStat(p, 'fert') + 1) / 2 : 1))) {
            u.pregnant = g.tick + DAY_TICKS * 2; u.pregFather = p.id;
          }
        }
        // colapso mental
        const m = u.mood;
        if (m < 15 && rng.chance(0.4) && u.breakT <= 0 && !u.isChild) this.mentalBreak(u);
      } else if (!u.isPerson && u.species !== 'dragon') {
        if (u.age > u.lifespan) u.die(g, 'velhice', null);
      }
    }
    for (const k of this.kingdoms.values()) k.daily(this);
    this.wanderersFound();
    this.animalPopulation();
    this.storyteller();
    if (this.ws) this.ws.daily(this);
    this.emit('daily');
  }
  birth(mother) {
    mother.pregnant = 0;
    const father = this.unitById(mother.pregFather);
    const k = this.kingdoms.get(mother.kingdom);
    const genes = inheritGenes(mother, father);
    const nameRace = father && rng.chance(0.5) ? father.race : mother.race;
    const child = this.spawnPerson(mother.race, mother.x + 8, mother.y, { age: 0, kingdom: mother.kingdom, role: 'child', parents: [mother.id, mother.pregFather], surname: father ? father.surname : mother.surname, genes });
    if (nameRace !== mother.race && RACES[nameRace]) child.name = makeName(nameRace, child.sex);
    // herda aparência
    const look = makeLook(mother.race, child.sex);
    if (father && rng.chance(0.5)) look.body = father.look.body; else look.body = mother.look.body;
    if (look.hair) look.hairV = rng.chance(0.5) ? (mother.look.hairV) : (father?.look.hairV ?? look.hairV);
    look.skin = mother.look.skin;
    child.look = look;
    child.home = mother.home;
    mother.children.push(child.id); if (father) father.children.push(child.id);
    if (mother.kingdom === this.colonyKid) { this.recordLineage(mother); if (father) this.recordLineage(father); this.recordLineage(child); }
    mother.addThought('bebe', `Teve um bebê: ${child.name}`, 18, 3, this);
    if (father) father.addThought('bebe', `Teve um bebê: ${child.name}`, 15, 3, this);
    mother.note(this, `Deu à luz ${child.name}`);
    this.stats.births++;
    const egg = hasDon(mother, 'frio') && genes.scales;
    const mixed = Object.keys(genes.blood).length > 1;
    this.log(`${egg ? 'Um ovo chocou: nasceu' : 'Nasceu'} ${child.name} ${child.surname}${mixed ? ` (${lineageName(child).toLowerCase()})` : ''}, filho(a) de ${mother.name}${father ? ' e ' + father.name : ''}${k ? ' (' + k.name + ')' : ''}`, 'birth', { x: mother.x, y: mother.y }, child.id);
    if (genes.mutation && mother.kingdom === this.colonyKid) this.log(`${child.name} nasceu com um dom raro: ${DONS[genes.mutation].name}!`, 'good', { x: mother.x, y: mother.y }, child.id);
  }
  mentalBreak(u) {
    const r = rng.next();
    const k = this.kingdoms.get(u.kingdom);
    if (r < 0.15 && k && u.role !== 'king' && (u.has('ambicioso') || u.has('agressivo') || u.mood < 6)) {
      u.kingdom = -1; u.faction = 'bandit'; u.role = 'worker'; u.home = -1; u.job = null;
      this.log(`${u.fullName} abandonou ${k.name} e virou bandido(a)!`, 'drama', { x: u.x, y: u.y }, u.id);
      u.note(this, 'Desertou e virou bandido(a)');
      return;
    }
    if (r < 0.45 && (u.has('agressivo') || rng.chance(0.4))) {
      const near = this.queryUnits(u.x, u.y, 8 * TILE).filter(o => o !== u && o.isPerson && !o.dead && o.kingdom === u.kingdom && !o.isChild);
      const v = near.sort((a, b) => u.opinion(a.id) - u.opinion(b.id))[0];
      if (v) {
        u.job = null; u.setJob({ type: 'fight', target: v.id, brawl: true }, `Brigando com ${v.name}`);
        u.changeOpinion(v.id, -20); v.changeOpinion(u.id, -25);
        this.log(`${u.fullName} perdeu a cabeça e começou uma briga com ${v.fullName}`, 'drama', { x: u.x, y: u.y }, u.id);
        return;
      }
    }
    u.breakT = 3; u.breakType = 'tristeza'; u.job = null;
    this.log(`${u.fullName} está tendo um colapso de tristeza`, 'drama', { x: u.x, y: u.y }, u.id);
  }
  socialResult(u, o) {
    let d = rng.range(-7, 10) + (u.skills.social + o.skills.social) / 10;
    if (u.has('gentil') || o.has('gentil')) d += 4;
    if (u.has('agressivo') || o.has('agressivo')) d -= 4;
    if (u.race !== o.race) d -= 3;
    u.changeOpinion(o.id, d + (o.has('belo') ? 3 : 0));
    o.changeOpinion(u.id, d + (u.has('belo') ? 3 : 0));
    u.gainXp('social', 0.08); o.gainXp('social', 0.08);
    if (d > 6) { u.addThought('conversa', `Boa conversa com ${o.name}`, 3, 0.5, this); o.addThought('conversa', `Boa conversa com ${u.name}`, 3, 0.5, this); }
    if (d < -4) { u.addThought('discussao', `Discutiu com ${o.name}`, -4, 0.5, this); o.addThought('discussao', `Discutiu com ${u.name}`, -4, 0.5, this); }
    // romance
    if (!u.partner && !o.partner && !u.isChild && !o.isChild && u.sex !== o.sex && u.opinion(o.id) > 40 && o.opinion(u.id) > 40 && rng.chance(0.4)) {
      u.partner = o.id; o.partner = u.id;
      u.addThought('casou', `Casou-se com ${o.name}`, 20, 4, this); o.addThought('casou', `Casou-se com ${u.name}`, 20, 4, this);
      u.note(this, `Casou-se com ${o.fullName}`); o.note(this, `Casou-se com ${u.fullName}`);
      this.fx.bubble(u, 'ring'); this.fx.bubble(o, 'heart');
      this.sound('bell', u.x, u.y);
      this.log(`${u.fullName} e ${o.fullName} se casaram`, 'love', { x: u.x, y: u.y }, u.id);
      // mudam para a mesma casa
      if (o.home >= 0) u.home = o.home; else if (u.home >= 0) o.home = u.home;
    }
    // rivalidade
    if (u.opinion(o.id) < -45 && (u.has('agressivo') || rng.chance(0.15)) && rng.chance(0.4)) {
      u.job = null; u.setJob({ type: 'fight', target: o.id, brawl: true }, `Brigando com ${o.name}`);
      this.log(`${u.fullName} e ${o.fullName} brigaram`, 'drama', { x: u.x, y: u.y }, u.id);
    }
  }

  onDeath(u, cause, killer) {
    if (u.isPerson && this.lineage && this.lineage[u.id]) this.recordLineage(u);
    if (u.boss && this.ws) bossSlain(this.ws, this, u, killer);
    if (u.nemesis) nemesisSlain(this, u, killer);
    if (u.chosen && u.kingdom === this.colonyKid) chosenDied(this, u);
    if (killer && killer.chosen && (u.isPerson || u.boss || ['wolf', 'bear', 'boar', 'dragon'].includes(u.species))) deed(this, killer, 'kills');
    this.stats.deaths++;
    const g = this;
    if (u.isPerson) {
      this.sound('hit', u.x, u.y);
      const k = this.kingdoms.get(u.kingdom);
      const causes = { flecha: 'abatido(a) por flechas', combate: killer ? `morto(a) por ${killer.fullName}` : 'morto(a) em combate', fome: 'morreu de fome', 'doença': 'morreu de doença', fogo: 'morreu queimado(a)', raio: 'atingido(a) por um raio', velhice: 'morreu de velhice', meteoro: 'esmagado(a) por um meteoro', lava: 'derretido(a) na lava', divino: 'fulminado(a) pelos deuses', afogado: 'afogou-se', veneno: 'morreu envenenado(a)', magia: killer ? `fulminado(a) pela magia de ${killer.fullName}` : 'morto(a) por magia' };
      const important = u.role === 'king' || cause === 'velhice' || cause === 'fome' || !killer || (killer && killer.isPerson && killer.kingdom >= 0 && killer.kingdom === u.kingdom);
      if (u.race !== 'zombie' && (important || rng.chance(0.4))) this.log(`${u.fullName}${k ? ` (${k.name})` : ''} ${causes[cause] || 'morreu'}, aos ${Math.floor(u.age)} anos`, u.role === 'king' ? 'royal' : 'death', { x: u.x, y: u.y }, u.id);
      // luto
      for (const o of this.units) {
        if (o.dead || !o.isPerson || o === u) continue;
        if (o.id === u.partner) { o.addThought('luto_p', `Seu amor ${u.name} morreu`, -25, 4, g); o.partner = 0; o.note(g, `Perdeu ${u.name}, seu amor`); }
        else if (u.children.includes(o.id) || u.parents.includes(o.id)) o.addThought('luto_f', `Familiar ${u.name} morreu`, -18, 3, g);
        else if (o.opinion(u.id) > 35) o.addThought('luto_a', `Amigo(a) ${u.name} morreu`, -10, 2, g);
      }
      if (killer && killer.isPerson) killer.note(g, `Matou ${u.fullName}`);
      if (u.role === 'king' && k) { /* sucessão no próximo update */ }
      // infecção zumbi
      if (killer && killer.race === 'zombie' && u.race !== 'zombie' && rng.chance(0.45)) {
        u.reanimate = this.tick + 80;
        setTimeoutTick(this, 80, () => {
          if (!this.unitMap.has(u.id)) return;
          const z = this.spawnPerson('zombie', u.x, u.y, { name: u.name, surname: '(zumbi)', age: u.age });
          z.look = Object.assign({}, u.look, { skin: 'zombie' });
          u.deadT = 1e6; u.butchered = true;
          this.fx.smoke(u.x, u.y - 8);
        });
      }
    }
    // espólio de guerra: equipamentos de inimigos abatidos vão para o arsenal
    if (u.isPerson && killer && killer.kingdom === this.colonyKid && (u.raider || u.faction === 'bandit') && u.equip) {
      const k = this.kingdoms.get(this.colonyKid);
      const from = u.wf && this.ws ? this.ws.factions.get(u.wf)?.name : 'bandidos';
      for (const it of Object.values(u.equip)) if (it && rng.chance(0.45) && k && k.armory.length < 14) { it.origin = it.origin || `Espólio de guerra tomado de ${from || 'inimigos'}`; it.looter = killer.fullName; k.armory.push(it); }
    }
    if (u.wf && this.ws) { const f = this.ws.factions.get(u.wf); if (f && !f.local) f.pop = Math.max(0, f.pop - 1); if (f && killer && killer.kingdom === this.colonyKid && u.faction === 'trader') { this.ws.addRel(f, this.ws.local, -15); } }
    if (u.species === 'dragon') this.log('O dragão foi abatido!', 'war', { x: u.x, y: u.y });
  }

  // ---------- reinos ----------
  declareWar(a, b) {
    a.wars.add(b.id); b.wars.add(a.id);
    a.warInfo[b.id] = { start: this.day }; b.warInfo[a.id] = { start: this.day };
    a.rel[b.id] = Math.min(a.rel[b.id] || 0, -60); b.rel[a.id] = Math.min(b.rel[a.id] || 0, -60);
    this.stats.wars++;
    this.log(`${a.name} declarou GUERRA contra ${b.name}!`, 'war', a.capital ? { x: a.capital.x * TILE, y: a.capital.y * TILE } : null);
    this.sound('horn');
    for (const u of a.members.concat(b.members)) u.addThought('guerra', 'Estamos em guerra', -5, 3, this);
  }
  makePeace(a, b) {
    a.wars.delete(b.id); b.wars.delete(a.id);
    a.rel[b.id] = -10; b.rel[a.id] = -10;
    a.warTarget = null; b.warTarget = null;
    this.log(`${a.name} e ${b.name} assinaram a paz`, 'peace');
    for (const u of a.members.concat(b.members)) u.addThought('paz', 'A guerra acabou', 8, 2, this);
  }
  captureTown(loser, townId, winner) {
    const town = loser.townById(townId);
    if (!town) return;
    loser.towns = loser.towns.filter(t => t !== town);
    town.kingdom = winner.id;
    winner.towns.push(town);
    for (const id of [...loser.buildingIds]) {
      const b = this.buildings.get(id);
      if (!b || b.town !== townId) continue;
      loser.buildingIds.delete(id); winner.buildingIds.add(id);
      b.kingdom = winner.id; b.hp = b.maxHp * 0.4; b.dirty(this);
    }
    // moradores mudam de lado
    for (const u of this.units) {
      if (u.dead || u.kingdom !== loser.id || !u.isPerson) continue;
      if (Math.hypot(u.x / TILE - town.x, u.y / TILE - town.y) < town.r + 4 || loser.towns.length === 0) {
        u.kingdom = winner.id; u.home = -1; if (u.role === 'king') u.role = 'worker';
        u.addThought('conquistado', 'Nossa cidade foi conquistada', -20, 4, this);
      }
    }
    const loot = Math.floor(loser.stock.gold / 2); loser.stock.gold -= loot; winner.stock.gold += loot;
    winner.updateTerritory(this); loser.updateTerritory(this);
    this.log(`${winner.name} CONQUISTOU a cidade de ${town.name} de ${loser.name}!`, 'war', { x: town.x * TILE, y: town.y * TILE });
    this.sound('horn');
    winner.warTarget = null;
    if (loser.towns.length === 0) this.fallKingdom(loser, winner);
  }
  fallKingdom(k, conqueror) {
    if (k.dead) return;
    k.dead = true;
    if (this.ws && k.id === this.colonyKid) { const lf = this.ws.local; if (lf) { lf.dead = true; lf.pop = 0; } this.emit('colonyFell', k); }
    for (const other of this.kingdoms.values()) { other.wars.delete(k.id); if (other.warTarget?.k === k.id) other.warTarget = null; }
    for (const id of [...k.buildingIds]) { const b = this.buildings.get(id); if (b) { if (conqueror) { b.kingdom = conqueror.id; conqueror.buildingIds.add(id); b.dirty(this); } else b.destroy(this); } }
    for (const u of this.units) if (!u.dead && u.kingdom === k.id) { u.kingdom = conqueror ? conqueror.id : -1; if (u.role === 'king') u.role = 'worker'; }
    const w = this.world;
    for (let i = 0; i < w.owner.length; i++) if (w.owner[i] === k.id) { w.owner[i] = -1; }
    w.markAllDirty();
    if (conqueror) { for (const t of k.towns) conqueror.towns.push(t); conqueror.updateTerritory(this); }
    this.log(conqueror ? `O ${k.name} caiu diante de ${conqueror.name}` : `O ${k.name} desapareceu da história`, 'kingdom');
    this.emit('kingdoms');
  }
  rebellion(k) {
    const rebels = k.members.filter(u => u.has('ambicioso') && !u.isChild && u.role !== 'king');
    const leader = rebels.sort((a, b) => b.skills.social - a.skills.social)[0];
    if (!leader) return;
    k.lowMoodDays = 0;
    if (k.towns.length >= 2 && this.ws && k.id === this.colonyKid) {
      const town = k.towns[k.towns.length - 1];
      const rebels = k.members.filter(u => !u.isChild && u.role !== 'king' && Math.hypot(u.x / TILE - town.x, u.y / TILE - town.y) < town.r + 3).slice(0, 10);
      if (!rebels.includes(leader)) rebels.push(leader);
      this.log(`REBELIÃO! ${leader.fullName} lidera ${rebels.length} rebeldes para fora do reino`, 'war', { x: leader.x, y: leader.y }, leader.id);
      this.ws.sendOut(this, 'rebels', { id: -1, tile: this.ws.local.tile, name: 'exílio' }, rebels, {});
    } else if (k.towns.length >= 2) {
      const town = k.towns[k.towns.length - 1];
      const nk = new Kingdom({ race: k.race, color: newKingdomColor(this), name: makeKingdomName(k.race, town.name), founded: this.day });
      nk._g = this;
      this.kingdoms.set(nk.id, nk);
      k.towns = k.towns.filter(t => t !== town); town.kingdom = nk.id; nk.towns.push(town);
      for (const id of [...k.buildingIds]) { const b = this.buildings.get(id); if (b && b.town === town.id) { k.buildingIds.delete(id); nk.buildingIds.add(id); b.kingdom = nk.id; b.dirty(this); } }
      for (const u of k.members) if (Math.hypot(u.x / TILE - town.x, u.y / TILE - town.y) < town.r + 3 || u === leader) { u.kingdom = nk.id; u.home = -1; if (u.role === 'king') u.role = 'worker'; }
      nk.stock = { food: 20, wood: 10, stone: 5, iron: 0, gold: 0 };
      nk.king = leader.id; leader.role = 'king'; leader.gear = { weapon: 'sw01', wv: 3, shield: 'sh02', sv: 3 };
      k.updateTerritory(this); nk.updateTerritory(this);
      this.log(`REBELIÃO! ${leader.fullName} declarou a independência de ${town.name}, fundando o ${nk.name}`, 'war', { x: town.x * TILE, y: town.y * TILE }, leader.id);
      this.declareWar(nk, k);
    } else {
      const old = this.unitById(k.king);
      if (old && !old.dead) { old.role = 'worker'; old.addThought('deposto', 'Foi deposto(a)', -30, 5, this); }
      k.king = leader.id; leader.role = 'king';
      for (const u of k.members) u.addThought('golpe', 'Houve um golpe no reino', u.has('ambicioso') ? 6 : -4, 2, this);
      this.log(`GOLPE DE ESTADO em ${k.name}! ${leader.fullName} tomou a coroa${old ? ' de ' + old.fullName : ''}`, 'royal', { x: leader.x, y: leader.y }, leader.id);
    }
    this.emit('kingdoms');
  }
  wanderersFound() {
    const w = this.world;
    const wand = this.units.filter(u => !u.dead && u.isPerson && u.kingdom < 0 && u.faction === 'kingdom' && (u.race === 'human' || u.race === 'elf' || u.race === 'orc') && !u.isChild);
    const used = new Set();
    for (const u of wand) {
      if (used.has(u)) continue;
      // tenta entrar num reino próximo da mesma raça
      const i = u.tileIndex(w);
      const ok = w.owner[i];
      if (ok >= 0) { const k = this.kingdoms.get(ok); if (k && !k.dead && (k.race === u.race || rng.chance(0.3))) { u.kingdom = k.id; this.log(`${u.fullName} juntou-se a ${k.name}`, 'info', { x: u.x, y: u.y }, u.id); continue; } }
      const group = wand.filter(o => o.race === u.race && !used.has(o) && Math.hypot(o.x - u.x, o.y - u.y) < 10 * TILE);
      if (this.ws) { const ck = this.kingdoms.get(this.colonyKid); if (ck && !ck.dead && rng.chance(0.5)) { u.kingdom = ck.id; this.log(`${u.fullName} juntou-se a ${ck.name}`, 'info', { x: u.x, y: u.y }, u.id); } continue; }
      if (group.length >= 2 || rng.chance(0.3)) {
        const tx = u.tx(), ty = u.ty();
        if (w.isBuildableArea(tx - 2, ty - 2, 4, 3, 1)) {
          let clear = true;
          for (const k of this.kingdoms.values()) for (const t of k.towns) if (Math.hypot(t.x - tx, t.y - ty) < 18) clear = false;
          if (clear) { group.forEach(o => used.add(o)); this.foundKingdom(u.race, tx, ty - 1, 0, group); }
        }
      }
    }
  }
  animalPopulation() {
    const counts = {};
    for (const u of this.units) if (!u.dead && !u.isPerson) counts[u.species] = (counts[u.species] || 0) + 1;
    const area = this.world.w * this.world.h;
    const cap = { deer: area / 700, boar: area / 1800, sheep: area / 2000, wolf: area / 2200, bear: area / 5000, chicken: area / 3000 };
    for (const [sp, c] of Object.entries(cap)) {
      const have = counts[sp] || 0;
      if (have < c * 0.6 && rng.chance(0.7)) this.spawnAnimalSomewhere(sp, sp === 'wolf' ? 2 : 1);
      // reprodução
      if (have >= 2 && have < c) {
        for (const u of this.units) if (!u.dead && u.species === sp && rng.chance(0.08)) { this.spawnAnimal(sp, u.x + 8, u.y, { age: 0 }); break; }
      }
    }
  }
  storyteller() {
    if (this.day < 2) return;
    const ks = [...this.kingdoms.values()].filter(k => !k.dead && k.capital);
    // mundo esvaziando: chegam colonos de terras distantes
    if (!this.ws && ks.length < 2 && rng.chance(0.5)) {
      const spot = this.findSettleSpot(20);
      if (spot) { const race = rng.pick(['human', 'elf', 'orc', 'dwarf', 'lizard']); const k = this.foundKingdom(race, spot.x, spot.y, 6); this.log(`Colonos de terras distantes fundaram o ${k.name}`, 'kingdom', { x: spot.x * TILE, y: spot.y * TILE }); return; }
    }
    if (!ks.length || !rng.chance(this.ws ? 0.28 : 0.4)) return;
    const k = rng.pick(ks);
    const town = rng.pick(k.towns);
    const w = this.world;
    const r = rng.next();
    const edge = (dist) => {
      for (let t = 0; t < 40; t++) {
        const a = rng.next() * 6.28;
        const x = Math.round(town.x + Math.cos(a) * dist), y = Math.round(town.y + Math.sin(a) * dist);
        if (!w.inb(x, y)) continue;
        const i = w.idx(x, y);
        if (w.passable(i) && !isWater(w.tiles[i]) && w.sameRegion(i, w.idx(town.x, town.y + 2)) && w.owner[i] < 0) return { x: x * TILE + HT, y: y * TILE + FT };
      }
      return null;
    };
    if (r < 0.12 && this.day > 4 && !this.ws) {
      const p = edge(22);
      if (!p) return;
      const n = Math.min(6, rng.int(2, 3 + Math.floor(this.day / 15)));
      for (let i = 0; i < n; i++) { const b = this.spawnPerson('bandit', p.x + rng.int(-32, 32), p.y + rng.int(-32, 32), { kingdom: -1, faction: 'bandit', age: rng.int(18, 40) }); b.skills.combate = rng.int(2, 6); }
      this.log(`Um bando de ${n} bandidos se aproxima de ${town.name}!`, 'war', p);
    } else if (r < 0.26) {
      const p = edge(16);
      if (!p) return;
      for (let i = 0; i < rng.int(2, 4); i++) this.spawnAnimal('wolf', p.x + rng.int(-24, 24), p.y + rng.int(-24, 24));
      this.log(`Uma alcateia de lobos famintos ronda ${town.name}`, 'danger', p);
    } else if (r < 0.52) {
      const p = edge(14);
      if (!p) return;
      const n = rng.int(2, 3);
      for (let i = 0; i < n; i++) { const u = this.spawnPerson(k.race, p.x + rng.int(-20, 20), p.y, { kingdom: k.id, age: rng.int(16, 30) }); u.job = { type: 'march', dest: w.idx(town.x, town.y + 3), t: 0, stage: 0, run: false }; }
      this.log(`${n} migrantes chegaram a ${k.name} em busca de uma nova vida`, 'info', p);
    } else if (r < 0.62 && k.pop > 5) {
      const v = rng.pick(k.members); if (!v) return;
      v.disease = 1600;
      this.log(`Uma doença começou a se espalhar em ${town.name} (paciente zero: ${v.fullName})`, 'danger', { x: v.x, y: v.y }, v.id);
    } else if (r < 0.72) {
      for (const b of k.buildingsOf('farm')) b.blessed = true;
      setTimeoutTick(this, DAY_TICKS, () => { for (const b of k.buildingsOf('farm')) b.blessed = false; });
      k.stock.food += 20;
      this.log(`Estação abençoada: ${k.name} terá colheitas abundantes`, 'good');
    } else if (r < 0.76 && this.day > 15) {
      const p = edge(18); if (!p) return;
      const n = rng.int(2, 4);
      for (let i = 0; i < n; i++) this.spawnPerson('zombie', p.x + rng.int(-28, 28), p.y + rng.int(-28, 28), { kingdom: -1, age: rng.int(20, 60) });
      this.log(`Os mortos se levantaram perto de ${town.name}!`, 'danger', p);
    } else if (r < 0.8 && this.day > 18 && ![...this.units].some(u => u.species === 'dragon' && !u.dead)) {
      const p = edge(30) || { x: town.x * TILE, y: (town.y - 30) * TILE };
      this.spawnAnimal('dragon', p.x, p.y);
      this.log('Um DRAGÃO foi avistado nos céus!', 'danger', p);
      this.sound('roar');
    } else if (r < 0.88) {
      const p = edge(10); if (!p) return;
      const hero = this.spawnPerson(k.race, p.x, p.y, { kingdom: k.id, age: rng.int(22, 35) });
      hero.skills.combate = 14 + rng.int(0, 5); hero.traits = ['corajoso', 'robusto']; hero.baseHp = Math.round(hero.baseHp * 1.4); hero.level = rng.int(8, 14);
      hero.role = 'soldier';
      equipItem(hero, makeItem({ base: 'espada', material: 'aco', rarity: rng.int(2, 3), origin: 'Arma de um herói errante', date: this.dateShort() }));
      equipItem(hero, makeItem({ base: 'paves', material: 'aco', rarity: 1, origin: 'Arma de um herói errante', date: this.dateShort() }));
      refreshMaxHp(hero); hero.hp = hero.maxHp;
      this.log(`O(a) herói(na) ${hero.fullName} chegou para servir ${k.name}`, 'good', p, hero.id);
    } else {
      const i = w.findNear(town.x, town.y, town.r + 8, j => w.obj[j] === O.ROCK);
      if (i >= 0) { const oo = rng.pick([O.GOLD, O.GOLD, O.SILVER, O.GEMS, O.MITHRIL, O.ARCANE]); w.setObj(i % w.w, (i / w.w) | 0, oo, 0, ORES[oo].hp); this.log(`Mineiros de ${k.name} descobriram: ${ORES[oo].name.toLowerCase()}!`, 'good', { x: (i % w.w) * TILE, y: ((i / w.w) | 0) * TILE }); }
    }
  }
}

// temporizador baseado em ticks da simulação
const timers = [];
export function setTimeoutTick(g, ticks, fn) { timers.push({ at: g.tick + ticks, fn }); }
export function runTimers(g) {
  for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= g.tick) { const t = timers.splice(i, 1)[0]; t.fn(); }
}
export function clearTimers() { timers.length = 0; }
