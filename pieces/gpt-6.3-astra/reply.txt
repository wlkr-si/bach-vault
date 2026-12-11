export const title = "The Moon Learns to Swim";

export function start({ audioContext, canvas, duration = 15, random }) {
  const ac = audioContext;
  const W = 1080, H = 1350, CX = 540, CY = 675;
  const PI = Math.PI, TAU = 2 * PI;
  const { sin, cos, sqrt, exp, abs, min, max, floor, pow, atan2 } = Math;
  const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const beat = 60 / 128;
  const step = beat / 4;
  const when = s => (s + .037 * (1 - cos(PI * s))) * step;
  const notes = [];
  const impacts = [];

  function generator(seed) {
    let x = seed >>> 0;
    return () => {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      return x / 4294967296;
    };
  }

  const seed = floor(random() * 4294967296);
  const noise = generator(seed ^ 0x8712a3b9);
  const rnd = generator(seed ^ 0x534c8241);

  // A pair of plucked strings, a breath-driven reed and a small room.
  function compose() {
    const sr = 32000;
    const N = Math.ceil(duration * sr);
    const buffer = ac.createBuffer(2, N, sr);
    const L = buffer.getChannelData(0);
    const R = buffer.getChannelData(1);
    const SL = new Float32Array(N);
    const SR = new Float32Array(N);
    const table = new Float32Array(65536);
    for (let i = 0; i < table.length; i++) table[i] = sin(TAU * i / 65536);
    const osc = x => table[(x * 65536) & 65535];
    const hz = n => 440 * pow(2, (n - 69) / 12);
    const white = () => noise() * 2 - 1;

    function add(s, seconds, pan, gain, send, sample) {
      const start = Math.round(when(s) * sr);
      const count = min(N - start, Math.ceil(seconds * sr));
      const l = sqrt(.5 - .5 * pan) * gain;
      const r = sqrt(.5 + .5 * pan) * gain;
      for (let i = max(0, -start); i < count; i++) {
        const v = sample(i / sr, i) * min(1, (count - i) / 90);
        const j = i + start;
        L[j] += v * l;
        R[j] += v * r;
        SL[j] += v * l * send;
        SR[j] += v * r * send;
      }
    }

    function string(s, midi, len, gain, pan, bend = 0, bright = 1, show = 0) {
      const f = hz(midi);
      const sustain = len * step;
      const decay = 1.45 + f * .0013;
      const phase = noise();
      let low = 0, last = 0;
      if (show) notes.push({
        b: when(s) / beat, n: midi, v: gain * 4.2, side: show
      });
      add(s, sustain + 1.18, pan, gain, .42, t => {
        const p = f * (t + .00043 * (1 - exp(-t * 95))
          - bend * .00113 * (1 - exp(-t * 43))
          + .000046 * osc(5.1 * t + phase) * min(1, 5 * t));
        const e = exp(-decay * t);
        const a = exp(-6.7 * t);
        const z = white();
        low += .46 * (z - low);
        const attack = (low - last) * exp(-59 * t);
        last = low;
        const body = .72 * osc(p)
          + .19 * osc(p * 1.0031 + .025)
          + .31 * osc(p * 2.0008 + .048) * e
          + .19 * osc(p * 3.003 - .038) * e * (.4 + .6 * bright)
          + bright * a * (.143 * osc(p * 4.009 + .13)
            + .09 * osc(p * 5.018)
            + .056 * osc(p * 7.044 + .2)
            + .046 * osc(p * 8.062));
        return (body * e + .33 * attack + .025 * osc(183 * t) * a)
          * min(1, t * 850) * exp(-max(0, t - sustain) * 8.8);
      });
    }

    function flute(s, midi, len, gain, pan, slide = 0) {
      let phase = 0, air = 0, dark = 0;
      const f = hz(midi);
      const hold = len * step;
      const offset = noise();
      notes.push({ b: when(s) / beat, n: midi, v: gain * 5, side: -1 });
      add(s, hold + .32, pan, gain, .58, t => {
        const z = white();
        air += .38 * (z - air);
        dark += .092 * (air - dark);
        const vibrato = smooth(.055, .27, t);
        const drift = .0058 * osc(5.35 * t + offset) * vibrato
          + .0016 * osc(3.18 * t)
          - (.019 + slide * .045) * exp(-t * 34)
          - .006 * smooth(hold * .8, hold + .08, t);
        phase += f / sr * (1 + drift + .0016 * air);
        const a = (1 - exp(-t * 47)) * exp(-max(0, t - hold) * 15);
        const pressure = .86 + .075 * osc(t * 5.35 + offset)
          + .11 * exp(-t * 8);
        return a * (pressure * (.96 * osc(phase)
          + .29 * osc(phase * 2 + .055) * pressure
          + .105 * osc(phase * 3 + .11)
          + .044 * osc(phase * 4 + .25))
          + (air - dark) * (.18 + .53 * exp(-t * 30))
          * (.74 + .26 * osc(phase)));
      });
    }

    function bell(s, midi, gain, pan) {
      const f = hz(midi);
      add(s, 3.1, pan, gain, .8, t => {
        const p = f * t;
        return min(1, t * 190) * (
          exp(-1.65 * t) * (.73 * osc(p) + .23 * osc(p * 1.002))
          + .29 * osc(p * 2.006) * exp(-3.8 * t)
          + .18 * osc(p * 3.015) * exp(-6 * t)
          + .07 * osc(p * 4.713) * exp(-10 * t)
        );
      });
    }

    function bass(s, n, len, gain = .32) {
      const f = hz(n);
      const hold = step * len;
      add(s, hold + .3, -.025, gain, .075, t => {
        const p = f * (t + .0022 * (1 - exp(-t * 46)));
        return min(1, t * 210) * exp(-t * 1.1 - max(0, t - hold) * 17)
          * (.88 * osc(p) + .3 * osc(2 * p + .015) * exp(-t * 4)
          + .15 * osc(3 * p) * exp(-t * 12)
          + .043 * white() * exp(-t * 100));
      });
    }

    function chord(s, pitches, length, level) {
      pitches.forEach((n, index) => {
        const f = hz(n);
        const phase = noise();
        const sec = length * step;
        const pan = [-.53, .52, -.24, .33, .06][index % 5];
        add(s + index * .105, sec + .7, pan, level, .55, t => {
          const env = (1 - exp(-t * 8.5)) * exp(-max(0, t - sec + .1) * 5.1);
          const p = f * t + .013 * osc(4.6 * t + phase);
          return env * (
            .49 * osc(p * .9976 + phase)
            + .55 * osc(p * 1.0023)
            + .23 * osc(2 * p + .025 * osc(t * .7))
            + .105 * osc(3.002 * p + phase)
            + .063 * osc(4.001 * p)
          ) * (.9 + .1 * osc(.62 * t + phase));
        });
      });
    }

    function kick(s, v = 1) {
      impacts.push({ b: when(s) / beat, v });
      add(s, .54, 0, .53 * v, .055, t => {
        const p = 48 * t + 1.63 * (1 - exp(-t * 50)) + .23 * (1 - exp(-t * 290));
        return min(1, t * 1400) * (
          osc(p) * exp(-t * 9.1)
          + .18 * osc(p * 2.01) * exp(-t * 25)
          + white() * .085 * exp(-t * 180)
        );
      });
    }

    function rim(s, v, pan = .15) {
      let a = 0, b = 0;
      add(s, .32, pan, .245 * v, .3, t => {
        const z = white();
        a += .66 * (z - a);
        b += .19 * (a - b);
        const crack = exp(-t * 23)
          + .55 * exp(-abs(t - .012) * 190)
          + .31 * exp(-abs(t - .023) * 155);
        return min(1, t * 1500) * (
          .67 * (a - b) * crack
          + .54 * osc(197 * t + .12 * (1 - exp(-t * 81))) * exp(-t * 26)
          + .29 * osc(396 * t) * exp(-t * 42)
          + .2 * osc(772 * t) * exp(-t * 65)
        );
      });
    }

    function hat(s, v, open = false) {
      let last = 0, low = 0;
      const pan = .34 * sin(s * 2.37);
      add(s, open ? .36 : .13, pan, .082 * v, .17, t => {
        const z = white();
        const hi = z - last;
        last = z;
        low += .43 * (hi - low);
        return (hi - low + .14 * osc(6130 * t) * osc(3728 * t))
          * min(1, t * 2800) * exp(-t * (open ? 15 : 42));
      });
    }

    function wood(s, pitch, gain, pan) {
      const f = hz(pitch);
      add(s, .23, pan, gain, .35, t => {
        const p = f * t + .05 * (1 - exp(-t * 110));
        return min(1, t * 1000) * (osc(p) * exp(-t * 30)
          + .5 * osc(p * 2.37) * exp(-t * 50)
          + .12 * white() * exp(-t * 120));
      });
    }

    function swell(s, length, gain, pan) {
      let a = 0, b = 0;
      const sec = step * length;
      add(s, sec + .4, pan, gain, .7, t => {
        const z = white();
        const u = clamp(t / sec);
        a += (.09 + .35 * u) * (z - a);
        b += .025 * (a - b);
        return (a - b) * u * u * exp(-max(0, t - sec) * 8);
      });
    }

    [
      [0, [50, 57, 60, 64, 65], 15.4, .044],
      [16, [46, 53, 57, 60, 62], 15.6, .047],
      [32, [43, 53, 58, 62, 65], 15.5, .048],
      [48, [45, 52, 55, 62, 64], 5.5, .04],
      [54, [45, 52, 55, 58, 61], 5.8, .04],
      [64, [50, 57, 60, 64, 65], 15.6, .057],
      [80, [48, 55, 57, 64, 65], 15.4, .052],
      [96, [46, 53, 57, 60, 62], 7.4, .053],
      [104, [45, 52, 55, 58, 61], 7.3, .046],
      [112, [38, 50, 57, 64, 65], 14, .06]
    ].forEach(x => chord(...x));

    [
      [0,38,5.4],[6,45,1.6,.22],[8,38,4.8],[14,36,1.6,.21],
      [16,34,5.5],[22,41,1.5,.24],[24,46,3.5,.27],[29,45,2.5,.22],
      [32,31,6.3],[39,38,2.5,.23],[42,43,3.5,.26],[46,41,1.4,.2],
      [48,33,5.3],[54,40,2.1,.22],[57,33,2.3,.25],
      [64,38,5.4,.36],[70,45,1.7,.25],[72,50,2.7,.27],[75,45,2.1,.23],
      [78,38,1.6,.27],[80,36,5.6,.35],[86,43,1.5,.22],[88,41,3.8,.3],
      [93,40,2.7,.25],[96,34,5.7,.35],[102,41,1.5,.24],[104,33,5.9,.33],
      [110,45,1.4,.23],[112,38,12,.38]
    ].forEach(x => bass(...x));

    const melody = [
      [0,74,3.2,1,.9],[3,69,.8,.7],[4,72,1.7,.85],[6,74,1.8,.93,.5],
      [8,77,2.7,1.03,.8],[11,76,.85,.67],[12,74,2.1,.92],[14,69,1.5,.69],
      [16,74,3,.97,1.2],[19,69,.8,.64],[20,72,1.6,.84],[22,69,1.6,.78],
      [24,65,3.2,.95],[27,65,.8,.51],[28,69,1,.66],[29,72,1,.69],
      [30,74,1,.76],[31,77,.85,.79],
      [64,74,3.1,1.08,1.1],[67,69,.8,.74],[68,72,1.6,.93],[70,74,1.75,.95,.5],
      [72,77,2.65,1.06,.7],[75,79,.85,.8],[76,81,1.7,.96],[78,84,1.7,.74],
      [80,81,3.4,1,.7],[83,79,.85,.7],[84,76,1.7,.82],[86,72,1.8,.87],
      [88,74,1.6,.85],[90,76,.85,.7],[91,77,.85,.78],[92,79,1.7,.85],
      [94,81,1.4,.88],[96,77,3,.99,.6],[99,74,.9,.72],[100,72,1.6,.8],
      [102,69,1.5,.79],[104,76,1.9,.97,1],[106,74,.85,.75],[107,73,1,.84],
      [108,69,2.2,.9],[112,74,10,1.08,1.2]
    ];
    melody.forEach(([s,n,l,v,b]) =>
      string(s,n,l,.215*v,-.22+.065*sin(s),b||0,1,1));

    [
      [32,79,3.6,.17,1],[36,77,1.75,.148],[38,74,1.85,.157],
      [40,72,2.85,.17,.4],[43,70,.9,.13],[44,69,1.8,.16],[46,67,1.7,.138],
      [48,69,2.9,.17,.7],[51,74,2.8,.166,1],[54,73,3.4,.185,.25],
      [58,70,.84,.12],[59,69,1.25,.13],
      [64,65,5.5,.123,.7],[70,69,1.7,.1],[72,72,3.6,.126],
      [76,74,3.8,.132,.6],[80,76,5.7,.132],[86,72,1.9,.109],
      [88,69,3.8,.12],[92,72,3.7,.126],[96,74,5.6,.135,.7],
      [102,72,1.7,.106],[104,70,3.65,.127],[108,69,2.6,.12],
      [112,74,9.6,.151,.85]
    ].forEach(([s,n,l,v,b]) => flute(s,n,l,v,.235,b||0));

    const patterns = [
      [50,57,64,65,69,64,57,60],
      [46,53,60,62,65,60,57,53],
      [43,50,58,62,65,62,58,53],
      [45,52,59,62,61,58,55,52],
      [50,57,64,65,69,64,60,57],
      [48,55,60,64,69,65,64,55],
      [46,53,60,65,45,52,58,61],
      [50,57,62,64,65,69,74,81]
    ];
    patterns.forEach((pattern, bar) => {
      pattern.forEach((n,i) => {
        const s = bar*16 + i*2;
        if (s >= 60 && s < 64) return;
        if (s > 121) return;
        const v = bar === 2 || bar === 3 ? .112 : .083;
        string(s+.13,n,2.3,v*(i%2 ? .83 : 1),.43,.12,.61,
          (bar === 2 || bar === 3) && i%2 === 0 ? 1 : 0);
      });
    });

    [45,52,57,58,61,64,69,73,76,81].forEach((n,i) => {
      string(61.05 + i*.287,n,1.45,.057+i*.007,
        -.7+i*.145,.18,.91,i%2 ? 1 : -1);
    });
    [45,52,55,58,61,64,69,73,76].forEach((n,i) => {
      string(109.05+i*.302,n,1.65,.063+i*.006,
        .64-i*.14,.16,.84,i%2 ? -1 : 1);
    });
    [50,57,62,65,69,74,76,81,86].forEach((n,i) => {
      string(112+i*.32,n,8-i*.4,.088-i*.003,
        -.62+i*.15,.24,.81,i%3===0 ? 1 : 0);
    });

    [
      [0,86,.078,-.46],[8,89,.05,.55],[16,86,.07,.43],
      [24,81,.045,-.58],[32,91,.074,.34],[40,84,.048,-.52],
      [48,81,.055,.4],[54,85,.043,-.4],[64,86,.095,-.46],
      [72,89,.064,.47],[78,96,.04,-.54],[80,93,.064,.36],
      [88,86,.049,-.46],[96,89,.074,.43],[104,88,.045,-.5],
      [112,86,.12,.08],[115,93,.053,-.53],[118,98,.033,.5]
    ].forEach(x => bell(...x));

    [
      [0,1],[6,.62],[10,.72],[16,.94],[22,.68],[26,.73],[30,.38],
      [32,.94],[38,.62],[42,.76],[48,.85],[54,.71],[57,.4],
      [64,1.12],[70,.8],[72,.65],[75,.56],[78,.67],
      [80,1.03],[86,.72],[90,.86],[94,.48],
      [96,1.03],[102,.65],[104,.91],[110,.52],[112,1.15]
    ].forEach(x => kick(...x));

    [4,12,20,28,36,44,52,68,76,84,92,100,108].forEach(s =>
      rim(s,s<32?.73:s<64?.83:1));
    [15,27,31,39,47,55,67,74,79,87,95,103,107].forEach(s =>
      rim(s+.045,.23,-.37));

    for (let s=0;s<112;s++) {
      if (s>=58 && s<64) continue;
      if (s<16 && s%2) continue;
      if (s<64 && s%2 && s%8!==7) continue;
      const v = [ .47,.23,.87,.31,.52,.26,.78,.37 ][s%8];
      hat(s,v*(.88+.2*noise()),s%16===14);
    }

    [2,7,13,18,23,29,34,37,42,47,50,53,56,66,71,77,82,87,93,98,101,106,109]
      .forEach((s,i) => wood(s+.035,[72,67,79,74][i%4],.065+(i%3)*.012,
        i%2?.52:-.55));
    swell(27,5,.13,-.23);
    swell(56,8,.24,.18);
    swell(91,5,.12,.24);
    swell(106,6,.21,-.15);

    // Stereo tape echoes feed an eight-line scattering chamber.
    const delay = Math.round(sr * step * 3);
    const echoL = new Float32Array(delay);
    const echoR = new Float32Array(delay);
    let el = 0, er = 0;
    const sizes = [1061,1213,1327,1453,1579,1747,1879,2029];
    const room = sizes.map(n => new Float32Array(n));
    const cursor = new Int32Array(8);
    const damp = new Float32Array(8);
    let dcL=0, dcR=0;

    for (let i=0;i<N;i++) {
      const j=i%delay;
      el += .31*(echoL[j]-el);
      er += .31*(echoR[j]-er);
      echoL[j]=SR[i]+er*.37;
      echoR[j]=SL[i]+el*.37;
      const inL=SL[i]+el*.26, inR=SR[i]+er*.26;
      let sum=0;
      for (let k=0;k<8;k++) {
        damp[k]+=.52*(room[k][cursor[k]]-damp[k]);
        sum+=damp[k];
      }
      sum*=.25;
      for (let k=0;k<8;k++) {
        const feed=k%2?inL:inR;
        room[k][cursor[k]]=(k%4<2?feed:-feed)*.44+(sum-damp[k])*.835;
        if (++cursor[k]===sizes[k]) cursor[k]=0;
      }
      const wetL=(damp[0]+damp[3]-damp[5]+damp[6])*.22;
      const wetR=(damp[1]-damp[2]+damp[4]+damp[7])*.22;
      const l=L[i]+el*.255+wetL, r=R[i]+er*.255+wetR;
      dcL+=.002*(l-dcL);
      dcR+=.002*(r-dcR);
      const fade=smooth(0,.006,i/sr)*(1-smooth(duration-.55,duration,i/sr));
      L[i]=Math.tanh((l-dcL)*1.62)*.91*fade;
      R[i]=Math.tanh((r-dcR)*1.62)*.91*fade;
    }
    return buffer;
  }

  const music = compose();
  notes.sort((a,b)=>a.b-b.b);

  canvas.width=W;
  canvas.height=H;
  const c=canvas.getContext("2d");
  c.lineJoin="round";
  c.lineCap="round";

  function surface(w,h) {
    const a=canvas.ownerDocument
      ? canvas.ownerDocument.createElement("canvas")
      : new OffscreenCanvas(w,h);
    a.width=w;
    a.height=h;
    return a;
  }

  function circle(g,x,y,r,color) {
    if (r<=0) return;
    g.beginPath();
    g.arc(x,y,r,0,TAU);
    g.fillStyle=color;
    g.fill();
  }

  function oval(g,x,y,rx,ry,angle,color) {
    g.beginPath();
    g.ellipse(x,y,max(.01,rx),max(.01,ry),angle,0,TAU);
    g.fillStyle=color;
    g.fill();
  }

  function trace(g,pts,close=false) {
    if (!pts.length) return;
    g.beginPath();
    g.moveTo(pts[0][0],pts[0][1]);
    for (let i=1;i<pts.length;i++) g.lineTo(pts[i][0],pts[i][1]);
    if (close) g.closePath();
  }

  function stroke(g,color,width=1) {
    g.strokeStyle=color;
    g.lineWidth=width;
    g.stroke();
  }

  function fill(g,color) {
    g.fillStyle=color;
    g.fill();
  }

  function arc(g,x,y,r,a,b,color,width=1,flatten=1) {
    if (r<=0) return;
    g.beginPath();
    g.ellipse(x,y,r,r*flatten,0,a,b);
    stroke(g,color,width);
  }

  function gradient(g,x1,y1,x2,y2,stops) {
    const a=g.createLinearGradient(x1,y1,x2,y2);
    stops.forEach(([p,k])=>a.addColorStop(p,k));
    return a;
  }

  function glow(g,x,y,r,inside,outside) {
    const a=g.createRadialGradient(x,y,0,x,y,r);
    a.addColorStop(0,inside);
    a.addColorStop(1,outside);
    circle(g,x,y,r,a);
  }

  function star(g,x,y,r,angle,color) {
    g.save();
    g.translate(x,y);
    g.rotate(angle);
    g.beginPath();
    g.moveTo(0,-r);
    g.quadraticCurveTo(r*.07,-r*.09,r*.64,0);
    g.quadraticCurveTo(r*.07,r*.09,0,r);
    g.quadraticCurveTo(-r*.07,r*.09,-r*.64,0);
    g.quadraticCurveTo(-r*.07,-r*.09,0,-r);
    fill(g,color);
    g.restore();
  }

  // The ground is printed once. Water, fish and reflected light move independently.
  const ground=surface(W,H);
  {
    const g=ground.getContext("2d");
    const wash=g.createRadialGradient(489,610,50,540,660,880);
    wash.addColorStop(0,"#19525a");
    wash.addColorStop(.42,"#103942");
    wash.addColorStop(.76,"#082633");
    wash.addColorStop(1,"#031420");
    g.fillStyle=wash;
    g.fillRect(0,0,W,H);

    for (let i=0;i<180;i++) {
      const x=rnd()*W,y=rnd()*H,r=30+rnd()*190;
      glow(g,x,y,r,i%3?"rgba(37,101,100,.047)":"rgba(0,8,28,.10)",
        "rgba(0,21,28,0)");
    }

    for (let i=0;i<125;i++) {
      const x=rnd()*W,y=rnd()*H;
      const r=38+rnd()*155;
      const q=rnd()*TAU;
      const n=2+floor(rnd()*6);
      for (let j=0;j<n;j++) {
        arc(g,x,y,r+j*6,q,q+.23+rnd()*.83,
          i%3?"rgba(100,174,161,.079)":"rgba(0,9,24,.16)",
          .6+rnd()*1.3,.89);
      }
    }

    for (let i=0;i<9000;i++) {
      let x=rnd()*W,y=rnd()*H;
      const q=rnd();
      circle(g,x,y,.3+rnd()*(q>.98?1.75:.8),
        q>.98?"rgba(236,197,117,.31)":"rgba(135,200,178,.087)");
    }

    for (let bank=0;bank<2;bank++) {
      g.save();
      if (bank) {
        g.translate(W,H);
        g.rotate(PI);
      }
      for (let j=0;j<26;j++) {
        const x=-90+rnd()*360, y=-160+rnd()*95;
        const u=80+rnd()*470, v=110+rnd()*350;
        const d=4+rnd()*15;
        g.beginPath();
        g.moveTo(x,y);
        g.bezierCurveTo(x+15,100,u-112,v-14,u,v);
        g.bezierCurveTo(u-132,v+7,x+25+d,116,x+d,y);
        g.closePath();
        fill(g,j%3?"rgba(16,67,67,.49)":"rgba(4,23,35,.46)");
        g.beginPath();
        g.moveTo(x+d/2,y);
        g.bezierCurveTo(x+17,112,u-120,v-10,u,v);
        stroke(g,"rgba(113,154,126,.16)",1.2);
      }
      g.restore();
    }
  }

  const grain=surface(270,270);
  {
    const g=grain.getContext("2d");
    const data=g.createImageData(270,270);
    for (let i=0;i<data.data.length;i+=4) {
      const v=rnd()>.48?255:0;
      data.data[i]=v;
      data.data[i+1]=v;
      data.data[i+2]=v;
      data.data[i+3]=floor(rnd()*13);
    }
    g.putImageData(data,0,0);
  }

  const moonSize=800;
  const moon=surface(moonSize,moonSize);
  const moonFrame=surface(moonSize,moonSize);
  {
    const g=moon.getContext("2d");
    circle(g,400,400,398,gradient(g,170,40,560,800,[
      [0,"#fff0bf"],[.26,"#f5da91"],[.6,"#e6b95f"],[1,"#ba7137"]
    ]));
    g.save();
    g.beginPath();
    g.arc(400,400,397,0,TAU);
    g.clip();

    for (let i=0;i<1750;i++) {
      const x=rnd()*800,y=rnd()*800;
      const a=rnd()*TAU;
      const r=1+pow(rnd(),4)*47;
      oval(g,x,y,r,r*(.13+rnd()*.72),a,
        i%2?"rgba(255,247,187,.055)":"rgba(137,64,21,.034)");
    }

    for (let i=0;i<21000;i++) {
      const x=rnd()*800,y=rnd()*800;
      const q=rnd(), f=.2+q*q*1.65;
      oval(g,x,y,f*(.8+rnd()),f*.65,rnd()*3,
        i%3?"rgba(255,246,185,.17)":"rgba(98,47,10,.115)");
    }

    for (let i=0;i<100;i++) {
      const y=420+rnd()*385;
      const x=-30+rnd()*840;
      const w=5+pow(rnd(),2)*160;
      oval(g,x,y,w,.25+rnd()*1.4,.003,
        i%3?"rgba(255,240,178,.29)":"rgba(139,72,29,.13)");
    }

    for (let i=0;i<32;i++) {
      const x=rnd()*800,y=rnd()*800;
      g.beginPath();
      g.moveTo(x,y);
      for(let j=0;j<8;j++) g.lineTo(x+rnd()*20-10,y+j*4);
      stroke(g,"rgba(255,250,201,.13)",.7);
    }
    g.restore();
    arc(g,400,400,397,0,TAU,"#ffe7a0",1.8);
  }

  const motes=Array.from({length:205},()=>({
    x:rnd()*W,y:rnd()*H,r:.4+pow(rnd(),3)*2.7,
    a:rnd()*TAU,w:.12+rnd()*.55,s:4+rnd()*17,h:rnd()
  }));

  const currents=Array.from({length:44},()=>({
    r:160+rnd()*570,a:rnd()*TAU,l:.13+rnd()*.95,
    w:(rnd()-.5)*.11,p:rnd()*TAU
  }));

  const petals=Array.from({length:37},()=>({
    a:rnd()*TAU,d:265+rnd()*460,
    size:3+rnd()*9,speed:.038+rnd()*.063,
    turn:rnd()*TAU,tilt:rnd()*TAU,kind:rnd()
  }));

  function pulse(b,side=0) {
    let v=0;
    for (const n of notes) {
      const age=b-n.b;
      if(age<0) break;
      if(age<1.5 && (!side || n.side===side))
        v+=n.v*exp(-age*5.2);
    }
    return min(1.5,v);
  }

  function thump(b) {
    let v=0;
    for(const a of impacts) {
      const u=b-a.b;
      if (u>=0 && u<2) v+=a.v*exp(-u*5.7);
    }
    return v;
  }

  function moonlight(b,hit,mel) {
    const eclipse=smooth(7.6,15.05,b)-smooth(15.65,19.4,b);
    const red=smooth(15.4,17.5,b)-smooth(23.4,28,b);
    const climax=exp(-abs(b-16)*1.3)+exp(-abs(b-28)*1.05);
    const radius=302+19*sin(b*.39-.4)+hit*9+mel*3
      +red*38+smooth(25,29,b)*19+climax*34;
    const x=CX+12*sin(b*.27);
    const y=CY-12+15*cos(b*.22);
    glow(c,x,y,radius*1.72,
      `rgba(240,173,77,${.18+.09*hit+.14*climax})`,
      "rgba(232,171,77,0)");
    glow(c,x,y,radius*1.18,
      `rgba(255,211,115,${.17+.12*climax})`,"rgba(255,210,119,0)");

    for (let j=0;j<4;j++) {
      const r=radius+12+j*8+sin(b*.62+j)*1.7;
      arc(c,x,y,r,.11+j*.63+b*.033,TAU-.23+j*.63+b*.033,
        `rgba(239,200,116,${[.64,.23,.12,.085][j]})`,j===0?1.3:.8);
    }

    for (let j=0;j<88;j++) {
      const a=j*TAU/88+b*.025;
      const q=pow(.5+.5*sin(7*a+b*1.4),6);
      const r0=radius+8;
      const r1=r0+2+(j%4===0?7:0)+q*(6+mel*9)+climax*(12+q*28);
      c.beginPath();
      c.moveTo(x+r0*cos(a),y+r0*sin(a));
      c.lineTo(x+r1*cos(a),y+r1*sin(a));
      stroke(c,`rgba(255,218,135,${.23+.22*q+.26*climax})`,j%4===0?1.45:.8);
    }

    const g=moonFrame.getContext("2d");
    g.clearRect(0,0,800,800);
    g.drawImage(moon,0,0);
    g.save();
    g.beginPath();
    g.arc(400,400,397.8,0,TAU);
    g.clip();
    if(red>.001) {
      g.fillStyle=`rgba(221,49,19,${red*.68})`;
      g.fillRect(0,0,800,800);
    }
    if(eclipse>.001) {
      const mx=400+810*(1-eclipse);
      const my=400-106*(1-eclipse);
      circle(g,mx,my,383,gradient(g,100,30,650,775,[
        [0,"#112d36"],[.55,"#082432"],[1,"#123c40"]
      ]));
      arc(g,mx,my,383,0,TAU,"rgba(255,230,146,.75)",1.6);
      for(let i=0;i<9;i++) {
        arc(g,mx,my,350-i*13,i*.67-b*.09,i*.67+1.6-b*.09,
          "rgba(76,141,138,.11)",.8);
      }
    }
    g.restore();

    const k=radius/400;
    c.save();
    c.translate(x-radius,y-radius);
    c.scale(k,k);
    c.drawImage(moonFrame,0,0,800,423,0,0,800,423);
    let sy=423;
    while(sy<800) {
      const h=min(800-sy,4+floor(3*(1+sin(sy*.13))));
      const f=(sy-423)/377;
      const dx=f*(sin(sy*.092+b*2.6)*6+sin(sy*.24-b*1.6)*4
        +sin(sy*.047+b*.87)*10)*(1+.35*hit);
      c.drawImage(moonFrame,0,sy,800,h,dx,sy,800,h+.28);
      sy+=h;
    }
    c.restore();

    for(let i=0;i<28;i++) {
      const q=(i+.5)/28;
      const yy=y+radius*(.06+.92*q);
      const ww=radius*sqrt(max(0,1-pow(.06+.92*q,2)));
      const offset=sin(i*3.74+b*.55);
      const half=ww*(.035+.22*pow(.5+.5*sin(i*5.3),2));
      const xx=x+offset*(ww-half);
      oval(c,xx,yy,half,.45+q*.83,0,
        i%3?"rgba(255,238,170,.36)":"rgba(16,54,59,.22)");
    }
    if(climax>.01) {
      glow(c,x,y,radius*1.34,`rgba(255,243,190,${.26*climax})`,
        "rgba(255,235,162,0)");
    }
  }

  // A continuous swimming path, sampled by distance so the spine never stretches.
  const route=[
    [-12,296,209],[-10,27,413],[-8,-270,251],[-6,-332,-70],
    [-4,-181,-352],[-2,109,-396],[0,306,-137],
    [2,275,226],[4,12,417],[6,-284,242],[8,-313,-112],
    [10,-106,-370],[12,191,-305],[14,185,-4],
    [16,-143,190],[18,-285,397],[20,57,459],
    [22,318,133],[24,207,-278],[26,-115,-386],
    [28,-320,-111],[30,-239,212],[32,22,344],[34,282,173],
    [36,283,-161]
  ];

  function routePoint(b) {
    const z=clamp((b+12)/2,1,route.length-2.001);
    const i=floor(z), t=z-i;
    const out=[];
    for(let k=1;k<=2;k++) {
      const a=route[i-1][k],p=route[i][k],q=route[i+1][k],d=route[i+2][k];
      out.push(.5*(2*p+(-a+q)*t+(2*a-5*p+4*q-d)*t*t
        +(-a+3*p-3*q+d)*t*t*t));
    }
    return out;
  }

  const trail=[];
  let distance=0;
  for(let i=0;i<=4400;i++) {
    const b=i*.01-10;
    const [x,y]=routePoint(b);
    if(i) distance+=Math.hypot(x-trail[i-1].x,y-trail[i-1].y);
    trail.push({x,y,d:distance});
  }

  function position(b,side) {
    const z=clamp((b+10)*100,0,trail.length-1.001);
    const i=floor(z), f=z-i;
    const a=trail[i],d=trail[i+1];
    return {
      x:CX+side*mix(a.x,d.x,f),
      y:CY+side*mix(a.y,d.y,f),
      dist:mix(a.d,d.d,f),index:i
    };
  }

  const flecks=[[],[]];
  const patches=[[],[]];
  const scales=[[],[]];
  for(let f=0;f<2;f++) {
    for(let i=0;i<190;i++) {
      flecks[f].push({
        u:.042+rnd()*.59,v:rnd()*1.9-.95,
        r:.3+pow(rnd(),3)*2.45,a:rnd()
      });
    }
    const markings=f===0 ? [
      [.107,.006,.073,.078,"#e64222"],
      [.23,-.051,.076,.078,"#dc3b20"],
      [.288,.046,.066,.074,"#e64a22"],
      [.402,-.028,.088,.075,"#c83920"],
      [.55,.015,.067,.045,"#e44824"],
      [.177,.071,.04,.035,"#263235"],
      [.318,-.075,.048,.036,"#182c31"],
      [.355,.01,.035,.025,"#243137"],
      [.47,.043,.043,.027,"#243235"],
      [.596,-.008,.029,.023,"#253336"]
    ] : [
      [.145,-.073,.074,.049,"#f8c66f"],
      [.217,.056,.078,.063,"#fff0c8"],
      [.35,-.038,.071,.064,"#fce9b9"],
      [.48,.035,.055,.041,"#f4d99c"],
      [.568,-.008,.044,.027,"#ffe8b6"],
      [.117,.082,.027,.027,"#762624"],
      [.275,-.052,.043,.042,"#5b2825"],
      [.392,.048,.045,.038,"#962820"],
      [.499,-.035,.047,.021,"#992f1d"]
    ];
    for(const row of markings) {
      const [u,v,rx,ry,color]=row;
      const a=rnd()*TAU,z=rnd()*TAU;
      const points=[];
      for(let j=0;j<48;j++) {
        const t=j*TAU/48;
        const m=1+.12*sin(3*t+a)+.105*sin(5*t+z)+.044*sin(9*t-a)+rnd()*.057;
        points.push([u+rx*cos(t)*m,v+ry*sin(t)*m]);
      }
      patches[f].push({points,color});
    }
    for(let i=0;i<26;i++) {
      const u=.195+i*.0172;
      const n=max(1,floor(bodyWidth(u)/.0135));
      for(let j=-n;j<=n;j++) {
        const v=(j+(i%2)*.5)*.0135;
        if(abs(v)>bodyWidth(u)*.965) continue;
        scales[f].push({u,v,w:.011+rnd()*.0025,q:rnd()});
      }
    }
  }

  function bodyWidth(u) {
    return .119*sqrt(max(0,1-pow(1-clamp(u/.7),9)))
      *(1-.91*smooth(.19,.702,u))+.008*smooth(.575,.704,u);
  }

  function fishShape(b,side) {
    const f=side===1?0:1;
    const h=position(b,side);
    const len=(f?774:813)*(1+.027*sin(b*.48+f));
    const spine=[];
    let x=h.x,y=h.y,idx=h.index;
    let lastAngle=0;
    const phase=b*TAU*.435+f*2.13;
    const energy=pulse(b,side);
    for(let i=0;i<=120;i++) {
      const u=i/110;
      const d=h.dist-u*len*.905;
      while(idx>1 && trail[idx].d>d) idx--;
      const a=trail[max(0,idx-13)],z=trail[min(trail.length-1,idx+13)];
      let angle=atan2((a.y-z.y)*side,(a.x-z.x)*side);
      angle+=(.022+.47*pow(u,1.38)+energy*.034*u)
        *sin(7.7*u-phase)+.037*sin(14*u-phase*.8);
      if(i) {
        let delta=atan2(sin(angle-lastAngle),cos(angle-lastAngle));
        angle=lastAngle+clamp(delta,-.046,.046);
        const mid=(angle+lastAngle)*.5;
        x+=cos(mid)*len/110;
        y+=sin(mid)*len/110;
      }
      lastAngle=angle;
      spine.push({x,y,nx:-sin(angle),ny:cos(angle),a:angle});
    }
    const p=(u,v=0)=>{
      const q=clamp(u*110,0,119.999);
      const i=floor(q),t=q-i;
      const a=spine[i],z=spine[i+1];
      const ext=min(0,u)*len;
      return [
        mix(a.x,z.x,t)+v*len*mix(a.nx,z.nx,t)+ext*a.ny,
        mix(a.y,z.y,t)+v*len*mix(a.ny,z.ny,t)-ext*a.nx
      ];
    };
    const body=[];
    for(let i=0;i<=86;i++) {
      const u=.7*i/86;
      body.push(p(u,bodyWidth(u)));
    }
    for(let i=86;i>=0;i--) {
      const u=.7*i/86;
      body.push(p(u,-bodyWidth(u)));
    }
    return {b,side,f,len,p,body,spine,energy,phase};
  }

  function bezier(a,b,c,d,t) {
    const s=1-t;
    return [
      s*s*s*a[0]+3*s*s*t*b[0]+3*s*t*t*c[0]+t*t*t*d[0],
      s*s*s*a[1]+3*s*s*t*b[1]+3*s*t*t*c[1]+t*t*t*d[1]
    ];
  }

  function finCurve(p,controls,t) {
    const a=bezier(...controls,t);
    return p(a[0],a[1]);
  }

  function makeFin(F,side,kind) {
    const {p,phase}=F;
    const flap=sin(phase+.7*side);
    let outer,inner,n;
    if(kind===0) {
      const tip=.14+.027*flap;
      outer=[[.62,.013*side],[.727,.055*side],[.833,(tip+.027)*side],
        [1.025,(tip-.018)*side]];
      inner=[[.647,-.003*side],[.735,.006*side],[.82,.006*side],
        [.846,.002*side]];
      n=19;
    } else if(kind===1) {
      outer=[[.194,.075*side],[.226,(.207+.019*flap)*side],
        [.332,(.256+.025*flap)*side],[.465,(.202+.028*flap)*side]];
      inner=[[.238,.083*side],[.274,.112*side],[.329,.128*side],
        [.358,.106*side]];
      n=15;
    } else {
      outer=[[.423,.044*side],[.456,.107*side],[.539,.137*side],
        [.602,(.11+.016*flap)*side]];
      inner=[[.46,.023*side],[.495,.039*side],[.528,.04*side],[.55,.025*side]];
      n=10;
    }
    const at=(t,q)=>{
      const a=bezier(...inner,t);
      const z=bezier(...outer,t);
      const wave=sin(phase*1.31+q*5+t*7);
      const bow=sin(PI*q)*pow(t,3);
      return p(
        mix(a[0],z[0],q)+bow*(kind===0?.041:.018)+.005*t*t*wave,
        mix(a[1],z[1],q)+side*bow*(kind===0?.007:.017)
          +side*.0027*t*t*sin(q*n*PI)
      );
    };
    const outline=[];
    for(let j=0;j<=18;j++) outline.push(at(j/18,1));
    for(let j=n*2;j>=0;j--) outline.push(at(1,j/(n*2)));
    for(let j=18;j>=0;j--) outline.push(at(j/18,0));
    return {outline,at,n,kind,outer,inner};
  }

  function prepareFins(F) {
    F.fins=[];
    for(const s of [-1,1]) {
      F.fins.push(makeFin(F,s,0),makeFin(F,s,2),makeFin(F,s,1));
    }
  }

  function shadow(F) {
    c.save();
    c.translate(13,24);
    c.globalAlpha=.24;
    for(const fin of F.fins) {
      trace(c,fin.outline,true);
      fill(c,"#000f1a");
    }
    trace(c,F.body,true);
    fill(c,"#000b16");
    c.translate(5,10);
    c.globalAlpha=.12;
    trace(c,F.body,true);
    fill(c,"#000b16");
    c.restore();
  }

  function paintFin(F,fin) {
    const {at,n,kind,outline}=fin;
    const a=at(0,.5),z=at(1,.65);
    const ivory=!F.f;
    const grad=gradient(c,...a,...z,ivory?[
      [0,"rgba(213,117,72,.91)"],[.25,"rgba(246,211,161,.91)"],
      [.68,"rgba(255,239,201,.78)"],[1,"rgba(174,220,207,.44)"]
    ]:[
      [0,"rgba(168,42,27,.94)"],[.29,"rgba(235,75,34,.93)"],
      [.67,"rgba(245,145,65,.84)"],[1,"rgba(255,226,150,.52)"]
    ]);
    trace(c,outline,true);
    fill(c,grad);
    stroke(c,ivory?"rgba(255,235,185,.8)":"rgba(255,188,93,.8)",1.6);

    for(let j=0;j<=n;j++) {
      const q=j/n;
      const line=[];
      const extent=.9+.1*pow(.5+.5*sin(j*3.87),.6);
      for(let k=0;k<=13;k++) {
        const t=k/13*extent;
        line.push(at(t,q+.028*sin(t*PI)*sin(j+F.phase)));
      }
      trace(c,line);
      stroke(c,j%3===0?
        (ivory?"rgba(134,93,68,.43)":"rgba(128,40,21,.41)"):
        (ivory?"rgba(255,250,217,.83)":"rgba(255,217,137,.76)"),
        j%3===0?1.15:.92);
    }

    for(let j=0;j<3;j++) {
      const line=[];
      for(let k=0;k<=18;k++) {
        const q=.79+j*.096;
        line.push(at(.08+k/18*(.93+.026*j),q));
      }
      trace(c,line);
      stroke(c,"rgba(255,237,176,.77)",kind===0?1.27:.88);
    }
  }

  function localLine(p,coords,color,width) {
    trace(c,coords.map(a=>p(a[0],a[1])));
    stroke(c,color,width);
  }

  function paintFish(F) {
    const {f,p,b,body,phase,len,spine,energy}=F;
    const ivory=!f;
    for(const fin of F.fins) paintFin(F,fin);

    const a=p(.043),z=p(.645);
    const skin=gradient(c,...a,...z,ivory?[
      [0,"#fff1cd"],[.27,"#ffedcd"],[.62,"#efd4a8"],[1,"#e2bb84"]
    ]:[
      [0,"#fa6b2e"],[.26,"#e84b21"],[.57,"#f46b2b"],[1,"#e7a145"]
    ]);

    trace(c,body,true);
    fill(c,skin);
    stroke(c,ivory?"#f6dea2":"#f8aa60",2.5);

    c.save();
    trace(c,body,true);
    c.clip();

    for(const spot of patches[f]) {
      trace(c,spot.points.map(a=>p(...a)),true);
      fill(c,spot.color);
    }

    for(const side of [-1,1]) {
      for(let j=0;j<7;j++) {
        const k=.63+j*.054;
        const band=[];
        for(let i=0;i<=66;i++) {
          const u=.7*i/66;
          band.push(p(u,bodyWidth(u)*side*k));
        }
        for(let i=66;i>=0;i--) {
          const u=.7*i/66;
          band.push(p(u,bodyWidth(u)*side*(k+.064)));
        }
        trace(c,band,true);
        fill(c,`rgba(77,31,20,${(.012+j*.013)*(side===1?1.4:.83)})`);
      }
    }

    for(let j=0;j<4;j++) {
      const band=[];
      const k=-.28+j*.09;
      for(let i=0;i<=64;i++) {
        const u=.046+.614*i/64;
        band.push(p(u,bodyWidth(u)*k));
      }
      for(let i=64;i>=0;i--) {
        const u=.046+.614*i/64;
        band.push(p(u,bodyWidth(u)*(k+.1)));
      }
      trace(c,band,true);
      fill(c,`rgba(255,245,204,${.032+.016*(3-j)})`);
    }

    for(const s of scales[f]) {
      const {u,v,w,q}=s;
      const edge=abs(v)/(bodyWidth(u)||1);
      const m=1-.42*edge;
      const A=p(u-.005,v-w*.74*m);
      const B=p(u+.013,v-w*.53*m);
      const C=p(u+.013,v+w*.53*m);
      const D=p(u-.005,v+w*.74*m);
      c.beginPath();
      c.moveTo(...A);
      c.bezierCurveTo(...B,...C,...D);
      stroke(c,ivory?"rgba(113,68,39,.23)":"rgba(122,37,19,.31)",1);
      if(q>.22) {
        const E=p(u-.0057,v-w*.67*m);
        const G=p(u+.009,v-w*.53*m);
        const J=p(u+.01,v+w*.34*m);
        c.beginPath();
        c.moveTo(...E);
        c.quadraticCurveTo(...G,...J);
        const shimmer=pow(max(0,cos(u*20-b*3.4+q*3)),8);
        stroke(c,`rgba(255,235,164,${.26+.22*q+shimmer*.45})`,
          q>.86?1.68:.88);
      }
    }

    for(const k of flecks[f]) {
      const pt=p(k.u,k.v*bodyWidth(k.u));
      circle(c,...pt,k.r,k.a>.35?
        "rgba(255,234,165,.54)":"rgba(103,43,26,.24)");
    }

    // A traveling line of gold catches each pluck.
    for(const note of notes) {
      if(note.side!==F.side) continue;
      const age=b-note.b;
      if(age<0 || age>1.45) continue;
      const u=.115+age*.39;
      for(let j=-4;j<=4;j++) {
        const w=u+.012*j;
        if(w>.67) continue;
        const v=bodyWidth(w)*(.19*sin(j*3.4+note.n)-.18);
        const pt=p(w,v);
        const q=(1-abs(j)/5)*(1-age/1.45);
        circle(c,...pt,1.4+q*2.1,`rgba(255,250,205,${q*.83})`);
      }
    }
    c.restore();

    // Folded dorsal sail.
    const crest=[],root=[];
    for(let i=0;i<=43;i++) {
      const t=i/43,u=.255+t*.357;
      const v=-.006+.018*sin(t*7-phase*.55)*sin(t*PI);
      root.push(p(u,v));
      crest.push(p(u+.048*sin(t*PI),v-.035*pow(sin(t*PI),.69)
        *(1+.2*sin(t*9-phase))));
    }
    trace(c,crest.concat(root.slice().reverse()),true);
    fill(c,ivory?"rgba(236,200,145,.68)":"rgba(156,42,22,.53)");
    trace(c,crest);
    stroke(c,"rgba(255,220,147,.91)",2.1);
    for(let j=2;j<41;j+=3) {
      trace(c,[root[j],crest[min(43,j+3)]]);
      stroke(c,"rgba(255,233,168,.62)",1);
    }

    for(const s of [-1,1]) {
      const gill=[];
      for(let j=0;j<=21;j++) {
        const t=j/21;
        gill.push(p(.148+.042*sin(t*PI*.83)+.015*t,
          s*(.027+.083*t)));
      }
      trace(c,gill);
      stroke(c,ivory?"rgba(115,54,36,.56)":"rgba(112,31,19,.67)",2.3);
      localLine(p,[
        [.162,.045*s],[.178,.059*s],[.184,.077*s],[.18,.096*s]
      ],"rgba(255,232,171,.89)",1.45);

      const eye=p(.075,.078*s);
      const angle=spine[8].a;
      oval(c,...eye,14.2,10.2,angle,ivory?"#b16c37":"#a73823");
      oval(c,...eye,11.2,8.7,angle,"#f7ce79");
      oval(c,...eye,8.7,7.5,angle,"#13232b");
      const gleam=p(.071,.076*s-.002);
      circle(c,...gleam,2.85,"#fff7da");
      const dot=p(.081,.08*s);
      circle(c,...dot,1.25,"#d4aa56");

      const nostril=p(.027,.034*s);
      oval(c,...nostril,3.2,1.8,angle+.23*s,"rgba(93,43,28,.79)");
      const eyebrow=[];
      for(let j=0;j<=12;j++) {
        const t=j/12;
        eyebrow.push(p(.046+.068*t,s*(.064+.009*t-.004*sin(t*PI))));
      }
      trace(c,eyebrow);
      stroke(c,"rgba(255,232,175,.84)",2);

      const whisker=[
        p(.011,.025*s),
        p(-.023,.048*s),
        p(.004,(.091+.004*sin(phase))*s),
        p(.057,(.125+.009*sin(phase+s))*s)
      ];
      c.beginPath();
      c.moveTo(...whisker[0]);
      c.bezierCurveTo(...whisker[1],...whisker[2],...whisker[3]);
      stroke(c,ivory?"rgba(255,240,197,.92)":"rgba(255,194,108,.94)",1.65);
    }

    const lip=[];
    for(let j=-8;j<=8;j++) {
      const t=j/8;
      lip.push(p(.002+.011*t*t+.0017*sin(phase)*cos(t*PI),t*.031));
    }
    trace(c,lip);
    stroke(c,ivory?"#b96846":"#a83222",2.4);
    const ridge=[];
    for(let i=0;i<16;i++) {
      const u=.018+.091*i/15;
      ridge.push(p(u,-.015-.006*sin(i/15*PI)));
    }
    trace(c,ridge);
    stroke(c,`rgba(255,244,192,${.39+.15*energy})`,2.15);

    const light=p(.119,-.025);
    glow(c,...light,len*.068,`rgba(255,222,125,${.055+.04*energy})`,
      "rgba(255,221,125,0)");
  }

  function wake(F) {
    const {p,side,b}=F;
    for(let s of [-1,1]) {
      for(let j=0;j<3;j++) {
        const line=[];
        for(let i=0;i<=32;i++) {
          const t=i/32,u=.05+.53*t;
          line.push(p(u,s*(bodyWidth(u)+.012+.013*j+.034*t
            +.005*sin(t*11-b*2.7+j))));
        }
        trace(c,line);
        stroke(c,`rgba(151,218,199,${.17-j*.044})`,1.35-j*.22);
      }
    }
    for(let j=0;j<13;j++) {
      const u=.61+.035*j;
      const pt=p(u,.12*sin(j*2.36+b*1.4)*(.2+.8*j/13));
      const r=.7+1.75*pow(.5+.5*sin(j*5.9+b*1.2),3);
      arc(c,...pt,r,0,TAU,side===1?"rgba(213,233,201,.38)":"rgba(240,189,117,.37)",.85);
    }
  }

  // Each sounding note leaves a circular impression at the fish's mouth.
  const drops=notes.map((n,i)=>{
    const h=position(n.b,n.side);
    const h2=position(n.b+.035,n.side);
    const angle=atan2(h2.y-h.y,h2.x-h.x);
    return {
      ...n,x:h.x+cos(angle)*21,y:h.y+sin(angle)*21,
      a:angle,r:43+(n.n-55)*1.72,k:i
    };
  });

  function ripples(b,top) {
    for(const d of drops) {
      const u=b-d.b;
      if(u<0 || u>2.15) continue;
      const v=clamp(1-u/2.15);
      const r=5+d.r*pow(u,.73);
      const x=d.x+sin(u*1.8+d.k)*u*3;
      const y=d.y-u*5;
      if(!top) {
        for(let j=0;j<3;j++) {
          const rr=r-j*10;
          if(rr<=1) continue;
          const a=d.a+u*.32+j*.75;
          const opacity=(.36-.09*j)*v*v*min(1,d.v+.1);
          arc(c,x,y,rr,a,a+5.7,
            d.side===1?`rgba(255,225,146,${opacity})`:
              `rgba(194,232,209,${opacity})`,1.2+.4*v,.92);
        }
      } else if(u<.83) {
        const q=1-u/.83;
        const n=d.v>.64?7:4;
        for(let j=0;j<n;j++) {
          const a=d.a+(j-(n-1)/2)*.68+.21*sin(d.k+j);
          const dist=7+u*(51+22*sin(j*4.14));
          const xx=x+cos(a)*dist,yy=y+sin(a)*dist-19*sin(u*3.3);
          const size=(1.2+2.1*pow(.5+.5*sin(j*27.2+d.k),2))*q;
          circle(c,xx,yy,size,`rgba(252,229,161,${q*.95})`);
        }
        star(c,x,y,(5+9*d.v)*q,d.a+u*.4,`rgba(255,246,193,${q})`);
      }
    }
  }

  function leafTexture(size,variant) {
    const r=size;
    const a=surface(r*2+12,r*2+12);
    const g=a.getContext("2d");
    g.translate(r+6,r+6);
    const edge=(t,k=1)=>{
      const d=r*k*(.95+.021*sin(t*7+variant)+.013*cos(t*17+variant)
        +.012*sin(t*29)+.008*cos(t*42+1.4));
      return [d*cos(t),d*sin(t)*.87];
    };
    const outline=[[r*.04,0]];
    for(let j=0;j<=160;j++) outline.push(edge(.16+j/160*(TAU-.35)));
    outline.push([r*.04,0]);
    trace(g,outline,true);
    fill(g,gradient(g,-r,-r*.85,r,r,variant%2?[
      [0,"#39756a"],[.47,"#1d5a54"],[1,"#0b363e"]
    ]:[[0,"#30685e"],[.52,"#174e4e"],[1,"#092d36"]]));
    stroke(g,"rgba(165,186,125,.69)",1.9);
    g.save();
    g.clip();
    for(let j=0;j<30;j++) {
      const t=.18+j*TAU/30+.016*sin(j*3.7);
      const z=edge(t);
      const m=edge(t+.042,.57);
      g.beginPath();
      g.moveTo(r*.04,0);
      g.quadraticCurveTo(...m,...z);
      stroke(g,j%3?"rgba(138,172,117,.27)":"rgba(181,190,119,.51)",
        j%3?.85:1.6);
      if(j%3===0) {
        for(let k=1;k<5;k++) {
          const h=.17+k*.145;
          const start=edge(t+.025,h);
          for(const s of [-1,1]) {
            const end=edge(t+s*.119,h+.165);
            g.beginPath();
            g.moveTo(...start);
            g.quadraticCurveTo(...edge(t+s*.038,h+.115),...end);
            stroke(g,"rgba(147,182,128,.23)",.8);
          }
        }
      }
    }
    for(let i=0;i<360;i++) {
      const x=(rnd()*2-1)*r,y=(rnd()*2-1)*r;
      circle(g,x,y,rnd()*1.45,"rgba(194,197,139,.115)");
    }
    for(let j=0;j<3;j++) {
      const z=edge(1.04+variant+j*2.28,.32+.14*j);
      const rr=r*(.025+.014*j);
      circle(g,...z,rr,"rgba(7,42,43,.64)");
      circle(g,z[0]-rr*.09,z[1]-rr*.17,rr*.83,"rgba(118,174,153,.67)");
      circle(g,z[0]-rr*.32,z[1]-rr*.5,rr*.27,"rgba(251,243,188,.86)");
    }
    g.restore();
    circle(g,r*.04,0,r*.03,"#8b9b60");
    return a;
  }

  const leaves=[
    [29,66,169,.8],[233,20,147,1.64],[31,252,123,-.82],
    [183,200,107,2.3],[360,-17,102,2.05],[1054,1280,196,3.88],
    [866,1343,151,-1.46],[1064,1066,118,2.59],[921,1196,110,-2.5],
    [732,1380,119,-.9],[1073,137,112,2.4],[986,22,88,.99],
    [19,1190,107,-.59],[105,1348,115,-1.61]
  ].map(([x,y,r,a],i)=>({x,y,r,a,img:leafTexture(r,i),i}));

  function drawLeaves(b) {
    for(const l of leaves) {
      c.save();
      const x=l.x+sin(l.i+b*.3)*3;
      const y=l.y+cos(l.i*1.7+b*.4)*3;
      c.translate(x,y);
      c.rotate(l.a+.019*sin(l.i+b*.51));
      oval(c,5,11,l.r*.97,l.r*.86,0,"rgba(0,13,20,.34)");
      c.drawImage(l.img,-l.r-6,-l.r-6);
      c.restore();
    }
  }

  function lotus(x,y,r,angle,b,side) {
    const p=pulse(b,side);
    const open=.84+.048*sin(b*.77+angle)+.064*p
      +.12*smooth(15,17,b)+.04*smooth(27,28.4,b);
    c.save();
    c.translate(x+3*sin(b*.4+angle),y+2*cos(b*.43));
    c.rotate(angle+.027*sin(b*.38));
    c.scale(r/110,r/110);
    oval(c,5,12,95,76,.1,"rgba(0,12,18,.31)");
    for(let layer=0;layer<3;layer++) {
      const count=[12,10,7][layer];
      const length=[108,84,57][layer]*open;
      for(let j=0;j<count;j++) {
        const a=TAU*j/count+layer*.39+.047*sin(j*6.22+layer);
        const h=length*(.94+.09*sin(5*j+layer));
        const w=h*(.26+.035*layer);
        c.save();
        c.rotate(a);
        c.scale(1,.89+.11*cos(a));
        const grad=gradient(c,0,6,0,-h,layer===0?[
          [0,"#b66b59"],[.46,"#e5a08a"],[.85,"#f2c8ae"],[1,"#fff0ce"]
        ]:layer===1?[
          [0,"#d78c69"],[.4,"#f4c4a0"],[.83,"#ffe4c6"],[1,"#fff3d5"]
        ]:[[0,"#eba765"],[.49,"#ffdb9d"],[1,"#fff2ca"]]);
        c.beginPath();
        c.moveTo(0,4);
        c.bezierCurveTo(-w*1.2,-h*.26,-w,-h*.65,0,-h);
        c.bezierCurveTo(w*.23,-h*.83,w*1.57,-h*.44,0,4);
        c.closePath();
        fill(c,grad);
        stroke(c,"rgba(121,64,52,.45)",1.2);
        c.beginPath();
        c.moveTo(0,0);
        c.quadraticCurveTo(w*.16,-h*.58,0,-h*.94);
        stroke(c,"rgba(161,85,55,.36)",.94);
        for(let q of [-1,1]) {
          c.beginPath();
          c.moveTo(0,-h*.12);
          c.quadraticCurveTo(w*.61*q,-h*.48,w*.18*q,-h*.8);
          stroke(c,"rgba(255,243,206,.58)",.86);
        }
        c.restore();
      }
    }
    for(let j=0;j<25;j++) {
      const a=j*TAU/25+b*.033;
      const d=18+6*sin(j*2.71);
      c.beginPath();
      c.moveTo(8*cos(a),8*sin(a));
      c.lineTo(d*cos(a),d*sin(a));
      stroke(c,"#b2692c",1.25);
      circle(c,d*cos(a),d*sin(a),2.4,"#ffe091");
    }
    circle(c,0,0,13,"#c88636");
    circle(c,-1,-2,10,"#efb94e");
    for(let j=0;j<7;j++) {
      circle(c,6*cos(j*TAU/7),6*sin(j*TAU/7),1.8,"#9f6126");
    }
    glow(c,0,0,62,`rgba(255,224,142,${.1+.17*p})`,"rgba(255,224,142,0)");
    c.restore();
  }

  function floatingPetals(b,front) {
    for(const p of petals) {
      if((p.kind>.65)!==front) continue;
      const a=p.a+b*p.speed;
      const d=p.d+15*sin(p.turn+b*.67);
      const x=CX+cos(a)*d,y=CY+sin(a)*d*1.12;
      if(x< -30||x>1110||y< -30||y>1380) continue;
      c.save();
      c.translate(x,y);
      c.rotate(p.turn+b*.41+sin(b*.37+p.a));
      c.scale(p.size,p.size*(.33+.24*abs(sin(p.tilt+b*.54))));
      c.beginPath();
      c.moveTo(-1.2,0);
      c.quadraticCurveTo(.05,-1.15,1.2,.05);
      c.quadraticCurveTo(.12,.92,-1.2,0);
      c.closePath();
      fill(c,p.kind<.24?"rgba(230,152,89,.76)":
        p.kind<.65?"rgba(237,185,131,.64)":"rgba(255,214,174,.86)");
      c.restore();
    }
  }

  const bursts=[];
  for(const at of [0,8,16,24,28]) {
    const count=at===16||at===28?94:34;
    for(let i=0;i<count;i++) {
      bursts.push({
        at,a:rnd()*TAU,r:210+rnd()*115,s:40+rnd()*215,
        life:1.2+rnd()*2.6,size:.7+pow(rnd(),2)*4.4,
        turn:rnd()*TAU,bright:rnd(),delay:rnd()*.26
      });
    }
  }

  function fireworks(b) {
    for(const q of bursts) {
      const t=b-q.at-q.delay;
      if(t<0||t>q.life) continue;
      const f=t/q.life;
      const r=q.r+q.s*(1-pow(1-f,3));
      const a=q.a+.09*sin(q.turn+f*3)*f;
      const x=CX+r*cos(a),y=CY+r*sin(a)+f*f*53;
      const alpha=(1-f)*min(1,t*12);
      if(q.bright>.76) {
        star(c,x,y,q.size*(1.2+1.6*(1-f)),q.turn+t*.6,
          `rgba(255,236,164,${alpha})`);
      } else {
        oval(c,x,y,q.size*.6,q.size*(1.1+f),q.turn+t*2,
          `rgba(246,200,104,${alpha*.9})`);
      }
    }
    for(const at of [16,28]) {
      const t=b-at;
      if(t<0||t>3.4) continue;
      for(let j=0;j<3;j++) {
        const r=221+355*(1-exp(-t*1.24))-j*13;
        arc(c,CX,CY,r,.15+j*.55,TAU-.22+j*.55,
          `rgba(255,223,142,${(.38-j*.08)*exp(-t*1.2)})`,
          1.7-j*.28,.99);
      }
    }
  }

  function render(b) {
    const hit=thump(b),mel=pulse(b);
    c.setTransform(1,0,0,1,0,0);
    c.globalAlpha=1;
    c.globalCompositeOperation="source-over";
    c.drawImage(ground,0,0);

    for(const q of currents) {
      const r=q.r+8*sin(q.p+b*.5);
      const a=q.a+q.w*b;
      arc(c,CX,CY,r,a,a+q.l,"rgba(99,170,157,.125)",1.1,1.055);
      arc(c,CX,CY,r+5,a+.05,a+q.l*.81,"rgba(101,174,160,.067)",.9,1.055);
    }

    moonlight(b,hit,mel);
    floatingPetals(b,false);

    for(const p of motes) {
      const x=p.x+p.s*sin(p.a+b*.18);
      const y=p.y+p.s*cos(p.a+b*.21);
      const v=.5+.5*sin(p.a+b*p.w);
      if(p.h>.947 && v>.67)
        star(c,x,y,p.r*(1+v*2),p.a+b*.09,
          `rgba(255,228,150,${(v-.67)*1.7})`);
      else
        circle(c,x,y,p.r*(.63+.5*v),
          `rgba(240,202,128,${.11+.38*v})`);
    }

    const one=fishShape(b,1);
    const two=fishShape(b,-1);
    prepareFins(one);
    prepareFins(two);

    ripples(b,false);
    wake(one);
    wake(two);
    shadow(one);
    shadow(two);
    paintFish(two);
    paintFish(one);

    ripples(b,true);
    fireworks(b);
    drawLeaves(b);

    lotus(143,147,108,-.34,b,1);
    lotus(944,1202,119,1.33,b,-1);
    lotus(1043,71,47,1.83,b,-1);
    lotus(43,1298,51,.35,b,1);

    floatingPetals(b,true);

    c.save();
    c.globalAlpha=.72;
    for(let y=0;y<H;y+=270) {
      for(let x=0;x<W;x+=270) c.drawImage(grain,x,y);
    }
    c.restore();

    const vignette=c.createRadialGradient(CX,CY,395,CX,CY,865);
    vignette.addColorStop(0,"rgba(0,10,18,0)");
    vignette.addColorStop(.72,"rgba(0,10,18,.06)");
    vignette.addColorStop(1,"rgba(0,7,17,.27)");
    c.fillStyle=vignette;
    c.fillRect(0,0,W,H);
  }

  render(0);
  const source=ac.createBufferSource();
  source.buffer=music;
  source.connect(ac.destination);
  const startTime=ac.currentTime;
  source.start(startTime);

  function frame() {
    const elapsed=max(0,ac.currentTime-startTime);
    render(min(duration,elapsed)/beat);
    if(elapsed<duration) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}