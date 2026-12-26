// The extra polish: glow and colour grading over the finished picture, things that sway
// and ripple, grainy ground, and whatever drifts in the air where you are standing.
const FX = (() => {
  const T3 = THREE, clock = { value: 0 };

  // ---------- the finishing pass ----------
  function post(renderer) {
    const quad = new T3.Mesh(new T3.PlaneGeometry(2, 2)), stage = new T3.Scene(), eye = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad.frustumCulled = false; stage.add(quad);
    const target = (samples) => new T3.WebGLRenderTarget(4, 4, { type: T3.HalfFloatType, samples });
    const sharp = target(2), a = target(0), b = target(0);
    const pass = (uniforms, body) => new T3.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 at;\n' + body });
    const bright = pass({ map: { value: null } }, 'uniform sampler2D map; void main() { vec3 c = texture2D(map, at).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.75, 1.15, l), 1.0); }');
    const blur = pass({ map: { value: null }, step: { value: new T3.Vector2() } }, 'uniform sampler2D map; uniform vec2 step; void main() { vec3 c = texture2D(map, at).rgb * 0.227; for (int i = 1; i < 5; i++) { float w = i == 1 ? 0.195 : i == 2 ? 0.122 : i == 3 ? 0.054 : 0.016; c += (texture2D(map, at + step * float(i)).rgb + texture2D(map, at - step * float(i)).rgb) * w; } gl_FragColor = vec4(c, 1.0); }');
    const final = pass({ map: { value: null }, glow: { value: null }, night: { value: 0 }, fear: { value: 0 }, time: { value: 0 } }, `uniform sampler2D map, glow; uniform float night, fear, time;
      void main() {
        float beat = pow(max(0.0, sin(time * (4.0 + fear * 5.0))), 6.0);
        vec2 from = at - 0.5, off = from * (0.001 + fear * fear * (0.004 + beat * 0.005));
        vec2 breathe = from * sin(time * 0.9) * 0.0045 * (0.4 + fear) + vec2(sin(at.y * 7.0 + time * 0.6), cos(at.x * 6.0 + time * 0.5)) * 0.0012;   // the ground will not hold still
        vec2 see = at + breathe;
        vec3 c = vec3(texture2D(map, see + off).r, texture2D(map, see).g, texture2D(map, see - off).b) + texture2D(glow, see).rgb * 0.25;
        c = max(c, 0.0);
        c = c / (1.0 + max(c - 0.82, 0.0) * 0.9);                                   // gentle highlights
        float grey = dot(c, vec3(0.2126, 0.7152, 0.0722)), red = smoothstep(0.0, 0.09, c.r - max(c.g, c.b) * 1.25);
        c = mix(vec3(grey), c, 0.32 + red * 0.45) * vec3(1.02, 1.0, 0.93);              // washed out and browning, like an old disc
        c = c * 0.95 + 0.006;                                                          // blacks never quite black
        c = mix(c, c * vec3(0.86, 0.9, 1.14), night * 0.6);
        vec2 v = at - 0.5; float edge = dot(v, v);
        c *= 1.0 - smoothstep(0.1, 0.6, edge) * 0.55;                               // the dark closes in
        c = mix(c, vec3(0.16, 0.0, 0.0), clamp(smoothstep(0.08, 0.42, edge) * fear * (0.55 + beat * 0.45), 0.0, 0.9));
        c = max(c, 0.0);
        vec3 shown = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
        shown += (fract(sin(dot(at * 913.7 + fract(time) * 71.3, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.075;   // grain, the same strength in light and dark
        gl_FragColor = vec4(shown, 1.0);
      }`);
    const size = new T3.Vector2();
    const run = (material, to) => { quad.material = material; renderer.setRenderTarget(to); renderer.render(stage, eye); };
    return {
      render(scene, camera, night, fear = 0, time = 0) {
        final.uniforms.fear.value = fear; final.uniforms.time.value = time % 100;
        renderer.getDrawingBufferSize(size);
        if (sharp.width !== size.x || sharp.height !== size.y) { sharp.setSize(size.x, size.y); a.setSize(size.x >> 2, size.y >> 2); b.setSize(size.x >> 2, size.y >> 2); }
        renderer.setRenderTarget(sharp); renderer.render(scene, camera);
        bright.uniforms.map.value = sharp.texture; run(bright, a);
        for (let i = 1; i <= 2; i++) {
          blur.uniforms.map.value = a.texture; blur.uniforms.step.value.set(i * 1.3 / a.width, 0); run(blur, b);
          blur.uniforms.map.value = b.texture; blur.uniforms.step.value.set(0, i * 1.3 / a.height); run(blur, a);
        }
        final.uniforms.map.value = sharp.texture; final.uniforms.glow.value = a.texture; final.uniforms.night.value = night; run(final, null);
      },
    };
  }

  // ---------- things that move by themselves ----------
  // change a material's vertex or colour code just before it is built
  function alter(material, key, vertex, colour) {
    material.onBeforeCompile = shader => {
      shader.uniforms.clock = clock;
      shader.vertexShader = 'uniform float clock; varying vec3 spot;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 w4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          w4 = instanceMatrix * w4;
        #endif
        spot = (modelMatrix * w4).xyz;\n${vertex}`);
      if (colour) shader.fragmentShader = 'uniform float clock; varying vec3 spot;\n' + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + colour);
    };
    material.customProgramCacheKey = () => key;
    return material;
  }
  const sway = m => alter(m, 'sway', 'float bend = max(position.y + 0.1, 0.0) * 0.55; transformed.x += sin(clock * 1.7 + spot.x * 0.9 + spot.z * 0.6) * bend; transformed.z += cos(clock * 1.3 + spot.z * 0.8) * bend * 0.6;');
  const water = m => alter(m, 'water', 'transformed.y += sin(clock * 1.6 + spot.x * 1.3 + spot.z * 0.7) * 0.035 + sin(clock * 1.1 - spot.z * 1.9) * 0.02;',
    'float wave = sin(spot.x * 2.3 + clock * 1.4 + sin(spot.z * 1.7 + clock)) * sin(spot.z * 2.9 - clock * 1.1 + sin(spot.x * 1.3)); diffuseColor.rgb *= 0.9 + wave * 0.16; diffuseColor.rgb += vec3(0.16, 0.01, 0.02) * smoothstep(0.82, 1.0, wave);');
  const lava = m => alter(m, 'lava', 'transformed.y += sin(clock * 0.8 + spot.x + spot.z * 1.4) * 0.04;',
    'float melt = sin(spot.x * 1.6 + clock * 0.5 + sin(spot.z * 1.2 - clock * 0.3) * 2.0) * sin(spot.z * 1.8 + sin(spot.x * 0.9 + clock * 0.4) * 2.0); diffuseColor.rgb *= 0.75 + 0.5 * melt; diffuseColor.rgb += vec3(1.6, 0.9, 0.1) * smoothstep(0.55, 1.0, melt);');

  // a soft grain laid over the flat ground colours
  function grain(material) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#c4c0b8'; g.fillRect(0, 0, 256, 256);
    let n = 7; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 1 + rnd() * rnd() * 9, v = rnd() < 0.5 ? 240 : 70;
      g.fillStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.3})`;
      for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * 0.7, rnd() * 3, 0, 7); g.fill(); }
    }
    const map = new T3.CanvasTexture(c);
    map.wrapS = map.wrapT = T3.RepeatWrapping; map.encoding = T3.sRGBEncoding; map.anisotropy = 8;
    material.map = map;
    material.onBeforeCompile = shader => {
      shader.uniforms.clock = clock;
      shader.vertexShader = 'varying vec3 cloudAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncloudAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = 'uniform float clock; varying vec3 cloudAt;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec2 sky = cloudAt.xz * 0.045 + vec2(clock * 0.028, clock * 0.011);
        float puff = sin(sky.x * 2.1 + sin(sky.y * 1.7)) * sin(sky.y * 2.3 + sin(sky.x * 1.3)) + 0.5 * sin(sky.x * 4.7 + sky.y * 3.9);
        diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(0.25, 0.95, puff);`);
    };
    return material;
  }

  // ---------- what drifts in the air ----------
  function air(scene) {
    const N = 160, seeds = Array.from({ length: N }, (_, i) => [Math.sin(i * 12.9) * 43758 % 1, Math.sin(i * 78.2) * 24634 % 1, Math.sin(i * 39.4) * 15731 % 1].map(Math.abs));
    const dot = document.createElement('canvas'); dot.width = dot.height = 32;
    const g = dot.getContext('2d'), fade = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    fade.addColorStop(0, '#fff'); fade.addColorStop(0.4, '#fffc'); fade.addColorStop(1, '#fff0'); g.fillStyle = fade; g.fillRect(0, 0, 32, 32);
    const geo = new T3.BufferGeometry(); geo.setAttribute('position', new T3.BufferAttribute(new Float32Array(N * 3), 3));
    const material = new T3.PointsMaterial({ map: new T3.CanvasTexture(dot), transparent: true, depthWrite: false, size: 0.1 });
    const points = new T3.Points(geo, material); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
    // name: [colour, how many, size, falling speed, wandering, glow]
    const KINDS = { flies: ['#120c08', 14, 0.09, 0, 2.6, 1], ashfall: ['#8a7a74', 24, 0.07, 0.22, 0.6, 1], pollen: ['#fff6c0', 10, 0.07, 0.05, 0.5, 1], fireflies: ['#d8ff6a', 18, 0.14, 0, 1.2, 3], snow: ['#ffffff', 32, 0.1, 0.9, 0.3, 1], embers: ['#ff8a30', 22, 0.11, -0.5, 0.6, 3], dust: ['#e8d090', 22, 0.08, 0.1, 2, 1], leaves: ['#b8e070', 9, 0.14, 0.35, 1, 1] };
    let now = '';
    return (kind, x, z, t) => {
      const [colour, count, size, fall, wander, shine] = KINDS[kind];
      if (kind !== now) { now = kind; material.color.set(colour).multiplyScalar(shine); material.size = size; geo.setDrawRange(0, count); }
      const at = geo.attributes.position, wrap = (v, m) => ((v % m) + m) % m;
      for (let i = 0; i < count; i++) {
        const [a, b, c] = seeds[i];
        // each mote stays put in the world while you walk past it
        const wx = a * 24 + Math.sin(t * 0.6 + i) * wander + (kind === 'dust' ? t * 1.5 : 0), wz = b * 20 + Math.cos(t * 0.5 + i * 1.7) * wander;
        at.setXYZ(i, x - 12 + wrap(wx - x, 24), 0.2 + wrap(c * 4 - t * fall + Math.sin(t + i) * 0.15, kind === 'fireflies' || kind === 'flies' ? 1.8 : 4), z - 10 + wrap(wz - z, 20));
      }
      at.needsUpdate = true;
      material.opacity = kind === 'fireflies' ? 0.6 + 0.4 * Math.sin(t * 3) : 0.85;
    };
  }

  return { clock, post, sway, water, lava, grain, air };
})();
