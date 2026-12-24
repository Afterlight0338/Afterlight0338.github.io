(function () {
  'use strict';
  const C = window.CLDF;
  if (!C || !C.section) return;

  const COLS = ['#ff66aa', '#b2ff66', '#66ccff', '#ffcc22', '#8c66ff', '#ff8e5d', '#02b5c3'];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const mk = (tag, cls, parent, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.append(e);
    return e;
  };

  let stage, secEl, wheel, bgs, bgNum, tri, trx, toyCv, tox, toy, items = [];
  let sel = -1, visible = false, vp = 0, W = 1, H = 1;
  let aim = null, fling = 0, drag = null;
  let asmT = -9, asmDir = 1;

  // ---- content, all of it from the normal page ----
  function readEntries(src) {
    return [...src.querySelectorAll('.project-entry')].map((a, i) => {
      const t = (q) => { const e = a.querySelector(q); return e ? e.textContent.trim() : ''; };
      const v = a.querySelector('.entry-shot video'), im = a.querySelector('.entry-shot img');
      return {
        el: a, color: COLS[i % COLS.length], num: t('.entry-num'), status: t('.entry-status'), stack: t('.entry-stack'),
        title: t('.entry-title'), tag: t('.entry-tagline'),
        links: [...a.querySelectorAll('.entry-meta-col a')],
        blocks: [...a.querySelectorAll('.story-block')],
        media: v || im, img: v ? v.getAttribute('poster') : im ? im.getAttribute('src') : '',
        cap: a.querySelector('.entry-shot figcaption'), chart: a.querySelector('.tap-chart'), demo: a.querySelector('.tap-demo')
      };
    });
  }

  function buildInfo(it) {
    const box = mk('article', 'cldf-pj-info');
    box.style.setProperty('--c', it.color);
    const top = mk('div', 'cldf-pj-meta', box);
    mk('b', '', top, '\u2605 ' + it.num);
    mk('span', 'cldf-pj-status', top, it.status);
    mk('span', '', top, it.stack);
    mk('h3', 'cldf-pj-title', box, it.title);
    mk('p', 'cldf-pj-tag', box, it.tag);
    const ln = mk('div', 'cldf-pj-links', box);
    it.links.forEach((a) => {
      const c = a.cloneNode(true);
      c.className = 'cldf-pj-btn';
      c.addEventListener('click', (e) => C.hit(e.clientX, e.clientY, 'perfect'));
      ln.append(c);
    });
    if (it.media) {
      const f = mk('figure', 'cldf-pj-shot', box), m = it.media.cloneNode(true);
      m.removeAttribute('id'); m.removeAttribute('style'); m.className = '';
      if (m.tagName === 'VIDEO') { m.muted = true; m.autoplay = false; if (C.reduced) m.controls = true; it.video = m; }
      else m.loading = 'eager';
      f.append(m);
      if (it.cap) mk('figcaption', '', f).innerHTML = it.cap.innerHTML;
    }
    it.blocks.forEach((b) => {
      const d = mk('div', 'cldf-pj-block', box);
      [...b.childNodes].forEach((n) => d.append(n.cloneNode(true)));
      d.querySelectorAll('[class]').forEach((n) => n.removeAttribute('class'));
    });
    if (it.chart) {
      const c = it.chart.cloneNode(true);
      c.className = 'cldf-pj-chart';
      box.append(c);
    }
    return box;
  }

  // ---- FUN60 toy ----
  const R = C.phone ? 13 : 19, S = R - 2, MAX = C.phone ? 90 : 220;
  let L = [], row = [], taps = 0, stockN = 0, userTapped = false, autoLeft = 0, lane = null, lane2 = null;
  function buildToy(it, parent) {
    const d = it.demo, box = mk('div', 'cldf-pj-toy', parent);
    const names = [...d.querySelectorAll('dt')].map((x) => x.textContent);
    const mkLane = (n, cls) => {
      const l = mk('div', 'cldf-pj-lane ' + cls, box), h = mk('div', 'cldf-pj-lanehead', l);
      mk('span', '', h, n);
      const out = mk('b', '', h, '0 taps, 0 letters');
      return { box: mk('div', 'cldf-pj-pit', l), out };
    };
    const a = mkLane(names[0] || 'Stock firmware', 'cldf-pj-stock');
    const side = mk('div', 'cldf-pj-side', box);
    const key = mk('button', 'cldf-pj-key', side, 'H');
    key.type = 'button';
    const p = d.querySelector('p');
    mk('p', 'cldf-pj-note', side, p ? p.textContent : '');
    const b = mkLane(names[1] || 'This firmware', 'cldf-pj-mine');
    key.addEventListener('click', () => { tap(true); const r = key.getBoundingClientRect(); C.hit(r.left + r.width / 2, r.top + r.height / 2, 'great'); });
    toy = { box, key, a, b, extras: d.dataset.extras || '0' };
  }
  function tap(user) {
    if (!toy) return;
    if (user) userTapped = true;
    const n = 1 + (Number(toy.extras[Math.floor(Math.random() * toy.extras.length)]) || 0);
    taps++; stockN += n;
    toy.a.out.textContent = taps + ' taps, ' + stockN + ' letters';
    toy.b.out.textContent = taps + ' taps, ' + taps + ' letters';
    if (C.reduced) return;
    toy.key.animate([{ transform: 'translateY(9px) scale(.95)' }, { transform: 'none' }], { duration: 130 });
    if (!lane) return;
    for (let i = 0; i < n; i++) {
      const x = lane.x + lane.w * (0.3 + Math.random() * 0.4), y = lane.y - 10 - i * 30, vx = (Math.random() - 0.5) * 6;
      L.push({ x, y, px: x - vx, py: y - 5, a: Math.random() * 6, extra: i > 0, life: 1, out: false });
    }
    if (n > 2) C.shake(n * 2);
    row.push(0);
    if (row.length > 80) row.shift();
  }
  function measure() {
    if (!stage || C.reduced) return;
    W = stage.clientWidth || 1; H = stage.clientHeight || 1;
    for (const c of [tri, toyCv]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    if (!toy) return;
    const o = stage.getBoundingClientRect();
    const rel = (e) => { const r = e.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; };
    lane = rel(toy.a.box); lane2 = rel(toy.b.box);
  }
  function physics(k) {
    if (!lane) return;
    const floor = H - 50, lx = lane.x + R, rx = lane.x + lane.w - R, ly = lane.y + lane.h - R, wall = lane.y + lane.h * 0.3;
    let live = 0;
    for (const o of L) if (o.life === 1) live++;
    for (const o of L) {
      if (live > MAX && o.life === 1) { o.life = 0.99; live--; }
      if (o.life < 1) o.life -= 0.04 * k;
      const vx = clamp((o.x - o.px) * 0.985, -16, 16), vy = clamp((o.y - o.py) * 0.985, -22, 22);
      o.px = o.x; o.py = o.y;
      o.x += vx; o.y += vy + 0.6 * k;
      o.a += vx / R;
    }
    for (let i = L.length - 1; i >= 0; i--) if (L[i].life <= 0) L.splice(i, 1);
    // ponytail: all pairs, 220 letters is about 24k checks a pass; use a grid if MAX grows
    for (let it = 0; it < 3; it++) {
      for (let i = 0; i < L.length; i++) {
        const p = L[i];
        for (let j = i + 1; j < L.length; j++) {
          const q = L[j], dx = q.x - p.x;
          if (dx > 2 * R || dx < -2 * R) continue;
          const dy = q.y - p.y, d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R || d2 < 1e-4) continue;
          const d = Math.sqrt(d2), m = (2 * R - d) / d * 0.45;
          p.x -= dx * m; p.y -= dy * m; q.x += dx * m; q.y += dy * m;
        }
      }
      for (const o of L) {
        if (!o.out) {
          if (o.x < lx) o.x = lx;
          if (o.y > ly) { const v = o.y - o.py; o.y = ly; o.py = ly + v * 0.3; o.px += (o.x - o.px) * 0.2; }
          if (o.x > rx) {
            if (o.y > wall) o.x = rx;
            else { o.out = true; o.px = o.x - 5 - Math.random() * 9; }
          }
        } else {
          if (o.x < rx + 2 * R + 4) o.x = rx + 2 * R + 4;
          if (o.x > W - R) o.x = W - R;
          if (o.y > floor - R) { const v = o.y - o.py; o.y = floor - R; o.py = o.y + v * 0.4; }
        }
      }
    }
  }
  function drawToy(dt) {
    tox.clearRect(0, 0, W, H);
    if (sel !== 0 || !lane) return;
    tox.font = '900 ' + Math.round(R * 1.4) + 'px "Torus Pro", sans-serif';
    tox.textAlign = 'center'; tox.textBaseline = 'middle';
    for (const o of L) {
      const c = Math.cos(o.a), s = Math.sin(o.a);
      tox.globalAlpha = clamp(o.life, 0, 1);
      tox.setTransform(c, s, -s, c, o.x, o.y);
      tox.fillStyle = o.extra ? '#ff6666' : '#e8eef4';
      tox.fillRect(-S, -S, S * 2, S * 2);
      tox.fillStyle = '#0a0e12';
      tox.fillText('H', 0, 1);
    }
    tox.setTransform(1, 0, 0, 1, 0, 0);
    tox.globalAlpha = 1;
    const fit = Math.max(1, Math.floor((lane2.w - 12) / (R * 2))), from = Math.max(0, row.length - fit), y = lane2.y + lane2.h - R - 7;
    for (let i = from; i < row.length; i++) {
      row[i] = Math.min(1, row[i] + dt * 5);
      const yy = y - (1 - row[i] * row[i]) * lane2.h, x = lane2.x + R + 6 + (i - from) * R * 2;
      tox.fillStyle = '#b2ff66'; tox.fillRect(x - S, yy - S, S * 2, S * 2);
      tox.fillStyle = '#0a0e12'; tox.fillText('H', x, yy + 1);
    }
  }

  // ---- triangles behind everything ----
  const T = [];
  function drawTri(dt) {
    trx.clearRect(0, 0, W, H);
    trx.fillStyle = trx.strokeStyle = items[sel] ? items[sel].color : '#8c66ff';
    trx.lineWidth = 2;
    const sp = (1 + C.pulse * 2.5 + C.over * 2) * dt;
    for (const t of T) {
      t.y -= t.v * sp;
      if (t.y < -0.25) { t.y = 1.15; t.x = Math.random(); }
      const x = t.x * W + (C.mouse ? C.mouse.nx * t.s * -0.12 : 0), y = t.y * H, r = t.s;
      trx.globalAlpha = t.o;
      trx.beginPath(); trx.moveTo(x, y - r); trx.lineTo(x + r * 0.87, y + r / 2); trx.lineTo(x - r * 0.87, y + r / 2); trx.closePath();
      if (t.fill) trx.fill(); else trx.stroke();
    }
    trx.globalAlpha = 1;
  }

  // ---- selection. C.root's scroll is the only source of truth ----
  const A = 0.05, B = 0.9;
  function range() { return Math.max(1, secEl.offsetHeight - C.root.clientHeight); }
  function topOf(i) {
    const y = secEl.getBoundingClientRect().top - C.root.getBoundingClientRect().top + C.root.scrollTop;
    return y + (A + B * i / (items.length - 1)) * range();
  }
  function setY(y) { C.root.scrollTo({ top: y, behavior: 'instant' }); }
  function go(i) { fling = 0; aim = topOf(clamp(i, 0, items.length - 1)); }

  function select(i, quiet) {
    if (i === sel) return;
    const old = items[sel], it = items[i];
    if (old) { old.info.classList.remove('cldf-on'); old.bar.classList.remove('cldf-on'); old.bg.classList.remove('cldf-on'); if (old.video) old.video.pause(); }
    sel = i;
    it.info.classList.add('cldf-on'); it.bar.classList.add('cldf-on'); it.bg.classList.add('cldf-on');
    it.info.scrollTop = 0;
    bgNum.textContent = it.num;
    stage.style.setProperty('--c', it.color);
    if (toy) toy.box.classList.toggle('cldf-on', i === 0);
    if (i === 0) { autoLeft = 6; L = []; row = []; measure(); }
    play();
    if (!quiet && visible) {
      C.hit(C.phone ? W / 2 : W * 0.72, C.phone ? 130 : H / 2, 'great');
      C.sfx('tick');
    }
  }
  function play() {
    const v = items[sel] && items[sel].video;
    if (v && visible) { const p = v.play(); if (p) p.catch(() => {}); }
  }

  function bindWheel() {
    wheel.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const b = e.target.closest('.cldf-pj-bar');
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, last: C.phone ? e.clientX : e.clientY, moved: false, v: 0, t: e.timeStamp, bar: b };
      aim = null; fling = 0;
      try { wheel.setPointerCapture(e.pointerId); } catch (_) {}
    });
    wheel.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const c = C.phone ? e.clientX : e.clientY, d = drag.last - c;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true; drag.last = c;
      // one bar of drag equals one step of the song list
      const px = d / (C.phone ? W * 0.62 : 128) * range() * B / (items.length - 1);
      const dt = Math.max(1, e.timeStamp - drag.t) / 1000;
      drag.v = drag.v * 0.6 + (px / dt) * 0.4; drag.t = e.timeStamp;
      setY(clamp(C.root.scrollTop + px, topOf(0), topOf(items.length - 1)));
    });
    const end = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const d = drag; drag = null;
      if (e.type === 'pointercancel') return;
      if (!d.moved) { if (d.bar) go(items.findIndex((x) => x.bar === d.bar)); }
      else if (e.timeStamp - d.t < 90) fling = clamp(d.v, -5200, 5200);
      else go(Math.round(vp));
    };
    wheel.addEventListener('pointerup', end);
    wheel.addEventListener('pointercancel', end);
    wheel.addEventListener('click', (e) => {
      const b = e.detail === 0 && e.target.closest('.cldf-pj-bar');
      if (b) go(items.findIndex((x) => x.bar === b));
    });
    C.root.addEventListener('wheel', () => { aim = null; fling = 0; }, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (!visible || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '')) return;
      const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (d && sel + d >= 0 && sel + d < items.length) { e.preventDefault(); if (!e.repeat || aim === null) go(sel + d); }
      else if ((e.key === 'h' || e.key === 'H') && sel === 0 && !e.repeat && toy) toy.key.click();
    });
  }

  function mount(st, src, sec) {
    stage = st;
    if (!src) return;
    secEl = (sec && sec.nodeType ? sec : null) || st.closest('.cldf-sec') || st.parentElement;
    items = readEntries(src);
    if (!items.length) return;
    st.classList.add('cldf-pj');
    const head = src.querySelector('.section-heading');

    if (C.reduced) {
      st.classList.add('cldf-pj-flat');
      if (head) mk('h2', 'cldf-pj-head', st).innerHTML = head.innerHTML;
      items.forEach((it) => { st.append(buildInfo(it)); if (it.demo) buildToy(it, st); });
      return;
    }
    bgs = mk('div', 'cldf-pj-bgs', st);
    bgNum = mk('div', 'cldf-pj-num', st);
    tri = mk('canvas', 'cldf-pj-cv', st); trx = tri.getContext('2d');
    if (head) mk('h2', 'cldf-pj-head', st).innerHTML = head.innerHTML;
    wheel = mk('div', 'cldf-pj-wheel', st);
    items.forEach((it, i) => {
      it.bg = mk('div', 'cldf-pj-bg', bgs);
      if (it.img) it.bg.style.backgroundImage = 'url("' + it.img + '")';
      it.info = buildInfo(it); st.append(it.info);
      const b = it.bar = mk('button', 'cldf-pj-bar', wheel);
      b.type = 'button'; b.style.setProperty('--c', it.color);
      const th = mk('span', 'cldf-pj-thumb', b, it.img ? '' : it.num);
      if (it.img) th.style.backgroundImage = 'url("' + it.img + '")';
      const tx = mk('span', 'cldf-pj-txt', b);
      mk('b', '', tx, it.title); mk('span', '', tx, it.stack);
      const s = mk('span', 'cldf-pj-stars', tx);
      mk('i', '', s, '\u2605 ' + it.num); mk('em', '', s, '\u2605'.repeat(i + 1)); mk('u', '', s, it.status);
    });
    if (items[0].demo) buildToy(items[0], st);
    toyCv = mk('canvas', 'cldf-pj-cv cldf-pj-front', st); tox = toyCv.getContext('2d');
    for (let i = 0, n = Math.round(44 * C.q) + 6; i < n; i++) T.push({ x: Math.random(), y: Math.random() * 1.3, s: 20 + Math.random() * Math.random() * 190, v: 0.03 + Math.random() * 0.09, o: 0.06 + Math.random() * 0.2, fill: Math.random() < 0.6 });
    bindWheel();
    select(0, true);
    measure();
    C.on('resize', () => setTimeout(measure, 60));
    C.on('assemble', () => { asmT = C.t; asmDir = 1; setTimeout(measure, 1300); });
    C.on('rewind', () => { asmT = C.t; asmDir = -1; });
    C.on('enter', () => { asmT = C.t; asmDir = 1; });
    C.on('beat', (e) => { if (visible && sel === 0 && !userTapped && autoLeft > 0 && (e && e.n) % 2 === 0) tap(false); });
  }

  function frame(s) {
    if (C.reduced || sel < 0) return;
    const dt = s.dt || C.dt || 0.016, n = items.length - 1;
    // keys, clicks and flings all just move the scroll
    if (fling) {
      setY(C.root.scrollTop + fling * dt);
      if ((fling > 0 && s.p >= A + B) || (fling < 0 && s.p <= A)) go(fling > 0 ? n : 0);
      fling *= Math.exp(-3.2 * dt);
      if (Math.abs(fling) < 260) { fling = 0; if (s.p > 0.02 && s.p < 0.98) go(Math.round(clamp((s.p - A) / B, 0, 1) * n)); }
    } else if (aim !== null) {
      const cur = C.root.scrollTop, d = aim - cur;
      if (Math.abs(d) < 2) { setY(aim); aim = null; }
      else setY(cur + (Math.abs(d) < 12 ? Math.sign(d) * Math.min(Math.abs(d), 3) : d * (1 - Math.exp(-13 * dt))));
    }
    const pos = clamp((s.p - A) / B, 0, 1) * n, near = Math.round(pos), f = pos - near;
    select(near);
    const want = near + f * Math.abs(f) * 2;            // sticks to a panel, snaps between them
    vp += (want - vp) * (1 - Math.exp(-12 * dt));

    const as = asmDir > 0 ? clamp((C.t - asmT) / 1.2, 0, 1) : 1 - clamp((C.t - asmT) / 1.2, 0, 1);
    const inn = s.inn == null ? 1 : s.inn, pu = C.pulse * C.kiai;
    for (let i = 0; i <= n; i++) {
      const d = i - vp, ad = Math.abs(d), pull = Math.max(0, 1 - ad), b = items[i].bar;
      const late = (1 - ease(as * 1.6 - i * 0.08)) + (1 - ease(inn * 1.5 - ad * 0.08));
      if (C.phone) {
        b.style.transform = 'translate3d(' + (d * W * 0.62 + late * W) + 'px,0,' + (-ad * 130) + 'px) rotateY(' + clamp(-d * 32, -75, 75) + 'deg) scale(' + (1 + pull * pu * 0.03) + ')';
      } else {
        b.style.transform = 'translate3d(' + (ad * ad * 13 - pull * 95 + late * 900) + 'px,0,-620px) rotateX(' + clamp(-d * 14.5, -88, 88) + 'deg) translateZ(' + (620 + pull * (70 + pu * 26)) + 'px) rotateY(' + (-9 + pull * 6) + 'deg) skewX(-9deg)';
      }
      b.style.opacity = clamp(1.25 - ad * 0.2, 0, 1);
      b.style.zIndex = 20 - Math.round(ad * 2);
    }
    const mx = C.mouse ? C.mouse.nx : 0, my = C.mouse ? C.mouse.ny : 0;
    bgs.style.transform = 'translate3d(' + (-mx * 26) + 'px,' + (-my * 18 - (s.p - 0.5) * 90) + 'px,0) scale(' + (1.14 + pu * 0.022) + ')';
    bgNum.style.transform = 'translate3d(' + (mx * 46) + 'px,' + (my * 24 - f * 260) + 'px,0) rotate(-9deg) scale(' + (1 + pu * 0.05) + ')';
    drawTri(dt);
    if (sel === 0) { if (autoLeft > 0 && s.vis > 0.7) autoLeft -= dt; physics(Math.min(2, dt * 60)); }
    drawToy(dt);
  }

  C.section({
    id: 'projects', src: 'projects', label: 'Projects', color: 'purple', vh: 5, mount, frame,
    show() { visible = true; if (!C.reduced && sel >= 0) { if (!userTapped) autoLeft = 6; measure(); play(); } },
    hide() { visible = false; drag = null; aim = null; fling = 0; items.forEach((i) => i.video && i.video.pause()); }
  });
})();
