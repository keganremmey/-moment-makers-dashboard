/* Character builder: hero, friends, villagers, rivals. Feet at y=0, faces +z. */
(function () {
  const PR = (window.PR = window.PR || {});
  const T = THREE;
  PR.OPTS = {
    skin: ['#f6d3b3', '#e8b98f', '#c98d5e', '#9c6440', '#6b4128', '#f1c9a5'],
    hair: [['topknot', 'Topknot'], ['long', 'Flowing'], ['short', 'Short'], ['wild', 'Wild'], ['tail', 'High tail'], ['bald', 'Shaved']],
    hairColor: ['#151515', '#3b2416', '#6e4424', '#b9b9c4', '#e8e8f0', '#7d1d22', '#2f3d6e'],
    outfit: [['azure', 'Azure robe'], ['crimson', 'Crimson warrior'], ['shadow', 'Shadow wanderer'], ['jade', 'Jade sage'], ['white', 'White lotus'], ['gold', 'Golden emperor']],
    weapon: [['jian', 'Straight sword'], ['dao', 'Broadsword'], ['twin', 'Twin blades'], ['glaive', 'Glaive']],
    aura: ['#f5cc63', '#46e0b8', '#7fb7ff', '#c78bff', '#ff6b5a', '#ffffff']
  };
  const OUT = {
    azure: { robe: '#2e6fd0', trim: '#e9e3c8', sash: '#f5cc63', pants: '#1c2c4c', pads: false, cloak: false, sleeves: 1.25 },
    crimson: { robe: '#a3242a', trim: '#1a1a1a', sash: '#f5cc63', pants: '#2a1010', pads: true, cloak: false, sleeves: 1 },
    shadow: { robe: '#24242c', trim: '#5c5c70', sash: '#8a2be2', pants: '#141418', pads: false, cloak: true, sleeves: 1 },
    jade: { robe: '#2f9c7c', trim: '#f2efe2', sash: '#e5483a', pants: '#1c4036', pads: false, cloak: false, sleeves: 1.5 },
    white: { robe: '#ecebe6', trim: '#c9a45a', sash: '#7fb7ff', pants: '#c8c8cf', pads: false, cloak: true, sleeves: 1.45 },
    gold: { robe: '#d7a636', trim: '#6b1414', sash: '#6b1414', pants: '#3b2a10', pads: true, cloak: true, sleeves: 1.2 }
  };
  PR.defaultLook = () => ({ name: 'Wanderer', skin: '#e8b98f', hair: 'topknot', hairColor: '#151515', outfit: 'azure', weapon: 'jian', aura: '#f5cc63', face: null });

  const M = (c, o) => new T.MeshLambertMaterial(Object.assign({ color: c }, o || {}));
  const S = (c) => new T.MeshPhongMaterial({ color: c, shininess: 90, specular: 0xffffff });
  function mesh(g, m, x, y, z) { const o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); return o; }

  function weapon(kind, aura) {
    const g = new T.Group(); const steel = S('#dfe7f2'); const gold = M('#c9a14a'); const wrap = M('#3a1a14');
    const glow = new T.MeshBasicMaterial({ color: aura, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false });
    if (kind === 'glaive') {
      g.add(mesh(new T.CylinderGeometry(0.025, 0.025, 1.9, 6), wrap, 0, 0.35, 0));
      const b = mesh(new T.BoxGeometry(0.1, 0.55, 0.02), steel, 0.03, 1.5, 0); b.rotation.z = -0.15; g.add(b);
      g.add(mesh(new T.BoxGeometry(0.22, 0.05, 0.06), gold, 0, 1.23, 0));
      const gl = mesh(new T.BoxGeometry(0.2, 0.7, 0.04), glow, 0.03, 1.5, 0); g.add(gl); g.userData.glow = gl;
    } else {
      const wide = kind === 'dao';
      g.add(mesh(new T.CylinderGeometry(0.025, 0.025, 0.24, 6), wrap, 0, -0.02, 0));
      g.add(mesh(new T.BoxGeometry(0.2, 0.035, 0.07), gold, 0, 0.11, 0));
      const blade = mesh(new T.BoxGeometry(wide ? 0.09 : 0.05, 0.9, 0.014), steel, wide ? 0.015 : 0, 0.58, 0); g.add(blade);
      const tip = mesh(new T.ConeGeometry(wide ? 0.06 : 0.035, 0.12, 4), steel, 0, 1.08, 0); tip.scale.z = 0.3; g.add(tip);
      const gl = mesh(new T.BoxGeometry(wide ? 0.18 : 0.13, 1.0, 0.03), glow, 0, 0.6, 0); g.add(gl); g.userData.glow = gl;
    }
    return g;
  }

  function hairMesh(style, color, root) {
    const m = M(color); const g = new T.Group();
    if (style === 'bald') return g;
    const cap = mesh(new T.SphereGeometry(0.182, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), m, 0, 0.015, -0.01); g.add(cap);
    if (style === 'topknot') { g.add(mesh(new T.SphereGeometry(0.075, 10, 8), m, 0, 0.2, -0.03)); g.add(mesh(new T.CylinderGeometry(0.05, 0.05, 0.03, 10), M('#c9a14a'), 0, 0.16, -0.03)); }
    if (style === 'long') { const b = mesh(new T.BoxGeometry(0.32, 0.55, 0.08), m, 0, -0.2, -0.14); b.rotation.x = 0.12; g.add(b); g.userData.flow = b; }
    if (style === 'tail') { g.add(mesh(new T.SphereGeometry(0.06, 8, 6), m, 0, 0.12, -0.15)); const t = mesh(new T.ConeGeometry(0.07, 0.6, 8), m, 0, -0.15, -0.22); t.rotation.x = Math.PI + 0.35; g.add(t); g.userData.flow = t; }
    if (style === 'wild') for (let i = 0; i < 9; i++) { const c = mesh(new T.ConeGeometry(0.06, 0.2, 5), m); const a = (i / 9) * Math.PI * 2; c.position.set(Math.sin(a) * 0.12, 0.1, Math.cos(a) * 0.12 - 0.03); c.rotation.set(Math.cos(a) * -0.9, 0, Math.sin(a) * 0.9); g.add(c); }
    if (style === 'short') g.add(mesh(new T.BoxGeometry(0.3, 0.06, 0.1), m, 0, 0.09, 0.12));
    return g;
  }

  PR.faceTexture = function (img) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const s = Math.min(img.width, img.height); x.save(); x.beginPath(); x.arc(128, 128, 128, 0, Math.PI * 2); x.clip();
    x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256); x.restore();
    return c.toDataURL('image/jpeg', 0.85);
  };

  PR.buildProcAvatar = function (look, opt) {
    opt = opt || {}; look = Object.assign(PR.defaultLook(), look || {});
    const o = OUT[look.outfit] || OUT.azure; const skin = M(look.skin); const robe = M(o.robe); const trim = M(o.trim); const pants = M(o.pants); const sash = M(o.sash);
    const root = new T.Group(); const rig = { root, look };
    const hips = new T.Group(); hips.position.y = 0.95; root.add(hips); rig.hips = hips;
    // legs
    ['L', 'R'].forEach((s, i) => {
      const leg = new T.Group(); leg.position.set(i ? -0.11 : 0.11, 0, 0); hips.add(leg);
      leg.add(mesh(new T.CylinderGeometry(0.085, 0.07, 0.82, 8), pants, 0, -0.42, 0));
      leg.add(mesh(new T.BoxGeometry(0.13, 0.1, 0.25), M('#1b1410'), 0, -0.87, 0.05));
      rig['leg' + s] = leg;
    });
    const skirt = mesh(new T.CylinderGeometry(0.25, 0.38 * (o.sleeves > 1.3 ? 1.15 : 1), 0.62, 12, 1, true), robe, 0, -0.3, 0); skirt.material.side = T.DoubleSide; hips.add(skirt); rig.skirt = skirt;
    const chest = new T.Group(); hips.add(chest); rig.chest = chest;
    chest.add(mesh(new T.CylinderGeometry(0.25, 0.21, 0.58, 12), robe, 0, 0.29, 0));
    chest.add(mesh(new T.TorusGeometry(0.22, 0.04, 6, 16), sash, 0, 0.04, 0)).rotation.x = Math.PI / 2;
    const v = mesh(new T.BoxGeometry(0.06, 0.4, 0.02), trim, 0, 0.36, 0.22); v.rotation.z = 0.0; chest.add(v);
    const collar = mesh(new T.TorusGeometry(0.13, 0.035, 6, 14), trim, 0, 0.56, 0.02); collar.rotation.x = Math.PI / 2; chest.add(collar);
    if (o.pads) [1, -1].forEach(sx => { const p = mesh(new T.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M(o.trim === '#1a1a1a' ? '#3a3a3a' : o.trim), sx * 0.3, 0.52, 0); p.scale.set(1.1, 0.6, 1); chest.add(p); });
    if (o.cloak) { const cl = mesh(new T.PlaneGeometry(0.55, 1.1, 1, 6), new T.MeshLambertMaterial({ color: o.trim, side: T.DoubleSide }), 0, 0.0, -0.24); cl.rotation.x = 0.12; chest.add(cl); rig.cloak = cl; }
    // head
    const neck = new T.Group(); neck.position.y = 0.6; chest.add(neck); rig.neck = neck;
    neck.add(mesh(new T.CylinderGeometry(0.06, 0.07, 0.12, 8), skin, 0, 0.04, 0));
    const head = new T.Group(); head.position.y = 0.24; neck.add(head); rig.head = head;
    head.add(mesh(new T.SphereGeometry(0.17, 16, 12), skin)).scale.set(0.95, 1.08, 1);
    if (look.face) {
      const tex = new T.TextureLoader().load(look.face);
      const f = mesh(new T.CircleGeometry(0.145, 24), new T.MeshBasicMaterial({ map: tex }), 0, -0.01, 0.168); head.add(f); rig.face = f;
    } else {
      const eye = M('#1a1208'); [1, -1].forEach(s => { head.add(mesh(new T.SphereGeometry(0.022, 6, 6), eye, s * 0.06, 0.02, 0.155)); const b = mesh(new T.BoxGeometry(0.06, 0.012, 0.01), M(look.hairColor), s * 0.06, 0.07, 0.16); b.rotation.z = s * -0.15; head.add(b); });
      head.add(mesh(new T.BoxGeometry(0.05, 0.01, 0.01), M('#8a4a3a'), 0, -0.07, 0.16));
    }
    const hair = hairMesh(look.hair, look.hairColor); head.add(hair); rig.hair = hair;
    // arms
    ['L', 'R'].forEach((s, i) => {
      const arm = new T.Group(); arm.position.set(i ? -0.31 : 0.31, 0.5, 0); chest.add(arm);
      const sl = mesh(new T.CylinderGeometry(0.075, 0.075 * o.sleeves * 1.2, 0.36, 8), robe, 0, -0.18, 0); arm.add(sl);
      const fore = new T.Group(); fore.position.y = -0.34; arm.add(fore);
      fore.add(mesh(new T.CylinderGeometry(0.065 * o.sleeves, 0.07 * o.sleeves, 0.3, 8), robe, 0, -0.13, 0));
      const hand = mesh(new T.SphereGeometry(0.055, 8, 6), skin, 0, -0.3, 0); fore.add(hand);
      rig['arm' + s] = arm; rig['fore' + s] = fore; rig['hand' + s] = hand;
    });
    const wR = weapon(look.weapon === 'twin' ? 'jian' : look.weapon, look.aura); wR.position.set(0, -0.3, 0); wR.rotation.x = Math.PI / 2; rig.foreR.add(wR); rig.weapon = wR;
    if (look.weapon === 'twin') { const wL = weapon('jian', look.aura); wL.position.set(0, -0.3, 0); wL.rotation.x = Math.PI / 2; rig.foreL.add(wL); rig.weapon2 = wL; }
    if (opt.noWeapon) { rig.weapon.visible = false; if (rig.weapon2) rig.weapon2.visible = false; }
    if (opt.scale) root.scale.setScalar(opt.scale);
    root.traverse(m => { if (m.isMesh) m.userData.av = true; });
    return rig;
  };

  // pose: {move:0..1, t, act:'slash'|'spin'|'blast'|'dash'|'med'|'hurt'|null, p:0..1, step:0..2, fp:bool}
  PR.poseProcAvatar = function (rig, s) {
    const t = s.t, mv = s.move || 0, ph = t * 9;
    const sw = Math.sin(ph) * 0.75 * mv;
    rig.legL.rotation.set(sw, 0, 0); rig.legR.rotation.set(-sw, 0, 0);
    rig.armL.rotation.set(-sw * 0.8, 0, 0.12); rig.armR.rotation.set(sw * 0.8 - 0.3, 0, -0.12);
    rig.foreL.rotation.set(-0.3, 0, 0); rig.foreR.rotation.set(-0.5, 0, 0);
    rig.hips.position.y = 0.95 + Math.abs(Math.cos(ph)) * 0.05 * mv + Math.sin(t * 2) * 0.008;
    rig.chest.rotation.set(0.08 * mv, 0, 0); rig.hips.rotation.set(0, 0, 0);
    rig.head.rotation.set(0, 0, 0);
    if (rig.hair.userData.flow) rig.hair.userData.flow.rotation.x = (rig.look.hair === 'tail' ? Math.PI + 0.35 : 0.12) + mv * 0.5 + Math.sin(t * 3) * 0.05;
    if (rig.cloak) rig.cloak.rotation.x = 0.12 + mv * 0.6 + Math.sin(t * 4) * 0.05;
    const p = s.p || 0;
    switch (s.act) {
      case 'slash': {
        const k = s.step || 0, e = Math.sin(Math.min(1, p * 1.4) * Math.PI / 2);
        if (k === 0) { rig.armR.rotation.set(-1.4, 0, -1.6 + e * 2.8); rig.chest.rotation.y = 0.6 - e * 1.2; }
        else if (k === 1) { rig.armR.rotation.set(-1.4, 0, 1.4 - e * 2.8); rig.chest.rotation.y = -0.6 + e * 1.2; }
        else { rig.armR.rotation.set(-2.9 + e * 2.6, 0, -0.1); rig.chest.rotation.x = -0.2 + e * 0.5; }
        rig.foreR.rotation.x = -0.2; if (rig.weapon2) { rig.armL.rotation.set(-1.2, 0, 1.2 - e * 2); }
        break;
      }
      case 'spin': rig.armR.rotation.set(-1.5, 0, -1.4); rig.armL.rotation.set(-1.5, 0, 1.4); rig.chest.rotation.x = 0.2; break;
      case 'blast': rig.armR.rotation.set(-1.55, 0, 0.25); rig.armL.rotation.set(-1.55, 0, -0.25); rig.foreR.rotation.x = 0; rig.foreL.rotation.x = 0; rig.chest.rotation.x = -0.1; break;
      case 'dash': rig.chest.rotation.x = 0.55; rig.armR.rotation.set(1.1, 0, -0.3); rig.armL.rotation.set(1.1, 0, 0.3); rig.legL.rotation.x = -0.5; rig.legR.rotation.x = 0.6; break;
      case 'med': rig.hips.position.y = 0.32 + Math.sin(t * 1.2) * 0.02; rig.legL.rotation.set(-1.45, 0, -1.1); rig.legR.rotation.set(-1.45, 0, 1.1);
        rig.armL.rotation.set(-0.5, 0, 0.35); rig.armR.rotation.set(-0.5, 0, -0.35); rig.foreL.rotation.set(-1.3, 0, 0); rig.foreR.rotation.set(-1.3, 0, 0); break;
      case 'hurt': rig.chest.rotation.x = -0.4; break;
      case 'super': rig.armR.rotation.set(-3.0, 0, 0); rig.armL.rotation.set(-2.6, 0, 0.4); rig.chest.rotation.x = -0.25; rig.head.rotation.x = -0.4; break;
      case 'taunt': rig.armR.rotation.set(-1.2, 0, -0.5 + Math.sin(t * 6) * 0.4); rig.foreR.rotation.x = -1.2; break;
      case 'windup': rig.armR.rotation.set(-2.9, 0, -0.1); break;
      case 'cower': rig.chest.rotation.x = 0.5; rig.armL.rotation.set(-2, 0, 0.6); rig.armR.rotation.set(-2, 0, -0.6); break;
    }
  };
  PR.AV = { weapon, hairMesh, OUT };
})();
