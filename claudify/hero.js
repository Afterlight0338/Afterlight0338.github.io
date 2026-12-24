(function () {
  'use strict';
  var C = window.CLDF;
  if (!C || !C.section) return;
  var EN = 'Afterlight', JP = 'アフターライト';
  var N = C.phone ? 14000 : 50000;
  var gl, cv, stage, plain, ready = false, dead = false;
  var P = {}, buf = [], simVAO = [], drawVAO = [], statB, emptyVAO, tf, cur = 0;
  var scene, b1, b2, b3, b4, W = 0, H = 0, asp = 1, half = false;
  var kick = 0, blast = 0, bx = 0, by = 0, scatter = 1, asm = 0, rewind = 0, travel = 0;

  var HEAD = '#version 300 es\nprecision highp float;\n';
  var SIM = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aVel;
layout(location=2) in vec4 aT; layout(location=3) in vec4 aR;
out vec3 vPos; out vec3 vVel;
uniform float dt,time,k,kick,blast,scatter,asp,push,rew; uniform vec2 mouse,bpos;
void main(){
  vec3 p=aPos,v=aVel; vec3 r=aR.xyz*2.-1.;
  if(scatter>.5){ p=vec3(r.x*asp*1.5,r.y*1.5,r.z*.6); v=vec3(-r.y,r.x,0.)*1.5; }
  vec3 tg=vec3(aT.xy,0.);
  float kk=k*(.65+.7*aR.w);
  if(rew>.5){ tg=vec3(asp*.93,-.9,0.); kk=22.*(.4+aR.w); }
  vec3 f=(tg-p)*kk;
  vec3 q=p*4.; float t=time*.9;
  f+=vec3(sin(q.y*1.7+t)+cos(q.y*3.1-t*1.3),sin(q.x*1.9-t)+cos(q.x*2.7+t*1.1),sin(q.x+q.y+t))*(.35+aR.w*.5);
  vec2 d=p.xy-mouse; float l=length(d)+1e-3;
  f.xy+=d/l*push*exp(-l*l*22.)*(.5+aR.w); f.z+=r.z*push*.4*exp(-l*l*22.);
  v+=f*dt;
  v+=vec3(normalize(aT.xy+r.xy*.35+1e-4),r.z)*kick*(.3+aR.w);
  if(blast>0.){ vec2 e=p.xy-bpos; float m=length(e)+.02; v+=vec3(e/m+r.xy*.5,r.z)*blast*exp(-m*1.6)*(.4+aR.w); }
  v*=exp(-dt*(1.1*sqrt(kk)+.6));
  float s=length(v); if(s>14.) v*=14./s;
  p+=v*dt; vPos=p; vVel=v; gl_Position=vec4(0.);
}`;
  var DRAW = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aVel;
layout(location=2) in vec4 aT; layout(location=3) in vec4 aR;
uniform float asp,size,dive,pulse,over,time; uniform vec3 cA,cB,cC,cD; out vec3 col;
void main(){
  vec3 p=aPos; float d=dive*dive;
  p.xy+=(aR.xy-.5)*d*1.6;
  float z=1.+p.z*.45-dive*(.55+aR.z*1.5);
  if(z<.04){ gl_Position=vec4(3.,3.,0.,1.); gl_PointSize=0.; col=vec3(0.); return; }
  p.xy*=(1.+pulse*.025)/z;
  gl_Position=vec4(p.x/asp,p.y,0.,1.);
  gl_PointSize=clamp(size*(.75+.7*aR.w)/z,1.,size*7.);
  float g=clamp(aT.x/asp*.62+.5+(aR.w-.5)*.35,0.,1.);
  vec3 e=mix(cA,cB,g); if(aR.y>.88) e=cC;
  if(over>.01) e=mix(e,mix(cD,cB,step(.5,fract(aR.x*3.+time))),over*.6);
  float hot=clamp(length(aVel)*.45,0.,1.);
  col=mix(mix(vec3(1.),e,.5),e,max(aT.z,hot))*(.95+.35*pulse)*smoothstep(.04,.3,z)*(1.-.35*hot);
}`;
  var DOT = HEAD + `in vec3 col; out vec4 o; void main(){ vec2 c=gl_PointCoord*2.-1.; float a=1.-smoothstep(.35,1.,dot(c,c)); o=vec4(col*a,a); }`;
  var QUAD = HEAD + `out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
  var BG = HEAD + `in vec2 uv; out vec4 o; uniform float asp,trav,pulse,dive,over; uniform vec2 look; uniform vec3 cA,cB,cC;
float tri(vec2 p){ p.x=abs(p.x); return max(p.x*.866+p.y*.5,-p.y); }
void main(){
  vec2 p=(uv*2.-1.)*vec2(asp,1.); vec3 c=vec3(.012,.017,.026);
  for(int i=0;i<9;i++){
    float a=trav+float(i), id=floor(a/9.)*9.+float(i), f=fract(a/9.);
    float z=mix(5.,.16,f); vec2 q=(p-look*.12*z)*z; float an=float(i)*.7+trav*.12;
    q=mat2(cos(an),-sin(an),sin(an),cos(an))*q;
    bool t=(i%3)==1; float d=t?tri(q)-.62:length(q)-1.;
    float w=.012+.012*z; float line=(1.-smoothstep(0.,w,abs(d)-.012*z*.6))+.22*exp(-abs(d)*9.);
    if(!t){ float s=atan(q.y,q.x)*24./6.28318; line*=.35+.65*step(.32,fract(s)); }
    vec3 k=(i%3)==0?cA:((i%3)==1?cB:cC);
    c+=k*line*smoothstep(0.,.35,f)*(1.-smoothstep(.8,1.,f))*(.34+.14*pulse+.25*dive+.12*over);
  }
  float ang=atan(p.y,p.x); float ray=pow(max(0.,sin(ang*9.+trav*.6)*sin(ang*5.-trav*.4)),4.);
  c+=mix(cA,cB,uv.x)*ray*.07*smoothstep(.3,1.6,length(p));
  c*=mix(.45,1.,smoothstep(.25,1.25,length(p*vec2(.6,1.3)-vec2(0.,.15))));
  o=vec4(c,1.);
}`;
  var BLUR = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D tx; uniform vec2 dir; uniform float cut;
void main(){ vec3 s=texture(tx,uv).rgb*.227; vec2 a=dir*1.385,b=dir*3.231;
 s+=(texture(tx,uv+a).rgb+texture(tx,uv-a).rgb)*.316+(texture(tx,uv+b).rgb+texture(tx,uv-b).rgb)*.0703;
 o=vec4(max(s-cut,0.),1.); }`;
  var COMP = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D tx,g1,g2; uniform float ca,warp,pulse;
void main(){
  vec2 c=uv-.5; float r=dot(c,c); vec2 u=.5+c*(1.-warp*(.5-r)); vec2 e=c*ca*(.3+r*3.);
  vec3 s=vec3(texture(tx,u+e).r,texture(tx,u).g,texture(tx,u-e).b);
  vec3 b=vec3(texture(g1,u+e*2.).r,texture(g1,u).g,texture(g1,u-e*2.).b)*.6+texture(g2,u).rgb*(.55+.25*pulse);
  s=1.-exp(-(s+b)*1.35); s*=1.-smoothstep(.18,.62,r)*.75; o=vec4(s,1.);
}`;

  function prog(vs, fs, feedback) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('hero shader: ' + gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    if (feedback) gl.transformFeedbackVaryings(p, feedback, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('hero link: ' + gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p: p, u: u };
  }
  function target(w, h, old) {
    if (old) { gl.deleteTexture(old.t); gl.deleteFramebuffer(old.f); }
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    var t = gl.createTexture(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t: t, f: f, w: w, h: h };
  }

  function family() { return getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || "'Torus Pro', sans-serif"; }

  function sample() {
    var vw = C.w || innerWidth, vh = C.h || innerHeight, sc = Math.min(1.5, 1600 / vw);
    var c = document.createElement('canvas'), w = c.width = Math.round(vw * sc), h = c.height = Math.round(vh * sc);
    var x = c.getContext('2d', { willReadFrequently: true }), fam = family();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.font = '900 100px ' + fam;
    var fs = Math.min(100 * w * .88 / x.measureText(EN).width, h * .46);
    var base = h * .47;
    x.font = '900 ' + fs + 'px ' + fam; x.fillText(EN, w / 2, base);
    var js = Math.max(fs * .3, Math.min(w * .1, 60 * sc));
    x.font = '900 ' + js + 'px ' + fam; x.fillText(JP, w / 2, base + fs * .24 + js * .85);
    var px = x.getImageData(0, 0, w, h).data, pts = [], split = base + fs * .24, e = Math.max(2, fs * .022 | 0);
    var on = function (i, j) { return i >= 0 && j >= 0 && i < w && j < h && px[(j * w + i) * 4 + 3] > 120; };
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) if (on(i, j)) {
      var ee = j > split ? 1 : e, ed = !(on(i - ee, j) && on(i + ee, j) && on(i, j - ee) && on(i, j + ee));
      var v = (j * w + i) * 2 + (ed ? 1 : 0); pts.push(v); if (j > split || ed) pts.push(v);
    }
    var a = new Float32Array(N * 8), L = pts.length || 1, A = vw / vh;
    for (var n = 0; n < N; n++) {
      var q = pts[Math.min(L - 1, (n + Math.random()) * L / N | 0)] || 0, idx = q >> 1, o = n * 8;
      a[o] = ((idx % w + Math.random()) / w * 2 - 1) * A;
      a[o + 1] = 1 - ((idx / w | 0) + Math.random()) / h * 2;
      a[o + 2] = q & 1; a[o + 3] = 0;
      a[o + 4] = Math.random(); a[o + 5] = Math.random(); a[o + 6] = Math.random(); a[o + 7] = Math.random();
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, statB); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  function size() {
    var d = Math.min(1.25, C.dpr || window.devicePixelRatio || 1), vw = C.w || innerWidth, vh = C.h || innerHeight;
    W = cv.width = Math.round(vw * d); H = cv.height = Math.round(vh * d); asp = W / H;
    scene = target(W, H, scene);
    b1 = target(W / 4, H / 4, b1); b2 = target(W / 4, H / 4, b2);
    b3 = target(W / 10, H / 10, b3); b4 = target(W / 10, H / 10, b4);
    sample();
  }

  function init() {
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    P.sim = prog(SIM, HEAD + 'out vec4 o; void main(){o=vec4(0.);}', ['vPos', 'vVel']);
    P.draw = prog(DRAW, DOT); P.bg = prog(QUAD, BG); P.blur = prog(QUAD, BLUR); P.comp = prog(QUAD, COMP);
    statB = gl.createBuffer(); emptyVAO = gl.createVertexArray(); tf = gl.createTransformFeedback();
    for (var i = 0; i < 2; i++) {
      buf[i] = gl.createBuffer(); simVAO[i] = gl.createVertexArray();
      gl.bindVertexArray(simVAO[i]);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf[i]); gl.bufferData(gl.ARRAY_BUFFER, N * 24, gl.DYNAMIC_COPY);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindBuffer(gl.ARRAY_BUFFER, statB);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 16);
    }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    size();
    return true;
  }

  function rgb(u, k) { var c = C.RGB[k]; gl.uniform3f(u, c[0], c[1], c[2]); }
  function pass(to, tex, dx, dy, cut) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h);
    gl.bindTexture(gl.TEXTURE_2D, tex.t);
    gl.uniform2f(P.blur.u.dir, dx, dy); gl.uniform1f(P.blur.u.cut, cut);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(s) {
    if (!ready || dead || C.reduced) return;
    var dt = Math.min(.033, C.dt || .016), u, pulse = C.pulse || 0, over = C.over || 0, dive = Math.max(0, Math.min(1, s.p || 0)), m = C.mouse;
    asm += dt;
    // Letters hang loose late in the beat, then snap when it lands.
    var k = asm < .4 ? 3 : asm < 1.3 ? 70 : 26 + 210 * Math.pow(pulse, 1.5);
    var mx = (m.sx / C.w * 2 - 1) * asp, my = 1 - m.sy / C.h * 2;
    var sp = Math.min(1, (m.speed || 0) / 1800);
    var b = C.beat || 0, ph = C.phase || 0;
    travel = Math.floor(b) + 1 - Math.pow(1 - ph, 3);

    gl.disable(gl.BLEND);
    u = P.sim.u; gl.useProgram(P.sim.p);
    gl.uniform1f(u.dt, dt); gl.uniform1f(u.time, C.t); gl.uniform1f(u.k, k); gl.uniform1f(u.kick, kick);
    gl.uniform1f(u.blast, blast); gl.uniform1f(u.scatter, scatter); gl.uniform1f(u.asp, asp);
    gl.uniform1f(u.push, 22 + sp * 190 + over * 30); gl.uniform1f(u.rew, rewind);
    gl.uniform2f(u.mouse, mx, my); gl.uniform2f(u.bpos, bx, by);
    kick = blast = scatter = 0;
    gl.bindVertexArray(simVAO[cur]);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buf[1 - cur]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, N); gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    cur = 1 - cur;

    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.f); gl.viewport(0, 0, W, H);
    gl.bindVertexArray(emptyVAO);
    u = P.bg.u; gl.useProgram(P.bg.p);
    gl.uniform1f(u.asp, asp); gl.uniform1f(u.trav, travel % 9000 + dive * 9); gl.uniform1f(u.pulse, pulse);
    gl.uniform1f(u.dive, dive); gl.uniform1f(u.over, over); gl.uniform2f(u.look, mx, my);
    rgb(u.cA, 'blue'); rgb(u.cB, 'pink'); rgb(u.cC, 'purple');
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(simVAO[cur]);
    u = P.draw.u; gl.useProgram(P.draw.p);
    gl.uniform1f(u.asp, asp); gl.uniform1f(u.size, Math.max(2, Math.sqrt(W * H / 1e6) * (C.phone ? 2.6 : 2.15)));
    gl.uniform1f(u.dive, dive); gl.uniform1f(u.pulse, pulse); gl.uniform1f(u.over, over); gl.uniform1f(u.time, C.t);
    rgb(u.cA, 'blue'); rgb(u.cB, 'pink'); rgb(u.cC, 'purple'); rgb(u.cD, 'yellow');
    gl.drawArrays(gl.POINTS, 0, N);
    gl.disable(gl.BLEND);

    gl.bindVertexArray(emptyVAO); gl.useProgram(P.blur.p); gl.uniform1i(P.blur.u.tx, 0);
    pass(b1, scene, 1 / b1.w, 0, .16); pass(b2, b1, 0, 1 / b1.h, 0);
    pass(b3, b2, 1.4 / b3.w, 0, 0); pass(b4, b3, 0, 1.4 / b3.h, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    u = P.comp.u; gl.useProgram(P.comp.p);
    gl.bindTexture(gl.TEXTURE_2D, scene.t);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b2.t);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, b4.t);
    gl.uniform1i(u.tx, 0); gl.uniform1i(u.g1, 1); gl.uniform1i(u.g2, 2);
    gl.uniform1f(u.ca, .004 + pulse * .012 + over * .014 + dive * .012); gl.uniform1f(u.warp, .08 + pulse * .05 + dive * .5);
    gl.uniform1f(u.pulse, pulse);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Leave no scene texture bound where the next frame renders into it.
    gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
  }

  function showPlain() {
    dead = true;
    if (cv) cv.style.display = 'none';
    if (plain) return;
    plain = document.createElement('h1'); plain.className = 'cldf-hero-plain'; plain.textContent = EN;
    var j = document.createElement('span'); j.lang = 'ja'; j.textContent = JP; plain.appendChild(j);
    var sr = stage.querySelector('h1.cldf-sr'); if (sr) sr.remove();
    stage.insertBefore(plain, stage.firstChild);
  }

  function mount(st, src) {
    stage = st;
    var m = src && src.querySelector('.site-manifesto');
    if (m && m.textContent.trim()) {
      var l = document.createElement('p'); l.className = 'cldf-hero-line'; l.textContent = m.textContent.trim().replace(/\s+/g, ' ');
      st.appendChild(l);
    }
    if (C.reduced) { st.classList.add('cldf-hero-static'); showPlain(); return; }
    var h = document.createElement('h1'); h.className = 'cldf-sr'; h.textContent = EN + ' / ' + JP;
    cv = document.createElement('canvas'); cv.className = 'cldf-hero-gl'; cv.setAttribute('aria-hidden', 'true');
    st.insertBefore(cv, st.firstChild); st.insertBefore(h, cv);
    cv.addEventListener('webglcontextlost', showPlain);
    st.addEventListener('pointerdown', function (e) {
      bx = (e.clientX / C.w * 2 - 1) * asp; by = 1 - e.clientY / C.h * 2; blast = 7;
      C.hit(e.clientX, e.clientY, 'perfect'); C.shake(8);
    });
    var go = function () {
      if (ready || dead) return;
      try { if (init()) { ready = true; scatter = 1; asm = 0; } else showPlain(); }
      catch (err) { console.warn(err); showPlain(); }
    };
    var f = '900 100px ' + family();
    Promise.race([Promise.all([document.fonts.load(f, EN), document.fonts.load(f, JP)]), new Promise(function (r) { setTimeout(r, 1500); })]).then(go, go);
    var rt; C.on('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (ready && !dead) size(); }, 120); });
    C.on('beat', function (e) {
      var n = e && e.n || 0; kick = n % 4 === 0 ? .6 : .16;
      if (n % 16 === 0 && visible) C.shake(6);
    });
    C.on('assemble', function () { rewind = 0; scatter = 1; asm = 0; });
    C.on('rewind', function () { rewind = 1; });
    C.on('enter', function () { rewind = 0; });
    C.on('exit', function () { rewind = 0; });
    C.on('overdrive', function (e) { if (e && e.on) { bx = by = 0; blast = 9; } });
  }

  var visible = false;
  C.section({ id: 'hero', src: 'about', label: 'Afterlight', color: 'blue', vh: 2, mount: mount, frame: frame,
    show: function () { visible = true; }, hide: function () { visible = false; } });
})();
