// Turns the rods and balls a body is built from into one continuous smooth skin.
// Only rigid neighbours (same group, same material) are melted together, so limbs still move.
const Smooth = (() => {
  const cache = new Map(), MIN = 0.025;

  // what solid does this mesh stand for? (null: leave it as it is)
  function shape(m) {
    const g = m.geometry, q = g.parameters || {};
    m.updateMatrix();
    if (g.type === 'CylinderGeometry' && m.userData.limb) {
      const [ra, rb] = m.userData.limb, h = q.height / 2;
      if (Math.min(ra, rb) < MIN * 0.6) return null;
      const a = new THREE.Vector3(0, -h, 0).applyMatrix4(m.matrix), b = new THREE.Vector3(0, h, 0).applyMatrix4(m.matrix);
      return { a, b, ra, rb, min: Math.min(ra, rb), lo: a.clone().min(b).subScalar(Math.max(ra, rb)), hi: a.clone().max(b).addScalar(Math.max(ra, rb)) };
    }
    if (g.type === 'SphereGeometry' && q.thetaLength >= Math.PI - 0.01) {
      const s = m.scale.clone().multiplyScalar(q.radius), min = Math.min(s.x, s.y, s.z), max = Math.max(s.x, s.y, s.z);
      if (min < MIN) return null;
      return { c: m.position.clone(), s, inv: m.quaternion.clone().invert(), min, lo: m.position.clone().subScalar(max), hi: m.position.clone().addScalar(max) };
    }
    return null;
  }

  const tmp = new THREE.Vector3();
  function distance(p, x, y, z) {
    if (p.c) {
      tmp.set(x - p.c.x, y - p.c.y, z - p.c.z).applyQuaternion(p.inv);
      const k = Math.hypot(tmp.x / p.s.x, tmp.y / p.s.y, tmp.z / p.s.z), k2 = Math.hypot(tmp.x / (p.s.x * p.s.x), tmp.y / (p.s.y * p.s.y), tmp.z / (p.s.z * p.s.z));
      return k2 ? k * (k - 1) / k2 : -p.min;
    }
    const bx = p.b.x - p.a.x, by = p.b.y - p.a.y, bz = p.b.z - p.a.z, px = x - p.a.x, py = y - p.a.y, pz = z - p.a.z;
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1)));
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (p.ra + (p.rb - p.ra) * t);
  }

  // surface nets over the blended distance field
  function skin(list, fine = 1) {
    const small = Math.min(...list.map(p => p.min)), blend = small * 0.8;
    const lo = list[0].lo.clone(), hi = list[0].hi.clone();
    for (const p of list) { lo.min(p.lo); hi.max(p.hi); }
    const size = hi.clone().sub(lo);
    const cell = Math.max(small * 0.55 / fine, Math.cbrt((size.x + 0.1) * (size.y + 0.1) * (size.z + 0.1) / (30000 * fine * fine)));
    const near = blend + cell * 2;
    lo.subScalar(cell * 1.5); hi.addScalar(cell * 1.5);
    const nx = Math.ceil((hi.x - lo.x) / cell) + 1, ny = Math.ceil((hi.y - lo.y) / cell) + 1, nz = Math.ceil((hi.z - lo.z) / cell) + 1;
    const v = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
    // each part only fills the space close to it, so many small parts cost little
    v.fill(1e9);
    const span = (from, to, base, n) => [Math.max(0, Math.floor((from - near - base) / cell)), Math.min(n - 1, Math.ceil((to + near - base) / cell))];
    for (const p of list) {
      const [i0, i1] = span(p.lo.x, p.hi.x, lo.x, nx), [j0, j1] = span(p.lo.y, p.hi.y, lo.y, ny), [k0, k1] = span(p.lo.z, p.hi.z, lo.z, nz);
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = at(i, j, k), d = v[c], e = distance(p, lo.x + i * cell, lo.y + j * cell, lo.z + k * cell), h = Math.max(blend - Math.abs(d - e), 0) / blend;
        v[c] = Math.min(d, e) - h * h * blend * 0.25;
      }
    }
    const pos = [], idx = [], vert = new Int32Array(nx * ny * nz).fill(-1);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      // most cells are wholly inside or out: pass them by at once
      const o = at(i, j, k), side = v[o] < 0;
      if ((v[o + 1] < 0) === side && (v[o + nx] < 0) === side && (v[o + nx + 1] < 0) === side && (v[o + nx * ny] < 0) === side && (v[o + nx * ny + 1] < 0) === side && (v[o + nx * ny + nx] < 0) === side && (v[o + nx * ny + nx + 1] < 0) === side) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let axis = 0; axis < 3; axis++) for (let c = 0; c < 4; c++) {   // the cube's twelve edges
        const a = [i, j, k], u = (axis + 1) % 3, w = (axis + 2) % 3;
        a[u] += c & 1; a[w] += c >> 1;
        const b = a.slice(); b[axis]++;
        const va = v[at(...a)], vb = v[at(...b)];
        if ((va < 0) === (vb < 0)) continue;
        const t = va / (va - vb);
        sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t; n++;
      }
      if (!n) continue;
      const x = lo.x + sx / n * cell, y = lo.y + sy / n * cell, z = lo.z + sz / n * cell;
      vert[at(i, j, k)] = pos.length / 3; pos.push(x, y, z);
    }
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) for (let axis = 0; axis < 3; axis++) {
      if ((v[at(i, j, k)] < 0) === (v[at(i, j, k) + (axis === 0 ? 1 : axis === 1 ? nx : nx * ny)] < 0)) continue;
      const a = [i, j, k], u = (axis + 1) % 3, w = (axis + 2) % 3;
      if (!a[u] || !a[w]) continue;
      const b = a.slice(); b[axis]++;
      const inside = v[at(...a)] < 0;
      if (inside === (v[at(...b)] < 0)) continue;
      const q = [[1, 1], [0, 1], [0, 0], [1, 0]].map(([du, dw]) => { const c = a.slice(); c[u] -= du; c[w] -= dw; return vert[at(...c)]; });
      if (q.includes(-1)) continue;
      if (!inside) q.reverse();
      idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  const round = p => (p.c ? [p.c, p.s, p.inv] : [p.a, p.b, p.ra, p.rb]).map(v => typeof v === 'number' ? v.toFixed(3) : v.toArray().map(n => n.toFixed(3))).join();

  function flesh(root, fine = 1) {
    const groups = [];
    root.traverse(o => { if (!o.isMesh) groups.push(o); });
    for (const group of groups) {
      const sets = new Map();
      for (const m of group.children) {
        if (!m.isMesh || m.children.length || !m.material.isMeshLambertMaterial && !m.material.isMeshPhongMaterial) continue;
        const s = shape(m);
        if (!s) continue;
        const key = m.material.uuid + (m.userData.trunk ? 't' : '');
        if (!sets.has(key)) sets.set(key, []);
        sets.get(key).push([m, s]);
      }
      for (const set of sets.values()) {
        const lone = set.length === 1 && set[0][1];
        if (lone && (lone.c || Math.max(lone.ra, lone.rb) > Math.min(lone.ra, lone.rb) * 4)) continue;   // a ball or a horn is smooth already
        const list = set.map(x => x[1]), key = fine + list.map(round).join('|');
        let geo = cache.get(key);
        if (!geo) cache.set(key, geo = skin(list, fine));
        const first = set[0][0], mesh = new THREE.Mesh(geo, first.material);
        mesh.castShadow = first.castShadow; mesh.userData.trunk = first.userData.trunk;
        for (const [m] of set) group.remove(m);
        group.add(mesh);
      }
    }
    return root;
  }
  return { flesh };
})();
