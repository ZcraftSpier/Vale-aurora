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
  // cost: minérios gastos por peça (armaduras gastam o dobro); skill: habilidade de forja mínima
  bronze: { name: 'Bronze', tier: 1, color: '#c8883a', light: '#f0b66a', cost: { copper: 2, tin: 1 }, skill: 0 },
  cobre: { name: 'Cobre', tier: 1, color: '#d07a40', light: '#f8b080', cost: { copper: 3 }, skill: 0 },
  ferro: { name: 'Ferro', tier: 2, color: '#8f969e', light: '#c9ced4', cost: { iron: 3 }, skill: 2 },
  aco: { name: 'Aço', tier: 3, color: '#b8c4d0', light: '#eef4fa', cost: { iron: 4, coal: 2 }, skill: 7 },
  prata: { name: 'Prata', tier: 3, color: '#cfd6de', light: '#ffffff', cost: { silver: 3, coal: 1 }, skill: 6 },
  elfico: { name: 'Prata Élfica', tier: 4, color: '#d8e8ff', light: '#ffffff', cost: { silver: 3, gold: 1 }, skill: 10 },
  mitril: { name: 'Mitril', tier: 5, color: '#7fe0ff', light: '#dffaff', cost: { mithril: 3, coal: 1 }, skill: 12 },
  adamantina: { name: 'Adamantina', tier: 6, color: '#c02848', light: '#ff8aa0', cost: { adamant: 2, coal: 3 }, skill: 15 },
  couro: { name: 'Couro', tier: 1, color: '#8a5a30', light: '#b88050', cost: {} },
  ouro: { name: 'Ouro', tier: 3, color: '#e0b030', light: '#fff0a0', cost: { gold: 2 } },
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

// ---------- partes dos itens ----------
// cada variante: n = nome, atk/def/hp = bônus, title = novo nome-base [m/f], adj = adjetivo [m, f], suf = sufixo,
// min = habilidade mínima de ferraria, gold = custo extra em ouro, race = raça que prefere
const PV = (n, o = {}) => ({ n, ...o });
const HILT = {
  slot: 'cabo', name: 'Empunhadura', vars: {
    couro: PV('Couro'), madeira: PV('Madeira'), osso: PV('Osso', { race: 'orc', adj: ['Bárbaro', 'Bárbara'] }), ouro: PV('Fio de ouro', { adj: ['Nobre', 'Nobre'], gold: 1, min: 9 }),
  },
};
const POMMEL = {
  slot: 'pomo', name: 'Pomo', metal: true, vars: {
    esfera: PV('Esfera'), disco: PV('Disco'), espinho: PV('Espinho', { atk: 0.5, race: 'orc' }), gema: PV('Gema', { hp: 4, gem: true, min: 10, gold: 1 }),
  },
};
const GEMS = { rubi: ['Rubi', '#e0304a', 'do Rubi'], safira: ['Safira', '#3a78e8', 'da Safira'], esmeralda: ['Esmeralda', '#2fc86a', 'da Esmeralda'], ametista: ['Ametista', '#a05ae8', 'da Ametista'], topazio: ['Topázio', '#f0b030', 'do Topázio'] };
export const PARTS = {
  espada: [
    { slot: 'lamina', name: 'Lâmina', metal: true, main: true, vars: {
      reta: PV('Reta'), larga: PV('Larga', { atk: 1.5, title: ['Montante', 0], min: 6 }), curva: PV('Curva', { atk: 1, title: ['Cimitarra', 1], min: 4, race: 'elf' }),
      serrilhada: PV('Serrilhada', { atk: 1.2, title: ['Espada Serrilhada', 1], min: 8, race: 'orc' }), runica: PV('Rúnica', { atk: 2.2, title: ['Lâmina Rúnica', 1], min: 12, gold: 1, glow: '#6ad8ff' }) } },
    { slot: 'guarda', name: 'Guarda', metal: true, vars: {
      cruzada: PV('Cruzada'), curva: PV('Curvada', { def: 0.5 }), asa: PV('Em asa', { def: 0.8, adj: ['Alado', 'Alada'], min: 7, race: 'elf' }), disco: PV('Em disco', { def: 1, min: 5 }) } },
    HILT, POMMEL,
  ],
  machado: [
    { slot: 'cabeca', name: 'Cabeça', metal: true, main: true, vars: {
      barba: PV('Barbada'), dupla: PV('Dupla', { atk: 1.5, title: ['Machado Duplo', 0], min: 6, race: 'orc' }), meialua: PV('Meia-lua', { atk: 1, title: ['Bardiche', 0], min: 4 }) } },
    { slot: 'cabo', name: 'Cabo', vars: { madeira: PV('Madeira'), ferro: PV('Ferro', { def: 0.4, min: 3 }), osso: PV('Osso', { race: 'orc', adj: ['Bárbaro', 'Bárbara'] }) } },
    POMMEL,
  ],
  maca: [
    { slot: 'cabeca', name: 'Cabeça', metal: true, main: true, vars: {
      flangeada: PV('Flangeada', { title: ['Maça Flangeada', 1] }), cravejada: PV('Cravejada', { atk: 1, title: ["Estrela-d'alva", 1], min: 5, race: 'orc' }),
      martelo: PV('Martelo', { atk: 1.5, title: ['Martelo de Guerra', 0], min: 7 }), bola: PV('Esfera') } },
    { slot: 'cabo', name: 'Cabo', vars: { madeira: PV('Madeira'), ferro: PV('Ferro', { def: 0.4, min: 3 }), osso: PV('Osso', { race: 'orc' }) } },
    POMMEL,
  ],
  escudo: null, broquel: null, paves: null,
  gibao: null, cota: null, placas: null,
  elmo: [
    { slot: 'forma', name: 'Forma', metal: true, main: true, vars: { aberto: PV('Aberto'), fechado: PV('Fechado', { def: 0.8, title: ['Elmo Fechado', 0], min: 5 }) } },
    { slot: 'adorno', name: 'Adorno', vars: {
      nenhum: PV('Nenhum'), crista: PV('Crista', { adj: ['com Crista', 'com Crista'], min: 3 }), chifres: PV('Chifres', { atk: 0.3, adj: ['Chifrudo', 'Chifruda'], race: 'orc' }),
      asas: PV('Asas', { def: 0.3, adj: ['Alado', 'Alada'], min: 8, race: 'elf' }), pluma: PV('Pluma', { adj: ['Emplumado', 'Emplumada'], min: 4 }) } },
  ],
  amuleto: null, anel: null,
};
const SHIELD_PARTS = [
  { slot: 'borda', name: 'Borda', metal: true, vars: { simples: PV('Simples'), reforcada: PV('Reforçada', { def: 0.8, min: 4 }), dourada: PV('Dourada', { adj: ['Dourado', 'Dourado'], gold: 1, min: 8, mat: 'ouro' }) } },
  { slot: 'umbo', name: 'Umbo', metal: true, vars: { nenhum: PV('Nenhum'), redondo: PV('Redondo', { def: 0.5 }), espinho: PV('Com espinho', { atk: 0.6, min: 5, race: 'orc' }) } },
  { slot: 'emblema', name: 'Emblema', vars: { leao: PV('Leão', { suf: 'do Leão', race: 'human' }), aguia: PV('Águia', { suf: 'da Águia' }), estrela: PV('Estrela', { suf: 'da Estrela' }), arvore: PV('Árvore', { suf: 'da Árvore', race: 'elf' }), cranio: PV('Caveira', { suf: 'da Caveira', race: 'orc' }), lobo: PV('Lobo', { suf: 'do Lobo' }) } },
];
const ARMOR_PARTS = [
  { slot: 'ombreiras', name: 'Ombreiras', metal: true, vars: { nenhuma: PV('Nenhuma'), simples: PV('Simples', { def: 0.6 }), grandes: PV('Grandes', { def: 1.2, min: 6 }), espinhos: PV('Com espinhos', { def: 0.8, atk: 0.5, adj: ['Espinhoso', 'Espinhosa'], min: 8, race: 'orc' }) } },
  { slot: 'cinto', name: 'Cinto', vars: { couro: PV('Couro'), placa: PV('Placa', { def: 0.3 }), gema: PV('Fivela com gema', { hp: 5, gem: true, gold: 1, min: 10 }) } },
  { slot: 'gola', name: 'Gola', vars: { nenhuma: PV('Nenhuma'), malha: PV('Malha', { def: 0.4 }), pele: PV('Pele', { hp: 3, adj: ['de Peles', 'de Peles'] }) } },
];
const JEWEL_PARTS = [
  { slot: 'gema', name: 'Gema', main: true, vars: { rubi: PV('Rubi', { atk: 1.2, gemk: 'rubi' }), safira: PV('Safira', { def: 1.2, gemk: 'safira' }), esmeralda: PV('Esmeralda', { hp: 6, gemk: 'esmeralda' }), ametista: PV('Ametista', { atk: 0.6, def: 0.6, gemk: 'ametista' }), topazio: PV('Topázio', { hp: 3, atk: 0.6, gemk: 'topazio', min: 6 }) } },
  { slot: 'engaste', name: 'Engaste', vars: { simples: PV('Simples'), filigrana: PV('Filigrana', { adj: ['Filigranado', 'Filigranado'], min: 8, race: 'elf' }) } },
];
for (const b of ['escudo', 'broquel', 'paves']) PARTS[b] = SHIELD_PARTS;
for (const b of ['gibao', 'cota', 'placas']) PARTS[b] = ARMOR_PARTS;
for (const b of ['amuleto', 'anel']) PARTS[b] = JEWEL_PARTS;
const BASE_FEM = { espada: 1, maca: 1, cota: 1, placas: 1 };

// escolhe partes conforme a habilidade do ferreiro, o ouro disponível e o gosto da raça
export function pickParts(base, material, skill = 0, race = null, gold = 99, gems = 99) {
  const defs = PARTS[base] || [];
  const parts = [];
  let goldUsed = 0, gemsUsed = 0;
  for (const P of defs) {
    let opts = Object.entries(P.vars).filter(([, v]) => (v.min || 0) <= skill && (!v.gold || goldUsed + v.gold <= gold) && (!(v.gem || v.gemk) || gemsUsed < gems));
    if (!opts.length) opts = [Object.entries(P.vars)[0]];
    const w = opts.map(([k, v]) => (v.race === race ? 3 : 1) * (v.min ? 1 + v.min / 10 : 1) * (k === 'nenhum' || k === 'nenhuma' ? 0.6 : 1));
    let r = rng.next() * w.reduce((a, b) => a + b, 0), pick = opts[0];
    for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) { pick = opts[i]; break; } }
    const [k, v] = pick;
    goldUsed += v.gold || 0; if (v.gem || v.gemk) gemsUsed++;
    const part = { slot: P.slot, v: k };
    if (P.metal) part.m = v.mat || (P.main || P.slot === 'lamina' || P.slot === 'cabeca' || P.slot === 'forma' ? material : (rng.chance(0.3) && skill >= 6 ? rng.pick(['ouro', 'bronze', material]) : material));
    if (v.gem || v.gemk) part.gem = v.gemk || rng.pick(Object.keys(GEMS));
    parts.push(part);
  }
  return { parts, gold: goldUsed, gems: gemsUsed };
}
export function partInfo(base, part) { const P = (PARTS[base] || []).find(p => p.slot === part.slot); return P ? { def: P, v: P.vars[part.v] || {} } : null; }
export function gemColor(g) { return (GEMS[g] || GEMS.rubi)[1]; }
export function partLabel(base, part) {
  const I = partInfo(base, part); if (!I) return '';
  let t = I.v.n || part.v;
  if (part.m && I.def.metal) t += ` de ${(MATERIALS[part.m] || {}).name || part.m}`;
  if (part.gem && !I.v.gemk) t += ` (${GEMS[part.gem][0]})`;
  return t;
}
// nome a partir das partes
function partsName(base, material, parts) {
  const B = BASES[base], M = MATERIALS[material] || MATERIALS.ferro;
  let title = B.name, fem = !!BASE_FEM[base];
  const adjs = []; let suf = '';
  for (const p of parts) {
    const I = partInfo(base, p); if (!I) continue;
    if (I.v.title) { title = I.v.title[0]; fem = !!I.v.title[1]; }
    if (I.v.adj) adjs.push(I.v.adj);
    if (I.v.suf) suf = I.v.suf;
    if (p.gem && I.def.main && B.jewel) suf = GEMS[p.gem][2];
    else if (p.gem && !suf) suf = GEMS[p.gem][2];
  }
  const adj = adjs.length ? ' ' + adjs[adjs.length - 1][fem ? 1 : 0] : '';
  const mat = B.soft && material === 'couro' ? 'Couro' : M.name;
  return `${title} de ${mat}${adj}${suf ? ' ' + suf : ''}`;
}

// cria um item. o = { base, material, rarity, quality(0.8..1.3), parts?, crafter:{id,name}, forge, origin, date }
export function makeItem(o) {
  const B = BASES[o.base], M = MATERIALS[o.material] || MATERIALS.ferro;
  const R = RARITY[o.rarity || 0];
  const q = o.quality ?? (0.85 + rng.next() * 0.3);
  const tierMul = 1 + (M.tier - 1) * 0.35;
  const k = tierMul * R.mul * q;
  const parts = o.parts || pickParts(o.base, o.material, 4 + (o.rarity || 0) * 4 + M.tier).parts;
  let ba = 0, bd = 0, bh = 0;
  for (const p of parts) { const I = partInfo(o.base, p); if (I) { ba += I.v.atk || 0; bd += I.v.def || 0; bh += I.v.hp || 0; } }
  const it = {
    id: NEXT_ITEM++, base: o.base, slot: B.slot, material: o.material, rarity: R.id, quality: Math.round(q * 100) / 100, parts,
    atk: Math.round((B.atk + ba) * k * 10) / 10, def: Math.round((B.def + bd) * k * 10) / 10, hp: Math.round((B.hp + bh) * k),
    crafter: o.crafter || null, forge: o.forge || null, origin: o.origin || null, date: o.date || null,
    flavor: rng.pick(B.slot === 'weapon' ? FLAVOR : FLAVOR.filter(f => !/cabo|lâmina|fio|duelo|sangue/i.test(f))),
    dur: 100, kills: 0, hist: [],
  };
  it.typeName = partsName(o.base, o.material, parts);
  it.name = o.name || (R.id >= 3 ? `${rng.pick(EPIC_PREFIX)} ${rng.pick(EPIC_SUFFIX)}` : it.typeName);
  it.value = Math.round((B.atk + B.def + B.hp / 3 + 2 + ba + bd + bh / 3) * k * 3);
  return it;
}
// itens antigos (sem partes) ganham partes padrão
export function ensureParts(it) { if (it && !it.parts) { it.parts = pickParts(it.base, it.material, 2).parts; } if (it) { if (it.dur === undefined) it.dur = 100; if (!it.hist) it.hist = []; if (!it.kills) it.kills = 0; } return it; }
export function itemPower(it) { return it ? (it.atk * 1.2 + it.def + it.hp / 4) * durFactor(it) : 0; }

// ---------- desgaste ----------
// abaixo de 50% de integridade o item perde eficiência; em 0 ele quebra
export function durFactor(it) { const d = it.dur ?? 100; return it.broken ? 0 : d >= 50 ? 1 : 0.55 + d * 0.009; }
export function wearItem(it, amt) {
  if (!it || it.broken) return false;
  const M = MATERIALS[it.material] || MATERIALS.ferro;
  it.dur = Math.max(0, (it.dur ?? 100) - amt / (1 + (M.tier - 1) * 0.3) / (1 + (it.rarity || 0) * 0.25));
  if (it.dur <= 0) { it.broken = true; return true; }
  return false;
}
export function itemHist(it, date, text) { (it.hist || (it.hist = [])).unshift({ d: date, t: text }); if (it.hist.length > 10) it.hist.pop(); }

// ---------- itens com história: abates dão nomes ----------
const EPI = {
  w: [[5, [['o Sedento', 'a Sedenta'], ['o Implacável', 'a Implacável'], ['o Faminto', 'a Faminta'], ['o Temido', 'a Temida']]],
      [15, [['o Bebedor-de-Sangue', 'a Bebedora-de-Sangue'], ['o Ceifador', 'a Ceifadora'], ['o Quebra-Escudos', 'a Quebra-Escudos'], ['o Fazedor-de-Viúvas', 'a Fazedora-de-Viúvas']]],
      [35, [['o Ceifa-Almas', 'a Ceifa-Almas'], ['o Fim-dos-Reis', 'a Fim-dos-Reis'], ['o Último Suspiro', 'a do Último Suspiro'], ['o Arauto da Morte', 'a Arauta da Morte']]]],
  a: [[60, [['o Marcado', 'a Marcada'], ['o Fiel', 'a Fiel'], ['o Resistente', 'a Resistente']]],
      [180, [['o Inquebrável', 'a Inquebrável'], ['o Muro Vivo', 'a Muralha Viva'], ['o Guardião', 'a Guardiã']]]],
};
const fem = it => /a$/i.test((it.typeName || it.name || '').split(/[ ,]/)[0]);
function setEpithet(it, ep) {
  if (!it.baseName) it.baseName = it.name;
  it.epithet = ep;
  it.name = `${it.baseName}, ${ep}`;
}
// registra um abate na arma; retorna o novo epíteto se ela ganhou fama
export function recordKill(it, victim, killer, date) {
  if (!it || it.slot !== 'weapon') return null;
  it.kills = (it.kills || 0) + 1;
  if (victim.race === 'zombie') it.undead = (it.undead || 0) + 1;
  const vname = victim.isPerson ? victim.fullName : (victim.name || 'uma fera');
  if (victim.species === 'dragon') itemHist(it, date, `Matou o dragão nas mãos de ${killer.name}`);
  else if (it.kills === 1) itemHist(it, date, `Primeiro sangue: ${vname} (por ${killer.name})`);
  else if (victim.isPerson && ((victim.level || 1) >= 8 || victim.role === 'king' || victim.chosen)) itemHist(it, date, `Abateu ${vname}${victim.role === 'king' ? ', um(a) soberano(a)' : ''}`);
  const f = fem(it) ? 1 : 0;
  let ep = null, tier = it.epTier || 0;
  if (victim.species === 'dragon' && !it.dragon) { it.dragon = true; ep = f ? 'a Mata-Dragões' : 'o Mata-Dragões'; tier = Math.max(tier, 2); }
  else if (it.undead === 10 && !it.epithet) ep = f ? 'a Matadora-de-Mortos' : 'o Matador-de-Mortos';
  else for (let t = EPI.w.length - 1; t >= 0; t--) if (it.kills >= EPI.w[t][0] && tier < t + 1) { ep = rng.pick(EPI.w[t][1])[f]; tier = t + 1; break; }
  if (!ep) return null;
  const up = tier - (it.epTier || 0);
  it.epTier = tier;
  for (let i = 0; i < up; i++) { it.atk = Math.round(it.atk * 1.1 * 10) / 10; if (it.rarity < 4 && tier >= 2) it.rarity++; }
  setEpithet(it, ep);
  itemHist(it, date, `Ficou conhecid${f ? 'a' : 'o'} como "${ep}" após ${it.kills} abates`);
  return ep;
}
// armaduras e escudos ganham fama por golpes aguentados
export function recordGuard(it, date) {
  if (!it || it.slot === 'weapon' || it.slot === 'trinket') return null;
  it.guards = (it.guards || 0) + 1;
  const tier = it.epTier || 0;
  for (let t = EPI.a.length - 1; t >= 0; t--) if (it.guards >= EPI.a[t][0] && tier < t + 1) {
    const ep = rng.pick(EPI.a[t][1])[fem(it) ? 1 : 0];
    it.epTier = t + 1; it.def = Math.round(it.def * 1.1 * 10) / 10; if (t >= 1 && it.rarity < 4) it.rarity++;
    setEpithet(it, ep);
    itemHist(it, date, `Aguentou ${it.guards} golpes e ficou conhecid${fem(it) ? 'a' : 'o'} como "${ep}"`);
    return ep;
  }
  return null;
}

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
  for (const s of SLOTS) { const it = u.equip?.[s]; if (it) { const f = durFactor(it); atk += it.atk * f; def += it.def * f; hp += it.hp * f; } }
  return { atk, def, hp, lvl: u.level || 1 };
}
// vida máxima depende de base + nível + equipamento
export function refreshMaxHp(u) {
  if (!u.isPerson) return;
  const st = stats(u);
  const old = u.maxHp;
  u.maxHp = Math.round((u.baseHp || 40) + (u.level - 1) * 4 + st.hp + (u.chosen ? 90 + u.level * 6 + (u.ascension || 0) * 40 : 0));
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
  if (it.owner !== u.id && u.fullName) { if (it.owner) itemHist(it, u._gref ? u._gref.dateShort() : '', `Passou para ${u.fullName}`); it.owner = u.id; }
  syncGear(u); refreshMaxHp(u);
  return old;
}
export function unequip(u, slot) { const it = u.equip?.[slot]; if (it) { delete u.equip[slot]; syncGear(u); refreshMaxHp(u); } return it || null; }

// adiciona experiência; retorna número de níveis ganhos
export function addXp(u, amt, g) {
  if (!u.isPerson || u.race === 'zombie') return 0;
  ensureRpg(u);
  if (u.chosen) amt *= 2;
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
