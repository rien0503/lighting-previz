/* 3D 엔진 (three.js r128): 장면 구성, 물리 단위 조명, 노출, 폴스컬러/제브라/웨이브폼, 카메라 조작 */
var E3 = (function () {
  var D2R = Math.PI / 180;
  var ok = false, R, scene, cam3, rt, wfRT, postScene, postCam, postMat, canvas, frameEl, wfCanvas, wfCtx;
  var cut = null, sol = null, ex = 1, camObj = null, matCache = {}, built = [];
  var view = { fc: false, zebra: 0, wfm: false };
  var keys = {}, joy = { x: 0, y: 0 }, lookV = { x: 0, y: 0 }, lastT = 0, frameN = 0, raf = 0, dirty = true;
  var cb = { move: null, pick: null, focal: null, reload: null, status: null };

  // 폴스컬러 구간 (IRE) — UI 범례와 공유
  var FC = [
    [0, 3, [0.45, 0.1, 0.6], '암부 클립'],
    [3, 10, [0.1, 0.3, 0.95], '매우 어두움'],
    [41, 48, [0.2, 0.75, 0.25], '18% 그레이'],
    [58, 66, [0.95, 0.45, 0.65], '피부 +1스톱'],
    [85, 97, [0.98, 0.85, 0.1], '거의 클립'],
    [97, 101, [0.95, 0.1, 0.1], '클립']
  ];

  function init(frame, wf, callbacks) {
    frameEl = frame; wfCanvas = wf; wfCtx = wf.getContext('2d'); cb = callbacks || cb;
    if (!window.THREE) return false;
    try {
      canvas = document.createElement('canvas'); canvas.id = 'gl';
      frame.insertBefore(canvas, frame.firstChild);
      R = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance' });
    } catch (e) { return false; }
    R.physicallyCorrectLights = true;
    R.shadowMap.enabled = true;
    R.shadowMap.type = THREE.PCFShadowMap;
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    var type = THREE.UnsignedByteType;
    if (R.capabilities.isWebGL2 && R.extensions.get('EXT_color_buffer_float')) type = THREE.HalfFloatType;
    rt = new THREE.WebGLRenderTarget(16, 9, { type: type, depthBuffer: true });
    wfRT = new THREE.WebGLRenderTarget(160, 90, { type: THREE.UnsignedByteType });
    scene = new THREE.Scene();
    cam3 = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 200);
    cam3.rotation.order = 'YXZ';
    postScene = new THREE.Scene(); postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var fcGLSL = FC.map(function (f) { return 'if(ire>=' + f[0].toFixed(1) + '&&ire<' + f[1].toFixed(1) + ')col=vec3(' + f[2].map(function (v) { return v.toFixed(3); }).join(',') + ');'; }).join('\n');
    postMat = new THREE.ShaderMaterial({
      uniforms: { t: { value: rt.texture }, mode: { value: 0 }, zebra: { value: 0 } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: [
        'uniform sampler2D t;uniform int mode;uniform float zebra;varying vec2 vUv;',
        'vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}',
        'void main(){vec4 c4=texture2D(t,vUv);vec3 c=c4.rgb;float skin=step(.3,c4.a)*step(c4.a,.7);vec3 s=srgb(c);float y=dot(s,vec3(.2126,.7152,.0722));float ire=y*100.;',
        'vec3 col=s;',
        'if(mode==1){col=vec3(y*0.85);', fcGLSL, '}',
        'if(mode==2){vec3 base=vec3(y*0.55);col=base;if(skin>.5){col=vec3(y*0.85);', fcGLSL, '}}',
        'if(mode==3){gl_FragColor=vec4(y,y,y,1.);return;}',
        'if(zebra>0.&&ire>=zebra){float st=step(.5,fract((gl_FragCoord.x+gl_FragCoord.y)/10.));col=mix(col,vec3(st),.7);}',
        'gl_FragColor=vec4(col,1.);}'
      ].join('\n'),
      depthTest: false, depthWrite: false
    });
    postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
    bindInput();
    new ResizeObserver(resize).observe(frame);
    resize();
    ok = true;
    loop(0);
    return true;
  }
  function resize() {
    if (!R) return;
    var w = frameEl.clientWidth, h = Math.round(w * 9 / 16);
    if (w < 10) return;
    R.setSize(w, h, false);
    var pr = R.getPixelRatio();
    rt.setSize(Math.round(w * pr), Math.round(h * pr));
    dirty = true;
  }

  // ---------- 재질/형상 도우미 ----------
  function mat(lin, rough, extra) {
    var key = lin.join(',') + '|' + rough + '|' + (extra || '');
    if (matCache[key]) return matCache[key];
    var m = new THREE.MeshStandardMaterial({ color: new THREE.Color(lin[0], lin[1], lin[2]), roughness: rough, metalness: extra === 'metal' ? 0.85 : 0, side: extra === 'double' || extra === 'metal' ? THREE.DoubleSide : THREE.FrontSide });
    matCache[key] = m; return m;
  }
  function basic(lin) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(lin[0], lin[1], lin[2]), side: THREE.DoubleSide }); }
  function mesh(geo, m, cast, recv) { var x = new THREE.Mesh(geo, m); x.castShadow = cast !== false; x.receiveShadow = recv !== false; return x; }
  function box(w, h, d, m) { return mesh(new THREE.BoxGeometry(w, h, d), m); }
  function sph(r, m, sx, sy, sz) { var x = mesh(new THREE.SphereGeometry(r, 20, 14), m); x.scale.set(sx || 1, sy || 1, sz || 1); return x; }
  function cyl(rt_, rb, h, m, seg) { return mesh(new THREE.CylinderGeometry(rt_, rb, h, seg || 14), m); }
  function at(o, x, y, z) { o.position.set(x, y, z); return o; }
  function P(o) { return [o.x / 100, (o.z || 0) / 100, o.y / 100]; }
  function orient(g, pan, tilt) { g.rotation.order = 'YXZ'; g.rotation.y = -(pan || 0) * D2R; g.rotation.x = (tilt || 0) * D2R; }

  function clear() {
    built.forEach(function (o) {
      scene.remove(o);
      o.traverse(function (c) {
        if (c.geometry && !c.geometry.userData.keep) c.geometry.dispose();
        if (c.material && !c.material.__cached) { var ms = Array.isArray(c.material) ? c.material : [c.material]; ms.forEach(function (m) { if (!isCached(m)) m.dispose(); }); }
        if (c.shadow && c.shadow.map) { c.shadow.map.dispose(); c.shadow.map = null; }
      });
    });
    built = [];
  }
  function isCached(m) { for (var k in matCache) if (matCache[k] === m) return true; return false; }
  function put(o) { scene.add(o); built.push(o); return o; }

  // ---------- 공간 ----------
  function buildRoom(c) {
    var room = c.room, W = room.w / 100, D = room.d / 100, H = room.h / 100, T = 0.15;
    var fm = mat(SOL.surf(room.floorMat).lin, 0.85), wm = mat(SOL.surf(room.wallMat).lin, 0.9), cm = mat(SOL.surf(room.ceilMat).lin, 0.9);
    var g = new THREE.Group();
    if (room.outdoor) {
      var gr = mesh(new THREE.PlaneGeometry(80, 80), fm, false, true); gr.rotation.x = -Math.PI / 2; at(gr, W / 2, 0, D / 2); g.add(gr);
    } else {
      var fl = mesh(new THREE.PlaneGeometry(W + 2 * T, D + 2 * T), fm, false, true); fl.rotation.x = -Math.PI / 2; at(fl, W / 2, 0, D / 2); g.add(fl);
      if (room.ceiling) { var ce = mesh(new THREE.BoxGeometry(W + 2 * T, 0.05, D + 2 * T), cm); at(ce, W / 2, H + 0.025, D / 2); g.add(ce); }
    }
    if (room.walls && !room.outdoor) {
      var ops = SOL.openings(c);
      [['N', W], ['S', W], ['W', D], ['E', D]].forEach(function (w) {
        var side = w[0], Ln = w[1], list = ops[side].slice().sort(function (a, b) { return a.a - b.a; });
        var pieces = [], cur = -T;
        list.forEach(function (op) {
          var a = Math.max(op.a, cur), b = Math.min(op.b, Ln + T);
          if (a > cur) pieces.push([cur, a, 0, H]);
          if (op.lo > 0) pieces.push([a, b, 0, op.lo]);
          if (op.hi < H) pieces.push([a, b, op.hi, H]);
          cur = Math.max(cur, b);
        });
        if (cur < Ln + T) pieces.push([cur, Ln + T, 0, H]);
        pieces.forEach(function (p) {
          var len = p[1] - p[0], hh = p[3] - p[2]; if (len <= 0.001 || hh <= 0.001) return;
          var m = side === 'N' || side === 'S' ? box(len, hh, T, wm) : box(T, hh, len, wm);
          var mid = (p[0] + p[1]) / 2, y = (p[2] + p[3]) / 2;
          if (side === 'N') at(m, mid, y, -T / 2); if (side === 'S') at(m, mid, y, D + T / 2);
          if (side === 'W') at(m, -T / 2, y, mid); if (side === 'E') at(m, W + T / 2, y, mid);
          m.userData.id = 'room'; g.add(m);
        });
        // 창 유리
        list.forEach(function (op) {
          if (op.obj.type !== 'window') return;
          var gl = new THREE.Mesh(new THREE.PlaneGeometry(op.b - op.a, op.hi - op.lo), new THREE.MeshBasicMaterial({ color: 0x9fc4d8, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
          var mid = (op.a + op.b) / 2, y = (op.lo + op.hi) / 2;
          if (side === 'N') at(gl, mid, y, -T / 2); if (side === 'S') at(gl, mid, y, D + T / 2);
          if (side === 'W') { at(gl, -T / 2, y, mid); gl.rotation.y = Math.PI / 2; } if (side === 'E') { at(gl, W + T / 2, y, mid); gl.rotation.y = Math.PI / 2; }
          gl.userData.id = op.obj.id; g.add(gl);
        });
      });
    }
    put(g);
  }

  // ---------- 배우 ----------
  // ---------- 사실적 배우 모델 (.glb, MPFB Game engine 리그) ----------
  var models = {};
  var LIMB = { upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r', thigh_l: 'calf_l', calf_l: 'foot_l', thigh_r: 'calf_r', calf_r: 'foot_r' };
  function loadModel(urls) {
    var key = [].concat(urls).join('|');
    if (models[key]) return models[key];
    var M = models[key] = { ready: false, failed: false }, list = [].concat(urls), li = 0;
    if (!THREE.GLTFLoader || !THREE.SkeletonUtils) { M.failed = true; if (cb.status) cb.status('모델 불러오기 도구가 없어 단순 모델로 보여줘요.'); return M; }
    function tryNext() { if (li >= list.length) { M.failed = true; if (cb.status) cb.status('사실적 배우 모델을 불러오지 못했어요. 단순 모델로 보여줘요.'); return; } new THREE.GLTFLoader().load(list[li++], onLoad, undefined, tryNext); }
    if (cb.status) cb.status('사실적 배우 모델 불러오는 중…');
    tryNext();
    return M;
    function onLoad(g) {
      var sc = g.scene; sc.updateMatrixWorld(true);
      var skinned = null; sc.traverse(function (c) { if (c.isSkinnedMesh && !skinned) skinned = c; if (c.geometry) c.geometry.userData.keep = true; });
      if (!skinned) { M.failed = true; return; }
      var rest = {}, inv = new THREE.Quaternion(), wq = new THREE.Quaternion(), wp = new THREE.Vector3();
      skinned.skeleton.bones.forEach(function (b) { b.getWorldQuaternion(wq); b.getWorldPosition(wp); rest[b.name] = { local: b.quaternion.clone(), world: wq.clone(), pos: wp.clone() }; });
      // 팔다리를 곧게 내린 자세로 펴는 보정 (A포즈 → 차렷)
      Object.keys(LIMB).forEach(function (n) { var a = rest[n], c = rest[LIMB[n]]; if (!a || !c) return; var d = c.pos.clone().sub(a.pos).normalize(); a.straight = new THREE.Quaternion().setFromUnitVectors(d, new THREE.Vector3(0, -1, 0)); });
      var box = new THREE.Box3().setFromObject(sc);
      M.gltf = g; M.rest = rest; M.height = box.max.y - box.min.y; M.pelvisY = rest.pelvis ? rest.pelvis.pos.y : M.height * 0.53;
      M.order = skinned.skeleton.bones.map(function (b) { return b.name; });
      M.ready = true; if (cb.status) cb.status('사실적 배우 모델 준비 완료'); if (cb.reload) cb.reload();
    }
  }
  var FLIP = null;
  function eq(r) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'XYZ')); }
  function buildActorGLB(o, M) {
    FLIP = FLIP || new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    var m = DATA.actorModels[o.model], H = m.h / 100, pose = DATA.poses[o.pose] || DATA.poses.stand, J = pose.j || {};
    var sc = THREE.SkeletonUtils.clone(M.gltf.scene), s = H / M.height;
    var root = new THREE.Group(); root.position.set(o.x / 100, 0, o.y / 100); root.rotation.y = -(o.pan || 0) * D2R; root.userData.id = o.id;
    var inner = new THREE.Group(); inner.rotation.y = Math.PI; inner.scale.setScalar(s); root.add(inner); inner.add(sc);
    // 포즈: 우리 리그 기준 회전(모델 공간) → 뼈 회전
    function J0(n) { return J[n] ? eq(J[n]) : new THREE.Quaternion(); }
    var Dp = pose.pelvis ? eq(pose.pelvis) : new THREE.Quaternion();
    var spineR = J0('spine'); if (m.stoop) spineR.multiply(eq([-0.25, 0, 0]));
    var Ds = Dp.clone().multiply(spineR);
    var D = { pelvis: Dp, spine_01: Ds, neck_01: Ds.clone().multiply(m.stoop ? eq([-0.2, 0, 0]) : new THREE.Quaternion()) };
    D.head = D.neck_01.clone().multiply(J0('head'));
    [['l', 'l'], ['r', 'r']].forEach(function (k) {
      var side = k[0];
      D['upperarm_' + side] = Ds.clone().multiply(J0(side + 'Sh')); D['lowerarm_' + side] = D['upperarm_' + side].clone().multiply(J0(side + 'El'));
      D['thigh_' + side] = Dp.clone().multiply(J0(side + 'Hip')); D['calf_' + side] = D['thigh_' + side].clone().multiply(J0(side + 'Kn'));
    });
    var bones = {}; sc.traverse(function (c) { if (c.isBone) bones[c.name] = c; });
    var newW = {};
    M.order.forEach(function (n) {
      var b = bones[n], r = M.rest[n]; if (!b || !r) return;
      var pw = b.parent && b.parent.isBone && newW[b.parent.name] ? newW[b.parent.name] : null;
      var w;
      if (D[n]) {
        var d = FLIP.clone().multiply(D[n]).multiply(FLIP.clone().invert()); // 우리 좌표 → 모델 좌표
        w = d.multiply(r.straight || new THREE.Quaternion()).multiply(r.world);
      } else w = pw ? pw.clone().multiply(r.local) : r.world.clone();
      newW[n] = w;
      var pr = pw || (b.parent && b.parent.isBone && M.rest[b.parent.name] ? M.rest[b.parent.name].world : null);
      b.quaternion.copy(pr ? pr.clone().invert().multiply(w) : r.local);
    });
    sc.position.y = (pose.pelvisY * H - M.pelvisY * s) / s;
    // 재질: 피부 톤·머리색·의상 반영
    var skinT = o.skin === 'mid' ? [0.68, 0.55, 0.45] : o.skin === 'dark' ? [0.32, 0.23, 0.18] : [1, 1, 1];
    var hc = (DATA.hairCols[o.hairCol || 'orig'] || DATA.hairCols.orig).tint;
    sc.traverse(function (c) {
      if (!c.isMesh) return;
      c.frustumCulled = false; c.castShadow = true; c.receiveShadow = true;
      var om = c.material, nm = (om.name || c.name || '').toLowerCase(), mt;
      if (m.solid && !/short|hair|bob|ponytail|long|body|base/.test(nm)) {
        // 마네킹: 눈썹·속눈썹은 숨기고, 눈·옷은 한 가지 무광 재질로 (피부는 사실적 모델과 같은 피부)
        if (/brow|lash/.test(nm)) { c.visible = false; return; }
        mt = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.5, 0.47, 0.43), roughness: 0.45 });
      }
      else if (/brow|lash/.test(nm)) { mt = new THREE.MeshStandardMaterial({ map: om.map, color: new THREE.Color(hc[0] * 0.6, hc[1] * 0.6, hc[2] * 0.6), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 }); c.castShadow = false; }
      else if (/short|hair|bob|ponytail|long/.test(nm)) {
        mt = new THREE.MeshStandardMaterial({ map: om.map, color: new THREE.Color(hc[0], hc[1], hc[2]), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6 });
        c.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: om.map, alphaTest: 0.4 });
      }
      else if (/high-poly|eye/.test(nm)) { mt = new THREE.MeshStandardMaterial({ map: om.map, color: new THREE.Color(0.85, 0.83, 0.8), roughness: 0.2, alphaTest: 0.5, side: THREE.DoubleSide }); c.castShadow = false; } // 각막(투명) 부분은 잘라냄
      else if (/body|base/.test(nm)) mt = new THREE.MeshStandardMaterial({ map: om.map, color: new THREE.Color(skinT[0], skinT[1], skinT[2]), roughness: 0.55, opacity: 0.5 }); // 알파 0.5 = 피부 표시
      else {
        var cl = o.cloth === 'white' ? [0.7, 0.7, 0.68] : o.cloth === 'black' ? [0.03, 0.03, 0.035] : o.cloth === 'gray' ? [0.18, 0.18, 0.18] : null;
        mt = new THREE.MeshStandardMaterial({ map: cl ? null : om.map, normalMap: om.normalMap, color: cl ? new THREE.Color(cl[0], cl[1], cl[2]) : new THREE.Color(1, 1, 1), roughness: 0.85 });
      }
      if (c.isSkinnedMesh) { mt.skinning = true; if (c.customDepthMaterial) c.customDepthMaterial.skinning = true; } // r128: 뼈대 변형에 필요
      c.material = mt;
    });
    return put(root);
  }
  function buildActor(o) {
    var md = DATA.actorModels[o.model];
    if (md && md.glb) { var M = loadModel(md.glb); if (M.ready) return buildActorGLB(o, M); }
    var m = DATA.actorModels[o.model] || DATA.actorModels.mannequin, H = m.h / 100, pose = DATA.poses[o.pose] || DATA.poses.stand, J = pose.j;
    var mann = o.model === 'mannequin' || !o.model;
    var skinLin = mann ? [0.5, 0.47, 0.43] : (DATA.skins[o.skin] || DATA.skins.light).lin;
    var skin = mat(skinLin, mann ? 0.45 : 0.55); skin.opacity = 0.5;
    var cloth = mann ? skin : mat(o.cloth === 'white' ? [0.7, 0.7, 0.68] : o.cloth === 'black' ? [0.03, 0.03, 0.035] : [0.18, 0.18, 0.18], 0.9);
    var pants = mann ? skin : mat([0.05, 0.05, 0.07], 0.9);
    var hairM = mat(o.model === 'elder' ? [0.32, 0.31, 0.3] : [0.025, 0.018, 0.014], 0.55);
    function j(name) { var g = new THREE.Group(); var r = J[name]; if (r) g.rotation.set(r[0], r[1], r[2]); return g; }
    var root = new THREE.Group(); root.position.set(o.x / 100, 0, o.y / 100); root.rotation.y = -(o.pan || 0) * D2R; root.userData.id = o.id;
    var pel = new THREE.Group(); pel.position.y = pose.pelvisY * H; if (pose.pelvis) pel.rotation.set(pose.pelvis[0], pose.pelvis[1], pose.pelvis[2]);
    root.add(pel);
    var hipW = m.hip * H, shW = m.sh * H / 2, fem = o.model === 'woman', kid = o.model === 'child';
    function lathe(pts, mt, zs) { var g2 = new THREE.LatheGeometry(pts.map(function (p) { return new THREE.Vector2(p[0] * H, p[1] * H); }), 32); var x = mesh(g2, mat([mt.color.r, mt.color.g, mt.color.b], mt.roughness, 'double')); x.scale.z = zs; return x; }
    // 골반 (매끈한 회전체)
    pel.add(lathe([[0.001, -0.1], [0.05, -0.098], [0.085, -0.07], fem ? [0.105, -0.03] : [0.095, -0.03], fem ? [0.1, 0.005] : [0.09, 0.005]], pants, 0.62));
    var sp = j('spine'); if (m.stoop) sp.rotation.x += -0.25; pel.add(sp);
    // 몸통: 허리 → 가슴 → 어깨 → 승모근 → 목
    var prof = fem
      ? [[0.088, 0], [0.074, 0.07], [0.086, 0.15], [0.098, 0.2], [0.1, 0.25], [0.072, 0.285], [0.038, 0.3], [0.001, 0.305]]
      : [[0.088, 0], [0.084, 0.07], [0.096, 0.15], [0.108, 0.21], [0.112, 0.255], [0.078, 0.287], [0.04, 0.302], [0.001, 0.307]];
    if (kid) prof = prof.map(function (p) { return [p[0] * 0.95, p[1]]; });
    var torso = lathe(prof, cloth, fem ? 0.6 : 0.56); sp.add(torso);
    if (fem) [-1, 1].forEach(function (s) { sp.add(at(sph(0.04 * H, cloth, 1, 0.85, 0.75), s * 0.042 * H, 0.2 * H, -0.04 * H)); });
    var neck = new THREE.Group(); neck.position.y = 0.295 * H; if (m.stoop) neck.rotation.x = -0.2; sp.add(neck);
    neck.add(at(cyl(0.026 * H, 0.031 * H, 0.085 * H, skin, 20), 0, 0.03 * H, 0.004 * H));
    var head = j('head'); head.position.y = 0.04 * H; neck.add(head);
    buildHead(head, H * 0.125 * m.head, skin, hairM, o.model || 'mannequin');
    function limb(r1, r2, len, mt) { var g2 = new THREE.Group(); g2.add(at(cyl(r1, r2, len, mt, 18), 0, -len / 2, 0)); g2.add(sph(r1, mt)); return g2; }
    [[-1, 'l'], [1, 'r']].forEach(function (s) {
      var sh = j(s[1] + 'Sh'); sh.position.set(s[0] * (shW - 0.012 * H), 0.262 * H, 0); sp.add(sh);
      sh.add(limb(0.03 * H, 0.024 * H, 0.165 * H, cloth));
      var el = j(s[1] + 'El'); el.position.y = -0.165 * H; sh.add(el);
      el.add(limb(0.022 * H, 0.016 * H, 0.14 * H, skin));
      var hand = sph(0.5, skin, 0.045 * H, 0.1 * H, 0.022 * H); at(hand, 0, -0.18 * H, 0); el.add(hand);
      var hp = j(s[1] + 'Hip'); hp.position.set(s[0] * hipW * 0.5, -0.035 * H, 0); pel.add(hp);
      hp.add(limb(0.048 * H, 0.032 * H, 0.24 * H, pants));
      var kn = j(s[1] + 'Kn'); kn.position.y = -0.24 * H; hp.add(kn);
      kn.add(limb(0.033 * H, 0.022 * H, 0.245 * H, pants));
      var foot = sph(0.5, mat([0.03, 0.03, 0.03], 0.7), 0.05 * H, 0.035 * H, 0.15 * H); at(foot, 0, -0.262 * H, -0.035 * H); kn.add(foot);
    });
    return put(root);
  }
  // 얼굴: 하나의 매끈한 메시를 조각하듯 변형 (코·눈두덩·광대·입술·턱), 피부색 변화는 정점 색으로
  var headGeoCache = {};
  function gs(x, y, cx, cy, sx, sy) { var dx = (x - cx) / sx, dy = (y - cy) / sy; return Math.exp(-(dx * dx + dy * dy)); }
  function sstep(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  var RX = 0.36, RY = 0.48, RZ = 0.43;
  function shapeHead(nx, ny, nz, feat) {
    // 기본 타원체 + 턱 좁히기 + 앞면 살짝 평평하게 + 뒤통수
    var x = nx * RX, y = ny * RY, z = nz * RZ;
    var low = sstep(0.1, -1, ny); x *= 1 - 0.17 * low; z *= 1 - 0.08 * low;
    if (nz < 0) z *= 1 - 0.1 * sstep(-0.3, -0.9, nz);
    if (nz > 0) z *= 1 + 0.06 * sstep(-0.5, 0, ny);
    if (!feat) return [x, y, z];
    var front = sstep(-0.15, -0.6, nz), ax = Math.abs(x), d = 0;
    var noseAmp = 0.072 * Math.max(0, Math.min(1, (0.06 - y) / 0.19)) * (y < -0.13 ? Math.exp(-Math.pow((y + 0.13) / 0.028, 2)) : 1) * (y > 0.06 ? Math.exp(-Math.pow((y - 0.06) / 0.04, 2)) : 1);
    d += noseAmp * Math.exp(-Math.pow(x / (0.032 + 0.012 * Math.max(0, -y) / 0.13), 2));
    d += 0.022 * gs(ax, y, 0.034, -0.135, 0.022, 0.02);           // 콧볼
    d += 0.012 * gs(ax, y, 0.07, 0.1, 0.09, 0.035);              // 눈썹뼈
    d -= 0.028 * gs(ax, y, 0.088, 0.045, 0.045, 0.032);          // 눈두덩
    d += 0.014 * gs(ax, y, 0.125, -0.04, 0.05, 0.045);           // 광대
    d -= 0.012 * gs(ax, y, 0.09, -0.12, 0.05, 0.06);             // 볼 패임
    d += 0.02 * gs(x, y, 0, -0.205, 0.055, 0.02);                // 윗입술
    d += 0.018 * gs(x, y, 0, -0.255, 0.048, 0.022);              // 아랫입술
    d -= 0.008 * gs(x, y, 0, -0.232, 0.06, 0.006);               // 입선
    d -= 0.008 * gs(x, y, 0, -0.165, 0.012, 0.02);               // 인중
    d += 0.03 * gs(x, y, 0, -0.37, 0.065, 0.045);                // 턱끝
    d += 0.014 * gs(ax, y, 0.19, -0.3, 0.06, 0.07);              // 턱선
    d += 0.018 * gs(x, y, 0, 0.25, 0.25, 0.12);                  // 이마
    d *= front;
    return [x + nx * d, y + ny * d, z + nz * d];
  }
  function headGeo(feat, skinLin, mann) {
    var key = (feat ? 1 : 0) + '|' + skinLin.join(',') + '|' + (mann ? 1 : 0);
    if (headGeoCache[key]) return headGeoCache[key];
    var geo = new THREE.SphereGeometry(1, 112, 84), pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
    for (var i = 0; i < pos.count; i++) {
      var nx = pos.getX(i), ny = pos.getY(i), nz = pos.getZ(i), p = shapeHead(nx, ny, nz, feat);
      pos.setXYZ(i, p[0], p[1], p[2]);
      var c = skinLin.slice();
      if (feat && !mann) {
        var X = p[0], Y = p[1], ax = Math.abs(X), front = nz < -0.2 ? 1 : 0;
        var lip = front * (gs(X, Y, 0, -0.205, 0.05, 0.016) + gs(X, Y, 0, -0.255, 0.045, 0.018));
        var brow = front * gs(ax, Y, 0.085, 0.1, 0.05, 0.012);
        var cheek = front * gs(ax, Y, 0.12, -0.07, 0.06, 0.05);
        var lid = front * gs(ax, Y, 0.088, 0.062, 0.04, 0.012);
        c = [c[0] * (1 + 0.25 * lip + 0.1 * cheek) * (1 - 0.75 * brow) * (1 - 0.35 * lid), c[1] * (1 - 0.3 * lip) * (1 - 0.8 * brow) * (1 - 0.4 * lid), c[2] * (1 - 0.2 * lip) * (1 - 0.8 * brow) * (1 - 0.4 * lid)];
      }
      cols[i * 3] = c[0]; cols[i * 3 + 1] = c[1]; cols[i * 3 + 2] = c[2];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    geo.userData.keep = true; headGeoCache[key] = geo; return geo;
  }
  // 머리카락: 뒤로 기울인 모자 모양을 머리 형태에 맞춰 띄움 (가장자리 매끈)
  var HAIR = { man: [0.45, 1.47], child: [0.4, 1.52], elder: [0.55, 1.33], woman: [0.3, 1.62] };
  function hairGeo(type) {
    var key = 'hair2|' + type; if (headGeoCache[key]) return headGeoCache[key];
    var hp = HAIR[type] || HAIR.man, t = hp[0], ct = Math.cos(t), st = Math.sin(t);
    var geo = new THREE.SphereGeometry(1, 72, 40, 0, Math.PI * 2, 0, hp[1]), pos = geo.attributes.position, th = type === 'elder' ? 0.018 : 0.03;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var ny = y * ct - z * st, nz = y * st + z * ct, l = Math.hypot(x, ny, nz) || 1; // 뒤로 기울이기
      var nx = x / l; ny /= l; nz /= l;
      var p = shapeHead(nx, ny, nz, true);
      var tt = th * (1 + 0.9 * Math.max(0, ny)); pos.setXYZ(i, p[0] + nx * tt, p[1] + ny * tt, p[2] + nz * tt);
    }
    geo.computeVertexNormals(); geo.userData.keep = true;
    headGeoCache[key] = geo; return geo;
  }
  // 얼굴 앞면 깊이 (눈 위치 계산용)
  var faceZ = null;
  function surfaceZ(X, Y) {
    if (!faceZ) { faceZ = []; for (var a = 0; a <= 60; a++) for (var b = 0; b <= 60; b++) { var th = a / 60 * Math.PI, ph = b / 60 * Math.PI; var nx = Math.cos(ph) * Math.sin(th), ny = Math.cos(th), nz = -Math.sin(ph) * Math.sin(th); var q = shapeHead(nx, ny, nz, true); if (q[2] < 0) faceZ.push(q); } }
    var best = null, bd = 1e9; faceZ.forEach(function (q) { var d = (q[0] - X) * (q[0] - X) + (q[1] - Y) * (q[1] - Y); if (d < bd) { bd = d; best = q; } });
    return best ? best[2] : -0.38;
  }
  function buildHead(g, k, skin, hairM, type) {
    var mann = type === 'mannequin', skinLin = [skin.color.r, skin.color.g, skin.color.b];
    var hm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: mann ? 0.45 : 0.55, opacity: 0.5 });
    var h = mesh(headGeo(true, skinLin, mann), hm); h.scale.set(k, k, k); h.position.set(0, 0.52 * k, 0.03 * k); g.add(h);
    // 귀
    [-1, 1].forEach(function (s) { var e = sph(0.5, skin, 0.05 * k, 0.17 * k, 0.1 * k); e.rotation.y = s * 0.25; at(e, s * 0.335 * k, 0.5 * k, 0.05 * k); g.add(e); });
    if (mann) return;
    // 눈: 눈두덩 안쪽 안구 + 홍채 + 윗눈꺼풀
    var white = mat([0.36, 0.34, 0.31], 0.3), iris = mat([0.03, 0.02, 0.014], 0.15);
    var lidM = mat([skinLin[0] * 0.85, skinLin[1] * 0.8, skinLin[2] * 0.8], 0.6);
    [-1, 1].forEach(function (s) {
      var X = s * 0.088, Y = 0.045, zc = surfaceZ(X, Y) + 0.016, R = 0.026;
      var cy = (0.52 + Y) * k, cz = (zc + 0.03) * k;
      g.add(at(sph(R * k, white), X * k, cy, cz));
      var ir = sph(0.013 * k, iris, 1, 1, 0.45); at(ir, X * k, cy + 0.002 * k, cz - (R - 0.004) * k); g.add(ir);
      var lid = mesh(new THREE.SphereGeometry(R * 1.12 * k, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), lidM);
      lid.rotation.x = -0.55; at(lid, X * k, cy, cz); g.add(lid);
    });
    // 머리카락
    var hair = mesh(hairGeo(type), hairM); hair.scale.set(k, k, k); hair.position.set(0, 0.52 * k, 0.03 * k); g.add(hair);
    if (type === 'woman') { var lh = sph(0.5, hairM, 0.78 * k, 1.05 * k, 0.42 * k); at(lh, 0, 0.1 * k, 0.26 * k); g.add(lh); }
  }

  // ---------- 조명기 모델 ----------
  function buildFixture(o, L) {
    var g = new THREE.Group(); g.position.set(o.x / 100, (o.z || 0) / 100, o.y / 100); orient(g, o.pan, o.tilt); g.userData.id = o.id;
    var bodyM = mat([0.03, 0.03, 0.035], 0.5), fx = L.fx, a = DATA.accMap[o.acc] || DATA.accMap.refl;
    var col = L.color, lumFace = function (area) { var v = Math.min(L.I / Math.max(area, 1e-3) * ex, 30); return basic([col[0] * v, col[1] * v, col[2] * v]); };
    var hw = 0.12, hh = 0.12, front = 0;
    function nocast(m) { m.castShadow = false; return m; }
    if (fx.type === 'cob' || fx.type === 'focus') {
      g.add(nocast(at(box(0.18, 0.2, 0.3, bodyM), 0, 0, 0.17)));
      if (fx.type === 'cob' && a.soft) {
        var sz = Array.isArray(a.size) ? a.size : [a.size, a.size], dep = Math.max(sz[0], sz[1]) * 0.5;
        var sb = nocast(a.shape === 'octa' ? cyl(sz[0] / 2, 0.08, dep, bodyM, 8) : box(sz[0], sz[1], dep, bodyM));
        if (a.shape === 'octa') sb.rotation.x = -Math.PI / 2;
        at(sb, 0, 0, -dep / 2 + 0.02); g.add(sb);
        var face = nocast(new THREE.Mesh(a.shape === 'octa' ? new THREE.CircleGeometry(sz[0] / 2, 8) : new THREE.PlaneGeometry(sz[0], sz[1]), lumFace(sz[0] * sz[1] * 0.8)));
        face.rotation.y = Math.PI; at(face, 0, 0, -dep - 0.005); g.add(face);
        front = -dep; hw = sz[0] / 2; hh = sz[1] / 2;
      } else if (fx.type === 'cob' && a.lantern) {
        var lt = nocast(sph(a.size / 2, lumFace(Math.PI * a.size * a.size / 4))); at(lt, 0, 0, -a.size / 2 - 0.05); g.add(lt);
        if (o.skirt) { var sk = mesh(new THREE.CylinderGeometry(a.size / 2 + 0.02, a.size / 2 + 0.02, a.size * 0.7, 20, 1, true, 0, Math.PI), mat([0.02, 0.02, 0.02], 0.9, 'double')); sk.rotation.x = -Math.PI / 2; sk.rotation.z = Math.PI; at(sk, 0, 0, -a.size / 2 - 0.05); g.add(sk); }
        front = -0.05;
      } else {
        var r = fx.type === 'focus' ? 0.07 : (a.id === 'none' ? 0.05 : a.id === 'hyper' ? 0.2 : 0.13);
        var ln = a.id === 'hyper' ? 0.35 : 0.12;
        if (a.id !== 'none') { var rf = nocast(mesh(new THREE.CylinderGeometry(r, 0.06, ln, 20, 1, true), mat([0.6, 0.6, 0.6], 0.3, 'metal'))); rf.rotation.x = -Math.PI / 2; at(rf, 0, 0, -ln / 2); g.add(rf); }
        var lens = nocast(new THREE.Mesh(new THREE.CircleGeometry(a.fresnel || fx.type === 'focus' ? r : 0.035, 20), lumFace(Math.PI * Math.pow(a.fresnel ? r : 0.035, 2))));
        lens.rotation.y = Math.PI; at(lens, 0, 0, a.id === 'none' ? -0.01 : -ln * (a.fresnel ? 1 : 0.3)); g.add(lens);
        front = a.id === 'none' ? 0 : -ln; hw = hh = r;
      }
    } else if (fx.type === 'bulb') {
      g.add(nocast(sph(0.035, lumFace(0.004)))); g.add(nocast(at(cyl(0.015, 0.02, 0.05, bodyM), 0, -0.05, 0)));
    } else {
      var s = fx.size; var pw = s[0], ph = s[1];
      if (fx.type === 'tube') { var tb = nocast(cyl(0.02, 0.02, pw, lumFace(pw * 0.04))); tb.rotation.z = Math.PI / 2; g.add(tb); hw = pw / 2; hh = 0.02; }
      else { g.add(nocast(at(box(pw, ph, 0.05, bodyM), 0, 0, 0.03))); var pf = nocast(new THREE.Mesh(new THREE.PlaneGeometry(pw * 0.94, ph * 0.94), lumFace(pw * ph))); pf.rotation.y = Math.PI; at(pf, 0, 0, -0.002); g.add(pf); hw = pw / 2; hh = ph / 2; }
    }
    // 반도어 (그림자를 만드는 실제 날개)
    if (o.barn && !L.omni) {
      var bm = mat([0.02, 0.02, 0.02], 0.8, 'double'), lenL = Math.max(0.18, Math.min(hw, hh) * 1.2);
      var leaves = [['T', 0, hh, -1, 'x', hw * 2], ['B', 0, -hh, 1, 'x', hw * 2], ['L', -hw, 0, -1, 'y', hh * 2], ['R', hw, 0, 1, 'y', hh * 2]];
      leaves.forEach(function (lf) {
        var ang = (o['barn' + lf[0]] == null ? 20 : o['barn' + lf[0]]) * D2R;
        var hg = new THREE.Group(); hg.position.set(lf[1], lf[2], front - 0.005);
        var leaf = lf[4] === 'x' ? box(lf[5], 0.004, lenL, bm) : box(0.004, lf[5], lenL, bm);
        leaf.position.z = -lenL / 2; leaf.receiveShadow = false; hg.add(leaf);
        if (lf[4] === 'x') hg.rotation.x = lf[3] * ang * (lf[0] === 'T' ? 1 : 1);
        else hg.rotation.y = lf[3] * ang;
        g.add(hg);
      });
    }
    g.userData.front = front;
    return put(g);
  }

  function buildFrame(o, solv) {
    var g = new THREE.Group(); g.position.set(o.x / 100, (o.z || 0) / 100, o.y / 100); orient(g, o.pan, o.tilt); g.userData.id = o.id;
    var w = o.w / 100, h = o.h / 100, m;
    if (o.type === 'reflector') {
      var rm = { white: [0.8, 0.8, 0.78], silver: [0.85, 0.85, 0.85], gold: [0.8, 0.6, 0.3], neg: [0.025, 0.025, 0.025] }[o.mat || 'white'];
      m = mat(rm, o.mat === 'silver' || o.mat === 'gold' ? 0.25 : 0.95, o.mat === 'silver' || o.mat === 'gold' ? 'metal' : 'double');
    } else if (o.type === 'gobo' || o.type === 'floppy') {
      m = mat([0.02, 0.02, 0.02], 0.95, 'double');
    } else {
      // 디퓨저/실크: 통과한 빛만큼 밝게 보임
      var em = solv.emitters.filter(function (e) { return e.kind === 'diff' && e.obj === o; }), Lsum = 0, c = [1, 1, 1];
      em.forEach(function (e) { Lsum += e.I * PHY.solidAngle(e.beam) * 0.6 / (w * h * Math.PI); c = e.color; });
      var v = Math.min(Lsum * ex, 20) + 0.04;
      m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0] * v, c[1] * v, c[2] * v), transparent: true, opacity: o.type === 'silk' ? 0.75 : 0.85, side: THREE.DoubleSide, depthWrite: false });
    }
    var geo = o.shape === 'round' ? new THREE.CircleGeometry(0.5, 32) : new THREE.PlaneGeometry(1, 1);
    var pl = new THREE.Mesh(geo, m); pl.scale.set(w, h, 1); pl.rotation.y = Math.PI;
    var opaque = o.type === 'reflector' || o.type === 'gobo' || o.type === 'floppy';
    pl.castShadow = opaque; pl.receiveShadow = opaque;
    g.add(pl);
    // 프레임 테두리
    if (o.shape !== 'round') {
      var fm = mat([0.15, 0.15, 0.15], 0.6), t = 0.02;
      [[0, h / 2, w, t], [0, -h / 2, w, t], [-w / 2, 0, t, h], [w / 2, 0, t, h]].forEach(function (b) { var bb = box(b[2], b[3], t, fm); bb.castShadow = opaque; at(bb, b[0], b[1], 0); g.add(bb); });
    }
    return put(g);
  }

  function buildProp(o, c) {
    var pd = DATA.props[o.kind] || DATA.props.box, w = (o.w || pd.w) / 100, d = (o.d || pd.d) / 100, h = (o.kind === 'pillar' ? c.room.h : (o.h || pd.h)) / 100;
    var g = new THREE.Group(); g.position.set(o.x / 100, 0, o.y / 100); g.rotation.y = -(o.pan || 0) * D2R; g.userData.id = o.id;
    var m = mat(pd.col, 0.75);
    if (o.kind === 'table') { g.add(at(box(w, 0.04, d, m), 0, h - 0.02, 0)); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { g.add(at(box(0.05, h - 0.04, 0.05, m), s[0] * (w / 2 - 0.05), (h - 0.04) / 2, s[1] * (d / 2 - 0.05))); }); }
    else if (o.kind === 'chair') { g.add(at(box(w, 0.04, d, m), 0, 0.45, 0)); g.add(at(box(w, h - 0.45, 0.04, m), 0, 0.45 + (h - 0.45) / 2, d / 2 - 0.02)); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) { g.add(at(box(0.04, 0.45, 0.04, m), s[0] * (w / 2 - 0.03), 0.225, s[1] * (d / 2 - 0.03))); }); }
    else if (o.kind === 'sofa') { g.add(at(box(w, 0.42, d, m), 0, 0.21, 0)); g.add(at(box(w, h - 0.42, 0.2, m), 0, 0.42 + (h - 0.42) / 2, d / 2 - 0.1)); [-1, 1].forEach(function (s) { g.add(at(box(0.18, 0.62, d, m), s * (w / 2 - 0.09), 0.31, 0)); }); }
    else if (o.kind === 'bed') { g.add(at(box(w, 0.3, d, mat([0.2, 0.13, 0.08], 0.7)), 0, 0.15, 0)); g.add(at(box(w - 0.04, h - 0.3, d - 0.04, m), 0, 0.3 + (h - 0.3) / 2, 0)); g.add(at(box(w, 1.0, 0.06, mat([0.2, 0.13, 0.08], 0.7)), 0, 0.5, -d / 2)); }
    else g.add(at(box(w, h, d, m), 0, h / 2, 0));
    return put(g);
  }

  function buildCamModel(o) {
    var g = new THREE.Group(); g.position.set(o.x / 100, (o.z || 0) / 100, o.y / 100); orient(g, o.pan, o.tilt); g.userData.id = o.id;
    var m = mat([0.04, 0.04, 0.045], 0.5);
    g.add(at(box(0.13, 0.1, 0.12, m), 0, 0, 0.06)); var l = cyl(0.04, 0.04, 0.12, m); l.rotation.x = Math.PI / 2; g.add(at(l, 0, 0, -0.06));
    return put(g);
  }

  // ---------- 빛 ----------
  function buildLights(c, s) {
    var room = c.room, W = room.w / 100, D = room.d / 100;
    var prim = s.emitters.filter(function (e) { return e.kind === 'light' || e.kind === 'diff'; }).sort(function (a, b) { return b.I - a.I; });
    var shadowSet = new Set(prim.slice(0, 4));
    var isMobile = Math.min(window.innerWidth, window.innerHeight) < 700;
    s.emitters.forEach(function (e) {
      var col = new THREE.Color(e.color[0], e.color[1], e.color[2]), I = e.I * ex, L;
      if (I <= 0) return;
      var pos = e.pos.slice();
      if (e.kind === 'light') { var o = e.obj, g = built.filter(function (b) { return b.userData.id === o.id && b.userData.front != null; })[0]; if (g) { var f = PHY.dirOf(o.pan || 0, o.tilt || 0), fr = g.userData.front + 0.01; pos = [pos[0] - f[0] * fr, pos[1] - f[1] * fr, pos[2] - f[2] * fr]; } }
      if (e.omni) L = new THREE.PointLight(col, I, 0, 2);
      else {
        L = new THREE.SpotLight(col, I, 0, Math.min(e.beam / 2, 88) * D2R, Math.min(Math.max(e.pen, 0.05), 1), 2);
        var tg = new THREE.Object3D(); tg.position.set(pos[0] + e.dir[0], pos[1] + e.dir[1], pos[2] + e.dir[2]); L.target = tg; put(tg);
      }
      L.position.set(pos[0], pos[1], pos[2]);
      if (shadowSet.has(e)) {
        L.castShadow = true;
        var sz = Array.isArray(e.size) ? Math.max(e.size[0], e.size[1]) : (e.size || 0.1);
        L.shadow.mapSize.set(isMobile ? 512 : 1024, isMobile ? 512 : 1024);
        L.shadow.radius = Math.max(1, Math.min(14, sz * 12));
        L.shadow.bias = -0.0008; L.shadow.normalBias = 0.01;
        L.shadow.camera.near = 0.03; L.shadow.camera.far = 40;
      }
      put(L);
    });
    if (s.sun && s.sun.lux > 0) {
      var sc = s.sun.color, sl = new THREE.DirectionalLight(new THREE.Color(sc[0], sc[1], sc[2]), s.sun.lux * ex);
      var cx = W / 2, cz = D / 2, dd = s.sun.dir;
      sl.position.set(cx + dd[0] * 30, dd[1] * 30, cz + dd[2] * 30);
      var t = new THREE.Object3D(); t.position.set(cx, 0, cz); sl.target = t; put(t);
      sl.castShadow = true; var ext = Math.max(W, D) * 0.9 + 2;
      sl.shadow.camera.left = -ext; sl.shadow.camera.right = ext; sl.shadow.camera.top = ext; sl.shadow.camera.bottom = -ext;
      sl.shadow.camera.near = 1; sl.shadow.camera.far = 80; sl.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048); sl.shadow.bias = -0.0005; sl.shadow.normalBias = 0.02;
      put(sl);
    }
    if (s.sky > 0) {
      var k = s.skyColor; put(new THREE.HemisphereLight(new THREE.Color(k[0], k[1], k[2]), new THREE.Color(0.25, 0.22, 0.2), s.sky * ex));
    }
    var bgL = 0;
    if (c.room.outdoor || !c.room.ceiling) bgL = Math.min(s.sky / Math.PI * ex * 1.5, 1.5);
    scene.background = new THREE.Color(s.skyColor[0] * bgL + 0.002, s.skyColor[1] * bgL + 0.002, s.skyColor[2] * bgL + 0.002);
  }

  // ---------- 전체 재구성 ----------
  function build(c, s) {
    if (!ok) return;
    cut = c; sol = s; camObj = SOL.activeCam(c);
    ex = camObj ? PHY.expo(camObj) : 0.001;
    clear();
    buildRoom(c);
    var lightMap = {}; s.emitters.forEach(function (e) { if (e.kind === 'light') lightMap[e.obj.id] = e; });
    c.objects.forEach(function (o) {
      if (o.type === 'actor') buildActor(o);
      else if (o.type === 'light') { var L = lightMap[o.id] || PHY.light(o, s.camK); if (o.on === false) { L = PHY.light(o, s.camK); L.I = 0; } buildFixture(o, L); }
      else if (o.type === 'reflector' || o.type === 'diffuser' || o.type === 'silk' || o.type === 'gobo' || o.type === 'floppy') buildFrame(o, s);
      else if (o.type === 'prop') buildProp(o, c);
      else if (o.type === 'wall') { var w = box(o.w / 100, (o.h || c.room.h) / 100, (o.t || 15) / 100, mat(SOL.surf(c.room.wallMat).lin, 0.9)); var g = new THREE.Group(); g.position.set(o.x / 100, 0, o.y / 100); g.rotation.y = -(o.pan || 0) * D2R; at(w, 0, (o.h || c.room.h) / 200, 0); g.add(w); g.userData.id = o.id; put(g); }
      else if (o.type === 'door' && o.wall) {
        var gd = s.g.panels.filter(function (p) { return p.kind === 'door' && p.o === o; })[0];
        if (gd) { var leaf = box(o.w / 100, o.h / 100, 0.04, mat([0.3, 0.2, 0.12], 0.7)); var lg = new THREE.Group(); lg.position.set(gd.c[0], gd.c[1], gd.c[2]); lg.rotation.y = -Math.atan2(gd.u[2], gd.u[0]); lg.add(leaf); lg.userData.id = o.id; put(lg); }
      }
      else if (o.type === 'camera' && (!camObj || o.id !== camObj.id)) buildCamModel(o);
    });
    buildLights(c, s);
    dirty = true;
  }

  // ---------- 렌더 ----------
  function placeCam() {
    if (!camObj) return;
    cam3.position.set(camObj.x / 100, (camObj.z || 150) / 100, camObj.y / 100);
    cam3.rotation.y = -(camObj.pan || 0) * D2R; cam3.rotation.x = (camObj.tilt || 0) * D2R; cam3.rotation.z = 0;
    var body = bodyOf(camObj), sh = body.sw * 9 / 16;
    cam3.fov = 2 * Math.atan(sh / 2 / (camObj.focal || 35)) / D2R; cam3.aspect = 16 / 9; cam3.updateProjectionMatrix();
  }
  function bodyOf(cam) { var all = DATA.bodies.concat((window.APP && APP.customBodies()) || []); for (var i = 0; i < all.length; i++) if (all[i].id === cam.body) return all[i]; return DATA.bodies[0]; }
  function render() {
    if (!ok || !cut) return;
    placeCam();
    R.setRenderTarget(rt); R.render(scene, cam3);
    postMat.uniforms.mode.value = view.fc === 'skin' ? 2 : view.fc ? 1 : 0; postMat.uniforms.zebra.value = view.zebra || 0;
    R.setRenderTarget(null); R.render(postScene, postCam);
    frameN++;
    if (view.wfm && (frameN % 4 === 0 || !moving())) waveform();
  }
  function waveform() {
    postMat.uniforms.mode.value = 3; postMat.uniforms.zebra.value = 0;
    R.setRenderTarget(wfRT); R.render(postScene, postCam); R.setRenderTarget(null);
    var W = 160, H = 90, px = new Uint8Array(W * H * 4);
    R.readRenderTargetPixels(wfRT, 0, 0, W, H, px);
    var cw = wfCanvas.width = 160, ch = wfCanvas.height = 100, img = wfCtx.createImageData(cw, ch), d = img.data;
    for (var x = 0; x < W; x++) for (var y = 0; y < H; y++) {
      var v = px[(y * W + x) * 4] / 255, row = Math.round((1 - v) * (ch - 1)), i = (row * cw + x) * 4;
      d[i] = Math.min(255, d[i] + 40); d[i + 1] = Math.min(255, d[i + 1] + 60); d[i + 2] = Math.min(255, d[i + 2] + 40); d[i + 3] = 255;
    }
    for (var k = 0; k < d.length; k += 4) if (!d[k + 3]) { d[k + 3] = 150; }
    wfCtx.putImageData(img, 0, 0);
    wfCtx.fillStyle = 'rgba(255,255,255,.35)'; [0, 0.5, 1].forEach(function (f) { wfCtx.fillRect(0, Math.round(f * (ch - 1)), cw, 1); });
  }
  function moving() { return keys.w || keys.a || keys.s || keys.d || keys.q || keys.e || joy.x || joy.y || lookV.x || lookV.y; }
  function loop(t) {
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.05, (t - lastT) / 1000 || 0); lastT = t;
    if (!camObj || !frameEl.offsetParent) return;
    var mv = moving();
    if (mv) {
      var sp = (keys.shift ? 2.5 : 1.0) * 100 * dt, p = (camObj.pan || 0) * D2R;
      var fwd = (keys.w ? 1 : 0) - (keys.s ? 1 : 0) - joy.y, strafe = (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + joy.x;
      camObj.x += (Math.sin(p) * fwd + Math.cos(p) * strafe) * sp;
      camObj.y += (-Math.cos(p) * fwd + Math.sin(p) * strafe) * sp;
      camObj.z = PHY.clamp((camObj.z || 150) + ((keys.e ? 1 : 0) - (keys.q ? 1 : 0)) * 60 * dt, 5, 600);
      camObj.pan = ((camObj.pan || 0) + lookV.x * 90 * dt + 360) % 360;
      camObj.tilt = PHY.clamp((camObj.tilt || 0) + lookV.y * 60 * dt, -89, 89);
      if (cb.move) cb.move(camObj, true);
      dirty = true;
    }
    if (dirty) { dirty = false; render(); }
  }

  // ---------- 입력 ----------
  function typing() { var a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); }
  function bindInput() {
    var map = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyQ: 'q', KeyE: 'e', ShiftLeft: 'shift', ShiftRight: 'shift' };
    addEventListener('keydown', function (e) { if (typing() || !frameEl.offsetParent) return; var k = map[e.code]; if (k) { keys[k] = true; e.preventDefault(); } });
    addEventListener('keyup', function (e) { var k = map[e.code]; if (k) { keys[k] = false; if (!moving() && cb.move && camObj) cb.move(camObj, false); } });
    addEventListener('blur', function () { keys = {}; });
    // 트랙패드 두 손가락: 위아래 = 틸트, 좌우 = 팬, 핀치(ctrl) = 줌
    frameEl.addEventListener('wheel', function (e) {
      if (!camObj) return; e.preventDefault();
      if (e.ctrlKey) { if (cb.focal) cb.focal(-e.deltaY * 0.15); }
      else { camObj.pan = ((camObj.pan || 0) + e.deltaX * 0.12 + 360) % 360; camObj.tilt = PHY.clamp((camObj.tilt || 0) - e.deltaY * 0.08, -89, 89); if (cb.move) cb.move(camObj, false); dirty = true; }
    }, { passive: false });
    // 드래그 = 팬/틸트, 두 손가락 핀치 = 줌, 탭 = 선택
    var pts = {}, start = null, pinch0 = 0;
    frameEl.addEventListener('pointerdown', function (e) {
      if (e.target !== canvas) return;
      canvas.setPointerCapture(e.pointerId); pts[e.pointerId] = [e.clientX, e.clientY];
      start = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false };
      var ids = Object.keys(pts); if (ids.length === 2) pinch0 = dist(pts[ids[0]], pts[ids[1]]);
    });
    frameEl.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId] || !camObj) return;
      var prev = pts[e.pointerId]; pts[e.pointerId] = [e.clientX, e.clientY];
      var ids = Object.keys(pts);
      if (ids.length === 2) { var d = dist(pts[ids[0]], pts[ids[1]]); if (cb.focal && pinch0) cb.focal((d - pinch0) * 0.12); pinch0 = d; start.moved = true; return; }
      var dx = e.clientX - prev[0], dy = e.clientY - prev[1];
      if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) > 6) start.moved = true;
      var f = (camObj.focal || 35) / 35;
      camObj.pan = ((camObj.pan || 0) - dx * 0.15 / f + 360) % 360; camObj.tilt = PHY.clamp((camObj.tilt || 0) + dy * 0.12 / f, -89, 89);
      if (cb.move) cb.move(camObj, true); dirty = true;
    });
    function up(e) {
      if (!pts[e.pointerId]) return; delete pts[e.pointerId];
      if (start && !start.moved && Date.now() - start.t < 400) pick(e);
      if (!Object.keys(pts).length && cb.move && camObj) cb.move(camObj, false);
    }
    frameEl.addEventListener('pointerup', up); frameEl.addEventListener('pointercancel', up);
  }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function pick(e) {
    var r = canvas.getBoundingClientRect(), v = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    var rc = new THREE.Raycaster(); rc.setFromCamera(v, cam3);
    var hits = rc.intersectObjects(built, true);
    for (var i = 0; i < hits.length; i++) { var o = hits[i].object; while (o && !o.userData.id) o = o.parent; if (o && o.userData.id && o.userData.id !== 'room') { if (cb.pick) cb.pick(o.userData.id); return; } }
  }

  // 콘티용 캡처 (폴스컬러/제브라 없이)
  function capture(maxW) {
    if (!ok) return null;
    var fc = view.fc, zb = view.zebra; view.fc = false; view.zebra = 0; render();
    var c2 = document.createElement('canvas'), w = maxW || 640; c2.width = w; c2.height = Math.round(w * 9 / 16);
    c2.getContext('2d').drawImage(canvas, 0, 0, c2.width, c2.height);
    view.fc = fc; view.zebra = zb; dirty = true;
    return c2.toDataURL('image/jpeg', 0.82);
  }

  return {
    init: init, build: build, capture: capture, FC: FC,
    setView: function (v) { for (var k in v) view[k] = v[k]; dirty = true; },
    setJoy: function (x, y) { joy.x = x; joy.y = y; },
    setLook: function (x, y) { lookV.x = x; lookV.y = y; },
    redraw: function () { dirty = true; }, resize: resize,
    ok: function () { return ok; }, exposure: function () { return ex; }
  };
})();
