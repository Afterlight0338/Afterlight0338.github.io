/* claudify: cursor, hit bursts, combo counter, overdrive, the "claude" secret */
(function () {
  'use strict';
  var C = window.CLDF;
  if (!C || !C.on) return;
  var TAU = Math.PI * 2;
  var COL = C.COL || { blue: '#66ccff', purple: '#8c66ff', lime: '#b2ff66', pink: '#ff66aa', yellow: '#ffcc22', red: '#ff6666' };
  var CYC = [COL.blue, COL.pink, COL.yellow, COL.lime, COL.purple];
  var fine = !!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches);
  var KIND = {
    perfect: ['PERFECT', COL.blue], great: ['GREAT', COL.lime],
    ok: ['OK', COL.yellow], miss: ['MISS', COL.red]
  };

  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function el(cls, tag) { var e = document.createElement(tag || 'div'); e.className = cls; return e; }

  // ---- sprites ----
  function glow(col, core) {
    var c = cv(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    if (core) { r.addColorStop(0, '#fff'); r.addColorStop(.18, '#fff'); }
    r.addColorStop(core ? .3 : 0, col); r.addColorStop(core ? .5 : .35, col + '66'); r.addColorStop(1, col + '00');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c;
  }
  var RAYS = [1, .82, .95, .76, 1, .88, .8, .98, .84, .93, .78, .96];
  function spark(size) {
    var c = cv(size, size), g = c.getContext('2d'), R = size * .47;
    g.translate(size / 2, size / 2); g.strokeStyle = g.fillStyle = '#d97757'; g.lineCap = 'round';
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * TAU + (i % 3 - 1) * .07, l = R * RAYS[i];
      g.lineWidth = size * (.058 + (i % 4) * .006);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke();
    }
    g.beginPath(); g.arc(0, 0, size * .1, 0, TAU); g.fill();
    return c;
  }
  var trailS = CYC.map(function (c) { return glow(c, true); });
  var miniS = spark(128), textS = {}, glowS = {}, edgeS = [];
  function sprites() {
    Object.keys(KIND).forEach(function (k) {
      var c = cv(420, 90), g = c.getContext('2d');
      g.font = '900 64px "Torus Pro", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = '#07090c'; g.strokeText(KIND[k][0], 210, 46);
      g.fillStyle = KIND[k][1]; g.fillText(KIND[k][0], 210, 46);
      textS[k] = c; glowS[k] = glowS[k] || glow(KIND[k][1], false);
    });
  }
  sprites();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sprites, function () {});
  CYC.forEach(function (c) {
    var e = cv(64, 4), g = e.getContext('2d'), l = g.createLinearGradient(0, 0, 64, 0);
    l.addColorStop(0, c); l.addColorStop(.18, c + '88'); l.addColorStop(1, c + '00');
    g.fillStyle = l; g.fillRect(0, 0, 64, 4); edgeS.push(e);
  });

  // ---- DOM ----
  var fx = cv(1, 1); fx.id = 'cldf-fx'; fx.className = 'cldf-layer'; fx.hidden = true;
  fx.setAttribute('aria-hidden', 'true');
  var X = fx.getContext('2d'), W = 1, H = 1;
  var box = el('cldf-cur-combo'); box.hidden = true;
  var ghost = el('cldf-cur-combo-g', 'span'), num = el('cldf-cur-combo-n', 'span'), bar = el('cldf-cur-combo-bar'), fill = document.createElement('i');
  ghost.setAttribute('aria-hidden', 'true');
  bar.appendChild(fill); box.appendChild(ghost); box.appendChild(num); box.appendChild(bar);
  num.textContent = ghost.textContent = '0x';
  document.body.appendChild(fx); document.body.appendChild(box);

  var live = false, rooted = false, lastHit = 0, odEnd = 0, now = 0;

  function size() { W = fx.width = window.innerWidth; H = fx.height = window.innerHeight; }
  function enter() {
    live = true; size(); wire();
    fx.hidden = false; box.hidden = false;
    if (C.root) C.root.classList.toggle('cldf-nocur', fine && !C.reduced);
    setNum(C.combo || 0);
  }
  function exit() {
    live = false; fx.hidden = true; box.hidden = true; odEnd = 0; box.classList.remove('cldf-od');
    if (C.root) C.root.classList.remove('cldf-nocur');
    tn = 0; lx = ly0 = null; bursts.forEach(function (b) { b.t = 9; });
    endSecret();
  }

  // ---- interactions ----
  function hit(x, y, k) { if (C.hit) C.hit(x, y, k); }
  function wire() {
    if (rooted || !C.root) return;
    rooted = true;
    var seen = new WeakMap();
    C.root.addEventListener('click', function (e) {
      if (!live || performance.now() - lastHit < 60) return;
      var x = e.clientX, y = e.clientY;
      if (!x && !y) { x = C.mouse.x; y = C.mouse.y; }
      hit(x, y, 'perfect');
    });
    C.root.addEventListener('pointerover', function (e) {
      if (!live || e.pointerType === 'touch' || !e.target.closest) return;
      var a = e.target.closest('a,button,[role="button"]'), n = performance.now();
      if (!a || n - (seen.get(a) || -9999) < 4000) return;
      seen.set(a, n); hit(e.clientX, e.clientY, 'great');
    });
  }

  // ---- combo counter ----
  var shown = -1;
  function setNum(n) {
    if (n === shown) return;
    shown = n; num.textContent = n + 'x';
    box.style.color = n >= 75 ? COL.pink : n >= 50 ? COL.yellow : n >= 25 ? COL.blue : '#ffffff';
    if (!odEnd) fill.style.transform = 'scaleX(' + (n % 100) / 100 + ')';
  }
  C.on('combo', function (d) {
    var n = d && d.n != null ? d.n : C.combo || 0, up = n > shown;
    setNum(n);
    if (C.reduced || !live || !up) return;
    ghost.textContent = n + 'x';
    var big = n % 25 === 0 ? 1.7 : 1.22;
    num.animate([{ transform: 'scale(' + big + ')' }, { transform: 'scale(1)' }], { duration: 180, easing: 'cubic-bezier(.1,.8,.2,1)' });
    ghost.animate([{ transform: 'scale(1.1)', opacity: .6 }, { transform: 'scale(' + (big + .7) + ')', opacity: 0 }], { duration: 330, easing: 'ease-out' });
  });
  C.on('break', function () {
    if (C.reduced || !live) { setNum(0); return; }
    ghost.textContent = Math.max(shown, 0) + 'x';
    setNum(0);
    ghost.animate([{ transform: 'none', opacity: 1, color: COL.red }, { transform: 'translate(30px,-40px) rotate(8deg)', opacity: 1, color: COL.red, offset: .25 }, { transform: 'translate(90px,60vh) rotate(75deg)', opacity: 0, color: COL.red }], { duration: 900, easing: 'ease-in' });
  });

  // ---- bursts ----
  var bursts = [], bi = 0;
  for (var i = 0; i < 28; i++) bursts.push({ t: 9, x: 0, y: 0, k: 'perfect', s: 0 });
  C.on('hit', function (d) {
    lastHit = performance.now();
    if (!d || !live || C.reduced) return;
    var b = bursts[bi++ % bursts.length];
    b.t = 0; b.k = KIND[d.kind] ? d.kind : 'perfect'; b.s = Math.random() * 9;
    b.x = d.x != null ? d.x : C.mouse.x; b.y = d.y != null ? d.y : C.mouse.y;
  });
  function drawBursts(dt) {
    var n = C.phone ? 6 : 16, od = C.over || 0;
    for (var i = 0; i < bursts.length; i++) {
      var b = bursts[i]; if (b.t > .8) continue;
      b.t += dt;
      var p = Math.min(1, b.t / .5), o = 1 - Math.pow(1 - p, 4), a = 1 - p, R = (95 + od * 70) * o, miss = b.k === 'miss';
      X.globalCompositeOperation = 'lighter';
      if (p < 1) {
        var gs = 70 + R * 1.6;
        X.globalAlpha = a * .6; X.drawImage(glowS[b.k], b.x - gs, b.y - gs, gs * 2, gs * 2);
        if (!miss) {
          X.globalAlpha = a; X.strokeStyle = '#fff'; X.lineWidth = 1 + 13 * a;
          if (S) { var q = R * 1.3; X.drawImage(miniS, b.x - q, b.y - q, q * 2, q * 2); }
          else { X.beginPath(); X.arc(b.x, b.y, 18 + R, 0, TAU); X.stroke(); }
          X.strokeStyle = KIND[b.k][1]; X.lineWidth = 5 * a + .5;
          X.beginPath();
          for (var j = 0; j < n; j++) {
            var an = b.s + j * 2.399, sp = (.7 + (j * 7 % 10) / 9) * (130 + od * 130), d0 = sp * o, d1 = sp * Math.max(0, o - .22 * a - .04);
            X.moveTo(b.x + Math.cos(an) * d0, b.y + Math.sin(an) * d0 + p * p * 40);
            X.lineTo(b.x + Math.cos(an) * d1, b.y + Math.sin(an) * d1 + p * p * 40);
          }
          X.stroke();
        }
      }
      X.globalCompositeOperation = 'source-over';
      var tp = b.t / .8, sc = (.42 + .5 * Math.pow(Math.max(0, 1 - b.t / .13), 2)) * (1 + tp * .12);
      X.globalAlpha = Math.max(0, Math.min(1, (1 - tp) * 2.2));
      X.drawImage(textS[b.k], b.x - 210 * sc, b.y - 58 - 45 * sc + (miss ? tp * tp * 70 : -tp * 18), 420 * sc, 90 * sc);
    }
  }

  // ---- trail + cursor (ring buffer of evenly spaced stamps) ----
  var TN = 140, tx = new Float32Array(TN), ty = new Float32Array(TN), tb = new Float32Array(TN), tn = 0, th = 0, lx = null, ly = 0, press = 0;
  function drawCursor(dt) {
    var m = C.mouse, od = C.over || 0; if (!m) return;
    if (lx === null) { lx = m.x; ly = m.y; }
    var dx = m.x - lx, dy = m.y - ly, d = Math.hypot(dx, dy), n = Math.min(40, Math.ceil(d / 6));
    for (var i = 1; i <= n; i++) {
      tx[th] = lx + dx * i / n; ty[th] = ly + dy * i / n; tb[th] = now; th = (th + 1) % TN; if (tn < TN) tn++;
    }
    lx = m.x; ly = m.y;
    var life = .3 + od * .25, ci = Math.floor((C.beat || 0) / 2);
    X.globalCompositeOperation = 'lighter';
    for (var k = tn; k > 0; k--) {
      var q = (th - k + TN) % TN, a = 1 - (now - tb[q]) / life;
      if (a <= 0) continue;
      var r = (15 + od * 18) * (.35 + a * .65);
      X.globalAlpha = a * a * (.55 - od * .2);
      X.drawImage(trailS[(ci + (k >> 4)) % 5], tx[q] - r, ty[q] - r, r * 2, r * 2);
    }
    press += ((m.down ? 1 : 0) - press) * Math.min(1, dt * 22);
    var R = 15 * (1 + press * .4 + (C.pulse || 0) * .12 + od * .5);
    X.globalAlpha = .75; X.drawImage(trailS[ci % 5], m.x - R * 2, m.y - R * 2, R * 4, R * 4);
    X.globalCompositeOperation = 'source-over'; X.globalAlpha = 1;
    if (S) { X.drawImage(miniS, m.x - R * 1.6, m.y - R * 1.6, R * 3.2, R * 3.2); }
    else {
      X.lineWidth = 6; X.strokeStyle = '#07090c'; X.beginPath(); X.arc(m.x, m.y, R, 0, TAU); X.stroke();
      X.lineWidth = 3.5; X.strokeStyle = '#fff'; X.stroke();
    }
    X.fillStyle = '#fff'; X.beginPath(); X.arc(m.x, m.y, 4.5, 0, TAU); X.fill();
  }

  // ---- overdrive ----
  C.on('overdrive', function (d) {
    var on = !!(d && d.on);
    box.classList.toggle('cldf-od', on);
    odEnd = on ? now + 20 : 0;
    if (!on) { fill.style.transform = 'scaleX(' + (Math.max(0, shown) % 100) / 100 + ')'; return; }
    if (C.reduced || !live) return;
    var w = el('cldf-cur-banner'); w.setAttribute('aria-hidden', 'true');
    [['OVERDRIVE', COL.yellow, 34, 0], ['100 COMBO  '.repeat(14), COL.pink, 24, 90], ['OVERDRIVE  '.repeat(14), COL.blue, 72, 150]].forEach(function (s, i) {
      var e = el('cldf-cur-slab' + (i ? ' cldf-cur-slab-thin' : '')), dir = i % 2 ? 1 : -1;
      e.textContent = s[0]; e.style.background = s[1]; e.style.top = s[2] + 'vh'; w.appendChild(e);
      function tr(v) { return 'translateX(' + v * dir + 'vw) rotate(-7deg)'; }
      e.animate([{ transform: tr(140), easing: 'cubic-bezier(.05,.9,.1,1)' }, { transform: tr(3), offset: .22 }, { transform: tr(-3), offset: .78, easing: 'cubic-bezier(.9,0,.9,.2)' }, { transform: tr(-140) }], { duration: 1900, delay: s[3], fill: 'both' });
    });
    document.body.appendChild(w);
    setTimeout(function () { w.remove(); }, 2300);
    if (C.shake) C.shake(26);
    if (C.sfx) C.sfx('boom');
  });
  function drawOver() {
    var o = C.over || 0; if (o < .01) return;
    X.globalCompositeOperation = 'lighter';
    var cb = (C.beat || 0) / 4, a = Math.floor(cb), f = cb - a, w = (70 + 40 * (C.pulse || 0)) * o;
    for (var k = 0; k < 2; k++) {
      var s = edgeS[(a + k) % 5]; X.globalAlpha = o * (k ? f : 1 - f) * .8;
      X.drawImage(s, 0, 0, w, H);
      X.setTransform(-1, 0, 0, 1, W, 0); X.drawImage(s, 0, 0, w, H);
      X.setTransform(0, 1, 1, 0, 0, 0); X.drawImage(s, 0, 0, w, W);
      X.setTransform(0, -1, 1, 0, 0, H); X.drawImage(s, 0, 0, w, W);
      X.setTransform(1, 0, 0, 1, 0, 0);
    }
    var n = C.phone ? 18 : 54, R = Math.hypot(W, H) / 2;
    X.globalAlpha = .5 * o; X.fillStyle = CYC[a % 5]; X.beginPath();
    for (var i = 0; i < n; i++) {
      var u = (now * 1.7 + i * .618) % 1, an = i * 2.399 + Math.floor(now * 1.7 + i * .618) * 1.3;
      var c = Math.cos(an), si = Math.sin(an), r0 = R * (.66 + u * .3), r1 = R * 1.1, t = 3 + (i % 4) * 2.5;
      X.moveTo(W / 2 + c * r0, H / 2 + si * r0);
      X.lineTo(W / 2 + c * r1 - si * t, H / 2 + si * r1 + c * t);
      X.lineTo(W / 2 + c * r1 + si * t, H / 2 + si * r1 - c * t);
    }
    X.fill();
  }

  // ---- the secret ----
  var S = null, WORDS = ['Clauding', 'Vibing', 'Overthinking', 'Hitsounding', 'Snapping to 1/16'];
  function endSecret() { if (!S) return; S.els.forEach(function (e) { e.remove(); }); S = null; }
  function secret() {
    if (S) return;
    var sun = spark(720), st = el('cldf-cur-status');
    sun.className = 'cldf-cur-sun'; sun.setAttribute('aria-hidden', 'true');
    st.textContent = WORDS[0] + '...';
    document.body.appendChild(sun); document.body.appendChild(st);
    var s = S = { t: 0, w: 0, els: [sun, st], st: st, b: [], out: 0 };
    if (C.reduced || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      sun.style.transform = 'translateY(-105vmin)';
      s.still = true;
      setTimeout(function () { if (S === s) endSecret(); }, 4000); return;
    }
    sun.animate([{ transform: 'translateY(0) rotate(0deg)' }, { transform: 'translateY(-85vh) rotate(50deg)', offset: .75, easing: 'ease-in' }, { transform: 'translateY(10vh) rotate(90deg)' }], { duration: 9000, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'both' });
    if (live) {
      var n = C.phone ? 22 : 60;
      for (var i = 0; i < n; i++) s.b.push({ x: Math.random() * W, y: -60 - Math.random() * H * .9, vx: (Math.random() - .5) * 520, vy: 220 + Math.random() * 260, r: 20 + Math.random() * 24, a: Math.random() * TAU, w: (Math.random() - .5) * 5 });
      if (C.sfx) C.sfx('whoosh');
    } else {
      // normal page: core's loop is not running, so the rain is plain WAAPI
      var iw = window.innerWidth, ih = window.innerHeight;
      for (var j = 0; j < 40; j++) {
        var q = 40 + Math.random() * 48, e = cv(128, 128), x = Math.random() * (iw - q), x2 = Math.random() * (iw - q), x3 = Math.random() * (iw - q);
        e.getContext('2d').drawImage(miniS, 0, 0); e.className = 'cldf-cur-mini'; e.style.width = e.style.height = q + 'px'; e.setAttribute('aria-hidden', 'true');
        document.body.appendChild(e); s.els.push(e);
        var fl = ih - q, T = function (a, b, r) { return 'translate(' + a + 'px,' + b + 'px) rotate(' + r + 'deg)'; };
        e.animate([{ transform: T(x, -q, 0), easing: 'ease-in' }, { transform: T((x + x2) / 2, fl, 200), easing: 'ease-out' }, { transform: T(x2, ih * (.2 + Math.random() * .3), 400), easing: 'ease-in' }, { transform: T((x2 + x3) / 2, fl, 600), easing: 'ease-out' }, { transform: T(x3, ih * .5, 800), easing: 'ease-in' }, { transform: T(iw / 2, ih / 2, 1000) + ' scale(0)' }], { duration: 7000, delay: Math.random() * 1500, fill: 'both' });
      }
      WORDS.forEach(function (w, k) { setTimeout(function () { if (S === s) st.textContent = w + '...'; }, k * 1700); });
      setTimeout(function () { if (S === s) endSecret(); }, 8800);
    }
  }
  function drawSecret(dt) {
    if (!S || S.still || !S.b.length) return;
    var s = S, b = s.b, n = b.length, i, j, p, q, home = s.t > 7.2;
    s.t += dt;
    var w = Math.floor(s.t / 1.5) % WORDS.length;
    if (w !== s.w) { s.w = w; s.st.textContent = WORDS[w] + '...'; }
    var m = C.mouse, mx = fine ? m.x : W / 2, my = fine ? m.y : H / 2;
    X.globalCompositeOperation = 'source-over'; X.globalAlpha = 1;
    for (i = 0; i < n; i++) {
      p = b[i];
      if (home) {
        var k = Math.min(1, dt * (3 + (s.t - 7.2) * 16)); p.x += (mx - p.x) * k; p.y += (my - p.y) * k; p.a += dt * 14;
      } else {
        p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt;
        if (p.x < p.r && p.vx < 0 || p.x > W - p.r && p.vx > 0) p.vx = -p.vx;
        if (p.y > H - p.r && p.vy > 0 || p.y < p.r && p.vy < 0 && s.t > 1) p.vy = -p.vy;
        // ponytail: O(n^2) pairs, 60 sparks = 1770 checks, fine
        for (j = i + 1; j < n; j++) {
          q = b[j]; var dx = q.x - p.x, dy = q.y - p.y, R = (p.r + q.r) * .85, d2 = dx * dx + dy * dy;
          if (d2 < R * R && d2 > .01) {
            var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, v = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
            if (v > 0) { p.vx -= v * nx; p.vy -= v * ny; q.vx += v * nx; q.vy += v * ny; }
          }
        }
      }
      var z = p.r * (1 + (C.pulse || 0) * .4), c = Math.cos(p.a), si = Math.sin(p.a);
      X.setTransform(c, si, -si, c, p.x, p.y); X.drawImage(miniS, -z, -z, z * 2, z * 2);
    }
    X.setTransform(1, 0, 0, 1, 0, 0);
    if (s.t > 7.95) {
      endSecret();
      if (C.shake) C.shake(20);
      if (C.sfx) C.sfx('boom');
      for (i = 0; i < 10; i++) setTimeout(function (k) {
        if (live) hit(mx + Math.cos(k * 2.4) * k * 16, my + Math.sin(k * 2.4) * k * 16, 'perfect');
      }, i * 55, i);
    }
  }
  window.__cldfSecret = secret;
  var typed = '';
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (e.ctrlKey || e.metaKey || e.altKey || !e.key || e.key.length !== 1) return;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return;
    typed = (typed + e.key.toLowerCase()).slice(-6);
    if (typed === 'claude') { typed = ''; secret(); }
  }, true);
  var taps = 0, tapT = 0;
  box.addEventListener('click', function () {
    var n = performance.now(); taps = n - tapT < 900 ? taps + 1 : 1; tapT = n;
    if (taps >= 6) { taps = 0; secret(); }
  });

  // ---- frame ----
  var scrolled = 0, ly0 = null;
  C.on('frame', function (f) {
    if (!live) return;
    var dt = f && f.dt != null ? f.dt : C.dt || .016; now += dt;
    if (odEnd) fill.style.transform = 'scaleX(' + Math.max(0, (odEnd - now) / 20).toFixed(3) + ')';
    if (C.reduced) return;
    var y = C.scroll ? C.scroll.y : 0;
    if (ly0 !== null) scrolled += Math.min(Math.abs(y - ly0), H);
    ly0 = y;
    if (scrolled >= H) { scrolled = 0; hit(fine ? C.mouse.x : W / 2, fine ? C.mouse.y : H * .4, 'great'); }
    X.setTransform(1, 0, 0, 1, 0, 0); X.globalAlpha = 1; X.clearRect(0, 0, W, H);
    drawOver(); drawSecret(dt); drawBursts(dt); if (fine) drawCursor(dt);
  });
  C.on('resize', function () { if (live) size(); });
  // shown at 'assemble', not 'enter': the old page is still on top until then
  C.on('assemble', function () { if (!live) enter(); });
  C.on('rewind', exit);
  C.on('exit', exit);
})();
