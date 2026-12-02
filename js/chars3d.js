// Personagens 3D (voxel com texturas pixel) desenhados sobre o mapa 2D.
// Uma câmera ortográfica inclinada alinha os pés de cada modelo exatamente na posição da unidade.
import * as THREE from './vendor/three.module.min.js';
import { makeCharacter } from './proto3d.js';
import { BASES, MATERIALS } from './items.js';
import { animDuration } from './anims.js';
import { SKINS, genesOf } from './genes.js';
const MAGE = { fogo: ['#8a2a1a', '#ff7a2a'], gelo: ['#2a4a8a', '#9ee0ff'], vida: ['#e8e0c8', '#ffe14a'], raio: ['#3a2a6a', '#c0a0ff'] };

const PHI = 40 * Math.PI / 180;           // inclinação da câmera
const SIN = Math.sin(PHI), COS = Math.cos(PHI);
const SCALE = 24;                          // pixels do mundo por unidade do modelo

// ---------- aparência a partir dos dados da unidade ----------
const HAIRS = ['#8a8e98', '#e8e8e0', '#d8c0a0', '#e8a838', '#e88a7a', '#c84a1a', '#f08ab0', '#8a5ab8', '#3ab8a8', '#3a78d8', '#7a7a7a', '#6b4426', '#e84898', '#3a3a5a'];
const CLOTH = { fstr: ['#3f7d2e', '#6b5a32', '#2f5a6b', '#7a3a2a', '#3a3228'], pfpn: ['#8a6a3a', '#5a6a8a', '#7a4a2a', '#6a7a4a', '#8a3a3a'] };
const SPRITE_BASE = { sw01: 'espada', ax01: 'machado', mc01: 'maca' };
const TIER_MAT = ['bronze', 'bronze', 'ferro', 'aco', 'elfico', 'mitril'];

export function specFor(u, kingdomColor) {
  const look = u.look || {};
  const race = u.race === 'bandit' ? 'human' : (SKINS[u.race] ? u.race : 'human');
  const G = u.race === 'zombie' ? null : genesOf(u);
  const skin = G ? G.skin : SKINS.zombie[u.id % SKINS.zombie.length];
  const hair = HAIRS[(look.hairV || 0) % HAIRS.length];
  const hairStyle = G && !G.hair ? 'none' : look.hair === 'dap1' ? 'long' : look.hair === 'bob1' ? 'short' : 'none';
  const oc = CLOTH[look.outfit] || CLOTH.pfpn;
  const spec = {
    race, skin, hair, hairStyle, female: u.sex === 'f',
    beard: u.sex === 'm' && u.age >= 18 && (G && G.beard === 'long' ? true : G && G.beard === 'normal' && u.id % 3 === 0),
    longBeard: !!(G && G.beard === 'long' && (u.sex === 'm' || u.id % 4 === 0) && u.age >= 18),
    ears: G ? G.ears : 'round', tusks: !!(G && G.tusks), snout: !!(G && G.snout), tail: !!(G && G.tail), scales: !!(G && G.scales), crest: G && !G.hair ? G.crest : null,
    eye: G ? G.eye : null, gw: G ? G.w : null, gh: G ? G.h : null,
    cloth: u.race === 'bandit' ? '#3a3228' : oc[((look.outfitV || 1) - 1) % oc.length],
    pants: look.outfit === 'fstr' ? '#4a3a2a' : '#5a4a3a',
  };
  const eq = u.equip || {};
  if (eq.armor) spec.armor = { base: eq.armor.base, material: eq.armor.material, parts: eq.armor.parts };
  if (eq.helmet) spec.helmet = { material: eq.helmet.material, style: race === 'elf' ? 'elf' : null, parts: eq.helmet.parts };
  else if (u.race === 'bandit' || look.hat === 'pfht') spec.helmet = { material: 'couro', hood: true };
  if (u.tool && u.tool.weapon) spec.weapon = { base: SPRITE_BASE[u.tool.weapon] || 'maca', material: TIER_MAT[u.tool.wv || 1] || 'ferro', rarity: 0 };
  else if (eq.weapon) spec.weapon = { base: eq.weapon.base, material: eq.weapon.material, rarity: eq.weapon.rarity, parts: eq.weapon.parts };
  else if (u.gear && u.gear.weapon) spec.weapon = { base: SPRITE_BASE[u.gear.weapon] || 'espada', material: TIER_MAT[u.gear.wv || 1] || 'ferro', rarity: 0 };
  if (!u.tool && eq.shield) spec.shield = { base: eq.shield.base, material: eq.shield.material, parts: eq.shield.parts };
  if (u.mage && MAGE[u.mage.school]) {
    const [robe, glow] = MAGE[u.mage.school];
    if (!spec.armor) spec.cloth = robe;
    if (!spec.helmet) spec.wizHat = robe;
    if (!spec.weapon) spec.staff = glow;
  }
  if (kingdomColor && (u.role === 'soldier' || u.role === 'king') && spec.armor && spec.armor.base !== 'gibao') spec.tabard = kingdomColor;
  if (u.role === 'king') spec.crown = true;
  return spec;
}

// ---------- poses ----------
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const out = x => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
function bounce(x) { x = Math.min(1, Math.max(0, x)); if (x < 0.6) return (x / 0.6) ** 2; const b = (x - 0.6) / 0.4; return 1 - Math.sin(b * Math.PI) * 0.18 * (1 - b); }
// fases de um golpe: preparação -> impacto -> continuação
function phases(a, w = 0.42, s = 0.6) { return { wind: ease(a / w), strike: ease((a - w) / (s - w)), rec: ease((a - s) / (1 - s)) }; }

function pose(m, u, t) {
  const d = m.userData;
  const anim = u.anim || 'idle', at = (u.animT || 0) / 1000;
  const L = d.legs, A = d.arms;
  let lx = 0, rx = 0, alx = 0, arx = 0, alz = 0, arz = 0, by = 0, twist = 0, lay = 0, headY = 0, headX = 0, lean = 0, side = 0;
  let lunge = 0, spin = 0;
  const walk = (f, amp) => { const p = at * f; const sn = Math.sin(p) * amp; lx = sn; rx = -sn; alx = -sn * 0.8; arx = sn * 0.8; by = Math.abs(Math.sin(p)) * 0.035 * amp; };
  const prog = name => { const dur = animDuration(name) / 1000; return Math.min(1, at / dur); };
  const guard = () => { alx = d.shield ? -1.0 : -0.6; alz = d.shield ? 0.35 : 0.1; arx = -0.55; arz = -0.15; };
  switch (anim) {
    case 'walk': walk(11, 0.75); break;
    case 'run': walk(16, 1.05); lean = 0.22; alx -= 0.3; arx -= 0.3; break;
    case 'cmove': { const p = at * 10; lx = Math.sin(p) * 0.35; rx = -Math.sin(p) * 0.35; guard(); by = Math.abs(Math.sin(p)) * 0.025; lean = 0.12; twist = Math.sin(p * 0.5) * 0.08; break; }
    case 'cidle': case 'draw': guard(); lx = 0.35; rx = -0.3; by = Math.abs(Math.sin(at * 7)) * 0.02; twist = 0.18 + Math.sin(at * 3.5) * 0.06; lean = 0.08; arx += Math.sin(at * 3.5) * 0.12; break;
    case 'slash': case 'chop': { // golpe de cima para baixo
      const a = prog(anim), P = phases(a, anim === 'chop' ? 0.5 : 0.42, anim === 'chop' ? 0.66 : 0.58);
      arx = -0.4 - 2.6 * P.wind + 3.9 * P.strike - 0.9 * P.rec;
      arz = -0.25 * P.wind + 0.25 * P.strike;
      twist = 0.4 * P.wind - 0.75 * P.strike + 0.35 * P.rec;
      lean = -0.08 * P.wind + 0.32 * P.strike - 0.24 * P.rec;
      by = -0.03 * P.wind + 0.03 * P.strike;
      lunge = anim === 'chop' ? 0 : 7 * P.strike * (1 - P.rec * 0.85);
      lx = 0.45 * P.strike; rx = -0.35 * P.strike; alx = d.shield ? -0.9 : -0.3 + 0.4 * P.strike; alz = 0.3;
      headX = 0.15 * P.strike;
      break;
    }
    case 'slash2': { // corte horizontal
      const a = prog(anim), P = phases(a, 0.4, 0.6);
      arx = -1.45; arz = 1.3 * P.wind - 2.5 * P.strike + 1.0 * P.rec;
      twist = 0.7 * P.wind - 1.25 * P.strike + 0.55 * P.rec;
      lean = 0.18 * P.strike - 0.12 * P.rec; lunge = 6 * P.strike * (1 - P.rec * 0.8);
      lx = 0.4 * P.strike; rx = -0.3; alx = -0.6; alz = 0.4;
      break;
    }
    case 'thrust': { // estocada
      const a = prog(anim), P = phases(a, 0.45, 0.6);
      arx = -0.6 + 0.5 * P.wind - 1.45 * P.strike + 0.7 * P.rec;
      lean = -0.12 * P.wind + 0.42 * P.strike - 0.3 * P.rec;
      twist = 0.3 * P.wind - 0.35 * P.strike;
      lunge = 10 * P.strike * (1 - P.rec * 0.9);
      lx = 0.6 * P.strike; rx = -0.5 * P.strike; alx = -0.7; alz = 0.3;
      break;
    }
    case 'bash': { // golpe de escudo
      const a = prog(anim), P = phases(a, 0.4, 0.58);
      alx = -0.6 + 0.4 * P.wind - 1.2 * P.strike + 0.6 * P.rec; alz = 0.5 - 0.4 * P.strike;
      twist = -0.4 * P.wind + 0.6 * P.strike - 0.2 * P.rec;
      lean = 0.38 * P.strike - 0.28 * P.rec; lunge = 9 * P.strike * (1 - P.rec * 0.9);
      arx = -0.4; lx = 0.5 * P.strike; rx = -0.4;
      break;
    }
    case 'push': case 'pull': { const p = Math.sin(at * (anim === 'push' ? 8 : 6)); alx = -1.2 + p * 0.35; arx = -1.2 - p * 0.35; lean = 0.2 + p * 0.05; lx = 0.25; rx = -0.15; break; }
    case 'jump': { const p = Math.abs(Math.sin(at * 6)); by = p * 0.35; alx = -2.6 * p; arx = -2.6 * p; break; }
    case 'hit': { const k = 1 - out(at / 0.26); lean = -0.5 * k; headX = -0.4 * k; alz = -0.6 * k; arz = 0.6 * k; alx = -0.3 * k; arx = -0.3 * k; by = 0.05 * k; break; }
    case 'parry': { const k = out(at / 0.12); guard(); arx = -2.3 * k; arz = -0.9 * k; alx = -1.55 * k; alz = 0.15; lean = -0.2 * k; lunge = -4 * k; lx = -0.3 * k; rx = 0.35 * k; break; }
    case 'evade': { const k = Math.sin(Math.min(1, at / 0.32) * Math.PI); side = 8 * k; twist = 0.8 * k; lean = -0.15 * k; by = 0.12 * k; lx = -0.5 * k; rx = 0.5 * k; alz = -0.5 * k; arz = 0.5 * k; break; }
    case 'cast': { const k = Math.sin(Math.min(1, at / 0.5) * Math.PI); alx = -2.7 * k; arx = -2.9 * k; alz = -0.35 * k; arz = 0.35 * k; lean = -0.12 * k; by = 0.04 * k; break; }
    case 'sleep': lay = 1; break;
    case 'dead': { const p = at / 0.6; lay = bounce(p); spin = (1 - out(p)) * 0.9; alz = -0.9 * out(p); arz = 0.9 * out(p); lx = 0.3 * out(p); rx = -0.2 * out(p); headX = -0.3 * out(p); break; }
    default: by = Math.sin(t * 2 + d.phase) * 0.008; alx = Math.sin(t * 2 + d.phase) * 0.04; arx = -alx; headY = Math.sin(t * 0.6 + d.phase) * 0.3;
  }
  L[0].rotation.x = lx; L[1].rotation.x = rx;
  A[0].rotation.x = alx; A[1].rotation.x = arx; A[0].rotation.z = alz; A[1].rotation.z = arz;
  d.body.position.y = by + lay * 0.12;
  d.body.rotation.set(-lay * Math.PI / 2 + lean, twist + spin, 0);
  d.head.rotation.set(headX, headY, 0);
  if (d.tail) { const sw = Math.sin(t * 3 + d.phase) * (anim === 'walk' ? 0.45 : 0.2); d.tail.rotation.set(-0.15, sw, 0); let c = d.tail.children[0]; while (c && c.children) { const n = c.children.find(x => x.isGroup); if (!n) break; n.rotation.y = sw * 0.8; c = n; } }
  if (d.weapon && d.weapon.userData.glow) d.weapon.userData.glow.intensity = 0.6 + Math.sin(t * 4) * 0.3;
  d.lunge = lunge; d.side = side;
}
const DIR_YAW = [0, Math.PI, Math.PI / 2, -Math.PI / 2];

export class Chars3D {
  constructor() {
    this.ok = false;
    try {
      this.canvas = document.createElement('canvas');
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.ok = true;
    } catch (e) { console.error('WebGL indisponível', e); return; }
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight('#f4f0ff', '#6a6450', 1.05));
    const sun = new THREE.DirectionalLight('#fff2d8', 1.35); sun.position.set(-0.6, 1.2, 0.9); this.scene.add(sun);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1e6);
    this.models = new Map();
    this.frame = 0;
    // retratos
    this.pScene = new THREE.Scene();
    this.pScene.add(new THREE.HemisphereLight('#f4f0ff', '#6a6450', 1.1));
    const ps = new THREE.DirectionalLight('#fff2d8', 1.3); ps.position.set(-0.8, 1, 1.4); this.pScene.add(ps);
    this.pCam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    this.pModels = new Map();
  }
  model(u, kingdomColor) {
    const spec = specFor(u, kingdomColor);
    const key = JSON.stringify(spec);
    let e = this.models.get(u.id);
    if (!e || e.key !== key) {
      if (e) this.scene.remove(e.m);
      const m = makeCharacter(spec);
      m.userData.yaw = DIR_YAW[u.dir || 0];
      this.scene.add(m);
      e = { m, key };
      this.models.set(u.id, e);
    }
    e.used = this.frame;
    return e.m;
  }
  // desenha todas as pessoas visíveis num canvas transparente do tamanho da tela
  render(units, cam, W, H, kcol, t) {
    if (!this.ok) return null;
    this.frame++;
    const z = cam.z;
    const pf = Math.max(1, Math.min(3, Math.round(z / 1.6))); // pixelização coerente com o mapa
    const w = Math.max(1, Math.round(W / pf)), h = Math.max(1, Math.round(H / pf));
    if (this.canvas.width !== w || this.canvas.height !== h) this.renderer.setSize(w, h, false);
    const c = this.camera;
    c.left = -W / 2 / z; c.right = W / 2 / z; c.top = H / 2 / z; c.bottom = -H / 2 / z;
    const D = 5000;
    const tz = cam.y / SIN;
    c.position.set(cam.x, D * SIN, tz + D * COS);
    c.lookAt(cam.x, 0, tz);
    c.near = 1; c.far = D * 2 + 4000;
    c.updateProjectionMatrix();
    for (const e of this.models.values()) e.m.visible = false;
    for (const u of units) {
      const m = this.model(u, kcol.get(u.kingdom));
      m.visible = true;
      const s = SCALE * (u.isChild ? 0.62 + Math.min(1, u.age / 14) * 0.3 : 1);
      m.scale.setScalar(s);
      m.position.set(u.x, 0, u.y / SIN);
      // vira suavemente para a direção do movimento
      const target = DIR_YAW[u.dir || 0];
      let dy = target - m.userData.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      m.userData.yaw += dy * 0.3;
      m.rotation.y = m.userData.yaw;
      pose(m, u, t);
      // avanço do golpe / esquiva lateral / empurrão ao ser atingido
      const yaw = m.userData.yaw, d = m.userData;
      let ox = Math.sin(yaw) * d.lunge + Math.cos(yaw) * d.side, oy = Math.cos(yaw) * d.lunge - Math.sin(yaw) * d.side;
      const tick = u._gref ? u._gref.tick : 0;
      if (u.kb) { const k = Math.max(0, 1 - (tick - u.kb.t) / 7); ox += u.kb.x * Math.sin(k * Math.PI * 0.5 + 0.2) * k; oy += u.kb.y * Math.sin(k * Math.PI * 0.5 + 0.2) * k; }
      m.position.set(u.x + ox, 0, (u.y + oy) / SIN);
      // "amassa" no impacto
      const hk = u.hitAt !== undefined ? Math.max(0, 1 - (tick - u.hitAt) / 5) : 0;
      if (hk > 0) m.scale.set(s * (1 + 0.12 * hk), s * (1 - 0.12 * hk), s * (1 + 0.12 * hk));
    }
    // descarta modelos esquecidos
    if (this.frame % 120 === 0) for (const [id, e] of this.models) if (this.frame - e.used > 600) { this.scene.remove(e.m); this.models.delete(id); }
    this.renderer.render(this.scene, c);
    return this.canvas;
  }
  // retrato (ficha, ícones): renderiza o modelo de frente e copia para o canvas de destino
  portrait(target, spec, opts = {}) {
    if (!this.ok) return;
    const key = JSON.stringify(spec);
    let m = this.pModels.get(key);
    if (!m) {
      if (this.pModels.size > 40) { for (const v of this.pModels.values()) this.pScene.remove(v); this.pModels.clear(); }
      m = makeCharacter(spec); this.pModels.set(key, m); this.pScene.add(m);
    }
    for (const v of this.pModels.values()) v.visible = v === m;
    m.rotation.y = opts.yaw ?? 0.45;
    m.userData.legs.forEach(l => { l.rotation.x = 0; }); m.userData.arms.forEach(a => { a.rotation.x = 0; });
    m.userData.arms[1].rotation.x = spec.weapon ? -0.5 : 0;
    m.userData.body.rotation.set(0, 0, 0); m.userData.body.position.y = 0;
    const full = opts.full !== false;
    this.pCam.position.set(0, full ? 1.25 : 1.55, full ? 4.1 : 3.0);
    this.pCam.lookAt(0, full ? 0.88 : 1.42, 0);
    const px = opts.px || 48;
    this.renderer.setSize(px, px, false);
    this.pCam.aspect = 1; this.pCam.updateProjectionMatrix();
    this.renderer.render(this.pScene, this.pCam);
    const ctx = target.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(this.canvas, 0, 0, target.width, target.height);
  }
}

export const chars3d = new Chars3D();
export const SIN_PHI = SIN;
