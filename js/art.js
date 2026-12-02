// Arte procedural em pixel art na mesma densidade dos personagens (tile = 32 px):
// terreno, objetos, construções, animais e efeitos.
import { T, O, TILE, BUILDINGS, ORES } from './config.js';
import { RNG, hexToRgb, shade, Noise } from './util.js';

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ---------------- Tiles ----------------
const PAL = {
  [T.DEEP]: ['#1d3f72', '#204679', '#1a3a6b', '#2a5590'],
  [T.WATER]: ['#2f6fb0', '#3578bb', '#2a66a5', '#5a9edc'],
  [T.SAND]: ['#e3cf8f', '#d9c27f', '#ecd99c', '#c4ac68'],
  [T.HILL]: ['#8b7a62', '#7d6d57', '#9a8970', '#6a5c48'],
  [T.MOUNTAIN]: ['#7b7f86', '#6c7077', '#8d9198', '#585c63'],
  [T.SNOW]: ['#eef3f8', '#e2eaf2', '#fafcff', '#cfd9e6'],
  [T.FARM]: ['#6e4a2c', '#5e3e24', '#7d5634', '#4a301c'],
  [T.ROAD]: ['#b39b72', '#a68e66', '#c0a87e', '#8f7854'],
  [T.FLOOR]: ['#a0703f', '#8e6235', '#b17d48', '#7c552d'],
  [T.ASH]: ['#4a4644', '#3e3a38', '#57524f', '#2f2c2b'],
  [T.LAVA]: ['#e8541c', '#f07a1e', '#c93c14', '#ffb02e'],
};
const SEASONAL = {
  [T.GRASS]: [['#5fa84a', '#55993f', '#6cb855', '#4b8a38'], ['#6aa63f', '#5f9637', '#7bb54b', '#538433'], ['#8f9a42', '#7d873a', '#a3a24c', '#6f7832'], ['#e9eef2', '#d7dfe6', '#f6f9fb', '#9db29a']],
  [T.FOREST]: [['#3f7f3a', '#367234', '#4a8c41', '#2e622b'], ['#3e7834', '#346a2d', '#4a853c', '#2c5b27'], ['#6b6a2e', '#5b5a28', '#836d30', '#4c4b22'], ['#e3eaef', '#cdd7df', '#f4f8fa', '#7f978a']],
  [T.DRY]: [['#b9b05a', '#aaa250', '#c8bf68', '#9a9246'], ['#c9b55a', '#b9a64f', '#d6c467', '#a99645'], ['#c09a52', '#ad8a48', '#cfa95e', '#9a7a3e'], ['#e6e8e8', '#d3d6d6', '#f5f6f6', '#b7b09a']],
  [T.SWAMP]: [['#4b6a3a', '#3f5c31', '#56764a', '#2f6080'], ['#4f6b36', '#435d2e', '#5a7740', '#2f6080'], ['#5e5f34', '#50512c', '#6a6a3c', '#2f6080'], ['#dfe6ea', '#c9d3d8', '#eef2f4', '#7f9fb5']],
};
function tileColors(t, season) { return SEASONAL[t] ? SEASONAL[t][season] : (PAL[t] || ['#f0f', '#f0f', '#f0f', '#f0f']); }

const texNoise = new Noise(777);
function drawTileTex(ctx, ox, oy, t, season, seed) {
  const S = TILE;
  const r = new RNG(seed * 7919 + t * 131 + 17);
  const colsHex = tileColors(t, season);
  const cols = colsHex.map(hexToRgb);
  const img = ctx.createImageData(S, S);
  const d = img.data;
  const winter = season === 3 && SEASONAL[t];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // manchas suaves (ruído) + granulado
    const n = texNoise.noise((x + seed * 37) / 6, (y + seed * 53) / 6);
    const p = r.next();
    let c;
    if (t === T.FARM) {
      const row = y % 8;
      c = row === 0 ? cols[3] : row === 1 ? cols[1] : row === 6 ? cols[2] : (p < 0.15 ? cols[1] : cols[0]);
    } else if (t === T.FLOOR) {
      const plank = (y / 8) | 0;
      c = y % 8 === 7 ? cols[3] : ((x + plank * 11) % 32 === 0 ? cols[1] : (p < 0.15 ? cols[2] : cols[0]));
    } else if (t === T.WATER || t === T.DEEP) {
      c = n > 0.62 ? cols[1] : n < 0.3 ? cols[2] : cols[0];
      if (p < 0.03) c = cols[1];
    } else if (t === T.LAVA) {
      c = n > 0.6 ? cols[3] : n > 0.45 ? cols[1] : p < 0.2 ? cols[2] : cols[0];
    } else {
      c = n > 0.66 ? cols[2] : n < 0.32 ? cols[1] : cols[0];
      if (p < 0.08) c = cols[3]; else if (p < 0.14) c = cols[2];
    }
    const k = (y * S + x) * 4;
    d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
  }
  ctx.putImageData(img, ox, oy);
  const px = (x, y, col, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(ox + x, oy + y, w, h); };
  if ((t === T.GRASS || t === T.FOREST || t === T.DRY) && !winter) {
    const blade = shade(colsHex[2], 1.18), dark = shade(colsHex[3], 0.85);
    for (let k = 0; k < 9; k++) {
      const x = r.int(1, 29), y = r.int(4, 30), h = r.int(2, 4);
      px(x, y - h, blade, 1, h); px(x + 1, y - h + 1, dark, 1, h - 1);
      if (r.chance(0.4)) px(x - 1, y - h + 1, blade, 1, 1);
    }
  }
  if (winter) {
    for (let k = 0; k < 4; k++) px(r.int(1, 30), r.int(1, 30), '#ffffff', 1, 1);
    for (let k = 0; k < 2; k++) { const x = r.int(2, 26), y = r.int(4, 28); px(x, y, colsHex[3], 3, 1); }
  }
  if (t === T.SAND) for (let k = 0; k < 3; k++) { const x = r.int(2, 24), y = r.int(3, 29); px(x, y, shade(colsHex[0], 0.88), r.int(4, 7), 1); px(x + 1, y - 1, shade(colsHex[0], 1.08), 3, 1); }
  if (t === T.HILL || t === T.ROAD) {
    for (let k = 0; k < 5; k++) { const x = r.int(1, 29), y = r.int(2, 29), w = r.int(2, 3); px(x, y, shade(colsHex[0], 0.7), w, 2); px(x, y, shade(colsHex[0], 1.2), w - 1, 1); }
  }
  if (t === T.MOUNTAIN) {
    for (let k = 0; k < 5; k++) { const x = r.int(1, 24), y = r.int(2, 29); px(x, y, '#4d5157', r.int(3, 7), 1); px(x + 1, y - 1, '#a3a7ad', r.int(2, 4), 1); }
  }
  if (t === T.SWAMP && !winter) {
    for (let k = 0; k < 2; k++) {
      const x = r.int(3, 20), y = r.int(4, 24), w = r.int(5, 9);
      px(x, y, '#2f5f78', w, 3); px(x + 1, y - 1, '#2f5f78', w - 2, 1); px(x + 2, y, '#5c8fae', 2, 1);
      px(x - 1, y - 3, '#3f6a2e', 1, 3);
    }
  }
  if (t === T.WATER || t === T.DEEP) {
    for (let k = 0; k < 3; k++) { const x = r.int(2, 24), y = r.int(3, 29); px(x, y, colsHex[3], r.int(3, 6), 1); }
  }
  if (t === T.ASH) for (let k = 0; k < 3; k++) if (r.chance(0.5)) px(r.int(1, 30), r.int(1, 30), '#c2521b', 1, 1);
  if (t === T.FARM) for (let k = 0; k < 4; k++) px(r.int(1, 30), r.int(0, 3) * 8 + 3, '#8a6440', 1, 1);
}

export const PRIORITY = { [T.DEEP]: 0, [T.WATER]: 1, [T.FARM]: 2, [T.ROAD]: 2.5, [T.SAND]: 3, [T.SWAMP]: 4, [T.DRY]: 5, [T.HILL]: 5.5, [T.ASH]: 5.8, [T.GRASS]: 6, [T.FOREST]: 7, [T.SNOW]: 9, [T.MOUNTAIN]: 10, [T.FLOOR]: -1, [T.LAVA]: 8 };

export class TileArt {
  constructor() {
    this.variants = 4;
    this.sheets = []; this.edges = [];
    this.edgeMasks = this._makeMasks();
  }
  _makeMasks() {
    const r = new RNG(99), S = TILE;
    const masks = [];
    for (let side = 0; side < 4; side++) { // 0=cima 1=baixo 2=esquerda 3=direita (lado do vizinho)
      const c = canvas(S, S), ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const d = side === 0 ? y : side === 1 ? S - 1 - y : side === 2 ? x : S - 1 - x;
        const along = side < 2 ? x : y;
        const wob = Math.sin(along * 0.45) * 1.6 + Math.sin(along * 1.15 + side) * 1.1;
        const lim = 5 + wob;
        if (d < lim || (d < lim + 3 && r.next() < 0.4)) ctx.fillRect(x, y, 1, 1);
      }
      masks.push(c);
    }
    return masks;
  }
  build(season) {
    if (this.sheets[season]) return;
    const types = Object.values(T);
    const sheet = canvas(TILE * this.variants, TILE * types.length);
    const ctx = sheet.getContext('2d');
    for (const t of types) for (let v = 0; v < this.variants; v++) drawTileTex(ctx, v * TILE, t * TILE, t, season, v + 1);
    this.sheets[season] = sheet;
    const edges = [];
    for (const t of types) {
      edges[t] = [];
      for (let side = 0; side < 4; side++) {
        const c = canvas(TILE, TILE), cx = c.getContext('2d');
        cx.drawImage(this.edgeMasks[side], 0, 0);
        cx.globalCompositeOperation = 'source-in';
        cx.drawImage(sheet, 0, t * TILE, TILE, TILE, 0, 0, TILE, TILE);
        edges[t][side] = c;
      }
    }
    this.edges[season] = edges;
  }
}

// --------------- utilitários de pintura ---------------
export function painter(w, h, fn) {
  const c = canvas(w, h), ctx = c.getContext('2d');
  const px = (x, y, col, ww = 1, hh = 1) => { if (!col) return; ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), ww, hh); };
  fn(px, ctx);
  return c;
}
// bolha sombreada (copas, pedras, arbustos)
function blob(px, cx, cy, rx, ry, colors, seed = 1, outline = null, rough = 0.25) {
  const r = new RNG(seed);
  const n = new Noise(seed);
  for (let y = -ry - 2; y <= ry + 2; y++) for (let x = -rx - 2; x <= rx + 2; x++) {
    const nx = x / rx, ny = y / ry;
    const d = nx * nx + ny * ny + (n.noise(x * 0.35 + 9, y * 0.35 + 9) - 0.5) * rough * 2;
    if (d <= 1) {
      const light = (-nx * 0.55 - ny * 0.85) + (n.noise(x * 0.5, y * 0.5) - 0.5) * 0.9 + r.next() * 0.15;
      const col = light > 0.75 ? colors[3] || colors[2] : light > 0.25 ? colors[2] : light > -0.35 ? colors[1] : colors[0];
      px(cx + x, cy + y, col);
    } else if (outline && d <= 1.18) px(cx + x, cy + y, outline);
  }
}

// --------------- Objetos ---------------
export class ObjArt {
  constructor() { this.cache = new Map(); }
  get(o, val, season, variant) {
    const key = `${o}|${val}|${season}|${variant & 3}`;
    let c = this.cache.get(key);
    if (!c) { c = this._make(o, val, season, variant & 3); this.cache.set(key, c); }
    return c;
  }
  _make(o, val, season, v) {
    const winter = season === 3, autumn = season === 2;
    switch (o) {
      case O.OAK: {
        if (val < 120) return this._sapling(season);
        const leaves = winter ? null : autumn
          ? (v % 2 ? ['#7a3414', '#a8501e', '#d27a2e', '#f0b050'] : ['#6e4a12', '#a07020', '#d0a030', '#f2d870'])
          : season === 1 ? ['#24522a', '#2f6b2a', '#438a36', '#68ab4c'] : ['#235a2a', '#2f7a33', '#47993f', '#74c65e'];
        return painter(48, 62, (px) => {
          // tronco com raízes
          px(20, 36, '#3b2414', 9, 24); px(22, 36, '#5b3a20', 5, 24); px(23, 36, '#7a5030', 2, 22);
          px(16, 57, '#3b2414', 17, 3); px(18, 55, '#4a2e1a', 4, 3); px(27, 55, '#4a2e1a', 4, 3);
          if (leaves) {
            blob(px, 24, 24, 19 + (v & 1), 17, leaves, v * 7 + 3, '#16301a');
            blob(px, 15 + v * 2, 17, 9, 8, leaves, v + 11, null);
            blob(px, 31, 14, 8, 7, leaves, v + 17, null);
            // sombra na base da copa
            for (let x = 9; x < 40; x++) if ((x + v) % 3) px(x, 37 + ((x * 7) % 3), leaves[0]);
          } else {
            const br = '#4a2e1a';
            for (let k = 0; k < 14; k++) { px(23 - k * 0.8, 36 - k * 1.5, br, 2, 2); px(25 + k * 0.8, 36 - k * 1.4, br, 2, 2); }
            for (let k = 0; k < 10; k++) { px(24, 36 - k * 2.4, br, 2, 3); }
            px(10, 15, '#f4f8fb', 6, 2); px(33, 16, '#f4f8fb', 6, 2); px(22, 10, '#f4f8fb', 5, 2);
          }
        });
      }
      case O.PINE: {
        if (val < 120) return this._sapling(season, true);
        const g = ['#16381f', '#1f4d2e', '#2d6a3c', '#428a4f'];
        return painter(40, 66, (px) => {
          px(17, 52, '#3b2414', 6, 13); px(19, 52, '#5b3a20', 2, 13);
          const layers = 5;
          for (let layer = 0; layer < layers; layer++) {
            const top = 2 + layer * 10, wdt = 6 + layer * 3.4;
            for (let y = 0; y < 14; y++) {
              const hw = Math.min(wdt, 1 + y * (wdt / 11));
              for (let x = -hw; x <= hw; x++) {
                let col = x < -hw * 0.35 ? g[3] : x > hw * 0.45 ? g[1] : g[2];
                if (y === 13 || (y > 10 && Math.abs(x) > hw - 2)) col = g[0];
                if (winter && y < 3 + (x & 1)) col = '#eef4f9';
                px(20 + x, top + y, col);
              }
            }
          }
          if (winter) { px(14, 25, '#ffffff', 8, 2); px(11, 36, '#ffffff', 7, 2); px(22, 46, '#ffffff', 9, 2); }
        });
      }
      case O.PALM: return painter(44, 60, (px) => {
        for (let y = 18; y < 58; y++) { const x = 20 + Math.round(Math.sin(y / 10) * 3); px(x, y, y % 4 ? '#8a6436' : '#6e4c28', 5, 1); px(x + 3, y, '#5e3e20', 2, 1); }
        const lf = ['#235f2b', '#2d7a35', '#3f9a42', '#64c05a'];
        for (let a = 0; a < 7; a++) {
          const ang = -Math.PI * 1.05 + a * Math.PI / 5.6;
          for (let t = 0; t < 19; t++) {
            const x = 22 + Math.cos(ang) * t, y = 18 + Math.sin(ang) * t * 0.55 + t * t * 0.05;
            px(x, y, lf[(t >> 2) % 4], 2, 2);
            if (t % 3 === 0) px(x + 1, y + 2, lf[0], 1, 2);
          }
        }
        px(19, 17, '#6b4426', 6, 4); px(19, 20, '#8a5a30', 3, 3); px(23, 21, '#8a5a30', 3, 3);
      });
      case O.BUSH: return painter(30, 26, (px) => {
        const g = winter ? ['#5b6a5f', '#71847a', '#a9b9b3', '#eef2f4'] : ['#1f4f1e', '#2e6b2c', '#3f8a3a', '#62b257'];
        blob(px, 15, 15, 12, 9, g, 5 + v * 3, '#163216');
        if (val > 0 && !winter) {
          const berries = [[9, 11], [17, 9], [21, 15], [11, 18], [15, 14]];
          for (let k = 0; k < Math.min(5, val + 1); k++) { const [x, y] = berries[k]; px(x, y, '#8a1022', 3, 3); px(x, y, '#d8233c', 2, 2); px(x, y, '#ff8a9a'); }
        }
      });
      case O.STATUE: return painter(32, 48, (px) => {
        // pedestal de pedra e herói de bronze erguendo a espada
        px(6, 38, '#3a3d42', 20, 8); px(7, 38, '#8d9198', 18, 2); px(8, 40, '#6c7077', 16, 5); px(9, 41, '#b4b8be', 14, 1);
        px(10, 36, '#6c7077', 12, 3); px(11, 36, '#9a9ea5', 10, 1);
        const b = '#a8742e', bl = '#e0b050', bd = '#6a4418';
        px(13, 28, bd, 3, 8); px(17, 28, bd, 3, 8); px(13, 28, b, 2, 8); px(17, 28, b, 2, 7);
        px(12, 18, bd, 9, 11); px(13, 18, b, 7, 10); px(14, 19, bl, 2, 8);
        px(14, 12, bd, 5, 6); px(15, 12, b, 3, 5); px(15, 13, bl, 1, 2);
        px(10, 18, bd, 3, 7); px(11, 19, b, 1, 5);
        px(20, 13, bd, 3, 7); px(21, 14, b, 1, 5);
        px(21, 2, '#c9ced4', 2, 12); px(21, 2, '#ffffff', 1, 10); px(19, 13, bl, 6, 2);
        px(13, 10, bl, 7, 2); px(14, 9, '#ffe14a', 1, 1); px(16, 8, '#ffe14a', 1, 2); px(18, 9, '#ffe14a', 1, 1);
      });
      case O.ARCANE: return painter(32, 32, (px) => {
        const [d, m, l] = ORES[o].c;
        blob(px, 16, 26, 10, 4, ['#4f5258', '#6c7077', '#8d9198', '#b4b8be'], 7 + v, '#2e3034', 0.35);
        const shard = (x, y, h, w2) => { for (let k = 0; k < h; k++) { const ww = Math.max(1, Math.round(w2 * (k < 3 ? (k + 1) / 3 : 1))); px(x - (ww >> 1), y - h + k, k < 2 ? l : m, ww, 1); px(x - (ww >> 1), y - h + k, d); } px(x, y - h + 2, '#ffffff'); };
        shard(16, 27, 20, 5); shard(10, 27, 12, 4); shard(22, 26, 14, 4); shard(6, 28, 6, 3); shard(26, 28, 7, 3);
      });
      case O.ROCK: case O.IRON: case O.GOLD: case O.COPPER: case O.TIN: case O.COAL: case O.SILVER: case O.GEMS: case O.MITHRIL: case O.ADAMANT: return painter(32, 28, (px) => {
        const g = o === O.COAL ? ['#3a3c40', '#4f5258', '#6c7077', '#8d9198'] : ['#4f5258', '#6c7077', '#8d9198', '#b4b8be'];
        blob(px, 16, 16, 12 + (v & 1) * 2, 10, g, 11 + v * 5, '#2e3034', 0.35);
        if (v > 1) blob(px, 7, 21, 6, 4, g, 19 + v, '#2e3034');
        if (o === O.IRON) for (const [x, y] of [[11, 13], [18, 17], [14, 20], [21, 11], [9, 18]]) { px(x, y, '#7a3c1c', 3, 2); px(x, y, '#c9733a', 2, 1); }
        if (o === O.GOLD) for (const [x, y] of [[11, 13], [18, 17], [14, 20], [21, 11], [8, 19]]) { px(x, y, '#b07a18', 3, 2); px(x, y, '#ffd23f', 2, 1); px(x + 1, y - 1, '#fff6c0'); }
        if (o !== O.ROCK && o !== O.IRON && o !== O.GOLD) {
          const [d, m, l] = ORES[o].c;
          const spots = [[11, 13], [18, 17], [14, 20], [21, 11], [8, 19], [16, 9], [23, 19]];
          const gemC = ['#e0306a', '#3a7ae0', '#3ac06a', '#a04ae0', '#f0c030'];
          spots.forEach(([x, y], k) => {
            if (o === O.GEMS) { const c = gemC[k % 5]; px(x, y, '#2a1020', 3, 3); px(x, y, c, 2, 2); px(x, y, '#ffffff'); return; }
            if (o === O.COAL) { px(x, y, d, 4, 3); px(x + 1, y, m, 2, 1); return; }
            px(x, y, d, 3, 2); px(x, y, m, 2, 1); if (k % 2 === 0 || ORES[o].glow) px(x + 1, y - 1, l);
          });
        }
      });
      case O.CROP: return painter(32, 34, (px) => {
        const st = val < 25 ? 0 : val < 55 ? 1 : val < 90 ? 2 : 3;
        const cols = st === 3 ? ['#8a6418', '#b8862a', '#e0b23d', '#f6d66b'] : ['#2f6522', '#3f7d2e', '#58a03c', '#7cc458'];
        const hgt = [4, 10, 17, 21][st];
        for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++) {
          const x = 3 + k * 8 + row * 4, base = 20 + row * 12;
          px(x, base - hgt, cols[1], 1, hgt); px(x + 1, base - hgt + 2, cols[0], 1, hgt - 2);
          if (st >= 1) { px(x - 2, base - hgt * 0.6, cols[2], 2, 1); px(x + 2, base - hgt * 0.4, cols[2], 2, 1); }
          if (st >= 2) { px(x - 1, base - hgt - 3, cols[3], 3, 4); px(x, base - hgt - 4, cols[2], 1, 1); }
        }
      });
      case O.SAPLING: return this._sapling(season);
      case O.STUMP: return painter(22, 16, (px) => { px(4, 6, '#4a2e1a', 14, 9); px(5, 6, '#5b3a20', 12, 8); px(4, 4, '#c49a64', 14, 4); px(7, 5, '#a87a48', 8, 2); px(9, 5, '#8a6436', 4, 1); px(2, 13, '#3b2414', 4, 2); px(16, 13, '#3b2414', 4, 2); });
      case O.GRAVE: return painter(22, 30, (px) => {
        px(5, 26, '#5a3e24', 12, 4); px(4, 27, '#4a3020', 14, 2);
        px(6, 8, '#8a8e95', 10, 18); px(7, 6, '#8a8e95', 8, 2); px(8, 5, '#8a8e95', 6, 1);
        px(6, 8, '#a3a7ad', 2, 17); px(14, 8, '#5c6067', 2, 18);
        px(10, 10, '#4d5157', 2, 9); px(7, 13, '#4d5157', 8, 2);
      });
      case O.FLOWER: return painter(32, 32, (px) => {
        if (winter) return;
        const cs = [['#ffde59', '#ff914d'], ['#ff66c4', '#ffffff'], ['#a77bf3', '#ffde59'], ['#ffffff', '#ffde59']][v];
        for (const [x, y] of [[6, 10], [20, 6], [14, 20], [25, 22], [8, 26]]) {
          px(x, y + 2, '#3f8a3a', 1, 4); px(x + 1, y + 4, '#3f8a3a', 2, 1);
          px(x - 1, y, cs[0], 3, 1); px(x, y - 1, cs[0], 1, 3); px(x, y, cs[1]);
        }
      });
      case O.CACTUS: return painter(26, 40, (px) => {
        const g = ['#1f5a30', '#2f7a44', '#4aa05c'];
        px(10, 6, g[1], 7, 32); px(11, 6, g[2], 2, 32); px(16, 6, g[0], 1, 32); px(11, 4, g[1], 5, 2);
        px(3, 16, g[1], 7, 4); px(3, 9, g[1], 4, 10); px(4, 9, g[2], 1, 10);
        px(17, 20, g[1], 6, 4); px(19, 13, g[1], 4, 10); px(20, 13, g[2], 1, 10);
        for (let y = 8; y < 36; y += 4) { px(9, y, '#e8f0d8'); px(17, y + 2, '#e8f0d8'); }
        if (season === 0) { px(12, 1, '#ff66c4', 4, 3); px(13, 2, '#ffde59'); }
      });
    }
    return canvas(1, 1);
  }
  _sapling(season, pine = false) {
    return painter(20, 26, (px) => {
      px(9, 10, '#5b3a20', 2, 15);
      const c = season === 3 ? ['#9aa8ae', '#cfd8dc'] : pine ? ['#1f4d2e', '#2d6a3c'] : ['#3f7d2e', '#62b257'];
      if (pine) { for (let y = 0; y < 12; y++) px(10 - y / 3, 3 + y, c[y % 3 ? 1 : 0], Math.round(y / 1.5) + 1, 1); }
      else { px(4, 6, c[0], 7, 4); px(10, 4, c[1], 6, 5); px(6, 3, c[1], 5, 4); px(8, 9, c[0], 6, 3); }
    });
  }
}

// --------------- Construções ---------------
export class BuildingArt {
  constructor() { this.cache = new Map(); }
  get(type, race, color, stage, season) {
    const key = `${type}|${race}|${color}|${stage}|${season === 3 ? 1 : 0}`;
    let c = this.cache.get(key);
    if (!c) { c = this._make(type, race, color, stage, season === 3); this.cache.set(key, c); }
    return c;
  }
  // altura extra acima da pegada (telhados, torres)
  static extra(type) { return { arcane: 74, tower: 64, temple: 56, hall: 44, storage: 22, house: 34, barracks: 36, smithy: 34, tavern: 34, farm: 0 }[type] ?? 32; }
  _make(type, race, color, stage, snow) {
    const def = BUILDINGS[type];
    const W = def.w * TILE, H = def.h * TILE, EX = BuildingArt.extra(type);
    const total = H + EX;
    const c = canvas(W, total), ctx = c.getContext('2d');
    const px = (x, y, col, w = 1, h = 1) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    const r = new RNG(type.length * 31 + race.length * 7);
    const isOrc = race === 'orc' || race === 'zombie', isElf = race === 'elf', isDwarf = race === 'dwarf', isLiz = race === 'lizard';
    // anões constroem tudo em pedra escura; o povo-lagarto usa barro e junco
    const stone = isDwarf || ['hall', 'barracks', 'temple', 'tower', 'smithy', 'arcane'].includes(type);
    const wall = isDwarf ? ['#3e3a38', '#56504c', '#6e6660', '#8a817a'] : isLiz ? ['#5a4a2e', '#76603a', '#8e7646', '#a68c58']
      : stone ? (isOrc ? ['#3e3024', '#4a3a2c', '#5e4a38', '#6f5a44'] : ['#5c6067', '#7d7f86', '#94969c', '#b0b2b8'])
      : isOrc ? ['#3a2618', '#4a3020', '#5e3e28', '#704c32'] : isElf ? ['#9a7e52', '#b99a68', '#cbb07c', '#dcc596'] : ['#b8a888', '#d8c8a8', '#e6d8bc', '#f1e7d2'];
    const beam = isOrc ? '#24160c' : isElf ? '#5a4a26' : isDwarf ? '#2a2420' : isLiz ? '#3a4a20' : '#4a2e18';
    const beamL = isOrc ? '#3a2416' : isElf ? '#7a6a3a' : isDwarf ? '#a07a30' : isLiz ? '#5a6a30' : '#6b4426';
    const roofBase = isOrc ? '#7a5a34' : isElf ? shade(color, 0.85) : isDwarf ? '#4a4e58' : isLiz ? '#8a9a4a' : color;
    const roof = [shade(roofBase, 0.45), shade(roofBase, 0.65), shade(roofBase, 0.82), roofBase, shade(roofBase, 1.25)];

    if (stage < 3) { // canteiro de obras
      px(2, total - H + 4, '#5e4a36', W - 4, H - 6);
      px(4, total - H + 6, '#8a7458', W - 8, H - 10);
      for (let y = total - H + 8; y < total - 6; y += 6) px(5, y, '#7a6448', W - 10, 1);
      const posts = def.w + 1;
      const hh = stage === 0 ? 10 : stage === 1 ? 30 : 48;
      for (let k = 0; k < posts; k++) {
        const x = 4 + Math.round(k * (W - 12) / (posts - 1));
        px(x, total - hh - 4, '#6b4426', 4, hh); px(x, total - hh - 4, '#a87040', 2, hh);
      }
      if (stage >= 1) { px(4, total - 30, '#6b4426', W - 8, 3); px(4, total - 30, '#a87040', W - 8, 1); }
      if (stage >= 2) {
        px(4, total - 50, '#6b4426', W - 8, 3); px(4, total - 50, '#a87040', W - 8, 1);
        px(8, total - 26, wall[1], W - 16, 20);
        for (let x = 8; x < W - 8; x += 8) px(x, total - 26, wall[0], 1, 20);
        // escadas/andaime em X
        for (let k = 0; k < 20; k++) { px(W - 22 + k * 0.7, total - 28 + k, '#8a5a30', 2, 1); px(W - 8 - k * 0.7, total - 28 + k, '#8a5a30', 2, 1); }
      }
      // pilhas de material
      px(W - 20, total - 8, '#8a5a30', 14, 4); px(W - 20, total - 8, '#c08a50', 14, 1); px(W - 18, total - 12, '#8a5a30', 10, 4); px(W - 18, total - 12, '#c08a50', 10, 1);
      px(6, total - 10, '#7d7f86', 8, 6); px(7, total - 10, '#b0b2b8', 4, 2); px(10, total - 13, '#94969c', 6, 4);
      return c;
    }

    const wallH = { tower: 74, hall: 40, temple: 40, storage: 30, house: 34, barracks: 36, smithy: 34, tavern: 34 }[type] || 34;
    const wy = total - wallH;
    // ---- parede frontal ----
    px(0, wy, wall[2], W, wallH);
    if (stone) {
      for (let y = wy; y < total; y += 6) {
        px(0, y, wall[0], W, 1);
        const off = ((y - wy) / 6) % 2 ? 0 : 6;
        for (let x = off; x < W; x += 12) { px(x, y + 1, wall[1], 1, 5); px(x + 1, y + 1, wall[3], 10, 1); }
      }
      for (let k = 0; k < W * wallH / 60; k++) px(r.int(0, W - 2), r.int(wy, total - 2), wall[r.chance(0.5) ? 1 : 3], 2, 1);
    } else {
      // tábuas / reboco + enxaimel
      for (let y = wy; y < total; y += 2) for (let x = 0; x < W; x += 1) if (r.next() < 0.06) px(x, y, wall[1]);
      px(0, wy, beam, W, 3); px(0, total - 4, beam, W, 4); px(0, wy + 1, beamL, W, 1);
      for (let x = 0; x < W; x += 24) { px(x, wy, beam, 3, wallH); px(x + 1, wy, beamL, 1, wallH); }
      px(W - 3, wy, beam, 3, wallH);
      if (!isOrc) for (let x = 0; x + 24 <= W; x += 24) for (let k = 0; k < 20 && k < wallH - 8; k++) px(x + 3 + k, wy + 4 + k * (wallH - 10) / 20, beam, 2, 2);
      if (isOrc) for (let x = 4; x < W; x += 6) px(x, wy + 3, '#2a1a10', 1, wallH - 8);
    }
    // ---- telhado ----
    const roofTop = type === 'tower' ? 0 : 0, roofBot = wy + 2;
    if (type === 'tower' || type === 'arcane') {
      // torre: corpo alto de pedra com ameias
      px(4, 10, wall[2], W - 8, wy);
      for (let y = 14; y < wy + 2; y += 6) { px(4, y, wall[0], W - 8, 1); for (let x = 4 + ((y >> 1) % 2) * 6; x < W - 4; x += 12) px(x, y + 1, wall[1], 1, 5); }
      for (let x = 2; x < W - 2; x += 10) { px(x, 2, wall[2], 6, 10); px(x, 2, wall[3], 6, 2); }
      px(2, 10, wall[0], W - 4, 3);
      px(W / 2 - 4, 22, '#1a1c22', 8, 12); px(W / 2 - 3, 21, '#1a1c22', 6, 1);
      px(W / 2 - 4, wy + 14, '#1a1c22', 8, 12);
      if (type === 'arcane') {
        // telhado cônico violeta, cristal flutuante e janelas brilhando
        for (let y = 0; y < 14; y++) { const hw = 3 + y * 1.25; px(W / 2 - hw, y + 7, y % 4 === 3 ? '#3a2a6a' : '#5a3a9a', hw * 2, 1); px(W / 2 - hw, y + 7, '#7a5ac0', 2, 1); }
        px(W / 2 - 2, 0, '#c0a0ff', 4, 6); px(W / 2 - 1, 0, '#ffffff', 2, 2); px(W / 2 - 3, 2, '#8a6ae0', 6, 2);
        px(W / 2 - 4, 22, '#b49aff', 8, 12); px(W / 2 - 3, 23, '#e8dcff', 2, 4); px(W / 2 + 1, 27, '#e8dcff', 2, 4);
        for (const [x, y] of [[8, 30], [W - 12, 40], [10, 50]]) { px(x, y, '#c0a0ff', 2, 2); }
      } else { px(W - 10, 0, '#4a2e1a', 2, 14); px(W - 8, 1, color, 8, 6); px(W - 8, 1, shade(color, 1.3), 8, 2); }
    } else {
      const roofH = roofBot - roofTop;
      for (let y = roofTop; y < roofBot; y++) {
        const t = (y - roofTop) / roofH;
        const inset = Math.max(0, Math.round((1 - t) * (type === 'storage' ? 2 : 6)));
        const row = Math.floor((y - roofTop) / 5);
        let col = (y - roofTop) % 5 === 4 ? roof[1] : roof[3];
        if (t < 0.1) col = roof[4];
        if (t > 0.92) col = roof[0];
        px(inset, y, col, W - inset * 2, 1);
        if (!isOrc && (y - roofTop) % 5 !== 4) for (let x = inset + (row % 2) * 4; x < W - inset; x += 8) px(x, y, roof[2], 1, 1);
        if (isOrc && (y % 3 === 0)) for (let x = inset; x < W - inset; x += 2) if (r.next() < 0.4) px(x, y, roof[r.chance(0.5) ? 2 : 4], 1, 2);
      }
      // sombra lateral do telhado e beiral
      px(0, roofBot - 3, roof[0], W, 3);
      px(0, roofBot, 'rgba(0,0,0,0.25)', W, 3);
      if (isOrc) { // ossos e espinhos
        for (let x = 6; x < W - 6; x += 14) { px(x, roofTop + 2, '#e8e0c8', 2, 8); px(x - 2, roofTop + 2, '#e8e0c8', 6, 2); px(x - 1, roofTop, '#e8e0c8', 4, 2); }
      }
      if (isElf) { for (let x = 4; x < W - 4; x += 9) { px(x, roofTop + 3 + (x % 5), '#4a9a40', 4, 3); px(x + 1, roofTop + 3 + (x % 5), '#7cd06a', 2, 1); } }
      if (type === 'storage') { px(0, roofTop + 2, roof[2], W, 2); }
    }
    if (snow && type !== 'tower' && type !== 'arcane') for (let x = 1; x < W - 1; x++) if (r.next() < 0.9) px(x, roofTop + (x % 5 === 0 ? 2 : 0), '#f4f8fb', 1, r.int(3, 6));
    if (snow && (type === 'tower' || type === 'arcane')) for (let x = 2; x < W - 2; x += 10) px(x, 2, '#f4f8fb', 6, 2);
    // ---- porta ----
    const doorW = type === 'hall' || type === 'barracks' || type === 'temple' ? 18 : 14;
    const dx = Math.floor(W / 2 - doorW / 2);
    const doorH = Math.min(26, wallH - 6);
    px(dx - 2, total - doorH - 2, beam, doorW + 4, doorH + 2);
    px(dx, total - doorH, isOrc ? '#3a2416' : '#7a4a26', doorW, doorH);
    for (let x = dx + 3; x < dx + doorW; x += 4) px(x, total - doorH, isOrc ? '#2a180e' : '#5e3818', 1, doorH);
    px(dx, total - doorH, isOrc ? '#4a3020' : '#9a6436', doorW, 1);
    px(dx + doorW - 4, total - doorH / 2, '#e0c060', 2, 2);
    if (type === 'hall' || type === 'temple') { px(dx - 2, total - doorH - 5, beam, doorW + 4, 3); px(dx, total - doorH - 6, beam, doorW, 1); }
    // ---- janelas ----
    const win = (x, y = wy + 8) => {
      px(x - 1, y - 1, beam, 12, 12); px(x, y, '#1f2b45', 10, 10); px(x + 1, y + 1, '#3d5a8a', 4, 4); px(x + 5, y + 5, '#2b3f66', 4, 4);
      px(x + 4, y, beam, 2, 10); px(x, y + 4, beam, 10, 2); px(x - 2, y + 10, beamL, 14, 2);
    };
    if (type !== 'storage' && type !== 'tower' && type !== 'arcane') {
      if (W >= 96) { win(10); win(W - 20); if (W >= 128) { win(dx - 26); win(dx + doorW + 16); } }
      else win(6);
    }
    // ---- detalhes ----
    if (type === 'hall') {
      px(W - 14, 0, '#3b2414', 2, 30); px(W - 12, 2, color, 12, 9); px(W - 12, 2, shade(color, 1.3), 12, 2); px(W - 12, 9, shade(color, 0.7), 12, 2);
      px(8, 2, '#3b2414', 2, 26); px(10, 4, color, 10, 8); px(10, 4, shade(color, 1.3), 10, 2);
      px(W / 2 - 8, wy + 4, '#e0c060', 16, 3); px(W / 2 - 3, wy + 1, '#ffd23f', 6, 3);
    }
    if (type === 'barracks') {
      const cx = W / 2;
      for (let k = 0; k < 14; k++) { px(cx - 10 + k, wy + 4 + k * 0.9, '#cfd8dc', 2, 2); px(cx + 10 - k, wy + 4 + k * 0.9, '#cfd8dc', 2, 2); }
      px(cx - 13, wy + 15, '#6b4426', 6, 2); px(cx + 7, wy + 15, '#6b4426', 6, 2);
      px(6, wy - 14, '#3b2414', 2, 14); px(8, wy - 14, color, 8, 6);
      px(W - 22, total - 12, '#6b4426', 14, 2); for (let x = W - 21; x < W - 8; x += 4) px(x, total - 22, '#b0b2b8', 1, 10);
    }
    if (type === 'smithy') {
      px(W - 18, 0, '#5c6067', 10, wy); px(W - 20, 0, '#4d5157', 14, 4); px(W - 17, 4, '#7d7f86', 2, wy - 4);
      px(6, total - 12, '#2e3034', 16, 4); px(8, total - 16, '#4d5157', 12, 4); px(10, total - 17, '#7d7f86', 8, 1);
      px(W - 30, total - 14, '#e8541c', 6, 4); px(W - 29, total - 13, '#ffb02e', 4, 2);
    }
    if (type === 'tavern') {
      px(W - 26, wy - 2, '#4a2e1a', 2, 14); px(W - 34, wy + 10, '#4a2e1a', 18, 2);
      px(W - 32, wy + 12, '#c08a28', 14, 10); px(W - 30, wy + 14, '#f6e3a0', 6, 6); px(W - 24, wy + 15, '#f6e3a0', 2, 3);
      px(6, total - 10, '#6b4426', 10, 8); px(7, total - 10, '#8a5a30', 8, 1); px(8, total - 6, '#4a2e1a', 6, 1);
    }
    if (type === 'temple') {
      const cx = W / 2;
      px(cx - 8, 0, wall[2], 16, 34); px(cx - 8, 0, wall[3], 2, 34); px(cx + 6, 0, wall[1], 2, 34);
      px(cx - 10, 0, wall[0], 20, 3);
      px(cx - 4, 8, '#1f2b45', 8, 12); px(cx - 2, 10, '#ffd23f', 4, 6);
      px(cx - 1, -0, '#ffd23f', 2, 1);
      px(cx - 4, wy + 6, '#ffd23f', 8, 2); px(cx - 1, wy + 3, '#ffd23f', 2, 8);
    }
    if (type === 'storage') {
      px(4, total - 14, '#6b4426', 12, 12); px(5, total - 13, '#a87040', 10, 1); px(5, total - 8, '#8a5a30', 10, 1);
      px(W - 18, total - 12, '#6b4426', 12, 10); px(W - 17, total - 11, '#a87040', 10, 1);
      px(W - 16, total - 18, '#c49a64', 8, 6); px(W - 15, total - 17, '#e0c090', 6, 1);
      px(20, total - 8, '#d8c070', 8, 6); px(21, total - 8, '#f0e090', 6, 1);
    }
    px(0, total - 1, 'rgba(0,0,0,0.35)', W, 1);
    return c;
  }
}

// --------------- Animais (mesma densidade dos personagens) ---------------
const ANIMAL_DEF = {
  deer: { w: 20, h: 18, body: ['#6a4020', '#8a5a30', '#b07848', '#d0a070'] },
  wolf: { w: 20, h: 14, body: ['#3e4247', '#5d636a', '#868d95', '#aab2ba'] },
  bear: { w: 26, h: 19, body: ['#2a180e', '#46291a', '#63402a', '#80583a'] },
  boar: { w: 19, h: 13, body: ['#2e221c', '#4a382e', '#65503f', '#806650'] },
  sheep: { w: 18, h: 14, body: ['#a8a296', '#d6d0c4', '#efeae0', '#ffffff'] },
  chicken: { w: 11, h: 11, body: ['#b0aa9e', '#e6e2d8', '#f6f3ee', '#ffffff'] },
  mule: { w: 24, h: 22, body: ['#3e2a1c', '#5e4230', '#7a5a42', '#94745a'] },
};
export const ANIMAL_SIZE = ANIMAL_DEF;

export class AnimalArt {
  constructor() { this.cache = new Map(); }
  get(kind, frame, male = false) {
    const key = `${kind}|${frame}|${male}`;
    let c = this.cache.get(key);
    if (!c) { c = this._make(kind, frame, male); this.cache.set(key, c); }
    return c;
  }
  _make(kind, f, male) {
    if (kind === 'dragon') return this._dragon(f);
    const d = ANIMAL_DEF[kind];
    return painter(d.w, d.h, (px) => {
      const [dk, md, lt, hl] = d.body;
      const legY = d.h - 5;
      const legs = (xs) => xs.forEach((x, k) => { const fwd = (f === 1) === (k % 2 === 0); px(x + (fwd ? 1 : 0), legY, dk, 2, 5); px(x + (fwd ? 1 : 0), legY + 4, '#1a1410', 2, 1); });
      if (kind === 'deer') {
        legs([4, 7, 13, 16]);
        px(3, 6, md, 15, 7); px(4, 6, lt, 13, 2); px(4, 12, dk, 14, 1); px(6, 9, lt, 8, 1);
        px(15, 2, md, 4, 7); px(17, 3, md, 3, 3); px(19, 4, '#2b1a10'); px(16, 3, '#111');
        px(15, 1, md, 2, 2); px(1, 6, '#f2efe8', 3, 3);
        if (male) { px(15, 0, '#d9c29a', 1, 2); px(18, 0, '#d9c29a', 1, 2); px(14, 0, '#d9c29a'); px(19, 0, '#d9c29a'); }
      } else if (kind === 'wolf') {
        legs([3, 6, 12, 15]);
        px(3, 4, md, 14, 6); px(4, 4, lt, 12, 2); px(3, 9, dk, 14, 1);
        px(14, 2, md, 5, 6); px(18, 5, md, 2, 2); px(19, 5, '#222'); px(15, 0, md, 1, 3); px(17, 0, md, 1, 3); px(16, 3, '#e8d040');
        px(0, 4, md, 4, 2); px(0, 3, lt, 2, 1);
      } else if (kind === 'bear') {
        legs([4, 8, 16, 20]);
        px(2, 4, md, 22, 10); px(4, 3, md, 16, 1); px(5, 4, lt, 15, 3); px(2, 13, dk, 22, 1);
        px(20, 3, md, 6, 7); px(24, 7, '#2b1a10', 2, 2); px(21, 2, md, 2, 2); px(23, 4, '#111');
      } else if (kind === 'boar') {
        legs([3, 6, 11, 14]);
        px(2, 3, md, 14, 7); px(3, 2, dk, 12, 2); px(2, 9, dk, 14, 1);
        px(15, 4, md, 4, 5); px(18, 7, '#d9a090', 1, 2); px(17, 8, '#f2efe8', 1, 2); px(16, 5, '#111');
      } else if (kind === 'sheep') {
        legs([4, 7, 11, 14]);
        for (let k = 0; k < 16; k++) px(2 + (k % 8) * 2, 3 + ((k / 8) | 0) * 4, k % 2 ? hl : lt, 3, 4);
        px(14, 4, '#3a3a3a', 4, 5); px(16, 5, '#fff');
      } else if (kind === 'mule') {
        legs([5, 8, 16, 19]);
        px(4, 8, md, 17, 9); px(5, 8, lt, 15, 2); px(4, 16, dk, 17, 1);
        px(19, 3, md, 4, 8); px(21, 2, md, 3, 3); px(23, 5, dk, 1, 3); px(21, 0, dk, 1, 3); px(19, 0, dk, 1, 3); px(21, 4, '#111');
        px(1, 8, dk, 3, 5);
        // cargas
        px(6, 4, '#8a6436', 7, 6); px(7, 5, '#b08a50', 5, 1); px(6, 9, '#5b3a20', 7, 1);
        px(12, 5, '#c8b89a', 6, 5); px(13, 6, '#e0d4ba', 4, 1); px(9, 3, '#6b4426', 6, 1);
      } else if (kind === 'chicken') {
        px(3, 8, '#e0a020', 1, 3); px(6, 8, '#e0a020', 1, 3);
        px(2, 3, md, 7, 6); px(3, 3, lt, 5, 2); px(8, 1, md, 2, 4); px(9, 0, '#d0302a', 1, 2); px(10, 2, '#e0a020'); px(9, 2, '#111');
        if (f) px(1, 2, lt, 2, 2);
      }
    });
  }
  _dragon(f) {
    return painter(64, 48, (px) => {
      const b = ['#5a1616', '#8c2424', '#b83a30', '#e0604a'], wing = f ? 0 : 1;
      for (let k = 0; k < 22; k++) { const h = wing ? 22 - k * 0.7 : 6 + k * 0.5; px(14 + k, 22 - h, k % 4 ? '#7a2424' : '#4a1414', 1, h); }
      px(13, 22 - (wing ? 22 : 6), '#3a1010', 23, 1);
      for (let k = 0; k < 16; k++) px(k, 28 + Math.round(Math.sin(k / 3) * 3), b[k % 3], 2, 4);
      px(0, 26, '#f0c040', 3, 3);
      px(12, 22, b[1], 30, 12); px(14, 22, b[2], 26, 3); px(14, 32, '#e6b070', 25, 3);
      for (let x = 16; x < 40; x += 4) px(x, 21, b[0], 2, 2);
      px(17, 34, b[0], 4, 8); px(33, 34, b[0], 4, 8); px(16, 41, '#2a0a0a', 6, 1); px(32, 41, '#2a0a0a', 6, 1);
      px(39, 16, b[1], 6, 10); px(42, 10, b[1], 13, 8); px(52, 13, b[2], 6, 4); px(47, 12, '#ffe14a', 3, 2);
      px(44, 7, '#e6d0a0', 2, 4); px(49, 7, '#e6d0a0', 2, 4); px(55, 16, '#3a1010', 3, 1);
    });
  }
}

// --------------- Efeitos ---------------
export function makeFlames() {
  const frames = [];
  for (let f = 0; f < 4; f++) {
    frames.push(painter(20, 28, (px) => {
      const r = new RNG(f * 13 + 5);
      for (let y = 27; y >= 3; y--) {
        const w = Math.max(1, Math.round((y - 3) * 0.55 + r.next() * 3));
        const x0 = 10 - (w >> 1) + Math.round(Math.sin(y * 0.5 + f * 1.7) * 2);
        for (let x = 0; x < w; x++) {
          const edge = x === 0 || x === w - 1;
          px(x0 + x, y, y < 9 ? '#ffe680' : edge ? '#c93c14' : y < 17 ? '#ffb02e' : '#f07a1e');
        }
      }
    }));
  }
  return frames;
}
export function makeCrown() {
  return painter(9, 6, (px) => {
    px(0, 2, '#e0a82a', 9, 4); px(0, 0, '#ffd23f', 1, 2); px(4, 0, '#ffd23f', 1, 2); px(8, 0, '#ffd23f', 1, 2);
    px(1, 3, '#fff2b0', 7, 1); px(2, 4, '#d0302a'); px(6, 4, '#2e86de');
  });
}
