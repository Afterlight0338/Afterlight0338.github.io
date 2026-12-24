/* claudify/audio.js: all sound for the claudify world, synthesised, no samples.
   Off until the HUD toggle emits 'sound' {on:true}. */
(function () {
  'use strict';
  var C = window.CLDF;
  if (!C) return;
  var AC = window.AudioContext || window.webkitAudioContext;
  var BPM = C.BPM || 174, S16 = 60 / BPM / 4, AHEAD = 0.12;

  /* ---------- the tune: F minor, 32 bars, 4 parts of 8 ---------- */
  // two bars per chord: [bass root, chord notes]
  var CH = {
    Fm: [29, [53, 60, 65, 68]], Db: [25, [53, 61, 65, 68]], Ab: [32, [51, 60, 63, 68]],
    Eb: [27, [55, 58, 63, 70]], Cm: [24, [55, 60, 63, 67]]
  };
  var PA = ['Fm', 'Db', 'Ab', 'Eb'], PB = ['Db', 'Eb', 'Cm', 'Fm'];
  // lead in 8th notes, 0 = keep ringing
  var A = [
    72, 0, 0, 77, 0, 0, 80, 0, 79, 0, 80, 79, 0, 77, 0, 75,
    77, 0, 0, 80, 0, 0, 85, 0, 84, 0, 85, 84, 0, 80, 0, 77,
    75, 0, 0, 80, 0, 0, 84, 0, 82, 0, 84, 82, 0, 80, 0, 79];
  var A1 = A.concat([79, 0, 82, 0, 87, 0, 84, 82, 84, 0, 82, 0, 79, 0, 75, 0]);
  var A2 = A.concat([87, 0, 87, 84, 0, 82, 84, 0, 87, 0, 0, 91, 0, 87, 84, 82]);
  var B = [
    80, 0, 77, 80, 0, 85, 0, 84, 80, 0, 0, 77, 0, 80, 82, 0,
    82, 0, 79, 82, 0, 87, 0, 85, 84, 0, 82, 0, 79, 0, 82, 0,
    84, 0, 79, 84, 0, 87, 0, 84, 82, 0, 84, 0, 87, 0, 84, 82,
    89, 0, 0, 87, 0, 0, 84, 0, 80, 82, 84, 0, 87, 0, 89, 0];
  var PARTS = [
    { mel: A1, prog: PA, dnb: false }, { mel: A2, prog: PA, dnb: true },
    { mel: B, prog: PB, dnb: true }, { mel: A2, prog: PA, dnb: false }];
  //          0  1  2  3  4  5  6  7  8  9  10 11 12 13 14 15
  var K_4 =  [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  var S_4 =  [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, .3];
  var K_D =  [1, 0, .8, 0, 0, 0, 0, 0, 0, 0, 1, .7, 0, 0, 0, 0];
  var S_D =  [0, 0, 0, 0, 1, 0, 0, .35, 0, .4, 0, 0, 1, 0, 0, .4];
  var STAB = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0];
  var ARP = [0, 2, 1, 3, 2, 1, 3, 2];
  var BOX = [84, 80, 87, 79, 92, 84, 89, 87];

  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  var ctx = null, on = false, playing = false, timer = 0, offTimer = 0;
  var g = {}, noise = null, chordOsc = [], padOsc = [];
  var base = 0, est = null, step = 0, lastFrame = 0;
  var kiai = 1, setK = -1, lofi = false, over = false, last = {};

  /* ---------- graph ---------- */
  function gain(v, to) { var n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; }
  function filt(type, f, q, to) {
    var n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n;
  }
  function comp(th, ratio, att, rel, to) {
    var n = ctx.createDynamicsCompressor();
    n.threshold.value = th; n.ratio.value = ratio; n.attack.value = att; n.release.value = rel; n.knee.value = 4;
    n.connect(to); return n;
  }
  function build() {
    if (ctx) return true;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { ctx = null; return false; }
    var sr = ctx.sampleRate, i, c, d;
    noise = ctx.createBuffer(1, sr * 2, sr); d = noise.getChannelData(0);
    for (i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    var ir = ctx.createBuffer(2, Math.floor(sr * 1.4), sr);
    for (c = 0; c < 2; c++) {
      d = ir.getChannelData(c);
      for (i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2);
    }
    g.fade = gain(0, ctx.destination);
    var limiter = comp(-2, 20, 0.001, 0.08, g.fade);
    g.master = gain(0.5, comp(-14, 4, 0.004, 0.16, limiter));
    var rev = ctx.createConvolver(); rev.buffer = ir; rev.connect(gain(0.5, g.master));
    g.sfx = gain(0.9, g.master); g.sfx.connect(gain(0.12, rev));
    // the whole band runs through one delay line: stretching it is the tape stop
    g.band = gain(1, g.master); g.band.connect(gain(0.16, rev));
    g.tape = ctx.createDelay(1); g.tape.delayTime.value = 0; g.tape.connect(g.band);
    g.full = gain(1, g.tape);
    g.drums = gain(0.85, g.full);
    g.duck = gain(1, g.full);
    g.bass = gain(0.42, g.duck);
    g.chordF = filt('lowpass', 3200, 0.8, gain(0.12, g.duck));
    g.stab = gain(0, g.chordF);
    g.leadF = filt('lowpass', 5200, 1, g.duck);
    g.lead = gain(0.2, g.leadF);
    var dl = ctx.createDelay(1); dl.delayTime.value = S16 * 3;
    var fb = gain(0.32, dl); dl.connect(fb); dl.connect(gain(0.3, g.duck)); g.leadF.connect(dl);
    g.pad = gain(0, g.tape);
    g.padF = filt('lowpass', 750, 0.4, g.pad);
    g.box = gain(0.16, filt('lowpass', 3000, 0.3, g.pad)); g.box.connect(gain(0.9, rev));
    // standing oscillators for chords and pad: retuned, never recreated
    for (i = 0; i < 4; i++) {
      for (c = -1; c < 2; c++) chordOsc.push(stand('sawtooth', i, c * 14 + i * 2, g.stab, 0.5));
      padOsc.push(stand('triangle', i, i % 2 ? 5 : -5, g.padF, 0.16));
    }
    return true;
  }
  function stand(type, i, det, to, v) {
    var o = ctx.createOscillator(); o.type = type; o.detune.value = det;
    o.frequency.value = hz(CH.Fm[1][i]); o.connect(gain(v, to)); o.start(); o.i = i; return o;
  }

  /* ---------- voices ---------- */
  function env(t, a, v, d, to) {
    var n = ctx.createGain(), p = n.gain;
    p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(v, t + a);
    p.exponentialRampToValueAtTime(0.0001, t + a + d); n.connect(to); return n;
  }
  function osc(type, f, t, a, v, d, to, f2, ft) {
    var o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (ft || d));
    o.connect(env(t, a, v, d, to)); o.start(t); o.stop(t + a + d + 0.02); return o;
  }
  function nz(type, f, q, t, a, v, d, to, f2) {
    var s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    var b = filt(type, f, q, env(t, a, v, d, to));
    b.frequency.setValueAtTime(f, t);
    if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    s.connect(b); s.start(t, Math.random()); s.stop(t + a + d + 0.02);
  }
  function kick(t, v) {
    osc('sine', 190, t, 0.001, v, 0.24, g.drums, 46, 0.09);
    nz('highpass', 3000, 0.5, t, 0.001, v * 0.25, 0.012, g.drums);
    var p = g.duck.gain;
    p.setTargetAtTime(0.28, t, 0.004); p.setTargetAtTime(1, t + 0.05, 0.06);
  }
  function snare(t, v) {
    osc('triangle', 270, t, 0.001, v * 0.5, 0.1, g.drums, 170, 0.05);
    nz('bandpass', 2600, 0.6, t, 0.001, v * 0.75, 0.13, g.drums);
  }
  function crash(t, v, to) {
    nz('highpass', 5200, 0.4, t, 0.002, v, 1.5, to);
    nz('bandpass', 3100, 1.5, t, 0.002, v * 0.5, 0.8, to);
  }
  function riser(t, d, v, to) {
    nz('bandpass', 350, 1.4, t, d * 0.96, v, d * 0.04, to, 7500);
    osc('sawtooth', hz(41), t, d * 0.96, v * 0.12, d * 0.04, to, hz(77), d);
  }
  function leadNote(m, t, len, v) {
    osc('square', hz(m), t, 0.004, v, len, g.lead);
    osc('sawtooth', hz(m) * 1.004, t, 0.004, v * 0.6, len, g.lead);
    if (over) osc('square', hz(m + 12), t, 0.004, v * 0.4, len * 0.8, g.lead);
  }

  /* ---------- sequencer ---------- */
  function retune(list, notes, t) {
    for (var i = 0; i < list.length; i++) list[i].frequency.setValueAtTime(hz(notes[list[i].i]), t);
  }
  function play(n, t) {
    var pos = ((n % 512) + 512) % 512, part = PARTS[pos >> 7], s = pos & 127, bar = pos >> 4, x = pos & 15;
    var chord = CH[part.prog[s >> 5]];
    if ((s & 31) === 0 || retuneNow) { retune(chordOsc, chord[1], t); retune(padOsc, chord[1], t); retuneNow = false; }
    if (kiai < 0.9 && x === 0 && bar % 2 === 0) osc('sine', hz(BOX[(bar >> 1) % 8]), t, 0.004, 0.5, 2.2, g.box);
    if (kiai < 0.9 && x === 12 && bar % 4 === 1) osc('sine', hz(BOX[(bar * 3) % 8] + 12), t, 0.004, 0.22, 1.6, g.box);
    if (kiai < 0.04) return;

    var fill = (bar & 7) === 7 && x >= 8;
    var k = (part.dnb ? K_D : K_4)[x], sn = (part.dnb ? S_D : S_4)[x];
    if (k && !(fill && x > 11)) kick(t, k * 0.95);
    if (fill) snare(t, 0.3 + (x - 8) * 0.06); else if (sn) snare(t, sn * 0.8);
    if (x % 4 === 2) nz('highpass', 7600, 0.6, t, 0.001, 0.26, 0.07, g.drums);
    else nz('highpass', 9500, 0.6, t, 0.001, x % 2 ? 0.07 : 0.12, 0.025, g.drums);
    if (pos % 256 === 0) crash(t, 0.42, g.full); else if (pos % 128 === 0) crash(t, 0.24, g.full);
    if (pos % 256 === 224) riser(t, S16 * 32, 0.2, g.full);

    // rolling bass: root on 16ths with gaps where the kick lands
    if (x % 4 !== 0) {
      var m = chord[0] + (x === 7 || x === 14 ? 12 : 0);
      osc('triangle', hz(m + 12), t, 0.004, 0.75, S16 * 1.1, g.bass);
      osc('sine', hz(m), t, 0.004, 0.6, S16 * 1.3, g.bass);
    } else osc('sine', hz(chord[0] + 12), t, 0.004, 0.5, S16 * 1.6, g.bass);

    if (STAB[x]) {
      var p = g.stab.gain;
      p.setTargetAtTime(1, t, 0.004); p.setTargetAtTime(0.25, t + 0.06, 0.07);
    }

    if (x % 2 === 0) {
      var note = part.mel[s >> 1], hold = 1;
      if (note) {
        while (hold < 4 && part.mel[(s >> 1) + hold] === 0) hold++;
        leadNote(note, t, S16 * 2 * hold * 0.95, 0.55);
      }
    }
    var c = chord[1], a = c[ARP[(s + (bar & 1)) % 8]] + 24;
    osc('square', hz(a), t, 0.002, 0.13, 0.09, g.lead);
    if (over) osc('square', hz(c[ARP[(s * 3 + 1) % 8]] + 24), t + S16 / 2, 0.002, 0.13, 0.06, g.lead);
    if (over && x % 4 === 2) nz('highpass', 6000, 0.5, t, 0.001, 0.2, 0.16, g.drums);
  }
  var retuneNow = true;

  function tick() {
    if (!playing || !ctx || ctx.state !== 'running' || est === null) return;
    if (performance.now() - lastFrame > 500) return; // tab hidden or world stalled
    var now = ctx.currentTime;
    if (Math.abs(est - base) > 0.025) base = est;
    var first = Math.ceil((now + 0.005 - base) / S16);
    if (step < first || step > first + 16) { step = first; retuneNow = true; }
    while (base + step * S16 < now + AHEAD) { play(step, base + step * S16); step++; }
  }

  function setIntensity(k) {
    kiai = Math.max(0, Math.min(1, +k || 0));
    if (!ctx || !playing || Math.abs(kiai - setK) < 0.01) return;
    setK = kiai;
    var t = ctx.currentTime;
    g.full.gain.setTargetAtTime(kiai < 0.04 ? 0 : kiai * kiai, t, 0.06);
    g.pad.gain.setTargetAtTime((1 - kiai) * 0.5, t, 0.25);
    if (kiai < 0.3) lofi = true;
    else if (lofi && kiai > 0.4) {
      lofi = false;
      var b = S16 * 4, t1 = base + Math.ceil((t + 0.35 - base) / b) * b;
      riser(t, t1 - t, 0.22, g.band); crash(t1, 0.4, g.band);
    }
  }
  function bright() {
    if (!ctx) return;
    var t = ctx.currentTime;
    g.chordF.frequency.setTargetAtTime(over ? 8500 : 3200, t, 0.2);
    g.leadF.frequency.setTargetAtTime(over ? 11000 : 5200, t, 0.2);
  }

  /* ---------- transport ---------- */
  function wake() {
    clearTimeout(offTimer);
    if (ctx.state === 'suspended') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
    var f = g.fade.gain, t = ctx.currentTime;
    f.cancelScheduledValues(t); f.setTargetAtTime(1, t, 0.03);
  }
  function start() {
    if (!on || !build()) return;
    wake();
    var t = ctx.currentTime;
    g.tape.delayTime.cancelScheduledValues(0); g.tape.delayTime.setValueAtTime(0, t);
    g.band.gain.cancelScheduledValues(0); g.band.gain.setValueAtTime(1, t);
    playing = true; est = null; base = 0; step = 0; retuneNow = true; setK = -1; lofi = false;
    bright();
    if (!timer) timer = setInterval(tick, 25);
  }
  function halt() { playing = false; clearInterval(timer); timer = 0; }
  function sleep() {
    halt();
    if (!ctx) return;
    var f = g.fade.gain, t = ctx.currentTime;
    f.cancelScheduledValues(t); f.setTargetAtTime(0, t, 0.04);
    clearTimeout(offTimer);
    offTimer = setTimeout(function () { var p = ctx.suspend(); if (p && p.catch) p.catch(function () {}); }, 220);
  }
  function rewind() {
    if (!on || !ctx || !playing) return;
    halt();
    var t = ctx.currentTime, T = 0.75, n = 64, cv = new Float32Array(n), i, u;
    for (i = 0; i < n; i++) { u = i / (n - 1) * T; cv[i] = u * u / (2 * T); } // speed falls 1 to 0
    g.tape.delayTime.cancelScheduledValues(0); g.tape.delayTime.setValueCurveAtTime(cv, t, T);
    var b = g.band.gain;
    b.setValueAtTime(1, t + T * 0.7); b.linearRampToValueAtTime(0, t + T);
    // reversed whoosh: swells up and cuts dead
    nz('bandpass', 300, 0.8, t + 0.55, 0.58, 0.7, 0.03, g.sfx, 6500);
    osc('sawtooth', hz(29), t + 0.55, 0.58, 0.12, 0.03, g.sfx, hz(77));
  }

  /* ---------- sfx, all in F minor ---------- */
  var PENTA = [0, 3, 5, 7, 10, 12];
  var SFX = {
    hit: function (t, o) {
      var m = 77 + PENTA[Math.floor((C.combo || 0) / 4) % 6];
      osc('triangle', hz(m), t, 0.001, 0.4, 0.05, o); nz('bandpass', 4200, 1, t, 0.001, 0.6, 0.03, o);
    },
    clap: function (t, o) {
      for (var i = 0; i < 3; i++) nz('bandpass', 1700, 1.1, t + i * 0.011, 0.001, 0.5, i === 2 ? 0.13 : 0.012, o);
    },
    finish: function (t, o) { crash(t, 0.45, o); osc('sine', 130, t, 0.001, 0.5, 0.2, o, 44, 0.1); },
    whistle: function (t, o) { osc('sine', hz(89), t, 0.004, 0.25, 0.22, o); osc('sine', hz(96), t, 0.004, 0.12, 0.18, o); },
    miss: function (t, o) { osc('sawtooth', hz(53), t, 0.002, 0.3, 0.24, o, hz(41)); nz('lowpass', 900, 0.7, t, 0.002, 0.5, 0.14, o); },
    whoosh: function (t, o) {
      nz('bandpass', 400, 0.9, t, 0.13, 0.55, 0.05, o, 3800); nz('bandpass', 3800, 0.9, t + 0.15, 0.02, 0.5, 0.25, o, 350);
    },
    boom: function (t, o) { osc('sine', 120, t, 0.002, 1, 0.8, o, 27, 0.5); nz('lowpass', 1400, 0.5, t, 0.002, 0.8, 0.5, o, 90); },
    stamp: function (t, o) {
      osc('sine', 210, t, 0.001, 1, 0.26, o, 43, 0.08); nz('lowpass', 2600, 0.6, t, 0.001, 0.8, 0.09, o);
      osc('square', hz(65), t, 0.001, 0.14, 0.16, o); osc('square', hz(72), t, 0.001, 0.12, 0.16, o);
    },
    tick: function (t, o) { osc('square', hz(101), t, 0.001, 0.09, 0.018, o); },
    glitch: function (t, o) {
      for (var i = 0; i < 6; i++) {
        osc('square', hz(53 + PENTA[Math.floor(Math.random() * 6)] + 12 * Math.floor(Math.random() * 3)), t + i * 0.028, 0.001, 0.16, 0.02, o);
      }
      nz('highpass', 3000, 2, t + 0.05, 0.001, 0.25, 0.07, o);
    }
  };
  function sfx(name) {
    if (!on || !SFX.hasOwnProperty(name)) return;
    var now = performance.now();
    if (now - (last[name] || -1e9) < 30) return;
    last[name] = now;
    if (!build()) return;
    if (ctx.state === 'suspended') wake();
    SFX[name](ctx.currentTime + 0.003, g.sfx);
  }

  C.audio = { sfx: sfx, setIntensity: setIntensity };
  if (!C.on) return;
  C.on('sound', function (e) { on = !!(e && e.on); if (on) start(); else sleep(); });
  C.on('frame', function () {
    if (!playing || !ctx) return;
    lastFrame = performance.now();
    if (ctx.state !== 'running') return;
    // audio time of visual beat 0, early by the output latency so the ears match the eyes
    var e = ctx.currentTime - (C.beat || 0) * S16 * 4 - Math.min(ctx.outputLatency || 0, 0.1);
    est = est === null || Math.abs(e - est) > 0.1 ? e : est + (e - est) * 0.1;
    setIntensity(C.kiai === undefined ? 1 : C.kiai);
  });
  C.on('overdrive', function (e) { over = !!(e && e.on); bright(); });
  C.on('assemble', start);
  C.on('rewind', rewind);
  C.on('exit', sleep);
})();
