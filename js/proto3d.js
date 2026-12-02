// Protótipo: personagens 3D com texturas em pixel art (estilo voxel).
// Mostra a diferença entre raças e equipamentos. Gerado 100% por código.
import * as THREE from './vendor/three.module.min.js';
import { MATERIALS, RARITY } from './items.js';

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
};

// ---------------- pintura das partes ----------------
function faceTex(s) {
  return ptex('face' + JSON.stringify([s.race, s.skin, s.hair, s.hairStyle, s.female]), 8, 8, (px) => {
    const sk = s.skin, dk = shade(sk, 0.78);
    px(0, 0, sk, 8, 8);
    px(0, 7, dk, 8, 1);
    if (s.race === 'zombie') {
      px(1, 3, '#2a1a1a', 2, 2); px(5, 3, '#2a1a1a', 2, 2); px(2, 4, '#e8e0a0'); px(5, 4, '#e8e0a0');
      px(2, 6, '#3a1a1a', 4, 1); px(3, 6, '#d8d0c0'); px(6, 1, '#5a2a2a', 1, 2);
    } else {
      px(1, 3, s.race === 'orc' ? shade(sk, 0.5) : shade(s.hair, 0.8), 2, 1); px(5, 3, s.race === 'orc' ? shade(sk, 0.5) : shade(s.hair, 0.8), 2, 1);
      px(1, 4, '#ffffff', 2, 1); px(5, 4, '#ffffff', 2, 1);
      px(s.race === 'elf' ? 2 : 1, 4, s.race === 'elf' ? '#3a9a7a' : s.race === 'orc' ? '#c83a1a' : '#3a2a1a'); px(s.race === 'elf' ? 5 : 6, 4, s.race === 'elf' ? '#3a9a7a' : s.race === 'orc' ? '#c83a1a' : '#3a2a1a');
      px(3, 5, dk, 2, 1);
      if (s.race === 'orc') { px(2, 6, '#3a1a10', 4, 1); px(1, 5, '#f4ecd0', 1, 2); px(6, 5, '#f4ecd0', 1, 2); px(1, 2, shade(sk, 0.55), 6, 1); }
      else { px(3, 6, s.female ? '#c0505a' : shade(sk, 0.6), 2, 1); if (s.female) { px(1, 5, '#e89a9a'); px(6, 5, '#e89a9a'); } }
      if (s.beard) { px(1, 6, s.hair, 6, 2); px(2, 5, s.hair); px(5, 5, s.hair); }
    }
    // cabelo
    if (s.hairStyle !== 'none') { px(0, 0, s.hair, 8, 2); px(0, 2, s.hair, 1, s.hairStyle === 'long' ? 6 : 2); px(7, 2, s.hair, 1, s.hairStyle === 'long' ? 6 : 2); px(2, 1, shade(s.hair, 1.25), 3, 1); }
  });
}
function headSideTex(s, back) {
  return ptex('hs' + back + JSON.stringify([s.skin, s.hair, s.hairStyle]), 8, 8, (px) => {
    px(0, 0, s.skin, 8, 8); px(0, 7, shade(s.skin, 0.78), 8, 1);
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
  return ptex('t' + face + JSON.stringify([s.cloth, s.armor, s.tabard, s.race]), 8, 10, (px) => {
    const c = clothCols(s);
    noiseFill(px, 8, 10, c, 3, 0.15);
    if (face === 'front') { px(3, 0, shade(s.skin, 0.9), 2, 2); px(0, 7, '#3b2414', 8, 1); px(3, 7, '#d0a030', 2, 1); }
    if (s.race === 'zombie') { px(1, 3, '#4a3a2a', 2, 3); px(5, 6, shade(s.skin, 1), 2, 2); px(6, 2, '#5a2a2a', 1, 1); }
    if (A) {
      if (A.kind === 'couro') {
        px(0, 1, A.base, 8, 9); px(0, 1, A.lt, 8, 1);
        for (let y = 2; y < 9; y += 2) px(face === 'front' ? 3 : 0, y, A.dk, face === 'front' ? 1 : 8, 1);
        if (face === 'front') { px(4, 2, '#e8c080', 1, 6); px(0, 7, '#2a1a0e', 8, 1); px(3, 7, '#d0a030', 2, 1); }
      } else if (A.kind === 'cota') {
        for (let y = 0; y < 10; y++) for (let x = 0; x < 8; x++) px(x, y, (x + y) % 2 ? A.base : A.dk);
        px(0, 0, A.lt, 8, 1); px(0, 9, A.dk, 8, 1);
      } else { // placas
        px(0, 0, A.base, 8, 10);
        px(1, 0, A.lt, 2, 9); px(0, 4, A.dk, 8, 1); px(0, 7, A.dk, 8, 1); px(0, 9, shade(A.base, 0.45), 8, 1);
        if (face === 'front') { px(1, 1, '#ffffff'); px(6, 1, A.dk); px(6, 5, A.dk); px(1, 5, '#ffffff'); }
      }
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
function weaponMesh(w, kingdomColor) {
  const g = new THREE.Group();
  const M = MATERIALS[w.material] || MATERIALS.ferro;
  const R = RARITY[w.rarity || 0];
  const glow = w.rarity >= 3;
  const em = glow ? new THREE.Color(R.color) : null;
  const blade = ptex('bl' + w.material + w.base, 2, 12, px => { px(0, 0, M.light, 1, 12); px(1, 0, M.color, 1, 12); px(1, 11, shade(M.color, 0.6)); px(0, 0, '#ffffff'); });
  const wood = ptex('wood', 2, 8, px => { px(0, 0, '#6b4426', 2, 8); px(0, 2, '#4a2e18', 2, 1); px(0, 5, '#4a2e18', 2, 1); });
  const gold = ptex('gold', 2, 2, px => { px(0, 0, '#e0b030', 2, 2); px(0, 0, '#fff0a0'); });
  const bm = mat(blade, glow ? { emissive: em, ei: 0.9 } : {});
  if (w.base === 'espada') {
    const b = box(0.06, 0.62, 0.12, bm); b.position.y = 0.42; g.add(b);
    const guard = box(0.1, 0.05, 0.3, mat(gold)); guard.position.y = 0.1; g.add(guard);
    const grip = box(0.06, 0.16, 0.06, mat(wood)); grip.position.y = 0; g.add(grip);
  } else if (w.base === 'machado') {
    const h = box(0.06, 0.75, 0.06, mat(wood)); h.position.y = 0.25; g.add(h);
    const head = box(0.05, 0.22, 0.26, bm); head.position.set(0, 0.52, 0.12); g.add(head);
  } else {
    const h = box(0.06, 0.6, 0.06, mat(wood)); h.position.y = 0.2; g.add(h);
    const head = box(0.16, 0.16, 0.16, bm); head.position.y = 0.55; g.add(head);
    for (const [x, y, z] of [[0.1, 0.55, 0], [-0.1, 0.55, 0], [0, 0.65, 0], [0, 0.55, 0.1], [0, 0.55, -0.1]]) { const sp = box(0.05, 0.05, 0.05, bm, false); sp.position.set(x, y, z); g.add(sp); }
  }
  if (glow) {
    const light = new THREE.PointLight(R.color, 0.8, 1.6); light.position.y = 0.45; g.add(light);
    g.userData.glow = light;
  }
  return g;
}
function shieldMesh(sh, kingdomColor) {
  const M = MATERIALS[sh.material] || MATERIALS.ferro;
  const front = ptex('shf' + sh.material + kingdomColor + sh.base, 8, 9, px => {
    px(0, 0, shade(M.color, 0.6), 8, 9);
    px(1, 1, kingdomColor, 6, 7); px(1, 1, shade(kingdomColor, 1.2), 6, 1);
    px(3, 2, '#f2c14e', 2, 5); px(2, 3, '#f2c14e', 4, 1);
    px(0, 0, M.light, 8, 1); px(1, 8, M.color, 6, 1);
  });
  const side = ptex('shs' + sh.material, 2, 9, px => { px(0, 0, M.color, 2, 9); px(0, 0, M.light, 1, 9); });
  const back = ptex('shb', 8, 9, px => { px(0, 0, '#5b3a20', 8, 9); px(0, 4, '#3b2414', 8, 1); });
  const ms = [mat(side), mat(side), mat(side), mat(side), mat(front), mat(back)];
  const w = sh.base === 'paves' ? 0.42 : sh.base === 'broquel' ? 0.34 : 0.38, h = sh.base === 'paves' ? 0.6 : sh.base === 'broquel' ? 0.34 : 0.46;
  return box(w, h, 0.05, ms);
}

// ---------------- personagem ----------------
const U = 1 / 16;
export function makeCharacter(s) {
  const R = RACE[s.race];
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const sx = R.w, sy = R.h;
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
  // cabeça
  const head = new THREE.Group(); head.position.y = 19 * U * sy; body.add(head);
  const hm = box(8 * U, 8 * U, 8 * U, [mat(headSideTex(s, false)), mat(headSideTex(s, false)), mat(headTopTex(s)), mat(ptex('chin' + s.skin, 2, 2, px => px(0, 0, s.skin, 2, 2))), mat(faceTex(s)), mat(headSideTex(s, true))]);
  hm.position.y = 4 * U; head.add(hm);
  if (s.race === 'elf') { // orelhas pontudas
    const em = mat(ptex('ear' + s.skin, 2, 2, px => { px(0, 0, s.skin, 2, 2); px(0, 1, shade(s.skin, 0.8), 2, 1); }));
    for (const side of [-1, 1]) { const e = box(3 * U, 1.5 * U, 1.2 * U, em); e.position.set(side * 5 * U, 4.5 * U, -0.5 * U); e.rotation.z = side * 0.5; head.add(e); }
  }
  if (s.hairStyle === 'long' && !s.helmet) { const hb = box(8 * U, 9 * U, 1.5 * U, mat(ptex('hb' + s.hair, 4, 4, px => noiseFill(px, 4, 4, [s.hair, shade(s.hair, 0.8)], 5)))); hb.position.set(0, -0.5 * U, -4.5 * U); head.add(hb); }
  if (s.helmet) {
    const h = s.helmet;
    const hel = box(9.4 * U, 9.4 * U, 9.4 * U, [mat(helmetTex(h, 's')), mat(helmetTex(h, 's')), mat(helmetTex(h, 'top')), mat(helmetTex(h, 's')), mat(helmetTex(h, 'front'), { transparent: true }), mat(helmetTex(h, 'back'))]);
    hel.position.y = 4.3 * U; head.add(hel);
    if (h.style === 'orc') { const hm2 = mat(ptex('horn', 2, 2, px => { px(0, 0, '#e8e0c8', 2, 2); px(1, 1, '#b8a888'); })); for (const side of [-1, 1]) { const ho = box(1.5 * U, 4 * U, 1.5 * U, hm2); ho.position.set(side * 5.5 * U, 9.5 * U, 0); ho.rotation.z = -side * 0.5; head.add(ho); } }
  }
  if (s.crown) {
    const cm = mat(ptex('crown', 8, 3, px => { px(0, 1, '#e0a82a', 8, 2); px(0, 0, '#ffd23f'); px(3, 0, '#ffd23f', 2, 1); px(7, 0, '#ffd23f'); px(2, 2, '#d0302a'); px(5, 2, '#2e86de'); }));
    const c = box(8.6 * U, 2.5 * U, 8.6 * U, cm); c.position.y = 9 * U; head.add(c);
  }
  // armas
  let weapon = null, shield = null;
  if (s.weapon) { weapon = weaponMesh(s.weapon, s.tabard || '#c0392b'); weapon.position.set(0, -9 * U * sy, 1.5 * U); weapon.rotation.x = Math.PI / 2; arms[1].add(weapon); }
  if (s.shield) { shield = shieldMesh(s.shield, s.tabard || '#c0392b'); shield.position.set(-1.5 * U, -5 * U * sy, 2.5 * U); arms[0].add(shield); }
  root.userData = { spec: s, legs, arms, head, body, weapon, shield, phase: Math.random() * 6 };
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
