/* Lighting Studio — 장비·액세서리·필터·포즈 데이터
   모든 광량 수치는 시제품용 추정값입니다 (제조사 공식 조도표로 교체 예정).
   lux = 1m 거리 중심 조도. COB(보웬스) 계열은 표준 55° 리플렉터 기준. */
var DATA = (function () {
  // [id, 브랜드, 시리즈, 이름, 와트, K최소, K최대, RGB여부, 타입, lux@1m, 기본빔각, 크기(m)]
  // 타입: cob(보웬스 마운트) / focus(내장 줌) / panel / tube / mini / bulb(전방향)
  var F = [
    ['ls60d','Aputure','Light Storm','LS 60d',60,5600,5600,0,'focus',[30000,2400],[15,60],0.1],
    ['ls60x','Aputure','Light Storm','LS 60x',60,2700,6500,0,'focus',[25000,2000],[15,60],0.1],
    ['ls300d2','Aputure','Light Storm','LS 300d II',350,5600,5600,0,'cob',10500,55,0.06],
    ['ls300x','Aputure','Light Storm','LS 300x',350,2700,6500,0,'cob',8700,55,0.06],
    ['ls600d','Aputure','Light Storm','LS 600d',600,5600,5600,0,'cob',18000,55,0.08],
    ['ls600dpro','Aputure','Light Storm','LS 600d Pro',720,5600,5600,0,'cob',21000,55,0.08],
    ['ls600xpro','Aputure','Light Storm','LS 600x Pro',720,2700,6500,0,'cob',18000,55,0.08],
    ['ls600cpro2','Aputure','Light Storm','LS 600c Pro II',720,2300,10000,1,'cob',16000,55,0.08],
    ['ls1200dpro','Aputure','Light Storm','LS 1200d Pro',1440,5600,5600,0,'cob',40000,55,0.1],
    ['storm80c','Aputure','STORM','STORM 80c',80,1800,20000,1,'cob',2200,55,0.05],
    ['storm400x','Aputure','STORM','STORM 400x',400,2700,6500,0,'cob',12000,55,0.07],
    ['storm700x','Aputure','STORM','STORM 700x',700,2700,6500,0,'cob',22000,55,0.08],
    ['storm1000c','Aputure','STORM','STORM 1000c',1000,1800,20000,1,'cob',28000,55,0.1],
    ['storm1200x','Aputure','STORM','STORM 1200x',1200,2700,6500,0,'cob',38000,55,0.1],
    ['novap300c','Aputure','NOVA','NOVA P300c',300,2300,10000,1,'panel',1700,110,[0.55,0.28]],
    ['novap600c','Aputure','NOVA','NOVA P600c',600,2300,10000,1,'panel',3300,110,[0.69,0.37]],
    ['nova2_2x1','Aputure','NOVA II','NOVA II 2x1',1000,1800,20000,1,'panel',6000,100,[1.2,0.6]],
    ['nova2_1x1','Aputure','NOVA II','NOVA II 1x1',500,1800,20000,1,'panel',3400,100,[0.6,0.6]],
    ['nova9_2x1','Aputure','NOVA II','NOVA 9° 2x1',1000,1800,20000,1,'panel',250000,9,[1.2,0.6]],
    ['pb3','Aputure','INFINIBAR','INFINIBAR PB3',20,2000,10000,1,'tube',150,120,[0.3,0.04]],
    ['pb6','Aputure','INFINIBAR','INFINIBAR PB6',40,2000,10000,1,'tube',300,120,[0.6,0.04]],
    ['pb12','Aputure','INFINIBAR','INFINIBAR PB12',80,2000,10000,1,'tube',600,120,[1.2,0.04]],
    ['mc','Aputure','Mini','MC',5,3200,6500,1,'mini',10,120,[0.09,0.06]],
    ['mcpro','Aputure','Mini','MC Pro',8,2000,10000,1,'mini',120,120,[0.1,0.07]],
    ['b7c','Aputure','Mini','B7c (전구)',7,2000,10000,1,'bulb',35,360,0.07],
    ['a_cob60d','amaran','COB','amaran COB 60d S',65,5600,5600,0,'cob',2000,55,0.04],
    ['a_cob60x','amaran','COB','amaran COB 60x S',65,2700,6500,0,'cob',1700,55,0.04],
    ['a_100d','amaran','COB','amaran 100d S',130,5600,5600,0,'cob',3600,55,0.05],
    ['a_100x','amaran','COB','amaran 100x S',130,2700,6500,0,'cob',2900,55,0.05],
    ['a_150c','amaran','COB','amaran 150c',150,2500,7500,1,'cob',3200,55,0.05],
    ['a_200d','amaran','COB','amaran 200d S',200,5600,5600,0,'cob',6000,55,0.05],
    ['a_200x','amaran','COB','amaran 200x S',200,2700,6500,0,'cob',5000,55,0.05],
    ['a_300c','amaran','COB','amaran 300c',300,2500,7500,1,'cob',6800,55,0.06],
    ['a_f21c','amaran','F 매트','amaran F21c',100,2500,7500,1,'panel',900,120,[0.6,0.3]],
    ['a_f22c','amaran','F 매트','amaran F22c',200,2500,7500,1,'panel',1600,120,[0.6,0.6]],
    ['a_f21x','amaran','F 매트','amaran F21x',100,2500,7500,0,'panel',1000,120,[0.6,0.3]],
    ['a_f22x','amaran','F 매트','amaran F22x',200,2500,7500,0,'panel',1800,120,[0.6,0.6]],
    ['a_pt2c','amaran','튜브','amaran PT2c',20,2500,7500,1,'tube',120,120,[0.6,0.04]],
    ['a_pt4c','amaran','튜브','amaran PT4c',40,2500,7500,1,'tube',240,120,[1.2,0.04]],
    ['a_t2c','amaran','튜브','amaran T2c',25,2500,7500,1,'tube',150,120,[0.6,0.04]],
    ['a_t4c','amaran','튜브','amaran T4c',50,2500,7500,1,'tube',300,120,[1.2,0.04]]
  ];
  var fixtures = F.map(function (r) {
    return { id: r[0], brand: r[1], series: r[2], name: r[3], watt: r[4], kMin: r[5], kMax: r[6],
      rgb: !!r[7], type: r[8], lux: r[9], beam: r[10], size: r[11] };
  });

  // 액세서리 — COB(보웬스)용. mul = 표준 리플렉터 대비 중심 광량 배수 (추정)
  var acc = [
    { id: 'none', name: '없음 (베어)', beam: 110, mul: 0.35, pen: 0.8, size: 0.06 },
    { id: 'refl', name: '리플렉터 (55°)', beam: 55, mul: 1, pen: 0.5, size: 0.2 },
    { id: 'hyper', name: '하이퍼 리플렉터 (15°)', beam: 18, mul: 4.2, pen: 0.3, size: 0.3 },
    { id: 'fresnel', name: '프레넬 렌즈 (스팟~플러드)', fresnel: true, spot: [15, 5.5], flood: [45, 1.3], pen: 0.25, size: 0.25 },
    { id: 'dome60', name: '소프트박스 60cm (Light Dome Mini)', soft: true, beam: 100, mul: 0.28, pen: 1, size: 0.6, shape: 'octa' },
    { id: 'dome90', name: '소프트박스 90cm (Light Dome)', soft: true, beam: 100, mul: 0.25, pen: 1, size: 0.9, shape: 'octa' },
    { id: 'dome150', name: '소프트박스 150cm (Light Dome 150)', soft: true, beam: 110, mul: 0.2, pen: 1, size: 1.5, shape: 'octa' },
    { id: 'box6090', name: '사각 소프트박스 60×90', soft: true, beam: 100, mul: 0.24, pen: 1, size: [0.6, 0.9], shape: 'rect' },
    { id: 'strip', name: '스트립 소프트박스 30×120', soft: true, beam: 100, mul: 0.15, pen: 1, size: [0.3, 1.2], shape: 'rect' },
    { id: 'lantern', name: '랜턴 90cm', lantern: true, beam: 340, mul: 0.08, pen: 1, size: 0.9 }
  ];
  var accMap = {}; acc.forEach(function (a) { accMap[a.id] = a; });

  // 필터: mired 변화, 투과율, 틴트
  var filters = [
    { id: 'cto18', name: '1/8 CTO', mired: 20, t: 0.9 },
    { id: 'cto14', name: '1/4 CTO', mired: 42, t: 0.81 },
    { id: 'cto12', name: '1/2 CTO', mired: 81, t: 0.73 },
    { id: 'cto1', name: '풀 CTO', mired: 159, t: 0.58 },
    { id: 'ctb18', name: '1/8 CTB', mired: -12, t: 0.83 },
    { id: 'ctb14', name: '1/4 CTB', mired: -30, t: 0.7 },
    { id: 'ctb12', name: '1/2 CTB', mired: -68, t: 0.52 },
    { id: 'ctb1', name: '풀 CTB', mired: -131, t: 0.36 },
    { id: 'pg14', name: '1/4 플러스그린', tint: [0.95, 1, 0.95], t: 0.9 },
    { id: 'pg12', name: '1/2 플러스그린', tint: [0.9, 1, 0.9], t: 0.84 },
    { id: 'pg1', name: '풀 플러스그린', tint: [0.8, 1, 0.8], t: 0.76 },
    { id: 'mg14', name: '1/4 마이너스그린', tint: [1, 0.95, 1], t: 0.88 },
    { id: 'mg12', name: '1/2 마이너스그린', tint: [1, 0.9, 1], t: 0.8 },
    { id: 'mg1', name: '풀 마이너스그린', tint: [1, 0.8, 1], t: 0.7 },
    { id: 'nd3', name: 'ND 0.3 (1스톱)', t: 0.5 },
    { id: 'nd6', name: 'ND 0.6 (2스톱)', t: 0.25 },
    { id: 'nd9', name: 'ND 0.9 (3스톱)', t: 0.125 }
  ];
  var filterMap = {}; filters.forEach(function (f) { filterMap[f.id] = f; });

  // 디퓨저 / 실크: t = 투과율, spread = 확산 반각(도), keep = 원래 방향성 유지 정도
  var diffKinds = [
    { id: 'opal', name: '오팔 (Opal)', t: 0.7, spread: 50 },
    { id: 'half216', name: '1/2 화이트 디퓨전 (251)', t: 0.55, spread: 60 },
    { id: 'full216', name: '풀 화이트 디퓨전 (216)', t: 0.35, spread: 75 },
    { id: 'grid14', name: '1/4 그리드 클로스', t: 0.6, spread: 60 },
    { id: 'grid12', name: '1/2 그리드 클로스', t: 0.45, spread: 70 },
    { id: 'grid1', name: '풀 그리드 클로스', t: 0.28, spread: 80 }
  ];
  var silkKinds = [
    { id: 'china', name: '차이나 실크', t: 0.75, spread: 40 },
    { id: 'silk14', name: '1/4 실크', t: 0.7, spread: 45 },
    { id: 'silk12', name: '1/2 실크', t: 0.55, spread: 50 },
    { id: 'silk1', name: '풀 실크', t: 0.4, spread: 60 }
  ];

  var reflMats = [
    { id: 'white', name: '흰색 (스티로폼)', rho: 0.8, spec: false, tint: [1, 1, 1] },
    { id: 'silver', name: '실버', rho: 0.85, spec: true, tint: [1, 1, 1] },
    { id: 'gold', name: '골드', rho: 0.7, spec: true, tint: [1, 0.8, 0.5] },
    { id: 'neg', name: '검정 (네거티브)', rho: 0.03, spec: false, tint: [1, 1, 1] }
  ];

  var surfMats = [
    { id: 'white', name: '흰 페인트', rho: 0.8, lin: [0.75, 0.75, 0.73] },
    { id: 'gray', name: '회색 페인트', rho: 0.4, lin: [0.38, 0.38, 0.38] },
    { id: 'concrete', name: '콘크리트', rho: 0.3, lin: [0.3, 0.29, 0.27] },
    { id: 'wood', name: '나무', rho: 0.25, lin: [0.32, 0.2, 0.11] },
    { id: 'dark', name: '어두운 색', rho: 0.08, lin: [0.08, 0.08, 0.08] }
  ];

  var props = {
    table: { name: '테이블', w: 120, d: 70, h: 74, col: [0.22, 0.13, 0.07] },
    chair: { name: '의자', w: 45, d: 45, h: 90, col: [0.22, 0.13, 0.07] },
    sofa: { name: '소파', w: 200, d: 90, h: 85, col: [0.12, 0.12, 0.14] },
    bed: { name: '침대', w: 160, d: 210, h: 50, col: [0.6, 0.6, 0.58] },
    box: { name: '박스', w: 50, d: 50, h: 50, col: [0.35, 0.25, 0.15] },
    pillar: { name: '기둥', w: 40, d: 40, h: 0, col: [0.55, 0.55, 0.53] }
  };

  var actorModels = {
    mannequin: { name: '마네킹 (사실적 체형)', h: 175, sh: 0.25, hip: 0.1, head: 1, glb: ['/_blob/d0c72dbf9ba0d25f2223781976e4f59d', 'models/man.glb'], solid: true },
    man: { name: '남자 (사실적 모델)', h: 176, sh: 0.26, hip: 0.1, head: 1, glb: ['/_blob/d0c72dbf9ba0d25f2223781976e4f59d', 'models/man.glb'] },
    woman: { name: '여자 (사실적 모델)', h: 164, sh: 0.23, hip: 0.115, head: 1, glb: ['/_blob/8d37fdd0f1a0430b7f27fae44d157efa', 'models/woman.glb'] }
  };
  var hairCols = {
    orig: { name: '원본 (갈색)', tint: [1, 1, 1] },
    black: { name: '검정', tint: [0.3, 0.28, 0.27] },
    darkbrown: { name: '진한 갈색', tint: [0.6, 0.5, 0.42] },
    blonde: { name: '금발', tint: [2.6, 2.1, 1.3] },
    gray: { name: '회색', tint: [2.2, 2.2, 2.25] }
  };
  var skins = {
    light: { name: '밝은 피부', lin: [0.45, 0.3, 0.22] },
    mid: { name: '중간 피부', lin: [0.32, 0.19, 0.12] },
    dark: { name: '어두운 피부', lin: [0.13, 0.075, 0.05] }
  };

  // 포즈: 관절 회전(라디안) [x,y,z]. +x = 앞으로 스윙
  var poses = {
    stand: { name: '서 있기', pelvisY: 0.53, j: { lSh: [0.05, 0, -0.1], rSh: [0.05, 0, 0.1], lEl: [0.15, 0, 0], rEl: [0.15, 0, 0] } },
    sit: { name: '앉아 있기', pelvisY: 0.285, j: { lHip: [1.5, 0, -0.05], rHip: [1.5, 0, 0.05], lKn: [-1.5, 0, 0], rKn: [-1.5, 0, 0], lSh: [0.45, 0, -0.1], rSh: [0.45, 0, 0.1], lEl: [0.9, 0, 0], rEl: [0.9, 0, 0] } },
    lie: { name: '누워 있기', pelvisY: 0.07, pelvis: [Math.PI / 2, 0, 0], j: { lSh: [0, 0, -0.15], rSh: [0, 0, 0.15] } },
    point: { name: '양손 들고 하늘 가리키기', pelvisY: 0.53, j: { lSh: [2.95, 0, -0.25], rSh: [2.95, 0, 0.25], head: [0.4, 0, 0] } },
    run: { name: '달리기', pelvisY: 0.5, j: { spine: [-0.18, 0, 0], lSh: [-0.7, 0, -0.1], lEl: [1.4, 0, 0], rSh: [0.8, 0, 0.1], rEl: [1.4, 0, 0], lHip: [0.9, 0, 0], lKn: [-0.6, 0, 0], rHip: [-0.5, 0, 0], rKn: [-1.6, 0, 0] } },
    punch: { name: '주먹 휘두르기', pelvisY: 0.51, j: { spine: [-0.05, -0.35, 0], rSh: [1.55, 0, -0.1], rEl: [0.05, 0, 0], lSh: [0.9, 0, -0.2], lEl: [2.1, 0, 0], lHip: [0.35, 0, -0.05], lKn: [-0.25, 0, 0], rHip: [-0.35, 0, 0.05], rKn: [-0.1, 0, 0] } },
    // 추가 포즈 (팔다리 방향으로 계산, pelvisY = 바닥·의자 접지)
    walk: {name: '걷기', pelvisY: 0.51, j: {lSh: [-0.35, 0, -0.08], lEl: [0.3, 0, 0], lHip: [0.38, 0, -0.03], lKn: [-0.12, 0, 0], rSh: [0.35, 0, 0.08], rEl: [0.45, 0, 0], rHip: [-0.3, 0, 0.03], rKn: [-0.45, 0, 0]}},
    armsCross: {name: '팔짱 끼고 서기', pelvisY: 0.53, j: {lSh: [0.02, -1.22, -0.33], lEl: [1.87, 0, 0], rSh: [0.16, 1.1, 0.24], rEl: [1.9, 0, 0]}},
    handsHips: {name: '허리에 손 얹기', pelvisY: 0.53, j: {lSh: [-1.15, -0.85, -1.12], lEl: [1.63, 0, 0], rSh: [-1.15, 0.85, 1.12], rEl: [1.63, 0, 0]}},
    pockets: {name: '주머니에 손 넣기', pelvisY: 0.53, j: {lSh: [-0.27, -0.8, -0.21], lEl: [0.53, 0, 0], rSh: [-0.27, 0.8, 0.21], rEl: [0.53, 0, 0]}},
    phone: {name: '휴대폰 보기', pelvisY: 0.53, j: {head: [-0.5, 0, 0], lSh: [0.08, -0.33, -0.13], lEl: [2.1, 0, 0], rSh: [0.08, 0.33, 0.13], rEl: [2.1, 0, 0]}},
    wave: {name: '손 흔들기', pelvisY: 0.53, j: {lSh: [0.05, 0, -0.1], lEl: [0.15, 0, 0], rSh: [1.36, 0.31, 1.49], rEl: [1.11, 0, 0]}},
    think: {name: '생각하는 자세 (턱 짚기)', pelvisY: 0.53, j: {head: [-0.15, 0, 0], lSh: [0.15, -1.11, -0.11], lEl: [1.69, 0, 0], rSh: [0.33, 0.24, 0.05], rEl: [2.46, 0, 0]}},
    bow: {name: '고개 숙여 인사', pelvisY: 0.53, j: {spine: [-0.7, 0, 0], head: [-0.1, 0, 0], lSh: [0.78, 0, 0], rSh: [0.78, 0, 0]}},
    leanWall: {name: '벽에 기대 서기', pelvisY: 0.53, j: {spine: [0.1, 0, 0], lSh: [-0.15, 0, -0.12], lEl: [0.25, 0, 0], rSh: [-0.15, 0, 0.12], rEl: [0.25, 0, 0], rHip: [0.43, -0.05, 0.07], rKn: [-0.97, 0, 0]}},
    sitLean: {name: '앉아서 앞으로 기울이기', pelvisY: 0.28, j: {spine: [-0.6, 0, 0], head: [0.4, 0, 0], lSh: [0.89, -0.41, 0.11], lEl: [1.62, 0, 0], lHip: [1.57, 0.01, -0.12], lKn: [-1.52, 0, 0], rSh: [0.89, 0.41, -0.11], rEl: [1.62, 0, 0], rHip: [1.57, -0.01, 0.12], rKn: [-1.52, 0, 0]}},
    sitChin: {name: '앉아서 턱 괴기', pelvisY: 0.28, j: {spine: [-0.45, 0, 0], head: [0.25, 0, 0.12], lSh: [0.88, -0.48, 0.1], lEl: [1.01, 0, 0], lHip: [1.57, 0.01, -0.12], lKn: [-1.52, 0, 0], rSh: [0.98, 0.27, -0.09], rEl: [2.46, 0, 0], rHip: [1.57, -0.01, 0.12], rKn: [-1.52, 0, 0]}},
    sitCross: {name: '다리 꼬고 앉기', pelvisY: 0.28, j: {spine: [0.08, 0, 0], lSh: [0.26, -0.29, 0], lEl: [0.96, 0, 0], lHip: [1.57, 0, -0.1], lKn: [-1.52, 0, 0], rSh: [0.26, 0.44, 0], rEl: [0.99, 0, 0], rHip: [1.76, -0.3, -0.34], rKn: [-1.61, 0, 0]}},
    sitBack: {name: '의자에 기대어 앉기', pelvisY: 0.27, j: {spine: [0.32, 0, 0], head: [-0.25, 0, 0], lSh: [-0.21, -0.18, -0.2], lEl: [1.21, 0, 0], lHip: [1.3, 0.11, -0.14], lKn: [-0.67, 0, 0], rSh: [-0.21, 0.18, 0.2], rEl: [1.21, 0, 0], rHip: [1.3, -0.11, 0.14], rKn: [-0.67, 0, 0]}},
    sitDesk: {name: '앉아서 책상에 손 올리기', pelvisY: 0.28, j: {spine: [-0.15, 0, 0], head: [-0.15, 0, 0], lSh: [0.55, -0.23, 0.1], lEl: [1.23, 0, 0], lHip: [1.57, 0.01, -0.12], lKn: [-1.52, 0, 0], rSh: [0.55, 0.23, -0.1], rEl: [1.23, 0, 0], rHip: [1.57, -0.01, 0.12], rKn: [-1.52, 0, 0]}},
    floorCross: {name: '바닥에 양반다리', pelvisY: 0.1, j: {spine: [-0.1, 0, 0], lSh: [0.47, -0.39, -0.15], lEl: [0.59, 0, 0], lHip: [2.9, 0.76, -1.52], lKn: [-2.32, 0, 0], rSh: [0.47, 0.39, 0.15], rEl: [0.59, 0, 0], rHip: [3.03, -0.82, 1.54], rKn: [-2.37, 0, 0]}},
    floorKnees: {name: '바닥에 무릎 세우고 앉기', pelvisY: 0.12, j: {spine: [-0.3, 0, 0], head: [0.2, 0, 0], lSh: [1.56, -1.34, 0.23], lEl: [1.26, 0, 0], lHip: [2.35, -0.05, -0.08], lKn: [-2.11, 0, 0], rSh: [1.69, 1.43, -0.36], rEl: [1.21, 0, 0], rHip: [2.35, 0.05, 0.08], rKn: [-2.11, 0, 0]}},
    floorSide: {name: '바닥에 다리 옆으로 모아 앉기', pelvisY: 0.1, j: {spine: [0, 0, 0.12], lSh: [0.04, -0.02, -0.46], lHip: [0.22, 1.31, 1.26], lKn: [-1.66, 0, 0], rSh: [0.41, 0.36, -0.07], rEl: [0.86, 0, 0], rHip: [0.08, 0.89, 1.4], rKn: [-1.57, 0, 0]}},
    floorLegsOut: {name: '다리 뻗고 뒤로 손 짚기', pelvisY: 0.09, j: {spine: [0.35, 0, 0], head: [-0.2, 0, 0], lSh: [-0.63, 0.06, -0.19], lHip: [1.57, 0, -0.08], rSh: [-0.63, -0.06, 0.19], rHip: [1.57, 0, 0.08]}},
    kneelSit: {name: '무릎 꿇고 앉기', pelvisY: 0.1, j: {lSh: [0.24, -0.17, 0], lEl: [1, 0, 0], lHip: [1.42, -0.41, -0.09], lKn: [-2.95, 0, 0], rSh: [0.24, 0.17, 0], rEl: [1, 0, 0], rHip: [1.42, 0.41, 0.09], rKn: [-2.95, 0, 0]}},
    kneelUp: {name: '무릎 꿇고 서기', pelvisY: 0.31, j: {lSh: [0.05, 0, -0.1], lEl: [0.15, 0, 0], lHip: [0.05, 0, -0.05], lKn: [-1.57, 0, 0], rSh: [0.05, 0, 0.1], rEl: [0.15, 0, 0], rHip: [0.05, 0, 0.05], rKn: [-1.57, 0, 0]}},
    oneKnee: {name: '한쪽 무릎 꿇기', pelvisY: 0.31, j: {lSh: [0.32, -0.13, -0.09], lEl: [1.3, 0, 0], lHip: [1.62, 0, -0.1], lKn: [-1.62, 0, 0], rSh: [0.05, 0, 0.1], rEl: [0.15, 0, 0], rHip: [-0.12, -0.02, 0.08], rKn: [-1.37, 0, 0]}},
    squat: {name: '쪼그려 앉기', pelvisY: 0.15, j: {spine: [-0.5, 0, 0], head: [0.4, 0, 0], lSh: [1.05, -0.33, 0.05], lEl: [0.95, 0, 0], lHip: [2.07, -0.36, -0.3], lKn: [-2.4, 0, 0], rSh: [1.05, 0.33, -0.05], rEl: [0.95, 0, 0], rHip: [2.07, 0.36, 0.3], rKn: [-2.4, 0, 0]}},
    lieSide: {name: '옆으로 누워 있기', pelvisY: 0.14, pelvis: [0, 0, 1.57], j: {lSh: [1.86, -0.03, -0.05], lEl: [0.99, 0, 0], lHip: [0.5, 0, 0], lKn: [-0.7, 0, 0], rSh: [0.1, 0.48, 0.11], rEl: [0.71, 0, 0], rHip: [0.7, 0, 0], rKn: [-0.9, 0, 0]}},
    lieStomach: {name: '엎드려 상체 들기', pelvisY: 0.09, pelvis: [-1.57, 0, 0], j: {spine: [0.45, 0, 0], head: [0.35, 0, 0], lSh: [1.44, -0.14, -0.11], lEl: [1.25, 0, 0], lHip: [0, 0, -0.08], rSh: [1.44, 0.14, 0.11], rEl: [1.25, 0, 0], rHip: [0, 0, 0.08], rKn: [-1.3, 0, 0]}}
  };

  var bodies = [
    { id: 'fx30', name: 'Sony FX30', sw: 23.3, crop: 1.5, isos: [100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12800], base: [800, 2500] }
  ];
  var lenses = [
    { id: 'tam1770', name: 'Tamron 17-70mm F2.8 Di III-A VC RXD', min: 17, max: 70, fmax: 2.8, cover: 'apsc' }
  ];
  var stops = [1.4, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22];
  var cities = [
    { id: 'seoul', name: '서울', lat: 37.57, lon: 126.98, tz: 9 },
    { id: 'busan', name: '부산', lat: 35.18, lon: 129.08, tz: 9 },
    { id: 'daegu', name: '대구', lat: 35.87, lon: 128.6, tz: 9 },
    { id: 'gwangju', name: '광주', lat: 35.16, lon: 126.85, tz: 9 },
    { id: 'gangneung', name: '강릉', lat: 37.75, lon: 128.9, tz: 9 },
    { id: 'jeju', name: '제주', lat: 33.5, lon: 126.53, tz: 9 },
    { id: 'tokyo', name: '도쿄', lat: 35.68, lon: 139.69, tz: 9 },
    { id: 'la', name: 'LA', lat: 34.05, lon: -118.24, tz: -8 },
    { id: 'nyc', name: '뉴욕', lat: 40.71, lon: -74.0, tz: -5 },
    { id: 'paris', name: '파리', lat: 48.86, lon: 2.35, tz: 1 }
  ];

  return { fixtures: fixtures, acc: acc, accMap: accMap, filters: filters, filterMap: filterMap,
    diffKinds: diffKinds, silkKinds: silkKinds, reflMats: reflMats, surfMats: surfMats, props: props,
    actorModels: actorModels, skins: skins, hairCols: hairCols, poses: poses, bodies: bodies, lenses: lenses, stops: stops, cities: cities };
})();
