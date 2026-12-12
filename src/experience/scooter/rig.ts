'use client';
import type { Pose } from './pose';
import { groundYaw } from './pose';

/**
 * Palco 3D único do patinete JET (um só contexto WebGL na página inteira). O canvas é MOVIDO para o host que o reclama
 * (hero → continuum → produto → final), então o z-order de cada capítulo é respeitado (ex.: no hero, texto sólido < patinete < contorno).
 * Rig real: rodas giram em torno do eixo medido (pivôs do scripts/rig/rig-report.json), ângulo = distância / raio;
 * descanso recolhido em torno da articulação; farol/display acendem por emissivo. Sem setState por frame.
 */
type THREE = typeof import('three');
interface Host { el: HTMLElement; pose: () => Pose | null; priority: number }

const PIVOT = { front: [-0.435, 0.142, 0], rear: [0.435, 0.118, 0], stand: [-0.0197, 0.184, -0.1051] } as const;
const RADIUS = { front: 0.1425, rear: 0.1185 };
const STAND_UP = (118 * Math.PI) / 180;
const FOV = 16;

class Rig {
  private hosts = new Set<Host>();
  private three?: THREE;
  private renderer?: import('three').WebGLRenderer;
  private scene?: import('three').Scene;
  private camera?: import('three').PerspectiveCamera;
  private root?: import('three').Group; private tilt?: import('three').Group; private yaw?: import('three').Group; private bank?: import('three').Group;
  private wheelRoot?: import('three').Group; private wheelRotor?: import('three').Object3D; private macroRim?: import('three').DirectionalLight; private macroFill?: import('three').DirectionalLight;
  private wheels: { f?: import('three').Object3D; r?: import('three').Object3D; s?: import('three').Object3D } = {};
  private glow: import('three').MeshStandardMaterial[] = [];
  private length = 1.15; private center = [0, 0.45, 0];
  private bounds: [number,number,number][] = [];
  private canvas?: HTMLCanvasElement;
  private current?: Host;
  private raf = 0; private last = '';
  private loading?: Promise<boolean>;
  ready = false; failed = false;

  load(): Promise<boolean> {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      try {
        const [three, { GLTFLoader }, { MeshoptDecoder }, { RoomEnvironment }] = await Promise.all([
          import('three'), import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js'), import('three/examples/jsm/environments/RoomEnvironment.js'),
        ]);
        this.three = three;
        const canvas = document.createElement('canvas');
        canvas.className = 'gj-rig'; canvas.setAttribute('aria-hidden', 'true');
        const renderer = new three.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
        renderer.setClearColor(0x000000, 0);
        renderer.toneMapping = three.NeutralToneMapping; renderer.toneMappingExposure = 1;
        renderer.outputColorSpace = three.SRGBColorSpace;
        const scene = new three.Scene();
        const pmrem = new three.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environmentIntensity = 0.55;
        const key = new three.DirectionalLight(0xffffff, 1.9); key.position.set(-0.4, 1, 0.8); scene.add(key);
        scene.add(new three.HemisphereLight(0xdfeeff, 0x1a2a40, 0.35));
        const rim=new three.DirectionalLight(0xbcdfff,1.7);rim.position.set(1.2,.75,-1.4);rim.visible=false;scene.add(rim);this.macroRim=rim;
        const fill=new three.DirectionalLight(0xffffff,.65);fill.position.set(.8,-.5,1.3);fill.visible=false;scene.add(fill);this.macroFill=fill;
        const camera = new three.PerspectiveCamera(FOV, 1, 1, 100000);
        const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
        const gltf = await loader.loadAsync('/product/jet-rig.glb');
        const model = gltf.scene;
        // pivôs reais das rodas e do descanso
        const pivot = (name: 'front' | 'rear' | 'stand', prefix: string) => {
          const g = new three.Group(); g.position.fromArray(PIVOT[name]); model.add(g); g.updateMatrixWorld(true);
          model.updateMatrixWorld(true);
          model.traverse((o) => { if (o !== g && o.name.startsWith(prefix) && (o as import('three').Mesh).isMesh) toAttach.push([g, o]); });
          return g;
        };
        const toAttach: [import('three').Group, import('three').Object3D][] = [];
        this.wheels.f = pivot('front', 'wheel_front'); this.wheels.r = pivot('rear', 'wheel_rear'); this.wheels.s = pivot('stand', 'kickstand');
        toAttach.forEach(([g, o]) => g.attach(o));
        // Clone only the actual front wheel assembly, centered on its measured axle.
        const wheelRotor = this.wheels.f!.clone(true); wheelRotor.position.set(0,0,0); wheelRotor.rotation.set(0,0,0);
        const wheelRoot = new three.Group(); wheelRoot.add(wheelRotor); wheelRoot.visible = false; scene.add(wheelRoot);
        this.wheelRoot=wheelRoot; this.wheelRotor=wheelRotor;
        model.traverse((o) => {
          const mesh = o as import('three').Mesh;
          if (!mesh.isMesh) return;
          const mat = mesh.material as import('three').MeshStandardMaterial;
          if (mat && (mat.name === 'Branco' || mat.name === 'Refletor vermelho') && !this.glow.includes(mat)) {
            mat.emissive = new three.Color(mat.name === 'Branco' ? 0xdff2ff : 0xff2a2a); mat.emissiveIntensity = 0; this.glow.push(mat);
          }
        });
        const box = new three.Box3().setFromObject(model);
        this.bounds = []; for (const x of [box.min.x,box.max.x]) for(const y of [box.min.y,box.max.y]) for(const z of [box.min.z,box.max.z]) this.bounds.push([x,y,z]);
        this.length = box.max.x - box.min.x;
        this.center = [(box.max.x + box.min.x) / 2, (box.max.y + box.min.y) / 2, (box.max.z + box.min.z) / 2];
        model.position.set(-this.center[0], -this.center[1], -this.center[2]);
        const yaw = new three.Group(); yaw.add(model);
        const bank = new three.Group(); bank.add(yaw);
        const tilt = new three.Group(); tilt.add(bank);
        const root = new three.Group(); root.add(tilt); scene.add(root);
        Object.assign(this, { renderer, scene, camera, root, tilt, yaw, bank, canvas });
        canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.failed = true; this.ready = false; document.documentElement.dataset.webgl = '0'; window.dispatchEvent(new Event('gojet:rig')); });
        this.ready = true;
        window.dispatchEvent(new Event('gojet:rig'));
        this.kick();
        return true;
      } catch (e) {
        console.warn('[gojet] rig 3D indisponível, usando fallback 2D', e);
        this.failed = true; window.dispatchEvent(new Event('gojet:rig'));
        return false;
      }
    })();
    return this.loading;
  }

  /** projeta um ponto do modelo (coordenadas do GLB) para px do host, com a MESMA pose/câmera do render (hotspots do produto). */
  project(pose: Pose, anchor: [number, number, number], W: number, H: number) {
    const pitch = ((pose.pitch ?? 68) * Math.PI) / 180, yaw = pose.yaw ?? groundYaw(pose.heading ?? 0, pose.pitch ?? 68);
    let x = anchor[0] - this.center[0], y = anchor[1] - this.center[1], z = anchor[2] - this.center[2];
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    [y, z] = [y * cp - z * sp, y * sp + z * cp];
    const s = pose.width / this.length;
    const X = pose.x + x * s, Y = pose.y - y * s, Z = z * s;
    const D = H / 2 / Math.tan((FOV * Math.PI) / 360), k = D / (D - Z);
    return { x: W / 2 + (X - W / 2) * k, y: H / 2 + (Y - H / 2) * k, front: Z };
  }

  /** Fit the complete projected model at the current yaw; never crop the wheels or handlebars. */
  fitProduct(pose: Pose, W: number, H: number): Pose {
    if (!this.bounds.length || W<2 || H<2) return pose;
    const px=Math.max(22,W*.055),py=Math.max(24,H*.065);
    let lo=0,hi=pose.width;
    for(let i=0;i<13;i++){
      const width=(lo+hi)/2;
      const q={...pose,width};
      const fits=this.bounds.every(a=>{const p=this.project(q,a,W,H);return Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=px&&p.x<=W-px&&p.y>=py&&p.y<=H-py;});
      if(fits)lo=width;else hi=width;
    }
    return {...pose,width:Math.max(1,lo)};
  }

  register(el: HTMLElement, pose: () => Pose | null, priority = 0) {
    const h: Host = { el, pose, priority };
    this.hosts.add(h); this.kick();
    return () => { this.hosts.delete(h); if (this.current === h) { this.canvas?.remove(); this.current = undefined; this.last = ''; } };
  }

  /** chame em scroll/resize/interação: agenda UM frame. */
  kick = () => { if (!this.raf && typeof window !== 'undefined') this.raf = requestAnimationFrame(this.frame); };

  private frame = () => {
    this.raf = 0;
    if (!this.ready || !this.renderer || !this.three || !this.canvas) return;
    let chosen: Host | undefined, pose: Pose | null = null;
    for (const h of [...this.hosts].sort((a, b) => b.priority - a.priority)) { const p = h.pose(); if (p && (p.opacity ?? 1) > 0.001) { chosen = h; pose = p; break; } }
    if (!chosen || !pose) { if (this.canvas.style.opacity !== '0') this.canvas.style.opacity = '0'; this.last = ''; return; }
    if (this.current !== chosen || this.canvas.parentElement !== chosen.el) { chosen.el.appendChild(this.canvas); this.current = chosen; this.last = ''; }
    const W = chosen.el.clientWidth, H = chosen.el.clientHeight;
    if (W < 2 || H < 2) return;
    const key = [W, H, pose.x, pose.y, pose.width, pose.heading, pose.pitch, pose.yaw, pose.distance, pose.light, pose.stand, pose.opacity, pose.bank, pose.wheelAngle].map((v) => (typeof v === 'number' ? v.toFixed(3) : '')).join('|') + '|' + (pose.part ?? 'whole');
    if (key === this.last) return;
    this.last = key;
    const dpr = Math.min(devicePixelRatio || 1, W * H > 1.6e6 ? 1.5 : 1.75);
    const r = this.renderer, c = this.camera!;
    const size = r.getSize(new this.three.Vector2());
    if (size.x !== W || size.y !== H || r.getPixelRatio() !== dpr) { r.setPixelRatio(dpr); r.setSize(W, H, false); }
    // câmera em unidades de pixel: no plano z=0, 1 unidade = 1 px CSS
    c.aspect = W / H; c.position.set(W / 2, -H / 2, H / 2 / Math.tan((FOV * Math.PI) / 360)); c.lookAt(W / 2, -H / 2, 0);
    c.near = c.position.z * 0.2; c.far = c.position.z * 3; c.updateProjectionMatrix();
    const macro=pose.part==='front-wheel';
    this.root!.visible=!macro; this.wheelRoot!.visible=macro;
    this.macroRim!.visible=macro;this.macroFill!.visible=macro;
    this.scene!.environmentIntensity=macro?.85:.55;
    r.toneMappingExposure=macro?1.07:1;
    if(macro){
      this.wheelRoot!.position.set(pose.x,-pose.y,0);
      this.wheelRoot!.scale.setScalar(pose.width/(2*RADIUS.front));
      this.wheelRoot!.rotation.set((pose.pitch??0)*Math.PI/180,pose.yaw??0,0,'XYZ');
      this.wheelRotor!.rotation.z=pose.wheelAngle??0;
      this.canvas.style.opacity=String(pose.opacity??1);r.render(this.scene!,c);return;
    }
    const pitch = pose.pitch ?? 68;
    const s = pose.width / this.length;
    this.root!.position.set(pose.x, -pose.y, 0);
    this.root!.scale.setScalar(s);
    this.tilt!.rotation.set((pitch * Math.PI) / 180, 0, 0);
    this.bank!.rotation.set(0, 0, 0);
    this.yaw!.rotation.set(0, pose.yaw ?? groundYaw(pose.heading ?? 0, pitch), 0);
    if (pose.bank) this.yaw!.rotateX(pose.bank);
    const units = (pose.distance ?? 0) / s;
    this.wheels.f!.rotation.z = units / RADIUS.front;
    this.wheels.r!.rotation.z = units / RADIUS.rear;
    this.wheels.s!.rotation.z = (1 - (pose.stand ?? 0)) * STAND_UP;
    const light = pose.light ?? 0;
    this.glow.forEach((m) => { m.emissiveIntensity = (m.name === 'Branco' ? 1.25 : 2) * light; });
    this.canvas.style.opacity = String(pose.opacity ?? 1);
    r.render(this.scene!, c);
  };
}

export const rig = new Rig();
