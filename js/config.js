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
};
export const OBJ_NAMES = ['', 'Carvalho', 'Pinheiro', 'Palmeira', 'Arbusto de frutas', 'Rocha', 'Minério de ferro', 'Veio de ouro', 'Plantação', 'Muda', 'Toco', 'Construção', 'Túmulo', 'Flores', 'Cacto'];
export const isTree = o => o === O.OAK || o === O.PINE || o === O.PALM;
export const OBJ_BLOCKS = o => o === O.ROCK || o === O.IRON || o === O.GOLD || o === O.BUILDING;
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
};

export const RACES = {
  human: { name: 'Humanos', plural: 'Humanos', life: [55, 80], speed: 1, str: 1, fert: 1, color: '#e0b070' },
  elf:   { name: 'Elfos',   plural: 'Elfos',   life: [120, 200], speed: 1.08, str: 0.9, fert: 0.6, color: '#9be3b0' },
  orc:   { name: 'Orcs',    plural: 'Orcs',    life: [40, 60], speed: 0.97, str: 1.3, fert: 1.3, color: '#6c9b3a' },
  skeleton: { name: 'Esqueletos', life: [9999, 9999], speed: 0.85, str: 0.9, fert: 0 },
  bandit: { name: 'Bandidos', life: [55, 75], speed: 1, str: 1, fert: 0 },
};

export const SKILLS = ['combate', 'construção', 'corte', 'mineração', 'agricultura', 'caça', 'social', 'forja'];
export const SKILL_LABEL = { combate: 'Combate', 'construção': 'Construção', corte: 'Lenhador', 'mineração': 'Mineração', agricultura: 'Agricultura', 'caça': 'Caça', social: 'Social', forja: 'Ferraria' };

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

export const RES_NAMES = { food: 'Comida', wood: 'Madeira', stone: 'Pedra', iron: 'Ferro', gold: 'Ouro' };
export const RES_ICON = { food: 'food', wood: 'wood', stone: 'stone', iron: 'iron', gold: 'gold' };
