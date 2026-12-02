// Ícones em pixel art (sem emojis). Desenhados em 16x16 e ampliados sem suavização.
import { painter, ObjArt, BuildingArt, TileArt, AnimalArt, makeFlames, makeCrown, canvas } from './art.js';
import { O, T, TILE, ORES } from './config.js';
import { chars3d, specFor } from './chars3d.js';
import { MATERIALS, RARITY, gemColor } from './items.js';

const OUT = '#1a1410';
const cache = new Map();
const urlCache = new Map();
let objArt, bldArt, tileArt, animalArt;

// desenha a partir de um mapa ASCII
function ascii(rows, pal) {
  const h = rows.length, w = rows[0].length;
  return painter(w, h, (px) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const ch = rows[y][x]; if (pal[ch]) px(x, y, pal[ch]); }
  });
}
// ajusta um sprite dentro de um quadrado 16x16 (ou maior), centralizado
function fit(src, size = 16, pad = 0, crop = null) {
  const c = canvas(size, size), ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const sx = crop ? crop[0] : 0, sy = crop ? crop[1] : 0, sw = crop ? crop[2] : src.width, sh = crop ? crop[3] : src.height;
  const s = Math.min((size - pad * 2) / sw, (size - pad * 2) / sh);
  const w = Math.round(sw * s), h = Math.round(sh * s);
  ctx.drawImage(src, sx, sy, sw, sh, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
  return c;
}

const A = {
  dungeon: [
    '................', '.....oooooo.....', '...ooGGGGGGoo...', '..oGGggggggGGo..', '.oGgGoooooogGGo.', '.oGgo......ogGo.', 'oGgo..oooo..ogGo', 'oGgo.o....o.ogGo', 'oGgo.o.ss.o.ogGo', 'oGgo.o.ss.o.ogGo', 'oGgo.oSSSSo.ogGo', 'oGgooSSSSSSoogGo', 'oGGGGGGGGGGGGGGo', 'oooooooooooooooo', '................', '................'], dungeonPal: { o: OUT, G: '#8a8478', g: '#5c5850', s: '#ff5a3a', S: '#3a2a24' },
  inspect: [
    '................',
    '....oooooo......',
    '...oWWWWWWo.....',
    '..oWwbbbbbWo....',
    '..oWbbbbbbWo....',
    '..oWbbbbbbWo....',
    '..oWbbbbbbWo....',
    '..oWbbbbbbWo....',
    '...oWWWWWWo.....',
    '....ooooooHo....',
    '..........HHo...',
    '...........HHo..',
    '............HHo.',
    '.............Ho.',
    '..............o.',
    '................'], inspectPal: { o: OUT, W: '#c9a24a', w: '#ffffff', b: '#7fb2e0', H: '#6b4426' },
  bolt: [
    '................',
    '.........ooo....',
    '........oYYo....',
    '.......oYYo.....',
    '......oYYo......',
    '.....oYYo.......',
    '....oYYYooo.....',
    '...oYYYYYYo.....',
    '...ooooYYo......',
    '......oYo.......',
    '.....oYo........',
    '....oYo.........',
    '...oYo..........',
    '...oo...........',
    '................',
    '................'], boltPal: { o: OUT, Y: '#ffd23f' },
  mountain: [
    '................',
    '................',
    '.......o........',
    '......oWo.......',
    '.....oWWWo......',
    '....oWWgWWo..o..',
    '....ogggggo.oWo.',
    '...oggggdggoggo.',
    '..ogggdddggggggo',
    '..oggddddddggddo',
    '.oggdddddddddddo',
    '.ogddddddddddddo',
    'oooooooooooooooo',
    '................',
    '................',
    '................'], mountainPal: { o: OUT, W: '#f4f8fb', g: '#9a9ea5', d: '#6c7077' },
  castle: [
    '................',
    '..o.o.o..o.o.o..',
    '..ooooo..ooooo..',
    '..oGGGo..oGGGo..',
    '..oGGGooooGGGo..',
    '..oGGGGGGGGGGo..',
    '..oGGGGooGGGGo..',
    '..oGGGGooGGGGo..',
    '..oGGGGGGGGGGo..',
    '..oGGGoooGGGGo..',
    '..oGGoBBBoGGGo..',
    '..oGGoBBBoGGGo..',
    '..oooooooooooo..',
    '................',
    '................',
    '................'], castlePal: { o: OUT, G: '#a9adb3', B: '#6b4426' },
  scroll: [
    '................',
    '..oooooooooo....',
    '.oPPPPPPPPPPo...',
    '.oPooooooooPo...',
    '..oPPPPPPPPo....',
    '..oPlllllPPo....',
    '..oPPPPPPPPo....',
    '..oPllllllPo....',
    '..oPPPPPPPPo....',
    '..oPlllllPPo....',
    '..oPPPPPPPPo....',
    '.oPooooooooPo...',
    '.oPPPPPPPPPPo...',
    '..oooooooooo....',
    '................',
    '................'], scrollPal: { o: OUT, P: '#f1e2b8', l: '#8a6a40' },
  map: [
    '................',
    '.oooooooooooooo.',
    '.oGGBBBGGGGSSSo.',
    '.oGBBBGGGGGSSSo.',
    '.oBBBGGgGGGSSGo.',
    '.oBBGGgggGGGGGo.',
    '.oBGGGgggGGrGGo.',
    '.oGGGGGGGGrGGGo.',
    '.oGGSSGGGrGGGGo.',
    '.oGSSSGGrGGBBBo.',
    '.oGGSGGGGGBBBBo.',
    '.oooooooooooooo.',
    '................',
    '................',
    '................',
    '................'], mapPal: { o: OUT, G: '#6cb855', B: '#4a8fd0', S: '#e3cf8f', g: '#2f7a33', r: '#d0302a' },
  pause: [
    '................', '................', '................',
    '....ooo..ooo....', '....oWo..oWo....', '....oWo..oWo....', '....oWo..oWo....', '....oWo..oWo....', '....oWo..oWo....', '....oWo..oWo....', '....oWo..oWo....', '....ooo..ooo....',
    '................', '................', '................', '................'], pausePal: { o: OUT, W: '#ece6d6' },
  menu: [
    '................', '................', '................',
    '..oooooooooooo..', '..oWWWWWWWWWWo..', '..oooooooooooo..', '................',
    '..oooooooooooo..', '..oWWWWWWWWWWo..', '..oooooooooooo..', '................',
    '..oooooooooooo..', '..oWWWWWWWWWWo..', '..oooooooooooo..', '................', '................'], menuPal: { o: OUT, W: '#ece6d6' },
  close: [
    '................', '................', '..oo........oo..', '..oWo......oWo..', '...oWo....oWo...', '....oWo..oWo....', '.....oWooWo.....', '......oWWo......', '......oWWo......', '.....oWooWo.....', '....oWo..oWo....', '...oWo....oWo...', '..oWo......oWo..', '..oo........oo..', '................', '................'], closePal: { o: OUT, W: '#ece6d6' },
  sun: [
    '................', '.......Y........', '...Y...Y...Y....', '....Y.....Y.....', '......ooo.......', '.....oYYYo......', '.YY.oYYWYYo.YY..', '....oYYYYYo.....', '....oYYYYYo.....', '.....oYYYo......', '......ooo.......', '....Y.....Y.....', '...Y...Y...Y....', '.......Y........', '................', '................'], sunPal: { o: '#e08a1e', Y: '#ffd23f', W: '#fff6c0' },
  moon: [
    '................', '................', '.....oooo.......', '....oMMMo.......', '...oMMMo........', '..oMMMo.........', '..oMMMo.....s...', '..oMMMo.........', '..oMMMMo........', '..oMMMMMooo.....', '...oMMMMMMMo....', '....oMMMMMo..s..', '.....ooooo......', '................', '..s.............', '................'], moonPal: { o: '#8a8a6a', M: '#f2ecc0', s: '#ffffff' },
  dawn: [
    '................', '................', '................', '................', '.......Y........', '...Y.......Y....', '......ooo.......', '.....oYYYo......', '.YY.oYYWYYo.YY..', '....oYYYYYo.....', 'hhhhhhhhhhhhhhhh', 'HHHHHHHHHHHHHHHH', 'hhhhhhhhhhhhhhhh', '................', '................', '................'], dawnPal: { o: '#e08a1e', Y: '#ffb02e', W: '#fff6c0', h: '#7a5a8a', H: '#e8846a' },
  cloud: [
    '................', '................', '................', '.....oooo.......', '....oWWWWo.ooo..', '..oooWWWWWoWWWo.', '.oWWWWWWWWWWWWWo', '.oWWWWWWWWWWWWWo', '.oGGGGGGGGGGGGGo', '..ooooooooooooo.', '................', '................', '................', '................', '................', '................'], cloudPal: { o: '#5a6070', W: '#e6eaf0', G: '#b0b8c6' },
  rain: [
    '................', '.....oooo.......', '....oWWWWo.ooo..', '..oooWWWWWoWWWo.', '.oWWWWWWWWWWWWWo', '.oWWWWWWWWWWWWWo', '.oGGGGGGGGGGGGGo', '..ooooooooooooo.', '................', '...b...b...b....', '..b...b...b.....', '................', '....b...b...b...', '...b...b...b....', '................', '................'], rainPal: { o: '#5a6070', W: '#c6ccd6', G: '#8e96a6', b: '#5a9edc' },
  storm: [
    '................', '.....oooo.......', '....oWWWWo.ooo..', '..oooWWWWWoWWWo.', '.oWWWWWWWWWWWWWo', '.oWWWWWWWWWWWWWo', '.oGGGGGGGGGGGGGo', '..oooooooYooooo.', '........YY......', '...b...YY...b...', '..b...YYYY.b....', '........YY......', '....b..YY...b...', '...b...Y....b...', '................', '................'], stormPal: { o: '#3a404e', W: '#8e96a6', G: '#5e6676', b: '#5a9edc', Y: '#ffd23f' },
  snow: [
    '................', '.....oooo.......', '....oWWWWo.ooo..', '..oooWWWWWoWWWo.', '.oWWWWWWWWWWWWWo', '.oWWWWWWWWWWWWWo', '.oGGGGGGGGGGGGGo', '..ooooooooooooo.', '................', '...w....w....w..', '..www..www..www.', '...w....w....w..', '................', '.....w....w.....', '....www..www....', '.....w....w.....'], snowPal: { o: '#5a6070', W: '#e6eaf0', G: '#b0b8c6', w: '#ffffff' },
  meteor: [
    '................', 'Y...............', '.YY.............', '..YYr...........', '...YYrr.........', '....YYrr........', '.....YYrrr......', '.......ooooo....', '......oBBbBBo...', '.....oBbBBBBBo..', '.....oBBBBbBBo..', '.....oBBbBBBBo..', '......oBBBBBo...', '.......ooooo....', '................', '................'], meteorPal: { o: OUT, Y: '#ffe680', r: '#f07a1e', B: '#6a5a50', b: '#e8541c' },
  sparkle: [
    '................', '.......Y........', '.......Y........', '......YWY.......', '..Y...YWY...Y...', '.....YWWWY......', 'YYYYYWWWWWYYYYY.', '.....YWWWY......', '..Y...YWY...Y...', '......YWY.......', '.......Y........', '.......Y.....Y..', '............YWY.', '.............Y..', '................', '................'], sparklePal: { Y: '#ffd23f', W: '#fff6c0' },
  plague: [
    '................', '.....oooooo.....', '....oGGGGGGo....', '...oGGGGGGGGo...', '...oGooGGooGo...', '...oGooGGooGo...', '...oGGGGGGGGo...', '....oGGooGGo....', '.....oGGGGo.....', '.....oGoGoo.....', '......oooo......', '..g.........g...', '.g.g...g...g.g..', '......g.g.......', '................', '................'], plaguePal: { o: OUT, G: '#9ad06a', g: '#6cc25a' },
  smite: [
    '......oWWo......', '......oWWo......', '......oWWo......', '......oWWo......', '......oWWo......', '......oWWo......', '......oWWo......', '....ooWWWWoo....', '....oWWWWWWo....', '.....oWWWWo.....', '......oWWo......', '.......oo.......', '..Y....Y....Y...', '...Y.......Y....', '.YYYY.YYY.YYYY..', '................'], smitePal: { o: '#c9a24a', W: '#fff6c0', Y: '#ffd23f' },
  up: [
    '................', '.......oo.......', '......oGGo......', '.....oGGGGo.....', '....oGGGGGGo....', '...oooGGGGooo...', '.....oGGGGo.....', '.....oGGGGo.....', '.....oGGGGo.....', '.....oooooo.....', '................', '.oooooooooooooo.', '.oBBBBBBBBBBBBo.', '.oddddddddddddo.', '.oooooooooooooo.', '................'], upPal: { o: OUT, G: '#7cd06a', B: '#8b7a62', d: '#6a5c48' },
  down: [
    '................', '.....oooooo.....', '.....oBBBBo.....', '.....oBBBBo.....', '.....oBBBBo.....', '...oooBBBBooo...', '....oBBBBBBo....', '.....oBBBBo.....', '......oBBo......', '.......oo.......', '................', '.ww..ww..ww..ww.', 'w..ww..ww..ww..w', '.WWWWWWWWWWWWWW.', '.WWWWWWWWWWWWWW.', '................'], downPal: { o: OUT, B: '#5a9edc', w: '#bfe0ff', W: '#2f6fb0' },
  swords: [
    'oo............oo', 'oWo..........oWo', '.oWo........oWo.', '..oWo......oWo..', '...oWo....oWo...', '....oWo..oWo....', '.....oWooWo.....', '......oWWo......', '......oWWo......', '.....oWooWo.....', '...ooHo..oHoo...', '...oGHo..oHGo...', '..oHoo....ooHo..', '.oHo........oHo.', '.oo..........oo.', '................'], swordsPal: { o: OUT, W: '#d8dde2', H: '#6b4426', G: '#ffd23f' },
  flag: [
    '................', '..oo............', '..oPoooooooo....', '..oPWWWWWWWWo...', '..oPWWWWWWWWWo..', '..oPWWWWWWWWo...', '..oPWWWWWWWWWo..', '..oPWWWWWWWWo...', '..oPoooooooo....', '..oPo...........', '..oPo...........', '..oPo...........', '..oPo...........', '..oPo...........', '.oooooo.........', '................'], flagPal: { o: OUT, P: '#8a6436', W: '#ffffff' },
  chest: [
    '................', '................', '...oooooooooo...', '..oBBBBBBBBBBo..', '.oBbbbbbbbbbbBo.', '.oBbbbbbbbbbbBo.', '.oGGGGGGGGGGGGo.', '.oBBBBBYYBBBBBo.', '.obbbbbYYbbbbbo.', '.obbbbbbbbbbbbo.', '.obbbbbbbbbbbbo.', '.oGGGGGGGGGGGGo.', '.oooooooooooooo.', '................', '................', '................'], chestPal: { o: OUT, B: '#8a5a30', b: '#6b4426', G: '#c9a24a', Y: '#ffe680' },
  spiral: [
    '................', '....oooooooo....', '...oPPPPPPPPo...', '..oPooooooooPo..', '..oPoPPPPPPoPo..', '..oPoPooooPoPo..', '..oPoPoPPoPoPo..', '..oPoPoPooPoPo..', '..oPoPoooPPoPo..', '..oPoPPPPPooPo..', '..oPooooooPPo...', '..oPPPPPPPPo....', '...oooooooo.....', '................', '................', '................'], spiralPal: { o: '#3a1a5a', P: '#b06aff' },
  heart: [
    '................', '................', '..ooo....ooo....', '.oRRRo..oRRRo...', 'oRWRRRooRRRRRo..', 'oRWRRRRRRRRRRo..', 'oRRRRRRRRRRRRo..', '.oRRRRRRRRRRo...', '..oRRRRRRRRo....', '...oRRRRRRo.....', '....oRRRRo......', '.....oRRo.......', '......oo........', '................', '................', '................'], heartPal: { o: '#5a0a14', R: '#e0304a', W: '#ffb0bc' },
  ring: [
    '................', '......oo........', '.....oDDo.......', '......oo........', '....oooooo......', '...oYYYYYYo.....', '..oYo....oYo....', '..oYo....oYo....', '..oYo....oYo....', '..oYo....oYo....', '...oYYYYYYo.....', '....oooooo......', '................', '................', '................', '................'], ringPal: { o: '#7a5010', Y: '#ffd23f', D: '#bfe8ff' },
  skull: [
    '................', '....oooooooo....', '...oWWWWWWWWo...', '..oWWWWWWWWWWo..', '..oWWWWWWWWWWo..', '..oWooWWWWooWo..', '..oWooWWWWooWo..', '..oWWWWooWWWWo..', '...oWWWWWWWWo...', '....oWoWoWWo....', '....oWWWWWWo....', '.....oooooo.....', '................', '................', '................', '................'], skullPal: { o: OUT, W: '#ece6d6' },
  zzz: [
    '................', '.........ooooo..', '.........oWWWo..', '...........oWo..', '..........oWo...', '.........oWWWo..', '.........ooooo..', '..oooooo........', '..oWWWWo........', '.....oWo........', '....oWo.........', '...oWo..........', '..oWWWWo........', '..oooooo........', '................', '................'], zzzPal: { o: '#2a3a6a', W: '#bfd4ff' },
  speech: [
    '................', '..oooooooooooo..', '.oWWWWWWWWWWWWo.', '.oWWWWWWWWWWWWo.', '.oWWoWWoWWoWWWo.', '.oWWWWWWWWWWWWo.', '.oWWWWWWWWWWWWo.', '..ooooWWoooooo..', '.....oWo........', '.....oo.........', '................', '................', '................', '................', '................', '................'], speechPal: { o: OUT, W: '#ffffff' },
  laugh: [
    '................', '....oooooo......', '...oYYYYYYo.....', '..oYYYYYYYYo....', '..oYoYYYYoYo....', '..oYYYYYYYYo....', '..oYoooooooo....', '..oYoRRRRRoo....', '...oYoooooo.....', '....oooooo......', '................', '................', '................', '................', '................', '................'], laughPal: { o: OUT, Y: '#ffd23f', R: '#c0303a' },
  anger: [
    '................', '..oo....oo......', '.oRRo..oRRo.....', '..oRRooRRo......', '...oRRRRo.......', 'oo.oRRRRo.oo....', 'oRRRRooRRRRo....', '.oooo..oooo.....', 'oRRRRooRRRRo....', 'oo.oRRRRo.oo....', '...oRRRRo.......', '..oRRooRRo......', '.oRRo..oRRo.....', '..oo....oo......', '................', '................'], angerPal: { o: '#5a0a0a', R: '#ff4040' },
  note: [
    '................', '.......ooooo....', '.......oBBBBo...', '.......oBoooBo..', '.......oBo..oo..', '.......oBo......', '.......oBo......', '.......oBo......', '....oooBBo......', '...oBBBBBo......', '...oBBBBo.......', '....oooo........', '................', '................', '................', '................'], notePal: { o: OUT, B: '#2a2a4a' },
  fish: [
    '................', '................', '................', '.....ooooo......', '..o.oBBBBBo.....', '.oBoBBBBBWBo....', '.oBBBBBBBBBBo...', '.oBBBbbbbbBo....', '.oBoobbbbbo.....', '..o..ooooo......', '................', '................', '................', '................', '................', '................'], fishPal: { o: '#1a3a5a', B: '#6ab0e0', b: '#bfe0ff', W: '#000' },
  alert: [
    '................', '.......oo.......', '......oYYo......', '......oYYo......', '.....oYooYo.....', '.....oYooYo.....', '....oYYooYYo....', '....oYYooYYo....', '...oYYYooYYYo...', '...oYYYYYYYYo...', '..oYYYYooYYYYo..', '..oYYYYYYYYYYo..', '.oooooooooooooo.', '................', '................', '................'], alertPal: { o: OUT, Y: '#ffd23f' },
  leaf: [
    '................', '..........ooo...', '........ooOOo...', '......ooOOOOo...', '.....oOOOOOOo...', '....oOOoOOOo....', '...oOOOOoOOo....', '...oOOOOOoo.....', '...oOOOOOOo.....', '....oOOOOo......', '...ooooo........', '..oo............', '.oo.............', '................', '................', '................'], leafPal: { o: '#5a2a0a', O: '#e08a1e' },
  hammer: [
    '................', '....oooooo......', '...oGGGGGGo.....', '...oGGGGGGGo....', '...oooooGGGo....', '.......oHoo.....', '......oHo.......', '.....oHo........', '....oHo.........', '...oHo..........', '..oHo...........', '..oo............', '................', '................', '................', '................'], hammerPal: { o: OUT, G: '#a9adb3', H: '#8a5a30' },
  star: [
    '................', '.......oo.......', '......oYYo......', '......oYYo......', '.ooooooYYoooooo.', '.oYYYYYYYYYYYYo.', '..oYYYYYYYYYYo..', '...oYYYYYYYYo...', '....oYYYYYYo....', '...oYYYooYYYo...', '...oYYo..oYYo...', '..oYoo....ooYo..', '..oo........oo..', '................', '................', '................'], starPal: { o: '#7a5010', Y: '#ffd23f' },
  baby: [
    '................', '.....oooooo.....', '....oSSSSSSo....', '...oSSSSSSSSo...', '...oSoSSSSoSo...', '...oSSSSSSSSo...', '....oSSPPSSo....', '.....oooooo.....', '....oBBBBBBo....', '...oBBBBBBBBo...', '...oBBBBBBBBo...', '....oBBBBBBo....', '.....oooooo.....', '................', '................', '................'], babyPal: { o: OUT, S: '#f0c8a0', P: '#e08080', B: '#9ac8f0' },
  people: [
    '................', '................', '...ooo....ooo...', '..oSSSo..oSSSo..', '..oSSSo..oSSSo..', '...ooo....ooo...', '..oBBBo..oRRRo..', '.oBBBBBooRRRRRo.', '.oBBBBBooRRRRRo.', '.oBBBBBooRRRRRo.', '..oo.oo..oo.oo..', '................', '................', '................', '................', '................'], peoplePal: { o: OUT, S: '#f0c8a0', B: '#4a7ac0', R: '#c04a4a' },
  food: [
    '................', '................', '.......oooo.....', '......oMMMMo....', '.....oMMmMMMo...', '....oMMMMMmMo...', '....oMmMMMMMo...', '....oMMMMMMo....', '.....oMMMMo.....', '.....oooWo......', '........oWo.....', '.........oWWo...', '........oWWWo...', '.........ooo....', '................', '................'], foodPal: { o: OUT, M: '#b8502a', m: '#e08050', W: '#f2efe8' },
  wood: [
    '................', '................', '................', '..ooooooooooo...', '.oBBBBBBBBBBoo..', '.oBbBBBBBBBoRRo.', '.ooooooooooorRo.', '.oBBBBBBBBBoRRo.', '.oBBBBbBBBBoRro.', '.ooooooooooooo..', '..oBBBBBBBBBoRo.', '..oBBbBBBBBBRRo.', '..ooooooooooooo.', '................', '................', '................'], woodPal: { o: OUT, B: '#8a5a30', b: '#6b4426', R: '#d8b080', r: '#a87a48' },
  stone: [
    '................', '................', '................', '.....ooooo......', '....oGGGGGo.....', '...oGgGGGGGo....', '...oGGGGGgGo....', '..oooGGGGGooo...', '.oGGGooooooGGo..', 'oGgGGGo..oGGgGo.', 'oGGGGGo..oGGGGo.', '.oooooo...oooo..', '................', '................', '................', '................'], stonePal: { o: OUT, G: '#9a9ea5', g: '#c4c8ce' },
  iron: [
    '................', '................', '................', '................', '....oooooooo....', '...oWWWWWWWWo...', '..oGGGGGGGGGGo..', '.oGGGGGGGGGGGGo.', '.oddddddddddddo.', '.oooooooooooooo.', '................', '................', '................', '................', '................', '................'], ironPal: { o: OUT, W: '#d8dde2', G: '#9aa2aa', d: '#6a727a' },
  gold: [
    '................', '................', '.....oooooo.....', '....oYYYYYYo....', '...oYWYYYYYdo...', '...oYYoooYYdo...', '...oYYoYYYYdo...', '...oYYoooYYdo...', '...oYYYYoYYdo...', '...oYYoooYYdo...', '...oYYYYYYddo...', '....oddddddo....', '.....oooooo.....', '................', '................', '................'], goldPal: { o: '#5a3a08', Y: '#ffd23f', W: '#fff6c0', d: '#c08a18' },
  disk: [
    '................', '.oooooooooooo...', '.oBBWWWWWWBBBo..', '.oBBWWWWWWBBBBo.', '.oBBWWWWWWBBBBo.', '.oBBBBBBBBBBBBo.', '.oBBBBBBBBBBBBo.', '.oBBoooooooBBBo.', '.oBBoGGGGGoBBBo.', '.oBBoGGGGGoBBBo.', '.oBBoGGGGGoBBBo.', '.oooooooooooooo.', '................', '................', '................', '................'], diskPal: { o: OUT, B: '#3a6aa0', W: '#d8dde2', G: '#e6eaf0' },
  folder: [
    '................', '................', '.ooooo..........', '.oYYYYoooooooo..', '.oYYYYYYYYYYYYo.', '.oooooooooooooo.', '.oYYYYYYYYYYYYo.', '.oYYYYYYYYYYYYo.', '.oYYYYYYYYYYYYo.', '.oYYYYYYYYYYYYo.', '.oddddddddddddo.', '.oooooooooooooo.', '................', '................', '................', '................'], folderPal: { o: OUT, Y: '#e0b040', d: '#b08020' },
  speaker: [
    '................', '................', '.......oo.......', '......oGo...o...', '.....oGGo....o..', '.ooooGGGo..o..o.', '.oGGGGGGo...o.o.', '.oGGGGGGo...o.o.', '.ooooGGGo..o..o.', '.....oGGo....o..', '......oGo...o...', '.......oo.......', '................', '................', '................', '................'], speakerPal: { o: OUT, G: '#d8dde2' },
  full: [
    '................', '.ooooo....ooooo.', '.oWWWo....oWWWo.', '.oWoo......ooWo.', '.oWo........oWo.', '.oo..........oo.', '................', '................', '................', '.oo..........oo.', '.oWo........oWo.', '.oWoo......ooWo.', '.oWWWo....oWWWo.', '.ooooo....ooooo.', '................', '................'], fullPal: { o: OUT, W: '#ece6d6' },
  help: [
    '................', '.....oooooo.....', '....oYYYYYYo....', '...oYYooooYYo...', '...oYo....oYo...', '..........oYo...', '.........oYYo...', '........oYYo....', '.......oYYo.....', '.......oYo......', '.......ooo......', '.......oYo......', '.......ooo......', '................', '................', '................'], helpPal: { o: OUT, Y: '#ffd23f' },
  globe: [
    '................', '.....oooooo.....', '...ooBBGGBBoo...', '..oBBGGGGBBBBo..', '..oBGGGGBBBGGo..', '.oBBBGGBBBGGGBo.', '.oBBBBBBBBGGBBo.', '.oBBGGBBBBBBBBo.', '.oBGGGGBBBBBBBo.', '..oGGGBBBBGGBo..', '..oBGBBBBGGGBo..', '...ooBBBBBBoo...', '.....oooooo.....', '................', '................', '................'], globePal: { o: OUT, B: '#3a78c0', G: '#5fa84a' },
  shield: [
    '................', '..oooooooooooo..', '..oWWWWRRRRRRo..', '..oWWWWRRRRRRo..', '..oWWWWRRRRRRo..', '..oRRRRRRWWWWo..', '..oRRRRRRWWWWo..', '...oRRRRRWWWo...', '...oRRRRRWWWo...', '....oRRRRWWo....', '.....oRRRWo.....', '......oRWo......', '.......oo.......', '................', '................', '................'], shieldPal: { o: OUT, W: '#ece6d6', R: '#c0392b' },
};

function ensureArt() {
  if (!objArt) { objArt = new ObjArt(); bldArt = new BuildingArt(); tileArt = new TileArt(); animalArt = new AnimalArt(); }
}

// aparências fixas para ícones de criaturas
const LOOKS = {
  human: { body: 3, outfit: 'pfpn', outfitV: 2, hair: 'bob1', hairV: 4 },
  elf: { body: 1, outfit: 'fstr', outfitV: 1, hair: 'dap1', hairV: 2 },
  orc: { skin: 'orc', outfit: 'fstr', outfitV: 5, hair: 'bob1', hairV: 13 },
  bandit: { body: 6, outfit: 'fstr', outfitV: 5, hat: 'pfht', hatV: 1 },
  zombie: { skin: 'zombie', outfit: 'pfpn', outfitV: 3, hair: 'dap1', hairV: 10 },
  dwarf: { body: 1, outfit: 'pfpn', outfitV: 3, hair: 'bob1', hairV: 5 },
  lizard: { outfit: 'fstr', outfitV: 2 },
};
function personIcon(race) {
  const c = canvas(32, 32);
  const fake = { id: 3, race, look: LOOKS[race], sex: race === 'elf' ? 'f' : 'm', age: 25, equip: race === 'orc' || race === 'dwarf' ? { weapon: { base: 'machado', material: 'ferro', rarity: 0 } } : {} };
  chars3d.portrait(c, specFor(fake), { full: true, px: 32, yaw: 0.4 });
  return c;
}

export function icon(name) {
  let c = cache.get(name);
  if (c) return c;
  ensureArt();
  const k = name;
  if (A[k]) c = ascii(A[k], A[k + 'Pal']);
  else if (k.startsWith('person:')) c = personIcon(k.slice(7));
  else if (k.startsWith('animal:')) c = fit(animalArt.get(k.slice(7), 0, true), 24, 1);
  else if (k.startsWith('village:')) { const race = k.slice(8); c = fit(bldArt.get('hall', race, race === 'elf' ? '#27ae60' : race === 'orc' ? '#8a5a30' : '#c0392b', 3, 0), 24, 0); }
  else if (k === 'fire') c = fit(makeFlames()[1], 16, 0);
  else if (k === 'crown') c = fit(makeCrown(), 16, 2);
  else if (k === 'tree') c = fit(objArt.get(O.OAK, 255, 0, 1), 24, 0);
  else if (k === 'ore') c = fit(objArt.get(O.GOLD, 0, 0, 1), 24, 1);
  else if (k.startsWith('ore:')) {
    const od = Object.values(ORES).find(v => v.res === k.slice(4)) || ORES[O.IRON];
    const [d, m, l] = od.c;
    const pal = { o: '#1a1410', d, m, l, w: '#ffffff' };
    c = od.crystal ? ascii(['................', '.......oo.......', '......olmo......', '......olmo..oo..', '..oo..olmo.olmo.', '.olmo.olmo.olmo.', '.olmo.olmo.olmo.', '.olmooolmoooldo.', '.oldmoldmooldmo.', '..oddddddddddo..', '...oooooooooo...', '................', '................', '................', '................', '................'], pal)
      : od.gem ? ascii(['................', '................', '.....oooooo.....', '....owllmmmo....', '...owlmmmmmdo...', '...ollmmmmddo...', '....omdmmddo....', '.....omddmo.....', '......omdo......', '.......oo.......', '................', '................', '................', '................', '................', '................'], { ...pal, m: '#e0306a', l: '#ff8ab0', d: '#8a1038' })
      : ascii(['................', '................', '................', '.....oooooo.....', '...oowllmmmoo...', '..olllmmmmmmdo..', '.olwlmmmmdmmddo.', '.ommmmmmmmmdddo.', '.odmmmdmmmdddo..', '..odddddddddo...', '...ooooooooo....', '................', '................', '................', '................', '................'], pal);
  }
  else if (k === 'house') c = fit(bldArt.get('house', 'human', '#c0392b', 3, 0), 24, 0);
  else if (k.startsWith('tile:')) {
    const t = T[k.slice(5)];
    tileArt.build(0);
    c = canvas(18, 18); const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = OUT; ctx.fillRect(0, 0, 18, 18);
    ctx.drawImage(tileArt.sheets[0], 0, t * TILE, TILE, TILE, 1, 1, 16, 16);
  }
  else c = ascii(A.alert, A.alertPal);
  cache.set(name, c);
  return c;
}
// ---------- ícones de itens ----------
function darker(hex, f) { const n = parseInt(hex.slice(1), 16); return '#' + [16, 8, 0].map(sh => Math.round(((n >> sh) & 255) * f).toString(16).padStart(2, '0')).join(''); }
export function itemIcon(it) {
  const P = slot => (it.parts || []).find(p => p.slot === slot) || {};
  const key = 'item:' + it.base + ':' + it.material + ':' + (it.rarity >= 3 ? 'g' : '') + JSON.stringify(it.parts || []);
  let c = cache.get(key);
  if (c) return c;
  const mc = m => MATERIALS[m] || MATERIALS[it.material] || MATERIALS.ferro;
  const M = mc(it.material);
  const m = M.color, l = M.light, d = darker(M.color, 0.6);
  const wood = '#6b4426', woodL = '#8a5a30';
  c = painter(16, 16, (px) => {
    const o = (x, y) => px(x, y, OUT);
    const pom = (x, y) => { const pp = P('pomo'); if (pp.v === 'gema') { px(x, y, gemColor(pp.gem), 2, 2); px(x, y, '#ffffff'); } else if (pp.v === 'espinho') { px(x, y, mc(pp.m).color, 1, 3); } else px(x, y, mc(pp.m).color, 2, 2); };
    switch (it.base) {
      case 'espada': {
        const bl = P('lamina'), BM = mc(bl.m), gd = P('guarda'), GM = mc(gd.m || 'ouro');
        const curve = bl.v === 'curva', wide = bl.v === 'larga';
        for (let k = 0; k < 9; k++) {
          const cx = 5 + k + (curve && k > 4 ? 1 : 0), cy = 10 - k + (curve && k > 6 ? 1 : 0);
          px(cx, cy, BM.light); px(cx + 1, cy, BM.color); px(cx + 1, cy + 1, darker(BM.color, 0.6)); if (wide) px(cx + 2, cy + 1, BM.color);
          o(cx - 1, cy); o(cx + (wide ? 3 : 2), cy + 1);
          if (bl.v === 'serrilhada' && k % 2) px(cx + 2, cy + 2, BM.light);
          if (bl.v === 'runica' && k % 3 === 1) px(cx + 1, cy, '#7ff0ff');
        }
        if (gd.v === 'asa') { px(1, 7, GM.color, 2, 3); px(6, 12, GM.color, 3, 2); px(3, 9, GM.light, 4, 2); }
        else if (gd.v === 'disco') { px(2, 8, GM.color, 5, 5); px(3, 9, GM.light, 2, 2); }
        else if (gd.v === 'curva') { px(2, 8, GM.color, 2, 2); px(6, 12, GM.color, 2, 2); px(3, 9, GM.light, 4, 2); }
        else { px(2, 9, GM.color, 6, 2); px(3, 9, GM.light, 4, 1); }
        const hp = P('cabo'); px(3, 11, hp.v === 'ouro' ? '#e0b030' : hp.v === 'osso' ? '#e8e0c8' : wood, 2, 2);
        pom(1, 13); break;
      }
      case 'machado': {
        const hd = P('cabeca'), HM = mc(hd.m), hp = P('cabo');
        const hc = hp.v === 'ferro' ? '#8f969e' : hp.v === 'osso' ? '#e8e0c8' : woodL;
        for (let k = 0; k < 11; k++) { px(3 + k, 13 - k, hc); px(4 + k, 13 - k, hp.v === 'osso' ? '#b8a888' : wood); }
        const head = (x0, w) => { px(x0, 2, HM.color, w, 6); px(x0, 2, HM.light, w, 1); px(x0, 7, darker(HM.color, 0.6), w, 1); };
        if (hd.v === 'dupla') { head(9, 5); head(4, 4); }
        else if (hd.v === 'meialua') { px(9, 0, HM.color, 5, 10); px(9, 0, HM.light, 1, 10); px(13, 1, HM.light, 1, 8); }
        else head(8, 6);
        pom(1, 13); break;
      }
      case 'maca': {
        const hd = P('cabeca'), HM = mc(hd.m);
        for (let k = 0; k < 9; k++) { px(2 + k, 14 - k, woodL); px(3 + k, 14 - k, wood); }
        if (hd.v === 'martelo') { px(7, 2, HM.color, 8, 4); px(7, 2, HM.light, 8, 1); px(7, 5, darker(HM.color, 0.6), 8, 1); }
        else { px(9, 2, HM.color, 5, 5); px(10, 3, HM.light, 2, 1); px(9, 6, darker(HM.color, 0.6), 5, 1); if (hd.v === 'cravejada' || hd.v === 'flangeada') { px(11, 0, HM.light, 1, 2); px(14, 3, HM.light, 2, 1); px(11, 7, darker(HM.color, 0.6), 1, 2); px(7, 4, darker(HM.color, 0.6), 2, 1); } }
        pom(1, 14); break;
      }
      case 'broquel': case 'escudo': case 'paves': {
        const rim = P('borda'), RM = mc(rim.m || (rim.v === 'dourada' ? 'ouro' : it.material)), em = P('emblema'), boss = P('umbo');
        const field = '#a83a2a', ec = '#f2c14e';
        if (it.base === 'broquel') { for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) { const r = x * x + y * y; if (r <= 36) px(8 + x, 8 + y, r > 25 ? RM.color : field); else if (r <= 44) o(8 + x, 8 + y); } }
        else if (it.base === 'paves') { px(3, 1, RM.color, 10, 14); px(4, 2, field, 8, 12); px(2, 1, OUT, 1, 14); px(13, 1, OUT, 1, 14); }
        else for (let y = 1; y < 15; y++) { const hw = y < 9 ? 6 : 6 - (y - 8); for (let x = -hw; x <= hw; x++) px(8 + x, y, Math.abs(x) === hw || y === 1 ? RM.color : field); o(8 - hw - 1, y); o(8 + hw + 1, y); }
        const EM = { leao: ['.##.', '####', '.##.', '#..#'], aguia: ['#..#', '####', '.##.', '.#..'], estrela: ['.#..', '####', '.##.', '#..#'], arvore: ['.##.', '####', '.##.', '.#..'], cranio: ['.##.', '#..#', '.##.', '.##.'], lobo: ['#..#', '.##.', '####', '.##.'] }[em.v] || ['.##.', '####', '####', '.##.'];
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (EM[y][x] === '#') px(6 + x, 5 + y, ec);
        if (boss.v === 'redondo' || boss.v === 'espinho') { px(7, 10, mc(boss.m).light, 2, 2); }
        break;
      }
      case 'gibao': case 'cota': case 'placas': {
        const base = it.base === 'gibao' ? '#8a5a30' : m, hl = it.base === 'gibao' ? '#b88050' : l, dk = it.base === 'gibao' ? '#5b3a20' : d;
        const sp = P('ombreiras'), big = sp.v === 'grandes' || sp.v === 'espinhos', SM = mc(sp.m);
        px(3, 2, dk, 10, 2); px(1, 3, dk, 4, 4); px(11, 3, dk, 4, 4);
        px(4, 3, base, 8, 11); px(2, 4, base, 2, 3); px(12, 4, base, 2, 3); px(5, 3, hl, 2, 10);
        px(7, 2, OUT, 2, 3);
        if (it.base === 'cota') for (let y = 4; y < 14; y += 2) for (let x = 4 + (y % 4 ? 1 : 0); x < 12; x += 2) px(x, y, d);
        if (it.base === 'placas') { px(4, 8, d, 8, 1); px(4, 11, d, 8, 1); }
        if (sp.v && sp.v !== 'nenhuma') { px(0, big ? 1 : 2, SM.color, big ? 5 : 4, big ? 4 : 3); px(11, big ? 1 : 2, SM.color, big ? 5 : 4, big ? 4 : 3); px(0, big ? 1 : 2, SM.light, big ? 5 : 4, 1); px(11, big ? 1 : 2, SM.light, big ? 5 : 4, 1); if (sp.v === 'espinhos') { px(1, 0, SM.light); px(14, 0, SM.light); } }
        const ct = P('cinto'); px(4, 8, '#3b2414', 8, 1); px(7, 8, ct.v === 'gema' ? gemColor(ct.gem) : '#e0b030', 2, 1);
        if (P('gola').v === 'pele') px(4, 2, '#d8c09a', 8, 2);
        px(4, 14, dk, 8, 1); break;
      }
      case 'elmo': {
        const fm = P('forma'), ad = P('adorno');
        for (let y = 3; y < 13; y++) { const hw = y < 6 ? y - 1 : 6; px(8 - hw, y, d, hw * 2, 1); px(9 - hw, y, m, hw * 2 - 2, 1); }
        px(5, 5, l, 2, 6);
        if (fm.v === 'fechado') { px(4, 8, d, 8, 3); px(5, 9, '#120e0a', 6, 1); }
        else { px(3, 9, OUT, 10, 2); px(4, 9, '#1a1410', 8, 1); px(7, 8, d, 2, 5); }
        if (ad.v === 'chifres') { px(1, 2, '#e8e0c8', 2, 4); px(13, 2, '#e8e0c8', 2, 4); px(0, 1, '#e8e0c8'); px(15, 1, '#e8e0c8'); }
        if (ad.v === 'asas') { px(0, 3, '#f4f4f0', 3, 5); px(13, 3, '#f4f4f0', 3, 5); px(0, 3, '#c8c8c0', 1, 5); px(15, 3, '#c8c8c0', 1, 5); }
        if (ad.v === 'pluma') { px(7, 0, '#c0392b', 2, 3); px(8, 0, '#e8e8e0', 1, 2); }
        if (ad.v === 'crista') px(6, 1, '#c0392b', 4, 2);
        break;
      }
      case 'amuleto': case 'anel': {
        const gm = P('gema'), gem = gm.gem ? gemColor(gm.gem) : '#62d36e', fil = P('engaste').v === 'filigrana';
        if (it.base === 'amuleto') {
          for (let k = 0; k < 6; k++) { px(3 + k, 1 + k, '#e0b030'); px(12 - k, 1 + k, '#e0b030'); }
          px(5, 7, m, 6, 6); px(6, 8, gem, 4, 4); px(6, 8, '#ffffff', 1, 1); o(5, 13); o(10, 13);
          if (fil) { px(4, 9, '#e0b030'); px(11, 9, '#e0b030'); px(7, 13, '#e0b030', 2, 1); }
        } else {
          for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = x * x + y * y; if (r <= 16 && r >= 7) px(8 + x, 9 + y, y < 0 ? l : m); }
          px(6, 2, gem, 4, 3); px(6, 2, '#ffffff', 1, 1); o(5, 2); o(10, 2);
          if (fil) { px(5, 5, '#e0b030'); px(10, 5, '#e0b030'); }
        }
        break;
      }
    }
  });
  cache.set(key, c);
  return c;
}
export function itemIconURL(it) { const key = 'url:item:' + it.base + ':' + it.material + ':' + (it.rarity >= 3 ? 'g' : '') + JSON.stringify(it.parts || []); let u = urlCache.get(key); if (!u) { u = itemIcon(it).toDataURL(); urlCache.set(key, u); } return u; }
export function iconURL(name) {
  let u = urlCache.get(name);
  if (!u) { u = icon(name).toDataURL(); urlCache.set(name, u); }
  return u;
}
export function ico(name, cls = '') { return `<img class="px-ico ${cls}" src="${iconURL(name)}" alt="">`; }

// ícone por tipo de evento da crônica
export const LOG_ICON = { war: 'swords', peace: 'flag', royal: 'crown', kingdom: 'castle', birth: 'baby', love: 'ring', death: 'skull', drama: 'anger', disaster: 'fire', danger: 'alert', weather: 'storm', season: 'leaf', build: 'hammer', good: 'star', info: 'scroll' };
// balões de fala dentro do mundo
export const BUBBLES = ['speech', 'heart', 'laugh', 'anger', 'note', 'zzz', 'fish', 'ring', 'alert'];
