// Protótipo: personagens 3D com texturas em pixel art (estilo voxel).
// Mostra a diferença entre raças e equipamentos. Gerado 100% por código.
import * as THREE from './vendor/three.module.min.js';
import { MATERIALS, RARITY, gemColor } from './items.js';

// ---------------- texturas pixel ----------------
const texCache = new Map();
function ptex(key, w, h, draw) {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const px = (x, y, col, ww = 1, hh = 1) => { if (!col) return; ctx.fillStyle = col; ctx.fillRect(x, y, ww, hh); };
  draw(px, ctx, w, h);
  t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [16, 8, 0].map(s => (n >> s) & 255).map(v => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f))));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function noiseFill(px, w, h, cols, seed, p = 0.25) { const r = rnd(seed); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = r(); px(x, y, v < p ? cols[1] : v < p * 1.6 ? cols[2] || cols[0] : cols[0]); } }

const matCache = new Map(), geoCache = new Map();
function mat(tex, opts = {}) {
  const key = tex.uuid + '|' + (opts.transparent ? 1 : 0) + '|' + (opts.emissive ? opts.emissive.getHexString() + opts.ei : '');
  let m = matCache.get(key);
  if (m) return m;
  m = new THREE.MeshLambertMaterial({ map: tex, transparent: !!opts.transparent, alphaTest: opts.transparent ? 0.5 : 0, emissive: opts.emissive || 0x000000, emissiveIntensity: opts.ei || 0, emissiveMap: opts.emissive ? tex : null });
  matCache.set(key, m);
  return m;
}
// caixa com material por face: ordem do three = +x, -x, +y, -y, +z(frente), -z(trás)
function box(w, h, d, mats, cast = true) {
  const gk = w.toFixed(4) + ',' + h.toFixed(4) + ',' + d.toFixed(4);
  let geo = geoCache.get(gk);
  if (!geo) { geo = new THREE.BoxGeometry(w, h, d); geoCache.set(gk, geo); }
  const m = new THREE.Mesh(geo, mats);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}

// ---------------- paletas por raça ----------------
const RACE = {
  human: { name: 'Humano', skins: ['#f1c9a5', '#e0ac7e', '#c68a5a', '#8d5a3a', '#f6d7bd'], w: 1, h: 1 },
  elf: { name: 'Elfo', skins: ['#f6e2cf', '#efd7c0', '#e8d0c8'], w: 0.92, h: 1.08 },
  orc: { name: 'Orc', skins: ['#6d9a3a', '#5e8a32', '#7aa848'], w: 1.22, h: 1.02 },
  zombie: { name: 'Zumbi', skins: ['#7f998e', '#6f8a7e'], w: 1, h: 0.97 },
  dwarf: { name: 'Anão', skins: ['#e8b890'], w: 1.2, h: 0.8 },
  lizard: { name: 'Lagarto', skins: ['#5a9a5a'], w: 1, h: 1.02 },
};

// ---------------- pintura das partes ----------------
function faceTex(s) {
  return ptex('face' + JSON.stringify([s.race, s.skin, s.hair, s.hairStyle, s.female, s.eye, s.tusks, s.scales, s.snout, s.beard, s.longBeard]), 8, 8, (px) => {
    const sk = s.skin, dk = shade(sk, 0.78);
    px(0, 0, sk, 8, 8);
    px(0, 7, dk, 8, 1);
    if (s.race === 'zombie') {
      px(1, 3, '#2a1a1a', 2, 2); px(5, 3, '#2a1a1a', 2, 2); px(2, 4, '#e8e0a0'); px(5, 4, '#e8e0a0');
      px(2, 6, '#3a1a1a', 4, 1); px(3, 6, '#d8d0c0'); px(6, 1, '#5a2a2a', 1, 2);
    } else {
      const brow = s.tusks || s.scales || s.hairStyle === 'none' ? shade(sk, 0.5) : shade(s.hair, 0.8);
      px(1, 3, brow, 2, 1); px(5, 3, brow, 2, 1);
      const eye = s.eye || (s.race === 'elf' ? '#3a9a7a' : s.race === 'orc' ? '#c83a1a' : '#3a2a1a');
      if (s.scales) { px(1, 4, eye, 2, 1); px(5, 4, eye, 2, 1); px(2, 4, '#101010'); px(5, 4, '#101010'); }
      else { px(1, 4, '#ffffff', 2, 1); px(5, 4, '#ffffff', 2, 1); px(s.race === 'elf' ? 2 : 1, 4, eye); px(s.race === 'elf' ? 5 : 6, 4, eye); }
      px(3, 5, dk, 2, 1);
      if (s.scales) { px(0, 1, shade(sk, 0.82)); px(2, 2, shade(sk, 0.82)); px(6, 1, shade(sk, 0.82)); px(7, 5, shade(sk, 0.82)); px(0, 6, shade(sk, 0.82)); px(4, 0, shade(sk, 1.15)); }
      if (s.tusks) { px(2, 6, '#3a1a10', 4, 1); px(1, 5, '#f4ecd0', 1, 2); px(6, 5, '#f4ecd0', 1, 2); px(1, 2, shade(sk, 0.55), 6, 1); }
      else if (s.snout) { px(2, 6, shade(sk, 0.55), 4, 1); }
      else { px(3, 6, s.female ? '#c0505a' : shade(sk, 0.6), 2, 1); if (s.female) { px(1, 5, '#e89a9a'); px(6, 5, '#e89a9a'); } }
      if (s.beard) { px(1, 6, s.hair, 6, 2); px(2, 5, s.hair); px(5, 5, s.hair); }
    }
    // cabelo
    if (s.hairStyle !== 'none') { px(0, 0, s.hair, 8, 2); px(0, 2, s.hair, 1, s.hairStyle === 'long' ? 6 : 2); px(7, 2, s.hair, 1, s.hairStyle === 'long' ? 6 : 2); px(2, 1, shade(s.hair, 1.25), 3, 1); }
  });
}
function headSideTex(s, back) {
  return ptex('hs' + back + JSON.stringify([s.skin, s.hair, s.hairStyle, s.scales]), 8, 8, (px) => {
    px(0, 0, s.skin, 8, 8); px(0, 7, shade(s.skin, 0.78), 8, 1);
    if (s.scales) for (let k = 0; k < 9; k++) px((k * 3 + (back ? 1 : 0)) % 8, (k * 5) % 7, shade(s.skin, k % 2 ? 0.82 : 1.12));
    if (s.hairStyle !== 'none') {
      if (back) px(0, 0, s.hair, 8, s.hairStyle === 'long' ? 8 : 6);
      else { px(0, 0, s.hair, 8, 3); px(back ? 0 : 5, 3, s.hair, 3, s.hairStyle === 'long' ? 5 : 2); }
      px(1, 1, shade(s.hair, 1.2), 4, 1);
    }
    if (!back && s.hairStyle === 'none') px(2, 3, shade(s.skin, 0.8), 2, 2);
  });
}
function headTopTex(s) { return ptex('ht' + s.hair + s.skin + s.hairStyle, 8, 8, px => { if (s.hairStyle === 'none') { px(0, 0, s.skin, 8, 8); px(2, 2, shade(s.skin, 1.1), 3, 2); } else noiseFill(px, 8, 8, [s.hair, shade(s.hair, 0.8), shade(s.hair, 1.2)], 7); }); }

// tronco / braços / pernas conforme roupa e armadura
function clothCols(s) { return [s.cloth, shade(s.cloth, 0.75), shade(s.cloth, 1.15)]; }
function armorCols(a) {
  if (!a) return null;
  if (a.base === 'gibao') return { base: '#6b4426', dk: '#4a2e18', lt: '#8a5a30', kind: 'couro' };
  const M = MATERIALS[a.material] || MATERIALS.ferro;
  return { base: M.color, dk: shade(M.color, 0.55), lt: M.light, kind: a.base };
}
function torsoTex(s, face) { // face: 'front' | 'back' | 'side' | 'top'
  const A = armorCols(s.armor);
  const belt = s.armor && s.armor.parts ? (s.armor.parts.find(p => p.slot === 'cinto') || {}) : {};
  return ptex('t' + face + JSON.stringify([s.cloth, s.armor, s.tabard, s.race]), 8, 10, (px) => {
    const buckle = belt.v === 'gema' ? gemColor(belt.gem) : '#d0a030';
    const c = clothCols(s);
    noiseFill(px, 8, 10, c, 3, 0.15);
    if (face === 'front') { px(3, 0, shade(s.skin, 0.9), 2, 2); px(0, 7, '#3b2414', 8, 1); px(3, 7, '#d0a030', 2, 1); }
    if (s.race === 'zombie') { px(1, 3, '#4a3a2a', 2, 3); px(5, 6, shade(s.skin, 1), 2, 2); px(6, 2, '#5a2a2a', 1, 1); }
    if (A) {
      if (A.kind === 'couro') {
        px(0, 1, A.base, 8, 9); px(0, 1, A.lt, 8, 1);
        for (let y = 2; y < 9; y += 2) px(face === 'front' ? 3 : 0, y, A.dk, face === 'front' ? 1 : 8, 1);
        if (face === 'front') { px(4, 2, '#e8c080', 1, 6); px(0, 7, '#2a1a0e', 8, 1); px(3, 7, buckle, 2, 1); }
      } else if (A.kind === 'cota') {
        for (let y = 0; y < 10; y++) for (let x = 0; x < 8; x++) px(x, y, (x + y) % 2 ? A.base : A.dk);
        px(0, 0, A.lt, 8, 1); px(0, 9, A.dk, 8, 1);
      } else { // placas
        px(0, 0, A.base, 8, 10);
        px(1, 0, A.lt, 2, 9); px(0, 4, A.dk, 8, 1); px(0, 7, A.dk, 8, 1); px(0, 9, shade(A.base, 0.45), 8, 1);
        if (face === 'front') { px(1, 1, '#ffffff'); px(6, 1, A.dk); px(6, 5, A.dk); px(1, 5, '#ffffff'); }
      }
      if (face === 'front' && belt.v && A.kind !== 'couro') { px(0, 7, belt.v === 'placa' ? A.dk : '#3b2414', 8, 1); px(3, 7, buckle, 2, 1); }
      if (s.tabard && (A.kind === 'cota' || A.kind === 'placas') && (face === 'front' || face === 'back')) {
        px(2, 2, s.tabard, 4, 8); px(2, 2, shade(s.tabard, 1.25), 4, 1);
        if (face === 'front') { px(3, 4, '#f2c14e', 2, 2); px(3, 3, '#f2c14e'); }
      }
    }
    if (face === 'top') { px(0, 0, A ? A.lt : c[2], 8, 10); }
  });
}
function armTex(s, face) {
  const A = armorCols(s.armor);
  return ptex('a' + face + JSON.stringify([s.cloth, s.armor, s.skin]), 3, 10, (px) => {
    const c = clothCols(s);
    px(0, 0, c[0], 3, 10); px(0, 0, c[2], 3, 1);
    if (A) { if (A.kind === 'couro') { px(0, 0, A.base, 3, 6); px(0, 5, A.dk, 3, 1); } else if (A.kind === 'cota') { for (let y = 0; y < 7; y++) for (let x = 0; x < 3; x++) px(x, y, (x + y) % 2 ? A.base : A.dk); } else { px(0, 0, A.base, 3, 8); px(0, 0, A.lt, 1, 8); px(0, 3, A.dk, 3, 1); px(0, 7, A.dk, 3, 1); } }
    const handCol = A && A.kind === 'placas' ? A.base : s.skin;
    px(0, 8, handCol, 3, 2); px(0, 9, shade(handCol, 0.8), 3, 1);
  });
}
function legTex(s, face) {
  const A = armorCols(s.armor);
  return ptex('l' + face + JSON.stringify([s.pants, s.armor]), 4, 9, (px) => {
    px(0, 0, s.pants, 4, 9); px(0, 0, shade(s.pants, 1.15), 1, 7);
    if (A && A.kind === 'placas') { px(0, 0, A.base, 4, 7); px(0, 0, A.lt, 1, 7); px(0, 3, A.dk, 4, 1); }
    if (A && A.kind === 'cota') for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) px(x, y, (x + y) % 2 ? A.base : A.dk);
    px(0, 7, '#3b2414', 4, 2); px(0, 7, '#5b3a20', 4, 1);
    if (A && A.kind === 'placas') px(0, 7, A.dk, 4, 2);
  });
}
function helmetTex(h, face) {
  const M = MATERIALS[h.material] || MATERIALS.ferro;
  const hood = h.hood;
  return ptex('h' + face + JSON.stringify(h), 10, 10, (px, ctx) => {
    const base = hood ? '#3a3228' : M.color, dk = hood ? '#241e18' : shade(M.color, 0.55), lt = hood ? '#4e4436' : M.light;
    px(0, 0, base, 10, 10);
    px(0, 0, lt, 10, 1); px(0, 9, dk, 10, 1);
    if (!hood) { px(1, 1, lt, 1, 7); px(0, 5, dk, 10, 1); }
    if (face === 'front') {
      ctx.clearRect(2, hood ? 3 : 4, 6, hood ? 7 : 4); // abertura do rosto
      if (!hood) { px(4, 4, base, 2, 3); px(4, 4, lt, 1, 3); }
      if (h.style === 'elf') { px(0, 0, '#7cd06a', 10, 1); px(4, 0, '#f2c14e', 2, 1); }
    }
    if (face === 'top' && h.style === 'elf') { px(4, 0, '#7cd06a', 2, 10); }
  });
}

// ---------------- armas ----------------
// textura de metal pixelada para um material
function metalTex(m, w = 2, h = 2) { const M = MATERIALS[m] || MATERIALS.ferro; return ptex('mt' + m + w + 'x' + h, w, h, px => { px(0, 0, M.color, w, h); px(0, 0, M.light, Math.max(1, w >> 1), h); if (h > 2) px(w - 1, h - 1, shade(M.color, 0.6)); }); }
function partOf(w, slot) { return (w.parts || []).find(p => p.slot === slot) || {}; }
const WOOD = () => ptex('wood', 2, 8, px => { px(0, 0, '#6b4426', 2, 8); px(0, 2, '#4a2e18', 2, 1); px(0, 5, '#4a2e18', 2, 1); });
const HANDLE = { madeira: () => WOOD(), couro: () => ptex('leathergrip', 2, 6, px => { px(0, 0, '#4a2e18', 2, 6); for (let y = 0; y < 6; y += 2) px(0, y, '#6b4426', 2, 1); }), osso: () => ptex('bone', 2, 4, px => { px(0, 0, '#e8e0c8', 2, 4); px(1, 1, '#b8a888', 1, 2); }), ouro: () => metalTex('ouro'), ferro: () => metalTex('ferro') };
function gemMat(g) { const c = gemColor(g); return mat(ptex('gem' + c, 2, 2, px => { px(0, 0, c, 2, 2); px(0, 0, '#ffffff'); })); }
function pommel(g, p, y) {
  if (!p.v) return;
  if (p.v === 'gema') { const b = box(0.08, 0.08, 0.08, gemMat(p.gem), false); b.position.y = y; g.add(b); const c = box(0.1, 0.03, 0.1, mat(metalTex(p.m || 'ouro')), false); c.position.y = y + 0.04; g.add(c); return; }
  if (p.v === 'espinho') { const b = box(0.035, 0.12, 0.035, mat(metalTex(p.m || 'ferro')), false); b.position.y = y - 0.03; g.add(b); return; }
  const b = p.v === 'disco' ? box(0.1, 0.035, 0.1, mat(metalTex(p.m || 'ferro')), false) : box(0.07, 0.07, 0.07, mat(metalTex(p.m || 'ferro')), false);
  b.position.y = y; g.add(b);
}
function weaponMesh(w, kingdomColor) {
  const g = new THREE.Group();
  const R = RARITY[w.rarity || 0];
  const glow = w.rarity >= 3;
  const em = glow ? new THREE.Color(R.color) : null;
  const main = partOf(w, w.base === 'espada' ? 'lamina' : 'cabeca');
  const bladeM = main.m || w.material;
  const M = MATERIALS[bladeM] || MATERIALS.ferro;
  const blade = ptex('bl' + bladeM, 2, 12, px => { px(0, 0, M.light, 1, 12); px(1, 0, M.color, 1, 12); px(1, 11, shade(M.color, 0.6)); px(0, 0, '#ffffff'); });
  const bm = mat(blade, glow ? { emissive: em, ei: 0.9 } : main.v === 'runica' ? { emissive: new THREE.Color('#6ad8ff'), ei: 0.35 } : {});
  const add = (m, x, y, z, rx = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz; g.add(m); return m; };
  const hp = partOf(w, 'cabo');
  const hm = mat((HANDLE[hp.v] || HANDLE.madeira)());
  if (w.base === 'espada') {
    const gp = partOf(w, 'guarda');
    const v = main.v || 'reta';
    if (v === 'larga') add(box(0.06, 0.74, 0.17, bm), 0, 0.47, 0);
    else if (v === 'curva') { for (let k = 0; k < 5; k++) add(box(0.06, 0.15, 0.12, bm), 0, 0.19 + k * 0.13, k * k * 0.012, -k * 0.09); }
    else { add(box(0.06, 0.62, 0.12, bm), 0, 0.42, 0); if (v === 'serrilhada') for (let k = 0; k < 5; k++) add(box(0.05, 0.05, 0.05, bm, false), 0, 0.2 + k * 0.1, 0.075, 0.6); if (v === 'runica') for (let k = 0; k < 3; k++) add(box(0.07, 0.04, 0.04, mat(ptex('rune', 1, 1, px => px(0, 0, '#9ff0ff')), { emissive: new THREE.Color('#6ad8ff'), ei: 1 }), false), 0, 0.25 + k * 0.14, 0); }
    const gm = mat(metalTex(gp.m || 'ouro'));
    if (gp.v === 'curva') { add(box(0.07, 0.05, 0.16, gm), 0, 0.1, 0.07, -0.5); add(box(0.07, 0.05, 0.16, gm), 0, 0.1, -0.07, 0.5); }
    else if (gp.v === 'asa') { add(box(0.06, 0.05, 0.2, gm), 0, 0.13, 0.1, -0.9); add(box(0.06, 0.05, 0.2, gm), 0, 0.13, -0.1, 0.9); add(box(0.08, 0.05, 0.08, gm), 0, 0.1, 0); }
    else if (gp.v === 'disco') add(box(0.17, 0.04, 0.17, gm), 0, 0.1, 0);
    else add(box(0.1, 0.05, 0.3, gm), 0, 0.1, 0);
    add(box(0.06, 0.16, 0.06, hm), 0, 0, 0);
    pommel(g, partOf(w, 'pomo'), -0.1);
  } else if (w.base === 'machado') {
    add(box(0.06, 0.75, 0.06, hm), 0, 0.25, 0);
    const v = main.v || 'barba';
    if (v === 'dupla') { add(box(0.05, 0.24, 0.22, bm), 0, 0.52, 0.12); add(box(0.05, 0.24, 0.22, bm), 0, 0.52, -0.12); }
    else if (v === 'meialua') { add(box(0.05, 0.36, 0.12, bm), 0, 0.5, 0.15); add(box(0.05, 0.1, 0.1, bm), 0, 0.5, 0.06); }
    else add(box(0.05, 0.22, 0.26, bm), 0, 0.52, 0.12);
    pommel(g, partOf(w, 'pomo'), -0.14);
  } else {
    add(box(0.06, 0.6, 0.06, hm), 0, 0.2, 0);
    const v = main.v || 'bola';
    if (v === 'martelo') add(box(0.14, 0.14, 0.34, bm), 0, 0.55, 0);
    else if (v === 'flangeada') { add(box(0.12, 0.18, 0.12, bm), 0, 0.55, 0); for (const [x, z] of [[0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]]) add(box(x ? 0.06 : 0.03, 0.16, z ? 0.06 : 0.03, bm, false), x, 0.55, z); }
    else { add(box(0.16, 0.16, 0.16, bm), 0, 0.55, 0); if (v === 'cravejada') for (const [x, y, z] of [[0.1, 0.55, 0], [-0.1, 0.55, 0], [0, 0.65, 0], [0, 0.55, 0.1], [0, 0.55, -0.1], [0, 0.45, 0]]) add(box(0.05, 0.05, 0.05, bm, false), x, y, z); }
    pommel(g, partOf(w, 'pomo'), -0.12);
  }
  if (glow) { const light = new THREE.PointLight(R.color, 0.8, 1.6); light.position.y = 0.45; g.add(light); g.userData.glow = light; }
  return g;
}
const EMBLEMS = {
  leao: ['.##.', '####', '.##.', '#..#'], aguia: ['#..#', '####', '.##.', '.#..'], estrela: ['.#..', '####', '.##.', '#..#'],
  arvore: ['.##.', '####', '.##.', '.#..'], cranio: ['.##.', '#..#', '.##.', '.##.'], lobo: ['#..#', '.##.', '####', '.##.'],
};
function shieldMesh(sh, kingdomColor) {
  const rim = partOf(sh, 'borda'), boss = partOf(sh, 'umbo'), emb = partOf(sh, 'emblema');
  const M = MATERIALS[sh.material] || MATERIALS.ferro;
  const RM = MATERIALS[rim.m || (rim.v === 'dourada' ? 'ouro' : sh.material)] || M;
  const e = EMBLEMS[emb.v] || EMBLEMS.estrela;
  const front = ptex('shf' + JSON.stringify([sh.material, kingdomColor, sh.base, rim, emb.v]), 8, 9, px => {
    px(0, 0, shade(RM.color, 0.7), 8, 9);
    px(1, 1, kingdomColor, 6, 7); px(1, 1, shade(kingdomColor, 1.2), 6, 1);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (e[y][x] === '#') px(2 + x, 2 + y + 1, '#f2c14e');
    px(0, 0, RM.light, 8, 1); px(1, 8, RM.color, 6, 1);
    if (rim.v === 'reforcada') { px(0, 4, RM.light, 8, 1); px(0, 0, RM.light, 1, 9); px(7, 0, RM.color, 1, 9); }
  });
  const side = ptex('shs' + (rim.m || sh.material), 2, 9, px => { px(0, 0, RM.color, 2, 9); px(0, 0, RM.light, 1, 9); });
  const back = ptex('shb', 8, 9, px => { px(0, 0, '#5b3a20', 8, 9); px(0, 4, '#3b2414', 8, 1); });
  const ms = [mat(side), mat(side), mat(side), mat(side), mat(front), mat(back)];
  const w = sh.base === 'paves' ? 0.42 : sh.base === 'broquel' ? 0.34 : 0.38, h = sh.base === 'paves' ? 0.6 : sh.base === 'broquel' ? 0.34 : 0.46;
  const g = new THREE.Group();
  g.add(box(w, h, 0.05, ms));
  if (boss.v === 'redondo' || boss.v === 'espinho') { const b = box(0.1, 0.1, 0.05, mat(metalTex(boss.m || sh.material)), false); b.position.z = 0.04; g.add(b); }
  if (boss.v === 'espinho') { const b = box(0.04, 0.04, 0.12, mat(metalTex(boss.m || sh.material)), false); b.position.z = 0.1; g.add(b); }
  return g;
}

// ---------------- personagem ----------------
const U = 1 / 16;
export function makeCharacter(s) {
  const R = RACE[s.race];
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const sx = s.gw || R.w, sy = s.gh || R.h;
  // pernas
  const legs = [];
  for (const side of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(side * 2 * U * sx, 9 * U * sy, 0);
    const lt = [legTex(s, 's'), legTex(s, 's'), legTex(s, 's'), legTex(s, 's'), legTex(s, 'f'), legTex(s, 'b')].map(t => mat(t));
    const m = box(3.6 * U * sx, 9 * U * sy, 3.6 * U, lt); m.position.y = -4.5 * U * sy; piv.add(m);
    body.add(piv); legs.push(piv);
  }
  // tronco
  const torso = box(8 * U * sx, 10 * U * sy, 5 * U * sx, [torsoTex(s, 'side'), torsoTex(s, 'side'), torsoTex(s, 'top'), torsoTex(s, 'top'), torsoTex(s, 'front'), torsoTex(s, 'back')].map(t => mat(t)));
  torso.position.y = 14 * U * sy; body.add(torso);
  // braços
  const arms = [];
  for (const side of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(side * 5.5 * U * sx, 18.5 * U * sy, 0);
    const at = [armTex(s, 's'), armTex(s, 's'), armTex(s, 's'), armTex(s, 's'), armTex(s, 'f'), armTex(s, 'b')].map(t => mat(t));
    const m = box(3 * U * sx, 10 * U * sy, 3 * U * sx, at); m.position.y = -4.5 * U * sy; piv.add(m);
    body.add(piv); arms.push(piv);
  }
  // ombreiras e gola da armadura
  const ap = s.armor && s.armor.parts ? s.armor.parts : [];
  const sp = ap.find(p => p.slot === 'ombreiras') || {};
  if (s.armor && sp.v && sp.v !== 'nenhuma') {
    const big = sp.v === 'grandes' || sp.v === 'espinhos';
    const smat = mat(metalTex(sp.m || s.armor.material, 2, 2));
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const pad = box((big ? 4.6 : 3.8) * U * sx, (big ? 2.6 : 2) * U, (big ? 4.6 : 3.8) * U, smat);
      pad.position.set(side * 0.3 * U, 0.6 * U, 0); arms[i].add(pad);
      if (sp.v === 'espinhos') { const sk = box(0.8 * U, 2.5 * U, 0.8 * U, smat); sk.position.set(side * 0.8 * U, 2.6 * U, 0); arms[i].add(sk); }
    }
  }
  const gola = ap.find(p => p.slot === 'gola') || {};
  if (s.armor && gola.v === 'pele') { const fur = box(9 * U * sx, 2 * U, 6 * U * sx, mat(ptex('fur', 4, 2, px => { px(0, 0, '#b89a6a', 4, 2); px(1, 0, '#d8c09a'); px(3, 1, '#8a6a4a'); }))); fur.position.y = 19 * U * sy; body.add(fur); }
  // cabeça
  const head = new THREE.Group(); head.position.y = 19 * U * sy; body.add(head);
  const hm = box(8 * U, 8 * U, 8 * U, [mat(headSideTex(s, false)), mat(headSideTex(s, false)), mat(headTopTex(s)), mat(ptex('chin' + s.skin, 2, 2, px => px(0, 0, s.skin, 2, 2))), mat(faceTex(s)), mat(headSideTex(s, true))]);
  hm.position.y = 4 * U; head.add(hm);
  if ((s.ears === 'pointy' || s.ears === 'half') && !s.helmet) { // orelhas pontudas (ou meio-pontudas nos mestiços)
    const L = s.ears === 'pointy' ? 3 : 1.9;
    const em = mat(ptex('ear' + s.skin, 2, 2, px => { px(0, 0, s.skin, 2, 2); px(0, 1, shade(s.skin, 0.8), 2, 1); }));
    for (const side of [-1, 1]) { const e = box(L * U, 1.5 * U, 1.2 * U, em); e.position.set(side * (4 + L / 3) * U, 4.5 * U, -0.5 * U); e.rotation.z = side * 0.5; head.add(e); }
  }
  if (s.snout) { // focinho de lagarto
    const sm = mat(ptex('snout' + s.skin, 4, 3, px => { px(0, 0, s.skin, 4, 3); px(0, 2, shade(s.skin, 0.7), 4, 1); px(0, 0, shade(s.skin, 1.12), 4, 1); px(1, 1, '#1a1a1a'); px(2, 1, '#1a1a1a'); }));
    const sn = box(5 * U, 3 * U, 3 * U, sm); sn.position.set(0, 2.4 * U, 5.2 * U); head.add(sn);
  }
  if (s.crest && !s.helmet) { // crista de escamas no lugar do cabelo
    const cm = mat(ptex('crest' + s.crest, 2, 2, px => { px(0, 0, s.crest, 2, 2); px(0, 0, shade(s.crest, 1.3), 1, 1); }));
    for (let k = 0; k < 4; k++) { const c = box(1 * U, (2.6 - k * 0.4) * U, 1.6 * U, cm); c.position.set(0, (8.6 - k * 0.9) * U, (1 - k * 1.9) * U); head.add(c); }
  }
  if (s.longBeard) { // barba longa e trançada dos anões
    const bm = mat(ptex('beard' + s.hair, 4, 4, px => { noiseFill(px, 4, 4, [s.hair, shade(s.hair, 0.85), shade(s.hair, 1.15)], 11); px(1, 3, shade(s.hair, 0.6), 2, 1); }));
    const bd = box(6.4 * U, 6 * U, 1.6 * U, bm); bd.position.set(0, -0.6 * U, 4.6 * U); head.add(bd);
    const br = box(2 * U, 3 * U, 1.4 * U, bm); br.position.set(0, -4.6 * U, 4.6 * U); head.add(br);
  }
  if (s.hairStyle === 'long' && !s.helmet) { const hb = box(8 * U, 9 * U, 1.5 * U, mat(ptex('hb' + s.hair, 4, 4, px => noiseFill(px, 4, 4, [s.hair, shade(s.hair, 0.8)], 5)))); hb.position.set(0, -0.5 * U, -4.5 * U); head.add(hb); }
  if (s.helmet) {
    const h = s.helmet;
    const hel = box(9.4 * U, 9.4 * U, 9.4 * U, [mat(helmetTex(h, 's')), mat(helmetTex(h, 's')), mat(helmetTex(h, 'top')), mat(helmetTex(h, 's')), mat(helmetTex(h, 'front'), { transparent: true }), mat(helmetTex(h, 'back'))]);
    hel.position.y = 4.3 * U; head.add(hel);
    const ad = (h.parts || []).find(p => p.slot === 'adorno') || {};
    const fm = (h.parts || []).find(p => p.slot === 'forma') || {};
    if (fm.v === 'fechado') { const vis = box(8 * U, 3 * U, 0.6 * U, mat(ptex('visor' + h.material, 8, 3, px => { const M = MATERIALS[h.material] || MATERIALS.ferro; px(0, 0, M.color, 8, 3); px(1, 1, '#120e0a', 6, 1); px(0, 0, M.light, 8, 1); }))); vis.position.set(0, 4.6 * U, 4.75 * U); head.add(vis); }
    const hornM = mat(ptex('horn', 2, 2, px => { px(0, 0, '#e8e0c8', 2, 2); px(1, 1, '#b8a888'); }));
    if (ad.v === 'chifres' || (!ad.v && h.style === 'orc')) for (const side of [-1, 1]) { const ho = box(1.5 * U, 4 * U, 1.5 * U, hornM); ho.position.set(side * 5.5 * U, 9.5 * U, 0); ho.rotation.z = -side * 0.5; head.add(ho); }
    if (ad.v === 'asas') { const wm = mat(ptex('wing', 4, 2, px => { px(0, 0, '#f4f4f0', 4, 2); px(0, 1, '#c8c8c0', 4, 1); })); for (const side of [-1, 1]) { const wi = box(0.6 * U, 4 * U, 3 * U, wm); wi.position.set(side * 5.2 * U, 7.5 * U, -0.5 * U); wi.rotation.z = -side * 0.55; head.add(wi); } }
    if (ad.v === 'crista') { const cm = mat(ptex('crest', 2, 4, px => { px(0, 0, '#c0392b', 2, 4); px(0, 0, '#e85a4a', 1, 4); })); const c = box(1.2 * U, 2.5 * U, 8 * U, cm); c.position.set(0, 10 * U, 0); head.add(c); }
    if (ad.v === 'pluma') { const pm = mat(ptex('plume', 2, 6, px => { px(0, 0, '#e8e8e0', 2, 6); px(0, 0, '#c0392b', 2, 2); })); const pl = box(1.2 * U, 6 * U, 1.2 * U, pm); pl.position.set(0, 11.5 * U, -2 * U); pl.rotation.x = -0.35; head.add(pl); }
  }
  if (s.wizHat && !s.helmet && !s.crown) { // chapéu pontudo de mago
    const hm = mat(ptex('wiz' + s.wizHat, 2, 2, px => { px(0, 0, s.wizHat, 2, 2); px(0, 0, shade(s.wizHat, 1.25), 1, 1); }));
    const brim = box(11 * U, 1.2 * U, 11 * U, hm); brim.position.y = 8.4 * U; head.add(brim);
    for (let k = 0; k < 5; k++) { const w = (7.4 - k * 1.5) * U; const c = box(w, 2.2 * U, w, hm); c.position.set(0, (9.9 + k * 2.1) * U, -k * 0.5 * U); c.rotation.x = -0.06 * k; head.add(c); }
  }
  if (s.crown) {
    const cm = mat(ptex('crown', 8, 3, px => { px(0, 1, '#e0a82a', 8, 2); px(0, 0, '#ffd23f'); px(3, 0, '#ffd23f', 2, 1); px(7, 0, '#ffd23f'); px(2, 2, '#d0302a'); px(5, 2, '#2e86de'); }));
    const c = box(8.6 * U, 2.5 * U, 8.6 * U, cm); c.position.y = 9 * U; head.add(c);
  }
  // cauda
  let tail = null;
  if (s.tail) {
    tail = new THREE.Group(); tail.position.set(0, 9.5 * U * sy, -2.6 * U * sx); body.add(tail);
    const tm = mat(ptex('tail' + s.skin, 2, 4, px => { px(0, 0, s.skin, 2, 4); px(0, 1, shade(s.skin, 0.8)); px(1, 3, shade(s.skin, 1.12)); }));
    let par = tail;
    for (let k = 0; k < 3; k++) { const seg = new THREE.Group(); seg.position.z = k ? -3.4 * U : 0; par.add(seg); const m = box((3 - k * 0.7) * U, (3 - k * 0.7) * U, 3.8 * U, tm); m.position.z = -1.7 * U; seg.add(m); seg.rotation.x = 0.35; par = seg; }
  }
  // armas
  let weapon = null, shield = null;
  if (!s.weapon && s.staff) { // cajado com cristal
    const st = new THREE.Group();
    const wm = mat(ptex('staffw', 1, 4, px => { px(0, 0, '#6b4426', 1, 4); px(0, 1, '#8a5a30'); }));
    const pole = box(0.8 * U, 22 * U, 0.8 * U, wm); pole.position.y = 2 * U; st.add(pole);
    const cm = mat(ptex('staffc' + s.staff, 2, 2, px => { px(0, 0, s.staff, 2, 2); px(0, 0, '#ffffff', 1, 1); }));
    const cr = box(2.2 * U, 3 * U, 2.2 * U, cm); cr.position.y = 14 * U; cr.rotation.y = 0.78; st.add(cr);
    st.position.set(0, -9 * U * sy, 1.5 * U); st.rotation.x = Math.PI / 2; arms[1].add(st); weapon = st;
  }
  if (s.weapon) { weapon = weaponMesh(s.weapon, s.tabard || '#c0392b'); weapon.position.set(0, -9 * U * sy, 1.5 * U); weapon.rotation.x = Math.PI / 2; arms[1].add(weapon); }
  if (s.shield) { shield = shieldMesh(s.shield, s.tabard || '#c0392b'); shield.position.set(-1.5 * U, -5 * U * sy, 2.5 * U); arms[0].add(shield); }
  root.userData = { spec: s, legs, arms, head, body, weapon, shield, tail, phase: Math.random() * 6 };
  root.traverse(o => { o.userData.char = root; });
  return root;
}

// animações simples: idle, walk, attack
export function animate(ch, t, state) {
  const d = ch.userData;
  const p = t * (state === 'walk' ? 9 : 2) + d.phase;
  const sw = state === 'walk' ? Math.sin(p) * 0.7 : 0;
  d.legs[0].rotation.x = sw; d.legs[1].rotation.x = -sw;
  d.arms[0].rotation.x = -sw * 0.8 + (d.shield && state === 'fight' ? -0.9 : 0);
  d.arms[1].rotation.x = sw * 0.8;
  d.body.position.y = state === 'walk' ? Math.abs(Math.sin(p)) * 0.03 : Math.sin(p) * 0.008;
  d.head.rotation.y = state === 'idle' ? Math.sin(t * 0.7 + d.phase) * 0.35 : 0;
  if (state === 'fight') {
    const a = (t * 1.6 + d.phase) % 1;
    const swing = a < 0.35 ? -2.4 * (a / 0.35) : a < 0.5 ? -2.4 + 3.6 * ((a - 0.35) / 0.15) : 1.2 * (1 - (a - 0.5) / 0.5);
    d.arms[1].rotation.x = swing;
    d.body.rotation.y = Math.sin(a * Math.PI * 2) * 0.15;
    d.legs[0].rotation.x = 0.35; d.legs[1].rotation.x = -0.25;
  }
  if (d.weapon && d.weapon.userData.glow) d.weapon.userData.glow.intensity = 0.6 + Math.sin(t * 4) * 0.3;
}
