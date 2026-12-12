// GOJET — "Primeira corrida" safety-rule artworks (procedural three.js renders).
// Loaded by render.html?scene=N (N = 1..6, 0 = kickstand debug). Driven by render.mjs.
//
// Pipeline per frame (all in this page, single WebGL context, SwiftShader friendly):
//   1. reflection pass: main scene mirrored about y=0 into a half-res HDR target
//   2. beauty pass: floor (samples the reflection) + main scene -> canvas (premultiplied)
//   3. glow-mask pass: only objects flagged as light sources, everything else black
//   4. part-ID pass (scenes tag main.userData.parts = [[id, objects], ...] in assembly order): every part flat in
//      its own id, depth-tested, no MSAA; a 2nd pass for see-through "soft" surfaces (userData.partSoft)
//   5. JS post: supersample down, gaussian bloom from mask (added as light, no alpha),
//      edge vignette (no hard borders), premultiplied -> straight alpha conversion,
//      then the final image is split into one layer per part + "ground" (see splitLayers).
// Result: window.__result = { w, h, rgba (base64), w2, h2, rgba2, parts: [{ id, order, depth, x, y, w, h, rgba, rgba2 }] }
// (straight-alpha RGBA8; part crops in 1600 space, rgba2 = the same box / 2 at 800x600). ?parts=0 skips the split.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const Q = new URLSearchParams(location.search);
const SCENE = Number(Q.get('scene') ?? 1);
const W = Number(Q.get('w') ?? 1600);
const H = Number(Q.get('h') ?? 1200);
const SS = Number(Q.get('ss') ?? 2);
const RW = W * SS, RH = H * SS;

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const V2 = (x, y) => new THREE.Vector2(x, y);
const DEG = Math.PI / 180;
// raw (display-referred) colour for ShaderMaterials that write straight to the sRGB canvas
const raw = (hex) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

const PALETTE = {
  navy: 0x091525, navy2: 0x0d2036, blue: 0x2059ac, glow: 0x4ca8ff, sky: 0x8fc7ff, ice: 0xb6ecff, white: 0xffffff,
};

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({
  antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: true, powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(RW, RH, false);
renderer.setClearColor(0x000000, 0);
renderer.autoClear = false;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.style.width = `${Math.min(W, 800)}px`;
document.body.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
/**
 * Dark studio environment for the lacquer/glass hero objects: near-black navy surround, a few long softbox
 * strips (white key, cool cyan rim, faint violet kicker) and a pale lavender floor bounce (the page colour).
 * Gives clean, graphic reflections instead of the bright grey RoomEnvironment wash.
 */
function makeStudioEnv(o = {}) {
  const sc = new THREE.Scene();
  const bg = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTop: { value: new THREE.Color(o.top ?? 0x1a2238) }, uMid: { value: new THREE.Color(o.mid ?? 0x0b1020) }, uBot: { value: new THREE.Color(o.bot ?? 0x8a879c) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.9, y)) : mix(uMid, uBot, smoothstep(-0.02, -0.35, y)); gl_FragColor = vec4(c, 1.0); }',
  }));
  sc.add(bg);
  const box = (w, h, pos, color, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 1, 0); sc.add(m); return m;
  };
  box(7, 2.2, [0, 9, 1], 0xffffff, o.topK ?? 2.4);          // overhead softbox
  box(1.1, 7, [-8, 3, 5], 0xffffff, o.keyK ?? 5.0);        // key strip (front-left)
  box(0.7, 7, [8, 3, -3], 0x8fd8ff, o.rimK ?? 4.0);        // cool rim strip (back-right)
  box(0.6, 5, [-7, 2.5, -6], 0xc59bff, o.violetK ?? 2.2);  // violet kicker (back-left)
  box(9, 3, [1, 2.5, 10], 0xdfe4ff, o.fillK ?? 0.55);      // broad, dim front fill
  return pmrem.fromScene(sc, 0.0).texture;
}

// ---------------------------------------------------------------- shared materials / helpers
const LIGHT_BLEND = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};
const PREMUL_BLEND = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

function canvasTex(size, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = size[0]; c.height = size[1];
  draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const radialTex = canvasTex([256, 256], (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.18, 'rgba(255,255,255,0.62)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.2)');
  gr.addColorStop(0.75, 'rgba(255,255,255,0.05)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const shadowTex = canvasTex([256, 256], (g, w, h) => {
  // soft navy (not pure black) so the baked shadow sits nicely on the lavender studio floor
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(11,22,48,0.9)');
  gr.addColorStop(0.3, 'rgba(11,22,48,0.55)');
  gr.addColorStop(0.62, 'rgba(11,22,48,0.16)');
  gr.addColorStop(1, 'rgba(11,22,48,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});

/** flat additive light decal lying on the floor */
function floorGlow(color, sx, sz, intensity = 1) {
  const m = new THREE.MeshBasicMaterial({ map: radialTex, color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false, ...LIGHT_BLEND });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), m);
  p.rotation.x = -Math.PI / 2; p.position.y = 0.002;
  p.userData.maskHide = true; p.userData.noReflect = true;
  return p;
}
function contactShadow(sx, sz, opacity = 0.8) {
  const m = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false, toneMapped: false, color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -1 });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), m);
  p.rotation.x = -Math.PI / 2; p.position.y = 0.001;
  p.userData.maskHide = true; p.userData.noReflect = true;
  return p;
}

const RIM_VS = /* glsl */`
  varying vec3 vN; varying vec3 vV;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
function rimMaterial(color, power = 2.6, intensity = 1, extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: raw(color) }, uPow: { value: power }, uInt: { value: intensity }, uBase: { value: extra.base ?? 0.0 } },
    vertexShader: RIM_VS,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uPow; uniform float uInt; uniform float uBase;
      varying vec3 vN; varying vec3 vV;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPow);
        gl_FragColor = vec4(uColor * (f + uBase) * uInt, 1.0);
      }`,
    ...LIGHT_BLEND, side: extra.side ?? THREE.FrontSide,
  });
}

/** fresnel that DARKENS (premultiplied over): defines clear glass silhouettes on a light background */
function darkRimMaterial(color, power = 2.2, intensity = 0.6) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: raw(color) }, uPow: { value: power }, uInt: { value: intensity } },
    vertexShader: RIM_VS,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uPow; uniform float uInt;
      varying vec3 vN; varying vec3 vV;
      void main(){
        float f = clamp(pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPow) * uInt, 0.0, 1.0);
        gl_FragColor = vec4(uColor * f, f);
      }`,
    ...PREMUL_BLEND, side: THREE.DoubleSide,
  });
}
/** glossy dark-navy lacquer with thin-film (iridescent) accents — matches the reference bust */
function lacquer(o = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: o.color ?? 0x0f1d3f, metalness: o.metal ?? 0.05, roughness: o.rough ?? 0.2,
    clearcoat: 1, clearcoatRoughness: o.ccRough ?? 0.03, envMapIntensity: o.envI ?? 1.25,
    iridescence: o.irid ?? 0.55, iridescenceIOR: 1.45, iridescenceThicknessMinimum: (o.iridRange ?? [260, 720])[0], iridescenceThicknessMaximum: (o.iridRange ?? [260, 720])[1],
    specularIntensity: 1, sheen: o.sheen ?? 0.0, sheenColor: new THREE.Color(0x8fc7ff), sheenRoughness: 0.4,
    emissive: new THREE.Color(o.emissive ?? 0x000000), emissiveIntensity: o.emissiveI ?? 1,
    side: o.side ?? THREE.FrontSide,
  });
}

// ---------------------------------------------------------------- glyphs
let GLYPHS = null;
function glyphShapes(key) {
  const g = GLYPHS[key];
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${g.d}"/></svg>`);
  const shapes = [];
  for (const p of data.paths) shapes.push(...p.toShapes());
  return { shapes, w: g.w, cap: g.cap };
}
/** text geometry with cap height `cap` (world units), x-centred, baseline y=0 */
function textGeometry(key, cap, extrude = null, split = false) {
  const { shapes, cap: c0 } = glyphShapes(key);
  const s = cap / c0;
  const build = (shs) => {
    let geo;
    if (extrude) {
      geo = new THREE.ExtrudeGeometry(shs, {
        depth: extrude.depth / s, bevelEnabled: true, bevelThickness: extrude.bevelT / s, bevelSize: extrude.bevelS / s,
        bevelSegments: extrude.bevelSeg ?? 5, curveSegments: 14,
      });
      // smooth the rounded bevels, keep the outline corners crisp (done in font units: the helper hashes at 1e-2)
      if (extrude.smooth) {
        toCreasedNormals(geo, extrude.smooth);
        // caps (group 0) stay perfectly flat: smoothed rim normals would streak across the big cap triangles
        const n = geo.attributes.normal, p = geo.attributes.position, g0 = geo.groups[0];
        for (let i = g0.start; i < g0.start + g0.count; i++) n.setXYZ(i, 0, 0, p.getZ(i) > extrude.depth / s / 2 ? 1 : -1);
        n.needsUpdate = true;
      }
    } else {
      geo = new THREE.ShapeGeometry(shs, 16);
    }
    geo.scale(s, s, s);
    return geo;
  };
  // split: one geometry per outer shape (= per glyph here), all sharing the whole string's centring
  const geos = split ? shapes.map((sh) => build([sh])) : [build(shapes)];
  const bb = new THREE.Box3();
  geos.forEach((g) => { g.computeBoundingBox(); bb.union(g.boundingBox); });
  geos.forEach((g) => { g.translate(-(bb.min.x + bb.max.x) / 2, 0, extrude ? -(bb.min.z + bb.max.z) / 2 : 0); g.computeBoundingBox(); });
  return split ? geos : geos[0];
}

// ---------------------------------------------------------------- scooter
let JET = null;
async function loadJet() {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
  const g = await l.loadAsync('/public/product/jet-rig.glb');
  JET = g.scene;
}
const KICK_PIVOT = V3(-0.0197, 0.184, -0.1051);
function makeJet({ kick = 0, envI = 1.0, lean = 'auto' } = {}) {
  const root = JET.clone(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.material;
    // keep the model's own colours/maps; only add a lacquer clearcoat on painted/plastic parts
    if (/azul|stem|grafite/i.test(src.name)) {
      const m = new THREE.MeshPhysicalMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(m, src);
      m.defines = { STANDARD: '', PHYSICAL: '' };
      m.clearcoat = 0.75; m.clearcoatRoughness = 0.12;
      o.material = m;
    } else o.material = src.clone();
    o.material.envMapIntensity = envI;
  });
  const inner = new THREE.Group(); // lean happens here (about the wheel contact line, local X)
  while (root.children.length) inner.add(root.children[0]);
  root.add(inner);
  const pivot = new THREE.Group(); pivot.position.copy(KICK_PIVOT); inner.add(pivot);
  root.updateMatrixWorld(true);
  const ks = []; inner.traverse((o) => { if (o.isMesh && o.name.startsWith('kickstand')) ks.push(o); });
  ks.forEach((m) => pivot.attach(m));
  pivot.rotation.z = kick * DEG;
  // lean so the kickstand foot rests on the floor
  inner.updateMatrixWorld(true);
  let low = null; const v = V3();
  for (const m of ks) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      // matrixWorld relative to root (root at identity here)
      if (!low || v.y < low.y) low = v.clone();
    }
  }
  let leanRad = 0;
  if (lean === 'auto' && low && low.z < 0) leanRad = Math.atan2(low.y, low.z) + (low.y > 0 ? Math.PI : -Math.PI);
  if (typeof lean === 'number') leanRad = lean * DEG;
  // tan(theta) = y/z -> theta = atan(y/z)
  if (lean === 'auto' && low && low.z < 0) leanRad = Math.atan(low.y / low.z);
  inner.rotation.x = leanRad;
  root.userData = { pivot, inner, low, leanDeg: leanRad / DEG };
  return root;
}

// ---------------------------------------------------------------- floor (implied white studio floor)
// The floor itself is transparent (the page background *is* the floor); it only carries a soft, blurred,
// fading reflection of the subject. Contact shadows are separate navy-tinted decals.
function makeFloor(o = {}) {
  const radius = o.radius ?? 3;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uCenter: { value: V2(...(o.center ?? [0, 0])) }, uRadius: { value: radius }, uStretch: { value: V2(...(o.stretch ?? [1, 1])) },
      uRefl: { value: null }, uRes: { value: V2(RW, RH) }, uReflK: { value: o.reflK ?? 0.3 }, uHasRefl: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec2 uCenter; uniform float uRadius; uniform vec2 uStretch;
      uniform sampler2D uRefl; uniform vec2 uRes; uniform float uReflK; uniform float uHasRefl;
      varying vec3 vW;
      vec3 tmNeutral(vec3 color){
        const float S = 0.8 - 0.04; const float Ds = 0.15;
        float x = min(color.r, min(color.g, color.b));
        float off = x < 0.08 ? x - 6.25 * x * x : 0.04;
        color -= off;
        float peak = max(color.r, max(color.g, color.b));
        if (peak < S) return color;
        float d = 1. - S; float np = 1. - d * d / (peak + d - S);
        color *= np / peak;
        float g = 1. - 1. / (Ds * (peak - np) + 1.);
        return mix(color, vec3(np), g);
      }
      vec3 toSRGB(vec3 c){ c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        float d = length((vW.xz - uCenter) / uStretch) / uRadius;
        if (uHasRefl < 0.5) discard;
        vec2 uv = gl_FragCoord.xy / uRes;
        vec2 px = 1.6 / uRes;
        vec4 r = texture2D(uRefl, uv) * 0.2;
        r += (texture2D(uRefl, uv + vec2(px.x, 0.0)) + texture2D(uRefl, uv - vec2(px.x, 0.0)) + texture2D(uRefl, uv + vec2(0.0, px.y)) + texture2D(uRefl, uv - vec2(0.0, px.y))) * 0.1;
        r += (texture2D(uRefl, uv + px * 2.0) + texture2D(uRefl, uv - px * 2.0) + texture2D(uRefl, uv + vec2(px.x, -px.y) * 2.0) + texture2D(uRefl, uv - vec2(px.x, -px.y) * 2.0)) * 0.05;
        r += (texture2D(uRefl, uv + vec2(px.x * 3.5, 0.0)) + texture2D(uRefl, uv - vec2(px.x * 3.5, 0.0)) + texture2D(uRefl, uv + vec2(0.0, px.y * 3.5)) + texture2D(uRefl, uv - vec2(0.0, px.y * 3.5))) * 0.05;
        float rm = (1.0 - smoothstep(0.0, 1.0, d)) * uReflK;
        vec3 rc = r.a > 0.002 ? toSRGB(tmNeutral(r.rgb / r.a)) : vec3(0.0);
        float a = clamp(r.a * rm, 0.0, 1.0);
        gl_FragColor = vec4(rc * a, a);
      }`,
    ...PREMUL_BLEND,
  });
  const ext = radius * 2 * Math.max(...(o.stretch ?? [1, 1])) + 2;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ext, ext), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(o.center?.[0] ?? 0, 0, o.center?.[1] ?? 0);
  m.userData.maskHide = true; m.userData.isFloor = true;
  m.renderOrder = -100;
  return m;
}

// ---------------------------------------------------------------- lights (soft studio + cyan/violet thin-film accents)
function addLights(scene, o = {}) {
  scene.environment = envTex;
  scene.environmentIntensity = o.envI ?? 0.9;
  const key = new THREE.DirectionalLight(0xffffff, o.key ?? 2.0); key.position.set(...(o.keyPos ?? [-4, 7, 5]));
  const rimA = new THREE.DirectionalLight(0x4ca8ff, o.rimA ?? 2.2); rimA.position.set(...(o.rimAPos ?? [5, 3.5, -5]));
  const rimB = new THREE.DirectionalLight(0xb7a4ff, o.rimB ?? 1.4); rimB.position.set(...(o.rimBPos ?? [-6, 2.5, -4]));
  const fill = new THREE.HemisphereLight(0xf4f3ff, 0xc9c6dc, o.fill ?? 0.6);
  scene.add(key, rimA, rimB, fill);
  for (const l of [key, rimA, rimB]) { l.target.position.set(...(o.target ?? [0, 0.6, 0])); scene.add(l.target); }
  return { key, rimA, rimB, fill };
}
function spot(scene, pos, target, color = 0xffffff, intensity = 30, angle = 0.45, pen = 0.6) {
  const s = new THREE.SpotLight(color, intensity, 0, angle, pen, 2);
  s.position.set(...pos); s.target.position.set(...target);
  scene.add(s, s.target);
  return s;
}
function camera(pos, target, fov = 30) {
  const c = new THREE.PerspectiveCamera(fov, W / H, 0.05, 200);
  c.position.set(...pos); c.lookAt(V3(...target));
  c.updateMatrixWorld(true);
  return c;
}
function place(obj, x, y, z, rz = 0) { obj.position.set(x, y, z); if (rz) obj.rotation.z = rz; return obj; }
const SH = (sx, sz, op, x, z, rz = 0) => place(contactShadow(sx, sz, op), x, 0.001, z, rz);
/** shadows for a JET standing at (x,z) with heading yaw: broad soft + tight wheel contacts */
function jetShadows(fl, x, z, yaw, k = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw;
  g.add(place(contactShadow(1.55, 0.5, 0.5 * k), 0, 0.001, 0));
  g.add(place(contactShadow(1.25, 0.22, 0.55 * k), 0, 0.0012, 0));
  g.add(place(contactShadow(0.22, 0.12, 0.9 * k), -0.435, 0.0014, 0));
  g.add(place(contactShadow(0.2, 0.12, 0.9 * k), 0.435, 0.0014, 0));
  fl.add(g);
  return g;
}

// ================================================================= SCENES
const S = {};

// 0 — kickstand debug (not shipped)
S[0] = () => {
  const main = new THREE.Scene(); addLights(main);
  const fl = new THREE.Scene();
  [0, -118, 118].forEach((a, i) => {
    const j = makeJet({ kick: a, lean: 0 }); j.position.set(0, 0, (i - 1) * 1.2); main.add(j);
    console.log('kick', a, 'low', JSON.stringify(j.userData.low));
  });
  main.add(new THREE.GridHelper(4, 40, 0x4ca8ff, 0x204060));
  return { main, floor: fl, cam: camera([0.2, 0.35, -4.5], [0, 0.15, 0], 30), bloom: 0 };
};

// thin-film hue ramp, limited to the landing's cyan / blue / violet-magenta (display-referred)
const THIN_FILM_GLSL = /* glsl */`
  vec3 thinFilm(float t){
    t = fract(t);
    vec3 c0 = vec3(0.50, 0.92, 1.00);
    vec3 c1 = vec3(0.32, 0.55, 1.00);
    vec3 c2 = vec3(0.84, 0.50, 1.00);
    float a = t * 3.0;
    return a < 1.0 ? mix(c0, c1, a) : (a < 2.0 ? mix(c1, c2, a - 1.0) : mix(c2, c0, a - 2.0));
  }
`;

/** soft shadow footprint (navy) for a floating object: one broad + one tighter layer, in a rotated group */
function softShadow(fl, x, z, rotY, sx, sz, k = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY;
  g.add(place(contactShadow(sx * 1.25, sz * 2.2, 0.22 * k), 0, 0.001, 0));
  g.add(place(contactShadow(sx * 0.95, sz, 0.3 * k), 0, 0.0012, 0));
  fl.add(g);
  return g;
}

// 1 — 18+ : only the glyphs. Dark navy lacquer-glass, smooth rounded bevels, one thin thin-film edge line,
//           clean reflections; soft contact shadow and a faint floor reflection. Nothing else.
S[1] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 1.2, keyPos: [-5, 8, 7], rimA: 1.4, rimAPos: [6, 4, -6], rimB: 0.8, rimBPos: [-7, 3, -5], target: [0, 1.2, 0], envI: 1.0, fill: 0.3 });
  main.environment = makeStudioEnv();
  const cap = 2.0, D = 0.46, bT = 0.075, bS = 0.045;
  const glyphGeos = textGeometry('18+', cap, { depth: D, bevelT: bT, bevelS: bS, bevelSeg: 12, smooth: 35 * DEG }, true);
  const bb = new THREE.Box3(); glyphGeos.forEach((gg) => bb.union(gg.boundingBox));
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x10245a, metalness: 0.0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.015, envMapIntensity: 1.4,
    iridescence: 0.7, iridescenceIOR: 1.42, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 760, specularIntensity: 1,
  });
  const zEdge = D / 2;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vObj; varying vec3 vObjN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj = position; vObjN = normal;');
    sh.fragmentShader = 'varying vec3 vObj; varying vec3 vObjN;\n' + THIN_FILM_GLSL + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec3 on = normalize(vObjN);
      // one broad, very soft reflection band + one crisp hairline across the front caps
      float capF = smoothstep(0.96, 0.995, on.z) * step(${zEdge.toFixed(4)}, vObj.z);
      float s = vObj.x * 0.36 + vObj.y;
      float band = exp(-pow((s - ${(cap * 0.95).toFixed(3)}) / 0.5, 2.0)) * 0.045 + exp(-pow((s - ${(cap * 1.04).toFixed(3)}) / 0.018, 2.0)) * 0.12;
      gl_FragColor.rgb += vec3(0.82, 0.9, 1.0) * band * capF;
      // thin iridescent edge: the crest of the front bevel (normal ~45deg between side and face)
      float onFront = step(${(zEdge - 0.002).toFixed(4)}, vObj.z);
      float crest = exp(-pow((on.z - 0.55) / 0.13, 2.0)) * onFront;
      float vf = 0.55 + 0.45 * pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.5);
      vec3 tf = thinFilm(vObj.x * 0.16 + vObj.y * 0.22 + on.x * 0.18 + 0.05);
      gl_FragColor.rgb += tf * crest * vf * 0.85;`);
  };
  mat.customProgramCacheKey = () => 'glyph18';
  const g = new THREE.Group();
  const glyphs = glyphGeos.map((gg) => {
    const gl = new THREE.Group();
    const rim = new THREE.Mesh(gg, rimMaterial(PALETTE.sky, 3.0, 0.22)); rim.userData.maskHide = true; rim.renderOrder = 5;
    gl.add(new THREE.Mesh(gg, mat), rim);
    g.add(gl);
    return gl;
  });
  if (glyphs.length !== 3) throw new Error(`expected 3 glyph shapes in "18+", got ${glyphs.length}`);
  glyphs.sort((p, q) => p.children[0].geometry.boundingBox.min.x - q.children[0].geometry.boundingBox.min.x);
  main.userData.parts = [['1', glyphs[0]], ['8', glyphs[1]], ['+', glyphs[2]]];
  const lift = Number(Q.get('lift') ?? 0.22);
  const rotY = Number(Q.get('ry') ?? -27) * DEG;
  g.position.set(0, lift + bS, 0);
  g.rotation.y = rotY;
  main.add(g);
  fl.add(makeFloor({ radius: 3.0, center: [0, 0], stretch: [1.5, 0.6], reflK: Number(Q.get('refl') ?? 0.0) }));
  softShadow(fl, 0, 0, rotY, (bb.max.x - bb.min.x) * 1.0, (bb.max.z - bb.min.z) * 1.6, 0.9);
  const cam = camera([Number(Q.get('cx') ?? 0.0), Number(Q.get('cy') ?? 2.0), Number(Q.get('cz') ?? 11.8)], [0, Number(Q.get('ty') ?? 1.02), 0], 30);
  return { main, floor: fl, cam, bloom: 0 };
};

// 2 — CNH not required: one neutral ID-like dark glass card that fades out along its length;
//     a single thin precise line of light marks the fade front. No particles.
S[2] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 1.3, keyPos: [-4, 6, 6], rimA: 1.4, rimAPos: [6, 3, -5], rimB: 0.9, target: [0, 1.0, 0], envI: 1.0, fill: 0.35 });
  main.environment = makeStudioEnv();
  const cw = 2.5, ch = cw / 1.586, cd = 0.06;
  const xf = Number(Q.get('xf') ?? 0.5) * cw / 2; // fade front (card-local x)
  const x0 = xf - Number(Q.get('fw') ?? 1.1);     // fade starts here
  const uni = { uXf: { value: xf }, uX0: { value: x0 }, uLine: { value: new THREE.Color(0xbfeeff) } };
  const FADE_GLSL = /* glsl */`
    uniform float uXf; uniform float uX0; uniform vec3 uLine; varying vec3 vLoc;
    float cardFade(float x){ // 1 = solid card, 0 = gone
      float a = mix(1.0, 0.1, smoothstep(uX0, uXf, x));
      return a * (1.0 - smoothstep(uXf - 0.002, uXf + 0.002, x));
    }
    float ghost(float x){ return (1.0 - smoothstep(uXf, uXf + 0.85, x)) * step(uXf, x); }
    float cardLine(float x){ return exp(-pow((x - uXf) / 0.0075, 2.0)); }`;
  const patchStd = (mat, mode) => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = 'varying vec3 vLoc; varying vec3 vObjN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLoc = position; vObjN = normal;');
      sh.fragmentShader = 'varying vec3 vObjN;\n' + FADE_GLSL + THIN_FILM_GLSL + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
        ${mode === 'card' ? `
          // NormalBlending takes straight colour: build the premultiplied result, then divide back
          float ac = gl_FragColor.a * cardFade(vLoc.x);
          float ln = cardLine(vLoc.x);
          // as it fades the dark lacquer turns into pale blue glass (no grey mid-tones), then the line
          float fz = smoothstep(uX0, uXf, vLoc.x);
          vec3 col = mix(gl_FragColor.rgb, vec3(0.62, 0.80, 1.0), fz * 0.55);
          // one clean diagonal reflection band on the front face
          float s = vLoc.x * 0.3 + vLoc.y;
          col += vec3(0.85, 0.92, 1.0) * (exp(-pow((s - 0.3) / 0.22, 2.0)) * 0.06 + exp(-pow((s - 0.56) / 0.01, 2.0)) * 0.10) * step(0.0, vLoc.z);
          // thin iridescent crest along the front rounded edge
          vec3 on = normalize(vObjN);
          float crest = exp(-pow((on.z - 0.62) / 0.16, 2.0)) * step(0.0, vLoc.z);
          col += thinFilm(vLoc.x * 0.22 + vLoc.y * 0.35 + 0.05) * crest * 0.9;
          vec3 pre = col * ac + uLine * ln * 1.25;
          float ao = clamp(ac + ln * 0.95 * (1.0 - ac), 0.0, 1.0);
          gl_FragColor = vec4(pre / max(ao, 1e-4), ao);` : ''}
        ${mode === 'face' ? 'gl_FragColor.a *= cardFade(vLoc.x);' : ''}
        ${mode === 'mask' ? 'gl_FragColor = vec4(uLine * cardLine(vLoc.x) * 0.8, 1.0);' : ''}`);
    };
    mat.customProgramCacheKey = () => 'card-' + mode;
    return mat;
  };
  const card = new THREE.Group();
  const cgeo = new RoundedBoxGeometry(cw, ch, cd, 8, 0.028);
  const cardMat = patchStd(new THREE.MeshPhysicalMaterial({
    color: 0x11276a, metalness: 0, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5,
    iridescence: 0.6, iridescenceIOR: 1.42, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 760, transparent: true, opacity: 0.94,
  }), 'card');
  const cardMesh = new THREE.Mesh(cgeo, cardMat); cardMesh.renderOrder = 60;
  cardMesh.userData.mask = { color: 0, k: 0 };
  cardMesh.userData.maskMat = patchStd(new THREE.MeshBasicMaterial({ color: 0x000000 }), 'mask');
  // fresnel edge: solid where the card is, a fading ghost outline beyond the line
  const rimM = rimMaterial(PALETTE.sky, 2.4, 0.55);
  rimM.uniforms = { ...rimM.uniforms, ...uni };
  rimM.vertexShader = rimM.vertexShader.replace('varying vec3 vN;', 'varying vec3 vN; varying vec3 vLoc;').replace('vec4 mv =', 'vLoc = position; vec4 mv =');
  rimM.fragmentShader = FADE_GLSL + rimM.fragmentShader.replace('gl_FragColor = vec4(uColor * (f + uBase) * uInt, 1.0);', 'gl_FragColor = vec4(uColor * (f + uBase) * uInt * (cardFade(vLoc.x) + 1.1 * ghost(vLoc.x)), 1.0);');
  const cardRim = new THREE.Mesh(cgeo, rimM); cardRim.renderOrder = 62; cardRim.userData.maskHide = true;
  card.add(cardMesh, cardRim);
  // abstract placeholder graphics (no names, numbers, flags or seals): a blank photo square + three bars.
  // Each element is its own mesh (built directly in card-local coordinates so the fade lines up) = its own part.
  const zf = cd / 2 + 0.0015;
  const U = (u) => -cw / 2 + cw * u, Vv = (v) => ch / 2 - ch * v; // canvas-like (u, v) -> card-local
  const rrShape = (x0, y0, w, h, r) => { const sh = new THREE.Shape(); sh.moveTo(x0 + r, y0); sh.lineTo(x0 + w - r, y0); sh.absarc(x0 + w - r, y0 + r, r, -Math.PI / 2, 0); sh.lineTo(x0 + w, y0 + h - r); sh.absarc(x0 + w - r, y0 + h - r, r, 0, Math.PI / 2); sh.lineTo(x0 + r, y0 + h); sh.absarc(x0 + r, y0 + h - r, r, Math.PI / 2, Math.PI); sh.lineTo(x0, y0 + r); sh.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5); return sh; };
  const phW = ch * 0.42, phH = ch * 0.52, phX = U(0.075), phY = Vv(0.24) - phH;
  const photoTex = canvasTex([512, Math.round(512 * phH / phW)], (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, 'rgba(182,236,255,0.22)'); gr.addColorStop(1, 'rgba(143,199,255,0.07)');
    g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, w * 0.075); g.fillStyle = gr; g.fill();
    g.lineWidth = 3; g.strokeStyle = 'rgba(182,236,255,0.7)'; g.stroke();
  });
  const photoGeo = new THREE.PlaneGeometry(phW, phH); photoGeo.translate(phX + phW / 2, phY + phH / 2, zf);
  const photo = new THREE.Mesh(photoGeo, patchStd(new THREE.MeshBasicMaterial({ map: photoTex, transparent: true, depthWrite: false, toneMapped: false }), 'face'));
  photo.renderOrder = 70; photo.userData.maskHide = true;
  card.add(photo);
  const bars = [];
  const bx = phX + phW + cw * 0.06;
  [[0.30, 0.34, 0.034, 0xd6f1ff, 0.92], [0.42, 0.25, 0.024, 0xb6e2ff, 0.55], [0.51, 0.30, 0.024, 0xb6e2ff, 0.55]].forEach(([v, len, th, col, op]) => {
    const g = new THREE.ShapeGeometry(rrShape(bx, Vv(v) - th, cw * len, th, th / 2), 12); g.translate(0, 0, zf);
    const m = new THREE.Mesh(g, patchStd(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, toneMapped: false }), 'face'));
    m.renderOrder = 71; m.userData.maskHide = true;
    card.add(m); bars.push(m);
  });
  main.userData.parts = [['slab', [cardMesh, cardRim]], ['photo', photo], ['bar-1', bars[0]], ['bar-2', bars[1]], ['bar-3', bars[2]]];
  const rotY = Number(Q.get('ry') ?? 38) * DEG;
  card.position.set(Number(Q.get('px') ?? 0.15), 1.15, 0);
  card.rotation.order = 'YXZ';
  card.rotation.set(Number(Q.get('rx') ?? -12) * DEG, rotY, Number(Q.get('rz') ?? 0) * DEG);
  card.traverse((o) => { o.userData.noReflect = true; });
  main.add(card);
  softShadow(fl, card.position.x - 0.35, 0.1, rotY, cw * 0.75, 0.5, 0.75);
  return { main, floor: fl, cam: camera([Number(Q.get('cx') ?? 0.0), Number(Q.get('cy') ?? 2.0), Number(Q.get('cz') ?? 5.2)], [Number(Q.get('tx') ?? -0.05), 1.0, 0], Number(Q.get('fov') ?? 38)), bloom: 0.35 };
};

// 3 — system limit: a large, crisp glass display reading "20" / "km/h" floats over the JET's stem,
//     seen from the rider's side; the scooter is only partially framed (handlebar + stem).
S[3] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 2.0, keyPos: [3, 8, 4], rimA: 1.8, rimAPos: [-6, 3, -4], rimB: 1.2, rimBPos: [-5, 2.5, 5], target: [-0.3, 1.0, 0], envI: 1.0 });
  spot(main, [1.5, 4, 2], [-0.2, 1.2, 0], 0xffffff, 12, 0.5, 0.9);
  const jet = makeJet({ kick: 88, lean: 0, envI: 1.1 }); // riding position: stand folded
  main.add(jet);
  const camPos = V3(Number(Q.get('cx') ?? 0.65), Number(Q.get('cy') ?? 1.7), Number(Q.get('cz') ?? 0.35));
  const tgt = V3(Number(Q.get('tx') ?? -0.4), Number(Q.get('ty') ?? 1.18), Number(Q.get('tz') ?? 0.0));
  // display
  const holo = new THREE.Group();
  const pw = 0.6, ph = 0.38, pd = 0.016;
  const RR = 0.05, pb = 0.0035;
  const pshape = new THREE.Shape();
  { const x = -pw / 2, y = -ph / 2; pshape.moveTo(x + RR, y); pshape.lineTo(x + pw - RR, y); pshape.absarc(x + pw - RR, y + RR, RR, -Math.PI / 2, 0); pshape.lineTo(x + pw, y + ph - RR); pshape.absarc(x + pw - RR, y + ph - RR, RR, 0, Math.PI / 2); pshape.lineTo(x + RR, y + ph); pshape.absarc(x + RR, y + ph - RR, RR, Math.PI / 2, Math.PI); pshape.lineTo(x, y + RR); pshape.absarc(x + RR, y + RR, RR, Math.PI, Math.PI * 1.5); }
  const pgeo = new THREE.ExtrudeGeometry(pshape, { depth: pd - 2 * pb, bevelEnabled: true, bevelThickness: pb, bevelSize: pb, bevelSegments: 5, curveSegments: 32 });
  pgeo.translate(0, 0, -(pd - 2 * pb) / 2);
  toCreasedNormals(pgeo, 40 * DEG);
  // dark tinted glass body
  const glass = new THREE.Mesh(pgeo, new THREE.MeshPhysicalMaterial({
    color: 0x0b1a40, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.93, envMapIntensity: 0.4, envMap: makeStudioEnv(), envMapRotation: new THREE.Euler(0, Number(Q.get("er") ?? 70) * DEG, 0),
    clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.5, iridescenceIOR: 1.4, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 700,
  }));
  glass.renderOrder = 60;
  glass.material.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vLoc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLoc = position;');
    sh.fragmentShader = 'varying vec3 vLoc;\n' + THIN_FILM_GLSL + sh.fragmentShader.replace('void main() {', `
      float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        float dEdge = sdRR(vLoc.xy, vec2(${(pw / 2).toFixed(4)}, ${(ph / 2).toFixed(4)}), ${RR.toFixed(4)});`).replace('#include <dithering_fragment>', `#include <dithering_fragment>
        // inner vertical gradient + thin iridescent edge line
        float yy = vLoc.y / ${ph.toFixed(4)} + 0.5;
        gl_FragColor.rgb += vec3(0.10, 0.22, 0.45) * 0.10 * yy;
        float e = exp(-pow((dEdge + 0.0035) / 0.0016, 2.0));
        vec3 tf = thinFilm(vLoc.x * 1.1 + vLoc.y * 1.6 + 0.1);
        gl_FragColor.rgb += tf * e * 0.9;
        gl_FragColor.a = max(gl_FragColor.a, e * 0.9);
        // one soft diagonal reflection band
        float s = vLoc.x * 0.55 + vLoc.y;
        gl_FragColor.rgb += vec3(0.85, 0.92, 1.0) * exp(-pow((s - 0.12) / 0.05, 2.0)) * 0.07 * step(0.0, vLoc.z);`);
  };
  glass.material.customProgramCacheKey = () => 'speed-glass';
  glass.userData.mask = { color: 0, k: 0 };
  holo.add(glass);
  const txtMat = (hex) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), toneMapped: false });
  const n20 = new THREE.Mesh(textGeometry('20', 0.205), txtMat(0xf3fbff));
  n20.position.set(0, -0.062, pd / 2 + 0.0012); n20.userData.mask = { color: 0x4ca8ff, k: 0.38 };
  const unit = new THREE.Mesh(textGeometry('km/h', 0.042), txtMat(0x9cd8ff));
  unit.position.set(0, -0.14, pd / 2 + 0.0012); unit.userData.mask = { color: 0x4ca8ff, k: 0.2 };
  holo.add(n20, unit);
  holo.position.set(Number(Q.get('hx') ?? -0.3), Number(Q.get('hy') ?? 1.385), 0);
  holo.scale.setScalar(Number(Q.get('hs') ?? 0.82));
  holo.lookAt(camPos);
  holo.rotateX(Number(Q.get('hp') ?? -14) * DEG);
  holo.rotateY(Number(Q.get('hr') ?? 8) * DEG);
  holo.traverse((o) => { o.userData.noReflect = true; });
  main.add(holo);
  main.userData.parts = [['scooter', jet], ['panel', glass], ['20', n20], ['km/h', unit]];
  fl.add(makeFloor({ radius: 2.2, center: [-0.3, 0], stretch: [1.25, 1.0], reflK: 0.0 }));
  jetShadows(fl, 0, 0, 0, 1);
  return { main, floor: fl, cam: camera(camPos.toArray(), tgt.toArray(), Number(Q.get('fov') ?? 40)), bloom: 0.45, vignette: { bottom: 0.3 } };
};

// 4 — one person per scooter: a sculpted faceless display mannequin (mannequin.py: SDF + marching cubes) standing
//     beside one JET (kickstand down), left hand resting on the near grip. Same lacquer as the hero bust.
S[4] = async () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 1.8, keyPos: [-3, 7, 6], rimA: 2.0, rimAPos: [5, 3.5, -5], rimB: 1.3, rimBPos: [-6, 3, -4], target: [0, 0.8, 0] });
  spot(main, [0.5, 6, 3], [0, 0.6, 0], 0xffffff, 22, 0.42, 0.8);
  const yaw = Number(Q.get('yaw') ?? 60) * DEG;
  const jet = makeJet({ kick: 0, lean: 'auto', envI: 1.1 });
  jet.rotation.order = 'YXZ'; jet.rotation.y = yaw;
  main.add(jet);
  const [glb, place_] = await Promise.all([
    new GLTFLoader().loadAsync('./mannequin.glb'),
    fetch('./mannequin.json').then((r) => r.json()),
  ]);
  const env = makeStudioEnv({ keyK: 4.2, rimK: 3.4, violetK: 2.0, fillK: 0.7 });
  const man = new THREE.Group();
  glb.scene.traverse((o) => {
    if (!o.isMesh) return;
    const body = new THREE.Mesh(o.geometry, lacquer({ color: 0x0e1f4e, rough: 0.2, ccRough: 0.07, irid: 0.75, envI: 1.2, iridRange: [300, 760] }));
    body.material.envMap = env;
    const rim = new THREE.Mesh(o.geometry, rimMaterial(PALETTE.glow, 3.4, 0.22)); rim.userData.maskHide = true; rim.renderOrder = 5;
    man.add(body, rim);
  });
  man.position.fromArray(place_.root); man.rotation.y = place_.yaw_deg * DEG;
  jet.add(man); // JET root frame (yaw only); the lean is already folded into the grip position
  jet.updateMatrixWorld(true);
  const feet = place_.feet_jet.map((f) => jet.localToWorld(V3(...f)));
  fl.add(makeFloor({ radius: 2.4, center: [0, -0.25], stretch: [1.35, 0.85], reflK: Number(Q.get('refl') ?? 0.08) }));
  jetShadows(fl, 0, 0, yaw, 1);
  for (const f of feet) fl.add(SH(0.34, 0.2, 0.55, f.x, f.z, -yaw), SH(0.2, 0.12, 0.7, f.x, f.z, -yaw));
  const mc = feet[0].clone().add(feet[1]).multiplyScalar(0.5);
  fl.add(SH(0.75, 0.5, 0.35, mc.x, mc.z));
  main.userData.parts = [['scooter', jet], ['mannequin', man]];
  return { main, floor: fl, cam: camera([Number(Q.get('cx') ?? -0.25), Number(Q.get('cy') ?? 1.5), Number(Q.get('cz') ?? 4.6)], [Number(Q.get('tx') ?? -0.25), Number(Q.get('ty') ?? 0.86), Number(Q.get('tz') ?? -0.2)], Number(Q.get('fov') ?? 30)), bloom: 0.0 };
};

// 5 — neutral glass (dim, cool, left) | line of light | JET (hero, right)
S[5] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 1.9, keyPos: [3, 7, 6], rimA: 2.8, rimAPos: [5, 3.5, -5], rimB: 1.0, rimBPos: [-6, 3, -4], target: [0.7, 0.7, 0] });
  spot(main, [1.2, 6, 3.5], [0.55, 0.5, 0], 0xffffff, 55, 0.3, 0.8);
  const yaw = -152 * DEG;
  const jet = makeJet({ kick: 0, lean: 'auto', envI: 1.2 });
  jet.rotation.order = 'YXZ'; jet.position.set(0.55, 0, 0); jet.rotation.y = yaw;
  main.add(jet);
  // plinth + tumbler (left, cooler / lower contrast)
  const px = -1.3, pz = 0.15;
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 96), lacquer({ color: 0x5d6782, rough: 0.38, irid: 0.1, envI: 0.6 }));
  plinth.position.set(px, 0.21, pz); main.add(plinth);
  const prof = [[0.0, 0.0], [0.105, 0.0], [0.112, 0.006], [0.122, 0.26], [0.124, 0.272], [0.119, 0.274], [0.113, 0.266], [0.104, 0.034], [0.0, 0.032]];
  const lathe = new THREE.LatheGeometry(prof.map(([r, y]) => V2(r, y)), 128);
  const tumbler = new THREE.Group();
  const tBody = new THREE.Mesh(lathe, new THREE.MeshPhysicalMaterial({ color: 0xdde6f2, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.0, side: THREE.DoubleSide }));
  const tEdge = new THREE.Mesh(lathe, darkRimMaterial(0x34476a, 1.7, 0.75)); tEdge.renderOrder = 3;
  const tSpec = new THREE.Mesh(lathe, new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.03, envMapIntensity: 2.2, ...LIGHT_BLEND, side: THREE.DoubleSide })); tSpec.renderOrder = 4;
  tEdge.userData.maskHide = tSpec.userData.maskHide = tBody.userData.maskHide = true;
  tumbler.add(tBody, tEdge, tSpec);
  tumbler.position.set(px, 0.42, pz); tumbler.scale.setScalar(1.25);
  main.add(tumbler);
  // a little clear water (neutral, colourless)
  const wgeo = new THREE.CylinderGeometry(0.1035, 0.1015, 0.05, 96);
  const water = new THREE.Group();
  const wEdge = new THREE.Mesh(wgeo, darkRimMaterial(0x34476a, 2.2, 0.35)); const wTop = new THREE.Mesh(new THREE.CircleGeometry(0.1035, 96), new THREE.MeshPhysicalMaterial({ color: 0xc9d6e8, roughness: 0.02, transparent: true, opacity: 0.25, depthWrite: false, envMapIntensity: 1.5 }));
  wTop.rotation.x = -Math.PI / 2; wTop.position.y = 0.025;
  wEdge.userData.maskHide = wTop.userData.maskHide = true;
  water.add(wEdge, wTop); water.position.set(px, 0.42 + (0.034 + 0.025) * 1.25, pz); water.scale.setScalar(1.25); main.add(water);
  // separation: a thin vertical line of light
  const lineM = new THREE.ShaderMaterial({
    uniforms: { uC: { value: raw(0x4ca8ff) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uC; varying vec2 vUv;
      void main(){ float x = abs(vUv.x - 0.5) * 2.0; float core = exp(-x*x*1400.0); float halo = exp(-x*x*45.0) * 0.16;
        float v = smoothstep(0.0, 0.04, vUv.y) * (1.0 - smoothstep(0.5, 1.0, vUv.y));
        float a = clamp((core + halo) * v, 0.0, 1.0);
        vec3 c = mix(uC, vec3(0.92, 0.98, 1.0), core * 0.6);
        gl_FragColor = vec4(c * a, a); }`,
    ...PREMUL_BLEND, side: THREE.DoubleSide,
  });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 2.0), lineM);
  line.position.set(-0.62, 1.0, 0.05); line.userData.maskHide = true; line.userData.partSoft = true; // wide halo quad: owns only pixels nothing else claims
  main.add(line);
  const lineCore = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 1.5), new THREE.MeshBasicMaterial({ visible: true, transparent: true, opacity: 0, depthWrite: false }));
  lineCore.position.set(-0.62, 0.8, 0.05); lineCore.userData.mask = { color: 0x4ca8ff, k: 0.9 }; main.add(lineCore);
  main.userData.parts = [['plinth', plinth], ['tumbler', [tumbler, water]], ['light-line', [line, lineCore]], ['scooter', jet]];
  fl.add(place(floorGlow(0x4ca8ff, 0.4, 1.8, 0.55), -0.62, 0.002, 0.05));
  fl.add(makeFloor({ radius: 2.4, center: [-0.3, 0], stretch: [1.4, 0.7], reflK: 0.3 }));
  jetShadows(fl, 0.55, 0, yaw, 1);
  fl.add(SH(0.7, 0.66, 0.5, px, pz), SH(0.5, 0.48, 0.6, px, pz));
  return { main, floor: fl, cam: camera([-0.15, 1.45, 5.0], [-0.3, 0.6, 0], 30), bloom: 0.8 };
};

// 6 — parking: glowing zone + floor "E", kickstand down, phone viewfinder in the foreground
S[6] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 2.1, keyPos: [-3, 8, 5], rimA: 2.4, rimAPos: [5, 4, -5], rimB: 1.5, rimBPos: [-6, 3, -4], target: [0, 0.4, 0] });
  spot(main, [0.5, 6, 2], [0, 0.3, 0], 0xffffff, 25, 0.5, 0.8);
  const yaw = 180 * DEG;
  const jet = makeJet({ kick: Number(Q.get('kick') ?? 0), lean: 'auto', envI: 1.1 });
  jet.rotation.order = 'YXZ';
  jet.position.set(0.42, 0, -0.08); jet.rotation.y = yaw; // front to +X (camera-right), kickstand towards camera
  main.add(jet);
  console.log('lean', jet.userData.leanDeg.toFixed(2), JSON.stringify(jet.userData.low));
  const zw = 3.5, zd = 1.75, th = 0.026;
  const zone = new THREE.Group();
  const zmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3497ff), toneMapped: false });
  for (const [w, d, x, z] of [[zw + th, th, 0, -zd / 2], [zw + th, th, 0, zd / 2], [th, zd, -zw / 2, 0], [th, zd, zw / 2, 0]]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, d), zmat); b.rotation.x = -Math.PI / 2; b.position.set(x, 0.004, z); b.userData.mask = { color: 0x2f86ff, k: 0.4 }; zone.add(b);
  }
  const zf = new THREE.Mesh(new THREE.PlaneGeometry(zw, zd), new THREE.MeshBasicMaterial({ color: 0x4ca8ff, transparent: true, opacity: 0.07, depthWrite: false, toneMapped: false }));
  zf.rotation.x = -Math.PI / 2; zf.position.y = 0.003; zf.userData.maskHide = true; zf.userData.partSkip = true; zone.add(zf); // faint floor tint: stays in the ground layer
  const E = new THREE.Mesh(textGeometry('E', 0.72), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3f9fff), toneMapped: false }));
  E.rotation.x = -Math.PI / 2; E.position.set(-0.82, 0.005, 0.27); E.userData.mask = { color: 0x2f86ff, k: 0.16 };
  zone.add(E);
  fl.add(zone);
  // top-down view: no floor reflection (it reads as a ghost), shadows only
  jetShadows(fl, 0.42, -0.08, yaw, 1);
  const cam = camera([0.0, 5.5, 5.75], [-0.05, 0.12, Number(Q.get('tz') ?? -0.4)], 30);
  main.add(cam);
  // generic phone (no brand), landscape, in camera space — auto-framed on the scooter's projected bounds
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); jet.updateMatrixWorld(true); E.updateMatrixWorld(true);
  const D = 2.2, hh = D * Math.tan(15 * DEG), hw = hh * W / H;
  const projBox = (box) => {
    const nb = new THREE.Box2(V2(1e9, 1e9), V2(-1e9, -1e9));
    for (let i = 0; i < 8; i++) {
      const c = V3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam);
      nb.expandByPoint(V2(c.x * hw, c.y * hh));
    }
    return { c: nb.getCenter(V2()), s: nb.getSize(V2()) };
  };
  const jb = projBox(new THREE.Box3().setFromObject(jet)); // brackets frame the scooter
  const ub = projBox(new THREE.Box3().setFromObject(jet).union(new THREE.Box3().setFromObject(E))); // screen shows scooter + E
  const fc = ub.c, fs = ub.s;
  console.log('frame', fc.toArray(), fs.toArray(), jb.c.toArray(), jb.s.toArray());
  const phone = new THREE.Group();
  const bez = 0.02;
  const sh_ = Math.max(fs.y * 1.3, fs.x * 1.16 / 2.05) + bez * 2; // screen height incl. bezel
  const ph = sh_, pw = ph * 2.08, pr = ph * 0.14;
  const rrShape = (w, h, r) => { const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
  const outer = rrShape(pw, ph, pr); outer.holes.push(rrShape(pw - bez * 2, ph - bez * 2, pr - bez * 0.8));
  const frameGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.006, bevelSegments: 5, curveSegments: 28 });
  frameGeo.translate(0, 0, -0.007);
  const frame = new THREE.Mesh(frameGeo, lacquer({ color: 0x0e1a38, rough: 0.1, irid: 0.75, envI: 1.7, metal: 0.3 }));
  const frameRim = new THREE.Mesh(frameGeo, rimMaterial(PALETTE.glow, 2.4, 0.55)); frameRim.userData.maskHide = true;
  phone.add(frame, frameRim);
  const scr = new THREE.Mesh(new THREE.ShapeGeometry(rrShape(pw - bez * 2, ph - bez * 2, pr - bez * 0.8), 24), new THREE.ShaderMaterial({
    uniforms: { uD: { value: raw(0x0b1630) }, uS: { value: V2(pw, ph) } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uD; uniform vec2 uS; varying vec2 vP;
      void main(){ vec2 q = vP / uS; float s = q.x * 0.55 + q.y;
        float sheen = exp(-pow((s - 0.18) / 0.06, 2.0)) * 0.05 + exp(-pow((s - 0.3) / 0.016, 2.0)) * 0.05;
        float a = 0.07; gl_FragColor = vec4(uD * a + vec3(sheen), a + sheen * 0.4); }`,
    ...PREMUL_BLEND,
  }));
  scr.userData.maskHide = true; scr.userData.partSoft = true; phone.add(scr); // see-through: owns only pixels no other part claims
  const hole = new THREE.Mesh(new THREE.CircleGeometry(ph * 0.022, 24), new THREE.MeshBasicMaterial({ color: 0x0b1630 }));
  hole.position.set(-pw / 2 + bez + ph * 0.06, 0, 0.001); phone.add(hole);
  // viewfinder corner brackets around the scooter
  const brM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2f8fff), toneMapped: false });
  const bw = jb.s.x * 1.12, bh = jb.s.y * 1.12, bl = Math.min(bw, bh) * 0.2, bt = ph * 0.012;
  const bOff = V2(jb.c.x - fc.x, jb.c.y - fc.y);
  const brackets = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(bl, bt), brM); a.position.set(bOff.x + sx * (bw / 2 - bl / 2 + bt / 2), bOff.y + sy * bh / 2, 0.002);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(bt, bl), brM); b.position.set(bOff.x + sx * bw / 2, bOff.y + sy * (bh / 2 - bl / 2 + bt / 2), 0.002);
    a.userData.mask = b.userData.mask = { color: 0x4ca8ff, k: 0.6 };
    phone.add(a, b); brackets.push(a, b);
  }
  phone.position.set(fc.x, fc.y, -D);
  phone.rotation.set(0, 0, Number(Q.get('ptilt') ?? 0) * DEG);
  phone.traverse((o) => { o.userData.noReflect = true; });
  cam.add(phone);
  main.userData.parts = [['zone', zone], ['E', E], ['scooter', jet], ['phone', phone], ['brackets', brackets]];
  return { main, floor: fl, cam, bloom: 0.8 };
};


// ---------------------------------------------------------------- utilities

function forEachRenderable(scene, fn) { scene.traverse((o) => { if (o.isMesh || o.isSprite || o.isLine || o.isPoints) fn(o); }); }

const blackMats = new Map();
function blackFor(o) {
  const side = Array.isArray(o.material) ? THREE.FrontSide : o.material.side;
  const key = side;
  if (!blackMats.has(key)) blackMats.set(key, new THREE.MeshBasicMaterial({ color: 0x000000, side }));
  return blackMats.get(key);
}

function readCanvas() {
  const gl = renderer.getContext();
  const buf = new Uint8Array(RW * RH * 4);
  gl.readPixels(0, 0, RW, RH, gl.RGBA, gl.UNSIGNED_BYTE, buf);
  return buf;
}

async function renderFrame(def) {
  const { main, floor, cam } = def;
  // ---- 1. reflection
  const floorMesh = []; floor.traverse((o) => { if (o.userData.isFloor) floorMesh.push(o); });
  const rt = new THREE.WebGLRenderTarget(RW / 2, RH / 2, { type: THREE.HalfFloatType, samples: 4 });
  const hidden = [];
  forEachRenderable(main, (o) => { if (o.userData.noReflect && o.visible) { o.visible = false; hidden.push(o); } });
  const camParent = cam.parent; if (camParent) { camParent.remove(cam); cam.updateMatrixWorld(true); }
  main.scale.y = -1; main.updateMatrixWorld(true);
  renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear();
  renderer.render(main, cam);
  renderer.setRenderTarget(null);
  main.scale.y = 1; main.updateMatrixWorld(true);
  if (camParent) { camParent.add(cam); cam.updateMatrixWorld(true); }
  hidden.forEach((o) => { o.visible = true; });
  for (const f of floorMesh) { f.material.uniforms.uRefl.value = rt.texture; f.material.uniforms.uHasRefl.value = 1; }

  // ---- 2. beauty
  renderer.setClearColor(0, 0); renderer.clear();
  renderer.render(floor, cam);
  renderer.render(main, cam);
  const beauty = readCanvas();

  // ---- 3. glow mask
  const saved = [];
  for (const sc of [floor, main]) {
    forEachRenderable(sc, (o) => {
      saved.push([o, o.material, o.visible]);
      const ud = o.userData;
      if (ud.mask) {
        const c = new THREE.Color(ud.mask.color).multiplyScalar(ud.mask.k ?? 1);
        o.material = new THREE.MeshBasicMaterial({ color: c, toneMapped: false, side: THREE.DoubleSide, transparent: false });
        if (ud.maskMat) o.material = ud.maskMat;
      } else if (ud.maskHide || o.isSprite) {
        o.visible = false;
      } else if (ud.keepInMask) {
        // depth-only prepass stays
      } else {
        o.material = blackFor(o);
      }
    });
  }
  renderer.setClearColor(0, 0); renderer.clear();
  renderer.render(floor, cam);
  renderer.render(main, cam);
  const mask = readCanvas();
  for (const [o, m, v] of saved) { o.material = m; o.visible = v; }

  // ---- 4. part-ID pass (layered export): every tagged part flat in its own id, depth-tested, no MSAA;
  //         untagged objects (floor reflection, shadows, glows) are left out and end up in the "ground" layer
  const ids = assignParts(def);
  let idbuf = null, idbuf2 = null;
  if (ids.length) {
    const rtId = new THREE.WebGLRenderTarget(RW, RH, { samples: 0, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const idMats = new Map();
    const idMat = (i, side) => {
      const key = i + ':' + side;
      if (!idMats.has(key)) idMats.set(key, new THREE.ShaderMaterial({
        vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `void main(){ gl_FragColor = vec4(${(i / 16).toFixed(6)}, 0.0, 0.0, 1.0); }`,
        side, blending: THREE.NoBlending, transparent: false, depthTest: true, depthWrite: true,
      }));
      return idMats.get(key);
    };
    // soft = see-through surfaces (phone screen, zone tint): they only own pixels no solid part claims (2nd pass)
    const idPass = (soft) => {
      const saved2 = [];
      let any = false;
      for (const sc of [floor, main]) {
        forEachRenderable(sc, (o) => {
          saved2.push([o, o.material, o.visible]);
          const i = o.userData.partIdx;
          if (!i || o.isSprite || !!o.userData.partSoft !== soft) { o.visible = false; return; }
          any = true;
          const side = Array.isArray(o.material) ? THREE.FrontSide : o.material.side;
          o.material = idMat(i, side);
        });
      }
      let buf = null;
      if (any) {
        renderer.setRenderTarget(rtId); renderer.setClearColor(0, 0); renderer.clear();
        renderer.render(floor, cam);
        renderer.render(main, cam);
        buf = new Uint8Array(RW * RH * 4);
        renderer.readRenderTargetPixels(rtId, 0, 0, RW, RH, buf);
        renderer.setRenderTarget(null);
      }
      for (const [o, m, v] of saved2) { o.material = m; o.visible = v; }
      return buf;
    };
    idbuf = idPass(false);
    if (Q.get('iddebug')) { const h = new Array(17).fill(0); for (let i = 0; i < idbuf.length; i += 4) h[Math.round(idbuf[i] * 16 / 255)]++; console.log('id histogram', JSON.stringify(h)); }
    idbuf2 = idPass(true);
  }
  return { beauty, mask, idbuf, idbuf2, ids };
}

/** def.main.userData.parts = [[id, Object3D | Object3D[]], ...] in assembly order; later entries win for shared descendants. */
function assignParts(def) {
  const list = def.main.userData.parts || [];
  list.forEach(([, roots], k) => {
    [].concat(roots).forEach((r) => r.traverse((o) => { if (!o.userData.partSkip) o.userData.partIdx = k + 1; }));
  });
  return list.map(([id]) => id);
}

/** normalised camera distance of each part's world-space bounds centre (0 = nearest) */
function partDepths(def, n) {
  const boxes = Array.from({ length: n }, () => new THREE.Box3());
  const b = new THREE.Box3();
  for (const sc of [def.floor, def.main]) {
    sc.updateMatrixWorld(true);
    forEachRenderable(sc, (o) => {
      const i = o.userData.partIdx;
      if (!i || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      boxes[i - 1].union(b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
  }
  const cp = new THREE.Vector3(); def.cam.getWorldPosition(cp);
  const d = boxes.map((bx) => bx.getCenter(new THREE.Vector3()).distanceTo(cp));
  const lo = Math.min(...d), hi = Math.max(...d);
  return d.map((v) => (hi > lo ? (v - lo) / (hi - lo) : 0));
}

/**
 * Split the final straight-alpha image into part layers + a ground layer.
 * Coverage: per output pixel, the SSxSS (or 2SSx2SS) id samples are counted per part; where any part is present
 * the pixel's alpha is shared among the parts in proportion to their counts (ground gets 0 there, so a part never
 * leaves a fringe of itself behind in the ground layer); elsewhere everything goes to ground.
 * Alpha is split with cumulative rounding so the integer layer alphas sum exactly to the final alpha and every
 * layer keeps the final straight RGB: additive (premultiplied) stacking reproduces the final image exactly.
 */
function splitLayers(img, w, h, idbuf, idbuf2, f, n) {
  // every layer carries the final RGB everywhere (alpha 0 where it owns nothing): the lossy encoder then sees the
  // same colour planes in all layers, so chroma subsampling at a part's edge does not bleed black into it
  const rgb = new Uint8ClampedArray(img); for (let i = 3; i < rgb.length; i += 4) rgb[i] = 0;
  const layers = Array.from({ length: n + 1 }, () => new Uint8ClampedArray(rgb));
  const cnt = new Uint16Array(n + 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, o = p * 4;
    const A = img[o + 3];
    if (!A) continue;
    cnt.fill(0);
    for (let j = 0; j < f; j++) {
      const sy = RH - 1 - (y * f + j);
      let i = (sy * RW + x * f) * 4;
      for (let k = 0; k < f; k++, i += 4) { const id = Math.round(idbuf[i] * 16 / 255); if (id >= 1 && id <= n) cnt[id]++; }
    }
    let tot = 0; for (let k = 1; k <= n; k++) tot += cnt[k];
    if (!tot) {
      // anti-aliased (MSAA) silhouette fringe: the beauty pass covers a little more than the centre-sampled id
      // pass; look one id sample further on every side so a part's own edge never stays behind in "ground"
      for (const buf of [idbuf, idbuf2]) {
        if (!buf || tot) continue; // the soft (see-through) id pass only fills what the solid one left empty
        for (let j = -1; j <= f; j++) {
          const sy = RH - 1 - Math.min(RH - 1, Math.max(0, y * f + j));
          for (let k = -1; k <= f; k++) {
            const sx = Math.min(RW - 1, Math.max(0, x * f + k));
            const id = Math.round(buf[(sy * RW + sx) * 4] * 16 / 255); if (id >= 1 && id <= n) cnt[id]++;
          }
        }
        for (let k = 1; k <= n; k++) tot += cnt[k];
      }
    }
    if (!tot) { const L = layers[n]; L[o] = img[o]; L[o + 1] = img[o + 1]; L[o + 2] = img[o + 2]; L[o + 3] = A; continue; }
    let cum = 0, prev = 0;
    for (let k = 1; k <= n; k++) {
      if (!cnt[k]) continue;
      cum += cnt[k];
      const c = Math.round(A * cum / tot), a = c - prev; prev = c;
      if (!a) continue;
      const L = layers[k - 1]; L[o] = img[o]; L[o + 1] = img[o + 1]; L[o + 2] = img[o + 2]; L[o + 3] = a;
    }
  }
  return layers;
}
function alphaBox(L, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (L[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
}
function crop(L, w, x, y, cw, ch) {
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let j = 0; j < ch; j++) out.set(L.subarray(((y + j) * w + x) * 4, ((y + j) * w + x + cw) * 4), j * cw * 4);
  return out;
}

// ---------------------------------------------------------------- post (JS)
function boxBlur(src, w, h, r, ch = 3) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) { // horizontal
    for (let c = 0; c < ch; c++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[(y * w + Math.min(w - 1, Math.max(0, x))) * ch + c];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * ch + c] = acc * k;
        const xa = Math.min(w - 1, x + r + 1), xs = Math.max(0, x - r);
        acc += src[(y * w + xa) * ch + c] - src[(y * w + xs) * ch + c];
      }
    }
  }
  for (let x = 0; x < w; x++) { // vertical
    for (let c = 0; c < ch; c++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * ch + c];
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * ch + c] = acc * k;
        const ya = Math.min(h - 1, y + r + 1), ys = Math.max(0, y - r);
        acc += tmp[(ya * w + x) * ch + c] - tmp[(ys * w + x) * ch + c];
      }
    }
  }
  return out;
}
function gauss(src, w, h, r) { let a = boxBlur(src, w, h, r); a = boxBlur(a, w, h, r); return boxBlur(a, w, h, r); }

function post(beauty, mask, bloomK, vig = {}) {
  // supersample beauty -> W x H premultiplied float (top-down)
  const P = new Float32Array(W * H * 4);
  const inv = 1 / (SS * SS * 255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < SS; j++) {
      const sy = RH - 1 - (y * SS + j);
      let i = (sy * RW + x * SS) * 4;
      for (let k = 0; k < SS; k++, i += 4) { r += beauty[i]; g += beauty[i + 1]; b += beauty[i + 2]; a += beauty[i + 3]; }
    }
    const o = (y * W + x) * 4;
    P[o] = r * inv; P[o + 1] = g * inv; P[o + 2] = b * inv; P[o + 3] = a * inv;
  }
  // bloom from mask at W/2 x H/2
  if (bloomK > 0) {
    const bw = W / 2, bh = H / 2, f = SS * 2;
    const M = new Float32Array(bw * bh * 3);
    const inv2 = 1 / (f * f * 255);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < f; j++) {
        const sy = RH - 1 - (y * f + j);
        let i = (sy * RW + x * f) * 4;
        for (let k = 0; k < f; k++, i += 4) { r += mask[i]; g += mask[i + 1]; b += mask[i + 2]; }
      }
      const o = (y * bw + x) * 3; M[o] = r * inv2; M[o + 1] = g * inv2; M[o + 2] = b * inv2;
    }
    const s = W / 1600;
    const b1 = gauss(M, bw, bh, Math.max(1, Math.round(2 * s)));
    const b2 = gauss(M, bw, bh, Math.max(1, Math.round(7 * s)));
    const b3 = gauss(M, bw, bh, Math.max(1, Math.round(20 * s)));
    const B = new Float32Array(bw * bh * 3);
    for (let i = 0; i < B.length; i++) B[i] = (b1[i] * 0.55 + b2[i] * 0.55 + b3[i] * 0.6) * bloomK;
    for (let y = 0; y < H; y++) {
      const fy = Math.min(bh - 1.001, Math.max(0, (y + 0.5) / 2 - 0.5)); const y0 = Math.floor(fy), ty = fy - y0;
      for (let x = 0; x < W; x++) {
        const fx = Math.min(bw - 1.001, Math.max(0, (x + 0.5) / 2 - 0.5)); const x0 = Math.floor(fx), tx = fx - x0;
        const i00 = (y0 * bw + x0) * 3, i10 = i00 + 3, i01 = i00 + bw * 3, i11 = i01 + 3;
        const o = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) {
          const v = (B[i00 + c] * (1 - tx) + B[i10 + c] * tx) * (1 - ty) + (B[i01 + c] * (1 - tx) + B[i11 + c] * tx) * ty;
          P[o + c] += v;
        }
      }
    }
  }
  // edge vignette: guarantees nothing touches the frame (vig.bottom: longer fade at the bottom for cropped subjects)
  const mx = 0.05 * W, my = 0.05 * H, myB = (vig.bottom ?? 0.05) * H;
  const sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  for (let y = 0; y < H; y++) {
    const vy = sm(y / my) * sm((H - 1 - y) / myB);
    for (let x = 0; x < W; x++) {
      const v = vy * sm(x / mx) * sm((W - 1 - x) / mx);
      if (v < 1) { const o = (y * W + x) * 4; P[o] *= v; P[o + 1] *= v; P[o + 2] *= v; P[o + 3] *= v; }
    }
  }
  const toStraight = (src, w, h) => {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      let r = src[o], g = src[o + 1], b = src[o + 2], a = src[o + 3];
      const m = Math.max(r, g, b);
      const a2 = Math.min(1, Math.max(a, m));
      if (a2 < 0.5 / 255) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0; continue; }
      out[o] = Math.round(Math.min(1, r / a2) * 255);
      out[o + 1] = Math.round(Math.min(1, g / a2) * 255);
      out[o + 2] = Math.round(Math.min(1, b / a2) * 255);
      out[o + 3] = Math.round(a2 * 255);
    }
    return out;
  };
  const full = toStraight(P, W, H);
  const w2 = W / 2, h2 = H / 2; const P2 = new Float32Array(w2 * h2 * 4);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) for (let c = 0; c < 4; c++) {
    const i = ((y * 2) * W + x * 2) * 4 + c;
    P2[(y * w2 + x) * 4 + c] = (P[i] + P[i + 4] + P[i + W * 4] + P[i + W * 4 + 4]) / 4;
  }
  const half = toStraight(P2, w2, h2);
  return { full, half, w2, h2 };
}

function b64(u8) {
  let s = ''; const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}

// ---------------------------------------------------------------- main
(async () => {
  try {
    const t0 = performance.now();
    GLYPHS = await (await fetch('./glyphs.json')).json();
    await loadJet();
    const def = await S[SCENE]();
    const { beauty, mask, idbuf, idbuf2, ids } = await renderFrame(def);
    const t1 = performance.now();
    const { full, half, w2, h2 } = post(beauty, mask, def.bloom ?? 1, def.vignette ?? {});
    // layered parts (1600 space boxes; the 800 crop is exactly the box / 2)
    let parts = null;
    if (ids.length && Q.get('parts') !== '0') {
      const n = ids.length, PAD = 8;
      const Lf = splitLayers(full, W, H, idbuf, idbuf2, SS, n), Lh = splitLayers(half, w2, h2, idbuf, idbuf2, SS * 2, n);
      const depth = partDepths(def, n);
      parts = Lf.map((L, k) => {
        const bf = alphaBox(L, W, H), bh = alphaBox(Lh[k], w2, h2);
        if (!bf && !bh) return { id: k < n ? ids[k] : 'ground', empty: true };
        let x0 = W, y0 = H, x1 = 0, y1 = 0;
        for (const b of [bf, bh && bh.map((v) => v * 2)]) if (b) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
        x0 = Math.max(0, (x0 - PAD) & ~1); y0 = Math.max(0, (y0 - PAD) & ~1);
        x1 = Math.min(W, (x1 + PAD + 1) & ~1); y1 = Math.min(H, (y1 + PAD + 1) & ~1);
        const cw = x1 - x0, chh = y1 - y0;
        return {
          id: k < n ? ids[k] : 'ground', order: k < n ? k + 1 : 0, depth: k < n ? +depth[k].toFixed(4) : 1,
          x: x0, y: y0, w: cw, h: chh,
          rgba: b64(crop(L, W, x0, y0, cw, chh)), rgba2: b64(crop(Lh[k], w2, x0 / 2, y0 / 2, cw / 2, chh / 2)),
        };
      });
    }
    // show the result on a 2D canvas as well (visual debugging in a real browser)
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; c2.id = 'out';
    c2.getContext('2d').putImageData(new ImageData(full, W, H), 0, 0);
    document.body.appendChild(c2);
    window.__result = { w: W, h: H, rgba: b64(full), w2, h2, rgba2: b64(half), parts, ms: [Math.round(t1 - t0), Math.round(performance.now() - t1)] };
  } catch (e) {
    console.error('render failed', e?.stack || e);
    window.__error = String(e?.stack || e);
  }
  window.__done = true;
})();
