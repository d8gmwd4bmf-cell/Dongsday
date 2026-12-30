/* 동스데이: 오픈월드 RPG — procedural Web Audio BGM + SFX (no external files) */
window.DS = window.DS || {};
DS.Audio = (function () {
  var ctx = null, master = null, musicBus = null, sfxBus = null;
  var muted = false;
  var curId = null, curTrack = null, schedTimer = null, stepIdx = 0, barIdx = -1, nextStepTime = 0;
  var noiseBuf = null;
  var unlocked = false;

  var TRACKS = {
    title:   { bpm: 82,  style: 'hymn',     chords: [[57, 'm'], [53, 'M'], [48, 'M'], [55, 'M']] },
    field:   { bpm: 112, style: 'adventure', chords: [[62, 'M'], [59, 'm'], [55, 'M'], [57, 'M']] },
    office:  { bpm: 98,  style: 'tension',  chords: [[48, 'm'], [56, 'M'], [53, 'm'], [55, 'M']] },
    royal:   { bpm: 104, style: 'regal',    chords: [[55, 'm'], [51, 'M'], [46, 'M'], [53, 'M']] },
    cosmic:  { bpm: 96,  style: 'cosmic',   chords: [[52, 'm'], [48, 'M'], [45, 'm'], [47, 'M']] },
    boss1:   { bpm: 142, style: 'battle',   chords: [[52, 'm'], [48, 'M'], [50, 'M'], [47, 'M']] },
    boss2:   { bpm: 148, style: 'dark',     chords: [[54, 'm'], [50, 'M'], [52, 'M'], [49, 'M']] },
    boss3:   { bpm: 144, style: 'dark',     chords: [[50, 'm'], [46, 'M'], [48, 'M'], [45, 'M']] },
    boss4:   { bpm: 156, style: 'final',    chords: [[49, 'm'], [45, 'M'], [47, 'M'], [44, 'M']] },
    boss4b:  { bpm: 176, style: 'final',    chords: [[49, 'm'], [45, 'M'], [47, 'M'], [44, 'M']] },
    ending:  { bpm: 90,  style: 'ending',   chords: [[48, 'M'], [55, 'M'], [57, 'm'], [53, 'M']] }
  };

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { return null; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.34; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.6; sfxBus.connect(master);
    var len = Math.floor(ctx.sampleRate * 1.0);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  /* iOS WebKit uses 'interrupted' as well as 'suspended' when audio is locked / backgrounded */
  function resumeIfNeeded(c) {
    if (!c) return;
    if (c.state !== 'running' && c.state !== 'closed') {
      try {
        var p = c.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } catch (e) {}
    }
  }

  /* 1-sample silent buffer: strict iOS WebViews only mark audio unlocked after a real buffer source starts */
  function playSilent(c) {
    if (!c) return;
    try {
      var sb = c.createBuffer(1, 1, c.sampleRate || 44100);
      var ss = c.createBufferSource();
      ss.buffer = sb;
      ss.connect(c.destination);
      ss.start(0);
    } catch (e) {}
  }

  function startScheduler(c) {
    if (!c || !curTrack) return;
    if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
    stepIdx = 0; barIdx = -1; nextStepTime = c.currentTime + 0.08;
    schedTimer = setInterval(tick, 40);
  }

  function tone(dest, type, freq, t, dur, vol, o) {
    o = o || {};
    var osc = ctx.createOscillator(); osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    if (o.detune) osc.detune.setValueAtTime(o.detune, t);
    var g = ctx.createGain();
    var atk = o.atk != null ? o.atk : 0.006;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0003), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var node = osc;
    if (o.lp) {
      var f = ctx.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(o.lp, t);
      if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur);
      osc.connect(f); node = f;
    }
    node.connect(g); g.connect(dest);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function noise(dest, t, dur, vol, ftype, freq, q) {
    if (!noiseBuf) return;
    var src = ctx.createBufferSource(); src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = ftype || 'bandpass';
    f.frequency.setValueAtTime(freq || 1200, t); if (q) f.Q.value = q;
    var g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(vol, 0.0003), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t); src.stop(t + dur + 0.03);
  }

  function kick(dest, t, vol) { tone(dest, 'sine', 150, t, 0.2, vol, { to: 42, atk: 0.002 }); }
  function snare(dest, t, vol) { noise(dest, t, 0.14, vol, 'bandpass', 1900, 0.8); tone(dest, 'triangle', 190, t, 0.1, vol * 0.5, { to: 120 }); }
  function hat(dest, t, vol) { noise(dest, t, 0.045, vol, 'highpass', 6500); }

  /* ---- style schedulers (one 16th-note step) ---- */
  function step(style, t, sd, root, triad, st) {
    var b = midi(root), tr = triad;
    var r12 = b / 2;                    // bass octave down
    var lead = [tr[0] * 2, tr[1] * 2, tr[2] * 2, tr[3] * 2];
    var i = st.i, beat = (i % 4 === 0);
    switch (style) {
      case 'hymn': {
        if (i === 0) {
          tone(musicBus, 'sawtooth', b, t, sd * 15.2, 0.05, { atk: 0.15, lp: 900 });
          tone(musicBus, 'sawtooth', b * 1.5, t, sd * 15.2, 0.04, { atk: 0.18, lp: 800 });
          tone(musicBus, 'triangle', b * 2, t, sd * 15.2, 0.05, { atk: 0.1 });
        }
        if (i % 4 === 0 || i === 6 || i === 11) {
          var m = lead[(st.step * 3) % 4];
          tone(musicBus, 'sine', m * 2, t, sd * 5, 0.07, { atk: 0.01 });
          tone(musicBus, 'sine', m * 3.01, t, sd * 3, 0.025, { atk: 0.01 });
        }
        if (i % 8 === 0) kick(musicBus, t, 0.22);
        if (i === 4 || i === 12) hat(musicBus, t, 0.05);
        break;
      }
      case 'adventure': {
        if (i % 2 === 0) tone(musicBus, 'triangle', r12, t, sd * 1.9, 0.2, { atk: 0.004 });
        if (i % 4 === 0) kick(musicBus, t, 0.34);
        if (i === 4 || i === 12) snare(musicBus, t, 0.22);
        if (i % 2 === 1) hat(musicBus, t, 0.06);
        var arpA = [0, 2, 1, 3, 2, 1, 3, 0];
        if (i % 2 === 0) tone(musicBus, 'square', lead[arpA[(i / 2) % 8]] * 2, t, sd * 1.6, 0.06, { lp: 2400, atk: 0.004 });
        if (i === 0) tone(musicBus, 'sawtooth', b * 2, t, sd * 15, 0.035, { atk: 0.2, lp: 1000 });
        break;
      }
      case 'tension': {
        if (i % 4 === 0) { tone(musicBus, 'sawtooth', r12, t, sd * 2.4, 0.2, { lp: 420, atk: 0.004 }); kick(musicBus, t, 0.26); }
        if (i === 3 || i === 6 || i === 10 || i === 13) tone(musicBus, 'sawtooth', b * 2, t, sd * 1.2, 0.075, { lp: 1500, atk: 0.003 });
        hat(musicBus, t, i % 2 === 0 ? 0.035 : 0.06);
        if (i % 8 === 4) snare(musicBus, t, 0.14);
        if (i === 0) { tone(musicBus, 'sawtooth', b, t, sd * 15.2, 0.04, { atk: 0.4, lp: 650 }); tone(musicBus, 'sine', b / 2, t, sd * 15.2, 0.12, { atk: 0.2 }); }
        break;
      }
      case 'regal': {
        if (i === 0) {
          tone(musicBus, 'square', b, t, sd * 15, 0.055, { atk: 0.03, lp: 1300 });
          tone(musicBus, 'square', b * 1.5, t, sd * 15, 0.04, { atk: 0.03, lp: 1200 });
          tone(musicBus, 'triangle', b / 2, t, sd * 15, 0.14, { atk: 0.05 });
        }
        if (i === 0 || i === 6 || i === 8 || i === 14) kick(musicBus, t, 0.3);
        if (i % 4 === 0) tone(musicBus, 'sawtooth', b, t, sd * 2.5, 0.08, { lp: 1200, atk: 0.01 });
        if (i % 2 === 0) { var n = lead[(i / 2 + st.step) % 4] * 2; tone(musicBus, 'sine', n, t, sd * 2, 0.055, { atk: 0.004 }); }
        if (i === 4 || i === 12) hat(musicBus, t, 0.05);
        break;
      }
      case 'cosmic': {
        if (i === 0) {
          tone(musicBus, 'sawtooth', b, t, sd * 15.4, 0.045, { atk: 0.3, lp: 700, detune: -7 });
          tone(musicBus, 'sawtooth', b * 1.5, t, sd * 15.4, 0.035, { atk: 0.35, lp: 650, detune: 9 });
          tone(musicBus, 'sine', b / 2, t, sd * 15.4, 0.13, { atk: 0.1 });
          kick(musicBus, t, 0.24);
        }
        if (i % 4 === 0 && i !== 0) kick(musicBus, t, 0.14);
        if (i % 2 === 4 % 2) { var cn = [tr[0], tr[1], tr[2], tr[3]][(i + st.step) % 4] * 4; tone(musicBus, 'triangle', cn, t, sd * 1.4, 0.035, { atk: 0.003 }); }
        if (i % 8 === 6) noise(musicBus, t, sd * 3, 0.04, 'bandpass', 3200, 2);
        break;
      }
      case 'battle': {
        if (i % 4 === 0 || i === 6 || i === 14) kick(musicBus, t, 0.4);
        if (i === 4 || i === 12) snare(musicBus, t, 0.28);
        if (i % 2 === 1) hat(musicBus, t, 0.075);
        if (i % 2 === 0) tone(musicBus, 'sawtooth', r12, t, sd * 1.7, 0.17, { lp: 520, atk: 0.004 });
        var mel = [0, 3, 2, 1, 3, 2, 1, 2];
        if (i % 2 === 0) tone(musicBus, 'sawtooth', lead[mel[(i / 2) % 8]] * 2, t, sd * 1.5, 0.055, { lp: 2200, atk: 0.004 });
        if (i === 0) tone(musicBus, 'sawtooth', b * 2, t, sd * 15, 0.04, { atk: 0.1, lp: 900 });
        break;
      }
      case 'dark': {
        if (i % 4 === 0 || i === 10) kick(musicBus, t, 0.4);
        if (i === 4 || i === 12) snare(musicBus, t, 0.3);
        if (i % 2 === 1) hat(musicBus, t, 0.08);
        if (i % 2 === 0) tone(musicBus, 'sawtooth', r12, t, sd * 1.6, 0.18, { lp: 460, atk: 0.004 });
        var mel2 = [0, 2, 3, 2, 1, 3, 2, 0];
        if (i % 4 === 0 || i === 2 || i === 7 || i === 11) tone(musicBus, 'square', lead[mel2[(st.step) % 8]] * 2, t, sd * 2.4, 0.05, { lp: 1900, atk: 0.006 });
        if (i === 0) tone(musicBus, 'sine', b * 4, t, sd * 4, 0.05, { atk: 0.01 });
        break;
      }
      case 'final': {
        if (i % 4 === 0 || i === 3 || i === 6 || i === 11 || i === 14) kick(musicBus, t, 0.4);
        if (i === 4 || i === 12) snare(musicBus, t, 0.3);
        hat(musicBus, t, i % 2 === 0 ? 0.05 : 0.085);
        if (i % 2 === 0) tone(musicBus, 'sawtooth', r12, t, sd * 1.6, 0.18, { lp: 540, atk: 0.004 });
        var mel3 = [0, 2, 3, 1, 2, 3, 1, 0];
        if (i % 2 === 0) tone(musicBus, 'sawtooth', lead[mel3[(i / 2 + st.step) % 8]] * 2, t, sd * 1.3, 0.05, { lp: 2600, atk: 0.003 });
        if (i % 4 === 0) tone(musicBus, 'square', lead[(st.step) % 4] * 4, t, sd * 1.2, 0.032, { lp: 3200, atk: 0.003 });
        if (i === 0) { tone(musicBus, 'sawtooth', b * 2, t, sd * 15, 0.045, { atk: 0.1, lp: 1000 }); tone(musicBus, 'sawtooth', b * 1.5, t, sd * 15, 0.035, { atk: 0.1, lp: 1000 }); }
        break;
      }
      case 'ending': {
        if (i === 0) {
          tone(musicBus, 'triangle', b, t, sd * 15.2, 0.1, { atk: 0.08 });
          tone(musicBus, 'sine', b * 2, t, sd * 15.2, 0.05, { atk: 0.1 });
          tone(musicBus, 'sine', b * 3, t, sd * 15.2, 0.03, { atk: 0.1 });
        }
        if (i % 4 === 0) { tone(musicBus, 'triangle', r12, t, sd * 3, 0.13, { atk: 0.01 }); kick(musicBus, t, 0.22); }
        if (i % 4 === 2 || i % 8 === 5) { var en = [tr[0], tr[1], tr[2], tr[3]][(st.step + i) % 4] * 2; tone(musicBus, 'sine', en, t, sd * 3, 0.06, { atk: 0.006 }); }
        if (i === 4 || i === 12) hat(musicBus, t, 0.04);
        break;
      }
    }
  }

  function tick() {
    if (!ctx || !curTrack) return;
    if (ctx.state !== 'running') { resumeIfNeeded(ctx); nextStepTime = ctx.currentTime + 0.05; return; }
    if (muted) { nextStepTime = ctx.currentTime + 0.05; return; }
    if (nextStepTime < ctx.currentTime - 0.5) nextStepTime = ctx.currentTime + 0.05;
    var stepDur = 60 / curTrack.bpm / 4;
    var guard = 0;
    while (nextStepTime < ctx.currentTime + 0.16 && guard < 24) {
      guard++;
      if (stepIdx === 0) { barIdx++; }
      var ch = curTrack.chords[((barIdx % curTrack.chords.length) + curTrack.chords.length) % curTrack.chords.length];
      var root = ch[0], third = root + (ch[1] === 'm' ? 3 : 4);
      var triad = [root, third, root + 7, root + 12];
      try {
        step(curTrack.style, nextStepTime, stepDur, root, triad, { i: stepIdx, step: barIdx * 16 + stepIdx });
      } catch (e) { /* keep music alive */ }
      stepIdx = (stepIdx + 1) % 16;
      nextStepTime += stepDur;
    }
  }

  function playBgm(id) {
    if (id === curId && schedTimer) {
      if (ctx) resumeIfNeeded(ctx);
      return;
    }
    curId = id;
    curTrack = TRACKS[id] || null;
    if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
    if (!curTrack) { curTrack = null; return; }
    if (!ensure()) return;
    resumeIfNeeded(ctx);
    startScheduler(ctx);
  }

  function stopBgm() {
    curId = null; curTrack = null;
    if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
  }

  function sfx(name) {
    if (muted) return;
    if (!ensure()) return;
    resumeIfNeeded(ctx);
    if (ctx.state !== 'running') return;
    var t = ctx.currentTime + 0.006;
    var d = sfxBus;
    function nt(i) { return t + i; }
    try {
      switch (name) {
        case 'ui': tone(d, 'triangle', 660, t, 0.07, 0.16, { to: 900 }); break;
        case 'ui2': tone(d, 'triangle', 440, t, 0.06, 0.14, { to: 560 }); break;
        case 'swing': noise(d, t, 0.13, 0.26, 'bandpass', 1300, 1.2); break;
        case 'hit': tone(d, 'square', 230, t, 0.09, 0.18, { to: 90 }); noise(d, t, 0.07, 0.18, 'highpass', 1900); break;
        case 'crit': tone(d, 'square', 540, t, 0.12, 0.22, { to: 130 }); noise(d, t, 0.1, 0.24, 'bandpass', 2700, 1); break;
        case 'magic': tone(d, 'sine', 420, t, 0.22, 0.2, { to: 1150 }); break;
        case 'frost': tone(d, 'triangle', 1400, t, 0.3, 0.15, { to: 500 }); noise(d, t, 0.25, 0.14, 'highpass', 4200); break;
        case 'arrow': noise(d, t, 0.09, 0.22, 'highpass', 3200); tone(d, 'triangle', 900, t, 0.06, 0.07, { to: 420 }); break;
        case 'skill': tone(d, 'sawtooth', 180, t, 0.28, 0.17, { to: 760, lp: 1500 }); break;
        case 'charge': noise(d, t, 0.28, 0.28, 'bandpass', 600, 1.5); tone(d, 'sawtooth', 120, t, 0.25, 0.16, { to: 300 }); break;
        case 'heal': [523, 659, 784].forEach(function (f, i) { tone(d, 'sine', f, nt(i * 0.07), 0.3, 0.18); }); break;
        case 'shield': tone(d, 'sine', 330, t, 0.4, 0.18, { to: 660 }); tone(d, 'triangle', 660, nt(0.1), 0.35, 0.1); break;
        case 'dodge': noise(d, t, 0.16, 0.22, 'bandpass', 720, 2); break;
        case 'levelup': [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(d, 'triangle', f, nt(i * 0.085), 0.4, 0.24); }); tone(d, 'sine', 1047, nt(0.42), 0.7, 0.16); break;
        case 'loot': tone(d, 'sine', 988, t, 0.15, 0.18); tone(d, 'sine', 1319, nt(0.08), 0.24, 0.18); break;
        case 'boss': tone(d, 'sawtooth', 110, t, 0.95, 0.32, { to: 40, lp: 620 }); noise(d, t, 0.75, 0.22, 'lowpass', 320); break;
        case 'explode': noise(d, t, 0.4, 0.36, 'lowpass', 520); tone(d, 'sine', 95, t, 0.35, 0.3, { to: 35 }); break;
        case 'death': [392, 330, 262, 196].forEach(function (f, i) { tone(d, 'triangle', f, nt(i * 0.14), 0.42, 0.2, { to: f * 0.8 }); }); break;
        case 'fail': tone(d, 'square', 200, t, 0.18, 0.16, { to: 110 }); break;
        case 'portal': tone(d, 'sine', 300, t, 0.5, 0.2, { to: 1400 }); noise(d, t, 0.45, 0.12, 'bandpass', 2200, 2); break;
        case 'hurt': tone(d, 'square', 165, t, 0.12, 0.22, { to: 70 }); break;
        case 'save': tone(d, 'sine', 784, t, 0.12, 0.14); tone(d, 'sine', 1175, nt(0.07), 0.2, 0.14); break;
        case 'bossdown': [262, 330, 392, 523, 659, 784].forEach(function (f, i) { tone(d, 'triangle', f, nt(i * 0.1), 0.55, 0.24); }); noise(d, nt(0.1), 0.7, 0.2, 'lowpass', 700); break;
        case 'ending': [262, 330, 392, 523, 659, 784, 1047].forEach(function (f, i) { tone(d, 'triangle', f, nt(i * 0.13), 0.9, 0.2); }); break;
        case 'enhance': tone(d, 'sine', 660, t, 0.2, 0.16, { to: 1320 }); noise(d, nt(0.05), 0.3, 0.1, 'highpass', 5000); break;
        case 'enhfail': tone(d, 'sawtooth', 220, t, 0.3, 0.16, { to: 90, lp: 800 }); break;
        case 'deny': tone(d, 'square', 150, t, 0.08, 0.12); break;
        /* ---------- cinema cues (오프닝·엔딩 시네마틱) ---------- */
        case 'cine_step': tone(d, 'sine', 92, t, 0.09, 0.26, { to: 46, atk: 0.002 }); noise(d, t, 0.07, 0.12, 'lowpass', 340); break;
        case 'cine_snatch': noise(d, t, 0.2, 0.32, 'bandpass', 900, 0.9); tone(d, 'sawtooth', 320, t, 0.16, 0.12, { to: 1500, lp: 2400 }); break;
        case 'cine_whip': noise(d, t, 0.24, 0.3, 'bandpass', 2400, 1.6); tone(d, 'triangle', 900, t, 0.16, 0.1, { to: 220 }); break;
        case 'cine_boom': tone(d, 'sine', 70, t, 1.5, 0.55, { to: 28, atk: 0.01 }); tone(d, 'sawtooth', 55, t, 1.1, 0.16, { to: 30, lp: 240, atk: 0.01 }); noise(d, t, 1.0, 0.24, 'lowpass', 160); break;
        case 'cine_wind': for (var wi = 0; wi < 6; wi++) noise(d, nt(wi * 0.42), 0.75, 0.11, 'bandpass', 260 + wi * 60, 0.7); break;
        case 'cine_thunder': noise(d, t, 0.18, 0.42, 'highpass', 1100); noise(d, nt(0.02), 1.4, 0.42, 'lowpass', 380); tone(d, 'sine', 62, t, 1.2, 0.4, { to: 26, atk: 0.004 }); tone(d, 'sawtooth', 130, t, 0.3, 0.14, { to: 40, lp: 600 }); break;
        case 'cine_heart': tone(d, 'sine', 66, t, 0.22, 0.62, { to: 32, atk: 0.006 }); tone(d, 'sine', 54, nt(0.15), 0.26, 0.42, { to: 30, atk: 0.008 }); noise(d, t, 0.12, 0.12, 'lowpass', 120); break;
        case 'cine_snap': tone(d, 'sine', 90, t, 0.5, 0.5, { to: 30, atk: 0.003 }); noise(d, t, 0.3, 0.32, 'lowpass', 900); tone(d, 'sawtooth', 700, t, 0.14, 0.12, { to: 120, lp: 2200 }); break;
        case 'cine_rise': tone(d, 'sawtooth', 110, t, 1.05, 0.14, { to: 520, lp: 2000, atk: 0.05 }); tone(d, 'square', 220, t, 1.05, 0.07, { to: 880, lp: 2600, atk: 0.08 }); for (var ri = 0; ri < 9; ri++) snare(d, nt(0.18 + ri * 0.095 + ri * ri * 0.005), 0.08 + ri * 0.022); break;
        case 'cine_slam': tone(d, 'sine', 92, t, 0.9, 0.6, { to: 30, atk: 0.002 }); noise(d, t, 0.55, 0.38, 'lowpass', 1400); noise(d, t, 0.25, 0.26, 'highpass', 2600); [196, 262, 392, 523].forEach(function (f) { tone(d, 'sawtooth', f, t, 1.3, 0.09, { to: f * 0.99, lp: 1700, atk: 0.004 }); }); break;
        case 'cine_shatter': for (var si = 0; si < 12; si++) noise(d, nt(si * 0.045 + (si % 3) * 0.012), 0.16, 0.2 - si * 0.012, 'highpass', 2200 + (si * 733) % 4200); tone(d, 'triangle', 1870, t, 0.5, 0.1, { to: 340 }); break;
        case 'cine_dawn': [392, 494, 587, 784, 988].forEach(function (f, i) { tone(d, 'sine', f, nt(i * 0.11), 1.1, 0.11, { atk: 0.04 }); tone(d, 'triangle', f * 1.5, nt(i * 0.11 + 0.03), 0.7, 0.035, { atk: 0.05 }); }); break;
        case 'cine_shimmer': for (var hi = 0; hi < 7; hi++) tone(d, 'sine', 1320 + ((hi * 499) % 1500), nt(hi * 0.07), 0.42, 0.08, { atk: 0.008 }); break;
        case 'cine_party': [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { tone(d, 'square', f, nt(i * 0.075), 0.22, 0.09, { lp: 3000 }); tone(d, 'triangle', f * 0.5, nt(i * 0.075), 0.26, 0.12); }); noise(d, t, 0.15, 0.22, 'highpass', 3200); break;
        case 'cine_firework': tone(d, 'sine', 300, t, 0.2, 0.22, { to: 70 }); noise(d, t, 0.25, 0.3, 'lowpass', 1800); for (var fi = 0; fi < 8; fi++) noise(d, nt(0.12 + fi * 0.055), 0.08, 0.12, 'highpass', 3600 + fi * 420); break;
        case 'cine_finale': [262, 330, 392, 523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(d, 'triangle', f, nt(i * 0.075), 1.2, 0.12, { atk: 0.01 }); tone(d, 'sawtooth', f / 2, nt(i * 0.075), 0.9, 0.045, { lp: 1600 }); }); noise(d, nt(0.05), 0.8, 0.14, 'highpass', 5200); break;
      }
    } catch (e) {}
  }

  function unlock() {
    unlocked = true;
    var c = ensure();
    if (!c) return;
    resumeIfNeeded(c);
    playSilent(c);
    if (curId && !schedTimer) {
      curTrack = TRACKS[curId] || curTrack;
      if (curTrack) startScheduler(c);
    }
  }

  /* Returning from background / bfcache: iOS AudioContext may be 'interrupted' — resume it */
  function onPageVisible() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (!ctx) return;
    resumeIfNeeded(ctx);
    if (curId && !schedTimer) {
      curTrack = TRACKS[curId] || curTrack;
      if (curTrack) startScheduler(ctx);
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onPageVisible);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pageshow', onPageVisible);
    window.addEventListener('focus', onPageVisible);
  }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.9;
  }
  function isMuted() { return muted; }

  return {
    unlock: unlock, playBgm: playBgm, stopBgm: stopBgm, sfx: sfx,
    setMuted: setMuted, isMuted: isMuted,
    isUnlocked: function () { return unlocked; },
    isRunning: function () { return !!ctx && ctx.state === 'running'; }
  };
})();
