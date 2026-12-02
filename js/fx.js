// Partículas, balões de fala e efeitos visuais; sons sintetizados (WebAudio).
import { rng } from './util.js';

function shadeHex(hex, f) { const n = parseInt(hex.slice(1), 16); return '#' + [16, 8, 0].map(sh => Math.round(((n >> sh) & 255) * f).toString(16).padStart(2, '0')).join(''); }

export class FX {
  constructor() { this.p = []; this.bolts = []; this.booms = []; }
  add(o) { if (this.p.length < 1500) this.p.push(o); }
  blood(x, y, color = '#a01818') {
    for (let k = 0; k < 5; k++) this.add({ x, y, vx: rng.range(-1, 1), vy: rng.range(-1.6, -0.2), g: 0.12, life: 18, max: 18, c: color, s: 1.5 });
  }
  spark(x, y) { for (let k = 0; k < 6; k++) this.add({ x, y, vx: rng.range(-1.5, 1.5), vy: rng.range(-1.5, 0.5), g: 0.05, life: 10, max: 10, c: rng.chance(0.5) ? '#fff6b0' : '#ffd23f', s: 1 }); }
  chips(x, y, c) { for (let k = 0; k < 2; k++) this.add({ x, y, vx: rng.range(-1, 1), vy: rng.range(-1.5, -0.5), g: 0.12, life: 14, max: 14, c, s: 1.5 }); }
  smoke(x, y, big = false) { this.add({ x: x + rng.range(-3, 3), y, vx: rng.range(-0.15, 0.25), vy: -rng.range(0.2, 0.5), g: 0, life: 60, max: 60, c: big ? '#3a3a3a' : '#9a9a9a', s: big ? 4 : 2.5, smoke: true }); }
  ember(x, y) { this.add({ x, y, vx: rng.range(-0.3, 0.3), vy: -rng.range(0.4, 1), g: 0, life: 30, max: 30, c: '#ffb02e', s: 1, glow: true }); }
  bubble(u, text) { if (this.p.filter(p => p.u === u).length) return; this.add({ u, text, life: 50, max: 50 }); }
  floatText(x, y, text, c = '#fff') { this.add({ x, y, vx: 0, vy: -0.4, g: 0, life: 50, max: 50, text, c }); }
  breath(x1, y1, x2, y2) { for (let k = 0; k < 12; k++) { const t = k / 12; this.add({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, vx: rng.range(-0.4, 0.4), vy: rng.range(-0.4, 0.4), g: 0, life: 20 + k, max: 30, c: rng.pick(['#ffe680', '#ffb02e', '#f07a1e']), s: 3, glow: true }); } }
  lightning(x, y) {
    const pts = [[x + rng.range(-30, 30), y - 400]];
    for (let k = 1; k <= 10; k++) pts.push([x + rng.range(-14, 14) * (1 - k / 10), y - 400 + k * 40]);
    pts[pts.length - 1] = [x, y];
    this.bolts.push({ pts, life: 10 });
  }
  boom(x, y, r) { this.booms.push({ x, y, r, life: 30, max: 30 }); for (let k = 0; k < 40; k++) { const a = rng.next() * 6.28, s = rng.range(0.5, 3); this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, g: 0.05, life: 40, max: 40, c: rng.pick(['#ffe680', '#ffb02e', '#e8541c', '#5a4a40']), s: rng.range(1.5, 3.5), glow: true }); } }
  arrow(x1, y1, x2, y2) { this.add({ x: x1, y: y1, vx: (x2 - x1) / 4, vy: (y2 - y1) / 4, g: 0, life: 4, max: 4, c: '#e8d8b0', s: 2, arrow: true }); }
  levelUp(u) { this.floatText(u.x, u.y - 40, 'NÍVEL ' + u.level + '!', '#ffe14a'); for (let k = 0; k < 14; k++) this.add({ x: u.x + rng.range(-10, 10), y: u.y - rng.range(0, 34), vx: rng.range(-0.3, 0.3), vy: -rng.range(0.4, 1.1), g: 0, life: 45, max: 45, c: rng.pick(['#ffe14a', '#fff6c0', '#ffb233']), s: 2, glow: true }); }
  // ---------- combate ----------
  slash(x, y, ang, crit, anim) { this.add({ arc: true, x, y, ang, crit, thrust: anim === 'thrust', life: crit ? 11 : 8, max: crit ? 11 : 8 }); }
  impact(x, y, nx, ny, crit, blood) {
    this.add({ ring: true, x, y, r: crit ? 16 : 10, c: crit ? '#ffe680' : '#ffffff', life: crit ? 12 : 8, max: crit ? 12 : 8 });
    for (let k = 0; k < (crit ? 14 : 8); k++) { const a = Math.atan2(ny, nx) + rng.range(-0.7, 0.7), sp = rng.range(1.5, crit ? 4.5 : 3); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, g: 0.18, life: rng.int(14, 24), max: 24, c: rng.chance(0.75) ? blood : shadeHex(blood, 0.6), s: rng.range(1.5, 3), blood: true }); }
    for (let k = 0; k < (crit ? 8 : 4); k++) this.add({ x, y, vx: rng.range(-2.5, 2.5), vy: rng.range(-2.5, 1), g: 0.06, life: 9, max: 9, c: rng.chance(0.5) ? '#fff6b0' : '#ffffff', s: 1.6, glow: true });
  }
  clang(x, y) {
    this.add({ ring: true, x, y, r: 12, c: '#bfe0ff', life: 9, max: 9 });
    for (let k = 0; k < 14; k++) { const a = rng.next() * 6.28, sp = rng.range(1.5, 4); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8, g: 0.1, life: rng.int(8, 16), max: 16, c: rng.pick(['#fff6b0', '#ffd23f', '#ffffff']), s: 1.5, glow: true }); }
  }
  dust(x, y, n = 6) { for (let k = 0; k < n; k++) this.add({ x: x + rng.range(-8, 8), y: y - 2, vx: rng.range(-0.8, 0.8), vy: -rng.range(0.1, 0.5), g: 0, life: 28, max: 28, c: '#c8b898', s: 3, smoke: true }); }
  dmgNum(x, y, dmg, crit) { this.add({ num: true, x: x + rng.range(-6, 6), y, vx: rng.range(-0.3, 0.3), vy: -1.6, g: 0.06, life: 46, max: 46, text: String(Math.max(1, Math.round(dmg))), crit }); }
  dmgText(x, y, text, c) { this.add({ num: true, x, y, vx: 0, vy: -1.1, g: 0.04, life: 40, max: 40, text, label: true, c }); }
  chosenBurst(u) {
    this.booms.push({ x: u.x, y: u.y - 14, r: 1.6, life: 26, max: 26, holy: true });
    for (let k = 0; k < 40; k++) { const a = rng.next() * 6.28, s = rng.range(0.6, 2.6); this.add({ x: u.x, y: u.y - 16, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.8, g: 0.02, life: 50, max: 50, c: rng.pick(['#ffe14a', '#fff6c0', '#ffffff', '#ffb233']), s: rng.range(1.5, 3), glow: true }); }
    for (let k = 0; k < 12; k++) this.add({ x: u.x + rng.range(-3, 3), y: u.y - rng.range(0, 60), vx: 0, vy: -rng.range(1.5, 3), g: 0, life: 40, max: 40, c: '#fffbe0', s: 2, glow: true });
  }
  heal(x, y) { for (let k = 0; k < 8; k++) this.add({ x: x + rng.range(-8, 8), y: y - rng.range(0, 20), vx: 0, vy: -0.5, g: 0, life: 40, max: 40, c: rng.pick(['#fff6b0', '#9ef7a8', '#ffffff']), s: 1.5, glow: true }); }
  update() {
    for (const p of this.p) {
      p.life--;
      if (p.u) continue;
      if (p.proj) { // projétil mágico: voa até o alvo e dispara o efeito
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
        if (d <= p.sp) { p.life = 0; p.hit && p.hit(); continue; }
        p.x += dx / d * p.sp; p.y += dy / d * p.sp;
        if (p.life % 2 === 0) this.add({ x: p.x, y: p.y, vx: rng.range(-0.3, 0.3), vy: rng.range(-0.3, 0.3), g: 0, life: 14, max: 14, c: p.c, s: p.s * 0.6, glow: true });
        continue;
      }
      p.x += p.vx || 0; p.y += p.vy || 0; p.vy = (p.vy || 0) + (p.g || 0); if (p.num) p.vx *= 0.92;
      if (p.smoke) { p.s += 0.04; }
    }
    this.p = this.p.filter(p => p.life > 0 && (!p.u || !p.u.dead));
    for (const b of this.bolts) b.life--;
    this.bolts = this.bolts.filter(b => b.life > 0);
    for (const b of this.booms) b.life--;
    this.booms = this.booms.filter(b => b.life > 0);
  }
}

// ---------------- Áudio ----------------
export class Sfx {
  constructor() { this.ctx = null; this.enabled = true; this.last = {}; this.vol = 0.35; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination); } catch (e) { this.enabled = false; }
  }
  noise(dur, freq, q = 1, gain = 0.4, type = 'bandpass') {
    const c = this.ctx, n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
  }
  tone(freq, dur, type = 'square', gain = 0.1, slide = 0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(this.master); o.start(); o.stop(c.currentTime + dur);
  }
  play(name, volume = 1) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    if (now - (this.last[name] || 0) < (name === 'chop' || name === 'hammer' ? 140 : 60)) return;
    this.last[name] = now;
    const v = volume;
    switch (name) {
      case 'chop': this.noise(0.08, 900, 2, 0.25 * v); break;
      case 'hammer': this.tone(520, 0.06, 'square', 0.04 * v); this.noise(0.05, 2400, 3, 0.12 * v); break;
      case 'clash': this.tone(1800 + Math.random() * 400, 0.12, 'triangle', 0.05 * v); this.noise(0.06, 4000, 4, 0.15 * v); break;
      case 'hit': this.noise(0.1, 300, 1, 0.3 * v); break;
      case 'thunder': this.noise(1.4, 120, 0.7, 0.9 * v, 'lowpass'); break;
      case 'boom': this.noise(1.0, 90, 0.6, 1.0 * v, 'lowpass'); this.tone(80, 0.6, 'sawtooth', 0.15 * v, -50); break;
      case 'fire': this.noise(0.3, 600, 0.5, 0.08 * v); break;
      case 'magic': this.tone(660, 0.25, 'sine', 0.08 * v, 400); this.tone(990, 0.3, 'sine', 0.05 * v, 300); break;
      case 'spawn': this.tone(440, 0.12, 'triangle', 0.08 * v, 220); break;
      case 'whoosh': this.noise(0.18, 1400, 0.7, 0.14 * v, 'bandpass'); break;
      case 'crit': this.noise(0.12, 500, 1, 0.45 * v); this.tone(160, 0.25, 'square', 0.08 * v, -90); this.tone(2200, 0.15, 'triangle', 0.05 * v); break;
      case 'thud': this.noise(0.45, 140, 0.8, 0.7 * v, 'lowpass'); this.tone(70, 0.4, 'sine', 0.2 * v, -30); break;
      case 'click': this.tone(900, 0.04, 'square', 0.03 * v); break;
      case 'horn': this.tone(196, 0.7, 'sawtooth', 0.06 * v, 20); this.tone(294, 0.7, 'sawtooth', 0.04 * v, 10); break;
      case 'bell': this.tone(880, 1.0, 'sine', 0.08 * v); this.tone(1320, 0.8, 'sine', 0.03 * v); break;
      case 'roar': this.noise(0.9, 220, 0.8, 0.6 * v); this.tone(110, 0.8, 'sawtooth', 0.08 * v, -40); break;
    }
  }
}
