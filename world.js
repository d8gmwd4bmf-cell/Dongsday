/* 동스데이: 오픈월드 RPG — 3D models, telegraph helpers and 4 region builders */
window.DS = window.DS || {};
DS.W = (function () {
  var T = THREE;
  var G = {
    box: new T.BoxGeometry(1, 1, 1),
    sphere: new T.SphereGeometry(0.5, 12, 10),
    cyl: new T.CylinderGeometry(0.5, 0.5, 1, 12),
    cone: new T.ConeGeometry(0.5, 1, 12),
    plane: new T.PlaneGeometry(1, 1),
    circle: new T.CircleGeometry(1, 40),
    ring: new T.RingGeometry(0.84, 1, 48),
    torus: new T.TorusGeometry(1, 0.08, 8, 36),
    octa: new T.OctahedronGeometry(0.5, 0)
  };
  for (var k in G) G[k].userData.shared = true;

  function srgb(tex) { if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace; return tex; }

  function lam(color, emissive, opts) {
    var m = new T.MeshLambertMaterial(Object.assign({ color: color != null ? color : 0xffffff }, opts || {}));
    if (emissive) m.emissive.setHex(emissive);
    return m;
  }
  function basic(color, opacity, add, opts) {
    var m = new T.MeshBasicMaterial(Object.assign({ color: color != null ? color : 0xffffff }, opts || {}));
    if (opacity != null) { m.transparent = true; m.opacity = opacity; }
    if (add) m.blending = T.AdditiveBlending;
    return m;
  }
  function mesh(geo, mat, sx, sy, sz, x, y, z) {
    var m = new T.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x || 0, y || 0, z || 0);
    return m;
  }
  function box(mat, w, h, d, x, y, z) { return mesh(G.box, mat, w, h, d, x, y, z); }

  function canvasTex(w, h, draw) {
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var c = cv.getContext('2d');
    draw(c, w, h);
    return srgb(new T.CanvasTexture(cv));
  }

  function disposeGroup(root) {
    var mats = new Set(), texs = new Set();
    root.traverse(function (o) {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.material) {
        var arr = Array.isArray(o.material) ? o.material : [o.material];
        arr.forEach(function (m) { mats.add(m); if (m.map) texs.add(m.map); });
      }
    });
    mats.forEach(function (m) { m.dispose(); });
    texs.forEach(function (t) { t.dispose(); });
  }

  /* ============================= SKY & TEXTURES ============================= */
  function skyDome(colors) {
    var tex = canvasTex(4, 256, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, colors[0]); gr.addColorStop(0.55, colors[1]); gr.addColorStop(1, colors[2]);
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    var m = new T.Mesh(new T.SphereGeometry(260, 20, 14), new T.MeshBasicMaterial({ map: tex, side: T.BackSide, fog: false, depthWrite: false }));
    m.renderOrder = -10;
    return m;
  }

  function windowTex(cols, rows, litColor, baseColor, darkProb) {
    return canvasTex(256, 128, function (c, w, h) {
      c.fillStyle = baseColor; c.fillRect(0, 0, w, h);
      var cw = w / cols, ch = h / rows;
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var lit = Math.random() > (darkProb != null ? darkProb : 0.32);
        c.fillStyle = lit ? litColor : 'rgba(15,10,25,0.9)';
        if (lit) { c.globalAlpha = 0.65 + Math.random() * 0.35; }
        c.fillRect(x * cw + cw * 0.16, y * ch + ch * 0.18, cw * 0.68, ch * 0.58);
        c.globalAlpha = 1;
      }
    });
  }

  function signTex(text, bg, fg) {
    return canvasTex(512, 96, function (c, w, h) {
      c.fillStyle = bg || 'rgba(0,0,0,0)'; c.fillRect(0, 0, w, h);
      c.fillStyle = fg || '#ffe9a8';
      c.font = '900 58px "Black Han Sans","Do Hyeon",sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(text, w / 2, h / 2 + 2);
    });
  }

  function chalkTex() {
    return canvasTex(512, 256, function (c, w, h) {
      c.fillStyle = '#1c3b2e'; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,0.06)'; c.lineWidth = 1;
      for (var i = 0; i < 12; i++) { c.beginPath(); c.moveTo(0, i * 24); c.lineTo(w, i * 24); c.stroke(); }
      c.fillStyle = '#f2f2e8'; c.font = 'bold 26px "Do Hyeon",sans-serif'; c.textAlign = 'left';
      c.fillText('★ 오늘의 야자: 21시까지', 18, 44);
      c.fillStyle = '#ffe27a';
      c.fillText('★ 수학 숙제 12p 제출!', 18, 92);
      c.fillStyle = '#ff8a95';
      c.fillText('★ 동현월드?? 뭐야 이거', 18, 140);
      c.fillStyle = '#f2f2e8'; c.font = 'bold 22px "Do Hyeon",sans-serif';
      c.fillText('2학년 학년부장', 300, 218);
      c.strokeStyle = '#ff5a66'; c.lineWidth = 4;
      c.beginPath(); c.arc(400, 200, 42, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#ff5a66'; c.font = 'bold 20px "Do Hyeon",sans-serif'; c.fillText('적발!', 372, 208);
    });
  }

  function stainedTex() {
    return canvasTex(256, 256, function (c, w, h) {
      c.fillStyle = '#2a1030'; c.fillRect(0, 0, w, h);
      var cols = ['#a35bff', '#ffcf4d', '#ff4d6e', '#ffd98a', '#5a2bd6', '#8a1c3c', '#f6c453', '#3c1070'];
      for (var i = 0; i < 90; i++) {
        c.fillStyle = cols[i % cols.length];
        c.globalAlpha = 0.55 + Math.random() * 0.4;
        var cx = Math.random() * w, cy = Math.random() * h, rr = 14 + Math.random() * 26;
        c.beginPath(); c.moveTo(cx, cy - rr); c.lineTo(cx + rr * 0.8, cy + rr * 0.4); c.lineTo(cx - rr * 0.7, cy + rr * 0.6); c.closePath(); c.fill();
      }
      c.globalAlpha = 1;
      c.strokeStyle = '#120816'; c.lineWidth = 5;
      for (var x = 0; x <= w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      for (var y = 0; y <= h; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    });
  }

  function nebulaTex() {
    return canvasTex(256, 256, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#07031a'); gr.addColorStop(0.5, '#1d0b3f'); gr.addColorStop(1, '#3a1a5e');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      var cols = ['rgba(180,90,255,0.55)', 'rgba(255,200,90,0.4)', 'rgba(90,40,200,0.5)', 'rgba(255,110,170,0.35)'];
      for (var i = 0; i < 14; i++) {
        var x = Math.random() * w, y = Math.random() * h, r = 24 + Math.random() * 60;
        var rg = c.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, cols[i % cols.length]); rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = rg; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      c.fillStyle = '#fff';
      for (var j = 0; j < 160; j++) {
        c.globalAlpha = 0.4 + Math.random() * 0.6;
        c.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4);
      }
      c.globalAlpha = 1;
    });
  }

  function marbleTex(a, b) {
    var tex = canvasTex(64, 64, function (c, w, h) {
      c.fillStyle = a; c.fillRect(0, 0, w, h);
      c.fillStyle = b; c.fillRect(0, 0, 32, 32); c.fillRect(32, 32, 32, 32);
    });
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }

  function starField(count, radius) {
    var pos = new Float32Array(count * 3);
    for (var i = 0; i < count; i++) {
      var u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2;
      var r = Math.sqrt(1 - u * u);
      pos[i * 3] = r * Math.cos(th) * radius;
      pos[i * 3 + 1] = Math.abs(u) * radius * 0.9 - 10;
      pos[i * 3 + 2] = r * Math.sin(th) * radius;
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    return new T.Points(geo, new T.PointsMaterial({ color: 0xfff2ff, size: 1.8, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.9 }));
  }

  /* ============================= CHARACTER MODEL ============================= */
  function buildHumanoid(cfg) {
    cfg = cfg || {};
    var c = cfg.colors || {};
    var mats = [];
    function M(col, em) {
      var m = new T.MeshLambertMaterial({ color: col != null ? col : 0xffffff });
      if (em) m.emissive.setHex(em);
      m.userData.baseEm = m.emissive.getHex();
      mats.push(m); return m;
    }
    var skinM = M(c.skin != null ? c.skin : 0xf0c8a0);
    var primM = M(c.primary != null ? c.primary : 0x5566aa);
    var secM = M(c.secondary != null ? c.secondary : 0x333a4d);
    var pantsM = M(c.pants != null ? c.pants : 0x2b2f3f);
    var shoeM = M(c.shoes != null ? c.shoes : 0x1b1b24);
    var hairM = M(c.hair != null ? c.hair : 0x2f221c);
    var eyeM = M(c.eyes != null ? c.eyes : 0x1a1a1a, cfg.eyeGlow || 0);
    var goldM = M(c.accent != null ? c.accent : 0xf6c453, 0x332200);

    var group = new T.Group();
    var body = new T.Group(); group.add(body);

    /* legs */
    function makeLeg(sx) {
      var g = new T.Group(); g.position.set(0.16 * sx, 0.78, 0); body.add(g);
      g.add(box(pantsM, 0.21, 0.44, 0.23, 0, -0.21, 0));
      g.add(box(pantsM, 0.18, 0.34, 0.2, 0, -0.6, 0));
      g.add(box(shoeM, 0.23, 0.12, 0.33, 0, -0.72, 0.05));
      return g;
    }
    var legL = makeLeg(-1), legR = makeLeg(1);

    /* torso */
    var torso = new T.Group(); torso.position.y = 0.80; body.add(torso);
    torso.add(box(primM, 0.6, 0.62, 0.34, 0, 0.31, 0));
    torso.add(box(secM, 0.64, 0.12, 0.36, 0, 0.06, 0));
    torso.add(box(secM, 0.62, 0.13, 0.36, 0, 0.56, 0));
    if (cfg.pads) {
      torso.add(mesh(G.sphere, goldM, 0.3, 0.2, 0.32, -0.38, 0.57, 0));
      torso.add(mesh(G.sphere, goldM, 0.3, 0.2, 0.32, 0.38, 0.57, 0));
    }
    if (cfg.coat) {
      torso.add(box(primM, 0.74, 1.08, 0.46, 0, 0.02, 0));
      for (var qi = 0; qi < 4; qi++) torso.add(box(secM, 0.76, 0.055, 0.48, 0, 0.4 - qi * 0.27, 0));
      var zipM = M(c.trim != null ? c.trim : 0xa35bff, c.trim != null ? c.trim : 0x5a1ba8);
      torso.add(box(zipM, 0.06, 1.06, 0.02, 0, 0.02, 0.24));
    }

    /* head */
    var head = new T.Group(); head.position.y = 0.64; torso.add(head);
    head.add(box(skinM, 0.38, 0.38, 0.36, 0, 0.2, 0));
    head.add(box(hairM, 0.41, 0.14, 0.39, 0, 0.37, -0.01));
    head.add(box(hairM, 0.41, 0.24, 0.1, 0, 0.22, -0.16));
    head.add(box(eyeM, 0.075, 0.085, 0.03, -0.085, 0.22, 0.182));
    head.add(box(eyeM, 0.075, 0.085, 0.03, 0.085, 0.22, 0.182));
    head.add(box(secM, 0.12, 0.03, 0.02, 0, 0.1, 0.183));

    /* arms */
    function makeArm(sx) {
      var g = new T.Group(); g.position.set(0.39 * sx, 0.54, 0); torso.add(g);
      g.add(box(primM, 0.17, 0.36, 0.18, 0, -0.17, 0));
      g.add(box(skinM, 0.145, 0.32, 0.155, 0, -0.5, 0));
      g.add(mesh(G.sphere, skinM, 0.17, 0.17, 0.17, 0, -0.69, 0));
      return g;
    }
    var armL = makeArm(-1), armR = makeArm(1);

    /* cape */
    var cape = null;
    if (cfg.cape) {
      var capeM = M(c.cape != null ? c.cape : 0xc22030, 0x220306);
      cape = new T.Group(); cape.position.set(0, 0.58, -0.18); cape.rotation.x = 0.16; torso.add(cape);
      cape.add(box(capeM, 0.64, 0.96, 0.055, 0, -0.48, 0));
    }

    /* headgear */
    var hg = cfg.headgear || 'none';
    if (hg === 'helmet') {
      var helmM = M(c.primary != null ? c.primary : 0x9aa8bb, 0x101418);
      head.add(mesh(G.sphere, helmM, 0.46, 0.36, 0.44, 0, 0.28, 0));
      head.add(box(goldM, 0.07, 0.24, 0.44, 0, 0.5, -0.02));
      head.add(box(helmM, 0.4, 0.07, 0.06, 0, 0.3, 0.19));
    } else if (hg === 'hat') {
      var hatM = M(c.secondary != null ? c.secondary : 0x3b1f86, 0x12052a);
      head.add(mesh(G.cyl, hatM, 0.72, 0.05, 0.72, 0, 0.37, 0));
      head.add(mesh(G.cone, hatM, 0.54, 0.66, 0.54, 0, 0.7, 0));
      head.add(mesh(G.sphere, goldM, 0.1, 0.1, 0.1, 0, 1.02, 0));
    } else if (hg === 'hood') {
      var hoodM = M(c.primary != null ? c.primary : 0x2f7d4a, 0x081a0e);
      head.add(mesh(G.sphere, hoodM, 0.5, 0.48, 0.48, 0, 0.24, -0.05));
      torso.add(box(secM, 0.46, 0.12, 0.42, 0, 0.62, 0));
    } else if (hg === 'crown' || hg === 'crownbig') {
      var gs = hg === 'crownbig' ? 1.25 : 1;
      head.add(mesh(G.cyl, goldM, 0.46 * gs, 0.14, 0.46 * gs, 0, 0.5, 0));
      for (var ci = 0; ci < 6; ci++) {
        var ang = ci / 6 * Math.PI * 2;
        head.add(mesh(G.cone, goldM, 0.14 * gs, 0.24 * gs, 0.14 * gs, Math.cos(ang) * 0.2 * gs, 0.66, Math.sin(ang) * 0.2 * gs));
      }
      if (hg === 'crownbig') {
        var gemM = M(0xff3d5e, 0xb01030);
        head.add(mesh(G.sphere, gemM, 0.12, 0.12, 0.12, 0, 0.56, 0.24));
        var stacheM = M(0xf4f4f4, 0x333333);
        head.add(box(stacheM, 0.3, 0.07, 0.06, 0, 0.1, 0.19));
      }
    } else if (hg === 'glass') {
      var frM = M(0x0c0c14);
      head.add(box(frM, 0.15, 0.11, 0.03, -0.09, 0.22, 0.19));
      head.add(box(frM, 0.15, 0.11, 0.03, 0.09, 0.22, 0.19));
      head.add(box(frM, 0.06, 0.02, 0.03, 0, 0.23, 0.19));
      var lensM = M(0x9ad8ff, 0x224466);
      head.add(box(lensM, 0.11, 0.07, 0.012, -0.09, 0.22, 0.208));
      head.add(box(lensM, 0.11, 0.07, 0.012, 0.09, 0.22, 0.208));
    } else if (hg === 'padded') {
      var hoodM2 = M(c.primary != null ? c.primary : 0x2a1f4a, 0x120a24);
      head.add(mesh(G.sphere, hoodM2, 0.54, 0.52, 0.52, 0, 0.26, -0.06));
      head.add(box(hoodM2, 0.46, 0.14, 0.44, 0, 0.44, -0.02));
    }

    /* weapon */
    var weapon = null;
    var wtype = cfg.weapon || 'none';
    var handSide = cfg.weaponHand === 'left' ? armL : armR;
    if (wtype !== 'none') {
      weapon = new T.Group(); weapon.position.set(0, -0.68, 0.05); handSide.add(weapon);
      if (wtype === 'sword') {
        var bladeM = M(c.weapon != null ? c.weapon : 0xdfe8f5, 0x2a3440);
        var gripM = M(0x3a2a20);
        weapon.add(box(bladeM, 0.11, 1.05, 0.045, 0, 0.62, 0));
        weapon.add(mesh(G.cone, bladeM, 0.11, 0.18, 0.045, 0, 1.22, 0));
        weapon.add(box(goldM, 0.38, 0.08, 0.1, 0, 0.07, 0));
        weapon.add(mesh(G.cyl, gripM, 0.07, 0.3, 0.07, 0, -0.1, 0));
        weapon.add(mesh(G.sphere, goldM, 0.12, 0.12, 0.12, 0, -0.27, 0));
      } else if (wtype === 'staff') {
        var rodM = M(c.weapon != null ? c.weapon : 0xc8913f);
        var orbM = M(c.orb != null ? c.orb : 0xb07bff, c.orb != null ? c.orb : 0x7a3cff);
        weapon.add(mesh(G.cyl, rodM, 0.065, 1.5, 0.065, 0, 0.45, 0));
        weapon.add(mesh(G.torus, goldM, 0.2, 0.2, 0.2, 0, 1.1, 0));
        weapon.add(mesh(G.sphere, orbM, 0.34, 0.34, 0.34, 0, 1.26, 0));
      } else if (wtype === 'bow') {
        var bowM = M(c.weapon != null ? c.weapon : 0xc8913f, 0x2a1a08);
        var bow = new T.Group(); bow.position.set(0, 0.25, 0); bow.rotation.y = Math.PI / 2; bow.rotation.z = -0.55; weapon.add(bow);
        var arc = new T.Mesh(new T.TorusGeometry(0.55, 0.035, 6, 18, Math.PI * 1.1), bowM);
        arc.geometry.userData.shared = false;
        bow.add(arc);
        bow.add(box(bowM, 0.03, 1.02, 0.02, 0.0, 0.0, 0));
      } else if (wtype === 'ruler') {
        var rulerM = M(c.weapon != null ? c.weapon : 0xe0a83a, 0x4a2c00);
        var tickM = M(0x3a2408);
        weapon.add(box(rulerM, 0.26, 2.25, 0.075, 0, 0.95, 0));
        for (var ti = 0; ti < 8; ti++) weapon.add(box(tickM, 0.12, 0.035, 0.085, -0.05, 0.25 + ti * 0.24, 0));
        var penM = M(0xff3d5e, 0xaa0e28);
        weapon.add(mesh(G.cone, penM, 0.1, 0.4, 0.1, 0.2, 1.7, 0));
      } else if (wtype === 'goldstaff') {
        var gsM = M(0xffd35a, 0x6a4508);
        var orbM2 = M(0xfff0b0, 0xffc840);
        weapon.add(mesh(G.cyl, gsM, 0.08, 2.1, 0.08, 0, 0.6, 0));
        weapon.add(mesh(G.torus, gsM, 0.34, 0.34, 0.34, 0, 1.72, 0));
        weapon.add(mesh(G.sphere, orbM2, 0.4, 0.4, 0.4, 0, 1.72, 0));
        weapon.add(mesh(G.cone, gsM, 0.22, 0.34, 0.22, 0, 2.02, 0));
      } else if (wtype === 'ball') {
        var ballM = M(0xffffff, 0x446688);
        var patchM = M(0x15151c);
        var ball = new T.Group(); ball.position.set(0, 0.1, 0); weapon.add(ball);
        ball.add(mesh(G.sphere, ballM, 0.78, 0.78, 0.78, 0, 0, 0));
        for (var pi = 0; pi < 6; pi++) {
          var pa = pi / 6 * Math.PI * 2;
          ball.add(box(patchM, 0.12, 0.2, 0.4, Math.cos(pa) * 0.36, 0, Math.sin(pa) * 0.36));
        }
        ball.add(box(patchM, 0.3, 0.14, 0.3, 0, 0.36, 0));
        ball.add(box(patchM, 0.3, 0.14, 0.3, 0, -0.36, 0));
        weapon.rotation.z = 0.15;
      }
    }

    group.scale.setScalar(cfg.scale || 1);
    return {
      group: group, body: body, mats: mats, weapon: weapon,
      parts: { torso: torso, head: head, armL: armL, armR: armR, legL: legL, legR: legR, cape: cape, weapon: weapon }
    };
  }

  /* simple non-human mobs */
  function buildBlob(cfg) {
    cfg = cfg || {};
    var c = cfg.colors || {};
    var mats = [];
    function M(col, em) { var m = new T.MeshLambertMaterial({ color: col }); if (em) m.emissive.setHex(em); m.userData.baseEm = m.emissive.getHex(); mats.push(m); return m; }
    var bodyM = M(c.primary != null ? c.primary : 0x6bd44a, c.glow || 0);
    var eyeM = M(c.eyes != null ? c.eyes : 0xffffff, 0xffffff);
    var pupilM = M(0x101018);
    var group = new T.Group(), body = new T.Group(); group.add(body);
    body.add(mesh(G.sphere, bodyM, 1.5, 1.2, 1.5, 0, 0.62, 0));
    body.add(mesh(G.sphere, bodyM, 1.0, 0.6, 1.0, 0, 1.12, 0));
    body.add(mesh(G.sphere, eyeM, 0.3, 0.3, 0.14, -0.32, 0.78, 0.62));
    body.add(mesh(G.sphere, eyeM, 0.3, 0.3, 0.14, 0.32, 0.78, 0.62));
    body.add(mesh(G.sphere, pupilM, 0.13, 0.15, 0.08, -0.32, 0.78, 0.7));
    body.add(mesh(G.sphere, pupilM, 0.13, 0.15, 0.08, 0.32, 0.78, 0.7));
    group.scale.setScalar(cfg.scale || 1);
    return { group: group, body: body, mats: mats, parts: {} };
  }

  function buildCrystal(cfg) {
    cfg = cfg || {};
    var c = cfg.colors || {};
    var mats = [];
    function M(col, em) { var m = new T.MeshLambertMaterial({ color: col }); if (em) m.emissive.setHex(em); m.userData.baseEm = m.emissive.getHex(); mats.push(m); return m; }
    var coreM = M(c.primary != null ? c.primary : 0x9d4dff, c.glow != null ? c.glow : 0x5a1ba8);
    var eyeM = M(0xffffff, 0xffffff);
    var group = new T.Group(), body = new T.Group(); group.add(body);
    body.add(mesh(G.octa, coreM, 1.4, 2.0, 1.4, 0, 1.1, 0));
    body.add(mesh(G.octa, coreM, 0.7, 1.0, 0.7, 0.75, 0.55, 0.1));
    body.add(mesh(G.octa, coreM, 0.6, 0.85, 0.6, -0.72, 0.5, -0.1));
    body.add(mesh(G.sphere, eyeM, 0.2, 0.22, 0.1, -0.2, 1.2, 0.52));
    body.add(mesh(G.sphere, eyeM, 0.2, 0.22, 0.1, 0.2, 1.2, 0.52));
    group.scale.setScalar(cfg.scale || 1);
    return { group: group, body: body, mats: mats, parts: {} };
  }

  function buildDrone(color, glow) {
    var mats = [];
    function M(col, em) { var m = new T.MeshLambertMaterial({ color: col }); if (em) m.emissive.setHex(em); m.userData.baseEm = m.emissive.getHex(); mats.push(m); return m; }
    var bodyM = M(color != null ? color : 0xffd35a, glow != null ? glow : 0x6a4508);
    var eyeM = M(0xff3d5e, 0xff2040);
    var group = new T.Group(), body = new T.Group(); group.add(body);
    body.add(mesh(G.octa, bodyM, 0.9, 0.9, 0.9, 0, 0, 0));
    body.add(mesh(G.torus, bodyM, 0.75, 0.75, 0.75, 0, 0, 0));
    body.add(mesh(G.sphere, eyeM, 0.26, 0.26, 0.2, 0, 0, 0.42));
    body.add(box(bodyM, 1.5, 0.08, 0.3, 0, 0.25, 0));
    return { group: group, body: body, mats: mats, parts: {} };
  }

  /* ============================= BOSS BUILDERS ============================= */
  function buildBoss(kind) {
    var res, extra = {};
    if (kind === 'kim') {
      res = buildHumanoid({
        scale: 1.75, headgear: 'crown', pads: true, weapon: 'none', cape: false, eyeGlow: 0x553300,
        colors: { skin: 0xf2c9a2, primary: 0xe2333f, secondary: 0xf4f4f4, pants: 0xf0f0f0, shoes: 0x1c1c24, hair: 0x241a16, accent: 0xffd45a, eyes: 0xfff0a0, weapon: 0xffffff }
      });
      /* giant glowing soccer ball floating beside boss */
      var ballG = new T.Group(); ballG.position.set(-1.25, 2.35, 0.2); res.group.add(ballG);
      var ballM = new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x6688aa });
      ballM.userData.baseEm = 0x6688aa; res.mats.push(ballM);
      var patchM = new T.MeshBasicMaterial({ color: 0x181822 });
      ballG.add(mesh(G.sphere, ballM, 1.0, 1.0, 1.0, 0, 0, 0));
      for (var i = 0; i < 6; i++) { var a = i / 6 * Math.PI * 2; ballG.add(box(patchM, 0.15, 0.26, 0.5, Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46)); }
      ballG.add(box(patchM, 0.36, 0.18, 0.36, 0, 0.46, 0)); ballG.add(box(patchM, 0.36, 0.18, 0.36, 0, -0.46, 0));
      extra.ball = ballG;
    } else if (kind === 'head') {
      res = buildHumanoid({
        scale: 1.75, headgear: 'glass', weapon: 'ruler', weaponHand: 'right', eyeGlow: 0x550000,
        colors: { skin: 0xd9c7b8, primary: 0x2a2f45, secondary: 0x161a2c, pants: 0x1f2338, shoes: 0x0f1018, hair: 0x14141a, accent: 0xb01c2c, eyes: 0xff8a8a, weapon: 0xe0a83a }
      });
      var auraM = new T.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.5, side: T.DoubleSide, depthWrite: false });
      var ring = mesh(G.ring, auraM, 1.5, 1.5, 1.5, 0, 0.06, 0); ring.rotation.x = -Math.PI / 2; res.group.add(ring);
      extra.ring = ring;
    } else if (kind === 'principal') {
      res = buildHumanoid({
        scale: 1.95, headgear: 'crownbig', weapon: 'goldstaff', cape: true, pads: true, eyeGlow: 0x553300,
        colors: { skin: 0xe8c8a8, primary: 0x3a2a6a, secondary: 0x1a1238, pants: 0x1c1436, shoes: 0x120c22, cape: 0x8a1c3c, hair: 0xd8d8e0, accent: 0xffd35a, eyes: 0xffe9a8, weapon: 0xffd35a }
      });
      var haloM = new T.MeshBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false });
      var halo = mesh(G.torus, haloM, 0.85, 0.85, 0.85, 0, 2.35, -0.25); halo.rotation.x = Math.PI / 2; res.group.add(halo);
      extra.halo = halo;
    } else { /* dong */
      res = buildHumanoid({
        scale: 2.05, headgear: 'padded', coat: true, weapon: 'none', pads: false, cape: false, eyeGlow: 0x7a2cff,
        colors: { skin: 0xd4d2ea, primary: 0x2a1f52, secondary: 0x150e2c, pants: 0x1a1232, shoes: 0x0c0818, hair: 0x1a1428, accent: 0x9a5bff, eyes: 0xd9b8ff, trim: 0xa35bff }
      });
      /* glowing hands */
      var orbM = new T.MeshLambertMaterial({ color: 0xc79bff, emissive: 0x8a3cff }); orbM.userData.baseEm = 0x8a3cff; res.mats.push(orbM);
      var hL = mesh(G.sphere, orbM, 0.2, 0.2, 0.2, 0, 0.72, 0.06), hR = mesh(G.sphere, orbM, 0.2, 0.2, 0.2, 0, 0.72, 0.06);
      res.parts.armL.add(hL); res.parts.armR.add(hR);
      /* floating rift shards */
      var shardM = new T.MeshLambertMaterial({ color: 0x8a45ff, emissive: 0x5a1ba8 }); shardM.userData.baseEm = 0x5a1ba8; res.mats.push(shardM);
      var shards = [];
      for (var s = 0; s < 4; s++) {
        var sh = mesh(G.octa, shardM, 0.36, 0.7, 0.36, 0, 1.2, 0); res.group.add(sh); shards.push(sh);
      }
      extra.shards = shards;
      var auraM2 = new T.MeshBasicMaterial({ color: 0x9a4dff, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false });
      var ring2 = mesh(G.ring, auraM2, 1.7, 1.7, 1.7, 0, 0.06, 0); ring2.rotation.x = -Math.PI / 2; res.group.add(ring2);
      extra.ring = ring2;
    }
    res.extra = extra;
    return res;
  }

  /* ============================= TELEGRAPHS ============================= */
  function teleMat(color, op) {
    return new T.MeshBasicMaterial({ color: color != null ? color : 0xff2d3c, transparent: true, opacity: op != null ? op : 0.3, side: T.DoubleSide, depthWrite: false });
  }

  function teleCircle(radius, color, bright) {
    var g = new T.Group();
    var fillMat = teleMat(color, 0.3);
    var rimMat = new T.MeshBasicMaterial({ color: bright != null ? bright : 0xff7a84, transparent: true, opacity: 0.95, side: T.DoubleSide, depthWrite: false });
    var fill = mesh(G.circle, fillMat, radius, radius, 1, 0, 0.05, 0); fill.rotation.x = -Math.PI / 2;
    var rim = mesh(G.ring, rimMat, radius, radius, 1, 0, 0.07, 0); rim.rotation.x = -Math.PI / 2;
    var inner = mesh(G.ring, new T.MeshBasicMaterial({ color: rimMat.color, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false }), 0.5, 0.5, 1, 0, 0.06, 0);
    inner.rotation.x = -Math.PI / 2; inner.scale.set(radius * 0.5, radius * 0.5, 1);
    g.add(fill, rim);
    g.userData = { fillMat: fillMat, rimMat: rimMat, extraMats: [inner.material], radius: radius };
    return g;
  }

  function teleCone(radius, angle, color) {
    var geo = new T.CircleGeometry(1, 32, Math.PI / 2 - angle / 2, angle);
    geo.rotateX(-Math.PI / 2);
    var m = new T.Mesh(geo, teleMat(color, 0.36));
    var g = new T.Group(); g.add(m); m.position.y = 0.05;
    var rimGeo = new T.CircleGeometry(1, 32, Math.PI / 2 - angle / 2, angle);
    rimGeo.rotateX(-Math.PI / 2);
    g.scale.set(radius, 1, radius);
    g.userData = { fillMat: m.material, rimMat: null, extraMats: [], radius: radius, geo: true };
    return g;
  }

  function teleRect(length, width, color) {
    var geo = new T.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    geo.rotateX(-Math.PI / 2);
    var m = new T.Mesh(geo, teleMat(color, 0.34));
    m.scale.set(width, 1, length);
    m.position.y = 0.05;
    var g = new T.Group(); g.add(m);
    g.userData = { fillMat: m.material, rimMat: null, extraMats: [], rectGeo: geo };
    return g;
  }

  /* ============================= BOSS GATE RING & NEXT-REGION PORTAL ============================= */
  /* White-on-transparent rune dial texture (tinted by material.color) */
  function runeTex() {
    return canvasTex(512, 512, function (c, w, h) {
      var cx = w / 2, cy = h / 2;
      c.clearRect(0, 0, w, h);
      c.strokeStyle = '#ffffff'; c.fillStyle = '#ffffff';
      c.globalAlpha = 0.85; c.lineWidth = 4;
      c.beginPath(); c.arc(cx, cy, 238, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 2.5;
      c.beginPath(); c.arc(cx, cy, 224, 0, Math.PI * 2); c.stroke();
      c.setLineDash([14, 10]);
      c.beginPath(); c.arc(cx, cy, 148, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      for (var i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2;
        var rx = cx + Math.cos(a) * 186, ry = cy + Math.sin(a) * 186;
        c.save(); c.translate(rx, ry); c.rotate(a + Math.PI / 2);
        c.lineWidth = 4; c.globalAlpha = 0.95;
        var kind = i % 6;
        c.beginPath();
        if (kind === 0) { c.moveTo(0, -18); c.lineTo(-13, 16); c.lineTo(13, 16); c.closePath(); c.stroke(); }
        else if (kind === 1) { c.moveTo(0, -18); c.lineTo(0, 18); c.moveTo(-12, -6); c.lineTo(12, -6); c.moveTo(-12, 8); c.lineTo(12, 8); c.stroke(); }
        else if (kind === 2) { c.moveTo(-12, -16); c.lineTo(12, 0); c.lineTo(-12, 16); c.moveTo(-12, -16); c.lineTo(-12, 16); c.stroke(); }
        else if (kind === 3) { c.rect(-12, -12, 24, 24); c.moveTo(-12, -12); c.lineTo(12, 12); c.stroke(); }
        else if (kind === 4) { c.moveTo(0, -18); c.lineTo(14, 0); c.lineTo(0, 18); c.lineTo(-14, 0); c.closePath(); c.stroke(); c.beginPath(); c.arc(0, 0, 5, 0, Math.PI * 2); c.fill(); }
        else { c.moveTo(-14, 14); c.lineTo(-4, -18); c.lineTo(4, 10); c.lineTo(14, -12); c.stroke(); }
        c.restore();
      }
      /* center sigil: triple triangle + core circle */
      c.globalAlpha = 0.75; c.lineWidth = 3;
      for (var s = 0; s < 3; s++) {
        c.beginPath();
        for (var p = 0; p < 3; p++) {
          var pa = -Math.PI / 2 + s * Math.PI * 2 / 3 + p * Math.PI * 2 / 3;
          var px = cx + Math.cos(pa) * 88, py = cy + Math.sin(pa) * 88;
          if (p === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.closePath(); c.stroke();
      }
      c.beginPath(); c.arc(cx, cy, 30, 0, Math.PI * 2); c.stroke();
    });
  }

  /* Glowing 3D floor ring at the boss spawn: 'locked' (dim crimson-gray) | 'ready' (bright pulsing gold/red) | 'hidden' */
  function buildBossRing(x, z, R) {
    R = R || 3.1;
    var g = new T.Group();
    g.position.set(x, 0.075, z);
    function flat(geo, mat, sx, y) {
      var m = mesh(geo, mat, sx, sx, 1, 0, y || 0, 0);
      m.rotation.x = -Math.PI / 2; g.add(m); return m;
    }
    var discMat = new T.MeshBasicMaterial({ color: 0x2c161c, transparent: true, opacity: 0.18, side: T.DoubleSide, depthWrite: false });
    var disc = flat(G.circle, discMat, R * 0.95, 0);
    var outerMat = new T.MeshBasicMaterial({ color: 0x8a5a64, transparent: true, opacity: 0.34, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending });
    var outer = flat(G.ring, outerMat, R, 0.012);
    var midMat = new T.MeshBasicMaterial({ color: 0x6a3c46, transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending });
    var mid = flat(G.ring, midMat, R * 0.72, 0.018);
    var rimMat = new T.MeshBasicMaterial({ color: 0x7a4e58, transparent: true, opacity: 0.36, blending: T.AdditiveBlending, depthWrite: false });
    var rim = mesh(G.torus, rimMat, R, R, R * 0.7, 0, 0.05, 0); rim.rotation.x = Math.PI / 2; g.add(rim);
    var runeMat = new T.MeshBasicMaterial({ map: runeTex(), color: 0x8a6068, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending });
    var runes = flat(G.plane, runeMat, R * 2.04, 0.024);
    g.visible = false;
    var state = 'hidden';
    function setState(s) {
      if (s === state) return;
      state = s;
      g.visible = s !== 'hidden';
    }
    function update(dt, t) {
      if (!g.visible) return;
      if (state === 'ready') {
        var pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
        outerMat.color.setHex(0xffd35a); outerMat.opacity = 0.7 + pulse * 0.3;
        rimMat.color.setHex(0xffc84a); rimMat.opacity = 0.5 + pulse * 0.45;
        midMat.color.setHex(0xff4d5e); midMat.opacity = 0.42 + pulse * 0.38;
        discMat.color.setHex(0xff5a3c); discMat.opacity = 0.13 + pulse * 0.13;
        runeMat.color.setHex(0xffe08a); runeMat.opacity = 0.58 + pulse * 0.38;
        var os = R * (1 + 0.045 * pulse), ms = R * 0.72 * (1.06 - 0.06 * pulse);
        outer.scale.set(os, os, 1); mid.scale.set(ms, ms, 1);
        runes.rotation.z -= dt * 0.28;
      } else {
        var br = 0.5 + 0.5 * Math.sin(t * 1.5);
        outerMat.color.setHex(0x8a5a64); outerMat.opacity = 0.26 + br * 0.1;
        rimMat.color.setHex(0x7a4e58); rimMat.opacity = 0.3;
        midMat.color.setHex(0x6a3c46); midMat.opacity = 0.18 + br * 0.06;
        discMat.color.setHex(0x2c161c); discMat.opacity = 0.18;
        runeMat.color.setHex(0x8a6068); runeMat.opacity = 0.24 + br * 0.07;
        outer.scale.set(R, R, 1); mid.scale.set(R * 0.72, R * 0.72, 1);
        runes.rotation.z += dt * 0.05;
      }
    }
    return { group: g, setState: setState, update: update, state: function () { return state; } };
  }

  /* Swirling vortex texture for the next-region portal */
  function vortexTex() {
    return canvasTex(256, 256, function (c, w, h) {
      var cx = w / 2, cy = h / 2;
      c.fillStyle = '#05010e'; c.fillRect(0, 0, w, h);
      var gr = c.createRadialGradient(cx, cy, 4, cx, cy, 126);
      gr.addColorStop(0, 'rgba(255,240,200,0.95)');
      gr.addColorStop(0.18, 'rgba(200,140,255,0.85)');
      gr.addColorStop(0.55, 'rgba(105,45,220,0.55)');
      gr.addColorStop(1, 'rgba(16,4,40,0)');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.lineCap = 'round';
      for (var i = 0; i < 5; i++) {
        c.strokeStyle = i % 2 ? 'rgba(255,215,120,0.75)' : 'rgba(190,130,255,0.8)';
        c.lineWidth = 6 - i * 0.7;
        c.beginPath();
        var a0 = i * Math.PI * 2 / 5;
        for (var s = 0; s <= 40; s++) {
          var k = s / 40;
          var a = a0 + k * Math.PI * 2.4;
          var r = 10 + k * 108;
          var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
          if (s === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
      }
      c.fillStyle = '#ffffff';
      for (var st = 0; st < 26; st++) {
        var sa = Math.random() * Math.PI * 2, sr = 20 + Math.random() * 96;
        c.globalAlpha = 0.5 + Math.random() * 0.5;
        c.beginPath(); c.arc(cx + Math.cos(sa) * sr, cy + Math.sin(sa) * sr, 1.2 + Math.random() * 1.2, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    });
  }

  /* Glowing next-region portal: rotating torus rings + shimmering vortex + ground glow + bobbing */
  function buildPortal(x, z) {
    var g = new T.Group(); g.position.set(x, 0, z);
    var inner = new T.Group(); inner.position.y = 2.05; g.add(inner);
    var ringMat = new T.MeshBasicMaterial({ color: 0xc37bff, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, fog: false });
    var ring = mesh(G.torus, ringMat, 1.5, 1.5, 1.5, 0, 0, 0); inner.add(ring);
    var ring2Mat = new T.MeshBasicMaterial({ color: 0xffd35a, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, fog: false });
    var ring2 = mesh(G.torus, ring2Mat, 1.2, 1.2, 1.2, 0, 0, 0); inner.add(ring2);
    var vortexMat = new T.MeshBasicMaterial({ map: vortexTex(), transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    var vortex = new T.Mesh(new T.CircleGeometry(1, 40), vortexMat); vortex.scale.set(1.42, 1.42, 1); inner.add(vortex);
    var coreMat = new T.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, fog: false });
    var core = mesh(G.sphere, coreMat, 0.5, 0.5, 0.5, 0, 0, 0.05); inner.add(core);
    var glowMat = new T.MeshBasicMaterial({ color: 0x9a4dff, transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    var glow = mesh(G.circle, glowMat, 2.7, 2.7, 1, 0, 0.06, 0); glow.rotation.x = -Math.PI / 2; g.add(glow);
    var grMat = new T.MeshBasicMaterial({ color: 0xffd35a, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    var gr = mesh(G.ring, grMat, 1.55, 1.55, 1, 0, 0.07, 0); gr.rotation.x = -Math.PI / 2; g.add(gr);
    var beamMat = new T.MeshBasicMaterial({ color: 0xb455ff, transparent: true, opacity: 0.14, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    var beam = new T.Mesh(new T.CylinderGeometry(1.0, 1.35, 7.5, 20, 1, true), beamMat); beam.position.y = 3.9; g.add(beam);
    var light = new T.PointLight(0xc37bff, 1.5, 16); light.position.set(0, 2.4, 0); g.add(light);
    return {
      group: g,
      update: function (dt, t) {
        inner.position.y = 2.05 + Math.sin(t * 1.6) * 0.14;
        ring.rotation.z += dt * 0.9;
        ring2.rotation.z -= dt * 1.4;
        vortex.rotation.z -= dt * 2.4;
        var pulse = 0.5 + 0.5 * Math.sin(t * 3.1);
        ringMat.opacity = 0.75 + pulse * 0.25;
        ring2Mat.opacity = 0.55 + (1 - pulse) * 0.4;
        vortexMat.opacity = 0.8 + pulse * 0.2;
        coreMat.opacity = 0.35 + pulse * 0.4;
        core.scale.setScalar(0.45 + pulse * 0.16);
        glowMat.opacity = 0.24 + pulse * 0.14;
        grMat.opacity = 0.55 + pulse * 0.35;
        var gs = 1.55 + pulse * 0.12; gr.scale.set(gs, gs, 1);
        beamMat.opacity = 0.1 + pulse * 0.07;
        light.intensity = 1.2 + pulse * 0.5;
      }
    };
  }

  /* ============================= REGION BUILDERS ============================= */
  var C = { x: function (v, a, b) { return Math.max(a, Math.min(b, v)); } };

  /* ---------- REGION 1 : 세마고등학교 운동장 ---------- */
  function buildField(group) {
    var g = group;
    g.add(skyDome(['#150d3a', '#7a2a5c', '#ff9a56']));
    var sun = mesh(G.sphere, new T.MeshBasicMaterial({ color: 0xffd88a, fog: false }), 18, 18, 18, -70, 22, -170); g.add(sun);
    var sunGlow = mesh(G.circle, new T.MeshBasicMaterial({ color: 0xffb06a, transparent: true, opacity: 0.35, fog: false, depthWrite: false }), 60, 60, 1, -70, 22, -168); g.add(sunGlow);

    var grassM = lam(0x3a6e3c), trackM = lam(0xb0503a), innerM = lam(0x3f8a4d), lineM = lam(0xf0ead8), whiteM = lam(0xf2f2f2);
    var grass = new T.Mesh(new T.PlaneGeometry(260, 260), grassM); grass.rotation.x = -Math.PI / 2; g.add(grass);
    var track = new T.Mesh(new T.PlaneGeometry(82, 54), trackM); track.rotation.x = -Math.PI / 2; track.position.y = 0.012; g.add(track);
    var inner = new T.Mesh(new T.PlaneGeometry(62, 34), innerM); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.024; g.add(inner);
    /* lane lines */
    [33, 30.5, 28].forEach(function (x) {
      g.add(box(lineM, 0.16, 0.01, 52, -x, 0.03, 0)); g.add(box(lineM, 0.16, 0.01, 52, x, 0.03, 0));
    });
    [18.5, 16].forEach(function (z) {
      g.add(box(lineM, 80, 0.01, 0.16, 0, 0.03, -z)); g.add(box(lineM, 80, 0.01, 0.16, 0, 0.03, z));
    });
    var mid = mesh(G.ring, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false }), 4.5, 4.5, 1, 0, 0.04, 0);
    mid.rotation.x = -Math.PI / 2; g.add(mid);
    g.add(box(lineM, 0.18, 0.01, 34, 0, 0.04, 0)); /* halfway? vertical */

    /* soccer goals */
    function goal(z, dir) {
      var gg = new T.Group(); gg.position.set(0, 0, z); g.add(gg);
      var w = 9, h = 2.6;
      gg.add(box(whiteM, 0.18, h, 0.18, -w / 2, h / 2, 0)); gg.add(box(whiteM, 0.18, h, 0.18, w / 2, h / 2, 0));
      gg.add(box(whiteM, w + 0.18, 0.18, 0.18, 0, h, 0));
      var netM = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, side: T.DoubleSide });
      var back = new T.Mesh(new T.PlaneGeometry(w, h), netM); back.position.set(0, h / 2, dir * 1.8); gg.add(back);
      var top = new T.Mesh(new T.PlaneGeometry(w, 1.8), netM); top.rotation.x = -Math.PI / 2; top.position.set(0, h, dir * 0.9); gg.add(top);
      var s1 = new T.Mesh(new T.PlaneGeometry(1.8, h), netM); s1.rotation.y = Math.PI / 2; s1.position.set(-w / 2, h / 2, dir * 0.9); gg.add(s1);
      var s2 = new T.Mesh(new T.PlaneGeometry(1.8, h), netM); s2.rotation.y = Math.PI / 2; s2.position.set(w / 2, h / 2, dir * 0.9); gg.add(s2);
    }
    goal(-23, -1); goal(23, 1);

    /* bleachers on +X side */
    var seatCols = [0x4f6ad8, 0xd85a5a, 0xe0b84a, 0x58b878, 0x9a6ad8];
    var bleacherM = lam(0x8a90a8);
    for (var i = 0; i < 5; i++) {
      var hgt = 0.6 * (i + 1);
      var bx = 30 + i * 2.1;
      g.add(box(bleacherM, 2.1, hgt, 46, bx, hgt / 2, 0));
      for (var s = -10; s <= 10; s++) {
        if (Math.random() < 0.55) {
          g.add(box(lam(seatCols[(i + s + 30) % 5]), 0.9, 0.25, 1.1, bx + 0.4, hgt + 0.12, s * 2.1));
        }
      }
    }

    /* school building silhouette */
    var bldM = lam(0x57486a), bldM2 = lam(0x43365a);
    var bld = new T.Group(); bld.position.set(0, 0, -52); g.add(bld);
    bld.add(box(bldM, 60, 19, 12, 0, 9.5, 0));
    bld.add(box(bldM2, 60.5, 1.2, 12.5, 0, 19.4, 0));
    var wtex = windowTex(14, 5, '#ffd88a', '#4a3d5e', 0.36);
    var wp = new T.Mesh(new T.PlaneGeometry(56, 13), new T.MeshBasicMaterial({ map: wtex, fog: false })); wp.position.set(0, 9.5, 6.05); bld.add(wp);
    var sign = new T.Mesh(new T.PlaneGeometry(26, 4.4), new T.MeshBasicMaterial({ map: signTex('세마고등학교', 'rgba(20,12,36,0.85)', '#ffe9a8'), fog: false, transparent: true }));
    sign.position.set(0, 19.6, 6.1); bld.add(sign);
    /* clock tower */
    bld.add(box(bldM2, 9, 25, 9, 23, 12.5, 1)); bld.add(box(bldM2, 10, 1, 10, 23, 25.4, 1));
    var clock = mesh(G.circle, new T.MeshBasicMaterial({ color: 0xfff2cc, fog: false }), 5, 5, 1, 23, 19, 6); bld.add(clock);
    bld.add(box(lam(0x2a2030), 0.3, 1.8, 0.2, 23, 19.5, 6.1)); bld.add(box(lam(0x2a2030), 1.2, 0.3, 0.2, 23.4, 19, 6.1));

    /* floodlight towers */
    var poleM = lam(0x8a8fa8), lampM = new T.MeshBasicMaterial({ color: 0xfff2c8, fog: false });
    [[-31, -20], [31, -20], [-31, 20], [31, 20]].forEach(function (p) {
      g.add(mesh(G.cyl, poleM, 0.35, 15, 0.35, p[0], 7.5, p[1]));
      var lamp = box(lampM, 4.2, 1.9, 0.5, p[0], 15.2, p[1]); lamp.rotation.y = p[0] > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(lamp);
    });

    /* dimensional rift in the sky */
    var rift = new T.Group(); rift.position.set(0, 30, -84); rift.rotation.x = 0.32; g.add(rift);
    var riftRingM = new T.MeshBasicMaterial({ color: 0xb455ff, transparent: true, opacity: 0.92, fog: false, blending: T.AdditiveBlending, depthWrite: false });
    rift.add(mesh(G.torus, riftRingM, 12, 12, 12, 0, 0, 0));
    rift.add(mesh(G.torus, new T.MeshBasicMaterial({ color: 0xff5ab0, transparent: true, opacity: 0.6, fog: false, blending: T.AdditiveBlending, depthWrite: false }), 9, 9, 9, 0, 0, 0));
    rift.add(mesh(G.circle, new T.MeshBasicMaterial({ color: 0x12001f, fog: false, side: T.DoubleSide }), 22, 22, 1, 0, 0, -0.1));

    /* flood light towers as actual lights: 2 point lights only */
    var pl1 = new T.PointLight(0xfff0c8, 0.8, 60); pl1.position.set(-24, 14, 18); g.add(pl1);
    var pl2 = new T.PointLight(0xffb070, 0.9, 80); pl2.position.set(0, 12, -30); g.add(pl2);
    var hemi = new T.HemisphereLight(0xffb27a, 0x35402e, 0.95); g.add(hemi);
    var dir = new T.DirectionalLight(0xffb070, 1.3); dir.position.set(-30, 50, 30); g.add(dir);

    return {
      clamp: function (p) { p.x = C.x(p.x, -27, 27); p.z = C.x(p.z, -21, 21); },
      update: function (dt, t) {
        rift.rotation.z += dt * 0.35;
        riftRingM.opacity = 0.75 + Math.sin(t * 3) * 0.18;
        sunGlow.material.opacity = 0.28 + Math.sin(t * 1.3) * 0.08;
      }
    };
  }

  /* ---------- REGION 2 : 교무실 ---------- */
  function buildOffice(group) {
    var g = group;
    g.add(skyDome(['#07030e', '#1e0818', '#3e1022']));
    var floorM = lam(0x67587a);
    var floor = new T.Mesh(new T.PlaneGeometry(64, 44), floorM); floor.rotation.x = -Math.PI / 2; g.add(floor);
    /* aisle carpet */
    var aisle = new T.Mesh(new T.PlaneGeometry(4.4, 40), lam(0x8a3246)); aisle.rotation.x = -Math.PI / 2; aisle.position.y = 0.02; g.add(aisle);

    var wallM = lam(0x4e4268), wallM2 = lam(0x3a3052);
    g.add(box(wallM, 64, 14, 1, 0, 7, -22));
    g.add(box(wallM, 1, 14, 44, -32, 7, 0));
    g.add(box(wallM, 1, 14, 44, 32, 7, 0));
    g.add(box(wallM, 64, 14, 1, 0, 7, 22));
    g.add(box(wallM2, 66, 0.6, 46, 0, 14, 0));
    /* wall trim */
    g.add(box(lam(0x3d3148), 64, 0.5, 0.3, 0, 4.2, -21.4));

    /* windows on left wall showing crimson sky */
    var winTex = canvasTex(32, 64, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#3a0c22'); gr.addColorStop(0.6, '#8a1c3a'); gr.addColorStop(1, '#ff5a5a');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(w / 2 - 1, 0, 2, h); c.fillRect(0, h / 2 - 1, w, 2);
    });
    var frameM = lam(0x14101c);
    [-11, 0, 11].forEach(function (z) {
      var wm = new T.Mesh(new T.PlaneGeometry(7, 7), new T.MeshBasicMaterial({ map: winTex, fog: false }));
      wm.position.set(-31.4, 7, z); wm.rotation.y = Math.PI / 2; g.add(wm);
      g.add(box(frameM, 0.2, 0.4, 7.8, -31.5, 3.4, z)); g.add(box(frameM, 0.2, 0.4, 7.8, -31.5, 10.6, z));
    });

    /* chalkboards on back wall */
    var board = box(lam(0x1c3b2e), 13, 3.4, 0.16, 0, 5.2, -21.4); g.add(board);
    g.add(box(lam(0x6a4a2a), 13.4, 0.2, 0.3, 0, 3.45, -21.3));
    var chalk = new T.Mesh(new T.PlaneGeometry(12.6, 3.0), new T.MeshBasicMaterial({ map: chalkTex(), fog: false })); chalk.position.set(0, 5.2, -21.3); g.add(chalk);
    var board2 = box(lam(0x1c3b2e), 7, 2.4, 0.16, -16, 5.2, -21.4); g.add(board2);
    var board3 = box(lam(0x1c3b2e), 7, 2.4, 0.16, 16, 5.2, -21.4); g.add(board3);

    /* rows of teachers' desks */
    var deskM = lam(0x4a3427), topM = lam(0x6b4a35), monM = lam(0x15131c), chairM = lam(0x2a2a3a);
    var scrA = new T.MeshBasicMaterial({ color: 0x7fe6ff, fog: false }), scrB = new T.MeshBasicMaterial({ color: 0xff5c7a, fog: false });
    var zs = [-8, 0, 8], xs = [-18, -12, -6, 6, 12, 18];
    for (var r = 0; r < zs.length; r++) for (var c = 0; c < xs.length; c++) {
      var dx = xs[c], dz = zs[r];
      var dg = new T.Group(); dg.position.set(dx, 0, dz); dg.rotation.y = r === 1 ? 0.08 : (r === 2 ? -0.06 : 0); g.add(dg);
      dg.add(box(deskM, 2.2, 0.78, 1.0, 0, 0.39, 0));
      dg.add(box(topM, 2.5, 0.1, 1.25, 0, 0.82, 0));
      dg.add(box(monM, 0.78, 0.52, 0.08, 0, 1.16, -0.12));
      var scr = new T.Mesh(new T.PlaneGeometry(0.64, 0.4), Math.random() < 0.3 ? scrB : scrA); scr.position.set(0, 1.16, -0.07); dg.add(scr);
      dg.add(box(chairM, 0.72, 0.08, 0.72, 0, 0.5, 0.95));
      dg.add(box(chairM, 0.72, 0.72, 0.08, 0, 0.86, 1.28));
      dg.add(box(chairM, 0.1, 0.5, 0.1, 0, 0.25, 0.95));
    }

    /* filing cabinets & boxes on sides */
    for (var f = 0; f < 4; f++) {
      g.add(box(lam(0x3a3444), 1.3, 2.3, 0.7, -27 + f * 1.5, 1.15, -21)); 
      g.add(box(lam(0x3a3444), 1.3, 2.3, 0.7, 27 - f * 1.5, 1.15, -21));
    }
    for (var f2 = 0; f2 < 3; f2++) {
      g.add(box(lam(0x3a3444), 1.3, 2.3, 0.7, -31.3, 1.15, 6 + f2 * 2.2));
    }

    /* ceiling fluorescent bars */
    var tubeM = new T.MeshBasicMaterial({ color: 0xe4f4ff, fog: false });
    [[-18, -10], [-6, -10], [6, -10], [18, -10], [-18, 8], [-6, 8], [6, 8], [18, 8]].forEach(function (p) {
      g.add(box(lam(0x1a1622), 4.4, 0.18, 0.7, p[0], 13.62, p[1]));
      g.add(box(tubeM, 4.0, 0.1, 0.42, p[0], 13.5, p[1]));
    });

    /* crimson dimensional rift at back center */
    var rift = new T.Group(); rift.position.set(0, 5.4, -21.2); g.add(rift);
    var riftM = new T.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.85, fog: false, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    var rf = new T.Mesh(new T.PlaneGeometry(2.6, 6.4), riftM); rift.add(rf);
    var rr = mesh(G.torus, new T.MeshBasicMaterial({ color: 0xb455ff, transparent: true, opacity: 0.8, fog: false, blending: T.AdditiveBlending, depthWrite: false }), 1.5, 3.2, 1.5, 0, 0, 0); rift.add(rr);
    var rr2 = mesh(G.torus, new T.MeshBasicMaterial({ color: 0xff5a8a, transparent: true, opacity: 0.5, fog: false, blending: T.AdditiveBlending, depthWrite: false }), 2.1, 4.4, 2.1, 0, 0, -0.1); rift.add(rr2);

    var hemi = new T.HemisphereLight(0xa693d6, 0x3a2c40, 0.9); g.add(hemi);
    g.add(new T.AmbientLight(0x8a7ab8, 1.05));
    var pCrim = new T.PointLight(0xff3a5e, 1.35, 32); pCrim.position.set(0, 4, -17); g.add(pCrim);
    var pCold1 = new T.PointLight(0xcfe4ff, 1.1, 42); pCold1.position.set(-12, 11, -4); g.add(pCold1);
    var pCold2 = new T.PointLight(0xcfe4ff, 1.1, 42); pCold2.position.set(12, 11, 4); g.add(pCold2);
    var pWarm = new T.PointLight(0xffc48a, 0.85, 40); pWarm.position.set(0, 10, 8); g.add(pWarm);

    return {
      /* walkable area = the whole teachers' office (floor 64×44). Wall inner faces are at x=±31.5, z=±21.5
         (1-thick walls centred on x=±32 / z=±22). Keep the body radius m (default 0.7 = player) clear of the
         wall so the player can walk right up to the visible walls without clipping outside or hitting invisible walls. */
      clamp: function (p, r) {
        var m = (r == null ? 0.7 : r);
        p.x = C.x(p.x, -31.5 + m, 31.5 - m);
        p.z = C.x(p.z, -21.5 + m, 21.5 - m);
      },
      /* keep the chase camera inside the room (0.5 inside the inner wall faces) so it never slips behind a wall */
      clampCam: function (p) { p.x = C.x(p.x, -31.0, 31.0); p.z = C.x(p.z, -21.0, 21.0); },
      bounds: { shape: 'rect', halfW: 31.5, halfD: 21.5, margin: 0.7 },
      update: function (dt, t) {
        riftM.opacity = 0.68 + Math.sin(t * 4) * 0.22;
        rr.rotation.z += dt * 0.6; rr2.rotation.z -= dt * 0.4;
        pCrim.intensity = 1.0 + Math.sin(t * 4) * 0.3;
      }
    };
  }

  /* ---------- REGION 3 : 교장실 ---------- */
  function buildPrincipal(group) {
    var g = group;
    g.add(skyDome(['#0d0716', '#3a1820', '#6b3418']));
    var mtex = marbleTex('#d8cfc0', '#2c2438'); mtex.repeat.set(18, 12);
    var floor = new T.Mesh(new T.PlaneGeometry(64, 44), new T.MeshLambertMaterial({ map: mtex })); floor.rotation.x = -Math.PI / 2; g.add(floor);
    /* red carpet with gold trim */
    var carpet = new T.Mesh(new T.PlaneGeometry(5.6, 42), lam(0x8a1420)); carpet.rotation.x = -Math.PI / 2; carpet.position.y = 0.03; g.add(carpet);
    g.add(box(lam(0xe7b63c), 0.24, 0.02, 42, -2.9, 0.04, 0));
    g.add(box(lam(0xe7b63c), 0.24, 0.02, 42, 2.9, 0.04, 0));

    var wallM = lam(0x3a2218), wallM2 = lam(0x261612);
    g.add(box(wallM, 64, 16, 1, 0, 8, -22));
    g.add(box(wallM, 1, 16, 44, -32, 8, 0));
    g.add(box(wallM, 1, 16, 44, 32, 8, 0));
    g.add(box(wallM, 64, 16, 1, 0, 8, 22));
    g.add(box(wallM2, 66, 0.6, 46, 0, 16, 0));
    /* wainscot gold trim */
    g.add(box(lam(0x8a5a2a), 64, 0.3, 0.25, 0, 3.2, -21.45));
    g.add(box(lam(0x8a5a2a), 0.25, 0.3, 44, -31.45, 3.2, 0));
    g.add(box(lam(0x8a5a2a), 0.25, 0.3, 44, 31.45, 3.2, 0));

    /* golden pillars along both sides */
    var pilM = lam(0x6a4424, 0x1a0f04), capM = lam(0xc9962f, 0x3a2606);
    [-16, -6, 4, 14].forEach(function (z) {
      [-21, 21].forEach(function (x) {
        g.add(mesh(G.cyl, pilM, 1.7, 13, 1.7, x, 6.5, z));
        g.add(box(capM, 2.5, 0.7, 2.5, x, 13.1, z));
        g.add(box(capM, 2.4, 0.6, 2.4, x, 0.3, z));
      });
    });

    /* trophies on marble pedestals */
    var pedM = lam(0xd8cfc0), goldM = lam(0xf2c14e, 0x6a4a10);
    [[-17.5, -12], [-17.5, -5], [-17.5, 2], [-17.5, 9], [17.5, -12], [17.5, -5], [17.5, 2], [17.5, 9]].forEach(function (p) {
      g.add(box(pedM, 1.4, 1.1, 1.4, p[0], 0.55, p[1]));
      g.add(box(capM, 1.55, 0.12, 1.55, p[0], 1.16, p[1]));
      g.add(mesh(G.cyl, goldM, 0.2, 0.42, 0.2, p[0], 1.43, p[1]));
      g.add(mesh(G.cyl, goldM, 0.62, 0.55, 0.62, p[0], 1.9, p[1]));
      g.add(mesh(G.sphere, goldM, 0.3, 0.3, 0.3, p[0], 2.24, p[1]));
    });

    /* huge mahogany desk at the back */
    var mahM = lam(0x5a2a18, 0x140602), mahM2 = lam(0x70361f, 0x1a0804);
    g.add(box(mahM, 10.5, 2.5, 3.0, 0, 1.25, -17.4));
    g.add(box(mahM2, 11.2, 0.28, 3.8, 0, 2.64, -17.4));
    g.add(box(goldM, 11.3, 0.1, 3.9, 0, 2.5, -17.4));
    g.add(box(mahM, 3.6, 4.8, 0.8, 0, 2.4, -20.4));
    g.add(box(mahM2, 4.2, 0.5, 1.2, 0, 4.9, -20.4));
    /* desk name plate */
    g.add(box(goldM, 2.4, 0.7, 0.12, 0, 2.8, -15.9));

    /* stained-glass rift window on back wall.
       Depth layering (wall front face is z=-21.50): pane -21.34, arch -21.38, mullions -21.35..-21.13.
       The arch is an upper half-disc that only touches the pane along its top edge instead of overlapping it,
       so no two window faces are ever coplanar (this used to z-fight/flicker while the camera moved). */
    var stex = stainedTex();
    var winM = new T.MeshBasicMaterial({ map: stex, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    var win = new T.Mesh(new T.PlaneGeometry(11, 10.5), winM); win.position.set(0, 9.2, -21.34); g.add(win);
    var winTop = new T.Mesh(new T.CircleGeometry(5.5, 40, 0, Math.PI), winM); winTop.position.set(0, 14.45, -21.38); g.add(winTop);
    g.add(box(lam(0x2a1a14), 0.5, 10.5, 0.22, -5.6, 9.2, -21.24));
    g.add(box(lam(0x2a1a14), 0.5, 10.5, 0.22, 5.6, 9.2, -21.24));
    g.add(box(lam(0x2a1a14), 11.7, 0.5, 0.22, 0, 3.9, -21.24));

    /* chandelier */
    var chand = new T.Group(); chand.position.set(0, 12.4, -3); g.add(chand);
    chand.add(mesh(G.torus, goldM, 4.4, 4.4, 4.4, 0, 0, 0)); chand.rotation.x = Math.PI / 2;
    var bulbM = new T.MeshBasicMaterial({ color: 0xfff0c0, fog: false });
    for (var bi = 0; bi < 8; bi++) {
      var ba = bi / 8 * Math.PI * 2;
      chand.add(mesh(G.sphere, bulbM, 0.42, 0.42, 0.42, Math.cos(ba) * 1.9, 0, Math.sin(ba) * 1.9));
    }

    /* floating dust sparks (static points) */
    var sparks = starField(60, 30); sparks.material.size = 0.5; sparks.material.color.setHex(0xffd9a0); g.add(sparks);

    var hemi = new T.HemisphereLight(0xffd9a0, 0x3a2a20, 0.95); g.add(hemi);
    var dir = new T.DirectionalLight(0xffc27a, 0.9); dir.position.set(0, 40, -20); g.add(dir);
    var pWin = new T.PointLight(0xb455ff, 1.0, 30); pWin.position.set(0, 8, -15); g.add(pWin);
    var pChand = new T.PointLight(0xffd9a0, 0.9, 34); pChand.position.set(0, 11, -3); g.add(pChand);

    return {
      /* walkable area = the whole marble room (floor 64×44). Wall inner faces are at x=±31.5, z=±21.5
         (1-thick walls centred on x=±32 / z=±22). Keep the body radius m (default 0.7 = player) clear of the
         wall so the player can walk right up to the visible walls without clipping outside or hitting invisible walls. */
      clamp: function (p, r) {
        var m = (r == null ? 0.7 : r);
        p.x = C.x(p.x, -31.5 + m, 31.5 - m);
        p.z = C.x(p.z, -21.5 + m, 21.5 - m);
      },
      /* keep the chase camera inside the room (0.5 inside the inner wall faces) so it never slips behind a wall */
      clampCam: function (p) { p.x = C.x(p.x, -31.0, 31.0); p.z = C.x(p.z, -21.0, 21.0); },
      bounds: { shape: 'rect', halfW: 31.5, halfD: 21.5, margin: 0.7 },
      update: function (dt, t) {
        winM.color.setRGB(1, 1, 1);
        chand.rotation.y += dt * 0.2;
        pWin.intensity = 0.85 + Math.sin(t * 2.5) * 0.25;
        pChand.intensity = 0.8 + Math.sin(t * 1.7) * 0.15;
      }
    };
  }

  /* ---------- REGION 4 : 2학년 2반 ---------- */
  function buildClassroom(group, scene) {
    var g = group;
    var domeTex = nebulaTex();
    var dome = new T.Mesh(new T.SphereGeometry(260, 20, 14), new T.MeshBasicMaterial({ map: domeTex, side: T.BackSide, fog: false, depthWrite: false }));
    dome.renderOrder = -10; g.add(dome);
    g.add(starField(500, 210));

    /* floating classroom floor */
    var floorM = lam(0x4a3a34), plankM = lam(0x3a2c28);
    var floor = new T.Mesh(new T.CircleGeometry(21, 40), floorM); floor.rotation.x = -Math.PI / 2; g.add(floor);
    for (var pl = -16; pl <= 16; pl += 4) g.add(box(plankM, 0.12, 0.02, 40, pl, 0.015, 0));
    /* broken edge debris */
    for (var d = 0; d < 22; d++) {
      var da = Math.random() * Math.PI * 2, dr = 20.5 + Math.random() * 4;
      var db = box(plankM, 1 + Math.random() * 2.5, 0.3, 1 + Math.random() * 2, Math.cos(da) * dr, -0.2 + Math.random() * 1.2, Math.sin(da) * dr);
      db.rotation.set(Math.random(), Math.random() * 3, Math.random()); g.add(db);
    }
    /* scattered books */
    var bookCols = [0xd85a5a, 0x4f6ad8, 0xe0b84a, 0x58b878, 0x9a6ad8, 0xe8e2d0];
    for (var b = 0; b < 26; b++) {
      var ba = Math.random() * Math.PI * 2, br = 4 + Math.random() * 15;
      var bk = box(lam(bookCols[b % 6]), 0.7, 0.1, 0.9, Math.cos(ba) * br, 0.06 + Math.random() * 0.05, Math.sin(ba) * br);
      bk.rotation.y = Math.random() * 3; g.add(bk);
    }

    /* orbiting desks & chairs */
    var deskM = lam(0x6b4a35), legM = lam(0x3a3428), chairM = lam(0x2a2a3a);
    var floaters = [];
    for (var i = 0; i < 12; i++) {
      var fg = new T.Group();
      fg.add(box(deskM, 2.2, 0.12, 1.1, 0, 0, 0));
      fg.add(box(legM, 0.12, 0.9, 0.12, -0.9, -0.5, -0.4)); fg.add(box(legM, 0.12, 0.9, 0.12, 0.9, -0.5, -0.4));
      fg.add(box(legM, 0.12, 0.9, 0.12, -0.9, -0.5, 0.4)); fg.add(box(legM, 0.12, 0.9, 0.12, 0.9, -0.5, 0.4));
      fg.add(box(chairM, 0.7, 0.08, 0.7, 0.2, -0.15, 1.0));
      fg.add(box(chairM, 0.7, 0.7, 0.08, 0.2, 0.15, 1.3));
      g.add(fg);
      floaters.push({ g: fg, ang: (i / 12) * Math.PI * 2, rad: 13.5 + (i % 3) * 1.8, y: 2.6 + (i % 4) * 1.7, sp: 0.14 + (i % 3) * 0.05, tilt: (i % 2 ? 1 : -1) * 0.25 });
    }
    /* floating books / papers */
    for (var fb = 0; fb < 10; fb++) {
      var pg = box(lam(bookCols[fb % 6]), 0.6, 0.08, 0.8, 0, 0, 0);
      g.add(pg);
      floaters.push({ g: pg, ang: fb * 0.7, rad: 5 + (fb % 4) * 3, y: 1.5 + (fb % 3) * 1.4, sp: 0.22 + (fb % 3) * 0.08, tilt: fb * 0.4 });
    }

    /* chalkboard portal to 동현월드 */
    var portal = new T.Group(); portal.position.set(0, 3.6, -17.5); portal.rotation.x = -0.08; g.add(portal);
    portal.add(box(lam(0x1b2a22), 13, 5.8, 0.4, 0, 0, 0));
    portal.add(box(lam(0x6a4a2a), 13.6, 0.35, 0.6, 0, -2.9, 0.1));
    var pDiscM = new T.MeshBasicMaterial({ color: 0x07000f, fog: false });
    var pDisc = mesh(G.circle, pDiscM, 5.2, 4.0, 1, 0, 0, 0.24); portal.add(pDisc);
    var swirlM = new T.MeshBasicMaterial({ color: 0xc17bff, transparent: true, opacity: 0.9, fog: false, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    var swirl = mesh(G.torus, swirlM, 2.2, 1.65, 2.2, 0, 0, 0.3); portal.add(swirl);
    var swirl2 = mesh(G.torus, new T.MeshBasicMaterial({ color: 0xffd35a, transparent: true, opacity: 0.65, fog: false, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), 1.6, 1.2, 1.6, 0, 0, 0.34); portal.add(swirl2);
    var pGlowM = new T.MeshBasicMaterial({ color: 0x9a4dff, transparent: true, opacity: 0.28, fog: false, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    portal.add(mesh(G.circle, pGlowM, 8, 6.4, 1, 0, 0, 0.2));

    /* broken hanging lamps */
    g.add(box(lam(0x1a1622), 4.2, 0.18, 0.6, -12, 9, 6));
    g.add(box(new T.MeshBasicMaterial({ color: 0xe4dcff, fog: false }), 3.6, 0.08, 0.35, -12, 8.88, 6));
    g.add(mesh(G.cyl, lam(0x1a1622), 0.08, 3, 0.08, -12, 10.5, 6));

    var hemi = new T.HemisphereLight(0x9a7cff, 0x261a3a, 1.0); g.add(hemi);
    var dir = new T.DirectionalLight(0xffc36b, 0.75); dir.position.set(12, 30, 14); g.add(dir);
    var pA = new T.PointLight(0x9d4dff, 1.25, 55); pA.position.set(0, 9, 0); g.add(pA);
    var pB = new T.PointLight(0xb455ff, 1.0, 30); pB.position.set(0, 4, -13); g.add(pB);

    var applyEnding = function () {
      var warm = canvasTex(4, 256, function (c, w, h) {
        var gr = c.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#1b3a7a'); gr.addColorStop(0.55, '#ff8a5a'); gr.addColorStop(1, '#ffe0a0');
        c.fillStyle = gr; c.fillRect(0, 0, w, h);
      });
      dome.material.map = warm; dome.material.needsUpdate = true;
      portal.visible = false;
      pA.color.setHex(0xffc070); pA.intensity = 0.9;
      pB.intensity = 0.0;
      dir.intensity = 1.15;
      if (scene && scene.fog) { scene.fog.color.setHex(0xffb070); scene.fog.near = 28; scene.fog.far = 120; }
      if (scene) scene.background = new T.Color(0xffb070);
    };

    return {
      /* walkable area = the round floating classroom floor (CircleGeometry radius 21). Keep the body radius m
         (default 0.7 = player) on the disc so the player can walk right up to the visible edge without stepping off. */
      clamp: function (p, r) {
        var R = 21 - (r == null ? 0.7 : r);
        var len = Math.sqrt(p.x * p.x + p.z * p.z);
        if (len > R) { p.x = p.x / len * R; p.z = p.z / len * R; }
      },
      bounds: { shape: 'circle', radius: 21, margin: 0.7 },
      applyEnding: applyEnding,
      /* hide orbiting desks/books during cinematic shots so nothing blocks the camera */
      setCinematic: function (on) {
        for (var fi = 0; fi < floaters.length; fi++) floaters[fi].g.visible = !on;
      },
      update: function (dt, t) {
        swirl.rotation.z += dt * 0.8; swirl2.rotation.z -= dt * 0.5;
        pGlowM.opacity = 0.2 + Math.sin(t * 3.2) * 0.1;
        for (var i = 0; i < floaters.length; i++) {
          var f = floaters[i];
          f.ang += f.sp * dt;
          f.g.position.set(Math.cos(f.ang) * f.rad, f.y + Math.sin(t * 1.3 + i) * 0.45, Math.sin(f.ang) * f.rad);
          f.g.rotation.y += f.sp * dt * 0.8;
          f.g.rotation.z = f.tilt + Math.sin(t * 0.9 + i) * 0.15;
        }
      }
    };
  }

  /* ============================= REGION DEFINITIONS ============================= */
  DS.REGIONS = [
    {
      id: 0, name: '세마고등학교 운동장', short: '운동장', sub: '제1지역 · 노을빛 운동장', icon: '🏟️',
      bgm: 'field', bossBgm: 'boss1', fog: 0xff9a6a, fogNear: 40, fogFar: 150, bg: 0x1a1038,
      spawn: { x: 0, z: 15, yaw: Math.PI }, bossSpawn: { x: 0, z: -11 },
      build: buildField,
      boss: { kind: 'kim', name: '축구왕 김민규', title: '운동장의 폭군', hp: 2450, atk: 22, speed: 3.4, radius: 1.5, exp: 220, gold: [220, 320], stones: [5, 8] },
      mobs: [
        { name: '잔디 슬라임', style: 'blob', colors: { primary: 0x6bd44a, eyes: 0xfff8b0 }, hp: 72, atk: 11, speed: 3.1, radius: 0.85, range: 2.0, atkCd: 2.2, exp: 20, scale: 1.0 },
        { name: '체육복 망령', style: 'humanoid', headgear: 'none', colors: { primary: 0xd85a4a, secondary: 0x2a2a3a, pants: 0x23233a, shoes: 0x14141e, skin: 0xb9c4d6, hair: 0x1c1c24, eyes: 0x7dff9a }, eyeGlow: 0x2a7a3a, hp: 88, atk: 13, speed: 3.8, radius: 0.8, range: 2.3, atkCd: 2.0, exp: 24, scale: 1.15 }
      ],
      elite: { name: '우두머리 잔디 슬라임', style: 'blob', colors: { primary: 0x3fa838, eyes: 0xffe066 }, hp: 300, atk: 18, speed: 3.0, radius: 1.25, range: 2.6, atkCd: 2.4, exp: 80, scale: 1.6 },
      spawnPoints: [[-18, 4], [18, 6], [-12, -6], [14, -8], [-22, -2], [22, 0], [0, -4], [8, 12], [-9, 12]],
      eliteSpawn: [20, -12],
      eliteRespawn: 26, mobRespawn: 4
    },
    {
      id: 1, name: '교무실', short: '교무실', sub: '제2지역 · 심야의 교무실', icon: '🏢',
      bgm: 'office', bossBgm: 'boss2', fog: 0x2a1230, fogNear: 26, fogFar: 82, bg: 0x0c0614,
      spawn: { x: 0, z: 11, yaw: Math.PI }, bossSpawn: { x: 0, z: -8 },
      build: buildOffice,
      boss: { kind: 'head', name: '2학년 학년부장', title: '적발의 지배자', hp: 3875, atk: 30, speed: 3.6, radius: 1.5, exp: 380, gold: [420, 560], stones: [9, 13] },
      mobs: [
        { name: '서류 괴물', style: 'blob', colors: { primary: 0xe8e2d0, eyes: 0xff4d5e }, hp: 130, atk: 19, speed: 3.2, radius: 0.9, range: 2.0, atkCd: 2.1, exp: 32, scale: 1.05 },
        { name: '야근 망령', style: 'humanoid', headgear: 'glass', colors: { primary: 0x3a3a52, secondary: 0x1c1c2c, pants: 0x222234, shoes: 0x101018, skin: 0xa8b4c8, hair: 0x16161e, eyes: 0xff5a6a }, eyeGlow: 0x6a1020, hp: 150, atk: 23, speed: 4.0, radius: 0.8, range: 2.4, atkCd: 2.0, exp: 38, scale: 1.15 }
      ],
      elite: { name: '부장급 서류 괴물', style: 'blob', colors: { primary: 0xd8d0b8, eyes: 0xff3d5e }, hp: 560, atk: 30, speed: 3.2, radius: 1.25, range: 2.6, atkCd: 2.4, exp: 130, scale: 1.65 },
      spawnPoints: [[-14, 6], [14, 8], [-10, -8], [12, -9], [-16, -2], [17, 0], [0, 2], [6, 10], [-7, 10]],
      eliteSpawn: [15, -10],
      eliteRespawn: 28, mobRespawn: 4
    },
    {
      id: 2, name: '교장실', short: '교장실', sub: '제3지역 · 황금의 교장실', icon: '👑',
      bgm: 'royal', bossBgm: 'boss3', fog: 0x2c1418, fogNear: 24, fogFar: 68, bg: 0x0e0712,
      spawn: { x: 0, z: 11, yaw: Math.PI }, bossSpawn: { x: 0, z: -8 },
      build: buildPrincipal,
      boss: { kind: 'principal', name: '세마고등학교장', title: '황금의 권좌', hp: 5750, atk: 40, speed: 3.2, radius: 1.7, exp: 620, gold: [700, 900], stones: [14, 19] },
      mobs: [
        { name: '황금 흉상', style: 'crystal', colors: { primary: 0xe0b84a, glow: 0x6a4a10 }, hp: 210, atk: 27, speed: 3.3, radius: 0.95, range: 2.1, atkCd: 2.1, exp: 46, scale: 1.0 },
        { name: '교장실 경비', style: 'humanoid', headgear: 'helmet', colors: { primary: 0x8a7430, secondary: 0x3a2c14, pants: 0x2a2214, shoes: 0x16120a, skin: 0xc8b8a0, hair: 0x2a2218, eyes: 0xffe066 }, eyeGlow: 0x7a5a10, hp: 250, atk: 33, speed: 3.6, radius: 0.85, range: 2.5, atkCd: 2.0, exp: 54, scale: 1.2, weapon: 'sword', weaponColor: 0xffd35a }
      ],
      elite: { name: '황금 거상', style: 'crystal', colors: { primary: 0xffd35a, glow: 0x8a5f10 }, hp: 800, atk: 42, speed: 3.3, radius: 1.35, range: 2.8, atkCd: 2.4, exp: 190, scale: 1.7 },
      spawnPoints: [[-12, 6], [12, 7], [-9, -8], [10, -9], [-14, -1], [14, 1], [0, 1], [6, 9], [-6, 9]],
      eliteSpawn: [13, -9],
      eliteRespawn: 30, mobRespawn: 4
    },
    {
      id: 3, name: '2학년 2반', short: '2학년 2반', sub: '최종지역 · 무너진 교실', icon: '🌌',
      bgm: 'cosmic', bossBgm: 'boss4', fog: 0x160a2c, fogNear: 28, fogFar: 86, bg: 0x05020f,
      spawn: { x: 0, z: 12, yaw: Math.PI }, bossSpawn: { x: 0, z: -7 },
      build: buildClassroom,
      boss: { kind: 'dong', name: '닥터 동', title: '동현월드의 지배자', hp: 9250, atk: 48, speed: 3.8, radius: 1.7, exp: 1000, gold: [1200, 1600], stones: [24, 30] },
      mobs: [
        { name: '균열 파편', style: 'crystal', colors: { primary: 0x9d4dff, glow: 0x5a1ba8 }, hp: 280, atk: 35, speed: 3.6, radius: 1.0, range: 2.2, atkCd: 2.0, exp: 60, scale: 1.0 },
        { name: '동현 신도', style: 'humanoid', headgear: 'hood', colors: { primary: 0x4a2f8a, secondary: 0x1c1038, pants: 0x1a1030, shoes: 0x0c0818, skin: 0xb8b0d8, hair: 0x18122a, eyes: 0xc79bff }, eyeGlow: 0x7a2cff, hp: 320, atk: 42, speed: 3.9, radius: 0.85, range: 2.5, atkCd: 2.0, exp: 70, scale: 1.2, weapon: 'staff', weaponColor: 0x5a3a9a, orbColor: 0xc17bff }
      ],
      elite: { name: '거대 균열 파편', style: 'crystal', colors: { primary: 0xc17bff, glow: 0x7a2cff }, hp: 1000, atk: 54, speed: 3.6, radius: 1.4, range: 2.8, atkCd: 2.4, exp: 240, scale: 1.8 },
      spawnPoints: [[-11, 5], [11, 6], [-8, -8], [9, -8], [-13, -1], [13, 1], [0, 2], [6, 9], [-6, 9]],
      eliteSpawn: [12, -8],
      eliteRespawn: 30, mobRespawn: 4
    }
  ];

  /* @returns { group, body, mats, parts, extra } */
  function buildMobModel(def) {
    var cfg;
    if (def.style === 'blob') cfg = { colors: def.colors, scale: def.scale || 1 };
    if (def.style === 'crystal') return buildCrystal({ colors: def.colors, scale: def.scale || 1 });
    if (def.style === 'humanoid') {
      return buildHumanoid({
        scale: def.scale || 1, headgear: def.headgear || 'none', eyeGlow: def.eyeGlow || 0,
        weapon: def.weapon || 'none', colors: {
          skin: def.colors.skin, primary: def.colors.primary, secondary: def.colors.secondary,
          pants: def.colors.pants, shoes: def.colors.shoes, hair: def.colors.hair, eyes: def.colors.eyes,
          weapon: def.weaponColor != null ? def.weaponColor : 0xaaaacc, orb: def.orbColor != null ? def.orbColor : 0xb07bff
        }
      });
    }
    return buildBlob({ colors: def.colors, scale: def.scale || 1 });
  }

  return {
    G: G, lam: lam, basic: basic, mesh: mesh, box: box, canvasTex: canvasTex, disposeGroup: disposeGroup,
    skyDome: skyDome, windowTex: windowTex, signTex: signTex, starField: starField,
    buildHumanoid: buildHumanoid, buildBlob: buildBlob, buildCrystal: buildCrystal, buildDrone: buildDrone,
    buildBoss: buildBoss, buildMobModel: buildMobModel,
    teleCircle: teleCircle, teleCone: teleCone, teleRect: teleRect,
    buildBossRing: buildBossRing, buildPortal: buildPortal
  };
})();
