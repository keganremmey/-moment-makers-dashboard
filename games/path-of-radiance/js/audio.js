/* Procedural score: guzheng, dizi, erhu, drone and taiko, with a rock layer for intense fights. Plus sound effects. */
(function () {
  const PR = (window.PR = window.PR || {});
  const A = (PR.audio = { intensity: 0, musicOn: true, ready: false });
  let ctx, master, music, sfx, revIn, dlyIn, noiseBuf, shaper, rockFilt;
  const L = {}; // layer gains
  const ROOT = 146.83; // D3
  const PENTA = [0, 3, 5, 7, 10]; // D F G A C
  const PROG = [0, -4, -2, -5]; // D, Bb, C, A
  const plucks = [];
  let rainG, windG, droneOsc = [], step = 0, bar = 0, nextT = 0, timer = null, intensity = 0, targetInt = 0;

  const semi = (s, oct) => ROOT * Math.pow(2, oct + s / 12);
  function deg(d) { const o = Math.floor(d / 5), i = ((d % 5) + 5) % 5; return PENTA[i] + 12 * o; }

  function ks(freq, dur) {
    const sr = ctx.sampleRate, n = Math.floor(sr * dur), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    const p = Math.max(2, Math.round(sr / freq)), r = new Float32Array(p);
    let lp = 0;
    for (let i = 0; i < p; i++) { lp = lp * 0.4 + (Math.random() * 2 - 1) * 0.6; r[i] = lp; }
    let k = 0; const dec = 0.9965;
    for (let i = 0; i < n; i++) {
      const nx = (k + 1) % p, v = (r[k] + r[nx]) * 0.5 * dec;
      d[i] = r[k] * (i < 60 ? i / 60 : 1); r[k] = v; k = nx;
    }
    const f = Math.min(3000, n); for (let i = n - f; i < n; i++) d[i] *= (n - i) / f;
    return b;
  }
  function impulse(sec) {
    const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
    return b;
  }

  A.init = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    music = ctx.createGain(); music.gain.value = 0.55; music.connect(master);
    sfx = ctx.createGain(); sfx.gain.value = 0.8; sfx.connect(master);
    const rev = ctx.createConvolver(); rev.buffer = impulse(3.2);
    revIn = ctx.createGain(); revIn.gain.value = 0.55; revIn.connect(rev); rev.connect(master);
    const dl = ctx.createDelay(1); dl.delayTime.value = 0.38; const fb = ctx.createGain(); fb.gain.value = 0.32;
    const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2400;
    dlyIn = ctx.createGain(); dlyIn.gain.value = 0.3; dlyIn.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(music); dlf.connect(revIn);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    ['calm', 'battle', 'rock', 'drone'].forEach(k => { L[k] = ctx.createGain(); L[k].gain.value = k === 'calm' || k === 'drone' ? 1 : 0; L[k].connect(music); });
    // distortion for guitar
    shaper = ctx.createWaveShaper(); const cv = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 9) * 0.8; }
    shaper.curve = cv; rockFilt = ctx.createBiquadFilter(); rockFilt.type = 'lowpass'; rockFilt.frequency.value = 2800;
    const cab = ctx.createBiquadFilter(); cab.type = 'peaking'; cab.frequency.value = 900; cab.gain.value = -4;
    shaper.connect(rockFilt); rockFilt.connect(cab); const gg = ctx.createGain(); gg.gain.value = 0.16; cab.connect(gg); gg.connect(L.rock);
    for (let i = 0; i <= 15; i++) plucks[i] = ks(semi(deg(i), 0), i < 5 ? 2.6 : 1.8);
    // drone
    [0, 7, 12].forEach((s, i) => {
      const o = ctx.createOscillator(); o.type = i === 2 ? 'sine' : 'triangle'; o.frequency.value = semi(s, -1); o.detune.value = (i - 1) * 6;
      const g = ctx.createGain(); g.gain.value = 0.05; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + i * 0.03; const lg = ctx.createGain(); lg.gain.value = 250; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
      o.connect(f); f.connect(g); g.connect(L.drone); g.connect(revIn); o.start(); droneOsc.push(o);
    });
    // weather beds
    const mk = (type, fr) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = fr; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(master); s.start(); return g; };
    rainG = mk('highpass', 1800); windG = mk('lowpass', 420);
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(tick, 25);
    A.ready = true;
  };

  A.setMusic = function (on) { A.musicOn = on; if (music) music.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.3); };
  A.setIntensity = function (i) { targetInt = i; };
  A.setWeather = function (rain, wind) {
    if (!ctx) return; rainG.gain.setTargetAtTime(rain * 0.09, ctx.currentTime, 0.8); windG.gain.setTargetAtTime(wind * 0.12, ctx.currentTime, 0.8);
  };
  A.duck = function (amt, dur) { if (!ctx) return; const t = ctx.currentTime; music.gain.cancelScheduledValues(t); music.gain.setValueAtTime(music.gain.value, t); music.gain.linearRampToValueAtTime(A.musicOn ? 0.55 * amt : 0, t + 0.05); music.gain.setTargetAtTime(A.musicOn ? 0.55 : 0, t + dur, 0.5); };

  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function pluck(d, t, vol, pan) {
    const i = Math.max(0, Math.min(15, d)); const s = ctx.createBufferSource(); s.buffer = plucks[i];
    s.playbackRate.value = 1;
    const g = ctx.createGain(); g.gain.value = vol; const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan || 0; s.connect(p); p.connect(g); } else s.connect(g);
    g.connect(intensity >= 1 ? L.battle : L.calm); g.connect(dlyIn); g.connect(revIn); s.start(t);
  }
  function flute(freq, t, dur, vol, layer, kind) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = kind === 'erhu' ? 'sawtooth' : 'triangle'; o2.type = 'sine'; o.frequency.value = freq; o2.frequency.value = freq * 2;
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = kind === 'erhu' ? 6 : 5; vg.gain.value = freq * (kind === 'erhu' ? 0.018 : 0.008);
    vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    f.type = kind === 'erhu' ? 'bandpass' : 'lowpass'; f.frequency.value = kind === 'erhu' ? 1300 : 2600; f.Q.value = kind === 'erhu' ? 1.2 : 0.7;
    const g2 = ctx.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(f); o.connect(f); f.connect(g);
    // slide in
    o.frequency.setValueAtTime(freq * (kind === 'erhu' ? 0.94 : 0.985), t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.09); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(layer); g.connect(revIn);
    if (kind !== 'erhu') { const n = ctx.createBufferSource(); n.buffer = noiseBuf; const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = freq * 2; nf.Q.value = 3; const ng = ctx.createGain(); env(ng, t, 0.05, vol * 0.25, dur); n.connect(nf); nf.connect(ng); ng.connect(layer); n.start(t); n.stop(t + dur + 0.1); }
    [o, o2, vib].forEach(x => { x.start(t); x.stop(t + dur + 0.05); });
  }
  function taiko(t, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.35);
    env(g, t, 0.005, vol, 0.6); o.connect(g); g.connect(L.battle); g.connect(revIn); o.start(t); o.stop(t + 0.7);
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; const ng = ctx.createGain(); env(ng, t, 0.002, vol * 0.5, 0.12); n.connect(f); f.connect(ng); ng.connect(L.battle); n.start(t); n.stop(t + 0.2);
  }
  function kick(t, v) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); env(g, t, 0.002, v, 0.28); o.connect(g); g.connect(L.rock); o.start(t); o.stop(t + 0.35); }
  function snare(t, v) {
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8; const g = ctx.createGain(); env(g, t, 0.002, v, 0.18); n.connect(f); f.connect(g); g.connect(L.rock); g.connect(revIn); n.start(t); n.stop(t + 0.25);
    const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 190; env(og, t, 0.002, v * 0.6, 0.09); o.connect(og); og.connect(L.rock); o.start(t); o.stop(t + 0.12);
  }
  function hat(t, v) { const n = ctx.createBufferSource(); n.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ctx.createGain(); env(g, t, 0.001, v, 0.05); n.connect(f); f.connect(g); g.connect(L.rock); n.start(t, Math.random()); n.stop(t + 0.08); }
  function guitar(rootSemi, t, dur, v) {
    const g = ctx.createGain(); env(g, t, 0.004, v, dur); g.connect(shaper);
    [0, 7, 12].forEach((s, i) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = semi(rootSemi + s, -1); o.detune.value = (i - 1) * 7; o.connect(g); o.start(t); o.stop(t + dur + 0.05); });
  }
  function bass(rootSemi, t, dur, v) { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = semi(rootSemi, -2); f.type = 'lowpass'; f.frequency.value = 380; env(g, t, 0.005, v, dur); o.connect(f); f.connect(g); g.connect(L.rock); o.start(t); o.stop(t + dur + 0.05); }

  function scaleNear(rootSemi, octDeg) { // choose a pentatonic degree that is near the chord root
    const r = ((rootSemi % 12) + 12) % 12; let best = 0, bd = 99;
    for (let i = 0; i < 5; i++) { const dd = Math.abs(PENTA[i] - r); if (dd < bd) { bd = dd; best = i; } }
    return best + octDeg;
  }
  let melDeg = 7, gliss = 0;
  function tick() {
    if (!ctx) return;
    while (nextT < ctx.currentTime + 0.12) { schedule(nextT); const bpm = intensity === 0 ? 76 : intensity === 1 ? 120 : 140; nextT += 60 / bpm / 4; step = (step + 1) % 16; if (step === 0) bar++; }
  }
  function schedule(t) {
    if (step === 0) {
      if (targetInt !== intensity) {
        intensity = targetInt; const now = ctx.currentTime;
        L.calm.gain.setTargetAtTime(intensity === 0 ? 1 : 0.35, now, 0.6);
        L.battle.gain.setTargetAtTime(intensity >= 1 ? 1 : 0, now, 0.5);
        L.rock.gain.setTargetAtTime(intensity >= 2 ? 1 : 0, now, 0.3);
        L.drone.gain.setTargetAtTime(intensity === 0 ? 1 : 0.5, now, 1);
      }
      const root = PROG[Math.floor(bar / (intensity === 0 ? 2 : 1)) % 4];
      droneOsc.forEach((o, i) => o.frequency.setTargetAtTime(semi(root + [0, 7, 12][i], -1), t, 0.4));
      if (bar % 8 === 7 && intensity === 0) gliss = 1;
    }
    if (!A.musicOn) return;
    const root = PROG[Math.floor(bar / (intensity === 0 ? 2 : 1)) % 4];
    const base = scaleNear(root, 5);
    if (intensity === 0) {
      if (gliss && step >= 8) { pluck(base + (step - 8), t, 0.32, 0.3); if (step === 15) gliss = 0; }
      else if ([0, 3, 6, 10, 12].includes(step) && Math.random() < 0.8) {
        const d = base + [0, 2, 4, 1, 3][Math.floor(Math.random() * 5)] + (step === 0 ? -5 : 0);
        pluck(d, t, step === 0 ? 0.55 : 0.36, (Math.random() - 0.5) * 0.8);
      }
      if ((step === 0 || step === 8) && Math.random() < 0.55) {
        melDeg = Math.max(6, Math.min(13, melDeg + [-2, -1, 1, 2, 0][Math.floor(Math.random() * 5)]));
        flute(semi(deg(melDeg), 1), t, (60 / 76) * (step === 0 ? 3 : 1.6), 0.07, L.calm, 'dizi');
      }
    } else {
      if (step % 2 === 0 && Math.random() < 0.75) pluck(base + [0, 2, 4, 2, 5, 4, 2, 1][(step / 2) % 8], t, 0.3, step % 4 ? -0.4 : 0.4);
      if ([0, 3, 6, 8, 11, 12, 14].includes(step)) taiko(t, step === 0 || step === 8 ? 0.7 : 0.35);
      if (step % 4 === 0 && Math.random() < 0.7) {
        melDeg = Math.max(5, Math.min(12, melDeg + [-1, 1, 2, -2, 0][Math.floor(Math.random() * 5)]));
        flute(semi(deg(melDeg), 0), t, (60 / 120) * (Math.random() < 0.4 ? 2 : 1), 0.06, L.battle, 'erhu');
      }
      if (intensity >= 2) {
        if (step === 0 || step === 8 || step === 10) kick(t, 0.8);
        if (step === 4 || step === 12) snare(t, 0.5);
        if (step % 2 === 0) hat(t, 0.12);
        if (step === 0) guitar(root, t, 0.5, 0.9);
        else if (step % 2 === 0) guitar(root, t, 0.1, 0.55);
        if (step % 2 === 0) bass(root, t, 0.18, 0.35);
      }
    }
  }

  // ---------- SFX ----------
  function noiseHit(t, type, f0, f1, dur, vol, q) {
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q || 1.2;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); env(g, t, 0.01, vol, dur); n.connect(f); f.connect(g); g.connect(sfx); g.connect(revIn); n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }
  function tone(t, type, f0, f1, dur, vol, dest) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.005, vol, dur); o.connect(g); g.connect(dest || sfx); g.connect(revIn); o.start(t); o.stop(t + dur + 0.05);
  }
  let lastKill = 0;
  A.sfx = function (name, x) {
    if (!ctx) return; const t = ctx.currentTime;
    switch (name) {
      case 'slash': noiseHit(t, 'bandpass', 5000 + Math.random() * 2000, 700, 0.16, 0.5, 2); break;
      case 'spin': noiseHit(t, 'bandpass', 800, 5000, 0.45, 0.45, 1.5); noiseHit(t + 0.2, 'bandpass', 5000, 900, 0.3, 0.35, 1.5); break;
      case 'dash': noiseHit(t, 'lowpass', 3000, 300, 0.25, 0.5, 0.7); break;
      case 'blast': tone(t, 'sine', 300, 1400, 0.25, 0.3); tone(t, 'triangle', 600, 2400, 0.3, 0.14); noiseHit(t, 'highpass', 3000, 9000, 0.3, 0.2); break;
      case 'boom': tone(t, 'sine', 120, 30, 0.6, 0.6); noiseHit(t, 'lowpass', 2000, 100, 0.6, 0.5, 0.5); break;
      case 'hit': tone(t, 'square', 220, 90, 0.07, 0.08); noiseHit(t, 'lowpass', 1600, 400, 0.08, 0.25); break;
      case 'kill': { if (t - lastKill < 0.035) return; lastKill = t; const d = 10 + Math.floor(Math.random() * 6); tone(t, 'sine', semi(deg(d), 0), semi(deg(d), 0), 0.5, 0.09); tone(t, 'sine', semi(deg(d), 1), semi(deg(d), 1), 0.3, 0.03); break; }
      case 'special': tone(t, 'sine', 523, 523, 0.25, 0.15); tone(t + 0.07, 'sine', 784, 784, 0.35, 0.15); tone(t + 0.14, 'sine', 1046, 1046, 0.5, 0.15); break;
      case 'pickup': [0, 2, 4, 7].forEach((d, i) => tone(t + i * 0.07, 'triangle', semi(deg(d + 8), 0), semi(deg(d + 8), 0), 0.4, 0.12)); break;
      case 'tick': tone(t, 'sine', 1200, 1200, 0.08, 0.15); break;
      case 'good': tone(t, 'triangle', 880, 880, 0.2, 0.2); tone(t, 'sine', 1320, 1320, 0.3, 0.12); break;
      case 'miss': tone(t, 'sawtooth', 200, 120, 0.25, 0.1); break;
      case 'gong': { [1, 1.48, 2.02, 2.73, 3.6].forEach((m, i) => tone(t, 'sine', 110 * m, 108 * m, 3.5 - i * 0.4, 0.22 / (i + 1))); noiseHit(t, 'lowpass', 900, 80, 1.2, 0.3, 0.5); break; }
      case 'super': A.sfx('gong'); tone(t, 'sawtooth', 55, 55, 2.2, 0.3); noiseHit(t + 0.2, 'lowpass', 6000, 60, 2.4, 0.7, 0.4); A.duck(0.3, 1.5); break;
      case 'thunder': noiseHit(t, 'lowpass', 4000, 60, 1.6, 0.6 * (x || 1), 0.3); tone(t, 'sine', 70, 30, 1.4, 0.3 * (x || 1)); break;
      case 'hurt': tone(t, 'sawtooth', 300, 120, 0.18, 0.1); break;
      case 'rankup': A.sfx('gong'); [0, 2, 4, 5, 7, 9, 10].forEach((d, i) => tone(t + 0.3 + i * 0.09, 'triangle', semi(deg(d + 5), 0), semi(deg(d + 5), 0), 1.2, 0.1)); break;
      case 'breathIn': noiseHit(t, 'bandpass', 300, 900, 3.6, 0.06, 0.6); break;
      case 'breathOut': noiseHit(t, 'bandpass', 900, 250, 3.6, 0.06, 0.6); break;
    }
  };
})();
