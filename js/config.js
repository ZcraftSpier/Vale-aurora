// Constantes do jogo
export const TILE = 32;
export const CHUNK = 16; // tiles por chunk de renderização

export const TICKS_PER_SEC = 20;
export const HT = TILE / 2;           // centro do tile
export const FT = Math.round(TILE * 0.72); // pés dentro do tile
export const DAY_TICKS = 1200;          // 1 dia = 60s em 1x
export const DAYS_PER_SEASON = 3;
export const SEASONS = ['Primavera', 'Verão', 'Outono', 'Inverno'];
export const YEAR_DAYS = DAYS_PER_SEASON * 4;

// Tipos de terreno
export const T = {
  DEEP: 0, WATER: 1, SAND: 2, GRASS: 3, FOREST: 4, DRY: 5, SNOW: 6,
  HILL: 7, MOUNTAIN: 8, SWAMP: 9, FARM: 10, ROAD: 11, FLOOR: 12, ASH: 13, LAVA: 14,
};
export const TILE_NAMES = ['Mar profundo', 'Água rasa', 'Areia', 'Pradaria', 'Floresta', 'Savana', 'Neve', 'Colinas', 'Montanha', 'Pântano', 'Campo cultivado', 'Estrada', 'Piso', 'Cinzas', 'Lava'];
// custo de movimento (0 = intransponível)
export const TILE_COST = [0, 0, 1.3, 1, 1.25, 1, 1.5, 1.6, 0, 2.2, 1.1, 0.7, 1, 1.1, 0];
export const isWater = t => t === T.DEEP || t === T.WATER;
export const BUILDABLE = new Set([T.SAND, T.GRASS, T.FOREST, T.DRY, T.SNOW, T.HILL, T.ROAD, T.ASH]);

// Objetos sobre tiles
export const O = {
  NONE: 0, OAK: 1, PINE: 2, PALM: 3, BUSH: 4, ROCK: 5, IRON: 6, GOLD: 7,
  CROP: 8, SAPLING: 9, STUMP: 10, BUILDING: 11, GRAVE: 12, FLOWER: 13, CACTUS: 14,
  COPPER: 15, TIN: 16, COAL: 17, SILVER: 18, GEMS: 19, MITHRIL: 20, ADAMANT: 21, ARCANE: 22, STATUE: 23,
};
// minérios: recurso que rendem, quantidade, resistência e cores do veio (escuro, claro, brilho)
export const ORES = {
  [O.IRON]:    { res: 'iron',    name: 'Minério de ferro',    amt: 5, hp: 5, c: ['#7a3c1c', '#c9733a', '#e8a070'] },
  [O.GOLD]:    { res: 'gold',    name: 'Veio de ouro',        amt: 2, hp: 3, c: ['#b07a18', '#ffd23f', '#fff6c0'] },
  [O.COPPER]:  { res: 'copper',  name: 'Minério de cobre',    amt: 5, hp: 4, c: ['#7a3a1a', '#e0884a', '#ffc090'] },
  [O.TIN]:     { res: 'tin',     name: 'Minério de estanho',  amt: 4, hp: 4, c: ['#5a6068', '#b8c0c8', '#eef2f6'] },
  [O.COAL]:    { res: 'coal',    name: 'Veio de carvão',      amt: 6, hp: 4, c: ['#121214', '#2e2e34', '#5a5a66'] },
  [O.SILVER]:  { res: 'silver',  name: 'Veio de prata',       amt: 3, hp: 5, c: ['#6a7078', '#dde4ec', '#ffffff'] },
  [O.GEMS]:    { res: 'gems',    name: 'Veio de gemas',       amt: 2, hp: 6, c: ['#6a1a3a', '#e0306a', '#7fd0ff'], gem: true },
  [O.MITHRIL]: { res: 'mithril', name: 'Veio de mitril',      amt: 2, hp: 8, c: ['#1a5a7a', '#7fe0ff', '#e8ffff'], glow: '#7fe0ff' },
  [O.ADAMANT]: { res: 'adamant', name: 'Veio de adamantina',  amt: 1, hp: 10, c: ['#4a0c1c', '#d0284a', '#ff9aaa'], glow: '#ff4a6a' },
  [O.ARCANE]:  { res: 'arcane',  name: 'Cristal arcano',      amt: 2, hp: 5, c: ['#2a2a8a', '#8a7aff', '#e0d8ff'], glow: '#a08aff', crystal: true },
};
export const isOre = o => !!ORES[o];
export const OBJ_NAMES = ['', 'Carvalho', 'Pinheiro', 'Palmeira', 'Arbusto de frutas', 'Rocha', 'Minério de ferro', 'Veio de ouro', 'Plantação', 'Muda', 'Toco', 'Construção', 'Túmulo', 'Flores', 'Cacto', 'Minério de cobre', 'Minério de estanho', 'Veio de carvão', 'Veio de prata', 'Veio de gemas', 'Veio de mitril', 'Veio de adamantina', 'Cristal arcano', 'Estátua de um herói'];
export const isTree = o => o === O.OAK || o === O.PINE || o === O.PALM;
export const OBJ_BLOCKS = o => o === O.ROCK || o === O.BUILDING || (o >= 15 && o <= 23) || o === O.IRON || o === O.GOLD;
export const OBJ_SLOW = o => (isTree(o) || o === O.CACTUS ? 1.6 : 1);

// Construções
export const BUILDINGS = {
  hall:     { name: 'Salão do Reino', w: 4, h: 3, cost: { wood: 30, stone: 25 }, work: 260, hp: 600, beds: 2 },
  house:    { name: 'Casa',          w: 3, h: 2, cost: { wood: 22 },             work: 110, hp: 220, beds: 3 },
  storage:  { name: 'Armazém',       w: 3, h: 2, cost: { wood: 18 },             work: 80,  hp: 200 },
  farm:     { name: 'Fazenda',       w: 5, h: 4, cost: {},                        work: 30,  hp: 60, field: true },
  barracks: { name: 'Quartel',       w: 4, h: 3, cost: { wood: 30, stone: 30 },  work: 220, hp: 450, beds: 4 },
  smithy:   { name: 'Ferraria',      w: 3, h: 2, cost: { wood: 20, stone: 25 },  work: 160, hp: 260 },
  tavern:   { name: 'Taverna',       w: 4, h: 2, cost: { wood: 35, stone: 10 },  work: 170, hp: 260 },
  temple:   { name: 'Templo',        w: 3, h: 3, cost: { stone: 40, gold: 2 },   work: 240, hp: 380 },
  tower:    { name: 'Torre de Vigia',w: 2, h: 2, cost: { wood: 10, stone: 30 },  work: 150, hp: 400 },
  arcane:   { name: 'Torre Arcana',  w: 2, h: 2, cost: { wood: 20, stone: 35, arcane: 3 }, work: 200, hp: 420 },
};

export const RACES = {
  human: { name: 'Humanos', plural: 'Humanos', life: [55, 80], speed: 1, str: 1, fert: 1, color: '#e0b070' },
  elf:   { name: 'Elfos',   plural: 'Elfos',   life: [120, 200], speed: 1.08, str: 0.9, fert: 0.6, color: '#9be3b0' },
  orc:   { name: 'Orcs',    plural: 'Orcs',    life: [40, 60], speed: 0.97, str: 1.3, fert: 1.3, color: '#6c9b3a' },
  dwarf: { name: 'Anões',   plural: 'Anões',   life: [150, 250], speed: 0.86, str: 1.15, fert: 0.55, color: '#c08a5a' },
  lizard: { name: 'Povo-Lagarto', plural: 'Povo-Lagarto', life: [45, 70], speed: 1.05, str: 1.05, fert: 1.2, color: '#5aa06a' },
  skeleton: { name: 'Esqueletos', life: [9999, 9999], speed: 0.85, str: 0.9, fert: 0 },
  bandit: { name: 'Bandidos', life: [55, 75], speed: 1, str: 1, fert: 0 },
};

export const SKILLS = ['combate', 'construção', 'corte', 'mineração', 'agricultura', 'caça', 'social', 'forja', 'magia'];
export const SKILL_LABEL = { combate: 'Combate', 'construção': 'Construção', corte: 'Lenhador', 'mineração': 'Mineração', magia: 'Magia', agricultura: 'Agricultura', 'caça': 'Caça', social: 'Social', forja: 'Ferraria' };

export const TRAITS = {
  trabalhador: { name: 'Trabalhador', desc: '+30% velocidade de trabalho', opp: 'preguicoso' },
  preguicoso:  { name: 'Preguiçoso', desc: '-30% velocidade de trabalho', opp: 'trabalhador' },
  corajoso:    { name: 'Corajoso', desc: 'Nunca foge de uma luta', opp: 'covarde' },
  covarde:     { name: 'Covarde', desc: 'Foge cedo de combates', opp: 'corajoso' },
  gentil:      { name: 'Gentil', desc: 'Faz amigos com facilidade', opp: 'agressivo' },
  agressivo:   { name: 'Agressivo', desc: 'Briga mais e luta melhor', opp: 'gentil' },
  glutao:      { name: 'Glutão', desc: 'Sente fome mais rápido' },
  robusto:     { name: 'Robusto', desc: '+40% vida máxima', opp: 'fragil' },
  fragil:      { name: 'Frágil', desc: '-30% vida máxima', opp: 'robusto' },
  otimista:    { name: 'Otimista', desc: '+8 de humor', opp: 'pessimista' },
  pessimista:  { name: 'Pessimista', desc: '-8 de humor', opp: 'otimista' },
  ambicioso:   { name: 'Ambicioso', desc: 'Sonha com a coroa; pode se rebelar' },
  belo:        { name: 'Belo', desc: 'Os outros gostam mais dele(a)' },
  devoto:      { name: 'Devoto', desc: 'Encontra paz no templo; abençoado com mais força' },
};

export const RES_NAMES = { food: 'Comida', wood: 'Madeira', stone: 'Pedra', iron: 'Ferro', gold: 'Ouro', copper: 'Cobre', tin: 'Estanho', coal: 'Carvão', silver: 'Prata', gems: 'Gemas', mithril: 'Mitril', adamant: 'Adamantina', arcane: 'Cristal arcano' };
export const RES_ICON = { food: 'food', wood: 'wood', stone: 'stone', iron: 'iron', gold: 'gold', copper: 'ore:copper', tin: 'ore:tin', coal: 'ore:coal', silver: 'ore:silver', gems: 'ore:gems', mithril: 'ore:mithril', adamant: 'ore:adamant', arcane: 'ore:arcane' };
export const ORE_RES = ['copper', 'tin', 'coal', 'silver', 'gems', 'mithril', 'adamant', 'arcane'];
