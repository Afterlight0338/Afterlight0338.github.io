(function () {
  'use strict';
  var C = window.CLDF;
  if (!C || !C.section) return;

  var BPM = C.BPM || 174, SPB = 60 / BPM, BEATS = 80, APPROACH = 1.35, K = 4;
  var KEYS = ['d', 'f', 'j', 'k'];
  var COLS = [C.COL.blue, C.COL.pink, C.COL.yellow, C.COL.lime];
  var PCOLS = COLS.concat([C.COL.purple, '#ffffff']);
  var JCOL = { perfect: C.COL.blue, great: C.COL.lime, ok: C.COL.yellow, miss: C.COL.red };
  var VALUE = { perfect: 1, great: 2 / 3, ok: 1 / 3, miss: 0 };
  var TAU = Math.PI * 2;

  /* ---------- chart: seeded, times in seconds from beat 0 ---------- */
  function buildChart() {
    var seed = 338, out = [], last = -1, busy = [0, 0, 0, 0];
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function put(b, len, not) {
      var l, i = 0;
      do { l = Math.floor(rnd() * 4); i++; } while ((l === last || l === not || busy[l] > b) && i < 40);
      if (busy[l] > b) return l;
      busy[l] = b + len + 0.4; last = l;
      out.push({ t: b * SPB, end: len ? (b + len) * SPB : 0, lane: l, st: 0 });
      return l;
    }
    for (var bar = 0; bar < BEATS / 4; bar++) {
      var b0 = bar * 4, q, first;
      if (bar === BEATS / 4 - 1) {                       // last bar: two jumps, done
        first = put(b0, 0, -1); put(b0, 0, first);
        first = put(b0 + 2, 0, -1); put(b0 + 2, 0, first);
      } else if (bar < 4) {                              // warm up: quarter notes
        for (q = 0; q < 4; q++) put(b0 + q, 0, -1);
      } else if (bar % 4 === 3) {                        // hold plus quarters
        first = put(b0, 3, -1);
        for (q = 1; q < 4; q++) put(b0 + q, 0, first);
      } else {
        first = put(b0, 0, -1); put(b0, 0, first);       // jump on the bar
        for (q = 2; q < 8; q++) if (q % 2 === 0 || bar > 11 || q > 4) put(b0 + q / 2, 0, -1);
      }
    }
    out.sort(function (a, b) { return a.t - b.t || a.lane - b.lane; });
    return out;
  }
  function judge(d) { d = Math.abs(d); return d <= 0.045 ? 'perfect' : d <= 0.09 ? 'great' : d <= 0.135 ? 'ok' : null; }
  function gradeOf(a) { return a >= 1 ? 'X' : a >= 0.95 ? 'S' : a >= 0.9 ? 'A' : a >= 0.8 ? 'B' : a >= 0.7 ? 'C' : 'D'; }

  var chart = buildChart(), total = 0, chartEnd = 0;
  chart.forEach(function (n) { total += n.end ? 2 : 1; chartEnd = Math.max(chartEnd, n.t, n.end); });

  /* ---------- state ---------- */
  var mode = 'idle', auto = false, visible = false, startBeat = 0, songT = 0, frameNow = 0, endAt = 0, runId = 0, lastCount = 9;
  var res = null, combo = 0, sum = 0, hp = 1, shownScore = 0;
  var held = [false, false, false, false], flash = [0, 0, 0, 0], holding = [null, null, null, null];
  var pointers = {}, jText = '', jCol = '#fff', jAge = 9, fxT = 9, nextShell = 0;
  var stageEl, cv, g, ui, results, fcEl, W = 1, H = 1, cx, hy, hitY, half;

  function reset() {
    res = { perfect: 0, great: 0, ok: 0, miss: 0, max: 0 };
    combo = 0; sum = 0; hp = 1; shownScore = 0; jAge = 9; lastCount = 9;
    for (var i = 0; i < 4; i++) { held[i] = false; holding[i] = null; }
    for (i = 0; i < chart.length; i++) chart[i].st = 0;   // 0 waiting, 1 done, 2 being held
  }
  reset();

  function start(isAuto) {
    if (C.reduced || !stageEl) return;
    if (!visible && C.scrollTo) C.scrollTo('stage');
    reset(); runId++; auto = !!isAuto; mode = 'play';
    startBeat = Math.ceil(C.beat || 0) + 4;
    songT = ((C.beat || 0) - startBeat) * SPB; frameNow = performance.now();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    fcEl.textContent = ''; view();
  }
  function stop() { runId++; mode = 'idle'; reset(); if (fcEl) fcEl.textContent = ''; view(); }
  function view() { if (stageEl) stageEl.setAttribute('data-mode', mode); }
  function clock() { return songT + Math.min(0.05, (performance.now() - frameNow) / 1000); }
  function laneX(l) { return cx + (l - 1.5) * half / 2; }

  function score(kind, lane, quiet) {
    res[kind]++; sum += VALUE[kind];
    if (kind === 'miss') { combo = 0; hp = Math.max(0.04, hp - 0.08); }
    else { combo++; if (combo > res.max) res.max = combo; hp = Math.min(1, hp + 0.025); flash[lane] = 1; burst(laneX(lane), hitY, COLS[lane], kind === 'perfect' ? 16 : 9, 420); ring(laneX(lane), hitY, COLS[lane], 0.35, half * 0.7); }
    jText = kind.toUpperCase(); jCol = JCOL[kind]; jAge = 0;
    if (!quiet) C.hit(laneX(lane), hitY, kind);
  }

  function press(l) {
    if (held[l]) return;
    held[l] = true; flash[l] = Math.max(flash[l], 0.6);
    if (mode !== 'play' || auto) return;
    var t = clock();
    for (var i = 0; i < chart.length; i++) {
      var n = chart[i];
      if (n.t - t > 0.135) break;
      if (n.lane !== l || n.st) continue;
      var k = judge(n.t - t);
      if (!k) continue;
      n.st = n.end ? 2 : 1; if (n.end) holding[l] = n;
      score(k, l); return;
    }
  }
  function release(l) {
    held[l] = false;
    var n = holding[l];
    if (mode !== 'play' || auto || !n) return;
    holding[l] = null; n.st = 1;
    score(judge(n.end - clock()) || 'ok', l);
  }

  function step() {
    for (var i = 0; i < chart.length; i++) {
      var n = chart[i];
      if (n.st === 1) continue;
      if (n.t - songT > 0.2) break;
      if (n.st === 2) {
        if (songT >= n.end) { n.st = 1; holding[n.lane] = null; score('perfect', n.lane); }
        else flash[n.lane] = Math.max(flash[n.lane], 0.7);
      } else if (auto) {
        if (songT >= n.t) { n.st = n.end ? 2 : 1; score('perfect', n.lane); }
      } else if (songT - n.t > 0.135) {
        n.st = 1; score('miss', n.lane);
        if (n.end) score('miss', n.lane, true);
      }
    }
    if (songT > chartEnd + 0.7) finish();
  }

  function finish() {
    var acc = sum / total, gr = gradeOf(acc), fc = res.miss === 0, id = runId;
    var q = function (s) { return results.querySelector(s); };
    q('.cldf-stage4k-grade').textContent = gr;
    q('.cldf-stage4k-grade').setAttribute('data-g', gr);
    q('.cldf-stage4k-kind').textContent = (fc ? 'FULL COMBO' : 'RESULTS') + (auto ? ' / AUTO' : '');
    q('.cldf-stage4k-score').textContent = pad(Math.round(acc * 1e6));
    q('.cldf-stage4k-acc').textContent = (acc * 100).toFixed(2) + '%';
    q('.cldf-stage4k-max').textContent = res.max + 'x';
    ['perfect', 'great', 'ok', 'miss'].forEach(function (k) { q('[data-k=' + k + ']').textContent = res[k]; });
    if (!fc) { mode = 'results'; view(); C.sfx('stamp'); return; }
    mode = 'fc'; view(); payoff();
    setTimeout(function () {
      if (id !== runId || mode !== 'fc') return;
      mode = 'results'; fcEl.textContent = ''; view(); C.sfx('stamp');
    }, 3700);
  }
  function pad(n) { return ('0000000' + n).slice(-7); }

  function payoff() {
    fxT = 0; nextShell = 0;
    C.emit('fc', { x: W / 2, y: H / 2 }); C.shake(20); C.sfx('boom');
    for (var i = 0; i < 5; i++) ring(W / 2, H * 0.45, PCOLS[i], 1.1 + i * 0.22, Math.max(W, H) * (0.5 + i * 0.12));
    fcEl.textContent = '';
    var idx = 0;
    ['FULL', 'COMBO'].forEach(function (word) {
      var row = document.createElement('div');
      word.split('').forEach(function (ch) {
        var s = document.createElement('span'); s.textContent = ch; s.style.color = PCOLS[idx % 4];
        row.appendChild(s);
        if (s.animate) s.animate([
          { transform: 'translateZ(880px) rotate(' + (idx % 2 ? 40 : -40) + 'deg)', opacity: 0 },
          { transform: 'translateZ(-120px) rotate(0deg)', opacity: 1, offset: 0.7 },
          { transform: 'translateZ(0) rotate(0deg)', opacity: 1 }
        ], { duration: 460, delay: idx * 130, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
        idx++;
      });
      fcEl.appendChild(row);
    });
  }

  /* ---------- particles and rings, fixed pools ---------- */
  var MAX = Math.round(1300 * (C.phone ? 0.33 : 1)), parts = [], pi = 0, rings = [], ri = 0, sprites = {};
  for (var i0 = 0; i0 < MAX; i0++) parts.push({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, c: '#fff', s: 4, conf: false, r: 0 });
  for (i0 = 0; i0 < 36; i0++) rings.push({ life: 0, max: 1, x: 0, y: 0, c: '#fff', r: 1 });
  function part(x, y, vx, vy, c, life, s, conf) {
    var p = parts[pi]; pi = (pi + 1) % MAX;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.c = c; p.life = p.max = life; p.s = s; p.conf = conf; p.r = Math.random() * 6;
  }
  function burst(x, y, c, n, sp) {
    n = Math.ceil(n * (C.q || 1));
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, v = sp * (0.3 + Math.random() * 0.8);
      part(x, y, Math.cos(a) * v, Math.sin(a) * v - sp * 0.35, c, 0.4 + Math.random() * 0.4, 10 + Math.random() * 14, false);
    }
  }
  function ring(x, y, c, life, r) { var o = rings[ri]; ri = (ri + 1) % rings.length; o.x = x; o.y = y; o.c = c; o.life = o.max = life; o.r = r; }
  function sprite(c) {
    if (sprites[c]) return sprites[c];
    var s = document.createElement('canvas'); s.width = s.height = 64;
    var k = s.getContext('2d'), gr = k.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.22, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
    k.fillStyle = gr; k.fillRect(0, 0, 64, 64);
    return (sprites[c] = s);
  }

  function drawFx(dt) {
    var i, p, a;
    if (mode === 'fc') {
      fxT += dt;
      if (fxT > nextShell && fxT < 3) {
        nextShell = fxT + 0.16;
        var c = PCOLS[Math.floor(Math.random() * PCOLS.length)], x = W * (0.08 + Math.random() * 0.84), y = H * (0.1 + Math.random() * 0.55);
        burst(x, y, c, 60, 520); ring(x, y, c, 0.6, 170);
        for (i = 0; i < 16 * (C.q || 1); i++) part(Math.random() * W, -10, (Math.random() - 0.5) * 160, 160 + Math.random() * 260, PCOLS[i % 5], 3, 7 + Math.random() * 7, true);
      }
    }
    g.globalCompositeOperation = 'lighter';
    for (i = 0; i < MAX; i++) {
      p = parts[i]; if (p.life <= 0) continue;
      p.life -= dt; if (p.life <= 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt; a = p.life / p.max;
      if (p.conf) {
        p.r += dt * 7; g.globalAlpha = Math.min(1, a * 3); g.fillStyle = p.c;
        g.fillRect(p.x + Math.sin(p.r) * 10, p.y, p.s, p.s * Math.abs(Math.cos(p.r)) + 1);
      } else {
        p.vy += 620 * dt; p.vx *= 1 - 1.6 * dt; g.globalAlpha = a;
        var z = p.s * (0.5 + a); g.drawImage(sprite(p.c), p.x - z, p.y - z, z * 2, z * 2);
      }
    }
    for (i = 0; i < rings.length; i++) {
      p = rings[i]; if (p.life <= 0) continue;
      p.life -= dt; if (p.life <= 0) continue;
      a = p.life / p.max; g.globalAlpha = a; g.strokeStyle = p.c; g.lineWidth = 2 + a * 9;
      g.beginPath(); g.arc(p.x, p.y, p.r * (1 - a * a), 0, TAU); g.stroke();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  /* ---------- 3D highway ---------- */
  function F(z) { return 1 / (1 + K * Math.max(z, -0.13)); }
  function Y(f) { return hy + (hitY - hy) * f; }
  function quad(x0, x1, z0, z1, c, a) {                    // x in px at the hit line, z in depth
    var f0 = F(z0), f1 = F(z1);
    g.globalAlpha = a; g.fillStyle = c; g.beginPath();
    g.moveTo(cx + x0 * f0, Y(f0)); g.lineTo(cx + x1 * f0, Y(f0));
    g.lineTo(cx + x1 * f1, Y(f1)); g.lineTo(cx + x0 * f1, Y(f1)); g.fill();
  }

  function drawWorld() {
    var pulse = C.pulse || 0, phase = C.phase || 0, n = Math.floor(C.beat || 0), i, z, f, h, c, side;
    g.fillStyle = '#07090c'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    var bars = C.phone ? 28 : 64;                          // skyline that jumps with the beat
    for (i = 0; i < bars; i++) {
      var u = i / (bars - 1) * 2 - 1;
      h = H * 0.17 * (0.18 + (0.45 + 0.55 * pulse) * Math.abs(Math.sin(i * 1.7 + n * 2.3) * Math.cos(i * 0.6 + n)));
      g.globalAlpha = 0.55; g.fillStyle = PCOLS[(i >> 2) % 5];
      g.fillRect(cx + u * W * 0.5 - 1, hy - h, W / bars * 0.62, h);
      g.globalAlpha = 0.12; g.fillRect(cx + u * W * 0.5 - 1, hy, W / bars * 0.62, h * 0.7);
    }
    for (i = 11; i >= 0; i--) {                            // gates rushing past, one per beat
      z = (i + 1 - phase) * SPB / APPROACH; f = F(z - 0.12);
      c = PCOLS[(n + i) % 5];
      g.globalAlpha = Math.min(1, f * 1.3) * 0.8; g.strokeStyle = c; g.lineWidth = 1 + 7 * f;
      for (side = -1; side <= 1; side += 2) {
        var x = cx + side * half * 1.75 * f, y = Y(f), top = y - H * 0.75 * f;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, top); g.lineTo(x - side * half * 0.5 * f, top - half * 0.22 * f); g.stroke();
      }
      g.globalAlpha *= 0.3; g.lineWidth = 1 + 2 * f;
      g.beginPath(); g.moveTo(cx - W * 2 * f, Y(f)); g.lineTo(cx + W * 2 * f, Y(f)); g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  function drawField(dt) {
    var play = mode === 'play', dim = play ? 1 : 0.4, lw = half / 2, i, l, z, n, c, f;
    var t = play ? songT : ((C.beat || 0) % (BEATS + 4)) * SPB;
    quad(-half, half, -0.13, 2.2, '#0a0e12', 0.93);
    for (l = 0; l < 4; l++) {
      var x0 = -half + l * lw;
      if (flash[l] > 0.01) { quad(x0, x0 + lw, -0.13, 1.1, COLS[l], flash[l] * 0.3); flash[l] *= Math.exp(-dt * 9); if (held[l]) flash[l] = Math.max(flash[l], 0.45); }
    }
    for (l = 0; l < 5; l++) quad(-half + l * lw - 1.5, -half + l * lw + 1.5, -0.13, 2.2, l % 4 ? '#ffffff' : C.COL.pink, l % 4 ? 0.22 : 1);
    var beat = t / SPB, ph = beat - Math.floor(beat);
    for (i = 0; i < 9; i++) { z = (i + 1 - ph) * SPB / APPROACH; quad(-half, half, z, z + 0.008, '#fff', (Math.floor(beat) + i + 1) % 4 ? 0.12 : 0.4); }

    var pr = 1 + 0.1 * (C.pulse || 0);                     // receptors
    for (l = 0; l < 4; l++) {
      var x = laneX(l), rw = lw * 0.42 * pr, rh = rw * 0.42;
      g.globalAlpha = 1; g.lineWidth = 5; g.strokeStyle = COLS[l];
      g.fillStyle = held[l] || flash[l] > 0.5 ? COLS[l] : '#11161c';
      g.beginPath(); g.ellipse(x, hitY, rw, rh, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = held[l] || flash[l] > 0.5 ? '#07090c' : '#fff';
      g.font = '900 ' + Math.round(rh * 1.25) + 'px "Torus Pro", sans-serif'; g.fillText(KEYS[l].toUpperCase(), x, hitY + 1);
    }
    for (i = chart.length - 1; i >= 0; i--) {              // far to near
      n = chart[i]; z = (n.t - t) / APPROACH;
      if (z > 2.2 || (play ? n.st === 1 : false)) continue;
      var ze = n.end ? (n.end - t) / APPROACH : z;
      if (ze < (play ? -0.1 : 0)) continue;
      l = n.lane; c = COLS[l]; x0 = -half + l * lw + lw * 0.08; var x1 = x0 + lw * 0.84;
      var zs = n.st === 2 || !play ? Math.max(0, z) : z;
      if (!play && z < 0.01) flash[l] = Math.max(flash[l], 0.55);
      if (n.end) quad(x0 + lw * 0.12, x1 - lw * 0.12, zs, Math.min(2.2, ze), c, 0.6 * dim);
      f = F(zs); var hh = 0.055;
      quad(x0, x1, zs - hh * 0.4, zs + hh, c, dim);
      quad(x0 + lw * 0.1, x1 - lw * 0.1, zs + hh * 0.1, zs + hh * 0.6, '#fff', 0.85 * dim);
      var yb = Y(F(zs - hh * 0.4)), wb = F(zs - hh * 0.4);  // front face gives the block thickness
      g.globalAlpha = dim * 0.55; g.fillRect(cx + x0 * wb, yb, (x1 - x0) * wb, 11 * f);
      g.fillStyle = c; g.globalAlpha = dim * 0.8; g.fillRect(cx + x0 * wb, yb, (x1 - x0) * wb, 11 * f);
    }
    g.globalAlpha = 1;
    if (play) drawHud(dt, t);
  }

  function drawHud(dt, t) {
    var acc = res.perfect + res.great + res.ok + res.miss, y = hitY - H * 0.2;
    shownScore += (sum / total * 1e6 - shownScore) * Math.min(1, dt * 12);
    if (combo > 1) {
      g.font = '900 ' + Math.round((C.phone ? 60 : 96) * (1 + Math.max(0, 0.15 - jAge) * 1.5)) + 'px "Torus Pro", sans-serif';
      g.lineWidth = 8; g.strokeStyle = '#07090c'; g.strokeText(combo, cx, y - 78); g.fillStyle = '#fff'; g.fillText(combo, cx, y - 78);
    }
    jAge += dt;
    if (jAge < 0.55) {
      g.font = '900 ' + Math.round((C.phone ? 36 : 52) * (1 + 0.6 * Math.max(0, 1 - jAge * 10))) + 'px "Torus Pro", sans-serif';
      g.globalAlpha = Math.min(1, (0.55 - jAge) * 5); g.lineWidth = 8; g.strokeStyle = '#07090c';
      g.strokeText(jText, cx, y); g.fillStyle = jCol; g.fillText(jText, cx, y); g.globalAlpha = 1;
    }
    g.font = '700 ' + (C.phone ? 20 : 30) + 'px "Maple Mono", monospace'; g.fillStyle = '#fff';
    g.fillText(pad(Math.round(shownScore)) + '  ' + (acc ? sum / acc * 100 : 100).toFixed(2) + '%' + (auto ? '  AUTO' : ''), cx, 88);
    var bw = Math.min(W * 0.8, half * 2), bx = cx - bw / 2;  // HP bar
    g.fillStyle = '#1b222b'; g.fillRect(bx, 112, bw, 10);
    g.fillStyle = hp > 0.3 ? C.COL.lime : C.COL.red; g.fillRect(bx, 112, bw * hp, 10);
    g.fillStyle = C.COL.pink; g.fillRect(bx, 125, bw * Math.max(0, Math.min(1, t / chartEnd)), 3);
    if (t < 0) {
      var left = Math.ceil(-t / SPB), k = 1 - (-t / SPB - Math.floor(-t / SPB));
      if (left !== lastCount) { lastCount = left; C.sfx('tick'); }
      g.font = '900 ' + Math.round(H * 0.3 * (1.35 - 0.35 * k)) + 'px "Torus Pro", sans-serif';
      g.lineWidth = 14; g.strokeStyle = '#07090c'; g.strokeText(Math.min(4, left), cx, H * 0.42);
      g.fillStyle = COLS[Math.max(0, 4 - left) % 4]; g.fillText(Math.min(4, left), cx, H * 0.42);
    }
  }

  function resize() {
    if (!cv) return;
    W = cv.width = C.w || window.innerWidth; H = cv.height = C.h || window.innerHeight;
    cx = W / 2; hy = H * 0.2; hitY = H - (C.phone ? 200 : 175); half = Math.min(W * 0.46, 330);
    g.textAlign = 'center'; g.textBaseline = 'middle';
  }

  /* ---------- input ---------- */
  function typing(e) {
    var el = e.target; return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ''));
  }
  var prevKey = '';
  window.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase(), l = KEYS.indexOf(k), before = prevKey;
    if (!e.repeat) prevKey = k;
    if (l < 0 || !visible || C.reduced || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    if (mode === 'play') { e.preventDefault(); if (!e.repeat) press(l); }
    else if (mode === 'idle' && !e.repeat && before !== 'u') start(false);   // "clau-d-e" must not start a run
  });
  window.addEventListener('keyup', function (e) {
    var l = KEYS.indexOf((e.key || '').toLowerCase()); if (l >= 0) release(l);
  });
  window.addEventListener('blur', function () { for (var i = 0; i < 4; i++) if (held[i]) release(i); });
  function up(e) { var l = pointers[e.pointerId]; if (l !== undefined) { delete pointers[e.pointerId]; release(l); } }

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function button(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }

  function mount(stage) {
    stageEl = stage; stage.classList.add('cldf-stage4k');
    var foot = el('div', 'cldf-stage4k-foot');
    document.querySelectorAll('body > .site-canvas > .site-footer > span').forEach(function (s) {
      var c = s.cloneNode(true); c.removeAttribute('id');
      c.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
      foot.appendChild(c);
    });
    var top = el('a', '', 'Back to top'); top.href = '#';
    top.addEventListener('click', function (e) { e.preventDefault(); C.scrollTo('hero'); });
    foot.appendChild(top);
    if (C.reduced) { stage.classList.add('cldf-stage4k-still'); stage.appendChild(el('h2', '', 'Final stage')); stage.appendChild(foot); return; }

    cv = el('canvas', 'cldf-stage4k-cv'); g = cv.getContext('2d'); stage.appendChild(cv);
    ui = el('div', 'cldf-stage4k-idle');
    ui.appendChild(el('div', 'cldf-stage4k-press', 'PRESS'));
    var keys = el('div', 'cldf-stage4k-keys');
    KEYS.forEach(function (k, i) { var s = el('span', '', k.toUpperCase()); s.style.background = COLS[i]; keys.appendChild(s); });
    ui.appendChild(keys);
    ui.appendChild(button('cldf-stage4k-go', 'START', function () { start(false); }));
    ui.appendChild(button('cldf-stage4k-auto', 'watch autoplay', function () { start(true); }));
    stage.appendChild(ui);

    results = el('div', 'cldf-stage4k-res');
    results.innerHTML = '<div class="cldf-stage4k-grade"></div><div class="cldf-stage4k-info"><div class="cldf-stage4k-kind"></div><div class="cldf-stage4k-score"></div>' +
      '<dl><dt>PERFECT</dt><dd data-k="perfect"></dd><dt>GREAT</dt><dd data-k="great"></dd><dt>OK</dt><dd data-k="ok"></dd><dt>MISS</dt><dd data-k="miss"></dd>' +
      '<dt>ACCURACY</dt><dd class="cldf-stage4k-acc"></dd><dt>MAX COMBO</dt><dd class="cldf-stage4k-max"></dd></dl><div class="cldf-stage4k-btns"></div></div>';
    var bt = results.querySelector('.cldf-stage4k-btns');
    bt.appendChild(button('cldf-stage4k-go', 'AGAIN', function () { start(false); }));
    bt.appendChild(button('cldf-stage4k-auto', 'watch autoplay', function () { start(true); }));
    stage.appendChild(results);
    fcEl = el('div', 'cldf-stage4k-fc'); stage.appendChild(fcEl); stage.appendChild(foot);

    cv.addEventListener('pointerdown', function (e) {
      if (mode !== 'play') return;
      var l = Math.floor((e.offsetX - (cx - half)) / (half / 2));
      if (l < 0 || l > 3) return;
      pointers[e.pointerId] = l; press(l);
    });
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    C.on('resize', resize); C.on('exit', stop); C.on('rewind', stop);
    resize(); view();
  }

  function frame(s) {
    if (C.reduced || !g) return;
    if (W !== C.w && C.w) resize();
    var dt = (s && s.dt) || C.dt || 0.016;
    frameNow = performance.now();
    if (mode === 'play') { songT = (C.beat - startBeat) * SPB; step(); }
    drawWorld(); drawField(dt); drawFx(dt);
  }

  C.section({
    id: 'stage', src: null, label: 'Final stage', color: 'pink', vh: 1, mount: mount, frame: frame,
    show: function () { visible = true; }, hide: function () { visible = false; if (mode !== 'idle' && !C.reduced) stop(); }
  });
  window.__cldfStage = {
    start: start,
    state: function () { return { mode: mode, auto: auto, t: songT, combo: combo, counts: res, notes: chart.length, judgements: total, accuracy: sum / total }; }
  };
})();
