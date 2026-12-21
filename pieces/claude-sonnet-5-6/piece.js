export const title = "Cancrizans: One Line, Two Directions, One Side";

export function start({ audioContext: ac, canvas, duration, random }) {
  const ctx = canvas.getContext("2d");
  const W = 1080, HT = 1350, TAU = Math.PI * 2;
  const E = 0.25, T0 = 0.35, TC = T0 + 24 * E, TF = T0 + 48 * E;

  /* ---------- THE SCORE: one line, readable from either end ---------- */
  const first = [[74,2],[77,1],[76,1],[74,1],[77,1],[82,1],[81,1],[81,1],[79,1],[77,1],[72,1],
    [76,1],[77,1],[79,1],[76,1],[82,1],[81,1],[79,1],[74,1],[73,1],[76,1],[81,1],[76,1]];
  const mate = [[77,1],[76,1],[74,1],[72,1],[70,1],[72,1],[74,2],[72,1],[70,1],[69,2],
    [72,1],[74,1],[76,1],[72,1],[74,1],[72,1],[70,2],[76,1],[74,1],[73,2]];
  const M = [];
  let cursor = 0;
  for (const [m, l] of first.concat(mate.slice().reverse())) {
    M.push({ m, l, s: cursor });
    cursor += l;
  }

  /* ---------- SOUND ---------- */
  if (ac.state === "suspended") ac.resume();
  const t0 = ac.currentTime + 0.08;
  const sr = ac.sampleRate;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  const bus = ac.createGain();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  comp.attack.value = 0.006;
  comp.release.value = 0.25;
  const master = ac.createGain();
  master.gain.setValueAtTime(0.95, t0);
  master.gain.setValueAtTime(0.95, t0 + duration - 0.9);
  master.gain.linearRampToValueAtTime(0, t0 + duration - 0.02);
  bus.connect(comp);
  comp.connect(master);
  master.connect(ac.destination);

  const conv = ac.createConvolver();
  const irLen = Math.floor(sr * 2.6);
  const ir = ac.createBuffer(2, irLen, sr);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < irLen; i++) {
      lp += 0.45 * (random() * 2 - 1 - lp);
      d[i] = lp * Math.pow(1 - i / irLen, 3.2) * Math.min(1, i / (sr * 0.012));
    }
  }
  conv.buffer = ir;
  const wet = ac.createGain();
  wet.gain.value = 0.42;
  conv.connect(wet);
  wet.connect(bus);

  function route(node, send, pan) {
    const p = ac.createStereoPanner();
    p.pan.value = pan || 0;
    node.connect(p);
    p.connect(bus);
    const s = ac.createGain();
    s.gain.value = send;
    p.connect(s);
    s.connect(conv);
  }
  function wave(harm) {
    const re = new Float32Array(harm.length + 1), im = new Float32Array(harm.length + 1);
    harm.forEach((a, i) => (im[i + 1] = a));
    return ac.createPeriodicWave(re, im);
  }
  const quill = wave([1, 0.72, 0.5, 0.36, 0.28, 0.14, 0.16, 0.09, 0.07, 0.05, 0.03, 0.02]);
  const bowed = wave([1, 0.5, 0.34, 0.14, 0.12, 0.05, 0.04, 0.02]);

  function pluck(when, m, dur, pan, amp) {
    const f = hz(m), g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(Math.min(12000, f * 11), when);
    lp.frequency.setTargetAtTime(f * 2.8, when, 0.11);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(amp, when + 0.005);
    g.gain.setTargetAtTime(amp * 0.34, when + 0.005, 0.14);
    g.gain.setTargetAtTime(0, when + dur * 0.96, 0.06);
    for (const [det, mul] of [[-3, 1], [5, 1]]) {
      const o = ac.createOscillator();
      o.setPeriodicWave(quill);
      o.frequency.value = f * mul;
      o.detune.value = det;
      o.connect(lp);
      o.start(when);
      o.stop(when + dur + 0.6);
    }
    lp.connect(g);
    route(g, 0.3, pan);
  }

  function bow(when, m, dur, pan, amp) {
    const f = hz(m), g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = Math.min(6000, f * 5.5);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(amp, when + 0.028);
    g.gain.setTargetAtTime(amp * 0.72, when + 0.028, 0.18);
    g.gain.setTargetAtTime(0, when + dur * 0.93, 0.05);
    const lfo = ac.createOscillator(), depth = ac.createGain();
    lfo.frequency.value = 5.3;
    depth.gain.setValueAtTime(0, when);
    depth.gain.linearRampToValueAtTime(8, when + 0.3);
    lfo.connect(depth);
    const o = ac.createOscillator();
    o.setPeriodicWave(bowed);
    o.frequency.value = f;
    depth.connect(o.detune);
    o.connect(lp);
    lp.connect(g);
    route(g, 0.35, pan);
    o.start(when);
    lfo.start(when);
    o.stop(when + dur + 0.5);
    lfo.stop(when + dur + 0.5);
  }

  function pad(when, m, dur, amp, pan, attack) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(amp, when + attack);
    g.gain.setTargetAtTime(0, when + dur, 0.22);
    for (const det of [-6, 6]) {
      const o = ac.createOscillator();
      o.type = "triangle";
      o.frequency.value = hz(m);
      o.detune.value = det;
      o.connect(g);
      o.start(when);
      o.stop(when + dur + 1.4);
    }
    route(g, 0.4, pan);
  }

  function bell(when, m, amp, decay, pan) {
    [[1, 1], [2, 0.28], [2.76, 0.2], [5.4, 0.07]].forEach(([r, a], i) => {
      const f = hz(m) * r;
      if (f > sr * 0.45) return;
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(amp * a, when + 0.004);
      g.gain.setTargetAtTime(0, when + 0.004, decay / (1 + i * 0.8));
      o.connect(g);
      route(g, 0.55, pan);
      o.start(when);
      o.stop(when + decay * 6);
    });
  }

  const noise = ac.createBuffer(1, Math.floor(sr * 2), sr);
  {
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
  }
  function riser(a, b, amp) {
    const s = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise;
    s.loop = true;
    bp.type = "bandpass";
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(500, a);
    bp.frequency.exponentialRampToValueAtTime(7500, b);
    g.gain.setValueAtTime(0.0001, a);
    g.gain.exponentialRampToValueAtTime(amp, b);
    g.gain.linearRampToValueAtTime(0, b + 0.09);
    s.connect(bp);
    bp.connect(g);
    route(g, 0.5, 0);
    s.start(a);
    s.stop(b + 0.15);
  }
  function boom(when, amp) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(120, when);
    o.frequency.exponentialRampToValueAtTime(36.7, when + 0.35);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(amp, when + 0.008);
    g.gain.setTargetAtTime(0, when + 0.05, 0.35);
    o.connect(g);
    route(g, 0.12, 0);
    o.start(when);
    o.stop(when + 2.5);
  }

  // The canon: forward reader, and backward reader an octave below.
  for (const n of M) {
    const fwd = n.s, back = 48 - n.s - n.l;
    pluck(t0 + T0 + fwd * E, n.m, n.l * E, -0.55 + 1.1 * (fwd / 48), 0.14);
    bow(t0 + T0 + back * E, n.m - 12, n.l * E, 0.55 - 1.1 * (back / 48), 0.14);
  }
  // Palindromic continuo.
  const chords = [[38,50,57],[34,50,53],[41,48,57],[36,48,55],[43,50,58],[33,49,57]];
  chords.concat(chords.slice().reverse()).forEach((c, i) => {
    c.forEach((m, j) => pad(t0 + T0 + i * 4 * E, m, 4 * E * 0.92, j === 0 ? 0.043 : 0.022, (j - 1) * 0.4, 0.12));
  });
  bell(t0 + 0.04, 86, 0.035, 0.5, -0.6);
  bell(t0 + 0.04, 81, 0.035, 0.5, 0.6);
  riser(t0 + TC - 1.1, t0 + TC, 0.055);
  bell(t0 + TC, 93, 0.06, 0.6, 0);
  bell(t0 + TC, 88, 0.045, 0.6, 0);
  riser(t0 + TF - 1.6, t0 + TF, 0.1);
  // The loop closes: D major.
  boom(t0 + TF, 0.42);
  [38,45,50,57,62,66,69].forEach((m, i) => pad(t0 + TF, m, 1.9, i < 3 ? 0.045 : 0.028, (i - 3) * 0.2, 0.05));
  [62,66,69,74,78,81].forEach((m, i) => {
    pluck(t0 + TF + i * 0.035, m, 1.8, (i - 2.5) * 0.22, 0.065);
    bell(t0 + TF + i * 0.035, m + 12, 0.028, 0.8, (i - 2.5) * 0.25);
  });
  [86,90,93,98].forEach((m, i) => bell(t0 + TF + 0.75 + i * 0.25, m, 0.05 - i * 0.005, 0.55, -0.45 + i * 0.3));

  /* ---------- PICTURE ---------- */
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a)})`;
  const GOLD = [255, 176, 70], CYAN = [70, 204, 255], PEARL = [255, 238, 218], DIM = [138, 126, 184];
  const pv = m => ((m - 75.5) / 6.5) * 0.78;

  function lineV(x) {
    let i = 0;
    while (i < M.length - 1 && x >= M[i].s + M[i].l) i++;
    const n = M[i], h = 0.22;
    if (i > 0 && x - n.s < h) return lerp(pv(M[i - 1].m), pv(n.m), smooth((x - n.s + h) / (2 * h)));
    if (i < M.length - 1 && n.s + n.l - x < h)
      return lerp(pv(n.m), pv(M[i + 1].m), smooth((x - n.s - n.l + h) / (2 * h)));
    return pv(n.m);
  }

  function makeCanvas(w, h) {
    if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  function sprite(c) {
    const cv = makeCanvas(128, 128), x = cv.getContext("2d");
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.12, rgba(c, 0.9));
    g.addColorStop(0.4, rgba(c, 0.22));
    g.addColorStop(1, rgba(c, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return cv;
  }
  const sGold = sprite(GOLD), sCyan = sprite(CYAN), sPearl = sprite(PEARL);
  function glow(s, x, y, size, a) {
    if (a <= 0.003) return;
    ctx.globalAlpha = clamp(a);
    ctx.drawImage(s, x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = 1;
  }

  const stars = Array.from({ length: 230 }, () => ({
    x: random() * W, y: random() * HT, r: 0.4 + random() * random() * 2.2, p: random() * TAU, v: 2 + random() * 9
  }));
  const sparks = Array.from({ length: 96 * 7 }, () => ({ a: random() * TAU, v: 40 + random() * 150, r: 1 + random() * 2.4 }));
  const burst = Array.from({ length: 340 }, () => ({
    a: random() * TAU, v: 120 + Math.pow(random(), 0.6) * 1150, r: 1 + random() * 3.2, c: random(), d: 0.6 + random()
  }));

  let G;
  const L = 940, F = 1800, CX = 540, CY = 648;
  function setGeometry(t) {
    const q = clamp((t - TC) / (TF - TC));
    const k = q * q * (3 - 2 * q);
    const after = clamp((t - TF) / (duration - TF));
    G = {
      k,
      H: lerp(215, 64, smooth(k)),
      zoom: 1.04 + 1.78 * Math.pow(k, 2.2) + 0.08 * after,
      tau: 0.96 * smooth(k) - 0.1 * smooth(after),
      psi: 0.13 * Math.sin(Math.PI * k) + 0.82 * smooth(after)
    };
  }
  function P(u, v) {
    const k = G.k, a = TAU * k * (u - 0.5), phi = Math.PI * k * (u - 0.5);
    let x = L * (u - 0.5), z = 0;
    if (k > 1e-4) {
      const r = L / (TAU * k);
      x = r * Math.sin(a);
      z = -r * (1 - Math.cos(a)) + r * (1 - Math.sin(Math.PI * k) / (Math.PI * k));
    }
    const vh = v * G.H, sp = Math.sin(phi);
    x += vh * sp * Math.sin(a);
    z += vh * sp * Math.cos(a);
    let y = vh * Math.cos(phi);
    x *= G.zoom; y *= G.zoom; z *= G.zoom;
    const x1 = x * Math.cos(G.psi) + z * Math.sin(G.psi);
    const z1 = -x * Math.sin(G.psi) + z * Math.cos(G.psi);
    const y2 = y * Math.cos(G.tau) + z1 * Math.sin(G.tau);
    const z2 = -y * Math.sin(G.tau) + z1 * Math.cos(G.tau);
    const s = F / (F + z2);
    return { X: CX + x1 * s, Y: CY - y2 * s, s, x: x1, y: y2, z: z2 };
  }
  function seg(a, b) {
    ctx.beginPath();
    ctx.moveTo(a.X, a.Y);
    ctx.lineTo(b.X, b.Y);
    ctx.stroke();
  }
  function path(pts) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.X, p.Y) : ctx.moveTo(p.X, p.Y)));
    ctx.stroke();
  }

  function background(t) {
    const g = ctx.createLinearGradient(0, 0, 0, HT);
    g.addColorStop(0, "#05040f");
    g.addColorStop(0.5, "#0f0b24");
    g.addColorStop(1, "#040308");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, HT);
    const beat = t > T0 && t < TF ? Math.exp(-(((t - T0) % 1) * 4)) : 0;
    const bloom = t >= TF ? Math.exp(-(t - TF) * 0.8) : 0;
    const rg = ctx.createRadialGradient(CX, CY, 0, CX, CY, 800);
    rg.addColorStop(0, rgba([80 + 150 * bloom, 56 + 100 * bloom, 140], 0.24 + 0.06 * beat + 0.3 * bloom));
    rg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, HT);
    for (const s of stars) {
      const y = (s.y - t * s.v + HT) % HT;
      ctx.fillStyle = rgba(PEARL, 0.14 + 0.18 * Math.sin(t * 2 + s.p) + 0.2 * bloom);
      ctx.beginPath();
      ctx.arc(s.x, y, s.r, 0, TAU);
      ctx.fill();
    }
  }

  function band(t) {
    const N = 210, items = [], qd = [];
    const intro = clamp(0.45 + t / 0.6);
    const bloom = t >= TF ? Math.exp(-(t - TF) * 1.6) : 0;
    let lo = P(0, -1), hi = P(0, 1);
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N, um = (u0 + u1) / 2;
      const a = lo, d = hi, b = P(u1, -1), c = P(u1, 1);
      lo = b; hi = c;
      const depth = (a.z + b.z + c.z + d.z) / 4;
      qd.push(depth);
      const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z;
      const e2x = d.x - a.x, e2y = d.y - a.y, e2z = d.z - a.z;
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      const face = Math.abs(nz) / (Math.hypot(nx, ny, nz) || 1);
      items.push({ d: depth, f: () => {
        const q = Math.abs(2 * um - 1);
        const sheen = Math.pow(1 - face, 2) * G.k;
        const col = rgba([
          16 + 22 * face + 26 * q + 110 * sheen + 70 * bloom,
          14 + 21 * face + 8 * q + 60 * sheen + 50 * bloom,
          42 + 48 * face + 12 * (1 - q) + 120 * sheen + 40 * bloom
        ], 0.9 * intro);
        ctx.fillStyle = col;
        ctx.strokeStyle = col;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(a.X, a.Y);
        ctx.lineTo(b.X, b.Y);
        ctx.lineTo(c.X, c.Y);
        ctx.lineTo(d.X, d.Y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = rgba([190, 176, 235], 0.15 * intro);
        for (const v of [-0.6, -0.3, 0, 0.3, 0.6]) seg(P(u0, v), P(u1, v));
        if (i % 35 === 0 && i > 0) seg(a, d);
        // the single thread of melody
        ctx.strokeStyle = rgba([205, 190, 240], 0.3 * intro);
        ctx.lineWidth = 2;
        seg(P(u0, lineV(u0 * 48)), P(u1, lineV(u1 * 48)));
        const ec = [lerp(150, 255, q), lerp(134, 206, q), lerp(245, 170, q)];
        ctx.lineCap = "round";
        ctx.strokeStyle = rgba(ec, (0.62 + 0.38 * bloom) * intro);
        ctx.lineWidth = 2.8 * a.s + 2 * bloom;
        seg(a, b);
        seg(d, c);
        ctx.lineCap = "butt";
      } });
    }

    for (const n of M) {
      const pts = [];
      let depth = Infinity;
      for (let j = 0; j <= 7; j++) {
        const u = (n.s + 0.18 + (n.l - 0.36) * j / 7) / 48;
        pts.push(P(u, pv(n.m)));
        depth = Math.min(depth, qd[Math.min(N - 1, Math.floor(u * N))]);
      }
      const aAge = t - (T0 + n.s * E), bAge = t - (T0 + (48 - n.s - n.l) * E);
      const A = aAge >= 0, B = bAge >= 0;
      const col = A && B ? PEARL : A ? GOLD : B ? CYAN : DIM;
      const flash = Math.max(A ? Math.exp(-aAge * 5) : 0, B ? Math.exp(-bAge * 5) : 0, bloom);
      items.push({ d: depth - 34, f: () => {
        const w = (13 + 5 * G.k) * pts[3].s;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        if (A || B) {
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = rgba(col, 0.1 + 0.24 * flash);
          ctx.lineWidth = w * (2.5 + 2.2 * flash);
          path(pts);
          ctx.strokeStyle = rgba(col, 0.1 + 0.16 * flash);
          ctx.lineWidth = w * (1.7 + 1.2 * flash);
          path(pts);
          ctx.globalCompositeOperation = "source-over";
        }
        ctx.strokeStyle = rgba(col, A || B ? 0.97 : 0.72 * intro);
        ctx.lineWidth = w * (1 + 0.45 * flash);
        path(pts);
        if (flash > 0.08) {
          ctx.strokeStyle = rgba([255, 255, 255], flash);
          ctx.lineWidth = w * 0.45;
          path(pts);
        }
        ctx.lineCap = "butt";
      } });
    }

    items.sort((p, q) => q.d - p.d);
    for (const it of items) it.f();

    // mirror image on a dark floor while the score lies flat
    const ref = 0.14 * (1 - smooth(G.k * 3)) * intro;
    if (ref > 0.004) {
      ctx.lineCap = "round";
      for (const n of M) {
        const a = P((n.s + 0.18) / 48, pv(n.m)), b = P((n.s + n.l - 0.18) / 48, pv(n.m));
        const A = t >= T0 + n.s * E, B = t >= T0 + (48 - n.s - n.l) * E;
        ctx.strokeStyle = rgba(A && B ? PEARL : A ? GOLD : B ? CYAN : DIM, ref * (A || B ? 1.5 : 0.8));
        ctx.lineWidth = 11;
        seg({ X: a.X, Y: 1830 - a.Y }, { X: b.X, Y: 1830 - b.Y });
      }
      ctx.lineCap = "butt";
    }
  }

  function ripples(t) {
    ctx.globalCompositeOperation = "lighter";
    M.forEach((n, i) => {
      for (let r = 0; r < 2; r++) {
        const onset = T0 + (r === 0 ? n.s : 48 - n.s - n.l) * E;
        const age = t - onset;
        if (age < 0 || age > 0.75) continue;
        const u = (r === 0 ? n.s + 0.18 : n.s + n.l - 0.18) / 48;
        const p = P(u, pv(n.m)), q = age / 0.75, col = r === 0 ? GOLD : CYAN;
        ctx.strokeStyle = rgba(col, 0.75 * (1 - q) * (1 - q));
        ctx.lineWidth = 3 * (1 - q) + 0.5;
        ctx.beginPath();
        ctx.arc(p.X, p.Y, 14 + 90 * (1 - Math.pow(1 - q, 3)), 0, TAU);
        ctx.stroke();
        for (let j = 0; j < 7; j++) {
          const s = sparks[((i * 2 + r) * 7 + j) % sparks.length];
          const d = s.v * (1 - Math.exp(-age * 4)) / 2;
          ctx.fillStyle = rgba(col, 1 - q);
          ctx.beginPath();
          ctx.arc(p.X + Math.cos(s.a) * d, p.Y + Math.sin(s.a) * d + 60 * age * age, s.r * (1 - q * 0.6), 0, TAU);
          ctx.fill();
        }
      }
    });
    ctx.globalCompositeOperation = "source-over";
  }

  function comet(samples, col, spr, size) {
    ctx.lineCap = "round";
    for (let j = samples.length - 1; j > 0; j--) {
      const q = 1 - j / samples.length;
      ctx.strokeStyle = rgba(col, 0.62 * q * q);
      ctx.lineWidth = 1 + 15 * q;
      seg(samples[j], samples[j - 1]);
    }
    ctx.lineCap = "butt";
    const h = samples[0];
    glow(spr, h.X, h.Y, size, 1);
    glow(spr, h.X, h.Y, size * 2.6, 0.35);
  }

  function readers(t) {
    ctx.globalCompositeOperation = "lighter";
    if (t < TF) {
      const pos = clamp((t - T0) / E, 0, 48);
      const appear = clamp(0.4 + t / T0);
      const make = dir => Array.from({ length: 30 }, (_, j) => {
        const p = clamp(pos - j * 0.09, 0, 48);
        const x = dir > 0 ? p : 48 - p;
        return P(x / 48, lineV(x));
      });
      const a = make(1), b = make(-1);
      // shafts of light following each reader across the flat page
      const beam = (1 - smooth(G.k * 3)) * appear;
      for (const [h, col] of [[a[0], GOLD], [b[0], CYAN]]) {
        const g = ctx.createLinearGradient(0, 270, 0, 1060);
        g.addColorStop(0, rgba(col, 0));
        g.addColorStop(0.5, rgba(col, 0.2 * beam));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(h.X - 2, 270, 4, 790);
      }
      comet(a, GOLD, sGold, 90 * appear);
      comet(b, CYAN, sCyan, 90 * appear);
    } else {
      const lap = clamp((t - TF - 0.12) / 2.45);
      const e = lerp(lap, smooth(lap), 0.6);
      const samples = Array.from({ length: 46 }, (_, j) => {
        const u = clamp(e - j * 0.0055);
        return P(u, lineV(u * 48));
      });
      comet(samples, PEARL, sPearl, 120);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function events(t) {
    ctx.globalCompositeOperation = "lighter";
    const c = t - TC;
    if (c >= 0 && c < 1.1) {
      const p = P(0.5, lineV(24)), f = Math.exp(-c * 4);
      glow(sPearl, p.X, p.Y, 420 * (0.5 + c), f);
      ctx.fillStyle = rgba(PEARL, f * 0.8);
      ctx.fillRect(0, p.Y - 1.5, W, 3);
      ctx.strokeStyle = rgba(PEARL, 0.6 * f);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.X, p.Y, 30 + 620 * (1 - Math.exp(-c * 2.5)), 0, TAU);
      ctx.stroke();
    }
    const a = t - TF;
    if (a >= 0) {
      const p = P(1, pv(77));
      const f = Math.exp(-a * 3.2);
      glow(sPearl, p.X, p.Y, 1500, f);
      glow(sPearl, p.X, p.Y, 260, 0.4 * Math.exp(-a * 0.8));
      for (let r = 0; r < 3; r++) {
        const q = a - r * 0.13;
        if (q < 0) continue;
        ctx.strokeStyle = rgba([GOLD, PEARL, CYAN][r], 0.75 * Math.exp(-q * 2.6));
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.X, p.Y, 1100 * (1 - Math.exp(-q * 2)), 0, TAU);
        ctx.stroke();
      }
      for (const s of burst) {
        const d = s.v * (1 - Math.exp(-a * 2.4)) / 2.4 + 12 * a;
        const col = s.c < 0.4 ? GOLD : s.c < 0.8 ? CYAN : PEARL;
        ctx.fillStyle = rgba(col, Math.exp(-a * s.d) * (0.75 + 0.25 * Math.sin(a * 14 + s.a * 9)));
        ctx.beginPath();
        ctx.arc(p.X + Math.cos(s.a) * d, p.Y + Math.sin(s.a) * d + 22 * a * a, s.r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function words(t) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = rgba(PEARL, 0.93);
    ctx.font = "400 52px Georgia, 'Times New Roman', serif";
    const word = "CANCRIZANS";
    const widths = [...word].map(ch => ctx.measureText(ch).width);
    const gap = 17;
    let x = CX - (widths.reduce((s, w) => s + w, 0) + gap * (word.length - 1)) / 2;
    [...word].forEach((ch, i) => {
      ctx.fillText(ch, x + widths[i] / 2, 112);
      x += widths[i] + gap;
    });
    ctx.font = "italic 29px Georgia, 'Times New Roman', serif";
    ctx.fillStyle = rgba([196, 184, 232], 0.85);
    ctx.fillText("a crab canon", CX, 164);

    const flat = 1 - smooth((t - TC + 0.2) / 1.1);
    if (flat > 0.01) {
      ctx.font = "italic 34px Georgia, 'Times New Roman', serif";
      ctx.fillStyle = rgba(PEARL, 0.88 * flat);
      ctx.fillText("one melody, read from both ends at once", CX, 1045);
      ctx.font = "28px Georgia, 'Times New Roman', serif";
      ctx.textAlign = "left";
      ctx.fillStyle = rgba(GOLD, flat);
      ctx.fillText("forwards  →", 56, 385);
      ctx.textAlign = "right";
      ctx.fillStyle = rgba(CYAN, flat);
      ctx.fillText("←  backwards", W - 56, 385);
      ctx.textAlign = "center";
    }
    const end = smooth((t - TF - 0.55) / 0.8);
    if (end > 0.01) {
      ctx.font = "italic 36px Georgia, 'Times New Roman', serif";
      ctx.fillStyle = rgba(PEARL, 0.95 * end);
      ctx.fillText("one line  ·  two directions  ·  one side", CX, 1265);
    }
  }

  function render(t) {
    setGeometry(t);
    background(t);
    band(t);
    ripples(t);
    readers(t);
    events(t);
    words(t);
    const v = ctx.createRadialGradient(CX, HT / 2, 480, CX, HT / 2, 950);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, HT);
    const out = clamp((t - (duration - 0.3)) / 0.3);
    if (out > 0) {
      ctx.fillStyle = `rgba(3,2,8,${out * 0.45})`;
      ctx.fillRect(0, 0, W, HT);
    }
  }

  function frame() {
    const t = ac.currentTime - t0;
    render(clamp(t, 0, duration));
    if (t < duration) requestAnimationFrame(frame);
  }
  render(0);
  requestAnimationFrame(frame);
}
