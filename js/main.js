/* Reżyseria: oś czasu, kamera, efekty i napisy. Czasy podane w sekundach. */
(function () {
  'use strict';
  const root = document.documentElement, title = window.METEOR_TITLE;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  const CUT = {
    wait: 1.6,      // tu film czeka na kliknięcie, jeśli przeglądarka blokuje dźwięk
    whip: 4.0,      // kamera obraca się do meteoru
    pass: 5.9,      // meteor dolatuje do kamery i lecą razem
    split: 8.2,     // meteor pęka na złoty i różowy, dalej lecą razem
    gold: 9.2,      // złoty wypala napis „Golden Hour”
    goldOut: 13.0,  // pęd zwiewa napis, kamera przechodzi przed meteorami na drugą stronę
    pink: 14.4,     // różowy wypala napis „Wojny Magazynów”
    pinkOut: 18.2,
    smash: 19.7,    // oba przebijają asteroidę, za nią Ziemia
    rush: 20.3,     // przyspieszenie w stronę Ziemi
    entry: 22.2,    // wejście w atmosferę, białe światło
    ground: 23.8,   // ujęcie z ziemi
    impact: 24.8,   // wspólne uderzenie
    title: 27.3,    // logo i eventy
    end: 30.1
  };

  /* ---------- wersja bez WebGL ---------- */
  function fallback() {
    root.classList.add('no3d', 'ended');
    title.layout(); title.draw(99, true);
    window.addEventListener('resize', () => { title.layout(); title.draw(99, true); });
  }
  if (!window.THREE) return fallback();

  const T = window.THREE, W = window.METEOR_WORLD, A = window.METEOR_ACTS, { smooth, mix, clamp } = W;
  const low = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: document.getElementById('scene'), antialias: false, powerPreference: 'high-performance' }); }
  catch (e) { return fallback(); }
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;

  /* ---------- sceny ---------- */
  const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
  const land = W.makeLand(low, renderer), whole = W.makeMeteor(low, 'blue'), gold = W.makeMeteor(low, 'gold'), pink = W.makeMeteor(low, 'pink'), blast = W.makeBlast(low, 'gold'), shooters = W.makeShooters();
  const u = V(0.42, 0.3, 1).normalize(), f = u.clone().negate();             // u: od Ziemi do meteoru, f: kierunek lotu
  const r = V().crossVectors(f, UP).normalize(), w = V().crossVectors(r, f); // prawo i góra względem lotu
  const space = W.makeSpace(low, V().addScaledVector(r, 0.72).addScaledVector(w, 0.42).addScaledVector(u, 0.5).normalize(), renderer);
  // Europa ustawiona naprzeciw meteoru, północ w górę
  (function () {
    const basis = (d) => { const n = UP.clone().addScaledVector(d, -UP.dot(d)).normalize(); return new T.Matrix4().makeBasis(d, n, V().crossVectors(d, n)); };
    space.earth.quaternion.setFromRotationMatrix(basis(u).multiply(basis(space.aim).transpose()));
  })();
  const dust = W.makeDust(u.clone().multiplyScalar(space.R + 150), u, 10400, low); space.scene.add(dust);
  const glowS = new T.PointLight('#3fc4ff', 900, 0, 2); const glowP = new T.PointLight('#ff5fc0', 0, 0, 2); space.scene.add(glowS, glowP);
  const key = new T.PointLight('#f1e6ff', 0, 0, 2); space.scene.add(key); // doświetla przód meteoru
  const HIT = V(2, 32, 2), sky = V(0.55, 0.6, -0.42).normalize(), dive = sky.clone().negate();
  const side = V().crossVectors(dive, UP).normalize(), over = V().crossVectors(side, dive);
  blast.group.position.copy(HIT); land.scene.add(blast.group, shooters);
  // kosmos: pas asteroid, napisy i zderzenie
  const at = (t) => meteorAt(t, V()), STONES = ['#8d8798', '#77718a', '#645d78', '#524b66'], PURPLE = ['#a986d3', '#8d6bbb', '#6f4c9e', '#4d486b'];
  const crack = A.makeEmbers(low ? 200 : 420, { speed: 330, size: 1.9, life: 1.9 }), shards = A.makeShatter(low ? 34 : 60, PURPLE, f, { radius: 9, push: [22, 95], drag: [-90, 30], size: [0.35, 1.9], life: 2.2, glow: '1.6,.9,1.3', light: space.sunDir });
  const giant = A.makeGiant(), rubble = A.makeShatter(low ? 150 : 330, STONES, f, { radius: 92, push: [120, 380], drag: [20, 300], size: [1.0, 6.5], life: 2.6, glow: '2.2,1.1,1.5', light: space.sunDir }), dustup = A.makeEmbers(low ? 200 : 460, { speed: 900, size: 3.4, life: 1.6 });
  const signSets = [
    { at: CUT.gold, off: CUT.goldOut, zside: -1, dir: 1, pal: 'gold', color: '#ffd45c', text: ['Golden', 'Hour'] },
    { at: CUT.pink, off: CUT.pinkOut, zside: 1, dir: -1, pal: 'pink', color: '#ff7ecb', text: ['Wojny', 'Magazynów'] }
  ].map((o) => { const c = { dir: o.dir, pal: o.pal, color: o.color, sweep: 0.85 }; return Object.assign(o, { wide: A.makeSign([o.text.join(' ')], c), high: A.makeSign(o.text, c) }); });
  signSets.forEach((o) => space.scene.add(o.wide, o.high)); space.scene.add(crack, shards, giant, rubble, dustup);
  const back = f.clone().negate(), aside = r.clone().negate(), faceG = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(f, w, r)), faceP = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(back, w, aside));

  const distSpace = (t) => { if (t < CUT.rush) return 3300 + (CUT.rush - t) * 420; const s = t - CUT.rush; return Math.max(space.R, 3300 - 420 * s - 330 * s * s - 100 * s * s * s); };
  // prędkość tylko rośnie, aż do samego uderzenia
  const distSky = (s) => s <= 0 ? 0 : 1250 * s - 130 * s * s;
  const meteorAt = (t, o) => t < CUT.entry ? o.copy(u).multiplyScalar(distSpace(t)) : o.copy(HIT).addScaledVector(sky, distSky(CUT.impact - t));
  [giant, rubble, dustup].forEach((m) => m.position.copy(at(CUT.smash))); giant.scale.setScalar(5.2);
  const belt = A.makeBelt(at(CUT.smash - 0.6), u, 420 * (CUT.smash - CUT.pass - 1), low); space.scene.add(belt);
  const camA = meteorAt(CUT.pass, V()).addScaledVector(r, 25).addScaledVector(w, 6);
  const lookA = r.clone().negate().addScaledVector(f, 0.12).addScaledVector(w, 0.10).normalize();
  space.moon.scale.setScalar(9); space.moon.position.copy(camA).addScaledVector(lookA, 1250).addScaledVector(f, 330).addScaledVector(w, 130);

  /* ---------- kamera: czysta funkcja czasu ---------- */
  const cam = new T.PerspectiveCamera(50, 1, 1, 14000);
  const seg = (a, b, t) => clamp((t - a) / (b - a), 0, 1);
  const m4 = new T.Matrix4(), p = V(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), tmp = V(), tgt = V(), eye = V();
  const facing = (from, to, out, up) => out.setFromRotationMatrix(m4.lookAt(from, to, up || UP));
  const wob = (t, k) => Math.sin(t * 31 + k * 9.1) * 0.5 + Math.sin(t * 47.3 + k * 4.7) * 0.3 + Math.sin(t * 19.7 + k * 2.3) * 0.4;
  const EYE = V(24, 74, 318), LAST = V(24, 88, 352), PITCH = 0.345, I = CUT.impact, far = 350;
  // gładki przejazd przez punkty [czas, wartości...]; styczne z sąsiednich punktów, na końcach postój
  function rail(keys) {
    const N = keys[0].length - 1, out = new Float64Array(N), slope = keys.map((k, i) => k.slice(1).map((v, c) => i && i < keys.length - 1 ? (keys[i + 1][c + 1] - keys[i - 1][c + 1]) / (keys[i + 1][0] - keys[i - 1][0]) : 0));
    return (t) => {
      let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
      const a = keys[i], b = keys[i + 1], h = b[0] - a[0], k = clamp((t - a[0]) / h, 0, 1), k2 = k * k, k3 = k2 * k;
      for (let c = 0; c < N; c++) out[c] = (2 * k3 - 3 * k2 + 1) * a[c + 1] + (k3 - 2 * k2 + k) * h * slope[i][c] + (3 * k2 - 2 * k3) * b[c + 1] + (k3 - k2) * h * slope[i + 1][c];
      return out;
    };
  }
  // kamera w układzie lecącym z meteorami: [czas, kąt okrążenia, odległość, wysokość, patrz-wyżej, kąt widzenia]
  // kąt 1.57 = z boku (Golden Hour), 0 = z przodu, -1.57 = z drugiego boku (Wojny Magazynów), -2.93 = za ogonem
  const ride = rail([
    [CUT.pass, 0.6, 43, 9, 0, 54],
    [CUT.pass + 1.3, 1.05, 50, 8, 0, 54],
    [CUT.split, 1.32, 84, 14, 0, 54],
    [CUT.gold + 0.3, 1.50, 176, 10, 4, 51],
    [CUT.gold + 1.4, 1.58, 186, 8, 6, 50],
    [CUT.goldOut - 0.6, 1.60, 180, 6, 6, 50],
    [CUT.goldOut + 0.1, 1.50, 170, 6, 6, 50],
    [(CUT.goldOut + CUT.pink) / 2 + 0.1, 0.10, 104, 22, 2, 58],
    [CUT.pink + 0.4, -1.42, 176, 10, 4, 51],
    [CUT.pink + 1.4, -1.55, 186, 8, 6, 50],
    [CUT.pinkOut - 0.6, -1.60, 180, 8, 6, 50],
    [CUT.pinkOut + 0.1, -1.72, 168, 8, 6, 50],
    [CUT.smash - 0.1, -2.80, 122, 36, 0, 54],
    [CUT.rush, -2.93, 112, 40, 0, 52]
  ]);
  // meteory względem środka lotu: [czas, do przodu, w górę, w bok]
  const G1 = CUT.gold, P1 = CUT.pink, mid = (CUT.goldOut + CUT.pink) / 2 + 0.1;
  const goldPath = rail([[CUT.split, 0, 0, 0], [G1 - 0.15, -98, -8, 14], [G1 + 0.12, -122, -12, 6], [G1 + 1.0, 96, -30, 0], [CUT.goldOut, 112, -30, 0], [mid, 30, 24, 22], [P1 + 0.3, 20, 50, 60], [CUT.pinkOut, 34, 52, 60], [CUT.pinkOut + 1, 0, 0, 0]]);
  const pinkPath = rail([[CUT.split, 0, 0, 0], [G1 - 0.1, 26, 36, -40], [G1 + 1, 20, 50, -60], [CUT.goldOut, 34, 52, -60], [mid, 4, -16, -22], [P1 - 0.1, -104, -10, -12], [P1 + 0.12, -122, -12, -6], [P1 + 1.0, 96, -30, 0], [CUT.pinkOut, 112, -30, 0], [CUT.pinkOut + 1, 0, 0, 0]]);
  function place(path, i, t, o) { // na końcu oba krążą wokół wspólnej osi
    const k = path(t), h = smooth(CUT.pinkOut + 0.1, CUT.pinkOut + 1, t), an = (t - CUT.pinkOut) * 3.3 + i * Math.PI, R = 25 * h;
    const fit = clamp(cam.aspect * clamp(1.25 / cam.aspect, 1, 1.75) * 0.56, 0.5, 1); // na telefonie tor jest węższy
    return meteorAt(t, o).addScaledVector(f, k[0] * fit).addScaledVector(w, k[1] + Math.sin(an) * R * 0.75).addScaledVector(r, k[2] + Math.cos(an) * R);
  }
  const landing = rail([
    [I, 24, 74, 318, 2, 92, 2, 50],
    [I + 0.7, 40, 108, 356, 2, 98, 2, 62],
    [I + 1.5, 86, 142, 372, 2, 108, 2, 58],
    [CUT.title + 0.2, LAST.x, LAST.y, LAST.z, 2, LAST.y + Math.tan(PITCH) * far, 2, 54]
  ]);

  const az = (v) => Math.atan2(v.x, v.z), el = (v) => Math.asin(clamp(v.y / v.length(), -1, 1)), dA = V(), dB = V(), rel = V();
  const jolt = (t, at, k) => t > at ? Math.exp(-(t - at) * k) : 0;
  function direct(t, out) {
    let fov = 50, shake = 0, roll = 0;
    meteorAt(t, p);
    if (t < CUT.entry) {
      // kamera stoi, a gdy meteor nadlatuje, płynnie rusza razem z nim i już go nie gubi
      const gap = (420 * (CUT.pass - t) - 34) / 55, x = 34 + 55 * (gap > 20 ? gap : Math.log(1 + Math.exp(gap))), k = ride(t), go = t - CUT.rush;
      rel.set(0, 0, 0).addScaledVector(f, x).addScaledVector(r, 25).addScaledVector(w, 7);
      const d = k[1] + 34 * smooth(0, 0.5, go) * (1 - smooth(0.5, 1.5, go)) - 26 * smooth(0.6, 1.9, go), h = k[2] - 14 * smooth(0.5, 1.8, go);
      tmp.set(0, 0, 0).addScaledVector(f, Math.cos(k[0]) * d).addScaledVector(r, Math.sin(k[0]) * d).addScaledVector(w, h);
      eye.copy(p).add(rel.lerp(tmp, smooth(CUT.pass - 0.1, CUT.pass + 1.1, t)));
      const ahead = smooth(CUT.pinkOut, CUT.smash + 0.1, t);
      tgt.copy(p).addScaledVector(u, 12 * smooth(CUT.pass - 0.7, CUT.pass + 0.6, t) * (1 - smooth(CUT.split, CUT.gold, t))).addScaledVector(w, k[3]);
      dB.copy(tgt).sub(eye).normalize(); // wzrok przechodzi z meteorów na Ziemię równym tempem
      if (ahead > 0) { tgt.copy(p).addScaledVector(f, 260).addScaledVector(w, -6).sub(eye).normalize(); const an = dB.angleTo(tgt), sn = Math.sin(an); if (sn > 1e-3) dB.multiplyScalar(Math.sin((1 - ahead) * an) / sn).addScaledVector(tgt, Math.sin(ahead * an) / sn); }
      if (t < CUT.whip + 1.55) { // spokojny obrót po poziomie: bez przechyłu i bez zjazdu w dół
        dA.copy(lookA).applyAxisAngle(UP, -t * 0.02);
        const e = smooth(CUT.whip, CUT.whip + 1.5, t); let turn = az(dB) - az(dA); turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        const A = az(dA) + turn * e, E = mix(el(dA), el(dB), e); dB.set(Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E));
      }
      const level = smooth(CUT.split, CUT.gold + 0.5, t) * (1 - smooth(CUT.pinkOut, CUT.smash, t)); // przy napisach kadr leży równo z torem lotu
      facing(eye, tmp.copy(eye).add(dB), q2, dA.copy(UP).lerp(w, level).normalize());
      fov = mix(48, 42, smooth(CUT.whip, CUT.whip + 1.3, t)); fov = mix(fov, k[4], smooth(CUT.pass - 0.4, CUT.pass + 1.2, t)); fov = mix(fov, 46, smooth(CUT.rush - 0.3, CUT.rush + 1.0, t));
      shake = 0.003 * smooth(CUT.pass - 0.6, CUT.pass, t) + 0.018 * jolt(t, CUT.split, 4) + 0.006 * (jolt(t, G1 + 0.6, 4) + jolt(t, P1 + 0.6, 4)) + 0.034 * jolt(t, CUT.smash, 3) + 0.016 * smooth(0, 1.9, go);
      roll = 0.12 * Math.sin(Math.PI * seg(CUT.goldOut, CUT.pink + 0.4, t)) + 0.14 * Math.sin(Math.PI * seg(CUT.pinkOut, CUT.rush + 0.2, t));
    } else if (t < CUT.ground) { // nurkowanie przez chmury za oboma meteorami
      const k = seg(CUT.entry, CUT.ground, t);
      eye.copy(p).addScaledVector(sky, mix(128, 96, k)).addScaledVector(side, mix(24, -20, smooth(0, 1, k))).addScaledVector(over, mix(26, 44, k));
      tgt.copy(p).addScaledVector(dive, 260); facing(eye, tgt, q2);
      fov = mix(86, 58, k); shake = mix(0.008, 0.016, k); roll = mix(-0.16, 0.14, smooth(0, 1, k));
    } else { // jedno ujęcie bez cięć: upadek, fala i niebo
      const a = t - I;
      if (a <= 0) { eye.copy(EYE); tgt.copy(HIT).setY(92).lerp(p, 0.46 * (1 - smooth(-0.9, 0, a))); fov = mix(58, 50, smooth(CUT.ground, I, t)); shake = 0.002 + 0.008 * seg(CUT.ground, I, t); }
      else {
        const k = landing(t), b = a - 0.3; eye.set(k[0], k[1], k[2]); tgt.set(k[3], k[4], k[5]); fov = k[6];
        shake = 0.028 * Math.exp(-a * 4) + 0.045 * jolt(b, 0, 3.2); roll = b > 0 ? 0.07 * Math.exp(-b * 2.6) * Math.sin(b * 9) : 0;
      }
      facing(eye, tgt, q2);
    }
    if (roll) q2.multiply(q1.setFromAxisAngle(tmp.set(0, 0, 1), roll));
    if (shake) { q2.multiply(q1.setFromAxisAngle(tmp.set(1, 0, 0), wob(t, 1) * shake)); q2.multiply(q1.setFromAxisAngle(tmp.set(0, 1, 0), wob(t, 2) * shake)); }
    out.pos.copy(eye); out.q.copy(q2); out.fov = fov;
  }

  /* ---------- obraz: bloom + smugi, winieta, błysk ---------- */
  // wygładzanie krawędzi tylko dla samej sceny, dalsze etapy pracują na zwykłym obrazie
  const smoothRT = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: low ? 2 : 4 });
  const composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false }));
  const copy = new T.ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 vUv;uniform sampler2D tDiffuse;void main(){gl_FragColor=texture2D(tDiffuse,vUv);}' });
  const base = { scene: space.scene, enabled: true, needsSwap: false, clear: false, renderToScreen: false,
    setSize(x, y) { smoothRT.setSize(x, y); },
    render(gl, write, read) { gl.setRenderTarget(smoothRT); gl.clear(); gl.render(this.scene, cam); copy.render(gl, read, smoothRT); } };
  const bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), 0.5, 0.55, 0.82);
  const bloomSize = bloom.setSize.bind(bloom); bloom.setSize = (x, y) => bloomSize(x / 2, y / 2); // poświata i tak jest miękka
  const grade = new T.ShaderPass({
    uniforms: { tDiffuse: { value: null }, uDir: { value: new T.Vector2() }, uZoom: { value: 0 }, uFlash: { value: 0 }, uTint: { value: V(1, 1, 1) }, uBlack: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec2 uDir;uniform float uZoom,uFlash,uBlack;uniform vec3 uTint;
      void main(){vec2 c=vUv-.5;vec3 o;
        if(uZoom+abs(uDir.x)+abs(uDir.y)>.002){o=vec3(0.);float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
          for(int i=0;i<14;i++){float k=(float(i)+j)/14.;o+=texture2D(tDiffuse,vUv-c*k*uZoom*smoothstep(.05,.6,length(c))+uDir*(k-.5)).rgb;}o/=14.;}
        else o=texture2D(tDiffuse,vUv).rgb;
        o*=1.-dot(c,c)*.62;o=mix(o,uTint,uFlash);gl_FragColor=vec4(o*(1.-uBlack),1.);}`
  });
  [base, bloom, new T.OutputPass(), grade].forEach((x) => composer.addPass(x));

  let ratio = Math.min(window.devicePixelRatio || 1, low ? 1.5 : 1.25);
  function resize() {
    const x = Math.max(window.innerWidth, 160), y = Math.max(window.innerHeight, 160); // karta w tle potrafi mieć 0x0
    renderer.setPixelRatio(ratio); renderer.setSize(x, y, false); composer.setPixelRatio(ratio); composer.setSize(x, y);
    cam.aspect = x / y; title.layout();
  }

  /* ---------- jedna klatka ---------- */
  const now = { pos: V(), q: new T.Quaternion(), fov: 50 }, prev = { pos: V(), q: new T.Quaternion(), fov: 50 };
  const FOG_DAY = new T.Color('#e0a07c'), FOG_NIGHT = new T.Color('#231c4c'), SKY_DAY = new T.Color('#646cca'), SKY_NIGHT = new T.Color('#0f1642');
  const decay = (x, k) => x > 0 ? Math.exp(-x * k) : 0;
  const PAIR = V(0.74, -0.673, 0); // na niebie lecą równolegle, obok siebie
  let twinkle = 0, cratered = null, mx = 0, my = 0, px = 0, py = 0;

  function meteors(t, a) {
    [whole, gold, pink].forEach((m) => { m.group.visible = false; });
    const put = (m, scene, back, k, len, s) => { if (m.group.parent !== scene) scene.add(m.group); m.group.visible = true; m.group.lookAt(tmp.copy(m.group.position).add(back)); m.rock.rotation.set(t * 2.6 * k, t * 1.1, t * 1.5 * k); m.u.uT.value = t; m.u.uLen.value = len; m.group.scale.setScalar(s); };
    if (t < CUT.entry) {
      if (t < CUT.whip - 0.1) return; const s = t - CUT.split;
      if (s < 0) { // przed pęknięciem meteor drży coraz mocniej
        const q = smooth(-0.9, 0, s); meteorAt(t, whole.group.position).addScaledVector(r, wob(t * 1.6, 7) * 2 * q).addScaledVector(w, wob(t * 1.6, 9) * 2 * q); put(whole, space.scene, u, 1, 62, 1 + 0.1 * q); return;
      }
      const len = 96 + 40 * smooth(0, 0.5, t - CUT.rush);
      [[gold, goldPath], [pink, pinkPath]].forEach(([m, path], i) => { place(path, i, t, m.group.position); put(m, space.scene, u, i ? -1.2 : 1.2, len, mix(0.8, 1.05, smooth(0, 1, s)) - 0.2 * smooth(CUT.pinkOut, CUT.pinkOut + 1, t)); });
      return;
    }
    if (a < 0.03) [gold, pink].forEach((m, i) => { const big = t < CUT.ground ? 1 : 1.7; meteorAt(t, m.group.position).addScaledVector(t < CUT.ground ? side : PAIR, (i ? 1 : -1) * 17 * big); put(m, land.scene, sky, i ? -1 : 1, 120, big); });
  }

  // napis stoi w układzie lecącym z meteorami; na wąskim ekranie ma dwa wiersze
  function signs(t) {
    const tall = cam.aspect < 0.9, view = 2 * 336 * Math.tan(25 * Math.PI / 180) * clamp(1.25 / cam.aspect, 1, 1.75);
    signSets.forEach(({ wide, high, at, off, zside, dir }) => [wide, high].forEach((m, i) => {
      m.visible = (i === 1) === tall && t > at && t < off + 1; if (!m.visible) return;
      m.u.uA.value = t - at - 0.18; m.u.uX.value = t - off; meteorAt(t, m.position).addScaledVector(r, zside * 150).addScaledVector(w, 26); m.quaternion.copy(dir > 0 ? faceG : faceP);
      m.scale.setScalar(Math.min(view * cam.aspect * (tall ? 0.82 : 0.62) / m.w, view * 0.2 / 7));
    }));
  }

  function island(t, a, still) {
    base.scene = land.scene; land.sky.position.copy(cam.position); land.su.uT.value = still ? 40 : t;
    const night = smooth(I + 1.0, CUT.title, t), day = 1 - night; land.su.uNight.value = night;
    land.scene.fog.color.copy(FOG_DAY).lerp(FOG_NIGHT, night); land.wu.uSky.value.copy(SKY_DAY).lerp(SKY_NIGHT, night); land.wu.uSunC.value = day;
    land.sun.intensity = mix(4.6, 0.10, night); land.hemi.intensity = mix(2.7, 0.95, night);
    const high = t < CUT.ground ? 1 - 0.35 * smooth(CUT.entry + 0.8, CUT.ground, t) : 0; land.wu.uRange.value.set(mix(380, 1500, high), mix(2600, 7000, high));
    land.scene.fog.near = land.wu.uRange.value.x; land.scene.fog.far = land.wu.uRange.value.y;
    const hit = a > 0, stage = hit ? a > 0.8 ? 2 : 1 : 0;
    if (stage !== cratered) { cratered = stage; land.before.visible = !hit; land.after.visible = land.glow.visible = hit; land.wood.castShadow = stage < 2; land.sun.shadow.needsUpdate = true; }
    land.wave.value = hit ? a : -1;
    const pulse = 1 + 0.12 * Math.sin(t * 1.7) + 0.05 * Math.sin(t * 5.3);
    land.blast.position.copy(hit ? HIT : p); if (hit) land.blast.position.y += 34 + 50 * smooth(0, 0.5, a);
    const power = hit ? 900000 * Math.exp(-a * 1.3) * (1 + 0.25 * wob(t, 5) * Math.exp(-a)) + 30000 * pulse : 40000 + 60000 * seg(CUT.ground, I, t);
    land.blast.intensity = power; land.wu.uGP.value.copy(land.blast.position); land.wu.uGlow.value = Math.min(2.2, power / 90000);
    land.glow.material.color.setScalar((1.1 + 2.2 * Math.exp(-Math.max(a, 0) * 0.8)) * pulse);
    land.clouds.visible = a < 1.7; const push = 1 - Math.exp(-Math.max(a, 0) * 2); land.clouds.scale.set(18 + 14 * push, 8, 18 + 14 * push); land.clouds.material.opacity = 0.96 * (1 - smooth(0.15, 1.6, a));
    land.clouds.position.x = 260 + t * 2;
    blast.group.visible = hit; if (hit) blast.update(still ? 12 : a, day);
    shooters.visible = t > CUT.title + 3 && !still; if (shooters.visible) shooters.update(t - CUT.title - 3);
  }

  // napisy na dole kadru: [duży, mały, kolor]
  const capBox = document.getElementById('cap'), capBig = capBox.querySelector('b'), capSmall = capBox.querySelector('span'), when = window.METEOR_EVENTS.when(); let capOn = '';
  function caption(t) {
    if (t > CUT.gold + 0.95 && t < CUT.goldOut) return ['17:00–18:00', 'Ceny sprzedaży w sklepie ×2', 'gold'];
    if (t > CUT.pink + 0.95 && t < CUT.pinkOut) return ['19:30', 'Licytujemy tajemnicze magazyny', 'pink'];
    if (t > CUT.smash + 0.25 && t < CUT.entry - 0.3) return [when, '', ''];
    return null;
  }
  function captions(t) {
    const c = caption(t), key = c ? c[0] : ''; if (key === capOn) return; capOn = key; capBox.classList.toggle('on', !!c);
    if (c) { capBig.textContent = c[0]; capSmall.textContent = c[1]; capBox.dataset.tone = c[2]; }
  }

  function frame(t) {
    const inSpace = t < CUT.entry, a = t - I, still = calm.matches && t > CUT.end;
    direct(t, now); direct(Math.max(0, t - 1 / 60), prev); direct(t, now); // na końcu eye i p znów opisują bieżącą klatkę
    cam.position.copy(now.pos); cam.quaternion.copy(now.q);
    if (t > CUT.title && !still) { cam.rotateY(-px * 0.02); cam.rotateX(-py * 0.012); }
    const wide = clamp(1.25 / cam.aspect, 1, 1.75), half = Math.tan(now.fov * Math.PI / 360) * wide;
    cam.fov = Math.atan(half) * 360 / Math.PI; cam.updateProjectionMatrix();

    // rozmycie ruchu przy obrocie kamery na początku
    tmp.set(0, 0, -1).applyQuaternion(prev.q).applyQuaternion(q1.copy(now.q).invert());
    const blur = t > CUT.whip && t < CUT.whip + 1.3 ? 0.3 : 0, U = grade.uniforms, go = t - CUT.rush;
    U.uDir.value.set(clamp(tmp.x / half / cam.aspect * 0.5 * blur, -0.22, 0.22), clamp(tmp.y / half * 0.5 * blur, -0.22, 0.22));
    U.uZoom.value = inSpace ? 0.30 * smooth(0.2, 1.9, go) + 0.10 * decay(t - CUT.split, 6) + 0.16 * decay(t - CUT.smash, 3.5) : t < CUT.ground ? 0.12 : 0.14 * decay(a, 6) + 0.10 * decay(a - 0.3, 5);
    // wejście w atmosferę bieleje; do ujęcia z ziemi przechodzimy przez chmurę
    const entry = inSpace ? smooth(CUT.entry - 0.35, CUT.entry, t) : Math.max(decay(t - CUT.entry, 5), t < CUT.ground ? smooth(CUT.ground - 0.22, CUT.ground, t) : a < 0 ? 1 - smooth(CUT.ground, CUT.ground + 0.32, t) : 0);
    const boom = a < 0 ? 0 : a < 0.04 ? a / 0.04 : Math.exp(-Math.pow((a - 0.04) * 9, 1.3));
    U.uFlash.value = Math.max(entry, boom * 0.96, 0.45 * decay(t - CUT.split, 9), 0.4 * decay(t - CUT.smash, 8));
    U.uTint.value.set(mix(0.9, 1, boom), mix(0.96, 0.93, boom), mix(1, 0.92, boom));
    U.uBlack.value = 1 - smooth(0.05, 1.0, t);
    bloom.strength = inSpace ? 0.45 : a > 0 ? 0.52 - 0.24 * Math.exp(-a * 1.5) : 0.45;

    meteors(t, a);
    if (inSpace) {
      base.scene = space.scene; space.sky.position.copy(cam.position); space.u.uT.value = t + twinkle; dust.visible = belt.visible = t > CUT.whip; const s = t - CUT.split;
      const kd = Math.min(100, dA.copy(eye).sub(p).length() * 0.8); key.position.copy(p).addScaledVector(dA.normalize(), kd).addScaledVector(w, kd * 0.35).addScaledVector(f, kd * 0.3); key.intensity = 3.4 * kd * kd;
      glowS.color.set(s < 0 ? '#3fc4ff' : '#ffb24a'); glowS.position.copy(s < 0 ? p : gold.group.position).addScaledVector(u, 17); glowS.intensity = t > CUT.whip ? 900 + 120 * wob(t, 3) + 9000 * decay(s, 5) : 0;
      glowP.position.copy(pink.group.position).addScaledVector(u, 17); glowP.intensity = s > 0 ? 900 : 0;
      crack.position.copy(p); crack.set(s); shards.position.copy(p); shards.set(s); signs(t);
      const x = t - CUT.smash; giant.visible = x < 0 && t > CUT.goldOut; giant.rotation.set(t * 0.11, t * 0.17, 0.4); rubble.set(x); dustup.set(x);
      space.moon.visible = t < CUT.gold; space.moon.rotation.set(0.3, 0.5 + t * 0.012, 0); space.clouds.rotation.y = t * 0.003;
    } else island(t, a, still);
    composer.render();
    title.draw(t - CUT.title, still); captions(t);
    root.classList.toggle('film', t >= CUT.whip && t < CUT.title); root.classList.toggle('named', t > CUT.title + title.beats.events); root.classList.toggle('ended', t > CUT.end);
  }

  /* ---------- zegar ---------- */
  const sound = window.METEOR_SOUND.create(CUT, calm.matches);
  let t = calm.matches ? CUT.end + 1 : 0, last = 0, held = false, slow = 0, seen = 0, started = calm.matches;
  // dźwięk wolno włączyć dopiero po geście widza, więc film rusza razem z nim
  const go = () => { started = true; }; ['pointerup', 'click', 'touchend', 'keydown'].forEach((n) => window.addEventListener(n, go));
  function tick(ms) {
    requestAnimationFrame(tick); if (held) return;
    // film: najwyżej ok. 70 klatek/s, ekran końcowy: ok. 30, żeby otwarta karta nie męczyła komputera
    const quiet = t > CUT.end + 1; if (ms - last < (quiet ? 30 : 12)) return;
    const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000)); last = ms;
    if (!started && sound.blocked === false) started = true;
    const waiting = !started && !!sound.blocked && t + dt >= CUT.wait; if (!waiting) t += dt;
    root.classList.toggle('waiting', waiting); if (waiting) twinkle += dt; // gwiazdy migoczą też podczas czekania
    px += (mx - px) * 0.05; py += (my - py) * 0.05;
    // gdy komputer nie nadąża, schodzimy z rozdzielczości zamiast ciąć animację
    if (!quiet && dt > 0 && dt < 0.1) { seen++; slow = mix(slow, dt, 0.08); if (seen > 45 && slow > 0.0205 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.78); if (smoothRT.samples > 2) { smoothRT.samples = 2; smoothRT.dispose(); } seen = 0; resize(); } }
    frame(t); sound.update(t);
  }
  window.addEventListener('pointermove', (e) => { mx = e.clientX / window.innerWidth * 2 - 1; my = e.clientY / window.innerHeight * 2 - 1; });
  window.addEventListener('resize', () => { resize(); if (held) frame(t); });
  renderer.domElement.addEventListener('webglcontextlost', () => { held = true; sound.stop(); fallback(); });

  resize();
  [CUT.end + 1, CUT.impact + 0.6, CUT.entry + 0.5, CUT.smash + 0.2, CUT.pink + 2, CUT.gold + 2, CUT.split + 0.2, CUT.pass, t].forEach(frame); // rozgrzewka: shadery i siatki trafiają na kartę przed startem
  root.classList.add('ready');
  requestAnimationFrame((ms) => { last = ms; tick(ms); });
  // podgląd dowolnej sekundy z konsoli: METEOR.seek(12), wznowienie: METEOR.play()
  window.METEOR = { seek(s) { held = true; sound.stop(); t = s; frame(t); }, play() { held = false; last = performance.now(); }, get time() { return t; }, get ratio() { return ratio; }, sound, info: renderer.info, cam, CUT };
})();
