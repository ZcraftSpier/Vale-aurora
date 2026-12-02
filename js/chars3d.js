// Personagens 3D (voxel com texturas pixel) desenhados sobre o mapa 2D.
// Uma câmera ortográfica inclinada alinha os pés de cada modelo exatamente na posição da unidade.
import * as THREE from './vendor/three.module.min.js';
import { makeCharacter } from './proto3d.js';
import { BASES, MATERIALS } from './items.js';
import { animDuration } from './anims.js';

const PHI = 40 * Math.PI / 180;           // inclinação da câmera
const SIN = Math.sin(PHI), COS = Math.cos(PHI);
const SCALE = 24;                          // pixels do mundo por unidade do modelo

// ---------- aparência a partir dos dados da unidade ----------
const SKINS = {
  human: ['#f6d7bd', '#f1c9a5', '#ecbfa0', '#e0ac7e', '#d69a68', '#c68a5a', '#b07448', '#8d5a3a', '#d8b090', '#c08050', '#6e4630'],
  elf: ['#f6e2cf', '#efd7c0', '#f2dccc', '#e8d0c8'],
  orc: ['#6d9a3a', '#5e8a32', '#7aa848', '#68903c'],
  zombie: ['#7f998e', '#6f8a7e', '#889e86'],
};
const HAIRS = ['#8a8e98', '#e8e8e0', '#d8c0a0', '#e8a838', '#e88a7a', '#c84a1a', '#f08ab0', '#8a5ab8', '#3ab8a8', '#3a78d8', '#7a7a7a', '#6b4426', '#e84898', '#3a3a5a'];
const CLOTH = { fstr: ['#3f7d2e', '#6b5a32', '#2f5a6b', '#7a3a2a', '#3a3228'], pfpn: ['#8a6a3a', '#5a6a8a', '#7a4a2a', '#6a7a4a', '#8a3a3a'] };
const SPRITE_BASE = { sw01: 'espada', ax01: 'machado', mc01: 'maca' };
const TIER_MAT = ['bronze', 'bronze', 'ferro', 'aco', 'elfico', 'mitril'];

export function specFor(u, kingdomColor) {
  const look = u.look || {};
  const race = u.race === 'bandit' ? 'human' : (SKINS[u.race] ? u.race : 'human');
  const skins = SKINS[race];
  const skin = race === 'human' || race === 'elf' ? skins[(look.body || 0) % skins.length] : skins[u.id % skins.length];
  const hair = HAIRS[(look.hairV || 0) % HAIRS.length];
  const hairStyle = look.hair === 'dap1' ? 'long' : look.hair === 'bob1' ? 'short' : 'none';
  const oc = CLOTH[look.outfit] || CLOTH.pfpn;
  const spec = {
    race, skin, hair, hairStyle, female: u.sex === 'f',
    beard: u.sex === 'm' && race === 'human' && u.age >= 18 && u.id % 3 === 0,
    cloth: u.race === 'bandit' ? '#3a3228' : oc[((look.outfitV || 1) - 1) % oc.length],
    pants: look.outfit === 'fstr' ? '#4a3a2a' : '#5a4a3a',
  };
  const eq = u.equip || {};
  if (eq.armor) spec.armor = { base: eq.armor.base, material: eq.armor.material };
  if (eq.helmet) spec.helmet = { material: eq.helmet.material, style: race === 'elf' ? 'elf' : race === 'orc' ? 'orc' : null };
  else if (u.race === 'bandit' || look.hat === 'pfht') spec.helmet = { material: 'couro', hood: true };
  if (u.tool && u.tool.weapon) spec.weapon = { base: SPRITE_BASE[u.tool.weapon] || 'maca', material: TIER_MAT[u.tool.wv || 1] || 'ferro', rarity: 0 };
  else if (eq.weapon) spec.weapon = { base: eq.weapon.base, material: eq.weapon.material, rarity: eq.weapon.rarity };
  else if (u.gear && u.gear.weapon) spec.weapon = { base: SPRITE_BASE[u.gear.weapon] || 'espada', material: TIER_MAT[u.gear.wv || 1] || 'ferro', rarity: 0 };
  if (!u.tool && eq.shield) spec.shield = { base: eq.shield.base, material: eq.shield.material };
  if (kingdomColor && (u.role === 'soldier' || u.role === 'king') && spec.armor && spec.armor.base !== 'gibao') spec.tabard = kingdomColor;
  if (u.role === 'king') spec.crown = true;
  return spec;
}

// ---------- poses ----------
function pose(m, u, t) {
  const d = m.userData;
  const anim = u.anim || 'idle', at = (u.animT || 0) / 1000;
  const L = d.legs, A = d.arms;
  let lx = 0, rx = 0, alx = 0, arx = 0, by = 0, bodyRot = 0, lay = 0, headY = 0, lean = 0;
  const walk = (f, amp) => { const p = at * f; const s = Math.sin(p) * amp; lx = s; rx = -s; alx = -s * 0.8; arx = s * 0.8; by = Math.abs(Math.sin(p)) * 0.03 * amp; };
  const swing = (name) => { const dur = animDuration(name) / 1000; const a = Math.min(1, (at % dur) / dur); return a < 0.4 ? -2.5 * (a / 0.4) : a < 0.6 ? -2.5 + 3.7 * ((a - 0.4) / 0.2) : 1.2 * (1 - (a - 0.6) / 0.4); };
  switch (anim) {
    case 'walk': walk(11, 0.75); break;
    case 'run': walk(16, 1.05); lean = 0.18; break;
    case 'cmove': walk(9, 0.45); alx = -0.9; arx = -0.6; break;
    case 'cidle': case 'draw': lx = 0.3; rx = -0.25; alx = -0.9; arx = -0.5 + Math.sin(at * 3) * 0.08; by = Math.sin(at * 3) * 0.01; break;
    case 'slash': case 'slash2': case 'chop': arx = swing(anim); alx = d.shield ? -0.9 : -0.3; lx = 0.35; rx = -0.25; bodyRot = Math.sin((at % (animDuration(anim) / 1000)) / (animDuration(anim) / 1000) * Math.PI * 2) * 0.18; break;
    case 'thrust': { const dur = animDuration(anim) / 1000, a = (at % dur) / dur; arx = a < 0.4 ? -0.6 : -1.6; lean = a < 0.4 ? 0 : 0.15; lx = 0.4; rx = -0.3; alx = -0.6; break; }
    case 'bash': { const dur = animDuration(anim) / 1000, a = (at % dur) / dur; alx = a < 0.4 ? -0.5 : -1.5; lean = a < 0.4 ? 0 : 0.2; arx = -0.3; lx = 0.4; rx = -0.3; break; }
    case 'push': case 'pull': { const p = Math.sin(at * (anim === 'push' ? 8 : 6)); alx = -1.2 + p * 0.35; arx = -1.2 - p * 0.35; lean = 0.2 + p * 0.05; lx = 0.25; rx = -0.15; break; }
    case 'jump': { const p = Math.abs(Math.sin(at * 6)); by = p * 0.35; alx = -2.6 * p; arx = -2.6 * p; break; }
    case 'hit': lean = -0.3; alx = 0.4; arx = 0.4; break;
    case 'parry': arx = -2.2; alx = -1.2; lean = -0.1; break;
    case 'evade': lean = -0.25; bodyRot = 0.5; lx = -0.4; rx = 0.4; break;
    case 'sleep': lay = 1; break;
    case 'dead': lay = Math.min(1, at / 0.3); alx = 0.3; arx = -0.2; break;
    default: by = Math.sin(t * 2 + d.phase) * 0.008; alx = Math.sin(t * 2 + d.phase) * 0.04; arx = -alx; headY = Math.sin(t * 0.6 + d.phase) * 0.3;
  }
  L[0].rotation.x = lx; L[1].rotation.x = rx; A[0].rotation.x = alx; A[1].rotation.x = arx;
  d.body.position.y = by + lay * 0.12;
  d.body.rotation.set(-lay * Math.PI / 2 + lean, bodyRot, 0);
  d.head.rotation.y = headY;
  if (d.weapon && d.weapon.userData.glow) d.weapon.userData.glow.intensity = 0.6 + Math.sin(t * 4) * 0.3;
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
