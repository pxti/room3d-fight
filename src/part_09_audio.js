/* ================= PROCEDURAL AUDIO: WebAudio synth for all SFX + boombox radio =================
   No audio files are needed: every sound is built from oscillators and filtered noise.
   The AudioContext is created / resumed on the first pointer or key press (browser autoplay rules). */
const AUDIO = { ctx: null, master: null, sfxBus: null, musicBus: null, farBus: null, farLP: null, revSend: null, revConv: null, revLP: null, irL: null, irR: null, irLen: 0, irRate: 0, ready: false, noise: null };
/* tiny procedural room impulse response (0.8 s stereo exponential-decay noise + a few early reflection taps).
   Pure Float32Arrays so it can be pre-generated during the loader (prewarm) before any AudioContext exists. */
function buildRoomIR(srArg) {
  const sr = (srArg > 8000) ? srArg : 44100;
  if (AUDIO.irL && AUDIO.irRate === sr) return;
  const dur = 0.8, n = Math.floor(sr * dur);
  const L = new Float32Array(n), R = new Float32Array(n);
  let seed = 0x1a2b3c4d;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return ((seed >>> 8) & 0xffffff) / 0x800000 - 1; };
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = Math.exp(-t * 6.2) * (1 - t / dur);
    L[i] = rnd() * env; R[i] = rnd() * env;
  }
  const taps = [0.007, 0.013, 0.021, 0.032, 0.044];
  for (let k = 0; k < taps.length; k++) {
    const i = Math.floor(taps[k] * sr), a = 0.5 * Math.pow(0.76, k);
    if (i < n - 20) { L[i] += a; R[i + 17] += a * 0.85; }
  }
  AUDIO.irL = L; AUDIO.irR = R; AUDIO.irLen = n; AUDIO.irRate = sr;
}
function audioCtx() {
  if (AUDIO.ctx) {
    if (AUDIO.ctx.state === 'suspended') { try { AUDIO.ctx.resume(); } catch (e) { } }
    return AUDIO.ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    AUDIO.ctx = new AC();
    const comp = AUDIO.ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 22; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    AUDIO.master = AUDIO.ctx.createGain(); AUDIO.master.gain.value = 0.9;
    AUDIO.master.connect(comp); comp.connect(AUDIO.ctx.destination);
    AUDIO.sfxBus = AUDIO.ctx.createGain(); AUDIO.sfxBus.gain.value = 0.95; AUDIO.sfxBus.connect(AUDIO.master);
    AUDIO.musicBus = AUDIO.ctx.createGain(); AUDIO.musicBus.gain.value = 0.85; AUDIO.musicBus.connect(AUDIO.master);
    // lightweight room reverb on a send bus: sfxBus -> send (15%) -> convolver -> lowpass 3.9k -> master
    try {
      if (!AUDIO.irL || AUDIO.irRate !== AUDIO.ctx.sampleRate) buildRoomIR(AUDIO.ctx.sampleRate);
      const ir = AUDIO.ctx.createBuffer(2, AUDIO.irLen, AUDIO.ctx.sampleRate);
      ir.getChannelData(0).set(AUDIO.irL); ir.getChannelData(1).set(AUDIO.irR);
      const conv = AUDIO.ctx.createConvolver(); conv.normalize = true; conv.buffer = ir;
      const rlp = AUDIO.ctx.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 3900; rlp.Q.value = 0.5;
      const send = AUDIO.ctx.createGain(); send.gain.value = 0.15;
      AUDIO.sfxBus.connect(send); send.connect(conv); conv.connect(rlp); rlp.connect(AUDIO.master);
      AUDIO.revSend = send; AUDIO.revConv = conv; AUDIO.revLP = rlp;
    } catch (e) { }
    // distance-muffled bus for far events: gain -> lowpass 1.5k -> master (no reverb send)
    try {
      const flp = AUDIO.ctx.createBiquadFilter(); flp.type = 'lowpass'; flp.frequency.value = 1500; flp.Q.value = 0.4;
      const fg = AUDIO.ctx.createGain(); fg.gain.value = 1;
      fg.connect(flp); flp.connect(AUDIO.master);
      AUDIO.farBus = fg; AUDIO.farLP = flp;
    } catch (e) { }
    AUDIO.ready = true;
  } catch (e) { AUDIO.ctx = null; AUDIO.ready = false; }
  return AUDIO.ctx;
}
function audioWake() { const c = audioCtx(); if (c && c.state === 'suspended') { try { c.resume(); } catch (e) { } } }
addEventListener('pointerdown', audioWake, { passive: true });
addEventListener('touchstart', audioWake, { passive: true });
addEventListener('keydown', audioWake);

function noiseBuffer() {
  const c = AUDIO.ctx;
  if (AUDIO.noise) return AUDIO.noise;
  const len = Math.floor(c.sampleRate * 1.0);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  AUDIO.noise = buf; return buf;
}
/* pitched blip: sine/triangle/square/sawtooth with pitch glide, optional lowpass cutoff */
function blip(dest, t, type, f0, f1, dur, peak, attack = 0.005, cutoff = 0) {
  const c = AUDIO.ctx, o = c.createOscillator(), g = c.createGain();
  const rel = Math.min(0.09, dur * 0.4), a = Math.max(0.002, attack);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  o.type = type; o.frequency.setValueAtTime(Math.max(1, f0), t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  if (cutoff) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 1.1; o.connect(f); f.connect(g); }
  else o.connect(g);
  g.connect(dest); o.start(t); o.stop(t + dur + rel + 0.05);
}
/* pink-ish noise (one-pole lowpassed white, generated once as plain data so prewarm needs no AudioContext):
   used for footstep scuff/rustle/crunch layers where white noise reads too hissy. */
function buildPinkData() {
  if (AUDIO.pinkData) return AUDIO.pinkData;
  const sr = (AUDIO.ctx && AUDIO.ctx.sampleRate) ? AUDIO.ctx.sampleRate : 44100;
  const n = Math.floor(sr * 1.0), d = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + 0.029591276 * w; b1 = 0.985 * b1 + 0.032534218 * w; b2 = 0.95 * b2 + 0.0480569 * w;
    d[i] = (b0 + b1 + b2 + w * 0.05) * 0.55;
  }
  AUDIO.pinkData = d; return d;
}
function pinkBuffer() {
  const c = AUDIO.ctx; if (!c) return null;
  if (AUDIO.pink) return AUDIO.pink;
  const d = buildPinkData(), len = d.length;
  const buf = c.createBuffer(1, len, c.sampleRate);
  buf.getChannelData(0).set(d);
  AUDIO.pink = buf; return buf;
}
/* filtered noise burst: whooshes, impacts, hats, claps (optional buf overrides the white-noise buffer) */
function burst(dest, t, dur, peak, ftype, f0, f1, q, buf) {
  const c = AUDIO.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf || noiseBuffer(); src.loop = true;
  const rel = Math.min(0.1, dur * 0.5), a = 0.004;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  f.type = ftype || 'bandpass'; f.frequency.setValueAtTime(Math.max(20, f0), t);
  if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  f.Q.value = q || 1;
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(t, Math.random() * 0.8); src.stop(t + dur + rel + 0.05);
}
/* footstep variation: round-robin variant index per surface + per-variant pitch offsets so repeated steps never
   read as one machine-gun sample; all lookup tables are preallocated module constants (no per-step allocations). */
const STEP_RR = { step: 0, step_wood: 0, step_carpet: 0, step_tile: 0, step_out: 0, step_creak: 0 };
const STEP_PITCH = {
  step: [1.000, 0.950, 1.050, 0.975],
  step_wood: [1.000, 0.940, 1.065, 0.975],
  step_carpet: [1.000, 0.950, 1.050, 0.980],
  step_tile: [1.000, 0.960, 1.040, 0.985],
  step_out: [1.000, 0.940, 1.060, 0.970],
  step_creak: [1.000, 0.960, 1.040, 0.980]
};
/* ---- dedicated footstep foley: layered heel->toe contact per surface (max 4 layers local, 2 far) ----
   opts: { pan (-1..1, stereo node per step, mono fallback), shoe ('sneakers'|'canvas'), foot (-1|1 alternation),
           speed (m/s, shapes toe-scuff delay), farSteps (true => thump+scuff only) }.
   Per-step continuous jitter (gains/freqs ±10%, toe ±8ms, offsets ±3ms) via inline Math.random — no tables/allocs beyond nodes.
   'out' uses the sand profile (no sand rect exists in surfaceAt; outdoor/arena ground is not wood/tile/carpet). */
function footFoley(destBase, t0, surf, vol, pitch, opts) {
  const c = AUDIO.ctx; if (!c) return;
  opts = opts || {};
  let dest = destBase;
  const pan = opts.pan;
  if (pan != null && pan !== 0 && c.createStereoPanner) {
    try { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(destBase); dest = p; } catch (e) { dest = destBase; }
  }
  const pink = pinkBuffer();
  const sp = (pitch > 0 ? pitch : 1) * (0.94 + Math.random() * 0.12);
  const v = Math.max(0, vol);
  const foot = opts.foot === 1 ? 1 : opts.foot === -1 ? -1 : 0;
  const footG = foot > 0 ? 1.0 : foot < 0 ? 0.94 : 1.0;
  const sf = Math.max(0, Math.min(1, ((opts.speed || 1.8) - 0.4) / 2.6));
  const toe = 0.012 + 0.016 * sf + (Math.random() * 0.016 - 0.008);
  const t = t0 + (Math.random() * 0.006 - 0.003);
  const canvas = opts.shoe === 'canvas';
  const thumpG = (canvas ? 0.85 : 1.0) * footG, tickG = canvas ? 0.7 : 1.0, scuffG = canvas ? 1.25 : 1.0;
  const J = () => 0.9 + Math.random() * 0.2; // ±10% layer-gain / freq jitter
  if (surf === 'carpet') {
    blip(dest, t, 'sine', 96 * sp * J(), 48 * sp, 0.095, 0.100 * v * thumpG * J(), 0.004);
    if (!opts.farSteps) burst(dest, t, 0.090, 0.070 * v * J(), 'lowpass', 340 * sp * J(), 120 * sp, 0.85);
    burst(dest, t + toe, 0.080, 0.035 * v * scuffG * J(), 'bandpass', 650 * sp * J(), 420 * sp, 0.9, pink);
  } else if (surf === 'tile') {
    blip(dest, t, 'sine', (118 + Math.random() * 22) * sp, 54 * sp, 0.075, 0.095 * v * thumpG * J(), 0.003);
    if (!opts.farSteps) {
      burst(dest, t, 0.020, 0.090 * v * tickG * J(), 'bandpass', 2600 * sp * J(), 1750 * sp, 2.5);
      blip(dest, t, 'triangle', 1650 * sp * J(), 1180 * sp, 0.030, 0.020 * v * J(), 0.001);
      blip(dest, t, 'sine', 182 * sp * J(), 114 * sp, 0.042, 0.050 * v * J(), 0.002);
    }
    burst(dest, t + toe, 0.045, 0.028 * v * scuffG * J(), 'bandpass', 1800 * sp * J(), 1300 * sp, 1.1, pink);
  } else if (surf === 'out' || surf === 'sand') {
    blip(dest, t, 'sine', 106 * sp * J(), 52 * sp, 0.085, 0.090 * v * thumpG * J(), 0.003);
    if (!opts.farSteps) burst(dest, t, 0.060, 0.065 * v * J(), 'bandpass', 1150 * sp * J(), 700 * sp, 1.0, pink);
    burst(dest, t + toe, 0.075, 0.050 * v * scuffG * J(), 'bandpass', 820 * sp * J(), 480 * sp, 1.1, pink);
  } else { // wood (default)
    blip(dest, t, 'sine', (112 + Math.random() * 26) * sp, 55 * sp, 0.080, 0.110 * v * thumpG * J(), 0.003);
    if (!opts.farSteps) {
      burst(dest, t, 0.030, 0.100 * v * J(), 'bandpass', 950 * sp * J(), 560 * sp, 2.4);
      blip(dest, t, 'triangle', 185 * sp * J(), 124 * sp, 0.048, 0.052 * v * J(), 0.002);
      burst(dest, t, 0.015, 0.030 * v * tickG * J(), 'highpass', 2900 * sp * J(), 0, 0.8);
      if (Math.random() < 0.18) { // occasional quiet board creak
        blip(dest, t + 0.008, 'sawtooth', 230 * sp * J(), 172 * sp, 0.070, 0.013 * v * J(), 0.012, 720);
        burst(dest, t + 0.010, 0.055, 0.017 * v * J(), 'bandpass', 880 * sp * J(), 620 * sp, 3.0, pink);
      }
    }
    burst(dest, t + toe, 0.050, 0.038 * v * scuffG * J(), 'bandpass', 810 * sp * J(), 520 * sp, 1.2, pink);
  }
}
/* one-shot game sound by name.
   Optional: pitch multiplies all frequencies (surface steps, crouch/sprint), far 0..1 routes the call through the
   low-passed distance bus for remote / far events (volume drops as far -> 1).
   opts (foot_* keys only): { pan, shoe, foot, speed, farSteps } — see footFoley. */
function sfx(name, vol = 1, pitch = 1, far = 0, opts) {
  const c = audioCtx(); if (!c || !AUDIO.ready) return;
  const t = c.currentTime + 0.006;
  const pm = (pitch > 0) ? pitch : 1;
  const useFar = far > 0 && AUDIO.farBus;
  const d = useFar ? AUDIO.farBus : AUDIO.sfxBus;
  const v = Math.max(0, vol) * (useFar ? Math.max(0.18, 1 - 0.62 * (far > 1 ? 1 : far)) : 1);
  const vr = 0.92 + Math.random() * 0.16;    // ±8% volume jitter (combat / impact families)
  const dr = 0.94 + Math.random() * 0.12;    // ±6% pitch jitter
  // dedicated footstep foley (part_20 stepSfx / remotes): 'foot_<surface>' -> layered heel-toe synth.
  // Legacy 'step_*' cases below stay untouched for prop/finisher/bath callers; generic 'step' unchanged.
  if (name && name.indexOf('foot_') === 0) { footFoley(d, t, name.slice(5), v * (opts && opts.noJitter ? 1 : vr), pm, opts); return; }
  switch (name) {
    case 'step': {
      // global alias kept for older callers: neutral, balanced shoe thud (4-variant round robin)
      const vi = STEP_RR.step = (STEP_RR.step + 1) & 3;
      const sp = pm * dr * STEP_PITCH.step[vi], vv = v * vr;
      burst(d, t, 0.070, 0.085 * vv, 'lowpass', 520 * sp, 185 * sp, 0.85);
      blip(d, t, 'sine', 112 * sp, 56 * sp, 0.068, 0.082 * vv, 0.003);
      burst(d, t, 0.032, 0.042 * vv, 'bandpass', 980 * sp, 620 * sp, 1.6);
      break;
    }
    /* ---- surface-aware footsteps (part_20 stepSfx picks the surface from world XZ): each surface has 4 round-robin
       variants (pitch/level/layer changes) + subtle random jitter, so runs never repeat like a machine gun ---- */
    case 'step_wood': {
      // wooden floorboard: hollow low board body + tight mid sole knock + tiny leather tick, occasional quiet creak
      const vi = STEP_RR.step_wood = (STEP_RR.step_wood + 1) & 3;
      const sp = pm * dr * STEP_PITCH.step_wood[vi], vv = v * vr;
      blip(d, t, 'sine', 104 * sp, 64 * sp, 0.070, 0.090 * vv, 0.003);
      burst(d, t, 0.052, 0.105 * vv, 'bandpass', (1020 + vi * 85) * sp, 560 * sp, 2.4);
      blip(d, t, 'triangle', (190 - vi * 12) * sp, (126 - vi * 6) * sp, 0.046, 0.060 * vv, 0.002);
      burst(d, t, 0.015, 0.032 * vv, 'highpass', 2700 * sp, 0, 0.8);
      if (vi === 3) {
        blip(d, t + 0.008, 'sawtooth', 232 * sp, 176 * sp, 0.075, 0.013 * vv, 0.012, 760);
        burst(d, t + 0.010, 0.060, 0.018 * vv, 'bandpass', 880 * sp, 620 * sp, 3.2);
      }
      break;
    }
    case 'step_carpet': {
      // carpet: soft wool-muffled low thud + quiet fibre brush, no bright highs
      const vi = STEP_RR.step_carpet = (STEP_RR.step_carpet + 1) & 3;
      const sp = pm * dr * STEP_PITCH.step_carpet[vi], vv = v * vr;
      burst(d, t, 0.095, 0.080 * vv, 'lowpass', (340 - vi * 12) * sp, 118 * sp, 0.85);
      blip(d, t, 'sine', 92 * sp, 48 * sp, 0.090, 0.082 * vv, 0.004);
      burst(d, t + 0.006, 0.070, 0.026 * vv, 'bandpass', 780 * sp, 460 * sp, 0.9);
      break;
    }
    case 'step_tile': {
      // tile: crisp hard click + short glassy tile ring + mid sole tick + low heel knock
      const vi = STEP_RR.step_tile = (STEP_RR.step_tile + 1) & 3;
      const sp = pm * dr * STEP_PITCH.step_tile[vi], vv = v * vr;
      burst(d, t, 0.021, 0.095 * vv, 'bandpass', 2850 * sp, 1850 * sp, 2.5);
      blip(d, t, 'triangle', (1650 + vi * 55) * sp, 1180 * sp, 0.030, 0.022 * vv, 0.001);
      blip(d, t, 'sine', (188 - vi * 7) * sp, 118 * sp, 0.042, 0.052 * vv, 0.002);
      burst(d, t + 0.005, 0.040, 0.036 * vv, 'bandpass', 1500 * sp, 1320 * sp, 5.0);
      break;
    }
    case 'step_out': {
      // fallback: dull outdoor / unknown surface thud + muted earth/gravel scuff
      const vi = STEP_RR.step_out = (STEP_RR.step_out + 1) & 3;
      const sp = pm * dr * STEP_PITCH.step_out[vi], vv = v * vr;
      burst(d, t, 0.082, 0.072 * vv, 'lowpass', 620 * sp, 235 * sp, 0.9);
      blip(d, t, 'sine', (108 - vi * 5) * sp, 58 * sp, 0.074, 0.064 * vv, 0.003);
      burst(d, t + 0.004, 0.050, 0.026 * vv, 'bandpass', 820 * sp, 420 * sp, 1.2);
      break;
    }
    case 'step_creak': {
      // old plank creak layer / direct caller: low filtered squeak + rubbed wood noise
      const vi = STEP_RR.step_creak = (STEP_RR.step_creak + 1) & 3;
      const sp = pm * dr * STEP_PITCH.step_creak[vi], vv = v * vr;
      blip(d, t, 'sawtooth', 236 * sp, 168 * sp, 0.115, 0.045 * vv, 0.018, 820);
      burst(d, t + 0.010, 0.100, 0.035 * vv, 'bandpass', 760 * sp, 520 * sp, 3.4);
      break;
    }
    /* ---- prop clatter by material (±10% vol, ±6% pitch randomised per event) ---- */
    case 'clat_wood': {
      const sp = pm * dr, vv = v * (0.9 + Math.random() * 0.2);
      burst(d, t, 0.09, 0.30 * vv, 'bandpass', 390 * sp, 300 * sp, 6.5);       // wooden resonant body
      blip(d, t, 'sine', 195 * sp, 120 * sp, 0.09, 0.22 * vv, 0.002);
      burst(d, t, 0.018, 0.10 * vv, 'bandpass', 1500 * sp, 900 * sp, 2);
      break;
    }
    case 'clat_ceramic': {
      const sp = pm * dr, vv = v * (0.9 + Math.random() * 0.2);
      blip(d, t, 'triangle', 2140 * sp, 2090 * sp, 0.20, 0.11 * vv, 0.001);
      blip(d, t, 'sine', 3380 * sp, 3320 * sp, 0.14, 0.075 * vv, 0.001);
      blip(d, t + 0.004, 'sine', 4720 * sp, 4650 * sp, 0.08, 0.045 * vv, 0.001);
      burst(d, t, 0.02, 0.11 * vv, 'highpass', 4200 * sp, 0, 0.8);
      break;
    }
    case 'clat_glass': {
      const sp = pm * dr, vv = v * (0.9 + Math.random() * 0.2);
      blip(d, t, 'sine', 2860 * sp, 2820 * sp, 0.22, 0.10 * vv, 0.001);
      blip(d, t, 'sine', 4180 * sp, 4100 * sp, 0.16, 0.065 * vv, 0.001);
      blip(d, t + 0.003, 'sine', 5620 * sp, 5500 * sp, 0.10, 0.04 * vv, 0.001);
      burst(d, t, 0.015, 0.09 * vv, 'bandpass', 5200 * sp, 4200 * sp, 3);
      break;
    }
    case 'clat_plastic': {
      const sp = pm * dr, vv = v * (0.9 + Math.random() * 0.2);
      burst(d, t, 0.07, 0.19 * vv, 'bandpass', 480 * sp, 370 * sp, 3.2);       // hollow tock
      blip(d, t, 'sine', 260 * sp, 165 * sp, 0.07, 0.15 * vv, 0.002);
      burst(d, t, 0.018, 0.06 * vv, 'bandpass', 1050 * sp, 800 * sp, 2.5);
      break;
    }
    case 'clat_metal': {
      const sp = pm * dr, vv = v * (0.9 + Math.random() * 0.2);
      blip(d, t, 'triangle', 660 * sp, 650 * sp, 0.34, 0.12 * vv, 0.001);      // ringing ping
      blip(d, t, 'sine', 1330 * sp, 1310 * sp, 0.28, 0.075 * vv, 0.001);
      blip(d, t + 0.003, 'sine', 2010 * sp, 1980 * sp, 0.18, 0.04 * vv, 0.001);
      burst(d, t, 0.05, 0.14 * vv, 'bandpass', 2300 * sp, 1400 * sp, 1.6);
      blip(d, t, 'sine', 112 * sp, 64 * sp, 0.12, 0.20 * vv, 0.002);           // heavy iron weight thud
      break;
    }
    case 'clat_cardboard': {
      const sp = pm * dr, vv = v * (0.9 + Math.random() * 0.2);
      burst(d, t, 0.08, 0.15 * vv, 'lowpass', 980 * sp, 250 * sp, 0.8);
      blip(d, t, 'sine', 132 * sp, 68 * sp, 0.08, 0.13 * vv, 0.003);
      break;
    }
    case 'jump':
      burst(d, t, 0.15, 0.07 * v, 'bandpass', 280, 900, 1.3);
      blip(d, t, 'sine', 190, 320, 0.13, 0.05 * v);
      break;
    case 'land':
      blip(d, t, 'sine', 135 * pm * dr, 45 * pm, 0.16, 0.24 * v * vr);
      burst(d, t, 0.11, 0.13 * v * vr, 'lowpass', 520 * pm, 150 * pm, 0.8);
      break;
    case 'swing_light':
      // clean short airy punch whoosh: falling band-passed air puff + tiny low thump (no rising chirp / tone sweep)
      burst(d, t, 0.11, 0.095 * v, 'bandpass', 1250, 520, 0.9);
      burst(d, t + 0.012, 0.055, 0.045 * v, 'lowpass', 420, 190, 0.8);
      break;
    case 'swing_heavy':
      // heavier airy whoosh + weighty low thump (no rising tone sweep)
      burst(d, t, 0.21, 0.14 * v, 'bandpass', 950, 250, 0.9);
      burst(d, t + 0.02, 0.13, 0.085 * v, 'lowpass', 330, 120, 0.8);
      blip(d, t + 0.03, 'sine', 112, 56, 0.12, 0.055 * v, 0.004);
      break;
    case 'swing_kick':
      burst(d, t, 0.19, 0.12 * v, 'bandpass', 360, 1100, 1.2);
      break;
    case 'hit':
      blip(d, t, 'sine', 190 * pm * dr, 46 * pm * dr, 0.2, 0.50 * v * vr, 0.002);
      burst(d, t, 0.1, 0.30 * v * vr, 'lowpass', 1900 * pm * dr, 280 * pm, 0.7);
      break;
    case 'hurt':
      blip(d, t, 'sine', 170 * pm * dr, 40 * pm * dr, 0.24, 0.55 * v * vr, 0.002);
      burst(d, t, 0.14, 0.30 * v * vr, 'lowpass', 1400 * pm * dr, 220 * pm, 0.8);
      blip(d, t, 'square', 95 * pm, 58 * pm, 0.12, 0.07 * v * vr, 0.002, 500);
      break;
    case 'block':
      blip(d, t, 'square', 540 * pm, 300 * pm, 0.06, 0.10 * v * vr, 0.002, 1800);
      blip(d, t, 'triangle', 1250 * pm, 880 * pm, 0.14, 0.15 * v * vr, 0.002);
      burst(d, t, 0.06, 0.16 * v * vr, 'highpass', 2500, 0, 0.7);
      break;
    case 'guardbreak':
      blip(d, t, 'square', 420 * pm, 90 * pm, 0.32, 0.16 * v * vr, 0.002, 1200);
      burst(d, t, 0.25, 0.22 * v * vr, 'bandpass', 2400 * pm, 500 * pm, 0.9);
      break;
    case 'dodge':
      burst(d, t, 0.28, 0.11 * v, 'bandpass', 1250, 280, 1.5);
      break;
    case 'shot':
      blip(d, t, 'square', 420, 55, 0.14, 0.35 * v, 0.001, 1600);
      burst(d, t, 0.28, 0.45 * v, 'lowpass', 3400, 180, 0.7);
      blip(d, t, 'sine', 120, 38, 0.22, 0.35 * v, 0.002);
      break;
    case 'ui':
      blip(d, t, 'triangle', 760, 620, 0.05, 0.055 * v, 0.002);
      break;
    case 'switch':
      blip(d, t, 'square', 1400, 900, 0.028, 0.07 * v, 0.001);
      burst(d, t, 0.03, 0.07 * v, 'highpass', 3000, 0, 0.7);
      break;
    case 'door':
      blip(d, t, 'sawtooth', 115, 68, 0.42, 0.05 * v, 0.02, 420);
      burst(d, t, 0.36, 0.05 * v, 'bandpass', 420, 260, 3);
      blip(d, t + 0.32, 'square', 900, 480, 0.04, 0.06 * v, 0.001);
      break;
    case 'sit':
      blip(d, t, 'sine', 110, 58, 0.14, 0.16 * v, 0.004);
      burst(d, t, 0.1, 0.08 * v, 'lowpass', 700, 300, 0.9);
      break;
    case 'heal':
      [660, 880, 1320].forEach((f, i) => blip(d, t + i * 0.07, 'triangle', f, f, 0.2, 0.15 * v, 0.004));
      break;
    case 'count':
      blip(d, t, 'sine', 660, 660, 0.11, 0.16 * v, 0.003);
      break;
    case 'round':
      [523.25, 659.25, 783.99].forEach((f, i) => blip(d, t + i * 0.09, 'triangle', f, f, 0.26, 0.13 * v, 0.004));
      break;
    case 'over':
      [392, 329.6, 261.6].forEach((f, i) => blip(d, t + i * 0.12, 'triangle', f, f, 0.3, 0.12 * v, 0.004));
      break;
    case 'ko':
      blip(d, t, 'sawtooth', 300, 55, 0.6, 0.2 * v, 0.004, 900);
      blip(d, t + 0.02, 'sine', 180, 40, 0.5, 0.35 * v, 0.003);
      break;
    case 'pickup':
      blip(d, t, 'triangle', 520, 780, 0.12, 0.12 * v, 0.003);
      break;
    case 'boombox':
      blip(d, t, 'sine', 220, 440, 0.12, 0.2 * v, 0.003);
      blip(d, t + 0.1, 'sine', 330, 660, 0.16, 0.16 * v, 0.003);
      break;
    case 'woof':
      blip(d, t, 'sawtooth', 270, 150, 0.11, 0.28 * v, 0.004, 900);
      burst(d, t, 0.09, 0.22 * v, 'bandpass', 900, 420, 1.4);
      blip(d, t + 0.13, 'sawtooth', 310, 170, 0.09, 0.2 * v, 0.004, 950);
      break;
    case 'levelup':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(d, t + i * 0.085, 'triangle', f, f, 0.24, 0.16 * v, 0.004));
      break;
    case 'impact':
      blip(d, t, 'sine', 150 * pm * dr, 38 * pm * dr, 0.3, 0.55 * v * vr, 0.001);
      burst(d, t, 0.16, 0.4 * v * vr, 'lowpass', 2600 * pm * dr, 200 * pm, 0.6);
      blip(d, t, 'square', 90 * pm, 50 * pm, 0.1, 0.12 * v * vr, 0.002, 700);
      break;
    /* ---- heavier crit: sub thump + low boom + bright crunch (layered by part_20's playCritSfx wrapper) ---- */
    case 'crit':
      blip(d, t, 'sine', 88 * pm, 30 * pm, 0.44, 0.72 * v, 0.001);
      burst(d, t, 0.24, 0.36 * v, 'lowpass', 900 * pm, 140 * pm, 0.9);
      burst(d, t + 0.012, 0.09, 0.26 * v, 'bandpass', 2300 * pm, 720 * pm, 1.4);
      blip(d, t, 'square', 150 * pm, 48 * pm, 0.14, 0.14 * v, 0.001, 520);
      blip(d, t + 0.02, 'triangle', 2100 * pm, 1480 * pm, 0.16, 0.09 * v, 0.002);
      break;
    /* ---- body slammed into a wall: low thud + dull slap ---- */
    case 'splat':
      blip(d, t, 'sine', 102 * pm * dr, 33 * pm, 0.26, 0.5 * v * vr, 0.001);
      burst(d, t, 0.16, 0.3 * v * vr, 'lowpass', 620 * pm, 110 * pm, 0.8);
      burst(d, t, 0.045, 0.10 * v * vr, 'bandpass', 1750 * pm, 620 * pm, 1.2);
      break;
  }
}
window.__audio = AUDIO;

/* ---------- built-in boombox radio: 98 BPM lo-fi beat loop (4-bar Am F C G progression) ---------- */
const RADIO = { on: false, gain: null, timer: 0, next: 0, step: 0 };
const RADIO_BPM = 98, RADIO_STEP = 60 / RADIO_BPM / 2; // one 8th note
function radioHit(step, t) {
  const g = RADIO.gain; if (!g) return;
  const s = step % 8, bar = Math.floor(step / 8) % 4, phrase = Math.floor(step / 32) % 2;
  const chords = [[55.0, 110.0, 130.81, 164.81], [43.65, 87.31, 110.0, 130.81], [65.41, 130.81, 164.81, 196.0], [49.0, 98.0, 123.47, 146.83]];
  const ch = chords[bar], bass = ch[0];
  // kick
  if (s === 0 || s === 4 || (s === 3 && bar % 2 === 1)) {
    blip(g, t, 'sine', 155, 44, 0.22, 0.85, 0.002);
    burst(g, t, 0.03, 0.12, 'lowpass', 800, 180, 0.8);
  }
  // snare / clap
  if (s === 2 || s === 6) {
    burst(g, t, 0.16, 0.36, 'bandpass', 1950, 1100, 0.9);
    blip(g, t, 'triangle', 215, 150, 0.09, 0.16, 0.002);
  }
  // hats
  if (s % 2 === 0) burst(g, t, 0.045, 0.11, 'highpass', 6500, 0, 0.7);
  else burst(g, t, 0.03, 0.055, 'highpass', 7500, 0, 0.7);
  // bass line (8th-note groove with an octave pickup)
  if (s === 0 || s === 3 || s === 4 || s === 6) {
    const f = s === 6 ? bass * 2 : bass;
    blip(g, t, 'sawtooth', f, f, s === 0 ? 0.4 : 0.22, 0.20, 0.012, 300);
    blip(g, t, 'sine', f, f, s === 0 ? 0.42 : 0.24, 0.20, 0.012);
  }
  // chord stab on bar start and off-beat
  if (s === 0 || s === 5) {
    for (let i = 1; i < 4; i++) blip(g, t, 'triangle', ch[i], ch[i], s === 0 ? 0.3 : 0.16, 0.055, 0.01, 1100);
  }
  // sparse melody pluck (A minor pentatonic)
  const mel = phrase ? [-1, 0, -1, -1, 2, -1, 4, -1] : [-1, -1, 3, -1, -1, 2, -1, 1];
  const mn = mel[s];
  if (mn >= 0) {
    const notes = [440.0, 523.25, 587.33, 659.25, 783.99];
    const f = notes[mn % notes.length];
    blip(g, t, 'square', f, f, 0.2, 0.055, 0.004, 1600);
    blip(g, t + RADIO_STEP * 0.75, 'triangle', f, f, 0.16, 0.045, 0.004, 1400);
  }
}
function radioSchedule() {
  const c = AUDIO.ctx; if (!c || !RADIO.on) return;
  const now = c.currentTime;
  // Long lookahead (>=2s): a throttled background timer (1s+ wakes) must never starve the schedule.
  // Late wake: advance step+time by accumulating step durations from the last scheduled time — pattern
  // phase is preserved (missed steps are skipped arithmetically, never burst-fired). Behind by >2s, the
  // same accumulation resyncs to now+0.05 (sub-step remainder clamped once).
  if (RADIO.next < now + 0.05) {
    const missed = Math.ceil((now + 0.05 - RADIO.next) / RADIO_STEP);
    if (missed > 0) { RADIO.step += missed; RADIO.next += missed * RADIO_STEP; if (RADIO.next < now + 0.05) RADIO.next = now + 0.05; }
  }
  let guard = 0;
  while (RADIO.next < now + 2.0 && guard++ < 48) {
    radioHit(RADIO.step, RADIO.next);
    RADIO.next += RADIO_STEP; RADIO.step++;
  }
}
function radioStart() {
  const c = audioCtx(); if (!c || !AUDIO.ready) return;
  radioStop();
  RADIO.on = true;
  RADIO.gain = c.createGain(); RADIO.gain.gain.value = 0.0001; RADIO.gain.connect(AUDIO.musicBus);
  RADIO.gain.gain.linearRampToValueAtTime(0.6, c.currentTime + 0.35);
  RADIO.next = c.currentTime + 0.1; RADIO.step = 0;
  RADIO.timer = setInterval(radioSchedule, 60);
  radioSchedule();
}
function radioStop() {
  if (RADIO.timer) { clearInterval(RADIO.timer); RADIO.timer = 0; }
  const g = RADIO.gain; RADIO.gain = null; RADIO.on = false;
  if (g && AUDIO.ctx) {
    try {
      const t = AUDIO.ctx.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      setTimeout(() => { try { g.disconnect(); } catch (e) { } }, 260);
    } catch (e) { try { g.disconnect(); } catch (e2) { } }
  }
}

/* ---------- automatic gameplay hooks: footsteps, jump/land, round state, UI clicks ---------- */
frameHooks.push((dt) => {
  if (!playing) return;
  // footsteps follow the head-bob cycle
  if (player.onGround && !seated && bobAmp > 0.3) {
    const ph = Math.floor(player.bob / Math.PI);
    if (ph !== audioBobStep) {
      audioBobStep = ph;
      // rolling produces no footsteps (bob phase still tracked above so no burst fires on roll exit);
      // crouch stays softer via the crouch amount passed to stepSfx.
      const rolling = (typeof MOVE !== 'undefined' && MOVE && MOVE.rollT > 0);
      if (rolling) { /* silent roll */ }
      // surface-aware step (part_20): layered foot foley, volume+pitch follow speed & crouch
      else if (typeof stepSfx === 'function') stepSfx(player.x, player.z, Math.hypot(player.vx, player.vz), typeof crouchAmt === 'number' ? crouchAmt : 0);
      else sfx('step', 0.75 + 0.25 * bobAmp);
    }
  } else { audioBobStep = Math.floor(player.bob / Math.PI); }
  // jump + landing (first frame after leaving / touching the ground)
  if (audioPrevGround && !player.onGround && player.vy > 0.6) sfx('jump', 0.85);
  if (!audioPrevGround && player.onGround && landSquash > 0.12) sfx('land', Math.min(1, 0.35 + landSquash));
  audioPrevGround = player.onGround;
  // round transitions (online matches)
  const st = (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.round) ? FIGHT.round.st : '';
  if (st !== audioRoundSt) {
    if (st === 'countdown') sfx('count');
    else if (st === 'live') sfx('round');
    else if (st === 'ended') sfx('over');
    audioRoundSt = st;
  }
});
let audioBobStep = 0, audioPrevGround = true, audioRoundSt = '';
// soft UI click on any button
addEventListener('click', (e) => {
  const b = e.target && e.target.closest ? e.target.closest('button') : null;
  if (b && !b.classList.contains('hotbar-slot')) sfx('ui', 0.8);
}, true);
