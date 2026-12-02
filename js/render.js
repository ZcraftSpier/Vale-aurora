// Renderização: chunks de terreno pré-desenhados, unidades ordenadas por Y, efeitos, clima e noite.
import { TILE, HT, FT, CHUNK, T, O, isTree, isWater, DAY_TICKS } from './config.js';
import { icon } from './icons.js';
import { TileArt, ObjArt, BuildingArt, AnimalArt, PRIORITY, canvas, makeFlames, makeCrown, ANIMAL_SIZE } from './art.js';
import { chars3d } from './chars3d.js';
import { hexToRgb } from './util.js';

const CPX = CHUNK * TILE;
export const PSCALE = 1; // escala das pessoas em relação aos tiles

export class Renderer {
  constructor(cv, game) {
    this.cv = cv; this.ctx = cv.getContext('2d');
    this.g = game;
    this.tileArt = new TileArt(); this.objArt = new ObjArt(); this.bldArt = new BuildingArt(); this.animalArt = new AnimalArt();
    this.flames = makeFlames(); this.crown = makeCrown();
    this.chunks = new Map();
    this.cam = { x: 0, y: 0, z: 2 };
    this.dpr = 1;
    this.selected = null;
    this.hover = null;
    this.flash = 0;
    this.time = 0;
    this.drops = [];
    this.lightCv = canvas(1, 1);
    this.showTerritory = true;
    this.brush = null;
    game.on('flash', () => { this.flash = 1; });
  }
  evict() {
    const MAX0 = 44, MAX1 = 400;
    let n0 = 0, n1 = 0;
    for (const k of this.chunks.keys()) (k & 1) ? n1++ : n0++;
    if (n0 <= MAX0 && n1 <= MAX1) return;
    const list = [...this.chunks.entries()].filter(([k, v]) => (n0 > MAX0 ? !(k & 1) : (k & 1)) && v.used !== this.frameNo).sort((a, b) => (a[1].used || 0) - (b[1].used || 0));
    const excess = n0 > MAX0 ? n0 - MAX0 : n1 - MAX1;
    for (let i = 0; i < Math.min(excess, list.length); i++) this.chunks.delete(list[i][0]);
  }
  buildOverview() {
    this.overviewT = 0;
    if (!this.overview) this.overview = canvas(1, 1);
    this.drawMinimap(this.overview, true);
  }
  setGame(g) { this.g = g; this.chunks.clear(); this.overview = null; g.on('flash', () => { this.flash = 1; }); }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.dpr = dpr;
    const w = Math.floor(this.cv.clientWidth * dpr), h = Math.floor(this.cv.clientHeight * dpr);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.lightCv.width = Math.ceil(w / 4); this.lightCv.height = Math.ceil(h / 4);
    this.clampCam();
  }
  get minZ() { const w = this.g.world; return Math.max(0.35 * this.dpr, Math.min(this.cv.width / (w.w * TILE), this.cv.height / (w.h * TILE)) * 0.9); }
  get maxZ() { return 5 * this.dpr; }
  clampCam() {
    const c = this.cam, w = this.g.world;
    if (!w) return;
    c.z = Math.max(this.minZ, Math.min(this.maxZ, c.z));
    c.x = Math.max(0, Math.min(w.w * TILE, c.x)); c.y = Math.max(0, Math.min(w.h * TILE, c.y));
  }
  screenToWorld(sx, sy) { const c = this.cam; return { x: (sx * this.dpr - this.cv.width / 2) / c.z + c.x, y: (sy * this.dpr - this.cv.height / 2) / c.z + c.y }; }
  worldToScreen(x, y) { const c = this.cam; return { x: ((x - c.x) * c.z + this.cv.width / 2) / this.dpr, y: ((y - c.y) * c.z + this.cv.height / 2) / this.dpr }; }

  // ------------- chunks -------------
  // lod 0 = resolução total; lod 1 = 1/4 (zoom distante). Cache LRU limitado para poupar memória no celular.
  bake(ci, lod = 0) {
    const g = this.g, w = g.world;
    const SC = lod ? 0.25 : 1;
    const season = g.seasonIdx;
    this.tileArt.build(season);
    const sheet = this.tileArt.sheets[season], edges = this.tileArt.edges[season];
    const cx = ci % w.chunksW, cy = (ci / w.chunksW) | 0;
    const key = ci * 2 + lod;
    let ch = this.chunks.get(key);
    if (!ch) { ch = { cv: canvas(CPX * SC, CPX * SC) }; this.chunks.set(key, ch); this.evict(); }
    ch.used = this.frameNo;
    const ctx = ch.cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, CPX, CPX);
    ctx.setTransform(SC, 0, 0, SC, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    const x1 = Math.min(w.w, x0 + CHUNK), y1 = Math.min(w.h, y0 + CHUNK);
    const kcol = new Map();
    for (const k of g.kingdoms.values()) kcol.set(k.id, k.color);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * w.w + x, t = w.tiles[i];
      const px = (x - x0) * TILE, py = (y - y0) * TILE;
      ctx.drawImage(sheet, (w.variant[i] & 3) * TILE, t * TILE, TILE, TILE, px, py, TILE, TILE);
      const pr = PRIORITY[t];
      const nb = [y > 0 ? i - w.w : -1, y < w.h - 1 ? i + w.w : -1, x > 0 ? i - 1 : -1, x < w.w - 1 ? i + 1 : -1];
      for (let s = 0; s < 4; s++) {
        const j = nb[s]; if (j < 0) continue;
        const tn = w.tiles[j];
        if (tn !== t && PRIORITY[tn] > pr && tn !== T.MOUNTAIN && tn !== T.FLOOR) ctx.drawImage(edges[tn][s], px, py);
      }
      // falésias de montanha
      if (t === T.MOUNTAIN) {
        if (nb[1] >= 0 && w.tiles[nb[1]] !== T.MOUNTAIN) { ctx.fillStyle = '#4a4d53'; ctx.fillRect(px, py + 20, TILE, 12); ctx.fillStyle = '#3a3d42'; ctx.fillRect(px, py + 28, TILE, 4); ctx.fillStyle = '#9a9ea5'; ctx.fillRect(px, py + 18, TILE, 2); for (let k = 3; k < TILE; k += 7) { ctx.fillStyle = '#3a3d42'; ctx.fillRect(px + k, py + 21, 1, 7); } }
        if (nb[0] >= 0 && w.tiles[nb[0]] !== T.MOUNTAIN) { ctx.fillStyle = '#a9adb3'; ctx.fillRect(px, py, TILE, 3); }
        if (nb[2] >= 0 && w.tiles[nb[2]] !== T.MOUNTAIN) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(px, py, 3, TILE); }
        if (nb[3] >= 0 && w.tiles[nb[3]] !== T.MOUNTAIN) { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(px + TILE - 3, py, 3, TILE); }
      } else if (nb[0] >= 0 && w.tiles[nb[0]] === T.MOUNTAIN) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(px, py, TILE, 6); }
      // neve acumulada (assada no chão, por baixo de árvores e construções)
      if (this.snowLevel > 0 && !isWater(t) && t !== T.MOUNTAIN && t !== T.SNOW && t !== T.LAVA && w.bld[i] < 0) {
        const hsh = ((w.variant[i] * 37 + i * 13) & 255) / 255;
        if (hsh < this.snowLevel * 1.05) { ctx.globalAlpha = Math.min(0.9, (this.snowLevel * 1.05 - hsh) * 5); ctx.drawImage(this.snowPatches()[(i * 7) & 3], px, py); ctx.globalAlpha = 1; }
      }
      // espuma na costa
      if (isWater(t)) {
        ctx.fillStyle = t === T.DEEP ? 'rgba(80,140,210,0.5)' : 'rgba(220,240,255,0.55)';
        for (let s = 0; s < 4; s++) {
          const j = nb[s]; if (j < 0 || isWater(w.tiles[j])) continue;
          if (s === 0) ctx.fillRect(px, py + 5, TILE, 2); else if (s === 1) ctx.fillRect(px, py + 25, TILE, 2);
          else if (s === 2) ctx.fillRect(px + 5, py, 2, TILE); else ctx.fillRect(px + 25, py, 2, TILE);
        }
        if (t === T.WATER) for (let s = 0; s < 4; s++) { const j = nb[s]; if (j >= 0 && w.tiles[j] === T.DEEP) { ctx.fillStyle = 'rgba(20,50,100,0.25)'; if (s === 0) ctx.fillRect(px, py, TILE, 6); else if (s === 1) ctx.fillRect(px, py + 26, TILE, 6); else if (s === 2) ctx.fillRect(px, py, 6, TILE); else ctx.fillRect(px + 26, py, 6, TILE); } }
      }
      // território
      const o = w.owner[i];
      if (o >= 0 && this.showTerritory) {
        const col = kcol.get(o) || '#fff';
        ctx.fillStyle = col; ctx.globalAlpha = 0.07; ctx.fillRect(px, py, TILE, TILE);
        ctx.globalAlpha = 0.85;
        const bw = lod ? 8 : 3;
        if (nb[0] >= 0 && w.owner[nb[0]] !== o) ctx.fillRect(px, py, TILE, bw);
        if (nb[1] >= 0 && w.owner[nb[1]] !== o) ctx.fillRect(px, py + TILE - bw, TILE, bw);
        if (nb[2] >= 0 && w.owner[nb[2]] !== o) ctx.fillRect(px, py, bw, TILE);
        if (nb[3] >= 0 && w.owner[nb[3]] !== o) ctx.fillRect(px + TILE - bw, py, bw, TILE);
        ctx.globalAlpha = 1;
      }
    }
    // objetos e construções (ordenados pela linha de base)
    const items = [];
    for (let y = y0; y < Math.min(w.h, y1 + 3); y++) for (let x = Math.max(0, x0 - 1); x < Math.min(w.w, x1 + 1); x++) {
      const i = y * w.w + x, o = w.obj[i];
      if (!o || o === O.BUILDING) continue;
      items.push({ y, x, o, i });
    }
    for (const b of g.buildings.values()) {
      const by = b.y + b.h - 1;
      if (by < y0 || by >= y1 + 3 || b.x > x1 || b.x + b.w < x0) continue;
      items.push({ y: by + 0.5, b });
    }
    items.sort((a, b) => a.y - b.y || (a.x || 0) - (b.x || 0));
    for (const it of items) {
      if (it.b) {
        const b = it.b;
        if (b.def.field && b.done) { // cerca da fazenda
          ctx.fillStyle = '#8a6436';
          const fx = (b.x - x0) * TILE, fy = (b.y - y0) * TILE, fw = b.w * TILE, fh = b.h * TILE;
          ctx.fillRect(fx, fy, fw, 1); ctx.fillRect(fx, fy + fh - 1, fw, 1); ctx.fillRect(fx, fy, 1, fh); ctx.fillRect(fx + fw - 1, fy, 1, fh);
          ctx.fillRect(fx, fy + 1, fw, 1); ctx.fillRect(fx, fy + fh - 2, fw, 1);
          ctx.fillStyle = '#5b3a20';
          for (let k = 0; k <= b.w * 2; k++) { const xx = fx + k * HT - (k === b.w * 2 ? 3 : 0); ctx.fillRect(xx, fy - 4, 3, 7); ctx.fillRect(xx, fy + fh - 6, 3, 7); }
          for (let k = 1; k < b.h * 2; k++) { const yy = fy + k * HT; ctx.fillRect(fx, yy - 3, 3, 6); ctx.fillRect(fx + fw - 3, yy - 3, 3, 6); }
          continue;
        }
        if (b.def.field) { ctx.fillStyle = 'rgba(110,74,44,0.6)'; ctx.fillRect((b.x - x0) * TILE + 4, (b.y - y0) * TILE + 4, b.w * TILE - 8, b.h * TILE - 8); continue; }
        const k = g.kingdoms.get(b.kingdom);
        const spr = this.bldArt.get(b.type, k ? k.race : 'human', k ? k.color : '#888888', b.stage, season);
        ctx.drawImage(spr, (b.x - x0) * TILE, (b.y + b.h - y0) * TILE - spr.height);
        continue;
      }
      const { x, y, o, i } = it;
      const spr = this.objArt.get(o, o === O.CROP ? (w.oval[i] < 25 ? 0 : w.oval[i] < 55 ? 30 : w.oval[i] < 90 ? 60 : 100) : (isTree(o) ? (w.oval[i] >= 120 ? 255 : 0) : (o === O.BUSH ? w.oval[i] : 0)), season, w.variant[i]);
      const dx = (x - x0) * TILE + HT - (spr.width >> 1);
      const dy = (y + 1 - y0) * TILE - spr.height - (isTree(o) ? 1 : o === O.CROP ? 0 : 1);
      ctx.drawImage(spr, dx, dy);
    }
    ch.season = season;
  }

  // ------------- desenho -------------
  draw(dt) {
    const g = this.g, w = g.world, ctx = this.ctx, c = this.cam;
    this.time += dt;
    const W = this.cv.width, H = this.cv.height, z = c.z;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#16315a';
    ctx.fillRect(0, 0, W, H);
    const offX = Math.round(W / 2 - c.x * z), offY = Math.round(H / 2 - c.y * z);
    const vx0 = -offX / z, vy0 = -offY / z, vx1 = vx0 + W / z, vy1 = vy0 + H / z;
    // chunks
    const cx0 = Math.max(0, Math.floor(vx0 / CPX)), cy0 = Math.max(0, Math.floor(vy0 / CPX));
    const cx1 = Math.min(w.chunksW - 1, Math.floor(vx1 / CPX)), cy1 = Math.min(w.chunksH - 1, Math.floor(vy1 / CPX));
    this.frameNo = (this.frameNo || 0) + 1;
    const nVis = (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
    // longe ou muitos pedaços na tela: usa a versão em 1/4 de resolução (evita estourar memória no celular)
    const lod = (z < 1.0 || nVis > 30) ? 1 : 0;
    let bakes = lod ? 5 : 3;
    if (!this.overview || this.overviewT++ > 120) this.buildOverview();
    // neve em degraus: só redesenha o chão quando o nível muda
    const sl = Math.round((g.weather.snow || 0) * 6) / 6;
    if (sl !== (this.snowLevel || 0)) { this.snowLevel = sl; w.markAllDirty(); }
    const visible = new Set();
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const ci = cy * w.chunksW + cx;
      visible.add(ci);
      let ch = this.chunks.get(ci * 2 + lod);
      if ((!ch || w.dirty.has(ci)) && bakes > 0) {
        bakes--;
        if (w.dirty.has(ci)) { this.chunks.delete(ci * 2 + (1 - lod)); w.dirty.delete(ci); }
        this.bake(ci, lod); ch = this.chunks.get(ci * 2 + lod);
      }
      const sx = Math.round(cx * CPX * z) + offX, sy = Math.round(cy * CPX * z) + offY;
      const ex = Math.round((cx + 1) * CPX * z) + offX, ey = Math.round((cy + 1) * CPX * z) + offY;
      if (ch) { ch.used = this.frameNo; ctx.drawImage(ch.cv, sx, sy, ex - sx, ey - sy); }
      else ctx.drawImage(this.overview, cx * CHUNK, cy * CHUNK, CHUNK, CHUNK, sx, sy, ex - sx, ey - sy); // provisório até desenhar
    }
    for (const ci of w.dirty) if (!visible.has(ci)) { this.chunks.delete(ci * 2); this.chunks.delete(ci * 2 + 1); w.dirty.delete(ci); }

    const S = (x, y) => [x * z + offX, y * z + offY];
    // brilho da água
    if (z > 1.2) this.drawWaterSparkles(ctx, vx0, vy0, vx1, vy1, z, offX, offY);
    if (z > 0.9) this.drawGroundWeather(ctx, vx0, vy0, vx1, vy1, z, offX, offY);
    // fogo
    const fires = [];
    for (const i of w.fires) {
      const x = (i % w.w) * TILE, y = ((i / w.w) | 0) * TILE;
      if (x < vx0 - 16 || x > vx1 || y < vy0 - 16 || y > vy1 + 16) continue;
      fires.push(i);
    }
    // unidades visíveis
    const vis = [];
    for (const u of g.units) {
      if (u.inside) continue;
      if (u.x < vx0 - 40 || u.x > vx1 + 40 || u.y < vy0 - 10 || u.y > vy1 + 60) continue;
      vis.push(u);
    }
    vis.sort((a, b) => (a.dead ? -1e6 : 0) + (a.fly ? 1e6 : 0) + a.y - ((b.dead ? -1e6 : 0) + (b.fly ? 1e6 : 0) + b.y));
    const kcol = new Map(); for (const k of g.kingdoms.values()) kcol.set(k.id, k.color);
    const tiny = z < 0.8;
    const persons = [];
    for (const u of vis) {
      const [sx, sy] = S(u.x, u.y);
      if (tiny) {
        ctx.fillStyle = u.isPerson ? (kcol.get(u.kingdom) || (u.race === 'zombie' ? '#6a8a5a' : u.faction === 'bandit' ? '#222' : '#ddd')) : u.species === 'dragon' ? '#c0392b' : '#8a6a4a';
        const s = Math.max(3, 6 * z);
        ctx.fillRect(sx - s / 2, sy - s, s, s);
        if (u.chosen && !u.dead) { const pr = 6 + Math.sin(this.time / 200) * 2; ctx.fillStyle = '#ffe14a'; ctx.fillRect(sx - s / 2 - 1, sy - s - 1, s + 2, s + 2); ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy - s / 2, s + pr, 0, Math.PI * 2); ctx.stroke(); }
        continue;
      }
      if (u.isPerson) { this.drawUnit(ctx, u, sx, sy, z, kcol, 'base'); persons.push(u); }
      else this.drawUnit(ctx, u, sx, sy, z, kcol);
    }
    // personagens 3D por cima do mapa, alinhados pelos pés
    if (persons.length) {
      const gl = chars3d.render(persons, c, W, H, kcol, this.time / 1000);
      if (gl) { ctx.imageSmoothingEnabled = false; ctx.drawImage(gl, 0, 0, W, H); }
      for (const u of persons) { const [sx, sy] = S(u.x, u.y); this.drawUnit(ctx, u, sx, sy, z, kcol, 'over'); }
    }
    // chamas
    for (const i of fires) {
      const x = (i % w.w) * TILE, y = ((i / w.w) | 0) * TILE;
      const f = this.flames[((this.time / 90) + i) & 3];
      const s = 0.6 + Math.min(1, w.fire[i] / 160) * 0.6;
      const [sx, sy] = S(x + HT - 10 * s, y + TILE - 3 - 28 * s);
      ctx.drawImage(f, sx, sy, 20 * s * z, 28 * s * z);
    }
    this.drawFx(ctx, z, offX, offY, tiny);
    // seleção
    if (this.selected && !this.selected.dead) {
      const u = this.selected;
      const [sx, sy] = S(u.x, u.y);
      ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = Math.max(1, z * 0.6);
      ctx.beginPath(); ctx.ellipse(sx, sy, 8 * z, 3.5 * z, 0, 0, Math.PI * 2); ctx.stroke();
      if (u.path && u.pi < u.path.length && z > 1) {
        ctx.strokeStyle = 'rgba(255,225,74,0.5)'; ctx.setLineDash([3 * z, 3 * z]); ctx.beginPath(); ctx.moveTo(sx, sy);
        for (let k = u.pi; k < u.path.length; k++) { const p = u.path[k]; const [px, py] = S((p % w.w) * TILE + HT, ((p / w.w) | 0) * TILE + FT); ctx.lineTo(px, py); }
        ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (this.selectedBuilding && !this.selectedBuilding.destroyed) {
      const b = this.selectedBuilding;
      const [sx, sy] = S(b.x * TILE, b.y * TILE);
      ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = Math.max(1, z * 0.5);
      ctx.strokeRect(sx, sy, b.w * TILE * z, b.h * TILE * z);
    }
    // pincel de poder
    if (this.brush) {
      const [sx, sy] = S(this.brush.x, this.brush.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5 * this.dpr;
      ctx.beginPath(); ctx.arc(sx, sy, this.brush.r * TILE * z, 0, Math.PI * 2); ctx.stroke();
    }
    this.drawSky(ctx, W, H, z, offX, offY);
    this.drawWeather(ctx, W, H, dt);
    this.drawNight(ctx, W, H, z, offX, offY, vis, fires);
    this.drawChosenPointer(ctx, W, H, S);
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,255,240,${this.flash * 0.6})`; ctx.fillRect(0, 0, W, H); this.flash = Math.max(0, this.flash - dt / 250); }
  }

  // neve acumulada e poças em tiles livres
  snowPatches() {
    if (this._snowP) return this._snowP;
    this._snowP = [0, 1, 2, 3].map(v => { const c = canvas(32, 32);
      const x = c.getContext('2d');
      let s = v * 977 + 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let k = 0; k < 9; k++) { const cx = 4 + rnd() * 24, cy = 4 + rnd() * 24, r = 4 + rnd() * 7; for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) if (xx * xx + yy * yy * 1.6 <= r * r) { const px = Math.round(cx + xx), py = Math.round(cy + yy); if (px >= 0 && py >= 0 && px < 32 && py < 32) { x.fillStyle = yy < -r * 0.4 ? '#ffffff' : yy > r * 0.5 ? '#c8d6e4' : '#eef3f8'; x.fillRect(px, py, 1, 1); } } }
      return c; });
    return this._snowP;
  }
  drawGroundWeather(ctx, vx0, vy0, vx1, vy1, z, offX, offY) {
    const g = this.g, w = g.world, wt = g.weather;
    const snow = wt.snow || 0, wet = wt.wet || 0;
    if (wet < 0.03) return;
    const x0 = Math.max(0, (vx0 / TILE) | 0), y0 = Math.max(0, (vy0 / TILE) | 0), x1 = Math.min(w.w - 1, (vx1 / TILE) | 0), y1 = Math.min(w.h - 1, (vy1 / TILE) | 0);
    const SP = null;
    const raining = (wt.type === 'rain' || wt.type === 'storm') && wt.intensity > 0.3;
    const ts = TILE * z;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w.w + x, t = w.tiles[i];
      if (isWater(t) || t === T.MOUNTAIN || t === T.LAVA || w.obj[i] || w.bld[i] >= 0) continue;
      // copas de árvores e telhados invadem os tiles de cima
      const b1 = i + w.w, b2 = i + 2 * w.w;
      if (y + 1 < w.h && (isTree(w.obj[b1]) || w.obj[b1] === O.BUSH || w.bld[b1] >= 0)) continue;
      if (y + 2 < w.h && (isTree(w.obj[b2]) || w.bld[b2] >= 0)) continue;
      const hsh = ((w.variant[i] * 37 + i * 13) & 255) / 255;
      const sx = x * TILE * z + offX, sy = y * TILE * z + offY;
      if (SP && t !== T.SNOW && hsh < snow * 1.05) { ctx.globalAlpha = Math.min(0.85, (snow * 1.05 - hsh) * 5); ctx.drawImage(SP[(i * 7) & 3], sx, sy, ts, ts); ctx.globalAlpha = 1; continue; }
      if (wet > 0.03 && ((w.variant[i] * 53 + i * 7) % 9) === 0 && (t === T.GRASS || t === T.ROAD || t === T.DRY || t === T.FARM || t === T.SAND || t === T.FLOOR || t === T.ASH)) {
        const r = (5 + ((i * 3) & 7)) * wet * z, cx = sx + ts * (0.3 + ((i >> 3) & 3) * 0.12), cy = sy + ts * (0.45 + ((i >> 5) & 3) * 0.08);
        ctx.fillStyle = `rgba(60,95,140,${0.42 * Math.min(1, wet * 1.5)})`; ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.6, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(200,225,255,${0.35 * wet})`; ctx.fillRect(cx - r * 0.9, cy - r * 0.35, r * 0.8, Math.max(1, z * 0.6));
        if (raining) { const ph = ((this.time / 700) + (i % 10) / 10) % 1; ctx.strokeStyle = `rgba(220,235,255,${0.5 * (1 - ph)})`; ctx.lineWidth = Math.max(1, z * 0.4); ctx.beginPath(); ctx.ellipse(cx + ((i * 5) % 7 - 3) * z, cy, r * ph * 1.2, r * ph * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); }
      }
    }
  }
  // céu: tons de amanhecer/entardecer, sombras de nuvens e neblina da manhã
  drawSky(ctx, W, H, z, offX, offY) {
    const g = this.g, h = g.hour, wt = g.weather, t = this.time / 1000;
    const bell = (x, a, b) => x <= a || x >= b ? 0 : Math.sin((x - a) / (b - a) * Math.PI);
    // nuvens: sombras que passam pelo chão (presas ao mundo)
    const cloud = Math.min(1, 0.25 + wt.intensity * 0.9);
    if (cloud > 0.05) {
      const ww = g.world.w * TILE, hh = g.world.h * TILE;
      for (let k = 0; k < 7; k++) {
        const r = (180 + (k * 71) % 160) * z;
        const wx = ((k * 977 + t * (8 + k)) % (ww + 800)) - 400, wy = ((k * 613) % hh);
        const sx = wx * z + offX, sy = wy * z + offY;
        if (sx < -r || sy < -r || sx > W + r || sy > H + r) continue;
        const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
        gr.addColorStop(0, `rgba(10,14,30,${0.16 * cloud})`); gr.addColorStop(1, 'rgba(10,14,30,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.4, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    // neblina da manhã (mais forte no outono e na primavera)
    const fog = bell(h, 4, 9) * (g.seasonIdx === 2 ? 0.32 : g.seasonIdx === 0 ? 0.22 : g.seasonIdx === 3 ? 0.18 : 0.1) * (wt.type === 'storm' ? 0.4 : 1);
    if (fog > 0.01) {
      ctx.fillStyle = `rgba(214,222,232,${fog * 0.55})`; ctx.fillRect(0, 0, W, H);
      for (let k = 0; k < 4; k++) { const y = ((k * 0.27 + t * 0.008 * (k + 1)) % 1.2 - 0.1) * H; const gr = ctx.createLinearGradient(0, y - 80, 0, y + 80); gr.addColorStop(0, 'rgba(230,236,244,0)'); gr.addColorStop(0.5, `rgba(230,236,244,${fog * 0.6})`); gr.addColorStop(1, 'rgba(230,236,244,0)'); ctx.fillStyle = gr; ctx.fillRect(0, y - 80, W, 160); }
    }
    // amanhecer rosado e entardecer dourado
    const dawn = bell(h, 4.6, 7.6), dusk = bell(h, 16.6, 20.2);
    if (dawn > 0.01) { ctx.fillStyle = `rgba(255,150,180,${dawn * 0.13})`; ctx.fillRect(0, 0, W, H); }
    if (dusk > 0.01) {
      ctx.fillStyle = `rgba(255,120,40,${dusk * 0.16})`; ctx.fillRect(0, 0, W, H);
      const gr = ctx.createLinearGradient(0, 0, 0, H * 0.5); gr.addColorStop(0, `rgba(255,170,80,${dusk * 0.18})`); gr.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H * 0.5);
    }
  }
  drawWaterSparkles(ctx, vx0, vy0, vx1, vy1, z, offX, offY) {
    const w = this.g.world;
    const t = (this.time / 600) | 0;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    const x0 = Math.max(0, (vx0 / TILE) | 0), y0 = Math.max(0, (vy0 / TILE) | 0), x1 = Math.min(w.w - 1, (vx1 / TILE) | 0), y1 = Math.min(w.h - 1, (vy1 / TILE) | 0);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w.w + x;
      if (!isWater(w.tiles[i])) continue;
      const h = (w.variant[i] * 31 + t * 17) & 63;
      if (h > 2) continue;
      const px = x * TILE + (w.variant[i] & 15) + 6, py = y * TILE + ((w.variant[i] >> 4) & 15) + 6;
      ctx.fillRect(px * z + offX, py * z + offY, 4 * z, Math.max(1, z));
    }
  }

  drawEvilAura(ctx, sx, sy, z, u) {
    const t = this.time / 1000, p = 0.5 + Math.sin(t * 4) * 0.5, sc = u.scale || 1;
    const col = u.boss && u.race === 'zombie' ? '150,80,255' : '255,50,40';
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, 16 * z * sc);
    gr.addColorStop(0, `rgba(${col},${0.35 + p * 0.2})`); gr.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(sx, sy, 16 * z * sc, 7 * z * sc, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = `rgba(${col},${0.5 + p * 0.4})`; ctx.lineWidth = Math.max(1, z * 0.7);
    ctx.beginPath(); ctx.ellipse(sx, sy, 10 * z * sc, 4.2 * z * sc, 0, 0, Math.PI * 2); ctx.stroke();
  }
  drawEvilLabel(ctx, sx, sy, z, u) {
    const sc = u.scale || 1, fly = u.species === 'dragon';
    const top = sy - (u.isPerson ? 52 : fly ? 110 : 26 * sc + 8) * z;
    const label = u.boss ? `${u.boss.name}, ${u.boss.title}` : `${u.name} • Nêmesis`;
    ctx.font = `700 ${Math.round(4.8 * z)}px system-ui, sans-serif`; ctx.textAlign = 'center';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(40,6,6,0.8)'; ctx.fillRect(sx - tw / 2 - 3, top - 5 * z, tw + 6, 7 * z);
    ctx.fillStyle = '#ff7a6a'; ctx.fillText(label, sx, top + 0.6 * z);
    // barra de vida
    const bw = 26 * z, by = top + 3 * z;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(sx - bw / 2 - 1, by - 1, bw + 2, 2.4 * z + 2);
    ctx.fillStyle = '#e0302a'; ctx.fillRect(sx - bw / 2, by, bw * Math.max(0, u.hp / u.maxHp), 2.4 * z);
  }
  drawChosenAura(ctx, sx, sy, z) {
    const t = this.time / 1000, p = 0.5 + Math.sin(t * 3) * 0.5;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // coluna de luz
    const col = ctx.createLinearGradient(0, sy - 70 * z, 0, sy);
    col.addColorStop(0, 'rgba(255,225,74,0)'); col.addColorStop(1, `rgba(255,225,74,${0.26 + p * 0.12})`);
    ctx.fillStyle = col; ctx.fillRect(sx - 7 * z, sy - 70 * z, 14 * z, 70 * z);
    // aura no chão
    const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, 14 * z);
    gr.addColorStop(0, `rgba(255,220,90,${0.6 + p * 0.25})`); gr.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(sx, sy, 14 * z, 6 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = `rgba(255,225,74,${0.55 + p * 0.35})`; ctx.lineWidth = Math.max(1, z * 0.7);
    const r = 9 + p * 2;
    ctx.beginPath(); ctx.ellipse(sx, sy, r * z, r * 0.42 * z, 0, 0, Math.PI * 2); ctx.stroke();
    // runas girando
    ctx.fillStyle = '#ffe14a';
    for (let k = 0; k < 6; k++) { const a = t * 1.4 + k * Math.PI / 3; ctx.fillRect(sx + Math.cos(a) * r * z - z * 0.6, sy + Math.sin(a) * r * 0.42 * z - z * 0.6, z * 1.2, z * 1.2); }
  }
  drawChosenMark(ctx, u, sx, sy, z) {
    const t = this.time / 1000, bob = Math.sin(t * 2.5) * 1.5;
    const s = Math.max(1, z * 0.9);
    let cy = sy - 60 * z + bob * z, cx = sx;
    const showLabel = z > 1.1 && u !== this.selected;
    let label = '', tw = 0;
    if (showLabel) {
      ctx.font = `600 ${Math.round(4.5 * z)}px system-ui, sans-serif`; ctx.textAlign = 'center';
      label = `${u.name} • ${u.sex === 'f' ? 'A Escolhida' : 'O Escolhido'}`;
      tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(40,26,4,0.75)'; ctx.fillRect(sx - tw / 2 - 3 + 5 * s, cy - 3.5 * z, tw + 6, 7 * z);
      ctx.strokeStyle = 'rgba(255,225,74,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(sx - tw / 2 - 3 + 5 * s, cy - 3.5 * z, tw + 6, 7 * z);
      ctx.fillStyle = '#ffe14a'; ctx.fillText(label, sx + 5 * s, cy + 1.6 * z);
      cx = sx - tw / 2 - 2 * s;
    }
    const sxx = sx; sx = cx;
    // estrela de quatro pontas
    ctx.fillStyle = '#5a3a08';
    ctx.fillRect(sx - 1.5 * s, cy - 4.5 * s, 3 * s, 9 * s); ctx.fillRect(sx - 4.5 * s, cy - 1.5 * s, 9 * s, 3 * s);
    ctx.fillStyle = '#ffe14a';
    ctx.fillRect(sx - 0.5 * s, cy - 4 * s, s, 8 * s); ctx.fillRect(sx - 4 * s, cy - 0.5 * s, 8 * s, s); ctx.fillRect(sx - 1 * s, cy - 1 * s, 2 * s, 2 * s);
    ctx.fillStyle = '#fff'; ctx.fillRect(sx - 0.5 * s, cy - 0.5 * s, s, s);
    sx = sxx;
  }
  // seta na borda da tela apontando para o Escolhido quando ele está fora de vista
  drawChosenPointer(ctx, W, H, S) {
    const u = this.g.chosen && this.g.chosen();
    if (!u) { this.chosenPtr = null; return; }
    const [sx, sy] = S(u.x, u.y - 16);
    const m = 34 * this.dpr;
    if (sx > m && sy > m && sx < W - m && sy < H - m) { this.chosenPtr = null; return; }
    const cx = W / 2, cy = H / 2, dx = sx - cx, dy = sy - cy;
    const k = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m) / Math.abs(dy || 1e-6));
    const px = cx + dx * k, py = cy + dy * k, a = Math.atan2(dy, dx), d = this.dpr;
    this.chosenPtr = { x: px / d, y: py / d };
    const p = 0.5 + Math.sin(this.time / 180) * 0.5;
    ctx.save(); ctx.translate(px, py);
    ctx.fillStyle = `rgba(255,225,74,${0.25 + p * 0.2})`; ctx.beginPath(); ctx.arc(0, 0, 18 * d, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(30,20,4,0.85)'; ctx.beginPath(); ctx.arc(0, 0, 13 * d, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 2 * d; ctx.stroke();
    ctx.fillStyle = '#ffe14a';
    ctx.fillRect(-1 * d, -7 * d, 2 * d, 14 * d); ctx.fillRect(-7 * d, -1 * d, 14 * d, 2 * d); ctx.fillRect(-2.5 * d, -2.5 * d, 5 * d, 5 * d);
    ctx.rotate(a); ctx.beginPath(); ctx.moveTo(22 * d, 0); ctx.lineTo(15 * d, -6 * d); ctx.lineTo(15 * d, 6 * d); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawUnit(ctx, u, sx, sy, z, kcol, mode = 'all') {
    const g = this.g;
    if (mode !== 'over' && u.dead && !u.isPerson) ctx.globalAlpha = Math.max(0.15, 1 - u.deadT / 500);
    // sombra / marcador do reino
    if (mode !== 'over' && !u.dead) {
      const kc = u.isPerson ? kcol.get(u.kingdom) : null;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      const sw = u.species === 'dragon' ? 18 : u.isPerson ? 6 : 6;
      ctx.beginPath(); ctx.ellipse(sx, sy + (u.fly ? 0 : -1 * z), sw * z, sw * 0.4 * z, 0, 0, Math.PI * 2); ctx.fill();
      if (kc && z > 0.9) { ctx.fillStyle = kc; ctx.globalAlpha = 0.75; ctx.fillRect(sx - 2 * z, sy - 0.5 * z, 4 * z, 1.2 * z); ctx.globalAlpha = 1; }
    }
    if (u.chosen && !u.dead && mode !== 'over') this.drawChosenAura(ctx, sx, sy, z);
    if ((u.boss || u.nemesis) && !u.dead && mode !== 'over') this.drawEvilAura(ctx, sx, sy, z, u);
    if (u.allyOf && !u.dead && mode !== 'base' && z > 1.1) { ctx.fillStyle = '#5ad07a'; ctx.fillRect(sx - 1.5 * z, sy - 40 * z, 3 * z, 3 * z); ctx.fillStyle = '#d8ffe0'; ctx.fillRect(sx - 0.5 * z, sy - 39 * z, z, z); }
    if ((u.boss || u.nemesis) && !u.dead && mode !== 'base' && z > 0.9) this.drawEvilLabel(ctx, sx, sy, z, u);
    if (mode === 'base') return;
    if (u.chosen && !u.dead && u.isPerson) this.drawChosenMark(ctx, u, sx, sy, z);
    if (u.isPerson) {
      const s = z * (u.isChild ? 0.62 + u.age / 14 * 0.3 : 1);
      if (u.carry && !u.dead && z > 1.3) {
        const col = { wood: '#8a5a30', stone: '#9a9ea5', iron: '#b5602d', gold: '#ffd23f', food: '#c8233c', copper: '#e0884a', tin: '#b8c0c8', coal: '#2e2e34', silver: '#dde4ec', gems: '#e0306a', mithril: '#7fe0ff', adamant: '#d0284a', arcane: '#8a7aff' }[u.carry.res] || '#fff';
        ctx.fillStyle = '#222'; ctx.fillRect(sx - 3 * z, sy - 41 * s, 6 * z, 4 * z);
        ctx.fillStyle = col; ctx.fillRect(sx - 2.5 * z, sy - 40.5 * s, 5 * z, 3 * z);
      }
      if (u.disease > 0 && !u.dead && z > 1.3) { ctx.fillStyle = '#9ef7a8'; ctx.fillRect(sx + 4 * z, sy - 30 * s, 2 * z, 2 * z); }
    } else {
      const fly = u.species === 'dragon';
      const spr = this.animalArt.get(u.species, u.dead ? 0 : u.frame, u.sex === 'm');
      const bsc = u.scale || 1;
      const ws = spr.width * z * bsc, hs = spr.height * z * bsc;
      const lift = fly ? (40 + Math.sin(this.time / 300) * 4) * z : 0;
      ctx.save();
      ctx.translate(sx, sy - lift);
      if (u.dead) ctx.rotate(Math.PI / 2 * (u.flip ? -1 : 1));
      if (u.flip) ctx.scale(-1, 1);
      ctx.drawImage(spr, -ws / 2, -hs, ws, hs);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // barra de vida
    if (!u.dead && u.hp < u.maxHp * 0.98 && (g.tick - u.lastAttackT < 300 || u === this.selected) && z > 0.9) {
      const bw = (u.species === 'dragon' ? 24 : 12) * z, by = sy - (u.isPerson ? 34 : (u.species === 'dragon' ? 60 : 18)) * z;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(sx - bw / 2 - 1, by - 1, bw + 2, 2.2 * z + 2);
      ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#4cd964' : u.hp / u.maxHp > 0.25 ? '#ffcc00' : '#ff3b30';
      ctx.fillRect(sx - bw / 2, by, bw * Math.max(0, u.hp / u.maxHp), 2.2 * z);
    }
    if ((u === this.selected || (u.role === 'king' && z > 2.4)) && !u.dead && z > 1.5) {
      ctx.font = `${Math.round(5 * z)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      const label = u.isPerson ? `Nv ${u.level || 1}  ${u.fullName}` : u.fullName;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(sx - tw / 2 - 3, sy - 44 * z, tw + 6, 7 * z);
      ctx.fillStyle = '#fff'; ctx.fillText(label, sx, sy - 38.5 * z);
    }
  }

  drawFx(ctx, z, offX, offY, tiny) {
    const fx = this.g.fx;
    for (const p of fx.p) {
      const a = Math.min(1, p.life / p.max * 1.5);
      if (p.u) {
        if (tiny || p.u.inside) continue;
        const u = p.u;
        // balão em pixel art: moldura + ícone 16x16
        const k = Math.max(1, Math.round(z * 0.75));
        const bx = Math.round(u.x * z + offX - 10 * k), by = Math.round((u.y - (u.isPerson ? 36 : 22) - (1 - p.life / p.max) * 3) * z + offY - 22 * k);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#1a1410'; ctx.fillRect(bx, by + k, 20 * k, 18 * k); ctx.fillRect(bx + k, by, 18 * k, 20 * k);
        ctx.fillStyle = '#fffaf0'; ctx.fillRect(bx + k, by + k, 18 * k, 18 * k);
        ctx.fillStyle = '#1a1410'; ctx.fillRect(bx + 8 * k, by + 20 * k, 4 * k, k); ctx.fillRect(bx + 9 * k, by + 21 * k, 2 * k, k);
        ctx.fillStyle = '#fffaf0'; ctx.fillRect(bx + 9 * k, by + 19 * k, 2 * k, k);
        ctx.drawImage(icon(p.text), bx + 2 * k, by + 2 * k, 16 * k, 16 * k);
        ctx.globalAlpha = 1;
        continue;
      }
      if (tiny && !p.glow) continue;
      if (p.arc) { // rastro do golpe em meia-lua
        const k = p.life / p.max, sx = p.x * z + offX, sy = p.y * z + offY;
        const R = (p.thrust ? 16 : 20) * z * (1.15 - k * 0.3);
        const col = p.crit ? '255,210,90' : '255,255,255';
        ctx.lineCap = 'butt';
        if (p.thrust) {
          ctx.strokeStyle = `rgba(${col},${k * 0.9})`; ctx.lineWidth = 3 * z * k;
          ctx.beginPath(); ctx.moveTo(sx + Math.cos(p.ang) * 4 * z, sy + Math.sin(p.ang) * 4 * z); ctx.lineTo(sx + Math.cos(p.ang) * R * 1.6, sy + Math.sin(p.ang) * R * 1.6); ctx.stroke();
        } else for (let w = 0; w < 3; w++) {
          ctx.strokeStyle = `rgba(${col},${k * (0.9 - w * 0.28)})`;
          ctx.lineWidth = Math.max(1, (4 - w * 1.2) * z * k);
          ctx.beginPath(); ctx.arc(sx, sy, R - w * 2.5 * z, p.ang - 1.25 + (1 - k) * 0.5, p.ang + 1.25 - (1 - k) * 0.2); ctx.stroke();
        }
        continue;
      }
      if (p.ring) {
        const k = p.life / p.max, sx = p.x * z + offX, sy = p.y * z + offY;
        ctx.strokeStyle = p.c; ctx.globalAlpha = k; ctx.lineWidth = Math.max(1, 1.3 * z * k);
        ctx.beginPath(); ctx.arc(sx, sy, p.r * z * (1.4 - k), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        continue;
      }
      if (p.num) { // número de dano saltando
        const age = 1 - p.life / p.max, pop = age < 0.15 ? 0.6 + age / 0.15 * 0.8 : 1.4 - Math.min(0.4, (age - 0.15) * 2);
        const fs = Math.max(14, (p.label ? 7 : p.crit ? 13 : 9) * z * pop);
        ctx.font = `700 ${Math.round(fs)}px 'Pixelify Sans', system-ui, sans-serif`; ctx.textAlign = 'center';
        ctx.globalAlpha = Math.min(1, p.life / 12);
        const sx = p.x * z + offX, sy = p.y * z + offY;
        ctx.lineWidth = Math.max(2, fs / 5); ctx.strokeStyle = '#120c08'; ctx.strokeText(p.text, sx, sy);
        ctx.fillStyle = p.label ? p.c : p.crit ? '#ffd23f' : '#ffffff'; ctx.fillText(p.text, sx, sy);
        if (p.crit) { ctx.font = `700 ${Math.round(fs * 0.45)}px 'Pixelify Sans', system-ui, sans-serif`; ctx.strokeText('CRÍTICO!', sx, sy - fs * 0.85); ctx.fillStyle = '#ff7a3a'; ctx.fillText('CRÍTICO!', sx, sy - fs * 0.85); }
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.globalAlpha = p.smoke ? a * 0.45 : a;
      if (p.text) { ctx.font = `bold ${Math.max(10, 6 * z)}px system-ui`; ctx.fillStyle = p.c; ctx.textAlign = 'center'; ctx.fillText(p.text, p.x * z + offX, p.y * z + offY); }
      else if (p.arrow) { ctx.strokeStyle = '#d8c8a0'; ctx.lineWidth = Math.max(1, z); ctx.beginPath(); ctx.moveTo(p.x * z + offX, p.y * z + offY); ctx.lineTo((p.x - p.vx * 0.5) * z + offX, (p.y - p.vy * 0.5) * z + offY); ctx.stroke(); }
      else { ctx.fillStyle = p.c; const s = p.s * z; ctx.fillRect(p.x * z + offX - s / 2, p.y * z + offY - s / 2, s, s); }
    }
    ctx.globalAlpha = 1;
    for (const b of fx.bolts) {
      ctx.strokeStyle = b.life % 2 ? '#ffffff' : '#fff6a0'; ctx.lineWidth = 2.5 * this.dpr; ctx.shadowColor = '#bfe0ff'; ctx.shadowBlur = 12;
      ctx.beginPath();
      b.pts.forEach(([x, y], k) => { const px = x * z + offX, py = y * z + offY; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.stroke(); ctx.shadowBlur = 0;
    }
    for (const b of fx.booms) {
      const t = 1 - b.life / b.max;
      ctx.strokeStyle = `rgba(255,200,80,${1 - t})`; ctx.lineWidth = 4 * this.dpr * (1 - t) + 1;
      ctx.beginPath(); ctx.arc(b.x * z + offX, b.y * z + offY, b.r * TILE * z * (0.3 + t), 0, Math.PI * 2); ctx.stroke();
    }
  }

  drawWeather(ctx, W, H, dt) {
    const wt = this.g.weather;
    const inten = wt.intensity;
    if (inten < 0.05) return;
    const snow = wt.type === 'snow' || (this.g.seasonIdx === 3 && wt.type !== 'clear');
    const n = Math.round((snow ? 140 : 220) * inten * (W * H) / (1280 * 720));
    while (this.drops.length < n) this.drops.push({ x: Math.random() * W, y: Math.random() * H, s: 0.6 + Math.random() * 0.8 });
    this.drops.length = n;
    const sp = dt / 16;
    ctx.fillStyle = snow ? 'rgba(255,255,255,0.85)' : 'rgba(180,200,255,0.45)';
    ctx.strokeStyle = 'rgba(190,210,255,0.45)'; ctx.lineWidth = 1 * this.dpr;
    if (!snow) ctx.beginPath();
    for (const d of this.drops) {
      if (snow) { d.y += 1.2 * d.s * sp * this.dpr; d.x += Math.sin((d.y + d.s * 100) / 40) * 0.6 * this.dpr; ctx.fillRect(d.x, d.y, 2 * this.dpr * d.s, 2 * this.dpr * d.s); }
      else { d.y += 14 * d.s * sp * this.dpr; d.x -= 3 * sp * this.dpr; ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 3 * this.dpr, d.y - 12 * this.dpr * d.s); }
      if (d.y > H) { d.y = -10; d.x = Math.random() * W * 1.2; }
      if (d.x < -20) d.x = W;
    }
    if (!snow) ctx.stroke();
    if (wt.type === 'storm' || wt.type === 'rain') { ctx.fillStyle = `rgba(20,30,50,${0.18 * inten})`; ctx.fillRect(0, 0, W, H); }
  }

  drawNight(ctx, W, H, z, offX, offY, vis, fires) {
    const g = this.g;
    const d = g.darkness();
    const winter = g.seasonIdx === 3;
    if (winter) { ctx.fillStyle = 'rgba(180,210,255,0.06)'; ctx.fillRect(0, 0, W, H); }
    if (d < 0.02) return;
    const lc = this.lightCv, lx = lc.getContext('2d');
    const sc = lc.width / W;
    lx.globalCompositeOperation = 'source-over';
    lx.clearRect(0, 0, lc.width, lc.height);
    lx.fillStyle = `rgba(8,12,38,${d})`;
    lx.fillRect(0, 0, lc.width, lc.height);
    lx.globalCompositeOperation = 'destination-out';
    const light = (x, y, r, a = 1) => {
      const sx = (x * z + offX) * sc, sy = (y * z + offY) * sc, rr = r * z * sc;
      if (sx < -rr || sy < -rr || sx > lc.width + rr || sy > lc.height + rr) return;
      const gr = lx.createRadialGradient(sx, sy, 0, sx, sy, rr);
      gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lx.fillStyle = gr; lx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
    };
    const w = g.world;
    for (const b of g.buildings.values()) {
      if (!b.done || b.def.field) continue;
      light((b.door % w.w) * TILE + HT, ((b.door / w.w) | 0) * TILE, b.type === 'hall' || b.type === 'tavern' ? 120 : 75, 0.9);
    }
    for (const i of fires) light((i % w.w) * TILE + HT, ((i / w.w) | 0) * TILE + HT, 100, 1);
    for (const u of vis) if (u.species === 'dragon') light(u.x, u.y - 20, 50, 0.6); else if (u.chosen && !u.dead) light(u.x, u.y - 16, 70, 0.9);
    for (const p of g.fx.p) if (p.glow) light(p.x, p.y, 20, 0.5);
    for (const b of g.fx.booms) light(b.x, b.y, b.r * TILE * 2, 1);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lc, 0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    // brilho quente das luzes
    ctx.globalCompositeOperation = 'lighter';
    for (const i of fires) {
      const sx = ((i % w.w) * TILE + HT) * z + offX, sy = (((i / w.w) | 0) * TILE + HT) * z + offY;
      const r = 70 * z;
      if (sx < -r || sy < -r || sx > W + r || sy > H + r) continue;
      const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      gr.addColorStop(0, `rgba(255,140,40,${0.35 * d})`); gr.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = gr; ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ------------- minimapa -------------
  drawMinimap(mc, plain = false) {
    const g = this.g, w = g.world;
    if (mc.width !== w.w || mc.height !== w.h) { mc.width = w.w; mc.height = w.h; }
    const ctx = mc.getContext('2d');
    const img = ctx.createImageData(w.w, w.h), d = img.data;
    const COLS = { [T.DEEP]: [29, 63, 114], [T.WATER]: [53, 120, 187], [T.SAND]: [227, 207, 143], [T.GRASS]: [95, 168, 74], [T.FOREST]: [55, 110, 50], [T.DRY]: [185, 176, 90], [T.SNOW]: [235, 240, 246], [T.HILL]: [139, 122, 98], [T.MOUNTAIN]: [110, 114, 120], [T.SWAMP]: [75, 106, 58], [T.FARM]: [120, 80, 45], [T.ROAD]: [179, 155, 114], [T.FLOOR]: [160, 112, 63], [T.ASH]: [70, 66, 64], [T.LAVA]: [232, 84, 28] };
    const kc = new Map(); for (const k of g.kingdoms.values()) kc.set(k.id, hexToRgb(k.color));
    for (let i = 0; i < w.w * w.h; i++) {
      let c = COLS[w.tiles[i]] || [255, 0, 255];
      if (isTree(w.obj[i])) c = [c[0] * 0.7, c[1] * 0.8, c[2] * 0.7];
      const o = w.owner[i];
      if (o >= 0 && kc.has(o)) { const k = kc.get(o); c = [c[0] * 0.55 + k[0] * 0.45, c[1] * 0.55 + k[1] * 0.45, c[2] * 0.55 + k[2] * 0.45]; }
      if (w.bld[i] >= 0) { const b = g.buildings.get(w.bld[i]); if (b && !b.def.field) c = o >= 0 && kc.has(o) ? kc.get(o) : [60, 60, 60]; }
      if (w.fire[i]) c = [255, 120, 30];
      d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    for (const u of g.units) {
      if (u.dead || !(u.species === 'dragon' || u.race === 'zombie' || u.faction === 'bandit')) continue;
      ctx.fillStyle = u.species === 'dragon' ? '#ff2020' : u.race === 'zombie' ? '#80ff60' : '#000';
      ctx.fillRect((u.x / TILE | 0) - 1, (u.y / TILE | 0) - 1, 2, 2);
    }
    const ch = g.chosen && g.chosen();
    if (ch) { const x = ch.x / TILE | 0, y = ch.y / TILE | 0; ctx.fillStyle = '#3a2804'; ctx.fillRect(x - 3, y - 3, 7, 7); ctx.fillStyle = '#ffe14a'; ctx.fillRect(x - 2, y - 2, 5, 5); ctx.fillStyle = '#fff'; ctx.fillRect(x, y, 1, 1); }
    if (plain) return;
    // retângulo da câmera
    const c = this.cam, W = this.cv.width / c.z / TILE, H = this.cv.height / c.z / TILE;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
    ctx.strokeRect(c.x / TILE - W / 2, c.y / TILE - H / 2, W, H);
  }
}
