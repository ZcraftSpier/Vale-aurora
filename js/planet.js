// Planeta: globo geodésico (hexágonos + 12 pentágonos) com biomas, gerado proceduralmente.
// Renderizado em baixa resolução e ampliado sem suavização, para combinar com a pixel art.
import { RNG } from './util.js';

// ---------- ruído 3D ----------
class Noise3 {
  constructor(seed) {
    const r = new RNG(seed);
    this.p = new Uint8Array(512);
    const perm = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < 512; i++) this.p[i] = perm[i & 255];
    this.v = new Float32Array(256); for (let i = 0; i < 256; i++) this.v[i] = r.next();
  }
  h(x, y, z) { const p = this.p; return this.v[p[(p[(p[x & 255] + y) & 511] + z) & 511]]; }
  noise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
    const L = (a, b, t) => a + (b - a) * t;
    const c00 = L(this.h(ix, iy, iz), this.h(ix + 1, iy, iz), sx), c10 = L(this.h(ix, iy + 1, iz), this.h(ix + 1, iy + 1, iz), sx);
    const c01 = L(this.h(ix, iy, iz + 1), this.h(ix + 1, iy, iz + 1), sx), c11 = L(this.h(ix, iy + 1, iz + 1), this.h(ix + 1, iy + 1, iz + 1), sx);
    return L(L(c00, c10, sy), L(c01, c11, sy), sz);
  }
  fbm(x, y, z, o = 5) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < o; i++) { s += this.noise(x * f, y * f, z * f) * a; n += a; a *= 0.5; f *= 2; } return s / n; }
}

export const BIOMES = {
  ocean:    { name: 'Oceano', color: '#2a5a9a', hab: 0 },
  shallow:  { name: 'Mar raso', color: '#3a78b8', hab: 0 },
  ice:      { name: 'Geleira', color: '#e8f0f6', hab: 0.05, temp: 0.0, rain: 0.4 },
  tundra:   { name: 'Tundra', color: '#9aa88a', hab: 0.35, temp: 0.12, rain: 0.35 },
  boreal:   { name: 'Floresta boreal', color: '#3d6b48', hab: 0.6, temp: 0.25, rain: 0.6 },
  temperate:{ name: 'Floresta temperada', color: '#4f8a3a', hab: 1, temp: 0.5, rain: 0.65 },
  grassland:{ name: 'Pradarias', color: '#86b04e', hab: 1, temp: 0.55, rain: 0.42 },
  swamp:    { name: 'Pântano', color: '#4e6a3e', hab: 0.5, temp: 0.6, rain: 0.9 },
  steppe:   { name: 'Estepe árida', color: '#b8ae62', hab: 0.6, temp: 0.7, rain: 0.25 },
  desert:   { name: 'Deserto', color: '#e0c880', hab: 0.25, temp: 0.85, rain: 0.08 },
  jungle:   { name: 'Selva', color: '#2f7a2a', hab: 0.6, temp: 0.85, rain: 0.9 },
  mountains:{ name: 'Montanhas', color: '#8a8478', hab: 0.3, temp: 0.3, rain: 0.4, elev: 1 },
};

const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };

export class Planet {
  constructor(seed, freq = 16) {
    this.seed = seed; this.freq = freq;
    this.build();
    this.generate();
  }
  // icosfera subdividida; os vértices são os centros dos tiles
  build() {
    const t = (1 + Math.sqrt(5)) / 2;
    const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
    const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const n = this.freq;
    const verts = [], key = new Map();
    const add = (p) => { const q = norm(p); const k = q.map(c => Math.round(c * 1e5)).join(','); let i = key.get(k); if (i === undefined) { i = verts.length; verts.push(q); key.set(k, i); } return i; };
    const faces = [];
    for (const [a, b, c] of F) {
      const A = V[a], B = V[b], C = V[c];
      const grid = [];
      for (let i = 0; i <= n; i++) {
        grid[i] = [];
        for (let j = 0; j <= n - i; j++) {
          const u = i / n, v = j / n, w = 1 - u - v;
          grid[i][j] = add([A[0] * w + B[0] * u + C[0] * v, A[1] * w + B[1] * u + C[1] * v, A[2] * w + B[2] * u + C[2] * v]);
        }
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
        faces.push([grid[i][j], grid[i + 1][j], grid[i][j + 1]]);
        if (j < n - i - 1) faces.push([grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]);
      }
    }
    this.pos = verts;
    const N = verts.length;
    const adjFaces = Array.from({ length: N }, () => []);
    const nb = Array.from({ length: N }, () => new Set());
    const cent = faces.map(f => norm([0, 1, 2].reduce((s, k) => [s[0] + verts[f[k]][0], s[1] + verts[f[k]][1], s[2] + verts[f[k]][2]], [0, 0, 0])));
    faces.forEach((f, fi) => { for (let k = 0; k < 3; k++) { adjFaces[f[k]].push(fi); nb[f[k]].add(f[(k + 1) % 3]); nb[f[k]].add(f[(k + 2) % 3]); } });
    this.nb = nb.map(s => [...s]);
    // polígono de cada tile: centróides das faces vizinhas em ordem angular
    this.poly = verts.map((p, i) => {
      const ref = Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const e1 = norm([ref[1] * p[2] - ref[2] * p[1], ref[2] * p[0] - ref[0] * p[2], ref[0] * p[1] - ref[1] * p[0]]);
      const e2 = [p[1] * e1[2] - p[2] * e1[1], p[2] * e1[0] - p[0] * e1[2], p[0] * e1[1] - p[1] * e1[0]];
      return adjFaces[i].map(fi => cent[fi]).sort((a, b) => Math.atan2(a[0] * e2[0] + a[1] * e2[1] + a[2] * e2[2], a[0] * e1[0] + a[1] * e1[1] + a[2] * e1[2]) - Math.atan2(b[0] * e2[0] + b[1] * e2[1] + b[2] * e2[2], b[0] * e1[0] + b[1] * e1[1] + b[2] * e1[2]));
    });
    this.count = N;
  }
  generate() {
    const N = this.count, ne = new Noise3(this.seed), nr = new Noise3(this.seed + 7), nt = new Noise3(this.seed + 13);
    this.elev = new Float32Array(N); this.temp = new Float32Array(N); this.rain = new Float32Array(N);
    this.biome = new Array(N); this.lat = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const [x, y, z] = this.pos[i];
      this.elev[i] = ne.fbm(x * 1.6 + 5, y * 1.6 + 5, z * 1.6 + 5, 6);
      this.rain[i] = nr.fbm(x * 2 + 9, y * 2 + 9, z * 2 + 9, 4);
      this.lat[i] = Math.asin(y) / (Math.PI / 2); // -1 sul .. 1 norte
    }
    const sorted = Array.from(this.elev).sort((a, b) => a - b);
    const sea = sorted[Math.floor(N * 0.58)], shallow = sorted[Math.floor(N * 0.52)], mount = sorted[Math.floor(N * 0.93)];
    this.seaLevel = sea;
    for (let i = 0; i < N; i++) {
      const e = this.elev[i];
      const t = Math.max(0, Math.min(1, 1 - Math.abs(this.lat[i]) * 1.05 + (nt.fbm(this.pos[i][0] * 3, this.pos[i][1] * 3, this.pos[i][2] * 3, 3) - 0.5) * 0.3 - Math.max(0, e - sea) * 1.2));
      this.temp[i] = t;
      const r = Math.max(0, Math.min(1, (this.rain[i] - 0.3) * 2.2));
      this.rain[i] = r;
      let b;
      if (e < shallow) b = t < 0.08 ? 'ice' : 'ocean';
      else if (e < sea) b = t < 0.08 ? 'ice' : 'shallow';
      else if (e > mount) b = 'mountains';
      else if (t < 0.1) b = 'ice';
      else if (t < 0.22) b = 'tundra';
      else if (t < 0.38) b = r > 0.35 ? 'boreal' : 'tundra';
      else if (t < 0.66) b = r > 0.78 ? 'swamp' : r > 0.5 ? 'temperate' : r > 0.25 ? 'grassland' : 'steppe';
      else b = r > 0.65 ? 'jungle' : r > 0.35 ? 'grassland' : r > 0.18 ? 'steppe' : 'desert';
      this.biome[i] = b;
    }
  }
  isLand(i) { const b = this.biome[i]; return b !== 'ocean' && b !== 'shallow'; }
  habitable(i) { return this.isLand(i) && BIOMES[this.biome[i]].hab >= 0.3; }
  coastal(i) { return this.nb[i].some(j => !this.isLand(j)); }
  // clima para gerar o mapa local
  climate(i) {
    return { temp: this.temp[i], rain: this.rain[i], mountains: this.biome[i] === 'mountains' ? 1 : this.nb[i].filter(j => this.biome[j] === 'mountains').length / 6, coastal: this.coastal(i), biome: this.biome[i] };
  }
  // distância angular (radianos)
  dist(a, b) { const p = this.pos[a], q = this.pos[b]; return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))); }
  tileDist(a, b) { return this.dist(a, b) / (Math.PI * 2 / (this.freq * 5.5)); }
  // ponto interpolado na geodésica
  slerp(a, b, t) {
    const p = this.pos[a], q = this.pos[b], d = this.dist(a, b);
    if (d < 1e-6) return p;
    const s = Math.sin(d), wa = Math.sin((1 - t) * d) / s, wb = Math.sin(t * d) / s;
    return [p[0] * wa + q[0] * wb, p[1] * wa + q[1] * wb, p[2] * wa + q[2] * wb];
  }
  // direção (0=norte,1=leste,2=sul,3=oeste) de b vista de a, no plano tangente
  bearing(a, b) {
    const p = this.pos[a], q = this.pos[b];
    const north = norm([-p[0] * p[1], 1 - p[1] * p[1], -p[2] * p[1]]);
    const east = [north[1] * p[2] - north[2] * p[1], north[2] * p[0] - north[0] * p[2], north[0] * p[1] - north[1] * p[0]];
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const ang = Math.atan2(d[0] * east[0] + d[1] * east[1] + d[2] * east[2], d[0] * north[0] + d[1] * north[1] + d[2] * north[2]);
    return ang; // radianos, 0 = norte, pi/2 = leste
  }
  nearestLand(i) { if (this.isLand(i)) return i; let best = i, bd = 9; for (let j = 0; j < this.count; j++) if (this.habitable(j)) { const d = this.dist(i, j); if (d < bd) { bd = d; best = j; } } return best; }
}

// ---------- visualização do globo ----------
export class GlobeView {
  constructor() {
    this.yaw = 0; this.pitch = 0.35; this.zoom = 1; this.cy = 0.5;
    this.small = document.createElement('canvas');
    this.dirty = true;
    this.stars = Array.from({ length: 160 }, () => [Math.random(), Math.random(), Math.random()]);
  }
  rot(v) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const x = v[0] * cy - v[2] * sy, z1 = v[0] * sy + v[2] * cy;
    const y = v[1] * cp - z1 * sp, z = v[1] * sp + z1 * cp;
    return [x, y, z];
  }
  lookAt(planet, i) {
    const [x, y, z] = planet.pos[i];
    this.yaw = Math.atan2(x, z); // gira o tile para a frente
    this.pitch = Math.atan2(y, Math.hypot(x, z));
    this.dirty = true;
  }
  // raio do globo em pixels de tela
  radius(W, H) { return Math.min(W, H) * 0.42 * this.zoom; }
  project(v, W, H) { const r = this.radius(W, H), p = this.rot(v); return [W / 2 + p[0] * r, H * this.cy - p[1] * r, p[2]]; }
  renderSmall(planet, W, H, colorOf) {
    // resolução baixa para visual pixelado
    const R = this.radius(W, H);
    const px = Math.max(2, Math.round(Math.min(W, H) / 260));
    const S = Math.ceil(R * 2 / px) + 4;
    const c = this.small;
    if (c.width !== S) { c.width = S; c.height = S; }
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, S, S);
    const r = (S - 4) / 2, cx = S / 2, cy = S / 2;
    const light = norm([-0.5, 0.6, 0.8]);
    for (let i = 0; i < planet.count; i++) {
      const p = this.rot(planet.pos[i]);
      if (p[2] < -0.15) continue;
      const poly = planet.poly[i];
      ctx.beginPath();
      let vis = false;
      for (let k = 0; k < poly.length; k++) {
        const q = this.rot(poly[k]);
        if (q[2] > 0) vis = true;
        const X = cx + q[0] * r, Y = cy - q[1] * r;
        if (k) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
      }
      if (!vis) continue;
      ctx.closePath();
      const l = Math.max(0, p[0] * light[0] + p[1] * light[1] + p[2] * light[2]);
      ctx.fillStyle = shadeCol(colorOf(i), 0.45 + l * 0.65);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6; ctx.stroke();
    }
    this.dirty = false;
    this.px = px; this.S = S;
  }
  draw(ctx, planet, W, H, colorOf, time) {
    ctx.fillStyle = '#070912'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#c8d0ff';
    for (const [x, y, b] of this.stars) { if ((b * 1000 + time / 900) % 1 > 0.08) ctx.fillRect(Math.floor(x * W), Math.floor(y * H), b > 0.8 ? 2 : 1, b > 0.8 ? 2 : 1); }
    if (this.dirty || this._W !== W || this._H !== H) { this._W = W; this._H = H; this.renderSmall(planet, W, H, colorOf); }
    const R = this.radius(W, H);
    // atmosfera
    const CY = H * this.cy;
    const g = ctx.createRadialGradient(W / 2, CY, R * 0.95, W / 2, CY, R * 1.12);
    g.addColorStop(0, 'rgba(120,180,255,0.35)'); g.addColorStop(1, 'rgba(120,180,255,0)');
    ctx.fillStyle = g; ctx.fillRect(W / 2 - R * 1.2, CY - R * 1.2, R * 2.4, R * 2.4);
    ctx.imageSmoothingEnabled = false;
    const size = this.S * this.px * (R * 2 / ((this.S - 4) * this.px));
    ctx.drawImage(this.small, W / 2 - size / 2, CY - size / 2, size, size);
  }
  pick(planet, sx, sy, W, H) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < planet.count; i++) {
      const [x, y, z] = this.project(planet.pos[i], W, H);
      if (z <= 0) continue;
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    const r = this.radius(W, H);
    return bd < (r * 0.12) ** 2 ? best : -1;
  }
}

function shadeCol(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
