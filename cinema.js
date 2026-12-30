/* 동스데이: 오픈월드 RPG — 오프닝·엔딩 시네마틱 (full-screen Canvas 2D + DOM 자막 + WebAudio SFX)
   DS.Cinema.playOpening({ onEnd })  /  DS.Cinema.playEnding({ onEnd })  /  DS.Cinema.skip()  /  DS.Cinema.isActive() */
window.DS = window.DS || {};
DS.Cinema = (function () {
  'use strict';
  var TAU = Math.PI * 2;
  var CPS = 27;                 /* typewriter chars per second */
  var TITLE_AT = 0.1;           /* local cut time when the title slams in */

  /* virtual design space (portrait 390x844); view is scaled to cover it */
  var VW = 390, VH = 844, CX = 195;
  var view = { w: 390, h: 844, s: 1, dpr: 1 };

  var overlay = null, canvas = null, ctx = null, titleEl = null, titleMain = null, titleSub = null;
  var chapterEl = null, chapterText = null, skipBtn = null, subEl = null, subText = null, subStep = null, nextBtn = null;
  var speakerEl = null, speakerText = null, speakerCls = '';
  /* subtitle speaker badges: line.who selects the badge style + label */
  var SPEAKERS = {
    narr:      { key: 'narr',      label: '나레이션',   cls: 'spk-narr' },
    dong:      { key: 'dong',      label: '닥터 동',    cls: 'spk-dong' },
    seunghoon: { key: 'seunghoon', label: '플레이보이승훈', cls: 'spk-seunghoon' }
  };
  function speakerOf(line) { return (line && SPEAKERS[line.who]) || SPEAKERS.narr; }
  var grainTile = null, grainPat = null;

  var state = { active: false, kind: null, t: 0, dur: 0, cutIdx: -1, line: null, forceFull: false, titleUp: false, frozen: false };
  var show = null, cueIdx = 0, raf = 0, lastNow = 0, cbEnd = null, hideTimer = null;

  /* =====================================================================
     SHOW DEFINITIONS (storyboards, Korean lines & SFX cues)
     ===================================================================== */
  var SHOW_OPEN = {
    dur: 15.5,
    cuts: [
      { t0: 0,    t1: 3.5,  chapter: 'CUT 1 · 패딩 도난 사건', draw: openCut0, fadeIn: 0.28, fadeOut: 0.12 },
      { t0: 3.5,  t1: 6.5,  chapter: 'CUT 2 · 찢어진 하늘',   draw: openCut1, fadeIn: 0.14, fadeOut: 0.1 },
      { t0: 6.5,  t1: 10.5, chapter: 'CUT 3 · 닥터 동의 선언', draw: openCut2, fadeIn: 0.2, fadeOut: 0.1 },
      { t0: 10.5, t1: 13.5, chapter: 'CUT 4 · 플레이보이승훈 등장', draw: openCut3, fadeIn: 0, fadeOut: 0.08 },
      { t0: 13.5, t1: 15.5, chapter: null, draw: openCut4, hideSub: true, endFade: [1.5, 2.0],
        title: { main: '《동스데이:', sub: '오픈월드 RPG》', aria: '《동스데이: 오픈월드 RPG》' } }
    ],
    lines: [
      { cut: 0, t: 0.95,  who: 'narr',      text: '어느 평범한 밤… 닥터 동의 소중한 패딩이 사라졌다.' },
      { cut: 1, t: 4.0,   who: 'narr',      text: '그날, 세마고등학교의 하늘이 찢어졌다.' },
      { cut: 2, t: 6.75,  who: 'dong',      text: '"…내 패딩을 훔쳐 간 날부터, 이 학교는 끝났다."' },
      { cut: 2, t: 8.75,  who: 'dong',      text: '"모든 학생을 지우고… 완벽한 \'동현월드\'를 세우겠다."' },
      { cut: 3, t: 10.65, who: 'seunghoon', text: '"야, 큰일 났다. 빨리 와."' },
      { cut: 3, t: 12.15, who: 'seunghoon', text: '"네가 안 막으면 진짜 동현월드 된다고."' }
    ],
    cues: [
      [0.55, 'cine_step'], [0.85, 'cine_step'], [1.15, 'cine_step'], [1.45, 'cine_step'],
      [1.82, 'cine_snatch'], [2.36, 'cine_step'], [2.5, 'cine_step'], [2.66, 'cine_step'],
      [3.05, 'cine_boom'],
      [3.56, 'cine_wind'], [4.05, 'cine_thunder'], [5.5, 'cine_thunder'], [6.2, 'cine_thunder'],
      [6.6, 'cine_heart'], [7.02, 'cine_heart'], [7.5, 'cine_snap'], [7.64, 'cine_heart'],
      [8.3, 'cine_heart'], [8.76, 'cine_heart'], [9.2, 'cine_heart'], [9.65, 'cine_heart'], [10.1, 'cine_heart'],
      [10.55, 'cine_whip'], [10.62, 'cine_rise'], [12.15, 'cine_rise'],
      [13.62, 'cine_slam'], [13.8, 'cine_finale']
    ]
  };

  var SHOW_END = {
    dur: 14.0,
    cuts: [
      { t0: 0,    t1: 3,    chapter: 'CUT 1 · 걷히는 균열',   draw: endCut0, fadeIn: 0.3, fadeOut: 0.1 },
      { t0: 3,    t1: 7.5,  chapter: 'CUT 2 · 되찾은 패딩',   draw: endCut1, fadeIn: 0.12, fadeOut: 0.1 },
      { t0: 7.5,  t1: 11.5, chapter: 'CUT 3 · 승리의 파티',   draw: endCut2, fadeIn: 0.06, fadeOut: 0.08 },
      { t0: 11.5, t1: 14,   chapter: null, draw: endCut3, hideSub: true, endFade: [2.1, 2.5],
        title: { main: 'THE END', sub: '《동스데이: 오픈월드 RPG》', aria: 'THE END · 《동스데이: 오픈월드 RPG》', gold: true } }
    ],
    lines: [
      { cut: 0, t: 0.4,  who: 'narr',      text: '동현월드의 그림자가 걷히고, 세마고에 다시 아침이 찾아왔다.' },
      { cut: 1, t: 3.1,  who: 'dong',      text: '"…인정하지. 동현월드는 오늘 진다."' },
      { cut: 1, t: 5.45, who: 'dong',      text: '"그 패딩, 너한테는 잘 어울리는군."' },
      { cut: 2, t: 7.65, who: 'seunghoon', text: '"야, 진짜 막았다!!"' },
      { cut: 2, t: 9.4,  who: 'seunghoon', text: '"오늘 세마고 전교생 파티다!!"' }
    ],
    cues: [
      [0.06, 'cine_wind'], [0.5, 'cine_shatter'], [0.95, 'cine_dawn'], [1.9, 'cine_shimmer'],
      [3.04, 'cine_shimmer'], [5.45, 'cine_dawn'],
      [7.52, 'cine_party'], [7.9, 'cine_firework'], [8.7, 'cine_firework'], [9.5, 'cine_firework'], [10.3, 'cine_firework'],
      [11.62, 'cine_slam'], [11.78, 'cine_finale'], [12.4, 'cine_shimmer']
    ]
  };

  /* =====================================================================
     MATH / COLOR HELPERS
     ===================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function c01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function seg(t, a, b) { return c01((t - a) / (b - a)); }
  function ease(k) { k = c01(k); return k * k * (3 - 2 * k); }
  function easeOut(k) { k = c01(k); return 1 - Math.pow(1 - k, 3); }
  function easeIn(k) { k = c01(k); return k * k * k; }
  function easeOutExpo(k) { k = c01(k); return k >= 1 ? 1 : 1 - Math.pow(2, -10 * k); }
  function backOut(k) { k = c01(k); var s = 1.70158; return 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2); }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); }
  function mixc(a, b, k) { return [Math.round(lerp(a[0], b[0], k)), Math.round(lerp(a[1], b[1], k)), Math.round(lerp(a[2], b[2], k))]; }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function sfx(name) { try { if (DS.Audio && DS.Audio.sfx) DS.Audio.sfx(name); } catch (e) {} }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }
  function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
  function rrect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function limb(c, x0, y0, x1, y1, x2, y2, w, color) {
    c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }

  /* =====================================================================
     SHARED SCENERY
     ===================================================================== */
  function drawStars(c, t, n, maxY) {
    for (var i = 0; i < n; i++) {
      var x = hash(i * 3.17 + 1.3) * VW, y = hash(i * 7.31 + 4.7) * maxY;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.8 + hash(i) * 1.7) + i * 2.1));
      var r = 0.5 + hash(i * 1.71) * 1.1;
      c.fillStyle = 'rgba(255,246,230,' + (tw * (0.35 + 0.5 * hash(i * 5.3))).toFixed(3) + ')';
      circle(c, x, y, r); c.fill();
    }
  }

  function drawMoon(c, x, y, r, t) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    var g = c.createRadialGradient(x, y, r * 0.4, x, y, r * 3.6);
    g.addColorStop(0, 'rgba(220,210,255,0.38)'); g.addColorStop(1, 'rgba(160,140,255,0)');
    c.fillStyle = g; circle(c, x, y, r * 3.6); c.fill();
    c.restore();
    c.fillStyle = '#efe6d2'; circle(c, x, y, r); c.fill();
    c.fillStyle = '#120c2e'; circle(c, x + r * 0.42, y - r * 0.18, r * 0.92); c.fill();
  }

  /* Sema High School silhouette: main block + central tower + roof sign + flag + lit windows + trees + fence */
  function drawSemaHigh(c, cx, baseY, w, h, o) {
    o = o || {};
    var body = o.color || '#100a24', win = o.win || '#ffcf7a', lit = o.lit != null ? o.lit : 0.3;
    var glow = !!o.glow, signCol = o.sign || '#ffd9a0';
    var t = o.t || 0;
    c.save();
    /* main block */
    c.fillStyle = body;
    c.fillRect(cx - w * 0.5, baseY - h, w, h);
    /* side wings */
    c.fillRect(cx - w * 0.62, baseY - h * 0.72, w * 0.14, h * 0.72);
    c.fillRect(cx + w * 0.48, baseY - h * 0.72, w * 0.14, h * 0.72);
    /* central tower */
    c.fillRect(cx - w * 0.15, baseY - h * 1.2, w * 0.3, h * 1.2);
    c.fillRect(cx - w * 0.17, baseY - h * 1.26, w * 0.34, h * 0.07);
    /* roof line highlight */
    c.fillStyle = o.rim || 'rgba(180,140,255,0.28)';
    c.fillRect(cx - w * 0.5, baseY - h, w, Math.max(1.2, h * 0.018));
    c.fillRect(cx - w * 0.15, baseY - h * 1.2, w * 0.3, Math.max(1.2, h * 0.018));
    /* windows: main block 4 rows x 16 cols */
    var rows = 4, cols = 16, i, r, k, wx, wy, ww = w * 0.026, wh = h * 0.112, gapX = (w * 0.92) / cols;
    for (r = 0; r < rows; r++) {
      for (k = 0; k < cols; k++) {
        i = r * cols + k;
        wx = cx - w * 0.46 + k * gapX + (gapX - ww) / 2;
        wy = baseY - h + h * 0.13 + r * (h * 0.2);
        if ((wx + ww) > cx - w * 0.155 && wx < cx + w * 0.155) continue;   /* tower hides middle */
        var isLit = hash(i * 1.93 + 7.1) < lit;
        if (isLit) {
          c.fillStyle = win;
          if (glow) { c.shadowColor = win; c.shadowBlur = 8; }
          c.globalAlpha = 0.55 + 0.35 * Math.abs(Math.sin(t * 0.6 + i));
          c.fillRect(wx, wy, ww, wh);
          c.globalAlpha = 1; c.shadowBlur = 0;
        } else {
          c.fillStyle = o.winDark || 'rgba(6,4,14,0.75)';
          c.fillRect(wx, wy, ww, wh);
        }
      }
    }
    /* tower tall windows */
    for (k = 0; k < 3; k++) {
      var tx = cx - w * 0.062 + k * w * 0.048;
      c.fillStyle = hash(k * 4.7 + 2.2) < lit + 0.15 ? win : (o.winDark || 'rgba(6,4,14,0.75)');
      c.globalAlpha = 0.75; c.fillRect(tx, baseY - h * 1.1, w * 0.026, h * 0.34); c.globalAlpha = 1;
    }
    /* roof sign on a dark plate so it stays legible over bright skies */
    var fs = Math.max(7, h * 0.105);
    var signY = baseY - h * 1.305;
    c.fillStyle = 'rgba(14,8,28,0.78)';
    var pw = fs * 5.6, ph2 = fs * 1.42;
    rrect(c, cx - pw / 2, signY - ph2 / 2, pw, ph2, 3); c.fill();
    c.font = '700 ' + fs.toFixed(1) + 'px "Black Han Sans","Pretendard","Noto Sans CJK KR",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = signCol; c.globalAlpha = o.signAlpha != null ? o.signAlpha : 0.9;
    if (glow) { c.shadowColor = signCol; c.shadowBlur = 10; }
    c.fillText('세마고등학교', cx, signY + fs * 0.04);
    c.globalAlpha = 1; c.shadowBlur = 0;
    /* flag pole */
    var px = cx + w * 0.4, ph = h * 1.55;
    c.strokeStyle = o.pole || '#6a6a8a'; c.lineWidth = Math.max(1.2, h * 0.014);
    c.beginPath(); c.moveTo(px, baseY); c.lineTo(px, baseY - ph); c.stroke();
    c.fillStyle = o.flag || '#c2203a';
    c.beginPath(); c.moveTo(px, baseY - ph);
    for (k = 0; k <= 5; k++) c.lineTo(px + (w * 0.085) * (k / 5), baseY - ph + Math.sin(t * 5 + k * 1.1) * h * 0.025 + k * h * 0.008);
    for (k = 5; k >= 0; k--) c.lineTo(px + (w * 0.085) * (k / 5), baseY - ph + h * 0.085 + Math.sin(t * 5 + k * 1.1) * h * 0.025 + k * h * 0.008);
    c.closePath(); c.fill();
    /* trees */
    if (o.trees !== false) {
      var tc = o.treeColor || '#0b0718';
      c.fillStyle = tc;
      [[cx - w * 0.58, h * 0.42], [cx + w * 0.6, h * 0.36], [cx - w * 0.7, h * 0.26]].forEach(function (tr, ti) {
        var tx2 = tr[0], th = tr[1];
        c.fillRect(tx2 - h * 0.015, baseY - h * 0.2, h * 0.03, h * 0.2);
        circle(c, tx2, baseY - h * 0.2 - th * 0.55, th * 0.5); c.fill();
        circle(c, tx2 - th * 0.28, baseY - h * 0.2 - th * 0.3, th * 0.36); c.fill();
        circle(c, tx2 + th * 0.3, baseY - h * 0.2 - th * 0.34, th * 0.38); c.fill();
      });
    }
    /* fence */
    if (o.fence !== false) {
      c.strokeStyle = o.fenceColor || 'rgba(30,22,60,0.9)'; c.lineWidth = Math.max(1, h * 0.012);
      var fy = baseY - h * 0.02;
      c.beginPath(); c.moveTo(cx - w * 0.66, fy); c.lineTo(cx + w * 0.66, fy); c.stroke();
      for (k = 0; k < 26; k++) {
        var fx = cx - w * 0.66 + k * (w * 1.32 / 25);
        c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx, fy + h * 0.09); c.stroke();
      }
    }
    c.restore();
  }

  function drawRays(c, x, y, rot, n, rgb, len, alpha) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < n; i++) {
      var a = rot + i * TAU / n;
      var g = c.createLinearGradient(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (alpha * (0.75 + 0.25 * Math.sin(i * 2.3 + rot * 2))) + ')');
      g.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(x, y);
      c.lineTo(x + Math.cos(a - 0.05) * len, y + Math.sin(a - 0.05) * len);
      c.lineTo(x + Math.cos(a + 0.05) * len, y + Math.sin(a + 0.05) * len);
      c.closePath(); c.fill();
    }
    c.restore();
  }

  /* deterministic particle burst (streak sparks) */
  function sparkBurst(c, x, y, t, n, speed, life, colors, grav, seed) {
    if (t < 0 || t > life) return;
    seed = seed || 0;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    for (var i = 0; i < n; i++) {
      var h1 = hash(i * 3.13 + 11 + seed), h2 = hash(i * 7.71 + 3 + seed), h3 = hash(i * 1.37 + 5 + seed);
      var ang = h1 * TAU, spd = (0.18 + 0.82 * h2) * speed;
      var vx = Math.cos(ang) * spd, vy = Math.sin(ang) * spd - speed * 0.12;
      var px = x + vx * t, py = y + vy * t + (grav || 0) * 220 * t * t;
      var k = c01(1 - t / (life * (0.55 + 0.45 * h3)));
      if (k <= 0) continue;
      var col = colors[i % colors.length];
      var dx = vx * 0.045, dy = (vy + (grav || 0) * 440 * t) * 0.045;
      c.strokeStyle = rgba(col, 0.22 * k); c.lineWidth = 4 + 4 * h3;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px - dx, py - dy); c.stroke();
      c.strokeStyle = rgba(col, 0.95 * k); c.lineWidth = 1 + 1.6 * h3;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px - dx * 0.6, py - dy * 0.6); c.stroke();
    }
    c.restore();
  }

  function embers(c, t, n, y0, y1, colors, seed) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    seed = seed || 0;
    for (var i = 0; i < n; i++) {
      var sp = 26 + hash(i * 2.3 + seed) * 60;
      var progress = ((hash(i * 5.1 + seed) * (y1 - y0) + t * sp) % (y1 - y0)) / (y1 - y0);
      var y = y1 - progress * (y1 - y0);
      var x = hash(i * 9.7 + 1 + seed) * VW + Math.sin(t * 1.7 + i) * 12;
      var a = Math.sin(progress * Math.PI) * (0.4 + 0.6 * hash(i * 3.3));
      var col = colors[i % colors.length];
      c.fillStyle = rgba(col, a * 0.9);
      circle(c, x, y, 1 + 1.8 * hash(i * 4.1)); c.fill();
    }
    c.restore();
  }

  /* =====================================================================
     ICONIC OBJECTS: 패딩 (puffer jacket), bench, characters
     ===================================================================== */
  /* 패딩 jacket, centered at (x,y), about 150w x 130h at s=1 */
  function drawPadding(c, x, y, s, o) {
    o = o || {};
    var mythic = !!o.mythic, a = o.alpha != null ? o.alpha : 1;
    var t = o.t || 0;
    c.save();
    c.translate(x, y); c.rotate(o.angle || 0); c.scale(s, s);
    c.globalAlpha = a;
    if (o.glow) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      var gg = c.createRadialGradient(0, 0, 10, 0, 0, 125);
      gg.addColorStop(0, 'rgba(255,214,110,' + (0.42 * o.glow) + ')');
      gg.addColorStop(0.55, 'rgba(255,70,110,' + (0.2 * o.glow) + ')');
      gg.addColorStop(1, 'rgba(255,70,110,0)');
      c.fillStyle = gg; circle(c, 0, 0, 125); c.fill();
      c.restore();
    }
    var bodyGrad = c.createLinearGradient(0, -64, 0, 70);
    if (mythic) {
      bodyGrad.addColorStop(0, '#ff6a80'); bodyGrad.addColorStop(0.35, '#e0203f'); bodyGrad.addColorStop(0.75, '#a01234'); bodyGrad.addColorStop(1, '#6a0a24');
    } else {
      bodyGrad.addColorStop(0, '#ff5c78'); bodyGrad.addColorStop(0.4, '#c81f44'); bodyGrad.addColorStop(0.8, '#8a1230'); bodyGrad.addColorStop(1, '#5a0c22');
    }
    var rim = mythic ? '#ffd45a' : '#ffb0b8';
    c.shadowColor = mythic ? '#ffb347' : 'rgba(255,120,150,0.9)';
    c.shadowBlur = o.glow ? 16 : 6;

    /* sleeves */
    [-1, 1].forEach(function (sd) {
      c.save();
      c.translate(sd * 52, -30); c.rotate(sd * 0.2);
      var sg = c.createLinearGradient(0, -22, 0, 66);
      sg.addColorStop(0, mythic ? '#ff5a72' : '#e23558'); sg.addColorStop(1, mythic ? '#7a0c26' : '#6a0e26');
      c.fillStyle = sg;
      rrect(c, -17, -22, 34, 92, 15); c.fill();
      c.shadowBlur = 0;
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 3;
      [-4, 20, 44].forEach(function (yy) { c.beginPath(); c.moveTo(-16, yy); c.quadraticCurveTo(0, yy + 7, 16, yy); c.stroke(); });
      c.strokeStyle = rim; c.lineWidth = 3.5;
      rrect(c, -17, -22, 34, 92, 15); c.stroke();
      c.fillStyle = mythic ? '#ffd45a' : '#3a0a1c';
      rrect(c, -17, 56, 34, 14, 6); c.fill();
      c.restore();
    });

    /* body */
    c.fillStyle = bodyGrad;
    rrect(c, -47, -58, 94, 124, 22); c.fill();
    c.shadowBlur = 0;
    /* quilted bands */
    c.strokeStyle = 'rgba(255,255,255,0.20)'; c.lineWidth = 3.5; c.lineCap = 'round';
    [-34, -12, 12, 34].forEach(function (yy) { c.beginPath(); c.moveTo(-40, yy); c.quadraticCurveTo(0, yy + 9, 40, yy); c.stroke(); });
    c.strokeStyle = 'rgba(60,0,16,0.35)'; c.lineWidth = 2.5;
    [-27, -1, 23, 45].forEach(function (yy) { c.beginPath(); c.moveTo(-40, yy); c.quadraticCurveTo(0, yy + 9, 40, yy); c.stroke(); });
    /* body rim */
    c.strokeStyle = rim; c.lineWidth = 4;
    rrect(c, -47, -58, 94, 124, 22); c.stroke();
    /* zipper */
    c.strokeStyle = mythic ? '#ffe9a8' : '#ffc9cf'; c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(0, -52); c.lineTo(0, 62); c.stroke();
    c.fillStyle = mythic ? '#ffd45a' : '#ffe0c0';
    rrect(c, -4, -16, 8, 16, 3); c.fill();
    /* fluffy collar */
    for (var i = 0; i < 9; i++) {
      var ca = Math.PI + (i / 8) * Math.PI;
      var px = Math.cos(ca) * 34, py = -56 - Math.sin(ca) * 10 + 2;
      c.fillStyle = i % 2 ? '#fff3d6' : (mythic ? '#ffe1a0' : '#ffe4e8');
      circle(c, px, py, 9 - Math.abs(i - 4) * 0.5); c.fill();
    }
    if (mythic) {
      /* prismatic sheen sweeping across */
      var sx = ((t * 0.55) % 1.6 - 0.3) * 140 - 20;
      c.save();
      rrect(c, -47, -58, 94, 124, 22); c.clip();
      var sh = c.createLinearGradient(sx - 26, -60, sx + 26, 60);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.42, 'rgba(255,236,170,0.42)'); sh.addColorStop(0.58, 'rgba(255,120,140,0.4)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sh; c.fillRect(-50, -60, 100, 130);
      c.restore();
      /* gold star emblem */
      c.save(); c.translate(0, 22); c.fillStyle = '#ffe08a'; c.shadowColor = '#ffd45a'; c.shadowBlur = 12;
      starPath(c, 0, 0, 9, 4.2, 5); c.fill(); c.restore();
    } else {
      c.save(); c.translate(0, 22); c.fillStyle = 'rgba(255,236,170,0.9)'; starPath(c, 0, 0, 7, 3.2, 4); c.fill(); c.restore();
    }
    c.restore();
  }

  function starPath(c, x, y, r1, r2, n) {
    c.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = -Math.PI / 2 + i * Math.PI / n;
      var r = i % 2 ? r2 : r1;
      if (i === 0) c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    c.closePath();
  }

  function drawBench(c, x, gy) {
    c.save(); c.translate(x, gy);
    var wood = '#2a2144', woodHi = '#54467a', metal = '#151022';
    c.fillStyle = metal; c.fillRect(-96, -56, 8, 56); c.fillRect(88, -56, 8, 56);
    c.fillStyle = wood; rrect(c, -112, -68, 224, 15, 4); c.fill();
    c.fillStyle = woodHi; rrect(c, -110, -68, 220, 4, 2); c.fill();
    c.fillStyle = metal; c.fillRect(-100, -128, 8, 64); c.fillRect(92, -128, 8, 64);
    c.fillStyle = wood; rrect(c, -108, -128, 216, 15, 4); c.fill(); rrect(c, -108, -104, 216, 15, 4); c.fill();
    c.fillStyle = woodHi; rrect(c, -106, -128, 212, 4, 2); c.fill(); rrect(c, -106, -104, 212, 4, 2); c.fill();
    c.restore();
  }

  /* hooded thief silhouette (facing right). x = feet x, gy = ground y. mode: 'sneak' | 'reach' | 'run' */
  function drawThief(c, x, gy, s, t, mode, tGlobal) {
    var dark = '#06050d', rim = 'rgba(176,136,255,0.6)';
    c.save();
    c.translate(x, gy);
    c.scale(s, s);
    var lean = mode === 'run' ? 0.36 : (mode === 'reach' ? 0.24 : 0.12);
    c.rotate(lean);
    var crouch = mode === 'run' ? 0 : 12;
    var p = t * (mode === 'run' ? 18 : 6.2);
    var sw = Math.sin(p), sw2 = Math.sin(p + Math.PI);
    /* back leg & front leg */
    if (mode === 'run') {
      limb(c, -4, -50, -14 - sw * 15, -26, -12 - sw * 26, -2, 9, dark);
      limb(c, 4, -50, 12 + sw2 * 15, -26, 14 + sw2 * 26, -2, 9, dark);
    } else {
      var step = mode === 'sneak' ? Math.sin(p) * 5 : 0;
      limb(c, -4, -48 + crouch, -10 - step, -24 + crouch, -12 - step, -1, 9, dark);
      limb(c, 4, -48 + crouch, 10 + step, -24 + crouch, 12 + step, -1, 9, dark);
    }
    /* torso (bulky hoodie) */
    c.fillStyle = dark;
    c.beginPath();
    c.moveTo(-21, -44 + crouch); c.quadraticCurveTo(-28, -84 + crouch, -8, -102 + crouch);
    c.lineTo(16, -100 + crouch); c.quadraticCurveTo(27, -78 + crouch, 20, -44 + crouch); c.closePath(); c.fill();
    /* rim light along back */
    c.strokeStyle = rim; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(-21, -44 + crouch); c.quadraticCurveTo(-28, -84 + crouch, -8, -102 + crouch); c.stroke();
    /* hood + head */
    c.fillStyle = dark;
    circle(c, 4, -116 + crouch, 17); c.fill();
    c.beginPath(); c.moveTo(-16, -120 + crouch); c.quadraticCurveTo(-8, -142 + crouch, 10, -133 + crouch); c.quadraticCurveTo(-2, -130 + crouch, -6, -110 + crouch); c.closePath(); c.fill();
    c.strokeStyle = rim; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-14, -123 + crouch); c.quadraticCurveTo(-6, -140 + crouch, 8, -134 + crouch); c.stroke();
    /* face opening shadow + glint */
    c.fillStyle = '#17112e'; c.beginPath(); c.ellipse(16, -113 + crouch, 6, 9, 0.12, 0, TAU); c.fill();
    if (mode !== 'run') { c.fillStyle = 'rgba(255,226,170,0.7)'; circle(c, 18, -116 + crouch, 1.7); c.fill(); }
    /* back arm */
    if (mode === 'run') {
      limb(c, -10, -90 + crouch, -12 - sw * 16, -70 + crouch, -8 - sw * 26, -52 + crouch, 7.5, dark);
      /* front arm reaching back to hold the stolen padding? no: pumping forward */
      limb(c, 10, -90 + crouch, 16 + sw2 * 14, -72 + crouch, 20 + sw2 * 22, -56 + crouch, 7.5, dark);
    } else if (mode === 'reach') {
      limb(c, -10, -90 + crouch, -12, -68 + crouch, -8, -50 + crouch, 7.5, dark);
      limb(c, 10, -92 + crouch, 30, -92 + crouch, 52, -102 + crouch, 7.5, dark);
    } else {
      var armSw = Math.sin(p) * 8;
      limb(c, -10, -90 + crouch, -14 - armSw, -70 + crouch, -12 - armSw, -52 + crouch, 7.5, dark);
      limb(c, 10, -90 + crouch, 16 + armSw, -72 + crouch, 24 + armSw, -56 + crouch, 7.5, dark);
    }
    c.restore();
    /* speed/dust lines when sprinting */
    if (mode === 'run') {
      c.save(); c.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 6; i++) {
        var ly = gy - 30 - i * 20 - hash(i) * 10;
        var lx = x - 40 - hash(i * 3.1 + tGlobal) * 70;
        c.strokeStyle = 'rgba(190,150,255,' + (0.12 + 0.1 * hash(i * 2.1)) + ')'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx - 34 - hash(i * 5.1) * 30, ly); c.stroke();
      }
      c.restore();
    }
  }

  /* Dr. Dong standing silhouette (facing viewer), feet at (x, gy). o: { t, rim, eyes, aura, trembling, scale } */
  function drawDongSilhouette(c, x, gy, s, o) {
    o = o || {};
    var t = o.t || 0;
    c.save();
    c.translate(x, gy); c.scale(s, s);
    var coat = o.coat || '#1a1238', dark = o.dark || '#0c0820', rimC = o.rim || 'rgba(154,91,255,0.75)';
    /* legs */
    c.fillStyle = dark; c.fillRect(-22, -70, 17, 70); c.fillRect(6, -70, 17, 70);
    c.fillStyle = '#07050f'; rrect(c, -25, -9, 23, 10, 4); c.fill(); rrect(c, 4, -9, 23, 10, 4); c.fill();
    /* long coat */
    var cg = c.createLinearGradient(0, -170, 0, -8);
    cg.addColorStop(0, coat); cg.addColorStop(1, '#0a0718');
    c.fillStyle = cg;
    c.beginPath();
    c.moveTo(-30, -158);
    c.quadraticCurveTo(-40, -110, -46 - Math.sin(t * 1.3) * 3, -10);
    c.lineTo(46 + Math.sin(t * 1.3 + 1) * 3, -10);
    c.quadraticCurveTo(40, -110, 30, -158);
    c.quadraticCurveTo(0, -170, -30, -158); c.closePath(); c.fill();
    /* lapel line */
    c.strokeStyle = 'rgba(154,91,255,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-8, -160); c.lineTo(0, -104); c.lineTo(8, -160); c.stroke();
    /* rim light edges */
    c.strokeStyle = rimC; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(-30, -158); c.quadraticCurveTo(-40, -110, -46, -10); c.stroke();
    c.strokeStyle = 'rgba(255,80,110,0.45)';
    c.beginPath(); c.moveTo(30, -158); c.quadraticCurveTo(40, -110, 46, -10); c.stroke();
    /* high collar */
    c.fillStyle = '#241a4e';
    c.beginPath(); c.moveTo(-28, -158); c.lineTo(-20, -182); c.lineTo(20, -182); c.lineTo(28, -158); c.quadraticCurveTo(0, -150, -28, -158); c.closePath(); c.fill();
    /* arms + fists */
    var shk = o.trembling ? Math.sin(t * 46) * 1.8 : 0;
    var shk2 = o.trembling ? Math.sin(t * 53 + 1) * 1.8 : 0;
    c.strokeStyle = coat; c.lineWidth = 15; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-30, -150); c.lineTo(-38 + shk, -112); c.lineTo(-40 + shk, -76); c.stroke();
    c.beginPath(); c.moveTo(30, -150); c.lineTo(38 + shk2, -112); c.lineTo(40 + shk2, -76); c.stroke();
    c.strokeStyle = rimC; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-37, -148); c.lineTo(-45 + shk, -112); c.lineTo(-47 + shk, -78); c.stroke();
    c.fillStyle = o.fist || '#c7a6ff';
    circle(c, -40 + shk, -72, 6.5); c.fill();
    circle(c, 40 + shk2, -72, 6.5); c.fill();
    /* head + hair */
    c.fillStyle = '#2a2050'; circle(c, 0, -186, 16); c.fill();
    c.fillStyle = dark;
    c.beginPath(); c.moveTo(-17, -188); c.quadraticCurveTo(-16, -208, 2, -205); c.quadraticCurveTo(18, -206, 17, -186); c.quadraticCurveTo(10, -196, -4, -196); c.closePath(); c.fill();
    /* glasses */
    c.strokeStyle = 'rgba(255,212,90,0.8)'; c.lineWidth = 1.8;
    rrect(c, -12, -191, 10, 7, 2); c.stroke(); rrect(c, 2, -191, 10, 7, 2); c.stroke();
    if (o.eyes) {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.fillStyle = 'rgba(200,150,255,' + o.eyes + ')'; c.shadowColor = '#b46bff'; c.shadowBlur = 10;
      circle(c, -7, -187.5, 2.1); c.fill(); circle(c, 7, -187.5, 2.1); c.fill();
      c.restore();
    }
    c.restore();
  }

  /* Dr. Dong menacing close-up: dark face, glasses, glowing eyes. (cx,cy) face center, k = 0..1 zoom factor */
  function drawDongClose(c, cx, cy, s, o) {
    o = o || {};
    var t = o.t || 0, flare = o.flare || 0, mouth = o.mouth || 0, eye = o.eye != null ? o.eye : 1;
    c.save();
    c.translate(cx, cy); c.scale(s, s);
    /* aura behind */
    c.save(); c.globalCompositeOperation = 'lighter';
    var ag = c.createRadialGradient(0, -10, 40, 0, 0, 330);
    ag.addColorStop(0, 'rgba(120,60,220,' + (0.22 + 0.16 * flare) + ')');
    ag.addColorStop(0.5, 'rgba(90,14,70,' + (0.15 + 0.12 * flare) + ')');
    ag.addColorStop(1, 'rgba(30,0,30,0)');
    c.fillStyle = ag; circle(c, 0, 0, 330); c.fill();
    /* dark aura tendrils rising */
    for (var i = 0; i < 12; i++) {
      var baseX = -210 + i * 38 + Math.sin(t * 1.4 + i) * 14;
      var hgt = 250 + 90 * hash(i * 2.1);
      var g = c.createLinearGradient(0, 120, 0, 120 - hgt);
      g.addColorStop(0, 'rgba(150,80,235,' + (0.16 + 0.16 * flare) + ')');
      g.addColorStop(0.5, 'rgba(220,40,90,' + (0.08 + 0.1 * flare) + ')');
      g.addColorStop(1, 'rgba(80,40,200,0)');
      c.strokeStyle = g; c.lineWidth = 9 + 8 * hash(i * 3.3); c.lineCap = 'round';
      c.beginPath(); c.moveTo(baseX, 140);
      c.quadraticCurveTo(baseX + Math.sin(t * 2.2 + i * 1.3) * 44, 140 - hgt * 0.5, baseX + Math.sin(t * 1.6 + i) * 30, 140 - hgt);
      c.stroke();
    }
    c.restore();
    /* shoulders / coat collar (bottom) */
    var cg = c.createLinearGradient(0, 80, 0, 300);
    cg.addColorStop(0, '#1a123a'); cg.addColorStop(1, '#060410');
    c.fillStyle = cg;
    c.beginPath(); c.moveTo(-300, 320); c.quadraticCurveTo(-240, 120, -90, 86); c.lineTo(0, 150); c.lineTo(90, 86); c.quadraticCurveTo(240, 120, 300, 320); c.closePath(); c.fill();
    /* high coat collar */
    c.fillStyle = '#120b28';
    c.beginPath(); c.moveTo(-118, 150); c.lineTo(-96, 10); c.lineTo(-44, 96); c.lineTo(44, 96); c.lineTo(96, 10); c.lineTo(118, 150); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(154,91,255,0.5)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-96, 10); c.lineTo(-118, 150); c.stroke();
    c.beginPath(); c.moveTo(96, 10); c.lineTo(118, 150); c.stroke();
    /* neck */
    c.fillStyle = '#0e0922'; rrect(c, -34, 30, 68, 90, 16); c.fill();
    /* head */
    var hg = c.createRadialGradient(0, -40, 20, 0, -14, 150);
    hg.addColorStop(0, '#2a2052'); hg.addColorStop(0.62, '#161034'); hg.addColorStop(1, '#080514');
    c.fillStyle = hg; ell(c, 0, -28, 96, 114); c.fill();
    /* ears */
    c.fillStyle = '#140e2c'; ell(c, -98, -18, 14, 25); c.fill(); ell(c, 98, -18, 14, 25); c.fill();
    /* hair (swept back, framing forehead) */
    c.fillStyle = '#07050f';
    c.beginPath(); c.moveTo(-102, -40);
    c.quadraticCurveTo(-112, -128, -40, -150); c.quadraticCurveTo(0, -164, 44, -150);
    c.quadraticCurveTo(112, -130, 102, -40);
    c.quadraticCurveTo(92, -100, 62, -108); c.quadraticCurveTo(30, -92, 0, -104);
    c.quadraticCurveTo(-34, -92, -62, -108); c.quadraticCurveTo(-92, -100, -102, -40);
    c.closePath(); c.fill();
    /* hair rim light */
    c.strokeStyle = 'rgba(154,91,255,0.45)'; c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(-100, -44); c.quadraticCurveTo(-108, -126, -40, -149); c.stroke();
    c.strokeStyle = 'rgba(255,60,110,0.35)';
    c.beginPath(); c.moveTo(100, -44); c.quadraticCurveTo(108, -126, 44, -149); c.stroke();
    /* brows */
    c.strokeStyle = '#05040c'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-72, -66); c.lineTo(-22, -52); c.stroke();
    c.beginPath(); c.moveTo(72, -66); c.lineTo(22, -52); c.stroke();
    /* glasses */
    c.save();
    c.shadowColor = 'rgba(180,120,255,0.8)'; c.shadowBlur = 10;
    c.fillStyle = 'rgba(70,36,150,0.34)';
    rrect(c, -84, -50, 68, 52, 16); c.fill(); rrect(c, 16, -50, 68, 52, 16); c.fill();
    c.restore();
    c.strokeStyle = 'rgba(214,180,255,0.88)'; c.lineWidth = 5;
    rrect(c, -84, -50, 68, 52, 16); c.stroke(); rrect(c, 16, -50, 68, 52, 16); c.stroke();
    c.beginPath(); c.moveTo(-16, -28); c.lineTo(16, -28); c.stroke();
    c.beginPath(); c.moveTo(-84, -32); c.lineTo(-98, -30); c.stroke();
    c.beginPath(); c.moveTo(84, -32); c.lineTo(98, -30); c.stroke();
    /* glowing eyes */
    if (eye > 0) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      [-50, 50].forEach(function (ex) {
        var eg = c.createRadialGradient(ex, -24, 1, ex, -24, 34 + 16 * flare);
        eg.addColorStop(0, 'rgba(255,250,240,' + (0.98 * eye) + ')');
        eg.addColorStop(0.26, 'rgba(255,90,120,' + (0.95 * eye) + ')');
        eg.addColorStop(0.6, 'rgba(175,80,255,' + (0.6 * eye) + ')');
        eg.addColorStop(1, 'rgba(110,30,255,0)');
        c.fillStyle = eg; circle(c, ex, -24, 34 + 16 * flare); c.fill();
        /* bright slit pupil */
        var pg = c.createRadialGradient(ex, -24, 1, ex, -24, 15 * eye);
        pg.addColorStop(0, 'rgba(255,252,244,' + (0.98 * eye) + ')');
        pg.addColorStop(0.55, 'rgba(255,190,150,' + (0.9 * eye) + ')');
        pg.addColorStop(1, 'rgba(255,80,110,0)');
        c.fillStyle = pg; ell(c, ex, -24, 5 * eye + 1, 12 * eye + 1, 0); c.fill();
        c.fillStyle = 'rgba(255,248,236,' + (0.95 * eye) + ')'; ell(c, ex, -24, 2.2, 10 * eye, 0); c.fill();
        /* lens flare streak */
        c.strokeStyle = 'rgba(255,200,220,' + ((0.45 + 0.4 * flare) * eye) + ')'; c.lineWidth = 2.4;
        c.beginPath(); c.moveTo(ex - 30 - 16 * flare, -24); c.lineTo(ex + 30 + 16 * flare, -24); c.stroke();
      });
      c.restore();
    }
    /* nose shadow */
    c.strokeStyle = 'rgba(8,5,18,0.7)'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-4, -6); c.lineTo(-9, 26); c.lineTo(4, 30); c.stroke();
    /* mouth: neutral → dark smirk */
    c.strokeStyle = '#07050e'; c.lineWidth = 6;
    c.beginPath();
    if (mouth > 0.02) {
      c.moveTo(-34, 58); c.quadraticCurveTo(0, 58 + 16 * mouth, 38, 48 - 10 * mouth);
    } else {
      c.moveTo(-26, 58); c.quadraticCurveTo(0, 60, 26, 58);
    }
    c.stroke();
    if (mouth > 0.4) {
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-14, 61); c.quadraticCurveTo(6, 66, 26, 55); c.stroke();
    }
    /* floating rift shards */
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var sh = 0; sh < 4; sh++) {
      var sa = t * 0.8 + sh * TAU / 4;
      var sxp = Math.cos(sa) * (160 + sh * 14), syp = -70 + Math.sin(sa * 1.4 + sh) * 46;
      c.save(); c.translate(sxp, syp); c.rotate(sa * 1.7);
      c.fillStyle = 'rgba(160,90,255,' + (0.55 + 0.3 * flare) + ')'; c.shadowColor = '#9a5bff'; c.shadowBlur = 14;
      c.beginPath(); c.moveTo(0, -13); c.lineTo(7, 0); c.lineTo(0, 13); c.lineTo(-7, 0); c.closePath(); c.fill();
      c.restore();
    }
    c.restore();
    c.restore();
  }

  /* 플레이보이승훈 side-run (facing left), feet at (x, gy), s scale */
  function drawSeunghoonRun(c, x, gy, s, t, o) {
    o = o || {};
    c.save();
    c.translate(x, gy); c.scale(-s, s);   /* mirror → faces left */
    c.rotate(-0.16);
    var p = t * 15;
    var sw = Math.sin(p), sw2 = Math.sin(p + Math.PI);
    var SC = { skin: '#f2c9a2', pink: '#e83a7a', pinkD: '#a81f52', dark: '#241a3a', pants: '#f2f2f2', shoe: '#1c1c24', hair: '#1c1512', gold: '#ffd35a' };
    /* legs (white pants) */
    limb(c, -5, -60, -16 - sw * 17, -34, -14 - sw * 30, -6 + Math.abs(sw) * 6, 12, SC.pants);
    limb(c, 5, -60, 12 + sw2 * 17, -36, 10 + sw2 * 30, -4 + Math.abs(sw2) * 6, 12, SC.pants);
    c.fillStyle = SC.shoe;
    rrect(c, -24 - sw * 30, -10, 22, 11, 5); c.fill(); rrect(c, 0 + sw2 * 30, -8, 22, 11, 5); c.fill();
    /* back arm */
    limb(c, -10, -104, -16 + sw * 14, -84, -14 + sw * 24, -66, 10, SC.pinkD);
    /* torso: open pink jacket + dark tee */
    var g = c.createLinearGradient(0, -122, 0, -58);
    g.addColorStop(0, '#ff5a96'); g.addColorStop(1, '#c92863');
    c.fillStyle = g;
    rrect(c, -19, -122, 38, 66, 13); c.fill();
    c.fillStyle = SC.dark;
    c.beginPath(); c.moveTo(2, -122); c.lineTo(17, -122); c.lineTo(12, -66); c.lineTo(2, -66); c.closePath(); c.fill();
    c.fillStyle = SC.skin;   /* open collar V */
    c.beginPath(); c.moveTo(4, -122); c.lineTo(18, -122); c.lineTo(11, -98); c.closePath(); c.fill();
    /* gold chain */
    c.strokeStyle = SC.gold; c.lineWidth = 2.6; c.beginPath(); c.moveTo(2, -116); c.quadraticCurveTo(12, -100, 18, -112); c.stroke();
    c.fillStyle = SC.gold; circle(c, 10, -104, 2.6); c.fill();
    /* head */
    c.fillStyle = SC.skin; circle(c, 3, -140, 17); c.fill();
    /* spiky hair */
    c.fillStyle = SC.hair;
    c.beginPath(); c.moveTo(-16, -146);
    c.lineTo(-24, -158); c.lineTo(-12, -154); c.lineTo(-10, -166); c.lineTo(0, -155);
    c.lineTo(8, -168); c.lineTo(12, -152); c.lineTo(20, -150); c.lineTo(18, -136);
    c.quadraticCurveTo(2, -150, -16, -146); c.closePath(); c.fill();
    /* sunglasses */
    c.fillStyle = '#0c0b12'; rrect(c, -8, -147, 27, 11, 4); c.fill();
    c.fillStyle = 'rgba(160,230,255,0.85)'; c.beginPath(); c.moveTo(-4, -145); c.lineTo(4, -145); c.lineTo(-2, -139); c.lineTo(-10, -139); c.closePath(); c.fill();
    /* mouth: open shouting, on the front (left) side after mirroring */
    c.fillStyle = '#3a0a14'; ell(c, 10, -127, 5.5, 6.8, 0.12); c.fill();
    c.fillStyle = '#ff7a8a'; ell(c, 10, -124, 3, 2.4, 0.1); c.fill();
    /* front arm: pumping; when wave: raised pointing forward */
    if (o.point) {
      limb(c, 8, -108, 26, -118, 46, -128, 10, SC.pink);
      c.fillStyle = SC.skin; circle(c, 49, -130, 6.5); c.fill();
    } else {
      limb(c, 8, -106, 18 + sw2 * 16, -92, 26 + sw2 * 26, -78, 10, SC.pink);
      c.fillStyle = SC.skin; circle(c, 28 + sw2 * 26, -76, 6); c.fill();
    }
    c.restore();
    /* sweat + action lines (unmirrored space) */
    c.save();
    for (var i = 0; i < 3; i++) {
      var sp = (t * 2.6 + i * 0.37) % 1;
      c.fillStyle = 'rgba(150,225,255,' + (0.8 * (1 - sp)) + ')';
      ell(c, x + 26 + sp * 34, gy - 190 - i * 14 - sp * 20, 2.6, 4.6, -0.4); c.fill();
    }
    for (var k = 0; k < 5; k++) {
      var ly = gy - 40 - k * 26;
      c.strokeStyle = 'rgba(255,255,255,' + (0.16 + 0.1 * hash(k)) + ')'; c.lineWidth = 2.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x + 30 + hash(k * 2.1) * 20, ly); c.lineTo(x + 90 + hash(k * 3.1) * 50, ly); c.stroke();
    }
    c.restore();
  }

  /* 플레이보이승훈 front-facing party pose. feet at (x, gy), s scale. o: { t, jump (px), wave(0..1), hat(bool), mouth } */
  function drawSeunghoonParty(c, x, gy, s, t, o) {
    o = o || {};
    var jump = o.jump || 0;
    var SC = { skin: '#f2c9a2', pink: '#e83a7a', pinkD: '#a81f52', dark: '#241a3a', pants: '#f2f2f2', shoe: '#1c1c24', hair: '#1c1512', gold: '#ffd35a' };
    c.save();
    c.translate(x, gy - jump); c.scale(s, s);
    var wave = o.wave || 0;
    /* legs */
    var bounce = Math.sin(t * 6.2) * 4;
    limb(c, -11, -66, -14, -34, -15, -4 - bounce * 0.2, 13, SC.pants);
    limb(c, 11, -66, 14, -34, 15, -4 - bounce * 0.2, 13, SC.pants);
    c.fillStyle = SC.shoe; rrect(c, -26, -8, 24, 12, 5); c.fill(); rrect(c, 2, -8, 24, 12, 5); c.fill();
    /* torso: pink open jacket */
    var g = c.createLinearGradient(0, -136, 0, -60);
    g.addColorStop(0, '#ff5a96'); g.addColorStop(1, '#c92863');
    c.fillStyle = g; rrect(c, -24, -136, 48, 76, 14); c.fill();
    c.fillStyle = SC.dark; c.beginPath(); c.moveTo(-4, -136); c.lineTo(18, -136); c.lineTo(12, -64); c.lineTo(-2, -64); c.closePath(); c.fill();
    c.fillStyle = SC.skin; c.beginPath(); c.moveTo(0, -136); c.lineTo(19, -136); c.lineTo(10, -108); c.closePath(); c.fill();
    /* gold chain */
    c.strokeStyle = SC.gold; c.lineWidth = 3; c.beginPath(); c.moveTo(-6, -128); c.quadraticCurveTo(8, -106, 20, -124); c.stroke();
    c.fillStyle = SC.gold; circle(c, 8, -112, 3.4); c.fill();
    /* arms up in V (wave raises one higher) */
    var armSw = Math.sin(t * 6.2) * 0.16;
    limb(c, -20, -128, -40, -150 - armSw * 26, -52, -178 - armSw * 40, 12, SC.pinkD);
    limb(c, 20, -128, 40, -150 + armSw * 26, 52, -178 + armSw * 40, 12, SC.pink);
    c.fillStyle = SC.skin; circle(c, -53, -180 - armSw * 40, 8); c.fill(); circle(c, 53, -180 + armSw * 40, 8); c.fill();
    /* head */
    c.fillStyle = SC.skin; circle(c, 0, -154, 20); c.fill();
    /* hair spikes */
    c.fillStyle = SC.hair;
    c.beginPath(); c.moveTo(-20, -158);
    c.lineTo(-30, -172); c.lineTo(-16, -170); c.lineTo(-15, -186); c.lineTo(-3, -174);
    c.lineTo(4, -190); c.lineTo(11, -173); c.lineTo(22, -182); c.lineTo(20, -166); c.lineTo(28, -160);
    c.quadraticCurveTo(0, -176, -20, -158); c.closePath(); c.fill();
    /* sunglasses */
    c.fillStyle = '#0c0b12'; rrect(c, -19, -160, 18, 12, 5); c.fill(); rrect(c, 1, -160, 18, 12, 5); c.fill();
    c.fillRect(-3, -157, 6, 3);
    c.fillStyle = 'rgba(160,230,255,0.9)'; c.beginPath(); c.moveTo(-14, -158); c.lineTo(-5, -158); c.lineTo(-11, -150); c.lineTo(-20, -152); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(6, -158); c.lineTo(15, -158); c.lineTo(9, -150); c.lineTo(0, -152); c.closePath(); c.fill();
    /* big smile */
    c.fillStyle = '#3a0a14'; c.beginPath(); c.moveTo(-10, -141); c.quadraticCurveTo(0, -126, 10, -141); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-8, -140); c.quadraticCurveTo(0, -136, 8, -140); c.lineTo(7, -138); c.quadraticCurveTo(0, -134, -7, -138); c.closePath(); c.fill();
    /* party hat */
    if (o.hat) {
      c.save(); c.translate(-4, -176); c.rotate(-0.22);
      c.fillStyle = '#ffd35a'; c.beginPath(); c.moveTo(-15, 0); c.lineTo(0, -34); c.lineTo(15, 0); c.closePath(); c.fill();
      c.fillStyle = '#ff4f8f'; c.beginPath(); c.moveTo(-10, -10); c.lineTo(0, -34); c.lineTo(4, -22); c.lineTo(-6, -10); c.closePath(); c.fill();
      c.fillStyle = '#fff'; circle(c, 0, -35, 4.5); c.fill();
      c.restore();
    }
    c.restore();
  }

  /* fallen Dr. Dong, half-risen, looking up at the padding. (x, gy) = hip-ish ground anchor */
  function drawDongFallen(c, x, gy, s, t, o) {
    o = o || {};
    var look = o.look || 0;     /* 0 = face down, 1 = looking up at the padding */
    var smile = o.smile || 0;
    c.save();
    c.translate(x, gy); c.scale(s, s);
    /* ground shadow */
    c.fillStyle = 'rgba(20,10,30,0.45)'; ell(c, -10, 4, 128, 16, 0); c.fill();
    /* coat sprawled to the left */
    var cg = c.createLinearGradient(-120, -30, 30, 0);
    cg.addColorStop(0, '#150e2e'); cg.addColorStop(0.6, '#2a1f52'); cg.addColorStop(1, '#3a2c6a');
    c.fillStyle = cg;
    c.beginPath();
    c.moveTo(-124, 0); c.quadraticCurveTo(-110, -44, -54, -46); c.quadraticCurveTo(-18, -56, 20, -64);
    c.lineTo(40, -22); c.quadraticCurveTo(0, -6, -30, 0); c.closePath(); c.fill();
    /* coat folds */
    c.strokeStyle = 'rgba(10,6,24,0.6)'; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-96, -8); c.quadraticCurveTo(-90, -28, -60, -36); c.stroke();
    c.beginPath(); c.moveTo(-52, -4); c.quadraticCurveTo(-44, -24, -18, -36); c.stroke();
    /* rim light along the top of the coat (morning sun) */
    c.strokeStyle = 'rgba(255,214,130,0.6)'; c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(-122, -4); c.quadraticCurveTo(-108, -44, -54, -46); c.quadraticCurveTo(-18, -56, 20, -64); c.stroke();
    /* legs/boots far left (under coat) */
    c.fillStyle = '#0c0818'; rrect(c, -140, -16, 30, 16, 6); c.fill(); rrect(c, -134, -4, 34, 12, 5); c.fill();
    /* braced arm on the floor */
    limb(c, 30, -44, 54, -20, 70, -2, 13, '#241a4e');
    c.fillStyle = '#c7a6ff'; circle(c, 72, -2, 7); c.fill();
    /* torso propped up */
    c.save();
    c.translate(20, -34); c.rotate(lerp(0.8, 0.42, look));
    var tg = c.createLinearGradient(0, -70, 0, 10);
    tg.addColorStop(0, '#3a2c6a'); tg.addColorStop(1, '#1a1238');
    c.fillStyle = tg; rrect(c, -22, -62, 46, 72, 15); c.fill();
    c.strokeStyle = 'rgba(154,91,255,0.5)'; c.lineWidth = 2.6; rrect(c, -22, -62, 46, 72, 15); c.stroke();
    /* collar */
    c.fillStyle = '#241a4e'; c.beginPath(); c.moveTo(-16, -58); c.lineTo(-10, -76); c.lineTo(16, -74); c.lineTo(22, -56); c.closePath(); c.fill();
    /* neck */
    c.fillStyle = '#150e2c'; rrect(c, -12, -88, 26, 28, 8); c.fill();
    /* head */
    c.save();
    c.translate(0, -96); c.rotate(lerp(0.42, -0.5, look));
    c.fillStyle = '#2a2050'; circle(c, 0, -8, 21); c.fill();
    c.fillStyle = '#0a0718';
    c.beginPath(); c.moveTo(-22, -14); c.quadraticCurveTo(-20, -40, 4, -36); c.quadraticCurveTo(24, -36, 22, -10); c.quadraticCurveTo(10, -24, -6, -22); c.closePath(); c.fill();
    /* glasses catch the morning gold */
    c.strokeStyle = look > 0.4 ? 'rgba(255,224,150,0.95)' : 'rgba(170,140,230,0.7)'; c.lineWidth = 2.4;
    rrect(c, -15, -16, 13, 9, 3); c.stroke(); rrect(c, 2, -16, 13, 9, 3); c.stroke();
    if (look > 0.45) {
      c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,220,150,' + (0.85 * (look - 0.45) / 0.55) + ')'; c.shadowColor = '#ffd45a'; c.shadowBlur = 10;
      circle(c, -8.5, -11.5, 1.9); c.fill(); circle(c, 8.5, -11.5, 1.9); c.fill(); c.restore();
      /* gentle smile */
      c.strokeStyle = '#07050e'; c.lineWidth = 2.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-7, 5); c.quadraticCurveTo(0, 5 + 6 * smile, 9, 3 - 3 * smile); c.stroke();
    }
    c.restore();
    c.restore();
    c.restore();
  }

  /* =====================================================================
     OPENING — 5 CUTS
     ===================================================================== */
  /* Cut 0 (0–3.5s): 패딩 도난 사건 — twilight bench, glowing 패딩, hooded thief snatches it, Dr. Dong arrives too late */
  function openCut0(c, L, D) {
    var gy = VH * 0.655, benchX = CX + 22;
    var zoom = 1.05 - 0.05 * ease(L / D);
    var shk = 0;
    if (L > 3.05) shk = 4.2 * Math.exp(-(L - 3.05) * 6.5);
    else if (L > 2.1 && L < 2.95) shk = 1.1;
    var shx = (hash(L * 91.3) - 0.5) * shk * 2, shy = (hash(L * 57.7 + 3) - 0.5) * shk * 2;
    c.save();
    c.translate(CX + shx, VH * 0.52 + shy); c.scale(zoom, zoom); c.translate(-CX, -VH * 0.52);

    /* twilight sky */
    var sky = c.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, '#05030f'); sky.addColorStop(0.5, '#140b32'); sky.addColorStop(0.86, '#341852'); sky.addColorStop(1, '#562a62');
    c.fillStyle = sky; c.fillRect(-60, -60, VW + 120, VH + 120);
    drawStars(c, L, 44, VH * 0.46);
    drawMoon(c, VW * 0.8, VH * 0.115, 24, L);
    /* distant school */
    drawSemaHigh(c, CX, gy - VH * 0.02, VW * 1.12, VH * 0.17, { color: '#0e0922', win: '#ffcf7a', lit: 0.16, sign: '#9a7ce0', signAlpha: 0.55, t: L, glow: false });
    /* yard / ground */
    var gr = c.createLinearGradient(0, gy - VH * 0.02, 0, VH);
    gr.addColorStop(0, '#1c1438'); gr.addColorStop(0.3, '#120d28'); gr.addColorStop(1, '#05040c');
    c.fillStyle = gr; c.fillRect(-60, gy - VH * 0.02, VW + 120, VH);
    /* faint yard perspective lines */
    c.strokeStyle = 'rgba(120,90,200,0.07)'; c.lineWidth = 2;
    for (var li = 0; li < 6; li++) { c.beginPath(); c.moveTo(benchX - 60 + li * 24, gy - VH * 0.02); c.lineTo(benchX - 60 + li * 50 - 130, VH + 40); c.stroke(); }

    /* spotlight cone */
    var flick = 1;
    if (L > 3.0) flick = 0.5 + 0.5 * Math.abs(Math.sin((L - 3.0) * 21));
    if (L > 2.18 && L < 2.5) flick = 0.82 + 0.18 * Math.sin(L * 70);
    var spX = benchX - 2;
    c.save(); c.globalCompositeOperation = 'lighter';
    var cone = c.createLinearGradient(0, 0, 0, gy + 30);
    cone.addColorStop(0, 'rgba(255,236,190,' + (0.2 * flick) + ')'); cone.addColorStop(1, 'rgba(255,236,190,0.015)');
    c.fillStyle = cone;
    c.beginPath(); c.moveTo(spX - 16, -30); c.lineTo(spX + 26, -30); c.lineTo(spX + 150, gy + 26); c.lineTo(spX - 136, gy + 26); c.closePath(); c.fill();
    /* light pool */
    c.save(); c.translate(spX, gy - 4); c.scale(1, 0.42);
    var pool = c.createRadialGradient(0, 0, 6, 0, 0, 150);
    pool.addColorStop(0, 'rgba(255,232,170,' + (0.4 * flick) + ')'); pool.addColorStop(0.5, 'rgba(255,200,120,' + (0.13 * flick) + ')'); pool.addColorStop(1, 'rgba(255,200,120,0)');
    c.fillStyle = pool; circle(c, 0, 0, 150); c.fill(); c.restore();
    c.restore();

    /* bench */
    drawBench(c, benchX, gy);
    /* light motes */
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var mi = 0; mi < 14; mi++) {
      var my = gy - 20 - ((hash(mi * 3.7) * 230 + L * (10 + 16 * hash(mi))) % 240);
      var mx = spX + Math.sin(L * 0.9 + mi * 1.7) * (30 + 50 * hash(mi * 2.2));
      c.fillStyle = 'rgba(255,232,180,' + (0.35 * flick * (0.4 + 0.6 * hash(mi * 5.1))) + ')';
      circle(c, mx, my, 1 + 1.6 * hash(mi * 4.1)); c.fill();
    }
    c.restore();

    /* ---- thief & padding timeline ---- */
    var tIn0 = 0.42, tReach = 1.5, tGrab = 1.8, tRun = 2.12, tGone = 2.97;
    var stopX = benchX - 114;
    var thiefX, mode, carry = false;
    if (L < tReach) { thiefX = lerp(-64, stopX, easeOut(seg(L, tIn0, tReach))); mode = 'sneak'; }
    else if (L < tRun) { thiefX = stopX; mode = 'reach'; carry = L >= tGrab; }
    else { thiefX = stopX + (VW + 170) * Math.pow(seg(L, tRun, tGone), 1.55); mode = 'run'; carry = true; }

    var seatTop = gy - 68;
    var padX, padY, padAng, padA = 1, padS = 0.88;
    if (L < tGrab) {
      padX = benchX; padY = seatTop - 58 + Math.sin(L * 2.2) * 3.5; padAng = Math.sin(L * 1.3) * 0.03;
    } else if (carry && L < tRun) {
      var k = easeOut(seg(L, tGrab, tGrab + 0.16));
      padX = lerp(benchX, thiefX + 52, k); padY = lerp(seatTop - 58, gy - 104, k); padAng = -0.25 * k; padS = lerp(0.88, 1.0, k);
    } else if (carry) {
      padX = thiefX - 18; padY = gy - 96 + Math.sin(L * 19) * 5; padAng = -0.72 + Math.sin(L * 15) * 0.12; padS = 1.0;
    }

    /* thief behind the padding when close (draw thief, then padding in hand) */
    if (L >= tIn0 && L < tGone) {
      drawThief(c, thiefX, gy, 1.52, L + 0.6, mode, L);
    }

    /* the glowing 패딩 */
    if (L < tGone) {
      drawPadding(c, padX, padY, padS, { glow: 0.75 + 0.25 * Math.sin(L * 5) * flick, t: L, angle: padAng, alpha: padA });
      /* tiny sparkles on the jacket */
      c.save(); c.globalCompositeOperation = 'lighter';
      for (var si = 0; si < 5; si++) {
        var sa = L * 3 + si * 1.3;
        var sx = padX + Math.sin(sa * 0.9) * (44 + si * 4), sy = padY - 30 + Math.cos(sa * 1.1) * 38;
        var tw = Math.max(0, Math.sin(L * 6 + si * 2.2)) * (carry ? 0.4 : 1);
        c.strokeStyle = 'rgba(255,240,190,' + (0.8 * tw) + ')'; c.lineWidth = 2.2;
        c.beginPath(); c.moveTo(sx - 5 * tw, sy); c.lineTo(sx + 5 * tw, sy); c.moveTo(sx, sy - 5 * tw); c.lineTo(sx, sy + 5 * tw); c.stroke();
      }
      c.restore();
    }

    /* snatch flash */
    if (L >= tGrab && L < tGrab + 0.26) {
      var fk = seg(L, tGrab, tGrab + 0.26);
      c.save(); c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(255,236,190,' + (0.9 * (1 - fk)) + ')'; c.lineWidth = 5 * (1 - fk) + 1;
      c.beginPath(); c.arc(padX, padY, 30 + fk * 70, -0.9, 1.2); c.stroke();
      c.strokeStyle = 'rgba(255,120,150,' + (0.7 * (1 - fk)) + ')'; c.lineWidth = 3;
      c.beginPath(); c.arc(padX, padY, 18 + fk * 95, 2.2, 4.4); c.stroke();
      c.restore();
    }

    /* ---- Dr. Dong arrives a beat late ---- */
    if (L > 2.48) {
      var dk = easeOut(seg(L, 2.48, 3.02));
      var dongX = lerp(-70, benchX - 128, dk);
      var stopped = L >= 3.02;
      var walkBob = stopped ? 0 : Math.abs(Math.sin((L - 2.48) * 9)) * 4;
      drawDongSilhouette(c, dongX, gy - walkBob, 1.26, { t: L, trembling: stopped, eyes: stopped ? 0.65 : 0.25, rim: 'rgba(180,140,255,0.7)' });
      /* shadow under Dong */
    }

    /* darkness closing in after the theft */
    if (L > 2.3) {
      var dk2 = seg(L, 2.3, 3.3);
      var vg = c.createLinearGradient(0, 0, VW, 0);
      vg.addColorStop(0, 'rgba(4,2,10,' + (0.55 * dk2) + ')'); vg.addColorStop(0.35, 'rgba(4,2,10,0)'); vg.addColorStop(0.7, 'rgba(4,2,10,0)'); vg.addColorStop(1, 'rgba(4,2,10,' + (0.5 * dk2) + ')');
      c.fillStyle = vg; c.fillRect(0, 0, VW, VH);
    }
    if (L > 3.05) {
      var rv = c.createRadialGradient(CX, VH * 0.6, 60, CX, VH * 0.6, VH * 0.75);
      rv.addColorStop(0, 'rgba(120,0,20,0)'); rv.addColorStop(1, 'rgba(120,0,20,' + (0.4 * Math.exp(-(L - 3.05) * 2)) + ')');
      c.fillStyle = rv; c.fillRect(0, 0, VW, VH);
    }
    c.restore();
  }

  /* Cut 1 (3.5–6.5s): 찢어진 하늘 — wide shot of dark Sema High, night sky tears open in crimson & violet lightning */
  function openCut1(c, L, D) {
    var gy = VH * 0.775;
    var zoom = lerp(1.0, 1.19, ease(L / D));
    var riftY = VH * 0.325;
    c.save();
    c.translate(CX, riftY); c.scale(zoom, zoom); c.translate(-CX, -riftY);

    /* night sky */
    var sky = c.createLinearGradient(0, 0, 0, gy);
    sky.addColorStop(0, '#04020d'); sky.addColorStop(0.45, '#120a30'); sky.addColorStop(0.82, '#2c1048'); sky.addColorStop(1, '#4a1c58');
    c.fillStyle = sky; c.fillRect(-80, -80, VW + 160, VH + 160);
    drawStars(c, L, 60, VH * 0.62);
    /* drifting storm clouds */
    c.save();
    for (var ci = 0; ci < 6; ci++) {
      var cx2 = ((hash(ci * 3.1) * VW + L * (8 + 10 * hash(ci))) % (VW + 160)) - 80;
      var cy2 = VH * (0.08 + 0.5 * hash(ci * 7.3));
      c.fillStyle = 'rgba(22,12,48,' + (0.5 + 0.25 * hash(ci * 2.2)) + ')';
      ell(c, cx2, cy2, 80 + 50 * hash(ci * 5.1), 18 + 10 * hash(ci), 0); c.fill();
      ell(c, cx2 + 46, cy2 + 6, 60, 14, 0); c.fill();
    }
    c.restore();

    /* rift opening progress */
    var open = easeOut(seg(L, 0.12, 0.85));
    /* glow behind rift */
    var pulse = 0.75 + 0.25 * Math.sin(L * 9);
    c.save(); c.globalCompositeOperation = 'lighter';
    var rg = c.createRadialGradient(CX, riftY, 8, CX, riftY, 300);
    rg.addColorStop(0, 'rgba(255,150,190,' + (0.55 * open * pulse) + ')');
    rg.addColorStop(0.3, 'rgba(255,50,100,' + (0.32 * open * pulse) + ')');
    rg.addColorStop(0.65, 'rgba(150,60,255,' + (0.2 * open * pulse) + ')');
    rg.addColorStop(1, 'rgba(80,30,160,0)');
    c.fillStyle = rg; circle(c, CX, riftY, 300); c.fill();
    c.restore();

    /* the tear: jagged vertical crack with branches */
    if (open > 0.01) {
      var half = 14 + 142 * open, wob = 15 + 15 * open;
      function jagPath(len, seed, xoff) {
        var pts = [], n = 11;
        for (var i = 0; i <= n; i++) {
          var k = i / n;
          pts.push([CX + xoff + (hash(seed + i * 2.7) - 0.5) * wob * (0.4 + 0.6 * Math.sin(k * Math.PI)), riftY - len + 2 * len * k]);
        }
        return pts;
      }
      function strokeJag(pts, core, glow, lw) {
        c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
        for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
        c.shadowColor = glow; c.shadowBlur = 26; c.strokeStyle = core; c.lineWidth = lw; c.lineJoin = 'miter'; c.stroke();
      }
      /* branches first (violet) */
      c.save(); c.globalCompositeOperation = 'lighter';
      for (var b = 0; b < 5; b++) {
        var by = riftY - half + (b + 0.5) * (2 * half / 5);
        var dir = hash(b * 3.7 + 1) < 0.5 ? -1 : 1;
        var bl = (34 + 56 * hash(b * 5.1 + 2)) * open;
        c.beginPath(); c.moveTo(CX, by);
        var bpx = CX, bpy = by;
        for (var j = 1; j <= 4; j++) {
          bpx += dir * bl / 4 * (0.5 + hash(b * 7 + j) * 1.2);
          bpy += (hash(b * 11 + j * 3) - 0.5) * 22;
          c.lineTo(bpx, bpy);
        }
        c.shadowColor = '#a35bff'; c.shadowBlur = 16; c.strokeStyle = 'rgba(190,120,255,0.85)'; c.lineWidth = 2.2; c.stroke();
      }
      var pts = jagPath(half, 4.2, 0);
      /* outer violet, mid crimson, core white-pink */
      strokeJag(pts, 'rgba(140,60,250,0.85)', '#7a2cff', 10 + 4 * open);
      strokeJag(pts, 'rgba(255,45,90,0.96)', '#ff2d55', 5.5 + 3 * open);
      strokeJag(pts, 'rgba(255,228,236,0.96)', '#ff8aa4', 1.8 + 1.2 * open);
      /* horizontal glint inside rift */
      for (var g = 0; g < 3; g++) {
        var gy2 = riftY + (hash(g * 2.3 + L) - 0.5) * half * 1.4;
        var gw = (20 + 44 * hash(g * 4.1)) * open;
        c.strokeStyle = 'rgba(255,220,235,' + (0.5 * open) + ')'; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(CX - gw, gy2); c.lineTo(CX + gw * (0.6 + hash(g)), gy2 + (hash(g * 7) - 0.5) * 10); c.stroke();
      }
      c.restore();
    }

    /* lightning flashes */
    var flash = 0;
    var bolts = [[0.5, 0.32, 1], [1.52, 0.3, -1], [2.22, 0.28, 1], [2.72, 0.22, -1]];
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (var bi = 0; bi < bolts.length; bi++) {
      var bt = bolts[bi][0], bd = bolts[bi][1], bdir = bolts[bi][2];
      var ba = L - bt;
      if (ba >= 0 && ba < bd) {
        var k = 1 - ba / bd;
        var flick2 = 0.55 + 0.45 * Math.abs(Math.sin(ba * 55 + bi));
        var al = k * flick2;
        flash = Math.max(flash, al * 0.55);
        /* main bolt from rift toward the sky edge */
        c.shadowColor = '#ff4d7a'; c.shadowBlur = 24;
        c.strokeStyle = 'rgba(255,220,235,' + (0.95 * al) + ')'; c.lineWidth = 3.4;
        c.beginPath(); var lx = CX, ly = riftY - 20, dist = 0;
        for (var s2 = 0; s2 < 7; s2++) {
          dist += 26 + 14 * hash(bi * 13 + s2);
          lx += bdir * (24 + 46 * hash(bi * 17 + s2 * 3 + Math.floor(ba * 30)));
          ly -= 22 + 20 * hash(bi * 19 + s2 * 5);
          c.lineTo(lx + bdir * dist * 0.28, Math.max(-40, ly));
        }
        c.stroke();
        /* branches */
        c.strokeStyle = 'rgba(200,140,255,' + (0.8 * al) + ')'; c.lineWidth = 2;
        for (var bb = 0; bb < 3; bb++) {
          var sx0 = CX + bdir * (20 + bb * 22), sy0 = riftY - 30 - bb * 36;
          c.beginPath(); c.moveTo(sx0, sy0);
          c.lineTo(sx0 + bdir * (26 + 30 * hash(bb + bi * 7)), sy0 - 20);
          c.lineTo(sx0 + bdir * (46 + 40 * hash(bb * 3 + bi)), sy0 - 46);
          c.stroke();
        }
      }
    }
    c.restore();

    /* school + ground */
    drawSemaHigh(c, CX, gy, VW * 1.04, VH * 0.165, { color: '#0d0820', win: flash > 0.08 ? '#ffd0d8' : '#ffcf7a', lit: 0.14 + flash * 0.3, sign: '#c8b0ff', signAlpha: 0.85, glow: flash > 0.1, t: L, rim: 'rgba(200,150,255,0.35)' });
    var gr = c.createLinearGradient(0, gy, 0, VH + 60);
    gr.addColorStop(0, '#150e30'); gr.addColorStop(0.4, '#0a0718'); gr.addColorStop(1, '#030208');
    c.fillStyle = gr; c.fillRect(-80, gy, VW + 160, VH);
    /* crimson reflection on the ground */
    c.save(); c.globalCompositeOperation = 'lighter';
    var rfl = c.createLinearGradient(0, gy, 0, gy + 200);
    rfl.addColorStop(0, 'rgba(255,60,110,' + (0.22 * open) + ')'); rfl.addColorStop(1, 'rgba(255,60,110,0)');
    c.fillStyle = rfl; c.beginPath(); c.moveTo(CX - 30, gy); c.lineTo(CX + 30, gy); c.lineTo(CX + 150, gy + 200); c.lineTo(CX - 150, gy + 200); c.closePath(); c.fill();
    c.restore();

    /* heavy wind streaks */
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var wi = 0; wi < 26; wi++) {
      var wx = ((hash(wi * 3.3) * VW + L * (340 + 260 * hash(wi * 2.2))) % (VW + 200)) - 100;
      var wy = VH * (0.12 + 0.8 * hash(wi * 7.7)) + Math.sin(L * 4 + wi) * 14;
      var wl = 26 + 60 * hash(wi * 5.5);
      c.strokeStyle = 'rgba(200,180,255,' + (0.07 + 0.1 * hash(wi * 1.9)) + ')'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + wl, wy - wl * 0.26); c.stroke();
    }
    c.restore();

    /* sky flash */
    if (flash > 0.01) {
      c.fillStyle = 'rgba(255,190,220,' + (flash * 0.5) + ')'; c.fillRect(-80, -80, VW + 160, VH + 160);
    }
    c.restore();
  }

  /* Cut 2 (6.5–10.5s): 닥터 동의 선언 — silhouette snaps into glowing-eyed close-up with rising dark aura */
  function openCut2(c, L, D) {
    /* background */
    var bg = c.createRadialGradient(CX, VH * 0.44, 30, CX, VH * 0.44, VH * 0.7);
    bg.addColorStop(0, '#1c0a2a'); bg.addColorStop(0.45, '#0d071c'); bg.addColorStop(1, '#030208');
    c.fillStyle = bg; c.fillRect(0, 0, VW, VH);

    /* heartbeat pulse */
    var beats = [0.12, 0.62, 1.02, 1.7, 2.15, 2.6, 3.05, 3.5, 3.85];
    var pulse = 0;
    for (var i = 0; i < beats.length; i++) { var d = L - beats[i]; if (d >= 0 && d < 0.4) pulse = Math.max(pulse, Math.exp(-d * 9)); }
    /* crimson pulse vignette */
    var pv = c.createRadialGradient(CX, VH * 0.44, VH * 0.2, CX, VH * 0.44, VH * 0.62);
    pv.addColorStop(0, 'rgba(255,40,80,0)'); pv.addColorStop(1, 'rgba(200,20,60,' + (0.16 + 0.24 * pulse) + ')');
    c.fillStyle = pv; c.fillRect(0, 0, VW, VH);

    /* aura behind (always) */
    c.save(); c.globalCompositeOperation = 'lighter';
    var ag = c.createRadialGradient(CX, VH * 0.56, 20, CX, VH * 0.56, VH * 0.42);
    ag.addColorStop(0, 'rgba(154,91,255,' + (0.2 + 0.1 * pulse) + ')'); ag.addColorStop(0.5, 'rgba(255,45,85,' + (0.08 + 0.07 * pulse) + ')'); ag.addColorStop(1, 'rgba(60,20,120,0)');
    c.fillStyle = ag; circle(c, CX, VH * 0.56, VH * 0.42); c.fill();
    c.restore();

    /* embers rising */
    embers(c, L, 34, VH * 0.1, VH * 0.98, [[170, 110, 255], [255, 70, 110], [255, 190, 120]], 3);

    /* zoom: slow push-in (0–1.0) then SNAP to close-up (1.0–1.32) */
    var pre = ease(L / 1.0);
    var snap = easeOutExpo(seg(L, 1.0, 1.3));
    var shk = 0;
    if (L >= 1.0) shk = 7 * Math.exp(-(L - 1.0) * 6.5);
    if (L >= 2.25 && L < 2.4) shk = Math.max(shk, 2.2);
    var shx = (hash(L * 83.1) - 0.5) * shk * 2, shy = (hash(L * 49.3 + 2) - 0.5) * shk * 2;
    c.save();
    c.translate(shx, shy);

    var flare = c01(seg(L, 2.22, 2.4));
    var mouth = ease(seg(L, 2.3, 2.9));

    if (snap < 0.06) {
      /* medium silhouette shot */
      var sc = lerp(1.8, 2.04, pre);
      var silGy = VH * 0.835;
      /* dark ground glow ring */
      c.save(); c.globalCompositeOperation = 'lighter';
      var rg2 = c.createRadialGradient(CX, silGy + 6, 10, CX, silGy + 6, 170);
      rg2.addColorStop(0, 'rgba(154,91,255,' + (0.35 + 0.2 * pulse) + ')'); rg2.addColorStop(1, 'rgba(154,91,255,0)');
      c.fillStyle = rg2; c.save(); c.translate(CX, silGy + 6); c.scale(1, 0.3); c.translate(-CX, -(silGy + 6)); circle(c, CX, silGy + 6, 170); c.fill(); c.restore();
      c.restore();
      drawDongSilhouette(c, CX, silGy, sc, { t: L, trembling: false, eyes: 0.35 + 0.3 * pulse, aura: 1, rim: 'rgba(170,120,255,0.85)' });
    } else {
      /* snapping into close-up: cross-zoom between silhouette and the close-up face */
      var closeS = lerp(0.62, 1.0, snap) * 1.02 + 0.03 * pre;
      if (snap < 1) {
        var prevSc = lerp(2.04, 4.4, snap);
        c.save(); c.globalAlpha = 1 - snap;
        drawDongSilhouette(c, CX, VH * 0.835 + snap * 300, prevSc, { t: L, trembling: false, eyes: 0.8, rim: 'rgba(190,140,255,0.9)' });
        c.restore();
      }
      c.save(); c.globalAlpha = c01(snap * 1.6);
      drawDongClose(c, CX, VH * 0.42, closeS * 1.16, { t: L, flare: flare + 0.4 * pulse, mouth: mouth, eye: 0.25 + 0.75 * c01(snap * 1.4) });
      c.restore();
      /* white snap flash */
      if (L >= 1.0 && L < 1.26) {
        var fk = 1 - seg(L, 1.0, 1.26);
        c.save(); c.globalCompositeOperation = 'lighter';
        c.fillStyle = 'rgba(220,160,255,' + (0.55 * fk) + ')'; c.fillRect(0, 0, VW, VH);
        c.restore();
      }
    }
    c.restore();
  }

  /* Cut 3 (10.5–13.5s): 플레이보이승훈登场 — whip transition, urgent run-in, red warning lights flashing behind him */
  function openCut3(c, L, D) {
    /* background: dark school corridor washed in red warning light */
    var bg = c.createLinearGradient(0, 0, 0, VH);
    bg.addColorStop(0, '#0a0616'); bg.addColorStop(0.55, '#160a20'); bg.addColorStop(1, '#08040e');
    c.fillStyle = bg; c.fillRect(0, 0, VW, VH);
    /* rotating red beacon wash */
    var pulse = 0.5 + 0.5 * Math.sin(L * 11.5);
    var rg = c.createRadialGradient(CX, VH * 0.3, 20, CX, VH * 0.3, VH * 0.6);
    rg.addColorStop(0, 'rgba(255,40,60,' + (0.16 + 0.16 * pulse) + ')'); rg.addColorStop(1, 'rgba(120,0,20,0)');
    c.fillStyle = rg; c.fillRect(0, 0, VW, VH);

    /* corridor silhouettes: lockers on left, windows/doors on right */
    c.fillStyle = '#0b0718';
    c.fillRect(0, VH * 0.42, VW * 0.2, VH * 0.44);
    c.fillRect(VW * 0.82, VH * 0.38, VW * 0.18, VH * 0.48);
    c.strokeStyle = 'rgba(255,70,90,0.25)'; c.lineWidth = 1.5;
    for (var li = 0; li < 4; li++) { c.strokeRect(6, VH * 0.44 + li * VH * 0.1, VW * 0.16, VH * 0.08); }
    for (var wi = 0; wi < 3; wi++) { c.strokeRect(VW * 0.85, VH * 0.42 + wi * VH * 0.13, VW * 0.12, VH * 0.1); }

    /* two red warning beacons with rotating beams */
    var bxs = [VW * 0.16, VW * 0.86], by = VH * 0.2;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var bi = 0; bi < 2; bi++) {
      var bx = bxs[bi], ph = L * 6 + bi * Math.PI;
      /* rotating beam */
      c.save();
      c.translate(bx, by); c.rotate(ph);
      for (var r = 0; r < 2; r++) {
        var a0 = r * Math.PI;
        var bgr = c.createLinearGradient(0, 0, Math.cos(a0) * 280, Math.sin(a0) * 280);
        bgr.addColorStop(0, 'rgba(255,50,70,0.4)'); bgr.addColorStop(1, 'rgba(255,50,70,0)');
        c.fillStyle = bgr;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a0 - 0.16) * 290, Math.sin(a0 - 0.16) * 290); c.lineTo(Math.cos(a0 + 0.16) * 290, Math.sin(a0 + 0.16) * 290); c.closePath(); c.fill();
      }
      c.restore();
      /* lamp */
      c.shadowColor = '#ff2d55'; c.shadowBlur = 30;
      c.fillStyle = 'rgba(255,80,100,' + (0.7 + 0.3 * Math.abs(Math.sin(ph))) + ')';
      circle(c, bx, by, 11); c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#1a0a14'; rrect(c, bx - 14, by + 8, 28, 8, 3); c.fill();
    }
    c.restore();

    /* floor */
    var fl = c.createLinearGradient(0, VH * 0.84, 0, VH);
    fl.addColorStop(0, 'rgba(60,10,20,' + (0.35 + 0.2 * pulse) + ')'); fl.addColorStop(1, 'rgba(6,3,12,0.9)');
    c.fillStyle = fl; c.fillRect(0, VH * 0.84, VW, VH * 0.16);

    /* WARNING chevron strip (subtle) */
    c.save();
    c.globalAlpha = 0.16 + 0.1 * pulse;
    c.fillStyle = '#ff2d55';
    for (var hi = 0; hi < 7; hi++) {
      var hy = VH * 0.56 + hi * 16;
      c.beginPath(); c.moveTo(VW * 0.06, hy); c.lineTo(VW * 0.12, hy + 8); c.lineTo(VW * 0.12, hy + 14); c.lineTo(VW * 0.06, hy + 6); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(VW * 0.94, hy); c.lineTo(VW * 0.88, hy + 8); c.lineTo(VW * 0.88, hy + 14); c.lineTo(VW * 0.94, hy + 6); c.closePath(); c.fill();
    }
    c.restore();

    /* whip transition: scene slides in from the right + speed streaks */
    var wk = seg(L, 0, 0.3);
    var wOff = (1 - easeOut(wk)) * 190;
    var wShake = (1 - wk) * 6;
    var shx = (hash(L * 71.3) - 0.5) * wShake * 2, shy = (hash(L * 37.9) - 0.5) * wShake * 2;
    c.save();
    c.translate(wOff + shx, shy);

    /* 승훈 runs in from the right */
    var runIn = easeOut(seg(L, 0.08, 0.52));
    var sx = lerp(VW + 90, CX + 14, runIn);
    var line2 = L >= 1.65;
    var pointK = ease(seg(L, 1.6, 1.78));
    var bob = Math.abs(Math.sin(L * 15)) * 9;
    /* red floor shadow */
    c.fillStyle = 'rgba(0,0,0,0.5)'; ell(c, sx + 4, VH * 0.845, 60, 12, 0); c.fill();
    drawSeunghoonRun(c, sx, VH * 0.84 - bob, 2.35, L, { point: pointK > 0.5 });
    /* warning flash ring behind him when shouting the 2nd line */
    if (L >= 1.65 && L < 2.0) {
      var fk = 1 - seg(L, 1.65, 2.0);
      c.save(); c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(255,70,90,' + (0.7 * fk) + ')'; c.lineWidth = 6 * fk + 1;
      c.beginPath(); c.arc(sx - 6, VH * 0.62, 60 + (1 - fk) * 160, 0, TAU); c.stroke();
      c.restore();
    }
    c.restore();

    /* whip speed lines (white/red) */
    if (wk < 1) {
      c.save(); c.globalCompositeOperation = 'lighter';
      for (var wl = 0; wl < 16; wl++) {
        var ly = hash(wl * 3.1) * VH, ll = 120 + 260 * hash(wl * 5.7);
        c.strokeStyle = (wl % 3 === 0 ? 'rgba(255,80,100,' : 'rgba(255,255,255,') + ((1 - wk) * (0.25 + 0.3 * hash(wl))) + ')';
        c.lineWidth = 1.5 + 2.5 * hash(wl * 2.2);
        var lx = VW - ((L * 4200 + hash(wl * 9.1) * VW) % (VW + 300)) + 80;
        c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx + ll, ly); c.stroke();
      }
      c.restore();
    }
    /* red alarm flash on the 2nd line */
    if (L >= 1.65 && L < 1.9) {
      c.fillStyle = 'rgba(255,40,60,' + (0.2 * (1 - seg(L, 1.65, 1.9))) + ')'; c.fillRect(0, 0, VW, VH);
    }
    /* subtle scanlines */
    c.save(); c.globalAlpha = 0.05; c.fillStyle = '#000';
    for (var sy2 = 0; sy2 < VH; sy2 += 4) c.fillRect(0, sy2, VW, 2);
    c.restore();
  }

  /* Cut 4 (13.5–15.5s): 타이틀 쾅! — black flash → crimson-gold spark burst revealing 《동스데이: 오픈월드 RPG》 → fade to title */
  function openCut4(c, L, D) {
    c.fillStyle = '#080208'; c.fillRect(0, 0, VW, VH);
    if (L < TITLE_AT) return;
    var a = L - TITLE_AT;
    drawFinaleBurst(c, a, [[255, 90, 110], [255, 212, 90], [255, 240, 180]], 112, 560, 1.5, 0);
  }

  /* shared golden spark finale backdrop */
  function drawFinaleBurst(c, a, colors, n, speed, life, seed) {
    var cy = VH * 0.46;
    var glow = c.createRadialGradient(CX, cy, 10, CX, cy, Math.max(VW, VH) * 0.62);
    glow.addColorStop(0, 'rgba(255,100,120,' + (0.66 * Math.exp(-a * 1.7) + 0.26) + ')');
    glow.addColorStop(0.35, 'rgba(170,30,50,' + (0.46 * Math.exp(-a * 1.4) + 0.16) + ')');
    glow.addColorStop(1, 'rgba(8,2,8,0)');
    c.fillStyle = glow; c.fillRect(0, 0, VW, VH);
    drawRays(c, CX, cy, a * 0.42, 18, [255, 190, 90], Math.max(VW, VH) * 0.8, 0.17);
    /* shockwave ring */
    var rk = c01(a / 0.55);
    if (rk < 1) {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(255,220,140,' + (0.9 * (1 - rk)) + ')'; c.lineWidth = 11 * (1 - rk) + 1;
      circle(c, CX, cy, 18 + rk * Math.max(VW, VH) * 0.62); c.stroke();
      c.strokeStyle = 'rgba(255,80,110,' + (0.6 * (1 - rk)) + ')'; c.lineWidth = 5 * (1 - rk) + 1;
      circle(c, CX, cy, 10 + rk * Math.max(VW, VH) * 0.5); c.stroke();
      c.restore();
    }
    sparkBurst(c, CX, cy, a, n, speed, life, colors, 0.85, seed);
    sparkBurst(c, CX, cy, a - 0.3, Math.floor(n * 0.6), speed * 0.8, life, colors, 0.8, seed + 37);
    sparkBurst(c, CX, cy, a - 0.62, Math.floor(n * 0.45), speed * 0.65, life, colors, 0.75, seed + 71);
    embers(c, a + 3, 60, VH * 0.05, VH, [[255, 212, 90], [255, 110, 130], [255, 236, 170]], seed + 5);
    /* impact flash */
    var fl = Math.max(0, 1 - a / 0.2);
    if (fl > 0) { c.fillStyle = 'rgba(255,244,224,' + (fl * 0.9) + ')'; c.fillRect(0, 0, VW, VH); }
    /* darken center a touch so the title reads */
    c.fillStyle = 'rgba(8,2,8,' + (0.24 * c01(a / 0.6)) + ')'; c.fillRect(0, 0, VW, VH);
  }

  /* =====================================================================
     ENDING — 4 CUTS
     ===================================================================== */
  /* Ending Cut 1 (0–3s): 걷히는 균열 — violet-red dimensional cracks shatter into bright warm morning sunlight over Sema High */
  function endCut0(c, L, D) {
    var gy = VH * 0.69;
    var k = ease(seg(L, 0.3, 2.0));       /* dawn transition 0..1 */
    var zoom = lerp(1.0, 1.06, ease(L / D));
    c.save();
    c.translate(CX, VH * 0.42); c.scale(zoom, zoom); c.translate(-CX, -VH * 0.42);

    /* sky interpolation: dark violet dawn → bright warm morning */
    var top = mixc([20, 9, 42], [48, 104, 200], k);
    var mid = mixc([66, 24, 88], [150, 200, 242], k);
    var hor = mixc([128, 44, 92], [255, 216, 146], k);
    var sky = c.createLinearGradient(0, 0, 0, gy + 30);
    sky.addColorStop(0, rgba(top, 1)); sky.addColorStop(0.55, rgba(mid, 1)); sky.addColorStop(1, rgba(hor, 1));
    c.fillStyle = sky; c.fillRect(-60, -60, VW + 120, VH + 120);
    if (k < 0.9) drawStars(c, L, 50, VH * 0.5);   /* stars fade out */

    /* sun rising behind the school */
    var sunY = lerp(gy + 26, VH * 0.45, easeOut(seg(L, 0.45, 2.2)));
    var sunX = CX + 96;
    c.save(); c.globalCompositeOperation = 'lighter';
    var sg = c.createRadialGradient(sunX, sunY, 8, sunX, sunY, 320);
    sg.addColorStop(0, 'rgba(255,244,200,' + (0.85 * k) + ')');
    sg.addColorStop(0.25, 'rgba(255,214,120,' + (0.55 * k) + ')');
    sg.addColorStop(0.6, 'rgba(255,170,110,' + (0.22 * k) + ')');
    sg.addColorStop(1, 'rgba(255,170,110,0)');
    c.fillStyle = sg; circle(c, sunX, sunY, 320); c.fill();
    c.restore();
    drawRays(c, sunX, sunY, L * 0.12, 16, [255, 232, 160], Math.max(VW, VH) * 0.85, 0.11 * k);
    c.fillStyle = 'rgba(255,250,228,' + (0.95 * k) + ')'; circle(c, sunX, sunY, 62); c.fill();

    /* warm clouds tinted pink/gold */
    for (var ci = 0; ci < 5; ci++) {
      var cx2 = ((hash(ci * 4.1) * VW + L * (5 + 7 * hash(ci))) % (VW + 180)) - 90;
      var cy2 = VH * (0.14 + 0.34 * hash(ci * 3.3));
      c.fillStyle = 'rgba(' + Math.round(lerp(120, 255, k)) + ',' + Math.round(lerp(80, 214, k)) + ',' + Math.round(lerp(150, 190, k)) + ',' + (0.28 + 0.2 * k) + ')';
      ell(c, cx2, cy2, 70 + 40 * hash(ci * 2.7), 14 + 8 * hash(ci), 0); c.fill();
      ell(c, cx2 + 40, cy2 + 6, 52, 12, 0); c.fill();
    }

    /* the dimensional crack network (violet-red) that shatters at ~0.5s */
    if (L < 1.5) {
      var ck = L - 0.5;
      var rcX = CX - 6, rcY = VH * 0.26;
      if (ck < 0) {
        /* cracks pulsing, about to break */
        var op = c01(L / 0.25) * (0.75 + 0.25 * Math.sin(L * 30));
        c.save(); c.globalCompositeOperation = 'lighter';
        var jg = c.createRadialGradient(rcX, rcY, 6, rcX, rcY, 230);
        jg.addColorStop(0, 'rgba(255,120,170,' + (0.5 * op) + ')'); jg.addColorStop(0.4, 'rgba(180,60,255,' + (0.35 * op) + ')'); jg.addColorStop(1, 'rgba(90,30,160,0)');
        c.fillStyle = jg; circle(c, rcX, rcY, 230); c.fill();
        /* dark rift void */
        c.fillStyle = 'rgba(12,4,28,' + (0.8 * op) + ')';
        c.beginPath(); c.ellipse(rcX, rcY, 34, 86, 0.12, 0, TAU); c.fill();
        c.shadowColor = '#ff2d55'; c.shadowBlur = 22;
        for (var i = 0; i < 9; i++) {
          var ang = i * TAU / 9 + 0.3, len = 130 + 90 * hash(i * 3.1);
          c.beginPath(); c.moveTo(rcX, rcY);
          var px = rcX, py = rcY;
          for (var s = 1; s <= 4; s++) {
            px += Math.cos(ang + (hash(i * 7 + s) - 0.5) * 0.9) * len / 4;
            py += Math.sin(ang + (hash(i * 11 + s) - 0.5) * 0.9) * len / 4;
            c.lineTo(px, py);
          }
          c.strokeStyle = i % 2 ? 'rgba(255,70,110,' + (0.85 * op) + ')' : 'rgba(180,100,255,' + (0.85 * op) + ')';
          c.lineWidth = 2.6 + 1.6 * hash(i); c.lineJoin = 'miter'; c.stroke();
        }
        c.restore();
        /* pre-shatter glow flash */
        if (L > 0.4) { c.fillStyle = 'rgba(255,230,240,' + (0.28 * seg(L, 0.4, 0.5)) + ')'; c.fillRect(-60, -60, VW + 120, VH + 120); }
      } else {
        /* shatter: triangular shards fly outward & fall, glowing edges */
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (var sh = 0; sh < 20; sh++) {
          var sa = hash(sh * 2.3 + 1) * TAU, sr = (40 + 150 * hash(sh * 5.7)) * easeOut(c01(ck / 1.0));
          var sx2 = rcX + Math.cos(sa) * sr, sy2 = rcY + Math.sin(sa) * sr * 0.8 + ck * ck * 70;
          var rot = ck * (3 + 6 * hash(sh * 3.1)) * (hash(sh) < 0.5 ? -1 : 1);
          var sz = (10 + 20 * hash(sh * 7.3)) * (1 - ck * 0.35);
          var al = c01(1 - ck / 0.95);
          c.save(); c.translate(sx2, sy2); c.rotate(rot);
          c.fillStyle = sh % 3 === 0 ? 'rgba(255,90,120,' + (0.5 * al) + ')' : 'rgba(140,70,255,' + (0.45 * al) + ')';
          c.strokeStyle = 'rgba(255,220,235,' + (0.9 * al) + ')'; c.lineWidth = 2;
          c.shadowColor = '#ff5a8a'; c.shadowBlur = 14;
          c.beginPath(); c.moveTo(-sz, sz * 0.4); c.lineTo(sz * 0.2, -sz); c.lineTo(sz, sz * 0.6); c.closePath(); c.fill(); c.stroke();
          c.restore();
        }
        c.restore();
        /* white burst flash at shatter */
        var fk = 1 - seg(L, 0.5, 0.78);
        if (fk > 0) { c.fillStyle = 'rgba(255,248,236,' + (0.85 * fk) + ')'; c.fillRect(-60, -60, VW + 120, VH + 120); }
        /* receding violet shadow overlay */
        if (ck < 1) { c.fillStyle = 'rgba(30,8,54,' + (0.5 * (1 - ck)) + ')'; c.fillRect(-60, -60, VW + 120, VH + 120); }
      }
    }

    /* Sema High silhouette in morning light */
    var bodyC = mixc([22, 14, 46], [62, 44, 86], k);
    drawSemaHigh(c, CX - 14, gy, VW * 1.02, VH * 0.165, { color: rgba(bodyC, 1), win: '#ffe2a0', winDark: 'rgba(18,10,40,0.6)', lit: 0.22 + 0.12 * k, sign: 'rgba(255,236,180,' + (0.6 + 0.35 * k) + ')', glow: k > 0.5, t: L, trees: true, treeColor: rgba(mixc([10, 6, 24], [26, 44, 40], k), 1), rim: 'rgba(255,214,140,' + (0.35 * k) + ')', fence: true, fenceColor: 'rgba(30,20,60,0.9)' });

    /* warm field */
    var gr = c.createLinearGradient(0, gy, 0, VH + 60);
    gr.addColorStop(0, rgba(mixc([30, 18, 60], [112, 96, 70], k), 1));
    gr.addColorStop(0.35, rgba(mixc([20, 12, 44], [58, 78, 54], k), 1));
    gr.addColorStop(1, rgba(mixc([8, 5, 20], [22, 26, 30], k), 1));
    c.fillStyle = gr; c.fillRect(-60, gy, VW + 120, VH);
    /* sunlight streak on ground */
    c.save(); c.globalCompositeOperation = 'lighter';
    var lg = c.createLinearGradient(sunX, gy, sunX, gy + 220);
    lg.addColorStop(0, 'rgba(255,224,150,' + (0.3 * k) + ')'); lg.addColorStop(1, 'rgba(255,224,150,0)');
    c.fillStyle = lg; c.beginPath(); c.moveTo(sunX - 50, gy); c.lineTo(sunX + 50, gy); c.lineTo(sunX + 210, gy + 220); c.lineTo(sunX - 210, gy + 220); c.closePath(); c.fill();
    c.restore();

    /* birds */
    if (L > 0.9) {
      c.strokeStyle = 'rgba(50,40,70,' + (0.7 * seg(L, 0.9, 1.4)) + ')'; c.lineWidth = 2.2; c.lineCap = 'round';
      for (var b = 0; b < 5; b++) {
        var bx = ((L - 0.9) * (60 + b * 14) + b * 52) % (VW + 80) - 40;
        var byy = VH * (0.16 + 0.08 * hash(b * 3.7)) + Math.sin(L * 2 + b) * 8;
        var fl2 = Math.sin(L * 9 + b * 2) * 5;
        c.beginPath(); c.moveTo(bx - 9, byy + fl2); c.lineTo(bx, byy); c.lineTo(bx + 9, byy + fl2); c.stroke();
      }
    }
    /* golden light motes */
    embers(c, L + 2, 26, VH * 0.3, VH, [[255, 236, 170], [255, 210, 120], [255, 250, 230]], 7);
    c.restore();
  }

  /* Ending Cut 2 (3–7.5s): 되찾은 패딩 & 닥터 동의 인정 */
  function endCut1(c, L, D) {
    /* morning sky backdrop */
    var sky = c.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#4a86d0'); sky.addColorStop(0.4, '#9cc4ea'); sky.addColorStop(0.68, '#ffd9a6'); sky.addColorStop(1, '#f0a878');
    c.fillStyle = sky; c.fillRect(0, 0, VW, VH);
    /* soft sun off-center */
    c.save(); c.globalCompositeOperation = 'lighter';
    var sg = c.createRadialGradient(VW * 0.82, VH * 0.16, 10, VW * 0.82, VH * 0.16, 300);
    sg.addColorStop(0, 'rgba(255,244,200,0.9)'); sg.addColorStop(0.3, 'rgba(255,214,130,0.45)'); sg.addColorStop(1, 'rgba(255,214,130,0)');
    c.fillStyle = sg; circle(c, VW * 0.82, VH * 0.16, 300); c.fill();
    c.restore();
    drawRays(c, VW * 0.82, VH * 0.16, L * 0.1, 12, [255, 236, 170], VW * 1.2, 0.12);

    /* faint school silhouette far away */
    drawSemaHigh(c, CX - 30, VH * 0.705, VW * 0.9, VH * 0.1, { color: 'rgba(96,84,130,0.5)', win: 'rgba(255,236,180,0.6)', lit: 0.2, sign: 'rgba(255,236,190,0.55)', signAlpha: 0.6, t: L, glow: false, fence: false });

    /* warm ground */
    var gr = c.createLinearGradient(0, VH * 0.69, 0, VH);
    gr.addColorStop(0, '#b98a6a'); gr.addColorStop(0.3, '#7c6458'); gr.addColorStop(1, '#2a2030');
    c.fillStyle = gr; c.fillRect(0, VH * 0.69, VW, VH * 0.31);
    /* glowing floor line */
    c.fillStyle = 'rgba(255,226,160,0.35)'; c.fillRect(0, VH * 0.69, VW, 2);

    /* ---- mythic 분실된 패딩 floating in a golden spotlight ---- */
    var padX = CX, padY = VH * 0.31 + Math.sin(L * 1.5) * 7;
    /* golden spotlight rays */
    drawRays(c, padX, padY, L * 0.35, 14, [255, 224, 140], VH * 0.55, 0.2);
    c.save(); c.globalCompositeOperation = 'lighter';
    var spg = c.createRadialGradient(padX, padY, 10, padX, padY, 250);
    spg.addColorStop(0, 'rgba(255,244,200,' + (0.75 + 0.1 * Math.sin(L * 4)) + ')');
    spg.addColorStop(0.35, 'rgba(255,212,110,0.42)');
    spg.addColorStop(1, 'rgba(255,190,90,0)');
    c.fillStyle = spg; circle(c, padX, padY, 250); c.fill();
    /* light pillar from sky */
    var pil = c.createLinearGradient(0, 0, 0, VH * 0.69);
    pil.addColorStop(0, 'rgba(255,240,190,0.42)'); pil.addColorStop(1, 'rgba(255,240,190,0.02)');
    c.fillStyle = pil;
    c.beginPath(); c.moveTo(padX - 18, -20); c.lineTo(padX + 22, -20); c.lineTo(padX + 170, VH * 0.69); c.lineTo(padX - 170, VH * 0.69); c.closePath(); c.fill();
    c.restore();

    drawPadding(c, padX, padY, 1.95, { mythic: true, glow: 1, t: L, angle: Math.sin(L * 0.9) * 0.06 });

    /* orbiting sparkles */
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 12; i++) {
      var a2 = L * 1.1 + i * TAU / 12;
      var rx = padX + Math.cos(a2) * (120 + 16 * hash(i));
      var ry = padY + Math.sin(a2 * 1.3 + i) * 86;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(L * 4.5 + i * 1.9));
      c.fillStyle = 'rgba(255,240,190,' + (0.85 * tw) + ')';
      c.shadowColor = '#ffd45a'; c.shadowBlur = 10;
      starPath(c, rx, ry, 5 + 4 * tw, 1.6, 4); c.fill();
    }
    c.restore();

    /* item name tag */
    c.save();
    c.font = '800 13px "Pretendard","Noto Sans CJK KR",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    var tagW = 172, tagY = padY + 130;
    c.fillStyle = 'rgba(30,8,14,0.66)'; rrect(c, padX - tagW / 2, tagY - 13, tagW, 26, 13); c.fill();
    c.strokeStyle = 'rgba(255,212,90,0.85)'; c.lineWidth = 1.5; rrect(c, padX - tagW / 2, tagY - 13, tagW, 26, 13); c.stroke();
    c.fillStyle = '#ffe08a'; c.shadowColor = '#ff9a4a'; c.shadowBlur = 8;
    c.fillText('[신화] 분실된 패딩', padX + 1, tagY + 1);
    c.restore();

    /* ---- fallen Dr. Dong slowly looks up ---- */
    var look = ease(seg(L, 0.35, 1.45));
    var smile = ease(seg(L, 2.5, 3.1));
    drawDongFallen(c, CX - 62, VH * 0.80, 1.24, L, { look: look, smile: smile });

    /* drifting dust motes */
    embers(c, L + 1, 20, VH * 0.2, VH, [[255, 240, 200], [255, 220, 150]], 11);
  }

  /* Ending Cut 3 (7.5–11.5s): 승훈의 승리 파티 — bursts in with party lights, confetti & fireworks */
  function endCut2(c, L, D) {
    /* festive backdrop */
    var bg = c.createLinearGradient(0, 0, 0, VH);
    bg.addColorStop(0, '#180a34'); bg.addColorStop(0.5, '#3a1260'); bg.addColorStop(1, '#5c1a56');
    c.fillStyle = bg; c.fillRect(0, 0, VW, VH);

    /* rotating colored party beams */
    var cols = [[255, 79, 163], [79, 224, 255], [255, 225, 79], [125, 255, 106], [255, 138, 60], [180, 107, 255]];
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 6; i++) {
      var ax = [0, VW, 0, VW, VW * 0.5, VW * 0.5][i], ay = [VH * 0.1, VH * 0.1, VH * 0.3, VH * 0.3, -10, -10][i];
      var ang = Math.PI / 2 + Math.sin(L * 1.5 + i * 1.1) * 0.7;
      var len = VH * 0.95;
      var g = c.createLinearGradient(ax, ay, ax + Math.cos(ang) * len, ay + Math.sin(ang) * len);
      g.addColorStop(0, rgba(cols[i], 0.42)); g.addColorStop(1, rgba(cols[i], 0));
      c.fillStyle = g;
      c.beginPath(); c.moveTo(ax, ay);
      c.lineTo(ax + Math.cos(ang - 0.09) * len, ay + Math.sin(ang - 0.09) * len);
      c.lineTo(ax + Math.cos(ang + 0.09) * len, ay + Math.sin(ang + 0.09) * len);
      c.closePath(); c.fill();
    }
    c.restore();

    /* string of party bulbs across the top */
    c.strokeStyle = 'rgba(20,10,30,0.8)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, VH * 0.05); c.quadraticCurveTo(CX, VH * 0.11, VW, VH * 0.05); c.stroke();
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var b = 0; b < 11; b++) {
      var bx = (b + 0.5) * VW / 11;
      var by = VH * 0.05 + Math.sin((b + 0.5) / 11 * Math.PI) * (VH * 0.06);
      var on = 0.5 + 0.5 * Math.sin(L * 7 + b * 1.3);
      c.fillStyle = rgba(cols[b % 6], 0.5 + 0.5 * on); c.shadowColor = rgba(cols[b % 6], 1); c.shadowBlur = 14;
      circle(c, bx, by + 6, 4.5); c.fill();
    }
    c.restore();

    /* fireworks behind */
    var fws = [[0.38, VW * 0.2, VH * 0.22, 0], [1.18, VW * 0.82, VH * 0.18, 2], [1.98, VW * 0.26, VH * 0.14, 4], [2.78, VW * 0.76, VH * 0.24, 1]];
    for (var f = 0; f < fws.length; f++) firework(c, L, fws[f][1], fws[f][2], fws[f][0], cols[fws[f][3]]);

    /* bokeh */
    c.save(); c.globalCompositeOperation = 'lighter';
    for (var bk = 0; bk < 12; bk++) {
      var bx2 = hash(bk * 3.1) * VW, by2 = hash(bk * 5.7) * VH * 0.8;
      var br = 18 + 26 * hash(bk * 2.2);
      c.fillStyle = rgba(cols[bk % 6], 0.06 + 0.05 * Math.sin(L * 2 + bk));
      circle(c, bx2 + Math.sin(L * 0.7 + bk) * 16, by2, br); c.fill();
    }
    c.restore();

    /* confetti */
    for (var cf = 0; cf < 80; cf++) {
      var cx2 = (hash(cf * 3.3) * VW + Math.sin(L * 2.2 + cf * 1.7) * 22 + VW) % VW;
      var cy2 = ((hash(cf * 7.1) * (VH + 80) + L * (110 + 130 * hash(cf * 2.1))) % (VH + 80)) - 40;
      var rot = L * (2.5 + 5 * hash(cf * 4.3)) + cf;
      var flip = Math.cos(L * (3 + 3 * hash(cf * 6.1)) + cf);
      c.save(); c.translate(cx2, cy2); c.rotate(rot);
      c.fillStyle = rgba(cols[cf % 6].map(function (v, ix) { return ix === 0 ? Math.min(255, v) : v; }), 0.9);
      c.fillRect(-4, -6 * Math.abs(flip) - 1, 8, 12 * Math.abs(flip) + 2);
      c.restore();
    }

    /* 승훈 burst-in jump */
    var pop = backOut(seg(L, 0.02, 0.42));
    var jump = Math.abs(Math.sin(L * 6.2)) * 26 + (1 - easeOut(seg(L, 0, 0.35))) * 90;
    var wave = seg(L, 1.85, 2.2);
    c.fillStyle = 'rgba(10,0,20,0.45)'; ell(c, CX, VH * 0.845, 78, 15, 0); c.fill();
    drawSeunghoonParty(c, CX, VH * 0.845, 2.5 * pop, L, { jump: jump, wave: wave, hat: true });

    /* sparkling glint on the sunglasses */
    c.save(); c.globalCompositeOperation = 'lighter';
    var gk = 0.5 + 0.5 * Math.sin(L * 3.6);
    var gx2 = CX - 26, gy2 = VH * 0.845 - jump - 154 * 2.5;
    c.strokeStyle = 'rgba(255,255,255,' + (0.85 * gk) + ')'; c.lineWidth = 2.6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(gx2 - 14 * gk - 4, gy2); c.lineTo(gx2 + 14 * gk + 4, gy2); c.moveTo(gx2, gy2 - 14 * gk - 4); c.lineTo(gx2, gy2 + 14 * gk + 4); c.stroke();
    c.restore();

    /* foreground confetti (larger, faster) */
    for (var cf2 = 0; cf2 < 18; cf2++) {
      var fx2 = (hash(cf2 * 9.1) * VW + Math.sin(L * 1.6 + cf2) * 30 + VW) % VW;
      var fy2 = ((hash(cf2 * 4.7) * (VH + 120) + L * (260 + 160 * hash(cf2 * 3.7))) % (VH + 120)) - 60;
      var rot2 = L * (4 + 5 * hash(cf2 * 2.9)) + cf2;
      c.save(); c.translate(fx2, fy2); c.rotate(rot2); c.fillStyle = rgba(cols[(cf2 + 2) % 6], 0.95);
      c.fillRect(-6, -9 * Math.abs(Math.cos(L * 4 + cf2)) - 1, 12, 18 * Math.abs(Math.cos(L * 4 + cf2)) + 2); c.restore();
    }
    /* party color pulse wash */
    var wash = 0.1 + 0.08 * Math.sin(L * 5);
    c.fillStyle = rgba(cols[Math.floor(L * 2) % 6], wash); c.fillRect(0, 0, VW, VH);
  }

  function firework(c, L, x, y, tb, col) {
    var a = L - tb;
    if (a < 0 || a > 1.0) return;
    var k = easeOut(a / 0.85);
    c.save(); c.globalCompositeOperation = 'lighter';
    /* core flash */
    if (a < 0.15) { c.fillStyle = 'rgba(255,250,240,' + (0.9 * (1 - a / 0.15)) + ')'; circle(c, x, y, 14 + a * 60); c.fill(); }
    for (var ring = 0; ring < 2; ring++) {
      var n = ring === 0 ? 26 : 16, R = (ring === 0 ? 96 : 56) * k, life = ring === 0 ? 1.0 : 0.8;
      var al = c01(1 - a / life);
      for (var i = 0; i < n; i++) {
        var ang = i * TAU / n + ring * 0.3 + hash(i + ring * 40) * 0.2;
        var r = R * (0.8 + 0.3 * hash(i * 3.1 + ring));
        var px = x + Math.cos(ang) * r, py = y + Math.sin(ang) * r + a * a * 46;
        var px2 = x + Math.cos(ang) * r * 0.86, py2 = y + Math.sin(ang) * r * 0.86 + a * a * 42;
        c.strokeStyle = rgba(col, 0.85 * al); c.lineWidth = ring === 0 ? 2.4 : 1.8; c.lineCap = 'round';
        c.beginPath(); c.moveTo(px2, py2); c.lineTo(px, py); c.stroke();
        c.fillStyle = 'rgba(255,250,230,' + (0.9 * al) + ')'; circle(c, px, py, 1.8); c.fill();
      }
    }
    c.restore();
  }

  /* Ending Cut 4 (11.5–14s): 피날레 타이틀 — golden sparks burst around THE END · 《동스데이: 오픈월드 RPG》 */
  function endCut3(c, L, D) {
    c.fillStyle = '#0a0406'; c.fillRect(0, 0, VW, VH);
    if (L < TITLE_AT) return;
    var a = L - TITLE_AT;
    drawFinaleBurst(c, a, [[255, 212, 90], [255, 236, 170], [255, 120, 130], [255, 170, 80]], 124, 600, 1.65, 21);
  }

  /* =====================================================================
     PUBLIC API / TIMELINE
     ===================================================================== */
  function ensureDom() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'cineOverlay';
    overlay.className = 'hidden';
    overlay.innerHTML =
      '<canvas id="cineCanvas"></canvas>' +
      '<div id="cineScrim"></div>' +
      '<div id="cineChapter"><span class="cine-dot">◆</span><span id="cineChapterText"></span></div>' +
      '<button id="cineSkip" type="button" aria-label="시네마틱 건너뛰기">건너뛰기</button>' +
      '<div id="cineTitle" aria-live="polite"><div id="cineTitleMain"></div><div id="cineTitleSub"></div></div>' +
      '<div id="cineSub" class="hidden">' +
        '<div id="cineSpeaker" class="spk spk-narr hidden"><span class="spk-mark">◆</span><span id="cineSpeakerText"></span></div>' +
        '<p id="cineSubText"></p>' +
        '<div id="cineSubRow"><span id="cineStep"></span><button id="cineNext" type="button">다음 ▶</button></div>' +
      '</div>';
    document.body.appendChild(overlay);
    canvas = overlay.querySelector('#cineCanvas');
    ctx = canvas.getContext('2d');
    chapterEl = overlay.querySelector('#cineChapter');
    chapterText = overlay.querySelector('#cineChapterText');
    titleEl = overlay.querySelector('#cineTitle');
    titleMain = overlay.querySelector('#cineTitleMain');
    titleSub = overlay.querySelector('#cineTitleSub');
    skipBtn = overlay.querySelector('#cineSkip');
    subEl = overlay.querySelector('#cineSub');
    subText = overlay.querySelector('#cineSubText');
    speakerEl = overlay.querySelector('#cineSpeaker');
    speakerText = overlay.querySelector('#cineSpeakerText');
    subStep = overlay.querySelector('#cineStep');
    nextBtn = overlay.querySelector('#cineNext');

    skipBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); skip(); });
    nextBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); next(); });
    canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); next(); });
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', function () { if (state.active) resize(); });

    /* film grain tile */
    grainTile = document.createElement('canvas');
    grainTile.width = 96; grainTile.height = 96;
    var g = grainTile.getContext('2d');
    var img = g.createImageData(96, 96);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = Math.floor(Math.random() * 255);
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    grainPat = ctx.createPattern(grainTile, 'repeat');
  }

  function onKey(e) {
    if (!state.active) return;
    var k = e.key;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); skip(); }
    else if (k === ' ' || k === 'Enter' || k === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); next(); }
  }

  function resize() {
    if (!overlay) return;
    var w = overlay.clientWidth || window.innerWidth || 390;
    var h = overlay.clientHeight || window.innerHeight || 844;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    var s = Math.min(w / 390, h / 844);
    view = { w: w, h: h, s: s, dpr: dpr };
    VW = w / s; VH = h / s; CX = VW / 2;
  }

  function applySpeaker(line) {
    if (!speakerEl) return;
    if (!line) { speakerEl.classList.add('hidden'); return; }
    var sp = speakerOf(line);
    speakerEl.classList.remove('hidden', 'spk-narr', 'spk-dong', 'spk-seunghoon');
    speakerEl.classList.add(sp.cls);
    if (speakerText) speakerText.textContent = sp.label;
    if (speakerCls !== sp.cls) {
      speakerCls = sp.cls;
      /* re-play the badge pop when the speaker changes */
      speakerEl.style.animation = 'none';
      void speakerEl.offsetWidth;
      speakerEl.style.animation = '';
    }
  }

  function resetDom() {
    if (!overlay) return;
    overlay.style.opacity = '1';
    overlay.classList.remove('out');
    if (titleEl) { titleEl.className = ''; titleMain.textContent = ''; titleSub.textContent = ''; titleEl.removeAttribute('aria-label'); }
    if (chapterEl) chapterEl.classList.remove('hidden');
    if (subText) { subText.textContent = ''; subText.classList.remove('typing'); }
    applySpeaker(null);
    if (subStep) subStep.textContent = '';
    if (nextBtn) nextBtn.textContent = '다음 ▶';
    if (chapterText) chapterText.textContent = '';
  }

  function curCut(ci) { return show.cuts[ci]; }

  function jumpTo(t, keepFrozen) {
    if (!state.active) return;
    state.t = clamp(t, 0, show.dur - 0.001);
    while (cueIdx < show.cues.length && show.cues[cueIdx][0] <= state.t + 0.0001) cueIdx++;
    state.line = null; state.forceFull = false; state.titleUp = false;
    if (titleEl) { titleEl.className = ''; }
    lastNow = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (!keepFrozen) state.frozen = false;
  }

  function sync() {
    /* current cut */
    var ci = 0;
    for (var i = 0; i < show.cuts.length; i++) { if (state.t >= show.cuts[i].t0) ci = i; }
    if (ci !== state.cutIdx) {
      state.cutIdx = ci; state.line = null; state.forceFull = false; state.titleUp = false;
      var c0 = show.cuts[ci];
      /* chapter pill */
      if (c0.chapter) { chapterText.textContent = c0.chapter; chapterEl.classList.remove('hidden'); }
      else chapterEl.classList.add('hidden');
      /* title reset */
      titleEl.className = '';
      titleMain.textContent = ''; titleSub.textContent = '';
      /* subtitle reset so the previous cut's line never lingers */
      if (subText) { subText.textContent = ''; subText.classList.remove('typing'); }
      if (subStep) subStep.textContent = '';
      overlay.style.opacity = (state.frozen && c0.endFade) ? '1' : overlay.style.opacity;
    }
    var cut = show.cuts[ci], L = state.t - cut.t0, cutDur = cut.t1 - cut.t0;

    /* title slam */
    if (cut.title) {
      if (L >= TITLE_AT) {
        if (!state.titleUp) {
          state.titleUp = true;
          titleMain.textContent = cut.title.main;
          titleSub.textContent = cut.title.sub;
          titleEl.setAttribute('aria-label', cut.title.aria || (cut.title.main + ' ' + cut.title.sub));
          titleEl.className = (cut.title.gold ? 'gold ' : '') + 'show ' + (state.frozen ? 'static' : 'slam');
        }
      } else if (state.titleUp) {
        state.titleUp = false; titleEl.className = '';
      }
    }

    /* subtitle box visibility */
    var hasLines = false;
    for (var li = 0; li < show.lines.length; li++) if (show.lines[li].cut === ci) { hasLines = true; break; }
    if (cut.hideSub || !hasLines) { subEl.classList.add('hidden'); applySpeaker(null); }
    else {
      subEl.classList.remove('hidden');
      /* current line in this cut */
      var line = null, idxInCut = -1, cntInCut = 0, k = 0;
      for (var j = 0; j < show.lines.length; j++) {
        var ln = show.lines[j];
        if (ln.cut !== ci) continue;
        if (ln.t <= state.t) { line = ln; idxInCut = k; }
        cntInCut++; k++;
      }
      if (line !== state.line) {
        state.line = line; state.forceFull = false;
        subText.textContent = '';
        subText.classList.remove('typing');
        applySpeaker(line);
        if (line) { A_ui(); }
      }
      if (line) {
        var full = line.text.length;
        var shown = state.forceFull ? full : Math.min(full, Math.max(0, Math.floor((state.t - line.t) * CPS)));
        var txt = line.text.slice(0, shown);
        if (subText.textContent !== txt) subText.textContent = txt;
        var typing = shown < full;
        subText.classList.toggle('typing', typing);
        subStep.textContent = cntInCut > 1 ? ((idxInCut + 1) + ' / ' + cntInCut) : '';
        nextBtn.textContent = (idxInCut >= cntInCut - 1 && ci >= show.cuts.length - 1) ? '계속 ▶' : '다음 ▶';
      } else {
        if (subText.textContent) subText.textContent = '';
        subText.classList.remove('typing');
        applySpeaker(null);
        subStep.textContent = '';
        nextBtn.textContent = '다음 ▶';
      }
    }

    /* final fade to reveal title screen / result */
    if (!state.frozen && cut.endFade) {
      var fk = c01((L - cut.endFade[0]) / (cut.endFade[1] - cut.endFade[0]));
      overlay.style.opacity = String(1 - fk);
    }
  }
  function A_ui() { /* subtle tick when a line appears (kept quiet) */ }

  function fireCues() {
    while (cueIdx < show.cues.length && state.t >= show.cues[cueIdx][0]) {
      sfx(show.cues[cueIdx][1]);
      cueIdx++;
    }
  }

  function render() {
    var c = ctx;
    if (!c) return;
    var dpr = view.dpr, w = view.w, h = view.h;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#04030a'; c.fillRect(0, 0, w, h);
    c.save();
    c.scale(view.s, view.s);
    var ci = state.cutIdx < 0 ? 0 : state.cutIdx;
    var cut = show.cuts[ci], L = state.t - cut.t0, cutDur = cut.t1 - cut.t0;
    c.save();
    try { cut.draw(c, Math.max(0, L), cutDur); } catch (e) { /* never break the cinematic */ }
    c.restore();
    /* inner cut fades */
    if (cut.fadeIn && L < cut.fadeIn) { c.fillStyle = 'rgba(0,0,0,' + (1 - L / cut.fadeIn).toFixed(3) + ')'; c.fillRect(0, 0, VW, VH); }
    if (cut.fadeOut && L > cutDur - cut.fadeOut) { c.fillStyle = 'rgba(0,0,0,' + c01((L - (cutDur - cut.fadeOut)) / cut.fadeOut).toFixed(3) + ')'; c.fillRect(0, 0, VW, VH); }
    /* vignette */
    var vg = c.createRadialGradient(CX, VH * 0.46, Math.min(VW, VH) * 0.3, CX, VH * 0.46, Math.max(VW, VH) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.72, 'rgba(0,0,0,0.16)'); vg.addColorStop(1, 'rgba(0,0,0,0.62)');
    c.fillStyle = vg; c.fillRect(0, 0, VW, VH);
    c.restore();
    /* film grain (device space) */
    if (grainPat) {
      c.save();
      c.globalAlpha = 0.05;
      var ox = Math.floor(Math.random() * 96), oy = Math.floor(Math.random() * 96);
      c.translate(-ox, -oy);
      c.fillStyle = grainPat; c.fillRect(0, 0, w + 96, h + 96);
      c.restore();
    }
  }

  function tick(now) {
    if (!state.active) { raf = 0; return; }
    raf = requestAnimationFrame(tick);
    if (!state.frozen) {
      var dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      state.t += dt;
      fireCues();
      if (state.t >= show.dur) { finish(false); return; }
    }
    sync();
    render();
  }

  function finish(skipped, silent) {
    if (!state.active) return;
    state.active = false;
    if (raf) { try { cancelAnimationFrame(raf); } catch (e) {} raf = 0; }
    state.frozen = false;
    var cb = cbEnd; cbEnd = null;
    if (silent) {
      if (overlay) { overlay.classList.add('hidden'); overlay.style.opacity = '1'; }
    } else {
      if (overlay) {
        overlay.style.opacity = '0';
        clearTimeout(hideTimer);
        hideTimer = setTimeout(function () {
          if (!state.active && overlay) { overlay.classList.add('hidden'); overlay.style.opacity = '1'; resetDom(); }
        }, 430);
      }
    }
    if (cb) { try { cb(!!skipped); } catch (e) { if (window.console && console.error) console.error(e); } }
  }

  function play(kind, opts) {
    ensureDom();
    if (state.active) finish(true, true);
    opts = opts || {};
    show = (kind === 'ending') ? SHOW_END : SHOW_OPEN;
    state.active = true; state.kind = (kind === 'ending') ? 'ending' : 'opening';
    state.t = 0; state.dur = show.dur; state.cutIdx = -1; state.line = null; state.forceFull = false; state.titleUp = false; state.frozen = false;
    cbEnd = opts.onEnd || null;
    cueIdx = 0;
    clearTimeout(hideTimer);
    overlay.classList.remove('hidden');
    overlay.style.opacity = '1';
    resetDom();
    resize();
    lastNow = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    sync();
    render();
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function next() {
    if (!state.active) return;
    var ci = state.cutIdx < 0 ? 0 : state.cutIdx, cut = show.cuts[ci];
    var line = state.line;
    if (line) {
      var full = line.text.length;
      var shown = state.forceFull ? full : Math.floor((state.t - line.t) * CPS);
      if (shown < full) { state.forceFull = true; sync(); render(); return; }
      /* next line in the same cut? */
      var foundNext = null;
      for (var j = 0; j < show.lines.length; j++) {
        var ln = show.lines[j];
        if (ln.cut === ci && ln.t > line.t + 0.001) { foundNext = ln; break; }
      }
      if (foundNext) { jumpTo(foundNext.t); sync(); render(); return; }
    }
    if (ci + 1 < show.cuts.length) { jumpTo(show.cuts[ci + 1].t0); sync(); render(); return; }
    finish(false);
  }

  function skip() { if (state.active) finish(true); }

  function seek(t) {
    /* debug helper for automated verification: freeze at absolute time t (seconds) */
    if (!state.active) return false;
    state.frozen = true;
    jumpTo(t, true);
    state.frozen = true;
    state.cutIdx = -1;
    sync();
    /* show the full line text immediately for stable screenshots */
    state.forceFull = true;
    sync();
    render();
    return true;
  }

  function unfreeze() { state.frozen = false; lastNow = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }

  function openingSeen() {
    try { return localStorage.getItem('ds_opening_seen') === '1'; } catch (e) { return false; }
  }
  function markOpeningSeen() {
    try { localStorage.setItem('ds_opening_seen', '1'); } catch (e) {}
  }

  function stateInfo() {
    var ci = state.cutIdx < 0 ? -1 : state.cutIdx;
    var cut = (state.active && ci >= 0) ? show.cuts[ci] : null;
    return {
      active: state.active, kind: state.kind, t: state.t, dur: state.dur,
      cut: ci, cutId: cut ? ci : -1, cutT: cut ? state.t - cut.t0 : 0,
      chapter: chapterText ? chapterText.textContent : '',
      lineText: (state.active && state.line) ? state.line.text : '',
      speaker: (state.active && state.line) ? speakerOf(state.line).label : '',
      speakerCls: (speakerEl && !speakerEl.classList.contains('hidden')) ? speakerEl.className : '',
      lineShown: subText ? subText.textContent : '',
      typing: subText ? subText.classList.contains('typing') : false,
      titleUp: state.titleUp, frozen: state.frozen,
      opacity: overlay ? overlay.style.opacity : '',
      skipVisible: !!(skipBtn && overlay && !overlay.classList.contains('hidden')),
      subHidden: !!(subEl && subEl.classList.contains('hidden'))
    };
  }

  return {
    playOpening: function (opts) { play('opening', opts); },
    playEnding: function (opts) { play('ending', opts); },
    skip: skip, next: next, isActive: function () { return state.active; },
    state: stateInfo, seek: seek, unfreeze: unfreeze,
    openingSeen: openingSeen, markOpeningSeen: markOpeningSeen
  };
})();
