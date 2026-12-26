// Gravemere rules: map, items, skills, quest. No screen code here, so node can test it.
(function (root) {
const C = typeof module !== 'undefined' ? require('./content.js') : root.C;
const R = typeof module !== 'undefined' ? require('./random.js') : root.R;
const { CLASSES, ITEMS, RECIPES, BEASTS, FEET, TIERS, SHOPS, BUILDS, BOONS, AFFIXES, PROPS, HERBS, NATURE, sizeOf, skillName } = C;
const DAY = 480;   // seconds from one dawn to the next
const isNight = s => (s.time % DAY) / DAY > 0.68;
const GW = 560, GH = 380, OX = 32, OY = 22;   // GW,GH: the land as drawn; OX,OY: where the first valley sits in it
// the land is then pulled apart: villages keep their shape and the country between them grows by half
function stretch(n, keep) {
  const to = []; let at = 0;
  for (let i = 0; i < n; i++) { to.push(Math.round(at)); at += keep.some(([a, b]) => i >= a && i <= b) ? 1 : 1.5; }
  const size = Math.round(at), from = [];
  for (let i = 0, j = 0; i < size; i++) { while (j < n - 1 && to[j + 1] <= i) j++; from.push(j); }
  return { to, from, size };
}
const SX = stretch(GW, [[8, 34], [41, 69], [124, 149]]), SY = stretch(GH, [[7, 24], [29, 48], [95, 120]]);
const W = SX.size, H = SY.size;
const at = (x, y) => [SX.to[Math.max(0, Math.min(GW - 1, x | 0))], SY.to[Math.max(0, Math.min(GH - 1, y | 0))]];
const START = at(OX + 22, OY + 17);
const SKILLS = ['Chopping', 'Digging', 'Angling', 'Cooking', 'Smithing', 'Alchemy', 'Fighting', 'Ranged', 'Magic', 'Vigour'];
const BAG = 35, TOP = 40;
const SLOTS = ['weapon', 'head', 'armor', 'cape', 'shield', 'steed'];
const PEOPLES = ['human', 'elf', 'gnome'];
// what you gather: skill, tool, level needed, item, xp, seconds to grow back
const NODES = {
  captree: { name: 'Hollow tree', verb: 'Hack', skill: 'Chopping', tool: 'hatchet', level: 1, item: 'capwood', xp: 18, back: 8, solid: true },
  irontree: { name: 'Bleached tree', verb: 'Chop', skill: 'Chopping', tool: 'hatchet', level: 6, item: 'ironcap', xp: 40, back: 14, solid: true },
  rustrock: { name: 'Rusted scrap heap', verb: 'Dig', skill: 'Digging', tool: 'pick', level: 1, item: 'rust', xp: 20, back: 7, solid: true },
  moonrock: { name: 'Iron scrap heap', verb: 'Dig', skill: 'Digging', tool: 'pick', level: 6, item: 'moon', xp: 45, back: 16, solid: true },
  ripple: { name: 'Twitching water', verb: 'Fish', skill: 'Angling', tool: 'rod', level: 1, item: 'minnow', xp: 16, back: 0, solid: true },
  eelpool: { name: 'Eel swirl', verb: 'Fish', skill: 'Angling', tool: 'rod', level: 6, item: 'eel', xp: 42, back: 0, solid: true },
  pine: { name: 'Frost pine', verb: 'Chop', skill: 'Chopping', tool: 'hatchet', level: 8, item: 'pinewood', xp: 75, back: 14, solid: true },
  starrock: { name: 'Steel wreck', verb: 'Dig', skill: 'Digging', tool: 'pick', level: 9, item: 'star', xp: 85, back: 14, solid: true },
  pikepool: { name: 'Pike shadow', verb: 'Fish', skill: 'Angling', tool: 'rod', level: 9, item: 'pike', xp: 80, back: 0, solid: true },
  elder: { name: 'Hanging elder', verb: 'Chop', skill: 'Chopping', tool: 'hatchet', level: 12, item: 'elderwood', xp: 120, back: 16, solid: true },
  sunrock: { name: 'Broken machine', verb: 'Dig', skill: 'Digging', tool: 'pick', level: 12, item: 'sunstone', xp: 130, back: 16, solid: true },
  emberrock: { name: 'Emberite vein', verb: 'Dig', skill: 'Digging', tool: 'pick', level: 16, item: 'emberite', xp: 190, back: 18, solid: true },
};
for (const [id, [name, , need]] of Object.entries(HERBS)) NODES['h_' + id] = { name, verb: 'Pick', skill: 'Alchemy', tool: null, level: need, item: id, xp: 8 + need * 6, back: 45, solid: false };
const THINGS = {
  wizard: { name: 'Apothecary Quill', verb: 'Brew with' }, cauldron: { name: 'Cauldron', verb: 'Brew at' },
  portal: { name: 'Waystone', verb: 'Step through' }, door: { name: 'Door', verb: 'Go into' }, ship: { name: 'Ship', verb: 'Board' }, boat: { name: 'Rowing boat', verb: 'Row out in' },
  carpenter: { name: 'Bodger the coffin-maker', verb: 'Talk to' }, horse: { name: 'Bone nag', verb: 'Ride' }, goat: { name: 'Black goat', verb: 'Ride' }, furn: { name: 'Furniture', verb: 'Admire' }, cave: { name: 'Cave mouth', verb: 'Go down into' }, stairs: { name: 'Stairs', verb: 'Take' }, ladder: { name: 'Ladder', verb: 'Climb' }, hoard: { name: 'Buried chest', verb: 'Open' },
  isolde: { name: 'Morwen', verb: 'Talk to' }, pottle: { name: 'The woman at the stall', verb: 'Trade with' },
  anvil: { name: 'Anvil', verb: 'Forge at' }, hearth: { name: 'Hearth', verb: 'Cook on' },
  chest: { name: 'Reliquary', verb: 'Open' }, lantern: { name: 'The fire', verb: 'Light' },
  bram: { name: 'The Warden', verb: 'Talk to' }, trader: { name: 'Fen', verb: 'Trade with' },
  tinker: { name: 'Bimble', verb: 'Trade with' }, elfsmith: { name: 'Sylwen', verb: 'Trade with' },
  mayor: { name: 'The Mayor', verb: 'Talk to' }, elder: { name: 'Hollow Aerin', verb: 'Talk to' },
  board: { name: 'Death Board', verb: 'Read' }, folk: { name: 'Survivor', verb: 'Chat with' },
  deco: { name: '' },
};

function level(xp) { let l = 1; while (l < TOP && xp >= xpFor(l + 1)) l++; return l; }
function xpFor(l) { return Math.round(45 * Math.pow(l - 1, 2.1)); }

// Scenery and the land are made the same way every time, so only your progress needs saving.
const PATHS = [[10, 38, 176, 2], [54, 8, 2, 106], [71, 31, 2, 8], [40, 39, 2, 6], [55, 47, 15, 2], [50, 34, 11, 9],
  [17, 14, 2, 26], [12, 11, 15, 8], [96, 14, 2, 26], [54, 68, 40, 2], [14, 39, 2, 9], [28, 39, 2, 24],
  [54, 104, 112, 2], [140, 28, 2, 92], [44, 99, 16, 11], [128, 27, 17, 12], [141, 68, 36, 2],
  [184, 38, 76, 2], [54, 110, 2, 66], [54, 174, 208, 2], [258, 38, 2, 138],
  [260, 38, 62, 2], [54, 176, 2, 46], [262, 174, 60, 2]];   // the far roads
// villages: beasts neither enter nor pick fights inside
const DRAWN_SAFE = [[47, 30, 18, 16], [9, 8, 22, 14], [42, 96, 21, 17], [125, 23, 23, 19]];
const SAFE = DRAWN_SAFE.map(([x, y, w, h]) => [...at(x, y), SX.to[x + w - 1] - SX.to[x] + 1, SY.to[y + h - 1] - SY.to[y] + 1]);
const inBox = (x, y, [bx, by, bw, bh]) => x >= bx && y >= by && x < bx + bw && y < by + bh;
const safe = (x, y, boxes = SAFE) => boxes.some(a => inBox(x, y, a));
function makeMap() {
  const t = Array.from({ length: GH }, () => Array(GW).fill('grass'));
  const rect = (x, y, w, h, k) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) t[j][i] = k; };
  const blob = (cx, cy, rx, ry, k) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2 <= 1) t[j][i] = k; };
  blob(98, 12, 20, 19, 'snow');                                  // Frostpeak
  blob(90, 70, 23, 14, 'dirt');                                  // Barrowfield
  blob(15, 47, 13, 9, 'dirt');                                   // Bandit camp
  blob(8, 75, 24, 13, 'sand'); blob(5, 79, 22, 12, 'water');     // Saltshore
  blob(2, 104, 17, 30, 'sand'); blob(0, 108, 13, 30, 'water');   // the western sea
  blob(174, 68, 30, 25, 'sand'); blob(160, 57, 4, 3, 'water');   // Sunscorch desert and its oasis
  blob(172, 115, 32, 24, 'ash');                                 // Emberfell
  for (const [x, y, rx, ry] of [[158, 122, 4, 3], [183, 107, 5, 3], [190, 126, 4, 5], [170, 130, 6, 2], [180, 118, 2, 2]]) blob(x, y, rx, ry, 'lava');
  blob(105, 116, 24, 16, 'bog'); blob(96, 122, 5, 3, 'water'); blob(118, 112, 4, 3, 'water');   // Mirefen
  blob(122, 82, 9, 7, 'water');                                  // Mirror Lake
  blob(OX + 8, OY + 28, 8, 6, 'water');                          // Stillpool
  blob(OX + 40, OY + 27, 9, 8, 'bog');                           // Sunken Bog
  blob(OX + 40, OY + 6, 7, 6, 'stone');                          // Old Diggings
  blob(100, 8, 8, 7, 'stone');                                   // Star Crags
  rect(OX + 33, OY + 24, 1, 9, 'wall'); rect(OX + 33, OY + 24, 12, 1, 'wall'); rect(OX + 38, OY + 24, 2, 1, 'bog');
  // the far lands, east and south
  blob(255, 24, 34, 20, 'snow');                                 // Northwatch
  blob(280, 105, 34, 30, 'sand'); blob(268, 92, 6, 4, 'water');  // Glass Dunes
  blob(285, 190, 32, 28, 'ash');                                 // Cinder Reach
  for (const [x, y, rx, ry] of [[275, 196, 5, 4], [298, 180, 6, 3], [306, 204, 4, 6], [288, 208, 7, 2]]) blob(x, y, rx, ry, 'lava');
  blob(150, 182, 36, 24, 'bog'); blob(132, 190, 7, 4, 'water'); blob(170, 168, 6, 4, 'water');   // Deepfen
  blob(55, 185, 32, 22, 'dirt');                                 // Old Battlefield
  blob(226, 140, 19, 14, 'water');                               // the Great Lake
  for (const p of PATHS) rect(...p, 'path');
  return t;
}

// the tiles a piece of scenery stands on, so nobody can walk through it
function footprint(o) {
  const out = [[o.x, o.y]], f = (o.kind === 'deco' || o.built) && FEET[o.m];
  if (!f) return out;
  const [w, d] = o.turn % 2 ? [f[1], f[0]] : f;
  const rx = Math.max(0, Math.ceil(o.size * w / 2 + 0.2) - 1), ry = Math.max(0, Math.ceil(o.size * d / 2 + 0.2) - 1);
  for (let y = o.y - ry; y <= o.y + ry; y++) for (let x = o.x - rx; x <= o.x + rx; x++) if ((x !== o.x || y !== o.y) && x >= 0 && y >= 0 && x < W && y < H) out.push([x, y]);
  return out;
}

// buildings and furniture: [model, x, y, height in tiles, quarter turns]
const BUILDINGS = [
    ['building_home_A_red', 49, 31, 2.6, 0], ['building_tavern_red', 63, 32, 3.2, 0], ['building_home_B_red', 47, 44, 2.8, 1],
    ['building_blacksmith_blue', 62, 45, 2.4, 2], ['building_well_blue', 58, 35, 1.6, 0], ['building_market_yellow', 48, 36, 2, 1],
    ['building_church_blue', 21, 9, 4, 0], ['building_home_A_blue', 12, 10, 2.6, 0], ['building_home_B_green', 26, 10, 2.8, 0],
    ['building_home_A_red', 11, 16, 2.6, 1], ['building_tower_A_green', 28, 18, 4, 0], ['building_windmill_yellow', 32, 26, 4.5, 0],
    ['building_lumbermill_green', 36, 12, 2.6, 0], ['building_mine_yellow', 91, 5, 2.8, 0], ['building_home_B_red', 46, 70, 2.6, 1],
    ['shroomhouse', 45, 98, 2.8, 0], ['shroomhouse', 50, 97, 2.2, 1], ['shroomhouse', 60, 98, 3, 2], ['shroomhouse', 43, 104, 2.4, 3], ['shroomhouse', 60, 110, 2.6, 0], ['shroomhouse', 45, 111, 2.2, 1], ['shroomhouse', 51, 112, 2.8, 2],
    ['building_tower_A_green', 126, 25, 5, 0], ['building_church_blue', 145, 25, 4.5, 0], ['building_home_B_green', 129, 24, 3, 0], ['building_home_B_green', 144, 31, 3, 1], ['building_tower_A_green', 146, 40, 4, 0], ['building_well_blue', 136, 34, 1.6, 0],
    ['tent', 9, 43, 1.8, 0], ['tent', 19, 42, 1.8, 1], ['tent', 6, 53, 1.8, 2], ['flag_red', 13, 42, 2.2, 1], ['weaponrack', 5, 45, 1.1, 1],
    ['crate_A_big', 11, 41, .8, 0], ['barrel', 24, 48, .9, 0], ['sack', 18, 55, .6, 0], ['resource_lumber', 38, 14, 1, 0],
    ['barrel', 60, 31, .9, 0], ['crate_A_big', 65, 36, .8, 1], ['sack', 45, 36, .6, 0], ['flag_blue', 16, 12, 2.2, 1],
    ['flag_red', 50, 104, 2.2, 1], ['flag_blue', 133, 33, 2.4, 1], ['tent', 161, 66, 2.2, 0], ['pillar', 186, 74, 2.6, 0], ['pillar', 192, 74, 2.6, 0], ['pillar', 186, 82, 2.6, 0], ['pillar', 192, 82, 2.6, 0],
    ['crypt', 108, 70, 3, 3], ['shrine', 100, 77, 2, 2], ['arch_gate', 73, 66, 3, 1], ['post_lantern', 72, 70, 2.2, 0],
    ['mountain_B', 108, 4, 6, 0], ['mountain_C', 110, 18, 6, 1], ['mountain_B', 80, 3, 5.5, 2], ['mountain_C', 90, 2, 4, 0],
];
// an empty world to add things to
function maker() {
  const list = [];
  const add = (kind, x, y, more) => { const o = { id: list.length, kind, x, y, hx: x, hy: y, px: x, py: y, gone: 0, hp: BEASTS[kind] ? BEASTS[kind].hp : 0, angry: false, ...more }; list.push(o); return o; };
  const deco = (m, x, y, size, turn = 0) => add('deco', x, y, { m, size: m.startsWith('building_') && sizeOf(m) ? sizeOf(m)[1] : size, turn });   // true to the height of a person
  return { list, add, deco };
}
// the people and fittings of the four villages
function towns(add) {
  // Harrowgate
  add('bram', 19, 15); add('trader', 14, 13); add('anvil', 23, 17); add('hearth', 14, 17); add('chest', 23, 13);
  // Puddlecap Hollow, the gnome town
  add('mayor', 52, 102); add('tinker', 47, 101); add('anvil', 57, 107); add('hearth', 47, 107); add('chest', 57, 101);
  // Lirien Glade, where the elves live
  add('sage', 135, 30); add('elfsmith', 131, 30); add('anvil', 143, 35); add('hearth', 131, 36); add('chest', 138, 30);
  for (const [x, y] of [[57, 43], [21, 19], [54, 100], [137, 36]]) add('board', x, y);
}
function firstVillage(add) {
  for (const [kind, x, y] of [['isolde', 24, 14], ['pottle', 19, 13], ['anvil', 27, 19], ['hearth', 19, 19], ['chest', 27, 13], ['lantern', 23, 16]]) add(kind, x + OX, y + OY);
}
function makeObjects(map) {
  const { list, add, deco } = maker();
  const many = (kind, pts, dx = 0, dy = 0) => pts.forEach(([x, y]) => add(kind, x + dx, y + dy));
  const old = (kind, pts) => many(kind, pts, OX, OY);
  // the first village and valley
  firstVillage(add);
  old('captree', [[4,4],[6,6],[8,3],[10,7],[5,9],[12,4],[8,11],[14,9],[11,12],[3,13],[15,5],[7,14]]);
  old('irontree', [[3,7],[17,3],[13,2],[18,7]]);
  old('rustrock', [[36,5],[38,3],[37,8],[42,4],[35,7]]);
  old('moonrock', [[44,6],[43,9],[45,4]]);
  old('ripple', [[9,22],[11,23],[13,24]]); old('eelpool', [[14,25],[16,28]]);
  old('mudling', [[28,4],[31,7],[29,10],[32,4],[27,8]]);
  old('hare', [[30,20],[34,19],[37,21],[32,22]]);
  old('wisp', [[36,28],[42,30],[44,26]]); old('gulper', [[39, 28]]);
  towns(add);
  // the wider land
  many('bandit', [[12,45],[17,49],[10,50],[20,45],[14,53],[22,51]]); add('chief', 8, 47);
  many('pine', [[40,6],[44,9],[48,5],[43,13],[61,7],[65,11],[69,6],[72,13],[59,14],[47,16]]);
  many('starrock', [[97,6],[101,5],[104,9],[99,11],[95,9],[103,13]]);
  many('frostwisp', [[88,12],[92,20],[84,8],[101,20],[106,25]]);
  many('pikepool', [[22,66],[26,69],[28,75]]);
  many('skel', [[78,62],[84,61],[88,66],[82,73],[93,62],[76,72],[97,72]]); many('skelmage', [[92,74],[100,66]]);
  add('boneking', 104, 73);
  // wild places; herds are placed by area
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const herd = (kind, [ax, ay, aw, ah], n) => {
    for (let k = 0; n > 0 && k < 3000; k++) {
      const x = ax + (rnd() * aw | 0), y = ay + (rnd() * ah | 0);
      if (['water', 'wall', 'lava', 'path'].includes(map[y][x]) || safe(x, y, DRAWN_SAFE) || list.some(o => Math.abs(o.x - x) < 3 && Math.abs(o.y - y) < 3)) continue;
      add(kind, x, y); n--;
    }
  };
  herd('wolf', [66, 2, 14, 24], 7); herd('wolf', [4, 24, 22, 10], 5); herd('boar', [74, 42, 30, 12], 8); herd('boar', [30, 80, 30, 12], 6);
  herd('slime', [86, 104, 40, 26], 12); herd('spider', [88, 108, 36, 24], 8); herd('bat', [100, 82, 16, 18], 6); herd('bat', [62, 112, 20, 18], 6);
  herd('darkelf', [150, 4, 40, 26], 10); herd('elder', [116, 4, 34, 18], 14); herd('spider', [160, 8, 34, 30], 6);
  herd('scorpion', [150, 50, 44, 38], 16); herd('mummy', [168, 60, 28, 28], 9); herd('sunrock', [176, 48, 20, 20], 8);
  herd('imp', [148, 100, 40, 30], 12); herd('golem', [164, 104, 32, 28], 8); herd('emberrock', [172, 110, 24, 22], 8);
  herd('ripple', [112, 70, 1, 1], 0);
  many('ripple', [[112,83],[113,79]]); many('eelpool', [[132,84],[131,79]]); many('pikepool', [[121,90],[125,74]]);
  add('treant', 176, 14); add('tyrant', 189, 78); add('drake', 190, 116);
  for (const [m, x, y, size, turn] of BUILDINGS) deco(m, x, y, size, turn);
  // woods, rocks and graves, scattered where nothing else is
  const taken = new Set();
  for (const o of list) for (const [x, y] of footprint(o)) taken.add(y * GW + x);
  const paved = (x, y) => PATHS.some(([bx, by, bw, bh]) => inBox(x, y, [bx - 1, by - 1, bw + 2, bh + 2]));
  let near = list.filter(o => o.kind !== 'deco');
  const scatter = (area, n, on, models) => {
    for (let k = 0; n > 0 && k < 6000; k++) {
      const x = area[0] + (rnd() * area[2] | 0), y = area[1] + (rnd() * area[3] | 0);
      if (x < 1 || y < 1 || x >= GW - 1 || y >= GH - 1) continue;
      const [m, size] = models[rnd() * models.length | 0];
      const o = { kind: 'deco', x, y, m, size: size * (0.8 + rnd() * 0.4), turn: rnd() * 4 | 0 };
      const feet = footprint(o);
      // keep paths clear, and leave room to walk round everything you might want to reach
      if (feet.some(([i, j]) => !on.includes(map[j][i]) || paved(i, j) || taken.has(j * GW + i) || safe(i, j, DRAWN_SAFE))
        || near.some(t => feet.some(([i, j]) => Math.abs(t.x - i) <= 2 && Math.abs(t.y - j) <= 2))) continue;
      deco(o.m, x, y, o.size, o.turn); for (const [i, j] of feet) taken.add(j * GW + i); n--;
    }
  };
  const trees = [['tree_single_A', 2.2], ['tree_single_B', 2.4], ['trees_A_medium', 1.8], ['trees_B_medium', 1.6]];
  const pines = [['tree_pine_yellow_large', 2.8], ['tree_single_A', 2.6], ['trees_A_medium', 2]];
  scatter([32, 1, 50, 22], 150, ['grass'], pines);
  scatter([1, 20, 34, 20], 60, ['grass'], trees);
  scatter([1, 55, 40, 30], 60, ['grass', 'sand'], [['tree_single_B', 2.2], ['rock_single_A', .8]]);
  scatter([32, 56, 36, 30], 100, ['grass'], trees);
  scatter([74, 24, 37, 30], 80, ['grass'], [...trees, ['hills_A_trees', 2]]);
  scatter([2, 1, 30, 36], 40, ['grass'], trees);
  scatter([32, 22, 48, 34], 60, ['grass'], trees);
  scatter([80, 1, 31, 30], 60, ['snow', 'stone'], [['tree_dead_medium', 2.2], ['rock_single_B', 1], ['rock_single_C', 1.3]]);
  scatter([68, 56, 43, 23], 100, ['dirt'], [['gravestone', 1], ['grave_A', .7], ['grave_B', .7], ['gravemarker_A', .9], ['tree_dead_large', 3], ['pumpkin_orange', .6], ['ribcage', .7], ['skull', .4]]);
  scatter([2, 38, 28, 20], 25, ['dirt'], [['rock_single_A', .9], ['tree_dead_medium', 2]]);
  scatter([112, 1, 80, 48], 340, ['grass'], [['tree_single_B', 3.2], ['tree_single_A', 3.6], ['tree_pine_yellow_large', 3.4], ['trees_B_medium', 2]]);
  scatter([112, 44, 36, 56], 170, ['grass'], [...trees, ['hills_A_trees', 2.2]]);
  scatter([18, 86, 70, 48], 260, ['grass'], [...trees, ['pumpkin_orange', .7]]);
  scatter([82, 100, 48, 34], 90, ['bog'], [['tree_dead_large', 3], ['tree_dead_medium', 2.4], ['rock_single_B', .8]]);
  scatter([145, 44, 54, 48], 110, ['sand'], [['rock_single_B', 1], ['rock_single_C', 1.2], ['skull', .5], ['ribcage', .9], ['tree_dead_medium', 2]]);
  scatter([142, 92, 56, 42], 130, ['ash'], [['rock_single_B', 1.3], ['rock_single_C', 1.5], ['tree_dead_large', 3], ['mountain_B', 3]]);
  scatter([78, 40, 34, 16], 30, ['grass'], trees); scatter([60, 82, 56, 20], 110, ['grass'], trees);
  // the far lands: more of everything, further from help
  herd('frostwisp', [228, 8, 56, 32], 10); herd('starrock', [236, 10, 40, 26], 9); herd('pine', [200, 6, 60, 26], 16); herd('wolf', [196, 40, 40, 30], 10);
  herd('darkelf', [262, 40, 50, 30], 14); herd('elder', [210, 60, 44, 30], 16); herd('spider', [204, 62, 50, 36], 10); herd('boar', [180, 112, 40, 24], 10);
  herd('scorpion', [254, 82, 52, 46], 20); herd('mummy', [266, 94, 30, 28], 10); herd('sunrock', [288, 108, 22, 22], 9);
  herd('imp', [260, 168, 50, 40], 14); herd('golem', [272, 176, 36, 30], 10); herd('emberrock', [280, 184, 30, 24], 9);
  herd('slime', [120, 162, 60, 36], 16); herd('spider', [126, 170, 50, 30], 10); herd('bat', [128, 166, 50, 34], 10);
  herd('skel', [34, 170, 44, 28], 12); herd('skelmage', [42, 176, 30, 20], 4); herd('bandit', [86, 150, 36, 24], 8); herd('boar', [90, 130, 44, 26], 8);
  herd('captree', [62, 120, 40, 30], 12); herd('irontree', [180, 150, 40, 30], 10); herd('rustrock', [20, 130, 40, 20], 7); herd('moonrock', [64, 190, 30, 20], 7);
  near = list.filter(o => o.kind !== 'deco');
  scatter([196, 1, 122, 52], 260, ['grass', 'snow'], pines);
  scatter([196, 50, 70, 90], 420, ['grass'], [['tree_single_B', 3.2], ['tree_single_A', 3.6], ['trees_B_medium', 2]]);
  scatter([1, 136, 118, 80], 440, ['grass'], [...trees, ['hills_A_trees', 2.2]]);
  scatter([96, 136, 120, 80], 260, ['grass'], trees);
  scatter([180, 150, 80, 66], 220, ['grass'], trees);
  scatter([246, 76, 70, 60], 130, ['sand'], [['rock_single_B', 1], ['rock_single_C', 1.2], ['skull', .5], ['ribcage', .9], ['tree_dead_medium', 2]]);
  scatter([252, 162, 66, 56], 140, ['ash'], [['rock_single_B', 1.3], ['rock_single_C', 1.5], ['tree_dead_large', 3], ['mountain_B', 3]]);
  scatter([114, 156, 74, 52], 110, ['bog'], [['tree_dead_large', 3], ['tree_dead_medium', 2.4], ['rock_single_B', .8]]);
  scatter([24, 164, 62, 42], 120, ['dirt'], [['gravestone', 1], ['grave_A', .7], ['gravemarker_A', .9], ['tree_dead_large', 3], ['ribcage', .7], ['skull', .4]]);
  return list;
}

// wandering folk, so the land is never empty. They are part of the game, not other players.
const NAMES = ['Anna', 'Peter', 'Ruth', 'Mr. Hale', 'June', 'Thomas', 'Agnes', 'Walter', 'Edith', 'Martin', 'Clara', 'Owen', 'Mrs. Bell', 'Samuel', 'Nora', 'Frank', 'Ida', 'Louis', 'Hazel', 'Arthur', 'May', 'Tobin', 'Elsie', 'Hugh', 'Vera', 'Alfred', 'Lena', 'Cyril'];
const HOMES = [[56, 40, 'human'], [20, 16, 'human'], [52, 104, 'gnome'], [136, 33, 'elf'], [54, 39, 'gnome'], [96, 39, 'human'], [141, 69, 'elf']].map(([x, y, p]) => [...at(x, y), p]);
const CHATTER = [
  'How many times has it been, for you?', 'Keep the fire in. Please. Keep it in.', 'You still have most of your face.', 'He built you another box.',
  'You came back.', 'We kept your bed warm.', 'Please do not turn around yet.', 'I have been standing here since you left.', 'Is it still behind you?',
  'You said that yesterday.', 'Your mother asked after you. From the well.', 'I do not remember having hands.', 'Stay a while. Stay.', 'It is wearing your coat.',
  'Do not tell them you can see me.', 'There were more of us this morning.', 'No. You first.', 'You blink less than you used to.',
  'Oh. Hello. I was just holding this button.', 'Your coat looks very soft. May I?',
];

function folk(s, x, y, i, people) {
  s.obj.push({ id: s.obj.length, kind: 'folk', name: NAMES[i % NAMES.length], people, x, y, hx: x, hy: y, px: x, py: y, gone: 0, hp: 0, seed: i, route: [], rest: i % 9 });
}
function townsfolk(s) {
  let n = NAMES.length;
  for (const t of s.towns || []) for (let i = 0; i < (t.city ? 3 : 1); i++, n++) {
    let x = t.x + (i * 7 % 17) - 8, y = t.y + (i * 5 % 9) - 4;
    for (let r = 0; solid(s, x, y) && r < 40; r++) { x = t.x + (r % 8) - 4; y = t.y + (r / 8 | 0) - 2; }
    folk(s, x, y, n, i % 4 === 3 ? ['human', 'elf', 'gnome'][n % 3] : t.people);
  }
}
function addFolk(s) {
  const homes = s.world.type === 'random' ? HOMES.filter(([x, y]) => safe(x, y)) : HOMES;
  NAMES.slice(0, 8).forEach((name, i) => {
    const [hx, hy, people] = homes[i % homes.length];
    let x = hx + (i * 7 % 9) - 4, y = hy + (i * 5 % 7) - 3;
    for (let r = 0; solid(s, x, y) && r < 30; r++) { x = hx + (r % 6) - 3; y = hy + (r / 6 | 0) - 2; }
    s.obj.push({ id: s.obj.length, kind: 'folk', name, people, x, y, hx, hy, px: x, py: y, gone: 0, hp: 0, seed: i, route: [], rest: i % 9 });
  });
  townsfolk(s);
  settle(s);
}
// everyone outdoors is given a door to go home by
function settle(s) {
  const doorways = homeDoors(s.obj), beds = new Map();
  for (const f of s.obj) if (f.kind === 'folk') {
    const d = bunk(doorways, f.hx, f.hy, beds);
    if (d) { f.door = { x: d.x, y: d.y }; (d.residents ||= []).push({ name: f.name, people: f.people, seed: f.seed }); }
  }
}

// which world: the hand-made one, or one rolled from a seed
const cleanWorld = w => w && w.type === 'random' ? { type: 'random', seed: String(w.seed || '1').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 24) || '1' } : { type: 'set' };
const PLACES = [[54, 34, 'Gravemere'], [22, 9, 'Gallows End'], [52, 98, 'Rotcap'], [136, 26, 'Hollow Glade'], [172, 62, 'Desert'], [172, 112, 'Emberfell'], [96, 122, 'Mirefen'], [98, 8, 'Frostpeak'], [90, 70, 'Barrows'],
  [255, 22, 'Northwatch'], [280, 105, 'Glass Dunes'], [285, 188, 'Cinder Reach'], [150, 182, 'Deepfen'], [55, 185, 'Battlefield'], [226, 140, 'Great Lake']];
const standsStill = o => NODES[o.kind] ? NODES[o.kind].solid : !!THINGS[o.kind];
function rolled(seed) {
  const inVillage = list => list.filter(([, x, y]) => safe(x, y, DRAWN_SAFE));
  return R.generate(seed, { W: GW, H: GH, footprint, safe: (x, y) => safe(x, y, DRAWN_SAFE), NODES, BEASTS, maker, start: [OX + 22, OY + 17],
    squares: [[50, 34, 11, 9], [12, 11, 15, 8], [44, 99, 16, 11], [128, 27, 17, 12]],
    stands: standsStill,
    villages: (add, deco) => { firstVillage(add); towns(add); for (const [m, x, y, size, turn] of inVillage(BUILDINGS)) deco(m, x, y, size, turn); } });
}
function handMade() {
  const map = makeMap(), obj = makeObjects(map);
  const world = { map, list: obj,
    add: (kind, x, y, more) => { const o = { id: obj.length, kind, x, y, hx: x, hy: y, px: x, py: y, gone: 0, hp: BEASTS[kind] ? BEASTS[kind].hp : 0, angry: false, ...more }; obj.push(o); return o; },
    deco: (m, x, y, size, turn = 0) => world.add('deco', x, y, { m, size, turn }) };
  const outer = R.extend(world, { W: GW, H: GH, footprint, safe: (x, y) => safe(x, y, DRAWN_SAFE), NODES, BEASTS }, [322, 222], [[318, 38], [54, 218], [318, 174]]);
  R.connect(map, obj, { W: GW, H: GH, footprint, start: [OX + 22, OY + 17], stands: standsStill });
  obj.forEach((o, i) => o.id = i);
  return { map, obj, places: [...PLACES, ...outer] };
}
function spread(land) {
  const map = SY.from.map(j => SX.from.map(i => land.map[j][i]));
  for (const o of land.obj) { const [x, y] = at(o.x, o.y); Object.assign(o, { x, y, hx: x, hy: y, px: x, py: y }); }
  return { map, obj: land.obj, places: land.places.map(([x, y, name]) => [...at(x, y), name]) };
}
const object = (obj, kind, x, y, more) => { const o = { id: obj.length, kind, x, y, hx: x, hy: y, px: x, py: y, gone: 0, hp: 0, ...more }; obj.push(o); return o; };
const builder = obj => ({ add: (kind, x, y, more) => object(obj, kind, x, y, more), deco: (m, x, y, size, turn = 0) => object(obj, 'deco', x, y, { m, size: m.startsWith('building_') && sizeOf(m) ? sizeOf(m)[1] : size, turn }) });
const ENTER = { tavern: 'tavern', blacksmith: 'smithy', church: 'church', market: 'shop', tower: 'tower', windmill: 'tower', lumbermill: 'smithy', mine: 'smithy' };
const roomOf = m => m === 'shroomhouse' || m === 'tent' ? 'home' : m.startsWith('building_') && m !== 'building_well_blue' ? ENTER[m.split('_')[1]] || 'home' : null;
const taken = land => { const t = new Uint8Array(W * H); for (const o of land.obj) if (!BEASTS[o.kind]) for (const [i, j] of footprint(o)) t[j * W + i] = 1; return t; };
const dry = (land, x, y) => x > 2 && y > 2 && x < W - 3 && y < H - 3 && !['water', 'wall', 'lava', 'void'].includes(land.map[y][x]);
// every building you can see has a way in
function openUp(land) {
  const busy = taken(land), build = builder(land.obj), doorways = land.obj.filter(o => o.kind === 'door');
  for (const o of [...land.obj]) {
    const room = o.kind === 'deco' && roomOf(o.m);
    if (!room) continue;
    const feet = footprint(o), xs = feet.map(f => f[0]), ys = feet.map(f => f[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (doorways.some(d => d.x >= x0 - 1 && d.x <= x1 + 1 && d.y >= y0 - 1 && d.y <= y1 + 2)) continue;
    const spots = [[o.x, y1 + 1], [o.x - 1, y1 + 1], [o.x + 1, y1 + 1], [x0 - 1, o.y], [x1 + 1, o.y], [o.x, y0 - 1], [o.x, y1 + 2]];
    const free = spots.find(([x, y]) => dry(land, x, y) && !busy[y * W + x]);
    if (!free) continue;
    const names = { home: 'a house', tavern: 'the tavern', smithy: 'the workshop', church: 'the chapel', shop: 'the shop', tower: 'the tower' };
    doorways.push(build.add('door', free[0], free[1], { name: names[room], to: { type: 'inside', room, key: `${o.x},${o.y}` } }));
    busy[free[1] * W + free[0]] = 1;
  }
}
// Buildings are full size, so whatever was standing where their walls now go has to step outside.
// Doors go to the front of their house; loose scenery that would poke through a roof is taken away.
function tidy(land) {
  const house = o => o.kind === 'deco' && o.m.startsWith('building_') && sizeOf(o.m);
  for (const o of land.obj) if (house(o)) o.size = house(o)[1];   // however it was put there, it is full size
  const walls = new Map(), busy = taken(land), gone = new Set();
  for (const o of land.obj) if (house(o)) for (const [i, j] of footprint(o)) walls.set(j * W + i, o);
  for (const o of land.obj) {
    const h = walls.get(o.y * W + o.x);
    if (!h || house(o)) continue;
    if (o.kind === 'deco') { gone.add(o); continue; }
    let from = [o.x, o.y];
    if (o.kind === 'door') {   // the doorway belongs in front of the drawn door
      const [fx, fy] = [[0, 1], [1, 0], [0, -1], [-1, 0]][(h.turn || 0) % 4];
      let x = h.x, y = h.y;
      while (walls.get(y * W + x) === h) { x += fx; y += fy; }
      from = [x, y];
    }
    search: for (let r = 0; r < 24; r++) for (let dy = r; dy >= -r; dy--) for (let dx = -r; dx <= r; dx++) {
      const x = from[0] + dx, y = from[1] + dy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !dry(land, x, y) || walls.has(y * W + x) || busy[y * W + x]) continue;
      Object.assign(o, { x, y, hx: x, hy: y, px: x, py: y }); busy[y * W + x] = 1;
      break search;
    }
  }
  if (gone.size) land.obj = land.obj.filter(o => !gone.has(o));
  return land;
}
// two to a house at the most: each person takes the nearest home with a bed to spare
function bunk(doorways, x, y, beds) {
  let best = null, far = 40;
  for (const d of doorways) { const n = Math.hypot(d.x - x, d.y - y); if (n < far && (beds.get(d) || 0) < 2) { best = d; far = n; } }
  if (best) beds.set(best, (beds.get(best) || 0) + 1);
  return best;
}
const homeDoors = obj => obj.filter(o => o.kind === 'door' && o.to.room === 'home');
// where the folk of a land live, and how many of them
const folkSpots = (world, towns) => [
  ...NAMES.map((n, i) => { const list = world.type === 'random' ? HOMES.filter(([x, y]) => safe(x, y)) : HOMES; return list[i % list.length]; }),
  ...towns.flatMap(t => Array(t.city ? 16 : 6).fill([t.x, t.y])),
];
function lodge(land, world) {
  const build = builder(land.obj), doorways = homeDoors(land.obj), beds = new Map(), busy = taken(land);
  for (const o of land.obj) busy[o.y * W + o.x] = 1;   // no cottage goes up on top of a hare
  for (const [x, y] of [START, [OX + 22, OY + 17]]) for (let j = y - 3; j <= y + 3; j++) for (let i = x - 3; i <= x + 3; i++) busy[j * W + i] = 1;   // nor where you wake
  const plot = (x, y) => { for (let j = y - 3; j <= y + 5; j++) for (let i = x - 4; i <= x + 4; i++) if (!dry(land, i, j) || busy[j * W + i] || land.map[j][i] === 'path') return false; return true; };
  let n = 0;
  for (const [cx, cy] of folkSpots(world, land.towns)) {
    if (bunk(doorways, cx, cy, beds)) continue;
    search: for (let r = 4; r < 36; r++) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if ((Math.abs(x - cx) === r || Math.abs(y - cy) === r) && plot(x, y)) {
      R.door(build, x, y, 2.4, ['building_home_A_blue', 'building_home_B_green', 'building_home_A_red', 'shroomhouse'][n++ % 4], 'home');
      const made = land.obj[land.obj.length - 1];
      for (const o of [made, land.obj[land.obj.length - 2]]) for (const [i, j] of footprint(o)) busy[j * W + i] = 1;
      busy[made.y * W + made.x] = 1; doorways.push(made); beds.set(made, 1);
      break search;
    }
  }
}
// herbs to gather, each on the ground it likes
function sow(land, seed, n) {
  const rnd = R.numbers(seed + ' herbs'), busy = taken(land), build = builder(land.obj);
  for (let k = 0; n > 0 && k < n * 40; k++) {
    const x = 3 + (rnd() * (W - 6) | 0), y = 3 + (rnd() * (H - 6) | 0), ground = land.map[y][x];
    const fits = Object.entries(HERBS).filter(([, h]) => h[3].includes(ground));
    if (!fits.length || busy[y * W + x]) continue;
    const [id] = fits[rnd() * fits.length | 0];
    build.add('h_' + id, x, y, { flat: true }); busy[y * W + x] = 1; n--;
    for (let c = 0; c < 2; c++) { const i = x + (rnd() * 5 | 0) - 2, j = y + (rnd() * 5 | 0) - 2; if (dry(land, i, j) && land.map[j][i] === ground && !busy[j * W + i]) { build.add('h_' + id, i, j, { flat: true }); busy[j * W + i] = 1; } }
  }
}
// no world goes without a herb: any that found no ground of its own takes root in the grass
function everyHerb(land, seed) {
  const rnd = R.numbers(seed + ' rare'), busy = taken(land), build = builder(land.obj);
  for (const id of Object.keys(HERBS)) {
    let n = 6 - land.obj.filter(o => o.kind === 'h_' + id).length;
    for (let k = 0; n > 0 && k < 6000; k++) { const x = 3 + (rnd() * (W - 6) | 0), y = 3 + (rnd() * (H - 6) | 0); if (land.map[y][x] === 'grass' && !busy[y * W + x]) { build.add('h_' + id, x, y, { flat: true }); busy[y * W + x] = 1; n--; } }
  }
}
// woods of different sorts: each stretch of country grows its own kind
const WOODS = {
  grass: [['veg_oak', 3], ['veg_birch', 3.2], ['veg_blossom', 2.6], ['veg_redwood', 5], ['veg_maple', 3], ['veg_oak', 2.4]],
  bog: [['veg_willow', 3.2]], sand: [['veg_palm', 3.2], ['veg_cactus', 1.6]], snow: [['veg_snowpine', 3.4]], dirt: [['veg_maple', 2.6], ['veg_dead', 2.6]], stone: [['veg_snowpine', 2.6]], ash: [['veg_dead', 2.8]],
};
function afforest(land, seed, groves, keepOut) {
  const rnd = R.numbers(seed + ' woods'), busy = taken(land), build = builder(land.obj), wanted = new Uint8Array(W * H);
  for (const o of land.obj) if (o.kind !== 'deco') for (let j = o.y - 2; j <= o.y + 2; j++) for (let i = o.x - 2; i <= o.x + 2; i++) if (i >= 0 && j >= 0 && i < W && j < H) wanted[j * W + i] = 1;
  for (let g = 0; g < groves; g++) {
    const cx = 8 + (rnd() * (W - 16) | 0), cy = 8 + (rnd() * (H - 16) | 0), ground = land.map[cy][cx], sorts = WOODS[ground];
    if (!sorts) continue;
    // neighbours agree: the sort of wood goes by where in the country you are
    const [m, size] = sorts[Math.abs(Math.floor(cx / 90) * 7 + Math.floor(cy / 70) * 3 + (rnd() < 0.15 ? 1 : 0)) % sorts.length];
    for (let t = 0; t < 16; t++) {
      const x = cx + (rnd() * 15 | 0) - 7, y = cy + (rnd() * 13 | 0) - 6;
      if (!dry(land, x, y) || land.map[y][x] !== ground || busy[y * W + x] || wanted[y * W + x] || safe(x, y, keepOut)) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => busy[(y + b) * W + x + a] || land.map[y + b][x + a] === 'path')) continue;
      build.deco(m, x, y, size * (0.75 + rnd() * 0.55), rnd() * 4 | 0); busy[y * W + x] = 1;
    }
  }
}
// waystones to the realms stand by the first village; caves open all over the land
function doors(land) {
  const towns = R.settle({ map: land.map, list: land.obj,
    add: (kind, x, y, more) => { const o = { id: land.obj.length, kind, x, y, hx: x, hy: y, px: x, py: y, gone: 0, hp: BEASTS[kind] ? BEASTS[kind].hp : 0, angry: false, ...more }; land.obj.push(o); return o; },
    deco(m, x, y, size, turn = 0) { return this.add('deco', x, y, { m, size, turn }); } },
    { W, H, footprint, keeps: o => !!(BEASTS[o.kind] && BEASTS[o.kind].boss) || (o.kind !== 'deco' && !BEASTS[o.kind] && !NODES[o.kind]) }, SAFE);
  // your own house, at the edge of Gravemere
  const busy = new Uint8Array(W * H);
  for (const o of land.obj) for (const [i, j] of footprint(o)) busy[j * W + i] = 1;
  const clear = (x, y) => { for (let j = y - 3; j <= y + 4; j++) for (let i = x - 3; i <= x + 3; i++) if (busy[j * W + i] || ['water', 'wall', 'lava'].includes(land.map[j][i])) return false; return true; };
  const [mx, my] = at(44, 40);
  search: for (let r = 0; r < 40; r++) for (let y = my - r; y <= my + r; y++) for (let x = mx - r; x <= mx + r; x++) if (x > 6 && y > 6 && clear(x, y)) {
    R.door({ add: (kind, i, j, more) => land.obj.push({ id: land.obj.length, kind, x: i, y: j, hx: i, hy: j, px: i, py: j, gone: 0, hp: 0, ...more }), deco: (m, i, j, size, turn) => land.obj.push({ id: land.obj.length, kind: 'deco', m, size, turn, x: i, y: j, hx: i, hy: j, px: i, py: j, gone: 0, hp: 0 }) }, x, y, 3, 'building_home_A_blue', 'house');
    // the carpenter waits by your door
    land.obj.push({ id: land.obj.length, kind: 'carpenter', x: x + 3, y: y + 3, hx: x + 3, hy: y + 3, px: x + 3, py: y + 3, gone: 0, hp: 0 });
    break search;
  }
  R.connect(land.map, land.obj, { W, H, footprint, start: START, stands: standsStill });
  land.obj.forEach((o, i) => o.id = i);
  land.towns = towns; land.places = [...land.places, ...towns.map(t => [t.x, t.y, t.name])];
  const free = (x, y, gap) => x > 3 && y > 3 && x < W - 4 && y < H - 4 && !['water', 'wall', 'lava'].includes(land.map[y][x]) && !land.obj.some(o => !BEASTS[o.kind] && Math.abs(o.x - x) <= gap && Math.abs(o.y - y) <= gap);
  const add = (kind, x, y, more) => land.obj.push({ id: land.obj.length, kind, x, y, hx: x, hy: y, px: x, py: y, gone: 0, hp: 0, ...more });
  const near = (cx, cy, kind, more) => { for (let r = 0; r < 30; r++) for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (free(x, y, 1)) return add(kind, x, y, more); };
  Object.entries(R.REALMS).forEach(([theme, t], i) => near(SX.to[50] + i * 4, SY.to[43], 'portal', { to: { type: 'realm', theme }, name: `Waystone to ${t.name}` }));
  near(...at(66, 38), 'cave', { to: { type: 'deep', depth: 1 }, name: 'the Deep' });
  for (const [x, y] of [[140, 60], [40, 150], [250, 120], [400, 90], [330, 300], [120, 320], [480, 320]]) near(...at(x, y), 'cave', { to: { type: 'deep', depth: 1 }, name: 'the Deep' });
  near(SX.to[60], SY.to[41], 'wizard'); near(SX.to[60] + 2, SY.to[41], 'cauldron');
}
const cleanZone = z => z && z.type === 'wild' ? { type: 'wild', x: z.x | 0, y: z.y | 0 } : z && z.type === 'realm' && R.REALMS[z.theme] ? { type: 'realm', theme: z.theme }
  : z && z.type === 'deep' ? { type: 'deep', depth: Math.max(1, Math.min(999, z.depth | 0)) } : z && z.type === 'inside' ? { type: 'inside', room: String(z.room), key: String(z.key).slice(0, 12) }
  : z && (z.type === 'sea' || z.type === 'house') ? { type: z.type } : { type: 'home' };
const zoneName = z => z.type === 'wild' ? `Far lands ${z.x}, ${z.y}` : z.type === 'realm' ? R.REALMS[z.theme].name : z.type === 'deep' ? `The Deep, floor ${z.depth}` : z.type === 'sea' ? 'The Open Sea' : z.type === 'house' ? 'Your house' : z.type === 'inside' ? ({ tavern: 'The tavern', smithy: 'The smithy', church: 'The chapel', shop: 'The shop', tower: 'The tower' }[z.room] || 'A house') : 'Gravemere';
// a land is made when you get there and forgotten when you leave; the same place always comes out the same
// most of what was here is gone: [share kept, never fewer than this of any one sort]
const KEEP = { beast: [0.4, 7], node: [0.55, 8], herb: [0.3, 5], scenery: [0.3, 0] };
const LITTER = /^(veg_|tree|rock_|sack|barrel|crate|resource_|gravestone|pumpkin|skull|tent|flag)/;
function thin(obj) {
  const sorts = new Map();
  for (const o of obj) {
    const sort = BEASTS[o.kind] ? (BEASTS[o.kind].boss ? null : 'beast') : NODES[o.kind] ? (o.kind.startsWith('h_') ? 'herb' : 'node') : o.kind === 'deco' && LITTER.test(o.m) ? 'scenery' : null;
    if (!sort) continue;
    const key = sort + ' ' + (o.kind === 'deco' ? '' : o.kind);
    (sorts.get(key) || sorts.set(key, []).get(key)).push(o);
  }
  const gone = new Set();
  const lot = o => ((o.x * 73856093 ^ o.y * 19349663) >>> 0) % 9973;
  for (const [key, list] of sorts) {
    const [share, least] = KEEP[key.split(' ')[0]];
    list.sort((a, b) => lot(a) - lot(b));
    for (const o of list.slice(Math.max(least, Math.ceil(list.length * share)))) gone.add(o);
  }
  const left = obj.filter(o => !gone.has(o));
  left.forEach((o, i) => o.id = i);
  return left;
}
function makeLand(world, zone, level = 0) {
  const land = fullLand(world, zone, level);
  land.obj = thin(land.obj);
  return land;
}
function fullLand(world, zone, level = 0) {
  const seed = `${world.type}:${world.seed || ''}:${zone.type}:${zone.x || 0},${zone.y || 0}:${zone.theme || zone.key || ''}:${zone.depth || 0}`;
  const tk = safeBoxes => ({ W, H, footprint, NODES, BEASTS, maker, stands: standsStill, safe: (x, y) => safe(x, y, safeBoxes) });
  if (zone.type === 'wild') {
    const camp = [[W / 2 - 12 | 0, H / 2 - 8 | 0, 25, 17]], land = R.wild(seed, tk(camp)), mult = 1 + Math.min(3, (Math.abs(zone.x) + Math.abs(zone.y)) * 0.22);
    for (const o of land.obj) if (BEASTS[o.kind]) o.mult = mult;
    openUp(land); afforest(land, seed, 420, camp); sow(land, seed, 130); tidy(land);
    R.connect(land.map, land.obj, { W, H, footprint, start: land.start, stands: standsStill }); land.obj.forEach((o, i) => o.id = i);
    return { ...land, safe: camp };
  }
  if (zone.type === 'realm') {
    const camp = [[16, 79, 17, 13]], land = R.realm(seed, tk(camp), zone.theme);
    for (const o of land.obj) if (BEASTS[o.kind]) o.mult = R.REALMS[zone.theme].mult;
    tidy(land);
    return { ...land, safe: camp };
  }
  if (zone.type === 'deep') return { ...R.deep(seed, tk([]), zone.depth), safe: [] };
  if (zone.type === 'inside' || zone.type === 'house') {
    const land = R.interior(seed, tk([]), zone.type === 'house' ? 'house' : zone.room, [HOUSES[level].w, HOUSES[level].h]);
    return { ...land, safe: [[0, 0, W, H]] };
  }
  if (zone.type === 'sea') {
    const land = R.sea(seed, tk([]));
    for (const o of land.obj) if (BEASTS[o.kind] && BEASTS[o.kind].swims) o.swims = true;
    openUp(land); sow(land, seed, 60); tidy(land); land.obj.forEach((o, i) => o.id = i);
    return { ...land, safe: land.boxes };
  }
  // building the home land takes a moment, so it is built once and copied each time you come back
  const key = world.type + ':' + (world.seed || '');
  if (!homes.has(key)) { if (homes.size > 1) homes.delete(homes.keys().next().value); homes.set(key, homeLand(world, seed)); }
  const h = homes.get(key);
  return { ...h, map: h.map.map(r => r.slice()), obj: h.obj.map(o => ({ ...o })), places: [...h.places] };
}
const homes = new Map();
// no house may be built over the spot where you wake up
function wakingRoom(land) {
  const spots = [START, [OX + 22, OY + 17]], near = o => o.kind === 'deco' && o.m.startsWith('building_') && sizeOf(o.m)
    && footprint({ ...o, size: sizeOf(o.m)[1] }).some(([i, j]) => spots.some(([x, y]) => Math.abs(i - x) <= 2 && Math.abs(j - y) <= 2));
  land.obj = land.obj.filter(o => !near(o));
  land.obj.forEach((o, i) => o.id = i);
  return land;
}
function homeLand(world, seed) {
  const land = wakingRoom(spread(world.type === 'random' ? rolled(world.seed) : handMade()));
  doors(land);
  openUp(land); lodge(land, world);
  afforest(land, seed, 1100, [...SAFE, ...land.towns.map(t => t.box)]); sow(land, seed, 420); everyHerb(land, seed); tidy(land);
  R.connect(land.map, land.obj, { W, H, footprint, start: START, stands: standsStill });
  R.connect(land.map, land.obj, { W, H, footprint, start: [OX + 22, OY + 17], stands: standsStill });   // and from the bed you wake in
  land.obj.forEach((o, i) => o.id = i);
  return { ...land, safe: [...SAFE, ...land.towns.map(t => t.box)], start: START };
}
// go somewhere else. `at` is where you want to arrive, or nothing for the land's usual way in
function travel(s, zone, at) {
  zone = cleanZone(zone);
  const land = makeLand(s.world, zone, s.house.level);
  Object.assign(s, { zone, map: land.map, obj: land.obj, places: land.places, safe: land.safe, towns: land.towns || [], room: land.room || null });
  s.p.boat = zone.type === 'sea'; s.p.ashore = null;
  remount(s);   // indoors you go on foot; step outside and you are back in the saddle
  for (const o of s.obj) if (o.mult) o.hp = statsOf(o).hp;
  if (zone.type === 'home') {
    const built = s.built; s.built = [];
    for (const [type, x, y, turn] of built) if (BUILDS[type]) place(s, type, x, y, turn);
    addFolk(s);
  }
  if (zone.type === 'house') {
    const decor = s.decor; s.decor = [];
    for (const [type, x, y, turn] of decor) if (BUILDS[type]) {
      // anything that no longer fits the room goes back into storage as what it was made of
      if (inRoom(s.room, x, y)) place(s, type, x, y, turn); else for (const [item, n] of Object.entries(BUILDS[type].need)) for (let k = 0; k < n; k++) s.chest.push(item);
    }
  }
  if (zone.type === 'home') showHouse(s);
  if (zone.type === 'sea') { townsfolk(s); settle(s); }
  if (zone.type === 'inside' && zone.room === 'home') {   // whoever lives here, home for the night
    (isNight(s) ? s.guests || [] : []).forEach((g, i) => { folk(s, land.room.x + 3 + i * 3, land.room.y + 4, g.seed, g.people); s.obj[s.obj.length - 1].name = g.name; });
  } else if (zone.type === 'inside') for (let i = 0; i < land.keepers; i++) folk(s, land.room.x + 3 + (i * 4) % (land.room.w - 5), land.room.y + 4 + (i % 2) * 3, i * 7 + zone.key.length + +zone.key.split(',')[0], ['human', 'gnome', 'elf'][(i + +zone.key.split(',')[0]) % 3]);
  filled.delete(s.obj);
  let [x, y] = at || land.start;
  const open = (i, j) => !solid(s, i, j, s.p.boat) && findPath(s, { x: i, y: j, swims: s.p.boat }, { x: land.start[0], y: land.start[1] }, true) !== null;
  for (let r = 0; r < 60 && !open(x, y); r++) {
    const [cx, cy] = at || land.start;
    search: for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i++) if (open(i, j)) { x = i; y = j; break search; }
  }
  Object.assign(s.p, { x, y, px: x, py: y, path: [], target: null, doing: null });
  Object.assign(s.pal, { x, y, px: x, py: y });
  if (zone.type === 'deep') { s.deepest = Math.max(s.deepest, zone.depth); progress(s, 'deep', zone.depth); }
  if (zone.type === 'wild' && !s.seen.includes(`${zone.x},${zone.y}`)) { s.seen.push(`${zone.x},${zone.y}`); progress(s, 'lands'); }
}
// stepping through a door
function enter(s, o) {
  let to = o.to, at;
  if (to.type === 'up') { to = s.from ? s.from.zone : { type: 'home' }; at = s.from && s.from.at; }
  else if (['deep', 'inside', 'house', 'sea'].includes(to.type) && !['deep', 'inside', 'house', 'sea'].includes(s.zone.type)) s.from = { zone: s.zone, at: [s.p.x, s.p.y] };
  if (to.type === 'home' && s.zone.type === 'sea' && s.from) { to = s.from.zone; at = s.from.at; }
  s.guests = o.residents || [];
  travel(s, to, at);
  say(s, `You arrive in ${zoneName(s.zone)}.`, 'travel');
}
// walking off the side of a land takes you into the next one
function crossing(s) {
  const p = s.p, z = s.zone;
  if (z.type !== 'home' && z.type !== 'wild') return false;
  if (p.path.length) return false;
  const dx = p.x <= 1 ? -1 : p.x >= W - 2 ? 1 : 0, dy = dx ? 0 : p.y <= 1 ? -1 : p.y >= H - 2 ? 1 : 0;
  if (!dx && !dy) return false;
  const x = (z.x || 0) + dx, y = (z.y || 0) + dy;
  travel(s, x || y ? { type: 'wild', x, y } : { type: 'home' }, [dx < 0 ? W - 5 : dx > 0 ? 4 : p.x, dy < 0 ? H - 5 : dy > 0 ? 4 : p.y]);
  say(s, `You stumble into ${zoneName(s.zone)}.`, 'travel');
  return true;
}

// a beast's strength where it lives: tougher far from home and deeper down
function statsOf(m) {
  const b = BEASTS[m.kind];
  const k = (m.mult || 1) * (m.surge || 1);
  if (k === 1) return b;
  return { ...b, hp: Math.round(b.hp * k), hit: Math.round(b.hit * Math.sqrt(k)), def: Math.round(b.def * Math.sqrt(k)), xp: Math.round(b.xp * k), coins: Math.round(b.coins * k) };
}

// the world grows with you: past the early levels, and with every errand, beasts toughen
const threat = s => Math.round((1 + Math.min(1.5, Math.max(0, Math.max(lv(s, 'Fighting'), lv(s, 'Ranged'), lv(s, 'Magic')) - 8) * 0.035 + (s.errands || 0) * 0.04)) * 20) / 20;

// ---------- errands: after the story, there is always something next ----------
function newErrand(s) {
  const n = s.errands + 1, strength = Math.max(lv(s, 'Fighting'), lv(s, 'Ranged'), lv(s, 'Magic'));
  const fair = Object.keys(BEASTS).filter(k => !BEASTS[k].boss && BEASTS[k].hit <= 8 + strength * 1.3);
  const nodes = Object.values(NODES).filter(n => n.tool).filter(v => lv(s, v.skill) >= v.level);
  const kinds = ['slay', 'gather', 'deep', 'slay', 'lands', 'gather', 'boss'];
  const type = kinds[s.errands % kinds.length];
  if (type === 'slay') { const kind = any(fair.slice(-9)); return { type, kind, need: 5 + (Math.random() * 6 | 0), have: 0, n }; }
  if (type === 'gather') { const node = any(nodes.slice(-6)); return { type, kind: node.item, need: 6 + (Math.random() * 6 | 0), have: 0, n }; }
  if (type === 'deep') return { type, need: s.deepest + 1, have: s.deepest, n };
  if (type === 'lands') return { type, need: 1, have: 0, n };
  const boss = any(strength >= 30 ? ['boneking', 'tyrant', 'drake', 'deepone'] : strength >= 18 ? ['boneking', 'treant', 'tyrant'] : ['gulper', 'chief', 'boneking']);
  return { type, kind: boss, need: 1, have: 0, n };
}
function errandText(s) {
  const e = s.errand;
  if (!e) return 'The roads are quiet for a moment.';
  const done = `(${Math.min(e.have, e.need)}/${e.need})`;
  return e.type === 'slay' ? `Defeat ${e.need} ${BEASTS[e.kind].name}, wherever you find them. ${done}` : e.type === 'gather' ? `Gather ${e.need} ${ITEMS[e.kind].name}. ${done}`
    : e.type === 'deep' ? `Reach floor ${e.need} of the Deep. Caves lead down.` : e.type === 'lands' ? 'Find a land you have never seen: walk off the edge of the map.'
    : `Bring down ${BEASTS[e.kind].name}.`;
}
function progress(s, type, what) {
  const e = s.errand;
  if (s.quest !== END || !e || e.type !== type) return;
  if (type === 'deep') e.have = Math.max(e.have, what);
  else if (type === 'lands' || what === e.kind) e.have++;
  else return;
  if (e.have < e.need) return;
  const coins = 60 + e.n * 15;
  s.p.coins += coins; s.errands++;
  for (const skill of [classOf(s).skill, 'Vigour']) gain(s, skill, 120 + e.n * 40);
  say(s, `The deed is done. ${coins} coins.`, 'level');
  if (e.n % 4 === 0) loot(s, any(gearOfTier(Math.min(4, 2 + (e.n / 8 | 0)))), 'Errand reward');
  s.errand = newErrand(s);
}

function newGame(world) {
  world = cleanWorld(world);
  const land = makeLand(world, { type: 'home' });
  const s = {
    world, zone: { type: 'home' }, map: land.map, obj: land.obj, places: land.places, safe: land.safe, seen: [], deepest: 0, from: null, errand: null, errands: 0, towns: land.towns, room: null, house: { level: 0, owed: 0, asked: false }, decor: [], used: {}, sold: [], onFoot: false, known: {}, buffs: {}, guests: [],
    p: { x: OX + 22, y: OY + 17, px: OX + 22, py: OY + 17, hp: 23, coins: 20, weapon: null, head: null, armor: null, cape: null, shield: null, steed: null, path: [], target: null, wait: 0, boat: false, mount: null, ashore: null },
    xp: Object.fromEntries(SKILLS.map(s => [s, s === 'Vigour' ? xpFor(3) : 0])),
    bag: ['hatchet', 'pick', 'rod'], chest: [], quest: 0, count: 0, time: 0, events: [], hits: [], built: [], home: null, boons: [], food: [], rested: 0,
    look: null, bounty: null, bounties: 0, pal: { x: OX + 21, y: OY + 17, px: OX + 21, py: OY + 17 },
  };
  addFolk(s);
  showHouse(s);
  return s;
}
// a hero's chosen looks, with anything odd put right (other players send these too)
const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
const oneOf = (v, list) => list.includes(v) ? v : list[0];
const HAIRS = ['short', 'crew', 'sidepart', 'slick', 'pompadour', 'shaggy', 'manbun', 'curls', 'tuft', 'mohawk', 'none', 'bald', 'pixie', 'bob', 'long', 'flowing', 'ponytail', 'pigtails', 'braids', 'sidebraid', 'bun', 'buns'];
const BEARDS = ['none', 'stubble', 'moustache', 'goatee', 'short', 'full', 'long', 'braided', 'forked'];
// ---------- faces: sliders run from -1 to 1 ----------
const FACE_SLIDERS = ['width', 'length', 'jaw', 'chin', 'cheeks', 'eyeSize', 'eyeGap', 'eyeHeight', 'browTilt', 'browThick', 'nose', 'noseWide', 'mouth', 'smile', 'ears'];
const SKINS = ['#f0c090', '#ffdcbc', '#e0a878', '#c08050', '#8d5a3a', '#5e3a28', '#a8d08a', '#b9c4ff'];
const EYES = ['#3a2418', '#2f6fd0', '#2f8a4a', '#8a5a20', '#7a48c0', '#5a6a78'];
const FACE_STYLES = { eyes: ['round', 'big', 'sharp', 'sleepy'], noseStyle: ['button', 'round', 'pointed', 'long'], mouthStyle: ['smile', 'grin', 'open', 'lips'], extra: ['none', 'freckles', 'blush', 'scar', 'paint', 'glasses', 'patch'] };
const FACES = {
  round: { width: 0.3, length: -0.4, jaw: 0.2, chin: -0.3, cheeks: 0.7 }, oval: { width: 0, length: 0, jaw: 0, chin: 0, cheeks: 0 },
  square: { width: 0.3, length: 0, jaw: 1, chin: 0.2, cheeks: -0.2 }, heart: { width: 0.2, length: 0, jaw: -0.8, chin: 0.5, cheeks: 0.4 },
  long: { width: -0.5, length: 0.8, jaw: 0, chin: 0.3, cheeks: -0.4 }, strong: { width: 0.4, length: 0.4, jaw: 0.6, chin: 1, cheeks: -0.5 },
};
function cleanFace(f = {}) {
  const out = { skin: hex(f.skin, SKINS[0]), eyeColor: hex(f.eyeColor, EYES[0]) };
  for (const k of FACE_SLIDERS) out[k] = Math.round(Math.max(-1, Math.min(1, +f[k] || 0)) * 10) / 10;
  if (f.smile === undefined) out.smile = 0.6;
  for (const [k, list] of Object.entries(FACE_STYLES)) out[k] = oneOf(f[k], list);
  return out;
}
const PALS = ['gnome', 'elf', 'fox', 'cat', 'dog', 'dragon', 'owl', 'slime', 'wisp', 'none'];
const PAL_HATS = ['none', 'redcap', 'bluecap', 'greencap', 'flowers', 'strawhat', 'partyhat', 'wizardhat'];
function cleanLook(l = {}) {
  const people = oneOf(l.people, PEOPLES);
  return {
    body: oneOf(l.body, ['male', 'female']), skirt: !!l.skirt,
    name: String(l.name || 'Hero').replace(/[^\p{L}\p{N} _'-]/gu, '').slice(0, 16) || 'Hero',
    people, outfit: oneOf(l.outfit, ['ranger', 'hooded', 'knight', 'mage', 'barbarian']),
    hair: oneOf(l.hair, HAIRS), hat: l.hat !== false,
    // older saves only said whether there was a beard at all
    beard: typeof l.beard === 'string' ? oneOf(l.beard, BEARDS) : l.beard ? (people === 'gnome' ? 'long' : 'full') : 'none',
    hairColor: hex(l.hairColor, '#6b4a2e'), dye: hex(l.dye, '#ffffff'), pal: oneOf(l.pal, PALS),
    palName: String(l.palName || '').replace(/[^\p{L}\p{N} _'-]/gu, '').slice(0, 14), palColor: hex(l.palColor, '#ffffff'), palHat: oneOf(l.palHat, PAL_HATS), palSize: Math.round(Math.max(-1, Math.min(1, +l.palSize || 0)) * 10) / 10,
    face: cleanFace(l.face || {}),
    decay: Math.round(Math.max(0, Math.min(10, +l.decay || 0))),
  };
}
// ---------- your homestead ----------
// a spot for furniture: on the floor, and clear of the doorway
const inRoom = (r, x, y) => x > r.x && y > r.y && x < r.x + r.w - 1 && y < r.y + r.h - 1 && !(Math.abs(x - (r.x + (r.w >> 1))) <= 1 && y >= r.y + r.h - 3);
function canBuild(s, type, x, y, turn = 0) {
  const b = BUILDS[type];
  if (!b) return 'Unknown';
  if (b.indoor ? s.zone.type !== 'house' : s.zone.type !== 'home') return b.indoor ? 'Furniture belongs inside your house.' : 'You can only build in your home land.';
  if (b.indoor) {
    if (!inRoom(s.room, x, y)) return 'Keep it inside the room and clear of the door.';
    if ((!b.flat && (solid(s, x, y) || (s.p.x === x && s.p.y === y))) || s.obj.some(t => t.kind !== 'gone' && !!t.flat === !!b.flat && t.x === x && t.y === y)) return 'Something is in the way.';
    return '';
  }
  const o = { kind: b.kind, built: type, m: b.m, size: b.size, x, y, turn };
  if (dist(s.p, o) > 7) return 'Too far away: stand closer.';
  if (s.built.length >= 200) return 'You have built as much as the land allows.';
  for (const [i, j] of footprint(o)) {
    if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1 || ['path', 'water', 'lava', 'wall'].includes(s.map[j][i]) || safe(i, j, s.safe)) return 'Build on open ground, away from paths and villages.';
    if (solid(s, i, j) || (s.p.x === i && s.p.y === j) || s.obj.some(m => BEASTS[m.kind] && m.gone <= s.time && m.x === i && m.y === j)) return 'Something is in the way.';
    if (s.obj.some(t => !mobile(t) && !['deco', 'build'].includes(t.kind) && !t.built && Math.abs(t.x - i) <= 1 && Math.abs(t.y - j) <= 1)) return 'Too close to something you need to reach.';
  }
  return '';
}
function place(s, type, x, y, turn = 0) {
  const b = BUILDS[type];
  s.obj.push({ id: s.obj.length, kind: b.kind, built: type, m: b.m, size: b.size, f: b.f, flat: b.flat, turn, x, y, hx: x, hy: y, px: x, py: y, gone: 0, hp: 0 });
  (b.indoor ? s.decor : s.built).push([type, x, y, turn]);
  filled.delete(s.obj);
}
function build(s, type, x, y, turn = 0) {
  const why = canBuild(s, type, x, y, turn);
  if (why) { say(s, why, 'warn'); return false; }
  const need = Object.entries(BUILDS[type].need);
  if (need.some(([i, n]) => has(s, i) < n)) { say(s, `You need ${need.map(([i, n]) => `${n} ${ITEMS[i].name}`).join(' and ')}.`, 'warn'); return false; }
  for (const [i, n] of need) take(s, i, n);
  place(s, type, x, y, turn);
  s.p.path = []; s.p.target = null; s.p.doing = { what: 'forge', x, y, until: s.time + 0.9 };
  return true;
}
function demolish(s, id) {
  const o = s.obj[id];
  if (!o || !o.built || dist(s.p, o) > 7) return false;
  const list = BUILDS[o.built].indoor ? s.decor : s.built, i = list.findIndex(([t, x, y]) => t === o.built && x === o.x && y === o.y);
  list.splice(i, 1);
  for (const [item, n] of Object.entries(BUILDS[o.built].need)) for (let k = 0; k < (BUILDS[o.built].indoor ? n : Math.floor(n / 2)) && s.bag.length < BAG; k++) s.bag.push(item);
  o.kind = 'gone'; delete o.built; s.p.target = null;
  filled.delete(s.obj);
  return true;
}

// only your progress is kept; also takes a save from the first, smaller Gravemere
function pack(s) {
  const p = s.p;
  return { v: 2, spread: 1, known: s.known, buffs: Object.fromEntries(Object.entries(s.buffs).filter(([, t]) => t > s.time).map(([k, t]) => [k, t - s.time])), world: s.world, zone: s.zone, from: s.from, seen: s.seen, deepest: s.deepest, errand: s.errand, errands: s.errands, p: { x: p.x, y: p.y, hp: p.hp, coins: p.coins, ...Object.fromEntries(SLOTS.map(k => [k, p[k]])) }, xp: s.xp, bag: s.bag, chest: s.chest, quest: s.quest, count: s.count, look: s.look, bounty: s.bounty, bounties: s.bounties, built: s.built, house: s.house, decor: s.decor, used: s.used, sold: s.sold, onFoot: s.onFoot, mount: p.mount, boat: p.boat, home: s.home, boons: s.boons, food: s.food.map(f => [f.id, f.until - s.time]), rested: Math.max(0, s.rested - s.time), day: s.time % DAY };
}
function restore(d) {
  const s = newGame(d.world), dx = d.v === 2 ? 0 : OX, dy = d.v === 2 ? 0 : OY;
  s.time = d.day || 0;
  const small = !d.spread, moved = (x, y) => small ? at(x, y) : [x, y];
  for (const [type, x, y, turn] of d.built || []) if (BUILDS[type]) place(s, type, ...moved(x, y), turn);
  s.seen = Array.isArray(d.seen) ? d.seen.slice(0, 2000) : []; s.deepest = d.deepest | 0; s.errands = d.errands | 0; s.errand = d.errand && (!d.errand.kind || BEASTS[d.errand.kind] || ITEMS[d.errand.kind]) ? d.errand : null;
  const h = d.house || {};
  s.house = { level: Math.max(0, Math.min(HOUSES.length - 1, h.level | 0)), owed: Math.max(0, h.owed | 0), asked: !!h.asked }; showHouse(s);
  s.decor = (d.decor || []).filter(([t]) => BUILDS[t]);
  s.from = d.from && d.from.at ? { zone: cleanZone(d.from.zone), at: cleanZone(d.from.zone).type === 'home' ? moved(...d.from.at) : d.from.at } : null;
  if (cleanZone(d.zone).type !== 'home') travel(s, d.zone);
  s.home = Array.isArray(d.home) ? moved(...d.home) : d.home || null;
  s.known = {}; for (const [id, list] of Object.entries(d.known || {})) if (NATURE[id]) s.known[id] = list.filter(k => NATURE[id].includes(k));
  s.buffs = {}; for (const [k, left] of Object.entries(d.buffs || {})) if (PROPS[k]) s.buffs[k] = s.time + Math.min(1200, +left || 0); s.boons = (d.boons || []).filter(k => BOONS[k]); s.rested = s.time + (d.rested || 0);
  s.food = (d.food || []).filter(([id]) => ITEMS[id]).map(([id, left]) => ({ id, until: s.time + left }));
  const [x, y] = cleanZone(d.zone).type === 'home' ? moved(d.p.x + dx, d.p.y + dy) : [d.p.x + dx, d.p.y + dy];
  Object.assign(s.p, { hp: d.p.hp, coins: d.p.coins });
  for (const k of SLOTS) s.p[k] = ITEMS[d.p[k]] ? d.p[k] : null;
  // if something now stands where you were, you start in the village square instead
  s.p.boat = !!d.boat && x >= 0 && y >= 0 && x < W && y < H && s.map[y][x] === 'water';
  if (x >= 0 && y >= 0 && x < W && y < H && !solid(s, x, y, s.p.boat)) { Object.assign(s.p, { x, y, px: x, py: y }); Object.assign(s.pal, { x, y, px: x, py: y }); }
  Object.assign(s.xp, d.xp);
  Object.assign(s, { bag: d.bag.filter(i => ITEMS[i]), chest: d.chest.filter(i => ITEMS[i]), quest: d.quest, count: d.count, look: d.look ? cleanLook(d.look) : null, bounty: d.bounty && BEASTS[d.bounty.kind] ? d.bounty : null, bounties: d.bounties || 0 });
  for (const [id, n] of Object.entries(d.used || {})) if (ITEMS[id] && ITEMS[id].dur) s.used[id] = Math.max(0, Math.min(ITEMS[id].dur - 1, n | 0));
  s.sold = (d.sold || []).filter(e => e && ITEMS[e.id]).slice(0, 12);
  s.onFoot = !!d.onFoot;
  // mounts from before they were things you carry: they are in your satchel now (or storage)
  for (const kind of d.mounts || []) if (PRICES[kind] && !owned(s, kind + '_reins')) {
    const reins = kind + '_reins';
    if (!s.p.steed && (d.mount === kind || (d.mounts || []).length === 1 || !d.mount)) s.p.steed = reins; else (s.bag.length < BAG ? s.bag : s.chest).push(reins);
  }
  remount(s);
  return s;
}

const lv = (s, k) => level(s.xp[k]);
const fed = s => (s.food || []).reduce((n, f) => n + (f.until > s.time ? Math.round(ITEMS[f.id].heal * 0.6) : 0), 0);
const boon = (s, k) => !!s.boons && s.boons.includes(k);
const maxHp = s => 14 + lv(s, 'Vigour') * 3 + fed(s) + (boon(s, 'gulper') ? 12 : 0) + knack(s, 'vital') * 10;
const classOf = s => CLASSES[s.p.weapon ? ITEMS[s.p.weapon].cls : 'sword'];
const armorOf = s => SLOTS.reduce((n, k) => n + (s.p[k] && ITEMS[s.p[k]].armor || 0), 0) + (boon(s, 'boneking') ? 3 : 0) + (buffed(s, 'ward') ? 4 : 0);
const has = (s, item) => s.bag.filter(i => i === item).length;
const owns = (s, item) => has(s, item) + SLOTS.filter(k => s.p[k] === item).length;
const say = (s, text, type) => s.events.push({ text, type: type || 'msg' });
const give = (s, item) => { if (s.bag.length >= BAG) { say(s, 'Your satchel is full. Sell or store something.', 'warn'); return false; } s.bag.push(item); return true; };
const take = (s, item, n = 1) => { while (n--) { const i = s.bag.indexOf(item); if (i >= 0) s.bag.splice(i, 1); } };

function gain(s, skill, amount) {
  const before = lv(s, skill);
  if (s.rested > s.time) amount = Math.round(amount * 1.25);
  s.xp[skill] += amount;
  s.events.push({ type: 'xp', skill, amount });
  if (lv(s, skill) > before) say(s, `${skillName(skill)} is now level ${lv(s, skill)}!`, 'level');
}

const filled = new WeakMap();   // tiles that scenery and fixed things stand on
const mobile = o => BEASTS[o.kind] || o.kind === 'folk' || o.kind === 'gone';
function solid(s, x, y, afloat) {
  if (x < 0 || y < 0 || x >= W || y >= H) return true;
  const k = s.map[y][x];
  if (afloat ? k !== 'water' : k === 'wall' || k === 'water' || k === 'lava' || k === 'void') return true;
  let f = filled.get(s.obj);
  if (!f) { f = new Uint8Array(W * H); for (const o of s.obj) if (!mobile(o) && !o.flat) for (const [i, j] of footprint(o)) f[j * W + i] = 1; filled.set(s.obj, f); }
  return f[y * W + x] === 1;
}
// can an arrow or spell get from a to b? Walls, houses and trees stop it; water does not.
function sees(s, a, b) {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 1; i < n; i++) {
    const x = Math.round(a.x + (b.x - a.x) * i / n), y = Math.round(a.y + (b.y - a.y) * i / n);
    if (solid(s, x, y) && s.map[y][x] !== 'water' && s.map[y][x] !== 'lava') return false;
  }
  return true;
}
const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const inReach = (s, a, b, range) => range > 1 ? dist(a, b) <= range && sees(s, a, b) : near(a, b);
const near = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;

// shortest walk to a tile, or to somewhere it can be reached from (range in tiles)
// shared scratch space, so a search over a huge map allocates nothing
const came = new Int32Array(W * H), stamp = new Uint32Array(W * H), queue = new Int32Array(W * H);
const STEPS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
let search = 0;
function findPath(s, from, to, beside, range = 1, limit = W * H, keepOut) {
  search++;
  const wet = from === s.p ? s.p.boat : from === s.pal ? s.p.boat : !!from.swims;
  const start = from.y * W + from.x;
  queue[0] = start; stamp[start] = search; came[start] = -1;
  let size = 1;
  const at = { x: 0, y: 0 };
  for (let h = 0; h < size && h < limit; h++) {
    const c = queue[h], x = c % W, y = c / W | 0;
    at.x = x; at.y = y;
    if (beside ? !(x === to.x && y === to.y) && inReach(s, at, to, range) : x === to.x && y === to.y) {
      const out = [];
      for (let k = c; came[k] !== -1; k = came[k]) out.push({ x: k % W, y: k / W | 0 });
      return out.reverse();
    }
    for (const [dx, dy] of STEPS) {
      const nx = x + dx, ny = y + dy, n = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || stamp[n] === search || solid(s, nx, ny, wet) || (dx && dy && (solid(s, x + dx, y, wet) || solid(s, x, y + dy, wet))) || (keepOut && keepOut(nx, ny))) continue;
      stamp[n] = search; came[n] = c; queue[size++] = n;
    }
  }
  return null;
}
// where to tie up to step off near a place: the water you can sail to that touches land closest to it
function shore(s, x, y) {
  const p = s.p, seen = new Set([p.y * W + p.x]), q = [[p.x, p.y]];
  let best = null, far = 1e9;
  for (let h = 0; h < q.length && h < 60000; h++) {
    const [cx, cy] = q[h];
    for (const [dx, dy] of STEPS) {
      const nx = cx + dx, ny = cy + dy;
      if (!solid(s, nx, ny)) { const d = Math.hypot(nx - x, ny - y) + h * 1e-7; if (d < far) { far = d; best = { at: [cx, cy], land: [nx, ny] }; } }
      else if (!solid(s, nx, ny, true) && !seen.has(ny * W + nx)) { seen.add(ny * W + nx); q.push([nx, ny]); }
    }
    if (far < 1) break;
  }
  return best;
}
function walk(s, x, y) {
  const p = s.p;
  p.target = null; p.ashore = null;
  if (p.boat && x >= 0 && y >= 0 && x < W && y < H && s.map[y][x] !== 'water') {
    const to = shore(s, x, y);
    if (!to) return;
    p.path = findPath(s, p, { x: to.at[0], y: to.at[1] }, false) || []; p.ashore = { at: to.at, land: to.land };
    return;
  }
  p.path = findPath(s, p, { x, y }, false) || [];
}
// one step the way a movement key points; slides along whatever is in the way
function step(s, dx, dy) {
  const p = s.p;
  for (const [a, b] of [[dx, dy], [dx, 0], [0, dy]]) {
    if (!a && !b) continue;
    const x = p.x + a, y = p.y + b;
    if (p.boat ? solid(s, x, y, true) && !solid(s, x, y) : !solid(s, x, y)) return walk(s, x, y), true;
  }
  return false;
}
function stepAshore(s) {
  const p = s.p, { at, land } = p.ashore;
  p.ashore = null;
  if (p.x !== at[0] || p.y !== at[1]) return;
  if (!p.boat) remount(s);
  // your boat stays where you left it
  for (const o of s.obj) if (o.mine && o.kind === 'boat') o.kind = 'gone';
  s.obj.push({ id: s.obj.length, kind: 'boat', mine: true, x: p.x, y: p.y, hx: p.x, hy: p.y, px: p.x, py: p.y, gone: 0, hp: 0 });
  Object.assign(p, { boat: false, x: land[0], y: land[1] });
  Object.assign(s.pal, { x: p.x, y: p.y });
  filled.delete(s.obj);
}
function board(s, o) {
  const p = s.p;
  o.kind = 'gone'; filled.delete(s.obj);
  Object.assign(p, { boat: true, mount: null, x: o.x, y: o.y, px: o.x, py: o.y, path: [], target: null });
  Object.assign(s.pal, { x: o.x, y: o.y, px: o.x, py: o.y });
  say(s, 'You push off. Click water to row, or land to step ashore.', 'travel');
}
// ---------- your house grows: bring the makings, then pay off the work in your own time ----------
const HOUSES = [
  { name: 'Cosy cottage', w: 11, h: 9, m: 'building_home_A_blue', size: 2.4 },
  { name: 'Family cottage', w: 14, h: 11, m: 'building_home_B_green', size: 2.8, need: { capwood: 10, stone: 6 }, cost: 200 },
  { name: 'Town house', w: 17, h: 12, m: 'building_home_A_red', size: 3, need: { capwood: 14, stone: 12, rust: 6 }, cost: 600 },
  { name: 'Great house', w: 20, h: 14, m: 'building_tavern_red', size: 3, need: { pinewood: 10, moon: 8, pelt: 4 }, cost: 1800 },
  { name: 'Manor', w: 24, h: 17, m: 'building_tavern_red', size: 3.2, need: { elderwood: 8, sunstone: 6, gem: 2 }, cost: 5000 },
];
const nextHouse = s => HOUSES[s.house.level + 1] || null;
const stock = (s, item) => has(s, item) + s.chest.filter(i => i === item).length;
function upgradeHouse(s) {
  const up = nextHouse(s);
  if (!up || s.house.owed || Object.entries(up.need).some(([i, n]) => stock(s, i) < n)) return false;
  for (const [item, n] of Object.entries(up.need)) for (let k = 0; k < n; k++) { const from = s.bag.includes(item) ? s.bag : s.chest; from.splice(from.indexOf(item), 1); }
  s.house = { level: s.house.level + 1, owed: up.cost, asked: true };
  showHouse(s);
  if (s.zone.type === 'home') s.map = s.map.slice();   // draws the land afresh, with the new house on it
  say(s, `Your ${up.name} is ready! Go and see.`, 'level');
  return true;
}
function payHouse(s, coins) {
  const n = Math.max(0, Math.min(coins | 0, s.p.coins, s.house.owed));
  if (!n) return false;
  s.p.coins -= n; s.house = { ...s.house, owed: s.house.owed - n };
  say(s, s.house.owed ? `Paid ${n}. ${s.house.owed} to go.` : 'All paid off! Come back any time you want more room.', 'level');
  return true;
}
// the house you see from outside matches the one inside
function showHouse(s) {
  const door = s.zone.type === 'home' && s.obj.find(o => o.to && o.to.type === 'house');
  const house = door && s.obj.find(o => o.kind === 'deco' && o.x === door.x && o.y === door.y - 2);
  if (!house) return;
  Object.assign(house, { m: HOUSES[s.house.level].m, size: HOUSES[s.house.level].size });
  filled.delete(s.obj);
}
// ---------- mounts ----------
const PRICES = { horse: 1500, goat: 700 };
function remount(s) { s.p.mount = s.p.steed && !s.onFoot && !s.p.boat && !roofed(s) ? ITEMS[s.p.steed].mount : null; }
const roofed = s => ['deep', 'inside', 'house'].includes(s.zone.type);
function ride(s, kind) {
  const p = s.p;
  if (!kind) { p.mount = null; s.onFoot = true; return true; }
  if (!p.steed || ITEMS[p.steed].mount !== kind || p.boat || roofed(s)) return false;
  p.mount = kind; s.onFoot = false; return true;
}
function use(s, id) {
  const o = s.obj[id];
  if (!o || o.gone > s.time || ['deco', 'build', 'gone', 'furn'].includes(o.kind)) return;
  if (s.p.boat && !s.obj[id].swims && !o.afloat && s.map[o.y][o.x] !== 'water') return walk(s, o.x, o.y);
  s.p.ashore = null;
  const path = findPath(s, s.p, o, true, BEASTS[o.kind] ? classOf(s).range : 1);
  if (!path) return say(s, "You can't get there.", 'warn');
  s.p.target = id; s.p.path = path; s.p.wait = 0;
}

const QUEST = [
  { title: 'You were asleep', text: 'Morwen is waiting in the village. She has been waiting a long time.' },
  { title: 'Wood', text: 'Bring 3 Rotwood from the pale stalks (north-west of the village) to Morwen.' },
  { title: 'Supper', text: 'Fish the still water (south-west), cook 2 Grubfish, and take them to Morwen. Set two places.' },
  { title: 'Something sharp', text: 'Dig 3 Rusted Scrap (north-east), forge a Tyre Iron, and show Morwen.' },
  { title: 'The ones that crawl', text: 'Kill 3 of the things north of the road. Try not to listen. Then go to Morwen.' },
  { title: 'It was swallowed', text: 'Something in the bog swallowed the heart. Be ready (Crowbar, Rusted Apron, food). Cut it out.' },
  { title: 'Put it back', text: 'Carry the heart to the fire. Do not look at it.' },
  { title: 'The north road', text: 'It is burning. A man in Gallows End, far to the north-west, says he knows you.' },
  { title: 'The camp', text: 'Kill 4 of the masked men (west). Then tell the Warden. He will not ask why.' },
  { title: 'Boards', text: 'Cut 6 Pinewood (north) and take it to the Warden. He is measuring you while you stand there.' },
  { title: 'Cold iron', text: 'Dig Steel Scrap in the frozen north-east, forge a Machete, and show the Warden.' },
  { title: 'They did not stay down', text: 'Put 6 of them back in the ground (south-east). Then tell the Warden.' },
  { title: 'Under the barrow', text: 'Wear a Steel Coat, pack food, take the crown from what sits under the barrow, and bring it to the Warden.' },
  { title: 'Still here', text: 'It is over. You keep waking up.' },
];
const END = QUEST.length - 1;
function questText(s, n = s.quest) {
  if (n === END) return errandText(s);
  const text = QUEST[n].text;
  return s.world.type !== 'random' ? text : text.replace(/ \((?:north|south|west|east)[^)]*\)/g, '').replace(' north of the road', '').replace(', far to the north-west', '');
}
// is this strong enough? anything as good or better counts
const armed = (s, list) => list.some(id => { const want = ITEMS[id], stat = want.weapon ? 'weapon' : 'armor';
  return [...SLOTS.map(k => s.p[k]), ...s.bag].some(i => i && ITEMS[i].slot === want.slot && ITEMS[i][stat] >= want[stat]); });
const questReady = s => [true, has(s, 'capwood') >= 3, has(s, 'cminnow') >= 2, armed(s, ['rustblade', 'moonblade', 'starblade']), s.count >= 3,
  false, false, true, s.count >= 4, has(s, 'pinewood') >= 6, armed(s, ['starblade']), s.count >= 6, has(s, 'crown') >= 1][s.quest] || false;

function talk(s, who) {
  const name = who === 'bram' ? 'Gravewarden' : 'Morwen';
  if (s.quest === 0 && who === 'isolde') { s.quest = 1; return say(s, 'Morwen: "The fire went out. You let it go out. Three pieces of wood. Please."', 'talk'); }
  const theirs = who === 'bram' ? s.quest >= 7 && s.quest < END : s.quest >= 1 && s.quest <= 4;
  if (theirs && questReady(s)) {
    if (s.quest === 1) take(s, 'capwood', 3);
    if (s.quest === 2) take(s, 'cminnow', 2);
    if (s.quest === 9) { take(s, 'pinewood', 6); gain(s, 'Smithing', 2200); say(s, 'The Warden teaches you how the executioners forged.', 'level'); }
    if (s.quest === 12) take(s, 'crown');
    const reward = [0, 25, 30, 40, 60, 0, 0, 20, 150, 200, 250, 300, 1000][s.quest];
    s.p.coins += reward; s.quest++; s.count = 0;
    return say(s, `${name}: "Good. You did that last time too. ${reward} coins." ${QUEST[s.quest].text}`, s.quest === END ? 'level' : 'talk');
  }
  if (who === 'bram' && s.quest < 7) return say(s, 'The Warden does not look up.', 'talk');
  if (who === 'isolde' && s.quest >= 7) return say(s, 'Morwen: "The Gravewarden is asking for you in Gallows End. North-west. Do not stop on the road."', 'talk');
  say(s, `${name}: "${questText(s)}"`, 'talk');
}

function loot(s, item, how) {
  if (s.bag.length < BAG) s.bag.push(item); else s.chest.push(item);
  say(s, `${how}: ${ITEMS[item].name}${s.bag[s.bag.length - 1] === item ? '' : ' (sent to your chest)'}`, how === 'Loot' ? 'msg' : 'level');
}
const gearOfTier = t => Object.keys(ITEMS).filter(i => ITEMS[i].tier === t && ITEMS[i].slot && !ITEMS[i].affix);
// found gear often carries a knack
function rollGear(t) {
  const id = any(gearOfTier(t));
  if (Math.random() > 0.45) return id;
  const fits = Object.keys(AFFIXES).map(k => `${id}~${k}`).filter(v => ITEMS[v]);
  return fits.length ? any(fits) : id;
}
const COSMETIC = ['redcap', 'bluecap', 'greencap', 'purplecap', 'partyhat', 'pumpkinhead', 'horns', 'flowers', 'strawhat', 'redcape', 'bluecape'];
const any = list => list[Math.random() * list.length | 0];

function reward(s, o) {
  progress(s, 'slay', o.kind); progress(s, 'boss', o.kind);
  if (o.kind === 'deepone') { loot(s, any(Object.keys(ITEMS).filter(i => ITEMS[i].tier === 5)), 'LEGENDARY'); loot(s, any(Object.keys(ITEMS).filter(i => ITEMS[i].tier === 4 && ITEMS[i].slot)), 'RARE loot'); }
  const b = statsOf(o), skill = classOf(s).skill;
  gain(s, skill, b.xp); gain(s, 'Vigour', Math.ceil(b.xp / 3));
  const coins = Math.round(b.coins * (boon(s, 'tyrant') ? 1.5 : 1) * (1 + 0.25 * knack(s, 'lucky')) * (buffed(s, 'luck') ? 1.5 : 1));
  s.p.coins += coins;
  say(s, `You butcher ${b.name} and pry ${coins} coins off the remains.`);
  const luck = isNight(s) ? 1.6 : 1;
  if (BOONS[o.kind] && !boon(s, o.kind)) { s.boons.push(o.kind); say(s, `New power! ${BOONS[o.kind]}`, 'win'); }
  const prize = { ember: 5, crown: 12 }[b.drop];
  if (b.drop && !(prize && (owns(s, b.drop) || s.quest !== prize))) {
    if (prize && s.bag.length >= BAG) s.chest.push(s.bag.pop());
    if (b.drop === 'ember') { s.quest = 6; say(s, 'You cut out the Black Heart. It is still beating. Take it to the Pyre.', 'level'); }
    if (b.drop === 'crown') say(s, 'The Crown comes away with hair on it. Take it to the Gravewarden.', 'level');
    if (prize) give(s, b.drop); else if (Math.random() < 0.5) loot(s, b.drop, 'Loot');
  }
  // the good stuff
  if (Math.random() < 0.11 * luck) loot(s, rollGear(b.tier), 'Loot');
  if (b.tier < 4 && Math.random() < 0.018 * luck) loot(s, rollGear(b.tier + 1), 'RARE loot');
  if (Math.random() < 0.012 * luck) loot(s, any(COSMETIC), 'RARE loot');
  if (Math.random() < 0.04 + 0.01 * b.tier) loot(s, 'gem', 'Loot');
  if (o.kind === 'wolf' && Math.random() < 0.03) loot(s, 'wolfcloak', 'RARE loot');
  if (b.boss && s.quest >= 7) {
    loot(s, rollGear(Math.min(4, b.tier + 1)), 'Boss loot');
    if (b.unique && !owns(s, b.unique) && !s.chest.includes(b.unique)) loot(s, b.unique, 'Boss treasure');
  }
  if ((o.kind === 'mudling' && s.quest === 4) || (o.kind === 'bandit' && s.quest === 8) || (o.kind.startsWith('skel') && s.quest === 11)) s.count++;
  if (s.bounty && s.bounty.kind === o.kind && s.bounty.have < s.bounty.need) { s.bounty.have++; if (s.bounty.have === s.bounty.need) say(s, 'Contract filled. Nail the proof to any Death Board to be paid.', 'level'); }
}
function fall(s, o) { o.gone = s.time + BEASTS[o.kind].back; o.angry = false; o.mine = false; o.hp = 0; if (s.p.target === o.id) s.p.target = null; s.events.push({ type: 'die', id: o.id }); }

function hurtBeast(s, o, dmg, from) {
  o.hp -= dmg; o.angry = true;
  s.events.push({ type: 'hit', id: o.id, x: o.x, y: o.y, n: dmg, from });
  if (o.hp > 0) return;
  if (o.mine || from !== 'friend') reward(s, o);
  fall(s, o);
}
// a blow struck by another player in the same world
function friendHit(s, id, dmg) {
  const o = s.obj[id];
  if (o && BEASTS[o.kind] && o.gone <= s.time) hurtBeast(s, o, Math.max(0, Math.min(200, dmg | 0)), 'friend');
}
function strike(s, o) {
  const b = statsOf(o), w = s.p.weapon ? ITEMS[s.p.weapon].weapon : 0, c = classOf(s);
  o.mine = true;
  const max = 2 + Math.floor(lv(s, c.skill) * 0.8 * Math.min(1.2, c.mult)) + Math.round(w * c.mult);
  let dmg = Math.round(Math.max(0, Math.floor(Math.random() * (max + 1)) + (w ? 1 : 0) - b.def) * (boon(s, 'drake') ? 1.2 : 1) * (buffed(s, 'might') ? 1.3 : 1));
  if (!dmg && Math.random() < 0.55) dmg = 1;   // a tough hide blunts a blow, but a fight always moves
  if (knack(s, 'keen')) dmg = Math.round(dmg * 1.2);
  if (knack(s, 'leech') && dmg && Math.random() < 0.34) s.p.hp = Math.min(maxHp(s), s.p.hp + 1 + (dmg > 12 ? 1 : 0));
  wearOut(s, 'weapon');
  if (c.range > 1) s.events.push({ type: 'shot', from: { x: s.p.x, y: s.p.y }, to: { x: o.x, y: o.y }, magic: c.skill === 'Magic', color: ITEMS[s.p.weapon].color });
  s.hits.push([o.id, dmg]);
  hurtBeast(s, o, dmg, 'me');
}

function takeBounty(s) {
  const b = s.bounty;
  if (b && b.have >= b.need) {
    const beast = BEASTS[b.kind], coins = beast.coins * b.need + 10 + beast.tier * 15;
    s.p.coins += coins; s.bounties++; s.bounty = null;
    say(s, `Blood money: ${coins} coins.`, 'level');
    loot(s, any(gearOfTier(Math.min(4, beast.tier + (Math.random() < 0.25 ? 1 : 0)))), 'Contract reward');
    if (s.bounties % 3 === 0) loot(s, any(COSMETIC), 'Bonus reward');
    return;
  }
  if (b) return say(s, `Contract: kill ${b.need} × ${BEASTS[b.kind].name} (${b.have} so far).`, 'talk');
  // something you have a fair chance against
  const strength = Math.max(lv(s, 'Fighting'), lv(s, 'Ranged'), lv(s, 'Magic'));
  const fair = Object.keys(BEASTS).filter(k => !BEASTS[k].boss && BEASTS[k].hit <= 6 + strength * 1.3 + armorOf(s) * 0.8);
  const kind = any(fair.length ? fair.slice(-6) : ['mudling']);
  s.bounty = { kind, need: 3 + (Math.random() * 4 | 0), have: 0 };
  say(s, `New contract: kill ${s.bounty.need} × ${BEASTS[kind].name}.`, 'talk');
}

function act(s, o) {
  const p = s.p, n = NODES[o.kind];
  const stop = (text) => { p.target = null; if (text) say(s, text, 'warn'); };
  if (o.to) { p.target = null; return enter(s, o); }
  if (o.kind === 'boat') return board(s, o);
  if (o.kind === 'carpenter') { p.target = null; s.house = { ...s.house, asked: true }; s.events.push({ type: 'open', what: 'carpenter' }); return; }
  if (o.kind === 'horse' || o.kind === 'goat') {
    p.target = null;
    const reins = o.kind + '_reins';
    if (p.steed !== reins && has(s, reins)) return useItem(s, s.bag.indexOf(reins));
    if (p.steed !== reins) {
      const cost = PRICES[o.kind];
      if (p.coins < cost) return say(s, `A ${THINGS[o.kind].name.toLowerCase()} costs ${cost} coins.`, 'warn');
      if (p.steed && s.bag.length >= BAG) return say(s, 'Your satchel is full.', 'warn');
      p.coins -= cost;
      if (p.steed) { s.bag.push(reins); return say(s, `It is yours! It is in your satchel: click it to swap mounts.`, 'level'); }
      p.steed = reins; say(s, `It is yours! You can ride it from anywhere outdoors.`, 'level');
    }
    ride(s, o.kind); return;
  }
  if (o.kind === 'bed' && s.zone.type === 'house') { p.target = null; s.home = 'house'; p.hp = maxHp(s); s.rested = s.time + 480; return say(s, 'You bar the door and sleep. Something scratched at it all night. This is where you will wake from now on.', 'level'); }
  if (o.kind === 'hoard') {
    p.target = null;
    const coins = 30 + o.deep * 20 + (Math.random() * 40 | 0);
    p.coins += coins; say(s, `The chest holds ${coins} coins.`);
    loot(s, Math.random() < 0.04 + o.deep * 0.006 && o.deep >= 8 ? any(Object.keys(ITEMS).filter(i => ITEMS[i].tier === 5)) : any(gearOfTier(Math.min(4, o.deep / 3 | 0))), 'You find');
    o.kind = 'gone'; filled.delete(s.obj); return;
  }
  const doing = what => p.doing = { what, x: o.x, y: o.y, until: s.time + 0.9 };
  if (BEASTS[o.kind]) { doing('fight'); const rest = classOf(s).wait - knack(s, 'swift') - (buffed(s, 'swift') ? 1 : 0); strike(s, o); p.wait = Math.max(1, rest); return; }
  if (n) {
    if (lv(s, n.skill) < n.level) return stop(`You need ${skillName(n.skill)} level ${n.level}.`);
    if (n.tool && !has(s, n.tool)) return stop(`You need a ${ITEMS[n.tool].name}. The woman at the stall sells them.`);
    if (s.bag.length >= BAG) return stop('Your satchel is full. Sell or store something.');
    p.wait = 4; doing({ Chopping: 'chop', Digging: 'dig', Angling: 'fish', Alchemy: 'pick' }[n.skill]);
    if (Math.random() > Math.min(0.95, 0.55 + 0.05 * (lv(s, n.skill) - n.level))) return;
    give(s, n.item); gain(s, n.skill, n.xp);
    if (n.skill === 'Chopping' && boon(s, 'treant') && s.bag.length < BAG) s.bag.push(n.item);
    if (n.skill === 'Digging' && Math.random() < 0.4 && s.bag.length < BAG - 4) { s.bag.push('stone'); say(s, 'You also get some Stone.'); } say(s, `You get ${ITEMS[n.item].name}.`); progress(s, 'gather', n.item);
    if (n.back && (n.skill === 'Alchemy' || Math.random() < 0.55)) { o.gone = s.time + n.back; stop(); }
    return;
  }
  if (o.kind === 'hearth') {
    const raw = has(s, 'pike') && lv(s, 'Cooking') >= 7 ? 'pike' : has(s, 'eel') && lv(s, 'Cooking') >= 4 ? 'eel' : has(s, 'minnow') ? 'minnow' : null;
    if (!raw) return stop(has(s, 'pike') ? 'You need Cooking level 7 for pike.' : has(s, 'eel') ? 'You need Cooking level 4 for eel.' : 'You have nothing raw to cook.');
    take(s, raw); p.wait = 3; doing('cook');
    if (Math.random() < Math.max(0, 0.3 - 0.04 * lv(s, 'Cooking'))) { give(s, 'char'); say(s, 'You burn it.'); }
    else { give(s, 'c' + raw); gain(s, 'Cooking', { pike: 90, eel: 45, minnow: 18 }[raw]); }
    return;
  }
  p.target = null; doing('talk');
  if (o.kind === 'isolde' || o.kind === 'bram') return talk(s, o.kind);
  if (o.kind === 'folk') {
    s.events.push({ type: 'bubble', id: o.id, text: any(CHATTER) }); o.rest = 25;
    if (s.time > (o.giftAt || 0) && Math.random() < 0.2) { o.giftAt = s.time + 600; loot(s, any(['bread', 'bread', 'pie', 'gem']), `${o.name} gives you`); }
    return;
  }
  if (o.kind === 'board') return takeBounty(s);
  if (o.kind === 'wizard' || o.kind === 'cauldron') return void s.events.push({ type: 'open', what: 'alchemy' });
  if (o.kind === 'bed') { s.home = [s.p.x, s.p.y]; s.p.hp = maxHp(s); s.rested = s.time + 480; return say(s, 'You sleep with one eye open. This is home now.', 'level'); }
  if (o.kind === 'mayor') return s.events.push({ type: 'bubble', id: o.id, text: 'Welcome to Rotcap. We keep our doors small so the big ones cannot follow.' });
  if (o.kind === 'sage') return s.events.push({ type: 'bubble', id: o.id, text: 'The pale kin in the north wood cut out their own names. Now they want yours.' });
  if (o.kind === 'lantern') {
    if (s.quest === 6 && has(s, 'ember')) { take(s, 'ember'); s.quest = 7; return say(s, 'The Heart bursts into flame and SCREAMS. The Pyre of GRAVEMERE burns!', 'win'); }
    return say(s, s.quest >= 7 ? 'The Pyre burns. If you listen, it is still screaming.' : 'The Pyre is cold and crusted black. It needs the Black Heart.', 'talk');
  }
  s.events.push({ type: 'open', what: ['trader', 'tinker', 'elfsmith'].includes(o.kind) ? 'pottle' : o.kind, shop: o.kind });
}

function craft(s, out) {
  const r = RECIPES.find(r => r.out === out);
  if (!r || !s.obj.some(o => o.kind === 'anvil' && near(o, s.p))) return false;
  if (lv(s, 'Smithing') < r.level) { say(s, `You need Smithing level ${r.level}.`, 'warn'); return false; }
  if (Object.entries(r.need).some(([i, n]) => has(s, i) < n)) { say(s, 'You are missing materials.', 'warn'); return false; }
  for (const [i, n] of Object.entries(r.need)) take(s, i, n);
  s.p.doing = { what: 'forge', until: s.time + 0.9 };
  give(s, out); gain(s, 'Smithing', r.xp); say(s, `You make a ${ITEMS[out].name}. Click it in your satchel to wear it.`);
  return true;
}
// ---------- alchemy ----------
const buffed = (s, k) => !!s.buffs && s.buffs[k] > s.time;
function learn(s, id, prop) {
  const list = s.known[id] ||= [];
  if (!list.includes(prop)) { list.push(prop); say(s, `You learn: ${ITEMS[id].name} holds ${PROPS[prop]}.`, 'level'); gain(s, 'Alchemy', 25); }
}
// two things in the pot: what they share is what you get
function brew(s, a, b) {
  if (a === b || !NATURE[a] || !NATURE[b] || !has(s, a) || !has(s, b)) return say(s, 'You need two different ingredients from your satchel.', 'warn');
  const need = Math.max((HERBS[a] || [0, 0, 1])[2], (HERBS[b] || [0, 0, 1])[2]);
  if (lv(s, 'Alchemy') < need) return say(s, `That brew needs Alchemy level ${need}.`, 'warn');
  take(s, a); take(s, b);
  const prop = NATURE[a].find(k => NATURE[b].includes(k));
  if (!prop) { give(s, 'sludge'); gain(s, 'Alchemy', 6); return say(s, 'The pot goes brown and sad. Those two share nothing.', 'warn'); }
  learn(s, a, prop); learn(s, b, prop);
  give(s, 'pot_' + prop); gain(s, 'Alchemy', 30 + need * 8);
  if (Math.random() < lv(s, 'Alchemy') * 0.015 && s.bag.length < BAG) { s.bag.push('pot_' + prop); say(s, 'Enough for two bottles!', 'level'); }
  say(s, `You brew a ${ITEMS['pot_' + prop].name}.`);
}
function sip(s, i) {
  const it = ITEMS[s.bag[i]], k = it.potion;
  s.bag.splice(i, 1);
  if (k === 'mend') { s.p.hp = Math.min(maxHp(s), s.p.hp + 10 + Math.ceil(maxHp(s) / 2)); return say(s, 'Your wounds knit shut, wetly.'); }
  s.buffs[k] = s.time + 180 + lv(s, 'Alchemy') * 10;
  say(s, `You drink the ${it.name}.`, 'level');
}
function useItem(s, i) {
  const id = s.bag[i], it = ITEMS[id];
  if (!it) return;
  if (it.potion) return sip(s, i);
  if (it.instrument) return void s.events.push({ type: 'play', voice: it.instrument, name: it.name });
  if (it.herb) {   // a nibble tells you one thing about a plant
    const next = NATURE[id].find(k => !(s.known[id] || []).includes(k));
    if (!next) return say(s, `You already know ${it.name}. Take it to a cauldron.`);
    s.bag.splice(i, 1); return learn(s, id, next);
  }
  if (it.heal) {   // eating also leaves you well fed: three different foods can build up
    s.bag.splice(i, 1);
    s.food = [...s.food.filter(f => f.until > s.time && f.id !== id), { id, until: s.time + 300 }].slice(-3);
    s.p.hp = Math.min(maxHp(s), s.p.hp + it.heal);
    return say(s, `You eat the ${it.name}.`);
  }
  if (!it.slot) return say(s, `${it.name}.`);
  s.bag.splice(i, 1); if (s.p[it.slot]) s.bag.push(s.p[it.slot]); s.p[it.slot] = id;
  if (it.slot === 'steed') { s.onFoot = false; remount(s); return say(s, s.p.mount ? `You mount your ${it.name.toLowerCase()}.` : `Your ${it.name.toLowerCase()} is ready for when you are outdoors.`); }
  // two-handed weapons and shields cannot be held together
  const twoHands = () => s.p.weapon && CLASSES[ITEMS[s.p.weapon].cls].twoHands;
  if (it.slot === 'weapon' && twoHands() && s.p.shield) { s.bag.push(s.p.shield); s.p.shield = null; }
  if (it.slot === 'shield' && twoHands()) { s.bag.push(s.p.weapon); s.p.weapon = null; }
  say(s, `You put on the ${it.name}.`);
}
function unequip(s, slot) {
  if (!s.p[slot]) return;
  if (s.bag.length >= BAG) return say(s, 'Your satchel is full.', 'warn');
  s.bag.push(s.p[slot]); s.p[slot] = null;
  if (slot === 'steed') s.p.mount = null;
}
function buy(s, id) { const c = ITEMS[id].buy; if (!c) return; if (s.p.coins < c) return say(s, 'Not enough coins.', 'warn'); if (give(s, id)) s.p.coins -= c; }
// ---------- letting things go, getting them back, and wearing them out ----------
const owned = (s, id) => owns(s, id) > 0 || s.chest.includes(id);
// the wear belonged to the copy that just left only if it was your last one
const parting = (s, id) => { if (owned(s, id)) return 0; const n = s.used[id] || 0; delete s.used[id]; return n; };
function sell(s, i) {
  const id = s.bag[i]; if (!ITEMS[id].sell) return say(s, 'She will not touch that.', 'warn');
  s.bag.splice(i, 1); s.p.coins += ITEMS[id].sell;
  s.sold = [{ id, used: parting(s, id) }, ...s.sold].slice(0, 12);
}
function buyBack(s, k) {
  const e = s.sold[k]; if (!e) return;
  if (s.p.coins < ITEMS[e.id].sell) return say(s, 'Not enough coins.', 'warn');
  const fresh = !owned(s, e.id);
  if (!give(s, e.id)) return;
  s.p.coins -= ITEMS[e.id].sell; s.sold.splice(k, 1);
  if (fresh && e.used) s.used[e.id] = e.used;
}
function drop(s, i) {
  const id = s.bag[i]; if (!id) return;
  if (id === 'ember' || id === 'crown') return say(s, 'The story needs that. Hold on to it.', 'warn');
  s.bag.splice(i, 1); parting(s, id); say(s, `You drop the ${ITEMS[id].name}.`);
}
const durability = (s, id) => ITEMS[id] && ITEMS[id].dur ? [Math.max(0, ITEMS[id].dur - (s.used[id] || 0)), ITEMS[id].dur] : null;
function wearOut(s, slot) {
  const id = s.p[slot], it = id && ITEMS[id];
  if (!it || !it.dur) return;
  const n = s.used[id] = (s.used[id] || 0) + 1;
  if (n === Math.floor(it.dur * 0.9)) say(s, `Your ${it.name} is close to breaking.`, 'warn');
  if (n < it.dur) return;
  delete s.used[id]; s.p[slot] = null;
  say(s, `Your ${it.name} broke!`, 'warn');
  const spare = s.bag.indexOf(id);
  if (spare >= 0) { s.bag.splice(spare, 1); s.p[slot] = id; say(s, `You take out your spare ${it.name}.`); }
}
// how many things you wear carry a knack
const knack = (s, k) => SLOTS.filter(x => s.p[x] && ITEMS[s.p[x]].affix === k).length;
function store(s, i) { if (s.bag[i] !== 'ember' && s.bag[i] !== 'crown') s.chest.push(...s.bag.splice(i, 1)); }
function fetch(s, i) { if (give(s, s.chest[i])) s.chest.splice(i, 1); }

// one step of the world, five per second
function tick(s) {
  const p = s.p;
  if (s.quest === END && !s.errand) s.errand = newErrand(s);
  if (crossing(s)) return;
  s.time += 0.2; p.px = p.x; p.py = p.y;
  const beat = Math.round(s.time * 5);
  const pace = p.boat || p.mount === 'horse' ? 2 : (p.mount === 'goat' || buffed(s, 'swift')) && beat % 2 ? 2 : 1;
  for (let i = 0; i < pace && p.path.length; i++) { const n = p.path.shift(); p.x = n.x; p.y = n.y; }
  if (p.ashore && !p.path.length) stepAshore(s);
  // stand and fight back when something comes for you
  if (p.target === null && !p.path.length) {
    const foe = s.obj.find(m => BEASTS[m.kind] && m.angry && m.gone <= s.time && inReach(s, p, m, classOf(s).range));
    if (foe) p.target = foe.id;
  }
  const o = p.target === null ? null : s.obj[p.target];
  if (o) {
    const range = BEASTS[o.kind] ? classOf(s).range : 1;
    if (o.gone > s.time) p.target = null;
    else if (inReach(s, p, o, range) && (range > 1 || !p.path.length)) { p.path = []; if (p.wait > 0) p.wait--; else act(s, o); }
    else if (!p.path.length || (mobile(o) && beat % 4 === 0)) { p.path = findPath(s, p, o, true, range) || []; if (!p.path.length) p.target = null; }
  }
  const home = safe(p.x, p.y, s.safe), armor = armorOf(s), night = isNight(s);
  if (beat % 10 === 0) {   // sitting by a fire for a moment leaves you rested
    const warm = s.obj.some(o => o.kind === 'hearth' && near(o, p));
    s.warm = warm && !p.path.length ? (s.warm || 0) + 1 : 0;
    if (s.warm >= 3 && !(s.rested > s.time + 420)) { s.rested = s.time + 480; say(s, 'You feel rested: +25% experience for a while.', 'level'); }
    s.food = s.food.filter(f => f.until > s.time);
  }
  if (p.hp > maxHp(s)) p.hp = maxHp(s);
  for (const m of s.obj) {
    let b = BEASTS[m.kind] && statsOf(m);
    if (!b) { if (m.kind === 'folk') stroll(s, m, beat); continue; }
    m.px = m.x; m.py = m.y;
    if (m.gone > s.time) continue;
    if (m.gone) { m.gone = 0; m.hp = b.hp; m.x = m.hx; m.y = m.hy; m.px = m.x; m.py = m.y; }
    const far = dist(p, m);
    if (far > 24 && !m.angry) continue;
    if (!m.angry) { const t = threat(s); if ((m.surge || 1) !== t) { const share = m.hp / b.hp; m.surge = t; b = statsOf(m); m.hp = Math.max(1, Math.round(b.hp * share)); } }
    if (!m.angry && b.aggro && !home && !!b.swims === !!p.boat && far <= b.aggro + (night ? 1 : 0) && sees(s, m, p)) { m.angry = true; s.events.push({ type: 'aggro', id: m.id }); }
    if (m.angry) {
      // beyond this it gives up and heals, so it is always further than you can shoot
      if ((home && !safe(m.hx, m.hy, s.safe)) || dist(p, { x: m.hx, y: m.hy }) > Math.max(10, classOf(s).range + 4)) { m.angry = false; m.hp = b.hp; m.x = m.hx; m.y = m.hy; m.px = m.x; m.py = m.y; }
      else if (!!b.swims !== !!p.boat && !b.reach) { m.angry = false; }
      else if (inReach(s, m, p, b.reach || 1)) {
        if (beat % 7 === m.id % 7) {
          // armour turns most blows but never all of them
          const dmg = Math.max(0, Math.floor(Math.random() * (b.hit * (night ? 1.2 : 1) + 1)) - Math.min(armor, Math.floor(b.hit * 0.7)));
          p.hp -= dmg; s.events.push({ type: 'hurt', id: m.id, x: p.x, y: p.y, n: dmg });
          for (const slot of ['head', 'armor', 'cape', 'shield']) if (p[slot] && ITEMS[p[slot]].armor) wearOut(s, slot);
          if (dmg && knack(s, 'thorned')) { m.mine = true; hurtBeast(s, m, 2 * knack(s, 'thorned'), 'me'); if (m.gone > s.time) continue; }
          if (b.reach) s.events.push({ type: 'shot', from: { x: m.x, y: m.y }, to: { x: p.x, y: p.y }, magic: true, color: '#ff6a9a' });
        }
      } else if (beat % 2) { const path = findPath(s, m, p, true, b.reach || 1, 700, safe(m.hx, m.hy, s.safe) ? null : (i, j) => safe(i, j, s.safe)); if (path && path[0]) { m.x = path[0].x; m.y = path[0].y; } }
    } else if (Math.random() < 0.006) {
      const nx = m.x + (Math.random() * 3 | 0) - 1, ny = m.y + (Math.random() * 3 | 0) - 1;
      const corner = nx !== m.x && ny !== m.y && (solid(s, nx, m.y, b.swims) || solid(s, m.x, ny, b.swims));
      if (Math.abs(nx - m.hx) <= 2 && Math.abs(ny - m.hy) <= 2 && !solid(s, nx, ny, b.swims) && !corner && !safe(nx, ny, s.safe)) { m.x = nx; m.y = ny; }
    }
  }
  companion(s, beat);
  if (p.hp <= 0) {
    const lost = Math.floor(p.coins / 10);
    s.food = [];
    const away = s.zone.type !== 'home';
    p.boat = false; p.mount = null; p.ashore = null;
    if (away) travel(s, { type: 'home' });
    const spots = [START, at(18, 15), at(52, 104), at(135, 33), ...(s.towns || []).map(t => [t.x, t.y + 3])];
    const bedroom = s.home === 'house';
    const [hx, hy] = (!bedroom && s.home) || spots.sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y))[0];
    if (away) say(s, 'You are carried home.', 'travel');
    Object.assign(p, { x: hx, y: hy, px: hx, py: hy, doing: null, hp: maxHp(s), coins: p.coins - lost, path: [], target: null });
    remount(s);
    for (const m of s.obj) if (BEASTS[m.kind] && m.angry) { m.angry = false; m.hp = statsOf(m).hp; }
    if (bedroom) { s.from = { zone: { type: 'home' }, at: [hx, hy] }; travel(s, { type: 'house' }); }
    say(s, `You were knocked out. You wake ${bedroom ? 'in your own bed' : 'in the village'}. ${lost} coins are gone. Somebody undressed you and dressed you again.`, 'warn');
    return;
  } else if (beat % (home ? 5 : 15) === 0 && p.hp < maxHp(s)) p.hp++;
}

// They do not go anywhere. They stand and look. Now and then, from far off, one is a step nearer.
function stroll(s, f, beat) {
  f.px = f.x; f.py = f.y;
  const far = dist(s.p, f);
  if (f.door && isNight(s)) {   // gone indoors, but only while you are not there to see it
    if (far > 16) f.indoors = true;
    if (f.indoors) return;
  } else if (f.indoors) { f.indoors = false; Object.assign(f, { x: f.door.x, y: f.door.y, px: f.door.x, py: f.door.y }); }
  if (far > 30) return;
  if (far < 7) { if (Math.random() < 0.0008) s.events.push({ type: 'bubble', id: f.id, text: any(CHATTER) }); return; }
  if (beat % 2 || far < 13 || Math.random() > 0.004) return;
  const x = f.x + Math.sign(s.p.x - f.x), y = f.y + Math.sign(s.p.y - f.y);
  if (!solid(s, x, y)) { f.x = x; f.y = y; }
}

// your companion keeps at your heel and lends a small hand in fights
function companion(s, beat) {
  const pal = s.pal, p = s.p;
  pal.px = pal.x; pal.py = pal.y;
  if (!s.look || s.look.pal === 'none') return;
  if (p.boat) { pal.x = p.x; pal.y = p.y; return; }
  if (dist(pal, p) > 12) { pal.x = pal.px = p.px; pal.y = pal.py = p.py; }
  else if (dist(pal, p) > 1) { const path = findPath(s, pal, p, true, 1, 400); if (path && path[0]) { pal.x = path[0].x; pal.y = path[0].y; } }
  const foe = p.target !== null && s.obj[p.target];
  if (foe && BEASTS[foe.kind] && foe.mine && foe.gone <= s.time && beat % 9 === 0 && foe.hp > 1) {
    const dmg = 1 + (Math.random() * (1 + Math.max(lv(s, 'Fighting'), lv(s, 'Ranged'), lv(s, 'Magic')) / 4) | 0);
    s.hits.push([foe.id, dmg]); hurtBeast(s, foe, dmg, 'pal');
  }
}

// The next sensible move. "Show me" points at it, "Do it for me" performs it.
function hint(s) {
  const p = s.p;
  const nearest = kind => s.obj.filter(o => o.kind === kind && o.gone <= s.time).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  const go = (kind, text) => { const o = nearest(kind); return o ? { type: 'obj', id: o.id, text } : { type: 'wait', text: 'Wait a moment for it to come back.' }; };
  const food = () => s.bag.findIndex(i => ITEMS[i].heal);
  if (p.hp < maxHp(s) * 0.45 && food() >= 0) return { type: 'item', i: food(), text: 'Eat food to heal.' };
  // only suggest a weapon of the kind you already fight with
  const style = p.weapon ? ITEMS[p.weapon].cls : 'sword';
  const better = i => { const it = ITEMS[i]; if (!it.slot) return false; const on = p[it.slot] && ITEMS[p[it.slot]];
    if (it.slot === 'weapon') return it.cls === style && it.weapon > (on ? on.weapon : 0);
    if (it.slot === 'shield' && classOf(s).twoHands) return false;
    return it.armor > (on ? on.armor : 0); };
  const wear = s.bag.findIndex(better);
  if (wear >= 0) return { type: 'item', i: wear, text: 'Put on your new gear.' };
  // keep only what is needed; the rest goes to the trader
  const spareGear = s.bag.findIndex(i => ITEMS[i].slot && !ITEMS[i].cosmetic && !better(i) && owns(s, i) > 0 && ITEMS[i].tier !== undefined && (!['rustblade', 'barkvest'].includes(i) || owns(s, i) > 1));
  if (spareGear >= 0 && s.quest > 3 && s.bag.length >= BAG - 8) return { type: 'sell', i: spareGear, text: 'Sell spare gear to a trader.' };
  if (s.bag.length >= BAG - 2) {
    const need = { 1: ['capwood'], 2: ['minnow'], 3: ['rust'] }[s.quest] || [];
    const junk = ['stone', 'pelt', 'silk', 'gem', 'goo', 'char', 'capwood', 'rust', 'moon', 'ironcap', 'eel', 'minnow'].filter(j => !need.includes(j));
    const i = s.bag.findIndex(i => junk.includes(i));
    if (i >= 0) return { type: 'sell', i, text: 'Sell spare things to a trader.' };
  }
  const tool = (id) => !has(s, id) && { type: 'buy', id, text: 'Buy that tool back from a trader.' };
  const gather = (kind, text) => tool(NODES[kind].tool) || go(kind, text);
  const forge = (out, text) => ({ type: 'craft', out, id: nearest('anvil').id, text });
  const busyWith = (...kinds) => p.target !== null && kinds.includes(s.obj[p.target].kind);
  // fight with a stocked satchel; stay with a fight or a cooking fire once started
  const supplied = (least, want, fighting) => {
    const meals = s.bag.filter(i => ITEMS[i].heal).length;
    if (busyWith(...fighting) || meals >= least) return null;
    const pikeOk = lv(s, 'Angling') >= 9 && lv(s, 'Cooking') >= 7, eelOk = lv(s, 'Angling') >= 6 && lv(s, 'Cooking') >= 4;
    const raw = has(s, 'minnow') + (lv(s, 'Cooking') >= 4 ? has(s, 'eel') : 0) + (lv(s, 'Cooking') >= 7 ? has(s, 'pike') : 0);
    if (raw && (raw >= Math.min(want - meals, BAG - s.bag.length + raw) || busyWith('hearth'))) return go('hearth', 'Cook food for the fight.');
    if (s.bag.length >= BAG) { const i = s.bag.findIndex(i => ITEMS[i].sell && !ITEMS[i].heal); if (i >= 0) return { type: 'sell', i, text: 'Sell spare things to a trader.' }; }
    return gather(pikeOk ? 'pikepool' : eelOk ? 'eelpool' : 'ripple', 'Catch food for the fight.');
  };
  // ore, then metalwork, until the wanted thing can be made
  const craftWanted = (out) => {
    const r = RECIPES.find(r => r.out === out);
    if (lv(s, 'Smithing') < r.level) return has(s, 'rust') >= 6 && lv(s, 'Smithing') >= 5 ? forge('rustmail', 'Forge to raise Smithing.') : has(s, 'rust') >= 3 && lv(s, 'Smithing') < 5 ? forge('rustblade', 'Forge to raise Smithing.') : gather('rustrock', 'Dig ore to practise smithing.');
    for (const [item, n] of Object.entries(r.need)) {
      if (has(s, item) >= n) continue;
      const [kind, node] = Object.entries(NODES).find(([, v]) => v.item === item);
      if (lv(s, node.skill) < node.level) {
        if (node.skill === 'Digging') return gather(lv(s, 'Digging') >= 6 ? 'moonrock' : 'rustrock', 'Practise digging.');
        return gather(lv(s, 'Chopping') >= 6 ? 'irontree' : 'captree', 'Practise chopping.');
      }
      return gather(kind, `Gather ${ITEMS[item].name}.`);
    }
    return forge(out, `Forge the ${ITEMS[out].name}.`);
  };
  const train = (level, kinds) => lv(s, 'Fighting') < level ? supplied(1, 8, kinds) || go(kinds[0], 'Train your Fighting.') : null;

  const way = (...kinds) => s.obj.filter(o => kinds.includes(o.kind)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  const through = (o, text) => o ? { type: 'obj', id: o.id, text } : { type: 'wait', text };
  if (s.quest === END) {
    const e = s.errand;
    if (!e) return { type: 'wait', text: 'A new errand is on its way.' };
    if (e.type === 'deep') return through(s.zone.type === 'deep' ? way('stairs') : way('cave') || way('portal', 'ladder'), 'Head down into the Deep.');
    if (e.type === 'lands') return { type: 'wait', text: 'Walk off the edge of the map into a new land.' };
    const want = e.type === 'gather' ? Object.keys(NODES).find(k => NODES[k].item === e.kind) : e.kind;
    const o = nearest(want);
    return o ? { type: 'obj', id: o.id, text: `${e.type === 'gather' ? 'Gather from' : 'Fight'} this.` } : through(s.zone.type === 'home' ? null : way('portal', 'ladder'), 'Look for it in other lands, or head home.');
  }
  // the story happens at home: point the way back first
  if (s.zone.type !== 'home' && p.hp >= maxHp(s) * 0.45) return through(way('portal', 'ladder', 'ship', 'door'), s.zone.type === 'wild' ? 'Use the camp waystone to go home.' : 'Head back home for your quest.');
  if (s.quest === 0 || (s.quest <= 4 && questReady(s))) return go('isolde', 'Go to Morwen.');
  if (s.quest === 1) return gather('captree', 'Hack a hollow tree.');
  if (s.quest === 2) return has(s, 'minnow') >= 2 - has(s, 'cminnow') ? go('hearth', 'Cook your fish.') : gather('ripple', 'Fish the twitching water.');
  if (s.quest === 3) return has(s, 'rust') >= 3 ? forge('rustblade', 'Forge a Tyre Iron.') : gather('rustrock', 'Dig the rusty heap.');
  if (s.quest === 4) return supplied(1, 3, ['mudling']) || go('mudling', 'Kill a Crawler.');
  if (s.quest === 5) {
    if (!armed(s, ['rustmail', 'starmail'])) return craftWanted('rustmail');
    if (!armed(s, ['moonblade', 'starblade'])) return craftWanted('moonblade');
    return train(6, ['hare']) || train(9, ['wisp']) || supplied(6, 10, ['gulper']) || go('gulper', 'Kill the Maw!');
  }
  if (s.quest === 6) return go('lantern', 'Light the Pyre.');
  if (s.quest === 7 || questReady(s)) return go('bram', 'Go to the Warden.');
  if (s.quest === 8) return supplied(2, 8, ['bandit']) || go('bandit', 'Kill a Flayer.');
  if (s.quest === 9) return lv(s, 'Chopping') < 8 ? gather(lv(s, 'Chopping') >= 6 ? 'irontree' : 'captree', 'Practise chopping.') : gather('pine', 'Chop a frost pine.');
  if (s.quest === 10) return craftWanted('starblade');
  const gear = () => !armed(s, ['starblade']) ? craftWanted('starblade') : !armed(s, ['starmail']) ? craftWanted('starmail') : null;
  if (s.quest === 11) return gear() || supplied(3, 10, ['skel', 'skelmage']) || go('skel', 'Kill the risen dead.');
  return gear() || train(16, ['skel']) || supplied(10, 14, ['boneking']) || go('boneking', 'Kill the Rotting King!');
}

function doHint(s, h) {
  if (h.type === 'obj') { if (s.p.target !== h.id) use(s, h.id); }
  else if (h.type === 'item') useItem(s, h.i);
  else if (h.type === 'sell') sell(s, h.i);
  else if (h.type === 'buy') { if (s.p.coins < ITEMS[h.id].buy) s.p.coins = ITEMS[h.id].buy; buy(s, h.id); }
  else if (h.type === 'craft') { if (!craft(s, h.out) && s.p.target !== h.id) use(s, h.id); }
}

const api = { skillName, sizeOf, brew, step, buffed, PROPS, HERBS, NATURE, W, H, START, spreadAt: at, drop, buyBack, durability, AFFIXES, PALS, PAL_HATS, threat, rollGear, cleanFace, FACES, SKINS, EYES, FACE_STYLES, HOUSES, nextHouse, stock, upgradeHouse, payHouse, ride, roofed, PRICES, townsfolk, travel, statsOf, zoneName, cleanZone, errandText, cleanWorld, questText, W, H, DAY, isNight, SHOPS, BUILDS, BOONS, canBuild, build, demolish, fed, OX, OY, END, pack, restore, BAG, SLOTS, CLASSES, FEET, PEOPLES, CHATTER, cleanLook, classOf, armorOf, footprint, safe, sees, mobile, unequip, friendHit, takeBounty, SKILLS, ITEMS, RECIPES, NODES, BEASTS, THINGS, QUEST, level, xpFor, lv, maxHp, has, newGame, tick, walk, use, craft, useItem, buy, sell, store, fetch, hint, doHint, solid, findPath, near };
if (typeof module !== 'undefined') module.exports = api; else root.M = api;
})(this);
