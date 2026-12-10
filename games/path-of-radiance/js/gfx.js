/* Rendering: asset loading, renderer, shadows, bloom, colour grade, quality levels. */
(function () {
  const PR = (window.PR = window.PR || {});
  const T = THREE;
  const X = (PR.gfx = { tex: {}, quality: 2, post: null, ready: false });
  X.lin = (h) => new T.Color(h).convertSRGBToLinear();
  try { const q = localStorage.getItem('pr_q'); X.quality = q != null ? +q : (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 1 : 2); } catch (e) { X.quality = 1; }
  X.Q = () => ({
    pr: [1, 1.5, 2][X.quality], shadow: [0, 1024, 2048][X.quality], bloom: X.quality > 0, grass: [0, 420, 720][X.quality],
    trees: [0.45, 0.75, 1][X.quality], enemyShadow: X.quality > 1, normals: X.quality > 0
  });
  const TEX = ['forrest_ground_01', 'leafy_grass', 'mossy_rock', 'snow_02', 'coast_sand_01', 'sakura_bark', 'grey_roof_tiles', 'plastered_wall', 'dark_wooden_planks'];
  X.load = async function (onProg) {
    const files = [];
    TEX.forEach(n => { files.push(['assets/tex/' + n + '_diff.jpg', n + '_d', true]); files.push(['assets/tex/' + n + '_nor_gl.jpg', n + '_n', false]); });
    files.push(['assets/tex/fabric_nor_gl.jpg', 'fabric_n', false]); files.push(['assets/tex/waternormals.jpg', 'water_n', false]);
    let done = 0; const total = files.length + 3; const tick = () => { done++; onProg && onProg(Math.min(1, done / total)); };
    const tl = new T.TextureLoader();
    const texP = Promise.all(files.map(([url, key, srgb]) => new Promise(res => {
      tl.load(url, t => { t.wrapS = t.wrapT = T.RepeatWrapping; if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 8; X.tex[key] = t; tick(); res(); }, undefined, () => { tick(); res(); });
    })));
    const glbP = new Promise(res => {
      if (!T.GLTFLoader) return res();
      new T.GLTFLoader().load('assets/models/xbot.json', g => { X.xbot = g; tick(); tick(); tick(); res(); }, (e) => { if (e && e.total) onProg && onProg(Math.min(1, (done + 3 * e.loaded / e.total) / total)); }, () => res());
    });
    await Promise.all([texP, glbP]);
    X.ready = true;
  };

  // colour grade: vignette, gentle S-curve, saturation, tint, grain
  const Grade = {
    uniforms: { tDiffuse: { value: null }, tint: { value: new T.Vector3(1, 1, 1) }, sat: { value: 1.08 }, vig: { value: 0.9 }, time: { value: 0 }, flash: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform vec3 tint;uniform float sat,vig,time,flash;varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;
        float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,sat); c*=tint;
        c=c*c*(3.0-2.0*c)*0.35+c*0.65;
        vec2 d=vUv-0.5; c*=mix(1.0,smoothstep(0.85,0.2,length(d*vec2(1.15,1.0))),vig*0.55);
        c+=(h(vUv*vec2(1013.0,997.0)+time)-0.5)*0.025; c+=flash;
        gl_FragColor=vec4(c,1.0);}`
  };

  X.setup = function (canvas) {
    const r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.outputEncoding = T.sRGBEncoding;
    r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = true;
    X.renderer = r; X.maxAniso = r.capabilities.getMaxAnisotropy();
    Object.values(X.tex).forEach(t => { t.anisotropy = Math.min(8, X.maxAniso); });
    X.lowUnits = r.capabilities.maxTextures < 16;
    X.apply();
    return r;
  };
  X.apply = function () {
    const r = X.renderer, q = X.Q(); if (!r) return;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
    r.shadowMap.enabled = q.shadow > 0;
    if (X.sun) { X.sun.castShadow = q.shadow > 0; if (X.sun.shadow.map) { X.sun.shadow.map.dispose(); X.sun.shadow.map = null; } X.sun.shadow.mapSize.set(q.shadow || 512, q.shadow || 512); }
    X.post = null;
    if (q.bloom && T.EffectComposer && T.UnrealBloomPass) {
      try {
        const size = r.getDrawingBufferSize(new T.Vector2());
        const rt = new T.WebGLRenderTarget(size.x, size.y, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, encoding: T.sRGBEncoding });
        const comp = new T.EffectComposer(r, rt);
        X.renderPass = new T.RenderPass(null, null); comp.addPass(X.renderPass);
        X.bloom = new T.UnrealBloomPass(new T.Vector2(size.x / 2, size.y / 2), 0.55, 0.5, 0.9); comp.addPass(X.bloom);
        X.grade = new T.ShaderPass(Grade); comp.addPass(X.grade);
        if (T.FXAAShader) { X.fxaa = new T.ShaderPass(T.FXAAShader); comp.addPass(X.fxaa); }
        X.post = comp;
      } catch (e) { X.post = null; }
    }
    X.resize();
  };
  X.resize = function () {
    const r = X.renderer; if (!r) return; const w = innerWidth, h = innerHeight; r.setSize(w, h, false);
    if (X.post) { X.post.setSize(w, h); const pr = r.getPixelRatio(); if (X.fxaa) X.fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr)); }
  };
  X.setQuality = function (q) { X.quality = q; try { localStorage.setItem('pr_q', q); } catch (e) {} X.apply(); PR.world && PR.world.applyQuality && PR.world.applyQuality(); };
  X.render = function (scene, cam, t, look) {
    if (X.post) {
      X.renderPass.scene = scene; X.renderPass.camera = cam;
      const g = X.grade.material.uniforms; g.time.value = t % 10; if (look) { g.tint.value.copy(look.tint); g.sat.value = look.sat; g.flash.value = look.flash || 0; }
      X.post.render();
    } else X.renderer.render(scene, cam);
  };
  // auto quality: drop a level if frames stay slow
  let acc = 0, n = 0, slowFor = 0;
  X.perf = function (rdt) {
    acc += rdt; n++; if (acc < 2) return; const fps = n / acc; acc = 0; n = 0;
    if (fps < 26 && X.quality > 0) { slowFor++; if (slowFor >= 2) { slowFor = 0; X.setQuality(X.quality - 1); PR.game && PR.game.notify && PR.game.notify('Graphics set to ' + ['Low', 'Medium', 'High'][X.quality], 'Lowered automatically to keep the action smooth'); } } else slowFor = 0;
  };
})();
