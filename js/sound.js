/* Dźwięk: wszystko syntezowane w przeglądarce, bez plików audio. Idzie za osią czasu filmu. */
window.METEOR_SOUND = (function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const mix = (a, b, k) => a + (b - a) * k, slide = (a, b, k) => a * Math.pow(b / a, clamp(k, 0, 1));
  const bump = (t, at, w) => Math.exp(-Math.pow((t - at) / w, 2));

  /* ---------- silnik: ctx może być zwykły albo offline (do pomiarów) ---------- */
  function engine(ctx, out, CUT) {
    const beats = window.METEOR_TITLE.beats;
    const rate = ctx.sampleRate;
    const buffer = (sec, ch, fill) => { const b = ctx.createBuffer(ch, Math.floor(sec * rate), rate); for (let c = 0; c < ch; c++) fill(b.getChannelData(c)); return b; };
    const white = buffer(3, 2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    const brown = buffer(5, 2, (d) => {
      let v = 0; for (let i = 0; i < d.length; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.5; }
      const n = Math.floor(rate * 0.2), L = d.length; for (let i = 0; i < n; i++) { const k = i / n; d[L - n + i] = d[L - n + i] * (1 - k) + d[0] * k; } // bez trzasku na pętli
    });
    const sparks = buffer(4, 2, (d) => { for (let n = 0; n < 150; n++) { const p = Math.floor(Math.random() * (d.length - 900)), a = Math.pow(Math.random(), 3), l = 60 + Math.random() * 500; for (let i = 0; i < 900; i++) d[p + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / l * 3); } });
    const hall = buffer(3.6, 2, (d) => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); });

    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    const loop = (buf, to, speed) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = speed || 1; s.connect(to); s.start(); return s; };

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9; limiter.knee.value = 6; limiter.ratio.value = 14; limiter.attack.value = 0.003; limiter.release.value = 0.22;
    limiter.connect(gain(0.86, out)); // zapas, żeby huk nie przesterował
    const drive = ctx.createWaveShaper(), curve = new Float32Array(2049); // nasycenie: bas słychać też na małych głośnikach
    for (let i = 0; i < 2049; i++) curve[i] = Math.tanh((i / 1024 - 1) * 2.6) / Math.tanh(2.6);
    drive.curve = curve; drive.oversample = '2x'; drive.connect(limiter);
    const reverb = ctx.createConvolver(); reverb.buffer = hall; reverb.connect(gain(0.55, limiter));
    const beds = gain(0.75, drive);

    // warstwy ciągłe
    const layer = (src, type, f, q, speed) => { const g = gain(0, beds), b = filter(type, f, q, g); loop(src, b, speed); return { g: g.gain, f: b.frequency }; };
    const rumble = layer(brown, 'lowpass', 120, 0.7), wind = layer(white, 'bandpass', 500, 0.8), hiss = layer(white, 'bandpass', 1500, 9, 0.8), fire = layer(sparks, 'highpass', 900, 0.5);
    const motorG = gain(0, beds), motorF = filter('lowpass', 220, 2, motorG);
    const motor = [0, 9, -7].map((c) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 48; o.detune.value = c; o.connect(motorF); o.start(); return o; });
    const pad = (notes, cut) => {
      const g = gain(0, beds); g.connect(reverb); const f = filter('lowpass', cut, 0.5, g);
      notes.forEach((n, i) => {
        const v = gain(0.5 / notes.length, f), lfo = ctx.createOscillator(), depth = gain(0.22 / notes.length, v.gain); lfo.frequency.value = 0.07 + i * 0.031; lfo.connect(depth); lfo.start();
        [-5, 5].forEach((c) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = n; o.detune.value = c; o.connect(v); o.start(); });
      });
      return g.gain;
    };
    const padSpace = pad([55, 110, 164.8, 220, 329.6, 493.9], 1800), padNight = pad([87.3, 130.8, 174.6, 261.6, 329.6, 392, 523.3], 2400);

    /* pojedyncze dźwięki; po przeskoku w filmie cała szyna jest wyciszana i wymieniana */
    let bus = gain(0.8, drive); bus.connect(reverb);
    const env = (g, at, peak, rise, fall) => { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + rise); g.gain.exponentialRampToValueAtTime(0.0001, at + rise + fall); };
    function noiseHit(buf, type, f0, f1, q, peak, rise, fall, wait) {
      const at = ctx.currentTime + (wait || 0), g = gain(0, bus), b = filter(type, f0, q, g), s = ctx.createBufferSource(), len = rise + fall;
      b.frequency.setValueAtTime(f0, at); b.frequency.exponentialRampToValueAtTime(f1, at + len); env(g, at, peak, rise, fall);
      s.buffer = buf; s.loop = true; s.connect(b); s.start(at, Math.random() * 2); s.stop(at + len + 0.05);
    }
    function tone(type, f0, f1, peak, rise, fall, wait) {
      const at = ctx.currentTime + (wait || 0), g = gain(0, bus), o = ctx.createOscillator(), len = rise + fall;
      o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + Math.min(len, 1.6)); env(g, at, peak, rise, fall);
      o.connect(g); o.start(at); o.stop(at + len + 0.05);
    }

    const thud = (peak, f) => { tone('sine', f, f * 0.4, peak, 0.004, 0.26); noiseHit(brown, 'lowpass', 1500, 160, 0.8, peak * 0.9, 0.004, 0.16); };
    // instrumenty: bęben, bas, akord, wybuch, pękanie skały, wypalanie napisu
    const kick = (p) => { tone('sine', 150, 42, p, 0.004, 0.24); noiseHit(white, 'highpass', 5000, 3000, 0.5, p * 0.12, 0.002, 0.05); };
    const bass = (f, p) => { tone('triangle', f, f, p, 0.008, 0.34); tone('sawtooth', f, f, p * 0.22, 0.008, 0.2); };
    const chord = (notes, p, len, w) => notes.forEach((n, i) => { tone('triangle', n, n, p, 0.01, len, (w || 0) + i * 0.012); tone('sawtooth', n, n, p * 0.18, 0.01, len * 0.5, (w || 0) + i * 0.012); });
    const boom = (p) => { noiseHit(white, 'lowpass', 9000, 130, 0.6, 1.2 * p, 0.005, 0.9); noiseHit(brown, 'lowpass', 1000, 60, 0.7, 1.8 * p, 0.02, 1.8); tone('sine', 130, 28, 1.4 * p, 0.005, 1.6); };
    const rocks = (n, len) => { for (let i = 0; i < n; i++) noiseHit(brown, 'bandpass', 500 + Math.random() * 2400, 220, 1.1, 0.3 + Math.random() * 0.5, 0.002, 0.1, Math.pow(Math.random(), 1.4) * len); };
    const burn = (notes) => { // meteor przelatuje przed napisem: szum, trzask ognia i akord, gdy litery stygną
      noiseHit(white, 'bandpass', 420, 3000, 0.7, 0.75, 0.62, 0.7); tone('sawtooth', 62, 150, 0.2, 0.5, 0.7); for (let i = 0; i < 22; i++) noiseHit(white, 'highpass', 2500 + Math.random() * 3000, 1500, 0.8, 0.10 + Math.random() * 0.16, 0.001, 0.05, 0.2 + i * 0.045);
      tone('sine', 110, 36, 0.8, 0.01, 0.9, 0.62); chord(notes, 0.16, 2.2, 0.72); };
    const blow = () => { noiseHit(white, 'bandpass', 3600, 420, 0.7, 0.6, 0.1, 0.9); tone('sine', 90, 34, 0.6, 0.02, 0.8); };
    const cues = [
      [CUT.whip, () => { noiseHit(white, 'bandpass', 260, 1400, 0.8, 0.34, 0.75, 0.7); tone('sine', 80, 34, 0.45, 0.3, 1.4); }],
      [CUT.pass - 0.6, () => { noiseHit(white, 'bandpass', 1900, 300, 0.8, 0.8, 0.5, 1.0); tone('sawtooth', 110, 44, 0.18, 0.45, 0.9); }], // meteor dolatuje
      [CUT.split - 0.85, () => { tone('sawtooth', 90, 420, 0.16, 0.8, 0.06); rocks(9, 0.8); }],
      [CUT.split, () => { boom(0.85); rocks(14, 0.6); }], // pęknięcie
      [CUT.gold, () => burn([261.6, 349.2, 440, 523.3])], [CUT.goldOut, blow], [CUT.pink, () => burn([293.7, 349.2, 440, 587.3])], [CUT.pinkOut, blow],
      [CUT.smash - 0.8, () => { noiseHit(white, 'bandpass', 300, 2600, 0.8, 0.5, 0.75, 0.06); tone('sawtooth', 70, 240, 0.18, 0.75, 0.06); }],
      [CUT.smash, () => { boom(1.15); rocks(34, 1.5); chord([174.6, 220, 261.6, 349.2, 523.3], 0.15, 2.0, 0.3); }], // asteroida
      [CUT.rush, () => { noiseHit(white, 'bandpass', 500, 4200, 0.7, 0.7, 0.05, 1.0); tone('sine', 120, 30, 1.0, 0.01, 1.2); tone('sawtooth', 55, 170, 0.16, 0.3, 1.5); }],
      [CUT.entry - 0.08, () => { noiseHit(white, 'lowpass', 8000, 400, 0.5, 0.7, 0.08, 1.2); tone('sine', 120, 30, 0.95, 0.02, 1.2); }],
      [CUT.impact - 1.88, () => noiseHit(white, 'bandpass', 1600, 420, 0.7, 0.45, 0.1, 0.4)], [CUT.impact - 1.42, () => noiseHit(white, 'bandpass', 1900, 420, 0.7, 0.45, 0.1, 0.4)], // chmury
      [CUT.impact, () => {
        noiseHit(white, 'lowpass', 10000, 120, 0.6, 1.5, 0.005, 1.3); noiseHit(brown, 'lowpass', 1100, 60, 0.7, 2.6, 0.03, 3.2);
        tone('sine', 140, 26, 1.6, 0.006, 2.4); tone('triangle', 62, 24, 0.8, 0.02, 2.0, 0.05);
        for (let i = 0; i < 4; i++) { const w = 0.28 + i * 0.3; noiseHit(white, 'lowpass', 4500, 150, 0.7, 0.6 - i * 0.1, 0.006, 0.6, w); tone('sine', 100 - i * 9, 30, 0.7 - i * 0.12, 0.008, 0.7, w); }
        rocks(30, 2.4);
      }],
      [CUT.impact + 0.3, () => noiseHit(white, 'bandpass', 1800, 160, 0.6, 1.0, 0.07, 0.9)], // fala dolatuje do kamery
      [CUT.title, () => noiseHit(white, 'bandpass', 3200, 500, 0.8, 0.55, beats.land * 0.85, 0.35)], [CUT.title + beats.land, () => { thud(1.0, 120); noiseHit(white, 'highpass', 2500, 1200, 0.5, 0.16, 0.004, 0.5); }],
      [CUT.title + beats.events, () => { chord([349.2, 523.3, 659.3], 0.12, 1.6, 0.18); chord([440, 587.3, 880], 0.12, 2.4, 0.36); }]
    ];
    // rytm niesie cały lot przez kosmos, od pierwszego napisu do wejścia w atmosferę
    for (let t = CUT.gold + 0.7, i = 0; t < CUT.entry - 0.3; t += 0.5, i++) {
      if (Math.abs(t - CUT.smash) < 0.45) continue; const n = [87.3, 87.3, 73.4, 65.4][(i >> 2) % 4];
      cues.push([t, () => { kick(0.55); bass(n, 0.38); }], [t + 0.25, () => { bass(n * 2, 0.18); noiseHit(white, 'highpass', 7000, 6000, 0.6, 0.12, 0.002, 0.05); }]);
    }
    beats.letters.forEach((b, i) => cues.push([CUT.title + b, () => thud(0.42, 190 + (i % 3) * 24)])); // litery lądują
    cues.sort((a, b) => a[0] - b[0]);

    let last = -1, lastSet = -1;
    const set = (p, v) => p.setTargetAtTime(v, ctx.currentTime, 0.06);
    function update(t) {
      const step = t - last;
      if (step < 0 || step > 0.3) { // przeskok: stare dźwięki milkną, nadrabiania nie ma
        const old = bus; old.gain.setTargetAtTime(0, ctx.currentTime, 0.05); setTimeout(() => old.disconnect(), 600);
        bus = gain(0.8, drive); bus.connect(reverb); lastSet = -1;
      } else for (const c of cues) if (c[0] > last && c[0] <= t) c[1]();
      last = t;
      if (Math.abs(t - lastSet) < 0.045) return; lastSet = t;

      const I = CUT.impact, fly = smooth(CUT.whip + 0.4, CUT.pass, t) * (1 - smooth(CUT.entry - 0.05, CUT.entry + 0.1, t)), rush = smooth(CUT.rush, CUT.entry, t);
      const dive = smooth(CUT.entry, CUT.entry + 0.3, t) * (t < CUT.ground ? 1 : 0), fall = t >= CUT.ground && t < I ? (t - CUT.ground) / (I - CUT.ground) : -1;
      const near = fly * (0.5 + 0.5 * bump(t, CUT.pass, 0.35) + 0.55 * rush), after = t > I ? 1 : 0, calm = smooth(CUT.title, CUT.title + 1.5, t), idle = mix(1, 0.4, smooth(CUT.end + 8, CUT.end + 18, t));
      beds.gain.setTargetAtTime(t > I - 0.17 && t < I ? 0 : 0.75, ctx.currentTime, 0.025); // wstrzymanie oddechu przed hukiem
      set(rumble.g, 0.95 * near + 0.95 * dive + (fall >= 0 ? 0.15 + 0.45 * fall : 0) + after * 0.5 * Math.exp(-(t - I) * 0.7));
      set(rumble.f, 130 + 170 * near + 260 * dive + (fall >= 0 ? 200 * fall : 0));
      set(wind.g, 0.10 * near + 0.16 * rush * fly + 0.34 * dive * mix(0.7, 1, smooth(CUT.entry, CUT.ground, t)) + (fall >= 0 ? 0.03 + 0.12 * fall : 0) + 0.014 * calm * idle * (1 + 0.5 * Math.sin(t * 0.5)));
      set(wind.f, 420 + 500 * near + 1900 * rush * fly + 900 * dive + (fall >= 0 ? 300 : 0));
      set(hiss.g, fall >= 0 ? 0.12 + 0.5 * fall * fall : 0); set(hiss.f, fall >= 0 ? slide(1900, 520, fall) : 1900);
      set(fire.g, 0.5 * near + 0.35 * dive + (fall >= 0 ? 0.25 * fall : 0) + after * 0.22 * Math.exp(-(t - I) * 0.35));
      set(motorG.gain, 0.17 * near + 0.2 * dive + (fall >= 0 ? 0.05 + 0.12 * fall : 0)); set(motorF.frequency, 180 + 260 * near + 900 * rush * fly + 320 * dive);
      motor.forEach((o) => set(o.frequency, 44 + 46 * rush * fly + 18 * dive));
      set(padSpace, 0.21 * smooth(0.1, 1.2, t) * (1 - 0.55 * smooth(CUT.whip, CUT.whip + 1.5, t)) * (1 - smooth(CUT.entry - 1, CUT.entry, t)));
      set(padNight, 0.23 * smooth(CUT.impact + 1.6, CUT.title + 1.5, t) * idle);
    }
    return { update };
  }

  /* ---------- uruchamianie: bez przycisków ---------- */
  function create(CUT, silent) {
    const Ctx = window.AudioContext || window.webkitAudioContext, none = { update() {}, stop() {}, state: {} }; if (!Ctx || silent) return none;
    let ctx, eng, stopped = false;
    try { ctx = new Ctx(); const master = ctx.createGain(); master.gain.value = 0.95; master.connect(ctx.destination); eng = engine(ctx, master, CUT); } catch (e) { return none; }
    const wake = () => { if (!document.hidden && !stopped && ctx.state !== 'running') ctx.resume().catch(() => {}); };
    // przeglądarki trzymają dźwięk do pierwszego kliknięcia lub klawisza, wtedy włącza się sam
    ['pointerup', 'click', 'touchend', 'keydown'].forEach((n) => window.addEventListener(n, wake));
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else wake(); });
    wake();
    return { update(t) { stopped = false; if (ctx.state === 'running') eng.update(t); }, stop() { stopped = true; ctx.suspend(); }, get blocked() { return ctx.state !== 'running'; }, get state() { return { ctx: ctx.state }; } };
  }
  return { create, engine };
})();
