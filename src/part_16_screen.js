/* ================= DESK PC · REAL-TIME MONITOR + BAREBONES OS =================
   - The desk monitor is a live 2D-canvas desktop (wallpaper / taskbar / clock / windows) drawn to a CanvasTexture.
   - Seated + E (or O for Settings) enters PC focus: controls lock, pointer lock is released safely, and a full-screen
     barebones OS overlay opens with a real iframe Browser app and an in-OS Settings app bound to window.__settings.
   - Voice chat is untouched; the monitor is a local live OS display. */
const PC16 = {
  focus: false, prevSeated: false, prevCursor: false, hadLock: false, eSup: 0,
  plane: null, tex: null, canvas: null, ctx: null, wall: null, monitorBuilt: false,
  dirty: true, drawAcc: 0, lastClock: '',
  panel: null, statusEl: null,
  osBuilt: false, osOpen: false, osEl: null, windowsEl: null, startEl: null, clockEl: null, startBtn: null,
  wins: new Map(), zTop: 20, activeApp: '', startOpen: false, osModalOwned: false,
  browser: {
    hist: [], idx: -1, page: null, loading: false, blocked: false, blockedUrl: '', blockedReason: '',
    status: 'Start page', timer: 0, token: 0, frame: null, dom: null, suspended: false
  },
  settings: { dom: null, sync: null }
};

/* ---------- 3D monitor overlay plane (matches the main desk monitor in part_02_props) ---------- */
(() => {
  const ry = Math.PI + 0.06, dx = Math.sin(ry), dz = Math.cos(ry);
  const g = new THREE.PlaneGeometry(0.585, 0.325);
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
  const p = new THREE.Mesh(g, m);
  p.position.set(0.04 + dx * 0.0175, 1.074, 1.60 + dz * 0.0175);
  p.rotation.y = ry;
  p.renderOrder = 4; p.visible = false;
  p.matrixAutoUpdate = false; p.updateMatrix();
  (typeof worldRoot !== 'undefined' ? worldRoot : scene).add(p);
  PC16.plane = p;
})();

function pc16Clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function pc16ClockStr() {
  const d = new Date();
  const h = d.getHours(), m = d.getMinutes();
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}
function pc16IsField(el) {
  try {
    if (!el) return false;
    const t = el.tagName;
    return !!(t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || el.isContentEditable);
  } catch (e) { return false; }
}
function pc16RRPath(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
function pc16FillRR(g, x, y, w, h, r, fill) { pc16RRPath(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); }
function pc16StrokeRR(g, x, y, w, h, r, stroke, lw) {
  pc16RRPath(g, x, y, w, h, r); g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke();
}
function pc16FitText(g, txt, maxW) {
  txt = String(txt == null ? '' : txt);
  if (g.measureText(txt).width <= maxW) return txt;
  let lo = 0, hi = txt.length;
  const suf = '…';
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (g.measureText(txt.slice(0, mid) + suf).width <= maxW) lo = mid; else hi = mid - 1;
  }
  return lo > 0 ? txt.slice(0, lo) + suf : suf;
}

/* ================= LIVE MONITOR CANVAS TEXTURE ================= */
function pc16BuildWall() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 1024, 576);
  grd.addColorStop(0, '#081120'); grd.addColorStop(0.48, '#0c1b36'); grd.addColorStop(1, '#171133');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 576);
  let rg = g.createRadialGradient(800, 90, 10, 800, 90, 430);
  rg.addColorStop(0, 'rgba(66,140,255,.34)'); rg.addColorStop(1, 'rgba(66,140,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 1024, 576);
  rg = g.createRadialGradient(120, 500, 10, 120, 500, 370);
  rg.addColorStop(0, 'rgba(160,84,255,.26)'); rg.addColorStop(1, 'rgba(160,84,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 1024, 576);
  g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 1;
  for (let x = 0; x < 1024; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 576); g.stroke(); }
  for (let y = 0; y < 576; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  g.textAlign = 'right'; g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(255,255,255,.05)'; g.font = '800 92px "Segoe UI",system-ui,Arial'; g.fillText('ROOM OS', 1000, 300);
  g.font = '600 20px "Segoe UI",system-ui,Arial'; g.fillStyle = 'rgba(190,215,255,.11)'; g.fillText('LIVE DESKTOP', 1000, 338);
  return c;
}
function pc16BuildMonitor() {
  if (PC16.monitorBuilt) return;
  PC16.monitorBuilt = true;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const ctx = c.getContext('2d');
  PC16.canvas = c; PC16.ctx = ctx; PC16.wall = pc16BuildWall();
  let t = null;
  try {
    t = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding !== undefined) t.encoding = THREE.sRGBEncoding;
    t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    if (THREE.ClampToEdgeWrapping !== undefined) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
  } catch (e) { t = null; }
  PC16.tex = t;
  if (PC16.plane && t) {
    const m = PC16.plane.material;
    if (m.map && m.map !== t) { try { m.map.dispose(); } catch (e) { } }
    m.map = t;
    if (m.color && m.color.setRGB) m.color.setRGB(1, 1, 1);
    m.needsUpdate = true;
    PC16.plane.visible = true;         // covers the static deskTex monitor screen as soon as the OS is ready
  }
  pc16DrawMonitor();
}

function pc16DrawMonitor() {
  const g = PC16.ctx; if (!g) return;
  const W = 1024, H = 576;
  const b = PC16.browser;
  PC16.dirty = false;
  g.save();
  g.clearRect(0, 0, W, H);
  if (PC16.wall) g.drawImage(PC16.wall, 0, 0); else { g.fillStyle = '#0c1528'; g.fillRect(0, 0, W, H); }

  /* desktop icons */
  const icons = [['Browser', 'B', '#3d8bff', '#1f4fd8'], ['Settings', '⚙', '#8a94a8', '#4d5568']];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 2; i++) {
    const ix = 36, iy = 34 + i * 108;
    const grd = g.createLinearGradient(ix, iy, ix + 58, iy + 58);
    grd.addColorStop(0, icons[i][2]); grd.addColorStop(1, icons[i][3]);
    pc16FillRR(g, ix, iy, 58, 58, 15, grd);
    g.fillStyle = '#fff'; g.font = '700 28px "Segoe UI",system-ui,Arial'; g.fillText(icons[i][1], ix + 29, iy + 30);
    g.font = '600 13px "Segoe UI",system-ui,Arial'; g.fillStyle = 'rgba(235,242,255,.92)';
    g.fillText(icons[i][0], ix + 29, iy + 74);
  }

  /* windows (bottom -> top z-order) */
  const list = [];
  if (PC16.wins && PC16.wins.size) PC16.wins.forEach(w => list.push(w));
  if (list.length > 1) list.sort((a, c) => (a.z || 0) - (c.z || 0));
  const TB = 50, areaH = H - TB;
  for (let i = 0; i < list.length; i++) pc16DrawWin(g, list[i], W, areaH);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';

  /* taskbar */
  g.fillStyle = 'rgba(7,10,18,.93)'; g.fillRect(0, H - TB, W, TB);
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, H - TB, W, 1);
  pc16FillRR(g, 14, H - TB + 8, 78, 34, 8, '#172746');
  pc16StrokeRR(g, 14, H - TB + 8, 78, 34, 8, 'rgba(120,170,255,.35)', 1.5);
  g.fillStyle = '#eaf1ff'; g.font = '700 13px "Segoe UI",system-ui,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('◈ START', 53, H - TB + 26);
  const tbApps = [['Browser', 'browser'], ['Settings', 'settings']];
  for (let i = 0; i < tbApps.length; i++) {
    const app = tbApps[i][1], open = PC16.wins && PC16.wins.has(app), act = open && PC16.activeApp === app;
    const bx = 104 + i * 132;
    pc16FillRR(g, bx, H - TB + 8, 124, 34, 8, act ? '#24406e' : (open ? '#14233c' : '#0d1526'));
    pc16StrokeRR(g, bx, H - TB + 8, 124, 34, 8, act ? '#5aa2ff' : 'rgba(160,190,255,.18)', act ? 2 : 1);
    g.fillStyle = act ? '#ffffff' : '#aebbd6'; g.font = '700 13px "Segoe UI",system-ui,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(tbApps[i][0].toUpperCase(), bx + 62, H - TB + 26);
  }
  g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = '#eaf1ff'; g.font = '700 18px Consolas,"Courier New",monospace';
  g.fillText(pc16ClockStr(), W - 20, H - TB + 26);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(170,195,240,.75)'; g.font = '600 11px "Segoe UI",system-ui,Arial';
  g.fillText('ROOM OS 1.0', 380, H - TB + 29);
  g.restore();
  if (PC16.tex) { try { PC16.tex.needsUpdate = true; } catch (e) { } }
}

function pc16DrawWin(g, w, W, areaH) {
  const b = PC16.browser;
  const aw = w.areaW > 0 ? w.areaW : 1280, ah = w.areaH > 0 ? w.areaH : 700;
  if (w.x === undefined || w.y === undefined) return;
  const sx = W / aw, sy = areaH / ah;
  const x = Math.max(0, Math.round((w.x || 0) * sx)), y = Math.max(0, Math.round((w.y || 0) * sy - 12));
  const ww = Math.max(80, Math.round((w.w || 600) * sx)), hh = Math.max(60, Math.round((w.h || 400) * sy));
  const active = PC16.activeApp === w.app;
  g.save();
  g.fillStyle = 'rgba(0,0,0,.42)'; pc16RRPath(g, x + 8, y + 12, ww, hh, 12); g.fill();
  pc16FillRR(g, x, y, ww, hh, 12, '#0e1424');
  g.save(); pc16RRPath(g, x, y, ww, hh, 12); g.clip();
  /* title bar */
  g.fillStyle = '#182136'; g.fillRect(x, y, ww, 34);
  g.fillStyle = '#eef3ff'; g.font = '700 15px "Segoe UI",system-ui,Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
  let title = w.app === 'browser' ? 'Browser' : 'Settings';
  if (w.app === 'browser' && b.page) title += ' — ' + (b.page.kind === 'url' ? pcBrowserHost(b.page.url) : b.page.kind === 'search' ? 'Search' : 'Start');
  g.fillText(pc16FitText(g, title, ww - 56), x + 14, y + 18);
  g.fillStyle = '#ff6b7a'; g.beginPath(); g.arc(x + ww - 20, y + 17, 5, 0, Math.PI * 2); g.fill();
  if (w.app === 'browser') pc16DrawBrowserPreview(g, b, x, y + 34, ww, hh - 34);
  else pc16DrawSettingsPreview(g, x, y + 34, ww, hh - 34);
  g.restore();
  pc16StrokeRR(g, x + 0.5, y + 0.5, ww - 1, hh - 1, 12, active ? 'rgba(90,162,255,.75)' : 'rgba(150,180,255,.25)', active ? 2 : 1.5);
  g.restore();
}

function pc16DrawBrowserPreview(g, b, x, y, w, h) {
  const page = b.page || { kind: 'home' };
  const k = pc16Clamp(w / 820, 0.65, 1.15);
  g.textAlign = 'left'; g.textBaseline = 'middle';
  /* toolbar */
  g.fillStyle = '#141c2e'; g.fillRect(x, y, w, 36 * k);
  const addrs = page.kind === 'url' ? page.url : page.kind === 'search' ? page.query : 'Start page';
  for (let i = 0; i < 4; i++) {
    g.fillStyle = 'rgba(160,185,230,.55)';
    g.beginPath(); g.arc(x + (16 + i * 22) * k, y + 18 * k, 4.5 * k, 0, Math.PI * 2); g.fill();
  }
  const abx = x + 106 * k, abw = Math.max(60, w - (106 + 42) * k);
  pc16FillRR(g, abx, y + 6 * k, abw, 24 * k, 7 * k, '#0a101d');
  g.fillStyle = '#dfe8fb'; g.font = '600 ' + Math.round(11.5 * k) + 'px "Segoe UI",system-ui,Arial';
  g.fillText(pc16FitText(g, addrs, abw - 16 * k), abx + 9 * k, y + 18.5 * k);
  /* status strip */
  g.fillStyle = '#0c1220'; g.fillRect(x, y + 36 * k, w, 21 * k);
  g.fillStyle = '#8fd0ff'; g.font = '700 ' + Math.round(9.5 * k) + 'px "Segoe UI",system-ui,Arial';
  g.fillText(pc16FitText(g, b.status || 'Start page', w * 0.62), x + 12 * k, y + 47 * k);
  g.textAlign = 'right'; g.fillStyle = 'rgba(160,185,230,.75)';
  g.fillText('↗ REAL TAB', x + w - 10 * k, y + 47 * k);
  const ty = y + 57 * k, th = h - 57 * k;
  g.textAlign = 'left';
  if (b.loading) {
    g.fillStyle = '#0d1526'; g.fillRect(x, ty, w, th);
    g.fillStyle = '#eaf1ff'; g.font = '700 ' + Math.round(16 * k) + 'px "Segoe UI",system-ui,Arial'; g.textAlign = 'center';
    g.fillText('Loading…', x + w / 2, ty + th / 2 - 8 * k);
    g.fillStyle = 'rgba(160,190,240,.75)'; g.font = '600 ' + Math.round(11 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText(pc16FitText(g, pcBrowserHost(page.url || ''), w * 0.8), x + w / 2, ty + th / 2 + 14 * k);
    g.textAlign = 'left';
  } else if (b.blocked) {
    g.fillStyle = '#170f16'; g.fillRect(x, ty, w, th);
    g.fillStyle = '#ffd9dd'; g.font = '800 ' + Math.round(18 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText('SITE BLOCKED EMBEDDING', x + 20 * k, ty + 36 * k);
    g.fillStyle = 'rgba(255,200,210,.8)'; g.font = '600 ' + Math.round(11 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText(pc16FitText(g, b.blockedUrl || page.url || '', w - 40 * k), x + 20 * k, ty + 58 * k);
    pc16FillRR(g, x + 20 * k, ty + 80 * k, Math.min(w - 40 * k, 190 * k), 32 * k, 8 * k, '#ff6b7a');
    g.fillStyle = '#1a0b10'; g.font = '800 ' + Math.round(11.5 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText('OPEN IN REAL TAB', x + 34 * k, ty + 96 * k);
  } else if (page.kind === 'url') {
    g.fillStyle = '#eef2f9'; g.fillRect(x, ty, w, th);
    g.fillStyle = '#182033'; g.font = '800 ' + Math.round(19 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText(pc16FitText(g, pcBrowserHost(page.url), w - 36 * k), x + 18 * k, ty + 34 * k);
    g.fillStyle = '#5c6b86'; g.font = '600 ' + Math.round(11 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText('LIVE PAGE · rendered in the PC browser window', x + 18 * k, ty + 58 * k);
    for (let i = 0; i < 7; i++) {
      const ly = ty + (88 + i * 22) * k; if (ly > y + h - 14) break;
      g.fillStyle = i % 3 === 0 ? '#b9c6dc' : '#d5ddeb';
      pc16FillRR(g, x + 18 * k, ly, (w - 36 * k) * (0.52 + (i % 4) * 0.11), 8 * k, 4 * k, g.fillStyle);
    }
  } else if (page.kind === 'search') {
    g.fillStyle = '#0e1528'; g.fillRect(x, ty, w, th);
    g.fillStyle = '#eaf2ff'; g.font = '800 ' + Math.round(18 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText(pc16FitText(g, 'SEARCH · ' + page.query, w - 36 * k), x + 18 * k, ty + 32 * k);
    const engines = ['DuckDuckGo', 'Google', 'Bing', 'YouTube', 'Wikipedia', 'OpenStreetMap'];
    for (let i = 0; i < engines.length; i++) {
      const ly = ty + (64 + i * 27) * k; if (ly > y + h - 12) break;
      g.fillStyle = 'rgba(90,162,255,.22)'; pc16FillRR(g, x + 18 * k, ly - 9 * k, Math.min(w - 36 * k, 95 * k), 20 * k, 6 * k, '#1b3158');
      g.fillStyle = '#cfe3ff'; g.font = '700 ' + Math.round(10.5 * k) + 'px "Segoe UI",system-ui,Arial';
      g.fillText(engines[i], x + 26 * k, ly + 1 * k);
      g.fillStyle = 'rgba(170,195,240,.55)'; g.font = '600 ' + Math.round(10 * k) + 'px "Segoe UI",system-ui,Arial';
      g.fillText('open in real tab ↗', x + Math.min(w - 36 * k, 95 * k) + 28 * k, ly + 1 * k);
    }
  } else {
    g.fillStyle = '#0e1528'; g.fillRect(x, ty, w, th);
    g.fillStyle = '#eef4ff'; g.font = '800 ' + Math.round(20 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText('ROOM BROWSER', x + 18 * k, ty + 36 * k);
    g.fillStyle = 'rgba(170,195,240,.7)'; g.font = '600 ' + Math.round(11 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText(pc16FitText(g, 'Search the web or enter a URL above', w - 36 * k), x + 18 * k, ty + 60 * k);
    const bms = ['EXAMPLE', 'OPENSTREETMAP', 'WIKIPEDIA', 'ARCHIVE'];
    const cols = w > 520 ? 2 : 1, bw = (w - 36 * k - (cols - 1) * 14 * k) / cols;
    for (let i = 0; i < bms.length; i++) {
      const bx = x + 18 * k + (i % cols) * (bw + 14 * k), by = ty + (84 + Math.floor(i / cols) * 58) * k;
      if (by > y + h - 30) break;
      pc16FillRR(g, bx, by, bw, 44 * k, 9 * k, '#16233d');
      pc16StrokeRR(g, bx, by, bw, 44 * k, 9 * k, 'rgba(120,170,255,.22)', 1);
      g.fillStyle = '#dbe8ff'; g.font = '700 ' + Math.round(11.5 * k) + 'px "Segoe UI",system-ui,Arial';
      g.fillText(bms[i], bx + 12 * k, by + 23 * k);
    }
  }
}

function pc16DrawSettingsPreview(g, x, y, w, h) {
  const k = pc16Clamp(w / 680, 0.68, 1.12);
  g.fillStyle = '#0b101c'; g.fillRect(x, y, w, h);
  let st = null;
  try { if (window.__settings && typeof window.__settings.state === 'function') st = window.__settings.state(); } catch (e) { }
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillStyle = '#eef4ff'; g.font = '800 ' + Math.round(17 * k) + 'px "Segoe UI",system-ui,Arial';
  g.fillText('SYSTEM SETTINGS', x + 18 * k, y + 28 * k);
  if (!st) {
    g.fillStyle = 'rgba(170,195,240,.75)'; g.font = '600 ' + Math.round(12 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText('Settings module not ready yet.', x + 18 * k, y + 58 * k);
    return;
  }
  let lk = false; try { lk = !!(window.__settings.SET && window.__settings.SET.v && window.__settings.SET.v.lockKeys); } catch (e) { }
  const lvl = (st.qualityLevel != null ? st.qualityLevel : 7);
  const rows = [
    ['HEAD', 'DISPLAY & QUALITY', '', -1],
    ['Quality level', String(lvl) + '/10' + (st.qualityOverride ? '' : ' · AUTO'), (lvl - 1) / 9],
    ['Auto quality', st.autoQuality ? 'ON' : 'OFF', -1],
    ['Retro FX', Number(st.retro || 0).toFixed(2), Number(st.retro || 0)],
    ['Dither', st.dither ? 'ON' : 'OFF', -1],
    ['Color grade', String(st.grade || 'natural').replace(/-/g, ' ').toUpperCase(), -1],
    ['Ultra+', (st.ultraState && st.ultraState.on) ? 'ON' : 'OFF', -1],
    ['Tab-key lock', lk ? 'ON' : 'OFF', -1],
    ['HEAD', 'AUDIO & CONTROLS', '', -1],
    ['Volume', Math.round(Number(st.vol || 0) * 100) + '%', Number(st.vol || 0)],
    ['Sound', st.muted ? 'MUTED' : 'ON', -1],
    ['Sensitivity', Number(st.sens || 1).toFixed(2), -1],
    ['Field of view', Math.round(Number(st.fov || 72)) + '°', -1],
    ['Smart camera lock', st.lockOn ? 'ON' : 'OFF', -1],
    ['Vibration', st.vibrate ? 'ON' : 'OFF', -1]
  ];
  let cy = y + 48 * k; const bottom = y + h - 8;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r[0] === 'HEAD') {
      if (cy + 12 > bottom) break;
      g.fillStyle = '#7fb2ff'; g.font = '800 ' + Math.round(10.5 * k) + 'px "Segoe UI",system-ui,Arial';
      g.fillText(r[1], x + 18 * k, cy + 6 * k); cy += 20 * k; continue;
    }
    const rowH = 23 * k; if (cy + rowH > bottom) break;
    g.fillStyle = 'rgba(22,32,54,.85)'; pc16FillRR(g, x + 14 * k, cy - 9 * k, w - 28 * k, 19 * k, 5 * k, 'rgba(21,31,53,.9)');
    g.fillStyle = '#c9d8f2'; g.font = '600 ' + Math.round(10.5 * k) + 'px "Segoe UI",system-ui,Arial';
    g.fillText(r[0], x + 23 * k, cy + 0.5 * k);
    g.textAlign = 'right'; g.fillStyle = '#f2f7ff';
    g.fillText(r[1], x + w - 23 * k, cy + 0.5 * k); g.textAlign = 'left';
    if (r[2] >= 0) {
      const bx = x + w * 0.50, bw = w * 0.26, by = cy + 5 * k;
      pc16FillRR(g, bx, by, bw, 4 * k, 2 * k, 'rgba(255,255,255,.12)');
      pc16FillRR(g, bx, by, Math.max(3, bw * pc16Clamp(r[2], 0, 1)), 4 * k, 2 * k, '#5aa2ff');
    }
    cy += rowH;
  }
}

/* ================= OS OVERLAY CSS ================= */
(function pc16InjectCss() {
  if (document.getElementById('pc16-os-style')) return;
  const st = document.createElement('style'); st.id = 'pc16-os-style';
  st.textContent = `
    body.pc-focus{cursor:default}
    body.pc-focus canvas{cursor:default !important}
    body.pc-focus #crosshair,body.pc-focus #hint,body.pc-focus #prompt{opacity:0 !important;visibility:hidden !important;pointer-events:none !important}
    body.pc-focus #mobile .m-ctl,body.pc-focus #mobile #m-look{opacity:0 !important;pointer-events:none !important}
    .pc-os-overlay{position:fixed;inset:0;z-index:9000;font-family:"Segoe UI",system-ui,-apple-system,sans-serif;color:#e8edf7;background:#070b14;
      visibility:hidden;opacity:0;pointer-events:none;overflow:hidden;user-select:none;-webkit-user-select:none;outline:none}
    .pc-os-overlay.pco-show{visibility:visible;opacity:1;pointer-events:auto}
    .pc-os-wall{position:absolute;inset:0;background:
      radial-gradient(1100px 620px at 78% 16%,rgba(74,144,255,.27),transparent 60%),
      radial-gradient(820px 540px at 14% 88%,rgba(160,88,255,.20),transparent 60%),
      linear-gradient(140deg,#0a1224 0%,#0d1a33 46%,#141131 100%);pointer-events:none}
    .pc-os-wall:after{content:"";position:absolute;inset:0;opacity:.55;
      background-image:linear-gradient(rgba(255,255,255,.028) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.028) 1px,transparent 1px);
      background-size:44px 44px}
    .pco-icons{position:absolute;left:18px;top:18px;display:flex;flex-direction:column;gap:8px;z-index:3}
    .pco-icon{display:flex;flex-direction:column;align-items:center;gap:6px;width:82px;padding:10px 4px 8px;border:1px solid transparent;border-radius:10px;
      background:transparent;color:#dfe7f8;font:600 11px/1.2 "Segoe UI",system-ui,sans-serif;cursor:pointer}
    .pco-icon:hover,.pco-icon:focus-visible{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.18);outline:none}
    .pco-ico{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px;line-height:1;color:#fff;
      box-shadow:0 8px 20px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.25)}
    .pco-ico.browser{background:linear-gradient(145deg,#3d8bff,#1f4fd8)}
    .pco-ico.settings{background:linear-gradient(145deg,#8a94a8,#4d5568)}
    .pco-wins{position:absolute;left:0;right:0;top:0;bottom:48px;z-index:5;pointer-events:none;overflow:hidden}
    .pco-win{position:absolute;display:flex;flex-direction:column;background:#0f1422;border:1px solid rgba(150,180,255,.22);border-radius:12px;
      box-shadow:0 26px 70px rgba(0,0,0,.6),0 0 0 1px rgba(0,0,0,.45);overflow:hidden;pointer-events:auto;user-select:text;-webkit-user-select:text}
    .pco-win.pco-active{border-color:rgba(90,162,255,.55);box-shadow:0 30px 80px rgba(0,0,0,.66),0 0 0 1px rgba(90,162,255,.25)}
    .pco-win.pco-max{border-radius:0;border-left:0;border-right:0;border-top:0}
    .pco-win-bar{flex:0 0 auto;height:36px;display:flex;align-items:center;gap:8px;padding:0 8px 0 12px;background:linear-gradient(180deg,#1b2640,#141c30);
      border-bottom:1px solid rgba(255,255,255,.08);cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}
    .pco-win-title{flex:1;min-width:0;font:700 12px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.03em;color:#edf3ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .pco-win-btns{display:flex;gap:5px;flex:0 0 auto}
    .pco-win-btn{width:26px;height:24px;border-radius:6px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#dfe7f8;
      font:700 12px/1 "Segoe UI",system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}
    .pco-win-btn:hover,.pco-win-btn:focus-visible{background:#ff5b6b;border-color:#ff8b96;color:#fff;outline:none}
    .pco-win-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;position:relative;background:#0b101c;overflow:hidden}
    .pco-resize{position:absolute;right:0;bottom:0;width:20px;height:20px;cursor:nwse-resize;touch-action:none;z-index:9;
      background:linear-gradient(135deg,transparent 48%,rgba(255,255,255,.3) 48%,rgba(255,255,255,.3) 55%,transparent 55%,transparent 66%,rgba(255,255,255,.3) 66%,rgba(255,255,255,.3) 73%,transparent 73%)}
    .pco-start{position:absolute;left:10px;bottom:56px;z-index:60;width:230px;padding:10px;border-radius:12px;background:rgba(12,17,30,.97);
      border:1px solid rgba(150,180,255,.28);box-shadow:0 22px 60px rgba(0,0,0,.65);display:none;backdrop-filter:blur(12px)}
    .pco-start.open{display:block}
    .pco-start-h{padding:4px 6px 9px;font:700 9px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.24em;color:#9fb2d6;border-bottom:1px solid rgba(255,255,255,.09);margin-bottom:8px}
    .pco-start-item{display:flex;align-items:center;gap:9px;width:100%;padding:9px 10px;border-radius:8px;border:1px solid transparent;background:transparent;
      color:#e8eefc;font:600 12px/1 "Segoe UI",system-ui,sans-serif;text-align:left;cursor:pointer}
    .pco-start-item:hover,.pco-start-item:focus-visible{background:rgba(90,162,255,.16);border-color:rgba(90,162,255,.28);outline:none}
    .pco-start-item.danger{color:#ffb3ba}
    .pco-start-item.danger:hover{background:rgba(255,91,107,.16);border-color:rgba(255,91,107,.3)}
    .pco-taskbar{position:absolute;left:0;right:0;bottom:0;height:48px;z-index:70;display:flex;align-items:center;gap:8px;padding:0 10px;
      background:rgba(8,11,20,.93);border-top:1px solid rgba(255,255,255,.12);backdrop-filter:blur(12px)}
    .pco-tb-btn{height:34px;padding:0 13px;border-radius:8px;border:1px solid rgba(160,190,255,.18);background:rgba(17,28,48,.82);color:#dbe6fb;
      font:700 10px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;cursor:pointer;display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
    .pco-tb-btn:hover,.pco-tb-btn:focus-visible{background:rgba(90,162,255,.22);border-color:rgba(90,162,255,.45);outline:none}
    .pco-tb-btn.open{background:#14233c;color:#fff}
    .pco-tb-btn.active{background:#24406e;border-color:#5aa2ff;color:#fff}
    .pco-tb-btn.pco-startbtn{background:#172746;border-color:rgba(120,170,255,.35)}
    .pco-tb-apps{display:flex;gap:6px;align-items:center}
    .pco-tb-right{margin-left:auto;display:flex;align-items:center;gap:10px}
    #pco-clock{font:700 13px/1 Consolas,"Courier New",monospace;color:#eaf1ff;letter-spacing:.04em}
    #pco-exit-btn{background:rgba(255,91,107,.14);border-color:rgba(255,91,107,.35);color:#ffd6db}
    #pco-exit-btn:hover,#pco-exit-btn:focus-visible{background:#ff5b6b;border-color:#ff8b96;color:#fff}
    .pco-hint{position:absolute;right:14px;top:12px;z-index:2;padding:6px 10px;border-radius:7px;background:rgba(8,12,22,.62);
      border:1px solid rgba(150,180,255,.16);font:600 9px/1.3 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;color:#9fb2d6;pointer-events:none;text-align:right}
    /* browser app */
    .pco-win-body.pcb-wrap{display:flex;flex-direction:column}
    .pcb-bar{flex:0 0 auto;display:flex;align-items:center;gap:5px;padding:7px 8px;background:#141b2d;border-bottom:1px solid rgba(255,255,255,.08)}
    .pcb-btn{flex:0 0 auto;width:30px;height:30px;border-radius:7px;border:1px solid rgba(255,255,255,.13);background:rgba(255,255,255,.045);color:#dbe6fb;
      font:700 12px/1 "Segoe UI",system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}
    .pcb-btn:hover,.pcb-btn:focus-visible{background:rgba(90,162,255,.2);border-color:rgba(90,162,255,.45);outline:none}
    .pcb-btn:disabled{opacity:.35;cursor:default}
    .pcb-btn.pcb-go{width:auto;padding:0 10px;font-size:10px;letter-spacing:.1em}
    .pcb-btn.pcb-ext{color:#9fd2ff}
    .pcb-addr{flex:1 1 auto;min-width:60px;height:30px;padding:0 10px;border-radius:8px;border:1px solid rgba(140,170,255,.25);background:#0a0f1b;color:#e8eefc;
      font:500 12px/1 "Segoe UI",system-ui,sans-serif;outline:none;user-select:text;-webkit-user-select:text}
    .pcb-addr:focus{border-color:#5aa2ff;box-shadow:0 0 0 2px rgba(90,162,255,.2)}
    .pcb-status{flex:0 0 auto;display:flex;justify-content:space-between;gap:8px;padding:4px 10px;font:700 9px/1.3 "Segoe UI",system-ui,sans-serif;
      letter-spacing:.1em;color:#93a3c4;background:#0d1322;border-bottom:1px solid rgba(255,255,255,.06);white-space:nowrap;overflow:hidden}
    .pcb-status span:first-child{overflow:hidden;text-overflow:ellipsis}
    .pcb-view{position:relative;flex:1 1 auto;min-height:0;background:#0b1220;overflow:hidden}
    .pcb-frame{position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff;display:none;z-index:1}
    .pcb-frame.show{display:block}
    .pcb-page{position:absolute;inset:0;z-index:2;display:none;overflow:auto;padding:22px 24px;color:#e6edfb;user-select:text;-webkit-user-select:text;
      background:linear-gradient(160deg,#0e1526,#131d38 55%,#1a1436)}
    .pcb-page.show{display:block}
    .pcb-h1{margin:0 0 6px;font:800 22px/1.1 "Segoe UI",system-ui,sans-serif;letter-spacing:.04em;color:#fff}
    .pcb-p{margin:0 0 16px;font:500 12px/1.5 "Segoe UI",system-ui,sans-serif;color:#aebbd6;max-width:720px}
    .pcb-bm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;max-width:760px}
    .pcb-bm{display:flex;align-items:center;gap:8px;padding:10px;border-radius:10px;background:#16233d;border:1px solid rgba(120,170,255,.2)}
    .pcb-bm-main{flex:1;min-width:0;text-align:left;padding:4px 2px;border:0;background:transparent;color:#e8f0ff;font:700 12px/1.2 "Segoe UI",system-ui,sans-serif;cursor:pointer}
    .pcb-bm-main:hover{color:#8fc4ff}
    .pcb-bm-main small{display:block;margin-top:3px;font:500 9.5px/1.2 "Segoe UI",system-ui,sans-serif;color:#94a8cc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .pcb-bm-ext{flex:0 0 auto;padding:5px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#bfe0ff;font:700 10px/1 "Segoe UI";text-decoration:none}
    .pcb-bm-ext:hover{background:rgba(90,162,255,.2)}
    .pcb-res{display:flex;flex-direction:column;gap:8px;max-width:780px}
    .pcb-res-row{display:flex;align-items:center;gap:10px;padding:9px 11px;border-radius:9px;background:#141f36;border:1px solid rgba(120,170,255,.16)}
    .pcb-res-row a{font:700 12px/1.2 "Segoe UI",system-ui,sans-serif;color:#cfe4ff;text-decoration:none}
    .pcb-res-row a:hover{text-decoration:underline}
    .pcb-res-url{flex:1;min-width:0;font:500 10px/1.2 Consolas,"Courier New",monospace;color:#8497ba;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .pcb-try{flex:0 0 auto;padding:5px 9px;border-radius:6px;border:1px solid rgba(120,170,255,.3);background:rgba(90,162,255,.12);color:#cfe4ff;font:700 9px/1 "Segoe UI";cursor:pointer}
    .pcb-try:hover{background:rgba(90,162,255,.25)}
    .pcb-loading{position:absolute;inset:0;z-index:3;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#0d1526;color:#e8f0ff}
    .pcb-loading.show{display:flex}
    .pcb-spin{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.15);border-top-color:#5aa2ff;animation:pcbSpin .8s linear infinite}
    @keyframes pcbSpin{to{transform:rotate(360deg)}}
    .pcb-loading-t{font:600 12px/1.3 "Segoe UI",system-ui,sans-serif;color:#b8c7e4;max-width:80%;text-align:center;word-break:break-all}
    .pcb-msg{position:absolute;inset:0;z-index:4;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;
      background:linear-gradient(160deg,#1a1016,#0c101c);color:#f3e9ec}
    .pcb-msg.show{display:flex}
    .pcb-msg-ico{width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,107,122,.16);border:1px solid rgba(255,107,122,.4);color:#ffb7bf;font-size:20px}
    .pcb-msg-title{font:800 17px/1.2 "Segoe UI",system-ui,sans-serif;color:#fff}
    .pcb-msg-text{font:500 12px/1.5 "Segoe UI",system-ui,sans-serif;color:#d6b9c0;max-width:460px}
    .pcb-msg-url{font:500 10.5px/1.3 Consolas,"Courier New",monospace;color:#9aa8c4;max-width:90%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
      padding:5px 9px;border-radius:6px;background:rgba(255,255,255,.05);user-select:text;-webkit-user-select:text}
    .pcb-msg-btns{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:4px}
    .pcb-primary,.pcb-ghost{height:34px;padding:0 14px;border-radius:8px;font:700 10px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;cursor:pointer}
    .pcb-primary{background:#ff6b7a;border:1px solid #ff8b96;color:#1a0b10}
    .pcb-primary:hover{background:#ff8793}
    .pcb-ghost{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.2);color:#dfe6f5}
    .pcb-ghost:hover{background:rgba(255,255,255,.12)}
    /* settings app */
    .pco-win-body.pcs-body{overflow:auto;padding:14px 14px 22px;user-select:text;-webkit-user-select:text;background:#0b101c}
    .pcs-wrap{display:flex;flex-direction:column;gap:12px;max-width:760px;margin:0 auto}
    .pcs-sec{padding:11px 12px 12px;border-radius:11px;background:rgba(19,28,48,.86);border:1px solid rgba(140,170,255,.16)}
    .pcs-h{margin-bottom:8px;padding-bottom:7px;border-bottom:1px solid rgba(255,255,255,.08);font:800 9.5px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.22em;color:#8fb8ff}
    .pcs-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:36px;padding:4px 6px;border-radius:7px;font:700 10px/1.2 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;color:#cbd7ee}
    .pcs-row:hover{background:rgba(255,255,255,.025)}
    .pcs-row input[type=range]{flex:1 1 auto;min-width:80px;max-width:280px;accent-color:#5aa2ff;height:4px;cursor:pointer}
    .pcs-row b{flex:0 0 auto;min-width:58px;text-align:right;color:#fff;font:700 11px/1 Consolas,"Courier New",monospace;letter-spacing:0}
    .pcs-select{flex:0 1 210px;min-width:120px;height:30px;padding:0 8px;border-radius:7px;border:1px solid rgba(140,170,255,.28);background:#0a0f1b;color:#e8eefc;
      font:600 11px/1 "Segoe UI",system-ui,sans-serif;outline:none;cursor:pointer}
    .pcs-select:focus{border-color:#5aa2ff;box-shadow:0 0 0 2px rgba(90,162,255,.2)}
    .pcs-toggle,.pcs-chip{height:28px;min-width:58px;padding:0 11px;border-radius:7px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.05);
      color:#cbd7ee;font:700 9.5px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.1em;cursor:pointer}
    .pcs-toggle:hover,.pcs-chip:hover,.pcs-toggle:focus-visible,.pcs-chip:focus-visible{border-color:rgba(120,170,255,.55);outline:none}
    .pcs-toggle.on{background:#2c6bd6;border-color:#6aa8ff;color:#fff}
    .pcs-chip{color:#bfe0ff;border-color:rgba(120,170,255,.35);background:rgba(90,162,255,.1)}
    .pcs-qbtns{display:flex;align-items:center;gap:8px;flex:0 0 auto}
    .pcs-note{font:500 10px/1.5 "Segoe UI",system-ui,sans-serif;color:#94a3c2;padding:0 4px}
    @media (max-width:760px){
      .pco-icons{left:8px;top:8px}
      .pco-icon{width:66px;padding:7px 3px 6px;font-size:10px}
      .pco-ico{width:38px;height:38px;font-size:19px}
      .pco-taskbar{height:44px;gap:5px;padding:0 6px}
      .pco-wins{bottom:44px}
      .pco-tb-btn{height:32px;padding:0 9px;font-size:9px;letter-spacing:.04em}
      .pco-tb-btn.pco-startbtn{padding:0 8px}
      #pco-clock{font-size:11px}
      #pco-exit-btn{padding:0 9px}
      .pco-start{bottom:50px;width:210px}
      .pco-hint{display:none}
      .pcb-bar{padding:5px 6px;gap:4px}
      .pcb-btn{width:28px;height:28px}
      .pcb-btn.pcb-go{padding:0 7px}
      .pcb-addr{height:28px;padding:0 7px;font-size:11px}
      .pcb-page{padding:16px 14px}
      .pcs-row{flex-wrap:wrap;gap:6px 10px}
      .pcs-row input[type=range]{max-width:none}
      .pcs-select{flex:1 1 140px}
    }
  `;
  document.head.appendChild(st);
})();

/* compact focus HUD panel (#pc-panel) */
function pc16Panel() {
  if (PC16.panel) return PC16.panel;
  const el = document.createElement('div'); el.id = 'pc-panel';
  el.innerHTML = `
    <div class="pcp-head"><span class="pcp-kicker">DESK PC · LIVE MONITOR</span><button id="pc-close" class="modal-x" aria-label="Close PC">✕</button></div>
    <div id="pc-status" class="pcp-status">Barebones OS running · live on the desk monitor.</div>
    <div class="pcp-row"><button id="pc-open" class="primary-btn">OPEN DESKTOP</button><button id="pc-hint" class="ghost-btn">E — CLOSE PC</button></div>
    <div class="pcp-note">Use the on-screen desktop: Browser and Settings apps. Close with ✕ or press E when no text field is focused.</div>`;
  document.body.appendChild(el);
  const st = document.createElement('style');
  st.textContent = `#pc-panel{position:fixed;left:50%;bottom:54px;transform:translateX(-50%);z-index:40;width:min(430px,92vw);padding:12px 14px 11px;border-radius:4px;background:rgba(0,0,0,.94);border:1px solid rgba(255,255,255,.6);box-shadow:0 16px 44px rgba(0,0,0,.6);font:12px/1.35 "Segoe UI",system-ui,sans-serif;color:#f2f2f2;display:none;backdrop-filter:blur(10px)}
    #pc-panel.show{display:block}
    #pc-panel .pcp-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:7px}
    #pc-panel .pcp-kicker{font-size:9px;letter-spacing:.24em;color:#cfcfcf;font-weight:700}
    #pc-panel .pcp-status{padding:6px 9px;border-radius:2px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.18);font-size:11px;color:#d4d4d4;margin-bottom:8px}
    #pc-panel .pcp-row{display:flex;gap:8px;flex-wrap:wrap}
    #pc-panel .pcp-row .primary-btn,#pc-panel .pcp-row .ghost-btn{height:34px;padding:0 13px;font-size:9.5px;letter-spacing:.12em}
    #pc-panel .pcp-note{margin-top:7px;font-size:9.5px;color:#9a9a9a;line-height:1.35}
    body.mobile #pc-panel{width:min(360px,92vw);bottom:calc(190px + env(safe-area-inset-bottom,0px))}`;
  document.head.appendChild(st);
  PC16.panel = el; PC16.statusEl = el.querySelector('#pc-status');
  el.querySelector('#pc-close').addEventListener('click', e => { e.stopPropagation(); pc16ExitFocus(); });
  const openB = el.querySelector('#pc-open');
  if (openB) openB.addEventListener('click', e => { e.stopPropagation(); pcOsShow('desktop'); });
  el.addEventListener('pointerdown', e => e.stopPropagation());
  return el;
}

/* ================= BROWSER APP ================= */
const PCB_BOOKMARKS = [
  { name: 'Example', url: 'https://example.com/' },
  { name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/export/embed.html?bbox=-0.13%2C51.50%2C-0.11%2C51.51&layer=mapnik' },
  { name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page' },
  { name: 'Archive.org', url: 'https://archive.org/' }
];
const PCB_ENGINES = [
  { name: 'DuckDuckGo', url: q => 'https://duckduckgo.com/?q=' + encodeURIComponent(q) },
  { name: 'Google', url: q => 'https://www.google.com/search?q=' + encodeURIComponent(q) },
  { name: 'Bing', url: q => 'https://www.bing.com/search?q=' + encodeURIComponent(q) },
  { name: 'YouTube', url: q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) },
  { name: 'Wikipedia', url: q => 'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(q) },
  { name: 'OpenStreetMap', url: q => 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(q) }
];
function pcBrowserHost(url) {
  try { return new URL(String(url || '')).hostname.replace(/^www\./, '') || String(url || ''); }
  catch (e) { return String(url || ''); }
}
function pcBrowserEntryFromInput(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return { kind: 'home' };
  if (/^https?:\/\//i.test(s)) {
    try { const u = new URL(s); if (u.protocol === 'http:' || u.protocol === 'https:') return { kind: 'url', url: u.href }; } catch (e) { }
  } else if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) {
    if (!/\s/.test(s) && /^(localhost|\d{1,3}(?:\.\d{1,3}){3}|[a-z0-9\u00a1-\uffff-]+(?:\.[a-z0-9\u00a1-\uffff-]+)+)(?::\d{1,5})?(?:[\/?#].*)?$/i.test(s)) {
      try { const u = new URL('https://' + s); if (u.hostname && u.hostname.indexOf('.') > 0 || u.hostname === 'localhost') return { kind: 'url', url: u.href }; } catch (e) { }
    }
  }
  return { kind: 'search', query: s };
}
function pcBrowserEntryLabel(e) {
  if (!e) return '';
  if (e.kind === 'url') return e.url;
  if (e.kind === 'search') return e.query;
  return '';
}
function pcBrowserTargetURL(e) {
  if (!e) return '';
  if (e.kind === 'url') return e.url;
  if (e.kind === 'search') return 'https://duckduckgo.com/?q=' + encodeURIComponent(e.query || '');
  return '';
}
function pcBrowserMark() { PC16.dirty = true; }
function pcBrowserSetTitle() {
  const b = PC16.browser, e = b.page;
  let t = 'Browser';
  if (e) t += ' — ' + (e.kind === 'url' ? pcBrowserHost(e.url) : e.kind === 'search' ? 'Search' : 'Start');
  pcOsSetWinTitle('browser', t);
}
function pcBrowserClearFrame() {
  const b = PC16.browser;
  if (b.frame) {
    try { b.frame.src = 'about:blank'; } catch (e) { }
    if (b.frame.parentNode) { try { b.frame.parentNode.removeChild(b.frame); } catch (e) { } }
    b.frame = null;
  }
  if (b.timer) { clearTimeout(b.timer); b.timer = 0; }
}
function pcBrowserSyncChrome() {
  const b = PC16.browser, d = b.dom, e = b.page;
  pcBrowserSetTitle();
  if (!d) { pcBrowserMark(); return; }
  const label = pcBrowserEntryLabel(e);
  if (document.activeElement !== d.addr && d.addr.value !== label) d.addr.value = label;
  if (d.statusT && d.statusT.textContent !== b.status) d.statusT.textContent = b.status;
  if (d.back) d.back.disabled = !(b.idx > 0);
  if (d.fwd) d.fwd.disabled = !(b.idx >= 0 && b.idx < b.hist.length - 1);
  if (d.ext) d.ext.disabled = !pcBrowserTargetURL(e);
  pcBrowserMark();
}
function pcBrowserEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}
function pcBrowserBuildPage(pageEl, entry) {
  while (pageEl.firstChild) pageEl.removeChild(pageEl.firstChild);
  if (entry.kind === 'home') {
    pageEl.appendChild(pcBrowserEl('div', 'pcb-h1', 'ROOM BROWSER'));
    pageEl.appendChild(pcBrowserEl('div', 'pcb-p', 'Type a URL or search above. Pages that allow embedding open right here; sites that block iframes show an “Open in real tab” button. Use ↗ to always open the current page in a real browser tab.'));
    const grid = pcBrowserEl('div', 'pcb-bm-grid');
    for (let i = 0; i < PCB_BOOKMARKS.length; i++) {
      const bm = PCB_BOOKMARKS[i];
      const card = pcBrowserEl('div', 'pcb-bm');
      const main = pcBrowserEl('button', 'pcb-bm-main');
      main.type = 'button';
      main.appendChild(document.createTextNode(bm.name));
      const small = document.createElement('small'); small.textContent = pcBrowserHost(bm.url); main.appendChild(small);
      main.addEventListener('click', () => { pcBrowserNavigate({ kind: 'url', url: bm.url }, true); });
      const ext = pcBrowserEl('a', 'pcb-bm-ext', '↗');
      ext.href = bm.url; ext.target = '_blank'; ext.rel = 'noopener noreferrer'; ext.title = 'Open in real tab';
      card.appendChild(main); card.appendChild(ext); grid.appendChild(card);
    }
    pageEl.appendChild(grid);
    pageEl.appendChild(pcBrowserEl('div', 'pcb-p', 'Tip: some sites (search engines, banks, video sites) refuse to be embedded. Their links open in a real tab.'));
  } else if (entry.kind === 'search') {
    const q = String(entry.query || '');
    pageEl.appendChild(pcBrowserEl('div', 'pcb-h1', 'Web search'));
    pageEl.appendChild(pcBrowserEl('div', 'pcb-p', 'Choose a search engine for “' + q + '”. Links open in a real browser tab; “TRY HERE” attempts to embed it in this window (may be blocked).'));
    const list = pcBrowserEl('div', 'pcb-res');
    for (let i = 0; i < PCB_ENGINES.length; i++) {
      const eng = PCB_ENGINES[i], url = eng.url(q);
      const row = pcBrowserEl('div', 'pcb-res-row');
      const a = pcBrowserEl('a', '', eng.name); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = eng.name + ' ↗';
      const u = pcBrowserEl('span', 'pcb-res-url', url);
      const tryB = pcBrowserEl('button', 'pcb-try', 'TRY HERE'); tryB.type = 'button';
      tryB.addEventListener('click', () => { pcBrowserNavigate({ kind: 'url', url: url }, true); });
      row.appendChild(a); row.appendChild(u); row.appendChild(tryB); list.appendChild(row);
    }
    pageEl.appendChild(list);
  }
}
function pcBrowserRender() {
  const b = PC16.browser, d = b.dom, e = b.page;
  pcBrowserSyncChrome();
  if (!d) return;
  const isWeb = !!(e && e.kind === 'url');
  d.loadingEl.classList.toggle('show', !!b.loading);
  d.msgEl.classList.toggle('show', !!b.blocked && !b.loading);
  const showPage = !b.loading && !b.blocked && !isWeb;
  d.pageEl.classList.toggle('show', showPage);
  if (showPage) pcBrowserBuildPage(d.pageEl, e || { kind: 'home' });
  if (b.loading && d.loadingT) d.loadingT.textContent = 'Loading ' + (e && e.kind === 'url' ? pcBrowserHost(e.url) : 'page') + '…';
  if (b.blocked) {
    if (d.msgUrl) d.msgUrl.textContent = b.blockedUrl || (e && e.url) || '';
    if (d.msgText) d.msgText.textContent = b.blockedReason || 'The site refused to load inside the PC browser (X-Frame-Options / CSP) or timed out.';
  }
  if (b.frame) b.frame.classList.toggle('show', !b.blocked);
  pcBrowserMark();
}
function pcBrowserBlocked(url, reason) {
  const b = PC16.browser;
  ++b.token;
  b.loading = false; b.blocked = true; b.blockedUrl = url || ''; b.blockedReason = reason || 'The site refused to load inside the PC browser (X-Frame-Options / CSP) or timed out.';
  b.status = 'Blocked · ' + pcBrowserHost(url);
  pcBrowserClearFrame();
  pcBrowserRender();
}
function pcBrowserMountFrame(entry) {
  const b = PC16.browser, d = b.dom;
  if (!d) return;
  const f = document.createElement('iframe');
  f.className = 'pcb-frame show';
  f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads');
  f.setAttribute('referrerpolicy', 'no-referrer');
  f.setAttribute('title', 'Web page');
  const token = ++b.token;
  b.frame = f;
  f.addEventListener('load', () => {
    if (token !== b.token || !b.loading) return;
    if (b.timer) { clearTimeout(b.timer); b.timer = 0; }
    b.loading = false; b.blocked = false;
    b.status = 'Loaded · ' + pcBrowserHost(entry.url);
    pcBrowserRender();
  });
  f.addEventListener('error', () => {
    if (token !== b.token) return;
    pcBrowserBlocked(entry.url, 'Failed to load the page.');
  });
  d.view.appendChild(f);
  b.timer = setTimeout(() => {
    if (token !== b.token) return;
    if (b.loading) pcBrowserBlocked(entry.url, 'Timed out waiting for the site — it may block embedding (X-Frame-Options / CSP).');
  }, 4500);
  try { f.src = entry.url; } catch (e) { pcBrowserBlocked(entry.url, 'Invalid address.'); }
}
function pcBrowserNavigate(entry, push) {
  const b = PC16.browser;
  if (!entry || typeof entry !== 'object') entry = { kind: 'home' };
  if (push !== false) {
    if (b.idx < b.hist.length - 1) b.hist = b.hist.slice(0, b.idx + 1);
    b.hist.push(entry); b.idx = b.hist.length - 1;
  } else if (!b.hist.length) {
    b.hist = [entry]; b.idx = 0;
  }
  ++b.token;
  b.blocked = false; b.blockedUrl = ''; b.blockedReason = ''; b.loading = false;
  pcBrowserClearFrame();
  b.page = entry;
  if (entry.kind === 'url') {
    b.loading = true;
    b.status = 'Loading · ' + pcBrowserHost(entry.url);
    if (b.dom) pcBrowserMountFrame(entry);
  } else {
    b.status = entry.kind === 'search' ? ('Search · ' + entry.query) : 'Start page';
  }
  pcBrowserRender();
}
function pcBrowserGoFromInput() {
  const b = PC16.browser, d = b.dom;
  if (!d) return;
  const entry = pcBrowserEntryFromInput(d.addr.value);
  const label = pcBrowserEntryLabel(entry);
  if (label && d.addr) d.addr.value = label;
  try { d.addr.blur(); } catch (e) { }
  try { if (PC16.osOpen && PC16.osEl) PC16.osEl.focus({ preventScroll: true }); } catch (e) { }
  pcBrowserNavigate(entry, true);
}
function pcBrowserExternal() {
  const b = PC16.browser, e = b.blocked ? { kind: 'url', url: b.blockedUrl } : b.page;
  const url = pcBrowserTargetURL(e);
  if (!url) return false;
  try { window.open(url, '_blank', 'noopener'); } catch (err) { }
  return true;
}
function pcBrowserMount(bodyEl) {
  const b = PC16.browser;
  bodyEl.classList.add('pcb-wrap');
  bodyEl.innerHTML = `
    <div class="pcb-bar">
      <button type="button" class="pcb-btn" data-pcb="back" title="Back" aria-label="Back">◀</button>
      <button type="button" class="pcb-btn" data-pcb="fwd" title="Forward" aria-label="Forward">▶</button>
      <button type="button" class="pcb-btn" data-pcb="reload" title="Reload" aria-label="Reload">⟳</button>
      <button type="button" class="pcb-btn" data-pcb="home" title="Home" aria-label="Home">⌂</button>
      <input class="pcb-addr" type="text" inputmode="url" spellcheck="false" autocomplete="off" placeholder="Search or enter address" aria-label="Address or search">
      <button type="button" class="pcb-btn pcb-go" data-pcb="go" title="Go">GO</button>
      <button type="button" class="pcb-btn pcb-ext" data-pcb="ext" title="Open in real tab" aria-label="Open in real tab">↗</button>
    </div>
    <div class="pcb-status"><span class="pcb-status-t">Start page</span><span>ROOM BROWSER · LIVE</span></div>
    <div class="pcb-view">
      <div class="pcb-page"></div>
      <div class="pcb-loading"><div class="pcb-spin"></div><div class="pcb-loading-t">Loading…</div></div>
      <div class="pcb-msg">
        <div class="pcb-msg-ico">⚠</div>
        <div class="pcb-msg-title">This site can’t be embedded</div>
        <div class="pcb-msg-text"></div>
        <div class="pcb-msg-url"></div>
        <div class="pcb-msg-btns">
          <button type="button" class="pcb-primary" data-pcb="openreal">OPEN IN REAL TAB</button>
          <button type="button" class="pcb-ghost" data-pcb="retry">RETRY</button>
          <button type="button" class="pcb-ghost" data-pcb="msgback">BACK</button>
        </div>
      </div>
    </div>`;
  const q = s => bodyEl.querySelector(s);
  const dom = {
    addr: q('.pcb-addr'), statusT: q('.pcb-status-t'), view: q('.pcb-view'), pageEl: q('.pcb-page'),
    loadingEl: q('.pcb-loading'), loadingT: q('.pcb-loading-t'), msgEl: q('.pcb-msg'), msgText: q('.pcb-msg-text'), msgUrl: q('.pcb-msg-url'),
    back: q('[data-pcb="back"]'), fwd: q('[data-pcb="fwd"]'), ext: q('[data-pcb="ext"]')
  };
  b.dom = dom;
  const addr = dom.addr;
  addr.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); pcBrowserGoFromInput(); }
  });
  addr.addEventListener('focus', () => { try { addr.select(); } catch (e) { } });
  bodyEl.addEventListener('click', e => {
    const btn = e.target && e.target.closest ? e.target.closest('[data-pcb]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-pcb');
    if (act === 'back') { if (b.idx > 0) { b.idx--; pcBrowserNavigate(b.hist[b.idx], false); } }
    else if (act === 'fwd') { if (b.idx < b.hist.length - 1) { b.idx++; pcBrowserNavigate(b.hist[b.idx], false); } }
    else if (act === 'reload') { if (b.page) pcBrowserNavigate(b.page, false); }
    else if (act === 'home') { pcBrowserNavigate({ kind: 'home' }, true); }
    else if (act === 'go') { pcBrowserGoFromInput(); }
    else if (act === 'ext' || act === 'openreal') { pcBrowserExternal(); }
    else if (act === 'retry') { if (b.page && b.page.kind === 'url') pcBrowserNavigate(b.page, false); }
    else if (act === 'msgback') { if (b.idx > 0) { b.idx--; pcBrowserNavigate(b.hist[b.idx], false); } else pcBrowserNavigate({ kind: 'home' }, true); }
  });
  if (b.hist.length && b.page) pcBrowserNavigate(b.page, false);
  else pcBrowserNavigate({ kind: 'home' }, true);
}
function pcBrowserUnmount() {
  const b = PC16.browser;
  ++b.token;
  pcBrowserClearFrame();
  b.loading = false; b.blocked = false;
  b.dom = null;
}

/* ================= SETTINGS APP (in-OS, bound to window.__settings) ================= */
function pcOsReadSettings() {
  try {
    const S = window.__settings;
    if (S && typeof S.state === 'function') return S.state();
  } catch (e) { }
  return null;
}
function pcOsSettingsGradeNames() {
  let names = ['natural', 'teal-orange', 'warm-golden', 'cold-noir', 'neon-cyber', 'gritty-bleach', 'retro-vhs', 'vivid-arcade', 'horror-green', 'pastel-dream'];
  try { if (window.__retro && typeof window.__retro.gradeNames === 'function') { const a = window.__retro.gradeNames(); if (a && a.length) names = a; } } catch (e) { }
  return names;
}
function pcOsGradeLabel(name) {
  try { if (window.__retro && window.__retro.grades && window.__retro.grades[name] && window.__retro.grades[name].label) return window.__retro.grades[name].label; } catch (e) { }
  return String(name || '').replace(/-/g, ' ').toUpperCase();
}
function pcOsSetToggle(btn, on, onText, offText) {
  if (!btn) return;
  btn.classList.toggle('on', !!on);
  btn.setAttribute('aria-checked', on ? 'true' : 'false');
  btn.textContent = on ? (onText || 'ON') : (offText || 'OFF');
}
function pcOsSettingsSync() {
  const st = PC16.settings;
  if (!st || !st.sync) return;
  try { st.sync(); } catch (e) { }
  try { PC16.dirty = true; } catch (e) { }
}
function pcOsMountSettings(bodyEl) {
  bodyEl.classList.add('pcs-body');
  bodyEl.innerHTML = `
    <div class="pcs-wrap">
      <div class="pcs-sec">
        <div class="pcs-h">DISPLAY &amp; QUALITY</div>
        <label class="pcs-row"><span>QUALITY LEVEL</span><input type="range" id="pcs-q" min="1" max="10" step="1" aria-label="Quality level 1 to 10"><b id="pcs-qv"></b></label>
        <div class="pcs-row"><span>AUTO QUALITY · ADAPTIVE RESOLUTION</span><div class="pcs-qbtns"><button type="button" class="pcs-chip" id="pcs-qauto">USE AUTO</button><button type="button" class="pcs-toggle" id="pcs-autoq" role="switch" aria-checked="true">ON</button></div></div>
        <label class="pcs-row"><span>RETRO FX · PIXEL + DITHER</span><input type="range" id="pcs-retro" min="0" max="1" step="0.05" aria-label="Retro FX amount"><b id="pcs-retrov"></b></label>
        <div class="pcs-row"><span>DITHER</span><button type="button" class="pcs-toggle" id="pcs-dither" role="switch" aria-checked="true">ON</button></div>
        <label class="pcs-row"><span>COLOR GRADE</span><select class="pcs-select" id="pcs-grade" aria-label="Color grade"></select></label>
        <div class="pcs-row"><span>ULTRA+ · SHOWCASE MODE</span><button type="button" class="pcs-toggle" id="pcs-ultra" role="switch" aria-checked="false">OFF</button></div>
        <div class="pcs-row"><span>TAB-KEY LOCK · FULLSCREEN</span><button type="button" class="pcs-toggle" id="pcs-keylock" role="switch" aria-checked="false">OFF</button></div>
      </div>
      <div class="pcs-sec">
        <div class="pcs-h">AUDIO &amp; CONTROLS</div>
        <label class="pcs-row"><span>VOLUME</span><input type="range" id="pcs-vol" min="0" max="1" step="0.05" aria-label="Volume"><b id="pcs-volv"></b></label>
        <div class="pcs-row"><span>SOUND</span><button type="button" class="pcs-toggle" id="pcs-mute" role="switch" aria-checked="false">ON</button></div>
        <label class="pcs-row"><span>MOUSE SENSITIVITY</span><input type="range" id="pcs-sens" min="0.35" max="2.2" step="0.05" aria-label="Mouse sensitivity"><b id="pcs-sensv"></b></label>
        <label class="pcs-row"><span>FIELD OF VIEW</span><input type="range" id="pcs-fov" min="58" max="112" step="1" aria-label="Field of view"><b id="pcs-fovv"></b></label>
        <div class="pcs-row"><span>SMART CAMERA LOCK</span><button type="button" class="pcs-toggle" id="pcs-lock" role="switch" aria-checked="true">ON</button></div>
        <div class="pcs-row"><span>VIBRATION · MOBILE HAPTICS</span><button type="button" class="pcs-toggle" id="pcs-vibe" role="switch" aria-checked="true">ON</button></div>
      </div>
      <div class="pcs-note">Changes apply instantly and are saved. Volume / mute also responds to F8. Close the PC with the ✕ CLOSE PC button, or press E when no field is focused; Escape blurs a field, closes the top window, or exits the PC.</div>
    </div>`;
  const q = s => bodyEl.querySelector(s);
  const el = {
    q: q('#pcs-q'), qv: q('#pcs-qv'), qauto: q('#pcs-qauto'), autoq: q('#pcs-autoq'),
    retro: q('#pcs-retro'), retrov: q('#pcs-retrov'), dither: q('#pcs-dither'),
    grade: q('#pcs-grade'), ultra: q('#pcs-ultra'), keylock: q('#pcs-keylock'),
    vol: q('#pcs-vol'), volv: q('#pcs-volv'), mute: q('#pcs-mute'),
    sens: q('#pcs-sens'), sensv: q('#pcs-sensv'), fov: q('#pcs-fov'), fovv: q('#pcs-fovv'),
    lock: q('#pcs-lock'), vibe: q('#pcs-vibe')
  };
  const names = pcOsSettingsGradeNames();
  while (el.grade.firstChild) el.grade.removeChild(el.grade.firstChild);
  for (let i = 0; i < names.length; i++) {
    const opt = document.createElement('option'); opt.value = names[i]; opt.textContent = pcOsGradeLabel(names[i]); el.grade.appendChild(opt);
  }
  const api = () => { try { return window.__settings || null; } catch (e) { return null; } };
  const sync = () => {
    const S = api(), st = pcOsReadSettings(); if (!st) return;
    if (el.q && document.activeElement !== el.q) el.q.value = st.qualityLevel || 1;
    if (el.qv) el.qv.textContent = (st.qualityLevel || 1) + '/10' + (st.qualityOverride ? '' : ' · AUTO');
    pcOsSetToggle(el.autoq, !!st.autoQuality);
    if (el.retro && document.activeElement !== el.retro) el.retro.value = st.retro;
    if (el.retrov) el.retrov.textContent = Number(st.retro || 0).toFixed(2);
    pcOsSetToggle(el.dither, !!st.dither);
    if (el.grade && document.activeElement !== el.grade) el.grade.value = String(st.grade || 'natural');
    const uOn = !!(st.ultraState && st.ultraState.on);
    pcOsSetToggle(el.ultra, uOn);
    let lk = false; try { lk = !!(S && S.SET && S.SET.v && S.SET.v.lockKeys); } catch (e) { }
    pcOsSetToggle(el.keylock, lk);
    if (el.vol && document.activeElement !== el.vol) el.vol.value = st.vol;
    if (el.volv) el.volv.textContent = Math.round(Number(st.vol || 0) * 100) + '%';
    pcOsSetToggle(el.mute, !st.muted, 'ON', 'MUTED');
    if (el.sens && document.activeElement !== el.sens) el.sens.value = st.sens;
    if (el.sensv) el.sensv.textContent = Number(st.sens || 1).toFixed(2);
    if (el.fov && document.activeElement !== el.fov) el.fov.value = st.fov;
    if (el.fovv) el.fovv.textContent = Math.round(Number(st.fov || 72)) + '°';
    pcOsSetToggle(el.lock, !!st.lockOn);
    pcOsSetToggle(el.vibe, !!st.vibrate);
  };
  PC16.settings.dom = { el: el, body: bodyEl };
  PC16.settings.sync = sync;
  const S = () => api();
  const apply = (o) => { const A = S(); if (A && typeof A.set === 'function') { try { A.set(o); } catch (e) { } } sync(); };
  el.q.addEventListener('input', () => {
    const A = S(), v = pc16Clamp(Math.round(parseFloat(el.q.value) || 1), 1, 10);
    if (A && typeof A.setQuality === 'function') { try { A.setQuality(v); } catch (e) { } }
    sync();
  });
  el.q.addEventListener('change', sync);
  if (el.qauto) el.qauto.addEventListener('click', () => {
    const A = S();
    if (A && typeof A.qualityAuto === 'function') { try { A.qualityAuto(); } catch (e) { } }
    else if (A && typeof A.setQuality === 'function' && window.__qlevel) { try { A.setQuality(window.__qlevel.auto); } catch (e) { } }
    sync();
  });
  el.autoq.addEventListener('click', () => { const st = pcOsReadSettings(); apply({ autoQuality: !(st && st.autoQuality) }); });
  el.retro.addEventListener('input', () => { apply({ retro: pc16Clamp(parseFloat(el.retro.value) || 0, 0, 1) }); });
  el.retro.addEventListener('change', sync);
  el.dither.addEventListener('click', () => { const st = pcOsReadSettings(); apply({ dither: !(st && st.dither) }); });
  el.grade.addEventListener('change', () => { apply({ grade: el.grade.value }); });
  el.ultra.addEventListener('click', () => {
    const A = S(), st = pcOsReadSettings();
    const cur = !!(A && A.SET && A.SET.v ? A.SET.v.ultra : (st && st.ultra));
    if (A && typeof A.ultra === 'function') { try { A.ultra(!cur); } catch (e) { } }
    sync();
  });
  el.keylock.addEventListener('click', () => {
    const A = S(); let cur = false;
    try { cur = !!(A && A.SET && A.SET.v && A.SET.v.lockKeys); } catch (e) { }
    if (A && typeof A.keyLock === 'function') {
      try { const p = A.keyLock(!cur); if (p && typeof p.then === 'function') p.then(sync, sync); } catch (e) { }
    }
    sync();
  });
  el.vol.addEventListener('input', () => {
    const st = pcOsReadSettings(), v = pc16Clamp(parseFloat(el.vol.value) || 0, 0, 1);
    const o = { vol: v }; if (v > 0 && st && st.muted) o.muted = false;
    apply(o);
  });
  el.vol.addEventListener('change', sync);
  el.mute.addEventListener('click', () => { const st = pcOsReadSettings(); apply({ muted: !(st && st.muted) }); });
  el.sens.addEventListener('input', () => { apply({ sens: pc16Clamp(parseFloat(el.sens.value) || 1, 0.35, 2.2) }); });
  el.sens.addEventListener('change', sync);
  el.fov.addEventListener('input', () => { apply({ fov: pc16Clamp(parseFloat(el.fov.value) || 72, 58, 112) }); });
  el.fov.addEventListener('change', sync);
  el.lock.addEventListener('click', () => { const st = pcOsReadSettings(); apply({ lockOn: !(st && st.lockOn) }); });
  el.vibe.addEventListener('click', () => { const st = pcOsReadSettings(); apply({ vibrate: !(st && st.vibrate) }); });
  sync();
}
function pcOsUnmountSettings() {
  PC16.settings.dom = null;
  PC16.settings.sync = null;
}
window.__pcOsRefreshSettings = function () {
  try { if (PC16.osOpen && PC16.settings.sync) PC16.settings.sync(); PC16.dirty = true; } catch (e) { }
};

/* ================= OS WINDOW MANAGER ================= */
function pcOsSetWinTitle(app, txt) {
  const w = PC16.wins.get(app);
  if (w && w.titleEl && w.titleEl.textContent !== txt) w.titleEl.textContent = txt;
}
function pcOsFocusWin(win) {
  if (!win || !win.el) return;
  PC16.zTop = Math.max(PC16.zTop, 20) + 1;
  win.z = PC16.zTop;
  win.el.style.zIndex = String(win.z);
  PC16.activeApp = win.app;
  PC16.wins.forEach(o => { if (o.el) o.el.classList.toggle('pco-active', o === win); });
  pcOsUpdateTaskbar();
  PC16.dirty = true;
}
function pcOsTopWin() {
  let top = null;
  PC16.wins.forEach(w => { if (!top || (w.z || 0) > (top.z || 0)) top = w; });
  return top;
}
function pcOsTopNormalWin() {
  // topmost non-active? used for Escape closing "top window" (highest z overall, active is highest anyway)
  return pcOsTopWin();
}
function pcOsApplyRect(win, x, y, w, h, areaW, areaH) {
  win.x = Math.max(0, Math.round(x)); win.y = Math.max(0, Math.round(y));
  win.w = Math.max(160, Math.round(w)); win.h = Math.max(120, Math.round(h));
  if (areaW > 0) win.areaW = areaW;
  if (areaH > 0) win.areaH = areaH;
  if (win.el) {
    win.el.style.left = win.x + 'px'; win.el.style.top = win.y + 'px';
    win.el.style.width = win.w + 'px'; win.el.style.height = win.h + 'px';
  }
  PC16.dirty = true;
}
function pcOsWinArea() {
  const wl = PC16.windowsEl;
  const aw = Math.max(280, (wl && wl.clientWidth) || innerWidth || 1024);
  const ah = Math.max(200, (wl && wl.clientHeight) || ((innerHeight || 640) - 48));
  return { aw: aw, ah: ah };
}
function pcOsCreateWin(app) {
  const existing = PC16.wins.get(app);
  if (existing) { pcOsFocusWin(existing); return existing; }
  const area = pcOsWinArea(), aw = area.aw, ah = area.ah;
  const small = aw < 720 || IS_MOBILE;
  let ww = app === 'browser' ? Math.min(980, Math.max(360, aw - 70)) : Math.min(720, Math.max(320, aw - 70));
  let wh = app === 'browser' ? Math.min(680, Math.max(300, ah - 50)) : Math.min(650, Math.max(280, ah - 50));
  if (small) { ww = Math.max(260, aw - 8); wh = Math.max(200, ah - 8); }
  ww = Math.min(ww, aw); wh = Math.min(wh, ah);
  const x = small ? Math.round((aw - ww) / 2) : pc16Clamp(Math.round((aw - ww) / 2 + (app === 'browser' ? -36 : 42)), 0, Math.max(0, aw - ww));
  const y = small ? Math.round((ah - wh) / 2) : pc16Clamp(Math.round((ah - wh) * 0.46), 0, Math.max(0, ah - wh));
  const el = document.createElement('div');
  el.className = 'pco-win pco-win-' + app;
  el.setAttribute('data-app', app);
  el.innerHTML = `
    <div class="pco-win-bar">
      <span class="pco-win-title">${app === 'browser' ? 'Browser' : 'Settings'}</span>
      <div class="pco-win-btns"><button type="button" class="pco-win-btn" data-win="close" aria-label="Close window" title="Close window">✕</button></div>
    </div>
    <div class="pco-win-body"></div>
    <div class="pco-resize" title="Drag to resize" aria-hidden="true"></div>`;
  const win = {
    app: app, el: el, x: x, y: y, w: ww, h: wh, areaW: aw, areaH: ah, z: ++PC16.zTop, maximized: false, prev: null,
    titleEl: el.querySelector('.pco-win-title'), bodyEl: el.querySelector('.pco-win-body'), barEl: el.querySelector('.pco-win-bar'),
    resizeEl: el.querySelector('.pco-resize')
  };
  PC16.wins.set(app, win);
  PC16.windowsEl.appendChild(el);
  pcOsApplyRect(win, x, y, ww, wh, aw, ah);
  pcOsWireWin(win);
  el.addEventListener('pointerdown', () => { pcOsFocusWin(win); });
  if (app === 'browser') pcBrowserMount(win.bodyEl);
  else pcOsMountSettings(win.bodyEl);
  pcOsFocusWin(win);
  pcOsUpdateTaskbar();
  return win;
}
function pcOsWireWin(win) {
  const bar = win.barEl, handle = win.resizeEl;
  let drag = null, rs = null;
  const closeBtn = win.el.querySelector('[data-win="close"]');
  if (closeBtn) closeBtn.addEventListener('click', e => { e.stopPropagation(); pcOsCloseWin(win); });
  bar.addEventListener('pointerdown', e => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    if (win.maximized) return;
    pcOsFocusWin(win);
    const area = pcOsWinArea(); win.areaW = area.aw; win.areaH = area.ah;
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: win.x, oy: win.y, aw: area.aw, ah: area.ah };
    try { bar.setPointerCapture(e.pointerId); } catch (err) { }
    win.el.classList.add('pco-dragging');
  });
  const endDrag = e => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    drag = null; win.el.classList.remove('pco-dragging');
    try { bar.releasePointerCapture(e.pointerId); } catch (err) { }
  };
  bar.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const nx = drag.ox + (e.clientX - drag.sx), ny = drag.oy + (e.clientY - drag.sy);
    const maxX = Math.max(0, drag.aw - Math.min(win.w, drag.aw));
    const maxY = Math.max(0, drag.ah - 38);
    pcOsApplyRect(win, pc16Clamp(nx, 0, maxX), pc16Clamp(ny, 0, maxY), win.w, win.h, drag.aw, drag.ah);
  });
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  bar.addEventListener('lostpointercapture', () => { if (drag) { drag = null; win.el.classList.remove('pco-dragging'); } });
  bar.addEventListener('dblclick', e => {
    if (e.target && e.target.closest && e.target.closest('button')) return;
    pcOsToggleMax(win);
  });
  if (handle) {
    handle.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      if (win.maximized) return;
      pcOsFocusWin(win);
      const area = pcOsWinArea(); win.areaW = area.aw; win.areaH = area.ah;
      rs = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ow: win.w, oh: win.h, aw: area.aw, ah: area.ah };
      try { handle.setPointerCapture(e.pointerId); } catch (err) { }
      e.preventDefault(); e.stopPropagation();
    });
    const endRs = e => {
      if (!rs || (e && e.pointerId !== rs.id)) return;
      rs = null;
      try { handle.releasePointerCapture(e.pointerId); } catch (err) { }
    };
    handle.addEventListener('pointermove', e => {
      if (!rs || e.pointerId !== rs.id) return;
      const minW = Math.min(win.app === 'browser' ? 360 : 300, Math.max(200, rs.aw - 8));
      const minH = Math.min(240, Math.max(160, rs.ah - 8));
      const nw = pc16Clamp(rs.ow + (e.clientX - rs.sx), minW, Math.max(minW, rs.aw - win.x));
      const nh = pc16Clamp(rs.oh + (e.clientY - rs.sy), minH, Math.max(minH, rs.ah - win.y));
      pcOsApplyRect(win, win.x, win.y, nw, nh, rs.aw, rs.ah);
    });
    handle.addEventListener('pointerup', endRs);
    handle.addEventListener('pointercancel', endRs);
    handle.addEventListener('lostpointercapture', () => { if (rs) rs = null; });
  }
}
function pcOsToggleMax(win) {
  if (!win) return;
  const area = pcOsWinArea();
  if (!win.maximized) {
    win.prev = { x: win.x, y: win.y, w: win.w, h: win.h };
    win.maximized = true; win.el.classList.add('pco-max');
    pcOsApplyRect(win, 0, 0, area.aw, area.ah, area.aw, area.ah);
  } else {
    win.maximized = false; win.el.classList.remove('pco-max');
    const p = win.prev || { x: 0, y: 0, w: Math.min(700, area.aw), h: Math.min(500, area.ah) };
    pcOsApplyRect(win, pc16Clamp(p.x, 0, Math.max(0, area.aw - p.w)), pc16Clamp(p.y, 0, Math.max(0, area.ah - p.h)), Math.min(p.w, area.aw), Math.min(p.h, area.ah), area.aw, area.ah);
  }
}
function pcOsCloseWin(win) {
  if (!win) return;
  try { if (win.app === 'browser') pcBrowserUnmount(); else if (win.app === 'settings') pcOsUnmountSettings(); } catch (e) { }
  if (win.el && win.el.parentNode) win.el.parentNode.removeChild(win.el);
  PC16.wins.delete(win.app);
  if (PC16.activeApp === win.app) {
    const next = pcOsTopWin();
    PC16.activeApp = next ? next.app : '';
    if (next) pcOsFocusWin(next); else PC16.wins.forEach(o => { if (o.el) o.el.classList.remove('pco-active'); });
  }
  try {
    const ae = document.activeElement;
    if (PC16.osOpen && PC16.osEl && (!ae || ae === document.body || !PC16.osEl.contains(ae))) PC16.osEl.focus({ preventScroll: true });
  } catch (e) { }
  pcOsUpdateTaskbar();
  PC16.dirty = true;
}
function pcOsOpenApp(app) {
  if (app !== 'browser' && app !== 'settings') return null;
  pcOsEnsureBuilt();
  if (PC16.startOpen) pcOsSetStart(false);
  return pcOsCreateWin(app);
}
function pcOsUpdateTaskbar() {
  if (!PC16.osBuilt || !PC16.osEl) return;
  try {
    const btns = PC16.osEl.querySelectorAll('[data-pco-app]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i], app = b.getAttribute('data-pco-app');
      const open = PC16.wins.has(app), act = open && PC16.activeApp === app;
      b.classList.toggle('open', open);
      b.classList.toggle('active', act);
      b.setAttribute('aria-pressed', act ? 'true' : 'false');
    }
    const ck = pc16ClockStr();
    if (PC16.clockEl && PC16.clockEl.textContent !== ck) PC16.clockEl.textContent = ck;
  } catch (e) { }
}
function pcOsSetStart(open) {
  PC16.startOpen = !!open;
  if (PC16.startEl) PC16.startEl.classList.toggle('open', PC16.startOpen);
  if (PC16.startBtn) { PC16.startBtn.setAttribute('aria-expanded', PC16.startOpen ? 'true' : 'false'); PC16.startBtn.classList.toggle('active', PC16.startOpen); }
}
function pcOsEnsureBuilt() {
  if (PC16.osBuilt) return;
  PC16.osBuilt = true;
  const el = document.createElement('div');
  el.id = 'pc-os-overlay'; el.className = 'pc-os-overlay'; el.tabIndex = -1;
  el.setAttribute('role', 'application'); el.setAttribute('aria-label', 'Desk PC operating system');
  el.innerHTML = `
    <div class="pc-os-wall" aria-hidden="true"></div>
    <div class="pco-icons">
      <button type="button" class="pco-icon" data-pco-open="browser" aria-label="Open Browser"><span class="pco-ico browser">B</span><span>Browser</span></button>
      <button type="button" class="pco-icon" data-pco-open="settings" aria-label="Open Settings"><span class="pco-ico settings">⚙</span><span>Settings</span></button>
    </div>
    <div class="pco-hint">E — CLOSE PC · ESC — CLOSE WINDOW<br>WHILE TYPING, E TYPES NORMALLY</div>
    <div class="pco-wins"></div>
    <div class="pco-start" id="pco-start" role="menu" aria-label="Start menu">
      <div class="pco-start-h">ROOM OS · PROGRAMS</div>
      <button type="button" class="pco-start-item" data-pco-open="browser" role="menuitem"><span class="pco-ico browser" style="width:26px;height:26px;border-radius:7px;font-size:13px">B</span>Browser</button>
      <button type="button" class="pco-start-item" data-pco-open="settings" role="menuitem"><span class="pco-ico settings" style="width:26px;height:26px;border-radius:7px;font-size:13px">⚙</span>Settings</button>
      <button type="button" class="pco-start-item danger" id="pco-start-close" role="menuitem">✕ Close PC</button>
    </div>
    <div class="pco-taskbar" role="toolbar" aria-label="Taskbar">
      <button type="button" class="pco-tb-btn pco-startbtn" id="pco-start-btn" aria-haspopup="true" aria-expanded="false" title="Start menu">◈ START</button>
      <div class="pco-tb-apps">
        <button type="button" class="pco-tb-btn" data-pco-app="browser" aria-pressed="false">BROWSER</button>
        <button type="button" class="pco-tb-btn" data-pco-app="settings" aria-pressed="false">SETTINGS</button>
      </div>
      <div class="pco-tb-right">
        <span id="pco-clock" aria-label="Clock"></span>
        <button type="button" class="pco-tb-btn" id="pco-exit-btn" title="Close PC">✕ CLOSE PC</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  PC16.osEl = el;
  PC16.windowsEl = el.querySelector('.pco-wins');
  PC16.startEl = el.querySelector('#pco-start');
  PC16.clockEl = el.querySelector('#pco-clock');
  PC16.startBtn = el.querySelector('#pco-start-btn');
  el.addEventListener('keydown', e => { e.stopPropagation(); });
  el.addEventListener('keyup', e => { e.stopPropagation(); });
  el.addEventListener('pointerdown', e => e.stopPropagation());
  el.addEventListener('mousedown', e => e.stopPropagation());
  el.addEventListener('click', e => e.stopPropagation());
  el.addEventListener('mouseup', e => e.stopPropagation());
  el.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  el.addEventListener('contextmenu', e => e.stopPropagation());
  el.addEventListener('pointerdown', e => {
    const t = e.target;
    if (PC16.startOpen && !(t && t.closest && (t.closest('#pco-start') || t.closest('#pco-start-btn')))) pcOsSetStart(false);
    if (t && t.closest && !t.closest('input,textarea,select,button,a,iframe,[contenteditable="true"]')) {
      try { el.focus({ preventScroll: true }); } catch (err) { }
    }
  });
  el.addEventListener('click', e => {
    const t = e.target;
    const openBtn = t && t.closest ? t.closest('[data-pco-open]') : null;
    if (openBtn) { e.preventDefault(); pcOsOpenApp(openBtn.getAttribute('data-pco-open')); return; }
    const appBtn = t && t.closest ? t.closest('[data-pco-app]') : null;
    if (appBtn) { e.preventDefault(); const app = appBtn.getAttribute('data-pco-app'); const w = PC16.wins.get(app); if (w) pcOsFocusWin(w); else pcOsOpenApp(app); return; }
    if (t && t.closest && t.closest('#pco-start-btn')) { e.preventDefault(); pcOsSetStart(!PC16.startOpen); return; }
    if (t && t.closest && t.closest('#pco-exit-btn')) { e.preventDefault(); pc16ExitFocus(); return; }
    if (t && t.closest && t.closest('#pco-start-close')) { e.preventDefault(); pc16ExitFocus(); return; }
  });
  // clicking blank desktop closes the start menu via the first pointerdown listener
  pcOsUpdateTaskbar();
}

/* ================= FOCUS / OS SHOW / HIDE ================= */
function pcOsSuspend() {
  const b = PC16.browser;
  if (!b.dom) return;
  ++b.token;
  pcBrowserClearFrame();
  b.loading = false; b.blocked = false;
  b.suspended = true;
  b.status = b.page ? (b.page.kind === 'url' ? 'Paused · ' + pcBrowserHost(b.page.url) : b.page.kind === 'search' ? 'Search · ' + b.page.query : 'Start page') : 'Start page';
  PC16.dirty = true;
}
function pcOsResume() {
  const b = PC16.browser;
  if (!b.suspended || !b.dom) return;
  b.suspended = false;
  if (b.page) pcBrowserNavigate(b.page, false);
}
function pcOsShow(app) {
  pcOsEnsureBuilt();
  PC16.osOpen = true;
  PC16.osEl.classList.add('pco-show');
  if (!document.body.classList.contains('modal-open')) {
    document.body.classList.add('modal-open');
    PC16.osModalOwned = true;
  }
  if (app === 'browser' || app === 'settings') pcOsOpenApp(app);
  pcOsResume();
  PC16.dirty = true;
  pcOsUpdateTaskbar();
  try { PC16.osEl.focus({ preventScroll: true }); } catch (e) { }
}
function pcOsHide() {
  pcOsSuspend();
  PC16.osOpen = false;
  PC16.startOpen = false;
  if (PC16.osEl) {
    PC16.osEl.classList.remove('pco-show');
    if (document.activeElement && PC16.osEl.contains(document.activeElement)) { try { document.activeElement.blur(); } catch (e) { } }
  }
  if (PC16.startEl) PC16.startEl.classList.remove('open');
  if (PC16.startBtn) PC16.startBtn.setAttribute('aria-expanded', 'false');
  if (PC16.osModalOwned) {
    PC16.osModalOwned = false;
    let keep = false;
    try { keep = !!(typeof anyModalOpen === 'function' && anyModalOpen()); } catch (e) { }
    try { if (window.__settings && typeof window.__settings.state === 'function' && window.__settings.state().open) keep = true; } catch (e) { }
    try { if (document.body.classList.contains('cas-modal-open')) keep = true; } catch (e) { }
    if (!keep) document.body.classList.remove('modal-open');
  }
  PC16.dirty = true;
}
function pc16EnterFocus(app) {
  if (PC16.focus) { pcOsShow(app || 'desktop'); return false; }
  PC16.focus = true;
  PC16.prevSeated = seated;
  PC16.prevCursor = !!window.__sbxCursor;
  PC16.hadLock = !!(document.pointerLockElement && document.pointerLockElement === renderer.domElement);
  window.__sbxCursor = true;                         // keep part_03 pointerlockchange from pausing when we release the lock
  document.body.classList.add('pc-focus');
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { }
  for (const k in keys) keys[k] = false;
  drag.on = false;
  try { player.vx = 0; player.vz = 0; } catch (e) { }
  try { MOVE.blocking = false; MOVE.rollT = 0; } catch (e) { }
  pc16BuildMonitor();
  const p = pc16Panel(); p.classList.add('show');
  pcOsShow(app || 'desktop');
  if (typeof sfx === 'function') sfx('ui', 0.8);
  return true;
}
function pc16ExitFocus(fromStand) {
  if (!PC16.focus) { pcOsHide(); return; }
  PC16.focus = false;
  pcOsHide();
  if (PC16.panel) PC16.panel.classList.remove('show');
  for (const k in keys) keys[k] = false;
  drag.on = false;
  document.body.classList.remove('pc-focus');
  const prevC = !!PC16.prevCursor;
  window.__sbxCursor = prevC;
  PC16.prevCursor = false;
  const hadLock = PC16.hadLock; PC16.hadLock = false;
  if (!fromStand && seated) { try { standUp(); } catch (e) { } }
  if (hadLock && playing && !IS_MOBILE && renderer && renderer.domElement && renderer.domElement.requestPointerLock && document.pointerLockElement !== renderer.domElement) {
    try {
      const pr = renderer.domElement.requestPointerLock();
      if (pr && typeof pr.catch === 'function') pr.catch(() => { });
    } catch (e) { }
  }
  PC16.dirty = true;
}
document.body.classList.remove('pc-focus');

/* ================= KEYBOARD + MOUSE CAPTURE ================= */
function pcOsFocusables() {
  const root = PC16.osEl; if (!root) return [];
  const top = PC16.wins.get(PC16.activeApp) || pcOsTopWin();
  const scope = (top && top.el) ? top.el : root;
  const list = scope.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])');
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (el.offsetParent === null) continue;
    if (el.closest && el.closest('.pco-start') && !PC16.startOpen) continue;
    out.push(el);
  }
  return out;
}
function pcOsMoveFocus(dir) {
  const list = pcOsFocusables(); if (!list.length) return;
  const ae = document.activeElement;
  let idx = list.indexOf(ae);
  if (idx < 0) idx = dir > 0 ? -1 : 0;
  idx = (idx + dir + list.length) % list.length;
  try { list[idx].focus(); } catch (e) { }
}
addEventListener('keydown', e => {
  if (IS_MOBILE) return;
  if (PC16.focus) {
    const typing = pc16IsField(e.target) || pc16IsField(document.activeElement);
    if (PC16.osOpen) {
      if (e.code === 'Escape') {
        e.stopImmediatePropagation(); e.preventDefault();
        if (!e.repeat) pcOsHandleEscape();
        return;
      }
      if (e.code === 'KeyE' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (typing) return;                         // let the letter type into the focused field / control
        e.stopImmediatePropagation(); e.preventDefault();
        if (!e.repeat) { PC16.eSup = performance.now() + 320; pc16ExitFocus(); }
        return;
      }
      // Manual Tab traversal inside the OS (the page-level Tab hint handler prevents the browser default).
      if (e.code === 'Tab') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!e.repeat) pcOsMoveFocus(e.shiftKey ? -1 : 1);
        return;
      }
      if (e.key === 'Alt') { e.preventDefault(); e.stopImmediatePropagation(); return; }
      // Everything else is delivered to the OS overlay. body.modal-open + overlay bubble isolation stop game hotkeys,
      // and text inputs receive normal key events.
      return;
    }
    if (e.repeat) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (e.code === 'KeyE' || e.code === 'Escape') {
      if (!e.repeat) { if (e.code === 'KeyE') PC16.eSup = performance.now() + 320; pc16ExitFocus(); }
      e.stopImmediatePropagation(); e.preventDefault(); return;
    }
    e.stopImmediatePropagation(); e.preventDefault();
    return;
  }
  if (e.code === 'KeyE' && e.repeat && performance.now() < PC16.eSup) {
    e.stopImmediatePropagation(); e.preventDefault(); return;
  }
  if (e.code === 'KeyE' && playing && seated && !anyModalOpen() && !document.body.classList.contains('modal-open') && !(window.__uiTyping && window.__uiTyping(e))) {
    if (pc16EnterFocus()) { e.stopImmediatePropagation(); e.preventDefault(); }
  }
}, true);
addEventListener('mousedown', e => {
  if (!PC16.focus) return;
  const t = e.target;
  if (PC16.osEl && t && (t === PC16.osEl || (t.closest && t.closest('#pc-os-overlay')))) return;   // OS overlay handles its own clicks
  if (t === renderer.domElement || t === document.body) {
    e.stopImmediatePropagation(); e.preventDefault();
  }
}, true);
function pcOsHandleEscape() {
  const ae = document.activeElement;
  if (pc16IsField(ae)) { try { ae.blur(); } catch (e) { } return; }
  if (PC16.startOpen) { pcOsSetStart(false); return; }
  const top = pcOsTopNormalWin();
  if (top) { pcOsCloseWin(top); return; }
  pc16ExitFocus();
}

/* ================= RESIZE (keep OS windows inside the overlay) ================= */
addEventListener('resize', () => {
  if (!PC16.osBuilt || !PC16.osOpen) return;
  const area = pcOsWinArea(), aw = area.aw, ah = area.ah;
  PC16.wins.forEach(win => {
    if (win.maximized) { pcOsApplyRect(win, 0, 0, aw, ah, aw, ah); }
    else {
      const nw = Math.min(win.w, aw), nh = Math.min(win.h, ah);
      const nx = pc16Clamp(win.x, 0, Math.max(0, aw - nw)), ny = pc16Clamp(win.y, 0, Math.max(0, ah - nh));
      pcOsApplyRect(win, nx, ny, nw, nh, aw, ah);
    }
  });
});

/* ================= PER-FRAME HOOK ================= */
frameHooks.push((dt) => {
  // leaving the chair by any other route also exits PC focus
  if (PC16.focus && PC16.prevSeated && !seated) pc16ExitFocus(true);
  PC16.prevSeated = seated;
  if (PC16.focus) {
    document.body.classList.add('pc-focus');
    for (const k in keys) keys[k] = false;
    drag.on = false;
    if (player) { player.vx = 0; player.vz = 0; }
    if (typeof MOVE !== 'undefined' && MOVE) { MOVE.blocking = false; MOVE.rollT = 0; }
    if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.atk) FIGHT.atk.on = false;
    if (typeof FIGHT !== 'undefined' && FIGHT && FIGHT.dead) pc16ExitFocus(true);
    if (PC16.osModalOwned && !document.body.classList.contains('modal-open')) document.body.classList.add('modal-open');
  } else if (playing && seated && !anyModalOpen() && !promptText) {
    promptText = IS_MOBILE ? 'TAP USE — USE THE PC' : 'E — use the PC';
    const el = document.querySelector('#prompt'); if (el) { el.innerHTML = window.__promptHTML ? window.__promptHTML(promptText) : promptText; el.classList.add('show'); }
  }
  if (!PC16.monitorBuilt) return;
  PC16.drawAcc += (dt > 0 && dt < 0.5 ? dt : 0.016);
  if (PC16.drawAcc < 0.09) return;                    // throttled ~11 Hz; dirty flag skips idle full redraws
  PC16.drawAcc = 0;
  const ck = pc16ClockStr();
  if (PC16.dirty || ck !== PC16.lastClock) {
    PC16.lastClock = ck;
    pc16DrawMonitor();
    if (PC16.clockEl && PC16.clockEl.textContent !== ck) PC16.clockEl.textContent = ck;
  }
});

/* ================= INCOMING PEER CALLS (voice calls only; the desk monitor is a local live OS) ================= */
function pc16RouteIncomingCall(call) { return false; }

/* ================= CLEANUP ON LEAVE ================= */
(function () {
  if (typeof mpLeave === 'function') {
    const prevLeave = mpLeave;
    mpLeave = function (silent) {
      try { if (PC16.focus) pc16ExitFocus(true); } catch (e) { }
      return prevLeave(silent);
    };
  }
})();

/* ================= BUILD MONITOR + EXPOSE API ================= */
try { pc16BuildMonitor(); } catch (e) { }

window.__pcOsOpen = function (app) {
  try {
    if (!PC16.focus) return pc16EnterFocus(app || 'desktop');
    pcOsShow(app || 'desktop');
    return true;
  } catch (e) { return false; }
};
window.__pcOsClose = function () {
  try {
    if (PC16.focus) pc16ExitFocus();
    else if (PC16.osOpen) pcOsHide();
    return true;
  } catch (e) { return false; }
};
window.__pcOsState = function () {
  return {
    open: !!PC16.osOpen, focus: !!PC16.focus, app: PC16.activeApp || '', wins: Array.from(PC16.wins.keys()),
    browser: { page: PC16.browser.page, loading: !!PC16.browser.loading, blocked: !!PC16.browser.blocked, status: PC16.browser.status, hist: PC16.browser.hist.length, idx: PC16.browser.idx }
  };
};
window.__screen = {
  enter: pc16EnterFocus, exit: pc16ExitFocus,
  state: () => ({
    focus: PC16.focus, osOpen: PC16.osOpen, osApp: PC16.activeApp || '',
    local: null, remote: null, sharing: false, viewers: 0, sendingTo: 0,
    planeVisible: !!(PC16.plane && PC16.plane.visible), monitor: !!PC16.monitorBuilt
  })
};
