export const title = "Gnomon";

export function start({ audioContext, canvas, duration = 15, random }) {
  const ac = audioContext;
  const ctx = canvas.getContext("2d");
  const rnd = random || Math.random;
  const W = canvas.width || 1080, H = canvas.height || 1350;
  const SX = W / 1080, SY = H / 1350;
  const TAU = Math.PI * 2;
  const BEAT = 60 / 112; // 28 beats = 15 seconds
  const T0 = ac.currentTime + 0.05;
  const END = T0 + duration;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp(a, 0, 1).toFixed(3)})`;
  const mkCanvas = (w, h) => (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h }));

  /* ------------------------------------------------------------------
     The dial.  A gnomon stands on a stone plate.  Its shadow sweeps the
     plate once by day (sun) and once by night (moon, twice as fast).
     The shadow's tip traces a curve; a cabochon sits on that curve for
     every note of the tune, so the tip "plays" the stones.
     ------------------------------------------------------------------ */
  const CX = 540, HOR = 612, BASE = 952, TIPY = 206, KZ = 0.6, DEG = Math.PI / 180;
  const LMIN = 190, SUNA = 430, SUNH = 452, PLATE_R = 500;
  const GOLD = [255, 206, 122], MOON = [172, 208, 255], STAR = [200, 220, 255];
  const THEME = [62, 67, 69, 71, 74, 76, 79, 81, 79, 83, 81, 79, 78, 76, 71];
  const ARP = [59, 62, 67, 59, 62, 64, 67, 60, 64, 67, 71, 57, 62, 66];

  // state of the sun at "sun-beat" bs (0 = sunrise, 8 = noon, 16 = sunset)
  function sun(bs) {
    const u = clamp(bs / 16, 0, 1);
    const g = Math.pow(Math.sin(Math.PI * u), 0.6);
    const az = (80 - (160 * (bs - 1)) / 14) * DEG;
    const L = LMIN / Math.pow(Math.max(g, 0.07), 0.9);
    return {
      g, az, L,
      x: CX + L * Math.sin(az), y: BASE + L * Math.cos(az) * KZ,   // shadow tip
      sx: CX - SUNA * Math.sin(az), sy: HOR - SUNH * g,             // sun in the sky
    };
  }

  const marks = THEME.map((midi, i) => {
    const s = sun(i + 1);
    return {
      i, midi, x: s.x, y: s.y, g: s.g,
      beat: i + 1,                 // struck by the sun
      nbeat: 16 + i / 2,           // struck by the moon
      sy: 452 - (midi - 62) * 17.5, // where its note comes to rest as a star
      pan: clamp((s.x - CX) / 540, -1, 1) * 0.72,
    };
  });
  const dots = [];
  for (let j = 0; j < 14; j++) {
    const s = sun(1.5 + j);
    dots.push({ j, x: s.x, y: s.y, g: s.g, beat: 1.5 + j, nbeat: 16.25 + j / 2, pan: clamp((s.x - CX) / 540, -1, 1) * 0.72 });
  }

  /* ---------- sky and light over the 28 beats ---------- */
  const KEYS = [
    [0, "#22295a", "#7a4d84", "#f6a074", "#e9a78e", "#f4b49a", "#211a30"],
    [2, "#35529a", "#84a1d4", "#f8d3b6", "#f6d3bf", "#ffe2cf", "#2b2638"],
    [5, "#2b68c5", "#77aee9", "#d8ecf9", "#fbf6ec", "#ffffff", "#32313b"],
    [8, "#2462d1", "#61a3ed", "#cee7fb", "#ffffff", "#ffffff", "#34343e"],
    [11, "#2e6ac5", "#82b1e5", "#ebe6ce", "#fff3dc", "#fff8ea", "#33313b"],
    [14, "#374f9d", "#b6848e", "#ffc789", "#f8c692", "#ffcf9f", "#2d2434"],
    [16, "#20184b", "#883b6b", "#ff8247", "#e18b67", "#ff9970", "#1d1628"],
    [17.5, "#0b0e2c", "#262555", "#5c4373", "#625d95", "#393965", "#0d1022"],
    [20, "#060920", "#0e1536", "#222e5a", "#46548c", "#1c2448", "#090c1c"],
    [24, "#04061a", "#0a102e", "#1a254c", "#404e86", "#161d3e", "#080a18"],
  ].map(([b, top, mid, hor, amb, cloud, stone]) => ({ b, top: hex(top), mid: hex(mid), hor: hex(hor), amb: hex(amb), cloud: hex(cloud), stone: hex(stone) }));

  function palette(b) {
    let i = 0;
    while (i < KEYS.length - 2 && b >= KEYS[i + 1].b) i++;
    const a = KEYS[i], c = KEYS[i + 1];
    const u = clamp((b - a.b) / (c.b - a.b), 0, 1);
    const o = {};
    for (const k of ["top", "mid", "hor", "amb", "cloud", "stone"]) o[k] = mix(a[k], c[k], u);
    return o;
  }

  /* ---------- scenery that never moves ---------- */
  const ridge = (base, amp, comps) => {
    const tot = comps.reduce((s, c) => s + c[1], 0), pts = [];
    for (let x = -12; x <= 1092; x += 8) {
      let y = 0;
      for (const [f, a, p] of comps) y += a * Math.sin(x * f + p);
      pts.push([x, base - amp * (0.5 + (0.5 * y) / tot)]);
    }
    return pts;
  };
  const hills = [
    { k: 0.26, pts: ridge(HOR + 8, 130, [[0.0042, 1, rnd() * TAU], [0.011, 0.5, rnd() * TAU], [0.027, 0.2, rnd() * TAU]]) },
    { k: 0.48, pts: ridge(HOR + 12, 76, [[0.0063, 1, rnd() * TAU], [0.017, 0.5, rnd() * TAU], [0.043, 0.22, rnd() * TAU]]) },
    { k: 0.7, pts: ridge(HOR + 16, 38, [[0.0091, 1, rnd() * TAU], [0.024, 0.6, rnd() * TAU], [0.061, 0.28, rnd() * TAU]]) },
  ];
  const clouds = [];
  for (let i = 0; i < 6; i++) {
    const n = 3 + Math.floor(rnd() * 3), puffs = [];
    for (let k = 0; k < n; k++) puffs.push({ dx: (k - n / 2) * 74 + rnd() * 40, dy: rnd() * 16 - 8, rx: 110 + rnd() * 130, ry: 13 + rnd() * 15 });
    clouds.push({ x: rnd() * 1300, y: 300 + rnd() * 250, v: 4 + rnd() * 6, a: 0.5 + rnd() * 0.3, puffs });
  }
  const bgStars = [];
  for (let i = 0; i < 170; i++) bgStars.push({ x: rnd() * 1080, y: Math.pow(rnd(), 1.2) * (HOR - 40), r: 0.5 + Math.pow(rnd(), 3) * 1.6, a: 0.35 + rnd() * 0.65, p: rnd() * TAU, w: 0.8 + rnd() * 2.5 });
  const cracks = [];
  for (let i = 0; i < 7; i++) {
    let x = CX - 34 + rnd() * 68, y = TIPY + 90 + rnd() * 520;
    const pts = [[x, y]], n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) { x += (rnd() - 0.5) * 16; y += 18 + rnd() * 34; pts.push([x, y]); }
    cracks.push(pts);
  }
  const STONE_L = [[476, 962], [483, 800], [492, 540], [507, 330], [522, 240], [543, 206]];
  const STONE_R = [[543, 206], [563, 232], [576, 340], [590, 560], [598, 800], [606, 962]];

  /* ---------- ground albedo (grass, plate, brass inlay), tinted per frame ---------- */
  const ground = mkCanvas(1080, 1350 - HOR + 4);
  const g = ground.getContext("2d");
  g.translate(0, -HOR);
  {
    const gg = g.createLinearGradient(0, HOR, 0, 1350);
    gg.addColorStop(0, "#93a682"); gg.addColorStop(0.3, "#7f9a6c"); gg.addColorStop(1, "#4d693a");
    g.fillStyle = gg; g.fillRect(0, HOR, 1080, 1350 - HOR + 4);
    for (let i = 0; i < 20000; i++) {
      const d = Math.pow(rnd(), 0.72), y = HOR + d * (1350 - HOR), x = rnd() * 1080;
      const len = 3 + d * 18 * (0.4 + rnd());
      g.strokeStyle = rnd() < 0.55 ? `rgba(34,62,26,${(0.1 + rnd() * 0.22).toFixed(3)})` : `rgba(196,220,152,${(0.07 + rnd() * 0.17).toFixed(3)})`;
      g.lineWidth = 0.6 + d * 1.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * len * 0.7, y - len); g.stroke();
    }
    const ell = (dy, r) => { g.beginPath(); g.ellipse(CX, BASE + dy, r, r * KZ, 0, 0, TAU); };
    const wall = g.createLinearGradient(0, BASE, 0, BASE + PLATE_R * KZ + 16);
    wall.addColorStop(0, "#7a7064"); wall.addColorStop(1, "#463f37");
    g.fillStyle = wall; ell(14, PLATE_R); g.fill();
    const top = g.createRadialGradient(CX, BASE - 60, 40, CX, BASE, PLATE_R);
    top.addColorStop(0, "#e0d8c7"); top.addColorStop(0.7, "#cbc2b0"); top.addColorStop(1, "#b5ab98");
    g.fillStyle = top; ell(0, PLATE_R); g.fill();
    g.save(); ell(0, PLATE_R); g.clip();
    for (let i = 0; i < 10000; i++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * PLATE_R, x = CX + r * Math.cos(a), y = BASE + r * Math.sin(a) * KZ;
      g.fillStyle = rnd() < 0.5 ? `rgba(70,60,50,${(rnd() * 0.13).toFixed(3)})` : `rgba(255,251,242,${(rnd() * 0.15).toFixed(3)})`;
      g.fillRect(x, y, 1 + rnd() * 2.2, 1 + rnd() * 1.2);
    }
    g.strokeStyle = "rgba(78,68,58,0.24)"; g.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      g.beginPath(); g.moveTo(CX + 74 * Math.cos(a), BASE + 74 * Math.sin(a) * KZ); g.lineTo(CX + PLATE_R * Math.cos(a), BASE + PLATE_R * Math.sin(a) * KZ); g.stroke();
    }
    for (const rr of [0.36, 0.68]) { g.beginPath(); g.ellipse(CX, BASE, PLATE_R * rr, PLATE_R * rr * KZ, 0, 0, TAU); g.stroke(); }
    const inlay = () => { g.beginPath(); for (let bs = 0.4; bs <= 15.6001; bs += 0.1) { const s = sun(bs); if (bs === 0.4) g.moveTo(s.x, s.y); else g.lineTo(s.x, s.y); } };
    g.lineCap = "round"; g.lineJoin = "round";
    g.strokeStyle = "rgba(86,68,36,0.6)"; g.lineWidth = 11; inlay(); g.stroke();
    g.strokeStyle = "#b9995c"; g.lineWidth = 6.5; inlay(); g.stroke();
    g.save(); g.translate(0, -1.6); g.strokeStyle = "rgba(246,230,180,0.75)"; g.lineWidth = 1.6; inlay(); g.stroke(); g.restore();
    g.restore();
    g.lineWidth = 18; g.strokeStyle = "rgba(118,106,92,0.55)"; g.beginPath(); g.ellipse(CX, BASE, PLATE_R - 9, (PLATE_R - 9) * KZ, 0, 0, TAU); g.stroke();
    g.lineWidth = 1.6; g.strokeStyle = "rgba(58,50,42,0.55)"; g.beginPath(); g.ellipse(CX, BASE, PLATE_R, PLATE_R * KZ, 0, 0, TAU); g.stroke();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU, r0 = PLATE_R - (i % 6 === 0 ? 34 : 24);
      g.beginPath(); g.moveTo(CX + r0 * Math.cos(a), BASE + r0 * Math.sin(a) * KZ); g.lineTo(CX + (PLATE_R - 18) * Math.cos(a), BASE + (PLATE_R - 18) * Math.sin(a) * KZ); g.stroke();
    }
    for (const d of dots) {
      g.fillStyle = "#4c3c22"; g.beginPath(); g.ellipse(d.x, d.y + 1, 5.5, 3.4, 0, 0, TAU); g.fill();
      g.fillStyle = "#c2a262"; g.beginPath(); g.ellipse(d.x, d.y, 4.2, 2.6, 0, 0, TAU); g.fill();
    }
    for (let i = 0; i < 90; i++) {
      const x = rnd() * 1080, y = 1350 - rnd() * 50;
      for (let k = 0; k < 5; k++) {
        const len = 26 + rnd() * 46, bx = x + k * 3;
        g.strokeStyle = `rgba(30,52,24,${(0.35 + rnd() * 0.3).toFixed(3)})`; g.lineWidth = 1.4 + rnd() * 1.6;
        g.beginPath(); g.moveTo(bx, y); g.quadraticCurveTo(bx + (rnd() - 0.5) * 14, y - len * 0.6, bx + (rnd() - 0.5) * 34, y - len); g.stroke();
      }
    }
  }

  /* ================================ AUDIO ================================ */
  const at = (b) => T0 + b * BEAT;
  const master = ac.createGain(); master.gain.value = 0.7;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.18;
  const post = ac.createGain(); post.gain.value = 0.9;
  master.connect(comp); comp.connect(post); post.connect(ac.destination);
  master.gain.setValueAtTime(0.7, END - 0.9);
  master.gain.linearRampToValueAtTime(0, END - 0.04);

  const conv = ac.createConvolver();
  {
    const sr = ac.sampleRate, n = Math.floor(sr * 2.7), ir = ac.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0, e = 0;
      for (let i = 0; i < n; i++) {
        const x = i / n;
        lp += (0.9 - 0.72 * x) * (rnd() * 2 - 1 - lp);
        d[i] = lp * Math.exp(-7 * x) * (1 - x) * Math.min(1, i / (sr * 0.01));
        e += d[i] * d[i];
      }
      const k = 1 / Math.sqrt(e);
      for (let i = 0; i < n; i++) d[i] *= k;
    }
    conv.buffer = ir;
  }
  const wet = ac.createGain(); wet.gain.value = 0.3; conv.connect(wet); wet.connect(master);
  const bus = (send) => { const b = ac.createGain(); b.connect(master); const s = ac.createGain(); s.gain.value = send; b.connect(s); s.connect(conv); return b; };
  const mBus = bus(0.4), xBus = bus(0.6), pBus = bus(0.3), bassBus = bus(0.05), dBus = bus(0.22), fBus = bus(0.75);

  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }

  const partials = (t, f, vel, pan, out, parts) => {
    const o = ac.createGain(); o.gain.value = vel;
    const p = ac.createStereoPanner(); p.pan.value = pan;
    o.connect(p); p.connect(out);
    for (const [r, a, d] of parts) {
      if (f * r > 11000) continue;
      const osc = ac.createOscillator(); osc.type = "sine"; osc.frequency.value = f * r;
      const og = ac.createGain();
      og.gain.setValueAtTime(0, t);
      og.gain.linearRampToValueAtTime(a, t + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(og); og.connect(o); osc.start(t); osc.stop(t + d + 0.03);
    }
  };
  const knock = (t, freq, vel) => {
    const s = ac.createBufferSource(); s.buffer = noise;
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = 1.2;
    const gn = ac.createGain();
    gn.gain.setValueAtTime(vel, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    s.connect(bp); bp.connect(gn); gn.connect(dBus); s.start(t, rnd() * 0.8, 0.05);
  };
  // marimba-like mallet: the day
  const mallet = (t, midi, vel, pan) => {
    const f = mtof(midi), ring = 1.5 * Math.pow(261.6 / f, 0.4);
    partials(t, f, vel, pan, mBus, [[1, 1, ring], [1.004, 0.28, ring * 0.85], [3.98, 0.2, ring * 0.2], [9.2, 0.05, ring * 0.06]]);
    knock(t, f * 2.6, 0.22 * vel);
  };
  // music-box tine: the night
  const box = (t, midi, vel, pan) => {
    const f = mtof(midi);
    partials(t, f, vel, pan, xBus, [[1, 1, 2.3], [1.002, 0.4, 2.0], [2, 0.3, 1.3], [3.01, 0.1, 0.6], [5.42, 0.06, 0.12]]);
    knock(t, f * 3, 0.1 * vel);
  };
  // small pluck: the half-hour dots
  const pluck = (t, midi, vel, pan) => {
    const f = mtof(midi);
    const o = ac.createOscillator(); o.type = "triangle"; o.frequency.value = f;
    const o2 = ac.createOscillator(); o2.type = "sine"; o2.frequency.value = f * 2;
    const g2 = ac.createGain(); g2.gain.value = 0.25;
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vel, t + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    const p = ac.createStereoPanner(); p.pan.value = pan;
    o.connect(gn); o2.connect(g2); g2.connect(gn); gn.connect(p); p.connect(dBus);
    o.start(t); o2.start(t); o.stop(t + 0.6); o2.stop(t + 0.6);
  };
  const pad = (t, dur, notes, level, cutoff, attack = 0.5, release = 1.1) => {
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(level, t + attack);
    gn.gain.setValueAtTime(level, t + Math.max(attack + 0.01, dur));
    gn.gain.linearRampToValueAtTime(0, t + dur + release);
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(cutoff * 0.55, t);
    lp.frequency.linearRampToValueAtTime(cutoff, t + Math.max(attack, dur * 0.7));
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 150;
    lp.connect(hp); hp.connect(gn); gn.connect(pBus);
    notes.forEach((m, i) => {
      [-7, 6].forEach((det, k) => {
        const o = ac.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(m); o.detune.value = det + i * 1.7 + k * 2;
        const og = ac.createGain(); og.gain.value = 0.5 / notes.length;
        o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + release + 0.05);
      });
    });
  };
  const bass = (t, dur, midi, vel, attack = 0.025) => {
    const f = mtof(midi);
    const o = ac.createOscillator(); o.type = "sine"; o.frequency.value = f;
    const o2 = ac.createOscillator(); o2.type = "triangle"; o2.frequency.value = f * 2;
    const g2 = ac.createGain(); g2.gain.value = 0.2;
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vel, t + attack);
    gn.gain.exponentialRampToValueAtTime(vel * 0.7, t + Math.max(attack + 0.02, 0.4));
    gn.gain.setValueAtTime(vel * 0.7, t + Math.max(0.42, dur - 0.1));
    gn.gain.linearRampToValueAtTime(0, t + dur + 0.1);
    o.connect(gn); o2.connect(g2); g2.connect(gn); gn.connect(bassBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.15); o2.stop(t + dur + 0.15);
  };
  const kick = (t, vel) => {
    const o = ac.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(128, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vel, t + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(gn); gn.connect(dBus); o.start(t); o.stop(t + 0.36);
  };
  const shaker = (t, vel, len = 0.05) => {
    const s = ac.createBufferSource(); s.buffer = noise;
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 6500;
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vel, t + 0.005); gn.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(hp); hp.connect(gn); gn.connect(dBus); s.start(t, rnd() * 0.9, len + 0.03);
  };
  const swell = (t, dur, peak, tail) => {
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 4200;
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + dur); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur + tail);
    s.connect(hp); hp.connect(gn); gn.connect(fBus); s.start(t, rnd() * 0.5); s.stop(t + dur + tail + 0.05);
  };
  const air = (t, dur, peak) => {
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(420, t); bp.frequency.exponentialRampToValueAtTime(2400, t + dur);
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(peak, t + dur * 0.45); gn.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(bp); bp.connect(gn); gn.connect(fBus); s.start(t); s.stop(t + dur + 0.05);
  };
  const twinkle = (t, midi, vel, pan) => {
    const o = ac.createOscillator(); o.type = "sine"; o.frequency.value = mtof(midi);
    const gn = ac.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vel, t + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    const p = ac.createStereoPanner(); p.pan.value = pan;
    o.connect(gn); gn.connect(p); p.connect(fBus); o.start(t); o.stop(t + 0.4);
  };

  // the tune: sun plays it in quarter notes, moon in eighths an octave up
  marks.forEach((mk) => mallet(at(mk.beat), mk.midi, 0.42 + 0.16 * mk.g, mk.pan));
  dots.forEach((d) => pluck(at(d.beat), ARP[d.j], 0.2, -d.pan * 0.6));
  marks.forEach((mk) => box(at(mk.nbeat), mk.midi + 12, 0.22 + 0.1 * mk.g, mk.pan));
  dots.forEach((d) => pluck(at(d.nbeat), ARP[d.j] + 12, 0.085, -d.pan * 0.6));

  pad(at(0), 4, [55, 62, 69, 71], 0.3, 900, 0.9);        // G
  pad(at(4), 4, [52, 59, 62, 67], 0.34, 1500);           // Em7
  pad(at(8), 4, [48, 55, 59, 64], 0.4, 2700);            // Cmaj7 (noon)
  pad(at(12), 2, [50, 57, 62, 66], 0.36, 1900);          // D
  pad(at(14), 2, [50, 57, 62, 67], 0.33, 1400);          // Dsus4
  pad(at(16), 4, [52, 59, 62, 67], 0.3, 1500);           // Em7
  pad(at(20), 2, [48, 55, 59, 64], 0.32, 1700);          // Cmaj7
  pad(at(22), 2, [50, 57, 62, 66], 0.32, 1500);          // D
  pad(at(24), 2.4, [43, 55, 62, 69, 71], 0.5, 3000, 0.04, 0.3); // G

  [[0, 3.6, 43, 0.36], [4, 1.7, 40, 0.42], [6, 1.3, 40, 0.34], [7.5, 0.45, 40, 0.28], [8, 1.7, 36, 0.46], [10, 1.3, 36, 0.38], [11.5, 0.45, 36, 0.3],
    [12, 1.7, 38, 0.44], [14, 1.4, 38, 0.36], [15.5, 0.45, 38, 0.26], [16, 3.7, 40, 0.34], [20, 1.8, 36, 0.34], [22, 1.8, 38, 0.34], [24, 2.2, 43, 0.5]]
    .forEach(([b, d, m, v], i) => bass(at(b), d, m, v, i === 0 ? 0.35 : 0.025));
  [[4, 0.4], [6, 0.4], [8, 0.46], [9, 0.36], [10, 0.44], [11, 0.36], [12, 0.42], [14, 0.4], [24, 0.5]].forEach(([b, v]) => kick(at(b), v));
  for (let b = 4.5; b < 16; b += 1) shaker(at(b), b < 8 ? 0.04 : b < 12 ? 0.065 : 0.05 * (1 - (b - 12) / 5));
  for (let b = 8.25; b < 12; b += 0.5) shaker(at(b), 0.028, 0.03);
  air(at(0), 3.6 * BEAT, 0.03);
  swell(at(6.9), 1.1 * BEAT, 0.045, 0.5);
  swell(at(22.4), 1.6 * BEAT, 0.085, 1.0);
  for (let i = 0; i < 14; i++) twinkle(at(17 + rnd() * 6.4), [91, 93, 95, 98, 100][Math.floor(rnd() * 5)], 0.022 + rnd() * 0.03, rnd() * 1.6 - 0.8);
  [55, 62, 67, 71, 74].forEach((m, i) => mallet(at(24) + i * 0.032, m, 0.4 - i * 0.03, (i - 2) * 0.25));
  [79, 86, 91].forEach((m, i) => box(at(24) + 0.03 + i * 0.05, m, 0.24, (i - 1) * 0.4));

  /* ================================ PICTURE ================================ */
  const vignette = ctx.createRadialGradient(CX, 640, 380, CX, 700, 980);
  vignette.addColorStop(0, "rgba(6,5,20,0)"); vignette.addColorStop(1, "rgba(6,5,20,0.44)");

  function rays(x, y, col, a, rot) {
    if (a < 0.004) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 14; i++) {
      ctx.rotate(TAU / 14);
      const len = 520 + 170 * Math.sin(i * 2.4);
      const gr = ctx.createLinearGradient(0, 0, len, 0);
      gr.addColorStop(0, css(col, a)); gr.addColorStop(1, css(col, 0));
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(34, -10); ctx.lineTo(len, 0); ctx.lineTo(34, 10); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function star(x, y, a, flare) {
    const R = 13 + 42 * flare;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, css(STAR, 0.5 * a + 0.75 * flare));
    gr.addColorStop(0.3, css(STAR, 0.14 * a + 0.28 * flare));
    gr.addColorStop(1, css(STAR, 0));
    ctx.fillStyle = gr; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
    ctx.fillStyle = `rgba(255,255,255,${clamp(0.9 * a + flare, 0, 1).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(x, y, 1.9 + 2.4 * flare, 0, TAU); ctx.fill();
    const L = 7 + 24 * flare;
    ctx.strokeStyle = css(STAR, 0.4 * a + 0.5 * flare); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.moveTo(x, y - L); ctx.lineTo(x, y + L); ctx.stroke();
  }
  function markBase(mk) {
    ctx.fillStyle = "#463720"; ctx.beginPath(); ctx.ellipse(mk.x, mk.y + 2.5, 17, 10.5, 0, 0, TAU); ctx.fill();
    const gr = ctx.createLinearGradient(mk.x, mk.y - 9, mk.x, mk.y + 9);
    gr.addColorStop(0, "#cda864"); gr.addColorStop(0.5, "#90703a"); gr.addColorStop(1, "#5a4425");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(mk.x, mk.y, 14, 9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(255,240,200,0.55)"; ctx.beginPath(); ctx.ellipse(mk.x - 3, mk.y - 3, 6, 2.8, -0.2, 0, TAU); ctx.fill();
  }
  function glow(x, y, lvl, col) {
    if (lvl < 0.004) return;
    const R = 26 + 50 * Math.min(lvl, 1.2);
    ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.7);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    gr.addColorStop(0, css(col, 0.95 * lvl)); gr.addColorStop(0.35, css(col, 0.4 * lvl)); gr.addColorStop(1, css(col, 0));
    ctx.fillStyle = gr; ctx.fillRect(-R, -R, 2 * R, 2 * R);
    ctx.restore();
    ctx.fillStyle = css([255, 255, 255], 0.9 * lvl);
    ctx.beginPath(); ctx.ellipse(x, y - 1, 8, 4.8, 0, 0, TAU); ctx.fill();
  }
  function strike(x, y, age, col, scale) {
    if (age <= 0 || age > 1.5) return;
    for (let k = 0; k < 2; k++) {
      const a = age - k * 0.14;
      if (a <= 0 || a > 1.3) continue;
      const r = (14 + 150 * (1 - Math.exp(-a * 2.4))) * scale;
      ctx.strokeStyle = css(col, 0.75 * Math.pow(1 - a / 1.3, 1.6)); ctx.lineWidth = 2.2 - a;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * KZ, 0, 0, TAU); ctx.stroke();
    }
    if (age < 0.8) {
      const a = 0.55 * (1 - age / 0.8), h = 320 * scale;
      let gr = ctx.createLinearGradient(0, y, 0, y - h);
      gr.addColorStop(0, css(col, a)); gr.addColorStop(1, css(col, 0));
      ctx.fillStyle = gr; ctx.fillRect(x - 4, y - h, 8, h);
      gr = ctx.createLinearGradient(0, y, 0, y - h);
      gr.addColorStop(0, css(col, a * 0.3)); gr.addColorStop(1, css(col, 0));
      ctx.fillStyle = gr; ctx.fillRect(x - 15, y - h, 30, h);
    }
  }
  function shadow(st, k, col) {
    if (!st || k <= 0.004) return;
    const L = Math.min(st.L, 1700);
    const tx = CX + L * Math.sin(st.az), ty = BASE + L * Math.cos(st.az) * KZ;
    const gr = ctx.createLinearGradient(CX, BASE, tx, ty);
    gr.addColorStop(0, css(col, 0.5 * k));
    gr.addColorStop(1, css(col, 0.34 * k * clamp(620 / L, 0.2, 1)));
    ctx.save();
    ctx.shadowColor = css(col, 0.5 * k); ctx.shadowBlur = 22 * SX;
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(478, 956); ctx.lineTo(tx, ty); ctx.lineTo(604, 956); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function dialLines(a) {
    ctx.strokeStyle = css(MOON, a); ctx.lineWidth = 2;
    for (const r of [PLATE_R * 0.36, PLATE_R * 0.68, PLATE_R - 9]) { ctx.beginPath(); ctx.ellipse(CX, BASE, r, r * KZ, 0, 0, TAU); ctx.stroke(); }
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 24; i++) {
      const an = (i / 24) * TAU;
      ctx.beginPath(); ctx.moveTo(CX + 74 * Math.cos(an), BASE + 74 * Math.sin(an) * KZ); ctx.lineTo(CX + (PLATE_R - 18) * Math.cos(an), BASE + (PLATE_R - 18) * Math.sin(an) * KZ); ctx.stroke();
    }
  }

  function render(t) {
    const beat = Math.max(0, t / BEAT);
    const P = palette(beat);
    const nf = smooth(14.4, 18, beat);
    const s = beat <= 16.2 ? sun(beat) : null;
    const mb = 1 + 2 * (beat - 16);                       // the moon runs the sun's day at double speed
    const m = mb >= 0 && mb <= 16 ? sun(mb) : null;
    const sunK = s ? smooth(0.015, 0.16, s.g) * (1 - smooth(15.5, 16.1, beat)) : 0;
    const moonK = m ? smooth(0.015, 0.16, m.g) : 0;
    const sunCol = s ? mix([255, 100, 52], [255, 247, 222], Math.pow(s.g, 0.75)) : GOLD;
    const ageF = t - 24 * BEAT;

    ctx.setTransform(SX, 0, 0, SY, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";

    /* sky */
    const sky = ctx.createLinearGradient(0, 0, 0, HOR);
    sky.addColorStop(0, css(P.top)); sky.addColorStop(0.6, css(P.mid)); sky.addColorStop(1, css(P.hor));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 1080, HOR + 4);

    /* stars: the notes of the day, and the constellation they draw */
    if (nf > 0.01) {
      ctx.globalCompositeOperation = "lighter";
      for (const st of bgStars) {
        const tw = 0.5 + 0.5 * Math.sin(st.p + t * st.w);
        ctx.fillStyle = `rgba(214,228,255,${(nf * st.a * tw).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.lineWidth = 1.3;
      for (let i = 1; i < marks.length; i++) {
        const a = t - marks[i].nbeat * BEAT;
        if (a <= 0) continue;
        const p = clamp(a / 0.3, 0, 1), A = marks[i - 1], B = marks[i];
        ctx.strokeStyle = css(STAR, 0.4 * nf);
        ctx.beginPath(); ctx.moveTo(A.x, A.sy); ctx.lineTo(lerp(A.x, B.x, p), lerp(A.sy, B.sy, p)); ctx.stroke();
      }
      for (const mk of marks) {
        const aN = t - mk.nbeat * BEAT;
        let flare = aN > 0 ? Math.exp(-aN / 0.8) : 0;
        if (ageF > 0) flare = Math.max(flare, 0.9 * Math.exp(-ageF / 1.1));
        star(mk.x, mk.sy, nf * (0.6 + 0.4 * Math.sin(t * 2.3 + mk.i * 1.9)), flare);
      }
    }

    /* clouds */
    const ca = lerp(0.5, 0.32, nf);
    for (const c of clouds) {
      const x0 = (((c.x + t * c.v + 200) % 1500) + 1500) % 1500 - 200;
      for (const p of c.puffs) {
        ctx.save(); ctx.translate(x0 + p.dx, c.y + p.dy); ctx.scale(1, p.ry / p.rx);
        const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, p.rx);
        gr.addColorStop(0, css(P.cloud, ca * c.a)); gr.addColorStop(0.55, css(P.cloud, ca * c.a * 0.5)); gr.addColorStop(1, css(P.cloud, 0));
        ctx.fillStyle = gr; ctx.fillRect(-p.rx, -p.rx, 2 * p.rx, 2 * p.rx);
        ctx.restore();
      }
    }

    /* sun */
    if (s) {
      const g = s.g, out = 1 - smooth(15.7, 16.2, beat), flash = Math.exp(-Math.pow((beat - 8) / 1.2, 2));
      const R = 250 + 90 * flash;
      ctx.globalCompositeOperation = "lighter";
      let gr = ctx.createRadialGradient(s.sx, s.sy, 0, s.sx, s.sy, R);
      gr.addColorStop(0, css(sunCol, 0.55 * out)); gr.addColorStop(0.25, css(sunCol, 0.22 * out)); gr.addColorStop(1, css(sunCol, 0));
      ctx.fillStyle = gr; ctx.fillRect(s.sx - R, s.sy - R, 2 * R, 2 * R);
      rays(s.sx, s.sy, sunCol, (0.035 + 0.13 * flash) * out * g, t * 0.05);
      ctx.globalCompositeOperation = "source-over";
      const rad = 42 + 12 * (1 - g);
      gr = ctx.createRadialGradient(s.sx, s.sy, 0, s.sx, s.sy, rad);
      gr.addColorStop(0, css(mix(sunCol, [255, 255, 255], 0.7))); gr.addColorStop(0.8, css(sunCol)); gr.addColorStop(1, css(sunCol, 0));
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(s.sx, s.sy, rad, 0, TAU); ctx.fill();
    }
    /* moon */
    if (m) {
      const fade = smooth(0, 0.06, m.g) * (1 - smooth(15.94, 16, mb));
      ctx.globalCompositeOperation = "lighter";
      let gr = ctx.createRadialGradient(m.sx, m.sy, 0, m.sx, m.sy, 230);
      gr.addColorStop(0, `rgba(190,210,255,${(0.34 * fade).toFixed(3)})`); gr.addColorStop(0.3, `rgba(150,180,255,${(0.12 * fade).toFixed(3)})`); gr.addColorStop(1, "rgba(150,180,255,0)");
      ctx.fillStyle = gr; ctx.fillRect(m.sx - 230, m.sy - 230, 460, 460);
      ctx.globalCompositeOperation = "source-over";
      gr = ctx.createRadialGradient(m.sx - 8, m.sy - 8, 2, m.sx, m.sy, 36);
      gr.addColorStop(0, `rgba(250,252,255,${fade.toFixed(3)})`); gr.addColorStop(1, `rgba(206,218,244,${fade.toFixed(3)})`);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(m.sx, m.sy, 36, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(150,168,210,${(0.35 * fade).toFixed(3)})`;
      for (const [dx, dy, r] of [[-10, -6, 8], [9, 6, 10], [-4, 14, 5], [12, -12, 4]]) { ctx.beginPath(); ctx.ellipse(m.sx + dx, m.sy + dy, r, r * 0.9, 0, 0, TAU); ctx.fill(); }
    }

    /* hills */
    const dark = mix([8, 10, 24], P.amb, 0.25);
    for (const h of hills) {
      ctx.fillStyle = css(mix(P.hor, dark, h.k));
      ctx.beginPath(); ctx.moveTo(-12, HOR + 60);
      for (const [x, y] of h.pts) ctx.lineTo(x, y);
      ctx.lineTo(1092, HOR + 60); ctx.closePath(); ctx.fill();
    }

    /* ground, lit by the hour */
    ctx.drawImage(ground, 0, HOR);
    for (const mk of marks) markBase(mk);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = css(P.amb); ctx.fillRect(0, HOR, 1080, 1350 - HOR);
    ctx.globalCompositeOperation = "source-over";
    const hz = ctx.createLinearGradient(0, HOR, 0, HOR + 150);
    hz.addColorStop(0, css(P.hor, 0.8)); hz.addColorStop(1, css(P.hor, 0));
    ctx.fillStyle = hz; ctx.fillRect(0, HOR, 1080, 150);
    ctx.globalCompositeOperation = "lighter";
    for (const [st, col, k] of [[s, sunCol, sunK], [m, MOON, moonK * 0.5]]) {
      if (!st || k <= 0.01) continue;
      const gr = ctx.createRadialGradient(st.sx, HOR, 10, st.sx, HOR, 950);
      gr.addColorStop(0, css(col, 0.3 * k)); gr.addColorStop(0.5, css(col, 0.08 * k)); gr.addColorStop(1, css(col, 0));
      ctx.fillStyle = gr; ctx.fillRect(0, HOR, 1080, 1350 - HOR);
    }
    ctx.globalCompositeOperation = "source-over";

    /* the two shadows */
    shadow(s, sunK, [24, 22, 54]);
    shadow(m, moonK * 0.9, [3, 5, 18]);
    ctx.fillStyle = "rgba(8,8,26,0.28)"; ctx.beginPath(); ctx.ellipse(CX, 960, 88, 13, 0, 0, TAU); ctx.fill();

    /* strikes */
    ctx.globalCompositeOperation = "lighter";
    for (const mk of marks) {
      const aD = t - mk.beat * BEAT, aN = t - mk.nbeat * BEAT;
      let lvl = 0, col = GOLD;
      if (aD > 0) lvl = Math.exp(-aD / 0.42) + 0.2 * Math.exp(-aD / 5);
      if (aN > 0) { const l = Math.exp(-aN / 0.36) + 0.24; if (l > lvl) { lvl = l; col = MOON; } }
      if (ageF > 0) { const l = 0.42 + 0.6 * Math.exp(-ageF / 0.7) + 0.08 * Math.sin(ageF * 3.2); if (l > lvl) { lvl = l; col = MOON; } }
      glow(mk.x, mk.y, lvl, col);
      strike(mk.x, mk.y, aD, GOLD, 1);
      strike(mk.x, mk.y, aN, MOON, 0.8);
    }
    for (const d of dots) {
      for (const [a, col] of [[t - d.beat * BEAT, GOLD], [t - d.nbeat * BEAT, MOON]]) {
        if (a <= 0 || a > 0.6) continue;
        const k = 1 - a / 0.6, r = 6 + 26 * (1 - k);
        const gr = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, 26);
        gr.addColorStop(0, css(col, 0.9 * k)); gr.addColorStop(1, css(col, 0));
        ctx.fillStyle = gr; ctx.fillRect(d.x - 26, d.y - 26, 52, 52);
        ctx.strokeStyle = css(col, 0.6 * k); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(d.x, d.y, r, r * KZ, 0, 0, TAU); ctx.stroke();
      }
    }
    if (ageF > 0) {
      dialLines(0.5 * Math.exp(-ageF / 1.1) + 0.1);
      const r = 60 + 520 * (1 - Math.exp(-ageF * 1.8));
      ctx.strokeStyle = css(MOON, 0.7 * Math.exp(-ageF / 0.9)); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(CX, BASE, r, r * KZ, 0, 0, TAU); ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";

    /* the gnomon, backlit */
    const sL = s ? sunK * 0.6 * clamp((CX - s.sx) / 240, 0, 1) : 0, sR = s ? sunK * 0.6 * clamp((s.sx - CX) / 240, 0, 1) : 0;
    const mL = m ? moonK * 0.5 * clamp((CX - m.sx) / 240, 0, 1) : 0, mR = m ? moonK * 0.5 * clamp((m.sx - CX) / 240, 0, 1) : 0;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(STONE_L[0][0], STONE_L[0][1]);
    for (let i = 1; i < STONE_L.length; i++) ctx.lineTo(STONE_L[i][0], STONE_L[i][1]);
    for (let i = 1; i < STONE_R.length; i++) ctx.lineTo(STONE_R[i][0], STONE_R[i][1]);
    ctx.quadraticCurveTo(CX, 976, 476, 962);
    ctx.closePath(); ctx.clip();
    const sg = ctx.createLinearGradient(476, 0, 606, 0);
    sg.addColorStop(0, css(mix(mix(P.stone, sunCol, sL), MOON, mL)));
    sg.addColorStop(0.4, css(P.stone)); sg.addColorStop(0.6, css(P.stone));
    sg.addColorStop(1, css(mix(mix(P.stone, sunCol, sR), MOON, mR)));
    ctx.fillStyle = sg; ctx.fillRect(470, TIPY - 10, 140, 790);
    const sv = ctx.createLinearGradient(0, TIPY, 0, BASE + 20);
    sv.addColorStop(0, "rgba(255,255,255,0.12)"); sv.addColorStop(0.45, "rgba(255,255,255,0)"); sv.addColorStop(1, "rgba(0,0,0,0.3)");
    ctx.fillStyle = sv; ctx.fillRect(470, TIPY - 10, 140, 790);
    ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.lineWidth = 1.3;
    for (const c of cracks) { ctx.beginPath(); c.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    ctx.lineWidth = 3; ctx.lineJoin = "round";
    for (const [pts, col, k] of [[STONE_L, sunCol, sL], [STONE_R, sunCol, sR], [STONE_L, MOON, mL], [STONE_R, MOON, mR]]) {
      if (k < 0.01) continue;
      ctx.strokeStyle = css(col, Math.min(1, k * 2.2));
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    }
    ctx.restore();

    /* each note leaves its stone and climbs to become a star */
    ctx.globalCompositeOperation = "lighter";
    for (const mk of marks) {
      const age = t - mk.beat * BEAT;
      if (age <= 0 || age > 3.5) continue;
      const fade = age > 2.6 ? Math.max(0, 1 - (age - 2.6) / 0.9) : 1;
      for (let k = 8; k >= 0; k--) {
        const a = age - k * 0.03;
        if (a <= 0) continue;
        const q = clamp(a / 2.6, 0, 1), e = 1 - Math.pow(1 - q, 3);
        const x = mk.x + Math.sin(a * 3.1 + mk.i * 1.7) * 20 * (1 - q), y = lerp(mk.y - 6, mk.sy, e);
        if (k === 0) {
          const gr = ctx.createRadialGradient(x, y, 0, x, y, 30);
          gr.addColorStop(0, css(GOLD, 0.75 * fade)); gr.addColorStop(1, css(GOLD, 0));
          ctx.fillStyle = gr; ctx.fillRect(x - 30, y - 30, 60, 60);
        }
        ctx.fillStyle = css([255, 240, 205], fade * (1 - k / 9));
        ctx.beginPath(); ctx.arc(x, y, 3.6 - k * 0.34, 0, TAU); ctx.fill();
      }
    }
    /* last chord: the tip answers the noon star */
    if (ageF > 0) {
      const f = Math.exp(-ageF / 1.3);
      let gr = ctx.createLinearGradient(0, TIPY, 0, 20);
      gr.addColorStop(0, css(MOON, 0.55 * f)); gr.addColorStop(1, css(MOON, 0));
      ctx.fillStyle = gr; ctx.fillRect(541, 20, 4, TIPY - 20);
      gr = ctx.createRadialGradient(543, TIPY, 0, 543, TIPY, 70);
      gr.addColorStop(0, css(MOON, 0.8 * f)); gr.addColorStop(1, css(MOON, 0));
      ctx.fillStyle = gr; ctx.fillRect(473, TIPY - 70, 140, 140);
    }
    ctx.globalCompositeOperation = "source-over";

    ctx.fillStyle = vignette; ctx.fillRect(0, 0, 1080, 1350);
  }

  /* ---------- run: picture follows the audio clock ---------- */
  if (ac.state === "suspended" && ac.resume) ac.resume().catch(() => {});
  const wall0 = performance.now();
  const clock = () => (ac.state === "running" ? ac.currentTime - T0 : (performance.now() - wall0) / 1000 - 0.05);
  let raf = 0, dead = false;
  const loop = () => { if (dead) return; render(clock()); raf = requestAnimationFrame(loop); };
  loop();

  return () => { dead = true; cancelAnimationFrame(raf); try { post.disconnect(); } catch (e) { /* already gone */ } };
}
