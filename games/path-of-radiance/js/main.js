/* Game loop, controls, cultivation, meditation, missions, hero creator and friends screen. */
(async function () {
  const PR = window.PR, T = THREE, W = PR.world, C = PR.combat, A = PR.audio, N = PR.net, LS = PR.LS;
  const $ = (id) => document.getElementById(id);
  const G = (PR.game = {});
  const RANKS = [
    { n: 'Mortal Body', need: 40, m: 1 }, { n: 'Qi Condensation', need: 120, m: 2.2 }, { n: 'Foundation Establishment', need: 300, m: 5 },
    { n: 'Golden Core', need: 700, m: 11 }, { n: 'Nascent Soul', need: 1500, m: 25 }, { n: 'Spirit Severing', need: 3000, m: 55 },
    { n: 'Void Tribulation', need: 6000, m: 120 }, { n: 'Immortal Ascension', need: 1e9, m: 260 }];
  const WISDOM = [
    'The river keeps moving around the stone, and in time the stone takes the shape of the river.',
    'Strength that protects is lighter to carry than strength that proves.',
    'Breathe in what is here. Breathe out what you are still holding from before.',
    'A calm heart sees the opening a racing heart walks past.',
    'Every enemy who falls before you was someone\'s light. Take it with gratitude and use it well.',
    'The mountain is climbed one step at a time, and every step is already the path.',
    'When you defend the people you love, your feet find ground that does not move.',
    'Stillness is where power settles into the bones. Without it, power spills.',
    'Anger is a fire you borrow. Return it before it burns the house you meant to protect.',
    'Growth is becoming more fully yourself, one honest breath at a time.'
  ];
  const PHRASES = ['Heaven, lend me your light!', 'Radiant dragon, descend!', 'For my family, shine!', 'Light of a thousand suns!'];

  // ---------- state ----------
  const save = Object.assign({ rank: 0, light: 0, score: 0, best: 0, done: {}, journal: [] }, LS.get('pr_save', {}));
  G.look = Object.assign(PR.defaultLook(), LS.get('pr_look', {}));
  G.rank = save.rank;
  const P = (G.player = { x: 6, z: 8, y: 0, yaw: 0, hp: 100, maxHp: 100, move: 0, act: null, actT: 0, actDur: 0, step: 0, lastSlash: -9, dash: 0, inv: 0, cd: { spin: 0, blast: 0, dash: 0, super: 0 }, hurt: 0 });
  let mode = 'title', camMode = 'shoulder', camYaw = Math.PI, camPitch = 0.22, ts = 1, slowT = 0, superCam = 0, combo = 0, comboT = 0, shake = 0, t = 0, lastSpawn = 0;
  let mission = null; G.villagers = []; G.charging = false;
  const seq = [];
  const save_ = () => { save.rank = G.rank; LS.set('pr_save', save); };
  const R = () => RANKS[G.rank]; const mult = () => R().m;
  G.auraColor = () => G.look.aura;
  const maxHp = () => 100 * (1 + G.rank * 0.6);

  // ---------- three ----------
  const canvas = $('gl'); const X = PR.gfx;
  await X.load((k) => { const b = document.querySelector('#loadBar i'); if (b) b.style.width = Math.round(k * 100) + '%'; $('loadTxt').textContent = k < 1 ? 'Gathering the world… ' + Math.round(k * 100) + '%' : 'Raising mountains…'; });
  await new Promise(r => setTimeout(r, 30));
  const renderer = X.setup(canvas);
  const scene = new T.Scene(); const cam = new T.PerspectiveCamera(58, 1, 0.1, 2400);
  function resize() { X.resize(); const w = innerWidth, h = innerHeight; cam.aspect = w / h; cam.fov = w < h ? 70 : 56; cam.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();
  W.build(scene); C.init(scene); X.apply();
  G.notify = (a, b) => toast(a, b);
  let rig; const aura = new T.Sprite(new T.SpriteMaterial({ map: W.glowTex, color: G.look.aura, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false })); scene.add(aura);
  const auraRing = new T.Mesh(new T.RingGeometry(0.9, 1.05, 40), new T.MeshBasicMaterial({ color: G.look.aura, transparent: true, opacity: 0.4, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false })); auraRing.rotation.x = -Math.PI / 2; scene.add(auraRing);
  const shadow = new T.Mesh(new T.CircleGeometry(0.6, 20), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
  function rebuildHero() { if (rig) scene.remove(rig.root); rig = PR.buildAvatar(G.look); scene.add(rig.root); aura.material.color.set(G.look.aura); auraRing.material.color.set(G.look.aura); W.heroLight.color.set(G.look.aura); }
  // sword trail: a fading ribbon between the hilt and the tip
  const TRN = 18; const trailPos = new Float32Array(TRN * 2 * 3), trailA = new Float32Array(TRN * 2); const trailIdx = [];
  for (let i = 0; i < TRN - 1; i++) { const a = i * 2; trailIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const trailG = new T.BufferGeometry(); trailG.setAttribute('position', new T.BufferAttribute(trailPos, 3)); trailG.setAttribute('alpha', new T.BufferAttribute(trailA, 1)); trailG.setIndex(trailIdx);
  const trailM = new T.ShaderMaterial({ uniforms: { c: { value: new T.Color(G.look.aura) } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: 'attribute float alpha;varying float vA;void main(){vA=alpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'uniform vec3 c;varying float vA;void main(){gl_FragColor=vec4(c*1.6+vec3(0.25),vA*0.85);}' });
  const trail = new T.Mesh(trailG, trailM); trail.frustumCulled = false; scene.add(trail);
  const tipV = new T.Vector3(), baseV = new T.Vector3(); let trailOn = 0;
  function updTrail(dt) {
    const w = rig.weapon; const live = P.act === 'slash' || P.act === 'spin' || P.act === 'super';
    trailOn = live ? 1 : Math.max(0, trailOn - dt * 5);
    for (let i = TRN - 1; i > 0; i--) { for (let k = 0; k < 6; k++) trailPos[i * 6 + k] = trailPos[(i - 1) * 6 + k]; }
    if (w && w.visible) { w.updateWorldMatrix(true, false); tipV.set(0, 1.12, 0).applyMatrix4(w.matrixWorld); baseV.set(0, 0.22, 0).applyMatrix4(w.matrixWorld); }
    else { tipV.set(P.x, P.y + 1, P.z); baseV.copy(tipV); }
    trailPos[0] = baseV.x; trailPos[1] = baseV.y; trailPos[2] = baseV.z; trailPos[3] = tipV.x; trailPos[4] = tipV.y; trailPos[5] = tipV.z;
    for (let i = 0; i < TRN; i++) { const a = (1 - i / (TRN - 1)) * trailOn; trailA[i * 2] = a * 0.25; trailA[i * 2 + 1] = a; }
    trailG.attributes.position.needsUpdate = true; trailG.attributes.alpha.needsUpdate = true; trailM.uniforms.c.value.set(G.look.aura).convertSRGBToLinear();
  }
  rebuildHero();

  // ---------- UI helpers ----------
  const show = (id, on) => $(id).classList.toggle('hide', !on);
  function toast(big, small) { const el = $('toast'); el.innerHTML = ''; const d = document.createElement('div'); d.textContent = big; if (small) { const s = document.createElement('small'); s.textContent = small; d.appendChild(s); } el.appendChild(d); }
  let toastQ = 0; function toastSoft(big, small) { const n = performance.now(); if (n - toastQ < 450) return; toastQ = n; toast(big, small); }
  function flash(o) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = o; requestAnimationFrame(() => { f.style.transition = 'opacity .6s'; f.style.opacity = 0; }); }

  // ---------- input ----------
  const inp = { mx: 0, mz: 0, keys: {} };
  let stickId = null, stickOrigin = null, lookId = null, lookLast = null;
  const stick = $('stick'), knob = $('knob');
  function stickSet(dx, dy) { const r = 42, d = Math.hypot(dx, dy), k = d > r ? r / d : 1; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; inp.mx = dx * k / r; inp.mz = dy * k / r; }
  const ctl = $('ctl');
  window.addEventListener('pointerdown', (e) => {
    if (mode !== 'play' || e.target.closest('.act,button,.card,#dlg,#qte,#med,#trial')) return;
    if (e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.35 && stickId == null) { stickId = e.pointerId; stickOrigin = [e.clientX, e.clientY]; const b = stick.getBoundingClientRect(); stick.style.left = (e.clientX - 60) + 'px'; stick.style.bottom = (innerHeight - e.clientY - 60) + 'px'; stickSet(0, 0); }
    else if (lookId == null) { lookId = e.pointerId; lookLast = [e.clientX, e.clientY]; }
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) stickSet(e.clientX - stickOrigin[0], e.clientY - stickOrigin[1]);
    else if (e.pointerId === lookId) { const dx = e.clientX - lookLast[0], dy = e.clientY - lookLast[1]; lookLast = [e.clientX, e.clientY]; camYaw -= dx * 0.0065; camPitch = Math.max(-0.6, Math.min(0.95, camPitch + dy * 0.0045)); }
  });
  const endPtr = (e) => { if (e.pointerId === stickId) { stickId = null; stickSet(0, 0); stick.style.left = '30px'; stick.style.bottom = ''; } if (e.pointerId === lookId) lookId = null; };
  window.addEventListener('pointerup', endPtr); window.addEventListener('pointercancel', endPtr);
  const bindAct = (id, fn) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('prs'); fn(); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => b.classList.remove('prs'))); };
  bindAct('bSlash', () => action('slash')); bindAct('bSpin', () => action('spin')); bindAct('bBlast', () => action('blast')); bindAct('bDash', () => action('dash'));
  addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return; inp.keys[e.code] = 1; if (mode !== 'play') return;
    if (e.code === 'KeyJ') action('slash'); if (e.code === 'KeyK') action('blast'); if (e.code === 'KeyL') action('spin'); if (e.code === 'Space') { e.preventDefault(); action('dash'); } if (e.code === 'KeyV') setCam(camMode === 'eyes' ? 'shoulder' : 'eyes'); });
  addEventListener('keyup', (e) => { inp.keys[e.code] = 0; });
  function setCam(m) { camMode = m; $('camEyes').classList.toggle('on', m === 'eyes'); $('camShoulder').classList.toggle('on', m === 'shoulder'); }
  $('camEyes').onclick = () => setCam('eyes'); $('camShoulder').onclick = () => setCam('shoulder');

  // ---------- combat actions ----------
  const COMBOS = [
    { k: ['dash', 'blast', 'slash'], name: 'Radiant Dragon Descent', fn: () => startSuper() },
    { k: ['slash', 'slash', 'spin'], name: 'Lotus Whirlwind', fn: () => lotus() },
    { k: ['dash', 'spin'], name: 'Comet Spiral', fn: () => comet() }];
  function softAim() {
    let best = null, bd = 7.5; const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    for (const e of C.enemies) { if (!e.on || e.dying) continue; const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d > bd) continue; if (d > 3 && (dx * fx + dz * fz) / d < 0) continue; best = e; bd = d; }
    for (const b of C.bosses) { if (b.hp <= 0) continue; const d = Math.hypot(b.x - P.x, b.z - P.z); if (d < bd + 2) { best = b; bd = d; } }
    if (best) P.yaw = Math.atan2(best.x - P.x, best.z - P.z);
  }
  function action(k) {
    if (mode !== 'play' || G.charging || P.hp <= 0) return; A.init();
    if (!G.fromQ && (P.act && P.act !== 'dash' && P.actT < P.actDur * 0.55 || (P.queue && P.queue.length))) { P.queue = P.queue || []; if (P.queue.length < 3) P.queue.push(k); return; }
    const cdMap = { spin: 1.1, blast: 1.4, dash: 0.9 };
    if (cdMap[k] && P.cd[k] > 0) return;
    const now = t; seq.push({ k, t: now }); while (seq.length && now - seq[0].t > 1.8) seq.shift(); if (seq.length > 4) seq.shift();
    renderSeq();
    // combos first
    for (const c of COMBOS) { const n = c.k.length; if (seq.length >= n && seq.slice(-n).every((s, i) => s.k === c.k[i])) { seq.length = 0; renderSeq(); if (cdMap[k]) P.cd[k] = cdMap[k]; doBasic(k, true); setTimeout(() => { c.fn(); }, k === 'slash' ? 120 : 60); return; } }
    if (cdMap[k]) P.cd[k] = cdMap[k];
    doBasic(k);
  }
  function renderSeq() { const el = $('seq'); el.innerHTML = ''; seq.forEach(s => { const i = document.createElement('i'); i.textContent = s.k === 'blast' ? 'Light' : s.k[0].toUpperCase() + s.k.slice(1); el.appendChild(i); }); }
  const spread = () => 1 + G.rank * 0.14;
  function doBasic(k, inCombo) {
    const m = mult(), y = P.y + 1.1, au = G.look.aura;
    if (k !== 'dash') softAim();
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    if (k === 'slash') {
      P.step = t - P.lastSlash < 0.75 ? (P.step + 1) % 3 : 0; P.lastSlash = t; setAct('slash', 0.3);
      const r = 3.3 * spread(); const res = C.area({ x: P.x, z: P.z, r, yaw: P.yaw, half: 1.05, special: true }, (P.step === 2 ? 30 : 22) * m, P.step === 2 ? 8 : 3, 'slash');
      C.arc(P.x + fx * 0.3, y, P.z + fz * 0.3, P.yaw, r, au, P.step === 0 ? 0.35 : P.step === 1 ? -0.35 : 1.3, P.step === 2 ? 1.6 : 2.4);
      A.sfx('slash'); if (res.hits) A.sfx('hit');
      if (res.counter) { toastSoft('Mirror Counter', '+5 points, caught them mid strike'); addScore(5 * res.counter); C.shock(P.x, P.z, 6 * spread(), '#f5cc63', 0.5); C.area({ x: P.x, z: P.z, r: 5 * spread() }, 20 * m, 12, 'counter'); shake = 0.3; A.sfx('special'); }
      else if (res.back) { toastSoft('Shadow Strike', '+3 points, struck from behind'); addScore(3 * res.back); A.sfx('special'); }
    } else if (k === 'spin') {
      setAct('spin', 0.5); const r = 4.6 * spread(); C.area({ x: P.x, z: P.z, r }, 18 * m, 9, 'spin'); C.spinFx(P.x, y, P.z, r, au); A.sfx('spin');
      setTimeout(() => C.area({ x: P.x, z: P.z, r }, 12 * m, 6, 'spin'), 220);
    } else if (k === 'blast') {
      setAct('blast', 0.35); C.blast(P.x + fx, y + 0.2, P.z + fz, fx, fz, au, 32 * m, 34 + G.rank * 6, 1 + G.rank * 0.12); A.sfx('blast');
    } else if (k === 'dash') {
      setAct('dash', 0.24); P.dash = 0.24; P.inv = 0.35; A.sfx('dash');
      let dx = inp.mx, dz = inp.mz; if (Math.hypot(dx, dz) > 0.2) { const a = Math.atan2(dx, -dz) + camYaw + Math.PI; P.yaw = Math.atan2(Math.sin(a), Math.cos(a)); }
      C.burst(P.x, y, P.z, au, 14, 4);
    }
  }
  function setAct(a, d) { P.act = a; P.actT = 0; P.actDur = d; }
  function lotus() { const r = 9 * spread(); setAct('spin', 0.7); C.spinFx(P.x, P.y + 1, P.z, r, G.look.aura); C.shock(P.x, P.z, r, G.look.aura, 0.6); C.area({ x: P.x, z: P.z, r }, 34 * mult(), 16, 'lotus'); C.ring3(P.x, P.y, P.z, G.look.aura, r * 0.7, 80); A.sfx('spin'); A.sfx('special'); toast('Lotus Whirlwind', 'Slash, slash, spin'); shake = 0.25; addScore(4); }
  function comet() { setAct('spin', 0.5); P.dash = 0.35; P.inv = 0.5; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); for (let i = 1; i <= 4; i++) setTimeout(() => { const x = P.x + fx * i, z = P.z + fz * i; C.area({ x, z, r: 4.5 * spread() }, 26 * mult(), 14, 'comet'); C.spinFx(x, P.y + 1, z, 3.5 * spread(), G.look.aura); }, i * 70); A.sfx('spin'); toast('Comet Spiral', 'Dash into spin'); addScore(3); }

  // ---------- super: combo, timing, spoken command ----------
  let qte = null, dict = null; use('dictation').then(d => { dict = d; });
  function use(n) { return window.claude && window.claude.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null); }
  function startSuper() {
    if (P.cd.super > 0) { toastSoft('Light still gathering', Math.ceil(P.cd.super) + ' seconds'); return; }
    G.charging = true; ts = 0.08; setAct('super', 99); A.sfx('gong'); A.duck(0.4, 2);
    $('qTitle').textContent = 'Radiant Dragon Descent'; show('qte', true); show('qstage1', true); show('qstage2', false); $('qres').textContent = '';
    qte = { beat: 0, start: performance.now(), score: 0, res: [] };
  }
  function qteFrame() {
    if (!qte || qte.stage2) return; const el = (performance.now() - qte.start) / 1000, dur = 1.0; const k = el / dur; const r = 108 - k * 40;
    $('qc').setAttribute('r', Math.max(10, r)); if (r < 62) judge(99);
  }
  function judge(force) {
    if (!qte || qte.stage2) return; const el = (performance.now() - qte.start) / 1000; const r = 108 - el * 40; const d = force === 99 ? 99 : Math.abs(r - 78);
    let q = d < 6 ? 2 : d < 14 ? 1 : 0; qte.score += q; $('qres').textContent = ['Missed', 'Good', 'Perfect'][q]; A.sfx(q ? 'good' : 'miss'); if (q) C.burst(P.x, P.y + 1.5, P.z, G.look.aura, 30, 6);
    qte.beat++; qte.start = performance.now() + 250;
    if (qte.beat >= 3) setTimeout(stage2, 350);
  }
  $('qhit').addEventListener('pointerdown', (e) => { e.preventDefault(); judge(); });
  function stage2() {
    qte.stage2 = true; show('qstage1', false); show('qstage2', true); const ph = PHRASES[Math.floor(Math.random() * PHRASES.length)]; qte.phrase = ph; $('qSay').textContent = ph; $('qheard').textContent = '';
    $('qMic').classList.toggle('hide', !dict); $('qShout').textContent = dict ? 'Skip' : 'I shouted it';
    qte.timer = setTimeout(() => activateSuper(1), 9000);
  }
  let heard = '';
  use('dictation').then(d => { if (!d) return; d.onPartial && d.onPartial(({ text }) => { if (qte) $('qheard').textContent = (heard + ' ' + text).trim(); });
    d.onFinal && d.onFinal(({ text }) => { if (!qte || !qte.stage2) return; heard += ' ' + text; $('qheard').textContent = heard.trim(); const w = qte.phrase.toLowerCase().split(/\W+/).filter(x => x.length > 3); const hit = w.filter(x => heard.toLowerCase().includes(x)).length; d.stop().catch(() => {}); activateSuper(hit >= 1 ? 1.5 : 1.25); }); });
  $('qMic').addEventListener('click', () => {
    if (!dict || !qte) return; heard = ''; $('qMic').textContent = 'Listening…';
    dict.start().catch(() => { $('qMic').textContent = 'Mic unavailable'; });
  });
  $('qShout').addEventListener('click', () => activateSuper(dict ? 1 : 1.3));
  function activateSuper(voice) {
    if (!qte) return; clearTimeout(qte.timer); const q = qte.score; qte = null; show('qte', false); $('qMic').textContent = 'Hold the mic and speak';
    G.charging = false; ts = 0.35; slowT = 1.3; superCam = 3; P.cd.super = 10; setAct('super', 1.2);
    const twin = PR.game.twinReady && performance.now() - PR.game.twinReady < 5000;
    const power = (1 + q * 0.25) * voice * (twin ? 2 : 1); const r = (20 + G.rank * 4) * Math.sqrt(power) * (twin ? 1.3 : 1);
    A.sfx('super'); A.setIntensity(2); flash(0.9); shake = 1;
    C.pillar(P.x, P.z, 4, G.look.aura, 2); C.pillar(P.x, P.z, 1.5, '#ffffff', 1.6);
    for (let i = 0; i < 4; i++) setTimeout(() => { C.shock(P.x, P.z, r * (0.4 + i * 0.25), i % 2 ? '#ffffff' : G.look.aura, 0.9); C.ring3(P.x, P.y, P.z, i % 2 ? '#ffe9a8' : G.look.aura, 3 + i * 3, 160); }, i * 180);
    setTimeout(() => { const res = C.area({ x: P.x, z: P.z, r }, 420 * mult() * power, 34, 'super'); if (res.kills > 20) toast(res.kills + ' foes swept away', twin ? 'Twin Dragon Ascension' : 'Radiant Dragon Descent'); }, 260);
    toast(twin ? 'Twin Dragon Ascension' : 'Radiant Dragon Descent', ['Timing: ', q, '/6', voice > 1.3 ? ' · Spoken true' : ''].join(''));
    N.sup++; G.twinReady = 0;
  }
  G.peerSuper = function (p) { G.twinReady = performance.now(); const d = p.presence; if (d && Math.hypot((d.x || 0) - P.x, (d.z || 0) - P.z) < 60) { toastSoft('Your friend called the dragon', 'Fire yours now for a Twin Dragon'); C.pillar(d.x, d.z, 3, '#ffffff', 1.4); } };

  // ---------- kills, score, light ----------
  function addScore(n) { save.score += n; if (save.score > save.best) save.best = save.score; }
  G.onKill = function (e, how) {
    combo++; comboT = 3; addScore(2); if (combo % 10 === 0) addScore(5);
    const lvl = e.lv || 1; gainLight(e.light * Math.max(1, (e.max / e.tp.hp) * 0.8));
    A.sfx('kill'); if (e.id) N.reportKill(e.id);
    if (mission && mission.onKill) mission.onKill(e);
  };
  function gainLight(n) { const need = R().need; save.light = Math.min(need, save.light + n); }
  G.hurtPlayer = function (d, src) {
    if (P.inv > 0 || mode !== 'play' || G.charging) return; P.hp -= d; P.hurt = 0.25; shake = Math.max(shake, 0.18); A.sfx('hurt'); if (PR.flashAvatar) PR.flashAvatar(rig, 0.7);
    if (combo > 0 && Math.random() < 0.3) { combo = 0; }
    if (P.hp <= 0) fall();
  };
  function fall() {
    P.hp = 0; toast('You fall', 'The light carries you back to the shrine'); setTimeout(() => { if (mission) endMission(false); P.x = 4; P.z = 6; P.hp = maxHp(); P.inv = 2; }, 1600);
  }
  G.bossMsg = function (b, m) { toastSoft(m, m === 'Blocked' ? 'Strike from behind or as he winds up' : m === 'Shadow Strike' ? '+3 points' : '+5 points'); if (m !== 'Blocked') { addScore(m === 'Shadow Strike' ? 3 : 5); A.sfx('special'); } };
  G.onBossDown = function (b) { C.burst(b.x, 2, b.z, G.look.aura, 120, 10, true); C.pillar(b.x, b.z, 3, '#fff1c2', 1.5); A.sfx('gong'); addScore(60); gainLight(40 * (1 + G.rank)); if (mission && mission.onBoss) mission.onBoss(b); };

  // ---------- meditation ----------
  let med = null;
  function canMeditate() { for (const e of C.enemies) if (e.on && !e.dying && Math.hypot(e.x - P.x, e.z - P.z) < 35) return false; return !mission || mission.over; }
  function startMeditation() {
    if (!canMeditate()) { toast('Finish the battle first', 'No foes may stand within reach'); return; }
    show('menu', false); A.init(); A.setIntensity(0);
    const full = save.light >= R().need && G.rank < RANKS.length - 1;
    med = { full, cycles: 0, err: 0 }; mode = 'med'; show('hud', false); show('ctl', false); setAct('med', 1e9);
    const card = $('medCard'); const w = WISDOM[Math.floor(Math.random() * WISDOM.length)];
    card.innerHTML = `<div class="glyph">靜</div><h2>Stillness</h2><p>${full ? 'Your meridians are full of gathered light. Integrate it to break through.' : 'Rest, heal and listen. Breakthrough needs a full light meter.'}</p><div class="wis"></div><p>Read it slowly. Let each line land. Add your own reflection if something rises.</p><textarea id="medNote" placeholder="Your reflection (kept on this device)"></textarea><div class="row" style="justify-content:center;margin-top:12px"><button class="btn" id="medGo">Begin breathing</button><button class="btn ghost" id="medLeave">Rise</button></div>`;
    card.querySelector('.wis').textContent = w; show('med', true);
    $('medGo').onclick = () => { const n = $('medNote').value.trim(); if (n) { save.journal.push({ at: Date.now(), w, n: n.slice(0, 600) }); save_(); } breathe(); };
    $('medLeave').onclick = endMeditation;
  }
  function breathe() {
    const card = $('medCard'); card.innerHTML = `<h2>Breathe</h2><p id="brTxt">Press and hold the circle to breathe in for four counts. Release to breathe out for four.</p><div id="breath">Hold</div><p id="brCount">Breath 1 of 4</p>`;
    const b = $('breath'); let st = 'idle', t0 = 0, raf;
    const anim = () => { const el = (performance.now() - t0) / 1000; if (st === 'in') { b.style.transform = `scale(${0.55 + Math.min(1, el / 4) * 0.45})`; b.textContent = el < 4 ? Math.ceil(el) : 'Release'; } else if (st === 'out') { b.style.transform = `scale(${1 - Math.min(1, el / 4) * 0.45})`; b.textContent = el < 4 ? 'Out ' + Math.ceil(el) : 'Hold'; } raf = requestAnimationFrame(anim); }; anim();
    const down = (e) => { e.preventDefault(); if (st === 'in') return; if (st === 'out') med.err += Math.abs((performance.now() - t0) / 1000 - 4); st = 'in'; t0 = performance.now(); A.sfx('breathIn'); };
    const up = () => { if (st !== 'in') return; med.err += Math.abs((performance.now() - t0) / 1000 - 4); st = 'out'; t0 = performance.now(); A.sfx('breathOut'); med.cycles++; P.hp = Math.min(maxHp(), P.hp + maxHp() * 0.25);
      if (med.cycles >= 4) { setTimeout(() => { cancelAnimationFrame(raf); afterBreath(); }, 3800); $('brCount').textContent = 'Let the last breath leave you'; } else $('brCount').textContent = 'Breath ' + (med.cycles + 1) + ' of 4'; };
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up);
  }
  function afterBreath() {
    const calm = Math.max(0, 1 - med.err / 16);
    if (!med.full) { $('medCard').innerHTML = `<h2>Restored</h2><p>Your breath was ${Math.round(calm * 100)}% steady. Vitality restored.</p><button class="btn" id="medLeave">Rise</button>`; $('medLeave').onclick = endMeditation; P.hp = maxHp(); return; }
    $('medCard').innerHTML = `<div class="glyph">劫</div><h2>Trial of the Heavens</h2><p>The light you gathered must be tempered. Lightning, fire, water and wind will come for you. Touch each element before its ring closes. Let the red heart demon pass untouched.</p><button class="btn" id="trGo">Face the trial</button>`;
    $('trGo').onclick = () => trial(calm);
  }
  function trial(calm) {
    show('med', false); show('trial', true); W.trialDark = 1; W.forceBolts = true; A.setIntensity(1);
    const total = 8 + G.rank * 2, wnd = Math.max(0.9, 1.9 - G.rank * 0.12) + calm * 0.3; let n = 0, hits = 0, done = false;
    const host = $('trial'), hud = $('trialHud'); const EL = [['雷', '#bcd7ff'], ['火', '#ff8a4a'], ['水', '#5ac8ff'], ['風', '#a8ffcf']];
    const upd = () => { hud.textContent = `Trial of the Heavens · ${hits} of ${total} absorbed`; };
    upd();
    const spawn = () => {
      if (n >= total) return; n++;
      const demon = Math.random() < 0.18; const e = demon ? ['魔', '#ff3b3b'] : EL[Math.floor(Math.random() * 4)];
      const g = document.createElement('div'); g.className = 'glyphT'; g.textContent = e[0]; g.style.color = e[1];
      g.style.left = (12 + Math.random() * 76) + '%'; g.style.top = (22 + Math.random() * 60) + '%';
      g.innerHTML += `<svg viewBox="0 0 112 112"><circle cx="56" cy="56" r="54" fill="none" stroke="${e[1]}" stroke-width="4"><animate attributeName="r" from="54" to="30" dur="${wnd}s" fill="freeze"/></circle></svg>`;
      host.appendChild(g); let gone = false;
      const finish = (ok) => { if (gone) return; gone = true; g.remove(); if (ok) { hits++; C.burst(P.x, P.y + 1.4, P.z, e[1], 30, 5); A.sfx('good'); } else { W.strike(P.x + (Math.random() - 0.5) * 4, P.z + (Math.random() - 0.5) * 4); flash(0.7); shake = 0.5; A.sfx('thunder', 1); } upd(); if (n >= total && !host.querySelector('.glyphT')) end(); };
      g.addEventListener('pointerdown', (ev) => { ev.preventDefault(); finish(!demon); });
      setTimeout(() => finish(demon), wnd * 1000);
      setTimeout(spawn, wnd * 1000 * (0.55 + Math.random() * 0.3));
    };
    const end = () => { if (done) return; done = true; show('trial', false); W.trialDark = 0; W.forceBolts = false;
      const ok = hits / total >= 0.7; show('med', true);
      if (ok) { G.rank = Math.min(RANKS.length - 1, G.rank + 1); save.light = 0; save_(); P.maxHp = maxHp(); P.hp = P.maxHp; rankUpFx();
        $('medCard').innerHTML = `<div class="glyph">破</div><h2>Breakthrough</h2><p>You have reached</p><div class="wis" style="font-size:30px;color:var(--gold)">${RANKS[G.rank].n}</div><p>Your power multiplies to ×${RANKS[G.rank].m}. Your attacks reach further and your light burns brighter.</p><button class="btn" id="medLeave">Rise</button>`;
      } else $('medCard').innerHTML = `<h2>The foundation trembles</h2><p>You absorbed ${hits} of ${total}. Your light remains. Gather yourself and try again when your breath is steady.</p><button class="btn" id="medLeave">Rise</button>`;
      $('medLeave').onclick = endMeditation; N.lobbyPresence(); };
    setTimeout(spawn, 900);
  }
  function rankUpFx() { A.sfx('rankup'); flash(1); C.pillar(P.x, P.z, 5, G.look.aura, 3); C.pillar(P.x, P.z, 2, '#ffffff', 2.4); for (let i = 0; i < 5; i++) setTimeout(() => { C.shock(P.x, P.z, 10 + i * 8, G.look.aura, 1); C.ring3(P.x, P.y, P.z, '#fff1c2', 2 + i * 2, 120); }, i * 220); }
  function endMeditation() { show('med', false); med = null; mode = 'play'; show('hud', true); show('ctl', true); P.act = null; }
  $('bMed').onclick = startMeditation; $('mMed').onclick = startMeditation;

  // ---------- dialogue ----------
  function talk(lines, done) {
    mode = 'talk'; show('ctl', false); let i = 0;
    const next = () => {
      if (i >= lines.length) { show('dlg', false); mode = 'play'; show('ctl', true); done && done(); return; }
      const L = lines[i++]; $('dWho').textContent = L[0]; $('dSay').textContent = L[1]; const o = $('dOpts'); o.innerHTML = '';
      (L[2] || ['Continue']).forEach(txt => { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = txt; b.onclick = next; o.appendChild(b); });
      show('dlg', true);
    };
    next();
  }

  // ---------- missions ----------
  const V = W.regions[1];
  function npc(look, x, z, name, scale) { const r = PR.buildAvatar(look, { scale: scale || 1, noWeapon: true }); scene.add(r.root); const v = { rig: r, x, z, hx: x, hz: z, yaw: 0, hp: 100, name, hurt: 0 }; G.villagers.push(v); return v; }
  function clearNpcs() { G.villagers.forEach(v => scene.remove(v.rig.root)); G.villagers = []; }
  const momLook = { skin: '#e8b98f', hair: 'long', hairColor: '#3b2416', outfit: 'white', weapon: 'jian', name: 'Mother' };
  const meiLook = { skin: '#e8b98f', hair: 'tail', hairColor: '#151515', outfit: 'jade', weapon: 'jian', name: 'Mei' };
  const villagerLook = (i) => ({ skin: PR.OPTS.skin[i % 6], hair: ['short', 'topknot', 'bald', 'long'][i % 4], hairColor: PR.OPTS.hairColor[i % 4], outfit: ['azure', 'white', 'jade', 'shadow'][i % 4], weapon: 'jian' });
  const MISSIONS = [
    { id: 'raid', name: 'The Iron Fang Raid', desc: 'Warlord Gao and his battalion march on Willow Village. Defend your mother, your sister and your neighbors.', start: startRaid },
    { id: 'market', name: 'Words in the Market', desc: 'A loudmouth mocks your family in the market square in front of everyone. Stand up for the people you love.', start: startMarket },
    { id: 'storm', name: 'Storm Demons', desc: 'Cut down 150 storm demons in the lightning of the Thunder Plains.', start: startStorm },
    { id: 'frost', name: 'The Frozen Battalion', desc: 'Three hundred soldiers wait in the snow below Frostfang Peaks. Recommended: Golden Core.', start: startFrost }];
  function travel(x, z, yaw) { flash(1); P.x = x; P.z = z; P.yaw = yaw; camYaw = yaw + Math.PI; C.clear(); }
  function mLine(html) { const m = $('mission'); m.classList.toggle('hide', !html); m.innerHTML = html || ''; }
  function endMission(won) {
    if (!mission) return; const m = mission; mission.over = true;
    C.clear(m.id); C.removeBosses(); show('bossbar', false);
    if (won) { save.done[m.id] = 1; save_(); A.setIntensity(0); setTimeout(() => { toast('Victory', 'The battle is over. Sit, breathe and make this light your own.'); if (save.light >= R().need) $('bMed').classList.remove('hide'); }, 600); }
    else toast('Mission failed', 'Try again from the Journey menu');
    setTimeout(() => { if (mission === m) { mission = null; mLine(''); clearNpcs(); } }, won ? 9000 : 100);
  }
  function lvlFor(base) { return base * Math.max(1, mult() * 0.5); }
  function startRaid() {
    travel(V.x - 6, V.z + 8, Math.PI / 2); clearNpcs();
    const mom = npc(momLook, V.x - 3, V.z + 3, 'Mother'), mei = npc(meiLook, V.x - 1, V.z + 5, 'Mei', 0.86);
    for (let i = 0; i < 4; i++) npc(villagerLook(i), V.x - 8 + i * 3, V.z - 4 + (i % 2) * 3, 'Villager');
    mission = { id: 'raid', wave: 0, family: [mom, mei], over: false };
    const lv = lvlFor(1);
    const wave = (n) => {
      mission.wave = n; const counts = [60, 110, 150][n - 1]; const face = -Math.PI / 2;
      C.seedRng('raid' + n);
      C.spawnGroup(V.x + 60, V.z + (n === 2 ? -30 : 10), counts, (k) => k % 25 === 0 && n > 1 ? 'officer' : 'soldier', { tag: 'raid', level: lv, targetVillagers: 1, aggro: 80, idp: 'raid' + n, radius: 18, face });
      if (n === 2) C.spawnGroup(V.x + 10, V.z - 60, 40, 'soldier', { tag: 'raid', level: lv, targetVillagers: 1, aggro: 80, idp: 'raid2b', radius: 10 });
      toast('Wave ' + n + ' of 3', counts + ' Iron Fang soldiers');
      A.setIntensity(n === 3 ? 2 : 1);
      if (n === 3) { const b = C.addBoss({ skin: '#c98d5e', hair: 'wild', hairColor: '#151515', outfit: 'crimson', weapon: 'glaive', aura: '#ff4a2a' }, V.x + 40, V.z, Math.max(3000, 70 * 22 * mult()), { name: 'Warlord Gao', tag: 'raid', yaw: -Math.PI / 2, scale: 1.7, dmg: 16 * Math.sqrt(lv) }); b.st = 'stalk'; show('bossbar', true); $('bossName').textContent = 'Warlord Gao of the Iron Fang'; }
    };
    mission.tick = () => {
      const fam = mission.family.map(f => `${f.name} ${Math.max(0, Math.round(f.hp))}%`).join(' · ');
      mLine(`<b>Iron Fang Raid</b> · Wave ${mission.wave}/3 · foes ${C.count('raid')}<br>${fam}`);
      if (mission.family.some(f => f.hp <= 0)) { toast('Your family is hurt', 'Protect them. Try again.'); endMission(false); return; }
      if (mission.wave && C.count('raid') === 0 && !mission.talking) { if (mission.wave < 3) wave(mission.wave + 1); }
    };
    mission.onBoss = () => { mission.talking = true; C.clear('raid');
      talk([['Warlord Gao', 'Enough! The Iron Fang... will not return to this village.'], ['Mother', 'My son. You stood between us and all of them. Your father would be so proud.'], ['Mei', 'Brother, you were glowing! Teach me that someday!', ['I will. Go home and rest.']]], () => endMission(true)); };
    talk([['Mother', 'Son! Riders on the east road. Those are Iron Fang banners.'], ['Mei', 'Brother, they set the rice fields on fire. They are coming for the village!'], ['Warlord Gao', 'Willow Village pays tribute to the Iron Fang, or it burns. Hand over your rice and your daughters.', ['Touch my family and you answer to me.', 'Turn your army around. Now.']], ['Warlord Gao', 'Brave words from one boy. Soldiers, take the village!']], () => wave(1));
  }
  function startMarket() {
    travel(V.x - 4, V.z - 10, Math.PI * 0.1); clearNpcs();
    const mom = npc(momLook, V.x - 6, V.z - 13, 'Mother'), mei = npc(meiLook, V.x - 4, V.z - 14, 'Mei', 0.86);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; npc(villagerLook(i + 1), V.x + Math.cos(a) * 11, V.z + Math.sin(a) * 11, 'Villager'); }
    mission = { id: 'market', family: [mom, mei], over: false };
    const hu = C.addBoss({ skin: '#f1c9a5', hair: 'short', hairColor: '#6e4424', outfit: 'gold', weapon: 'dao', aura: '#ff6b5a' }, V.x + 2, V.z + 2, Math.max(1600, 45 * 22 * mult()), { name: 'Hu the Loudmouth', tag: 'market', yaw: Math.PI, scale: 1.25, dmg: 12, armor: 1 });
    hu.st = 'talk';
    mission.tick = () => { mLine(`<b>Words in the Market</b> · thugs ${C.count('market') - (hu.hp > 0 ? 1 : 0)} · Hu ${Math.round(hu.hp / hu.max * 100)}%<br>Hu blocks anything from the front. Dash behind him, or strike as he winds up.`); };
    mission.onBoss = () => { C.clear('market'); talk([['Hu the Loudmouth', 'Enough! Enough. I spoke out of turn about your mother and your sister. I am sorry.'], ['Mother', 'Thank you for standing up for us. Now come home, the dumplings are getting cold.'], ['Mei', 'He will think twice before he opens his mouth again.']], () => endMission(true)); };
    talk([['Hu the Loudmouth', 'Look who it is! Everyone, look. His mother sells the saddest dumplings in the province.'], ['Hu the Loudmouth', 'And his little sister talks more than a market goose. Embarrassing family.', ['Speak about my family like that again and we settle it here.', 'Apologize to them. Right now.']], ['Mei', 'Brother, let it go... everyone is watching.'], ['Hu the Loudmouth', 'Or what? Boys, teach this one some manners!']],
      () => { hu.st = 'stalk'; show('bossbar', true); $('bossName').textContent = 'Hu the Loudmouth'; C.seedRng('market'); C.spawnGroup(V.x + 12, V.z + 10, 50, 'thug', { tag: 'market', level: lvlFor(1), aggro: 60, idp: 'mk', radius: 12 }); A.setIntensity(2); toast('Defend your family\'s honor', '50 thugs and Hu himself'); });
  }
  function startStorm() {
    const S = W.regions[3]; travel(S.x + 30, S.z, -Math.PI / 2); clearNpcs(); mission = { id: 'storm', kills: 0, over: false };
    const lv = lvlFor(2); let spawned = 0; C.seedRng('storm');
    const more = () => { const n = Math.min(50, 150 - spawned); if (n <= 0) return; spawned += n; const a = Math.random() * 6.28; C.spawnGroup(S.x + Math.cos(a) * 30, S.z + Math.sin(a) * 30, n, 'demon', { tag: 'storm', level: lv, aggro: 70, idp: 'st' + spawned, radius: 12 }); };
    more(); A.setIntensity(1);
    mission.onKill = (e) => { if (e.tag === 'storm') mission.kills++; };
    mission.tick = () => { mLine(`<b>Storm Demons</b> · ${mission.kills} / 150`); if (C.count('storm') < 25) more(); if (mission.kills >= 150) endMission(true); };
    toast('Storm Demons', 'Defeat 150');
  }
  function startFrost() {
    const F = W.regions[2]; travel(F.x, F.z + 60, Math.PI); clearNpcs(); mission = { id: 'frost', kills: 0, over: false };
    const lv = 6; C.seedRng('frost');
    C.spawnGroup(F.x, F.z + 10, 200, (k) => k % 20 === 0 ? 'officer' : 'frost', { tag: 'frost', level: lv, aggro: 40, idp: 'fr', radius: 30, face: 0 });
    setTimeout(() => { if (mission && mission.id === 'frost') C.spawnGroup(F.x - 30, F.z + 40, 100, 'frost', { tag: 'frost', level: lv, aggro: 60, idp: 'fr2', radius: 15 }); }, 30000);
    mission.onKill = (e) => { if (e.tag === 'frost') mission.kills++; };
    mission.tick = () => { mLine(`<b>The Frozen Battalion</b> · ${mission.kills} / 300`); if (mission.kills >= 300 || (mission.kills > 150 && C.count('frost') === 0)) endMission(true); if (mission.kills >= 100) A.setIntensity(2); else A.setIntensity(1); };
    toast('The Frozen Battalion', 'An army waits in the snow');
  }
  // co-op battalion
  let lastBat = null;
  function startBattalion(bat) {
    if (lastBat === bat.seed) return; lastBat = bat.seed; C.clear('bat'); C.seedRng(bat.seed);
    C.spawnGroup(bat.x, bat.z, 220, (k) => k % 30 === 0 ? 'officer' : 'soldier', { tag: 'bat', level: lvlFor(1.5), aggro: 60, idp: 'b' + bat.seed, radius: 24 });
    toast('A battalion approaches', 'Fight together. Fire your supers close together for a Twin Dragon.'); A.setIntensity(2);
  }
  G.peerBattalion = (bat) => { if (mode === 'play' && !mission) startBattalion(bat); };
  $('fBattalion').onclick = () => { const a = camYaw; const bat = { seed: N.partyCode + '-' + Date.now().toString(36), x: Math.round(P.x + Math.sin(a) * 40), z: Math.round(P.z + Math.cos(a) * 40) }; N.bat = bat; closeAll(); startBattalion(bat); };

  // free-roam bands
  function roamSpawn() {
    if (mission || C.active > 60 || t - lastSpawn < 18) return; lastSpawn = t;
    const reg = W.env.region.id; if (Math.hypot(P.x, P.z) < 30) return;
    const cfg = { valley: ['soldier', 1, 30], village: ['thug', 1.5, 30], storm: ['demon', 3, 50], frost: ['frost', 5, 50], shore: ['soldier', 2, 40] }[reg];
    const a = camYaw + (Math.random() - 0.5) * 1.6, d = 40 + Math.random() * 15; const x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
    if (W.height(x, z) < 0) return;
    C.spawnGroup(x, z, cfg[2] + Math.floor(Math.random() * 20), (k) => k % 18 === 0 ? 'officer' : cfg[0], { level: cfg[1], guard: true, aggro: 20, idp: 'r' + Math.floor(t), radius: 9 });
  }

  // ---------- menus ----------
  function closeAll() { ['menu', 'friends', 'creator', 'title'].forEach(id => show(id, false)); if (mode === 'menu') mode = 'play'; show('hud', mode === 'play'); show('ctl', mode === 'play'); }
  function openMenu() {
    mode = 'menu'; show('ctl', false); const l = $('misList'); l.innerHTML = '';
    MISSIONS.forEach(m => { const b = document.createElement('button'); if (save.done[m.id]) b.className = 'done'; const h = document.createElement('b'); h.textContent = m.name; const s = document.createElement('span'); s.textContent = m.desc; b.append(h, s); b.onclick = () => { closeAll(); mode = 'play'; show('hud', true); show('ctl', true); if (mission) { C.clear(mission.id); C.removeBosses(); } mission = null; m.start(); }; l.appendChild(b); });
    const fr = document.createElement('button'); fr.innerHTML = '<b>Free roam</b><span></span>'; fr.querySelector('span').textContent = 'Explore the five regions, open presents and fight wandering bands. Best score ' + save.best + '.'; fr.onclick = () => { if (mission) endMission(false); closeAll(); mode = 'play'; show('hud', true); show('ctl', true); }; l.appendChild(fr);
    $('mMusic').textContent = 'Music: ' + (A.musicOn ? 'on' : 'off'); gfxLabel(); show('menu', true);
  }
  $('bMenu').onclick = openMenu; $('mClose').onclick = () => { show('menu', false); mode = 'play'; show('ctl', true); };
  function gfxLabel() { $('mGfx').textContent = 'Graphics: ' + ['Low', 'Medium', 'High'][X.quality]; }
  $('mGfx').onclick = () => { X.setQuality((X.quality + 1) % 3); if (C.applyQuality) C.applyQuality(); gfxLabel(); };
  $('mMusic').onclick = () => { A.init(); A.setMusic(!A.musicOn); $('mMusic').textContent = 'Music: ' + (A.musicOn ? 'on' : 'off'); };
  $('mAvatar').onclick = () => { show('menu', false); openCreator(); };
  $('mFriends').onclick = () => { show('menu', false); openFriends(); };

  // ---------- creator ----------
  let prevMode = 'title';
  function openCreator() {
    prevMode = mode === 'title' ? 'title' : 'play'; mode = 'creator'; show('title', false); show('hud', false); show('ctl', false); show('creator', true);
    $('cName').value = G.look.name || ''; drawFace(); renderChips();
  }
  function chipRow(id, list, key, swatch) {
    const el = $(id); el.innerHTML = '';
    list.forEach(it => { const v = Array.isArray(it) ? it[0] : it; const b = document.createElement('button'); b.className = (swatch ? 'sw' : 'chip') + (G.look[key] === v ? ' on' : '');
      if (swatch) { b.style.background = v; b.setAttribute('aria-label', v); } else b.textContent = it[1];
      b.onclick = () => { G.look[key] = v; rebuildHero(); renderChips(); }; el.appendChild(b); });
  }
  function renderChips() { chipRow('cSkin', PR.OPTS.skin, 'skin', 1); chipRow('cHair', PR.OPTS.hair, 'hair'); chipRow('cHairC', PR.OPTS.hairColor, 'hairColor', 1); chipRow('cOutfit', PR.OPTS.outfit, 'outfit'); chipRow('cWeapon', PR.OPTS.weapon, 'weapon'); chipRow('cAura', PR.OPTS.aura, 'aura', 1); }
  function drawFace() { const c = $('faceCv').getContext('2d'); c.clearRect(0, 0, 128, 128); if (G.look.face) { const i = new Image(); i.onload = () => c.drawImage(i, 0, 0, 128, 128); i.src = G.look.face; } else { c.fillStyle = G.look.skin; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.fillStyle = '#222'; c.fillRect(40, 56, 12, 6); c.fillRect(76, 56, 12, 6); } }
  $('cPhoto').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { const i = new Image(); i.onload = () => { G.look.face = PR.faceTexture(i); rebuildHero(); drawFace(); }; i.src = r.result; }; r.readAsDataURL(f); });
  $('cNoPhoto').onclick = () => { G.look.face = null; rebuildHero(); drawFace(); };
  $('cDone').onclick = () => { G.look.name = ($('cName').value || 'Wanderer').slice(0, 18); try { LS.set('pr_look', G.look); } catch (e) {} show('creator', false); enterWorld(); };
  $('cBack').onclick = () => { show('creator', false); if (prevMode === 'title') { mode = 'title'; show('title', true); } else enterWorld(); };

  // ---------- friends screen ----------
  PR.ui = { friendsDirty() { if (!$('friends').classList.contains('hide')) renderFriends(); } };
  function openFriends() { prevMode = mode === 'title' ? 'title' : 'play'; mode = 'friends'; show('title', false); show('ctl', false); show('friends', true); renderFriends(); searchFriends(''); }
  const nameOf = (id, fallback) => N.names[id] || fallback || 'Someone';
  function item(name, sub, btns, online) {
    const d = document.createElement('div'); d.className = 'item'; const l = document.createElement('div'); const n = document.createElement('div'); n.className = 'nm';
    if (online != null) { const dot = document.createElement('span'); dot.className = 'dot' + (online ? ' on' : ''); n.appendChild(dot); }
    n.appendChild(document.createTextNode(name)); const s = document.createElement('div'); s.className = 'sub'; s.textContent = sub || ''; l.append(n, s); d.appendChild(l);
    const r = document.createElement('div'); r.className = 'row'; (btns || []).forEach(([t, fn, cls]) => { const b = document.createElement('button'); b.className = 'btn small ' + (cls || 'ghost'); b.textContent = t; b.onclick = fn; r.appendChild(b); }); d.appendChild(r); return d;
  }
  function renderFriends() {
    $('fNote').textContent = N.room ? 'Share this game from its Share menu so your friends can open it on their phones. Anyone with it open shows up below, live.' : 'Live co-op and friends light up when this game is opened from its Claude link while signed in. You can still play solo here.';
    const pl = $('fParty'); pl.innerHTML = '';
    if (N.party) { pl.appendChild(item('Party ' + N.partyCode, 'Share this code with friends so they can join', [['Leave', () => N.leaveParty()]]));
      pl.appendChild(item(G.look.name + ' (you)', RANKS[G.rank].n));
      N.peers.forEach(p => { const d = p.presence || {}; pl.appendChild(item(String(d.nm || 'Cultivator'), (p.by ? nameOf(p.by, '') + ' · ' : '') + (RANKS[d.rk] ? RANKS[d.rk].n : ''), [], true)); }); }
    else pl.appendChild(item('No party yet', 'Start one, or join a friend\'s code'));
    $('fBattalion').classList.toggle('hide', !N.party);
    const on = $('fOnline'); on.innerHTML = ''; const others = N.lobby.filter(p => !p.isMe);
    if (!others.length) on.appendChild(item('Nobody else is here right now', N.room ? 'When friends open the game, they appear here' : 'Offline mode'));
    others.forEach(p => { const d = p.presence || {}; const id = p.by || d.uid; const btns = [];
      if (d.party && typeof d.party === 'string') btns.push(['Join party', async () => { const err = await N.joinParty(String(d.party).replace(/^pr-/, '')); if (err) toast(err); }, 'jade']);
      if (id && !N.friends.includes(id) && N.user) btns.push(['Add', () => N.addFriend(id)]);
      on.appendChild(item(String(d.nm || 'Cultivator'), (id ? nameOf(id, '') : '') + (RANKS[d.rk] ? ' · ' + RANKS[d.rk].n : ''), btns, true)); });
    const fl = $('fList'); fl.innerHTML = '';
    if (!N.friends.length) fl.appendChild(item('No friends added yet', 'Search below or add someone who is online'));
    N.friends.forEach(id => { const live = N.lobby.find(p => (p.by || (p.presence || {}).uid) === id && !p.isMe); const d = live ? live.presence || {} : {};
      const btns = []; if (live && d.party) btns.push(['Join', async () => { const err = await N.joinParty(String(d.party)); if (err) toast(err); }, 'jade']); btns.push(['Remove', () => N.removeFriend(id)]);
      fl.appendChild(item(nameOf(id, 'Friend'), live ? 'Online' + (d.nm ? ' as ' + String(d.nm) : '') : 'Offline', btns, !!live)); });
  }
  let sTimer; $('fSearch').addEventListener('input', (e) => { clearTimeout(sTimer); sTimer = setTimeout(() => searchFriends(e.target.value), 300); });
  async function searchFriends(q) {
    const out = $('fResults'); const r = await N.search(q); out.innerHTML = '';
    if (r === null) { out.appendChild(item('Search is available when signed in', 'Friends who open the game still appear above')); return; }
    r.filter(h => h && h.id && h.id !== N.me).forEach(h => out.appendChild(item(String(h.name || 'Someone'), N.friends.includes(h.id) ? 'Already a friend' : '', N.friends.includes(h.id) ? [] : [['Add friend', () => { N.addFriend(h.id); if (h.name) N.names[h.id] = h.name; searchFriends($('fSearch').value); }, 'jade']])));
  }
  $('fCreate').onclick = async () => { const err = await N.joinParty(N.makeCode()); if (err) toast(err); };
  $('fJoin').onclick = async () => { const err = await N.joinParty($('fCode').value); if (err) toast(err); };
  $('fClose').onclick = () => { show('friends', false); if (prevMode === 'title') { mode = 'title'; show('title', true); } else enterWorld(); };

  // ---------- peers ----------
  const peerRigs = new Map();
  G.clearPeers = () => { peerRigs.forEach(v => scene.remove(v.rig.root)); peerRigs.clear(); };
  function updPeers(dt) {
    const seen = new Set(); const out = [];
    for (const p of N.peers) { const d = p.presence || {}; if (typeof d.x !== 'number') continue; seen.add(p.peer);
      let v = peerRigs.get(p.peer); const lk = Array.isArray(d.lk) ? d.lk.map(String) : []; const key = lk.join('|');
      if (!v || v.key !== key) { if (v) scene.remove(v.rig.root); const look = { skin: lk[0], hair: lk[1], hairColor: lk[2], outfit: lk[3], weapon: lk[4], aura: lk[5] }; v = { rig: PR.buildAvatar(look), key, x: d.x, z: d.z, yaw: d.yaw || 0 }; scene.add(v.rig.root); peerRigs.set(p.peer, v); }
      v.x += (d.x - v.x) * Math.min(1, dt * 10); v.z += (d.z - v.z) * Math.min(1, dt * 10); v.yaw = d.yaw || 0; v.nm = String(d.nm || 'Friend'); v.hp = d.hp;
      v.rig.root.position.set(v.x, W.height(v.x, v.z), v.z); v.rig.root.rotation.y = v.yaw; PR.poseAvatar(v.rig, { t, move: +d.mv || 0, act: String(d.act || '') || null, p: 0.5, step: d.st | 0 });
      if (d.act === 'slash' && Math.random() < 0.3) C.burst(v.x, 1.2 + W.height(v.x, v.z), v.z, String(lk[5] || '#fff'), 3, 3);
      out.push(v); }
    peerRigs.forEach((v, k) => { if (!seen.has(k)) { scene.remove(v.rig.root); peerRigs.delete(k); } });
    return out;
  }

  // ---------- name tags ----------
  const tagPool = []; const v3 = new T.Vector3();
  function tags(list) {
    const host = $('tags'); let i = 0;
    for (const L of list) { v3.set(L.x, L.y, L.z).project(cam); if (v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) continue;
      let d = tagPool[i]; if (!d) { d = document.createElement('div'); host.appendChild(d); tagPool[i] = d; } d.style.display = ''; d.textContent = L.text; d.style.left = ((v3.x + 1) / 2 * innerWidth) + 'px'; d.style.top = ((1 - v3.y) / 2 * innerHeight) + 'px'; i++; }
    for (; i < tagPool.length; i++) tagPool[i].style.display = 'none';
  }

  // ---------- flow ----------
  function enterWorld() { mode = 'play'; A.init(); show('hud', true); show('ctl', true); P.maxHp = maxHp(); if (P.hp <= 0 || P.hp > P.maxHp) P.hp = P.maxHp; N.lobbyPresence(); if (!save.seenTips) { save.seenTips = 1; save_(); setTimeout(() => toast('Dash, Light, Slash', 'This combo calls the dragon'), 1200); setTimeout(() => toast('Presents hold gifts', 'Find them all over the world'), 5200); } }
  $('tPlay').onclick = () => { A.init(); if (!LS.get('pr_look', null)) openCreator(); else { show('title', false); enterWorld(); } };
  $('tAvatar').onclick = () => { A.init(); openCreator(); };
  $('tFriends').onclick = () => { A.init(); openFriends(); };

  // ---------- main loop ----------
  let last = performance.now(); const camTarget = new T.Vector3(); const fwd = new T.Vector3();
  function frame(now) {
    requestAnimationFrame(frame);
    let rdt = Math.min(0.05, (now - last) / 1000); last = now; t += rdt;
    if (slowT > 0) { slowT -= rdt; if (slowT <= 0) ts = 1; }
    const dt = rdt * (G.charging ? 0.06 : ts);
    if (qte) qteFrame();
    // player movement
    let mx = inp.mx, mz = inp.mz; if (inp.keys.KeyW) mz = -1; if (inp.keys.KeyS) mz = 1; if (inp.keys.KeyA) mx = -1; if (inp.keys.KeyD) mx = 1;
    if (inp.keys.ArrowLeft) camYaw += rdt * 2; if (inp.keys.ArrowRight) camYaw -= rdt * 2;
    const mag = Math.min(1, Math.hypot(mx, mz));
    if (mode === 'play' && P.hp > 0 && !G.charging) {
      const spd = (7 + G.rank * 0.5) * (P.act === 'slash' ? 0.35 : 1);
      if (P.dash > 0) { P.dash -= dt; const s = 32 * dt; const nx = P.x + Math.sin(P.yaw) * s, nz = P.z + Math.cos(P.yaw) * s; C.area({ x: nx, z: nz, r: 2.2 }, 8 * mult(), 7, 'dash'); P.x = nx; P.z = nz; if (Math.random() < 0.7) C.burst(P.x, P.y + 1, P.z, G.look.aura, 4, 2); }
      else if (mag > 0.08) { const a = Math.atan2(mx, -mz) + camYaw + Math.PI; const vx = Math.sin(a) * spd * mag, vz = Math.cos(a) * spd * mag; P.x += vx * dt; P.z += vz * dt;
        if (camMode === 'shoulder' && !(P.act && P.act !== 'dash')) { let df = a - P.yaw; while (df > Math.PI) df -= 6.283; while (df < -Math.PI) df += 6.283; P.yaw += df * Math.min(1, dt * 12); } }
      if (camMode === 'eyes' && !P.act) P.yaw = camYaw + Math.PI;
      W.collide(P, 0.5);
      if (W.height(P.x, P.z) < -0.9) { P.x -= Math.sin(P.yaw) * 0.3; P.z -= Math.cos(P.yaw) * 0.3; }
    }
    P.move += ((mode === 'play' ? mag : 0) - P.move) * Math.min(1, rdt * 10);
    P.y = W.height(P.x, P.z);
    if (P.queue && P.queue.length && (!P.act || P.act === 'dash' || P.actT >= P.actDur * 0.55)) { G.fromQ = 1; action(P.queue.shift()); G.fromQ = 0; }
    if (P.act) { P.actT += dt; if (P.act === 'spin') rig.root.rotation.y = P.yaw + (P.actT / P.actDur) * Math.PI * 4; if (P.actT >= P.actDur) P.act = null; }
    for (const k in P.cd) P.cd[k] = Math.max(0, P.cd[k] - dt);
    P.inv = Math.max(0, P.inv - dt); P.hurt = Math.max(0, P.hurt - dt);
    if (mode === 'play' && C.active === 0 && P.hp < maxHp()) P.hp = Math.min(maxHp(), P.hp + maxHp() * 0.04 * dt);
    comboT -= dt; if (comboT <= 0 && combo) { if (combo >= 10) toastSoft(combo + ' combo', '+' + combo + ' bonus points'), addScore(combo); combo = 0; }
    // hero rig
    rig.root.position.set(P.x, P.y, P.z); if (P.act !== 'spin') rig.root.rotation.y = P.yaw;
    PR.poseAvatar(rig, { t, move: P.move, act: mode === 'med' ? 'med' : P.act, p: P.act ? P.actT / P.actDur : 0, step: P.step });
    const fp = camMode === 'eyes' && mode === 'play'; rig.root.visible = !fp; shadow.visible = !fp && !X.Q().shadow; auraRing.visible = !fp;
    { const hl = W.heroLight; hl.position.set(P.x, P.y + 1.6, P.z); const tgtI = (P.act ? 0.8 : 0.2) + (mode === 'med' ? 0.8 : 0) + G.rank * 0.1 + W.env.night * 0.8; hl.intensity += (tgtI - hl.intensity) * Math.min(1, rdt * 8); hl.distance = 10 + G.rank; }
    if (rig.weapon.userData.glow) rig.weapon.userData.glow.material.opacity = 0.25 + (P.act ? 0.5 : 0) + G.rank * 0.05;
    const asz = 2.4 + G.rank * 0.6 + Math.sin(t * 3) * 0.2; aura.scale.set(asz, asz * 1.4, 1); aura.position.set(P.x, P.y + 1.1, P.z); aura.material.opacity = 0.18 + G.rank * 0.04 + (mode === 'med' ? 0.3 : 0); aura.visible = !fp;
    auraRing.position.set(P.x, P.y + 0.06, P.z); auraRing.scale.setScalar(1 + G.rank * 0.18 + Math.sin(t * 2) * 0.05); auraRing.material.opacity = 0.25 + (save.light >= R().need ? 0.4 * (0.5 + Math.sin(t * 6) * 0.5) : 0);
    shadow.position.set(P.x, P.y + 0.04, P.z);
    if (mode === 'med' && Math.random() < 0.3) C.burst(P.x + (Math.random() - 0.5) * 6, P.y + Math.random() * 3, P.z + (Math.random() - 0.5) * 6, G.look.aura, 1, 0.5, true);
    // presents
    if (mode === 'play') for (const pr of W.presents) { if (pr.taken > 0) continue; if (Math.hypot(pr.x - P.x, pr.z - P.z) < 2.4) { pr.taken = 90; pr.g.visible = false; openPresent(pr); } }
    // world, combat, peers
    const others = N.party ? updPeers(rdt) : (peerRigs.size ? (G.clearPeers(), []) : []);
    if (mode !== 'title' && mode !== 'creator') C.update(dt, t, P, others); else C.update(dt * 0.2, t, P, null);
    if (C.absorb) { C.absorb = 0; aura.material.opacity += 0.2; }
    if (mission && mission.tick && !mission.over) mission.tick();
    updVillagers(dt);
    if (mode === 'play') roamSpawn();
    // music intensity
    if (!G.charging && slowT <= 0 && mode === 'play') { const nearN = C.attackers + (C.nearest ? 1 : 0); A.setIntensity(C.bosses.some(b => b.hp > 0 && b.st !== 'talk') || C.active > 80 ? 2 : nearN > 0 || C.active > 0 ? 1 : 0); }
    // camera
    updCamera(rdt);
    updTrail(rdt);
    W.update(rdt, t, cam, P, scene);
    X.render(scene, cam, t, W.look); X.perf(rdt);
    N.tick(now);
    hud(now, others);
  }
  function openPresent(pr) {
    A.sfx('pickup'); C.burst(pr.x, pr.y, pr.z, '#ffe08a', 40, 7); C.flashAt(pr.x, pr.y, pr.z, '#fff1c2', 6); addScore(10);
    const r = Math.random();
    if (r < 0.4) { const n = 6 + G.rank * 6; gainLight(n); toast('Present: Qi pearl', '+' + n + ' light, +10 points'); C.burst(pr.x, pr.y, pr.z, G.look.aura, 20, 4, true); }
    else if (r < 0.7) { P.hp = maxHp(); toast('Present: Spirit peach', 'Vitality restored, +10 points'); }
    else if (r < 0.88) { P.cd.super = 0; toast('Present: Thunder charm', 'Your dragon is ready, +10 points'); }
    else { addScore(40); toast('Present: Jade coin pouch', '+50 points'); }
  }
  function updVillagers(dt) {
    for (const v of G.villagers) {
      let danger = null, dd = 12; for (const e of C.enemies) { if (!e.on || e.dying) continue; const d = Math.hypot(e.x - v.x, e.z - v.z); if (d < dd) { dd = d; danger = e; } }
      if (danger && v.hp > 0) { const dx = v.x - danger.x, dz = v.z - danger.z, d = Math.hypot(dx, dz) + 1e-3; v.x += dx / d * 2.2 * dt; v.z += dz / d * 2.2 * dt; const hd = Math.hypot(v.x - v.hx, v.z - v.hz); if (hd > 10) { v.x = v.hx + (v.x - v.hx) / hd * 10; v.z = v.hz + (v.z - v.hz) / hd * 10; } v.yaw = Math.atan2(-dx, -dz); }
      else v.yaw = Math.atan2(P.x - v.x, P.z - v.z);
      v.rig.root.position.set(v.x, W.height(v.x, v.z), v.z); v.rig.root.rotation.y = v.yaw; v.rig.root.rotation.x = v.hp <= 0 ? 1.4 : 0;
      PR.poseAvatar(v.rig, { t: t + v.hx, move: 0, act: danger && v.hp > 0 ? 'cower' : null });
    }
  }
  function updCamera(dt) {
    const shk = shake > 0 ? shake : 0; shake = Math.max(0, shake - dt * 2);
    if (mode === 'title') { const a = t * 0.05; cam.position.set(Math.sin(a) * 60, 22, Math.cos(a) * 60 + 10); cam.lookAt(0, 6, 0); return; }
    if (mode === 'creator') { const f = innerWidth < 600 ? 1 : 0; cam.position.set(P.x + Math.sin(P.yaw) * 3.4 - (f ? 0 : 1.3) * Math.cos(P.yaw), P.y + 1.45 + f * 0.6, P.z + Math.cos(P.yaw) * 3.4 + (f ? 0 : 1.3) * Math.sin(P.yaw)); cam.lookAt(P.x - (f ? 0 : 0.8) * Math.cos(P.yaw), P.y + 1.15 - f * 0.5, P.z + (f ? 0 : 0.8) * Math.sin(P.yaw)); P.yaw += dt * 0.25; return; }
    if (mode === 'med') { const a = t * 0.12; cam.position.set(P.x + Math.sin(a) * 6, P.y + 2.6, P.z + Math.cos(a) * 6); cam.lookAt(P.x, P.y + 1, P.z); return; }
    superCam = Math.max(0, superCam - dt);
    if (camMode === 'eyes' && mode !== 'talk') {
      const hy = P.y + 1.68; cam.position.set(P.x + Math.sin(camYaw + Math.PI) * 0.12, hy, P.z + Math.cos(camYaw + Math.PI) * 0.12);
      fwd.set(Math.sin(camYaw + Math.PI) * Math.cos(camPitch * -1), Math.sin(-camPitch + 0.1), Math.cos(camYaw + Math.PI) * Math.cos(camPitch)); camTarget.copy(cam.position).add(fwd); cam.lookAt(camTarget);
    } else {
      const dist = 6.2 + superCam * 4 + (mode === 'talk' ? -1.4 : 0) + G.rank * 0.15 + Math.min(2, C.active * 0.02); const back = camYaw; const side = 0.85;
      camTarget.set(P.x, P.y + 1.55, P.z);
      const cx = P.x + Math.sin(back) * Math.cos(camPitch) * dist + Math.cos(back) * -side, cz = P.z + Math.cos(back) * Math.cos(camPitch) * dist - Math.sin(back) * -side;
      let cy = P.y + 1.7 + Math.sin(camPitch) * dist + superCam * 2; cy = Math.max(cy, W.height(cx, cz) + 0.6);
      cam.position.x += (cx - cam.position.x) * Math.min(1, dt * 12); cam.position.y += (cy - cam.position.y) * Math.min(1, dt * 12); cam.position.z += (cz - cam.position.z) * Math.min(1, dt * 12);
      cam.lookAt(camTarget.x + Math.cos(back) * -side * 0.6, camTarget.y, camTarget.z - Math.sin(back) * -side * 0.6);
    }
    if (shk) { cam.position.x += (Math.random() - 0.5) * shk; cam.position.y += (Math.random() - 0.5) * shk; }
  }
  let hudT = 0;
  function hud(now, others) {
    if (now - hudT < 100) return; hudT = now; if (mode !== 'play' && mode !== 'talk') return;
    const need = R().need; P.maxHp = maxHp();
    $('hRank').textContent = R().n + ' · ×' + R().m; $('hHp').style.width = Math.max(0, P.hp / P.maxHp * 100) + '%';
    const full = save.light >= need && G.rank < RANKS.length - 1; $('hLt').style.width = Math.min(100, save.light / need * 100) + '%'; $('hLtWrap').classList.toggle('full', full);
    $('hLtTxt').textContent = G.rank >= RANKS.length - 1 ? 'Ascended' : full ? 'Ready to break through' : 'Light ' + Math.floor(save.light) + ' / ' + need;
    $('bMed').classList.toggle('hide', !(full && !G.charging && canMeditate()));
    $('hScore').textContent = save.score; $('hRegion').textContent = W.env.region.name; $('hWeather').textContent = W.env.region.weather;
    $('combo').classList.toggle('hide', combo < 2); $('hCombo').textContent = combo;
    const b = C.bosses.find(x => x.hp > 0 && x.st !== 'talk'); if (b) $('bossHp').style.width = (b.hp / b.max * 100) + '%';
    [['bSpin', 'spin', 1.1], ['bBlast', 'blast', 1.4], ['bDash', 'dash', 0.9]].forEach(([id, k, m]) => $(id).querySelector('.cd').style.setProperty('--p', (P.cd[k] / m * 100) + '%'));
    if (!mission) mLine(C.reticleState === 'back' ? '<b>Back exposed</b> · Slash now for a Shadow Strike' : C.reticleState === 'counter' ? '<b>Winding up</b> · Slash now to counter' : '');
    if (Math.floor(now / 2000) !== Math.floor((now - 100) / 2000)) save_();
    const L = []; for (const v of G.villagers) if (v.name !== 'Villager') L.push({ x: v.x, y: W.height(v.x, v.z) + 2.1, z: v.z, text: v.name });
    for (const bb of C.bosses) if (bb.hp > 0) L.push({ x: bb.x, y: bb.y + 3.4, z: bb.z, text: bb.name });
    if (others) for (const o of others) L.push({ x: o.x, y: W.height(o.x, o.z) + 2.2, z: o.z, text: o.nm + (o.hp != null ? ' · ' + o.hp + '%' : '') });
    tags(L);
  }

  // ---------- boot ----------
  window.addEventListener('error', (e) => { const l = $('loadTxt'); if (l) l.textContent = 'Error: ' + e.message; });
  show('loading', false); show('title', true);
  N.init();
  requestAnimationFrame(frame);
})();
