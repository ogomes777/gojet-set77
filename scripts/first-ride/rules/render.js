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
import { toCreasedNormals, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
/**
 * Tinted glass body (premultiplied "over"): pale cyan-blue where the surface faces the camera, denser deep blue
 * towards grazing angles (how thick glass reads on a light background), optional soft inner glow rising from the
 * object's base (object-space y). Pair with glassSpec() for the reflections.
 */
function glassBody(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFace: { value: raw(o.face ?? 0x9fd2ff) }, uEdge: { value: raw(o.edge ?? 0x163a8c) }, uGlow: { value: raw(o.glow ?? 0x63c9ff) },
      uA0: { value: o.a0 ?? 0.2 }, uA1: { value: o.a1 ?? 0.85 }, uPow: { value: o.pow ?? 1.6 },
      uGlowK: { value: o.glowK ?? 0.0 }, uGlowY: { value: V2(...(o.glowY ?? [0, 1])) }, uTop: { value: o.top ?? 0.0 }, uTopY: { value: V2(...(o.topY ?? [0, 1])) },
    },
    vertexShader: /* glsl */`
      varying vec3 vN; varying vec3 vV; varying vec3 vObj;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vObj = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFace; uniform vec3 uEdge; uniform vec3 uGlow; uniform float uA0; uniform float uA1; uniform float uPow;
      uniform float uGlowK; uniform vec2 uGlowY; uniform float uTop; uniform vec2 uTopY;
      varying vec3 vN; varying vec3 vV; varying vec3 vObj;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPow);
        vec3 c = mix(uFace, uEdge, smoothstep(0.0, 0.85, f));
        float a = mix(uA0, uA1, f);
        // lighter towards the top (sky), a soft cyan glow rising from the base
        float ty = smoothstep(uTopY.x, uTopY.y, vObj.y);
        c = mix(c, vec3(0.93, 0.97, 1.0), ty * uTop * (1.0 - f));
        float gy = 1.0 - smoothstep(uGlowY.x, uGlowY.y, vObj.y);
        vec3 pre = c * a + uGlow * gy * uGlowK * (1.0 - 0.5 * f);
        a = clamp(a + gy * uGlowK * 0.35, 0.0, 1.0);
        gl_FragColor = vec4(pre, a);
      }`,
    ...PREMUL_BLEND, side: o.side ?? THREE.FrontSide,
  });
}
/** reflections only (additive): a black clearcoated physical surface, so only the environment's softboxes show */
function glassSpec(o = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: 0x000000, metalness: 0, roughness: o.rough ?? 0.04, clearcoat: 1, clearcoatRoughness: o.ccRough ?? 0.02,
    envMapIntensity: o.envI ?? 1.6, iridescence: o.irid ?? 0.5, iridescenceIOR: 1.4, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 720,
    specularIntensity: 1, ...LIGHT_BLEND, side: o.side ?? THREE.FrontSide,
  });
}
/** seeded PRNG (deterministic particles) */
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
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
  const mat = floorMaterial(o);
  const ext = radius * 2 * Math.max(...(o.stretch ?? [1, 1])) + 2;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ext, ext), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(o.center?.[0] ?? 0, 0, o.center?.[1] ?? 0);
  m.userData.maskHide = true; m.userData.isFloor = true;
  m.renderOrder = -100;
  return m;
}
/** the blurred mirror-reflection shader (samples the reflection pass in screen space); any mesh lying in y = 0 can use it */
function floorMaterial(o = {}) {
  const radius = o.radius ?? 3;
  return new THREE.ShaderMaterial({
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

// 1 — 18+ : deep navy glossy glass glyphs (the bust's family: near blue-black body, only soft, broad, low-contrast studio
//           reflections, a smooth gradient highlight along the top bevels, a faint inner glow from the base; no streaks or
//           hard specular bands) with one thin, even cyan / thin-film rim line along each front bevel crest.
//           They float at a gentle 3/4 over a very thin dark navy glass plate whose side wall is a hairline of cyan
//           light, with a soft, low cyan light trace on the plate right under them. Nothing else.
S[1] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 1.0, keyPos: [-5, 8, 7], rimA: 1.2, rimAPos: [6, 4, -6], rimB: 0.8, rimBPos: [-7, 3, -5], target: [0, 1.2, 0], envI: 1.0, fill: 0.3 });
  // dark studio floor (no pale lavender bounce in the down-facing bevels), moderate softboxes
  const env = makeStudioEnv({ keyK: Number(Q.get('keyk') ?? 5.5), rimK: 4.5, violetK: 2.6, topK: Number(Q.get('topK') ?? 1.4), bot: Number(Q.get('ebot') ?? 0x161c2e) });
  main.environment = env;
  const cap = 2.0, D = Number(Q.get('d') ?? 0.3), bT = Number(Q.get('bt') ?? 0.11), bS = Number(Q.get('bs') ?? 0.075);
  const glyphGeos = textGeometry('18+', cap, { depth: D, bevelT: bT, bevelS: bS, bevelSeg: 12, smooth: 35 * DEG }, true);
  const bb = new THREE.Box3(); glyphGeos.forEach((gg) => bb.union(gg.boundingBox));
  const zF = D / 2; // front bevel starts here (caps at zF + bT)
  // thin luminous line along the bevel crests (front strong, back faint): object-space normal + position
  const CREST = /* glsl */`
    float crestF(vec3 on, vec3 p){
      float front = step(${(zF - 0.002).toFixed(4)}, p.z), back = step(p.z, ${(-zF + 0.002).toFixed(4)});
      return exp(-pow((abs(on.z) - 0.5) / ${Number(Q.get('cw') ?? 0.075).toFixed(3)}, 2.0)) * (front + 0.3 * back);
    }
`;
  // soft, broad reflections only (rough coat): no hard softbox streaks across the faces
  const spec = glassSpec({ envI: Number(Q.get('envi') ?? 0.9), irid: 0.35, rough: Number(Q.get('srough') ?? 0.2), ccRough: Number(Q.get('sccr') ?? 0.18) });
  spec.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vObj; varying vec3 vObjN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj = position; vObjN = normal;');
    sh.fragmentShader = 'varying vec3 vObj; varying vec3 vObjN;\n' + THIN_FILM_GLSL + CREST + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec3 on = normalize(vObjN);
      // one smooth gradient highlight along the top bevels / top faces, very soft falloff (no lines across the caps)
      float upF = smoothstep(0.15, 0.95, on.y) * (1.0 - smoothstep(0.9, 1.0, on.z));
      float hy = smoothstep(-0.2, 2.2, vObj.y);
      gl_FragColor.rgb += vec3(0.55, 0.72, 1.0) * upF * hy * ${Number(Q.get('topk') ?? 0.12).toFixed(3)};
      // a faint cool gradient on the front caps: darker at the base, a touch lighter at the top
      float capF = smoothstep(0.96, 0.995, on.z) * step(${(zF + bT - 0.002).toFixed(4)}, vObj.z);
      gl_FragColor.rgb += vec3(0.2, 0.32, 0.6) * capF * smoothstep(0.0, 2.4, vObj.y) * ${Number(Q.get('capk') ?? 0.06).toFixed(3)};
      vec3 tf = mix(vec3(0.5, 0.86, 1.0), thinFilm(vObj.x * 0.14 + vObj.y * 0.2 + on.x * 0.15 + 0.05), 0.3);
      gl_FragColor.rgb += tf * crestF(on, vObj) * ${Number(Q.get('crest') ?? 1.0).toFixed(3)};`);
  };
  spec.customProgramCacheKey = () => 'glass18-spec';
  const crestMask = new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vObj; varying vec3 vObjN; void main(){ vObj = position; vObjN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vObj; varying vec3 vObjN;\n' + CREST + 'void main(){ gl_FragColor = vec4(vec3(0.3, 0.75, 1.0) * crestF(normalize(vObjN), vObj) * 0.55, 1.0); }',
  });
  const faceHex = Number(Q.get('face') ?? 0x061128), edgeHex = Number(Q.get('edge') ?? 0x01040c);
  const bodyF = glassBody({ face: faceHex, edge: edgeHex, glow: 0x63c9ff, a0: Number(Q.get('a0') ?? 0.94), a1: Number(Q.get('a1') ?? 0.99), pow: Number(Q.get('pow') ?? 1.4), glowK: Number(Q.get('glow') ?? 0.1), glowY: [-0.15, 1.5], top: Number(Q.get('top') ?? 0.0), topY: [0.8, 2.2] });
  const bodyB = glassBody({ face: 0x0a1a40, edge: 0x020714, glow: 0x63c9ff, a0: 0.1, a1: Number(Q.get('ba1') ?? 0.8), pow: 1.2, glowK: 0.12, glowY: [-0.1, 1.0], side: THREE.BackSide });
  const g = new THREE.Group();
  const glyphs = glyphGeos.map((gg) => {
    const gl = new THREE.Group();
    const back = new THREE.Mesh(gg, bodyB); back.renderOrder = 10; back.userData.maskHide = true;
    const body = new THREE.Mesh(gg, bodyF); body.renderOrder = 11; body.userData.maskHide = true;
    const sp = new THREE.Mesh(gg, spec); sp.renderOrder = 12; sp.userData.mask = { color: 0, k: 0 }; sp.userData.maskMat = crestMask;
    gl.add(back, body, sp);
    g.add(gl);
    return gl;
  });
  if (glyphs.length !== 3) throw new Error(`expected 3 glyph shapes in "18+", got ${glyphs.length}`);
  glyphs.sort((p, q) => p.children[0].geometry.boundingBox.min.x - q.children[0].geometry.boundingBox.min.x);
  const lift = Number(Q.get('lift') ?? 0.42);
  const rotY = Number(Q.get('ry') ?? -24) * DEG;
  g.position.set(0, lift, 0);
  g.rotation.y = rotY;
  main.add(g);
  // the plate: a very thin glass slab (top face at y = 0, body below), its side wall a hairline of cyan light
  const pw = (bb.max.x - bb.min.x) + Number(Q.get('pm') ?? 0.55), pd = Number(Q.get('pd') ?? 1.0), pt = 0.04, pr = Number(Q.get('pr') ?? 0.22);
  const rr = (w, h, r) => { const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const plateShape = rr(pw, pd, pr);
  const pgeo = new THREE.ExtrudeGeometry(plateShape, { depth: pt - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 4, curveSegments: 48 });
  pgeo.rotateX(Math.PI / 2); pgeo.translate(0, -0.006, 0); // top cap at y = 0, body below
  toCreasedNormals(pgeo, 40 * DEG);
  const plate = new THREE.Group();
  const pBody = new THREE.Mesh(pgeo, glassBody({ face: Number(Q.get('pface') ?? 0x0d1934), edge: Number(Q.get('pedge') ?? 0x03081a), a0: Number(Q.get('pa0') ?? 0.75), a1: Number(Q.get('pa1') ?? 0.9), pow: 2.5 })); pBody.renderOrder = 2;
  const pSpec = new THREE.Mesh(pgeo, glassSpec({ envI: Number(Q.get('penvi') ?? 0.25), irid: 0.2, rough: 0.35, ccRough: 0.35 })); pSpec.renderOrder = 3;
  // the plate's thin side wall is the light trace: a hairline of cyan / thin-film light all round
  pSpec.material.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vObj; varying vec3 vObjN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj = position; vObjN = normal;');
    sh.fragmentShader = 'varying vec3 vObj; varying vec3 vObjN;\n' + THIN_FILM_GLSL + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float side = 1.0 - smoothstep(0.35, 0.7, abs(normalize(vObjN).y));
      vec3 c = mix(vec3(0.45, 0.85, 1.0), thinFilm(vObj.x * ${(0.9 / pw).toFixed(4)} + vObj.z * 0.4 + 0.1), 0.5);
      gl_FragColor.rgb += c * side * ${Number(Q.get('rim') ?? 0.7).toFixed(3)};`);
  };
  pSpec.material.customProgramCacheKey = () => 'plate18-spec';
  pSpec.userData.mask = { color: 0, k: 0 };
  pSpec.userData.maskMat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vObjN; void main(){ vObjN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vObjN; void main(){ float side = 1.0 - smoothstep(0.35, 0.7, abs(normalize(vObjN).y)); gl_FragColor = vec4(vec3(0.3, 0.7, 1.0) * side * 0.5, 1.0); }',
  });
  plate.add(pBody, pSpec);
  plate.rotation.y = rotY;
  plate.traverse((o) => { o.userData.noReflect = true; }); pBody.userData.maskHide = true;
  main.add(plate);
  // light trace: a soft cyan glow on the plate right under the glyphs
  const trace = place(floorGlow(0x4ca8ff, (bb.max.x - bb.min.x) * 1.1, Number(Q.get('trd') ?? 0.9), Number(Q.get('trace') ?? 0.3)), 0, 0.0012, 0);
  trace.rotation.z = rotY; trace.renderOrder = 2; fl.add(trace);
  // soft shadow on the page under the plate
  softShadow(fl, 0, 0.0, rotY, pw * 0.92, pd * 0.7, 0.55).position.y = -pt - 0.001;
  main.userData.parts = [['plate', [plate, trace]], ['1', glyphs[0]], ['8', glyphs[1]], ['+', glyphs[2]]];
  const cam = camera([Number(Q.get('cx') ?? 0.0), Number(Q.get('cy') ?? 3.4), Number(Q.get('cz') ?? 11.2)], [0, Number(Q.get('ty') ?? 1.05), 0], 30);
  return { main, floor: fl, cam, bloom: Number(Q.get('bloom') ?? 0.5) };
};

// 2 — CNH not required: a generic driver's-licence-like card (navy lacquer glass, fine guilloche security pattern,
//     photo window with a neutral silhouette, a chip-like square, field bars; no text, numbers, flags, coats of arms
//     or seals) seen at 3/4. Its right part breaks up into a grid of fine cubes that drift away (~180 particles).
S[2] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 1.4, keyPos: [-4, 6, 6], rimA: 1.6, rimAPos: [6, 3, -5], rimB: 1.0, target: [0, 1.0, 0], envI: 1.0, fill: 0.4 });
  const env = makeStudioEnv({ keyK: 5.0, rimK: 4.2, violetK: 2.4 });
  main.environment = env;
  const cw = 2.4, ch = cw / 1.586, cd = 0.045, cell = Number(Q.get('cell') ?? 0.06);
  const gx = Math.round(cw / cell), gy = Math.round(ch / cell);
  const cx = cw / gx, cy = ch / gy; // exact cell size so the grid tiles the card
  const ox = -cw / 2, oy = -ch / 2;
  const rnd = mulberry32(Number(Q.get('seed') ?? 2026));
  const thr = new Float32Array(gy), keep = new Uint8Array(gx * gy);
  const t0 = Number(Q.get('thr') ?? 0.36);
  for (let j = 0; j < gy; j++) {
    const y = oy + (j + 0.5) * cy;
    thr[j] = t0 + 0.17 * Math.sin(y * 3.6 + 0.9) + 0.07 * Math.sin(y * 9.1 + 2.0);
  }
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const x = ox + (i + 0.5) * cx;
    keep[j * gx + i] = x < thr[j] + (rnd() - 0.5) * cx * Number(Q.get('rag') ?? 7) ? 1 : 0;
  }
  // tidy the break-up front: no lone kept cells floating in the gap, no single pin-holes inside the card
  const kAt = (i, j) => (i < 0 || j < 0 || i >= gx || j >= gy ? -1 : keep[j * gx + i]);
  const k0 = keep.slice();
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([di, dj]) => k0[Math.min(gy - 1, Math.max(0, j + dj)) * gx + Math.min(gx - 1, Math.max(0, i + di))]);
    const n = nb.reduce((a_, b_) => a_ + b_, 0);
    if (k0[j * gx + i] && n <= 1 && kAt(i - 1, j) !== 1) keep[j * gx + i] = 0;
    else if (!k0[j * gx + i] && n === 4) keep[j * gx + i] = 1;
  }
  const data = new Uint8Array(gx * gy * 4);
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const k = keep[j * gx + i];
    // which sides of a kept cell face a removed one (bits: +x, -x, +y, -y), so only those borders catch the light
    let edge = 0;
    if (k) [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj], bit) => { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < gx && b < gy && !keep[b * gx + a]) edge |= 1 << bit; });
    data.set([k * 255, edge * 16, 0, 255], (j * gx + i) * 4);
  }
  const dmap = new THREE.DataTexture(data, gx, gy); dmap.magFilter = dmap.minFilter = THREE.NearestFilter; dmap.needsUpdate = true;
  const dis = { uDis: { value: dmap }, uGrid: { value: V2(gx, gy) }, uCell: { value: V2(cx, cy) }, uOrig: { value: V2(ox, oy) }, uEdgeCol: { value: new THREE.Color(0x63c9ff) } };
  const DIS_HEAD = `varying vec2 vLoc; uniform sampler2D uDis; uniform vec2 uGrid; uniform vec2 uCell; uniform vec2 uOrig; uniform vec3 uEdgeCol;
    float cellEdge(vec2 p, vec2 cc, vec4 dd){
      vec2 fr = (p - uOrig) / uCell - cc; float bits = floor(dd.g * 255.0 / 16.0 + 0.5); float e = 0.0; float w = 0.16;
      if (mod(bits, 2.0) >= 1.0) e = max(e, smoothstep(1.0 - w, 1.0, fr.x));
      if (mod(floor(bits / 2.0), 2.0) >= 1.0) e = max(e, smoothstep(w, 0.0, fr.x));
      if (mod(floor(bits / 4.0), 2.0) >= 1.0) e = max(e, smoothstep(1.0 - w, 1.0, fr.y));
      if (mod(floor(bits / 8.0), 2.0) >= 1.0) e = max(e, smoothstep(w, 0.0, fr.y));
      return e;
    }
`;
  const DIS_TEST = `vec2 cc = floor((vLoc - uOrig) / uCell); vec4 dd = texture2D(uDis, (cc + 0.5) / uGrid); if (dd.r < 0.5) discard;`;
  const patch = (mat, key, extra = '') => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, dis);
      sh.vertexShader = 'varying vec2 vLoc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLoc = position.xy;');
      sh.fragmentShader = DIS_HEAD + THIN_FILM_GLSL + sh.fragmentShader.replace('void main() {', `void main() {\n ${DIS_TEST}`)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n ${extra}`);
    };
    mat.customProgramCacheKey = () => 'cnh-' + key;
    return mat;
  };
  const card = new THREE.Group();
  const cgeo = new RoundedBoxGeometry(cw, ch, cd, 6, 0.02);
  // slab: deep navy lacquer glass; the dissolve front's cells catch a thin cyan light
  const cardMat = patch(new THREE.MeshPhysicalMaterial({
    color: 0x0f2462, metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4,
    iridescence: 0.6, iridescenceIOR: 1.42, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 760,
  }), 'slab', `
    gl_FragColor.rgb += uEdgeCol * cellEdge(vLoc, cc, dd) * ${Number(Q.get('edgeK') ?? 0.5).toFixed(3)};`);
  const cardMesh = new THREE.Mesh(cgeo, cardMat); cardMesh.renderOrder = 60;
  cardMesh.userData.mask = { color: 0, k: 0 };
  cardMesh.userData.maskMat = patch(new THREE.MeshBasicMaterial({ color: 0x000000 }), 'slab-mask', 'gl_FragColor.rgb = uEdgeCol * cellEdge(vLoc, cc, dd) * 0.5;');
  const rimM = rimMaterial(PALETTE.sky, 2.6, 0.45);
  rimM.uniforms = { ...rimM.uniforms, ...dis };
  rimM.vertexShader = rimM.vertexShader.replace('varying vec3 vN;', 'varying vec3 vN; varying vec2 vLoc;').replace('vec4 mv =', 'vLoc = position.xy; vec4 mv =');
  rimM.fragmentShader = DIS_HEAD + rimM.fragmentShader.replace('void main(){', `void main(){ ${DIS_TEST}`);
  const cardRim = new THREE.Mesh(cgeo, rimM); cardRim.renderOrder = 62; cardRim.userData.maskHide = true;
  // printed face of the slab: fine guilloche security lines, a header band, two machine-readable-zone-like lines
  const zf = cd / 2 + 0.0012;
  const TW = 2048, TH = Math.round(2048 / 1.586);
  const faceTex = canvasTex([TW, TH], (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.lineWidth = 1.6;
    for (let k = 0; k < 34; k++) { // interleaved sine ribbons
      const y0 = h * (0.08 + 0.86 * k / 33), A = h * (0.018 + 0.012 * Math.sin(k * 0.7)), ph = k * 0.55;
      g.beginPath();
      for (let x = 0; x <= w; x += 6) { const y = y0 + A * Math.sin(x / w * Math.PI * 7 + ph) + A * 0.5 * Math.sin(x / w * Math.PI * 17 - ph * 1.3); x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = `rgba(143,199,255,${k % 2 ? 0.1 : 0.15})`; g.stroke();
    }
    // a soft rosette (epitrochoid) under the fields, very faint
    const rcx = w * 0.62, rcy = h * 0.52, R = h * 0.36;
    for (let ring = 0; ring < 5; ring++) {
      g.beginPath();
      const r0 = R * (0.55 + ring * 0.1), r1 = R * 0.12, n = 18 + ring * 2;
      for (let t = 0; t <= Math.PI * 2 + 1e-3; t += 0.004) { const r = r0 + r1 * Math.sin(n * t); const x = rcx + r * Math.cos(t), y = rcy + r * Math.sin(t); t ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = 'rgba(160,215,255,0.09)'; g.lineWidth = 1.4; g.stroke();
    }
    // header band
    const hg = g.createLinearGradient(0, 0, w, 0);
    hg.addColorStop(0, 'rgba(76,168,255,0.55)'); hg.addColorStop(0.6, 'rgba(99,201,255,0.25)'); hg.addColorStop(1, 'rgba(99,201,255,0.05)');
    g.fillStyle = hg; g.beginPath(); g.roundRect(w * 0.05, h * 0.075, w * 0.9, h * 0.028, h * 0.014); g.fill();
    // two MRZ-like hairlines at the bottom (no characters)
    g.fillStyle = 'rgba(182,226,255,0.32)';
    g.beginPath(); g.roundRect(w * 0.05, h * 0.86, w * 0.9, h * 0.011, h * 0.0055); g.fill();
    g.beginPath(); g.roundRect(w * 0.05, h * 0.9, w * 0.72, h * 0.011, h * 0.0055); g.fill();
    // a broad soft sheen
    const sg = g.createLinearGradient(0, 0, w, h);
    sg.addColorStop(0.0, 'rgba(255,255,255,0.07)'); sg.addColorStop(0.3, 'rgba(255,255,255,0.0)'); sg.addColorStop(0.42, 'rgba(255,255,255,0.05)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.0)');
    g.fillStyle = sg; g.fillRect(0, 0, w, h);
  });
  const faceGeo = new THREE.PlaneGeometry(cw - 0.03, ch - 0.03); faceGeo.translate(0, 0, zf);
  const face = new THREE.Mesh(faceGeo, patch(new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false, toneMapped: false }), 'face'));
  face.renderOrder = 64; face.userData.maskHide = true;
  card.add(cardMesh, cardRim, face);
  const U = (u) => -cw / 2 + cw * u, Vv = (v) => ch / 2 - ch * v; // (u, v) from the top-left -> card-local
  const rect = (u0, v0, u1, v1, z = zf + 0.0006) => { const gg = new THREE.PlaneGeometry(cw * (u1 - u0), ch * (v1 - v0)); gg.translate((U(u0) + U(u1)) / 2, (Vv(v0) + Vv(v1)) / 2, z); return gg; };
  // photo window: rounded frame, soft gradient, a neutral generic silhouette
  const photoTex = canvasTex([600, 800], (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, 'rgba(182,236,255,0.30)'); gr.addColorStop(1, 'rgba(110,170,255,0.12)');
    g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, w * 0.07); g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    g.fillStyle = 'rgba(200,236,255,0.30)';
    g.beginPath(); g.ellipse(w * 0.5, h * 0.4, w * 0.19, h * 0.155, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(w * 0.5, h * 1.02, w * 0.42, h * 0.37, 0, Math.PI, Math.PI * 2); g.fill();
    g.restore();
    g.lineWidth = 5; g.strokeStyle = 'rgba(182,236,255,0.75)'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, w * 0.07); g.stroke();
  });
  const photo = new THREE.Mesh(rect(0.05, 0.19, 0.3, 0.81), patch(new THREE.MeshBasicMaterial({ map: photoTex, transparent: true, depthWrite: false, toneMapped: false }), 'photo'));
  photo.renderOrder = 70; photo.userData.maskHide = true;
  card.add(photo);
  // chip-like square: a thin raised iridescent silver contact plate (generic, no logo)
  const chipTex = canvasTex([256, 200], (g, w, h) => {
    g.fillStyle = '#c9dcf2'; g.beginPath(); g.roundRect(0, 0, w, h, 26); g.fill();
    g.strokeStyle = 'rgba(40,70,120,0.55)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(w * 0.36, 0); g.lineTo(w * 0.36, h); g.moveTo(w * 0.64, 0); g.lineTo(w * 0.64, h);
    g.moveTo(0, h * 0.5); g.lineTo(w * 0.36, h * 0.5); g.moveTo(w * 0.64, h * 0.5); g.lineTo(w, h * 0.5);
    g.moveTo(0, h * 0.25); g.lineTo(w * 0.36, h * 0.25); g.moveTo(w * 0.64, h * 0.75); g.lineTo(w, h * 0.75); g.stroke();
    g.beginPath(); g.roundRect(w * 0.36, h * 0.3, w * 0.28, h * 0.4, 12); g.stroke();
  });
  const chipW = cw * 0.09, chipH = chipW * 0.78;
  const chipGeo = new RoundedBoxGeometry(chipW, chipH, 0.008, 3, 0.003); chipGeo.translate(U(0.36) + chipW / 2, Vv(0.22) - chipH / 2, cd / 2 + 0.002);
  const chip = new THREE.Mesh(chipGeo, patch(new THREE.MeshPhysicalMaterial({ map: chipTex, metalness: 0.25, roughness: 0.28, envMapIntensity: 1.2, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessMinimum: 250, iridescenceThicknessMaximum: 650, clearcoat: 1, clearcoatRoughness: 0.05 }), 'chip'));
  chip.renderOrder = 66;
  card.add(chip);
  // field bars: label stubs (dim) + values (brighter); no characters
  const fields = new THREE.Group();
  const rrShape = (x0, y0, w, h, r) => { const sh = new THREE.Shape(); sh.moveTo(x0 + r, y0); sh.lineTo(x0 + w - r, y0); sh.absarc(x0 + w - r, y0 + r, r, -Math.PI / 2, 0); sh.lineTo(x0 + w, y0 + h - r); sh.absarc(x0 + w - r, y0 + h - r, r, 0, Math.PI / 2); sh.lineTo(x0 + r, y0 + h); sh.absarc(x0 + r, y0 + h - r, r, Math.PI / 2, Math.PI); sh.lineTo(x0, y0 + r); sh.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5); return sh; };
  const bar = (u, v, len, th, col, op) => {
    const gg = new THREE.ShapeGeometry(rrShape(U(u), Vv(v) - th, cw * len, th, th / 2), 10); gg.translate(0, 0, zf + 0.0008);
    const m = new THREE.Mesh(gg, patch(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, toneMapped: false }), 'bar' + op));
    m.renderOrder = 71; m.userData.maskHide = true; fields.add(m);
  };
  [[0.44, 0.40], [0.58, 0.31], [0.72, 0.36]].forEach(([v, len], i) => {
    bar(0.36, v - 0.035, 0.09, 0.016, 0x8fc7ff, 0.5);
    bar(0.36, v + 0.012, len, i === 0 ? 0.034 : 0.028, 0xd8f2ff, i === 0 ? 0.92 : 0.72);
  });
  bar(0.5, 0.215, 0.2, 0.026, 0xd8f2ff, 0.8); bar(0.5, 0.29, 0.13, 0.016, 0x8fc7ff, 0.5); // next to the chip
  card.add(fields);
  // particles: fine cubes from the removed cells, drifting right / up / towards the camera
  const cand = [];
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    if (keep[j * gx + i]) continue;
    const x = ox + (i + 0.5) * cx, y = oy + (j + 0.5) * cy;
    const d = Math.max(0, x - thr[j]);
    const p = 0.75 * Math.exp(-d / 0.18) + 0.1;
    if (rnd() > p) continue;
    const drift = d * 0.5 + Math.pow(d, 1.5) * 0.7;
    const pos = V3(x + drift + (rnd() - 0.5) * 0.04, y + drift * (0.1 + (rnd() - 0.5) * 0.36), drift * (0.15 + rnd() * 0.45));
    const t = Math.min(1, d / 1.0);
    cand.push({ d, p: pos, s: Math.min(cx, cy) * (0.66 - 0.4 * t) * (0.8 + rnd() * 0.3), r: (0.2 + d) * 2.2, lit: rnd() < 0.22 + 0.45 * t });
  }
  // a few loose motes further out
  for (let k = 0; k < 26; k++) {
    const y = oy + rnd() * ch, base = thr[Math.min(gy - 1, Math.floor((y - oy) / cy))];
    const d = 0.7 + rnd() * 0.6, drift = d * 0.5 + Math.pow(d, 1.5) * 0.6;
    cand.push({ d, p: V3(base + d * 0.8 + drift * 0.5, y + drift * (0.12 + (rnd() - 0.5) * 0.36), drift * (0.2 + rnd() * 0.4)), s: cx * (0.18 + rnd() * 0.14), r: 3, lit: rnd() < 0.7 });
  }
  const maxN = Number(Q.get('maxn') ?? 190);
  while (cand.length > maxN) cand.splice(Math.floor(rnd() * cand.length), 1);
  console.log('cubes', cand.length);
  const cubeBase = new RoundedBoxGeometry(1, 1, 1, 2, 0.14);
  const darkMat = lacquer({ color: 0x10245e, rough: 0.12, irid: 0.8, envI: 1.5 }); darkMat.envMap = env;
  const litMat = new THREE.MeshPhysicalMaterial({ color: 0x8fd2ff, emissive: new THREE.Color(0x3aa6ff), emissiveIntensity: 0.9, roughness: 0.2, clearcoat: 1, envMapIntensity: 0.8 });
  const bands = [0.22, 0.55]; // cluster limits (distance from the break-up front)
  const clusters = [0, 1, 2].map(() => new THREE.Group());
  for (let c = 0; c < 3; c++) for (const lit of [false, true]) {
    const list = cand.filter((q) => (q.d < bands[0] ? 0 : q.d < bands[1] ? 1 : 2) === c && q.lit === lit);
    if (!list.length) continue;
    const geos = list.map((q) => {
      const gg = cubeBase.clone();
      const m4 = new THREE.Matrix4().compose(q.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(q.r * (rnd() - 0.5), q.r * (rnd() - 0.5), q.r * (rnd() - 0.5))), V3(q.s, q.s, q.s * 0.75));
      return gg.applyMatrix4(m4);
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos), lit ? litMat : darkMat);
    if (lit) mesh.userData.mask = { color: 0x3aa6ff, k: 0.5 };
    clusters[c].add(mesh);
  }
  clusters.forEach((g) => card.add(g));
  main.userData.parts = [['slab', [cardMesh, cardRim, face]], ['photo', photo], ['fields', fields], ['chip', chip],
    ['particles-1', clusters[0]], ['particles-2', clusters[1]], ['particles-3', clusters[2]]];
  const rotY = Number(Q.get('ry') ?? 30) * DEG;
  card.position.set(Number(Q.get('px') ?? -0.42), Number(Q.get('py') ?? 1.12), 0);
  card.rotation.order = 'YXZ';
  card.rotation.set(Number(Q.get('rx') ?? -10) * DEG, rotY, Number(Q.get('rz') ?? 3) * DEG);
  card.traverse((o) => { o.userData.noReflect = true; });
  main.add(card);
  softShadow(fl, card.position.x - 0.1, 0.1, rotY, cw * 0.62, 0.45, 0.6);
  return { main, floor: fl, cam: camera([Number(Q.get('cx') ?? 0.0), Number(Q.get('cy') ?? 1.95), Number(Q.get('cz') ?? 6.6)], [Number(Q.get('tx') ?? 0.0), 1.08, 0], Number(Q.get('fov') ?? 32)), bloom: Number(Q.get('bloom') ?? 0.5) };
};

// 3 — system limit, rider's-eye view: the JET's own stem display (the box at the handlebar centre) shows a small
//     glowing "20 km/h"; from it a few thin light lines project up to a floating dark-glass card that repeats the
//     reading large (thin iridescent edge, a fine arc gauge). The scooter is partly framed and fades at the bottom.
S[3] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 2.0, keyPos: [3, 8, 4], rimA: 1.8, rimAPos: [-6, 3, -4], rimB: 1.2, rimBPos: [-5, 2.5, 5], target: [-0.3, 1.0, 0], envI: 1.0 });
  spot(main, [1.5, 4, 2], [-0.2, 1.2, 0], 0xffffff, 12, 0.5, 0.9);
  const jet = makeJet({ kick: 88, lean: 0, envI: 1.1 }); // riding position: stand folded
  main.add(jet);
  const camPos = V3(Number(Q.get('cx') ?? 0.62), Number(Q.get('cy') ?? 1.68), Number(Q.get('cz') ?? 0.36));
  const tgt = V3(Number(Q.get('tx') ?? -0.4), Number(Q.get('ty') ?? 1.26), Number(Q.get('tz') ?? 0.0));
  const glowMat = (hex) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), toneMapped: false });
  const rrShape = (w, h, r) => { const s = new THREE.Shape(); const x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };

  // ---- the stem display: the rider-facing face of the box on the bar clamp (measured on jet-rig.glb: from
  //      x -0.134, y 1.141 up to x -0.156, y 1.217, z about +-0.04, normal tilted 16 deg up from +X) gets a dark
  //      glass screen with the readout
  const fUp = V3(-0.0218, 0.076, 0).normalize(), fN = V3(fUp.y, -fUp.x, 0), fX = V3().crossVectors(fUp, fN);
  const disp = new THREE.Group();
  disp.matrixAutoUpdate = false;
  disp.matrix.makeBasis(fX, fUp, fN).setPosition(V3(-0.1462, 1.184, 0).addScaledVector(fN, 0.0009));
  const sw = 0.07, shh = 0.058;
  const screen = new THREE.Mesh(new THREE.ShapeGeometry(rrShape(sw, shh, 0.007), 12), new THREE.MeshPhysicalMaterial({ color: 0x050b1c, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.9 }));
  const dn = new THREE.Mesh(textGeometry('20', 0.025), glowMat(0x9fe6ff)); dn.position.set(0, -0.004, 0.0006); dn.userData.mask = { color: 0x4cb8ff, k: 0.55 };
  const du = new THREE.Mesh(textGeometry('km/h', 0.0072), glowMat(0x6fc6ff)); du.position.set(0, -0.0175, 0.0006); du.userData.mask = { color: 0x4cb8ff, k: 0.3 };
  const dline = new THREE.Mesh(new THREE.PlaneGeometry(sw - 0.026, 0.0013), glowMat(0x63c9ff)); dline.position.set(0, 0.0255 - 0.004, 0.0006); dline.userData.mask = { color: 0x4cb8ff, k: 0.4 };
  disp.add(screen, dn, du, dline);
  jet.add(disp);

  // ---- the floating card
  const holo = new THREE.Group();
  const pw = 0.6, ph = 0.38, pd = 0.016, RR = 0.05, pb = 0.0035;
  const pgeo = new THREE.ExtrudeGeometry(rrShape(pw, ph, RR), { depth: pd - 2 * pb, bevelEnabled: true, bevelThickness: pb, bevelSize: pb, bevelSegments: 5, curveSegments: 32 });
  pgeo.translate(0, 0, -(pd - 2 * pb) / 2);
  toCreasedNormals(pgeo, 40 * DEG);
  const glass = new THREE.Mesh(pgeo, new THREE.MeshPhysicalMaterial({
    color: 0x0b1a40, roughness: 0.05, metalness: 0, transparent: true, opacity: Number(Q.get('op') ?? 0.9), envMapIntensity: 0.4, envMap: makeStudioEnv(), envMapRotation: new THREE.Euler(0, Number(Q.get('er') ?? 70) * DEG, 0),
    clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.5, iridescenceIOR: 1.4, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 700,
  }));
  glass.renderOrder = 60;
  glass.material.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vLoc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLoc = position;');
    sh.fragmentShader = 'varying vec3 vLoc;\n' + THIN_FILM_GLSL + sh.fragmentShader.replace('void main() {', `
      float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        float dEdge = sdRR(vLoc.xy, vec2(${(pw / 2).toFixed(4)}, ${(ph / 2).toFixed(4)}), ${RR.toFixed(4)});`).replace('#include <dithering_fragment>', `#include <dithering_fragment>
        // inner gradient (a little lighter low, where the light comes in from the display) + thin iridescent edge
        float yy = vLoc.y / ${ph.toFixed(4)} + 0.5;
        gl_FragColor.rgb += vec3(0.10, 0.30, 0.60) * 0.16 * (1.0 - yy) + vec3(0.10, 0.22, 0.45) * 0.06 * yy;
        float e = exp(-pow((dEdge + 0.0035) / 0.0016, 2.0));
        vec3 tf = thinFilm(vLoc.x * 1.1 + vLoc.y * 1.6 + 0.1);
        gl_FragColor.rgb += tf * e * 0.95;
        gl_FragColor.a = max(gl_FragColor.a, e * 0.9);
        // one soft diagonal reflection band + a hairline
        float s = vLoc.x * 0.55 + vLoc.y;
        gl_FragColor.rgb += vec3(0.85, 0.92, 1.0) * (exp(-pow((s - 0.12) / 0.05, 2.0)) * 0.06 + exp(-pow((s - 0.2) / 0.003, 2.0)) * 0.12) * step(0.0, vLoc.z);`);
  };
  glass.material.customProgramCacheKey = () => 'speed-glass';
  glass.userData.mask = { color: 0, k: 0 };
  // fine arc gauge behind the number: thin track, a lit segment up to the limit, a few ticks
  const zf = pd / 2 + 0.0008;
  const gauge = new THREE.Group();
  const gR = 0.158, gC = V2(0, -0.035), a0 = 200 * DEG, a1 = -20 * DEG, aLim = Number(Q.get('alim') ?? 0.42);
  const arc = (r0, r1, from, to, mat, z) => { const g = new THREE.RingGeometry(r0, r1, 96, 1, to, from - to); const m = new THREE.Mesh(g, mat); m.position.set(gC.x, gC.y, z); return m; };
  const track = arc(gR - 0.0015, gR + 0.0015, a0, a1, new THREE.MeshBasicMaterial({ color: 0x6a9fe6, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false }), zf);
  const lit = arc(gR - 0.0028, gR + 0.0028, a0, a0 + (a1 - a0) * aLim, glowMat(0x63c9ff), zf + 0.0002); lit.userData.mask = { color: 0x3aa6ff, k: 0.45 };
  const tip = new THREE.Mesh(new THREE.CircleGeometry(0.0062, 24), glowMat(0xe8fbff)); const at = a0 + (a1 - a0) * aLim;
  tip.position.set(gC.x + Math.cos(at) * gR, gC.y + Math.sin(at) * gR, zf + 0.0004); tip.userData.mask = { color: 0x63c9ff, k: 0.8 };
  gauge.add(track, lit, tip);
  for (let k = 0; k <= 10; k++) {
    const a = a0 + (a1 - a0) * k / 10, long = k % 5 === 0;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(long ? 0.014 : 0.008, 0.0018), new THREE.MeshBasicMaterial({ color: k / 10 <= aLim + 1e-3 ? 0x8fd8ff : 0x4f86cf, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false }));
    t.position.set(gC.x + Math.cos(a) * (gR - 0.016), gC.y + Math.sin(a) * (gR - 0.016), zf); t.rotation.z = a; gauge.add(t);
  }
  gauge.traverse((o) => { if (o.isMesh && !o.userData.mask) o.userData.maskHide = true; });
  const n20 = new THREE.Mesh(textGeometry('20', 0.15), glowMat(0xf3fbff));
  n20.position.set(0, -0.075, zf + 0.0006); n20.userData.mask = { color: 0x4ca8ff, k: 0.38 };
  const unit = new THREE.Mesh(textGeometry('km/h', 0.034), glowMat(0x9cd8ff));
  unit.position.set(0, -0.135, zf + 0.0006); unit.userData.mask = { color: 0x4ca8ff, k: 0.2 };
  holo.add(glass, gauge, n20, unit);
  holo.position.set(Number(Q.get('hx') ?? -0.31), Number(Q.get('hy') ?? 1.43), Number(Q.get('hz') ?? 0));
  holo.scale.setScalar(Number(Q.get('hs') ?? 0.8));
  holo.lookAt(camPos);
  holo.rotateX(Number(Q.get('hp') ?? -12) * DEG);
  holo.rotateY(Number(Q.get('hr') ?? 6) * DEG);
  main.add(holo);

  // ---- projection: thin light lines from the screen's corners to the card's lower corners + a faint beam
  main.updateMatrixWorld(true);
  const sc = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => V3(sx * (sw / 2 - 0.006), sy * (shh / 2 - 0.006), 0.002).applyMatrix4(disp.matrixWorld));
  const cc = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => V3(sx * (pw / 2 - 0.035), sy * (ph / 2 - 0.004), -pd / 2).applyMatrix4(holo.matrixWorld));
  const lineMat = new THREE.ShaderMaterial({
    uniforms: { uC: { value: raw(0x63c9ff) }, uK: { value: Number(Q.get('lk') ?? 0.9) } },
    vertexShader: 'varying float vT; void main(){ vT = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uC; uniform float uK; varying float vT;
      void main(){ float a = uK * (0.25 + 0.75 * (1.0 - smoothstep(0.0, 1.0, vT))) * smoothstep(0.0, 0.04, vT) * (1.0 - smoothstep(0.93, 1.0, vT));
        gl_FragColor = vec4(mix(uC, vec3(0.9, 0.98, 1.0), 0.35) * a, 1.0); }`,
    ...LIGHT_BLEND,
  });
  const lines = new THREE.Group();
  const rod = (A, B, r) => {
    const d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(r, r, L, 8, 1, true); g.translate(0, L / 2, 0); // uv.y 0 at A
    const m = new THREE.Mesh(g, lineMat); m.position.copy(A); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
    m.userData.mask = { color: 0x3aa6ff, k: 0.35 };
    return m;
  };
  // two rays leave the screen's upper corners for the card's lower corners, two fainter ones its lower corners
  // (they meet the card's lower edge a little further in); a faint beam fills the volume between them
  const ce = [cc[0], cc[1], V3().lerpVectors(cc[0], cc[1], 0.75), V3().lerpVectors(cc[1], cc[0], 0.75)];
  // screen corner k -> card point: lower-left -> inner left, lower-right -> inner right, upper-right -> right, upper-left -> left
  const pairs = [[0, ce[3]], [1, ce[2]], [2, ce[1]], [3, ce[0]]];
  for (const [k, P] of pairs) lines.add(rod(sc[k], P, k >= 2 ? 0.0011 : 0.0008));
  const beamGeo = new THREE.BufferGeometry();
  const bp = [], buv = [];
  const ends = pairs.map(([, P]) => P);
  for (let k = 0; k < 4; k++) { const a = sc[k], b = sc[(k + 1) % 4], c = ends[(k + 1) % 4], d = ends[k]; bp.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray()); buv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); }
  beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); beamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2));
  const beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({
    uniforms: { uC: { value: raw(0x4ca8ff) }, uK: { value: Number(Q.get('bk') ?? 0.1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uC; uniform float uK; varying vec2 vUv;
      void main(){ float a = uK * (1.0 - 0.7 * vUv.y) * smoothstep(0.0, 0.08, vUv.y); gl_FragColor = vec4(uC * a, 1.0); }`,
    ...LIGHT_BLEND, side: THREE.DoubleSide,
  }));
  beam.userData.maskHide = true; beam.userData.partSoft = true;
  lines.add(beam);
  main.add(lines);
  [holo, lines, disp].forEach((g) => g.traverse((o) => { o.userData.noReflect = true; }));
  main.userData.parts = [['scooter', jet], ['display', disp], ['projection', lines], ['panel', [glass, gauge]], ['20', n20], ['km/h', unit]];
  fl.add(makeFloor({ radius: 2.2, center: [-0.3, 0], stretch: [1.25, 1.0], reflK: 0.0 }));
  jetShadows(fl, 0, 0, 0, 1);
  return { main, floor: fl, cam: camera(camPos.toArray(), tgt.toArray(), Number(Q.get('fov') ?? 40)), bloom: Number(Q.get('bloom') ?? 0.5), vignette: { bottom: Number(Q.get('vb') ?? 0.22) } };
};

// 4 — one person per scooter: a refined faceless display mannequin (mannequin.py: SDF + marching cubes, fashion
//     proportions, same glossy navy lacquer as the hero bust) leaning lightly towards one JET (kickstand down), weight on
//     the far leg, left hand resting on the near grip, right arm relaxed.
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
  return { main, floor: fl, cam: camera([Number(Q.get('cx') ?? -0.33), Number(Q.get('cy') ?? 1.45), Number(Q.get('cz') ?? 4.3)], [Number(Q.get('tx') ?? -0.33), Number(Q.get('ty') ?? 0.84), Number(Q.get('tz') ?? -0.2)], Number(Q.get('fov') ?? 30)), bloom: 0.0 };
};

// 5 — drinks (left, on a small dark glass plinth: a long-neck beer bottle in amber glass and a short rocks glass of
//     amber whisky with two ice cubes; amber only in the drinks and the beer glass, a plain label band with no text) | a thin vertical line of cyan light |
//     the JET (hero, right), parked on its kickstand.
S[5] = () => {
  const main = new THREE.Scene(); const fl = new THREE.Scene();
  addLights(main, { key: 1.9, keyPos: [3, 7, 6], rimA: 2.8, rimAPos: [5, 3.5, -5], rimB: 1.0, rimBPos: [-6, 3, -4], target: [0.7, 0.7, 0] });
  spot(main, [1.2, 6, 3.5], [0.55, 0.5, 0], 0xffffff, 55, 0.3, 0.8);
  const yaw = -152 * DEG;
  const jet = makeJet({ kick: 0, lean: 'auto', envI: 1.2 });
  jet.rotation.order = 'YXZ'; jet.position.set(0.55, 0, 0); jet.rotation.y = yaw;
  main.add(jet);
  const env = makeStudioEnv({ keyK: 6.0, rimK: 4.0, violetK: 1.2, topK: 3.0, fillK: 0.3, bot: 0x161b2a, mid: 0x060810, top: 0x10141f });
  const px = Number(Q.get('px') ?? -1.32), pz = 0.12;
  // ---- plinth: a small dark navy glass block with a thin cyan top edge
  const K = Number(Q.get('dk') ?? 1.4); // drinks group scale (stylised, larger than life so they read at page size)
  const plH = Number(Q.get('plh') ?? 0.1) * K, plR = 0.3 * K, plW = plR * 2, plD = plR * 2, cr = 0.022 * K;
  const plProf = [V2(0, 0)];
  for (let i = 0; i <= 8; i++) { const a_ = -Math.PI / 2 + (i / 8) * Math.PI / 2; plProf.push(V2(plR - cr + Math.cos(a_) * cr, cr + Math.sin(a_) * cr)); }
  for (let i = 0; i <= 8; i++) { const a_ = (i / 8) * Math.PI / 2; plProf.push(V2(plR - cr + Math.cos(a_) * cr, plH - cr + Math.sin(a_) * cr)); }
  plProf.push(V2(0, plH));
  const plGeo = new THREE.LatheGeometry(plProf, 128); plGeo.translate(0, -plH / 2, 0);
  const plinth = new THREE.Group();
  const plBody = new THREE.Mesh(plGeo, glassBody({ face: 0x13243b, edge: 0x050b18, a0: 0.9, a1: 0.99, pow: 1.3, top: 0.0 })); plBody.renderOrder = 2;
  const plSpec = new THREE.Mesh(plGeo, glassSpec({ envI: 1.6, irid: 0.5 })); plSpec.material.envMap = env; plSpec.renderOrder = 3;
  plSpec.material.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vObj; varying vec3 vObjN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj = position; vObjN = normal;');
    sh.fragmentShader = 'varying vec3 vObj; varying vec3 vObjN;\n' + THIN_FILM_GLSL + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec3 on = normalize(vObjN);
      float edge = exp(-pow((on.y - 0.62) / 0.14, 2.0)) * step(${(plH / 2 - cr).toFixed(4)}, vObj.y);
      gl_FragColor.rgb += mix(vec3(0.45, 0.85, 1.0), thinFilm(vObj.x * 1.2 + vObj.z * 0.8), 0.4) * edge * 0.75;`);
  };
  plSpec.material.customProgramCacheKey = () => 'plinth5';
  plBody.userData.maskHide = true;
  plinth.add(plBody, plSpec);
  plinth.position.set(px, plH / 2, pz); plinth.rotation.y = Number(Q.get('pry') ?? 18) * DEG;
  main.add(plinth);
  const top = plH;
  // ---- liquid material: amber, deeper at the edges, a soft inner glow
  const amber = (o = {}) => glassBody({ face: o.face ?? 0xf0a640, edge: o.edge ?? 0x7a3608, glow: 0xffc070, a0: o.a0 ?? 0.72, a1: o.a1 ?? 0.97, pow: 1.4, glowK: o.glowK ?? 0.0, glowY: o.glowY ?? [0, 1] });
  // ---- long-neck beer bottle: translucent amber-brown glass (light shows through), beer up into the neck, a plain
  //      label band (no text), a navy crown cap with a fluted skirt
  const S_ = Number(Q.get('bs') ?? 1.0) * K;
  const bprof = [[0.0, 0.0], [0.06, 0.0], [0.068, 0.006], [0.071, 0.024], [0.071, 0.33], [0.0695, 0.352], [0.065, 0.378], [0.057, 0.405],
    [0.047, 0.432], [0.038, 0.46], [0.0315, 0.49], [0.0285, 0.52], [0.027, 0.56], [0.0268, 0.598], [0.0292, 0.604], [0.0298, 0.612], [0.0292, 0.618], [0.027, 0.621]];
  const bGeo = new THREE.LatheGeometry(bprof.map(([r, y]) => V2(r * S_, y * S_)), 96);
  const bottle = new THREE.Group();
  const fillY = 0.53; // beer level (in the neck)
  const iprof = [[0, 0.012]];
  for (const [r, y] of bprof) if (y > 0.012 && y < fillY) iprof.push([Math.max(r - 0.0045, 0.001), y]);
  iprof.push([0.0225, fillY], [0, fillY]);
  const beerGeo = new THREE.LatheGeometry(iprof.map(([r, y]) => V2(r * S_, y * S_)), 64);
  const beer = new THREE.Mesh(beerGeo, amber({ face: 0xe39a34, edge: 0x5a2306, a0: 0.5, a1: 0.95, glowK: 0.0 })); beer.renderOrder = 4;
  const bBack = new THREE.Mesh(bGeo, glassBody({ face: 0x8a4a14, edge: 0x2a1204, a0: 0.18, a1: 0.6, pow: 1.4, side: THREE.BackSide })); bBack.renderOrder = 3;
  const bBody = new THREE.Mesh(bGeo, glassBody({ face: 0xa8581a, edge: 0x260e02, glow: 0xffa848, a0: Number(Q.get('ba0') ?? 0.34), a1: 0.97, pow: 1.15, glowK: Number(Q.get('bglow') ?? 0.16), glowY: [0.05 * S_, 0.45 * S_] })); bBody.renderOrder = 5;
  const bSpec = new THREE.Mesh(bGeo, glassSpec({ envI: 2.0, irid: 0.2 })); bSpec.material.envMap = env; bSpec.renderOrder = 6;
  // the classic bottle read: two crisp vertical highlight streaks (view-space normal), one broad soft one
  bSpec.material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec3 vn = normalize(vNormal);
      float st = exp(-pow((vn.x + 0.5) / 0.045, 2.0)) * 0.85 + exp(-pow((vn.x - 0.72) / 0.03, 2.0)) * 0.4 + exp(-pow((vn.x + 0.2) / 0.16, 2.0)) * 0.06;
      gl_FragColor.rgb += vec3(1.0, 0.97, 0.92) * st * smoothstep(0.0, 0.3, vn.z);`);
  };
  bSpec.material.customProgramCacheKey = () => 'bottle5';
  // label band: plain paper white with a navy band and a cyan hairline (no text, no mark)
  const lc = document.createElement('canvas'); lc.width = 512; lc.height = 128;
  const lg = lc.getContext('2d');
  lg.fillStyle = '#eef1f7'; lg.fillRect(0, 0, 512, 128);
  lg.fillStyle = '#13243b'; lg.fillRect(0, 0, 512, 22); lg.fillRect(0, 106, 512, 22);
  lg.fillStyle = '#4ca8ff'; lg.fillRect(0, 26, 512, 3); lg.fillRect(0, 99, 512, 3);
  const lTex = new THREE.CanvasTexture(lc); lTex.colorSpace = THREE.SRGBColorSpace; lTex.anisotropy = 8;
  const labelR = 0.0718 * S_, labelH = 0.14 * S_;
  const label = new THREE.Mesh(new THREE.CylinderGeometry(labelR, labelR, labelH, 96, 1, true),
    new THREE.MeshPhysicalMaterial({ map: lTex, emissiveMap: lTex, emissive: 0xffffff, emissiveIntensity: 0.38, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.12, envMapIntensity: 1.2 }));
  label.material.envMap = env; label.position.y = 0.19 * S_;
  const neckL = new THREE.Mesh(new THREE.CylinderGeometry(0.0282 * S_, 0.0296 * S_, 0.05 * S_, 64, 1, true), lacquer({ color: 0x13243b, rough: 0.3, irid: 0.5, envI: 1.3 }));
  neckL.material.envMap = env; neckL.position.y = 0.505 * S_;
  // crown cap: navy lacquer metal, fluted skirt
  const capGeo = new THREE.CylinderGeometry(0.0292 * S_, 0.0312 * S_, 0.02 * S_, 96, 1);
  { const pa = capGeo.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), a_ = Math.atan2(z, x), r = Math.hypot(x, z); if (r > 0.01 * S_) { const k = 1 + 0.035 * Math.cos(a_ * 21); pa.setX(i, x * k); pa.setZ(i, z * k); } } capGeo.computeVertexNormals(); }
  const cap = new THREE.Mesh(capGeo, lacquer({ color: 0x1a2c55, rough: 0.22, irid: 0.4, metal: 0.7, envI: 1.6 }));
  cap.material.envMap = env; cap.position.y = 0.628 * S_;
  [beer, bBack, bBody, bSpec].forEach((m) => { m.userData.maskHide = true; });
  bottle.add(bBack, beer, bBody, label, neckL, bSpec, cap);
  bottle.position.set(px - 0.11 * K, top, pz - 0.06 * K);
  main.add(bottle);
  // ---- rocks glass: thick base, amber whisky, two ice cubes
  const gS = Number(Q.get('gs') ?? 1.0) * K;
  const gprof = [[0.0, 0.0], [0.1, 0.0], [0.106, 0.006], [0.112, 0.19], [0.113, 0.197], [0.109, 0.199], [0.105, 0.192], [0.1, 0.046], [0.0, 0.04]];
  const gGeo = new THREE.LatheGeometry(gprof.map(([r, y]) => V2(r * gS, y * gS)), 128);
  const glassG = new THREE.Group();
  const gBody = new THREE.Mesh(gGeo, glassBody({ face: 0xe8f3ff, edge: 0x2c4a78, a0: 0.04, a1: 0.6, pow: 2.2 })); gBody.renderOrder = 12;
  const gSpec = new THREE.Mesh(gGeo, glassSpec({ envI: 1.4, irid: 0.25 })); gSpec.material.envMap = env; gSpec.renderOrder = 13;
  gSpec.material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec3 vn = normalize(vNormal);
      float st = exp(-pow((vn.x + 0.55) / 0.05, 2.0)) * 0.55 + exp(-pow((vn.x - 0.75) / 0.035, 2.0)) * 0.3;
      gl_FragColor.rgb += vec3(0.95, 0.98, 1.0) * st * smoothstep(0.0, 0.3, vn.z);`);
  };
  gSpec.material.customProgramCacheKey = () => 'rocks5';
  const lvl = Number(Q.get('lvl') ?? 0.118);
  const wGeo = new THREE.CylinderGeometry(0.0985 * gS, 0.0965 * gS, (lvl - 0.046) * gS, 96); wGeo.translate(0, (0.046 + (lvl - 0.046) / 2) * gS, 0);
  const whisky = new THREE.Mesh(wGeo, amber({ face: 0xe8952c, edge: 0x6a2a05, a0: 0.88, a1: 0.98, glowK: 0.0 })); whisky.renderOrder = 8;
  const wTop = new THREE.Mesh(new THREE.CircleGeometry(0.0985 * gS, 96), new THREE.MeshPhysicalMaterial({ color: 0x9a5414, roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false, envMapIntensity: 1.6, clearcoat: 1 }));
  wTop.material.envMap = env; wTop.rotation.x = -Math.PI / 2; wTop.position.y = lvl * gS; wTop.renderOrder = 9;
  // a highlight on the liquid: bright meniscus arc on the far rim + a soft glint on the surface (additive light)
  const glintM = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv;
      void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p);
        float rim = exp(-pow((r - 0.965) / 0.03, 2.0)) * smoothstep(0.1, 0.9, p.y);
        float gl = exp(-(pow((p.x + 0.25) / 0.3, 2.0) + pow((p.y - 0.42) / 0.12, 2.0)));
        vec3 c = vec3(1.0, 0.86, 0.6) * rim * 0.9 + vec3(1.0, 0.95, 0.85) * gl * 0.55;
        gl_FragColor = vec4(c * step(r, 1.0), 1.0); }`,
    ...LIGHT_BLEND,
  });
  const glint = new THREE.Mesh(new THREE.CircleGeometry(0.0985 * gS, 96), glintM);
  glint.rotation.x = -Math.PI / 2; glint.position.y = lvl * gS + 0.0005; glint.renderOrder = 9.5;
  const iceGeo = new RoundedBoxGeometry(0.07 * gS, 0.066 * gS, 0.07 * gS, 4, 0.012 * gS);
  const ice = new THREE.Group();
  [[-0.028, lvl + 0.012, 0.018, 0.3, 0.5, 0.15], [0.034, lvl + 0.004, -0.022, -0.2, -0.35, 0.25]].forEach(([x, y, z, rx, ry, rz]) => {
    const g = new THREE.Group();
    const ib = new THREE.Mesh(iceGeo, glassBody({ face: 0xf4fbff, edge: 0x7c9cc8, a0: 0.45, a1: 0.9, pow: 1.5 })); ib.renderOrder = 10;
    const is = new THREE.Mesh(iceGeo, glassSpec({ envI: 1.2, irid: 0.15, rough: 0.12 })); is.material.envMap = env; is.renderOrder = 11;
    ib.userData.maskHide = true; g.add(ib, is); g.position.set(x * gS, y * gS, z * gS); g.rotation.set(rx, ry, rz); ice.add(g);
  });
  [gBody, whisky, wTop].forEach((m) => { m.userData.maskHide = true; });
  glassG.add(whisky, wTop, glint, ice, gBody, gSpec);
  glassG.position.set(px + 0.1 * K, top, pz + 0.07 * K);
  main.add(glassG);
  // ---- separation: a thin vertical line of light
  // placed exactly midway (on screen) between the plinth's right edge and the scooter's nearest point
  const cam5 = camera([Number(Q.get('cx') ?? -0.2), Number(Q.get('cy') ?? 1.4), Number(Q.get('cz') ?? 4.6)], [Number(Q.get('tx') ?? -0.36), Number(Q.get('ty') ?? 0.58), 0], 30);
  cam5.updateMatrixWorld(true); cam5.updateProjectionMatrix(); main.updateMatrixWorld(true);
  const ndcX = (obj, pick) => {
    let best = pick === 'max' ? -1e9 : 1e9; const v = V3();
    obj.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const pa = o.geometry.attributes.position;
      for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld).project(cam5); best = pick === 'max' ? Math.max(best, v.x) : Math.min(best, v.x); }
    });
    return best;
  };
  const xm = (ndcX(plinth, 'max') + ndcX(jet, 'min')) / 2;
  const lz = 0.05, lyMid = 0.75;
  const ray = V3(xm, V3(-0.36, lyMid, lz).project(cam5).y, 0.5).unproject(cam5).sub(cam5.position).normalize();
  const tz = (lz - cam5.position.z) / ray.z;
  const lx = Number(Q.get('lx') ?? (cam5.position.x + ray.x * tz));
  console.log('rule05 line x', lx.toFixed(4), 'ndc', xm.toFixed(4));
  // separation: a thin, quiet vertical line of light, fading out at both ends (no bloom, no floor glow, no reflection)
  const lineM = new THREE.ShaderMaterial({
    uniforms: { uC: { value: raw(0x4ca8ff) }, uK: { value: Number(Q.get('lk') ?? 0.5) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uC; uniform float uK; varying vec2 vUv;
      void main(){ float x = abs(vUv.x - 0.5) * 2.0; float core = exp(-x*x*9000.0); float halo = exp(-x*x*220.0) * 0.07;
        float v = smoothstep(0.03, 0.32, vUv.y) * (1.0 - smoothstep(0.58, 0.96, vUv.y));
        float a = clamp((core + halo) * v * uK, 0.0, 1.0);
        vec3 c = mix(uC, vec3(0.85, 0.95, 1.0), core * 0.35);
        gl_FragColor = vec4(c * a, a); }`,
    ...PREMUL_BLEND, side: THREE.DoubleSide,
  });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 2.0), lineM);
  line.position.set(lx, 1.0, lz); line.userData.maskHide = true; line.userData.partSoft = true; line.userData.noReflect = true; // wide quad: owns only pixels nothing else claims
  main.add(line);
  main.userData.parts = [['plinth', plinth], ['bottle', bottle], ['glass', glassG], ['light-line', line], ['scooter', jet]];
  fl.add(makeFloor({ radius: 2.4, center: [-0.3, 0], stretch: [1.4, 0.7], reflK: 0.3 }));
  jetShadows(fl, 0.55, 0, yaw, 1);
  const sh = new THREE.Group(); sh.position.set(px, 0, pz); sh.rotation.y = plinth.rotation.y;
  sh.add(place(contactShadow(plW * 1.45, plD * 1.0, 0.45), 0, 0.001, 0), place(contactShadow(plW * 1.12, plD * 0.75, 0.6), 0, 0.0012, 0));
  fl.add(sh);
  return { main, floor: fl, cam: cam5, bloom: 0.8 };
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
