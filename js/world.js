// Mundo: grade de tiles, objetos, geração procedural e regiões conectadas.
import { T, O, TILE_COST, CHUNK, OBJ_BLOCKS, OBJ_SLOW, isTree, isWater, ORES, isOre } from './config.js';
import { Noise, RNG, clamp } from './util.js';

export class World {
  constructor(w, h, seed) {
    this.w = w; this.h = h; this.seed = seed;
    const n = w * h;
    this.tiles = new Uint8Array(n);
    this.obj = new Uint8Array(n);
    this.oval = new Uint8Array(n);   // crescimento / estágio
    this.ohp = new Uint8Array(n);    // "vida" do objeto (recursos restantes)
    this.bld = new Int32Array(n).fill(-1); // id da construção no tile
    this.owner = new Int16Array(n).fill(-1); // território (id do reino)
    this.foot = new Uint8Array(n);   // pisoteio -> estradas
    this.fire = new Uint8Array(n);   // intensidade do fogo
    this.variant = new Uint8Array(n);// variação visual
    this.region = new Int32Array(n);
    this.chunksW = Math.ceil(w / CHUNK); this.chunksH = Math.ceil(h / CHUNK);
    this.dirty = new Set();
    this.fires = new Set();
    this.regionsDirty = false;
  }
  idx(x, y) { return y * this.w + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  passable(i) { return TILE_COST[this.tiles[i]] > 0 && !OBJ_BLOCKS(this.obj[i]); }
  moveCost(i) {
    let c = TILE_COST[this.tiles[i]];
    if (this.tiles[i] === T.WATER) c = 3;
    return c * OBJ_SLOW(this.obj[i]);
  }

  markDirty(x, y) {
    const cx = (x / CHUNK) | 0, cy = (y / CHUNK) | 0;
    this.dirty.add(cy * this.chunksW + cx);
    // objetos altos invadem o chunk de cima
    if (y % CHUNK < 4 && cy > 0) this.dirty.add((cy - 1) * this.chunksW + cx);
    if (x % CHUNK === 0 && cx > 0) this.dirty.add(cy * this.chunksW + cx - 1);
    if (x % CHUNK === CHUNK - 1 && cx < this.chunksW - 1) this.dirty.add(cy * this.chunksW + cx + 1);
  }
  markAllDirty() { for (let i = 0; i < this.chunksW * this.chunksH; i++) this.dirty.add(i); }

  setTile(x, y, t) {
    const i = this.idx(x, y);
    if (this.tiles[i] === t) return;
    const wasPass = TILE_COST[this.tiles[i]] > 0;
    this.tiles[i] = t;
    if ((TILE_COST[t] > 0) !== wasPass) this.regionsDirty = true;
    this.markDirty(x, y);
  }
  setObj(x, y, o, val = 0, hp = 0) {
    const i = this.idx(x, y);
    this.obj[i] = o; this.oval[i] = val; this.ohp[i] = hp;
    this.markDirty(x, y);
  }

  // ---------------- Geração ----------------
  // clima: { temp, rain, mountains, coastal } vindo do tile do planeta (opcional)
  generate(climate = null) {
    const C = climate || { temp: 0.5, rain: 0.5, mountains: 0.15, coastal: true };
    const { w, h } = this;
    const r = new RNG(this.seed);
    const nE = new Noise(this.seed), nM = new Noise(this.seed + 101), nT = new Noise(this.seed + 202), nD = new Noise(this.seed + 303);
    const N = w * h;
    const elev = new Float32Array(N), moist = new Float32Array(N), temp = new Float32Array(N);
    const sc = 3.2 / Math.max(w, h) * 1.0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const nx = x / w - 0.5, ny = y / h - 0.5;
      // distorção de domínio para costas mais orgânicas
      const dx = (nD.fbm(x * sc * 2, y * sc * 2, 3) - 0.5) * 0.25;
      const dy = (nD.fbm(x * sc * 2 + 50, y * sc * 2 + 50, 3) - 0.5) * 0.25;
      const d = Math.sqrt((nx + dx) ** 2 * 3.2 + (ny + dy) ** 2 * 3.6);
      let e = nE.fbm(x * sc * 4, y * sc * 4, 6);
      e = C.coastal ? e * 1.25 - d * d * 1.15 + 0.15 : e * 1.25 - d * d * 0.25;
      elev[i] = e;
      moist[i] = nM.fbm(x * sc * 3.5 + 10, y * sc * 3.5 + 10, 4) + (C.rain - 0.5) * 0.55;
      temp[i] = C.temp + 0.22 * (y / h - 0.5) + 0.35 * (nT.fbm(x * sc * 2, y * sc * 2, 3) - 0.5);
    }
    const sorted = Array.from(elev).sort((a, b) => a - b);
    const q = p => sorted[Math.floor(p * (N - 1))];
    const mtn = Math.min(1, C.mountains || 0);
    const deep = q(C.coastal ? 0.26 : 0.015), sea = q(C.coastal ? 0.34 : 0.05), beach = q(C.coastal ? 0.37 : 0.07), hill = q(0.86 - mtn * 0.2), mount = q(0.94 - mtn * 0.14);
    this.levels = { deep, sea, beach, hill, mount };

    for (let i = 0; i < N; i++) {
      const e = elev[i], m = moist[i];
      const t = temp[i] - Math.max(0, e - hill) * 1.2;
      let tile;
      if (e < deep) tile = T.DEEP;
      else if (e < sea) tile = T.WATER;
      else if (e >= mount) tile = T.MOUNTAIN;
      else if (e >= hill) tile = t < 0.3 ? T.SNOW : T.HILL;
      else if (e < beach) tile = t < 0.25 ? T.SNOW : T.SAND;
      else if (t < 0.28) tile = T.SNOW;
      else if (m < 0.38 && t > 0.62) tile = T.DRY;
      else if (m > 0.62 && e < beach + 0.05) tile = T.SWAMP;
      else if (m > 0.5) tile = T.FOREST;
      else tile = T.GRASS;
      this.tiles[i] = tile;
      this.variant[i] = (r.next() * 256) | 0;
    }
    this._rivers(r, elev);
    this._decorate(r, moist, temp);
    this.computeRegions();
  }

  _rivers(r, elev) {
    const { w, h } = this;
    const count = Math.round((w * h) / 7000);
    for (let k = 0; k < count; k++) {
      // começa em um ponto alto
      let best = -1, be = -1;
      for (let t = 0; t < 60; t++) {
        const x = r.int(4, w - 5), y = r.int(4, h - 5), i = y * w + x;
        if (elev[i] > be && this.tiles[i] !== T.MOUNTAIN && elev[i] < this.levels.mount) { be = elev[i]; best = i; }
      }
      if (best < 0) continue;
      let x = best % w, y = (best / w) | 0;
      const visited = new Set();
      for (let step = 0; step < 400; step++) {
        const i = y * w + x;
        if (isWater(this.tiles[i]) && step > 3) break;
        visited.add(i);
        this.tiles[i] = T.WATER;
        if (r.chance(0.35)) { const j = Math.min(w - 1, x + 1) + y * w; if (this.tiles[j] !== T.MOUNTAIN) this.tiles[j] = T.WATER; }
        // desce para o vizinho mais baixo (com um pouco de aleatoriedade)
        let nb = -1, ne = Infinity;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue;
          const j = ny * w + nx;
          if (visited.has(j)) continue;
          const ev = elev[j] + r.next() * 0.02;
          if (ev < ne) { ne = ev; nb = j; }
        }
        if (nb < 0) break;
        elev[nb] = Math.min(elev[nb], elev[i]);
        x = nb % w; y = (nb / w) | 0;
      }
    }
  }

  _decorate(r, moist, temp) {
    const N = this.w * this.h;
    for (let i = 0; i < N; i++) {
      const t = this.tiles[i];
      const p = r.next();
      let o = O.NONE;
      switch (t) {
        case T.FOREST: if (p < 0.5) o = temp[i] < 0.42 ? O.PINE : (r.chance(0.8) ? O.OAK : O.PINE); else if (p < 0.53) o = O.BUSH; break;
        case T.GRASS: if (p < 0.035) o = O.OAK; else if (p < 0.07) o = O.FLOWER; else if (p < 0.085) o = O.BUSH; else if (p < 0.088) o = O.ROCK; break;
        case T.DRY: if (p < 0.02) o = O.CACTUS; else if (p < 0.035) o = O.PALM; else if (p < 0.045) o = O.ROCK; else if (p < 0.05) o = O.COPPER; else if (p < 0.053) o = O.TIN; break;
        case T.SAND: if (p < 0.02 && temp[i] > 0.5) o = O.PALM; break;
        case T.SNOW: if (p < 0.16) o = O.PINE; else if (p < 0.18) o = O.ROCK; else if (p < 0.186) o = O.SILVER; else if (p < 0.189) o = O.GEMS; break;
        case T.HILL: if (p < 0.11) o = O.ROCK; else if (p < 0.145) o = O.IRON; else if (p < 0.17) o = O.COPPER; else if (p < 0.185) o = O.TIN; else if (p < 0.205) o = O.COAL; else if (p < 0.212) o = O.GOLD; else if (p < 0.217) o = O.SILVER; else if (p < 0.22) o = O.GEMS; else if (p < 0.24) o = O.PINE; break;
        case T.SWAMP: if (p < 0.12) o = O.OAK; else if (p < 0.15) o = O.BUSH; break;
      }
      if (o) {
        this.obj[i] = o;
        this.oval[i] = o === O.BUSH ? 3 : (isTree(o) ? 255 : 0);
        this.ohp[i] = o === O.ROCK ? 6 : isOre(o) ? ORES[o].hp : isTree(o) ? 4 : 0;
      }
    }
    // veios raros: mitril e adamantina junto às montanhas, cristais arcanos em florestas e pântanos
    const place = (o, n, pred) => {
      for (let t = 0, k = 0; t < 4000 && k < n; t++) {
        const i = (r.next() * N) | 0;
        if (this.obj[i] || !pred(i)) continue;
        this.obj[i] = o; this.oval[i] = 0; this.ohp[i] = ORES[o].hp; k++;
        // pequenos aglomerados
        for (const d of [1, -1, this.w, -this.w]) { const j = i + d; if (j >= 0 && j < N && !this.obj[j] && pred(j) && r.chance(0.35) && k < n) { this.obj[j] = o; this.ohp[j] = ORES[o].hp; k++; } }
      }
    };
    const nearMountain = i => { const x = i % this.w; for (const d of [1, -1, this.w, -this.w, 2, -2]) { const j = i + d; if (j >= 0 && j < N && Math.abs((j % this.w) - x) <= 2 && this.tiles[j] === T.MOUNTAIN) return true; } return false; };
    const scale = N / (120 * 90);
    place(O.MITHRIL, Math.max(2, Math.round(4 * scale)), i => this.tiles[i] === T.HILL && nearMountain(i));
    place(O.ADAMANT, Math.max(1, Math.round(2 * scale)), i => this.tiles[i] === T.HILL && nearMountain(i));
    place(O.ARCANE, Math.max(2, Math.round(5 * scale)), i => this.tiles[i] === T.SWAMP || this.tiles[i] === T.FOREST || this.tiles[i] === T.SNOW);
    // garante metais básicos para começar
    for (const o of [O.IRON, O.COPPER, O.TIN, O.COAL]) {
      let c = 0; for (let i = 0; i < N; i++) if (this.obj[i] === o) c++;
      if (c < 6) place(o, 6 - c, i => this.tiles[i] === T.HILL || this.tiles[i] === T.GRASS || this.tiles[i] === T.DRY);
    }
  }

  computeRegions() {
    const { w, h } = this, N = w * h;
    this.region.fill(-1);
    this.regionSize = [];
    let id = 0;
    const stack = new Int32Array(N);
    for (let s = 0; s < N; s++) {
      if (this.region[s] !== -1 || TILE_COST[this.tiles[s]] === 0) continue;
      let sp = 0, size = 0;
      stack[sp++] = s; this.region[s] = id;
      while (sp) {
        const i = stack[--sp]; size++;
        const x = i % w, y = (i / w) | 0;
        if (x > 0) { const j = i - 1; if (this.region[j] === -1 && TILE_COST[this.tiles[j]] > 0) { this.region[j] = id; stack[sp++] = j; } }
        if (x < w - 1) { const j = i + 1; if (this.region[j] === -1 && TILE_COST[this.tiles[j]] > 0) { this.region[j] = id; stack[sp++] = j; } }
        if (y > 0) { const j = i - w; if (this.region[j] === -1 && TILE_COST[this.tiles[j]] > 0) { this.region[j] = id; stack[sp++] = j; } }
        if (y < h - 1) { const j = i + w; if (this.region[j] === -1 && TILE_COST[this.tiles[j]] > 0) { this.region[j] = id; stack[sp++] = j; } }
      }
      this.regionSize[id] = size;
      id++;
    }
    this.regionsDirty = false;
  }
  sameRegion(a, b) { return this.region[a] >= 0 && this.region[a] === this.region[b]; }
  biggestRegion() {
    let best = 0;
    for (let i = 1; i < this.regionSize.length; i++) if (this.regionSize[i] > this.regionSize[best]) best = i;
    return best;
  }

  // Busca em anel o tile mais próximo que satisfaz pred (limitado a raio)
  findNear(x, y, radius, pred) {
    x |= 0; y |= 0;
    for (let r = 0; r <= radius; r++) {
      let best = -1, bd = Infinity;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= this.h) continue;
        const step = (dy === -r || dy === r) ? 1 : 2 * r;
        for (let dx = -r; dx <= r; dx += step || 1) {
          const xx = x + dx; if (xx < 0 || xx >= this.w) continue;
          const i = yy * this.w + xx;
          if (pred(i, xx, yy)) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  // tile adjacente passável a um alvo
  adjacentPassable(i, fromRegion = -1) {
    const x = i % this.w, y = (i / this.w) | 0;
    const opts = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (const [dx, dy] of opts) {
      const nx = x + dx, ny = y + dy;
      if (!this.inb(nx, ny)) continue;
      const j = ny * this.w + nx;
      if (this.passable(j) && (fromRegion < 0 || this.region[j] === fromRegion)) return j;
    }
    return -1;
  }
  isBuildableArea(x0, y0, w, h, margin = 1) {
    for (let y = y0 - margin; y < y0 + h + margin; y++) for (let x = x0 - margin; x < x0 + w + margin; x++) {
      if (!this.inb(x, y)) return false;
      const i = y * this.w + x;
      const t = this.tiles[i];
      if (!(t === T.SAND || t === T.GRASS || t === T.FOREST || t === T.DRY || t === T.SNOW || t === T.ROAD || t === T.ASH || t === T.HILL || (t === T.FARM && (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h)))) return false;
      if (this.bld[i] >= 0) return false;
      const o = this.obj[i];
      if (o === O.ROCK || isOre(o) || o === O.GRAVE || o === O.CROP) {
        if (x >= x0 && y >= y0 && x < x0 + w && y < y0 + h) return false;
      }
    }
    return true;
  }
}
export { clamp };
