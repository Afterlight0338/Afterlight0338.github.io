(function () {
  'use strict';
  var C = window.CLDF;
  if (!C || !C.section) return;
  var COLS = ['#66ccff', '#ff66aa', '#b2ff66', '#ffcc22', '#8c66ff'];
  var STATUS = { online: '#b2ff66', idle: '#ffcc22', dnd: '#ff6666', offline: '#7d8796' };
  var TAU = Math.PI * 2;
  var body, fx, g, W = 0, H = 0, R = 50, pts = [], N = 240, NODES = [0.02, 0.36, 0.7];
  var nodePt = [], panels = [], done = [], rings = [], sparks = [], tris = [], spin = { x: 0, y: 0, r: 100, a: 0 };
  var pT, pD, pS, pTime, pFill, pWrap, statusCol = STATUS.offline, ball = 0;

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    e.className = cls;
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function layout() {
    if (!g) return;
    W = C.w || innerWidth; H = C.h || innerHeight;
    var narrow = W < 900, i;
    body.width = fx.width = W; body.height = fx.height = H;
    R = narrow ? 26 : Math.min(62, H * 0.056);
    spin.x = narrow ? W * 0.8 : W * 0.865;
    spin.y = narrow ? H * 0.325 : H * 0.36;
    spin.r = narrow ? Math.min(W * 0.17, 74) : Math.min(W * 0.115, H * 0.22);
    var x0 = W * (narrow ? 0.1 : 0.14), x1 = spin.x - spin.r * 0.55;
    pts.length = 0;
    for (i = 0; i <= N; i++) {
      var u = i / N;
      pts.push({ x: x0 + (x1 - x0) * u, y: H * (narrow ? 0.325 : 0.335) + Math.cos(u * Math.PI * 2.95) * H * (narrow ? 0.045 : 0.075) });
    }
    nodePt = NODES.map(function (n) { return pts[Math.round(n * N)]; });
    var b = body.getContext('2d');
    function stroke(w, c) {
      b.lineCap = b.lineJoin = 'round'; b.lineWidth = w; b.strokeStyle = c;
      b.beginPath();
      for (var k = 0; k <= N; k++) b[k ? 'lineTo' : 'moveTo'](pts[k].x, pts[k].y);
      b.stroke();
    }
    b.clearRect(0, 0, W, H);
    stroke(R * 2.35, 'rgba(102,204,255,.13)');
    stroke(R * 2, '#ffffff');
    stroke(R * 1.74, '#0c2a45');
    stroke(R * 1.3, '#123b5e');
    stroke(R * 0.8, '#1a5080');
    stroke(R * 0.28, '#2a72ad');
    pWrap.style.left = spin.x + 'px';
    pWrap.style.top = (spin.y + spin.r * (narrow ? 1.15 : 1.08)) + 'px';
    if (!narrow) panels.forEach(function (p, k) { p.style.left = Math.max(W * 0.03, nodePt[k].x - W * 0.115) + 'px'; });
    else panels.forEach(function (p) { p.style.left = ''; });
  }

  function presence(d) {
    if (!d || !pT) return;
    statusCol = STATUS[d.status] || STATUS.offline;
    pS.textContent = d.status || '';
    pS.style.color = statusCol;
    pT.textContent = d.title || '';
    pD.textContent = d.desc || '';
    pTime.textContent = d.spotify ? (d.time || '') : '';
    pFill.parentNode.style.display = d.spotify ? '' : 'none';
    pFill.style.width = d.fill || '0%';
  }

  function burst(x, y, col) {
    var n = Math.round(46 * (C.q || 1));
    for (var i = 0; i < n && sparks.length < 260; i++) {
      var a = Math.random() * TAU, v = 160 + Math.random() * 620;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, c: col });
    }
  }

  function mount(stage, src) {
    stage.classList.add('cldf-pf');
    if (C.reduced) stage.classList.add('cldf-pf-flat');
    if (!C.reduced) {
      body = el('canvas', 'cldf-pf-cv cldf-pf-body', stage);
      fx = el('canvas', 'cldf-pf-cv', stage);
      g = fx.getContext('2d');
    }
    var head = el('div', 'cldf-pf-head', stage);
    var h = src && src.querySelector('.section-heading');
    var ht = el('h2', 'cldf-pf-title', head);
    ht.innerHTML = h ? h.innerHTML : 'Profile';
    var man = src && src.querySelector('.site-manifesto');
    if (man) el('p', 'cldf-pf-man', head, man.textContent.trim());

    var prose = src && src.querySelector('.narrative-prose');
    var ps = prose ? prose.querySelectorAll('p:not(.links-row)') : [];
    Array.prototype.forEach.call(ps, function (p, i) {
      var d = el('div', 'cldf-pf-panel', stage);
      d.style.setProperty('--c', COLS[i % 5]);
      el('p', '', d).innerHTML = p.innerHTML;
      panels.push(d); done.push(false);
    });

    var row = el('div', 'cldf-pf-links', stage);
    var ls = prose ? prose.querySelectorAll('.links-row > a, .links-row > button') : [];
    Array.prototype.forEach.call(ls, function (a, i) {
      var link = a.tagName === 'A', n = document.createElement(link ? 'a' : 'button'), last = -9;
      n.className = 'cldf-pf-hit';
      if (link) {
        n.href = a.getAttribute('href');
        if (a.target) n.target = a.target;
        if (a.rel) n.rel = a.rel;
      } else {
        n.type = 'button';
        n.addEventListener('click', function (e) {
          if (window.copyDiscord) window.copyDiscord();
          // the page's own toast sits under this world, so mirror its text on the circle
          var nm = n.lastChild, old = a.innerHTML;
          setTimeout(function () {
            var o = document.getElementById('toast');
            if (o && o.textContent.trim()) nm.textContent = o.textContent;
            setTimeout(function () { nm.innerHTML = old; }, 1800);
          }, 150);
          C.hit(e.clientX, e.clientY, 'perfect');
        });
      }
      n.style.setProperty('--c', COLS[i % 5]);
      var c = el('span', 'cldf-pf-circle', n);
      el('b', '', c, String(i + 1));
      rings.push(el('i', 'cldf-pf-ring', c));
      el('span', 'cldf-pf-name', n).innerHTML = a.innerHTML;
      n.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch' || C.t - last < 0.8) return;
        last = C.t; C.hit(e.clientX, e.clientY, 'great');
      });
      row.appendChild(n);
    });

    pWrap = el('div', 'cldf-pf-pres', stage);
    pS = el('span', 'cldf-pf-status', pWrap);
    pT = el('strong', '', pWrap);
    pD = el('span', 'cldf-pf-desc', pWrap);
    pFill = el('i', '', el('div', 'cldf-pf-bar', pWrap));
    pTime = el('span', 'cldf-pf-time', pWrap);
    pFill.parentNode.style.display = 'none';
    presence(C.presence);
    C.on('presence', presence);

    if (C.reduced) { panels.forEach(function (p) { p.classList.add('on'); }); return; }
    for (var i = 0; i < Math.round(46 * (C.q || 1)); i++)
      tris.push({ x: Math.random(), y: Math.random(), s: 30 + Math.random() * 150, v: 0.02 + Math.random() * 0.06, c: COLS[i % 5] });
    layout();
    C.on('resize', layout);
    C.on('assemble', function () {
      if (body.animate) body.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 1200, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }

  function circle(x, y, r, col, num, ap) {
    g.globalAlpha = 1;
    g.fillStyle = '#0b1017'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.fillStyle = col; g.globalAlpha = 0.85; g.beginPath(); g.arc(x, y, r * 0.86, 0, TAU); g.fill();
    g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = r * 0.12;
    g.beginPath(); g.arc(x, y, r * 0.92, 0, TAU); g.stroke();
    g.fillStyle = '#fff'; g.font = '900 ' + Math.round(r * 0.95) + 'px "Torus Pro",sans-serif';
    g.fillText(num, x, y + r * 0.05);
    if (ap > 0.01) {
      g.strokeStyle = col; g.lineWidth = r * 0.1; g.globalAlpha = 1 - ap * 0.7;
      g.beginPath(); g.arc(x, y, r * (1 + ap * 3), 0, TAU); g.stroke();
    }
    g.globalAlpha = 1;
  }

  function frame(s) {
    if (C.reduced || !g) return;
    var i, t, target = clamp(s.p / 0.72), pu = C.pulse || 0, ov = C.over || 0;
    ball += (target - ball) * Math.min(1, s.dt * 9);
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 2;
    for (i = 0; i < tris.length; i++) {
      t = tris[i];
      t.y -= t.v * s.dt * (1 + pu * 4 + ov * 2);
      if (t.y < -0.2) { t.y = 1.15; t.x = Math.random(); }
      var tx = t.x * W, ty = t.y * H, z = t.s * (1 + pu * 0.08);
      g.globalAlpha = 0.2; g.strokeStyle = t.c;
      g.beginPath(); g.moveTo(tx, ty - z); g.lineTo(tx + z * 0.87, ty + z * 0.5); g.lineTo(tx - z * 0.87, ty + z * 0.5); g.closePath(); g.stroke();
    }
    // spinner
    spin.a += s.dt * (3 + ball * 16 + ov * 8);
    var r = spin.r * (1 + pu * 0.035);
    g.globalAlpha = 1; g.fillStyle = '#0b1017';
    g.beginPath(); g.arc(spin.x, spin.y, r, 0, TAU); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = r * 0.045; g.stroke();
    for (i = 0; i < 12; i++) {
      var a = spin.a + i * TAU / 12;
      g.strokeStyle = i % 3 ? statusCol : '#fff'; g.globalAlpha = i % 3 ? 0.75 : 1;
      g.lineWidth = r * 0.1;
      g.beginPath(); g.arc(spin.x, spin.y, r * (i % 2 ? 0.84 : 0.68), a, a + 0.3); g.stroke();
    }
    g.globalAlpha = 1; g.lineWidth = r * 0.05; g.strokeStyle = statusCol;
    g.beginPath(); g.arc(spin.x, spin.y, r * (0.5 + (1 - (C.phase || 0)) * 0.75), 0, TAU); g.stroke();
    g.fillStyle = statusCol; g.beginPath(); g.arc(spin.x, spin.y, r * (0.26 + pu * 0.05), 0, TAU); g.fill();

    for (i = nodePt.length - 1; i >= 0; i--) {
      if (!panels[i]) continue;
      var hit = ball >= NODES[i] - 0.015 && s.inn > 0.55;
      if (hit !== done[i]) {
        done[i] = hit;
        panels[i].classList.toggle('on', hit);
        if (hit) { burst(nodePt[i].x, nodePt[i].y, COLS[i]); C.shake(7); C.sfx(i === 2 ? 'finish' : 'clap'); }
      }
      if (!hit) circle(nodePt[i].x, nodePt[i].y, R, COLS[i], String(i + 1), clamp((NODES[i] - ball) * 3.2 + (1 - s.inn)));
    }
    for (i = 0; i < panels.length; i++) panels[i].classList.toggle('cur', done[i] && !done[i + 1]);

    // ball with follow circle and tail
    var bi = Math.round(ball * N), p = pts[bi];
    g.globalCompositeOperation = 'lighter';
    for (i = 1; i < 26; i++) {
      var q = pts[Math.max(0, bi - i)];
      g.globalAlpha = 0.09 * (1 - i / 26); g.fillStyle = '#66ccff';
      g.beginPath(); g.arc(q.x, q.y, R * 0.8, 0, TAU); g.fill();
    }
    g.globalAlpha = 0.9; g.strokeStyle = '#ffcc22'; g.lineWidth = R * 0.12;
    g.beginPath(); g.arc(p.x, p.y, R * (1.5 + pu * 0.35), 0, TAU); g.stroke();
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1; g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, R * 0.8, 0, TAU); g.fill();
    g.fillStyle = '#ff66aa'; g.beginPath(); g.arc(p.x, p.y, R * 0.66, 0, TAU); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = R * 0.14;
    for (i = 0; i < 3; i++) { var b = ball * 40 + i * TAU / 3; g.beginPath(); g.arc(p.x, p.y, R * 0.36, b, b + 1.2); g.stroke(); }

    g.globalCompositeOperation = 'lighter'; g.lineWidth = 4;
    for (i = sparks.length - 1; i >= 0; i--) {
      var k = sparks[i];
      k.l -= s.dt * 1.7;
      if (k.l <= 0) { sparks[i] = sparks[sparks.length - 1]; sparks.pop(); continue; }
      k.vy += 900 * s.dt; k.x += k.vx * s.dt; k.y += k.vy * s.dt;
      g.globalAlpha = k.l; g.strokeStyle = k.c;
      g.beginPath(); g.moveTo(k.x, k.y); g.lineTo(k.x - k.vx * 0.03, k.y - k.vy * 0.03); g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;

    for (i = 0; i < rings.length; i++) {
      var f = ((C.beat + 10 - i) % 5) / 5;
      rings[i].style.transform = 'scale(' + (1 + (1 - f) * 0.95).toFixed(3) + ')';
      rings[i].style.opacity = (0.15 + f * 0.85).toFixed(2);
    }
  }

  C.section({ id: 'profile', src: 'about', label: 'Profile', color: 'blue', vh: 2.2, mount: mount, frame: frame });
})();
