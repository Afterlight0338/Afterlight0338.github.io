(function () {
  'use strict';
  var C = window.CLDF;
  if (!C || !C.section) return;

  var BODY = { purple: '#7a55c8', blue: '#2f6fd0', green: '#2f7a5c', white: '#e6eaf0', black: '#1c2027', gray: '#6d7683' };
  var KIND = ['machine', 'phone', 'tablet'];
  var KCOL = { machine: 'lime', phone: 'blue', tablet: 'pink' };
  var SPLIT = 0.74, DIE = 0.78, BOOM = 0.86, TAU = Math.PI * 2;
  var stage, back, front, bx, fx, layer, warn, hp, hpFill, bossWrap;
  var dead = [], boss = [], stars = [], col = [0.7, 1, 0.4], lastF = null, lastStep = 0, S = 1, travel = 0;

  function el(cls, parent, text) {
    var e = document.createElement('div');
    e.className = cls;
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function range(v, a, b) { return clamp((v - a) / (b - a)); }
  function out(v) { return 1 - Math.pow(1 - v, 3); }
  function vis(e, on) { if (e._on !== on) { e._on = on; e.style.visibility = on ? 'visible' : 'hidden'; } }

  function read(src) {
    var list = [];
    if (!src) return list;
    src.querySelectorAll('.timeline details').forEach(function (d) {
      var sum = d.querySelector('summary'), dt = d.querySelector('.timeline-date');
      if (!sum) return;
      var date = dt ? dt.textContent.trim() : '';
      var name = sum.textContent.replace(date, '').trim();
      var body = el('cldf-ws-body');
      Array.prototype.forEach.call(d.children, function (c) {
        if (c === sum) return;
        var n = c.cloneNode(true);
        n.className = c.tagName === 'TABLE' ? 'cldf-ws-table' : c.classList.contains('mono-dim') ? 'cldf-ws-spec' : 'cldf-ws-story';
        body.appendChild(n);
      });
      var kind = d.getAttribute('name');
      if (KIND.indexOf(kind) < 0) kind = 'machine';
      var spec = body.querySelector('.cldf-ws-spec'), m = spec && spec.textContent.match(/\b(purple|blue|green|white|black|gray)\b/);
      var chip = spec ? spec.textContent.split('·')[0].trim() : '';
      if (!chip) { var td = body.querySelectorAll('td')[1]; chip = td ? td.textContent : ''; }
      list.push({ date: date, name: name, body: body, kind: kind, chip: chip, color: m ? BODY[m[1]] : kind === 'machine' ? '#343a44' : '#465062', year: parseInt(date, 10) || 9999, now: /now/i.test(date) });
    });
    return list;
  }

  function slab(parent, w, h, d, r, color) {
    var g = el('cldf-ws-slab', parent);
    g.style.cssText = 'width:' + w + 'px;height:' + h + 'px;margin:' + (-h / 2) + 'px 0 0 ' + (-w / 2) + 'px';
    var n = Math.max(3, Math.round(d / 3));
    for (var i = 0; i <= n; i++) {
      var f = el(i === n ? 'cldf-ws-face' : 'cldf-ws-edge', g);
      f.style.cssText = 'background-color:' + color + ';border-radius:' + r + 'px;transform:translateZ(' + (-d / 2 + d * i / n) + 'px)';
    }
    return g;
  }
  function screen(g, o, i) {
    var s = el('cldf-ws-screen', g.lastChild);
    el('cldf-ws-ring', s);
    el('cldf-ws-num', s, String(i + 1));
    el('cldf-ws-chip', s, o.chip);
    s.style.setProperty('--k', C.COL[KCOL[o.kind]]);
  }
  function device(o, i) {
    var d = el('cldf-ws-dev', layer), g;
    if (o.kind === 'phone') { o.dw = 215; o.dh = 450; g = slab(d, 215, 450, 20, 24, o.color); screen(g, o, i); }
    else if (o.kind === 'tablet') { o.dw = 560; o.dh = 390; g = slab(d, 560, 390, 14, 20, o.color); screen(g, o, i); }
    else if (/optiplex/i.test(o.name)) {
      o.dw = 170; o.dh = 460;
      g = slab(d, 170, 460, 240, 4, o.color);
      g.classList.add('cldf-ws-tower');
      screen(g, o, i);
    } else {
      o.dw = 560; o.dh = 400;
      var lid = slab(d, 560, 350, 10, 12, o.color);
      lid.style.marginTop = '-260px';
      lid.style.transformOrigin = '50% 100%';
      lid.style.transform = 'rotateX(12deg)';
      screen(lid, o, i);
      var base = slab(d, 560, 370, 16, 12, o.color);
      base.style.marginTop = '90px';
      base.style.transformOrigin = '50% 0';
      base.style.transform = 'rotateX(84deg)';
      el('cldf-ws-keys', base.lastChild);
      o.laptop = true;
    }
    vis(d, false);
    o.dev = d;
  }
  function panel(o, parent, title) {
    var p = el('cldf-ws-panel', parent);
    p.style.setProperty('--k', C.COL[KCOL[o.kind]]);
    if (title) el('cldf-ws-pname', p, o.name);
    el('cldf-ws-date', p, o.date);
    p.appendChild(o.body);
    o.panel = p;
  }

  function resize() {
    if (!back) return;
    back.width = front.width = C.w || innerWidth;
    back.height = front.height = C.h || innerHeight;
    S = C.phone ? Math.min(C.w / 760, C.h / 1700) : Math.min(C.w / 1700, C.h / 960);
  }

  function mount(st, src) {
    stage = st;
    var all = read(src);
    var h2 = src && src.querySelector('.section-heading');
    if (C.reduced) {
      var flow = el('cldf-ws-flow', st);
      if (h2) el('cldf-ws-h', flow, h2.textContent);
      all.forEach(function (o) { panel(o, flow, true); });
      return;
    }
    st.classList.add('cldf-ws');
    back = document.createElement('canvas'); front = document.createElement('canvas');
    back.className = 'cldf-ws-cv'; front.className = 'cldf-ws-cv cldf-ws-front';
    back.setAttribute('aria-hidden', 'true'); front.setAttribute('aria-hidden', 'true');
    st.appendChild(back);
    bx = back.getContext('2d'); fx = front.getContext('2d');
    layer = el('cldf-ws-layer', st);
    layer.setAttribute('aria-hidden', 'true');
    all.forEach(function (o) { (o.now ? boss : dead).push(o); });
    dead.sort(function (a, b) { return a.year - b.year; });
    dead.forEach(function (o, i) {
      device(o, i);
      o.nameEl = el('cldf-ws-name', st, o.name);
      o.nameEl.style.setProperty('--k', C.COL[KCOL[o.kind]]);
      o.nameEl.style.fontSize = 'min(8vw, 13vh, ' + (84 / (o.name.length * 0.58)).toFixed(2) + 'vw)';
      panel(o, st);
      vis(o.nameEl, false); vis(o.panel, false);
      o.shards = [];
      var n = C.phone ? 16 : 46;
      for (var j = 0; j < n; j++) {
        var a = Math.random() * TAU;
        o.shards.push({ x: Math.random() - 0.5, y: Math.random() - 0.5, a: a, v: 0.3 + Math.random(), r: (Math.random() - 0.5) * 14, s: j % 3 ? 10 + Math.random() * 34 : 5 + Math.random() * 8, px: j % 3 === 0, c: j % 4 === 0 ? '#fff' : j % 4 === 1 ? C.COL[KCOL[o.kind]] : o.color, k: Math.random() });
      }
    });
    bossWrap = el('cldf-ws-boss', st);
    boss.forEach(function (o, i) { device(o, dead.length + i); panel(o, bossWrap, true); });
    vis(bossWrap, false);
    hp = el('cldf-ws-hp', st);
    el('cldf-ws-hpname', hp, boss[0] ? boss[0].name : '');
    hpFill = el('cldf-ws-hpfill', el('cldf-ws-hpbar', hp));
    vis(hp, false);
    warn = el('cldf-ws-warn', st);
    warn.setAttribute('aria-hidden', 'true');
    for (var b = 0; b < 3; b++) {
      var row = el('cldf-ws-wrow' + (b === 1 ? ' cldf-ws-wbig' : ''), warn), txt = el('cldf-ws-wtxt', row);
      txt.textContent = b === 1 ? new Array(14).join('WARNING \u00a0 ') : '';
    }
    vis(warn, false);
    st.appendChild(front);
    for (var q = 0, m = C.phone ? 110 : 340; q < m; q++) stars.push({ a: Math.random() * TAU, r: 0.25 + Math.random() * 1.1, z: Math.random(), w: Math.random() < 0.12 ? 1 : 0 });
    resize();
    C.on('resize', resize);
  }

  function rgba(a, w) {
    var m = w ? 0.65 : 0;
    return 'rgba(' + ((col[0] + (1 - col[0]) * m) * 255 | 0) + ',' + ((col[1] + (1 - col[1]) * m) * 255 | 0) + ',' + ((col[2] + (1 - col[2]) * m) * 255 | 0) + ',' + a.toFixed(3) + ')';
  }

  function tunnel(dt, cx, cy) {
    var w = back.width, h = back.height, R = Math.max(w, h) * 0.32, v = C.scroll.v || 0;
    var speed = 0.1 + (C.pulse || 0) * 0.28 + (C.over || 0) * 0.4 + Math.max(-2.2, Math.min(2.2, v / 1600));
    var stretch = 0.035 + Math.min(0.4, Math.abs(speed) * 0.16);
    travel += speed * dt;
    bx.globalCompositeOperation = 'source-over';
    bx.fillStyle = '#07090c'; bx.fillRect(0, 0, w, h);
    bx.globalCompositeOperation = 'lighter';
    var i, z, near, far;
    for (i = 0; i < 9; i++) {
      z = 1 - (((i / 9 + travel * 0.7) % 1) + 1) % 1;
      near = R * 1.25 / (z * 3 + 0.12);
      if (near > w * 1.5) continue;
      bx.strokeStyle = rgba((1 - z) * 0.32 * range(z, 0, 0.15), false);
      bx.lineWidth = 1 + (1 - z) * (5 + 8 * (C.pulse || 0));
      bx.beginPath();
      for (var g = 0; g <= 6; g++) {
        var ga = g / 6 * TAU + travel * 0.5 + z * 1.2;
        bx.lineTo(cx + Math.cos(ga) * near, cy + Math.sin(ga) * near);
      }
      bx.stroke();
    }
    for (i = 0; i < stars.length; i++) {
      var s = stars[i];
      s.z -= speed * dt;
      if (s.z <= 0) s.z += 1; else if (s.z > 1) s.z -= 1;
      near = R * s.r / (s.z * 3 + 0.06); far = R * s.r / ((s.z + stretch) * 3 + 0.06);
      if (far > w) continue;
      var a = s.a + travel * 0.12, c = Math.cos(a), n = Math.sin(a);
      bx.strokeStyle = rgba(Math.min(1, (1 - s.z) * 1.1) * 0.8, s.w);
      bx.lineWidth = 0.7 + (1 - s.z) * (1 - s.z) * 4.5;
      bx.beginPath(); bx.moveTo(cx + c * far, cy + n * far); bx.lineTo(cx + c * near, cy + n * near); bx.stroke();
    }
  }

  function shards(o, e, x, y) {
    var k = 1 + e * e * 9 + e * 1.5;
    for (var i = 0; i < o.shards.length; i++) {
      var p = o.shards[i], push = p.v * e * front.width * 0.55;
      var px = x + p.x * o.dw * S * k + Math.cos(p.a) * push, py = y + p.y * o.dh * S * k + Math.sin(p.a) * push;
      var z = p.s * S * (1 + e * 3 * p.k);
      fx.globalAlpha = Math.max(0, 1 - e * e);
      fx.fillStyle = p.c;
      if (p.px) { fx.fillRect(px, py, z, z); continue; }
      var r = p.r * e + p.a, c = Math.cos(r) * z, n = Math.sin(r) * z;
      fx.beginPath(); fx.moveTo(px + c, py + n); fx.lineTo(px - n * 0.8, py + c * 0.8); fx.lineTo(px - c * 0.6, py - n * 1.1); fx.fill();
    }
    fx.globalAlpha = 1;
  }

  function tear(o, x, y, amt) {
    var w = o.dw * S, h = o.dh * S, seed = Math.floor(C.t * 14);
    fx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 13; i++) {
      var r = Math.sin(seed * 12.9 + i * 78.2) * 43758.5; r -= Math.floor(r);
      var ox = (r - 0.5) * w * 0.7 * amt, yy = y - h / 2 + h * i / 13;
      fx.fillStyle = 'rgba(255,60,90,' + (0.55 * amt) + ')'; fx.fillRect(x - w / 2 + ox - 14 * amt, yy, w * (0.4 + r * 0.6), h / 13 * r);
      fx.fillStyle = 'rgba(60,220,255,' + (0.55 * amt) + ')'; fx.fillRect(x - w / 2 + ox + 14 * amt, yy + 3, w * (0.4 + r * 0.6), h / 13 * r);
    }
    fx.globalCompositeOperation = 'source-over';
  }

  function put(o, x, y, s, ry, rx, jit) {
    o.dev.style.transform = 'translate3d(' + (x + jit).toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale3d(' + s.toFixed(4) + ',' + s.toFixed(4) + ',' + s.toFixed(4) + ') rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
  }

  function frame(s) {
    if (C.reduced || !bx) return;
    var w = back.width, h = back.height, dt = s.dt || C.dt || 0.016, N = dead.length, M = C.mouse || {};
    var f = s.p / SPLIT * N + (s.p <= 0 ? ((s.inn == null ? 1 : s.inn) - 1) * 0.6 : 0);
    var k = range(s.p, SPLIT, 1), cur = dead[Math.max(0, Math.min(N - 1, Math.floor(f)))];
    var tc = k > 0 ? (k < 0.36 ? C.RGB.red : C.RGB.lime) : cur ? C.RGB[KCOL[cur.kind]] : C.RGB.lime;
    for (var c = 0; c < 3; c++) col[c] += (tc[c] - col[c]) * Math.min(1, dt * 4);
    var vx = w / 2 + (M.nx || 0) * 50, vy = h / 2 + (M.ny || 0) * 30;
    tunnel(dt, vx, vy);
    fx.clearRect(0, 0, w, h);

    var tx = C.phone ? w / 2 : w * 0.26, ty = C.phone ? h * 0.27 : h * 0.57, pulse = C.pulse || 0;
    for (var i = 0; i < N; i++) {
      var o = dead[i], u = f - i, on = u > -0.75 && u < BOOM && k < 0.02, txt = u > 0.08 && u < BOOM;
      vis(o.dev, on); vis(o.panel, txt); vis(o.nameEl, txt);
      if (on) {
        var a = out(range(u, 0, 0.2)), g = range(u, DIE, BOOM);
        var sc = (u < 0 ? 0.03 + 0.1 * (u + 0.75) : 0.105 + 0.895 * a + range(u, 0.2, DIE) * 0.08) * S * (1 + pulse * 0.025);
        var x = vx + (tx - vx) * a, y = vy + (ty - vy) * a;
        o.x = x; o.y = y;
        put(o, x, y, sc, (1 - a) * 200 + (o.laptop ? 24 : 28) - range(u, 0.2, DIE) * 40 + (M.nx || 0) * 10, (o.laptop ? -16 : -5) - (M.ny || 0) * 6, g ? Math.sin(C.t * 91) * 16 * g : 0);
        if (g > 0) tear(o, x, y, 0.3 + g * 0.7);
        if (o.g !== (g > 0)) { o.g = g > 0; o.nameEl.classList.toggle('cldf-ws-gl', o.g); }
      }
      if (txt) {
        var q = out(range(u, 0.08, 0.2));
        o.panel.style.transform = 'translate3d(' + ((1 - q) * 70).toFixed(1) + 'vw,0,0)';
        o.nameEl.style.transform = 'translate3d(' + ((q - 1) * 110).toFixed(1) + 'vw,0,0)';
      }
      if (u >= BOOM && u < BOOM + 0.36) shards(o, (u - BOOM) / 0.36, tx, ty);
      if (lastF !== null && Math.abs(f - lastF) < 1.5) {
        var pu = lastF - i;
        if (pu < DIE && u >= DIE) C.sfx('glitch');
        if (pu < BOOM && u >= BOOM) { C.sfx('boom'); C.shake(8); C.hit(tx, ty, 'perfect'); }
        if (pu >= BOOM && u < BOOM) C.sfx('whoosh');
      }
    }
    lastF = f;
    finale(k, w, h, pulse);
  }

  function finale(k, w, h, pulse) {
    var ws = k > 0.01 && k < 0.36, up = k > 0.4, i;
    vis(warn, ws);
    if (ws) {
      var slide = range(k, 0.01, 0.07) * (1 - range(k, 0.3, 0.36));
      for (i = 0; i < 3; i++) {
        warn.children[i].style.transform = 'translate3d(' + ((1 - slide) * (i % 2 ? 110 : -110)).toFixed(1) + 'vw,0,0)';
        warn.children[i].firstChild.style.transform = 'translate3d(' + (-((C.t * 160) % 400) * (i % 2 ? 1 : -1) - 400).toFixed(1) + 'px,0,0)';
      }
    }
    var step = Math.floor(range(k, 0.14, 0.36) * 6);
    if (step !== lastStep) {
      if (step > lastStep) { C.sfx(step === 6 ? 'finish' : 'boom'); C.shake(5 + step); if (step === 6) C.hit(w / 2, h * 0.4, 'perfect'); }
      lastStep = step;
    }
    vis(hp, up);
    if (up) hpFill.style.transform = 'scaleX(' + range(k, 0.4, 0.54).toFixed(3) + ')';
    vis(bossWrap, up);
    var settle = out(range(k, 0.37, 0.46)), ph = C.phone;
    if (up) bossWrap.style.transform = 'translate3d(0,' + ((1 - out(range(k, 0.4, 0.5))) * 80).toFixed(1) + 'vh,0)';
    var ax = w / 2, ay = h * 0.5 + (h * (ph ? 0.21 : 0.31) - h * 0.5) * settle, focus = k < 0.64 ? 0 : k < 0.82 ? 1 : 2;
    for (i = 0; i < boss.length; i++) {
      var o = boss[i], on = i === 0 ? step > 0 : settle > 0.05;
      vis(o.dev, on);
      if (ph) vis(o.panel, up && focus === i);
      if (!on) continue;
      if (i === 0) {
        // the scale follows discrete steps, eased so each one lands like a footfall
        o.s = (o.s || 0.1) + (step / 6 * 1.75 - (o.s || 0.1)) * Math.min(1, (C.dt || 0.016) * 14);
        put(o, ax, ay - Math.sin((C.phase || 0) * Math.PI) * 12 * S, (o.s + ((ph ? 0.5 : 0.66) - o.s) * settle) * S * (1 + pulse * 0.03), Math.sin(C.t * 0.7) * 16, -14, 0);
        o.dev.style.zIndex = 2;
      } else {
        var an = (C.beat || 0) * Math.PI / 8 + (i - 1) * Math.PI, d = Math.sin(an);
        put(o, ax + Math.cos(an) * w * (ph ? 0.33 : 0.27) * settle, ay + d * h * 0.05, (i === 1 ? 0.52 : 0.46) * (ph ? 0.75 : 1) * (1 + d * 0.2) * S * settle, C.t * 50 % 360, -8, 0);
        o.dev.style.zIndex = d > 0 ? 3 : 1;
      }
    }
  }

  C.section({ id: 'workstation', src: 'workstation', label: 'Workstation', color: 'lime', vh: 9, mount: mount, frame: frame, show: resize, hide: function () { lastF = null; } });
})();
