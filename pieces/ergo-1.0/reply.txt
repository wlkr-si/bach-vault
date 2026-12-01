export const title = "The Orchard Inside the Bell";

export function start({ audioContext, canvas, duration, random }) {
  const ac = audioContext;
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const D = duration || 15;
  const TAU = Math.PI * 2;
  const rnd = random;
  const t0 = ac.currentTime + 0.05;

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (a, b, x) => {
    const u = clamp((x - a) / (b - a));
    return u * u * (3 - 2 * u);
  };

  // A fifteen-second, five-part form in just intonation around D.
  const BASE = 146.832;
  const ROOT = 73.416;
  const events = [];
  let serial = 0;

  const master = ac.createGain();
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.linearRampToValueAtTime(0.85, t0 + 0.045);
  master.gain.setValueAtTime(0.85, t0 + 14.2);
  master.gain.linearRampToValueAtTime(0.0001, t0 + 14.96);

  const compressor = ac.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 16;
  compressor.ratio.value = 3.5;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.28;
  master.connect(compressor);
  compressor.connect(ac.destination);

  // A seeded, dark stereo convolution space.
  const impulseLength = Math.floor(ac.sampleRate * 2.5);
  const impulse = ac.createBuffer(2, impulseLength, ac.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let smoothed = 0;
    for (let i = 0; i < impulseLength; i++) {
      smoothed = smoothed * 0.62 + (rnd() * 2 - 1) * 0.38;
      const early = Math.min(1, i / (ac.sampleRate * 0.02));
      data[i] = smoothed * Math.pow(1 - i / impulseLength, 2.8) * early;
    }
  }
  const verb = ac.createConvolver();
  verb.buffer = impulse;
  const wet = ac.createGain();
  wet.gain.value = 0.32;
  verb.connect(wet);
  wet.connect(master);

  const noiseBuffer = ac.createBuffer(2, ac.sampleRate * 2, ac.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = noiseBuffer.getChannelData(channel);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = last * 0.18 + (rnd() * 2 - 1) * 0.82;
      data[i] = last;
    }
  }

  function route(input, pan = 0, send = 0.2) {
    const panner = ac.createStereoPanner
      ? ac.createStereoPanner()
      : ac.createGain();
    if (panner.pan) panner.pan.value = pan;
    input.connect(panner);
    panner.connect(master);
    if (send > 0) {
      const amount = ac.createGain();
      amount.gain.value = send;
      panner.connect(amount);
      amount.connect(verb);
    }
    return panner;
  }

  function emit(t, f, dur, pan, voice, amp) {
    const thread = Math.abs(serial * 7 + Math.floor(f / 41)) % 28;
    serial++;
    events.push({
      t, f, dur, pan, voice, amp, thread,
      strength: clamp(amp * 14, 0.18, 1)
    });
  }

  function drone(t, dur, ratios, amp, cutoff) {
    const begin = t0 + t;
    const end = begin + dur;
    const attack = Math.min(0.9, dur * 0.25);
    const release = Math.min(1.15, dur * 0.35);

    const envelope = ac.createGain();
    envelope.gain.setValueAtTime(0.0001, begin);
    envelope.gain.linearRampToValueAtTime(1, begin + attack);
    envelope.gain.setValueAtTime(1, Math.max(begin + attack, end - release));
    envelope.gain.linearRampToValueAtTime(0.0001, end);

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    filter.Q.value = 0.35;
    filter.connect(envelope);
    route(envelope, 0, 0.18);

    ratios.forEach((ratio, i) => {
      const oscillator = ac.createOscillator();
      const gain = ac.createGain();
      oscillator.type = i === 0 ? "triangle" : "sine";
      oscillator.frequency.value = ROOT * ratio;
      oscillator.detune.value = (rnd() - 0.5) * 3;
      gain.gain.value = amp * (i === 0 ? 0.8 : 1 / (i + 0.8)) / 1.7;
      oscillator.connect(gain);
      gain.connect(filter);
      oscillator.start(begin);
      oscillator.stop(end + 0.05);
    });

    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.frequency.value = 0.07 + rnd() * 0.08;
    lfoGain.gain.value = cutoff * 0.12;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(begin);
    lfo.stop(end + 0.05);
  }

  function pluck(t, f, dur = 0.9, amp = 0.04, pan = 0) {
    const begin = t0 + t;
    const end = begin + dur;
    const envelope = ac.createGain();
    envelope.gain.setValueAtTime(0.0001, begin);
    envelope.gain.linearRampToValueAtTime(amp, begin + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    route(envelope, pan, 0.32);

    const carrier = ac.createOscillator();
    carrier.type = "sine";
    carrier.frequency.value = f;
    carrier.connect(envelope);

    const modulator = ac.createOscillator();
    const modulation = ac.createGain();
    modulator.type = "sine";
    modulator.frequency.value = f * (rnd() < 0.5 ? 2 : 2.01);
    modulation.gain.setValueAtTime(f * 1.3, begin);
    modulation.gain.exponentialRampToValueAtTime(
      Math.max(1, f * 0.025),
      begin + Math.min(0.45, dur * 0.45)
    );
    modulator.connect(modulation);
    modulation.connect(carrier.frequency);

    carrier.start(begin);
    modulator.start(begin);
    carrier.stop(end + 0.08);
    modulator.stop(end + 0.08);
    emit(t, f, dur, pan, "pluck", amp);
  }

  function bell(t, f, dur = 2, amp = 0.035, pan = 0) {
    const begin = t0 + t;
    const input = ac.createGain();
    route(input, pan, 0.48);
    const ratios = [1, 2.01, 2.74, 4.07, 5.43];
    const weights = [1, 0.42, 0.23, 0.12, 0.07];

    ratios.forEach((ratio, i) => {
      const oscillator = ac.createOscillator();
      const gain = ac.createGain();
      const stop = begin + dur + 0.12;
      oscillator.type = "sine";
      oscillator.frequency.value = f * ratio;
      oscillator.detune.value = (rnd() - 0.5) * 1.5;
      gain.gain.setValueAtTime(0.0001, begin);
      gain.gain.linearRampToValueAtTime(
        amp * weights[i],
        begin + 0.006 + i * 0.003
      );
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        begin + dur * (1 - i * 0.08)
      );
      oscillator.connect(gain);
      gain.connect(input);
      oscillator.start(begin);
      oscillator.stop(stop);
    });
    emit(t, f, dur, pan, "bell", amp);
  }

  function drum(t, amp = 0.07, pan = 0) {
    const begin = t0 + t;
    const envelope = ac.createGain();
    envelope.gain.setValueAtTime(0.0001, begin);
    envelope.gain.linearRampToValueAtTime(amp, begin + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, begin + 0.56);
    route(envelope, pan, 0.16);

    const oscillator = ac.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(128, begin);
    oscillator.frequency.exponentialRampToValueAtTime(46, begin + 0.21);
    oscillator.connect(envelope);
    oscillator.start(begin);
    oscillator.stop(begin + 0.6);

    const noise = ac.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    const noiseGain = ac.createGain();
    noiseGain.gain.setValueAtTime(0.055, begin);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, begin + 0.09);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(envelope);
    noise.start(begin, rnd() * 1.5);
    noise.stop(begin + 0.12);
    emit(t, 90, 0.56, pan, "drum", amp);
  }

  function hat(t, amp = 0.014, pan = 0) {
    const begin = t0 + t;
    const source = ac.createBufferSource();
    source.buffer = noiseBuffer;
    source.playbackRate.value = 0.9 + rnd() * 0.2;
    const filter = ac.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 5600;
    const envelope = ac.createGain();
    envelope.gain.setValueAtTime(amp, begin);
    envelope.gain.exponentialRampToValueAtTime(0.0001, begin + 0.075);
    source.connect(filter);
    filter.connect(envelope);
    route(envelope, pan, 0.22);
    source.start(begin, rnd() * 1.5);
    source.stop(begin + 0.1);
    emit(t, 3000 + serial * 13, 0.1, pan, "hat", amp);
  }

  function breath(t, dur, amp, pan) {
    const begin = t0 + t;
    const end = begin + dur;
    const source = ac.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.75;
    filter.frequency.setValueAtTime(420, begin);
    filter.frequency.linearRampToValueAtTime(1250, begin + dur * 0.55);
    filter.frequency.linearRampToValueAtTime(510, end);
    const envelope = ac.createGain();
    envelope.gain.setValueAtTime(0.0001, begin);
    envelope.gain.linearRampToValueAtTime(amp, begin + dur * 0.35);
    envelope.gain.setValueAtTime(amp, begin + dur * 0.62);
    envelope.gain.linearRampToValueAtTime(0.0001, end);
    source.connect(filter);
    filter.connect(envelope);
    route(envelope, pan, 0.38);
    source.start(begin, rnd() * 1.5);
    source.stop(end + 0.05);
  }

  // I. Seed
  drone(0, 3.8, [1, 1.5, 2], 0.078, 480);
  breath(0, 2.8, 0.018, -0.2);
  drum(0.06, 0.052, 0);
  drum(0.34, 0.026, 0.1);
  bell(0.18, BASE * 4, 2.65, 0.037, -0.32);
  pluck(1.28, BASE * 5, 1.15, 0.036, 0.3);
  bell(2.28, BASE * 2, 1.45, 0.024, -0.08);

  // II. Root
  drone(2.9, 4.0, [1, 1.25, 1.5, 1.75], 0.07, 650);
  const rootSequence = [2, 2.5, 3, 3.5, 3, 2.5, 2.25, 2.5];
  rootSequence.forEach((ratio, i) => {
    pluck(
      3 + i * 0.375,
      BASE * ratio,
      i === 3 ? 1.35 : 0.86,
      0.042,
      -0.65 + i * 0.18
    );
  });
  [3, 4.5, 5.625].forEach((t, i) => drum(t, 0.075 - i * 0.009, 0));
  hat(3.75, 0.011, 0.55);
  hat(5.25, 0.01, -0.5);

  // III. Weave: an eight-note canon at half a beat.
  drone(5.8, 4.0, [1, 4 / 3, 1.5, 2], 0.07, 570);
  const weaveA = [3, 10 / 3, 3, 8 / 3, 2.5, 8 / 3, 3, 4];
  const weaveB = [2, 2.25, 2.5, 8 / 3, 2.5, 2.25, 2, 1.5];
  for (let i = 0; i < 8; i++) {
    pluck(6 + i * 0.25, BASE * weaveA[i], 0.72, 0.032, -0.57);
    pluck(6.5 + i * 0.25, BASE * weaveB[i], 0.8, 0.024, 0.57);
  }
  drum(6, 0.075, 0);
  drum(7.5, 0.066, 0);
  for (let i = 0; i < 5; i++) {
    hat(6.375 + i * 0.5, 0.009, i % 2 ? 0.6 : -0.6);
  }
  bell(8.55, BASE * 4, 1.2, 0.022, 0);

  // IV. Bloom: twenty notes against seven, five attacks per beat.
  drone(8.7, 4.1, [1, 1.5, 2, 2.5], 0.076, 900);
  const just = [
    1, 9 / 8, 5 / 4, 11 / 8, 3 / 2, 7 / 4, 2, 9 / 4,
    5 / 2, 11 / 4, 3, 7 / 2, 4, 9 / 2, 5, 11 / 2
  ];
  const climb = [7, 8, 9, 10, 11, 12, 13, 14, 13, 12, 11, 10, 9, 10, 11, 12, 13, 14, 15, 14];
  climb.forEach((degree, i) => {
    pluck(
      9 + i * 0.15,
      BASE * just[degree],
      0.55 + i * 0.01,
      0.027 + i * 0.00055,
      -0.8 + i * (1.6 / 19)
    );
  });
  const lowerSeven = [1.5, 1.75, 2, 2.5, 2, 1.75, 1.5];
  for (let i = 0; i < 7; i++) {
    pluck(
      9.075 + i * (3 / 7),
      BASE * lowerSeven[i],
      0.82,
      0.025,
      i % 2 ? 0.62 : -0.62
    );
  }
  bell(9, BASE * 4, 2.35, 0.034, 0.18);
  [9, 9.75, 10.5, 11.25].forEach((t, i) => {
    drum(t, i === 0 ? 0.095 : 0.07, i % 2 ? 0.15 : -0.1);
  });
  for (let i = 0; i < 11; i++) {
    hat(9.375 + i * 0.25, 0.009, i % 2 ? 0.65 : -0.65);
  }
  breath(11.55, 3.25, 0.022, 0.25);

  // V. Return
  drone(11.8, 3.16, [1, 1.5, 2, 2.5], 0.08, 720);
  bell(12, BASE, 2.75, 0.068, 0);
  bell(12, BASE * 1.5, 2.3, 0.027, -0.35);
  bell(12.02, BASE * 3, 1.9, 0.018, 0.38);
  drum(12, 0.065, 0);
  pluck(12.5, BASE * 4.5, 1.25, 0.031, 0.48);
  pluck(13.12, BASE * 4, 1.15, 0.027, -0.43);
  bell(13.78, BASE * 6, 1.05, 0.021, 0.24);
  pluck(14.3, BASE * 8, 0.58, 0.012, 0);

  events.sort((a, b) => a.t - b.t);

  // Visual score: an inked orrery, a germinating seed, and its root system.
  const cx = 540;
  const cy = 535;
  const R = 320;
  const palette = [
    "211,174,105",
    "91,166,151",
    "190,105,88",
    "127,145,184"
  ];

  const dust = Array.from({ length: 90 }, () => ({
    x: rnd(),
    y: rnd(),
    size: 0.5 + rnd() * 1.4,
    alpha: 0.05 + rnd() * 0.16,
    phase: rnd() * TAU,
    speed: 1 + rnd() * 4
  }));

  const roots = Array.from({ length: 13 }, () => ({
    x: (rnd() - 0.5) * 700,
    len: 180 + rnd() * 240,
    bend: (rnd() - 0.5) * 170,
    phase: rnd() * TAU,
    branches: Array.from({ length: 2 }, () => ({
      at: 0.25 + rnd() * 0.55,
      side: rnd() < 0.5 ? -1 : 1,
      len: 25 + rnd() * 65,
      rise: 25 + rnd() * 65
    }))
  }));

  const excitation = new Float32Array(28);

  function eventLife(e) {
    if (e.voice === "bell") return 2.4;
    if (e.voice === "drum") return 1.1;
    if (e.voice === "hat") return 0.35;
    return 1.25;
  }

  function rootPoint(root, q, t) {
    return [
      cx + root.x * q + root.bend * q * q +
        Math.sin(q * 4 + root.phase) * 16 * q +
        Math.sin(t * 0.45 + root.phase) * 7 * q,
      cy + 185 + root.len * q +
        Math.sin(q * 3 + root.phase) * 22 * q
    ];
  }

  function threadPoint(i, q, t) {
    const direction = i % 2 ? 1 : -1;
    const envelope = Math.sin(Math.PI * q);
    const base = -Math.PI / 2 + i / 28 * TAU + t * 0.012;
    const bend = (0.075 + 0.035 * Math.sin(i * 2.17)) *
      direction * envelope;
    const vibration =
      Math.sin(q * 24 - t * 10 + i * 0.7) *
      Math.min(excitation[i], 1.5) * 0.035 * envelope;
    const angle = base + bend + vibration;
    const radius = 48 + (R - 48) * q;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  }

  function draw() {
    let t = ac.currentTime - t0;
    if (t < 0) t = 0;
    if (t > 15) t = 15;

    const vis = smooth(0, 0.45, t) * (1 - smooth(14.25, 14.95, t));
    const open = (0.08 + 0.92 * smooth(1, 9.7, t)) *
      (1 - 0.94 * smooth(12.1, 14.65, t));
    const corona = smooth(8.4, 9.4, t) * (1 - smooth(11.6, 12.7, t));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    const background = ctx.createRadialGradient(cx, cy, 20, cx, cy, 760);
    background.addColorStop(0, "#10232b");
    background.addColorStop(0.46, "#090e17");
    background.addColorStop(1, "#04060b");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, W, H);

    // Sparse suspended mineral dust.
    for (const mote of dust) {
      const x = (mote.x * W + Math.sin(t * 0.16 + mote.phase) * 18 + W) % W;
      const y = (mote.y * H - t * mote.speed + H) % H;
      const shimmer = 0.55 + 0.45 * Math.sin(t * 0.7 + mote.phase);
      ctx.fillStyle = `rgba(174,193,184,${mote.alpha * shimmer * vis})`;
      ctx.fillRect(x, y, mote.size, mote.size);
    }

    // Manuscript border and corner registration marks.
    ctx.save();
    ctx.globalAlpha = vis * 0.3;
    ctx.strokeStyle = "#a58e62";
    ctx.lineWidth = 0.7;
    ctx.strokeRect(34.5, 34.5, W - 69, H - 69);
    ctx.beginPath();
    const m = 35;
    const c = 24;
    ctx.moveTo(m, m + c); ctx.lineTo(m, m); ctx.lineTo(m + c, m);
    ctx.moveTo(W - m - c, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + c);
    ctx.moveTo(m, H - m - c); ctx.lineTo(m, H - m); ctx.lineTo(m + c, H - m);
    ctx.moveTo(W - m - c, H - m); ctx.lineTo(W - m, H - m); ctx.lineTo(W - m, H - m - c);
    ctx.stroke();
    ctx.restore();

    // Roots are drawn first, behind the celestial instrument.
    const rootEnvelope = smooth(0.4, 1.8, t) * (1 - smooth(13.2, 14.8, t));
    ctx.save();
    ctx.globalAlpha = vis * rootEnvelope;
    ctx.lineCap = "round";
    roots.forEach((root, i) => {
      const growth = smooth(0.8 + i * 0.07, 6.5 + i * 0.11, t);
      if (growth <= 0) return;

      ctx.beginPath();
      for (let j = 0; j <= 32; j++) {
        const q = growth * j / 32;
        const p = rootPoint(root, q, t);
        if (j === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.strokeStyle = `rgba(77,143,123,${0.18 + 0.16 * growth})`;
      ctx.lineWidth = 0.65 + (1 - i / roots.length) * 0.8;
      ctx.stroke();

      for (const branch of root.branches) {
        if (growth <= branch.at) continue;
        const reach = clamp((growth - branch.at) / (1 - branch.at));
        const p = rootPoint(root, branch.at, t);
        const ex = p[0] + branch.side * branch.len * reach;
        const ey = p[1] + branch.rise * reach;
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        ctx.quadraticCurveTo(
          p[0] + branch.side * branch.len * 0.25 * reach,
          p[1] + branch.rise * 0.55 * reach,
          ex,
          ey
        );
        ctx.strokeStyle = "rgba(103,157,132,0.2)";
        ctx.lineWidth = 0.55;
        ctx.stroke();
      }
    });
    ctx.restore();

    // Small upper seal.
    ctx.save();
    ctx.translate(cx, 132);
    ctx.globalAlpha = vis * 0.48;
    ctx.strokeStyle = "#b8a071";
    ctx.lineWidth = 0.75;
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate(i * TAU / 5 + t * 0.018);
      ctx.beginPath();
      ctx.ellipse(0, -19, 5, 17, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // The sounding events excite the same threads that are drawn below.
    excitation.fill(0);
    let audioPulse = 0;
    for (const e of events) {
      const age = t - e.t;
      if (age < 0) continue;
      const life = eventLife(e);
      if (age < life) {
        const value = (1 - age / life) * e.strength;
        excitation[e.thread] += value;
        audioPulse += value * (e.voice === "hat" ? 0.15 : 0.4);
      }
    }
    audioPulse = Math.min(2, audioPulse);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = vis;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Bloom corona.
    if (corona > 0.001) {
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 72; i++) {
        const angle = i / 72 * TAU;
        const ray = 18 + 35 * (0.5 + 0.5 * Math.sin(i * 12.73 + t * 0.8));
        const inner = R + 9;
        const outer = inner + ray * corona;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.strokeStyle = `rgba(218,164,95,${corona * (0.08 + (i % 5 === 0 ? 0.16 : 0))})`;
        ctx.lineWidth = i % 5 === 0 ? 1.1 : 0.55;
        ctx.stroke();
      }
    }

    // Five chapters around the rim.
    ctx.globalCompositeOperation = "source-over";
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.strokeStyle = "rgba(183,163,121,0.13)";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    for (let i = 0; i < 5; i++) {
      const a0 = -Math.PI / 2 + i * TAU / 5 + 0.025;
      const a1 = -Math.PI / 2 + (i + 1) * TAU / 5 - 0.04;
      const progress = clamp((t - i * 3) / 3);
      ctx.beginPath();
      ctx.arc(0, 0, R, a0, a1);
      ctx.strokeStyle = "rgba(168,151,115,0.15)";
      ctx.lineWidth = 1;
      ctx.stroke();
      if (progress > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, R, a0, a0 + (a1 - a0) * progress);
        ctx.strokeStyle = i === 3
          ? "rgba(224,159,99,0.72)"
          : "rgba(213,184,124,0.56)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Twenty beats.
    for (let i = 0; i < 20; i++) {
      const angle = -Math.PI / 2 + i / 20 * TAU;
      const age = t - i * 0.75;
      const glow = age >= 0 ? Math.exp(-age * 3.2) : 0;
      const major = i % 4 === 0;
      const inner = R - (major ? 12 : 7);
      const outer = R + (major ? 10 : 6);
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
      ctx.strokeStyle = `rgba(220,195,143,${0.18 + glow * 0.65})`;
      ctx.lineWidth = major ? 1.25 : 0.7;
      ctx.stroke();

      if (major) {
        ctx.beginPath();
        ctx.arc(
          Math.cos(angle) * (R + 22),
          Math.sin(angle) * (R + 22),
          2 + glow * 2.5,
          0,
          TAU
        );
        ctx.fillStyle = `rgba(225,193,130,${0.24 + glow * 0.65})`;
        ctx.fill();
      }
    }

    // A slightly living inner ring.
    ctx.beginPath();
    for (let j = 0; j <= 160; j++) {
      const angle = j / 160 * TAU;
      const radius = R - 27 +
        Math.sin(angle * 5 - t * 0.7) * 4 +
        Math.sin(angle * 9 + t * 0.4) * 2 * open;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = "rgba(121,165,155,0.2)";
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Twenty-eight vibrating warp threads.
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 28; i++) {
      const energy = Math.min(excitation[i], 1.4);
      ctx.beginPath();
      for (let j = 0; j <= 20; j++) {
        const p = threadPoint(i, j / 20, t);
        if (j === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.strokeStyle = `rgba(${palette[i % 4]},${0.055 + 0.07 * open + energy * 0.18})`;
      ctx.lineWidth = 0.55 + energy * 0.65;
      ctx.stroke();
    }

    // Notes become travelling lights, bell ripples, and inward drum waves.
    for (const e of events) {
      const age = t - e.t;
      if (age < 0) continue;
      const life = eventLife(e);
      if (age >= life) continue;
      const remaining = 1 - age / life;

      if (e.voice === "pluck" || e.voice === "hat") {
        const q = clamp(age / life);
        const p = threadPoint(e.thread, q, t);
        const tail = threadPoint(e.thread, Math.max(0, q - 0.075), t);
        ctx.beginPath();
        ctx.moveTo(tail[0], tail[1]);
        ctx.lineTo(p[0], p[1]);
        ctx.strokeStyle = `rgba(${palette[e.thread % 4]},${remaining * 0.65})`;
        ctx.lineWidth = e.voice === "hat" ? 0.6 : 1.1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p[0], p[1], 1.2 + e.strength * 2.7, 0, TAU);
        ctx.fillStyle = `rgba(244,218,163,${remaining * 0.85})`;
        ctx.fill();
      } else if (e.voice === "bell") {
        const radius = 45 + age * 82;
        ctx.beginPath();
        ctx.ellipse(
          0, 0, radius, radius * (0.96 + Math.sin(age * 2) * 0.025),
          e.pan * 0.3, 0, TAU
        );
        ctx.strokeStyle = `rgba(159,196,176,${remaining * 0.24 * e.strength})`;
        ctx.lineWidth = 0.8 + remaining;
        ctx.stroke();
      } else if (e.voice === "drum") {
        const radius = R - age * 85;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, TAU);
        ctx.strokeStyle = `rgba(218,145,99,${remaining * 0.34})`;
        ctx.lineWidth = 1 + remaining * 2;
        ctx.stroke();
      }
    }

    // Central aura.
    const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, 112);
    aura.addColorStop(0, `rgba(244,215,151,${0.18 + Math.min(audioPulse, 1.5) * 0.08})`);
    aura.addColorStop(0.28, "rgba(91,157,135,0.1)");
    aura.addColorStop(1, "rgba(20,50,55,0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 112, 0, TAU);
    ctx.fill();

    // Five unfolding petals.
    for (let j = 0; j < 5; j++) {
      ctx.save();
      ctx.rotate(j * TAU / 5 + Math.sin(t * 0.3 + j) * 0.025);
      const length = 50 + open * 95;
      const width = 14 + open * 30;
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.bezierCurveTo(-width, -length * 0.25, -width * 0.7, -length * 0.8, 0, -length);
      ctx.bezierCurveTo(width * 0.7, -length * 0.8, width, -length * 0.25, 0, 10);
      ctx.fillStyle = `rgba(44,112,96,${0.035 + open * 0.045})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${j === 3 ? "203,128,96" : "190,171,115"},${0.2 + open * 0.18})`;
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }

    // Three orbital filaments.
    for (let j = 0; j < 3; j++) {
      ctx.save();
      ctx.rotate(t * (j === 1 ? -0.045 : 0.03) + j * Math.PI / 3);
      ctx.beginPath();
      ctx.ellipse(0, 0, 72 + open * 42, 24 + open * 16, 0, 0, TAU);
      ctx.strokeStyle = `rgba(${palette[(j + 1) % 4]},${0.13 + open * 0.1})`;
      ctx.lineWidth = 0.65;
      ctx.stroke();
      ctx.restore();
    }

    // Phyllotactic seed-head.
    for (let i = 0; i < 80; i++) {
      const angle = i * 2.399963229728653 + t * (0.04 + corona * 0.05);
      const radius = 4.4 * Math.sqrt(i + 1) * (0.55 + open * 0.75);
      const pulse = 0.75 + 0.25 * Math.sin(t * 2 - i * 0.4);
      ctx.beginPath();
      ctx.arc(
        Math.cos(angle) * radius,
        Math.sin(angle) * radius,
        (i % 7 === 0 ? 1.65 : 0.8) * pulse,
        0,
        TAU
      );
      ctx.fillStyle = i % 9 === 0
        ? "rgba(242,205,133,0.85)"
        : "rgba(142,190,158,0.58)";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 2.2 + audioPulse * 0.45, 0, TAU);
    ctx.fillStyle = "rgba(255,238,195,0.9)";
    ctx.fill();

    // Continuous playhead.
    const playAngle = -Math.PI / 2 + TAU * clamp(t / 15);
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.arc(0, 0, R + 22, playAngle - 0.24, playAngle);
    ctx.strokeStyle = "rgba(236,198,128,0.5)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(Math.cos(playAngle) * (R - 5), Math.sin(playAngle) * (R - 5));
    ctx.lineTo(Math.cos(playAngle) * (R + 14), Math.sin(playAngle) * (R + 14));
    ctx.strokeStyle = "rgba(246,218,159,0.85)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(
      Math.cos(playAngle) * (R + 22),
      Math.sin(playAngle) * (R + 22),
      3.1,
      0,
      TAU
    );
    ctx.fillStyle = "rgba(255,225,164,0.9)";
    ctx.fill();
    ctx.restore();

    // The complete form, reduced to a final mensural line.
    const timelineY = H - 105;
    const x0 = 90;
    const x1 = W - 90;
    const width = x1 - x0;
    ctx.save();
    ctx.globalAlpha = vis * 0.65;
    ctx.strokeStyle = "rgba(172,153,113,0.24)";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x0, timelineY);
    ctx.lineTo(x1, timelineY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x0, timelineY);
    ctx.lineTo(x0 + width * clamp(t / 15), timelineY);
    ctx.strokeStyle = "rgba(218,184,119,0.68)";
    ctx.stroke();

    for (let i = 0; i < 20; i++) {
      const x = x0 + width * i / 19;
      const major = i % 4 === 0;
      ctx.beginPath();
      ctx.moveTo(x, timelineY - (major ? 7 : 4));
      ctx.lineTo(x, timelineY + (major ? 7 : 4));
      ctx.strokeStyle = major
        ? "rgba(219,186,124,0.55)"
        : "rgba(172,153,113,0.3)";
      ctx.lineWidth = major ? 1 : 0.6;
      ctx.stroke();
    }

    const playX = x0 + width * clamp(t / 15);
    ctx.translate(playX, timelineY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "rgba(238,205,140,0.85)";
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();

    // At the end, the entire instrument collapses into one bright stroke.
    const collapse = smooth(13.55, 14.78, t);
    if (collapse > 0) {
      const alpha = collapse * (1 - smooth(14.8, 14.98, t));
      const half = 2 + 260 * (1 - collapse);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.beginPath();
      ctx.moveTo(cx - half, cy);
      ctx.lineTo(cx + half, cy);
      ctx.strokeStyle = `rgba(226,199,143,${alpha * 0.65})`;
      ctx.lineWidth = 0.8 + alpha;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 1.5 + alpha * 2, 0, TAU);
      ctx.fillStyle = `rgba(255,231,180,${alpha})`;
      ctx.fill();
      ctx.restore();
    }
  }

  let alive = true;
  let rafId = 0;
  const requestFrame = globalThis.requestAnimationFrame
    ? globalThis.requestAnimationFrame.bind(globalThis)
    : callback => setTimeout(callback, 16);
  const cancelFrame = globalThis.cancelAnimationFrame
    ? globalThis.cancelAnimationFrame.bind(globalThis)
    : clearTimeout;

  function frame() {
    if (!alive) return;
    draw();
    if (ac.currentTime - t0 < D + 0.05) rafId = requestFrame(frame);
  }

  draw();
  rafId = requestFrame(frame);

  return () => {
    alive = false;
    cancelFrame(rafId);
  };
}