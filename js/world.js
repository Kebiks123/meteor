/* Świat 3D: wszystkie klocki, materiały i shadery. Nic nie jest pobierane z sieci. */
window.METEOR_WORLD = (function () {
  'use strict';
  const T = window.THREE, DATA = window.METEOR_DATA;

  /* ---------- szum i pomocnicze ---------- */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const mix = (a, b, k) => a + (b - a) * k;
  function hash(x, y, z) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 ^ 0x5bd1e995);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    let u = x - X, v = y - Y, w = z - Z;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const l = (dz) => mix(mix(hash(X, Y, Z + dz), hash(X + 1, Y, Z + dz), u), mix(hash(X, Y + 1, Z + dz), hash(X + 1, Y + 1, Z + dz), u), v);
    return mix(l(0), l(1), w);
  }
  const fbm = (x, y, z, o) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < (o || 4); i++) { s += a * noise(x, y, z); n += a; a *= 0.5; x *= 2.03; y *= 2.03; z *= 2.03; } return s / n; };
  const lin = {};
  const rgb = (hex) => lin[hex] || (lin[hex] = new T.Color(hex).toArray());
  let seed = 7;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

  /* ---------- tekstura klocka: 4x4 kafle po 16x16 pikseli ---------- */
  const blockTex = (function () {
    const n = 64, d = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) { const v = 205 + Math.floor(rnd() * 4) * 16; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    const t = new T.DataTexture(d, n, n);
    t.magFilter = T.NearestFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
    return t;
  })();

  /* ---------- budowanie siatki z widocznych ścian klocków ---------- */
  const FACES = [
    { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
    { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
    { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }
  ];
  const AO = [0.42, 0.62, 0.82, 1];
  const QUV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  function Builder(centers) {
    const P = [], N = [], C = [], U = [], I = [], O = [];
    this.block = function (x, y, z, solid, colorOf) {
      for (let f = 0; f < 6; f++) {
        const F = FACES[f], n = F.n, ax = x + n[0], ay = y + n[1], az = z + n[2];
        if (solid(ax, ay, az)) continue;
        const col = colorOf(f, x, y, z); if (!col) continue;
        const c = rgb(col), j = 0.92 + 0.16 * hash(x + 31, y + 17, z + 5), base = P.length / 3;
        const tu = Math.floor(hash(x, y, z + 99) * 4) / 4, tv = Math.floor(hash(x + 7, y, z) * 4) / 4, ao = [];
        for (let k = 0; k < 4; k++) {
          const q = F.c[k], s = [q[0] * 2 - 1, q[1] * 2 - 1, q[2] * 2 - 1];
          let a, b;
          if (n[0]) { a = [0, s[1], 0]; b = [0, 0, s[2]]; } else if (n[1]) { a = [s[0], 0, 0]; b = [0, 0, s[2]]; } else { a = [s[0], 0, 0]; b = [0, s[1], 0]; }
          const s1 = solid(ax + a[0], ay + a[1], az + a[2]) ? 1 : 0, s2 = solid(ax + b[0], ay + b[1], az + b[2]) ? 1 : 0;
          const s3 = solid(ax + a[0] + b[0], ay + a[1] + b[1], az + a[2] + b[2]) ? 1 : 0;
          const o = s1 && s2 ? 0 : 3 - s1 - s2 - s3; ao.push(o);
          const m = j * AO[o];
          P.push(x + q[0], y + q[1], z + q[2]); N.push(n[0], n[1], n[2]); C.push(c[0] * m, c[1] * m, c[2] * m);
          if (centers) O.push(x + 0.5, y + 0.5, z + 0.5);
          U.push(tu + QUV[k][0] / 4, tv + QUV[k][1] / 4);
        }
        if (ao[0] + ao[2] >= ao[1] + ao[3]) I.push(base, base + 1, base + 2, base, base + 2, base + 3);
        else I.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
      }
    };
    this.geometry = function () {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      if (centers) g.setAttribute('aB', new T.Float32BufferAttribute(O, 3));
      g.setIndex(I); g.computeBoundingSphere();
      return g;
    };
  }
  // fala uderzeniowa: promień R*(1-exp(-K*t)); teren się unosi, drzewa rozpadają się na klocki
  const WAVE = { R: 640, K: 1.7 };
  function shaken(mat, time, trees) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uA = time;
      sh.vertexShader = 'uniform float uA;' + (trees ? 'attribute vec3 aB;' : '') + '\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        if(uA>0.){
          vec2 c=${trees ? 'aB.xz' : 'position.xz'};float dist=length(c),front=${(WAVE.R / 4).toFixed(1)}*(1.-exp(-uA*${WAVE.K})),x=(dist-front)/(4.+uA*7.);
          transformed.y+=exp(-x*x)*6.*exp(-uA*1.5);
          ${trees ? `float hit=-log(max(1.-dist/${(WAVE.R / 4).toFixed(1)},.001))/${WAVE.K},age=uA-hit;
          if(age>0.&&dist<54.){vec3 h=fract(sin(vec3(dot(aB,vec3(12.9,78.2,37.7)),dot(aB,vec3(39.3,11.1,83.1)),dot(aB,vec3(73.1,52.2,9.1))))*43758.5);
            float an=age*(4.+h.x*9.);vec3 q=position-aB;q.xy=mat2(cos(an),sin(an),-sin(an),cos(an))*q.xy;q.yz=mat2(cos(an),sin(an),-sin(an),cos(an))*q.yz;
            vec3 vel=vec3(c.x/dist,0.,c.y/dist)*(16.+46.*h.x)+vec3(h.y-.5,0.,h.z-.5)*16.;vel.y=16.+34.*h.y;
            transformed=aB+vel*age-vec3(0.,24.*age*age,0.)+q*(1.-smoothstep(1.1,2.1,age));transformed=mix(aB+vel*age-vec3(0.,24.*age*age,0.),transformed,smoothstep(40.,170.,length((modelViewMatrix*vec4(transformed,1.)).xyz)));}` : ''}
        }`);
    };
    mat.customProgramCacheKey = () => trees ? 'wave-trees' : 'wave-land';
    return mat;
  }
  const blockMat = (o) => new T.MeshLambertMaterial(Object.assign({ vertexColors: true, map: blockTex }, o));

  // bryła z siatki 3D: at(x,y,z) zwraca kolor albo 0
  function solidFrom(R, at) {
    const n = R * 2 + 3, o = R + 1, grid = new Array(n * n * n).fill(0);
    const id = (x, y, z) => ((x + o) * n + (y + o)) * n + (z + o);
    for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) grid[id(x, y, z)] = at(x, y, z);
    const inside = (x, y, z) => Math.abs(x) <= o && Math.abs(y) <= o && Math.abs(z) <= o && !!grid[id(x, y, z)];
    const b = new Builder(), col = (f, x, y, z) => grid[id(x, y, z)];
    for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) if (grid[id(x, y, z)]) b.block(x, y, z, inside, col);
    return b.geometry();
  }

  /* ---------- wspólny kod shaderów ---------- */
  const GLSL = `
    float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
      return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fb(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
    vec3 cell(vec3 d,float N){vec3 a=abs(d);float m=max(a.x,max(a.y,a.z));vec3 c=floor(d/m*N)+.5;
      if(a.x>=m)c.x=sign(d.x)*N;else if(a.y>=m)c.y=sign(d.y)*N;else c.z=sign(d.z)*N;return c;}
    vec3 stars(vec3 d,float t){
      vec3 o=vec3(0.);
      vec3 c=cell(d,330.);float h=h13(c+500.);
      if(h>.9972){float k=h13(c+900.);o+=mix(vec3(.45,.6,1.),vec3(1.,.95,.9),k)*(.25+.75*k)*(.7+.3*sin(t*2.*k+k*40.));}
      c=cell(d,150.);h=h13(c+77.);
      if(h>.9991){float k=h13(c+31.);o+=mix(vec3(.4,.85,1.),vec3(1.),k)*(1.1+.6*sin(t*1.6+k*50.));}
      return o;}
    vec3 nebula(vec3 d,vec3 axis,float amt){
      vec3 c=normalize(cell(d,84.));
      float band=exp(-pow(dot(c,axis)*2.3,2.));
      float n=fb(c*3.2+3.),n2=fb(c*6.5+20.);
      float v=band*smoothstep(.34,.86,n)*1.35;v=floor(v*9.+h13(cell(d,84.))*.9)/9.;
      vec3 col=mix(vec3(.030,.014,.13),vec3(.030,.10,.42),smoothstep(.35,.65,n2));
      col=mix(col,vec3(.10,.42,.62),smoothstep(.62,.95,v)*.7);
      return col*v*amt;}`;
  // palety: niebieska prosto z logo, złota dla Golden Hour, różowa dla Wojen Magazynów
  const PAL = {
    blue: { fire: ['1.5,1.65,1.75', '.42,1.15,1.35', '.015,.72,1.10', '.030,.19,.88', '.022,.022,.24'], tint: '.02,.35,.55', rock: ['#a986d3', '#8d6bbb', '#6f4c9e', '#4c3279'], gray: ['#8c8cae', '#6b6b8c', '#4d486b', '#37314f'] },
    gold: { fire: ['1.75,1.6,1.15', '1.5,1.08,.30', '1.15,.58,.035', '.78,.24,.012', '.20,.055,.012'], tint: '.60,.32,.03', rock: ['#ffdf6b', '#efb52f', '#c4831c', '#8a5414'], gray: ['#a07a4c', '#7c5836', '#573b27', '#3d291d'] },
    pink: { fire: ['1.75,1.45,1.7', '1.45,.50,1.12', '1.12,.09,.62', '.52,.03,.56', '.12,.014,.22'], tint: '.60,.05,.40', rock: ['#ff9bdb', '#e95bb6', '#b23489', '#741f62'], gray: ['#94809f', '#715c84', '#513f66', '#3a2b4c'] }
  };
  const fireOf = (pal) => { const f = PAL[pal].fire; return `
    vec3 fire(float h){
      if(h<.24)return vec3(${f[0]});
      if(h<.42)return vec3(${f[1]});
      if(h<.62)return vec3(${f[2]});
      if(h<.84)return vec3(${f[3]});
      return vec3(${f[4]});}`; };

  function skyDome(frag, uniforms) {
    const m = new T.Mesh(new T.SphereGeometry(9000, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms,
      vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.999999;}',
      fragmentShader: 'varying vec3 vD;uniform float uT;uniform samplerCube uNeb;' + GLSL + frag
    }));
    m.renderOrder = 10; m.frustumCulled = false;
    return m;
  }
  // mgławica jest nieruchoma: liczymy ją raz do tekstury, 1 piksel = 1 klocek nieba
  function bakeNebula(renderer, axis, amt) {
    const rt = new T.WebGLCubeRenderTarget(168, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false });
    const s = new T.Scene(), d = skyDome(`void main(){vec3 d=normalize(vD);gl_FragColor=vec4(nebula(d,normalize(vec3(${axis})),${amt}),1.);}`, { uT: { value: 0 } });
    s.add(d); const tone = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping;
    new T.CubeCamera(1, 14000, rt).update(renderer, s); renderer.toneMapping = tone; d.geometry.dispose(); d.material.dispose();
    return rt.texture;
  }
  function instanced(count, attrs, vertex, uniforms, opts) {
    const box = new T.BoxGeometry(1, 1, 1), g = new T.InstancedBufferGeometry();
    g.index = box.index; g.attributes.position = box.attributes.position; g.attributes.normal = box.attributes.normal;
    g.instanceCount = count;
    for (const k in attrs) g.setAttribute(k, new T.InstancedBufferAttribute(attrs[k].a, attrs[k].n));
    const m = new T.Mesh(g, new T.ShaderMaterial(Object.assign({
      uniforms, vertexShader: vertex, fragmentShader: 'varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}'
    }, opts)));
    m.frustumCulled = false;
    return m;
  }

  /* ---------- meteor ---------- */
  function makeMeteor(low, pal) {
    const FIRE = fireOf(pal), { rock: purple, gray, tint } = PAL[pal];
    const group = new T.Group(), S = 1.15, R = 9;
    const holes = [[0.5, 0.5, 0.75, 3.4], [-0.8, 0.1, 0.5, 2.8], [0.1, -0.8, 0.55, 3.2], [0.85, -0.25, -0.2, 3], [-0.3, 0.75, -0.5, 3], [-0.55, -0.5, -0.6, 3.2]];
    const rock = new T.Mesh(solidFrom(R, (x, y, z) => {
      const d = Math.hypot(x, y, z); if (d > R) return 0;
      let r = 7 + noise(x * 0.32 + 9, y * 0.32, z * 0.32) * 2.6, dent = 0;
      for (const h of holes) { const l = Math.hypot(h[0], h[1], h[2]), q = Math.hypot(x - h[0] / l * 8.4, y - h[1] / l * 8.4, z - h[2] / l * 8.4); if (q < h[3]) dent = 1; }
      if (dent) r -= 1.5;
      if (d > r) return 0;
      const a = noise(x * 0.24, y * 0.24 + 40, z * 0.24), b = noise(x * 0.62 + 5, y * 0.62, z * 0.62 + 8);
      return (a > 0.5 ? gray : purple)[clamp(Math.floor(b * 5.2 - 0.7) + dent, 0, 3)];
    }), blockMat());
    rock.scale.setScalar(S); group.add(rock);

    const n = low ? 900 : 1500, a = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) a[i] = rnd();
    const u = { uT: { value: 0 }, uLen: { value: 62 }, uR: { value: 9.6 } };
    const flame = instanced(n, { aS: { a, n: 4 } }, `
      attribute vec4 aS;uniform float uT,uLen,uR;varying vec3 vC;${FIRE}
      void main(){
        float life=fract(aS.x+uT*mix(1.3,2.9,aS.y)),q=sqrt(aS.w),a=aS.z*6.28318;
        float tongue=.62+.38*sin(a*3.+aS.y*2.+uT*3.);
        float L=uLen*mix(1.15,.6*tongue+.25,q);
        float r0=uR*1.12*q;
        float z0=r0<uR*.9?sqrt(max(uR*uR-r0*r0,0.))*.75:-uR*.1;
        float r=r0*(1.-.8*pow(life,1.25))+sin(uT*9.+aS.y*30.)*1.1*life;
        vec3 p=vec3(cos(a)*r,sin(a)*r,z0+life*L);
        p=floor(p/1.35+.5)*1.35;
        float s=1.35*mix(1.9,.55,life)*(1.-.45*q*q);
        float h=q*q*.30+life*1.02+(aS.y-.5)*.22;
        vC=fire(h)*(.82+.18*abs(normal.y)+.1*normal.x);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+position*s,1.);
      }`, u);
    group.add(flame);
    const cn = low ? 40 : 80, ca = new Float32Array(cn * 4), cc = new Float32Array(cn * 3);
    for (let i = 0; i < cn; i++) { ca.set([rnd(), rnd(), rnd(), rnd()], i * 4); cc.set(rgb((rnd() > 0.5 ? gray : purple)[Math.floor(rnd() * 3)]), i * 3); }
    group.add(instanced(cn, { aS: { a: ca, n: 4 }, aC: { a: cc, n: 3 } }, `
      attribute vec4 aS;attribute vec3 aC;uniform float uT;varying vec3 vC;
      void main(){ // odłamki zrywane z meteoru
        float l=fract(aS.x+uT*mix(.7,1.5,aS.y)),a=aS.z*6.283,t=uT*(5.+aS.w*9.);
        vec3 p=vec3(cos(a),sin(a),0.)*(8.+l*(5.+15.*aS.w))+vec3(0.,0.,-3.+110.*l*l);
        vec3 v=position,n=normal;mat2 m=mat2(cos(t),sin(t),-sin(t),cos(t));v.xy=m*v.xy;v.yz=m*v.yz;n.xy=m*n.xy;n.yz=m*n.yz;
        vC=aC*(.55+.9*max(n.y,0.)+.3*abs(n.x))+vec3(${tint})*max(n.z,0.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+v*mix(.7,2.9,aS.w*aS.w)*smoothstep(0.,.08,l)*(1.-smoothstep(.6,1.,l)),1.);
      }`, u));
    return { group, rock, flame, u };
  }

  /* ---------- scena 1: kosmos ---------- */
  function makeSpace(low, sunDir, renderer) {
    const scene = new T.Scene(), u = { uT: { value: 0 }, uNeb: { value: bakeNebula(renderer, '.32,.86,-.25', '1.') } };
    const sky = skyDome(`void main(){vec3 d=normalize(vD);vec3 c=vec3(.0026,.0024,.0085)+textureCube(uNeb,d).rgb+stars(d,uT);gl_FragColor=vec4(c,1.);}`, u);
    scene.add(sky);
    const sun = new T.DirectionalLight('#fff2df', 4.2); sun.position.copy(sunDir); scene.add(sun);
    scene.add(new T.AmbientLight('#5566cc', 0.42));

    // Ziemia z prawdziwymi kontynentami
    const R = 50, VOX = 12, bin = atob(DATA.land);
    const land = (lat, lon) => {
      const x = ((Math.floor((lon + 180) / 360 * DATA.landW) % DATA.landW) + DATA.landW) % DATA.landW, y = clamp(Math.floor((90 - lat) / 180 * DATA.landH), 0, DATA.landH - 1), i = y * DATA.landW + x;
      return (bin.charCodeAt(i >> 3) >> (i & 7)) & 1;
    };
    const dirOf = (lat, lon) => { lat *= Math.PI / 180; lon *= Math.PI / 180; return new T.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)); };
    const aim = dirOf(44, 16);
    const pick = (list, n) => list[clamp(Math.floor(n * list.length), 0, list.length - 1)];
    const earthGeo = solidFrom(R + 2, (x, y, z) => {
      const d = Math.hypot(x, y, z); if (d > R + 2.5 || d < R - 2.2) return d < R - 2.2 && d > R - 4 ? '#1c3f8f' : 0;
      if ((x * aim.x + y * aim.y + z * aim.z) / d < -0.25) return 0;
      const lat = Math.asin(y / d) * 180 / Math.PI, lon = Math.atan2(-z, x) * 180 / Math.PI;
      const n = noise(x * 0.17 + 60, y * 0.17 + 60, z * 0.17 + 60), g = hash(x, y, z), al = Math.abs(lat + (n - 0.5) * 10);
      if (!land(lat, lon)) {
        if (d > R + 0.5) return 0;
        if (al > 80) return '#e6f2fb';
        let near = 0; for (const o of [[2.4, 0], [-2.4, 0], [0, 3], [0, -3]]) near |= land(lat + o[0], lon + o[1]);
        return near ? pick(['#2f86d6', '#2b7bcb'], g) : pick(['#1b4fae', '#1a479e', '#20579f'], n * 0.7 + g * 0.3);
      }
      const hill = n > 0.66 && al < 72; if (d > R + (hill ? 2.4 : 1.4)) return 0;
      if (al > 73) return pick(['#f4f9ff', '#dfeaf5'], g);
      if (hill && n > 0.76) return pick(['#8d8a86', '#a5a29d', '#e9eef4'], g);
      const sahara = lat > 13 && lat < 33 && lon > -18 && lon < 60, aus = lat < -17 && lat > -33 && lon > 114 && lon < 146;
      if (sahara || aus) return pick(['#dfc27a', '#d3b268', '#c99f58'], g);
      if (al > 54) return pick(['#3a6b46', '#2f5b3d', '#466f4a'], g);
      if (al < 12) return pick(['#2c7d2f', '#256e2b', '#379338'], g);
      return pick(['#57a03d', '#4a9136', '#6bab47', '#7fae52'], g);
    });
    const earth = new T.Group(), globe = new T.Mesh(earthGeo, blockMat()); earth.add(globe);
    const clouds = new T.Mesh(solidFrom(R + 4, (x, y, z) => {
      const d = Math.hypot(x, y, z); if (d < R + 3.2 || d > R + 4.2 || (x * aim.x + y * aim.y + z * aim.z) / d < -0.25) return 0;
      return fbm(x * 0.075 + 20, y * 0.15 + 20, z * 0.075 + 20, 3) > 0.645 ? '#ffffff' : 0;
    }), blockMat()); earth.add(clouds);
    earth.scale.setScalar(VOX); scene.add(earth);
    const halo = new T.Mesh(new T.SphereGeometry(R * VOX * 1.17, 48, 32), new T.ShaderMaterial({
      side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uS: { value: sunDir } },
      vertexShader: 'varying vec3 vN,vP;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `varying vec3 vN,vP;uniform vec3 uS;void main(){
        float k=-dot(normalize(cameraPosition-vP),normalize(vN));k=clamp(k/.52,0.,1.);k=pow(k,2.6);
        float day=.25+.75*smoothstep(-.35,.5,dot(normalize(vN),uS));
        gl_FragColor=vec4(vec3(.06,.34,1.)*k*day*1.1,1.);}`
    })); scene.add(halo);

    // Księżyc na spokojny początek
    const moon = new T.Mesh(solidFrom(20, (x, y, z) => {
      const d = Math.hypot(x, y, z); if (d > 20.3) return 0; if (d < 17) return '#777788';
      const c = noise(x * 0.2, y * 0.2 + 9, z * 0.2); if (c > 0.63 && d > 18.9) return 0;
      return c > 0.6 ? '#6f7086' : pick(['#a3a6b8', '#b7bac9', '#8f92a6'], noise(x * 0.4 + 7, y * 0.4, z * 0.4) * 1.2 - 0.1);
    }), blockMat()); scene.add(moon);

    return { scene, sky, u, earth, globe, clouds, halo, moon, aim, R: R * VOX, sunDir };
  }
  // pył rozstawiony wzdłuż toru lotu, daje wrażenie prędkości
  function makeDust(from, dir, len, low) {
    const n = low ? 900 : 1900, m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), n);
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir), a = new T.Vector3(1, 0, 0).applyQuaternion(q), b = new T.Vector3(0, 1, 0).applyQuaternion(q);
    const M = new T.Matrix4(), p = new T.Vector3(), s = new T.Vector3(), cols = ['#8fdcff', '#4b7bff', '#9a7ac2', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const an = rnd() * 6.283, r = rnd() < 0.3 ? 62 + rnd() * 55 : 270 + Math.pow(rnd(), 1.4) * 420, w = (0.35 + rnd() * 0.75) * (r < 200 ? 0.45 : 1);
      p.copy(from).addScaledVector(dir, rnd() * len).addScaledVector(a, Math.cos(an) * r).addScaledVector(b, Math.sin(an) * r);
      M.compose(p, q, s.set(w, w, 7 + rnd() * 30)); m.setMatrixAt(i, M);
      m.setColorAt(i, new T.Color(cols[Math.floor(rnd() * 4)]).multiplyScalar(0.25 + rnd() * 0.5));
    }
    m.frustumCulled = false; return m;
  }

  /* ---------- scena 2: wyspa ---------- */
  const B = 4, HALF = 120, W = HALF * 2 + 2;
  function makeLand(low, renderer) {
    const scene = new T.Scene(), wave = { value: -1 };
    const at = (x, z) => (x + HALF + 1) * W + z + HALF + 1;
    const H = new Int16Array(W * W).fill(-9);
    for (let x = -HALF; x < HALF; x++) for (let z = -HALF; z < HALF; z++) {
      const f = fbm(x * 0.03 + 50, 3, z * 0.03 + 50, 4), d = Math.hypot(x, z) / 118 + (f - 0.5) * 0.35;
      const isl = smooth(1.0, 0.7, d);
      let h = -4 + isl * (7 + f * 11);
      const rid = 1 - Math.abs(fbm(x * 0.036 + 9, 8, z * 0.036 + 9, 4) * 2 - 1);
      h += Math.exp(-Math.pow((z + 74) / 22, 2)) * smooth(1.05, 0.55, Math.abs(x) / 108) * (4 + 44 * Math.pow(rid, 2.2)) * smooth(0.1, 0.8, isl);
      h += Math.exp(-Math.pow((Math.abs(x) - 82) / 18, 2)) * isl * 13 * rid;
      h = mix(h, 7, Math.exp(-(x * x + z * z) / 420));
      h -= 14 * Math.exp(-(Math.pow((x + 10) / 24, 2) + Math.pow((z - 38) / 10, 2)));
      h = mix(h, 13, Math.exp(-(Math.pow(x - 6, 2) + Math.pow(z - 80, 2)) / 130));
      H[at(x, z)] = Math.round(h);
    }
    const hAt = (x, z) => (x < -HALF || z < -HALF || x >= HALF || z >= HALF) ? -9 : H[at(x, z)];
    // krater w drugiej wersji środka mapy
    const RC = 17, C = 24, H2 = (x, z) => {
      const h = hAt(x, z), d = Math.hypot(x, z) + (noise(x * 0.5, 1, z * 0.5) - 0.5) * 2.5;
      if (d < RC) return Math.min(h, Math.round(h - 9 * Math.sqrt(Math.max(0, 1 - Math.pow(d / RC, 2)))));
      return d < RC + 4 ? h + Math.round((RC + 4 - d) * 0.6) : h;
    };

    // drzewa
    const trees = new Map(), key = (x, y, z) => ((x + 200) * 512 + (z + 200)) * 256 + (y + 20);
    const want = low ? 260 : 520;
    for (let i = 0, made = 0; i < 6000 && made < want; i++) {
      const x = Math.floor(rnd() * 210) - 105, z = Math.floor(rnd() * 210) - 105, h = hAt(x, z);
      if (h < 2 || h > 22 || Math.hypot(x, z) < 27 || Math.hypot(x - 6, z - 80) < 7) continue;
      if (Math.abs(x - 5) < 13 + (82 - z) * 0.5 && z > 22 && z < 84 && rnd() < 0.95) continue;
      if (noise(x * 0.07, 60, z * 0.07) < 0.44) continue;
      made++;
      const put = (dx, y, dz, c) => { const k = key(x + dx, y, z + dz); if (!trees.has(k)) trees.set(k, [x + dx, y, z + dz, c]); };
      if (h > 12 || rnd() < 0.45) {
        const t = 7 + Math.floor(rnd() * 4), c = pick3(['#2b5b3d', '#24503a', '#32684a']);
        for (let y = 1; y < t; y++) put(0, h + y, 0, '#4b3624');
        for (let y = 3; y <= t + 1; y++) { const r = y > t ? 0 : (t + 1 - y) % 2 ? Math.min(2, Math.ceil((t + 1 - y) / 2.4)) : 1; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.abs(a) + Math.abs(b) <= r + 0.5 || r === 1 && Math.abs(a) + Math.abs(b) < 2) put(a, h + y, b, c); }
      } else {
        const t = 4 + Math.floor(rnd() * 3), c = pick3(['#4d8f35', '#5a9c3b', '#41802f']);
        for (let y = 1; y <= t; y++) put(0, h + y, 0, '#6a4a2c');
        for (let y = t - 1; y <= t + 2; y++) { const r = y > t ? 1 : 2; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.abs(a) + Math.abs(b) < r * 2 || rnd() < 0.3) put(a, h + y, b, c); }
      }
    }
    function pick3(l) { return l[Math.floor(rnd() * 3)]; }

    const surface = (h, x, z) => {
      const g = hash(x, 5, z), n = noise(x * 0.12, 9, z * 0.12);
      if (h <= 1) return g > 0.5 ? '#e2cf94' : '#d8c486';
      if (h > 31 + n * 5) return g > 0.4 ? '#f2f7ff' : '#dfe9f6';
      if (h > 21 + n * 6) return g > 0.5 ? '#85858f' : '#74747e';
      return n > 0.6 ? (g > 0.5 ? '#6fae45' : '#64a23e') : (g > 0.5 ? '#569a3a' : '#4c8d34');
    };
    function patch(height, inC, burnt) {
      const b = new Builder(), solid = (x, y, z) => y <= height(x, z) || trees.has(key(x, y, z));
      for (let x = -HALF; x < HALF; x++) for (let z = -HALF; z < HALF; z++) {
        if ((Math.abs(x) < C && Math.abs(z) < C) !== inC) continue;
        const h = height(x, z); if (h < -1) continue;
        const lo = Math.max(-2, Math.min(h, height(x + 1, z) + 1, height(x - 1, z) + 1, height(x, z + 1) + 1, height(x, z - 1) + 1));
        const dist = Math.hypot(x, z), sc = burnt && dist < RC + 5 + noise(x, 2, z) * 3;
        const top = sc ? (hash(x, 1, z) > 0.5 ? '#2a2440' : '#3a3355') : surface(h, x, z);
        for (let y = lo; y <= h; y++) b.block(x, y, z, solid, (f) => {
          if (f === 3) return 0;
          if (y === h && f === 2) return top;
          if (sc) return hash(x, y, z) > 0.5 ? '#332c4c' : '#463c66';
          if (h <= 1) return '#cdb97c';
          if (h > 31) return y > 30 ? '#e6eef8' : '#777781';
          if (h > 21) return hash(x, y, z) > 0.5 ? '#7a7a84' : '#6a6a74';
          return y > h - 3 ? (hash(x, y, z) > 0.5 ? '#82603f' : '#755538') : '#74747c';
        });
      }
      const m = new T.Mesh(b.geometry(), shaken(blockMat(), wave)); m.scale.setScalar(B); m.receiveShadow = m.castShadow = true; return m;
    }
    const outer = patch(hAt, false, false), before = patch(hAt, true, false), after = patch(H2, true, true);
    scene.add(outer, before, after);
    const tb = new Builder(true), ts = (x, y, z) => trees.has(key(x, y, z)) || y <= hAt(x, z);
    for (const t of trees.values()) tb.block(t[0], t[1], t[2], ts, () => t[3]);
    const wood = new T.Mesh(tb.geometry(), shaken(blockMat({ side: T.DoubleSide }), wave, true)); wood.frustumCulled = false; wood.scale.setScalar(B); wood.receiveShadow = wood.castShadow = true; scene.add(wood);

    // żarzące się klocki w kraterze
    const hot = [];
    for (let i = 0; i < 700 && hot.length < 150; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (RC + 3), x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r); if (rnd() < 1.1 - r / (RC + 6)) hot.push([x, H2(x, z), z, r]); }
    const glow = new T.InstancedMesh(new T.BoxGeometry(1.04, 1.04, 1.04), new T.MeshBasicMaterial(), hot.length), M = new T.Matrix4();
    hot.forEach((p, i) => { M.makeTranslation(p[0] + 0.5, p[1] + 0.52, p[2] + 0.5); glow.setMatrixAt(i, M); glow.setColorAt(i, new T.Color((p[0] < 0 ? ['#ffeaa0', '#ffbf2e', '#e87a16'] : ['#ffd0ee', '#ff6cc6', '#c62b9c'])[p[3] < 6 ? 0 : p[3] < 12 ? 1 : 2])); });
    glow.scale.setScalar(B); scene.add(glow);

    // światło
    const sunDir = new T.Vector3(-0.78, 0.3, -0.42).normalize();
    const sun = new T.DirectionalLight('#ffc48c', 4.6); sun.position.copy(sunDir).multiplyScalar(900); sun.castShadow = true;
    sun.shadow.mapSize.setScalar(low ? 1024 : 2048); const sc = sun.shadow.camera; sc.left = -520; sc.right = 520; sc.top = 380; sc.bottom = -380; sc.near = 100; sc.far = 1800; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 1.2;
    sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;
    const hemi = new T.HemisphereLight('#8ea6ff', '#4a3c52', 1.7), blast = new T.PointLight('#ffb288', 0, 0, 2);
    scene.add(sun, hemi, blast);
    scene.fog = new T.Fog('#c79a9a', 380, 2600);

    // niebo: zmierzch, a po wybuchu noc z zorzą
    const su = { uT: { value: 0 }, uNeb: { value: bakeNebula(renderer, '.75,.45,.5', '.55') }, uNight: { value: 0 }, uSun: { value: sunDir }, uFog: { value: scene.fog.color } };
    const sky = skyDome(`uniform float uNight;uniform vec3 uSun,uFog;
      void main(){
        vec3 d=normalize(vD);float e=d.y;vec3 cc=cell(d,130.);
        float q=floor((e+(h13(cc)-.5)*.022)*34.)/34.;
        vec3 day=mix(uFog,vec3(.16,.19,.60),smoothstep(.0,.30,q));day=mix(day,vec3(.022,.045,.27),smoothstep(.22,.85,q));
        float s=max(dot(normalize(cell(d,60.)),uSun),0.);day+=vec3(1.,.36,.12)*pow(s,7.)*.55+vec3(1.,.6,.3)*pow(s,60.)*.7;
        vec3 sx=normalize(cross(uSun,vec3(0,1,0))),sy=cross(sx,uSun);float dz=dot(d,uSun);
        if(dz>0.&&max(abs(dot(d,sx)/dz),abs(dot(d,sy)/dz))<.042)day=vec3(3.2,2.3,1.3);
        vec3 c=day;
        if(uNight>0.){
          vec3 n=mix(vec3(.012,.040,.13),vec3(.0045,.0065,.030),smoothstep(0.,.45,q));
          n+=textureCube(uNeb,d).rgb*smoothstep(0.,.3,e)+stars(d,uT)*smoothstep(.01,.2,e);
          float az=atan(d.x,-d.z),col=floor(az*84.)/84.,ee=floor(e*110.)/110.,side=mix(.30,1.,smoothstep(.12,.62,abs(az+.07)));
          if(e>.05&&e<.86)for(int i=0;i<3;i++){float k=float(i);
            float b=.15+.115*k+.055*sin(col*3.1+k*2.1+uT*.13)+.03*sin(col*7.3-uT*.19+k);
            float h=.15+.26*vn(vec3(col*7.+k*13.,uT*.22,k*5.));
            float y=(ee-b)/h;
            if(y>0.&&y<1.){float a=pow(1.-y,2.)*(.35+.65*vn(vec3(col*26.+k*9.,uT*.55,3.)))*smoothstep(2.5,1.2,abs(az));
              {float m=smoothstep(-.30,.30,az+.07);n+=mix(mix(vec3(.95,.50,.05),vec3(.95,.08,.52),m),mix(vec3(.42,.10,.10),vec3(.26,.05,.62),m),smoothstep(0.,.7,y))*a*(.85-.2*k)*side;}}}
          c=mix(day,n,uNight);
        }
        gl_FragColor=vec4(c,1.);}`, su);
    scene.add(sky);

    const wu = { uT: su.uT, uSky: { value: new T.Color() }, uFog: su.uFog, uRange: { value: new T.Vector2(380, 2600) }, uGlow: { value: 0 }, uGP: { value: new T.Vector3() }, uSun: su.uSun, uSunC: { value: 1 } };
    const water = new T.Mesh(new T.PlaneGeometry(12000, 12000).rotateX(-Math.PI / 2), new T.ShaderMaterial({
      uniforms: wu, vertexShader: 'varying vec3 vP;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `varying vec3 vP;uniform float uT,uGlow,uSunC;uniform vec2 uRange;uniform vec3 uSky,uFog,uGP,uSun;${GLSL}
        void main(){vec3 V=cameraPosition-vP;float D=length(V);V/=D;
          vec2 g=floor(vP.xz/2.);float fine=smoothstep(900.,200.,D);
          float w=h13(vec3(g,floor(uT*1.5+h13(vec3(g,1.))*4.)));
          vec3 N=normalize(vec3((w-.5)*.16*fine,1.,(h13(vec3(g,9.))-.5)*.16*fine));
          float f=.06+.94*pow(1.-max(dot(N,V),0.),4.);
          vec3 c=mix(vec3(.010,.085,.24),mix(uSky,uFog,.45),f*.8)*(.86+.28*w*fine);
          vec3 R=reflect(-V,N);c+=vec3(1.4,.7,.3)*pow(max(dot(R,uSun),0.),90.)*uSunC;
          vec3 L=uGP-vP;float l=length(L);c+=vec3(.80,.34,.24)*uGlow*(pow(max(dot(R,L/l),0.),14.)*.9+.12)/(1.+l*l*.00002);
          gl_FragColor=vec4(mix(c,uFog,smoothstep(uRange.x,uRange.y,D)),1.);}`
    })); water.position.y = 0.7 * B; scene.add(water);

    // chmury jak w Minecrafcie, dwie warstwy
    const cb = new Builder(), CN = 58, on = (x, z, l) => Math.abs(x) <= CN && Math.abs(z) <= CN && fbm(x * 0.11 + l * 40 + 70, l * 9, z * 0.11 + 70, 3) > 0.565 + l * 0.03;
    const set = new Set(), LAYER = [0, 80, 116];
    LAYER.forEach((ly, l) => { const y = 330 + ly * 8 - 32, hx = 0.9167 * y - 288, hz = 200 - 0.7 * y; // otwór tam, gdzie przelatuje meteor
      for (let x = -CN; x <= CN; x++) for (let z = -CN; z <= CN; z++) if (on(x, z, l) && Math.hypot(x * 18 - hx, z * 18 - hz) > (l ? 50 : 120) + hash(x, l, z) * 40) set.add(x + ',' + ly + ',' + z); });
    const cs = (x, y, z) => set.has(x + ',' + y + ',' + z);
    set.forEach((k) => { const p = k.split(',').map(Number); cb.block(p[0], p[1], p[2], cs, () => '#ffffff'); });
    const clouds = new T.Mesh(cb.geometry(), blockMat({ transparent: true, map: null })); clouds.scale.set(18, 8, 18); clouds.position.set(260, 330, -200); scene.add(clouds);

    return { scene, wave, sky, su, wu, sun, hemi, blast, before, after, wood, glow, clouds, water, ground: hAt };
  }

  /* ---------- wybuch ---------- */
  function makeBlast(low, pal) {
    const tint = PAL[pal].tint; // wybuch w dwóch kolorach: złoty po lewej, różowy po prawej
    const FIRE = fireOf('gold').replace('vec3 fire(', 'vec3 fireG(') + fireOf('pink').replace('vec3 fire(', 'vec3 fireP(') + 'vec3 fire(float h){return aD.x*.9+aD.z*.45<0.?fireG(h):fireP(h);}';
    const group = new T.Group(), k = low ? 0.5 : 1, BOMBS = low ? 26 : 48, TAIL = 12;
    const counts = [1500, 700, 1700, 220, 0, 320].map((n) => Math.round(n * k)); counts[4] = BOMBS * TAIL;
    const n = counts.reduce((a, b) => a + b), S = new Float32Array(n * 4), D = new Float32Array(n * 4), C = new Float32Array(n * 3), cols = ['#8a5a2c', '#d2921f', '#573b27', '#755538', '#569a3a', '#74747c'];
    let i = 0, dir = null, sp = 0;
    counts.forEach((cnt, kind) => { for (let j = 0; j < cnt; j++, i++) {
      if (kind !== 4 || j % TAIL === 0) { const a = rnd() * 6.283, y = kind === 1 || kind === 4 ? 0.3 + rnd() * 0.7 : rnd(), r = Math.sqrt(1 - y * y); dir = [Math.cos(a) * r, y, Math.sin(a) * r]; sp = rnd(); }
      D.set([...dir, kind], i * 4); S.set(kind === 4 ? [sp, (j % TAIL) / TAIL, rnd(), rnd()] : [rnd(), rnd(), rnd(), rnd()], i * 4); C.set(rgb(cols[Math.floor(rnd() * 6)]), i * 3);
    } });
    const u = { uA: { value: -1 }, uDay: { value: 1 } };
    const cubes = instanced(n, { aS: { a: S, n: 4 }, aD: { a: D, n: 4 }, aC: { a: C, n: 3 } }, `
      attribute vec4 aS,aD;attribute vec3 aC;uniform float uA,uDay;varying vec3 vC;${FIRE}
      mat3 rot(vec3 a,float t){float c=cos(t),s=sin(t),k=1.-c;return mat3(c+a.x*a.x*k,a.x*a.y*k+a.z*s,a.x*a.z*k-a.y*s,a.y*a.x*k-a.z*s,c+a.y*a.y*k,a.y*a.z*k+a.x*s,a.z*a.x*k+a.y*s,a.z*a.y*k-a.x*s,c+a.z*a.z*k);}
      void main(){
        float t=max(uA,0.),s=0.,K=aD.w;vec3 p=vec3(0.),d=aD.xyz;
        mat3 m=rot(normalize(aS.xzw-.5+.001),t*(2.+aS.w*9.)+aS.z*6.);vec3 v=m*position,nn=m*normal;
        float shade=.55+.45*max(nn.y,0.)+.15*nn.x;
        if(K<.5){                         // pierwszy błysk: wystrzał we wszystkie strony
          float R=mix(30.,300.,pow(aS.w,1.6));
          p=d*R*(1.-exp(-t*5.5));p.y+=t*30.*aS.x-t*t*26.;
          s=mix(3.,10.5,aS.z*aS.z)*smoothstep(0.,.04,t)*max(0.,1.-t/(.55+1.1*aS.y));
          vC=fire(t*.62+aS.w*.30+(aS.x-.5)*.3)*shade*1.15;
        }else if(K<1.5){                  // klocki ziemi i skały
          vec3 vel=d*(130.+300.*aS.x);vel.y*=1.25;p=vel*t;p.y-=72.*t*t;
          s=(p.y<-14.)?0.:mix(1.8,6.,aS.y*aS.y);
          vC=aC*(.35+.65*max(nn.y,0.))*mix(.35,1.7,uDay)+vec3(${tint})*.75*exp(-t*1.4);
        }else if(K<2.5){                  // uderzenie: korona wyrzuconej skały i kurz pędzący po ziemi
          float ph=atan(d.z,d.x);vec2 o=vec2(cos(ph),sin(ph));vec3 rock=(aS.x>.45?mix(vec3(.050,.034,.024),vec3(.17,.105,.060),aS.y):mix(vec3(.040,.026,.016),vec3(.150,.085,.030),aS.y))*mix(.6,1.5,uDay);float heat;
          if(aS.w<.5){                    // korona: ziemia tryska skosem na boki i opada
            float q=aS.w*2.,sp=mix(75.,215.,aS.x),jag=.75+.35*sin(ph*7.)+.2*sin(ph*13.+1.);vec2 g=o*(16.+sp*t);
            p=vec3(g.x,(sp*1.05*jag+40.*q)*t-88.*t*t,g.y);s=mix(4.,14.,aS.z*aS.z*aS.z)*smoothstep(0.,.06,t)*(1.-smoothstep(1.5,2.6,t));if(p.y<-12.)s=0.;
            heat=t*1.15+aS.x*.35+(aS.z-.5)*.2;
          }else{                          // niski wał kurzu
            float R=22.+330.*(1.-exp(-t*1.55))*(.72+.30*aS.x),th=aS.z*6.283-t*7.,mi=(6.+24.*(1.-exp(-t*2.)))*(.15+.85*fract(aS.y*7.3));
            p=vec3(o.x*(R+mi*cos(th)),6.+mi+mi*sin(th),o.y*(R+mi*cos(th)));s=mix(3.,10.5,aS.y*aS.y)*smoothstep(.02,.22,t)*(1.-smoothstep(.9+aS.x*.5,2.+aS.x*.7,t));
            heat=.34+t*.95+aS.y*.2;
          }
          vC=mix(fire(clamp(heat,0.,.83)),rock,smoothstep(.62,1.,heat))*shade;
        }else if(K<3.5){                  // iskry unoszące się już do końca
          float c=fract(aS.x+t*.05*(.6+aS.y));p=vec3(d.x,0.,d.z)*(18.+190.*c*aS.w)+vec3(sin(t*.7+aS.z*20.)*8.,c*300.,cos(t*.6+aS.y*20.)*8.);
          s=mix(1.1,2.5,aS.z)*sin(3.1416*c)*smoothstep(1.6,3.,t);vC=fire(.36+c*.5);
        }else if(K<4.5){                  // płonące bomby ze smugami
          float j=aS.y,tt=max(t-j*.26,0.);vec3 vel=d*(170.+260.*aS.x);vel.y*=1.2;p=vel*tt;p.y-=64.*tt*tt;p+=(vec3(aS.z,aS.w,aS.z*aS.w)-.4)*j*13.;
          s=(p.y<-12.||tt<=0.)?0.:mix(8.,1.8,j)*(1.-smoothstep(1.5,2.7,t));
          vC=fire(j*.74+t*.10)*(.8+.2*nn.y);
        }else{                            // wybuchy wtórne
          float id=floor(aS.x*4.),q=t-(.28+.3*id),a=id*2.3+.6;
          p=vec3(cos(a),.12,sin(a))*(70.+id*24.);
          if(q>0.){p+=d*mix(14.,92.,aS.w)*(1.-exp(-q*6.));p.y+=q*24.;s=mix(3.,10.,aS.z)*max(0.,1.-q/(.45+.7*aS.y));vC=fire(q*.75+aS.w*.3)*shade*1.1;}
        }
        if(uA<0.)s=0.;s*=smoothstep(40.,190.,length((modelViewMatrix*vec4(p,1.)).xyz)); // nic nie zasłania kamery
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+v*s,1.);
      }`, u);
    group.add(cubes);

    const add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
    const ring = new T.Mesh(new T.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2), new T.ShaderMaterial(Object.assign({ uniforms: u, side: T.DoubleSide,
      vertexShader: 'varying vec2 vP;void main(){vP=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vP;uniform float uA;void main(){float r=length((floor(vP/4.)+.5)*4.),R=${WAVE.R}.*(1.-exp(-uA*${WAVE.K}));
        float w=16.+uA*40.,k=smoothstep(R-w*2.4,R,r)*step(r,R)*(1.-smoothstep(.55,1.5,uA));gl_FragColor=vec4(mix(vec3(.9,.34,.03),vec3(1.5,1.2,.6),k)*k*1.3,1.);}` }, add)));
    ring.position.y = 9; group.add(ring);
    // kopuła fali uderzeniowej w powietrzu
    const dome = new T.Mesh(new T.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new T.ShaderMaterial(Object.assign({ uniforms: u, side: T.DoubleSide,
      vertexShader: 'varying vec3 vN,vV;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
      fragmentShader: 'varying vec3 vN,vV;uniform float uA;void main(){float k=pow(1.-abs(dot(normalize(vN),vV)),3.)*(1.-smoothstep(.15,.85,uA));gl_FragColor=vec4(vec3(.62,.38,.10)*k,1.);}' }, add)));
    group.add(dome);
    function update(a, day) {
      u.uA.value = a; u.uDay.value = day; ring.visible = a < 1.6; dome.visible = a < 0.9; dome.scale.setScalar(Math.max(0.01, 390 * (1 - Math.exp(-a * 4))));
    }
    return { group, update };
  }

  /* ---------- spadające gwiazdy na końcu ---------- */
  function makeShooters() {
    const N = 5, L = 14, m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ fog: false }), N * L), M = new T.Matrix4();
    const cols = ['#ffffff', '#a4eff7', '#28dcf5', '#2f72e1', '#2d3db0'];
    for (let i = 0; i < N * L; i++) { m.setMatrixAt(i, M); m.setColorAt(i, new T.Color(cols[Math.min(4, Math.floor((i % L) / 2.6))]).multiplyScalar(1.5)); }
    m.frustumCulled = false;
    m.update = function (t) {
      for (let i = 0; i < N; i++) {
        const per = 5.5 + i * 1.7, x = t / per + i * 0.37, id = Math.floor(x), k = (x - id) * per / 1.5, on = t > 0 && k < 1 ? 1 : 0;
        const sx = (hash(id, i, 1) - 0.35) * 2300, sy = 620 + hash(id, i, 2) * 620, fade = Math.sin(Math.PI * Math.min(k, 1));
        for (let j = 0; j < L; j++) {
          const q = k * 760 - j * 11, s = on * fade * (9 - j * 0.55);
          M.makeScale(s, s, s).setPosition(Math.round((sx - q * 0.8) / 4) * 4, Math.round((sy - q * 0.6) / 4) * 4, -1100); m.setMatrixAt(i * L + j, M);
        }
      }
      m.instanceMatrix.needsUpdate = true;
    };
    return m;
  }

  return { Builder, blockMat, instanced, solidFrom, rgb, rnd, hash, noise, fireOf, makeMeteor, makeSpace, makeDust, makeLand, makeBlast, makeShooters, smooth, mix, clamp, BLOCK: B };
})();
