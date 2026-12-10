/* Hordes, bosses, light bursts and every attack effect. */
(function () {
  const PR = (window.PR = window.PR || {});
  const T = THREE;
  const C = (PR.combat = { enemies: [], active: 0, bosses: [] });
  const MAX = 420;
  const TYPES = {
    soldier: { hp: 30, spd: 3.4, dmg: 5, body: '#a8281f', plate: '#9c9486', helm: '#2b2b33', light: 2, s: 1 },
    thug: { hp: 34, spd: 3.6, dmg: 4, body: '#6e4f34', plate: '#8a7354', helm: '#3a2c20', light: 2, s: 1 },
    demon: { hp: 48, spd: 4.0, dmg: 7, body: '#5a3a8a', plate: '#9a6ce0', helm: '#c58bff', light: 3, s: 1.05 },
    frost: { hp: 55, spd: 3.2, dmg: 7, body: '#3f6f9a', plate: '#d6ecff', helm: '#e8f4ff', light: 3, s: 1.05 },
    officer: { hp: 160, spd: 3.0, dmg: 10, body: '#2f56b0', plate: '#e0b85a', helm: '#f5cc63', light: 8, s: 1.35 }
  };
  C.TYPES = TYPES;
  let scene, parts = {}, dummy = new T.Object3D(), col = new T.Color();
  let rng = Math.random;
  const lin = (h) => new T.Color(h).convertSRGBToLinear();
  function mergeG(list) { const parts_ = list.map(g => g.index ? g.toNonIndexed() : g); const out = new T.BufferGeometry(); ['position', 'normal', 'uv'].forEach(k => { let n = 0; parts_.forEach(p => n += p.attributes[k].array.length); const arr = new Float32Array(n); let o = 0; parts_.forEach(p => { arr.set(p.attributes[k].array, o); o += p.attributes[k].array.length; }); out.setAttribute(k, new T.BufferAttribute(arr, parts_[0].attributes[k].itemSize)); }); return out; }
  C.seedRng = function (s) { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); let x = h >>> 0 || 1; rng = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; };

  // lamellar armour: rows of small overlapping plates
  function lamellarTex() {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const x = cv.getContext('2d');
    x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, 128, 128);
    for (let r = 0; r < 8; r++) { const y = r * 16; x.fillStyle = '#3a3a3a'; x.fillRect(0, y + 13, 128, 3); for (let c = 0; c < 16; c++) { const xx = c * 8 + (r % 2) * 4; const g = x.createLinearGradient(xx, 0, xx + 8, 0); g.addColorStop(0, '#cfcfcf'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#8a8a8a'); x.fillStyle = g; x.fillRect(xx + 0.5, y, 7, 13); x.fillStyle = '#505050'; x.fillRect(xx + 3, y + 3, 2, 2); } }
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  C.init = function (sc) {
    scene = sc;
    const lam = lamellarTex(); const fab = PR.gfx && PR.gfx.tex.fabric_n;
    const S = (o) => new T.MeshStandardMaterial(Object.assign({ color: '#fff', roughness: 0.75, metalness: 0 }, o || {}));
    const shadows = PR.gfx && PR.gfx.Q().enemyShadow;
    const mk = (geo, mat, cast) => { const m = new T.InstancedMesh(geo, mat, MAX); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.castShadow = !!(cast && shadows); m.receiveShadow = true; scene.add(m); return m; };
    const lathe = (pts, seg) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg || 14);
    // torso cuirass with shoulder flare
    const torso = lathe([[0.19, 0.95], [0.215, 1.05], [0.25, 1.22], [0.27, 1.36], [0.2, 1.46], [0.08, 1.5]], 16); { const uv = torso.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 3); }
    const skirt = lathe([[0.33, 0.5], [0.26, 0.78], [0.2, 0.99]], 16); { const uv = skirt.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 2.5); }
    const belt = new T.TorusGeometry(0.205, 0.035, 6, 20); belt.rotateX(Math.PI / 2); belt.translate(0, 0.98, 0);
    const head = new T.SphereGeometry(0.115, 12, 10); head.scale(0.92, 1.05, 1); head.translate(0, 1.6, 0.01);
    const helm = new T.SphereGeometry(0.145, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55); helm.translate(0, 1.63, 0);
    const brim = new T.CylinderGeometry(0.2, 0.22, 0.03, 16); brim.translate(0, 1.61, 0); const neckG = new T.CylinderGeometry(0.15, 0.17, 0.12, 14, 1, true); neckG.translate(0, 1.53, -0.02);
    const spike = new T.ConeGeometry(0.025, 0.16, 6); spike.translate(0, 1.82, 0);
    const helmG = mergeG([helm, brim, neckG, spike]);
    const plume = new T.ConeGeometry(0.07, 0.34, 8); plume.rotateX(Math.PI - 0.7); plume.translate(0, 1.74, -0.14);
    const eyes = new T.BoxGeometry(0.15, 0.025, 0.03); eyes.translate(0, 1.61, 0.105);
    // limbs built hanging from a pivot at the origin
    const armG = mergeG([(() => { const g = new T.CylinderGeometry(0.06, 0.055, 0.3, 8); g.translate(0, -0.15, 0); return g; })(), (() => { const g = new T.CylinderGeometry(0.06, 0.05, 0.28, 8); g.translate(0, -0.44, 0.0); return g; })(), (() => { const g = new T.SphereGeometry(0.055, 8, 6); g.translate(0, -0.6, 0.02); return g; })()]);
    const pauld = new T.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5); pauld.scale(1.1, 0.75, 1.05); pauld.translate(0, 0.02, 0);
    const legG = mergeG([(() => { const g = new T.CylinderGeometry(0.085, 0.065, 0.45, 8); g.translate(0, -0.22, 0); return g; })(), (() => { const g = new T.CylinderGeometry(0.065, 0.055, 0.4, 8); g.translate(0, -0.65, 0); return g; })()]);
    const boot = new T.BoxGeometry(0.12, 0.12, 0.26); boot.translate(0, -0.86, 0.05);
    const shaft = new T.CylinderGeometry(0.022, 0.022, 2.5, 6); shaft.rotateX(Math.PI / 2 - 0.25); shaft.translate(0, -0.6, 0.35);
    const tip = new T.ConeGeometry(0.05, 0.32, 4); tip.scale(1, 1, 0.35); tip.rotateX(Math.PI / 2 - 0.25); tip.translate(0, -0.6 + Math.sin(0.25) * 1.38, 0.35 + Math.cos(0.25) * 1.38);
    const tassel = new T.ConeGeometry(0.05, 0.14, 6); tassel.rotateX(Math.PI / 2 - 0.25); tassel.translate(0, -0.6 + Math.sin(0.25) * 1.15, 0.35 + Math.cos(0.25) * 1.15);
    const cape = new T.PlaneGeometry(0.38, 0.8, 1, 4); cape.translate(0, -0.4, 0);
    const blob = new T.CircleGeometry(0.55, 16); blob.rotateX(-Math.PI / 2); blob.translate(0, 0.05, 0);
    parts.torso = mk(torso, S({ map: lam, metalness: 0.55, roughness: 0.45 }), 1); parts.skirt = mk(skirt, S({ map: lam, metalness: 0.45, roughness: 0.5, side: T.DoubleSide }), 1);
    parts.belt = mk(belt, S({ color: '#3a2a1c', roughness: 0.6 })); parts.head = mk(head, S({ color: lin('#c99a74'), roughness: 0.6 }));
    parts.helm = mk(helmG, S({ metalness: 0.75, roughness: 0.3 }), 1); parts.plume = mk(plume, S({ roughness: 0.9 }));
    parts.eyes = mk(eyes, new T.MeshBasicMaterial({ color: '#fff' }));
    parts.armL = mk(armG, S({ roughness: 0.85, normalMap: fab || null }), 1); parts.armR = mk(armG, S({ roughness: 0.85, normalMap: fab || null }), 1);
    parts.padL = mk(pauld, S({ map: lam, metalness: 0.55, roughness: 0.45 })); parts.padR = mk(pauld, S({ map: lam, metalness: 0.55, roughness: 0.45 }));
    parts.legL = mk(legG, S({ roughness: 0.9, normalMap: fab || null }), 1); parts.legR = mk(legG, S({ roughness: 0.9, normalMap: fab || null }), 1);
    parts.bootL = mk(boot, S({ color: lin('#2a1e16'), roughness: 0.6 })); parts.bootR = mk(boot, S({ color: lin('#2a1e16'), roughness: 0.6 }));
    parts.shaft = mk(shaft, S({ color: lin('#5a3a22'), roughness: 0.7 }), 1); parts.tip = mk(tip, S({ color: lin('#e0e6ee'), metalness: 1, roughness: 0.2 })); parts.tassel = mk(tassel, S({ color: lin('#c8281e'), roughness: 0.9 }));
    parts.cape = mk(cape, S({ side: T.DoubleSide, roughness: 0.9, normalMap: fab || null }));
    parts.blob = mk(blob, new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.32, depthWrite: false })); parts.blob.receiveShadow = false;
    parts.blob.visible = !shadows;
    for (let i = 0; i < MAX; i++) C.enemies.push({ on: false, i });
    // particles
    const N = 5000; C.pN = N; C.pPos = new Float32Array(N * 3); C.pCol = new Float32Array(N * 3); C.pVel = new Float32Array(N * 3); C.pLife = new Float32Array(N); C.pMode = new Uint8Array(N); C.pBase = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) C.pPos[i * 3 + 1] = -999;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(C.pPos, 3)); g.setAttribute('color', new T.BufferAttribute(C.pCol, 3));
    C.pts = new T.Points(g, new T.PointsMaterial({ size: 0.55, map: PR.world.glowTex, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); C.pts.frustumCulled = false; scene.add(C.pts);
    // fx pools
    C.fx = [];
    C.reticle = new T.Mesh(new T.RingGeometry(0.7, 0.9, 32), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false })); C.reticle.rotation.x = -Math.PI / 2; scene.add(C.reticle);
  };

  // ---------- spawn ----------
  C.spawn = function (type, x, z, opt) {
    opt = opt || {}; const e = C.enemies.find(q => !q.on); if (!e) return null; const tp = TYPES[type] || TYPES.soldier;
    const lv = opt.level || 1;
    Object.assign(e, { on: true, type, tp, x, z, y: PR.world.height(x, z), vx: 0, vz: 0, vy: 0, yaw: opt.yaw != null ? opt.yaw : rng() * 6.28, hp: tp.hp * lv, max: tp.hp * lv, dmg: tp.dmg * Math.sqrt(lv), spd: tp.spd * (0.85 + rng() * 0.35), st: opt.guard ? 'guard' : 'chase', tm: rng() * 2, s: tp.s * (0.95 + rng() * 0.1), id: opt.id || ('e' + Math.random().toString(36).slice(2, 8)), tag: opt.tag || '', dying: 0, spin: 0, flash: 0, aggro: opt.aggro || 22, light: tp.light, hit: 0, targetV: opt.targetVillagers || 0 });
    return e;
  };
  C.spawnGroup = function (cx, cz, n, type, opt) {
    opt = opt || {}; const out = []; const r = opt.radius || Math.sqrt(n) * 1.6;
    for (let k = 0; k < n; k++) { const a = rng() * 6.28, d = Math.sqrt(rng()) * r; const t = typeof type === 'function' ? type(k) : type;
      const e = C.spawn(t, cx + Math.cos(a) * d, cz + Math.sin(a) * d, Object.assign({}, opt, { id: (opt.idp || 'g') + '-' + k, yaw: opt.face != null ? opt.face + (rng() - 0.5) * 0.6 : undefined })); if (e) out.push(e); }
    return out;
  };
  C.clear = function (tag) { C.enemies.forEach(e => { if (e.on && (!tag || e.tag === tag)) e.on = false; }); };
  C.count = function (tag) { let n = 0; C.enemies.forEach(e => { if (e.on && !e.dying && (!tag || e.tag === tag)) n++; }); C.bosses.forEach(b => { if (b.hp > 0 && (!tag || b.tag === tag)) n++; }); return n; };

  // ---------- particles ----------
  let pHead = 0;
  C.burst = function (x, y, z, color, n, speed, homing) {
    const c = col.set(color || '#ffe9a8');
    for (let k = 0; k < n; k++) {
      const i = pHead; pHead = (pHead + 1) % C.pN;
      C.pPos[i * 3] = x; C.pPos[i * 3 + 1] = y; C.pPos[i * 3 + 2] = z;
      const a = Math.random() * 6.28, b = Math.random() * 2 - 0.3, s = (speed || 6) * (0.4 + Math.random());
      C.pVel[i * 3] = Math.cos(a) * s; C.pVel[i * 3 + 1] = b * s * 0.8 + 2; C.pVel[i * 3 + 2] = Math.sin(a) * s;
      C.pLife[i] = homing ? 2.2 : 0.6 + Math.random() * 0.6; C.pMode[i] = homing ? 1 : 0;
      const w = 0.6 + Math.random() * 0.4; C.pBase[i * 3] = c.r * w + 0.2; C.pBase[i * 3 + 1] = c.g * w + 0.2; C.pBase[i * 3 + 2] = c.b * w + 0.2;
    }
  };
  C.ring3 = function (x, y, z, color, rad, n) { // spiral dragon particles
    for (let k = 0; k < n; k++) { const i = pHead; pHead = (pHead + 1) % C.pN; const a = k / n * 6.28 * 3, r = rad * (k / n);
      C.pPos[i * 3] = x + Math.cos(a) * r; C.pPos[i * 3 + 1] = y + k / n * 12; C.pPos[i * 3 + 2] = z + Math.sin(a) * r;
      C.pVel[i * 3] = Math.cos(a + 1.57) * 8; C.pVel[i * 3 + 1] = 3; C.pVel[i * 3 + 2] = Math.sin(a + 1.57) * 8; C.pLife[i] = 1.4; C.pMode[i] = 0;
      col.set(color); C.pBase[i * 3] = col.r; C.pBase[i * 3 + 1] = col.g; C.pBase[i * 3 + 2] = col.b; }
  };
  function updParticles(dt, tgt) {
    const P = C.pPos, V = C.pVel, Lf = C.pLife, Cc = C.pCol, B = C.pBase;
    for (let i = 0; i < C.pN; i++) {
      if (Lf[i] <= 0) continue; Lf[i] -= dt;
      if (C.pMode[i] === 1 && Lf[i] < 1.85) { // homing to the hero: consume the light
        const dx = tgt.x - P[i * 3], dy = tgt.y + 1.2 - P[i * 3 + 1], dz = tgt.z - P[i * 3 + 2], d = Math.hypot(dx, dy, dz) + 0.001;
        const k = Math.min(1, (1.85 - Lf[i]) * 2); const sp = 18 + (1.85 - Lf[i]) * 30;
        V[i * 3] += (dx / d * sp - V[i * 3]) * k * dt * 6; V[i * 3 + 1] += (dy / d * sp - V[i * 3 + 1]) * k * dt * 6; V[i * 3 + 2] += (dz / d * sp - V[i * 3 + 2]) * k * dt * 6;
        if (d < 0.9) { Lf[i] = 0; C.absorb = (C.absorb || 0) + 1; }
      } else { V[i * 3 + 1] -= 4 * dt; V[i * 3] *= 0.97; V[i * 3 + 2] *= 0.97; V[i * 3 + 1] *= 0.98; }
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      const f = C.pMode[i] ? 1 : Math.min(1, Lf[i] * 2);
      if (Lf[i] <= 0) { P[i * 3 + 1] = -999; Cc[i * 3] = Cc[i * 3 + 1] = Cc[i * 3 + 2] = 0; } else { Cc[i * 3] = B[i * 3] * f; Cc[i * 3 + 1] = B[i * 3 + 1] * f; Cc[i * 3 + 2] = B[i * 3 + 2] * f; }
    }
    C.pts.geometry.attributes.position.needsUpdate = true; C.pts.geometry.attributes.color.needsUpdate = true;
  }

  // ---------- effects ----------
  const ADD = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o == null ? 0.9 : o, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  function fx(obj, life, upd) { scene.add(obj); C.fx.push({ obj, life, max: life, upd }); }
  C.flashAt = function (x, y, z, color, size) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: PR.world.glowTex, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.position.set(x, y, z);
    fx(s, 0.5, (o, k) => { const sc = size * (1.6 - k); o.scale.set(sc, sc, 1); o.material.opacity = k; });
  };
  C.arc = function (x, y, z, yaw, rad, color, tilt, len) {
    const g = new T.RingGeometry(rad * 0.45, rad, 28, 1, 0, len || 2.2); const m = new T.Mesh(g, ADD(color, 0.85));
    const grp = new T.Group(); grp.add(m); m.rotation.x = -Math.PI / 2; m.rotation.z = -(len || 2.2) / 2 + Math.PI / 2; grp.position.set(x, y, z); grp.rotation.set(0, yaw, tilt || 0);
    fx(grp, 0.28, (o, k) => { m.material.opacity = k * 0.9; o.scale.setScalar(1 + (1 - k) * 0.25); });
  };
  C.shock = function (x, z, rad, color, life) {
    const m = new T.Mesh(new T.RingGeometry(0.85, 1, 64), ADD(color, 0.9)); m.rotation.x = -Math.PI / 2; m.position.set(x, PR.world.height(x, z) + 0.3, z);
    fx(m, life || 0.6, (o, k) => { const s = rad * (1 - k * k) + 0.5; o.scale.set(s, s, 1); o.material.opacity = k; });
  };
  C.pillar = function (x, z, rad, color, life) {
    const m = new T.Mesh(new T.CylinderGeometry(rad, rad * 1.2, 160, 24, 1, true), ADD(color, 0.6)); m.position.set(x, PR.world.height(x, z) + 80, z);
    fx(m, life || 1.6, (o, k) => { o.material.opacity = Math.sin(k * Math.PI) * 0.7; o.scale.set(0.3 + (1 - k) * 1.4, 1, 0.3 + (1 - k) * 1.4); });
  };
  C.spinFx = function (x, y, z, rad, color) {
    const m = new T.Mesh(new T.TorusGeometry(rad, 0.12, 6, 48), ADD(color, 0.9)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z);
    fx(m, 0.5, (o, k) => { o.material.opacity = k; o.scale.setScalar(0.4 + (1 - k)); o.position.y = y + (1 - k) * 0.8; });
    const sp = new T.Mesh(new T.RingGeometry(rad * 0.3, rad, 48, 1, 0, 5.5), ADD(color, 0.5)); sp.rotation.x = -Math.PI / 2; sp.position.set(x, y - 0.3, z);
    fx(sp, 0.45, (o, k) => { o.material.opacity = k * 0.5; o.rotation.z += 0.5; });
  };
  C.projs = [];
  C.blast = function (x, y, z, dx, dz, color, power, range, size) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: PR.world.glowTex, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.scale.set(2.6 * size, 2.6 * size, 1); s.position.set(x, y, z); scene.add(s);
    const core = new T.Mesh(new T.SphereGeometry(0.35 * size, 10, 8), new T.MeshBasicMaterial({ color: '#fff' })); s.add(core); core.scale.setScalar(1 / (2.6 * size));
    C.projs.push({ s, x, y, z, dx, dz, spd: 34, left: range, color, power, size, hitSet: new Set(), mine: true });
  };

  // ---------- damage ----------
  function facingInfo(e, px, pz) {
    const fx_ = Math.sin(e.yaw), fz = Math.cos(e.yaw); const dx = px - e.x, dz = pz - e.z, d = Math.hypot(dx, dz) + 1e-4; return (fx_ * dx + fz * dz) / d; // 1 = facing hero, -1 = back to hero
  }
  C.facingInfo = facingInfo;
  C.damage = function (e, dmg, kx, kz, knock, how) {
    if (!e.on || e.dying) return false; e.hp -= dmg; e.flash = 0.15; e.hit = 0.25;
    const kd = Math.hypot(kx, kz) + 1e-4; kx /= kd; kz /= kd;
    if (e.hp <= 0) {
      e.dying = 1; e.st = 'fly'; const k = Math.max(6, knock); e.vx = kx * k; e.vz = kz * k; e.vy = 5 + k * 0.45 + Math.random() * 3; e.spin = (Math.random() - 0.5) * 18; e.tm = 0;
      PR.game.onKill(e, how); return true;
    }
    if (knock > 4) { e.st = 'fly'; e.vx = kx * knock * 0.6; e.vz = kz * knock * 0.6; e.vy = 3 + knock * 0.15; e.tm = 0; }
    else { e.x += kx * knock * 0.15; e.z += kz * knock * 0.15; if (e.st === 'windup') { e.st = 'recover'; e.tm = 0.5; } }
    return false;
  };
  // area hit: shape {x,z,r,yaw,half} ; returns {hits, back, counter}
  C.area = function (sh, dmg, knock, how, from) {
    const res = { hits: 0, back: 0, counter: 0, kills: 0 }; const px = from ? from.x : sh.x, pz = from ? from.z : sh.z;
    const fwx = Math.sin(sh.yaw || 0), fwz = Math.cos(sh.yaw || 0);
    for (const e of C.enemies) {
      if (!e.on || e.dying) continue; const dx = e.x - sh.x, dz = e.z - sh.z; const d = Math.hypot(dx, dz); if (d > sh.r + 0.4 * e.s) continue;
      if (sh.half && d > 0.5 && (dx * fwx + dz * fwz) / d < Math.cos(sh.half)) continue;
      let m = 1, h = how; if (sh.special) { const fi = facingInfo(e, px, pz);
        if (e.st === 'windup' && fi > 0.3) { m = 99; h = 'counter'; res.counter++; }
        else if (fi < -0.35) { m = 3; h = 'back'; res.back++; } }
      res.hits++; if (C.damage(e, dmg * m, dx || fwx, dz || fwz, knock * (m > 1 ? 1.4 : 1), h)) res.kills++;
    }
    for (const b of C.bosses) { if (b.hp <= 0) continue; const dx = b.x - sh.x, dz = b.z - sh.z, d = Math.hypot(dx, dz); if (d > sh.r + 1.2) continue; if (sh.half && d > 0.5 && (dx * fwx + dz * fwz) / d < Math.cos(sh.half)) continue; res.hits++; C.hitBoss(b, dmg, how, px, pz, res); }
    return res;
  };

  // ---------- bosses (full avatars) ----------
  C.addBoss = function (look, x, z, hp, opt) {
    const rig = PR.buildAvatar(look, { scale: opt.scale || 1.6 }); scene.add(rig.root);
    const b = Object.assign({ rig, x, z, yaw: opt.yaw || 0, hp, max: hp, st: 'stalk', tm: 1, name: opt.name, tag: opt.tag || '', dmg: opt.dmg || 18, spd: opt.spd || 3.2, guard: opt.guard !== false, act: null, p: 0, stun: 0, id: opt.id || 'boss' }, opt);
    C.bosses.push(b); return b;
  };
  C.removeBosses = function (tag) { C.bosses = C.bosses.filter(b => { if (!tag || b.tag === tag) { scene.remove(b.rig.root); return false; } return true; }); };
  C.hitBoss = function (b, dmg, how, px, pz, res) {
    const fi = facingInfo(b, px, pz); let m = 1, msg = null;
    if (how === 'super') m = 1; else if (b.st === 'windup' && fi > 0.2 && (how === 'slash' || how === 'counter')) { m = 4; b.st = 'stun'; b.tm = 1.6; msg = 'Mirror Counter'; if (res) res.counter++; }
    else if (fi < -0.3) { m = 3; msg = 'Shadow Strike'; if (res) res.back++; }
    else if (b.guard && b.st !== 'stun' && fi > 0.3) { m = 0.12; msg = 'Blocked'; }
    b.hp -= dmg * m * (b.armor || 1); b.flash = 0.2; if (PR.flashAvatar) PR.flashAvatar(b.rig, m < 0.5 ? 0.25 : 0.9);
    if (msg) PR.game.bossMsg(b, msg);
    if (b.hp <= 0) { b.hp = 0; b.st = 'down'; PR.game.onBossDown(b); }
  };

  // ---------- update ----------
  const grid = new Map(); const GS = 2;
  C.update = function (dt, t, player, others) {
    // grid
    grid.clear(); let act = 0;
    for (const e of C.enemies) { if (!e.on) continue; act++; if (e.dying) continue; const k = ((e.x / GS) | 0) * 7919 + ((e.z / GS) | 0); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(e); }
    C.active = act;
    let attackers = 0; const vill = PR.game.villagers || [];
    let nearest = null, nd = 9;
    for (const e of C.enemies) {
      if (!e.on) continue;
      e.flash = Math.max(0, e.flash - dt); e.hit = Math.max(0, e.hit - dt);
      if (e.st === 'fly') {
        e.vy -= 22 * dt; e.x += e.vx * dt; e.z += e.vz * dt; e.y += e.vy * dt; e.tm += dt;
        const gy = PR.world.height(e.x, e.z); if (e.y <= gy && e.vy < 0) { e.y = gy; if (e.dying) { die(e); continue; } e.st = 'recover'; e.tm = 0.6; e.vx = e.vz = 0; }
        if (e.dying && e.tm > 1.2) { die(e); continue; }
        continue;
      }
      // choose target
      let tx = player.x, tz = player.z, td = Math.hypot(tx - e.x, tz - e.z), tgt = 'hero';
      if (others) for (const o of others) { const d = Math.hypot(o.x - e.x, o.z - e.z); if (d < td) { td = d; tx = o.x; tz = o.z; tgt = 'peer'; } }
      if (e.targetV) for (const v of vill) { if (v.hp <= 0) continue; const d = Math.hypot(v.x - e.x, v.z - e.z) * 0.8; if (d < td) { td = d; tx = v.x; tz = v.z; tgt = v; } }
      const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz) + 1e-4;
      if (tgt === 'hero' && d < nd) { nd = d; nearest = e; }
      e.tm -= dt;
      const turn = (goal, sp) => { let df = goal - e.yaw; while (df > Math.PI) df -= 6.283; while (df < -Math.PI) df += 6.283; e.yaw += Math.max(-sp * dt, Math.min(sp * dt, df)); };
      const goalYaw = Math.atan2(dx, dz);
      if (e.st === 'guard') { if (e.tm < 0) { e.yaw += (Math.random() - 0.5) * 2; e.tm = 2 + Math.random() * 3; } if (d < e.aggro * 0.5 || e.hit > 0) e.st = 'chase'; }
      else if (e.st === 'chase') {
        if (d > e.aggro * 3.5 && !e.targetV) { e.st = 'guard'; }
        const want = 1.35 * e.s + (attackers > 7 ? 1.5 : 0);
        if (d > want) { const sp = e.spd * (d > 15 ? 1.3 : 1); e.x += dx / d * sp * dt; e.z += dz / d * sp * dt; turn(goalYaw, 6); e.mv = Math.min(1, (e.mv || 0) + dt * 6); }
        else { turn(goalYaw, 8); if (e.tm < 0 && attackers < 7) { e.st = 'windup'; e.tm = 0.75; } }
      } else if (e.st === 'windup') { attackers++; turn(goalYaw, 2); if (e.tm < 0) { e.st = 'strike'; e.tm = 0.15;
          if (d < 2.3 * e.s) { if (tgt === 'hero') PR.game.hurtPlayer(e.dmg, e); else if (tgt !== 'peer') { tgt.hp -= e.dmg; tgt.hurt = 0.3; } } } }
      else if (e.st === 'strike') { if (e.tm < 0) { e.st = 'recover'; e.tm = 0.7 + Math.random() * 0.9; e.turnAway = Math.random() < 0.45 ? e.yaw + Math.PI * (0.7 + Math.random() * 0.6) : null; } }
      else if (e.st === 'recover') { if (e.turnAway != null) turn(e.turnAway, 5); if (e.tm < 0) { e.st = 'chase'; e.tm = 0.4 + Math.random() * 1.2; } }
      // separation
      const gx = (e.x / GS) | 0, gz = (e.z / GS) | 0;
      for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) { const a = grid.get((gx + ix) * 7919 + gz + iz); if (!a) continue;
        for (const o of a) { if (o === e) continue; const sx = e.x - o.x, sz = e.z - o.z, sd = sx * sx + sz * sz, m = 0.9 * (e.s + o.s) * 0.5; if (sd < m * m && sd > 1e-5) { const q = Math.sqrt(sd), push = (m - q) * 0.5; e.x += sx / q * push; e.z += sz / q * push; } } }
      if (d < 0.9) { e.x -= dx / d * (0.9 - d); e.z -= dz / d * (0.9 - d); }
      e.y = PR.world.height(e.x, e.z);
    }
    C.nearest = nearest; C.attackers = attackers;
    // bosses
    for (const b of C.bosses) updBoss(b, dt, t, player);
    // projectiles
    for (let i = C.projs.length - 1; i >= 0; i--) { const p = C.projs[i]; const st = p.spd * dt; p.x += p.dx * st; p.z += p.dz * st; p.left -= st; p.s.position.set(p.x, p.y, p.z);
      if (Math.random() < 0.8) C.burst(p.x, p.y, p.z, p.color, 2, 2);
      if (p.mine) { for (const e of C.enemies) { if (!e.on || e.dying || p.hitSet.has(e)) continue; if (Math.hypot(e.x - p.x, e.z - p.z) < 1.4 * p.size) { p.hitSet.add(e); C.damage(e, p.power, p.dx, p.dz, 9, 'blast'); } }
        for (const b of C.bosses) { if (b.hp > 0 && !p.hitSet.has(b) && Math.hypot(b.x - p.x, b.z - p.z) < 1.8 * p.size) { p.hitSet.add(b); C.hitBoss(b, p.power, 'blast', player.x, player.z); } } }
      if (p.left <= 0) { scene.remove(p.s); C.projs.splice(i, 1); C.flashAt(p.x, p.y, p.z, p.color, 7 * p.size); if (p.mine) { C.area({ x: p.x, z: p.z, r: 3.5 * p.size }, p.power * 0.8, 10, 'blast'); C.shock(p.x, p.z, 4 * p.size, p.color, 0.4); } PR.audio.sfx('boom'); } }
    // fx
    for (let i = C.fx.length - 1; i >= 0; i--) { const f = C.fx[i]; f.life -= dt; if (f.life <= 0) { scene.remove(f.obj); if (f.obj.geometry) f.obj.geometry.dispose(); C.fx.splice(i, 1); continue; } f.upd(f.obj, f.life / f.max); }
    updParticles(dt, player);
    render(t);
    // reticle
    const tgt = nearest && nd < 8 ? nearest : null; C.reticle.visible = !!tgt;
    if (tgt) { const fi = facingInfo(tgt, player.x, player.z); C.reticle.position.set(tgt.x, tgt.y + 0.08, tgt.z);
      C.reticle.material.color.set(tgt.st === 'windup' && fi > 0.3 ? '#f5cc63' : fi < -0.35 ? '#c78bff' : '#ffffff'); const s = tgt.s * (1 + Math.sin(t * 10) * 0.08); C.reticle.scale.set(s, s, s); C.reticleState = tgt.st === 'windup' && fi > 0.3 ? 'counter' : fi < -0.35 ? 'back' : null; }
    else C.reticleState = null;
  };
  function die(e) {
    e.on = false; const y = e.y + 1;
    C.burst(e.x, y, e.z, '#fff2b8', 10, 7, false); C.burst(e.x, y, e.z, PR.game.auraColor(), 8 + Math.min(10, e.light), 5, true); C.flashAt(e.x, y, e.z, '#fff1c2', 4 * e.s);
  }
  C.killById = function (id) { const e = C.enemies.find(q => q.on && !q.dying && q.id === id); if (e) { e.dying = 2; e.st = 'fly'; e.vy = 7; e.vx = (Math.random() - 0.5) * 6; e.vz = (Math.random() - 0.5) * 6; e.tm = 0; e.spin = 8; } };

  function updBoss(b, dt, t, P) {
    const r = b.rig; b.flash = Math.max(0, (b.flash || 0) - dt);
    const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz) + 1e-4, goal = Math.atan2(dx, dz);
    const turn = sp => { let df = goal - b.yaw; while (df > Math.PI) df -= 6.283; while (df < -Math.PI) df += 6.283; b.yaw += Math.max(-sp * dt, Math.min(sp * dt, df)); };
    b.tm -= dt; let act = null, mv = 0, p = 0;
    if (b.st === 'down') { r.root.rotation.x = Math.min(1.5, r.root.rotation.x + dt * 2); act = 'hurt'; }
    else if (b.st === 'talk') { turn(3); act = 'taunt'; }
    else if (b.st === 'stalk') { turn(3); if (d > 3.2) { b.x += dx / d * b.spd * dt; b.z += dz / d * b.spd * dt; mv = 1; } if (b.tm < 0 && d < 5) { b.st = 'windup'; b.tm = 0.9; } }
    else if (b.st === 'windup') { turn(1.2); act = 'windup'; p = 0; b.p = 0; if (b.tm < 0) { b.st = 'strike'; b.tm = 0.3; const fi = facingInfo(b, P.x, P.z); if (d < 4.8 && fi > 0.3) PR.game.hurtPlayer(b.dmg, b); C.arc(b.x, 1.6, b.z, b.yaw, 4.5, '#ff5a3a', 0); PR.audio.sfx('slash'); } }
    else if (b.st === 'strike') { act = 'slash'; p = 1 - b.tm / 0.3; if (b.tm < 0) { b.st = 'recover'; b.tm = 1.1; b.turnTo = b.yaw + (Math.random() < 0.5 ? 2.2 : -2.2); } }
    else if (b.st === 'recover') { let df = b.turnTo - b.yaw; b.yaw += Math.sign(df) * Math.min(Math.abs(df), 3 * dt); if (b.tm < 0) { b.st = 'stalk'; b.tm = 1 + Math.random(); } }
    else if (b.st === 'stun') { act = 'hurt'; if (b.tm < 0) { b.st = 'stalk'; b.tm = 0.5; } }
    b.y = PR.world.height(b.x, b.z);
    r.root.position.set(b.x, b.y, b.z); r.root.rotation.y = b.yaw;
    PR.poseAvatar(r, { t, move: mv, act, p, step: 2 });
    if (r.weapon && r.weapon.userData.glow) r.weapon.userData.glow.material.opacity = b.st === 'windup' ? 0.9 : 0.3;
  }

  const red = new T.Color('#ff4a2a'), white = new T.Color('#ffffff'), gold = new T.Color('#ffd76a'), tmpC = new T.Color();
  const M0 = new T.Matrix4(), M1 = new T.Matrix4(), M2 = new T.Matrix4();
  const SH = { L: [0.27, 1.4, -0.01], R: [-0.27, 1.4, -0.01] }, HP = { L: [0.11, 0.93, 0], R: [-0.11, 0.93, 0] };
  function limb(name, piv, rx, rz, k) { M1.makeRotationX(rx); if (rz) M1.multiply(M2.makeRotationZ(rz)); M1.setPosition(piv[0], piv[1], piv[2]); M1.premultiply(M0); parts[name].setMatrixAt(k, M1); }
  const CL = {}; const cl = (h) => CL[h] || (CL[h] = lin(h));
  function render(t) {
    let k = 0;
    for (const e of C.enemies) {
      if (!e.on) continue;
      dummy.position.set(e.x, e.y, e.z);
      if (e.st === 'fly') dummy.rotation.set(e.tm * e.spin * 0.3, e.yaw + e.tm * e.spin, 0);
      else dummy.rotation.set(e.st === 'windup' ? -0.12 : e.st === 'strike' ? 0.25 : 0, e.yaw, 0);
      const mv = e.st === 'chase' ? (e.mv || 0) : 0; e.mv = Math.max(0, (e.mv || 0) - 0.05);
      const ph = t * (8 + e.spd) + e.i * 1.7, sw = Math.sin(ph) * 0.65 * mv;
      dummy.position.y += Math.abs(Math.cos(ph)) * 0.06 * mv;
      dummy.scale.setScalar(e.s * (e.dying ? Math.max(0.2, 1 - e.tm * 0.6) : 1)); dummy.updateMatrix(); M0.copy(dummy.matrix);
      ['torso', 'skirt', 'belt', 'head', 'helm', 'plume', 'eyes'].forEach(n => parts[n].setMatrixAt(k, M0));
      const fly = e.st === 'fly' ? 1 : 0;
      // spear arm: lowered while marching, raised behind on windup, thrust on strike
      let ra = -sw * 0.5 - 0.35, la = sw * 0.6;
      if (e.st === 'windup') { const w = Math.min(1, (0.75 - e.tm) / 0.3); ra = -0.35 - w * 2.1; }
      else if (e.st === 'strike') ra = -1.45; else if (e.st === 'guard') ra = -0.3 + Math.sin(t + e.i) * 0.03;
      if (fly) { ra = -2.6; la = -2.4; }
      limb('armR', SH.R, ra, 0.12, k); limb('armL', SH.L, la, -0.14 - fly * 0.5, k); limb('shaft', SH.R, ra, 0.12, k); limb('tip', SH.R, ra, 0.12, k); limb('tassel', SH.R, ra, 0.12, k);
      limb('padR', SH.R, 0, 0.25, k); limb('padL', SH.L, 0, -0.25, k);
      const ll = fly ? 0.7 : sw, lr = fly ? -0.4 : -sw;
      limb('legL', HP.L, ll, 0, k); limb('legR', HP.R, lr, 0, k); limb('bootL', HP.L, ll, 0, k); limb('bootR', HP.R, lr, 0, k);
      limb('cape', [0, 1.43, -0.2], 0.12 + mv * 0.5 + Math.sin(t * 5 + e.i) * 0.05 + fly * 0.8, 0, k);
      dummy.position.set(e.x, e.y, e.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(e.s); dummy.updateMatrix(); parts.blob.setMatrixAt(k, dummy.matrix);
      const hot = e.flash > 0 ? 1 : 0, wind = e.st === 'windup' ? 0.5 + Math.sin(t * 30) * 0.5 : 0;
      tmpC.copy(cl(e.tp.plate)); if (hot) tmpC.lerp(white, 0.8); if (e.dying) tmpC.lerp(gold, 0.9); parts.torso.setColorAt(k, tmpC); parts.padL.setColorAt(k, tmpC); parts.padR.setColorAt(k, tmpC);
      tmpC.multiplyScalar(0.85); parts.skirt.setColorAt(k, tmpC);
      tmpC.copy(cl(e.tp.body)); if (wind) tmpC.lerp(red, wind * 0.7); if (hot) tmpC.lerp(white, 0.8); if (e.dying) tmpC.lerp(gold, 0.9);
      parts.armL.setColorAt(k, tmpC); parts.armR.setColorAt(k, tmpC); parts.plume.setColorAt(k, tmpC); parts.cape.setColorAt(k, tmpC.multiplyScalar(0.62)); parts.legL.setColorAt(k, tmpC.multiplyScalar(0.6)); parts.legR.setColorAt(k, tmpC);
      tmpC.copy(cl(e.tp.helm)); if (e.dying) tmpC.lerp(gold, 0.9); if (hot) tmpC.lerp(white, 0.6); parts.helm.setColorAt(k, tmpC);
      parts.eyes.setColorAt(k, wind ? tmpC.set('#ffdd55') : tmpC.set(e.type === 'frost' ? '#9fe7ff' : e.type === 'demon' ? '#d58bff' : '#ff3322'));
      k++;
    }
    for (const n in parts) { parts[n].count = k; parts[n].instanceMatrix.needsUpdate = true; if (parts[n].instanceColor) parts[n].instanceColor.needsUpdate = true; }
  }
  C.applyQuality = function () { const s = PR.gfx.Q().enemyShadow; ['torso', 'skirt', 'helm', 'armL', 'armR', 'legL', 'legR', 'shaft'].forEach(n => parts[n] && (parts[n].castShadow = s)); if (parts.blob) parts.blob.visible = !s; };
})();
