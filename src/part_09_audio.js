/* ================= PROCEDURAL AUDIO: WebAudio synth for all SFX + boombox radio =================
   No audio files are needed: every sound is built from oscillators and filtered noise.
   The AudioContext is created / resumed on the first pointer or key press (browser autoplay rules). */
const AUDIO = { ctx: null, master: null, sfxBus: null, musicBus: null, ready: false, noise: null };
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
/* filtered noise burst: whooshes, impacts, hats, claps */
function burst(dest, t, dur, peak, ftype, f0, f1, q) {
  const c = AUDIO.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noiseBuffer(); src.loop = true;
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
/* one-shot game sound by name */
function sfx(name, vol = 1) {
  const c = audioCtx(); if (!c || !AUDIO.ready) return;
  const t = c.currentTime + 0.006, d = AUDIO.sfxBus, v = Math.max(0, vol);
  switch (name) {
    case 'step':
      burst(d, t, 0.08, 0.11 * v, 'lowpass', 420 + Math.random() * 80, 160, 0.8);
      blip(d, t, 'sine', 100, 55, 0.07, 0.10 * v);
      break;
    case 'jump':
      burst(d, t, 0.15, 0.07 * v, 'bandpass', 280, 900, 1.3);
      blip(d, t, 'sine', 190, 320, 0.13, 0.05 * v);
      break;
    case 'land':
      blip(d, t, 'sine', 135, 45, 0.16, 0.24 * v);
      burst(d, t, 0.11, 0.13 * v, 'lowpass', 520, 150, 0.8);
      break;
    case 'swing_light':
      burst(d, t, 0.15, 0.10 * v, 'bandpass', 700, 1900, 1.5);
      break;
    case 'swing_heavy':
      burst(d, t, 0.24, 0.15 * v, 'bandpass', 430, 1500, 1.2);
      blip(d, t, 'sine', 140, 70, 0.14, 0.05 * v);
      break;
    case 'swing_kick':
      burst(d, t, 0.19, 0.12 * v, 'bandpass', 360, 1100, 1.2);
      break;
    case 'hit':
      blip(d, t, 'sine', 190, 46, 0.2, 0.50 * v, 0.002);
      burst(d, t, 0.1, 0.30 * v, 'lowpass', 1900, 280, 0.7);
      break;
    case 'hurt':
      blip(d, t, 'sine', 170, 40, 0.24, 0.55 * v, 0.002);
      burst(d, t, 0.14, 0.30 * v, 'lowpass', 1400, 220, 0.8);
      blip(d, t, 'square', 95, 58, 0.12, 0.07 * v, 0.002, 500);
      break;
    case 'block':
      blip(d, t, 'square', 540, 300, 0.06, 0.10 * v, 0.002, 1800);
      blip(d, t, 'triangle', 1250, 880, 0.14, 0.15 * v, 0.002);
      burst(d, t, 0.06, 0.16 * v, 'highpass', 2500, 0, 0.7);
      break;
    case 'guardbreak':
      blip(d, t, 'square', 420, 90, 0.32, 0.16 * v, 0.002, 1200);
      burst(d, t, 0.25, 0.22 * v, 'bandpass', 2400, 500, 0.9);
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
      blip(d, t, 'sine', 150, 38, 0.3, 0.55 * v, 0.001);
      burst(d, t, 0.16, 0.4 * v, 'lowpass', 2600, 200, 0.6);
      blip(d, t, 'square', 90, 50, 0.1, 0.12 * v, 0.002, 700);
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
  // if the timer was throttled (background tab), skip missed steps instead of firing them all at once
  if (RADIO.next < c.currentTime - 0.05) { RADIO.next = c.currentTime + 0.05; }
  let guard = 0;
  while (RADIO.next < c.currentTime + 0.24 && guard++ < 8) {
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
    if (ph !== audioBobStep) { audioBobStep = ph; sfx('step', 0.75 + 0.25 * bobAmp); }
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
