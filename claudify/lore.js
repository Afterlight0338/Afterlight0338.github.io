/* claudify: Lore (the silence) and Blog (the drop returns) */
(function () {
  'use strict';
  var C = window.CLDF;
  if (!C || !C.section) return;
  var TAU = Math.PI * 2;
  function cl(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(v) { v = cl(v); return v * v * (3 - 2 * v); }
  function el(tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  function copy(src, sel, parent, cls) {
    var n = src && src.querySelector(sel);
    if (!n) return null;
    n = n.cloneNode(true); n.removeAttribute('id'); n.className = cls || ''; parent.appendChild(n);
    return n;
  }
  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* ---------- LORE ---------- */
  var L = { petals: [], sil: [], words: [], shown: -1, whooshed: false };

  function petalSprite(col, blur) {
    var c = cv(160, 160), g = c.getContext('2d');
    // the shape is drawn off canvas, only its shadow lands: a blur that every browser has
    g.shadowColor = col; g.shadowBlur = blur; g.shadowOffsetX = 400;
    g.translate(80 - 400, 80); g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(0, 48);
    g.bezierCurveTo(-46, 16, -34, -36, -9, -46);
    g.lineTo(0, -34); g.lineTo(9, -46);
    g.bezierCurveTo(34, -36, 46, 16, 0, 48); g.fill();
    return c;
  }
  function glow(r, g2, b) {
    var c = cv(256, 256), g = c.getContext('2d'), q = g.createRadialGradient(128, 128, 0, 128, 128, 128), k = r + ',' + g2 + ',' + b;
    q.addColorStop(0, 'rgba(' + k + ',1)'); q.addColorStop(.35, 'rgba(' + k + ',.42)');
    q.addColorStop(.7, 'rgba(' + k + ',.1)'); q.addColorStop(1, 'rgba(' + k + ',0)');
    g.fillStyle = q; g.fillRect(0, 0, 256, 256); return c;
  }
  function load(src, fn) { var i = new Image(); i.decoding = 'async'; i.onload = function () { fn(i); }; i.src = src; }
  function silhouette(i, col) {
    var h = 700, w = Math.round(h * i.naturalWidth / i.naturalHeight), c = cv(w, h), g = c.getContext('2d');
    g.drawImage(i, 0, 0, w, h); g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = .86; g.fillStyle = col; g.fillRect(0, 0, w, h); return c;
  }
  function splitWords(root) {
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [], n;
    while ((n = walk.nextNode())) list.push(n);
    list.forEach(function (t) {
      if (!t.nodeValue.trim()) return;
      var f = document.createDocumentFragment();
      t.nodeValue.split(/(\s+)/).forEach(function (w) {
        if (!w) return;
        if (!w.trim()) { f.appendChild(document.createTextNode(' ')); return; }
        var s = el('span', 'cldf-lore-w', f); s.textContent = w; s.style.opacity = 0; L.words.push(s);
      });
      t.parentNode.replaceChild(f, t);
    });
  }
  function resetPetal(p, any) {
    p.x = Math.random() * 1.2 - .1; p.y = any ? Math.random() * 1.2 - .1 : -.15; p.vy = 0;
  }
  function sizeLore() { if (L.c) { L.c.width = C.w || innerWidth; L.c.height = C.h || innerHeight; } }

  C.section({
    id: 'lore', src: 'lore', label: 'Lore', color: 'yellow', vh: 3,
    mount: function (stage, src) {
      if (!src) return;
      stage.classList.add('cldf-lore');
      if (C.reduced) stage.classList.add('cldf-lore-flat');
      if (!C.reduced) {
        L.c = el('canvas', 'cldf-lore-c', stage); L.g = L.c.getContext('2d');
        var pic = src.querySelector('.plate-image');
        L.c.setAttribute('role', 'img'); L.c.setAttribute('aria-label', pic ? pic.alt : '');
        sizeLore(); C.on('resize', sizeLore);
      }
      var box = el('div', 'cldf-lore-text', stage);
      copy(src, '.section-heading', box, 'cldf-lore-head');
      copy(src, '.lore-title', box, 'cldf-lore-title');
      copy(src, '.lore-narrative p', box, 'cldf-lore-p');
      copy(src, '.colophon-title', box, 'cldf-lore-ct');
      copy(src, '.colophon-list', box, 'cldf-lore-list');
      if (C.reduced) { var im = copy(src, '.plate-image', stage, 'cldf-lore-img'); if (im) { im.width = 1125; im.height = 1568; } }
      var cap = copy(src, 'figcaption', stage, 'cldf-lore-cap');
      if (cap) { var d = el('div', 'cldf-lore-cap'); d.textContent = cap.textContent; cap.replaceWith(d); cap = d; }
      if (C.reduced) return;
      splitWords(box); if (cap) splitWords(cap);
      L.box = box; L.cap = cap;
      var cols = ['#ffb3d1', '#ff8fbc', '#ffe0a3'];
      L.sp = [2, 9, 22].map(function (b) { return cols.map(function (c) { return petalSprite(c, b); }); });
      L.warm = glow(255, 190, 70); L.rose = glow(255, 102, 170);
      for (var i = 0, n = Math.round(90 * (C.phone ? .35 : 1)); i < n; i++) {
        var z = Math.pow(i / n, 1.6), p = { z: z, a: Math.random() * TAU, f: Math.random() * TAU, s: .5 + Math.random() * .7,
          sp: L.sp[z > .8 ? 2 : z > .5 ? 1 : 0][i % 3], d: 14 + z * z * 190 + z * 24 };
        resetPetal(p, true); L.petals.push(p);
      }
      load('/assets/vivlos/stage.webp', function (im) { L.viv = im; });
      if (!C.phone) ['summer', 'casual', 'racing'].forEach(function (n, i) {
        load('/assets/vivlos/' + n + '.webp', function (im) { L.sil[i] = silhouette(im, ['#6b3a50', '#573349', '#432a40'][i]); });
      });
    },
    hide: function () { L.whooshed = false; },
    frame: function (s) {
      if (C.reduced || !L.g) return;
      var g = L.g, w = L.c.width, h = L.c.height, p = s.p, t = s.t || C.t || 0, dt = s.dt || 0, i;
      var m = C.mouse || {}, mx = ((m.sx || 0) / w - .5) * 2, my = ((m.sy || 0) / h - .5) * 2;
      var open = ease((p - .06) / .16), out = cl((p - .88) / .12), par = p - .5;
      if (out > 0 && !L.whooshed) { L.whooshed = true; if (C.sfx) C.sfx('whoosh'); }
      if (p < .8) L.whooshed = false;

      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.fillStyle = '#040507'; g.fillRect(0, 0, w, h);
      if (open > 0) {
        var breathe = Math.sin(t * .9), cx = w * (C.phone ? .5 : .7) - mx * 14, cy = h * .46 - my * 10 - par * h * .1;
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = .34 + breathe * .03; g.drawImage(L.warm, cx - h * .95, cy - h * .95, h * 1.9, h * 1.9);
        g.globalAlpha = .26; g.drawImage(L.rose, w * .28 - h * .8 - mx * 8, h * .35, h * 1.6, h * 1.6);
        // the moon: a hit circle that nobody has to hit
        var R = h * .43; g.lineWidth = 2; g.strokeStyle = '#ffdf8c'; g.globalAlpha = .6;
        g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
        g.globalAlpha = .28; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R * .94, 0, TAU); g.stroke();
        g.beginPath(); g.arc(cx, cy, R * (1.36 - p * .3), t * .04, t * .04 + 5.4); g.stroke();
        g.globalAlpha = .5; g.beginPath();
        for (i = 0; i < 72; i++) { var a = i / 72 * TAU + t * .025, r2 = R * (i % 6 ? .97 : 1.05); g.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); }
        g.stroke();
        g.globalCompositeOperation = 'source-over';
        for (i = 2; i >= 0; i--) if (L.sil[i]) {
          var q = L.sil[i], dep = 1 - i * .25, sh = h * (.5 + dep * .34), sw = sh * q.width / q.height;
          g.globalAlpha = .3 + dep * .22;
          g.drawImage(q, w * [.86, .47, .66][i] - sw / 2 - mx * 22 * dep, h * [.2, .3, .16][i] - par * h * .22 * dep - my * 10 * dep, sw, sh);
        }
        drawPetals(0, .55);
        if (L.viv) {
          var vh = h * (C.phone ? .8 : 1.12) * (1 + breathe * .006), vw = vh * L.viv.naturalWidth / L.viv.naturalHeight;
          g.globalAlpha = C.phone ? .4 : 1;
          g.drawImage(L.viv, w * (C.phone ? .6 : .73) - vw / 2 - mx * 34, h * 1.1 - vh - par * h * .06 - my * 16 - breathe * 4, vw, vh);
        }
        drawPetals(.55, 2);
        if (out > 0) {
          g.globalCompositeOperation = 'lighter'; g.lineWidth = 2; g.strokeStyle = '#ff9cc6'; g.globalAlpha = out * .5; g.beginPath();
          for (i = 0; i < 60 * (C.q || 1); i++) {
            var lx = (i * 61.8 % 100) / 100 * w, ll = h * (.1 + (i % 7) * .05) * out, ly = h * 1.3 - ((t * (1.2 + i % 5 * .3) + i * .37) % 1.6) * h;
            g.moveTo(lx, ly); g.lineTo(lx, ly + ll);
          }
          g.stroke();
        }
      }
      // the line of light opens like an eye
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      if (open < 1) {
        var half = open * h * .5, lw = w * .5 * ease((s.inn == null ? 1 : s.inn) * .5 + p * 9);
        g.fillStyle = '#040507'; g.fillRect(0, 0, w, h * .5 - half); g.fillRect(0, h * .5 + half, w, h);
        g.fillStyle = '#ffe9b8'; g.globalAlpha = 1 - open;
        g.fillRect(w * .5 - lw, h * .5 - half - 1, lw * 2, 1.5); g.fillRect(w * .5 - lw, h * .5 + half, lw * 2, 1.5);
        var fall = cl((s.inn == null ? 1 : s.inn) * .35 + p * 5);
        g.translate(w * .5 + Math.sin(t * .8) * 40, h * (.12 + fall * .5)); g.rotate(t * .5); g.scale(.45 + .3 * Math.sin(t * .9), .6);
        g.drawImage(L.sp[0][0], -80, -80); g.setTransform(1, 0, 0, 1, 0, 0);
      }
      g.globalAlpha = 1;

      function drawPetals(lo, hi) {
        for (var j = 0; j < L.petals.length; j++) {
          var e = L.petals[j]; if (e.z < lo || e.z >= hi) continue;
          e.vy += (((.025 + e.z * .06) * e.s - out * out * (1.6 + e.z)) - e.vy) * Math.min(1, dt * 2.5);
          e.y += e.vy * dt; e.x += Math.sin(t * .4 * e.s + e.f) * .012 * dt * (1 + e.z * 2) - .008 * dt; e.a += dt * .5 * e.s;
          if (e.y > 1.2) resetPetal(e); else if (e.y < -.25) { e.y = 1.18; e.x = Math.random(); }
          if (e.x < -.15) e.x = 1.12;
          g.globalAlpha = e.z > .8 ? .42 : .55 + e.z * .4;
          g.setTransform(1, 0, 0, 1, e.x * w - mx * 60 * e.z, e.y * h - par * h * .35 * e.z - my * 30 * e.z);
          g.rotate(e.a); g.scale(e.d / 100 * (.45 + .55 * Math.abs(Math.cos(t * .6 * e.s + e.f))), e.d / 100 * (1 + out * 1.5));
          g.drawImage(e.sp, -80, -80);
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
      }

      var N = L.words.length, head = Math.round(cl((p - .16) / .44) * (N + 10) * 4) / 4;
      if (head !== L.shown) {
        for (i = 0; i < N; i++) { var o = cl((head - i) / 10); if (L.words[i]._o !== o) { L.words[i]._o = o; L.words[i].style.opacity = o; } }
        L.shown = head;
      }
      var back = ease((p - .13) / .1) * (1 - ease((out - .45) / .5));
      if (back !== L.back) {
        L.back = back; L.box.style.opacity = back; L.box.style.transform = 'translate3d(0,' + (-out * out * 120) + 'px,0)';
        L.box.style.visibility = back ? 'visible' : 'hidden';
        if (L.cap) { L.cap.style.opacity = back; }
      }
    }
  });

  /* ---------- BLOG ---------- */
  var B = { slabs: [], n: 0, on: false, bits: [], cracks: [] };

  function sizeBlog() {
    if (!B.c) return;
    B.c.width = C.w || innerWidth; B.c.height = C.h || innerHeight;
    B.cracks.length = 0;
    B.slabs.forEach(function (s, i) { place(s); if (s.landed) crack(s); });
  }
  function place(s) { var r = s.wrap.parentNode; s.x = r.offsetLeft + s.wrap.offsetLeft + s.wrap.offsetWidth / 2; s.y = r.offsetTop + s.wrap.offsetTop + s.wrap.offsetHeight; }
  function crack(s) {
    for (var k = 0; k < 13; k++) {
      var path = new Path2D(), a = Math.PI * (k + .5) / 13, x = s.x + Math.cos(a) * 90, y = s.y - 4, n = 5 + (Math.random() * 4 | 0);
      path.moveTo(x, y);
      for (var j = 0; j < n; j++) {
        x += Math.cos(a) * (30 + Math.random() * 46) + (Math.random() - .5) * 34; y += Math.sin(a) * (10 + Math.random() * 22) + 2; path.lineTo(x, y);
        if (Math.random() < .4) { path.lineTo(x + (Math.random() - .5) * 70, y + 14 + Math.random() * 14); path.moveTo(x, y); }
      }
      B.cracks.push(path);
    }
  }
  function land(s) {
    if (s.landed) return;
    s.landed = true; s.hitT = 1;
    place(s);
    crack(s);
    for (var i = 0, n = 46 * (C.q || 1); i < n; i++) B.bits.push({ x: s.x + (Math.random() - .5) * 460, y: s.y, vx: (Math.random() - .5) * 900, vy: -250 - Math.random() * 800, r: 3 + Math.random() * 11, a: Math.random() * 6, l: 1 });
    if (C.shake) C.shake(16);
    if (C.sfx) C.sfx('boom');
  }
  function drop() {
    var s = B.slabs[B.n++]; if (!s) return;
    s.wrap.style.visibility = 'visible';
    var id = B.run;
    var an = s.wrap.animate([{ transform: 'translateY(-125vh) rotate(' + (B.n - 2) * 9 + 'deg)' }, { transform: 'none' }], { duration: 190, easing: 'cubic-bezier(.6,0,1,.6)' });
    an.onfinish = function () {
      if (id !== B.run) return;
      land(s);
      s.wrap.animate([{ transform: 'scale(1.06,.9)' }, { transform: 'scale(.98,1.03)', offset: .4 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
    };
  }

  C.section({
    id: 'blog', src: 'blog', label: 'Blog', color: 'red', vh: 2.2,
    mount: function (stage, src) {
      if (!src) return;
      stage.classList.add('cldf-blog');
      if (C.reduced) stage.classList.add('cldf-blog-flat');
      else { B.c = el('canvas', 'cldf-blog-c', stage); B.g = B.c.getContext('2d'); B.c.setAttribute('aria-hidden', 'true'); }
      copy(src, '.section-heading', stage, 'cldf-blog-head');
      var row = el('div', 'cldf-blog-row', stage);
      src.querySelectorAll('.blog-list li').forEach(function (li, i) {
        var wrap = el('article', 'cldf-blog-wrap', row), slab = el('div', 'cldf-blog-slab', wrap), cover = el('div', 'cldf-blog-cover', slab);
        var img = li.querySelector('img'), url = img ? 'url("' + img.getAttribute('src') + '")' : 'none', ch = [];
        wrap.style.setProperty('--cldf-bc', [C.COL.blue, C.COL.pink, C.COL.yellow][i % 3]);
        (C.reduced || C.phone ? ['#fff'] : ['#f00', '#0f0', '#00f']).forEach(function (c) {
          var d = el('div', 'cldf-blog-ch', cover); d.style.backgroundImage = url; d.style.backgroundColor = c; ch.push(d);
        });
        var body = el('div', 'cldf-blog-body', slab);
        copy(li, 'time', body, 'cldf-blog-date');
        copy(li, 'a:not(.blog-repo)', body, 'cldf-blog-title');
        copy(li, '.blog-repo', body, 'cldf-blog-repo');
        var s = { wrap: wrap, slab: slab, ch: ch, hitT: 0, last: -9, hov: 0, h: 0 };
        if (!C.reduced) {
          wrap.style.visibility = 'hidden';
          wrap.addEventListener('pointerenter', function (e) {
            s.hov = 1;
            if (C.t - s.last > 1.5) { s.last = C.t; if (C.hit) C.hit(e.clientX, e.clientY, 'great'); }
          });
          wrap.addEventListener('pointerleave', function () { s.hov = 0; });
        }
        B.slabs.push(s);
      });
      if (C.reduced) return;
      sizeBlog(); C.on('resize', sizeBlog);
      C.on('beat', function () { if (B.on && B.vis > .6 && B.n < B.slabs.length) drop(); });
    },
    show: function () { B.on = true; },
    hide: function () {
      B.on = false; if (C.reduced) return;
      B.run = (B.run || 0) + 1; B.n = 0; B.vis = 0; B.cracks.length = B.bits.length = 0;
      B.slabs.forEach(function (s) { s.landed = false; s.wrap.style.visibility = 'hidden'; });
    },
    frame: function (s) {
      if (C.reduced || !B.g) return;
      B.vis = s.vis;
      var g = B.g, w = B.c.width, h = B.c.height, dt = s.dt || 0, m = C.mouse || {}, i, o, pulse = C.pulse || 0;
      var mx = ((m.sx || 0) / w - .5) * 2, my = ((m.sy || 0) / h - .5) * 2, fy = B.slabs[0] && B.slabs[0].y || h - 140;
      g.clearRect(0, 0, w, h);
      // falling lines behind the slabs, a floor with a perspective grid
      g.strokeStyle = C.COL.red; g.lineWidth = 3; g.globalAlpha = .22; g.beginPath();
      for (i = 0; i < 36; i++) { var lx = (i * 61.8 % 100) / 100 * w, ly = ((C.t * (1.1 + i % 4 * .35) + i * .29) % 1.4 - .3) * fy; g.moveTo(lx, ly); g.lineTo(lx, Math.min(fy, ly + 160)); }
      g.stroke();
      g.globalAlpha = .4; g.lineWidth = 1; g.beginPath();
      for (i = -14; i <= 14; i++) { g.moveTo(w / 2 + i * w * .06, fy); g.lineTo(w / 2 + i * w * .16, h); }
      for (i = 0; i < 5; i++) { var gy = fy + (h - fy) * Math.pow((i + (C.phase || 0)) / 5, 2); g.moveTo(0, gy); g.lineTo(w, gy); }
      g.stroke();
      g.globalAlpha = 1; g.fillStyle = C.COL.red; g.fillRect(0, fy - 2, w, 3 + pulse * 4);
      g.lineJoin = 'miter'; g.strokeStyle = '#07090c'; g.lineWidth = 9; for (i = 0; i < B.cracks.length; i++) g.stroke(B.cracks[i]);
      g.strokeStyle = '#ffd0c0'; g.lineWidth = 2 + pulse; for (i = 0; i < B.cracks.length; i++) g.stroke(B.cracks[i]);
      for (i = B.bits.length - 1; i >= 0; i--) {
        o = B.bits[i]; o.vy += 2200 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += dt * 7; o.l -= dt * .7;
        if (o.l <= 0 || o.y > h + 20) { B.bits[i] = B.bits[B.bits.length - 1]; B.bits.pop(); continue; }
        g.setTransform(Math.cos(o.a), Math.sin(o.a), -Math.sin(o.a), Math.cos(o.a), o.x, o.y);
        g.fillStyle = i % 3 ? '#2a1518' : C.COL.red;
        g.beginPath(); g.moveTo(-o.r, o.r * .7); g.lineTo(o.r, o.r * .4); g.lineTo(0, -o.r); g.fill();
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      for (i = 0; i < B.slabs.length; i++) {
        o = B.slabs[i]; o.h += (o.hov - o.h) * Math.min(1, dt * 12); o.hitT *= Math.pow(.02, dt);
        o.slab.style.transform = 'rotateY(' + (mx * 11 + (1 - i) * 7 * (1 - o.h)).toFixed(2) + 'deg) rotateX(' + (-my * 7).toFixed(2) + 'deg) translateZ(' + (o.h * 60 + pulse * 6).toFixed(1) + 'px)';
        if (o.ch.length === 3) {
          var sp = pulse * (4 + (C.over || 0) * 8) + o.hitT * 26 + o.h * 3;
          o.ch[0].style.transform = 'translate3d(' + (-sp).toFixed(1) + 'px,0,0)';
          o.ch[2].style.transform = 'translate3d(' + sp.toFixed(1) + 'px,' + (sp * .4).toFixed(1) + 'px,0)';
        }
      }
    }
  });
})();
