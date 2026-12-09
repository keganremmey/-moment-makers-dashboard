/* The world: terrain, five regions with their own time of day and weather, scenery, presents, sky. */
(function () {
  const PR = (window.PR = window.PR || {});
  const T = THREE;
  const W = (PR.world = {});
  const SIZE = 1100, HALF = SIZE / 2;

  // ---------- noise ----------
  function hash(x, y) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) & 0xffff) / 0xffff; }
  function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  function fbm(x, y) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < 4; i++) { s += vnoise(x * f, y * f) * a; n += a; a *= 0.5; f *= 2.03; } return s / n; }
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // ---------- regions ----------
  const R = W.regions = [
    { id: 'valley', name: 'Bamboo Valley', x: 0, z: 0, weather: 'Clear spring morning', skyTop: '#4f8fe0', skyBot: '#cfe8ff', fog: '#cfe2f0', sun: '#fff4dc', sunI: 1.15, amb: '#9fb4c8', ambI: 0.75, elev: 0.75, night: 0, rain: 0, snow: 0, petals: 0.3, flies: 0, wind: 0.2, ground: '#5f9e45', ground2: '#8bbd55', fogFar: 330 },
    { id: 'village', name: 'Willow Village', x: 300, z: 20, weather: 'Lantern night, fireflies', skyTop: '#0b1234', skyBot: '#3b2f5e', fog: '#2a2846', sun: '#9fb2ff', sunI: 0.5, amb: '#5a5a9a', ambI: 0.55, elev: 0.6, night: 1, rain: 0, snow: 0, petals: 0, flies: 1, wind: 0.05, ground: '#3e5b3a', ground2: '#56603a', fogFar: 260 },
    { id: 'frost', name: 'Frostfang Peaks', x: -20, z: -330, weather: 'Snowfall at dawn', skyTop: '#7d8fc0', skyBot: '#f4c9b8', fog: '#dfe4f0', sun: '#ffd9c2', sunI: 0.95, amb: '#b9c4e0', ambI: 0.8, elev: 0.18, night: 0.2, rain: 0, snow: 1, petals: 0, flies: 0, wind: 0.6, ground: '#e8eef6', ground2: '#c3cfdf', fogFar: 220 },
    { id: 'storm', name: 'Thunder Plains', x: -320, z: 40, weather: 'Storm, lightning', skyTop: '#232833', skyBot: '#59606e', fog: '#4a505c', sun: '#b8c4d8', sunI: 0.45, amb: '#6a7282', ambI: 0.7, elev: 0.5, night: 0.5, rain: 1, snow: 0, petals: 0, flies: 0, wind: 0.9, ground: '#4b5a3c', ground2: '#66603e', fogFar: 200, lightning: 1 },
    { id: 'shore', name: 'Blossom Shore', x: 30, z: 320, weather: 'Sunset, falling petals', skyTop: '#3a3d86', skyBot: '#ff9a62', fog: '#f2a77e', sun: '#ffb070', sunI: 1.05, amb: '#c79a9a', ambI: 0.7, elev: 0.12, night: 0.15, rain: 0, snow: 0, petals: 1, flies: 0, wind: 0.3, ground: '#7c9c4a', ground2: '#d9c48a', fogFar: 300 }
  ];
  R.forEach(r => ['skyTop', 'skyBot', 'fog', 'sun', 'amb', 'ground', 'ground2'].forEach(k => r[k + 'C'] = new T.Color(r[k])));
  W.regionWeights = function (x, z) {
    let s = 0; const w = R.map(r => { const d2 = (x - r.x) ** 2 + (z - r.z) ** 2; const v = Math.exp(-d2 / (2 * 120 * 120)) + 1e-6; s += v; return v; });
    return w.map(v => v / s);
  };
  W.height = function (x, z) {
    const w = W.regionWeights(x, z);
    let h = (fbm(x * 0.012 + 50, z * 0.012 + 50) - 0.5) * 14;
    h += (fbm(x * 0.05, z * 0.05) - 0.5) * 1.6;
    h += w[2] * (fbm(x * 0.02 + 9, z * 0.02) * 46 - 8);
    h -= w[4] * Math.max(0, (z - 330)) * 0.18;
    const r = Math.max(Math.abs(x), Math.abs(z)); if (r > 420) h += (r - 420) * 0.55 * (0.6 + fbm(x * 0.03, z * 0.03));
    // flatten village and arenas
    for (const f of W.flats) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r) { const k = Math.min(1, (f.r - d) / (f.r * 0.4)); h = h * (1 - k) + f.h * k; } }
    return h;
  };
  W.flats = [{ x: 300, z: 20, r: 70, h: 1.2 }, { x: 0, z: 0, r: 34, h: 0.6 }, { x: -320, z: 40, r: 50, h: 0.5 }, { x: -20, z: -300, r: 45, h: 6 }];

  W.glowTex = (function () { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  W.petalTex = (function () { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.ellipse(16, 16, 13, 7, 0.6, 0, Math.PI * 2); x.fill(); return new T.CanvasTexture(c); })();

  W.build = function (scene) {
    seed = 7;
    // sky
    const skyU = { top: { value: new T.Color() }, bot: { value: new T.Color() }, sunDir: { value: new T.Vector3(0, 1, 0) }, sunC: { value: new T.Color() } };
    const sky = new T.Mesh(new T.SphereGeometry(900, 24, 14), new T.ShaderMaterial({
      uniforms: skyU, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 top,bot,sunC,sunDir;varying vec3 vP;void main(){float h=clamp(vP.y*1.4+0.15,0.0,1.0);vec3 c=mix(bot,top,pow(h,0.8));float s=max(dot(vP,normalize(sunDir)),0.0);c+=sunC*(pow(s,600.0)*1.5+pow(s,12.0)*0.25);gl_FragColor=vec4(c,1.0);}'
    }));
    sky.renderOrder = -1; scene.add(sky); W.sky = sky; W.skyU = skyU;
    // stars
    { const n = 900, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, b = rnd() * 0.5 + 0.08; p[i * 3] = Math.cos(a) * Math.cos(b) * 800; p[i * 3 + 1] = Math.sin(b) * 800; p[i * 3 + 2] = Math.sin(a) * Math.cos(b) * 800; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
      W.stars = new T.Points(g, new T.PointsMaterial({ size: 2.2, sizeAttenuation: false, color: '#fff', transparent: true, opacity: 0, fog: false, depthWrite: false })); scene.add(W.stars); }
    // moon
    W.moon = new T.Sprite(new T.SpriteMaterial({ map: W.glowTex, color: '#dfe6ff', transparent: true, opacity: 0, fog: false, depthWrite: false })); W.moon.scale.set(90, 90, 1); scene.add(W.moon);
    // lights
    W.hemi = new T.HemisphereLight('#bcd', '#443', 0.6); scene.add(W.hemi);
    W.sun = new T.DirectionalLight('#fff', 1); W.sun.position.set(60, 100, 40); scene.add(W.sun);
    W.amb = new T.AmbientLight('#888', 0.3); scene.add(W.amb);
    scene.fog = new T.Fog('#cde', 40, 330);

    // terrain
    const seg = 200, g = new T.PlaneGeometry(SIZE, SIZE, seg, seg); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new T.Color(), c2 = new T.Color();
    const snowC = new T.Color('#f4f7fb'), rockC = new T.Color('#7d7a72'), sandC = new T.Color('#e4cf97'), pathC = new T.Color('#b59a6a');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = W.height(x, z); pos.setY(i, h);
      const w = W.regionWeights(x, z); c.setRGB(0, 0, 0);
      const n = fbm(x * 0.08, z * 0.08);
      R.forEach((r, k) => { c2.copy(r.groundC).lerp(r.ground2C, n); c.r += c2.r * w[k]; c.g += c2.g * w[k]; c.b += c2.b * w[k]; });
      if (h > 22) c.lerp(snowC, Math.min(1, (h - 22) / 10));
      if (h < 0.3 && w[4] > 0.3) c.lerp(sandC, Math.min(1, (0.3 - h) / 1.5 + 0.3));
      const rr = Math.max(Math.abs(x), Math.abs(z)); if (rr > 430) c.lerp(rockC, Math.min(0.7, (rr - 430) / 80));
      // roads from valley to each region
      for (let k = 1; k < R.length; k++) { const r = R[k]; const L = Math.hypot(r.x, r.z); const t = Math.max(0, Math.min(1, (x * r.x + z * r.z) / (L * L))); const d = Math.hypot(x - r.x * t, z - r.z * t); if (d < 3.2 && t > 0.08 && t < 0.85) c.lerp(pathC, 0.65 * (1 - d / 3.2)); }
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
    W.ground = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })); scene.add(W.ground);
    // water
    const wat = new T.Mesh(new T.PlaneGeometry(SIZE * 2, SIZE * 2), new T.MeshPhongMaterial({ color: '#3d7fa8', transparent: true, opacity: 0.78, shininess: 120, specular: '#fff' }));
    wat.rotation.x = -Math.PI / 2; wat.position.y = -1.2; scene.add(wat); W.water = wat;

    const place = (n, test, fn) => { let tries = 0, k = 0; while (k < n && tries < n * 30) { tries++; const x = (rnd() - 0.5) * SIZE * 0.86, z = (rnd() - 0.5) * SIZE * 0.86; const w = W.regionWeights(x, z); const h = W.height(x, z); if (h < 0.2) continue; if (W.flats.some(f => Math.hypot(x - f.x, z - f.z) < f.r * 0.8)) continue; if (test(w, h, x, z)) { fn(x, h, z, k); k++; } } return k; };
    const dummy = new T.Object3D();
    const inst = (geo, mat, n) => { const m = new T.InstancedMesh(geo, mat, n); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); m.count = 0; scene.add(m); return m; };
    // bamboo
    { const geo = new T.CylinderGeometry(0.09, 0.11, 9, 5); geo.translate(0, 4.5, 0); const leaf = new T.IcosahedronGeometry(1, 0); leaf.scale(0.9, 1.9, 0.9); leaf.translate(0.3, 8.3, 0);
      const b = inst(geo, M2('#8dbd55'), 2600), l = inst(leaf, new T.MeshPhongMaterial({ color: '#6fae3e', flatShading: true, shininess: 4 }), 2600);
      place(2600, (w) => w[0] > 0.5 && rnd() < w[0], (x, h, z, k) => { dummy.position.set(x, h - 0.2, z); dummy.rotation.set((rnd() - 0.5) * 0.12, rnd() * 6, (rnd() - 0.5) * 0.12); const s = 0.7 + rnd() * 0.6; dummy.scale.set(1, s, 1); dummy.updateMatrix(); b.setMatrixAt(k, dummy.matrix); l.setMatrixAt(k, dummy.matrix); b.count = l.count = k + 1; }); }
    // pines (frost) with snowy tips
    { const tr = new T.CylinderGeometry(0.25, 0.35, 3, 6); tr.translate(0, 1.5, 0); const cone = new T.ConeGeometry(2.4, 6.5, 7); cone.translate(0, 5.5, 0); const snow = new T.ConeGeometry(1.3, 2.6, 7); snow.translate(0, 7.8, 0);
      const a = inst(tr, M2('#5a3d2a'), 900), b = inst(cone, M2('#2c5a45'), 900), s = inst(snow, M2('#f4f8ff'), 900);
      place(900, (w, h) => (w[2] > 0.4 && rnd() < w[2]) || (w[3] > 0.6 && rnd() < 0.08), (x, h, z, k) => { dummy.position.set(x, h - 0.2, z); dummy.rotation.set(0, rnd() * 6, 0); const sc = 0.7 + rnd() * 0.8; dummy.scale.set(sc, sc, sc); dummy.updateMatrix(); [a, b, s].forEach(m => { m.setMatrixAt(k, dummy.matrix); m.count = k + 1; }); }); }
    // blossom & willow trees
    { const tr = new T.CylinderGeometry(0.3, 0.5, 4, 6); tr.translate(0, 2, 0); const cr = new T.IcosahedronGeometry(2.6, 1); cr.translate(0, 5.2, 0);
      const a = inst(tr, M2('#4a3428'), 700), b = inst(cr, new T.MeshPhongMaterial({ color: '#fff', flatShading: true, shininess: 4 }), 700);
      const pink = new T.Color('#ffb6cf'), wil = new T.Color('#86b86a'), green = new T.Color('#5d9a4c'), deep = new T.Color('#2f4d3a');
      place(700, (w) => (w[4] > 0.35 && rnd() < 0.8) || (w[0] > 0.3 && rnd() < 0.12) || (w[1] > 0.3 && rnd() < 0.5) || (w[3] > 0.4 && rnd() < 0.15), (x, h, z, k) => {
        const w = W.regionWeights(x, z); dummy.position.set(x, h - 0.2, z); dummy.rotation.set(0, rnd() * 6, 0); const s = 0.7 + rnd() * 0.7; dummy.scale.set(s, s * (0.9 + rnd() * 0.3), s); dummy.updateMatrix();
        a.setMatrixAt(k, dummy.matrix); b.setMatrixAt(k, dummy.matrix); b.setColorAt(k, (w[4] > 0.35 || (w[0] > 0.3 && rnd() < 0.5)) ? pink.clone().offsetHSL(0, 0, (rnd() - 0.5) * 0.1) : w[1] > 0.3 ? wil : w[3] > 0.4 ? deep : green); a.count = b.count = k + 1; });
      if (b.instanceColor) b.instanceColor.needsUpdate = true; }
    // rocks
    { const r = inst(new T.DodecahedronGeometry(1, 0), new T.MeshPhongMaterial({ color: '#8b8a84', flatShading: true, shininess: 4 }), 900);
      place(900, () => true, (x, h, z, k) => { dummy.position.set(x, h, z); dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); const s = 0.3 + rnd() * rnd() * 3; dummy.scale.set(s, s * 0.7, s); dummy.updateMatrix(); r.setMatrixAt(k, dummy.matrix); r.count = k + 1; }); }
    // grass tufts and flowers
    { const gg = new T.ConeGeometry(0.12, 0.7, 3); gg.translate(0, 0.3, 0); const gm = inst(gg, new T.MeshLambertMaterial({ color: '#fff' }), 7000); const cc = new T.Color();
      place(7000, (w) => w[2] < 0.5, (x, h, z, k) => { dummy.position.set(x, h, z); dummy.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5); const s = 0.6 + rnd(); dummy.scale.set(s, s, s); dummy.updateMatrix(); gm.setMatrixAt(k, dummy.matrix);
        const w = W.regionWeights(x, z); const fl = rnd() < 0.08; cc.set(fl ? ['#ffd34d', '#ff7aa8', '#ffffff', '#b38cff'][Math.floor(rnd() * 4)] : '#6fae4a').lerp(R[w.indexOf(Math.max(...w))].ground2C, fl ? 0 : 0.35); gm.setColorAt(k, cc); gm.count = k + 1; });
      if (gm.instanceColor) gm.instanceColor.needsUpdate = true; }

    W.lanterns = [];
    buildVillage(scene); buildLandmarks(scene); buildPresents(scene); buildWeather(scene);
  };
  function M2(c) { return new T.MeshLambertMaterial({ color: c }); }

  function roofGeo(w, d) { const g = new T.ConeGeometry(1, 1, 4, 1, true); g.rotateY(Math.PI / 4); g.scale(w * 0.85, 1, d * 0.85); return g; }
  function house(x, z, rot, w, d, hgt, wall, roof) {
    const g = new T.Group(); const h = W.height(x, z);
    const body = new T.Mesh(new T.BoxGeometry(w, hgt, d), M2(wall)); body.position.y = hgt / 2; g.add(body);
    const posts = M2('#6a2a22'); [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => { const p = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, hgt, 6), posts); p.position.set(a * w / 2, hgt / 2, b * d / 2); g.add(p); });
    const r1 = new T.Mesh(roofGeo(w + 1.6, d + 1.6), M2(roof)); r1.scale.y = 1.6; r1.position.y = hgt + 0.8; g.add(r1);
    const eave = new T.Mesh(new T.BoxGeometry(w + 2.2, 0.18, d + 2.2), M2(roof)); eave.position.y = hgt + 0.05; g.add(eave);
    const door = new T.Mesh(new T.PlaneGeometry(1.2, 2), M2('#3b1e14')); door.position.set(0, 1, d / 2 + 0.01); g.add(door);
    const win = new T.MeshBasicMaterial({ color: '#ffc56b' }); [-1, 1].forEach(s => { const wn = new T.Mesh(new T.PlaneGeometry(0.8, 0.8), win); wn.position.set(s * w * 0.3, hgt * 0.6, d / 2 + 0.01); g.add(wn); });
    g.position.set(x, h, z); g.rotation.y = rot; W.scene.add(g); W.solids.push({ x, z, r: Math.max(w, d) * 0.62 });
    return g;
  }
  function lantern(x, y, z, color) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: W.glowTex, color: color || '#ffb347', transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.scale.set(3, 3, 1); s.position.set(x, y, z); W.scene.add(s);
    const b = new T.Mesh(new T.SphereGeometry(0.3, 8, 6), new T.MeshBasicMaterial({ color: color || '#ff5533' })); b.scale.y = 1.3; b.position.set(x, y, z); W.scene.add(b); W.lanterns.push(s);
  }
  function buildVillage(scene) {
    W.scene = scene; W.solids = W.solids || [];
    const V = R[1]; const walls = ['#e8dcc4', '#d9c9a8', '#efe6d2']; const roofs = ['#3c4a5a', '#5a2a26', '#2e3b34'];
    let k = 0;
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.2, r = 34 + (i % 2) * 14; const x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r;
      house(x, z, -a - Math.PI / 2, 7 + (i % 3), 5.5, 3.6, walls[i % 3], roofs[k++ % 3]); }
    // market stalls in the square
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, x = V.x + Math.cos(a) * 16, z = V.z + Math.sin(a) * 16, h = W.height(x, z);
      const g = new T.Group(); const tbl = new T.Mesh(new T.BoxGeometry(3, 1, 1.6), M2('#7a4a2a')); tbl.position.y = 0.5; g.add(tbl);
      const awn = new T.Mesh(new T.BoxGeometry(3.4, 0.1, 2.2), M2(['#c0392b', '#e1b12c', '#2e86de'][i % 3])); awn.position.y = 2.4; awn.rotation.x = 0.15; g.add(awn);
      [[-1.5, -0.8], [1.5, -0.8]].forEach(([a2, b2]) => { const p = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 2.4), M2('#3b2a1a')); p.position.set(a2, 1.2, b2); g.add(p); });
      for (let j = 0; j < 5; j++) { const f = new T.Mesh(new T.SphereGeometry(0.18, 6, 5), M2(['#ff8a3d', '#ffd34d', '#9bd35a', '#e84b5a'][j % 4])); f.position.set(-1 + j * 0.5, 1.15, 0); g.add(f); }
      g.position.set(x, h, z); g.rotation.y = -a + Math.PI / 2; scene.add(g); }
    // lantern strings
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, r = 24 + (i % 3) * 6; const x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r; lantern(x, W.height(x, z) + 4.2, z, i % 4 ? '#ff6b3d' : '#ffcf5c'); }
    // well in center
    const well = new T.Mesh(new T.CylinderGeometry(1.6, 1.8, 1.1, 14), M2('#8d8577')); well.position.set(V.x, W.height(V.x, V.z) + 0.55, V.z); scene.add(well); W.solids.push({ x: V.x, z: V.z, r: 2 });
  }
  function gate(x, z, rot, color) {
    const g = new T.Group(); const red = M2(color || '#b0302a'); const h = W.height(x, z);
    [-3, 3].forEach(s => { const p = new T.Mesh(new T.CylinderGeometry(0.35, 0.4, 7, 8), red); p.position.set(s, 3.5, 0); g.add(p); });
    const b1 = new T.Mesh(new T.BoxGeometry(8.5, 0.5, 0.7), red); b1.position.y = 6; g.add(b1);
    const r = new T.Mesh(new T.BoxGeometry(10, 0.4, 1.6), M2('#2e3b34')); r.position.y = 7.2; g.add(r);
    const r2 = new T.Mesh(roofGeo(10, 1.6), M2('#2e3b34')); r2.scale.y = 0.9; r2.position.y = 7.6; g.add(r2);
    const plaque = new T.Mesh(new T.BoxGeometry(1.8, 0.9, 0.2), M2('#f5cc63')); plaque.position.set(0, 6.6, 0.4); g.add(plaque);
    g.position.set(x, h, z); g.rotation.y = rot; W.scene.add(g);
  }
  function pagoda(x, z, levels, color) {
    const g = new T.Group(); const h = W.height(x, z); let y = 0, w = 8;
    for (let i = 0; i < levels; i++) { const b = new T.Mesh(new T.BoxGeometry(w, 3, w), M2(i % 2 ? '#e8dcc4' : '#b0302a')); b.position.y = y + 1.5; g.add(b);
      const r = new T.Mesh(roofGeo(w + 3, w + 3), M2(color || '#2e3b34')); r.scale.y = 1.4; r.position.y = y + 3.6; g.add(r); y += 3.6; w *= 0.8; }
    const sp = new T.Mesh(new T.ConeGeometry(0.4, 4, 6), M2('#f5cc63')); sp.position.y = y + 2; g.add(sp);
    g.position.set(x, h, z); W.scene.add(g); W.solids.push({ x, z, r: 6 });
  }
  function buildLandmarks(scene) {
    pagoda(-30, -40, 5); gate(0, 34, 0); gate(250, 20, Math.PI / 2); gate(-20, -260, 0, '#7a2a7a'); gate(-280, 40, Math.PI / 2, '#3a3a3a');
    pagoda(-40, -360, 7, '#4a5a7a'); pagoda(80, 300, 3);
    // stone circle in thunder plains
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const x = -320 + Math.cos(a) * 30, z = 40 + Math.sin(a) * 30; const s = new T.Mesh(new T.BoxGeometry(2, 7, 1.4), new T.MeshPhongMaterial({ color: '#6b6e75', flatShading: true, shininess: 4 })); s.position.set(x, W.height(x, z) + 3, z); s.rotation.y = -a; scene.add(s); }
    // meditation shrine in valley center
    const plat = new T.Mesh(new T.CylinderGeometry(6, 6.6, 0.6, 24), M2('#d8d2c2')); plat.position.set(0, W.height(0, 0) + 0.3, 0); scene.add(plat);
    const lotus = new T.Mesh(new T.TorusGeometry(2.2, 0.15, 6, 30), new T.MeshBasicMaterial({ color: '#f5cc63' })); lotus.rotation.x = Math.PI / 2; lotus.position.set(0, W.height(0, 0) + 0.65, 0); scene.add(lotus);
  }

  // ---------- presents ----------
  W.presents = [];
  function buildPresents(scene) {
    const cols = ['#e5483a', '#2e86de', '#9b59b6', '#27ae60', '#f39c12', '#e84393'];
    for (let i = 0; i < 70; i++) {
      let x, z, h, tries = 0; do { x = (rnd() - 0.5) * 820; z = (rnd() - 0.5) * 820; h = W.height(x, z); tries++; } while ((h < 0.3 || h > 30) && tries < 40);
      if (i < 3) { x = -14 + i * 14; z = 22 + (i % 2) * 6; h = W.height(x, z); }
      const g = new T.Group(); const c = cols[i % cols.length];
      const box = new T.Mesh(new T.BoxGeometry(1, 0.8, 1), new T.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.25 })); g.add(box);
      const rib = new T.MeshLambertMaterial({ color: '#ffe08a', emissive: '#ffcc33', emissiveIntensity: 0.4 });
      g.add(new T.Mesh(new T.BoxGeometry(1.04, 0.84, 0.18), rib)); g.add(new T.Mesh(new T.BoxGeometry(0.18, 0.84, 1.04), rib));
      const lid = new T.Mesh(new T.BoxGeometry(1.12, 0.2, 1.12), new T.MeshLambertMaterial({ color: c })); lid.position.y = 0.45; g.add(lid);
      [-1, 1].forEach(s => { const bw = new T.Mesh(new T.TorusGeometry(0.17, 0.06, 6, 10), rib); bw.position.set(s * 0.16, 0.66, 0); bw.rotation.y = Math.PI / 2; g.add(bw); });
      const glow = new T.Sprite(new T.SpriteMaterial({ map: W.glowTex, color: '#ffe8a0', transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false })); glow.scale.set(4, 4, 1); g.add(glow);
      g.position.set(x, h + 1.2, z); scene.add(g);
      W.presents.push({ g, x, z, y: h + 1.2, taken: 0, ph: rnd() * 6 });
    }
  }

  // ---------- weather particles ----------
  const NR = 1400, NS = 1600, NF = 260;
  function buildWeather(scene) {
    const rg = new T.BufferGeometry(); W.rainP = new Float32Array(NR * 6); rg.setAttribute('position', new T.BufferAttribute(W.rainP, 3));
    W.rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: '#aebdd6', transparent: true, opacity: 0.5 })); W.rain.frustumCulled = false; scene.add(W.rain);
    for (let i = 0; i < NR; i++) seedRain(i, true);
    const sg = new T.BufferGeometry(); W.snowP = new Float32Array(NS * 3); W.snowV = new Float32Array(NS); sg.setAttribute('position', new T.BufferAttribute(W.snowP, 3));
    for (let i = 0; i < NS; i++) { W.snowP[i * 3] = (rnd() - 0.5) * 80; W.snowP[i * 3 + 1] = rnd() * 40; W.snowP[i * 3 + 2] = (rnd() - 0.5) * 80; W.snowV[i] = rnd(); }
    W.snow = new T.Points(sg, new T.PointsMaterial({ map: W.glowTex, size: 0.45, color: '#fff', transparent: true, depthWrite: false })); W.snow.frustumCulled = false; scene.add(W.snow);
    const pg = sg.clone(); W.petalPts = new T.Points(pg, new T.PointsMaterial({ map: W.petalTex, size: 0.5, color: '#ffb7d0', transparent: true, depthWrite: false, alphaTest: 0.1 })); W.petalPts.frustumCulled = false; scene.add(W.petalPts);
    const fg = new T.BufferGeometry(); W.flyP = new Float32Array(NF * 3); W.flyB = new Float32Array(NF * 3); for (let i = 0; i < NF; i++) { W.flyB[i * 3] = (rnd() - 0.5) * 70; W.flyB[i * 3 + 1] = 0.5 + rnd() * 4; W.flyB[i * 3 + 2] = (rnd() - 0.5) * 70; }
    fg.setAttribute('position', new T.BufferAttribute(W.flyP, 3));
    W.flies = new T.Points(fg, new T.PointsMaterial({ map: W.glowTex, size: 0.6, color: '#d8ff7a', transparent: true, blending: T.AdditiveBlending, depthWrite: false })); W.flies.frustumCulled = false; scene.add(W.flies);
    W.bolt = new T.Line(new T.BufferGeometry().setFromPoints(new Array(12).fill(0).map(() => new T.Vector3())), new T.LineBasicMaterial({ color: '#e8f0ff', transparent: true, opacity: 0 })); W.bolt.frustumCulled = false; scene.add(W.bolt);
  }
  function seedRain(i, any) { const p = W.rainP; const x = (Math.random() - 0.5) * 70, z = (Math.random() - 0.5) * 70, y = any ? Math.random() * 35 : 35; p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z; p[i * 6 + 3] = x + 0.15; p[i * 6 + 4] = y - 1.1; p[i * 6 + 5] = z; }

  W.env = { night: 0, rain: 0, snow: 0, petals: 0, flies: 0, lightning: 0, wind: 0, region: R[0] };
  const tmp = new T.Color(), tmp2 = new T.Color(), tmp3 = new T.Color();
  let boltT = 0, nextBolt = 3;
  W.flash = 0;
  W.update = function (dt, t, cam, focus, scene) {
    const w = W.regionWeights(focus.x, focus.z); const e = W.env;
    let best = 0; w.forEach((v, i) => { if (v > w[best]) best = i; }); e.region = R[best];
    const mix = (k) => { let s = 0; R.forEach((r, i) => s += (r[k] || 0) * w[i]); return s; };
    const mixC = (k, out) => { out.setRGB(0, 0, 0); R.forEach((r, i) => { out.r += r[k + 'C'].r * w[i]; out.g += r[k + 'C'].g * w[i]; out.b += r[k + 'C'].b * w[i]; }); return out; };
    ['night', 'rain', 'snow', 'petals', 'flies', 'lightning', 'wind'].forEach(k => e[k] = mix(k));
    const med = W.trialDark || 0;
    mixC('skyTop', W.skyU.top.value); mixC('skyBot', W.skyU.bot.value);
    if (med) { W.skyU.top.value.lerp(tmp.set('#120a2a'), med); W.skyU.bot.value.lerp(tmp.set('#3a2060'), med); }
    mixC('fog', scene.fog.color); if (med) scene.fog.color.lerp(tmp.set('#2a1a4a'), med);
    scene.fog.far = mix('fogFar') * (1 - med * 0.4); scene.fog.near = 30;
    const el = mix('elev'); const sd = W.skyU.sunDir.value.set(Math.cos(t * 0.01) * 0.6, el, -0.7).normalize();
    W.sun.position.copy(sd).multiplyScalar(100).add(focus); W.sun.target.position.copy(focus); W.sun.target.updateMatrixWorld();
    mixC('sun', W.sun.color); W.sun.intensity = mix('sunI') * (1 + W.flash * 2);
    mixC('sun', W.skyU.sunC.value).multiplyScalar(1 - e.night * 0.9);
    mixC('amb', W.amb.color); W.amb.intensity = mix('ambI') * 0.5 + W.flash; W.hemi.color.copy(W.skyU.top.value).lerp(tmp2.set('#ffffff'), 0.4); W.hemi.groundColor.set('#4a3f30'); W.hemi.intensity = 0.55 + W.flash;
    W.sky.position.copy(cam.position); W.stars.position.copy(cam.position); W.stars.material.opacity = Math.max(e.night, med) * 0.9;
    W.moon.position.set(cam.position.x - 300, cam.position.y + 380, cam.position.z - 500); W.moon.material.opacity = e.night * 0.9;
    W.water.material.color.copy(scene.fog.color).lerp(tmp3.set('#1f5f8a'), 0.6);
    W.lanterns.forEach((l, i) => { const s = 2.6 + Math.sin(t * 3 + i) * 0.4; l.scale.set(s, s, 1); l.material.opacity = 0.5 + e.night * 0.5; });
    // presents
    W.presents.forEach(p => { if (p.taken > 0) { p.taken -= dt; p.g.visible = p.taken <= 0 ? true : false; if (p.taken <= 0) p.taken = 0; } p.g.rotation.y = t * 0.8 + p.ph; p.g.position.y = p.y + Math.sin(t * 2 + p.ph) * 0.25; });
    // rain
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    W.rain.visible = e.rain > 0.05; W.rain.material.opacity = e.rain * 0.55;
    if (W.rain.visible) { const p = W.rainP; for (let i = 0; i < NR; i++) { p[i * 6 + 1] -= 42 * dt; p[i * 6 + 4] -= 42 * dt; if (p[i * 6 + 4] < -5) seedRain(i); } W.rain.geometry.attributes.position.needsUpdate = true; W.rain.position.set(cx, cy - 15, cz); }
    W.snow.visible = e.snow > 0.05; W.snow.material.opacity = e.snow;
    W.petalPts.visible = e.petals > 0.05; W.petalPts.material.opacity = e.petals;
    if (W.snow.visible || W.petalPts.visible) {
      const p = W.snowP; for (let i = 0; i < NS; i++) { const v = W.snowV[i]; p[i * 3 + 1] -= (1.5 + v * 1.5) * dt; p[i * 3] += Math.sin(t + v * 9) * dt * (1 + e.wind * 3); p[i * 3 + 2] += Math.cos(t * 0.7 + v * 7) * dt; if (p[i * 3 + 1] < 0) { p[i * 3 + 1] = 40; p[i * 3] = (Math.random() - 0.5) * 80; p[i * 3 + 2] = (Math.random() - 0.5) * 80; } }
      W.snow.geometry.attributes.position.needsUpdate = true; W.petalPts.geometry.attributes.position.needsUpdate = true;
      W.snow.position.set(cx, cy - 18, cz); W.petalPts.position.set(cx + 7, cy - 16, cz + 3);
    }
    W.flies.visible = e.flies > 0.05; W.flies.material.opacity = e.flies;
    if (W.flies.visible) { const p = W.flyP, b = W.flyB; for (let i = 0; i < NF; i++) { p[i * 3] = b[i * 3] + Math.sin(t * 0.7 + i) * 2; p[i * 3 + 1] = b[i * 3 + 1] + Math.sin(t * 1.3 + i * 3) * 0.6; p[i * 3 + 2] = b[i * 3 + 2] + Math.cos(t * 0.5 + i) * 2; } W.flies.geometry.attributes.position.needsUpdate = true; W.flies.position.set(focus.x, W.height(focus.x, focus.z), focus.z); }
    // lightning
    nextBolt -= dt; if ((e.lightning > 0.35 || W.forceBolts) && nextBolt < 0) { nextBolt = W.forceBolts ? 0.9 + Math.random() : 3 + Math.random() * 6; W.strike(focus.x + (Math.random() - 0.5) * 120, focus.z + (Math.random() - 0.5) * 120); }
    W.flash = Math.max(0, W.flash - dt * 3); boltT -= dt; W.bolt.material.opacity = Math.max(0, boltT * 4);
    if (PR.audio) PR.audio.setWeather(e.rain, e.wind);
  };
  W.strike = function (x, z, quiet) {
    const pts = W.bolt.geometry.attributes.position; const gy = W.height(x, z); let px = x, pz = z;
    for (let i = 0; i < 12; i++) { const y = gy + 90 - i * (90 / 11); pts.setXYZ(i, px, y, pz); px += (Math.random() - 0.5) * 6; pz += (Math.random() - 0.5) * 6; } pts.setXYZ(11, x, gy, z); pts.needsUpdate = true;
    boltT = 0.3; W.flash = 0.8; if (!quiet && PR.audio) setTimeout(() => PR.audio.sfx('thunder', 0.8), 120 + Math.random() * 400);
  };
  W.collide = function (p, r) { for (const s of W.solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m && d > 0.001) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; } } const L = HALF - 70; p.x = Math.max(-L, Math.min(L, p.x)); p.z = Math.max(-L, Math.min(L, p.z)); };
})();
