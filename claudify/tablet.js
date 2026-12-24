(function () {
  'use strict';
  var C = window.CLDF;
  if (!C || !C.section) return;
  var TAU = Math.PI * 2, TW = 216.48, TH = 137, AW = 67.67, AH = 39.39;
  var cv, g, W = 0, H = 0, cols = [], px = 0, py = 0, seen = false;
  var trail = [], burns = [], sparks = [], P = { x: 0, y: 0, k: 1 }, cam = {}, lastBeat = -1;

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    e.className = cls;
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function track(e) {
    var p = e.touches ? e.touches[0] : e;
    if (p) { px = p.clientX; py = p.clientY; seen = true; }
  }
  function measure() {
    if (!g) return;
    W = cv.width = C.w || innerWidth; H = cv.height = C.h || innerHeight;
    cols.forEach(function (c) { c.over = Math.max(0, c.inner.offsetHeight - c.box.clientHeight); });
  }
  // tablet-plane millimetres (z up) to screen
  function proj(x, y, z) {
    var a = x * cam.cz - y * cam.sz, b = x * cam.sz + y * cam.cz;
    var b2 = b * cam.cx - z * cam.sx, d = b * cam.sx + z * cam.cx;
    var a2 = a * cam.cy + d * cam.sy, d2 = d * cam.cy - a * cam.sy;
    var k = 520 / (520 - d2);
    P.x = cam.ox + a2 * k * cam.s; P.y = cam.oy + b2 * k * cam.s; P.k = k * cam.s;
    return P;
  }
  function quad(x0, y0, x1, y1, z) {
    g.beginPath();
    proj(x0, y0, z); g.moveTo(P.x, P.y); proj(x1, y0, z); g.lineTo(P.x, P.y);
    proj(x1, y1, z); g.lineTo(P.x, P.y); proj(x0, y1, z); g.lineTo(P.x, P.y);
    g.closePath();
  }
  function ringAt(u, v, r) {
    proj((u - 0.5) * AW, (v - 0.5) * AH, 1);
    var x = P.x, y = P.y, k = P.k;
    g.beginPath(); g.ellipse(x, y, r * k, r * k * cam.cx, 0, 0, TAU);
  }

  function table(src, rows, parent) {
    var t = el('table', 'cldf-tb-table', parent);
    var l = src.getAttribute('aria-label');
    if (l) t.setAttribute('aria-label', l);
    var b = el('tbody', '', t);
    rows.forEach(function (r) { b.appendChild(r.cloneNode(true)); });
  }

  function mount(stage, src) {
    stage.classList.add('cldf-tb');
    if (C.reduced) stage.classList.add('cldf-tb-flat');
    else { cv = el('canvas', 'cldf-tb-cv', stage); g = cv.getContext('2d'); }
    var root = src && src.querySelector('.peripherals');
    var h = root && root.querySelector('h3');
    el('h2', 'cldf-tb-title', stage, h ? h.textContent : 'Peripherals');
    var tabs = root ? root.querySelectorAll('.spec-table') : [];
    var wrap = el('div', 'cldf-tb-wrap', stage);
    ['l', 'r'].forEach(function (side) {
      var box = el('div', 'cldf-tb-col cldf-tb-' + side, wrap);
      cols.push({ box: box, inner: el('div', 'cldf-tb-inner', box), over: 0 });
    });
    if (tabs[0]) {
      var rows = Array.prototype.slice.call(tabs[0].querySelectorAll('tr'));
      table(tabs[0], rows.slice(0, 6), cols[0].inner);
      if (rows.length > 6) table(tabs[0], rows.slice(6), cols[1].inner);
    }
    if (tabs[1]) table(tabs[1], Array.prototype.slice.call(tabs[1].querySelectorAll('tr')), cols[1].inner);
    if (C.reduced) {
      var f = el('div', 'cldf-tb-flatpad', stage);
      el('span', '', f, '216 × 137 mm');
      el('div', '', f, '67.67 × 39.39 mm');
    }
    var cap = root && root.querySelector('figcaption');
    if (cap) el('p', 'cldf-tb-cap', stage, cap.textContent);
    if (C.reduced) return;

    C.root.addEventListener('pointermove', track, { passive: true });
    C.root.addEventListener('touchmove', track, { passive: true });
    C.root.addEventListener('pointerdown', track, { passive: true });
    stage.addEventListener('click', function (e) {
      if (e.target.closest('a,button')) return;
      track(e);
      if (burns.length > 24) burns.shift();
      burns.push({ u: px / W, v: py / H, l: 1 });
      spray(24);
      C.hit(px, py, 'perfect');
    });
    measure();
    C.on('resize', measure);
    C.on('enter', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  }

  var cxs = 0, cys = 0;
  function spray(n) {
    n = Math.round(n * (C.q || 1));
    while (n-- > 0 && sparks.length < 220) {
      var a = -Math.PI * Math.random(), v = 120 + Math.random() * 480;
      sparks.push({ x: cxs, y: cys, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1 });
    }
  }

  function frame(s) {
    if (C.reduced || !g) return;
    var i, k, pu = C.pulse || 0, ov = C.over || 0, narrow = W < 900;
    for (i = 0; i < cols.length; i++) if (cols[i].over || cols[i].y) {
      cols[i].y = cols[i].over * Math.min(1, Math.max(0, (s.p - 0.1) / 0.8));
      cols[i].inner.style.transform = 'translateY(' + -cols[i].y.toFixed(1) + 'px)';
    }
    var x = seen ? px : W * (0.5 + 0.42 * Math.sin(s.t * 1.7)), y = seen ? py : H * (0.5 + 0.42 * Math.sin(s.t * 2.6 + 1));
    var u = Math.min(1, Math.max(0, x / W)), v = Math.min(1, Math.max(0, y / H));

    var out = 1 - s.inn, m = C.mouse || {}, rx = 0.86 + out * 0.6 - s.p * 0.2, ry = (m.nx || 0) * 0.1, rz = -0.1 + out * 2.4 + s.p * 0.2;
    cam.cx = Math.cos(rx); cam.sx = Math.sin(rx); cam.cy = Math.cos(ry); cam.sy = Math.sin(ry); cam.cz = Math.cos(rz); cam.sz = Math.sin(rz);
    cam.s = (narrow ? W * 0.9 : Math.min(W * 0.52, H * 1.1)) / TW * (1 + s.p * 0.35 + pu * 0.012) * (1 - out * 0.4);
    cam.ox = W / 2; cam.oy = (narrow ? H * 0.27 : H * 0.53) + out * H * 0.3;

    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.clearRect(0, 0, W, H);
    // beat shockwaves on the floor
    g.lineWidth = 3;
    for (i = 0; i < 5; i++) {
      var q = (i + (C.phase || 0)) / 5;
      g.globalAlpha = (1 - q) * 0.5; g.strokeStyle = i % 2 ? '#8c66ff' : '#b2ff66';
      var gr = 1 + q * 1.5;
      quad(-TW / 2 * gr, -TH / 2 * gr, TW / 2 * gr, TH / 2 * gr, -14); g.stroke();
    }
    g.globalAlpha = 1;
    // slab
    for (i = -9; i <= 0; i += 3) {
      quad(-TW / 2, -TH / 2, TW / 2, TH / 2, i);
      g.fillStyle = i ? '#05070a' : '#141a22'; g.fill();
      g.strokeStyle = i ? '#3c4a5a' : '#dfe9f3'; g.lineWidth = i ? 2 : 4; g.stroke();
    }
    g.strokeStyle = 'rgba(102,204,255,.2)'; g.lineWidth = 1; g.beginPath();
    for (i = -5; i <= 5; i++) { proj(i * 20, -TH / 2, 0); g.moveTo(P.x, P.y); proj(i * 20, TH / 2, 0); g.lineTo(P.x, P.y); }
    for (i = -3; i <= 3; i++) { proj(-TW / 2, i * 20, 0); g.moveTo(P.x, P.y); proj(TW / 2, i * 20, 0); g.lineTo(P.x, P.y); }
    g.stroke();
    quad(-AW / 2, -AH / 2, AW / 2, AH / 2, 1);
    g.fillStyle = '#04120a'; g.fill(); g.strokeStyle = '#b2ff66'; g.lineWidth = 4 + pu * 4; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var fs = narrow ? 15 : 20;
    g.font = '700 ' + fs + 'px "Maple Mono",monospace';
    proj(0, -TH / 2 + 14, 0); g.fillText('216 × 137 mm', P.x, P.y);
    g.fillStyle = '#b2ff66';
    proj(0, AH / 2 + 11, 0); g.fillText('67.67 × 39.39 mm', P.x, P.y);

    // burning trail
    trail.push(trail.length > 90 ? trail.shift() : {});
    k = trail[trail.length - 1]; k.u = u; k.v = v;
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    var ox = 0, oy = 0;
    for (i = 0; i < trail.length; i++) {
      proj((trail[i].u - 0.5) * AW, (trail[i].v - 0.5) * AH, 1);
      if (i) {
        var f = i / trail.length;
        g.globalAlpha = f * 0.4; g.strokeStyle = '#ff66aa'; g.lineWidth = 3 + f * 15;
        g.beginPath(); g.moveTo(ox, oy); g.lineTo(P.x, P.y); g.stroke();
        g.globalAlpha = f; g.strokeStyle = '#ffcc22'; g.lineWidth = 1 + f * 4; g.stroke();
      }
      ox = P.x; oy = P.y;
    }
    cxs = ox; cys = oy;
    for (i = burns.length - 1; i >= 0; i--) {
      k = burns[i]; k.l -= s.dt * 0.4;
      if (k.l <= 0) { burns.splice(i, 1); continue; }
      g.globalAlpha = k.l; g.strokeStyle = '#66ccff'; g.lineWidth = 4;
      ringAt(k.u, k.v, 4.5); g.stroke();
      g.globalAlpha = k.l * 0.4; g.fillStyle = '#ff66aa'; g.fill();
      if (k.l > 0.8) { g.globalAlpha = (k.l - 0.8) * 5; ringAt(k.u, k.v, 4.5 + (1 - k.l) * 90); g.stroke(); }
    }
    // laser
    var jit = 1 + pu * 0.9 + Math.random() * 0.25 + ov;
    g.beginPath(); g.moveTo(x, y); g.lineTo(cxs, cys);
    g.globalAlpha = 0.12; g.strokeStyle = '#ff66aa'; g.lineWidth = 44 * jit; g.stroke();
    g.globalAlpha = 0.35; g.lineWidth = 17 * jit; g.stroke();
    g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 5 * jit; g.stroke();
    g.fillStyle = '#ffcc22'; g.globalAlpha = 0.4; g.beginPath(); g.arc(cxs, cys, 22 * jit, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.globalAlpha = 1; g.beginPath(); g.arc(cxs, cys, 7 * jit, 0, TAU); g.fill();

    var bt = Math.floor(C.beat || 0);
    if (bt !== lastBeat) { lastBeat = bt; spray(26 + ov * 20); }
    spray(1);
    g.lineWidth = 3; g.strokeStyle = '#ffcc22';
    for (i = sparks.length - 1; i >= 0; i--) {
      k = sparks[i]; k.l -= s.dt * 1.9;
      if (k.l <= 0) { sparks[i] = sparks[sparks.length - 1]; sparks.pop(); continue; }
      k.vy += 1100 * s.dt; k.x += k.vx * s.dt; k.y += k.vy * s.dt;
      g.globalAlpha = k.l; g.beginPath(); g.moveTo(k.x, k.y); g.lineTo(k.x - k.vx * 0.03, k.y - k.vy * 0.03); g.stroke();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  C.section({ id: 'tablet', src: 'workstation', label: 'Peripherals', color: 'lime', vh: 1.8, mount: mount, frame: frame, show: measure });
})();
