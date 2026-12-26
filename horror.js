// What the screen does to you: blood on the glass, the thing behind your eyes, the face that
// comes out of nowhere, and the card you have to read before any of it starts.
const Horror = (() => {
  const make = (tag, css, parent = document.body) => { const e = document.createElement(tag); e.style.cssText = css; parent.append(e); return e; };
  const full = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;';
  const read = key => { try { return localStorage.getItem('gravemere-' + key) !== 'off'; } catch (e) { return true; } };
  const flag = { gore: read('gore'), scares: read('scares') };

  // the darkness round the edges, there on every graphics setting
  make('div', full + 'z-index:0;background:radial-gradient(ellipse at 50% 52%,transparent 48%,#0006 80%,#000b 100%)', document.getElementById('stage')).id = 'dread';
  document.getElementById('over').after(document.getElementById('dread'));
  const glass = make('canvas', full + 'z-index:0', document.getElementById('stage')); document.getElementById('dread').after(glass);
  const gg = glass.getContext('2d');
  const face = make('canvas', full + 'z-index:20;display:none;background:#000;object-fit:cover');

  // blood thrown on the glass, which runs and fades
  let splats = [];
  function splat(how) {
    if (!flag.gore) return;
    const w = glass.width = glass.clientWidth || 1, h = glass.height = glass.clientHeight || 1;
    for (let i = 0; i < how; i++) {
      const side = Math.random() < 0.5, x = side ? (Math.random() < 0.5 ? Math.random() * 0.22 : 1 - Math.random() * 0.22) : Math.random(), y = side ? Math.random() : (Math.random() < 0.5 ? Math.random() * 0.2 : 1 - Math.random() * 0.2);
      const r = 8 + Math.random() * 34;
      splats.push({ x: x * w, y: y * h, r, born: performance.now(), run: 30 + Math.random() * 130, dots: Array.from({ length: 14 }, () => { const a = Math.random() * 6.28, d = r * (0.6 + Math.random() * 1.9); return [Math.cos(a) * d, Math.sin(a) * d, Math.random() * r * 0.24]; }) });
    }
    splats = splats.slice(-28);
    paint();
  }
  let painting = false;
  function paint() {
    if (painting) return;
    painting = true;
    const step = () => {
      const now = performance.now();
      splats = splats.filter(s => now - s.born < 6000);
      gg.clearRect(0, 0, glass.width, glass.height);
      for (const s of splats) {
        const age = (now - s.born) / 6000;
        gg.globalAlpha = Math.min(0.85, (1 - age) * 1.6); gg.fillStyle = '#4c0004';
        gg.beginPath(); gg.arc(s.x, s.y, s.r * 0.7, 0, 7); gg.fill();
        for (const [dx, dy, r] of s.dots) { gg.beginPath(); gg.arc(s.x + dx, s.y + dy, r, 0, 7); gg.fill(); }
        const long = s.run * Math.sqrt(age);
        gg.fillRect(s.x - s.r * 0.11, s.y, s.r * 0.22, long); gg.beginPath(); gg.arc(s.x, s.y + long, s.r * 0.15, 0, 7); gg.fill();
      }
      gg.globalAlpha = 1;
      if (splats.length) requestAnimationFrame(step); else painting = false;
    };
    step();
  }

  // Not a jump. A face comes up slowly out of the dark at one side, looks, and is not there.
  function drawFace() {
    const w = face.width = 300, h = face.height = 400, g = face.getContext('2d'), img = g.createImageData(w, h);
    // shaded point by point, so there is no drawn edge anywhere
    const soft = (x, y, cx, cy, rx, ry) => Math.exp(-((((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2) ** 2));
    const lumps = Array.from({ length: 70 }, () => [Math.random() * w, Math.random() * h, 8 + Math.random() * 30, (Math.random() - 0.5) * 0.22]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x - 150 - (y - 200) * 0.07) / (92 - Math.max(0, y - 230) * 0.24), v = (y - 195) / 172, r = u * u + v * v;
      let l = r < 1 ? (1 - r) ** 0.45 : 0;
      l *= 0.62 + 0.38 * soft(x, y, 120, 105, 80, 75);
      for (const [a, b, s, k] of lumps) if (Math.abs(x - a) < s * 2 && Math.abs(y - b) < s * 2) l *= 1 + k * soft(x, y, a, b, s, s);
      l *= 1 - 0.93 * soft(x, y, 113, 163, 27, 19);            // the sockets are not level
      l *= 1 - 0.9 * soft(x, y, 188, 156, 22, 23);
      l *= 1 - 0.45 * soft(x, y, 112, 190, 30, 14) - 0.4 * soft(x, y, 190, 186, 27, 14);
      l *= 1 + 0.3 * soft(x, y, 149, 196, 9, 34);              // the ridge of a nose
      l *= 1 - 0.6 * soft(x, y, 140, 232, 7, 5) - 0.6 * soft(x, y, 161, 230, 7, 5);
      l *= 1 - 0.92 * soft(x, y, 156 + (y - 282) * 0.12, 282, 34, 9 + 7 * soft(x, y, 166, 282, 22, 40));   // a mouth that has come a little open
      l *= 1 - 0.35 * soft(x, y, 98, 232, 22, 40) - 0.35 * soft(x, y, 205, 228, 22, 40);
      l += 0.75 * soft(x, y, 118, 165, 2.6, 2.2) + 0.5 * soft(x, y, 184, 160, 2, 2);   // it is looking at you
      l = Math.max(0, l * (0.9 + Math.random() * 0.2)) * 150;
      const i = (y * w + x) * 4;
      img.data[i] = l; img.data[i + 1] = l * 0.95; img.data[i + 2] = l * 0.86; img.data[i + 3] = Math.min(255, (1 - r) * 700);
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = '#0a0807'; for (let k = 0; k < 90; k++) {   // hair, wet, across it
      const x = 55 + Math.random() * 190; g.lineWidth = 0.4 + Math.random() * 1.4; g.globalAlpha = 0.35 + Math.random() * 0.5;
      if (x > 105 && x < 200 && k % 6) continue;
      g.beginPath(); g.moveTo(150 + (x - 150) * 0.4, 28); g.bezierCurveTo(x, 70, x + (Math.random() - 0.5) * 30, 200, x + (Math.random() - 0.5) * 50, 250 + Math.random() * 140); g.stroke();
    }
    g.globalAlpha = 1;
  }
  let lastScare = performance.now();
  function scare() {
    const now = performance.now();
    if (!flag.scares || now - lastScare < 90000) return false;
    lastScare = now;
    drawFace();
    const left = Math.random() < 0.5;
    Object.assign(face.style, { display: 'block', inset: 'auto', top: '8vh', left: left ? '-9vh' : 'auto', right: left ? 'auto' : '-9vh', width: '63vh', height: '84vh', background: 'none' });
    face.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 0.8, transform: 'scale(1)', offset: 0.6 }, { opacity: 0.85, transform: 'scale(1.02)', offset: 0.92 }, { opacity: 0, transform: 'scale(1.02)' }], { duration: 3200 }).onfinish = () => { face.style.display = 'none'; };
    Sound.sfx('behind', 1.4);
    return true;
  }
  function died() {
    splat(6);
    const card = make('div', full + 'z-index:19;display:flex;align-items:center;justify-content:center;background:#000;font:22px Times New Roman,serif;color:#77736a;letter-spacing:.2em');
    card.textContent = 'you are still here';
    card.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 5200 }).onfinish = () => card.remove();
    Sound.sfx('heart', 1); Sound.sfx('heart', 2.4); Sound.sfx('whisper', 3.6);
  }
  function set(name, on) {
    flag[name] = on;
    try { localStorage.setItem('gravemere-' + name, on ? 'on' : 'off'); } catch (e) {}
    if (name === 'gore') { V.settings.gore(on); if (!on) { splats = []; gg.clearRect(0, 0, glass.width, glass.height); } }
  }
  // shown on every start, before the game can be seen
  const card = make('div', 'position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;background:#000000f7;color:#d8c6b4;font:16px/1.5 Times New Roman,serif;text-align:center');
  const inner = make('div', 'max-width:560px;padding:24px', card);
  inner.innerHTML = '<div style="letter-spacing:.5em;font-size:26px;margin-bottom:16px">gravemere</div><p>For adults. Psychological horror, gore, bodies, faces that are wrong, things that appear beside you. The picture sways slightly and the light goes out.</p><p style="opacity:.6;font-size:14px">A made-up M rating for a home-made game. Stop if it stops being fun. Gore and sudden faces can be turned off here or in the Menu. Wear headphones, in the dark.</p>';
  const row = make('div', 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px', inner);
  for (const [name, label] of [['gore', 'Gore'], ['scares', 'Sudden faces']]) {
    const b = make('button', '', row), show = () => b.textContent = `${label}: ${flag[name] ? 'on' : 'off'}`;
    b.onclick = () => { set(name, !flag[name]); show(); const twin = document.getElementById(name); if (twin) twin.textContent = (name === 'gore' ? 'Gore: ' : 'Sudden faces: ') + (flag[name] ? 'on' : 'off'); }; show();
  }
  const go = make('button', 'font-size:20px;padding:10px 26px', row); go.textContent = 'Go in'; go.className = 'on';
  go.onclick = () => { lastScare = performance.now(); card.remove(); };

  return { flag, splat, scare, died, set, face: drawFace };
})();
