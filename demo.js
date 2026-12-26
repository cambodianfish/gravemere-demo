// The demo: ten minutes of play, then an end card. Time counts only while you are in the world.
(() => {
  const LIMIT = 600, KEY = 'gravemere-demo-seconds';
  let used = +localStorage.getItem(KEY) || 0, over = false;
  const make = (tag, css) => { const e = document.createElement(tag); e.style.cssText = css; document.body.append(e); return e; };
  const clock = make('div', 'position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:3;font:14px Times New Roman,serif;color:#a8a49a;background:#000c;padding:2px 10px;pointer-events:none;display:none');
  const shown = id => getComputedStyle(document.getElementById(id)).display !== 'none';
  function end() {
    over = true; clock.remove(); Sound.volume(0);
    const card = make('div', 'position:fixed;inset:0;z-index:100;background:#000;color:#a8a49a;display:flex;flex-direction:column;gap:18px;align-items:center;justify-content:center;text-align:center;font:20px/1.5 Times New Roman,serif;padding:24px');
    card.innerHTML = '<div style="font-size:40px;letter-spacing:.18em">gravemere</div><div>The demo ends here.<br>The mere will give you back. Thinner.</div><div style="font-size:15px">Thank you for playing.</div>';
    const again = document.createElement('button'); again.textContent = 'Play the demo again';
    again.onclick = () => { localStorage.removeItem(KEY); location.reload(); };
    card.append(again);
    // the world behind the card takes no more keys
    for (const t of ['keydown', 'keyup']) window.addEventListener(t, e => e.stopImmediatePropagation(), true);
  }
  setInterval(() => {
    if (over) return Sound.volume(0);
    if (used >= LIMIT) return end();
    const playing = typeof S !== 'undefined' && S && !shown('title') && !shown('wait') && !document.hidden;
    clock.style.display = playing ? 'block' : 'none';
    if (!playing) return;
    localStorage.setItem(KEY, ++used);
    const left = LIMIT - used;
    clock.textContent = 'demo  ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  }, 1000);
})();
