// A random world from a seed: the four villages and their people stay where the story
// needs them, and everything between (regions, lakes, roads, beasts, riches) is rolled.
// The same seed always makes the same world, so a save only has to remember the seed.
(function (root) {
'use strict';
const VILLAGES = [[56, 38, 'Gravemere'], [20, 15, 'Gallows End'], [52, 104, 'Rotcap'], [136, 33, 'Hollow Glade']];
const TREES = [['tree_single_A', 2.2], ['tree_single_B', 2.4], ['trees_A_medium', 1.8], ['trees_B_medium', 1.6]];

// name, ground, size, what lives there, scenery [how many, models]; "near" keeps beginner places by the first village
const REGIONS = [
  { name: 'Fungal Orchard', r: [8, 7], near: [13, 30], get: [['captree', 14], ['irontree', 5]] },
  { name: 'Old Diggings', ground: 'stone', r: [7, 6], near: [13, 32], get: [['rustrock', 6], ['moonrock', 4]] },
  { name: 'Drowning Pool', ground: 'water', r: [6, 5], near: [13, 32], shore: [['ripple', 4], ['eelpool', 3]] },
  { name: 'Grave Mud', r: [8, 7], near: [13, 34], get: [['mudling', 6], ['hare', 5]] },
  { name: 'Sunken Bog', ground: 'bog', r: [8, 7], near: [18, 42], get: [['wisp', 3], ['gulper', 1]] },
  { name: 'Emberfell', far: 110, ground: 'ash', r: [27, 21], get: [['imp', 12], ['golem', 8], ['emberrock', 8], ['drake', 1]], pools: ['lava', 6],
    deco: [90, [['rock_single_B', 1.3], ['rock_single_C', 1.5], ['tree_dead_large', 3], ['mountain_B', 3]]], road: true },
  { name: 'Desert', far: 95, ground: 'sand', r: [25, 20], get: [['scorpion', 16], ['mummy', 9], ['sunrock', 8], ['tyrant', 1]], pools: ['water', 1],
    deco: [70, [['rock_single_B', 1], ['rock_single_C', 1.2], ['skull', .5], ['ribcage', .9], ['tree_dead_medium', 2], ['pillar', 2.4]]], road: true },
  { name: 'Frostpeak', far: 70, ground: 'snow', r: [20, 17], get: [['starrock', 7], ['frostwisp', 6], ['pine', 12]],
    deco: [60, [['tree_pine_yellow_large', 2.8], ['rock_single_B', 1], ['rock_single_C', 1.3], ['mountain_C', 3]]], road: true },
  { name: 'Barrows', far: 65, ground: 'dirt', r: [21, 14], get: [['skel', 9], ['skelmage', 3], ['boneking', 1]],
    deco: [90, [['gravestone', 1], ['grave_A', .7], ['grave_B', .7], ['gravemarker_A', .9], ['tree_dead_large', 3], ['pumpkin_orange', .6], ['ribcage', .7], ['crypt', 3]]], road: true },
  { name: 'Mirefen', far: 55, ground: 'bog', r: [22, 15], get: [['slime', 12], ['spider', 8], ['bat', 10]], shore: [['pikepool', 3]], pools: ['water', 4],
    deco: [60, [['tree_dead_large', 3], ['tree_dead_medium', 2.4], ['rock_single_B', .8]]], road: true },
  { name: "Hangman's Wood", far: 80, r: [20, 15], get: [['elder', 14], ['darkelf', 10], ['spider', 6], ['treant', 1]],
    deco: [130, [['tree_single_B', 3.2], ['tree_single_A', 3.6], ['tree_pine_yellow_large', 3.4]]], road: true },
  { name: 'Flayer Camp', ground: 'dirt', r: [11, 8], get: [['bandit', 7], ['chief', 1]],
    deco: [7, [['tent', 1.8], ['tent', 1.8], ['crate_A_big', .8], ['barrel', .9], ['flag_red', 2.2], ['weaponrack', 1.1]]], road: true },
  { name: 'Howling Wood', r: [13, 11], get: [['wolf', 12]], deco: [80, TREES] },
  { name: 'Gore Downs', r: [13, 10], get: [['boar', 14]], deco: [30, [['hills_A_trees', 2.2], ...TREES]] },
  { name: 'Far Howling Wood', far: 60, r: [15, 12], get: [['wolf', 14], ['boar', 6]], deco: [110, TREES] },
  { name: "Deep Hangman's Wood", far: 110, r: [21, 16], get: [['elder', 14], ['darkelf', 12], ['irontree', 8]], deco: [150, [['tree_single_B', 3.2], ['tree_single_A', 3.6]]], road: true },
  { name: 'Glass Dunes', far: 120, ground: 'sand', r: [22, 18], get: [['scorpion', 14], ['mummy', 8], ['sunrock', 9]], deco: [60, [['rock_single_B', 1], ['skull', .5], ['ribcage', .9]]], road: true },
  { name: 'Cinder Reach', far: 130, ground: 'ash', r: [22, 18], get: [['imp', 12], ['golem', 8], ['emberrock', 8]], pools: ['lava', 5], deco: [70, [['rock_single_C', 1.5], ['tree_dead_large', 3]]] },
  { name: 'Northwatch', far: 105, ground: 'snow', r: [20, 15], get: [['frostwisp', 8], ['starrock', 7], ['wolf', 6]], deco: [60, [['tree_pine_yellow_large', 2.8], ['rock_single_C', 1.3]]], road: true },
  { name: 'Old Battlefield', far: 80, ground: 'dirt', r: [18, 13], get: [['skel', 10], ['skelmage', 4]], deco: [60, [['gravestone', 1], ['ribcage', .7], ['tree_dead_large', 3]]] },
  { name: 'Ashen Fields', r: [16, 12], get: [['captree', 12], ['rustrock', 6], ['moonrock', 5], ['hare', 8], ['mudling', 8]] },
  { name: 'Black Mirror', ground: 'water', r: [10, 8], shore: [['pikepool', 3], ['eelpool', 2], ['ripple', 2]] },
];

function numbers(seed) {   // a small seeded random number maker
  let a = 2166136261;
  for (const c of String(seed)) a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// remembers what stands where, so "is anything close?" stays quick on a huge map
function nearby() {
  const cells = new Map();
  return {
    add(x, y) { const k = (x >> 3) + 4096 * (y >> 3); (cells.get(k) || cells.set(k, []).get(k)).push([x, y]); },
    any(x, y, gap) {
      for (let j = (y - gap) >> 3; j <= (y + gap) >> 3; j++) for (let i = (x - gap) >> 3; i <= (x + gap) >> 3; i++)
        for (const [a, b] of cells.get(i + 4096 * j) || []) if (Math.abs(a - x) < gap && Math.abs(b - y) < gap) return true;
      return false;
    },
  };
}
const BOSSES = ['gulper', 'chief', 'boneking', 'treant', 'tyrant', 'drake'];
// more of the same kinds of land, without their bosses, for the outer reaches
const again = (prefix, list) => list.map(r => ({ ...r, near: undefined, name: `${prefix} ${r.name.replace(/^(Far|Deep) /, '')}`, get: r.get && r.get.filter(([k]) => !BOSSES.includes(k)), far: r.far && r.far + 60 }));

// Spread regions over the land, paint them, road to them and fill them. `keep` is a
// corner of the map that is already made and must not be touched.
function wilds({ map, list, add, deco }, tk, rnd, regions, anchors, keep, lakes, woods) {
  const { W, H, footprint, safe, NODES } = tk;
  const kept = (x, y) => !!keep && x < keep[0] && y < keep[1];
  const inside = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1 && !kept(x, y);
  const pick = from => from[rnd() * from.length | 0];

  const placed = [];
  for (const region of [...regions].sort((a, b) => !!b.near - !!a.near || b.r[0] - a.r[0])) {
    const rx = region.r[0] * (0.85 + rnd() * 0.3), ry = region.r[1] * (0.85 + rnd() * 0.3);
    let best = null, worst = Infinity;
    for (let k = 0; k < 500 && worst > 0; k++) {
      let x, y;
      if (region.near) { const a = rnd() * 6.283, d = region.near[0] + rnd() * (region.near[1] - region.near[0]); x = 56 + Math.cos(a) * d * 1.2; y = 38 + Math.sin(a) * d; }
      else { x = 6 + rnd() * (W - 12); y = 6 + rnd() * (H - 12); }
      if (x < rx * 0.6 || y < ry * 0.6 || x > W - rx * 0.6 || y > H - ry * 0.6) continue;
      if (keep && x - rx < keep[0] && y - ry < keep[1]) continue;
      let crowd = 0;
      for (const [vx, vy] of VILLAGES) crowd += Math.max(0, 1 - Math.hypot((x - vx) / (rx + 11), (y - vy) / (ry + 9))) * 8;
      if (region.far) crowd += Math.max(0, 1 - Math.hypot(x - 56, y - 38) / region.far) * 12;   // deadly lands lie far from where you start
      for (const p of placed) crowd += Math.max(0, 1 - Math.hypot((x - p.x) / ((rx + p.rx) * 0.9), (y - p.y) / ((ry + p.ry) * 0.9)));
      if (crowd < worst) { worst = crowd; best = { x: Math.round(x), y: Math.round(y) }; }
    }
    if (best) placed.push({ ...region, ...best, rx, ry });
  }

  // paint the ground, with ragged edges
  const paint = (cx, cy, rx, ry, ground) => {
    const p1 = rnd() * 6, p2 = rnd() * 6;
    for (let y = Math.floor(cy - ry * 1.3); y <= cy + ry * 1.3; y++) for (let x = Math.floor(cx - rx * 1.3); x <= cx + rx * 1.3; x++) {
      if (!inside(x, y) || safe(x, y)) continue;
      const a = Math.atan2(y - cy, x - cx), edge = 1 + 0.14 * Math.sin(a * 3 + p1) + 0.09 * Math.sin(a * 7 + p2);
      if (Math.hypot((x - cx) / rx, (y - cy) / ry) <= edge) map[y][x] = ground;
    }
  };
  for (const p of [...placed].sort((a, b) => (a.ground === 'water') - (b.ground === 'water'))) if (p.ground) paint(p.x, p.y, p.rx, p.ry, p.ground);
  for (let i = 0; i < lakes; i++) paint(10 + rnd() * (W - 20), 10 + rnd() * (H - 20), 3 + rnd() * 5, 3 + rnd() * 4, 'water');
  for (const p of placed) if (p.pools) for (let i = 0; i < p.pools[1]; i++) paint(p.x + (rnd() - 0.5) * p.rx * 1.3, p.y + (rnd() - 0.5) * p.ry * 1.3, 2 + rnd() * 3, 2 + rnd() * 2, p.pools[0]);

  // roads out to the far places, from the nearest village or road end
  const lay = (x, y) => { for (const [i, j] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) if (inside(i, j)) map[j][i] = 'path'; };
  const road = (x1, y1, x2, y2) => {
    let x = x1, y = y1; lay(x, y);
    while (x !== x2 || y !== y2) {
      if (x !== x2 && (y === y2 || rnd() < Math.abs(x2 - x) / (Math.abs(x2 - x) + Math.abs(y2 - y)))) x += Math.sign(x2 - x); else y += Math.sign(y2 - y);
      lay(x, y);
    }
  };
  const ends = anchors.map(a => [...a]);
  for (const p of placed.filter(p => p.road).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))) {
    const [vx, vy] = ends.reduce((best, e) => Math.hypot(e[0] - p.x, e[1] - p.y) < Math.hypot(best[0] - p.x, best[1] - p.y) ? e : best);
    road(vx, vy, p.x, p.y); ends.push([p.x, p.y]);
  }

  // what lives and grows in each region
  const things = nearby(), wanted = nearby(), taken = new Set();
  const note = o => { things.add(o.x, o.y); if (o.kind !== 'deco') wanted.add(o.x, o.y); for (const [x, y] of footprint(o)) taken.add(y * W + x); };
  for (const o of list) note(o);
  const open = (x, y) => inside(x, y) && !['water', 'wall', 'lava', 'path'].includes(map[y][x]) && !safe(x, y);
  const shore = (x, y) => inside(x, y) && map[y][x] === 'water' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !['water', 'wall', 'lava'].includes(map[y + b][x + a]));
  const put = (p, kind, n, fits, gap) => {
    for (let k = 0; n > 0 && k < 4000; k++) {
      const reach = 1 + k / 1500;   // look further out if the region turns out to be crowded
      const x = Math.round(p.x + (rnd() * 2 - 1) * p.rx * reach), y = Math.round(p.y + (rnd() * 2 - 1) * p.ry * reach);
      if (x < 4 || y < 4 || x > W - 5 || y > H - 5 || !fits(x, y) || things.any(x, y, k > 3000 ? 1 : gap)) continue;
      note(add(kind, x, y)); n--;
    }
  };
  for (const p of placed) {
    for (const [kind, n] of p.shore || []) put(p, kind, n, shore, 3);
    for (const [kind, n] of p.get || []) put(p, kind, n, open, kind in NODES ? 2 : 3);
  }

  // scenery, leaving roads clear and room to walk round anything you might want to reach
  const scatter = (n, spot, models) => {
    for (let k = 0; n > 0 && k < n * 25; k++) {
      const [x, y] = spot(), [m, size] = pick(models);
      const o = { kind: 'deco', x, y, m, size: size * (0.8 + rnd() * 0.4), turn: rnd() * 4 | 0 };
      if (!inside(x, y)) continue;
      const feet = footprint(o);
      if (feet.some(([i, j]) => !open(i, j) || map[j][i] !== map[y][x] || taken.has(j * W + i) || wanted.any(i, j, 3) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => map[j + b] && map[j + b][i + a] === 'path'))) continue;
      note(deco(o.m, x, y, o.size, o.turn)); n--;
    }
  };
  for (const p of placed) if (p.deco) scatter(p.deco[0], () => [Math.round(p.x + (rnd() * 2 - 1) * p.rx), Math.round(p.y + (rnd() * 2 - 1) * p.ry)], p.deco[1]);
  for (let i = 0; i < woods; i++) {
    const cx = 1 + (rnd() * (W - 2) | 0), cy = 1 + (rnd() * (H - 2) | 0);
    if (inside(cx, cy) && map[cy][cx] === 'grass') scatter(14, () => [cx + (rnd() * 13 - 6 | 0), cy + (rnd() * 11 - 5 | 0)], TREES);
  }
  return placed.map(p => [p.x, p.y, p.name]);
}

// tk: what core.js lends us — sizes, footprint(), safe(), the village layout and an object maker
function generate(seed, tk) {
  const { W, H } = tk, rnd = numbers(seed);
  const map = Array.from({ length: H }, () => Array(W).fill('grass'));
  const inside = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;
  const world = { map, ...tk.maker() };
  tk.villages(world.add, world.deco);
  for (const [x, y, w, h] of tk.squares) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) map[j][i] = 'path';
  for (const [vx, vy] of VILLAGES.slice(1)) {   // village to village
    let x = 56, y = 38;
    while (x !== vx || y !== vy) {
      if (x !== vx && (y === vy || rnd() < 0.55)) x += Math.sign(vx - x); else y += Math.sign(vy - y);
      for (const [i, j] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) if (inside(i, j)) map[j][i] = 'path';
    }
  }
  const wild = REGIONS.filter(r => !r.near);
  const places = wilds(world, tk, rnd, [...REGIONS, ...again('Outer', wild), ...again('Lost', wild)], VILLAGES, null, 54, 760);
  connect(map, world.list, tk);
  world.list.forEach((o, i) => o.id = i);
  return { map, obj: world.list, places: [...VILLAGES, ...places] };
}

// the outer lands of the hand-made world: the same every time
function extend(world, tk, keep, anchors) {
  const wild = REGIONS.filter(r => !r.near);
  return wilds(world, tk, numbers('the outer lands'), [...again('Outer', wild), ...again('Lost', wild)], anchors, keep, 34, 520);
}

// nothing may be walled off: cut a way through to anything that cannot be walked to
function connect(map, list, tk) {
  const { W, H, footprint, start, stands } = tk;
  for (let pass = 0; pass < 6; pass++) {
    const blocked = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (['water', 'wall', 'lava'].includes(map[y][x])) blocked[y * W + x] = 1;
    for (const o of list) if (o.kind === 'deco' || stands(o)) for (const [x, y] of footprint(o)) blocked[y * W + x] = 1;
    const seen = new Uint8Array(W * H), q = [start[1] * W + start[0]];
    seen[q[0]] = 1;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], x = c % W, y = c / W | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (y + b) * W + x + a; if (x + a >= 0 && y + b >= 0 && x + a < W && y + b < H && !seen[n] && !blocked[n]) { seen[n] = 1; q.push(n); } }
    }
    const reached = o => [-1, 0, 1].some(a => [-1, 0, 1].some(b => (a || b) && seen[(o.y + b) * W + o.x + a]));
    const lost = list.filter(o => o.kind !== 'deco' && !reached(o));
    if (!lost.length) return;
    if (pass === 5) {   // a last few that no path reaches (a fishing spot far out on a lake) are dropped
      const drop = new Set(lost); let n = 0;
      for (const o of list) if (!drop.has(o)) list[n++] = o;
      list.length = n; return;
    }
    const at = new Map(), gone = new Set();
    for (const o of list) if (o.kind === 'deco') for (const [a, b] of footprint(o)) (at.get(b * W + a) || at.set(b * W + a, []).get(b * W + a)).push(o);
    for (const o of lost) {
      let x = o.x, y = o.y;
      for (let k = 0; k < 400 && !seen[y * W + x]; k++) {
        if (x !== start[0]) x += Math.sign(start[0] - x); else y += Math.sign(start[1] - y);
        if (['water', 'wall', 'lava'].includes(map[y][x])) map[y][x] = 'path';
        for (const d of at.get(y * W + x) || []) gone.add(d);
      }
    }
    if (gone.size) { let n = 0; for (const o of list) if (!gone.has(o)) list[n++] = o; list.length = n; }
  }
}

// ---------- lands beyond the edge, realms through portals, and the floors underground ----------
// What each realm is made of: the ground, its regions (by name), and how much tougher it is.
const REALMS = {
  frost: { name: 'The Frozen Dead', ground: 'snow', from: ['Frostpeak', 'Northwatch', 'Howling Wood'], mult: 1.5, deco: [['tree_pine_yellow_large', 2.8], ['rock_single_C', 1.3], ['mountain_C', 3]] },
  ember: { name: 'The Burning Pit', ground: 'ash', from: ['Emberfell', 'Cinder Reach'], mult: 1.7, deco: [['rock_single_C', 1.5], ['tree_dead_large', 3], ['mountain_B', 3]] },
  gloom: { name: 'The Weeping Dark', ground: 'dirt', from: ['Barrows', 'Old Battlefield', 'Mirefen'], mult: 1.9, deco: [['gravestone', 1], ['tree_dead_large', 3], ['crypt', 3], ['pumpkin_orange', .7]] },
  fungal: { name: 'The Rot Below', ground: 'bog', from: ['Fungal Orchard', 'Sunken Bog', "Deep Hangman's Wood", 'Ashen Fields'], mult: 1.3, deco: [['shroomhouse', 3], ['shroomhouse', 2], ['tree_dead_medium', 2]] },
};
const bare = r => ({ ...r, near: undefined, far: undefined, road: true });

// a new land beyond the edge: a camp in the middle, roads out to all four sides
function wild(seed, tk) {
  const { W, H } = tk, rnd = numbers(seed);
  const map = Array.from({ length: H }, () => Array(W).fill('grass'));
  const world = { map, ...tk.maker() };
  const cx = W / 2 | 0, cy = H / 2 | 0, lay = (x, y) => { for (const [i, j] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) if (i >= 0 && j >= 0 && i < W && j < H) map[j][i] = 'path'; };
  for (let y = cy - 8; y <= cy + 8; y++) for (let x = cx - 12; x <= cx + 12; x++) map[y][x] = 'path';
  for (const [kind, x, y] of [['hearth', -6, 3], ['chest', 6, -4], ['anvil', 7, 4], ['trader', -7, -4], ['board', 0, -6]]) world.add(kind, cx + x, cy + y);
  world.add('portal', cx, cy + 6, { to: { type: 'home' }, name: 'Waystone home' });
  for (const [m, x, y, size] of [['tent', -10, 1, 2], ['tent', 10, -1, 2], ['flag_blue', 2, -7, 2.2], ['crate_A_big', 9, 6, .8], ['barrel', -9, 6, .9]]) world.deco(m, cx + x, cy + y, size, 0);
  const pool = REGIONS.filter(r => !r.near), chosen = [], count = {};
  for (let i = 0; i < 22; i++) {
    const r = pool[rnd() * pool.length | 0];
    count[r.name] = (count[r.name] || 0) + 1;
    chosen.push(bare({ ...r, name: count[r.name] > 1 ? `${r.name} ${count[r.name]}` : r.name, get: r.get && r.get.filter(([k]) => count[r.name] === 1 || !BOSSES.includes(k)) }));
  }
  const places = wilds(world, tk, rnd, chosen, [[cx, cy]], null, 26, 700);
  for (const [x, y] of [[0, cy], [W - 2, cy], [cx, 0], [cx, H - 2]]) {   // the crossings stay open
    let i = cx, j = cy;
    while (i !== x || j !== y) { if (i !== x) i += Math.sign(x - i); else j += Math.sign(y - j); lay(i, j); }
  }
  clearRoads(world.list, map, tk);
  connect(map, world.list, { ...tk, start: [cx, cy + 4] });
  return { map, obj: world.list, places: [[cx, cy, 'Camp'], ...places], start: [cx, cy + 4] };
}
function clearRoads(list, map, { footprint }) {
  let n = 0;
  for (const o of list) if (o.kind !== 'deco' || !footprint(o).some(([x, y]) => map[y][x] === 'path')) list[n++] = o;
  list.length = n;
}

// a realm: its own small world of one theme, with nothing but dark beyond it
function realm(seed, tk, theme) {
  const { W, H } = tk, t = REALMS[theme], rnd = numbers(seed), w = 230, h = 170;
  const map = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => x < w && y < h ? t.ground : 'void'));
  const world = { map, ...tk.maker() };
  const sx = 24, sy = h / 2 | 0;
  for (let y = sy - 6; y <= sy + 6; y++) for (let x = sx - 8; x <= sx + 8; x++) map[y][x] = 'path';
  world.add('portal', sx - 4, sy, { to: { type: 'home' }, name: 'Waystone home' });
  world.add('hearth', sx + 3, sy + 4); world.add('chest', sx + 3, sy - 4);
  const pool = REGIONS.filter(r => t.from.includes(r.name)), chosen = [];
  for (let i = 0; i < 9; i++) { const r = pool[i % pool.length]; chosen.push(bare({ ...r, r: [r.r[0] * 0.85, r.r[1] * 0.85], name: i < pool.length ? r.name : `${r.name} ${(i / pool.length | 0) + 1}`, ground: r.ground === 'water' || r.ground === t.ground ? r.ground : t.ground, get: r.get && r.get.filter(([k]) => i < pool.length || !BOSSES.includes(k)) })); }
  const places = wilds(world, { ...tk, W: w, H: h }, rnd, chosen, [[sx, sy]], null, 6, 0);
  let n = 0;
  for (let k = 0; k < 9000 && n < 700; k++) {
    const x = 2 + (rnd() * (w - 4) | 0), y = 2 + (rnd() * (h - 4) | 0), [m, size] = t.deco[rnd() * t.deco.length | 0];
    const o = { kind: 'deco', m, x, y, size, turn: rnd() * 4 | 0 };
    if (tk.footprint(o).some(([i, j]) => map[j][i] !== t.ground || world.list.some(q => Math.abs(q.x - i) < 3 && Math.abs(q.y - j) < 3))) continue;
    world.deco(m, x, y, size, o.turn); n++;
  }
  connect(map, world.list, { ...tk, start: [sx, sy] });
  return { map, obj: world.list, places: [[sx, sy, t.name], ...places], start: [sx, sy] };
}

// one floor underground: rooms joined by corridors, a way up and a way further down
function deep(seed, tk, depth) {
  const { W, H } = tk, rnd = numbers(seed), w = 150, h = 110;
  const map = Array.from({ length: H }, () => Array(W).fill('void'));
  const world = { map, ...tk.maker() };
  const rooms = [];
  for (let k = 0; k < 600 && rooms.length < 13; k++) {
    const rw = 8 + (rnd() * 11 | 0), rh = 7 + (rnd() * 9 | 0), x = 3 + (rnd() * (w - rw - 6) | 0), y = 3 + (rnd() * (h - rh - 6) | 0);
    if (rooms.some(r => x < r.x + r.w + 3 && r.x < x + rw + 3 && y < r.y + r.h + 3 && r.y < y + rh + 3)) continue;
    rooms.push({ x, y, w: rw, h: rh, cx: x + (rw >> 1), cy: y + (rh >> 1) });
  }
  const floor = depth % 2 ? 'stone' : 'dirt';
  const dig = (x, y) => { map[y][x] = floor; };
  for (const r of rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) dig(x, y);
  rooms.sort((a, b) => a.cx - b.cx);
  for (let i = 1; i < rooms.length; i++) {
    let x = rooms[i - 1].cx, y = rooms[i - 1].cy;
    const to = rooms[i];
    while (x !== to.cx || y !== to.cy) { if (x !== to.cx) x += Math.sign(to.cx - x); else y += Math.sign(to.cy - y); dig(x, y); dig(x + 1, y); dig(x, y + 1); }
  }
  if (depth % 3 === 0) for (const r of rooms.slice(2, -2)) if (rnd() < 0.5) for (let y = r.y + 1; y < r.y + 3; y++) for (let x = r.x + 1; x < r.x + 4; x++) map[y][x] = 'lava';
  for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) if (map[y][x] === 'void' && [-1, 0, 1].some(a => [-1, 0, 1].some(b => !['void', 'wall'].includes(map[y + b][x + a])))) map[y][x] = 'wall';
  const first = rooms[0], last = rooms[rooms.length - 1];
  world.add('ladder', first.cx, first.cy - 2, { name: 'Ladder to the surface', to: { type: 'up' } });
  world.add('stairs', last.cx, last.cy, { name: `Stairs down to floor ${depth + 1}`, to: { type: 'deep', depth: depth + 1 } });
  const open = (x, y) => !['wall', 'void', 'lava'].includes(map[y][x]) && !world.list.some(o => Math.abs(o.x - x) < 2 && Math.abs(o.y - y) < 2);
  const inRoom = (r, kind, n, more) => { for (let k = 0; n > 0 && k < 200; k++) { const x = r.x + 1 + (rnd() * (r.w - 2) | 0), y = r.y + 1 + (rnd() * (r.h - 2) | 0); if (open(x, y)) { world.add(kind, x, y, more); n--; } } };
  const tiers = [['mudling', 'bat', 'slime', 'spider'], ['skel', 'bat', 'spider', 'bandit'], ['skel', 'skelmage', 'golem', 'spider'], ['mummy', 'scorpion', 'skelmage', 'imp'], ['imp', 'golem', 'darkelf', 'mummy']];
  const pool = tiers[Math.min(tiers.length - 1, (depth - 1) / 3 | 0)], mult = 1 + (depth - 1) * 0.16;
  const boss = depth % 5 === 0;
  rooms.slice(1).forEach((r, i) => {
    inRoom(r, pool[rnd() * pool.length | 0], 2 + (rnd() * 3 | 0), { mult });
    if (rnd() < 0.3) inRoom(r, pool[rnd() * pool.length | 0], 1, { mult });
    if (rnd() < 0.25) inRoom(r, 'hoard', 1, { name: 'Buried chest', deep: depth });
    const ore = ['rustrock', 'moonrock', 'starrock', 'sunrock', 'emberrock'][Math.min(4, (depth - 1) / 2 | 0)];
    if (rnd() < 0.4) inRoom(r, ore, 2);
    for (const [dx, dy] of [[0, 0], [r.w - 1, r.h - 1]]) if (rnd() < 0.7 && open(r.x + dx, r.y + dy)) world.deco(rnd() < 0.5 ? 'post_lantern' : 'skull', r.x + dx, r.y + dy, 1.2, 0);
  });
  if (boss) inRoom(last, 'deepone', 1, { mult: 1 + (depth / 5 - 1) * 0.6 });
  connect(map, world.list, { ...tk, start: [first.cx, first.cy] });
  return { map, obj: world.list, places: [[first.cx, first.cy, 'Ladder'], [last.cx, last.cy, boss ? 'The Deep One' : 'Stairs']], start: [first.cx, first.cy] };
}

// ---------- villages and cities, rooms inside buildings, and the open sea ----------
const HOUSES = [['building_home_A_red', 2.6, 'home'], ['building_home_B_red', 2.8, 'home'], ['building_home_A_blue', 2.6, 'home'], ['building_home_B_green', 2.8, 'home'], ['building_tavern_red', 3.2, 'tavern'],
  ['building_blacksmith_blue', 2.4, 'smithy'], ['building_church_blue', 3.8, 'church'], ['building_market_yellow', 2.2, 'shop'], ['building_tower_A_green', 4, 'tower']];
// name, where it would like to be, whether it is a walled city, who mostly lives there
const TOWNS = [['Kingsreach', 290, 355, true, 'human'], ['Silverharbour', 615, 170, true, 'elf'], ['Emberwatch', 155, 455, true, 'gnome'],
  ['Alderbrook', 255, 135, false, 'human'], ['Windle', 455, 75, false, 'gnome'], ['Thistlewick', 665, 355, false, 'gnome'], ['Oakhollow', 530, 475, false, 'elf'], ['Ashford', 80, 360, false, 'human'], ['Highmarch', 705, 65, false, 'human'], ['Fernby', 430, 385, false, 'elf'],
  ['Brackenford', 390, 235, false, 'human'], ['Mothwick', 215, 235, false, 'gnome'], ['Sunmere', 520, 265, false, 'elf'], ['Coldbrook', 570, 40, false, 'human'], ['Reedby', 90, 180, false, 'gnome'], ['Pinewatch', 340, 45, false, 'elf'], ['Dunhollow', 660, 465, false, 'human'], ['Willowend', 290, 495, false, 'elf']];
function door(world, x, y, size, m, room, turn = 0) {
  world.deco(m, x, y, size, turn);
  const names = { home: 'a house', tavern: 'the tavern', smithy: 'the smithy', church: 'the chapel', shop: 'the shop', tower: 'the tower', house: 'your house' };
  world.add('door', x, y + Math.ceil(size / 2 + 0.4), { name: names[room], to: room === 'house' ? { type: 'house' } : { type: 'inside', room, key: `${x},${y}` } });
}
// put the towns on a land that already exists: clear the ground, pave it, raise the buildings
function settle(world, tk, keepBoxes) {
  const { W, H, footprint, keeps } = tk, rnd = numbers('the towns'), { map } = world, towns = [];
  const overlap = (a, b, gap) => a[0] < b[0] + b[2] + gap && b[0] < a[0] + a[2] + gap && a[1] < b[1] + b[3] + gap && b[1] < a[1] + a[3] + gap;
  const held = world.list.filter(keeps);
  for (const [name, wx, wy, city, people] of TOWNS) {
    const w = city ? 46 : 24, h = city ? 36 : 18;
    let box = null;
    search: for (let r = 0; r < 90; r += 4) for (let k = 0; k < (r ? 16 : 1); k++) {
      const x = Math.round(wx + Math.cos(k * 0.3927) * r - w / 2), y = Math.round(wy + Math.sin(k * 0.3927) * r - h / 2), b = [x, y, w, h];
      if (x < 6 || y < 6 || x + w > W - 6 || y + h > H - 6) continue;
      if (keepBoxes.some(o => overlap(b, o, 6)) || towns.some(t => overlap(b, t.box, 10))) continue;
      if (held.some(o => o.x >= x - 3 && o.x < x + w + 3 && o.y >= y - 3 && o.y < y + h + 3)) continue;
      let wet = 0;
      for (let j = y; j < y + h; j += 2) for (let i = x; i < x + w; i += 2) if (map[j][i] === 'water' || map[j][i] === 'lava') wet++;
      if (wet > w * h / 4 * 0.12) continue;
      box = b; break search;
    }
    if (!box) continue;
    const [x0, y0] = box;
    let n = 0;
    for (const o of world.list) if (!footprint(o).some(([i, j]) => i >= x0 - 2 && i < x0 + w + 2 && j >= y0 - 2 && j < y0 + h + 2)) world.list[n++] = o;
    world.list.length = n;
    const cx = x0 + (w >> 1), cy = y0 + (h >> 1);
    for (let y = y0 - 1; y <= y0 + h; y++) for (let x = x0 - 1; x <= x0 + w; x++) {
      const street = Math.abs(x - cx) <= 1 || Math.abs(y - cy) <= 1 || (Math.abs(x - cx) <= 5 && Math.abs(y - cy) <= 4);
      map[y][x] = street ? 'path' : 'grass';
      if (city && (x === x0 || x === x0 + w - 1 || y === y0 || y === y0 + h - 1) && x >= x0 && x < x0 + w && y >= y0 && y < y0 + h && Math.abs(x - cx) > 2 && Math.abs(y - cy) > 2) map[y][x] = 'wall';
    }
    for (const [kind, dx, dy] of [['hearth', -4, 3], ['chest', 4, -3], ['anvil', 4, 3], ['trader', -4, -3], ['board', 0, -4], ['wizard', -1, 4], ['cauldron', 1, 4]]) world.add(kind, cx + dx, cy + dy);
    world.deco('building_well_blue', cx, cy + 1, 1.5, 0);
    // houses in rows between the streets
    let made = 0;
    const plots = [];
    for (let y = y0 + 4; y < y0 + h - 5; y += 7) for (let x = x0 + 5; x < x0 + w - 4; x += 7) if (Math.abs(x - cx) > 6 || Math.abs(y - cy) > 6) if (Math.abs(x - cx) > 3 && Math.abs(y - cy) > 3) plots.push([x, y]);
    for (const [x, y] of plots) {
      if (rnd() < (city ? 0.08 : 0.2)) { world.deco(['tree_single_A', 'tree_single_B'][rnd() * 2 | 0], x, y, 2.4, 0); continue; }
      const [m, size, room] = made < 4 ? HOUSES[[4, 7, 5, 6][made]] : HOUSES[rnd() * (city ? HOUSES.length : 4) | 0];
      door(world, x, y, size, m, room); made++;
    }
    // a pair of mounts waiting at the gate
    world.add('horse', cx - 3, y0 + h - 4); world.add('goat', cx + 3, y0 + h - 4);
    for (const dx of [-3, 3]) world.deco(dx < 0 ? 'flag_red' : 'flag_blue', cx + dx, y0 + h - 2, 2.4, 0);
    // a city keeps a harbour on its west side, where a ship waits for the open sea
    if (city) {
      for (let y = cy + 4; y < cy + 13 && y < y0 + h - 2; y++) for (let x = x0 + 2; x < x0 + 14; x++) map[y][x] = 'water';
      let m = 0;
      for (const o of world.list) if (!(o.x >= x0 + 2 && o.x < x0 + 14 && o.y >= cy + 4 && o.y < cy + 13 && map[o.y][o.x] === 'water')) world.list[m++] = o;
      world.list.length = m;
      for (let x = x0 + 8; x < x0 + 14; x++) map[cy + 7][x] = 'path';
      world.add('ship', x0 + 8, cy + 7, { name: 'the ship to the Open Sea', to: { type: 'sea' } });
      world.add('boat', x0 + 12, cy + 4);
    }
    towns.push({ name, box, x: cx, y: cy, people, city });
  }
  // rowing boats along the shores of the lakes
  let boats = 0;
  for (let k = 0; k < 6000 && boats < 14; k++) {
    const x = 6 + (rnd() * (W - 12) | 0), y = 6 + (rnd() * (H - 12) | 0);
    if (map[y][x] !== 'water' || world.list.some(o => Math.abs(o.x - x) < 14 && Math.abs(o.y - y) < 14 && o.kind === 'boat') || world.list.some(o => o.x === x && o.y === y)) continue;
    const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    if (!beside.some(([a, b]) => !['water', 'wall', 'lava'].includes(map[y + b][x + a]) && !world.list.some(o => o.x === x + a && o.y === y + b)) || beside.filter(([a, b]) => map[y + b * 3][x + a * 3] === 'water').length < 2) continue;
    world.add('boat', x, y); boats++;
  }
  return towns;
}

// inside a building: one furnished room, with darkness all round it
const ROOM = { x: 40, y: 40 };
function interior(seed, tk, room, size) {
  const { W, H } = tk, rnd = numbers(seed);
  const map = Array.from({ length: H }, () => Array(W).fill('void'));
  const world = { map, ...tk.maker() };
  const [w, h] = (room === 'house' && size) || { tavern: [18, 13], church: [13, 16], smithy: [12, 10], shop: [12, 10], tower: [10, 10] }[room] || [11, 9];
  const { x, y } = ROOM;
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) map[j][i] = i === x || j === y || i === x + w - 1 ? 'wall' : j === y + h - 1 ? 'wall' : room === 'church' || room === 'tower' ? 'stone' : 'floor';
  const mid = x + (w >> 1);
  map[y + h - 1][mid] = 'floor';
  world.add('door', mid, y + h - 1, { name: 'back outside', to: { type: 'up' } });
  const furn = (f, dx, dy, turn = 0, more) => world.add('furn', x + dx, y + dy, { f, turn, ...more });
  const thing = (kind, dx, dy, more) => world.add(kind, x + dx, y + dy, more);
  let keepers = 1;
  if (room === 'house') { thing('bed', 2, 2); thing('chest', w - 3, 2); thing('hearth', w >> 1, 2); furn('rug', w >> 1, h >> 1, 0, { flat: true }); keepers = 0; }
  else if (room === 'tavern') { thing('hearth', w >> 1, 2); thing('trader', 3, 3); for (const [dx, dy] of [[4, 6], [w - 5, 6], [4, 9], [w - 5, 9]]) { furn('table', dx, dy); furn('chair', dx - 1, dy, 1); furn('chair', dx + 1, dy, 3); } furn('barrel', w - 2, 2); furn('barrel', w - 3, 2); keepers = 5; }
  else if (room === 'smithy') { thing('anvil', 4, 4); thing('hearth', w - 3, 2); furn('barrel', 2, 2); furn('table', w - 3, h - 4); }
  else if (room === 'shop') { thing('trader', w >> 1, 3); for (let i = 2; i < w - 2; i += 2) furn('bookshelf', i, 1); furn('barrel', 2, h - 3); furn('barrel', w - 3, h - 3); }
  else if (room === 'church') { for (let j = 6; j < h - 3; j += 2) for (const dx of [3, 4, w - 5, w - 4]) furn('chair', dx, j); furn('lamp', 3, 2); furn('lamp', w - 4, 2); furn('trophy', w >> 1, 2); keepers = 2; }
  else if (room === 'tower') { furn('bookshelf', 2, 1); furn('bookshelf', 3, 1); furn('table', w >> 1, 3); furn('aquarium', w - 3, 2); thing('chest', 2, h - 3); }
  else { furn('table', 3, 4); furn('chair', 2, 4, 1); thing('bed', w - 3, 2); furn('plant', 2, 2); furn('rug', w >> 1, h >> 1, 0, { flat: true }); if (rnd() < 0.5) furn('bookshelf', 4, 1); }
  return { map, obj: world.list, places: [], start: [mid, y + h - 3], room: { x, y, w, h }, keepers };
}

// the open sea: islands, three of them lived on, and things under the water
function sea(seed, tk) {
  const { W, H, footprint } = tk, rnd = numbers('the open sea');
  const map = Array.from({ length: H }, () => Array(W).fill('water'));
  const world = { map, ...tk.maker() };
  const isles = [];
  const island = (cx, cy, rx, ry, ground, name) => {
    for (let y = cy - ry - 2; y <= cy + ry + 2; y++) for (let x = cx - rx - 2; x <= cx + rx + 2; x++) {
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + Math.sin(x * 0.7) * Math.cos(y * 0.6) * 0.12;
      if (d < 1) map[y][x] = d > 0.78 ? 'sand' : ground;
    }
    isles.push({ cx, cy, rx, ry, name, ground });
  };
  const ports = [['Gullport', 70, 190, 'human'], ['Coral Key', 320, 80, 'elf'], ['Stormhold', 440, 300, 'gnome']];
  const towns = [];
  for (const [name, cx, cy, people] of ports) {
    island(cx, cy, 22, 17, 'grass', name);
    for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 6; x <= cx + 6; x++) map[y][x] = 'path';
    for (let x = cx + 6; x < cx + 30; x++) map[cy][x] = 'path';   // the pier
    for (const [kind, dx, dy] of [['hearth', -3, 2], ['chest', 3, -2], ['anvil', 3, 2], ['trader', -3, -2], ['board', 0, -3], ['wizard', -1, 3], ['cauldron', 1, 3]]) world.add(kind, cx + dx, cy + dy);
    door(world, cx - 8, cy - 7, 3.2, 'building_tavern_red', 'tavern'); door(world, cx + 7, cy - 7, 2.2, 'building_market_yellow', 'shop');
    door(world, cx - 10, cy + 5, 2.6, 'building_home_A_red', 'home'); door(world, cx + 6, cy + 6, 2.8, 'building_home_B_green', 'home'); door(world, cx + 13, cy - 8, 2.4, 'building_home_A_blue', 'home');
    world.add('ship', cx + 30, cy, { name: 'the ship home', to: { type: 'home' } });
    towns.push({ name, box: [cx - 22, cy - 17, 45, 35], x: cx, y: cy, people });
  }
  const kinds = [['grass', ['wolf', 'boar', 'bandit'], 'Wild Isle'], ['sand', ['scorpion', 'mummy'], 'Bone Cay'], ['ash', ['imp', 'golem'], 'Smoke Rock'], ['snow', ['frostwisp', 'golem'], 'White Skerry'], ['bog', ['slime', 'spider'], 'Mire Isle']];
  for (let k = 0; k < 400 && isles.length < 26; k++) {
    const rx = 8 + (rnd() * 10 | 0), ry = 7 + (rnd() * 8 | 0), cx = rx + 8 + (rnd() * (W - rx * 2 - 16) | 0), cy = ry + 8 + (rnd() * (H - ry * 2 - 16) | 0);
    if (isles.some(i => Math.hypot(i.cx - cx, i.cy - cy) < i.rx + rx + 22)) continue;
    const [ground, beasts, label] = kinds[rnd() * kinds.length | 0];
    island(cx, cy, rx, ry, ground, label);
    const put = (kind, more) => { for (let t = 0; t < 30; t++) { const x = cx + Math.round((rnd() - 0.5) * rx * 1.4), y = cy + Math.round((rnd() - 0.5) * ry * 1.4); if (map[y][x] !== 'water' && !world.list.some(o => Math.abs(o.x - x) < 2 && Math.abs(o.y - y) < 2)) return world.add(kind, x, y, more); } };
    put('hoard', { name: 'Castaway chest', deep: 3 + (rnd() * 9 | 0) });
    for (let i = 0; i < 5; i++) put(beasts[rnd() * beasts.length | 0]);
    for (let i = 0; i < 7; i++) { const x = cx + Math.round((rnd() - 0.5) * rx * 1.5), y = cy + Math.round((rnd() - 0.5) * ry * 1.5); if (map[y][x] === ground && !world.list.some(o => Math.abs(o.x - x) < 3 && Math.abs(o.y - y) < 3)) world.deco(ground === 'ash' || ground === 'bog' ? 'tree_dead_large' : ground === 'snow' ? 'tree_pine_yellow_large' : ground === 'sand' ? 'rock_single_C' : 'tree_single_A', x, y, 2.4, i % 4); }
  }
  const [hx, hy] = [ports[0][1] + 32, ports[0][2]];
  const out = (kind, n, far, more) => { for (let k = 0; k < 3000 && n > 0; k++) { const x = 4 + (rnd() * (W - 8) | 0), y = 4 + (rnd() * (H - 8) | 0);
    if (map[y][x] !== 'water' || Math.hypot(x - hx, y - hy) < far || [-1, 0, 1].some(a => [-1, 0, 1].some(b => map[y + b][x + a] !== 'water')) || world.list.some(o => Math.abs(o.x - x) < 6 && Math.abs(o.y - y) < 6)) continue;
    world.add(kind, x, y, typeof more === 'function' ? more() : more); n--; } };
  out('shark', 46, 40); out('serpent', 16, 90); out('kraken', 2, 190);
  out('hoard', 30, 20, () => ({ name: 'Floating cargo', deep: 2 + (rnd() * 10 | 0), afloat: true }));
  out('ripple', 20, 20); out('pikepool', 12, 60);
  return { map, obj: world.list, places: [...isles.map(i => [i.cx, i.cy, i.name])], start: [hx - 1, hy + 2], towns, boxes: towns.map(t => t.box) };
}

const api = { numbers, generate, extend, connect, wild, realm, deep, settle, interior, sea, door, REALMS, ROOM };
if (typeof module !== 'undefined') module.exports = api; else root.R = api;
})(this);
