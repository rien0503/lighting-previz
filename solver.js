/* 장면 해석: 형상(레이 판정), 디퓨저/바운스/반사판/태양 2차 광원, 피사체 조도 */
var SOL = (function () {
  var D2R = Math.PI / 180, EPS = 1e-6;
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

  function frameAxes(pan, tilt) {
    var n = PHY.dirOf(pan, tilt), p = pan * D2R;
    var u = [Math.cos(p), 0, Math.sin(p)];
    var v = norm(cross(u, n));
    if (v[1] < 0) v = mul(v, -1);
    return { n: n, u: u, v: v };
  }

  // 창문/문이 붙은 벽 찾기 (40cm 이내면 벽에 붙임)
  function snapOpening(o, room) {
    var d = [['N', Math.abs(o.y)], ['S', Math.abs(o.y - room.d)], ['W', Math.abs(o.x)], ['E', Math.abs(o.x - room.w)]];
    d.sort(function (a, b) { return a[1] - b[1]; });
    if (!room.walls || d[0][1] > 40) { o.wall = null; return o; }
    var w = d[0][0]; o.wall = w;
    if (w === 'N') { o.y = 0; o.pan = 180; o.x = PHY.clamp(o.x, o.w / 2, room.w - o.w / 2); }
    if (w === 'S') { o.y = room.d; o.pan = 0; o.x = PHY.clamp(o.x, o.w / 2, room.w - o.w / 2); }
    if (w === 'W') { o.x = 0; o.pan = 90; o.y = PHY.clamp(o.y, o.w / 2, room.d - o.w / 2); }
    if (w === 'E') { o.x = room.w; o.pan = 270; o.y = PHY.clamp(o.y, o.w / 2, room.d - o.w / 2); }
    return o;
  }
  // 벽별 개구부 (m 단위, 벽 따라 a~b, 높이 lo~hi)
  function openings(cut) {
    var r = { N: [], S: [], W: [], E: [] };
    cut.objects.forEach(function (o) {
      if ((o.type !== 'window' && o.type !== 'door') || !o.wall) return;
      var along = (o.wall === 'N' || o.wall === 'S') ? o.x : o.y;
      var lo = o.type === 'door' ? 0 : (o.sill || 0), hi = lo + (o.h || 0);
      r[o.wall].push({ a: (along - o.w / 2) / 100, b: (along + o.w / 2) / 100, lo: lo / 100, hi: hi / 100, obj: o });
    });
    return r;
  }

  // 레이 판정용 형상 만들기
  function buildGeo(cut) {
    var room = cut.room, g = { room: room, W: room.w / 100, D: room.d / 100, H: room.h / 100, panels: [], boxes: [], open: openings(cut) };
    g.floorRho = surf(room.floorMat).rho; g.wallRho = surf(room.wallMat).rho; g.ceilRho = surf(room.ceilMat).rho;
    cut.objects.forEach(function (o) {
      var c = [o.x / 100, (o.z || 0) / 100, o.y / 100];
      if (o.type === 'reflector' || o.type === 'diffuser' || o.type === 'silk' || o.type === 'gobo' || o.type === 'floppy') {
        var ax = frameAxes(o.pan || 0, o.tilt || 0);
        var p = { o: o, c: c, n: ax.n, u: ax.u, v: ax.v, w: o.w / 100, h: o.h / 100, round: o.shape === 'round' };
        if (o.type === 'reflector') { var m = matOf(DATA.reflMats, o.mat); p.kind = 'refl'; p.rho = m.rho; p.mat = m; p.opaque = true; }
        else if (o.type === 'diffuser') { p.kind = 'diff'; p.spec = kindOf(DATA.diffKinds, o.kind); p.opaque = false; }
        else if (o.type === 'silk') { p.kind = 'silk'; p.spec = kindOf(DATA.silkKinds, o.kind); p.opaque = false; }
        else { p.kind = 'flag'; p.rho = 0.03; p.opaque = true; }
        g.panels.push(p);
      } else if (o.type === 'wall') {
        g.boxes.push({ o: o, c: [o.x / 100, 0, o.y / 100], pan: o.pan || 0, hw: o.w / 200, hd: (o.t || 15) / 200, h: (o.h || room.h) / 100, rho: g.wallRho, kind: 'wall' });
      } else if (o.type === 'prop') {
        var pd = DATA.props[o.kind] || DATA.props.box, ph = o.kind === 'pillar' ? room.h : (o.h || pd.h);
        g.boxes.push({ o: o, c: [o.x / 100, 0, o.y / 100], pan: o.pan || 0, hw: (o.w || pd.w) / 200, hd: (o.d || pd.d) / 200, h: ph / 100, rho: 0.3, kind: 'prop' });
      } else if (o.type === 'door' && o.wall) {
        // 문짝: 경첩 기준 회전하는 판
        var opn = (o.open || 0) / 100 * 90, sign = (o.wall === 'N' || o.wall === 'E') ? 1 : -1;
        var base = { N: 180, S: 0, W: 90, E: 270 }[o.wall];
        var inward = PHY.dirOf(base, 0); // 방 안쪽 방향
        var along = { N: [1, 0, 0], S: [1, 0, 0], W: [0, 0, 1], E: [0, 0, 1] }[o.wall];
        var hinge = add([o.x / 100, 0, o.y / 100], mul(along, -o.w / 200));
        var a = opn * D2R, dirLeaf = norm(add(mul(along, Math.cos(a)), mul(inward, Math.sin(a))));
        var cc = add(hinge, mul(dirLeaf, o.w / 200)); cc[1] = o.h / 200;
        var nrm = norm(cross(dirLeaf, [0, 1, 0]));
        g.panels.push({ o: o, c: cc, n: nrm, u: dirLeaf, v: [0, 1, 0], w: o.w / 100, h: o.h / 100, kind: 'door', rho: 0.4, opaque: true, sign: sign });
      }
    });
    return g;
  }
  function surf(id) { for (var i = 0; i < DATA.surfMats.length; i++) if (DATA.surfMats[i].id === id) return DATA.surfMats[i]; return DATA.surfMats[0]; }
  function matOf(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0]; }
  function kindOf(list, id) { return matOf(list, id); }

  function hitPanel(p, o, d) {
    var den = dot(p.n, d); if (Math.abs(den) < EPS) return null;
    var t = dot(sub(p.c, o), p.n) / den; if (t <= 1e-3) return null;
    var q = sub(add(o, mul(d, t)), p.c), lu = dot(q, p.u), lv = dot(q, p.v);
    if (p.round) { if ((lu * lu) / (p.w * p.w / 4) + (lv * lv) / (p.h * p.h / 4) > 1) return null; }
    else if (Math.abs(lu) > p.w / 2 || Math.abs(lv) > p.h / 2) return null;
    return { t: t, n: den < 0 ? p.n : mul(p.n, -1), front: den < 0 };
  }
  function hitBox(b, o, d) {
    var p = b.pan * D2R, cs = Math.cos(p), sn = Math.sin(p);
    var ox = o[0] - b.c[0], oz = o[2] - b.c[2];
    var lo = [ox * cs + oz * sn, o[1], -ox * sn + oz * cs];
    var ld = [d[0] * cs + d[2] * sn, d[1], -d[0] * sn + d[2] * cs];
    var mn = [-b.hw, 0, -b.hd], mx = [b.hw, b.h, b.hd], t0 = -Infinity, t1 = Infinity, ax = -1;
    for (var i = 0; i < 3; i++) {
      if (Math.abs(ld[i]) < EPS) { if (lo[i] < mn[i] || lo[i] > mx[i]) return null; continue; }
      var a = (mn[i] - lo[i]) / ld[i], c = (mx[i] - lo[i]) / ld[i];
      if (a > c) { var tmp = a; a = c; c = tmp; }
      if (a > t0) { t0 = a; ax = i; }
      if (c < t1) t1 = c;
      if (t0 > t1) return null;
    }
    if (t0 <= 1e-3) return null;
    var ln = [0, 0, 0]; ln[ax] = ld[ax] > 0 ? -1 : 1;
    var wn = [ln[0] * cs - ln[2] * sn, ln[1], ln[0] * sn + ln[2] * cs];
    return { t: t0, n: wn };
  }
  // 방 안쪽 면 (바닥, 천장, 4면 벽 + 개구부)
  function hitRoom(g, o, d) {
    var best = null, room = g.room;
    function test(t, n, kind, rho, wall, along, hgt) {
      if (t <= 1e-3 || (best && t >= best.t)) return;
      if (wall) {
        var ops = g.open[wall];
        for (var i = 0; i < ops.length; i++) if (along >= ops[i].a && along <= ops[i].b && hgt >= ops[i].lo && hgt <= ops[i].hi) return;
      }
      best = { t: t, n: n, kind: kind, rho: rho, surface: wall || kind };
    }
    var t, p;
    if (d[1] < -EPS) { t = -o[1] / d[1]; p = add(o, mul(d, t)); if (room.outdoor || (p[0] >= 0 && p[0] <= g.W && p[2] >= 0 && p[2] <= g.D)) test(t, [0, 1, 0], 'floor', g.floorRho); }
    if (room.ceiling && d[1] > EPS) { t = (g.H - o[1]) / d[1]; p = add(o, mul(d, t)); if (p[0] >= 0 && p[0] <= g.W && p[2] >= 0 && p[2] <= g.D) test(t, [0, -1, 0], 'ceiling', g.ceilRho); }
    if (room.walls) {
      var walls = [['N', 2, 0, [0, 0, 1]], ['S', 2, g.D, [0, 0, -1]], ['W', 0, 0, [1, 0, 0]], ['E', 0, g.W, [-1, 0, 0]]];
      walls.forEach(function (w) {
        var ax = w[1]; if (Math.abs(d[ax]) < EPS) return;
        var tt = (w[2] - o[ax]) / d[ax]; var q = add(o, mul(d, tt));
        if (q[1] < 0 || q[1] > g.H) return;
        var along = ax === 2 ? q[0] : q[2], lim = ax === 2 ? g.W : g.D;
        if (along < 0 || along > lim) return;
        if (dot(d, w[3]) > 0) return; // 바깥에서 안으로는 무시
        test(tt, w[3], 'wall', g.wallRho, w[0], along, q[1]);
      });
    }
    return best;
  }
  // 가장 가까운 불투명 충돌
  function cast(g, o, d, maxT, opt) {
    opt = opt || {};
    var best = hitRoom(g, o, d);
    if (best && best.t > maxT) best = null;
    g.boxes.forEach(function (b) {
      if (opt.skip === b.o) return;
      var h = hitBox(b, o, d); if (h && h.t < maxT && (!best || h.t < best.t)) best = { t: h.t, n: h.n, kind: b.kind, rho: b.rho, obj: b.o };
    });
    g.panels.forEach(function (p) {
      if (opt.skip === p.o) return;
      if (!p.opaque && !opt.translucent) return;
      var h = hitPanel(p, o, d); if (h && h.t < maxT && (!best || h.t < best.t)) best = { t: h.t, n: h.n, kind: p.kind, rho: p.rho, obj: p.o, panel: p, front: h.front };
    });
    return best;
  }

  function skyFactor(cut, g) {
    var room = cut.room;
    if (room.outdoor || (!room.ceiling && !room.walls)) return 1;
    var area = 0; ['N', 'S', 'W', 'E'].forEach(function (w) { g.open[w].forEach(function (op) { if (op.obj.type === 'window' || (op.obj.open || 0) > 0) area += (op.b - op.a) * (op.hi - op.lo) * (op.obj.type === 'door' ? (op.obj.open || 0) / 100 : 0.85); }); });
    if (!room.ceiling) area += g.W * g.D * 0.5;
    return PHY.clamp(area / (g.W * g.D) * 0.4, 0, 0.35);
  }

  function activeCam(cut) {
    var c = null; cut.objects.forEach(function (o) { if (o.type === 'camera' && (o.id === cut.activeCam || !c)) c = o.id === cut.activeCam ? o : (c || o); });
    return c;
  }

  // 모든 광원 계산
  function solve(cut) {
    var cam = activeCam(cut), camK = cam ? cam.wb || 5600 : 5600;
    var g = buildGeo(cut), out = { emitters: [], marks: [], sun: null, sky: 0, skyColor: [1, 1, 1], g: g, camK: camK };
    // 1) 조명
    var prim = [];
    cut.objects.forEach(function (o) { if (o.type === 'light' && o.on !== false) { var L = PHY.light(o, camK); L.kind = 'light'; L.obj = o; prim.push(L); } });
    // 2) 디퓨저/실크 통과
    var list = [];
    prim.forEach(function (L) {
      list.push(L);
      if (L.omni) return;
      var origin = add(L.pos, mul(L.dir, 0.05)), best = null;
      g.panels.forEach(function (p) {
        if (p.kind !== 'diff' && p.kind !== 'silk') return;
        var h = hitPanel(p, origin, L.dir); if (h && (!best || h.t < best.h.t)) best = { p: p, h: h };
      });
      if (!best) return;
      var block = cast(g, origin, L.dir, best.h.t);
      if (block) return;
      var d = best.h.t + 0.05, r = d * Math.tan(Math.min(L.beam, 170) / 2 * D2R);
      var frac = PHY.clamp((best.p.w * best.p.h) / (Math.PI * r * r), 0, 1);
      var phi = L.I * PHY.solidAngle(L.beam) * 0.6 * frac * best.p.spec.t;
      var fwd = best.h.front ? mul(best.p.n, -1) : best.p.n;
      var edir = best.p.kind === 'silk' ? norm(add(mul(fwd, 0.5), mul(L.dir, 0.5))) : fwd;
      var beam = best.p.spec.spread * 2;
      list.push({ kind: 'diff', src: L, obj: best.p.o, I: phi / (PHY.solidAngle(beam) * 0.6), beam: beam, pen: 1, size: [best.p.w, best.p.h],
        pos: add(add(origin, mul(L.dir, best.h.t)), mul(L.dir, 0.03)), dir: edir, color: L.color, K: L.K, est: true, omni: false });
      L.I *= (1 - frac);
      L.diffused = frac;
    });
    // 3) 태양
    var sun = cut.objects.filter(function (o) { return o.type === 'sun'; })[0];
    if (sun) {
      var city = matOf(DATA.cities, sun.city);
      var sp = PHY.sunPos(sun.date, sun.min, city.lat, city.lon, city.tz);
      var sl = PHY.sunLight(sp.el);
      var bearing = sun.manual ? sun.dirDeg : (cut.north || 0) + sp.az;
      var el = Math.max(sp.el, 0) * D2R, b = bearing * D2R;
      var sdir = [Math.sin(b) * Math.cos(el), Math.sin(el), -Math.cos(b) * Math.cos(el)];
      out.sun = { el: sp.el, az: sp.az, bearing: bearing, dir: sdir, lux: sl.direct, K: sl.K, phase: sl.phase, color: PHY.lightColor(sl.K, camK), obj: sun };
      out.sky = sl.sky * skyFactor(cut, g);
      out.skyColor = PHY.lightColor(sl.skyK, camK);
      out.skyK = sl.skyK;
      // 창으로 들어온 햇빛이 바닥에서 튀는 빛
      if (sl.direct > 0 && cut.room.walls) {
        ['N', 'S', 'W', 'E'].forEach(function (w) {
          g.open[w].forEach(function (op) {
            if (op.obj.type !== 'window') return;
            var nrm = { N: [0, 0, 1], S: [0, 0, -1], W: [1, 0, 0], E: [-1, 0, 0] }[w];
            var cosI = dot(sdir, mul(nrm, -1)); if (cosI <= 0) return; // 창 안쪽으로 들어오는지
            var area = (op.b - op.a) * (op.hi - op.lo);
            var phi = sl.direct * area * cosI * 0.85;
            var cen = (w === 'N' || w === 'S') ? [(op.a + op.b) / 2, (op.lo + op.hi) / 2, w === 'N' ? 0 : g.D] : [w === 'W' ? 0 : g.W, (op.lo + op.hi) / 2, (op.a + op.b) / 2];
            var into = mul(sdir, -1); if (into[1] >= -0.01) return;
            var t = -cen[1] / into[1], spot = add(cen, mul(into, t));
            if (spot[0] < 0 || spot[0] > g.W || spot[2] < 0 || spot[2] > g.D) return;
            var pb = phi * g.floorRho;
            list.push({ kind: 'bounce', I: pb / Math.PI, beam: 160, pen: 1, size: Math.sqrt(area * 2), pos: [spot[0], 0.03, spot[2]], dir: [0, 1, 0],
              color: mulc(out.sun.color, surf(cut.room.floorMat).lin), K: sl.K, est: true, omni: false, from: 'sun' });
            out.marks.push({ x: spot[0], y: spot[2], type: 'sun' });
          });
        });
      }
    }
    // 4) 면 바운스 (조명 축이 닿는 곳)
    var bounces = [];
    list.forEach(function (L) {
      if (L.omni || L.kind === 'bounce') return;
      var o2 = add(L.pos, mul(L.dir, 0.05));
      var h = cast(g, o2, L.dir, 60);
      if (!h || h.kind === 'refl' || h.kind === 'flag' || !h.rho) return;
      var phi = L.I * PHY.solidAngle(L.beam) * 0.6;
      var hitp = add(o2, mul(L.dir, h.t));
      var foot = 2 * h.t * Math.tan(Math.min(L.beam, 160) / 2 * D2R);
      var tint = h.kind === 'floor' ? surf(cut.room.floorMat).lin : (h.kind === 'ceiling' ? surf(cut.room.ceilMat).lin : surf(cut.room.wallMat).lin);
      var tn = PHY.lum(tint) || 1; tint = [tint[0] / tn, tint[1] / tn, tint[2] / tn];
      bounces.push({ kind: 'bounce', src: L, I: phi * h.rho / Math.PI, beam: 160, pen: 1, size: PHY.clamp(foot, 0.2, 4),
        pos: add(hitp, mul(h.n, 0.06)), dir: h.n, color: mulc(L.color, tint), K: L.K, est: true, omni: false, surface: h.surface });
    });
    bounces.sort(function (a, b) { return b.I - a.I; });
    bounces.slice(0, 6).forEach(function (b) { if (b.I > 5) { list.push(b); out.marks.push({ x: b.pos[0], y: b.pos[2], type: 'bounce', surface: b.surface }); } });
    // 5) 반사판
    g.panels.forEach(function (p) {
      if (p.kind !== 'refl' || p.rho < 0.05) return;
      var E = 0, domDir = null, domE = 0, col = [0, 0, 0];
      list.forEach(function (L) {
        if (L.kind === 'refl') return;
        var toL = sub(L.pos, p.c), d = len(toL), dl = mul(toL, 1 / d), cosIn = dot(p.n, dl);
        if (cosIn <= 0 || d < 0.05) return;
        var cf = PHY.coneFactor(L, mul(dl, -1)); if (cf <= 0) return;
        if (cast(g, add(p.c, mul(p.n, 0.02)), dl, d - 0.1, { skip: p.o })) return;
        var e = L.I * cf * cosIn / (d * d); E += e; col = add(col, mul(L.color, e));
        if (e > domE) { domE = e; domDir = dl; }
      });
      if (out.sun && out.sun.lux > 0) {
        var cs = dot(p.n, out.sun.dir);
        if (cs > 0 && !cast(g, add(p.c, mul(p.n, 0.02)), out.sun.dir, 80, { skip: p.o })) {
          var es = out.sun.lux * cs; E += es; col = add(col, mul(out.sun.color, es)); if (es > domE) { domE = es; domDir = out.sun.dir; }
        }
      }
      if (E <= 0) { p.E = 0; return; }
      p.E = E;
      var area = p.round ? Math.PI * p.w * p.h / 4 : p.w * p.h, phi = E * area * p.rho;
      var c = mul(col, 1 / E); c = [c[0] * p.mat.tint[0], c[1] * p.mat.tint[1], c[2] * p.mat.tint[2]];
      var cy = PHY.lum(c) || 1; c = mul(c, 1 / cy);
      var e2;
      if (p.mat.spec) {
        var r = sub(mul(p.n, 2 * dot(domDir, p.n)), domDir); // 거울 반사
        e2 = { dir: norm(r), beam: 30, I: phi / (PHY.solidAngle(30) * 0.6), pen: 0.6 };
      } else e2 = { dir: p.n, beam: 160, I: phi / Math.PI, pen: 1 };
      list.push({ kind: 'refl', obj: p.o, I: e2.I, beam: e2.beam, pen: e2.pen, size: [p.w, p.h], pos: add(p.c, mul(p.n, 0.03)), dir: e2.dir, color: c, est: true, omni: false });
    });
    out.emitters = list;
    return out;
  }
  function mulc(a, b) { var c = [a[0] * b[0], a[1] * b[1], a[2] * b[2]], y = PHY.lum(c) || 1; return [c[0] / y, c[1] / y, c[2] / y]; }

  // 피사체 위치 조도 (구형 입사, 가림 판정 포함)
  // facing 이 있으면 돔(입사광) 노출계처럼 그 방향을 향한 조도: (1+cos)/2 가중
  function dome(facing, dl) { return facing ? Math.max(0, (1 + dot(facing, dl)) / 2) : 1; }
  function contributions(sol, P, facing, skipObj) {
    var g = sol.g, out = [];
    sol.emitters.forEach(function (L) {
      var toL = sub(L.pos, P), d = len(toL); if (d < 0.05) return;
      var dl = mul(toL, 1 / d), cf = PHY.coneFactor(L, mul(dl, -1)); if (cf <= 0) return;
      if (L.kind === 'refl' || L.kind === 'diff') { if (dot(L.dir, mul(dl, -1)) <= 0) return; }
      var w = dome(facing, dl); if (w <= 0) return;
      if (cast(g, P, dl, d - 0.08, { skip: L.obj || skipObj })) return;
      out.push({ L: L, lux: L.I * cf / (d * d) * w });
    });
    if (sol.sun && sol.sun.lux > 0 && !cast(g, P, sol.sun.dir, 80, { skip: skipObj })) { var ws = dome(facing, sol.sun.dir); if (ws > 0) out.push({ sun: true, lux: sol.sun.lux * ws }); }
    if (sol.sky > 0) out.push({ sky: true, lux: sol.sky * (facing ? 0.6 : 1) });
    return out;
  }
  function luxAt(sol, P, skipObj, facing) { return contributions(sol, P, facing, skipObj).reduce(function (a, c) { return a + c.lux; }, 0); }
  // 포즈의 골반·척추·머리 회전(오일러 XYZ, engine3d와 같은 규칙)으로 머리 위치와 얼굴 방향 계산
  function rotE(e, v) {
    if (!e) return v;
    var x = v[0], y = v[1], z = v[2], c, s, t;
    c = Math.cos(e[2]); s = Math.sin(e[2]); t = x * c - y * s; y = x * s + y * c; x = t;   // Z
    c = Math.cos(e[1]); s = Math.sin(e[1]); t = x * c + z * s; z = -x * s + z * c; x = t;  // Y
    c = Math.cos(e[0]); s = Math.sin(e[0]); t = y * c - z * s; z = y * s + z * c; y = t;   // X
    return [x, y, z];
  }
  function poseRot(p, v, withHead) { var j = p.j || {}; if (withHead) v = rotE(j.head, v); return rotE(p.pelvis, rotE(j.spine, v)); }
  function toWorld(o, v) { var a = (o.pan || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c]; }
  function poseOf(o) { return DATA.poses[o.pose] || DATA.poses.stand; }
  // 머리(얼굴) 중심 [x, 높이, y] m
  function headPos(o) {
    var m = DATA.actorModels[o.model] || DATA.actorModels.mannequin, p = poseOf(o), H = m.h / 100;
    var off = toWorld(o, poseRot(p, [0, 0.4 * H, 0]));
    return [o.x / 100 + off[0], Math.max(0.1, p.pelvisY * H + off[1]), o.y / 100 + off[2]];
  }
  function faceDir(o) { return norm(toWorld(o, poseRot(poseOf(o), [0, 0, -1], true))); }
  function headHeight(o) { return headPos(o)[1]; }

  return { solve: solve, luxAt: luxAt, contributions: contributions, faceDir: faceDir, headHeight: headHeight, headPos: headPos, snapOpening: snapOpening, openings: openings, buildGeo: buildGeo, cast: cast, frameAxes: frameAxes, activeCam: activeCam, surf: surf, vec: { sub: sub, add: add, mul: mul, dot: dot, cross: cross, norm: norm, len: len } };
})();
