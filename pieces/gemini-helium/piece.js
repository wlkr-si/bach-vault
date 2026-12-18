export const title = 'Meridian';

export function start({ audioContext, canvas, duration = 15, random = Math.random }) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const DESIGN_W = 1080;
  const DESIGN_H = 1350;
  const CX = 540;
  const CY = 575;
  const TAU = Math.PI * 2;
  const S = Math.max(0.1, duration) / 15;

  // Musical grid: 128 BPM, 8 bars of 4/4 = exactly 15.000s
  const BPM = 128;
  const BEAT = (60 / BPM) * S;
  const EIGHTH = BEAT * 0.5;
  const BAR = BEAT * 4;

  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOutSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
  const rgbStr = (c, a = 1) =>
    `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp(a, 0, 1).toFixed(4)})`;
  const mixRGB = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const randRange = (lo, hi) => lo + (hi - lo) * random();

  // ---------------------------------------------------------------------------
  // 1. COMPOSED SCORE (Single Source of Truth for Audio + Visuals)
  // ---------------------------------------------------------------------------
  // Harmonic arc:
  //   Bar 1: Cm9 (twilight awakening)
  //   Bar 2: Abmaj7#11 (Lydian expansion)
  //   Bar 3: Fm9 -> Eb/G (polyrhythmic momentum)
  //   Bar 4: Abmaj9 -> Bb9sus4 (climbing tension & suspended breath)
  //   Bar 5: Ebmaj9 (golden sunrise lift + soaring melody entrance)
  //   Bar 6: Cm9 -> Fm11 -> Dbmaj9 -> Bb13sus4 (bVII chills & baroque harp climb)
  //   Bar 7: Ebmaj9(#11) (monumental syzygy climax)
  //   Bar 8: Ebmaj9 (open pearl resolution & afterglow)

  const chords = [
    { start: 0.00 * BAR, end: 1.00 * BAR, name: 'Cm9',       notes: [48, 55, 62, 63, 70],     padGain: 0.085, cutoff: 620,  endCutoff: 880  },
    { start: 1.00 * BAR, end: 2.00 * BAR, name: 'Abmaj7#11', notes: [51, 56, 60, 62, 67],     padGain: 0.115, cutoff: 760,  endCutoff: 1120 },
    { start: 2.00 * BAR, end: 2.50 * BAR, name: 'Fm9',       notes: [53, 56, 60, 63, 67],     padGain: 0.120, cutoff: 1020, endCutoff: 1220 },
    { start: 2.50 * BAR, end: 3.00 * BAR, name: 'Eb/G',      notes: [55, 58, 63, 67, 74],     padGain: 0.125, cutoff: 1160, endCutoff: 1420 },
    { start: 3.00 * BAR, end: 3.50 * BAR, name: 'Abmaj9',    notes: [51, 56, 60, 67, 70],     padGain: 0.135, cutoff: 1320, endCutoff: 1580 },
    { start: 3.50 * BAR, end: 4.00 * BAR, name: 'Bb9sus4',   notes: [53, 58, 60, 63, 65],     padGain: 0.110, cutoff: 1420, endCutoff: 960  },
    { start: 4.00 * BAR, end: 5.00 * BAR, name: 'Ebmaj9',    notes: [51, 55, 58, 62, 65, 70], padGain: 0.165, cutoff: 1650, endCutoff: 2280 },
    { start: 5.00 * BAR, end: 5.25 * BAR, name: 'Cm9',       notes: [51, 55, 58, 62, 67],     padGain: 0.145, cutoff: 1850, endCutoff: 2050 },
    { start: 5.25 * BAR, end: 5.50 * BAR, name: 'Fm11',      notes: [53, 56, 58, 63, 67],     padGain: 0.150, cutoff: 1950, endCutoff: 2200 },
    { start: 5.50 * BAR, end: 5.75 * BAR, name: 'Dbmaj9',    notes: [49, 53, 56, 60, 63],     padGain: 0.162, cutoff: 2100, endCutoff: 2450 },
    { start: 5.75 * BAR, end: 6.00 * BAR, name: 'Bb13sus4',  notes: [53, 58, 63, 65, 67],     padGain: 0.168, cutoff: 2250, endCutoff: 2720 },
    { start: 6.00 * BAR, end: 7.00 * BAR, name: 'Ebmaj9',    notes: [51, 55, 58, 62, 65, 70], padGain: 0.190, cutoff: 2620, endCutoff: 1900 },
    { start: 7.00 * BAR, end: 8.00 * BAR, name: 'Ebmaj9',    notes: [51, 55, 58, 65, 70],     padGain: 0.115, cutoff: 1450, endCutoff: 420  },
  ];

  const pluckEvents = [];
  const malletEvents = [];
  const leadEvents = [];
  const bassEvents = [];
  const bellEvents = [];
  const tickEvents = [];
  const heartbeatEvents = [];
  const brushEvents = [];

  const pushPluck = (bar, beat, midi, vel, durBeats = 2.6, pan = 0) => {
    const hum = (random() - 0.5) * 0.008 * S;
    pluckEvents.push({
      t: clamp(bar * BAR + beat * BEAT + hum, 0, duration - 0.15),
      midi,
      vel: clamp(vel * randRange(0.93, 1.06), 0.05, 1),
      dur: durBeats * BEAT,
      pan: clamp(pan, -0.88, 0.88),
      stringIdx: Math.floor(random() * 24),
      seed: random(),
    });
  };

  const pushMallet = (bar, beat, midi, vel, pan = 0, track = 0) => {
    const hum = (random() - 0.5) * 0.006 * S;
    malletEvents.push({
      t: clamp(bar * BAR + beat * BEAT + hum, 0, duration - 0.15),
      midi,
      vel: clamp(vel * randRange(0.92, 1.06), 0.05, 1),
      dur: 0.9 * BEAT,
      pan: clamp(pan, -0.85, 0.85),
      track,
      seed: random(),
    });
  };

  const pushLead = (bar, beat, midi, durBeats, vel, glideFrom = null) => {
    leadEvents.push({
      t: clamp(bar * BAR + beat * BEAT, 0, duration - 0.2),
      midi,
      dur: durBeats * BEAT,
      vel: clamp(vel, 0.05, 1),
      glideFrom,
    });
  };

  const pushBass = (bar, beat, midi, durBeats, vel, isDrop = false) => {
    bassEvents.push({
      t: clamp(bar * BAR + beat * BEAT, 0, duration - 0.2),
      midi,
      dur: durBeats * BEAT,
      vel: clamp(vel, 0.05, 1),
      isDrop,
    });
  };

  const pushBell = (bar, beat, midi, durSec, vel, pan = 0, isGrand = false) => {
    bellEvents.push({
      t: clamp(bar * BAR + beat * BEAT, 0, duration - 0.25),
      midi,
      dur: durSec * S,
      vel: clamp(vel, 0.05, 1),
      pan,
      isGrand,
    });
  };

  // --- Tubular Bronze Bells (structural landmarks) ---
  pushBell(0, 0.0, 79, 3.2, 0.48, -0.22, false); // Opening distant G5
  pushBell(1, 0.0, 75, 2.8, 0.34,  0.26, false); // Eb5 echo
  pushBell(3, 3.0, 84, 2.1, 0.30,  0.00, false); // Breath suspension high C6
  pushBell(4, 0.0, 63, 4.2, 0.78, -0.10, true);  // SUNRISE LIFT Eb4
  pushBell(4, 0.0, 75, 3.8, 0.56,  0.14, true);  // Eb5 shimmer
  pushBell(6, 0.0, 51, 4.0, 0.90,  0.00, true);  // CLIMAX deep bronze Eb3
  pushBell(6, 0.0, 63, 4.0, 0.74, -0.18, true);  // Eb4
  pushBell(6, 0.0, 79, 3.6, 0.60,  0.20, true);  // G5 halo
  pushBell(7, 0.0, 75, 2.6, 0.46,  0.00, false); // Final Eb5 chime
  pushBell(7, 1.0, 82, 1.9, 0.24,  0.28, false); // Farewell Bb5 harmonic

  // --- Celesta / Plucked Glass Harp (Bach-inspired voice leading) ---
  [
    [0.0, 67, 0.78, -0.35], [0.5, 74, 0.52, 0.25], [1.0, 75, 0.62, -0.15],
    [1.5, 79, 0.80, 0.35],  [2.0, 74, 0.50, -0.25],[2.5, 70, 0.64, 0.15],
    [3.0, 75, 0.76, -0.30], [3.5, 74, 0.58, 0.32],
  ].forEach(([b, m, v, p]) => pushPluck(0, b, m, v, 2.5, p));

  [
    [0.0, 68, 0.76, -0.40], [0.5, 72, 0.58, 0.30], [1.0, 74, 0.66, -0.18],
    [1.5, 79, 0.82, 0.40],  [2.0, 75, 0.62, -0.28],[2.5, 74, 0.60, 0.22],
    [3.0, 72, 0.72, -0.34], [3.5, 79, 0.68, 0.34],
  ].forEach(([b, m, v, p]) => pushPluck(1, b, m, v, 2.6, p));

  [
    [0.0, 65, 0.76, -0.42], [0.5, 72, 0.62, 0.28], [1.0, 75, 0.70, -0.16], [1.5, 79, 0.80, 0.38],
    [2.0, 67, 0.78, -0.36], [2.5, 74, 0.68, 0.24], [3.0, 75, 0.76, -0.22], [3.5, 82, 0.84, 0.42],
  ].forEach(([b, m, v, p]) => pushPluck(2, b, m, v, 2.4, p));

  [
    [0.0, 68, 0.80, -0.45], [0.5, 75, 0.68, 0.32], [1.0, 79, 0.76, -0.22], [1.5, 82, 0.86, 0.45],
    [2.0, 70, 0.78, -0.35], [2.5, 77, 0.72, 0.28], [3.0, 82, 0.66, 0.00],
  ].forEach(([b, m, v, p]) => pushPluck(3, b, m, v, 2.2, p));

  // Bar 5: golden rolled harp flourish + sparkling Ebmaj9 ostinato
  pushPluck(4, 0.00, 63, 0.82, 2.8, -0.48);
  pushPluck(4, 0.06, 70, 0.54, 2.6, -0.14);
  pushPluck(4, 0.12, 74, 0.52, 2.6,  0.22);
  [
    [0.5, 70, 0.66, 0.36], [1.0, 74, 0.72, -0.26], [1.5, 79, 0.84, 0.46],
    [2.0, 75, 0.70, -0.38],[2.5, 74, 0.68, 0.30],  [3.0, 77, 0.74, -0.24], [3.5, 82, 0.86, 0.48],
  ].forEach(([b, m, v, p]) => pushPluck(4, b, m, v, 2.6, p));

  // Bar 6: baroque 16th-note harp ascent through Cm9 -> Fm11 -> Dbmaj9 -> Bb13sus4
  const b6Run = [
    60, 67, 70, 74, // Cm9
    65, 68, 72, 75, // Fm11
    61, 65, 68, 72, // Dbmaj9
    65, 70, 75, 79, // Bb13sus4
  ];
  b6Run.forEach((m, i) => {
    const pan = Math.sin((i / 15) * TAU) * 0.62;
    pushPluck(5, i * 0.25, m, 0.56 + (i / 15) * 0.38, 1.8, pan);
  });

  // Bar 7: radiant climax roll + sweeping harp waterfall (with fleeting A5 Lydian sparkle)
  pushPluck(6, 0.00, 63, 0.68, 3.0, -0.56);
  pushPluck(6, 0.05, 70, 0.66, 2.9, -0.20);
  pushPluck(6, 0.10, 75, 0.68, 2.9,  0.18);
  pushPluck(6, 0.15, 79, 0.70, 2.8,  0.52);
  const b7Cascade = [87, 82, 81, 82, 79, 77, 75, 74, 70, 67, 65, 63];
  b7Cascade.forEach((m, i) => {
    const pan = lerp(-0.68, 0.68, i / (b7Cascade.length - 1));
    pushPluck(6, 0.25 + i * 0.22, m, i === 0 ? 0.90 : lerp(0.82, 0.56, i / 11), 2.7, pan);
  });
  pushPluck(6, 3.0, 75, 0.68, 2.6, -0.24);
  pushPluck(6, 3.5, 79, 0.62, 2.4,  0.24);

  // Bar 8: luminous pearl afterglow
  pushPluck(7, 0.0, 70, 0.60, 2.8, -0.32);
  pushPluck(7, 0.5, 74, 0.48, 2.5,  0.22);
  pushPluck(7, 1.0, 77, 0.42, 2.2, -0.18);
  pushPluck(7, 1.5, 79, 0.38, 2.0,  0.28);
  pushPluck(7, 2.0, 75, 0.32, 1.8,  0.00);

  // --- Polyrhythmic Marimba / Kalimba (3-against-4 interlocking weave) ---
  const barPools = [
    [60, 67, 70],     // Cm9
    [63, 67, 70, 74], // Abmaj7#11
    [60, 65, 67, 70], // Fm9 / Eb/G
    [63, 65, 68, 70], // Abmaj9 / Bb9sus4
    [62, 65, 67, 70], // Ebmaj9
    [60, 63, 67, 70], // Cm9 default
    [63, 67, 70, 74], // Ebmaj9
    [63, 70],         // Ebmaj9 rest
  ];
  for (let i = 0; i < 36; i++) {
    const stepBeat = 3.0 + i * 0.75;
    if (stepBeat >= 28.0) break;
    const bar = Math.floor(stepBeat / 4);
    const lb = stepBeat - bar * 4;
    if (bar === 3 && lb >= 2.75) continue; // dramatic breath before lift
    let pool = barPools[bar] || barPools[0];
    if (bar === 5) {
      if (lb >= 1.0 && lb < 2.0) pool = [60, 63, 65, 68];      // Fm11
      else if (lb >= 2.0 && lb < 3.0) pool = [61, 65, 68, 72]; // Dbmaj9
      else if (lb >= 3.0) pool = [63, 65, 67, 70];             // Bb13sus4
    }
    const midi = pool[(i * 2 + bar) % pool.length];
    const vel = (bar < 2 ? 0.30 : bar < 4 ? 0.46 : bar < 6 ? 0.54 : 0.42) * (i % 3 === 0 ? 1.14 : 0.78);
    const pan = (i % 2 === 0 ? -1 : 1) * (0.35 + (i % 3) * 0.16);
    pushMallet(bar, lb, midi, vel, pan, i % 2);
  }
  for (let i = 0; i < 12; i++) {
    const bar = 4 + Math.floor(i / 8);
    const lb = (i % 8) * 0.5 + 0.25;
    if (bar === 5 && lb >= 2.0) continue;
    const midi = bar === 4 ? [70, 74, 77, 79][i % 4] : [67, 70, 72, 75][i % 4];
    pushMallet(bar, lb, midi, 0.28, i % 2 === 0 ? 0.55 : -0.55, 1);
  }

  // --- Soaring Solo Horn / Violin Lead (enters at Bar 5 sunrise lift!) ---
  pushLead(4, 0.00, 67, 1.50, 0.76, 63);   // G4
  pushLead(4, 1.50, 70, 0.50, 0.72, null); // Bb4
  pushLead(4, 2.00, 75, 1.25, 0.84, 70);   // Eb5
  pushLead(4, 3.25, 74, 0.75, 0.74, null); // D5
  pushLead(5, 0.00, 72, 1.00, 0.78, null); // C5
  pushLead(5, 1.00, 75, 1.00, 0.84, 72);   // Eb5
  pushLead(5, 2.00, 77, 1.00, 0.90, 75);   // F5 over Dbmaj9
  pushLead(5, 3.00, 79, 1.00, 0.94, 77);   // G5 over Bb13sus4
  pushLead(6, 0.00, 82, 1.50, 0.96, 79);   // Bb5 climax!
  pushLead(6, 1.50, 79, 0.50, 0.84, null); // G5
  pushLead(6, 2.00, 77, 0.75, 0.80, null); // F5
  pushLead(6, 2.75, 75, 2.25, 0.86, 77);   // Eb5 hold into Bar 8
  pushLead(7, 1.75, 74, 0.85, 0.34, null); // D5 echo
  pushLead(7, 2.65, 75, 1.35, 0.30, 74);   // Eb5 close

  // --- Warm Contrabass Line ---
  pushBass(0, 0.0, 36, 3.80, 0.62, false); // C2
  pushBass(1, 0.0, 44, 3.80, 0.70, false); // Ab2
  pushBass(2, 0.0, 41, 1.90, 0.72, false); // F2
  pushBass(2, 2.0, 43, 1.90, 0.76, false); // G2
  pushBass(3, 0.0, 44, 1.90, 0.78, false); // Ab2
  pushBass(3, 2.0, 46, 1.15, 0.70, false); // Bb2 (breath)
  pushBass(4, 0.0, 39, 3.80, 0.90, true);  // Eb2 lift
  pushBass(5, 0.0, 36, 0.95, 0.80, false); // C2
  pushBass(5, 1.0, 41, 0.95, 0.82, false); // F2
  pushBass(5, 2.0, 37, 0.95, 0.86, false); // Db2
  pushBass(5, 3.0, 46, 0.95, 0.88, false); // Bb2
  pushBass(6, 0.0, 39, 3.85, 0.98, true);  // Eb2 climax
  pushBass(7, 0.0, 39, 3.10, 0.56, false); // Eb2 repose

  // --- Horological Escapement Ticks & Organic Percussion ---
  for (let b = 0; b < 32; b++) {
    const bar = Math.floor(b / 4);
    const lb = b % 4;
    if (bar === 3 && lb === 3) continue;
    if (bar === 7 && lb >= 2) continue;
    tickEvents.push({
      t: clamp(b * BEAT, 0, duration - 0.1),
      accent: lb === 0 || lb === 2,
      vel: bar === 0 ? 0.36 : bar === 1 ? 0.30 : bar < 6 ? 0.24 : 0.18,
      pan: lb % 2 === 0 ? -0.18 : 0.18,
    });
    if (bar >= 1 && bar <= 5 && !(bar === 3 && lb >= 2)) {
      tickEvents.push({
        t: clamp(b * BEAT + EIGHTH, 0, duration - 0.1),
        accent: false,
        vel: bar >= 4 ? 0.22 : 0.15,
        pan: lb % 2 === 0 ? 0.24 : -0.24,
      });
    }
  }

  [
    [1, 0.0, 0.38], [2, 0.0, 0.56], [2, 2.0, 0.48], [2, 3.5, 0.34],
    [3, 0.0, 0.62], [3, 1.5, 0.42], [3, 2.0, 0.54],
    [4, 0.0, 0.86], [4, 2.0, 0.64], [4, 3.5, 0.48],
    [5, 0.0, 0.76], [5, 1.0, 0.56], [5, 2.0, 0.80], [5, 3.0, 0.72], [5, 3.5, 0.58],
    [6, 0.0, 0.96], [6, 2.5, 0.42],
  ].forEach(([bar, lb, vel]) => heartbeatEvents.push({ t: bar * BAR + lb * BEAT, vel }));

  for (let i = 0; i < 48; i++) {
    const stepBeat = 8 + i * 0.5;
    if (stepBeat >= 28) break;
    const bar = Math.floor(stepBeat / 4);
    const lb = stepBeat - bar * 4;
    if (bar === 3 && lb >= 3.0) continue;
    if (bar === 6 && lb >= 1.5) continue;
    brushEvents.push({
      t: stepBeat * BEAT,
      vel: (lb % 1 === 0 ? 0.20 : 0.12) * (bar >= 4 ? 1.22 : 0.85),
      pan: i % 2 === 0 ? 0.30 : -0.30,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. WEB AUDIO SYNTHESIS ENGINE & MASTERING CHAIN
  // ---------------------------------------------------------------------------
  const sr = audioContext.sampleRate || 48000;
  const baseNow = audioContext.currentTime;
  const t0 = baseNow + 0.035;
  const endCap = baseNow + Math.max(0.25, duration - 0.04);

  const makeNoiseBuffer = (sec) => {
    const len = Math.max(1, Math.floor(sr * sec));
    const buf = audioContext.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = random() * 2 - 1;
    return buf;
  };
  const noiseBuf = makeNoiseBuffer(1.5);

  // Algorithmic stereo stone-hall convolution reverb (2.55s)
  const makeReverbIR = (sec = 2.55) => {
    const len = Math.floor(sr * sec);
    const ir = audioContext.createBuffer(2, len, sr);
    const early = [
      [0.011, 0.38, -0.50], [0.019, 0.30, 0.45], [0.029, 0.24, -0.35],
      [0.043, 0.20,  0.55], [0.059, 0.16, -0.60], [0.074, 0.12, 0.30],
    ];
    for (let ch = 0; ch < 2; ch++) {
      const out = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const env = Math.pow(1 - u, 2.8) * (1 - Math.exp(-i / (sr * 0.012)));
        const damp = lerp(0.58, 0.14, u);
        lp += ((random() * 2 - 1) - lp) * damp;
        out[i] = lp * env * 0.48;
      }
      for (const [dt, amp, pan] of early) {
        const idx = Math.floor(dt * sr);
        if (idx >= len) continue;
        const g = ch === 0 ? amp * (1 - pan * 0.4) : amp * (1 + pan * 0.4);
        out[idx] += g;
        if (idx + 1 < len) out[idx + 1] += g * 0.45;
      }
    }
    return ir;
  };

  // Master buses
  const dryBus = audioContext.createGain();
  const revSend = audioContext.createGain();
  const dlySend = audioContext.createGain();
  dryBus.gain.value = 0.88;
  revSend.gain.value = 0.52;
  dlySend.gain.value = 0.26;

  const convolver = audioContext.createConvolver();
  convolver.buffer = makeReverbIR(2.55);
  const revWet = audioContext.createGain();
  revWet.gain.value = 0.44;
  revSend.connect(convolver);
  convolver.connect(revWet);

  // Dotted-eighth tape-filtered stereo ping-pong delay
  const dlyL = audioContext.createDelay(1.0);
  const dlyR = audioContext.createDelay(1.0);
  dlyL.delayTime.value = clamp(0.75 * BEAT, 0.05, 0.9);
  dlyR.delayTime.value = clamp(1.0 * BEAT, 0.05, 0.9);
  const dlyFilter = audioContext.createBiquadFilter();
  dlyFilter.type = 'lowpass';
  dlyFilter.frequency.value = 2300;
  const dlyFbL = audioContext.createGain();
  const dlyFbR = audioContext.createGain();
  dlyFbL.gain.value = 0.30;
  dlyFbR.gain.value = 0.26;
  const panL = audioContext.createStereoPanner();
  const panR = audioContext.createStereoPanner();
  panL.pan.value = -0.62;
  panR.pan.value = 0.62;
  const dlyWet = audioContext.createGain();
  dlyWet.gain.value = 0.34;
  dlySend.connect(dlyFilter);
  dlyFilter.connect(dlyL);
  dlyL.connect(panL);
  panL.connect(dlyWet);
  dlyL.connect(dlyFbL);
  dlyFbL.connect(dlyR);
  dlyR.connect(panR);
  panR.connect(dlyWet);
  dlyR.connect(dlyFbR);
  dlyFbR.connect(dlyL);
  dlyWet.connect(convolver);

  // Mastering EQ, soft tape saturation, glue compressor & safety limiter
  const subClean = audioContext.createBiquadFilter();
  subClean.type = 'highpass';
  subClean.frequency.value = 33;
  const warmthEQ = audioContext.createBiquadFilter();
  warmthEQ.type = 'lowshelf';
  warmthEQ.frequency.value = 135;
  warmthEQ.gain.value = 2.0;
  const airEQ = audioContext.createBiquadFilter();
  airEQ.type = 'highshelf';
  airEQ.frequency.value = 6200;
  airEQ.gain.value = 2.2;

  const saturator = audioContext.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 1.3) / Math.tanh(1.3);
  }
  saturator.curve = curve;
  saturator.oversample = '2x';

  const glue = audioContext.createDynamicsCompressor();
  glue.threshold.value = -13.5;
  glue.knee.value = 18;
  glue.ratio.value = 3.0;
  glue.attack.value = 0.012;
  glue.release.value = 0.19;

  const limiter = audioContext.createDynamicsCompressor();
  limiter.threshold.value = -1.6;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;

  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.78;
  const freqData = new Uint8Array(analyser.frequencyBinCount);
  const timeData = new Uint8Array(analyser.fftSize);

  const fadeStart = Math.max(t0 + 0.1, endCap - 0.88 * S);
  const masterFade = audioContext.createGain();
  masterFade.gain.setValueAtTime(0.0001, baseNow);
  masterFade.gain.linearRampToValueAtTime(0.94, t0 + 0.025);
  masterFade.gain.setValueAtTime(0.94, fadeStart);
  masterFade.gain.exponentialRampToValueAtTime(0.00025, endCap);

  dryBus.connect(subClean);
  revWet.connect(subClean);
  dlyWet.connect(subClean);
  subClean.connect(warmthEQ);
  warmthEQ.connect(airEQ);
  airEQ.connect(saturator);
  saturator.connect(glue);
  glue.connect(limiter);
  limiter.connect(analyser);
  analyser.connect(masterFade);
  masterFade.connect(audioContext.destination);

  const connectPanned = (node, pan, revAmt, dlyAmt) => {
    const p = audioContext.createStereoPanner();
    p.pan.value = clamp(pan, -0.95, 0.95);
    node.connect(p);
    p.connect(dryBus);
    if (revAmt > 0) {
      const r = audioContext.createGain();
      r.gain.value = revAmt;
      p.connect(r);
      r.connect(revSend);
    }
    if (dlyAmt > 0) {
      const d = audioContext.createGain();
      d.gain.value = dlyAmt;
      p.connect(d);
      d.connect(dlySend);
    }
  };

  // Voice 1: Celesta / Plucked Glass Harp
  const schedulePluck = (ev) => {
    const start = t0 + ev.t;
    const stop = Math.min(endCap, start + ev.dur + 0.05);
    if (stop <= start + 0.04) return;
    const freq = midiToFreq(ev.midi);

    const osc1 = audioContext.createOscillator();
    const osc2 = audioContext.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, start);
    osc2.frequency.setValueAtTime(freq * 2.002, start);

    const mod = audioContext.createOscillator();
    const modG = audioContext.createGain();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 3.0, start);
    modG.gain.setValueAtTime(freq * 0.48 * ev.vel, start);
    modG.gain.exponentialRampToValueAtTime(0.01, Math.min(stop, start + 0.065));
    mod.connect(modG);
    modG.connect(osc1.frequency);

    const filter = audioContext.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(Math.min(11000, freq * 8.5), start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 2.1), Math.max(start + 0.03, start + (stop - start) * 0.72));

    const g1 = audioContext.createGain();
    const g2 = audioContext.createGain();
    g1.gain.value = 0.72;
    g2.gain.value = 0.24;

    const env = audioContext.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.23 * ev.vel, start + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0003, stop);

    const nf = audioContext.createBufferSource();
    nf.buffer = noiseBuf;
    const nFilt = audioContext.createBiquadFilter();
    nFilt.type = 'bandpass';
    nFilt.frequency.value = clamp(freq * 3.2, 900, 6500);
    nFilt.Q.value = 2.5;
    const nEnv = audioContext.createGain();
    nEnv.gain.setValueAtTime(0.0001, start);
    nEnv.gain.linearRampToValueAtTime(0.072 * ev.vel, start + 0.002);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, Math.min(stop, start + 0.024));

    osc1.connect(g1); osc2.connect(g2);
    g1.connect(filter); g2.connect(filter);
    filter.connect(env);
    nf.connect(nFilt); nFilt.connect(nEnv); nEnv.connect(env);
    connectPanned(env, ev.pan, 0.56, 0.34);

    osc1.start(start); osc2.start(start); mod.start(start);
    nf.start(start, random() * 0.6);
    osc1.stop(stop); osc2.stop(stop); mod.stop(Math.min(stop, start + 0.08));
    nf.stop(Math.min(stop, start + 0.035));
  };

  // Voice 2: Warm Bowed String / Chamber Pad
  const schedulePadChord = (ch) => {
    const start = t0 + ch.start;
    const dur = Math.max(0.18, ch.end - ch.start);
    const stop = Math.min(endCap, start + dur + 0.42 * S);
    if (stop <= start + 0.08) return;

    const span = stop - start;
    const atk = Math.min(0.24 * S, span * 0.30);
    const holdEnd = Math.max(start + atk + 0.01, stop - Math.min(0.55 * S, span * 0.35));

    const filter = audioContext.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(ch.cutoff, start);
    filter.frequency.linearRampToValueAtTime(ch.endCutoff, Math.min(stop, start + dur));

    const chordGain = audioContext.createGain();
    chordGain.gain.setValueAtTime(0.0001, start);
    chordGain.gain.linearRampToValueAtTime(ch.padGain, start + atk);
    chordGain.gain.setValueAtTime(ch.padGain * 0.94, holdEnd);
    chordGain.gain.exponentialRampToValueAtTime(0.00025, stop);

    filter.connect(chordGain);
    connectPanned(chordGain, 0, 0.72, 0.0);

    const noteScale = 1 / Math.sqrt(ch.notes.length);
    ch.notes.forEach((midi, idx) => {
      const freq = midiToFreq(midi);
      const voicePan = lerp(-0.58, 0.58, ch.notes.length > 1 ? idx / (ch.notes.length - 1) : 0.5);
      const pNode = audioContext.createStereoPanner();
      pNode.pan.value = voicePan;
      const vGain = audioContext.createGain();
      vGain.gain.value = 0.30 * noteScale;
      pNode.connect(vGain);
      vGain.connect(filter);

      [-5.5, 5.5].forEach((detuneCents, dIdx) => {
        const osc = audioContext.createOscillator();
        osc.type = dIdx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        osc.detune.setValueAtTime(detuneCents + (random() - 0.5) * 2.5, start);
        osc.connect(pNode);
        osc.start(start);
        osc.stop(stop);
      });
    });
  };

  // Voice 3: Tubular Bronze Cathedral Bell
  const scheduleBell = (ev) => {
    const start = t0 + ev.t;
    const stop = Math.min(endCap, start + ev.dur);
    if (stop <= start + 0.12) return;
    const freq = midiToFreq(ev.midi);
    const partials = [
      [1.00, 0.50, 1.00],
      [2.00, 0.32, 0.78],
      [2.40, 0.22, 0.52],
      [3.00, 0.16, 0.42],
      [4.02, 0.09, 0.28],
      [5.40, 0.05, 0.18],
    ];
    const bus = audioContext.createGain();
    bus.gain.value = 0.32 * ev.vel;
    connectPanned(bus, ev.pan, 0.85, 0.18);

    partials.forEach(([ratio, amp, decayFactor]) => {
      const f = freq * ratio;
      if (f > sr * 0.44) return;
      const osc = audioContext.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      const end = Math.min(stop, start + Math.max(0.14, ev.dur * decayFactor));
      const g = audioContext.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(amp, start + 0.006);
      g.gain.exponentialRampToValueAtTime(0.00025, end);
      osc.connect(g);
      g.connect(bus);
      osc.start(start);
      osc.stop(Math.min(endCap, end + 0.015));
    });

    const hit = audioContext.createBufferSource();
    hit.buffer = noiseBuf;
    const bp = audioContext.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = clamp(freq * 4.5, 1600, 7200);
    bp.Q.value = 3.2;
    const hg = audioContext.createGain();
    hg.gain.setValueAtTime(0.0001, start);
    hg.gain.linearRampToValueAtTime(0.22 * ev.vel, start + 0.002);
    hg.gain.exponentialRampToValueAtTime(0.0001, Math.min(stop, start + 0.032));
    hit.connect(bp); bp.connect(hg); hg.connect(bus);
    hit.start(start, random() * 0.5);
    hit.stop(Math.min(stop, start + 0.045));
  };

  // Voice 4: Wooden Marimba / Kalimba Polyrhythm Mallet
  const scheduleMallet = (ev) => {
    const start = t0 + ev.t;
    const stop = Math.min(endCap, start + ev.dur);
    if (stop <= start + 0.04) return;
    const freq = midiToFreq(ev.midi);

    const fund = audioContext.createOscillator();
    const over = audioContext.createOscillator();
    fund.type = 'sine';
    over.type = 'sine';
    fund.frequency.setValueAtTime(freq, start);
    over.frequency.setValueAtTime(freq * 3.98, start);

    const gF = audioContext.createGain();
    gF.gain.setValueAtTime(0.0001, start);
    gF.gain.linearRampToValueAtTime(0.19 * ev.vel, start + 0.004);
    gF.gain.exponentialRampToValueAtTime(0.0003, stop);

    const gO = audioContext.createGain();
    gO.gain.setValueAtTime(0.0001, start);
    gO.gain.linearRampToValueAtTime(0.065 * ev.vel, start + 0.002);
    gO.gain.exponentialRampToValueAtTime(0.0002, Math.min(stop, start + 0.055));

    const out = audioContext.createGain();
    fund.connect(gF); over.connect(gO);
    gF.connect(out); gO.connect(out);
    connectPanned(out, ev.pan, 0.34, 0.42);

    fund.start(start); over.start(start);
    fund.stop(stop); over.stop(Math.min(stop, start + 0.07));
  };

  // Voice 5: Deep Warm Contrabass
  const scheduleBass = (ev) => {
    const start = t0 + ev.t;
    const stop = Math.min(endCap, start + ev.dur + 0.14);
    if (stop <= start + 0.06) return;
    const freq = midiToFreq(ev.midi);

    const sub = audioContext.createOscillator();
    const body = audioContext.createOscillator();
    sub.type = 'sine';
    body.type = 'triangle';
    sub.frequency.setValueAtTime(freq, start);
    body.frequency.setValueAtTime(freq * 2, start);

    const lp = audioContext.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(ev.isDrop ? 410 : 275, start);
    lp.frequency.exponentialRampToValueAtTime(142, Math.max(start + 0.04, start + (stop - start) * 0.65));

    const gSub = audioContext.createGain();
    const gBody = audioContext.createGain();
    gSub.gain.value = 0.29 * ev.vel;
    gBody.gain.value = 0.13 * ev.vel;

    const env = audioContext.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(1.0, start + (ev.isDrop ? 0.015 : 0.032));
    env.gain.exponentialRampToValueAtTime(0.0004, stop);

    sub.connect(gSub); body.connect(gBody);
    gSub.connect(lp); gBody.connect(lp);
    lp.connect(env);
    connectPanned(env, 0, 0.14, 0);

    sub.start(start); body.start(start);
    sub.stop(stop); body.stop(stop);
  };

  // Voice 6: Soaring Solo Horn / Violin Lead
  const scheduleLead = (ev) => {
    const start = t0 + ev.t;
    const stop = Math.min(endCap, start + ev.dur + 0.16);
    if (stop <= start + 0.08) return;
    const freq = midiToFreq(ev.midi);
    const span = stop - start;
    const atk = Math.min(0.085, span * 0.25);
    const holdEnd = Math.max(start + atk + 0.01, stop - Math.min(0.18, span * 0.25));

    const osc1 = audioContext.createOscillator();
    const osc2 = audioContext.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    if (ev.glideFrom !== null) {
      const f0 = midiToFreq(ev.glideFrom);
      const glideEnd = Math.min(stop - 0.01, start + 0.075);
      osc1.frequency.setValueAtTime(f0, start);
      osc1.frequency.exponentialRampToValueAtTime(freq, glideEnd);
      osc2.frequency.setValueAtTime(f0, start);
      osc2.frequency.exponentialRampToValueAtTime(freq, glideEnd);
    } else {
      osc1.frequency.setValueAtTime(freq, start);
      osc2.frequency.setValueAtTime(freq, start);
    }
    osc2.detune.setValueAtTime(4.5, start);

    const vib = audioContext.createOscillator();
    const vibG = audioContext.createGain();
    vib.type = 'sine';
    vib.frequency.value = 5.4;
    vibG.gain.setValueAtTime(0, start);
    vibG.gain.linearRampToValueAtTime(freq * 0.0065, Math.min(holdEnd, start + Math.min(0.28, span * 0.55)));
    vib.connect(vibG);
    vibG.connect(osc1.frequency);
    vibG.connect(osc2.frequency);

    const lp = audioContext.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.6;
    lp.frequency.setValueAtTime(Math.min(3400, freq * 2.2), start);
    lp.frequency.linearRampToValueAtTime(Math.min(4800, freq * 4.4), start + Math.min(0.18, span * 0.4));
    lp.frequency.exponentialRampToValueAtTime(Math.max(850, freq * 2.1), stop);

    const env = audioContext.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.19 * ev.vel, start + atk);
    env.gain.setValueAtTime(0.17 * ev.vel, holdEnd);
    env.gain.exponentialRampToValueAtTime(0.0003, stop);

    const g1 = audioContext.createGain(); g1.gain.value = 0.52;
    const g2 = audioContext.createGain(); g2.gain.value = 0.56;
    osc1.connect(g1); osc2.connect(g2);
    g1.connect(lp); g2.connect(lp);
    lp.connect(env);
    connectPanned(env, 0.04, 0.62, 0.22);

    osc1.start(start); osc2.start(start); vib.start(start);
    osc1.stop(stop); osc2.stop(stop); vib.stop(stop);
  };

  // Voice 7: Horological Escapement Tick, Heartbeat Timpani & Silk Brush
  const scheduleTick = (ev) => {
    const start = t0 + ev.t;
    const stop = Math.min(endCap, start + 0.028);
    if (stop <= start + 0.01) return;
    const src = audioContext.createBufferSource();
    src.buffer = noiseBuf;
    const bp = audioContext.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = ev.accent ? 4900 : 3400;
    bp.Q.value = 7.5;
    const env = audioContext.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.14 * ev.vel, start + 0.0015);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(stop, start + 0.022));
    src.connect(bp); bp.connect(env);
    connectPanned(env, ev.pan, 0.24, 0.14);
    src.start(start, random() * 0.8);
    src.stop(stop);
  };

  const scheduleHeartbeat = (ev) => {
    const start = t0 + ev.t;
    const stop = Math.min(endCap, start + 0.34);
    if (stop <= start + 0.06) return;
    const osc = audioContext.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(112, start);
    osc.frequency.exponentialRampToValueAtTime(45, Math.min(stop, start + 0.16));
    const env = audioContext.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.30 * ev.vel, start + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0003, stop);
    osc.connect(env);
    connectPanned(env, 0, 0.16, 0);
    osc.start(start);
    osc.stop(stop);
  };

  const scheduleBrush = (ev) => {
    const start = t0 + ev.t;
    const stop = Math.min(endCap, start + 0.08);
    if (stop <= start + 0.02) return;
    const src = audioContext.createBufferSource();
    src.buffer = noiseBuf;
    const bp = audioContext.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 6400;
    bp.Q.value = 1.1;
    const env = audioContext.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.092 * ev.vel, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, Math.min(stop, start + 0.068));
    src.connect(bp); bp.connect(env);
    connectPanned(env, ev.pan, 0.25, 0);
    src.start(start, random() * 0.9);
    src.stop(stop);
  };

  chords.forEach(schedulePadChord);
  pluckEvents.forEach(schedulePluck);
  malletEvents.forEach(scheduleMallet);
  leadEvents.forEach(scheduleLead);
  bassEvents.forEach(scheduleBass);
  bellEvents.forEach(scheduleBell);
  tickEvents.forEach(scheduleTick);
  heartbeatEvents.forEach(scheduleHeartbeat);
  brushEvents.forEach(scheduleBrush);

  // ---------------------------------------------------------------------------
  // 3. GENERATIVE VISUAL ENGINE — "THE BRASS & GLASS MERIDIAN"
  // ---------------------------------------------------------------------------
  let grainPattern = null;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const gCanvas = document.createElement('canvas');
    gCanvas.width = 256;
    gCanvas.height = 256;
    const gCtx = gCanvas.getContext('2d');
    if (gCtx) {
      const img = gCtx.createImageData(256, 256);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(108 + (random() - 0.5) * 62);
        img.data[i] = v;
        img.data[i + 1] = v - 2;
        img.data[i + 2] = v - 5;
        img.data[i + 3] = 22;
      }
      gCtx.putImageData(img, 0, 0);
      grainPattern = ctx.createPattern(gCanvas, 'repeat');
    }
  }

  const stars = Array.from({ length: 165 }, () => {
    const isHaloDust = random() < 0.42;
    const r = isHaloDust ? randRange(125, 420) : randRange(240, 740);
    const a = random() * TAU;
    return {
      x: isHaloDust ? CX + Math.cos(a) * r : randRange(0, DESIGN_W),
      y: isHaloDust ? CY + Math.sin(a) * r * 1.1 : randRange(0, DESIGN_H),
      size: randRange(0.7, 2.3),
      phase: random() * TAU,
      speed: randRange(0.8, 2.4),
      drift: randRange(-14, 14),
      warm: random() < 0.55,
      orbit: isHaloDust,
      orbitAngle: a,
      orbitR: r,
      orbitVel: (randRange(-0.14, 0.14) || 0.05),
    };
  });

  const stringCount = 24;
  const harpStrings = Array.from({ length: stringCount }, (_, i) => {
    const a1 = (i / stringCount) * TAU - Math.PI / 2;
    const a2 = a1 + ((i % 2 === 0 ? 7 : 5) / stringCount) * TAU;
    return { a1, a2 };
  });

  const skyFrames = [
    { t: 0.00 * S, top: [11, 20, 34],  mid: [22, 34, 54],  bot: [42, 36, 48],   glow: [228, 184, 118], accent: [176, 208, 232], warmAmt: 0.12 },
    { t: 3.75 * S, top: [15, 25, 42],  mid: [38, 37, 56],  bot: [88, 52, 54],   glow: [240, 178, 108], accent: [222, 194, 152], warmAmt: 0.36 },
    { t: 7.00 * S, top: [20, 36, 54],  mid: [72, 48, 58],  bot: [148, 86, 60],  glow: [255, 204, 128], accent: [245, 212, 160], warmAmt: 0.52 },
    { t: 7.55 * S, top: [20, 46, 64],  mid: [132, 78, 58], bot: [232, 174, 112],glow: [255, 224, 152], accent: [252, 228, 174], warmAmt: 0.88 },
    { t: 10.6 * S, top: [28, 34, 52],  mid: [144, 62, 56], bot: [224, 134, 78], glow: [255, 202, 124], accent: [255, 212, 148], warmAmt: 0.82 },
    { t: 11.3 * S, top: [26, 52, 72],  mid: [164, 104, 64],bot: [248, 208, 142],glow: [255, 238, 186], accent: [255, 236, 188], warmAmt: 1.00 },
    { t: 13.4 * S, top: [18, 32, 48],  mid: [58, 52, 66],  bot: [118, 86, 76],  glow: [246, 206, 142], accent: [226, 206, 178], warmAmt: 0.45 },
    { t: 15.0 * S, top: [11, 19, 32],  mid: [23, 31, 46],  bot: [34, 34, 44],   glow: [220, 180, 122], accent: [192, 182, 166], warmAmt: 0.16 },
  ];

  const samplePalette = (t) => {
    if (t <= skyFrames[0].t) return skyFrames[0];
    if (t >= skyFrames[skyFrames.length - 1].t) return skyFrames[skyFrames.length - 1];
    for (let i = 0; i < skyFrames.length - 1; i++) {
      const a = skyFrames[i], b = skyFrames[i + 1];
      if (t >= a.t && t <= b.t) {
        const u = easeInOutSine((t - a.t) / (b.t - a.t));
        return {
          top: mixRGB(a.top, b.top, u),
          mid: mixRGB(a.mid, b.mid, u),
          bot: mixRGB(a.bot, b.bot, u),
          glow: mixRGB(a.glow, b.glow, u),
          accent: mixRGB(a.accent, b.accent, u),
          warmAmt: lerp(a.warmAmt, b.warmAmt, u),
        };
      }
    }
    return skyFrames[0];
  };

  const project3D = (x, y, z, rx, ry, rz) => {
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const x2 = x * cy + z1 * sy;
    const z2 = -x * sy + z1 * cy;
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const x3 = x2 * cz - y1 * sz;
    const y3 = x2 * sz + y1 * cz;
    const focal = 1120;
    const scale = focal / (focal + z2);
    return { x: CX + x3 * scale, y: CY + y3 * scale, z: z2, s: scale };
  };

  const sampleGimbalPoints = (radius, rx, ry, rz, segs = 120) => {
    const pts = new Array(segs + 1);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU;
      pts[i] = project3D(Math.cos(a) * radius, Math.sin(a) * radius, 0, rx, ry, rz);
    }
    return pts;
  };

  const drawGimbalHalf = (pts, front, baseColor, rimColor, width, alpha, bevelNodes, t) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const segs = pts.length - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      if (((p0.z + p1.z) * 0.5 < 0) !== front) continue;
      const depthFade = front
        ? lerp(0.84, 1.0, clamp(-p0.z / 300, 0, 1))
        : lerp(0.54, 0.28, clamp(p0.z / 300, 0, 1));
      const spec = 0.5 + 0.5 * Math.cos((i / segs) * TAU * 2 - t * 0.7);
      const col = mixRGB(baseColor, rimColor, front ? spec * 0.72 : spec * 0.25);

      ctx.strokeStyle = rgbStr(col, alpha * depthFade);
      ctx.lineWidth = width * ((p0.s + p1.s) * 0.5);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      if (front && spec > 0.72) {
        ctx.strokeStyle = rgbStr([255, 246, 224], alpha * (spec - 0.72) * 1.4);
        ctx.lineWidth = width * 0.34;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }
    if (bevelNodes > 0) {
      for (let k = 0; k < bevelNodes; k++) {
        const p = pts[Math.floor((k / bevelNodes) * segs)];
        if ((p.z < 0) !== front) continue;
        ctx.fillStyle = rgbStr(rimColor, alpha * (front ? 0.92 : 0.40));
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.8, (front ? 3.5 : 2.2) * p.s), 0, TAU);
        ctx.fill();
      }
    }
  };

  const strokeGlow = (drawPath, color, width, alpha) => {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgbStr(color, alpha * 0.14);
    ctx.lineWidth = width * 4.8;
    drawPath();
    ctx.stroke();
    ctx.strokeStyle = rgbStr(color, alpha * 0.34);
    ctx.lineWidth = width * 2.1;
    drawPath();
    ctx.stroke();
    ctx.strokeStyle = rgbStr([255, 248, 232], alpha * 0.92);
    ctx.lineWidth = Math.max(0.9, width * 0.85);
    drawPath();
    ctx.stroke();
    ctx.restore();
  };

  const getChordAt = (t) => {
    for (let i = chords.length - 1; i >= 0; i--) {
      if (t >= chords[i].start) return chords[i];
    }
    return chords[0];
  };

  const sampleLeadY = (t) => {
    if (t < leadEvents[0].t - 0.15) return null;
    for (let i = leadEvents.length - 1; i >= 0; i--) {
      const ev = leadEvents[i];
      if (t >= ev.t) {
        const glide = ev.glideFrom !== null && t - ev.t < 0.08 ? smoothstep(0, 0.08, t - ev.t) : 1;
        const midi = ev.glideFrom !== null ? lerp(ev.glideFrom, ev.midi, glide) : ev.midi;
        const env = t <= ev.t + ev.dur ? 1 : Math.exp(-(t - ev.t - ev.dur) * 3.8);
        return { midi, env };
      }
    }
    return null;
  };

  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

  let smoothBass = 0;
  let smoothMid = 0;
  let smoothHigh = 0;
  let rafId = null;
  let stopped = false;

  const renderFrame = (elapsed) => {
    const t = clamp(elapsed, 0, duration);
    const normT = t / (15 * S);
    const barF = t / BAR;
    const pal = samplePalette(t);

    let liveBass = 0, liveMid = 0, liveHigh = 0;
    try {
      analyser.getByteFrequencyData(freqData);
      analyser.getByteTimeDomainData(timeData);
      for (let i = 1; i <= 10; i++) liveBass += freqData[i];
      for (let i = 11; i <= 48; i++) liveMid += freqData[i];
      for (let i = 49; i <= 120; i++) liveHigh += freqData[i];
      liveBass /= 10 * 255;
      liveMid /= 38 * 255;
      liveHigh /= 72 * 255;
    } catch (_) {
      // Score-driven fallback below ensures expressive visuals everywhere
    }

    let scoreBass = 0;
    for (const ev of heartbeatEvents) {
      const dt = t - ev.t;
      if (dt >= 0 && dt < 0.7) scoreBass += ev.vel * Math.exp(-dt * 6.5);
    }
    for (const ev of bassEvents) {
      const dt = t - ev.t;
      if (dt >= 0 && dt < ev.dur) scoreBass += ev.vel * 0.42 * Math.exp(-dt * 1.4);
    }
    let bellFlash = 0;
    for (const ev of bellEvents) {
      const dt = t - ev.t;
      if (dt >= 0 && dt < 2.2) bellFlash += ev.vel * (ev.isGrand ? 1.15 : 0.65) * Math.exp(-dt * 2.1);
    }
    const sunriseBloom = smoothstep(7.25 * S, 7.65 * S, t);
    const climaxGlow = Math.exp(-Math.pow((t - 11.28 * S) / (0.65 * S), 2));
    const endDim = 1 - smoothstep(13.6 * S, 15.0 * S, t) * 0.58;

    smoothBass = lerp(smoothBass, clamp(Math.max(liveBass * 1.35, scoreBass * 0.78), 0, 1.3), 0.28);
    smoothMid = lerp(smoothMid, clamp(liveMid * 1.3 + sunriseBloom * 0.28, 0, 1.2), 0.22);
    smoothHigh = lerp(smoothHigh, clamp(liveHigh * 1.5 + bellFlash * 0.4, 0, 1.2), 0.25);

    const W = canvas.width || DESIGN_W;
    const H = canvas.height || DESIGN_H;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.scale(W / DESIGN_W, H / DESIGN_H);

    // --- A. Atmospheric Sky Backdrop ---
    const bg = ctx.createLinearGradient(0, 0, 0, DESIGN_H);
    bg.addColorStop(0.0, rgbStr(pal.top));
    bg.addColorStop(0.46, rgbStr(pal.mid));
    bg.addColorStop(1.0, rgbStr(pal.bot));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);

    const haloR = 520 + smoothBass * 55 + climaxGlow * 145;
    const halo = ctx.createRadialGradient(CX, CY + 20, 18, CX, CY + 20, haloR);
    halo.addColorStop(0.0, rgbStr(pal.glow, (0.28 + pal.warmAmt * 0.34 + climaxGlow * 0.28) * endDim));
    halo.addColorStop(0.32, rgbStr(pal.glow, (0.12 + pal.warmAmt * 0.14) * endDim));
    halo.addColorStop(0.72, rgbStr(pal.bot, 0.08 * endDim));
    halo.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);

    // Crepuscular cathedral sunbeams on sunrise lift & climax
    const beamStrength = clamp((sunriseBloom * 0.34 + climaxGlow * 0.64 + bellFlash * 0.20) * endDim, 0, 0.92);
    if (beamStrength > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(CX, CY);
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * TAU + t * 0.055;
        const spread = 0.036 + (i % 3 === 0 ? 0.025 : 0);
        const len = 710 + (i % 2) * 140;
        const rayAlpha = beamStrength * (i % 2 === 0 ? 0.14 : 0.08) * (0.7 + 0.3 * Math.sin(t * 2.1 + i));
        const grad = ctx.createLinearGradient(0, 0, Math.cos(angle) * len, Math.sin(angle) * len);
        grad.addColorStop(0, rgbStr(pal.glow, rayAlpha));
        grad.addColorStop(0.55, rgbStr(pal.glow, rayAlpha * 0.32));
        grad.addColorStop(1, 'rgba(255,220,160,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(angle - spread) * len, Math.sin(angle - spread) * len);
        ctx.lineTo(Math.cos(angle + spread) * len, Math.sin(angle + spread) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // --- B. Architectural Drafting Frame & Meridian Axes ---
    ctx.save();
    ctx.strokeStyle = rgbStr(pal.accent, 0.13);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(CX, 126); ctx.lineTo(CX, 1152);
    ctx.moveTo(58, CY); ctx.lineTo(DESIGN_W - 58, CY);
    ctx.stroke();

    ctx.strokeStyle = rgbStr(pal.accent, 0.08);
    ctx.beginPath(); ctx.arc(CX, CY, 468, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(CX, CY, 508, Math.PI * 1.14, Math.PI * 1.86); ctx.stroke();
    ctx.beginPath(); ctx.arc(CX, CY, 508, Math.PI * 0.14, Math.PI * 0.86); ctx.stroke();

    const pad = 42, br = 22;
    ctx.strokeStyle = rgbStr(pal.accent, 0.24);
    ctx.lineWidth = 1.25;
    [[pad, pad, 1, 1], [DESIGN_W - pad, pad, -1, 1], [pad, DESIGN_H - pad, 1, -1], [DESIGN_W - pad, DESIGN_H - pad, -1, -1]].forEach(([x, y, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(x, y + sy * br); ctx.lineTo(x, y); ctx.lineTo(x + sx * br, y);
      ctx.stroke();
    });
    ctx.restore();

    // --- C. Ambient Celestial Dust & Stars ---
    ctx.save();
    for (const s of stars) {
      let sx = s.x, sy = s.y;
      if (s.orbit) {
        const ang = s.orbitAngle + t * s.orbitVel * (1 + climaxGlow * 0.45);
        const rad = s.orbitR * (1 + smoothBass * 0.025 + climaxGlow * 0.06);
        sx = CX + Math.cos(ang) * rad;
        sy = CY + Math.sin(ang) * rad * 1.04;
      } else {
        sy = ((s.y + s.drift * t) % DESIGN_H + DESIGN_H) % DESIGN_H;
      }
      const tw = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
      ctx.fillStyle = rgbStr(s.warm ? pal.glow : pal.accent, (0.20 + pal.warmAmt * 0.24) * tw * endDim);
      ctx.beginPath();
      ctx.arc(sx, sy, s.size * (0.9 + climaxGlow * 0.28), 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // --- D. Cymatic Bass & Bell Shockwave Ripples ---
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ev of bellEvents) {
      const dt = t - ev.t;
      if (dt < 0 || dt > 2.6 * S) continue;
      const p = dt / (2.6 * S);
      const r = 60 + easeOutCubic(p) * (ev.isGrand ? 470 : 320);
      ctx.strokeStyle = rgbStr(pal.glow, (1 - p) * (1 - p) * ev.vel * (ev.isGrand ? 0.58 : 0.34));
      ctx.lineWidth = lerp(ev.isGrand ? 4.2 : 2.5, 0.6, p);
      ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.stroke();
      if (ev.isGrand && dt > 0.08) {
        const p2 = clamp((dt - 0.08) / (2.4 * S), 0, 1);
        ctx.strokeStyle = rgbStr([255, 240, 200], (1 - p2) * (1 - p2) * ev.vel * 0.30);
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(CX, CY, 58 + easeOutCubic(p2) * 400, 0, TAU); ctx.stroke();
      }
    }
    for (const ev of heartbeatEvents) {
      const dt = t - ev.t;
      if (dt < 0 || dt > 0.95 * S) continue;
      const p = dt / (0.95 * S);
      ctx.strokeStyle = rgbStr(pal.glow, (1 - p) * ev.vel * 0.24);
      ctx.lineWidth = lerp(2.6, 0.6, p);
      ctx.beginPath(); ctx.arc(CX, CY, 86 + easeOutCubic(p) * 300, 0, TAU); ctx.stroke();
    }
    ctx.restore();

    // --- E. Outer Engraved Astronomical Dial & 12-Pointed Compass Rose ---
    const bezelR = 372;
    const brassDark = mixRGB([112, 86, 56], [166, 122, 68], pal.warmAmt);
    const brassMid = mixRGB([194, 158, 102], [238, 198, 124], pal.warmAmt);
    const brassBright = [255, 236, 192];

    const glassGrad = ctx.createRadialGradient(CX, CY, 42, CX, CY, bezelR + 12);
    glassGrad.addColorStop(0.0, rgbStr(pal.glow, 0.14 + climaxGlow * 0.15));
    glassGrad.addColorStop(0.68, 'rgba(14, 22, 34, 0.28)');
    glassGrad.addColorStop(0.96, 'rgba(10, 16, 26, 0.42)');
    glassGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = glassGrad;
    ctx.beginPath(); ctx.arc(CX, CY, bezelR + 12, 0, TAU); ctx.fill();

    // Subtle counter-rotating 12-pointed celestial compass rose
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(-t * 0.045);
    const roseAlpha = (0.09 + sunriseBloom * 0.12 + climaxGlow * 0.24) * endDim;
    ctx.strokeStyle = rgbStr(brassBright, roseAlpha);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const r = i % 2 === 0 ? bezelR - 30 : 122 + climaxGlow * 18;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Concentric engraved brass bezel rings
    ctx.strokeStyle = rgbStr(brassMid, 0.64 * endDim + 0.18);
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(CX, CY, bezelR, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgbStr(brassDark, 0.48);
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(CX, CY, bezelR - 24, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgbStr(brassMid, 0.28);
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.arc(CX, CY, bezelR + 16, 0, TAU); ctx.stroke();

    // 240 engraved degree ticks & 12 Roman numerals
    ctx.save();
    for (let i = 0; i < 240; i++) {
      const a = (i / 240) * TAU - Math.PI / 2;
      const isMajor = i % 20 === 0;
      const isMed = i % 10 === 0;
      const inner = isMajor ? bezelR - 22 : isMed ? bezelR - 14 : bezelR - 7;
      ctx.strokeStyle = rgbStr(isMajor ? brassBright : brassMid, isMajor ? 0.80 : isMed ? 0.46 : 0.22);
      ctx.lineWidth = isMajor ? 2.0 : isMed ? 1.2 : 0.75;
      ctx.beginPath();
      ctx.moveTo(CX + Math.cos(a) * inner, CY + Math.sin(a) * inner);
      ctx.lineTo(CX + Math.cos(a) * (bezelR - 2), CY + Math.sin(a) * (bezelR - 2));
      ctx.stroke();
    }
    ctx.font = '500 17px "Didot", "Bodoni MT", "Palatino Linotype", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rgbStr(brassBright, 0.72 * endDim + 0.12);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU - Math.PI / 2;
      ctx.fillText(numerals[i], CX + Math.cos(a) * (bezelR + 40), CY + Math.sin(a) * (bezelR + 40));
    }
    ctx.restore();

    // Live 8-bar chronometer sweep arc
    const sweepEnd = -Math.PI / 2 + TAU * clamp(normT, 0, 1);
    strokeGlow(() => {
      ctx.beginPath();
      ctx.arc(CX, CY, bezelR + 8, -Math.PI / 2, sweepEnd);
    }, pal.glow, 2.1, 0.62 * endDim + 0.15);

    ctx.fillStyle = rgbStr(brassBright, 0.95);
    ctx.beginPath();
    ctx.arc(CX + Math.cos(sweepEnd) * (bezelR + 8), CY + Math.sin(sweepEnd) * (bezelR + 8), 4.0 + smoothHigh * 1.5, 0, TAU);
    ctx.fill();

    // --- F. 3D Gimbal Rings (Converge into SYZYGY at 11.25s!) ---
    const alignCurve = Math.exp(-Math.pow((t - 11.25 * S) / (1.85 * S), 2));
    const spread = 1 - alignCurve * 0.94;
    const breathSlow = 1 - 0.55 * Math.exp(-Math.pow((t - 7.15 * S) / (0.35 * S), 2));
    const phase = t * (0.48 + sunriseBloom * 0.18) * breathSlow;

    const g1Pts = sampleGimbalPoints(312, (0.42 + Math.sin(phase * 0.72) * 0.38) * spread, (phase * 0.65) * spread, t * 0.14, 128);
    const g2Pts = sampleGimbalPoints(252, (-0.56 + Math.cos(phase * 0.95) * 0.44) * spread, (-phase * 0.88 + 0.4) * spread, -t * 0.22, 116);
    const g3Pts = sampleGimbalPoints(194, (0.85 + Math.sin(phase * 1.25 + 1.1) * 0.40) * spread, (phase * 1.18 + 1.2) * spread, t * 0.30, 104);

    drawGimbalHalf(g1Pts, false, brassDark, brassMid, 5.0, 0.76, 12, t);
    drawGimbalHalf(g2Pts, false, brassDark, brassMid, 3.8, 0.72, 8, t);
    drawGimbalHalf(g3Pts, false, brassDark, brassBright, 2.9, 0.70, 6, t);

    // --- G. Vibrating Harp Strings & Analytic Sparks (tied to every pluck!) ---
    const strR = 282;
    const strAmp = new Float32Array(stringCount);
    const strGlow = new Float32Array(stringCount);
    for (const ev of pluckEvents) {
      const dt = t - ev.t;
      if (dt < 0 || dt > 1.35 * S) continue;
      const idx = ev.stringIdx % stringCount;
      const decay = Math.exp(-dt * 4.4);
      strAmp[idx] += Math.sin(dt * 48 + ev.seed * 6) * decay * ev.vel * 21;
      strGlow[idx] = Math.max(strGlow[idx], decay * ev.vel);
    }

    ctx.save();
    for (let i = 0; i < stringCount; i++) {
      const st = harpStrings[i];
      const x1 = CX + Math.cos(st.a1) * strR;
      const y1 = CY + Math.sin(st.a1) * strR;
      const x2 = CX + Math.cos(st.a2) * strR;
      const y2 = CY + Math.sin(st.a2) * strR;
      const dx = x2 - x1, dy = y2 - y1;
      const d = Math.hypot(dx, dy) || 1;
      const cxp = (x1 + x2) * 0.5 + (-dy / d) * strAmp[i];
      const cyp = (y1 + y2) * 0.5 + (dx / d) * strAmp[i];
      const gVal = clamp(strGlow[i], 0, 1);

      if (gVal > 0.04) {
        strokeGlow(() => {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo(cxp, cyp, x2, y2);
        }, pal.glow, 1.35 + gVal * 1.35, gVal * 0.85);
        ctx.fillStyle = rgbStr(brassBright, 0.35 + gVal * 0.65);
        ctx.beginPath(); ctx.arc(x1, y1, 2.2 + gVal * 2.8, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x2, y2, 2.2 + gVal * 2.8, 0, TAU); ctx.fill();
      } else {
        ctx.strokeStyle = rgbStr(brassMid, 0.095 + climaxGlow * 0.12);
        ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }

    // Crisp luminous sparks flung briefly off newly plucked strings
    ctx.globalCompositeOperation = 'lighter';
    for (const ev of pluckEvents) {
      const dt = t - ev.t;
      if (dt < 0 || dt > 0.42 * S) continue;
      const st = harpStrings[ev.stringIdx % stringCount];
      const p = dt / (0.42 * S);
      const ax = CX + Math.cos(st.a1) * strR;
      const ay = CY + Math.sin(st.a1) * strR;
      for (let k = 0; k < 2; k++) {
        const ang = st.a1 + (k === 0 ? -0.6 : 0.6) + ev.seed * 1.4;
        const dist = easeOutCubic(p) * (24 + k * 14) * ev.vel;
        ctx.fillStyle = rgbStr(brassBright, (1 - p) * ev.vel * 0.72);
        ctx.beginPath();
        ctx.arc(ax + Math.cos(ang) * dist, ay + Math.sin(ang) * dist, lerp(2.2, 0.5, p), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // --- H. Polyrhythmic Orbiting Copper Beads (exact mallet sync!) ---
    const tracks = [
      { rx: 342, ry: 160, tilt: -0.34, speed: 0.92 },
      { rx: 278, ry: 118, tilt:  0.46, speed: -1.16 },
    ];
    tracks.forEach((tr, ti) => {
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(tr.tilt * spread);
      ctx.strokeStyle = rgbStr(pal.accent, 0.13);
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.ellipse(0, 0, tr.rx, tr.ry, 0, 0, TAU); ctx.stroke();
      ctx.restore();

      for (const ev of malletEvents) {
        if (ev.track !== ti) continue;
        const dt = t - ev.t;
        if (dt < -0.18 || dt > 0.85 * S) continue;
        const flash = dt >= 0 ? Math.exp(-dt * 5.2) : smoothstep(-0.18, 0, dt) * 0.25;
        const a = ev.midi * 0.52 + ev.t * tr.speed;
        const lx = Math.cos(a) * tr.rx;
        const ly = Math.sin(a) * tr.ry;
        const ct = Math.cos(tr.tilt * spread), stt = Math.sin(tr.tilt * spread);
        const px = CX + lx * ct - ly * stt;
        const py = CY + lx * stt + ly * ct;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const rad = 4.0 + flash * 9.5 * ev.vel;
        const beadG = ctx.createRadialGradient(px, py, 0, px, py, rad * 2.4);
        beadG.addColorStop(0, rgbStr([255, 245, 222], flash * 0.9));
        beadG.addColorStop(0.45, rgbStr(pal.glow, flash * 0.45));
        beadG.addColorStop(1, 'rgba(255,190,110,0)');
        ctx.fillStyle = beadG;
        ctx.beginPath(); ctx.arc(px, py, rad * 2.4, 0, TAU); ctx.fill();
        ctx.restore();

        ctx.fillStyle = rgbStr(brassBright, clamp(flash * 1.15, 0, 1));
        ctx.beginPath(); ctx.arc(px, py, 2.2 + flash * 3.2, 0, TAU); ctx.fill();
      }
    });

    // --- I. Radiant Blown-Glass Core Orb & Harmonic Lissajous Rose ---
    const coreR = 68 + smoothBass * 16 + climaxGlow * 21 + sunriseBloom * 7;
    const aura = ctx.createRadialGradient(CX, CY, coreR * 0.15, CX, CY, coreR * 2.65);
    aura.addColorStop(0.0, rgbStr([255, 248, 228], (0.86 + climaxGlow * 0.14) * endDim + 0.08));
    aura.addColorStop(0.28, rgbStr(pal.glow, (0.58 + pal.warmAmt * 0.24) * endDim + 0.05));
    aura.addColorStop(0.62, rgbStr(pal.glow, 0.16 * endDim));
    aura.addColorStop(1.0, 'rgba(255,200,120,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(CX, CY, coreR * 2.65, 0, TAU); ctx.fill();
    ctx.restore();

    const orb = ctx.createRadialGradient(CX - coreR * 0.28, CY - coreR * 0.30, coreR * 0.08, CX, CY, coreR);
    orb.addColorStop(0.0, rgbStr([255, 252, 244], 0.96));
    orb.addColorStop(0.45, rgbStr(mixRGB(pal.glow, [255, 228, 174], 0.45), 0.92));
    orb.addColorStop(0.84, rgbStr(mixRGB(pal.mid, pal.glow, 0.48), 0.85));
    orb.addColorStop(1.0, rgbStr(brassDark, 0.72));
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(CX, CY, coreR, 0, TAU); ctx.fill();

    const kRose = barF < 4 ? 3 : barF < 6 ? 5 : 6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgbStr([255, 250, 232], 0.44 + climaxGlow * 0.38);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const a = (i / 140) * TAU;
      const rr = coreR * (0.34 + 0.46 * Math.sin(kRose * a + t * 1.15) * (0.55 + 0.45 * Math.cos(a * 2 - t * 0.6)));
      const rxp = CX + Math.cos(a + t * 0.22) * rr;
      const ryp = CY + Math.sin(a + t * 0.22) * rr;
      if (i === 0) ctx.moveTo(rxp, ryp);
      else ctx.lineTo(rxp, ryp);
    }
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = rgbStr([255, 248, 234], 0.62);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(CX, CY, coreR + 0.5, 0, TAU); ctx.stroke();

    // --- J. Front Hemispheres of 3D Brass Gimbals ---
    drawGimbalHalf(g3Pts, true, brassMid, brassBright, 3.2, 0.88, 6, t);
    drawGimbalHalf(g2Pts, true, brassMid, brassBright, 4.2, 0.90, 8, t);
    drawGimbalHalf(g1Pts, true, brassMid, brassBright, 5.5, 0.94, 12, t);

    // --- K. Soaring Melody Calligraphy Ribbon & Note Pearls (Bars 5–8) ---
    if (t >= leadEvents[0].t - 0.1) {
      const leadPos = (st, midi) => {
        const u = clamp((st - 7.35 * S) / (7.5 * S), 0, 1);
        const px = lerp(CX - 305, CX + 305, u * 0.84 + 0.08 + Math.sin(st * 1.3) * 0.045);
        const py = CY + lerp(148, -226, clamp((midi - 62) / 22, 0, 1));
        return [px, py];
      };
      const trailWindow = 1.65 * S;
      const pts = [];
      for (let i = 0; i <= 56; i++) {
        const st = t - trailWindow * (1 - i / 56);
        const sVal = sampleLeadY(st);
        if (!sVal || sVal.env < 0.04) continue;
        const [px, py] = leadPos(st, sVal.midi);
        pts.push({ x: px, y: py + Math.sin((i / 56) * TAU + t * 2) * 3.5, env: sVal.env });
      }
      if (pts.length > 2) {
        strokeGlow(() => {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        }, [255, 224, 148], 2.1, 0.72 * endDim + 0.1);
        const head = pts[pts.length - 1];
        ctx.fillStyle = rgbStr([255, 252, 238], 0.96 * head.env);
        ctx.beginPath(); ctx.arc(head.x, head.y, 5.2, 0, TAU); ctx.fill();
      }
      for (const ev of leadEvents) {
        const dt = t - ev.t;
        if (dt < 0 || dt > 1.7 * S) continue;
        const [nx, ny] = leadPos(ev.t, ev.midi);
        const a = Math.exp(-dt * 1.6) * ev.vel;
        ctx.fillStyle = rgbStr(brassBright, a * 0.85);
        ctx.beginPath(); ctx.arc(nx, ny, 2.2 + a * 3.4, 0, TAU); ctx.fill();
      }
    }

    // --- L. Sculptural Brass Counterweight Pendulum (clear of Roman numeral VI!) ---
    const pivotY = 1036;
    const pendLen = 84;
    const pendAmp = 0.25 * (1 - smoothstep(13.2 * S, 14.9 * S, t)) * (0.72 + sunriseBloom * 0.32);
    const pendAngle = Math.sin(t * (Math.PI / BEAT) * 0.5) * pendAmp;
    const bobX = CX + Math.sin(pendAngle) * pendLen;
    const bobY = pivotY + Math.cos(pendAngle) * pendLen;

    // Delicate flanking bracket arms under VI numeral
    ctx.strokeStyle = rgbStr(brassMid, 0.42);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(CX - 34, pivotY); ctx.lineTo(CX + 34, pivotY);
    ctx.stroke();

    ctx.strokeStyle = rgbStr(brassMid, 0.82);
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(CX, pivotY); ctx.lineTo(bobX, bobY); ctx.stroke();

    ctx.fillStyle = rgbStr(brassBright, 0.90);
    ctx.beginPath(); ctx.arc(CX, pivotY, 4.2, 0, TAU); ctx.fill();

    const bobG = ctx.createRadialGradient(bobX - 4, bobY - 4, 2, bobX, bobY, 16);
    bobG.addColorStop(0, rgbStr(brassBright, 0.96));
    bobG.addColorStop(0.55, rgbStr(brassMid, 0.92));
    bobG.addColorStop(1, rgbStr(brassDark, 0.88));
    ctx.fillStyle = bobG;
    ctx.beginPath(); ctx.arc(bobX, bobY, 12.5 + smoothBass * 2.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgbStr(brassBright, 0.55);
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(bobX, bobY, 18, 0, TAU); ctx.stroke();

    // --- M. Stereo Oscilloscope Silk Thread ---
    const waveY = 1172;
    const waveW = 680;
    const wx0 = CX - waveW / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgbStr(pal.glow, 0.36 * endDim + 0.12);
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    for (let i = 0; i <= 128; i++) {
      const u = i / 128;
      const taper = Math.sin(u * Math.PI);
      const td = timeData[Math.floor(u * (timeData.length - 1))] || 128;
      const liveSample = (td - 128) / 128;
      const synthRipple =
        (Math.sin(u * 26 - t * 9) * 0.25 + Math.sin(u * 13 + t * 5.2) * 0.2) *
        (smoothBass * 0.85 + smoothMid * 0.45 + 0.08);
      const amp = (Math.abs(liveSample) > 0.008 ? liveSample * 30 : synthRipple * 20) * taper;
      const px = wx0 + u * waveW;
      const py = waveY + amp;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // --- N. Museum-Grade Typography & Horological Readout ---
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = rgbStr(brassBright, 0.88);
    ctx.font = '500 32px "Didot", "Bodoni MT", "Palatino Linotype", Georgia, serif';
    ctx.fillText('M  E  R  I  D  I  A  N', CX, 92);

    ctx.strokeStyle = rgbStr(brassMid, 0.42);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(CX - 236, 92); ctx.lineTo(CX - 154, 92);
    ctx.moveTo(CX + 154, 92); ctx.lineTo(CX + 236, 92);
    ctx.stroke();
    ctx.fillStyle = rgbStr(brassBright, 0.65);
    ctx.beginPath(); ctx.arc(CX - 152, 92, 2.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(CX + 152, 92, 2.2, 0, TAU); ctx.fill();

    // 8-bar measure indicators
    const curBar = clamp(Math.floor(barF), 0, 7);
    for (let i = 0; i < 8; i++) {
      const dx = CX + (i - 3.5) * 32;
      const passed = i < curBar;
      const active = i === curBar;
      ctx.fillStyle = active ? rgbStr(brassBright, 0.96) : passed ? rgbStr(pal.glow, 0.56) : rgbStr(pal.accent, 0.22);
      ctx.beginPath();
      ctx.arc(dx, 1222, active ? 4.2 : 2.6, 0, TAU);
      ctx.fill();
    }

    const ch = getChordAt(t);
    ctx.fillStyle = rgbStr(pal.accent, 0.70);
    ctx.font = '400 18px "Didot", "Bodoni MT", Georgia, serif';
    ctx.fillText(ch.name.toUpperCase(), CX, 1258);
    ctx.fillStyle = rgbStr(brassMid, 0.60);
    ctx.font = '400 14px ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillText(`${t.toFixed(2).padStart(5, '0')} / ${duration.toFixed(2).padStart(5, '0')}  ·  128 BPM`, CX, 1290);
    ctx.restore();

    // --- O. Subtle Vignette, Tactile Paper Grain & Closing Fade ---
    const vig = ctx.createRadialGradient(CX, CY, 340, CX, DESIGN_H * 0.5, 860);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(6, 9, 16, 0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);

    if (grainPattern) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);
      ctx.restore();
    }

    const tailFade = smoothstep(duration - 0.38, duration, t);
    if (tailFade > 0.002) {
      ctx.fillStyle = `rgba(8, 12, 20, ${(tailFade * 0.48).toFixed(4)})`;
      ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);
    }

    ctx.restore();
  };

  renderFrame(0);

  const scheduleNext = typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame
    : (cb) => setTimeout(cb, 16);
  const cancelNext = typeof cancelAnimationFrame === 'function'
    ? cancelAnimationFrame
    : clearTimeout;

  const loop = () => {
    if (stopped) return;
    const elapsed = Math.max(0, audioContext.currentTime - t0);
    renderFrame(elapsed);
    if (elapsed < duration + 0.1) {
      rafId = scheduleNext(loop);
    }
  };

  rafId = scheduleNext(loop);

  return () => {
    stopped = true;
    if (rafId !== null) cancelNext(rafId);
  };
}
