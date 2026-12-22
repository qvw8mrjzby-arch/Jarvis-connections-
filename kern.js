/* Jarvis-Kern 2 – die Punktkugel aus dem Brain-Kern, jetzt auf der Grafikkarte.
   Gleicher Look (Gold, drehbare Kugel), aber ~16.000 Punkte, Plasma im Inneren, Umlaufbahnen, Datenströme
   und für jeden Zustand eine eigene Bewegung. Keine Bibliothek, läuft offline.

   const kern = new JarvisKern(canvas);              // Canvas füllt sein Elternelement
   kern.farbe('242,186,60');
   kern.zustand('arbeitet', { pct: 40 });            // ruht | hoert | denkt | arbeitet | spricht | fertig | fehler
   kern.pegel(0.6);                                  // Lautstärke 0–1 (Mikrofon oder Stimme), optional
   kern.schritt(dt); kern.malen();                   // je Bild                                             */
(() => {
  const ZUSTAND = {
    //          Ausschlag, Körnung, Tempo, Drehung, Verdrehung, Lichtband, Strom, Richtung, Ringe, Größe, Plasma
    ruht:     { amp: .022, freq: 1.6, tempo: .22, dreh: .12, twist: 0,   band: 0,   strom: .10, richt: 1,  ring: .16, form: 1,    plasma: .45 },
    hoert:    { amp: .045, freq: 2.2, tempo: .50, dreh: .08, twist: 0,   band: 0,   strom: .45, richt: 1,  ring: .30, form: 1.03, plasma: .60 },
    denkt:    { amp: .105, freq: 2.9, tempo: .85, dreh: .55, twist: 1.5, band: 0,   strom: .20, richt: 1,  ring: 1.5, form: .90,  plasma: 1.0 },
    arbeitet: { amp: .034, freq: 3.4, tempo: .60, dreh: .34, twist: .25, band: 1,   strom: 1,   richt: 1,  ring: .85, form: .98,  plasma: .80 },
    spricht:  { amp: .060, freq: 1.9, tempo: 1.1, dreh: .15, twist: 0,   band: 0,   strom: .55, richt: -1, ring: .40, form: 1.02, plasma: .95 },
    fertig:   { amp: .018, freq: 1.6, tempo: .25, dreh: .20, twist: 0,   band: 0,   strom: .15, richt: -1, ring: .30, form: 1.04, plasma: .75 },
    fehler:   { amp: .120, freq: 6.0, tempo: 1.9, dreh: .05, twist: .5,  band: 0,   strom: 0,   richt: 1,  ring: .08, form: .95,  plasma: .55 },
  };
  const NAMEN = { ruht: 'Bereit', hoert: 'Hört zu', denkt: 'Denkt nach', arbeitet: 'Arbeitet', spricht: 'Spricht', fertig: 'Fertig', fehler: 'Fehler' };
  const VIOLETT = [180, 140, 255]; // Fehler wie im Brain-Kern: violett, weil Rot eine Akzentfarbe sein kann

  const RAUSCHEN = `
  vec3 h3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return -1.+2.*fract(sin(p)*43758.5453);}
  float ns(vec3 p){vec3 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
    return mix(mix(mix(dot(h3(i),f),dot(h3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),mix(dot(h3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(h3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
      mix(mix(dot(h3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(h3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),mix(dot(h3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(h3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);}`;

  const PUNKT_V = `precision highp float;
  attribute vec3 aP; attribute vec4 aD; // aD: Art (0 Kugel, 1 Ring, 2 Strom), Zufall, Zufall, Ringnummer
  uniform vec2 uRes,uC,uRot; uniform float uDpr,uR,uZoom,uT,uSpin,uRing,uFlow;
  uniform float uAmp,uFreq,uTwist,uBand,uStrom,uRicht,uForm,uPegel,uSchock,uKorn,uExtra;
  uniform vec4 uW[8]; uniform vec4 uBe[16]; uniform vec2 uBb[16]; // Beulen: Richtung+Ringlage, 1/Breite+Höhe
  varying float vA; varying float vH;
  ${RAUSCHEN}
  void main(){
    vec3 p=aP; float a=1.,h=0.,gr=1.;
    if(aD.x<.5){
      float n=ns(p*uFreq+vec3(0.,uT,uT*.6));
      float tw=uTwist*p.y; p=vec3(p.x*cos(tw)+p.z*sin(tw),p.y,-p.x*sin(tw)+p.z*cos(tw));
      float w=sin(acos(clamp(p.y,-1.,1.))*9.-uT*9.)*uPegel*.07;      // Schallwellen vom Pol aus
      float s=acos(clamp(p.y,-1.,1.))/3.1416, sw=uSchock>0.?exp(-pow((s-uSchock*1.15)*9.,2.)):0.; // Welle bei „fertig“
      p*=uForm*(1.+uAmp*n*1.7+w+sw*.13);
      float b=exp(-pow((aP.y-sin(uFlow*1.5)*1.05)*7.,2.))*uBand;     // Lichtband tastet die Kugel ab
      h=max(0.,n)*uAmp*7.+b*.95+sw+abs(w)*6.; gr=1.+b*.75+sw*.9+max(0.,n)*uAmp*4.;
    } else if(aD.x<1.5){
      float r=1.22+aD.w*.17, q=aP.x+uRing*(aD.w<.5?1.:aD.w<1.5?-.72:.5), t=.42+aD.w*.95;
      p=vec3(cos(q)*r,(aP.y)*.012,sin(q)*r);
      p=vec3(p.x,p.y*cos(t)-p.z*sin(t),p.y*sin(t)+p.z*cos(t));
      float kopf=pow(fract(aP.x/6.2832),3.);                          // Schweif: vorn hell, hinten dunkel
      a=(.10+kopf*.95)*uExtra; h=kopf*.55; gr=.75+kopf*.9;
    } else {
      float f=fract(aD.y+uFlow*(.10+aD.z*.13)); if(uRicht<0.)f=1.-f;
      float r=mix(2.15,1.02,f*f), q=(1.-f)*1.5; vec3 e=aP;
      p=vec3(e.x*cos(q)+e.z*sin(q),e.y*(.75+.25*f),-e.x*sin(q)+e.z*cos(q))*r;
      a=smoothstep(0.,.25,f)*(1.-smoothstep(.9,1.,f))*uStrom*uExtra; h=f*.6; gr=.8+f*.9;
    }
    float ay=uRot.y+uSpin*(aD.x<.5?1.:.4),cy=cos(ay),sy=sin(ay),cx=cos(uRot.x),sx=sin(uRot.x);
    p=vec3(p.x*cy+p.z*sy,p.y,-p.x*sy+p.z*cy); p=vec3(p.x,p.y*cx-p.z*sx,p.y*sx+p.z*cx);
    if(aD.x<.5){ vec3 e=normalize(p); float su=0.,wa=0.; for(int i=0;i<16;i++){ if(uBb[i].y>0.){ float t=(2.-2.*dot(e,uBe[i].xyz)-uBe[i].w)*uBb[i].x, g=max(0.,1.-t*t); g*=g; su+=uBb[i].y*g; wa+=uBb[i].y*g*g; } }
      if(su>0.){ float q=su/.13; p*=1.+su/sqrt(1.+q*q); h+=wa*7.; gr+=wa*5.; } }
    float k=3.2/(3.2+p.z)*uZoom; vec2 s=uC+p.xy*uR*k;
    if(aD.x<.5){
      float v=(1.-p.z)*.5,rd=max(0.,1.-abs(p.z));
      a=p.z<0.?.13+.42*v*v+.42*rd*rd*rd:.03+.12*rd*rd;
      a*=.72+.5*aD.y; a+=h*(p.z<0.?.6:.16);
      for(int i=0;i<8;i++){float d=abs(distance(s,uW[i].xy)-uW[i].z);if(d<11.)a+=.6*uW[i].w*(1.-d/11.);}
    } else if(p.z>0.&&length(p.xy)<1.) a*=.18;
    vA=clamp(a,0.,1.); vH=clamp(h+(aD.x<.5&&p.z<0.?.28:0.),0.,1.);
    vec2 c=s/uRes*2.-1.; gl_Position=vec4(c.x,-c.y,0.,1.);
    gl_PointSize=clamp((uKorn*(.75+.65*aD.z)*gr)*k*uDpr*2.4,1.,28.);
  }`;
  const PUNKT_F = `precision mediump float; varying float vA; varying float vH; uniform vec3 uCol;
  void main(){float d=length(gl_PointCoord-.5)*2.; if(d>1.)discard;
    float k=smoothstep(.5,.12,d)+.32*pow(1.-d,2.); vec3 c=mix(uCol,vec3(1.,.97,.9),vH*.78); gl_FragColor=vec4(c*vA*k,vA*k);}`;

  const LICHT_V = `attribute vec2 aQ; varying vec2 vQ; uniform vec2 uRes,uC; uniform float uR,uZoom;
  void main(){vQ=aQ*2.3; vec2 s=uC+vQ*uR*uZoom; vec2 c=s/uRes*2.-1.; gl_Position=vec4(c.x,-c.y,0.,1.);}`;
  const LICHT_F = `precision highp float; varying vec2 vQ; uniform vec3 uCol; uniform float uT,uPlasma,uForm,uPuls,uSchock;
  ${RAUSCHEN}
  void main(){float r=length(vQ)/uForm; float ende=1.-smoothstep(1.5,2.28,length(vQ)); if(ende<=0.)discard;
    float n=ns(vec3(vQ*2.1,uT*.7))+.5*ns(vec3(vQ*4.6,uT*1.1+9.));
    float faden=pow(max(0.,1.-abs(n)*3.4),5.)*smoothstep(1.,.15,r);                 // feine Energiefäden
    float innen=exp(-r*r*5.5)*(.34+.4*n)+exp(-r*r*42.)*.75;
    float rand=exp(-pow((r-1.01)*15.,2.))*.17+exp(-max(0.,r-1.)*3.6)*step(1.,r)*.15;  // Saum und Schein nach außen
    float welle=uSchock>0.?exp(-pow((r-1.-uSchock*1.1)*13.,2.))*(1.-uSchock)*.7:0.;
    float l=(innen*uPlasma+faden*.30*uPlasma+rand*(1.+uPuls*1.3)+welle)*ende;
    vec3 c=mix(uCol,vec3(1.,.96,.88),clamp(exp(-r*r*26.)*.85+faden*.3,0.,1.)); gl_FragColor=vec4(c*l,l);}`;

  class JarvisKern {
    constructor(cv, o = {}) {
      this.cv = cv; this.o = Object.assign({ extra: 1, punkte: 16000, fuellen: true, maxDpr: 2 }, o);
      this.ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.name = 'ruht'; this.w = Object.assign({}, ZUSTAND.ruht); this.pct = null; this.peg = 0; this.pegZiel = null;
      this.rgb = [242, 186, 60]; this.col = this.rgb.slice(); this.t = 0; this.spin = 0; this.ringT = 0; this.flow = 0; this.uhr = 0;
      this.schock = 0; this.puls = 0; this.rot = [-.32, 0]; this.zoom = 1; this.wellen = []; this.beulen = []; this.anzahl = 1; this.cx = this.cy = this.r = null;
      const gl = this.gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
      this.ok = !!gl; if (!gl) return;
      this.aufbauen(); if (this.o.fuellen) { this.ro = new ResizeObserver(() => this.groesse()); this.ro.observe(cv.parentElement || cv); this.groesse(); }
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; });
      cv.addEventListener('webglcontextrestored', () => { this.aufbauen(); this.ok = true; });
    }
    aufbauen() {
      const gl = this.gl;
      const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x);
        if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
        gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); } return { p, u }; };
      this.P = prog(PUNKT_V, PUNKT_F); this.L = prog(LICHT_V, LICHT_F);
      const N = this.o.punkte, RI = this.o.extra ? 2400 : 0, S = this.o.extra ? 1500 : 0, M = N + RI + S, d = new Float32Array(M * 7); let j = 0;
      const kugel = (i, n) => { const y = 1 - (i + .5) / n * 2, r = Math.sqrt(1 - y * y), t = i * 2.399963; return [Math.cos(t) * r, y, Math.sin(t) * r]; };
      const rein = (p, art, nr) => { d.set([p[0], p[1], p[2], art, Math.random(), Math.random(), nr], j); j += 7; };
      for (let i = 0; i < N; i++) { const p = kugel(i, N).map((v) => v + (Math.random() - .5) * 4.2 / Math.sqrt(N)), l = Math.hypot(...p); rein(p.map((v) => v / l), 0, 0); } // leicht verstreut, sonst sieht man Punktreihen
      for (let i = 0; i < RI; i++) rein([Math.random() * 6.2832, (Math.random() - .5) * 2, 0], 1, i % 3);
      for (let i = 0; i < S; i++) rein(kugel(i, S), 2, 0);
      this.M = M; this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
      this.qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    }
    groesse(W, H) {
      const b = (this.cv.parentElement || this.cv).getBoundingClientRect(); this.W = W || b.width; this.H = H || b.height;
      this.dpr = Math.min(this.o.maxDpr, devicePixelRatio || 1);
      this.cv.width = Math.max(1, Math.round(this.W * this.dpr)); this.cv.height = Math.max(1, Math.round(this.H * this.dpr)); if (this.ruhig) this.malen();
    }
    farbe(rgb) { const m = String(rgb).split(',').map(Number); if (m.length === 3 && m.every((v) => v >= 0 && v <= 255)) this.rgb = m; }
    zustand(n, o = {}) {
      if (!ZUSTAND[n]) return; const neu = n !== this.name; this.name = n; this.seit = this.uhr;
      this.pct = o.pct == null || !isFinite(o.pct) ? null : Math.max(0, Math.min(100, +o.pct));
      if (neu && n === 'fertig') this.schock = .001; if (neu) this.puls = 1;
      if (this.ruhig) { this.w = Object.assign({}, ZUSTAND[n]); this.col = (n === 'fehler' ? VIOLETT : this.rgb).slice(); this.malen(); }
    }
    pegel(v) { this.pegZiel = v == null ? null : Math.max(0, Math.min(1, +v || 0)); }
    schritt(dt) {
      dt = Math.min(.05, dt); this.uhr += dt; const z = ZUSTAND[this.name], w = this.w, f = 1 - Math.pow(.035, dt);
      for (const k in z) w[k] += (z[k] - w[k]) * f; // weich von Zustand zu Zustand
      const c = this.name === 'fehler' ? VIOLETT : this.rgb; for (let i = 0; i < 3; i++) this.col[i] += (c[i] - this.col[i]) * f;
      // Ohne echten Pegel: beim Sprechen/Zuhören ein natürlich wirkender Rhythmus
      const s = this.uhr, auto = this.name === 'spricht' ? Math.max(0, .5 + .32 * Math.sin(s * 7.3) + .28 * Math.sin(s * 11.9 + 1) + .2 * Math.sin(s * 3.1)) : this.name === 'hoert' ? .16 + .08 * Math.sin(s * 2.4) : 0;
      this.peg += ((this.pegZiel != null && (this.name === 'spricht' || this.name === 'hoert') ? this.pegZiel : auto) - this.peg) * Math.min(1, dt * 14);
      this.t += dt * w.tempo; this.spin += dt * w.dreh; this.ringT += dt * w.ring; this.flow += dt * (.5 + w.strom);
      this.puls *= Math.pow(.3, dt); if (this.schock > 0) { this.schock += dt * .8; if (this.schock >= 1) this.schock = 0; }
      if (this.name === 'fertig' && this.uhr - this.seit > 4 && this.o.zurueck !== false) this.zustand('ruht');
    }
    malen() {
      if (!this.ok || !this.W) return; const gl = this.gl, w = this.w, { P, L } = this;
      const R = this.r ?? Math.min(this.W, this.H) * (this.o.extra ? .285 : .4), cx = this.cx ?? this.W / 2, cy = this.cy ?? this.H / 2, col = this.col.map((v) => v / 255);
      this.R = R; gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(L.p); gl.bindBuffer(gl.ARRAY_BUFFER, this.qb); const q = gl.getAttribLocation(L.p, 'aQ'); gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
      const s1 = (o, n, v) => o.u[n] && gl.uniform1f(o.u[n], v), s2 = (o, n, a, b) => o.u[n] && gl.uniform2f(o.u[n], a, b);
      for (const o of [L, P]) { gl.useProgram(o.p); s2(o, 'uRes', this.W, this.H); s2(o, 'uC', cx, cy); s1(o, 'uR', R); s1(o, 'uZoom', this.zoom); s1(o, 'uT', this.t); s1(o, 'uForm', w.form * (1 + Math.sin(this.uhr * 1.1) * .008)); s1(o, 'uSchock', this.schock); gl.uniform3f(o.u.uCol, ...col); }
      gl.useProgram(L.p); s1(L, 'uPlasma', w.plasma + this.peg * .5 + this.puls * .3); s1(L, 'uPuls', this.puls + this.peg * .5); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disableVertexAttribArray(q);
      gl.useProgram(P.p); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      const a = gl.getAttribLocation(P.p, 'aP'), b = gl.getAttribLocation(P.p, 'aD'); gl.enableVertexAttribArray(a); gl.enableVertexAttribArray(b);
      gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(b, 4, gl.FLOAT, false, 28, 12);
      s2(P, 'uRot', ...this.rot); s1(P, 'uDpr', this.dpr); s1(P, 'uSpin', this.spin); s1(P, 'uRing', this.ringT); s1(P, 'uFlow', this.flow); s1(P, 'uAmp', w.amp); s1(P, 'uFreq', w.freq); s1(P, 'uTwist', w.twist);
      s1(P, 'uBand', w.band); s1(P, 'uStrom', w.strom); s1(P, 'uRicht', w.richt); s1(P, 'uPegel', this.peg); s1(P, 'uKorn', Math.max(.62, Math.min(1.25, R / 210))); s1(P, 'uExtra', this.o.extra);
      const ww = new Float32Array(32); this.wellen.slice(-8).forEach((x, i) => ww.set([x.x, x.y, x.r, x.a], i * 4)); if (P.u.uW) gl.uniform4fv(P.u.uW, ww);
      const be = new Float32Array(64), bb = new Float32Array(32); this.beulen.slice(0, 16).forEach((f, i) => { be.set([f.x, f.y, f.z, f.u], i * 4); bb.set([f.iw, f.a], i * 2); }); if (P.u.uBe) { gl.uniform4fv(P.u.uBe, be); gl.uniform2fv(P.u.uBb, bb); }
      gl.drawArrays(gl.POINTS, 0, this.M); gl.disableVertexAttribArray(a); gl.disableVertexAttribArray(b);
    }
    /* Feine Instrumenten-Ringe um den Kern (2D, gestochen scharf): Skala, laufende Segmente, Fortschritt */
    ringe(ctx) {
      const R = this.R || 100, cx = this.cx ?? this.W / 2, cy = this.cy ?? this.H / 2, c = this.col.map(Math.round), t = this.ringT, bogen = (r, a, b, w, al) => { ctx.lineWidth = w; ctx.strokeStyle = `rgba(${c},${al})`; ctx.beginPath(); ctx.arc(cx, cy, r, a, b); ctx.stroke(); };
      ctx.lineCap = 'butt'; const r1 = R * 1.50, r2 = R * 1.585, r3 = R * 1.66, O = -Math.PI / 2, T = Math.PI * 2;
      for (let i = 0; i < 120; i++) { const a = i / 120 * T + O, g = i % 10 === 0, an = this.pct != null && i / 120 * 100 <= this.pct, l = g ? 8 : 4; ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${c},${an ? .95 : g ? .42 : .17})`;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * (r1 + l), cy + Math.sin(a) * (r1 + l)); ctx.stroke(); }
      bogen(r2, 0, T, 1, .10); for (const [v, l] of [[0, .55], [2.2, .22], [3.6, .9]]) bogen(r2, t * .6 + v, t * .6 + v + l, 2, .55);
      for (const [v, l] of [[.4, .35], [2.9, .7]]) bogen(r3, -t * .4 + v, -t * .4 + v + l, 1.2, .38);
      if (this.pct != null) { const e = O + this.pct / 100 * T; ctx.shadowColor = `rgb(${c})`; ctx.shadowBlur = 12; bogen(r3, O, e, 3, .95); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + Math.cos(e) * r3, cy + Math.sin(e) * r3, 3.2, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
    }
  }
  JarvisKern.NAMEN = NAMEN; window.JarvisKern = JarvisKern;
})();
