/* 2D 탑다운 도면 */
var PL = (function () {
  var D2R = Math.PI / 180, cv, ctx, wrap, s = 1, ox = 0, oy = 0, fitted = false, dpr = 1;
  var api = null; // { cut(), sol(), sel(), select(id), change(obj, live), lux(o) }
  var drag = null, pts = {}, pinch = null;

  function init(canvas, callbacks) {
    cv = canvas; wrap = canvas.parentNode; ctx = cv.getContext('2d'); api = callbacks;
    new ResizeObserver(function () { size(); draw(); }).observe(wrap);
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', wheel, { passive: false });
    size();
  }
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return;
    cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    if (!fitted) fit();
  }
  function fit() {
    var c = api.cut(); if (!c || !wrap.clientWidth) return;
    var w = wrap.clientWidth, h = wrap.clientHeight, rw = c.room.w + 260, rd = c.room.d + 260;
    s = Math.min(w / rw, h / rd); ox = (w - c.room.w * s) / 2; oy = (h - c.room.d * s) / 2; fitted = true; draw();
  }
  function X(x) { return x * s + ox; } function Y(y) { return y * s + oy; }
  function W(px, py) { return [(px - ox) / s, (py - oy) / s]; }

  function draw() {
    var c = api.cut(); if (!c || !ctx) return;
    var w = cv.width / dpr, h = cv.height / dpr, sol = api.sol(), sel = api.sel();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0d0e10'; ctx.fillRect(0, 0, w, h);
    // 격자 50cm / 1m
    var x0 = W(0, 0), x1 = W(w, h);
    for (var gx = Math.floor(x0[0] / 50) * 50; gx <= x1[0]; gx += 50) { ctx.strokeStyle = gx % 100 === 0 ? '#1f2227' : '#16181b'; line(X(gx), 0, X(gx), h, 1); }
    for (var gy = Math.floor(x0[1] / 50) * 50; gy <= x1[1]; gy += 50) { ctx.strokeStyle = gy % 100 === 0 ? '#1f2227' : '#16181b'; line(0, Y(gy), w, Y(gy), 1); }
    var room = c.room;
    // 바닥
    if (!room.outdoor) { ctx.fillStyle = '#15171a'; ctx.fillRect(X(0), Y(0), room.w * s, room.d * s); }
    // 빔 (아래층)
    c.objects.forEach(function (o) { if (o.type === 'light' && o.on !== false) beam(o, sol); });
    // 바운스 표시
    (sol.marks || []).forEach(function (m) {
      ctx.strokeStyle = m.type === 'sun' ? 'rgba(255,200,80,.8)' : 'rgba(255,140,60,.8)'; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(X(m.x * 100), Y(m.y * 100), 14, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      label(m.type === 'sun' ? '햇빛 바운스' : '바운스', X(m.x * 100), Y(m.y * 100) + 26, '#ffb066', 10, 'center');
    });
    // 벽
    if (room.walls && !room.outdoor) walls(c);
    // 오브젝트
    var order = { prop: 0, wall: 0, window: 1, door: 1, reflector: 2, diffuser: 2, silk: 2, gobo: 2, floppy: 2, light: 3, camera: 4, actor: 5, sun: 6 };
    c.objects.slice().sort(function (a, b) { return (order[a.type] || 0) - (order[b.type] || 0); }).forEach(function (o) { drawObj(o, c, sol, o.id === sel); });
    // 선택 핸들
    var so = c.objects.filter(function (o) { return o.id === sel; })[0];
    if (so && rotatable(so)) { var hp = handlePos(so); ctx.strokeStyle = '#ff5a1f'; line(X(so.x), Y(so.y), hp[0], hp[1], 1.5); ctx.fillStyle = '#ff5a1f'; dot(hp[0], hp[1], 7); ctx.fillStyle = '#111'; dot(hp[0], hp[1], 3); }
    compass(c, w);
    scaleBar(h);
  }
  function line(a, b, c2, d, lw) { ctx.lineWidth = lw || 1; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c2, d); ctx.stroke(); }
  function dot(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
  function label(t, x, y, col, size, align, weight) {
    ctx.font = (weight || 500) + ' ' + (size || 11) + 'px "IBM Plex Sans KR", system-ui, sans-serif'; ctx.textAlign = align || 'left';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(13,14,16,.85)'; ctx.strokeText(t, x, y); ctx.fillStyle = col || '#ddd'; ctx.fillText(t, x, y);
  }
  function fwd(p) { return [Math.sin(p * D2R), -Math.cos(p * D2R)]; }
  function rotatable(o) { return ['actor', 'light', 'camera', 'reflector', 'diffuser', 'silk', 'gobo', 'floppy', 'prop', 'wall'].indexOf(o.type) >= 0; }
  function handlePos(o) { var f = fwd(o.pan || 0), L = 46; return [X(o.x) + f[0] * L, Y(o.y) + f[1] * L]; }

  function beam(o, sol) {
    var L = PHY.light(o, 5600), e = (sol.emitters || []).filter(function (x) { return x.obj === o && x.kind === 'light'; })[0];
    var I = e ? e.I : L.I;
    var r = PHY.clamp(Math.sqrt(I / 100) * 100, 40, 900) * s, col = PHY.kelvinHex(L.K);
    var cx = X(o.x), cy = Y(o.y), g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, hexA(col, 0.38)); g.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = g; ctx.beginPath();
    if (L.omni) ctx.arc(cx, cy, r, 0, Math.PI * 2);
    else {
      var half = Math.min(L.beam, 170) / 2 * D2R, a = (o.pan || 0) * D2R - Math.PI / 2;
      ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a - half, a + half); ctx.closePath();
    }
    ctx.fill();
    // 디퓨저 통과 후
    (sol.emitters || []).forEach(function (d) {
      if (d.kind !== 'diff' || d.src !== e) return;
      var dx = X(d.pos[0] * 100), dy = Y(d.pos[2] * 100), rr = PHY.clamp(Math.sqrt(d.I / 100) * 100, 40, 600) * s;
      var gg = ctx.createRadialGradient(dx, dy, 2, dx, dy, rr); gg.addColorStop(0, hexA(col, 0.3)); gg.addColorStop(1, hexA(col, 0));
      var aa = Math.atan2(d.dir[2], d.dir[0]), hh = Math.min(d.beam, 170) / 2 * D2R;
      ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.arc(dx, dy, rr, aa - hh, aa + hh); ctx.closePath(); ctx.fill();
    });
  }
  function hexA(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }

  function walls(c) {
    var room = c.room, ops = SOL.openings(c), T = 15;
    ctx.strokeStyle = '#d8d8d4'; ctx.lineCap = 'butt';
    [['N', 0, 0, room.w, 0], ['S', 0, room.d, room.w, room.d], ['W', 0, 0, 0, room.d], ['E', room.w, 0, room.w, room.d]].forEach(function (wl) {
      var horiz = wl[0] === 'N' || wl[0] === 'S', Ln = horiz ? room.w : room.d, list = ops[wl[0]].slice().sort(function (a, b) { return a.a - b.a; }), cur = 0;
      var off = { N: -T / 2, S: T / 2, W: -T / 2, E: T / 2 }[wl[0]];
      function seg(a, b) { if (b <= a) return; if (horiz) line(X(a), Y(wl[2] + off), X(b), Y(wl[2] + off), Math.max(2, T * s)); else line(X(wl[1] + off), Y(a), X(wl[1] + off), Y(b), Math.max(2, T * s)); }
      list.forEach(function (op) { seg(cur, op.a * 100); cur = Math.max(cur, op.b * 100); });
      seg(cur, Ln);
      list.forEach(function (op) {
        var a = op.a * 100, b = op.b * 100, o = op.obj;
        if (o.type === 'window') {
          ctx.strokeStyle = '#7cc3e6';
          if (horiz) { line(X(a), Y(wl[2] + off - T * 0.3), X(b), Y(wl[2] + off - T * 0.3), 1.5); line(X(a), Y(wl[2] + off + T * 0.3), X(b), Y(wl[2] + off + T * 0.3), 1.5); }
          else { line(X(wl[1] + off - T * 0.3), Y(a), X(wl[1] + off - T * 0.3), Y(b), 1.5); line(X(wl[1] + off + T * 0.3), Y(a), X(wl[1] + off + T * 0.3), Y(b), 1.5); }
          ctx.strokeStyle = '#d8d8d4';
        } else {
          // 문: 열림 각도
          var ang = (o.open || 0) / 100 * 90 * D2R, inward = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] }[wl[0]];
          var hx = horiz ? a : wl[1], hy = horiz ? wl[2] : a, along = horiz ? [1, 0] : [0, 1];
          var tip = [hx + (along[0] * Math.cos(ang) + inward[0] * Math.sin(ang)) * o.w, hy + (along[1] * Math.cos(ang) + inward[1] * Math.sin(ang)) * o.w];
          ctx.strokeStyle = '#c9a27a'; line(X(hx), Y(hy), X(tip[0]), Y(tip[1]), 2.5);
          ctx.strokeStyle = 'rgba(201,162,122,.45)'; ctx.setLineDash([3, 4]); ctx.beginPath();
          var a0 = Math.atan2(along[1], along[0]), a1 = Math.atan2(inward[1], inward[0]);
          var sweep = ((a1 - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          ctx.arc(X(hx), Y(hy), o.w * s, a0, a0 + sweep, sweep < 0); ctx.stroke(); ctx.setLineDash([]);
          ctx.strokeStyle = '#d8d8d4';
        }
      });
    });
  }

  function drawObj(o, c, sol, selected) {
    var x = X(o.x), y = Y(o.y), p = (o.pan || 0) * D2R, f = fwd(o.pan || 0), acc = selected ? '#ff5a1f' : null;
    ctx.save();
    if (o.type === 'actor') {
      var m = DATA.actorModels[o.model] || DATA.actorModels.mannequin, H = m.h, shw = m.sh * H;
      ctx.translate(x, y); ctx.rotate(p);
      ctx.fillStyle = o.model === 'mannequin' ? '#8e8a84' : '#5d6470'; ctx.strokeStyle = acc || '#c9ccd2'; ctx.lineWidth = selected ? 2 : 1;
      ctx.beginPath(); ctx.ellipse(0, 2 * s, shw / 2 * s, 12 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = o.model === 'mannequin' ? '#a8a49d' : (o.skin === 'dark' ? '#5a3a2a' : o.skin === 'mid' ? '#a0704f' : '#d8ab8f');
      ctx.beginPath(); ctx.arc(0, 0, 9 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = acc || '#fff'; ctx.beginPath(); ctx.moveTo(-3 * s, -8 * s); ctx.lineTo(0, -14 * s); ctx.lineTo(3 * s, -8 * s); ctx.fill();
      ctx.restore();
      var lux = api.lux(o);
      label(o.name || '배우', x, y + Math.max(18, shw / 2 * s) + 12, acc || '#f1f1ee', 12, 'center', 600);
      if (lux != null) label(Math.round(lux).toLocaleString() + ' lx · 추정', x, y + Math.max(18, shw / 2 * s) + 26, '#ffcf8a', 10, 'center');
      return;
    }
    if (o.type === 'light') {
      var L = PHY.light(o, 5600), fx = L.fx;
      ctx.translate(x, y); ctx.rotate(p);
      ctx.fillStyle = o.on === false ? '#333' : '#26282c'; ctx.strokeStyle = acc || PHY.kelvinHex(L.K); ctx.lineWidth = selected ? 2.2 : 1.4;
      if (fx.type === 'panel' || fx.type === 'tube' || fx.type === 'mini') { var pw = Math.max(fx.size[0] * 100 * s, 10), ph = Math.max((fx.type === 'panel' ? 8 : 5) * s, 6); ctx.fillRect(-pw / 2, -ph / 2, pw, ph); ctx.strokeRect(-pw / 2, -ph / 2, pw, ph); }
      else if (L.omni) { ctx.beginPath(); ctx.arc(0, 0, Math.max(7, (Array.isArray(L.size) ? 0.3 : L.size) * 50 * s), 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      else {
        var bw = Math.max(18 * s, 9), bh = Math.max(26 * s, 12);
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh); ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
        var a = DATA.accMap[o.acc];
        if (fx.type === 'cob' && a && a.soft) { var sw = (Array.isArray(a.size) ? a.size[0] : a.size) * 100 * s; ctx.beginPath(); ctx.moveTo(-bw / 2, -bh / 2); ctx.lineTo(-sw / 2, -bh / 2 - sw * 0.45); ctx.lineTo(sw / 2, -bh / 2 - sw * 0.45); ctx.lineTo(bw / 2, -bh / 2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else { ctx.beginPath(); ctx.moveTo(-bw / 2, -bh / 2); ctx.lineTo(-bw * 0.8, -bh / 2 - 8 * s); ctx.lineTo(bw * 0.8, -bh / 2 - 8 * s); ctx.lineTo(bw / 2, -bh / 2); ctx.stroke(); }
        if (o.barn) { ctx.strokeStyle = '#888'; line(-bw * 0.8, -bh / 2 - 8 * s, -bw * 1.1, -bh / 2 - 20 * s, 1.5); line(bw * 0.8, -bh / 2 - 8 * s, bw * 1.1, -bh / 2 - 20 * s, 1.5); }
      }
      ctx.restore();
      var sub = (o.on === false ? '꺼짐 · ' : '') + Math.round(L.K) + 'K · ' + (o.dim == null ? 100 : o.dim) + '%' + (o.filters && o.filters.length ? ' · ' + o.filters.map(function (id) { return DATA.filterMap[id] ? DATA.filterMap[id].name : ''; }).join('+') : '');
      label(fx.name, x, y + 26, acc || '#f1f1ee', 11, 'center', 600);
      label(sub, x, y + 39, '#a9adb5', 10, 'center');
      if (o.z != null) label('높이 ' + Math.round(o.z) + 'cm', x, y + 51, '#7f838b', 10, 'center');
      return;
    }
    if (o.type === 'camera') {
      var body = camBody(o), hf = 2 * Math.atan(body.sw / 2 / (o.focal || 35)), Ln = 700 * s, isAct = o.id === c.activeCam;
      ctx.translate(x, y); ctx.rotate(p);
      ctx.strokeStyle = isAct ? 'rgba(255,90,31,.7)' : 'rgba(200,200,200,.4)'; ctx.setLineDash([5, 4]);
      line(0, 0, -Math.tan(hf / 2) * Ln, -Ln, 1); line(0, 0, Math.tan(hf / 2) * Ln, -Ln, 1); ctx.setLineDash([]);
      ctx.fillStyle = isAct ? 'rgba(255,90,31,.06)' : 'rgba(255,255,255,.03)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-Math.tan(hf / 2) * Ln, -Ln); ctx.lineTo(Math.tan(hf / 2) * Ln, -Ln); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#222'; ctx.strokeStyle = acc || (isAct ? '#ff5a1f' : '#ccc'); ctx.lineWidth = selected ? 2 : 1.4;
      var cw = Math.max(14 * s, 12), ch = Math.max(12 * s, 10); ctx.fillRect(-cw / 2, -ch / 2, cw, ch); ctx.strokeRect(-cw / 2, -ch / 2, cw, ch);
      ctx.fillRect(-cw / 4, -ch / 2 - 8, cw / 2, 8); ctx.strokeRect(-cw / 4, -ch / 2 - 8, cw / 2, 8);
      ctx.restore();
      label((o.name || '카메라') + ' · ' + Math.round(o.focal || 35) + 'mm', x, y + 24, acc || '#f1f1ee', 11, 'center', 600);
      label('높이 ' + Math.round(o.z || 0) + 'cm' + (isAct ? ' · 보는 중' : ''), x, y + 37, '#a9adb5', 10, 'center');
      return;
    }
    if (o.type === 'reflector' || o.type === 'diffuser' || o.type === 'silk' || o.type === 'gobo' || o.type === 'floppy') {
      var half = o.w / 2 * s, ux = Math.cos(p), uy = Math.sin(p);
      var col = { reflector: { white: '#f2f2ee', silver: '#cfd6de', gold: '#e2b45a', neg: '#111' }[o.mat || 'white'], diffuser: '#f5f5f5', silk: '#f5f5f5', gobo: '#0a0a0a', floppy: '#0a0a0a' }[o.type];
      ctx.lineCap = 'round';
      if (o.type === 'gobo' || o.type === 'floppy' || o.mat === 'neg') { ctx.strokeStyle = acc || '#bbb'; line(x - ux * half, y - uy * half, x + ux * half, y + uy * half, 8); }
      ctx.strokeStyle = col;
      if (o.type === 'diffuser') ctx.setLineDash([6, 4]); if (o.type === 'silk') ctx.setLineDash([2, 3]);
      line(x - ux * half, y - uy * half, x + ux * half, y + uy * half, o.type === 'gobo' || o.type === 'floppy' || o.mat === 'neg' ? 5 : 4);
      ctx.setLineDash([]);
      if (selected) { ctx.strokeStyle = '#ff5a1f'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 5, y - 5, 10, 10); }
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; line(x, y, x + f[0] * 12, y + f[1] * 12, 1);
      var nm = { reflector: '반사판', diffuser: '디퓨저', silk: '실크', gobo: '고보', floppy: '플로피' }[o.type];
      var info = o.type === 'reflector' ? (DATA.reflMats.filter(function (m) { return m.id === (o.mat || 'white'); })[0] || {}).name : (o.type === 'diffuser' ? kindName(DATA.diffKinds, o.kind) : o.type === 'silk' ? kindName(DATA.silkKinds, o.kind) : '');
      label(nm + ' ' + o.w + '×' + o.h, x, y + 20, acc || '#e6e6e2', 11, 'center', 600);
      if (info) label(info, x, y + 33, '#a9adb5', 10, 'center');
      ctx.restore(); return;
    }
    if (o.type === 'prop' || o.type === 'wall') {
      var pd = DATA.props[o.kind] || DATA.props.box, w2 = (o.type === 'wall' ? o.w : (o.w || pd.w)) * s, d2 = (o.type === 'wall' ? (o.t || 15) : (o.d || pd.d)) * s;
      ctx.translate(x, y); ctx.rotate(p);
      ctx.fillStyle = o.type === 'wall' ? '#cfcfcb' : '#2a2d32'; ctx.strokeStyle = acc || (o.type === 'wall' ? '#eee' : '#6b7078'); ctx.lineWidth = selected ? 2 : 1;
      ctx.fillRect(-w2 / 2, -d2 / 2, w2, d2); ctx.strokeRect(-w2 / 2, -d2 / 2, w2, d2);
      ctx.restore();
      if (o.type === 'prop') label(o.name || pd.name, x, y + 4, acc || '#c8ccd2', 11, 'center');
      else if (selected) label('벽 ' + o.w + 'cm', x, y - 10, acc, 11, 'center');
      return;
    }
    if ((o.type === 'window' || o.type === 'door') && !o.wall) {
      ctx.translate(x, y); ctx.rotate(p);
      ctx.strokeStyle = acc || (o.type === 'window' ? '#7cc3e6' : '#c9a27a'); line(-o.w / 2 * s, 0, o.w / 2 * s, 0, 4);
      ctx.restore(); label(o.type === 'window' ? '창문 (벽에 붙지 않음)' : '문 (벽에 붙지 않음)', x, y + 16, '#a9adb5', 10, 'center'); return;
    }
    if (o.type === 'window' || o.type === 'door') {
      if (selected) { ctx.strokeStyle = '#ff5a1f'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 8, y - 8, 16, 16); }
      var inw = fwd(o.pan || 0);
      label(o.type === 'window' ? '창 ' + o.w + '×' + o.h : '문 ' + (o.open || 0) + '%', x + inw[0] * 22, y + inw[1] * 22 + 4, o.type === 'window' ? '#7cc3e6' : '#c9a27a', 10, 'center');
      ctx.restore(); return;
    }
    if (o.type === 'sun') {
      var sp = sunScreen(c, sol); ctx.restore(); if (!sp) return;
      var sn = sol.sun, hx = sp[2], hy = sp[3];
      ctx.strokeStyle = '#ffc24a'; ctx.fillStyle = '#ffc24a'; line(sp[0], sp[1], hx, hy, 2);
      var ang = Math.atan2(hy - sp[1], hx - sp[0]); ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(ang - 0.4) * 10, hy - Math.sin(ang - 0.4) * 10); ctx.lineTo(hx - Math.cos(ang + 0.4) * 10, hy - Math.sin(ang + 0.4) * 10); ctx.fill();
      ctx.fillStyle = sn && sn.el > 0 ? '#ffc24a' : '#6d8dff'; dot(sp[0], sp[1], selected ? 13 : 11);
      if (selected) { ctx.strokeStyle = '#ff5a1f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sp[0], sp[1], 15, 0, Math.PI * 2); ctx.stroke(); }
      var tm = mmToHM(o.min);
      label('태양 ' + tm + ' · ' + (sn ? sn.phase : ''), sp[0], sp[1] - 18, '#ffd58a', 11, 'center', 600);
      if (sn) label('고도 ' + sn.el.toFixed(0) + '° · ' + Math.round(sn.K) + 'K · 추정', sp[0], sp[1] + 26, '#c9b58a', 10, 'center');
      return;
    }
    ctx.restore();
  }
  function kindName(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name; return list[0].name; }
  function mmToHM(m) { m = Math.round(m || 0); return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
  function camBody(o) { var all = DATA.bodies.concat(APP.customBodies()); for (var i = 0; i < all.length; i++) if (all[i].id === o.body) return all[i]; return DATA.bodies[0]; }
  function sunScreen(c, sol) {
    if (!sol.sun) return null;
    var b = sol.sun.bearing * D2R, cx = c.room.w / 2, cy = c.room.d / 2, R = Math.max(c.room.w, c.room.d) / 2 + 110;
    var sx = cx + Math.sin(b) * R, sy = cy - Math.cos(b) * R, hx = cx + Math.sin(b) * (R - 70), hy = cy - Math.cos(b) * (R - 70);
    return [X(sx), Y(sy), X(hx), Y(hy)];
  }
  function compass(c, w) {
    var x = w - 34, y = 34, a = (c.north || 0) * D2R;
    ctx.strokeStyle = '#3a3e45'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ff5a1f'; ctx.beginPath(); ctx.moveTo(x + Math.sin(a) * 17, y - Math.cos(a) * 17); ctx.lineTo(x + Math.sin(a + 2.6) * 8, y - Math.cos(a + 2.6) * 8); ctx.lineTo(x + Math.sin(a - 2.6) * 8, y - Math.cos(a - 2.6) * 8); ctx.fill();
    label('N', x + Math.sin(a) * 29, y - Math.cos(a) * 29 + 4, '#ff8a5c', 11, 'center', 700);
  }
  function scaleBar(h) {
    var cm = [50, 100, 200, 500].filter(function (v) { return v * s >= 60; })[0] || 500;
    ctx.strokeStyle = '#9a9ea6'; line(14, h - 18, 14 + cm * s, h - 18, 1.5); line(14, h - 23, 14, h - 13, 1.5); line(14 + cm * s, h - 23, 14 + cm * s, h - 13, 1.5);
    label(cm >= 100 ? (cm / 100) + 'm' : cm + 'cm', 14, h - 26, '#9a9ea6', 10);
  }

  // ---------- 선택/이동 ----------
  function hit(px, py) {
    var c = api.cut(), sel = api.sel(), sol = api.sol(), w = W(px, py), tol = 12 / s;
    var so = c.objects.filter(function (o) { return o.id === sel; })[0];
    if (so && rotatable(so)) { var hp = handlePos(so); if (Math.hypot(px - hp[0], py - hp[1]) < 16) return { o: so, rot: true }; }
    for (var i = c.objects.length - 1; i >= 0; i--) {
      var o = c.objects[i];
      if (o.type === 'sun') { var sp = sunScreen(c, sol); if (sp && Math.hypot(px - sp[0], py - sp[1]) < 18) return { o: o, sun: true }; continue; }
      var dx = w[0] - o.x, dy = w[1] - o.y, p = (o.pan || 0) * D2R;
      var lx = dx * Math.cos(p) + dy * Math.sin(p), ly = -dx * Math.sin(p) + dy * Math.cos(p);
      if (o.type === 'reflector' || o.type === 'diffuser' || o.type === 'silk' || o.type === 'gobo' || o.type === 'floppy' || o.type === 'window' || o.type === 'door') { if (Math.abs(lx) <= o.w / 2 + tol && Math.abs(ly) <= 10 + tol) return { o: o }; continue; }
      if (o.type === 'prop' || o.type === 'wall') { var pd = DATA.props[o.kind] || DATA.props.box, ww = o.type === 'wall' ? o.w : (o.w || pd.w), dd = o.type === 'wall' ? (o.t || 15) : (o.d || pd.d); if (Math.abs(lx) <= ww / 2 + tol && Math.abs(ly) <= dd / 2 + tol) return { o: o }; continue; }
      var r = o.type === 'actor' ? 28 : 22;
      if (Math.hypot(dx, dy) < r + tol) return { o: o };
    }
    return null;
  }
  function down(e) {
    cv.setPointerCapture(e.pointerId);
    var r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    pts[e.pointerId] = [px, py];
    var ids = Object.keys(pts);
    if (ids.length === 2) { var a = pts[ids[0]], b = pts[ids[1]]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 }; if (drag && drag.changed) api.change(drag.o, false); drag = null; return; }
    var h = hit(px, py);
    if (h) {
      if (h.o.id !== api.sel()) api.select(h.o.id);
      var w = W(px, py);
      drag = { o: h.o, rot: h.rot, sun: h.sun, dx: w[0] - h.o.x, dy: w[1] - h.o.y, changed: false };
    } else { drag = { pan: true, px: px, py: py, moved: false }; }
  }
  function move(e) {
    if (!pts[e.pointerId]) return;
    var r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    pts[e.pointerId] = [px, py];
    var ids = Object.keys(pts);
    if (ids.length === 2 && pinch) {
      var a = pts[ids[0]], b = pts[ids[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
      zoomAt(pinch.cx, pinch.cy, d / pinch.d); ox += cx - pinch.cx; oy += cy - pinch.cy; pinch = { d: d, cx: cx, cy: cy }; draw(); return;
    }
    if (!drag) return;
    if (drag.pan) { ox += px - drag.px; oy += py - drag.py; drag.px = px; drag.py = py; drag.moved = true; draw(); return; }
    var w = W(px, py), o = drag.o, c = api.cut();
    if (drag.sun) { var cx2 = c.room.w / 2, cy2 = c.room.d / 2; o.manual = true; o.dirDeg = Math.round((Math.atan2(w[0] - cx2, -(w[1] - cy2)) / D2R + 360) % 360); }
    else if (drag.rot) { o.pan = Math.round((Math.atan2(w[0] - o.x, -(w[1] - o.y)) / D2R + 360) % 360); if (o.aim) o.aim = null; if (o.preset) o.preset = null; if (o.rig) o.rig = null; }
    else {
      o.x = Math.round(w[0] - drag.dx); o.y = Math.round(w[1] - drag.dy);
      if (o.type === 'window' || o.type === 'door') SOL.snapOpening(o, c.room);
    }
    drag.changed = true;
    api.change(o, true);
  }
  function up(e) {
    delete pts[e.pointerId];
    if (Object.keys(pts).length < 2) pinch = null;
    if (drag && drag.pan && !drag.moved) api.select(null);
    if (drag && drag.changed) api.change(drag.o, false);
    if (!Object.keys(pts).length) drag = null;
  }
  function wheel(e) {
    e.preventDefault();
    var r = cv.getBoundingClientRect();
    if (e.ctrlKey) zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01));
    else { ox -= e.deltaX; oy -= e.deltaY; }
    draw();
  }
  function zoomAt(px, py, k) { var ns = PHY.clamp(s * k, 0.15, 12); k = ns / s; ox = px - (px - ox) * k; oy = py - (py - oy) * k; s = ns; }
  function zoom(k) { var w = cv.width / dpr, h = cv.height / dpr; zoomAt(w / 2, h / 2, k); draw(); }
  function center() { var w = cv.width / dpr, h = cv.height / dpr; return W(w / 2, h / 2); }
  function png() { return cv.toDataURL('image/png'); }

  return { init: init, draw: draw, fit: fit, zoom: zoom, center: center, size: size, png: png, refit: function () { fitted = false; size(); fit(); } };
})();
