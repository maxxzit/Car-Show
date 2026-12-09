// Forma GT studio engine: renderer, scenes, model, materials, animation and configuration.
// Used by the story page and the configurator (index.html).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

const ROOT = new URL('../', import.meta.url);
const asset = (p) => new URL(p, ROOT).href;

// ---------- Configuration options ----------
export const OPTIONS = {
  paint: { Rosso: 0x5c0208, Midnight: 0x0b1a3a, Verde: 0x0f3b26, Bianco: 0xe9e9e6, Nero: 0x0a0a0b, Arancio: 0xc8440b, Argento: 0x9ea3a8 },
  finish: { Silver: [0xc9ccd0, 0.18], Graphite: [0x2a2c30, 0.3], Gold: [0xb08a3e, 0.22], Black: [0x0d0d0e, 0.35] },
  design: { Classic: 'rim', 'Twin-spoke': 'rimB', Turbofan: 'rimC' },
  caliper: { Giallo: 0xf2c200, Rosso: 0xc0141c, Blu: 0x1d4fd8, Nero: 0x18181a, Argento: 0xb8bcc2 },
  interior: {
    Nero: [0x0c0c0d, 0x1b1b1d, 0x8d0a12],
    Rosso: [0x5a0a0e, 0x1a1a1c, 0x16161a],
    Cuoio: [0x6e4222, 0x2a1d14, 0xd8c3a0],
    Grigio: [0x55585d, 0x2b2c2f, 0x1f5ad8],
  },
  stripe: { None: null, Bianco: 0xeeeeea, Nero: 0x0b0b0c, Oro: 0xb8913f, Rosso: 0x8f0c14 },
  roof: { Black: 'gloss_black', Body: 'paint' },
  wing: { On: true, Off: false },
};
export const DEFAULT_CONFIG = { paint: 'Rosso', finish: 'Silver', design: 'Classic', caliper: 'Giallo', interior: 'Nero', stripe: 'None', roof: 'Black', wing: 'On' };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
export function encodeConfig(c) { return Object.keys(DEFAULT_CONFIG).map((k) => slug(c[k])).join('.'); }
export function decodeConfig(str) {
  const out = { ...DEFAULT_CONFIG }; if (!str) return out;
  const parts = String(str).split('.');
  Object.keys(DEFAULT_CONFIG).forEach((k, i) => { const hit = Object.keys(OPTIONS[k]).find((n) => slug(n) === parts[i]); if (hit) out[k] = hit; });
  return out;
}

// Camera presets: [position, target] with the car's nose towards +x and its right side towards +z.
export const CAMS = {
  hero: [[6.2, 1.55, 4.6], [0.1, 0.45, 0]],
  rear: [[-6.0, 1.7, 4.4], [-0.2, 0.5, 0]],
  side: [[0.0, 0.75, 9.6], [0, 0.5, 0]],
  low: [[4.6, 0.38, 2.9], [0.6, 0.55, 0]],
  top: [[0.01, 10.5, 0.01], [0, 0, 0]],
  cabin: [[2.4, 2.6, 3.4], [-0.05, 0.55, 0]],
};

export async function createStudio(opts = {}) {
  const lowPower = opts.lowPower ?? (matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600);
  const events = {}; const emit = (n, ...a) => (events[n] || []).forEach((f) => f(...a));

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.72;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'stage';
  (opts.parent || document.body).appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 400);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0, 0.5, 0);
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 1.2; controls.maxDistance = 30;

  // ---------- Environments ----------
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const glow = (s, c, i, p, sc) => { const m = new THREE.Mesh(unitBox, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(...p); m.scale.set(...sc); s.add(m); return m; };
  function makeNightEnv() {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x050608);
    glow(s, 0xffffff, 2.2, [0, 6, 0], [10, 0.1, 1.2]);
    glow(s, 0xffffff, 1.6, [-6, 2.5, 0], [0.1, 1.2, 9]);
    glow(s, 0xffffff, 1.6, [6, 2.5, 0], [0.1, 1.2, 9]);
    glow(s, 0x88aaff, 1.5, [0, 2, -8], [12, 0.6, 0.1]);
    glow(s, 0xffaa77, 1.2, [0, 2, 8], [12, 0.6, 0.1]);
    return pmrem.fromScene(s, 0.02).texture;
  }
  const hdr = {}; const rgbe = new RGBELoader();
  // full float keeps very bright sky pixels from overflowing half-float precision (which shows as black blocks)
  if (renderer.extensions.has('OES_texture_float_linear')) rgbe.setDataType(THREE.FloatType);
  function loadHDR(file) {
    if (!hdr[file]) hdr[file] = rgbe.loadAsync(asset('assets/hdri/' + file)).then((t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      return { tex: t, env: pmrem.fromEquirectangular(t).texture };
    });
    return hdr[file];
  }

  // ---------- Set: floor, reflections, sky ----------
  scene.background = new THREE.Color(0x1a1c20);
  scene.fog = new THREE.Fog(0x1a1c20, 14, 40);
  const floorMat = new THREE.MeshPhysicalMaterial({ color: 0x0c0d0f, roughness: 0.55, metalness: 0.0, envMapIntensity: 0.18 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 96), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  let mirror = null;
  if (!lowPower) {
    // a sharp mirror under a mostly-opaque glossy floor reads as a polished showroom floor
    mirror = new Reflector(new THREE.CircleGeometry(40, 64), { textureWidth: 1024, textureHeight: 1024, color: 0xa0a0a0 });
    mirror.rotation.x = -Math.PI / 2; mirror.position.y = -0.002; scene.add(mirror);
    floorMat.transparent = true; floorMat.opacity = 0.8;
  }
  const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.7 }));
  shadowCatcher.rotation.x = -Math.PI / 2; shadowCatcher.position.y = 0.003; shadowCatcher.receiveShadow = true; shadowCatcher.visible = false; scene.add(shadowCatcher);
  let skybox = null;

  // ---------- Lights ----------
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(4, 9, 5); key.castShadow = true;
  key.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.02; key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 30 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd4ff, 0.8); rim.position.set(-6, 4, -5); scene.add(rim);
  const hemi = new THREE.HemisphereLight(0xdfe6ff, 0x202020, 0.25); scene.add(hemi);

  // ---------- Car materials ----------
  const M = {
    paint: new THREE.MeshPhysicalMaterial({ color: OPTIONS.paint.Rosso, metalness: 0.55, roughness: 0.34, clearcoat: 1.0, clearcoatRoughness: 0.025, envMapIntensity: 1.0 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x05070a, metalness: 0, roughness: 0.12, transparent: true, opacity: 0.62, envMapIntensity: 0.9, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 0.12, ior: 1.5 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.06, transmission: 1, thickness: 0.01, ior: 1.5, transparent: true, envMapIntensity: 1.4 }),
    housing: new THREE.MeshStandardMaterial({ color: 0x111215, metalness: 1, roughness: 0.12 }),
    projector: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e6, emissiveIntensity: 5 }),
    drl: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe8f0ff, emissiveIntensity: 6 }),
    taillight: new THREE.MeshPhysicalMaterial({ color: 0x5a0000, emissive: 0xff1508, emissiveIntensity: 4, roughness: 0.15, clearcoat: 1 }),
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x111214, metalness: 0.3, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05 }),
    grille: new THREE.MeshStandardMaterial({ color: 0x08090a, metalness: 0.2, roughness: 0.65 }),
    satin: new THREE.MeshStandardMaterial({ color: 0x2c2d30, metalness: 1, roughness: 0.35 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xf2f2f4, metalness: 1, roughness: 0.04 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 1, roughness: 0.06, envMapIntensity: 0.5 }),
    titanium: new THREE.MeshStandardMaterial({ color: 0x8c86a0, metalness: 1, roughness: 0.22 }),
    gloss_black: new THREE.MeshPhysicalMaterial({ color: 0x050506, metalness: 0.0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 0.55 }),
    plate: new THREE.MeshStandardMaterial({ color: 0xf2f1ea, roughness: 0.45 }),
    alcantara: new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 1 }),
    redstitch: new THREE.MeshStandardMaterial({ color: 0x8d0a12, roughness: 0.7 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.6 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.85, metalness: 0, envMapIntensity: 0.6 }),
    rim: new THREE.MeshPhysicalMaterial({ color: 0xc9ccd0, metalness: 1, roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x6d6e72, metalness: 1, roughness: 0.45, emissive: 0xff3a00, emissiveIntensity: 0 }),
    caliper: new THREE.MeshPhysicalMaterial({ color: 0xf2c200, roughness: 0.3, clearcoat: 1 }),
    liner: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.95, side: THREE.DoubleSide }),
    honeycomb: new THREE.MeshStandardMaterial({ color: 0x141518, metalness: 0.7, roughness: 0.35 }),
    gauge: new THREE.MeshStandardMaterial({ color: 0x05070a, emissive: 0x3a8cff, emissiveIntensity: 1.4, roughness: 0.3 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x05070a, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.2 }),
  };
  const emissiveBase = { projector: 5, drl: 6, taillight: 4 };

  // paint: metallic flake in the base layer plus optional racing stripes, both in world space
  const stripeU = { stripeColor: { value: new THREE.Color(0xffffff) }, stripeOn: { value: 0 } };
  M.paint.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, stripeU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlake;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlake = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlake;\nuniform vec3 stripeColor;\nuniform float stripeOn;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float az = abs(vFlake.z); float aa = fwidth(az);
          float band = smoothstep(0.05 - aa, 0.05 + aa, az) * (1.0 - smoothstep(0.215 - aa, 0.215 + aa, az));
          diffuseColor.rgb = mix(diffuseColor.rgb, stripeColor, band * stripeOn); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 fc = floor(vFlake * 650.0);
          vec3 r = fract(sin(vec3(dot(fc, vec3(12.9898, 78.233, 37.719)), dot(fc, vec3(39.346, 11.135, 83.155)), dot(fc, vec3(73.156, 52.235, 9.151)))) * 43758.5453);
          float fade = 1.0 - smoothstep(0.0006, 0.0025, length(fwidth(vFlake)));
          normal = normalize(normal + (r - 0.5) * 0.08 * fade); }`);
  };
  // tail light: segmented light blade
  M.taillight.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.45 + 0.55 * smoothstep(0.25, 0.4, abs(fract(vW.z * 22.0) - 0.5) * 2.0);');
  };
  // centre screen: a little navigation display drawn on a canvas
  function screenTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#050a14'; x.fillRect(0, 0, 512, 256);
    x.strokeStyle = 'rgba(90,140,255,0.35)'; x.lineWidth = 2;
    for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(0, 30 + i * 28 + Math.sin(i) * 10); x.bezierCurveTo(160, 10 + i * 30, 300, 60 + i * 22, 320, 40 + i * 27); x.stroke(); }
    x.strokeStyle = '#4f8bff'; x.lineWidth = 6; x.beginPath(); x.moveTo(40, 230); x.bezierCurveTo(120, 160, 200, 170, 300, 60); x.stroke();
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(300, 60, 7, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(8,14,28,0.92)'; x.fillRect(340, 0, 172, 256);
    x.fillStyle = '#e8eefc'; x.font = '700 64px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('0', 426, 110);
    x.font = '500 20px system-ui, sans-serif'; x.fillStyle = '#7f9bd6'; x.fillText('KM/H', 426, 140);
    x.font = '700 22px system-ui, sans-serif'; x.fillStyle = '#e8eefc'; x.fillText('FORMA', 426, 210);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  M.screen.emissiveMap = screenTexture();

  // tyre sidewall lettering
  function sidewallTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const x = c.getContext('2d'); x.translate(512, 512);
    x.fillStyle = 'rgba(205,205,208,0.95)'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const ring = (text, r, size, start) => {
      x.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
      const chars = [...text]; const step = (size * 0.78) / r; let a = start - (chars.length - 1) * step / 2;
      for (const ch of chars) { x.save(); x.rotate(a); x.translate(0, -r); x.fillText(ch, 0, 0); x.restore(); a += step; }
    };
    const R = 512 * (0.305 / 0.36);
    ring('FORMA  PERFORMANCE', R, 46, 0);
    ring('285/30 ZR20  ·  101Y', R, 34, Math.PI);
    return new THREE.CanvasTexture(c);
  }
  const sidewallMat = new THREE.MeshStandardMaterial({ map: sidewallTexture(), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false });

  // ---------- Post-processing ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  gtao.updateGtaoMaterial({ radius: 0.25, distanceExponent: 1.5, thickness: 1.0, scale: 1.0, samples: lowPower ? 12 : 24 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: lowPower ? 8 : 16 });
  gtao.blendIntensity = 0.6;
  composer.addPass(gtao);
  const bokeh = new BokehPass(scene, camera, { focus: 5, aperture: 0.0025, maxblur: 0.006 });
  bokeh.enabled = false; composer.addPass(bokeh);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.25, 3.2);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const smaa = new SMAAPass(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio());
  composer.addPass(smaa);
  let dofWanted = false;

  // ---------- Model ----------
  const car = new THREE.Group(); scene.add(car);
  const shCanvas = document.createElement('canvas'); shCanvas.width = shCanvas.height = 256;
  const g2 = shCanvas.getContext('2d'); const grd = g2.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.85)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.45)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = grd; g2.fillRect(0, 0, 256, 256);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCanvas), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = 0.004; car.add(contact);

  const doors = {}; const doorT = { door_r: 0, door_l: 0 }; const doorGoal = { door_r: 0, door_l: 0 };
  const wheelSets = { rim: [], rimB: [], rimC: [] }; const spinners = [];
  let root = null;
  const gltf = await new Promise((res, rej) => new GLTFLoader().load(asset('forma_gt.glb'), res, (e) => opts.onProgress && opts.onProgress(e), rej));
  root = gltf.scene;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material && o.material.name;
    if (M[name]) o.material = M[name];
    o.castShadow = !['glass', 'lens'].includes(name);
    o.receiveShadow = true;
    if (name === 'glass') o.renderOrder = 2;
  });
  car.add(root);
  const box = new THREE.Box3().setFromObject(root);
  root.position.y -= box.min.y;
  root.updateMatrixWorld(true);
  for (const [side, zs] of [['door_r', 1], ['door_l', -1]]) {
    const pivot = new THREE.Group(); pivot.name = side + '_hinge';
    pivot.position.set(1.035, 0.62, zs * 0.87);
    root.add(pivot); pivot.updateMatrixWorld(true);
    for (const n of [side, side.replace('door', 'win'), side.replace('door', 'handle')]) { const o = root.getObjectByName(n); if (o) pivot.attach(o); }
    pivot.userData.side = zs; doors[side] = pivot;
  }
  root.traverse((o) => {
    const m = /^(tire|rim|rimB|rimC|disc)_\d$/.exec(o.name); if (!m) return;
    spinners.push(o); if (wheelSets[m[1]]) wheelSets[m[1]].push(o);
  });
  // screen UVs (the box has none): planar map across its face
  const scr = root.getObjectByName('screen');
  if (scr) scr.traverse((o) => {
    if (!o.isMesh) return; const p = o.geometry.attributes.position; const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getZ(i) + 1) / 2; uv[i * 2 + 1] = (p.getY(i) + 1) / 2; }
    o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
  // sidewall lettering on each tyre's outer face
  root.traverse((o) => {
    if (!/^tire_\d$/.test(o.name)) return;
    const mesh = o.children.find((c) => c.isMesh) || o; mesh.updateMatrixWorld(true);
    const ctr = new THREE.Vector3(); o.getWorldPosition(ctr);
    const out = ctr.z > 0 ? 1 : -1;
    const pos = ctr.clone().add(new THREE.Vector3(0, 0, out * 0.115));
    const geo = new DecalGeometry(mesh, pos, new THREE.Euler(0, out > 0 ? 0 : Math.PI, 0), new THREE.Vector3(0.72, 0.72, 0.09));
    geo.applyMatrix4(mesh.matrixWorld.clone().invert());
    const decal = new THREE.Mesh(geo, sidewallMat); decal.renderOrder = 1; mesh.add(decal);
  });
  const roofMeshes = []; const roof = root.getObjectByName('roof'); if (roof) roof.traverse((o) => o.isMesh && roofMeshes.push(o));
  const wing = root.getObjectByName('wing');

  // ---------- Configuration ----------
  const config = { ...DEFAULT_CONFIG };
  function applyConfig(c = {}) {
    Object.assign(config, c);
    const p = OPTIONS.paint[config.paint]; M.paint.color.set(p); M.paint.metalness = (config.paint === 'Bianco' || config.paint === 'Nero') ? 0.15 : 0.55;
    const [fc, fr] = OPTIONS.finish[config.finish]; M.rim.color.set(fc); M.rim.roughness = fr;
    const d = OPTIONS.design[config.design]; for (const k in wheelSets) wheelSets[k].forEach((o) => { o.visible = k === d; });
    M.caliper.color.set(OPTIONS.caliper[config.caliper]);
    const [l, a, s] = OPTIONS.interior[config.interior]; M.leather.color.set(l); M.alcantara.color.set(a); M.redstitch.color.set(s);
    const st = OPTIONS.stripe[config.stripe]; stripeU.stripeOn.value = st === null ? 0 : 1; if (st !== null) stripeU.stripeColor.value.set(st);
    const rm = M[OPTIONS.roof[config.roof]]; roofMeshes.forEach((o) => { o.material = rm; });
    if (wing) wing.visible = OPTIONS.wing[config.wing];
    emit('config', { ...config });
  }

  // ---------- Scenes ----------
  const SCENES = {
    studio: { hdr: 'studio_small_08_1k.hdr', bg: 0x1a1c20, fog: [0x1a1c20, 14, 40], env: 0.55, floor: [0x0c0d0f, 0.55], key: [0xffffff, 1.2, [4, 9, 5]], rim: [0xbfd4ff, 0.6], hemi: 0.15, bloom: 0.22, exp: 0.78 },
    garage: { hdr: 'empty_warehouse_01_1k.hdr', sky: true, env: 1.0, key: [0xfff4e8, 1.4, [3, 9, 2]], rim: [0xbfd4ff, 0.2], hemi: 0.0, bloom: 0.2, exp: 0.72 },
    dusk: { hdr: lowPower ? 'kiara_1_dawn_1k.hdr' : 'kiara_1_dawn_2k.hdr', sky: true, env: 1.0, key: [0xffc08a, 1.5, [-8, 3, 6]], rim: [0x9aa6ff, 0.2], hemi: 0.0, bloom: 0.3, exp: 0.8, dark: true },
    night: { bg: 0x040506, fog: [0x040506, 14, 40], env: 0.7, floor: [0x060607, 0.45], key: [0xffffff, 0.35, [4, 9, 5]], rim: [0xbfd4ff, 0.6], hemi: 0.03, bloom: 0.35, exp: 0.72, dark: true, glowBrakes: true },
  };
  const nightEnv = makeNightEnv();
  let sceneName = 'studio', lightsOn = true, sceneToken = 0;
  const beams = [];
  for (const z of [-0.6, 0.6]) {
    const sp = new THREE.SpotLight(0xfff3e0, 0, 18, 0.42, 0.6, 1.4);
    sp.position.set(2.25, 0.55, z); sp.target.position.set(8, 0, z * 1.6);
    car.add(sp, sp.target); beams.push(sp);
  }
  const tailGlow = new THREE.PointLight(0xff1a10, 0, 3, 2); tailGlow.position.set(-2.95, 0.04, 0); car.add(tailGlow);
  function applyLights() {
    const S = SCENES[sceneName];
    for (const k in emissiveBase) M[k].emissiveIntensity = lightsOn ? emissiveBase[k] : 0;
    beams.forEach((b) => { b.intensity = lightsOn && S.dark ? 60 : 0; });
    tailGlow.intensity = lightsOn && S.dark ? 2.5 : 0;
    M.disc.emissiveIntensity = S.glowBrakes ? 1.6 : 0;
  }
  async function setScene(name) {
    const S = SCENES[name]; if (!S) return; sceneName = name; const token = ++sceneToken;
    emit('scene', name, 'loading');
    let H = null;
    if (S.hdr) { try { H = await loadHDR(S.hdr); } catch (e) { console.warn('lighting file failed, using the built-in studio', e); } }
    if (token !== sceneToken) return;
    scene.environment = name === 'night' ? nightEnv : (H ? H.env : roomEnv);
    scene.environmentIntensity = S.env;
    if (skybox) { scene.remove(skybox); skybox.geometry.dispose(); skybox = null; }
    if (S.sky && H) {
      skybox = new GroundedSkybox(H.tex, 15, 100); skybox.position.y = 15 - 0.01; scene.add(skybox);
      scene.background = null; scene.fog = null;
      floor.visible = false; if (mirror) mirror.visible = false; shadowCatcher.visible = true;
    } else {
      scene.background = new THREE.Color(S.bg || 0x1a1c20);
      const f = S.fog || [0x1a1c20, 14, 40]; scene.fog = new THREE.Fog(f[0], f[1], f[2]);
      floor.visible = true; if (mirror) mirror.visible = true; shadowCatcher.visible = false;
      floorMat.color.set(S.floor[0]); floorMat.roughness = S.floor[1];
    }
    key.color.set(S.key[0]); key.intensity = S.key[1]; key.position.set(...S.key[2]);
    rim.color.set(S.rim[0]); rim.intensity = S.rim[1]; hemi.intensity = S.hemi;
    bloom.strength = S.bloom; renderer.toneMappingExposure = S.exp;
    applyLights();
    emit('scene', name, 'ready');
  }

  // ---------- Camera helpers ----------
  const fitScale = () => Math.min(3, Math.max(0.84, (camera.aspect < 1 ? 1.2 : 1.35) / camera.aspect));
  function fit(p, t, scaleIt = true) {
    const T = new THREE.Vector3(...t), P = new THREE.Vector3(...p);
    if (scaleIt) P.sub(T).multiplyScalar(fitScale()).add(T);
    return [P, T];
  }
  let camAnim = null, fly = null;
  function setCam(k, instant) {
    const preset = typeof k === 'string' ? CAMS[k] : k; if (!preset) return;
    fly = null;
    if (k === 'cabin') { doorGoal.door_r = doorGoal.door_l = 1; emit('doors', true); }
    const [P, T] = fit(preset[0], preset[1], k !== 'cabin');
    if (instant) { camAnim = null; camera.position.copy(P); controls.target.copy(T); controls.update(); return; }
    camAnim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: P, t1: T, s: performance.now(), d: preset[2] || 1100 };
  }
  function flyIn() {
    const [P, T] = fit(...CAMS.hero);
    const off = P.clone().sub(T); const r1 = off.length(), a1 = Math.atan2(off.x, off.z), h1 = off.y;
    fly = { T, r0: r1 * 2.2, r1, a0: a1 + 2.4, a1, h0: 0.35, h1, s: performance.now(), d: 5200 };
  }
  // the car rolls in from the left and stops at the centre; the wheels turn at the matching speed
  let drive = null; let spinRate = 0; let wheelSpin = false;
  function driveIn(dur = 4200, from = -16) {
    drive = { s: performance.now(), d: dur, from };
    car.position.x = from;
  }

  // ---------- Doors ----------
  function setDoors(open, instant) {
    doorGoal.door_r = doorGoal.door_l = open ? 1 : 0;
    if (instant) doorT.door_r = doorT.door_l = doorGoal.door_r;
    emit('doors', open);
  }
  function toggleDoor(side) { doorGoal[side] = doorGoal[side] > 0.5 ? 0 : 1; emit('doors', doorGoal.door_r > 0.5 || doorGoal.door_l > 0.5, side); }
  const ray = new THREE.Raycaster(); let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; fly = null; camAnim = null; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!controls.enabled || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
    const hit = ray.intersectObjects(car.children, true).find((h) => h.object !== contact); if (!hit) return;
    for (let o = hit.object; o; o = o.parent) for (const k in doors) if (doors[k] === o) return toggleDoor(k);
  });

  // ---------- Photos and clips ----------
  async function snap(name, type = 'image/png', quality = 0.9) {
    composer.render();
    const ext = type === 'image/jpeg' ? '.jpg' : '.png';
    const file = name || ('forma_gt_' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + ext);
    const url = renderer.domElement.toDataURL(type, quality);
    if (location.port === '8765') {
      try { const r = await fetch('/save?name=' + encodeURIComponent(file), { method: 'POST', body: url }); if (r.ok) return { saved: 'renders/' + file }; } catch { /* fall through to a download */ }
    }
    const a = document.createElement('a'); a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
    return { downloaded: file };
  }
  function thumbnail(w = 640) {
    composer.render();
    const c = document.createElement('canvas'); const s = renderer.domElement; c.width = w; c.height = Math.round(w * s.height / s.width);
    c.getContext('2d').drawImage(s, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85);
  }

  // ---------- Resize and loop ----------
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    smaa.setSize(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio());
    emit('resize');
  }
  addEventListener('resize', resize);
  const zAxis = new THREE.Vector3(0, 0, 1), yAxis = new THREE.Vector3(0, 1, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now;
    if (fly) {
      const t = Math.min(1, (now - fly.s) / fly.d), e = 1 - Math.pow(1 - t, 3);
      const r = fly.r0 + (fly.r1 - fly.r0) * e, a = fly.a0 + (fly.a1 - fly.a0) * e, h = fly.h0 + (fly.h1 - fly.h0) * e;
      const rr = Math.sqrt(Math.max(r * r - h * h, 0.01));
      camera.position.set(fly.T.x + Math.sin(a) * rr, fly.T.y + h, fly.T.z + Math.cos(a) * rr);
      controls.target.copy(fly.T); if (t >= 1) fly = null;
    }
    if (camAnim) {
      const t = Math.min(1, (now - camAnim.s) / camAnim.d), e = ease(t);
      camera.position.lerpVectors(camAnim.p0, camAnim.p1, e); controls.target.lerpVectors(camAnim.t0, camAnim.t1, e);
      if (t >= 1) camAnim = null;
    }
    let speed = 0; // m/s of the car body
    if (drive) {
      const t = Math.min(1, (now - drive.s) / drive.d);
      const x = drive.from * Math.pow(1 - t, 3); // cubic ease-out: fast arrival, gentle stop
      speed = dt > 0 ? (x - car.position.x) / dt : 0; car.position.x = x;
      if (t >= 1) { drive = null; car.position.x = 0; emit('arrived'); }
      emit('speed', Math.abs(speed));
    }
    for (const k in doors) {
      doorT[k] += Math.sign(doorGoal[k] - doorT[k]) * Math.min(Math.abs(doorGoal[k] - doorT[k]), dt / 1.1);
      const e = ease(doorT[k]), s = doors[k].userData.side;
      qa.setFromAxisAngle(yAxis, s * 0.14 * e); qb.setFromAxisAngle(zAxis, -1.2 * e);
      doors[k].quaternion.copy(qa).multiply(qb);
    }
    spinRate += ((wheelSpin ? 9 : 0) - spinRate) * Math.min(1, dt * 2.5);
    const omega = speed / 0.348 + spinRate;
    if (Math.abs(omega) > 1e-4) for (const w of spinners) w.rotateOnWorldAxis(zAxis, -omega * dt);
    controls.update();
    bokeh.enabled = dofWanted && !lowPower;
    if (bokeh.enabled) bokeh.uniforms.focus.value = camera.position.distanceTo(controls.target);
    emit('frame', dt);
    composer.render();
  }
  renderer.setAnimationLoop(frame);

  applyConfig();
  setScene('studio');
  window.__scene = scene;

  return {
    THREE, scene, camera, controls, renderer, car, M, lowPower, config: () => ({ ...config }),
    on: (n, f) => { (events[n] ||= []).push(f); },
    applyConfig, setScene, scene: () => sceneName,
    setLights: (v) => { lightsOn = v; applyLights(); }, lights: () => lightsOn,
    setCam, flyIn, fit, fitScale, camBusy: () => !!(fly || camAnim),
    stopCamera: () => { fly = null; camAnim = null; },
    setDoors, doorsOpen: () => doorGoal.door_r > 0.5 || doorGoal.door_l > 0.5,
    setWheelSpin: (v) => { wheelSpin = v; }, wheelSpin: () => wheelSpin,
    driveIn, driving: () => !!drive,
    setDof: (v) => { dofWanted = v; },
    snap, thumbnail,
    step: (frames = 60, ms = 1000 / 60) => { for (let i = 0; i < frames; i++) frame(prev + ms); },
  };
}
