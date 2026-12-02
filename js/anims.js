// Duração das animações dos personagens (ms por etapa). A simulação usa esses tempos
// para o ritmo de golpes e trabalho; o renderizador 3D converte cada uma numa pose.
export const ANIMS = {
  idle: { ms: [600] },
  walk: { ms: [135, 135, 135, 135, 135, 135] },
  run: { ms: [80, 55, 125, 80, 55, 125] },
  push: { ms: [300, 300] },
  pull: { ms: [400, 400] },
  jump: { ms: [300, 150, 100, 300] },
  draw: { ms: [120, 120, 200] },
  parry: { ms: [300] },
  cast: { ms: [260, 260] },
  evade: { ms: [300] },
  hit: { ms: [250] },
  dead: { ms: [150, 150, 1e9], hold: true },
  sleep: { ms: [1e9] },
  cidle: { ms: [200, 200, 200, 200] },
  cmove: { ms: [140, 140, 200, 240] },
  slash: { ms: [160, 65, 65, 200] },
  slash2: { ms: [160, 65, 65, 200] },
  thrust: { ms: [160, 65, 65, 200] },
  bash: { ms: [160, 65, 65, 200] },
  chop: { ms: [260, 80, 80, 280] },
};
export function animDuration(name) { return (ANIMS[name] || ANIMS.idle).ms.reduce((a, b) => a + b, 0); }
