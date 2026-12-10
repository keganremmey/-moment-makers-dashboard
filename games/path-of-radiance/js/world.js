/* The world: photo-textured terrain, five regions with their own sky, light and weather, wind-blown grass, trees, water, architecture. */
(function () {
  const PR = (window.PR = window.PR || {});
  const T = THREE;
  const W = (PR.world = {});
  const X = PR.gfx;
  const lin = (h) => new T.Color(h).convertSRGBToLinear();
  const SIZE = 1100, HALF = SIZE / 2, GN = 256, CELL = SIZE / GN;
  W.uTime = { value: 0 }; W.uWind = { value: 0.4 };

  // ---------- noise ----------
  function hash(x, y) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) & 0xffff) / 0xffff; }
  function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  function fbm(x, y, o) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < (o || 4); i++) { s += vnoise(x * f, y * f) * a; n += a; a *= 0.5; f *= 2.03; } return s / n; }
  W.fbm = fbm;
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // ---------- regions ----------
  const R = W.regions = [
    { id: 'valley', name: 'Bamboo Valley', x: 0, z: 0, weather: 'Clear spring morning', skyTop: '#2f6fc4', skyBot: '#cfe3f2', sun: '#fff1d6', sunI: 1.45, hemi: 0.39, elev: 0.62, night: 0, rain: 0, snow: 0, petals: 0.25, flies: 0, wind: 0.35, cloud: 0.35, fog: 0.0026, tint: [1.0, 1.0, 0.98], sat: 1.1, exp: 1.0, ground: [1.0, 1.02, 0.94] },
    { id: 'village', name: 'Willow Village', x: 300, z: 20, weather: 'Lantern night, fireflies', skyTop: '#050a22', skyBot: '#1d2147', sun: '#9fb5ff', sunI: 0.35, hemi: 0.15, elev: 0.55, night: 1, rain: 0, snow: 0, petals: 0, flies: 1, wind: 0.12, cloud: 0.25, fog: 0.004, tint: [0.92, 0.96, 1.12], sat: 1.05, exp: 1.25, ground: [0.85, 0.9, 0.85] },
    { id: 'frost', name: 'Frostfang Peaks', x: -20, z: -330, weather: 'Snowfall at dawn', skyTop: '#5d73a8', skyBot: '#f2c6ae', sun: '#ffd2b4', sunI: 1.15, hemi: 0.42, elev: 0.16, night: 0.1, rain: 0, snow: 1, petals: 0, flies: 0, wind: 0.7, cloud: 0.55, fog: 0.0055, tint: [1.0, 0.98, 1.04], sat: 0.95, exp: 1.0, ground: [1, 1, 1] },
    { id: 'storm', name: 'Thunder Plains', x: -320, z: 40, weather: 'Storm, lightning', skyTop: '#1c212b', skyBot: '#4c5361', sun: '#aab8d0', sunI: 0.5, hemi: 0.35, elev: 0.45, night: 0.45, rain: 1, snow: 0, petals: 0, flies: 0, wind: 1, cloud: 0.95, fog: 0.0065, tint: [0.95, 1.0, 1.06], sat: 0.8, exp: 1.1, ground: [0.78, 0.82, 0.74], lightning: 1 },
    { id: 'shore', name: 'Blossom Shore', x: 30, z: 320, weather: 'Sunset, falling petals', skyTop: '#29306f', skyBot: '#ff9b60', sun: '#ffa45c', sunI: 1.3, hemi: 0.32, elev: 0.09, night: 0.1, rain: 0, snow: 0, petals: 1, flies: 0, wind: 0.3, cloud: 0.45, fog: 0.0032, tint: [1.08, 0.98, 0.92], sat: 1.12, exp: 1.05, ground: [1.06, 1.0, 0.86] }
  ];
  R.forEach(r => { ['skyTop', 'skyBot', 'sun'].forEach(k => r[k + 'C'] = lin(r[k])); });
  W.regionWeights = function (x, z) {
    let s = 0; const w = R.map(r => { const d2 = (x - r.x) ** 2 + (z - r.z) ** 2; const v = Math.exp(-d2 / (2 * 120 * 120)) + 1e-6; s += v; return v; });
    return w.map(v => v / s);
  };
  W.flats = [{ x: 300, z: 20, r: 70, h: 1.2 }, { x: 0, z: 0, r: 34, h: 0.6 }, { x: -320, z: 40, r: 50, h: 0.5 }, { x: -20, z: -300, r: 45, h: 6 }];
  function roadDist(x, z) { let best = 99; for (let k = 1; k < R.length; k++) { const r = R[k]; const L = Math.hypot(r.x, r.z); const t = Math.max(0, Math.min(1, (x * r.x + z * r.z) / (L * L))); if (t < 0.06 || t > 0.86) continue; const wig = Math.sin(t * 9 + k) * 8; const d = Math.hypot(x - r.x * t - wig * r.z / L, z - r.z * t + wig * r.x / L); if (d < best) best = d; } return best; }
  function heightRaw(x, z) {
    const w = W.regionWeights(x, z);
    let h = (fbm(x * 0.012 + 50, z * 0.012 + 50) - 0.5) * 16;
    h += (fbm(x * 0.05, z * 0.05) - 0.5) * 1.8;
    h += w[2] * (fbm(x * 0.02 + 9, z * 0.02) * 52 - 9);
    h += w[0] * Math.pow(fbm(x * 0.03 + 3, z * 0.03 + 7), 3) * 18;
    h -= w[4] * Math.max(0, (z - 320)) * 0.2;
    const r = Math.max(Math.abs(x), Math.abs(z)); if (r > 410) h += Math.pow((r - 410) / 60, 1.6) * 14 * (0.6 + fbm(x * 0.03, z * 0.03));
    const rd = roadDist(x, z); if (rd < 6) h -= (1 - rd / 6) * 0.35;
    for (const f of W.flats) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r) { const k = Math.min(1, (f.r - d) / (f.r * 0.4)); h = h * (1 - k) + f.h * k; } }
    return h;
  }
  // cached grid, sampled bilinearly (matches the terrain mesh)
  const HG = new Float32Array((GN + 1) * (GN + 1)), GW = new Float32Array((GN + 1) * (GN + 1));
  W.height = function (x, z) {
    let fx = (x + HALF) / CELL, fz = (z + HALF) / CELL; fx = Math.max(0, Math.min(GN - 0.001, fx)); fz = Math.max(0, Math.min(GN - 0.001, fz));
    const ix = fx | 0, iz = fz | 0, ax = fx - ix, az = fz - iz, i = iz * (GN + 1) + ix;
    return (HG[i] * (1 - ax) + HG[i + 1] * ax) * (1 - az) + (HG[i + GN + 1] * (1 - ax) + HG[i + GN + 2] * ax) * az;
  };
  W.grassAt = function (x, z) { const ix = Math.round((x + HALF) / CELL), iz = Math.round((z + HALF) / CELL); if (ix < 0 || iz < 0 || ix > GN || iz > GN) return 0; return GW[iz * (GN + 1) + ix]; };

  // ---------- textures drawn in code ----------
  function canvasTex(w, h, draw, srgb) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
  W.glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.65)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
  W.petalTex = canvasTex(32, 32, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(16, 16, 13, 7, 0.6, 0, Math.PI * 2); x.fill(); });
  const foliageTex = (petal) => canvasTex(256, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    for (let i = 0; i < (petal ? 520 : 420); i++) { const px = Math.random() * w, py = Math.random() * h, a = Math.random() * 6.28, l = petal ? 5 + Math.random() * 4 : 9 + Math.random() * 9;
      const s = 150 + Math.random() * 105 | 0; x.fillStyle = `rgb(${s},${s},${s})`; x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.ellipse(0, 0, l, petal ? l * 0.8 : l * 0.38, 0, 0, 6.28); x.fill(); x.restore(); }
  }, true);
  const bambooTex = canvasTex(64, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#4f7a2a'); g.addColorStop(0.45, '#9cc15a'); g.addColorStop(1, '#3f6a22'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(30,50,10,${Math.random() * 0.12})`; x.fillRect(Math.random() * w, 0, 1 + Math.random() * 2, h); }
    for (let y = 0; y < h; y += 64) { x.fillStyle = '#c9d68a'; x.fillRect(0, y, w, 3); x.fillStyle = '#35511a'; x.fillRect(0, y + 3, w, 4); }
  }, true);
  bambooTex.wrapS = bambooTex.wrapT = T.RepeatWrapping;
  const lanternTex = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#e0301e'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 12) { x.fillStyle = 'rgba(80,0,0,.5)'; x.fillRect(i, 0, 2, h); } x.fillStyle = '#ffd36b'; x.font = 'bold 60px serif'; x.textAlign = 'center'; x.fillText('福', 64, 84); }, true);

  // ---------- materials helpers ----------
  function std(o) { return new T.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, o)); }
  function texMat(name, repeat, o) { const d = X.tex[name + '_d'], n = X.tex[name + '_n']; const m = std(Object.assign({ map: d ? d.clone() : null, normalMap: n && X.Q().normals ? n.clone() : null }, o || {})); [m.map, m.normalMap].forEach(t => { if (t) { t.needsUpdate = true; t.repeat.set(repeat[0], repeat[1]); } }); return m; }
  function addWind(mat, amp, href) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = W.uTime; sh.uniforms.uWind = W.uWind;
      sh.vertexShader = 'uniform float uTime;uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz + modelMatrix[3].xyz;
        #else
        vec3 ip = modelMatrix[3].xyz;
        #endif
        float hh = max(0.0, position.y) / ${href.toFixed(2)};
        float wv = sin(uTime * 1.4 + ip.x * 0.07 + ip.z * 0.05) + 0.45 * sin(uTime * 3.1 + ip.x * 0.3 + position.y);
        transformed.x += wv * hh * hh * ${amp.toFixed(3)} * (0.4 + uWind);
        transformed.z += wv * 0.45 * hh * hh * ${amp.toFixed(3)} * (0.4 + uWind);`);
    };
    return mat;
  }
  W.addWind = addWind;
  function merge(geos) {
    const parts = geos.map(g => g.index ? g.toNonIndexed() : g); const out = new T.BufferGeometry();
    ['position', 'normal', 'uv', 'color'].forEach(k => {
      if (!parts.every(p => p.attributes[k])) return; const sz = parts[0].attributes[k].itemSize; let n = 0; parts.forEach(p => n += p.attributes[k].count);
      const arr = new Float32Array(n * sz); let o = 0; parts.forEach(p => { arr.set(p.attributes[k].array.subarray(0, p.attributes[k].count * sz), o); o += p.attributes[k].count * sz; }); out.setAttribute(k, new T.BufferAttribute(arr, sz));
    });
    return out;
  }
  function vcolor(g, fn) { const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new T.Color(); for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; }
  // spatial chunks so each group of instances is culled (and shadowed) on its own
  const CH = 110;
  function chunked(scene, geo, mat, items, h, opt) {
    const groups = new Map();
    for (const it of items) { const k = Math.floor((it.x + HALF) / CH) + ',' + Math.floor((it.z + HALF) / CH); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
    const out = []; const m4 = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3(), p = new T.Vector3(), e = new T.Euler();
    groups.forEach((list, k) => {
      const [gx, gz] = k.split(',').map(Number); const cx = gx * CH - HALF + CH / 2, cz = gz * CH - HALF + CH / 2;
      const g = new T.BufferGeometry(); for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]); if (geo.index) g.setIndex(geo.index);
      g.boundingSphere = new T.Sphere(new T.Vector3(0, h / 2, 0), CH * 0.72 + h);
      const m = new T.InstancedMesh(g, mat, list.length); m.position.set(cx, 0, cz);
      list.forEach((it, i) => { e.set(it.rx || 0, it.ry || 0, it.rz || 0); q.setFromEuler(e); s.set(it.sx || it.s, it.sy || it.s, it.sz || it.s); p.set(it.x - cx, it.y, it.z - cz); m4.compose(p, q, s); m.setMatrixAt(i, m4); if (it.c) m.setColorAt(i, it.c); });
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = !!(opt && opt.cast); m.receiveShadow = !(opt && opt.noReceive); scene.add(m); out.push(m); W.chunks.push({ m, x: cx, z: cz, far: (opt && opt.far) || 330 });
    });
    return out;
  }

  // ---------- build ----------
  W.build = function (scene) {
    seed = 7; W.scene = scene; W.chunks = []; W.solids = []; W.lanterns = []; W.casters = [];
    // height grid
    for (let iz = 0; iz <= GN; iz++) for (let ix = 0; ix <= GN; ix++) HG[iz * (GN + 1) + ix] = heightRaw(ix * CELL - HALF, iz * CELL - HALF);
    buildSky(scene); buildLights(scene); buildTerrain(scene); buildWater(scene); buildMountains(scene);
    buildVegetation(scene); buildVillage(scene); buildLandmarks(scene); buildPresents(scene); buildWeather(scene);
    W.grass = new GrassField(scene);
  };

  // ---------- sky ----------
  function buildSky(scene) {
    const U = W.skyU = { top: { value: new T.Color() }, bot: { value: new T.Color() }, sunDir: { value: new T.Vector3(0, 1, 0) }, sunC: { value: new T.Color() }, night: { value: 0 }, cloud: { value: 0.4 }, time: W.uTime, storm: { value: 0 } };
    const mat = new T.ShaderMaterial({
      uniforms: U, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0);gl_Position=p.xyww;}',
      fragmentShader: `uniform vec3 top,bot,sunC,sunDir;uniform float night,cloud,time,storm;varying vec3 vP;
        float h3(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
        float fb(vec2 p){float s=0.0,a=0.5;for(int i=0;i<4;i++){s+=n2(p)*a;p=p*2.03+vec2(1.7,9.2);a*=0.5;}return s*1.07;}
        void main(){vec3 d=normalize(vP);float y=d.y;
          float hz=pow(1.0-max(y,0.0),3.0);
          vec3 c=mix(top,bot,hz); c=mix(c,bot*0.55,smoothstep(0.0,-0.25,y));
          float sd=max(dot(d,normalize(sunDir)),0.0);
          c+=sunC*(pow(sd,8.0)*0.35+pow(sd,64.0)*0.6)*(1.0-night*0.85);
          c+=sunC*smoothstep(0.9993,0.9997,sd)*8.0*(1.0-night);
          // moon
          vec3 md=normalize(vec3(-0.4,0.55,-0.7)); float mm=max(dot(d,md),0.0); c+=vec3(0.75,0.82,1.0)*(smoothstep(0.9990,0.9994,mm)*2.5+pow(mm,40.0)*0.15)*night;
          // stars
          if(y>0.0){vec3 sp=floor(d*260.0);float st=h3(sp);c+=vec3(1.0,0.95,0.9)*step(0.9965,st)*night*(0.6+0.4*sin(time*3.0+st*50.0))*smoothstep(0.0,0.3,y);}
          // clouds
          if(y>0.01){vec2 uv=d.xz/(y+0.12)*0.9+vec2(time*0.006,time*0.002);float n=fb(uv*1.3);float cov=mix(0.62,0.32,cloud);float cl=smoothstep(cov,cov+0.28,n)*smoothstep(0.0,0.2,y);
            float lit=0.55+0.45*n2(uv*2.6+normalize(sunDir).xz*0.12);vec3 cc=mix(bot*0.9+sunC*0.25,vec3(1.0),0.35)*lit;cc=mix(cc,vec3(0.06,0.07,0.1),storm*0.75);cc=mix(cc,top*0.6+vec3(0.02),night*0.8);
            cc+=sunC*pow(sd,6.0)*0.6*(1.0-night);c=mix(c,cc,cl*0.92);}
          gl_FragColor=vec4(c,1.0);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`
    });
    W.sky = new T.Mesh(new T.SphereGeometry(950, 32, 16), mat); W.sky.renderOrder = -10; W.sky.frustumCulled = false; scene.add(W.sky);
    W.envScene = new T.Scene(); W.envSky = new T.Mesh(new T.SphereGeometry(50, 24, 12), mat); W.envScene.add(W.envSky);
  }
  function buildLights(scene) {
    W.hemi = new T.HemisphereLight('#bcd', '#443', 0.5); scene.add(W.hemi);
    const s = W.sun = X.sun = new T.DirectionalLight('#fff', 2.5); s.castShadow = X.Q().shadow > 0; s.shadow.mapSize.set(X.Q().shadow || 512, X.Q().shadow || 512);
    const sc = s.shadow.camera; sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 260; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.04; s.shadow.radius = 3;
    scene.add(s); scene.add(s.target);
    W.heroLight = new T.PointLight('#ffd27a', 0, 14, 2); scene.add(W.heroLight);
    scene.fog = new T.FogExp2('#cde', 0.003);
    W.pmrem = new T.PMREMGenerator(X.renderer); W.pmrem.compileEquirectangularShader && W.pmrem.compileEquirectangularShader();
  }

  // ---------- terrain ----------
  function buildTerrain(scene) {
    const g = new T.PlaneGeometry(SIZE, SIZE, GN, GN); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, n = pos.count, col = new Float32Array(n * 3), spl = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), z = pos.getZ(i), ix = Math.round((x + HALF) / CELL), iz = Math.round((z + HALF) / CELL);
      const h = HG[iz * (GN + 1) + ix]; pos.setY(i, h);
      const hx = W.height(x + 2, z) - W.height(x - 2, z), hz = W.height(x, z + 2) - W.height(x, z - 2); const slope = Math.hypot(hx, hz) / 4;
      const w = W.regionWeights(x, z); const nn = fbm(x * 0.06, z * 0.06);
      let rock = Math.min(1, Math.max(0, (slope - 0.45) / 0.35)); const rr = Math.max(Math.abs(x), Math.abs(z)); if (rr > 425) rock = Math.max(rock, Math.min(1, (rr - 425) / 40));
      let snow = Math.min(1, Math.max(0, (w[2] - 0.3) * 2.6 + (h - 14) / 10 + (nn - 0.5) * 0.8)); snow = Math.max(0, snow - rock * 0.5);
      let sand = w[4] > 0.25 ? Math.min(1, Math.max(0, (1.6 - h) / 1.4)) : Math.min(1, Math.max(0, (0.2 - h) / 1.2));
      const rd = roadDist(x, z); let dirt = rd < 4.5 ? Math.min(1, (4.5 - rd) / 2.5) : 0;
      if (Math.hypot(x - R[1].x, z - R[1].z) < 30) dirt = Math.max(dirt, 0.85); if (Math.hypot(x, z) < 12) dirt = Math.max(dirt, 0.6);
      dirt = Math.max(dirt, w[3] * 0.35 * nn + (nn > 0.62 ? 0.4 : 0));
      let tot = rock + snow + sand + dirt; if (tot > 1) { rock /= tot; snow /= tot; sand /= tot; dirt /= tot; tot = 1; }
      spl[i * 4] = rock; spl[i * 4 + 1] = snow; spl[i * 4 + 2] = sand; spl[i * 4 + 3] = dirt;
      GW[iz * (GN + 1) + ix] = Math.max(0, 1 - tot * 1.6) * (h > -0.3 ? 1 : 0);
      let r = 0, gg = 0, b = 0; R.forEach((rg, k) => { r += rg.ground[0] * w[k]; gg += rg.ground[1] * w[k]; b += rg.ground[2] * w[k]; });
      const v = 0.88 + nn * 0.24; col[i * 3] = r * v; col[i * 3 + 1] = gg * v; col[i * 3 + 2] = b * v;
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('splat', new T.BufferAttribute(spl, 4)); g.computeVertexNormals();
    const tx = X.tex; const hasN = X.Q().normals && !X.lowUnits;
    const mat = std({ vertexColors: true, roughness: 0.95, normalMap: hasN ? tx.forrest_ground_01_n : null, envMapIntensity: 0.55 });
    mat.onBeforeCompile = (sh) => {
      const S = ['forrest_ground_01', 'mossy_rock', 'snow_02', 'coast_sand_01', 'leafy_grass']; const U = ['tG', 'tR', 'tS', 'tA', 'tD'];
      S.forEach((s, i) => { sh.uniforms[U[i]] = { value: tx[s + '_d'] }; if (hasN) sh.uniforms['n' + U[i]] = { value: tx[s + '_n'] }; });
      sh.vertexShader = 'attribute vec4 splat;varying vec4 vSplat;varying vec2 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat=splat;vW=(modelMatrix*vec4(transformed,1.0)).xz;');
      sh.fragmentShader = 'varying vec4 vSplat;varying vec2 vW;uniform sampler2D ' + U.join(',') + ';\n' + (hasN ? 'uniform sampler2D ' + U.map(u => 'n' + u).join(',') + ';\n' : '') + sh.fragmentShader
        .replace('#include <map_fragment>', `
          vec2 u1=vec2(vW.x,-vW.y)/6.5;
          vec4 sp=vSplat; float gw=clamp(1.0-sp.x-sp.y-sp.z-sp.w,0.0,1.0);
          vec3 alb=vec3(0.0);
          if(gw>0.01) alb+=sRGBToLinear(texture2D(tG,u1)).rgb*gw;
          if(sp.x>0.01) alb+=sRGBToLinear(texture2D(tR,u1*0.7)).rgb*sp.x;
          if(sp.y>0.01) alb+=sRGBToLinear(texture2D(tS,u1)).rgb*sp.y;
          if(sp.z>0.01) alb+=sRGBToLinear(texture2D(tA,u1)).rgb*sp.z;
          if(sp.w>0.01) alb+=sRGBToLinear(texture2D(tD,u1)).rgb*sp.w;
          diffuseColor.rgb*=alb*1.15;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.55,vSplat.y);')
        .replace('#include <normal_fragment_maps>', hasN ? `
          vec3 nb=vec3(0.0); float gw2=clamp(1.0-vSplat.x-vSplat.y-vSplat.z-vSplat.w,0.0,1.0);
          if(gw2>0.01) nb+=texture2D(ntG,u1).xyz*gw2; if(vSplat.x>0.01) nb+=texture2D(ntR,u1*0.7).xyz*vSplat.x; if(vSplat.y>0.01) nb+=texture2D(ntS,u1).xyz*vSplat.y;
          if(vSplat.z>0.01) nb+=texture2D(ntA,u1).xyz*vSplat.z; if(vSplat.w>0.01) nb+=texture2D(ntD,u1).xyz*vSplat.w; nb=nb*2.0-1.0;
          nb.xy*=1.1; normal=perturbNormal2Arb(-vViewPosition,normal,normalize(nb),faceDirection);` : '');
    };
    W.ground = new T.Mesh(g, mat); W.ground.receiveShadow = true; scene.add(W.ground);
  }

  // ---------- water ----------
  function buildWater(scene) {
    const n = X.tex.water_n; let nm = null; if (n) { nm = n.clone(); nm.needsUpdate = true; nm.repeat.set(70, 70); }
    const m = std({ color: lin('#1d5a73'), roughness: 0.08, metalness: 0.1, normalMap: nm, normalScale: new T.Vector2(0.6, 0.6), transparent: true, opacity: 0.88, envMapIntensity: 1.3 });
    const w = new T.Mesh(new T.PlaneGeometry(SIZE * 2.2, SIZE * 2.2), m); w.rotation.x = -Math.PI / 2; w.position.y = -1.2; w.receiveShadow = true; scene.add(w); W.water = w;
  }
  // misty far ranges for scale
  function buildMountains(scene) {
    W.ranges = [];
    [[720, 0.55, 140, 46], [880, 0.78, 200, 38]].forEach(([rad, mist, hgt, cnt], li) => {
      const geos = []; for (let i = 0; i < cnt; i++) { const a = i / cnt * 6.283 + li; const g = new T.ConeGeometry(70 + rnd() * 90, hgt * (0.5 + rnd() * 0.8), 7, 4); const p = g.attributes.position;
        for (let k = 0; k < p.count; k++) { const yy = p.getY(k); p.setXYZ(k, p.getX(k) * (0.8 + rnd() * 0.4), yy + (rnd() - 0.5) * 12, p.getZ(k) * (0.8 + rnd() * 0.4)); }
        g.translate(Math.cos(a) * rad, (hgt * 0.25) - 20, Math.sin(a) * rad); geos.push(g); }
      const g = merge(geos); g.computeVertexNormals();
      const m = new T.MeshBasicMaterial({ color: '#888', fog: false }); const mesh = new T.Mesh(g, m); mesh.userData.mist = mist; mesh.renderOrder = -5; scene.add(mesh); W.ranges.push(mesh);
    });
  }

  // ---------- vegetation ----------
  function scatter(n, test) { const out = []; let tries = 0; while (out.length < n && tries < n * 40) { tries++; const x = (rnd() - 0.5) * SIZE * 0.86, z = (rnd() - 0.5) * SIZE * 0.86; const h = W.height(x, z); if (h < 0.3) continue; if (W.flats.some(f => Math.hypot(x - f.x, z - f.z) < f.r * 0.8)) continue; if (roadDist(x, z) < 6) continue; const w = W.regionWeights(x, z); if (test(w, h, x, z)) out.push({ x, y: h - 0.15, z, w }); } return out; }
  function buildVegetation(scene) {
    const q = X.Q().trees; const lc = new T.Color();
    // bamboo: culms with node rings and sprays of blade leaves
    {
      const culm = new T.CylinderGeometry(0.07, 0.09, 11, 7, 1, true); culm.translate(0, 5.5, 0); const uv = culm.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 6);
      const leaves = []; for (let s = 0; s < 6; s++) { const hy = 4.6 + s * 1.1; const a0 = s * 2.4;
        for (let l = 0; l < 6; l++) { const a = a0 + l * 1.05, len = 0.6 + Math.random() * 0.4, out = 0.25 + l * 0.15; const lg = new T.PlaneGeometry(len, 0.09, 1, 1);
          lg.translate(len / 2, 0, 0); lg.rotateZ(-0.35 - Math.random() * 0.4); lg.rotateX(Math.random() * 1.2); lg.rotateY(a); lg.translate(Math.cos(a) * out * 0.4, hy + l * 0.05 + Math.random() * 0.2, -Math.sin(a) * out * 0.4);
          vcolor(lg, (c) => c.setHSL(0.24 + Math.random() * 0.04, 0.55, 0.28 + Math.random() * 0.16)); leaves.push(lg); } }
      const lgeo = merge(leaves); lgeo.computeVertexNormals();
      const items = scatter(Math.floor(2200 * q), (w) => w[0] > 0.45 && rnd() < w[0] * 1.1).map(p => ({ x: p.x, y: p.y, z: p.z, s: 0.75 + rnd() * 0.5, ry: rnd() * 6.28, rx: (rnd() - 0.5) * 0.1, rz: (rnd() - 0.5) * 0.1 }));
      const cm = addWind(std({ map: bambooTex, roughness: 0.45 }), 0.6, 11); const lm = addWind(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 0.75, 11);
      chunked(scene, culm, cm, items, 12, { cast: true }); chunked(scene, lgeo, lm, items, 12, { cast: true });
    }
    // pines with layered boughs, snow-dusted in the north
    {
      const tr = new T.CylinderGeometry(0.18, 0.38, 6, 7); tr.translate(0, 3, 0);
      const mkCanopy = (snowy) => { const layers = []; for (let i = 0; i < 6; i++) { const r = 2.6 - i * 0.38, hh = 2.2 - i * 0.12; const c = new T.ConeGeometry(r, hh, 8, 1); const p = c.attributes.position;
          for (let k = 0; k < p.count; k++) { const y = p.getY(k); if (y < -hh / 2 + 0.01) p.setY(k, y - 0.35 - Math.random() * 0.3); p.setX(k, p.getX(k) * (0.85 + Math.random() * 0.3)); p.setZ(k, p.getZ(k) * (0.85 + Math.random() * 0.3)); }
          c.translate(0, 2.6 + i * 1.05, 0); vcolor(c, (col, x, y, z) => { col.setHSL(0.36, 0.38, 0.12 + (y - 2) * 0.012 + Math.random() * 0.03); if (snowy && (Math.random() < 0.55)) col.setRGB(0.92, 0.95, 1.0); }); layers.push(c); }
        const g = merge(layers); g.computeVertexNormals(); return g; };
      const items = scatter(Math.floor(900 * q), (w, h) => (w[2] > 0.35 && rnd() < w[2]) || (w[3] > 0.5 && rnd() < 0.07)).map(p => ({ x: p.x, y: p.y, z: p.z, s: 0.8 + rnd() * 0.8, ry: rnd() * 6.28, snowy: p.w[2] > 0.5 }));
      const bark = texMat('sakura_bark', [1, 3], {});
      chunked(scene, tr, bark, items, 12, { cast: true });
      chunked(scene, mkCanopy(true), addWind(std({ vertexColors: true, roughness: 0.9 }), 0.25, 9), items.filter(i => i.snowy), 12, { cast: true });
      chunked(scene, mkCanopy(false), addWind(std({ vertexColors: true, roughness: 0.9 }), 0.25, 9), items.filter(i => !i.snowy), 12, { cast: true });
    }
    // broadleaf and blossom trees: bent trunks, leafy cut-out canopies
    {
      const curve = new T.CatmullRomCurve3([new T.Vector3(0, 0, 0), new T.Vector3(0.3, 1.6, 0.1), new T.Vector3(-0.2, 3.2, 0.2), new T.Vector3(0.4, 4.6, -0.1)]);
      const trunk = new T.TubeGeometry(curve, 6, 0.32, 6, false); const p0 = trunk.attributes.position; for (let i = 0; i < p0.count; i++) { const y = p0.getY(i); const k = 1 - y / 6; p0.setX(i, p0.getX(i) * (0.55 + k * 0.6)); p0.setZ(i, p0.getZ(i) * (0.55 + k * 0.6)); }
      const br = new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0.2, 3, 0), new T.Vector3(1.4, 4.2, 0.4), new T.Vector3(2.0, 5.0, 0.6)]), 4, 0.12, 4, false);
      const br2 = br.clone(); br2.rotateY(2.4); const trunkG = merge([trunk, br, br2]); trunkG.computeVertexNormals();
      // canopy from leaf cards spread through a few clumps, normals bent outward for soft light
      const cards = []; const clumps = [[0, 5.9, 0, 1.9], [1.5, 5.2, 0.6, 1.4], [-1.3, 5.4, -0.5, 1.4], [0.4, 5.0, -1.5, 1.3], [-0.6, 4.9, 1.4, 1.3], [0.2, 6.8, 0.2, 1.2]];
      clumps.forEach(([cx, cy, cz, cr]) => { for (let i = 0; i < 10; i++) {
        const q = new T.PlaneGeometry(1.8, 1.8); q.rotateX(Math.random() * 3.14); q.rotateY(Math.random() * 6.28); q.rotateZ((Math.random() - 0.5) * 1.2);
        const u = Math.random() * 6.28, v = Math.acos(2 * Math.random() - 1), rr = cr * Math.cbrt(Math.random()); q.translate(cx + Math.sin(v) * Math.cos(u) * rr, cy + Math.cos(v) * rr * 0.7, cz + Math.sin(v) * Math.sin(u) * rr);
        const p = q.attributes.position, nn = q.attributes.normal; for (let k = 0; k < p.count; k++) { const nx = p.getX(k) - cx * 0.4, ny = p.getY(k) - 5.2, nz = p.getZ(k) - cz * 0.4; const l = Math.hypot(nx, ny, nz) || 1; nn.setXYZ(k, nx / l, ny / l, nz / l); }
        cards.push(q); } });
      const canopy = merge(cards);

      const items = scatter(Math.floor(800 * q), (w) => (w[4] > 0.3 && rnd() < 0.8) || (w[0] > 0.3 && rnd() < 0.1) || (w[1] > 0.3 && rnd() < 0.45) || (w[3] > 0.4 && rnd() < 0.12)).map(p => {
        const blossom = p.w[4] > 0.3 || (p.w[0] > 0.3 && rnd() < 0.5); const c = blossom ? lin(['#ffc4d8', '#ffb0c8', '#ffd6e4'][Math.floor(rnd() * 3)]) : p.w[1] > 0.3 ? lin('#5e8f48') : p.w[3] > 0.4 ? lin('#3d5a3a') : lin('#4f8a3c');
        return { x: p.x, y: p.y, z: p.z, s: 0.8 + rnd() * 0.6, ry: rnd() * 6.28, c, blossom }; });
      chunked(scene, trunkG, texMat('sakura_bark', [2, 2], {}), items, 9, { cast: true });
      const leafM = (petal) => addWind(std({ map: foliageTex(petal), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.75 }), 0.22, 7);
      chunked(scene, canopy, leafM(true), items.filter(i => i.blossom), 9, { cast: true });
      chunked(scene, canopy, leafM(false), items.filter(i => !i.blossom), 9, { cast: true });
    }
    // rocks
    {
      const g = new T.IcosahedronGeometry(1, 1); const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const v = new T.Vector3(p.getX(k), p.getY(k), p.getZ(k)); const n = fbm(v.x * 1.7 + 5, v.z * 1.7 + v.y * 1.3, 3); v.multiplyScalar(0.7 + n * 0.6); p.setXYZ(k, v.x, v.y * 0.7, v.z); }
      g.computeVertexNormals();
      const items = scatter(Math.floor(700 * q), () => true).map(p => { const s = 0.3 + rnd() * rnd() * 3.2; return { x: p.x, y: p.y + s * 0.1, z: p.z, s, sy: s * (0.6 + rnd() * 0.4), ry: rnd() * 6.28, rx: rnd() * 0.3 }; });
      chunked(scene, g, texMat('mossy_rock', [2, 2], { roughness: 0.9 }), items, 6, { cast: true, far: 210 });
    }
  }

  // ---------- grass field around the hero ----------
  function GrassField(scene) {
    const TILE = 30; this.tiles = new Map(); this.scene = scene;
    const blades = []; for (let b = 0; b < 7; b++) { const hgt = 0.22 + Math.random() * 0.3, w = 0.035 + Math.random() * 0.025, a = Math.random() * 6.28, r = Math.random() * 0.45, bend = (Math.random() - 0.3) * 0.25;
      const g = new T.BufferGeometry(); const pts = [[-w, 0], [w, 0], [-w * 0.7, hgt * 0.5], [w * 0.7, hgt * 0.5], [0, hgt]]; const pos = [];
      const tri = [[0, 1, 2], [1, 3, 2], [2, 3, 4]]; tri.forEach(t => t.forEach(i => { const [x, y] = pts[i]; const k = y / hgt; pos.push(x, y, bend * k * k); }));
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.rotateY(a); g.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
      const nrm = []; const col = []; for (let i = 0; i < pos.length / 3; i++) { nrm.push(0, 1, 0); const k = pos[i * 3 + 1] / hgt; col.push(0.13 + k * 0.32, 0.22 + k * 0.38, 0.06 + k * 0.1); }
      g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); blades.push(g); }
    this.geo = merge(blades);
    this.mat = addWind(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 0.35, 0.8);
    const fl = new T.IcosahedronGeometry(0.07, 0); fl.translate(0, 0.3, 0); this.fgeo = fl; this.fmat = new T.MeshStandardMaterial({ color: '#fff', roughness: 0.6 });
    this.TILE = TILE;
  }
  GrassField.prototype.update = function (px, pz) {
    const per = X.Q().grass; const T_ = this.TILE; const cx = Math.floor(px / T_), cz = Math.floor(pz / T_); const want = new Set();
    if (per > 0) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) want.add((cx + i) + ',' + (cz + j));
    this.tiles.forEach((m, k) => { if (!want.has(k)) { this.scene.remove(m.g); this.scene.remove(m.f); m.g.dispose && m.g.dispose(); this.tiles.delete(k); } });
    let built = 0;
    want.forEach(k => { if (this.tiles.has(k) || built >= 2) return; built++; const [tx, tz] = k.split(',').map(Number); this.tiles.set(k, this.build(tx, tz, per)); });
  };
  GrassField.prototype.build = function (tx, tz, per) {
    const T_ = this.TILE, m = new T.InstancedMesh(this.geo, this.mat, per), f = new T.InstancedMesh(this.fgeo, this.fmat, Math.ceil(per * 0.06) + 1);
    [m, f].forEach(q => { q.instanceColor = new T.InstancedBufferAttribute(new Float32Array(q.count * 3).fill(1), 3); });
    let s = (tx * 73856093) ^ (tz * 19349663); const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    const d = new T.Object3D(), c = new T.Color(); let k = 0, kf = 0;
    for (let i = 0; i < per; i++) { const x = (tx + r()) * T_, z = (tz + r()) * T_; const gw = W.grassAt(x, z); if (r() > gw) continue;
      d.position.set(x, W.height(x, z) - 0.03, z); d.rotation.set(0, r() * 6.28, 0); const sc = 0.6 + r() * 0.6; d.scale.set(sc, sc * (0.7 + r() * 0.5), sc); d.updateMatrix(); m.setMatrixAt(k, d.matrix);
      const w = W.regionWeights(x, z); c.setRGB(1, 1, 1); if (w[3] > 0.3) c.setRGB(0.8, 0.85, 0.65); if (w[4] > 0.3) c.setRGB(1.15, 1.05, 0.7); if (w[1] > 0.4) c.setRGB(0.75, 0.85, 0.8); c.multiplyScalar(0.85 + r() * 0.3); m.setColorAt(k, c); k++;
      if (r() < 0.06 && kf < f.count) { d.scale.setScalar(0.8 + r() * 0.5); d.updateMatrix(); f.setMatrixAt(kf, d.matrix); f.setColorAt(kf, lin(['#ffd34d', '#ff7aa8', '#ffffff', '#b38cff', '#ff5a4a'][Math.floor(r() * 5)])); kf++; } }
    m.count = k; f.count = kf; m.receiveShadow = true; m.frustumCulled = false; f.frustumCulled = false; if (m.instanceColor) m.instanceColor.needsUpdate = true; if (f.instanceColor) f.instanceColor.needsUpdate = true;
    this.scene.add(m); this.scene.add(f); return { g: m, f };
  };
  GrassField.prototype.clear = function () { this.tiles.forEach(m => { this.scene.remove(m.g); this.scene.remove(m.f); }); this.tiles.clear(); };
  W.applyQuality = function () { if (W.grass) W.grass.clear(); };

  // ---------- architecture ----------
  let M_ = null;
  function mats() {
    if (M_) return M_;
    M_ = { wall: texMat('plastered_wall', [2, 1], { roughness: 0.92 }), roof: texMat('grey_roof_tiles', [4, 3], { roughness: 0.7, color: lin('#9aa0a8') }), wood: texMat('dark_wooden_planks', [1, 2], { roughness: 0.7 }),
      lacquer: std({ color: lin('#9e1b16'), roughness: 0.32, metalness: 0.05 }), gold: std({ color: lin('#d9a636'), roughness: 0.3, metalness: 0.9 }), stone: texMat('mossy_rock', [1, 1], { color: lin('#b8b4aa'), roughness: 0.9 }),
      paper: std({ color: lin('#ffd9a0'), emissive: lin('#ffb060'), emissiveIntensity: 0.9, roughness: 0.9 }) };
    return M_;
  }
  // hip roof with concave slopes and upswept corners
  function roofGeo(w, d, h, lift) {
    const g = new T.ConeGeometry(1, 1, 4, 8, true); g.rotateY(Math.PI / 4); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const t = 0.5 - y; // 0 apex, 1 eave
      const ang = Math.atan2(z, x); const corner = Math.pow(Math.abs(Math.sin(2 * ang)), 4);
      const ny = h * Math.pow(1 - t, 1.7) + lift * Math.pow(t, 3) * corner; p.setXYZ(i, x * w * 0.75, ny, z * d * 0.75); }
    g.computeVertexNormals(); return g;
  }
  function addMesh(parent, geo, mat, x, y, z, cast) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast !== false; m.receiveShadow = true; parent.add(m); return m; }
  function house(x, z, rot, w, d, hgt) {
    const M = mats(); const g = new T.Group(); const h = W.height(x, z);
    addMesh(g, new T.BoxGeometry(w + 0.6, 0.5, d + 0.6), M.stone, 0, 0.25, 0);
    addMesh(g, new T.BoxGeometry(w, hgt, d), M.wall, 0, hgt / 2 + 0.5, 0);
    [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]].forEach(([a, b]) => addMesh(g, new T.CylinderGeometry(0.17, 0.19, hgt + 0.2, 10), M.lacquer, a * w / 2, hgt / 2 + 0.5, b * d / 2));
    addMesh(g, new T.BoxGeometry(w + 0.4, 0.3, d + 0.4), M.wood, 0, hgt + 0.55, 0);
    addMesh(g, roofGeo(w + 2.6, d + 2.6, 2.3, 0.9), M.roof, 0, hgt + 0.7, 0);
    addMesh(g, new T.BoxGeometry(w * 0.55, 0.22, 0.22), M.roof, 0, hgt + 3.0, 0);
    addMesh(g, new T.BoxGeometry(1.3, 2.1, 0.1), M.wood, 0, 1.55, d / 2 + 0.02);
    const win = std({ color: lin('#2b1a10'), emissive: lin('#ffb05a'), emissiveIntensity: 1.4, roughness: 0.8 });
    [-1, 1].forEach(s => { addMesh(g, new T.BoxGeometry(0.95, 0.95, 0.08), win, s * w * 0.3, hgt * 0.62 + 0.5, d / 2 + 0.03, false); const lat = addMesh(g, new T.BoxGeometry(1.1, 1.1, 0.06), M.wood, s * w * 0.3, hgt * 0.62 + 0.5, d / 2 + 0.06, false); lat.scale.set(1, 1, 1); });
    g.position.set(x, h, z); g.rotation.y = rot; W.scene.add(g); W.solids.push({ x, z, r: Math.max(w, d) * 0.62 });
    return g;
  }
  function lantern(x, y, z, glowColor) {
    const M = mats(); const g = new T.Group(); const prof = []; for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push(new T.Vector2(0.12 + Math.sin(t * Math.PI) * 0.24, t * 0.6 - 0.3)); }
    const body = new T.Mesh(new T.LatheGeometry(prof, 14), std({ map: lanternTex, emissive: lin('#ff6a3a'), emissiveMap: lanternTex, emissiveIntensity: 1.6, roughness: 0.9, side: T.DoubleSide })); g.add(body);
    addMesh(g, new T.CylinderGeometry(0.13, 0.13, 0.06, 10), M.gold, 0, 0.32, 0, false); addMesh(g, new T.CylinderGeometry(0.13, 0.13, 0.06, 10), M.gold, 0, -0.32, 0, false);
    const s = new T.Sprite(new T.SpriteMaterial({ map: W.glowTex, color: glowColor || '#ff9a4a', transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.scale.set(2.6, 2.6, 1); g.add(s);
    g.position.set(x, y, z); W.scene.add(g); W.lanterns.push(s);
  }
  function buildVillage(scene) {
    const V = R[1];
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.2, r = 34 + (i % 2) * 14; house(V.x + Math.cos(a) * r, V.z + Math.sin(a) * r, -a - Math.PI / 2, 7 + (i % 3), 5.5, 3.4); }
    const M = mats(); const cloth = ['#b0281f', '#d9a12a', '#2b5fa8'];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, x = V.x + Math.cos(a) * 16, z = V.z + Math.sin(a) * 16, h = W.height(x, z); const g = new T.Group();
      addMesh(g, new T.BoxGeometry(3, 1, 1.6), M.wood, 0, 0.5, 0); const aw = addMesh(g, new T.BoxGeometry(3.6, 0.08, 2.4), std({ color: lin(cloth[i % 3]), roughness: 0.9, normalMap: X.tex.fabric_n || null }), 0, 2.45, 0); aw.rotation.x = 0.15;
      [[-1.6, -0.9], [1.6, -0.9], [-1.6, 0.9], [1.6, 0.9]].forEach(([a2, b2]) => addMesh(g, new T.CylinderGeometry(0.06, 0.06, 2.5, 6), M.wood, a2, 1.25, b2));
      for (let j = 0; j < 7; j++) addMesh(g, new T.SphereGeometry(0.16, 10, 8), std({ color: lin(['#ff8a3d', '#ffd34d', '#9bd35a', '#e84b5a'][j % 4]), roughness: 0.5 }), -1.2 + j * 0.4, 1.13, (j % 2) * 0.3 - 0.15, false);
      g.position.set(x, h, z); g.rotation.y = -a + Math.PI / 2; scene.add(g); }
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, r = 24 + (i % 3) * 6; const x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r; lantern(x, W.height(x, z) + 4.2, z); }
    const well = addMesh(scene, new T.CylinderGeometry(1.6, 1.8, 1.1, 20), M.stone, V.x, W.height(V.x, V.z) + 0.55, V.z); W.solids.push({ x: V.x, z: V.z, r: 2 });
  }
  function gate(x, z, rot, color) {
    const M = mats(); const g = new T.Group(); const h = W.height(x, z); const lac = color ? std({ color: lin(color), roughness: 0.32 }) : M.lacquer;
    [-3.4, 3.4].forEach(s => { addMesh(g, new T.CylinderGeometry(0.38, 0.42, 7.5, 14), lac, s, 3.75, 0); addMesh(g, new T.BoxGeometry(1.2, 0.8, 1.2), M.stone, s, 0.4, 0); });
    addMesh(g, new T.BoxGeometry(9, 0.55, 0.7), lac, 0, 6.2, 0); addMesh(g, new T.BoxGeometry(8, 0.35, 0.5), M.wood, 0, 5.2, 0);
    addMesh(g, roofGeo(11.5, 2.4, 1.4, 0.7), M.roof, 0, 7.0, 0);
    const pl = addMesh(g, new T.BoxGeometry(2.2, 1.0, 0.2), M.gold, 0, 5.7, 0.42);
    g.position.set(x, h, z); g.rotation.y = rot; W.scene.add(g);
  }
  function pagoda(x, z, levels, roofTint) {
    const M = mats(); const g = new T.Group(); const h = W.height(x, z); let y = 0.6, w = 8;
    addMesh(g, new T.BoxGeometry(w + 3, 1.2, w + 3), M.stone, 0, 0.6, 0);
    for (let i = 0; i < levels; i++) { addMesh(g, new T.BoxGeometry(w, 3, w), M.wall, 0, y + 1.5, 0); [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => addMesh(g, new T.CylinderGeometry(0.22, 0.22, 3, 8), M.lacquer, a * w / 2, y + 1.5, b * w / 2));
      addMesh(g, roofGeo(w + 3.6, w + 3.6, 1.6, 0.9), M.roof, 0, y + 3.0, 0); y += 3.6; w *= 0.8; }
    addMesh(g, new T.ConeGeometry(0.35, 4, 8), M.gold, 0, y + 1.8, 0);
    g.position.set(x, h, z); W.scene.add(g); W.solids.push({ x, z, r: 6 });
  }
  function buildLandmarks(scene) {
    const M = mats();
    pagoda(-30, -40, 5); gate(0, 34, 0); gate(250, 20, Math.PI / 2); gate(-20, -260, 0, '#5a2a6a'); gate(-280, 40, Math.PI / 2, '#3a3a3a');
    pagoda(-40, -360, 7); pagoda(80, 300, 3);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const x = -320 + Math.cos(a) * 30, z = 40 + Math.sin(a) * 30; const s = addMesh(scene, new T.BoxGeometry(2, 7, 1.4, 2, 6, 2), M.stone, x, W.height(x, z) + 3, z); s.rotation.set((Math.random() - 0.5) * 0.15, -a, (Math.random() - 0.5) * 0.15); }
    addMesh(scene, new T.CylinderGeometry(6, 6.6, 0.6, 40), M.stone, 0, W.height(0, 0) + 0.3, 0);
    const lotus = new T.Mesh(new T.TorusGeometry(2.2, 0.12, 8, 48), std({ color: lin('#f5cc63'), emissive: lin('#f5cc63'), emissiveIntensity: 1.2 })); lotus.rotation.x = Math.PI / 2; lotus.position.set(0, W.height(0, 0) + 0.65, 0); scene.add(lotus);
  }

  // ---------- presents ----------
  W.presents = [];
  function buildPresents(scene) {
    const cols = ['#c8281e', '#2462b8', '#7a3aa8', '#1f8a4c', '#e08a12', '#d4307a'];
    const rib = std({ color: lin('#ffd76a'), metalness: 0.85, roughness: 0.25, emissive: lin('#ffb020'), emissiveIntensity: 0.35 });
    for (let i = 0; i < 70; i++) {
      let x, z, h, tries = 0; do { x = (rnd() - 0.5) * 820; z = (rnd() - 0.5) * 820; h = W.height(x, z); tries++; } while ((h < 0.3 || h > 30) && tries < 40);
      if (i < 3) { x = -14 + i * 14; z = 22 + (i % 2) * 6; h = W.height(x, z); }
      const g = new T.Group(); const c = lin(cols[i % cols.length]); const paper = std({ color: c, roughness: 0.35, metalness: 0.1, normalMap: X.tex.fabric_n || null });
      addMesh(g, new T.BoxGeometry(1, 0.8, 1), paper, 0, 0, 0); addMesh(g, new T.BoxGeometry(1.04, 0.84, 0.16), rib, 0, 0, 0); addMesh(g, new T.BoxGeometry(0.16, 0.84, 1.04), rib, 0, 0, 0);
      addMesh(g, new T.BoxGeometry(1.1, 0.18, 1.1), paper, 0, 0.45, 0);
      [-1, 1].forEach(s => { const bw = addMesh(g, new T.TorusGeometry(0.17, 0.05, 8, 16), rib, s * 0.16, 0.66, 0); bw.rotation.y = Math.PI / 2; bw.rotation.x = s * 0.4; });
      const glow = new T.Sprite(new T.SpriteMaterial({ map: W.glowTex, color: '#ffe3a0', transparent: true, opacity: 0.45, blending: T.AdditiveBlending, depthWrite: false })); glow.scale.set(3.5, 3.5, 1); g.add(glow);
      g.position.set(x, h + 1.2, z); scene.add(g);
      W.presents.push({ g, x, z, y: h + 1.2, taken: 0, ph: rnd() * 6 });
    }
  }

  // ---------- weather ----------
  const NR = 1600, NS = 1800, NF = 260;
  function buildWeather(scene) {
    const rg = new T.BufferGeometry(); W.rainP = new Float32Array(NR * 6); rg.setAttribute('position', new T.BufferAttribute(W.rainP, 3));
    W.rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: '#c8d4e8', transparent: true, opacity: 0.35, depthWrite: false })); W.rain.frustumCulled = false; scene.add(W.rain);
    for (let i = 0; i < NR; i++) seedRain(i, true);
    const sg = new T.BufferGeometry(); W.snowP = new Float32Array(NS * 3); W.snowV = new Float32Array(NS); sg.setAttribute('position', new T.BufferAttribute(W.snowP, 3));
    for (let i = 0; i < NS; i++) { W.snowP[i * 3] = (rnd() - 0.5) * 80; W.snowP[i * 3 + 1] = rnd() * 40; W.snowP[i * 3 + 2] = (rnd() - 0.5) * 80; W.snowV[i] = rnd(); }
    W.snow = new T.Points(sg, new T.PointsMaterial({ map: W.glowTex, size: 0.32, color: '#fff', transparent: true, depthWrite: false })); W.snow.frustumCulled = false; scene.add(W.snow);
    const pg = sg.clone(); W.petalPts = new T.Points(pg, new T.PointsMaterial({ map: W.petalTex, size: 0.32, color: '#ffc2d6', transparent: true, depthWrite: false, alphaTest: 0.1 })); W.petalPts.frustumCulled = false; scene.add(W.petalPts);
    const fg = new T.BufferGeometry(); W.flyP = new Float32Array(NF * 3); W.flyB = new Float32Array(NF * 3); for (let i = 0; i < NF; i++) { W.flyB[i * 3] = (rnd() - 0.5) * 70; W.flyB[i * 3 + 1] = 0.5 + rnd() * 4; W.flyB[i * 3 + 2] = (rnd() - 0.5) * 70; }
    fg.setAttribute('position', new T.BufferAttribute(W.flyP, 3));
    W.flies = new T.Points(fg, new T.PointsMaterial({ map: W.glowTex, size: 0.45, color: '#e4ff8a', transparent: true, blending: T.AdditiveBlending, depthWrite: false })); W.flies.frustumCulled = false; scene.add(W.flies);
    W.bolt = new T.Line(new T.BufferGeometry().setFromPoints(new Array(14).fill(0).map(() => new T.Vector3())), new T.LineBasicMaterial({ color: '#f0f4ff', transparent: true, opacity: 0 })); W.bolt.frustumCulled = false; scene.add(W.bolt);
  }
  function seedRain(i, any) { const p = W.rainP; const x = (Math.random() - 0.5) * 70, z = (Math.random() - 0.5) * 70, y = any ? Math.random() * 35 : 35; p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z; p[i * 6 + 3] = x + 0.12; p[i * 6 + 4] = y - 0.9; p[i * 6 + 5] = z; }

  // ---------- per frame ----------
  W.env = { night: 0, rain: 0, snow: 0, petals: 0, flies: 0, lightning: 0, wind: 0, region: R[0] };
  W.look = { tint: new T.Vector3(1, 1, 1), sat: 1.1, flash: 0 };
  const tmp = new T.Color(), tmpV = new T.Vector3();
  let boltT = 0, nextBolt = 3, envT = 0, lastEnvKey = '';
  W.flash = 0;
  W.update = function (dt, t, cam, focus, scene) {
    W.uTime.value = t;
    const w = W.regionWeights(focus.x, focus.z); const e = W.env;
    let best = 0; w.forEach((v, i) => { if (v > w[best]) best = i; }); e.region = R[best];
    const mix = (k) => { let s = 0; R.forEach((r, i) => s += (r[k] || 0) * w[i]); return s; };
    const mixC = (k, out) => { out.setRGB(0, 0, 0); R.forEach((r, i) => { out.r += r[k + 'C'].r * w[i]; out.g += r[k + 'C'].g * w[i]; out.b += r[k + 'C'].b * w[i]; }); return out; };
    ['night', 'rain', 'snow', 'petals', 'flies', 'lightning', 'wind', 'cloud'].forEach(k => e[k] = mix(k));
    const med = W.trialDark || 0; const U = W.skyU;
    mixC('skyTop', U.top.value); mixC('skyBot', U.bot.value);
    if (med) { U.top.value.lerp(tmp.set('#06030f'), med); U.bot.value.lerp(tmp.set('#1a0f33'), med); }
    U.night.value = Math.max(e.night, med * 0.9); U.cloud.value = Math.max(e.cloud, med); U.storm.value = Math.max(e.rain, med * 0.8);
    const el = mix('elev'); const sd = U.sunDir.value.set(0.55, el, -0.75).normalize();
    mixC('sun', U.sunC.value);
    // fog takes the horizon colour
    scene.fog.color.copy(U.bot.value).lerp(U.top.value, 0.25); scene.fog.density = mix('fog') * (1 + med * 0.5);
    // sun follows the hero for crisp shadows
    const night = U.night.value; const lightDir = night > 0.6 ? tmpV.set(-0.4, 0.55, -0.7).normalize() : sd;
    const S = W.sun; const sz = 76 / (X.Q().shadow || 1024); const fx = Math.round(focus.x / sz) * sz, fz = Math.round(focus.z / sz) * sz;
    S.position.set(fx + lightDir.x * 120, focus.y + lightDir.y * 120, fz + lightDir.z * 120); S.target.position.set(fx, focus.y, fz); S.target.updateMatrixWorld();
    mixC('sun', S.color); if (night > 0.6) S.color.set('#8ea6ff'); S.intensity = mix('sunI') * (1 - med * 0.7) + W.flash * 3;
    W.hemi.color.copy(U.top.value).lerp(tmp.set('#ffffff'), 0.3); W.hemi.groundColor.copy(U.bot.value).multiplyScalar(0.35); W.hemi.intensity = mix('hemi') + W.flash * 2;
    X.renderer.toneMappingExposure = mix('exp') * (1 - med * 0.25);
    W.look.tint.set(mix('tint0') || 1, 1, 1); { let a = 0, b = 0, c = 0; R.forEach((r, i) => { a += r.tint[0] * w[i]; b += r.tint[1] * w[i]; c += r.tint[2] * w[i]; }); W.look.tint.set(a, b, c); if (med) W.look.tint.lerp(tmpV.set(0.95, 0.85, 1.2), med); }
    W.look.sat = mix('sat'); W.look.flash = W.flash * 0.25;
    W.uWind.value = e.wind;
    W.sky.position.copy(cam.position);
    W.ranges.forEach(m => { m.material.color.copy(U.bot.value).lerp(tmp.set('#1a2230'), (1 - m.userData.mist) * (1 - night * 0.5)).lerp(U.top.value, 0.15); });
    // environment reflections from the current sky
    envT -= dt; const key = best + ':' + Math.round(w[best] * 8) + ':' + Math.round(med * 4);
    if (envT <= 0 && key !== lastEnvKey) { envT = 1.5; lastEnvKey = key; try { const rt = W.pmrem.fromScene(W.envScene, 0, 0.1, 100); if (W.envRT) W.envRT.dispose(); W.envRT = rt; scene.environment = rt.texture; } catch (er) {} }
    if (W.water.material.normalMap) { W.water.material.normalMap.offset.set(t * 0.004, t * 0.0025); }
    W.lanterns.forEach((l, i) => { const s = 2.2 + Math.sin(t * 3 + i) * 0.3; l.scale.set(s, s, 1); l.material.opacity = 0.35 + night * 0.65; });
    W.presents.forEach(p => { if (p.taken > 0) { p.taken -= dt; p.g.visible = p.taken <= 0; if (p.taken <= 0) p.taken = 0; } p.g.rotation.y = t * 0.8 + p.ph; p.g.position.y = p.y + Math.sin(t * 2 + p.ph) * 0.25; });
    if (W.grass) W.grass.update(focus.x, focus.z);
    for (const c of W.chunks) { const d = Math.max(Math.abs(c.x - cam.position.x), Math.abs(c.z - cam.position.z)) - 55; c.m.visible = d < c.far; }
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    W.rain.visible = e.rain > 0.05; W.rain.material.opacity = e.rain * 0.35;
    if (W.rain.visible) { const p = W.rainP; const fall = 46 * dt, dx = e.wind * 6 * dt; for (let i = 0; i < NR; i++) { p[i * 6 + 1] -= fall; p[i * 6 + 4] -= fall; p[i * 6] += dx; p[i * 6 + 3] += dx; if (p[i * 6 + 4] < -5) seedRain(i); } W.rain.geometry.attributes.position.needsUpdate = true; W.rain.position.set(cx, cy - 15, cz); }
    W.snow.visible = e.snow > 0.05; W.snow.material.opacity = e.snow;
    W.petalPts.visible = e.petals > 0.05; W.petalPts.material.opacity = e.petals;
    if (W.snow.visible || W.petalPts.visible) {
      const p = W.snowP; for (let i = 0; i < NS; i++) { const v = W.snowV[i]; p[i * 3 + 1] -= (1.2 + v * 1.4) * dt; p[i * 3] += (Math.sin(t + v * 9) + e.wind * 2) * dt; p[i * 3 + 2] += Math.cos(t * 0.7 + v * 7) * dt; if (p[i * 3 + 1] < 0) { p[i * 3 + 1] = 40; p[i * 3] = (Math.random() - 0.5) * 80; p[i * 3 + 2] = (Math.random() - 0.5) * 80; } }
      W.snow.geometry.attributes.position.needsUpdate = true; W.petalPts.geometry.attributes.position.needsUpdate = true;
      W.snow.position.set(cx, cy - 18, cz); W.petalPts.position.set(cx + 7, cy - 16, cz + 3);
    }
    W.flies.visible = e.flies > 0.05; W.flies.material.opacity = e.flies;
    if (W.flies.visible) { const p = W.flyP, b = W.flyB; for (let i = 0; i < NF; i++) { p[i * 3] = b[i * 3] + Math.sin(t * 0.7 + i) * 2; p[i * 3 + 1] = b[i * 3 + 1] + Math.sin(t * 1.3 + i * 3) * 0.6; p[i * 3 + 2] = b[i * 3 + 2] + Math.cos(t * 0.5 + i) * 2; } W.flies.geometry.attributes.position.needsUpdate = true; W.flies.position.set(focus.x, W.height(focus.x, focus.z), focus.z); }
    nextBolt -= dt; if ((e.lightning > 0.35 || W.forceBolts) && nextBolt < 0) { nextBolt = W.forceBolts ? 0.9 + Math.random() : 3 + Math.random() * 6; W.strike(focus.x + (Math.random() - 0.5) * 120, focus.z + (Math.random() - 0.5) * 120); }
    W.flash = Math.max(0, W.flash - dt * 3); boltT -= dt; W.bolt.material.opacity = Math.max(0, boltT * 4);
    if (PR.audio) PR.audio.setWeather(e.rain, e.wind);
  };
  W.strike = function (x, z, quiet) {
    const pts = W.bolt.geometry.attributes.position; const gy = W.height(x, z); let px = x, pz = z;
    for (let i = 0; i < 14; i++) { const y = gy + 110 - i * (110 / 13); pts.setXYZ(i, px, y, pz); px += (Math.random() - 0.5) * 7; pz += (Math.random() - 0.5) * 7; } pts.setXYZ(13, x, gy, z); pts.needsUpdate = true;
    boltT = 0.3; W.flash = 0.8; if (!quiet && PR.audio) setTimeout(() => PR.audio.sfx('thunder', 0.8), 120 + Math.random() * 400);
  };
  W.collide = function (p, r) { for (const s of W.solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m && d > 0.001) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; } } const L = HALF - 70; p.x = Math.max(-L, Math.min(L, p.x)); p.z = Math.max(-L, Math.min(L, p.z)); };
})();
