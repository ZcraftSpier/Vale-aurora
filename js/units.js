// Unidades: pessoas e animais, necessidades, IA de trabalho, combate e vida social.
import { TILE, HT, FT, DAY_TICKS, YEAR_DAYS, O, T, RACES, SKILLS, TRAITS, isTree, isWater, BUILDINGS, ORES, RES_NAMES } from './config.js';
import { rng, makeName, makeSurname, clamp } from './util.js';
import { ANIMS, animDuration } from './anims.js';
import { findPath } from './path.js';
import { nemesisHit } from './legends.js';
import { baseGenes, gStat, hasDon } from './genes.js';
import { combatCast, supportCast, manaTick, enchantOnHit, becomeMage, applyEnchant, enchantable, isApt, maxMana, SCHOOLS } from './magic.js';
import { ensureRpg, refreshMaxHp, addXp, stats, equipItem, makeItem, syncGear, partInfo, partLabel, wearItem, recordKill, recordGuard, itemHist, unequip, MATERIALS } from './items.js';

let NEXT_ID = 1;
export function setNextId(n) { NEXT_ID = n; }
export function getNextId() { return NEXT_ID; }

const TICK_MS = 50;
const SIGHT = 7 * TILE;
const PREDATORS = new Set(['wolf', 'bear']);
const PREY = new Set(['deer', 'boar', 'sheep', 'chicken']);
export const ANIMAL_NAMES = { deer: 'Cervo', wolf: 'Lobo', bear: 'Urso', boar: 'Javali', sheep: 'Ovelha', chicken: 'Galinha', dragon: 'Dragão', mule: 'Mula de carga' };
const ANIMAL_STATS = {
  deer: { hp: 30, speed: 3.2, dmg: 3, meat: 8 },
  wolf: { hp: 34, speed: 3.4, dmg: 6, meat: 4 },
  bear: { hp: 90, speed: 2.7, dmg: 12, meat: 12 },
  boar: { hp: 40, speed: 2.8, dmg: 6, meat: 8 },
  sheep: { hp: 22, speed: 2.2, dmg: 1, meat: 6 },
  chicken: { hp: 8, speed: 2.0, dmg: 1, meat: 2 },
  mule: { hp: 50, speed: 2.4, dmg: 3, meat: 10 },
  dragon: { hp: 900, speed: 3.2, dmg: 30, meat: 40 },
};

export class Unit {
  constructor(o = {}) {
    this.id = o.id || NEXT_ID++;
    this.kind = o.kind || 'person';
    this.species = o.species || null;
    this.race = o.race || 'human';
    this.x = o.x || 0; this.y = o.y || 0;
    this.dir = 0; this.anim = 'idle'; this.animT = 0; this.lock = 0;
    this.path = null; this.pi = 0; this.dest = -1;
    this.job = null; this.status = 'Parado';
    this.kingdom = o.kingdom ?? -1;
    this.faction = o.faction || (this.kind === 'animal' ? 'wild' : 'kingdom');
    this.sex = o.sex || (rng.chance(0.5) ? 'm' : 'f');
    this.age = o.age ?? 20;
    this.dead = false; this.deadT = 0;
    this.food = 80 + rng.next() * 20; this.rest = 70 + rng.next() * 30;
    this.thoughts = [];
    this.rel = {};
    this.partner = 0; this.parents = o.parents || []; this.children = [];
    this.pregnant = 0; this.pregFather = 0;
    this.home = -1; this.inside = false;
    this.carry = null;
    this.target = 0; this.atkCd = 0; this.pendingHit = null;
    this.lastAttacker = 0; this.lastAttackT = -9999;
    this.kills = 0; this.log = [];
    this.disease = 0; this.blessed = 0;
    this.speedMul = 1; this.footTile = -1;
    this.born = o.born ?? 0;
    this.role = o.role || 'worker';
    this.breakT = 0; this.breakType = null;
    if (this.kind === 'person') this._initPerson(o);
    else this._initAnimal(o);
  }

  _initPerson(o) {
    const race = this.race;
    this.name = o.name || makeName(race === 'zombie' || race === 'bandit' ? 'human' : race, this.sex);
    this.surname = o.surname || makeSurname();
    this.skills = {};
    for (const s of SKILLS) this.skills[s] = o.skills?.[s] ?? Math.round(rng.next() * 6 + (rng.chance(0.25) ? rng.next() * 6 : 0));
    this.traits = o.traits || this._rollTraits();
    this.look = o.look || makeLook(race, this.sex);
    this.genes = o.genes || baseGenes(race, this.look, this.id);
    const life = RACES[race]?.life || [60, 80];
    this.lifespan = o.lifespan || (o.genes ? (55 + rng.next() * 25) * o.genes.life : life[0] + rng.next() * (life[1] - life[0]));
    if (!o.skills?.magia) this.skills.magia = hasDon(this, 'arcano') ? rng.int(0, 2) : 0;
    if (!o.genes && !o.skills) { if (hasDon(this, 'forja')) this.skills.forja = Math.min(20, this.skills.forja + 4); if (hasDon(this, 'visao')) this.skills['mineração'] = Math.min(20, this.skills['mineração'] + 3); }
    this.gear = o.gear || null;
    this.baseHp = Math.round(40 * gStat(this, 'str') * (this.traits.includes('robusto') ? 1.4 : this.traits.includes('fragil') ? 0.7 : 1));
    this.maxHp = this.baseHp;
    this.level = o.level || (this.age >= 16 ? rng.int(1, 3) : 1); this.xp = 0; this.equip = {}; this.bag = []; this.coins = rng.int(0, 5);
    ensureRpg(this);
    if (race === 'zombie') this.baseHp = 32;
    refreshMaxHp(this);
    this.hp = this.maxHp;
    if (race === 'zombie') { this.faction = 'undead'; this.food = 100; }
    if (race === 'bandit') { this.faction = 'bandit'; if (!this.equip.weapon) { equipItem(this, makeItem({ base: rng.pick(['machado', 'maca', 'espada']), material: rng.pick(['bronze', 'ferro']), rarity: 0 })); if (rng.chance(0.4)) equipItem(this, makeItem({ base: 'gibao', material: 'couro', rarity: 0 })); this.hp = this.maxHp; } }
  }
  _initAnimal(o) {
    const st = ANIMAL_STATS[this.species];
    this.name = ANIMAL_NAMES[this.species];
    this.maxHp = st.hp; this.hp = st.hp;
    this.lifespan = 15 + rng.next() * 10;
    this.age = o.age ?? rng.range(1, 6);
    this.frame = 0; this.flip = false;
    this.skills = { combate: this.species === 'dragon' ? 20 : 4 };
    this.traits = [];
    if (this.species === 'dragon') { this.fly = true; this.fireCd = 0; this.lifespan = 9999; }
  }
  _rollTraits() {
    const keys = Object.keys(TRAITS);
    const out = [];
    const n = rng.chance(0.3) ? 1 : rng.chance(0.75) ? 2 : 3;
    while (out.length < n) {
      const t = rng.pick(keys);
      if (out.includes(t) || (TRAITS[t].opp && out.includes(TRAITS[t].opp))) continue;
      out.push(t);
    }
    return out;
  }

  get isPerson() { return this.kind === 'person'; }
  get fullName() { return this.isPerson ? `${this.name} ${this.surname}` : this.name; }
  get tile() { return ((this.y - 1) / TILE | 0) * this._w + ((this.x / TILE) | 0); }
  tx() { return (this.x / TILE) | 0; }
  ty() { return ((this.y - 1) / TILE) | 0; }
  has(t) { return this.traits && this.traits.includes(t); }
  get isChild() { return this.isPerson && this.age < 14; }
  get mood() {
    let m = 55;
    for (const t of this.thoughts) m += t.val;
    if (this.food < 25) m -= 12;
    if (this.rest < 20) m -= 8;
    if (this.has('otimista')) m += 8;
    if (this.has('pessimista')) m -= 8;
    if (this.blessed > 0) m += 15;
    return clamp(Math.round(m), 0, 100);
  }
  workMul() { return (this.has('trabalhador') ? 1.3 : this.has('preguicoso') ? 0.7 : 1) * (this.blessed > 0 ? 1.3 : 1); }

  addThought(key, text, val, days = 1, g) {
    const until = (g ? g.tick : 0) + days * DAY_TICKS;
    const ex = this.thoughts.find(t => t.key === key);
    if (ex) { ex.until = until; ex.val = val; return; }
    this.thoughts.push({ key, text, val, until });
    if (this.thoughts.length > 12) this.thoughts.shift();
  }
  opinion(id) { return this.rel[id] || 0; }
  changeOpinion(id, d) { this.rel[id] = clamp((this.rel[id] || 0) + d, -100, 100); }
  gainXp(s, a) { if (this.skills[s] !== undefined) this.skills[s] = Math.min(20, this.skills[s] + a); if (this.isPerson) addXp(this, a * 55, this._gref); }
  note(g, text) { this.log.unshift(`${g.dateShort()}: ${text}`); if (this.log.length > 30) this.log.pop(); }

  // ---------- animação ----------
  setAnim(name, lockMs = 0) {
    if (this.anim !== name) { this.anim = name; this.animT = 0; }
    if (lockMs) this.lock = lockMs;
  }
  faceTo(x, y) {
    const dx = x - this.x, dy = y - this.y;
    if (Math.abs(dx) > Math.abs(dy)) this.dir = dx > 0 ? 2 : 3; else this.dir = dy > 0 ? 0 : 1;
    if (!this.isPerson) this.flip = dx < 0;
  }

  // ---------- movimento ----------
  setPath(g, goal, allowBlocked = false) {
    const w = g.world;
    if (g.pathBudget <= 0) { this.pathWait = true; return false; }
    g.pathBudget--;
    this.pathWait = false;
    const start = this.tileIndex(w);
    if (start === goal) { this.path = []; this.pi = 0; this.dest = goal; return true; }
    const far = Math.abs(goal % w.w - start % w.w) + Math.abs(((goal / w.w) | 0) - ((start / w.w) | 0));
    const p = findPath(w, start, goal, far > 60 ? 16000 : 5000, allowBlocked);
    if (!p) { this.path = null; this.dest = -1; return false; }
    if (allowBlocked && p.length && !w.passable(p[p.length - 1])) p.pop();
    this.path = p; this.pi = 0; this.dest = goal;
    return true;
  }
  tileIndex(w) { return clamp(((this.y - 1) / TILE) | 0, 0, w.h - 1) * w.w + clamp((this.x / TILE) | 0, 0, w.w - 1); }
  speed(g, run) {
    let s = this.isPerson ? 2.7 * gStat(this, 'speed') : ANIMAL_STATS[this.species].speed;
    if (this.isPerson && hasDon(this, 'frio')) { const si = g.seasonIdx; s *= si === 3 ? 0.72 : si === 1 ? 1.15 : 1; }
    if (this.isChild) s *= 0.8;
    if (run) s *= 1.65;
    if (this.hp < this.maxHp * 0.3) s *= 0.75;
    if (this.disease > 0) s *= 0.8;
    if (this.slowUntil > (g.tick || 0)) s *= 0.55;
    if (this.chosen) s *= 1.3;
    if (!this.fly) { const c = g.world.moveCost(this.tileIndex(g.world)); s /= Math.max(0.75, Math.sqrt(c || 1)); }
    return s * this.speedMul;
  }
  // segue caminho; retorna 'arrived' | 'walking' | 'fail'
  follow(g, run = false, moveAnim = null) {
    if (!this.path) return 'fail';
    const w = g.world;
    if (this.pi >= this.path.length) return 'arrived';
    const next = this.path[this.pi];
    if (!w.passable(next) && next !== this.dest) {
      // caminho bloqueado: recalcula
      if (!this.setPath(g, this.dest)) return this.pathWait ? 'walking' : 'fail';
      return 'walking';
    }
    const tx = (next % w.w) * TILE + HT, ty = ((next / w.w) | 0) * TILE + FT;
    const dx = tx - this.x, dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    const sp = this.speed(g, run);
    if (this.isPerson) this.animT += TICK_MS * Math.max(0, sp / (run ? 2.6 : 1.6) - 1);
    if (d <= sp) { this.x = tx; this.y = ty; this.pi++; this.onEnterTile(g, next); }
    else { this.x += dx / d * sp; this.y += dy / d * sp; }
    this.faceTo(tx, ty);
    if (this.isPerson && !this.lock) this.setAnim(moveAnim || (run ? 'run' : 'walk'));
    if (!this.isPerson) this.moving = true;
    return this.pi >= this.path.length ? 'arrived' : 'walking';
  }
  onEnterTile(g, i) {
    if (!this.isPerson) return;
    const w = g.world;
    if (w.obj[i] === O.FLOWER && rng.chance(0.1)) w.setObj(i % w.w, (i / w.w) | 0, O.NONE);
    const t = w.tiles[i];
    if (t === T.GRASS || t === T.DRY || t === T.FOREST || t === T.SNOW || t === T.SAND) {
      if (w.obj[i] === O.NONE && w.bld[i] < 0) {
        if (++w.foot[i] >= 140) { w.foot[i] = 0; w.setTile(i % w.w, (i / w.w) | 0, T.ROAD); }
      }
    }
  }
  // anda até um tile; usa no job
  walkTo(g, goal, run = false, allowBlocked = false, moveAnim = null) {
    const here = this.tileIndex(g.world);
    if (here === goal && (!this.path || this.pi >= this.path.length)) return 'arrived';
    if (this.dest !== goal || !this.path) {
      if (!this.setPath(g, goal, allowBlocked)) return this.pathWait ? 'walking' : 'fail';
      if (this.path.length === 0) return 'arrived';
    }
    return this.follow(g, run, moveAnim);
  }
  stop() { this.path = null; this.dest = -1; }

  // ---------- ciclo ----------
  update(g) {
    if (this.dead) { this.animT += TICK_MS; this.deadT++; return; }
    this._w = g.world.w; this._gref = g;
    this.animT += TICK_MS;
    if (this.lock > 0) { this.lock -= TICK_MS; if (this.lock < 0) this.lock = 0; }
    if (this.atkCd > 0) this.atkCd--;
    this.moving = false;
    if (this.pendingHit && --this.pendingHit.t <= 0) this._resolveHit(g);
    this.needs(g);
    if (this.dead) return;
    if (this.isPerson) this.personAI(g); else this.animalAI(g);
    if (!this.isPerson) { if (this.moving) { this.animT2 = (this.animT2 || 0) + 1; this.frame = ((this.animT2 / 5) | 0) % 2; } else this.frame = 0; }
  }

  needs(g) {
    const sleeping = this.job && this.job.type === 'sleep' && this.job.stage === 1;
    if (this.race !== 'zombie' && this.species !== 'dragon') {
      this.food -= (this.has('glutao') ? 0.07 : 0.055) * (this.isPerson ? 1 : 0.6) * (g.harshWinter && this.isPerson ? 1.35 : 1);
      if (!sleeping) this.rest -= 0.05;
      if (this.food <= 0) { this.food = 0; this.damage(g, 0.015, null, 'fome'); }
      if (this.rest < 0) this.rest = 0;
    }
    if (this.disease > 0 && (this.chosen || hasDon(this, 'imune'))) this.disease = 0;
    if (this.poison > 0) { this.poison--; if (g.tick % 6 === 0) { this.damage(g, 0.35, null, 'veneno'); if (g.tick % 30 === 0) g.fx.add({ x: this.x + rng.range(-4, 4), y: this.y - 20, vx: 0, vy: -0.4, g: 0, life: 24, max: 24, c: '#8ae05a', s: 1.5, glow: true }); } }
    if (this.disease > 0) {
      this.disease--; this.damage(g, 0.012, null, 'doença');
      if (this.disease % 60 === 0) { // contágio
        for (const o of g.queryUnits(this.x, this.y, TILE * 1.5)) if (o !== this && o.isPerson && !o.disease && o.race !== 'zombie' && rng.chance(0.25)) o.disease = 1200;
      }
    }
    if (this.blessed > 0) this.blessed--;
    if (this.mage) manaTick(g, this, this.job && this.job.type === 'study' && this.job.stage === 2);
    if (this.burn > 0) { this.burn--; if (g.tick % 8 === 0) { this.damage(g, 0.9, null, 'fogo'); g.fx.ember(this.x + rng.range(-5, 5), this.y - rng.range(6, 24)); } }
    if (this.chosen && g.tick % 7 === 0) g.fx.add({ x: this.x + rng.range(-7, 7), y: this.y - rng.range(0, 30), vx: 0, vy: -rng.range(0.2, 0.6), g: 0, life: 36, max: 36, c: rng.pick(['#ffe14a', '#fff6c0']), s: 1.3, glow: true });
    if (this.race === 'zombie' && g.tick % 10 === 0) this.damage(g, 0.12, null, 'decomposição');
    if (this.hp < this.maxHp && this.food > 20 && g.tick - this.lastAttackT > 200) this.hp = Math.min(this.maxHp, this.hp + (sleeping ? 0.05 : 0.012) * (this.chosen ? 6 : 1) * (hasDon(this, 'regen') ? 3 : 1));
    // fogo no tile
    const i = this.tileIndex(g.world);
    if (g.world.fire[i] && !this.fly) { this.damage(g, 0.6, null, 'fogo'); if (this.isPerson && this.job?.type !== 'flee') this.startFlee(g, this.x, this.y); }
    if (g.world.tiles[i] === T.LAVA && !this.fly) this.damage(g, 3, null, 'lava');
  }

  // ================= IA de pessoas =================
  personAI(g) {
    // em pânico / combate
    if ((g.tick + this.id) % 10 === 0) this.scanThreats(g);
    if (this.mage && (g.tick + this.id) % 15 === 0) supportCast(g, this);
    // necessidades urgentes interrompem o trabalho
    if ((g.tick + this.id) % 20 === 0 && this.race !== 'zombie' && this.job?.type !== 'leave') {
      const jt = this.job?.type;
      if (this.food < 30 && this.carry && this.carry.res === 'food') { const eat = Math.min(this.carry.amt, 2); this.carry.amt -= eat; this.food = Math.min(100, this.food + eat * 30); if (this.carry.amt <= 0) this.carry = null; g.fx.bubble(this, 'food'); }
      else if (this.food < 30 && jt !== 'eat' && jt !== 'fight' && (jt !== 'flee' || this.food < 12) && jt !== 'forage' && jt !== 'hunt') { this.job = null; this.setJob({ type: 'eat' }, 'Com fome, indo comer'); }
      else if (this.rest < 8 && jt !== 'sleep' && jt !== 'fight' && jt !== 'flee' && jt !== 'eat') { this.job = null; this.setJob({ type: 'sleep' }, 'Exausto(a), indo dormir'); }
    }
    if (!this.job) {
      if ((g.tick + this.id) % 6 === 0) this.think(g);
      else if (!this.lock) this.setAnim(this.anim === 'cidle' ? 'cidle' : 'idle');
      return;
    }
    const fn = JOBS[this.job.type];
    if (!fn) { this.job = null; return; }
    const done = fn(this, g, this.job);
    if (done) { this.job = null; this.inside = false; this.stop(); if (this.anim !== 'sleep' && !this.lock) this.setAnim('idle'); }
  }

  setJob(job, status) {
    this.job = job; job.t = 0; job.stage = job.stage || 0; this.status = status || this.status; this.stop(); this.inside = false;
    const g = this._gref;
    if (job.type === 'fight' && this.isPerson && g && g.colonyKid && this.kingdom === g.colonyKid) g.emit('combat', this);
  }

  scanThreats(g) {
    if (this.job && (this.job.type === 'flee' || this.job.type === 'fight')) return;
    const traveling = this.job && this.job.type === 'leave';
    const near = g.queryUnits(this.x, this.y, SIGHT);
    let best = null, bd = Infinity;
    for (const o of near) {
      if (o.dead || o === this || o.inside) continue;
      if (!g.isHostile(this, o)) continue;
      const d = (o.x - this.x) ** 2 + (o.y - this.y) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    if (!best) return;
    if (traveling && best.job?.target !== this.id && g.tick - this.lastAttackT > 60) return; // viajantes não se distraem
    if (this.food < 15 && this.job?.type === 'eat' && bd > (2 * TILE) ** 2) return; // fome vem primeiro
    // decide lutar ou fugir
    const fighter = this.role === 'soldier' || this.role === 'king' || this.race === 'orc' || this.race === 'zombie' || this.race === 'bandit' || this.has('corajoso') || this.has('agressivo');
    const brave = !this.has('covarde') && !this.isChild && this.hp > this.maxHp * (this.has('corajoso') ? 0.1 : 0.4);
    const big = best.species === 'dragon' || best.species === 'bear';
    if (brave && (fighter || (best.target === this.id) || (g.tick - this.lastAttackT < 100) || (!big && rng.chance(0.5)))) {
      this.setJob({ type: 'fight', target: best.id }, `Lutando contra ${best.fullName}`);
    } else {
      this.startFlee(g, best.x, best.y);
    }
  }
  startFlee(g, fx, fy) {
    if (this.race === 'zombie') return;
    this.setJob({ type: 'flee', fx, fy }, 'Fugindo!');
  }

  think(g) {
    const w = g.world;
    const k = g.kingdoms.get(this.kingdom);
    if (this.groupId) {
      const gr = g.ws && g.ws.groups.find(x => x.id === this.groupId);
      if (gr) {
        if (this.raider && gr.state === 'assault' && this.race !== 'zombie') {
          const t = g.nearestColonist(this, 30 * TILE);
          if (t) return this.setJob({ type: 'fight', target: t.id, persist: true }, `Atacando ${t.name}`);
          const b = g.colonyBuilding(this);
          if (b) return this.setJob({ type: 'raze', b: b.id }, `Atacando ${b.def.name}`);
        }
        if (gr.leaving || gr.state === 'leave' || gr.state === 'retreat' || gr.kind === 'out') return this.setJob({ type: 'leave', angle: gr.angle, run: gr.state === 'retreat' }, gr.kind === 'out' ? 'Partindo em viagem' : 'Partindo');
        if (this.race !== 'zombie') return this.setJob({ type: 'wander', near: false }, this.status);
      } else this.groupId = null;
    }
    if (this.race === 'zombie') return this.setJob({ type: 'hunt_people' }, 'Procurando vítimas');
    if (this.faction === 'bandit') return this.setJob({ type: 'raid' }, 'Saqueando');
    // colapso mental
    if (this.breakT > 0) { this.breakT--; return this.setJob({ type: 'wander', far: true }, this.breakType === 'tristeza' ? 'Vagando em tristeza' : 'Em crise'); }
    if (this.food < 45) return this.setJob({ type: 'eat' }, 'Indo comer');
    if (this.rest < 15 || (g.isNight && this.rest < 65 && !(this.role === 'soldier' && k?.atWar() && this.rest > 30))) return this.setJob({ type: 'sleep' }, 'Indo dormir');
    if (this.carry) return this.setJob({ type: 'haul' }, 'Carregando recursos');
    if (this.gearTask && k) { const it = k.armory.find(x => x.id === this.gearTask); if (!it) this.gearTask = 0; else return this.setJob({ type: 'fetch_gear', item: it.id }, `Indo buscar ${it.name}`); }
    if (!k) { // sem reino
      if (rng.chance(0.5)) return this.setJob({ type: 'forage' }, 'Coletando frutas');
      return this.setJob({ type: 'wander' }, 'Vagando');
    }
    if (this.isChild) {
      if (rng.chance(0.3)) { const o = this.findChat(g); if (o) return this.startChat(g, o); }
      return this.setJob({ type: 'wander', near: true, play: true }, 'Brincando');
    }
    // soldados: guerra e patrulha
    if (this.role === 'soldier' || this.role === 'king') {
      const war = k.armyOrder(g, this);
      if (war) return this.setJob(war, war.status);
    }
    // incêndio no território
    const fire = k.fireNear(g, this);
    if (fire >= 0 && rng.chance(0.7)) return this.setJob({ type: 'extinguish', tile: fire }, 'Apagando incêndio');
    // lazer se o humor estiver baixo
    const mood = this.mood;
    if (mood < 40 && rng.chance(0.35)) {
      const fun = k.funBuilding(g, this);
      if (fun) return this.setJob({ type: 'leisure', b: fun.id }, fun.type === 'temple' ? 'Rezando no templo' : 'Bebendo na taverna');
    }
    if (rng.chance(0.12)) { const o = this.findChat(g); if (o) return this.startChat(g, o); }
    if (this.role === 'soldier' || this.role === 'king') {
      if (rng.chance(0.35)) return this.setJob({ type: 'train' }, 'Treinando');
      if (rng.chance(0.5)) return this.setJob({ type: 'patrol' }, 'Patrulhando');
    }
    const job = k.pickWork(g, this);
    if (job) return this.setJob(job, job.status);
    this.setJob({ type: 'wander', near: true }, 'Descansando');
  }

  findChat(g) {
    const near = g.queryUnits(this.x, this.y, 4 * TILE);
    const opts = near.filter(o => o !== this && o.isPerson && !o.dead && !o.inside && o.kingdom === this.kingdom && o.kingdom >= 0 && (!o.job || o.job.type === 'wander'));
    return opts.length ? rng.pick(opts) : null;
  }
  startChat(g, o) {
    this.setJob({ type: 'chat', other: o.id, dur: 50 + rng.int(0, 30) }, `Conversando com ${o.name}`);
    o.setJob({ type: 'chat', other: this.id, dur: this.job.dur, passive: true }, `Conversando com ${this.name}`);
  }

  // ---------- combate ----------
  canReach(o) { const r = (this.species === 'dragon' || o.species === 'dragon') ? 40 : (this.isPerson && o.isPerson ? 18 : 22); return (o.x - this.x) ** 2 + (o.y - this.y) ** 2 <= r * r; }
  attack(g, o) {
    if (this.atkCd > 0 || this.lock > 0) return;
    this.faceTo(o.x, o.y);
    let anim = 'slash';
    if (this.isPerson) {
      const opts = ['slash', 'slash2', 'thrust'];
      if (this.gear?.shield) opts.push('bash');
      anim = rng.pick(opts);
      this.setAnim(anim, animDuration(anim));
    }
    this.atkCd = this.isPerson ? 18 : this.species === 'dragon' ? 25 : 22;
    this.pendingHit = { t: this.isPerson ? 5 : 3, target: o.id, anim };
    g.emit('swing', { u: this, anim });
    if (this.isPerson) g.sound('whoosh', this.x, this.y);
  }
  _wear(g, slot, amt) {
    const it = this.equip?.[slot];
    if (!it || !wearItem(it, amt)) return;
    unequip(this, slot);
    itemHist(it, g.dateShort(), `Quebrou em combate nas mãos de ${this.fullName}`);
    g.fx.dmgText(this.x, this.y - 46, 'QUEBROU!', '#ff9a5a'); g.sound('clash', this.x, this.y);
    const k = g.kingdoms.get(this.kingdom);
    if (k && k.armory && this.faction !== 'bandit') { it.reserved = 0; k.armory.push(it); if (k.id === g.colonyKid) g.log(`${it.name} de ${this.fullName} quebrou! Precisa de reparo na ferraria.`, 'info', { x: this.x, y: this.y }, this.id); }
  }
  _fame(g, it, ep) {
    if (!ep || !it) return;
    g.fx.floatText(this.x, this.y - 50, ep.toUpperCase(), '#ffd23f');
    if (this.kingdom === g.colonyKid) g.log(`${it.slot === 'weapon' ? 'A arma' : 'O equipamento'} de ${this.fullName} ganhou fama: ${it.name}`, 'good', { x: this.x, y: this.y }, this.id);
  }
  _resolveHit(g) {
    const o = g.unitById(this.pendingHit.target);
    this.pendingAnimName = this.pendingHit.anim;
    this.pendingHit = null;
    if (!o || o.dead || this.dead) return;
    if (!this.canReach(o)) return;
    let dmg;
    if (this.isPerson) {
      const st = stats(this);
      dmg = (3.5 + st.atk * 0.9) * gStat(this, 'str') * (1 + this.skills.combate / 15) * (1 + (this.level || 1) * 0.03);
      if (this.has('agressivo')) dmg *= 1.15;
      if (this.isChild) dmg *= 0.3;
      if (this.blessed > 0) dmg *= 1.3;
      if (this.chosen) dmg *= 2.4 + (this.ascension || 0) * 0.4;
      if (hasDon(this, 'furia') && this.hp < this.maxHp * 0.5) dmg *= 1.25;
    } else dmg = ANIMAL_STATS[this.species].dmg * (this.dmgMul || 1);
    dmg *= 0.75 + rng.next() * 0.5;
    // crítico
    let crit = false, blocked = false, evaded = false;
    if (this.isPerson && rng.chance(0.07 + (this.skills.combate || 0) * 0.006 + (this.has('agressivo') ? 0.05 : 0) + (this.chosen ? 0.15 : 0))) { crit = true; dmg *= 1.8; }
    // defesa
    if (o.isPerson && !o.lock) {
      const block = o.equip?.shield ? 0.18 + o.equip.shield.def * 0.012 : o.gear?.shield ? 0.2 : 0;
      const evade = 0.04 + o.skills.combate * 0.008 + (hasDon(o, 'reflexos') ? 0.06 : 0);
      if (!crit && rng.chance(block)) { o.setAnim('parry', 300); o.faceTo(this.x, this.y); blocked = true; dmg *= 0.15; }
      else if (rng.chance(evade)) { o.setAnim('evade', 320); dmg = 0; evaded = true; }
    }
    if (o.isPerson) { const od = stats(o); dmg /= 1 + od.def * 0.05 + (o.level || 1) * 0.01; }
    if (o.chosen) dmg *= 0.4 / (1 + (o.ascension || 0) * 0.15);
    if (o.nemesis && !this.chosen) dmg *= 0.6;
    if (hasDon(o, 'pedra')) dmg *= 0.85;
    if (dmg > 0 && !evaded && !blocked && hasDon(this, 'veneno') && o.race !== 'zombie' && !o.boss) { o.poison = 240; o.poisonBy = this.id; }
    // efeitos
    const dx = o.x - this.x, dy = o.y - this.y, dd = Math.hypot(dx, dy) || 1;
    g.fx.slash(this.x, this.y - 16, Math.atan2(dy, dx), crit, this.pendingAnimName || 'slash');
    if (blocked) { g.fx.clang(o.x - dx / dd * 6, o.y - 16); g.fx.dmgText(o.x, o.y - 34, 'BLOQUEIO', '#9fd0ff'); g.sound('clash', o.x, o.y); }
    else if (evaded) { g.fx.dust(o.x, o.y); g.fx.dmgText(o.x, o.y - 34, 'ESQUIVA', '#d8d0c0'); g.sound('whoosh', o.x, o.y); }
    else if (dmg > 0) {
      g.fx.impact(o.x, o.y - 15, dx / dd, dy / dd, crit, o.race === 'zombie' ? '#4a6a3a' : o.species === 'dragon' ? '#5a1010' : '#b01818');
      g.fx.dmgNum(o.x, o.y - 32, dmg, crit);
      o.kb = { x: dx / dd * (crit ? 9 : 5), y: dy / dd * (crit ? 9 : 5), t: g.tick }; o.hitAt = g.tick;
      g.sound(crit ? 'crit' : o.equip?.armor && o.equip.armor.base !== 'gibao' ? 'clash' : 'hit', o.x, o.y);
    }
    // desgaste: a arma de quem bate, o escudo ou a armadura de quem apanha
    if (this.isPerson && !evaded) this._wear(g, 'weapon', crit ? 0.5 : 0.3);
    if (o.isPerson && !evaded) {
      if (blocked) { o._wear(g, 'shield', 0.9); o._fame(g, o.equip?.shield, recordGuard(o.equip?.shield, g.dateShort())); }
      else if (dmg > 0) for (const sl of ['armor', 'helmet']) { const it = o.equip?.[sl]; if (!it) continue; o._wear(g, sl, dmg * (sl === 'armor' ? 0.07 : 0.04)); o._fame(g, o.equip?.[sl], recordGuard(o.equip?.[sl], g.dateShort())); }
    }
    if (dmg > 0 && this.isPerson) dmg *= enchantOnHit(g, this, o, dmg);
    if (dmg > 0) o.damage(g, dmg, this, 'combate');
    g.emit('hit', { a: this, o, dmg, crit, blocked, evaded, killed: o.dead });
    if (this.isPerson) this.gainXp('combate', 0.04);
  }
  damage(g, amt, by, cause) {
    if (this.dead) return;
    if (this.chosen && !by && cause !== 'divino') amt *= 0.2; // fome, fogo, doença quase não o afetam
    if (this.nemesis && this.fleeing) amt = 0;
    this.hp -= amt;
    if (this.nemesis && this.hp <= 0 && nemesisHit(g, this, by)) return;
    // proteção divina: o Escolhido escapa da morte (recarrega a cada 2 dias)
    if (this.hp <= 0 && this.chosen && cause !== 'divino' && g.tick - (this.wardT ?? -1e9) > DAY_TICKS * 2) {
      this.wardT = g.tick; this.hp = this.maxHp * 0.6;
      g.fx.chosenBurst(this);
      g.fx.floatText(this.x, this.y - 46, 'PROTEÇÃO DIVINA', '#ffe14a');
      g.log(`Uma luz divina salvou ${this.fullName}, o(a) Escolhido(a), da morte!`, 'good', { x: this.x, y: this.y }, this.id);
      if (by && !by.dead) { const a = Math.atan2(by.y - this.y, by.x - this.x); by.kx = (by.kx || 0) + Math.cos(a) * 14; by.ky = (by.ky || 0) + Math.sin(a) * 14; by.damage(g, 15, this, 'divino'); }
    }
    if (by) {
      this.lastAttacker = by.id; this.lastAttackT = g.tick;
      if (amt >= 1) { if (cause !== 'combate') g.fx.blood(this.x, this.y - 12, this.race === 'zombie' ? '#4a6a3a' : '#a01818'); if (this.isPerson && !this.lock) this.setAnim('hit', 260); }
      // revide
      if (!this.job || (this.job.type !== 'fight' && this.job.type !== 'flee')) {
        if (this.isPerson && !this.chosen && (this.isChild || this.has('covarde'))) this.startFlee(g, by.x, by.y);
        else if (this.isPerson || !PREY.has(this.species) || this.species === 'boar') this.setJob({ type: 'fight', target: by.id, brawl: this.isPerson && by.isPerson && by.kingdom === this.kingdom && this.kingdom >= 0 }, `Lutando contra ${by.fullName}`);
        else this.startFlee(g, by.x, by.y);
      }
      if (this.isPerson && by.isPerson && by.kingdom === this.kingdom && this.kingdom >= 0) this.changeOpinion(by.id, -10);
    }
    if (this.hp <= 0) this.die(g, cause, by);
  }
  die(g, cause, killer) {
    if (this.dead) return;
    this.dead = true; this.hp = 0; this.job = null; this.path = null; this.inside = false;
    this.deathCause = cause;
    if (this.isPerson) { this.setAnim('dead'); } else this.frame = 0;
    if (killer && killer.isPerson && killer.equip?.weapon) killer._fame(g, killer.equip.weapon, recordKill(killer.equip.weapon, this, killer, g.dateShort()));
    if (killer) { killer.kills++; if (killer.isPerson) { killer.gainXp('combate', 0.3); addXp(killer, 20 + (this.level || 1) * 6 + (this.species === 'dragon' ? 800 : 0), g); } }
    g.onDeath(this, cause, killer);
    g.emit('kill', { u: this, killer, cause });
  }

  // ================= IA de animais =================
  bossAI(g) {
    if (this.job && this.job.type === 'fight' && g.unitById(this.job.target) && !g.unitById(this.job.target).dead) return;
    const t = g.nearestColonist(this, TILE * 30) || g.units.find(o => !o.dead && o.isPerson && o.kingdom === g.colonyKid && !o.inside);
    if (t) { this.setJob({ type: 'fight', target: t.id }, `Atacando ${t.name}`); return; }
    if (!this.job) this.setJob({ type: 'wander', far: true }, 'Rondando');
  }
  animalAI(g) {
    const sp = this.species;
    if (this.boss && sp !== 'dragon') return this.bossAI(g);
    if (this.leader) {
      const lead = g.unitById(this.leader);
      if (!lead || lead.dead) { if (!this.job || this.job.type !== 'leave') this.setJob({ type: 'leave', angle: rng.next() * 6.28 }, 'Partindo'); }
      else if (Math.hypot(lead.x - this.x, lead.y - this.y) > TILE * 1.5) { if ((g.tick + this.id) % 15 === 0 || !this.path) this.setPath(g, lead.tileIndex(g.world), true); this.status = 'Seguindo o mercador'; }
      else { this.stop(); }
      if (this.job && this.job.type === 'leave') { if (JOBS.leave(this, g, this.job)) this.job = null; return; }
      if (this.path) this.follow(g, false);
      return;
    }
    if (sp === 'dragon') return this.dragonAI(g);
    if ((g.tick + this.id) % 12 === 0 && (!this.job || this.job.type === 'wander' || this.job.type === 'graze')) {
      const near = g.queryUnits(this.x, this.y, SIGHT);
      if (PREY.has(sp)) {
        const threat = near.find(o => !o.dead && !o.inside && (o.isPerson || PREDATORS.has(o.species)) && (o.x - this.x) ** 2 + (o.y - this.y) ** 2 < (sp === 'boar' ? 3 : 5) ** 2 * 256);
        if (threat && sp !== 'boar') { this.setJob({ type: 'flee', fx: threat.x, fy: threat.y }, 'Fugindo'); }
      } else if (PREDATORS.has(sp) && (this.food < 45 || (g.isNight && sp === 'wolf' && this.food < 70))) {
        let prey = null, bd = Infinity;
        for (const o of near) {
          if (o.dead || o.inside || o === this) continue;
          if (!(PREY.has(o.species) || (o.isPerson && !o.raider && ((sp === 'wolf' && (g.isNight || this.food < 20)) || this.food < 12)))) continue;
          const d = (o.x - this.x) ** 2 + (o.y - this.y) ** 2;
          if (d < bd) { bd = d; prey = o; }
        }
        if (prey) this.setJob({ type: 'fight', target: prey.id, hunt: true }, 'Caçando');
      }
    }
    if (!this.job) {
      if (this.food < 50 && !PREDATORS.has(this.species)) this.setJob({ type: 'graze' }, 'Pastando');
      else this.setJob({ type: 'wander', animal: true }, 'Vagando');
    }
    const fn = JOBS[this.job.type];
    if (fn && fn(this, g, this.job)) { this.job = null; this.stop(); }
  }
  dragonAI(g) {
    if (this.fireCd > 0) this.fireCd--;
    if (!this.job) {
      // escolhe uma cidade ou um ponto aleatório
      const towns = [];
      for (const k of g.kingdoms.values()) for (const t of k.towns) towns.push(t);
      if (towns.length && rng.chance(0.6)) { const t = rng.pick(towns); this.job = { type: 'fly', x: t.x * TILE + rng.int(-120, 120), y: t.y * TILE + rng.int(-120, 120), t: 0, burn: true }; }
      else this.job = { type: 'fly', x: rng.int(2, g.world.w - 2) * TILE, y: rng.int(2, g.world.h - 2) * TILE, t: 0 };
      this.status = 'Sobrevoando';
    }
    const j = this.job;
    j.t++;
    if (j.type === 'fight') { if (JOBS.fight(this, g, j)) this.job = null; this.moving = true; return; }
    const dx = j.x - this.x, dy = j.y - this.y, d = Math.hypot(dx, dy);
    const sp = ANIMAL_STATS.dragon.speed;
    if (d > sp) { this.x += dx / d * sp; this.y += dy / d * sp; this.flip = dx < 0; }
    this.moving = true;
    if (j.burn && d < 90 && this.fireCd <= 0) {
      this.fireCd = 30;
      const tx = (this.x / TILE | 0) + rng.int(-3, 3), ty = (this.y / TILE | 0) + rng.int(0, 4);
      if (g.world.inb(tx, ty)) { g.fx.breath(this.x + (this.flip ? -28 : 28), this.y - 40, tx * TILE + HT, ty * TILE + HT); g.ignite(tx, ty, 200); }
    }
    if (d <= sp || j.t > 1500) this.job = null;
    if ((g.tick + this.id) % 20 === 0) {
      const near = g.queryUnits(this.x, this.y, 50);
      const victim = near.find(o => !o.dead && o !== this && !o.inside && rng.chance(0.3));
      if (victim) this.job = { type: 'fight', target: victim.id, t: 0 };
    }
  }
}

// ---------- aparência ----------
export function makeLook(race, sex) {
  const look = { body: 0, skin: null, outfit: null, outfitV: 1, hair: null, hairV: 0, hat: null, hatV: 1 };
  if (race === 'human' || race === 'bandit') {
    look.body = rng.int(0, 10);
    look.outfit = rng.chance(0.6) ? 'pfpn' : 'fstr'; look.outfitV = rng.int(1, 5);
    look.hair = sex === 'f' ? (rng.chance(0.7) ? 'dap1' : 'bob1') : (rng.chance(0.6) ? 'bob1' : rng.chance(0.3) ? 'dap1' : null);
    look.hairV = rng.pick([0, 1, 2, 3, 4, 5, 10, 11, 13]);
    if (rng.chance(0.12)) { look.hat = 'pfht'; look.hatV = rng.int(1, 5); }
    if (race === 'bandit') { look.hat = 'pfht'; look.hatV = 1; look.outfit = 'fstr'; look.outfitV = 5; }
  } else if (race === 'elf') {
    look.body = rng.pick([0, 1, 2, 8]);
    look.outfit = 'fstr'; look.outfitV = rng.int(1, 4);
    look.hair = rng.chance(0.75) ? 'dap1' : 'bob1';
    look.hairV = rng.pick([1, 2, 3, 6, 7, 8, 9, 12]);
    if (rng.chance(0.15)) { look.hat = 'pnty'; look.hatV = rng.int(1, 5); }
  } else if (race === 'orc') {
    look.skin = 'orc';
    look.outfit = rng.chance(0.5) ? 'pfpn' : 'fstr'; look.outfitV = rng.pick([2, 4, 5]);
    look.hair = rng.chance(0.5) ? 'bob1' : null; look.hairV = rng.pick([0, 11, 13]);
  } else if (race === 'dwarf') {
    look.body = rng.int(0, 4);
    look.outfit = rng.chance(0.6) ? 'pfpn' : 'fstr'; look.outfitV = rng.int(1, 5);
    look.hair = rng.chance(0.6) ? 'bob1' : 'dap1'; look.hairV = rng.pick([0, 5, 10, 11, 1, 3]);
  } else if (race === 'lizard') {
    look.outfit = rng.chance(0.5) ? 'fstr' : 'pfpn'; look.outfitV = rng.int(1, 5);
    look.hair = null;
  } else if (race === 'zombie') {
    look.skin = 'zombie';
    look.outfit = 'pfpn'; look.outfitV = rng.int(1, 5);
    look.hair = rng.chance(0.5) ? 'dap1' : null; look.hairV = 10;
  }
  return look;
}

// ================= Jobs =================
function randomNear(g, u, r, region = true) {
  const w = g.world;
  for (let k = 0; k < 12; k++) {
    const x = u.tx() + rng.int(-r, r), y = u.ty() + rng.int(-r, r);
    if (!w.inb(x, y)) continue;
    const i = w.idx(x, y);
    if (w.passable(i) && w.tiles[i] !== T.WATER && (!region || w.region[i] === w.region[u.tileIndex(w)])) return i;
  }
  return -1;
}

export const JOBS = {
  forge(u, g, j) { // ferreiro trabalhando na bigorna, peça por peça
    const b = g.buildings.get(j.b), k = g.kingdoms.get(u.kingdom);
    if (!b || !b.done || !k) { u.tool = null; return true; }
    if (j.stage === 0) {
      j.spot = b.workSpot(g, u); if (j.spot < 0) return true; j.stage = 1;
      const n = Math.max(1, (j.plan.parts || []).length);
      j.need = 260 / (1 + (u.skills.forja || 0) / 10) / n * 1.3 / (hasDon(u, 'forja') ? 1.3 : 1); j.work = 0; j.part = 0;
    }
    if (j.stage === 1) { const r = u.walkTo(g, j.spot, false, true); if (r === 'fail') return true; if (r !== 'arrived') return false; j.stage = 2; }
    u.faceTo((b.x + 0.6) * TILE, (b.y + b.h) * TILE);
    u.tool = { weapon: 'mc01', wv: 3 };
    const parts = j.plan.parts || [];
    const cur = parts[j.part];
    if (cur) { const I = partInfo(j.plan.base, cur); u.status = `Forjando: ${I ? I.def.name.toLowerCase() : 'peça'} ${I ? '(' + partLabel(j.plan.base, cur).toLowerCase() + ')' : ''}`; }
    else u.status = 'Montando a peça';
    if (u.lock <= 0) { u.setAnim('chop', animDuration('chop')); g.fx.spark(u.x + (u.dir === 3 ? -12 : 12), u.y - 10); g.sound('hammer', u.x, u.y); }
    j.work += u.workMul();
    if (j.work >= j.need) {
      j.work = 0; j.part++;
      if (cur) g.fx.bubble(u, 'hammer');
      if (j.part <= parts.length) return false;
      u.tool = null;
      const plan = j.plan;
      // confere se os materiais ainda existem antes de montar
      for (const [r, v] of Object.entries(plan.cost)) if ((k.stock[r] || 0) < v) return true;
      k.forgeItem(g, u, plan);
      return true;
    }
    return ++j.t > 2400;
  },
  study(u, g, j) { // estudo na Torre Arcana
    const b = g.buildings.get(j.b), k = g.kingdoms.get(u.kingdom);
    if (!b || !b.done || !k) return true;
    if (j.stage === 0) { j.spot = b.workSpot(g, u); if (j.spot < 0) return true; j.stage = 1; j.t = 0; }
    if (j.stage === 1) { const r = u.walkTo(g, j.spot, false, true); if (r === 'fail') return true; if (r !== 'arrived') return false; j.stage = 2; }
    u.faceTo((b.x + 1) * TILE, (b.y + b.h) * TILE);
    if (u.lock <= 0 && rng.chance(0.03)) u.setAnim('cast', 520);
    if (g.tick % 9 === 0) { const col = u.mage ? SCHOOLS[u.mage.school].color : '#b49aff'; g.fx.add({ x: u.x + rng.range(-8, 8), y: u.y - rng.range(10, 30), vx: 0, vy: -0.5, g: 0, life: 30, max: 30, c: col, s: 1.4, glow: true }); }
    if (++j.t < 260) return false;
    const crystal = (k.stock.arcane || 0) >= 0.5;
    if (crystal) k.stock.arcane -= 0.5;
    u.gainXp('magia', (crystal ? 1 : 0.4) / (1 + (u.skills.magia || 0) / 14));
    u.addThought('estudo', 'Estudou os mistérios arcanos', 4, 1, g);
    if (!u.mage && (u.skills.magia || 0) >= 3) becomeMage(g, u);
    return true;
  },
  enchant(u, g, j) { // mago encantando uma peça
    const b = g.buildings.get(j.b), k = g.kingdoms.get(u.kingdom);
    if (!b || !b.done || !k || !u.mage) return true;
    if (j.stage === 0) { j.spot = b.workSpot(g, u); if (j.spot < 0) return true; j.stage = 1; j.t = 0; }
    if (j.stage === 1) { const r = u.walkTo(g, j.spot, false, true); if (r === 'fail') return true; if (r !== 'arrived') return false; j.stage = 2; }
    if (u.lock <= 0) u.setAnim('cast', 520);
    if (g.tick % 5 === 0) { const S = SCHOOLS[u.mage.school]; g.fx.add({ x: u.x + rng.range(-12, 12), y: u.y - rng.range(4, 34), vx: 0, vy: -0.7, g: 0, life: 26, max: 26, c: rng.pick([S.color, S.glow]), s: 1.6, glow: true }); }
    if (++j.t < 320) return false;
    const owner = g.unitById(j.owner);
    const it = owner && Object.values(owner.equip || {}).find(x => x.id === j.item);
    if (!it || it.ench || (k.stock.arcane || 0) < 2 || u.mage.mana < 40) return true;
    k.stock.arcane -= 2; u.mage.mana -= 40;
    applyEnchant(g, u, it, owner);
    u.gainXp('magia', 0.2);
    return true;
  },
  repair(u, g, j) { // ferreiro consertando uma peça gasta ou quebrada
    const b = g.buildings.get(j.b), k = g.kingdoms.get(u.kingdom);
    if (!b || !b.done || !k) { u.tool = null; return true; }
    if (j.stage === 0) { j.spot = b.workSpot(g, u); if (j.spot < 0) return true; j.stage = 1; j.need = 140 / (1 + (u.skills.forja || 0) / 10); j.work = 0; }
    if (j.stage === 1) { const r = u.walkTo(g, j.spot, false, true); if (r === 'fail') return true; if (r !== 'arrived') return false; j.stage = 2; }
    u.faceTo((b.x + 0.6) * TILE, (b.y + b.h) * TILE);
    u.tool = { weapon: 'mc01', wv: 3 };
    if (u.lock <= 0) { u.setAnim('chop', animDuration('chop')); g.fx.spark(u.x + (u.dir === 3 ? -12 : 12), u.y - 10); g.sound('hammer', u.x, u.y); }
    j.work += u.workMul();
    if (j.work < j.need) return ++j.t > 2000;
    u.tool = null;
    const owner = j.owner ? g.unitById(j.owner) : null;
    const it = owner ? Object.values(owner.equip || {}).find(x => x.id === j.item) : k.armory.find(x => x.id === j.item);
    if (!it) return true;
    for (const [r, v] of Object.entries(j.cost)) if ((k.stock[r] || 0) < v) return true;
    for (const [r, v] of Object.entries(j.cost)) k.stock[r] -= v;
    const was = it.broken;
    it.broken = false; it.dur = Math.min(100, 70 + (u.skills.forja || 0) * 2.5);
    itemHist(it, g.dateShort(), `${was ? 'Restauração' : 'Reparo'} feito por ${u.fullName}`.replace('Restauração feito', 'Restauração feita'));
    if (owner) refreshMaxHp(owner);
    u.gainXp('forja', 0.15); g.fx.bubble(u, 'hammer');
    if (was && k.id === g.colonyKid) g.log(`${u.fullName} restaurou ${it.name}`, 'build', { x: u.x, y: u.y }, u.id);
    return true;
  },
  fetch_gear(u, g, j) { // vai até a ferraria/armazém e equipa o item
    const k = g.kingdoms.get(u.kingdom);
    const it = k && k.armory.find(x => x.id === j.item);
    if (!it) { u.gearTask = 0; return true; }
    if (j.stage === 0) {
      const b = k.findBuilding('smithy') || k.nearestStore(g, u);
      if (!b) { j.stage = 2; } else { j.dest = b.door; j.stage = 1; }
    }
    if (j.stage === 1) { const r = u.walkTo(g, j.dest); if (r === 'walking') return false; j.stage = 2; }
    k.armory = k.armory.filter(x => x !== it);
    it.reserved = 0;
    const old = equipItem(u, it);
    if (old) { old.reserved = 0; if (k.armory.length < 12) k.armory.push(old); }
    u.gearTask = 0;
    u.note(g, `Equipou ${it.name}`);
    u.addThought('equip', `Recebeu ${it.name}`, it.rarity >= 2 ? 10 : 4, 1.5, g);
    g.fx.bubble(u, 'star');
    if (it.rarity >= 3) g.log(`${u.fullName} empunha agora ${it.name}`, 'good', { x: u.x, y: u.y }, u.id);
    return true;
  },

  leave(u, g, j) { // sai do mapa pela borda na direção indicada
    if (j.dest === undefined) { j.dest = g.edgeTile(j.angle ?? 0); if (j.dest < 0) j.dest = -2; }
    let r = j.dest >= 0 ? u.walkTo(g, j.dest, !!j.run) : 'arrived';
    const tx = u.tx(), ty = u.ty();
    if (tx <= 1 || ty <= 1 || tx >= g.world.w - 2 || ty >= g.world.h - 2) r = 'arrived';
    if (r === 'fail') { j.fails = (j.fails || 0) + 1; j.dest = g.edgeTile((j.angle ?? 0) + j.fails * 0.8); if (j.fails > 4) r = 'arrived'; else return false; }
    if (r === 'arrived' || ++j.t > 4000) {
      u.left = true;
      if (g.ws) g.ws.onUnitLeft(g, u);
      u.dead = true; u.deadT = 1e6; u.butchered = true; u.job = null;
    }
    return false;
  },

  raze(u, g, j) { // invasores atacando construções da colônia
    const b = g.buildings.get(j.b);
    if (!b || b.destroyed) return true;
    if (j.stage === 0) { j.spot = b.workSpot(g, u); if (j.spot < 0) return true; j.stage = 1; }
    if (j.stage === 1) {
      const r = u.walkTo(g, j.spot, true, true);
      if (r === 'fail') return true;
      if (r !== 'arrived') return false;
      j.stage = 2;
    }
    u.faceTo((b.x + b.w / 2) * TILE, (b.y + b.h / 2) * TILE);
    if (u.lock <= 0) { u.setAnim(rng.pick(['slash', 'slash2', 'thrust']), 600); b.damage(g, 3 * gStat(u, 'str'), u); if (rng.chance(0.04)) g.ignite(b.x + rng.int(0, b.w - 1), b.y + rng.int(0, b.h - 1), 120); }
    return ++j.t > 600;
  },

  wander(u, g, j) {
    if (j.dest === undefined) {
      const k = g.kingdoms.get(u.kingdom);
      let dest = -1;
      if (j.near && k && k.capital) {
        const town = k.townOf(u) || k.capital;
        const w = g.world;
        for (let t = 0; t < 8 && dest < 0; t++) {
          const x = town.x + rng.int(-town.r + 2, town.r - 2), y = town.y + rng.int(-town.r + 2, town.r - 2);
          if (w.inb(x, y) && w.passable(w.idx(x, y)) && w.tiles[w.idx(x, y)] !== T.WATER) dest = w.idx(x, y);
        }
      }
      if (dest < 0) dest = randomNear(g, u, j.far ? 14 : u.kind === 'animal' ? 6 : 8);
      if (dest < 0) return true;
      j.dest = dest; j.wait = rng.int(20, 80);
    }
    if (j.stage === 0) {
      const r = u.walkTo(g, j.dest, false);
      if (r === 'fail') return true;
      if (r === 'arrived') j.stage = 1;
      return false;
    }
    if (j.play && u.isPerson && rng.chance(0.02)) u.setAnim('jump', animDuration('jump'));
    else if (!u.lock && u.isPerson) u.setAnim('idle');
    return ++j.t > j.wait;
  },

  graze(u, g, j) {
    if (j.stage === 0) { j.dest = randomNear(g, u, 4); if (j.dest < 0) return true; j.stage = 1; }
    if (j.stage === 1) { const r = u.walkTo(g, j.dest); if (r === 'fail') return true; if (r === 'arrived') j.stage = 2; return false; }
    u.food = Math.min(100, u.food + 0.4);
    return ++j.t > 80 || u.food >= 99;
  },

  flee(u, g, j) {
    if (j.stage === 0) {
      const w = g.world;
      const ang = Math.atan2(u.y - j.fy, u.x - j.fx);
      let dest = -1;
      for (let t = 0; t < 8 && dest < 0; t++) {
        const a = ang + (rng.next() - 0.5) * 1.6, dd = rng.int(6, 11);
        const x = (u.x / TILE + Math.cos(a) * dd) | 0, y = (u.y / TILE + Math.sin(a) * dd) | 0;
        if (w.inb(x, y) && w.passable(w.idx(x, y)) && w.tiles[w.idx(x, y)] !== T.WATER) dest = w.idx(x, y);
      }
      // pessoas fogem para casa se possível
      if (u.isPerson && u.home >= 0 && rng.chance(0.4)) { const b = g.buildings.get(u.home); if (b && b.done) dest = b.door; }
      if (dest < 0) return true;
      j.dest = dest; j.stage = 1;
    }
    const r = u.walkTo(g, j.dest, true);
    if (r === 'arrived' && u.isPerson && u.home >= 0) { const b = g.buildings.get(u.home); if (b && b.door === j.dest) { u.inside = true; j.hide = (j.hide || 0) + 1; return j.hide > 120; } }
    return r !== 'walking' || ++j.t > 300;
  },

  fight(u, g, j) {
    const o = g.unitById(j.target);
    if (!o || o.dead || o.inside || ++j.t > 900) {
      if (o && o.dead && j.hunt && u.isPerson === false) { u.food = Math.min(100, u.food + 50); }
      return true;
    }
    if (j.brawl && o.hp < o.maxHp * 0.5) { g.fx.bubble(u, 'anger'); return true; }
    if (u.isPerson && u.hp < u.maxHp * (u.has('corajoso') ? 0.08 : u.has('covarde') ? 0.5 : 0.22) && u.race !== 'zombie') { u.startFlee(g, o.x, o.y); return false; }
    const d2 = (o.x - u.x) ** 2 + (o.y - u.y) ** 2;
    if (d2 > (SIGHT * 2.2) ** 2 && !j.hunt && !j.persist) return true;
    if (u.mage && combatCast(g, u, o)) return false;
    if (u.canReach(o)) {
      u.stop();
      if (u.isPerson && u.lock <= 0) u.setAnim(u.gear?.weapon ? 'cidle' : 'idle');
      u.attack(g, o);
      return false;
    }
    if (u.fly) { const dx = o.x - u.x, dy = o.y - u.y, d = Math.hypot(dx, dy) || 1; u.x += dx / d * 3.2; u.y += dy / d * 3.2; u.flip = dx < 0; return false; }
    // persegue (recalcula caminho a cada ~15 ticks)
    if (u.lock > 0) return false;
    const goal = o.tileIndex(g.world);
    const gw = g.world.w;
    const moved = j.goal === undefined || Math.abs(goal % gw - j.goal % gw) + Math.abs(((goal / gw) | 0) - ((j.goal / gw) | 0)) > 1;
    if (!u.path || u.pi >= u.path.length || (moved && (g.tick + u.id) % 10 === 0)) {
      j.goal = goal;
      if (!u.setPath(g, goal, true)) { if (!u.pathWait) { j.fails = (j.fails || 0) + 1; if (j.fails > 3) return true; } return false; }
    }
    const close = d2 < (4 * TILE) ** 2;
    const r = u.follow(g, !close, close && u.gear?.weapon ? 'cmove' : null);
    if (r === 'arrived' && !u.canReach(o)) { // chega mais perto em linha reta
      const dx = o.x - u.x, dy = o.y - u.y, d = Math.hypot(dx, dy) || 1;
      u.x += dx / d * 1.6; u.y += dy / d * 1.6; u.faceTo(o.x, o.y);
    }
    return false;
  },

  chat(u, g, j) {
    const o = g.unitById(j.other);
    if (!o || o.dead || !o.job || o.job.type !== 'chat') return true;
    if (j.stage === 0 && !j.passive) {
      if (Math.hypot(o.x - u.x, o.y - u.y) < TILE * 1.1) { j.stage = 1; }
      else {
        const r = u.walkTo(g, o.tileIndex(g.world), false, true);
        if (r === 'fail' || ++j.t > 200) { o.job = null; return true; }
        return false;
      }
    }
    u.stop(); u.faceTo(o.x, o.y); if (!u.lock) u.setAnim('idle');
    if (j.passive) { j.t++; return j.t > j.dur + 250; }
    if (j.t % 25 === 0) g.fx.bubble(u, rng.pick(['speech', 'speech', 'heart', 'laugh', 'alert', 'note', 'anger']));
    if (++j.t > j.dur) {
      g.socialResult(u, o);
      o.job = null; o.stop();
      return true;
    }
    return false;
  },

  eat(u, g, j) {
    const k = g.kingdoms.get(u.kingdom);
    if (j.stage === 0) {
      if (!k || k.stock.food < 1) { u.job = null; u.setJob({ type: 'forage', eatNow: true }, 'Procurando comida'); return false; }
      const store = k.nearestStore(g, u);
      if (!store) { u.job = null; u.setJob({ type: 'forage', eatNow: true }, 'Procurando comida'); return false; }
      const sd = Math.hypot((store.door % g.world.w) * TILE - u.x, ((store.door / g.world.w) | 0) * TILE - u.y) / TILE;
      if (sd > 30 && u.food < 20) { u.job = null; u.setJob({ type: 'forage', eatNow: true }, 'Procurando comida'); return false; }
      j.dest = store.door; j.stage = 1;
    }
    if (j.stage === 1) {
      const r = u.walkTo(g, j.dest);
      if (r === 'fail') { if (k && k.stock.food >= 1) { k.stock.food--; u.food = Math.min(100, u.food + 55); } return true; }
      if (r !== 'arrived') return false;
      if (!k || k.stock.food < 1) { u.addThought('fome', 'Não havia comida no armazém', -8, 1, g); return true; }
      k.stock.food -= 1; j.stage = 2;
      u.inside = true;
    }
    u.food = Math.min(100, u.food + 2.2);
    if (u.food >= 98 || ++j.t > 40) { u.addThought('comeu', 'Fez uma boa refeição', 4, 0.5, g); return true; }
    return false;
  },

  forage(u, g, j) {
    const w = g.world;
    if (j.stage === 0) {
      const bush = w.findNear(u.tx(), u.ty(), 18, i => w.obj[i] === O.BUSH && w.oval[i] > 0 && w.region[i] === w.region[u.tileIndex(w)]);
      if (bush < 0) {
        if (!u.kingdom || u.kingdom < 0 || u.food < 15) { const prey = g.findPrey(u, 14); if (prey) { u.job = null; u.setJob({ type: 'hunt', target: prey.id, eatNow: true }, 'Caçando para comer'); return false; } }
        return true;
      }
      j.bush = bush; j.stage = 1;
    }
    if (j.stage === 1) {
      const r = u.walkTo(g, j.bush, false, true);
      if (r === 'fail') return true;
      if (r !== 'arrived') return false;
      j.stage = 2;
    }
    u.faceTo((j.bush % w.w) * TILE + HT, ((j.bush / w.w) | 0) * TILE + HT);
    u.setAnim('push');
    if (++j.t < 40) return false;
    if (w.obj[j.bush] !== O.BUSH || w.oval[j.bush] === 0) return true;
    w.oval[j.bush]--; w.markDirty(j.bush % w.w, (j.bush / w.w) | 0);
    u.gainXp('agricultura', 0.05);
    if (j.eatNow || u.food < 40 || u.kingdom < 0) { u.food = Math.min(100, u.food + 35); return true; }
    u.carry = { res: 'food', amt: 3 };
    return true;
  },

  sleep(u, g, j) {
    const k = g.kingdoms.get(u.kingdom);
    if (j.stage === 0) {
      let b = u.home >= 0 ? g.buildings.get(u.home) : null;
      if ((!b || !b.done) && k) { k.assignHome(g, u); b = u.home >= 0 ? g.buildings.get(u.home) : null; }
      if (b && b.done) {
        const r = u.walkTo(g, b.door);
        if (r === 'walking') return false;
        if (r === 'arrived') { u.inside = true; j.bed = true; }
      }
      j.stage = 1;
      if (!j.bed) { u.setAnim('sleep'); u.dir = rng.int(0, 3); }
    }
    u.rest = Math.min(100, u.rest + (j.bed ? 0.22 : 0.14));
    if (!j.bed) u.setAnim('sleep');
    if (j.t++ % 80 === 0 && !j.bed) g.fx.bubble(u, 'zzz');
    const wake = (u.rest >= 99 && (!g.isNight || j.t > 900)) || (u.food < 12) || j.t > 2400;
    if (wake) {
      if (j.bed) u.addThought('cama', 'Dormiu numa cama quentinha', 4, 1, g);
      else u.addThought('relento', 'Dormiu ao relento', -6, 1, g);
      u.inside = false;
      return true;
    }
    return false;
  },

  haul(u, g, j) {
    const k = g.kingdoms.get(u.kingdom);
    if (!u.carry) return true;
    if (!k) { if (u.carry.res === 'food') u.food = Math.min(100, u.food + 20); u.carry = null; return true; }
    if (j.stage === 0) {
      const s = k.nearestStore(g, u);
      if (!s) { k.stock[u.carry.res] += u.carry.amt; u.carry = null; return true; }
      j.dest = s.door; j.stage = 1;
    }
    const r = u.walkTo(g, j.dest);
    if (r === 'walking') return false;
    k.stock[u.carry.res] = (k.stock[u.carry.res] || 0) + u.carry.amt;
    k.produced[u.carry.res] = (k.produced[u.carry.res] || 0) + u.carry.amt;
    u.carry = null;
    return true;
  },

  gather(u, g, j) { // corte de árvore / mineração
    const w = g.world;
    const valid = () => j.kind === 'wood' ? isTree(w.obj[j.tile]) && w.oval[j.tile] >= 200 : (w.obj[j.tile] === j.obj);
    if (!valid()) { if (j.claim) g.claims.delete(j.tile); return true; }
    if (j.stage === 0) {
      g.claims.set(j.tile, u.id);
      const r = u.walkTo(g, j.tile, false, true);
      if (r === 'fail') { g.claims.delete(j.tile); g.markUnreachable(u, j.tile); return true; }
      if (r !== 'arrived') return false;
      j.stage = 1; j.claim = true;
    }
    const tx = (j.tile % w.w) * TILE + HT, ty = ((j.tile / w.w) | 0) * TILE + HT + 4;
    u.faceTo(tx, ty);
    if (Math.hypot(tx - u.x, ty - u.y) > TILE * 1.7) { j.stage = 0; return false; }
    u.tool = { weapon: j.kind === 'wood' ? 'ax01' : 'mc01', wv: 1 };
    if (u.lock <= 0) {
      u.setAnim('chop', animDuration('chop'));
      j.hits = (j.hits || 0) + u.workMul() * (1 + u.skills[j.skill] / 15) * (j.skill === 'mineração' && hasDon(u, 'visao') ? 1.3 : 1);
      if (j.kind === 'wood') g.fx.chips(tx, ty - 14, '#c49a64'); else g.fx.chips(tx, ty - 8, '#a9adb3');
      g.sound('chop', tx, ty);
    }
    if (j.hits >= 4) {
      j.hits = 0;
      w.ohp[j.tile] = Math.max(0, w.ohp[j.tile] - 1);
      u.gainXp(j.skill, 0.12);
      if (w.ohp[j.tile] === 0) {
        const x = j.tile % w.w, y = (j.tile / w.w) | 0;
        let res = 'wood', amt = 0;
        if (j.kind === 'wood') { amt = 8 + rng.int(0, 4); w.setObj(x, y, O.STUMP, 0); }
        else { const od = ORES[j.obj]; res = od ? od.res : 'stone'; amt = od ? od.amt + (rng.chance(0.3) ? 1 : 0) : 9; w.setObj(x, y, O.NONE); g.world.regionsDirty = true; if (od && (od.glow || od.gem)) { const k = g.kingdoms.get(u.kingdom); if (k && k.id === g.colonyKid) g.log(`${u.fullName} extraiu ${RES_NAMES[res].toLowerCase()}!`, 'good', { x: u.x, y: u.y }, u.id); } }
        u.carry = { res, amt };
        g.claims.delete(j.tile);
        u.tool = null;
        u.job = null; u.setJob({ type: 'haul' }, 'Levando ' + (RES_NAMES[res] || res).toLowerCase());
        return false;
      }
    }
    return false;
  },

  build(u, g, j) {
    const b = g.buildings.get(j.b);
    if (!b || b.done || b.destroyed) { u.tool = null; return true; }
    if (j.stage === 0) {
      j.spot = b.workSpot(g, u);
      if (j.spot < 0) return true;
      j.stage = 1;
    }
    if (j.stage === 1) {
      const r = u.walkTo(g, j.spot, false, true);
      if (r === 'fail') return true;
      if (r !== 'arrived') return false;
      j.stage = 2;
    }
    const cx = (b.x + b.w / 2) * TILE, cy = (b.y + b.h / 2) * TILE;
    u.faceTo(cx, cy);
    u.tool = { weapon: 'mc01', wv: 2 };
    if (u.lock <= 0) { u.setAnim('chop', animDuration('chop')); g.sound('hammer', u.x, u.y); }
    b.progress += 0.35 * u.workMul() * (1 + u.skills['construção'] / 12);
    u.gainXp('construção', 0.004);
    if (b.progress >= b.def.work) { b.complete(g); u.tool = null; return true; }
    if (++j.t > 400) { u.tool = null; return true; }
    b.updateStage(g);
    return false;
  },

  farm(u, g, j) {
    const w = g.world;
    const b = g.buildings.get(j.b);
    if (!b || b.destroyed) return true;
    if (j.stage === 0) {
      const r = u.walkTo(g, j.tile, false);
      if (r === 'fail') { g.claims.delete(j.tile); return true; }
      if (r !== 'arrived') return false;
      j.stage = 1;
    }
    u.setAnim(j.mode === 'harvest' ? 'pull' : 'push');
    if (++j.t < (j.mode === 'harvest' ? 30 : 24) / u.workMul()) return false;
    const x = j.tile % w.w, y = (j.tile / w.w) | 0;
    g.claims.delete(j.tile);
    if (j.mode === 'sow') { if (w.obj[j.tile] === O.NONE && w.tiles[j.tile] === T.FARM) w.setObj(x, y, O.CROP, 0); u.gainXp('agricultura', 0.05); }
    else if (w.obj[j.tile] === O.CROP && w.oval[j.tile] >= 100) {
      w.setObj(x, y, O.NONE);
      const amt = 3 + Math.round(u.skills.agricultura / 6);
      u.carry = u.carry ? { res: 'food', amt: u.carry.amt + amt } : { res: 'food', amt };
      u.gainXp('agricultura', 0.1);
      if (u.carry.amt >= 8) { u.job = null; u.setJob({ type: 'haul' }, 'Levando colheita'); return false; }
      // continua colhendo o próximo
      const next = b.nextFarmTask(g, u);
      if (next) { u.job = null; u.setJob(next, next.status); return false; }
    }
    return true;
  },

  hunt(u, g, j) {
    const o = g.unitById(j.target);
    if (!o) return true;
    if (o.dead) {
      // recolhe a carne
      const r = u.walkTo(g, o.tileIndex(g.world), false, true);
      if (r === 'walking') return false;
      if (!o.butchered) {
        o.butchered = true; o.deadT = 1e6;
        const meat = ANIMAL_STATS[o.species]?.meat || 4;
        u.gainXp('caça', 0.3);
        if (j.eatNow || u.kingdom < 0) u.food = Math.min(100, u.food + 60);
        else { u.carry = { res: 'food', amt: meat }; u.job = null; u.setJob({ type: 'haul' }, 'Levando carne'); return false; }
      }
      return true;
    }
    if (++j.t > 1200) return true;
    if (!u.gear || !u.gear.weapon) u.tool = { weapon: 'sw01', wv: 1 };
    return JOBS.fight(u, g, Object.assign(j, { persist: true, hunt: true })) && false;
  },

  fish(u, g, j) {
    const w = g.world;
    if (j.stage === 0) {
      const r = u.walkTo(g, j.tile);
      if (r === 'fail') return true;
      if (r !== 'arrived') return false;
      j.stage = 1;
      const x = j.tile % w.w, y = (j.tile / w.w) | 0;
      for (const [dx, dy, d] of [[0, 1, 0], [0, -1, 1], [1, 0, 2], [-1, 0, 3]]) if (w.inb(x + dx, y + dy) && isWater(w.tiles[w.idx(x + dx, y + dy)])) { u.dir = d; break; }
    }
    u.setAnim('pull');
    if (++j.t % 120 === 0) {
      if (rng.chance(0.4 + u.skills['caça'] / 40)) {
        u.carry = { res: 'food', amt: (u.carry?.amt || 0) + 2 };
        g.fx.bubble(u, 'fish');
        u.gainXp('caça', 0.08);
        if (u.carry.amt >= 6) { u.job = null; u.setJob({ type: 'haul' }, 'Levando peixes'); return false; }
      }
    }
    return j.t > 700;
  },

  extinguish(u, g, j) {
    const w = g.world;
    if (!w.fire[j.tile]) return true;
    if (j.stage === 0) {
      const r = u.walkTo(g, j.tile, true, true);
      if (r === 'fail') return true;
      if (r !== 'arrived' && Math.hypot((j.tile % w.w) * TILE + HT - u.x, ((j.tile / w.w) | 0) * TILE + HT - u.y) > TILE * 1.5) return false;
      u.stop(); j.stage = 1;
    }
    u.faceTo((j.tile % w.w) * TILE + HT, ((j.tile / w.w) | 0) * TILE + HT);
    u.setAnim('push');
    if (++j.t % 15 === 0) {
      w.fire[j.tile] = Math.max(0, w.fire[j.tile] - 40);
      if (!w.fire[j.tile]) { w.fires.delete(j.tile); return true; }
    }
    return j.t > 300;
  },

  leisure(u, g, j) {
    const b = g.buildings.get(j.b);
    if (!b || !b.done) return true;
    if (j.stage === 0) {
      const r = u.walkTo(g, b.door);
      if (r === 'fail') return true;
      if (r !== 'arrived') return false;
      j.stage = 1; u.inside = true;
    }
    if (++j.t > 200) {
      if (b.type === 'temple') { u.addThought('templo', 'Rezou no templo', u.has('devoto') ? 18 : 10, 2, g); }
      else { u.addThought('taverna', 'Bebeu com os amigos na taverna', 10, 1.5, g); const k = g.kingdoms.get(u.kingdom); if (k && k.stock.food >= 1) k.stock.food -= 0.5; }
      u.inside = false; return true;
    }
    return false;
  },

  train(u, g, j) {
    const k = g.kingdoms.get(u.kingdom);
    if (j.stage === 0) {
      const b = k && (k.findBuilding('barracks') || (k.capital && g.buildings.get(k.capital.hallId)));
      const w = g.world;
      if (!b) return true;
      j.dest = w.findNear(b.x + rng.int(-2, b.w + 2), b.y + b.h + rng.int(1, 3), 4, i => w.passable(i) && w.tiles[i] !== T.WATER);
      if (j.dest < 0) return true;
      j.stage = 1;
    }
    if (j.stage === 1) { const r = u.walkTo(g, j.dest); if (r === 'fail') return true; if (r !== 'arrived') return false; j.stage = 2; }
    if (u.lock <= 0) { u.setAnim(rng.pick(['slash', 'slash2', 'thrust', u.gear?.shield ? 'bash' : 'slash']), 700); u.gainXp('combate', 0.02); }
    return ++j.t > 160;
  },

  patrol(u, g, j) {
    const k = g.kingdoms.get(u.kingdom);
    if (!k || !k.capital) return true;
    if (j.stage === 0) {
      const town = rng.pick(k.towns);
      const a = rng.next() * Math.PI * 2;
      const w = g.world;
      const x = Math.round(town.x + Math.cos(a) * town.r * 0.9), y = Math.round(town.y + Math.sin(a) * town.r * 0.9);
      j.dest = w.inb(x, y) ? w.findNear(x, y, 3, i => w.passable(i) && w.tiles[i] !== T.WATER) : -1;
      if (j.dest < 0) return true;
      j.stage = 1;
    }
    const r = u.walkTo(g, j.dest);
    return r !== 'walking';
  },

  march(u, g, j) { // marcha do exército até ponto de reunião / alvo
    const r = u.walkTo(g, j.dest, j.run !== false);
    if (r === 'fail') { j.fails = (j.fails || 0) + 1; return j.fails > 2; }
    if (r === 'arrived') return true;
    return ++j.t > 3000;
  },

  siege(u, g, j) { // atacar construção inimiga
    const b = g.buildings.get(j.b);
    if (!b || b.destroyed || b.kingdom === u.kingdom) return true;
    const k = g.kingdoms.get(u.kingdom);
    if (!k || !k.wars.has(b.kingdom)) return true;
    if (j.stage === 0) {
      j.spot = b.workSpot(g, u);
      if (j.spot < 0) return true;
      j.stage = 1;
    }
    if (j.stage === 1) {
      const r = u.walkTo(g, j.spot, true, true);
      if (r === 'fail') return true;
      if (r !== 'arrived') return false;
      j.stage = 2;
    }
    u.faceTo((b.x + b.w / 2) * TILE, (b.y + b.h / 2) * TILE);
    if (u.lock <= 0) { u.setAnim(rng.pick(['slash', 'slash2', 'thrust']), 600); b.damage(g, 3 * gStat(u, 'str'), u); if (rng.chance(0.03)) g.ignite(b.x + rng.int(0, b.w - 1), b.y + rng.int(0, b.h - 1), 120); }
    return ++j.t > 800;
  },

  raid(u, g, j) { // bandidos: vão até o armazém mais próximo de um reino e saqueiam
    if (j.stage === 0) {
      const tgt = g.nearestStoreAny(u);
      if (!tgt) { j.stage = 3; j.dest = randomNear(g, u, 12); return j.dest < 0; }
      j.b = tgt.id; j.dest = tgt.door; j.stage = 1;
    }
    if (j.stage === 1) {
      const r = u.walkTo(g, j.dest, false);
      if (r === 'fail') { j.stage = 0; return true; }
      if (r !== 'arrived') return false;
      const b = g.buildings.get(j.b);
      const k = b && g.kingdoms.get(b.kingdom);
      if (k) {
        const loot = Math.min(k.stock.gold, 2); k.stock.gold -= loot;
        const food = Math.min(k.stock.food, 5); k.stock.food -= food;
        if (loot + food > 0) g.log(`Bandidos saquearam ${food | 0} de comida e ${loot | 0} de ouro de ${k.name}!`, 'war', { x: u.x, y: u.y });
        u.carry = { res: 'gold', amt: loot };
        if (rng.chance(0.3)) g.ignite(b.x, b.y, 120);
      }
      j.stage = 2; j.dest = randomNear(g, u, 20); j.legs = 0;
      if (j.dest < 0) return true;
    }
    const r = u.walkTo(g, j.dest, true);
    if (r === 'walking') return false;
    // depois do saque, foge para longe e some do mapa
    if (j.stage === 2 && ++j.legs < 3) { j.dest = randomNear(g, u, 20); u.stop(); return j.dest < 0; }
    if (j.stage === 2) { u.dead = true; u.deadT = 1e6; u.butchered = true; u.job = null; return false; }
    return true;
  },

  hunt_people(u, g, j) { // zumbis
    if (j.stage === 0 || (g.tick + u.id) % 40 === 0) {
      const v = g.nearestLiving(u, 26 * TILE);
      if (v) { u.job = null; u.setJob({ type: 'fight', target: v.id, persist: true }, 'Atacando'); return false; }
      j.dest = randomNear(g, u, 10); j.stage = 1;
      if (j.dest < 0) return true;
    }
    const r = u.walkTo(g, j.dest);
    return r !== 'walking';
  },
};
