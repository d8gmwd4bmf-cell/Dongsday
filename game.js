/* 동스데이: 오픈월드 RPG — main game logic (three.js r160 global build) */
(function () {
  'use strict';
  var DS = window.DS, W = DS.W, A = DS.Audio, T = THREE;
  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var angDiff = function (a, b) { var d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  var rotateTowards = function (cur, target, step) { var d = angDiff(target, cur); return cur + clamp(d, -step, step); };
  var dist2 = function (ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); };

  /* ============================= DOM ============================= */
  var el = {};
  function cacheEls() {
    ['gl', 'titleScreen', 'btnContinue', 'btnStart', 'btnTitleGuide', 'btnTitleSound', 'btnTitleOpening', 'guideLine',
      'classScreen', 'classCards', 'classDetail', 'btnClassConfirm', 'btnClassBack',
      'hud', 'hudClassName', 'hudClassIcon', 'hudLv', 'hpFill', 'hpText', 'mpFill', 'mpText', 'expFill', 'expText', 'goldText', 'stoneText',
      'btnMenu', 'btnGuide', 'btnMap', 'btnEquip', 'questBox', 'questText', 'bossBar', 'bossName', 'bossPhase', 'bossHpFill',
      'regionBanner', 'warningBanner', 'warningText', 'bossReveal', 'bossRevealTitle', 'bossRevealName', 'toastWrap', 'dmgLayer',
      'narration', 'narrChapter', 'narrSpeaker', 'narrSpeakerText', 'narrText', 'narrStep', 'btnNarrNext', 'btnNarrSkip',
      'joyZone', 'joyBase', 'joyKnob', 'btnAttack', 'btnAuto', 'btnDodge', 'btnSkill1', 'btnSkill2', 'btnSkill3',
      'modalBack', 'modalCard', 'modalTitle', 'modalClose', 'modalBody',
      'respawnModal', 'respawnText', 'respawnNote', 'btnRespawn',
      'endingScreen', 'endingLines', 'endingQuote', 'endingStats', 'btnEndingContinue', 'btnEndingNew',
      'hitVignette', 'flashOverlay'].forEach(function (id) { el[id] = $(id); });
  }

  /* ============================= STATE ============================= */
  function freshState() {
    return {
      classId: null, level: 1, exp: 0, gold: 0, stones: 0,
      unlocked: [0], beaten: [false, false, false, false], region: 0,
      regionKills: [0, 0, 0, 0],
      inventory: [], equipped: { weapon: null, armor: null },
      kills: 0, deaths: 0, playTime: 0, startedAt: 0, clearedAt: 0,
      muted: false, tutorialSeen: false, endingSeen: false
    };
  }
  var S = freshState();
  var mode = 'title';
  var modalOpen = false, paused = false, respawnOpen = false, endingOpen = false;
  var modalCloseCb = null;
  var autoAttack = true;
  var selectedClass = 'warrior';

  /* ============================= ENGINE VARS ============================= */
  var renderer, scene, camera, clock;
  var titleScene, titleCam, titleGuide, titleRift, titleRing, titleT = 0, titleLineT = 0, titleLineIdx = 0;
  var pv = { renderer: null, scene: null, cam: null, model: null, t: 0, mode: null };
  var worldGroup = null, regionDef = null, regionRT = null;
  var player = null, boss = null;
  var enemies = [], projectiles = [], particles = [], telegs = [], rings = [], timers = [], fx = [], respawnQueue = [];
  var dmgPool = [], particleIdx = 0;
  var cam = { yaw: 0, pitch: 0.5, dist: 9.8, shake: 0 };
  var camCine = null;
  var joystick = { id: null, sx: 0, sy: 0, x: 0, y: 0 };
  var drag = { id: null, x: 0, y: 0, moved: 0 };
  var keys = {};
  var gameTime = 0, timeScale = 1, slowmoT = 0, regionBannerTimer = null;
  /* region gate (15 kills), boss trigger ring, next-region portal, Dr. Dong defeat cinematic */
  var BOSS_GATE_KILLS = 15, BOSS_TRIG_RADIUS = 3.1, PORTAL_RADIUS = 1.55;
  var bossRing = null, bossGateInside = false, portal = null, dongDefeat = null, finalReward = null, phaseWarnTimer = null;
  function regionKills(reg) {
    var i = reg != null ? reg : S.region;
    if (!Array.isArray(S.regionKills)) S.regionKills = [0, 0, 0, 0];
    return Math.max(0, parseInt(S.regionKills[i], 10) || 0);
  }
  /* cinematic narration state */
  var narrSeen = [], narrPending = [], narrHold = false, narrThenEnding = false;
  var narrState = { id: null, lines: [], speakers: [], idx: 0, full: '', shown: 0, typing: false, timer: null };
  /* in-game narration speaker badges (same look as the cinematic subtitle badges) */
  var NARR_SPEAKERS = {
    narr:      { key: 'narr',      label: '나레이션',   cls: 'spk-narr' },
    dong:      { key: 'dong',      label: '닥터 동',    cls: 'spk-dong' },
    seunghoon: { key: 'seunghoon', label: '플레이보이승훈', cls: 'spk-seunghoon' }
  };
  function narrSpeakerInfo(i) {
    var key = (narrState.speakers && narrState.speakers[i]) || 'narr';
    return NARR_SPEAKERS[key] || NARR_SPEAKERS.narr;
  }
  function narrApplySpeaker() {
    if (!el.narrSpeaker) return;
    var sp = narrSpeakerInfo(narrState.idx);
    el.narrSpeaker.classList.remove('spk-narr', 'spk-dong', 'spk-seunghoon');
    el.narrSpeaker.classList.add(sp.cls);
    if (el.narrSpeakerText) el.narrSpeakerText.textContent = sp.label;
  }
  /* narration cutscene camera: region intros stage 승훈 → boss reveal; boss encounters (enc_*) frame the boss directly (no 승훈) → smooth hand-back */
  var cut = {
    active: false, id: null, enc: false, cineProps: false, phase: null, t: 0, phaseT: 0, sh: null,
    shPos: new T.Vector3(), shYaw: 0, hasBoss: false, bossRef: null,
    bossPos: new T.Vector3(), bossYaw: 0, bossScale: 1.75, bannerOn: false, lastLook: new T.Vector3()
  };
  var cutBannerTimer = null;
  var camBlend = null;

  /* ============================= SAVE / LOAD ============================= */
  /* Backwards-compatible gear normalization: every save shape (missing slot/enh/reg, item-object equipped, legacy array) becomes a valid 1-weapon + 1-armor state */
  function normalizeItem(it, slotHint) {
    if (!it || typeof it !== 'object') return null;
    var slot = (it.slot === 'weapon' || it.slot === 'armor') ? it.slot : (slotHint || (it.atk != null && it.def == null ? 'weapon' : 'armor'));
    it.slot = slot;
    if (!it.id) it.id = 'it' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    if (!it.name) it.name = slot === 'weapon' ? '낡은 무기' : '낡은 방어구';
    it.tier = clamp(parseInt(it.tier, 10) || 0, 0, 4);
    it.enh = clamp(parseInt(it.enh, 10) || 0, 0, DS.ENHANCE_MAX);
    it.reg = Math.max(0, parseInt(it.reg, 10) || 0);
    if (!it.rarity) it.rarity = DS.tierOf(it).name;
    if (it.tier === 4 && !it.bossOnly) it.bossOnly = 'drdong';
    if (slot === 'weapon') {
      it.atk = Math.max(1, Math.round(Number(it.atk) || 8)); delete it.def; delete it.hp;
    } else {
      it.def = Math.max(0, Math.round(Number(it.def) || 2)); it.hp = Math.max(0, Math.round(Number(it.hp) || 10)); delete it.atk;
    }
    return it;
  }
  function normalizeGear(gr) {
    var inv = [], seenIds = {};
    var rawInv = gr && Array.isArray(gr.inventory) ? gr.inventory : (Array.isArray(gr) ? gr : []);
    for (var i = 0; i < rawInv.length; i++) {
      var it = normalizeItem(rawInv[i]);
      if (!it) continue;
      if (seenIds[it.id]) it.id = it.id + '_' + i;
      seenIds[it.id] = true;
      inv.push(it);
    }
    var eq = { weapon: null, armor: null };
    var rawEq = gr && gr.equipped && typeof gr.equipped === 'object' ? gr.equipped : {};
    ['weapon', 'armor'].forEach(function (slot) {
      var ref = rawEq[slot];
      if (!ref) return;
      var obj = (typeof ref === 'object') ? ref : null;
      var id = obj ? obj.id : ref;
      var found = null;
      for (var j = 0; j < inv.length; j++) if (inv[j].id === id) { found = inv[j]; break; }
      if (!found && obj) { found = normalizeItem(obj, slot); if (found) { if (seenIds[found.id]) found.id = found.id + '_eq'; seenIds[found.id] = true; inv.push(found); } }
      if (found && found.slot === slot) eq[slot] = found.id;
    });
    S.inventory = inv;
    S.equipped = eq;
  }

  function saveGame() {
    if (!S.classId) return false;
    try {
      localStorage.setItem('ds_class', S.classId);
      localStorage.setItem('ds_progress', JSON.stringify({
        v: 1, level: S.level, exp: S.exp, gold: S.gold, stones: S.stones,
        unlocked: S.unlocked, beaten: S.beaten, region: S.region,
        regionKills: S.regionKills,
        kills: S.kills, deaths: S.deaths, playTime: Math.round(S.playTime),
        startedAt: S.startedAt, clearedAt: S.clearedAt
      }));
      localStorage.setItem('ds_gear', JSON.stringify({ inventory: S.inventory, equipped: S.equipped }));
      localStorage.setItem('ds_meta', JSON.stringify({ v: 1, muted: S.muted, tutorialSeen: S.tutorialSeen, endingSeen: S.endingSeen, savedAt: Date.now() }));
      return true;
    } catch (e) { return false; }
  }
  function hasSave() {
    try { return !!localStorage.getItem('ds_class') && !!localStorage.getItem('ds_progress'); } catch (e) { return false; }
  }
  function clearSave() {
    try { ['ds_class', 'ds_progress', 'ds_gear', 'ds_meta', 'ds_narr'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    narrSeen = []; narrPending = [];
  }
  function readSaveSummary() {
    try {
      var cls = localStorage.getItem('ds_class');
      var pr = JSON.parse(localStorage.getItem('ds_progress') || '{}');
      if (!cls || !DS.CLASSES[cls]) return null;
      return { classId: cls, level: pr.level || 1, region: pr.region || 0, beaten: pr.beaten || [false, false, false, false] };
    } catch (e) { return null; }
  }
  function loadGame() {
    try {
      var cls = localStorage.getItem('ds_class');
      var pr = JSON.parse(localStorage.getItem('ds_progress') || 'null');
      var gr = JSON.parse(localStorage.getItem('ds_gear') || 'null');
      var me = JSON.parse(localStorage.getItem('ds_meta') || 'null') || {};
      if (!cls || !DS.CLASSES[cls] || !pr) return false;
      var muted = S.muted, tut = S.tutorialSeen;
      S = freshState();
      S.classId = cls;
      S.level = Math.max(1, pr.level || 1); S.exp = pr.exp || 0;
      S.gold = pr.gold || 0; S.stones = pr.stones || 0;
      S.unlocked = Array.isArray(pr.unlocked) ? pr.unlocked : [0];
      S.beaten = Array.isArray(pr.beaten) && pr.beaten.length === 4 ? pr.beaten : [false, false, false, false];
      S.regionKills = [0, 0, 0, 0];
      if (Array.isArray(pr.regionKills)) {
        for (var rk = 0; rk < 4; rk++) S.regionKills[rk] = Math.max(0, parseInt(pr.regionKills[rk], 10) || 0);
      }
      S.region = clamp(pr.region || 0, 0, 3);
      S.kills = pr.kills || 0; S.deaths = pr.deaths || 0; S.playTime = pr.playTime || 0;
      S.startedAt = pr.startedAt || Date.now(); S.clearedAt = pr.clearedAt || 0;
      if (gr) { S.inventory = Array.isArray(gr.inventory) ? gr.inventory : []; S.equipped = gr.equipped || { weapon: null, armor: null }; }
      normalizeGear(gr);
      S.muted = me.muted != null ? !!me.muted : muted;
      if (A && A.setMuted) A.setMuted(S.muted);
      S.tutorialSeen = me.tutorialSeen != null ? !!me.tutorialSeen : tut;
      S.endingSeen = !!me.endingSeen;
      return true;
    } catch (e) { return false; }
  }

  /* ============================= CINEMATIC NARRATION ============================= */
  /* Story narration shown once per id, persisted in localStorage key `ds_narr` */
  function loadNarrSeen() {
    try {
      var a = JSON.parse(localStorage.getItem('ds_narr') || '[]');
      narrSeen = Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) { narrSeen = []; }
  }
  function saveNarrSeen() {
    try { localStorage.setItem('ds_narr', JSON.stringify(narrSeen)); } catch (e) {}
  }
  function narrIsSeen(id) { return narrSeen.indexOf(id) >= 0; }
  function narrMarkSeen(id) {
    if (!narrIsSeen(id)) { narrSeen.push(id); saveNarrSeen(); }
  }
  function queueNarration(id) {
    if (!DS.NARR || !DS.NARR[id] || narrIsSeen(id)) return;
    if (narrPending.indexOf(id) >= 0) return;
    narrPending.push(id);
  }
  function narrStopTyping() {
    if (narrState.timer) { clearTimeout(narrState.timer); narrState.timer = null; }
    narrState.typing = false;
  }
  function narrFinishTyping() {
    narrStopTyping();
    if (el.narrText) el.narrText.textContent = narrState.full;
    if (el.narration) el.narration.classList.remove('typing');
  }
  function narrTypeTick() {
    if (!narrState.typing) return;
    narrState.shown++;
    if (el.narrText) el.narrText.textContent = narrState.full.slice(0, narrState.shown);
    if (narrState.shown >= narrState.full.length) { narrFinishTyping(); return; }
    var ch = narrState.full.charAt(narrState.shown - 1);
    var delay = ch === ' ' ? 14 : (ch === '.' || ch === ',' || ch === '…' ? 170 : 28);
    narrState.timer = setTimeout(narrTypeTick, delay);
  }
  function narrShowLine() {
    narrStopTyping();
    narrState.full = narrState.lines[narrState.idx] || '';
    narrState.shown = 0;
    narrState.typing = true;
    narrApplySpeaker();
    if (el.narrText) el.narrText.textContent = '';
    el.narration.classList.add('typing');
    el.narrStep.textContent = (narrState.idx + 1) + ' / ' + narrState.lines.length;
    el.btnNarrNext.textContent = (narrState.idx === narrState.lines.length - 1) ? '계속 ▶' : '다음 ▶';
    /* final line → pan/zoom to the region boss with the boss name reveal; earlier lines stay on 승훈.
       Boss encounter narrations (enc_*) already frame the boss from line 1; the name banner refreshes on the last line. */
    if (cut.active && cut.id === narrState.id) {
      var isLast = narrState.idx >= narrState.lines.length - 1;
      if (cut.enc) {
        if (isLast && cut.hasBoss && cut.phaseT > 0.3) showBossReveal(cut.bossRef.def, true);
      } else if (isLast && cut.hasBoss) {
        if (cut.phase !== 'boss') {
          cut.phase = 'boss'; cut.phaseT = 0;
          if (cut.bossRef && cut.bossRef.def) showBossReveal(cut.bossRef.def);
        }
      } else if (!isLast && cut.phase === 'boss') {
        cut.phase = 'seunghoon'; cut.phaseT = 0;
        hideBossReveal();
      }
    }
    narrTypeTick();
  }
  function narrStart(id) {
    var def = DS.NARR[id];
    if (!def || !el.narration) return;
    narrMarkSeen(id);
    narrState.id = id;
    narrState.lines = def.lines || [];
    narrState.speakers = def.speakers || [];
    narrState.idx = 0;
    el.narrChapter.textContent = def.chapter || '나레이션';
    el.narration.classList.remove('hidden');
    el.narration.style.animation = 'none';
    void el.narration.offsetWidth;
    el.narration.style.animation = '';
    if (isCineNarr(id)) startNarrationCutscene(id);
    else if (cut.active) endNarrationCutscene(true);
    narrShowLine();
  }
  function narrNext() {
    if (!narrState.id) return;
    if (narrState.typing) { narrFinishTyping(); return; }
    if (narrState.idx < narrState.lines.length - 1) {
      narrState.idx++;
      A.sfx('ui2');
      narrShowLine();
      return;
    }
    narrClose();
  }
  function narrClose() {
    narrStopTyping();
    narrState.id = null;
    narrState.lines = []; narrState.speakers = []; narrState.full = ''; narrState.idx = 0; narrState.shown = 0;
    if (el.narration) { el.narration.classList.add('hidden'); el.narration.classList.remove('typing'); }
    if (el.narrText) el.narrText.textContent = '';
    if (cut.active) endNarrationCutscene(false);
    A.sfx('ui');
  }
  function narrSkip() { if (narrState.id) narrClose(); }
  function narrClear() {
    narrPending = [];
    narrHold = false; narrThenEnding = false;
    narrStopTyping();
    narrState.id = null; narrState.lines = []; narrState.speakers = []; narrState.full = ''; narrState.idx = 0; narrState.shown = 0;
    if (el.narration) { el.narration.classList.add('hidden'); el.narration.classList.remove('typing'); }
    if (el.narrText) el.narrText.textContent = '';
    endNarrationCutscene(true);
  }
  function narrFlush() {
    while (narrPending.length) {
      var id = narrPending.shift();
      if (narrIsSeen(id) || !DS.NARR || !DS.NARR[id]) continue;
      narrStart(id);
      return;
    }
  }
  function cinemaActive() { return !!(DS.Cinema && DS.Cinema.isActive && DS.Cinema.isActive()); }
  function narrTick() {
    if (cinemaActive()) return;
    if (mode !== 'play' || modalOpen || endingOpen || respawnOpen || narrHold) return;
    if (!narrState.id && narrPending.length && player && !player.dead) narrFlush();
    /* final boss: after the defeat animation and def_3 narration, the reward modal opens, then the Ending screen */
    if (finalReward && !narrState.id && !narrPending.length && !dongDefeat && !cut.active && !modalOpen && player && !player.dead) {
      var fr = finalReward; finalReward = null;
      showRewardModal(fr.bd, fr.exp, fr.gold, fr.stones, fr.drops, fr.newUnlock, fr.idx);
      return;
    }
    if (narrThenEnding && !narrState.id && !narrPending.length && !modalOpen && player && !player.dead) {
      narrThenEnding = false;
      startEnding();
    }
  }

  /* ============================= NARRATION CINEMATIC CAMERA ============================= */
  /* Only narration ids that stage a cutscene: region intros (region_0..3) and boss encounters (enc_0..3).
     Region intros keep the cutscene-only 플레이보이승훈 (no arrow marker) framed in the live region, then pan/zoom
     onto the boss on the final line. Boss encounters (enc_*) never spawn 승훈: the camera frames the boss directly
     with a slow push-in and the Boss Name banner. On finish/건너뛰기 the chase camera blends back in. */
  function isCineNarr(id) { return /^(region|enc)_[0-3]$/.test(id || ''); }
  function isEncNarr(id) { return /^enc_[0-3]$/.test(id || ''); }

  function hideBossReveal() {
    if (cutBannerTimer) { clearTimeout(cutBannerTimer); cutBannerTimer = null; }
    if (el.bossReveal) { el.bossReveal.classList.add('hidden'); el.bossReveal.classList.remove('out'); el.bossReveal.style.animation = ''; }
    cut.bannerOn = false;
  }
  function showBossReveal(bdef, silent) {
    if (!el.bossReveal || !bdef) return;
    el.bossRevealTitle.textContent = bdef.title || '';
    el.bossRevealName.textContent = bdef.name || '';
    if (el.warningBanner) el.warningBanner.classList.add('hidden');
    el.bossReveal.classList.remove('hidden', 'out');
    el.bossReveal.style.animation = 'none';
    void el.bossReveal.offsetWidth;
    el.bossReveal.style.animation = '';
    cut.bannerOn = true;
    if (cutBannerTimer) clearTimeout(cutBannerTimer);
    cutBannerTimer = setTimeout(function () {
      cutBannerTimer = null;
      if (el.bossReveal) el.bossReveal.classList.add('out');
    }, 2600);
    if (!silent) A.sfx('boss');
  }

  function startNarrationCutscene(id) {
    if (!player || !scene) return;
    endNarrationCutscene(true);
    var b = (boss && boss.alive) ? boss : null;
    var enc = isEncNarr(id);
    cut.active = true; cut.id = id; cut.enc = enc; cut.phase = enc ? 'boss' : 'seunghoon'; cut.t = 0; cut.phaseT = 0;
    cut.hasBoss = !!b; cut.bossRef = b; cut.bannerOn = false;
    camCine = null;
    camBlend = null;
    if (el.hud) el.hud.classList.add('cine');
    if (el.narration) el.narration.classList.add('cine');
    if (el.regionBanner) el.regionBanner.classList.add('cine');
    if (el.warningBanner) el.warningBanner.classList.add('hidden');   /* the Boss Name banner takes over */
    if (player.group) player.group.visible = false;   /* the player is not staged in the cutscene frame */
    /* boss encounter shot: hide the orbiting desks/books of 2학년 2반 so nothing can drift in front of Dr. Dong */
    if (enc && regionRT && regionRT.setCinematic) { regionRT.setCinematic(true); cut.cineProps = true; }
    var dirX = 0, dirZ = -1;
    if (b) {
      cut.bossPos.set(b.pos.x, 0, b.pos.z);
      if (enc) {
        /* encounter shot is always taken from the region's entrance (spawn) side, so the boss is framed face-on
           against the room's backdrop and the camera never ends up inside a wall, portal or orbiting prop */
        var sp = (regionDef && regionDef.spawn) ? regionDef.spawn : { x: 0, z: 8 };
        cut.bossYaw = Math.atan2(sp.x - b.pos.x, sp.z - b.pos.z);
      } else {
        var dfx = b.pos.x - player.pos.x, dfz = b.pos.z - player.pos.z, dl = Math.hypot(dfx, dfz) || 1;
        dirX = dfx / dl; dirZ = dfz / dl;
        cut.bossYaw = Math.atan2(player.pos.x - b.pos.x, player.pos.z - b.pos.z);
      }
      cut.bossScale = b.baseScale || (b.def.kind === 'principal' ? 1.95 : (b.def.kind === 'dong' ? 2.05 : 1.75));
    } else {
      var df = facingDir(player.yaw); dirX = df.x; dirZ = df.z;
    }
    if (enc) {
      /* boss encounter: no temporary 승훈 at all — the boss is the subject from the first line */
      cut.sh = null;
    } else {
      /* 승훈 stands 2.45 units in front of the player toward the boss (never with any field arrow marker) */
      cut.shPos.set(player.pos.x + dirX * 2.45, 0, player.pos.z + dirZ * 2.45);
      var tmp = { x: cut.shPos.x, z: cut.shPos.z };
      if (regionRT && regionRT.clamp) { regionRT.clamp(tmp); cut.shPos.x = tmp.x; cut.shPos.z = tmp.z; }
      cut.shYaw = Math.atan2(player.pos.x - cut.shPos.x, player.pos.z - cut.shPos.z);
      var sh = buildSeunghoon(1.35);
      sh.group.position.copy(cut.shPos);
      sh.group.rotation.y = cut.shYaw;
      poseHumanoid(sh, { t: 0, walk: 0, walkPhase: 0 });
      scene.add(sh.group);
      cut.sh = sh;
    }
    if (b) {
      b.yaw = cut.bossYaw;
      if (b.spawnT < 0) b.spawnT = 0;
      if (enc) showBossReveal(b.def);
    }
  }

  function startCamBlend() {
    if (!camera) { camBlend = null; return; }
    camBlend = { t: 0, dur: 0.65, pos: camera.position.clone(), look: cut.lastLook.clone() };
  }

  function endNarrationCutscene(instant) {
    var was = cut.active;
    if (cut.sh) {
      if (cut.sh.group.parent) cut.sh.group.parent.remove(cut.sh.group);
      W.disposeGroup(cut.sh.group);
      cut.sh = null;
    }
    if (cut.cineProps) {
      if (regionRT && regionRT.setCinematic) regionRT.setCinematic(false);
      cut.cineProps = false;
    }
    hideBossReveal();
    if (el.hud) el.hud.classList.remove('cine');
    if (el.narration) el.narration.classList.remove('cine');
    if (el.regionBanner) el.regionBanner.classList.remove('cine');
    if (player && player.group) player.group.visible = true;
    cut.active = false; cut.id = null; cut.enc = false; cut.phase = null; cut.hasBoss = false; cut.bossRef = null;
    cut.t = 0; cut.phaseT = 0;
    if (instant) camBlend = null;
    else if (was) startCamBlend();
  }

  function updateCutscene(dt) {
    cut.t += dt; cut.phaseT += dt;
    gameTime += dt;
    if (cut.sh) {
      poseHumanoid(cut.sh, { t: cut.t, walk: 0, walkPhase: 0, wave: cut.phase === 'seunghoon' });
      cut.sh.group.position.y = Math.abs(Math.sin(cut.t * 2.4)) * 0.02;
      cut.sh.group.rotation.y = cut.shYaw + Math.sin(cut.t * 1.3) * 0.1;
    }
    var b = cut.hasBoss ? cut.bossRef : null;
    if (b && boss === b && b.alive) {
      b.animT += dt;
      if (b.spawnT > 0) {
        b.spawnT = Math.max(0, b.spawnT - dt);
        b.group.scale.setScalar(b.baseScale * (b.spawnT > 0 ? clamp(1 - b.spawnT / 0.4, 0.05, 1) : 1));
      }
      b.group.position.set(b.pos.x, b.def.kind === 'dong' ? 0.15 + Math.sin(b.animT * 2.2) * 0.12 : 0, b.pos.z);
      b.group.rotation.y = b.yaw;
      poseHumanoid(b.model, { t: b.animT, walk: 0, walkPhase: 0 });
      animateBossExtras(b, dt);
    } else if (b) {
      cut.hasBoss = false; cut.bossRef = null;
      if (cut.phase === 'boss') { hideBossReveal(); cut.phase = 'seunghoon'; cut.phaseT = 0; }
    }
    updateParticles(dt);
    updateFx(dt);
    if (regionRT && regionRT.update) regionRT.update(dt, gameTime);
    if (bossRing) updateBossRing(dt, gameTime);
    if (portal) { portal.t += dt; portal.update(dt, gameTime); }
  }

  var _cutP = new T.Vector3(), _cutL = new T.Vector3(), _cutP2 = new T.Vector3(), _cutL2 = new T.Vector3();
  function shShotPos(outPos, outLook) {
    var fx = Math.sin(cut.shYaw), fz = Math.cos(cut.shYaw);   /* 승훈 faces the player */
    var sx = Math.cos(cut.shYaw), sz = -Math.sin(cut.shYaw);  /* his side */
    var push = 1.04 - 0.04 * clamp(cut.t / 5, 0, 1);
    var sway = Math.sin(cut.t * 0.55) * 0.14;
    outPos.set(
      cut.shPos.x + (fx * 5.4 + sx * (2.0 + sway)) * push,
      1.92 + Math.sin(cut.t * 0.8) * 0.04,
      cut.shPos.z + (fz * 5.4 + sz * (2.0 + sway)) * push
    );
    outLook.set(cut.shPos.x - sx * 0.12, 1.12, cut.shPos.z - sz * 0.12);
  }
  function bossShotPos(outPos, outLook) {
    var fx = Math.sin(cut.bossYaw), fz = Math.cos(cut.bossYaw);
    var sx = Math.cos(cut.bossYaw), sz = -Math.sin(cut.bossYaw);
    var bs = cut.bossScale;
    var kind = (cut.bossRef && cut.bossRef.def) ? cut.bossRef.def.kind : '';
    var u = clamp(cut.phaseT / (cut.enc ? 9 : 3.4), 0, 1);
    var sway, dist, side, lookSide, lookY;
    if (cut.enc) {
      /* boss encounter hero shot: giant boss (design scale 1.75~2.05) framed head-to-toe between the name banner and the narration bar.
         Local model height from feet to tallest part (crown/weapon/shards): kim 2.25, head 2.75, principal 2.9, dong 2.02 */
      var topLocal = kind === 'principal' ? 2.9 : (kind === 'dong' ? 2.16 : (kind === 'kim' ? 2.25 : 2.75));
      var hgt = bs * topLocal;
      /* ~52% of the 844px viewport height, slowly pushing in 8% over the 9s cutscene */
      dist = hgt * 1.95 * (1.0 - 0.08 * u);
      side = dist * 0.16 + Math.sin(cut.phaseT * 0.55) * 0.12;
      lookSide = -0.06 * (bs / 1.75);
      lookY = hgt * 0.53;
      outPos.set(
        cut.bossPos.x + fx * dist + sx * side,
        hgt * 0.58 + Math.sin(cut.phaseT * 0.8) * 0.03,
        cut.bossPos.z + fz * dist + sz * side
      );
      outLook.set(cut.bossPos.x - sx * lookSide, lookY, cut.bossPos.z - sz * lookSide);
      return;
    }
    dist = (8.1 - 1.1 * u) * (bs / 1.75);
    sway = Math.sin(cut.phaseT * 0.6) * 0.25;
    outPos.set(
      cut.bossPos.x + fx * dist + sx * (dist * 0.28 + sway),
      1.9 + bs * 0.2,
      cut.bossPos.z + fz * dist + sz * (dist * 0.28 + sway)
    );
    outLook.set(cut.bossPos.x - sx * 0.55, bs * 1.22 + (cut.bossRef && cut.bossRef.def.kind === 'dong' ? 0.15 : 0), cut.bossPos.z - sz * 0.55);
  }
  function updateCutsceneCamera() {
    if (cut.phase === 'boss' && cut.hasBoss) {
      bossShotPos(_cutP2, _cutL2);
      if (!cut.sh) {
        /* boss encounter cutscene (no 승훈): the boss shot is the whole shot */
        camera.position.copy(_cutP2);
        camera.lookAt(_cutL2);
        cut.lastLook.copy(_cutL2);
        return;
      }
      shShotPos(_cutP, _cutL);
      var k = clamp(cut.phaseT / 0.95, 0, 1);
      k = k * k * (3 - 2 * k);
      _cutP.lerp(_cutP2, k);
      _cutL.lerp(_cutL2, k);
      camera.position.copy(_cutP);
      camera.lookAt(_cutL);
      cut.lastLook.copy(_cutL);
      return;
    }
    if (!cut.sh) return;   /* nothing staged: leave the current camera alone */
    shShotPos(_cutP, _cutL);
    camera.position.copy(_cutP);
    camera.lookAt(_cutL);
    cut.lastLook.copy(_cutL);
  }

  /* ============================= STATS / ITEMS ============================= */
  function baseStats() {
    var C = DS.CLASSES[S.classId];
    var lv = S.level - 1;
    return {
      maxHp: Math.round(C.base.hp + C.growth.hp * lv), maxMp: Math.round(C.base.mp + C.growth.mp * lv),
      atk: C.base.atk + C.growth.atk * lv, def: C.base.def + C.growth.def * lv,
      range: C.base.range, atkCd: C.base.atkCd, speed: C.base.speed, crit: C.base.crit, mpRegen: C.base.mpRegen
    };
  }
  function getItem(id) {
    if (!id) return null;
    for (var i = 0; i < S.inventory.length; i++) if (S.inventory[i].id === id) return S.inventory[i];
    return null;
  }
  function getEquipped(slot) { return getItem(S.equipped[slot]); }
  function totalStats() {
    var st = baseStats();
    var w = getEquipped('weapon'), a = getEquipped('armor');
    if (w) st.atk += DS.itemStats(w).atk;
    if (a) {
      var as = DS.itemStats(a);
      st.def += as.def; st.maxHp += as.hp;
      if (as.mp) st.maxMp += as.mp;
      if (as.atk) st.atk += as.atk;
      if (as.crit) st.crit += as.crit;
    }
    if (player && player.buffAtkT > 0) st.atk *= 1.4;
    st.atk = Math.round(st.atk * 10) / 10;
    return st;
  }
  function refreshStats(healFull) {
    if (!player) return;
    var st = totalStats();
    player.maxHp = st.maxHp; player.maxMp = st.maxMp;
    if (healFull) { player.hp = st.maxHp; player.mp = st.maxMp; }
    player.hp = Math.min(player.hp, player.maxHp);
    player.mp = Math.min(player.mp, player.maxMp);
  }
  function addItem(it) {
    S.inventory.push(it);
    while (S.inventory.length > 42) {
      var worstIdx = -1, worstScore = 1e9;
      for (var i = 0; i < S.inventory.length; i++) {
        var x = S.inventory[i];
        if (x.id === S.equipped.weapon || x.id === S.equipped.armor) continue;
        var sc = x.tier * 100 + (x.enh || 0) * 10 + (x.reg || 0);
        if (sc < worstScore) { worstScore = sc; worstIdx = i; }
      }
      if (worstIdx < 0) break;
      S.inventory.splice(worstIdx, 1);
    }
    return it;
  }
  function bossDropTier(reg) {
    var r = Math.random();
    if (reg === 0) return r < 0.7 ? 1 : 2;
    if (reg === 1) return r < 0.45 ? 1 : (r < 0.93 ? 2 : 3);
    if (reg === 2) return r < 0.15 ? 1 : (r < 0.72 ? 2 : 3);
    return r < 0.45 ? 2 : 3;
  }

  /* ============================= AUDIO HELPERS ============================= */
  function toggleMute() {
    A.setMuted(!A.isMuted());
    S.muted = A.isMuted();
    refreshSoundButtons();
  }
  function refreshSoundButtons() {
    el.btnTitleSound.textContent = A.isMuted() ? '🔇 소리 꺼짐' : '🔊 소리 켜짐';
  }

  /* ============================= TOAST / TOAST-LIKE ============================= */
  function showToast(html, cls, dur) {
    var d = document.createElement('div');
    d.className = 'toast ' + (cls || '');
    d.innerHTML = html;
    el.toastWrap.appendChild(d);
    while (el.toastWrap.children.length > 3) el.toastWrap.removeChild(el.toastWrap.firstChild);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, dur || 2800);
  }
  function flashOverlay(opacity, durSec) {
    el.flashOverlay.style.transition = 'none';
    el.flashOverlay.style.opacity = String(opacity);
    void el.flashOverlay.offsetWidth;
    el.flashOverlay.style.transition = 'opacity ' + (durSec || 0.4) + 's ease';
    el.flashOverlay.style.opacity = '0';
  }
  function hitVignette() {
    el.hitVignette.style.opacity = '0.9';
    setTimeout(function () { el.hitVignette.style.opacity = '0'; }, 130);
  }
  function shake(amount) { cam.shake = Math.max(cam.shake, amount); }

  /* ============================= THREE INIT ============================= */
  function initThree() {
    renderer = new T.WebGLRenderer({ canvas: el.gl, antialias: (window.devicePixelRatio || 1) < 1.5, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (T.SRGBColorSpace && 'outputColorSpace' in renderer) renderer.outputColorSpace = T.SRGBColorSpace;
    scene = new T.Scene(); scene.background = new T.Color(0x0b0816);
    camera = new T.PerspectiveCamera(55, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 600);
    camera.position.set(0, 4, 10);
    clock = new T.Clock();
    buildTitleScene();
    initParticles();
    initDmgPool();
  }

  function buildSeunghoon(scale) {
    var m = W.buildHumanoid({
      scale: scale || 1.4, weapon: 'none',
      colors: { skin: 0xf2c9a2, primary: 0xd93a7a, secondary: 0x241a3a, pants: 0xf2f2f2, shoes: 0x1c1c24, hair: 0x1c1512, eyes: 0x1a1a1a }
    });
    var shadeM = new T.MeshBasicMaterial({ color: 0x0d0d14 });
    m.parts.head.add(W.box(shadeM, 0.36, 0.11, 0.045, 0, 0.24, 0.19));
    m.parts.head.add(W.box(shadeM, 0.42, 0.03, 0.05, 0, 0.29, 0.185));
    var chainM = new T.MeshLambertMaterial({ color: 0xffd35a, emissive: 0x664400 });
    m.parts.torso.add(W.box(chainM, 0.34, 0.055, 0.045, 0, 0.52, 0.18));
    m.parts.torso.add(W.box(chainM, 0.085, 0.13, 0.045, 0, 0.43, 0.18));
    /* open shirt collar */
    var colM = new T.MeshLambertMaterial({ color: 0xf2c9a2 });
    m.parts.torso.add(W.box(colM, 0.2, 0.2, 0.03, 0, 0.44, 0.175));
    return m;
  }

  function buildTitleScene() {
    titleScene = new T.Scene();
    titleScene.background = new T.Color(0x0c0620);
    titleCam = new T.PerspectiveCamera(46, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 400);
    titleScene.add(W.skyDome(['#100a32', '#5a2260', '#ff9a56']));
    var ground = new T.Mesh(new T.PlaneGeometry(160, 160), new T.MeshLambertMaterial({ color: 0x2f5a3a }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; titleScene.add(ground);
    var track = new T.Mesh(new T.PlaneGeometry(34, 16), new T.MeshLambertMaterial({ color: 0x8a4436 }));
    track.rotation.x = -Math.PI / 2; track.position.set(0, 0.0, -7); titleScene.add(track);
    var inner = new T.Mesh(new T.PlaneGeometry(26, 10), new T.MeshLambertMaterial({ color: 0x3f8a4d }));
    inner.rotation.x = -Math.PI / 2; inner.position.set(0, 0.01, -7); titleScene.add(inner);

    var bld = new T.Group(); bld.position.set(0, 0, -24); titleScene.add(bld);
    var bldM = new T.MeshLambertMaterial({ color: 0x3c3050 }), bldM2 = new T.MeshLambertMaterial({ color: 0x2c2240 });
    bld.add(W.box(bldM, 36, 12, 8, 0, 6, 0));
    bld.add(W.box(bldM2, 36.6, 0.8, 8.5, 0, 12.4, 0));
    var wt = W.windowTex(12, 4, '#ffd88a', '#3c3050', 0.3);
    var wp = new T.Mesh(new T.PlaneGeometry(33, 8), new T.MeshBasicMaterial({ map: wt, fog: false })); wp.position.set(0, 6.2, 4.05); bld.add(wp);
    var sg = new T.Mesh(new T.PlaneGeometry(16, 2.8), new T.MeshBasicMaterial({ map: W.signTex('세마고등학교', 'rgba(16,10,30,0.85)', '#ffe9a8'), transparent: true, fog: false }));
    sg.position.set(0, 12.6, 4.2); bld.add(sg);
    var pole = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 12, 8), new T.MeshLambertMaterial({ color: 0x9aa0b8 })); pole.position.set(11, 6, -17); titleScene.add(pole);
    var flag = W.box(new T.MeshBasicMaterial({ color: 0xff4d6e, side: T.DoubleSide }), 2.6, 1.6, 0.05, 12.4, 10.8, -17); titleScene.add(flag);

    titleRift = new T.Group(); titleRift.position.set(0, 8.4, -19); titleRift.rotation.x = 0.24; titleScene.add(titleRift);
    titleRift.add(W.mesh(W.G.torus, new T.MeshBasicMaterial({ color: 0xb455ff, fog: false, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false }), 5.6, 5.6, 5.6, 0, 0, 0));
    titleRift.add(W.mesh(W.G.torus, new T.MeshBasicMaterial({ color: 0xff5ab0, fog: false, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false }), 4.2, 4.2, 4.2, 0, 0, 0));
    titleRift.add(W.mesh(W.G.circle, new T.MeshBasicMaterial({ color: 0x10001c, fog: false, side: T.DoubleSide }), 10.4, 10.4, 1, 0, 0, -0.08));

    /* floodlights */
    var poleM = new T.MeshLambertMaterial({ color: 0x8a8fa8 }), lampM = new T.MeshBasicMaterial({ color: 0xfff2c8, fog: false });
    [[-7, -12], [7, -12]].forEach(function (p) {
      var c = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 9, 8), poleM); c.position.set(p[0], 4.5, p[1]); titleScene.add(c);
      titleScene.add(W.box(lampM, 2.2, 1.0, 0.3, p[0], 9.2, p[1]));
    });

    titleGuide = buildSeunghoon(1.35);
    titleGuide.group.position.set(0, 0, 1.0);
    titleScene.add(titleGuide.group);

    titleRing = W.mesh(W.G.ring, new T.MeshBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }), 1.9, 1.9, 1, 0, 0.03, 1.0);
    titleRing.rotation.x = -Math.PI / 2; titleScene.add(titleRing);

    titleScene.add(new T.HemisphereLight(0xffb27a, 0x2a2a3a, 1.0));
    var dl = new T.DirectionalLight(0xffb070, 1.4); dl.position.set(-6, 12, 8); titleScene.add(dl);
    var pl = new T.PointLight(0xb455ff, 1.3, 34); pl.position.set(0, 7, -8); titleScene.add(pl);
    var pl2 = new T.PointLight(0xffd9a0, 1.0, 18); pl2.position.set(2.5, 3, 4.5); titleScene.add(pl2);
  }

  function updateTitle(dt) {
    titleT += dt;
    if (titleGuide) {
      titleGuide.group.rotation.y = Math.sin(titleT * 0.8) * 0.42;
      poseHumanoid(titleGuide, { t: titleT, walk: 0, walkPhase: 0, wave: true });
      titleGuide.parts.armL.rotation.z = 0.32 + Math.sin(titleT * 2.2) * 0.12;
      titleGuide.group.position.y = Math.abs(Math.sin(titleT * 3.2)) * 0.05;
    }
    if (titleRift) titleRift.rotation.z += dt * 0.4;
    if (titleRing) { titleRing.material.opacity = 0.35 + Math.sin(titleT * 3) * 0.2; titleRing.rotation.z += dt * 0.5; }
    var a = Math.sin(titleT * 0.14) * 0.6;
    var r = 9.6;
    titleCam.position.set(Math.sin(a) * r, 3.1 + Math.sin(titleT * 0.35) * 0.25, Math.cos(a) * r - 0.2);
    titleCam.lookAt(0, 2.15, -3.0);
    titleLineT += dt;
    if (titleLineT > 4.8) {
      titleLineT = 0; titleLineIdx = (titleLineIdx + 1) % DS.GUIDE_LINES.length;
      el.guideLine.textContent = DS.GUIDE_LINES[titleLineIdx];
    }
  }

  /* ---------- class / equipment preview ---------- */
  function ensurePreview() {
    if (pv.renderer) return;
    pv.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    pv.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    pv.renderer.domElement.style.display = 'block';
    pv.cam = new T.PerspectiveCamera(40, 108 / 124, 0.1, 60);
    pv.scene = new T.Scene();
    pv.scene.add(new T.HemisphereLight(0xfff0d0, 0x30244a, 1.15));
    var dl = new T.DirectionalLight(0xffffff, 1.25); dl.position.set(2, 4, 3); pv.scene.add(dl);
    var pl = new T.PointLight(0xb455ff, 0.9, 12); pl.position.set(-2, 1.5, 2); pv.scene.add(pl);
  }
  function mountPreview(host, w, h, camPos, lookY) {
    ensurePreview();
    if (host && pv.renderer.domElement.parentNode !== host) host.appendChild(pv.renderer.domElement);
    pv.renderer.setSize(w, h, false);
    pv.cam.aspect = w / h;
    pv.cam.position.set(camPos[0], camPos[1], camPos[2]);
    pv.cam.lookAt(0, lookY, 0);
    pv.cam.updateProjectionMatrix();
  }
  function clearPreviewModel() {
    if (pv.model) { pv.scene.remove(pv.model.group); W.disposeGroup(pv.model.group); pv.model = null; }
  }
  function setPreviewClass(classId) {
    mountPreview($('previewHost'), 108, 124, [0, 1.35, 3.9], 1.02);
    clearPreviewModel();
    pv.model = buildPlayerModel(classId);
    pv.model.group.rotation.y = -0.3;
    pv.scene.add(pv.model.group);
    pv.mode = 'class';
  }
  function setPreviewEquipment() {
    if (!S.classId || !DS.CLASSES[S.classId]) return;
    var host = $('equipPreviewHost');
    if (!host) return;
    mountPreview(host, 156, 178, [0.55, 1.55, 4.5], 1.08);
    clearPreviewModel();
    pv.model = buildPlayerModel(S.classId, getEquipped('weapon'), getEquipped('armor'));
    pv.model.group.rotation.y = 0.15;
    pv.scene.add(pv.model.group);
    pv.mode = 'equip';
    var armor = getEquipped('armor');
    var isMythic = !!(armor && DS.tierOf(armor).key === 'mythic');
    host.classList.toggle('mythic', isMythic);
    var card = host.parentNode;
    if (card && card.classList) card.classList.toggle('mythic', isMythic);
  }
  function renderPreview(dt) {
    if (!pv.renderer || !pv.model) return;
    pv.t += dt;
    poseHumanoid(pv.model, { t: pv.t, walk: 0, walkPhase: 0 });
    pv.model.group.rotation.y = (pv.mode === 'equip' ? 0.15 : -0.3) + Math.sin(pv.t * 1.1) * (pv.mode === 'equip' ? 0.55 : 0.35);
    pv.renderer.render(pv.scene, pv.cam);
  }

  /* ============================= PARTICLES / FX ============================= */
  function initParticles() {
    particles = [];
    for (var i = 0; i < 70; i++) {
      var mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true });
      var m = new T.Mesh(W.G.box, mat); m.visible = false; scene.add(m);
      particles.push({ m: m, mat: mat, vel: new T.Vector3(), life: 0, max: 1, grav: 9, spin: 0, size: 0.18 });
    }
  }
  function burst(pos, color, count, speed, size, life, grav) {
    for (var i = 0; i < count; i++) {
      var p = particles[particleIdx];
      particleIdx = (particleIdx + 1) % particles.length;
      var a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI / 2;
      var sp = speed * (0.4 + Math.random() * 0.8);
      p.vel.set(Math.cos(a) * Math.cos(e) * sp, Math.abs(Math.sin(e)) * sp * 1.1 + 1.2, Math.sin(a) * Math.cos(e) * sp);
      p.m.position.set(pos.x, pos.y != null ? pos.y : 1.0, pos.z);
      p.mat.color.setHex(color); p.mat.opacity = 1;
      p.life = p.max = (life || 0.5) * (0.7 + Math.random() * 0.6);
      p.grav = grav != null ? grav : 9;
      p.size = (size || 0.18) * (0.7 + Math.random() * 0.6);
      p.spin = (Math.random() - 0.5) * 10;
      p.m.visible = true; p.m.scale.setScalar(p.size);
    }
  }
  function updateParticles(dt) {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      p.vel.y -= p.grav * dt;
      p.m.position.x += p.vel.x * dt; p.m.position.y += p.vel.y * dt; p.m.position.z += p.vel.z * dt;
      if (p.m.position.y < 0.05) { p.m.position.y = 0.05; p.vel.y *= -0.35; p.vel.x *= 0.7; p.vel.z *= 0.7; }
      var k = p.life / p.max;
      p.mat.opacity = Math.min(1, k * 1.6);
      p.m.rotation.x += p.spin * dt; p.m.rotation.y += p.spin * dt;
      p.m.scale.setScalar(p.size * (0.4 + 0.6 * k));
    }
  }
  function addFx(obj, dur, onUpdate, parent) {
    var par = parent || scene;
    par.add(obj);
    fx.push({ obj: obj, t: 0, dur: dur, onUpdate: onUpdate, parent: par });
  }
  function disposeObj(o) {
    o.traverse(function (n) {
      if (n.material) { if (n.material.map) n.material.map.dispose(); n.material.dispose(); }
      if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose();
    });
  }
  function updateFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) {
      var f = fx[i];
      f.t += dt;
      var k = Math.min(1, f.t / f.dur);
      if (f.onUpdate) f.onUpdate(f.obj, k, dt);
      if (f.t >= f.dur) {
        if (f.obj.parent) f.obj.parent.remove(f.obj);
        disposeObj(f.obj);
        fx.splice(i, 1);
      }
    }
  }
  function addRingVisual(pos, color, radius, dur) {
    var m = new T.Mesh(W.G.ring, new T.MeshBasicMaterial({ color: color != null ? color : 0xffd84a, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.1, pos.z);
    addFx(m, dur || 0.5, function (o, k) {
      var s = Math.max(0.05, radius * k);
      o.scale.set(s, s, 1); o.material.opacity = 0.85 * (1 - k);
    }, worldGroup || scene);
  }
  function addFxPillar(pos, color, radius, height) {
    var r = radius || 0.95, h = height || 14;
    var m = new T.Mesh(new T.CylinderGeometry(r, r, h, 16, 1, true), new T.MeshBasicMaterial({ color: color != null ? color : 0xffd84a, transparent: true, opacity: 0.65, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    m.position.set(pos.x, h / 2, pos.z);
    addFx(m, 0.9, function (o, k) {
      o.material.opacity = 0.65 * (1 - k);
      o.scale.set(1 + k * 0.5, 1, 1 + k * 0.5);
    }, worldGroup || scene);
    addRingVisual(pos, color != null ? color : 0xffd84a, r * 2.6, 0.55);
  }
  function dropMeteorVFX(tx, tz, color) {
    var m = new T.Mesh(W.G.sphere, new T.MeshBasicMaterial({ color: color != null ? color : 0xff8a3c }));
    m.scale.setScalar(1.5);
    m.position.set(tx, 16, tz);
    addFx(m, 0.25, function (o, k) { o.position.y = 16 * (1 - k) + 0.5; }, worldGroup || scene);
  }

  /* ============================= DAMAGE NUMBERS ============================= */
  function initDmgPool() {
    dmgPool = [];
    for (var i = 0; i < 26; i++) {
      var d = document.createElement('div');
      d.className = 'dmg'; d.style.display = 'none';
      el.dmgLayer.appendChild(d);
      dmgPool.push({ el: d, pos: new T.Vector3(), life: 0, max: 0.85, vy: 2.3, drift: 0 });
    }
  }
  function spawnDamage(pos, amount, kind, text) {
    var d = null;
    for (var i = 0; i < dmgPool.length; i++) { if (dmgPool[i].life <= 0) { d = dmgPool[i]; break; } }
    if (!d) return;
    d.el.textContent = text != null ? text : String(amount);
    d.el.className = 'dmg' + (kind && kind !== 'hit' ? ' ' + kind : '');
    d.pos.copy(pos); d.pos.x += (Math.random() - 0.5) * 0.7;
    d.life = d.max = 0.85; d.vy = 2.4; d.drift = (Math.random() - 0.5) * 36;
    d.el.style.display = 'block'; d.el.style.opacity = '1';
  }
  var _projV = new T.Vector3();
  function updateDamageNumbers(dt) {
    var w = window.innerWidth, h = window.innerHeight;
    for (var i = 0; i < dmgPool.length; i++) {
      var d = dmgPool[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) { d.el.style.display = 'none'; continue; }
      d.pos.y += d.vy * dt; d.vy *= 0.96;
      _projV.copy(d.pos).project(camera);
      if (_projV.z > 1 || _projV.z < -1) { d.el.style.display = 'none'; continue; }
      d.el.style.display = 'block';
      var k = 1 - d.life / d.max;
      var x = (_projV.x * 0.5 + 0.5) * w + d.drift * k;
      var y = (-_projV.y * 0.5 + 0.5) * h;
      d.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%) scale(' + (k < 0.12 ? 1.25 - k * 2 : 1) + ')';
      d.el.style.opacity = String(clamp(d.life / 0.3, 0, 1));
    }
  }

  /* ============================= MODEL POSING ============================= */
  function poseHumanoid(model, o) {
    if (!model || !model.parts || !model.parts.legL) return;
    var p = model.parts;
    var t = o.t || 0, walk = o.walk || 0, wp = o.walkPhase || 0;
    var sw = Math.sin(wp) * 0.78 * walk;
    p.legL.rotation.x = sw; p.legR.rotation.x = -sw;
    var armSw = -Math.sin(wp) * 0.55 * walk;
    p.armL.rotation.x = armSw; p.armL.rotation.z = 0;
    p.armR.rotation.x = -armSw; p.armR.rotation.z = 0;
    p.torso.rotation.y = 0; p.torso.rotation.x = 0;
    model.body.rotation.x = 0; model.body.rotation.y = 0; model.body.position.z = 0;
    model.body.position.y = Math.abs(Math.sin(wp)) * 0.06 * walk + Math.sin(t * 2.2) * 0.014 * (1 - walk);

    if (o.attack != null && o.attack >= 0) {
      var a = clamp(o.attack, 0, 1);
      p.armR.rotation.x = -2.5 + a * 3.5;
      p.armR.rotation.z = -0.25;
      p.torso.rotation.y = -0.5 + a * 1.0;
      p.torso.rotation.x = 0.12;
    } else if (o.cast != null && o.cast >= 0) {
      var c = clamp(o.cast, 0, 1);
      var up = Math.min(1, c * 3);
      p.armR.rotation.x = -2.3 * up;
      p.armL.rotation.x = -1.6 * up;
      p.torso.rotation.x = -0.08 * up;
    } else if (o.wave) {
      p.armR.rotation.z = -2.35 + Math.sin(t * 7) * 0.35;
      p.armR.rotation.x = 0;
    }
    if (o.spin != null) { model.body.rotation.y = o.spin * Math.PI * 4; }
    if (o.roll != null) {
      var r = clamp(o.roll, 0, 1);
      var th = r * Math.PI * 2;
      model.body.rotation.x = th;
      model.body.position.y = 0.95 - 0.95 * Math.cos(th) + Math.sin(r * Math.PI) * 0.18;
      model.body.position.z = -0.95 * Math.sin(th);
    }
    if (p.cape) p.cape.rotation.x = 0.16 + walk * 0.45 + Math.sin(t * 5) * 0.05;
  }

  function buildPlayerModel(classId, weaponItem, armorItem) {
    var C = DS.CLASSES[classId];
    var model;
    if (classId === 'warrior') {
      model = W.buildHumanoid({ scale: 1.02, headgear: 'helmet', weapon: 'sword', cape: true, pads: true, colors: Object.assign({}, C.colors) });
    } else if (classId === 'mage') {
      model = W.buildHumanoid({ scale: 1.02, headgear: 'hat', weapon: 'staff', cape: true, colors: Object.assign({}, C.colors, { orb: 0x7fe6ff }), eyeGlow: 0x221144 });
    } else {
      model = W.buildHumanoid({ scale: 1.02, headgear: 'hood', weapon: 'bow', weaponHand: 'left', colors: Object.assign({}, C.colors) });
    }
    if (weaponItem && weaponItem.slot === 'weapon') applyWeaponVisual(model, weaponItem);
    if (armorItem && armorItem.slot === 'armor') applyArmorVisual(model, armorItem);
    return model;
  }
  /* equipped weapon tint & glow grows with rarity/enhancement */
  function applyWeaponVisual(model, it) {
    if (!model.parts || !model.parts.weapon) return;
    var tier = DS.tierOf(it), col = new T.Color(tier.color);
    var glow = Math.min(0.9, 0.16 + 0.055 * (it.enh || 0) + (it.tier || 0) * 0.12);
    model.parts.weapon.traverse(function (o) {
      if (!o.isMesh || !o.material || !o.material.color) return;
      if (o.material.emissive) {
        o.material.color.lerp(col, 0.36);
        o.material.emissive.copy(col).multiplyScalar(glow);
      }
    });
  }
  /* equipped armor adds a visible chestplate + shoulder guards in the armor's rarity color (mythic: glowing crimson + gold) */
  function applyArmorVisual(model, it) {
    if (!model.parts || !model.parts.torso) return;
    var tier = DS.tierOf(it);
    var mythic = tier.key === 'mythic';
    var mat = new T.MeshLambertMaterial({ color: mythic ? 0xd61f4a : new T.Color(tier.color).getHex() });
    if (mythic) mat.emissive.setHex(0x7a1230);
    else mat.emissive.setHex(new T.Color(tier.color).multiplyScalar(Math.min(0.6, 0.14 + 0.05 * (it.enh || 0) + (it.tier || 0) * 0.1)).getHex());
    var trim = new T.MeshLambertMaterial({ color: mythic ? 0xffd45a : 0xf6e9c8 });
    if (mythic) trim.emissive.setHex(0x6a4508);
    var torso = model.parts.torso;
    torso.add(W.box(mat, 0.66, 0.44, 0.375, 0, 0.34, 0));
    torso.add(W.box(trim, 0.68, 0.05, 0.39, 0, 0.1, 0));
    torso.add(W.box(trim, 0.1, 0.44, 0.39, 0, 0.34, 0));
    torso.add(W.mesh(W.G.sphere, mat, 0.3, 0.2, 0.32, -0.4, 0.6, 0));
    torso.add(W.mesh(W.G.sphere, mat, 0.3, 0.2, 0.32, 0.4, 0.6, 0));
    if (mythic) {
      /* golden collar, chest emblem and glowing pauldron rims */
      torso.add(W.box(trim, 0.72, 0.08, 0.41, 0, 0.6, 0));
      torso.add(W.box(trim, 0.18, 0.18, 0.05, 0, 0.36, 0.2));
      torso.add(W.mesh(W.G.sphere, trim, 0.34, 0.1, 0.36, -0.4, 0.68, 0));
      torso.add(W.mesh(W.G.sphere, trim, 0.34, 0.1, 0.36, 0.4, 0.68, 0));
    }
  }

  function setFlash(mats) { for (var i = 0; i < mats.length; i++) mats[i].emissive.setHex(0xffffff); }
  function restoreEm(mats) { for (var i = 0; i < mats.length; i++) mats[i].emissive.setHex(mats[i].userData.baseEm || 0); }

  /* ============================= PLAYER ============================= */
  function createPlayer() {
    var C = DS.CLASSES[S.classId];
    var model = buildPlayerModel(S.classId);
    var st = totalStats();
    player = {
      classId: S.classId, C: C, model: model, group: model.group, body: model.body, parts: model.parts, mats: model.mats,
      pos: new T.Vector3(), yaw: 0, hp: st.maxHp, mp: st.maxMp, maxHp: st.maxHp, maxMp: st.maxMp,
      attackCd: 0, cds: [0, 0, 0], dodgeCd: 0, dodgeT: 0, dodgeDir: new T.Vector3(),
      invuln: 0, shield: 0, shieldT: 0, buffAtkT: 0, dead: false, deathT: 0,
      animT: 0, walk: 0, walkPhase: 0, attackAnim: 0, castAnim: 0, spinT: 0, rollAnim: 0,
      dashT: 0, dashDir: new T.Vector3(), dashSpeed: 0, dashKind: null, dashHitSet: [], dashDmg: 0, dashCrit: false, dashRadius: 2.3,
      flash: 0, lastMoveDir: new T.Vector3(0, 0, -1), auraMesh: null,
      noDmgT: 0, regening: false
    };
    scene.add(player.group);
    setupSkillButtons();
  }
  function setupSkillButtons() {
    var C = DS.CLASSES[S.classId];
    el.hudClassName.textContent = C.name;
    el.hudClassIcon.textContent = C.icon;
    [el.btnSkill1, el.btnSkill2, el.btnSkill3].forEach(function (b, i) {
      b.querySelector('.sname').textContent = C.skills[i].name;
      b.querySelector('.scost').textContent = C.skills[i].cost + 'MP';
    });
  }
  function facingDir(yaw) { return { x: Math.sin(yaw), z: Math.cos(yaw) }; }
  function clampToRegion(pos, r) { if (!regionRT || !regionRT.clamp) return; if (r == null) regionRT.clamp(pos); else regionRT.clamp(pos, r); }

  function getMoveDir() {
    var ix = 0, iz = 0;
    if (joystick.x || joystick.y) { ix += joystick.x; iz += joystick.y; }
    if (keys['w'] || keys['arrowup']) iz -= 1;
    if (keys['s'] || keys['arrowdown']) iz += 1;
    if (keys['a'] || keys['arrowleft']) ix -= 1;
    if (keys['d'] || keys['arrowright']) ix += 1;
    var mag = Math.hypot(ix, iz);
    if (mag < 0.15) return { x: 0, z: 0, active: false, mag: 0 };
    var k = Math.min(1, mag) / mag;
    ix *= k; iz *= k;
    var sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    var mx = sy * iz + cy * ix;
    var mz = cy * iz - sy * ix;
    var len = Math.hypot(mx, mz) || 1;
    return { x: mx / len, z: mz / len, active: true, mag: Math.min(1, mag) };
  }

  function setAura(color) {
    clearAura();
    var grp = new T.Group();
    var m = new T.Mesh(W.G.sphere, new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.26, depthWrite: false, blending: T.AdditiveBlending }));
    m.scale.set(1.75, 2.1, 1.75); m.position.y = 1.0;
    grp.add(m);
    var ringM = new T.Mesh(W.G.ring, new T.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    ringM.rotation.x = -Math.PI / 2; ringM.position.y = 0.08; ringM.scale.set(1.05, 1.05, 1);
    grp.add(ringM);
    player.group.add(grp);
    player.auraMesh = grp;
  }
  function clearAura() {
    if (player && player.auraMesh) {
      player.group.remove(player.auraMesh);
      player.auraMesh.traverse(function (o) { if (o.material) o.material.dispose(); });
      player.auraMesh = null;
    }
  }

  function updatePlayer(dt) {
    var p = player;
    if (!p) return;
    p.animT += dt;
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.dodgeCd = Math.max(0, p.dodgeCd - dt);
    for (var i = 0; i < 3; i++) p.cds[i] = Math.max(0, p.cds[i] - dt);
    if (p.invuln > 0) p.invuln -= dt;
    if (p.buffAtkT > 0) p.buffAtkT -= dt;
    if (p.shieldT > 0) { p.shieldT -= dt; if (p.shieldT <= 0) { p.shield = 0; clearAura(); } }
    if (p.flash > 0) { p.flash -= dt; if (p.flash <= 0) restoreEm(p.mats); }
    if (p.attackAnim > 0) p.attackAnim -= dt;
    if (p.castAnim > 0) p.castAnim -= dt;
    if (p.spinT > 0) p.spinT -= dt;
    if (p.rollAnim > 0) p.rollAnim -= dt;
    if (p.auraMesh) {
      var am = p.auraMesh.children[0].material, ar = p.auraMesh.children[1];
      am.opacity = 0.2 + Math.sin(p.animT * 6) * 0.07;
      var rs = 1.0 + Math.sin(p.animT * 4) * 0.08;
      ar.scale.set(rs, rs, 1);
      ar.rotation.z += dt * 0.8;
    }
    if (p.dead) {
      p.regening = false;
      poseHumanoid(p.model, { t: p.animT, walk: 0 });
      p.model.body.rotation.x = -Math.PI / 2.2;
      p.model.body.position.y = 0.25;
      p.deathT += dt;
      return;
    }
    var st = totalStats();
    /* passive MP regeneration: 1/3 of the previous rate ((class mpRegen + 1.2) / 3 per second) */
    p.mp = Math.min(p.maxMp, p.mp + (st.mpRegen + 1.2) / 3 * dt);
    /* automatic HP regeneration: 1/3 of the previous rates — 0.02/3 ≈ 0.67% max HP/s in combat, 0.045/3 = 1.5%/s after 4s without taking damage */
    p.noDmgT += dt;
    var hpBefore = p.hp;
    if (p.hp > 0 && p.hp < p.maxHp) {
      var regenPct = (p.noDmgT >= 4 ? 0.045 : 0.02) / 3;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * regenPct * dt);
    }
    p.regening = p.hp > hpBefore + 0.0001;

    var mv = getMoveDir();
    if (p.dodgeT > 0) {
      p.dodgeT -= dt;
      p.pos.x += p.dodgeDir.x * 15.5 * dt; p.pos.z += p.dodgeDir.z * 15.5 * dt;
    } else if (p.dashT > 0) {
      p.dashT -= dt;
      p.pos.x += p.dashDir.x * p.dashSpeed * dt; p.pos.z += p.dashDir.z * p.dashSpeed * dt;
      if (p.dashKind === 'charge') {
        var hits = targetsInRadius(p.pos.x, p.pos.z, p.dashRadius);
        for (var h = 0; h < hits.length; h++) {
          if (p.dashHitSet.indexOf(hits[h]) < 0) {
            p.dashHitSet.push(hits[h]);
            dealDamageToEnemy(hits[h], p.dashDmg, p.dashCrit);
            shake(0.25);
          }
        }
      }
      if (Math.random() < 0.5) burst(new T.Vector3(p.pos.x, 0.6, p.pos.z), 0x9a8cff, 1, 2, 0.16, 0.3, 0);
    } else if (mv.active && p.spinT <= 0.0) {
      var sp = st.speed * (mv.mag < 0.6 ? 0.55 + mv.mag * 0.75 : 1);
      p.pos.x += mv.x * sp * dt; p.pos.z += mv.z * sp * dt;
      p.yaw = rotateTowards(p.yaw, Math.atan2(mv.x, mv.z), dt * 15);
      p.lastMoveDir.set(mv.x, 0, mv.z);
      p.walk = 1; p.walkPhase += dt * sp * 1.8;
    } else {
      p.walk = 0;
    }

    /* auto basic attack */
    if (autoAttack && p.attackCd <= 0 && p.dodgeT <= 0 && p.dashT <= 0 && p.spinT <= 0) {
      var tgt = nearestTarget(st.range + 0.6);
      if (tgt) tryBasicAttack();
    }

    clampToRegion(p.pos);
    p.group.position.set(p.pos.x, 0, p.pos.z);
    p.group.rotation.y = p.yaw;

    var attackP = p.attackAnim > 0 ? 1 - p.attackAnim / 0.34 : null;
    var castP = p.castAnim > 0 ? 1 - p.castAnim / 0.42 : null;
    var rollP = p.rollAnim > 0 ? 1 - p.rollAnim / 0.36 : null;
    var spinP = p.spinT > 0 ? 1 - p.spinT / 0.45 : null;
    poseHumanoid(p.model, { t: p.animT, walk: p.walk, walkPhase: p.walkPhase, attack: attackP, cast: castP, roll: rollP, spin: spinP });
  }

  /* ============================= TARGET HELPERS ============================= */
  function getTargets() {
    var list = [];
    for (var i = 0; i < enemies.length; i++) if (enemies[i].alive && enemies[i].spawnT <= 0) list.push(enemies[i]);
    if (boss && boss.alive && boss.active && boss.transitionT <= 0 && boss.spawnT <= 0) list.push(boss);
    return list;
  }
  function nearestTarget(maxDist) {
    var tg = getTargets(), best = null, bd = 1e9;
    for (var i = 0; i < tg.length; i++) {
      var t = tg[i];
      var d = dist2(player.pos.x, player.pos.z, t.pos.x, t.pos.z) - (t.radius || 0.8);
      if (d <= maxDist && d < bd) { bd = d; best = t; }
    }
    return best;
  }
  function targetsInRadius(cx, cz, r) {
    var tg = getTargets(), out = [];
    for (var i = 0; i < tg.length; i++) {
      var t = tg[i];
      if (dist2(cx, cz, t.pos.x, t.pos.z) <= r + (t.radius || 0.8)) out.push(t);
    }
    return out;
  }
  function targetsInArc(cx, cz, yaw, range, halfArc) {
    var tg = getTargets(), out = [];
    for (var i = 0; i < tg.length; i++) {
      var t = tg[i];
      var dx = t.pos.x - cx, dz = t.pos.z - cz;
      var d = Math.hypot(dx, dz);
      if (d > range + (t.radius || 0.8)) continue;
      if (Math.abs(angDiff(Math.atan2(dx, dz), yaw)) <= halfArc) out.push(t);
    }
    return out;
  }
  function hitCircle(cx, cz, r) {
    if (!player || player.dead) return false;
    return dist2(player.pos.x, player.pos.z, cx, cz) <= r;
  }
  function hitCone(x0, z0, yaw, r, half) {
    if (!player || player.dead) return false;
    var dx = player.pos.x - x0, dz = player.pos.z - z0;
    if (Math.hypot(dx, dz) > r + 0.4) return false;
    return Math.abs(angDiff(Math.atan2(dx, dz), yaw)) <= half + 0.05;
  }
  function hitRect(x0, z0, dirX, dirZ, len, width) {
    if (!player || player.dead) return false;
    var vx = player.pos.x - x0, vz = player.pos.z - z0;
    var t = vx * dirX + vz * dirZ;
    if (t < -0.4 || t > len) return false;
    return Math.abs(vx * dirZ - vz * dirX) <= width / 2 + 0.45;
  }

  /* ============================= COMBAT ============================= */
  function damagePlayer(raw) {
    var p = player;
    if (!p || p.dead || raw <= 0) return false;
    if (p.invuln > 0 || mode !== 'play') return false;
    var st = totalStats();
    var dmg = Math.round(raw * 100 / (100 + st.def));
    if (p.shield > 0) {
      var ab = Math.min(p.shield, dmg);
      p.shield -= ab; dmg -= ab;
      if (ab > 0) spawnDamage(new T.Vector3(p.pos.x, 2.0, p.pos.z), ab, 'info', '🛡 -' + ab);
      if (p.shield <= 0) { p.shieldT = 0; clearAura(); }
    }
    if (dmg <= 0) return true;
    p.hp -= dmg;
    p.noDmgT = 0; p.regening = false;
    p.flash = 0.12; setFlash(p.mats);
    spawnDamage(new T.Vector3(p.pos.x, 2.05, p.pos.z), dmg, 'taken');
    shake(Math.min(0.6, 0.18 + dmg / 120));
    A.sfx('hurt');
    hitVignette();
    if (p.hp <= 0) { p.hp = 0; playerDie(); }
    return true;
  }

  function dealDamageToEnemy(e, amount, crit, hitPos) {
    if (!e || !e.alive) return;
    var top = hitPos ? new T.Vector3(hitPos.x, (hitPos.y || 1.2) + 0.4, hitPos.z) : new T.Vector3(e.pos.x, e === boss ? 2.6 : 1.5, e.pos.z);
    if (e.invuln > 0) { spawnDamage(top, 0, 'info', '무적'); return; }
    var dmg = Math.max(1, Math.round(amount));
    e.hp -= dmg;
    e.flash = 0.1; setFlash(e.mats);
    spawnDamage(top, dmg, crit ? 'crit' : 'hit');
    if (player) player.mp = Math.min(player.maxMp, player.mp + 2);
    A.sfx(crit ? 'crit' : 'hit');
    burst(top, crit ? 0xffd84a : 0xffffff, crit ? 9 : 4, 5, 0.16, 0.32, 8);
    if (e === boss) {
      if (e.hp <= 0) onBossDefeated();
    } else if (e.hp <= 0) {
      killEnemy(e);
    }
  }

  function tryBasicAttack() {
    var p = player;
    if (!p || p.dead || p.attackCd > 0 || p.dodgeT > 0 || p.dashT > 0) return;
    var C = p.C, st = totalStats();
    var tgt = nearestTarget(st.range + 0.7);
    if (tgt) p.yaw = Math.atan2(tgt.pos.x - p.pos.x, tgt.pos.z - p.pos.z);
    p.attackCd = st.atkCd;
    var isRanged = C.weaponType !== 'sword';
    if (!isRanged) p.attackAnim = 0.34; else p.castAnim = 0.3;
    var crit = Math.random() < st.crit;
    var d = facingDir(p.yaw);
    if (C.weaponType === 'sword') {
      A.sfx('swing');
      after(0.08, function () {
        if (!player || player.dead) return;
        var hits = targetsInArc(player.pos.x, player.pos.z, player.yaw, st.range + 0.7, Math.PI * 0.62);
        for (var i = 0; i < hits.length; i++) dealDamageToEnemy(hits[i], st.atk, crit);
      });
    } else if (C.weaponType === 'staff') {
      A.sfx('magic');
      spawnProjectile({ x: p.pos.x + d.x * 0.8, y: 1.35, z: p.pos.z + d.z * 0.8, dx: d.x, dz: d.z, speed: 26, dmg: st.atk, owner: 'player', radius: 0.5, life: st.range / 26 + 0.12, color: 0xc99bff, size: 0.52, crit: crit });
    } else {
      A.sfx('arrow');
      spawnProjectile({ x: p.pos.x + d.x * 0.8, y: 1.3, z: p.pos.z + d.z * 0.8, dx: d.x, dz: d.z, speed: 34, dmg: st.atk * 0.95, owner: 'player', radius: 0.45, life: st.range / 34 + 0.12, color: 0xffe08a, size: 0.35, crit: crit, arrow: true });
    }
  }

  function doDodge() {
    if (mode !== 'play' || paused || !player || player.dead) return;
    var p = player;
    if (p.dodgeCd > 0 || p.dodgeT > 0 || p.dashT > 0) return;
    var mv = getMoveDir();
    var dx, dz;
    if (mv.active) { dx = mv.x; dz = mv.z; }
    else { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); }
    p.dodgeT = 0.36; p.dodgeDir.set(dx, 0, dz); p.dodgeCd = 1.3; p.invuln = Math.max(p.invuln, 0.45);
    p.rollAnim = 0.36; p.yaw = Math.atan2(dx, dz);
    A.sfx('dodge');
    burst(new T.Vector3(p.pos.x, 0.4, p.pos.z), 0x9a8cff, 6, 3, 0.15, 0.3, 2);
  }

  function castSkill(i) {
    if (mode !== 'play' || paused || !player || player.dead) return;
    var p = player, C = p.C, sk = C.skills[i], st = totalStats();
    if (p.cds[i] > 0 || p.dodgeT > 0) { A.sfx('deny'); return; }
    if (p.mp < sk.cost) { A.sfx('deny'); showToast('MP가 부족합니다!', 'bad', 900); return; }
    p.mp -= sk.cost; p.cds[i] = sk.cd; p.castAnim = 0.42;
    var dir = facingDir(p.yaw);
    var crit = Math.random() < st.crit;
    switch (sk.id) {
      case 'charge': {
        var tgt = nearestTarget(11);
        if (tgt) p.yaw = Math.atan2(tgt.pos.x - p.pos.x, tgt.pos.z - p.pos.z);
        var d = facingDir(p.yaw);
        p.dashDir.set(d.x, 0, d.z); p.dashT = 0.28; p.dashSpeed = 28; p.dashKind = 'charge';
        p.invuln = Math.max(p.invuln, 0.38);
        p.dashHitSet = []; p.dashDmg = st.atk * 1.9; p.dashCrit = crit; p.dashRadius = 2.3;
        A.sfx('charge');
        break;
      }
      case 'whirl': {
        p.spinT = 0.45; p.walk = 0;
        A.sfx('swing'); A.sfx('skill');
        after(0.12, function () {
          if (!player || player.dead) return;
          var hits = targetsInRadius(player.pos.x, player.pos.z, 4.4);
          for (var k = 0; k < hits.length; k++) dealDamageToEnemy(hits[k], st.atk * 1.5, crit);
          burst(new T.Vector3(player.pos.x, 1.0, player.pos.z), 0xffd84a, 14, 8, 0.2, 0.5, 4);
          addRingVisual(player.pos, 0xffd84a, 4.4, 0.4);
        });
        break;
      }
      case 'warcry': {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.35));
        p.buffAtkT = 8; A.sfx('heal');
        addRingVisual(p.pos, 0xffd84a, 5.5, 0.6);
        burst(new T.Vector3(p.pos.x, 1.2, p.pos.z), 0xffd84a, 16, 6, 0.2, 0.8, -2);
        spawnDamage(new T.Vector3(p.pos.x, 1.9, p.pos.z), 0, 'heal', '+' + Math.round(p.maxHp * 0.35));
        showToast('투지의 함성! 공격력 +40% (8초)', 'gold', 1500);
        break;
      }
      case 'meteor': {
        var mt = nearestTarget(st.range + 1.5);
        var tx, tz;
        if (mt) { tx = mt.pos.x; tz = mt.pos.z; }
        else { tx = p.pos.x + dir.x * 9; tz = p.pos.z + dir.z * 9; }
        clampToRegion({ x: 0, z: 0 });
        var rad = 3.6;
        var tg = W.teleCircle(rad, 0xffa53c, 0xffe08a); tg.position.set(tx, 0, tz);
        addTele(tg, 0.6, function () {
          dropMeteorVFX(tx, tz, 0xff7a3c);
          A.sfx('explode'); shake(0.35);
          var hits = targetsInRadius(tx, tz, rad);
          for (var k = 0; k < hits.length; k++) dealDamageToEnemy(hits[k], st.atk * 2.3, crit);
          burst(new T.Vector3(tx, 0.6, tz), 0xff8a3c, 18, 9, 0.26, 0.7, 6);
          burst(new T.Vector3(tx, 0.6, tz), 0xffe08a, 10, 6, 0.2, 0.6, 4);
        }, { color: 0xffa53c });
        A.sfx('magic');
        break;
      }
      case 'frost': {
        A.sfx('frost');
        var fr = 5.2;
        addRingVisual(p.pos, 0x7fe6ff, fr, 0.5);
        var fhits = targetsInRadius(p.pos.x, p.pos.z, fr);
        for (var f = 0; f < fhits.length; f++) { fhits[f].slowT = 3; dealDamageToEnemy(fhits[f], st.atk * 1.2, crit); }
        burst(new T.Vector3(p.pos.x, 0.8, p.pos.z), 0x9fe8ff, 20, 8, 0.2, 0.6, 2);
        break;
      }
      case 'barrier': {
        p.shield = Math.round(p.maxHp * 0.35); p.shieldT = 6;
        A.sfx('shield'); setAura(0x5ab8ff);
        showToast('비전 방벽! 피해 ' + p.shield + ' 흡수 (6초)', 'gold', 1500);
        break;
      }
      case 'multishot': {
        A.sfx('arrow'); A.sfx('skill');
        for (var m = -2; m <= 2; m++) {
          var a = p.yaw + m * 0.16;
          var dd = facingDir(a);
          spawnProjectile({ x: p.pos.x + dd.x * 0.8, y: 1.3, z: p.pos.z + dd.z * 0.8, dx: dd.x, dz: dd.z, speed: 32, dmg: st.atk * 0.8, owner: 'player', radius: 0.45, life: 12 / 32 + 0.12, color: 0xffe08a, size: 0.35, crit: crit, arrow: true });
        }
        break;
      }
      case 'pierce': {
        A.sfx('arrow'); A.sfx('skill');
        spawnProjectile({ x: p.pos.x + dir.x * 0.8, y: 1.3, z: p.pos.z + dir.z * 0.8, dx: dir.x, dz: dir.z, speed: 40, dmg: st.atk * 2.4, owner: 'player', radius: 1.2, life: 16 / 40 + 0.12, color: 0xffd84a, size: 0.8, crit: crit, arrow: true, pierce: true });
        break;
      }
      case 'flip': {
        var ft = nearestTarget(13);
        var bx = -dir.x, bz = -dir.z;
        if (ft) {
          var vx = p.pos.x - ft.pos.x, vz = p.pos.z - ft.pos.z, l = Math.hypot(vx, vz) || 1;
          bx = vx / l; bz = vz / l;
        }
        p.dashDir.set(bx, 0, bz); p.dashT = 0.3; p.dashSpeed = 18; p.dashKind = 'flip';
        p.invuln = Math.max(p.invuln, 0.65); p.rollAnim = 0.36;
        p.yaw = Math.atan2(bx, bz);
        A.sfx('dodge');
        break;
      }
    }
  }

  function playerDie() {
    var p = player;
    if (!p || p.dead) return;
    p.dead = true; p.deathT = 0; S.deaths++;
    p.dodgeT = 0; p.dashT = 0; p.spinT = 0; p.rollAnim = 0;
    A.sfx('death');
    clearHazards();
    saveGame();
  }
  function showRespawnModal() {
    if (modalOpen || endingOpen || mode !== 'play') return;
    respawnOpen = true;
    el.respawnText.textContent = '쓰러졌다... 하지만 세마고의 모험은 계속된다!\n' + regionDef.name + '의 안전 지대에서 다시 일어선다.';
    el.respawnModal.classList.remove('hidden');
    A.sfx('ui');
  }
  function doRespawn() {
    respawnOpen = false; el.respawnModal.classList.add('hidden');
    var p = player, sp = regionDef.spawn;
    p.dead = false; p.deathT = 0; p.hp = p.maxHp; p.mp = p.maxMp; p.invuln = 2.2; p.noDmgT = 0; p.regening = false;
    p.dodgeT = 0; p.dashT = 0; p.spinT = 0; p.rollAnim = 0; p.shield = 0; p.shieldT = 0; p.buffAtkT = 0;
    clearAura();
    p.pos.set(sp.x, 0, sp.z); p.yaw = sp.yaw != null ? sp.yaw : Math.PI;
    p.group.position.copy(p.pos); p.group.rotation.y = p.yaw;
    p.model.body.rotation.x = 0; p.model.body.position.y = 0;
    cam.yaw = 0; cam.pitch = 0.5; cam.dist = 9.8; camCine = null; camBlend = null;
    if (boss && boss.alive) {
      boss.hp = boss.maxHp; boss.phase = 1; boss.active = false; boss.introDone = false;
      boss.patternIdx = 0; boss.patternCd = 2.2; boss.dash = null; boss.lockT = 0; boss.transitionT = 0; boss.invuln = 0; boss.attackAnim = 0;
      boss.pos.set(regionDef.bossSpawn.x, 0, regionDef.bossSpawn.z); boss.yaw = 0;
      boss.group.position.copy(boss.pos);
      el.bossBar.classList.add('hidden');
      el.bossPhase.textContent = boss.def.title || '';
      A.playBgm(regionDef.bgm);
    }
    for (var i = 0; i < enemies.length; i++) { enemies[i].windupT = 0; }
    showToast('부활! <b>페널티 없음</b> — 경험치·골드·장비 그대로!', 'good', 2000);
    A.sfx('heal');
  }

  /* ============================= HAZARDS / TIMERS ============================= */
  function after(delay, fn) { timers.push({ t: delay, fn: fn }); }
  function updateTimers(dt) {
    for (var i = timers.length - 1; i >= 0; i--) {
      var tm = timers[i];
      tm.t -= dt;
      if (tm.t <= 0) {
        timers.splice(i, 1);
        try { tm.fn(); } catch (e) { /* keep game running */ }
      }
    }
  }
  function addTele(group, dur, onFire, opts) {
    opts = opts || {};
    if (!worldGroup) return null;
    worldGroup.add(group);
    var ud = group.userData || {};
    var t = { g: group, t: 0, dur: dur, onFire: onFire, fillMat: ud.fillMat, rimMat: ud.rimMat, baseOp: ud.fillMat ? ud.fillMat.opacity : 0.3, done: false };
    telegs.push(t);
    return t;
  }
  function updateTele(dt) {
    for (var i = telegs.length - 1; i >= 0; i--) {
      var t = telegs[i];
      t.t += dt;
      var k = Math.min(1, t.t / t.dur);
      if (t.fillMat) t.fillMat.opacity = t.baseOp * (0.55 + 0.55 * k) + Math.sin(t.t * 26) * 0.05;
      if (t.rimMat) t.rimMat.opacity = 0.65 + 0.35 * Math.sin(t.t * 22);
      if (t.t >= t.dur) {
        telegs.splice(i, 1);
        if (t.g.parent) t.g.parent.remove(t.g);
        W.disposeGroup(t.g);
        if (t.onFire) { try { t.onFire(); } catch (e) {} }
      }
    }
  }
  function addExpandingRing(center, startR, maxR, speed, dmg, color, knock, exact) {
    if (!worldGroup) return;
    var m = new T.Mesh(W.G.ring, new T.MeshBasicMaterial({ color: color != null ? color : 0xb455ff, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.set(center.x, 0.14, center.z);
    m.scale.set(startR, startR, 1);
    worldGroup.add(m);
    rings.push({ m: m, r: startR, prevR: 0, maxR: maxR, speed: speed, dmg: dmg, hit: false, cx: center.x, cz: center.z, knock: !!knock, exact: !!exact });
  }
  function updateRings(dt) {
    for (var i = rings.length - 1; i >= 0; i--) {
      var r = rings[i];
      var prevR = r.prevR != null ? r.prevR : 0;
      r.prevR = r.r;
      r.r += r.speed * dt;
      r.m.scale.set(r.r, r.r, 1);
      r.m.material.opacity = 0.9 * (1 - r.r / r.maxR);
      if (!r.hit && r.dmg > 0 && player && !player.dead) {
        var d = dist2(player.pos.x, player.pos.z, r.cx, r.cz);
        /* exact: 피해는 파동 전선이 실제로 플레이어를 통과할 때 한 번만, 그리고 표시 원(maxR) 밖으로는 절대 나가지 않는다 */
        var inHit = r.exact ? (d > prevR && d <= Math.min(r.r, r.maxR)) : (Math.abs(d - r.r) <= 1.05);
        if (inHit) {
          if (damagePlayer(r.dmg)) {
            r.hit = true;
            if (r.knock) {
              var vx = player.pos.x - r.cx, vz = player.pos.z - r.cz, l = Math.hypot(vx, vz) || 1;
              player.pos.x += vx / l * 3.4; player.pos.z += vz / l * 3.4;
              clampToRegion(player.pos);
            }
          }
        }
      }
      if (r.r >= r.maxR) {
        if (r.m.parent) r.m.parent.remove(r.m);
        r.m.material.dispose();
        rings.splice(i, 1);
      }
    }
  }
  function clearHazards() {
    for (var i = 0; i < telegs.length; i++) { var g = telegs[i].g; if (g.parent) g.parent.remove(g); W.disposeGroup(g); }
    telegs = [];
    for (var j = 0; j < rings.length; j++) { var m = rings[j].m; if (m.parent) m.parent.remove(m); m.material.dispose(); }
    rings = [];
    for (var k = 0; k < projectiles.length; k++) { var pr = projectiles[k]; if (pr.m.parent) pr.m.parent.remove(pr.m); pr.mat.dispose(); }
    projectiles = [];
    for (var t = 0; t < timers.length; t++) { /* drop pending attack callbacks */ }
    timers = [];
  }

  /* ============================= PROJECTILES ============================= */
  function spawnProjectile(o) {
    if (!worldGroup) return;
    var geo = o.arrow ? W.G.box : W.G.sphere;
    var mat = new T.MeshBasicMaterial({ color: o.color || 0xffffff });
    var m = new T.Mesh(geo, mat);
    if (o.arrow) m.scale.set(0.13, 0.13, 1.05); else { var s = o.size || 0.6; m.scale.set(s, s, s); }
    var pos = new T.Vector3(o.x, o.y != null ? o.y : 1.2, o.z);
    m.position.copy(pos);
    var len = Math.hypot(o.dx, o.dz) || 1;
    var vx = o.dx / len * o.speed, vz = o.dz / len * o.speed;
    m.lookAt(pos.x + o.dx, pos.y, pos.z + o.dz);
    worldGroup.add(m);
    projectiles.push({ m: m, mat: mat, pos: pos, vx: vx, vz: vz, dmg: o.dmg, owner: o.owner, radius: o.radius || 0.5, life: o.life || 2, pierce: !!o.pierce, crit: !!o.crit, hitSet: [] });
  }
  function updateProjectiles(dt) {
    for (var i = projectiles.length - 1; i >= 0; i--) {
      var pr = projectiles[i];
      pr.life -= dt;
      pr.pos.x += pr.vx * dt; pr.pos.z += pr.vz * dt;
      pr.m.position.copy(pr.pos);
      var remove = pr.life <= 0;
      if (!remove) {
        if (pr.owner === 'player') {
          var tg = getTargets();
          for (var j = 0; j < tg.length; j++) {
            var t = tg[j];
            if (pr.hitSet.indexOf(t) >= 0) continue;
            if (dist2(t.pos.x, t.pos.z, pr.pos.x, pr.pos.z) <= (t.radius || 0.8) + pr.radius + 0.4) {
              pr.hitSet.push(t);
              dealDamageToEnemy(t, pr.dmg, pr.crit, pr.pos);
              burst(pr.pos, pr.mat.color.getHex(), 4, 4, 0.14, 0.25, 3);
              if (!pr.pierce) { remove = true; break; }
            }
          }
        } else if (player && !player.dead && player.invuln <= 0) {
          if (dist2(player.pos.x, player.pos.z, pr.pos.x, pr.pos.z) <= 0.55 + pr.radius) {
            if (damagePlayer(pr.dmg)) {
              burst(pr.pos, pr.mat.color.getHex(), 5, 4, 0.15, 0.3, 3);
              remove = true;
            }
          }
        }
      }
      if (remove) {
        if (pr.m.parent) pr.m.parent.remove(pr.m);
        pr.mat.dispose();
        projectiles.splice(i, 1);
      }
    }
  }

  /* ============================= ENEMIES ============================= */
  function spawnMob(def, elite, pos, pointIdx) {
    if (!worldGroup) return null;
    var reg = regionDef.id;
    var model = W.buildMobModel(def);
    var e = {
      kind: elite ? 'elite' : 'mob', def: def, isElite: !!elite, model: model, group: model.group, body: model.body, mats: model.mats,
      pos: pos.clone(), home: pos.clone(), yaw: Math.random() * Math.PI * 2,
      hp: def.hp, maxHp: def.hp, atk: def.atk, speed: def.speed, radius: def.radius, range: def.range, atkCdMax: def.atkCd,
      atkCd: 0.8 + Math.random() * 1.5, exp: def.exp, alive: true, deadT: 0, spawnT: 0.45, flash: 0, slowT: 0,
      windupT: 0, windupMax: elite ? 0.75 : 0.6, walk: 0, walkPhase: Math.random() * 10, animT: Math.random() * 10,
      wanderT: Math.random() * 3, wanderDir: new T.Vector3(1, 0, 0), wanderMove: false,
      baseScale: model.group.scale.x, pointIdx: pointIdx, slow: 1
    };
    if (elite) { e.goldMin = 30 + reg * 12; e.goldMax = 50 + reg * 18; }
    else { e.goldMin = 5 + reg * 4; e.goldMax = 11 + reg * 7; }
    model.group.position.set(pos.x, 0, pos.z);
    model.group.rotation.y = e.yaw;
    model.group.scale.setScalar(e.baseScale * 0.01);
    worldGroup.add(model.group);
    enemies.push(e);
    return e;
  }
  function spawnDrone(pos) {
    if (!worldGroup) return null;
    var model = W.buildDrone(0xffd35a, 0x6a4508);
    var e = {
      kind: 'drone', def: {}, isElite: false, model: model, group: model.group, body: model.body, mats: model.mats,
      pos: pos.clone(), home: pos.clone(), yaw: 0, hp: 60, maxHp: 60, atk: boss ? boss.atk * 0.5 : 20,
      speed: 4, radius: 0.8, range: 0, atkCd: 1.2 + Math.random() * 1.2, exp: 15, alive: true, deadT: 0, spawnT: 0.35,
      flash: 0, slowT: 0, windupT: 0, walk: 0, walkPhase: 0, animT: Math.random() * 10, wanderT: 0,
      wanderDir: new T.Vector3(1, 0, 0), wanderMove: false, baseScale: 1, orbitA: Math.random() * Math.PI * 2, pointIdx: -1, goldMin: 8, goldMax: 14
    };
    model.group.position.copy(pos);
    worldGroup.add(model.group);
    enemies.push(e);
    return e;
  }
  function killEnemy(e) {
    if (!e.alive) return;
    e.alive = false; e.windupT = 0;
    S.kills++;
    if (e.kind === 'drone') {
      e.deadT = 0.4;
      gainExp(e.exp);
      S.gold += 8 + Math.floor(Math.random() * 8);
      A.sfx('explode');
      burst(new T.Vector3(e.pos.x, e.pos.y || 1.5, e.pos.z), 0xffd35a, 10, 6, 0.18, 0.4, 4);
      return;
    }
    e.deadT = 0.55;
    /* boss gate: count defeated normal monsters per region (elites count too) */
    var rkId = regionDef ? regionDef.id : S.region;
    if (!Array.isArray(S.regionKills)) S.regionKills = [0, 0, 0, 0];
    S.regionKills[rkId] = Math.max(0, (parseInt(S.regionKills[rkId], 10) || 0) + 1);
    updateQuest();
    A.sfx('explode');
    burst(new T.Vector3(e.pos.x, 1.0, e.pos.z), e.isElite ? 0xffd84a : 0xffffff, e.isElite ? 18 : 10, 7, 0.2, 0.5, 5);
    gainExp(e.exp);
    var g = Math.round(e.goldMin + Math.random() * (e.goldMax - e.goldMin));
    S.gold += g;
    spawnDamage(new T.Vector3(e.pos.x, 2.2, e.pos.z), g, 'gold', '+' + g + '🪙');
    var reg = regionDef.id;
    if (e.isElite) {
      var stn = 2 + Math.floor(reg / 2) + (Math.random() < 0.5 ? 1 : 0);
      S.stones += stn;
      spawnDamage(new T.Vector3(e.pos.x, 2.6, e.pos.z), stn, 'info', '+' + stn + '💎');
    } else if (Math.random() < 0.18) {
      S.stones += 1;
      spawnDamage(new T.Vector3(e.pos.x, 2.6, e.pos.z), 1, 'info', '+1💎');
    }
    var itemChance = e.isElite ? 0.6 : 0.14;
    if (Math.random() < itemChance) {
      var slot = Math.random() < 0.5 ? 'weapon' : 'armor';
      var tier = DS.rollTier(reg, e.isElite ? 1 : 0);
      var it = DS.genItem(slot, reg, tier);
      addItem(it);
      var td = DS.tierOf(it);
      var statTxt = it.slot === 'weapon' ? '공격력 +' + it.atk : '방어 +' + it.def + ' / 체력 +' + it.hp;
      showToast('획득! <b style="color:' + td.color + '">[' + td.name + '] ' + it.name + '</b> · ' + statTxt, 'gold', 1900);
      A.sfx('loot');
    }
    if (e.isElite) respawnQueue.push({ t: regionDef.eliteRespawn, elite: true });
    else respawnQueue.push({ t: regionDef.mobRespawn, elite: false });
    saveGame();
  }
  function updateRespawns(dt) {
    for (var i = respawnQueue.length - 1; i >= 0; i--) {
      var q = respawnQueue[i];
      q.t -= dt;
      if (q.t > 0) continue;
      respawnQueue.splice(i, 1);
      if (q.elite) {
        var hasElite = false;
        for (var k = 0; k < enemies.length; k++) if (enemies[k].alive && enemies[k].isElite) hasElite = true;
        if (!hasElite && !(boss && boss.alive && boss.active)) {
          var ep = regionDef.eliteSpawn;
          spawnMob(regionDef.elite, true, new T.Vector3(ep[0], 0, ep[1]), -1);
        } else respawnQueue.push({ t: 7, elite: true });
      } else {
        var cn = 0;
        for (var m = 0; m < enemies.length; m++) if (enemies[m].alive && enemies[m].kind === 'mob') cn++;
        if (cn < 6 && !(boss && boss.alive && boss.active) && !dongDefeat) {
          var pi = Math.floor(Math.random() * regionDef.spawnPoints.length);
          var sp = regionDef.spawnPoints[pi];
          if (dist2(player.pos.x, player.pos.z, sp[0], sp[1]) > 5) {
            spawnMob(regionDef.mobs[Math.random() < 0.5 ? 0 : 1], false, new T.Vector3(sp[0], 0, sp[1]), pi);
          } else respawnQueue.push({ t: 2, elite: false });
        }
      }
    }
  }

  function updateEnemies(dt) {
    if (!player) return;
    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i];
      if (!e.alive) {
        e.deadT -= dt;
        if (e.kind === 'drone') {
          e.group.rotation.z += dt * 10;
          e.group.scale.setScalar(Math.max(0.01, e.baseScale * Math.max(0, e.deadT / 0.4)));
        } else {
          e.group.rotation.z += dt * 5;
          e.group.scale.setScalar(Math.max(0.01, e.baseScale * Math.max(0, e.deadT / 0.55)));
          e.group.position.y = -0.6 * (1 - Math.max(0, e.deadT / 0.55));
        }
        if (e.deadT <= 0) {
          if (e.group.parent) e.group.parent.remove(e.group);
          W.disposeGroup(e.group);
          enemies.splice(i, 1);
        }
        continue;
      }
      if (e.flash > 0) { e.flash -= dt; if (e.flash <= 0) restoreEm(e.mats); }
      e.animT += dt;
      if (e.spawnT > 0) {
        e.spawnT -= dt;
        var sk = clamp(1 - e.spawnT / 0.45, 0.03, 1);
        e.group.scale.setScalar(e.baseScale * sk);
      }

      /* ---------- DRONE ---------- */
      if (e.kind === 'drone') {
        var cx = (boss && boss.alive) ? boss.pos.x : 0, cz = (boss && boss.alive) ? boss.pos.z : 0;
        e.orbitA += dt * 1.1;
        var tx = cx + Math.cos(e.orbitA + e.animT * 0.13) * 5.2, tz = cz + Math.sin(e.orbitA + e.animT * 0.13) * 5.2;
        e.pos.x += (tx - e.pos.x) * Math.min(1, dt * 3);
        e.pos.z += (tz - e.pos.z) * Math.min(1, dt * 3);
        var ty = 2.5 + Math.sin(e.animT * 3 + e.orbitA) * 0.3;
        e.group.position.set(e.pos.x, ty, e.pos.z);
        e.pos.y = ty;
        e.group.rotation.y += dt * 2;
        if (e.spawnT <= 0 && !player.dead) {
          e.atkCd -= dt;
          if (e.atkCd <= 0) {
            e.atkCd = 2.7;
            var adx = player.pos.x - e.pos.x, adz = player.pos.z - e.pos.z, al = Math.hypot(adx, adz) || 1;
            spawnProjectile({ x: e.pos.x, y: ty, z: e.pos.z, dx: adx / al, dz: adz / al, speed: 11, dmg: e.atk, owner: 'enemy', radius: 0.5, life: 4.5, color: 0xffd35a, size: 0.7 });
            A.sfx('magic');
          }
        }
        continue;
      }

      /* ---------- MOB ---------- */
      if (e.slowT > 0) { e.slowT -= dt; e.slow = 0.45; } else e.slow = 1;
      var pdx = player.pos.x - e.pos.x, pdz = player.pos.z - e.pos.z;
      var pd = Math.hypot(pdx, pdz);
      var sp2 = e.speed * e.slow;
      if (e.windupT > 0) {
        e.windupT -= dt;
      } else if (!player.dead && pd < 18 && e.spawnT <= 0 && !(boss && boss.alive && boss.active && !e.isElite && false)) {
        e.atkCd -= dt;
        if (pd > e.range + 0.4) {
          if (pd > 0.8) {
            e.pos.x += pdx / pd * sp2 * dt; e.pos.z += pdz / pd * sp2 * dt;
            e.yaw = Math.atan2(pdx, pdz);
            e.walk = 1; e.walkPhase += dt * sp2 * 1.9;
          }
        } else {
          e.yaw = Math.atan2(pdx, pdz);
          e.walk = 0;
          if (e.atkCd <= 0) {
            e.atkCd = e.atkCdMax;
            e.windupT = e.windupMax;
            var isEl = e.isElite;
            var tx2, tz2, rad2, dmg2;
            if (isEl) {
              tx2 = clamp(player.pos.x, -30.3, 30.3); tz2 = clamp(player.pos.z, -20.3, 20.3); rad2 = 3.0; dmg2 = e.atk * 1.15;
            } else {
              tx2 = e.pos.x + pdx / pd * 1.3; tz2 = e.pos.z + pdz / pd * 1.3; rad2 = 1.85; dmg2 = e.atk;
            }
            var tg2 = W.teleCircle(rad2, 0xff2d3c, 0xff8a94);
            tg2.position.set(tx2, 0, tz2);
            addTele(tg2, e.windupMax, function () {
              if (!e.alive) return;
              A.sfx('swing');
              if (hitCircle(tx2, tz2, rad2 + 0.35)) damagePlayer(dmg2);
              burst(new T.Vector3(tx2, 0.4, tz2), 0xff5a66, 5, 4, 0.15, 0.3, 4);
            });
          }
        }
      } else {
        e.walk = 0;
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = 2 + Math.random() * 3;
          e.wanderDir.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
          e.wanderMove = Math.random() < 0.6;
        }
        if (e.wanderMove && e.spawnT <= 0) {
          var nx = e.pos.x + e.wanderDir.x * sp2 * 0.4 * dt, nz = e.pos.z + e.wanderDir.z * sp2 * 0.4 * dt;
          if (dist2(nx, nz, e.home.x, e.home.z) < 5) {
            e.pos.x = nx; e.pos.z = nz;
            e.yaw = rotateTowards(e.yaw, Math.atan2(e.wanderDir.x, e.wanderDir.z), dt * 4);
            e.walk = 0.35; e.walkPhase += dt * 4;
          }
        }
      }
      clampToRegion(e.pos, e.radius || 0.8);
      e.group.position.set(e.pos.x, 0, e.pos.z);
      e.group.rotation.y = e.yaw;
      if (e.model.parts && e.model.parts.legL) {
        var atkP = e.windupT > 0 ? 1 - clamp(e.windupT / e.windupMax, 0, 1) : null;
        poseHumanoid(e.model, { t: e.animT, walk: e.walk, walkPhase: e.walkPhase, attack: atkP });
      } else {
        e.body.position.y = Math.sin(e.animT * 4) * 0.08 + 0.1;
        e.body.rotation.y += dt * 0.8;
      }
    }
  }

  /* ============================= BOSS ============================= */
  function spawnBoss() {
    var bd = regionDef.boss;
    var m = W.buildBoss(bd.kind);
    var baseScale = m.group.scale.x || 1;   /* preserve each boss's designed giant scale (1.75~2.05) */
    var sp = regionDef.bossSpawn;
    boss = {
      isBoss: true, def: bd, model: m, group: m.group, body: m.body, parts: m.parts, mats: m.mats, extra: m.extra, baseScale: baseScale,
      pos: new T.Vector3(sp.x, 0, sp.z), yaw: 0, hp: bd.hp, maxHp: bd.hp, atk: bd.atk, speed: bd.speed, radius: bd.radius,
      alive: true, active: false, introDone: false, phase: 1, patternIdx: 0, patternCd: 2.4, lockT: 0, transitionT: 0, invuln: 0,
      dash: null, attackAnim: 0, animT: 0, walk: 0, walkPhase: 0, walk_: 0, flash: 0, deadT: 0, spawnT: 0.4, slowT: 0, exp: bd.exp
    };
    boss.group.position.copy(boss.pos);
    boss.group.scale.setScalar(0.01);
    worldGroup.add(boss.group);
    el.bossBar.classList.add('hidden');
  }

  function startBossIntro() {
    var b = boss;
    if (!b || b.introDone) return;
    b.introDone = true;
    el.warningText.textContent = '[' + regionDef.name + '] 보스 등장!';
    var wsub = $('warningSub');
    if (wsub) wsub.textContent = b.def.name + ' — ' + (b.def.title || '');
    el.warningBanner.classList.remove('hidden');
    A.sfx('boss');
    A.playBgm(regionDef.bossBgm);
    queueNarration('enc_' + regionDef.id);
    shake(0.7);
    var toYaw = Math.atan2(player.pos.x - b.pos.x, player.pos.z - b.pos.z);
    camCine = { t: 0, dur: 2.3, fromYaw: cam.yaw, toYaw: toYaw };
    after(1.0, function () {
      if (boss === b && b.alive) {
        b.active = true;
        el.bossBar.classList.remove('hidden');
        el.bossName.textContent = b.def.name;
        el.bossPhase.textContent = b.def.title || '';
        el.bossHpFill.style.width = '100%';
      }
    });
    setTimeout(function () { el.warningBanner.classList.add('hidden'); }, 2600);
  }

  function startPhase2() {
    var b = boss;
    if (!b) return;
    b.phase = 2; b.transitionT = 1.4; b.invuln = 1.5; b.patternCd = 2.0; b.dash = null;
    A.sfx('boss'); A.playBgm('boss4b');
    showToast('닥터 동: "이 교실도, 이 학교도... 전부 내 동현월드가 된다!"', 'bad', 2800);
    /* 광폭화 연출: 경고 배너 · 화면 플래시 · 함성 SFX만 — 나레이션 바는 띄우지 않는다 */
    el.warningText.textContent = '닥터 동 · 광폭화!';
    var wsub = $('warningSub');
    if (wsub) wsub.textContent = '동현월드가 교실 전체를 삼킨다';
    if (el.warningBanner) el.warningBanner.classList.remove('hidden');
    if (phaseWarnTimer) clearTimeout(phaseWarnTimer);
    phaseWarnTimer = setTimeout(function () { if (el.warningBanner) el.warningBanner.classList.add('hidden'); }, 1900);
    addExpandingRing(b.pos, 1.5, 18, 28, 0, 0x9d4dff);
    addRingVisual(b.pos, 0xb455ff, 10, 0.8);
    shake(0.9);
    flashOverlay(0.5, 0.6);
    burst(new T.Vector3(b.pos.x, 2, b.pos.z), 0xb455ff, 24, 11, 0.24, 0.9, 4);
    el.bossPhase.textContent = '페이즈 2 · 광폭화';
  }

  /* boss attack helpers */
  function bossMeteor(tx, tz, rad, dur, dmg, color) {
    var tg = W.teleCircle(rad, color || 0xff2d3c, 0xff9aa4);
    tg.position.set(tx, 0, tz);
    addTele(tg, dur, function () {
      dropMeteorVFX(tx, tz, color === 0xa35bff || color === 0x9a4dff ? 0xb455ff : 0xff8a3c);
      if (hitCircle(tx, tz, rad + 0.3)) damagePlayer(dmg);
      A.sfx('explode'); shake(0.25);
      burst(new T.Vector3(tx, 0.5, tz), color === 0xa35bff || color === 0x9a4dff ? 0xb455ff : 0xffa53c, 8, 6, 0.2, 0.5, 6);
    }, { color: color });
  }

  var BOSS_PATTERNS = {
    kim: [
      function (b) {
        A.sfx('swing');
        var n = 5;
        for (var i = 0; i < n; i++) {
          after(i * 0.2, function () {
            if (!b.alive || boss !== b || !b.active) return;
            var base = Math.atan2(player.pos.x - b.pos.x, player.pos.z - b.pos.z);
            var a = base + (i - (n - 1) / 2) * 0.085;
            spawnProjectile({ x: b.pos.x + Math.sin(a) * 1.4, y: 2.0, z: b.pos.z + Math.cos(a) * 1.4, dx: Math.sin(a), dz: Math.cos(a), speed: 13.5, dmg: b.atk * 0.8, owner: 'enemy', radius: 0.6, life: 3.4, color: 0xfff4d0, size: 1.0 });
            A.sfx('magic');
          });
        }
      },
      function (b) {
        var dx = player.pos.x - b.pos.x, dz = player.pos.z - b.pos.z, len = Math.hypot(dx, dz) || 1;
        var dir = { x: dx / len, z: dz / len };
        var yaw = Math.atan2(dir.x, dir.z);
        b.yaw = yaw; b.lockT = 1.05;
        var tg = W.teleRect(17, 2.9, 0xff2d3c);
        tg.position.set(b.pos.x, 0, b.pos.z); tg.rotation.y = yaw + Math.PI;
        addTele(tg, 1.0, function () {
          if (!b.alive) return;
          A.sfx('charge'); shake(0.5);
          b.dash = { t: 0.32, dur: 0.32, dir: new T.Vector3(dir.x, 0, dir.z), speed: 19, ox: b.pos.x, oz: b.pos.z, dmg: b.atk * 1.25, hit: false };
        });
      },
      function (b) {
        var px = player.pos.x, pz = player.pos.z;
        bossMeteor(clamp(px, -26, 26), clamp(pz, -20, 20), 2.35, 1.15, b.atk * 1.05, 0xff2d3c);
        bossMeteor(clamp(px + (Math.random() - 0.5) * 5, -26, 26), clamp(pz + (Math.random() - 0.5) * 5, -20, 20), 2.35, 0.95, b.atk * 1.05, 0xff2d3c);
        for (var i = 0; i < 6; i++) {
          var a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 8;
          bossMeteor(clamp(px + Math.cos(a) * r, -26, 26), clamp(pz + Math.sin(a) * r, -20, 20), 2.35, 1.0 + Math.random() * 0.45, b.atk * 1.05, 0xff2d3c);
        }
      }
    ],
    head: [
      function (b) {
        b.lockT = 0.95;
        A.sfx('swing');
        var cx = b.pos.x, cz = b.pos.z, cyaw = b.yaw;
        var tg = W.teleCone(11.5, 1.25, 0xff2d3c);
        tg.position.set(cx, 0, cz); tg.rotation.y = cyaw + Math.PI;
        addTele(tg, 0.9, function () {
          if (!b.alive) return;
          if (hitCone(cx, cz, cyaw, 11.5, 0.625)) damagePlayer(b.atk * 1.15);
          A.sfx('swing'); shake(0.3);
          addRingVisual({ x: cx, z: cz }, 0xff5a66, 8, 0.35);
        });
      },
      function (b) {
        var px = player.pos.x, pz = player.pos.z;
        var mk = function (tx, tz, dur) { bossMeteor(clamp(tx, -30.3, 30.3), clamp(tz, -20.3, 20.3), 2.8, dur, b.atk * 1.05, 0xff2d3c); };
        mk(px, pz, 1.15);
        for (var i = 0; i < 4; i++) {
          var a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 7;
          mk(px + Math.cos(a) * r, pz + Math.sin(a) * r, 1.0 + Math.random() * 0.5);
        }
      },
      function (b) {
        b.lockT = 1.55;
        A.sfx('magic');
        var bx = b.pos.x, bz = b.pos.z, base = b.yaw;
        var n = 7;
        for (var k = 0; k < n; k++) {
          (function (k) {
            var a = base - 0.8 + k * (1.6 / (n - 1));
            var d = { x: Math.sin(a), z: Math.cos(a) };
            var tg = W.teleRect(23, 1.5, 0xff2d6a);
            tg.position.set(bx, 0, bz); tg.rotation.y = a + Math.PI;
            addTele(tg, 0.55 + k * 0.11, function () {
              if (!b.alive) return;
              if (hitRect(bx, bz, d.x, d.z, 23, 1.5)) damagePlayer(b.atk * 0.9);
              A.sfx('magic');
            }, { color: 0xff2d6a });
          })(k);
        }
      },
      function (b) {
        var cnt = 0;
        for (var i = 0; i < enemies.length; i++) if (enemies[i].alive && enemies[i].kind === 'mob') cnt++;
        if (cnt >= 8) { BOSS_PATTERNS.head[0](b); return; }
        A.sfx('boss');
        showToast('2학년 학년부장: "야근 망령들, 저 녀석을 잡아라!"', 'bad', 1900);
        for (var k = 0; k < 2; k++) {
          var a = (k === 0 ? -1 : 1) * 1.2;
          var px = clamp(b.pos.x + Math.sin(b.yaw + a) * 3.5, -29.3, 29.3), pz = clamp(b.pos.z + Math.cos(b.yaw + a) * 3.5, -19.8, 19.8);
          spawnMob(regionDef.mobs[1], false, new T.Vector3(px, 0, pz), -1);
          burst(new T.Vector3(px, 1, pz), 0xb455ff, 10, 6, 0.2, 0.5, 2);
        }
      }
    ],
    principal: [
      function (b) {
        var px = player.pos.x, pz = player.pos.z;
        var list = [[px, pz], [px + (Math.random() - 0.5) * 4, pz + (Math.random() - 0.5) * 4]];
        for (var i = 0; i < 5; i++) {
          var a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 8;
          list.push([px + Math.cos(a) * r, pz + Math.sin(a) * r]);
        }
        list.forEach(function (p, i) {
          var tx = clamp(p[0], -30.3, 30.3), tz = clamp(p[1], -20.3, 20.3);
          var tg = W.teleCircle(2.3, 0xffb020, 0xffe08a);
          tg.position.set(tx, 0, tz);
          addTele(tg, 1.15 + (i % 2) * 0.2, function () {
            if (!b.alive) return;
            if (hitCircle(tx, tz, 2.3)) damagePlayer(b.atk * 1.2);
            addFxPillar(new T.Vector3(tx, 0, tz), 0xffd35a, 1.6, 16);
            A.sfx('explode'); A.sfx('skill'); shake(0.35);
          }, { color: 0xffb020 });
        });
      },
      function (b) {
        b.lockT = 1.4;
        A.sfx('skill');
        var bx = b.pos.x, bz = b.pos.z;
        var tg = W.teleCircle(13.5, 0xffb020, 0xffe08a);
        tg.position.set(bx, 0, bz);
        addTele(tg, 1.35, function () {
          if (!b.alive) return;
          A.sfx('explode'); shake(0.6);
          addExpandingRing({ x: bx, z: bz }, 1.8, 13.5, 20, b.atk * 1.4, 0xffd35a, true, true);
        }, { color: 0xffb020 });
      },
      function (b) {
        var cnt = 0;
        for (var i = 0; i < enemies.length; i++) if (enemies[i].alive && enemies[i].kind === 'drone') cnt++;
        if (cnt >= 3) { BOSS_PATTERNS.principal[0](b); return; }
        A.sfx('boss');
        showToast('세마고등학교장: "충성스러운 부하들이여!"', 'bad', 1800);
        for (var k = 0; k < 3; k++) {
          var a = k / 3 * Math.PI * 2;
          spawnDrone(new T.Vector3(clamp(b.pos.x + Math.cos(a) * 4, -29.3, 29.3), 2.6, clamp(b.pos.z + Math.sin(a) * 4, -19.8, 19.8)));
        }
      }
    ],
    dong: [
      function (b) { /* 0: clones */
        A.sfx('magic');
        var n = b.phase === 2 ? 8 : 6;
        for (var i = 0; i < n; i++) {
          (function (i) {
            after(i * 0.09, function () {
              if (!b.alive) return;
              var a0 = i / n * Math.PI * 2 + b.animT;
              var ox = b.pos.x + Math.cos(a0) * 2.3, oz = b.pos.z + Math.sin(a0) * 2.3;
              var a = Math.atan2(player.pos.x - ox, player.pos.z - oz);
              spawnProjectile({ x: ox, y: 1.8, z: oz, dx: Math.sin(a), dz: Math.cos(a), speed: 15, dmg: b.atk * 0.65, owner: 'enemy', radius: 0.55, life: 3, color: 0xb455ff, size: 0.9 });
            });
          })(i);
        }
      },
      function (b) { /* 1: voidRings */
        A.sfx('skill'); A.sfx('boss');
        var n = b.phase === 2 ? 3 : 2;
        for (var i = 0; i < n; i++) {
          (function (i) {
            after(i * 0.45, function () {
              if (!b.alive) return;
              addExpandingRing(b.pos, 1.6, 20, 11 + i * 1.8, b.atk * 0.95, 0xb455ff);
            });
          })(i);
        }
      },
      function (b) { /* 2: shadowDash */
        var dx = player.pos.x - b.pos.x, dz = player.pos.z - b.pos.z, len = Math.hypot(dx, dz) || 1;
        var dir = { x: dx / len, z: dz / len };
        var yaw = Math.atan2(dir.x, dir.z);
        b.yaw = yaw; b.lockT = 0.95;
        var tg = W.teleRect(16, 2.6, 0x9a4dff);
        tg.position.set(b.pos.x, 0, b.pos.z); tg.rotation.y = yaw + Math.PI;
        addTele(tg, 0.9, function () {
          if (!b.alive) return;
          A.sfx('charge'); shake(0.45);
          b.dash = { t: 0.3, dur: 0.3, dir: new T.Vector3(dir.x, 0, dir.z), speed: 22, ox: b.pos.x, oz: b.pos.z, dmg: b.atk * 1.15, hit: false };
        }, { color: 0x9a4dff });
      },
      function (b) { /* 3: collapse */
        A.sfx('boss');
        var px = player.pos.x, pz = player.pos.z;
        var list = [[px, pz], [px + (Math.random() - 0.5) * 3, pz + (Math.random() - 0.5) * 3]];
        for (var i = 0; i < 8; i++) {
          var a = Math.random() * Math.PI * 2, r = 2.5 + Math.random() * 9;
          list.push([px + Math.cos(a) * r, pz + Math.sin(a) * r]);
        }
        list.forEach(function (p, i) {
          var l = Math.hypot(p[0], p[1]);
          var tx = p[0], tz = p[1];
          if (l > 19.3) { tx = p[0] / l * 19.3; tz = p[1] / l * 19.3; }
          bossMeteor(tx, tz, 2.4, 1.15 + (i % 3) * 0.13, b.atk * 1.25, 0xa35bff);
        });
      }
    ]
  };
  BOSS_PATTERNS.kim[0].gap = 2.2; BOSS_PATTERNS.kim[1].gap = 2.9; BOSS_PATTERNS.kim[2].gap = 2.6;
  BOSS_PATTERNS.head[0].gap = 2.3; BOSS_PATTERNS.head[1].gap = 2.4; BOSS_PATTERNS.head[2].gap = 2.6; BOSS_PATTERNS.head[3].gap = 2.3;
  BOSS_PATTERNS.principal[0].gap = 2.6; BOSS_PATTERNS.principal[1].gap = 3.0; BOSS_PATTERNS.principal[2].gap = 2.6;
  BOSS_PATTERNS.dong[0].gap = 2.3; BOSS_PATTERNS.dong[1].gap = 2.9; BOSS_PATTERNS.dong[2].gap = 2.8; BOSS_PATTERNS.dong[3].gap = 2.6;

  function runBossPattern(b) {
    var kind = b.def.kind, pat;
    if (kind === 'dong' && b.phase === 2) {
      var order = [3, 0, 1, 2];
      pat = BOSS_PATTERNS.dong[order[b.patternIdx % order.length]];
      b.patternIdx++;
      b.patternCd = pat.gap - 0.4;
    } else {
      var seq = BOSS_PATTERNS[kind];
      pat = seq[b.patternIdx % seq.length];
      b.patternIdx++;
      b.patternCd = pat.gap;
    }
    b.attackAnim = 0.5;
    pat(b);
  }

  function animateBossExtras(b, dt) {
    var ex = b.extra; if (!ex) return;
    if (ex.ball) { ex.ball.rotation.y += dt * 2.2; ex.ball.position.y = 2.35 + Math.sin(b.animT * 2) * 0.12; }
    if (ex.halo) ex.halo.rotation.z += dt * 0.9;
    if (ex.shards) {
      for (var i = 0; i < ex.shards.length; i++) {
        var a = b.animT * 1.7 + i * Math.PI / 2;
        ex.shards[i].position.set(Math.cos(a) * 1.6, 1.15 + Math.sin(b.animT * 2 + i) * 0.35, Math.sin(a) * 1.6);
        ex.shards[i].rotation.y += dt * 3;
      }
    }
    if (ex.ring) ex.ring.material.opacity = 0.3 + Math.sin(b.animT * 4) * 0.15;
  }

  function updateBoss(dt) {
    if (!boss) return;
    var b = boss;
    if (b.flash > 0) { b.flash -= dt; if (b.flash <= 0) restoreEm(b.mats); }
    if (!b.alive) {
      if (dongDefeat) return;   /* Dr. Dong's defeat is driven by updateDongDefeat */
      b.deadT -= dt; b.animT += dt;
      poseHumanoid(b.model, { t: b.animT, walk: 0, walkPhase: 0 });
      b.group.rotation.z += dt * 1.6;
      b.group.scale.setScalar(Math.max(0.01, b.baseScale * (b.deadT / 1.6)));
      if (b.deadT <= 0) {
        if (b.group.parent) b.group.parent.remove(b.group);
        W.disposeGroup(b.group);
        boss = null;
        el.bossBar.classList.add('hidden');
      }
      return;
    }
    b.animT += dt;
    if (b.spawnT > 0) { b.spawnT -= dt; b.group.scale.setScalar(b.baseScale * clamp(1 - b.spawnT / 0.4, 0.05, 1)); }
    if (!b.active) {
      /* boss wake gate: 15 monster kills in this region, then step inside the glowing floor ring */
      if (!b.introDone && !player.dead) {
        var gd = dist2(player.pos.x, player.pos.z, b.pos.x, b.pos.z);
        if (gd <= BOSS_TRIG_RADIUS) {
          if (regionKills() >= BOSS_GATE_KILLS) {
            bossGateInside = false;
            startBossIntro();
          } else if (!bossGateInside) {
            bossGateInside = true;
            var remain = BOSS_GATE_KILLS - regionKills();
            showToast('🔒 몬스터 <b>' + remain + '마리</b> 더 처치해야 보스가 깨어납니다!', 'bad', 2200);
            A.sfx('deny');
          }
        } else if (gd > BOSS_TRIG_RADIUS + 0.8) bossGateInside = false;
      }
      poseHumanoid(b.model, { t: b.animT, walk: 0, walkPhase: 0 });
      b.group.position.set(b.pos.x, b.def.kind === 'dong' ? 0.15 + Math.sin(b.animT * 2.2) * 0.12 : 0, b.pos.z);
      b.group.rotation.y = b.yaw;
      animateBossExtras(b, dt);
      return;
    }
    if (b.invuln > 0) b.invuln -= dt;
    if (b.lockT > 0) b.lockT -= dt;
    if (b.attackAnim > 0) b.attackAnim -= dt;
    if (b.def.kind === 'dong' && b.phase === 1 && b.hp <= b.maxHp * 0.5 && b.transitionT <= 0 && b.hp > 0) startPhase2();
    if (b.transitionT > 0) {
      b.transitionT -= dt;
      b.group.position.set(b.pos.x + (Math.random() - 0.5) * 0.14, 0.25 + Math.sin(b.animT * 30) * 0.05, b.pos.z);
      b.group.rotation.y = b.yaw;
      animateBossExtras(b, dt);
      el.bossHpFill.style.width = clamp(b.hp / b.maxHp * 100, 0, 100) + '%';
      return;
    }
    if (b.dash) {
      var d = b.dash;
      d.t -= dt;
      b.pos.x += d.dir.x * d.speed * dt; b.pos.z += d.dir.z * d.speed * dt;
      clampToRegion(b.pos, b.radius || 1.7);
      if (!d.hit && hitRect(d.ox, d.oz, d.dir.x, d.dir.z, d.speed * d.dur + 1.5, 2.4)) {
        if (damagePlayer(d.dmg)) d.hit = true;
      }
      if (Math.random() < 0.6) burst(new T.Vector3(b.pos.x, 1.0, b.pos.z), b.def.kind === 'dong' ? 0x9a4dff : 0xff5a66, 2, 2, 0.18, 0.3, 0);
      if (d.t <= 0) b.dash = null;
      b.walk = 1; b.walkPhase += dt * 14;
    } else if (!player.dead) {
      var dx = player.pos.x - b.pos.x, dz = player.pos.z - b.pos.z, dist = Math.hypot(dx, dz) || 0.001;
      if (b.lockT <= 0) b.yaw = rotateTowards(b.yaw, Math.atan2(dx, dz), dt * 3.0);
      b.patternCd -= dt;
      if (dist > b.radius + 3.4 && b.patternCd > 0) {
        b.pos.x += dx / dist * b.speed * dt; b.pos.z += dz / dist * b.speed * dt;
        b.walk = 1; b.walkPhase += dt * b.speed * 1.6;
      } else b.walk = 0;
      if (b.patternCd <= 0 && b.lockT <= 0) runBossPattern(b);
    } else b.walk = 0;
    clampToRegion(b.pos, b.radius || 1.7);
    b.group.position.set(b.pos.x, b.def.kind === 'dong' ? 0.15 + Math.sin(b.animT * 2.2) * 0.12 : 0, b.pos.z);
    b.group.rotation.y = b.yaw;
    poseHumanoid(b.model, { t: b.animT, walk: b.walk, walkPhase: b.walkPhase, attack: b.attackAnim > 0 ? 1 - b.attackAnim / 0.5 : null });
    animateBossExtras(b, dt);
    el.bossHpFill.style.width = clamp(b.hp / b.maxHp * 100, 0, 100) + '%';
  }

  /* ============================= PROGRESSION ============================= */
  function gainExp(n) {
    S.exp += Math.round(n);
    var hpRatio = player.maxHp > 0 ? Math.max(0, Math.min(1, player.hp / player.maxHp)) : 1;
    var mpRatio = player.maxMp > 0 ? Math.max(0, Math.min(1, player.mp / player.maxMp)) : 1;
    var leveled = false;
    while (S.exp >= DS.expNeed(S.level)) {
      S.exp -= DS.expNeed(S.level);
      S.level++;
      leveled = true;
    }
    if (leveled) onLevelUp(hpRatio, mpRatio);
  }
  function onLevelUp(hpRatio, mpRatio) {
    var hadHp = player.hp > 0;
    refreshStats(false);
    player.hp = Math.min(player.maxHp, Math.max(hadHp ? 1 : 0, Math.round(hpRatio * player.maxHp)));
    player.mp = Math.min(player.maxMp, Math.max(0, Math.round(mpRatio * player.maxMp)));
    A.sfx('levelup');
    addFxPillar(new T.Vector3(player.pos.x, 0, player.pos.z), 0xffd84a, 1.1, 18);
    burst(new T.Vector3(player.pos.x, 1.4, player.pos.z), 0xffd84a, 18, 7, 0.22, 0.9, 6);
    flashOverlay(0.25, 0.5);
    showToast('⭐ LEVEL UP!  <b>Lv.' + S.level + '</b>  —  체력·공격력 상승!', 'gold', 2400);
    saveGame();
  }

  function onBossDefeated() {
    var b = boss;
    if (!b || !b.alive) return;
    if (respawnOpen || player.dead) {
      respawnOpen = false; el.respawnModal.classList.add('hidden');
      player.dead = false; player.deathT = 0; player.hp = player.maxHp;
      player.model.body.rotation.x = 0; player.model.body.position.y = 0;
    }
    var bd = b.def, idx = regionDef.id;
    b.alive = false; b.active = false; b.hp = 0;
    if (idx !== 3) b.deadT = 1.6;
    clearHazards();
    if (idx !== 3) {
      timeScale = 0.25; slowmoT = 1.1;
      A.sfx('bossdown'); A.sfx('explode');
      shake(1); flashOverlay(0.55, 0.9);
      var bp = new T.Vector3(b.pos.x, 2, b.pos.z);
      burst(bp, 0xffd84a, 30, 13, 0.26, 1.1, 5);
      burst(bp, 0xb455ff, 26, 11, 0.24, 1.1, 5);
      burst(bp, 0xffffff, 20, 8, 0.2, 0.9, 3);
      addRingVisual(b.pos, 0xffd84a, 12, 0.7);
    }
    for (var i = 0; i < enemies.length; i++) { if (enemies[i].kind === 'drone' && enemies[i].alive) killEnemy(enemies[i]); }
    S.beaten[idx] = true;
    var newUnlock = -1;
    if (idx < 3 && S.unlocked.indexOf(idx + 1) < 0) { S.unlocked.push(idx + 1); newUnlock = idx + 1; }
    if (idx === 3 && !S.clearedAt) S.clearedAt = Date.now();
    var gold = Math.round(bd.gold[0] + Math.random() * (bd.gold[1] - bd.gold[0]));
    var stones = Math.round(bd.stones[0] + Math.random() * (bd.stones[1] - bd.stones[0]));
    S.gold += gold; S.stones += stones;
    if (idx !== 3) gainExp(bd.exp);
    var drops = [];
    var dropCount = idx === 3 ? 3 : 2;
    for (var k = 0; k < dropCount; k++) {
      var slot = k % 2 === 0 ? 'weapon' : 'armor';
      var it;
      if (idx === 3 && k === 1) {
        /* 닥터 동 격파 보상: 신화 방어구 '분실된 패딩' 100% 확정 드롭 (다른 몬스터·보스는 절대 드롭 불가) */
        it = DS.createLostPaddings();
      } else {
        var tier = (idx === 3 && k === 2) ? 3 : bossDropTier(idx);
        it = DS.genItem(slot, idx, tier);
      }
      addItem(it); drops.push(it);
    }
    if (idx === 3) {
      /* final boss: dramatic 3.3s 3D defeat animation → def_3 narration → reward modal → Ending screen */
      saveGame();
      startDongDefeat(b, { bd: bd, exp: bd.exp, gold: gold, stones: stones, drops: drops, newUnlock: newUnlock, idx: idx });
      return;
    }
    saveGame();
    spawnPortal();
    showToast('🌀 다음 지역으로 가는 <b>포탈</b>이 보스가 있던 자리에 열렸습니다!', 'gold', 2800);
    queueNarration('def_' + idx);
    setTimeout(function () {
      if (mode !== 'play') return;
      showRewardModal(bd, bd.exp, gold, stones, drops, newUnlock, idx);
    }, 950);
  }

  /* ============================= DR. DONG DEFEAT CINEMATIC (region 4) ============================= */
  /* ~3.3s: zoom onto Dr. Dong while combat HUD hides → stagger/flash/sparks → spin & tilt → fall flat with impact burst → dissolve. */
  function startDongDefeat(b, reward) {
    if (dongDefeat) return;
    var dx = (player ? player.pos.x : 0) - b.pos.x, dz = (player ? player.pos.z : 6) - b.pos.z;
    if (Math.hypot(dx, dz) < 0.1) { dx = 0; dz = 1; }
    dongDefeat = {
      b: b, reward: reward, t: 0, dur: 3.3, ang: Math.atan2(dx, dz),
      spin: 0, flashOn: false, flashT: 0, burstT: 0, mid: false, impact: false,
      lastLook: new T.Vector3(b.pos.x, 2.5, b.pos.z)
    };
    if (player) {
      player.invuln = Math.max(player.invuln, 5);
      player.dodgeT = 0; player.dashT = 0; player.spinT = 0; player.rollAnim = 0; player.walk = 0;
      player.model.body.rotation.x = 0; player.model.body.position.y = 0;
    }
    /* clear the stage: Dr. Dong's remaining minions dissolve as his world collapses */
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.alive) { e.alive = false; e.windupT = 0; e.deadT = 0.01; e.group.visible = false; }
    }
    respawnQueue = [];
    timeScale = 0.35; slowmoT = 0.75;
    if (el.hud) el.hud.classList.add('cine');
    if (regionRT && regionRT.setCinematic) regionRT.setCinematic(true);
    el.bossBar.classList.add('hidden');
    if (el.warningBanner) el.warningBanner.classList.add('hidden');
    if (el.bossReveal) el.bossReveal.classList.add('hidden');
    if (narrState.id || narrPending.length) narrClear();
    A.sfx('bossdown'); A.sfx('boss');
    shake(0.85); flashOverlay(0.45, 0.5);
    var dsc = b.baseScale || 1;
    var bp = new T.Vector3(b.pos.x, 2.2 * dsc, b.pos.z);
    burst(bp, 0xffd84a, 22, 10, 0.24, 0.9, 4);
    burst(bp, 0xb455ff, 22, 10, 0.24, 0.9, 4);
    addRingVisual({ x: b.pos.x, z: b.pos.z }, 0xb455ff, 10, 0.6);
    b.flash = 0;
  }

  function updateDongDefeat(dt) {
    var d = dongDefeat; if (!d) return;
    var T_MID = 0.95, T_IMPACT = 2.05, T_END = 3.3;
    d.t += dt;
    var t = d.t, b = d.b, m = b.model, p = m.parts, ex = b.extra || {};
    var sc = b.baseScale || 1;
    b.animT += dt;
    /* strobe flash + sparks while staggering */
    if (t < T_IMPACT) {
      d.flashT -= dt;
      if (d.flashT <= 0) {
        if (d.flashOn) { restoreEm(b.mats); d.flashOn = false; d.flashT = 0.065; }
        else { setFlash(b.mats); d.flashOn = true; d.flashT = 0.09; }
      }
      d.burstT -= dt;
      if (d.burstT <= 0 && t < T_MID) {
        d.burstT = 0.15;
        burst(new T.Vector3(b.pos.x + (Math.random() - 0.5) * 1.3 * sc, (1.1 + Math.random() * 1.9) * sc, b.pos.z + (Math.random() - 0.5) * 1.3 * sc),
          Math.random() < 0.5 ? 0xb455ff : 0xffd84a, 6, 6, 0.18, 0.5, 5);
      }
    } else if (d.flashOn) { restoreEm(b.mats); d.flashOn = false; }
    if (!d.mid && t >= T_MID) { d.mid = true; A.sfx('death'); }
    if (!d.impact && t >= T_IMPACT) {
      d.impact = true;
      A.sfx('explode'); shake(1.05); flashOverlay(0.42, 0.55);
      var ip = new T.Vector3(b.pos.x, 0.5 * sc, b.pos.z);
      burst(ip, 0xb455ff, 26, 12, 0.26, 0.9, 5);
      burst(ip, 0xffd84a, 18, 9, 0.22, 0.8, 4);
      burst(ip, 0xffffff, 14, 7, 0.2, 0.7, 3);
      addRingVisual({ x: b.pos.x, z: b.pos.z }, 0xb455ff, 11, 0.75);
      addRingVisual({ x: b.pos.x, z: b.pos.z }, 0xffd84a, 7, 0.5);
      if (ex.shards) for (var si = 0; si < ex.shards.length; si++) ex.shards[si].visible = false;
    }

    /* pose the model: stagger wobble → spin & tilt → fall flat on the floor */
    poseHumanoid(m, { t: b.animT, walk: 0, walkPhase: 0 });
    var gx = b.pos.x, gy = b.def.kind === 'dong' ? 0.15 : 0, gz = b.pos.z;
    var rotY = b.yaw, rotZ = 0, bodyX = 0, bodyY = m.body.position.y;
    if (t < T_MID) {
      var k = t / T_MID;
      var jit = (1 - k * 0.35) * 0.2;
      gx += Math.sin(t * 47) * jit; gz += Math.cos(t * 39) * jit;
      gy += Math.sin(t * 31) * 0.05;
      rotZ = Math.sin(t * 24) * 0.15 * (1 - k * 0.3);
      rotY = b.yaw + Math.sin(t * 17) * 0.22;
      p.armL.rotation.z = 0.95 + Math.sin(t * 30) * 0.3;
      p.armR.rotation.z = -0.95 - Math.sin(t * 27) * 0.3;
      p.armL.rotation.x = -0.55 + Math.sin(t * 22) * 0.3;
      p.armR.rotation.x = -0.55 + Math.cos(t * 19) * 0.3;
      bodyX = -0.2 * k * k;
      if (ex.ring) ex.ring.material.opacity = 0.42 + Math.sin(t * 30) * 0.15;
    } else if (t < T_IMPACT) {
      var k2 = (t - T_MID) / (T_IMPACT - T_MID);
      d.spin += 15 * (1 - k2 * 0.8) * dt;
      rotY = b.yaw + d.spin;
      var e2 = k2 * k2 * (3 - 2 * k2);
      bodyX = -(Math.PI / 2) * e2;
      gy += 0.34 * Math.sin(k2 * Math.PI);
      bodyY = 0.5 * e2 + m.body.position.y * (1 - e2);
      rotZ = Math.sin(k2 * Math.PI) * 0.22;
      p.armL.rotation.z = 1.15; p.armR.rotation.z = -1.15;
      p.legL.rotation.x = 0.28; p.legR.rotation.x = -0.22;
      if (ex.ring) ex.ring.material.opacity = Math.max(0, 0.42 * (1 - k2));
    } else {
      var k3 = clamp((t - T_IMPACT) / (T_END - T_IMPACT), 0, 1);
      rotY = b.yaw + d.spin;
      var settle = clamp((t - T_IMPACT) / 0.35, 0, 1);
      bodyX = -Math.PI / 2 + 0.09 * Math.sin(settle * Math.PI) * (1 - k3);
      bodyY = 0.52;
      gy = (b.def.kind === 'dong' ? 0.15 : 0) * (1 - k3);
      p.armL.rotation.z = 1.15 + 0.08 * Math.sin(t * 3); p.armR.rotation.z = -1.15 - 0.08 * Math.sin(t * 3);
      p.legL.rotation.x = 0.25; p.legR.rotation.x = -0.18;
      if (ex.ring) ex.ring.material.opacity = 0;
    }
    b.group.position.set(gx, gy, gz);
    b.group.rotation.set(0, rotY, rotZ);
    m.body.rotation.x = bodyX;
    /* body-local lift divided by the giant base scale so the fallen boss rests on the floor (world lift stays ~0.5) */
    m.body.position.y = Math.max(0, bodyY) / sc;
    m.body.position.z = 0;

    if (t >= T_END) finishDongDefeat();
  }

  function updateDongDefeatCamera(dt) {
    var d = dongDefeat; if (!d) return;
    var b = d.b, t = d.t;
    function sm(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }
    var zoom = sm(t / 1.0);
    var pull = sm((t - 2.15) / 1.15);
    var sc = b.baseScale || 1;   /* frame the giant (2.05x) Dr. Dong at the same relative size */
    var dist = (10.2 - 4.6 * zoom + 2.6 * pull) * sc;
    var ang = d.ang + 0.6 + 0.35 * (t / d.dur);
    var h = (5.4 - 2.4 * zoom + 1.2 * pull) * sc;
    var lookY = (2.5 - 1.35 * sm((t - 0.95) / 1.15) + 0.15 * pull) * sc;
    cam.shake = Math.max(0, cam.shake - dt * 2.6);
    var sh = cam.shake * 0.5;
    camera.position.set(
      b.pos.x + Math.sin(ang) * dist + (Math.random() - 0.5) * sh,
      h + (Math.random() - 0.5) * sh,
      b.pos.z + Math.cos(ang) * dist + (Math.random() - 0.5) * sh
    );
    d.lastLook.set(b.pos.x, lookY, b.pos.z);
    camera.lookAt(d.lastLook);
  }

  function finishDongDefeat() {
    var d = dongDefeat; if (!d) return;
    dongDefeat = null;
    var b = d.b;
    if (b) {
      burst(new T.Vector3(b.pos.x, 0.7, b.pos.z), 0xd9b8ff, 22, 6, 0.22, 1.0, -1.5);
      burst(new T.Vector3(b.pos.x, 0.7, b.pos.z), 0xffd84a, 14, 5, 0.2, 0.9, -1.5);
      if (b.group.parent) b.group.parent.remove(b.group);
      W.disposeGroup(b.group);
      if (boss === b) boss = null;
    }
    /* 동현월드가 무너지며 남은 졸개들도 함께 소멸 */
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.alive) { e.alive = false; e.deadT = 0.4; e.windupT = 0; }
    }
    respawnQueue = [];
    clearHazards();
    el.bossBar.classList.add('hidden');
    if (el.hud) el.hud.classList.remove('cine');
    if (regionRT && regionRT.setCinematic) regionRT.setCinematic(false);
    if (player) {
      player.invuln = Math.max(player.invuln, 4);
      if (player.dead) { player.dead = false; player.hp = Math.max(1, player.hp); }
      player.model.body.rotation.x = 0; player.model.body.position.y = 0;
    }
    timeScale = 1; slowmoT = 0;
    camBlend = { t: 0, dur: 0.7, pos: camera.position.clone(), look: d.lastLook.clone() };
    narrThenEnding = false;
    finalReward = d.reward;
    if (d.reward && d.reward.exp) gainExp(d.reward.exp);
    saveGame();
    /* 3.3s 격파 연출 → 새벽 엔딩 시네마틱 → 최종 보상 모달 → 엔딩 화면 (보상 유실 없음) */
    startEndingCinematic();
  }

  /* ============================= OPENING / ENDING CINEMATICS ============================= */
  function playOpeningCine() {
    if (cinemaActive()) return;
    if (!DS.Cinema || !DS.Cinema.playOpening) return;
    if (mode !== 'title') return;
    A.stopBgm();
    DS.Cinema.playOpening({
      onEnd: function () {
        if (mode === 'title') A.playBgm('title');
      }
    });
  }
  function startEndingCinematic() {
    if (!DS.Cinema || !DS.Cinema.playEnding) { queueNarration('def_3'); return; }
    paused = true;
    if (el.hud) el.hud.classList.add('cine');
    A.stopBgm();
    DS.Cinema.playEnding({
      onEnd: function () {
        if (el.hud) el.hud.classList.remove('cine');
        if (mode === 'play') paused = false;
        /* 다음 프레임 narrTick이 finalReward를 소비해 보상 모달을 연다 → 확인 → 엔딩 화면 */
      }
    });
  }

  /* ============================= NEXT-REGION PORTAL ============================= */
  function spawnPortal() {
    if (portal || !worldGroup || !regionDef) return;
    var sp = regionDef.bossSpawn;
    portal = W.buildPortal(sp.x, sp.z);
    portal.t = 0;
    worldGroup.add(portal.group);
  }

  function updatePortal(dt, t) {
    if (!portal) return;
    portal.t += dt;
    portal.update(dt, t);
    if (!player || player.dead || mode !== 'play' || paused || modalOpen || endingOpen || respawnOpen) return;
    if (cut.active || dongDefeat || narrState.id || narrPending.length) return;
    if (portal.t < 0.8) return;
    if (S.region >= 3) return;
    var sp = regionDef.bossSpawn;
    if (dist2(player.pos.x, player.pos.z, sp.x, sp.z) <= PORTAL_RADIUS) warpPortal();
  }

  function warpPortal() {
    if (S.region >= 3) return;
    var next = S.region + 1;
    if (S.unlocked.indexOf(next) < 0) S.unlocked.push(next);
    saveGame();
    A.sfx('portal');
    flashOverlay(0.9, 0.55);
    loadRegion(next);
    if (player) { player.hp = player.maxHp; player.mp = player.maxMp; player.dead = false; player.invuln = 1.6; }
    showToast('🌀 <b>' + regionDef.name + '</b>으로 이동했습니다', 'gold', 1800);
  }

  function updateBossRing(dt, t) {
    if (!bossRing) return;
    var st = 'hidden';
    if (boss && boss.alive && !boss.introDone && !boss.active && !S.beaten[S.region]) {
      st = regionKills() >= BOSS_GATE_KILLS ? 'ready' : 'locked';
    }
    bossRing.setState(st);
    bossRing.update(dt, t);
  }

  function showRewardModal(bd, exp, gold, stones, drops, newUnlock, idx) {
    var rows = '';
    rows += '<div class="reward-row"><span>경험치</span><b>+' + exp + '</b></div>';
    rows += '<div class="reward-row"><span>골드</span><b>+' + gold + '</b></div>';
    rows += '<div class="reward-row"><span>강화석</span><b>+' + stones + '</b></div>';
    drops.forEach(function (it) {
      var t = DS.tierOf(it);
      var s = DS.itemStats(it);
      var st = it.slot === 'weapon' ? '공격력 +' + s.atk : '방어 +' + s.def + ' / 체력 +' + s.hp +
        (s.mp ? ' / 마력 +' + s.mp : '') + (s.atk ? ' / 공격 +' + s.atk : '') + (s.crit ? ' / 치명타 +' + Math.round(s.crit * 100) + '%' : '');
      rows += '<div class="reward-row' + (t.key === 'mythic' ? ' mythic' : '') + '"><span><b style="color:' + t.color + ';font-family:var(--f-head);font-size:14px">[' + t.name + '] ' + it.name + '</b><br><small style="color:var(--dim)">' + st + '</small></span></div>';
    });
    var extra = '';
    if (newUnlock >= 0) extra = '<div class="respawn-note" style="color:#ffe08a;background:rgba(246,196,83,.1);border-color:rgba(246,196,83,.4)">🔓 새 지역 해금: <b>' + DS.REGIONS[newUnlock].name + '</b></div>';
    if (idx === 3) extra = '<div class="respawn-note" style="color:#ffe08a;background:rgba(246,196,83,.1);border-color:rgba(246,196,83,.4)">🏆 최종 보스 격파! 동현월드가 무너진다...</div>';
    var html = '<div class="reward-box"><div class="rw-title">' + bd.name + ' 토벌 완료!</div>' +
      '<div style="font-size:12.5px;color:var(--dim)">' + (bd.title || '') + '</div>' +
      extra +
      '<div class="reward-rows">' + rows + '</div>' +
      '<button class="btn btn-gold big" data-act="rewardClose">확인</button></div>';
    openModal('보스 격파', html, function () {
      updateQuest();
      if (newUnlock >= 0) showToast('🔓 새 지역 해금! <b>' + DS.REGIONS[newUnlock].name + '</b> — 🗺️ 지도에서 이동하세요', 'gold', 3200);
      if (idx === 3) narrThenEnding = true;
    });
  }

  /* ============================= REGION ============================= */
  function cleanupRegion() {
    endNarrationCutscene(true);
    for (var i = 0; i < telegs.length; i++) { var g = telegs[i].g; if (g.parent) g.parent.remove(g); W.disposeGroup(g); }
    telegs = [];
    for (var j = 0; j < rings.length; j++) { var rm = rings[j].m; if (rm.parent) rm.parent.remove(rm); rm.material.dispose(); }
    rings = [];
    for (var k = 0; k < projectiles.length; k++) { var pr = projectiles[k]; if (pr.m.parent) pr.m.parent.remove(pr.m); pr.mat.dispose(); }
    projectiles = [];
    fx.forEach(function (f) { if (f.obj && f.obj.parent) f.obj.parent.remove(f.obj); disposeObj(f.obj); });
    fx = [];
    if (worldGroup) { scene.remove(worldGroup); W.disposeGroup(worldGroup); worldGroup = null; }
    enemies = []; boss = null; timers = []; respawnQueue = [];
    bossRing = null; bossGateInside = false; portal = null; dongDefeat = null; finalReward = null;
    timeScale = 1; slowmoT = 0;
    if (phaseWarnTimer) { clearTimeout(phaseWarnTimer); phaseWarnTimer = null; }
    if (el.hud) el.hud.classList.remove('cine');
    el.bossBar.classList.add('hidden');
    el.warningBanner.classList.add('hidden');
    camCine = null;
    camBlend = null;
  }

  function loadRegion(idx) {
    narrClear();
    cleanupRegion();
    S.region = idx;
    regionDef = DS.REGIONS[idx];
    scene.fog = new T.Fog(regionDef.fog, regionDef.fogNear, regionDef.fogFar);
    scene.background = new T.Color(regionDef.bg);
    worldGroup = new T.Group();
    scene.add(worldGroup);
    regionRT = regionDef.build(worldGroup, scene) || {};

    var sp = regionDef.spawn;
    player.pos.set(sp.x, 0, sp.z);
    player.yaw = sp.yaw != null ? sp.yaw : Math.PI;
    player.group.position.copy(player.pos);
    player.group.rotation.y = player.yaw;
    player.model.body.rotation.x = 0;
    cam.yaw = 0; cam.pitch = 0.5; cam.dist = 9.8; cam.shake = 0;
    camCine = null; camBlend = null;

    for (var i = 0; i < Math.min(6, regionDef.spawnPoints.length); i++) {
      var pt = regionDef.spawnPoints[i];
      spawnMob(regionDef.mobs[i % 2], false, new T.Vector3(pt[0], 0, pt[1]), i);
    }
    spawnMob(regionDef.elite, true, new T.Vector3(regionDef.eliteSpawn[0], 0, regionDef.eliteSpawn[1]), -1);

    if (!S.beaten[idx]) {
      spawnBoss();
      bossRing = W.buildBossRing(regionDef.bossSpawn.x, regionDef.bossSpawn.z, BOSS_TRIG_RADIUS);
      bossRing.setState(regionKills() >= BOSS_GATE_KILLS ? 'ready' : 'locked');
      worldGroup.add(bossRing.group);
    } else if (idx < 3) {
      /* already-cleared region: next-region portal is already waiting at the boss's original spawn */
      spawnPortal();
    }
    bossGateInside = false;
    if (player) { player.noDmgT = 0; player.regening = false; }

    A.playBgm(regionDef.bgm);
    updateQuest();
    showRegionBanner(regionDef);
    queueNarration('region_' + regionDef.id);
    saveGame();
  }

  function travelTo(r) {
    if (r === S.region) { closeModal(); return; }
    if (r < 0 || r > 3 || (r !== 0 && S.unlocked.indexOf(r) < 0)) { A.sfx('deny'); showToast('아직 잠긴 지역입니다!', 'bad'); return; }
    closeModal();
    A.sfx('portal');
    loadRegion(r);
    player.hp = player.maxHp; player.mp = player.maxMp; player.dead = false; player.invuln = 1.5;
    showToast('✨ <b>' + regionDef.name + '</b>으로 이동했습니다', 'gold', 1800);
  }

  function showRegionBanner(def) {
    el.regionBanner.innerHTML = '<div class="rb-sub">' + def.sub + '</div><div class="rb-name">' + def.name + '</div>';
    el.regionBanner.classList.remove('hidden');
    el.regionBanner.style.animation = 'none';
    void el.regionBanner.offsetWidth;
    el.regionBanner.style.animation = '';
    clearTimeout(regionBannerTimer);
    regionBannerTimer = setTimeout(function () { el.regionBanner.classList.add('hidden'); }, 2700);
  }

  function questText() {
    if (!S.beaten[S.region]) {
      var R = DS.REGIONS[S.region];
      var k = Math.min(regionKills(), BOSS_GATE_KILLS);
      var prog = k >= BOSS_GATE_KILLS ? '보스 각성 가능! 원 안으로 진입' : '몬스터 ' + k + ' / ' + BOSS_GATE_KILLS;
      return (S.region + 1) + '지역 ' + R.name + '의 ' + R.boss.name + ' 처치 — ' + prog;
    }
    for (var i = 0; i < 4; i++) {
      if (!S.beaten[i]) return (i + 1) + '지역 ' + DS.REGIONS[i].name + '의 ' + DS.REGIONS[i].boss.name + ' 처치';
    }
    return '동현월드 저지 완료! 자유 탐험 중';
  }
  function updateQuest() {
    if (!el.questText) return;
    if (!S.beaten[S.region]) {
      var R = DS.REGIONS[S.region], k = regionKills(), ready = k >= BOSS_GATE_KILLS;
      el.questText.innerHTML = '<span>' + (S.region + 1) + '지역 ' + R.name + ' · <b>' + R.boss.name + '</b> 처치</span>' +
        '<span class="q-prog' + (ready ? ' ready' : '') + '">' + (ready ? '보스 각성 가능! 원 안으로 진입' : '몬스터 ' + Math.min(k, BOSS_GATE_KILLS) + ' / ' + BOSS_GATE_KILLS) + '</span>';
    } else {
      el.questText.textContent = questText();
    }
  }

  /* ============================= CAMERA ============================= */
  var _camPos = new T.Vector3(), _camLook = new T.Vector3();
  function updateCamera(dt) {
    if (!player) return;
    if (dongDefeat) { updateDongDefeatCamera(dt); return; }
    if (cut.active) { updateCutsceneCamera(); return; }
    if (camCine) {
      camCine.t += dt;
      var k = Math.min(1, camCine.t / camCine.dur);
      var e = k < 0.5 ? k * 2 : (1 - (k - 0.5) * 2);
      e = e * e * (3 - 2 * e);
      cam.yaw = camCine.fromYaw + angDiff(camCine.toYaw, camCine.fromYaw) * e * 0.9;
      cam.dist = 9.8 - 4.2 * e;
      if (k >= 1) { camCine = null; cam.dist = 9.8; }
    }
    cam.shake = Math.max(0, cam.shake - dt * 2.6);
    var tx = player.pos.x, ty = 1.55, tz = player.pos.z;
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var px = tx + Math.sin(cam.yaw) * cp * cam.dist;
    var pz = tz + Math.cos(cam.yaw) * cp * cam.dist;
    var py = Math.max(0.7, ty + sp * cam.dist);
    var sh = cam.shake * 0.5;
    _camPos.set(px + (Math.random() - 0.5) * sh, py + (Math.random() - 0.5) * sh, pz + (Math.random() - 0.5) * sh);
    _camLook.set(tx, ty + 0.45, tz);
    if (camBlend) {
      /* smooth hand-back from the cutscene camera to the normal chase camera */
      camBlend.t += dt;
      var bk = clamp(camBlend.t / camBlend.dur, 0, 1);
      var be = bk * bk * (3 - 2 * bk);
      _camPos.set(
        camBlend.pos.x + (_camPos.x - camBlend.pos.x) * be,
        camBlend.pos.y + (_camPos.y - camBlend.pos.y) * be,
        camBlend.pos.z + (_camPos.z - camBlend.pos.z) * be
      );
      _camLook.set(
        camBlend.look.x + (_camLook.x - camBlend.look.x) * be,
        camBlend.look.y + (_camLook.y - camBlend.look.y) * be,
        camBlend.look.z + (_camLook.z - camBlend.look.z) * be
      );
      if (bk >= 1) camBlend = null;
    }
    /* enclosed rooms (3지역 교장실): keep the chase camera inside the visible walls so walking up to a wall never hides the player behind it */
    if (regionRT && regionRT.clampCam) regionRT.clampCam(_camPos);
    camera.position.copy(_camPos);
    camera.lookAt(_camLook);
  }

  /* ============================= HUD ============================= */
  function updateHUD() {
    var p = player; if (!p) return;
    el.hpFill.style.width = clamp(p.hp / p.maxHp * 100, 0, 100) + '%';
    el.hpText.textContent = Math.ceil(p.hp) + '/' + p.maxHp;
    var hpBar = el.hpFill.parentNode;
    if (hpBar) hpBar.classList.toggle('regen', !!(p.regening && !p.dead && p.hp < p.maxHp));
    el.mpFill.style.width = clamp(p.mp / p.maxMp * 100, 0, 100) + '%';
    el.mpText.textContent = Math.floor(p.mp) + '/' + p.maxMp;
    el.expFill.style.width = clamp(S.exp / DS.expNeed(S.level) * 100, 0, 100) + '%';
    el.hudLv.textContent = 'Lv.' + S.level;
    el.goldText.textContent = S.gold;
    el.stoneText.textContent = S.stones;
    var C = p.C;
    var btns = [el.btnSkill1, el.btnSkill2, el.btnSkill3];
    for (var i = 0; i < 3; i++) {
      var b = btns[i], sk = C.skills[i], cd = p.cds[i];
      b.classList.toggle('cooling', cd > 0);
      b.classList.toggle('nomp', p.mp < sk.cost);
      b.classList.toggle('ready', cd <= 0 && p.mp >= sk.cost);
      if (cd > 0) b.querySelector('.cd').style.setProperty('--p', (cd / sk.cd).toFixed(3));
    }
    el.btnDodge.style.opacity = p.dodgeCd > 0 ? '0.55' : '1';
  }
  function updateAutoBtn() {
    el.btnAuto.classList.toggle('on', autoAttack);
    el.btnAuto.textContent = autoAttack ? '자동' : '수동';
  }

  /* ============================= MODALS ============================= */
  function openModal(title, html, onClose, cardCls) {
    el.modalTitle.textContent = title;
    el.modalBody.innerHTML = html;
    el.modalCard.className = 'modal-card' + (cardCls ? ' ' + cardCls : '');
    el.modalBack.classList.remove('hidden');
    el.modalBody.scrollTop = 0;
    modalOpen = true; modalCloseCb = onClose || null;
    if (mode === 'play') paused = true;
    A.sfx('ui');
  }
  function closeModal() {
    if (!modalOpen) return;
    el.modalBack.classList.add('hidden');
    el.modalCard.className = 'modal-card';
    modalOpen = false;
    if (pv.mode === 'equip') pv.mode = null;
    if (mode === 'play' && !respawnOpen && !endingOpen) paused = false;
    var cb = modalCloseCb; modalCloseCb = null;
    if (cb) cb();
  }

  function onModalAct(act, btn) {
    switch (act) {
      case 'closeModal': case 'resume': case 'tutorialDone': case 'rewardClose': closeModal(); break;
      case 'save': {
        var ok = saveGame();
        if (ok) { A.sfx('save'); showToast('저장 완료! 💾', 'good'); } else showToast('저장 실패...', 'bad');
        closeModal(); break;
      }
      case 'inventory': renderInventoryModal(); break;
      case 'equipTab': equipTab = btn.dataset.tab || 'all'; renderInventoryModal(); break;
      case 'map': renderMapModal(); break;
      case 'guide': openGuide(); break;
      case 'mute': toggleMute(); renderMenuModal(); break;
      case 'reload': closeModal(); reloadFromSave(); break;
      case 'reset': confirmResetModal(); break;
      case 'confirmReset': clearSave(); closeModal(); resetToTitle(); showToast('저장 데이터를 초기화했습니다', 'good'); break;
      case 'equip': equipItem(btn.dataset.id); break;
      case 'unequip': unequipItem(btn.dataset.slot); break;
      case 'enhance': doEnhance(btn.dataset.slot); break;
      case 'discard': discardItem(btn.dataset.id); break;
      case 'travel': travelTo(parseInt(btn.dataset.region, 10)); break;
      case 'topic': selectGuideTopic(btn.dataset.key, btn); break;
      case 'newRunConfirm': closeModal(); clearSave(); goClassSelect(); break;
    }
  }

  function renderMenuModal() {
    var m = A.isMuted();
    var html = '<div class="menu-list">' +
      '<button class="menu-item" data-act="resume"><span class="mi-ico">▶️</span><div>계속하기</div></button>' +
      '<button class="menu-item" data-act="save"><span class="mi-ico">💾</span><div>저장하기<small>현재 진행 상황을 즉시 저장합니다 (자동 저장도 됩니다)</small></div></button>' +
      '<button class="menu-item" data-act="map"><span class="mi-ico">🗺️</span><div>지역 이동<small>해금된 지역으로 순간이동</small></div></button>' +
      '<button class="menu-item" data-act="guide"><span class="mi-ico">😎</span><div>승훈에게 물어보기<small>세계관 · 조작법 · 보스 정보</small></div></button>' +
      '<button class="menu-item" data-act="mute"><span class="mi-ico">' + (m ? '🔇' : '🔊') + '</span><div>사운드: ' + (m ? '꺼짐' : '켜짐') + '</div></button>' +
      '<button class="menu-item" data-act="reload"><span class="mi-ico">🔄</span><div>불러오기<small>마지막 저장 시점으로 되돌립니다</small></div></button>' +
      '<button class="menu-item" data-act="reset" style="border-color:rgba(255,100,100,.4)"><span class="mi-ico">🧹</span><div>초기화<small>모든 저장 데이터를 삭제합니다</small></div></button>' +
      '</div>';
    openModal('메뉴', html);
  }
  function confirmResetModal() {
    var html = '<p style="margin:0;font-size:14px;line-height:1.55;color:var(--dim)">정말 모든 저장 데이터(직업, 레벨, 골드, 장비, 해금 지역)를 삭제할까요?<br>이 작업은 되돌릴 수 없습니다.</p>' +
      '<div class="row2"><button class="btn btn-ghost" data-act="closeModal">취소</button><button class="btn btn-danger" data-act="confirmReset">초기화</button></div>';
    openModal('게임 초기화', html);
  }
  function confirmNewRunModal() {
    var sum = readSaveSummary();
    var html = '<p style="margin:0;font-size:14px;line-height:1.55;color:var(--dim)">저장된 모험이 있습니다 — <b>' + DS.CLASSES[sum.classId].name + ' Lv.' + sum.level + '</b><br>새 게임을 시작하면 이 저장을 덮어씁니다 (강화한 장비도 사라집니다).</p>' +
      '<div class="row2"><button class="btn btn-ghost" data-act="closeModal">취소</button><button class="btn btn-gold" data-act="newRunConfirm">새로 시작</button></div>';
    openModal('새 게임 시작', html);
  }

  var equipTab = 'all';
  function equipIcon(it) {
    if (it.slot === 'weapon') { var C = DS.CLASSES[S.classId]; return C ? C.icon : '⚔️'; }
    return '🛡️';
  }
  function equipDeltaHTML(it) {
    var cur = getEquipped(it.slot), s = DS.itemStats(it);
    if (it.slot === 'weapon') {
      var dd = s.atk - (cur ? DS.itemStats(cur).atk : 0);
      return '<span class="' + (dd >= 0 ? 'up' : 'down') + '">' + (dd >= 0 ? '▲' + dd : '▼' + (-dd)) + '</span>';
    }
    var cs = cur ? DS.itemStats(cur) : { def: 0, hp: 0 };
    var d1 = s.def - cs.def, d2 = s.hp - cs.hp;
    return '<span class="' + (d1 >= 0 ? 'up' : 'down') + '">방어' + (d1 >= 0 ? '▲' + d1 : '▼' + (-d1)) + '</span> <span class="' + (d2 >= 0 ? 'up' : 'down') + '">체력' + (d2 >= 0 ? '▲' + d2 : '▼' + (-d2)) + '</span>';
  }
  /* 1 weapon slot + 1 armor slot beside the character preview */
  function mcSlotHTML(slot) {
    var it = getEquipped(slot);
    var label = slot === 'weapon' ? '무기' : '방어구';
    if (!it) {
      return '<div class="mc-slot-card empty">' +
        '<div class="mc-slot-frame"><span class="ico" style="opacity:.45">＋</span><span class="lbl">' + label + '</span></div>' +
        '<div class="mc-slot-info"><div class="mc-slot-empty">' + label + ' 슬롯 · 비어 있음</div><div class="mc-slot-hint">아래 가방의 ' + label + '을 탭하면 바로 장착!</div></div>' +
        '</div>';
    }
    var tier = DS.tierOf(it), enh = it.enh || 0, s = DS.itemStats(it);
    var mythic = tier.key === 'mythic';
    var bonusTxt = '';
    if (mythic) {
      var bp = [];
      if (s.mp) bp.push('마력 +' + s.mp);
      if (s.atk) bp.push('공격 +' + s.atk);
      if (s.crit) bp.push('치명타 +' + Math.round(s.crit * 100) + '%');
      if (bp.length) bonusTxt = '<div class="mc-slot-bonus">✨ ' + bp.join(' · ') + '</div>';
    }
    var actions = '';
    if (enh >= DS.ENHANCE_MAX) {
      actions += '<button class="mc-btn max" type="button" disabled>✨ 최대 강화 (+' + DS.ENHANCE_MAX + ')</button>';
    } else {
      var cost = DS.enhanceCost(it), rate = DS.enhanceRate(it);
      var canDo = S.gold >= cost.gold && S.stones >= cost.stones;
      actions += '<button class="mc-btn enh' + (canDo ? '' : ' off') + '" type="button" data-act="enhance" data-slot="' + slot + '">✨ 강화 → +' + (enh + 1) + '<br><small>🪙' + cost.gold + ' · 💎' + cost.stones + ' · ' + Math.round(rate * 100) + '%</small></button>';
    }
    actions += '<button class="mc-btn unequip" type="button" data-act="unequip" data-slot="' + slot + '">해제</button>';
    return '<div class="mc-slot-card filled' + (mythic ? ' mythic' : '') + '" style="--tc:' + tier.color + '">' +
      '<div class="mc-slot-frame"><span class="ico">' + equipIcon(it) + '</span><span class="lbl">' + label + '</span></div>' +
      '<div class="mc-slot-info">' +
      '<div class="mc-slot-name">' + it.name + '<span class="mc-tier' + (mythic ? ' mythic' : '') + '">' + tier.name + '</span>' + (enh > 0 ? '<span class="enh">+' + enh + '</span>' : '') + '</div>' +
      '<div class="mc-slot-stats">' + (slot === 'weapon' ? '공격력 <b>+' + s.atk + '</b>' : '방어력 <b>+' + s.def + '</b> · 체력 <b>+' + s.hp + '</b>') + '</div>' +
      bonusTxt +
      '<div class="mc-slot-actions">' + actions + '</div>' +
      '</div></div>';
  }
  function mcTileHTML(it) {
    var tier = DS.tierOf(it), enh = it.enh || 0, s = DS.itemStats(it);
    var mythic = tier.key === 'mythic';
    var statTxt = it.slot === 'weapon' ? '공격 +' + s.atk : '방어 +' + s.def + ' · 체력 +' + s.hp + (mythic && s.mp ? ' · 마력 +' + s.mp : '');
    return '<div class="mc-tile' + (mythic ? ' mythic' : '') + '" role="button" tabindex="0" data-act="equip" data-id="' + it.id + '" style="--tc:' + tier.color + '" aria-label="' + it.name + ' 장착">' +
      '<span class="t-slot">' + (it.slot === 'weapon' ? '무기' : '방어구') + '</span>' +
      (enh > 0 ? '<span class="t-enh">+' + enh + '</span>' : '') +
      '<span class="t-ico">' + equipIcon(it) + '</span>' +
      '<span class="t-name">' + it.name + '</span>' +
      (mythic ? '<span class="t-tier">신화</span>' : '') +
      '<span class="t-stat">' + statTxt + '</span>' +
      '<span class="t-diff">' + equipDeltaHTML(it) + '</span>' +
      '<button class="t-del" type="button" data-act="discard" data-id="' + it.id + '" aria-label="' + it.name + ' 버리기">🗑</button>' +
      '</div>';
  }
  function renderInventoryModal() {
    var keepScroll = modalOpen ? el.modalBody.scrollTop : 0;
    var st = totalStats();
    var C = DS.CLASSES[S.classId] || { icon: '⚔️', name: '' };
    var list = S.inventory.filter(function (it) { return it.id !== S.equipped.weapon && it.id !== S.equipped.armor; });
    list.sort(function (x, y) {
      if (x.slot !== y.slot) return x.slot === 'weapon' ? -1 : 1;
      return ((y.tier || 0) * 100 + (y.enh || 0) * 10) - ((x.tier || 0) * 100 + (x.enh || 0) * 10);
    });
    var wCnt = 0, aCnt = 0;
    list.forEach(function (it) { if (it.slot === 'weapon') wCnt++; else aCnt++; });
    if (equipTab === 'weapon' || equipTab === 'armor') list = list.filter(function (it) { return it.slot === equipTab; });
    var emptyTxt = equipTab === 'weapon' ? '무기가 없습니다 — 몬스터를 처치하면 장비가 떨어집니다!' : (equipTab === 'armor' ? '방어구가 없습니다 — 몬스터를 처치하면 장비가 떨어집니다!' : '가방이 비었습니다 — 몬스터를 처치하면 장비가 떨어집니다!');
    var html = '<div class="mc-top">' +
      '<div class="mc-preview-card"><div class="mc-card-label">CHARACTER</div>' +
      '<div id="equipPreviewHost" class="mc-preview-host"></div>' +
      '<div class="mc-class-line">' + C.icon + ' ' + C.name + ' · Lv.' + S.level + '</div>' +
      '<div class="mc-stat-line"><span>공격 <b>' + st.atk + '</b></span><span>방어 <b>' + Math.round(st.def) + '</b></span><span>체력 <b>' + st.maxHp + '</b></span></div>' +
      '</div>' +
      '<div class="mc-slots"><div class="mc-card-label left">EQUIPPED · 1 WEAPON + 1 ARMOR</div>' +
      mcSlotHTML('weapon') + mcSlotHTML('armor') +
      '</div></div>' +
      '<div class="mc-inv-head"><span class="ttl">🎒 가방</span><span class="cnt">🪙 ' + S.gold + ' · 💎 ' + S.stones + '</span></div>' +
      '<div class="mc-tabs">' +
      '<button class="mc-tab' + (equipTab === 'all' ? ' on' : '') + '" type="button" data-act="equipTab" data-tab="all">전체 ' + (wCnt + aCnt) + '</button>' +
      '<button class="mc-tab' + (equipTab === 'weapon' ? ' on' : '') + '" type="button" data-act="equipTab" data-tab="weapon">⚔️ 무기 ' + wCnt + '</button>' +
      '<button class="mc-tab' + (equipTab === 'armor' ? ' on' : '') + '" type="button" data-act="equipTab" data-tab="armor">🛡️ 방어구 ' + aCnt + '</button>' +
      '</div>' +
      '<div class="mc-grid">' + (list.length ? list.map(mcTileHTML).join('') : '<div class="empty-note" style="grid-column:1/-1">' + emptyTxt + '</div>') + '</div>' +
      '<div style="font-size:11px;color:#8f86a8;line-height:1.4;text-align:center">아이템을 탭하면 해당 슬롯에 바로 장착 · 모서리 🗑 으로 버리기</div>';
    openModal('장비', html, null, 'mc');
    setPreviewEquipment();
    el.modalBody.scrollTop = keepScroll;
  }
  function equipItem(id) {
    var it = getItem(id); if (!it) return;
    S.equipped[it.slot] = it.id;
    refreshStats(false);
    A.sfx('ui2');
    showToast('<b style="color:' + DS.tierOf(it).color + '">' + it.name + '</b> 장착!', 'good', 1400);
    saveGame();
    renderInventoryModal();
  }
  function unequipItem(slot) {
    if (!S.equipped[slot]) return;
    S.equipped[slot] = null;
    refreshStats(false);
    saveGame();
    renderInventoryModal();
  }
  function discardItem(id) {
    if (id === S.equipped.weapon || id === S.equipped.armor) return;
    for (var i = 0; i < S.inventory.length; i++) {
      if (S.inventory[i].id === id) { S.inventory.splice(i, 1); break; }
    }
    A.sfx('ui2');
    saveGame();
    renderInventoryModal();
  }
  function doEnhance(slot) {
    var it = getEquipped(slot); if (!it) return;
    if ((it.enh || 0) >= DS.ENHANCE_MAX) { showToast('이미 최대 강화입니다!', 'bad'); return; }
    var cost = DS.enhanceCost(it);
    if (S.gold < cost.gold || S.stones < cost.stones) { A.sfx('deny'); showToast('골드 또는 강화석이 부족합니다! (🪙' + cost.gold + ' 💎' + cost.stones + ' 필요)', 'bad', 1800); return; }
    S.gold -= cost.gold; S.stones -= cost.stones;
    var rate = DS.enhanceRate(it);
    if (Math.random() < rate) {
      it.enh = (it.enh || 0) + 1;
      A.sfx('enhance');
      showToast('✨ 강화 성공! <b style="color:' + DS.tierOf(it).color + '">' + it.name + ' +' + it.enh + '</b>', 'gold', 1800);
    } else {
      A.sfx('enhfail');
      showToast('💧 강화 실패... <b>' + it.name + ' +' + (it.enh || 0) + '</b> 유지 (장비 파괴 없음)', 'bad', 1800);
    }
    refreshStats(false);
    saveGame();
    renderInventoryModal();
  }

  function renderMapModal() {
    var html = '<div class="map-list">';
    for (var i = 0; i < 4; i++) {
      var R = DS.REGIONS[i];
      var unlocked = i === 0 || S.unlocked.indexOf(i) >= 0;
      var cur = i === S.region;
      var cls = 'map-card' + (cur ? ' cur' : '') + (unlocked ? '' : ' locked');
      var sub = R.sub + (S.beaten[i] ? ' · 보스 토벌 완료 ✓' : ' · 보스: ' + R.boss.name);
      var btn = '';
      if (cur) btn = '<span class="mc-status">현재 위치</span>';
      else if (unlocked) btn = '<button class="btn small btn-gold" data-act="travel" data-region="' + i + '">이동</button>';
      else btn = '<span class="mc-status" style="color:var(--mute)">🔒 잠김</span>';
      if (!unlocked) sub = '이전 지역의 보스를 처치하면 해금';
      html += '<div class="' + cls + '"><div class="mc-ico">' + R.icon + '</div><div class="mc-info"><div class="mc-name">' + (i + 1) + '지역 · ' + R.name + '</div><div class="mc-sub">' + sub + '</div></div>' + btn + '</div>';
    }
    html += '</div><div style="font-size:12px;color:var(--dim);line-height:1.45;padding:0 2px">각 지역의 보스를 쓰러뜨리면 다음 지역이 해금됩니다. 클리어한 지역은 몬스터 파밍에 좋아요.</div>';
    openModal('지역 이동', html);
  }

  function guideText(key) {
    if (key === 'world') return '세마고등학교 한복판에 차원 균열이 열렸어!\n\n범인은 과거 세마고에서 패딩을 빼앗긴 뒤 세마 학생들을 원망하게 된 선배 — "닥터 동".\n\n그는 모든 학생을 지워버리고 자신만의 세계 "동현월드"를 만들려고 해.\n\n운동장 → 교무실 → 교장실 → 2학년 2반 순서로 보스를 쓰러뜨리고 닥터 동을 막아내자!';
    if (key === 'class') return '⚔️ 전사 — 체력 최강, 근접 대검. 방패 돌진·회오리 베기·투지의 함성.\n\n🔮 마법사 — 원거리 마력탄, 광역 마법. 운석 낙하·서리 폭발·비전 방벽.\n\n🏹 궁수 — 빠른 원거리 연사, 치명타↑. 멀티샷·관통 사격·회피 기동.\n\n기본 공격은 자동으로 나가니까 원하는 스타일로 골라!';
    if (key === 'control') return '🕹️ 왼쪽 화면 드래그 = 이동 (조이스틱)\n👊 오른쪽 버튼 = 공격 / 스킬 3개 / 회피 / 자동 토글\n📷 빈 화면 드래그 = 카메라 회전\n🎒 상단 장비 버튼 = 무기 1개 · 방어구 1개 장착·강화\n\n스킬 버튼의 검은 원이 쿨타임! MP가 부족하면 회색이 돼.\n\n회피(구르기)는 잠깐 무적이야. 보스의 빨간 장판이 터지는 순간 굴러서 통과해봐!';
    if (key === 'quest') return '📜 현재 목표\n' + questText() + '\n\n보스를 쓰러뜨리면 다음 지역이 해금돼!\n\n몬스터를 잡아 경험치·골드·강화석·장비를 모으고, 🎒 장비 버튼에서 장비를 강화해 몸을 키워둬. 쓰러져도 페널티는 없으니까 걱정 마!';
    if (key === 'boss') return '👑 4인의 보스\n\n🏟️ 축구왕 김민규 — 강력 슛 연발(구체 탄), 돌진 태클(직선 장판), 메테오 발리(원형 장판 다수).\n\n🏢 2학년 학년부장 — 자 폭풍(부채꼴 장판), 방과후 지도(원형 장판), 훑는 눈빛 레이저(연속 직선), 야근 망령 소환.\n\n👑 세마고등학교장 — 황금 기둥(원형 다수), 전교생 집합(광역 충격파 — 구르기로 통과!), 황금 드론 소환.\n\n🌌 닥터 동 — 2페이즈! 패딩 분신탄, 공허의 파동(퍼지는 링 — 구르기로 통과), 동현월드 붕괴(운석 폭격).\n\n빨간 장판이 뜨면 = 곧 때린다! 밖으로 뛰거나 회피로 무적 통과!';
    if (key === 'region') {
      var un = S.unlocked.map(function (i) { return '✅ ' + (i + 1) + '지역 ' + DS.REGIONS[i].name; }).join('\n');
      return '🗺️ 해금된 지역\n' + un + '\n\n각 지역 보스를 처음 쓰러뜨리면 다음 지역이 열려!\n\n🗺️ 버튼(또는 메뉴 → 지역 이동)으로 언제든 해금된 지역 사이를 이동할 수 있어.';
    }
    return '';
  }
  var guideCurrentKey = 'world';
  function openGuide() {
    var topics = DS.GUIDE_TOPICS.map(function (t) { return '<button class="dg-topic" data-act="topic" data-key="' + t.key + '">' + t.label + '</button>'; }).join('');
    var html = '<div class="dg-top"><div class="dg-avatar">😎</div><div><div class="dg-name">플레이보이승훈</div><div class="dg-role">세마고 공식(?) 파티 가이드</div></div></div>' +
      '<div class="dg-bubble" id="dgBubble"></div>' +
      '<div class="dg-topics">' + topics + '</div>' +
      '<button class="btn btn-gold" data-act="closeModal">알았어!</button>';
    openModal('플레이보이승훈', html);
    selectGuideTopic(guideCurrentKey, null);
  }
  function selectGuideTopic(key, btn) {
    guideCurrentKey = key;
    var bub = $('dgBubble');
    if (bub) bub.textContent = guideText(key);
    var all = el.modalBody.querySelectorAll('.dg-topic');
    for (var i = 0; i < all.length; i++) all[i].classList.toggle('on', all[i].dataset.key === key);
  }

  function openTutorial() {
    var html = '<div class="dg-top"><div class="dg-avatar">😎</div><div><div class="dg-name">플레이보이승훈</div><div class="dg-role">세마고 공식(?) 파티 가이드</div></div></div>' +
      '<div class="dg-bubble">"드디어 출격이다! 30초면 다 알려줄게, 진짜 쉽다?"</div>' +
      '<div class="tut-grid">' +
      '<div class="tut-cell"><b>🕹️ 이동</b><span>왼쪽 화면을 드래그하면 조이스틱! 카메라는 빈 화면 드래그로 회전.</span></div>' +
      '<div class="tut-cell"><b>👊 자동 공격</b><span>자동이 켜져 있으면 가까운 적을 알아서 공격해. \'자동\' 버튼으로 끌 수 있어.</span></div>' +
      '<div class="tut-cell"><b>✨ 스킬 3개</b><span>오른쪽 버튼으로 발동! 검은 원형 게이지가 쿨타임이야.</span></div>' +
      '<div class="tut-cell"><b>💨 회피</b><span>구르는 순간 잠깐 무적! 빨간 장판이 터질 때 써!</span></div>' +
      '<div class="tut-cell"><b>🎒 장비 · 강화</b><span>화면 위 🎒 장비 버튼에서 무기 1개·방어구 1개 장착·비교·강화. 몬스터가 골드와 강화석을 줘.</span></div>' +
      '<div class="tut-cell"><b>😎 승훈이</b><span>언제든 💬 버튼으로 세계관·보스 정보를 물어봐!</span></div>' +
      '</div>' +
      '<button class="btn btn-gold big" data-act="tutorialDone">모험 시작!</button>';
    openModal('튜토리얼', html, function () { narrHold = false; });
  }

  /* ============================= TITLE / CLASS / FLOW ============================= */
  function refreshTitle() {
    var sum = readSaveSummary();
    if (sum) {
      el.btnContinue.classList.remove('hidden');
      el.btnContinue.textContent = '▶ 이어하기 · Lv.' + sum.level + ' ' + DS.CLASSES[sum.classId].name + ' · ' + (sum.region + 1) + '지역';
      el.btnStart.textContent = '새 게임 시작';
    } else {
      el.btnContinue.classList.add('hidden');
      el.btnStart.textContent = '새 게임 시작';
    }
    refreshSoundButtons();
  }
  function showTitle() {
    mode = 'title';
    narrClear();
    if (el.hud) el.hud.classList.add('hidden');
    el.classScreen.classList.add('hidden');
    el.endingScreen.classList.add('hidden');
    el.titleScreen.classList.remove('hidden');
    el.respawnModal.classList.add('hidden');
    el.modalBack.classList.add('hidden');
    el.bossBar.classList.add('hidden');
    el.regionBanner.classList.add('hidden');
    el.warningBanner.classList.add('hidden');
    modalOpen = false; paused = false; endingOpen = false; respawnOpen = false; modalCloseCb = null;
    refreshTitle();
    A.playBgm('title');
  }

  function renderClassCards() {
    var ids = ['warrior', 'mage', 'archer'];
    el.classCards.innerHTML = ids.map(function (id) {
      var C = DS.CLASSES[id];
      return '<button class="class-card' + (id === selectedClass ? ' sel' : '') + '" data-class="' + id + '">' +
        '<span class="cc-icon">' + C.icon + '</span><span class="cc-name">' + C.name + '</span><span class="cc-tag">' + C.tag + '</span></button>';
    }).join('');
  }
  function renderClassDetail() {
    var C = DS.CLASSES[selectedClass];
    var bars = [
      ['체력', C.base.hp, 300], ['공격', C.base.atk, 40], ['방어', C.base.def, 15], ['사거리', C.base.range, 12], ['속도', C.base.speed, 6.8]
    ].map(function (b) {
      return '<span>' + b[0] + '</span><div class="sbar"><i style="width:' + clamp(b[1] / b[2] * 100, 6, 100) + '%"></i></div><b>' + Math.round(b[1]) + '</b>';
    }).join('');
    var skills = C.skills.map(function (s) {
      return '<div class="skill-row"><div class="sk-ico">' + s.icon + '</div><div style="flex:1;min-width:0"><b>' + s.name + '</b><small>' + s.desc + '</small></div><div class="sk-meta">MP ' + s.cost + '<br>쿨 ' + s.cd + '초</div></div>';
    }).join('');
    el.classDetail.innerHTML = '<div class="cd-top"><div id="previewHost"></div><div class="cd-info"><h3>' + C.icon + ' ' + C.name + '</h3><p>' + C.desc + '</p><div class="stat-rows">' + bars + '</div></div></div>' +
      '<div class="skill-list">' + skills + '</div>';
    setPreviewClass(selectedClass);
  }
  function goClassSelect() {
    mode = 'class';
    el.titleScreen.classList.add('hidden');
    el.classScreen.classList.remove('hidden');
    renderClassCards();
    renderClassDetail();
    A.playBgm('title');
  }
  function selectClass(id) {
    if (!DS.CLASSES[id]) return;
    selectedClass = id;
    A.sfx('ui2');
    renderClassCards();
    renderClassDetail();
  }

  function wipePlayer() {
    if (player) {
      if (player.group.parent) player.group.parent.remove(player.group);
      W.disposeGroup(player.group);
      player = null;
    }
  }

  function startNewGame(classId) {
    var muted = A.isMuted() || S.muted;
    S = freshState();
    S.classId = classId; S.muted = muted; S.startedAt = Date.now();
    if (A && A.setMuted) A.setMuted(S.muted);
    var w = { id: 'starter_w', slot: 'weapon', name: '연습용 목검', tier: 0, enh: 0, reg: 0, atk: 8 };
    var a = { id: 'starter_a', slot: 'armor', name: '세마 교복 상반신', tier: 0, enh: 0, reg: 0, def: 4, hp: 26 };
    S.inventory = [w, a];
    S.equipped = { weapon: w.id, armor: a.id };
    narrSeen = []; saveNarrSeen();
    wipePlayer();
    createPlayer();
    mode = 'play';
    el.titleScreen.classList.add('hidden');
    el.classScreen.classList.add('hidden');
    el.hud.classList.remove('hidden');
    autoAttack = true; updateAutoBtn();
    refreshStats(true);
    loadRegion(0);
    saveGame();
    if (!S.tutorialSeen) {
      narrHold = true;
      S.tutorialSeen = true;
      saveGame();
      setTimeout(function () {
        if (mode === 'play' && !modalOpen) openTutorial();
        else narrHold = false;
      }, 500);
    }
  }

  function continueGame() {
    if (!loadGame()) return;
    wipePlayer();
    createPlayer();
    mode = 'play';
    el.titleScreen.classList.add('hidden');
    el.classScreen.classList.add('hidden');
    el.hud.classList.remove('hidden');
    autoAttack = true; updateAutoBtn();
    refreshStats(true);
    loadRegion(clamp(S.region, 0, 3));
    showToast('이어서 시작합니다 — <b>Lv.' + S.level + ' ' + DS.CLASSES[S.classId].name + '</b>', 'gold', 2000);
  }

  function reloadFromSave() {
    if (!hasSave()) { showToast('저장 데이터가 없습니다', 'bad'); return; }
    if (!loadGame()) { showToast('불러오기 실패', 'bad'); return; }
    wipePlayer();
    createPlayer();
    mode = 'play';
    el.titleScreen.classList.add('hidden');
    el.classScreen.classList.add('hidden');
    el.hud.classList.remove('hidden');
    autoAttack = true; updateAutoBtn();
    refreshStats(true);
    loadRegion(clamp(S.region, 0, 3));
    showToast('🔄 마지막 저장 시점으로 불러왔습니다', 'good', 1800);
  }

  function resetToTitle() {
    wipePlayer();
    cleanupRegion();
    var muted = A.isMuted() || S.muted;
    var tut = S.tutorialSeen;
    S = freshState(); S.muted = muted; S.tutorialSeen = tut;
    if (A && A.setMuted) A.setMuted(S.muted);
    showTitle();
  }

  /* ============================= ENDING ============================= */
  function startEnding() {
    if (mode === 'ending') return;
    narrClear();
    if (boss && boss.alive) { boss.alive = false; boss.active = false; }
    if (regionRT && regionRT.applyEnding) regionRT.applyEnding();
    if (worldGroup) {
      var warm = new T.DirectionalLight(0xffd9a0, 1.3); warm.position.set(-10, 30, 20); worldGroup.add(warm);
      var warmHemi = new T.HemisphereLight(0xffe0b0, 0x5a4a3a, 0.9); worldGroup.add(warmHemi);
      var sun = W.mesh(W.G.sphere, new T.MeshBasicMaterial({ color: 0xffe9a8, fog: false }), 16, 16, 16, -40, 26, -80);
      worldGroup.add(sun);
    }
    mode = 'ending'; endingOpen = true; paused = true;
    A.playBgm('ending'); A.sfx('ending');
    flashOverlay(1.0, 1.1);
    updateQuest();
    saveGame();
    setTimeout(function () {
      if (mode !== 'ending') return;
      var lines = [
        '동현월드의 거대한 균열이 서서히 닫혀간다...',
        '차가운 보라빛 대신, 따뜻한 노을이 세마고등학교에 다시 내려온다.',
        '닥터 동은 낡은 패딩의 그림자와 함께 사라졌다.',
        '세마고 학생들의 웃음소리가 운동장에 다시 울려 퍼진다.'
      ];
      el.endingLines.innerHTML = lines.map(function (t, i) { return '<p style="animation-delay:' + (0.25 + i * 0.55) + 's">' + t + '</p>'; }).join('');
      var t0 = S.startedAt || Date.now();
      var secs = Math.max(1, Math.round(((S.clearedAt || Date.now()) - t0) / 1000));
      var mm = Math.floor(secs / 60), ss = secs % 60;
      el.endingStats.innerHTML =
        '<div class="end-stat"><span>클리어 시간</span><b>' + mm + '분 ' + ss + '초</b></div>' +
        '<div class="end-stat"><span>최종 레벨</span><b>Lv.' + S.level + ' ' + DS.CLASSES[S.classId].name + '</b></div>' +
        '<div class="end-stat"><span>처치한 몬스터</span><b>' + S.kills + '마리</b></div>' +
        '<div class="end-stat"><span>보유 골드</span><b>' + S.gold.toLocaleString() + '</b></div>';
      el.endingScreen.classList.remove('hidden');
    }, 1200);
  }
  function endingContinue() {
    el.endingScreen.classList.add('hidden');
    endingOpen = false; paused = false; mode = 'play';
    S.endingSeen = true; saveGame();
    A.playBgm(regionDef.bgm);
    var sp = regionDef.spawn;
    player.hp = player.maxHp; player.mp = player.maxMp; player.invuln = 2.5;
    player.pos.set(sp.x, 0, sp.z); player.yaw = sp.yaw != null ? sp.yaw : Math.PI;
    player.group.position.copy(player.pos);
    cam.yaw = 0; cam.pitch = 0.5; cam.dist = 9.8;
    showToast('🌈 자유 탐험 모드 — 동현월드는 봉쇄됐다! 세마고를 마음껏 누벼 보자', 'gold', 3000);
  }
  function endingNewRun() {
    el.endingScreen.classList.add('hidden');
    endingOpen = false; paused = false;
    wipePlayer(); cleanupRegion();
    clearSave();
    S = freshState();
    showTitle();
    goClassSelect();
  }

  /* ============================= EVENTS ============================= */
  function wireEvents() {
    /* unlock audio on any user gesture — stays attached so returning from background (iOS 'interrupted') re-unlocks on next touch */
    var unlockHandler = function () {
      if (A.isRunning && A.isRunning()) return;
      A.unlock();
    };
    ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'].forEach(function (evt) {
      document.addEventListener(evt, unlockHandler, { capture: true, passive: true });
    });

    el.btnStart.addEventListener('click', function () { A.sfx('ui'); if (hasSave()) confirmNewRunModal(); else goClassSelect(); });
    el.btnContinue.addEventListener('click', function () { A.sfx('ui'); continueGame(); });
    el.btnTitleGuide.addEventListener('click', function () { openGuide(); });
    el.btnTitleSound.addEventListener('click', function () { toggleMute(); A.sfx('ui'); });
    if (el.btnTitleOpening) el.btnTitleOpening.addEventListener('click', function () { A.sfx('ui'); playOpeningCine(); });

    el.classCards.addEventListener('click', function (e) {
      var b = e.target.closest('.class-card');
      if (b) selectClass(b.dataset.class);
    });
    el.btnClassBack.addEventListener('click', function () { A.sfx('ui2'); showTitle(); });
    el.btnClassConfirm.addEventListener('click', function () { A.sfx('ui'); startNewGame(selectedClass); });

    el.btnMenu.addEventListener('click', function () { if (mode === 'play' && !player.dead) renderMenuModal(); });
    el.btnEquip.addEventListener('click', function () { if (mode === 'play' && !player.dead) { renderInventoryModal(); A.sfx('ui2'); } });
    el.btnGuide.addEventListener('click', function () { if (mode === 'play' && !player.dead) openGuide(); });
    el.btnMap.addEventListener('click', function () { if (mode === 'play' && !player.dead) renderMapModal(); });

    el.modalClose.addEventListener('click', closeModal);
    el.modalBack.addEventListener('pointerdown', function (e) { if (e.target === el.modalBack) closeModal(); });
    el.modalBody.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      onModalAct(b.dataset.act, b);
    });

    el.btnNarrNext.addEventListener('click', function () { narrNext(); });
    el.btnNarrSkip.addEventListener('click', function () { narrSkip(); });
    el.btnRespawn.addEventListener('click', function () { A.sfx('ui'); doRespawn(); });
    el.btnEndingContinue.addEventListener('click', function () { A.sfx('ui'); endingContinue(); });
    el.btnEndingNew.addEventListener('click', function () { A.sfx('ui'); endingNewRun(); });

    /* action buttons */
    function bindPress(node, fn) {
      node.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
    }
    bindPress(el.btnAttack, function () { if (mode === 'play' && !paused) tryBasicAttack(); });
    bindPress(el.btnDodge, function () { doDodge(); });
    bindPress(el.btnSkill1, function () { castSkill(0); });
    bindPress(el.btnSkill2, function () { castSkill(1); });
    bindPress(el.btnSkill3, function () { castSkill(2); });
    bindPress(el.btnAuto, function () { autoAttack = !autoAttack; updateAutoBtn(); A.sfx('ui2'); showToast(autoAttack ? '자동 공격 ON — 가까운 적을 알아서 공격' : '자동 공격 OFF — 수동으로 공격하세요', null, 1200); });

    /* joystick */
    el.joyZone.addEventListener('pointerdown', function (e) {
      if (mode !== 'play' || paused || !player || player.dead) return;
      if (joystick.id !== null) return;
      joystick.id = e.pointerId;
      joystick.sx = e.clientX; joystick.sy = e.clientY;
      joystick.x = 0; joystick.y = 0;
      try { el.joyZone.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    el.joyZone.addEventListener('pointermove', function (e) {
      if (e.pointerId !== joystick.id) return;
      var dx = e.clientX - joystick.sx, dy = e.clientY - joystick.sy;
      var len = Math.hypot(dx, dy);
      var max = 46;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; len = max; }
      joystick.x = dx / max; joystick.y = dy / max;
      el.joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    });
    function endJoy(e) {
      if (e.pointerId !== joystick.id) return;
      joystick.id = null; joystick.x = 0; joystick.y = 0;
      el.joyKnob.style.transform = 'translate(0px,0px)';
    }
    el.joyZone.addEventListener('pointerup', endJoy);
    el.joyZone.addEventListener('pointercancel', endJoy);

    /* camera drag on canvas */
    el.gl.addEventListener('pointerdown', function (e) {
      if (mode !== 'play' || paused || !player) return;
      if (drag.id !== null) return;
      drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY;
      try { el.gl.setPointerCapture(e.pointerId); } catch (err) {}
    });
    el.gl.addEventListener('pointermove', function (e) {
      if (e.pointerId !== drag.id) return;
      if (camCine || cut.active) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      cam.yaw -= dx * 0.0062;
      cam.pitch = clamp(cam.pitch + dy * 0.0045, 0.16, 1.12);
    });
    function endDrag(e) {
      if (e.pointerId !== drag.id) return;
      drag.id = null;
    }
    el.gl.addEventListener('pointerup', endDrag);
    el.gl.addEventListener('pointercancel', endDrag);

    /* keyboard (desktop) */
    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      keys[k] = true;
      if (mode === 'play' && !modalOpen) {
        if (k === ' ' || k === 'j') { e.preventDefault(); if (!paused) tryBasicAttack(); }
        if (k === '1') castSkill(0);
        if (k === '2') castSkill(1);
        if (k === '3') castSkill(2);
        if (k === 'shift') { e.preventDefault(); doDodge(); }
        if (k === 'm') { if (autoAttack !== false) { autoAttack = !autoAttack; updateAutoBtn(); } }
      }
      if (k === 'escape') {
        if (modalOpen) closeModal();
        else if (mode === 'play' && !player.dead) renderMenuModal();
      }
    });
    window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', function () { keys = {}; joystick.id = null; joystick.x = 0; joystick.y = 0; el.joyKnob.style.transform = 'translate(0px,0px)'; drag.id = null; });
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', function () { if (document.hidden && mode === 'play' && S.classId) saveGame(); });
    window.addEventListener('pagehide', function () { if (mode === 'play' && S.classId) saveGame(); });
  }

  function onResize() {
    if (!renderer) return;
    var w = window.innerWidth, h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (titleCam) { titleCam.aspect = w / h; titleCam.updateProjectionMatrix(); }
  }

  /* ============================= MAIN LOOP ============================= */
  var lastTs = 0;
  function loop() {
    requestAnimationFrame(loop);
    var raw = Math.min(clock.getDelta(), 0.05);
    if (mode === 'title' || mode === 'class') {
      updateTitle(raw);
      if (mode === 'class') renderPreview(raw);
      renderer.render(titleScene, titleCam);
      return;
    }
    if (mode === 'ending') {
      if (regionRT && regionRT.update) regionRT.update(raw, gameTime += raw);
      if (player && player.group) { /* idle */ }
      updateParticles(raw);
      updateFx(raw);
      updateCamera(raw);
      renderer.render(scene, camera);
      return;
    }
    if (!player) { renderer.render(scene, camera); return; }
    var dt = raw * timeScale;
    if (slowmoT > 0) { slowmoT -= raw; if (slowmoT <= 0) timeScale = 1; }
    if (!paused) {
      if (dongDefeat) {
        /* Dr. Dong defeat cinematic: world freezes, camera zooms onto him while he staggers and falls */
        gameTime += raw;
        S.playTime += raw;
        updateParticles(raw);
        updateFx(raw);
        updateDongDefeat(raw);
        if (regionRT && regionRT.update) regionRT.update(raw, gameTime);
      } else if (cut.active) {
        /* narration cutscene: the world holds its pose while the cinematic camera stages 승훈 → boss */
        updateCutscene(raw);
      } else {
        gameTime += dt;
        S.playTime += raw;
        updateTimers(dt);
        updateTele(dt);
        updateRings(dt);
        updateProjectiles(dt);
        updateParticles(dt);
        updateFx(dt);
        updatePlayer(dt);
        updateEnemies(dt);
        updateBoss(dt);
        updateBossRing(dt, gameTime);
        if (regionRT && regionRT.update) regionRT.update(dt, gameTime);
        updateRespawns(dt);
        updatePortal(dt, gameTime);
      }
      if (!dongDefeat && player.dead && !respawnOpen && !modalOpen && player.deathT > 0.9) showRespawnModal();
    }
    narrTick();
    updateCamera(raw);
    camera.updateMatrixWorld();
    updateDamageNumbers(raw);
    updateHUD();
    if (pv.mode === 'equip' && modalOpen) renderPreview(raw);
    renderer.render(scene, camera);
  }

  /* ============================= DEBUG HOOK (for automated tests; no UI) ============================= */
  DS._dbg = {
    state: function () { return S; },
    player: function () { return player; },
    boss: function () { return boss; },
    enemies: function () { return enemies; },
    region: function () { return regionDef; },
    mode: function () { return mode; },
    paused: function () { return paused; },
    telegs: function () { return telegs.length; },
    loadRegion: function (i) { loadRegion(i); },
    hurtBoss: function (n) { if (boss) dealDamageToEnemy(boss, n == null ? 99999 : n, false); },
    hurtPlayer: function (n) { damagePlayer(n); },
    spawnAt: function (x, z) { if (player) { player.pos.set(x, 0, z); player.group.position.copy(player.pos); } },
    give: function (gold, stones) { S.gold += gold || 0; S.stones += stones || 0; },
    addItem: function (slot, reg, tier) { var it = DS.genItem(slot, reg, tier); addItem(it); saveGame(); return it; },
    castSkill: castSkill, dodge: doDodge, attack: tryBasicAttack,
    setCam: function (yaw, pitch, d) { if (yaw != null) cam.yaw = yaw; if (pitch != null) cam.pitch = pitch; if (d != null) cam.dist = d; },
    setAuto: function (v) { autoAttack = !!v; updateAutoBtn(); },
    openModal: function () { return modalOpen; },
    cut: function () {
      return {
        active: cut.active, id: cut.id, enc: cut.enc, cineProps: cut.cineProps, phase: cut.phase, hasBoss: cut.hasBoss, sh: !!cut.sh,
        banner: !!(el.bossReveal && !el.bossReveal.classList.contains('hidden') && !el.bossReveal.classList.contains('out')),
        bannerName: el.bossRevealName ? el.bossRevealName.textContent : '',
        bannerTitle: el.bossRevealTitle ? el.bossRevealTitle.textContent : '',
        blend: !!camBlend
      };
    },
    equipTab: function () { return equipTab; },
    preview: function () { return { mode: pv.mode, model: !!pv.model, renderer: !!pv.renderer }; },
    world: function () { return worldGroup; },
    cam3: function () { return camera; },
    narr: function () { return { active: narrState.id, pending: narrPending.slice(), seen: narrSeen.slice(), hold: narrHold, thenEnding: narrThenEnding, typing: narrState.typing, idx: narrState.idx, speaker: narrState.id ? narrSpeakerInfo(narrState.idx).label : '' }; },
    narrSpeaker: function () { return el.narrSpeaker ? { label: el.narrSpeakerText ? el.narrSpeakerText.textContent : '', cls: el.narrSpeaker.className } : null; },
    narrText: function () { return el.narrText ? el.narrText.textContent : ''; },
    narrNext: narrNext, narrSkip: narrSkip, queueNarration: queueNarration,
    clearNarr: function () { narrSeen = []; saveNarrSeen(); narrClear(); },
    regionKills: function () { return S.regionKills.slice(); },
    setKills: function (n, reg) { var i = reg != null ? reg : S.region; S.regionKills[i] = Math.max(0, n | 0); updateQuest(); },
    killMob: function (i) { var e = enemies[i || 0]; if (e && e.alive) dealDamageToEnemy(e, 999999, false); },
    ringState: function () { return bossRing ? bossRing.state() : 'none'; },
    portalInfo: function () { return portal ? { x: regionDef.bossSpawn.x, z: regionDef.bossSpawn.z, t: portal.t || 0 } : null; },
    defeatInfo: function () { return dongDefeat ? { t: dongDefeat.t, dur: dongDefeat.dur, impact: dongDefeat.impact, mid: dongDefeat.mid } : null; },
    finalRewardPending: function () { return !!finalReward; },
    hudCine: function () { return !!(el.hud && el.hud.classList.contains('cine')); },
    questHTML: function () { return el.questText ? el.questText.innerHTML : ''; },
    bossIntroDone: function () { return !!(boss && boss.introDone); },
    bossActive: function () { return !!(boss && boss.active); },
    hurtPlayerNoReset: function (n) { if (player) { player.hp = Math.max(0, player.hp - n); } },
    cinema: function () { return DS.Cinema ? DS.Cinema.state() : null; },
    playOpeningCine: playOpeningCine,
    cinemaActive: function () { return cinemaActive(); }
  };

  /* ============================= BOOT ============================= */
  function init() {
    cacheEls();
    try {
      initThree();
    } catch (err) {
      var msg = document.createElement('div');
      msg.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;background:#0b0816;color:#f8f4ec;font-size:15px;line-height:1.5';
      msg.textContent = '이 기기에서는 3D 그래픽(WebGL)을 열 수 없습니다. Pickle 앱을 최신 버전으로 업데이트해 주세요.';
      document.body.appendChild(msg);
      return;
    }
    wireEvents();
    loadNarrSeen();
    try {
      var me0 = JSON.parse(localStorage.getItem('ds_meta') || 'null');
      if (me0 && me0.muted && A && A.setMuted) A.setMuted(true);
    } catch (e) {}
    updateAutoBtn();
    refreshTitle();
    showTitle();
    requestAnimationFrame(loop);
    /* 첫 실행에 한 번, 오프닝 시네마틱을 타이틀 위에서 자동 재생 (ds_opening_seen) */
    if (DS.Cinema && DS.Cinema.openingSeen && !DS.Cinema.openingSeen()) {
      DS.Cinema.markOpeningSeen();
      setTimeout(function () { if (mode === 'title' && !modalOpen) playOpeningCine(); }, 320);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
