// GOJET — "Primeira corrida" safety-rule artworks (procedural three.js renders).
// Loaded by render.html?scene=N (N = 1..6, 0 = kickstand debug). Driven by render.mjs.
//
// Pipeline per frame (all in this page, single WebGL context, SwiftShader friendly):
//   1. reflection pass: main scene mirrored about y=0 into a half-res HDR target
//   2. beauty pass: floor (samples the reflection) + main scene -> canvas (premultiplied)
//   3. glow-mask pass: only objects flagged as light sources, everything else black
//   4. JS post: supersample down, gaussian bloom from mask (added as light, no alpha),
//      edge vignette (no hard borders), premultiplied -> straight alpha conversion.
// Result: window.__result = { w, h, rgba (base64), w2, h2, rgba2 } straight-alpha RGBA8.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

/** additive light sprite (adds colour, never alpha) */
function glowSprite(color, size, intensity = 1, opts = {}) {
  const m = new THREE.SpriteMaterial({ map: radialTex, color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false, ...LIGHT_BLEND, depthTest: opts.depthTest ?? true });
  const s = new THREE.Sprite(m);
  s.scale.set(size * (opts.sx ?? 1), size * (opts.sy ?? 1), 1);
  s.userData.maskHide = true;
  if (opts.noReflect) s.userData.noReflect = true;
  return s;
}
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
  }`;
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

/**
 * Glass object = (optional depth prepass) + tinted translucent body + specular/env coat (additive) + fresnel rim (additive).
 * Returns a Group.
 */
function glassMesh(geo, o = {}) {
  const g = new THREE.Group();
  const order = o.order ?? 0;
  if (o.prepass) {
    const pre = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false }));
    pre.renderOrder = 50 + order; pre.userData.keepInMask = true;
    g.add(pre);
  }
  const body = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({
    color: o.color ?? 0x8fc7ff, metalness: 0, roughness: o.rough ?? 0.25, transparent: true, opacity: o.opacity ?? 0.5,
    depthWrite: false, envMapIntensity: o.envI ?? 1.2, emissive: new THREE.Color(o.emissive ?? 0x000000), emissiveIntensity: o.emissiveI ?? 1,
    side: o.side ?? THREE.FrontSide,
  }));
  body.renderOrder = 60 + order;
  g.add(body);
  const coat = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({
    color: 0x000000, metalness: 0, roughness: o.coatRough ?? 0.05, envMapIntensity: o.coatEnv ?? 2.4, clearcoat: 0, ...LIGHT_BLEND,
    specularIntensity: 1, ior: 1.5,
  }));
  coat.renderOrder = 61 + order; coat.userData.maskHide = true;
  g.add(coat);
  if (o.rim !== false) {
    const rim = new THREE.Mesh(geo, rimMaterial(o.rimColor ?? PALETTE.ice, o.rimPow ?? 2.6, o.rimI ?? 0.9, { base: o.rimBase ?? 0 }));
    rim.renderOrder = 62 + order; rim.userData.maskHide = true;
    g.add(rim);
  }
  g.userData.body = body;
  return g;
}

// ---------------------------------------------------------------- mannequin
function limbGeo(a, b, r1, r2, seg = 28) {
  const d = new THREE.Vector3().subVectors(b, a); const L = d.length();
  const pts = []; const n = 8;
  for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + (i / n) * Math.PI / 2; pts.push(V2(Math.max(1e-4, r1 * Math.cos(t)), r1 * Math.sin(t))); }
  for (let i = 1; i <= n; i++) { const t = (i / n) * Math.PI / 2; pts.push(V2(Math.max(1e-4, r2 * Math.cos(t)), L + r2 * Math.sin(t))); }
  const geo = new THREE.LatheGeometry(pts, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(a, q, V3(1, 1, 1)));
  return geo;
}
function ellipsoidGeo(c, rx, ry, rz, dir = null) {
  const geo = new THREE.SphereGeometry(1, 32, 24);
  geo.scale(rx, ry, rz);
  if (dir) geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir.clone().normalize()));
  geo.translate(c.x, c.y, c.z);
  return geo;
}
function ik2(S, T, L1, L2, pole) {
  const st = new THREE.Vector3().subVectors(T, S);
  let d = Math.min(st.length(), L1 + L2 - 1e-3);
  const dir = st.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  const E = S.clone().add(dir.clone().multiplyScalar(a)).add(p.multiplyScalar(h));
  const Wr = S.clone().add(dir.clone().multiplyScalar(d));
  return { E, W: Wr };
}
/** Faceless, gender-neutral adult mannequin (~1.75 m, ~7.5 heads), facing +Z. opts.leftTarget/rightTarget = wrist targets (local). */
function mannequinGeometry(opts = {}) {
  const parts = [];
  // head + neck
  parts.push(ellipsoidGeo(V3(0, 1.636, 0.008), 0.079, 0.117, 0.096));
  parts.push(limbGeo(V3(0, 1.44, -0.006), V3(0, 1.55, 0.0), 0.05, 0.045));
  // torso (lathe, flattened front-back)
  const prof = [[0.001, 0.855], [0.085, 0.862], [0.142, 0.9], [0.163, 0.965], [0.156, 1.03], [0.137, 1.1], [0.131, 1.15], [0.142, 1.22], [0.16, 1.3], [0.172, 1.37], [0.166, 1.42], [0.128, 1.46], [0.06, 1.482], [0.001, 1.488]];
  const curve = new THREE.SplineCurve(prof.map(([r, y]) => V2(r, y)));
  const tgeo = new THREE.LatheGeometry(curve.getPoints(60).map((p) => V2(Math.max(1e-4, p.x), p.y)), 48);
  tgeo.scale(1, 1, 0.64);
  parts.push(tgeo);
  // shoulders, arms, hands
  for (const side of [1, -1]) {
    const S = V3(0.178 * side, 1.405, -0.005);
    parts.push(ellipsoidGeo(S, 0.06, 0.058, 0.058));
    const tgt = side === 1 ? opts.leftTarget : opts.rightTarget;
    let E, Wr;
    if (tgt) {
      ({ E, W: Wr } = ik2(S, tgt, 0.29, 0.255, V3(0.6 * side, -0.4, -0.7)));
    } else {
      E = S.clone().add(V3(0.035 * side, -0.288, -0.02));
      Wr = E.clone().add(V3(0.018 * side, -0.252, 0.035));
    }
    parts.push(limbGeo(S, E, 0.047, 0.04));
    parts.push(ellipsoidGeo(E, 0.041, 0.041, 0.041));
    parts.push(limbGeo(E, Wr, 0.038, 0.029));
    const hd = new THREE.Vector3().subVectors(Wr, E).normalize();
    if (tgt) hd.multiplyScalar(0.55).add(V3(0, -1, 0)).normalize();
    parts.push(ellipsoidGeo(Wr.clone().add(hd.clone().multiplyScalar(0.075)), 0.024, 0.082, 0.043, hd));
    // legs
    const Hp = V3(0.088 * side, 0.93, 0.0), K = V3(0.094 * side, 0.5, 0.012), A = V3(0.097 * side, 0.085, -0.01);
    parts.push(limbGeo(Hp, K, 0.078, 0.054));
    parts.push(ellipsoidGeo(K, 0.056, 0.056, 0.056));
    parts.push(limbGeo(K, A, 0.051, 0.034));
    parts.push(ellipsoidGeo(V3(0.098 * side, 0.034, 0.04), 0.038, 0.034, 0.112));
  }
  return mergeGeometries(parts.map((g) => (g.index ? g : g)), false);
}
function makeMannequin(opts = {}) {
  const geo = mannequinGeometry(opts);
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo, lacquer({ color: 0x0d1a3a, rough: 0.16, irid: 0.65, envI: 1.35 }));
  const rim = new THREE.Mesh(geo, rimMaterial(PALETTE.glow, 3.2, 0.32));
  rim.userData.maskHide = true; rim.renderOrder = 5;
  g.add(body, rim);
  return g;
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
function textGeometry(key, cap, extrude = null) {
  const { shapes, w, cap: c0 } = glyphShapes(key);
  const s = cap / c0;
  let geo;
  if (extrude) {
    geo = new THREE.ExtrudeGeometry(shapes, {
      depth: extrude.depth / s, bevelEnabled: true, bevelThickness: extrude.bevelT / s, bevelSize: extrude.bevelS / s,
      bevelSegments: extrude.bevelSeg ?? 5, curveSegments: 14,
    });
  } else {
    geo = new THREE.ShapeGeometry(shapes, 16);
  }
  geo.scale(s, s, s);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  geo.translate(-(bb.min.x + bb.max.x) / 2, 0, extrude ? -(bb.min.z + bb.max.z) / 2 : 0);
  return geo;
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

// 1 — 18+ : extruded dark sapphire glass typography with luminous cyan bevels + lacquer mannequin for scale
S[1] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 1.9, keyPos: [-5, 8, 7], rimA: 2.6, rimAPos: [6, 4, -6], rimB: 1.6, rimBPos: [-7, 3, -5], target: [0.3, 1.2, 0] });
  spot(main, [1.5, 7, 6], [0.4, 1.2, 0], 0xffffff, 40, 0.45, 0.8);

  const cap = 2.05;
  const geo = textGeometry('18+', cap, { depth: 0.34, bevelT: 0.05, bevelS: 0.022, bevelSeg: 5 });
  const faceMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e1f4c, metalness: 0.0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.7,
    iridescence: 0.75, iridescenceIOR: 1.45, iridescenceThicknessMinimum: 280, iridescenceThicknessMaximum: 760, emissive: new THREE.Color(0x0a2a6e), emissiveIntensity: 0.22,
    transmission: 0, specularIntensity: 1,
  });
  // glossy reflection bands on the caps (planar faces otherwise read flat)
  faceMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj = position;');
    sh.fragmentShader = 'varying vec3 vObj;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float s = vObj.x * 0.42 + vObj.y;
      float band = exp(-pow((s - 0.9) / 0.55, 2.0)) * 0.07 + exp(-pow((s - 1.95) / 0.06, 2.0)) * 0.26 + exp(-pow((s - 2.16) / 0.025, 2.0)) * 0.16;
      gl_FragColor.rgb += vec3(0.80, 0.90, 1.0) * band;`);
  };
  faceMat.customProgramCacheKey = () => 'face-bands';
  const edgeMat = new THREE.MeshPhysicalMaterial({ color: 0x6cc0ff, emissive: new THREE.Color(0x3aa0ff), emissiveIntensity: 1.25, roughness: 0.15, metalness: 0, clearcoat: 1, envMapIntensity: 1.0 });
  const txt = new THREE.Group();
  const body = new THREE.Mesh(geo, [faceMat, edgeMat]);
  body.userData.mask = { color: 0x2f8cff, k: 0.0 };
  // mask: only the luminous bevel (group 1) glows
  body.userData.maskMat = [new THREE.MeshBasicMaterial({ color: 0x000000 }), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3a9cff).multiplyScalar(0.6), toneMapped: false })];
  const rim = new THREE.Mesh(geo, rimMaterial(PALETTE.ice, 2.4, 0.5)); rim.userData.maskHide = true; rim.renderOrder = 5;
  txt.add(body, rim);
  txt.position.set(0.7, 0.42, -0.2);
  txt.rotation.set(0, -30 * DEG, 0);
  main.add(txt);

  const man = makeMannequin();
  man.position.set(-1.95, 0, 0.75); man.rotation.y = 26 * DEG;
  main.add(man);

  fl.add(makeFloor({ radius: 4.4, center: [-0.3, 0.2], stretch: [1.4, 0.8], reflK: 0.22 }));
  // soft shadow under the floating type + cyan light spill from the bevels
  const ts = place(contactShadow(5.2, 1.6, 0.32), 0.7, 0.001, -0.15); ts.rotation.z = 30 * DEG; fl.add(ts);
  const tg = place(floorGlow(0x4ca8ff, 5.0, 1.5, 0.35), 0.7, 0.002, -0.15); tg.rotation.z = 30 * DEG; fl.add(tg);
  fl.add(SH(0.85, 0.62, 0.55, -1.95, 0.77), SH(0.42, 0.3, 0.85, -1.95, 0.77));
  return { main, floor: fl, cam: camera([0.55, 2.7, 11.4], [0.02, 1.1, 0], 30), bloom: 0.8 };
};

// 2 — neutral ID-like dark glass slab dissolving into instanced cubes
S[2] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 2.0, keyPos: [-4, 6, 6], rimA: 2.6, rimAPos: [6, 3, -5], rimB: 1.6, target: [0, 1.0, 0] });
  spot(main, [0.5, 6, 5], [0, 1.0, 0], 0xffffff, 30, 0.5, 0.8);
  const cw = 2.3, ch = cw / 1.586, cd = 0.06, cell = 0.052;
  const gx = Math.ceil(cw / cell) + 1, gy = Math.ceil(ch / cell) + 1;
  const rnd = mulberry32(77);
  const keep = new Uint8Array(gx * gy), thr = new Float32Array(gx * gy);
  const ox = -cw / 2, oy = -ch / 2;
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const y = oy + (j + 0.5) * cell;
    const n = 0.17 * Math.sin(y * 4.1 + 0.6) + 0.08 * Math.sin(y * 11.3 + 2.0) + (rnd() - 0.5) * 0.2;
    thr[j * gx + i] = 0.3 + n;
    keep[j * gx + i] = ox + (i + 0.5) * cell < thr[j * gx + i] ? 1 : 0;
  }
  const data = new Uint8Array(gx * gy * 4);
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const k = keep[j * gx + i];
    let edge = 0;
    if (k) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < gx && b < gy && !keep[b * gx + a]) edge = 1; }
    data.set([k * 255, edge * 255, 0, 255], (j * gx + i) * 4);
  }
  const dmap = new THREE.DataTexture(data, gx, gy); dmap.magFilter = dmap.minFilter = THREE.NearestFilter; dmap.needsUpdate = true;
  const dis = { uDis: { value: dmap }, uGrid: { value: V2(gx, gy) }, uCell: { value: cell }, uOrig: { value: V2(ox, oy) }, uEdgeCol: { value: new THREE.Color(0x4ca8ff) } };
  const DIS_HEAD = 'varying vec2 vLoc; uniform sampler2D uDis; uniform vec2 uGrid; uniform float uCell; uniform vec2 uOrig; uniform vec3 uEdgeCol;\n';
  const patch = (mat, emitEdge = 0) => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, dis);
      sh.vertexShader = 'varying vec2 vLoc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLoc = position.xy;');
      sh.fragmentShader = DIS_HEAD + sh.fragmentShader.replace('void main() {', `void main() {
          vec2 cc = floor((vLoc - uOrig) / uCell);
          vec4 dd = texture2D(uDis, (cc + 0.5) / uGrid);
          if (dd.r < 0.5) discard;`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          ${emitEdge ? `gl_FragColor.rgb += uEdgeCol * dd.g * ${emitEdge.toFixed(3)};` : ''}`);
    };
    mat.customProgramCacheKey = () => 'dis' + emitEdge + mat.type;
    return mat;
  };
  const patchShader = (mat) => {
    mat.uniforms = { ...mat.uniforms, ...dis };
    mat.vertexShader = mat.vertexShader.replace('varying vec3 vN;', 'varying vec3 vN; varying vec2 vLoc;').replace('vec4 mv =', 'vLoc = position.xy; vec4 mv =');
    mat.fragmentShader = DIS_HEAD + mat.fragmentShader.replace('void main(){', 'void main(){ vec2 cc = floor((vLoc - uOrig) / uCell); if (texture2D(uDis, (cc + 0.5) / uGrid).r < 0.5) discard;');
    return mat;
  };
  const card = new THREE.Group();
  const cgeo = new RoundedBoxGeometry(cw, ch, cd, 6, 0.08);
  const cardMat = patch(new THREE.MeshPhysicalMaterial({
    color: 0x0d1c44, metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8,
    iridescence: 0.6, iridescenceIOR: 1.45, iridescenceThicknessMinimum: 280, iridescenceThicknessMaximum: 760, transparent: true, opacity: 0.9,
    emissive: new THREE.Color(0x0b2a66), emissiveIntensity: 0.22,
  }), 1.1);
  const cardMesh = new THREE.Mesh(cgeo, cardMat); cardMesh.renderOrder = 60;
  cardMesh.userData.maskMat = patch(new THREE.MeshBasicMaterial({ color: 0x000000 }), 0.9);
  cardMesh.userData.mask = { color: 0, k: 0 };
  const cardRim = new THREE.Mesh(cgeo, patchShader(rimMaterial(PALETTE.glow, 2.2, 0.75))); cardRim.renderOrder = 62; cardRim.userData.maskHide = true;
  card.add(cardMesh, cardRim);
  // placeholder graphics on the front face (abstract — no names, numbers, flags or seals)
  const face = canvasTex([1024, Math.round(1024 / 1.586)], (g, w, h) => {
    const rr = (x, y, ww, hh, r) => { g.beginPath(); g.roundRect(x, y, ww, hh, r); };
    // glossy sheen band across the slab
    const sh = g.createLinearGradient(0, 0, w, h);
    sh.addColorStop(0.0, 'rgba(255,255,255,0.10)'); sh.addColorStop(0.28, 'rgba(255,255,255,0.03)');
    sh.addColorStop(0.36, 'rgba(255,255,255,0.0)'); sh.addColorStop(0.42, 'rgba(255,255,255,0.10)'); sh.addColorStop(0.47, 'rgba(255,255,255,0.0)');
    sh.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    const px = w * 0.07, py = h * 0.2, ps = h * 0.56;
    const gr = g.createLinearGradient(px, py, px + ps, py + ps);
    gr.addColorStop(0, 'rgba(182,236,255,0.30)'); gr.addColorStop(1, 'rgba(143,199,255,0.10)');
    rr(px, py, ps * 0.82, ps, 22); g.fillStyle = gr; g.fill();
    g.lineWidth = 5; g.strokeStyle = 'rgba(182,236,255,0.9)'; g.stroke();
    const bx = px + ps * 0.82 + w * 0.06;
    const bars = [[0.2, 0.42, 30], [0.31, 0.3, 22], [0.44, 0.38, 22], [0.55, 0.22, 22], [0.68, 0.34, 22]];
    bars.forEach(([y, len, th], i) => { rr(bx, h * y, w * len, th, th / 2); g.fillStyle = i === 0 ? 'rgba(220,246,255,0.95)' : 'rgba(143,199,255,0.7)'; g.fill(); });
    rr(w * 0.07, h * 0.075, w * 0.24, 16, 8); g.fillStyle = 'rgba(76,168,255,0.95)'; g.fill();
    rr(w * 0.07, h * 0.86, w * 0.86, 12, 6); g.fillStyle = 'rgba(143,199,255,0.45)'; g.fill();
  });
  const fmat = patch(new THREE.MeshBasicMaterial({ map: face, transparent: true, depthWrite: false, toneMapped: false }));
  const fplane = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), fmat);
  fplane.position.z = cd / 2 + 0.002; fplane.renderOrder = 70; fplane.userData.maskHide = true;
  card.add(fplane);
  // cubes
  const dark = [], lit = [];
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    if (keep[j * gx + i]) continue;
    const x = ox + (i + 0.5) * cell, y = oy + (j + 0.5) * cell;
    if (Math.abs(x) > cw / 2 - 0.005 || Math.abs(y) > ch / 2 - 0.005) continue;
    const d = x - thr[j * gx + i];
    const t = Math.min(1, d / 0.85);
    const drift = Math.pow(d, 1.4) * 1.25;
    const c = { p: V3(x + drift * 1.15 + rnd() * 0.05 * d, y + drift * (0.05 + (rnd() - 0.5) * 0.6), (rnd() - 0.5) * drift * 1.4 + drift * 0.25), s: cell * (0.9 - 0.45 * t) * (0.75 + rnd() * 0.35), r: d * 8 };
    (rnd() < 0.25 + 0.5 * t ? lit : dark).push(c);
    if (rnd() < 0.45) {
      const e = d + 0.2 + rnd() * 0.6; const dr = Math.pow(e, 1.4) * 1.1;
      lit.push({ p: V3(x + dr * 1.2, y + dr * (0.05 + (rnd() - 0.5) * 0.7), (rnd() - 0.5) * dr * 1.6 + dr * 0.2), s: cell * (0.28 + rnd() * 0.35), r: e * 9 });
    }
  }
  const box = new RoundedBoxGeometry(1, 1, 1, 2, 0.12);
  const fill = (mesh, list) => {
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion();
    list.forEach((c, k) => { qq.setFromEuler(new THREE.Euler(c.r * (rnd() - 0.5), c.r * (rnd() - 0.5), c.r * (rnd() - 0.5))); m4.compose(c.p, qq, V3(c.s, c.s, c.s)); mesh.setMatrixAt(k, m4); });
    return mesh;
  };
  const dI = fill(new THREE.InstancedMesh(box, lacquer({ color: 0x10224f, rough: 0.12, irid: 0.8, envI: 1.5 }), dark.length), dark);
  const lI = fill(new THREE.InstancedMesh(box, new THREE.MeshPhysicalMaterial({ color: 0x7cc6ff, emissive: new THREE.Color(0x3aa0ff), emissiveIntensity: 1.1, roughness: 0.18, clearcoat: 1, envMapIntensity: 1.0 }), lit.length), lit);
  lI.userData.mask = { color: 0x3a9cff, k: 0.45 };
  card.add(dI, lI);
  console.log('cubes', dark.length + lit.length);
  card.position.set(-0.75, 1.12, 0);
  card.traverse((o) => { o.userData.noReflect = true; }); // floats high: no floor reflection, only a soft shadow
  card.rotation.set(-9 * DEG, 32 * DEG, 4 * DEG);
  main.add(card);
  fl.add(makeFloor({ radius: 3.4, center: [0.2, 0], stretch: [1.4, 0.8], reflK: 0.28 }));
  fl.add(place(contactShadow(2.8, 1.0, 0.24), -0.7, 0.001, 0.05, 0), place(floorGlow(0x4ca8ff, 3.0, 0.9, 0.18), 0.5, 0.002, 0.1));
  return { main, floor: fl, cam: camera([0.0, 1.95, 7.4], [0.2, 1.12, 0], 30), bloom: 0.85 };
};

// 3 — rider viewpoint, holographic 20 km/h above the stem
S[3] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 2.2, keyPos: [3, 8, 4], rimA: 2.6, rimAPos: [-6, 3, -4], rimB: 1.6, rimBPos: [-5, 2.5, 5], target: [-0.3, 0.7, 0] });
  spot(main, [0.8, 5, 1.5], [-0.2, 0.6, 0], 0xffffff, 25, 0.5, 0.8);
  const jet = makeJet({ kick: 88, lean: 0, envI: 1.1 }); // riding: stand folded back along the deck
  main.add(jet);
  const holo = new THREE.Group();
  const panelW = 0.42, panelH = 0.29;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(panelW + 0.06, panelH + 0.06), new THREE.ShaderMaterial({
    uniforms: { uC: { value: raw(0x4ca8ff) }, uD: { value: raw(0x0b1630) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 uC; uniform vec3 uD; varying vec2 vUv;
      float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main(){
        vec2 p = (vUv - 0.5) * vec2(${(panelW + 0.06).toFixed(3)}, ${(panelH + 0.06).toFixed(3)});
        float d = sdRR(p, vec2(${(panelW / 2).toFixed(3)}, ${(panelH / 2).toFixed(3)}), 0.055);
        float inside = 1.0 - smoothstep(-0.0015, 0.0015, d);
        float a = inside * (0.80 + 0.1 * vUv.y);
        vec3 col = mix(uD, uD * 1.9 + uC * 0.06, vUv.y);
        float edge = exp(-pow(d / 0.0022, 2.0));
        float halo = exp(-pow(max(d, 0.0) / 0.012, 2.0)) * (1.0 - inside) * 0.35;
        // premultiplied: dark glass + cyan edge light
        vec3 pre = col * a + uC * (edge * 1.2) + uC * halo;
        gl_FragColor = vec4(pre, clamp(a + edge * 0.9 + halo, 0.0, 1.0));
      }`,
    ...PREMUL_BLEND, side: THREE.DoubleSide,
  }));
  panel.userData.maskHide = true;
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec2 vUv; void main(){ float s = vUv.x * 0.6 + vUv.y; float k = exp(-pow((s - 1.05) / 0.06, 2.0)) * 0.10 * smoothstep(0.0,0.1,vUv.x) * smoothstep(1.0,0.9,vUv.x) * smoothstep(0.0,0.1,vUv.y) * smoothstep(1.0,0.9,vUv.y); gl_FragColor = vec4(vec3(k), 1.0); }',
    ...LIGHT_BLEND,
  }));
  sheen.position.z = 0.006; sheen.userData.maskHide = true;
  holo.add(panel, sheen);
  const n20 = new THREE.Mesh(textGeometry('20', 0.145), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf2fbff), toneMapped: false, side: THREE.DoubleSide }));
  n20.position.set(0, -0.025, 0.003); n20.userData.mask = { color: 0x4ca8ff, k: 1.0 };
  const unit = new THREE.Mesh(textGeometry('km/h', 0.036), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fdcff), toneMapped: false, side: THREE.DoubleSide }));
  unit.position.set(0, -0.093, 0.003); unit.userData.mask = { color: 0x4ca8ff, k: 0.6 };
  holo.add(n20, unit);
  const camPos = V3(Number(Q.get('cx') ?? 2.6), Number(Q.get('cy') ?? 2.9), Number(Q.get('cz') ?? 2.45));
  holo.position.set(-0.25, 1.47, 0); holo.scale.setScalar(1.25);
  holo.lookAt(camPos);
  main.add(holo);
  // projection beam from the stem top
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.02, 0.19, 48, 1, true), new THREE.ShaderMaterial({
    uniforms: { uC: { value: raw(0x4ca8ff) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uC; varying vec2 vUv; void main(){ float a = (0.03 + 0.07 * pow(1.0 - vUv.y, 2.0)) * (0.7 + 0.3 * sin(vUv.x * 6.2831 * 4.0)); gl_FragColor = vec4(uC * a, a); }',
    ...PREMUL_BLEND, side: THREE.DoubleSide,
  }));
  beam.userData.maskHide = true; beam.userData.noReflect = true;
  beam.position.set(-0.225, 1.26, 0); beam.scale.set(1.2, 1.3, 1.2); main.add(beam);
  const dot = glowSprite(0x4ca8ff, 0.09, 0.9); dot.position.set(-0.217, 1.15, 0); main.add(dot);
  // speed streaks on the floor (along the riding direction, ahead of the scooter)
  const streaks = new THREE.Group();
  const rr = mulberry32(3);
  for (let i = 0; i < 7; i++) {
    const len = 0.6 + rr() * 1.0;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.01), new THREE.MeshBasicMaterial({ map: lineTex, color: new THREE.Color(0x4ca8ff).multiplyScalar(0.35 + rr() * 0.35), toneMapped: false, ...LIGHT_BLEND }));
    p.rotation.x = -Math.PI / 2; p.position.set(-0.95 - rr() * 1.1, 0.003, (rr() - 0.5) * 1.9);
    p.userData.maskHide = true; p.userData.noReflect = true;
    streaks.add(p);
  }
  fl.add(makeFloor({ radius: 2.2, center: [-0.3, 0], stretch: [1.25, 1.0], reflK: 0.3 }));
  jetShadows(fl, 0, 0, 0, 1);
  return { main, floor: fl, cam: camera(camPos.toArray(), [Number(Q.get('tx') ?? -0.1), Number(Q.get('ty') ?? 0.8), 0.0], 30), bloom: 0.9 };
};

// 4 — one mannequin beside one JET, hand on the grip, kickstand down
S[4] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 2.0, keyPos: [-3, 7, 6], rimA: 2.6, rimAPos: [5, 3.5, -5], rimB: 1.6, rimBPos: [-6, 3, -4], target: [0, 0.8, 0] });
  spot(main, [0.5, 6, 3], [0, 0.6, 0], 0xffffff, 30, 0.42, 0.8);
  const yaw = Number(Q.get('yaw') ?? 18) * DEG;
  const jet = makeJet({ kick: 0, lean: 'auto', envI: 1.1 });
  jet.rotation.order = 'YXZ'; jet.rotation.y = yaw;
  main.add(jet);
  jet.updateMatrixWorld(true);
  const grip = jet.userData.inner.localToWorld(V3(-0.2, 1.19, 0.27));
  const man = new THREE.Group();
  man.position.copy(V3(Number(Q.get('mx') ?? 0.04), 0, Number(Q.get('mz') ?? 0.5)).applyAxisAngle(V3(0, 1, 0), yaw));
  man.rotation.y = yaw - Number(Q.get('mr') ?? 72) * DEG; // walking direction, turned slightly towards the camera
  man.updateMatrixWorld(true);
  const gripLocal = man.worldToLocal(grip.clone());
  man.add(makeMannequin({ rightTarget: gripLocal.clone().add(V3(0.0, 0.075, -0.01)) }));
  main.add(man);
  fl.add(makeFloor({ radius: 2.5, center: [0, -0.2], stretch: [1.35, 0.85], reflK: 0.3 }));
  jetShadows(fl, 0, 0, yaw, 1);
  fl.add(SH(0.7, 0.55, 0.5, man.position.x, man.position.z), SH(0.38, 0.3, 0.8, man.position.x, man.position.z));
  return { main, floor: fl, cam: camera([Number(Q.get('cx') ?? 0.5), Number(Q.get('cy') ?? 1.75), Number(Q.get('cz') ?? 5.1)], [0.02, 0.86, 0.15], 30), bloom: 0.6 };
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
  line.position.set(-0.62, 1.0, 0.05); line.userData.maskHide = true;
  main.add(line);
  const lineCore = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 1.5), new THREE.MeshBasicMaterial({ visible: true, transparent: true, opacity: 0, depthWrite: false }));
  lineCore.position.set(-0.62, 0.8, 0.05); lineCore.userData.mask = { color: 0x4ca8ff, k: 0.9 }; main.add(lineCore);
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
  zf.rotation.x = -Math.PI / 2; zf.position.y = 0.003; zf.userData.maskHide = true; zone.add(zf);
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
  scr.userData.maskHide = true; phone.add(scr);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(ph * 0.022, 24), new THREE.MeshBasicMaterial({ color: 0x0b1630 }));
  hole.position.set(-pw / 2 + bez + ph * 0.06, 0, 0.001); phone.add(hole);
  // viewfinder corner brackets around the scooter
  const brM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2f8fff), toneMapped: false });
  const bw = jb.s.x * 1.12, bh = jb.s.y * 1.12, bl = Math.min(bw, bh) * 0.2, bt = ph * 0.012;
  const bOff = V2(jb.c.x - fc.x, jb.c.y - fc.y);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(bl, bt), brM); a.position.set(bOff.x + sx * (bw / 2 - bl / 2 + bt / 2), bOff.y + sy * bh / 2, 0.002);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(bt, bl), brM); b.position.set(bOff.x + sx * bw / 2, bOff.y + sy * (bh / 2 - bl / 2 + bt / 2), 0.002);
    a.userData.mask = b.userData.mask = { color: 0x4ca8ff, k: 0.6 };
    phone.add(a, b);
  }
  phone.position.set(fc.x, fc.y, -D);
  phone.rotation.set(0, 0, Number(Q.get('ptilt') ?? 0) * DEG);
  phone.traverse((o) => { o.userData.noReflect = true; });
  cam.add(phone);
  return { main, floor: fl, cam, bloom: 0.8 };
};


// ---------------------------------------------------------------- utilities
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
var lineTex = canvasTex([256, 8], (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});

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
  return { beauty, mask };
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

function post(beauty, mask, bloomK) {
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
  // edge vignette: guarantees nothing touches the frame
  const mx = 0.05 * W, my = 0.05 * H;
  const sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  for (let y = 0; y < H; y++) {
    const vy = sm(y / my) * sm((H - 1 - y) / my);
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
    const def = S[SCENE]();
    const { beauty, mask } = await renderFrame(def);
    const t1 = performance.now();
    const { full, half, w2, h2 } = post(beauty, mask, def.bloom ?? 1);
    // show the result on a 2D canvas as well (visual debugging in a real browser)
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; c2.id = 'out';
    c2.getContext('2d').putImageData(new ImageData(full, W, H), 0, 0);
    document.body.appendChild(c2);
    window.__result = { w: W, h: H, rgba: b64(full), w2, h2, rgba2: b64(half), ms: [Math.round(t1 - t0), Math.round(performance.now() - t1)] };
  } catch (e) {
    console.error('render failed', e?.stack || e);
    window.__error = String(e?.stack || e);
  }
  window.__done = true;
})();
