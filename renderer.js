/* ==========================================================================
   4. محرك الرسم البكسل بملء الشاشة (مبني على الأمتار لثبات القياس عند التدوير)
   ========================================================================== */
var $ = function (id) { return document.getElementById(id); };
var cv = $('cv');
var ctx = cv.getContext('2d', { alpha: false }) || cv.getContext('2d');

var V_HEIGHT = 420;
var V_WIDTH = 740;
var SCALE = 2;
var SURF_Y = 185;
var BASE_Y = SURF_Y - 28;
var PX_PER_M = 0.55;
var MAX_PARTICLES = 360;
var MAX_SHOCKWAVES = 45;

function rng(seed) {
  return function () {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
var R = rng(2026);
var MAX_WORLD_Y = 26000;

var SOIL_PEBBLES = [];
for (var initIdx = 0; initIdx < 4800; initIdx++) {
  SOIL_PEBBLES.push({
    rx: R(),
    dy: 8 + Math.floor(R() * MAX_WORLD_Y),
    light: R() < 0.45
  });
}
SOIL_PEBBLES.sort(function (a, b) { return a.dy - b.dy; });

var UNDERGROUND_ITEMS = [];
for (initIdx = 0; initIdx < 700; initIdx++) {
  var udy = 45 + initIdx * 36 + Math.floor(R() * 20);
  var rx = 0.05 + R() * 0.90;
  if (rx > 0.34 && rx < 0.46) rx += rx < 0.40 ? -0.14 : 0.14;
  var depthM = udy / PX_PER_M;
  var roll = R();
  var kind = 'rock';
  if (depthM < 350) kind = roll < 0.45 ? 'worm' : (roll < 0.75 ? 'rock' : 'root');
  else if (depthM < 1100) kind = roll < 0.35 ? 'bone' : (roll < 0.7 ? 'rock' : 'root');
  else kind = roll < 0.55 ? 'gem' : (roll < 0.85 ? 'fossil' : 'rock');
  UNDERGROUND_ITEMS.push({ rx: rx, dy: udy, kind: kind, gemIdx: Math.floor(R() * 3) });
}
UNDERGROUND_ITEMS.sort(function (a, b) { return a.dy - b.dy; });

/* بحث ثنائي سريع لرسم العناصر الظاهرة داخل الكاميرا فقط */
function lowerBoundDy(arr, targetDy) {
  var lo = 0, hi = arr.length;
  while (lo < hi) {
    var mid = (lo + hi) >>> 1;
    if (arr[mid].dy < targetDy) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function lowerBoundM(arr, targetM) {
  var lo = 0, hi = arr.length;
  while (lo < hi) {
    var mid = (lo + hi) >>> 1;
    if (arr[mid].m < targetM) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

var SOIL_BANDS = [
  [0,    400,    '#7c5e42'],
  [400,  1000,   '#6b4e38'],
  [1000, 1900,   '#594a54'],
  [1900, 3200,   '#3f3a52'],
  [3200, 999999, '#572826']
];
var GEM_COLORS = ['#58d6f0', '#ff6fb1', '#7be07b'];

var RABBIT_SPR = [
  '....kk....kk....',
  '...kpk....kpk...',
  '...kpk....kpk...',
  '...kpk....kpk...',
  '...kwk....kwk...',
  '...kwkkkkkkwk...',
  '..kwwwwwwwwwwk..',
  '..kwwewwwwewwk..',
  '..kwwwwppwwwwk..',
  '..kwwwwwwwwwwk..',
  '...kwwwwwwwwk...',
  '...kwwwwwwwwk...',
  '..kwwwwwwwwwwk..',
  '..kwgwwwwwwgwk..',
  '...kkwwkkwwkk...',
  '....kkk..kkk....'
];
var RABBIT_PAL = {
  k: '#1e1410',
  w: '#fdf8f2',
  p: '#f49fb3',
  g: '#dfd6de',
  e: '#1e1410'
};

var RABBIT_COLORS = [
  { id: 'white',    name: 'أبيض',    w: '#fdf8f2', g: '#dfd6de', p: '#f49fb3', e: '#1e1410' },
  { id: 'orange',   name: 'برتقالي', w: '#f47b20', g: '#c85a0b', p: '#ffd1a9', e: '#1e1410' },
  { id: 'blue',     name: 'أزرق',    w: '#4cc9f0', g: '#2b8cbe', p: '#bde0fe', e: '#1e1410' },
  { id: 'pink',     name: 'وردي',    w: '#ff70a6', g: '#d6457a', p: '#ffc2d1', e: '#1e1410' },
  { id: 'purple',   name: 'بنفسجي',  w: '#9b72cf', g: '#6a4c93', p: '#e0c3fc', e: '#1e1410' },
  { id: 'green',    name: 'أخضر',    w: '#52b788', g: '#2d6a4f', p: '#b7e4c7', e: '#1e1410' },
  { id: 'gold',     name: 'ذهبي',    w: '#ffd166', g: '#d4a017', p: '#fff3b0', e: '#1e1410' },
  { id: 'charcoal', name: 'فحمي',    w: '#4a4e69', g: '#22223b', p: '#f28482', e: '#ffffff' }
];

function getRabbitPaletteById(colorId) {
  for (var i = 0; i < RABBIT_COLORS.length; i++) {
    if (RABBIT_COLORS[i].id === colorId) {
      var c = RABBIT_COLORS[i];
      return { k: '#1e1410', w: c.w, p: c.p, g: c.g, e: c.e };
    }
  }
  return RABBIT_PAL;
}

function getRabbitColorInfo(colorId) {
  for (var i = 0; i < RABBIT_COLORS.length; i++) {
    if (RABBIT_COLORS[i].id === colorId) return RABBIT_COLORS[i];
  }
  return RABBIT_COLORS[0];
}

function createMiniRabbitCanvas(colorId, scale) {
  var s = scale || 2;
  var pal = getRabbitPaletteById(colorId);
  var c = document.createElement('canvas');
  c.className = 'mini-rabbit-cv';
  c.width = 16 * s;
  c.height = 16 * s;
  var cctx = c.getContext('2d');
  cctx.imageSmoothingEnabled = false;
  for (var r = 0; r < RABBIT_SPR.length; r++) {
    var row = RABBIT_SPR[r];
    for (var col = 0; col < row.length; col++) {
      var ch = row[col];
      if (ch !== '.') {
        cctx.fillStyle = pal[ch];
        cctx.fillRect(col * s, r * s, s, s);
      }
    }
  }
  return c;
}

var ROCKET_SPR = [
  '........kkkk........',
  '.......krrrrk.......',
  '......krrrrrrk......',
  '......kggggggk......',
  '.....kggggggggk.....',
  '.....kgwwwwwwgk.....',
  '.....kgwbbbbwgk.....',
  '....kggwbbbbwggk....',
  '....kggggggggggk....',
  '...krrggggggggrrk...',
  '..krrrggggggggrrrk..',
  '.krrrrggggggggrrrrk.',
  '.krrrrggggggggrrrrk.',
  '.krrrrkggggggkrrrrk.',
  '.kkkk..kkkkkk..kkkk.',
  '.......kddddk.......',
  '........kkkk........'
];
var ROCKET_PAL = {
  k: '#1e1410',
  r: '#e63946',
  g: '#f2c200',
  w: '#ffffff',
  b: '#4cc9f0',
  d: '#555555'
};

var S = {
  screen: 'menu',
  mode: 'rand',
  deck: [],
  cat: null,
  round: 0,
  totalMeters: 0,
  lives: 3,
  phase: 'idle',
  qEnd: 0,
  qLen: 20,
  pausedAt: 0,
  used: new Set(),
  history: [],
  timers: [],

  /* تخزين المواقع بالأمتار لضمان الثبات الكامل عند تغيير حجم الشاشة أو تدوير الهاتف */
  rabbitMeters: 0,
  rabbitOffsetX: 0,
  digStartMeters: 0,
  digTargetMeters: 0,
  digStartTime: 0,
  digDuration: 1.0,
  digging: false,
  activeTier: TIERS[0],
  tunnelPoints: [],
  camY: 0,
  shakePower: 0,
  soundTickAcc: 0
};

function metersToY(m) {
  if (m <= 0) return SURF_Y - 16;
  var blend = Math.min(1, m / 35);
  return (SURF_Y - 16 * (1 - blend)) + m * PX_PER_M;
}

function resizeCanvas() {
  var rectEl = cv.getBoundingClientRect();
  var w = Math.max(320, Math.round(rectEl.width || window.innerWidth || document.documentElement.clientWidth || 740));
  var h = Math.max(320, Math.round(rectEl.height || window.innerHeight || document.documentElement.clientHeight || 420));

  /* الحفاظ على عرض افتراضي مناسب على الشاشات الطولية الضيقة لمنع تداخل الأرانب والأسماء */
  SCALE = Math.max(1.25, Math.min(h / 420, w / 280));
  V_HEIGHT = Math.round(h / SCALE);
  V_WIDTH = Math.round(w / SCALE);
  SURF_Y = Math.round(V_HEIGHT * 0.44);
  BASE_Y = SURF_Y;
  S.camY = Math.max(0, metersToY(S.rabbitMeters) - Math.round(V_HEIGHT * 0.32));
  cv.width = V_WIDTH;
  cv.height = V_HEIGHT;
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resizeCanvas);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resizeCanvas).observe(cv);
}
resizeCanvas();

var particles = [];
var shockwaves = [];
var clouds = [
  { rx: 0.14, y: 26, w: 46 },
  { rx: 0.48, y: 18, w: 34 },
  { rx: 0.84, y: 22, w: 48 }
];
var snowflakes = [];
for (initIdx = 0; initIdx < 42; initIdx++) {
  snowflakes.push({
    rx: R(),
    y: R() * SURF_Y,
    spd: 6 + R() * 10,
    phase: R() * 10
  });
}

function later(fn, ms) { S.timers.push(setTimeout(fn, ms)); }
function clearTimers() { S.timers.forEach(clearTimeout); S.timers = []; }

function rect(x, y, w, h, color) {
  var rw = Math.round(w);
  var rh = Math.round(h);
  if (rw <= 0 || rh <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), rw, rh);
}

function drawPixelSprite(spr, pal, cx, cy, pxSize) {
  var h = spr.length;
  var w = spr[0].length;
  var sx = Math.round(cx - (w * pxSize) / 2);
  var sy = Math.round(cy - (h * pxSize) / 2);
  for (var r = 0; r < h; r++) {
    var row = spr[r];
    for (var c = 0; c < w; c++) {
      var ch = row[c];
      if (ch !== '.') {
        rect(sx + c * pxSize, sy + r * pxSize, pxSize, pxSize, pal[ch]);
      }
    }
  }
}

function drawPineTree(x, baseY) {
  rect(x - 2, baseY - 6, 4, 6, '#5c3a21');
  var tiers = [22, 17, 12, 7];
  for (var t = 0; t < tiers.length; t++) {
    var w = tiers[t];
    var y = baseY - 6 - (t + 1) * 5;
    rect(x - w / 2 - 1, y - 1, w + 2, 6, '#1e1410');
    rect(x - w / 2, y, w, 4, '#246b43');
    rect(x - w / 2, y, w, 1, '#ffffff');
  }
}

function drawRoundSnowTree(x, baseY) {
  rect(x - 2, baseY - 8, 4, 8, '#5c3a21');
  rect(x - 1, baseY - 8, 1, 8, '#1e1410');
  rect(x - 8, baseY - 25, 16, 17, '#1e1410');
  rect(x - 10, baseY - 22, 20, 11, '#1e1410');
  rect(x - 7, baseY - 24, 14, 15, '#ffffff');
  rect(x - 9, baseY - 21, 18, 9, '#ffffff');
  rect(x - 8, baseY - 12, 16, 3, '#cde0f0');
  rect(x - 6, baseY - 10, 12, 2, '#b4cde3');
}

function drawBuriedCarrot(x, surfY) {
  rect(x - 2, surfY - 4, 1, 4, '#1e1410');
  rect(x, surfY - 5, 1, 5, '#2e8b57');
  rect(x + 2, surfY - 4, 1, 4, '#2e8b57');
  rect(x - 3, surfY + 1, 7, 3, '#1e1410');
  rect(x - 2, surfY + 4, 5, 4, '#1e1410');
  rect(x - 1, surfY + 8, 3, 4, '#1e1410');
  rect(x, surfY + 12, 1, 2, '#1e1410');

  rect(x - 2, surfY + 1, 5, 3, '#f47b20');
  rect(x - 1, surfY + 4, 3, 4, '#f47b20');
  rect(x, surfY + 8, 1, 3, '#e05a00');
}

function drawUndergroundItem(item) {
  var x = Math.round(item.rx * V_WIDTH);
  var y = Math.round(SURF_Y + item.dy);
  switch (item.kind) {
    case 'rock':
      rect(x, y, 6, 4, '#1e1410');
      rect(x + 1, y + 1, 4, 2, '#9e9aa6');
      rect(x + 1, y + 1, 2, 1, '#cfcdd6');
      break;
    case 'worm':
      rect(x, y + 2, 2, 2, '#e58fa6');
      rect(x + 2, y + 1, 2, 2, '#e58fa6');
      rect(x + 4, y + 2, 2, 2, '#e58fa6');
      rect(x + 6, y + 1, 2, 2, '#c96a86');
      break;
    case 'root':
      rect(x, y, 2, 7, '#9c7349');
      rect(x + 2, y + 5, 4, 2, '#9c7349');
      break;
    case 'bone':
      rect(x, y, 2, 3, '#f4ece0');
      rect(x + 2, y + 1, 6, 1, '#f4ece0');
      rect(x + 8, y, 2, 3, '#f4ece0');
      break;
    case 'gem':
      var gc = GEM_COLORS[item.gemIdx];
      rect(x + 2, y, 2, 1, gc);
      rect(x + 1, y + 1, 4, 2, gc);
      rect(x, y + 3, 6, 2, gc);
      rect(x + 1, y + 5, 4, 2, gc);
      rect(x + 2, y + 7, 2, 1, gc);
      rect(x + 2, y + 2, 1, 1, '#ffffff');
      break;
    case 'fossil':
      rect(x + 1, y, 5, 1, '#d6c9a8');
      rect(x, y + 1, 1, 5, '#d6c9a8');
      rect(x + 6, y + 1, 1, 5, '#d6c9a8');
      rect(x + 1, y + 6, 5, 1, '#d6c9a8');
      rect(x + 2, y + 2, 3, 3, '#b8ab8a');
      break;
  }
}

function drawRabbitWithTierFX(cx, cy, t, opts) {
  var isDig = opts && typeof opts.digging === 'boolean' ? opts.digging : S.digging;
  var activeTier = (opts && opts.tier) ? opts.tier : S.activeTier;
  var tid = isDig && activeTier ? activeTier.id : -1;
  var sprScale = (opts && typeof opts.scale === 'number') ? opts.scale : 2;
  var sc = sprScale / 2;
  var bob = !isDig ? Math.round(Math.sin(t / 240) * 1.5 * sc) : 0;
  var ry = cy + bob;

  var pal = (opts && opts.pal)
    ? opts.pal
    : ((S.mode === 'online' && typeof MP !== 'undefined' && MP.active)
        ? getRabbitPaletteById(MP.getMyColorId())
        : RABBIT_PAL);

  if (isDig && activeTier) {
    ctx.save();
    ctx.globalAlpha = 0.28 + Math.sin(t / 70) * 0.1;
    ctx.fillStyle = activeTier.c;
    ctx.beginPath();
    ctx.arc(cx, ry, (22 + tid * 3) * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (tid === 6) {
    var flH = (18 + (Math.floor(t / 45) % 3) * 7) * sc;
    rect(cx - 7 * sc, ry - 20 * sc - flH, 14 * sc, flH, '#ff6b00');
    rect(cx - 4 * sc, ry - 18 * sc - flH * 0.75, 8 * sc, flH * 0.75, '#f2c200');
    rect(cx - 2 * sc, ry - 16 * sc - flH * 0.45, 4 * sc, flH * 0.45, '#ffffff');

    drawPixelSprite(ROCKET_SPR, ROCKET_PAL, cx, ry + 2 * sc, sprScale);
    rect(cx - 4 * sc, ry - 6 * sc, 8 * sc, 6 * sc, pal.w);
    rect(cx - 3 * sc, ry - 10 * sc, 2 * sc, 4 * sc, pal.w);
    rect(cx + 1 * sc, ry - 10 * sc, 2 * sc, 4 * sc, pal.w);
    rect(cx - 2 * sc, ry - 4 * sc, Math.max(1, sc), Math.max(1, sc), pal.e);
    rect(cx + 1 * sc, ry - 4 * sc, Math.max(1, sc), Math.max(1, sc), pal.e);
    return;
  }

  var tiltX = isDig ? ((Math.floor(t / 65) % 2 === 0 ? -1 : 1) * sc) : 0;
  drawPixelSprite(RABBIT_SPR, pal, cx + tiltX, ry, sprScale);

  if (!isDig) return;

  if (tid === 0) {
    var tSwing = Math.sin(t / 95) * 3 * sc;
    rect(cx + 11 * sc, ry - 1 * sc + tSwing, 2 * sc, 9 * sc, '#7c5332');
    rect(cx + 10 * sc, ry + 8 * sc + tSwing, 4 * sc, 5 * sc, '#b88356');
  } else if (tid === 1) {
    var sSwing = Math.sin(t / 85) * 3.5 * sc;
    rect(cx + 12 * sc, ry - 3 * sc + sSwing, 2 * sc, 12 * sc, '#7c5332');
    rect(cx + 10 * sc, ry + 9 * sc + sSwing, 6 * sc, 5 * sc, '#9aa5b1');
    rect(cx + 11 * sc, ry + 10 * sc + sSwing, 4 * sc, 3 * sc, '#cbd2d9');
  } else if (tid === 2) {
    var swing = Math.sin(t / 75) * 4 * sc;
    rect(cx + 12 * sc, ry - 4 * sc + swing, 2 * sc, 14 * sc, '#8c5a32');
    rect(cx + 10 * sc, ry + 10 * sc + swing, 6 * sc, 6 * sc, '#3d9ad6');
    rect(cx + 11 * sc, ry + 11 * sc + swing, 4 * sc, 4 * sc, '#8ce0ff');
  } else if (tid === 3) {
    var pSwing = Math.sin(t / 60) * 5 * sc;
    rect(cx + 12 * sc, ry - 6 * sc + pSwing, 2 * sc, 16 * sc, '#5c3a21');
    rect(cx + 7 * sc, ry + 8 * sc + pSwing, 12 * sc, 3 * sc, '#8a63e0');
    rect(cx + 9 * sc, ry + 7 * sc + pSwing, 8 * sc, 2 * sc, '#d0b8ff');
  } else if (tid === 4) {
    var vib = ((Math.floor(t / 40) % 2) * 2 - 1) * sc;
    rect(cx - 7 * sc + vib, ry + 12 * sc, 14 * sc, 5 * sc, '#e0529c');
    rect(cx - 5 * sc + vib, ry + 17 * sc, 10 * sc, 4 * sc, '#ff94cb');
    rect(cx - 3 * sc + vib, ry + 21 * sc, 6 * sc, 4 * sc, '#e0529c');
    rect(cx - 1 * sc + vib, ry + 25 * sc, 2 * sc, 4 * sc, '#ffffff');
  } else if (tid === 5) {
    var fFlick = (Math.floor(t / 50) % 2) * 3 * sc;
    rect(cx - 16 * sc, ry - 6 * sc - fFlick, 4 * sc, 18 * sc, '#f08a1c');
    rect(cx + 12 * sc, ry - 6 * sc - fFlick, 4 * sc, 18 * sc, '#f08a1c');
    rect(cx - 11 * sc, ry + 12 * sc, 22 * sc, 6 * sc + fFlick, '#ff4d00');
    rect(cx - 7 * sc, ry + 14 * sc, 14 * sc, 4 * sc, '#ffe66d');
  }
}

function drawTunnelSegments(points, baseX, minVisM, maxVisM, cam, viewBottom) {
  if (!points || points.length === 0) return;
  var startIdx = lowerBoundM(points, minVisM);
  for (var i = startIdx; i < points.length; i++) {
    var pt = points[i];
    if (pt.m > maxVisM) break;
    var ptY = Math.round(metersToY(pt.m));
    if (ptY < cam - 30 || ptY > viewBottom + 30) continue;
    var tx = baseX + pt.ox;
    var rad = pt.r;
    rect(tx - rad - 2, ptY - 4, (rad + 2) * 2, 9, '#1e1410');
    rect(tx - rad, ptY - 4, rad * 2, 9, pt.scorched ? '#3d1c14' : '#3a271a');
    if (pt.glowColor) {
      rect(tx - rad, ptY - 2, 2, 5, pt.glowColor);
      rect(tx + rad - 2, ptY - 2, 2, 5, pt.glowColor);
    }
  }
}

function drawScene(t) {
  var shakeX = 0, shakeY = 0;
  if (S.shakePower > 0) {
    shakeX = (Math.random() - 0.5) * S.shakePower;
    shakeY = (Math.random() - 0.5) * S.shakePower;
  }

  var cam = Math.round(S.camY + shakeY);
  ctx.save();
  ctx.translate(Math.round(shakeX), -cam);
  ctx.clearRect(-20, cam - 20, V_WIDTH + 40, V_HEIGHT + 40);

  var centerX = Math.round(V_WIDTH * 0.44);

  if (cam < SURF_Y + 30) {
    rect(0, 0, V_WIDTH, Math.round(SURF_Y * 0.34), '#c5dcf0');
    rect(0, Math.round(SURF_Y * 0.34), V_WIDTH, Math.round(SURF_Y * 0.28), '#d8e8f6');
    rect(0, Math.round(SURF_Y * 0.62), V_WIDTH, SURF_Y - Math.round(SURF_Y * 0.62), '#ebf3fa');

    rect(V_WIDTH * 0.48 - 10, Math.round(SURF_Y * 0.14), 20, 20, '#ffd452');
    rect(V_WIDTH * 0.48 - 12, Math.round(SURF_Y * 0.14) + 2, 24, 16, '#ffd452');

    clouds.forEach(function (c) {
      var cx = Math.round(c.rx * V_WIDTH);
      var cy = Math.round(SURF_Y * (c.y / 124));
      rect(cx, cy, c.w, 6, '#ffffff');
      rect(cx + 6, cy - 4, c.w - 14, 5, '#ffffff');
      rect(cx + 12, cy - 7, c.w - 26, 4, '#ffffff');
      rect(cx + 2, cy + 6, c.w - 4, 2, '#b9d2e8');
    });

    rect(0, SURF_Y - 18, V_WIDTH, 18, '#f5f9fd');
    for (var hx = 0; hx < V_WIDTH; hx += 4) {
      var wave = Math.round(Math.sin(hx * 0.025) * 4 + Math.cos(hx * 0.012) * 3);
      rect(hx, SURF_Y - 20 + wave, 4, 20 - wave, '#ffffff');
      rect(hx, SURF_Y - 21 + wave, 4, 1, '#dce9f5');
    }

    var treePositions = [0.06, 0.21, 0.34, 0.44, 0.56, 0.66, 0.82, 0.97];
    treePositions.forEach(function (rx, idx) {
      var tx = Math.round(rx * V_WIDTH);
      if (idx === 0 || idx === 3 || idx === 6) {
        drawRoundSnowTree(tx, SURF_Y);
      } else {
        drawPineTree(tx, SURF_Y);
      }
    });

    [0.12, 0.49, 0.59, 0.72, 0.91].forEach(function (rx) {
      var px = Math.round(rx * V_WIDTH);
      rect(px, SURF_Y - 2, 5, 2, '#1e1410');
      rect(px + 1, SURF_Y - 2, 3, 1, '#d8e2eb');
    });

    snowflakes.forEach(function (f) {
      rect(Math.round(f.rx * V_WIDTH), Math.round(f.y), 2, 2, '#ffffff');
    });
  }

  var viewBottom = cam + V_HEIGHT + 20;
  var minVisM = Math.max(0, (cam - SURF_Y - 40) / PX_PER_M);
  var maxVisM = Math.max(0, (viewBottom - SURF_Y + 40) / PX_PER_M);

  SOIL_BANDS.forEach(function (band) {
    var y0 = SURF_Y + band[0] * PX_PER_M;
    var y1 = SURF_Y + band[1] * PX_PER_M;
    if (y1 < cam || y0 > viewBottom) return;
    var drawY = Math.max(y0, cam);
    var drawH = Math.min(y1, viewBottom) - drawY;
    rect(0, drawY, V_WIDTH, drawH, band[2]);
    if (band[0] > 0) {
      rect(0, y0, V_WIDTH, 3, 'rgba(30, 20, 16, 0.35)');
    }
  });

  if (cam < SURF_Y + 30) {
    rect(0, SURF_Y, V_WIDTH, 2, '#1e1410');
    drawBuriedCarrot(Math.round(V_WIDTH * 0.64), SURF_Y);
  }

  /* رسم الحصى الظاهرة فقط عبر البحث الثنائي (مع تكرار لا نهائي عند الأعماق الكبيرة) */
  var minPebbleDy = Math.max(0, cam - SURF_Y - 4);
  var maxPebbleDy = viewBottom - SURF_Y;
  if (maxPebbleDy > 0) {
    var pChunkStart = Math.floor(minPebbleDy / MAX_WORLD_Y);
    var pChunkEnd = Math.floor(maxPebbleDy / MAX_WORLD_Y);
    for (var pc = pChunkStart; pc <= pChunkEnd; pc++) {
      var pOff = pc * MAX_WORLD_Y;
      var localMinP = Math.max(0, minPebbleDy - pOff);
      var localMaxP = maxPebbleDy - pOff;
      for (var pi = lowerBoundDy(SOIL_PEBBLES, localMinP); pi < SOIL_PEBBLES.length; pi++) {
        var p = SOIL_PEBBLES[pi];
        if (p.dy > localMaxP) break;
        var py = SURF_Y + pOff + p.dy;
        var px = Math.round(p.rx * V_WIDTH);
        rect(px, py, 2, 2, p.light ? 'rgba(255,255,255,0.11)' : 'rgba(30,20,16,0.28)');
      }
    }
  }

  /* رسم العناصر الأرضية الظاهرة فقط عبر البحث الثنائي (مع تكرار لا نهائي عند الأعماق الكبيرة) */
  var minItemDy = Math.max(0, cam - SURF_Y - 16);
  var maxItemDy = viewBottom - SURF_Y;
  if (maxItemDy > 0) {
    var iChunkStart = Math.floor(minItemDy / MAX_WORLD_Y);
    var iChunkEnd = Math.floor(maxItemDy / MAX_WORLD_Y);
    for (var ic = iChunkStart; ic <= iChunkEnd; ic++) {
      var iOff = ic * MAX_WORLD_Y;
      var localMinI = Math.max(0, minItemDy - iOff);
      var localMaxI = maxItemDy - iOff;
      for (var ii = lowerBoundDy(UNDERGROUND_ITEMS, localMinI); ii < UNDERGROUND_ITEMS.length; ii++) {
        var item = UNDERGROUND_ITEMS[ii];
        if (item.dy > localMaxI) break;
        if (iOff === 0) {
          drawUndergroundItem(item);
        } else {
          drawUndergroundItem({ rx: item.rx, dy: item.dy + iOff, kind: item.kind, gemIdx: item.gemIdx });
        }
      }
    }
  }

  /* علامات العمق على يمين الشاشة كل 250 متر */
  var firstMarkM = Math.max(250, Math.floor(Math.max(0, (cam - SURF_Y) / PX_PER_M) / 250) * 250);
  var lastMarkM = Math.ceil(Math.max(0, (viewBottom - SURF_Y) / PX_PER_M) / 250) * 250;
  if (lastMarkM >= 250) {
    ctx.save();
    ctx.font = 'bold 8px Cairo, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (var mm = firstMarkM; mm <= lastMarkM; mm += 250) {
      var my = Math.round(SURF_Y + mm * PX_PER_M);
      rect(V_WIDTH - 46, my - 6, 42, 12, 'rgba(30, 20, 16, 0.55)');
      rect(V_WIDTH - 46, my - 6, 2, 12, '#f47b20');
      ctx.fillStyle = '#fdf6ec';
      ctx.fillText(mm + ' م', V_WIDTH - 8, my);
    }
    ctx.restore();
  }

  /* أرانب المنافسين ومسارات حفرها المتعرجة وعلامات أعماقهم على يسار الشاشة */
  if (typeof MP !== 'undefined' && MP.active && S.screen === 'play' && MP.players.length > 1) {
    var rivalEntries = [];
    var slotCounter = 0;
    for (var ri = 0; ri < MP.players.length; ri++) {
      if (MP.players[ri].id === MP.myId) continue;
      var rpItem = MP.players[ri];
      var rvItem = MP.getOrCreateRivalVisual(rpItem);
      var laneX = Math.max(24, centerX - 38 - (slotCounter % 3) * 20);
      slotCounter++;
      rivalEntries.push({ rp: rpItem, rv: rvItem, laneX: laneX });
    }

    /* رسم الأنفاق المتعرجة وأرانب المنافسين مع أدوات الحفر */
    for (var rDrawIdx = 0; rDrawIdx < rivalEntries.length; rDrawIdx++) {
      var entry = rivalEntries[rDrawIdx];
      var rp = entry.rp;
      var rv = entry.rv;
      var rLaneX = entry.laneX;

      drawTunnelSegments(rv.tunnelPoints, rLaneX, minVisM, maxVisM, cam, viewBottom);

      var rpy = Math.round(metersToY(rv.displayMeters));
      if (rpy >= cam - 36 && rpy <= viewBottom + 36) {
        if (rp.eliminated && !rv.digging) ctx.globalAlpha = 0.55;
        drawRabbitWithTierFX(rLaneX + rv.offsetX, rpy, t + rDrawIdx * 170, {
          digging: rv.digging,
          tier: rv.activeTier,
          pal: getRabbitPaletteById(rp.colorId),
          scale: 1.5
        });
        ctx.globalAlpha = 1;
      }
    }

    /* رسم بطاقات الأسماء والأعماق مرتبة رأسياً بدون تداخل من الأعلى أو الأسفل */
    rivalEntries.sort(function (a, b) { return a.rv.displayMeters - b.rv.displayMeters; });
    ctx.save();
    ctx.font = 'bold 8px Cairo, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    var tagTopMin = cam + 78;
    var tagBottomMax = viewBottom - 36;
    var tagStep = 14;
    var tagItems = [];

    for (var rIdx = 0; rIdx < rivalEntries.length; rIdx++) {
      var rpTag = rivalEntries[rIdx].rp;
      var rvTag = rivalEntries[rIdx].rv;
      var rInfo = getRabbitColorInfo(rpTag.colorId);
      var tagPy = Math.round(metersToY(rvTag.displayMeters));
      var shownMeters = Math.round(rvTag.displayMeters);
      var dirArrow = tagPy < tagTopMin - 8 ? '↑ ' : (tagPy > tagBottomMax + 8 ? '↓ ' : '');
      var statusIcon = rpTag.disconnected ? '🔌 ' : (rpTag.eliminated ? '💀 ' : ((rvTag.digging || rpTag.digging) ? '⛏️ ' : ''));
      var label = dirArrow + statusIcon + rpTag.name + ' ' + shownMeters + 'م';
      var clampedY = Math.max(tagTopMin, Math.min(tagBottomMax, tagPy));

      tagItems.push({
        y: clampedY,
        label: label,
        color: rInfo.w
      });
    }

    /* تمريرة أمامية لمنع التداخل للأسفل */
    for (var ti = 1; ti < tagItems.length; ti++) {
      if (tagItems[ti].y < tagItems[ti - 1].y + tagStep) {
        tagItems[ti].y = tagItems[ti - 1].y + tagStep;
      }
    }
    /* تمريرة عكسية لمنع الخروج عن الحد السفلي وتكدس البطاقات */
    if (tagItems.length > 0 && tagItems[tagItems.length - 1].y > tagBottomMax) {
      tagItems[tagItems.length - 1].y = tagBottomMax;
      for (var bi = tagItems.length - 2; bi >= 0; bi--) {
        if (tagItems[bi].y > tagItems[bi + 1].y - tagStep) {
          tagItems[bi].y = Math.max(tagTopMin, tagItems[bi + 1].y - tagStep);
        }
      }
    }

    var maxTagW = Math.max(64, Math.min(126, centerX - 18));
    for (var drawTagIdx = 0; drawTagIdx < tagItems.length; drawTagIdx++) {
      var tg = tagItems[drawTagIdx];
      var measured = Math.ceil(ctx.measureText(tg.label).width) + 12;
      var boxW = Math.min(maxTagW, Math.max(48, measured));
      rect(4, tg.y - 6, boxW, 12, 'rgba(30, 20, 16, 0.82)');
      rect(4 + boxW - 3, tg.y - 6, 3, 12, tg.color);
      ctx.fillStyle = '#fdf6ec';
      ctx.fillText(tg.label, 8, tg.y, boxW - 12);
    }
    ctx.restore();
  }

  drawTunnelSegments(S.tunnelPoints, centerX, minVisM, maxVisM, cam, viewBottom);

  shockwaves.forEach(function (sw) {
    var swY = metersToY(sw.m);
    var swBaseX = typeof sw.baseX === 'number' ? sw.baseX : centerX;
    ctx.save();
    ctx.strokeStyle = sw.c;
    ctx.lineWidth = 3;
    ctx.globalAlpha = Math.max(0, sw.alpha);
    ctx.beginPath();
    ctx.arc(swBaseX + sw.ox, swY, sw.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  /* إخفاء أرنب اللاعب المحلي عند خروجه في وضع المشاهدة ومتابعة أرانب المنافسين */
  if (!(S.mode === 'online' && S.phase === 'spectate')) {
    var rabbitY = metersToY(S.rabbitMeters);
    drawRabbitWithTierFX(centerX + S.rabbitOffsetX, rabbitY, t);
  }

  particles.forEach(function (p) {
    var py = metersToY(p.m);
    rect(centerX + p.ox, py, p.size, p.size, p.c);
  });

  ctx.restore();
}

function pushParticle(p) {
  if (particles.length >= MAX_PARTICLES) {
    particles.shift();
  }
  particles.push(p);
}

function pushShockwave(sw) {
  if (shockwaves.length >= MAX_SHOCKWAVES) {
    shockwaves.shift();
  }
  shockwaves.push(sw);
}

function updateScene(dt, now) {
  clouds.forEach(function (c) {
    c.rx += dt * 0.004;
    if (c.rx > 1.08) c.rx = -0.12;
  });
  snowflakes.forEach(function (f) {
    f.y += f.spd * dt;
    f.rx += Math.sin(now / 1000 + f.phase) * dt * 0.006;
    if (f.y > SURF_Y - 2) {
      f.y = 0;
      f.rx = Math.random();
    }
  });

  if (S.digging && S.pausedAt === 0) {
    var elapsed = Math.max(0, (now - S.digStartTime) / 1000);
    var progress = Math.min(1, elapsed / S.digDuration);
    var tier = S.activeTier;

    var easeY = progress < 0.5
      ? 2 * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 2) / 2;

    S.rabbitMeters = S.digStartMeters + (S.digTargetMeters - S.digStartMeters) * easeY;

    var envelope = Math.sin(progress * Math.PI);
    S.rabbitOffsetX = Math.sin(progress * Math.PI * tier.zigFreq) * tier.zigAmp * envelope;

    var rabbitY = metersToY(S.rabbitMeters);
    var tunnelRad = tier.id === 6 ? 18 : (11 + Math.floor(tier.id * 0.8));
    if (rabbitY >= SURF_Y) {
      var curTunnelM = Math.max(0, S.rabbitMeters + (6 / PX_PER_M));
      var stepM = 3 / PX_PER_M;
      var lastPt = S.tunnelPoints[S.tunnelPoints.length - 1];
      var startM = lastPt ? lastPt.m : 0;
      var startOx = lastPt ? lastPt.ox : 0;
      var diffM = curTunnelM - startM;
      if (!lastPt || diffM >= stepM) {
        var steps = Math.max(1, Math.floor(diffM / stepM));
        for (var st = 1; st <= steps; st++) {
          var frac = st / steps;
          S.tunnelPoints.push({
            m: startM + diffM * frac,
            ox: Math.round(startOx + (S.rabbitOffsetX - startOx) * frac),
            r: tunnelRad,
            scorched: tier.id >= 5,
            glowColor: tier.id >= 3 ? tier.c : null
          });
        }
      }
    }

    S.shakePower = tier.id === 6 ? 5.5 : (tier.id === 5 ? 3.0 : (tier.id === 4 ? 1.5 : 0));

    var spawnCount = 1 + Math.floor(tier.id * 0.8);
    for (var k = 0; k < spawnCount; k++) {
      var pColor = Math.random() < 0.55 ? tier.c : (Math.random() < 0.5 ? '#8c6b4d' : '#fff3b0');
      pushParticle({
        ox: S.rabbitOffsetX + (Math.random() - 0.5) * (tunnelRad * 1.6),
        m: S.rabbitMeters + (14 / PX_PER_M),
        vx: (Math.random() - 0.5) * (70 + tier.id * 22),
        vm: (-40 - Math.random() * (60 + tier.id * 18)) / PX_PER_M,
        size: tier.id >= 5 && Math.random() < 0.4 ? 3 : 2,
        life: 0.45 + Math.random() * 0.35,
        c: pColor
      });
    }

    S.soundTickAcc += dt;
    var tickInterval = Math.max(0.08, 0.22 - tier.id * 0.02);
    if (S.soundTickAcc >= tickInterval) {
      S.soundTickAcc = 0;
      SoundFX.digTick(tier.id);
    }

    if (tier.id >= 3 && Math.random() < dt * (1.5 + tier.id * 0.4)) {
      pushShockwave({
        m: S.rabbitMeters + (8 / PX_PER_M),
        ox: S.rabbitOffsetX,
        r: 6,
        alpha: 0.85,
        c: tier.c
      });
    }

    if (progress >= 1) {
      S.digging = false;
      S.rabbitMeters = S.digTargetMeters;
      S.rabbitOffsetX = 0;
      S.shakePower = 0;
      onDigComplete();
    }
  } else {
    S.shakePower = 0;
  }

  for (var pi = particles.length - 1; pi >= 0; pi--) {
    var p = particles[pi];
    p.ox += p.vx * dt;
    p.m += p.vm * dt;
    p.vm += (190 / PX_PER_M) * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(pi, 1);
  }

  for (var si = shockwaves.length - 1; si >= 0; si--) {
    var sw = shockwaves[si];
    sw.r += 65 * dt;
    sw.alpha -= 1.8 * dt;
    if (sw.alpha <= 0) shockwaves.splice(si, 1);
  }

  if (typeof MP !== 'undefined' && MP.active && S.screen === 'play' && MP.players.length > 1) {
    var uCenterX = Math.round(V_WIDTH * 0.44);
    var rSlot = 0;
    for (var ri2 = 0; ri2 < MP.players.length; ri2++) {
      var rp2 = MP.players[ri2];
      if (rp2.id === MP.myId) continue;
      var rv2 = MP.getOrCreateRivalVisual(rp2);
      var rLaneX2 = Math.max(24, uCenterX - 38 - (rSlot % 3) * 20);
      rSlot++;

      if (rv2.digging) {
        var rElapsed = Math.max(0, (now - rv2.digStartTime) / 1000);
        var rProg = Math.min(1, rElapsed / rv2.digDuration);
        var rTier = rv2.activeTier || TIERS[0];
        var rEaseY = rProg < 0.5
          ? 2 * rProg * rProg
          : 1 - Math.pow(-2 * rProg + 2, 2) / 2;

        rv2.displayMeters = rv2.digStartMeters + (rv2.digTargetMeters - rv2.digStartMeters) * rEaseY;
        var rEnv = Math.sin(rProg * Math.PI);
        rv2.offsetX = Math.sin(rProg * Math.PI * rTier.zigFreq) * (rTier.zigAmp * 0.72) * rEnv;

        var rY = metersToY(rv2.displayMeters);
        var rTunRad = Math.max(7, Math.round((rTier.id === 6 ? 18 : (11 + Math.floor(rTier.id * 0.8))) * 0.72));
        if (rY >= SURF_Y) {
          var rCurM = Math.max(0, rv2.displayMeters + (5 / PX_PER_M));
          var rStepM = 3 / PX_PER_M;
          var rLastPt = rv2.tunnelPoints[rv2.tunnelPoints.length - 1];
          var rStartM = rLastPt ? rLastPt.m : 0;
          var rStartOx = rLastPt ? rLastPt.ox : 0;
          var rDiffM = rCurM - rStartM;
          if (!rLastPt || rDiffM >= rStepM) {
            var rSteps = Math.max(1, Math.floor(rDiffM / rStepM));
            for (var rst = 1; rst <= rSteps; rst++) {
              var rFrac = rst / rSteps;
              rv2.tunnelPoints.push({
                m: rStartM + rDiffM * rFrac,
                ox: Math.round(rStartOx + (rv2.offsetX - rStartOx) * rFrac),
                r: rTunRad,
                scorched: rTier.id >= 5,
                glowColor: rTier.id >= 3 ? rTier.c : null
              });
            }
          }
        }

        if (Math.random() < dt * (10 + rTier.id * 4)) {
          var rpColor = Math.random() < 0.55 ? rTier.c : (Math.random() < 0.5 ? '#8c6b4d' : '#fff3b0');
          pushParticle({
            ox: (rLaneX2 - uCenterX) + rv2.offsetX + (Math.random() - 0.5) * (rTunRad * 1.4),
            m: rv2.displayMeters + (11 / PX_PER_M),
            vx: (Math.random() - 0.5) * (55 + rTier.id * 16),
            vm: (-32 - Math.random() * (45 + rTier.id * 14)) / PX_PER_M,
            size: 2,
            life: 0.35 + Math.random() * 0.25,
            c: rpColor
          });
        }

        if (rProg >= 1) {
          rv2.digging = false;
          rv2.displayMeters = rv2.digTargetMeters;
          rv2.offsetX = 0;
        }
      } else if (rv2.displayMeters < rp2.meters) {
        rv2.displayMeters = rp2.meters;
      }
    }
  }

  var focusMeters = S.rabbitMeters;
  if (S.mode === 'online' && S.phase === 'spectate' && typeof MP !== 'undefined') {
    var bestActiveM = -1;
    for (var specIdx = 0; specIdx < MP.players.length; specIdx++) {
      var sp = MP.players[specIdx];
      if (!sp.eliminated) {
        var srv = MP.rivalVisuals[sp.id];
        var sm = srv ? srv.displayMeters : sp.meters;
        if (sm > bestActiveM) bestActiveM = sm;
      }
    }
    if (bestActiveM >= 0) focusMeters = bestActiveM;
  }
  var targetCam = Math.max(0, metersToY(focusMeters) - Math.round(V_HEIGHT * 0.32));
  S.camY += (targetCam - S.camY) * Math.min(1, dt * 7);

  $('hudDepth').textContent = Math.max(0, Math.round(S.rabbitMeters));

  if ((S.phase === 'ask' || (S.mode === 'online' && S.phase === 'between')) && S.pausedAt === 0) {
    var remQ = (S.qEnd - now) / 1000;
    if (remQ <= 0) {
      remQ = 0;
      if (S.phase === 'ask') handleMiss('timeout');
    }
    updateTimerUI(remQ);
  }
}

var lastTime = performance.now();
var _loopActive = false;
function loop(now) {
  if (!_loopActive) _loopActive = true;
  var dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  updateScene(dt, now);
  drawScene(now);
  requestAnimationFrame(loop);
}