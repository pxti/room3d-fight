/* ================= POST-PROCESSING (HDR SSAO + viewmodel pass + selective bloom + light rays + FXAA + grade) + IBL ================= */
let composer = null, bloomPass = null, finalPass = null, ssaoPass = null, beautyPass = null, godPass = null, fxaaPass = null, vmPass = null, ultraPass = null;
let ssaoBeautyRT = null, ssaoBlurMat = null, retroPass = null, retroRT = null;
const postSizeV = new THREE.Vector2();
const POST = { available: QS.get('nopost') !== '1' && typeof THREE.EffectComposer === 'function', on: false };
const QUALITY = { high: true };
(() => {
  let pref = '';
  try { pref = localStorage.getItem('room3d-quality') || ''; } catch (e) { }
  if (QS.get('low') === '1') QUALITY.high = false;
  else if (QS.get('high') === '1') QUALITY.high = true;
  else if (pref === 'low' || pref === 'high') QUALITY.high = pref === 'high';
  else QUALITY.high = !IS_MOBILE;
  POST.on = POST.available && QUALITY.high;
})();

/* ================= RETRO STACK CONFIG =================
   Default preset "dither+retro": ordered-dither + posterization + low-res pixelation + subtle lens/CA/wobble/rotation.
   retro is the master 0..1 amount (default 0.3). All values are tunable live through window.__retro.set({...}).
   Pixelation is a real low-res internal render target (sized from the drawing buffer, nearest-upsampled in the final pass).
   lens/wobble/rotate/bloom/volumetric/fovKick are multipliers around the tuned defaults. */
const RETRO_PRESETS = {
  'dither+retro': { retro: 0.30, dither: true, posterize: true, levels: 0, pixelScale: 0, lens: 0.35, wobble: 0.35, rotate: 0.30, bloom: 1.0, volumetric: 1.0, fovKick: 1.0 },
  'dither': { retro: 0.15, dither: true, posterize: true, levels: 0, pixelScale: 0, lens: 0.25, wobble: 0.20, rotate: 0.20, bloom: 1.0, volumetric: 1.0, fovKick: 1.0 },
  'retro': { retro: 0.65, dither: true, posterize: true, levels: 0, pixelScale: 0, lens: 0.50, wobble: 0.50, rotate: 0.50, bloom: 1.0, volumetric: 1.0, fovKick: 1.0 },
  'clean': { retro: 0.0, dither: false, posterize: false, levels: 0, pixelScale: 0, lens: 0.20, wobble: 0.0, rotate: 0.0, bloom: 1.0, volumetric: 1.0, fovKick: 1.0 },
  'off': { retro: 0.0, dither: false, posterize: false, levels: 0, pixelScale: 0, lens: 0.0, wobble: 0.0, rotate: 0.0, bloom: 0.0, volumetric: 0.0, fovKick: 0.0 }
};
/* color-grade presets (display-space, applied by the final pass on top of the base filmic grade).
   temp: warm(+)/cool(-) | tint: green(+)/magenta(-) | lift/gamma/gain: per-channel RGB | con/sat/vib multipliers |
   fade: lifted faded print | bleach: bleach bypass | shadow/high: RGB tint deltas | hue: radians around grey axis */
const GRADE_PRESETS = {
  'natural': { label: 'NATURAL', temp: 0, tint: 0, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], con: 1, sat: 1, vib: 0, fade: 0, fadeTint: [1, 0.95, 0.88], bleach: 0, shadow: [0, 0, 0], high: [0, 0, 0], hue: 0, grain: 1 },
  'teal-orange': { label: 'TEAL / ORANGE', temp: 0.20, tint: 0, lift: [0, 0.006, 0.012], gamma: [1, 1, 1], gain: [1.05, 1.0, 0.97], con: 1.07, sat: 1.10, vib: 0.08, fade: 0.02, fadeTint: [1, 0.95, 0.88], bleach: 0, shadow: [-0.10, 0.04, 0.18], high: [0.16, 0.05, -0.10], hue: 0, grain: 1 },
  'warm-golden': { label: 'WARM GOLDEN', temp: 0.46, tint: 0.04, lift: [0.014, 0.008, 0.0], gamma: [1.02, 1.0, 0.95], gain: [1.07, 1.02, 0.91], con: 1.02, sat: 1.06, vib: 0.10, fade: 0.0, fadeTint: [1, 0.95, 0.88], bleach: 0, shadow: [-0.02, 0.02, 0.08], high: [0.16, 0.10, -0.06], hue: 0, grain: 1.05 },
  'cold-noir': { label: 'COLD NOIR', temp: -0.48, tint: -0.03, lift: [0.0, 0.004, 0.012], gamma: [1.0, 1.01, 1.03], gain: [0.95, 0.99, 1.06], con: 1.16, sat: 0.70, vib: 0.04, fade: 0.06, fadeTint: [0.88, 0.95, 1.0], bleach: 0.12, shadow: [-0.10, 0.0, 0.14], high: [-0.03, 0.02, 0.06], hue: 0, grain: 1.15 },
  'neon-cyber': { label: 'NEON CYBER', temp: -0.12, tint: -0.18, lift: [0.01, 0.0, 0.02], gamma: [1.0, 0.99, 1.02], gain: [1.02, 0.98, 1.09], con: 1.14, sat: 1.36, vib: 0.18, fade: 0.0, fadeTint: [1, 0.95, 0.88], bleach: 0, shadow: [-0.12, -0.02, 0.20], high: [0.18, -0.02, 0.18], hue: 0.03, grain: 1.0 },
  'gritty-bleach': { label: 'GRITTY BLEACH', temp: 0.06, tint: 0.0, lift: [0.008, 0.008, 0.006], gamma: [1.02, 1.0, 0.97], gain: [1.05, 1.03, 0.97], con: 1.26, sat: 0.60, vib: 0.02, fade: 0.04, fadeTint: [1, 0.97, 0.92], bleach: 0.88, shadow: [-0.03, 0.0, 0.04], high: [0.05, 0.03, 0.0], hue: 0, grain: 1.35 },
  'retro-vhs': { label: 'RETRO VHS', temp: 0.24, tint: -0.04, lift: [0.028, 0.012, 0.0], gamma: [1.03, 1.0, 0.94], gain: [1.03, 1.0, 0.96], con: 0.97, sat: 0.94, vib: 0.06, fade: 0.36, fadeTint: [1, 0.90, 0.78], bleach: 0, shadow: [0.03, 0.0, 0.08], high: [0.10, 0.04, -0.04], hue: 0, grain: 1.7 },
  'vivid-arcade': { label: 'VIVID ARCADE', temp: 0.04, tint: 0.0, lift: [0, 0, 0], gamma: [1.02, 1.01, 1.0], gain: [1.05, 1.02, 1.04], con: 1.18, sat: 1.42, vib: 0.20, fade: 0.0, fadeTint: [1, 0.95, 0.88], bleach: 0, shadow: [-0.04, 0.0, 0.08], high: [0.08, 0.03, 0.0], hue: 0, grain: 0.9 },
  'horror-green': { label: 'HORROR GREEN', temp: -0.22, tint: 0.36, lift: [0.0, 0.014, 0.0], gamma: [0.97, 1.03, 0.96], gain: [0.95, 1.06, 0.94], con: 1.22, sat: 0.86, vib: 0.04, fade: 0.05, fadeTint: [0.86, 1.0, 0.88], bleach: 0.08, shadow: [-0.06, 0.10, -0.02], high: [-0.04, 0.08, -0.02], hue: -0.03, grain: 1.25 },
  'pastel-dream': { label: 'PASTEL DREAM', temp: 0.10, tint: -0.05, lift: [0.055, 0.045, 0.062], gamma: [1.06, 1.05, 1.07], gain: [1.02, 1.0, 1.03], con: 0.88, sat: 0.86, vib: 0.10, fade: 0.28, fadeTint: [1.0, 0.93, 0.98], bleach: 0, shadow: [-0.03, 0.0, 0.07], high: [0.07, 0.035, 0.06], hue: 0, grain: 0.9 }
};
const GRADE_NAMES = ['natural', 'teal-orange', 'warm-golden', 'cold-noir', 'neon-cyber', 'gritty-bleach', 'retro-vhs', 'vivid-arcade', 'horror-green', 'pastel-dream'];
function cloneGrade(src) {
  return {
    temp: +src.temp || 0, tint: +src.tint || 0,
    lift: src.lift.slice(0, 3), gamma: src.gamma.slice(0, 3), gain: src.gain.slice(0, 3),
    con: src.con === undefined ? 1 : +src.con, sat: src.sat === undefined ? 1 : +src.sat, vib: src.vib === undefined ? 0 : +src.vib,
    fade: +src.fade || 0, fadeTint: (src.fadeTint || [1, 0.95, 0.88]).slice(0, 3), bleach: +src.bleach || 0,
    shadow: (src.shadow || [0, 0, 0]).slice(0, 3), high: (src.high || [0, 0, 0]).slice(0, 3),
    hue: +src.hue || 0, grain: src.grain === undefined ? 1 : +src.grain
  };
}
const RETRO = {
  preset: 'dither+retro', retro: 0.30, dither: true, posterize: true, levels: 0, pixelScale: 0,
  lens: 0.35, wobble: 0.35, rotate: 0.30, bloom: 1.0, volumetric: 1.0, fovKick: 1.0,
  grade: 'natural', gradeParams: cloneGrade(GRADE_PRESETS['natural']),
  // derived / runtime (underscore-prefixed)
  _fw: 1, _fh: 1, _lw: 1, _lh: 1, _pixelOn: false, _block: 1, _lowResScale: 1, _levels: 19,
  _ready: false, _pixelAvail: true, _bloomStyle: 'base',
  _reThemeK: null, _reThemeT: null
};
/* non-persisted dynamic post inputs:
   - __oneDither (0..1) is set by the final boss while a fight is active (strong ordered dither/posterize boost)
   - REALITY.ENGINE mode (meta.simDone && !meta.classicUI && ending != antivirus) adds subtle CA + softness/fuzz */
function oneDitherAmt() { try { const v = (typeof window !== 'undefined') ? window.__oneDither : 0; return (typeof v === 'number' && isFinite(v)) ? Math.max(0, Math.min(1, v)) : 0; } catch (e) { return 0; } }
function reThemeNow() {
  try {
    if (typeof window === 'undefined') return 0;
    const m = window.__casino && window.__casino.M && window.__casino.M.meta;
    if (m) return (m.simDone && !m.classicUI && m.ending !== 'antivirus') ? 1 : 0;
    if (window.__meta && typeof window.__meta.state === 'function') { const st = window.__meta.state(); return (st && st.reTheme) ? 1 : 0; }
  } catch (e) { }
  return 0;
}
function applyOneDitherUniforms(fu) {
  if (!fu) return;
  const od = oneDitherAmt();
  if (fu.uFightDither) fu.uFightDither.value = od;
  if (fu.uDither) fu.uDither.value = (RETRO.dither || od > 0.02) ? 1 : 0;
  if (fu.uPoster) fu.uPoster.value = (RETRO.posterize || od > 0.02) ? 1 : 0;
  if (fu.uLevels) {
    const baseLv = RETRO._levels;
    fu.uLevels.value = od > 0.02 ? Math.max(4, Math.round(baseLv + (Math.min(baseLv, 5) - baseLv) * Math.min(1, od) * 0.88)) : baseLv;
  }
}
/* apply persisted retro/dither/grade before the first frame (part_17 loads later and re-syncs from the same SET store) */
(function retroBootSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem('room3d-settings') || 'null');
    if (raw && typeof raw === 'object') {
      if (typeof raw.retro === 'number' && isFinite(raw.retro)) RETRO.retro = Math.max(0, Math.min(1, raw.retro));
      if (typeof raw.dither === 'boolean') RETRO.dither = raw.dither;
      if (typeof raw.grade === 'string' && GRADE_PRESETS[raw.grade]) { RETRO.grade = raw.grade; RETRO.gradeParams = cloneGrade(GRADE_PRESETS[raw.grade]); }
    }
  } catch (e) { }
})();
function retroBloomMul() { return Math.max(0, +RETRO.bloom || 0); }
function retroVolMul() { return Math.max(0, +RETRO.volumetric || 0); }
function retroSyncSet() {
  try {
    const st = window.__settings;
    if (st && st.SET && st.SET.v) { st.SET.v.retro = RETRO.retro; st.SET.v.dither = !!RETRO.dither; st.SET.v.grade = RETRO.grade; }
  } catch (e) { }
}
function gradeApplyVec(p, o, key, aliases, lo, hi) {
  let v = o[key];
  for (let i = 0; i < aliases.length; i++) if (v === undefined && o[aliases[i]] !== undefined) v = o[aliases[i]];
  if (v === undefined) return;
  if (!v || v.length < 3) return;
  p[key] = [Math.max(lo, Math.min(hi, +v[0] || 0)), Math.max(lo, Math.min(hi, +v[1] || 0)), Math.max(lo, Math.min(hi, +v[2] || 0))];
}
function gradeApplyNum(p, o, key, aliases, lo, hi) {
  let v = o[key];
  for (let i = 0; i < aliases.length; i++) if (v === undefined && o[aliases[i]] !== undefined) v = o[aliases[i]];
  if (v === undefined) return;
  v = +v; if (!isFinite(v)) return;
  p[key] = Math.max(lo, Math.min(hi, v));
}
function gradeApplyObj(p, o) {
  gradeApplyNum(p, o, 'temp', ['temperature'], -1, 1);
  gradeApplyNum(p, o, 'tint', ['tintAmt'], -1, 1);
  gradeApplyVec(p, o, 'lift', ['liftRGB'], -0.5, 0.5);
  gradeApplyVec(p, o, 'gamma', ['gammaRGB'], 0.2, 3);
  gradeApplyVec(p, o, 'gain', ['gainRGB'], 0.2, 3);
  gradeApplyNum(p, o, 'con', ['contrast'], 0.2, 3);
  gradeApplyNum(p, o, 'sat', ['saturation'], 0, 3);
  gradeApplyNum(p, o, 'vib', ['vibrance'], -1, 1);
  gradeApplyNum(p, o, 'fade', ['fadeAmt'], 0, 1);
  gradeApplyVec(p, o, 'fadeTint', ['fadeRGB'], 0, 2);
  gradeApplyNum(p, o, 'bleach', ['bleachBypass'], 0, 1);
  gradeApplyVec(p, o, 'shadow', ['shadowTint'], -0.8, 0.8);
  gradeApplyVec(p, o, 'high', ['highlightTint', 'highTint'], -0.8, 0.8);
  gradeApplyNum(p, o, 'hue', ['hueRotate'], -3.1416, 3.1416);
  gradeApplyNum(p, o, 'grain', ['grainMul'], 0, 3);
  return p;
}
function retroGradeKeys(o) {
  const keys = ['temp', 'temperature', 'tint', 'tintAmt', 'lift', 'liftRGB', 'gamma', 'gammaRGB', 'gain', 'gainRGB', 'con', 'contrast', 'sat', 'saturation', 'vib', 'vibrance', 'fade', 'fadeAmt', 'fadeTint', 'fadeRGB', 'bleach', 'bleachBypass', 'shadow', 'shadowTint', 'high', 'highlightTint', 'highTint', 'hue', 'hueRotate', 'grain', 'grainMul'];
  for (let i = 0; i < keys.length; i++) if (o[keys[i]] !== undefined) return true;
  return false;
}
/* setGrade(name | {name?, temp, tint, lift, gamma, gain, contrast, saturation, vibrance, fade, fadeTint, bleach, shadow, high, hue, grain}) */
function retroSetGrade(arg) {
  if (typeof arg === 'string') {
    const key = arg.toLowerCase();
    if (!GRADE_PRESETS[key]) return null;
    RETRO.grade = key;
    RETRO.gradeParams = cloneGrade(GRADE_PRESETS[key]);
  } else if (arg && typeof arg === 'object') {
    const nm = (typeof arg.name === 'string' ? arg.name : (typeof arg.preset === 'string' ? arg.preset : '')).toLowerCase();
    const hasKeys = retroGradeKeys(arg);
    if (nm) {
      if (GRADE_PRESETS[nm]) {
        RETRO.grade = nm;
        RETRO.gradeParams = cloneGrade(GRADE_PRESETS[nm]);
        if (hasKeys) { gradeApplyObj(RETRO.gradeParams, arg); RETRO.grade = 'custom'; }
      } else {
        if (hasKeys) { gradeApplyObj(RETRO.gradeParams, arg); RETRO.grade = nm; }
        else { RETRO.grade = nm; }
      }
    } else if (hasKeys) {
      gradeApplyObj(RETRO.gradeParams, arg);
      RETRO.grade = 'custom';
    }
  } else return null;
  applyRetroState();
  retroSyncSet();
  return RETRO.grade;
}
function retroApplyPreset(name) {
  const key = String(name || '').toLowerCase();
  const p = RETRO_PRESETS[key] || RETRO_PRESETS['dither+retro'];
  RETRO.retro = p.retro; RETRO.dither = p.dither; RETRO.posterize = p.posterize; RETRO.levels = p.levels; RETRO.pixelScale = p.pixelScale;
  RETRO.lens = p.lens; RETRO.wobble = p.wobble; RETRO.rotate = p.rotate; RETRO.bloom = p.bloom; RETRO.volumetric = p.volumetric; RETRO.fovKick = p.fovKick;
  RETRO.preset = RETRO_PRESETS[key] ? key : 'dither+retro';
  return !!RETRO_PRESETS[key];
}
if (typeof window !== 'undefined') {
  window.__retro = {
    presets: RETRO_PRESETS,
    grades: GRADE_PRESETS,
    gradeNames: () => GRADE_NAMES.slice(),
    get retro() { return RETRO.retro; }, get dither() { return RETRO.dither; }, get posterize() { return RETRO.posterize; },
    get lens() { return RETRO.lens; }, get wobble() { return RETRO.wobble; }, get rotate() { return RETRO.rotate; },
    get bloom() { return RETRO.bloom; }, get volumetric() { return RETRO.volumetric; }, get fovKick() { return RETRO.fovKick; },
    get grade() { return RETRO.grade; },
    state() {
      return {
        preset: RETRO.preset, retro: +RETRO.retro.toFixed(3), dither: !!RETRO.dither, posterize: !!RETRO.posterize,
        levels: RETRO._levels, levelsOverride: RETRO.levels, pixelScale: RETRO.pixelScale,
        pixelBlock: +RETRO._block.toFixed(3), lowResScale: +RETRO._lowResScale.toFixed(4),
        lowRes: [RETRO._lw, RETRO._lh], res: [RETRO._fw, RETRO._fh], pixelOn: !!RETRO._pixelOn,
        lens: RETRO.lens, wobble: RETRO.wobble, rotate: RETRO.rotate, bloom: RETRO.bloom, volumetric: RETRO.volumetric, fovKick: RETRO.fovKick,
        grade: RETRO.grade, gradeLabel: GRADE_PRESETS[RETRO.grade] ? GRADE_PRESETS[RETRO.grade].label : String(RETRO.grade).toUpperCase(),
        gradeParams: cloneGrade(RETRO.gradeParams), gradeNames: GRADE_NAMES.slice(),
        fightDither: +(oneDitherAmt()).toFixed(3), reTheme: +((RETRO._reThemeK == null ? reThemeNow() : RETRO._reThemeK)).toFixed(3),
        postOn: !!(POST.on && composer), postAvailable: !!POST.available,
        ultra: !!(window.__ultra && window.__ultra.on)
      };
    },
    set(o) {
      if (!o || typeof o !== 'object') return this.state();
      if (typeof o.preset === 'string') retroApplyPreset(o.preset);
      if (o.retro !== undefined) { const v = +o.retro; if (isFinite(v)) RETRO.retro = Math.max(0, Math.min(1, v)); }
      if (o.dither !== undefined) RETRO.dither = !!o.dither;
      if (o.posterize !== undefined) RETRO.posterize = !!o.posterize;
      if (o.levels !== undefined) { const v = Math.round(+o.levels || 0); RETRO.levels = Math.max(0, Math.min(64, v)); }
      if (o.pixelScale !== undefined) { const v = +o.pixelScale || 0; RETRO.pixelScale = Math.max(0, Math.min(1, v)); }
      if (o.lens !== undefined) RETRO.lens = Math.max(0, Math.min(2, +o.lens || 0));
      if (o.wobble !== undefined) RETRO.wobble = Math.max(0, Math.min(3, +o.wobble || 0));
      if (o.rotate !== undefined) RETRO.rotate = Math.max(0, Math.min(3, +o.rotate || 0));
      if (o.bloom !== undefined) RETRO.bloom = Math.max(0, Math.min(2.5, +o.bloom || 0));
      if (o.volumetric !== undefined) RETRO.volumetric = Math.max(0, Math.min(2.5, +o.volumetric || 0));
      if (o.fovKick !== undefined) RETRO.fovKick = Math.max(0, Math.min(2.5, +o.fovKick || 0));
      if (o.grade !== undefined) retroSetGrade(o.grade);
      applyRetroState();
      retroSyncSet();
      return this.state();
    },
    preset(name) {
      retroApplyPreset(name);
      applyRetroState(); retroSyncSet();
      return this.state();
    },
    setGrade(arg) { return retroSetGrade(arg); },
    gradePreset(name) { return retroSetGrade(name); },
    gradeParams() { return cloneGrade(RETRO.gradeParams); },
    profile() {
      const fu = finalPass && finalPass.uniforms;
      const gu = godPass && godPass.uniforms;
      const rc = (typeof window !== 'undefined' && window.__retroCam) ? window.__retroCam : null;
      return {
        retro: +RETRO.retro.toFixed(3), dither: !!RETRO.dither, posterize: !!RETRO.posterize,
        pixelOn: !!RETRO._pixelOn, pixelBlock: +RETRO._block.toFixed(3), lowRes: [RETRO._lw, RETRO._lh], res: [RETRO._fw, RETRO._fh],
        levels: RETRO._levels, retroPassEnabled: !!(retroPass && retroPass.enabled), fxaaEnabled: !!(fxaaPass && fxaaPass.enabled),
        target: retroRT ? [retroRT.width, retroRT.height] : null,
        uniforms: fu ? {
          uDither: fu.uDither.value, uPoster: fu.uPoster.value, uLevels: fu.uLevels.value, uLens: fu.uLens.value, uRetroCA: fu.uRetroCA.value,
          uWobble: fu.uWobble.value, uRotate: fu.uRotate.value, uShift: [fu.uShift.value.x, fu.uShift.value.y], uRetroVig: fu.uRetroVig.value,
          uPixelOn: fu.uPixelOn.value, uLowRes: [fu.uLowRes.value.x, fu.uLowRes.value.y], uDitherRes: [fu.uDitherRes.value.x, fu.uDitherRes.value.y],
          uReTheme: fu.uReTheme ? fu.uReTheme.value : 0, uFightDither: fu.uFightDither ? fu.uFightDither.value : 0
        } : null,
        bloom: bloomPass ? { enabled: !!bloomPass.enabled, strength: +bloomPass.strength.toFixed(3), radius: +bloomPass.radius.toFixed(3), threshold: +bloomPass.threshold.toFixed(3) } : null,
        god: gu ? { enabled: !!(godPass && godPass.enabled), intensity: +gu.uIntensity.value.toFixed(3), intensity2: +gu.uIntensity2.value.toFixed(3), vol: gu.uVol.value, light: [+gu.uLight.value.x.toFixed(3), +gu.uLight.value.y.toFixed(3)] } : null,
        grade: RETRO.grade, gradeParams: cloneGrade(RETRO.gradeParams),
        fov: rc ? { kick: +(rc.kick || 0).toFixed(2), move: +(rc.move || 0).toFixed(2), sprint: +(rc.sprint || 0).toFixed(2), turn: +(rc.turn || 0).toFixed(2), fov: +(rc.fov || 0).toFixed(2) } : null,
        postOn: !!(POST.on && composer)
      };
    }
  };
}

/* --- screen-space light rays (god rays): multi-light soft occlusion-aware radial scattering of HDR/bright sources --- */
const GodRaysShader = {
  uniforms: {
    tDiffuse: { value: null },
    uLight: { value: new THREE.Vector2(0.5, 0.5) }, uLight2: { value: new THREE.Vector2(0.5, 0.5) },
    uIntensity: { value: 0 }, uIntensity2: { value: 0 },
    uDecay: { value: 0.945 }, uDensity: { value: 0.84 }, uThreshold: { value: 0.42 },
    uTint: { value: new THREE.Color(1.0, 0.94, 0.84) }, uTint2: { value: new THREE.Color(1.0, 0.92, 0.80) },
    uVol: { value: 1 }, uHaze: { value: 0.30 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uLight, uLight2;
    uniform float uIntensity, uIntensity2, uDecay, uDensity, uThreshold, uVol, uHaze;
    uniform vec3 uTint, uTint2;
    varying vec2 vUv;
    const vec3 RAY_LUMA = vec3(0.2126, 0.7152, 0.0722);
    // occlusion probe: sample a tiny 5-tap ring around the projected source; if a wall blocks the window (dark) the rays fade
    float sourceVis(vec2 p, float occl) {
      if (occl <= 0.5) return 1.0;
      vec2 q = clamp(p, 0.0, 1.0);
      float sum = dot(max(texture2D(tDiffuse, q).rgb, 0.0), RAY_LUMA);
      sum += dot(max(texture2D(tDiffuse, clamp(q + vec2(0.016, 0.0), 0.0, 1.0)).rgb, 0.0), RAY_LUMA);
      sum += dot(max(texture2D(tDiffuse, clamp(q - vec2(0.016, 0.0), 0.0, 1.0)).rgb, 0.0), RAY_LUMA);
      sum += dot(max(texture2D(tDiffuse, clamp(q + vec2(0.0, 0.016), 0.0, 1.0)).rgb, 0.0), RAY_LUMA);
      sum += dot(max(texture2D(tDiffuse, clamp(q - vec2(0.0, 0.016), 0.0, 1.0)).rgb, 0.0), RAY_LUMA);
      return smoothstep(0.08, 0.30, sum / 5.0);
    }
    vec3 castRays(vec2 lightPos, float intensity, vec3 tint, vec2 uv, float occl) {
      if (intensity <= 0.002) return vec3(0.0);
      float vis = sourceVis(lightPos, occl);
      if (vis <= 0.001) return vec3(0.0);
      vec2 delta = (uv - lightPos) * uDensity / 32.0;
      vec2 suv = uv; float illum = 1.0; vec3 acc = vec3(0.0);
      for (int i = 0; i < 32; i++) {
        suv -= delta;
        vec3 s = max(texture2D(tDiffuse, clamp(suv, 0.0, 1.0)).rgb, 0.0);
        float l = dot(s, RAY_LUMA);
        float m = smoothstep(uThreshold, uThreshold + 0.42, l);
        acc += s * m * illum;
        illum *= uDecay;
      }
      acc /= 32.0;
      // soft volumetric halo around the source (depth-less haze scattering)
      vec2 hd = (uv - lightPos) * vec2(1.55, 1.0);
      float halo = exp(-dot(hd, hd) * 11.0) * uHaze;
      return (acc * 0.86 + tint * halo * 0.07) * tint * intensity * vis;
    }
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 col = max(base.rgb, 0.0);
      if (uVol > 0.001) {
        vec3 add = castRays(uLight, uIntensity, uTint, vUv, 1.0) + castRays(uLight2, uIntensity2, uTint2, vUv, 1.0);
        if (uIntensity <= 0.002 && uIntensity2 <= 0.002) {
          // no window source on screen (SIM / boss / colosseum / other rooms): find the brightest HDR/neon cell and scatter from it
          vec2 bestP = vec2(0.5, 0.6); float bestL = 0.0, bestKey = 0.0; vec3 bestC = vec3(1.0);
          for (int gy = 0; gy < 5; gy++) {
            for (int gx = 0; gx < 8; gx++) {
              vec2 p = (vec2(float(gx), float(gy)) + 0.5) / vec2(8.0, 5.0);
              vec3 c = max(texture2D(tDiffuse, p).rgb, 0.0);
              float l = dot(c, RAY_LUMA);
              float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
              float k = max(l, max((mx - mn) * 0.95, mx * 0.70));
              if (k > bestKey) { bestKey = k; bestL = l; bestP = p; bestC = c; }
            }
          }
          if (bestKey > 0.92) {
            float autoI = clamp((bestKey - 0.92) * 0.34, 0.0, 0.55);
            vec3 tintA = mix(vec3(1.0, 0.95, 0.88), bestC / max(max(bestC.r, max(bestC.g, bestC.b)), 0.001), 0.55);
            add += castRays(bestP, autoI, tintA, vUv, 0.0);
          }
        }
        col += add * uVol;
      }
      gl_FragColor = vec4(col, 1.0);
    }`
};

/* --- FXAA 3.11 (compact) to clean up thin geometry edges --- */
const FXAAShader = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; varying vec2 vUv;
    void main(){
      vec2 px = 1.0 / uRes;
      vec3 rgbNW = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * px).rgb;
      vec3 rgbNE = texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * px).rgb;
      vec3 rgbSW = texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * px).rgb;
      vec3 rgbSE = texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * px).rgb;
      vec3 rgbM = texture2D(tDiffuse, vUv).rgb;
      vec3 luma = vec3(0.299, 0.587, 0.114);
      float lNW = dot(rgbNW, luma), lNE = dot(rgbNE, luma), lSW = dot(rgbSW, luma), lSE = dot(rgbSE, luma), lM = dot(rgbM, luma);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
      float dirReduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
      float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
      dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * px;
      vec3 rgbA = 0.5 * (texture2D(tDiffuse, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
      vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tDiffuse, vUv + dir * -0.5).rgb + texture2D(tDiffuse, vUv + dir * 0.5).rgb);
      float lB = dot(rgbB, luma);
      gl_FragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
    }`
};

/* --- gameplay screen FX pulses (combat hits, damage/low-health, landings, pickups, level-ups): driven by hooks in
   part_10/20/21/26 and applied as extra uniforms in the final pass (or a cheap DOM vignette/glow fallback when post is off).
   All pulses decay and default to 0 — the base colour grade / bloom / vignette above are untouched. --- */
const SCREENFX = {
  hit: 0, hurt: 0, low: 0, pickup: 0, level: 0, land: 0, glitch: 0, ca: 0, vig: 0, zoom: 0, flash: 0,
  prevHf: 0, lastMs: 0, elVig: null, elGlow: null, opV: -1, opG: -1
};
function screenFxPulse(kind, amt) {
  const a = (amt === undefined ? 1 : Math.max(0, Math.min(2, +amt || 0)));
  if (!(a > 0)) return 0;
  if (kind === 'hit') {
    SCREENFX.hit = Math.max(SCREENFX.hit, a);
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.0014 * a);
    SCREENFX.zoom = Math.min(0.035, Math.max(SCREENFX.zoom, 0.009 * a));
    SCREENFX.vig = Math.max(SCREENFX.vig, 0.10 * a);
  } else if (kind === 'heavy') {
    SCREENFX.hit = Math.max(SCREENFX.hit, a);
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.0034 * a);
    SCREENFX.zoom = Math.min(0.05, Math.max(SCREENFX.zoom, 0.017 * a));
    SCREENFX.vig = Math.max(SCREENFX.vig, 0.18 * a);
    SCREENFX.glitch = Math.max(SCREENFX.glitch, 0.85 * a);
  } else if (kind === 'hurt') {
    SCREENFX.hurt = Math.max(SCREENFX.hurt, 0.8 * a);
    SCREENFX.vig = Math.max(SCREENFX.vig, 0.14 * a);
    SCREENFX.glitch = Math.max(SCREENFX.glitch, 0.35 * a);
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.0018 * a);
  } else if (kind === 'land') {
    SCREENFX.land = Math.max(SCREENFX.land, 0.55 * a);
    SCREENFX.zoom = Math.min(0.04, Math.max(SCREENFX.zoom, 0.006 * a));
    SCREENFX.vig = Math.max(SCREENFX.vig, 0.10 * a);
  } else if (kind === 'pickup') {
    SCREENFX.pickup = Math.max(SCREENFX.pickup, 0.85 * a);
    SCREENFX.flash = Math.max(SCREENFX.flash, 0.34 * a);
    SCREENFX.zoom = Math.min(0.03, Math.max(SCREENFX.zoom, 0.004 * a));
  } else if (kind === 'level') {
    SCREENFX.level = Math.max(SCREENFX.level, a);
    SCREENFX.flash = Math.max(SCREENFX.flash, 0.52 * a);
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.0014 * a);
    SCREENFX.zoom = Math.min(0.04, Math.max(SCREENFX.zoom, 0.010 * a));
  } else if (kind === 'glitch') {
    SCREENFX.glitch = Math.max(SCREENFX.glitch, 0.8 * a);
  } else if (kind === 'ca') {
    SCREENFX.ca = Math.max(SCREENFX.ca, 0.002 * a);
  } else if (kind === 'flash') {
    SCREENFX.flash = Math.max(SCREENFX.flash, 0.4 * a);
  }
  return a;
}
function screenFxState() {
  return {
    hit: +SCREENFX.hit.toFixed(3), hurt: +SCREENFX.hurt.toFixed(3), low: +SCREENFX.low.toFixed(3),
    pickup: +SCREENFX.pickup.toFixed(3), level: +SCREENFX.level.toFixed(3), land: +SCREENFX.land.toFixed(3),
    glitch: +SCREENFX.glitch.toFixed(3), ca: +SCREENFX.ca.toFixed(5), vig: +SCREENFX.vig.toFixed(3),
    zoom: +SCREENFX.zoom.toFixed(4), flash: +SCREENFX.flash.toFixed(3)
  };
}
function screenFxReset() {
  SCREENFX.hit = SCREENFX.hurt = SCREENFX.low = SCREENFX.pickup = SCREENFX.level = SCREENFX.land = 0;
  SCREENFX.glitch = SCREENFX.ca = SCREENFX.vig = SCREENFX.zoom = SCREENFX.flash = 0;
  SCREENFX.prevHf = 0;
  return screenFxState();
}
const screenFxExp = Math.exp;
function screenFxTick() {
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  let dt = (now - (SCREENFX.lastMs || now)) / 1000;
  SCREENFX.lastMs = now;
  if (!(dt > 0)) dt = 0; else if (dt > 0.08) dt = 0.08;
  let lowT = 0;
  try {
    if (typeof FIGHT !== 'undefined' && FIGHT && (typeof playing === 'undefined' || playing)) {
      const hf = FIGHT.hitFlash || 0;
      if (hf > SCREENFX.prevHf + 0.35) screenFxPulse('hurt', hf > 0.8 ? 0.85 : 0.45);
      SCREENFX.prevHf = hf;
      const SS = (typeof window !== 'undefined' && window.__sim && window.__sim.S) ? window.__sim.S : null;
      const simOn = !!(SS && SS.phase && SS.phase !== 'off');
      if (!simOn && !FIGHT.dead && FIGHT.hp > 0 && typeof maxHpVal === 'function') {
        const mhp = maxHpVal() || 1, frac = FIGHT.hp / mhp;
        if (frac < 0.3) {
          const sev = Math.min(1, (0.3 - frac) / 0.24);
          lowT = sev * (0.55 + 0.45 * Math.sin((typeof totalT === 'number' ? totalT : now * 0.001) * 4.2));
          if (lowT < 0) lowT = 0;
        }
      }
    } else { SCREENFX.prevHf = 0; }
  } catch (e) { }
  // exponential decays
  SCREENFX.hit *= screenFxExp(-dt * 9.0); if (SCREENFX.hit < 0.003) SCREENFX.hit = 0;
  SCREENFX.ca *= screenFxExp(-dt * 8.5); if (SCREENFX.ca < 0.00002) SCREENFX.ca = 0;
  SCREENFX.zoom *= screenFxExp(-dt * 11.0); if (SCREENFX.zoom < 0.0001) SCREENFX.zoom = 0;
  SCREENFX.vig *= screenFxExp(-dt * 6.5); if (SCREENFX.vig < 0.002) SCREENFX.vig = 0;
  SCREENFX.hurt *= screenFxExp(-dt * 4.0); if (SCREENFX.hurt < 0.004) SCREENFX.hurt = 0;
  SCREENFX.land *= screenFxExp(-dt * 7.0); if (SCREENFX.land < 0.004) SCREENFX.land = 0;
  SCREENFX.pickup *= screenFxExp(-dt * 5.0); if (SCREENFX.pickup < 0.004) SCREENFX.pickup = 0;
  SCREENFX.level *= screenFxExp(-dt * 3.0); if (SCREENFX.level < 0.004) SCREENFX.level = 0;
  SCREENFX.flash *= screenFxExp(-dt * 5.5); if (SCREENFX.flash < 0.003) SCREENFX.flash = 0;
  SCREENFX.glitch *= screenFxExp(-dt * 10.0); if (SCREENFX.glitch < 0.004) SCREENFX.glitch = 0;
  if (lowT > SCREENFX.low) SCREENFX.low += (lowT - SCREENFX.low) * (1 - screenFxExp(-dt * 9.0));
  else SCREENFX.low += (lowT - SCREENFX.low) * (1 - screenFxExp(-dt * 4.0));
  if (SCREENFX.low < 0.002 && lowT === 0) SCREENFX.low = 0;
  // final pass uniforms (only touch when the pass exists; defaults stay untouched otherwise)
  if (finalPass && finalPass.uniforms && finalPass.uniforms.uFxCA) {
    const u = finalPass.uniforms;
    u.uFxCA.value = SCREENFX.ca;
    u.uFxZoom.value = SCREENFX.zoom;
    u.uFxVig.value = SCREENFX.vig + SCREENFX.land * 0.30;
    u.uFxHurt.value = Math.max(SCREENFX.hurt, SCREENFX.low * 0.85);
    u.uFxFlash.value = SCREENFX.flash + SCREENFX.pickup * 0.20 + SCREENFX.level * 0.28;
    u.uFxGlitch.value = SCREENFX.glitch;
    u.uFxPulse.value = SCREENFX.hit;
  }
  // cheap DOM vignette/glow fallback when the post chain is off (low quality / mobile / unsupported)
  const postOn = POST.on && !!composer;
  if (!postOn && typeof document !== 'undefined' && document.body) {
    let ev = SCREENFX.elVig, eg = SCREENFX.elGlow;
    if (!ev) {
      try {
        ev = document.createElement('div'); ev.id = 'fxvig';
        ev.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:61;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(150,12,6,0) 40%,rgba(160,16,8,.62) 100%)';
        document.body.appendChild(ev);
        eg = document.createElement('div'); eg.id = 'fxglow';
        eg.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:60;opacity:0;background:radial-gradient(ellipse at 50% 55%,rgba(255,222,150,.36) 0%,rgba(255,190,90,.10) 46%,rgba(255,190,90,0) 78%)';
        document.body.appendChild(eg);
        SCREENFX.elVig = ev; SCREENFX.elGlow = eg;
      } catch (e) { ev = null; eg = null; }
    }
    if (ev && eg) {
      const vo = Math.min(0.85, Math.max(SCREENFX.hurt, SCREENFX.low * 0.8) * 0.52 + SCREENFX.land * 0.32 + SCREENFX.vig * 0.5);
      const go = Math.min(0.7, SCREENFX.flash * 0.5 + SCREENFX.level * 0.22 + SCREENFX.pickup * 0.20);
      if (Math.abs(vo - SCREENFX.opV) > 0.004) { SCREENFX.opV = vo; ev.style.opacity = vo.toFixed(3); }
      if (Math.abs(go - SCREENFX.opG) > 0.004) { SCREENFX.opG = go; eg.style.opacity = go.toFixed(3); }
    }
  } else if (SCREENFX.opV > 0 || SCREENFX.opG > 0) {
    if (SCREENFX.elVig) SCREENFX.elVig.style.opacity = '0';
    if (SCREENFX.elGlow) SCREENFX.elGlow.style.opacity = '0';
    SCREENFX.opV = 0; SCREENFX.opG = 0;
  }
}

/* --- custom final pass: low-res nearest upsample, lens/CA/wobble/rotation, ACES tone map (single pass), grade,
   ordered dither + posterization, vignette, grain and the gameplay FX pulses --- */
const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uGrain: { value: 0.0026 }, uVig: { value: 0.24 }, uCA: { value: 0.00045 }, uSat: { value: 1.08 }, uVib: { value: 0.12 }, uCon: { value: 1.10 }, uExp: { value: 1.0 }, uSharp: { value: 0.22 }, uSatMul: { value: 1 },
    uFxCA: { value: 0 }, uFxZoom: { value: 0 }, uFxVig: { value: 0 }, uFxHurt: { value: 0 }, uFxFlash: { value: 0 }, uFxGlitch: { value: 0 }, uFxPulse: { value: 0 },
    uReTheme: { value: 0 }, uFightDither: { value: 0 },
    // retro stack (all zero/off defaults keep the clean grade if the retro pass is disabled)
    uPixelOn: { value: 0 }, uLowRes: { value: new THREE.Vector2(1, 1) }, uDitherRes: { value: new THREE.Vector2(1, 1) },
    uDither: { value: 0 }, uPoster: { value: 0 }, uLevels: { value: 19 }, uRetro: { value: 0 },
    uLens: { value: 0 }, uRetroCA: { value: 0 }, uWobble: { value: 0 }, uRotate: { value: 0 }, uShift: { value: new THREE.Vector2(0, 0) }, uRetroVig: { value: 0 },
    // color-grade parameter set (identity defaults = 'natural' preset; layered on top of uSat/uCon/uExp so stage/settings tweaks keep working)
    uGTemp: { value: 0 }, uGTintAmt: { value: 0 }, uGGain: { value: new THREE.Vector3(1, 1, 1) }, uGLift: { value: new THREE.Vector3(0, 0, 0) }, uGGamma: { value: new THREE.Vector3(1, 1, 1) },
    uGCon: { value: 1 }, uGSat: { value: 1 }, uGVib: { value: 0 }, uGFade: { value: 0 }, uGFadeTint: { value: new THREE.Vector3(1, 0.95, 0.88) },
    uGBleach: { value: 0 }, uGShadow: { value: new THREE.Vector3(0, 0, 0) }, uGHigh: { value: new THREE.Vector3(0, 0, 0) }, uGHue: { value: 0 }, uGGrain: { value: 1 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime, uGrain, uVig, uCA, uSat, uVib, uCon, uExp, uSharp, uSatMul;
    uniform float uFxCA, uFxZoom, uFxVig, uFxHurt, uFxFlash, uFxGlitch, uFxPulse, uReTheme, uFightDither;
    uniform float uPixelOn, uDither, uPoster, uLevels, uRetro, uLens, uRetroCA, uWobble, uRotate, uRetroVig;
    uniform vec2 uRes, uLowRes, uDitherRes, uShift;
    uniform float uGTemp, uGTintAmt, uGCon, uGSat, uGVib, uGFade, uGBleach, uGHue, uGGrain;
    uniform vec3 uGGain, uGLift, uGGamma, uGFadeTint, uGShadow, uGHigh;
    varying vec2 vUv;
    vec3 acesFilmic(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 lin2srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    // 4x4 ordered Bayer threshold (0..15/16), symmetric mid-point remap to [-0.46875, 0.46875]
    float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
    float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
    float bayerM(vec2 p){ return (bayer4(p) * 16.0 + 0.5) / 16.0 - 0.5; }
    vec3 samplePost(vec2 uv){
      vec2 p = clamp(uv, 0.0, 1.0);
      if (uPixelOn > 0.5) {
        vec2 cell = min(floor(p * uLowRes), uLowRes - 1.0);
        p = (cell + 0.5) / uLowRes;
      }
      return texture2D(tDiffuse, p).rgb;
    }
    void main(){
      vec2 uv = vUv;
      if (uFxZoom != 0.0) uv = (uv - 0.5) / (1.0 + uFxZoom) + 0.5;
      float gseed = floor(uTime * 22.0);
      if (uFxGlitch > 0.001) {
        float band = floor(uv.y * 54.0);
        float gr = hash(vec2(band, gseed));
        float tear = step(0.90, gr) * (gr - 0.90) * 10.0;
        uv.x += (tear * 0.032 + (hash(vec2(band + 7.0, gseed + 3.0)) - 0.5) * 0.010) * uFxGlitch;
      }
      vec2 sd = uv - 0.5;
      // --- retro lens: subtle barrel distortion + aspect-correct rotational shift + handheld shift (2.5% overscan hides edges) ---
      float aspect = uRes.x / max(1.0, uRes.y);
      float r2n = dot(sd, sd) * 2.0;
      float lensK = uLens * 0.22;
      vec2 dl = sd * ((1.0 + lensK * r2n) / (1.0 + lensK * 1.30));
      dl.x *= aspect;
      float cr = cos(uRotate), srr = sin(uRotate);
      dl = vec2(dl.x * cr - dl.y * srr, dl.x * srr + dl.y * cr);
      dl.x /= aspect;
      uv = 0.5 + dl * 0.972 + uShift;
      // --- screen wobble: low-amplitude time UV wave + scanline jitter (retro amount, movement, hit & glitch driven) ---
      float wob = uWobble;
      if (wob > 0.0005) {
        vec2 wuv = clamp(uv, 0.0, 1.0);
        // toned-down heat-haze: roughly half the old amplitude so text/edges stay readable during movement and hits
        uv.x += (sin(wuv.y * 19.0 + uTime * 2.6) * 0.0014 + sin(wuv.y * 47.0 - uTime * 6.3) * 0.0005) * wob;
        uv.y += (sin(wuv.x * 15.0 + uTime * 2.1) * 0.0011 + sin(wuv.x * 37.0 + uTime * 4.7) * 0.00035) * wob;
        float slj = hash(vec2(floor(wuv.y * 220.0), floor(uTime * 20.0))) - 0.5;
        uv.x += slj * 0.0011 * wob;
      }
      uv = clamp(uv, 0.0, 1.0);
      float r2 = dot(sd, sd);
      float ca = (uCA + uFxCA + uRetroCA + uReTheme * 0.0014) * (0.35 + r2 * 2.5);
      vec3 col;
      col.r = samplePost(uv + sd * ca).r;
      col.g = samplePost(uv).g;
      col.b = samplePost(uv - sd * ca).b;
      // REALITY.ENGINE mode: very slight softness / fuzz in the final grade (classic UI stays crisp)
      if (uReTheme > 0.001) {
        vec2 bpx = 1.0 / uRes;
        vec3 blur4 = (samplePost(uv + vec2(bpx.x * 1.4, 0.0)) + samplePost(uv - vec2(bpx.x * 1.4, 0.0)) + samplePost(uv + vec2(0.0, bpx.y * 1.4)) + samplePost(uv - vec2(0.0, bpx.y * 1.4))) * 0.25;
        col = mix(col, mix(col, blur4, 0.55), clamp(uReTheme * 0.46, 0.0, 0.46));
      }
      // subtle unsharp mask before tone mapping on the clean (non-pixelated) path
      if (uPixelOn < 0.5) {
        vec2 px = 1.0 / uRes;
        vec3 nb = (samplePost(uv + vec2(px.x, 0.0)) + samplePost(uv - vec2(px.x, 0.0)) + samplePost(uv + vec2(0.0, px.y)) + samplePost(uv - vec2(0.0, px.y))) * 0.25;
        col = max(col, 0.0); col += (col - nb) * uSharp;
      }
      col = acesFilmic(max(col, 0.0) * uExp);
      col = lin2srgb(col);
      col = clamp(col, 0.0, 1.0);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // split tone: slate-blue shadows lifted cool, warm-amber highlights
      float sh = 1.0 - smoothstep(0.0, 0.42, l);
      float hi = smoothstep(0.56, 1.0, l);
      col = mix(col, col * vec3(0.86, 0.95, 1.13), sh * 0.24);
      col += vec3(0.004, 0.007, 0.014) * sh;
      col = mix(col, col * vec3(1.09, 1.02, 0.89), hi * 0.16);
      col = clamp(col, 0.0, 1.0);
      // --- color-grade parameter set (identity = natural): temp/tint, shadow/highlight tints, hue, lift/gamma/gain ---
      col.r *= 1.0 + uGTemp * 0.14 - uGTintAmt * 0.05;
      col.b *= 1.0 - uGTemp * 0.14 - uGTintAmt * 0.05;
      col.g *= 1.0 + uGTintAmt * 0.10;
      float gl = dot(clamp(col, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722));
      float gsh = 1.0 - smoothstep(0.0, 0.45, gl);
      float ghi = smoothstep(0.50, 1.0, gl);
      col *= mix(vec3(1.0), 1.0 + uGShadow, gsh);
      col *= mix(vec3(1.0), 1.0 + uGHigh, ghi);
      if (abs(uGHue) > 0.0005) {
        const vec3 hk = vec3(0.57735027);
        float hc = cos(uGHue), hs = sin(uGHue);
        col = col * hc + cross(hk, col) * hs + hk * dot(hk, col) * (1.0 - hc);
      }
      col = clamp(col * (uGGain - uGLift) + uGLift, 0.0, 1.0);
      col = pow(max(col, vec3(0.00001)), vec3(1.0) / max(uGGamma, vec3(0.05)));
      // vibrance: lifts muted colours more than already-saturated ones (keeps skin/wood rich, walls neutral)
      float mx = max(col.r, max(col.g, col.b));
      float mn = min(col.r, min(col.g, col.b));
      float sat = max(0.0, uSat * uGSat + (uVib + uGVib) * (1.0 - smoothstep(0.0, 0.55, mx - mn)));
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l2), col, sat);
      // global saturation multiplier (post-SIM world desaturation / ending effects)
      if (uSatMul < 0.999) { float lm = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(vec3(lm), col, max(0.0, uSatMul)); }
      // filmic S-curve contrast around mid-grey
      col = clamp((col - 0.5) * (uCon * uGCon) + 0.5, 0.0, 1.0);
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.20);
      // faded print / lifted blacks tint + bleach bypass (luma mix with extra contrast)
      if (uGFade > 0.0005) col = mix(col, col * 0.80 + uGFadeTint * 0.14, clamp(uGFade, 0.0, 1.0));
      if (uGBleach > 0.0005) {
        float bl = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 bc = mix(col, vec3(bl), 0.62);
        bc = clamp((bc - 0.5) * 1.42 + 0.5, 0.0, 1.0);
        col = mix(col, bc, clamp(uGBleach, 0.0, 1.0));
      }
      col = clamp(col, 0.0, 1.0);
      // gentle cool black lift so deeper contrast keeps shadow detail
      col = col * 0.985 + vec3(0.005, 0.007, 0.012);
      float v = smoothstep(0.96, 0.24, sqrt(r2) * 1.28);
      col *= mix(1.0 - min(0.95, uVig + uRetroVig), 1.0, v);
      // --- gameplay FX pulses (zero by default, transient only) ---
      if (uFxVig > 0.0001) col *= mix(clamp(1.0 - uFxVig, 0.0, 1.0), 1.0, v);
      if (uFxHurt > 0.0001) {
        float edge = smoothstep(0.18, 0.72, sqrt(r2) * 1.32);
        col = mix(col, col * vec3(0.62, 0.20, 0.16) + vec3(0.05, 0.0, 0.0), edge * uFxHurt * 0.85);
      }
      if (uFxFlash > 0.0001) {
        float fc = pow(1.0 - clamp(sqrt(r2) * 1.22, 0.0, 1.0), 2.0);
        col += vec3(1.0, 0.86, 0.56) * uFxFlash * (0.035 + 0.20 * fc);
      }
      if (uFxGlitch > 0.001) {
        float sl = step(0.92, hash(vec2(floor(uv.y * uRes.y * 0.25), gseed)));
        col *= 1.0 - 0.10 * uFxGlitch * sl;
        col.r += 0.05 * uFxGlitch * (0.5 + 0.5 * sin(uTime * 90.0 + uv.y * 40.0));
      }
      if (uFxPulse > 0.0001) {
        float pe = smoothstep(0.34, 0.78, sqrt(r2) * 1.35);
        col += vec3(0.55, 0.50, 0.42) * uFxPulse * pe * 0.20;
      }
      // --- retro dither + posterization (display space, quantized on the low-res pixel grid; boss fight boost via uFightDither) ---
      if (uDither > 0.5 || uPoster > 0.5 || uFightDither > 0.01) {
        vec2 dcell = floor(vUv * uDitherRes);
        float bth = bayerM(dcell);
        vec3 q = clamp(col, 0.0, 1.0);
        if (uPoster > 0.5) {
          float lv = max(2.0, uLevels);
          float dth = (uDither > 0.5 || uFightDither > 0.01) ? bth * (0.82 + 0.65 * uFightDither) : 0.0;
          q = clamp(floor(q * (lv - 1.0) + 0.5 + dth), 0.0, lv - 1.0) / (lv - 1.0);
        } else if (uDither > 0.5 || uFightDither > 0.01) {
          q = clamp(q + bth * (1.0 + 2.4 * uFightDither) / 180.0, 0.0, 1.0);
        }
        col = q;
      }
      float g = hash(floor(vUv * uDitherRes) + fract(uTime * 7.3) * 91.7) - 0.5;
      col += g * uGrain * uGGrain * (0.4 + 0.6 * (1.0 - l));
      col += (hash(floor(vUv * uDitherRes) + 41.7) - 0.5) * 0.026 * uFightDither;
      col += (hash(floor(vUv * uRes) + 17.3 + fract(uTime * 5.1) * 37.1) - 0.5) * 0.020 * uReTheme;
      col += (hash(vec2(floor(vUv.y * 180.0), floor(uTime * 24.0))) - 0.5) * 0.008 * uReTheme;
      col += (hash(floor(vUv * uRes) + 17.3) - 0.5) / 255.0;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`
};

/* --- low-res pixelation pass: downsample the composed HDR image into a small target, nearest-upsampled by the final pass --- */
const RetroDownShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0); }`
};
class RetroDownPass extends THREE.Pass {
  constructor() {
    super();
    this.needsSwap = false;
    this.material = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: RetroDownShader.vertexShader, fragmentShader: RetroDownShader.fragmentShader,
      depthTest: false, depthWrite: false
    });
    this.fsQuad = new THREE.FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    if (!retroRT || !this.enabled) return;
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(retroRT);
    this.fsQuad.render(renderer);
  }
  dispose() { try { this.material.dispose(); this.fsQuad.dispose(); } catch (e) { } }
}
if (typeof window !== 'undefined') {
  window.__screenFx = { pulse: screenFxPulse, state: screenFxState, reset: screenFxReset, S: SCREENFX };
}

/* --- viewmodel pass: draws the first-person arms/weapon cleanly AFTER SSAO so they never sample background depth --- */
const vmScene = new THREE.Scene();
vmScene.matrixAutoUpdate = false;
vmScene.add(new THREE.HemisphereLight(0xfff2e6, 0x2a2630, 0.45));
{ const k = new THREE.DirectionalLight(0xfff0e0, 0.68); k.position.set(0.5, 1.2, 0.9); vmScene.add(k); }
{ const f = new THREE.DirectionalLight(0xbcd0ff, 0.18); f.position.set(-0.8, 0.4, 0.6); vmScene.add(f); }
let vmReady = false;
class ViewmodelPass extends THREE.Pass {
  constructor() { super(); this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) {
    if (!vmReady) return;
    const oldAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clearDepth();
    vmScene.matrix.copy(camera.matrixWorld); vmScene.matrixWorldNeedsUpdate = true;
    renderer.render(vmScene, camera);
    renderer.autoClear = oldAuto;
  }
}

/* ================= MSAA + SSAO PLANS =================
   WebGL2 multisampled render targets (three r147 `samples` option) scale with the quality level:
   desktop 7+ = 4x, desktop 5-6 = 2x, mobile = 2x max, post-off levels = 0 (the canvas itself is antialias:true).
   The scene renders into a multisampled target (SSAO beauty RT when AO is on, the composer buffers when it is off);
   three resolves it at the end of render(). FXAA stays as the cheap final pass for residual specular/shader aliasing. */
const MSAA = { samples: 0, max: 0, cap: 4 };
(function msaaInit() {
  try {
    if (!renderer.capabilities.isWebGL2) { MSAA.max = 0; return; }
    const gl = renderer.getContext();
    const hw = Number(gl.getParameter(gl.MAX_SAMPLES) || renderer.capabilities.maxSamples || 0);
    MSAA.max = Math.min(MSAA.cap, hw | 0);
  } catch (e) { MSAA.max = 0; }
})();
function qlevelSamples(level) {
  if (!POST.available || MSAA.max <= 0) return 0;
  const on = level >= (IS_MOBILE ? 6 : 5);
  if (!on) return 0;
  const want = IS_MOBILE ? 2 : (level >= 7 ? 4 : 2);
  return Math.min(want, MSAA.max);
}
/* selective bloom tiers: the bright-pass is upgraded (installSelectiveBloom) to extract HDR highlights (luma > threshold),
   saturated neon colors (chroma / max-channel key) with a soft knee, so LED strip, lamps, casino neon signs, energy/muzzle FX
   and weapon glow bloom richly while lit walls/skin (low luma + chroma below the knee) stay clean. Strength/radius tuned for the
   HDR linear buffer; __retro.set({bloom}) multiplies strength on top of these. */
const BLOOM_PLAN = {
  base: { strength: 0.27, radius: 0.52, threshold: 1.16 },
  ultra: { strength: 0.34, radius: 0.58, threshold: 1.10 }
};
/* SSAO tiers: cheap half-res AO at desktop 6-7 (default auto), full-res stronger AO at 8+, ULTRA tier at 10 */
/* SSAO_PLAN units: radius / minD (bias) / maxD (range cutoff) are in METRES (view space), strength is linear occlusion gain */
const SSAO_PLAN = {
  cheap: { res: 0.5, radius: 0.16, minD: 0.026, maxD: 0.25, strength: 0.84, blur: 0.82 },
  high: { res: 1.0, radius: 0.18, minD: 0.026, maxD: 0.29, strength: 0.90, blur: 0.86 },
  ultra: { res: 1.0, radius: 0.22, minD: 0.028, maxD: 0.35, strength: 0.98, blur: 0.9 }
};
function ssaoPlan(level) {
  if (IS_MOBILE || !ssaoPass) return null;
  if (level >= 10) return SSAO_PLAN.ultra;
  if (level >= 8) return SSAO_PLAN.high;
  if (level >= 6) return SSAO_PLAN.cheap;
  return null;
}
function applySSAOPlan(p) {
  if (!ssaoPass || !p) return;
  ssaoPass.kernelRadius = p.radius;
  ssaoPass.minDistance = p.minD;
  ssaoPass.maxDistance = p.maxD;
  if (ssaoBlurMat) {
    ssaoBlurMat.uniforms.uAOStrength.value = p.strength;
    ssaoBlurMat.uniforms.uAORadius.value = p.blur;
  }
  const changed = ssaoPass._aoScale !== p.res;
  ssaoPass._aoScale = p.res;
  if (changed) {
    const s = renderer.getDrawingBufferSize(postSizeV);
    ssaoPass.setSize(Math.max(1, Math.floor(s.x)), Math.max(1, Math.floor(s.y)));
  }
}
/* samples live on the target that actually receives the 3D scene: SSAO beauty RT when AO is on, composer buffers when off */
function applyMSAA(level, on, ssaoOn) {
  const want = on ? qlevelSamples(level) : 0;
  MSAA.samples = want;
  const cs = (on && !ssaoOn) ? want : 0;
  if (composer) {
    const r1 = composer.renderTarget1, r2 = composer.renderTarget2;
    if (r1 && r1.samples !== cs) { r1.samples = cs; r1.dispose(); }
    if (r2 && r2.samples !== cs) { r2.samples = cs; r2.dispose(); }
  }
  if (ssaoBeautyRT) {
    const bs = ssaoOn ? want : 0;
    if (ssaoBeautyRT.samples !== bs) { ssaoBeautyRT.samples = bs; ssaoBeautyRT.dispose(); }
  }
}
let fxaaBase = false;
let _postPlanSig = '';
function applyPostPlan(level, on, forceNoSSAO) {
  /* no-op fast path: transient same-plan calls (FPS-guard cascades, boot re-applies) must not churn
     pass enables / SSAO resizes / MSAA target dispose+recreate. The signature covers every input the
     plan derives from; external one-off enable tweaks (ultra/retro) set their flags themselves and use
     a different signature phase when they re-enter here. */
  const sig = [level, on ? 1 : 0, forceNoSSAO ? 1 : 0, composer ? 1 : 0, ssaoPass ? 1 : 0,
    bloomPass ? 1 : 0, godPass ? 1 : 0, fxaaPass ? 1 : 0, beautyPass ? 1 : 0, RETRO._pixelOn ? 1 : 0].join('|');
  if (sig === _postPlanSig) return;
  _postPlanSig = sig;
  const ao = (on && !forceNoSSAO && ssaoPass) ? ssaoPlan(level) : null;
  const ssaoOn = !!ao;
  if (ssaoPass) ssaoPass.enabled = ssaoOn;
  if (beautyPass) beautyPass.enabled = on && !ssaoOn;
  if (bloomPass) bloomPass.enabled = on && level >= 4;
  if (godPass) godPass.enabled = on && level >= 8 && !IS_MOBILE;
  // FXAA only when the scene target has NO MSAA samples AND the image is not being downsampled to the retro pixel grid
  const msaaWant = on ? qlevelSamples(level) : 0;
  fxaaBase = on && msaaWant === 0;
  if (fxaaPass) fxaaPass.enabled = fxaaBase && !RETRO._pixelOn;
  if (retroPass) retroPass.enabled = !!(on && retroRT && RETRO._pixelOn);
  if (vmPass) vmPass.enabled = on;
  if (ssaoOn) applySSAOPlan(ao);
  applyMSAA(level, on, ssaoOn);
}

/* ================= 10-STEP QUALITY LEVELS (1..10): hardware-estimated default, user-overridable via the Settings slider ================= */
const QLEVEL = { level: 6, auto: 6, cap: 1.1 };
const QLEVEL_CAP_D = [0.6, 0.72, 0.85, 0.95, 1.08, 1.2, 1.35, 1.5, 1.65, 1.85];
const QLEVEL_CAP_M = [0.55, 0.65, 0.75, 0.85, 0.95, 1.05, 1.15, 1.25, 1.35, 1.4];
function qlevelCaps() { return IS_MOBILE ? QLEVEL_CAP_M : QLEVEL_CAP_D; }
function qlevelEstimate() {
  // conservative smooth-first auto default: strong desktop 7 (half-res SSAO + 4x MSAA + 1.35x DPR),
  // mid 6, older 5, integrated 3-4, mobile <= 5. Higher levels + ULTRA+ remain opt-in in Settings.
  let score = 5, gpu = '';
  try {
    const gl = renderer.getContext(), dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) gpu = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
  } catch (e) { }
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render|warp/.test(g)) score = 1;
  else if (/rtx\s?[45]\d{3}|rx\s?(9\d{3}|[78]\d{3})|apple m[3-9]|arc a[5-7]/.test(g)) score = 7;
  else if (/rtx\s?[23]\d{3}|rx\s?[67]\d{3}|apple m[12]|arc a3|adreno\s?7[3456]|mali-g7|apple a1[5-9]/.test(g)) score = 6;
  else if (/gtx\s?1[067]|gtx\s?9\d\d|rx\s?5\d{2,3}|iris xe|iris|vega|uhd\s?7[356]|apple a1[2-4]|adreno\s?6\d\d|mali-g[67]/.test(g)) score = 5;
  else if (/uhd\s?6|hd graphics|adreno\s?5|mali-g[345]|powervr/.test(g)) score = 3;
  else if (/adreno|mali|powervr|apple a\d|apple gpu/.test(g)) score = 4;
  const cores = navigator.hardwareConcurrency || 4;
  if (cores <= 2) score -= 2; else if (cores <= 4) score -= 1;
  if (navigator.deviceMemory && navigator.deviceMemory <= 2) score -= 1;
  if (IS_MOBILE) return Math.max(1, Math.min(5, score));
  return Math.max(1, Math.min(7, score));
}
function applyQualityLevel(level, quiet) {
  level = Math.max(1, Math.min(10, Math.round(+level || 7)));
  QLEVEL.level = level;
  const high = level >= (IS_MOBILE ? 6 : 5);
  QUALITY.high = high;
  if (POST.available) POST.on = high;
  const cap = qlevelCaps()[level - 1]; QLEVEL.cap = cap;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap));
  renderer.setSize(innerWidth, innerHeight);
  const on = POST.on && !!composer;
  applyPostPlan(level, on);        // pass enables + SSAO tier + MSAA sample counts (disposes/recreates targets on change)
  sizePost();                      // resize all composer/SSAO targets to the new drawing buffer
  // Use the FINAL tone-mapping mode even before the composer exists: the IBL capture below renders the room with
  // these programs, so compiling with ACES here and then switching to NoToneMapping for the post chain used to
  // compile the entire room's shaders twice during boot.
  const finalOn = POST.on && POST.available;
  renderer.toneMapping = finalOn ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TONE_EXPOSURE;
  // 2 shadow maps max: sun key (size by level) + desk lamp spot on mid/high desktop levels
  const sunSize = IS_MOBILE ? (level >= 4 ? 1024 : 512) : (level >= 7 ? 2048 : level >= 4 ? 1024 : 512);
  setShadowCaster(sun, true, sunSize);
  setShadowCaster(typeof lampSpot !== 'undefined' ? lampSpot : null, level >= 8 && !IS_MOBILE, 1024);
  const fx = level >= (IS_MOBILE ? 8 : 7);
  if (typeof dustPts !== 'undefined') dustPts.visible = fx && on;
  if (typeof winBeam !== 'undefined') winBeam.visible = fx && on;
  if (typeof livingBeams !== 'undefined') livingBeams.visible = fx && on;
  if (typeof livingDust !== 'undefined') livingDust.visible = fx && on;
  document.body.classList.toggle('lowquality', !high);
  const btn = document.getElementById('mp-quality');
  if (btn) btn.textContent = 'QUALITY · ' + level + '/10';
  // dynamic-resolution guard (part_03): steps must start from the pixel ratio ACTUALLY rendered
  // (min(devicePixelRatio, cap)), not the raw quality cap — using the cap made the guard supersample
  // 1.65x on a 1.0-DPR monitor whenever it tried to "step down".
  if (typeof FPSG !== 'undefined' && FPSG && FPSG.steps) {
    const appliedPR = Math.max(0.45, Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, cap));
    FPSG.basePR = appliedPR;
    FPSG.steps = [appliedPR, appliedPR * 0.86, appliedPR * 0.72, appliedPR * 0.58];
    FPSG.step = 0;
    FPSG.shadowLow = false;
    FPSG.postLevel = -1;
    FPSG.slowT = 0; FPSG.coolT = 0;
  }
  if (typeof window !== 'undefined' && typeof window.__settingsRefresh === 'function') { try { window.__settingsRefresh(); } catch (e) { } }
  if (!quiet && typeof showToast === 'function') showToast('QUALITY ' + level + '/10', false);
  return level;
}
(function qlevelInit() {
  QLEVEL.auto = qlevelEstimate();
  let lvl = 0;
  try {
    const raw = JSON.parse(localStorage.getItem('room3d-settings') || 'null');
    if (raw && raw.qualityOverride && typeof raw.qualityLevel === 'number' && isFinite(raw.qualityLevel)) lvl = Math.max(1, Math.min(10, Math.round(raw.qualityLevel)));
  } catch (e) { }
  if (!lvl) {
    if (QS.get('low') === '1') lvl = 3;
    else if (QS.get('high') === '1') lvl = Math.max(QLEVEL.auto, 9);
  }
  applyQualityLevel(lvl || QLEVEL.auto, true);
})();
/* legacy callers of applyQuality(high) now route through the 10-step level (high ~ auto up to 8, low ~ level 3) */
applyQuality = function (high, persist, quiet) {
  applyQualityLevel(high ? Math.min(8, Math.max(QLEVEL.auto, 6)) : 3, quiet);
  if (persist) { try { localStorage.setItem('room3d-quality', high ? 'high' : 'low'); } catch (e) { } }
};
globalThis.__qlevel = {
  get level() { return QLEVEL.level; }, get auto() { return QLEVEL.auto; }, get cap() { return QLEVEL.cap; },
  estimate: qlevelEstimate, set: (l) => applyQualityLevel(l), caps: qlevelCaps
};


/* --- image-based lighting: capture the finished room into a cube map once, PMREM it for PBR reflections + soft bounce --- */
let envRT = null;
/* ---------- material program normalization ----------
   Three.js compiles a separate uber-shader for every distinct combination of map/bump/roughness/metalness/ao/emissive
   defines. The room contains dozens of those combinations, which made first-load shader compilation take tens of seconds.
   Filling missing slots with neutral 1x1 textures (white / flat bump) collapses nearly all opaque Standard/Physical
   materials onto one program without changing their appearance. (UV transforms of the source maps are preserved.) */
(function () {
  let whiteCanvas = null, flatCanvas = null;
  const texCache = new Map();
  function canvasTex(kind, tr) {
    const key = kind + '|' + tr;
    let t = texCache.get(key);
    if (t) return t;
    if (!whiteCanvas) {
      whiteCanvas = document.createElement('canvas'); whiteCanvas.width = whiteCanvas.height = 2;
      const g = whiteCanvas.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 2, 2);
      flatCanvas = document.createElement('canvas'); flatCanvas.width = flatCanvas.height = 2;
      const f = flatCanvas.getContext('2d'); f.fillStyle = 'rgb(128,128,255)'; f.fillRect(0, 0, 2, 2);
    }
    t = new THREE.CanvasTexture(kind === 'flat' ? flatCanvas : whiteCanvas);
    t.encoding = THREE.LinearEncoding;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    const p = String(tr).split(',');
    if (p.length >= 9) {
      t.repeat.set(+p[0] || 1, +p[1] || 1);
      t.offset.set(+p[2] || 0, +p[3] || 0);
      t.rotation = +p[4] || 0;
      t.center.set(+p[5] || 0.5, +p[6] || 0.5);
      if (+p[7] === 1000 || +p[7] === 1001) { try { t.wrapS = +p[7] === 1001 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; } catch (e) { } }
      if (+p[8] === 1000 || +p[8] === 1001) { try { t.wrapT = +p[8] === 1001 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; } catch (e) { } }
    }
    texCache.set(key, t);
    return t;
  }
  function leave(tex) {
    return tex ? [tex.repeat ? tex.repeat.x : 1, tex.repeat ? tex.repeat.y : 1, tex.offset ? tex.offset.x : 0, tex.offset ? tex.offset.y : 0,
      tex.rotation || 0, tex.center ? tex.center.x : 0.5, tex.center ? tex.center.y : 0.5,
      tex.wrapS === THREE.ClampToEdgeWrapping ? 1001 : 1000, tex.wrapT === THREE.ClampToEdgeWrapping ? 1001 : 1000].join(',') : '1,1,0,0,0,0.5,0.5,1000,1000';
  }
  function normMat(m) {
    if (!m || !m.isMeshStandardMaterial || !m.userData || m.userData.__warmNorm) return;
    m.userData.__warmNorm = 1;
    const src = m.map || m.bumpMap || m.roughnessMap || m.metalnessMap || m.aoMap || m.emissiveMap || m.normalMap || m.alphaMap || m.displacementMap || m.lightMap;
    const tr = leave(src);
    const white = () => canvasTex('white', tr), flat = () => canvasTex('flat', tr);
    if (!m.map) m.map = white();
    if (!m.bumpMap) { m.bumpMap = flat(); m.bumpScale = 0; }
    if (!m.roughnessMap) m.roughnessMap = white();
    if (!m.metalnessMap) m.metalnessMap = white();
    if (!m.aoMap) m.aoMap = white();
    if (!m.emissiveMap) m.emissiveMap = white();
    m.needsUpdate = true;
  }
  function normGeo(g, mesh) {
    if (!g || !g.attributes || !g.attributes.uv) return false;
    if (!g.attributes.uv2) { try { g.setAttribute('uv2', g.attributes.uv); } catch (e) { return false; } }
    return true;
  }
  window.__warmNormalizeMats = function (roots) {
    const seenGeo = new Set();
    const process = (root) => {
      if (!root || !root.traverse) return;
      try {
        root.traverse((o) => {
          if (!o.isMesh && !o.isSkinnedMesh) return;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          let any = false;
          for (let i = 0; i < ms.length; i++) { const m = ms[i]; if (m && m.isMeshStandardMaterial) { normMat(m); any = true; } }
          if (!any || !o.geometry) return;
          if (!seenGeo.has(o.geometry)) { seenGeo.add(o.geometry); normGeo(o.geometry, o); }
        });
      } catch (e) { }
    };
    if (roots === undefined) { process(scene); if (vmReady) process(vmScene); }
    else if (Array.isArray(roots)) { for (let i = 0; i < roots.length; i++) process(roots[i]); }
    else process(roots);
  };
})();
function buildIBL() {
  try {
    const prevTM = renderer.toneMapping, prevTarget = renderer.getRenderTarget();
    // capture with the SAME tone mapping the final frame uses (applyQualityLevel now sets that before the composer exists)
    const acesCapture = prevTM === THREE.ACESFilmicToneMapping;
    ENV_INTENSITY_SCALE = acesCapture ? 1 : 0.67;               // compensate the tone-map compression that the linear capture skips
    // Install a tiny PMREM environment before the capture so the room's standard materials already compile their
    // env-mapped program variant. Swapping in the real PMREM afterwards keeps the same program (no second compile).
    let placeholderRT = null;
    try {
      const pm0 = new THREE.PMREMGenerator(renderer);
      const tinyScene = new THREE.Scene(); tinyScene.background = new THREE.Color(0x30343c);
      placeholderRT = pm0.fromScene(tinyScene, 0.04);
      pm0.dispose();
      scene.environment = placeholderRT.texture;
    } catch (e) { placeholderRT = null; }
    const cs = IS_MOBILE ? 48 : 64;                              // small cube: PMREM blurs it anyway, and it keeps the 6-face capture + compile cost down
    const cubeRT = new THREE.WebGLCubeRenderTarget(cs, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cubeCam = new THREE.CubeCamera(0.05, 24, cubeRT);
    cubeCam.position.set(0.10, 1.42, 0.22);                      // eye level near the middle of the bedroom
    scene.add(cubeCam);
    const lit = [];                                              // freeze shadow maps for the 6-face capture (no shadow re-render, no baked shadow blobs)
    scene.traverse(o => { if (o.isLight && o.castShadow) { lit.push(o); o.castShadow = false; } });
    cubeCam.update(renderer, scene);
    for (let i = 0; i < lit.length; i++) lit[i].castShadow = true;
    scene.remove(cubeCam);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const next = pmrem.fromCubemap(cubeRT.texture);
    pmrem.dispose(); cubeRT.dispose();
    renderer.setRenderTarget(prevTarget); renderer.toneMapping = prevTM;
    if (envRT && envRT !== next) envRT.dispose();
    if (placeholderRT && placeholderRT !== next) { try { placeholderRT.dispose(); } catch (e) { } }
    envRT = next;
    scene.environment = next.texture;
    if (vmReady) vmScene.environment = next.texture;
    // reflection defaults: stronger on metals, gentle on dielectrics (mat() uses the same numbers for late-created materials)
    const envK = ENV_INTENSITY_SCALE;
    scene.traverse(o => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < ms.length; i++) { const m = ms[i]; if (m && m.isMeshStandardMaterial) m.envMapIntensity = (m.metalness > 0.5 ? ENV_METAL : ENV_DIELECTRIC) * envK; }
    });
  } catch (err) { console.warn('IBL setup failed', err); }
}
/* 44/45 align with build.py's cumulative boot step for this part (44): __boot.step keeps pct monotonic anyway */
if (typeof window !== 'undefined' && window.__boot && typeof window.__boot.step === 'function') { try { await window.__boot.step('CAPTURING IMAGE-BASED LIGHTING', 44); } catch (e) { } }
try { if (typeof window !== 'undefined' && window.__bootPause === 'function') await window.__bootPause(); } catch (e) { }
try { window.__warmNormalizeMats(); } catch (e) { }
buildIBL();

if (typeof window !== 'undefined' && window.__boot && typeof window.__boot.step === 'function') { try { await window.__boot.step('BUILDING POST-PROCESSING CHAIN', 45); } catch (e) { } }
if (POST.available) {
  const dbs = renderer.getDrawingBufferSize(new THREE.Vector2());
  const dw = Math.max(1, Math.floor(dbs.x)), dh = Math.max(1, Math.floor(dbs.y));
  const rt = new THREE.WebGLRenderTarget(dw, dh, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    samples: 0   // sample count is set per quality level by applyMSAA() once the chain exists
  });
  composer = new THREE.EffectComposer(renderer, rt);
  composer.setPixelRatio(1); composer.setSize(dw, dh);
  // plain beauty pass: takes over whenever SSAO is off (mobile / unsupported) so the chain always has a scene pass
  beautyPass = new THREE.RenderPass(scene, camera);
  // SSAO pass renders the scene itself (beauty + normals/depth + AO); fall back to the plain beauty pass if unavailable
  if (typeof THREE.SSAOPass === 'function') {
    try {
      ssaoPass = new THREE.SSAOPass(scene, camera, dw, dh);
      // per-level values are applied by applySSAOPlan(); these are the cheap desktop-tier defaults
      ssaoPass.kernelRadius = SSAO_PLAN.cheap.radius; ssaoPass.kernelSize = 32;
      ssaoPass.minDistance = SSAO_PLAN.cheap.minD; ssaoPass.maxDistance = SSAO_PLAN.cheap.maxD;
      ssaoPass._aoScale = 1;
      ssaoPass.output = THREE.SSAOPass.OUTPUT.Default;
      ssaoPass.kernelRadius = SSAO_PLAN.cheap.radius;
      // HDR beauty target so bright sunlight survives into bloom + tone mapping; gets MSAA samples per level
      const hdrBeauty = new THREE.WebGLRenderTarget(dw, dh, {
        type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: 0
      });
      ssaoPass.beautyRenderTarget.dispose();
      ssaoPass.beautyRenderTarget = hdrBeauty;
      ssaoBeautyRT = hdrBeauty;

      // ---- AO pass (replaces the stock r147 SSAOShader) ----
      // Root causes fixed vs stock: the r147 noise read used only .r (degenerate tangent rotation), depth test was a
      // hard binary min/max cutoff with no distance weighting, and no background-depth guard.
      // Here: proper orthonormal TBN rotated by a random angle, view-space hemisphere kernel (z>0 toward camera),
      // per-sample range falloff smoothstep(0..maxD), bias in metres, background pixels output 1.0, AO in [0,1] (1=open).
      const aoMat = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: hdrBeauty.texture },
          tNormal: { value: ssaoPass.normalRenderTarget.texture },
          tDepth: { value: ssaoPass.normalRenderTarget.depthTexture },
          tNoise: { value: ssaoPass.noiseTexture },
          kernel: { value: ssaoPass.kernel },
          resolution: { value: new THREE.Vector2(dw, dh) },
          cameraNear: { value: camera.near }, cameraFar: { value: camera.far },
          cameraProjectionMatrix: { value: new THREE.Matrix4().copy(camera.projectionMatrix) },
          cameraInverseProjectionMatrix: { value: new THREE.Matrix4().copy(camera.projectionMatrixInverse) },
          kernelRadius: { value: SSAO_PLAN.cheap.radius },
          minDistance: { value: SSAO_PLAN.cheap.minD },
          maxDistance: { value: SSAO_PLAN.cheap.maxD }
        },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform sampler2D tNormal;
          uniform sampler2D tDepth;
          uniform sampler2D tNoise;
          uniform vec3 kernel[ 32 ];
          uniform vec2 resolution;
          uniform float cameraNear, cameraFar;
          uniform mat4 cameraProjectionMatrix;
          uniform mat4 cameraInverseProjectionMatrix;
          uniform float kernelRadius, minDistance, maxDistance;
          varying vec2 vUv;
          #include <packing>
          vec3 viewPosFromDepth(vec2 uv, float depth){
            vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
            vec4 v = cameraInverseProjectionMatrix * clip;
            return v.xyz / v.w;
          }
          void main(){
            float depth = texture2D(tDepth, vUv).x;
            if (depth >= 0.99999) { gl_FragColor = vec4(1.0); return; }   // sky / background: never occluded
            vec3 viewPos = viewPosFromDepth(vUv, depth);
            vec3 normal = normalize(unpackRGBToNormal(texture2D(tNormal, vUv).xyz));
            // per-pixel interleaved gradient noise rotation: no repeating 4x4 tile (the old noise texture
            // showed up as a dotted grid on flat walls/ceilings)
            float rnd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            float ang = rnd * 6.28318530718;
            vec3 up = abs(normal.z) < 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
            vec3 t0 = normalize(cross(up, normal));
            vec3 b0 = cross(normal, t0);
            vec3 tangent = t0 * cos(ang) + b0 * sin(ang);
            vec3 bitangent = cross(normal, tangent);
            mat3 TBN = mat3(tangent, bitangent, normal);

            float bias = minDistance;
            float occ = 0.0;
            // 16 of the 32 kernel samples, evenly spread over the full radius (the tiling noise rotation hides the pattern)
            for (int i = 0; i < 32; i += 2) {
              vec3 sp = viewPos + (TBN * kernel[i]) * kernelRadius;
              vec4 clip = cameraProjectionMatrix * vec4(sp, 1.0);
              if (clip.w <= 0.0) continue;
              vec2 suv = clip.xy / clip.w * 0.5 + 0.5;
              if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
              float sd = texture2D(tDepth, suv).x;
              if (sd >= 0.99999) continue;
              float occZ = perspectiveDepthToViewZ(sd, cameraNear, cameraFar);
              float dz = occZ - sp.z;                       // > 0: occluder is in front of the sample point
              if (dz <= bias) continue;
              float range = abs(viewPos.z - occZ);          // bilinear range check relative to the receiver
              occ += 1.0 - smoothstep(maxDistance * 0.35, maxDistance, range);
            }
            float occlusion = clamp(occ / 16.0, 0.0, 1.0);
            gl_FragColor = vec4(vec3(1.0 - occlusion), 1.0);
          }`,
        blending: THREE.NoBlending, depthTest: false, depthWrite: false
      });
      const oldAoMat = ssaoPass.ssaoMaterial;
      ssaoPass.ssaoMaterial = aoMat;
      if (oldAoMat && oldAoMat.dispose) { try { oldAoMat.dispose(); } catch (e) { } }

      // ---- DEPTH-AWARE BILATERAL BLUR + composite gain ----
      // Samples full-res scene depth + view normals at each tap and rejects taps whose view-Z or normal differs from the
      // centre (slope-compensated sigma so grazing floors still blur, but object silhouettes / floor-wall seams never
      // bleed AO across each other -> no dark halos beside objects). Output = final occlusion multiplier, clamped [0.35,1].
      try {
        ssaoBlurMat = new THREE.ShaderMaterial({
          uniforms: {
            tDiffuse: { value: ssaoPass.ssaoRenderTarget.texture },
            tDepth: { value: ssaoPass.normalRenderTarget.depthTexture },
            tNormal: { value: ssaoPass.normalRenderTarget.texture },
            resolution: { value: new THREE.Vector2(dw, dh) },
            uDepthRes: { value: new THREE.Vector2(dw, dh) },
            cameraNear: { value: camera.near }, cameraFar: { value: camera.far },
            uProjScale: { value: camera.projectionMatrix.elements[5] },
            uAOStrength: { value: SSAO_PLAN.cheap.strength },
            uAORadius: { value: SSAO_PLAN.cheap.blur }
          },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
            uniform sampler2D tDiffuse;
            uniform sampler2D tDepth;
            uniform sampler2D tNormal;
            uniform vec2 resolution;
            uniform vec2 uDepthRes;
            uniform float cameraNear, cameraFar, uProjScale, uAOStrength, uAORadius;
            varying vec2 vUv;
            #include <packing>
            float viewZAt(vec2 uv){ return perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar); }
            void main(){
              float centerZ = viewZAt(vUv);
              vec3 N = normalize(unpackRGBToNormal(texture2D(tNormal, vUv).xyz));
              vec2 texel = (1.0 / resolution) * uAORadius;
              // local screen-space depth gradient on the SAME surface (min of one-sided diffs -> ignores silhouette jumps)
              float gx = min(abs(centerZ - viewZAt(vUv - vec2(texel.x, 0.0))), abs(viewZAt(vUv + vec2(texel.x, 0.0)) - centerZ));
              float gy = min(abs(centerZ - viewZAt(vUv - vec2(0.0, texel.y))), abs(viewZAt(vUv + vec2(0.0, texel.y)) - centerZ));
              float pxWorld = 2.0 * abs(centerZ) / (uProjScale * uDepthRes.y);
              float sigma = max(pxWorld * 1.6, max(gx, gy) * 1.15);
              float sum = 0.0, wsum = 0.0;
              // 5x5 depth/normal-aware bilateral blur: removes the per-pixel kernel rotation grain while keeping
              // creases crisp and never bleeding AO across object silhouettes
              for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
                vec2 uv = vUv + vec2(float(i), float(j)) * texel;
                float dz = viewZAt(uv) - centerZ;
                float w = exp(-0.5 * dz * dz / (sigma * sigma)) * exp(-0.22 * float(i * i + j * j));
                vec3 n2 = normalize(unpackRGBToNormal(texture2D(tNormal, uv).xyz));
                w *= smoothstep(0.55, 0.88, dot(N, n2));
                if (abs(dz) > sigma * 3.0) w = 0.0;
                float aoTap = texture2D(tDiffuse, uv).r;
                sum += aoTap * w; wsum += w;
              }
              float ao = wsum > 1e-5 ? sum / wsum : texture2D(tDiffuse, vUv).r;
              ao = clamp(ao, 0.0, 1.0);
              // linear occlusion gain (no pow curve that amplifies edge rings); hard floor keeps light in deep creases
              ao = 1.0 - (1.0 - ao) * uAOStrength;
              ao = clamp(ao, 0.68, 1.0);
              gl_FragColor = vec4(vec3(ao), 1.0);
            }`,
          depthTest: false, depthWrite: false
        });
        const oldBlur = ssaoPass.blurMaterial;
        ssaoPass.blurMaterial = ssaoBlurMat;
        if (oldBlur && oldBlur.dispose) { try { oldBlur.dispose(); } catch (e) { } }
      } catch (err) { console.warn('custom SSAO blur unavailable', err); ssaoBlurMat = null; }
      // override setSize: beauty + normals stay full-res, AO + blur render at _aoScale (0.5 on the cheap tiers)
      ssaoPass.setSize = function (w, h) {
        this.width = w; this.height = h;
        const sc = this._aoScale || 1;
        const aw = Math.max(1, Math.floor(w * sc)), ah = Math.max(1, Math.floor(h * sc));
        this.beautyRenderTarget.setSize(w, h);
        this.normalRenderTarget.setSize(w, h);
        this.ssaoRenderTarget.setSize(aw, ah);
        this.blurRenderTarget.setSize(aw, ah);
        this.ssaoMaterial.uniforms['resolution'].value.set(aw, ah);
        this.ssaoMaterial.uniforms['cameraProjectionMatrix'].value.copy(this.camera.projectionMatrix);
        this.ssaoMaterial.uniforms['cameraInverseProjectionMatrix'].value.copy(this.camera.projectionMatrixInverse);
        this.blurMaterial.uniforms['resolution'].value.set(aw, ah);
        this.blurMaterial.uniforms['uDepthRes'].value.set(w, h);
        this.blurMaterial.uniforms['uProjScale'].value = this.camera.projectionMatrix.elements[5];
      };
      // keep camera-dependent uniforms (FOV / near / far can change at runtime in settings) in sync every frame
      const origSsaoRender = ssaoPass.render.bind(ssaoPass);
      ssaoPass.render = function (renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
        const u = this.ssaoMaterial.uniforms, b = this.blurMaterial && this.blurMaterial.uniforms;
        const near = this.camera.near, far = this.camera.far;
        u['cameraNear'].value = near; u['cameraFar'].value = far;
        u['cameraProjectionMatrix'].value.copy(this.camera.projectionMatrix);
        u['cameraInverseProjectionMatrix'].value.copy(this.camera.projectionMatrixInverse);
        if (b) { b['cameraNear'].value = near; b['cameraFar'].value = far; b['uProjScale'].value = this.camera.projectionMatrix.elements[5]; }
        origSsaoRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
      };
      // keep transparent / additive helpers out of the normal+depth pass.
      // Iterative traversal that skips invisible subtrees (the scene holds hundreds of hidden pool/FX objects) and
      // checks materials with plain loops instead of allocating a closure + .some() callback for every mesh.
      const origOverride = ssaoPass.overrideVisibility.bind(ssaoPass);
      ssaoPass._ovStack = [];
      const ssaoHideMat = (m) => !!(m && (m.transparent || m.alphaTest > 0 || m.blending === THREE.AdditiveBlending || m.depthWrite === false || (m.isMeshBasicMaterial && m.toneMapped === false)));
      ssaoPass.overrideVisibility = function () {
        origOverride();
        const stack = this._ovStack, cache = this._visibilityCache;
        stack.length = 0; stack.push(scene);
        while (stack.length) {
          const o = stack.pop();
          if (!o.visible) continue;
          if (o.isMesh || o.isSprite) {
            const m = o.material;
            let hide = false;
            if (Array.isArray(m)) { for (let i = 0; i < m.length; i++) if (ssaoHideMat(m[i])) { hide = true; break; } }
            else hide = ssaoHideMat(m);
            if (hide) { cache.set(o, o.visible); o.visible = false; }
          }
          const ch = o.children;
          for (let i = ch.length - 1; i >= 0; i--) stack.push(ch[i]);
        }
      };
      composer.addPass(ssaoPass);
      composer.addPass(beautyPass);
      beautyPass.enabled = false;
    } catch (err) { console.warn('SSAO unavailable', err); ssaoPass = null; ssaoBeautyRT = null; ssaoBlurMat = null; }
  }
  if (!ssaoPass) composer.addPass(beautyPass);
  vmPass = new ViewmodelPass();
  composer.addPass(vmPass);
  // selective bloom: custom bright-pass (HDR luma + saturated neon chroma key) extracts emissives/neon without washing out walls
  bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(dw, dh), BLOOM_PLAN.base.strength, BLOOM_PLAN.base.radius, BLOOM_PLAN.base.threshold);
  installSelectiveBloom(bloomPass);
  composer.addPass(bloomPass);
  godPass = new THREE.ShaderPass(GodRaysShader);
  godPass.uniforms.uIntensity.value = 0;
  composer.addPass(godPass);
  fxaaPass = new THREE.ShaderPass(FXAAShader);
  fxaaPass.uniforms.uRes.value.set(dw, dh);
  composer.addPass(fxaaPass);
  finalPass = new THREE.ShaderPass(FinalGradeShader);
  finalPass.uniforms.uRes.value.set(dw, dh);
  finalPass.uniforms.uExp.value = TONE_EXPOSURE;   // same exposure as the renderer's ACES path (single tone map)
  finalPass.renderToScreen = true;
  // low-res pixelation pass: downsample the composed HDR chain into retroRT (nearest-upsampled by the final pass)
  try {
    retroRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false });
    retroRT.texture.generateMipmaps = false;
    retroPass = new RetroDownPass();
    composer.addPass(retroPass);
    RETRO._pixelAvail = true;
  } catch (e) { retroRT = null; retroPass = null; RETRO._pixelAvail = false; }
  // final pass reads retroRT when pixelation is enabled, otherwise the FXAA/composer readBuffer directly
  finalPass.render = function (renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    this.uniforms.tDiffuse.value = (retroPass && retroPass.enabled && retroRT) ? retroRT.texture : readBuffer.texture;
    this.fsQuad.material = this.material;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear(renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil);
      this.fsQuad.render(renderer);
    }
  };
  composer.addPass(finalPass);
  // passes now exist: apply ONLY the post plan so pass enables (SSAO/bloom/god/fxaa) + MSAA samples match the
  // level chosen before the IBL capture. The full applyQualityLevel() already ran in qlevelInit (pixel ratio,
  // shadows, tone mapping, sizePost targets were all set then; the composer was sized above) - re-running it
  // here just churned renderer sizing/shadow/MSAA targets for no state change. applyPostPlan's signature
  // guard makes any later same-plan call a no-op.
  try { applyPostPlan(QLEVEL.level, POST.on && !!composer); } catch (e) { }
  try { applyRetroState(); } catch (e) { }
}

/* --- selective bloom bright-pass: replaces UnrealBloomPass's stock luminosity high-pass shader (same uniforms).
   Key = max(luma, chroma * 1.18, maxChannel * 0.82): HDR light sources + saturated neon colors cross the threshold,
   ordinary lit walls / skin / wood stay below the soft knee so they never wash out. --- */
function installSelectiveBloom(bp) {
  if (!bp || !bp.materialHighPassFilter) return;
  try {
    const m = bp.materialHighPassFilter;
    m.fragmentShader = `
      uniform sampler2D tDiffuse;
      uniform vec3 defaultColor;
      uniform float defaultOpacity, luminosityThreshold, smoothWidth;
      varying vec2 vUv;
      void main(){
        vec4 texel = texture2D(tDiffuse, vUv);
        vec3 c = max(texel.rgb, 0.0);
        float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float mx = max(c.r, max(c.g, c.b));
        float mn = min(c.r, min(c.g, c.b));
        float chroma = mx - mn;
        // luminance-led key: saturated but ordinary lit surfaces (sand, warm walls, skin) no longer bloom; only real HDR
        // emitters and intense neon crosses the threshold.
        float key = max(luma, chroma * 0.86);
        float w = max(smoothWidth, 0.26);
        float alpha = smoothstep(luminosityThreshold, luminosityThreshold + w, key);
        gl_FragColor = vec4(c * alpha, alpha);
      }`;
    m.needsUpdate = true;
  } catch (e) { }
}

/* ================= RETRO STACK: low-res layout + state/uniform sync + live tick ================= */
/* low-res grid derived from the full drawing buffer: auto block = 1 + retro * 5 (retro 0.3 -> ~2.5x, ~512x288 @720p / 768x432 @1080p);
   explicit pixelScale (0.08..1) overrides it as an internal linear-resolution scale. */
function retroComputeLevels() {
  const retro = RETRO.retro;
  // posterize levels: gentle bands at default 0.3 (~25 levels -> clear bands + visible ordered dither without noisy walls),
  // packing down to ~6 levels at retro 1.0 and nearly clean (56) at retro 0
  let auto = 25;
  if (retro <= 0.45) auto = 10 + 46 * (1 - Math.min(1, retro / 0.45));
  else auto = Math.max(6, 10 - (retro - 0.45) * 7.2);
  const lv = RETRO.levels > 0 ? Math.round(RETRO.levels) : Math.round(auto);
  RETRO._levels = Math.max(3, Math.min(64, lv));
  // auto pixel block 1 + retro * 4.2: at 0.3 -> 2.26x (~425x239 @540p, ~567x319 @720p, ~850x478 @1080p)
  const block = RETRO.pixelScale > 0 ? Math.max(1, 1 / RETRO.pixelScale) : (1 + retro * 4.2);
  RETRO._block = block;
  RETRO._lowResScale = 1 / block;
}
function retroPixelWanted() {
  return !!(RETRO._pixelAvail && RETRO.retro > 0.02 && RETRO._block >= 1.35 && (RETRO.pixelScale === 0 || RETRO.pixelScale < 0.999));
}
function layoutRetro(w, h) {
  w = Math.max(1, Math.floor(w || 1)); h = Math.max(1, Math.floor(h || 1));
  RETRO._fw = w; RETRO._fh = h;
  retroComputeLevels();
  const on = retroPixelWanted() && !!retroRT;
  const scale = RETRO._lowResScale;
  const lw = Math.max(1, Math.min(w, Math.round(w * scale))), lh = Math.max(1, Math.min(h, Math.round(h * scale)));
  const sizeChanged = (lw !== RETRO._lw || lh !== RETRO._lh || !RETRO._laid);
  RETRO._lw = lw; RETRO._lh = lh; RETRO._laid = true;
  if (sizeChanged && retroRT && RETRO._pixelAvail) { try { retroRT.setSize(lw, lh); } catch (e) { } }
  RETRO._pixelOn = on;
  const fx = finalPass && finalPass.uniforms;
  if (fx) {
    fx.uLowRes.value.set(lw, lh);
    fx.uPixelOn.value = on ? 1 : 0;
    // dither cells stay locked to the low-res pixel grid when pixelated, otherwise to full-res pixels
    if (on) fx.uDitherRes.value.set(lw, lh); else fx.uDitherRes.value.set(w, h);
  }
  if (fxaaPass) fxaaPass.enabled = !!(fxaaBase && !on);
  if (retroPass) retroPass.enabled = !!(POST.on && composer && on);
}
function retroApplyBloom() {
  if (!bloomPass) return;
  let base = BLOOM_PLAN.base;
  try { if (typeof ULTRA !== 'undefined' && ULTRA.on) base = BLOOM_PLAN.ultra; } catch (e) { }
  try {
    bloomPass.strength = base.strength * retroBloomMul();
    bloomPass.radius = base.radius;
    bloomPass.threshold = base.threshold;
  } catch (e) { }
}
function applyRetroState() {
  retroComputeLevels();
  // layout against the last known full-res size (or the live drawing buffer if we haven't sized yet)
  if (!RETRO._laid) {
    let w = 1, h = 1;
    try { const s = renderer.getDrawingBufferSize(postSizeV); w = Math.max(1, Math.floor(s.x)); h = Math.max(1, Math.floor(s.y)); } catch (e) { }
    layoutRetro(w, h);
  } else {
    // re-layout lazily using stored full-res dims (resizes only the tiny low-res target)
    const fw = RETRO._fw, fh = RETRO._fh;
    retroComputeLevels();
    const on = retroPixelWanted() && !!retroRT;
    const lw = Math.max(1, Math.min(fw, Math.round(fw * RETRO._lowResScale))), lh = Math.max(1, Math.min(fh, Math.round(fh * RETRO._lowResScale)));
    RETRO._lw = lw; RETRO._lh = lh; RETRO._pixelOn = on;
    if (retroRT && RETRO._pixelAvail && (retroRT.width !== lw || retroRT.height !== lh)) { try { retroRT.setSize(lw, lh); } catch (e) { } }
    const fx = finalPass && finalPass.uniforms;
    if (fx) {
      fx.uLowRes.value.set(lw, lh);
      fx.uPixelOn.value = on ? 1 : 0;
      if (on) fx.uDitherRes.value.set(lw, lh); else fx.uDitherRes.value.set(fw, fh);
    }
    if (fxaaPass) fxaaPass.enabled = !!(fxaaBase && !on);
    if (retroPass) retroPass.enabled = !!(POST.on && composer && on);
  }
  const fu = finalPass && finalPass.uniforms;
  if (fu) {
    const r = RETRO.retro;
    fu.uRetro.value = r;
    applyOneDitherUniforms(fu);
    if (fu.uReTheme) { if (RETRO._reThemeK == null) RETRO._reThemeK = reThemeNow(); fu.uReTheme.value = RETRO._reThemeK; }
    fu.uLens.value = r * RETRO.lens;
    fu.uRetroCA.value = r * RETRO.lens * 0.0011;
    fu.uRetroVig.value = r * 0.075;
    fu.uWobble.value = r * RETRO.wobble * 2.0;   // retroTick adds movement/hit/glitch transients every composed frame
    // grade params
    const g = RETRO.gradeParams;
    fu.uGTemp.value = g.temp; fu.uGTintAmt.value = g.tint;
    fu.uGLift.value.set(g.lift[0], g.lift[1], g.lift[2]);
    fu.uGGamma.value.set(g.gamma[0], g.gamma[1], g.gamma[2]);
    fu.uGGain.value.set(g.gain[0], g.gain[1], g.gain[2]);
    fu.uGCon.value = g.con; fu.uGSat.value = g.sat; fu.uGVib.value = g.vib;
    fu.uGFade.value = g.fade; fu.uGFadeTint.value.set(g.fadeTint[0], g.fadeTint[1], g.fadeTint[2]);
    fu.uGBleach.value = g.bleach;
    fu.uGShadow.value.set(g.shadow[0], g.shadow[1], g.shadow[2]);
    fu.uGHigh.value.set(g.high[0], g.high[1], g.high[2]);
    fu.uGHue.value = g.hue; fu.uGGrain.value = g.grain;
  }
  retroApplyBloom();
  RETRO._ready = true;
}
/* per-frame dynamic retro uniforms (no allocations): handheld wobble/rotation/shift + movement/bob coupling + screenFX pulses */
function retroTick() {
  const fu = finalPass && finalPass.uniforms;
  if (!fu) return;
  const rc = (typeof window !== 'undefined' && window.__retroCam) ? window.__retroCam : null;
  const T = (typeof totalT === 'number') ? totalT : 0;
  // dynamic non-persisted post inputs: fight dither boost + REALITY.ENGINE subtle CA/softness/fuzz
  applyOneDitherUniforms(fu);
  {
    const rtTarget = reThemeNow();
    if (RETRO._reThemeK == null) RETRO._reThemeK = rtTarget;
    const rtLast = (RETRO._reThemeT == null) ? T : RETRO._reThemeT; RETRO._reThemeT = T;
    const rdt = Math.max(0, Math.min(0.1, T - rtLast));
    RETRO._reThemeK += (rtTarget - RETRO._reThemeK) * (1 - Math.exp(-rdt * 5.0));
    if (Math.abs(rtTarget - RETRO._reThemeK) < 0.002) RETRO._reThemeK = rtTarget;
    if (fu.uReTheme) fu.uReTheme.value = RETRO._reThemeK;
  }
  const r = RETRO.retro, wk = RETRO.wobble, rk = RETRO.rotate;
  const move = rc ? (+rc.move || 0) : 0, bobS = rc ? (+rc.bob || 0) : 0, bobA = rc ? (+rc.bobAmp || 0) : 0;
  const turn = rc ? (+rc.turn || 0) : 0, strafe = rc ? (+rc.strafe || 0) : 0;
  const hit = SCREENFX.hit, gl = SCREENFX.glitch;
  // wobble: retro*cfg base + movement + hit/glitch transients (capped so heavy glitch never tears the UVs apart)
  let wob = r * wk * 1.15 + move * (0.16 + 0.20 * r) * Math.min(1.2, wk + 0.25) + hit * 0.42 + gl * 0.55;
  if (wob > 1.5) wob = 1.5; else if (wob < 0) wob = 0;
  fu.uWobble.value = wob;
  // rotational shift: slow handheld drift + look-turn lean + bob sway + hit/glitch jolt (radians)
  let rot = (Math.sin(T * 0.61) * 0.010 + Math.sin(T * 1.43 + 1.2) * 0.004) * (0.25 + r) * rk;
  rot += (turn * 0.020 + strafe * 0.006) * (0.5 + r) * rk;
  rot += (hit * 0.012 + gl * 0.02 + SCREENFX.land * 0.004) * (rk > 0.05 ? 1 : 0.35);
  if (rot > 0.04) rot = 0.04; else if (rot < -0.04) rot = -0.04;
  fu.uRotate.value = rot;
  // handheld/bob lateral+vertical shift (uv units)
  const shk = (0.25 + r) * Math.max(0.3, rk);
  fu.uShift.value.set(
    ((Math.sin(T * 0.47) * 0.0006) + Math.sin(bobS * 0.5) * bobA * 0.0032 + strafe * 0.0011 + turn * 0.0006) * shk,
    ((Math.cos(T * 0.39 + 1.1) * 0.0005) + Math.cos(bobS) * bobA * 0.0022) * shk
  );
}
window.__retroTick = retroTick;

/* --- light ray sources: project the warm windows to screen space each frame (top two visible sources; the shader also
   probes source visibility for occlusion and auto-detects the brightest HDR cell in scenes with no window in view) --- */
const RAY_SRC = [
  { p: new THREE.Vector3(-0.44, 1.95, -2.20), col: new THREE.Color(1.0, 0.92, 0.78), power: 0.80 },   // bedroom window (warm shafts)
  { p: new THREE.Vector3(2.56, 1.60, 8.95), col: new THREE.Color(1.0, 0.88, 0.70), power: 0.90 }    // living room window
];
const rayV = new THREE.Vector3();
function updateGodRays() {
  if (!godPass || !godPass.enabled) return;
  let k1 = 0, k2 = 0, x1 = 0.5, y1 = 0.5, x2 = 0.5, y2 = 0.5, c1 = null, c2 = null;
  for (let i = 0; i < RAY_SRC.length; i++) {
    const s = RAY_SRC[i];
    rayV.copy(s.p).project(camera);
    if (rayV.z > 1 || rayV.z < -1) continue;
    const dist = camera.position.distanceTo(s.p);
    if (dist > 10.5) continue;
    const edge = Math.max(0, 1 - Math.max(Math.abs(rayV.x), Math.abs(rayV.y)) * 0.62);
    const fall = Math.max(0, 1 - dist / 10.5);
    const k = s.power * edge * edge * (0.35 + 0.65 * fall);
    const sx = rayV.x * 0.5 + 0.5, sy = rayV.y * 0.5 + 0.5;
    if (k > k1) { k2 = k1; x2 = x1; y2 = y1; c2 = c1; k1 = k; x1 = sx; y1 = sy; c1 = s.col; }
    else if (k > k2) { k2 = k; x2 = sx; y2 = sy; c2 = s.col; }
  }
  const u = godPass.uniforms;
  u.uLight.value.set(x1, y1); u.uLight2.value.set(x2, y2);
  u.uIntensity.value = k1 * 0.72;
  u.uIntensity2.value = k2 * 0.72;
  if (c1) u.uTint.value.copy(c1);
  if (c2) u.uTint2.value.copy(c2);
  u.uVol.value = retroVolMul();
  u.uHaze.value = 0.30;
}

/* --- shadow map budget: resize / dispose a single light's shadow target without leaking the old one --- */
function setShadowCaster(light, on, size) {
  if (!light) return;
  light.castShadow = !!on;
  if (!on || light.shadow.mapSize.x !== size) {
    if (light.shadow.map) { light.shadow.map.dispose(); light.shadow.map = null; }
    if (on) light.shadow.mapSize.set(size, size);
  }
}

/* --- resize every composer target to the current drawing buffer (integer sizes; targets are resized in place, not re-created) --- */
function sizePost() {
  if (!composer) return;
  const s = renderer.getDrawingBufferSize(postSizeV);
  const w = Math.max(1, Math.floor(s.x)), h = Math.max(1, Math.floor(s.y));
  composer.setPixelRatio(1); composer.setSize(w, h);
  if (finalPass) finalPass.uniforms.uRes.value.set(w, h);
  if (fxaaPass) fxaaPass.uniforms.uRes.value.set(w, h);
  if (ultraPass) ultraPass.uniforms.uRes.value.set(w, h);
  layoutRetro(w, h);
}

/* --- keep pass enables + SSAO tier + MSAA samples + tone mapping consistent with POST.on / current level / IS_MOBILE --- */
function syncPostFlags() {
  const on = POST.on && !!composer;
  applyPostPlan(QLEVEL.level, on);
  // single tone mapping: the final pass does ACES (uExp = TONE_EXPOSURE) when post is on, the renderer does the same when post is off
  renderer.toneMapping = on ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TONE_EXPOSURE;
}

function applyQuality(high, persist = true, quiet = false) {
  high = !!high;
  QUALITY.high = high;
  if (POST.available) POST.on = high;
  const cap = high ? (IS_MOBILE ? 1.25 : 1.75) : 1;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap));
  renderer.setSize(innerWidth, innerHeight);
  sizePost();
  syncPostFlags();
  // 2 shadow maps max: the sun key always (1024 mobile / 2048 desktop high / 1024 low), the lamp spot only on desktop high
  setShadowCaster(sun, true, high ? (IS_MOBILE ? 1024 : 2048) : 1024);
  setShadowCaster(typeof lampSpot !== 'undefined' ? lampSpot : null, high && !IS_MOBILE, 1024);
  if (typeof dustPts !== 'undefined') dustPts.visible = high;
  if (typeof winBeam !== 'undefined') winBeam.visible = high;
  if (typeof livingBeams !== 'undefined') livingBeams.visible = high;
  if (typeof livingDust !== 'undefined') livingDust.visible = high;
  document.body.classList.toggle('lowquality', !high);
  const btn = document.getElementById('mp-quality');
  if (btn) btn.textContent = 'QUALITY · ' + (high ? 'HIGH' : 'LOW');
  if (persist) { try { localStorage.setItem('room3d-quality', high ? 'high' : 'low'); } catch (e) { } }
  if (!quiet && typeof showToast === 'function') showToast(high ? 'QUALITY · HIGH' : 'QUALITY · LOW', false);
}
/* quality applied above (10-step init) before the IBL capture */
// shadows are rendered once per frame (reused by the SSAO beauty + normal passes)
renderer.shadowMap.autoUpdate = false;
function adoptViewmodel() {
  if (vmReady) return;
  if (typeof viewG === 'undefined' || typeof kickLeg === 'undefined') return;
  vmScene.add(viewG); vmScene.add(kickLeg);
  vmScene.environment = scene.environment;
  vmReady = true;
}
let shadowTick = 0;
renderFn = () => {
  adoptViewmodel();
  ultraTick();
  if (typeof screenFxTick === 'function') screenFxTick();
  // shadow maps are re-rendered at ~30 Hz (every other frame) on the post path instead of every frame
  shadowTick++;
  renderer.shadowMap.needsUpdate = !(POST.on && composer) || (shadowTick & 1) === 0;
  if (POST.on && composer) {
    finalPass.uniforms.uTime.value = totalT;
    retroTick();
    updateGodRays();
    composer.render();
  } else {
    renderer.render(scene, camera);
    if (vmReady) {
      renderer.autoClear = false; renderer.clearDepth();
      vmScene.matrix.copy(camera.matrixWorld); vmScene.matrixWorldNeedsUpdate = true;
      renderer.render(vmScene, camera);
      renderer.autoClear = true;
    }
  }
};
/* ---------- warm-up core: linear-context targets, texture upload, synthetic FX material kit, no-cull frames ---------- */
window.__warmReport = { runs: 0, textures: 0, programsBefore: 0, programsAfter: 0, lastMs: 0, ms: 0, compileMs: 0, overrideMs: 0, fullMs: 0, uploadMs: 0 };
let __warmKit = null;
const __warmSeenTex = (typeof WeakSet === 'function') ? new WeakSet() : null;
function warmCompileTarget() {
  if (!POST.on) return null;
  try {
    if (ssaoPass) return ssaoPass.normalRenderTarget || ssaoBeautyRT || null;
    if (composer) return composer.renderTarget2 || composer.renderTarget1 || null;
  } catch (e) { }
  return null;
}
function warmDrawTarget() {
  if (!POST.on) return null;
  try {
    if (ssaoPass && ssaoPass.beautyRenderTarget) return ssaoPass.beautyRenderTarget;
    if (composer) return composer.renderTarget2 || composer.renderTarget1 || null;
  } catch (e) { }
  return null;
}
const WARM_TEX_SLOTS = ['map', 'lightMap', 'aoMap', 'emissiveMap', 'bumpMap', 'normalMap', 'displacementMap', 'roughnessMap',
  'metalnessMap', 'alphaMap', 'envMap', 'specularMap', 'gradientMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap',
  'transmissionMap', 'thicknessMap', 'sheenColorMap', 'sheenRoughnessMap', 'specularColorMap', 'specularIntensityMap'];
function warmUploadOneTex(tex, seen) {
  if (!tex || !tex.isTexture) return 0;
  if (seen) { if (seen.has(tex)) return 0; seen.add(tex); }
  if (!renderer || !renderer.initTexture) return 0;
  if (tex.isRenderTargetTexture || tex.isVideoTexture) return 0;
  if (!tex.image) return 0;
  if (typeof tex.image === 'object' && tex.image.complete === false) return 0;
  if (__warmSeenTex && __warmSeenTex.has(tex)) return 0;
  try { renderer.initTexture(tex); if (__warmSeenTex) __warmSeenTex.add(tex); return 1; } catch (e) { return 0; }
}
function warmUploadUniform(v, seen) {
  if (!v) return 0;
  if (v.isTexture) return warmUploadOneTex(v, seen);
  if (Array.isArray(v)) { let n = 0; for (let i = 0; i < v.length; i++) n += warmUploadUniform(v[i], seen); return n; }
  return 0;
}
function warmUploadMaterial(m, seen) {
  if (!m) return 0;
  let n = 0;
  for (let i = 0; i < WARM_TEX_SLOTS.length; i++) {
    const t = m[WARM_TEX_SLOTS[i]];
    if (t) n += warmUploadUniform(t, seen);
  }
  if (m.uniforms) {
    for (const k in m.uniforms) {
      try { const u = m.uniforms[k]; if (u) n += warmUploadUniform(u.value, seen); } catch (e) { }
    }
  }
  return n;
}
/* uploads every texture referenced by the given roots (default: main scene + viewmodel scene) with renderer.initTexture.
   renderer.compile() only builds GL programs — it never uploads texture pixels, which is what made the first look
   behind the spawn camera (room turn) and the first boss explosion/FX trigger hitch on canvas/GLB textures. */
window.__warmUploadTextures = function (roots) {
  if (!renderer || !renderer.initTexture) return 0;
  const seen = (typeof Set === 'function') ? new Set() : null;
  let count = 0;
  const processRoot = (root) => {
    if (!root || !root.traverse) return;
    try {
      root.traverse((o) => {
        const mat = o.material;
        if (!mat) return;
        if (Array.isArray(mat)) { for (let i = 0; i < mat.length; i++) count += warmUploadMaterial(mat[i], seen); }
        else count += warmUploadMaterial(mat, seen);
      });
    } catch (e) { }
    if (root.background && root.background.isTexture) count += warmUploadOneTex(root.background, seen);
    if (root.environment && root.environment.isTexture) count += warmUploadOneTex(root.environment, seen);
  };
  if (roots === undefined) {
    processRoot(scene); if (vmReady) processRoot(vmScene);
  } else if (Array.isArray(roots)) {
    for (let i = 0; i < roots.length; i++) processRoot(roots[i]);
  } else processRoot(roots);
  try { window.__warmReport.textures += count; } catch (e) { }
  return count;
};
/* synthetic kit for material variants that gameplay creates lazily at runtime (part_10 hit blood/mist/splat, etc.):
   compiled + texture-uploaded with the rest of the scene so the first hit/explosion never compiles a new program. */
function warmEnsureMatKit() {
  if (__warmKit) return __warmKit;
  try {
    if (typeof document === 'undefined' || !scene) return null;
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 4;
    const g2 = cv.getContext('2d'); g2.fillStyle = 'rgba(255,255,255,0.5)'; g2.fillRect(0, 0, 4, 4);
    const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.needsUpdate = true;
    const mats = [
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, fog: false }),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, fog: false, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, fog: false, alphaTest: 0.01 }),
      new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, fog: false }),
      new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false })
    ];
    const grp = new THREE.Group(); grp.name = '__warmMatKit'; grp.visible = false; grp.userData.warmKit = true; grp.position.set(0, -500, 0);
    const plane = new THREE.PlaneGeometry(0.01, 0.01);
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      const o = m.isSpriteMaterial ? new THREE.Sprite(m) : new THREE.Mesh(plane, m);
      o.visible = false; grp.add(o);
    }
    scene.add(grp);
    __warmKit = { group: grp, tex: tex, mats: mats };
  } catch (e) { __warmKit = null; }
  return __warmKit;
}
function warmNoCullToggle(on, saved) {
  if (!saved) return;
  const apply = (root) => {
    if (!root || !root.traverse) return;
    root.traverse((o) => {
      if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.frustumCulled) {
        saved.push(o); o.frustumCulled = false;
      }
    });
  };
  if (on) { apply(scene); if (vmReady) apply(vmScene); }
  else for (let i = saved.length - 1; i >= 0; i--) { try { saved[i].frustumCulled = true; } catch (e) { } }
}
/* lightweight warm-up frame used by the staged loader for variant show/hide passes: renders main + viewmodel scene
   directly without the full post chain / SSAO / bloom multi-pass stack (only the one base warm frame runs composer).
   Frustum culling is disabled for the single warm frame so EVERY visible mesh/sprite in the current context is drawn
   -> its geometry buffers are uploaded now instead of the first time the camera turns toward it. */
window.__warmLite = () => {
  adoptViewmodel();
  renderer.shadowMap.needsUpdate = true;
  const savedCull = [];
  warmNoCullToggle(true, savedCull);
  // Match the real render path's output encoding: with post on the scene draws into linear render targets
  // (encoding 3000); with post off it draws straight to the sRGB canvas (encoding 3001). Rendering the warm
  // frames into the same context avoids compiling a second, unused set of shader programs.
  let prevTarget = null, target = null, usingTarget = false;
  if (POST.on) {
    try { prevTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null; } catch (e) { prevTarget = null; }
    try { target = warmDrawTarget(); } catch (e) { target = null; }
    if (target && renderer.setRenderTarget) { try { renderer.setRenderTarget(target); usingTarget = true; } catch (e) { usingTarget = false; } }
  }
  try {
    renderer.render(scene, camera);
    if (vmReady) {
      renderer.autoClear = false; renderer.clearDepth();
      vmScene.matrix.copy(camera.matrixWorld); vmScene.matrixWorldNeedsUpdate = true;
      renderer.render(vmScene, camera);
      renderer.autoClear = true;
    }
  } finally {
    if (usingTarget) { try { renderer.setRenderTarget(prevTarget); } catch (e) { } }
    warmNoCullToggle(false, savedCull);
  }
};
/* Exhaustive warm-up helpers: force every renderable belonging to the active context visible (including hidden
   effect/attack pools and hidden non-stage groups with no lights), run renderer.compile so EVERY material program
   variant for the current light context is compiled during the loader, upload every referenced texture, then restore
   the original visibility. This eliminates the multi-second first-look / Prophet-start / explosion shader compiles. */
window.__warmCompile = () => {
  try {
    if (!(renderer && scene && camera && renderer.compile)) return;
    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const before = (renderer.info && renderer.info.programs) ? renderer.info.programs.length : 0;
    warmEnsureMatKit();
    /* Temporarily force hidden pooled objects visible for the compile, then restore their visibility exactly.
       r147 compile() traverses materials regardless of visibility, but its LIGHT state comes from the visible
       graph - and other engines/versions skip invisible objects entirely - so forcing (groups WITH lights are
       skipped by __warmForceAll, preserving the light count; a distinct light context still needs a show())
       makes this a complete compile for run-only prewarm pools (part_10/20/45 style: built, never shown).
       compile() draws nothing, so no spoiled frame can paint with the forced state. */
    let savedVis = null;
    try { if (typeof window.__warmForceAll === 'function') savedVis = window.__warmForceAll(); } catch (e) { savedVis = null; }
    // The live game renders the 3D scene into post-processing render targets (linear output encoding = 3000),
    // whereas a bare compile()/render-to-screen uses the canvas encoding (sRGB = 3001) and would compile the
    // WRONG program variants – the real linear-context programs then compile lazily on the first camera turn.
    // Bind an offscreen render target for the compile so every material program is precompiled in the exact
    // output-encoding context gameplay uses (works with or without SSAO: falls back to the composer buffers).
    let prevTarget = null, target = null;
    try { prevTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null; } catch (e) { prevTarget = null; }
    try { target = warmCompileTarget(); } catch (e) { target = null; }
    try { if (target && renderer.setRenderTarget) renderer.setRenderTarget(target); } catch (e) { }
    try {
      renderer.compile(scene, camera);
      if (vmReady) { try { renderer.compile(vmScene, camera); } catch (e) { } }   // viewmodel has its own 3-light rig
    } finally {
      try { if (renderer.setRenderTarget) renderer.setRenderTarget(prevTarget); } catch (e) { }
      try { if (savedVis && typeof window.__warmRestoreAll === 'function') window.__warmRestoreAll(savedVis); } catch (e) { }
    }
    // compile() never uploads texture pixels: push every material map / shader uniform texture to the GPU now
    window.__warmUploadTextures();
    const after = (renderer.info && renderer.info.programs) ? renderer.info.programs.length : 0;
    const rep = window.__warmReport;
    rep.runs++; rep.programsBefore = before; rep.programsAfter = after; rep.lastMs = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0; rep.ms += rep.lastMs; rep.compileMs = (rep.compileMs || 0) + rep.lastMs;
  } catch (e) { }
};
/* full base warm frame: renders through the real post chain (renderFn) once with frustum culling disabled so every
   visible object in the room + viewmodel uploads its geometry buffers and textures during the loader. */
window.__warmFull = () => {
  adoptViewmodel();
  const savedCull = [];
  warmNoCullToggle(true, savedCull);
  // make sure the low-res downsample pass also compiles during warm-up even if the saved retro amount is 0
  const warmRetro = !!(retroPass && retroRT && POST.on && composer);
  const savedRetro = warmRetro ? retroPass.enabled : false;
  if (warmRetro) retroPass.enabled = true;
  try {
    const __wf0 = performance.now();
    if (typeof renderFn === 'function' && renderFn) renderFn(); else renderer.render(scene, camera);
    try { window.__warmReport.fullMs += performance.now() - __wf0; } catch (eR3) { }
  } finally {
    if (warmRetro) retroPass.enabled = savedRetro;
    warmNoCullToggle(false, savedCull);
  }
  const __wu0 = performance.now();
  try { window.__warmUploadTextures(); } catch (e) { }
  try { window.__warmReport.uploadMs += performance.now() - __wu0; } catch (eR4) { }
};
/* Warm the SSAO normal/depth override pass: SSAOPass renders the whole scene with scene.overrideMaterial =
   MeshNormalMaterial, whose per-geometry variants (skinning/instancing/morph/fog/...) are NOT touched by
   renderer.compile(scene,camera) (that only compiles each object's own material). Rendering it once with every
   visible mesh non-culled compiles every MeshNormalMaterial variant up front instead of stalling on the first
   camera turn / stage start. */
window.__warmOverridePass = () => {
  const __wo0 = performance.now();
  try {
    if (!ssaoPass || !ssaoPass.normalMaterial || !renderer || !scene || !camera) return;
    if (!POST.on) return;   // SSAO normal pass is not used when post processing is off
    const savedFrustum = [];
    scene.traverse(o => { if (o.isMesh && o.frustumCulled) { savedFrustum.push(o); o.frustumCulled = false; } });
    let prevTarget = null;
    try { prevTarget = renderer.getRenderTarget ? renderer.getRenderTarget() : null; } catch (e) { prevTarget = null; }
    const prevAuto = renderer.autoClear;
    const prevOverride = scene.overrideMaterial;
    let prevClear = null, prevAlpha = 1;
    try { prevClear = new THREE.Color(); renderer.getClearColor(prevClear); prevAlpha = renderer.getClearAlpha(); } catch (e) { prevClear = null; }
    try {
      scene.overrideMaterial = ssaoPass.normalMaterial;
      renderer.autoClear = true;
      let target = null;
      try { target = ssaoPass.normalRenderTarget || ssaoBeautyRT || null; } catch (e) { target = null; }
      try { renderer.setRenderTarget(target); } catch (e) { }
      try { renderer.setClearColor(0x7777ff, 1); } catch (e) { }
      renderer.render(scene, camera);
    } catch (e) { }
    scene.overrideMaterial = prevOverride;
    renderer.autoClear = prevAuto;
    try { renderer.setRenderTarget(prevTarget); } catch (e) { }
    try { if (prevClear) { renderer.setClearColor(prevClear, prevAlpha); } } catch (e) { }
    for (let i = 0; i < savedFrustum.length; i++) savedFrustum[i].frustumCulled = true;
  } catch (e) { }
  try { window.__warmReport.overrideMs += performance.now() - __wo0; } catch (eR5) { }
};
window.__warmForceAll = () => {
  const saved = [];
  const forceDesc = (o) => {
    const ch = o.children;
    for (let i = 0; i < ch.length; i++) {
      const c = ch[i];
      if (!c || c.isLight || c.isCamera || (c.userData && c.userData.warmKit)) continue;
      if (c.visible === false) { saved.push(c); c.visible = true; }
      forceDesc(c);
    }
  };
  const hasLight = (o) => { let found = false; try { o.traverse(x => { if (x && x.isLight) found = true; }); } catch (e) { } return found; };
  const sweep = (roots) => {
    if (!roots) return;
    for (let i = 0; i < roots.length; i++) {
      const c = roots[i];
      if (!c || c.isLight || c.isCamera || (c.userData && c.userData.warmKit)) continue;
      if (c.visible === true) {
        forceDesc(c);
      } else {
        const renderable = c.isMesh || c.isSprite || c.isPoints || c.isLine;
        if (renderable) { saved.push(c); c.visible = true; }
        else if (!hasLight(c)) { saved.push(c); c.visible = true; forceDesc(c); }
      }
    }
  };
  sweep(scene.children);
  if (vmReady) sweep(vmScene.children);
  return saved;
};
window.__warmRestoreAll = (saved) => {
  if (!saved) return;
  for (let i = saved.length - 1; i >= 0; i--) { try { saved[i].visible = false; } catch (e) { } }
};
globalThis.__post = {
  get on() { return POST.on; }, get available() { return POST.available; }, get quality() { return QUALITY.high; },
  get composer() { return composer; }, get bloom() { return bloomPass; }, get final() { return finalPass; }, get ssao() { return ssaoPass; },
  get beauty() { return beautyPass; }, get god() { return godPass; }, get fxaa() { return fxaaPass; }, get vmReady() { return vmReady; },
  get env() { return envRT && envRT.texture; }, get exposure() { return TONE_EXPOSURE; },
  get msaa() { return MSAA.samples; }, get msaaMax() { return MSAA.max; }, get ssaoScale() { return (ssaoPass && ssaoPass._aoScale) || 1; },
  rebuildIBL: () => buildIBL(), setQuality: (h) => applyQuality(h), resize: () => sizePost()
};
/* expose the FPS guard toggle hooks that part_17/settings expect (auto-quality button was a no-op without this) */
try {
  if (typeof window !== 'undefined') {
    window.__fpsguard = {
      get auto() { return typeof FPSG !== 'undefined' ? FPSG.auto : true; },
      setAuto: (v) => { if (typeof fpsGuardSetAuto === 'function') fpsGuardSetAuto(v); },
      state: () => ({ step: FPSG.step, pr: +(FPSG.steps[FPSG.step] || 0).toFixed(3), basePR: +FPSG.basePR.toFixed(2), ema: +FPSG.ema.toFixed(4), auto: FPSG.auto, shadowLow: FPSG.shadowLow })
    };
  }
} catch (e) { }
addEventListener('resize', () => {
  const cap = (typeof QLEVEL !== 'undefined' && QLEVEL.cap) ? QLEVEL.cap : (QUALITY.high ? (IS_MOBILE ? 1.25 : 1.75) : 1);
  const basePR = Math.max(0.45, Math.min(devicePixelRatio || 1, cap));
  let pr = basePR;
  // keep the FPS guard's current step-down across window resizes instead of resetting to full resolution
  if (typeof FPSG !== 'undefined' && FPSG && FPSG.steps) {
    FPSG.basePR = basePR;
    FPSG.steps = [basePR, basePR * 0.86, basePR * 0.72, basePR * 0.58];
    pr = Math.min(basePR, FPSG.steps[FPSG.step] || basePR);
  }
  if (renderer.getPixelRatio() !== pr) { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); }
  sizePost();
});
window.__room.setPost = v => {
  if (!POST.available) return;
  POST.on = !!v;
  if (POST.on) sizePost();
  syncPostFlags();
};
window.__room.post = POST;



/* ================= ULTRA+ SHOWCASE MODE (opt-in / auto-enabled on strong desktops): path-traced-style lighting + post ================= */
const ULTRA = { on: false, supported: false, fallback: false, prevLevel: 0, reason: '', auto: false, autoEnabled: false, autoEligible: false };
let ultraPulse = 0, ultraSlowT = 0, ultraLastMs = 0;
const UltraShader = {
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uPulse: { value: 0 }, uTime: { value: 0 }, uOn: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uPulse, uTime, uOn;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec2 uv = vUv; vec2 d = uv - 0.5; float r2 = dot(d, d); float r = sqrt(r2);
      vec2 off = d * uOn * (0.0020 + 0.0050 * r2 + uPulse * 0.040) * (0.4 + r * 2.2);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + off).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - off).b;
      // lens glow halo: 5-tap bloom spill around bright highlights
      if (uOn > 0.001) {
        vec3 halo = vec3(0.0);
        vec2 px = 1.0 / uRes;
        for (int i = 0; i < 5; i++) {
          float a = float(i) * 1.2566;
          vec2 o = vec2(cos(a), sin(a)) * px * (3.0 + 6.0 * r);
          halo += max(texture2D(tDiffuse, uv + o).rgb - 0.62, 0.0);
        }
        col += halo * 0.042 * uOn;
      }
      // cinematic scope vignette + warm radial impact pulse
      float vig = smoothstep(0.92, 0.30, r * 1.35);
      col *= mix(1.0, 0.55 + 0.45 * vig, uOn);
      col += vec3(0.95, 0.82, 0.66) * uPulse * 0.10 * pow(1.0 - clamp(r * 1.3, 0.0, 1.0), 3.0);
      col += (hash(uv * uRes + fract(uTime * 9.1) * 73.3) - 0.5) * 0.018 * uOn;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`
};
function ultraCapability() {
  let ok = false, why = '';
  try {
    const caps = renderer.capabilities;
    if (!caps || !caps.isWebGL2) return { ok: false, why: 'WebGL2 required' };
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return { ok: false, why: 'software renderer' };
    if (!gl.getExtension('EXT_color_buffer_half_float') && !gl.getExtension('EXT_color_buffer_float')) return { ok: false, why: 'no float render targets' };
    if ((caps.maxTextureSize || 0) < 4096) return { ok: false, why: 'texture limit' };
    if (!(POST.available && composer)) return { ok: false, why: 'post chain unavailable' };
    ok = true;
  } catch (e) { ok = false; why = 'probe failed'; }
  return { ok, why };
}
/* strong-desktop heuristic for auto-enabling ULTRA+ on boot: genuine RTX 20/30/40/50, RX 6800+, Apple M2+, Arc A5-7+,
   never software renderers / mobile / low-core machines. A user's explicit ON/OFF choice is stored in SET (part_17). */
function ultraAutoEligible() {
  try {
    if (IS_MOBILE) return false;
    const caps = renderer.capabilities;
    if (!caps || !caps.isWebGL2) return false;
    const gl = renderer.getContext(), dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    if (!gpu || /swiftshader|llvmpipe|software|basic render/i.test(gpu)) return false;
    const g = gpu.toLowerCase();
    const strong = /rtx\s?(20[6-9]\d|2[1-9]\d\d|[345]\d{3})|rx\s?(6[89]\d\d|[79]\d{3})|apple m[2-9]|arc a[5-7]|radeon\s?pro/.test(g);
    if (!strong) return false;
    const nav = (typeof navigator !== 'undefined') ? navigator : null;
    if (nav && nav.hardwareConcurrency && nav.hardwareConcurrency < 6) return false;
    if (nav && nav.deviceMemory && nav.deviceMemory < 4) return false;
    return true;
  } catch (e) { return false; }
}
ULTRA.autoEligible = ultraAutoEligible();
function ultraBuildPass() {
  if (ultraPass || !POST.available || !composer) return;
  try {
    ultraPass = new THREE.ShaderPass(UltraShader);
    composer.addPass(ultraPass);          // after FinalGrade: works on the display-ready image
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    ultraPass.uniforms.uRes.value.set(Math.max(1, Math.floor(s.x)), Math.max(1, Math.floor(s.y)));
    ultraPass.enabled = false;
  } catch (err) { console.warn('ULTRA pass unavailable', err); ultraPass = null; }
}
function ultraEnvIntensity(mult) {
  const base = mult || 1;
  scene.traverse(o => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (let i = 0; i < ms.length; i++) { const m = ms[i]; if (m && m.isMeshStandardMaterial) m.envMapIntensity = (m.metalness > 0.5 ? ENV_METAL : ENV_DIELECTRIC) * ENV_INTENSITY_SCALE * base; }
  });
}
function ultraBakeGI(iter) {
  // bounced captures: each pass re-lights the room with its own bounce map -> fake multi-bounce GI.
  // The FIRST capture is synchronous (the env map must exist before the next frame renders); the extra
  // refinement captures are deferred to idle/timeout slices so a manual/auto ULTRA boot does not stall
  // the loader (or a settings toggle) on 2-3 back-to-back IBL cube captures. Chain stops if ULTRA turns off.
  try {
    buildIBL();
    if (vmReady && envRT) vmScene.environment = envRT.texture;
    let extra = Math.max(0, (Math.round(+iter || 1) || 1) - 1);
    const stepRefine = () => {
      extra--;
      try { buildIBL(); if (vmReady && envRT) vmScene.environment = envRT.texture; } catch (e) { }
      if (extra > 0 && ULTRA.on) scheduleRefine();
    };
    const scheduleRefine = () => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(stepRefine, { timeout: 600 });
      else setTimeout(stepRefine, 60);
    };
    if (extra > 0 && ULTRA.on) scheduleRefine();
  } catch (e) { }
}
function ultraImpact(s) {
  if (!ULTRA.on) return;
  ultraPulse = Math.min(1.6, Math.max(ultraPulse, s || 1));
}
function ultraTick() {
  const now = performance.now();
  const rdt = Math.min(0.1, Math.max(0, (now - ultraLastMs) / 1000)); ultraLastMs = now;
  if (ultraPass) {
    ultraPass.uniforms.uTime.value = totalT;
    if (ultraPulse > 0) { ultraPulse = Math.max(0, ultraPulse - rdt * 2.6); ultraPass.uniforms.uPulse.value = ultraPulse; }
  }
  if (!ULTRA.on) return;
  // slow-device fallback: needs ~3.5s of sustained <30 fps (decays quickly when frames recover) so one janky frame never disables it
  if (rdt > 0.034) ultraSlowT += rdt; else ultraSlowT = Math.max(0, ultraSlowT - rdt * 0.75);
  if (ultraSlowT > 3.5 && !ULTRA.fallback) {
    // the device can't hold it: fall back to maxed-out raster/post instead of stuttering
    ULTRA.fallback = true; ULTRA.reason = 'slow device';
    applyQualityLevel(IS_MOBILE ? 7 : 8, true);
    applyPostPlan(QLEVEL.level, POST.on && !!composer, true);   // SSAO off + MSAA moved back onto the composer buffers
    if (godPass) godPass.enabled = false;
    if (typeof showToast === 'function') showToast('ULTRA+ AUTO-FALLBACK · SHOWCASE LITE', false);
  }
}
function setUltra(on, quiet, auto) {
  on = !!on;
  const probe = ultraCapability();
  ULTRA.supported = probe.ok;
  if (on && !probe.ok) { ULTRA.fallback = true; ULTRA.reason = probe.why; }
  else { ULTRA.fallback = false; if (on) ULTRA.reason = ''; }
  const was = ULTRA.on;
  ULTRA.on = on;
  ULTRA.auto = on ? !!auto : false;
  ULTRA.autoEnabled = on && !!auto;
  if (on) {
    if (!was) ULTRA.prevLevel = QLEVEL.level;
    applyQualityLevel(10, true);
    if (!ultraPass) ultraBuildPass();
    if (ultraPass) { ultraPass.enabled = true; ultraPass.uniforms.uOn.value = 1; }
    if (bloomPass) { bloomPass.enabled = true; try { bloomPass.strength = BLOOM_PLAN.ultra.strength * retroBloomMul(); bloomPass.threshold = BLOOM_PLAN.ultra.threshold; bloomPass.radius = BLOOM_PLAN.ultra.radius; } catch (e) { } }
    if (godPass) godPass.enabled = !IS_MOBILE || false;
    if (fxaaPass) fxaaPass.enabled = !RETRO._pixelOn;
    if (ssaoPass && !IS_MOBILE && !ULTRA.fallback) { try { applySSAOPlan(SSAO_PLAN.ultra); } catch (e) { } }
    if (typeof dustPts !== 'undefined') dustPts.visible = true;
    if (typeof winBeam !== 'undefined') winBeam.visible = !IS_MOBILE;
    if (typeof livingBeams !== 'undefined') livingBeams.visible = true;
    if (typeof livingDust !== 'undefined') livingDust.visible = true;
    ultraEnvIntensity(1.55);
    if (!ULTRA.fallback) { ultraBakeGI(IS_MOBILE ? 2 : 3); try { if (sun && sun.shadow && !IS_MOBILE && sun.shadow.mapSize.x < 2048) setShadowCaster(sun, true, 2048); if (sun && sun.shadow) sun.shadow.radius = 4.2; } catch (e) { } }
    ultraSlowT = 0; ultraLastMs = performance.now();
    document.body.classList.add('ultra');
    try { applyRetroState(); } catch (e) { }
    if (!quiet && typeof showToast === 'function') showToast(ULTRA.fallback ? 'ULTRA+ UNAVAILABLE (' + String(ULTRA.reason).toUpperCase() + ') · MAX RASTER SHOWCASE' : 'ULTRA+ SHOWCASE ON', true);
  } else {
    if (ultraPass) { ultraPass.enabled = false; ultraPass.uniforms.uOn.value = 0; ultraPass.uniforms.uPulse.value = 0; }
    ultraPulse = 0;
    if (typeof dustPts !== 'undefined') dustPts.visible = false;
    if (typeof winBeam !== 'undefined') winBeam.visible = false;
    if (typeof livingBeams !== 'undefined') livingBeams.visible = false;
    if (typeof livingDust !== 'undefined') livingDust.visible = false;
    ultraEnvIntensity(1);
    applyQualityLevel(ULTRA.prevLevel || QLEVEL.auto, true);
    if (was) buildIBL();            // back to the single-bounce environment
    document.body.classList.remove('ultra');
    try { applyRetroState(); } catch (e) { }
    if (!quiet && typeof showToast === 'function') showToast('ULTRA+ OFF', false);
  }
  if (typeof window !== 'undefined' && typeof window.__settingsRefresh === 'function') { try { window.__settingsRefresh(); } catch (e) { } }
  return ULTRA.on;
}
/* automatic strong-PC boot decision lives in part_17 (it owns SET + persistence); __retro/probe helpers are exposed here */
globalThis.__ultra = {
  get on() { return ULTRA.on; }, get fallback() { return ULTRA.fallback; }, get supported() { return ULTRA.supported; },
  get reason() { return ULTRA.reason; }, get pass() { return ultraPass; },
  get auto() { return ULTRA.auto; }, get autoEnabled() { return ULTRA.autoEnabled; }, get autoEligible() { return ULTRA.autoEligible; },
  probe: ultraCapability, autoCheck: ultraAutoEligible, set: setUltra, impact: ultraImpact,
  state: () => ({
    on: ULTRA.on, fallback: ULTRA.fallback, supported: ULTRA.supported, reason: ULTRA.reason, level: QLEVEL.level,
    pulse: +ultraPulse.toFixed(2), pass: !!ultraPass, bloom: bloomPass ? +bloomPass.strength.toFixed(2) : null,
    auto: ULTRA.auto, autoEnabled: ULTRA.autoEnabled, autoEligible: ULTRA.autoEligible,
    manual: !!(typeof window !== 'undefined' && window.__settings && window.__settings.SET && window.__settings.SET.v && window.__settings.SET.v.ultraManual)
  })
};

dummyNoop();
function dummyNoop() { /* keeps closure ordering explicit */ }
