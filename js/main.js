/* Reżyseria: oś czasu, kamera, efekty i przyciski. Czasy podane w sekundach. */
(function () {
  'use strict';
  const root = document.documentElement, title = window.METEOR_TITLE;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  const CUT = {
    whip: 5.0,      // koniec spokojnego kosmosu, kamera obraca się do meteoru
    pass: 6.9,      // meteor dolatuje do kamery i lecą razem
    orbit: 7.6,     // kamera przechodzi nad ogon
    rush: 9.7,      // przyspieszenie w stronę Ziemi
    entry: 11.6,    // wejście w atmosferę, białe światło
    ground: 13.3,   // ujęcie z ziemi
    impact: 14.3,   // uderzenie
    tilt: 16.3,     // kamera unosi się w niebo
    wait: 1.6,      // tu film czeka na kliknięcie, jeśli przeglądarka blokuje dźwięk
    title: 17.9,    // logo i napis
    end: 20.6
  };

  /* ---------- wersja bez WebGL ---------- */
  function fallback() {
    root.classList.add('no3d', 'ended');
    title.layout(); title.draw(99, true);
    window.addEventListener('resize', () => { title.layout(); title.draw(99, true); });
  }
  if (!window.THREE) return fallback();

  const T = window.THREE, W = window.METEOR_WORLD, { smooth, mix, clamp } = W;
  const low = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600;
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: document.getElementById('scene'), antialias: false, powerPreference: 'high-performance' }); }
  catch (e) { return fallback(); }
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;

  /* ---------- sceny ---------- */
  const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
  const land = W.makeLand(low, renderer), meteor = W.makeMeteor(low), blast = W.makeBlast(low), shooters = W.makeShooters();
  const u = V(0.42, 0.3, 1).normalize(), f = u.clone().negate();             // u: od Ziemi do meteoru, f: kierunek lotu
  const r = V().crossVectors(f, UP).normalize(), w = V().crossVectors(r, f); // prawo i góra względem lotu
  const space = W.makeSpace(low, V().addScaledVector(r, 0.72).addScaledVector(w, 0.42).addScaledVector(u, 0.5).normalize(), renderer);
  // Europa ustawiona naprzeciw meteoru, północ w górę
  (function () {
    const basis = (d) => { const n = UP.clone().addScaledVector(d, -UP.dot(d)).normalize(); return new T.Matrix4().makeBasis(d, n, V().crossVectors(d, n)); };
    space.earth.quaternion.setFromRotationMatrix(basis(u).multiply(basis(space.aim).transpose()));
  })();
  const dust = W.makeDust(u.clone().multiplyScalar(space.R + 150), u, 4700, low); space.scene.add(dust);
  const glowS = new T.PointLight('#3fc4ff', 900, 0, 2); space.scene.add(glowS);
  const key = new T.PointLight('#f1e6ff', 0, 0, 2); space.scene.add(key); // doświetla przód meteoru
  const HIT = V(2, 32, 2), sky = V(0.55, 0.6, -0.42).normalize(), dive = sky.clone().negate();
  const side = V().crossVectors(dive, UP).normalize(), over = V().crossVectors(side, dive);
  blast.group.position.copy(HIT); land.scene.add(blast.group, shooters);

  const distSpace = (t) => { if (t < CUT.rush) return 3300 + (CUT.rush - t) * 420; const s = t - CUT.rush; return Math.max(space.R, 3300 - 420 * s - 330 * s * s - 100 * s * s * s); };
  // prędkość tylko rośnie, aż do samego uderzenia
  const distSky = (s) => s <= 0 ? 0 : 1250 * s - 130 * s * s;
  const meteorAt = (t, o) => t < CUT.entry ? o.copy(u).multiplyScalar(distSpace(t)) : o.copy(HIT).addScaledVector(sky, distSky(CUT.impact - t));
  const camA = meteorAt(CUT.pass, V()).addScaledVector(r, 25).addScaledVector(w, 6);
  const lookA = r.clone().negate().addScaledVector(f, 0.12).addScaledVector(w, 0.10).normalize();
  space.moon.scale.setScalar(9); space.moon.position.copy(camA).addScaledVector(lookA, 1250).addScaledVector(f, 330).addScaledVector(w, 130);

  /* ---------- kamera: czysta funkcja czasu ---------- */
  const cam = new T.PerspectiveCamera(50, 1, 1, 14000);
  const io = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, seg = (a, b, t) => clamp((t - a) / (b - a), 0, 1);
  const m4 = new T.Matrix4(), p = V(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), tmp = V(), tgt = V(), eye = V();
  const facing = (from, to, out, up) => out.setFromRotationMatrix(m4.lookAt(from, to, up || UP));
  const wob = (t, k) => Math.sin(t * 31 + k * 9.1) * 0.5 + Math.sin(t * 47.3 + k * 4.7) * 0.3 + Math.sin(t * 19.7 + k * 2.3) * 0.4;
  const EYE = V(24, 74, 318);

  const az = (v) => Math.atan2(v.x, v.z), el = (v) => Math.asin(clamp(v.y / v.length(), -1, 1)), dA = V(), dB = V(), rel = V();
  function direct(t, out) {
    let fov = 50, shake = 0, roll = 0;
    meteorAt(t, p);
    if (t < CUT.entry) {
      // kamera stoi, a gdy meteor nadlatuje, płynnie rusza razem z nim i już go nie gubi
      const gap = (420 * (CUT.pass - t) - 34) / 55, x = 34 + 55 * (gap > 20 ? gap : Math.log(1 + Math.exp(gap)));
      rel.set(0, 0, 0).addScaledVector(f, x).addScaledVector(r, 25).addScaledVector(w, 7);
      const o = smooth(CUT.orbit, CUT.rush + 0.1, t), go = t - CUT.rush, join = smooth(CUT.pass - 0.1, CUT.pass + 1.1, t);
      const a = mix(mix(0.6, 1.2, smooth(CUT.pass, CUT.orbit + 1.2, t)), 2.93, o), d = mix(43, 104, o) + 34 * smooth(0, 0.5, go) * (1 - smooth(0.5, 1.5, go)) - 34 * smooth(0.6, 1.9, go), h = mix(9, 40, o) - 14 * smooth(0.5, 1.8, go);
      tmp.set(0, 0, 0).addScaledVector(f, Math.cos(a) * d).addScaledVector(r, Math.sin(a) * d).addScaledVector(w, h);
      eye.copy(p).add(rel.lerp(tmp, join));
      const ahead = smooth(CUT.orbit, CUT.rush + 0.1, t);
      tgt.copy(p).addScaledVector(u, 12 * smooth(CUT.pass - 0.7, CUT.pass + 0.6, t));
      dB.copy(tgt).sub(eye).normalize(); // wzrok przechodzi z meteoru na Ziemię równym tempem
      if (ahead > 0) { tgt.copy(p).addScaledVector(f, 260).addScaledVector(w, -6).sub(eye).normalize(); const an = dB.angleTo(tgt), sn = Math.sin(an); if (sn > 1e-3) dB.multiplyScalar(Math.sin((1 - ahead) * an) / sn).addScaledVector(tgt, Math.sin(ahead * an) / sn); }
      if (t < CUT.whip + 1.55) { // spokojny obrót po poziomie: bez przechyłu i bez zjazdu w dół
        dA.copy(lookA).applyAxisAngle(UP, -t * 0.02);
        const e = smooth(CUT.whip, CUT.whip + 1.5, t); let turn = az(dB) - az(dA); turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        const A = az(dA) + turn * e, E = mix(el(dA), el(dB), e); dB.set(Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E));
      }
      facing(eye, tmp.copy(eye).add(dB), q2);
      fov = mix(48, 42, smooth(CUT.whip, CUT.whip + 1.3, t)); fov = mix(fov, 54, smooth(CUT.pass - 0.4, CUT.pass + 1.2, t)); fov = mix(fov, 46, smooth(CUT.rush - 0.6, CUT.rush + 1.0, t));
      shake = 0.003 * smooth(CUT.pass - 0.6, CUT.pass, t) + 0.016 * smooth(0, 1.9, go);
      roll = -0.14 * Math.sin(Math.PI * seg(CUT.orbit, CUT.rush + 0.3, t));
    } else if (t < CUT.ground) { // nurkowanie przez chmury
      const k = seg(CUT.entry, CUT.ground, t);
      eye.copy(p).addScaledVector(sky, mix(105, 78, k)).addScaledVector(side, mix(32, -26, smooth(0, 1, k))).addScaledVector(over, mix(22, 42, k));
      tgt.copy(p).addScaledVector(dive, 260); facing(eye, tgt, q2);
      fov = mix(86, 58, k); shake = mix(0.008, 0.016, k); roll = mix(-0.16, 0.14, smooth(0, 1, k));
    } else { // jedno ujęcie bez cięć: upadek, fala, wzlot kamery i niebo
      const a = t - CUT.impact, tilt = smooth(CUT.tilt, CUT.title + 0.1, t);
      eye.copy(EYE); tgt.copy(HIT).setY(92);
      if (a <= 0) { tgt.lerp(p, 0.46 * (1 - smooth(-0.9, 0, a))); fov = mix(58, 50, smooth(CUT.ground, CUT.impact, t)); shake = 0.002 + 0.008 * seg(CUT.ground, CUT.impact, t); }
      else {
        const b = Math.max(0, a - 0.3), push = 1 - Math.exp(-b * 3), arc = Math.sin(Math.PI * smooth(0.15, 3.3, a));
        eye.x += 120 * arc; eye.z += 34 * push + 62 * arc; eye.y += 14 * push + 92 * arc + 16 * smooth(0, 0.25, a) * (1 - smooth(1.2, 3, a)); tgt.y += 18 * arc;
        fov = mix(50 + 12 * smooth(0, 0.6, a), 54, tilt); shake = 0.026 * Math.exp(-a * 4) + (b > 0 ? 0.045 * Math.exp(-b * 3.2) : 0); roll = b > 0 ? 0.07 * Math.exp(-b * 2.6) * Math.sin(b * 9) : 0;
      }
      const up = mix(Math.atan2(tgt.y - eye.y, Math.hypot(eye.x - tgt.x, eye.z - tgt.z)), 0.345, tilt), yaw = Math.atan2(tgt.x - eye.x, eye.z - tgt.z);
      tmp.set(Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up)).add(eye); facing(eye, tmp, q2);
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
  const FOG_DAY = new T.Color('#d9a08f'), FOG_NIGHT = new T.Color('#16305f'), SKY_DAY = new T.Color('#5d6fd0'), SKY_NIGHT = new T.Color('#0b1c48');
  let twinkle = 0, cratered = null, mx = 0, my = 0, px = 0, py = 0;
  function frame(t) {
    const inSpace = t < CUT.entry, a = t - CUT.impact, still = calm.matches && t > CUT.end;
    direct(t, now); direct(Math.max(0, t - 1 / 60), prev);
    cam.position.copy(now.pos); cam.quaternion.copy(now.q);
    if (t > CUT.title && !still) { cam.rotateY(-px * 0.02); cam.rotateX(-py * 0.012); }
    const wide = clamp(1.25 / cam.aspect, 1, 1.75), half = Math.tan(now.fov * Math.PI / 360) * wide;
    cam.fov = Math.atan(half) * 360 / Math.PI; cam.updateProjectionMatrix();

    // rozmycie ruchu przy gwałtownym obrocie kamery
    tmp.set(0, 0, -1).applyQuaternion(prev.q).applyQuaternion(q1.copy(now.q).invert());
    const blur = t > CUT.whip && t < CUT.whip + 1.3 ? 0.3 : 0;
    grade.uniforms.uDir.value.set(clamp(tmp.x / half / cam.aspect * 0.5 * blur, -0.22, 0.22), clamp(tmp.y / half * 0.5 * blur, -0.22, 0.22));
    if (tmp.z > -0.2) grade.uniforms.uDir.value.set(0.22, 0);
    const go = t - CUT.rush, decay = (x, k) => x > 0 ? Math.exp(-x * k) : 0;
    grade.uniforms.uZoom.value = inSpace ? 0.30 * smooth(0.2, 1.9, go) : t < CUT.ground ? 0.12 : 0.14 * decay(a, 6) + 0.10 * decay(a - 0.3, 5);
    // wejście w atmosferę bieleje; do ujęcia z ziemi przechodzimy przez chmurę
    const entry = inSpace ? smooth(CUT.entry - 0.35, CUT.entry, t) : Math.max(Math.exp(-(t - CUT.entry) * 5), t < CUT.ground ? smooth(CUT.ground - 0.22, CUT.ground, t) : a < 0 ? 1 - smooth(CUT.ground, CUT.ground + 0.32, t) : 0);
    const boom = a < 0 ? 0 : a < 0.04 ? a / 0.04 : Math.exp(-Math.pow((a - 0.04) * 9, 1.3));
    grade.uniforms.uFlash.value = Math.max(entry, boom * 0.96);
    grade.uniforms.uTint.value.set(mix(0.86, 1, boom), mix(0.97, 1, boom), 1);
    grade.uniforms.uBlack.value = 1 - smooth(0.05, 1.0, t);
    bloom.strength = inSpace ? 0.5 : a > 0 ? 0.55 - 0.25 * Math.exp(-a * 1.5) : 0.45;

    // meteor
    const holder = inSpace ? space.scene : land.scene; if (meteor.group.parent !== holder) holder.add(meteor.group);
    meteor.group.visible = t > CUT.whip - 0.1 && a < 0.03;
    meteorAt(t, meteor.group.position); tmp.copy(meteor.group.position).add(inSpace ? u : sky); meteor.group.lookAt(tmp);
    meteor.group.scale.setScalar(inSpace ? 1 : mix(1.1, 1.9, t < CUT.ground ? 0 : 1));
    meteor.rock.rotation.set(t * 2.6, t * 1.1, t * 1.5); meteor.u.uT.value = t;
    meteor.u.uLen.value = inSpace ? 62 + 70 * smooth(0, 0.5, go) : 120;

    if (inSpace) {
      base.scene = space.scene; space.sky.position.copy(cam.position); space.u.uT.value = t + twinkle; dust.visible = t > CUT.whip;
      key.position.copy(meteor.group.position).addScaledVector(f, 34).addScaledVector(r, 30).addScaledVector(w, 24); key.intensity = 7500;
      glowS.position.copy(meteor.group.position).addScaledVector(u, 17); glowS.intensity = t > CUT.whip ? 900 + 120 * wob(t, 3) : 0;
      space.moon.rotation.set(0.3, 0.5 + t * 0.012, 0); space.clouds.rotation.y = t * 0.003;
    } else {
      base.scene = land.scene; land.sky.position.copy(cam.position); land.su.uT.value = still ? 40 : t;
      const night = smooth(CUT.impact + 1.1, CUT.title, t), day = 1 - night; land.su.uNight.value = night;
      land.scene.fog.color.copy(FOG_DAY).lerp(FOG_NIGHT, night); land.wu.uSky.value.copy(SKY_DAY).lerp(SKY_NIGHT, night); land.wu.uSunC.value = day;
      land.sun.intensity = mix(4.6, 0.10, night); land.hemi.intensity = mix(2.7, 0.95, night);
      const high = t < CUT.ground ? 1 - 0.35 * smooth(CUT.entry + 0.8, CUT.ground, t) : 0; land.wu.uRange.value.set(mix(380, 1500, high), mix(2600, 7000, high));
      land.scene.fog.near = land.wu.uRange.value.x; land.scene.fog.far = land.wu.uRange.value.y;
      const hit = a > 0; const stage = hit ? a > 0.8 ? 2 : 1 : 0;
      if (stage !== cratered) { cratered = stage; land.before.visible = !hit; land.after.visible = land.glow.visible = hit; land.wood.castShadow = stage < 2; land.sun.shadow.needsUpdate = true; }
      land.wave.value = hit ? a : -1;
      const pulse = 1 + 0.12 * Math.sin(t * 1.7) + 0.05 * Math.sin(t * 5.3);
      land.blast.position.copy(hit ? HIT : meteor.group.position); if (hit) land.blast.position.y += 34 + 50 * smooth(0, 0.5, a);
      const power = hit ? 900000 * Math.exp(-a * 1.3) * (1 + 0.25 * wob(t, 5) * Math.exp(-a)) + 30000 * pulse : 40000 + 60000 * seg(CUT.ground, CUT.impact, t);
      land.blast.intensity = power; land.wu.uGP.value.copy(land.blast.position); land.wu.uGlow.value = Math.min(2.2, power / 90000);
      land.glow.material.color.setScalar((1.1 + 2.2 * Math.exp(-Math.max(a, 0) * 0.8)) * pulse);
      land.clouds.visible = a < 1.7; const push = 1 - Math.exp(-Math.max(a, 0) * 2); land.clouds.scale.set(18 + 14 * push, 8, 18 + 14 * push); land.clouds.material.opacity = 0.96 * (1 - smooth(0.15, 1.6, a));
      land.clouds.position.x = 260 + t * 2;
      blast.group.visible = hit; if (hit) blast.update(still ? 12 : a, day);
      shooters.visible = a > 5 && !still; if (shooters.visible) shooters.update(a - 5);
    }
    composer.render();
    title.draw(t - CUT.title, still);
    const film = t >= CUT.whip && t < CUT.title - 0.2; root.classList.toggle('film', film);
    root.classList.toggle('named', t > CUT.title + 1.6);
    const ended = t > CUT.end; root.classList.toggle('ended', ended);
  }

  /* ---------- zegar ---------- */
  const sound = window.METEOR_SOUND.create(CUT, calm.matches);
  let t = calm.matches ? CUT.end + 1 : 0, last = 0, held = false, slow = 0, seen = 0, started = calm.matches;
  // dźwięk wolno włączyć dopiero po geście widza, więc film rusza razem z nim
  const go = () => { started = true; }; ['pointerup', 'click', 'touchend', 'keydown'].forEach((n) => window.addEventListener(n, go));
  function tick(ms) {
    requestAnimationFrame(tick); if (held) return;
    const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000)); last = ms;
    if (!started && sound.blocked === false) started = true;
    const waiting = !started && !!sound.blocked && t + dt >= CUT.wait; if (!waiting) t += dt;
    root.classList.toggle('waiting', waiting); if (waiting) twinkle += dt; // gwiazdy migoczą też podczas czekania
    px += (mx - px) * 0.05; py += (my - py) * 0.05;
    // gdy komputer nie nadąża, schodzimy z rozdzielczości zamiast ciąć animację
    if (dt > 0 && dt < 0.1) { seen++; slow = mix(slow, dt, 0.08); if (seen > 45 && slow > 0.0205 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.78); if (smoothRT.samples > 2) { smoothRT.samples = 2; smoothRT.dispose(); } seen = 0; resize(); } }
    frame(t); sound.update(t);
  }
  window.addEventListener('pointermove', (e) => { mx = e.clientX / window.innerWidth * 2 - 1; my = e.clientY / window.innerHeight * 2 - 1; });
  window.addEventListener('resize', () => { resize(); if (held) frame(t); });
  renderer.domElement.addEventListener('webglcontextlost', () => { held = true; sound.stop(); fallback(); });

  resize();
  [CUT.end + 1, CUT.impact + 0.6, CUT.entry + 0.5, 6, t].forEach(frame); // rozgrzewka: shadery i siatki trafiają na kartę przed startem
  root.classList.add('ready');
  requestAnimationFrame((ms) => { last = ms; tick(ms); });
  // podgląd dowolnej sekundy z konsoli: METEOR.seek(12), wznowienie: METEOR.play()
  window.METEOR = { seek(s) { held = true; sound.stop(); t = s; frame(t); }, play() { held = false; last = performance.now(); }, get time() { return t; }, get ratio() { return ratio; }, sound, info: renderer.info, cam, CUT };
})();
