// Page logic: scroll story, configurator, hotspots, sound, sharing.
import { createStudio, OPTIONS, DEFAULT_CONFIG, encodeConfig, decodeConfig, CAMS } from './studio.js';
import { CarSound } from './sound.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400); };
const small = () => innerWidth <= 760 || innerHeight <= 520;

function fail(msg) { $('#load').classList.add('fail'); $('#loadtxt').textContent = msg; }
const probe = document.createElement('canvas');
if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) {
  fail('Your browser has 3D graphics turned off, so here is a photo instead. Try Chrome, Edge, Firefox or Safari with hardware acceleration on.');
  throw new Error('no webgl');
}

let S;
try {
  S = await createStudio({ onProgress: (e) => { const total = e.lengthComputable && e.total > 400000 ? e.total : 1200000; $('#fill').style.width = Math.min(100, e.loaded / total * 100) + '%'; } });
} catch (e) { console.error(e); fail('The car could not be loaded. Please check your connection and reload.'); throw e; }
const { THREE, camera, controls, car } = S;
const sound = new CarSound();

// ---------- Story: scroll drives the camera ----------
const STORY = {
  hero: { cam: [[8.4, 1.6, 6.1], [0, 0.5, 0]], shift: [0.04, 0.16], dist: 1.05 },
  design: { cam: [[0.3, 0.85, 9.2], [0, 0.5, 0]], shift: [-0.17, 0], dist: 1.3 },
  aero: { cam: [[-5.4, 2.7, 3.6], [-1.2, 0.7, 0]], shift: [0.2, 0] },
  light: { cam: [[3.7, 0.62, 1.75], [2.2, 0.5, 0.4]], shift: [-0.2, 0], dof: true, dist: 1.6 },
  doors: { cam: [[3.9, 1.9, 4.7], [0.3, 0.8, 0]], shift: [0.2, 0], doors: true },
  inside: { cam: [[2.4, 2.6, 3.4], [-0.05, 0.55, 0]], shift: [-0.24, 0], doors: true, nofit: true, dist: 1.5 },
  night: { cam: [[-6.0, 1.2, 3.4], [-0.4, 0.5, 0]], shift: [-0.06, 0.1], scene: 'night', dist: 1.4 },
  specs: { cam: [[-5.2, 4.8, -5.2], [0, 0.3, 0]], shift: [0, 0], dist: 1.2 },
  finale: { cam: [[6.8, 1.0, -4.6], [0, 0.45, 0]], shift: [0, -0.2], dist: 1.3 },
};
const chaps = $$('.chap');
let mode = 'story', active = null;
const V = (a) => new THREE.Vector3(...a);
function keyframe(id) {
  const k = STORY[id]; const [P, T] = S.fit(k.cam[0], k.cam[1], !k.nofit);
  P.sub(T).multiplyScalar((k.dist || 1.45) * (small() ? 0.85 : 1)).add(T);
  return { P, T, sx: small() ? 0 : k.shift[0], sy: small() ? 0.16 : k.shift[1] };
}
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), upv = new THREE.Vector3(), pan = new THREE.Vector3();
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function storyFrame() {
  const y = scrollY; let i = 0;
  while (i < chaps.length - 1 && chaps[i + 1].offsetTop <= y) i++;
  const j = Math.min(i + 1, chaps.length - 1);
  const span = Math.max(1, chaps[j].offsetTop - chaps[i].offsetTop);
  const f = i === j ? 0 : Math.min(1, Math.max(0, (y - chaps[i].offsetTop) / span));
  const e = smooth(0.12, 0.88, f);
  const a = keyframe(chaps[i].id), b = keyframe(chaps[j].id);
  if (!S.camBusy()) {
    camera.position.lerpVectors(a.P, b.P, e); controls.target.lerpVectors(a.T, b.T, e);
    // slide the frame so the car sits beside (or above) the text: pan camera and target together
    const sx = a.sx + (b.sx - a.sx) * e, sy = a.sy + (b.sy - a.sy) * e;
    const d = camera.position.distanceTo(controls.target), hh = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), ww = hh * camera.aspect;
    fwd.subVectors(controls.target, camera.position).normalize(); right.crossVectors(fwd, camera.up).normalize(); upv.crossVectors(right, fwd);
    pan.copy(right).multiplyScalar(-sx * ww).addScaledVector(upv, -sy * hh);
    camera.position.add(pan); controls.target.add(pan); camera.lookAt(controls.target);
  }
  const now = (f < 0.5 ? chaps[i] : chaps[j]).id;
  if (now !== active) {
    active = now; const k = STORY[now];
    S.setDoors(!!k.doors); S.setDof(!!k.dof);
    const want = k.scene || 'studio'; if (S.scene() !== want) S.setScene(want);
  }
  document.body.classList.toggle('scrolled', y > 40);
}
S.on('frame', () => { if (mode === 'story') storyFrame(); else hotFrame(); });

// ---------- Modes ----------
function setMode(m, opts = {}) {
  mode = m;
  document.body.classList.toggle('build', m === 'build');
  if (m === 'build') {
    S.setDof(false);
    controls.enabled = true; scrollTo(0, 0);
    if (!opts.keepCam) S.setCam('hero');
    syncUrl();
  } else {
    controls.enabled = false; S.setCam && S.stopCamera(); S.setWheelSpin(false); $('#spinBtn').classList.remove('on');
    controls.autoRotate = false; $('#turnBtn').classList.remove('on');
    $('#info').classList.remove('on'); active = null;
    history.replaceState(null, '', location.pathname + (params.get('build') ? '?build=' + params.get('build') : ''));
  }
}
$$('[data-go]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.go)));
controls.enabled = false;

// ---------- Configurator ----------
const LABELS = { paint: 'Paint', finish: 'Finish', design: 'Wheels', caliper: 'Callipers', interior: 'Interior', stripe: 'Stripes', roof: 'Roof', wing: 'Wing' };
const SWATCH = { paint: (v) => v, finish: (v) => v[0], caliper: (v) => v, interior: (v) => v[0], stripe: (v) => v };
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
function buildConfigUI() {
  const box = $('#cfg'); box.innerHTML = '';
  for (const k of Object.keys(DEFAULT_CONFIG)) {
    const row = document.createElement('div'); row.className = 'row';
    row.innerHTML = `<span class="lbl">${LABELS[k]}</span><div class="opts" role="group" aria-label="${LABELS[k]}"></div>`;
    const opts = row.querySelector('.opts');
    for (const [name, val] of Object.entries(OPTIONS[k])) {
      const b = document.createElement('button'); b.dataset.k = k; b.dataset.v = name; b.title = name; b.setAttribute('aria-label', `${LABELS[k]}: ${name}`);
      if (SWATCH[k]) { b.className = 'sw'; if (val === null) b.classList.add('none'); else b.style.background = hex(SWATCH[k](val)); }
      else b.textContent = k === 'roof' && name === 'Body' ? 'Body colour' : name;
      b.addEventListener('click', () => { S.applyConfig({ [k]: name }); });
      opts.appendChild(b);
    }
    if (SWATCH[k]) { const c = document.createElement('span'); c.className = 'chosen'; c.dataset.chosen = k; opts.appendChild(c); }
    box.appendChild(row);
  }
}
buildConfigUI();
function syncConfigUI(c) {
  $$('#cfg [data-k]').forEach((b) => b.classList.toggle('on', c[b.dataset.k] === b.dataset.v));
  $$('#cfg [data-chosen]').forEach((s) => { s.textContent = c[s.dataset.chosen]; });
}
function syncUrl() {
  if (mode !== 'build') return;
  history.replaceState(null, '', location.pathname + '?build=' + encodeConfig(S.config()) + '#build');
}
S.on('config', (c) => { syncConfigUI(c); syncUrl(); });
S.applyConfig(decodeConfig(params.get('build')));

// ---------- Show controls ----------
$$('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => {
  $$('.tabs [data-tab]').forEach((x) => x.classList.toggle('on', x === b));
  $$('.pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === b.dataset.tab));
}));
$$('[data-scene]').forEach((b) => b.addEventListener('click', () => S.setScene(b.dataset.scene)));
S.on('scene', (name, state) => {
  $$('[data-scene]').forEach((b) => b.classList.toggle('on', b.dataset.scene === name));
  if (state === 'loading' && name !== 'studio' && name !== 'night' && mode === 'build') toast('Loading the ' + name + ' scene…');
});
$$('[data-cam]').forEach((b) => b.addEventListener('click', () => S.setCam(b.dataset.cam)));
$('#lightsBtn').addEventListener('click', (e) => { S.setLights(!S.lights()); e.currentTarget.classList.toggle('on', S.lights()); });
$('#turnBtn').addEventListener('click', (e) => { controls.autoRotate = !controls.autoRotate; controls.autoRotateSpeed = 0.8; e.currentTarget.classList.toggle('on', controls.autoRotate); });
$('#spinBtn').addEventListener('click', (e) => { S.setWheelSpin(!S.wheelSpin()); e.currentTarget.classList.toggle('on', S.wheelSpin()); sound.setRev(S.wheelSpin() ? 0.45 : 0.02, 0.8); });
$('#doorsBtn').addEventListener('click', () => S.setDoors(!S.doorsOpen()));
$('#driveIn').addEventListener('click', () => { S.setDoors(false, true); S.setCam('side'); setTimeout(() => S.driveIn(), 700); });
S.on('doors', (open) => {
  $('#doorsBtn').classList.toggle('on', open);
  if (open) { sound.whir(); sound.thunk(1.05); } else { sound.whir(); sound.thunk(1.0); }
});
S.on('speed', (v) => { if (sound.running()) sound.setRev(Math.min(1, v / 14), 0.12); });
S.on('arrived', () => { if (sound.running()) sound.setRev(0.02, 0.9); });

// sound
function setSound(on) {
  sound.setEnabled(on);
  $('#soundbtn').textContent = on ? 'Sound on' : 'Sound off'; $('#soundbtn').classList.toggle('on', on); $('#soundbtn').setAttribute('aria-pressed', on);
  if (!on) $('#engine').textContent = 'Start engine';
}
$('#soundbtn').addEventListener('click', () => setSound(!sound.on));
$('#engine').addEventListener('click', (e) => {
  if (sound.running()) { sound.stopEngine(); e.currentTarget.textContent = 'Start engine'; e.currentTarget.classList.remove('on'); return; }
  if (!sound.on) setSound(true);
  sound.startEngine(); S.setLights(true); $('#lightsBtn').classList.add('on');
  e.currentTarget.textContent = 'Stop engine'; e.currentTarget.classList.add('on');
});

// photo, fullscreen, phone menu
$('#snapBtn').addEventListener('click', async () => { const r = await S.snap(); toast(r.saved ? 'Saved to ' + r.saved : 'Photo saved'); });
$('#fs').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast('Fullscreen is not available here'));
  else toast('Fullscreen is not available on this device');
});
document.addEventListener('fullscreenchange', () => { $('#fs').textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen'; });
$('#menu').addEventListener('click', () => { const o = $('#panel').classList.toggle('open'); $('#menu').setAttribute('aria-expanded', o); $('#menu').classList.toggle('on', o); });

// ---------- Hotspots ----------
const HOTS = [
  { t: 'Carbon rear wing', d: 'A 1.6 m carbon wing on swan-neck mounts. It adds downforce at speed without lifting the nose.', p: [-2.2, 1.16, 0], n: [-0.4, 1, 0], cam: [[-5.0, 2.4, 3.0], [-1.9, 0.95, 0]] },
  { t: 'Nose intake', d: 'The mouth is sculpted into the nose itself. A honeycomb grille feeds the front radiators.', p: [2.43, 0.3, 0], n: [1, 0, 0], cam: [[4.5, 0.6, 1.5], [2.2, 0.35, 0]] },
  { t: 'Projector headlights', d: 'Twin projectors in chrome bezels, underlined by a light-blade running light.', p: [2.24, 0.56, 0.6], n: [1, 0.2, 0.4], cam: [[3.6, 0.62, 1.75], [2.2, 0.52, 0.55]] },
  { t: 'Wheels and brakes', d: '20-inch wheels in three designs, carbon-ceramic discs and big callipers. At night the discs glow hot.', p: [1.5, 0.35, 1.0], n: [0, 0, 1], cam: [[2.7, 0.5, 2.7], [1.5, 0.35, 0.85]] },
  { t: 'Scissor doors', d: 'Hinged at the front, they swing up and forward. Click either door to open or close it.', p: [0.25, 0.62, 1.02], n: [0, 0, 1], cam: [[3.9, 1.9, 4.7], [0.3, 0.8, 0]], doors: true },
  { t: 'Side intakes', d: 'Cool air for the mid-mounted engine that sits right behind the cabin.', p: [-0.85, 0.5, 1.07], n: [0, 0, 1], cam: [[-1.0, 0.9, 3.6], [-0.85, 0.5, 0.9]] },
  { t: 'Cockpit', d: 'Bucket seats with deep bolsters, a gauge binnacle in the driver’s line of sight and a centre screen.', p: [0.1, 0.98, 0], n: [0, 1, 0], cam: [[2.4, 2.6, 3.4], [-0.05, 0.55, 0]], doors: true },
  { t: 'Quad exhausts', d: 'Four tips set into a carbon diffuser below the light blade.', p: [-2.52, 0.26, 0.12], n: [-1, 0, 0], cam: [[-4.4, 0.7, 1.6], [-2.4, 0.3, 0]] },
];
const hotBox = $('#hots'); let hotsOn = true;
HOTS.forEach((h, idx) => {
  const b = document.createElement('button'); b.className = 'hot'; b.setAttribute('aria-label', h.t); b.title = h.t;
  b.addEventListener('click', () => openHot(idx)); hotBox.appendChild(b); h.el = b; h.P = V(h.p); h.N = V(h.n).normalize();
});
hotBox.classList.add('on'); $('#hotbtn').classList.add('on');
$('#hotbtn').addEventListener('click', (e) => { hotsOn = !hotsOn; hotBox.classList.toggle('on', hotsOn); e.currentTarget.classList.toggle('on', hotsOn); });
function openHot(i) {
  const h = HOTS[i]; $('#info h3').textContent = h.t; $('#info p').textContent = h.d; $('#info').classList.add('on');
  const T = h.cam[1], P = h.cam[0].map((v, i) => T[i] + (v - T[i]) * 1.5);
  S.setCam([P, T, 1300]); if (h.doors) S.setDoors(true);
}
$('#infoclose').addEventListener('click', () => $('#info').classList.remove('on'));
const wp = new THREE.Vector3(), tmp = new THREE.Vector3();
function hotFrame() {
  if (!hotsOn) return;
  for (const h of HOTS) {
    wp.copy(h.P); car.localToWorld(wp);
    const facing = tmp.copy(camera.position).sub(wp).normalize().dot(h.N) > 0.12;
    tmp.copy(wp).project(camera);
    const vis = facing && tmp.z < 1 && Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1;
    h.el.classList.toggle('hide', !vis);
    if (vis) { h.el.style.left = ((tmp.x + 1) / 2 * innerWidth) + 'px'; h.el.style.top = ((1 - tmp.y) / 2 * innerHeight) + 'px'; }
  }
}

// ---------- Summary and sharing ----------
const linkFor = () => location.origin + location.pathname + '?build=' + encodeConfig(S.config()) + '#build';
$('#finishBtn').addEventListener('click', () => {
  const c = S.config();
  $('#sumimg').src = S.thumbnail(900);
  $('#sumlist').innerHTML = Object.keys(DEFAULT_CONFIG).map((k) => `<li><span>${LABELS[k]}</span>${k === 'roof' && c[k] === 'Body' ? 'Body colour' : c[k]}</li>`).join('');
  $('#sumlink').value = linkFor();
  $('#shareBtn').style.display = navigator.share ? '' : 'none';
  $('#sum').classList.add('on');
});
$('#sumclose').addEventListener('click', () => $('#sum').classList.remove('on'));
$('#sum').addEventListener('click', (e) => { if (e.target.id === 'sum') $('#sum').classList.remove('on'); });
$('#copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#sumlink').value); toast('Link copied'); }
  catch { $('#sumlink').select(); toast('Press Ctrl+C (or Cmd+C) to copy'); }
});
$('#shareBtn').addEventListener('click', () => navigator.share({ title: 'My Forma GT', text: 'Here is the Forma GT I built:', url: $('#sumlink').value }).catch(() => {}));
$('#dlBtn').addEventListener('click', () => { const a = document.createElement('a'); a.href = $('#sumimg').src; a.download = 'my_forma_gt.jpg'; a.click(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('#sum').classList.remove('on'); $('#info').classList.remove('on'); } });

// ---------- Start ----------
$('#load').style.opacity = 0; setTimeout(() => $('#load').remove(), 800);
const startBuild = location.hash === '#build' || params.has('scene') || params.has('cam') || params.has('night');
if (startBuild) {
  setMode('build', { keepCam: true });
  if (params.get('scene')) S.setScene(params.get('scene')); else if (params.has('night')) S.setScene('night');
  if (params.has('nofly') || params.has('cam') || reducedMotion) S.setCam(params.get('cam') && CAMS[params.get('cam')] ? params.get('cam') : 'hero', true); else S.flyIn();
} else {
  storyFrame();
  if (scrollY < 40 && !reducedMotion && !params.has('nofly')) S.driveIn(4600);
}
window.__api = { ...S, setMode, mode: () => mode, sound, openHot };
window.__ready = true;
