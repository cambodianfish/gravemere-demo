// All of Gravemere's sound, made here from nothing: a small band with its own room echo,
// sound effects for what you do, and the noises of wherever you are standing.
const Sound = (() => {
  const _ = null;
  // scales in half steps; melodies and chords are written as steps of the scale
  const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], EASTERN = [0, 1, 4, 5, 7, 8, 11];
  const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10], LOCRIAN = [0, 1, 3, 5, 6, 8, 10];
  // each tune: two melody lines of 32 eighth-notes, eight chords (one per bar of eight), and who plays what
  const TUNES = {
    valley: { name: 'Gravemere', root: 50, scale: PHRYGIAN, bpm: 52, chords: [0, 3, 6, 4, 0, 3, 4, 0], lead: 'bell', arp: 'pluck', drums: null,
      a: [4, _, 7, _, 9, 8, 7, _, 3, _, 5, _, 7, _, _, _, 6, _, 8, _, 10, 9, 8, _, 4, _, 6, 5, 4, _, _, _],
      b: [7, _, 9, 10, 11, _, 9, _, 10, _, 9, 7, 5, _, _, _, 4, _, 6, 8, 9, _, 8, 6, 7, _, _, _, _, _, _, _] },
    gnome: { name: 'Rotcap Lullaby', root: 55, scale: LOCRIAN, bpm: 60, chords: [0, 3, 4, 0, 0, 5, 1, 4], lead: 'bell', arp: 'pluck', drums: null,
      a: [0, 2, 4, 2, 5, 4, 2, _, 3, 5, 7, 5, 8, 7, 5, _, 4, 6, 8, 6, 9, 8, 6, 4, 7, _, 4, 2, 0, _, _, _],
      b: [7, 7, 9, 7, 4, _, 2, 4, 5, 5, 7, 5, 2, _, 0, 2, 3, 5, 8, 5, 4, 6, 9, 6, 7, _, 7, _, 7, _, _, _] },
    elf: { name: 'Hollow Glade', root: 52, scale: PHRYGIAN, bpm: 46, chords: [0, 5, 3, 4, 0, 2, 3, 4], lead: 'flute', arp: 'harp', drums: null,
      a: [4, _, 7, _, 11, _, 9, _, 9, _, _, 7, 5, _, _, _, 7, _, 10, _, 12, _, 10, _, 8, _, _, _, 6, _, _, _],
      b: [11, _, _, 9, 7, _, 9, _, 12, _, _, _, 9, _, _, _, 10, 9, 7, _, 5, _, 7, _, 4, _, _, _, _, _, _, _] },
    desert: { name: 'The Bone Flats', root: 45, scale: EASTERN, bpm: 58, chords: [0, 0, 1, 0, 0, 3, 1, 0], lead: 'flute', arp: 'pluck', drums: 'war',
      a: [0, 1, 2, 3, 2, 1, 0, _, 4, 5, 4, 3, 2, _, _, _, 1, 2, 3, 4, 5, 6, 7, _, 6, 5, 4, 3, 2, 1, 0, _],
      b: [7, _, 8, 7, 6, 5, 4, _, 7, 9, 8, 7, 4, _, _, _, 3, 4, 5, 4, 3, 2, 1, _, 0, _, _, _, _, _, _, _] },
    frost: { name: 'Frozen Dead', root: 54, scale: LOCRIAN, bpm: 44, chords: [0, 5, 2, 6, 0, 3, 5, 4], lead: 'bell', arp: 'harp', drums: null,
      a: [4, _, _, _, 7, _, _, _, 5, _, _, _, 2, _, _, _, 4, _, _, _, 9, _, 8, _, 6, _, _, _, _, _, _, _],
      b: [7, _, 9, _, 11, _, _, _, 10, _, _, _, 7, _, _, _, 8, _, 7, _, 5, _, _, _, 4, _, _, _, _, _, _, _] },
    drums: { name: 'Something Is Coming', root: 40, scale: LOCRIAN, bpm: 132, chords: [0, 0, 5, 6, 0, 0, 3, 4], lead: 'horn', arp: 'bass', drums: 'war',
      a: [0, _, 0, 2, _, 0, 3, _, 0, _, 0, 4, _, 3, 2, _, 5, _, 5, 7, _, 5, 6, _, 7, _, 6, _, 4, _, _, _],
      b: [7, _, _, _, 4, _, _, _, 5, _, 4, _, 2, _, _, _, 3, _, _, _, 5, _, 7, _, 4, _, _, _, _, _, _, _] },
    barrow: { name: 'Barrow Night', root: 43, scale: PHRYGIAN, bpm: 42, chords: [0, 0, 5, 4, 0, 3, 1, 4], lead: 'flute', arp: 'harp', drums: null,
      a: [4, _, _, _, 3, _, 2, _, _, _, _, _, _, _, _, _, 5, _, _, _, 4, _, 2, _, 1, _, _, _, _, _, _, _],
      b: [7, _, _, _, _, _, 6, _, 4, _, _, _, _, _, _, _, 3, _, 5, _, 4, _, _, _, 0, _, _, _, _, _, _, _] },
    hearth: { name: 'Last Fire', root: 53, scale: MINOR, bpm: 56, chords: [0, 4, 5, 3, 0, 4, 3, 0], lead: 'bell', arp: 'harp', drums: null,
      a: [2, _, 4, _, 7, _, 4, _, 6, _, 4, _, 1, _, _, _, 5, _, 7, _, 9, _, 7, _, 5, _, 3, _, 0, _, _, _],
      b: [9, _, 7, _, 4, _, 7, _, 8, _, 6, _, 4, _, _, _, 7, _, 5, _, 3, _, 5, _, 4, _, _, _, _, _, _, _] },
  };
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  const note = (t, degree, octave = 0) => t.root + t.scale[((degree % 7) + 7) % 7] + 12 * (Math.floor(degree / 7) + octave);

  // the whole studio, on any audio context (the tests render one without speakers)
  function studio(ac) {
    const out = ac.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 4; out.connect(ac.destination);
    const master = ac.createGain(), boost = ac.createGain(); boost.gain.value = 2.6; master.connect(boost).connect(out);   // loud enough for a TV's small speakers
    const room = ac.createConvolver(), wet = ac.createGain(); wet.gain.value = 0.32; room.connect(wet).connect(master);
    const ir = ac.createBuffer(2, ac.sampleRate * 2.2 | 0, ac.sampleRate);
    let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = rnd() * (1 - i / d.length) ** 3.2; }
    room.buffer = ir;
    const hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd(); }
    const bus = (level, echo) => { const g = ac.createGain(); g.gain.value = level; g.connect(master); if (echo) { const s = ac.createGain(); s.gain.value = echo; g.connect(s).connect(room); } return g; };
    const music = bus(0.8, 0.7), effects = bus(0.9, 0.25), air = bus(0.7, 0.1);

    // where a voice goes: left or right of you, then into its bus
    const place = (to, pan) => { if (!pan || !ac.createStereoPanner) return to; const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(to); return p; };
    function env(to, at, peak, attack, hold, release) {
      const g = ac.createGain();
      g.gain.value = 0.0001;   // silent until its moment: a fresh gain is at full volume
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + attack);
      g.gain.setValueAtTime(peak, at + attack + hold); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
      g.connect(to); return g;
    }
    function osc(to, type, freq, at, until, detune = 0) {
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, at); o.detune.value = detune; o.connect(to); o.start(at); o.stop(until); return o;
    }
    function noise(to, at, len, type, freq, q = 1) {
      const s = ac.createBufferSource(); s.buffer = hiss; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, at); f.Q.value = q;
      s.connect(f).connect(to); s.start(at, Math.abs(rnd())); s.stop(at + len); return f;
    }
    // a plucked string: a burst of noise going round a short loop that slowly dulls
    const strings = new Map();
    function string(midi, bright) {
      const key = midi + ':' + bright;
      if (strings.has(key)) return strings.get(key);
      const rate = ac.sampleRate, period = Math.max(2, Math.round(rate / hz(midi))), len = rate * 1.6 | 0, buf = ac.createBuffer(1, len, rate), d = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < period; i++) { prev = prev * (1 - bright) + rnd() * bright; d[i] = prev; }
      for (let i = period; i < len; i++) d[i] = (d[i - period] + d[i - period + 1]) * 0.498;
      for (let i = len - 2000; i < len; i++) d[i] *= (len - i) / 2000;
      strings.set(key, buf); return buf;
    }
    const PLAY = {
      pluck(to, m, at, len, v) { const s = ac.createBufferSource(); s.buffer = string(m, 0.7); const g = ac.createGain(); g.gain.value = v * 1.5; s.connect(g).connect(to); s.start(at); },
      harp(to, m, at, len, v) { const s = ac.createBufferSource(); s.buffer = string(m, 0.3); const g = ac.createGain(); g.gain.value = v * 1.7; s.connect(g).connect(to); s.start(at); },
      flute(to, m, at, len, v) {
        const end = at + len + 0.2, g = env(to, at, v, 0.07, Math.max(0, len - 0.1), 0.22), o = osc(g, 'sine', hz(m), at, end), o2 = ac.createGain();
        o2.gain.value = 0.18; o2.connect(g); const t = osc(o2, 'triangle', hz(m) * 2, at, end);
        const wobble = ac.createGain(); wobble.gain.setValueAtTime(0, at); wobble.gain.linearRampToValueAtTime(hz(m) * 0.006, at + 0.35); osc(wobble, 'sine', 5.2, at, end); wobble.connect(o.frequency); wobble.connect(t.frequency);
        noise(env(to, at, v * 0.12, 0.03, 0.02, len * 0.6), at, len, 'bandpass', hz(m) * 2, 3);
      },
      bell(to, m, at, len, v) { for (const [mult, level, ring] of [[1, 1, 2.2], [2.76, 0.32, 1.1], [5.4, 0.12, 0.5]]) osc(env(to, at, v * level, 0.004, 0, ring), 'sine', hz(m) * mult, at, at + ring + 0.1); },
      horn(to, m, at, len, v) {
        const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(500, at); f.frequency.linearRampToValueAtTime(2200, at + 0.09); f.frequency.linearRampToValueAtTime(900, at + len); f.connect(to);
        const g = env(f, at, v * 0.6, 0.04, Math.max(0, len - 0.08), 0.18); osc(g, 'sawtooth', hz(m), at, at + len + 0.2, -7); osc(g, 'square', hz(m), at, at + len + 0.2, 8);
      },
      pad(to, m, at, len, v) {
        const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100; f.connect(to);
        const g = env(f, at, v, len * 0.35, len * 0.35, len * 0.45); for (const d of [-9, 0, 9]) osc(g, 'sawtooth', hz(m), at, at + len * 1.2, d);
      },
      bass(to, m, at, len, v) { osc(env(to, at, v, 0.015, len * 0.4, len * 0.5), 'sine', hz(m), at, at + len + 0.1); osc(env(to, at, v * 0.35, 0.01, 0, len * 0.4), 'triangle', hz(m) * 2, at, at + len * 0.5); },
    };
    const thump = (to, at, from, to2, len, v) => { const o = osc(env(to, at, v, 0.003, 0, len), 'sine', from, at, at + len + 0.05); o.frequency.exponentialRampToValueAtTime(to2, at + len); };
    const tick = (to, at, freq, len, v, type = 'highpass', q = 1) => noise(env(to, at, v, 0.002, 0, len), at, len + 0.05, type, freq, q);
    const DRUMS = {
      soft: (s, t) => { if (s % 8 === 0) thump(music, t, 110, 45, 0.3, 0.3); if (s % 2 === 1) tick(music, t, 6000, 0.05, 0.035); },
      jig: (s, t) => { if (s % 4 === 0) thump(music, t, 130, 55, 0.18, 0.35); if (s % 4 === 2) tick(music, t, 1800, 0.11, 0.14, 'bandpass'); tick(music, t, 7000, 0.035, s % 2 ? 0.05 : 0.02); },
      hand: (s, t) => { if ([0, 3, 6].includes(s % 8)) thump(music, t, 190, 110, 0.16, 0.28); if ([2, 5, 7].includes(s % 8)) tick(music, t, 900, 0.09, 0.18, 'bandpass', 2); tick(music, t, 8000, 0.03, 0.025); },
      war: (s, t) => { if ([0, 3, 4].includes(s % 8)) thump(music, t, 95, 38, 0.4, 0.6); if (s % 8 === 6) { thump(music, t, 140, 60, 0.2, 0.35); tick(music, t, 1200, 0.2, 0.2, 'bandpass'); } if (s % 2) tick(music, t, 3000, 0.05, 0.05); },
    };

    // no tunes. A low tone under everything, and now and then one wrong note.
    function step(tune, i, t) {
      const beat = 30 / tune.bpm;
      if (i % 48 === 0) {
        const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 480; f.connect(music);
        const g = env(f, t, 0.085, beat * 16, beat * 20, beat * 16); for (const d of [-19, 0, 23]) osc(g, 'sawtooth', hz(tune.root - 24), t, t + beat * 54, d);
      }
      // a few notes of an old tune, a long way apart, as if someone half remembers it
      if (i % 10 === 0) { const d = tune.a[(i / 10 * 3) % tune.a.length]; if (d !== null) PLAY.harp(place(music, rnd() * 0.5), note(tune, d), t, beat * 6, 0.11); }
      if (i % 61 === 37) PLAY.bell(place(music, rnd()), tune.root + 13 + (i % 3), t, 2, 0.02);
      if (i % 157 === 90) { const o = osc(env(place(music, rnd()), t, 0.01, beat * 10, beat * 2, beat * 8), 'sine', hz(tune.root + 36), t, t + beat * 22); o.frequency.linearRampToValueAtTime(hz(tune.root + 35), t + beat * 20); }
      if (tune.drums && i % 8 === 0) thump(music, t, 55, 33, 0.3, 0.4);
    }

    const chime = (list, gap, v, voice = 'bell') => { const t = ac.currentTime; list.forEach((m, k) => PLAY[voice](effects, m, t + k * gap, 0.4, v)); };
    const SFX = {
      swing: t => noise(env(effects, t, 0.22, 0.05, 0, 0.12), t, 0.2, 'bandpass', 700, 1.5).frequency.exponentialRampToValueAtTime(2600, t + 0.14),
      hit: t => { SFX.squelch(t + 0.06); tick(effects, t + 0.06, 1500, 0.08, 0.2, 'bandpass'); },
      bow: t => { thump(effects, t, 220, 40, 0.16, 0.8); noise(env(effects, t, 0.55, 0.002, 0.01, 0.16), t, 0.22, 'lowpass', 3200).frequency.exponentialRampToValueAtTime(400, t + 0.18); tick(effects, t + 0.22, 2600, 0.04, 0.14, 'bandpass', 5); },   // a shot, then the casing
      spell: t => { tick(effects, t, 3800, 0.05, 0.22, 'bandpass', 4); noise(env(effects, t + 0.05, 0.24, 0.08, 0.05, 0.4), t + 0.05, 0.6, 'bandpass', 900, 1).frequency.exponentialRampToValueAtTime(3200, t + 0.4); },   // a match struck, then the rush of flame
      hurt: t => { thump(effects, t, 130, 50, 0.2, 0.4); const o = osc(env(effects, t, 0.08, 0.01, 0.03, 0.12), 'sawtooth', 220, t, t + 0.2); o.frequency.exponentialRampToValueAtTime(110, t + 0.16); },
      chop: t => { thump(effects, t + 0.12, 240, 90, 0.1, 0.45); tick(effects, t + 0.12, 900, 0.07, 0.3, 'bandpass', 2); },
      dig: t => { tick(effects, t + 0.12, 2600, 0.05, 0.25, 'bandpass', 6); PLAY.bell(effects, 84, t + 0.12, 0.1, 0.06); thump(effects, t + 0.12, 150, 70, 0.08, 0.2); },
      forge: t => { PLAY.bell(effects, 79, t + 0.1, 0.3, 0.14); tick(effects, t + 0.1, 3500, 0.06, 0.2); },
      fish: t => { noise(env(effects, t, 0.16, 0.02, 0, 0.3), t, 0.4, 'lowpass', 1400).frequency.exponentialRampToValueAtTime(300, t + 0.3); thump(effects, t + 0.1, 500, 900, 0.07, 0.08); },
      cook: t => noise(env(effects, t, 0.07, 0.1, 0.2, 0.3), t, 0.7, 'highpass', 4000),
      oar: t => { noise(env(effects, t, 0.09, 0.09, 0, 0.22), t, 0.34, 'lowpass', 900).frequency.exponentialRampToValueAtTime(320, t + 0.3); thump(effects, t + 0.02, 130, 80, 0.09, 0.12); },
      step: t => tick(effects, t, 500 + Math.abs(rnd()) * 400, 0.05, 0.09, 'lowpass'),
      coin: () => chime([88, 93], 0.06, 0.08),
      xp: () => chime([81], 0, 0.045, 'harp'),
      loot: () => chime([76, 83, 88], 0.07, 0.08),
      level: () => chime([72, 76, 79, 84, 88], 0.1, 0.12),
      win: () => chime([67, 72, 76, 79, 84, 79, 84, 88], 0.16, 0.14, 'horn'),
      growl: t => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.connect(effects); const o = osc(env(f, t, 0.3, 0.06, 0.15, 0.25), 'sawtooth', 75, t, t + 0.55); o.frequency.linearRampToValueAtTime(55, t + 0.45); osc(env(f, t, 0.15, 0.06, 0.15, 0.25), 'square', 79, t, t + 0.55); },
      die: t => { const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 3; f.connect(effects); const o = osc(env(f, t, 0.5, 0.02, 0.15, 0.45), 'sawtooth', 190, t, t + 0.7); o.frequency.exponentialRampToValueAtTime(45, t + 0.65); SFX.squelch(t + 0.05); },
      click: t => tick(effects, t, 2500, 0.03, 0.08, 'bandpass', 3),
      squelch: t => { thump(effects, t, 110, 38, 0.18, 0.55); const f = noise(env(effects, t, 0.35, 0.01, 0.03, 0.2), t, 0.3, 'lowpass', 2200, 6); f.frequency.exponentialRampToValueAtTime(180, t + 0.24); },
      static: t => { for (let i = 0; i < 14; i++) { const at = t + i * 0.055 + rnd() * 0.02; noise(env(effects, at, 0.05 + Math.abs(rnd()) * 0.09, 0.004, 0.03, 0.02), at, 0.07, 'bandpass', 1400 + Math.abs(rnd()) * 3800, 1.4); } },
      behind: t => { for (const [d, v] of [[0, 0.22], [0.52, 0.17]]) { thump(effects, t + d, 95, 50, 0.09, v); tick(effects, t + d, 420, 0.07, v * 0.6, 'lowpass'); } },
      heart: t => { thump(effects, t, 70, 36, 0.14, 0.75); thump(effects, t + 0.19, 62, 34, 0.12, 0.5); },
      sting: t => { for (const f of [311, 330, 466, 622]) { const o = osc(env(effects, t, 0.035, 0.7, 0.2, 1.2), 'sawtooth', f, t, t + 2.2); o.frequency.linearRampToValueAtTime(f * 1.06, t + 2); } },
      whisper: t => { for (let k = 0; k < 7; k++) { const at = t + k * 0.13 + Math.abs(rnd()) * 0.07; noise(env(place(effects, rnd()), at, 0.2, 0.03, 0.02, 0.09), at, 0.18, 'bandpass', 1400 + Math.abs(rnd()) * 2600, 7); } },
      scream: t => { for (const [f, d] of [[880, -20], [932, 14], [1318, 0]]) { const o = osc(env(effects, t, 0.13, 0.02, 0.3, 0.35), 'sawtooth', f, t, t + 0.75, d); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.12); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.65); osc(env(effects, t, 0.05, 0.02, 0.2, 0.3), 'square', 37, t, t + 0.6); } noise(env(effects, t, 0.24, 0.02, 0.25, 0.35), t, 0.7, 'bandpass', 2400, 2); },
      toll: t => { for (const k of [0, 1.3]) for (const [m, v] of [[38, 0.3], [45, 0.14], [53, 0.07]]) PLAY.bell(effects, m, t + k, 2, v); },
    };

    // the noise of a place, a second or so at a time
    function ambient(kind, t) {
      const r = () => Math.abs(rnd());
      if (r() < 0.05) { const at = t + r() * 0.4, side = place(air, rnd() < 0 ? -0.8 : 0.8); for (const [d, len, f] of [[0, 0.7, 900], [1.15, 0.9, 620]]) noise(env(side, at + d, 0.05, len * 0.55, 0.05, len * 0.4), at + d, len + 0.1, 'bandpass', f, 2.5); }   // someone breathing close by
      else if (r() < 0.02) SFX.whisper(t + r());
      else if (r() < 0.018) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.connect(room); const o = osc(env(f, t, 0.12, 0.2, 0.3, 0.9), 'sawtooth', 620, t, t + 1.6); o.frequency.linearRampToValueAtTime(880, t + 0.4); o.frequency.exponentialRampToValueAtTime(260, t + 1.5); }   // someone, far off
      else if (r() < 0.02) for (let k = 0; k < 3; k++) thump(air, t + k * 0.55, 90, 45, 0.2, 0.5);   // three knocks
      const wind = (f, v) => noise(env(air, t, v, 0.6, 0.2, 0.9), t, 1.8, 'bandpass', f * (0.8 + r() * 0.5), 0.8).frequency.linearRampToValueAtTime(f * (0.7 + r()), t + 1.6);
      if (kind === 'snow') wind(500, 0.2);
      else if (kind === 'sand') wind(900, 0.13);
      else if (kind === 'ash') { noise(env(air, t, 0.22, 0.5, 0.3, 0.8), t, 1.7, 'lowpass', 130); if (r() < 0.6) tick(air, t + r(), 2500, 0.03, 0.12, 'bandpass', 4); }
      else if (kind === 'night') { for (let c = 0; c < 2; c++) { const at = t + r() * 0.8, f = 4200 + r() * 500; for (let k = 0; k < 4; k++) osc(env(place(air, c ? 0.6 : -0.6), at + k * 0.055, 0.016, 0.005, 0.01, 0.02), 'sine', f, at + k * 0.055, at + k * 0.055 + 0.05); } }
      else if (kind === 'day') wind(260, 0.11);
      else if (false) { const at = t + r() * 0.6, f = 2200 + r() * 1800, to = place(air, rnd() * 0.8); for (let k = 0; k < 1 + r() * 4; k++) { const o = osc(env(to, at + k * 0.13, 0.03, 0.01, 0.02, 0.06), 'sine', f, at + k * 0.13, at + k * 0.13 + 0.12); o.frequency.exponentialRampToValueAtTime(f * (r() < 0.5 ? 1.35 : 0.75), at + k * 0.13 + 0.09); } }
      else if (kind === 'fire') { wind(300, 0.05); for (let k = 0; k < 7; k++) tick(air, t + r(), 1500 + r() * 3000, 0.015, 0.14 * r(), 'bandpass', 2); }
      else if (kind === 'water' || kind === 'boat') {
        // a slow wave that rolls in and draws back, with little laps and drips on top
        const swell = noise(env(air, t, 0.24, 0.7, 0.1, 0.9), t, 1.8, 'lowpass', 280); swell.frequency.linearRampToValueAtTime(650 + r() * 250, t + 0.7); swell.frequency.linearRampToValueAtTime(250, t + 1.7);
        for (let k = 0; k < (kind === 'boat' ? 3 : 1); k++) if (r() < 0.75) { const at = t + 0.1 + r() * 0.9, f = 280 + r() * 260, o = osc(env(place(air, rnd() * 0.7), at, 0.05, 0.012, 0.01, 0.09), 'sine', f, at, at + 0.14); o.frequency.exponentialRampToValueAtTime(f * 2.1, at + 0.1); }
        if (kind === 'boat' && r() < 0.3) { const at = t + r() * 0.5, o = osc(env(air, at, 0.018, 0.12, 0.05, 0.3), 'triangle', 90 + r() * 30, at, at + 0.5); o.frequency.linearRampToValueAtTime(130 + r() * 40, at + 0.4); }   // timbers creak
      }
    }

    return { ac, master, step, ambient, sfx: (name, delay = 0) => SFX[name] && SFX[name](ac.currentTime + delay), at: (name, t) => SFX[name](t), names: Object.keys(SFX) };
  }

  // ---------- the live band ----------
  let live = null, pick = () => 'off', here = () => null, volume = 0.6, playing = '', i = 0, next = 0, breath = 0;
  function run() {
    const now = live.ac.currentTime, name = pick(), tune = TUNES[name];
    if (name !== playing) { playing = name; i = 0; next = now + 0.1; }
    // notes are lined up a little ahead, so they stay in time whatever the game is doing
    if (next < now - 0.5) next = now + 0.05;
    while (tune && next < now + 0.35) { live.step(tune, i++, next); next += 30 / tune.bpm; }
    if (now >= breath) { breath = now + 1.1; const k = here(); if (k) live.ambient(k, now + 0.05); }
  }
  function start(choose, place) {
    if (live) return live.ac.resume();
    pick = choose; here = place;
    live = studio(new AudioContext()); live.master.gain.value = volume;
    setInterval(run, 90);
  }
  return { TUNES, studio, start, sfx: (name, delay) => live && live.sfx(name, delay), volume(v) { volume = v; if (live) live.master.gain.value = v; } };
})();
