// Gravemere in 3D: the land, people, beasts, gear, camera and little map.
// Reads the game state, never changes it. One tile is one unit.
const V = (() => {
  const cv = document.getElementById('world'), over = document.getElementById('over'), g = over.getContext('2d');
  const T3 = THREE, V3 = (x, y, z) => new T3.Vector3(x, y, z);
  T3.ColorManagement.legacyMode = false;   // treat colour codes as they look on screen
  const renderer = new T3.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  renderer.outputEncoding = T3.sRGBEncoding;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap;
  const scene = new T3.Scene();
  scene.background = new T3.Color('#1a0d12'); scene.fog = new T3.Fog('#1a0d12', 14, 34);
  const camera = new T3.PerspectiveCamera(42, 1, 0.5, 260);
  const hemi = new T3.HemisphereLight('#7c8688', '#141210', 0.2);
  const sun = new T3.DirectionalLight('#8a94a0', 0.16);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 });
  const lamp = new T3.PointLight('#d8cba8', 0, 9);   // your lantern, which is all that stands between you and it
  const torch = new T3.SpotLight('#e8e2cc', 0, 16, 0.55, 0.55, 1);
  scene.add(hemi, sun, sun.target, lamp, torch, torch.target);
  const cam = { yaw: 0, pitch: 0.34, dist: 7.5, held: 0, from: null, fpv: false, look: 0 };
  try { cam.fpv = localStorage.getItem('gravemere-fpv') === '1'; } catch (e) {}
  const fine = FX.post(renderer), air = FX.air(scene);
  // three settings: how sharp, how far, and which extras
  const PRESETS = {
    performance: { sharp: 0.75, reach: 22, shadow: 0, grass: false, post: false, label: '⚡ Performance' },
    balanced: { sharp: 1, reach: 28, shadow: 1024, grass: true, post: true, label: '⚖ Balanced' },
    quality: { sharp: 1.5, reach: 36, shadow: 2048, grass: true, post: true, label: '✨ Quality' },
  };
  let set = PRESETS.balanced;
  function quality(name) {
    set = PRESETS[name] || PRESETS.balanced;
    sun.castShadow = !!set.shadow;
    if (set.shadow) sun.shadow.mapSize.setScalar(set.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    cv.width = 0;   // forces the next frame to size itself again
  }
  quality('balanced');

  // ---------- shapes ----------
  const models = {}, mats = {}, geos = {};
  // blotched, stained, rusting: worked out from where on the thing you are, so it moves with it
  function grime(m, drain) {
    m.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 gAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngAt = position;');
      shader.fragmentShader = `varying vec3 gAt;
        float gh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float gn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(gh(i), gh(i + vec3(1, 0, 0)), f.x), mix(gh(i + vec3(0, 1, 0)), gh(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(gh(i + vec3(0, 0, 1)), gh(i + vec3(1, 0, 1)), f.x), mix(gh(i + vec3(0, 1, 1)), gh(i + 1.0), f.x), f.y), f.z); }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float blot = gn(gAt * 7.0) * 0.6 + gn(gAt * 23.0) * 0.4;
        ${drain ? 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.1);' : ''}
        diffuseColor.rgb *= 0.55 + blot * 0.95;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.028, 0.012), smoothstep(0.56, 0.74, gn(gAt * 3.3 + 11.0)) * 0.65);`);
    };
    m.customProgramCacheKey = () => drain ? 'grime-drain' : 'grime';
    return m;
  }
  // every colour is pulled most of the way to ash; only blood keeps any of itself
  function ash(col, keepIt = 0.14) {
    const c = new T3.Color(col), grey = c.r * 0.3 + c.g * 0.59 + c.b * 0.11, red = c.r > 2.2 * c.g && c.r > 2.2 * c.b;
    const left = red ? 0.6 : keepIt;
    return c.setRGB(grey + (c.r - grey) * left, (grey + (c.g - grey) * left) * 0.99, (grey + (c.b - grey) * left) * 0.96);
  }
  // the colours a person chose for themselves fade only a little
  const own = col => mats['own' + col] ||= grime(new T3.MeshLambertMaterial({ color: ash(col, 0.62) }));
  const mat = (col, more) => mats[col + JSON.stringify(more || '')] ||= grime(new T3.MeshLambertMaterial({ ...more, color: ash(col), ...(more && more.emissive && { emissive: ash(more.emissive) }) }));
  const shiny = col => mat(col, { emissive: col, emissiveIntensity: 0.1 });
  const glow = col => mats['glow' + col] ||= new T3.MeshBasicMaterial({ color: ash(col, 0.3) });
  function part(parent, geo, m, x = 0, y = 0, z = 0) {
    const mesh = new T3.Mesh(geo, typeof m === 'string' ? mat(m) : m);
    mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
  }
  const keep = (key, make) => geos[key] ||= make();
  const ball = (r, d = 14) => keep('b' + r + ':' + d, () => new T3.SphereGeometry(r, Math.max(d, 28), Math.max(d - 4, 20)));
  const block = (x, y, z) => keep('k' + x + ':' + y + ':' + z, () => new T3.BoxGeometry(x, y, z));
  const tube = (a, b, h, n = 10) => keep('t' + a + ':' + b + ':' + h + ':' + n, () => new T3.CylinderGeometry(a, b, h, n > 4 ? Math.max(n, 16) : n));
  const cone = (r, h, n = 10) => keep('c' + r + ':' + h + ':' + n, () => new T3.ConeGeometry(r, h, n > 4 ? Math.max(n, 16) : n));
  const ring = (r, t, arc = Math.PI * 2) => keep('r' + r + ':' + t + ':' + arc, () => new T3.TorusGeometry(r, t, 14, 40, arc));
  const gemGeo = r => keep('o' + r, () => new T3.OctahedronGeometry(r));
  const rockGeo = r => keep('d' + r, () => new T3.SphereGeometry(r, 18, 14));
  const dome = r => keep('dome' + r, () => new T3.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2));

  function register(name, group, clips) {
    group.updateMatrixWorld(true);
    group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = !o.isSkinnedMesh; } });
    models[name] = { scene: group, clips: clips || [], box: new T3.Box3().setFromObject(group) };
  }
  // trees of our own: each is squeezed into one painted shape, so a whole wood costs little to draw
  function paintedShape(parts) {
    const pos = [], nor = [], col = [], c = new T3.Color(), o = new T3.Object3D(), v = new T3.Vector3(), n = new T3.Matrix3();
    for (const [geo, colour, at, size = [1, 1, 1], turn = [0, 0, 0]] of parts) {
      o.position.set(...at); o.scale.set(...size); o.rotation.set(...turn); o.updateMatrix(); n.getNormalMatrix(o.matrix); c.copy(ash(colour));
      const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, q = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrix); pos.push(v.x, v.y, v.z);
        const lit = 0.86 + 0.14 * Math.max(0, q.getY(i)); col.push(c.r * lit, c.g * lit, c.b * lit);
        v.fromBufferAttribute(q, i).applyMatrix3(n).normalize(); nor.push(v.x, v.y, v.z);
      }
    }
    const g = new T3.BufferGeometry();
    for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(name, new T3.Float32BufferAttribute(list, 3));
    return new T3.Mesh(g, mats.painted ||= grime(new T3.MeshLambertMaterial({ vertexColors: true })));
  }
  function plantWoods() {
    const leaf = new T3.SphereGeometry(1, 20, 14), stem = new T3.CylinderGeometry(0.7, 1, 1, 16), spike = new T3.ConeGeometry(1, 1, 16), dot = new T3.SphereGeometry(1, 14, 10);
    const trunk = (col, r, h, lean = 0) => [stem, col, [lean * h / 2, h / 2, 0], [r, h, r], [0, 0, -lean]];
    const crown = (col, x, y, z, r, flat = 0.85) => [leaf, col, [x, y, z], [r, r * flat, r]];
    // nothing has a leaf left: each sort keeps only the height and lean of what it was
    let sorts = 0;
    const make = name => {
      const n = ++sorts, tall = 2 + (n % 4) * 0.45, col = ['#4a403a', '#6a625a', '#38302c', '#8a8278'][n % 4];
      const parts = [[stem, col, [0, tall / 2, 0], [0.13, tall, 0.13]]];
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + n, y = tall * (0.42 + i * 0.1), len = 0.85 - i * 0.09, lean = 0.75 + (i % 3) * 0.2;
        const x = Math.cos(a) * Math.sin(lean), z = Math.sin(a) * Math.sin(lean), up = Math.cos(lean);
        parts.push([stem, col, [x * len / 2, y + up * len / 2, z * len / 2], [0.038, len, 0.038], [z ? Math.asin(Math.sin(lean) * Math.sin(a)) : 0, 0, -Math.atan2(x, up)]]);
        parts.push([spike, col, [x * len * 0.8, y + up * len * 0.8 + 0.17, z * len * 0.8], [0.022, 0.38, 0.022], [z * 0.3, 0, -x * 0.3]]);
      }
      register('veg_' + name, new T3.Group().add(paintedShape(parts)));
    };
    make('oak', [trunk('#6b4a2e', 0.17, 1.1), crown('#4f8a3a', 0, 1.6, 0, 0.75), crown('#5f9c42', 0.5, 1.35, 0.15, 0.48), crown('#447a34', -0.48, 1.4, -0.1, 0.5), crown('#6aab4c', 0.05, 2.05, 0.1, 0.45)]);
    make('birch', [trunk('#e8e4da', 0.09, 1.8), ...[0.35, 0.8, 1.25].map(y => [stem, '#3a3a38', [0, y, 0], [0.093, 0.05, 0.093]]), crown('#9cc456', 0, 2.05, 0, 0.45, 1.2), crown('#b4d466', 0.2, 1.65, 0.1, 0.3), crown('#86b048', -0.2, 1.8, -0.08, 0.32)]);
    make('blossom', [trunk('#7a4e42', 0.13, 0.9, 0.12), crown('#f4a7c4', 0.1, 1.35, 0, 0.62), crown('#fbc4d8', 0.55, 1.2, 0.2, 0.38), crown('#e88ab0', -0.35, 1.2, -0.15, 0.4), ...[[0.7, 0.03, 0.4], [-0.5, 0.03, 0.2], [0.1, 0.03, -0.6]].map(at => [dot, '#fbc4d8', at, [0.07, 0.02, 0.07]])]);
    make('maple', [trunk('#5e3c28', 0.15, 1), crown('#d8602c', 0, 1.5, 0, 0.66), crown('#e8912f', 0.45, 1.3, 0.1, 0.42), crown('#b8402a', -0.4, 1.35, -0.1, 0.45), crown('#eab030', 0, 1.92, 0.08, 0.38)]);
    make('redwood', [trunk('#8a4a32', 0.24, 2.2), ...[[1.55, 0.85], [2.15, 0.72], [2.7, 0.56], [3.2, 0.4]].map(([y, r], i) => [spike, i % 2 ? '#2f6a3c' : '#387844', [0, y, 0], [r, 0.95, r]])]);
    make('snowpine', [trunk('#5e3c28', 0.14, 0.7), ...[[0.95, 0.72], [1.45, 0.56], [1.9, 0.4]].flatMap(([y, r]) => [[spike, '#2f5e48', [0, y, 0], [r, 0.8, r]], [spike, '#eef6fc', [0, y + 0.19, 0], [r * 0.62, 0.45, r * 0.62]]])]);
    make('willow', [trunk('#6b5a3a', 0.18, 1.2), crown('#8aa850', 0, 1.6, 0, 0.72, 0.6), ...Array.from({ length: 14 }, (_, i) => [stem, i % 2 ? '#8aa850' : '#9cba5c', [Math.cos(i * 0.449) * 0.62, 1.12, Math.sin(i * 0.449) * 0.62], [0.05, 0.85 + (i % 3) * 0.18, 0.05]])]);
    make('palm', [trunk('#a07a4a', 0.11, 1.9, 0.14), ...Array.from({ length: 7 }, (_, i) => [spike, i % 2 ? '#4f9a46' : '#5fae50', [0.27 + Math.cos(i * 0.9) * 0.45, 1.86, Math.sin(i * 0.9) * 0.45], [0.13, 0.95, 0.04], [Math.sin(i * 0.9) * 1.8, 0, -Math.cos(i * 0.9) * 1.8]]), ...[0, 2, 4].map(i => [dot, '#8a5a2a', [0.27 + Math.cos(i) * 0.12, 1.76, Math.sin(i) * 0.12], [0.11, 0.11, 0.11]])]);
    make('cactus', [trunk('#4f8a52', 0.19, 1.5), [leaf, '#5a9a5a', [0, 1.5, 0], [0.15, 0.15, 0.15]], ...[[-1, 0.75], [1, 1.0]].flatMap(([s, y]) => [[stem, '#4f8a52', [s * 0.25, y, 0], [0.09, 0.34, 0.09], [0, 0, -s * 1.5708]], [stem, '#4f8a52', [s * 0.4, y + 0.24, 0], [0.09, 0.5, 0.09]], [leaf, '#5a9a5a', [s * 0.4, y + 0.49, 0], [0.085, 0.085, 0.085]]]), [dot, '#f46a9a', [0, 1.66, 0], [0.08, 0.06, 0.08]]]);
    make('dead', [trunk('#6a5a50', 0.13, 1.5), ...[[-1, 0.9, 0.7], [1, 1.2, 0.6], [-1, 1.4, 0.45]].map(([s, y, h]) => [stem, '#6a5a50', [s * h * 0.38, y + h * 0.3, 0], [0.05, h, 0.05], [0, 0, -s * 0.9]])]);
  }
  // what grows at your feet and can be walked straight through
  const bush = () => keep('bush', () => paintedShape([[new T3.IcosahedronGeometry(1, 1), '#4f8a3a', [0, 0.14, 0], [0.24, 0.18, 0.24]], [new T3.IcosahedronGeometry(1, 0), '#62a044', [0.17, 0.11, 0.08], [0.16, 0.13, 0.16]], [new T3.IcosahedronGeometry(1, 0), '#3f7430', [-0.15, 0.1, -0.06], [0.15, 0.12, 0.15]], [new T3.IcosahedronGeometry(1, 0), '#e8505a', [0.06, 0.3, 0.08], [0.035, 0.035, 0.035]]]).geometry);
  const fern = () => keep('fern', () => paintedShape(Array.from({ length: 6 }, (_, i) => [new T3.ConeGeometry(1, 1, 4), i % 2 ? '#4a8a3c' : '#5c9e48', [Math.cos(i * 1.047) * 0.14, 0.13, Math.sin(i * 1.047) * 0.14], [0.07, 0.42, 0.02], [Math.sin(i * 1.047) * 0.9, 0, -Math.cos(i * 1.047) * 0.9]])).geometry);
  // a herb: leaves, and a bright head in its own colour
  const HERB_LOOK = { dewleaf: '#c8d4d0', heartberry: '#8a1410', windseed: '#d8d4c4', ironroot: '#7c8088', nightshade: '#4a3a54', moonpetal: '#e8e4f0', frostbell: '#a8bcc8', emberbloom: '#9a5a30' };
  function herb(g, id) {
    for (const [a, h] of [[0, 0.46], [2.2, 0.28], [4.1, 0.34]]) part(g, tube(0.008, 0.016, h, 5), '#6a6258', Math.cos(a) * 0.07, h / 2, Math.sin(a) * 0.07).rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
    part(g, ball(0.065, 8), glow(HERB_LOOK[id]), 0.14, 0.47, 0);
  }
  function load() {
    return loadAll().then(blight);
  }
  // nothing green is left, and nothing is painted
  // where you are on the picture (pixels), how far off, and how wide a hole to leave round you
  const cut = { value: new T3.Vector4(0, 0, 0, 1) };
  function seeThrough(m) {
    m.onBeforeCompile = shader => {
      shader.uniforms.cut = cut;
      shader.fragmentShader = 'uniform vec4 cut;\n' + shader.fragmentShader.replace('void main() {', `void main() {
        if (1.0 / gl_FragCoord.w < cut.z - 0.7) {
          float away = length((gl_FragCoord.xy - cut.xy) / vec2(cut.w, cut.w * 1.35));
          if (away < 0.75 + 0.25 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;
        }`);
    };
    m.customProgramCacheKey = () => 'see-through';
    return m;
  }

  // ---------- the buildings: a small town that was lived in, and then was not ----------
  // Painted surfaces, drawn here: brick, weatherboard, slate, stone and old timber.
  const skins = {};
  function surface(kind) {
    if (skins[kind]) return skins[kind];
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    let n = 7 + kind.length * 131; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
    const shade = ([r, gr, b], k) => `rgb(${r * k | 0},${gr * k | 0},${b * k | 0})`;
    const fill = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const courses = (base, mortar, rows, wide, gap) => {
      fill(mortar, 0, 0, 256, 256);
      const h = 256 / rows;
      for (let j = 0; j < rows; j++) for (let x = -(j % 2) * wide / 2; x < 256; x += wide) {
        const col = shade(base, 0.75 + rnd() * 0.5);
        for (const dx of [0, 256]) fill(col, x + gap + dx, j * h + gap, wide - gap * 2, h - gap);
        if (kind === 'slate') fill('#0008', x + gap, j * h + h - 5, wide - gap * 2, 5);
      }
    };
    if (kind === 'brick') courses([122, 66, 52], '#6b625a', 16, 42.67, 1.5);
    else if (kind === 'stone') courses([124, 120, 110], '#46423c', 8, 51.2, 2);
    else if (kind === 'slate') courses([72, 70, 74], '#121214', 10, 32, 1);
    else {   // boards: weatherboard lies flat, planks stand up
      const up = kind === 'planks', base = kind === 'planks' ? [96, 74, 54] : [158, 154, 138];
      for (let i = 0; i < 10; i++) {
        const a = i * 25.6;
        fill(shade(base, 0.82 + rnd() * 0.3), up ? a : 0, up ? 0 : a, up ? 25.6 : 256, up ? 256 : 25.6);
        fill('#000a', up ? a : 0, up ? 0 : a + 22, up ? 2 : 256, up ? 256 : 3.6);
      }
      for (let i = 0; i < 90; i++) fill(rnd() < 0.5 ? '#4a3626aa' : '#0003', rnd() * 256, rnd() * 256, up ? 3 : 8 + rnd() * 30, up ? 8 + rnd() * 30 : 3);   // peeled paint
    }
    // damp, soot and long streaks
    for (let i = 0; i < 70; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 8 + rnd() * 34, s = g.createRadialGradient(x, y, 0, x, y, r);
      s.addColorStop(0, rnd() < 0.3 ? 'rgba(74,36,14,0.45)' : 'rgba(12,14,10,0.42)'); s.addColorStop(1, 'rgba(0,0,0,0)');
      fill(s, x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 26; i++) fill('rgba(22,16,10,0.3)', rnd() * 256, rnd() * 180, 1 + rnd() * 3, 20 + rnd() * 90);
    for (let i = 0; i < 2200; i++) fill(rnd() < 0.5 ? '#0003' : '#fff1', rnd() * 256, rnd() * 256, 2, 2);
    const map = new T3.CanvasTexture(c);
    map.wrapS = map.wrapT = T3.RepeatWrapping; map.encoding = T3.sRGBEncoding; map.anisotropy = 8;
    return skins[kind] = seeThrough(new T3.MeshLambertMaterial({ map, side: T3.DoubleSide }));
  }
  const TEXTURED = ['brick', 'stone', 'slate', 'siding', 'planks'];

  // Each building fills the same box as the model it replaces, so it stands on the same tiles.
  function derelict(name) {
    const [W, H, D, EAVES] = M.sizeOf(name), u = 1;   // built in tiles, at true size
    let n = [...name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 99991, 7);
    const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
    const piles = new Map();   // surface or colour -> shapes, joined into one mesh each
    const put = (skin, geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(new T3.Matrix4().compose(V3(x, y, z), new T3.Quaternion().setFromEuler(new T3.Euler(rx, ry, rz, 'YXZ')), V3(1, 1, 1)));
      (piles.get(skin) || piles.set(skin, []).get(skin)).push(g);
    };
    const slab = (skin, w, h, d, x, y, z, rx, ry, rz) => put(skin, new T3.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
    const shape = (skin, pts, x, y, z, ry = 0) => {   // a flat piece from triangle corners
      const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals();
      put(skin, g, x, y, z, 0, ry);
    };
    const trim = '#6e695c';

    // one side of a block: u along the wall, y up, o out from it
    const side = (cx, cz, w, d, turn) => {
      const ry = turn * Math.PI / 2, out = (turn % 2 ? w : d) / 2, wide = turn % 2 ? d : w;
      return { wide, ry, at: (a, y, o) => [cx + Math.cos(ry) * a + Math.sin(ry) * (out + o), y, cz - Math.sin(ry) * a + Math.cos(ry) * (out + o)] };
    };
    const bit = (s, skin, w, h, d, a, y, o, lean = 0) => slab(skin, w, h, d, ...s.at(a, y, o), 0, s.ry, lean);

    // a sash window in a proper frame, with its sill, and what has happened to it since
    function sash(s, a, y, w, h, arched) {
      const t = u * 0.045, lit = rnd() < 0.07, boarded = rnd() < 0.3, broken = rnd() < 0.3;
      bit(s, lit ? 'lit' : '#030304', w, h, t * 0.3, a, y, t * 0.1);
      for (const e of [-1, 1]) bit(s, trim, t, h + t * 2, t * 1.6, a + e * (w + t) / 2, y, t * 0.6);
      bit(s, trim, w + t * 2, t, t * 1.6, a, y + (h + t) / 2, t * 0.6);
      bit(s, 'stone', w + t * 5, t * 1.4, t * 3.2, a, y - h / 2 - t, t * 1.2);        // sill
      if (arched) put(trim, new T3.TorusGeometry((w + t) / 2, t * 0.7, 6, 20, Math.PI), ...s.at(a, y + h / 2, t * 0.6), 0, s.ry);
      else bit(s, 'stone', w + t * 5, t * 2, t * 2, a, y + h / 2 + t * 2, t * 0.8);   // lintel
      if (!broken) { bit(s, trim, w, t * 0.7, t, a, y, t * 0.5); bit(s, trim, t * 0.5, h, t, a, y, t * 0.5); }
      else { const p = s.at(a, y, t * 0.35); shape('#26303a', [[-w / 2, h / 2, 0], [-w * 0.1, h / 2, 0], [-w / 2, -h * 0.1, 0], [w / 2, -h / 2, 0], [w * 0.05, -h / 2, 0], [w / 2, h * 0.15, 0]], ...p, s.ry); }
      if (boarded) for (let i = 0; i < 3; i++) bit(s, 'planks', w * 1.45, h * 0.15, t, a + (rnd() - 0.5) * w * 0.15, y + (i - 1) * h * 0.3, t * 1.8, (rnd() - 0.5) * 0.35);
      else if (rnd() < 0.3) for (const e of [-1, 1]) {   // shutters, one of them hanging
        const hang = e > 0 && rnd() < 0.6;
        bit(s, 'planks', w * 0.46, h, t, a + e * (w * 0.76 + t), y - (hang ? h * 0.08 : 0), t * 1.2, hang ? -0.22 : 0);
      }
    }
    function door(s, a, w, h, base) {
      const t = u * 0.05;
      bit(s, '#020202', w, h, t * 0.3, a, base + h / 2, t * 0.1);
      for (const e of [-1, 1]) bit(s, trim, t * 1.4, h + t, t * 2.4, a + e * (w + t) / 2, base + h / 2, t);
      bit(s, trim, w + t * 4, t * 2, t * 2.4, a, base + h + t, t);
      const leaf = w * 0.86, [x, y, z] = s.at(a + w * 0.07, base + h / 2, t * 2.4);
      slab('planks', leaf, h * 0.98, t, x, y, z, 0, s.ry - 0.28, 0);                  // it has been left ajar
      for (const [px, py] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const [qx, qy, qz] = s.at(a + w * 0.07 + px * leaf * 0.2, base + h / 2 + py * h * 0.22, t * 3.2 + px * leaf * 0.06); slab('#2a1e14', leaf * 0.28, h * 0.3, t * 0.3, qx, qy, qz, 0, s.ry - 0.28, 0); }
      put('#5a4a26', new T3.SphereGeometry(t * 0.7, 12, 8), ...s.at(a + leaf * 0.36, base + h * 0.47, t * 6));
      for (let i = 0; i < 2; i++) bit(s, 'stone', w * (1.7 - i * 0.35), base / 2, u * (0.34 - i * 0.14), a, base * (i + 0.5) / 2, u * (0.17 - i * 0.07));
    }
    // a pitched roof with real thickness and eaves, ridge along x
    function roof(x, y, z, w, d, rise, gable) {
      const over = u * 0.16, run = d / 2 + over, slope = Math.atan2(rise, d / 2), len = run / Math.cos(slope), t = u * 0.06;
      for (const e of [-1, 1]) {
        const cy = y + rise - Math.sin(slope) * len / 2 + t * 0.5, cz = z + e * Math.cos(slope) * len / 2;
        slab('slate', w + over * 2, t, len, x, cy, cz, e * slope);
        slab(trim, w + over * 2, t * 1.6, t * 0.8, x, y + rise - Math.sin(slope) * len, z + e * run);          // gutter
        for (const k of [-1, 1]) slab(trim, t, t * 1.7, len, x + k * (w / 2 + over), cy - t * 0.3, cz, e * slope);   // barge boards
      }
      slab('#1c1a1a', w + over * 2.2, t * 1.4, t * 3, x, y + rise + t, z);
      for (const k of [-1, 1]) shape(gable, [[0, 0, -d / 2], [0, 0, d / 2], [0, rise, 0]], x + k * w / 2, y, z);
    }
    function chimney(x, z, base, top) {
      slab('brick', u * 0.5, top - base, u * 0.5, x, (base + top) / 2, z);
      slab('stone', u * 0.62, u * 0.12, u * 0.62, x, top, z);
      for (const e of [-1, 1]) put('#3a1c12', new T3.CylinderGeometry(u * 0.045, u * 0.055, u * 0.14, 14), x + e * u * 0.065, top + u * 0.1, z);
    }
    function house(w, h, d, cx, skin) {
      const base = 0.22, rise = Math.max(1, Math.min(H - h - 0.5, d * 0.42));
      slab('stone', w + u * 0.1, base, d + u * 0.1, cx, base / 2, 0);
      slab(skin, w, h - base, d, cx, (h + base) / 2, 0);
      for (const e of [-1, 1]) for (const k of [-1, 1]) slab(skin === 'brick' ? 'stone' : trim, u * 0.08, h - base, u * 0.08, cx + e * w / 2, (h + base) / 2, k * d / 2);
      roof(cx, h, 0, w, d, rise, skin);
      chimney(cx + w * 0.28, -d * 0.2, h, h + rise + u * 0.3);
      const storeys = h > 4.2 ? 2 : 1, floor = (h - base) / storeys, ww = 0.72, wh = 1.15;
      for (let turn = 0; turn < 4; turn++) {
        const s = side(cx, 0, w, d, turn), across = Math.max(1, Math.floor(s.wide / 1.5));
        for (let j = 0; j < storeys; j++) for (let i = 0; i < across; i++) {
          const a = ((i + 0.5) / across - 0.5) * s.wide * 0.94;
          if (turn === 0 && j === 0 && i === Math.floor(across / 2)) door(s, a, 0.95, 1.9, base);
          else sash(s, a, base + floor * (j + 0.52), ww, wh);
        }
        if (turn === 1 || turn === 3) bit(s, '#1a1612', u * 0.05, h - base, u * 0.05, s.wide / 2 - u * 0.12, (h + base) / 2, u * 0.05);   // downpipe
      }
      // a porch roof over the door
      const s = side(cx, 0, w, d, 0), y = base + 2.22, across = Math.max(1, Math.floor(w / 1.5)), mid = ((Math.floor(across / 2) + 0.5) / across - 0.5) * w * 0.94;
      slab('slate', 1.6, 0.08, 0.8, ...s.at(mid, y, 0.36), 0.34);
      for (const e of [-1, 1]) bit(s, trim, 0.07, 0.5, 0.07, mid + e * 0.7, y - 0.3, 0.14, e * 0.5);
    }
    function cylinder(skin, rt, rb, h, x, y, z) {
      const g = new T3.CylinderGeometry(rt, rb, h, 36, 1, true), a = g.attributes.uv;
      for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * Math.PI * 2 * rb / (u * 1.4), a.getY(i) * h / (u * 1.4));
      g.userData.mapped = true;
      const flat = g.toNonIndexed(); flat.userData.mapped = true;
      put(skin, flat, x, y, z);
      (piles.get(skin).at(-1)).userData.mapped = true;
    }
    function round(r, h, x, z, skin) {
      cylinder(skin, r * 0.82, r, h, x, h / 2, z);
      put('stone', new T3.TorusGeometry(r * 1.01, u * 0.06, 10, 40), x, u * 0.1, z, Math.PI / 2);
      for (let j = 0; j < 3; j++) {
        const y = h * (0.36 + j * 0.22), at = r - r * 0.18 * y / h, turn = j % 4;
        sash(side(x, z, at * 2 - u * 0.02, at * 2 - u * 0.02, turn), 0, y, 0.6, 1.15, true);
        sash(side(x, z, at * 2 - u * 0.02, at * 2 - u * 0.02, turn + 2), 0, y, 0.6, 1.15, true);
      }
      door(side(x, z, r * 1.96, r * 1.96, 0), 0, 0.95, 1.9, 0.2);
    }

    if (/well/.test(name)) {
      cylinder('stone', W * 0.34, W * 0.36, H * 0.34, 0, H * 0.17, 0);
      put('stone', new T3.TorusGeometry(W * 0.34, W * 0.05, 10, 36), 0, H * 0.34, 0, Math.PI / 2);
      put('#020202', new T3.CircleGeometry(W * 0.32, 36), 0, H * 0.3, 0, -Math.PI / 2);
      for (const e of [-1, 1]) slab('planks', W * 0.07, H * 0.72, W * 0.07, e * W * 0.36, H * 0.36, 0);
      roof(0, H * 0.7, 0, W * 0.78, W * 0.56, H * 0.22, 'planks');
      put('planks', new T3.CylinderGeometry(W * 0.035, W * 0.035, W * 0.72, 14), 0, H * 0.62, 0, 0, 0, Math.PI / 2);
      put('#17110c', new T3.CylinderGeometry(W * 0.007, W * 0.007, H * 0.2, 6), W * 0.05, H * 0.52, 0);
      put('planks', new T3.CylinderGeometry(W * 0.09, W * 0.07, H * 0.12, 16, 1, true), W * 0.05, H * 0.38, 0);
    } else if (/market/.test(name)) {
      for (const x of [-1, 1]) for (const z of [-1, 1]) slab('planks', W * 0.05, H * 0.72, W * 0.05, x * W * 0.4, H * 0.36, z * D * 0.34);
      slab('planks', W * 0.88, H * 0.05, D * 0.5, 0, H * 0.3, D * 0.14);
      slab('planks', W * 0.84, H * 0.26, D * 0.03, 0, H * 0.14, D * 0.38);
      roof(0, H * 0.7, 0, W * 0.82, D * 0.72, H * 0.2, 'planks');
      for (let i = -1; i <= 1; i++) { put('#17100c', new T3.CylinderGeometry(W * 0.006, W * 0.006, H * 0.16, 6), i * W * 0.24, H * 0.62, D * 0.3); put('#3a1412', new T3.SphereGeometry(W * 0.05, 16, 12), i * W * 0.24, H * 0.51, D * 0.3); }
      for (const x of [-0.28, 0.1, 0.3]) slab('planks', W * 0.14, H * 0.1, W * 0.12, x * W, H * 0.38, D * 0.14, 0, rnd(), 0);
    } else if (/church/.test(name)) {
      const nw = W * 0.62, cx = W * 0.17, h = H * 0.4, base = u * 0.16, rise = D * 0.4;
      slab('stone', nw + u * 0.1, base, D * 0.86 + u * 0.1, cx, base / 2, 0);
      slab('stone', nw, h - base, D * 0.8, cx, (h + base) / 2, 0);
      roof(cx, h, 0, nw, D * 0.8, rise, 'stone');
      for (const turn of [0, 2]) { const s = side(cx, 0, nw, D * 0.8, turn); for (let i = 0; i < 3; i++) { const a = (i - 1) * nw * 0.3; sash(s, a, h * 0.55, 0.8, h * 0.46, true); for (const e of [-1, 1]) bit(s, 'stone', u * 0.14, h * 0.8, u * 0.2, a + e * nw * 0.15, h * 0.4, u * 0.08); } }
      const tx = -W * 0.3, t = W * 0.3, th = H * 0.7;
      slab('stone', t, th, t, tx, th / 2, 0);
      for (const y of [th * 0.36, th * 0.72, th]) slab('stone', t * 1.1, u * 0.09, t * 1.1, tx, y, 0);
      put('slate', new T3.ConeGeometry(t * 0.74, H * 0.3, 4), tx, th + H * 0.15, 0, 0, Math.PI / 4);
      slab('#1a1612', u * 0.06, u * 0.5, u * 0.06, tx, H + u * 0.2, 0, 0, 0, 0.12);
      slab('#1a1612', u * 0.3, u * 0.06, u * 0.06, tx - u * 0.03, H + u * 0.3, 0, 0, 0, 0.12);
      const front = side(tx, 0, t, t, 0);
      door(front, 0, 1.3, 2.3, 0.22);
      for (let turn = 0; turn < 4; turn++) sash(side(tx, 0, t, t, turn), 0, th * 0.86, 0.65, 1.2, true);
      put('#8a8472', new T3.CircleGeometry(t * 0.2, 28), ...front.at(0, th * 0.56, u * 0.03));
      bit(front, '#0a0806', u * 0.03, t * 0.14, u * 0.02, 0, th * 0.56 + t * 0.06, u * 0.05);
      bit(front, '#0a0806', t * 0.1, u * 0.03, u * 0.02, t * 0.045, th * 0.56, u * 0.05);
    } else if (/tower/.test(name)) {
      const r = Math.min(W, D) * 0.4, h = H * 0.86;
      round(r, h, 0, 0, 'stone');
      put('stone', new T3.TorusGeometry(r * 0.86, u * 0.08, 10, 40), 0, h, 0, Math.PI / 2);
      for (let i = 0; i < 10; i++) if (rnd() < 0.75) { const a = i / 10 * Math.PI * 2; slab('stone', u * 0.28, u * 0.3 * (0.5 + rnd()), u * 0.18, Math.sin(a) * r * 0.82, h + u * 0.18, Math.cos(a) * r * 0.82, 0, a); }
    } else if (/windmill/.test(name)) {
      const r = Math.min(W, D) * 0.34, h = H * 0.68;
      round(r, h, 0, -D * 0.08, 'brick');
      put('slate', new T3.ConeGeometry(r * 0.96, H * 0.18, 36), 0, h + H * 0.09, -D * 0.08);
      const hub = H * 0.64, z = D * 0.34;
      put('planks', new T3.CylinderGeometry(u * 0.07, u * 0.07, D * 0.3, 14), 0, hub, z - D * 0.15, Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.55, len = H * (i === 2 ? 0.2 : 0.36), c = Math.cos(a), s = Math.sin(a);
        slab('planks', len, u * 0.07, u * 0.05, c * len / 2, hub + s * len / 2, z, 0, 0, a);
        slab('planks', len * 0.75, u * 0.03, u * 0.03, c * len * 0.6 - s * u * 0.36, hub + s * len * 0.6 + c * u * 0.36, z, 0, 0, a);
        for (let k = 2; k <= 9; k++) if (rnd() < 0.8) slab('planks', u * 0.03, u * 0.4, u * 0.025, c * len * k / 9.2 - s * u * 0.19, hub + s * len * k / 9.2 + c * u * 0.19, z, 0, 0, a);
      }
    } else {
      house(W, EAVES, D, 0, /tavern|blacksmith|mine|home_B_red/.test(name) ? 'brick' : /lumber/.test(name) ? 'planks' : 'siding');
      if (/tavern/.test(name)) { const s = side(0, 0, W, D, 0); bit(s, '#1a1612', 0.08, 0.08, 1, W * 0.4, 2.9, 0.5); bit(s, 'planks', 0.1, 0.7, 0.85, W * 0.4, 2.4, 0.68, 0.06); }
    }

    const group = new T3.Group();
    for (const [skin, list] of piles) {
      const pos = [], nor = [], uv = [], k = 1 / (u * 1.4);
      for (const g of list) {
        const p = g.attributes.position, q = g.attributes.normal, m = g.userData.mapped && g.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = q.getX(i), ny = q.getY(i), nz = q.getZ(i);
          pos.push(x, y, z); nor.push(nx, ny, nz);
          if (m) uv.push(m.getX(i), m.getY(i));
          else if (Math.abs(ny) > 0.55) uv.push(x * k, z * k * 1.5);
          else if (Math.abs(nx) > Math.abs(nz)) uv.push(z * k, y * k);
          else uv.push(x * k, y * k);
        }
      }
      const geo = new T3.BufferGeometry();
      geo.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2));
      const plain = () => skins[skin] ||= seeThrough(skin === 'lit' ? new T3.MeshBasicMaterial({ color: '#7a6228' }) : new T3.MeshLambertMaterial({ color: skin, side: T3.DoubleSide }));
      group.add(new T3.Mesh(geo, TEXTURED.includes(skin) ? surface(skin) : plain()));
    }
    return group;
  }

  function blight() {
    const dead = (name, list) => {
      if (!models[name]) return;
      const box = models[name].box, tall = box.max.y - box.min.y, wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z), g = new T3.Group();
      list.forEach(([from, x, z, k, turn]) => { const m = models[from], copy = m.scene.clone(true), inner = new T3.Group(); copy.position.y = -m.box.min.y; inner.add(copy); inner.scale.setScalar(tall * k / (m.box.max.y - m.box.min.y)); inner.position.set(x * wide, box.min.y, z * wide); inner.rotation.y = turn; g.add(inner); });
      register(name, g);
    };
    const one = from => [[from, 0, 0, 1.1, 1]], wood = [['tree_dead_large', -0.24, -0.14, 1, 0], ['tree_dead_medium', 0.26, 0.04, 0.85, 2], ['tree_dead_large', -0.02, 0.27, 0.78, 4]];
    dead('tree_single_A', one('tree_dead_large')); dead('tree_single_B', one('tree_dead_medium'));
    dead('tree_pine_orange_large', one('tree_dead_large')); dead('tree_pine_yellow_large', one('tree_dead_medium'));
    dead('trees_A_medium', wood); dead('trees_B_medium', wood);
    for (const [name, m] of Object.entries(models)) if (name.startsWith('building_')) if (M.sizeOf(name)) register(name, derelict(name));
    const done = new Set();
    for (const [name, m] of Object.entries(models)) if (!CHAR_MODEL.test(name)) m.scene.traverse(o => {
      if (!o.isMesh || done.has(o.material)) return;
      done.add(o.material); if (name.startsWith('building_')) return;
      o.material.color.multiply(new T3.Color(/tree|mountain|hills|water|rock/.test(name) ? '#4a3e46' : '#6e5a5c'));
      grime(o.material, true);   // the bright paint has faded, run and rusted
    });
  }
  const CHAR_MODEL = /^(Knight|Rogue|Barbarian|Mage|Skeleton)/;
  function loadAll() {
    const loader = new T3.GLTFLoader();
    const all = Object.entries(ASSETS).map(([name, b64]) => new Promise((ok, bad) => {
      const bin = atob(b64), buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      loader.parse(buf.buffer, '', gl => { register(name, gl.scene, gl.animations); ok(); }, bad);
    }));
    // where the toadstool houses stood: sagging board sheds, door open on the dark
    const house = new T3.Group();
    part(house, block(0.86, 0.6, 0.78), '#5a5048', 0, 0.3, 0).rotation.z = 0.05;
    for (const [s, tilt] of [[-1, 0.62], [1, -0.48]]) part(house, block(0.62, 0.05, 0.94), '#3a342f', s * 0.23, s < 0 ? 0.74 : 0.71, 0).rotation.z = tilt;
    part(house, block(0.26, 0.44, 0.03), glow('#000000'), 0.02, 0.22, 0.4);
    part(house, block(0.24, 0.44, 0.03), '#4a3c30', 0.24, 0.22, 0.47).rotation.y = -0.9;
    for (const x of [-0.3, -0.2, 0.3]) part(house, block(0.05, 0.5, 0.02), '#2e2824', x, 0.3 + x * 0.1, 0.4).rotation.z = x * 0.8;
    register('shroomhouse', house);
    plantWoods();
    return Promise.all(all);
  }
  function prop(name, height) {
    const m = models[name], o = m.scene.clone(true);
    o.scale.setScalar(height / (m.box.max.y - m.box.min.y));
    o.position.y = -m.box.min.y * o.scale.y;
    const holder = new T3.Group(); holder.add(o); return holder;
  }
  const raw = name => models[name].scene.clone(true);

  // ---------- gear: the same model is worn, held and drawn in your satchel ----------
  // ordinary, heavy, dirty things. Held at y = 0, the business end up the y axis
  function weapon(it) {
    const g = new T3.Group(), t = it.tier || 0, col = it.color;
    const metal = t >= 3 ? shiny(col) : mat(col), dark = '#2e3034', wood = '#5a402a', rag = '#6a5a48';
    const bar = (a, b, r, c) => limb(g, a, b, r, c, 1);
    const flat = (w, h, y, z, c = metal) => part(g, block(0.045, h, w), c, 0, y, z);   // a blade in the plane of the swing
    if (it.cls === 'axe') {
      bar([0, -0.3, 0], [0, 1.25, 0], 0.045, wood); bar([0, -0.14, 0], [0, 0.14, 0], 0.056, rag);
      if (t === 1 || t === 4) { part(g, block(0.2, 0.22, 0.52), metal, 0, 1.22, 0); for (const z of [-0.27, 0.27]) part(g, block(0.23, 0.25, 0.05), dark, 0, 1.22, z); }   // a sledge
      else { flat(0.34, 0.3, 1.16, 0.18); flat(0.08, 0.42, 1.16, 0.36); part(g, block(0.1, 0.16, 0.16), t === 2 ? '#8a1a12' : dark, 0, 1.18, -0.06); if (t === 2 || t === 5) bar([0, 1.18, -0.1], [0, 1.24, -0.34], 0.035, metal); }
    } else if (it.cls === 'bow') {   // a gun: the barrel lies along z, the grip under your hand
      const long = t === 0 ? 0.38 : 0.95, twin = t === 2 || t === 4;
      bar([0, -0.14, -0.04], [0, 0.08, 0.02], 0.05, wood);
      part(g, block(0.09, 0.14, 0.34), dark, 0, 0.12, 0.08);
      for (const x of twin ? [-0.035, 0.035] : [0]) bar([x, 0.15, 0.2], [x, 0.15, 0.2 + long], t === 0 ? 0.045 : 0.03, metal);
      if (t) { bar([0, 0.09, -0.08], [0, -0.02, -0.5], 0.065, wood); bar([0, 0.09, 0.22], [0, 0.09, 0.62], 0.045, wood); }
      if (t === 3) bar([0, 0.25, 0], [0, 0.25, 0.34], 0.035, dark);   // a scope
      if (t === 5) { part(g, cone(0.07, 0.22, 4), metal, 0, 0.15, 1.28).rotation.x = Math.PI / 2; for (const s of [-1, 1]) bar([0, 0.15, 1.14], [s * 0.09, 0.15, 1.02], 0.016, metal); }
    } else if (it.cls === 'magic') {   // a light held out in front of you
      const flame = t === 2 ? '#ff5030' : t === 5 ? '#8affd8' : '#ffd890';
      if (t === 2) { bar([0, -0.2, 0], [0, 0.45, 0], 0.05, '#8a1a14'); part(g, ball(0.09, 10), glow(flame), 0, 0.53, 0); part(g, cone(0.06, 0.24, 8), glow('#ffd0a0'), 0, 0.67, 0); }
      else {
        bar([0, -0.16, 0], [0, 0.22, 0], 0.03, dark); part(g, ring(0.12, 0.016), dark, 0, 0.36, 0);
        part(g, tube(0.14, 0.15, 0.06, 16), metal, 0, 0.46, 0); part(g, tube(0.085, 0.105, 0.24, 14), glow(flame), 0, 0.61, 0); part(g, tube(0.06, 0.14, 0.1, 16), metal, 0, 0.78, 0);
        for (let i = 0; i < 4; i++) { const x = Math.cos(i * Math.PI / 2) * 0.125, z = Math.sin(i * Math.PI / 2) * 0.125; bar([x, 0.48, z], [x * 0.7, 0.76, z * 0.7], 0.012, dark); }
      }
    } else if (it.cls === 'dagger') {
      bar([0, -0.14, 0], [0, 0.14, 0], 0.042, wood);
      if (t === 2) { flat(0.14, 0.5, 0.42, 0.01); for (let i = 0; i < 9; i++) part(g, cone(0.022, 0.05, 4), metal, 0, 0.2 + i * 0.055, 0.1).rotation.x = Math.PI / 2; }   // a saw
      else { flat(t === 0 || t === 4 ? 0.09 : 0.11, 0.44, 0.38, 0.015); const tip = part(g, cone(0.055, 0.16, 4), metal, 0, 0.68, 0.015); tip.scale.x = 0.35; }
    } else if (t < 2) {   // a tyre iron, a crowbar
      const top = 0.95 + t * 0.2;
      bar([0, -0.2, 0], [0, top, 0], 0.035, metal); bar([0, top, 0], [0, top + 0.1, 0.09], 0.033, metal); bar([0, top + 0.1, 0.09], [0, top + 0.05, 0.19], 0.026, metal); bar([0, -0.2, 0], [0, -0.3, 0.05], 0.03, metal);
    } else {   // a long blade with no crossguard, the handle bound in rag
      const long = 0.85 + (t - 2) * 0.08;
      bar([0, -0.18, 0], [0, 0.14, 0], 0.045, t === 5 ? dark : wood); bar([0, -0.1, 0], [0, 0.06, 0], 0.052, rag);
      if (t === 5) { bar([0, 0.14, 0], [0, 1.3, 0], 0.04, metal); bar([0, 1.3, 0], [0, 1.42, 0.14], 0.036, metal); part(g, ring(0.16, 0.025), metal, 0, 0.2, 0); }
      else { flat(0.15, long, 0.14 + long / 2, 0.02); flat(0.21, long * 0.34, 0.14 + long * 0.8, 0.05); }
    }
    return g;
  }
  function tool(kind) {
    const g = new T3.Group();
    if (kind === 'axe') { const a = raw('axe_1handed'); a.rotation.y = Math.PI; g.add(a); }   // turned so the blade leads the swing
    else if (kind === 'pick') { part(g, tube(0.055, 0.055, 1.2), '#8a5a30', 0, 0.35, 0); const h = part(g, ring(0.45, 0.065, Math.PI * 0.75), '#c2cad2', 0, 0.52, 0); h.rotation.z = Math.PI * 0.125; }   // the points lead and trail the swing
    else if (kind === 'rod') { part(g, tube(0.028, 0.045, 2.2), '#a2703c', 0, 0.8, 0); part(g, tube(0.008, 0.008, 1.2, 5), '#eef6ff', 0, 1.3, 0.45).rotation.x = 0.8; }
    else if (kind === 'hammer') { part(g, tube(0.05, 0.05, 0.9), '#8a5a30', 0, 0.25, 0); part(g, block(0.42, 0.22, 0.2), '#8d949c', 0, 0.7, 0); }
    return g;
  }
  // hats sit with their brim at y=0 on a head about 0.9 wide
  function hat(it) {
    const g = new T3.Group(), c = it.color;
    if (it.shape === 'gnome') { part(g, cone(0.55, 1.15, 18), c, 0, 0.48, -0.06).rotation.x = -0.16; part(g, ring(0.54, 0.06), c).rotation.x = Math.PI / 2; }
    else if (it.shape === 'wizard') { part(g, cone(0.42, 1.0, 16), c, 0, 0.5, -0.05).rotation.x = -0.14; part(g, tube(0.72, 0.72, 0.05, 20), c); part(g, ring(0.38, 0.05), '#ffcf6b', 0, 0.12, 0).rotation.x = Math.PI / 2; part(g, gemGeo(0.09), glow('#ffe95a'), 0, 0.4, 0.3); }
    else if (it.shape === 'straw') { part(g, tube(0.8, 0.8, 0.05, 22), c); part(g, tube(0.34, 0.45, 0.32, 16), c, 0, 0.17, 0); part(g, ring(0.43, 0.045), '#b3452f', 0, 0.07, 0).rotation.x = Math.PI / 2; }
    else if (it.shape === 'party') { part(g, cone(0.3, 0.85, 14), c, 0, 0.45, 0); part(g, ball(0.11, 10), '#fff3a0', 0, 0.9, 0); part(g, ring(0.24, 0.035), '#5ae0ff', 0, 0.22, 0).rotation.x = Math.PI / 2; }
    else if (it.shape === 'flowers') { part(g, ring(0.54, 0.055), '#4f8a3e').rotation.x = Math.PI / 2; for (let i = 0; i < 9; i++) part(g, ball(0.09, 8), ['#f4a7d8', '#fff3a0', '#ffffff'][i % 3], Math.cos(i * 0.7) * 0.55, 0.02, Math.sin(i * 0.7) * 0.55); }
    else if (it.shape === 'pumpkin') { part(g, ball(0.6, 18), c, 0, -0.3, 0).scale.y = 0.9; part(g, tube(0.06, 0.09, 0.22), '#4d6b2e', 0, 0.3, 0); for (const s of [-1, 1]) part(g, cone(0.1, 0.14, 3), glow('#ffe060'), s * 0.2, -0.22, 0.57).rotation.x = Math.PI / 2; part(g, block(0.34, 0.07, 0.05), glow('#ffe060'), 0, -0.48, 0.55); }
    else if (it.shape === 'crown') { part(g, tube(0.4, 0.4, 0.18, 16), shiny(c), 0, 0.08, 0); for (let i = 0; i < 7; i++) part(g, cone(0.08, 0.26, 4), shiny(c), Math.cos(i * 0.9) * 0.37, 0.28, Math.sin(i * 0.9) * 0.37); part(g, gemGeo(0.08), glow('#ff5a6a'), 0, 0.1, 0.42); }
    else if (it.shape === 'horns') { part(g, dome(0.59), c, 0, -0.22, 0); for (const s of [-1, 1]) part(g, cone(0.12, 0.58, 8), '#efe8d0', s * 0.62, 0.12, 0).rotation.z = -s * 0.9; }
    else {   // a metal helm: down to the brow in front, with cheek and neck guards
      part(g, dome(0.59), shiny(c), 0, -0.22, 0); part(g, ring(0.59, 0.045), '#ffcf6b', 0, -0.21, 0).rotation.x = Math.PI / 2; part(g, block(0.07, 0.26, 0.07), shiny(c), 0, -0.3, 0.57);
      part(g, keep('neck', () => new T3.CylinderGeometry(0.59, 0.62, 0.4, 20, 1, true, Math.PI * 0.62, Math.PI * 0.76)), mat(c, { side: T3.DoubleSide }), 0, -0.41, 0);
      if (it.tier >= 2) part(g, cone(0.09, 0.36, 6), shiny(c), 0, 0.48, 0);
      if (it.tier >= 3) for (const s of [-1, 1]) part(g, cone(0.09, 0.42, 6), '#efe8d0', s * 0.6, 0.06, 0).rotation.z = -s * 0.8;
    }
    return g;
  }
  function cape(it) {
    const g = new T3.Group();
    const geo = keep('cape', () => { const p = new T3.PlaneGeometry(0.92, 1.12, 8, 6), a = p.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), down = (0.56 - y) / 1.12, wide = x * (0.9 + down * 0.5); a.setXYZ(i, wide, y - 0.56, -down * 0.3 + wide * wide * 0.55 + Math.sin(x * 14) * 0.025 * down); } p.computeVertexNormals(); return p; });
    part(g, geo, mat(it.color, { side: T3.DoubleSide }));
    for (const s of [-1, 1]) part(g, ball(0.045, 10), '#ffcf6b', s * 0.4, -0.01, 0.12);
    return g;
  }
  const greys = new Map(), suits = new Map();
  function suit(source, it) {   // the model's own clothes, keeping their seams and buckles, in the armour's colour
    let grey = greys.get(source.map);
    if (!grey) {
      const img = source.map.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.min(255, 70 + (d.data[i] * 0.3 + d.data[i + 1] * 0.55 + d.data[i + 2] * 0.15) * 1.25);
      x.putImageData(d, 0, 0);
      // a texture of its own: a clone would share its picture with the skin and grey that too
      grey = new T3.CanvasTexture(c); grey.flipY = source.map.flipY; grey.encoding = source.map.encoding; grey.wrapS = source.map.wrapS; grey.wrapT = source.map.wrapT;
      greys.set(source.map, grey);
    }
    const key = source.map.uuid + it.color + it.shape;
    let m = suits.get(key);
    if (!m) { m = source.clone(); m.map = grey; m.color.set(it.color); const metal = it.shape !== 'vest'; m.metalness = metal ? 0.35 : 0; m.roughness = metal ? 0.42 : 0.9; m.emissive.set(it.color); m.emissiveIntensity = metal ? 0.14 : 0.03; suits.set(key, m); }
    return m;
  }
  function plate(it) {   // as seen on its own, in the satchel
    const g = new T3.Group(), m = it.shape === 'vest' ? mat(it.color) : shiny(it.color);
    part(g, tube(0.38, 0.32, 0.55, 14), m).scale.z = 0.8;
    part(g, block(0.1, 0.4, 0.04), '#ffcf6b', 0, 0.02, 0.29);
    if (it.shape !== 'vest') for (const s of [-1, 1]) { part(g, ball(0.2, 10), m, s * 0.45, 0.24, 0).scale.y = 0.7; if (it.tier >= 2) part(g, cone(0.07, 0.24, 6), '#ffcf6b', s * 0.5, 0.42, 0).rotation.z = -s * 0.5; }
    return g;
  }
  function shoulder(it) {
    const g = new T3.Group();
    part(g, dome(0.17), shiny(it.color), 0, 0.02, 0).scale.set(1, 0.85, 1.1);
    part(g, ring(0.17, 0.022), '#ffcf6b', 0, 0.02, 0).rotation.x = Math.PI / 2;
    if (it.tier >= 3) part(g, cone(0.05, 0.17, 6), '#efe8d0', 0, 0.2, 0);
    return g;
  }
  const shield = it => { const g = new T3.Group(), s = raw(it.shape); s.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(it.color); } }); g.add(s); return g; };

  // things that are only ever seen in the satchel
  function newTrinket(id) {
    const it = M.ITEMS[id], g = new T3.Group();
    if (it.herb) { herb(g, id); g.scale.setScalar(2.6); g.position.y = -0.55; }
    else if (it.potion || id === 'sludge') {
      const col = { mend: '#e8404a', might: '#ff8a2a', ward: '#4a8ae8', swift: '#4ad8c8', luck: '#ffd23f', glow: '#b06aff' }[it.potion] || '#7a6a3a';
      part(g, ball(0.42, 18), glow(col), 0, -0.14, 0); part(g, ball(0.46, 18), mat('#dff4ff', { transparent: true, opacity: 0.32 }), 0, -0.13, 0); part(g, tube(0.13, 0.15, 0.3, 12), '#cfe8f4', 0, 0.36, 0); part(g, tube(0.15, 0.13, 0.14, 12), '#8a5a30', 0, 0.56, 0); part(g, ball(0.07, 8), glow('#ffffff'), -0.17, 0, 0.38);
    } else if (id === 'reedflute') { for (let i = 0; i < 1; i++) part(g, tube(0.085, 0.1, 1.5, 12), '#c89a5a', 0, 0, 0).rotation.z = -0.8; for (let i = -2; i <= 1; i++) part(g, ball(0.045, 8), '#3a2418', i * 0.16, i * 0.155, 0.09); }
    else if (id === 'lute') { part(g, ball(0.46, 18), '#b8743a', -0.14, -0.22, 0).scale.z = 0.45; part(g, tube(0.11, 0.11, 0.03, 16), '#3a2418', -0.14, -0.2, 0.21).rotation.x = Math.PI / 2; const neck = part(g, block(0.13, 0.85, 0.09), '#7a4a26', 0.24, 0.3, 0); neck.rotation.z = -0.65; part(g, block(0.24, 0.16, 0.09), '#5a3018', 0.53, 0.66, 0).rotation.z = -0.65; }
    else if (id === 'handdrum') { part(g, tube(0.52, 0.44, 0.5, 18), '#a84a2a', 0, -0.05, 0); part(g, tube(0.54, 0.54, 0.07, 18), '#f0e2c0', 0, 0.23, 0); for (let i = 0; i < 8; i++) part(g, block(0.04, 0.5, 0.04), '#f0d8a0', Math.cos(i * 0.785) * 0.49, -0.05, Math.sin(i * 0.785) * 0.49).rotation.z = i % 2 ? 0.3 : -0.3; g.rotation.x = 0.35; }
    else if (id === 'bellharp') { part(g, block(0.1, 1.2, 0.1), '#c89a40', -0.4, 0, 0); part(g, block(1.0, 0.1, 0.1), '#c89a40', 0.02, 0.52, 0).rotation.z = -0.18; part(g, block(0.1, 1.3, 0.1), '#c89a40', 0.06, -0.02, 0).rotation.z = 0.72; for (let i = 0; i < 6; i++) part(g, tube(0.008, 0.008, 0.9 - i * 0.13, 5), '#fff4d0', -0.3 + i * 0.13, 0.02 + i * 0.05, 0); }
    else return null;
    return g;
  }
  function trinket(id) {
    const fresh = newTrinket(id); if (fresh) return fresh;
    const g = new T3.Group(), it = M.ITEMS[id];
    const log = col => { part(g, tube(0.25, 0.25, 0.9, 10), col).rotation.z = Math.PI / 2.4; for (const s of [-1, 1]) part(g, tube(0.21, 0.21, 0.03, 10), '#e0bd85', s * 0.44, s * 0.12, 0).rotation.z = Math.PI / 2.4; };
    const ore = col => { part(g, rockGeo(0.42), '#7d858d'); for (const [x, y, z] of [[.22, .28, .2], [-.3, .1, .25], [.05, -.18, .38], [-.05, .4, .05]]) part(g, gemGeo(0.16), shiny(col), x, y, z).scale.y = 1.4; };
    const fish = col => { part(g, ball(0.3, 16), col).scale.set(1.5, 0.7, 0.5); part(g, cone(0.24, 0.3, 3), col, -0.55, 0, 0).rotation.z = -Math.PI / 2; part(g, ball(0.045, 8), glow('#101010'), 0.3, 0.06, 0.15); };
    const shroom = col => { part(g, tube(0.14, 0.2, 0.5), '#e6dcc0', 0, -0.2, 0); part(g, ball(0.42, 16), col, 0, 0.15, 0).scale.y = 0.6; };
    const make = {
      hatchet: () => g.add(tool('axe')), pick: () => g.add(tool('pick')), rod: () => g.add(tool('rod')),
      capwood: () => shroom('#a05cc0'), ironcap: () => shroom('#3f9aae'),
      pinewood: () => log('#8a5a30'), elderwood: () => log('#6f8f4a'), stone: () => { part(g, rockGeo(0.34), '#9aa0a8', -0.12, -0.05, 0); part(g, rockGeo(0.22), '#80868e', 0.28, -0.14, 0.15); },
      rust: () => ore('#e0763a'), moon: () => ore('#a9dcff'), star: () => ore('#c48bff'), sunstone: () => ore('#ffcf30'), emberite: () => ore('#ff4a20'),
      minnow: () => fish('#9cc7dd'), eel: () => fish('#8aa850'), pike: () => fish('#6f8f62'), cminnow: () => fish('#e0a050'), ceel: () => fish('#b06a2c'), cpike: () => fish('#c8862c'),
      bread: () => { part(g, ball(0.34, 16), '#d49a4c').scale.set(1.3, 0.75, 0.9); for (const x of [-.2, 0, .2]) part(g, block(0.05, 0.03, 0.4), '#f0cf90', x, 0.25, 0).rotation.y = 0.4; },
      pie: () => { part(g, tube(0.48, 0.36, 0.2, 18), '#c98f45'); part(g, tube(0.42, 0.42, 0.06, 18), '#b4413c', 0, 0.12, 0); part(g, ball(0.09, 10), '#fff4e0', 0, 0.2, 0); },
      feast: () => { part(g, tube(0.55, 0.45, 0.08, 18), '#cfd6dd', 0, -0.18, 0); part(g, ball(0.28, 14), '#a8622c', -0.08, 0.05, 0).scale.x = 1.4; part(g, tube(0.06, 0.06, 0.3), '#f4ead8', 0.32, 0.12, 0).rotation.z = -1; part(g, ball(0.13, 10), '#d8402f', 0.2, -0.05, 0.28); },
      char: () => { for (const [x, y] of [[-.18, -.1], [.2, -.1], [0, .15]]) part(g, rockGeo(0.2), '#34343a', x, y, 0); },
      goo: () => { part(g, ball(0.36, 16), '#8a6a45', 0, -0.08, 0).scale.y = 0.7; part(g, ball(0.15, 10), '#8a6a45', 0.1, 0.24, 0); },
      pelt: () => { part(g, ball(0.4, 14), '#8d8a86').scale.set(1.2, 0.3, 1); for (const s of [-1, 1]) for (const k of [-1, 1]) part(g, ball(0.13, 8), '#77746f', s * 0.42, 0, k * 0.32).scale.y = 0.4; g.rotation.x = 0.9; },
      silk: () => { for (let i = -2; i <= 2; i++) part(g, ring(0.28, 0.06), '#f2f4ff', i * 0.09, 0, 0).rotation.y = Math.PI / 2; },
      gem: () => { part(g, gemGeo(0.45), shiny('#4ae8d0')).scale.y = 1.2; },
      ember: () => { part(g, gemGeo(0.42), glow('#ffb347')).scale.y = 1.4; part(g, gemGeo(0.2), glow('#fff3c0'), 0, 0, 0.28); },
      crown: () => g.add(hat({ shape: 'crown', color: '#ffd23f' })),
    }[id];
    if (make) make(); else part(g, ball(0.3), it && it.color || '#888888');
    return g;
  }
  function itemModel(id) {
    const it = M.ITEMS[id];
    if (it.slot === 'weapon') return weapon(it);
    if (it.slot === 'head') return hat(it);
    if (it.slot === 'cape') return cape(it);
    if (it.slot === 'armor') return plate(it);
    if (it.slot === 'shield') return shield(it);
    return trinket(id);
  }
  // satchel pictures: a small studio that photographs each model once
  const icons = {};
  let studio;
  function icon(id) {
    if (icons[id]) return icons[id];
    if (!studio) {
      const r = new T3.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setSize(384, 384); r.outputEncoding = T3.sRGBEncoding;
      const s = new T3.Scene(), c = new T3.OrthographicCamera(-1, 1, 1, -1, 0.1, 20), l = new T3.DirectionalLight('#ffffff', 0.8);
      c.position.set(0, 1.5, 6); c.lookAt(0, 0, 0); l.position.set(2, 3, 4); s.add(new T3.HemisphereLight('#ffffff', '#776655', 0.85), l);
      studio = { r, s, c };
    }
    const obj = M.ITEMS[id].mount ? creature(M.ITEMS[id].mount).root : itemModel(id), turn = new T3.Group(), lean = new T3.Group(), it = M.ITEMS[id];
    turn.add(obj); lean.add(turn);
    const long = it.slot === 'weapon' || ['hatchet', 'pick', 'rod'].includes(id);
    turn.rotation.y = it.mount ? 0.9 : long ? (['axe', 'bow'].includes(it.cls) || id === 'hatchet' || id === 'pick' ? Math.PI / 2 : 0.3) : it.slot === 'cape' ? -0.4 : 0.55;
    if (long) lean.rotation.z = -Math.PI / 4;
    const box = new T3.Box3().setFromObject(lean), size = box.getSize(V3(0, 0, 0)), mid = box.getCenter(V3(0, 0, 0));
    const k = 1.7 / Math.max(size.x, size.y);
    lean.scale.setScalar(k); lean.position.copy(mid).multiplyScalar(-k);
    studio.s.add(lean); studio.r.render(studio.s, studio.c); studio.s.remove(lean);
    return icons[id] = studio.r.domElement.toDataURL();
  }

  // ---------- people ----------
  // which spots on each head's painted skin are hair, so that they can take the chosen colour
  function beardGeo(low, wide = 0.47) {
    return keep('beard' + low + '_' + wide, () => {
      const p = new T3.Shape(), k = wide / 0.47;
      p.moveTo(-wide, 0.33);
      p.quadraticCurveTo(-0.5 * k, -0.02, -0.3 * k, low * 0.45);
      p.quadraticCurveTo(-0.2 * k, low * 0.95, 0, low);
      p.quadraticCurveTo(0.2 * k, low * 0.95, 0.3 * k, low * 0.45);
      p.quadraticCurveTo(0.5 * k, -0.02, wide, 0.33);
      p.quadraticCurveTo(0.36 * k, 0.13, 0.17, 0.12);
      p.quadraticCurveTo(0, 0.06, -0.17, 0.12);
      p.quadraticCurveTo(-0.36 * k, 0.13, -wide, 0.33);
      const g = new T3.ExtrudeGeometry(p, { depth: 0.08, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.045, bevelSegments: 2 });
      const at = g.attributes.position;
      for (let i = 0; i < at.count; i++) { const x = at.getX(i), y = at.getY(i); at.setZ(i, at.getZ(i) + 0.47 - x * x * 0.9 - Math.max(0, -y) * 0.12); }
      g.computeVertexNormals();
      return g;
    });
  }
  // a plait: beads getting smaller, tied off with a gold ring
  function plait(on, col, x, y, z, links, dx = 0, dz = 0) {
    for (let i = 0; i < links; i++) part(on, ball(0.115 - i * 0.012, 10), col, x + dx * i, y - i * 0.13, z + dz * i).scale.y = 1.15;
    part(on, ring(0.06, 0.022), '#ffcf6b', x + dx * (links - 0.5), y - (links - 0.5) * 0.13, z + dz * (links - 0.5)).rotation.x = Math.PI / 2;
  }
  function beard(head, col, kind) {
    const moustache = (curl) => { for (const s of [-1, 1]) { const m = part(head, ball(0.11, 10), col, s * 0.115, 0.15, 0.575); m.scale.set(1.45, 0.62, 0.7); m.rotation.z = -s * curl; } };
    if (kind === 'stubble') { for (let i = 0; i < 46; i++) { const x = ((i * 37) % 23 - 11) * 0.035, y = -0.05 + ((i * 17) % 13) * 0.017; part(head, ball(0.017, 5), col, x, y, 0.5 - x * x * 0.8 - Math.max(0, 0.02 - y) * 0.5); } return; }
    if (kind === 'moustache') { moustache(0.45); for (const s of [-1, 1]) part(head, ball(0.05, 8), col, s * 0.27, 0.15, 0.53); return; }
    if (kind === 'goatee') { part(head, beardGeo(-0.24, 0.24), col); moustache(0.32); return; }
    if (kind === 'forked') { part(head, beardGeo(-0.12), col); for (const s of [-1, 1]) { const c = part(head, cone(0.15, 0.48, 10), col, s * 0.18, -0.24, 0.45); c.rotation.z = Math.PI + s * 0.3; c.scale.z = 0.55; } moustache(0.4); return; }
    part(head, beardGeo(kind === 'long' ? -0.45 : kind === 'full' ? -0.28 : kind === 'braided' ? -0.14 : -0.08), col);
    if (kind === 'braided') plait(head, col, 0, -0.19, 0.46, 4);
    moustache(0.32);
  }
  // the shape of the head, from the crown down to a hairline that can differ in front, at the sides and behind
  function shell(front, side, back, grow, sweep = 0) {
    return keep(`shell${front},${side},${back},${grow},${sweep}`, () => {
      const N = 40, K = 12, pos = [], idx = [], cy = 0.45;
      const blend = (a, b, t) => { const u = Math.max(0, Math.min(1, t)); return a + (b - a) * u * u * (3 - 2 * u); };
      const soft = v => Math.sign(v) * Math.abs(v) ** 0.78;   // a little squarer than a ball, like the face
      for (let i = 0; i <= N; i++) {
        const a = i / N * Math.PI * 2 - Math.PI, turn = Math.abs(a);
        const fringe = front - sweep * Math.max(0, Math.min(1, 0.5 + Math.sin(a) * 1.1));
        const low = turn < 1.6 ? blend(fringe, side, (turn - 0.95) / 0.42) : blend(side, back, (turn - 1.8) / 0.7);
        const from = Math.asin(Math.max(-0.98, Math.min(0.98, (low - cy) / (0.52 * grow))));
        for (let k = 0; k <= K; k++) {
          const t = from + (Math.PI / 2 - from) * k / K, c = soft(Math.cos(t));
          pos.push(soft(Math.sin(a)) * c * 0.49 * grow, cy + Math.sin(t) * 0.52 * grow, soft(Math.cos(a)) * c * 0.49 * grow);
        }
      }
      for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const p = i * (K + 1) + k, q = p + K + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
      const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    });
  }
  function hairdo(head, col, style, skin) {
    const top = new T3.Group(), back = new T3.Group(); head.add(top, back);   // `top` tucks away under a hat
    const both = c => mat(c, { side: T3.DoubleSide });
    const puff = (on, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = part(on, ball(r, 14), col, x, y, z); m.scale.set(sx, sy, sz); return m; };
    // a lock of hair: soft overlapping tufts, thinner toward the tip
    const lock = (x, y, z, links, r, lean = 0) => { for (let i = 0; i < links; i++) puff(back, r * (1 - i * 0.5 / links), x, y - i * r * 0.8, z - i * lean, 1, 1.25, 0.75); };
    const cap = (front, side, behind, grow = 1.05, c = col, sweep = 0) => part(head, shell(front, side, behind, grow, sweep), both(c));
    const stubble = () => '#' + new T3.Color(skin).lerp(new T3.Color(col), 0.45).getHexString();
    // ---- short cuts ----
    if (style === 'none') cap(0.68, 0.36, 0.14, 0.995, stubble());
    if (style === 'crew') cap(0.7, 0.44, 0.2, 1.025);
    if (style === 'short') cap(0.64, 0.34, 0.12, 1.07);
    if (style === 'sidepart') { cap(0.74, 0.38, 0.14, 1.07, col, 0.15); puff(top, 0.3, 0.1, 0.78, 0.1, 1.35, 0.8, 1.25); }
    if (style === 'slick') { cap(0.78, 0.42, 0.0, 1.08); puff(back, 0.24, 0, 0.14, -0.4, 1.5, 0.85, 0.75); }
    if (style === 'pompadour') { cap(0.72, 0.44, 0.16, 1.03); puff(top, 0.31, 0, 0.9, 0.2, 1.3, 1, 1.05); puff(top, 0.3, 0, 0.84, -0.02, 1.3, 0.9, 1.2); }
    if (style === 'shaggy') { cap(0.62, 0.14, 0.02, 1.11, col, 0.06); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) part(back, cone(0.09, 0.26, 6), col, s * (0.5 - i * 0.04), 0.16, 0.08 - i * 0.2).rotation.z = Math.PI + s * 0.45; for (let i = -1; i <= 1; i++) part(back, cone(0.1, 0.28, 6), col, i * 0.2, 0.05, -0.47).rotation.x = Math.PI - 0.35; }
    if (style === 'manbun') { cap(0.74, 0.36, 0.14, 1.03); puff(top, 0.2, 0, 0.93, -0.36); part(top, ring(0.12, 0.03), '#6b4a2e', 0, 0.87, -0.31).rotation.x = 1.1; }
    if (style === 'bald') {}
    if (style === 'tuft') { cap(0.68, 0.4, 0.16, 1.03); for (let i = -1; i <= 1; i++) part(top, cone(0.13, 0.36, 6), col, i * 0.15, 1.08, 0.1 - Math.abs(i) * 0.1).rotation.z = -i * 0.45; }
    if (style === 'mohawk') { cap(0.7, 0.4, 0.2, 1.0, stubble()); for (let i = 0; i < 7; i++) { const t = -0.9 + i * 0.36, c = part(top, cone(0.11, 0.46, 6), col, 0, 0.55 + Math.cos(t) * 0.55, -Math.sin(t) * 0.5); c.rotation.x = -t; c.scale.x = 0.6; } }
    // ---- longer cuts ----
    if (style === 'pixie') { cap(0.73, 0.3, 0.14, 1.09, col, 0.2); for (const s of [-1, 1]) puff(back, 0.09, s * 0.49, 0.27, 0.16, 0.6, 1.7, 0.9); }
    if (style === 'bob') { cap(0.7, 0.0, 0.0, 1.14, col, 0.12); for (const s of [-1, 1]) puff(back, 0.17, s * 0.47, 0.13, 0.06, 0.75, 1.15, 1.4); puff(back, 0.3, 0, 0.12, -0.36, 1.45, 0.75, 0.75); }
    if (style === 'long') { cap(0.66, 0.06, 0.04, 1.08); for (const x of [-0.26, 0, 0.26]) lock(x, 0.28, -0.46, 4, 0.2); for (const s of [-1, 1]) lock(s * 0.51, 0.34, 0.1, 4, 0.13); }
    if (style === 'flowing') { cap(0.66, 0.08, 0.04, 1.11); for (const x of [-0.32, 0, 0.32]) lock(x, 0.3, -0.46, 7, 0.23, 0.03); for (const s of [-1, 1]) lock(s * 0.53, 0.38, 0.08, 6, 0.16); }
    if (style === 'ponytail') { cap(0.68, 0.34, 0.1, 1.05); puff(top, 0.19, 0, 0.72, -0.52); part(back, ring(0.12, 0.04), '#ffcf6b', 0, 0.62, -0.61); lock(0, 0.5, -0.68, 6, 0.19, 0.012); }
    if (style === 'pigtails') { cap(0.66, 0.32, 0.12, 1.05); for (const s of [-1, 1]) { part(back, ring(0.1, 0.035), '#ff6a8a', s * 0.55, 0.52, -0.08).rotation.y = Math.PI / 2; for (let i = 0; i < 4; i++) puff(back, 0.19 - i * 0.027, s * (0.66 + i * 0.045), 0.46 - i * 0.15, -0.08, 0.9, 1.2, 0.9); } }
    if (style === 'braids') { cap(0.66, 0.24, 0.1, 1.07); for (const s of [-1, 1]) plait(back, col, s * 0.53, 0.28, 0.14, 6, s * 0.012, 0.012); }
    if (style === 'sidebraid') { cap(0.73, 0.14, 0.04, 1.08, col, 0.18); plait(back, col, 0.5, 0.26, 0.24, 7, -0.022, 0.028); }
    if (style === 'bun') { cap(0.68, 0.32, 0.1, 1.05); puff(top, 0.27, 0, 1.02, -0.28); part(top, ring(0.17, 0.035), '#ffcf6b', 0, 0.92, -0.25).rotation.x = 1.2; }
    if (style === 'buns') { cap(0.68, 0.32, 0.12, 1.05); for (const s of [-1, 1]) puff(top, 0.23, s * 0.38, 0.98, -0.06); }
    if (style === 'curls') { cap(0.68, 0.3, 0.1, 1.06); for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 0.2 + (i % 3) * 0.11; puff(top, 0.19, Math.cos(a) * r, 1.05 - r * 0.5, Math.sin(a) * r * 0.9 - 0.08); } for (const s of [-1, 1]) for (let i = 0; i < 3; i++) puff(back, 0.17, s * 0.49, 0.6 - i * 0.2, -0.08 - i * 0.04); puff(back, 0.4, 0, 0.4, -0.34, 1.15, 1.1, 0.7); }
    return top;
  }
  // ---------- the head: our own, so that every part of a face can be shaped ----------
  const soft = v => Math.sign(v) * Math.abs(v) ** 0.78;   // a little squarer than a ball
  const HEAD = { cy: 0.45, rx: 0.475, up: 0.5, down: 0.47, rz: 0.45 };
  const headGeo = () => keep('head', () => {
    const N = 48, K = 32, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2 - Math.PI;
      for (let k = 0; k <= K; k++) {
        const t = -Math.PI / 2 + Math.PI * k / K, c = soft(Math.cos(t));
        pos.push(soft(Math.sin(a)) * c * HEAD.rx, HEAD.cy + soft(Math.sin(t)) * (t > 0 ? HEAD.up : HEAD.down), soft(Math.cos(a)) * c * HEAD.rz);
      }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const p = i * (K + 1) + k, q = p + K + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
  // how far forward the skin is at a point on the face
  const skinZ = (x, y) => {
    const v = Math.max(-0.999, Math.min(0.999, (y - HEAD.cy) / (y > HEAD.cy ? HEAD.up : HEAD.down)));
    const t = Math.asin(Math.sign(v) * Math.abs(v) ** (1 / 0.78)), c = soft(Math.cos(t));
    const u = Math.min(1, Math.abs(x) / (c * HEAD.rx)), a = Math.asin(u ** (1 / 0.78));
    return soft(Math.cos(a)) * c * HEAD.rz;
  };
  // bends a finished head, hair and all, to the shape the sliders ask for
  function mould(root, f) {
    const shape = [f.width, f.length, f.jaw, f.chin, f.cheeks];
    if (!shape.some(Boolean)) return;
    const bend = v => {
      const k = Math.max(0, Math.min(1, (HEAD.cy - v.y) / 0.47));
      v.x *= (1 + 0.15 * f.width) * (1 + 0.24 * f.jaw * k) * (1 + 0.15 * f.cheeks * Math.exp(-(((v.y - 0.24) / 0.15) ** 2)));
      if (v.y < HEAD.cy) v.y = HEAD.cy + (v.y - HEAD.cy) * (1 + 0.2 * f.length);
      v.y -= 0.07 * f.chin * k ** 3;
      if (v.z > 0) v.z += 0.08 * f.chin * k ** 3;
    };
    const meshes = [], v = new T3.Vector3();
    const walk = (o, at) => { o.updateMatrix(); const m = at.clone().multiply(o.matrix); if (o.isMesh) meshes.push([o, m]); for (const c of o.children) walk(c, m); };
    for (const c of root.children) walk(c, new T3.Matrix4());
    for (const [o, m] of meshes) o.geometry = keep(`bent${o.geometry.uuid}:${m.elements.map(n => n.toFixed(3))}:${shape}`, () => {
      const g = o.geometry.clone().applyMatrix4(m), at = g.attributes.position;
      for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i); bend(v); at.setXYZ(i, v.x, v.y, v.z); }
      g.computeVertexNormals(); g.boundingSphere = null; g.boundingBox = null;
      return g;
    });
    root.traverse(o => { if (o !== root) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); } });
  }
  // eyes, brows, nose, mouth, ears and the finishing touches
  function features(head, who, f, col, skin) {
    const female = who.body === 'female', dark = '#1c1410', tint = (c, to, n) => '#' + new T3.Color(c).lerp(new T3.Color(to), n).getHexString();
    const dot = (c, r, x, y, z, sx = 1, sy = 1, sz = 1, m) => { const o = part(head, ball(r, 14), m || c, x, y, z); o.scale.set(sx, sy, sz); return o; };
    const stroke = (c, w, h, x, y, z, turn = 0, lean = 0) => { const o = part(head, block(w, h, 0.025), c, x, y, z); o.rotation.set(0, lean, turn); return o; };
    const size = 1 + 0.35 * f.eyeSize, gap = 0.19 + 0.05 * f.eyeGap, ey = 0.4 + 0.055 * f.eyeHeight;
    for (const s of [-1, 1]) {
      const x = s * gap, z = skinZ(x, ey), lean = s * Math.asin(Math.min(0.9, gap * 0.9)) * 0.7;
      if (who.extra !== 'patch' || s > 0) {
        if (who.eyes === 'big') {
          dot('#ffffff', 0.085 * size, x, ey, z - 0.012, 1, 1.15, 0.35).rotation.y = lean;
          dot(who.eyeColor, 0.052 * size, x, ey - 0.008, z + 0.012, 1, 1.1, 0.4);
          dot(dark, 0.027 * size, x, ey - 0.008, z + 0.028, 1, 1.1, 0.4);
        } else if (who.eyes === 'sharp') {
          dot(who.eyeColor, 0.06 * size, x, ey, z - 0.004, 1.4, 0.7, 0.4).rotation.z = s * 0.3;
          stroke(dark, 0.17 * size, 0.022, x, ey + 0.045 * size, z + 0.012, s * 0.3, lean);
        } else {
          dot(who.eyeColor, 0.058 * size, x, ey, z - 0.006, 0.95, 1.2, 0.45);
          dot(dark, 0.033 * size, x, ey, z + 0.014, 0.9, 1.2, 0.4);
        }
        if (who.eyes === 'sleepy') { dot(skin, 0.074 * size, x, ey + 0.034 * size, z - 0.004, 1.1, 0.65, 0.5); stroke(dark, 0.15 * size, 0.018, x, ey + 0.006, z + 0.035, 0, lean); }
        dot('#ffffff', 0.017 * size, x + 0.02, ey + (who.eyes === 'sleepy' ? -0.02 : 0.025), z + 0.042, 1, 1, 1, glow('#ffffff'));
        if (female) for (let i = 0; i < 3; i++) stroke(dark, 0.017, 0.07, x + s * (0.045 + i * 0.022) * size, ey + (0.062 - i * 0.02) * size, z + 0.004 - i * 0.014, -s * (0.55 + i * 0.35), lean);
      }
      // brows
      const by = ey + 0.115 + 0.05 * (size - 1);
      stroke(col, 0.15, 0.028 + 0.022 * (f.browThick + (female ? -0.4 : 0.3)), x, by, skinZ(x, by) + 0.006, s * 0.4 * f.browTilt - s * 0.04, lean);
      // ears
      const long = who.people === 'elf', big = 1 + 0.45 * f.ears;
      if (long || who.people === 'gnome') { const e = part(head, cone(long ? 0.09 : 0.11, long ? 0.46 : 0.3, 8), skin, s * (0.49 + (long ? 0.11 : 0.05) * big), 0.4, -0.02); e.rotation.z = -s * 1.15; e.scale.set(big, big, 0.5 * big); }
      else { dot(skin, 0.1 * big, s * 0.475, 0.34, -0.02, 0.55, 1.15, 0.8); dot(tint(skin, '#b0604a', 0.3), 0.055 * big, s * (0.475 + 0.035 * big), 0.34, -0.005, 0.4, 1.1, 0.8); }
      if (female || who.extra === 'blush') dot(who.extra === 'blush' ? '#f07078' : '#f09a92', 0.062, s * 0.29, 0.23, skinZ(s * 0.29, 0.23) - 0.004, 1.25, 0.7, 0.2).rotation.y = s * 0.6;
    }
    // nose
    const n = 1 + 0.45 * f.nose, w = 1 + 0.4 * f.noseWide, ny = 0.27, nz = skinZ(0, ny), flesh = tint(skin, '#d8705a', who.people === 'gnome' ? 0.28 : 0.12);
    if (who.noseStyle === 'round') dot(flesh, 0.085 * n, 0, ny, nz + 0.03 * n, w, 1, 1);
    else if (who.noseStyle === 'pointed') { const c = part(head, cone(0.055 * n, 0.19 * n, 10), flesh, 0, ny, nz + 0.07 * n); c.rotation.x = Math.PI / 2; c.scale.x = w; }
    else if (who.noseStyle === 'long') { dot(flesh, 0.05 * n, 0, ny + 0.035, nz + 0.015, w * 0.8, 2.2, 1); dot(flesh, 0.062 * n, 0, ny - 0.035, nz + 0.035 * n, w, 0.85, 1); }
    else dot(flesh, 0.055 * n, 0, ny, nz + 0.015 * n, w, 0.85, 0.8);
    // mouth
    const mw = 1 + 0.45 * f.mouth, my = 0.13, mz = skinZ(0, my) + 0.006, lip = female ? '#d8506a' : '#8a3a34';
    if (who.mouthStyle === 'grin') { dot('#5a1c1c', 0.08, 0, my, mz - 0.03, 1.5 * mw, 0.75, 0.45); stroke('#ffffff', 0.15 * mw, 0.028, 0, my + 0.028, mz + 0.008); }
    else if (who.mouthStyle === 'open') dot('#5a1c1c', 0.052, 0, my, mz - 0.012, 1.1 * mw, 1.25, 0.4);
    else if (who.mouthStyle === 'lips') { dot(lip, 0.06, 0, my + 0.014, mz - 0.008, 1.45 * mw, 0.4, 0.4); dot(tint(lip, '#ffffff', 0.2), 0.05, 0, my - 0.018, mz - 0.006, 1.35 * mw, 0.45, 0.4); }
    else for (let i = -3; i <= 3; i++) {   // a line that curves as much as you smile
      const x = i * 0.028 * mw, y = my + f.smile * 0.055 * ((i / 3) ** 2 - 0.4);
      stroke(lip, 0.033 * mw, 0.024, x, y, skinZ(x, y) + 0.004, Math.atan(f.smile * 0.13 * i / mw));
    }
    // touches
    const mark = tint(skin, '#8a4a2a', 0.55);
    if (who.extra === 'freckles') for (const s of [-1, 1]) for (const [dx, dy] of [[0.2, 0.27], [0.26, 0.3], [0.31, 0.25], [0.24, 0.23], [0.17, 0.3]]) dot(mark, 0.013, s * dx, dy, skinZ(s * dx, dy) + 0.002, 1, 1, 0.4);
    if (who.extra === 'scar') { const x = gap + 0.01; stroke('#b0564c', 0.022, 0.24, x + 0.06, ey - 0.06, skinZ(x + 0.06, ey - 0.06) + 0.006, 0.5); for (const d of [-0.06, 0.03]) stroke('#b0564c', 0.07, 0.014, x + 0.06 - d * 0.55, ey - 0.06 + d, skinZ(x + 0.06, ey - 0.06 + d) + 0.01, 0.5); }
    if (who.extra === 'paint') for (const s of [-1, 1]) for (const dy of [0.29, 0.23]) stroke('#3b73d9', 0.16, 0.03, s * 0.29, dy, skinZ(s * 0.29, dy) + 0.008, s * 0.15, s * 0.55);
    if (who.extra === 'patch') { const x = -gap; dot('#1c1a1e', 0.11, x, ey, skinZ(x, ey) - 0.004, 1.1, 1, 0.35).rotation.y = -0.3; stroke('#1c1a1e', 0.52, 0.026, -0.14, ey + 0.13, skinZ(0.14, ey + 0.13) + 0.012, -0.42); }
    if (who.extra === 'glasses') {
      for (const s of [-1, 1]) { const o = part(head, ring(0.1 * Math.max(1, size), 0.014), '#6b5a3a', s * gap, ey, skinZ(s * gap, ey) + 0.075); o.rotation.y = s * 0.12; stroke('#6b5a3a', 0.018, 0.018, s * 0.42, ey + 0.02, 0.36); part(head, block(0.018, 0.018, 0.42), '#6b5a3a', s * 0.49, ey + 0.02, 0.2); }
      stroke('#6b5a3a', Math.max(0.04, 2 * gap - 0.19 * Math.max(1, size)), 0.016, 0, ey + 0.02, skinZ(gap, ey) + 0.075);
    }
  }
  // dried blood run down from a wound or a mouth
  const drip = (head, x, y, z, len) => { const o = part(head, block(0.022, len, 0.012), '#4a0406', x, y - len / 2, z); o.castShadow = false; part(head, ball(0.016, 6), '#4a0406', x, y - len, z); };
  // a living face: hollow-eyed, grim, spattered
  function grim(head, who, col, skin) {
    const z = skinZ, ashen = '#' + new T3.Color(skin).lerp(new T3.Color('#6a6458'), 0.35).getHexString();
    head.children[0].material = mat(ashen);
    for (const s of [-1, 1]) {
      const x = s * 0.19;
      lump(head, 0.105, '#1c0e12', x, 0.4, z(x, 0.4) - 0.045, 1.2, 0.95, 0.45);
      if (who.extra !== 'patch' || s > 0) { part(head, ball(0.033, 8), '#b8b0a0', x, 0.4, z(x, 0.4) - 0.006); part(head, ball(0.016, 6), '#100808', x, 0.4, z(x, 0.4) + 0.022); } else lump(head, 0.11, '#0c0a0c', x, 0.4, z(x, 0.4), 1.1, 1, 0.3);
      limb(head, [s * 0.33, 0.52, z(0.3, 0.52)], [s * 0.06, 0.47, z(0.06, 0.47) + 0.03], 0.028, col, 1);
    }
    limb(head, [0, 0.39, z(0, 0.39) - 0.02], [0, 0.27, z(0, 0.27) + 0.015], 0.028, ashen, 1.3);
    limb(head, [-0.13, 0.1, z(0.13, 0.11) + 0.005], [0, 0.13, z(0, 0.13) + 0.012], 0.017, '#3a1214', 1); limb(head, [0, 0.13, z(0, 0.13) + 0.012], [0.13, 0.1, z(0.13, 0.11) + 0.005], 0.017, '#3a1214', 1);
    limb(head, [0.1, 0.58, z(0.12, 0.55)], [0.3, 0.22, z(0.3, 0.24)], 0.011, '#5a1410', 1);
    drip(head, -0.2, 0.33, z(0.2, 0.3) + 0.008, 0.2);
  }
  // a flayer keeps a sack over whatever is left
  function sack(head) {
    lump(head, 0.56, '#4a3c2a', 0, 0.42, 0, 1, 1.06, 1);
    for (const s of [-1, 1]) { eye(head, s * 0.17, 0.47, 0.55, 0.05, '#ff5010'); for (const d of [-1, 1]) limb(head, [s * 0.17 - 0.1, 0.47 + d * 0.1, 0.55], [s * 0.17 + 0.1, 0.47 - d * 0.1, 0.55], 0.011, '#0c0806', 1); }
    limb(head, [-0.26, 0.19, 0.49], [0.26, 0.16, 0.49], 0.016, VOID, 1);
    for (let i = -4; i <= 4; i++) limb(head, [i * 0.055, 0.11, 0.51], [i * 0.055 + 0.02, 0.25, 0.51], 0.009, '#140c08', 1);
    part(head, ring(0.36, 0.035), '#1c140c', 0, -0.03, 0).rotation.x = Math.PI / 2;
    drip(head, 0.17, 0.4, 0.56, 0.2);
  }
  // bones that still walk get a skull worth being afraid of
  function deathHead(bone, big) {
    bone.scale.setScalar(big ? 1.05 : 0.9);
    const head = new T3.Group(); bone.add(head);
    skull(head, 0, 0.42, 0.04, 0.34, '#a89c80');
    maw(head, 0, 0.08, 0.3, 0.17, 0.11, 6);
    for (const s of [-1, 1]) { limb(head, [s * 0.24, 0.62, 0], [s * 0.56, 0.86, -0.08], 0.09, '#2a201c', 0.7); spike(head, [s * 0.56, 0.86, -0.08], [s * 0.5, 1.22, 0.1], 0.063, '#2a201c'); }
    if (big) for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; spike(head, [Math.cos(a) * 0.24, 0.66, Math.sin(a) * 0.24], [Math.cos(a) * 0.34, 1.05 + (i % 2) * 0.2, Math.sin(a) * 0.34], 0.05, '#7a6420'); }
  }
  // the townsfolk have not been right for a long while
  function dread(head, who) {
    const n = who.seed || 0, kind = n % 5, z = (x, y) => skinZ(x, y);
    for (const s of [-1, 1]) {
      const x = s * 0.19, big = kind === 2 && s > 0 ? 1.45 : 1;
      lump(head, 0.12 * big, VOID, x, 0.41, z(x, 0.41) - 0.035, 1, 1.12, 0.42);
      if (!(kind === 3 && s < 0)) part(head, ball(0.02 * big, 8), glow(n % 3 ? '#e8f0d0' : '#ff3018'), x, 0.4, z(x, 0.4) + 0.028).castShadow = false;
      drip(head, x, 0.31, z(x, 0.26) + 0.008, 0.08 + ((n * (s + 2)) % 4) * 0.035);
      limb(head, [x - s * 0.1, 0.58, z(x, 0.55) + 0.02], [x + s * 0.08, 0.54, z(x, 0.55) - 0.02], 0.02, '#1c1210', 1);
    }
    lump(head, 0.035, VOID, 0, 0.27, z(0, 0.27), 0.7, 1.3, 0.5);
    if (kind === 1 || kind === 4) {   // the jaw hangs
      lump(head, 0.1, VOID, 0, 0.08, z(0, 0.1) - 0.02, 1.1, 1.55, 0.4);
      for (let i = -2; i <= 2; i++) { spike(head, [i * 0.035, 0.2, z(0, 0.17) + 0.015], [i * 0.035, 0.14, z(0, 0.15) + 0.02], 0.014, '#cfc4a0'); spike(head, [i * 0.03, -0.05, z(0, 0.03) + 0.01], [i * 0.03, 0.02, z(0, 0.05) + 0.02], 0.012, '#cfc4a0'); }
    } else {   // sewn shut
      limb(head, [-0.16, 0.13, z(0.16, 0.13)], [0, 0.11, z(0, 0.11) + 0.012], 0.014, VOID, 1); limb(head, [0, 0.11, z(0, 0.11) + 0.012], [0.16, 0.14, z(0.16, 0.14)], 0.014, VOID, 1);
      for (let i = -3; i <= 3; i++) limb(head, [i * 0.042, 0.07, z(i * 0.042, 0.1) + 0.012], [i * 0.042 + 0.012, 0.16, z(i * 0.042, 0.14) + 0.012], 0.008, '#0c0808', 1);
    }
  }
  const BODY = { ranger: 'Rogue', hooded: 'Rogue_Hooded', knight: 'Knight', mage: 'Mage', barbarian: 'Barbarian' };
  const TALL = { human: 1.9, elf: 2.1, gnome: 1.45 };
  const GROWN = 1.3;   // how much bigger everyone is drawn than a tile would suggest
  // ---------- people: tall, thin, and not quite finished ----------
  // Built here instead of from the toy models. The pose is worked out each frame.
  // ---------- a living face, hair and clothes: each choice can be seen ----------
  const flat = col => mats['flat' + col] ||= new T3.MeshBasicMaterial({ color: col });
  function livingFace(face, f, skin, rot, who) {
    const sk = own(skin), wide = 0.82 * (1 + 0.18 * f.width), tall = 1.22 * (1 + 0.14 * f.length);
    const front = (x, y) => 0.37 * Math.sqrt(Math.max(0.05, 1 - (x / (0.42 * wide)) ** 2 - ((y - 0.42) / (0.42 * tall)) ** 2)) + 0.012;
    const line = (a, b, r, col) => limb(face, [a[0], a[1], front(a[0], a[1])], [b[0], b[1], front(b[0], b[1])], r, col, 1);
    lump(face, 0.22, sk, 0, 0.2 - 0.05 * f.length, 0.09, 1 + 0.45 * f.jaw, 0.8, 1);
    lump(face, 0.085 * (1 + 0.65 * f.chin), sk, 0, 0.08 - 0.07 * f.length, 0.24, 1.2, 0.85, 1);
    const hollow = own('#2c1e16');
    for (const s of [-1, 1]) {   // the cheeks have fallen in under standing bones
      lump(face, 0.075 * (1 + 0.45 * f.cheeks), hollow, s * 0.19, 0.27, front(0.19, 0.27) - 0.045, 0.85, 1.35, 0.4);
      limb(face, [s * 0.11, 0.37, front(0.11, 0.37)], [s * 0.29, 0.38, front(0.29, 0.38) - 0.01], 0.022 * (1 + 0.5 * f.cheeks), sk, 0.8);
    }
    // dry creases
    for (let i = 0; i < 9; i++) { const x = Math.sin(i * 2.7) * 0.22, y = 0.56 + (i * 5 % 7) * 0.035; limb(face, [x, y, front(x, y) - 0.006], [x + 0.07 * Math.cos(i), y + 0.012, front(x + 0.07 * Math.cos(i), y + 0.012) - 0.006], 0.005, hollow, 0.6); }
    const gap = 0.135 * (1 + 0.35 * f.eyeGap), ey = 0.47 + 0.06 * f.eyeHeight;
    const size = 0.05 * (1 + 0.55 * f.eyeSize) * (f.eyes === 'big' ? 1.35 : 1), squash = f.eyes === 'sharp' ? 0.45 : f.eyes === 'sleepy' ? 0.55 : 0.85;
    for (const s of [-1, 1]) {
      const size = 0.05 * (1 + 0.55 * f.eyeSize) * (f.eyes === 'big' ? 1.35 : 1) * (s < 0 ? 1.12 : 1);
      const x = s * gap, z = front(x, ey);
      if (rot >= 5 && s === 1) { lump(face, 0.075, flat('#050203'), x, ey, z - 0.03, 1.1, 1.1, 0.5); lump(face, 0.02, own('#6e1a14'), x, ey - 0.06, z, 0.8, 2.2, 0.6); continue; }
      lump(face, size * 1.75, flat('#120a08'), x, ey - 0.006, z - size * 1.35, 1.15, 0.95, 0.75);
      part(face, ball(size * 0.62, 12), flat(rot >= 7 ? '#8a8058' : '#a8a290'), x, ey - 0.008, z - size * 0.1).scale.set(1.1, squash, 0.5);
      part(face, ball(size * 0.34, 10), flat(rot >= 9 ? '#c8c8b8' : f.eyeColor), x, ey - 0.008, z + size * 0.22).scale.set(1, Math.min(1, squash * 1.4), 0.35);
      part(face, ball(size * 0.14, 8), flat('#050303'), x, ey - 0.008, z + size * 0.36).scale.z = 0.4;
      if (f.eyes === 'sleepy') line([x - size * 1.2, ey + size * 0.35], [x + size * 1.2, ey + size * 0.35], size * 0.3, sk);
      const tilt = 0.045 * f.browTilt;
      line([x - s * 0.08, ey + 0.1 - tilt], [x + s * 0.08, ey + 0.1 + tilt * 0.4], 0.014 * (1 + 0.9 * f.browThick), own('#241a14'));
    }
    const ny = 0.34, big = 0.75 * (1 + 0.7 * f.nose), broad = 0.8 * (1 + 0.7 * f.noseWide);
    for (const s of [-1, 1]) lump(face, 0.016, flat('#0a0504'), s * 0.03, ny - 0.05, front(0, ny - 0.05) + 0.012, 1, 1.2, 0.5);
    if (rot >= 8) { for (const s of [-1, 1]) lump(face, 0.03, flat('#070304'), s * 0.028, ny, front(0, ny), 0.8, 1.5, 0.4); }
    else if (f.noseStyle === 'pointed') part(face, cone(0.05 * big, 0.17 * big, 12), sk, 0, ny, front(0, ny) + 0.05 * big).rotation.x = Math.PI / 2 - 0.25;
    else if (f.noseStyle === 'long') { limb(face, [0, ny + 0.14, front(0, ny + 0.14)], [0, ny - 0.03, front(0, ny) + 0.07 * big], 0.032 * big, sk, 1.4); lump(face, 0.045 * big, sk, 0, ny - 0.03, front(0, ny) + 0.06 * big, broad, 0.9, 1); }
    else lump(face, (f.noseStyle === 'round' ? 0.075 : 0.048) * big, sk, 0, ny, front(0, ny) + 0.015, broad, 0.85, 1);
    const my = 0.2 - 0.03 * f.length, half = 0.095 * (1 + 0.55 * f.mouth), curve = 0.05 * f.smile;
    if (f.mouthStyle === 'open') lump(face, half * 0.7, flat('#120406'), 0, my, front(0, my) - 0.02, 1.2, 0.75 + Math.abs(f.smile) * 0.2, 0.4);
    else if (f.mouthStyle === 'grin') { lump(face, half, flat('#1a0608'), 0, my, front(0, my) - 0.035, 1.15, 0.45, 0.45); for (let i = -3; i <= 3; i++) part(face, block(half * 0.25, 0.04, 0.02), own('#c8c0a0'), i * half * 0.29, my + 0.012 + Math.abs(i) * curve * 0.2, front(i * half * 0.29, my) + 0.012); }
    else { const col = own(f.mouthStyle === 'lips' ? '#8a2c2c' : '#3a1414'), r = f.mouthStyle === 'lips' ? 0.022 : 0.011; line([-half, my + curve], [0, my], r, col); line([0, my], [half, my + curve], r, col); }
    for (let i = -3; i <= 3; i++) { if (i === 2) continue; const x = i * half * 0.27, y = my + Math.abs(i) * curve * 0.25 + 0.004;   // bare teeth, one gone
      part(face, block(half * 0.2, 0.034 + (i % 2 ? 0 : 0.008), 0.014), own('#a89868'), x, y, front(x, y) + 0.012).rotation.z = (i % 3) * 0.08; }
    for (const s of [-1, 1]) {
      const x = s * 0.42 * wide * 0.98, k = 1 + 0.7 * f.ears;
      lump(face, 0.08 * k, sk, x, 0.42, 0, 0.45, 1.15, 0.8);
      if (who.people === 'elf') part(face, cone(0.05 * k, 0.3 * k, 10), sk, x + s * 0.09, 0.53, -0.02).rotation.z = -s * 0.8;
    }
    if (f.extra === 'freckles') for (let i = 0; i < 14; i++) { const x = (i % 2 ? 1 : -1) * (0.06 + (i * 7 % 9) * 0.018), y = 0.31 + (i * 5 % 7) * 0.014; part(face, ball(0.012, 6), own('#6a3a1c'), x, y, front(x, y) + 0.02); }
    if (f.extra === 'blush') for (const s of [-1, 1]) lump(face, 0.07, own('#a8443c'), s * 0.21, 0.31, front(0.21, 0.31) - 0.02, 1, 0.55, 0.25);
    if (f.extra === 'scar') { line([0.08, 0.66], [0.2, 0.3], 0.014, own('#7a2420')); for (let i = 0; i < 4; i++) line([0.07 + i * 0.033, 0.56 - i * 0.082], [0.15 + i * 0.033, 0.58 - i * 0.082], 0.006, own('#4a1814')); }
    if (f.extra === 'paint') for (const s of [-1, 1]) for (const d of [0, 0.045]) line([s * 0.1, 0.36 - d], [s * 0.3, 0.33 - d], 0.015, own('#8a0e0a'));
    if (f.extra === 'glasses') { for (const s of [-1, 1]) part(face, ring(0.08, 0.009), own('#55504a'), s * gap, ey, front(gap, ey) + 0.035); line([-0.05, ey], [0.05, ey], 0.008, own('#55504a')); }
    if (f.extra === 'patch') { lump(face, 0.085, flat('#0a0808'), -gap, ey, front(gap, ey), 1, 1, 0.45); line([-0.34, ey + 0.16], [0.3, ey - 0.02], 0.011, own('#1a1614')); }
    // how far gone
    for (let i = 0; i < rot; i++) { const x = Math.sin(i * 2.4) * 0.24, y = 0.18 + ((i * 7) % 11) * 0.05; lump(face, 0.035 + (i % 3) * 0.012, own(i % 3 ? '#5a2a26' : '#3a4230'), x, y, front(x, y) - 0.022, 1, 0.8, 0.4); }
    if (rot >= 7) for (let i = -3; i <= 3; i++) part(face, block(0.022, 0.05, 0.02), own('#c8c0a0'), i * 0.03, my - 0.055, front(i * 0.03, my - 0.055) + 0.012);
    if (rot >= 9) { lump(face, 0.19, own('#b8b09a'), -0.16, 0.55, 0.19, 0.9, 1.1, 0.7); lump(face, 0.06, flat('#050203'), -gap, ey, front(gap, ey) + 0.01, 1.2, 1.1, 0.4); }
  }
  function livingHair(face, f, who) {
    const g = new T3.Group(); face.add(g);
    const style = who.hair, col = own('#' + new T3.Color(who.hairColor || '#6b4a2e').lerp(new T3.Color('#4a463c'), 0.45).getHexString()), wide = 0.82 * (1 + 0.18 * f.width), top = 0.42 + 0.42 * 1.22 * (1 + 0.14 * f.length);
    const tuftOf = (a, b, r, thin = 0.35) => limb(g, a, b, r, col, thin);
    const cap = (s = 1, y = 0.6) => lump(g, 0.42 * s, col, 0, y + 0.02, -0.11, wide * 0.99, 0.98, 0.86);   // gone back from the forehead
    const curtain = (len, n = 30) => { for (let i = 0; i < n; i++) { const a = 1.05 + i / (n - 1) * (Math.PI * 2 - 2.1), x = Math.sin(a) * 0.36 * wide / 0.82, z = Math.cos(a) * 0.37; tuftOf([x * 0.6, top - 0.12, z * 0.6], [x, 0.55, z], 0.05, 1); tuftOf([x, 0.55, z], [x * 1.08, 0.55 - len - (i % 4) * 0.03, z * 1.05], 0.045); } };
    const tail = (x, y, z, len, r = 0.09) => { let at = [x, y, z]; for (let i = 1; i <= 4; i++) { const to = [x * (1 + i * 0.08), y - len * i / 4, z - 0.05 * Math.sin(i)]; tuftOf(at, to, r * (1 - i * 0.13), 0.85); at = to; } };
    const braid = (x, y, z, n) => { for (let i = 0; i < n; i++) lump(g, 0.085 - i * 0.007, col, x * (1 + i * 0.03), y - i * 0.12, z, 1, 1.15, 1); };
    if (style === 'none' || style === 'bald') return g;
    if (style === 'mohawk') { for (let i = 0; i < 9; i++) { const a = -1.1 + i * 0.28, y = 0.42 + Math.cos(a) * 0.5, z = -Math.sin(a) * 0.36; tuftOf([0, y, z], [0, y + 0.3, z - 0.04], 0.07, 0.1); } return g; }
    if (style === 'crew') { cap(0.985, 0.62); return g; }
    cap(1, style === 'slick' ? 0.62 : 0.65);
    if (style === 'short') for (let i = 0; i < 7; i++) tuftOf([-0.24 + i * 0.08, top - 0.14, 0.24], [-0.2 + i * 0.08, top - 0.27, 0.34], 0.04);
    else if (style === 'sidepart') { lump(g, 0.2, col, 0.14, top - 0.12, 0.17, 1.5, 0.55, 1); lump(g, 0.12, col, -0.24, top - 0.14, 0.14, 1, 0.7, 1); }
    else if (style === 'slick') for (let i = 0; i < 9; i++) tuftOf([-0.24 + i * 0.06, top - 0.16, 0.26], [-0.28 + i * 0.07, 0.6, -0.42], 0.03, 0.7);
    else if (style === 'pompadour') { lump(g, 0.21, col, 0, top - 0.02, 0.18, 1.2, 0.95, 1.05); lump(g, 0.16, col, 0, top + 0.05, 0.05, 1.1, 0.9, 1); }
    else if (style === 'shaggy') curtain(0.22, 22);
    else if (style === 'manbun') lump(g, 0.17, col, 0, top - 0.02, -0.18, 1, 0.9, 1);
    else if (style === 'curls') for (let i = 0; i < 46; i++) { const a = i * 2.4, y = 1 - (i / 46) * 1.15, r = Math.sqrt(Math.max(0, 1 - y * y)), z = Math.sin(a) * r * 0.4 - 0.04; if (z > 0.2 && y < 0.55) continue; lump(g, 0.095, col, Math.cos(a) * r * 0.42 * wide / 0.82, 0.6 + y * 0.36, z); }
    else if (style === 'tuft') for (let i = 0; i < 6; i++) tuftOf([(i - 2.5) * 0.05, top - 0.14, 0.02], [(i - 2.5) * 0.13, top + 0.2 - (i % 2) * 0.06, 0.02], 0.08, 0.1);
    else if (style === 'pixie') { for (let i = 0; i < 8; i++) tuftOf([-0.28 + i * 0.08, top - 0.13, 0.22], [-0.34 + i * 0.09, top - 0.3 - (i % 2) * 0.05, 0.33], 0.05, 0.15); curtain(0.08, 18); }
    else if (style === 'bob') curtain(0.3);
    else if (style === 'long') curtain(0.62);
    else if (style === 'flowing') curtain(1.05, 38);
    else if (style === 'ponytail') { lump(g, 0.11, col, 0, 0.72, -0.4); tail(0, 0.7, -0.45, 0.75, 0.13); }
    else if (style === 'pigtails') for (const s of [-1, 1]) { lump(g, 0.09, col, s * 0.38, 0.62, -0.08); tail(s * 0.42, 0.6, -0.06, 0.55); }
    else if (style === 'braids') for (const s of [-1, 1]) braid(s * 0.34, 0.45, 0.04, 7);
    else if (style === 'sidebraid') braid(0.34, 0.45, 0.14, 8);
    else if (style === 'bun') lump(g, 0.22, col, 0, 0.66, -0.45);
    else if (style === 'buns') for (const s of [-1, 1]) lump(g, 0.17, col, s * 0.27, top - 0.07, -0.06);
    else curtain(0.4);
    return g;
  }
  function dressUp({ hips, chest, head, shins, arms }, who, cloth, skin, rot) {
    const c = own(cloth), leather = own('#4a3020'), metal = own('#8a909a'), dark = own('#1c1612'), hair = own(who.hairColor || '#6b4a2e');
    const beard = who.beard;
    if (beard && beard !== 'none') {
      const lock = (x, y, z, x2, y2, z2, r) => limb(head, [x, y, z], [x2, y2, z2], r, hair, 0.3);
      if (beard === 'stubble') for (let i = 0; i < 60; i++) { const a = -1.2 + (i % 12) * 0.218, y = 0.05 + Math.floor(i / 12) * 0.036; part(head, ball(0.009, 6), hair, Math.sin(a) * 0.27, y, Math.cos(a) * 0.34 + 0.015); }
      if (['moustache', 'goatee', 'short', 'full', 'long', 'braided', 'forked'].includes(beard)) for (const s of [-1, 1]) lock(0, 0.265, 0.41, s * (beard === 'moustache' ? 0.24 : 0.17), 0.21, 0.35, 0.038);
      if (beard === 'goatee') lock(0, 0.12, 0.34, 0, -0.16, 0.36, 0.085);
      if (['short', 'full', 'long', 'braided', 'forked'].includes(beard)) {
        const long = { short: 0.12, full: 0.28, long: 0.62, braided: 0.2, forked: 0.24 }[beard];
        for (let i = 0; i < 11; i++) { const a = -1.3 + i * 0.26, x = Math.sin(a) * 0.3, z = Math.cos(a) * 0.3; lock(x, 0.18, z, x * 0.75, 0.04 - long * (1 - Math.abs(a) * 0.4), z + 0.04, 0.085); }
        if (beard === 'braided') for (let i = 0; i < 5; i++) lump(head, 0.075 - i * 0.008, hair, 0, -0.18 - i * 0.11, 0.34);
        if (beard === 'forked') for (const s of [-1, 1]) lock(s * 0.1, -0.08, 0.34, s * 0.27, -0.55, 0.3, 0.09);
      }
    }
    const boots = col => { for (const shin of shins) limb(shin, [0, -0.3, -0.005], [0, -0.6, -0.01], 0.07, col, 0.85); };
    const belt = col => part(hips, keep('belt', () => new T3.CylinderGeometry(0.15, 0.15, 0.075, 28)), col, 0, 0.04, 0);
    if (who.outfit === 'ranger') { belt(leather); boots(leather); limb(chest, [-0.2, 0.38, 0.15], [0, 0.18, 0.21], 0.026, leather, 1); limb(chest, [0, 0.18, 0.21], [0.15, -0.02, 0.17], 0.026, leather, 1); limb(chest, [0.14, 0.05, -0.2], [0.26, 0.6, -0.2], 0.06, leather, 1); for (let i = 0; i < 4; i++) limb(chest, [0.24 + i * 0.015, 0.58, -0.2], [0.29 + i * 0.03, 0.82, -0.2], 0.008, own('#c8c0a8'), 1); }
    if (who.outfit === 'hooded') {
      belt(dark); boots(dark);
      const hood = part(head, keep('hood', () => new T3.SphereGeometry(0.47, 36, 24, Math.PI * 0.86, Math.PI * 1.28, 0, Math.PI * 0.7)), mats['cowl' + cloth] ||= grime(new T3.MeshLambertMaterial({ color: ash(cloth, 0.62), side: T3.DoubleSide })), 0, 0.45, -0.07); hood.scale.set(0.95, 1.2, 1.02); hood.userData.hood = true;
      part(chest, keep('cowl', () => new T3.CylinderGeometry(0.09, 0.3, 0.26, 28, 1, true)), mats['cowl' + cloth] ||= grime(new T3.MeshLambertMaterial({ color: ash(cloth, 0.62), side: T3.DoubleSide })), 0, 0.37, 0);
    }
    if (who.outfit === 'knight') {
      belt(dark); boots(metal); lump(chest, 0.2, metal, 0, 0.2, 0.05, 1.18, 1.15, 0.82);
      for (const s of [-1, 1]) lump(chest, 0.14, metal, s * 0.27, 0.37, 0, 1.15, 0.75, 1.1);
      for (const a of arms) limb(a, [0, -0.3, 0], [0, -0.5, 0], 0.062, metal, 0.85);
      part(head, keep('gorget', () => new T3.TorusGeometry(0.2, 0.07, 14, 32)), metal, 0, -0.06, 0).rotation.x = Math.PI / 2;
    }
    if (who.outfit === 'mage') { belt(own('#8a7440')); part(chest, keep('collar', () => new T3.CylinderGeometry(0.24, 0.1, 0.24, 28, 1, true)), c, 0, 0.45, -0.03); for (const a of arms) part(a, keep('sleeve', () => new T3.CylinderGeometry(0.055, 0.14, 0.34, 24, 1, true)), mats['cowl' + cloth] ||= grime(new T3.MeshLambertMaterial({ color: ash(cloth, 0.62), side: T3.DoubleSide })), 0, -0.38, 0); }
    if (who.outfit === 'barbarian') { belt(leather); boots(leather); for (let i = 0; i < 26; i++) { const a = i * 0.242, x = Math.cos(a) * 0.24, z = Math.sin(a) * 0.14; limb(chest, [x, 0.4, z], [x * 1.3, 0.24 - (i % 3) * 0.04, z * 1.4], 0.05, own(i % 2 ? '#6a5a48' : '#4a3c30'), 0.15); } }
    if (who.skirt || who.outfit === 'mage') part(hips, keep('gown', () => new T3.CylinderGeometry(0.15, 0.3, 0.95, 28, 1, true)), mats['cowl' + cloth] ||= grime(new T3.MeshLambertMaterial({ color: ash(cloth, 0.62), side: T3.DoubleSide })), 0, -0.42, 0);
    // what decay has opened up
    if (rot >= 4) for (let i = 0; i < rot - 3; i++) lump(chest, 0.045, own('#5a1a16'), Math.sin(i * 2.1) * 0.14, 0.06 + (i % 4) * 0.08, 0.14 + (who.outfit === 'knight' ? 0.08 : 0), 1, 1.4, 0.45);
    if (rot >= 6) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) limb(chest, [s * 0.015, 0.25 - i * 0.065, 0.19], [s * 0.15, 0.22 - i * 0.065, 0.12], 0.013, own('#c8c0a0'), 0.8);
    if (rot >= 8) limb(arms[0], [0.02, -0.2, 0.05], [0.01, -0.5, 0.045], 0.016, own('#c8c0a0'), 1);
  }

  function character(who) {
    const root = new T3.Group(), body = new T3.Group(), bones = {};
    root.add(body);
    body.scale.setScalar(who.height / 2.45);
    const bare = /^Skeleton/.test(who.model), seed = who.seed === undefined ? 3 : who.seed;
    // someone with a face of their own: the hero, friends, and the few who have names
    const live = !bare && !who.undead && !who.sack, f = M.cleanFace(who.face || {}), rot = live ? (who.decay || 0) : 0;
    const blend = (a, b, k) => '#' + new T3.Color(a).lerp(new T3.Color(b), k).getHexString();
    const skin = bare ? '#8d8676' : live ? blend(blend(f.skin, '#6e5c48', 0.62), '#2e2a20', rot * 0.045) : blend(f.skin || '#b8a898', '#7a7c68', 0.55);
    const dyed = who.dye && who.dye !== '#ffffff';
    const worn_ = { ranger: '#4a4632', hooded: '#35302e', knight: '#3c4046', mage: '#2e2a3a', barbarian: '#4a3628' }[who.outfit] || '#6a6258';
    const cloth = bare ? '#2a2622' : live ? blend(dyed ? who.dye : worn_, '#000000', dyed ? 0.45 : 0.05) : blend(dyed ? who.dye : '#6a6258', '#000000', 0.58);
    const paint = col => live ? own(col) : mat(col);
    const group = (parent, x, y, z) => { const g = new T3.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const thick = bare ? 0.55 : 1;
    const hips = bones.hips = group(body, 0, 1.22, 0);
    const chest = bones.chest = group(hips, 0, 0.36, 0);
    const trunk = [
      limb(hips, [0, -0.02, 0], [0, 0.34, 0], 0.13 * thick, paint(cloth), 1.05),
      limb(chest, [0, -0.04, 0], [0, 0.34, 0.02], 0.14 * thick, paint(cloth), 1.45),
      lump(chest, 0.2 * thick, paint(cloth), 0, 0.32, 0.01, 1.2, 0.62, 0.72)];
    if (bare) { ribs(chest, 0.14, 0.1, 0.17, 3, 0.07); }
    limb(chest, [0, 0.36, 0], [0, 0.54, 0.03], 0.045, paint(skin), 0.9);
    const legs = [], shins = [], arms = [], fores = [], fists = {};
    for (const s of [-1, 1]) {
      const leg = group(hips, s * 0.09, 0, 0); limb(leg, [0, 0, 0], [0, -0.6, 0.01], 0.085 * thick, paint(cloth), 0.65); legs.push(leg);
      const shin = group(leg, 0, -0.6, 0.01); limb(shin, [0, 0, 0], [0, -0.6, -0.01], 0.056 * thick, paint(cloth), 0.7); limb(shin, [0, -0.59, -0.02], [0, -0.61, 0.16], 0.045, '#16100e', 0.7); shins.push(shin);
      const arm = group(chest, s * 0.23 * (bare ? 0.85 : 1), 0.32, 0); arm.rotation.z = s * 0.07; limb(arm, [0, 0, 0], [0, -0.52, 0], 0.052 * thick, paint(who.outfit === 'barbarian' && live ? skin : cloth), 0.7); arms.push(arm); bones['arm' + (s < 0 ? 'r' : 'l')] = arm;
      const fore = group(arm, 0, -0.52, 0); limb(fore, [0, 0, 0], [0, -0.5, 0.04], 0.036 * thick, paint(skin), 0.7); fores.push(fore);
      const hand = group(fore, 0, -0.52, 0.04);
      const open_ = group(hand, 0, 0, 0), fist = group(hand, 0, 0, 0); fist.visible = false;
      for (let i = 0; i < 4; i++) limb(open_, [(i - 1.5) * 0.018, 0, 0], [(i - 1.5) * 0.034, -0.19 + Math.abs(i - 1.5) * 0.02, 0.035], 0.011, paint(skin), 0.35);
      // closed round a handle: four fingers wrap under it, the thumb comes over from the other side
      for (let i = 0; i < 4; i++) { const z = 0.02 + (i - 1.5) * 0.024, path = [[s * 0.01, 0.005], [s * 0.048, -0.035], [s * 0.03, -0.09], [-s * 0.02, -0.092], [-s * 0.042, -0.06]];
        for (let n = 1; n < path.length; n++) limb(fist, [path[n - 1][0], path[n - 1][1], z], [path[n][0], path[n][1], z], 0.012, paint(skin), 0.92); }
      limb(fist, [-s * 0.012, 0.005, -0.01], [-s * 0.048, -0.035, 0.03], 0.015, paint(skin), 0.85); limb(fist, [-s * 0.048, -0.035, 0.03], [-s * 0.028, -0.062, 0.075], 0.012, paint(skin), 0.75);
      fists[s < 0 ? 'r' : 'l'] = [open_, fist];
      const grip = group(hand, 0, -0.05, 0.02); grip.rotation.x = Math.PI / 2; bones['hand' + (s < 0 ? 'r' : 'l')] = grip;
    }
    // the head is modelled large and shrunk, so that hats still sit on it
    const neck = group(chest, 0, 0.5, 0.03), head = bones.head = group(neck, 0, 0, 0); head.scale.setScalar(0.47);
    const face = group(head, 0, 0, 0);
    const skull_ = lump(face, 0.42, paint(skin), 0, 0.42, 0, 0.82 * (live ? 1 + 0.18 * f.width : 1), 1.22 * (live ? 1 + 0.14 * f.length : 1), 0.88);
    const hole = (x, y, rx, ry) => lump(face, 0.1, '#030202', x, y, 0.34 - Math.abs(x) * 0.22, rx, ry, 0.35);
    if (who.sack) {
      lump(face, 0.47, '#3a3024', 0, 0.42, 0, 0.9, 1.22, 0.95);
      for (let i = -4; i <= 4; i++) limb(face, [i * 0.04, 0.2, 0.44], [i * 0.04 + 0.02, 0.3, 0.44], 0.007, '#0c0806', 1);
      lump(face, 0.05, '#030202', -0.13, 0.52, 0.42, 1, 0.5, 0.4);
    } else if (bare) {
      hole(-0.13, 0.46, 1.1, 1.3); hole(0.13, 0.46, 1.1, 1.3); hole(0, 0.29, 0.35, 0.6); hole(0, 0.1, 1.7, 0.45);
      for (let i = -3; i <= 3; i++) part(face, block(0.03, 0.08, 0.02), '#8d8676', i * 0.042, 0.13, 0.35);
    } else if (live) livingFace(face, f, skin, rot, who);
    else {
      const kind = who.undead ? (who.eyed ? 5 : seed % 6) : -1;
      if (kind === 0) { /* no face at all */ }
      else if (kind === 1) { hole(0, 0.2, 0.8, 2.1); }                                     // only a mouth, open, too low
      else {
        const big = kind === 2 ? 1.6 : 1;
        for (const s of [-1, 1]) {
          hole(s * 0.13, 0.46, (s < 0 ? 0.9 : 0.72) * big, (s < 0 ? 0.68 : 0.52) * big);
          if (kind !== 3) part(face, ball(0.011, 6), glow('#9a988c'), s * 0.13, 0.462, 0.352).castShadow = false;   // a wet point of light, no more
        }
        lump(face, 0.05, skin, 0, 0.33, 0.35, 0.6, 1.6, 0.9);
        if (kind === 4) for (let i = -5; i <= 5; i++) part(face, block(0.022, 0.05, 0.02), '#8a8270', i * 0.026, 0.17 - Math.abs(i) * -0.006, 0.335 - Math.abs(i) * 0.012);   // too many teeth, not smiling
        else limb(face, [-0.1, 0.17, 0.33], [0.1, 0.165, 0.33], 0.008, '#241012', 1);
      }
      if (!who.undead) limb(face, [-0.17, 0.4, 0.34], [-0.18, 0.16, 0.34], 0.007, '#2c0a0a', 1);
    }
    let crown = null;
    if (live) { crown = livingHair(face, f, who); dressUp({ hips, chest, head: face, legs, shins, arms }, who, cloth, skin, rot); }
    else if (!bare && !who.sack && !['none', 'bald'].includes(who.hair) && !(who.undead && seed % 4 === 0)) {
      crown = group(face, 0, 0, 0);
      const tone = '#' + new T3.Color(who.hairColor || '#1c1614').multiplyScalar(0.55).getHexString(), long = !['short', 'crew', 'tuft', 'slick'].includes(who.hair);
      lump(crown, 0.43, tone, 0, 0.53, -0.09, 0.85, 1.1, 0.88);
      for (let i = 0; i < 26; i++) {   // thin wet strands, some across the face
        const a = 0.55 + i / 26 * (Math.PI * 2 - 1.1), x = Math.sin(a) * 0.35, z = Math.cos(a) * 0.37;
        limb(crown, [x * 0.45, 0.92, z * 0.45], [x, 0.7, z], 0.02, tone, 1);
        limb(crown, [x, 0.7, z], [x * 1.06, long ? -0.05 - (i % 5) * 0.07 : 0.42, z * 1.02], 0.016, tone, 0.2);
      }
      for (const x of [-0.22, -0.07, 0.19]) if (who.undead ? true : x === 0.19) limb(crown, [x * 0.6, 0.9, 0.2], [x, 0.3, 0.385], 0.009, tone, 0.2);
    }
    if (!live && (who.skirt || who.outfit === 'mage' || (who.undead && seed % 3 === 1))) part(hips, keep('gown', () => new T3.CylinderGeometry(0.15, 0.3, 0.95, 9, 1, true)), mat(cloth, { side: T3.DoubleSide }), 0, -0.42, 0);

    let now = 'Idle', since = 0, clock_ = seed % 7, held = {};
    const pose = () => {
      const t = clock_;
      body.rotation.set(0, 0, 0); body.position.y = 0;
      chest.rotation.set(0.01, 0, 0); neck.rotation.set(0, 0, Math.sin(t * 0.31) * 0.03); head.rotation.set(0, 0, 0);
      legs.forEach(l => l.rotation.x = 0); shins.forEach(l => l.rotation.x = 0);
      arms.forEach((l, i) => l.rotation.set(0, 0, (i ? 1 : -1) * 0.07)); fores.forEach((l, i) => l.rotation.x = held[i ? 'l' : 'r'] ? -0.45 : -0.04);
      if (/Walking|Running/.test(now)) {
        const rate = /Running/.test(now) ? 10 : 4.2, reach = /Running/.test(now) ? 0.8 : 0.36, sw = Math.sin(t * rate);
        legs.forEach((l, i) => l.rotation.x = (i ? -sw : sw) * reach); shins.forEach((l, i) => l.rotation.x = Math.max(0, (i ? sw : -sw)) * reach);
        if (who.undead || bare) { chest.rotation.x = 0.22; neck.rotation.z = 0.3; }   // they do not swing their arms
        else arms.forEach((l, i) => l.rotation.x = (i ? sw : -sw) * reach * 0.7);
        body.position.y = Math.abs(Math.cos(t * rate)) * 0.04;
      } else if (now === 'Death_A') {
        const k = Math.min(1, since / 0.75); body.rotation.x = -k * k * 1.52; body.position.y = k * 0.12; arms.forEach((l, i) => l.rotation.z = (i ? 1 : -1) * (0.07 + k * 1.2)); neck.rotation.x = -k * 0.6;
      } else if (/Attack|Shoot|Interact|Cheer|PickUp/.test(now)) {
        const k = (since % 0.7) / 0.7, lift = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45;
        arms[0].rotation.x = -(0.25 + lift * 2); fores[0].rotation.x = -0.5 * lift; chest.rotation.x = 0.1 + (1 - lift) * 0.18;
        if (/2H|Spell/.test(now)) arms[1].rotation.x = -(0.25 + lift * 1.6);
      } else if (now === 'Hit_A') { chest.rotation.x = -0.28; neck.rotation.x = -0.3; }
      else chest.scale.z = 1 + Math.sin(t * 1.5) * 0.045;   // breathing
    };
    const a = {
      root, height: who.height * (who.people === 'gnome' && live ? 0.97 : 1), bones, person: true,
      mixer: { update(dt) { clock_ += dt; since += dt; pose(); } },
      play(name, once) { if (now === name && !once) return; now = name; since = 0; },
      attach(slot, bone, key, make) {
        if (!bones[bone] || (held[slot] ? held[slot].key === key : !key)) return;
        if (held[slot]) { bones[bone].remove(held[slot].obj); delete held[slot]; }
        if (fists[slot]) { fists[slot][0].visible = !key; fists[slot][1].visible = !!key; }
        if (!key) return;
        const obj = make(); bones[bone].add(obj); held[slot] = { key, obj };
      },
      hat(show) { if (held.head) held.head.obj.visible = show; },
      hold(what) {
        const it = what && M.ITEMS[what];
        a.attach('r', 'handr', what, () => { const o = it && it.slot === 'weapon' ? weapon(it) : tool(what); o.scale.multiplyScalar(0.92);
          if (it && ['bow', 'magic'].includes(it.cls)) o.rotation.x = -Math.PI / 2 + 0.45;   // guns point ahead, lamps stand upright
          o.traverse(m => { if (m.isMesh && m.material.color) { m.material = m.material.clone(); m.material.color.multiplyScalar(0.45); } }); return o; });
      },
      wear(worn) {
        if (crown) crown.visible = !(worn && worn.head && who.hat !== false);
        root.traverse(o => { if (o.userData.hood) o.visible = !(worn && worn.head); });
        const on = id => id && M.ITEMS[id] ? id : null;
        a.attach('head', 'head', on(worn.head), () => { const h = hat(M.ITEMS[worn.head]); h.position.y = 0.8; h.scale.multiplyScalar(0.7); return h; });
        const coat = on(worn.armor), col = coat ? '#' + new T3.Color(M.ITEMS[coat].color).multiplyScalar(0.4).getHexString() : cloth;
        for (const m of trunk) m.material = paint(col);
        a.attach('cape', 'chest', on(worn.cape), () => { const c = cape(M.ITEMS[worn.cape]); c.position.set(0, 0.36, -0.17); c.scale.set(0.68, 1.12, 0.68); return c; });
        a.attach('shield', 'handl', on(worn.shield), () => { const o = shield(M.ITEMS[worn.shield]); o.scale.multiplyScalar(0.95); o.rotation.x = -Math.PI / 2 + 0.45; return o; });
      },
    };
    for (const m of trunk) m.userData.trunk = true;
    Smooth.flesh(root);
    trunk.length = 0; root.traverse(o => { if (o.userData.trunk) trunk.push(o); });
    pose();
    return a;
  }
  const lookOf = look => ({ ...look, model: BODY[look.outfit], height: TALL[look.people] });
  const PICK = (list, n) => list[n % list.length];
  const DEAD_SKIN = ['#a8a494', '#8f9684', '#b4a8a0', '#7f8478', '#a09088'];
  const folkFace = n => M.cleanFace({ ...M.FACES[PICK(Object.keys(M.FACES), n * 3 + 2)], skin: PICK(DEAD_SKIN, n * 5 + 1), eyes: PICK(['round', 'big', 'round', 'sharp', 'sleepy'], n * 7), noseStyle: PICK(['button', 'round', 'pointed', 'long'], n * 11 + 1), mouthStyle: PICK(['smile', 'smile', 'grin', 'smile', 'open'], n), extra: PICK(['none', 'none', 'freckles', 'none', 'blush', 'glasses'], n * 13), eyeColor: PICK(M.EYES, n * 3), nose: PICK([-0.5, 0, 0.5], n), smile: PICK([0.8, 0.4, 0, -0.2], n >> 1) });
  const folkLook = (people, n) => ({
    face: { ...folkFace(n), skin: PICK(DEAD_SKIN, n * 5 + 1) }, undead: true, seed: n,
    model: PICK(['Rogue', 'Mage', 'Barbarian', 'Knight', 'Rogue_Hooded'], n * 3 + 1), height: TALL[people] * (0.94 + (n % 4) * 0.03), people,
    body: n % 3 === 1 ? 'female' : 'male', skirt: n % 6 === 1,
    hair: n % 3 === 1 ? PICK(['long', 'braids', 'ponytail', 'bob', 'flowing', 'buns', 'pigtails', 'sidebraid', 'pixie'], n) : PICK(['short', 'crew', 'sidepart', 'slick', 'shaggy', 'pompadour', 'manbun', 'curls', 'bald'], n), hairColor: PICK(['#1c1614', '#8a867c', '#2b2420', '#4a2a1c', '#c8c4b8', '#141014'], n * 5 + 2),
    beard: n % 3 !== 1 && people === 'gnome' ? PICK(['long', 'braided', 'forked', 'full', 'moustache', 'goatee'], n) : 'none', dye: PICK(['#8a8078', '#6a3a3a', '#4a5260', '#566048', '#7a6a50', '#54445a'], n * 7),
  });

  // ---------- beasts ----------
  // a drawn outline round everyone, as in a cartoon: the same shape again, a little fatter, inside out
  const inks = new Map();
  const inkOf = (width, skinned) => {
    const key = width + (skinned ? 's' : '');
    let m = inks.get(key);
    if (!m) {
      m = new T3.MeshBasicMaterial({ color: '#070305', side: T3.BackSide });
      m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${width.toFixed(4)};`); };
      m.customProgramCacheKey = () => key; inks.set(key, m);
    }
    return m;
  };
  function ink(root, width = 0.022) {
    if (true || set.label === PRESETS.performance.label) return;
    const meshes = [];
    root.traverse(o => { if (o.isMesh && o.visible && !o.userData.ink && !o.userData.inked && !o.material.transparent && !o.material.isMeshBasicMaterial && o.material.side === T3.FrontSide) meshes.push(o); });
    for (const m of meshes) {
      m.userData.inked = true;
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      if (m.geometry.boundingSphere.radius * Math.max(m.scale.x, m.scale.y, m.scale.z) < 0.09) continue;
      let line;
      if (m.isSkinnedMesh) { line = new T3.SkinnedMesh(m.geometry, inkOf(width, true)); line.bind(m.skeleton, m.bindMatrix); line.frustumCulled = false; line.position.copy(m.position); line.quaternion.copy(m.quaternion); line.scale.copy(m.scale); m.parent.add(line); }
      else { line = new T3.Mesh(m.geometry, inkOf(width / Math.max(0.3, (m.scale.x + m.scale.y + m.scale.z) / 3), false)); m.add(line); }
      line.userData.ink = true;
    }
  }
  // ---------- the flesh of it ----------
  const BONE = '#c9bd9c', GORE = '#6e0a0c', RAW = '#8e2a26', MEAT = '#5a1214', HIDE = '#2c2426', ROT = '#4a5238', PALLOR = '#9c9a8c', VOID = '#050304';
  const wet = col => mats['wet' + col] ||= grime(new T3.MeshPhongMaterial({ color: col, shininess: 70, specular: '#5a3030' }));
  const UP = V3(0, 1, 0);
  // a tapering rod from one point to another: limbs, spines, horns, roots
  function limb(parent, a, b, r, col, thin = 0.6) {
    const d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    const m = part(parent, tube(+(r * thin).toFixed(3), r, +len.toFixed(2), 6), col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.quaternion.setFromUnitVectors(UP, d.normalize()); m.userData.limb = [r, r * thin]; return m;
  }
  const spike = (parent, a, b, r, col = BONE) => limb(parent, a, b, r, col, 0.02);
  const lump = (parent, r, col, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = part(parent, ball(r, 10), col, x, y, z); m.scale.set(sx, sy, sz); return m; };
  // a socket with a coal burning in it
  function eye(g, x, y, z, r) {
    lump(g, r * 1.6, VOID, x, y, z - r * 0.5);
    part(g, ball(r * 0.22, 8), glow('#8c8a80'), x, y, z + r * 0.75).castShadow = false;
  }
  // a mouth that opens far too wide, crowded with teeth
  function maw(g, x, y, z, w, h, n = 7) {
    lump(g, w, VOID, x, y, z, 1, h / w, 0.5);
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1) - 0.5) * 1.7, reach = Math.sqrt(1 - u * u * 0.8), jag = 0.55 + ((i * 7) % 5) / 8;
      for (const s of [1, -1]) spike(g, [x + u * w, y + s * h * reach * 0.92, z + w * 0.45], [x + u * w * 0.9, y + s * h * (0.92 - jag) * reach, z + w * 0.55], w * 0.11, '#8a8064');
    }
  }
  function skull(g, x, y, z, r, col = BONE, coal = '#ff2a12') {
    lump(g, r, col, x, y, z, 0.95, 1, 1);
    lump(g, r * 0.62, col, x, y - r * 0.7, z + r * 0.3, 1.05, 0.7, 0.9);
    for (const s of [-1, 1]) eye(g, x + s * r * 0.4, y + r * 0.02, z + r * 0.82, r * 0.2, coal);
    lump(g, r * 0.12, VOID, x, y - r * 0.33, z + r * 0.95, 0.8, 1.4, 0.6);
    for (let i = -2; i <= 2; i++) part(g, block(+(r * 0.11).toFixed(3), +(r * 0.3).toFixed(3), +(r * 0.1).toFixed(3)), '#d8cfae', x + i * r * 0.16, y - r * 0.72, z + r * 0.88);
  }
  const ribs = (g, y, z, w, n, gap = 0.13) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const zz = z - i * gap; limb(g, [0, y + w * 0.75, zz], [s * w, y + w * 0.2, zz], 0.03, BONE); limb(g, [s * w, y + w * 0.2, zz], [s * w * 0.72, y - w * 0.6, zz + 0.04], 0.026, BONE); } };

  const RAKES = {
    mudling: { size: 0.6, stance: 'crawl', hide: '#9a938a' }, hare: { size: 0.75, stance: 'all', hide: '#a89e94', ears: true },
    wisp: { size: 0.85, stance: 'up', hide: '#b8c0b4', hover: true, eyes: '#b8ffd0' }, frostwisp: { size: 0.9, stance: 'up', hide: '#a8b8c4', hover: true, eyes: '#c0e8ff' },
    gulper: { size: 1.7, stance: 'all', hide: '#7a6e68', jaw: 2.2, boss: true }, wolf: { size: 1, stance: 'all', hide: '#8c857c' }, boar: { size: 1.1, stance: 'all', hide: '#7c6c66', spines: true },
    slime: { size: 0.85, stance: 'crawl', hide: '#6a7058', sores: true }, bandit: { size: 1.05, stance: 'up', hide: '#8e867e' }, chief: { size: 1.35, stance: 'up', hide: '#80746c', spines: true, boss: true },
    skel: { size: 1.05, stance: 'up', hide: '#b8b0a0', bones: true }, skelmage: { size: 1.15, stance: 'up', hide: '#8a808c', bones: true, extra: true },
    boneking: { size: 1.75, stance: 'up', hide: '#c0b8a4', bones: true, horns: true, boss: true }, spider: { size: 1, stance: 'crawl', hide: '#5c5450', extra: true },
    bat: { size: 0.85, stance: 'crawl', hide: '#4a4240', hover: true, ears: true }, treant: { size: 2.1, stance: 'up', hide: '#4a4038', horns: true, boss: true },
    darkelf: { size: 1.15, stance: 'up', hide: '#6e6878', ears: true }, scorpion: { size: 1.15, stance: 'crawl', hide: '#9a8870', extra: true, spines: true },
    mummy: { size: 1.2, stance: 'up', hide: '#b4a484' }, tyrant: { size: 2, stance: 'crawl', hide: '#8a6e54', extra: true, spines: true, horns: true, boss: true },
    imp: { size: 0.8, stance: 'all', hide: '#8a5a50', horns: true, eyes: '#ffd090' }, golem: { size: 1.6, stance: 'all', hide: '#6a605c', sores: true, extra: true },
    drake: { size: 2.2, stance: 'all', hide: '#6a4a44', horns: true, spines: true, boss: true, eyes: '#ffb060' },
    shark: { size: 1.1, stance: 'crawl', hide: '#6c7680', swim: true }, serpent: { size: 1.5, stance: 'crawl', hide: '#5c6c64', swim: true, spines: true }, kraken: { size: 2.3, stance: 'up', hide: '#54505e', swim: true, extra: true, boss: true },
  };
  function rake(kind) {
    const k = RAKES[kind] || RAKES.wolf, root = new T3.Group(), body = new T3.Group(); root.add(body);
    const c = { root, body, height: 1, legs: [], wings: [], move: k.swim ? 'swim' : k.hover ? 'fly' : 'rake', scale: k.size, rabid: true };
    const hide = mats['rake' + k.hide] ||= grime(new T3.MeshLambertMaterial({ color: ash(k.hide, 0.45) }));
    const sore = own('#5a1410'), nail = own('#2a2420'), tooth = own('#d8cfa8'), foam = own('#d8d8d0');
    const at = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    // hips, shoulders, head
    const [H, S, N] = { up: [[0, 0.92, -0.08], [0, 1.44, 0.1], [0, 1.62, 0.36]], all: [[0, 0.74, -0.42], [0, 0.86, 0.24], [0, 0.96, 0.62]], crawl: [[0, 0.4, -0.48], [0, 0.42, 0.22], [0, 0.56, 0.6]] }[k.stance];
    // a wasted trunk: thin belly, a cage of ribs, a ridge of spine
    const mid = at(H, S, 0.5);
    limb(body, H, mid, 0.075, hide, 0.7); limb(body, mid, at(H, S, 0.85), 0.055, hide, 2.3); limb(body, at(H, S, 0.85), S, 0.127, hide, 0.6);
    lump(body, 0.11, hide, ...H, 1.25, 0.85, 1);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const p = at(H, S, 0.58 + i * 0.085), w = 0.13 + Math.sin(i * 0.7) * 0.03; limb(body, [0, p[1] + 0.04, p[2] - 0.03], [s * w, p[1] - 0.02, p[2] + 0.02], 0.02, hide, 0.9); limb(body, [s * w, p[1] - 0.02, p[2] + 0.02], [s * 0.03, p[1] - 0.1, p[2] + 0.09], 0.017, hide, 0.8); }
    for (let i = 0; i < 11; i++) { const p = at(H, S, i / 10), up = k.stance === 'up' ? [0, 0.01, -0.095] : [0, 0.11, -0.02]; lump(body, 0.024, hide, p[0], p[1] + up[1] * 0.85, p[2] + up[2] * 0.85, 1, 1.1, 1); if (k.spines) spike(body, [p[0], p[1] + up[1], p[2] + up[2]], [p[0], p[1] + up[1] * 2.6 + 0.05, p[2] + up[2] * 2.2 - 0.07], 0.022); }
    if (k.sores) for (let i = 0; i < 9; i++) { const p = at(H, S, (i * 0.37) % 1); lump(body, 0.035 + (i % 3) * 0.012, sore, Math.sin(i * 2.3) * 0.11, p[1] + Math.cos(i) * 0.08, p[2] + 0.04); }
    limb(body, S, N, 0.052, hide, 0.8);
    // the head: long, eyeless-looking, jaw hanging too far
    const head = new T3.Group(); head.position.set(...N); body.add(head); c.head = head;
    lump(head, 0.135, hide, 0, 0.03, 0, 0.86, 0.98, 1.12);
    limb(head, [0, 0.02, 0.06], [0, -0.035, 0.25], 0.07, hide, 0.55);
    for (const s of [-1, 1]) {
      lump(head, 0.042, flat('#040203'), s * 0.058, 0.045, 0.122, 1, 0.85, 0.6);
      part(head, ball(0.011, 8), glow(k.eyes || '#f4f0e0'), s * 0.056, 0.047, 0.152).castShadow = false;
      limb(head, [s * 0.015, 0.09, 0.14], [s * 0.11, 0.1, 0.09], 0.022, hide, 0.7);
      if (k.ears) limb(head, [s * 0.09, 0.08, -0.04], [s * 0.19, 0.34, -0.16], 0.038, hide, 0.08);
      if (k.horns) { limb(head, [s * 0.07, 0.13, -0.02], [s * 0.24, 0.34, -0.04], 0.035, nail, 0.6); spike(head, [s * 0.24, 0.34, -0.04], [s * 0.21, 0.54, 0.08], 0.022, nail); }
    }
    const gape = 0.1 * (k.jaw || 1.15), jaw = new T3.Group(); jaw.position.set(0, -0.05, 0.05); head.add(jaw); c.jaw = jaw;
    limb(jaw, [0, 0, 0], [0, -gape, 0.19], 0.045, hide, 0.6);
    lump(head, 0.06, flat('#160406'), 0, -0.06, 0.15, 0.8, 0.7 * (k.jaw || 1), 1.2);
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4, x = u * 0.05, z = 0.25 - u * u * 0.08; spike(head, [x, -0.055, z], [x, -0.055 - 0.05 - (i % 3) * 0.016, z + 0.006], 0.009, tooth); spike(jaw, [x * 0.8, -gape * 0.9, z - 0.08], [x * 0.8, -gape * 0.9 + 0.045 + ((i + 1) % 3) * 0.014, z - 0.07], 0.008, tooth); }
    // rabid: froth, and a rope of it hanging
    for (let i = 0; i < 9; i++) lump(jaw, 0.012 + (i % 3) * 0.005, foam, Math.sin(i * 2.1) * 0.035, -gape * 0.85 - (i % 2) * 0.012, 0.15 + (i % 4) * 0.012);
    limb(jaw, [0.025, -gape, 0.17], [0.03, -gape - 0.2, 0.18], 0.008, foam, 0.3);
    for (let i = 0; i < 14; i++) { const a = i * 2.4; limb(head, [Math.sin(a) * 0.08, 0.13, Math.cos(a) * 0.07 - 0.04], [Math.sin(a) * 0.17, -0.04 - (i % 4) * 0.05, Math.cos(a) * 0.12 - 0.12], 0.004, nail, 0.5); }
    if (k.bones) lump(head, 0.09, own('#c8c0a8'), 0.05, 0.08, 0.07, 0.8, 0.9, 0.9);
    // long thin limbs, knees and elbows standing high, hands like rakes
    const limbs = (from, joint, end, r, claws) => {
      const p = new T3.Group(); p.position.set(...from); body.add(p); c.legs.push(p);
      const j = joint.map((v, i) => v - from[i]), e = end.map((v, i) => v - from[i]);
      limb(p, [0, 0, 0], j, r, hide, 0.62); limb(p, j, e, r * 0.66, hide, 0.6); lump(p, r * 0.82, hide, ...j); lump(p, r * 0.62, hide, ...e);
      for (let d = 0; d < claws; d++) { const s = d - (claws - 1) / 2, knuckle = [e[0] + s * 0.04, e[1] - 0.01, e[2] + 0.085 - Math.abs(s) * 0.012], tip = [e[0] + s * 0.068, e[1] - 0.035, e[2] + 0.2 - Math.abs(s) * 0.025]; limb(p, e, knuckle, 0.015, hide, 0.75); spike(p, knuckle, tip, 0.012, nail); }
    };
    const up = k.stance === 'up', low = k.stance === 'crawl';
    for (const s of [-1, 1]) {
      limbs([s * 0.17, S[1], S[2] - 0.02], up ? [s * 0.34, 0.95, -0.02] : [s * (low ? 0.5 : 0.34), low ? 0.62 : 0.56, S[2] - 0.2], up ? [s * 0.3, 0.3, 0.24] : [s * (low ? 0.52 : 0.3), 0.04, S[2] + 0.34], 0.052, 4);
      limbs([s * 0.1, H[1], H[2]], up ? [s * 0.19, 0.55, 0.22] : [s * (low ? 0.46 : 0.28), low ? 0.55 : 0.62, H[2] + 0.28], up ? [s * 0.18, 0.04, 0.02] : [s * (low ? 0.48 : 0.24), 0.04, H[2] - 0.06], 0.064, 3);
      if (k.extra) limbs([s * 0.13, mid[1], mid[2]], [s * 0.62, mid[1] + 0.42, mid[2] - 0.1], [s * 0.8, 0.04, mid[2] + 0.1], 0.036, 3);
    }
    body.scale.setScalar(k.size);
    Smooth.flesh(root, 1.6);
    c.height = (up ? 1.85 : low ? 0.85 : 1.2) * k.size;
    return c;
  }

  function creature(kind, tint) {
    const root = new T3.Group(), body = new T3.Group(); root.add(body);
    const c = { root, body, height: 1, legs: [], wings: [], move: 'walk' };
    const own = fallback => tint && tint !== '#ffffff' ? '#' + new T3.Color(tint).lerp(new T3.Color('#141012'), 0.45).getHexString() : fallback;
    const paw = () => { const p = new T3.Group(); body.add(p); c.legs.push(p); return p; };
    // a jointed leg from hip to knee to claw, swung from the hip
    const leg = (hip, knee, foot, r, col) => {
      const p = paw(); p.position.set(...hip);
      const k = knee.map((v, i) => v - hip[i]), f = foot.map((v, i) => v - hip[i]);
      limb(p, [0, 0, 0], k, r, col, 0.75); limb(p, k, f, r * 0.75, col, 0.45); lump(p, r * 0.9, col, ...k);
      for (const d of [-1, 0, 1]) spike(p, f, [f[0] + d * r * 0.9, f[1] - 0.01, f[2] + r * 2.2], r * 0.32);
      return p;
    };
    const wing = (x, y, z, s, skin, span = 1.1) => {   // torn skin stretched over finger bones
      const w = new T3.Group(); w.position.set(s * x, y, z); body.add(w);
      const tips = [[0.5, 0.5], [1.15, 0.3], [0.95, -0.15], [0.55, -0.4], [0.2, -0.3]].map(([a, b]) => [s * a * span, b * span, 0]);
      const pos = [];
      for (let i = 0; i + 1 < tips.length; i++) { const mid = tips[i].map((v, k) => (v + tips[i + 1][k]) * 0.3); pos.push(0, 0, 0, ...tips[i], ...mid, 0, 0, 0, ...mid, ...tips[i + 1]); }
      const geo = keep('rag' + s + span, () => { const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; });
      part(w, geo, mat(skin, { side: T3.DoubleSide }));
      for (const t of tips.slice(0, 4)) limb(w, [0, 0, 0], t, 0.035, HIDE, 0.3);
      spike(w, tips[0], [tips[0][0] + s * 0.05, tips[0][1] + 0.18, 0.06], 0.03);
      c.wings.push({ w, s });
    };

    if (kind === 'mudling') {   // a torso that lost its legs and kept going
      lump(body, 0.3, wet('#7a5550'), 0, 0.24, -0.12, 1, 0.7, 1.5);
      lump(body, 0.2, wet(RAW), 0.06, 0.34, -0.28, 1, 0.6, 1);
      for (let i = 0; i < 5; i++) spike(body, [0, 0.34, 0.1 - i * 0.14], [0.02, 0.55 - i * 0.02, 0.04 - i * 0.14], 0.04);
      lump(body, 0.2, PALLOR, 0, 0.42, 0.3);
      eye(body, -0.08, 0.48, 0.47, 0.035, '#e8ffb0'); eye(body, 0.09, 0.44, 0.47, 0.028, '#e8ffb0'); eye(body, 0.01, 0.56, 0.45, 0.018, '#e8ffb0');
      maw(body, 0, 0.32, 0.45, 0.12, 0.07, 6);
      for (const s of [-1, 1]) { leg([s * 0.22, 0.3, 0.14], [s * 0.55, 0.42, 0.28], [s * 0.5, 0.02, 0.52], 0.06, PALLOR); leg([s * 0.2, 0.22, -0.3], [s * 0.42, 0.2, -0.44], [s * 0.34, 0.02, -0.66], 0.045, MEAT); }
      limb(body, [0, 0.18, -0.5], [0.1, 0.03, -0.95], 0.07, wet(GORE), 0.2);
      c.height = 0.8;
    } else if (kind === 'slime') {   // everything that was thrown in the pit, breathing
      lump(body, 0.44, wet(own('#4a1618')), 0, 0.26, 0, 1.15, 0.68, 1.1);
      for (const [x, y, z, r, col] of [[-.3, .32, -.1, .24, MEAT], [.28, .38, -.16, .21, RAW], [.05, .52, -.05, .19, '#7a4440'], [.32, .16, .24, .17, MEAT], [-.34, .14, .28, .15, RAW]]) lump(body, r, wet(col), x, y, z);
      for (let i = 0; i < 7; i++) { const a = i * 0.9; limb(body, [Math.cos(a) * 0.3, 0.14, Math.sin(a) * 0.3], [Math.cos(a) * 0.72, 0.02, Math.sin(a) * 0.72], 0.07, wet(GORE), 0.1); }
      for (const [x, y, z, r] of [[-.2, .52, .26, .07], [.16, .6, .18, .045], [.3, .36, .36, .055], [-.02, .7, .02, .035]]) { lump(body, r, '#d8d0c0', x, y, z); part(body, ball(r * 0.45, 8), glow('#180000'), x, y, z + r * 0.8); }
      maw(body, -0.04, 0.3, 0.44, 0.18, 0.1, 8);
      skull(body, 0.2, 0.62, -0.18, 0.1, BONE, '#601008');
      c.height = 0.95; c.move = 'hop'; c.crown = [0.68, 0, 0.6];
    } else if (kind === 'hare') {   // a dog with the skin off
      lump(body, 0.19, wet(RAW), 0, 0.62, 0.18, 0.9, 1, 1.4); lump(body, 0.14, wet(MEAT), 0, 0.58, -0.28, 0.85, 0.9, 1.3);
      ribs(body, 0.6, 0.2, 0.19, 3, 0.1);
      limb(body, [0, 0.7, 0.3], [0, 0.82, 0.55], 0.09, wet(RAW));
      lump(body, 0.13, wet(RAW), 0, 0.85, 0.62, 0.85, 0.9, 1.2);
      limb(body, [0, 0.86, 0.66], [0, 0.82, 0.98], 0.08, BONE, 0.5); limb(body, [0, 0.76, 0.66], [0, 0.62, 0.92], 0.055, BONE, 0.5);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) spike(body, [s * 0.035, 0.81, 0.76 + i * 0.06], [s * 0.04, 0.72, 0.77 + i * 0.06], 0.015, '#e8e0c4');
      for (const s of [-1, 1]) { eye(body, s * 0.09, 0.9, 0.7, 0.028, '#ffd020'); leg([s * 0.17, 0.62, 0.3], [s * 0.24, 0.34, 0.2], [s * 0.2, 0.02, 0.42], 0.055, RAW); leg([s * 0.15, 0.6, -0.34], [s * 0.24, 0.42, -0.6], [s * 0.2, 0.02, -0.42], 0.065, MEAT); spike(body, [s * 0.07, 0.96, 0.56], [s * 0.2, 1.22, 0.34], 0.045, RAW); }
      limb(body, [0, 0.62, -0.42], [0, 0.86, -0.92], 0.035, BONE, 0.2);
      c.height = 1.25;
    } else if (kind === 'wolf' || kind === 'boar' || kind === 'fox' || kind === 'dog' || kind === 'cat') {   // starved things on four legs
      const pet = kind === 'fox' || kind === 'dog' || kind === 'cat', boar = kind === 'boar', fur = own(boar ? '#3a2620' : kind === 'fox' ? '#4a2418' : HIDE);
      lump(body, 0.27, fur, 0, 0.66, 0.24, boar ? 1.35 : 0.9, boar ? 1.2 : 1.05, 1.2);
      limb(body, [0, 0.66, 0.1], [0, 0.56, -0.44], 0.13, fur); lump(body, 0.18, fur, 0, 0.56, -0.46, 0.9, 1, 1.1);
      ribs(body, 0.56, 0.02, 0.17, 3, 0.11);
      for (let i = 0; i < 8; i++) { const z = 0.42 - i * 0.13, y = i < 3 ? 0.9 : 0.74 - i * 0.012; spike(body, [0, y - 0.08, z], [0, y + (boar ? 0.22 : 0.15), z - 0.09], 0.032); }
      lump(body, 0.17, fur, 0, boar ? 0.66 : 0.8, 0.62);
      limb(body, [0, boar ? 0.68 : 0.82, 0.66], [0, boar ? 0.6 : 0.78, 1.02], 0.11, fur, 0.55);
      limb(body, [0, boar ? 0.56 : 0.68, 0.66], [0, boar ? 0.4 : 0.52, 0.96], 0.075, wet(MEAT), 0.55);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const z = 0.76 + i * 0.07; spike(body, [s * 0.055, boar ? 0.6 : 0.74, z], [s * 0.06, boar ? 0.5 : 0.63, z + 0.01], 0.018, '#e8e0c4'); spike(body, [s * 0.045, boar ? 0.46 : 0.6, z - 0.03], [s * 0.05, boar ? 0.54 : 0.68, z - 0.02], 0.014, '#e8e0c4'); }
      for (const s of [-1, 1]) {
        eye(body, s * 0.095, boar ? 0.76 : 0.9, 0.74, 0.03, pet ? '#8affa0' : '#ff2a12');
        spike(body, [s * 0.11, boar ? 0.82 : 0.94, 0.56], [s * 0.2, boar ? 1.0 : 1.2, 0.46], 0.05, fur);
        leg([s * 0.2, 0.62, 0.32], [s * 0.27, 0.34, 0.22], [s * 0.23, 0.02, 0.44], 0.07, fur);
        leg([s * 0.17, 0.56, -0.46], [s * 0.26, 0.38, -0.7], [s * 0.22, 0.02, -0.5], 0.075, fur);
        if (boar) { limb(body, [s * 0.1, 0.52, 0.88], [s * 0.27, 0.56, 1.08], 0.045, BONE, 0.6); spike(body, [s * 0.27, 0.56, 1.08], [s * 0.2, 0.82, 1.1], 0.03); }
      }
      limb(body, [0, 0.6, -0.6], [0.06, 0.78, -0.95], 0.04, fur, 0.5); limb(body, [0.06, 0.78, -0.95], [0.02, 0.62, -1.2], 0.02, BONE, 0.2);
      lump(body, 0.11, wet(GORE), 0.14, 0.6, -0.14, 0.5, 1, 1.4);
      c.height = 1.2; if (pet) c.crown = [1.04, 0.4, 0.5];
    } else if (kind === 'spider' || kind === 'scorpion' || kind === 'tyrant') {   // something wearing a skull, on too many legs
      const sand = kind !== 'spider', shell = sand ? (kind === 'tyrant' ? '#5a2a14' : '#7a6448') : '#141018';
      lump(body, 0.3, shell, 0, 0.5, 0.06, 1.1, 0.75, 1.15); lump(body, 0.4, shell, 0, 0.6, -0.44, 1, sand ? 0.7 : 1, 1.2);
      skull(body, 0, 0.56, 0.42, 0.19, BONE, sand ? '#ffb000' : '#ff1020');
      for (const s of [-1, 1]) { eye(body, s * 0.19, 0.72, 0.28, 0.03); spike(body, [s * 0.09, 0.4, 0.55], [s * 0.04, 0.12, 0.78], 0.045); }
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) leg([s * 0.26, 0.5, 0.24 - i * 0.22], [s * (0.72 + (i % 2) * 0.1), 1.02, 0.34 - i * 0.3], [s * 0.98, 0.02, 0.56 - i * 0.42], 0.05, sand ? shell : BONE);
      if (sand) {
        let at = [0, 0.66, -0.8];
        for (const to of [[0, 1.02, -1.02], [0, 1.4, -0.92], [0, 1.56, -0.56], [0, 1.45, -0.24]]) { limb(body, at, to, 0.09, shell, 0.85); lump(body, 0.11, shell, ...to); spike(body, to, [0, to[1] + 0.18, to[2] - 0.08], 0.035); at = to; }
        spike(body, at, [0, 1.02, 0.12], 0.1, '#d8cfae'); part(body, ball(0.05, 8), glow('#a8ff30'), 0, 1.04, 0.1);
        for (const s of [-1, 1]) { limb(body, [s * 0.28, 0.45, 0.24], [s * 0.66, 0.5, 0.6], 0.09, shell); spike(body, [s * 0.66, 0.54, 0.6], [s * 0.42, 0.56, 1.04], 0.09); spike(body, [s * 0.66, 0.44, 0.6], [s * 0.4, 0.36, 0.98], 0.07); }
      } else for (const [x, y, z, r] of [[-.16, .95, -.4, .09], [.18, .9, -.55, .11], [.02, .98, -.66, .07], [.22, .82, -.26, .06]]) { lump(body, r, wet('#c8c0a0'), x, y, z); part(body, ball(r * 0.35, 6), glow('#300808'), x, y + r * 0.8, z); }
      c.height = sand ? 1.6 : 1.25;
    } else if (kind === 'bat' || kind === 'imp' || kind === 'drake' || kind === 'dragon') {   // flayed things on torn wings
      const long = kind === 'drake' || kind === 'dragon', y = long ? 0.95 : 1.1, hide = own(kind === 'bat' ? '#2a1a20' : kind === 'imp' ? '#5a0c0c' : '#3a1410');
      lump(body, 0.2, hide, 0, y, 0, 0.9, 1.2, long ? 1.5 : 1); ribs(body, y - 0.02, 0.1, 0.17, 3, 0.09);
      part(body, ball(0.07, 8), glow('#ff5a10'), 0, y, 0.04);
      limb(body, [0, y + 0.15, 0.14], [0, y + 0.42, 0.38], 0.08, hide);
      skull(body, 0, y + 0.48, 0.45, long ? 0.18 : 0.15, kind === 'drake' ? '#9a8a70' : BONE, '#ffd000');
      limb(body, [0, y + 0.36, 0.5], [0, y + 0.2, 0.68], 0.05, BONE, 0.4);
      for (const s of [-1, 1]) {
        limb(body, [s * 0.09, y + 0.58, 0.42], [s * 0.24, y + 0.82, 0.24], 0.05, HIDE, 0.7); spike(body, [s * 0.24, y + 0.82, 0.24], [s * 0.22, y + 0.98, 0.36], 0.035);
        wing(0.14, y + 0.2, -0.06, s, kind === 'bat' ? '#3a1c24' : '#4a1008', long ? 1.25 : 1);
        leg([s * 0.12, y - 0.18, 0], [s * 0.22, y - 0.42, 0.12], [s * 0.18, y - 0.7, 0.06], 0.045, hide);
      }
      let at = [0, y - 0.1, -0.24];
      for (let i = 0; i < (long ? 5 : 3); i++) { const to = [Math.sin(i * 1.4) * 0.12, y - 0.2 - i * 0.07, -0.48 - i * 0.24]; limb(body, at, to, 0.08 - i * 0.012, hide, 0.8); spike(body, to, [to[0], to[1] + 0.16, to[2] - 0.08], 0.028); at = to; }
      c.height = y + 0.95; c.move = 'fly'; if (kind === 'dragon') c.crown = [1.75, 0.42, 0.4];
      if (kind === 'drake') { c.scale = 2.1; c.height *= 2.1; }
    } else if (kind === 'golem') {   // several people, stitched into one
      for (const [x, y, z, r, col] of [[0, 1.0, 0, .46, '#6a5a52'], [-.28, 1.34, -.04, .3, '#7a4440'], [.3, 1.3, .02, .28, '#5a5a48'], [0, .66, 0, .34, '#4a3230']]) lump(body, r, col, x, y, z);
      ribs(body, 1.02, 0.36, 0.3, 2, 0.14); c.ember = part(body, ball(0.14, 10), glow('#ff4a10'), 0, 1.0, 0.38);
      for (let i = 0; i < 9; i++) { const x = -0.34 + i * 0.085, y = 1.28 + Math.sin(i) * 0.06; limb(body, [x - 0.04, y - 0.07, 0.42], [x + 0.04, y + 0.07, 0.42], 0.012, VOID, 1); }
      skull(body, -0.05, 1.72, 0.18, 0.17); skull(body, 0.36, 1.58, 0.1, 0.11, '#8a7a60', '#80ff60'); lump(body, 0.13, PALLOR, -0.4, 1.56, 0.14); maw(body, -0.4, 1.54, 0.24, 0.07, 0.05, 4);
      for (const s of [-1, 1]) { limb(body, [s * 0.5, 1.36, 0], [s * 0.86, 0.94, 0.14], 0.17, '#6a5a52'); limb(body, [s * 0.86, 0.94, 0.14], [s * 0.92, 0.3, 0.34], 0.2, '#7a4440', 1.2); for (const d of [-1, 0, 1]) spike(body, [s * 0.92 + d * 0.11, 0.28, 0.4], [s * 0.92 + d * 0.15, 0.02, 0.6], 0.05); leg([s * 0.24, 0.6, 0], [s * 0.34, 0.34, 0.06], [s * 0.32, 0.04, 0.08], 0.15, '#4a3230'); }
      for (const [x, z] of [[-.3, -.3], [.14, -.38], [.4, -.2]]) spike(body, [x, 1.3, z * 0.5], [x * 1.4, 1.95, z * 1.6], 0.06, '#3a3a40');
      c.height = 2.15;
    } else if (kind === 'treant') {   // the tree they used for hangings
      const bark = '#171011';
      limb(body, [0, 0.1, 0], [0.08, 1.5, -0.04], 0.5, bark, 0.66); limb(body, [0.08, 1.5, -0.04], [-0.1, 2.7, 0], 0.33, bark);
      for (let i = 0; i < 6; i++) { const a = i * 1.05; limb(body, [0, 0.35, 0], [Math.cos(a) * 0.95, 0.02, Math.sin(a) * 0.95], 0.17, bark, 0.15); }
      for (const [s, y, out, up] of [[-1, 1.75, 1.5, 2.3], [1, 1.95, 1.55, 2.45], [-1, 2.35, 0.9, 3.35], [1, 2.55, 0.75, 3.5]]) {
        limb(body, [0, y, 0], [s * out, up, 0.1], 0.17, bark, 0.35);
        for (const d of [-1, 0, 1]) limb(body, [s * out, up, 0.1], [s * (out + 0.28 + d * 0.1), up + 0.22 + d * 0.2, 0.1 + d * 0.16], 0.045, bark, 0.1);
      }
      for (const [x, y, z] of [[-1.15, 2.05, 0.12], [1.3, 2.2, 0.08], [0.55, 2.9, 0.2]]) { limb(body, [x, y, z], [x, y - 0.5, z], 0.012, '#8a7a50', 1); lump(body, 0.13, '#8a8270', x, y - 0.62, z, 0.9, 1.15, 0.9); limb(body, [x, y - 0.72, z], [x, y - 1.25, z], 0.15, '#6a6252', 0.35); }
      for (const s of [-1, 1]) eye(body, s * 0.17, 1.82, 0.34, 0.08, '#ffb020');
      maw(body, 0.02, 1.28, 0.4, 0.22, 0.3, 7);
      c.height = 3.5;
    } else if (kind === 'wisp' || kind === 'frostwisp') {   // a skull that never stopped screaming
      const flame = kind === 'wisp' ? own('#3aff9a') : '#7ac8ff';
      skull(body, 0, 0.98, 0, 0.21, BONE, flame); maw(body, 0, 0.76, 0.16, 0.1, 0.11, 5);
      for (let i = 0; i < 6; i++) lump(body, 0.065 - i * 0.007, BONE, Math.sin(i * 1.1) * 0.06, 0.66 - i * 0.09, -0.05 - i * 0.06);
      part(body, ball(0.44, 12), new T3.MeshBasicMaterial({ color: flame, transparent: true, opacity: 0.16, depthWrite: false }), 0, 0.95, 0).castShadow = false;
      for (let i = 0; i < 5; i++) { const m = part(body, cone(0.07, 0.3, 5), glow(flame), 0, 0.85, 0); m.castShadow = false; c.legs.push(m); }
      c.height = 1.45; c.move = 'float'; if (kind === 'wisp') c.crown = [1.2, 0, 0.45];
    } else if (kind === 'owl') {   // a carrion bird with a bare skull
      const fur = own('#1c181c');
      lump(body, 0.27, fur, 0, 0.96, -0.02, 0.9, 1.2, 1.1); skull(body, 0, 1.34, 0.14, 0.16, BONE, '#ff2a12');
      spike(body, [0, 1.28, 0.26], [0, 1.1, 0.52], 0.06, '#8a7a50');
      for (let i = 0; i < 6; i++) spike(body, [(i - 2.5) * 0.07, 0.82, -0.2], [(i - 2.5) * 0.11, 0.42, -0.52], 0.045, fur);
      for (const s of [-1, 1]) { wing(0.2, 1.06, -0.02, s, '#141014', 0.7); leg([s * 0.1, 0.74, 0], [s * 0.13, 0.6, 0.05], [s * 0.12, 0.46, 0.04], 0.025, '#8a7a50'); }
      c.height = 1.7; c.move = 'fly'; c.crown = [1.54, 0.14, 0.45];
    } else if (kind === 'horse' || kind === 'goat') {   // a dead mount that still answers to you
      const goat = kind === 'goat', coat = goat ? '#141012' : '#221a1a', h = goat ? 0.5 : 0.66;
      lump(body, 0.3, coat, 0, h + 0.22, 0.24, 0.95, 1, 1.2); lump(body, 0.24, coat, 0, h + 0.2, -0.46, 0.95, 1, 1.1);
      limb(body, [0, h + 0.36, 0.1], [0, h + 0.32, -0.4], 0.06, BONE, 1); ribs(body, h + 0.18, 0.08, 0.25, 4, 0.12);
      for (const s of [-1, 1]) for (const z of [0.34, -0.48]) leg([s * 0.22, h + 0.14, z], [s * 0.26, h * 0.52, z + (z > 0 ? 0.04 : -0.14)], [s * 0.24, 0.02, z], 0.09, coat);
      limb(body, [0, h + 0.34, 0.46], [0, h + 0.86, 0.7], 0.16, coat);
      skull(body, 0, h + 0.94, 0.78, 0.17); limb(body, [0, h + 0.9, 0.86], [0, h + 0.66, 1.12], 0.11, BONE, 0.6);
      for (let i = 0; i < 6; i++) { const y = h + 0.94 - i * 0.09, z = 0.6 - i * 0.07; spike(body, [0, y, z], [0, y + 0.24, z - 0.22], 0.05, goat ? HIDE : '#7a1008'); }
      for (const s of [-1, 1]) if (goat) { limb(body, [s * 0.1, h + 1.08, 0.74], [s * 0.34, h + 1.36, 0.54], 0.065, '#3a3430'); spike(body, [s * 0.34, h + 1.36, 0.54], [s * 0.54, h + 1.14, 0.62], 0.04, '#3a3430'); } else spike(body, [s * 0.1, h + 1.06, 0.72], [s * 0.17, h + 1.34, 0.62], 0.05, coat);
      for (let i = 0; i < 4; i++) spike(body, [(i - 1.5) * 0.05, h + 0.34, -0.68], [(i - 1.5) * 0.1, h - 0.3, -0.95], 0.045, HIDE);
      part(body, block(0.54, 0.1, 0.46), '#3a0c10', 0, h + 0.52, -0.1);
      c.height = h + 1.4; c.saddle = h + 0.62;
    } else if (kind === 'shark') {
      lump(body, 0.36, '#3a4448', 0, 0.14, -0.05, 0.8, 0.75, 2.1); lump(body, 0.28, '#8a8880', 0, 0.03, 0.05, 0.72, 0.55, 1.9);
      spike(body, [0, 0.3, -0.1], [0, 0.95, -0.4], 0.2, '#2a3236'); const tail = paw(); tail.position.set(0, 0.16, -0.75); spike(tail, [0, 0, 0], [0, 0.55, -0.4], 0.12, '#2a3236');
      for (const s of [-1, 1]) spike(body, [s * 0.2, 0.08, 0.15], [s * 0.78, -0.02, -0.2], 0.1, '#2a3236');
      maw(body, 0, 0.1, 0.62, 0.22, 0.15, 9); for (const s of [-1, 1]) eye(body, s * 0.2, 0.27, 0.56, 0.035); ribs(body, 0.14, -0.1, 0.3, 2, 0.18);
      c.height = 1; c.move = 'swim';
    } else if (kind === 'serpent') {
      for (let i = 0; i < 8; i++) { const z = 0.5 - i * 0.32, y = 0.14 + Math.abs(Math.sin(i * 1.15)) * 0.46, r = 0.22 - i * 0.02; lump(body, r, i % 2 ? '#1c2a26' : '#243630', 0, y, z); spike(body, [0, y + r * 0.6, z], [0, y + r * 2.6, z - r], r * 0.35); }
      limb(body, [0, 0.2, 0.55], [0, 1.1, 0.82], 0.22, '#1c2a26');
      skull(body, 0, 1.22, 0.96, 0.24, BONE, '#c8ff30'); maw(body, 0, 0.96, 1.08, 0.16, 0.14, 7);
      for (const s of [-1, 1]) spike(body, [s * 0.18, 1.36, 0.86], [s * 0.46, 1.66, 0.5], 0.07);
      c.height = 1.95; c.move = 'swim';
    } else if (kind === 'kraken') {
      lump(body, 0.85, wet('#2a1424'), 0, 0.95, -0.1, 1, 1.25, 1); lump(body, 0.55, wet('#381a30'), 0, 1.85, -0.28);
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.39, t = paw(); t.position.set(Math.cos(a) * 0.75, 0.3, Math.sin(a) * 0.75); let at = [0, 0, 0]; for (let j = 1; j < 7; j++) { const to = [Math.cos(a) * j * 0.27, Math.sin(j * 0.8) * 0.5, Math.sin(a) * j * 0.27]; limb(t, at, to, 0.22 - j * 0.028, wet('#2a1424'), 0.75); lump(t, 0.05, '#c8b8a0', to[0], to[1] - 0.12 + j * 0.01, to[2]); at = to; } }
      for (const [x, y, r] of [[-.42, 1.35, .13], [.34, 1.5, .09], [.55, 1.05, .07], [-.14, 1.72, .06], [.08, 2.02, .1], [-.5, .88, .06]]) { const z = 0.74 - Math.max(0, y - 1.2) * 0.42; lump(body, r, '#d8d0a8', x, y, z); part(body, ball(r * 0.45, 8), glow('#400000'), x, y, z + r * 0.85).scale.set(0.4, 1.3, 0.6); }
      maw(body, 0, 0.82, 0.68, 0.46, 0.32, 11);
      c.height = 2.7; c.move = 'swim';
    } else {   // the Maw: all mouth, and it remembers everyone it has eaten
      lump(body, 0.95, wet('#3a1a1c'), 0, 0.85, -0.1, 1.15, 0.92, 1);
      for (const [x, y, z, r] of [[-.7, 1.2, -.3, .36], [.66, 1.35, -.2, .32], [.1, 1.62, -.4, .38], [-.3, 1.55, .1, .24]]) lump(body, r, wet(RAW), x, y, z);
      maw(body, 0, 0.78, 0.76, 0.66, 0.46, 13); maw(body, 0, 0.72, 0.82, 0.34, 0.22, 9);
      for (const [x, y, z, r] of [[-.56, 1.4, .56, .11], [.46, 1.52, .5, .085], [.14, 1.66, .46, .055], [-.2, 1.7, .4, .07], [.72, 1.18, .5, .05], [-.82, 1.04, .44, .045]]) eye(body, x, y, z, r, '#ffd020');
      for (let i = 0; i < 9; i++) { const x = -0.6 + i * 0.15; spike(body, [x, 1.56 - Math.abs(x) * 0.5, -0.5], [x * 1.5, 2.25 - Math.abs(x), -0.85], 0.07); }
      for (const s of [-1, 1]) { leg([s * 0.8, 0.8, 0.2], [s * 1.35, 1.0, 0.4], [s * 1.3, 0.03, 0.85], 0.16, PALLOR); leg([s * 0.8, 0.6, -0.5], [s * 1.25, 0.5, -0.7], [s * 1.0, 0.03, -0.95], 0.14, MEAT); }
      limb(body, [0, 0.5, 0.9], [0.16, 0.05, 1.6], 0.14, wet('#8a2038'), 0.25);
      c.ember = part(body, ball(0.11, 8), glow('#ff3010'), 0, 0.74, 0.9); c.height = 2.2;
    }
    if (kind === 'tyrant') { c.scale = 2.3; c.height *= 2.3; }
    body.scale.setScalar(c.scale || 1);
    Smooth.flesh(root);
    return c;
  }
  function animate(c, t, id, moving, attack, dying) {
    t = Math.floor(t * 7) / 7; if (Math.sin(t * 1.7 + id * 5) > 0.82) t += Math.sin(t * 61) * 0.25;
    const b = c.body, s = c.scale || 1;
    b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); b.scale.setScalar(s);
    if (c.head) {
      const fit = Math.max(0, Math.sin(t * 2.3 + id * 7) - 0.62) * 2.6;
      c.head.rotation.set(Math.sin(t * 19 + id) * 0.2 * fit, Math.sin(t * 27 + id * 3) * 0.35 * fit, Math.sin(t * 0.8 + id) * 0.34 + Math.sin(t * 31) * 0.3 * fit);
      c.jaw.rotation.x = Math.max(0, Math.sin(t * 33 + id)) * 0.3 * (fit + (moving ? 0.8 : 0)) + (attack > 0 ? 0.6 : 0);
    }
    if (c.move === 'rake') {   // a scrabbling gallop, hands and feet out of step
      c.legs.forEach((l, i) => l.rotation.x = moving ? Math.sin(t * 17 + i * 2.2) * 0.75 : Math.sin(t * 41 + i) * (Math.sin(t * 1.9 + id + i) > 0.9 ? 0.09 : 0));
      b.position.y = moving ? Math.abs(Math.sin(t * 17)) * 0.09 : Math.sin(t * 9 + id) * 0.008;
      if (moving) b.rotation.z = Math.sin(t * 8.5 + id) * 0.09;
    }
    for (const { w, s: side } of c.wings) w.rotation.z = side * Math.sin(t * (moving ? 14 : 8) + id) * 0.6;
    if (c.move === 'float') {
      b.position.y = Math.sin(t * 2.4 + id) * 0.14;
      c.legs.forEach((m, i) => { const a = t * 2.6 + i * 1.26; m.position.set(Math.cos(a) * 0.48, 0.85 + Math.sin(a * 1.7) * 0.2, Math.sin(a) * 0.48); });
    } else if (c.move === 'swim') {
      b.position.y = Math.sin(t * 2 + id) * 0.07; b.rotation.y = Math.sin(t * (moving ? 6 : 2.2) + id) * 0.08;
      c.legs.forEach((l, i) => { l.rotation.y = Math.sin(t * 5 + i) * 0.22; l.rotation.x = Math.sin(t * 2 + i * 1.7) * 0.14; });
    } else if (c.move === 'fly') b.position.y = Math.sin(t * 3 + id) * 0.12;
    else if (c.move === 'walk') {
      c.legs.forEach((l, i) => l.rotation.x = moving ? Math.sin(t * 12 + (i % 2) * Math.PI + (i >> 1) * 1.6) * 0.6 : 0);
      b.position.y = moving ? Math.abs(Math.sin(t * 12)) * 0.05 : Math.sin(t * 2.5 + id) * 0.02;
    } else {
      const speed = moving ? 11 : 3, hop = Math.abs(Math.sin(t * speed / 2 + id));
      b.position.y = moving ? hop * 0.28 : 0;
      const squash = moving ? (hop < 0.3 ? (0.3 - hop) * 0.6 : 0) : Math.sin(t * 3 + id) * 0.04;
      b.scale.set((1 + squash) * s, (1 - squash) * s, (1 + squash) * s);
    }
    if (attack > 0) { const k = Math.sin(attack * Math.PI); b.position.z = k * 0.45; b.rotation.x = k * 0.35; }
    if (dying > 0) { b.scale.multiplyScalar(Math.max(0.01, 1 - dying)); b.rotation.z = dying * 2.5; }
  }

  // ---------- things you use and build ----------
  let flames = new Map(), rings = new Map();
  // nothing grows here: what you cut for wood is the split, pale shell of a tree
  function mushroom(cap, spot, size) {
    const g = new T3.Group(), top = new T3.Group();
    part(g, tube(0.17, 0.27, 0.34), '#57504a', 0, 0.17, 0);
    part(g, tube(0.15, 0.15, 0.02), glow('#000000'), 0, 0.345, 0);
    for (const [a, h, lean] of [[0.4, 1.0, 0.18], [2.3, 0.62, -0.3], [4.4, 0.8, 0.34]]) part(top, cone(0.085, h, 6), cap, Math.cos(a) * 0.11, 0.3 + h / 2, Math.sin(a) * 0.11).rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean);
    part(top, tube(0.014, 0.03, 0.55, 5), spot, 0.26, 0.86, 0).rotation.z = -1;
    g.add(top); g.scale.setScalar(size); return { root: g, hide: top, height: 1.4 * size };
  }
  function rock(ore, shine) {
    const g = new T3.Group(), bits = new T3.Group();
    g.add(prop('rock_single_A', 0.6));
    for (const [x, y, z, r] of [[-0.18, 0.55, 0.14, 0.14], [0.2, 0.46, 0.2, 0.11], [0.05, 0.62, -0.1, 0.12]]) {
      const m = part(bits, gemGeo(r), mat(ore, { emissive: ore, emissiveIntensity: shine }), x, y, z); m.rotation.set(x * 4, y * 3, 0); m.scale.y = 1.7;
    }
    g.add(bits); return { root: g, hide: bits, height: 0.9 };
  }
  function fire(g, o, x, y, z, h, col) { const f = part(g, cone(0.14, h, 7), glow(col), x, y + h / 2, z); f.castShadow = false; flames.set(f, { h, y, phase: o.id + x * 30 }); }
  function craft(big) {
    const g = new T3.Group(), wood = '#9a6438', dark = '#6b4426';
    const w = big ? 1.7 : 0.82, len = big ? 3.4 : 1.5;
    part(g, block(w, 0.14, len), dark, 0, 0.02, 0);
    for (const s of [-1, 1]) part(g, block(0.12, big ? 0.5 : 0.28, len), wood, s * w / 2, big ? 0.3 : 0.18, 0);
    part(g, block(w, big ? 0.5 : 0.28, 0.12), wood, 0, big ? 0.3 : 0.18, -len / 2);
    const bow = part(g, cone(w * 0.72, big ? 1.1 : 0.6, 4), wood, 0, big ? 0.28 : 0.16, len / 2 + (big ? 0.5 : 0.27)); bow.rotation.set(Math.PI / 2, Math.PI / 4, 0); bow.scale.z = big ? 0.4 : 0.3;
    if (big) {
      part(g, tube(0.09, 0.11, 3.2), dark, 0, 1.6, 0.2);
      const sail = part(g, keep('sail', () => { const p = new T3.PlaneGeometry(2.1, 1.7, 8, 4), a = p.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.cos(a.getX(i) * 1.35) * 0.34); p.computeVertexNormals(); return p; }), mat('#f4ecd8', { side: T3.DoubleSide }), 0, 2.05, 0.24);
      sail.userData.sail = true;
      part(g, block(0.62, 0.34, 0.04), '#b0302c', 0.34, 3.25, 0.2);
      for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) part(g, tube(0.04, 0.04, 0.3), dark, s * 0.86, 0.66, i * 0.6);
    } else for (const s of [-1, 1]) part(g, block(0.9, 0.06, 0.12), '#c89a5a', s * 0.62, 0.34, 0).rotation.z = -s * 0.32;
    return g;
  }
  function furniture(g, f) {
    const wood = '#8a5a30', pale = '#c89a5a';
    const legs = (w, h, d) => { for (const x of [-1, 1]) for (const z of [-1, 1]) part(g, block(0.08, h, 0.08), wood, x * w, h / 2, z * d); };
    if (f === 'table') { legs(0.34, 0.5, 0.34); part(g, block(0.9, 0.09, 0.9), pale, 0, 0.54, 0); part(g, tube(0.08, 0.06, 0.14), '#d8dde4', 0.16, 0.66, -0.1); part(g, ball(0.1, 10), '#e0742a', -0.18, 0.66, 0.14); }
    else if (f === 'chair') { legs(0.2, 0.34, 0.2); part(g, block(0.52, 0.08, 0.52), pale, 0, 0.38, 0); part(g, block(0.52, 0.56, 0.08), wood, 0, 0.68, -0.24); }
    else if (f === 'rug') { for (const [r, col, y] of [[1.5, '#a83a4a', 0.012], [1.15, '#e8c060', 0.016], [0.85, '#3a6a8a', 0.02]]) part(g, tube(r, r, 0.012, 28), col, 0, y, 0).scale.z = 0.66; }
    else if (f === 'bookshelf') { part(g, block(0.95, 1.5, 0.36), wood, 0, 0.75, -0.2); for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) part(g, block(0.11, 0.28 + (i % 3) * 0.04, 0.2), ['#c4483a', '#3a6ea8', '#4f8a3e', '#e8c060', '#8a52c4', '#d8d2c4'][(i + row * 2) % 6], -0.32 + i * 0.128, 0.3 + row * 0.42, -0.08); }
    else if (f === 'plant') { part(g, tube(0.22, 0.16, 0.34, 10), '#c0562c', 0, 0.17, 0); for (let i = 0; i < 7; i++) part(g, ball(0.17, 10), i % 2 ? '#4f8a3e' : '#6aab4c', Math.cos(i * 2.4) * 0.17, 0.5 + (i % 3) * 0.14, Math.sin(i * 2.4) * 0.17); }
    else if (f === 'lamp') { part(g, tube(0.18, 0.2, 0.06, 12), '#4a4f58', 0, 0.03, 0); part(g, tube(0.035, 0.035, 1.1), '#4a4f58', 0, 0.6, 0); part(g, tube(0.14, 0.27, 0.3, 14), glow('#ffe2a0'), 0, 1.24, 0); }
    else if (f === 'sofa') { part(g, block(1.2, 0.32, 0.62), '#3a6a8a', 0, 0.24, 0); part(g, block(1.2, 0.5, 0.18), '#326080', 0, 0.62, -0.26); for (const s of [-1, 1]) { part(g, block(0.18, 0.3, 0.62), '#326080', s * 0.6, 0.52, 0); part(g, ball(0.18, 10), '#e8c060', s * 0.3, 0.48, -0.08).scale.z = 0.5; } }
    else if (f === 'trophy') { part(g, block(0.5, 0.6, 0.5), '#8b929a', 0, 0.3, 0); part(g, tube(0.06, 0.1, 0.18), shiny('#ffd23f'), 0, 0.69, 0); part(g, tube(0.24, 0.1, 0.34, 12), shiny('#ffd23f'), 0, 0.95, 0); for (const s of [-1, 1]) part(g, ring(0.11, 0.028), shiny('#ffd23f'), s * 0.24, 0.98, 0); }
    else if (f === 'aquarium') { part(g, block(0.9, 0.4, 0.45), wood, 0, 0.2, 0); part(g, block(0.84, 0.5, 0.4), mat('#8ad8ff', { transparent: true, opacity: 0.42 }), 0, 0.66, 0); for (const [x, y, col] of [[-0.2, 0.62, '#ff8a3a'], [0.18, 0.76, '#ffd23f'], [0.02, 0.54, '#ff5a7a']]) { part(g, ball(0.07, 8), col, x, y, 0).scale.x = 1.4; part(g, cone(0.05, 0.1, 4), col, x - 0.13, y, 0).rotation.z = -Math.PI / 2; } }
    else if (f === 'barrel') g.add(prop('barrel', 0.9));
  }
  function thing(o) {
    const k = o.kind, g = new T3.Group();
    if (o.built === 'wall') { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) part(g, block(0.49, 0.33, 0.96), (i + j) % 2 ? '#8b929a' : '#777e88', (j - 0.5) * 0.5, 0.17 + i * 0.34, 0); part(g, block(1.04, 0.12, 1.02), '#9aa1aa', 0, 1.08, 0); return { root: g, height: 1.2 }; }
    if (o.built === 'fence') { for (const x of [-0.42, 0, 0.42]) part(g, block(0.11, 0.75, 0.11), '#8a5a30', x, 0.37, 0); for (const y of [0.3, 0.58]) part(g, block(1, 0.09, 0.07), '#a2703c', 0, y, 0); g.rotation.y = o.turn * Math.PI / 2; return { root: g, height: 0.8 }; }
    if (o.built === 'torch') { part(g, tube(0.05, 0.07, 1.1), '#6b4a2e', 0, 0.55, 0); part(g, tube(0.1, 0.07, 0.14), '#4a4f58', 0, 1.14, 0); fire(g, o, 0, 1.18, 0, 0.32, '#ffb347'); return { root: g, height: 1.5, light: '#ff9a40' }; }
    if (k === 'door') {   // a mat and a little lamp mark the way in
      part(g, block(0.8, 0.05, 0.55), '#8a5a30', 0, 0.03, 0); part(g, block(0.66, 0.06, 0.42), '#2a1412', 0, 0.035, 0);
      part(g, tube(0.035, 0.045, 0.85), '#4a4f58', 0.52, 0.42, 0); part(g, ball(0.11, 10), glow('#ffd27a'), 0.52, 0.92, 0);
      return { root: g, height: 1.1, light: '#ffb347' };
    }
    if (k === 'boat' || k === 'ship') {
      const big = k === 'ship', hull = craft(big);
      hull.position.y = big ? -0.05 : -0.12; g.add(hull);
      return { root: g, height: big ? 3.4 : 0.8 };
    }
    if (k === 'horse' || k === 'goat') { const c = creature(k); c.root.scale.setScalar(1.2); c.height *= 1.2; c.beast = true; return c; }
    if (k.startsWith('h_')) { herb(g, k.slice(2)); return { root: g, height: 0.6, hide: g }; }
    if (k === 'cauldron') {
      part(g, ball(0.42, 16), '#2e2a34', 0, 0.42, 0).scale.y = 0.86; part(g, ring(0.34, 0.05), '#4a4452', 0, 0.68, 0).rotation.x = Math.PI / 2; part(g, tube(0.31, 0.31, 0.03, 20), glow('#7aff9a'), 0, 0.69, 0);
      for (const [x, z, r] of [[0.1, 0.06, 0.07], [-0.12, -0.04, 0.05], [0.02, -0.14, 0.04]]) part(g, ball(r, 8), glow('#baffc8'), x, 0.75, z);
      for (const s of [-1, 1]) part(g, block(0.09, 0.18, 0.09), '#2e2a34', s * 0.24, 0.09, 0);
      fire(g, o, 0, 0.02, 0.36, 0.16, '#ffb347'); return { root: g, height: 1, light: '#6aff9a' };
    }
    if (k === 'furn') { furniture(g, o.f); g.rotation.y = (o.turn || 0) * Math.PI / 2; return { root: g, height: 1 }; }
    const floor = geo => { const m = part(g, geo, glow('#0c0a12'), 0, 0.03, 0); m.scale.y = 0.05; m.castShadow = false; return m; };
    if (k === 'portal') {   // a door frame standing on its own, with nothing behind it
      const col = o.to.type === 'home' ? '#c8d8cc' : { frost: '#d0e0ee', ember: '#b86a50', gloom: '#8a7a9a', fungal: '#c0c49a' }[o.to.theme] || '#c8d8cc';
      for (const x of [-0.56, 0.56]) part(g, block(0.14, 2.3, 0.18), '#4a4038', x, 1.15, 0);
      part(g, block(1.42, 0.16, 0.22), '#4a4038', 0, 2.36, 0);
      part(g, block(0.98, 2.2, 0.02), glow('#000000'), 0, 1.12, -0.03).castShadow = false;
      part(g, block(0.04, 2.2, 0.01), glow(col), -0.47, 1.12, 0).castShadow = false;   // light down one edge, as from a door left ajar
      part(g, ball(0.045, 8), '#a89c84', 0.36, 1.05, 0.04);
      return { root: g, height: 2.5, light: col };
    }
    if (k === 'cave') {
      floor(ball(0.62, 16));
      for (const [x, y, z, r] of [[-.72, .3, -.1, .42], [.72, .3, -.1, .42], [-.55, .9, -.25, .36], [.55, .9, -.25, .36], [0, 1.25, -.3, .46], [0, .5, -.62, .6]]) part(g, rockGeo(r), '#6a6470', x, y, z).rotation.set(x, y * 3, z);
      for (const s of [-1, 1]) fire(g, o, s * 0.62, 0.55, 0.35, 0.26, '#ffb347');
      return { root: g, height: 1.8, light: '#ff9a40' };
    }
    if (k === 'stairs') {
      floor(block(1.1, 1, 1.1));
      for (let i = 0; i < 4; i++) part(g, block(0.9, 0.09, 0.2), i % 2 ? '#8b929a' : '#777e88', 0, 0.2 - i * 0.05, 0.34 - i * 0.22);
      for (const s of [-1, 1]) { part(g, tube(0.08, 0.1, 0.9), '#5d656e', s * 0.6, 0.45, 0.5); fire(g, o, s * 0.6, 0.9, 0.5, 0.3, '#8ad8ff'); }
      return { root: g, height: 1.3, light: '#8ad8ff' };
    }
    if (k === 'ladder') {
      for (const x of [-0.3, 0.3]) part(g, block(0.1, 2.4, 0.1), '#a2703c', x, 1.2, 0);
      for (let i = 0; i < 7; i++) part(g, block(0.6, 0.07, 0.08), '#8a5a30', 0, 0.3 + i * 0.32, 0);
      return { root: g, height: 2.5 };
    }
    if (k === 'hoard') {
      part(g, block(0.7, 0.34, 0.46), '#7a3f5c', 0, 0.17, 0); part(g, tube(0.23, 0.23, 0.7, 12), '#8a4a6c', 0, 0.34, 0).rotation.z = Math.PI / 2;
      for (const x of [-0.24, 0.24]) part(g, block(0.07, 0.6, 0.48), '#ffcf6b', x, 0.29, 0);
      for (let i = 0; i < 6; i++) part(g, ball(0.07, 8), shiny('#ffd23f'), Math.cos(i * 2.1) * 0.5, 0.05, Math.sin(i * 2.1) * 0.42);
      return { root: g, height: 0.9 };
    }
    if (k === 'build') { g.add(prop(o.m, o.size)); g.rotation.y = o.turn * Math.PI / 2; return { root: g, height: o.size }; }
    if (k === 'bed') { part(g, block(0.8, 0.22, 1.1), '#8a5a30', 0, 0.14, 0); part(g, block(0.74, 0.14, 0.78), '#c4483a', 0, 0.3, 0.13); part(g, block(0.6, 0.14, 0.24), '#f4efe2', 0, 0.31, -0.38); part(g, block(0.84, 0.55, 0.1), '#6b4a2e', 0, 0.3, -0.58); return { root: g, height: 0.7 }; }
    if (k === 'captree') return mushroom('#4a0c12', '#200000', 1.05);
    if (k === 'irontree') return mushroom('#2a1c2c', '#400018', 1.3);
    if (k === 'pine' || k === 'elder') {
      const tree = prop(k === 'pine' ? 'tree_pine_orange_large' : 'tree_single_B', k === 'pine' ? 3 : 3.2); g.add(tree);
      if (k === 'elder') for (let i = 0; i < 5; i++) part(tree, gemGeo(0.11), glow('#d8ff90'), Math.cos(i * 1.3) * 0.7, 1.6 + (i % 3) * 0.45, Math.sin(i * 1.3) * 0.7);
      const stump = part(g, tube(0.16, 0.2, 0.25), '#8a5a30', 0, 0.12, 0);
      return { root: g, hide: tree, stump, height: 2.4 };
    }
    const ORE = { rustrock: ['#e0763a', 0.25], moonrock: ['#a9dcff', 0.5], starrock: ['#c48bff', 0.7], sunrock: ['#ffcf30', 0.7], emberrock: ['#ff4a20', 0.9] };
    if (ORE[k]) return rock(...ORE[k]);
    if (k === 'ripple' || k === 'eelpool' || k === 'pikepool') {
      const col = { ripple: '#e2f6ff', eelpool: '#d6ff74', pikepool: '#ffd27a' }[k];
      for (let i = 0; i < 3; i++) {
        const m = new T3.Mesh(keep('ripple', () => new T3.RingGeometry(0.34, 0.4, 24)), new T3.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, side: T3.DoubleSide }));
        m.rotation.x = -Math.PI / 2; m.position.y = -0.1; g.add(m); rings.set(m, i / 3 + o.id * 0.3);
      }
      return { root: g, height: 0.3 };
    }
    if (k === 'anvil') { part(g, tube(0.22, 0.28, 0.35), '#6b4a2e', 0, 0.18, 0); part(g, block(0.5, 0.14, 0.3), '#5d656e', 0, 0.42, 0); part(g, block(0.8, 0.16, 0.34), '#9aa4ae', 0, 0.56, 0); part(g, cone(0.16, 0.32, 8), '#9aa4ae', 0.54, 0.56, 0).rotation.z = -Math.PI / 2; return { root: g, height: 1 }; }
    if (k === 'hearth') {
      for (let i = 0; i < 9; i++) part(g, rockGeo(0.13), '#80858c', Math.cos(i * 0.7) * 0.36, 0.08, Math.sin(i * 0.7) * 0.36);
      for (let i = 0; i < 3; i++) part(g, tube(0.05, 0.05, 0.6, 6), '#6b4a2e', 0, 0.1, 0).rotation.set(Math.PI / 2, 0, i * 1.05);
      for (const [x, z, col, h] of [[0, 0, '#ffd25a', 0.55], [0.14, 0.05, '#ff7a35', 0.4], [-0.12, -0.08, '#ff9a3a', 0.45]]) fire(g, o, x, 0.1, z, h, col);
      return { root: g, height: 1, light: '#ff9a40' };
    }
    if (k === 'chest') { part(g, block(0.7, 0.36, 0.48), '#8a5a30', 0, 0.18, 0); part(g, tube(0.24, 0.24, 0.7, 12), '#a26c3a', 0, 0.36, 0).rotation.z = Math.PI / 2; for (const x of [-0.25, 0.25]) part(g, block(0.06, 0.62, 0.5), '#ffcf6b', x, 0.3, 0); part(g, block(0.12, 0.16, 0.06), '#ffcf6b', 0, 0.34, 0.25); return { root: g, height: 0.8 }; }
    if (k === 'board') { for (const x of [-0.4, 0.4]) part(g, tube(0.06, 0.06, 1.2), '#6b4a2e', x, 0.6, 0); part(g, block(1, 0.62, 0.08), '#a2703c', 0, 0.92, 0); for (const [x, y] of [[-.25, 1], [.05, .84], [.27, 1.02]]) part(g, block(0.2, 0.26, 0.03), '#f4efe2', x, y, 0.06); part(g, block(1.14, 0.1, 0.2), '#7a3f5c', 0, 1.3, 0); return { root: g, height: 1.4 }; }
    if (k === 'lantern') {
      part(g, tube(0.35, 0.45, 0.3, 8), '#6d747c', 0, 0.15, 0); part(g, tube(0.11, 0.14, 1.9, 8), '#3a3128', 0, 1.2, 0);
      const glass = part(g, block(0.6, 0.55, 0.6), mat('#1c1214'), 0, 2.4, 0);
      skull(g, 0, 2.4, 0.22, 0.22, '#6a6258', '#301008');
      part(g, cone(0.58, 0.45, 4), '#3a3128', 0, 2.9, 0).rotation.y = Math.PI / 4; part(g, block(0.7, 0.1, 0.7), '#3a3128', 0, 2.08, 0);
      return { root: g, height: 3, glass };
    }
    return { root: g, height: 1 };
  }

  const NPC = {
    isolde: { model: 'Mage', height: 1.5, plain: false, people: 'elf', body: 'female', hair: 'long', hairColor: '#e8e8ee', face: M.cleanFace({ ...M.FACES.heart, eyes: 'big', eyeColor: '#7a48c0', mouthStyle: 'lips', extra: 'glasses', skin: '#ffdcbc' }) },
    bram: { model: 'Knight', height: 1.65, plain: false, people: 'human', hair: 'crew', hairColor: '#6b4a2e', beard: 'full', face: M.cleanFace({ ...M.FACES.square, extra: 'scar', noseStyle: 'long', smile: 0, browTilt: 0.5, browThick: 0.8, skin: '#e0a878' }) },
    wizard: { model: 'Mage', height: 1.55, plain: false, people: 'human', hair: 'long', hairColor: '#eef0f4', beard: 'long', head: 'wizardhat', dye: '#7a4ac0', face: M.cleanFace({ ...M.FACES.round, extra: 'glasses', eyeColor: '#2f8a4a', smile: 0.6, browThick: 1 }) },
    pottle: { model: 'Barbarian', height: 1.25, plain: false, people: 'gnome', body: 'female', hair: 'buns', hairColor: '#c0562c', face: M.cleanFace({ ...M.FACES.round, eyes: 'round', mouthStyle: 'grin', extra: 'freckles', noseStyle: 'round' }) },
    trader: { model: 'Barbarian', height: 1.4, people: 'human', hair: 'none', beard: true, hairColor: '#e8e8ee', face: M.cleanFace({ ...M.FACES.strong, noseStyle: 'round', nose: 0.6, skin: '#c08050', browThick: 1 }) },
    tinker: { model: 'Rogue', height: 1.1, people: 'gnome', hair: 'tuft', hairColor: '#c0562c', beard: true, dye: '#ffe28a', head: 'bluecap' },
    mayor: { model: 'Mage', height: 1.2, people: 'gnome', hair: 'long', hairColor: '#e8e8ee', beard: true, dye: '#ff9a9a', head: 'redcap' },
    elfsmith: { model: 'Rogue', height: 1.65, people: 'elf', hair: 'long', hairColor: '#e8d9a0', dye: '#b4ffa0' },
    sage: { model: 'Mage', height: 1.7, people: 'elf', hair: 'long', hairColor: '#e8e8ee', dye: '#9ab8ff', head: 'flowers' },
    carpenter: { model: 'Barbarian', height: 1.45, people: 'gnome', hair: 'crew', hairColor: '#c0562c', beard: 'braided', dye: '#ffe28a', head: 'strawhat' },
    bandit: { model: 'Rogue_Hooded', height: 1.35, plain: false, people: 'human', sack: true, face: M.cleanFace({ eyes: 'sharp', extra: 'paint', smile: -0.6, browTilt: 1, skin: '#e0a878', eyeColor: '#2f8a4a' }) },
    chief: { model: 'Barbarian', height: 1.9, plain: false, people: 'human', sack: true, hair: 'none', hairColor: '#8a1f2b', beard: 'forked', face: M.cleanFace({ ...M.FACES.strong, eyes: 'sharp', extra: 'patch', mouthStyle: 'grin', browTilt: 1, browThick: 1, skin: '#c08050' }) },
    skel: { model: 'Skeleton_Warrior', height: 1.45, plain: false }, skelmage: { model: 'Skeleton_Mage', height: 1.45, plain: false },
    mummy: { model: 'Skeleton_Minion', height: 1.55, plain: false, dye: '#e8cf8a' },
    darkelf: { model: 'Rogue', height: 1.62, people: 'elf', hair: 'long', hairColor: '#d8d0f0', dye: '#8a6ad8', face: M.cleanFace({ eyes: 'sharp', eyeColor: '#7a48c0', smile: -0.4, browTilt: 0.9, skin: '#b9c4ff' }) },
    boneking: { model: 'Skeleton_Warrior', height: 2.7, plain: false, head: 'goldcrown' },
  };
  const HANDS = { carpenter: 'woodaxe', isolde: 'twigstaff', bram: 'rustblade', chief: 'rustaxe', skelmage: 'moonstaff', mummy: 'sunblade', darkelf: 'starbow', boneking: 'starblade', sage: 'starstaff', tinker: 'woodaxe' };

  const noise = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  // your companion, in the colour, hat and size you chose
  function makePal(look) {
    const kind = look.pal, size = 1 + 0.35 * (look.palSize || 0), dyed = look.palColor !== '#ffffff', hatId = look.palHat && look.palHat !== 'none' ? look.palHat : null;
    if (kind === 'none') return null;
    if (kind === 'gnome' || kind === 'elf') {
      const p = character({ model: 'Rogue', height: (kind === 'gnome' ? 1.1 : 1.55) * size, people: kind, hair: kind === 'elf' ? 'long' : 'tuft', hairColor: '#e8d9a0', beard: kind === 'gnome', dye: dyed ? look.palColor : '#4a5a3a', undead: true, seed: 6, face: M.cleanFace({ eyes: 'big', mouthStyle: 'grin', eyeColor: '#2f6fd0' }) });
      p.wear({ head: hatId || null });
      return p;
    }
    const p = creature(kind, look.palColor);
    p.root.scale.setScalar((['fox', 'cat', 'dog'].includes(kind) ? 0.82 : 0.85) * size);
    if (hatId && p.crown) { const [y, z, k] = p.crown, h = hat(M.ITEMS[hatId]); h.position.set(0, y, z); h.scale.multiplyScalar(k); p.body.add(h); }
    ink(p.root);
    return p;
  }
  function makeActor(o) {
    let a;
    if (o.kind === 'folk') {
      a = character(folkLook(o.people, o.seed));
            if (o.seed % 4 === 1) a.hold(['trainsword', 'shortbow', 'twigstaff', 'woodaxe'][(o.seed >> 2) % 4]);
    } else if (M.BEASTS[o.kind]) { a = rake(M.BEASTS[o.kind].look); a.root.scale.setScalar(1.15); a.height *= 1.15; }
    else if (NPC[o.kind]) {
      const npc = NPC[o.kind];
      a = character({ ...npc, height: npc.height * GROWN * (o.kind === 'chief' ? 1.15 : 1), undead: !npc.model.startsWith('Skeleton') && !npc.sack, seed: o.id, eyed: !!npc.face, face: npc.face && { ...npc.face, skin: PICK(DEAD_SKIN, o.id) } });
      a.wear({});
      a.hold(HANDS[o.kind] || (o.kind === 'bandit' || o.kind === 'skel' ? (o.id % 2 ? 'trainsword' : 'axe') : null));
    }
    else a = thing(o);
    if (M.BEASTS[o.kind] || o.kind === 'horse' || o.kind === 'goat') ink(a.root);
    if (a.person || M.BEASTS[o.kind]) overOutline(a);
    a.o = o; a.kind = o.kind; a.attack = -9; a.died = -9; a.face = ['isolde', 'bram', 'mayor', 'sage', 'tinker', 'elfsmith'].includes(o.kind) ? 0 : noise(o.x, o.y) * 6;
    a.root.position.set(o.x + 0.5, 0, o.y + 0.5);
    if (a.person || M.BEASTS[o.kind]) a.root.rotation.y = a.face;
    scene.add(a.root);
    return a;
  }

  // ---------- land ----------
  const TINT = { grass: '#4a4a36', path: '#6a564a', water: '#2a0a0e', bog: '#313a1e', stone: '#585660', wall: '#3c383e', snow: '#9aa2b0', dirt: '#44302a', floor: '#4a2e22', sand: '#7a6248', ash: '#2c2224', lava: '#ff3a08', void: '#08060a' };
  let state, land, stamp;
  const CHUNK = 16;
  // the elf woods in the north-east get their own cooler green
  const tintAt = (S, x, y, k) => S.zone.type === 'home' && k === 'grass' && x > 112 && x < 200 && y < 50 ? '#33443c' : TINT[k] || TINT.void;
  // a few blades of grass as one shape, standing on the ground
  const tuft = (height, wide) => keep('tuft' + height, () => {
    const pos = [];
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4, r = i ? 0.09 : 0, x = Math.cos(a) * r, z = Math.sin(a) * r, h = height * (1 - i * 0.11), dx = Math.cos(a + 1.6) * wide, dz = Math.sin(a + 1.6) * wide;
      pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + Math.cos(a) * h * 0.3, h, z + Math.sin(a) * h * 0.3);
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T3.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => [0, 1, 0]).flat(), 3));
    return g;
  });
  let kit;   // materials every chunk shares
  function makeKit() {
    // a spatter lying flat, and a broken bone
    const pool = keep('pool', () => { const s = new T3.Shape(); for (let i = 0; i <= 22; i++) { const a = i / 22 * Math.PI * 2, r = 0.24 + 0.19 * Math.abs(Math.sin(i * 2.7) * Math.cos(i * 1.3)); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new T3.ShapeGeometry(s).rotateX(-Math.PI / 2); });
    const shard = keep('shard', () => new T3.CylinderGeometry(0.02, 0.028, 0.34, 5).rotateZ(Math.PI / 2));
    const gore = new T3.MeshPhongMaterial({ color: '#3c0306', transparent: true, opacity: 0.9, shininess: 90, specular: '#5a2020', polygonOffset: true, polygonOffsetFactor: -2 });
    const blade = col => FX.sway(new T3.MeshLambertMaterial({ color: col, side: T3.DoubleSide }));
    return {
      ground: FX.grain(new T3.MeshLambertMaterial({ vertexColors: true })),
      water: FX.water(new T3.MeshPhongMaterial({ color: '#3a070c', transparent: true, opacity: 0.88, shininess: 110, specular: '#7a3038' })),
      lava: FX.lava(new T3.MeshBasicMaterial({ color: '#ff6a1c' })),
      // what, colour, on which ground, how thickly, how high, sways
      scatter: [
        [tuft(0.2, 0.045), blade('#6a6456'), 'grass', 0.05, 0], [tuft(0.34, 0.03), blade('#58524a'), 'grass', 0.008, 0],
        [rockGeo(0.07), mat('#77726c'), 'path', 0.03, 0.02], [rockGeo(0.07), mat('#77726c'), 'stone', 0.04, 0.02],
        [tuft(0.5, 0.03), blade('#55503e'), 'bog', 0.07, 0], [rockGeo(0.06), mat('#b8bcc0'), 'snow', 0.03, 0.02], [rockGeo(0.09), mat('#3a302e'), 'ash', 0.04, 0.03],
      ],
    };
  }
  // past the edge of a land the country carries on: woods, hills, mountains and water, the same every visit
  const bounds = S => S.zone.type === 'realm' ? [230, 170] : [M.W, M.H];
  const outside = (S, x, y) => { const [w, h] = bounds(S); return x < 0 || y < 0 || x >= w || y >= h; };
  const smooth = (x, y, size) => { const i = Math.floor(x / size), j = Math.floor(y / size), a = x / size - i, b = y / size - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (noise(i, j) * (1 - u) + noise(i + 1, j) * u) * (1 - v) + (noise(i, j + 1) * (1 - u) + noise(i + 1, j + 1) * u) * v; };
  const REALM_GROUND = { frost: 'snow', ember: 'ash', gloom: 'dirt', fungal: 'bog' };
  function kindAt(S, x, y) {
    if (!outside(S, x, y)) return S.map[y][x];
    if (['deep', 'inside', 'house'].includes(S.zone.type)) return 'void';
    const [w, h] = bounds(S), i = Math.max(0, Math.min(w - 1, x)), j = Math.max(0, Math.min(h - 1, y)), far = Math.max(Math.abs(x - i), Math.abs(y - j));
    const edge = S.map[j][i], ground = S.zone.type === 'realm' ? REALM_GROUND[S.zone.theme] : ['water', 'wall', 'path', 'lava', 'void'].includes(edge) ? 'grass' : edge;
    if (edge === 'water' && far < 30) return 'water';
    if (far > 4 && smooth(x + 500, y + 500, 22) < 0.27) return S.zone.theme === 'ember' ? 'lava' : 'water';
    return ground;
  }
  // trees and peaks standing on the land beyond
  const WILDWOOD = {
    grass: [['tree_single_A', 2.6], ['tree_single_B', 3], ['tree_single_A', 3.4], ['rock_single_B', 1]], dirt: [['tree_single_B', 2.6], ['tree_dead_medium', 2.2], ['rock_single_C', 1.3]],
    snow: [['tree_pine_yellow_large', 3], ['tree_pine_yellow_large', 2.4], ['rock_single_C', 1.4]], ash: [['tree_dead_large', 3], ['rock_single_C', 1.7]], sand: [['rock_single_C', 1.5], ['rock_single_B', 1], ['tree_dead_medium', 2]],
    bog: [['tree_dead_large', 2.8], ['tree_dead_medium', 2.2], ['tree_single_B', 2.4]], stone: [['rock_single_C', 1.6], ['rock_single_B', 1.1], ['tree_dead_medium', 2]],
  };
  const PEAKS = { snow: ['mountain_C', 'mountain_B'], ash: ['mountain_B'], sand: ['mountain_B'], grass: ['mountain_A_grass_trees', 'hills_A_trees', 'mountain_C'], dirt: ['mountain_B', 'hills_A_trees'] };
  function beyond(S, bx, by) {
    const out = [];
    for (let y = by; y < by + CHUNK; y += 3) for (let x = bx; x < bx + CHUNK; x += 3) {
      const i = x + Math.floor(noise(x, y + 3) * 2), j = y + Math.floor(noise(x + 5, y) * 2);
      if (!outside(S, i, j)) continue;
      const k = kindAt(S, i, j); if (!WILDWOOD[k]) continue;
      const [w, h] = bounds(S), far = Math.max(-i, -j, i - w + 1, j - h + 1), roll = noise(i * 3, j * 7);
      if (far > 5 && smooth(i, j, 17) > 0.56) { if (roll < 0.55) { const list = PEAKS[k] || PEAKS.dirt; out.push({ m: list[Math.floor(noise(i, j * 3) * list.length)], x: i, y: j, size: 3 + noise(j, i) * 3.5, turn: Math.floor(roll * 9) % 4 }); } continue; }
      if (roll > (far < 3 ? 0.2 : 0.3)) continue;
      const [m, size] = S.zone.theme === 'fungal' && roll < 0.35 ? ['shroomhouse', 2.8] : WILDWOOD[k][Math.floor(noise(i * 5, j) * WILDWOOD[k].length)];
      out.push({ m, x: i, y: j, size: size * (0.8 + noise(j * 3, i) * 0.5), turn: Math.floor(roll * 17) % 4 });
    }
    return out;
  }
  // what hangs on the walls of a room, and the boards underfoot
  function dressRoom(S, group, bx, by, ex, ey) {
    const r = S.room, mid = r.x + (r.w >> 1), wood = '#7a4e2c', homely = S.zone.type === 'house' || S.zone.room === 'home';
    for (let y = Math.max(by, r.y); y < Math.min(ey, r.y + r.h); y++) for (let x = Math.max(bx, r.x); x < Math.min(ex, r.x + r.w); x++) {
      const back = y === r.y, side = x === r.x || x === r.x + r.w - 1, front = y === r.y + r.h - 1;
      if (S.map[y][x] !== 'wall') {
        if (S.map[y][x] === 'floor') { for (const d of [0.02, 0.52]) part(group, block(1, 0.006, 0.02), '#8a5c36', x + 0.5, 0.004, y + d); part(group, block(0.02, 0.006, 0.5), '#8a5c36', x + ((x * 7 + y * 3) % 5) / 5 + 0.1, 0.004, y + 0.27); }
        continue;
      }
      if (front) continue;
      const tall = 1.15;
      part(group, block(1.04, 0.1, 1.04), wood, x + 0.5, tall, y + 0.5);
      if (back && side) { part(group, block(0.2, 1.3, 0.2), wood, x === r.x ? x + 0.95 : x + 0.05, 0.65, y + 0.98); continue; }
      const at = new T3.Group();
      if (back) at.position.set(x + 0.5, 0, y + 1.01); else { at.position.set(x === r.x ? x + 1.01 : x - 0.01, 0, y + 0.5); at.rotation.y = x === r.x ? Math.PI / 2 : -Math.PI / 2; }
      group.add(at);
      part(at, block(1, 0.34, 0.03), '#9a6b42', 0, 0.17, 0); part(at, block(1, 0.05, 0.05), wood, 0, 0.36, 0);
      const spot = back ? x - mid : y - r.y;
      if (((spot % 4) + 4) % 4 === 2) {   // a window, lit by day and dark by night
        part(at, block(0.74, 0.58, 0.04), wood, 0, 0.74, 0); part(at, block(0.62, 0.46, 0.05), glow('#bfe4ff'), 0, 0.74, 0); part(at, block(0.04, 0.46, 0.07), wood, 0, 0.74, 0); part(at, block(0.62, 0.04, 0.07), wood, 0, 0.74, 0);
        if (homely) { for (const s of [-1, 1]) part(at, block(0.14, 0.62, 0.08), '#b83a4a', s * 0.36, 0.74, 0.02); part(at, block(0.9, 0.08, 0.1), '#b83a4a', 0, 1.07, 0.02); part(at, block(0.6, 0.08, 0.14), wood, 0, 0.45, 0.04); for (let i = -2; i <= 2; i++) part(at, ball(0.05, 8), ['#ff8a5a', '#ffd23f', '#f4a7d8'][(i + 2) % 3], i * 0.11, 0.53, 0.07); }
      } else if (((spot % 4) + 4) % 4 === 0) {
        const kind = Math.abs(x * 5 + y * 3) % 3;
        if (kind === 0) { part(at, block(0.56, 0.44, 0.04), '#c89a40', 0, 0.76, 0); part(at, block(0.46, 0.34, 0.05), '#8fc3dd', 0, 0.76, 0); part(at, block(0.46, 0.13, 0.06), '#5f9c42', 0, 0.655, 0); part(at, ball(0.055, 8), glow('#ffe27a'), 0.11, 0.84, 0.03).scale.z = 0.3; }
        else if (kind === 1) { part(at, block(0.8, 0.05, 0.2), wood, 0, 0.62, 0.08); for (const [px, col, h] of [[-0.25, '#e0742a', 0.18], [-0.05, '#3a6ea8', 0.24], [0.2, '#d8d2c4', 0.13]]) part(at, tube(0.06, 0.08, h, 10), col, px, 0.65 + h / 2, 0.1); }
        else { part(at, tube(0.03, 0.03, 0.2, 6), '#4a4f58', 0, 0.76, 0.04); part(at, ball(0.085, 10), glow('#ffd27a'), 0, 0.91, 0.06); }
      }
    }
  }
  function buildChunk(S, cxn, cyn, scenery) {
    const group = new T3.Group(), own = [], bx = cxn * CHUNK, by = cyn * CHUNK, ex = bx + CHUNK, ey = by + CHUNK;
    const c = new T3.Color(), cache = new Map();
    const corner = (x, y) => {   // corners are shared, so neighbouring ground blends
      const key = y * 4096 + x;
      if (cache.has(key)) return cache.get(key);
      let r = 0, gr = 0, b = 0, h = 0;
      for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        const i = x + dx, j = y + dy, k = kindAt(S, i, j); c.set(tintAt(S, i, j, k)); r += c.r; gr += c.g; b += c.b; h += k === 'water' || k === 'lava' ? -0.3 : k === 'bog' ? -0.04 : 0;
      }
      let wet = 0;
      for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (kindAt(S, x + dx, y + dy) === 'water') wet++;
      if (wet > 0 && wet < 4) { c.set('#2a1a16'); const mix = 0.72; r = r * (1 - mix) + c.r * 4 * mix; gr = gr * (1 - mix) + c.g * 4 * mix; b = b * (1 - mix) + c.b * 4 * mix; }
      const shade = 0.93 + noise(x, y) * 0.14, out = [h / 4, r / 4 * shade, gr / 4 * shade, b / 4 * shade];
      cache.set(key, out); return out;
    };
    const mine = geo => { own.push(geo); return geo; };
    const flat = (pos, material, height) => {
      const geo = mine(new T3.BufferGeometry()); geo.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
      const m = new T3.Mesh(geo, material); m.position.y = height; group.add(m);
    };
    const pos = [], col = [], uv = [], water = [], lava = [], walls = [], rock = [];
    for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) {
      const k = kindAt(S, x, y);
      if (k === 'void') { if (S.zone.type === 'deep') rock.push([x, y]); continue; }
      for (const [i, j] of [[x, y], [x, y + 1], [x + 1, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) { const [h, r, gr, b] = corner(i, j); pos.push(i, h, j); col.push(r, gr, b); uv.push(i / 7, j / 7); }
      const touches = kind => [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]].some(([a, b]) => kindAt(S, x + a, y + b) === kind);
      const quad = [x, 0, y, x, 0, y + 1, x + 1, 0, y, x + 1, 0, y, x, 0, y + 1, x + 1, 0, y + 1];
      if (touches('water')) water.push(...quad);
      if (touches('lava')) lava.push(...quad);
      if (k === 'wall') walls.push([x, y]);
      else if (k === 'water' && noise(x * 9, y * 4) < 0.05) {
        const lily = noise(x, y * 7) < 0.5, p = prop(lily ? 'waterlily_A' : 'waterplant_A', lily ? 0.12 : 0.6);
        p.position.set(x + 0.5, -0.16, y + 0.5); group.add(p);
      }
    }
    if (pos.length) {
      const geo = mine(new T3.BufferGeometry());
      geo.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T3.Float32BufferAttribute(col, 3)); geo.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      const mesh = new T3.Mesh(geo, kit.ground); mesh.receiveShadow = true; group.add(mesh);
    }
    if (water.length) flat(water, kit.water, -0.14);
    if (lava.length) flat(lava, kit.lava, -0.16);
    const d = new T3.Object3D(), matrix = new T3.Matrix4();
    // many copies of one shape, culled by the chunk they are in
    const bunch = (shape, material, list, place) => {
      const geo = mine(shape.clone());
      geo.boundingSphere = new T3.Sphere(V3(bx + CHUNK / 2, 1, by + CHUNK / 2), CHUNK + 2);
      const mesh = new T3.InstancedMesh(geo, material, list.length);
      list.forEach((item, i) => mesh.setMatrixAt(i, place(item, i)));
      mesh.receiveShadow = true; group.add(mesh); return mesh;
    };
    const indoors = S.zone.type === 'inside' || S.zone.type === 'house';
    // the near wall of a room is left low so that you can see in
    if (walls.length) bunch(block(1, 1.2, 1), mat(S.zone.type === 'deep' ? '#4a4452' : indoors ? (S.zone.type === 'house' || S.zone.room === 'home' ? '#e6d2ac' : S.zone.room === 'church' || S.zone.room === 'tower' ? '#b8b4c4' : '#c9a877') : '#8b929a'), walls, ([x, y]) => { const front = indoors && y === S.room.y + S.room.h - 1; d.position.set(x + 0.5, front ? -0.35 : indoors ? 0.55 : 0.3 + noise(x, y) * 0.5, y + 0.5); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); return d.matrix; }).castShadow = true;
    // underground, the dark between the rooms is solid rock
    if (rock.length) bunch(block(1, 1.2, 1), mat('#241f2c'), rock, ([x, y]) => { d.position.set(x + 0.5, 0.25 + smooth(x, y, 4) * 0.9 + noise(x, y) * 0.3, y + 0.5); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); return d.matrix; });
    if (indoors) dressRoom(S, group, bx, by, ex, ey);
    kit.scatter.forEach(([shape, material, on, each, height], which) => {
      const at = [];
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) if (kindAt(S, x, y) === on)
        for (let n = 0; n < 3; n++) if (noise(x * 3 + n + which * 31, y * 5 - n) < each) at.push([x + noise(x + n, y + which), y + noise(y - n, x + which), noise(x + y, n)]);
      if (at.length) bunch(shape, material, at, ([x, y, r]) => { d.position.set(x, height, y); d.rotation.set(0, r * 7, 0); d.scale.setScalar(0.6 + r * 0.8); d.updateMatrix(); return d.matrix; }).userData.grass = true;
    });
    if (!indoors) for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) {
      const k = kindAt(S, x, y); if (!['grass', 'dirt', 'bog', 'sand', 'ash', 'snow'].includes(k)) continue;
      const r = noise(x * 17.3 + 5, y * 11.9 + 2); if (r > 0.0085) continue;
      const g = dressing(Math.floor(r * 100000) % 5, x + y * 3); g.position.set(x + 0.5, 0, y + 0.5); g.rotation.y = r * 700; group.add(g);
    }
    // all the trees, houses and graves of this chunk, one bunch per kind
    const kinds = new Map();
    for (const o of scenery.concat(beyond(S, bx, by))) (kinds.get(o.m) || kinds.set(o.m, []).get(o.m)).push(o);
    for (const [name, list] of kinds) {
      const model = models[name], tall = model.box.max.y - model.box.min.y;
      model.scene.traverse(src => {
        if (!src.isMesh) return;
        bunch(src.geometry, src.material, list, o => {
          const sc = o.size / tall;
          d.position.set(o.x + 0.5, -model.box.min.y * sc - 0.02, o.y + 0.5); d.rotation.set(0, o.turn * Math.PI / 2, 0); d.scale.setScalar(sc); d.updateMatrix();
          return matrix.multiplyMatrices(d.matrix, src.matrixWorld);
        }).castShadow = true;
      });
    }
    return { group, own };
  }
  function dressing(kind, n) {
    const g = new T3.Group(), wood = '#241a18';
    if (kind === 0) { limb(g, [0, 0, 0], [0.04, 1.35, 0], 0.045, wood); skull(g, 0.04, 1.42, 0.02, 0.14); limb(g, [0.02, 1.2, 0.03], [0.02, 0.75, 0.05], 0.02, '#4a0406', 0.3); }
    else if (kind === 1) { limb(g, [-0.3, 0, 0], [-0.3, 2.1, 0], 0.075, wood); limb(g, [-0.34, 2.05, 0], [0.5, 2.05, 0], 0.06, wood); limb(g, [0.4, 2.05, 0], [0.4, 1.5, 0], 0.012, '#8a7a50', 1); lump(g, 0.13, '#8a8270', 0.4, 1.4, 0, 0.9, 1.15, 0.9); limb(g, [0.4, 1.3, 0], [0.4, 0.62, 0], 0.16, '#5a5244', 0.4); }
    else if (kind === 2) { skull(g, 0.1, 0.1, 0.1, 0.11); skull(g, -0.14, 0.09, -0.05, 0.095, '#a89c80'); skull(g, 0.02, 0.24, -0.02, 0.09); for (let i = 0; i < 6; i++) limb(g, [Math.cos(i) * 0.34, 0.03, Math.sin(i * 2) * 0.3], [Math.cos(i + 2) * 0.3, 0.05, Math.sin(i * 2 + 2.4) * 0.32], 0.024, BONE, 1); }
    else if (kind === 3) { for (let i = 0; i < 6; i++) { const x = Math.cos(i * 2.4) * 0.26, z = Math.sin(i * 2.4) * 0.26, h = 0.1 + (i % 3) * 0.09; part(g, tube(0.035, 0.045, +h.toFixed(2), 6), '#c8bc94', x, h / 2, z); part(g, cone(0.025, 0.09, 5), glow('#ffb040'), x, h + 0.04, z).castShadow = false; } part(g, ring(0.42, 0.014), '#6e0a0c', 0, 0.02, 0).rotation.x = Math.PI / 2; }
    else { limb(g, [0, 0, 0], [0.06, 1.1, 0], 0.07, wood); limb(g, [-0.34, 0.8, 0], [0.42, 0.86, 0], 0.05, wood); lump(g, 0.14, '#6a5a3a', 0.06, 1.2, 0); eye(g, 0.01, 1.22, 0.13, 0.025, '#ffa020'); eye(g, 0.12, 1.22, 0.13, 0.025, '#ffa020'); for (const x of [-0.3, 0.38]) for (let i = 0; i < 3; i++) spike(g, [x, 0.82, 0], [x + (i - 1) * 0.07, 0.5, 0.02], 0.025, '#4a3a20'); }
    return g;
  }
  const chunks = new Map();
  let scenery = new Map();
  function dropChunk(key) {
    const c = chunks.get(key);
    land.remove(c.group);
    c.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    for (const g of c.own) g.dispose();
    chunks.delete(key);
  }
  // start over on a new land: nothing is built until you are near it
  function newLand(S) {
    for (const key of [...chunks.keys()]) dropChunk(key);
    if (land) scene.remove(land);
    land = new T3.Group(); scene.add(land); kit ||= makeKit();
    stamp = S.map;
    scenery = new Map();
    // a new land: forget the wide view of the last one
    for (const o of S.obj) if (o.kind === 'deco') { const key = (o.x / CHUNK | 0) + ',' + (o.y / CHUNK | 0); (scenery.get(key) || scenery.set(key, []).get(key)).push(o); }
  }
  // build what has come into view (a few a frame), forget what you have left behind
  function stream(S, px, pz) {
    const reach = set.reach + Math.max(0, cam.dist - 11) * 0.85, far = reach + CHUNK * 1.6;
    const away = (i, j) => Math.hypot((i + 0.5) * CHUNK - px, (j + 0.5) * CHUNK - pz) - CHUNK * 0.7;
    const wanted = [];
    for (let j = Math.floor((pz - reach) / CHUNK); j <= Math.floor((pz + reach) / CHUNK); j++)
      for (let i = Math.floor((px - reach) / CHUNK); i <= Math.floor((px + reach) / CHUNK); i++)
        if (away(i, j) < reach && !chunks.has(i + ',' + j)) wanted.push([away(i, j), i, j]);
    wanted.sort((a, b) => a[0] - b[0]);
    for (const [dist, i, j] of wanted.slice(0, chunks.size ? 4 : wanted.length)) {
      const c = buildChunk(S, i, j, scenery.get(i + ',' + j) || []);
      chunks.set(i + ',' + j, c); land.add(c.group);
    }
    for (const [key, c] of chunks) {
      const [i, j] = key.split(',').map(Number), gap = away(i, j);
      if (gap > far) { dropChunk(key); continue; }
      c.group.visible = gap < reach;
      for (const o of c.group.children) if (o.userData.grass) o.visible = set.grass && cam.dist < 28;
    }
    scene.fog.near = cam.dist - 1.5; scene.fog.far = cam.dist + 9.5;
  }

  // ---------- so you can always find yourself: a pale shape of you shows through trees and roofs ----------
  const through = new T3.MeshBasicMaterial({ color: '#34322e', depthFunc: T3.GreaterDepth, depthWrite: false });
  function showThrough(a) {
    const meshes = [];
    a.root.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const m of meshes) { const copy = new T3.Mesh(m.geometry, through); copy.renderOrder = 1; m.renderOrder = 2; m.add(copy); }
  }

  // living things paint over your outline, so it only shows through trees, roofs and rocks
  const overOutline = a => a.root.traverse(o => { if (o.isMesh) o.renderOrder = 3; });

  // ---------- the scene's cast ----------
  const actors = new Map(), others = new Map();
  let live = { count: -1, list: [] };
  let steed = null, rideKey = '', me = null, meKey = '', pal = null, palKey = '', marker, pointer, arrow, ghost = null, ghostKey = '';
  const marks = [];
  const lights = [], shots = [], bubbles = new Map();
  const drop = a => { if (!a) return; scene.remove(a.root); a.root.traverse(o => { flames.delete(o); rings.delete(o); }); };

  let watcher = null, watchAt = 25, watchGone = 0;
  function watch(S, t, px, pz, dt) {
    const outdoors = !['inside', 'house'].includes(S.zone.type);
    if (watcher) {
      const { x, z } = watcher.root.position, far = Math.hypot(px - x, pz - z);
      turnTo(watcher.root, Math.atan2(px - x, pz - z), dt * 0.2);
      watcher.mixer.update(dt * 0.05);
      if (!outdoors || far < 7 || far > 30 || t > watchGone) { drop(watcher); watcher = null; watchAt = t + 40 + Math.random() * 80; }
    } else if (outdoors && t > watchAt) {
      // somewhere ahead of you, at the edge of what the fog lets through
      const way = cam.yaw + Math.PI + (Math.random() - 0.5) * 0.9, x = px + Math.sin(way) * 11, z = pz + Math.cos(way) * 11;
      if ((S.map[Math.floor(z)] || [])[Math.floor(x)] && !['water', 'lava', 'void', 'wall'].includes(S.map[Math.floor(z)][Math.floor(x)])) {
        watcher = character({ model: 'Rogue', height: 2.3, people: 'human', hair: 'long', hairColor: '#0c0b0a', dye: '#1a1816', face: M.cleanFace({ skin: '#ffdcbc' }) });
        watcher.root.position.set(x, 0, z); watcher.root.rotation.y = Math.atan2(px - x, pz - z); watcher.play('Idle'); scene.add(watcher.root);
        watchGone = t + 14;
      } else watchAt = t + 3;
    }
  }
  function reset(S) {
    drop(watcher); watcher = null;
    for (const a of actors.values()) drop(a);
    for (const d of drops.splice(0)) scene.remove(d.m); for (const s of stains.splice(0)) scene.remove(s); if (stalker) stalker.visible = false;
    actors.clear(); drop(me); me = null; meKey = ''; if (steed) drop(steed); steed = null; rideKey = ''; drop(pal); pal = null; palKey = '';
    state = S;
    newLand(S);
    live = { count: -1, list: [] };
    drawMapBase(S);
  }
  async function init(S) {
    await load();
    marker = new T3.Mesh(new T3.RingGeometry(0.22, 0.34, 20), new T3.MeshBasicMaterial({ color: '#ffcf6b', side: T3.DoubleSide }));
    marker.rotation.x = -Math.PI / 2; marker.visible = false;
    pointer = new T3.Mesh(cone(0.18, 0.5, 4), glow('#c81a0c')); pointer.rotation.x = Math.PI; pointer.visible = false;
    arrow = new T3.Mesh(cone(0.12, 0.5, 3), glow('#c81a0c')); arrow.visible = false;
    for (let i = 0; i < 2; i++) { const r = new T3.Mesh(ring(0.62, 0.035), new T3.MeshBasicMaterial({ color: '#8a0804', depthTest: false, transparent: true, opacity: 0.55 })); r.rotation.x = Math.PI / 2; r.renderOrder = 5; r.visible = false; marks.push(r); }
    scene.add(marker, pointer, arrow, ...marks);
    for (let i = 0; i < 6; i++) { const l = new T3.PointLight('#ff9a40', 0, 6); scene.add(l); lights.push(l); }   // shared by whatever fires are near
    reset(S);
  }

  // ---------- gore ----------
  const drops = [], stains = [];
  let gory = true, stalker = null, stalk = { next: 20, step: 0, dark: 0, angle: 0, at: [0, 0] };
  const settings = { gore: on => { gory = on; if (!on) { for (const d of drops.splice(0)) scene.remove(d.m); for (const s of stains.splice(0)) scene.remove(s); } } };
  const bloodMat = () => mats.blood ||= new T3.MeshBasicMaterial({ color: '#5a0204' });
  function stain(x, z, r) {
    const m = new T3.Mesh(keep('stain', () => { const s = new T3.Shape(); for (let i = 0; i <= 26; i++) { const a = i / 26 * Math.PI * 2, q = 0.55 + 0.45 * Math.abs(Math.sin(i * 2.1) * Math.cos(i * 0.9)); i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } return new T3.ShapeGeometry(s).rotateX(-Math.PI / 2); }), mats.stain ||= new T3.MeshPhongMaterial({ color: '#480205', shininess: 90, specular: '#4a1818', transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.position.set(x, 0.02 + stains.length % 7 * 0.001, z); m.rotation.y = x * 13 + stains.length; m.scale.setScalar(r); scene.add(m); stains.push(m);
    if (stains.length > 60) scene.remove(stains.shift());
  }
  function spray(x, z, n, force, chunks) {
    if (!gory) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = Math.random() * force, big = chunks && i % 3 === 0;
      const m = new T3.Mesh(big ? rockGeo(0.085) : ball(0.035, 6), big ? (i % 2 ? mats.bone ||= new T3.MeshLambertMaterial({ color: '#c9bd9c' }) : mats.meat ||= new T3.MeshLambertMaterial({ color: '#5a1012' })) : bloodMat());
      m.position.set(x, 0.7 + Math.random() * 0.4, z); scene.add(m);
      drops.push({ m, big, vx: Math.cos(a) * v, vy: 1.2 + Math.random() * force * 1.4, vz: Math.sin(a) * v, rest: 0 });
    }
    while (drops.length > 260) scene.remove(drops.shift().m);
  }
  function fall(dt) {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      if (d.rest) { if ((d.rest += dt) > 12) { scene.remove(d.m); drops.splice(i, 1); } continue; }
      d.vy -= 9 * dt; d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt; d.m.rotation.x += dt * 9;
      if (d.m.position.y > 0.05) continue;
      if (d.big) { d.m.position.y = 0.05; d.rest = dt; } else { if (Math.random() < 0.18) stain(d.m.position.x, d.m.position.z, 0.08 + Math.random() * 0.12); scene.remove(d.m); drops.splice(i, 1); }
    }
  }
  // Something tall. The lantern dies, and each time it comes back it is standing closer.
  function haunt(S, t, dt, px, pz) {
    if (!stalker) {
      stalker = new T3.Group();
      const hide = mat('#0e0c0c'), pale = mat('#8a867c', { emissive: '#1c1b18' });
      const rod = (a, b, r, m = hide) => { limb(stalker, a, b, r, '#000000', 0.55).material = m; };
      for (const s of [-1, 1]) { rod([s * 0.12, 0, 0], [s * 0.09, 1.65, 0], 0.07); rod([s * 0.17, 2.5, 0], [s * 0.3, 1.55, 0.02], 0.045); rod([s * 0.3, 1.55, 0.02], [s * 0.33, 0.5, 0.08], 0.032, pale); for (let i = -2; i <= 2; i++) rod([s * 0.33, 0.5, 0.08], [s * 0.33 + i * 0.045, 0.1, 0.12], 0.012, pale); }
      rod([0, 1.6, 0], [0, 2.62, 0.05], 0.15);
      rod([0, 2.6, 0.05], [0.07, 2.92, 0.12], 0.04, pale);
      const head = part(stalker, ball(0.17, 14), pale, 0.11, 3.08, 0.13); head.scale.set(0.74, 1.35, 0.8); head.rotation.z = -0.45;
      stalker.traverse(o => { o.castShadow = false; }); stalker.visible = false; scene.add(stalker);
    }
    if (S.zone.type === 'house') { stalker.visible = false; return; }
    stalk.next -= dt;
    if (stalk.next <= 0 && t > stalk.dark) {
      stalk.dark = t + 0.7 + Math.random() * 1.2;
      if (stalk.step === 0) stalk.angle = cam.yaw + Math.PI + (Math.random() - 0.5) * 1.6;
      const d = [6.2, 4.1, 1.9][stalk.step];
      stalk.step++;
      if (d === undefined) { stalk.step = 0; stalker.visible = false; stalk.next = 40 + Math.random() * 60; if (api.onSeen) api.onSeen(); }
      else { stalk.at = [px + Math.sin(stalk.angle) * d, pz + Math.cos(stalk.angle) * d]; stalk.next = 5 + Math.random() * 6; stalker.visible = true; if (api.onStalk) api.onStalk(); }
    }
    if (stalker.visible) { stalker.position.set(stalk.at[0], 0, stalk.at[1]); stalker.lookAt(px, 0, pz); }
    if (t < stalk.dark) { lamp.intensity = 0; hemi.intensity *= 0.15; sun.intensity *= 0.15; }
  }

  // things that happened this step, so bodies can act them out
  function event(e, now) {
    const a = e.id !== undefined && actors.get(e.id);
    if (e.type === 'hit' && a) { a.hurt = now; if (e.n) spray(a.root.position.x, a.root.position.z, Math.min(16, 4 + e.n), 1.6); }
    if (e.type === 'die' && a) { const x = a.root.position.x, z = a.root.position.z; spray(x, z, 46, 2.8, true); if (gory) { stain(x, z, 0.75); stain(x + 0.5, z - 0.3, 0.35); } }
    if (e.type === 'hurt' && e.n && state) { const [x, z] = [state.p.x + 0.5, state.p.y + 0.5]; spray(x, z, 10, 1.3); if (gory) stain(x, z, 0.2); }
    if (e.type === 'hurt') { if (a) { a.attack = now; if (a.person) a.play('1H_Melee_Attack_Slice_Diagonal', true); } if (me) me.flinch = now; }
    if (e.type === 'die' && a) { a.died = now; if (a.person) a.play('Death_A', true); }
    if ((e.type === 'level' || e.type === 'win') && me) me.cheer = now;
    if (e.type === 'bubble') bubbles.set(e.id, { text: e.text, born: now });
    if (e.type === 'aggro' && state) { const o = state.obj[e.id]; floats.push({ x: o.x, y: o.y, text: '!', col: '#ff5a4a', born: now }); }
    if (e.type === 'shot') {
      const m = part(scene, e.magic ? ball(0.11, 10) : block(0.04, 0.04, 0.75), e.magic ? glow(e.color) : glow('#ffe8b0'));
      shots.push({ m, from: e.from, to: e.to, born: now });
    }
  }

  // ---------- each frame ----------
  let last = 0, floats = [];
  const turnTo = (obj, angle, dt) => { let d = angle - obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); obj.rotation.y += d * Math.min(1, dt * 12); };
  const lerp = (e, f) => [e.px + (e.x - e.px) * f + 0.5, e.py + (e.y - e.py) * f + 0.5];
  const screen = (x, y, z) => { const v = V3(x, y, z).project(camera); return v.z < 1 ? [(v.x + 1) / 2 * over.width, (1 - v.y) / 2 * over.height] : null; };
  const SWING = { sword: '1H_Melee_Attack_Slice_Diagonal', dagger: '1H_Melee_Attack_Stab', axe: '2H_Melee_Attack_Chop', bow: '2H_Ranged_Shoot', magic: 'Spellcast_Shoot' };
  const swingOf = weaponId => SWING[weaponId && M.ITEMS[weaponId] ? M.ITEMS[weaponId].cls : 'sword'];
  function dress(a, look, p) {
    a.wear({ head: p.head, armor: p.armor, cape: p.cape, shield: p.shield });
    a.hat(look.hat);
  }
  // 0 by day … 1 at midnight
  const darkness = S => { if (S.zone.type === 'inside' || S.zone.type === 'house') return 0.12; if (S.zone.type === 'deep') return 0.75; if (S.zone.theme === 'gloom') return 0.7; const day = (S.time % M.DAY) / M.DAY; return day < 0.05 ? 1 - day / 0.05 : day > 0.68 ? Math.min(1, (day - 0.68) / 0.08) : 0; };

  // ---------- stepping from one land into the next ----------
  const jumper = document.createElement('canvas'), banner = document.createElement('div');
  jumper.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';
  banner.style.cssText = 'position:absolute;left:0;right:0;top:34%;text-align:center;font:700 40px Georgia,serif;color:#c8140c;text-shadow:0 0 18px #600,0 3px 8px #000,0 0 3px #000;pointer-events:none;opacity:0';
  over.after(jumper, banner);
  let was = null, leap = null;   // the land you were in, and the hop you are making
  const LEAP = 1500, mist = jumper.getContext('2d'), shot = document.createElement('canvas');
  // one soft ball of mist, drawn many times over
  const puffOf = rgb => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 6, 64, 64, 64); r.addColorStop(0, `rgba(${rgb},0.95)`); r.addColorStop(0.5, `rgba(${rgb},0.6)`); r.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = r; x.fillRect(0, 0, 128, 128); return c; };
  const PUFFS = { pale: ['70,52,62', '40,30,40', '96,70,76'].map(puffOf), smoke: ['96,92,108', '56,52,70', '140,134,150'].map(puffOf), ember: ['158,96,76', '96,54,50', '214,140,100'].map(puffOf) };
  const hash = n => { const v = Math.sin(n * 91.7) * 43758.5453; return v - Math.floor(v); };
  function roll(now) {
    if (!leap) return;
    const k = (now - leap.born) / LEAP, w = jumper.width, h = jumper.height;
    if (k >= 1) { jumper.style.display = 'none'; return; }
    mist.clearRect(0, 0, w, h);
    // the old land stays until the mist has closed over it
    if (k < 0.45) { mist.globalAlpha = k < 0.3 ? 1 : 1 - (k - 0.3) / 0.15; mist.drawImage(shot, 0, 0); }
    const thick = k < 0.35 ? k / 0.35 : k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45, size = Math.hypot(w, h) / 4.2;
    mist.fillStyle = leap.tone === 'pale' ? '#241a20' : leap.tone === 'ember' ? '#8a5a4a' : '#4a4856';
    if (thick > 0.55) { mist.globalAlpha = (thick - 0.55) * 1.6; mist.fillRect(0, 0, w, h); }
    for (let i = 0; i < 84; i++) {
      const cx = (i % 10 + hash(i)) / 10 * w, cy = (Math.floor(i / 10) % 6 + hash(i + 7)) / 6 * h, out = k < 0.5 ? (0.5 - k) * 0.5 : (k - 0.5) * 1.3;
      const x = cx + (cx - w / 2) * out + Math.sin(now / 420 + i) * size * 0.12 + leap.sx * (k - 0.5) * w * -0.5, y = cy + (cy - h / 2) * out + Math.cos(now / 510 + i * 2) * size * 0.1 + leap.sy * (k - 0.5) * h * -0.5;
      const r = size * (0.45 + hash(i + 3) * 0.65) * (0.6 + thick * 0.5);
      mist.globalAlpha = Math.min(1, thick * 1.15);
      mist.drawImage(PUFFS[leap.tone][i % 7 < 3 ? 0 : i % 7 < 5 ? 1 : 2], x - r, y - r * 0.82, r * 2, r * 1.64);
    }
    mist.globalAlpha = 1;
  }
  function crossover(S, now) {
    const from = was, to = { ...S.zone };
    was = { ...to, s: S };
    if (!from || from.s !== S || JSON.stringify({ ...from, s: 0 }) === JSON.stringify({ ...to, s: 0 }) || !me) return;
    // a last picture of the land being left, while it is still standing
    if (set.post) fine.render(scene, camera, darkness(S)); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
    jumper.width = cv.width; jumper.height = cv.height; jumper.getContext('2d').drawImage(cv, 0, 0);
    const open = z => z.type === 'home' || z.type === 'wild';
    const dx = open(from) && open(to) ? Math.sign((to.x || 0) - (from.x || 0)) : 0, dz = open(from) && open(to) ? Math.sign((to.y || 0) - (from.y || 0)) : 0;
    // which way that is on the screen, however the camera is turned
    let sx = dx * Math.cos(cam.yaw) - dz * Math.sin(cam.yaw), sy = dx * Math.sin(cam.yaw) + dz * Math.cos(cam.yaw);
    const walked = (dx || dz) && Math.abs(to.x || 0) + Math.abs(to.y || 0) + Math.abs(from.x || 0) + Math.abs(from.y || 0) === 1 + 2 * Math.min(Math.abs(to.x || 0) + Math.abs(to.y || 0), Math.abs(from.x || 0) + Math.abs(from.y || 0));
    if (Math.abs(sx) > Math.abs(sy)) { sx = Math.sign(sx); sy = 0; } else { sy = Math.sign(sy); sx = 0; }
    const tone = to.type === 'deep' ? 'smoke' : to.type === 'realm' && to.theme === 'ember' ? 'ember' : 'pale';
    shot.width = jumper.width; shot.height = jumper.height; shot.getContext('2d').drawImage(jumper, 0, 0);
    leap = { born: now, dx: walked ? dx : 0, dz: walked ? dz : 0, sx: walked ? sx : 0, sy: walked ? sy : 0, tone };
    jumper.style.display = 'block';
    banner.textContent = (walked ? sx > 0 ? '➜ ' : sx < 0 ? '⬅ ' : sy > 0 ? '⬇ ' : '⬆ ' : '✦ ') + M.zoneName(S.zone);
    banner.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'scale(1.05)', offset: 0.3 }, { opacity: 1, offset: 0.75 }, { opacity: 0, transform: 'scale(1)' }], { duration: 2100 });
  }

  function draw(S, now, f, hint, friends) {
    if (S !== state || S.map !== stamp) { crossover(S, now); reset(S); }
    const t = now / 1000, dt = Math.max(0, Math.min(0.1, t - last || 0.016)); last = t;
    FX.clock.value = t % 1000;
    const w = cv.clientWidth, h = cv.clientHeight, ratio = Math.min(1, (set.sharp > 1 ? 600 : set.sharp < 1 ? 400 : 480) / (h || 480));
    if (cv.width !== Math.floor(w * ratio) || cv.height !== Math.floor(h * ratio)) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    if (over.width !== w || over.height !== h) { over.width = w; over.height = h; }
    const p = S.p, [px, pz] = lerp(p, f);
    // it drifts round behind you as you walk, never in a hurry, and not when you come back towards it
    if (cam.from) {
      const dx = px - cam.from[0], dz = pz - cam.from[1];
      if (Math.hypot(dx, dz) > 0.002 && Math.hypot(dx, dz) < 1) {
        cam.heading = Math.atan2(dx, dz);
        const turnBy = Math.atan2(Math.sin(cam.heading + Math.PI - cam.yaw), Math.cos(cam.heading + Math.PI - cam.yaw));
        if (Math.abs(turnBy) < 2.4 && performance.now() - cam.held > 2500) cam.yaw += turnBy * Math.min(1, dt * 0.9);
      }
    }
    cam.from = [px, pz];
    cam.real = cam.dist;
    const flat = Math.cos(cam.pitch) * cam.real;
    camera.position.set(px + Math.sin(cam.yaw) * flat, Math.sin(cam.pitch) * cam.real + 0.5, pz + Math.cos(cam.yaw) * flat);
    camera.lookAt(px, 1.15, pz);
    camera.updateMatrixWorld();
    const body = V3(px, 0.75, pz), far = -body.clone().applyMatrix4(camera.matrixWorldInverse).z;
    body.project(camera);
    cut.value.set((body.x + 1) / 2 * cv.width, (body.y + 1) / 2 * cv.height, far, cv.height * 0.23);
    if (Math.abs(camera.near - cam.real * 0.15) > 0.01) { camera.near = cam.real * 0.15; camera.updateProjectionMatrix(); }
    sun.position.set(px + 9, 18, pz + 7); sun.target.position.set(px, 0, pz);
    // the sky follows the land and the hour
    const ground = S.map[p.y][p.x], night = darkness(S);
    const col = new T3.Color(S.zone.type === 'deep' ? '#050204' : S.zone.type === 'inside' || S.zone.type === 'house' ? '#0e0708' : { frost: '#39485a', ember: '#3a0c08', gloom: '#170e22', fungal: '#16200f' }[S.zone.theme] || { dirt: '#221620', bog: '#152014', snow: '#3a4454', ash: '#3a100a', sand: '#4a2a18' }[ground] || '#2e131a');
    // by day a flat white fog that swallows everything; by night, black
    const below = S.zone.type === 'deep', indoors = S.zone.type === 'inside' || S.zone.type === 'house';
    col.set(below ? '#020203' : indoors ? '#0c0b0a' : { frost: '#878f95', ember: '#6a5a55', gloom: '#57545c', fungal: '#666c5c' }[S.zone.theme] || '#7d807c');
    col.lerp(new T3.Color('#030405'), below ? 0 : night * 0.96);
    scene.background.lerp(col, Math.min(1, dt * 1.5)); scene.fog.color.copy(scene.background);
    const dim = below ? 1 : indoors ? 0.6 : night;
    sun.intensity = 0.34 * (1 - dim); hemi.intensity = 0.72 - dim * 0.56;
    stream(S, px, pz);
    const gutter = 1 + Math.sin(t * 13) * 0.04 + Math.sin(t * 31) * 0.03 - (Math.sin(t * 0.7) > 0.995 ? 0.6 : 0), glowing = M.buffed(S, 'glow');
    lamp.position.set(px + Math.sin(cam.yaw) * 0.9, 2.2, pz + Math.cos(cam.yaw) * 0.9); lamp.intensity = (0.35 + dim * 0.55) * gutter; lamp.distance = glowing ? 16 : 7;
    const face = cam.heading === undefined ? cam.yaw + Math.PI : cam.heading;
    torch.position.set(px, 1.5, pz); torch.target.position.set(px + Math.sin(face) * 5, 0.2, pz + Math.cos(face) * 5);
    torch.intensity = (stalk.dark > t ? 0 : dim * (glowing ? 3.2 : 2.4)) * gutter;

    // you
    const look = S.look || M.cleanLook();
    const key = JSON.stringify(look);
    if (key !== meKey) { drop(me); me = character(lookOf(look)); showThrough(me); me.flinch = me.cheer = -9999; scene.add(me.root); meKey = key; }
    // what you are riding or rowing
    const under_ = p.boat ? 'boat' : p.mount || '';
    if (under_ !== rideKey) { if (steed) drop(steed); steed = null; rideKey = under_; if (under_) { if (under_ === 'boat') { const root = new T3.Group(); root.add(craft(false)); root.scale.setScalar(1.35); steed = { root }; } else { steed = creature(under_); steed.root.scale.setScalar(1.2); ink(steed.root); overOutline(steed); } scene.add(steed.root); } }
    const lift = p.boat ? -0.02 : steed ? steed.saddle * 1.2 - 0.34 : 0;
    // the jump itself: up and over from where you came
    const hop = leap ? Math.min(1, (now - leap.born) / LEAP) : 1, air_ = hop < 1 ? Math.sin(hop * Math.PI) * 2.2 : 0, back = hop < 1 ? (1 - hop) * 3.5 : 0;
    roll(now);
    if (hop >= 1) leap = null;
    const jx = leap ? px - leap.dx * back : px, jz = leap ? pz - leap.dz * back : pz;
    me.root.position.set(jx, lift + air_, jz);
    firstPerson(me, steed, jx, jz, lift + air_);
    if (steed) {
      const going = p.x !== p.px || p.y !== p.py;
      steed.root.position.set(jx, (p.boat ? -0.14 + Math.sin(t * 2.2) * 0.03 : 0) + air_, jz); steed.root.rotation.y = me.root.rotation.y;
      if (!p.boat) animate(steed, t, 1, going, 0, 0);
    }
    dress(me, look, p);
    const moving = p.x !== p.px || p.y !== p.py || p.path.length > 0;
    const doing = p.doing && p.doing.until > S.time ? p.doing : null;
    let anim = 'Idle', inHand = p.weapon;
    if (moving) { anim = steed ? 'Idle' : 'Running_A'; if (p.x !== p.px || p.y !== p.py) turnTo(me.root, Math.atan2(p.x - p.px, p.y - p.py), dt); }
    else if (doing) {
      if (doing.x !== undefined) turnTo(me.root, Math.atan2(doing.x + 0.5 - px, doing.y + 0.5 - pz), dt);
      anim = { fight: p.weapon ? swingOf(p.weapon) : 'Unarmed_Melee_Attack_Punch_A', chop: '1H_Melee_Attack_Chop', dig: '2H_Melee_Attack_Chop', forge: '1H_Melee_Attack_Chop', fish: 'Spellcasting', cook: 'Interact', talk: 'Interact' }[doing.what];
      inHand = { fight: p.weapon, chop: 'axe', dig: 'pick', forge: 'hammer', fish: 'rod', cook: null, talk: null }[doing.what];
    } else if (now - me.cheer < 1500) anim = 'Cheer';
    else if (now - me.flinch < 350) anim = 'Hit_A';
    me.hold(inHand || null);
    me.play(anim);
    me.mixer.update(dt);
    // everything you wear is drawn after the see-through shape, so it never paints over you
    me.root.traverse(o => { if (o.isMesh && o.material !== through) o.renderOrder = 2; });

    // your companion
    const wantPal = [look.pal, look.palColor, look.palHat, look.palSize].join();
    if (wantPal !== palKey) {
      drop(pal); pal = null; palKey = wantPal;
      pal = makePal(look);
      if (pal) { overOutline(pal); scene.add(pal.root); }
    }
    if (pal) {
      const q = S.pal, [qx, qz] = lerp(q, f), walking = q.x !== q.px || q.y !== q.py;
      pal.root.position.set(qx, 0, qz);
      turnTo(pal.root, walking ? Math.atan2(q.x - q.px, q.y - q.py) : Math.atan2(px - qx, pz - qz), dt);
      if (pal.person) { pal.play(walking ? 'Running_A' : 'Idle'); pal.mixer.update(dt); } else animate(pal, t, 1, walking, 0, 0);
    }

    // everything else near you
    const fires = [];
    if (S.obj.length !== live.count) live = { count: S.obj.length, list: S.obj.filter(o => o.kind !== 'deco') };
    for (const o of live.list) {
      let a = actors.get(o.id);
      const span = 28 + Math.max(0, cam.dist - 12), near = Math.abs(o.x - p.x) < span && Math.abs(o.y - p.y) < span;
      if (a && (a.kind !== o.kind || Math.abs(o.x - p.x) > span + 15 || Math.abs(o.y - p.y) > span + 15)) { drop(a); actors.delete(o.id); a = null; }
      if (!a) { if (!near || o.kind === 'gone') continue; a = makeActor(o); actors.set(o.id, a); }
      const gone = o.gone > S.time, isBeast = !!M.BEASTS[o.kind], walks = isBeast || o.kind === 'folk';
      const [x, z] = walks ? lerp(o, f) : [o.x + 0.5, o.y + 0.5];
      const dying = isBeast && gone && now - a.died < 1200;
      if (o.swims || o.afloat) a.root.position.y = -0.16;
      a.root.visible = near && !o.indoors && (!isBeast || !gone || dying);
      if (a.hide) { a.hide.visible = !gone; if (a.stump) a.stump.visible = gone; }
      if (o.kind === 'lantern') a.glass.material = S.quest >= 7 ? glow('#ff5a14') : mat('#1c1214');
      if (!a.root.visible) continue;
      if (a.light) fires.push([Math.hypot(x - px, z - pz), x, z, a.light, o.built === 'torch' ? 1.4 : 1]);
      if (o.kind === 'lantern' && S.quest >= 7) fires.push([0, x, z, '#ff4a1a', 2.4]);
      if (!walks && !a.person) continue;
      const walking = walks && !dying && (o.x !== o.px || o.y !== o.py);
      if (!dying) a.root.position.set(x, 0, z);
      let face = a.face;
      if (walking) face = a.face = Math.atan2(o.x - o.px, o.y - o.py);
      else if ((o.angry || (p.target === o.id && !moving)) && !dying) face = a.face = Math.atan2(px - x, pz - z);
      // anything that is not after you stops, and very slowly turns to watch
      const staring = !walking && !dying && !o.angry && Math.hypot(px - x, pz - z) < 17 && o.kind !== 'horse' && o.kind !== 'goat';
      if (staring) face = a.face = Math.atan2(px - x, pz - z);
      turnTo(a.root, face, staring ? dt * 0.07 : dt);
      const still = staring ? 0.12 : 1;
      if (a.person) {
        const busy = (now - a.attack < 800) || dying;
        if (!busy) a.play(walking ? 'Walking_A' : 'Idle');
        a.mixer.update(busy ? dt : dt * still);
        if (a.bones.head && !dying && o.kind !== 'folk') { const jerk = Math.sin(t * 0.9 + o.id * 7); a.bones.head.rotation.z += jerk > 0.93 ? Math.sin(t * 34) * 0.3 + 0.25 : Math.sin(t * 0.6 + o.id) * 0.12; }
      } else animate(a, staring && now - a.attack > 800 ? t * still : t, o.id, walking, Math.max(0, 1 - (now - a.attack) / 400) % 1, dying ? (now - a.died) / 1200 : 0);
      if (a.ember) a.ember.scale.setScalar(1 + Math.sin(t * 4) * 0.2);
    }
    fires.sort((a, b) => a[0] - b[0]);
    lights.forEach((l, i) => {
      const fl = fires[i];
      l.intensity = fl ? (0.7 + night * 0.8) * (fl[4] > 2 ? 1.6 : 1) : 0;
      if (fl) { l.position.set(fl[1], fl[4], fl[2]); l.color.set(fl[3]); l.distance = fl[4] > 2 ? 14 : 5 + night * 2; }
    });

    // other players
    const seen = new Set();
    for (const fr of friends || []) {
      seen.add(fr.id);
      let o = others.get(fr.id);
      const k = JSON.stringify(fr.look);
      if (!o || o.key !== k) { if (o) { drop(o.a); drop(o.steed); } o = { key: k, a: character(lookOf(fr.look)), x: fr.x + 0.5, z: fr.y + 0.5 }; overOutline(o.a); scene.add(o.a.root); others.set(fr.id, o); }
      const tx = fr.x + 0.5, tz = fr.y + 0.5, far = Math.hypot(tx - o.x, tz - o.z);
      if (far > 8) { o.x = tx; o.z = tz; }
      const walking = far > 0.08, step = Math.min(1, dt * 6 / Math.max(far, 0.01));
      if (walking) { turnTo(o.a.root, Math.atan2(tx - o.x, tz - o.z), dt); o.x += (tx - o.x) * step; o.z += (tz - o.z) * step; }
      const on_ = fr.boat ? 'boat' : fr.mount || '';
      if (o.under !== on_) { if (o.steed) drop(o.steed); o.steed = null; o.under = on_; if (on_) { if (on_ === 'boat') { const root = new T3.Group(); root.add(craft(false)); root.scale.setScalar(1.35); o.steed = { root }; } else { o.steed = creature(on_); o.steed.root.scale.setScalar(1.2); } scene.add(o.steed.root); } }
      o.a.root.position.set(o.x, fr.mount ? o.steed.saddle * 1.2 - 0.34 : 0, o.z);
      if (o.steed) { o.steed.root.position.set(o.x, fr.boat ? -0.14 : 0, o.z); o.steed.root.rotation.y = o.a.root.rotation.y; if (!fr.boat) animate(o.steed, t, 1, walking, 0, 0); }
      dress(o.a, fr.look, fr.worn);
      o.a.hold(fr.worn.weapon || null);
      o.a.play(walking ? 'Running_A' : fr.fighting ? swingOf(fr.worn.weapon) : 'Idle'); o.a.mixer.update(dt);
    }
    for (const [id, o] of others) if (!seen.has(id)) { drop(o.a); drop(o.steed); others.delete(id); }

    fall(dt); haunt(S, t, dt, px, pz);
    for (const [flame, { h: tall, y, phase }] of flames) { const k = 1 + Math.sin(t * 11 + phase) * 0.22; flame.scale.set(1 / k, k, 1 / k); flame.position.y = y + tall * k / 2; }
    for (const [m, phase] of rings) { const r = (t * 0.6 + phase) % 1; m.scale.setScalar(0.2 + r); m.material.opacity = 1 - r; }
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i], k = (now - s.born) / 220;
      if (k >= 1) { scene.remove(s.m); shots.splice(i, 1); continue; }
      s.m.position.set(s.from.x + 0.5 + (s.to.x - s.from.x) * k, 0.9, s.from.y + 0.5 + (s.to.y - s.from.y) * k);
      s.m.rotation.y = Math.atan2(s.to.x - s.from.x, s.to.y - s.from.y);
    }

    marker.visible = !!api.mark && p.path.length > 0;
    if (marker.visible) { marker.position.set(api.mark.x + 0.5, 0.06, api.mark.y + 0.5); marker.scale.setScalar(1 + Math.sin(t * 8) * 0.15); }
    // the building you are about to place
    const gk = api.plan ? api.plan.type + api.plan.turn : '';
    if (gk !== ghostKey) {
      drop(ghost);
      ghost = null; ghostKey = gk;
      const b = api.plan && M.BUILDS[api.plan.type];   // "remove" is a plan too, with nothing to preview
      if (b) {
        ghost = thing({ id: 0, kind: b.kind, built: api.plan.type, m: b.m, size: b.size, turn: api.plan.turn, x: 0, y: 0 }); ghost.tint = [];
        ghost.root.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.55; ghost.tint.push(o.material); } flames.delete(o); });
        scene.add(ghost.root);
      }
    }
    if (ghost) {
      ghost.root.visible = api.plan.x !== undefined;
      if (ghost.root.visible) { ghost.root.position.set(api.plan.x + 0.5, 0, api.plan.y + 0.5); for (const m of ghost.tint) if (m.emissive) m.emissive.set(api.plan.ok ? '#1c6a20' : '#8a1810'); }
    }
    // "show me": a bobbing pointer over the target, and an arrow at your feet when it is far
    const target = hint && hint.type !== 'wait' && hint.id !== undefined ? S.obj[hint.id] : null;
    pointer.visible = false; arrow.visible = false;
    if (target) {
      const tx = target.x + 0.5, tz = target.y + 0.5, a = actors.get(target.id);
      pointer.position.set(tx, (a && a.height || 1) + 0.7 + Math.sin(t * 5) * 0.15, tz); pointer.rotation.y = t * 2;
      if (Math.hypot(tx - px, tz - pz) > 6) {
        const d = Math.atan2(tx - px, tz - pz);
        arrow.visible = true; arrow.position.set(px + Math.sin(d) * 1.3, 0.3, pz + Math.cos(d) * 1.3); arrow.rotation.set(Math.PI / 2, d, 0, 'YXZ');
      }
    }
    // a ring under whatever the pointer is on, and under what you are fighting
    for (const [i, id] of [api.hover, p.target].entries()) {
      const a = id === null || id === undefined ? null : actors.get(id), on = a && a.root.visible && a.o.gone <= S.time && !(i && id === api.hover);
      const r = marks[i]; r.visible = false;
      if (!on) continue;
      const beast = M.BEASTS[a.o.kind];
      r.material.color.set(beast ? '#8a0804' : '#8a6a30');
      r.position.set(a.root.position.x, 0.07, a.root.position.z); r.scale.setScalar((beast && beast.boss ? 2.2 : 1) * (1 + Math.sin(t * 7) * 0.07));
    }
    const under = S.map[p.y][p.x];
    watch(S, t, px, pz, dt); api.watcher = watcher && watcher.root.position;
    air(under === 'snow' ? 'snow' : under === 'ash' || under === 'lava' ? 'embers' : under === 'sand' ? 'dust' : under === 'bog' || night > 0.5 ? 'flies' : 'ashfall', px, pz, t);
    if (set.post) fine.render(scene, camera, night, api.fear, t); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }

    // words and health bars on top
    g.clearRect(0, 0, w, h);
    const bar = (x, y, z, share, wide = 44) => { const s = screen(x, y, z); if (!s) return; g.fillStyle = '#000a'; g.fillRect(s[0] - wide / 2 - 1, s[1], wide + 2, 7); g.fillStyle = share > 0.4 ? '#8a9a70' : '#d01810'; g.fillRect(s[0] - wide / 2, s[1] + 1, wide * Math.max(0, Math.min(1, share)), 5); };
    const text = (str, x, y, z, color, size = 16, rise = 0) => { const s = screen(x, y, z); if (!s) return; g.font = `bold ${size}px system-ui`; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#000c'; g.strokeText(str, s[0], s[1] - rise); g.fillStyle = color; g.fillText(str, s[0], s[1] - rise); };
    if (pal && look.palName) text(look.palName, pal.root.position.x, (pal.height || 1) * pal.root.scale.y * (pal.person ? 1 : 1) + 0.3, pal.root.position.z, '#c8f5b0', 12);
    for (const a of actors.values()) {
      if (!a.root.visible) continue;
      const o = a.o, b = M.BEASTS[o.kind] && M.statsOf(o), { x, z } = a.root.position;
      if (false) {
        if (o.hp < b.hp) bar(x, a.height + 0.3, z, o.hp / b.hp, b.boss ? 90 : 44);
        if (b.boss) text(b.name, x, a.height + 0.55, z, '#ffb347', 15);
        else if (o.angry) text(b.name, x, a.height + 0.55, z, '#ff8a70', 12);
      }
      if (false) text(o.name, x, a.height + 0.35, z, '#e8f4ff', 12);
      else if (false) text(M.THINGS[o.kind].name, x, a.height + 0.35, z, '#ffe9a0', 13);
      const said = bubbles.get(o.id);
      if (said && now - said.born < 4500) {
        const s = screen(x, a.height + 0.8, z);
        if (s) { g.font = '13px system-ui'; g.textAlign = 'center'; const wide = g.measureText(said.text).width + 14; g.fillStyle = '#0c0608e8'; g.fillRect(s[0] - wide / 2, s[1] - 22, wide, 22); g.fillStyle = '#e0c8b8'; g.fillText(said.text, s[0], s[1] - 7); }
      }
    }
    for (const fr of friends || []) { const o = others.get(fr.id); if (o) { text(fr.look.name, o.x, o.a.height + 0.4, o.z, '#8ae8ff', 14); bar(o.x, o.a.height + 0.15, o.z, fr.hp, 34); if (fr.say) text('“' + fr.say + '”', o.x, o.a.height + 0.9, o.z, '#ffffff', 14); } }
    floats = floats.filter(fl => now - fl.born < 1000);
    for (const fl of []) text(fl.text, fl.x + 0.5, 1.5, fl.y + 0.5, fl.col, fl.text === '!' ? 30 : 18, (now - fl.born) / 22);
    
    if (++beat % 6 === 0 || beat < 3) drawMap(S, hint, friends);
  }
  const float = (x, y, text, col, born) => floats.push({ x, y, text, col, born });

  // ---------- pointing at things ----------
  const ray = new T3.Raycaster(), floor = new T3.Plane(V3(0, 1, 0), 0), hitAt = V3(0, 0, 0);
  function pick(S, ev) {
    const r = cv.getBoundingClientRect(), sx = ev.clientX - r.left, sy = ev.clientY - r.top;
    ray.setFromCamera({ x: sx / r.width * 2 - 1, y: -(sy / r.height) * 2 + 1 }, camera);
    const ok = ray.ray.intersectPlane(floor, hitAt);
    const tx = ok ? Math.floor(hitAt.x) : -1, ty = ok ? Math.floor(hitAt.z) : -1;
    let best = null, score = 1;
    for (const a of actors.values()) {
      if (!a.root.visible || a.o.gone > S.time || a.o.kind === 'build' || a.o.kind === 'gone') continue;
      const { x, z } = a.root.position;
      // how near is the pointer to the thing's upright middle line, compared with how wide it looks
      const low = screen(x, 0.1, z), high = screen(x, a.height * 0.85, z);
      if (!low || !high) continue;
      const dx = high[0] - low[0], dy = high[1] - low[1], len = dx * dx + dy * dy || 1;
      const k = Math.max(0, Math.min(1, ((sx - low[0]) * dx + (sy - low[1]) * dy) / len));
      const wide = screen(x + 0.45 * Math.cos(cam.yaw), 0.1, z - 0.45 * Math.sin(cam.yaw));
      if (!wide) continue;
      const big = M.BEASTS[a.o.kind] && M.BEASTS[a.o.kind].boss;
      const size = Math.max(M.BEASTS[a.o.kind] ? 28 : 14, Math.hypot(wide[0] - low[0], wide[1] - low[1]) * (big ? 2.2 : 1));
      const d = Math.hypot(sx - low[0] - dx * k, sy - low[1] - dy * k) / size;
      if (d < score) { score = d; best = a.o; }
    }
    return { o: best, tx, ty, sx, sy };
  }

  // ---------- camera ----------
  const clampCam = () => { cam.dist = Math.max(4.5, Math.min(12, cam.dist)); cam.pitch = Math.max(0.24, Math.min(0.8, cam.pitch)); };
  function turn(yaw, pitch, zoom) {
    cam.held = performance.now(); cam.yaw += yaw;
    if (cam.fpv) cam.look = Math.max(-0.8, Math.min(0.9, cam.look + pitch));
    else { cam.pitch += pitch; cam.dist *= 1 + zoom; clampCam(); }
  }
  function eyes(on) { cam.fpv = on; cam.look = 0; try { localStorage.setItem('gravemere-fpv', on ? '1' : '0'); } catch (e) {} }
  // the camera goes inside your head, or back out behind you
  function firstPerson(me, steed, px, pz, lift) {
    const fov = cam.fpv ? 70 : 42, near = cam.fpv ? 0.08 : 0.5;
    if (camera.fov !== fov) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
    me.root.visible = !cam.fpv; if (steed) steed.root.visible = !cam.fpv;
    if (!cam.fpv) return;
    const eye = me.height * 0.86 + lift, level = Math.cos(cam.look);
    camera.position.set(px, eye, pz);
    camera.lookAt(px - Math.sin(cam.yaw) * level, eye - Math.sin(cam.look), pz - Math.cos(cam.yaw) * level);
    cut.value.z = 0;
  }

  // ---------- little map ----------
  const map = document.getElementById('minimap'), mg = map.getContext('2d'), base = document.createElement('canvas'), Z = 1;

  let beat = 0;
  // a wax-sealed "!" over where the story goes next; at the edge of the screen when that is out of sight
  function questMark(S, o, w, h, t) {
    const a = actors.get(o.id), v = V3(o.x + 0.5, (a && a.height || 1.4) + 1, o.y + 0.5).project(camera);
    let x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
    if (v.z > 1) { x = w - x; y = h; }
    const L = Math.min(310, w * 0.22), R_ = w - Math.min(310, w * 0.22), T_ = 90, B = h - 120, off = x < L || x > R_ || y < T_ || y > B;
    const cx = Math.max(L, Math.min(R_, x)), cy = Math.max(T_, Math.min(B, y)) + (off ? 0 : Math.sin(t * 4) * 6);
    g.save(); g.translate(cx, cy);
    if (off) { g.save(); g.rotate(Math.atan2(y - cy, x - cx)); g.fillStyle = '#ffd23f'; g.strokeStyle = '#4a2c12'; g.lineWidth = 3; g.beginPath(); g.moveTo(34, 0); g.lineTo(20, -11); g.lineTo(20, 11); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fillStyle = '#ffd23f'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#7a4a1c'; g.stroke();
    g.fillStyle = '#4a2c12'; g.font = 'bold 24px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 0, 1);
    if (off) { g.font = 'bold 13px system-ui'; g.lineWidth = 3; g.strokeStyle = '#000c'; const far = `${Math.round(Math.hypot(o.x - S.p.x, o.y - S.p.y))} steps`; g.strokeText(far, 0, 30); g.fillStyle = '#ffe9a0'; g.fillText(far, 0, 30); }
    g.restore(); g.textBaseline = 'alphabetic';
  }
  function drawMapBase(S) {
    beat = 0;
    map.width = base.width = M.W * Z; map.height = base.height = M.H * Z;
    const c = base.getContext('2d');
    S.map.forEach((row, y) => row.forEach((k, x) => { c.fillStyle = tintAt(S, x, y, k); c.fillRect(x * Z, y * Z, Z, Z); }));
    for (const o of S.obj) if (o.kind === 'deco' && o.m) { c.fillStyle = o.m.startsWith('building') || o.m === 'shroomhouse' ? '#a5473b' : o.m.startsWith('tree') || o.m.startsWith('veg') ? '#4a7434' : '#70757c'; c.fillRect(o.x * Z, o.y * Z, Z, Z); }
  }
  let near_ = 1, lens = { x: 0, y: 0, z: 1 };   // how far the little map is zoomed in, and what part it shows
  const mapZoom = step => { near_ = Math.max(1, Math.min(8, near_ * (step > 0 ? 2 : 0.5))); beat = 0; if (state) drawMap(state, null, null); return near_; };
  function drawMap(S, hint, friends) {
    const indoors = S.zone.type === 'inside' || S.zone.type === 'house', z = indoors ? 16 : S.zone.type === 'realm' ? Math.max(2.2, near_) : near_, vw = map.width / z, vh = map.height / z;
    lens = { x: Math.max(0, Math.min(map.width - vw, S.p.x - vw / 2)), y: Math.max(0, Math.min(map.height - vh, S.p.y - vh / 2)), z };
    mg.setTransform(z, 0, 0, z, -lens.x * z, -lens.y * z); mg.imageSmoothingEnabled = false;
    mg.drawImage(base, 0, 0);
    const k_ = Math.sqrt(z) / z;   // marks grow a little as you zoom in, not as much as the land
    const dot = (x, y, col, r) => { mg.fillStyle = col; mg.beginPath(); mg.arc((x + 0.5) * Z, (y + 0.5) * Z, r * k_, 0, 7); mg.fill(); };
    for (const o of live.list) {
      if (['portal', 'cave', 'stairs', 'ladder', 'ship'].includes(o.kind) || (o.kind === 'door' && indoors)) dot(o.x, o.y, '#c060ff', 4);
      else if (o.built) dot(o.x, o.y, '#ffffff', 1.5);
      else if (['isolde', 'bram', 'pottle', 'trader', 'tinker', 'elfsmith', 'mayor', 'sage'].includes(o.kind)) dot(o.x, o.y, '#ffe95a', 4);
      else if (M.BEASTS[o.kind] && o.gone <= S.time) dot(o.x, o.y, '#d8382c', M.BEASTS[o.kind].boss ? 5 : 2);
    }
    for (const fr of friends || []) dot(fr.x, fr.y, '#5ae0ff', 5);
    const t = hint && hint.id !== undefined && S.obj[hint.id];
    if (t) { mg.strokeStyle = '#ffcf6b'; mg.lineWidth = 3 * k_; mg.beginPath(); mg.arc((t.x + 0.5) * Z, (t.y + 0.5) * Z, 9 * k_, 0, 7); mg.stroke(); }
    dot(S.p.x, S.p.y, '#000', 6); dot(S.p.x, S.p.y, '#fff', 4);
    const q = api.quest;
    if (q) { const x = Math.max(lens.x + 14 / z, Math.min(lens.x + vw - 14 / z, (q.x + 0.5) * Z)), y = Math.max(lens.y + 14 / z, Math.min(lens.y + vh - 14 / z, (q.y + 0.5) * Z)); mg.fillStyle = '#ffd23f'; mg.strokeStyle = '#4a2c12'; mg.lineWidth = 2 / z; mg.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = (i % 2 ? 6 : 14) / z; mg.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } mg.closePath(); mg.fill(); mg.stroke(); }
    mg.setTransform(1, 0, 0, 1, 0, 0);   // names are written at their own size, whatever the zoom
    mg.textAlign = 'center'; mg.lineWidth = 3; mg.strokeStyle = '#000a'; mg.fillStyle = '#fff';
    for (const [x, y, name] of S.places.filter(([x, y, name]) => (z > 1 || !/^(Outer|Lost) /.test(name)) && (M.safe(x, y, S.safe) || S.places.length < 8 || (z > 1 && Math.hypot(x - S.p.x, y - S.p.y) < 80)))) {   // village names large, wild places smaller, none off the edge
      mg.font = `bold ${z > 1 ? 24 : 27}px system-ui`;
      const sx = (x - lens.x) * z, sy = (y - lens.y) * z;
      if (z > 1 && (sx < 0 || sy < 0 || sx > map.width || sy > map.height)) continue;
      const half = mg.measureText(name).width / 2 + 3, px = Math.max(half, Math.min(map.width - half, sx)), py = Math.max(16, sy);
      mg.strokeText(name, px, py); mg.fillText(name, px, py);
    }
  }
  const mapTile = ev => { const r = map.getBoundingClientRect(); return [Math.floor(lens.x + (ev.clientX - r.left) / r.width * M.W / lens.z), Math.floor(lens.y + (ev.clientY - r.top) / r.height * M.H / lens.z)]; };

  // a close-up of a hero, turning slowly, for the start screen
  function portrait(canvas) {
    const r = new T3.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.outputEncoding = renderer.outputEncoding;
    const s = new T3.Scene(), c = new T3.PerspectiveCamera(30, 1, 0.1, 30), l = new T3.DirectionalLight('#fff2dd', 0.8);
    l.position.set(2, 4, 5); s.add(new T3.HemisphereLight('#c8ccd8', '#4a3c38', 0.95), l);
    l.color.set('#e8e0d8'); const under = new T3.PointLight('#ff6a4a', 0.25, 6); under.position.set(-0.8, 0.2, 1.4); s.add(under);
    part(s, tube(0.62, 0.72, 0.14, 28), '#1c1214', 0, -0.07, 0);
    // nothing round its feet
    let a = null, key = '', last = 0, friend = null, friendKey = '';
    return {
      close: false,
      show(look, worn) {
        const want = [look.pal, look.palColor, look.palHat, look.palSize].join();
        if (want !== friendKey) { friendKey = want; if (friend) s.remove(friend.root); friend = makePal(look); if (friend) { friend.root.position.set(1.25, 0, 0.2); friend.root.rotation.y = -0.4; s.add(friend.root); } }
        const k = JSON.stringify([look.people, look.outfit, look.hair, look.hairColor, look.beard, look.dye, look.hat, look.body, look.skirt, look.face, look.decay, worn]);
        if (k === key) return;
        key = k;
        const turn = a ? a.root.rotation.y : 0;
        if (a) s.remove(a.root);
        a = character(lookOf(look)); dress(a, look, worn); a.hold(worn.weapon || null); a.root.rotation.y = turn; s.add(a.root);
      },
      frame(now) {
        if (!a) return;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.setSize(w, h, false); c.aspect = w / h; c.updateProjectionMatrix();
        a.mixer.update(Math.min(0.1, (now - last) / 1000 || 0.016)); last = now;
        a.root.rotation.y = Math.sin(now / 2200) * 0.8;
        if (friend) { friend.root.visible = !this.close; if (friend.person) { friend.play('Idle'); friend.mixer.update(1 / 60); } else animate(friend, now / 1000, 1, false, 0, 0); }
        if (this.pet && friend) { c.position.set(1.25, 1.1, 3.6); c.lookAt(1.25, 0.6, 0); }
        else if (this.close) { const y = a.height * 0.8; a.root.rotation.y = Math.sin(now / 2600) * 0.35; c.position.set(0, y + 0.1, 3.1); c.lookAt(0, y, 0); }
        else { c.position.set(0, 1.6, 5.8); c.lookAt(0, 1.18, 0); }
        r.render(s, c);
      },
    };
  }

  const api = { eyes, settings, fear: 0, onStalk: null, onSeen: null, quality, portrait, init, draw, pick, turn, event, float, mapTile, mapZoom, icon, mark: null, plan: null, hover: null, quest: null, cam };
  return api;
})();
