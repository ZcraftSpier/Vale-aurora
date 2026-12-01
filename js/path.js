// A* em grade com 8 direções e heap binário. Reutiliza buffers.
let W = 0, H = 0, g, came, closed, stamp = 1, heapI, heapF;

function ensure(world) {
  if (W === world.w && H === world.h) return;
  W = world.w; H = world.h;
  const n = W * H;
  g = new Float32Array(n); came = new Int32Array(n); closed = new Uint32Array(n);
  heapI = new Int32Array(Math.max(n * 3, 200000)); heapF = new Float32Array(heapI.length);
}
let openStamp;

export function findPath(world, start, goal, maxNodes = 8000, allowGoalBlocked = false) {
  ensure(world);
  if (start === goal) return [];
  if (!allowGoalBlocked && !world.passable(goal)) return null;
  if (world.region[start] >= 0 && world.region[goal] >= 0 && world.region[start] !== world.region[goal]) return null;
  if (!openStamp || openStamp.length !== W * H) openStamp = new Uint32Array(W * H);
  stamp++;
  if (stamp > 4e9) { stamp = 1; closed.fill(0); openStamp.fill(0); }
  const gx = goal % W, gy = (goal / W) | 0;
  let hs = 0;
  const push = (i, f) => {
    if (hs >= heapI.length) return;
    let k = hs++;
    while (k > 0) { const p = (k - 1) >> 1; if (heapF[p] <= f) break; heapI[k] = heapI[p]; heapF[k] = heapF[p]; k = p; }
    heapI[k] = i; heapF[k] = f;
  };
  const pop = () => {
    const top = heapI[0]; hs--;
    if (hs > 0) {
      const li = heapI[hs], lf = heapF[hs];
      let k = 0;
      while (true) {
        let c = 2 * k + 1; if (c >= hs) break;
        if (c + 1 < hs && heapF[c + 1] < heapF[c]) c++;
        if (heapF[c] >= lf) break;
        heapI[k] = heapI[c]; heapF[k] = heapF[c]; k = c;
      }
      heapI[k] = li; heapF[k] = lf;
    }
    return top;
  };
  const h = i => { const dx = Math.abs(i % W - gx), dy = Math.abs(((i / W) | 0) - gy); return (dx + dy + (1.414 - 2) * Math.min(dx, dy)) * 0.9; };
  g[start] = 0; came[start] = -1; openStamp[start] = stamp;
  push(start, h(start));
  let nodes = 0;
  const tiles = world.tiles;
  while (hs > 0) {
    const cur = pop();
    if (closed[cur] === stamp) continue;
    closed[cur] = stamp;
    if (cur === goal) {
      const path = [];
      let c = cur;
      while (c !== start) { path.push(c); c = came[c]; }
      path.reverse();
      return path;
    }
    if (++nodes > maxNodes) return null;
    const cx = cur % W, cy = (cur / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (closed[ni] === stamp) continue;
      const isGoal = ni === goal;
      if (!world.passable(ni) && !(isGoal && allowGoalBlocked)) continue;
      if (dx && dy) { // sem cortar cantos
        if (!world.passable(cy * W + nx) || !world.passable(ny * W + cx)) continue;
      }
      const step = (dx && dy ? 1.414 : 1) * (isGoal && allowGoalBlocked ? 1 : world.moveCost(ni));
      const ng = g[cur] + step;
      if (openStamp[ni] === stamp && ng >= g[ni]) continue;
      openStamp[ni] = stamp; g[ni] = ng; came[ni] = cur;
      push(ni, ng + h(ni));
    }
  }
  return null;
}
