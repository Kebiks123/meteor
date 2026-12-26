/* Kosmos: nazwy eventów wypalane ogniem meteoru, asteroidy i odłamki skał. */
window.METEOR_ACTS = (function () {
  'use strict';
  if (!window.THREE) return {};
  const T = window.THREE, W = window.METEOR_WORLD, { blockMat, instanced, solidFrom, rgb, rnd, noise, fireOf } = W;
  const pick = (l) => l[Math.floor(rnd() * l.length)];

  /* ---------- litery: te same proporcje co napis MeteorSMP; rząd 6 to linia pisma ---------- */
  const _ = '';
  const F = {
    G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'], H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'], W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
    a: [_, _, '.###.', '....#', '.####', '#...#', '.####'], d: ['....#', '....#', '.##.#', '#..##', '#...#', '#...#', '.####'], e: [_, _, '.###.', '#...#', '#####', '#....', '.####'],
    g: [_, _, '.####', '#...#', '#...#', '.####', '....#', '####.'], j: ['..#', _, '..#', '..#', '..#', '..#', '..#', '##.'], l: ['#', '#', '#', '#', '#', '#', '#'],
    n: [_, _, '#.##.', '##..#', '#...#', '#...#', '#...#'], o: [_, _, '.###.', '#...#', '#...#', '#...#', '.###.'], r: [_, _, '#.##', '##..', '#...', '#...', '#...'],
    u: [_, _, '#...#', '#...#', '#...#', '#...#', '.####'], w: [_, _, '#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'], y: [_, _, '#...#', '#...#', '#...#', '.####', '....#', '####.'], z: [_, _, '#####', '...#.', '..#..', '.#...', '#####']
  };
  const width = (s) => [...s].reduce((n, c) => n + (c === ' ' ? 3 : Math.max(...F[c === 'ó' ? 'o' : c].map((r) => r.length))) + 1, -1);
  function pixels(lines) {
    const out = [], H = lines.length * 7 + (lines.length - 1) * 4;
    lines.forEach((text, n) => {
      let x = -width(text) / 2; const top = H / 2 - n * 11;
      for (const c of text) {
        if (c === ' ') { x += 4; continue; } const g = F[c === 'ó' ? 'o' : c];
        g.forEach((row, r) => [...row].forEach((k, q) => { if (k === '#') out.push([x + q + 0.5, top - r - 0.5]); })); if (c === 'ó') out.push([x + 3.5, top + 0.5], [x + 2.5, top - 0.5]);
        x += Math.max(...g.map((r) => r.length)) + 1;
      }
    });
    return { list: out, w: Math.max(...lines.map(width)), h: H };
  }

  /* napis: iskry z ogona meteoru układają się w płaskie litery, na końcu pęd zwiewa je w smugi */
  function makeSign(lines, o) {
    const G = pixels(lines), n = G.list.length * 5, p = new Float32Array(n * 3), s = new Float32Array(n * 4); let i = 0;
    G.list.forEach(([x, y]) => { p.set([x + 0.5, y - 0.5, 1], i * 3); s.set([rnd(), rnd(), rnd(), rnd()], i++ * 4); }); // twardy cień o pół piksela
    G.list.forEach(([x, y]) => { for (let k = 0; k < 4; k++) { p.set([x + (k % 2 ? 0.25 : -0.25), y + (k > 1 ? 0.25 : -0.25), 0], i * 3); s.set([rnd(), rnd(), rnd(), rnd()], i++ * 4); } });
    const u = { uA: { value: -1 }, uX: { value: -1 }, uCol: { value: new T.Color(o.color) } }, D = '(' + o.dir.toFixed(1) + ')';
    const m = instanced(n, { aP: { a: p, n: 3 }, aS: { a: s, n: 4 } }, `
      attribute vec3 aP;attribute vec4 aS;uniform float uA,uX;uniform vec3 uCol;varying vec3 vC;${fireOf(o.pal)}
      void main(){
        float along=aP.x*${D}/${G.w.toFixed(1)}+.5,a=uA-along*${o.sweep.toFixed(2)}-aS.x*.08,q=clamp(a/.6,0.,1.),e=1.-pow(1.-q,3.);bool shade=aP.z>.5;
        vec3 v=position;vec2 size=vec2(shade?1.:.5)*(a>0.?1.:0.);vec3 p=vec3(aP.xy,shade?-.4:0.);
        if(shade){size*=smoothstep(.45,.75,a);vC=vec3(.006,.005,.028);}
        else{
          p+=(1.-e)*vec3(-${D}*(4.+16.*aS.y),(aS.z-.5)*15.,aS.w*9.);size*=1.+(1.-e)*.7;
          float heat=clamp(a/1.0,0.,1.);vC=mix(fire(heat*.62),uCol,smoothstep(.45,1.,heat));
        }
        float x=uX-(1.-along)*.22-aS.x*.28;
        if(x>0.){p.x-=${D}*(x*30.+x*x*260.);p.y+=(aS.z-.5)*x*9.;size.x*=1.+x*46.;size.y*=max(0.,1.-x*1.5);if(shade)size*=0.;else vC=mix(vC,fire(.2+x*.9),smoothstep(0.,.25,x));}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+v*vec3(size,.02),1.);
      }`, u);
    return Object.assign(m, { u, w: G.w, h: G.h });
  }

  /* ---------- skały ---------- */
  const STONE = ['#8d8798', '#77718a', '#645d78', '#524b66'];
  const rock = (R, k, seed, cols) => solidFrom(R, (x, y, z) => {
    const d = Math.hypot(x, y * 1.15, z); if (d > R * (0.62 + 0.55 * noise(x * k + seed, y * k + 7, z * k + 3))) return 0;
    return cols[Math.min(3, Math.floor(noise(x * 0.45 + seed, y * 0.45, z * 0.45 + 5) * 4.6))];
  });
  // pas asteroid wzdłuż toru lotu, środek zostaje wolny dla meteorów i kamery
  function makeBelt(from, dir, len, low) {
    const g = new T.Group(), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir), a = new T.Vector3(1, 0, 0).applyQuaternion(q), b = new T.Vector3(0, 1, 0).applyQuaternion(q);
    const M = new T.Matrix4(), p = new T.Vector3(), e = new T.Euler(), r = new T.Quaternion(), s = new T.Vector3();
    [[9, 0.22, 1], [11, 0.17, 30], [8, 0.3, 60]].forEach(([R, k, seed]) => {
      const n = low ? 34 : 70, m = new T.InstancedMesh(rock(R, k, seed, STONE), blockMat(), n);
      for (let i = 0; i < n; i++) {
        const an = rnd() * 6.283, far = 330 + Math.pow(rnd(), 1.5) * 1100, z = (1 + rnd() * 5.5 * rnd()) * (0.7 + far / 900);
        p.copy(from).addScaledVector(dir, rnd() * len).addScaledVector(a, Math.cos(an) * far).addScaledVector(b, Math.sin(an) * far);
        M.compose(p, r.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)), s.setScalar(z)); m.setMatrixAt(i, M);
      }
      m.frustumCulled = false; g.add(m);
    });
    return g;
  }
  const makeGiant = () => new T.Mesh(rock(21, 0.11, 90, STONE), blockMat());

  // rozpad skały na kawałki: rozchodzą się na boki, więc środkiem można przelecieć
  function makeShatter(n, cols, dir, o) {
    const src = rock(3, 0.5, 12, cols), g = new T.InstancedBufferGeometry(), d = new Float32Array(n * 3), s = new Float32Array(n * 4); g.index = src.index;
    ['position', 'normal', 'color'].forEach((k) => g.setAttribute(k, src.attributes[k]));
    for (let i = 0; i < n; i++) { let v; do v = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; while (Math.hypot(...v) > 1); d.set(v, i * 3); s.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
    g.setAttribute('aD', new T.InstancedBufferAttribute(d, 3)); g.setAttribute('aS', new T.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    const u = { uA: { value: 0 }, uF: { value: dir }, uL: { value: o.light } };
    const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, vertexShader: `
      attribute vec3 aD,color;attribute vec4 aS;uniform float uA;uniform vec3 uF,uL;varying vec3 vC;
      mat3 rot(vec3 a,float t){float c=cos(t),s=sin(t),k=1.-c;return mat3(c+a.x*a.x*k,a.x*a.y*k+a.z*s,a.x*a.z*k-a.y*s,a.y*a.x*k-a.z*s,c+a.y*a.y*k,a.y*a.z*k+a.x*s,a.z*a.x*k+a.y*s,a.z*a.y*k-a.x*s,c+a.z*a.z*k);}
      void main(){
        vec3 side=normalize(aD-uF*dot(aD,uF)+.0001),p=aD*${o.radius.toFixed(1)}+side*mix(${o.push[0].toFixed(1)},${o.push[1].toFixed(1)},aS.y)*uA+uF*mix(${o.drag[0].toFixed(1)},${o.drag[1].toFixed(1)},aS.z)*uA;
        mat3 R=rot(normalize(aS.xyz-.5+.001),aS.x*6.+uA*(1.+aS.w*6.));vec3 N=R*normal;
        float s=mix(${o.size[0].toFixed(2)},${o.size[1].toFixed(2)},pow(aS.w,3.))*(1.-smoothstep(.6,1.,uA/${o.life.toFixed(2)}))*smoothstep(20.,95.,length((modelViewMatrix*vec4(p,1.)).xyz)); // nic nie zasłania kamery
        vC=color*(.16+1.25*max(dot(N,uL),0.))+color*vec3(${o.glow})*exp(-uA*2.6);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+R*position*s,1.);}`, fragmentShader: 'varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}' }));
    m.frustumCulled = false; return Object.assign(m, { set(a) { u.uA.value = Math.max(0, a); m.visible = a >= 0 && a < o.life; } });
  }

  // drobne iskry, dwa kolory ognia
  function makeEmbers(n, o) {
    const d = new Float32Array(n * 3), s = new Float32Array(n * 4), c = new Float32Array(n * 3), cols = ['#fff3c4', '#ffce45', '#ff9a1f', '#ffd0ee', '#ff5fc0', '#c22bd0'];
    for (let i = 0; i < n; i++) { let v, l; do { v = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; l = Math.hypot(...v); } while (l > 1 || l < 0.1); d.set(v.map((x) => x / l), i * 3); s.set([rnd(), rnd(), rnd(), rnd()], i * 4); c.set(rgb(pick(cols)).map((x) => x * 1.7), i * 3); }
    const u = { uA: { value: 0 } };
    const m = instanced(n, { aD: { a: d, n: 3 }, aS: { a: s, n: 4 }, aC: { a: c, n: 3 } }, `
      attribute vec3 aD,aC;attribute vec4 aS;uniform float uA;varying vec3 vC;
      void main(){vec3 p=aD*mix(.15,1.,aS.x*aS.x)*${o.speed.toFixed(1)}*(1.-exp(-uA*2.4))/2.4;float s=mix(.35,${o.size.toFixed(2)},aS.y*aS.y)*max(0.,1.-uA/(${o.life.toFixed(2)}*(.35+.65*aS.z)));
        vC=aC;gl_Position=projectionMatrix*modelViewMatrix*vec4(p+position*s,1.);}`, u);
    return Object.assign(m, { set(a) { u.uA.value = Math.max(0, a); m.visible = a >= 0 && a < o.life; } });
  }
  return { makeSign, makeBelt, makeGiant, makeShatter, makeEmbers };
})();
