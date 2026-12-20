/* 앱: 상태, 저장/동기화, 속성 패널, 카메라 UI, 기록, 콘티 */
var APP = (function () {
  var D2R = Math.PI / 180;
  var proj, cut, sol, selId = null, ui = { view: 'plan', fc: false, zebra: 0, wfm: false, zebraLv: 70 };
  var undoS = [], redoS = [], lastPush = 0, lastKey = '';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid(p) { return (p || '') + Math.random().toString(36).slice(2, 9); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function now() { return Date.now(); }
  function fmtTime(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function hm(m) { m = Math.round(m || 0); return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
  function toast(t) { var el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove('on'); }, 2200); }
  function cutTitle(c) { return c.scene + '씬 ' + c.cut + '컷' + (c.ver ? ' ' + c.ver : ''); }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  // ---------- 기본 오브젝트 ----------
  var NAMES = { actor: '배우', light: '조명', reflector: '반사판', diffuser: '디퓨저', silk: '실크', gobo: '고보', floppy: '플로피', prop: '사물', window: '창문', door: '문', wall: '벽', camera: '카메라', sun: '태양' };
  function newObj(type, x, y) {
    var o = { id: uid(type.slice(0, 2)), type: type, x: Math.round(x), y: Math.round(y), pan: 0 };
    var n = cut.objects.filter(function (q) { return q.type === type; }).length + 1;
    if (type === 'actor') { o.name = '배우 ' + n; o.model = 'man'; o.pose = 'stand'; o.skin = 'light'; o.cloth = 'orig'; o.pan = 180; }
    if (type === 'light') { o.fx = 'ls600xpro'; o.acc = 'refl'; o.dim = 50; o.k = 5600; o.z = 200; o.tilt = -15; o.filters = []; o.barn = false; o.zoom = 0.5; o.on = true; }
    if (type === 'reflector') { o.w = 120; o.h = 120; o.mat = 'white'; o.shape = 'square'; o.z = 100; o.tilt = 0; }
    if (type === 'diffuser') { o.w = 120; o.h = 120; o.kind = 'full216'; o.z = 170; o.tilt = 0; }
    if (type === 'silk') { o.w = 120; o.h = 120; o.kind = 'silk12'; o.z = 170; o.tilt = 0; }
    if (type === 'gobo') { o.w = 120; o.h = 120; o.z = 150; o.tilt = 0; }
    if (type === 'floppy') { o.w = 120; o.h = 240; o.z = 150; o.tilt = 0; }
    if (type === 'prop') { o.kind = 'table'; o.name = ''; }
    if (type === 'window') { o.w = 120; o.h = 140; o.sill = 90; o.t = 10; }
    if (type === 'door') { o.w = 90; o.h = 210; o.open = 0; }
    if (type === 'wall') { o.w = 200; o.t = 15; o.h = cut.room.h; }
    if (type === 'camera') {
      o.name = '카메라 ' + n; o.body = 'fx30'; o.lens = 'tam1770'; o.focal = 35; o.iso = 800; o.f = 4; o.nd = 0; o.angle = 180; o.fps = 24; o.wb = 5600; o.z = 150; o.tilt = 0;
      // 카메라 1 (메인 캠) 설정을 그대로 복사
      var main = cut.objects.filter(function (q) { return q.type === 'camera'; })[0];
      if (main) { ['body', 'lens', 'focal', 'iso', 'f', 'nd', 'angle', 'fps', 'wb', 'z', 'tilt', 'pan'].forEach(function (k) { if (main[k] != null) o[k] = main[k]; }); o.x = main.x + 60; o.y = main.y; }
    }
    if (type === 'sun') { o.city = 'seoul'; o.date = todayStr(); o.min = 16 * 60; o.manual = false; o.dirDeg = 200; }
    if (type === 'window' || type === 'door') SOL.snapOpening(o, cut.room);
    return o;
  }
  function defaultCut(scene, cn) {
    var c = { id: uid('c'), scene: scene || 1, cut: cn || 1, ver: 'A', updated: now(), north: 0, activeCam: 'cam1',
      room: { w: 600, d: 500, h: 280, walls: true, ceiling: true, outdoor: false, wallMat: 'white', ceilMat: 'white', floorMat: 'wood' }, objects: [] };
    c.objects = [
      { id: 'a1', type: 'actor', name: '배우 1', model: 'man', pose: 'stand', skin: 'light', cloth: 'orig', x: 300, y: 230, pan: 180 },
      { id: 'l1', type: 'light', fx: 'ls600xpro', acc: 'dome90', dim: 25, k: 5600, x: 170, y: 330, z: 210, pan: 52, tilt: -16, filters: [], barn: false, zoom: 0.5, on: true },
      { id: 'l2', type: 'light', fx: 'a_200x', acc: 'fresnel', zoom: 0.4, dim: 35, k: 4300, x: 430, y: 80, z: 230, pan: 221, tilt: -19, filters: [], barn: true, barnT: 15, barnB: 30, barnL: 10, barnR: 10, on: true },
      { id: 'r1', type: 'reflector', w: 120, h: 120, mat: 'white', shape: 'square', x: 420, y: 320, z: 100, pan: 307, tilt: 5 },
      { id: 'w1', type: 'window', w: 120, h: 140, sill: 90, t: 10, x: 140, y: 0, pan: 180, wall: 'N' },
      { id: 'd1', type: 'door', w: 90, h: 210, open: 0, x: 520, y: 500, pan: 0, wall: 'S' },
      { id: 'p1', type: 'prop', kind: 'chair', name: '', x: 300, y: 260, pan: 180 },
      { id: 'cam1', type: 'camera', name: '카메라 1', body: 'fx30', lens: 'tam1770', focal: 35, iso: 800, f: 4, nd: 1, angle: 180, fps: 24, wb: 5600, x: 300, y: 440, z: 150, pan: 0, tilt: 3 }
    ];
    return c;
  }
  function newProject() { var p = { id: uid('p'), name: '내 프로젝트', updated: now(), scenes: {}, starter: true }, c = defaultCut(1, 1); c.pid = p.id; c.pristine = true; return { v: 1, projects: [p], curPid: p.id, cuts: [c], active: c.id, lenses: [], bodies: [], shots: [], logs: [] }; }

  // ---------- 로컬 저장 ----------
  var LS = 'lpz.proj.v1';
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function saveLocal() {
    clearTimeout(saveLocal.t);
    saveLocal.t = setTimeout(function () { if (!lsSet(LS, JSON.stringify(proj))) toast('이 기기 저장 공간이 부족해요'); }, 250);
  }
  function imgKey(id) { return 'lpz.img.' + id; }
  function imgSrc(ref) { if (!ref) return ''; var l = lsGet(imgKey(ref.id)); if (l) return l; return ref.asset ? '/_blob/' + ref.asset : ''; }

  // ---------- 클라우드 동기화 (db + assets) ----------
  var CL = { db: null, base: null, assets: null, dl: null, on: false, q: {}, busy: {} };
  function syncLabel(t, cls) { var el = $('sync'); el.textContent = t; el.className = 'sync ' + (cls || ''); }
  async function cloudInit() {
    try {
      if (!window.claude || !window.claude.use) { syncLabel('이 기기에만 저장', 'off'); return; }
      claude.use('downloads').then(function (d) { CL.dl = d; }).catch(function () {});
      var db = await claude.use('db'), user = await claude.use('user');
      if (!db || !user) { syncLabel('이 기기에만 저장', 'off'); return; }
      var id = await user.id(); if (!id) { syncLabel('이 기기에만 저장', 'off'); return; }
      CL.db = db; CL.base = 'data/users/' + id;
      claude.use('assets').then(function (a) { CL.assets = a; }).catch(function () {});
      syncLabel('동기화 중…', 'busy');
      await pull();
      CL.on = true; syncLabel('클라우드 동기화 켜짐', 'on');
      subscribe();
    } catch (e) { syncLabel('이 기기에만 저장', 'off'); }
  }
  function cutDoc(c) { return CL.base + '/cut_' + c.id; }
  async function pull() {
    var snap = await CL.db.collection(CL.base).get();
    var remoteIds = {};
    snap.docs.forEach(function (d) { mergeDoc(d.id, d.data()); remoteIds[d.id] = d.data(); });
    var sh = await CL.db.collection(CL.base + '/lists/shots').get(), lg = await CL.db.collection(CL.base + '/lists/logs').get();
    var rs = {}, rl = {};
    sh.docs.forEach(function (d) { mergeItem('shots', d.data()); rs[d.id] = d.data(); });
    lg.docs.forEach(function (d) { mergeItem('logs', d.data()); rl[d.id] = d.data(); });
    // 로컬에만 있거나 더 최신이면 올리기
    proj.cuts.forEach(function (c) { var r = remoteIds['cut_' + c.id]; if (!r || (r.cut && r.cut.updated < c.updated)) queue(cutDoc(c), { cut: c }); });
    var meta = remoteIds.meta; if (!meta || (meta.updated || 0) < (proj.metaUpdated || 0)) queueMeta();
    proj.shots.forEach(function (s) { var r = rs[s.id]; if (!r || (r.updated || 0) < (s.updated || 0)) pushItem('shots', s); });
    proj.logs.forEach(function (s) { var r = rl[s.id]; if (!r || (r.updated || 0) < (s.updated || 0)) pushItem('logs', s); });
    afterMerge();
  }
  function mergeDoc(id, data) {
    if (id === 'meta') {
      if ((data.updated || 0) > (proj.metaUpdated || 0)) { proj.lenses = data.lenses || []; proj.bodies = data.bodies || []; mergeProjects(data.projects || []); proj.metaUpdated = data.updated; }
      return;
    }
    if (id.indexOf('cut_') !== 0 || !data.cut) return;
    var rc = data.cut, i = proj.cuts.findIndex(function (c) { return c.id === rc.id; });
    if (!rc.pid) rc.pid = (i >= 0 && proj.cuts[i].pid) || defaultPid();
    if (i < 0) { proj.cuts.push(rc); return true; }
    if ((rc.updated || 0) > (proj.cuts[i].updated || 0)) { proj.cuts[i] = rc; return true; }
  }
  function mergeProjects(list) { list.forEach(function (p) { var q = projOf(p.id); if (!q) proj.projects.push(p); else if ((p.updated || 0) > (q.updated || 0)) proj.projects[proj.projects.indexOf(q)] = p; }); }
  function mergeItem(list, it) {
    var arr = proj[list], i = arr.findIndex(function (x) { return x.id === it.id; });
    if (i < 0) arr.push(it); else if ((it.updated || 0) > (arr[i].updated || 0)) arr[i] = it;
  }
  function afterMerge() {
    var ac = proj.cuts.filter(function (c) { return c.id === proj.active && !c.deleted; })[0] || liveCuts()[0];
    if (!ac) ac = proj.cuts.filter(function (c) { return !c.deleted; }).sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); })[0];
    if (!ac) { var c = defaultCut(1, 1); c.pid = defaultPid(); proj.cuts.push(c); ac = c; }
    if (ac !== cut) { proj.active = ac.id; cut = ac; undoS = []; redoS = []; }
    proj.curPid = cut.pid; saveLocal(); recompute(true); refreshHeader();
  }
  function subscribe() {
    try {
      CL.db.collection(CL.base).onSnapshot(function (snap) {
        if (snap.metadata && snap.metadata.fromCache) return;
        var changed = false;
        snap.docs.forEach(function (d) { if (mergeDoc(d.id, d.data())) changed = true; });
        if (changed) { var cur = proj.cuts.filter(function (c) { return c.id === proj.active; })[0]; if (cur && cur !== cut) { cut = cur; } saveLocal(); recompute(true); refreshHeader(); }
      });
    } catch (e) {}
  }
  function queue(path, data) {
    if (!CL.db) return;
    CL.q[path] = data;
    clearTimeout(queue.t); queue.t = setTimeout(flush, 1200);
  }
  function flush() {
    Object.keys(CL.q).forEach(function (path) {
      if (CL.busy[path]) return;
      var data = CL.q[path]; delete CL.q[path]; CL.busy[path] = true;
      syncLabel('동기화 중…', 'busy');
      CL.db.doc(path).set(JSON.parse(JSON.stringify(data))).then(function () { syncLabel('클라우드 동기화 켜짐', 'on'); })
        .catch(function () { syncLabel('동기화 실패 · 이 기기에 저장됨', 'off'); })
        .finally(function () { CL.busy[path] = false; if (CL.q[path]) { clearTimeout(queue.t); queue.t = setTimeout(flush, 400); } });
    });
  }
  function queueMeta() { proj.metaUpdated = proj.metaUpdated || now(); queue(CL.base + '/meta', { lenses: proj.lenses, bodies: proj.bodies, projects: proj.projects, updated: proj.metaUpdated }); }
  function pushItem(list, it) {
    if (!CL.db) return;
    var doc = clone(it);
    queue(CL.base + '/lists/' + list + '/' + it.id, doc);
  }
  function dataURLBlob(u) { var p = u.split(','), mime = p[0].match(/:(.*?);/)[1], b = atob(p[1]), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: mime }); }
  async function uploadImg(ref, dataURL) {
    if (!CL.assets) return;
    try { var r = await CL.assets.upload(dataURLBlob(dataURL), { type: 'image/jpeg' }); ref.asset = r.id; } catch (e) {}
  }
  async function storeImg(dataURL) {
    var ref = { id: uid('i') };
    await uploadImg(ref, dataURL);
    // 클라우드에 올라가면 기기 공간을 아끼려고 로컬 사본은 두지 않음
    if (!ref.asset && !lsSet(imgKey(ref.id), dataURL)) toast('이 기기 저장 공간이 부족해 이미지를 저장하지 못했어요');
    return ref;
  }

  // ---------- 변경/되돌리기 ----------
  function snapCut() { return JSON.stringify({ room: cut.room, objects: cut.objects, activeCam: cut.activeCam, north: cut.north }); }
  function pushUndo(key) {
    var t = now();
    if (key && key === lastKey && t - lastPush < 800) { lastPush = t; return; }
    undoS.push(snapCut()); if (undoS.length > 60) undoS.shift(); redoS = []; lastPush = t; lastKey = key || '';
  }
  function applySnap(s) { var d = JSON.parse(s); cut.room = d.room; cut.objects = d.objects; cut.activeCam = d.activeCam; cut.north = d.north; }
  function undo() { if (!undoS.length) return; redoS.push(snapCut()); applySnap(undoS.pop()); touched(); renderPanel(); }
  function redo() { if (!redoS.length) return; undoS.push(snapCut()); applySnap(redoS.pop()); touched(); renderPanel(); }
  function touched() { delete cut.pristine; cut.updated = now(); reaimAll(); applyRigs(); saveLocal(); queue(cutDoc(cut), { cut: cut }); recompute(true); }

  var raf3 = 0, need3 = false;
  function recompute(full) {
    sol = SOL.solve(cut);
    PL.draw();
    if (full !== false) need3 = true;
    if (need3 && ui.view === 'cam' && !raf3) raf3 = requestAnimationFrame(function () { raf3 = 0; if (need3 && ui.view === 'cam') { need3 = false; E3.build(cut, sol); } });
    updateCamBar(); updateReadouts();
  }
  function liveCuts() { var p = curProj(); return p ? cutsOf(p.id) : []; }
  function setCut(c) { cut = c; proj.active = c.id; proj.curPid = c.pid; selId = null; undoS = []; redoS = []; saveLocal(); recompute(true); refreshHeader(); renderPanel(); PL.refit(); }
  function refreshHeader() { var p = projOf(cut.pid); $('cutBtn').innerHTML = (p ? '<small class="pn">' + esc(p.name) + '</small>' : '') + '<b>' + esc(cut.scene) + '씬 ' + esc(cut.cut) + '컷</b>' + (cut.ver ? '<i>' + esc(cut.ver) + '</i>' : ''); }

  // ---------- 오브젝트 조작 ----------
  function find(id) { for (var i = 0; i < cut.objects.length; i++) if (cut.objects[i].id === id) return cut.objects[i]; return null; }
  function select(id) { var prev = selId ? find(selId) : null, nx = id ? find(id) : null; if (!prev || !nx || prev.type !== nx.type) openSec = null; selId = id; renderPanel(); PL.draw(); }
  function addObj(type) {
    if (type === 'room') { select(null); openRoom(); return; }
    if (type === 'sun' && cut.objects.some(function (o) { return o.type === 'sun'; })) { select(cut.objects.filter(function (o) { return o.type === 'sun'; })[0].id); return; }
    pushUndo();
    var c = PL.center(), x = PHY.clamp(c[0], 20, cut.room.w - 20), y = PHY.clamp(c[1], 20, cut.room.d - 20);
    var jitter = (cut.objects.length % 5) * 15;
    var o = newObj(type, x + jitter, y + jitter);
    if (type === 'light') {
      var act = nearestActor(o);
      if (act) {
        // 배우와 너무 가까우면 배우 정면 기준 45° 앞쪽, 2m 거리로 (새 조명마다 좌우 번갈아)
        if (Math.hypot(o.x - act.x, o.y - act.y) < 120) {
          var nL = cut.objects.filter(function (q) { return q.type === 'light'; }).length, side = nL % 2 ? 1 : -1;
          var ang = ((act.pan || 0) + 180 + side * 45) * D2R;
          o.x = Math.round(PHY.clamp(act.x + Math.sin(ang) * 200, 20, cut.room.w - 20)); o.y = Math.round(PHY.clamp(act.y - Math.cos(ang) * 200, 20, cut.room.d - 20));
        }
        o.aim = act.id; aimAt(o, act);
      }
    }
    cut.objects.push(o);
    if (type === 'camera' && !find(cut.activeCam)) cut.activeCam = o.id;
    selId = o.id; openSec = 0; touched(); renderPanel();
    toast(NAMES[type] + ' 추가됨' + (o.aim ? ' · ' + (find(o.aim).name || '배우') + ' 얼굴로 조준' : ''));
  }
  // 라이팅 패턴: th = 배우 정면 기준 방위각, el = 얼굴 기준 올려다보는 각, d = 거리(cm)
  var PATTERNS = [
    { id: 'butterfly', name: '버터플라이 (파라마운트)', th: 0, el: 40, d: 150, desc: '정면 위에서. 코 밑에 나비 모양 그림자가 생겨요.' },
    { id: 'loop', name: '루프', th: 35, el: 30, d: 180, desc: '코 그림자가 입꼬리 쪽 뺨으로 작게 고리처럼 떨어져요.' },
    { id: 'rembrandt', name: '렘브란트', th: 50, el: 40, d: 180, desc: '코 그림자가 45° 아래로 떨어져 반대쪽 뺨에 빛 삼각형이 생겨요.' },
    { id: 'split', name: '스플릿', th: 90, el: 5, d: 150, desc: '얼굴 축의 90°. 얼굴이 밝은 쪽과 어두운 쪽 반반으로 나뉘어요.' },
    { id: 'godfather', name: '갓파더 (탑 라이트)', th: 0, el: 75, d: 130, desc: '머리 바로 위에서. 눈두덩이 깊게 그늘져요.' },
    { id: 'short', name: '숏 라이팅', th: 45, el: 30, d: 180, side: 'far', desc: '카메라에서 먼 쪽 얼굴에 빛. 얼굴이 갸름해 보여요.' },
    { id: 'broad', name: '브로드 라이팅', th: 45, el: 30, d: 180, side: 'near', desc: '카메라 쪽 얼굴에 빛. 얼굴이 넓고 밝아 보여요.' },
    { id: 'rim', name: '림 라이트', th: 145, el: 30, d: 200, desc: '뒤쪽 옆에서 얼굴·어깨 윤곽선을 따요.' },
    { id: 'back', name: '백라이트', th: 180, el: 45, d: 200, desc: '정뒤 위에서 머리와 어깨 윤곽을 띄워요.' },
    { id: 'under', name: '언더 라이팅', th: 0, el: -35, d: 130, desc: '아래에서 위로. 공포나 불빛 연출.' }
  ];
  function patternOf(id) { for (var i = 0; i < PATTERNS.length; i++) if (PATTERNS[i].id === id) return PATTERNS[i]; return null; }
  function applyPattern(o) {
    var P = patternOf(o.preset), a = (o.aim && find(o.aim)) || nearestActor(o); if (!P || !a) return;
    var s = o.pside === 'L' ? -1 : 1;
    if (P.side) {
      var cam = SOL.activeCam(cut), pr = (a.pan || 0) * D2R;
      var side = cam ? ((cam.x - a.x) * Math.cos(pr) + (cam.y - a.y) * Math.sin(pr) >= 0 ? 1 : -1) : 1; // 카메라가 배우 기준 오른쪽이면 +1
      s = P.side === 'near' ? side : -side;
    }
    var d = o.pdist || P.d, ang = ((a.pan || 0) + s * P.th) * D2R, el = P.el * D2R, h = d * Math.cos(el), hp = SOL.headPos(a);
    o.x = Math.round(PHY.clamp(hp[0] * 100 + Math.sin(ang) * h, 10, cut.room.w - 10));
    o.y = Math.round(PHY.clamp(hp[2] * 100 - Math.cos(ang) * h, 10, cut.room.d - 10));
    o.z = Math.round(PHY.clamp(hp[1] * 100 + d * Math.sin(el), 10, cut.room.ceiling ? cut.room.h - 15 : 600));
    o.aim = a.id; aimAt(o, a);
  }
  // 배우 얼굴 자동 조준
  function nearestActor(o) { var best = null, bd = 1e9; cut.objects.forEach(function (q) { if (q.type !== 'actor') return; var d = Math.hypot(q.x - o.x, q.y - o.y); if (d < bd) { bd = d; best = q; } }); return best; }
  function aimAt(o, a) {
    var hp = SOL.headPos(a), dx = hp[0] * 100 - o.x, dy = hp[2] * 100 - o.y, hz = Math.hypot(dx, dy); if (hz < 1) return;
    var dz = hp[1] * 100 - (o.z || 0);
    o.pan = Math.round((Math.atan2(dx, -dy) / D2R + 360) % 360); o.tilt = Math.round(Math.atan2(dz, hz) / D2R);
  }
  function reaimAll() {
    cut.objects.forEach(function (o) { if (o.type !== 'light') return; if (o.preset) { applyPattern(o); return; } if (!o.aim) return; var a = find(o.aim); if (!a) { o.aim = null; return; } aimAt(o, a); });
  }
  // 조명에 붙은 플래그(디퓨저/실크/고보/플로피): 조명 기준 거리·좌우·상하
  var FRAME = ['diffuser', 'silk', 'gobo', 'floppy'];
  function applyRig(f) {
    var L = f.rig && find(f.rig.light); if (!L) { f.rig = null; return; }
    var ax = SOL.frameAxes(L.pan || 0, L.tilt || 0), r = f.rig;
    f.x = Math.round(L.x + ax.n[0] * r.dist + ax.u[0] * r.ox + ax.v[0] * r.oy);
    f.y = Math.round(L.y + ax.n[2] * r.dist + ax.u[2] * r.ox + ax.v[2] * r.oy);
    f.z = Math.round((L.z || 0) + ax.n[1] * r.dist + ax.u[1] * r.ox + ax.v[1] * r.oy);
    f.pan = L.pan || 0; f.tilt = L.tilt || 0;
  }
  function rigFromPos(f) {
    var L = f.rig && find(f.rig.light); if (!L) return;
    var ax = SOL.frameAxes(L.pan || 0, L.tilt || 0), d = [f.x - L.x, (f.z || 0) - (L.z || 0), f.y - L.y], dot = function (a) { return d[0] * a[0] + d[1] * a[1] + d[2] * a[2]; };
    f.rig.dist = Math.round(dot(ax.n)); f.rig.ox = Math.round(dot(ax.u)); f.rig.oy = Math.round(dot(ax.v));
  }
  function applyRigs() { cut.objects.forEach(function (f) { if (FRAME.indexOf(f.type) >= 0 && f.rig) applyRig(f); }); }
  function nearestLight(f) { var best = null, bd = 1e9; cut.objects.forEach(function (q) { if (q.type !== 'light') return; var d = Math.hypot(q.x - f.x, q.y - f.y); if (d < bd) { bd = d; best = q; } }); return bd < 250 ? best : null; }
  function flagsOf(L) { return cut.objects.filter(function (f) { return FRAME.indexOf(f.type) >= 0 && (f.rig ? f.rig.light === L.id : nearestLight(f) === L); }); }
  function addFlag(L, type) {
    pushUndo();
    var f = newObj(type, L.x, L.y), rig = { light: L.id, dist: 70, ox: 0, oy: 0 };
    if (type === 'silk') rig.dist = 90;
    if (type === 'gobo') { rig.dist = 90; rig.oy = 70; }
    if (type === 'floppy') { rig.dist = 110; rig.ox = -90; }
    f.rig = rig; applyRig(f); cut.objects.push(f); touched(); renderPanel();
    toast(NAMES[type] + '를 ' + objLabel(L) + '에 붙였어요');
  }
  function setFrameType(f, type) {
    f.type = type;
    if (type === 'diffuser') f.kind = 'full216'; else if (type === 'silk') f.kind = 'silk12'; else delete f.kind;
    if (type === 'floppy' && f.h <= 120) f.h = 240; if (type !== 'floppy' && f.h === 240) f.h = 120;
  }
  function delObj(id) { pushUndo(); cut.objects = cut.objects.filter(function (o) { return o.id !== id && !(o.rig && o.rig.light === id); }); if (cut.activeCam === id) { var c = cut.objects.filter(function (o) { return o.type === 'camera'; })[0]; cut.activeCam = c ? c.id : null; } selId = null; touched(); renderPanel(); }
  function dupObj(id) { var o = find(id); if (!o || o.type === 'sun') return; pushUndo(); var n = clone(o); n.id = uid(o.type.slice(0, 2)); n.x += 30; n.y += 30; if (n.name) n.name += ' 복사'; if (n.rig) n.rig = null; cut.objects.push(n); selId = n.id; touched(); renderPanel(); }

  // ---------- 속성 패널 ----------
  var roomMode = false;
  function openRoom() { roomMode = true; selId = null; openSec = 0; renderPanel(); PL.draw(); }
  function opts(list, cur) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
  function F(k, l, t, x) { x = x || {}; x.k = k; x.l = l; x.t = t; return x; }
  function lensesAll() { return DATA.lenses.concat(proj.lenses || []); }
  function bodiesAll() { return DATA.bodies.concat(proj.bodies || []); }
  function lensOf(c) { var l = lensesAll(); for (var i = 0; i < l.length; i++) if (l[i].id === c.lens) return l[i]; return l[0]; }
  function bodyOf(c) { var l = bodiesAll(); for (var i = 0; i < l.length; i++) if (l[i].id === c.body) return l[i]; return l[0]; }
  function posFields(o, z, tilt) {
    var f = [F('x', 'X (가로)', 'num', { u: 'cm' }), F('y', 'Y (세로)', 'num', { u: 'cm' })];
    if (z) f.push(F('z', z, 'range', { min: 0, max: Math.max(400, cut.room.h + 50), step: 1, u: 'cm' }));
    f.push(F('pan', '팬 (좌우 방향)', 'range', { min: 0, max: 359, step: 1, u: '°' }));
    if (tilt) f.push(F('tilt', '틸트 (상하)', 'range', { min: -90, max: 90, step: 1, u: '°' }));
    return f;
  }
  function fixtureOpts() {
    var groups = {}; DATA.fixtures.forEach(function (f) { var g = f.brand + ' · ' + f.series; (groups[g] = groups[g] || []).push(f); });
    return groups;
  }
  function schema(o) {
    var S = [];
    if (o.type === 'light') {
      var fx = PHY.fixtureById(o.fx), cob = fx.type === 'cob', a = DATA.accMap[o.acc] || DATA.accMap.refl;
      var main = [F('fx', '조명기', 'fx'), F('on', '켜기', 'tog'), F('dim', '디머', 'range', { min: 0, max: 100, step: 1, u: '%' })];
      if (fx.kMin === fx.kMax) main.push(F('_k', '색온도', 'info', { html: fx.kMin + 'K 고정 (데이라이트)' }));
      else main.push(F('k', '색온도', 'range', { min: fx.kMin, max: fx.kMax, step: 50, u: 'K' }));
      S.push({ h: '조명기', rows: main });
      var pat = patternOf(o.preset), hasActor = cut.objects.some(function (q) { return q.type === 'actor'; });
      var lr = [F('preset', '패턴', 'sel', { opts: [['', '없음 (직접 배치)']].concat(PATTERNS.map(function (x) { return [x.id, x.name]; })) })];
      if (pat) {
        lr.push(F('_pd', '', 'info', { html: esc(pat.desc) }));
        if (!pat.side && pat.th > 0 && pat.th < 180) lr.push(F('pside', '키 방향', 'sel', { opts: [['R', '배우 기준 오른쪽'], ['L', '배우 기준 왼쪽']] }));
        if (pat.side) lr.push(F('_ps', '', 'info', { html: '지금 보는 카메라 위치를 기준으로 쪽을 정해요.' }));
        lr.push(F('pdist', '거리', 'range', { min: 60, max: 500, step: 5, u: 'cm', def: pat.d }));
        lr.push(F('_pn', '', 'info', { html: '배우가 움직이거나 방향을 바꾸면 조명이 따라가요. 조명을 직접 옮기면 패턴이 해제돼요.' }));
      } else lr.push(F('_pn', '', 'info', { html: hasActor ? '패턴을 고르면 조명이 배우 얼굴 기준 위치·높이로 옮겨가고 얼굴을 조준해요.' : '배우를 먼저 추가하세요.' }));
      S.push({ h: '라이팅', rows: lr });
      var accR = [];
      if (cob) accR.push(F('acc', '액세서리', 'sel', { opts: DATA.acc.map(function (x) { return [x.id, x.name]; }) }));
      if ((cob && a.fresnel) || fx.type === 'focus') accR.push(F('zoom', '스팟 ↔ 플러드', 'range', { min: 0, max: 1, step: 0.01, fmt: function (v) { return Math.round(v * 100) + '%'; } }));
      if ((cob && a.soft) || fx.type === 'panel') accR.push(F('grid', '그리드', 'tog'));
      if (cob && a.lantern) accR.push(F('skirt', '차광 스커트', 'tog'));
      var omni = fx.type === 'bulb' || (cob && a.lantern && !o.skirt);
      if (!omni) {
        accR.push(F('barn', '반도어', 'tog'));
        if (o.barn) [['barnT', '위 날개'], ['barnB', '아래 날개'], ['barnL', '왼쪽 날개'], ['barnR', '오른쪽 날개']].forEach(function (b) { accR.push(F(b[0], b[1] + ' 닫힘', 'range', { min: 0, max: 90, step: 1, u: '°', def: 20 })); });
      }
      if (!cob && fx.type !== 'focus') accR.push(F('_n', '', 'info', { html: '이 기종은 보웬스 액세서리 대신 기본 확산면을 사용해요.' }));
      S.push({ h: '액세서리', rows: accR });
      S.push({ h: '필터 (젤)', rows: [F('filters', '', 'chips', { opts: DATA.filters })] });
      var actors = cut.objects.filter(function (q) { return q.type === 'actor'; });
      var pr2 = posFields(o, '높이 (지면에서)', true);
      if (actors.length) pr2.unshift(F('aim', '배우 얼굴 자동 조준', 'sel', { opts: [['', '끄기 (직접 조절)']].concat(actors.map(function (q) { return [q.id, (q.name || '배우') + ' 얼굴']; })), note: function () { return o.aim ? '조명이나 배우를 옮겨도 계속 얼굴을 향해요. 팬·틸트를 직접 돌리면 꺼져요.' : ''; } }));
      S.push({ h: '위치 · 방향', rows: pr2 });
      S.push({ h: '플래그', rows: [F('_fl', '', 'flags')] });
      S.push({ h: '계산값', rows: [F('_r', '', 'readout', { id: 'ro_light' })] });
    } else if (o.type === 'actor') {
      var rows = [F('name', '이름', 'text'), F('model', '모델', 'sel', { opts: Object.keys(DATA.actorModels).map(function (k) { return [k, DATA.actorModels[k].name]; }) }),
        F('pose', '포즈', 'sel', { opts: Object.keys(DATA.poses).map(function (k) { return [k, DATA.poses[k].name]; }) })];
      rows.push(F('skin', '피부 톤', 'sel', { opts: Object.keys(DATA.skins).map(function (k) { return [k, DATA.skins[k].name]; }) })); if (o.model !== 'mannequin') { var isGlb = !!(DATA.actorModels[o.model] || {}).glb; rows.push(F('cloth', '의상', 'sel', { opts: (isGlb ? [['orig', '원본 옷']] : []).concat([['gray', '회색 (18%)'], ['white', '흰색'], ['black', '검정']]) })); rows.push(F('hairCol', '머리색', 'sel', { opts: Object.keys(DATA.hairCols).map(function (k) { return [k, DATA.hairCols[k].name]; }) })); } else rows.push(F('hairCol', '머리색', 'sel', { opts: Object.keys(DATA.hairCols).map(function (k) { return [k, DATA.hairCols[k].name]; }) }));
      S.push({ h: '배우', rows: rows });
      S.push({ h: '위치 · 방향', rows: posFields(o) });
      S.push({ h: '얼굴 조도 (돔 노출계를 얼굴 정면으로 댄 값)', rows: [F('_r', '', 'readout', { id: 'ro_actor' })] });
    } else if (o.type === 'camera') {
      var lens = lensOf(o), body = bodyOf(o);
      S.push({ h: '카메라', rows: [F('name', '이름', 'text'), F('body', '바디', 'sel', { opts: bodiesAll().map(function (b) { return [b.id, b.name]; }) }),
        F('lens', '렌즈', 'sel', { opts: lensesAll().map(function (l) { return [l.id, l.name]; }) }),
        lens.min === lens.max ? F('_f', '초점거리', 'info', { html: lens.min + 'mm 단렌즈' }) : F('focal', '초점거리', 'range', { min: lens.min, max: lens.max, step: 1, u: 'mm', note: function () { return eqNote(o); } }),
        F('_act', '', 'btns', { btns: [['view', o.id === cut.activeCam ? '지금 이 카메라로 보는 중' : '이 카메라로 보기'], ['lenses', '렌즈 관리']] })] });
      S.push({ h: '노출', rows: [F('iso', 'ISO', 'sel', { opts: body.isos.map(function (v) { return [v, v + (body.base && body.base.indexOf(v) >= 0 ? ' (베이스)' : '')]; }) }),
        F('f', '조리개', 'sel', { opts: DATA.stops.filter(function (s) { return s >= lens.fmax - 0.01; }).map(function (s) { return [s, 'F' + s]; }) }),
        F('nd', 'ND', 'range', { min: 0, max: 10, step: 1, u: '스톱' }),
        F('angle', '셔터 개각도', 'sel', { opts: [[45, '45°'], [90, '90°'], [144, '144°'], [172.8, '172.8°'], [180, '180°'], [270, '270°'], [360, '360°']] }),
        F('fps', '프레임', 'sel', { opts: [[23.976, '23.98'], [24, '24'], [25, '25'], [29.97, '29.97'], [30, '30'], [50, '50'], [59.94, '59.94'], [60, '60'], [120, '120']], note: function () { return '셔터 1/' + Math.round(1 / PHY.shutterTime(o)); } }),
        F('wb', '화이트밸런스', 'range', { min: 2000, max: 10000, step: 100, u: 'K' })] });
      S.push({ h: '위치 · 방향', rows: posFields(o, '높이', true) });
    } else if (o.type === 'reflector') {
      S.push({ h: '반사판', rows: [F('mat', '재질', 'sel', { opts: DATA.reflMats.map(function (m) { return [m.id, m.name]; }) }), F('shape', '모양', 'sel', { opts: [['square', '사각 판'], ['round', '원형 접이식']] }),
        F('w', '가로', 'num', { u: 'cm' }), F('h', '세로', 'num', { u: 'cm' })] });
      S.push({ h: '위치 · 방향', rows: posFields(o, '중심 높이', true) });
      S.push({ h: '계산값', rows: [F('_r', '', 'readout', { id: 'ro_refl' })] });
    } else if (o.type === 'diffuser' || o.type === 'silk') {
      var kinds = o.type === 'diffuser' ? DATA.diffKinds : DATA.silkKinds;
      S.push({ h: o.type === 'diffuser' ? '디퓨저' : '실크', rows: [frameTypeF(), rigInfo(o), F('kind', '종류', 'sel', { opts: kinds.map(function (k) { return [k.id, k.name + ' · 투과 ' + Math.round(k.t * 100) + '%']; }) }), F('w', '가로', 'num', { u: 'cm' }), F('h', '세로', 'num', { u: 'cm' }),
        F('_n', '', 'info', { html: o.type === 'diffuser' ? '빛을 강하게 흩뿌려 고르게 만들어요. 조명 정면에 세워야 계산돼요.' : '방향감을 남기면서 부드럽게 해요. 조명 정면에 세워야 계산돼요.' })] });
      S.push({ h: '위치 · 방향', rows: posFields(o, '중심 높이', true) });
      S.push({ h: '계산값', rows: [F('_r', '', 'readout', { id: 'ro_diff' })] });
    } else if (o.type === 'gobo' || o.type === 'floppy') {
      S.push({ h: o.type === 'gobo' ? '고보 (빛 차단)' : '플로피 (큰 고보)', rows: [frameTypeF(), rigInfo(o), F('w', '가로', 'num', { u: 'cm' }), F('h', '세로', 'num', { u: 'cm' }), F('_n', '', 'info', { html: '피사체에 가까울수록 커팅 라인이 선명하고, 조명에 가까울수록 흐려져요.' })] });
      S.push({ h: '위치 · 방향', rows: posFields(o, '중심 높이', true) });
    } else if (o.type === 'prop') {
      var pd = DATA.props[o.kind] || DATA.props.box, pr = [F('kind', '종류', 'sel', { opts: Object.keys(DATA.props).map(function (k) { return [k, DATA.props[k].name]; }) }), F('name', '이름', 'text', { ph: pd.name }),
        F('w', '가로', 'num', { u: 'cm', def: pd.w }), F('d', '깊이', 'num', { u: 'cm', def: pd.d })];
      if (o.kind !== 'pillar') pr.push(F('h', '높이', 'num', { u: 'cm', def: pd.h }));
      S.push({ h: '사물', rows: pr });
      S.push({ h: '위치 · 방향', rows: posFields(o) });
    } else if (o.type === 'window') {
      S.push({ h: '창문', rows: [F('w', '가로 (X)', 'num', { u: 'cm' }), F('t', '두께 (Y)', 'num', { u: 'cm' }), F('h', '높이 (Z)', 'num', { u: 'cm' }), F('sill', '설치 높이', 'num', { u: 'cm' }),
        F('_n', '', 'info', { html: o.wall ? { N: '위쪽', S: '아래쪽', W: '왼쪽', E: '오른쪽' }[o.wall] + ' 벽에 붙어 있어요. 태양광이 이 창으로 들어와요.' : '벽 가까이 끌어다 놓으면 벽에 붙어요.' })] });
      S.push({ h: '위치', rows: [F('x', 'X', 'num', { u: 'cm' }), F('y', 'Y', 'num', { u: 'cm' })] });
    } else if (o.type === 'door') {
      S.push({ h: '문', rows: [F('open', '열림', 'range', { min: 0, max: 100, step: 1, u: '%' }), F('w', '가로', 'num', { u: 'cm' }), F('h', '높이', 'num', { u: 'cm' }),
        F('_n', '', 'info', { html: o.wall ? '벽에 붙어 있어요.' : '벽 가까이 끌어다 놓으면 벽에 붙어요.' })] });
      S.push({ h: '위치', rows: [F('x', 'X', 'num', { u: 'cm' }), F('y', 'Y', 'num', { u: 'cm' })] });
    } else if (o.type === 'wall') {
      S.push({ h: '벽', rows: [F('w', '길이', 'num', { u: 'cm' }), F('t', '두께', 'num', { u: 'cm' }), F('h', '높이', 'num', { u: 'cm' })] });
      S.push({ h: '위치 · 방향', rows: posFields(o) });
    } else if (o.type === 'sun') {
      S.push({ h: '시간', rows: [F('city', '장소', 'sel', { opts: DATA.cities.map(function (c) { return [c.id, c.name]; }) }), F('date', '날짜', 'date'),
        F('min', '시각', 'range', { min: 0, max: 1439, step: 5, fmt: hm }),
        F('_p', '', 'btns', { btns: [['sb_am', '아침 블루아워'], ['sg_am', '아침 골든아워'], ['noon', '정오'], ['sg_pm', '저녁 골든아워'], ['sb_pm', '저녁 블루아워']] })] });
      var dirRows = [F('manual', '빛이 오는 방향 직접 지정', 'tog')];
      if (o.manual) dirRows.push(F('dirDeg', '방향 (도면 위쪽 = 0°)', 'range', { min: 0, max: 359, step: 1, u: '°' }));
      else dirRows.push(F('@north', '도면의 북쪽 방향', 'range', { min: 0, max: 359, step: 1, u: '°', note: function () { return '오른쪽 위 나침반 N이 실제 북쪽이 되게 맞춰주세요'; } }));
      S.push({ h: '방향', rows: dirRows });
      S.push({ h: '계산값', rows: [F('_r', '', 'readout', { id: 'ro_sun' })] });
    }
    return S;
  }
  function frameTypeF() { return F('type', '종류', 'sel', { opts: [['diffuser', '디퓨저'], ['silk', '실크'], ['gobo', '고보 (플래그)'], ['floppy', '플로피']] }); }
  function rigInfo(o) { var L = o.rig && find(o.rig.light); return F('_rig', '', 'info', { html: L ? esc(objLabel(L)) + '에 붙어 있어 조명을 따라 움직여요. 조명의 <b>플래그</b> 탭에서 거리·위치를 조절하세요. <button type="button" class="btn sm" data-unrig="' + o.id + '">떼어내기</button>' : '따로 세운 프레임이에요.' }); }
  function roomSchema() {
    var sm = DATA.surfMats.map(function (m) { return [m.id, m.name + ' (반사 ' + Math.round(m.rho * 100) + '%)']; });
    return [
      { h: '공간 크기', rows: [F('w', '가로', 'num', { u: 'cm' }), F('d', '세로', 'num', { u: 'cm' }), F('h', '층고', 'num', { u: 'cm' })] },
      { h: '구성', rows: [F('walls', '벽', 'tog'), F('ceiling', '천장', 'tog'), F('outdoor', '야외 (바닥만)', 'tog')] },
      { h: '재질 (바운스 계산)', rows: [F('wallMat', '벽', 'sel', { opts: sm }), F('ceilMat', '천장', 'sel', { opts: sm }), F('floorMat', '바닥', 'sel', { opts: sm })] },
      { h: '방위', rows: [F('@north', '도면의 북쪽 방향', 'range', { min: 0, max: 359, step: 1, u: '°' })] }
    ];
  }
  function val(t, k, def) { if (k[0] === '@') return cut[k.slice(1)] || 0; var v = t[k]; return v == null ? def : v; }
  function rowHTML(t, f) {
    var v = val(t, f.k, f.def), id = 'f_' + f.k.replace('@', '_');
    var lab = f.l ? '<span class="lb">' + esc(f.l) + '</span>' : '';
    var note = f.note ? '<small class="nt" data-note="' + f.k + '">' + esc(f.note()) + '</small>' : '';
    if (f.t === 'num') return '<label class="f">' + lab + '<span class="ctl"><input id="' + id + '" type="number" inputmode="decimal" data-k="' + f.k + '" data-t="num" value="' + esc(v == null ? '' : v) + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + '><i>' + (f.u || '') + '</i></span></label>';
    if (f.t === 'range') {
      var shown = f.fmt ? f.fmt(v) : v;
      return '<label class="f rgf">' + lab + '<span class="ctl rg"><input id="' + id + '" type="range" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" data-k="' + f.k + '" data-t="num" value="' + esc(v) + '">' +
        (f.fmt ? '<output data-out="' + f.k + '">' + esc(shown) + '</output>' : '<input class="n" type="number" inputmode="decimal" data-k="' + f.k + '" data-t="num" value="' + esc(v) + '" aria-label="' + esc(f.l) + ' 값">') + '<i>' + (f.u || '') + '</i></span>' + note + '</label>';
    }
    if (f.t === 'sel') return '<label class="f">' + lab + '<span class="ctl"><select id="' + id + '" data-k="' + f.k + '" data-t="' + (typeof f.opts[0][0] === 'number' ? 'num' : 'str') + '">' + opts(f.opts, v) + '</select></span>' + note + '</label>';
    if (f.t === 'fx') {
      var g = fixtureOpts(), h = '';
      Object.keys(g).forEach(function (k) { h += '<optgroup label="' + esc(k) + '">' + g[k].map(function (x) { return '<option value="' + x.id + '"' + (x.id === v ? ' selected' : '') + '>' + esc(x.name) + ' · ' + x.watt + 'W</option>'; }).join('') + '</optgroup>'; });
      return '<label class="f">' + lab + '<span class="ctl"><select id="' + id + '" data-k="fx" data-t="str">' + h + '</select></span></label>';
    }
    if (f.t === 'tog') return '<label class="f tg">' + lab + '<span class="ctl"><input id="' + id + '" type="checkbox" role="switch" data-k="' + f.k + '" data-t="bool"' + (v ? ' checked' : '') + '><b class="sw"></b></span></label>';
    if (f.t === 'text') return '<label class="f">' + lab + '<span class="ctl"><input id="' + id + '" type="text" data-k="' + f.k + '" data-t="str" value="' + esc(v || '') + '"' + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '') + '></span></label>';
    if (f.t === 'date') return '<label class="f">' + lab + '<span class="ctl"><input id="' + id + '" type="date" data-k="' + f.k + '" data-t="str" value="' + esc(v || '') + '"></span></label>';
    if (f.t === 'chips') return '<div class="chips">' + f.opts.map(function (x) { var on = (t[f.k] || []).indexOf(x.id) >= 0; return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-chip="' + f.k + '" data-v="' + x.id + '" aria-pressed="' + on + '">' + esc(x.name) + '</button>'; }).join('') + '</div><p class="hint">여러 장 겹칠 수 있어요. 색온도와 광량 변화는 추정이에요.</p>';
    if (f.t === 'btns') return '<div class="btns">' + f.btns.map(function (b) { return '<button type="button" class="btn sm" data-act="' + b[0] + '">' + esc(b[1]) + '</button>'; }).join('') + '</div>';
    if (f.t === 'info') return '<p class="info">' + f.html + '</p>';
    if (f.t === 'flags') return flagsHTML(t);
    if (f.t === 'readout') return '<div class="ro" id="' + f.id + '"></div>';
    return '';
  }
  function flagsHTML(L) {
    var h = '<div class="btns">' + FRAME.map(function (ty) { return '<button type="button" class="btn sm" data-addflag="' + ty + '">+ ' + NAMES[ty] + '</button>'; }).join('') + '</div>';
    var list = flagsOf(L);
    if (!list.length) return h + '<p class="hint">조명 앞에 디퓨저·실크를 대거나 고보·플로피로 빛을 자를 수 있어요. 붙인 프레임은 조명을 따라 움직여요.</p>';
    return h + list.map(function (f) {
      var r = f.rig || { dist: 0, ox: 0, oy: 0 }, kinds = f.type === 'diffuser' ? DATA.diffKinds : f.type === 'silk' ? DATA.silkKinds : null;
      function rg(k, l, min, max) { return '<label class="f rgf"><span class="lb">' + l + '</span><span class="ctl rg"><input type="range" min="' + min + '" max="' + max + '" step="1" data-fid="' + f.id + '" data-fk="' + k + '" value="' + (r[k] || 0) + '"><input class="n" type="number" inputmode="decimal" data-fid="' + f.id + '" data-fk="' + k + '" value="' + (r[k] || 0) + '" aria-label="' + l + '"><i>cm</i></span></label>'; }
      return '<div class="flag"><div class="fh"><select data-fid="' + f.id + '" data-fk="type" aria-label="프레임 종류">' + opts([['diffuser', '디퓨저'], ['silk', '실크'], ['gobo', '고보'], ['floppy', '플로피']], f.type) + '</select>' +
        (kinds ? '<select data-fid="' + f.id + '" data-fk="kind" aria-label="원단">' + opts(kinds.map(function (k) { return [k.id, k.name]; }), f.kind) + '</select>' : '') +
        '<button type="button" class="btn sm warn" data-delflag="' + f.id + '">삭제</button></div>' +
        (f.rig ? '' : '<p class="hint">따로 세운 프레임이에요. 아래를 움직이면 이 조명에 붙어요.</p>') +
        rg('dist', '조명에서 거리', 10, 400) + rg('ox', '좌우', -200, 200) + rg('oy', '상하', -200, 200) +
        '<label class="f"><span class="lb">크기</span><span class="ctl"><input class="sz" type="number" inputmode="decimal" data-fid="' + f.id + '" data-fk="w" value="' + f.w + '" aria-label="가로"><i>×</i><input class="sz" type="number" inputmode="decimal" data-fid="' + f.id + '" data-fk="h" value="' + f.h + '" aria-label="세로"><i>cm</i></span></label></div>';
    }).join('');
  }
  var panelTarget = null, openSec = null;
  // 선택한 오브젝트 아래 작은 버튼 줄 + 누르면 뜨는 작은 팝업
  function sections() {
    var o = selId ? find(selId) : null;
    if (o) { roomMode = false; return { o: o, S: schema(o), t: o }; }
    if (roomMode) return { o: null, S: roomSchema(), t: cut.room };
    return null;
  }
  var othersOpen = false;
  function closeOthers() { othersOpen = false; }
  function otherObjs() { return cut.objects.filter(function (q) { return ['light', 'actor', 'reflector'].indexOf(q.type) < 0 && !q.rig; }); }
  function chipLabel(q) {
    var base = objLabel(q); if (q.type !== 'light') return base;
    var same = cut.objects.filter(function (x) { return x.type === 'light' && x.fx === q.fx; }); return same.length > 1 ? base + ' ' + (same.indexOf(q) + 1) : base;
  }
  function camSwitchHTML() {
    if (ui.view !== 'cam') return '';
    var cams = cut.objects.filter(function (q) { return q.type === 'camera'; }); if (cams.length < 1) return '';
    if (window.innerWidth < 600) return '<span class="camsw"><select data-camsel aria-label="카메라 바꾸기">' + opts(cams.map(function (c) { return [c.id, c.name || '카메라']; }), cut.activeCam) + '</select></span>';
    return '<span class="camsw" role="group" aria-label="카메라 바꾸기">' + cams.map(function (c) { return '<button type="button" class="obt cam" data-cam="' + c.id + '" aria-pressed="' + (c.id === cut.activeCam) + '">' + esc(c.name || '카메라') + '</button>'; }).join('') + '</span>';
  }
  function renderOthers() {
    var p = $('pop');
    if (!othersOpen || sections()) { if (!sections()) p.hidden = true; return; }
    var list = otherObjs();
    $('popT').textContent = '오브젝트';
    $('popBody').innerHTML = list.length ? '<ul class="list">' + list.map(function (q) { return '<li><button type="button" class="row" data-pick="' + q.id + '"><span>' + esc(objLabel(q)) + '</span><small>' + esc(NAMES[q.type]) + '</small></button></li>'; }).join('') + '</ul>' : '<p class="hint">창문, 문, 벽, 사물, 따로 세운 프레임, 카메라, 태양이 여기에 모여요.</p>';
    p.hidden = false; placePop(true);
  }
  function tabName(sec, i, o) { return i === 0 && o ? objLabel(o) : sec.h.replace(/\s*\(.*\)/, ''); }
  function renderPanel() {
    var bar = $('obTabs'), info = sections(), act = $('obAct');
    var camSw = camSwitchHTML();
    if (!info) {
      panelTarget = null; openSec = null;
      var L = cut.objects.filter(function (q) { return q.type === 'light'; }), A = cut.objects.filter(function (q) { return q.type === 'actor'; }), R = cut.objects.filter(function (q) { return q.type === 'reflector'; });
      var others = otherObjs();
      function chips(list) { return list.map(function (q) { return '<button type="button" class="obt" data-pick="' + q.id + '">' + esc(chipLabel(q)) + '</button>'; }).join(''); }
      bar.innerHTML = (L.length ? '<span class="obh">조명</span>' + chips(L) : '') + (A.length ? '<span class="obh">배우</span>' + chips(A) : '') + (R.length ? '<span class="obh">반사판</span>' + chips(R) : '') +
        '<button type="button" class="obt" data-others aria-expanded="' + othersOpen + '">오브젝트 ' + others.length + '</button>';
      act.innerHTML = camSw; renderOthers(); return;
    }
    othersOpen = false;
    panelTarget = info.t;
    if (openSec != null && openSec >= info.S.length) openSec = null;
    bar.innerHTML = info.S.map(function (sec, i) { return '<button type="button" class="obt' + (i === 0 ? ' main' : '') + '" data-sec="' + i + '" aria-expanded="' + (openSec === i) + '">' + esc(tabName(sec, i, info.o)) + '</button>'; }).join('');
    act.innerHTML = camSw + '<button type="button" class="obt x" data-act="close" aria-label="선택 해제">✕</button>';
    renderPop();
  }
  function renderPop() {
    var info = sections(), p = $('pop');
    if (!info || openSec == null) { p.hidden = true; return; }
    var sec = info.S[openSec];
    $('popT').textContent = openSec === 0 && info.o ? objLabel(info.o) : sec.h;
    $('popBody').innerHTML = sec.rows.map(function (f) { return rowHTML(info.t, f); }).join('') +
      (openSec === 0 && info.o ? '<div class="btns pa">' + (info.o.type !== 'sun' ? '<button type="button" class="btn sm" data-act="dup">복제</button>' : '') + '<button type="button" class="btn sm warn" data-act="del">삭제</button></div>' : '');
    p.hidden = false; placePop(); updateReadouts();
  }
  function placePop(oth) {
    var btn = $('obTabs').querySelector(oth ? '[data-others]' : '[data-sec="' + openSec + '"]'), bar = $('objbar'), p = $('pop');
    if (!btn) return;
    var left = btn.getBoundingClientRect().left - bar.getBoundingClientRect().left;
    p.style.left = Math.max(8, Math.min(left, bar.clientWidth - p.offsetWidth - 8)) + 'px';
    // 위/아래 중 넓은 쪽으로 열어서 화면(도면·카메라)을 덜 가리게
    var r = bar.getBoundingClientRect(), above = r.top - $('top').getBoundingClientRect().bottom - 12, below = $('add').getBoundingClientRect().top - r.bottom - 12;
    // 3D 카메라 화면에서는 항상 아래로 (카메라 화면을 가리지 않게)
    var down = ui.view === 'cam' ? true : below > above + 40;
    if (ui.view === 'cam') below = window.innerHeight - r.bottom - 10;
    p.style.top = down ? 'calc(100% + 8px)' : 'auto'; p.style.bottom = down ? 'auto' : 'calc(100% + 8px)';
    p.style.maxHeight = Math.max(160, Math.min(down ? below : above, 460)) + 'px';
  }
  function objLabel(o) {
    if (o.type === 'light') return PHY.fixtureById(o.fx).name;
    if (o.type === 'prop') return o.name || (DATA.props[o.kind] || DATA.props.box).name;
    return o.name || NAMES[o.type];
  }
  function setVal(t, k, v, live) {
    var o = selId ? find(selId) : null;
    if (k === 'type' && o && FRAME.indexOf(o.type) >= 0) { setFrameType(o, v); touchedLive(false); renderPanel(); return; }
    if (k === 'aim') { v = v || null; }
    if (k[0] === '@') cut[k.slice(1)] = v; else t[k] = v;
    if (o && o.type === 'light' && ['x', 'y', 'z', 'pan', 'tilt'].indexOf(k) >= 0 && o.preset) { o.preset = null; var ps = $('objbar').querySelector('[data-k="preset"]'); if (ps) ps.value = ''; }
    if (k === 'preset' && v) { o.pdist = (patternOf(v) || {}).d; if (!o.pside) o.pside = 'R'; }
    if (o && o.type === 'light' && (k === 'pan' || k === 'tilt') && o.aim) { o.aim = null; var as = $('objbar').querySelector('[data-k="aim"]'); if (as) as.value = ''; var an = $('objbar').querySelector('[data-note="aim"]'); if (an) an.textContent = ''; }
    if (o && o.rig && ['x', 'y', 'z', 'pan', 'tilt'].indexOf(k) >= 0) { if (k === 'pan' || k === 'tilt') o.rig = null; else rigFromPos(o); }
    if (o && o.type === 'light' && k === 'fx') { var fx = PHY.fixtureById(v); o.k = PHY.clamp(o.k || 5600, fx.kMin, fx.kMax); if (fx.type !== 'cob') o.acc = 'refl'; }
    if (o && o.type === 'camera' && k === 'lens') { var l = lensOf(o); o.focal = PHY.clamp(o.focal || l.min, l.min, l.max); if (o.f < l.fmax) o.f = l.fmax; }
    if (o && (o.type === 'window' || o.type === 'door') && (k === 'x' || k === 'y' || k === 'w')) SOL.snapOpening(o, cut.room);
    if (!o && t === cut.room) { cut.objects.forEach(function (q) { if (q.type === 'window' || q.type === 'door') SOL.snapOpening(q, cut.room); }); }
    touchedLive(live);
    var rerender = ['fx', 'acc', 'barn', 'lens', 'body', 'model', 'hairCol', 'manual', 'kind', 'skirt', 'grid', 'type', 'aim', 'pose', 'preset', 'pside'].indexOf(k) >= 0;
    if (rerender) renderPanel();
  }
  var liveT = 0;
  function touchedLive(live) {
    delete cut.pristine; cut.updated = now();
    reaimAll(); applyRigs();
    var so = selId && find(selId); if (so && (so.aim || so.rig)) ['pan', 'tilt', 'x', 'y', 'z'].forEach(function (k) { if (so[k] != null) syncPanelField(k, so[k]); });
    recompute(true);
    if (!live) { saveLocal(); queue(cutDoc(cut), { cut: cut }); }
    else { clearTimeout(liveT); liveT = setTimeout(function () { saveLocal(); queue(cutDoc(cut), { cut: cut }); }, 600); }
  }
  function bindPanel() {
    var p = $('objbar');
    function read(el) { var t = el.dataset.t; if (t === 'bool') return el.checked; if (t === 'num') { var n = parseFloat(el.value); return isNaN(n) ? 0 : n; } return el.value; }
    function flagSet(el, live) {
      var f = find(el.dataset.fid); if (!f) return; var k = el.dataset.fk, v = el.tagName === 'SELECT' ? el.value : parseFloat(el.value);
      if (el.tagName !== 'SELECT' && isNaN(v)) return;
      pushUndo('fl' + k + f.id);
      if (k === 'type') setFrameType(f, v); else if (k === 'kind' || k === 'w' || k === 'h') f[k] = v;
      else { if (!f.rig) { f.rig = { light: selId, dist: 0, ox: 0, oy: 0 }; rigFromPos(f); } f.rig[k] = v; }
      touchedLive(live);
      p.querySelectorAll('[data-fid="' + f.id + '"][data-fk="' + k + '"]').forEach(function (x) { if (x !== el) x.value = el.value; });
      if (k === 'type' || (!live && el.tagName === 'SELECT')) renderPanel();
    }
    p.addEventListener('input', function (e) {
      var el = e.target, k = el.dataset.k;
      if (el.dataset.fid && el.tagName !== 'SELECT') { if (el.value !== '') flagSet(el, el.type === 'range'); return; }
      if (!k || !panelTarget) return;
      if (el.tagName === 'SELECT' || el.type === 'checkbox') return;
      if (el.type === 'number' && el.value === '') return;
      pushUndo(k);
      setVal(panelTarget, k, read(el), el.type === 'range');
      // 쌍 입력 동기화
      p.querySelectorAll('[data-k="' + k + '"]').forEach(function (x) { if (x !== el && x.type !== 'checkbox') x.value = el.value; });
      var out = p.querySelector('[data-out="' + k + '"]'); if (out) { var f = findField(k); out.textContent = f && f.fmt ? f.fmt(read(el)) : el.value; }
      p.querySelectorAll('[data-note]').forEach(function (n) { var f = findField(n.dataset.note); if (f && f.note) n.textContent = f.note(); });
    });
    p.addEventListener('change', function (e) {
      var el = e.target;
      if (el.dataset.camsel != null) { cut.activeCam = el.value; touchedLive(false); renderPanel(); return; }
      if (el.dataset.fid) { flagSet(el, false); return; }
      if (!el.dataset.k || !panelTarget) return;
      if (el.tagName === 'SELECT' || el.type === 'checkbox') { pushUndo(); setVal(panelTarget, el.dataset.k, read(el), false); return; }
      if (el.type === 'range' || el.type === 'number') setVal(panelTarget, el.dataset.k, read(el), false);
    });
    p.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pick) { closeOthers(); select(b.dataset.pick); openSec = 0; renderPanel(); return; }
      if (b.dataset.others != null) { othersOpen = !othersOpen; renderOthers(); return; }
      if (b.dataset.cam) { cut.activeCam = b.dataset.cam; touchedLive(false); renderPanel(); toast((find(b.dataset.cam).name || '카메라') + '로 보는 중'); return; }
      if (b.dataset.addflag) { var Lt = find(selId); if (Lt) addFlag(Lt, b.dataset.addflag); return; }
      if (b.dataset.delflag) { var df = b.dataset.delflag; pushUndo(); cut.objects = cut.objects.filter(function (q) { return q.id !== df; }); touchedLive(false); renderPanel(); return; }
      if (b.dataset.unrig) { var uf = find(b.dataset.unrig); if (uf) { pushUndo(); uf.rig = null; touchedLive(false); renderPanel(); } return; }
      if (b.dataset.sec != null) { var i = +b.dataset.sec; openSec = openSec === i ? null : i; renderPanel(); return; }
      if (b.id === 'popX') { openSec = null; othersOpen = false; renderPanel(); return; }
      if (b.dataset.chip) { var o = find(selId); if (!o) return; pushUndo(); var arr = o[b.dataset.chip] = o[b.dataset.chip] || [], i = arr.indexOf(b.dataset.v); if (i >= 0) arr.splice(i, 1); else arr.push(b.dataset.v); touchedLive(false); renderPanel(); return; }
      var a = b.dataset.act; if (!a) return;
      if (a === 'del') delObj(selId); else if (a === 'dup') dupObj(selId); else if (a === 'close') { selId = null; roomMode = false; openSec = null; renderPanel(); PL.draw(); }
      else if (a === 'view') { cut.activeCam = selId; touchedLive(false); renderPanel(); setView('cam'); }
      else if (a === 'lenses') openLenses();
      else if (a.indexOf('s') === 0 || a === 'noon') sunPreset(a);
    });
  }
  function findField(k) { var o = selId ? find(selId) : null, S = o ? schema(o) : roomSchema(); for (var i = 0; i < S.length; i++) for (var j = 0; j < S[i].rows.length; j++) if (S[i].rows[j].k === k) return S[i].rows[j]; return null; }
  function sunPreset(a) {
    var o = find(selId); if (!o || o.type !== 'sun') return;
    var c = DATA.cities.filter(function (x) { return x.id === o.city; })[0] || DATA.cities[0], m;
    if (a === 'noon') { var best = 0, bm = 720; for (var t = 600; t < 900; t += 5) { var e = PHY.sunPos(o.date, t, c.lat, c.lon, c.tz).el; if (e > best) { best = e; bm = t; } } m = bm; }
    else { var tgt = a[1] === 'b' ? -3.5 : 3, eve = a.slice(-2) === 'pm'; m = PHY.timeForElevation(o.date, c.lat, c.lon, c.tz, tgt, eve); }
    if (m == null) { toast('이 날짜엔 그 시간대가 없어요'); return; }
    pushUndo(); o.min = m; touchedLive(false); renderPanel();
  }

  // ---------- 계산값 표시 ----------
  function stopsTxt(lux, cam) { if (!cam) return ''; var st = Math.log2(Math.max(lux, 0.01) / PHY.luxFor18(cam)); return (st >= 0 ? '+' : '') + st.toFixed(1) + '스톱'; }
  function actorLux(o) { var P = SOL.headPos(o); return SOL.luxAt(sol, P, null, SOL.faceDir(o)); }
  function updateReadouts() {
    var o = selId ? find(selId) : null, cam = SOL.activeCam(cut); if (!o) return;
    var el;
    if ((el = $('ro_light'))) {
      var L = PHY.light(o, cam ? cam.wb : 5600), e = sol.emitters.filter(function (x) { return x.obj === o && x.kind === 'light'; })[0];
      var rows = [['1m 중심 조도', Math.round(L.I).toLocaleString() + ' lx', L.est], ['빔 각도', Math.round(L.beam) + '°', L.est], ['실제 색온도', Math.round(L.K) + 'K', (o.filters || []).length > 0]];
      var tgt = cut.objects.filter(function (q) { return q.type === 'actor'; })[0];
      if (tgt) { var P = SOL.headPos(tgt), d = Math.hypot(P[0] - L.pos[0], P[1] - L.pos[1], P[2] - L.pos[2]); var dl = [(P[0] - L.pos[0]) / d, (P[1] - L.pos[1]) / d, (P[2] - L.pos[2]) / d]; rows.push([(tgt.name || '배우') + '까지', (d).toFixed(2) + 'm · ' + Math.round((e ? e.I : L.I) * PHY.coneFactor(L, dl) / (d * d)).toLocaleString() + ' lx', true]); }
      if (e && e.diffused) rows.push(['디퓨전 통과', Math.round(e.diffused * 100) + '% 가 디퓨저/실크로', true]);
      el.innerHTML = roTable(rows);
    }
    if ((el = $('ro_actor'))) {
      var lux = actorLux(o), rows2 = [['얼굴 정면 조도', Math.round(lux).toLocaleString() + ' lx', true]];
      if (cam) rows2.push(['현재 노출 기준', stopsTxt(lux, cam) + ' (18% 그레이 대비)', true]);
      var contrib = SOL.contributions(sol, SOL.headPos(o), SOL.faceDir(o)).map(function (c) { return [c.sun ? '태양 직사광' : c.sky ? '하늘빛 (창)' : srcName(c.L), c.lux]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
      contrib.forEach(function (c) { rows2.push(['· ' + c[0], Math.round(c[1]).toLocaleString() + ' lx', true]); });
      el.innerHTML = roTable(rows2);
    }
    if ((el = $('ro_refl'))) { var p = sol.g.panels.filter(function (q) { return q.o === o; })[0]; el.innerHTML = roTable([['받는 빛', Math.round((p && p.E) || 0).toLocaleString() + ' lx', true], ['반사 방향', (DATA.reflMats.filter(function (m) { return m.id === (o.mat || 'white'); })[0] || {}).spec ? '거울처럼 한 방향 (강함)' : '넓게 퍼짐 (부드러움)', false]]); }
    if ((el = $('ro_diff'))) { var em = sol.emitters.filter(function (x) { return x.kind === 'diff' && x.obj === o; }); el.innerHTML = em.length ? roTable(em.map(function (x) { return [srcName(x.src) + ' 통과', '1m 환산 ' + Math.round(x.I).toLocaleString() + ' lx', true]; })) : '<p class="info">지금은 이 면을 지나는 조명 빔이 없어요. 조명의 정면 축 위에 세워보세요.</p>'; }
    if ((el = $('ro_sun'))) {
      var s = sol.sun; if (!s) return;
      el.innerHTML = roTable([['상태', s.phase, false], ['태양 고도', s.el.toFixed(1) + '°', true], ['방위', Math.round(s.az) + '° (북=0)', true], ['직사광', Math.round(s.lux).toLocaleString() + ' lx', true], ['색온도', Math.round(s.K) + 'K', true], ['실내로 드는 하늘빛', Math.round(sol.sky).toLocaleString() + ' lx', true]]);
    }
  }
  function srcName(L) { if (!L) return ''; if (L.kind === 'light') return PHY.fixtureById(L.obj.fx).name; if (L.kind === 'refl') return '반사판'; if (L.kind === 'diff') return '디퓨저 면'; if (L.kind === 'bounce') return L.from === 'sun' ? '햇빛 바닥 바운스' : '바운스 (' + ({ floor: '바닥', ceiling: '천장' }[L.surface] || '벽') + ')'; return ''; }
  function roTable(rows) { return '<dl>' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + (r[2] ? ' <em class="est">추정</em>' : '') + '</dd>'; }).join('') + '</dl>'; }

  // ---------- 카메라 바 ----------
  function eqNote(c) { var b = bodyOf(c), crop = b.crop || 36 / b.sw; return crop > 1.05 ? '풀프레임 환산 약 ' + Math.round((c.focal || 35) * crop) + 'mm' : '풀프레임'; }
  function updateCamBar() {
    var c = SOL.activeCam(cut), bar = $('camBar'); if (!bar) return;
    if (!c) { $('osdB').textContent = '카메라가 없어요. 아래에서 카메라를 추가하세요.'; $('osdT').textContent = ''; return; }
    var lens = lensOf(c), body = bodyOf(c);
    $('cFocal').min = lens.min; $('cFocal').max = lens.max; $('cFocal').value = c.focal || lens.min; $('cFocal').disabled = lens.min === lens.max;
    $('cFocalV').textContent = Math.round(c.focal || lens.min) + 'mm'; $('cEq').textContent = eqNote(c);
    $('cIso').innerHTML = opts(body.isos.map(function (v) { return [v, 'ISO ' + v]; }), c.iso);
    $('cF').innerHTML = opts(DATA.stops.filter(function (s) { return s >= lens.fmax - 0.01; }).map(function (s) { return [s, 'F' + s]; }), c.f);
    $('cNd').textContent = 'ND ' + (c.nd || 0);
    $('cAng').value = String(c.angle || 180);
    $('cWb').value = c.wb || 5600; $('cWbV').textContent = (c.wb || 5600) + 'K';
    $('cH').value = Math.round(c.z || 150); $('cHV').textContent = Math.round(c.z || 150) + 'cm';
    $('osdT').textContent = body.name + ' · ' + cutTitle(cut) + ' · 콘티 ' + proj.shots.filter(function (s) { return s.cutId === cut.id && !s.deleted; }).length + '장';
    $('osdB').innerHTML = '<span>' + Math.round(c.focal) + 'mm <small>(' + esc(eqNote(c).replace('풀프레임 환산 약 ', 'FF ')) + ')</small></span><span>F' + c.f + '</span><span>ISO ' + c.iso + '</span><span>ND ' + (c.nd || 0) + '</span><span>' + c.angle + '° · 1/' + Math.round(1 / PHY.shutterTime(c)) + '</span><span>' + c.wb + 'K</span>';
    var a = cut.objects.filter(function (q) { return q.type === 'actor'; });
    $('osdR').innerHTML = '<span>18% 적정 ' + Math.round(PHY.luxFor18(c)).toLocaleString() + ' lx</span>' + a.slice(0, 3).map(function (q) { return '<span>' + esc(q.name || '배우') + ' ' + esc(stopsTxt(actorLux(q), c)) + '</span>'; }).join('') + '<em class="est">추정</em>';
    ['fc', 'zb', 'wfm'].forEach(function (k) { var b = $('t_' + k); if (b) b.setAttribute('aria-pressed', k === 'fc' ? !!ui.fc : k === 'zb' ? !!ui.zebra : ui.wfm); });
    $('t_fc').textContent = ui.fc === 'skin' ? '폴스컬러: 피부만' : ui.fc ? '폴스컬러: 전체' : '폴스컬러';
    $('zbLv').textContent = ui.zebraLv + '%';
  }
  function faceExposure() {
    var c = SOL.activeCam(cut), a = cut.objects.filter(function (q) { return q.type === 'actor'; })[0];
    if (!c || !a) { toast('카메라와 배우가 있어야 해요'); return; }
    var st = Math.log2(Math.max(actorLux(a), 0.01) / PHY.luxFor18(c)); // +면 과다
    pushUndo('face');
    var nd = PHY.clamp((c.nd || 0) + Math.round(st), 0, 10), rest = st - (nd - (c.nd || 0));
    var lens = lensOf(c), want = c.f * Math.pow(2, rest / 2), stops = DATA.stops.filter(function (s) { return s >= lens.fmax - 0.01; });
    var f = stops.reduce(function (b, s) { return Math.abs(Math.log2(s / want)) < Math.abs(Math.log2(b / want)) ? s : b; }, stops[0]);
    c.nd = nd; c.f = f; touchedLive(false); if (selId === c.id) renderPanel();
    var after = Math.log2(Math.max(actorLux(a), 0.01) / PHY.luxFor18(c));
    toast((a.name || '배우') + ' 얼굴 기준으로 맞췄어요 · ND ' + nd + ' · F' + f + ' (' + (after >= 0 ? '+' : '') + after.toFixed(1) + '스톱)');
  }
  function camSet(k, v, live) { var c = SOL.activeCam(cut); if (!c) return; pushUndo('cam' + k); c[k] = v; if (selId === c.id && !live) renderPanel(); touchedLive(live); }
  function bindCamBar() {
    $('cFocal').addEventListener('input', function () { var c = SOL.activeCam(cut); if (!c) return; c.focal = +this.value; cut.updated = now(); PL.draw(); E3.redraw(); updateCamBar(); syncPanelField('focal', c.focal); clearTimeout(liveT); liveT = setTimeout(function () { saveLocal(); queue(cutDoc(cut), { cut: cut }); }, 600); });
    $('cIso').addEventListener('change', function () { camSet('iso', +this.value); });
    $('cF').addEventListener('change', function () { camSet('f', +this.value); });
    $('cNdM').addEventListener('click', function () { var c = SOL.activeCam(cut); if (c) camSet('nd', Math.max(0, (c.nd || 0) - 1)); });
    $('cNdP').addEventListener('click', function () { var c = SOL.activeCam(cut); if (c) camSet('nd', Math.min(10, (c.nd || 0) + 1)); });
    $('cAng').addEventListener('change', function () { camSet('angle', +this.value); });
    $('cWb').addEventListener('input', function () { camSet('wb', +this.value, true); });
    $('cWb').addEventListener('change', function () { camSet('wb', +this.value, false); });
    $('cH').addEventListener('input', function () { camSet('z', +this.value, true); });
    $('t_fc').addEventListener('click', function () { ui.fc = !ui.fc ? 'all' : ui.fc === 'all' ? 'skin' : false; E3.setView({ fc: ui.fc }); $('fcLegend').hidden = !ui.fc; updateCamBar(); });
    $('t_face').addEventListener('click', faceExposure);
    $('t_zb').addEventListener('click', function () { ui.zebra = ui.zebra ? 0 : ui.zebraLv; E3.setView({ zebra: ui.zebra }); updateCamBar(); });
    $('zbLvBtn').addEventListener('click', function () { var L = [70, 80, 90, 95, 100], i = L.indexOf(ui.zebraLv); ui.zebraLv = L[(i + 1) % L.length]; if (ui.zebra) { ui.zebra = ui.zebraLv; E3.setView({ zebra: ui.zebra }); } updateCamBar(); });
    $('t_wfm').addEventListener('click', function () { ui.wfm = !ui.wfm; $('wf').hidden = !ui.wfm; E3.setView({ wfm: ui.wfm }); updateCamBar(); });
    $('shot').addEventListener('click', takeShot);
    $('fcLegend').innerHTML = '<b>폴스컬러 (Rec.709 기준, 추정)</b>' + E3.FC.map(function (f) { return '<span><i style="background:rgb(' + f[2].map(function (v) { return Math.round(v * 255); }).join(',') + ')"></i>' + f[0] + '–' + Math.min(f[1], 100) + ' ' + esc(f[3]) + '</span>'; }).join('');
    // 조이스틱 / 룩패드
    pad($('joy'), function (x, y) { E3.setJoy(x, y); });
    pad($('look'), function (x, y) { E3.setLook(x, -y); });
  }
  function syncPanelField(k, v) { $('objbar').querySelectorAll('[data-k="' + k + '"]').forEach(function (x) { x.value = v; }); var n = $('objbar').querySelector('[data-note="' + k + '"]'); if (n) { var f = findField(k); if (f && f.note) n.textContent = f.note(); } }
  function pad(el, fn) {
    var knob = el.querySelector('.knob'), id = null;
    function set(e) { var r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2; var x = (e.clientX - cx) / R, y = (e.clientY - cy) / R, l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = 'translate(' + x * R * 0.6 + 'px,' + y * R * 0.6 + 'px)'; fn(Math.abs(x) < 0.12 ? 0 : x, Math.abs(y) < 0.12 ? 0 : y); }
    el.addEventListener('pointerdown', function (e) { id = e.pointerId; el.setPointerCapture(id); set(e); });
    el.addEventListener('pointermove', function (e) { if (e.pointerId === id) set(e); });
    function end(e) { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; fn(0, 0); }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  function camMoved(c, live) {
    updateCamBar(); PL.draw();
    if (selId === c.id) ['x', 'y', 'z', 'pan', 'tilt'].forEach(function (k) { syncPanelField(k, Math.round(c[k] * 10) / 10); });
    if (!live) { cut.updated = now(); saveLocal(); queue(cutDoc(cut), { cut: cut }); }
  }
  function focalNudge(d) { var c = SOL.activeCam(cut); if (!c) return; var l = lensOf(c); c.focal = PHY.clamp((c.focal || 35) + d, l.min, l.max); E3.redraw(); updateCamBar(); PL.draw(); syncPanelField('focal', Math.round(c.focal)); clearTimeout(liveT); liveT = setTimeout(function () { cut.updated = now(); saveLocal(); queue(cutDoc(cut), { cut: cut }); }, 600); }

  // ---------- 보기 전환 ----------
  function setView(v) {
    ui.view = v;
    $('planWrap').hidden = v !== 'plan'; $('camWrap').hidden = v !== 'cam';
    document.querySelectorAll('#viewSeg button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === v); });
    var ob = $('objbar'); if (v === 'cam') $('frameBox').after(ob); else $('planWrap').after(ob);
    renderPanel();
    if (v === 'cam') { if (!E3.ok()) $('no3d').hidden = false; if (!SOL.activeCam(cut)) { var cam = cut.objects.filter(function (o) { return o.type === 'camera'; })[0]; if (cam) cut.activeCam = cam.id; } E3.resize(); recompute(true); }
    else { PL.size(); PL.draw(); }
  }

  // ---------- 콘티 ----------
  async function takeShot() {
    var c = SOL.activeCam(cut); if (!c) { toast('카메라를 먼저 추가하세요'); return; }
    var img = E3.capture(800); if (!img) { toast('3D 화면을 쓸 수 없어 캡처하지 못했어요'); return; }
    var lights = cut.objects.filter(function (o) { return o.type === 'light' && o.on !== false; }).map(function (o) { var L = PHY.light(o, 5600); return PHY.fixtureById(o.fx).name + ' ' + L.accName.replace(/ \(.*\)/, '') + ' ' + Math.round(L.K) + 'K ' + (o.dim == null ? 100 : o.dim) + '%'; });
    var shot = { id: uid('s'), cutId: cut.id, scene: cut.scene, cut: cut.cut, ver: cut.ver, t: now(), updated: now(), memo: '',
      info: { body: bodyOf(c).name, lens: lensOf(c).name, focal: Math.round(c.focal), eq: eqNote(c), f: c.f, iso: c.iso, nd: c.nd || 0, angle: c.angle, fps: c.fps, wb: c.wb, h: Math.round(c.z), lights: lights } };
    shot.img = await storeImg(img);
    proj.shots.push(shot); saveLocal(); pushItem('shots', shot);
    var n = proj.shots.filter(function (s) { return s.cutId === cut.id && !s.deleted; }).length;
    toast('콘티에 저장됨 · ' + cutTitle(cut) + ' #' + n); updateCamBar();
    var fl = $('flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  }
  function shotInfo(s) { var i = s.info; return i.focal + 'mm (' + i.eq.replace('풀프레임 환산 약 ', 'FF ') + ') · F' + i.f + ' · ISO ' + i.iso + ' · ND ' + i.nd + ' · ' + i.angle + '° · ' + i.wb + 'K · 높이 ' + i.h + 'cm'; }
  function openBoard() {
    var inP = {}; liveCuts().forEach(function (c) { inP[c.id] = 1; });
    var list = proj.shots.filter(function (s) { return !s.deleted && inP[s.cutId]; }).sort(function (a, b) { return a.scene - b.scene || a.cut - b.cut || a.t - b.t; });
    var groups = {}; list.forEach(function (s) { var k = s.scene + '씬 ' + s.cut + '컷'; (groups[k] = groups[k] || []).push(s); });
    var h = '<div class="mbar"><button type="button" class="btn" data-m="pdf"' + (list.length ? '' : ' disabled') + '>PDF로 내보내기</button><span class="muted">' + list.length + '장 · 3D 카메라 화면의 셔터 버튼으로 추가</span></div>';
    if (!list.length) h += '<p class="empty">아직 콘티가 없어요. 3D 카메라 화면에서 구도를 잡고 <b>콘티 촬영</b>을 누르세요.</p>';
    Object.keys(groups).forEach(function (k) {
      h += '<h3 class="gh">' + esc(k) + '</h3><div class="board">' + groups[k].map(function (s, i) {
        return '<figure class="shot"><img alt="' + esc(k + ' ' + (i + 1)) + '" src="' + esc(imgSrc(s.img)) + '"><figcaption><b>#' + (i + 1) + (s.ver ? ' · ' + esc(s.ver) : '') + '</b> <small>' + esc(fmtTime(s.t)) + '</small><p>' + esc(shotInfo(s)) + '</p><p class="muted">' + esc((s.info.lights || []).join(' / ')) + '</p>' +
          '<textarea data-memo="' + s.id + '" rows="2" placeholder="메모 (대사, 동작, 사운드…)">' + esc(s.memo || '') + '</textarea><button type="button" class="btn sm warn" data-delshot="' + s.id + '">삭제</button></figcaption></figure>';
      }).join('') + '</div>';
    });
    modal('콘티 · ' + (curProj() ? curProj().name : ''), h, function (body) {
      body.addEventListener('input', function (e) { var id = e.target.dataset.memo; if (!id) return; var s = proj.shots.filter(function (x) { return x.id === id; })[0]; s.memo = e.target.value; s.updated = now(); saveLocal(); pushItem('shots', s); });
      body.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.delshot) { var s = proj.shots.filter(function (x) { return x.id === b.dataset.delshot; })[0]; s.deleted = true; s.updated = now(); saveLocal(); pushItem('shots', s); openBoard(); updateCamBar(); }
        if (b.dataset.m === 'pdf') exportPDF(list);
      });
    });
  }
  function loadImage(src) { return new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src; }); }
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
  async function exportPDF(list) {
    toast('PDF 만드는 중…');
    try { if (!window.jspdf) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'); } catch (e) { toast('PDF 도구를 불러오지 못했어요'); return; }
    var pdf = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    var PW = 1754, PH = 1240, per = 6, pages = Math.ceil(list.length / per);
    for (var p = 0; p < pages; p++) {
      var cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; var g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH); g.fillStyle = '#111'; g.font = '700 34px "IBM Plex Sans KR", sans-serif'; g.fillText('콘티 · ' + (p + 1) + '/' + pages, 70, 80);
      var items = list.slice(p * per, p * per + per);
      for (var i = 0; i < items.length; i++) {
        var s = items[i], col = i % 3, row = Math.floor(i / 3), x = 70 + col * 545, y = 120 + row * 540, w = 515, h = Math.round(w * 9 / 16);
        var im = await loadImage(imgSrc(s.img)); g.fillStyle = '#ddd'; g.fillRect(x, y, w, h); if (im) g.drawImage(im, x, y, w, h);
        g.strokeStyle = '#111'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
        g.fillStyle = '#111'; g.font = '700 24px "IBM Plex Sans KR", sans-serif'; g.fillText(s.scene + '씬 ' + s.cut + '컷' + (s.ver ? ' ' + s.ver : ''), x, y + h + 34);
        g.font = '400 17px "IBM Plex Sans KR", sans-serif'; g.fillStyle = '#333'; wrapText(g, shotInfo(s), x, y + h + 60, w, 22, 2);
        g.fillStyle = '#000'; g.font = '400 19px "IBM Plex Sans KR", sans-serif'; wrapText(g, s.memo || '', x, y + h + 108, w, 24, 4);
      }
      if (p > 0) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.88), 'JPEG', 0, 0, 297, 210);
    }
    var blob = pdf.output('blob');
    await download('콘티 ' + todayStr() + '.pdf', blob);
  }
  function wrapText(g, t, x, y, w, lh, maxL) { var line = '', n = 0; for (var i = 0; i < t.length; i++) { var test = line + t[i]; if (g.measureText(test).width > w && line) { g.fillText(line, x, y + n * lh); line = t[i]; if (++n >= maxL) return; } else line = test; } if (line) g.fillText(line, x, y + n * lh); }
  async function download(name, data) {
    if (!CL.dl) return saveLink(name, data);
    try { await CL.dl.save({ filename: name, data: data }); toast('저장했어요'); return true; }
    catch (e) { toast(e && e.code === 'declined' ? '저장을 취소했어요' : '저장하지 못했어요'); return false; }
  }
  // 아티팩트 밖(일반 웹·로컬): 브라우저 기본 다운로드
  function saveLink(name, data) {
    try {
      var blob = data instanceof Blob ? data : new Blob([data], { type: /\.json$/.test(name) ? 'application/json' : 'application/octet-stream' });
      var url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      toast('다운로드했어요'); return true;
    } catch (e) { toast('저장하지 못했어요'); return false; }
  }

  // ---------- 기록 ----------
  function openLogs() {
    var list = proj.logs.filter(function (l) { return !l.deleted && l.cutId === cut.id; }).sort(function (a, b) { return b.t - a.t; });
    var h = '<div class="logform"><label class="f"><span class="lb">메모</span><span class="ctl"><input id="logMemo" type="text" placeholder="예: 테이크 3 · 키 라이트 조금 내림"></span></label>' +
      '<label class="f"><span class="lb">현장 사진</span><span class="ctl"><input id="logPhotos" type="file" accept="image/*" multiple></span></label>' +
      '<button type="button" class="btn primary" data-m="save">지금 세팅 기록</button></div>' +
      '<h3 class="gh">' + esc(cutTitle(cut)) + ' 기록 ' + list.length + '개</h3>';
    h += list.length ? '<ul class="logs">' + list.map(function (l) {
      return '<li><img class="lt" alt="" src="' + esc(imgSrc(l.thumb)) + '"><div><b>' + esc(fmtTime(l.t)) + '</b><p>' + esc(l.memo || '메모 없음') + '</p><div class="ph">' + (l.photos || []).map(function (p) { return '<img alt="현장 사진" src="' + esc(imgSrc(p)) + '">'; }).join('') + '</div>' +
        '<div class="btns"><button type="button" class="btn sm" data-restore="' + l.id + '">이 세팅으로 되돌리기</button><button type="button" class="btn sm warn" data-dellog="' + l.id + '">삭제</button></div></div></li>';
    }).join('') + '</ul>' : '<p class="empty">아직 기록이 없어요. 촬영 중간중간 세팅을 저장해두면 언제든 그때로 돌아갈 수 있어요.</p>';
    modal('기록', h, function (body) {
      body.addEventListener('click', async function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.m === 'save') {
          b.disabled = true; b.textContent = '저장 중…';
          var thumb = E3.ok() && ui.view === 'cam' ? E3.capture(480) : PL.png();
          var log = { id: uid('g'), cutId: cut.id, t: now(), updated: now(), memo: $('logMemo').value, state: JSON.parse(snapCut()), photos: [] };
          log.thumb = await storeImg(thumb.indexOf('image/png') > 0 ? await toJpeg(thumb, 480) : thumb);
          var files = Array.prototype.slice.call($('logPhotos').files || []);
          for (var i = 0; i < files.length; i++) { var d = await fileToJpeg(files[i], 1280); if (d) log.photos.push(await storeImg(d)); }
          proj.logs.push(log); saveLocal(); pushItem('logs', log); toast('기록했어요 · ' + fmtTime(log.t)); openLogs();
        }
        if (b.dataset.restore) { var l = proj.logs.filter(function (x) { return x.id === b.dataset.restore; })[0]; pushUndo(); applySnap(JSON.stringify(l.state)); touched(); renderPanel(); closeModal(); toast('그때 세팅으로 되돌렸어요 (되돌리기 가능)'); }
        if (b.dataset.dellog) { var l2 = proj.logs.filter(function (x) { return x.id === b.dataset.dellog; })[0]; l2.deleted = true; l2.updated = now(); delete l2.state; saveLocal(); pushItem('logs', l2); openLogs(); }
      });
    });
  }
  function toJpeg(src, maxW) { return loadImage(src).then(function (im) { if (!im) return src; var k = Math.min(1, maxW / im.width), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); var g = c.getContext('2d'); g.fillStyle = '#0d0e10'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.82); }); }
  function fileToJpeg(file, maxW) { return new Promise(function (res) { var r = new FileReader(); r.onload = function () { toJpeg(r.result, maxW).then(res); }; r.onerror = function () { res(null); }; r.readAsDataURL(file); }); }

  // ---------- 프로젝트 → 씬 → 컷 (홈 화면) ----------
  var home = { pid: null, scene: null, edit: false };
  function liveProjects() { return (proj.projects || []).filter(function (p) { return !p.deleted; }).sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }); }
  function projOf(id) { return (proj.projects || []).filter(function (p) { return p.id === id; })[0]; }
  function curProj() { var p = projOf(proj.curPid); return p && !p.deleted ? p : liveProjects()[0]; }
  function sortCuts(a, b) { return a.scene - b.scene || a.cut - b.cut || String(a.ver).localeCompare(String(b.ver)); }
  function cutsOf(pid, scene) { return proj.cuts.filter(function (c) { return !c.deleted && c.pid === pid && (scene == null || c.scene === scene); }).sort(sortCuts); }
  function sceneName(pid, n) { var p = projOf(pid); return (p && p.scenes && p.scenes[n]) || ''; }
  function scenesOf(pid) {
    var m = {}; cutsOf(pid).forEach(function (c) { (m[c.scene] = m[c.scene] || []).push(c); });
    return Object.keys(m).map(Number).sort(function (a, b) { return a - b; }).map(function (n) { return { n: n, cuts: m[n], name: sceneName(pid, n) }; });
  }
  function mkProject(name) {
    var p = { id: uid('p'), name: name || '새 프로젝트', updated: now(), scenes: {} };
    proj.projects = proj.projects || []; proj.projects.push(p); touchProj(p); return p;
  }
  function touchProj(p) { if (!p) return; p.updated = now(); proj.metaUpdated = now(); saveLocal(); queueMeta(); }
  function defaultPid() { var p = liveProjects()[0] || mkProject('내 프로젝트'); return p.id; }
  function lastShotOf(c) { var s = proj.shots.filter(function (x) { return x.cutId === c.id && !x.deleted; }).sort(function (a, b) { return b.t - a.t; })[0]; return s ? imgSrc(s.img) : ''; }
  function newCutIn(pid, scene, cn, copyFrom) {
    var c = copyFrom ? clone(copyFrom) : defaultCut(scene, cn);
    c.id = uid('c'); c.pid = pid; c.scene = scene; c.cut = cn; c.ver = copyFrom ? 'A' : (c.ver || 'A'); c.updated = now(); c.deleted = false;
    proj.cuts.push(c); saveLocal(); queue(cutDoc(c), { cut: c }); touchProj(projOf(pid)); return c;
  }
  function openCutFromHome(c) { setCut(c); hideHome(); }
  function showHome(level) {
    var p = curProj();
    if (level === 'cuts' && p) { home.pid = p.id; home.scene = cut.scene; }
    else if (level === 'scenes' && p) { home.pid = p.id; home.scene = null; }
    else { home.pid = null; home.scene = null; }
    home.edit = false; $('home').hidden = false; renderHome();
  }
  function hideHome() { $('home').hidden = true; if (ui.view === 'cam') { E3.resize(); recompute(true); } else { PL.size(); PL.draw(); } }
  function where(c) { var p = projOf(c.pid); return (p ? p.name + ' · ' : '') + cutTitle(c); }
  function renderHome() {
    var p = home.pid && projOf(home.pid), h = '', ed = home.edit;
    if (p && p.deleted) { home.pid = null; p = null; }
    var editBtn = '<button type="button" class="btn sm" data-h="edit">' + (ed ? '완료' : '편집') + '</button>';
    if (!p) {
      var ps = liveProjects();
      h += '<div class="hhead"><h2>프로젝트</h2>' + (ps.length ? editBtn : '') + '</div>';
      if (cut && !cut.deleted && !ed) h += '<button type="button" class="hcard hresume" data-open="' + cut.id + '"><span class="t"><small>이어서 편집</small><b>' + esc(where(cut)) + '</b></span><span class="chev">›</span></button>';
      h += '<form class="hnew" data-form="proj"><input id="hName" type="text" maxlength="40" placeholder="새 프로젝트 이름 (예: 얼간이)" autocomplete="off"><button type="submit" class="btn primary">만들기</button></form>';
      h += '<ul class="hl">' + ps.map(function (q) {
        var sc = scenesOf(q.id), nc = cutsOf(q.id).length;
        if (ed) return '<li><div class="hed"><input class="nm" type="text" maxlength="40" aria-label="프로젝트 이름" data-pname="' + q.id + '" value="' + esc(q.name) + '"><button type="button" class="btn sm warn" data-pdel="' + q.id + '">삭제</button></div></li>';
        return '<li><button type="button" class="hcard' + (q.id === (cut && cut.pid) ? ' cur' : '') + '" data-p="' + q.id + '"><span class="t"><b>' + esc(q.name) + '</b><small>씬 ' + sc.length + '개 · 컷 ' + nc + '개 · ' + esc(fmtTime(q.updated || now())) + '</small></span><span class="chev">›</span></button></li>';
      }).join('') + '</ul>';
      if (!ps.length) h += '<p class="empty">프로젝트를 만들면 그 안에 씬과 컷을 나눠 저장할 수 있어요.</p>';
    } else if (home.scene == null) {
      var scs = scenesOf(p.id), next = scs.length ? scs[scs.length - 1].n + 1 : 1;
      h += '<button type="button" class="hback" data-h="back">‹ 프로젝트</button><div class="hhead"><h2>' + esc(p.name) + '</h2>' + (scs.length ? editBtn : '') + '</div>';
      h += '<form class="hnew" data-form="scene"><input id="hSceneNo" class="no" type="number" inputmode="numeric" min="1" value="' + next + '" aria-label="씬 번호"><input id="hSceneName" type="text" maxlength="40" placeholder="씬 이름 (선택, 예: 옥상 낮)" autocomplete="off"><button type="submit" class="btn primary">씬 추가</button></form>';
      h += '<ul class="hl">' + scs.map(function (s) {
        if (ed) return '<li><div class="hed"><span class="num">' + s.n + '</span><input class="nm" type="text" maxlength="40" placeholder="씬 이름" aria-label="' + s.n + '씬 이름" data-sname="' + s.n + '" value="' + esc(s.name) + '"><button type="button" class="btn sm warn" data-sdel="' + s.n + '">씬 삭제</button></div></li>';
        var last = s.cuts.reduce(function (a, c) { return Math.max(a, c.updated || 0); }, 0);
        return '<li><button type="button" class="hcard' + (cut && cut.pid === p.id && cut.scene === s.n ? ' cur' : '') + '" data-s="' + s.n + '"><span class="num">' + s.n + '</span><span class="t"><b>' + s.n + '씬' + (s.name ? ' · ' + esc(s.name) : '') + '</b><small>컷 ' + s.cuts.length + '개 · ' + esc(fmtTime(last || now())) + '</small></span><span class="chev">›</span></button></li>';
      }).join('') + '</ul>';
      if (!scs.length) h += '<p class="empty">아직 씬이 없어요. 위에서 씬을 추가하세요.</p>';
    } else {
      var cs = cutsOf(p.id, home.scene), nm = sceneName(p.id, home.scene);
      if (!cs.length) { home.scene = null; renderHome(); return; }
      h += '<button type="button" class="hback" data-h="back">‹ ' + esc(p.name) + '</button><div class="hhead"><h2>' + home.scene + '씬' + (nm ? ' · ' + esc(nm) : '') + '</h2>' + editBtn + '</div>';
      h += '<div class="hnew"><button type="button" class="btn primary" data-h="newcut">새 컷</button><label class="hcheck"><input id="hCopy" type="checkbox" checked> 마지막 컷 세팅 복사</label></div>';
      h += '<ul class="hl">' + cs.map(function (c) {
        if (ed) return '<li><div class="hed"><input class="no" type="number" inputmode="numeric" min="1" aria-label="컷 번호" data-rc="' + c.id + '" value="' + c.cut + '"><span class="muted">컷</span><input class="no" type="text" maxlength="6" aria-label="버전" data-rv="' + c.id + '" value="' + esc(c.ver || '') + '"><button type="button" class="btn sm" data-move="' + c.id + '">다른 위치로…</button><button type="button" class="btn sm warn" data-cdel="' + c.id + '">삭제</button></div></li>';
        var im = lastShotOf(c);
        return '<li><button type="button" class="hcard' + (c.id === cut.id ? ' cur' : '') + '" data-open="' + c.id + '">' + (im ? '<img alt="" src="' + esc(im) + '">' : '<span class="num">' + c.cut + '</span>') + '<span class="t"><b>' + c.cut + '컷' + (c.ver ? ' ' + esc(c.ver) : '') + '</b><small>오브젝트 ' + c.objects.length + '개 · ' + esc(fmtTime(c.updated)) + '</small></span><span class="chev">›</span></button></li>';
      }).join('') + '</ul>';
    }
    var body = $('hBody'); body.innerHTML = h;
    $('hClose').hidden = !(cut && !cut.deleted);
  }
  function bindHome() {
    var body = $('hBody');
    $('hClose').addEventListener('click', hideHome);
    body.addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target.dataset.form;
      if (f === 'proj') {
        var nm = $('hName').value.trim(); if (!nm) { toast('프로젝트 이름을 적어주세요'); return; }
        var p = mkProject(nm); newCutIn(p.id, 1, 1); home.pid = p.id; home.scene = null; renderHome(); toast(nm + ' 만들었어요');
      }
      if (f === 'scene') {
        var n = Math.max(1, parseInt($('hSceneNo').value, 10) || 1), sn = $('hSceneName').value.trim(), q = projOf(home.pid);
        if (cutsOf(q.id, n).length) { toast(n + '씬은 이미 있어요'); return; }
        q.scenes = q.scenes || {}; if (sn) q.scenes[n] = sn;
        newCutIn(q.id, n, 1); touchProj(q); home.scene = n; renderHome();
      }
    });
    body.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.h === 'edit') { home.edit = !home.edit; renderHome(); return; }
      if (b.dataset.h === 'back') { if (home.scene != null) home.scene = null; else home.pid = null; home.edit = false; renderHome(); return; }
      if (b.dataset.p) { home.pid = b.dataset.p; home.scene = null; home.edit = false; renderHome(); return; }
      if (b.dataset.s) { home.scene = +b.dataset.s; home.edit = false; renderHome(); return; }
      if (b.dataset.open) { var c = proj.cuts.filter(function (x) { return x.id === b.dataset.open; })[0]; if (c) openCutFromHome(c); return; }
      if (b.dataset.h === 'newcut') {
        var cs = cutsOf(home.pid, home.scene), last = cs[cs.length - 1], cn = cs.reduce(function (a, c) { return Math.max(a, c.cut); }, 0) + 1;
        var c2 = newCutIn(home.pid, home.scene, cn, $('hCopy').checked ? last : null); openCutFromHome(c2); toast(where(c2) + ' 만들었어요'); return;
      }
      if (b.dataset.move) { var cm = proj.cuts.filter(function (x) { return x.id === b.dataset.move; })[0]; openSaveTo(cm); return; }
      // 삭제는 두 번 눌러 확인
      if (b.dataset.pdel || b.dataset.sdel || b.dataset.cdel) {
        if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '정말 삭제'; return; }
        var gone = [];
        if (b.dataset.pdel) { var q = projOf(b.dataset.pdel); q.deleted = true; touchProj(q); gone = cutsOf(q.id); }
        if (b.dataset.sdel) gone = cutsOf(home.pid, +b.dataset.sdel);
        if (b.dataset.cdel) gone = proj.cuts.filter(function (x) { return x.id === b.dataset.cdel; });
        gone.forEach(function (c) { c.deleted = true; c.updated = now(); queue(cutDoc(c), { cut: c }); });
        if (cut.deleted) { var nx = liveCuts()[0] || proj.cuts.filter(function (c) { return !c.deleted; }).sort(function (a, b2) { return (b2.updated || 0) - (a.updated || 0); })[0]; if (!nx) nx = newCutIn(defaultPid(), 1, 1); setCut(nx); }
        saveLocal(); touchProj(projOf(home.pid)); renderHome();
      }
    });
    body.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.pname) { var q = projOf(t.dataset.pname), v = t.value.trim(); if (v) { q.name = v; touchProj(q); refreshHeader(); } return; }
      if (t.dataset.sname) { var q2 = projOf(home.pid); q2.scenes = q2.scenes || {}; q2.scenes[t.dataset.sname] = t.value.trim(); touchProj(q2); return; }
      var id = t.dataset.rc || t.dataset.rv; if (!id) return;
      var c = proj.cuts.filter(function (x) { return x.id === id; })[0];
      if (t.dataset.rc) c.cut = Math.max(1, parseInt(t.value, 10) || 1); if (t.dataset.rv) c.ver = t.value.trim();
      c.updated = now(); saveLocal(); queue(cutDoc(c), { cut: c }); syncShots(c); refreshHeader();
    });
  }
  function syncShots(c) { proj.shots.forEach(function (s) { if (s.cutId === c.id) { s.scene = c.scene; s.cut = c.cut; s.ver = c.ver; s.updated = now(); pushItem('shots', s); } }); saveLocal(); }
  // 지금 컷을 어느 프로젝트·씬·컷에 둘지 정하기 (복사본 저장 / 옮기기)
  function openSaveTo(c) {
    var ps = liveProjects();
    var h = '<div class="logform"><p class="hint">지금: <b>' + esc(where(c)) + '</b></p>' +
      '<label class="f"><span class="lb">프로젝트</span><span class="ctl"><select id="stP">' + ps.map(function (p) { return '<option value="' + p.id + '"' + (p.id === c.pid ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '<option value="__new">+ 새 프로젝트</option></select></span></label>' +
      '<label class="f" id="stNewW" hidden><span class="lb">새 프로젝트 이름</span><span class="ctl"><input id="stNew" type="text" maxlength="40" placeholder="예: 얼간이"></span></label>' +
      '<label class="f"><span class="lb">씬</span><span class="ctl"><input id="stS" type="number" inputmode="numeric" min="1" value="' + c.scene + '"><i>씬</i></span></label>' +
      '<label class="f"><span class="lb">씬 이름 (선택)</span><span class="ctl"><input id="stSN" type="text" maxlength="40" value="' + esc(sceneName(c.pid, c.scene)) + '"></span></label>' +
      '<label class="f"><span class="lb">컷</span><span class="ctl"><input id="stC" type="number" inputmode="numeric" min="1" value="' + c.cut + '"><i>컷</i></span></label>' +
      '<label class="f"><span class="lb">버전</span><span class="ctl"><input id="stV" type="text" maxlength="6" value="' + esc(c.ver || '') + '"></span></label>' +
      '<div class="stbtns"><button type="button" class="btn primary" data-st="copy">복사본으로 저장</button><button type="button" class="btn" data-st="move">이 위치로 옮기기</button></div>' +
      '<p class="hint">복사본: 지금 컷은 그대로 두고 새 위치에 같은 세팅을 하나 더 만들어 열어요. 옮기기: 지금 컷(콘티·기록 포함)의 위치를 바꿔요.</p></div>';
    modal('저장 위치', h, function (body) {
      $('stP').addEventListener('change', function () { $('stNewW').hidden = this.value !== '__new'; if (this.value !== '__new') $('stSN').value = sceneName(this.value, parseInt($('stS').value, 10)); });
      $('stS').addEventListener('change', function () { var pid = $('stP').value; if (pid !== '__new') $('stSN').value = sceneName(pid, parseInt(this.value, 10)); });
      body.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b || !b.dataset.st) return;
        var pid = $('stP').value, sc = Math.max(1, parseInt($('stS').value, 10) || 1), cn = Math.max(1, parseInt($('stC').value, 10) || 1), v = $('stV').value.trim(), sn = $('stSN').value.trim();
        if (pid === '__new') { var nm = $('stNew').value.trim(); if (!nm) { toast('새 프로젝트 이름을 적어주세요'); return; } }
        else if (proj.cuts.some(function (x) { return !x.deleted && x !== c && x.pid === pid && x.scene === sc && x.cut === cn && (x.ver || '') === v; })) { toast('그 위치에 같은 컷이 이미 있어요. 버전을 바꿔 주세요'); return; }
        if (pid === '__new') pid = mkProject(nm).id;
        var p = projOf(pid); p.scenes = p.scenes || {}; if (sn) p.scenes[sc] = sn;
        var target;
        if (b.dataset.st === 'copy') { target = clone(c); target.id = uid('c'); proj.cuts.push(target); }
        else target = c;
        target.pid = pid; target.scene = sc; target.cut = cn; target.ver = v; target.updated = now(); target.deleted = false;
        if (target === c) syncShots(c);
        saveLocal(); queue(cutDoc(target), { cut: target }); touchProj(p);
        setCut(target); closeModal(); if (!$('home').hidden) { home.pid = pid; home.scene = sc; renderHome(); }
        toast(where(target) + (b.dataset.st === 'copy' ? '에 복사본을 저장했어요' : '로 옮겼어요'));
      });
    });
  }
  // 파일로 내보내기 / 불러오기 (다른 기기·맥과 주고받기)
  function exportData(pid) {
    var cuts = proj.cuts.filter(function (c) { return !c.deleted && (!pid || c.pid === pid); }), ids = {};
    cuts.forEach(function (c) { ids[c.id] = 1; });
    var shots = proj.shots.filter(function (s) { return !s.deleted && ids[s.cutId]; }), logs = proj.logs.filter(function (l) { return !l.deleted && ids[l.cutId]; }), imgs = {};
    function addImg(r) { if (!r) return; var d = lsGet(imgKey(r.id)); if (d) imgs[r.id] = d; }
    shots.forEach(function (s) { addImg(s.img); }); logs.forEach(function (l) { addImg(l.thumb); (l.photos || []).forEach(addImg); });
    return { app: 'Lighting Studio', v: 2, exported: now(), projects: liveProjects().filter(function (p) { return !pid || p.id === pid; }), cuts: cuts, shots: shots, logs: logs, lenses: proj.lenses, bodies: proj.bodies, imgs: imgs };
  }
  function importData(d, fname) {
    if (!d || !Array.isArray(d.cuts)) { toast('Lighting Studio 프로젝트 파일이 아니에요'); return; }
    var added = 0, fb = null;
    mergeProjects(d.projects || []);
    d.cuts.forEach(function (c) {
      var ex = proj.cuts.filter(function (x) { return x.id === c.id; })[0];
      if (!c.pid || !projOf(c.pid)) { if (ex) c.pid = ex.pid; else { if (!fb) fb = mkProject(String(fname || '불러온 프로젝트').replace(/\.json$/i, '')); c.pid = fb.id; } }
      if (mergeDoc('cut_' + c.id, { cut: c })) { added++; queue(cutDoc(c), { cut: c }); }
    });
    (d.shots || []).forEach(function (s) { mergeItem('shots', s); pushItem('shots', s); });
    (d.logs || []).forEach(function (l) { mergeItem('logs', l); pushItem('logs', l); });
    Object.keys(d.imgs || {}).forEach(function (k) { if (!lsGet(imgKey(k))) lsSet(imgKey(k), d.imgs[k]); });
    (d.lenses || []).forEach(function (l) { if (!proj.lenses.some(function (x) { return x.id === l.id; })) proj.lenses.push(l); });
    (d.bodies || []).forEach(function (l) { if (!proj.bodies.some(function (x) { return x.id === l.id; })) proj.bodies.push(l); });
    // 처음 열 때 자동으로 생긴 빈 '내 프로젝트'는 손대지 않았으면 정리
    var imported = (d.projects || []).map(function (p) { return p.id; }).concat(fb ? [fb.id] : []);
    proj.projects.forEach(function (p) {
      if (!p.starter || p.deleted || imported.indexOf(p.id) >= 0) return;
      var cs = proj.cuts.filter(function (c) { return c.pid === p.id && !c.deleted; });
      if (cs.every(function (c) { return c.pristine; })) { p.deleted = true; cs.forEach(function (c) { c.deleted = true; c.updated = now(); }); }
    });
    if (cut.deleted) { var first = proj.cuts.filter(function (c) { return !c.deleted && imported.indexOf(c.pid) >= 0; }).sort(sortCuts)[0]; if (first) { proj.active = first.id; proj.curPid = first.pid; } }
    proj.metaUpdated = now(); queueMeta(); afterMerge();
    if (!$('home').hidden) renderHome();
    toast('불러왔어요 · 새로 바뀐 컷 ' + added + '개');
  }

  // ---------- 렌즈 / 메뉴 ----------
  function openLenses() {
    var h = '<h3 class="gh">렌즈</h3><ul class="cuts">' + lensesAll().map(function (l) { var custom = (proj.lenses || []).indexOf(l) >= 0; return '<li><div class="row"><b>' + esc(l.name) + '</b><small>' + (l.min === l.max ? l.min + 'mm 단렌즈' : l.min + '–' + l.max + 'mm') + ' · F' + l.fmax + ' · ' + (l.cover === 'ff' ? '풀프레임용' : 'APS-C용') + '</small></div>' + (custom ? '<button type="button" class="btn sm warn" data-dl="' + l.id + '">삭제</button>' : '<small class="muted">기본</small>') + '</li>'; }).join('') + '</ul>' +
      '<div class="logform"><h3 class="gh">렌즈 추가</h3><label class="f"><span class="lb">이름</span><span class="ctl"><input id="lName" type="text" placeholder="예: Sigma 18-35mm F1.8"></span></label>' +
      '<label class="f"><span class="lb">종류</span><span class="ctl"><select id="lKind"><option value="zoom">줌</option><option value="prime">단렌즈</option></select></span></label>' +
      '<label class="f"><span class="lb">초점거리 최소</span><span class="ctl"><input id="lMin" type="number" inputmode="decimal" value="18"><i>mm</i></span></label>' +
      '<label class="f"><span class="lb">초점거리 최대</span><span class="ctl"><input id="lMax" type="number" inputmode="decimal" value="35"><i>mm</i></span></label>' +
      '<label class="f"><span class="lb">최대 조리개</span><span class="ctl"><input id="lF" type="number" inputmode="decimal" step="0.1" value="1.8"><i>F</i></span></label>' +
      '<label class="f"><span class="lb">커버리지</span><span class="ctl"><select id="lCov"><option value="apsc">APS-C / Super35</option><option value="ff">풀프레임</option></select></span></label>' +
      '<button type="button" class="btn primary" data-m="addl">렌즈 저장</button></div>' +
      '<div class="logform"><h3 class="gh">카메라 바디 추가</h3><label class="f"><span class="lb">이름</span><span class="ctl"><input id="bName" type="text" placeholder="예: Sony FX3"></span></label>' +
      '<label class="f"><span class="lb">센서 가로</span><span class="ctl"><input id="bSw" type="number" inputmode="decimal" step="0.1" value="35.6"><i>mm</i></span></label>' +
      '<button type="button" class="btn" data-m="addb">바디 저장</button><p class="hint">화각은 센서 가로 크기와 초점거리로 자동 계산돼요.</p></div>';
    modal('렌즈 · 바디', h, function (body) {
      body.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.m === 'addl') {
          var nm = $('lName').value.trim(); if (!nm) { toast('렌즈 이름을 적어주세요'); return; }
          var mn = parseFloat($('lMin').value) || 35, mx = $('lKind').value === 'prime' ? mn : Math.max(mn, parseFloat($('lMax').value) || mn);
          proj.lenses = proj.lenses || []; proj.lenses.push({ id: uid('L'), name: nm, min: mn, max: mx, fmax: parseFloat($('lF').value) || 2.8, cover: $('lCov').value });
          proj.metaUpdated = now(); saveLocal(); queueMeta(); toast('렌즈를 추가했어요'); openLenses(); renderPanel(); updateCamBar();
        }
        if (b.dataset.m === 'addb') {
          var bn = $('bName').value.trim(), sw = parseFloat($('bSw').value) || 35.6; if (!bn) { toast('바디 이름을 적어주세요'); return; }
          proj.bodies = proj.bodies || []; proj.bodies.push({ id: uid('B'), name: bn, sw: sw, crop: Math.round(36 / sw * 100) / 100, isos: DATA.bodies[0].isos, base: [] });
          proj.metaUpdated = now(); saveLocal(); queueMeta(); toast('바디를 추가했어요'); openLenses(); renderPanel();
        }
        if (b.dataset.dl) { proj.lenses = proj.lenses.filter(function (l) { return l.id !== b.dataset.dl; }); proj.metaUpdated = now(); saveLocal(); queueMeta(); openLenses(); renderPanel(); }
      });
    });
  }
  function openMenu() {
    var h = '<div class="menu">' +
      '<button type="button" class="row" data-m="png"><b>도면 이미지 저장</b><small>지금 2D 도면을 PNG로 (스태프 공유용)</small></button>' +
      '<button type="button" class="row" data-m="home"><b>프로젝트 · 씬 목록</b><small>다른 프로젝트나 씬으로 이동</small></button>' +
      '<button type="button" class="row" data-m="saveto"><b>저장 위치 바꾸기 / 복사본 저장</b><small>지금 컷(' + esc(where(cut)) + ')을 다른 프로젝트·씬·컷으로</small></button>' +
      '<button type="button" class="row" data-m="json"><b>이 프로젝트 파일로 내보내기</b><small>' + esc(curProj() ? curProj().name : '') + '의 모든 씬/컷·콘티·기록 (.json) · 다른 기기로 옮길 때</small></button>' +
      '<button type="button" class="row" data-m="jsonall"><b>전체 내보내기</b><small>모든 프로젝트 (.json) · 백업용</small></button>' +
      '<label class="row file"><b>파일 불러오기</b><small>내보낸 .json을 열어 합치기 (같은 컷은 더 최근 것으로)</small><input id="impFile" type="file" accept="application/json,.json"></label>' +
      '<button type="button" class="row" data-m="lens"><b>렌즈 · 바디 관리</b><small>렌즈를 언제든 추가</small></button>' +
      '<div class="row static"><b>저장 상태</b><small>' + esc($('sync').textContent) + '. 맥과 아이폰에서 같은 계정으로 열면 이어서 편집할 수 있어요. 오프라인일 때도 이 기기에 먼저 저장돼요.</small></div>' +
      '<div class="row static"><b>수치 안내</b><small>시제품이라 장비 광량·빔각·액세서리 배수는 추정값이에요. 계산 결과 옆 <em class="est">추정</em> 표시는 근사 계산이라는 뜻이에요.</small></div>' +
      '<div class="row static"><b>조작</b><small>2D: 드래그로 이동, 주황 점을 돌려 방향, 빈 곳 드래그로 화면 이동, 핀치/Ctrl+스크롤로 확대. 3D: W/S 전진·후진, A/D 좌우, Q/E 높이, Shift 빠르게, 트랙패드 두 손가락 위아래 틸트·좌우 팬, 핀치 줌.</small></div>' +
      '</div>';
    modal('메뉴', h, function (body) {
      body.addEventListener('click', async function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.m === 'png') { if (ui.view !== 'plan') setView('plan'); PL.draw(); var d = PL.png(); await download(cutTitle(cut) + ' 도면.png', dataURLBlob(d)); }
        if (b.dataset.m === 'json') { var cp = curProj(); await download((cp ? cp.name : 'Lighting Studio') + ' ' + todayStr() + '.json', JSON.stringify(exportData(cp && cp.id))); }
        if (b.dataset.m === 'jsonall') await download('Lighting Studio 전체 ' + todayStr() + '.json', JSON.stringify(exportData(null)));
        if (b.dataset.m === 'home') { closeModal(); showHome('scenes'); }
        if (b.dataset.m === 'saveto') openSaveTo(cut);
        if (b.dataset.m === 'lens') openLenses();
      });
      $('impFile').addEventListener('change', function () {
        var f = this.files[0]; if (!f) return; var r = new FileReader();
        r.onload = function () { var d; try { d = JSON.parse(r.result); } catch (e) { toast('파일을 읽지 못했어요'); return; } closeModal(); importData(d, f.name); };
        r.readAsText(f);
      });
    });
  }

  // ---------- 모달 ----------
  function modal(title, html, bind) {
    var m = $('modal'), body = $('mBody'), nb = body.cloneNode(false); body.parentNode.replaceChild(nb, body);
    $('mTitle').textContent = title; nb.innerHTML = html; m.hidden = false; if (bind) bind(nb);
  }
  function closeModal() { $('modal').hidden = true; }

  // ---------- 시작 ----------
  function start(hotData) {
    var raw = lsGet(LS);
    try { proj = raw ? JSON.parse(raw) : null; } catch (e) { proj = null; }
    if (!proj || !proj.cuts || !proj.cuts.length) proj = newProject();
    ['lenses', 'bodies', 'shots', 'logs'].forEach(function (k) { proj[k] = proj[k] || []; });
    proj.cuts.forEach(function (c) { c.objects.forEach(function (o) { if (o.type === 'actor' && !DATA.actorModels[o.model]) o.model = 'man'; }); }); // 삭제된 모델(어린아이·노인) 정리
    // 프로젝트가 없던 예전 데이터: 모든 컷을 '내 프로젝트'로
    proj.projects = proj.projects || [];
    proj.cuts.forEach(function (c) { if (!c.pid || !projOf(c.pid)) c.pid = defaultPid(); });
    cut = proj.cuts.filter(function (c) { return c.id === proj.active && !c.deleted; })[0];
    if (!cut) { proj.curPid = proj.curPid || defaultPid(); cut = liveCuts()[0] || proj.cuts.filter(function (c) { return !c.deleted; })[0]; }
    if (!cut) { cut = defaultCut(1, 1); cut.pid = defaultPid(); proj.cuts.push(cut); }
    proj.curPid = cut.pid; proj.active = cut.id;
    if (hotData && hotData.view) ui.view = hotData.view;
    sol = SOL.solve(cut);
    PL.init($('plan'), { cut: function () { return cut; }, sol: function () { return sol; }, sel: function () { return selId; },
      select: function (id) { roomMode = false; select(id); },
      change: function (o, live) { if (o.rig) rigFromPos(o); if (o.type === 'light' && o.preset) o.preset = null; if (live) { if (!change.pushed) { pushUndo(); change.pushed = true; } touchedLive(true); syncSel(o); } else { change.pushed = false; touchedLive(false); syncSel(o); } },
      lux: function (o) { return actorLux(o); } });
    var ok3 = E3.init($('frame'), $('wf'), { move: camMoved, pick: function (id) { roomMode = false; select(id); }, focal: focalNudge, reload: function () { recompute(true); }, status: function (t) { toast(t); } });
    if (!ok3) $('no3d').hidden = false;
    bindPanel(); bindCamBar();
    document.querySelectorAll('#viewSeg button').forEach(function (b) { b.addEventListener('click', function () { setView(b.dataset.v); }); });
    $('add').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && b.dataset.add) addObj(b.dataset.add); });
    $('undo').addEventListener('click', undo); $('redo').addEventListener('click', redo);
    $('cutBtn').addEventListener('click', function () { showHome('cuts'); }); bindHome(); $('logBtn').addEventListener('click', openLogs); $('boardBtn').addEventListener('click', openBoard); $('menuBtn').addEventListener('click', openMenu);
    $('mClose').addEventListener('click', closeModal);
    $('modal').addEventListener('click', function (e) { if (e.target === this) closeModal(); });
    $('zIn').addEventListener('click', function () { PL.zoom(1.25); }); $('zOut').addEventListener('click', function () { PL.zoom(0.8); }); $('zFit').addEventListener('click', function () { PL.refit(); });
    addEventListener('resize', function () { if (openSec != null) placePop(); });
    addEventListener('keydown', function (e) {
      if (e.target.closest && e.target.closest('input,textarea,select')) return;
      if (!$('home').hidden && e.key !== 'Escape') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      if (e.key === 'Escape') { if (!$('modal').hidden) closeModal(); else if (!$('home').hidden) hideHome(); else if (openSec != null) { openSec = null; renderPanel(); } else { selId = null; roomMode = false; renderPanel(); PL.draw(); } }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selId && ui.view === 'plan') { e.preventDefault(); delObj(selId); }
    });
    var hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(function () { return { view: ui.view }; });
    refreshHeader(); renderPanel(); setView(ui.view); recompute(true);
    if (!(hotData && hotData.view)) showHome();
    cloudInit();
  }
  function change() {}
  function syncSel(o) { if (o.id !== selId) return; ['x', 'y', 'pan', 'dirDeg'].forEach(function (k) { if (o[k] != null) syncPanelField(k, o[k]); }); updateReadouts(); if (o.type === 'window' || o.type === 'door') renderPanel(); }

  return { start: start, customBodies: function () { return (proj && proj.bodies) || []; } };
})();
