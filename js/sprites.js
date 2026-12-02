// Sistema "paper doll" usando o Mana Seed Character Base (folhas 512x512, quadros 64x64).
// Direções por linha: 0=baixo 1=cima 2=direita 3=esquerda.

import { MATERIALS } from './items.js';

const BASE = 'assets/char/';
const cache = new Map();
let loadedCount = 0;
export const spriteStats = { requested: 0, loaded: 0 };

function load(path) {
  let e = cache.get(path);
  if (e) return e;
  e = { img: new Image(), ready: false, failed: false };
  cache.set(path, e);
  spriteStats.requested++;
  e.img.onload = () => { e.ready = true; spriteStats.loaded++; loadedCount++; };
  e.img.onerror = () => { e.failed = true; };
  e.img.src = (window.__ASSETS && window.__ASSETS[path]) || BASE + path;
  return e;
}
export function preload(paths) {
  return Promise.all(paths.map(p => new Promise(res => {
    const e = load(p);
    if (e.ready || e.failed) return res();
    e.img.addEventListener('load', res, { once: true });
    e.img.addEventListener('error', res, { once: true });
  })));
}

// recolorações de pele para raças não humanas
const RAMPS = {
  orc: ['#16200d', '#2f4a1a', '#4d7a2a', '#78a843', '#b4d97a'],
  zombie: ['#161c1a', '#34413d', '#566b63', '#82998e', '#bccbc2'],
  elf: null,
};
function rampColor(ramp, l) {
  const n = ramp.length - 1;
  const p = Math.min(n - 0.001, Math.max(0, l * n));
  const i = Math.floor(p), t = p - i;
  const a = ramp[i], b = ramp[i + 1];
  const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
  const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
  return [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t];
}
function recolored(page, skin) {
  const key = `${page}/RECOLOR_${skin}`;
  let e = cache.get(key);
  if (e) return e;
  const src = load(`${page}/0bas_humn_v03.png`);
  if (!src.ready) return null;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src.img, 0, 0);
  const id = ctx.getImageData(0, 0, 512, 512), d = id.data;
  const ramp = RAMPS[skin];
  for (let k = 0; k < d.length; k += 4) {
    if (d[k + 3] === 0) continue;
    const r = d[k], g = d[k + 1], b = d[k + 2];
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (sat < 18) continue; // preserva olhos/contornos neutros
    const l = (0.35 * r + 0.5 * g + 0.15 * b) / 255;
    const [nr, ng, nb] = rampColor(ramp, Math.min(1, l * 1.15));
    d[k] = nr; d[k + 1] = ng; d[k + 2] = nb;
  }
  ctx.putImageData(id, 0, 0);
  e = { img: c, ready: true };
  cache.set(key, e);
  return e;
}

// ---------- camadas derivadas: armaduras e elmos feitos a partir das folhas do Mana Seed ----------
const hipCache = new Map();
function hipMap(page) {
  let h = hipCache.get(page);
  if (h) return h;
  const e = load(`${page}/0bas_humn_v00.png`);
  if (!e.ready) return null;
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(e.img, 0, 0);
  const d = ctx.getImageData(0, 0, 512, 512).data;
  h = new Uint8Array(64);
  for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
    let top = 64, bot = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (d[((cy * 64 + y) * 512 + cx * 64 + x) * 4 + 3] > 0) { if (y < top) top = y; if (y > bot) bot = y; }
    h[cy * 8 + cx] = top < bot ? Math.round(top + (bot - top) * 0.56) : 64;
  }
  hipCache.set(page, h);
  return h;
}
function hex2(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
function matRamp(material, leather) {
  if (leather) return ['#1e120a', '#3e2614', '#5e3c20', '#7e5430', '#a87848'];
  const M = MATERIALS[material] || MATERIALS.ferro;
  const [r, g, b] = hex2(M.color);
  const f = k => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0')).join('');
  return ['#16181c', f(0.45), f(0.72), M.color, M.light];
}
function recolorLayer(key, srcPath, page, opts) {
  let e = cache.get(key);
  if (e) return e.img;
  const src = load(srcPath);
  const hips = hipMap(page);
  if (!src.ready || !hips) return null;
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src.img, 0, 0);
  const id = ctx.getImageData(0, 0, 512, 512), d = id.data;
  const ramp = opts.ramp;
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const k = (y * 512 + x) * 4;
    if (!d[k + 3]) continue;
    const ly = y & 63, cell = (y >> 6) * 8 + (x >> 6);
    if (opts.upper && ly > hips[cell]) { d[k + 3] = 0; continue; }
    let l = (0.3 * d[k] + 0.55 * d[k + 1] + 0.15 * d[k + 2]) / 255;
    if (l < 0.14) { d[k] = 16; d[k + 1] = 14; d[k + 2] = 12; continue; } // contorno
    if (opts.contrast) l = Math.min(1, Math.max(0, (l - 0.5) * opts.contrast + 0.55));
    if (opts.mail && ((x + y) & 1)) l *= 0.72;
    const [r, g, b] = rampColor(ramp, Math.min(1, l * (opts.bright || 1.1)));
    d[k] = r; d[k + 1] = g; d[k + 2] = b;
  }
  ctx.putImageData(id, 0, 0);
  // brilho no topo das placas / elmo
  if (opts.shine) {
    const id2 = ctx.getImageData(0, 0, 512, 512), d2 = id2.data;
    const hl = hex2(ramp[4]);
    for (let y = 1; y < 512; y++) for (let x = 0; x < 512; x++) {
      const k = (y * 512 + x) * 4, ku = ((y - 1) * 512 + x) * 4;
      if (d2[k + 3] && !d2[ku + 3] && (y & 63) > 0 && d2[k] > 20) { d2[k] = hl[0]; d2[k + 1] = hl[1]; d2[k + 2] = hl[2]; }
    }
    ctx.putImageData(id2, 0, 0);
  }
  cache.set(key, { img: c, ready: true });
  return c;
}
function armorImg(page, look, armor) {
  const outfit = look.outfit || 'pfpn', ov = look.outfit ? look.outfitV : 1;
  const leather = armor.base === 'gibao';
  const key = `${page}/ARMOR_${armor.base}_${armor.material}_${outfit}${ov}`;
  return recolorLayer(key, layerPath(page, '1out', outfit, ov), page, { ramp: matRamp(armor.material, leather), upper: armor.base !== 'placas', mail: armor.base === 'cota', contrast: armor.base === 'placas' ? 1.35 : 1.1, shine: armor.base === 'placas', bright: leather ? 1.1 : 0.88 });
}
function helmetImg(page, helmet) {
  const key = `${page}/HELM_${helmet.material}`;
  return recolorLayer(key, layerPath(page, '5hat', 'pfht', 2), page, { ramp: matRamp(helmet.material, false), contrast: 1.3, shine: true, bright: 0.85 });
}

// ordem frente/trás de arma (sword) e escudo nas páginas de combate
const ORDER = {
  one1: { w: ['BFBFFFBB', 'FBBFBFBB', 'BFFBFFBB', 'BFFBFFBB', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB'], s: ['BFBBFBBB', 'FBBFBFBB', 'BBBFFBBB', 'BBBFFBBB', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB'] },
  one2: { w: ['FFFFFFFF', 'BBBBBBBB', 'FFFFFFFF', 'FFFFFFFF', 'FFFBBBBB', 'BBBBBBBB', 'FFFBBBBB', 'FFFBBBBB'], s: ['FFFFFFFF', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB', 'FBBBBBBB', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB'] },
  one3: { w: ['BBBBBBBB', 'BBBBBBBB', 'BFBBBBBB', 'BFBBBBBB', 'FBBBBBBB', 'BBBBBBBB', 'FFBBFFFF', 'FFBBFFFF'], s: ['FBBBBBFF', 'BBFFFFBB', 'BBBBBBBB', 'BBBBBBBB', 'FBBBFFFF', 'BBFFBFFF', 'BBBBFBFF', 'BBBBFBFF'] },
};

// Animações: page, colunas, linha base (+dir), duração (ms) por quadro
export const ANIMS = {
  idle:  { page: 'p1', cols: [0], row: 0, ms: [600] },
  walk:  { page: 'p1', cols: [0, 1, 2, 3, 4, 5], row: 4, ms: [135, 135, 135, 135, 135, 135] },
  run:   { page: 'p1', cols: [0, 1, 6, 3, 4, 7], row: 4, ms: [80, 55, 125, 80, 55, 125] },
  push:  { page: 'p1', cols: [1, 2], row: 0, ms: [300, 300] },
  pull:  { page: 'p1', cols: [3, 4], row: 0, ms: [400, 400] },
  jump:  { page: 'p1', cols: [5, 6, 7, 5], row: 0, ms: [300, 150, 100, 300] },
  draw:  { page: 'one1', cols: [0, 1, 2], row: 0, ms: [120, 120, 200], gear: true },
  parry: { page: 'one1', cols: [3], row: 0, ms: [300], gear: true },
  evade: { page: 'one1', cols: [4], row: 0, ms: [300], gear: true },
  hit:   { page: 'one1', cols: [5], row: 0, ms: [250], gear: true },
  dead:  { page: 'one1', cols: [5, 6, 7], row: 0, ms: [150, 150, 1e9], gear: true, hold: true },
  sleep: { page: 'one1', cols: [7], row: 0, ms: [1e9] },
  cidle: { page: 'one2', cols: [0, 1, 2, 3], row: 0, ms: [200, 200, 200, 200], gear: true },
  cmove: { page: 'one2', cols: [4, 5, 6, 7], row: 0, ms: [140, 140, 200, 240], gear: true },
  slash: { page: 'one3', cols: [0, 1, 2, 3], row: 0, ms: [160, 65, 65, 200], gear: true },
  slash2:{ page: 'one3', cols: [4, 5, 6, 7], row: 0, ms: [160, 65, 65, 200], gear: true },
  thrust:{ page: 'one3', cols: [0, 1, 2, 3], row: 4, ms: [160, 65, 65, 200], gear: true },
  bash:  { page: 'one3', cols: [4, 5, 6, 7], row: 4, ms: [160, 65, 65, 200], gear: true },
  // trabalho com ferramenta (machado, maça/martelo) reaproveita o golpe
  chop:  { page: 'one3', cols: [0, 1, 2, 3], row: 0, ms: [260, 80, 80, 280], gear: true },
};
export function animDuration(name) { return ANIMS[name].ms.reduce((a, b) => a + b, 0); }

// devolve índice do quadro para tempo t (ms)
export function frameAt(name, t) {
  const a = ANIMS[name];
  const total = a.ms.reduce((x, y) => x + y, 0);
  if (a.hold) { let acc = 0; for (let i = 0; i < a.ms.length; i++) { acc += a.ms[i]; if (t < acc) return i; } return a.ms.length - 1; }
  let tt = t % total, acc = 0;
  for (let i = 0; i < a.ms.length; i++) { acc += a.ms[i]; if (tt < acc) return i; }
  return 0;
}

function layerPath(page, layer, code, v) { return `${page}/${layer}_${code}_v${String(v).padStart(2, '0')}.png`; }

function getImg(path) { const e = load(path); return e.ready ? e.img : null; }

function bodyImg(page, look) {
  if (look.skin === 'orc' || look.skin === 'zombie') { const r = recolored(page, look.skin); return r ? r.img : null; }
  return getImg(layerPath(page, '0bas', 'humn', look.body));
}

// Desenha uma pessoa. (x,y) = posição dos pés na tela; s = escala.
export function drawPerson(ctx, look, anim, frame, dir, x, y, s, gear) {
  const a = ANIMS[anim] || ANIMS.idle;
  const page = a.page;
  const col = a.cols[Math.min(frame, a.cols.length - 1)];
  const row = a.row + dir;
  const sx = col * 64, sy = row * 64;
  const dx = Math.round(x - 32 * s), dy = Math.round(y - 44 * s), ds = 64 * s;
  const body = bodyImg(page, look);
  if (!body) { // ainda carregando: marcador simples
    ctx.fillStyle = '#d8b48a';
    ctx.fillRect(x - 3 * s, y - 14 * s, 6 * s, 14 * s);
    return;
  }
  const order = ORDER[page];
  const useGear = a.gear && gear;
  const weapon = useGear && gear.weapon ? getImg(layerPath(page, '6tla', gear.weapon, gear.wv || 1)) : null;
  const shield = useGear && gear.shield ? getImg(layerPath(page, '7tlb', gear.shield, gear.sv || 1)) : null;
  const wFront = order && order.w[row][col] === 'F';
  const sFront = order && order.s[row][col] === 'F';
  const blit = img => ctx.drawImage(img, sx, sy, 64, 64, dx, dy, ds, ds);
  if (shield && !sFront) blit(shield);
  if (weapon && !wFront) blit(weapon);
  blit(body);
  if (look.outfit) { const i = getImg(layerPath(page, '1out', look.outfit, look.outfitV)); if (i) blit(i); }
  if (gear && gear.armor) { const i = armorImg(page, look, gear.armor); if (i) blit(i); }
  const helm = gear && gear.helmet ? helmetImg(page, gear.helmet) : null;
  if (look.hair && !(look.hat === 'pfht') && !helm) { const i = getImg(layerPath(page, '4har', look.hair, look.hairV)); if (i) blit(i); }
  if (helm) blit(helm);
  else if (look.hat) { const i = getImg(layerPath(page, '5hat', look.hat, look.hatV)); if (i) blit(i); }
  if (shield && sFront) blit(shield);
  if (weapon && wFront) blit(weapon);
}

export function preloadList() {
  const list = [];
  for (const pg of ['p1', 'one1', 'one2', 'one3']) {
    for (let v = 0; v <= 10; v++) list.push(layerPath(pg, '0bas', 'humn', v));
  }
  for (const code of ['fstr', 'pfpn']) for (let v = 1; v <= 5; v++) list.push(layerPath('p1', '1out', code, v));
  for (const code of ['bob1', 'dap1']) for (let v = 0; v <= 13; v++) list.push(layerPath('p1', '4har', code, v));
  for (const code of ['pfht', 'pnty']) for (let v = 1; v <= 5; v++) list.push(layerPath('p1', '5hat', code, v));
  for (const pg of ['one1', 'one2', 'one3']) list.push(layerPath(pg, '5hat', 'pfht', 2));
  for (const pg of ['one1', 'one2', 'one3']) for (const code of ['fstr', 'pfpn']) for (let v = 1; v <= 5; v++) list.push(layerPath(pg, '1out', code, v));
  return list;
}

// Pinta um retrato (quadro parado, virado para baixo) num canvas
export function drawPortrait(canvas, look, gear) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = canvas.height / 31;
  drawPerson(ctx, look, 'idle', 0, 0, canvas.width / 2, canvas.height - s, s, gear);
}
