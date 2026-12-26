/* Ekran końcowy: logo wpada jak meteor, a litery spadają jedna po drugiej. Płótno 2D. */
window.METEOR_TITLE = (function () {
  'use strict';
  const DATA = window.METEOR_DATA;
  const canvas = document.getElementById('pixels'), ctx = canvas.getContext('2d');
  const logoBox = document.getElementById('logo'), titleBox = document.getElementById('title');

  // Litery napisu, '#' to piksel. Chcesz inny tekst? Dodaj brakujące litery i zmień WORD.
  const _ = '';
  const GLYPHS = {
    M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
    S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
    e: [_, _, '.###.', '#...#', '#####', '#....', '.####'],
    t: ['.#.', '.#.', '###', '.#.', '.#.', '.#.', '..#'],
    o: [_, _, '.###.', '#...#', '#...#', '#...#', '.###.'],
    r: [_, _, '#.##', '##..', '#...', '#...', '#...']
  };
  const WORD = 'MeteorSMP', ACCENT = 6, ROWS = 8; // od litery ACCENT napis jest w kolorze ognia
  const INK = '#f3f8ff', INK2 = '#28dcf5', SHADE = '#1a2358', FLAME = ['#ffffff', '#a4eff7', '#28dcf5', '#2f72e1', '#2d3db0', '#26267c'];
  const LAND = 0.42, FIRST = 0.62, GAP = 0.075, DROP = 0.17, DONE = 2.4; // chwile lądowania logo i liter

  const glyphW = (c) => Math.max(...GLYPHS[c].map((r) => r.length)), wordW = (w) => [...w].reduce((s, c) => s + glyphW(c) + 1, -1);
  const rand = (i) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
  let logo, sparks = [], letters = [], lp = 8, tp = 8, lx = 0, ly = 0, W = 0, H = 0, lastKey = '';

  function layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3), vw = window.innerWidth, vh = window.innerHeight;
    W = Math.round(vw * dpr); H = Math.round(vh * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const cols = wordW(WORD);
    const cell = (v) => Math.max(1, Math.floor(v * dpr)); // zawsze pełne piksele ekranu
    tp = cell(Math.min((vw - 48) / (cols + 1), vw * 0.36 / cols, vh * 0.085 / 7, 10) * (vw < 760 ? 1.0 : 1) + (vw < 760 ? 1.2 : 0));
    lp = cell(Math.min(vh * (vw < 760 ? 0.17 : 0.25) / 26, vw * 0.42 / 27, 12));
    logoBox.style.width = 27 * lp / dpr + 'px'; logoBox.style.height = 26 * lp / dpr + 'px';
    titleBox.style.width = (cols + 1) * tp / dpr + 'px'; titleBox.style.height = ROWS * tp / dpr + 'px';
    const L = logoBox.getBoundingClientRect(), K = titleBox.getBoundingClientRect(), snap = (v) => Math.round(v * dpr);
    lx = snap(L.left); ly = snap(L.top); const tx = snap(K.left), ty = snap(K.top);

    // logo jako gotowy obrazek, luźne iskry osobno
    logo = document.createElement('canvas'); logo.width = 27 * lp; logo.height = 26 * lp; sparks = [];
    const g = logo.getContext('2d'), loose = ['25,7', '25,8', '23,11', '24,11', '22,13', '21,14', '22,14', '21,16', '20,17'];
    DATA.logo.forEach((row, r) => [...row].forEach((k, c) => {
      if (k === '.') return; const color = DATA.palette['ABCDEFGHIJKLMNOPQRSTUVWX'.indexOf(k)];
      if (loose.includes(c + ',' + r)) return sparks.push([c, r, color]);
      g.fillStyle = color; g.fillRect(c * lp, r * lp, lp, lp);
    }));
    letters = [];
    let gx = 0;
    [...WORD].forEach((ch, i) => {
      const cells = []; GLYPHS[ch].forEach((row, r) => [...row].forEach((k, c) => { if (k === '#') cells.push([c, r]); }));
      letters.push({ x: tx + gx * tp, y: ty, w: glyphW(ch), cells, ink: i < ACCENT ? INK : INK2, at: FIRST + i * GAP }); gx += glyphW(ch) + 1;
    });
    lastKey = '';
  }

  // pikselowe odpryski: pozycja liczona wprost z czasu
  function burst(x, y, age, count, size, power, seed, colors) {
    if (age < 0 || age > 0.9) return;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * rand(seed + i), v = power * (0.35 + rand(seed + i + 50) * 0.9), s = Math.round(size * (1 - age / (0.4 + rand(seed + i + 90) * 0.5))); if (s <= 0) continue;
      const px = x + Math.cos(a) * v * age * 1.6, py = y + Math.sin(a) * v * age + power * 1.7 * age * age;
      ctx.fillStyle = colors[Math.min(colors.length - 1, Math.floor(age * 7 + rand(seed + i + 7) * 2))]; ctx.fillRect(Math.round(px / size) * size, Math.round(py / size) * size, s, s);
    }
  }
  const ring = (age, amp, f, k) => age < 0 ? 0 : amp * Math.exp(-age * k) * Math.cos(age * f);

  // t: sekundy od początku; <0 = pusto, still = bez ruchu
  function draw(t, still) {
    const done = t > DONE, step = Math.floor(t * 9), key = t < 0 ? 'off' : done ? 's' + (still ? 0 : step) : 'a' + t;
    if (key === lastKey) return; lastKey = key;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); if (t < 0) return;
    if (!done) { // każde uderzenie wstrząsa całością
      let sx = ring(t - LAND, lp * 0.9, 70, 11), sy = ring(t - LAND, lp * 1.6, 58, 10);
      letters.forEach((l, i) => { sy += ring(t - l.at - DROP, tp * 0.45, 75, 18); sx += ring(t - l.at - DROP, tp * 0.22 * (i % 2 ? 1 : -1), 66, 18); });
      ctx.translate(Math.round(sx), Math.round(sy));
    }

    // logo wlatuje z prawego górnego rogu, zgodnie z kierunkiem ognia
    const far = Math.max(W, H) * 0.8, k = t / LAND, off = done ? 0 : k < 1 ? (1 - k) * far : ring(t - LAND, -lp * 2.2, 26, 9);
    if (k < 1) for (let i = 9; i > 0; i--) { const o = off + i * lp * 4.5; ctx.globalAlpha = 0.34 * (1 - i / 10); ctx.drawImage(logo, Math.round(lx + o * 0.8), Math.round(ly - o * 0.6)); }
    ctx.globalAlpha = 1; const ox = Math.round(off * 0.8), oy = -Math.round(off * 0.6);
    ctx.drawImage(logo, lx + ox, ly + oy);
    sparks.forEach(([c, r, color], i) => {
      const n = still ? 0 : (step + Math.floor(rand(i) * 9)) % 9, o = n > 6 ? 0 : n > 3 ? n - 3 : 0; if (n === 7) return;
      ctx.fillStyle = color; ctx.fillRect(lx + ox + (c + o) * lp, ly + oy + (r - o) * lp, lp, lp);
    });
    burst(lx + 9 * lp, ly + 17 * lp, t - LAND, 90, lp, H * 0.95, 11, FLAME);

    // litery: spadają ze smugą, lądują z odpryskiem
    letters.forEach((l, i) => {
      const q = (t - l.at) / DROP; if (q <= 0) return;
      const fall = q < 1 ? (1 - q) * H * 0.75 : 0, dy = q < 1 ? -Math.round(fall) : Math.round(ring(t - l.at - DROP, tp * 0.7, 42, 13));
      if (q < 1) for (let c = 0; c < l.w; c++) for (let j = 1; j < 9; j++) { ctx.globalAlpha = 0.6 * (1 - j / 9); ctx.fillStyle = FLAME[Math.min(5, j >> 1)]; ctx.fillRect(l.x + c * tp, l.y + dy - j * tp * 2, tp, tp * 2); }
      ctx.globalAlpha = 1;
      const sh = Math.max(1, Math.round(tp / 2)); // twardy cień o pół piksela
      ctx.fillStyle = SHADE; for (const [c, r] of l.cells) ctx.fillRect(l.x + c * tp + sh, l.y + r * tp + sh + dy, tp, tp);
      ctx.fillStyle = l.ink; for (const [c, r] of l.cells) ctx.fillRect(l.x + c * tp, l.y + r * tp + dy, tp, tp);
      burst(l.x + l.w * tp / 2, l.y + 7 * tp, t - l.at - DROP, 9, Math.max(2, tp >> 1), H * 0.42, 40 + i * 20, ['#ffffff', '#f3f8ff', '#a4eff7', '#2f72e1', '#26267c']);
    });
  }
  return { layout, draw, beats: { land: LAND, letters: [...WORD].map((c, i) => FIRST + i * GAP + DROP), events: 1.55 } };
})();
