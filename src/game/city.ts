import * as T from 'three';
import { seeded } from './engine';

export const LANE_WIDTH = 3.18;
export const ROAD_WIDTH = 11.0;
const BLOCK = 132;
const SEGMENTS = 3;
const STAGES = [
  { at: 0, zenith: '#45688e', horizon: '#ffb786', fog: '#d0a69d', light: '#ffcc9e', ground: '#776c7d', sun: [-67, 14, -152], intensity: 2.15, fill: 1.36, night: .12 },
  { at: 27, zenith: '#4394cd', horizon: '#dcf3fb', fog: '#b5d3de', light: '#fff1db', ground: '#87999d', sun: [-49, 81, -155], intensity: 3.0, fill: 1.85, night: 0 },
  { at: 54, zenith: '#6678b4', horizon: '#ffc797', fog: '#d8a9a3', light: '#ffc38a', ground: '#8a6d7d', sun: [46, 39, -156], intensity: 2.55, fill: 1.38, night: .10 },
  { at: 82, zenith: '#303b74', horizon: '#fa946d', fog: '#7d7695', light: '#ff9d64', ground: '#5c4e70', sun: [67, 5, -156], intensity: 1.75, fill: .98, night: .52 },
  { at: 106, zenith: '#071329', horizon: '#273f65', fog: '#263b57', light: '#a4caff', ground: '#414d66', sun: [72, -35, -158], intensity: .83, fill: .72, night: 1 },
  { at: 128, zenith: '#071329', horizon: '#273f65', fog: '#263b57', light: '#a4caff', ground: '#414d66', sun: [-68, -28, -152], intensity: .83, fill: .72, night: 1 },
  { at: 150, zenith: '#45688e', horizon: '#ffb786', fog: '#d0a69d', light: '#ffcc9e', ground: '#776c7d', sun: [-67, 14, -152], intensity: 2.15, fill: 1.36, night: .12 },
].map(stage => ({
  ...stage,
  zenith: new T.Color(stage.zenith), horizon: new T.Color(stage.horizon), fog: new T.Color(stage.fog),
  light: new T.Color(stage.light), ground: new T.Color(stage.ground), sun: new T.Vector3(...stage.sun),
}));
type Form = 'box' | 'leaves' | 'trunk';
type Instance = { x: number; y: number; z: number; w: number; h: number; d: number; color?: string; yaw?: number };

function texture(size: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function asphalt() {
  return texture(512, ctx => {
    const rng = seeded(77);
    ctx.fillStyle = '#83888c';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 28000; i++) {
      const gray = Math.floor(70 + rng() * 115);
      ctx.fillStyle = 'rgba(' + gray + ',' + gray + ',' + gray + ',.27)';
      const x = rng() * 512, y = rng() * 512, size = .6 + rng() * 2.1;
      ctx.fillRect(x, y, size, size * .62);
    }
    for (let i = 0; i < 95; i++) {
      const x = rng() * 512, y = rng() * 512;
      ctx.strokeStyle = 'rgba(45,49,54,.12)';
      ctx.beginPath();ctx.moveTo(x, y);ctx.lineTo(x + rng() * 12, y + rng() * 5);ctx.stroke();
    }
  });
}

function lightFalloff() {
  return texture(64, ctx => {
    const ramp = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    ramp.addColorStop(0, 'rgba(255,181,91,.88)');
    ramp.addColorStop(.28, 'rgba(255,171,74,.42)');
    ramp.addColorStop(1, 'rgba(255,143,65,0)');
    ctx.fillStyle = ramp;ctx.fillRect(0, 0, 64, 64);
  });
}

function facadeTexture() {
  return texture(256, ctx => {
    const rng = seeded(811);
    ctx.fillStyle = '#c9c7c4';ctx.fillRect(0,0,256,256);
    for (let i=0;i<7200;i++) {
      ctx.fillStyle = i%3 ? 'rgba(255,252,241,.08)' : 'rgba(55,45,37,.12)';
      ctx.fillRect(rng()*256,rng()*256,1+rng()*2,1+rng()*3);
    }
    for (let y=32;y<256;y+=32) {
      ctx.fillStyle='rgba(46,39,31,.09)';ctx.fillRect(0,y,256,1);
      ctx.fillStyle='rgba(255,254,249,.22)';ctx.fillRect(0,y+1,256,1);
    }
  });
}

function foliage() {
  const geometry = new T.IcosahedronGeometry(1, 2);
  const vertices=geometry.attributes.position;
  for (let i=0;i<vertices.count;i++) {
    const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i);
    const scale=1+.15*Math.sin(x*11+z*7)*Math.cos(y*9-z*10)+.11*Math.sin(x*17+y*13+z*11);
    vertices.setXYZ(i,x*scale,y*scale,z*scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

const skyVertex = `
varying vec3 direction;
void main() {
  direction = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const skyFragment = `
varying vec3 direction;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 sunDir;
uniform float night;
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(fract(sin(dot(i, vec2(127.1,311.7)))*43758.5453),
                 fract(sin(dot(i+vec2(1.,0.),vec2(127.1,311.7)))*43758.5453), f.x),
             mix(fract(sin(dot(i+vec2(0.,1.),vec2(127.1,311.7)))*43758.5453),
                 fract(sin(dot(i+1.,vec2(127.1,311.7)))*43758.5453), f.x), f.y);
}
void main() {
  vec3 dir = normalize(direction);
  float height = max(0., dir.y);
  vec3 color = mix(horizon, zenith, smoothstep(0., .67, height));
  vec2 p = dir.xz / (height + .19) * 3.6;
  float cloud = smoothstep(.55,.83,noise(p)*.62+noise(p*2.27)*.26+noise(p*5.1)*.12);
  cloud *= smoothstep(.02,.09,height)*(1.-smoothstep(.45,.8,height))*(1.-night*.84);
  float sun = max(0.,dot(dir,sunDir));
  float sunshine = (1.-night) * smoothstep(-.09,.04,sunDir.y);
  color = mix(color, mix(horizon, vec3(.92,.89,.88), .77), cloud*.50);
  color += vec3(1.,.58,.29)*(pow(sun,30.)*.20+smoothstep(.9990,.9998,sun)*1.35)*sunshine;
  vec2 stars = vec2(atan(dir.x,-dir.z), dir.y)*480.;
  float point = 1.-smoothstep(.03,.24,length(fract(stars)-.5));
  color += vec3(.69,.84,1.)*point*step(.993,noise(floor(stars)))*night*smoothstep(.12,.42,height)*1.1;
  gl_FragColor = vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class FlowCity {
  private readonly geometries = {
    box: new T.BoxGeometry(1, 1, 1),
    leaves: foliage(),
    trunk: new T.CylinderGeometry(.69, 1, 1, 7),
  };
  private readonly mats = new Set<T.Material>();
  private readonly textures = new Set<T.Texture>();
  private readonly roadTexture = asphalt();
  private readonly lightTexture = lightFalloff();
  private readonly facadeMap = facadeTexture();
  private readonly glowGeometry = new T.PlaneGeometry(1, 1);
  private readonly skyGeometry = new T.SphereGeometry(252, 32, 20);
  private readonly skyMaterial: T.ShaderMaterial;
  private readonly sky: T.Mesh;
  private readonly sections: T.Group[] = [];
  private readonly lamps: T.MeshBasicMaterial;
  private readonly lampGlass: T.MeshStandardMaterial;
  private readonly windows: T.MeshStandardMaterial;
  private readonly litWindows: T.MeshStandardMaterial;
  private readonly storefront: T.MeshStandardMaterial;
  private readonly sunDirection = new T.Vector3();

  constructor(private scene: T.Scene, private sun: T.DirectionalLight, private ambient: T.HemisphereLight) {
    this.textures.add(this.roadTexture);this.textures.add(this.lightTexture);this.textures.add(this.facadeMap);
    this.roadTexture.wrapS = this.roadTexture.wrapT = T.RepeatWrapping;
    this.roadTexture.repeat.set(2.6, 26.4);
    this.roadTexture.anisotropy = 4;
    this.windows = this.surface({ color: '#9fb5c5', metalness: .38, roughness: .27, emissive: '#4b657e' });
    this.litWindows = this.surface({ color: '#b3c4cf', metalness: .32, roughness: .37, emissive: '#ffba72' });
    this.storefront = this.surface({ color: '#668b9d', metalness: .32, roughness: .25, emissive: '#84b6bc' });
    this.lampGlass = this.surface({ color: '#cfccc2', emissive: '#ffbc6b', emissiveIntensity: 0 });
    this.lamps = new T.MeshBasicMaterial({
      map: this.lightTexture, transparent: true, opacity: 0,
      depthWrite: false, blending: T.AdditiveBlending, fog: true,
    });
    this.mats.add(this.lamps);

    this.skyMaterial = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        zenith: { value: new T.Color() }, horizon: { value: new T.Color() },
        sunDir: { value: this.sunDirection }, night: { value: 0 },
      },
      vertexShader: skyVertex, fragmentShader: skyFragment,
    });
    this.mats.add(this.skyMaterial);
    this.sky = new T.Mesh(this.skyGeometry, this.skyMaterial);
    this.sky.renderOrder = -10;this.scene.add(this.sky);

    for (let i = 0; i < SEGMENTS; i++) {
      const group = this.makeBlock(777 + i * 571);
      this.sections.push(group);
      this.scene.add(group);
    }
    this.update(0, 0);
  }

  private surface(parameters: T.MeshStandardMaterialParameters) {
    const mat = new T.MeshStandardMaterial(parameters);
    this.mats.add(mat);
    return mat;
  }

  private meshBatch(group: T.Group, material: T.Material, forms: Instance[], shape: Form = 'box', shadow = false) {
    if (!forms.length) return;
    const batch = new T.InstancedMesh(this.geometries[shape], material, forms.length), matrix = new T.Object3D();
    for (let i = 0; i < forms.length; i++) {
      const f = forms[i];
      matrix.position.set(f.x, f.y, f.z);matrix.scale.set(f.w, f.h, f.d);
      matrix.rotation.y = f.yaw ?? 0;matrix.updateMatrix();batch.setMatrixAt(i, matrix.matrix);
      if (f.color) batch.setColorAt(i, new T.Color(f.color));
    }
    batch.castShadow=shadow;
    batch.receiveShadow=true;
    group.add(batch);
  }

  private flat(group: T.Group, geometry: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number, w: number, d: number) {
    const mesh = new T.Mesh(geometry, mat);mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);mesh.scale.set(w, d, 1);
    mesh.receiveShadow=mat instanceof T.MeshStandardMaterial;group.add(mesh);
  }

  private makeBlock(seed: number) {
    const group = new T.Group(), rng = seeded(seed);
    const road = this.surface({ color: '#4b535e', map: this.roadTexture, roughness: .96 });
    const concrete = this.surface({ color: '#a59f98', roughness: 1 });
    const soil = this.surface({ color: '#60715b', roughness: 1 });
    const metal = this.surface({ color: '#ffffff', metalness: .22, roughness: .67 });
    const stone = this.surface({ color: '#ffffff', roughness: .84 });
    const cladding = this.surface({ color: '#ffffff', map:this.facadeMap, roughness: .91 });
    const leaves = this.surface({ color: '#ffffff', roughness: 1 });
    const bark = this.surface({ color: '#594135', roughness: 1 });
    this.flat(group, this.glowGeometry, road, 0, 0, -BLOCK / 2, ROAD_WIDTH, BLOCK);

    const details: Instance[] = [], features: Instance[] = [], facades: Instance[] = [], panes: Instance[] = [], warm: Instance[] = [];
    const shopfronts: Instance[] = [], trees: Instance[] = [], trunks: Instance[] = [], lampHeads: Instance[] = [];
    for (const side of [-1, 1]) {
      this.meshBatch(group, concrete, [{ x: side * 7.05, y: -.025, z: -BLOCK / 2, w: 3.1, h: .28, d: BLOCK }]);
      this.meshBatch(group, soil, [{ x: side * 33, y: -.23, z: -BLOCK / 2, w: 49, h: .4, d: BLOCK }]);
      details.push({ x: side * 5.31, y: .009, z: -BLOCK / 2, w: .11, h: .016, d: BLOCK, color: '#e8e6db' });
      for (let z = -2; z > -BLOCK; z -= 3) {
        details.push({ x: side * 5.60, y: .12, z, w: .20, h: .26, d: 2.96, color: '#bfc3c0' });
        details.push({ x: side * 7.09, y: .117, z, w: 2.88, h: .008, d: .018, color: '#6d706c' });
      }
      for (let z = -12; z > -BLOCK + 5; z -= 22) {
        const xx = side * (7.5 + rng() * .52), high = 2.4 + rng() * 1.5;
        trunks.push({ x: xx, y: high * .44, z, w: .21, h: high, d: .21 });
        details.push({ x:xx,y:.12,z,w:1.4,h:.06,d:1.58,color:'#8c8679' });
        features.push({ x:xx,y:.161,z,w:1.2,h:.03,d:1.34,color:'#4d503d' });
        for (let i = 0; i < 9; i++) {
          const angle = i * 2.4, radial = i === 0 ? 0 : .56 + rng() * .91;
          trees.push({
            x: xx + Math.sin(angle) * radial, y: high * (1.02 + rng() * .39), z: z + Math.cos(angle) * radial,
            w: .70 + rng() * .50, h: .62 + rng() * .72, d: .75 + rng() * .48,
            yaw: i, color: ['#3d694e','#557752','#6e9061','#264a39'][Math.floor(rng() * 4)],
          });
        }
        const x = side * 6.12, at = z - 6, lampX = side * 5.11;
        features.push({ x, y: 2.84, z: at, w: .115, h: 5.5, d: .115, color: '#34414f' });
        features.push({ x: side * 5.65, y: 5.53, z: at, w: 1.14, h: .10, d: .12, color: '#3a4753' });
        lampHeads.push({ x: lampX, y: 5.45, z: at, w: .60, h: .13, d: .32 });
        this.flat(group, this.glowGeometry, this.lamps, lampX - side * .7, .023, at, 10.6, 12.7);
      }
      for (let i = 0; i < 9; i++) {
        const z = -8 - i * 14.4 + rng() * 1.6, face = 8.8 + rng() * 3.0;
        const depth = 7 + rng() * 3.8, width = 4.4 + rng() * 4.3;
        const stories = 2 + Math.floor(rng() * 7), h = stories * 2.14 + .9;
        const color = ['#dccfbb','#b0abb0','#c69278','#a3b7bc','#d5d8d1','#8f9eaa'][Math.floor(rng() * 6)];
        const cap = i % 3 === 1 ? '#3a4f60' : '#a39b95';
        facades.push({ x: side * (face + width / 2), y: h / 2, z, w: width, h, d: depth, color });
        facades.push({ x: side * (face + width / 2), y: h + .15, z, w: width + .38, h: .30, d: depth + .38, color: cap });
        facades.push({ x: side * (face + width * .60), y: h + .61, z: z - .8, w: width * .45, h: .75, d: depth * .38, color: cap });
        const groundFloor = i % 3 === 0;
        if (groundFloor) {
          shopfronts.push({ x: side * (face - .025), y: 1.72, z, w: .085, h: 2.28, d: depth * .8 });
          details.push({ x: side * (face - .28), y: 2.94, z, w: .77, h: .25, d: depth * .85, color: i % 2 ? '#426e74' : '#554b71' });
        }
        for (let level = groundFloor ? 1 : 0; level < stories; level++) {
          const y = 1.5 + level * 2.14;
          for (let bay = -1; bay <= 1; bay++) {
            const paneColor = ['#92afc3','#6d8498','#546879','#c9ceca'][Math.floor(rng() * 4)];
            const paneZ = z + bay * depth * .29;
            const frame = { x: side * (face - .038), y, z: paneZ, w: .12, h: 1.26, d: depth * .207 };
            details.push({ ...frame, color: '#606a72' });
            (rng() > .57 ? warm : panes).push({ ...frame, x: side * (face - .109), w: .044, h: 1.08, d: depth * .168, color: paneColor });
            features.push({ x:side*(face-.14),y,z:paneZ,w:.035,h:1.08,d:.035,color:'#707a7e' });
            details.push({ x:side*(face-.130),y:y-.59,z:paneZ,w:.22,h:.07,d:depth*.201,color:'#b1aeaa' });
            if (i % 3 === 2 && bay === 0 && level > 0) {
              details.push({ x: side * (face - .42), y: y - .64, z: paneZ, w: .86, h: .13, d: depth * .23, color: '#b8b6ab' });
              features.push({ x: side * (face - .84), y: y - .46, z: paneZ, w: .05, h: .31, d: depth * .23, color: '#5a676f' });
            }
          }
          panes.push({ x: side * (face + width * .32), y, z: z + depth / 2 + .02, w: width * .38, h: .97, d: .08, color: '#8399aa' });
        }
        if (i % 2 === 0) {
          const tall = 13 + rng() * 22;
          facades.push({ x: side * (22 + rng() * 10), y: tall / 2, z: z - 3, w: 8, h: tall, d: 10, color: '#9aa9bd' });
        }
      }
    }
    for (let z = -1.8; z > -BLOCK; z -= 6) {
      for (const x of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) {
        details.push({ x, y: .013, z, w: .105, h: .018, d: 2.75, color: '#e9e9de' });
      }
    }
    for (const z of [-3, -100]) {
      for (let stripe = 0; stripe < 12; stripe++) {
        details.push({ x: -4.95 + stripe * .9, y: .014, z, w: .40, h: .02, d: 2, color: '#d0d3cd' });
      }
      for (const side of [-1,1]) {
        features.push({x:side*5.98,y:1.41,z:z+2.5,w:.11,h:2.82,d:.11,color:'#545a5c'});
        features.push({x:side*5.98,y:2.60,z:z+2.5,w:.25,h:.56,d:.21,color:'#303a40'});
        details.push({x:side*5.98,y:2.74,z:z+2.62,w:.11,h:.085,d:.025,color:'#b44436'});
        details.push({x:side*5.98,y:2.51,z:z+2.62,w:.11,h:.085,d:.025,color:'#88bb73'});
      }
    }
    this.meshBatch(group, cladding, facades, 'box', true);
    this.meshBatch(group, stone, details);
    this.meshBatch(group, metal, features);
    this.meshBatch(group, this.windows, panes);
    this.meshBatch(group, this.litWindows, warm);
    this.meshBatch(group, this.storefront, shopfronts);
    this.meshBatch(group, bark, trunks, 'trunk', true);
    this.meshBatch(group, leaves, trees, 'leaves', true);
    this.meshBatch(group, this.lampGlass, lampHeads);
    return group;
  }

  update(distance: number, seconds: number) {
    const time = seconds % 150;
    const next = STAGES.findIndex(stage => stage.at > time);
    const a = STAGES[next - 1], b = STAGES[next];
    const raw = (time - a.at) / (b.at - a.at);
    const t = raw * raw * (3 - 2 * raw);
    const night = T.MathUtils.lerp(a.night, b.night, t);
    this.skyMaterial.uniforms.zenith.value.copy(a.zenith).lerp(b.zenith, t);
    this.skyMaterial.uniforms.horizon.value.copy(a.horizon).lerp(b.horizon, t);
    this.skyMaterial.uniforms.night.value = night;
    this.sunDirection.copy(a.sun).lerp(b.sun, t).normalize();
    (this.scene.fog as T.Fog).color.copy(a.fog).lerp(b.fog, t);
    this.sun.color.copy(a.light).lerp(b.light, t);
    this.sun.position.copy(this.sunDirection).multiplyScalar(44);
    this.sun.position.y=Math.max(18,this.sun.position.y);
    this.sun.position.z-=17;
    this.sun.intensity = T.MathUtils.lerp(a.intensity, b.intensity, t);
    this.ambient.groundColor.copy(a.ground).lerp(b.ground, t);
    this.ambient.intensity = T.MathUtils.lerp(a.fill, b.fill, t);
    this.windows.emissiveIntensity = night * .12;
    this.litWindows.emissiveIntensity = night * 1.11;
    this.storefront.emissiveIntensity = night * .61;
    this.lampGlass.emissiveIntensity = night * 2.6;
    this.lamps.opacity = night * .72;

    const block = Math.floor(distance / BLOCK), offset = distance % BLOCK;
    this.sections.forEach((section, index) => {
      const place = (index - block % SEGMENTS + SEGMENTS) % SEGMENTS;
      section.position.z = offset + BLOCK - place * BLOCK;
    });
  }

  dispose() {
    for (const group of this.sections) {
      group.traverse(object => { if (object instanceof T.InstancedMesh) object.dispose(); });
      group.removeFromParent();
    }
    this.sky.removeFromParent();
    Object.values(this.geometries).forEach(geometry => geometry.dispose());
    this.glowGeometry.dispose();this.skyGeometry.dispose();
    this.mats.forEach(mat => mat.dispose());this.textures.forEach(tex => tex.dispose());
  }
}
