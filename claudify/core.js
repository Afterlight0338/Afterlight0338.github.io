// claudify core: the shared clock, animation loop, sections, HUD and data.
// Every set piece registers through CLDF.section() and is called from this one loop.
(function () {
  'use strict';
  if (window.CLDF) return;

  const BPM = 174; // 2.9 beats a second: stays under 3 light changes a second
  const COL = { blue: '#66ccff', purple: '#8c66ff', lime: '#b2ff66', pink: '#ff66aa', yellow: '#ffcc22', red: '#ff6666' };
  const RGB = {};
  for (const k in COL) RGB[k] = [1, 3, 5].map(i => parseInt(COL[k].slice(i, i + 2), 16) / 255);

  const handlers = {};
  const sections = [];
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const C = window.CLDF = {
    BPM, COL, RGB, t: 0, dt: 0, beat: 0, phase: 0, pulse: 0, bar: 0,
    kiai: 0, over: 0, overdrive: false, combo: 0, maxCombo: 0, score: 0, hits: 0, misses: 0,
    reduced: document.documentElement.dataset.motion !== 'on', phone: matchMedia('(max-width: 760px), (pointer: coarse)').matches,
    q: 1, w: innerWidth, h: innerHeight, dpr: 1,
    mouse: { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0, sx: innerWidth / 2, sy: innerHeight / 2, down: false, speed: 0 },
    scroll: { y: 0, v: 0, p: 0 },
    osu: null, presence: { status: 'offline', title: '', desc: '', spotify: false, time: '', fill: '0%' },
    root: null, audio: null, soundOn: false, active: false, sections,
    on(name, fn) { (handlers[name] ||= []).push(fn); },
    emit(name, data) {
      for (const fn of handlers[name] || []) {
        try { fn(data); } catch (e) { report(name, e); }
      }
    },
    section(def) { sections.push(Object.assign({ vh: 1, label: def.id, color: 'blue' }, def)); },
    hit, shake(px) { if (!C.reduced) shakeAmp = Math.min(26, Math.max(shakeAmp, px)); },
    sfx(name) { if (C.soundOn && C.audio) try { C.audio.sfx(name); } catch (e) { report('sfx', e); } },
    scrollTo(id) {
      const s = sections.find(x => x.id === id);
      if (s && s.sec) C.root.scrollTo({ top: s.top, behavior: C.reduced ? 'auto' : 'smooth' });
    },
    enter, assemble, rewind, exit,
  };
  C.q = C.reduced || C.phone ? 0.35 : 1;

  const failed = new Set();
  function report(where, e) {
    if (failed.has(where + e.message)) return;
    failed.add(where + e.message);
    console.warn('claudify:', where, e);
  }

  // ---------------------------------------------------------------- combo
  let overUntil = 0;
  let nextOver = 100;
  const VALUE = { perfect: 300, great: 100, ok: 50, miss: 0 };

  function hit(x, y, kind = 'perfect') {
    if (!C.active) return;
    if (kind === 'miss') {
      C.misses++;
      if (C.combo > 0) C.emit('break', { n: C.combo });
      C.combo = 0;
      nextOver = 100;
      C.sfx('miss');
    } else {
      C.combo++;
      C.hits++;
      C.maxCombo = Math.max(C.maxCombo, C.combo);
      C.score += VALUE[kind] * (1 + C.combo / 25) * (C.overdrive ? 2 : 1);
      C.sfx('hit');
      if (C.combo >= nextOver) { // 100, 200, 300…
        nextOver = C.combo - C.combo % 100 + 100;
        overUntil = C.t + 20;
        if (!C.overdrive) { C.overdrive = true; C.root.classList.add('is-over'); C.emit('overdrive', { on: true }); C.sfx('finish'); C.shake(18); }
      }
    }
    C.emit('hit', { x, y, kind });
    C.emit('combo', { n: C.combo });
  }

  // ---------------------------------------------------------------- world
  let shaker, hud, el = {}, built = false;

  function build() {
    built = true;
    const root = C.root = document.createElement('div');
    root.id = 'cldf';
    root.tabIndex = -1;
    root.setAttribute('role', 'main');
    if (C.reduced) root.classList.add('is-still');
    if (C.phone) root.classList.add('is-phone');
    shaker = document.createElement('div');
    shaker.className = 'cldf-world';
    root.append(shaker);

    const ORDER = ['hero', 'profile', 'projects', 'workstation', 'tablet', 'rhythm', 'lore', 'blog', 'stage'];
    sections.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
    document.body.append(root);

    for (const s of sections) {
      const sec = document.createElement('section');
      sec.className = 'cldf-sec';
      sec.id = 'cldf-' + s.id;
      sec.setAttribute('aria-label', s.label);
      sec.style.setProperty('--vh', s.vh);
      sec.style.setProperty('--c', COL[s.color]);
      const stage = document.createElement('div');
      stage.className = 'cldf-stage';
      sec.append(stage);
      shaker.append(sec);
      Object.assign(s, { sec, stage, on: false, state: { p: 0, vis: 0, inn: 0, dt: 0, t: 0 } });
      try { s.mount(stage, s.src ? $(s.src) : null, sec); } catch (e) { report('mount ' + s.id, e); }
    }
    buildHud();
    listen();
    measure();
  }

  function buildHud() {
    hud = document.createElement('div');
    hud.className = 'cldf-hud';
    hud.innerHTML = `
      <div class="cldf-hp" aria-hidden="true"><i></i></div>
      <div class="cldf-score" aria-hidden="true"><b>00000000</b><span>100.00%</span></div>
      <button type="button" class="cldf-sound" aria-pressed="false"><i aria-hidden="true"></i><span>Sound off</span></button>
      <nav class="cldf-line" aria-label="Song timeline"><div class="cldf-line-fill"></div></nav>`;
    document.body.append(hud);
    el = {
      hp: hud.querySelector('.cldf-hp i'), score: hud.querySelector('.cldf-score b'), acc: hud.querySelector('.cldf-score span'),
      sound: hud.querySelector('.cldf-sound'), line: hud.querySelector('.cldf-line'), fill: hud.querySelector('.cldf-line-fill'),
    };
    for (const s of sections) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = s.id === 'stage' ? 'Stage' : s.label; // the last two marks sit close together
      b.style.setProperty('--c', COL[s.color]);
      b.addEventListener('click', () => C.scrollTo(s.id));
      el.line.append(b);
      s.mark = b;
    }
    el.sound.addEventListener('click', () => {
      C.soundOn = !C.soundOn;
      el.sound.setAttribute('aria-pressed', C.soundOn);
      el.sound.lastElementChild.textContent = C.soundOn ? 'Sound on' : 'Sound off';
      C.emit('sound', { on: C.soundOn });
    });
  }

  function measure() {
    C.w = innerWidth;
    C.h = innerHeight;
    C.dpr = Math.min(devicePixelRatio || 1, C.phone ? 1.25 : 1.5);
    let top = 0;
    for (const s of sections) {
      s.height = s.sec.offsetHeight;
      s.top = top;
      top += s.height;
    }
    C.max = Math.max(1, top - C.h);
    for (const s of sections) if (s.mark) s.mark.style.left = clamp(s.top / C.max, 0, 1) * 100 + '%';
  }

  function listen() {
    addEventListener('resize', () => { if (!C.active) return; measure(); C.emit('resize'); });
    new ResizeObserver(() => { if (C.active) measure(); }).observe(shaker); // unpinned sections grow when data and images arrive
    const m = C.mouse;
    addEventListener('pointermove', e => { m.x = e.clientX; m.y = e.clientY; }, { passive: true });
    addEventListener('pointerdown', e => { m.x = e.clientX; m.y = e.clientY; m.down = true; }, { passive: true });
    for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => { m.down = false; }, { passive: true });
    document.addEventListener('visibilitychange', () => { last = 0; });
  }

  // ---------------------------------------------------------------- live data, mirrored from the normal page
  let fed = false;
  function feed() {
    if (fed) return;
    fed = true;
    const read = () => {
      const txt = id => ($(id)?.textContent || '').trim();
      C.presence = {
        status: ($('lanyard-pip')?.className || '').replace('status-dot', '').trim() || 'offline',
        title: txt('sidecar-activity-title'), desc: txt('sidecar-activity-desc'),
        spotify: !!$('sidecar-spotify') && !$('sidecar-spotify').hidden,
        time: txt('spotify-time'), fill: $('spotify-fill')?.style.width || '0%',
      };
      C.emit('presence', C.presence);
    };
    read();
    const box = document.querySelector('.presence');
    if (box) new MutationObserver(read).observe(box, { subtree: true, childList: true, characterData: true, attributes: true });

    const osu = d => { if (d && d.pp) { C.osu = Object.assign({}, C.osu, d); C.emit('osu', C.osu); } };
    fetch('/data/osu.json').then(r => r.json()).then(osu).catch(() => {}).then(() =>
      fetch('https://osu-api-proxy.mfarrishahk.workers.dev/api/osu?user=14671577', { signal: AbortSignal.timeout(5000) })
        .then(r => r.json()).then(j => {
          if (!j.success) return;
          if (!j.data.top_scores?.length) delete j.data.top_scores;
          osu(j.data);
        })).catch(() => {}); // the snapshot stays
  }

  // ---------------------------------------------------------------- loop
  let raf = 0, last = 0, lastBeat = -1, shakeAmp = 0, shownScore = 0, current = null, hudT = 0;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const real = last ? (now - last) / 1000 : 0.016;
    last = now;
    const dt = C.dt = Math.min(real, 0.05);
    C.t += dt;
    C.beat = C.t * BPM / 60;
    const n = Math.floor(C.beat);
    C.phase = C.beat - n;
    C.bar = n >> 2;

    // scroll
    const y = C.root.scrollTop;
    C.scroll.v += ((y - C.scroll.y) / Math.max(dt, 0.004) - C.scroll.v) * Math.min(1, dt * 10);
    C.scroll.y = y;
    C.scroll.p = clamp(y / C.max, 0, 1);

    // pointer
    const m = C.mouse;
    const k = Math.min(1, dt * 12);
    const ox = m.sx, oy = m.sy;
    m.sx += (m.x - m.sx) * k;
    m.sy += (m.y - m.sy) * k;
    m.nx = m.x / C.w * 2 - 1;
    m.ny = m.y / C.h * 2 - 1;
    m.speed += (Math.hypot(m.sx - ox, m.sy - oy) / Math.max(dt, 0.004) - m.speed) * k;

    // which part of the song are we in
    let now_ = sections[0];
    for (const s of sections) if (y + C.h * 0.5 >= s.top) now_ = s;
    if (now_ !== current) {
      current?.mark?.classList.remove('on');
      current = now_;
      current?.mark?.classList.add('on');
      C.emit('section', { id: current?.id });
    }
    const quiet = current?.id === 'lore' ? 0 : 1;
    C.kiai += (quiet - C.kiai) * Math.min(1, dt * (quiet ? 1.6 : 3.5));
    C.pulse = C.reduced ? 0 : Math.exp(-C.phase * 4.5) * (n % 4 ? 0.7 : 1) * C.kiai;

    if (n !== lastBeat) { lastBeat = n; C.emit('beat', { n }); }
    if (C.overdrive && C.t > overUntil) { C.overdrive = false; C.root.classList.remove('is-over'); C.emit('overdrive', { on: false }); }
    C.over += ((C.overdrive ? 1 : 0) - C.over) * Math.min(1, dt * 5);

    for (const s of sections) {
      const a = (y + C.h - s.top) / C.h;          // 0 when its top reaches the bottom edge
      const b = (s.top + s.height - y) / C.h;     // 0 when its end leaves the top edge
      const on = a > 0 && b > 0;
      if (on !== s.on) {
        s.on = on;
        s.sec.classList.toggle('is-off', !on && !C.reduced);
        try { on ? s.show?.() : s.hide?.(); } catch (e) { report(s.id, e); }
      }
      if (!on) continue;
      const st = s.state;
      st.p = clamp((y - s.top) / Math.max(1, s.height - C.h), 0, 1);
      st.inn = clamp(a, 0, 1);
      st.vis = clamp(Math.min(a, b), 0, 1);
      st.dt = dt;
      st.t = C.t;
      if (s.frame) try { s.frame(st); } catch (e) { report(s.id + ' frame', e); }
    }

    // shake
    shakeAmp *= Math.exp(-dt * 7);
    if (shakeAmp > 0.3) shaker.style.translate = `${Math.sin(C.t * 91) * shakeAmp}px ${Math.cos(C.t * 77) * shakeAmp}px`;
    else if (shaker.style.translate) shaker.style.translate = '';

    // HUD, text at 10 fps is plenty
    el.fill.style.transform = `scaleX(${C.scroll.p})`;
    el.hp.style.transform = `scaleX(${0.82 + 0.18 * C.pulse})`;
    if ((hudT += dt) > 0.1) {
      hudT = 0;
      shownScore += (C.score - shownScore) * 0.5;
      el.score.textContent = String(Math.round(shownScore)).padStart(8, '0');
      el.acc.textContent = (C.hits + C.misses ? C.hits / (C.hits + C.misses) * 100 : 100).toFixed(2) + '%';
    }
    C.emit('frame', { t: C.t, dt });
  }

  // ---------------------------------------------------------------- open and close
  async function enter() {
    if (!built) build();
    C.root.hidden = hud.hidden = false;
    C.root.scrollTop = 0;
    C.active = true;
    measure();
    feed();
    last = 0;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
    C.emit('enter');
    C.emit('resize');
    // two frames: the world has really painted before the glass breaks
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  }

  function assemble() {
    document.documentElement.classList.add('cldf-live');
    C.root.focus({ preventScroll: true });
    C.emit('assemble');
  }

  async function rewind() {
    document.documentElement.classList.remove('cldf-live');
    C.emit('rewind');
    const from = C.root.scrollTop;
    if (C.reduced || from < 4) return;
    const ms = clamp(from / 30, 500, 1300);
    const near = C.h * 2;
    const t0 = performance.now();
    await new Promise(done => (function step() {
      const k = clamp((performance.now() - t0) / ms, 0, 1);
      // back a little, then cut to the start: racing through every section at once made the GPU drop its contexts
      const e = 1 - k * k * (3 - 2 * k);
      C.root.scrollTop = from < near * 2 ? from * e : e > 0.5 ? from - near * (1 - e) : near * e;
      k < 1 ? requestAnimationFrame(step) : done();
    })());
  }

  function exit() {
    cancelAnimationFrame(raf);
    C.active = false;
    if (C.overdrive) { C.overdrive = false; C.over = 0; C.root.classList.remove('is-over'); C.emit('overdrive', { on: false }); }
    for (const s of sections) if (s.on) { s.on = false; try { s.hide?.(); } catch (e) { report(s.id, e); } }
    if (C.soundOn) el.sound.click();
    C.emit('exit');
    C.root.hidden = hud.hidden = true;
    document.documentElement.classList.remove('cldf-live');
  }
})();
