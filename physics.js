/* 조명 계산: 색온도, 광량, 노출, 태양 위치 */
var PHY = (function () {
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  var D2R = Math.PI / 180;

  // Kelvin → 선형 RGB (Tanner Helland 근사 → 감마 해제)
  function kelvinLin(K) {
    var t = clamp(K, 1000, 40000) / 100, r, g, b;
    if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; }
    else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); }
    if (t >= 66) b = 255; else if (t <= 19) b = 0; else b = 138.5177312231 * Math.log(t - 10) - 305.0447927307;
    return [r, g, b].map(function (c) { return Math.pow(clamp(c, 0, 255) / 255, 2.2); });
  }
  function lum(c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  // 카메라 화이트밸런스 기준 조명 색 (휘도 1로 정규화)
  function lightColor(K, camK, tint) {
    var a = kelvinLin(K), w = kelvinLin(camK), c = [a[0] / w[0], a[1] / w[1], a[2] / w[2]];
    if (tint) c = [c[0] * tint[0], c[1] * tint[1], c[2] * tint[2]];
    var y = lum(c) || 1;
    return [c[0] / y, c[1] / y, c[2] / y];
  }
  // 화면 표시용 sRGB hex (빔 색)
  function kelvinHex(K) {
    var c = kelvinLin(K).map(function (v) { return Math.round(Math.pow(v, 1 / 2.2) * 255); });
    return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }

  function fixtureById(id) { for (var i = 0; i < DATA.fixtures.length; i++) if (DATA.fixtures[i].id === id) return DATA.fixtures[i]; return DATA.fixtures[0]; }

  // 오브젝트 방향 벡터 (평면: x 오른쪽, y 아래 / 3D: x, 높이, y)
  function dirOf(pan, tilt) {
    var p = pan * D2R, t = tilt * D2R;
    return [Math.sin(p) * Math.cos(t), Math.sin(t), -Math.cos(p) * Math.cos(t)];
  }

  // 조명 오브젝트 → 유효 광원
  function light(o, camK) {
    var fx = fixtureById(o.fx), beam, mul = 1, pen = 0.5, size = fx.size, omni = false, I, est = false, accName = '';
    var notes = [];
    if (fx.type === 'cob') {
      var a = DATA.accMap[o.acc] || DATA.accMap.refl; accName = a.name;
      if (a.fresnel) {
        var z = clamp(o.zoom == null ? 0.5 : o.zoom, 0, 1);
        beam = lerp(a.spot[0], a.flood[0], z);
        mul = Math.exp(lerp(Math.log(a.spot[1]), Math.log(a.flood[1]), z));
        size = a.size;
      } else if (a.lantern) {
        if (o.skirt) { beam = 170; mul = a.mul * 1.3; } else { beam = 340; mul = a.mul; omni = true; }
        size = a.size;
      } else {
        beam = a.beam; mul = a.mul; size = a.size;
        if (a.soft && o.grid) { beam = 45; mul *= 0.85; notes.push('그리드'); }
      }
      pen = a.pen;
      if (o.acc !== 'refl') est = true;
      I = fx.lux * mul;
    } else if (fx.type === 'focus') {
      var zz = clamp(o.zoom == null ? 0.5 : o.zoom, 0, 1);
      beam = lerp(fx.beam[0], fx.beam[1], zz);
      I = Math.exp(lerp(Math.log(fx.lux[0]), Math.log(fx.lux[1]), zz));
      pen = 0.35; accName = '내장 줌';
    } else if (fx.type === 'bulb') {
      beam = 340; omni = true; I = fx.lux; pen = 1; accName = '전구';
    } else {
      beam = fx.beam; I = fx.lux; pen = 0.9;
      if (o.grid && fx.type === 'panel') { beam = Math.min(beam, 40); I *= 1.1; notes.push('그리드'); est = true; }
      accName = '기본';
    }
    if (o.barn && !omni) { notes.push('반도어'); }
    // 디머
    I *= clamp(o.dim == null ? 100 : o.dim, 0, 100) / 100;
    // 색온도 + 필터
    var K = clamp(o.k || 5600, fx.kMin, fx.kMax), mired = 1e6 / K, tint = [1, 1, 1];
    (o.filters || []).forEach(function (id) {
      var f = DATA.filterMap[id]; if (!f) return;
      if (f.mired) mired += f.mired;
      if (f.tint) tint = [tint[0] * f.tint[0], tint[1] * f.tint[1], tint[2] * f.tint[2]];
      I *= f.t; est = true; notes.push(f.name);
    });
    var Keff = clamp(1e6 / mired, 1000, 25000);
    return {
      id: o.id, fx: fx, I: I, beam: beam, pen: pen, size: size, omni: omni, K: Keff, Kset: K, tint: tint,
      color: lightColor(Keff, camK || 5600, tint), est: est, accName: accName, notes: notes,
      pos: [o.x / 100, (o.z || 0) / 100, o.y / 100], dir: dirOf(o.pan || 0, o.tilt || 0)
    };
  }

  // 빔 각도 밖으로 갈수록 감소하는 정도 (0~1)
  function coneFactor(L, toTarget) {
    if (L.omni) return 1;
    var c = L.dir[0] * toTarget[0] + L.dir[1] * toTarget[1] + L.dir[2] * toTarget[2];
    var ang = Math.acos(clamp(c, -1, 1)) / D2R, half = L.beam / 2;
    if (ang <= half * (1 - L.pen * 0.7)) return 1;
    if (ang >= half * (1 + L.pen * 0.3)) return 0;
    var a0 = half * (1 - L.pen * 0.7), a1 = half * (1 + L.pen * 0.3);
    var s = (ang - a0) / (a1 - a0);
    return 1 - s * s * (3 - 2 * s);
  }
  function solidAngle(fullDeg) { var h = Math.min(fullDeg, 359) / 2 * D2R; return 2 * Math.PI * (1 - Math.cos(h)); }

  // 노출: 18% 그레이가 0.18(선형)이 되는 계수
  function shutterTime(cam) { return (cam.angle || 180) / 360 / (cam.fps || 24); }
  function expo(cam) {
    var N = cam.f || 2.8, t = shutterTime(cam), S = cam.iso || 800;
    return 0.18 * t * S / (12.5 * N * N) * Math.pow(2, -(cam.nd || 0));
  }
  // 18% 그레이 적정 노출에 필요한 조도(lux)
  function luxFor18(cam) { return Math.PI / expo(cam); }

  // 태양 위치 (NOAA 간이식). 결과: 고도, 방위(북=0, 시계방향)
  function julian(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    var A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }
  function sunPos(dateStr, minutes, lat, lon, tz) {
    var p = (dateStr || '2026-06-21').split('-').map(Number);
    var jd = julian(p[0], p[1], p[2]) + (minutes / 60 - tz) / 24;
    var n = jd - 2451545.0;
    var L = (280.46 + 0.9856474 * n) % 360, g = (357.528 + 0.9856003 * n) * D2R;
    var lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D2R;
    var eps = (23.439 - 0.0000004 * n) * D2R;
    var ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
    var dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    var gmst = (18.697374558 + 24.06570982441908 * n) % 24;
    var lst = gmst + lon / 15;
    var ha = (lst * 15 * D2R) - ra;
    var la = lat * D2R;
    var el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
    var az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha));
    az = (az / D2R + 360) % 360;
    return { el: el / D2R, az: az };
  }
  // 태양 고도 → 직사광 lux, 하늘빛 lux, 색온도, 상태 이름
  function sunLight(el) {
    var s = Math.sin(Math.max(el, 0) * D2R);
    var direct = el > 0 ? 128000 * Math.exp(-0.2 / Math.max(s, 0.03)) : 0;
    var sky, K, skyK, phase;
    if (el > 0) sky = 400 + 15000 * Math.sqrt(s); else sky = 400 * Math.pow(10, el / 2.2);
    if (el < -6) { phase = '밤'; K = 5600; skyK = 12000; sky = Math.max(sky, 0); }
    else if (el <= 0) { phase = '블루아워'; K = 5600; skyK = 11000; }
    else if (el < 6) { phase = '골든아워'; K = 2500 + el / 6 * 1000; skyK = 8000; }
    else if (el < 15) { phase = '오후 낮은 해'; K = 3500 + (el - 6) / 9 * 2100; skyK = 7500; }
    else { phase = '직사광'; K = 5600; skyK = 7500; }
    return { direct: direct, sky: sky, K: K, skyK: skyK, phase: phase };
  }
  // 그날 특정 고도가 되는 시각 찾기 (아침/저녁)
  function timeForElevation(dateStr, lat, lon, tz, target, evening) {
    var best = null, prev = null;
    for (var m = 0; m <= 1440; m += 2) {
      var e = sunPos(dateStr, m, lat, lon, tz).el;
      if (prev != null) {
        var rising = e > prev.e;
        if ((evening ? !rising : rising) && (prev.e - target) * (e - target) <= 0) { best = m; if (!evening) break; }
      }
      prev = { e: e, m: m };
    }
    return best;
  }

  return { clamp: clamp, lerp: lerp, D2R: D2R, kelvinLin: kelvinLin, kelvinHex: kelvinHex, lightColor: lightColor, lum: lum,
    fixtureById: fixtureById, dirOf: dirOf, light: light, coneFactor: coneFactor, solidAngle: solidAngle,
    expo: expo, luxFor18: luxFor18, shutterTime: shutterTime, sunPos: sunPos, sunLight: sunLight, timeForElevation: timeForElevation };
})();
