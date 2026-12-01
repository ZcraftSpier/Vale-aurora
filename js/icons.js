// Ícones em pixel art (sem emojis). Desenhados em 16x16 e ampliados sem suavização.
import { painter, ObjArt, BuildingArt, TileArt, AnimalArt, makeFlames, makeCrown, canvas } from './art.js';
import { O, T, TILE } from './config.js';
import { drawPerson } from './sprites.js';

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
};
function personIcon(race) {
  const c = canvas(64, 64), ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawPerson(ctx, LOOKS[race], 'idle', 0, 0, 32, 44, 1, null);
  return fit(c, 24, 0, [18, 12, 28, 34]);
}

export function icon(name) {
  let c = cache.get(name);
  if (c) return c;
  ensureArt();
  const k = name;
  if (A[k]) c = ascii(A[k], A[k + 'Pal']);
  else if (k.startsWith('person:')) { c = personIcon(k.slice(7)); return c; } // não guarda: imagens podem estar carregando
  else if (k.startsWith('animal:')) c = fit(animalArt.get(k.slice(7), 0, true), 24, 1);
  else if (k.startsWith('village:')) { const race = k.slice(8); c = fit(bldArt.get('hall', race, race === 'elf' ? '#27ae60' : race === 'orc' ? '#8a5a30' : '#c0392b', 3, 0), 24, 0); }
  else if (k === 'fire') c = fit(makeFlames()[1], 16, 0);
  else if (k === 'crown') c = fit(makeCrown(), 16, 2);
  else if (k === 'tree') c = fit(objArt.get(O.OAK, 255, 0, 1), 24, 0);
  else if (k === 'ore') c = fit(objArt.get(O.GOLD, 0, 0, 1), 24, 1);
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
export function iconURL(name) {
  if (name.startsWith('person:')) return icon(name).toDataURL();
  let u = urlCache.get(name);
  if (!u) { u = icon(name).toDataURL(); urlCache.set(name, u); }
  return u;
}
export function ico(name, cls = '') { return `<img class="px-ico ${cls}" src="${iconURL(name)}" alt="">`; }

// ícone por tipo de evento da crônica
export const LOG_ICON = { war: 'swords', peace: 'flag', royal: 'crown', kingdom: 'castle', birth: 'baby', love: 'ring', death: 'skull', drama: 'anger', disaster: 'fire', danger: 'alert', weather: 'storm', season: 'leaf', build: 'hammer', good: 'star', info: 'scroll' };
// balões de fala dentro do mundo
export const BUBBLES = ['speech', 'heart', 'laugh', 'anger', 'note', 'zzz', 'fish', 'ring', 'alert'];
