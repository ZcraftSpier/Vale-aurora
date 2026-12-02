// Cena de teste 3D: praça da vila com uma galeria de personagens, um duelo e aldeões andando.
import * as THREE from './vendor/three.module.min.js';
import { makeCharacter, animate } from './proto3d.js';
import { MATERIALS, RARITY } from './items.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9cc8ee');
scene.fog = new THREE.Fog('#9cc8ee', 18, 38);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

// luz
scene.add(new THREE.HemisphereLight('#dfefff', '#5a6a3a', 0.9));
const sun = new THREE.DirectionalLight('#fff2d8', 1.6);
sun.position.set(6, 12, 5); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
scene.add(sun);

// ---------- texturas do cenário ----------
function ptex(w, h, draw, rep = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw((x, y, col, ww = 1, hh = 1) => { ctx.fillStyle = col; ctx.fillRect(x, y, ww, hh); });
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  if (rep !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); }
  return t;
}
let seed = 7; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const grass = ptex(32, 32, px => { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const v = r(); px(x, y, v < 0.15 ? '#4b8a38' : v < 0.3 ? '#6cb855' : v < 0.33 ? '#86c86a' : '#5fa84a'); } }, 24);
const stone = ptex(32, 32, px => { px(0, 0, '#a89a82', 32, 32); for (let y = 0; y < 32; y += 8) { px(0, y, '#7d7060', 32, 1); for (let x = (y / 8) % 2 ? 0 : 8; x < 32; x += 16) px(x, y, '#7d7060', 1, 8); } for (let k = 0; k < 40; k++) px(r() * 32 | 0, r() * 32 | 0, r() < 0.5 ? '#bcae94' : '#948670'); }, 4);
const M = (t, o = {}) => new THREE.MeshLambertMaterial({ map: t, ...o });

const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), M(grass));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const plaza = new THREE.Mesh(new THREE.PlaneGeometry(10, 7), M(stone));
plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.01; plaza.receiveShadow = true; scene.add(plaza);

// casas
const wallT = ptex(16, 16, px => { px(0, 0, '#e6d8bc', 16, 16); px(0, 0, '#5b3a20', 16, 2); px(0, 14, '#5b3a20', 16, 2); px(0, 0, '#5b3a20', 2, 16); px(14, 0, '#5b3a20', 2, 16); for (let k = 0; k < 12; k++) px(2 + k, 2 + k, '#5b3a20'); for (let k = 0; k < 10; k++) px(r() * 16 | 0, r() * 16 | 0, '#d4c4a4'); });
const doorT = ptex(16, 16, px => { px(0, 0, '#e6d8bc', 16, 16); px(0, 0, '#5b3a20', 16, 2); px(5, 4, '#5b3a20', 6, 12); px(6, 5, '#7a4a26', 4, 11); px(8, 5, '#5e3818', 1, 11); px(9, 10, '#e0c060'); px(1, 5, '#5b3a20', 3, 4); px(12, 5, '#5b3a20', 3, 4); px(2, 6, '#3d5a8a', 1, 2); px(13, 6, '#3d5a8a', 1, 2); });
function roofT(col) { return ptex(16, 16, px => { for (let y = 0; y < 16; y++) px(0, y, y % 4 === 3 ? shade(col, 0.7) : col, 16, 1); for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 * 2; x < 16; x += 4) px(x, y + 1, shade(col, 0.85), 1, 2); }, 1); }
function shade(hex, f) { const n = parseInt(hex.slice(1), 16); return '#' + [16, 8, 0].map(s => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, '0')).join(''); }
function house(x, z, rot, roofCol, w = 3, d = 2.4) {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, 1.8, d), [M(wallT), M(wallT), M(wallT), M(wallT), M(doorT), M(wallT)]);
  walls.position.y = 0.9; walls.castShadow = walls.receiveShadow = true; g.add(walls);
  const rt = M(roofT(roofCol));
  const shape = new THREE.Shape(); shape.moveTo(-d / 2 - 0.25, 0); shape.lineTo(0, 1.3); shape.lineTo(d / 2 + 0.25, 0); shape.lineTo(-d / 2 - 0.25, 0);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: w + 0.4, bevelEnabled: false }), rt);
  roof.rotation.y = Math.PI / 2; roof.position.set(-w / 2 - 0.2, 1.8, 0); roof.castShadow = true; g.add(roof);
  g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
}
house(-6.5, -5.2, 0, '#c0392b'); house(0, -6.2, 0, '#2e86de', 3.6, 2.6); house(6.6, -5.2, 0, '#c0392b'); house(-8.5, 2.5, Math.PI / 2, '#8a5a30');
// árvores
const barkT = ptex(8, 8, px => { px(0, 0, '#5b3a20', 8, 8); for (let k = 0; k < 8; k++) px(r() * 8 | 0, r() * 8 | 0, '#3b2414', 1, 2); });
const leafT = ptex(16, 16, px => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = r(); px(x, y, v < 0.25 ? '#2f6b2a' : v < 0.5 ? '#47993f' : v < 0.55 ? '#74c65e' : '#3c8435'); } });
function tree(x, z, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.35 * s, 1.4 * s, 0.35 * s), M(barkT)); trunk.position.y = 0.7 * s; trunk.castShadow = true; g.add(trunk);
  for (const [dx, dy, dz, sz] of [[0, 1.8, 0, 1.4], [0.45, 1.5, 0.2, 0.9], [-0.4, 1.6, -0.2, 0.9], [0, 2.4, 0, 0.9]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(sz * s, sz * s, sz * s), M(leafT)); l.position.set(dx * s, dy * s, dz * s); l.castShadow = true; g.add(l); }
  g.position.set(x, 0, z); scene.add(g);
}
for (const [x, z, s] of [[-11, -2, 1.1], [10, 1, 1], [11, -3, 1.3], [-4, 8, 1], [7, 7, 1.2], [-12, 6, 1.4], [3, 10, 1.1], [13, 5, 0.9]]) tree(x, z, s);
// poço
const well = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.6, 10), M(stone)); well.position.set(3.6, 0.3, 1.8); well.castShadow = true; scene.add(well);

// ---------- personagens ----------
const it = (base, material, rarity = 0, name) => ({ base, material, rarity, name });
const CAST = [
  { name: 'Aldric Corvo', title: 'Camponês', race: 'human', skin: '#e0ac7e', hair: '#6b4426', hairStyle: 'short', beard: true, cloth: '#8a6a3a', pants: '#5a4a3a' },
  { name: 'Sancha do Vale', title: 'Soldada', race: 'human', female: true, skin: '#f1c9a5', hair: '#c0703a', hairStyle: 'long', cloth: '#7a4a2a', pants: '#4a3a2a', armor: it('cota', 'ferro'), helmet: { material: 'ferro' }, weapon: it('espada', 'ferro', 1), shield: it('escudo', 'ferro'), tabard: '#c0392b' },
  { name: 'Rei Edmund', title: 'Soberano', race: 'human', skin: '#c68a5a', hair: '#2a1a10', hairStyle: 'short', beard: true, cloth: '#7a1a1a', pants: '#3a2a2a', armor: it('placas', 'aco', 2), weapon: it('espada', 'ouro', 4, 'Aurora dos Reis'), shield: it('paves', 'aco', 2), tabard: '#c0392b', crown: true },
  { name: 'Lirael Folha-Clara', title: 'Guardiã élfica', race: 'elf', female: true, skin: '#f6e2cf', hair: '#e8eef4', hairStyle: 'long', cloth: '#2f6b4a', pants: '#2a4a3a', armor: it('placas', 'elfico', 3), helmet: { material: 'elfico', style: 'elf' }, weapon: it('espada', 'elfico', 3, 'Sussurro da Lua Pálida'), tabard: '#27ae60' },
  { name: 'Thalion', title: 'Batedor élfico', race: 'elf', skin: '#efd7c0', hair: '#f0d070', hairStyle: 'long', cloth: '#3f7d2e', pants: '#4a3a2a', armor: it('gibao', 'couro'), weapon: it('espada', 'bronze') },
  { name: 'Grok Mão-de-Ferro', title: 'Chefe de guerra orc', race: 'orc', skin: '#6d9a3a', hair: '#1a1a1a', hairStyle: 'none', cloth: '#4a3020', pants: '#3a2a1a', armor: it('placas', 'bronze', 1), helmet: { material: 'ferro', style: 'orc' }, weapon: it('machado', 'ferro', 2), tabard: '#8a5a30' },
  { name: 'Murka', title: 'Caçadora orc', race: 'orc', female: true, skin: '#7aa848', hair: '#2a1a10', hairStyle: 'long', cloth: '#5e3e28', pants: '#3a2a1a', armor: it('gibao', 'couro'), weapon: it('maca', 'ferro') },
  { name: 'Bandido', title: 'Foragido', race: 'human', skin: '#c68a5a', hair: '#2a1a10', hairStyle: 'short', cloth: '#3a3228', pants: '#2a2420', helmet: { material: 'ferro', hood: true }, weapon: it('machado', 'bronze') },
  { name: 'Zumbi', title: 'Morto-vivo', race: 'zombie', skin: '#7f998e', hair: '#4a4a3a', hairStyle: 'short', cloth: '#5a5a4a', pants: '#3a3a30' },
  { name: 'Sir Percival', title: 'Cavaleiro de mitril', race: 'human', skin: '#f6d7bd', hair: '#e0c060', hairStyle: 'short', cloth: '#2a3a6a', pants: '#2a2a3a', armor: it('placas', 'mitril', 2), helmet: { material: 'mitril' }, weapon: it('espada', 'mitril', 2, 'Lâmina Azul'), shield: it('escudo', 'mitril', 1), tabard: '#2e86de' },
];
const chars = [];
CAST.forEach((s, i) => {
  const c = makeCharacter(s);
  const row = i < 5 ? 0 : 1, col = i % 5;
  c.position.set(-3.6 + col * 1.8, 0, row === 0 ? -1.4 : 1.2);
  c.rotation.y = 0;
  c.userData.state = 'idle';
  scene.add(c); chars.push(c);
});
// duelo
const duelA = makeCharacter({ ...CAST[9], name: 'Sir Percival (duelo)' });
const duelB = makeCharacter({ ...CAST[5], name: 'Grok (duelo)' });
duelA.position.set(-2.2, 0, 4.6); duelA.rotation.y = Math.PI / 2; duelA.userData.state = 'fight';
duelB.position.set(-1.1, 0, 4.6); duelB.rotation.y = -Math.PI / 2; duelB.userData.state = 'fight'; duelB.userData.phase = duelA.userData.phase + 0.5;
scene.add(duelA, duelB); chars.push(duelA, duelB);
// aldeões andando em círculo
const walkers = [];
for (let k = 0; k < 4; k++) {
  const s = { ...CAST[[0, 4, 6, 1][k]], name: CAST[[0, 4, 6, 1][k]].name + ' (passeando)' };
  const c = makeCharacter(s); c.userData.state = 'walk'; c.userData.orbit = { r: 6.5 + k * 0.6, a: k * 1.6, sp: 0.18 + k * 0.03 };
  scene.add(c); walkers.push(c); chars.push(c);
}

// ---------- câmera (toque: arrastar gira, pinça aproxima) ----------
const portrait = () => innerWidth < innerHeight;
const cam = { yaw: 0.55, pitch: 0.6, dist: portrait() ? 17 : 13, tx: 0, tz: 0.6, auto: false };
function placeCam() {
  camera.position.set(cam.tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
  camera.lookAt(cam.tx, 0.9, cam.tz);
}
const pts = new Map(); let pinch = 0, moved = 0;
const cv = renderer.domElement;
cv.style.touchAction = 'none';
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
cv.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
  if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.dist = Math.max(3, Math.min(26, cam.dist * pinch / d)); pinch = d; return; }
  cam.yaw -= dx * 0.008; cam.pitch = Math.max(0.12, Math.min(1.35, cam.pitch + dy * 0.006));
});
cv.addEventListener('pointerup', e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; if (moved < 8) pick(e.clientX, e.clientY); });
cv.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(3, Math.min(26, cam.dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });

// ---------- seleção e ficha ----------
const ray = new THREE.Raycaster();
let selected = null, focusAnim = null;
const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 24), new THREE.MeshBasicMaterial({ color: '#ffe14a', side: THREE.DoubleSide }));
ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
function pick(x, y) {
  const rect = cv.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((x - rect.left) / rect.width * 2 - 1, -(y - rect.top) / rect.height * 2 + 1), camera);
  const hit = ray.intersectObjects(chars, true)[0];
  if (!hit) { select(null); return; }
  select(hit.object.userData.char);
}
const RACE_NAME = { human: 'Humano', elf: 'Elfo', orc: 'Orc', zombie: 'Morto-vivo' };
const BASE_NAME = { espada: 'Espada', machado: 'Machado', maca: 'Maça', escudo: 'Escudo', paves: 'Pavês', broquel: 'Broquel', gibao: 'Gibão', cota: 'Cota de Malha', placas: 'Armadura de Placas' };
function itemLine(slot, x) {
  if (!x) return '';
  const R = RARITY[x.rarity || 0], Mt = MATERIALS[x.material];
  const nm = x.name || `${BASE_NAME[x.base] || 'Elmo'} de ${Mt ? Mt.name : ''}`;
  return `<div class="it"><span class="sl">${slot}</span><b style="color:${R.color}">${nm}</b><small style="color:${R.color}">${R.name} • ${Mt ? Mt.name : ''}</small></div>`;
}
function select(c) {
  selected = c;
  const card = document.getElementById('card');
  if (!c) { card.classList.add('hidden'); ring.visible = false; return; }
  const s = c.userData.spec;
  card.innerHTML = `<div class="nm">${s.crown ? '♛ ' : ''}${s.name}</div><div class="sub">${s.title} • ${RACE_NAME[s.race]}${s.female ? ' • Mulher' : ''}</div>
    ${itemLine('Elmo', s.helmet ? { base: s.helmet.hood ? 'Capuz' : 'elmo', material: s.helmet.hood ? 'couro' : s.helmet.material, rarity: 0, name: s.helmet.hood ? 'Capuz de Foragido' : null } : null)}
    ${itemLine('Armadura', s.armor)}${itemLine('Arma', s.weapon)}${itemLine('Escudo', s.shield)}
    ${!s.armor && !s.weapon ? '<div class="sub" style="margin-top:6px">Sem equipamento</div>' : ''}`;
  card.classList.remove('hidden');
  focusAnim = { tx: c.position.x, tz: c.position.z - (portrait() ? 0.9 : 0), dist: portrait() ? 6.5 : 4.5, t: 0, sx: cam.tx, sz: cam.tz, sd: cam.dist };
}

// ---------- botões ----------
let pixel = 3;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pixel > 1 ? 1 / pixel : Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, true);
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  cv.style.imageRendering = pixel > 1 ? 'pixelated' : 'auto';
  camera.aspect = w / h; camera.updateProjectionMatrix();
  camera.fov = w < h ? 52 : 38; camera.updateProjectionMatrix();
  document.getElementById('card').style.bottom = (document.getElementById('bar').offsetHeight + 20) + 'px';
}
addEventListener('resize', resize);
document.getElementById('b-pixel').onclick = e => { pixel = pixel > 1 ? 1 : 3; e.target.textContent = pixel > 1 ? 'Modo: Pixelado' : 'Modo: Liso'; resize(); };
document.getElementById('b-rot').onclick = e => { cam.auto = !cam.auto; e.target.classList.toggle('on', cam.auto); };
document.getElementById('b-next').onclick = () => { const i = selected ? (CAST.findIndex(s => s.name === selected.userData.spec.name) + 1) % CAST.length : 0; select(chars[i]); };
document.getElementById('b-all').onclick = () => { select(null); focusAnim = { tx: 0, tz: 0.6, dist: portrait() ? 17 : 13, t: 0, sx: cam.tx, sz: cam.tz, sd: cam.dist }; };

resize();
const clock = new THREE.Clock();
function frame() {
  const t = clock.getElapsedTime(), dt = Math.min(0.05, clock.getDelta());
  for (const c of chars) animate(c, t, c.userData.state);
  for (const c of walkers) {
    const o = c.userData.orbit; o.a += o.sp * 0.016;
    c.position.set(Math.cos(o.a) * o.r, 0, Math.sin(o.a) * o.r * 0.75 + 0.5);
    c.rotation.y = -o.a + Math.PI; // olha na direção do movimento
  }
  if (cam.auto) cam.yaw += 0.003;
  if (focusAnim) {
    const f = focusAnim; f.t = Math.min(1, f.t + 0.04); const e = 1 - (1 - f.t) ** 3;
    cam.tx = f.sx + (f.tx - f.sx) * e; cam.tz = f.sz + (f.tz - f.sz) * e; cam.dist = f.sd + (f.dist - f.sd) * e;
    if (f.t >= 1) focusAnim = null;
  }
  if (selected) { ring.visible = true; ring.position.set(selected.position.x, 0.03, selected.position.z); }
  placeCam();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
window.__proto3d = { select, chars, cam };
