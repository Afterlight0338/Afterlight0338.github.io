/* claudify: button, loader and the shatter / rewind transition.
   The only claudify file the normal page loads. Do not remove. */
(() => {
  'use strict';
  const V = 2, BEAT = 60000 / 174, NS = 'http://www.w3.org/2000/svg';
  const CSS = ['core', 'hero', 'profile', 'projects', 'workstation', 'tablet', 'rhythm', 'lore', 'stage', 'cursor'];
  const JS = ['core', 'audio', ...CSS.slice(1)];
  const html = document.documentElement;
  const page = document.querySelector('.site-canvas');
  const palettes = document.getElementById('palettes');
  if (!page || !palettes || document.getElementById('claudify-btn')) return;

  const motion = () => html.dataset.motion === 'on';
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const el = (cls, parent) => { const d = document.createElement('div'); d.className = cls; if (parent) parent.append(d); return d; };
  const svg = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.append(n); return n; };
  const done = a => a.finished.catch(() => {});
  const sfx = n => { try { window.CLDF.sfx(n); } catch { /* sound is optional */ } };
  const asset = (tag, props) => new Promise(r => { const n = Object.assign(document.createElement(tag), props); n.onload = n.onerror = () => r(); document.head.append(n); });

  /* ---------- the way in: a "?" swatch at the end of the palette row, then a dialog that wants "confirm" twice ---------- */
  const ask = document.createElement('button');
  ask.className = 'claudify-ask';
  ask.type = 'button';
  ask.title = '?';
  ask.setAttribute('aria-label', 'Claudify this website');
  ask.innerHTML = '<span>?</span>';

  const dialog = document.createElement('dialog');
  dialog.id = 'claudify-dialog';
  dialog.setAttribute('aria-labelledby', 'claudify-question');
  dialog.innerHTML = `
    <form>
      <p id="claudify-question" aria-live="polite"></p>
      <label for="claudify-word">Type <b>confirm</b></label>
      <input id="claudify-word" autocomplete="off" autocapitalize="none" spellcheck="false">
      <div class="claudify-row"><button type="button">Cancel</button><button type="submit" disabled></button></div>
      <details><summary>What the fuck?</summary><p>Basically, I was bored and wanted to burn extra usage, so I just told Claude to cook some bullshit up, coz why tf not? Well, it came up with that, I guess.</p></details>
    </form>`;
  const QUESTIONS = [
    'You are about to claudify this website. This turns it into something I told Claude to come up with in 10 minutes, unattended, with no rules. It is pure AI slop in there. Are you sure you want to claudify?',
    'Are you absolutely sure?',
    'Okay, you definitely want to see it. What\'s the password then?',
  ];
  const word = dialog.querySelector('input'), go = dialog.querySelector('[type=submit]');
  /* base67, state of the art security */
  const B67 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_.!~', PASSWORD = 'CQgM.0sTLo-5qAPEv1RV';
  const base67 = s => {
    let n = 0n, out = '';
    for (const b of new TextEncoder().encode(s)) n = n * 256n + BigInt(b);
    for (; n; n /= 67n) out = B67[Number(n % 67n)] + out;
    return out;
  };
  const label = dialog.querySelector('label'), last = QUESTIONS.length - 1;
  const answer = () => word.value.trim().toLowerCase();
  const typed = () => step === last ? base67(answer()) === PASSWORD : answer() === 'confirm';
  let step = 0;
  function question(n) {
    step = n;
    dialog.querySelector('#claudify-question').textContent = QUESTIONS[n];
    go.textContent = n === last ? 'Claudify' : 'Continue';
    label.innerHTML = n === last ? 'Password' : 'Type <b>confirm</b>';
    go.disabled = true;
    word.value = '';
    word.focus();
  }
  word.addEventListener('input', () => { go.disabled = step === last ? !answer() : !typed(); });
  dialog.querySelector('[type=button]').addEventListener('click', () => dialog.close());
  dialog.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    if (!typed()) { if (step === last && answer()) { label.textContent = 'Wrong password'; word.select(); } return; }
    if (step < last) return question(step + 1);
    dialog.close();
    toggle();
  });
  ask.addEventListener('click', () => {
    if (busy) return;
    load();
    dialog.querySelector('details').open = false;
    dialog.showModal();
    question(0);
  });

  /* ---------- the way out: only on screen while claudified ---------- */
  const btn = document.createElement('button');
  btn.id = 'claudify-btn';
  btn.type = 'button';
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-label', 'Rewind to the normal site');
  btn.innerHTML = '<span class="cfx-appr"></span><span class="cfx-disc"></span><span class="cfx-word">rewind</span>';
  asset('link', { rel: 'stylesheet', href: `/claudify/boot.css?v=${V}` }).then(() => { palettes.append(ask); document.body.append(dialog, btn); });

  let loading = null;
  const load = () => loading || (loading = Promise.all([
    ...CSS.map(n => asset('link', { rel: 'stylesheet', href: `/claudify/${n}.css?v=${V}` })),
    ...JS.map(n => asset('script', { src: `/claudify/${n}.js?v=${V}`, async: false })),
  ]));

  /* ---------- fracture: jittered sectors x rings with shared vertices ---------- */
  function fracture(cx, cy, W, H) {
    const small = W < 700, R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
    const rnd = k => (Math.random() - .5) * k;
    const angles = [], nMain = small ? 5 : 8, nRest = small ? 3 : 4;
    const span = Math.PI / 2 + .24, a0 = Math.atan2(H / 2 - cy, W / 2 - cx) - span / 2; /* most sectors point at the middle of the screen */
    for (let i = 0; i < nMain; i++) angles.push(a0 + span * (i + (i ? rnd(.6) : 0)) / nMain);
    for (let i = 0; i < nRest; i++) angles.push(a0 + span + (Math.PI * 2 - span) * i / nRest);
    const rings = small ? [.16, .42, .72, 3] : [.07, .17, .31, .49, .72, 3];
    const v = angles.map(a => rings.map((r, j) => {
      const last = j === rings.length - 1, rr = r * R * (last ? 1 : 1 + rnd(.34)), aa = a + (last ? 0 : rnd(.07));
      return [cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr];
    }));
    const clip = poly => {
      for (const [ax, lim, sign] of [[0, 0, 1], [0, W, -1], [1, 0, 1], [1, H, -1]]) {
        const out = [];
        poly.forEach((p, i) => {
          const q = poly[(i + 1) % poly.length], dp = (p[ax] - lim) * sign, dq = (q[ax] - lim) * sign;
          if (dp >= 0) out.push(p);
          if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
        });
        poly = out;
        if (poly.length < 3) return null;
      }
      return poly;
    };
    const shards = [];
    v.forEach((a, i) => {
      const b = v[(i + 1) % v.length];
      rings.forEach((_, j) => {
        const pts = clip(j ? [a[j - 1], a[j], b[j], b[j - 1]] : [[cx, cy], a[0], b[0]]);
        if (!pts) return;
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const x = Math.floor(Math.min(...xs)), y = Math.floor(Math.min(...ys));
        const w = Math.ceil(Math.max(...xs)) - x, h = Math.ceil(Math.max(...ys)) - y;
        if (w * h < 60) return;
        const mx = xs.reduce((s, n) => s + n, 0) / xs.length, my = ys.reduce((s, n) => s + n, 0) / ys.length;
        shards.push({ pts, x, y, w, h, dx: mx - cx, dy: my - cy, d: Math.hypot(mx - cx, my - cy) / R });
      });
    });
    const line = ps => 'M' + ps.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
    const cracks = v.map(a => ({ d: line([[cx, cy], ...a]), at: 0 }));
    rings.slice(0, -1).forEach((_, j) => v.forEach((a, i) => cracks.push({ d: line([a[j], v[(i + 1) % v.length][j]]), at: 40 + j * 35 })));
    return { shards, cracks };
  }

  /* ---------- one read of the live page, then pruned clones per shard ---------- */
  function snapshot(H) {
    const info = new Map(), frozen = new Map();
    for (const a of document.getAnimations()) {
      const t = a.effect && a.effect.target;
      if (!t || a.effect.pseudoElement || !page.contains(t)) continue;
      const c = getComputedStyle(t);
      frozen.set(t, { transform: c.transform, opacity: c.opacity, translate: c.translate, rotate: c.rotate, scale: c.scale });
    }
    (function walk(n) {
      const r = n.getBoundingClientRect(), c = getComputedStyle(n);
      const o = { l: r.left, t: r.top, r: r.right, b: r.bottom, gone: c.display === 'none', solid: null, sx: 0, sy: 0 };
      info.set(n, o);
      /* a clone has no scroller to stick to: remember how far down it has slid */
      if (c.position === 'sticky') { const p = n.parentNode, q = getComputedStyle(p); o.stick = r.top - p.getBoundingClientRect().top - parseFloat(q.paddingTop) - parseFloat(q.borderTopWidth); }
      if (o.gone) return o;
      if (n.scrollLeft || n.scrollTop) { o.sx = n.scrollLeft; o.sy = n.scrollTop; }
      if (!/^(inline$|table|contents|ruby)/.test(c.display) && !(n instanceof SVGElement)) {
        const border = c.boxSizing === 'border-box';
        o.solid = [border ? c.width : n.offsetWidth + 'px', border ? c.height : n.offsetHeight + 'px'];
      }
      /* far below or above the screen: no need to look inside when it can be replaced by a box */
      if (o.solid && (r.top > H + 400 || r.bottom < -400)) return o;
      if (!(n instanceof SVGElement)) for (const k of n.children) {
        const q = walk(k);
        if (q.gone || (q.r === q.l && q.b === q.t)) continue;
        o.l = Math.min(o.l, q.l); o.t = Math.min(o.t, q.t); o.r = Math.max(o.r, q.r); o.b = Math.max(o.b, q.b);
      }
      return o;
    })(page);
    const r = page.getBoundingClientRect();
    return { info, frozen, left: r.left, top: r.top, width: r.width, bg: getComputedStyle(document.body).backgroundColor };
  }

  const KEEP = /^(workstation|about|osu-pp|vivlos-art)$/; /* ids style.css selects on. The original comes first in the document, so lookups still find it */
  function cloneFor(n, box, snap, scrolls) {
    const o = snap.info.get(n);
    if (n instanceof SVGElement || !o) { const c = n.cloneNode(true); c.removeAttribute('id'); return c; }
    const tag = n.tagName, c = n.cloneNode(false);
    if (!KEEP.test(n.id)) c.removeAttribute('id');
    c.removeAttribute('name'); /* a copied radio or <details> would join the real group and uncheck or close the original */
    c.removeAttribute('autoplay');
    if (o.gone) { c.removeAttribute('src'); return c; }
    const f = snap.frozen.get(n);
    if (f) Object.assign(c.style, f);
    if (o.stick !== undefined) c.style.cssText += `;position:relative;top:${o.stick}px`;
    const M = 48, off = o.r < box.x - M || o.l > box.x + box.w + M || o.b < box.y - M || o.t > box.y + box.h + M;
    if (tag === 'VIDEO' || tag === 'AUDIO' || tag === 'IFRAME') { c.removeAttribute('src'); return c; }
    if (off && o.solid && n !== page) {
      const [w, h] = o.solid;
      c.style.cssText += `;box-sizing:border-box;width:${w};height:${h};min-width:${w};max-width:${w};min-height:${h};max-height:${h};visibility:hidden`;
      if (tag === 'IMG') { c.removeAttribute('src'); c.removeAttribute('srcset'); }
      return c;
    }
    if (tag === 'CANVAS') { try { if (n.width && n.height) c.getContext('2d').drawImage(n, 0, 0); } catch { /* unreadable canvas */ } return c; }
    if (tag === 'IMG') { c.loading = 'eager'; c.decoding = 'sync'; return c; }
    if (o.sx || o.sy) scrolls.push([c, o.sx, o.sy]);
    for (const k of n.childNodes) {
      if (k.nodeType === 3) c.append(k.cloneNode());
      else if (k.nodeType === 1) c.append(cloneFor(k, box, snap, scrolls));
    }
    return c;
  }

  async function buildShards(fx, cx, cy) {
    const W = innerWidth, H = innerHeight, F = fracture(cx, cy, W, H), snap = snapshot(H);
    const layer = el('cfx-shards', fx);
    layer.style.cssText = `perspective:1000px;perspective-origin:${cx}px ${cy}px`;
    F.layer = layer;
    F.shards.sort((a, b) => b.d - a.d); /* near ones on top */
    let i = 0;
    for (const s of F.shards) {
      const pts = s.pts.map(p => [p[0] - s.x, p[1] - s.y]);
      s.el = el('cfx-shard');
      s.el.style.cssText = `left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px`;
      const cut = el('cfx-cut', s.el);
      cut.style.clipPath = `polygon(${pts.map(p => p[0].toFixed(2) + 'px ' + p[1].toFixed(2) + 'px').join(',')})`;
      cut.style.background = snap.bg;
      const wrap = el('cfx-wrap', cut), scrolls = [];
      wrap.style.cssText = `left:${snap.left - s.x}px;top:${snap.top - s.y}px;width:${snap.width}px`;
      const copy = cloneFor(page, s, snap, scrolls);
      copy.removeAttribute('inert');
      wrap.append(copy);
      s.edge = svg('svg', { class: 'cfx-edge' }, s.el);
      svg('polygon', { points: pts.map(p => p.join()).join(' ') }, s.edge);
      layer.append(s.el);
      for (const [n, x, y] of scrolls) { n.scrollLeft = x; n.scrollTop = y; }
      if (++i % 4 === 0) await wait(0);
    }
    return F;
  }

  const SHATTER = 1500;
  function fly(F, reverse) {
    return Promise.all(F.shards.map(s => {
      const near = s.d < .4, j = () => Math.random() - .5, len = Math.hypot(s.dx, s.dy) || 1, ux = s.dx / len, uy = s.dy / len;
      const ax = (-uy + j() * .8).toFixed(2), ay = (ux + j() * .8).toFixed(2), az = (j() * .9).toFixed(2);
      const delay = s.d * 480, dur = near ? 780 + Math.random() * 180 : 900 + Math.random() * 120;
      const end = near
        ? `translate3d(${ux * 260 + j() * 160}px,${uy * 260 + j() * 160}px,${640 + Math.random() * 160}px) rotate3d(${ax},${ay},${az},${120 + Math.random() * 160}deg)`
        : `translate3d(${ux * 420 + j() * 300}px,${500 + Math.random() * 900}px,${-900 - Math.random() * 1700}px) rotate3d(${ax},${ay},${az},${160 + Math.random() * 260}deg)`;
      return done(s.el.animate([
        { transform: 'translate3d(0,0,0) rotate3d(' + [ax, ay, az] + ',0deg)', opacity: 1, easing: 'cubic-bezier(.1,.9,.3,1)' },
        { transform: `translate3d(${ux * 14}px,${uy * 14}px,${near ? 90 : 36}px) rotate3d(${ax},${ay},${az},${near ? 13 : 6}deg)`, opacity: 1, offset: .2, easing: 'cubic-bezier(.5,0,.9,.6)' },
        { opacity: 1, offset: .78 },
        { transform: end, opacity: 0 },
      ], { duration: dur, delay: reverse ? SHATTER - delay - dur : delay, direction: reverse ? 'reverse' : 'normal', fill: 'both' }));
    }));
  }

  const rootKeys = [
    { transform: 'scale(.35) rotate(-24deg)', opacity: .3 },
    { opacity: 1, offset: .3 },
    { transform: 'scale(1) rotate(0deg)', opacity: 1 },
  ];
  function rootFall(cx, cy, reverse) {
    const r = window.CLDF.root;
    if (!r) return Promise.resolve();
    const old = r.style.transformOrigin;
    r.style.transformOrigin = `${cx}px ${cy}px`;
    const a = r.animate(rootKeys, { duration: SHATTER - 100, easing: 'cubic-bezier(.16,.9,.25,1)', direction: reverse ? 'reverse' : 'normal', fill: 'both' });
    return done(a).then(() => () => { a.cancel(); r.style.transformOrigin = old; });
  }

  function crackLines(fx, F, reverse) {
    const s = svg('svg', { class: 'cfx-cracks' }, fx);
    return Promise.all(F.cracks.map(c => done(svg('path', { d: c.d, pathLength: 1 }, s).animate(
      [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
      { duration: 210, delay: reverse ? 0 : c.at * .4, easing: 'cubic-bezier(.2,.8,.4,1)', direction: reverse ? 'reverse' : 'normal', fill: 'both' })))).then(() => s);
  }

  function ring(fx, cx, cy, size, color, keys, opt) {
    const r = el('cfx-ring', fx);
    r.style.cssText = `width:${size}px;height:${size}px;left:${cx - size / 2}px;top:${cy - size / 2}px;border-color:${color}`;
    return done(r.animate(keys, { fill: 'both', ...opt })).then(() => r);
  }

  /* ---------- freezing and restoring the normal page ---------- */
  let on = false, busy = false, held = null, voidEl = null;
  function hold() {
    held = {
      y: scrollY, x: scrollX,
      clips: [...page.querySelectorAll('video')].filter(v => !v.paused),
      anims: document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && page.contains(a.effect.target)),
    };
    held.clips.forEach(v => v.pause());
    held.anims.forEach(a => a.pause());
  }
  function hidePage() {
    html.style.setProperty('--cldf-sb', innerWidth - html.clientWidth + 'px');
    html.classList.add('cldf-on');
    page.inert = true;
    if (!voidEl) { voidEl = document.createElement('div'); voidEl.id = 'claudify-void'; document.body.append(voidEl); }
  }
  function showPage() {
    html.classList.remove('cldf-on');
    html.style.removeProperty('--cldf-sb');
    if (!html.getAttribute('style')) html.removeAttribute('style');
    page.inert = false;
    if (voidEl) { voidEl.remove(); voidEl = null; }
    if (held) scrollTo({ top: held.y, left: held.x, behavior: 'instant' });
  }
  function release() {
    if (!held) return;
    held.anims.forEach(a => { try { a.play(); } catch { /* its element is gone */ } });
    held.clips.forEach(v => v.play().catch(() => {}));
    held = null;
  }
  const stop = e => e.preventDefault();
  const stopKey = e => { if (!e.ctrlKey && !e.metaKey && !e.altKey && !/^F\d/.test(e.key)) { e.preventDefault(); e.stopPropagation(); } };
  function makeFx() {
    const fx = document.createElement('div');
    fx.id = 'claudify-fx';
    fx.setAttribute('aria-hidden', 'true');
    document.body.append(fx);
    addEventListener('wheel', stop, { passive: false, capture: true });
    addEventListener('touchmove', stop, { passive: false, capture: true });
    addEventListener('keydown', stopKey, true);
    return fx;
  }
  function dropFx(fx) {
    fx.remove();
    removeEventListener('wheel', stop, { capture: true });
    removeEventListener('touchmove', stop, { capture: true });
    removeEventListener('keydown', stopKey, true);
  }
  function setBtn(state) {
    on = state;
    btn.setAttribute('aria-pressed', String(state));
  }
  const centre = n => { const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, Math.max(r.width, 64)]; };

  /* ---------- in ---------- */
  async function enter() {
    hold();
    if (!motion()) {
      await load();
      await window.CLDF.enter();
      await done(window.CLDF.root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }));
      hidePage(); setBtn(true); window.CLDF.assemble();
      return;
    }
    const fx = makeFx(), [cx, cy, size] = centre(ask);
    try {
      const slam = ring(fx, cx, cy, size, '#ff66aa',
        [{ transform: 'scale(6)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'scale(1)', opacity: 1 }], { duration: BEAT * 2, easing: 'linear' });
      const [appr, F] = await Promise.all([slam, buildShards(fx, cx, cy), load()]);
      if (!window.CLDF) throw new Error('claudify did not load');
      appr.remove();

      /* impact */
      sfx('finish');
      ['#ffffff', '#66ccff', '#ff66aa'].forEach((c, i) => ring(fx, cx, cy, size, c,
        [{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${4 + i * 2.5})`, opacity: 0 }], { duration: 420 + i * 130, easing: 'cubic-bezier(.1,.8,.3,1)' }));
      const perfect = el('cfx-perfect', fx);
      perfect.textContent = 'PERFECT';
      if (cy > innerHeight / 2) perfect.style.bottom = innerHeight - cy + size * .85 + 'px';
      else perfect.style.top = cy + size * .85 + 'px';
      perfect.animate([
        { transform: 'scale(.4) rotate(-8deg)', opacity: 0 }, { transform: 'scale(1.18) rotate(-5deg)', opacity: 1, offset: .12 },
        { transform: 'scale(1) rotate(-4deg)', opacity: 1, offset: .22 }, { transform: 'scale(1.05) rotate(-4deg)', opacity: 1, offset: .7 },
        { transform: 'scale(1.5) rotate(-2deg)', opacity: 0 }], { duration: 1150, fill: 'both' });
      F.shards.forEach(s => { s.edge.style.opacity = 0; });
      F.layer.classList.add('cfx-live');
      F.layer.animate([0, 14, -10, 6, -3, 0].map((k, i) => ({ transform: `translate(${k}px,${i % 2 ? -k : k * .6}px)` })), { duration: 260 });
      const cracks = await crackLines(fx, F);

      /* the hole opens */
      await window.CLDF.enter();
      hidePage();
      cracks.remove();
      F.shards.forEach(s => { s.edge.style.opacity = 1; });
      sfx('glitch'); sfx('boom');
      const flying = fly(F), falling = rootFall(cx, cy);
      setBtn(true);
      window.CLDF.assemble();
      const [, settle] = await Promise.all([flying, falling]);
      if (settle) settle();
    } finally { dropFx(fx); }
  }

  /* ---------- out ---------- */
  function vhs(fx) {
    const lines = el('cfx-vhs', fx), track = el('cfx-track', fx), tape = el('cfx-tape', fx), t0 = performance.now();
    lines.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    track.animate([{ transform: `translateY(${innerHeight}px)` }, { transform: 'translateY(-90px)' }], { duration: 1300, iterations: Infinity });
    let run = true;
    (function tick() {
      if (!run) return;
      const left = Math.max(0, 90 - (performance.now() - t0) / 30), p = n => String(Math.floor(n)).padStart(2, '0');
      tape.textContent = `◀◀ REWIND ${p(left / 60)}:${p(left % 60)}:${p(left * 24 % 24)}`;
      setTimeout(tick, 42);
    })();
    return () => { run = false; for (const n of [lines, track, tape]) done(n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'both' })).then(() => n.remove()); };
  }

  async function leave() {
    const C = window.CLDF;
    if (!motion()) {
      showPage();
      await done(C.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' })).then(() => C.exit());
      C.root.getAnimations().forEach(a => a.cancel());
      setBtn(false); release();
      return;
    }
    const fx = makeFx(), [cx, cy, size] = centre(btn);
    try {
      const endVhs = vhs(fx);
      sfx('whoosh');
      const [F] = await Promise.all([buildShards(fx, cx, cy), C.rewind()]);
      F.layer.classList.add('cfx-live');
      const [, settle] = await Promise.all([fly(F, true), rootFall(cx, cy, true)]);
      endVhs();
      await C.exit();
      if (settle) settle();
      showPage(); setBtn(false);
      F.layer.remove(); /* the real page is back underneath, only the cracks are left to heal */
      await Promise.all([
        crackLines(fx, F, true),
        ring(fx, cx, cy, size, '#66ccff', [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(6)', opacity: 0 }], { duration: BEAT * 1.5, easing: 'ease-out' }),
      ]);
    } finally { dropFx(fx); }
    release();
  }

  async function toggle() {
    if (busy) return;
    /* the set pieces are built for one motion setting: after the Animations switch changed, start over */
    if (!on && window.CLDF && window.CLDF.reduced === motion()) { sessionStorage.setItem('claudify', '1'); location.reload(); return; }
    busy = true;
    btn.classList.add('cfx-busy');
    try { await (on ? leave() : enter()); }
    catch (err) {
      /* never leave the visitor stuck: whatever broke, the normal site comes back */
      console.warn('claudify:', err);
      try { window.CLDF && window.CLDF.exit(); } catch { /* already broken */ }
      if (window.CLDF && window.CLDF.root) window.CLDF.root.getAnimations().forEach(a => a.cancel());
      showPage(); release(); setBtn(false);
    }
    btn.classList.remove('cfx-busy');
    busy = false;
  }

  btn.addEventListener('click', toggle);
  addEventListener('keydown', e => { if (e.key === 'Escape' && on && !e.defaultPrevented) toggle(); });
  try { if (sessionStorage.getItem('claudify')) { sessionStorage.removeItem('claudify'); addEventListener('load', toggle); } } catch { /* storage blocked */ }
  window.CLAUDIFY = { toggle, get on() { return on; } };
})();
