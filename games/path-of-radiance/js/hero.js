/* Skinned, animated characters built on a rigged human model. Same rig interface as the procedural avatar, which stays as a fallback. */
(function () {
  const PR = (window.PR = window.PR || {});
  const T = THREE;
  const lin = (h) => new T.Color(h).convertSRGBToLinear();
  const B = 'mixamorig';
  let base = null; // prepared once: zone + bind attributes on the shared geometry

  // which part of the outfit each vertex belongs to, from its strongest bone
  function zoneOf(name) {
    if (/Hand|Head|Neck|Eye/.test(name)) return 0;           // skin
    if (/ForeArm/.test(name)) return 1;                       // sleeve
    if (/Arm|Shoulder/.test(name)) return 1;
    if (/Spine/.test(name)) return 2;                         // torso
    if (/Hips/.test(name)) return 3;                          // waist and seat
    if (/UpLeg/.test(name)) return 3;
    if (/Leg/.test(name)) return 4;                           // trousers
    return 5;                                                 // boots
  }
  function prepare() {
    if (base) return base; const g = PR.gfx.xbot; if (!g) return null;
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => {
      if (!o.isSkinnedMesh || o.geometry.attributes.zone) return;
      const geo = o.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, pos = geo.attributes.position, n = pos.count;
      const zone = new Float32Array(n), bp = new Float32Array(n * 3), v = new T.Vector3();
      for (let i = 0; i < n; i++) {
        let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.array[i * sw.itemSize + k]; if (w > bw) { bw = w; bi = si.array[i * si.itemSize + k]; } }
        zone[i] = zoneOf(o.skeleton.bones[bi].name);
        v.fromBufferAttribute(pos, i); bp[i * 3] = v.x; bp[i * 3 + 1] = v.y; bp[i * 3 + 2] = v.z;
      }
      geo.setAttribute('zone', new T.BufferAttribute(zone, 1)); geo.setAttribute('bpos', new T.BufferAttribute(bp, 3));
    });
    base = { gltf: g, clips: {} }; g.animations.forEach(c => base.clips[c.name] = c);
    return base;
  }

  // painted face with alpha, wrapped on the front of the head
  function faceCanvas(look) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const hair = look.hairColor || '#151515';
    [-1, 1].forEach(s => {
      const ex = 128 + s * 34, ey = 118;
      x.fillStyle = 'rgba(40,20,10,.25)'; x.beginPath(); x.ellipse(ex, ey + 2, 20, 11, 0, 0, 6.28); x.fill();
      x.fillStyle = '#f4efe8'; x.beginPath(); x.moveTo(ex - 17, ey); x.quadraticCurveTo(ex, ey - 13, ex + 17, ey - 1); x.quadraticCurveTo(ex, ey + 9, ex - 17, ey); x.fill();
      x.fillStyle = '#3a2416'; x.beginPath(); x.arc(ex + s * -1, ey - 1, 7.5, 0, 6.28); x.fill();
      x.fillStyle = '#0b0705'; x.beginPath(); x.arc(ex + s * -1, ey - 1, 3.8, 0, 6.28); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(ex + 2, ey - 4, 1.8, 0, 6.28); x.fill();
      x.strokeStyle = '#1a0f08'; x.lineWidth = 3; x.beginPath(); x.moveTo(ex - 18, ey); x.quadraticCurveTo(ex, ey - 15, ex + 18, ey - 2); x.stroke();
      x.strokeStyle = hair; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(ex - s * 16, ey - 22); x.quadraticCurveTo(ex, ey - 30 - (s > 0 ? 0 : 0), ex + s * 20, ey - 24 + 3); x.stroke();
    });
    x.strokeStyle = 'rgba(90,45,30,.35)'; x.lineWidth = 3; x.beginPath(); x.moveTo(128, 128); x.lineTo(124, 160); x.quadraticCurveTo(128, 166, 134, 162); x.stroke();
    x.strokeStyle = '#8a3f33'; x.lineWidth = 4; x.beginPath(); x.moveTo(110, 184); x.quadraticCurveTo(128, 192, 146, 184); x.stroke();
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  function photoCanvas(dataUrl) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    const img = new Image(); img.onload = () => { const g = x.createRadialGradient(128, 128, 70, 128, 128, 126); x.drawImage(img, 0, 0, 256, 256); x.globalCompositeOperation = 'destination-in'; g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); t.needsUpdate = true; }; img.src = dataUrl;
    return t;
  }

  function bodyMaterial(look, o) {
    const fab = PR.gfx.tex.fabric_n; let nm = null; if (fab) { nm = fab.clone(); nm.needsUpdate = true; nm.repeat.set(6, 6); }
    const m = new T.MeshStandardMaterial({ skinning: true, color: '#fff', roughness: 0.8, metalness: 0, normalMap: nm, normalScale: new T.Vector2(0.7, 0.7), envMapIntensity: 0.45 });
    const U = { cSkin: { value: lin(look.skin) }, cRobe: { value: lin(o.robe) }, cTrim: { value: lin(o.trim) }, cSash: { value: lin(o.sash) }, cPants: { value: lin(o.pants) }, cBoot: { value: lin('#2a1d16') }, longRobe: { value: o.sleeves > 1.2 ? 1 : 0 }, hit: { value: 0 } };
    m.userData.U = U;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute float zone;attribute vec3 bpos;varying float vZone;varying vec3 vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone=zone;vB=bpos;');
      sh.fragmentShader = 'uniform vec3 cSkin,cRobe,cTrim,cSash,cPants,cBoot;uniform float longRobe,hit;varying float vZone;varying vec3 vB;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `
          float z=floor(vZone+0.5); vec3 col=cRobe; float rough=0.82; float cloth=1.0;
          if(z<0.5){col=cSkin;rough=0.5;cloth=0.0;}
          else if(z<1.5){col=cRobe; float ax=abs(vB.x); if(ax>0.56&&ax<0.62)col=cTrim; if(ax>0.62)col=cRobe*0.85;}
          else if(z<2.5){col=cRobe; float ax=abs(vB.x);
            if(vB.z>0.0&&vB.y>1.18){float vline=abs(ax-(1.52-vB.y)*0.62); if(vline<0.022)col=cTrim; if(vB.y>1.42&&ax<0.09)col=cTrim;}
            if(vB.y<1.17){col=cSash;rough=0.6;} }
          else if(z<3.5){col=vB.y>0.98?cSash:(longRobe>0.5||vB.y>0.86?cRobe:cPants); if(vB.y>0.98)rough=0.6;}
          else if(z<4.5){col=cPants; if(vB.y<0.22){col=cBoot;rough=0.55;cloth=0.3;}}
          else {col=cBoot;rough=0.55;cloth=0.3;}
          diffuseColor.rgb*=col; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.0,0.95,0.85),hit);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
        .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP
          vec3 mapN = texture2D( normalMap, vUv ).xyz * 2.0 - 1.0; mapN.xy *= normalScale * cloth;
          normal = perturbNormal2Arb( -vViewPosition, normal, mapN, faceDirection );
          #endif`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.0,0.8,0.5)*hit*0.6;');
    };
    return m;
  }

  // curved cloth panel: an arc of a cylinder, flaring toward the hem
  function panel(r0, r1, h, a0, a1, segs) {
    const g = new T.CylinderGeometry(r0, r1, h, segs || 10, 3, true, a0, a1 - a0); g.translate(0, -h / 2, 0); return g;
  }
  function std(c, o) { return new T.MeshStandardMaterial(Object.assign({ color: lin(c), roughness: 0.8 }, o || {})); }

  PR.buildAvatar = function (look, opt) {
    opt = opt || {}; look = Object.assign(PR.defaultLook(), look || {});
    const bs = prepare(); if (!bs || !T.SkeletonUtils) { const r = PR.buildProcAvatar(look, opt); r.proc = true; return r; }
    const o = PR.AV.OUT[look.outfit] || PR.AV.OUT.azure;
    const root = new T.Group(); const body = T.SkeletonUtils.clone(bs.gltf.scene); root.add(body);
    const rig = { root, body, look, bones: {}, act: null, w: 0, lt: null, xbot: true };
    body.traverse(n => { if (n.isBone) rig.bones[n.name.replace(B, '')] = n; });
    const mat = bodyMaterial(look, o); rig.mat = mat;
    body.traverse(n => { if (n.isSkinnedMesh) { n.material = mat; n.castShadow = true; n.receiveShadow = true; n.frustumCulled = false; if (opt.lite && /Joints/.test(n.name)) n.visible = false; } });
    body.updateMatrixWorld(true);
    const S = (bone) => 1 / bone.getWorldScale(new T.Vector3()).x; // bones live in centimetres
    const attach = (bone, obj) => { const g = new T.Group(); g.scale.setScalar(S(bone)); g.add(obj); bone.add(g); return obj; };
    const bn = rig.bones;
    const robe = std(o.robe, { normalMap: PR.gfx.tex.fabric_n || null, side: T.DoubleSide, roughness: 0.85 }), trim = std(o.trim, { roughness: 0.6, metalness: o.trim === '#c9a45a' || o.trim === '#e0b85a' ? 0.6 : 0 });
    const metal = std('#c9a14a', { metalness: 1, roughness: 0.3 });
    // thigh panels that swing with each leg
    ['Left', 'Right'].forEach((s, i) => {
      const sg = i ? -1 : 1; const len = o.sleeves > 1.2 ? 0.62 : 0.46;
      const g = new T.Group(); g.position.set(0, 0.04, 0.0);
      const p = new T.Mesh(panel(0.125, 0.16, len, sg > 0 ? -0.35 : 1.35 + 0.35, sg > 0 ? 3.14 * 0.5 + 1.35 : 3.14 + 1.35 + 0.35 + 1.0), robe); p.castShadow = true; g.add(p);
      const hem = new T.Mesh(new T.TorusGeometry(0.16, 0.012, 4, 20, 2.0), trim); hem.rotation.x = Math.PI / 2; hem.rotation.z = sg > 0 ? -0.35 : Math.PI - 0.35 - 0.3; hem.position.y = -len; g.add(hem);
      attach(bn[s + 'UpLeg'], g);
    });
    // back skirt and front apron hanging from the waist
    { const g = new T.Group(); g.position.set(0, -0.02, 0.0);
      const back = new T.Mesh(panel(0.17, 0.24, o.sleeves > 1.2 ? 0.75 : 0.55, Math.PI * 0.62, Math.PI * 1.38, 12), robe); back.castShadow = true; g.add(back);
      const apron = new T.Mesh(new T.PlaneGeometry(0.17, 0.42, 1, 3), std(o.trim === '#e9e3c8' || o.trim === '#f2efe2' ? o.robe : o.trim, { side: T.DoubleSide, roughness: 0.7 })); apron.position.set(0, -0.2, 0.15); apron.rotation.x = -0.08; g.add(apron); rig.apron = apron;
      rig.skirt = back; attach(bn.Hips, g); }
    // sash knot and belt plaque
    { const belt = new T.Mesh(new T.TorusGeometry(0.155, 0.03, 6, 24), std(o.sash, { roughness: 0.55 })); belt.rotation.x = Math.PI / 2; belt.scale.set(1, 0.82, 1); const g = new T.Group(); g.add(belt);
      const pl = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 0.014, 16), metal); pl.rotation.x = Math.PI / 2; pl.position.set(0, 0, 0.135); g.add(pl);
      g.position.set(0, 0.0, 0.01); attach(bn.Spine, g); }
    // shoulder armour
    if (o.pads) ['Left', 'Right'].forEach((s, i) => {
      const sg = i ? -1 : 1; const g = new T.Group();
      for (let k = 0; k < 3; k++) { const l = new T.Mesh(new T.SphereGeometry(0.115 - k * 0.012, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), k % 2 ? trim : std(o.robe, { metalness: 0.5, roughness: 0.35 })); l.scale.set(1.15, 0.7, 1); l.position.set(sg * 0.02, -0.02 - k * 0.04, 0); l.rotation.z = -sg * (0.3 + k * 0.15); l.castShadow = true; g.add(l); }
      g.position.set(sg * 0.05, 0.03, 0); attach(bn[s + 'Arm'], g); });
    // cloak from the upper back
    if (o.cloak) { const g = new T.Group(); const cl = new T.Mesh(panel(0.2, 0.42, 1.15, Math.PI * 0.7, Math.PI * 1.3, 10), std(o.trim === '#1a1a1a' ? '#2a2a2a' : o.trim, { side: T.DoubleSide, roughness: 0.9, normalMap: PR.gfx.tex.fabric_n || null })); cl.castShadow = true; g.add(cl); g.position.set(0, 0.1, -0.02); attach(bn.Spine2, g); rig.cloak = g; }
    // collar
    { const c = new T.Mesh(new T.TorusGeometry(0.075, 0.02, 6, 20), trim); c.rotation.x = Math.PI / 2 + 0.25; c.position.set(0, 0.0, 0.01); attach(bn.Neck, c); }
    // head: face and hair
    const head = bn.Head; const HC = new T.Vector3(0, 0.085, 0.028);
    { const ft = look.face ? photoCanvas(look.face) : faceCanvas(look);
      const f = new T.Mesh(new T.SphereGeometry(0.114, 28, 18, Math.PI / 2 - 0.85, 1.7, Math.PI / 2 - 0.75, 1.5), new T.MeshStandardMaterial({ map: ft, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      f.position.copy(HC); f.scale.set(0.92, 1.08, 1.0); attach(head, f); rig.face = f; }
    { const h = PR.AV.hairMesh(look.hair, look.hairColor); h.traverse(m => { if (m.isMesh) { m.material = new T.MeshStandardMaterial({ color: m.material.color.clone().convertSRGBToLinear(), roughness: 0.45, metalness: 0.05 }); m.castShadow = true; } });
      h.scale.setScalar(0.62); h.position.set(0, HC.y + 0.005, HC.z - 0.005); attach(head, h); rig.hair = h; }
    // weapons in the hands, blade out of the thumb side of the fist
    const wk = look.weapon === 'twin' ? 'jian' : look.weapon;
    const mkW = (kind) => { const w = PR.AV.weapon(kind, look.aura); w.traverse(m => { if (m.isMesh && !m.material.blending) { const c = m.material.color.clone().convertSRGBToLinear(); const steel = c.r > 0.6; m.material = new T.MeshStandardMaterial({ color: c, metalness: steel ? 1 : 0.4, roughness: steel ? 0.18 : 0.6 }); m.castShadow = true; } }); return w; };
    const wR = mkW(wk); wR.rotation.x = Math.PI / 2; wR.position.set(-0.075, -0.025, 0.0); attach(bn.RightHand, wR); rig.weapon = wR;
    if (look.weapon === 'twin') { const wL = mkW('jian'); wL.rotation.x = Math.PI / 2; wL.position.set(0.075, -0.025, 0); attach(bn.LeftHand, wL); rig.weapon2 = wL; }
    if (opt.noWeapon) { rig.weapon.visible = false; if (rig.weapon2) rig.weapon2.visible = false; }
    // locomotion
    const mx = rig.mixer = new T.AnimationMixer(body); rig.A = {};
    ['idle', 'walk', 'run'].forEach(n => { const a = mx.clipAction(bs.clips[n]); a.play(); a.setEffectiveWeight(n === 'idle' ? 1 : 0); rig.A[n] = a; });
    rig.A.idle.time = Math.random() * 2;
    rig.root.traverse(m => { if (m.isMesh) m.userData.av = true; });
    if (opt.scale) root.scale.setScalar(opt.scale);
    return rig;
  };

  // ---------- procedural layer over the animation ----------
  const qA = new T.Quaternion(), qB = new T.Quaternion(), qR = new T.Quaternion(), vA = new T.Vector3(), vB = new T.Vector3(), vC = new T.Vector3();
  const qCurlR = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 1.25), qCurlL = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -1.25);
  const qThR = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -0.6), qThL = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), 0.6);
  // point a bone at a direction given in the character's own space (x left, y up, z forward)
  function aim(rig, bone, dx, dy, dz, w) {
    if (w <= 0.001) return; const child = bone.children.find(c => c.isBone); if (!child) return;
    bone.parent.getWorldQuaternion(qA); qA.invert();
    vA.set(dx, dy, dz).normalize().applyQuaternion(qR).applyQuaternion(qA);
    vB.copy(child.position).normalize().applyQuaternion(bone.quaternion);
    qB.setFromUnitVectors(vB, vA).multiply(bone.quaternion);
    bone.quaternion.slerp(qB, Math.min(1, w)); bone.updateMatrixWorld(true);
  }
  // turn a bone about an axis given in the character's space
  function turn(rig, bone, ax, ay, az, ang, w) {
    if (w <= 0.001 || !ang) return; bone.parent.getWorldQuaternion(qA);
    vA.set(ax, ay, az).applyQuaternion(qR); qB.setFromAxisAngle(vA, ang * w);
    const inv = qA.clone().invert(); qB.premultiply(inv).multiply(qA); bone.quaternion.premultiply(qB); bone.updateMatrixWorld(true);
  }
  const ease = (x) => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
  function pose(rig, act, p, step, t, w) {
    const b = rig.bones; const R = 1, L = -1; // right side of the character is -x
    const arm = (side, d, f, wt) => { const s = side === R ? 'Right' : 'Left'; aim(rig, b[s + 'Arm'], d[0], d[1], d[2], wt); aim(rig, b[s + 'ForeArm'], f[0], f[1], f[2], wt); };
    const dirH = (th, y) => [-Math.sin(th), y, Math.cos(th)];
    switch (act) {
      case 'slash': {
        const e = ease(Math.min(1, p * 1.5));
        if (step === 2) { const a = -0.6 + e * 2.4; const d = [-0.12, Math.cos(a), Math.sin(a)]; turn(rig, b.Spine1, 1, 0, 0, -0.25 + e * 0.6, w); arm(R, d, d, w); arm(L, [0.5, -0.7, 0.4], [0.2, -0.5, 1], w * 0.8); }
        else { const s0 = step === 0 ? 1.9 : -1.2, s1 = step === 0 ? -1.2 : 1.9; const th = s0 + (s1 - s0) * e; const d = dirH(th, 0.15);
          turn(rig, b.Spine, 0, 1, 0, (step === 0 ? 0.7 : -0.7) * (1 - 2 * e), w); arm(R, d, d, w); arm(L, [0.6, -0.5, -0.4], [0.3, -0.6, 0.6], w * 0.8);
          if (rig.weapon2) { const d2 = dirH(-th + 0.4, 0.1); arm(L, d2, d2, w); } }
        turn(rig, b.Hips, 0, 0, 1, 0, w);
        break;
      }
      case 'spin': arm(R, [-1, 0.05, 0.3], [-1, 0.1, 0.5], w); arm(L, [1, 0.05, 0.3], [1, 0.1, 0.5], w); turn(rig, b.Spine1, 1, 0, 0, 0.25, w); break;
      case 'blast': { const k = Math.sin(Math.min(1, p * 2) * Math.PI / 2); arm(R, [-0.12, 0.1, 1], [-0.05, 0.08, 1], w); arm(L, [0.12, 0.1, 1], [0.05, 0.08, 1], w); turn(rig, b.Spine, 1, 0, 0, -0.15 * k, w); break; }
      case 'dash': turn(rig, b.Spine, 1, 0, 0, 0.55, w); arm(R, [-0.35, -0.55, -1], [-0.2, -0.4, -1], w); arm(L, [0.35, -0.55, -1], [0.2, -0.4, -1], w); aim(rig, b.LeftUpLeg, 0, -1, 0.5, w); aim(rig, b.RightUpLeg, 0, -1, -0.6, w); break;
      case 'windup': arm(R, [-0.3, 1, -0.6], [-0.1, 1, -0.9], w); turn(rig, b.Spine, 0, 1, 0, 0.5, w); turn(rig, b.Spine1, 1, 0, 0, -0.2, w); arm(L, [0.5, 0.2, 1], [0.3, 0.3, 1], w); break;
      case 'super': arm(R, [-0.1, 1, 0.15], [-0.05, 1, 0.1], w); arm(L, [0.6, 0.7, 0.3], [0.3, 1, 0.4], w); turn(rig, b.Spine1, 1, 0, 0, -0.25, w); turn(rig, b.Neck, 1, 0, 0, -0.4, w); break;
      case 'taunt': arm(R, [-0.25, 0.25 + Math.sin(t * 6) * 0.15, 1], [-0.1, 0.35, 1], w); arm(L, [0.5, -1, 0.1], [0.4, -1, 0.3], w); break;
      case 'cower': turn(rig, b.Spine, 1, 0, 0, 0.45, w); arm(R, [-0.3, 0.6, 0.7], [0.6, 0.5, 0.3], w); arm(L, [0.3, 0.6, 0.7], [-0.6, 0.5, 0.3], w); turn(rig, b.Neck, 1, 0, 0, 0.4, w); break;
      case 'hurt': turn(rig, b.Spine, 1, 0, 0, -0.35, w); turn(rig, b.Neck, 1, 0, 0, -0.3, w); break;
      case 'med':
        aim(rig, b.LeftUpLeg, 0.85, -0.05, 0.6, w); aim(rig, b.RightUpLeg, -0.85, -0.05, 0.6, w);
        aim(rig, b.LeftLeg, -0.85, -0.1, 0.35, w); aim(rig, b.RightLeg, 0.85, -0.1, 0.35, w);
        aim(rig, b.LeftFoot, -0.3, 0.1, 1, w * 0.6); aim(rig, b.RightFoot, 0.3, 0.1, 1, w * 0.6);
        arm(R, [-0.35, -0.85, 0.35], [0.25, -0.35, 1], w); arm(L, [0.35, -0.85, 0.35], [-0.25, -0.35, 1], w);
        turn(rig, b.Spine, 1, 0, 0, 0.02 + Math.sin(t * 1.2) * 0.03, w); break;
    }
  }
  PR.poseAvatar = function (rig, s) {
    if (!rig.xbot) return PR.poseProcAvatar(rig, s);
    const t = s.t; let dt = rig.lt == null ? 0.016 : t - rig.lt; rig.lt = t; dt = Math.max(0, Math.min(0.1, dt));
    const mv = Math.min(1, s.move || 0);
    // blend idle, walk and run by speed
    const wRun = Math.max(0, (mv - 0.45) / 0.55), wWalk = Math.min(1, mv / 0.45) * (1 - wRun), wIdle = 1 - Math.min(1, mv / 0.45);
    rig.A.idle.setEffectiveWeight(wIdle); rig.A.walk.setEffectiveWeight(wWalk); rig.A.run.setEffectiveWeight(wRun); rig.A.run.timeScale = 1.15; rig.A.walk.timeScale = 1.1;
    rig.mixer.update(dt);
    rig.root.updateMatrixWorld(true); rig.root.getWorldQuaternion(qR);
    // fade acts in and out
    if (s.act) { if (s.act !== rig.act) { rig.act = s.act; } rig.p = s.p || 0; rig.step = s.step || 0; rig.w = Math.min(1, rig.w + dt * (s.act === 'med' ? 2.5 : 18)); }
    else rig.w = Math.max(0, rig.w - dt * 7);
    if (rig.w > 0 && rig.act) pose(rig, rig.act, rig.p, rig.step, t, rig.w);
    if (!s.act && rig.w <= 0) rig.act = null;
    rig.body.position.y = rig.act === 'med' ? -0.56 * ease(rig.w) : 0;
    // closed fists around the hilts
    const b = rig.bones;
    if (rig.weapon && rig.weapon.visible) ['Index', 'Middle', 'Ring', 'Pinky'].forEach(f => { for (let k = 1; k <= 3; k++) { const bR = b['RightHand' + f + k]; if (bR) bR.quaternion.multiply(qCurlR); } });
    if (rig.weapon2) ['Index', 'Middle', 'Ring', 'Pinky'].forEach(f => { for (let k = 1; k <= 3; k++) { const bL = b['LeftHand' + f + k]; if (bL) bL.quaternion.multiply(qCurlL); } });
    if (b.RightHandThumb1 && rig.weapon && rig.weapon.visible) b.RightHandThumb1.quaternion.multiply(qThR);
    // cloth sway
    if (rig.cloak) rig.cloak.rotation.x = -(0.08 + mv * 0.5 + Math.sin(t * 4) * 0.04) * 1;
    if (rig.apron) rig.apron.rotation.x = -0.08 - mv * 0.35 - Math.sin(t * 9) * 0.06 * mv;
    if (rig.hair && rig.hair.userData.flow) rig.hair.userData.flow.rotation.x = (rig.look.hair === 'tail' ? Math.PI + 0.35 : 0.12) + mv * 0.5 + Math.sin(t * 3) * 0.05;
    rig.mat.userData.U.hit.value = Math.max(0, (rig.mat.userData.U.hit.value || 0) - dt * 5);
  };
  PR.flashAvatar = function (rig, k) { if (rig && rig.mat) rig.mat.userData.U.hit.value = k || 0.8; };
})();
