(function () {
  'use strict';
  const C = window.CLDF;
  if (!C || !C.section) return;
  const NS = 'http://www.w3.org/2000/svg', TAU = Math.PI * 2;
  const RANK = { SS: '#de31ae', S: '#02b5c3', A: '#88da20', B: '#e3b130', C: '#ff8e5d', D: '#ff5a5a' };
  const BEAT = 60000 / C.BPM;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (v) => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[,#%\s]/g, '')); return isFinite(n) ? n : null; };
  const int = (v) => Math.round(v).toLocaleString('en-US');
  const grade = (r) => { r = String(r || '').toUpperCase(); return r[0] === 'X' || r === 'SS' || r === 'SSH' ? 'SS' : RANK[r[0]] ? r[0] : 'D'; };
  function el(tag, cls, text, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function svg(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  const STATS = [
    ['Global', 'global_rank', (v) => '#' + int(v), 'blue'],
    ['Malaysia', 'country_rank', (v) => '#' + int(v), 'lime'],
    ['pp', 'pp', int, 'pink'],
    ['Accuracy', 'hit_accuracy', (v) => v.toFixed(2) + '%', 'yellow'],
    ['Plays', 'play_count', int, 'purple'],
  ];
  const SEGS = [['D', 0, 70], ['C', 70, 80], ['B', 80, 90], ['A', 90, 95], ['S', 95, 99], ['SS', 99, 100]];

  let root, res, bg, wall, drum, head2, cv, g, src, nameA, avatar, lvl, ringBox, ringFill, ringNum, best, stamp;
  let cells = [], cols = [], dataKey = '', bestKey = '', data = null;
  let step = -1, live = false, armed = false, lastP = -1, dirty = false;

  /* numbers */
  const rolls = [];
  function roll(node, to, fmt, dur) {
    let r = node._r;
    if (!r) { r = node._r = { node, cur: 0 }; }
    r.from = r.cur; r.to = to; r.fmt = fmt; r.t = 0; r.dur = dur || 0.9;
    if (C.reduced) { r.cur = to; node.textContent = fmt(to); return; }
    if (rolls.indexOf(r) < 0) rolls.push(r);
  }
  function tickRolls(dt) {
    for (let i = rolls.length - 1; i >= 0; i--) {
      const r = rolls[i];
      r.t += dt;
      const k = clamp(r.t / r.dur, 0, 1);
      r.cur = k >= 1 ? r.to : r.from + (r.to - r.from) * (1 - Math.pow(1 - k, 4));
      r.node.textContent = r.fmt(r.cur);
      if (k >= 1) rolls.splice(i, 1);
    }
  }

  /* fireworks: pooled, drawn as streaks in colour and age buckets */
  const MAX = C.phone ? 500 : 1500;
  const px = new Float32Array(MAX), py = new Float32Array(MAX), vx = new Float32Array(MAX), vy = new Float32Array(MAX),
    age = new Float32Array(MAX), ttl = new Float32Array(MAX), pc = new Uint8Array(MAX);
  const FC = ['#66ccff', '#8c66ff', '#b2ff66', '#ff66aa', '#ffcc22', '#ff6666'];
  let head = 0, alive = 0;
  const shells = [];
  function spark(x, y, a, sp, col, life) {
    const i = head; head = (head + 1) % MAX;
    px[i] = x; py[i] = y; vx[i] = Math.cos(a) * sp; vy[i] = Math.sin(a) * sp;
    age[i] = 0; ttl[i] = life; pc[i] = col;
  }
  function launch() {
    if (shells.length > 9) return;
    const x = C.w * (0.08 + Math.random() * 0.84);
    shells.push({ x, y: C.h + 10, ty: C.h * (0.1 + Math.random() * 0.35), t: 0, col: (Math.random() * 6) | 0 });
  }
  function burst(x, y, col, n, power) {
    for (let i = 0; i < n; i++) {
      const inner = i % 3 === 0;
      spark(x, y, (i / n) * TAU + Math.random() * 0.1, power * (inner ? 0.45 : 0.85 + Math.random() * 0.2), inner ? (col + 4) % 6 : col, 0.9 + Math.random() * 0.8);
    }
  }
  function drawFx(dt) {
    if (!alive && !shells.length && !dirty) return;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, cv.width, cv.height);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.t += dt * 1000 / (BEAT * 2);
      const k = clamp(s.t, 0, 1), e = 1 - (1 - k) * (1 - k), y = C.h + (s.ty - C.h) * e;
      g.globalAlpha = 0.9; g.strokeStyle = FC[s.col]; g.lineWidth = 4;
      g.beginPath(); g.moveTo(s.x, y); g.lineTo(s.x, y + 90 * (1 - k) + 6); g.stroke();
      if (k >= 1) { burst(s.x, s.ty, s.col, C.phone ? 50 : 130, 520 + Math.random() * 260); shells.splice(i, 1); C.sfx('clap'); }
    }
    const drag = Math.exp(-2.1 * dt);
    alive = 0;
    for (let i = 0; i < MAX; i++) {
      if (age[i] >= ttl[i]) continue;
      age[i] += dt; alive++;
      vx[i] *= drag; vy[i] = vy[i] * drag + 260 * dt;
      px[i] += vx[i] * dt; py[i] += vy[i] * dt;
    }
    if (alive) for (let c = 0; c < 6; c++) {
      g.strokeStyle = FC[c];
      for (let b = 0; b < 4; b++) {
        g.globalAlpha = 1 - b * 0.24; g.lineWidth = 3.4 - b * 0.6;
        g.beginPath();
        for (let i = 0; i < MAX; i++) {
          if (pc[i] !== c || age[i] >= ttl[i] || ((age[i] / ttl[i] * 4) | 0) !== b) continue;
          g.moveTo(px[i], py[i]); g.lineTo(px[i] - vx[i] * 0.045 - 0.5, py[i] - vy[i] * 0.045);
        }
        g.stroke();
      }
    }
    dirty = alive > 0 || shells.length > 0;
  }

  /* pieces */
  function mods(list, parent) {
    const box = el('span', 'cldf-rh-mods', null, parent);
    (Array.isArray(list) ? list : []).forEach((m) => {
      const a = String(m && m.acronym ? m.acronym : m).toUpperCase();
      if (!a || a === 'NM') return;
      el('b', 'cldf-rh-mod', a, box).style.setProperty('--m', /^(HR|HD|DT|NC|FL|SD|PF|BL|AC)$/.test(a) ? C.COL.red : /^(EZ|NF|HT|DC)$/.test(a) ? C.COL.lime : /^(DA|CL|TD|RD|MR)$/.test(a) ? C.COL.purple : C.COL.blue);
    });
  }
  function mapLink(s, cls, parent) {
    const a = el('a', cls, s.title || '', parent);
    if (s.beatmap_id) { a.href = 'https://osu.ppy.sh/beatmaps/' + encodeURIComponent(s.beatmap_id); a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }
  function playBtn(s, parent) {
    if (!s.beatmapset_id) return;
    const b = el('button', 'cldf-rh-play', null, parent);
    b.type = 'button';
    b.dataset.beatmapsetId = s.beatmapset_id;
    b.setAttribute('aria-label', 'Preview ' + (s.title || ''));
    b.addEventListener('click', (e) => {
      if (window.toggleAudioPreview) window.toggleAudioPreview(s.beatmapset_id);
      C.hit(e.clientX || C.mouse.x, e.clientY || C.mouse.y, 'perfect');
    });
  }
  const acc = (s) => { const a = num(s.accuracy); return a == null ? '' : a.toFixed(2) + '%'; };
  const pp = (s) => { const p = num(s.pp); return p == null ? '' : Math.round(p) + 'pp'; };
  const combo = (s) => { const c = num(s.max_combo); return c == null ? '' : int(c) + 'x'; };

  function buildBest(s) {
    best.textContent = '';
    const G = grade(s.rank), info = el('div', 'cldf-rh-binfo', null, best);
    const top = el('div', 'cldf-rh-btop', null, info);
    el('span', 'cldf-rh-no', '#' + (s.rank_index || 1), top);
    mods(s.mods, top);
    playBtn(s, top);
    mapLink(s, 'cldf-rh-btitle', info);
    el('div', 'cldf-rh-bsub', (s.artist || '') + '  [' + (s.difficulty || '') + ']', info);
    const nums = el('div', 'cldf-rh-bnums', null, info);
    [['pp', pp(s).replace('pp', '')], ['Accuracy', acc(s)], ['Combo', combo(s)]].forEach((p) => {
      const d = el('div', null, null, nums);
      el('small', null, p[0], d); el('b', null, p[1], d);
    });
    const box = el('div', 'cldf-rh-stampbox', null, best);
    box.style.setProperty('--g', RANK[G]);
    const sp = svg('svg', { viewBox: '-100 -100 200 200', class: 'cldf-rh-splat', 'aria-hidden': 'true' }, box);
    svg('circle', { r: 66, fill: 'none', stroke: RANK[G], 'stroke-width': 7 }, sp);
    for (let i = 0; i < 38; i++) {
      const a = Math.random() * TAU, r = 64 + Math.pow(Math.random(), 2) * 34;
      svg('circle', { cx: Math.cos(a) * r, cy: Math.sin(a) * r, r: 1 + Math.random() * 6 * (1.4 - r / 100), fill: RANK[G] }, sp);
    }
    const letter = el('div', 'cldf-rh-grade', G, box);
    if (G === 'SS') letter.classList.add('is-ss');
    stamp = { box, sp, letter };
    box.style.visibility = C.reduced || step > 7 ? '' : 'hidden';
    if (s.beatmapset_id) setImg(bg, 'https://assets.ppy.sh/beatmaps/' + s.beatmapset_id + '/covers/cover@2x.jpg');
  }
  function setImg(img, url) {
    if (img.getAttribute('src') === url) return;
    img.onerror = () => { img.style.visibility = 'hidden'; };
    img.onload = () => { img.style.visibility = ''; };
    img.src = url;
  }
  function buildWall(list) {
    drum.textContent = ''; cols = [];
    const rows = C.reduced ? 1 : C.h < 660 ? 2 : C.phone ? 4 : 3;
    drum.style.setProperty('--rows', rows);
    let col = null;
    list.forEach((s, i) => {
      if (i % rows === 0) { const c = el('div', 'cldf-rh-col', null, drum); col = { e: c, imgs: [], vis: true }; cols.push(col); }
      const G = grade(s.rank), p = el('div', 'cldf-rh-panel', null, col.e);
      p.style.setProperty('--g', RANK[G]);
      const im = el('img', 'cldf-rh-cover', null, p);
      im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
      if (s.beatmapset_id) {
        const u = 'https://assets.ppy.sh/beatmaps/' + s.beatmapset_id + '/covers/list.jpg';
        if (C.reduced) setImg(im, u); else col.imgs.push([im, u]);
      }
      const b = el('div', 'cldf-rh-pbody', null, p);
      const t = el('div', 'cldf-rh-ptop', null, b);
      el('span', 'cldf-rh-no', '#' + (s.rank_index || i + 2), t);
      mapLink(s, 'cldf-rh-ptitle', t);
      el('div', 'cldf-rh-psub', (s.artist || '') + '  [' + (s.difficulty || '') + ']', b);
      const n = el('div', 'cldf-rh-pnums', null, b);
      el('b', null, pp(s), n); el('span', null, acc(s), n); el('span', null, combo(s), n);
      mods(s.mods, n);
      playBtn(s, p);
      el('div', 'cldf-rh-pgrade', G, p);
      let last = -9;
      p.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch' || C.t - last < 1.5) return;
        last = C.t; C.hit(e.clientX, e.clientY, 'great');
      });
    });
    lastP = -1;
  }

  function setAcc(a) {
    roll(ringNum, a, (v) => v.toFixed(2) + '%', 1.4);
    ringFill.style.strokeDashoffset = 100 - clamp(a, 0, 100);
  }
  function update(d) {
    if (!d || !root) return;
    data = d;
    if (d.username) nameA.textContent = d.username;
    if (d.avatar_url) setImg(avatar, d.avatar_url);
    const L = num(d.level && d.level.current != null ? d.level.current : d.level);
    if (L != null) lvl.textContent = 'Lv ' + Math.floor(L);
    STATS.forEach((st, i) => { const v = num(d[st[1]]); if (v != null && (C.reduced || step > i)) roll(cells[i].n, v, st[2]); });
    const a = num(d.hit_accuracy);
    if (a != null && (C.reduced || step > 5)) setAcc(a);
    const ts = Array.isArray(d.top_scores) ? d.top_scores.filter(Boolean) : [];
    if (!ts.length) return;
    const bk = JSON.stringify(ts[0]), wk = JSON.stringify(ts.slice(1));
    if (bk !== bestKey) { bestKey = bk; buildBest(ts[0]); }
    if (wk !== dataKey) { dataKey = wk; buildWall(ts.slice(1)); }
  }

  /* the slam sequence, one step a beat: a thing falls for one beat and lands on the next */
  function reset() {
    step = -1; armed = false; shells.length = 0; age.fill(9); alive = 0; dirty = true; rolls.length = 0;
    if (C.reduced || !root) return;
    cells.forEach((c) => { c.e.style.visibility = 'hidden'; if (c.n._r) c.n._r.cur = 0; });
    if (ringNum._r) ringNum._r.cur = 0;
    ringNum.textContent = '0.00%';
    ringFill.style.strokeDashoffset = 100;
    if (stamp) stamp.box.style.visibility = 'hidden';
  }
  function wave(node) {
    node.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(2.6)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.1,.8,.3,1)' });
  }
  function drop(node, scale, dur, rot) {
    node.animate([{ transform: 'scale(' + scale + ') rotate(' + rot + 'deg)', opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }], { duration: dur, easing: 'cubic-bezier(.6,0,.9,.5)' });
  }
  function onBeat() {
    if (!live || !armed || C.reduced || !data) return;
    step++;
    if (step >= 1 && step <= 5) {
      const i = step - 1, v = num(data[STATS[i][1]]);
      if (v != null) roll(cells[i].n, v, STATS[i][2]);
      wave(cells[i].w); C.shake(9); C.sfx('stamp');
    }
    if (step < 5) { cells[step].e.style.visibility = ''; drop(cells[step].e, 7, BEAT, step % 2 ? 9 : -9); }
    if (step === 6) { const a = num(data.hit_accuracy); if (a != null) setAcc(a); C.sfx('whoosh'); }
    if (step === 8 && stamp) { stamp.box.style.visibility = ''; stamp.sp.style.opacity = 0; drop(stamp.letter, 8, BEAT * 2, 24); }
    if (step === 10 && stamp) {
      stamp.sp.style.opacity = '';
      stamp.sp.animate([{ transform: 'scale(.2) rotate(-40deg)' }, { transform: 'scale(1.25) rotate(4deg)', offset: 0.45 }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.1,.8,.3,1)' });
      C.shake(26); C.sfx('boom'); C.sfx('finish');
      const r = stamp.box.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, 3, C.phone ? 60 : 200, 1100);
    }
    if (step >= 10 && step < 19) launch();
  }

  function mount(stage, srcEl) {
    src = srcEl || document.createElement('div');
    root = el('div', 'cldf-rh' + (C.reduced ? ' is-flat' : ''), null, stage);
    bg = el('img', 'cldf-rh-bg', null, root); bg.alt = '';
    el('div', 'cldf-rh-shade', null, root);
    cv = el('canvas', 'cldf-rh-fx', null, root); cv.setAttribute('aria-hidden', 'true');
    g = cv.getContext('2d');
    size();

    res = el('div', 'cldf-rh-res', null, root);
    const hd = el('div', 'cldf-rh-head', null, res);
    const h = src.querySelector('.section-heading');
    const pl = el('div', 'cldf-rh-player', null, hd);
    avatar = el('img', 'cldf-rh-avatar', null, pl); avatar.alt = '';
    const oi = src.querySelector('.player-avatar'); if (oi) setImg(avatar, oi.src);
    const pt = el('div', null, null, pl);
    const on = src.querySelector('.player-name');
    nameA = el('a', 'cldf-rh-name', on ? on.textContent : '', pt);
    nameA.href = on ? on.href : 'https://osu.ppy.sh/users/14671577'; nameA.target = '_blank'; nameA.rel = 'noopener';
    const sub = el('div', 'cldf-rh-lv', 'osu! standard · ', pt);
    const ol = src.querySelector('#osu-level');
    lvl = el('span', null, ol ? ol.textContent : '', sub);
    if (h) { const t = h.cloneNode(true); t.className = 'cldf-rh-h2'; t.removeAttribute('id'); hd.appendChild(t); }

    const mid = el('div', 'cldf-rh-mid', null, res);
    ringBox = el('div', 'cldf-rh-ring', null, mid);
    const s = svg('svg', { viewBox: '-110 -110 220 220', 'aria-hidden': 'true' }, ringBox);
    const rot = svg('g', { transform: 'rotate(-90)' }, s);
    svg('circle', { r: 78, class: 'cldf-rh-track' }, rot);
    const grad = svg('linearGradient', { id: 'cldf-rh-grad', x1: 0, y1: 0, x2: 1, y2: 1 }, svg('defs', {}, s));
    svg('stop', { offset: 0, 'stop-color': C.COL.blue }, grad); svg('stop', { offset: 1, 'stop-color': C.COL.lime }, grad);
    ringFill = svg('circle', { r: 78, pathLength: 100, class: 'cldf-rh-fill', stroke: 'url(#cldf-rh-grad)' }, rot);
    SEGS.forEach((q) => {
      svg('circle', { r: 97, pathLength: 100, fill: 'none', stroke: RANK[q[0]], 'stroke-width': 7, 'stroke-dasharray': Math.max(0.4, q[2] - q[1] - 0.5) + ' 100', 'stroke-dashoffset': -q[1] }, rot);
      if (q[0] === 'SS') return;
      const a = (q[1] + q[2]) / 200 * TAU - Math.PI / 2;
      const t = svg('text', { x: Math.cos(a) * 97, y: Math.sin(a) * 97 + 4, class: 'cldf-rh-seg', fill: '#fff' }, s);
      t.textContent = q[0];
    });
    const rc = el('div', 'cldf-rh-rc', null, ringBox);
    el('small', null, 'Accuracy', rc);
    ringNum = el('b', null, '…', rc);
    best = el('div', 'cldf-rh-best', null, mid);

    const row = el('dl', 'cldf-rh-stats', null, res);
    cells = STATS.map((st) => {
      const wrap = el('div', 'cldf-rh-cellw', null, row);
      const w = el('i', 'cldf-rh-wave', null, wrap);
      const e = el('div', 'cldf-rh-cell', null, wrap);
      wrap.style.setProperty('--c', C.COL[st[3]]);
      el('dt', null, st[0], e);
      return { e, w, n: el('dd', null, '…', e) };
    });

    wall = el('div', 'cldf-rh-wall', null, root);
    const lt = src.querySelector('.ledger-title');
    head2 = el('h3', 'cldf-rh-h3', lt && lt.firstChild ? lt.firstChild.textContent : 'Top plays', wall);
    drum = el('div', 'cldf-rh-drum', null, wall);
    if (!C.reduced) wall.style.visibility = 'hidden';

    reset();
    C.on('osu', update);
    C.on('beat', onBeat);
    C.on('resize', () => { size(); if (data) buildWall((data.top_scores || []).filter(Boolean).slice(1)); });
    C.on('exit', () => { live = false; reset(); });
    if (C.osu) update(C.osu);
  }
  let colW = 560;
  function size() {
    cv.width = C.w; cv.height = C.h; lastP = -1;
    colW = C.phone || C.w < 760 ? C.w * 0.9 : clamp(C.w * 0.292, 400, 640);
    root.style.setProperty('--cw', (colW - 26) + 'px');
  }

  function frame(s) {
    if (C.reduced || !root) return;
    live = true;
    if (!armed && s.inn > 0.7 && s.p < 0.45) armed = true;
    tickRolls(s.dt);
    drawFx(s.dt);

    const out = smooth((s.p - 0.36) / 0.1), come = smooth((s.p - 0.41) / 0.09);
    ringBox.style.transform = 'scale(' + (1 + C.pulse * 0.025).toFixed(4) + ')';
    if (stamp && step > 10) stamp.letter.style.transform = 'scale(' + (1 + C.pulse * 0.07).toFixed(4) + ')';
    head2.style.transform = 'scale(' + (1 + C.pulse * 0.03).toFixed(4) + ')';
    bg.style.transform = 'scale(' + (1.12 + s.p * 0.25 + C.pulse * 0.008).toFixed(4) + ') translate3d(' + (-C.mouse.nx * 14).toFixed(1) + 'px,' + (-C.mouse.ny * 10).toFixed(1) + 'px,0)';

    if (lastP !== s.p) {
      res.style.visibility = out >= 1 ? 'hidden' : '';
      res.style.opacity = 1 - out;
      wall.style.visibility = come <= 0 ? 'hidden' : '';
      wall.style.opacity = come;
      lastP = s.p;
    }
    res.style.transform = 'perspective(1200px) translateZ(' + (out * 700).toFixed(1) + 'px) rotateY(' + (C.mouse.nx * 3).toFixed(2) + 'deg) rotateX(' + (-C.mouse.ny * 2).toFixed(2) + 'deg)';
    if (come <= 0 || !cols.length) return;

    /* inside of a drum of score panels, each column rests a moment in front of you */
    const raw = clamp((s.p - 0.47) / 0.5, 0, 1) * Math.max(0, cols.length - (C.w < 760 ? 1 : 2)), fl = Math.floor(raw), pos = fl + smooth(raw - fl);
    const TH = 0.27, R = colW / TH, tilt = clamp(C.scroll.v / 260, -9, 9);
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i], d = i - pos, a = d * TH, vis = Math.abs(d) < 3.4;
      if (vis !== c.vis) { c.vis = vis; c.e.style.visibility = vis ? '' : 'hidden'; }
      if (Math.abs(d) < 5 && c.imgs.length) { c.imgs.forEach((m) => setImg(m[0], m[1])); c.imgs.length = 0; }
      if (!vis) continue;
      const z = R * (1 - Math.cos(a)) - (1 - come) * 1800 + C.pulse * (i % 2 ? 14 : 5);
      c.e.style.transform = 'translate3d(' + (R * Math.sin(a)).toFixed(1) + 'px,' + (Math.sin(i * 1.7) * 6).toFixed(1) + 'px,' + z.toFixed(1) + 'px) rotateY(' + (-a * 57.3 + C.mouse.nx * 2).toFixed(2) + 'deg) rotateZ(' + (tilt * 0.15).toFixed(2) + 'deg)';
    }
  }

  C.section({ id: 'rhythm', src: 'rhythm', label: 'Rhythm', color: 'pink', vh: 3.5, mount, frame, show() { live = true; }, hide() { live = false; reset(); } });
})();
