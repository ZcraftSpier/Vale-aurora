// Reinos, cidades e construções: economia, planejamento urbano, diplomacia e guerra.
import { TILE, BUILDINGS, O, T, DAY_TICKS, isTree, isWater, RES_NAMES, ORES } from './config.js';
import { isApt, enchantable } from './magic.js';
const RES_OBJ = {}; for (const [o, v] of Object.entries(ORES)) RES_OBJ[v.res] = +o;
import { rng, makePlace, makeKingdomName, KINGDOM_COLORS, clamp } from './util.js';
import { makeItem, BASES, MATERIALS, itemPower, equipItem, stats, rollRarity, starterItem, SLOTS, pickParts, PARTS } from './items.js';

let NEXT_BID = 1, NEXT_KID = 1;
export function setIds(b, k) { NEXT_BID = b; NEXT_KID = k; }
export function getIds() { return [NEXT_BID, NEXT_KID]; }

export class Building {
  constructor(o) {
    this.id = o.id || NEXT_BID++;
    this.type = o.type; this.def = BUILDINGS[o.type];
    this.x = o.x; this.y = o.y; this.w = this.def.w; this.h = this.def.h;
    this.kingdom = o.kingdom; this.town = o.town;
    this.progress = o.progress || 0;
    this.done = !!o.done;
    this.stage = this.done ? 3 : 0;
    this.maxHp = this.def.hp; this.hp = o.hp ?? (this.done ? this.def.hp : this.def.hp * 0.3);
    this.destroyed = false;
    this.door = 0;
  }
  computeDoor(w) { this.door = w.idx(this.x + (this.w >> 1), Math.min(w.h - 1, this.y + this.h)); }
  occupy(g) {
    const w = g.world;
    this.computeDoor(w);
    for (let y = this.y; y < this.y + this.h; y++) for (let x = this.x; x < this.x + this.w; x++) {
      const i = w.idx(x, y);
      w.bld[i] = this.id;
      if (isTree(w.obj[i])) { const k = g.kingdoms.get(this.kingdom); if (k) k.stock.wood += 3; }
      if (this.def.field) { if (w.obj[i] !== O.CROP) w.setObj(x, y, O.NONE); }
      else { w.setObj(x, y, O.BUILDING); w.foot[i] = 0; }
    }
    // limpa a porta
    if (w.obj[this.door] && w.obj[this.door] !== O.BUILDING) w.setObj(this.door % w.w, (this.door / w.w) | 0, O.NONE);
    this.dirty(g);
  }
  dirty(g) {
    const w = g.world;
    for (let y = this.y - 2; y < this.y + this.h; y += 1) for (let x = this.x; x < this.x + this.w; x += 4) if (w.inb(x, y)) w.markDirty(x, y);
    for (let y = this.y - 2; y < this.y + this.h; y++) if (w.inb(this.x + this.w - 1, y)) w.markDirty(this.x + this.w - 1, y);
  }
  updateStage(g) {
    const st = this.done ? 3 : Math.min(2, Math.floor(this.progress / this.def.work * 3));
    if (st !== this.stage) { this.stage = st; this.dirty(g); this.hp = Math.max(this.hp, this.maxHp * (0.3 + st * 0.2)); }
  }
  complete(g) {
    this.done = true; this.progress = this.def.work; this.stage = 3; this.hp = this.maxHp;
    const w = g.world;
    if (this.def.field) {
      for (let y = this.y; y < this.y + this.h; y++) for (let x = this.x; x < this.x + this.w; x++) { w.setTile(x, y, T.FARM); if (w.obj[w.idx(x, y)] !== O.CROP) w.setObj(x, y, O.NONE); }
    }
    this.dirty(g);
    const k = g.kingdoms.get(this.kingdom);
    if (k) {
      k.updateTerritory(g);
      if (this.type !== 'house' && this.type !== 'farm' && !this.silent) g.log(`${k.name} concluiu: ${this.def.name}`, 'build', { x: (this.x + 1) * TILE, y: (this.y + 1) * TILE });
    }
  }
  workSpot(g, u) {
    const w = g.world;
    let best = -1, bd = Infinity;
    const ux = u.tx(), uy = u.ty();
    const consider = (x, y) => {
      if (!w.inb(x, y)) return;
      const i = w.idx(x, y);
      if (!w.passable(i) || isWater(w.tiles[i])) return;
      const d = (x - ux) ** 2 + (y - uy) ** 2 + rng.next() * 6;
      if (d < bd) { bd = d; best = i; }
    };
    for (let x = this.x - 1; x <= this.x + this.w; x++) { consider(x, this.y - 1); consider(x, this.y + this.h); }
    for (let y = this.y; y < this.y + this.h; y++) { consider(this.x - 1, y); consider(this.x + this.w, y); }
    return best;
  }
  nextFarmTask(g, u) {
    if (!this.done) return null;
    const w = g.world, winter = g.seasonIdx === 3;
    let sow = null;
    for (let y = this.y; y < this.y + this.h; y++) for (let x = this.x; x < this.x + this.w; x++) {
      const i = w.idx(x, y);
      if (g.claims.has(i) || w.fire[i]) continue;
      if (w.obj[i] === O.CROP && w.oval[i] >= 100) { g.claims.set(i, u.id); return { type: 'farm', b: this.id, tile: i, mode: 'harvest', status: 'Colhendo' }; }
      if (!winter && !sow && w.obj[i] === O.NONE && w.tiles[i] === T.FARM) sow = i;
    }
    if (sow !== null) { g.claims.set(sow, u.id); return { type: 'farm', b: this.id, tile: sow, mode: 'sow', status: 'Plantando' }; }
    return null;
  }
  damage(g, amt, by) {
    if (this.destroyed) return;
    this.hp -= amt;
    if (this.hp <= 0) {
      const k = g.kingdoms.get(this.kingdom);
      const attacker = by && by.isPerson ? g.kingdoms.get(by.kingdom) : null;
      if (this.type === 'hall' && attacker && k && attacker.wars.has(k.id)) { g.captureTown(k, this.town, attacker); return; }
      this.destroy(g, by);
    }
  }
  destroy(g, by) {
    if (this.destroyed) return;
    this.destroyed = true;
    const w = g.world;
    for (let y = this.y; y < this.y + this.h; y++) for (let x = this.x; x < this.x + this.w; x++) {
      const i = w.idx(x, y);
      w.bld[i] = -1;
      if (w.obj[i] === O.BUILDING || w.obj[i] === O.CROP) w.setObj(x, y, O.NONE);
      if (!this.def.field) w.setTile(x, y, T.ASH);
    }
    this.dirty(g);
    g.buildings.delete(this.id);
    const k = g.kingdoms.get(this.kingdom);
    if (k) {
      k.buildingIds.delete(this.id);
      if (this.done && this.type !== 'farm') g.log(`${this.def.name} de ${k.name} foi destruído(a)`, 'disaster', { x: this.x * TILE + 16, y: this.y * TILE + 16 });
    }
    for (const u of g.units) if (u.home === this.id) { u.home = -1; if (u.inside) u.inside = false; }
  }
  serialize() { return { id: this.id, type: this.type, x: this.x, y: this.y, kingdom: this.kingdom, town: this.town, progress: this.progress, done: this.done, hp: this.hp }; }
}

export class Kingdom {
  constructor(o) {
    this.id = o.id || NEXT_KID++;
    this.race = o.race;
    this.color = o.color;
    this.name = o.name;
    this.towns = [];
    this.stock = o.stock || { food: 40, wood: 30, stone: 15, iron: 0, gold: 0, copper: 6, tin: 3, coal: 0 };
    this.produced = {};
    this.rel = o.rel || {}; // opinião sobre outros reinos
    this.wars = new Set(o.wars || []);
    this.warInfo = o.warInfo || {};
    this.king = o.king || 0;
    this.founded = o.founded || 0;
    this.buildingIds = new Set();
    this.members = [];
    this.pop = 0;
    this.aggression = o.aggression ?? ({ orc: 0.8, elf: 0.25, dwarf: 0.35, lizard: 0.5 }[this.race] ?? 0.45) + rng.range(-0.15, 0.15);
    this.lowMoodDays = 0;
    this.dead = false;
    this.gearLevel = o.gearLevel || 1;
    this.warTarget = null;
    this.history = o.history || [];
    this.armory = o.armory || [];
    this.smith = o.smith || 0;
    this.forged = o.forged || 0;
  }
  get capital() { return this.towns[0]; }
  atWar() { const g = this._g; return this.wars.size > 0 || !!(g && g.ws && this.id === g.colonyKid && g.ws.local && g.ws.local.wars.length > 0); }
  findBuilding(type, town) {
    for (const id of this.buildingIds) { const b = this._g.buildings.get(id); if (b && b.type === type && b.done && (!town || b.town === town.id)) return b; }
    return null;
  }
  buildingsOf(type) { const out = []; for (const id of this.buildingIds) { const b = this._g.buildings.get(id); if (b && b.type === type) out.push(b); } return out; }
  townById(id) { return this.towns.find(t => t.id === id); }
  townOf(u) {
    if (u.home >= 0) { const b = this._g.buildings.get(u.home); if (b) { const t = this.townById(b.town); if (t) return t; } }
    let best = null, bd = Infinity;
    for (const t of this.towns) { const d = (t.x * TILE - u.x) ** 2 + (t.y * TILE - u.y) ** 2; if (d < bd) { bd = d; best = t; } }
    return best;
  }
  nearestStore(g, u) {
    let best = null, bd = Infinity;
    for (const id of this.buildingIds) {
      const b = g.buildings.get(id);
      if (!b || !b.done || (b.type !== 'storage' && b.type !== 'hall')) continue;
      const bx = b.door % g.world.w, by = (b.door / g.world.w) | 0;
      const d = (bx * TILE - u.x) ** 2 + (by * TILE - u.y) ** 2;
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  assignHome(g, u) {
    const town = this.townOf(u);
    let best = null, bd = Infinity;
    for (const id of this.buildingIds) {
      const b = g.buildings.get(id);
      if (!b || !b.done || !b.def.beds) continue;
      if (b.type === 'barracks' && u.role !== 'soldier') continue;
      const used = g.homeCount.get(b.id) || 0;
      if (used >= b.def.beds && !(u.partner && g.unitById(u.partner)?.home === b.id)) continue;
      const d = (b.x * TILE - u.x) ** 2 + (b.y * TILE - u.y) ** 2 + (town && b.town !== town.id ? 1e6 : 0);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) { u.home = best.id; g.homeCount.set(best.id, (g.homeCount.get(best.id) || 0) + 1); }
  }
  fireNear(g, u) {
    const w = g.world;
    for (const i of w.fires) {
      if (w.owner[i] !== this.id) continue;
      const x = i % w.w, y = (i / w.w) | 0;
      if ((x * TILE - u.x) ** 2 + (y * TILE - u.y) ** 2 < (18 * TILE) ** 2) return i;
    }
    return -1;
  }
  funBuilding(g, u) {
    const opts = this.buildingsOf('tavern').concat(this.buildingsOf('temple')).filter(b => b.done);
    return opts.length ? rng.pick(opts) : null;
  }
  updateTerritory(g) {
    const w = g.world;
    for (const t of this.towns) {
      let n = 0;
      for (const id of this.buildingIds) { const b = g.buildings.get(id); if (b && b.town === t.id) n++; }
      t.r = Math.min(17, Math.round(7 + Math.sqrt(n) * 2.2));
    }
    // limpa e redesenha
    const changed = new Set();
    for (let i = 0; i < w.owner.length; i++) if (w.owner[i] === this.id) { w.owner[i] = -1; changed.add(i); }
    for (const t of this.towns) {
      const r = t.r;
      for (let y = t.y - r; y <= t.y + r; y++) for (let x = t.x - r; x <= t.x + r; x++) {
        if (!w.inb(x, y)) continue;
        if ((x - t.x) ** 2 + (y - t.y) ** 2 > r * r) continue;
        const i = w.idx(x, y);
        if (w.owner[i] >= 0 && w.owner[i] !== this.id) continue;
        w.owner[i] = this.id; changed.add(i);
      }
    }
    // marca chunks
    const marked = new Set();
    for (const i of changed) { const key = ((i % w.w) >> 5) + ',' + (((i / w.w) | 0) >> 5); if (!marked.has(key)) { marked.add(key); w.markDirty(i % w.w, (i / w.w) | 0); } }
    for (const i of changed) w.dirty.add((((i / w.w) | 0) >> 5) * w.chunksW + ((i % w.w) >> 5));
  }

  // ---------------- atualização ----------------
  update(g) {
    this._g = g;
    if (this.dead) return;
    // membros
    this.members = g.units.filter(u => !u.dead && u.kingdom === this.id && u.isPerson);
    this.pop = this.members.length;
    if (this.pop === 0) { if (g.ws && this.id === g.colonyKid && g.ws.awayCount() > 0) return; g.fallKingdom(this, null); return; }
    const king = g.unitById(this.king);
    if (!king || king.dead || king.kingdom !== this.id) this.crownNew(g);
    this.assignRoles(g);
    this.smithing(g);
    // colheitas maduras esperando
    const w = g.world;
    this.ripe = 0;
    for (const f of this.buildingsOf('farm')) if (f.done) for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) { const i = w.idx(x, y); if (w.obj[i] === O.CROP && w.oval[i] >= 100) this.ripe++; }
    this.plan(g);
  }

  crownNew(g) {
    const old = g.unitById(this.king);
    let heir = null;
    if (old) { heir = old.children.map(id => g.unitById(id)).filter(c => c && !c.dead && c.kingdom === this.id && !c.isChild).sort((a, b) => b.age - a.age)[0]; }
    if (!heir) heir = this.members.filter(u => !u.isChild).sort((a, b) => (b.skills.social + b.skills.combate + (b.has('ambicioso') ? 6 : 0)) - (a.skills.social + a.skills.combate + (a.has('ambicioso') ? 6 : 0)))[0];
    if (!heir) heir = this.members[0];
    if (!heir) return;
    this.king = heir.id;
    heir.role = 'king';
    if (!heir.equip?.weapon) equipItem(heir, makeItem({ base: 'espada', material: 'ferro', rarity: 2, quality: 1.1, origin: `Relíquia da coroa de ${this.name}`, date: g.dateShort(), name: 'Espada Real' }));
    heir.note(g, 'Foi coroado(a)');
    heir.addThought('coroado', 'Foi coroado(a) rei/rainha', 25, 4, g);
    if (this.founded !== g.day || old) g.log(`${heir.fullName} foi coroado(a) soberano(a) de ${this.name}`, 'royal', { x: heir.x, y: heir.y }, heir.id);
  }

  assignRoles(g) {
    const adults = this.members.filter(u => !u.isChild && u.role !== 'king');
    const want = Math.round(adults.length * (this.atWar() ? 0.4 : this.race === 'orc' ? 0.28 : 0.16));
    const soldiers = adults.filter(u => u.role === 'soldier');
    const hasBarracks = !!this.findBuilding('barracks') || this.pop < 12;
    if (soldiers.length < want && hasBarracks) {
      const cand = adults.filter(u => u.role === 'worker' && !u.has('covarde')).sort((a, b) => b.skills.combate - a.skills.combate)[0];
      if (cand) { cand.role = 'soldier'; cand.note(g, 'Alistou-se no exército'); }
    } else if (soldiers.length > want + 1) {
      const s = soldiers.sort((a, b) => a.skills.combate - b.skills.combate)[0];
      s.role = 'worker';
    }
    for (const u of this.members) {
      if (u.role === 'child' && !u.isChild) u.role = 'worker';
    }
  }
  // ---------------- ferraria ----------------
  smithing(g) {
    const smithy = this.findBuilding('smithy');
    let smith = g.unitById(this.smith);
    if (!smith || smith.dead || smith.kingdom !== this.id || smith.groupId) { smith = null; this.smith = 0; }
    if (smithy && !smith) {
      const cand = this.members.filter(u => !u.isChild && u.role === 'worker' && !u.groupId).sort((a, b) => (b.skills.forja || 0) - (a.skills.forja || 0))[0];
      if (cand) { this.smith = cand.id; cand.prof = 'ferreiro'; cand.note(g, 'Tornou-se ferreiro(a)'); g.log(`${cand.fullName} tornou-se o(a) ferreiro(a) de ${this.name}`, 'build', { x: cand.x, y: cand.y }, cand.id); }
    }
    // distribui itens do arsenal para quem mais precisa
    if (!this.armory.length) return;
    const fighters = this.members.filter(u => !u.isChild && !u.groupId).sort((a, b) => this.gearPriority(b) - this.gearPriority(a));
    for (const it of this.armory) {
      if (it.broken) continue;
      if (it.reserved && g.unitById(it.reserved)?.gearTask === it.id) continue;
      it.reserved = 0;
      for (const u of fighters) {
        if (u.gearTask) continue;
        if (u.role === 'worker' && this.gearPriority(u) < 2 && it.slot !== 'weapon' && it.slot !== 'armor') continue;
        const cur = u.equip?.[it.slot];
        if (itemPower(it) > itemPower(cur) * 1.12 + 0.5) { it.reserved = u.id; u.gearTask = it.id; break; }
      }
    }
  }
  gearPriority(u) { return (u.role === 'king' ? 6 : u.role === 'soldier' ? 4 : 0) + (u.level || 1) * 0.3 + (u.skills.combate || 0) * 0.1; }
  // decide o que forjar a seguir (ou null)
  // escolhe a peça mais gasta (quebradas no arsenal ou equipadas com pouca integridade)
  repairPlan(g, smith) {
    const cands = [];
    for (const it of this.armory) if (it.broken || (it.dur ?? 100) < 70) cands.push({ it, owner: 0 });
    for (const u of this.members) if (!u.dead && !u.groupId) for (const it of Object.values(u.equip || {})) if ((it.dur ?? 100) < 45) cands.push({ it, owner: u.id });
    if (!cands.length) return null;
    cands.sort((a, b) => (a.it.broken ? -1 : a.it.dur) - (b.it.broken ? -1 : b.it.dur));
    for (const c of cands) {
      const M = MATERIALS[c.it.material] || MATERIALS.ferro, mult = c.it.slot === 'armor' ? 2 : 1;
      const cost = {};
      for (const [r, v] of Object.entries(M.cost || {})) cost[r] = Math.max(1, Math.ceil(v * mult * (c.it.broken ? 0.6 : 0.35)));
      if (!Object.keys(cost).length) cost.wood = 1;
      if (Object.entries(cost).every(([r, v]) => (this.stock[r] || 0) >= v)) return { item: c.it.id, owner: c.owner, cost, status: `Reparando ${c.it.name}` };
    }
    return null;
  }
  forgePlan(g, smith) {
    const s = this.stock, skill = smith.skills.forja || 0;
    const fighters = this.members.filter(u => !u.isChild && (u.role === 'soldier' || u.role === 'king'));
    const militia = this.members.filter(u => !u.isChild && u.role === 'worker').slice(0, Math.ceil(this.pop / 3));
    const inArmory = slot => this.armory.filter(it => it.slot === slot && !it.reserved && !it.broken).length;
    const lacking = (list, slot) => list.filter(u => !u.equip?.[slot]).length - inArmory(slot);
    const metal = (s.iron || 0) + (s.copper || 0) * 0.7 + (s.silver || 0) + (s.mithril || 0) * 3 + (s.adamant || 0) * 4;
    let slot = null;
    for (const sl of ['weapon', 'shield', 'armor', 'helmet']) if (lacking(fighters, sl) > 0) { slot = sl; break; }
    if (!slot && lacking(militia, 'weapon') > 0) slot = 'weapon';
    if (!slot && lacking(militia, 'armor') > 0 && rng.chance(0.5)) slot = 'armor';
    if (!slot && s.gold >= 4 && skill >= 6 && inArmory('trinket') === 0 && rng.chance(0.3)) slot = 'trinket';
    if (!slot && this.armory.length < 3 && metal > 25 && skill >= 5) slot = rng.pick(['weapon', 'shield', 'armor', 'helmet']); // melhorias
    if (!slot) return null;
    let base;
    if (slot === 'weapon') base = this.race === 'dwarf' ? rng.pick(['machado', 'maca', 'machado']) : this.race === 'lizard' ? rng.pick(['espada', 'maca']) : this.race === 'orc' ? rng.pick(['machado', 'machado', 'maca']) : this.race === 'elf' ? rng.pick(['espada', 'espada', 'maca']) : rng.pick(['espada', 'machado', 'maca']);
    else if (slot === 'shield') base = skill >= 10 ? 'paves' : skill >= 4 ? 'escudo' : 'broquel';
    else if (slot === 'armor') base = skill >= 12 && metal >= 12 ? 'placas' : skill >= 5 && metal >= 7 ? 'cota' : 'gibao';
    else if (slot === 'helmet') base = 'elmo';
    else base = rng.pick(['amuleto', 'anel']);
    // escolhe o melhor metal que o ferreiro domina e que há no estoque
    const mult = slot === 'armor' ? 2 : 1;
    const afford = m => Object.entries(MATERIALS[m].cost).every(([r, v]) => (s[r] || 0) >= v * mult + (r === 'gold' ? 0 : 0));
    let cands;
    if (BASES[base].soft) cands = ['couro'];
    else if (BASES[base].jewel) cands = [this.race === 'elf' && skill >= 10 ? 'elfico' : null, skill >= 14 && (s.mithril || 0) >= 6 ? 'mitril' : null, 'ouro', 'prata'].filter(Boolean);
    else cands = ['adamantina', 'mitril', this.race === 'elf' ? 'elfico' : null, 'aco', this.race === 'elf' ? 'prata' : null, 'ferro', 'bronze', 'cobre'].filter(Boolean);
    const material = cands.find(m => (MATERIALS[m].skill || 0) <= skill && afford(m));
    if (!material) return null;
    const M = MATERIALS[material];
    const cost = { wood: 2, food: BASES[base].soft ? 6 : 0 };
    for (const [r, v] of Object.entries(M.cost)) cost[r] = (cost[r] || 0) + v * mult;
    for (const [r, v] of Object.entries(cost)) if ((s[r] || 0) < v) return null;
    // o ferreiro desenha a peça: escolhe cada parte conforme a habilidade e o ouro disponível
    const pp = pickParts(base, material, skill, this.race, Math.max(0, (s.gold || 0) - (cost.gold || 0)), s.gems || 0);
    cost.gold = (cost.gold || 0) + pp.gold;
    if (pp.gems) cost.gems = (cost.gems || 0) + pp.gems;
    return { base, material, cost, slot, parts: pp.parts };
  }
  forgeItem(g, smith, plan) {
    for (const [r, v] of Object.entries(plan.cost)) this.stock[r] -= v;
    const skill = smith.skills.forja || 0;
    const it = makeItem({ base: plan.base, material: plan.material, parts: plan.parts, rarity: rollRarity(skill / 10), quality: 0.8 + skill * 0.02 + rng.next() * 0.2, crafter: { id: smith.id, name: smith.fullName }, forge: this.name, date: g.dateShort() });
    this.armory.push(it);
    this.forged++;
    smith.gainXp('forja', 0.25 + it.rarity * 0.2);
    if (it.rarity >= 2) g.log(`${smith.fullName} forjou ${it.name} (${['', '', 'raro', 'épico', 'LENDÁRIO'][it.rarity]})!`, 'good', { x: smith.x, y: smith.y }, smith.id);
    return it;
  }
  // kit da terra natal
  starterArmory(g) {
    const d = g.dateShort();
    const o = `Trazido da terra natal de ${this.name}`;
    const w = this.race === 'orc' || this.race === 'dwarf' ? 'machado' : 'espada';
    this.armory.push(starterItem(w, 'bronze', o, d), starterItem('maca', 'bronze', o, d), starterItem('broquel', 'bronze', o, d), starterItem('gibao', 'couro', o, d));
  }

  activeSites() { return [...this.buildingIds].map(id => this._g.buildings.get(id)).filter(b => b && !b.done); }

  plan(g) {
    const sites = this.activeSites();
    if (sites.length >= Math.max(1, Math.min(3, Math.floor(this.pop / 6)))) return;
    const s = this.stock;
    const count = t => this.buildingsOf(t).length;
    let beds = 0;
    for (const id of this.buildingIds) { const b = g.buildings.get(id); if (b && b.def.beds && b.type !== 'barracks') beds += b.def.beds; }
    for (const t of this.towns) {
      if (!t.hallId || !g.buildings.get(t.hallId)) { // salão destruído: reconstruir
        const b = this.place(g, 'hall', t, false);
        if (b) { t.hallId = b.id; return; }
      }
    }
    const town = this._smallestTown(g);
    const afford = def => Object.entries(def.cost).every(([r, v]) => (s[r] || 0) >= v);
    const tryBuild = (type) => {
      const def = BUILDINGS[type];
      if (!afford(def)) return false;
      const b = this.place(g, type, town);
      if (!b) return false;
      for (const [r, v] of Object.entries(def.cost)) s[r] -= v;
      return true;
    };
    const farms = count('farm');
    const civilians = this.members.filter(u => u.role !== 'soldier').length;
    if (farms < Math.ceil(this.pop / 4) && g.seasonIdx !== 3 && sites.filter(b => b.type === 'farm').length === 0 && tryBuild('farm')) return;
    if (this.pop >= 6 && count('arcane') === 0 && this.members.some(m => isApt(m) && !m.isChild) && (s.arcane || 0) >= 3 && tryBuild('arcane')) return;
    if (beds < this.pop + 1 && tryBuild('house')) return;
    if (count('storage') < this.towns.length && this.pop >= 5 && tryBuild('storage')) return;
    if (this.pop >= 10 && count('barracks') === 0 && tryBuild('barracks')) return;
    if (this.pop >= 8 && count('smithy') === 0 && tryBuild('smithy')) return;
    if (this.pop >= 16 && count('tavern') === 0 && tryBuild('tavern')) return;
    if (this.pop >= 20 && count('temple') === 0 && tryBuild('temple')) return;
    if ((this.atWar() || this.pop >= 18) && count('tower') < this.towns.length * 2 && rng.chance(0.3) && tryBuild('tower')) return;
    if (this.pop >= 26 && count('storage') < this.towns.length * 2 && tryBuild('storage')) return;
    if (beds < this.pop + 4 && rng.chance(0.2) && tryBuild('house')) return;
    // expansão: nova cidade
    if (this.pop >= 18 * this.towns.length && this.towns.length < 4 && s.wood >= 40 && s.stone >= 25 && rng.chance(0.05)) this.expand(g);
    if (civilians && s.iron > 6 && this.findBuilding('smithy') && this.gearLevel < 3) { s.iron -= 4; this.gearLevel += 0.25; }
  }
  _smallestTown(g) {
    let best = this.towns[0], bn = Infinity;
    for (const t of this.towns) {
      let n = 0; for (const id of this.buildingIds) { const b = g.buildings.get(id); if (b && b.town === t.id) n++; }
      if (n < bn) { bn = n; best = t; }
    }
    return best;
  }

  place(g, type, town, free = false) {
    const def = BUILDINGS[type];
    const w = g.world;
    const reg = w.region[w.idx(town.x, Math.min(w.h - 1, town.y + 2))];
    let best = null, bs = Infinity;
    const minR = type === 'farm' ? 5 : type === 'tower' ? town.r - 3 : 2;
    for (let t = 0; t < 70; t++) {
      const ang = rng.next() * Math.PI * 2;
      const rr = type === 'hall' ? rng.next() * 3 : minR + rng.next() * Math.max(2, town.r - minR + 2);
      const x = Math.round(town.x + Math.cos(ang) * rr - def.w / 2), y = Math.round(town.y + Math.sin(ang) * rr - def.h / 2);
      if (!w.isBuildableArea(x, y, def.w, def.h, 1)) continue;
      const door = w.idx(x + (def.w >> 1), y + def.h);
      if (w.region[door] !== reg && reg >= 0) continue;
      let bad = false;
      for (let yy = y; yy < y + def.h && !bad; yy++) for (let xx = x; xx < x + def.w; xx++) { const o = w.owner[w.idx(xx, yy)]; if (o >= 0 && o !== this.id) { bad = true; break; } if (w.fire[w.idx(xx, yy)]) { bad = true; break; } }
      if (bad) continue;
      const score = Math.hypot(x + def.w / 2 - town.x, y + def.h / 2 - town.y) + rng.next() * 2;
      if (score < bs) { bs = score; best = { x, y }; }
    }
    if (!best) return null;
    const b = new Building({ type, x: best.x, y: best.y, kingdom: this.id, town: town.id, done: free });
    g.addBuilding(b);
    this.buildingIds.add(b.id);
    if (free) b.complete(g);
    return b;
  }

  expand(g) {
    const w = g.world, cap = this.capital;
    const capReg = w.region[w.idx(cap.x, cap.y + 2)];
    for (let t = 0; t < 40; t++) {
      const ang = rng.next() * Math.PI * 2, d = rng.int(24, 40);
      const x = Math.round(cap.x + Math.cos(ang) * d), y = Math.round(cap.y + Math.sin(ang) * d);
      if (!w.inb(x - 6, y - 6) || !w.inb(x + 6, y + 6)) continue;
      if (!w.isBuildableArea(x - 2, y - 1, 4, 3, 2)) continue;
      if (w.region[w.idx(x, y + 2)] !== capReg) continue;
      let clear = true;
      for (let yy = y - 10; yy <= y + 10 && clear; yy += 2) for (let xx = x - 10; xx <= x + 10; xx += 2) if (w.inb(xx, yy) && w.owner[w.idx(xx, yy)] >= 0) { clear = false; break; }
      if (!clear) continue;
      const town = g.newTown(this, x, y);
      const hall = new Building({ type: 'hall', x: x - 2, y: y - 1, kingdom: this.id, town: town.id });
      g.addBuilding(hall); this.buildingIds.add(hall.id); town.hallId = hall.id;
      this.stock.wood -= 30; this.stock.stone -= 25;
      this.updateTerritory(g);
      // colonos
      const settlers = this.members.filter(u => u.role === 'worker' && !u.isChild).slice(0, 5);
      for (const u of settlers) { u.home = -1; u.job = null; u.setJob({ type: 'march', dest: w.findNear(x, y + 3, 4, i => w.passable(i)), run: false }, `Migrando para ${town.name}`); }
      g.log(`${this.name} fundou a cidade de ${town.name}`, 'build', { x: x * TILE, y: y * TILE });
      return true;
    }
    return false;
  }

  // ------------ escolha de trabalho ------------
  pickWork(g, u) {
    const w = g.world;
    const town = this.townOf(u) || this.capital;
    const s = this.stock;
    const opts = [];
    // magos e aprendizes
    const tower = this.findBuilding('arcane');
    if (tower && isApt(u) && !u.isChild) {
      if (u.mage && (s.arcane || 0) >= 2 && u.mage.mana >= 40 && rng.chance(0.35)) { const c = enchantable(this)[0]; if (c) return { type: 'enchant', b: tower.id, item: c.it.id, owner: c.u.id, status: `Encantando ${c.it.name}` }; }
      if ((u.skills.magia || 0) < 20 && rng.chance(u.mage ? 0.35 : 0.55)) return { type: 'study', b: tower.id, status: u.mage ? 'Estudando feitiços na Torre Arcana' : 'Aprendiz na Torre Arcana' };
    }
    if (u.id === this.smith) {
      const smithy = this.findBuilding('smithy');
      const fix = smithy && this.repairPlan(g, u);
      if (fix) return { type: 'repair', b: smithy.id, ...fix };
      const plan = smithy && this.forgePlan(g, u);
      if (plan) return { type: 'forge', b: smithy.id, plan, status: `Forjando ${BASES[plan.base].name.toLowerCase()} de ${MATERIALS[plan.material].name.toLowerCase()}` };
    }
    // construções
    for (const b of this.activeSites()) {
      const builders = g.units.filter(o => o.job && o.job.type === 'build' && o.job.b === b.id).length;
      if (builders < 3) opts.push({ p: 4.5 + u.skills['construção'] * 0.3 - builders, job: { type: 'build', b: b.id, status: `Construindo ${b.def.name}` } });
    }
    // fazendas
    const farms = this.buildingsOf('farm').filter(b => b.done && b.town === (town && town.id));
    if (farms.length) { const f = rng.pick(farms); opts.push({ p: 5 + u.skills.agricultura * 0.3 + (this.ripe > 0 ? 3 : 0) + (s.food < this.pop * 3 ? 4 : 0), farm: f }); }
    const sIdx = g.seasonIdx; // estoca comida no verão e outono para atravessar o inverno
    const foodNeed = s.food < Math.max(this.pop, 4) * (sIdx === 1 || sIdx === 2 ? 16 : sIdx === 3 ? 10 : 7);
    const woodNeed = s.wood < 60 + this.pop * 2;
    const stoneNeed = s.stone < 40 + this.pop;
    if (woodNeed) opts.push({ p: 4 + u.skills.corte * 0.3 + (s.wood < 20 ? 3 : 0), gather: 'wood' });
    if (stoneNeed) opts.push({ p: 3 + u.skills['mineração'] * 0.3 + (s.stone < 15 ? 2 : 0), gather: 'stone' });
    const smithy = this.findBuilding('smithy');
    if (s.iron < (smithy ? 40 : 20)) opts.push({ p: (smithy ? 4.2 : 2.5) + u.skills['mineração'] * 0.25, gather: 'iron' });
    if (s.gold < 10 && this.pop > 8) opts.push({ p: 1.5, gather: 'gold' });
    // outros minérios: cobre e estanho (bronze), carvão (aço), prata, gemas e os veios raros
    const mine = u.skills['mineração'] * 0.25 - (s.food < this.pop * 8 ? 99 : 0) - (s.stone < 30 || s.wood < 40 ? 3 : 0); // com pouca comida, ninguém vai atrás de minérios raros
    if (smithy && (s.copper || 0) < 20) opts.push({ p: 3.4 + mine, gather: 'copper' });
    if (smithy && (s.tin || 0) < 10) opts.push({ p: 2.8 + mine, gather: 'tin' });
    if (smithy && (s.coal || 0) < 20) opts.push({ p: 3 + mine, gather: 'coal' });
    if (smithy && (s.silver || 0) < 12) opts.push({ p: 1.8 + mine, gather: 'silver' });
    if (smithy && (s.gems || 0) < 8 && this.pop > 5) opts.push({ p: 1.6 + mine, gather: 'gems' });
    if (mine > -50 && smithy && (s.mithril || 0) < 12) opts.push({ p: 3.6 + mine, gather: 'mithril', far: true });
    if (smithy && (s.adamant || 0) < 8) opts.push({ p: 3.6 + mine, gather: 'adamant', far: true });
    if ((s.arcane || 0) < 10 && this.pop > 6) opts.push({ p: 2 + mine, gather: 'arcane', far: true });
    if (foodNeed) {
      opts.push({ p: 4 + u.skills['caça'] * 0.3 + (s.food < this.pop * 2 ? 3 : 0), hunt: true });
      opts.push({ p: 3.5 + u.skills['caça'] * 0.2 + (s.food < this.pop * 2 ? 2 : 0), fish: true });
      opts.push({ p: 3.5 + (s.food < this.pop * 2 ? 2 : 0), forage: true });
    }
    for (const o of opts) o.p += rng.next() * 3;
    opts.sort((a, b) => b.p - a.p);
    const cx = town ? town.x : u.tx(), cy = town ? town.y : u.ty();
    const rad = town ? town.r + 10 : 16;
    const reg = w.region[u.tileIndex(w)];
    for (const o of opts) {
      if (o.job) return o.job;
      if (o.farm) { const j = o.farm.nextFarmTask(g, u); if (j) return j; continue; }
      if (o.gather) {
        const kind = o.gather;
        const oid = kind === 'stone' ? O.ROCK : RES_OBJ[kind];
        const pred = kind === 'wood'
          ? (i => isTree(w.obj[i]) && w.oval[i] >= 200 && !g.claims.has(i) && w.region[w.adjacentPassable(i)] === reg && !g.unreachable(u, i))
          : (i => w.obj[i] === oid && !g.claims.has(i) && w.adjacentPassable(i, reg) >= 0 && !g.unreachable(u, i));
        const tile = w.findNear(cx, cy, o.far ? rad + 14 : rad, pred);
        if (tile >= 0) {
          g.claims.set(tile, u.id);
          return kind === 'wood' ? { type: 'gather', kind: 'wood', tile, skill: 'corte', status: 'Cortando árvore' }
            : { type: 'gather', kind, obj: w.obj[tile], tile, skill: 'mineração', status: kind === 'stone' ? 'Minerando pedra' : kind === 'arcane' ? 'Extraindo cristal arcano' : 'Minerando ' + RES_NAMES[kind].toLowerCase() };
        }
        continue;
      }
      if (o.hunt) { const prey = g.findPrey(u, rad); if (prey) return { type: 'hunt', target: prey.id, status: `Caçando ${prey.name.toLowerCase()}` }; continue; }
      if (o.fish) {
        const tile = w.findNear(cx, cy, rad, i => w.passable(i) && !isWater(w.tiles[i]) && w.region[i] === reg && !g.claims.has(i) && g.nextToWater(i));
        if (tile >= 0) { g.claims.set(tile, u.id); return { type: 'fish', tile, status: 'Pescando' }; }
        continue;
      }
      if (o.forage) return { type: 'forage', status: 'Coletando frutas' };
    }
    return null;
  }

  // ------------ guerra ------------
  armyOrder(g, u) {
    if (!this.atWar()) return null;
    if (u.role === 'king') return null;
    if (u.id % 4 === 0) return null; // guarda da cidade
    const tgt = this.chooseWarTarget(g);
    if (!tgt) return null;
    const { town, kingdom } = tgt;
    const w = g.world;
    const dx = town.x * TILE - u.x, dy = town.y * TILE - u.y;
    const far = dx * dx + dy * dy > (town.r * TILE + 4 * TILE) ** 2;
    if (far) {
      const dest = w.findNear(town.x + rng.int(-3, 3), town.y + town.r - 2, 6, i => w.passable(i) && w.region[i] === w.region[u.tileIndex(w)]);
      if (dest < 0) return null;
      return { type: 'march', dest, status: `Marchando contra ${kingdom.name}` };
    }
    // atacar construções
    const blds = [...kingdom.buildingIds].map(id => g.buildings.get(id)).filter(b => b && b.town === town.id && !b.destroyed && b.type !== 'farm');
    if (!blds.length) return null;
    const hall = blds.find(b => b.type === 'hall');
    const b = hall && rng.chance(0.6) ? hall : rng.pick(blds);
    return { type: 'siege', b: b.id, status: `Atacando ${b.def.name} inimigo` };
  }
  chooseWarTarget(g) {
    if (this.warTarget) {
      const k = g.kingdoms.get(this.warTarget.k);
      const t = k && k.townById(this.warTarget.t);
      if (k && !k.dead && t && this.wars.has(k.id)) return { kingdom: k, town: t };
      this.warTarget = null;
    }
    const cap = this.capital;
    if (!cap) return null;
    const w = g.world;
    let best = null, bd = Infinity;
    for (const kid of this.wars) {
      const k = g.kingdoms.get(kid);
      if (!k || k.dead) continue;
      for (const t of k.towns) {
        if (!w.sameRegion(w.idx(cap.x, cap.y + 2), w.idx(t.x, t.y + 2))) continue;
        const d = (t.x - cap.x) ** 2 + (t.y - cap.y) ** 2;
        if (d < bd) { bd = d; best = { k: k.id, t: t.id }; }
      }
    }
    this.warTarget = best;
    if (!best) return null;
    return { kingdom: g.kingdoms.get(best.k), town: g.kingdoms.get(best.k).townById(best.t) };
  }
  strength(g) {
    let s = 0;
    for (const u of this.members) if (u.role === 'soldier' || u.role === 'king') { const st = stats(u); s += 1 + u.skills.combate / 10 + (u.level || 1) * 0.1 + st.atk * 0.08 + st.def * 0.05; }
    return s + this.pop * 0.15;
  }

  daily(g) {
    if (this.dead) return;
    this._g = g;
    // consumo de lazer e humor geral
    const avgMood = this.pop ? this.members.reduce((a, u) => a + u.mood, 0) / this.pop : 50;
    this.avgMood = avgMood;
    this.lowMoodDays = avgMood < 28 ? this.lowMoodDays + 1 : 0;
    if (this.lowMoodDays >= 3 && this.pop >= 6) g.rebellion(this);
    // diplomacia
    for (const k of g.kingdoms.values()) {
      if (k === this || k.dead) continue;
      const a = this.capital, b = k.capital;
      if (!a || !b) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      let delta = rng.range(-1.2, 1.2);
      if (d < a.r + b.r + 18) delta -= 2.2;
      else if (d > 90) delta += 0.6;
      if (k.race !== this.race) delta -= this.race === 'orc' || k.race === 'orc' ? 2.5 : 0.8;
      else delta += 0.8;
      delta -= this.aggression * 1.4;
      if (this.wars.has(k.id)) delta -= 0.5;
      // inimigo em comum
      for (const e of this.wars) if (k.wars.has(e)) delta += 3;
      this.rel[k.id] = clamp((this.rel[k.id] || 0) + delta, -100, 100);
    }
    // declarar guerra
    if (!this.atWar() && this.pop >= 6 && g.day - this.founded > 3) {
      for (const k of g.kingdoms.values()) {
        if (k === this || k.dead || this.wars.has(k.id)) continue;
        if ((this.rel[k.id] || 0) > -45) continue;
        const w = g.world;
        if (!this.capital || !k.capital || !w.sameRegion(w.idx(this.capital.x, this.capital.y + 2), w.idx(k.capital.x, k.capital.y + 2))) continue;
        if (this.strength(g) < k.strength(g) * 0.8) continue;
        if (!rng.chance(this.aggression * 0.35)) continue;
        g.declareWar(this, k);
        break;
      }
    } else {
      for (const kid of [...this.wars]) {
        const k = g.kingdoms.get(kid);
        if (!k || k.dead) { this.wars.delete(kid); continue; }
        const info = this.warInfo[kid] || { start: g.day };
        const len = g.day - info.start;
        const losing = this.strength(g) < k.strength(g) * 0.5;
        if (len > 3 && rng.chance(0.15 + (losing ? 0.25 : 0) + (len > 6 ? 0.2 : 0))) g.makePeace(this, k);
      }
    }
  }

  serialize() {
    return { id: this.id, race: this.race, color: this.color, name: this.name, stock: this.stock, rel: this.rel, wars: [...this.wars], warInfo: this.warInfo, king: this.king, founded: this.founded, aggression: this.aggression, gearLevel: this.gearLevel, towns: this.towns, dead: this.dead, history: this.history, armory: this.armory, smith: this.smith, forged: this.forged };
  }
}

export function newKingdomColor(g) {
  const used = new Set([...g.kingdoms.values()].filter(k => !k.dead).map(k => k.color));
  const free = KINGDOM_COLORS.filter(c => !used.has(c));
  return free.length ? rng.pick(free) : rng.pick(KINGDOM_COLORS);
}
export { makePlace, makeKingdomName, RES_NAMES };
