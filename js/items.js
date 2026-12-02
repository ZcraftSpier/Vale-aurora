// Itens, equipamentos, raridades e progressão de RPG (níveis e experiência).
import { rng } from './util.js';

let NEXT_ITEM = 1;
export function setItemId(n) { NEXT_ITEM = n; }
export function getItemId() { return NEXT_ITEM; }

export const RARITY = [
  { id: 0, name: 'Comum', color: '#c9c4b8', mul: 1 },
  { id: 1, name: 'Incomum', color: '#62d36e', mul: 1.25 },
  { id: 2, name: 'Raro', color: '#4fa8ff', mul: 1.55 },
  { id: 3, name: 'Épico', color: '#c27bff', mul: 1.95 },
  { id: 4, name: 'Lendário', color: '#ffb233', mul: 2.5 },
];
export const MATERIALS = {
  bronze: { name: 'Bronze', tier: 1, color: '#c8883a', light: '#f0b66a', iron: 2 },
  ferro: { name: 'Ferro', tier: 2, color: '#8f969e', light: '#c9ced4', iron: 3 },
  aco: { name: 'Aço', tier: 3, color: '#b8c4d0', light: '#eef4fa', iron: 5 },
  elfico: { name: 'Prata Élfica', tier: 4, color: '#d8e8ff', light: '#ffffff', iron: 4, gold: 1 },
  mitril: { name: 'Mitril', tier: 5, color: '#7fe0ff', light: '#dffaff', iron: 0 },
  couro: { name: 'Couro', tier: 1, color: '#8a5a30', light: '#b88050', iron: 0 },
  ouro: { name: 'Ouro', tier: 3, color: '#e0b030', light: '#fff0a0', iron: 0, gold: 2 },
};
// slot: weapon | shield | armor | helmet | trinket
export const BASES = {
  espada:   { slot: 'weapon', name: 'Espada', sprite: 'sw01', atk: 7, def: 0, hp: 0 },
  machado:  { slot: 'weapon', name: 'Machado de Guerra', sprite: 'ax01', atk: 8, def: 0, hp: 0 },
  maca:     { slot: 'weapon', name: 'Maça', sprite: 'mc01', atk: 7.5, def: 0.5, hp: 0 },
  broquel:  { slot: 'shield', name: 'Broquel', sprite: 'sh01', atk: 0, def: 3, hp: 0 },
  escudo:   { slot: 'shield', name: 'Escudo', sprite: 'sh02', atk: 0, def: 4, hp: 2 },
  paves:    { slot: 'shield', name: 'Pavês', sprite: 'sh03', atk: 0, def: 5, hp: 4 },
  gibao:    { slot: 'armor', name: 'Gibão', atk: 0, def: 3, hp: 6, soft: true },
  cota:     { slot: 'armor', name: 'Cota de Malha', atk: 0, def: 5, hp: 8 },
  placas:   { slot: 'armor', name: 'Armadura de Placas', atk: 0, def: 7, hp: 12 },
  elmo:     { slot: 'helmet', name: 'Elmo', atk: 0, def: 2.5, hp: 4 },
  amuleto:  { slot: 'trinket', name: 'Amuleto', atk: 1.5, def: 1, hp: 6, jewel: true },
  anel:     { slot: 'trinket', name: 'Anel', atk: 2.5, def: 0.5, hp: 3, jewel: true },
};
export const SLOT_NAME = { weapon: 'Arma', shield: 'Escudo', armor: 'Armadura', helmet: 'Elmo', trinket: 'Joia' };
export const SLOTS = ['helmet', 'weapon', 'armor', 'shield', 'trinket'];

const EPIC_PREFIX = ['Lâmina', 'Fúria', 'Guardiã', 'Promessa', 'Juramento', 'Sussurro', 'Coroa', 'Presa', 'Aurora', 'Sombra', 'Brasa', 'Tempestade'];
const EPIC_SUFFIX = ['do Crepúsculo', 'dos Reis Antigos', 'da Aurora', 'do Dragão', 'das Cinzas', 'do Lobo Branco', 'da Última Estrela', 'do Vale Esquecido', 'dos Mil Invernos', 'da Lua Pálida', 'do Trovão', 'dos Heróis'];
const RARE_ADJ = [['Afiado', 'Afiada'], ['Temperado', 'Temperada'], ['Implacável', 'Implacável'], ['Reforçado', 'Reforçada'], ['Encantado', 'Encantada'], ['Antigo', 'Antiga'], ['Vigilante', 'Vigilante'], ['Brilhante', 'Brilhante']];
const FEM = new Set(['espada', 'maca', 'cota', 'placas']);
const FLAVOR = [
  'Ainda guarda o calor da forja.', 'Leve e bem equilibrada.', 'Marcas de muitas batalhas no metal.', 'Runas quase apagadas brilham à noite.',
  'Dizem que nunca perdeu um duelo.', 'O cabo foi gasto por mãos de gerações.', 'Cheira a ferro e fumaça.', 'Feito para durar mais que seu dono.',
];

export function rollRarity(bonus = 0) {
  const r = rng.next();
  if (r < 0.004 + bonus * 0.012) return 4;
  if (r < 0.02 + bonus * 0.04) return 3;
  if (r < 0.08 + bonus * 0.08) return 2;
  if (r < 0.28 + bonus * 0.12) return 1;
  return 0;
}

// cria um item. o = { base, material, rarity, quality(0.8..1.3), crafter:{id,name}, forge, origin, date }
export function makeItem(o) {
  const B = BASES[o.base], M = MATERIALS[o.material] || MATERIALS.ferro;
  const R = RARITY[o.rarity || 0];
  const q = o.quality ?? (0.85 + rng.next() * 0.3);
  const tierMul = 1 + (M.tier - 1) * 0.35;
  const k = tierMul * R.mul * q;
  const it = {
    id: NEXT_ITEM++, base: o.base, slot: B.slot, material: o.material, rarity: R.id, quality: Math.round(q * 100) / 100,
    atk: Math.round(B.atk * k * 10) / 10, def: Math.round(B.def * k * 10) / 10, hp: Math.round(B.hp * k),
    crafter: o.crafter || null, forge: o.forge || null, origin: o.origin || null, date: o.date || null,
    flavor: rng.pick(FLAVOR),
  };
  // nome
  const matName = M.name;
  let name = B.jewel ? `${B.name} de ${matName}` : B.soft && o.material === 'couro' ? `${B.name} de Couro` : `${B.name} de ${matName}`;
  if (R.id === 2) name += ' ' + rng.pick(RARE_ADJ)[FEM.has(o.base) ? 1 : 0];
  if (R.id >= 3) name = `${rng.pick(EPIC_PREFIX)} ${rng.pick(EPIC_SUFFIX)}`;
  it.name = o.name || name;
  it.typeName = B.jewel ? B.name : `${B.name} de ${matName}`;
  it.value = Math.round((B.atk + B.def + B.hp / 3 + 2) * k * 3);
  return it;
}
export function itemPower(it) { return it ? it.atk * 1.2 + it.def + it.hp / 4 : 0; }

// ---------- RPG ----------
export function xpNext(level) { return Math.round(60 * Math.pow(level, 1.55)); }
export function ensureRpg(u) {
  if (!u.isPerson) return;
  if (!u.level) u.level = 1;
  if (u.xp === undefined) u.xp = 0;
  if (!u.equip) u.equip = {};
  if (!u.bag) u.bag = [];
  if (u.coins === undefined) u.coins = 0;
  if (u.skills && u.skills.forja === undefined) u.skills.forja = Math.round(rng.next() * 4);
}
export function stats(u) {
  let atk = 0, def = 0, hp = 0;
  for (const s of SLOTS) { const it = u.equip?.[s]; if (it) { atk += it.atk; def += it.def; hp += it.hp; } }
  return { atk, def, hp, lvl: u.level || 1 };
}
// vida máxima depende de base + nível + equipamento
export function refreshMaxHp(u) {
  if (!u.isPerson) return;
  const st = stats(u);
  const old = u.maxHp;
  u.maxHp = Math.round((u.baseHp || 40) + (u.level - 1) * 4 + st.hp);
  if (old) u.hp = Math.min(u.maxHp, u.hp + Math.max(0, u.maxHp - old));
}
export function syncGear(u) {
  const w = u.equip?.weapon, s = u.equip?.shield, ar = u.equip?.armor, he = u.equip?.helmet;
  if (!w && !s && !ar && !he) { u.gear = null; return; }
  u.gear = { weapon: w ? BASES[w.base].sprite : null, wv: w ? Math.min(5, MATERIALS[w.material]?.tier || 1) : 1, shield: s ? BASES[s.base].sprite : null, sv: s ? Math.min(5, MATERIALS[s.material]?.tier || 1) : 1,
    armor: ar ? { base: ar.base, material: ar.material } : null, helmet: he ? { material: he.material } : null };
}
export function equipItem(u, it) {
  ensureRpg(u);
  const old = u.equip[it.slot] || null;
  u.equip[it.slot] = it;
  syncGear(u); refreshMaxHp(u);
  return old;
}
export function unequip(u, slot) { const it = u.equip?.[slot]; if (it) { delete u.equip[slot]; syncGear(u); refreshMaxHp(u); } return it || null; }

// adiciona experiência; retorna número de níveis ganhos
export function addXp(u, amt, g) {
  if (!u.isPerson || u.race === 'zombie') return 0;
  ensureRpg(u);
  u.xp += amt;
  let ups = 0;
  while (u.xp >= xpNext(u.level) && u.level < 40) {
    u.xp -= xpNext(u.level); u.level++; ups++;
    if (u.skills) u.skills.combate = Math.min(20, u.skills.combate + 0.3);
  }
  if (ups) {
    refreshMaxHp(u); u.hp = u.maxHp;
    if (g) {
      g.fx.levelUp(u);
      if (u.level % 5 === 0 && u.kingdom === g.colonyKid) g.log(`${u.fullName} alcançou o nível ${u.level}!`, 'good', { x: u.x, y: u.y }, u.id);
      u.note(g, `Alcançou o nível ${u.level}`);
    }
  }
  return ups;
}

// kit inicial: equipamentos trazidos da terra natal
export function starterItem(base, material, origin, date) { return makeItem({ base, material, rarity: 0, quality: 0.9, origin, date }); }

// loot aleatório (masmorras, inimigos)
export function randomLoot(depth = 1, origin = null, date = null) {
  const slot = rng.pick(['weapon', 'weapon', 'shield', 'armor', 'helmet', 'trinket']);
  const bases = Object.keys(BASES).filter(b => BASES[b].slot === slot);
  const base = rng.pick(bases);
  const mats = BASES[base].jewel ? ['ouro', 'elfico', 'mitril'] : BASES[base].soft ? ['couro'] : ['bronze', 'ferro', 'aco', 'elfico', 'mitril'];
  const mi = Math.min(mats.length - 1, Math.max(0, Math.floor(rng.next() * (1.2 + depth * 0.7))));
  return makeItem({ base, material: mats[mi], rarity: rollRarity(depth * 0.6), origin, date });
}
