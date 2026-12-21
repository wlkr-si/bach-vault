// Every Branch Is the Whole Tune
//
// One four-note motif (scale steps 0, +4, +2, -1 in D dorian) is the entire piece.
//   Level 0: the motif played once, one note per bar          -> bass  -> 4 boughs
//   Level 1: every bass note replaced by the whole motif      -> cello -> 16 branches
//   Level 2: every cello note replaced by the whole motif     -> harp  -> 64 twigs
//   Level 3: every harp note replaced by the whole motif      -> glass -> 256 buds
// Each limb is a timeline: a note sprouts where its parent's growing tip is when it
// sounds. All levels meet on one D major downbeat, and the tree flowers.
// The coda is the bare motif, played by four petals landing on water.

export const title = 'Every Branch Is the Whole Tune';

export function start({ audioContext: ac, canvas, duration, random }) {
  const K = (duration || 15) / 15;
  const MOT = [0, 4, 2, -1];
  const ACC = [1, 0.7, 0.84, 0.6];

  // ---------- shared musical time (unit: sixteenth notes) ----------
  const S0 = 0.3 * K, SIX = 0.174 * K, RIT = 0.4 * K;
  const tm = p => S0 + p * SIX + RIT * Math.pow(Math.max(0, p - 56) / 8, 2);
  const T = tm(64);
  const posAt = t => {
    if (t <= S0) return 0;
    if (t >= T) return 64;
    let a = 0, b = 64;
    for (let i = 0; i < 26; i++) {
      const m = (a + b) / 2;
      if (tm(m) < t) a = m; else b = m;
    }
    return (a + b) / 2;
  };
  const CODA = [0.62, 1.02, 1.42, 1.95].map(x => T + x * K);

  const clamp = x => (x < 0 ? 0 : x > 1 ? 1 : x);
  const lerp = (a, b, x) => a + (b - a) * x;
  const eo = x => 1 - Math.pow(1 - clamp(x), 3);
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const back = x => { x = clamp(x) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; };
  const TAU = Math.PI * 2;

  // =====================================================================
  //  SOUND
  // =====================================================================
  const sr = ac.sampleRate;
  const SCALE = [0, 2, 3, 5, 7, 9, 10];
  const dm = (deg, oct) => {
    const o = Math.floor(deg / 7);
    return 62 + 12 * (oct + o) + SCALE[deg - o * 7];
  };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // plucked string (Karplus-Strong with allpass tuning)
  const cache = new Map();
  function pluck(m) {
    if (cache.has(m)) return cache.get(m);
    const f = hz(m), len = Math.floor(sr * 2.6);
    const buf = ac.createBuffer(1, len, sr), out = buf.getChannelData(0);
    const per = sr / f, n = Math.floor(per - 0.6), fr = per - 0.5 - n;
    const C = (1 - fr) / (1 + fr);
    const raw = new Float32Array(n), line = new Float32Array(n);
    let lp = 0, mean = 0;
    for (let i = 0; i < n; i++) {
      lp += (random() * 2 - 1 - lp) * 0.42;
      raw[i] = lp;
      mean += lp / n;
    }
    const pick = Math.floor(n * 0.27);
    for (let i = 0; i < n; i++) line[i] = (raw[i] - mean) - 0.75 * (raw[(i + pick) % n] - mean);
    const rho = Math.pow(10, -3 / (f * 2.9));
    let p = 0, prev = 0, ax = 0, ay = 0, peak = 1e-6;
    for (let i = 0; i < len; i++) {
      const y = line[p];
      out[i] = y;
      const l = 0.5 * (y + prev);
      prev = y;
      const a = C * l + ax - C * ay;
      ax = l; ay = a;
      line[p] = a * rho;
      if (++p >= n) p = 0;
      const v = Math.abs(y);
      if (v > peak) peak = v;
    }
    const att = Math.floor(sr * 0.0015), rel = Math.floor(sr * 0.3);
    for (let i = 0; i < len; i++) {
      out[i] = out[i] / peak * Math.min(1, i / att) * Math.min(1, (len - i) / rel);
    }
    cache.set(m, buf);
    return buf;
  }

  // glass bell, rendered once and repitched
  const BELL = 700;
  const bellBuf = (() => {
    const len = Math.floor(sr * 3), b = ac.createBuffer(1, len, sr), o = b.getChannelData(0);
    const parts = [[1, 1, 1.5], [2.002, 0.4, 2.6], [3.01, 0.2, 4.5], [4.17, 0.13, 7], [6.8, 0.07, 13]];
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      let v = 0;
      for (const [r, a, d] of parts) v += a * Math.exp(-t * d) * Math.sin(TAU * BELL * r * t);
      o[i] = v * 0.55 * Math.min(1, t / 0.002) * Math.min(1, (len - i) / (sr * 0.2));
    }
    return b;
  })();

  const noiseBuf = (() => {
    const len = Math.floor(sr * 3), b = ac.createBuffer(1, len, sr), o = b.getChannelData(0);
    for (let i = 0; i < len; i++) o[i] = random() * 2 - 1;
    return b;
  })();

  const irBuf = (() => {
    const len = Math.floor(sr * 2.8), b = ac.createBuffer(2, len, sr), pre = Math.floor(sr * 0.014);
    for (let c = 0; c < 2; c++) {
      const o = b.getChannelData(c);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / sr;
        const k = 0.08 + 0.55 * Math.exp(-t * 2.2);
        lp += (random() * 2 - 1 - lp) * k;
        o[i] = lp * Math.exp(-t * 2.3) * Math.min(1, (len - i) / (sr * 0.4));
      }
    }
    return b;
  })();

  // render every string needed before the clock is read
  for (let n = 0; n < 64; n++) pluck(dm(MOT[n >> 4] + MOT[(n >> 2) & 3] + MOT[n & 3], 0));
  const ROLL = [50, 62, 57, 66, 69, 74, 78, 81];
  ROLL.forEach(pluck);
  pluck(38);
  const CODA_M = [81, 78, 73, 74];
  CODA_M.forEach(m => pluck(m - 12));

  // --- mixer
  const mix = ac.createGain();
  mix.gain.value = 0.8;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -15;
  comp.knee.value = 12;
  comp.ratio.value = 3;
  comp.attack.value = 0.005;
  comp.release.value = 0.2;
  const shaper = ac.createWaveShaper();
  const curve = new Float32Array(2049);
  for (let i = 0; i < 2049; i++) curve[i] = Math.tanh(1.25 * (i / 1024 - 1)) / Math.tanh(1.25);
  shaper.curve = curve;
  const master = ac.createGain();
  master.gain.value = 0.86;
  mix.connect(comp); comp.connect(shaper); shaper.connect(master); master.connect(ac.destination);

  const verb = ac.createConvolver();
  verb.buffer = irBuf;
  const verbOut = ac.createGain();
  verbOut.gain.value = 0.75;
  verb.connect(verbOut); verbOut.connect(mix);

  function bus(dry, wet) {
    const g = ac.createGain(), d = ac.createGain(), w = ac.createGain();
    d.gain.value = dry; w.gain.value = wet;
    g.connect(d); d.connect(mix);
    g.connect(w); w.connect(verb);
    return g;
  }
  const harpBus = bus(1, 0.32), glassBus = bus(0.8, 0.6), celloBus = bus(0.9, 0.38);
  const padBus = bus(0.8, 0.5), lowBus = bus(1, 0.06), airBus = bus(0.7, 0.5);

  // the harp opens from veiled to bright as the tree grows
  const harpTone = ac.createBiquadFilter();
  harpTone.type = 'lowpass';
  harpTone.Q.value = 0.4;
  harpTone.connect(harpBus);

  const t0 = ac.currentTime + 0.06;

  function shot(buf, t, rate, gain, pan, dest, len) {
    const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner();
    s.buffer = buf;
    s.playbackRate.value = rate;
    g.gain.setValueAtTime(gain, t0 + t);
    if (len) g.gain.setTargetAtTime(0, t0 + t + len * 0.3, len * 0.3);
    p.pan.value = Math.max(-1, Math.min(1, pan));
    s.connect(g); g.connect(p); p.connect(dest);
    s.start(t0 + t);
    if (len) s.stop(t0 + t + len * 2.4);
  }

  harpTone.frequency.setValueAtTime(1500, t0);
  harpTone.frequency.exponentialRampToValueAtTime(9000, t0 + tm(50));

  // --- level 2: harp, 64 notes
  for (let n = 0; n < 64; n++) {
    const a = n >> 4, b = (n >> 2) & 3, c = n & 3;
    const deg = MOT[a] + MOT[b] + MOT[c];
    const v = ACC[c] * (0.65 + 0.35 * ACC[b]) * lerp(0.4, 0.62, n / 63);
    shot(pluck(dm(deg, 0)), tm(n), 1, v, (deg - 4.5) / 13, harpTone, 1.5);
  }

  // --- level 3: glass, entering at the end of bar three
  for (let n = 176; n < 256; n++) {
    const a = n >> 6, b = (n >> 4) & 3, c = (n >> 2) & 3, d = n & 3;
    const deg = MOT[a] + MOT[b] + MOT[c] + MOT[d];
    const v = lerp(0.018, 0.085, (n - 176) / 80) * ACC[d] * ACC[c];
    shot(bellBuf, tm(n / 4), hz(dm(deg, 1)) / BELL, v, Math.sin(n * 1.7) * 0.75, glassBus, 0.32);
  }

  // --- level 1: one continuous bowed voice, 16 notes
  {
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), o3 = ac.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; o3.type = 'triangle';
    o1.detune.value = -4; o2.detune.value = 5;
    const g3 = ac.createGain();
    g3.gain.value = 1.3;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.9;
    const body = ac.createBiquadFilter();
    body.type = 'peaking'; body.frequency.value = 420; body.Q.value = 1.1; body.gain.value = 4;
    const vca = ac.createGain();
    vca.gain.setValueAtTime(0, t0);
    lp.frequency.setValueAtTime(500, t0);
    o1.connect(lp); o2.connect(lp); o3.connect(g3); g3.connect(lp);
    lp.connect(body); body.connect(vca); vca.connect(celloBus);
    const lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = 5.2;
    lg.gain.setValueAtTime(3, t0);
    lg.gain.linearRampToValueAtTime(11, t0 + T);
    lfo.connect(lg);
    const oscs = [o1, o2, o3];
    oscs.forEach(o => { lg.connect(o.detune); o.frequency.setValueAtTime(hz(dm(0, -1)), t0); });
    for (let n = 0; n < 16; n++) {
      const a = n >> 2, b = n & 3, t = t0 + tm(n * 4), te = t0 + tm(n * 4 + 4);
      const f = hz(dm(MOT[a] + MOT[b], -1));
      const lev = lerp(0.075, 0.15, n / 15) * (0.75 + 0.25 * ACC[b]);
      oscs.forEach(o => o.frequency.setTargetAtTime(f, t, 0.012));
      vca.gain.setTargetAtTime(lev, t, 0.045);
      vca.gain.setTargetAtTime(lev * 0.4, te - 0.09, 0.03);
      lp.frequency.setTargetAtTime(900 + 90 * n, t, 0.06);
      lp.frequency.setTargetAtTime(600 + 50 * n, t + 0.28, 0.15);
    }
    oscs.forEach(o => o.frequency.setTargetAtTime(hz(50), t0 + T, 0.012));
    vca.gain.setTargetAtTime(0.13, t0 + T, 0.04);
    vca.gain.setTargetAtTime(0, t0 + T + 0.9 * K, 0.6);
    [o1, o2, o3, lfo].forEach(o => { o.start(t0); o.stop(t0 + 15.2 * K); });
  }

  // --- level 0: bass, 4 notes, silent for the last beat before the downbeat
  function bass(m, t, te, lev) {
    const g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t0 + t);
    lp.frequency.setTargetAtTime(260, t0 + t + 0.02, 0.18);
    g.gain.setValueAtTime(0, t0 + t);
    g.gain.linearRampToValueAtTime(lev, t0 + t + 0.015);
    g.gain.setTargetAtTime(lev * 0.55, t0 + t + 0.03, 0.4);
    g.gain.setTargetAtTime(0, t0 + te - 0.08, 0.05);
    [['sine', 1, 1], ['triangle', 1, 0.6], ['sawtooth', 1.002, 0.35]].forEach(([ty, r, a]) => {
      const o = ac.createOscillator(), og = ac.createGain();
      o.type = ty; o.frequency.value = hz(m) * r; og.gain.value = a;
      o.connect(og); og.connect(lp);
      o.start(t0 + t); o.stop(t0 + te + 0.5);
    });
    lp.connect(g); g.connect(lowBus);
  }
  for (let a = 0; a < 4; a++) {
    bass(dm(MOT[a], -2), tm(a * 16), tm(a === 3 ? 60 : a * 16 + 16), 0.2 + a * 0.02);
  }
  bass(38, T, 15 * K, 0.27);
  bass(26, T, T + 1.8 * K, 0.15);

  // --- strings holding each bar's harmony
  function pad(ms, t, te, lev, cut, att) {
    const g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cut * 0.6, t0 + t);
    lp.frequency.linearRampToValueAtTime(cut, t0 + t + (te - t) * 0.6);
    g.gain.setValueAtTime(0, t0 + t);
    g.gain.linearRampToValueAtTime(lev, t0 + t + att);
    g.gain.setTargetAtTime(0, t0 + te, 0.16);
    ms.forEach((m, i) => {
      [-8, 7].forEach((dt, j) => {
        const o = ac.createOscillator(), p = ac.createStereoPanner();
        o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt + i;
        p.pan.value = (j ? 0.6 : -0.6) * (i % 2 ? 1 : 0.6);
        o.connect(p); p.connect(lp);
        o.start(t0 + t); o.stop(t0 + te + 1);
      });
    });
    lp.connect(g); g.connect(padBus);
  }
  [[53, 57, 62], [52, 57, 60], [53, 57, 60], [52, 55, 60]].forEach((ch, a) =>
    pad(ch, tm(a * 16), tm(a * 16 + 16) - 0.05, 0.016 + a * 0.008, 650 + a * 420, 0.5));
  pad([54, 57, 62, 64, 66, 69], T, T + 1.7 * K, 0.042, 2800, 0.04);

  // --- quiet percussion
  function kick(t, lev) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(125, t0 + t);
    o.frequency.exponentialRampToValueAtTime(47, t0 + t + 0.09);
    g.gain.setValueAtTime(lev, t0 + t);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + t + 0.34);
    o.connect(g); g.connect(lowBus);
    o.start(t0 + t); o.stop(t0 + t + 0.4);
  }
  [0, 16, 24, 32, 36, 40, 44, 48, 52, 56].forEach((p, i) => kick(tm(p), 0.2 + i * 0.024));
  kick(T, 0.7);

  function air(t, len, type, f0, f1, g0, g1) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = type; f.Q.value = 0.8;
    f.frequency.setValueAtTime(f0, t0 + t);
    f.frequency.exponentialRampToValueAtTime(f1, t0 + t + len);
    g.gain.setValueAtTime(g0, t0 + t);
    g.gain.exponentialRampToValueAtTime(g1, t0 + t + len);
    s.connect(f); f.connect(g); g.connect(airBus);
    s.start(t0 + t, (t * 0.37) % 2); s.stop(t0 + t + len + 0.01);
  }
  for (let n = 32; n < 60; n++) {
    air(tm(n), 0.06, 'highpass', 7000, 8000, 0.034 * ACC[n & 3] * ACC[(n >> 2) & 3], 0.0005);
  }
  air(tm(50), T - tm(50), 'bandpass', 500, 6500, 0.0008, 0.1);
  air(T, 2.0 * K, 'highpass', 5000, 7500, 0.085, 0.0006);

  // --- the downbeat, the flowering, the coda
  shot(pluck(38), T, 1, 0.5, 0, harpBus);
  ROLL.forEach((m, i) => shot(pluck(m), T + Math.max(0, i - 1) * 0.026, 1, 0.42 - i * 0.02, (i - 3.5) / 7, harpBus));
  shot(bellBuf, T, hz(74) / BELL, 0.17, 0, glassBus);
  const PENTA = [86, 88, 90, 93, 95, 98, 100, 102];
  for (let i = 0; i < 26; i++) {
    const u = i / 26;
    shot(bellBuf, T + (0.1 + 1.35 * u + random() * 0.04) * K,
      hz(PENTA[Math.floor(random() * PENTA.length)]) / BELL,
      0.034 * (1 - u * 0.7), random() * 1.7 - 0.85, glassBus, 0.4);
  }
  CODA_M.forEach((m, i) => {
    shot(bellBuf, CODA[i], hz(m) / BELL, 0.2, [-0.35, 0.4, 0.1, -0.1][i], glassBus);
    shot(pluck(m - 12), CODA[i], 1, 0.26, [-0.35, 0.4, 0.1, -0.1][i], harpBus);
  });
  master.gain.setValueAtTime(0.86, t0 + 14.35 * K);
  master.gain.linearRampToValueAtTime(0, t0 + 14.9 * K);

  // =====================================================================
  //  PICTURE
  // =====================================================================
  const W = 1080, H = 1350, HY = 1092, TX = 520, CX = 540;
  const c = canvas.getContext('2d');
  const mk = (w, h) => {
    if (typeof document !== 'undefined') {
      const e = document.createElement('canvas');
      e.width = w; e.height = h;
      return e;
    }
    return new OffscreenCanvas(w, h);
  };
  const sc = mk(W, HY), g = sc.getContext('2d');

  // one woodblock palette per bar, plus dawn
  const PAL = [
    { s: ['#131b39', '#2c4272', '#7d9dba'], sun: '#f3e8cb', m: ['#4d6b91', '#2b4167'], cl: 'rgba(200,220,240,.10)' },
    { s: ['#1f1b48', '#51427f', '#bd95b5'], sun: '#f8dcba', m: ['#80659a', '#483a70'], cl: 'rgba(240,210,240,.12)' },
    { s: ['#3b1e50', '#99436f', '#ee957f'], sun: '#ffd59c', m: ['#b85a78', '#6c2f5c'], cl: 'rgba(255,215,200,.14)' },
    { s: ['#5c1a3d', '#c8443f', '#f9a95f'], sun: '#ffe7a8', m: ['#d5603f', '#8c2b3c'], cl: 'rgba(255,225,170,.17)' },
    { s: ['#58a3a3', '#b4d5c5', '#fce8c8'], sun: '#e4422c', m: ['#9cc4b4', '#5d9a96'], cl: 'rgba(255,248,232,.50)' }
  ];
  PAL.forEach(p => {
    const gr = g.createLinearGradient(0, 0, 0, HY);
    gr.addColorStop(0, p.s[0]);
    gr.addColorStop(0.55, p.s[1]);
    gr.addColorStop(1, p.s[2]);
    p.grad = gr;
  });

  const ridge = (base, amp, f) => {
    const p = new Path2D(), a = random() * 6, b = random() * 6, d = random() * 6;
    p.moveTo(-400, HY + 5);
    for (let x = -400; x <= 1480; x += 20) {
      const y = base + amp * (0.55 * Math.sin(x * f + a) + 0.3 * Math.sin(x * f * 2.3 + b) + 0.15 * Math.sin(x * f * 5.1 + d));
      p.lineTo(x, HY - Math.max(4, y));
    }
    p.lineTo(1480, HY + 5);
    p.closePath();
    return p;
  };
  const RIDGE = [ridge(92, 62, 0.0062), ridge(42, 34, 0.0095)];
  const STARS = Array.from({ length: 70 }, () => [random() * W, random() * 640, 1 + random() * 2, random() * 6]);
  const CLOUDS = Array.from({ length: 6 }, (_, i) => ({
    x: random() * 1000, y: 150 + i * 128 + random() * 50, l: 170 + random() * 260,
    h: 15 + random() * 12, v: (random() < 0.5 ? -1 : 1) * (9 + random() * 13)
  }));

  // --- the tree is the score
  const UP = -Math.PI / 2;
  const NSEG = [18, 12, 8, 5], WID = [46, 21, 9.5, 4.4], TROP = [0.3, 0.55, 0.28, 0.1];
  const LEVELS = [[], [], [], []];
  function limb(lvl, p0, plen, ang, len, at) {
    const n = NSEG[lvl];
    const l = {
      lvl, p0, plen, ang, len, at, n,
      f0: lvl ? 0.2 : 0.3,
      t0: lvl ? tm(p0) : 0,
      te: tm(p0 + plen),
      w: WID[lvl], ph: random() * TAU, kids: [], wob: [], on: false, g: 0,
      X: new Float32Array(n + 1), Y: new Float32Array(n + 1), D: new Float32Array(n + 1),
      tx: 0, ty: 0
    };
    for (let i = 0; i <= n; i++) {
      l.wob.push(lvl ? (random() - 0.5) * 0.17 : 0.085 * Math.sin(i * 0.75 + 0.6));
    }
    LEVELS[lvl].push(l);
    return l;
  }
  const atOf = (par, j) => par.f0 + (1 - par.f0) * j / 4;
  const ANG1 = [-0.88, 1.04, 0.52, -0.98], LEN1 = [335, 345, 290, 265];
  const ANG = [-0.74, 0.98, 0.52, -0.94], LJ = [1, 0.96, 0.86, 0.76];
  const trunk = limb(0, 0, 64, 0, 600, 0);
  const BUDS = [];
  for (let a = 0; a < 4; a++) {
    const A = limb(1, a * 16, 16, ANG1[a], LEN1[a], atOf(trunk, a));
    trunk.kids.push(A);
    for (let b = 0; b < 4; b++) {
      const B = limb(2, a * 16 + b * 4, 4, ANG[b] * (0.9 + random() * 0.2), 158 * LJ[b], atOf(A, b));
      A.kids.push(B);
      for (let d = 0; d < 4; d++) {
        const C = limb(3, a * 16 + b * 4 + d, 1, ANG[d] * (0.85 + random() * 0.3), 70 * LJ[d], atOf(B, d));
        B.kids.push(C);
        C.buds = [];
        for (let e = 0; e < 4; e++) {
          const p = C.p0 + e / 4;
          const bud = {
            at: atOf(C, e) + 0.08, ang: ANG[e], r: 8 + random() * 9, t: tm(p), loud: p >= 44,
            x: 0, y: 0, size: 27 + random() * 27, rot: random() * TAU,
            kind: Math.floor(random() * 3), jit: random(), tb: 1e9
          };
          C.buds.push(bud);
          BUDS.push(bud);
        }
      }
    }
  }

  const VA = [0, 0.035, 0.075, 0.2], VF = [1, 2.1, 3.6, 6.5], VD = [2, 1.9, 2.8, 4.5];
  function pose(l, x, y, h, t, P) {
    l.on = t >= l.t0;
    if (!l.on) return;
    const age = t - l.t0, n = l.n, step = l.len / n;
    const snap = eo(age / (l.lvl ? 0.15 : S0));
    l.g = Math.min(1, l.f0 * snap + (1 - l.f0) * clamp((P - l.p0) / l.plen));
    h += VA[l.lvl] * Math.exp(-age * VD[l.lvl]) * Math.sin(age * VF[l.lvl] * TAU);
    h += 0.011 * l.lvl * Math.sin(t * 1.35 + l.ph);
    if (t > T) {
      const u = t - T;
      h += 0.045 * l.lvl * Math.exp(-u * 1.7) * Math.sin(u * 8 + l.ph * 0.25);
    }
    for (let i = 0; i <= n; i++) {
      l.X[i] = x; l.Y[i] = y; l.D[i] = h;
      x += Math.cos(h) * step;
      y += Math.sin(h) * step;
      h += (UP - h) * TROP[l.lvl] / n + l.wob[i];
    }
    for (const k of l.kids) {
      const u = k.at * n, i = Math.min(n - 1, Math.floor(u)), f = u - i;
      pose(k, lerp(l.X[i], l.X[i + 1], f), lerp(l.Y[i], l.Y[i + 1], f), l.D[i] + k.ang, t, P);
    }
    if (l.buds) {
      for (const b of l.buds) {
        const u = Math.min(1, b.at) * n, i = Math.min(n - 1, Math.floor(u)), f = u - i;
        const a = l.D[i] + b.ang;
        b.x = lerp(l.X[i], l.X[i + 1], f) + Math.cos(a) * b.r;
        b.y = lerp(l.Y[i], l.Y[i + 1], f) + Math.sin(a) * b.r;
      }
    }
  }

  const INK = [24, 15, 30];
  const HOT = [[24, 15, 30], [255, 116, 72], [255, 190, 84], [255, 244, 214]];
  function drawLimb(l, t) {
    if (!l.on || l.g <= 0.001) return;
    const n = l.n, age = t - l.t0;
    let heat = 0;
    if (l.lvl) {
      heat = t < l.te ? 1 - 0.4 * (age / (l.te - l.t0))
        : 0.6 * Math.exp(-(t - l.te) * (l.lvl === 3 ? 2.4 : 3));
    }
    const hc = HOT[l.lvl];
    g.fillStyle = 'rgb(' + Math.round(lerp(INK[0], hc[0], heat)) + ',' +
      Math.round(lerp(INK[1], hc[1], heat)) + ',' + Math.round(lerp(INK[2], hc[2], heat)) + ')';
    const thick = 0.42 + 0.58 * eo(age / (l.lvl ? 5 : 11));
    const m = l.g * n, k = Math.min(n - 1, Math.floor(m)), f = m - k;
    const tx = lerp(l.X[k], l.X[k + 1], f), ty = lerp(l.Y[k], l.Y[k + 1], f);
    l.tx = tx; l.ty = ty;
    const hw = i => {
      const u = i / n;
      let w = 0.5 * l.w * thick * (1 - 0.72 * u) * clamp((l.g - u) * n / 1.4);
      if (!l.lvl) w += 0.75 * l.w * thick * Math.exp(-u * 17);
      return w;
    };
    g.beginPath();
    for (let i = 0; i <= k; i++) {
      const w = hw(i), nx = -Math.sin(l.D[i]) * w, ny = Math.cos(l.D[i]) * w;
      if (i) g.lineTo(l.X[i] + nx, l.Y[i] + ny); else g.moveTo(l.X[i] + nx, l.Y[i] + ny);
    }
    g.lineTo(tx, ty);
    for (let i = k; i >= 0; i--) {
      const w = hw(i);
      g.lineTo(l.X[i] + Math.sin(l.D[i]) * w, l.Y[i] - Math.cos(l.D[i]) * w);
    }
    g.closePath();
    g.fill();
  }

  // --- blossom and petal sprites
  const petalPath = q => {
    q.beginPath();
    q.moveTo(0, 0);
    q.bezierCurveTo(-27, -12, -24, -43, -6, -45);
    q.lineTo(0, -38);
    q.lineTo(6, -45);
    q.bezierCurveTo(24, -43, 27, -12, 0, 0);
    q.closePath();
  };
  const BLOOM = [['#e8486a', '#ffb9bb', '#fff0ea'], ['#d22f55', '#f77f8d', '#ffc4bf'], ['#f08a8a', '#ffe3da', '#fffaf4']];
  const SPR = BLOOM.map(col => {
    const s = mk(100, 100), q = s.getContext('2d');
    q.translate(50, 50);
    const gr = q.createRadialGradient(0, 0, 2, 0, 0, 46);
    gr.addColorStop(0, col[0]);
    gr.addColorStop(0.45, col[1]);
    gr.addColorStop(1, col[2]);
    for (let i = 0; i < 5; i++) {
      q.save();
      q.rotate(i * TAU / 5);
      petalPath(q);
      q.fillStyle = gr;
      q.fill();
      q.strokeStyle = 'rgba(150,30,60,.35)';
      q.lineWidth = 1.6;
      q.stroke();
      q.restore();
    }
    for (let i = 0; i < 10; i++) {
      const a = i * TAU / 10 + 0.2, r = i % 2 ? 15 : 10;
      q.fillStyle = '#ffd36b';
      q.beginPath();
      q.arc(Math.cos(a) * r, Math.sin(a) * r, 2.4, 0, TAU);
      q.fill();
    }
    return s;
  });
  const PETAL = BLOOM.map(col => {
    const s = mk(60, 60), q = s.getContext('2d');
    q.translate(30, 53);
    const gr = q.createLinearGradient(0, 0, 0, -46);
    gr.addColorStop(0, col[0]);
    gr.addColorStop(0.5, col[1]);
    gr.addColorStop(1, col[2]);
    petalPath(q);
    q.fillStyle = gr;
    q.fill();
    return s;
  });

  const FALL = Array.from({ length: 74 }, () => ({
    bud: BUDS[Math.floor(random() * BUDS.length)], t: T + (0.25 + 2.3 * random()) * K,
    vx: -70 + random() * 190, ph: random() * TAU, land: HY + 22 + random() * 215,
    size: 15 + random() * 13, kind: Math.floor(random() * 3), spin: 2 + random() * 4, x0: null, y0: 0
  }));
  const SPECIAL = [[330, 62, 0.5, 9], [800, 122, 0.72, 90], [610, 186, 0.9, 108], [430, 108, 1.15, 36]].map((s, i) => ({
    x: s[0], y: HY + s[1], d: s[2] * K, bud: BUDS[s[3]], land: CODA[i], x0: null, y0: 0, kind: i % 3
  }));

  // --- rings on the water: bass, cello and the four coda bells
  const RINGS = [];
  for (let a = 0; a < 4; a++) RINGS.push({ x: TX, y: HY + 12, t: tm(a * 16), s: 330, a: 0.55 });
  for (let n = 0; n < 16; n++) {
    const deg = MOT[n >> 2] + MOT[n & 3];
    RINGS.push({ x: 190 + (deg + 2) * 70, y: HY + 48 + (n * 59) % 150, t: tm(n * 4), s: 120, a: 0.5 });
  }
  RINGS.push({ x: TX, y: HY + 12, t: T, s: 620, a: 0.9 });
  SPECIAL.forEach(s => RINGS.push({ x: s.x, y: s.y, t: s.land, s: 230, a: 1 }));

  // --- paper grain
  const grain = mk(256, 256);
  {
    const q = grain.getContext('2d'), im = q.createImageData(256, 256);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = random();
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v < 0.5 ? 0 : 255;
      im.data[i + 3] = Math.floor(Math.abs(v - 0.5) * 50);
    }
    q.putImageData(im, 0, 0);
  }
  const grainPat = c.createPattern(grain, 'repeat');

  const world = (q, z) => q.setTransform(z, 0, 0, z, CX * (1 - z), HY * (1 - z));
  const disc = (q, x, y, r) => { q.beginPath(); q.arc(x, y, Math.max(0, r), 0, TAU); };

  function drawSky(k, t, P, z, sun) {
    const pal = PAL[k];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = pal.grad;
    g.fillRect(0, 0, W, HY);
    if (k < 2) {
      g.fillStyle = '#f5ecd4';
      for (const s of STARS) {
        g.globalAlpha = (k ? 0.35 : 0.7) * (0.6 + 0.4 * Math.sin(t * 2.4 + s[3]));
        g.fillRect(s[0], s[1], s[2], s[2]);
      }
    }
    world(g, z);
    g.fillStyle = pal.sun;
    g.globalAlpha = 0.09;
    disc(g, sun.x, sun.y, sun.r * 1.62); g.fill();
    g.globalAlpha = 0.14;
    disc(g, sun.x, sun.y, sun.r * 1.28); g.fill();
    g.globalAlpha = 1;
    disc(g, sun.x, sun.y, sun.r); g.fill();
    // one ring leaves the sun on every beat
    g.strokeStyle = pal.sun;
    g.lineWidth = 2.5;
    const bi = Math.floor(Math.min(63.99, P) / 4);
    for (let i = Math.max(0, bi - 3); i <= bi; i++) {
      const age = t - tm(i * 4);
      if (age < 0 || age > 2.4) continue;
      g.globalAlpha = 0.42 * Math.exp(-age * 1.7);
      disc(g, sun.x, sun.y, sun.r + 330 * age);
      g.stroke();
    }
    g.globalAlpha = 1;
    // bands of mist
    world(g, 1 + (z - 1) * 0.6);
    g.strokeStyle = pal.cl;
    g.lineCap = 'round';
    for (const cl of CLOUDS) {
      const x = cl.x + cl.v * t;
      g.lineWidth = cl.h;
      g.beginPath();
      g.moveTo(x, cl.y); g.lineTo(x + cl.l, cl.y);
      g.moveTo(x + cl.l * 0.3, cl.y + cl.h * 1.35); g.lineTo(x + cl.l * 1.25, cl.y + cl.h * 1.35);
      g.stroke();
    }
    world(g, 1 + (z - 1) * 0.35);
    g.fillStyle = pal.m[0];
    g.fill(RIDGE[0]);
    g.fillStyle = pal.m[1];
    g.fill(RIDGE[1]);
  }

  function drawPetal(kind, x, y, size, rot, flip, alpha) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(1, flip);
    c.globalAlpha = alpha;
    c.drawImage(PETAL[kind], -size / 2, -size / 2, size, size);
    c.restore();
  }

  function render(t) {
    const P = posAt(t), after = t - T;
    let z = 1 + 0.45 * (1 - smooth(P / 58));
    if (after > 0) z += 0.03 * smooth(after / (3.2 * K)) + 0.022 * Math.exp(-after * 4) * Math.min(1, after * 25);

    const beatAge = Math.max(0, t - tm(Math.floor(Math.min(63.99, P) / 4) * 4));
    const sun = {
      x: 556,
      y: lerp(1000, 580, smooth(P / 64)),
      r: lerp(185, 292, P / 64) * (1 + (after < 0 ? 0.035 * Math.exp(-beatAge * 6) : 0.13 * Math.exp(-after * 3)))
    };

    // sky: each new harmony spreads outward from the sun as a hard-edged wave
    const k = after >= 0 ? 4 : Math.min(3, Math.floor(P / 16));
    const kt = k === 4 ? T : tm(k * 16);
    const wave = k === 0 ? 1 : eo((t - kt) / ((k === 4 ? 1.15 : 1.5) * K));
    if (wave < 1) {
      drawSky(k - 1, t, P, z, sun);
      const sx = CX + (sun.x - CX) * z, sy = HY + (sun.y - HY) * z, R = wave * 1450;
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      disc(g, sx, sy, R);
      g.clip();
      drawSky(k, t, P, z, sun);
      g.restore();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = (1 - wave) * 0.9;
      g.strokeStyle = '#fff3d6';
      g.lineWidth = k === 4 ? 14 : 6;
      disc(g, sx, sy, R);
      g.stroke();
      g.globalAlpha = 1;
    } else {
      drawSky(k, t, P, z, sun);
    }

    // islet
    world(g, z);
    g.fillStyle = 'rgb(24,15,30)';
    g.beginPath();
    g.moveTo(TX - 215, HY + 4);
    g.bezierCurveTo(TX - 120, HY - 12, TX - 70, HY - 27, TX, HY - 27);
    g.bezierCurveTo(TX + 80, HY - 27, TX + 150, HY - 10, TX + 235, HY + 4);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgb(24,15,30)';
    g.lineWidth = 2.4;
    g.beginPath();
    for (let i = 0; i < 26; i++) {
      const gx = TX - 165 + i * 13.5, u = (gx - TX) / 200, gy = HY - 25 * (1 - u * u) + 3;
      const lean = Math.sin(i * 2.4) * 7 + Math.sin(t * 1.8 + i * 0.5) * 3;
      g.moveTo(gx, gy);
      g.quadraticCurveTo(gx, gy - 9, gx + lean, gy - 13 - 8 * Math.abs(Math.sin(i * 1.9)));
    }
    g.stroke();

    // tree
    pose(trunk, TX, HY - 18, UP - 0.07, t, P);
    for (let l = 3; l >= 0; l--) for (const b of LEVELS[l]) drawLimb(b, t);

    // a light at the growing tip of every note now sounding
    for (let l = 1; l <= 2; l++) {
      for (const b of LEVELS[l]) {
        if (!b.on || t > b.te + 0.35) continue;
        const a = t < b.te ? 1 : 1 - (t - b.te) / 0.35, r = l === 1 ? 9 : 6;
        g.fillStyle = l === 1 ? '#ffb27a' : '#ffe2a0';
        g.globalAlpha = 0.25 * a;
        disc(g, b.tx, b.ty, r * 2.6); g.fill();
        g.globalAlpha = a;
        disc(g, b.tx, b.ty, r); g.fill();
      }
    }
    g.globalAlpha = 1;

    // buds
    g.fillStyle = '#ffeccb';
    g.beginPath();
    for (const b of BUDS) {
      if (t < b.t) continue;
      const r = 2.3 + (b.loud ? 8.5 : 3.2) * Math.exp(-(t - b.t) * 6);
      g.moveTo(b.x + r, b.y);
      g.arc(b.x, b.y, r, 0, TAU);
    }
    g.fill();

    // blossoms open as dawn reaches them
    if (after >= 0) {
      for (const b of BUDS) {
        if (b.tb > 1e8) b.tb = T + (0.02 + Math.hypot(b.x - sun.x, b.y - sun.y) / 950 + b.jit * 0.32) * K;
        const u = (t - b.tb) / (0.55 * K);
        if (u <= 0) continue;
        const s = b.size * Math.max(0, back(u));
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.rot + (1 - eo(u)) * 1.6);
        g.drawImage(SPR[b.kind], -s / 2, -s / 2, s, s);
        g.restore();
      }
    }

    // ---- compose: scene above, its inversion below
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.drawImage(sc, 0, 0);
    const SH = 6, SQ = 2.7;
    const stir = 1 + (after > 0 ? 2.2 * Math.exp(-after * 1.4) : 0.5 * Math.exp(-beatAge * 3));
    c.save();
    c.scale(1, -1);
    for (let y = HY; y < H; y += SH) {
      const d = y - HY;
      const dx = Math.sin(d * 0.17 - t * 3.1) * (1.2 + d * 0.035) * stir + Math.sin(d * 0.061 + t * 1.7) * (1 + d * 0.02);
      const sy = Math.max(0, HY - (d + SH) * SQ);
      c.drawImage(sc, 0, sy, W, SH * SQ, -24 + dx, -(y + SH + 0.6), W + 48, SH + 0.6);
    }
    c.restore();
    const tint = c.createLinearGradient(0, HY, 0, H);
    const dawn = after > 0 ? eo(after / K) : 0;
    tint.addColorStop(0, 'rgba(18,24,58,' + lerp(0.2, 0.05, dawn) + ')');
    tint.addColorStop(1, 'rgba(12,20,52,' + lerp(0.58, 0.32, dawn) + ')');
    c.fillStyle = tint;
    c.fillRect(0, HY, W, H - HY);
    c.fillStyle = 'rgba(255,244,220,.4)';
    c.fillRect(0, HY - 1, W, 2);

    // water rings
    c.save();
    c.beginPath();
    c.rect(0, HY, W, H - HY);
    c.clip();
    world(c, z);
    c.strokeStyle = '#fff4dc';
    for (const r of RINGS) {
      const age = t - r.t;
      if (age < 0 || age > 2.6) continue;
      for (let i = 0; i < 3; i++) {
        const u = age - i * 0.13;
        if (u <= 0) continue;
        const rx = r.s * (1 - Math.exp(-u * 1.6)) + 3;
        c.globalAlpha = clamp(r.a * Math.exp(-u * 1.9) * (1 - i * 0.25));
        c.lineWidth = 3 - i * 0.7;
        c.beginPath();
        c.ellipse(r.x, r.y, rx, rx * 0.2, 0, 0, TAU);
        c.stroke();
      }
    }
    c.restore();

    // petals
    if (after > 0) {
      world(c, z);
      for (const p of FALL) {
        const a = t - p.t;
        if (a < 0) continue;
        if (p.x0 === null) { p.x0 = p.bud.x; p.y0 = p.bud.y; }
        const D = Math.max(1, p.land - p.y0);
        const al = (-30 + Math.sqrt(900 + 520 * D)) / 260;
        const u = Math.min(a, al), down = a >= al;
        const x = p.x0 + p.vx * u + Math.sin(u * 2.7 + p.ph) * 26 + (down ? (a - al) * 8 : 0);
        const y = p.y0 + 30 * u + 130 * u * u;
        drawPetal(p.kind, x, y, p.size, p.ph + u * p.spin,
          down ? 0.45 : 0.35 + 0.65 * Math.abs(Math.cos(u * p.spin + p.ph)), Math.min(1, a * 8));
      }
      for (const s of SPECIAL) {
        const e = (t - (s.land - s.d)) / s.d;
        if (e < 0) continue;
        if (s.x0 === null) { s.x0 = s.bud.x; s.y0 = s.bud.y; }
        const u = Math.min(1, e), drift = e > 1 ? (t - s.land) * 7 : 0;
        const x = lerp(s.x0, s.x, smooth(u)) + Math.sin(u * TAU) * 30 + drift;
        const y = lerp(s.y0, s.y, Math.pow(u, 1.5)) + (e > 1 ? Math.sin((t - s.land) * 5) * 2 : 0);
        drawPetal(s.kind, x, y, 38, 0.8 + u * 5, e > 1 ? 0.5 : 0.45 + 0.55 * Math.abs(Math.cos(u * 7)), 1);
      }
    }

    // ---- print finish
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    if (after > 0 && after < 0.8) {
      c.fillStyle = 'rgba(255,246,224,' + 0.5 * Math.exp(-after * 7) + ')';
      c.fillRect(0, 0, W, H);
    }
    const fr = Math.floor(Math.max(0, t) * 12), ox = (fr * 97) % 256, oy = (fr * 61) % 256;
    c.save();
    c.translate(-ox, -oy);
    c.fillStyle = grainPat;
    c.fillRect(0, 0, W + 256, H + 256);
    c.restore();

    const M = 26;
    c.fillStyle = '#f4ead5';
    c.fillRect(0, 0, W, M);
    c.fillRect(0, H - M, W, M);
    c.fillRect(0, 0, M, H);
    c.fillRect(W - M, 0, M, H);
    c.strokeStyle = 'rgba(24,15,30,.85)';
    c.lineWidth = 2;
    c.strokeRect(M, M, W - 2 * M, H - 2 * M);

    // the seal: the motif's own contour, stamped on its last note
    const st = t - CODA[3];
    if (st > 0) {
      const e = eo(st / 0.16), s = lerp(1.7, 1, e), q = 78;
      c.save();
      c.translate(W - M - 30 - q / 2, H - M - 30 - q / 2);
      c.rotate(-0.035);
      c.scale(s, s);
      c.globalAlpha = e;
      c.fillStyle = '#cf2f24';
      c.fillRect(-q / 2, -q / 2, q, q);
      c.strokeStyle = '#f9eedb';
      c.lineWidth = 2.5;
      c.strokeRect(-q / 2 + 5, -q / 2 + 5, q - 10, q - 10);
      c.fillStyle = '#f9eedb';
      for (let i = 0; i < 4; i++) {
        const h = 11 + (MOT[i] + 1) * 7.2;
        c.fillRect(-25 + i * 13.5, 23 - h, 9, h);
      }
      c.restore();
    }
  }

  const raf = typeof requestAnimationFrame !== 'undefined'
    ? requestAnimationFrame : f => setTimeout(f, 16);
  function frame() {
    const t = ac.currentTime - t0;
    render(Math.max(0, t));
    if (t < 15 * K + 1) raf(frame);
  }
  frame();
}
