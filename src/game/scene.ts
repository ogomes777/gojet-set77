import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FlowEngine, jumpHeight, seeded, type Entity } from './engine';
import { RIDERS, type Look } from './riders';

const SCALE = 2.4, LANE = 2.65;
const palettes = [
  { sky: '#a8d9e5', fog: '#a8d9e5', ground: '#cee1c9', buildings: ['#e5dfcf','#f5eee0','#a4bdca','#d6a68a'], light: '#fff0d5' },
  { sky: '#e4b0a3', fog: '#d6b0b0', ground: '#b0bca7', buildings: ['#d2b0a5','#a4a5b5','#eed2b4','#a9b8c3'], light: '#ffd2a0' },
  { sky: '#192b50', fog: '#283d61', ground: '#31434c', buildings: ['#44516d','#647085','#4b516c','#4d6b7d'], light: '#9fcbff' },
];
export class FlowScene {
  renderer: T.WebGLRenderer;
  ready: Promise<void>;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(54, 1, 0.1, 220);
  private host: HTMLElement;
  private observer: ResizeObserver;
  private disposed = false;
  private reduced: boolean;
  private player = new T.Group();
  private upper = new T.Group();
  private rider = new T.Group();
  private accessories = new Map<string,T.Group>();
  private wheels: T.Group[] = [];
  private shirt = new T.MeshStandardMaterial({ color: '#b5f36b', roughness: .84 });
  private skin = new T.MeshStandardMaterial({ color: '#b87950', roughness: .85 });
  private hair = new T.MeshStandardMaterial({ color: '#271b24', roughness: .9 });
  private dark = new T.MeshStandardMaterial({ color: '#162435', roughness: .86 });
  private white = new T.MeshStandardMaterial({ color: '#f8f4e7', roughness: .72 });
  private cyan = new T.MeshStandardMaterial({ color: '#47b7fc', emissive: '#2380c9', emissiveIntensity: .4 });
  private gold = new T.MeshStandardMaterial({ color: '#ffd66e', metalness: .55, roughness: .25, emissive: '#c99127', emissiveIntensity: .25 });
  private orange = new T.MeshStandardMaterial({ color: '#f9a06a', roughness: .8 });
  private car = new T.MeshStandardMaterial({ color: '#2d6cbb', roughness: .45, metalness: .22 });
  private glass = new T.MeshStandardMaterial({ color: '#26485b', roughness: .16, metalness: .45 });
  private box = new T.BoxGeometry(1,1,1);
  private ball = new T.SphereGeometry(1,12,10);
  private capsule = new T.CapsuleGeometry(.16,.5,4,10);
  private coinGeo = new T.TorusGeometry(.3,.075,6,16);
  private active = new Map<number,T.Group>();
  private buildingMats: T.MeshStandardMaterial[] = [];
  private buildings: T.InstancedMesh[] = [];
  private city = new T.Group();
  private cityRepeat = new T.Group();
  private lanes = new T.Group();
  private chase: T.Mesh;
  private shadow: T.Mesh;
  private ambient = new T.HemisphereLight('#e5f7ff','#63705d',2.2);
  private key = new T.DirectionalLight('#fff0d5',3.3);
  private environment?: T.Texture;
  private textures = new Set<T.Texture>();
  private geometries = new Set<T.BufferGeometry>();
  private materials = new Set<T.Material>();
  private phase = -1;
  private hasModel = false;
  private time = 0;
  onLoss?: () => void;

  constructor(host: HTMLElement, reduced = false) {
    this.host = host; this.reduced = reduced;
    this.renderer = new T.WebGLRenderer({ alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.setAttribute('aria-label','Circuito urbano 3D GOJET FLOW');
    this.renderer.domElement.setAttribute('role','img');
    this.renderer.domElement.addEventListener('webglcontextlost',this.contextLost);
    host.appendChild(this.renderer.domElement);
    const pmrem = new T.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room,.04).texture;
    this.scene.environment = this.environment; this.scene.environmentIntensity = .28; pmrem.dispose(); room.dispose();
    this.scene.fog = new T.Fog('#a8d9e5', 58, 190);
    this.key.position.set(-25,38,-35);
    this.scene.add(this.ambient,this.key);
    this.makeWorld();
    this.player.add(this.rider); this.scene.add(this.player);
    this.makeRider();
    const shadowGeo = new T.CircleGeometry(1,20); this.geometries.add(shadowGeo);
    const shadowMat = new T.MeshBasicMaterial({ color: '#142b36', transparent:true,opacity:.23,depthWrite:false });
    this.materials.add(shadowMat);
    this.shadow = new T.Mesh(shadowGeo,shadowMat);this.shadow.rotation.x=-Math.PI/2;this.shadow.scale.set(.8,1.45,1);this.shadow.position.y=.025;this.scene.add(this.shadow);
    const chaseGeo=new T.PlaneGeometry(70,13);this.geometries.add(chaseGeo);
    const chaseMat=new T.MeshBasicMaterial({color:'#be8af2',transparent:true,opacity:.05,side:T.DoubleSide,depthWrite:false});
    this.materials.add(chaseMat);
    this.chase=new T.Mesh(chaseGeo,chaseMat);this.chase.position.set(0,1.5,7);this.scene.add(this.chase);
    this.observer = new ResizeObserver(()=>this.resize()); this.observer.observe(host); this.resize();
    this.setPalette(0);
    this.ready = this.loadScooter();
  }
  private contextLost = (e: Event) => { e.preventDefault(); if(!this.disposed)this.onLoss?.(); };
  private resize() {
    const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;
    this.camera.aspect=w/h;this.camera.fov=w/h<.7?61:54;this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,this.reduced?1:w<600?1.5:1.65));
    this.renderer.setSize(w,h);
    this.camera.position.set(0,w/h<.7?6.2:5.8,w/h<.7?11.5:10);
    this.camera.lookAt(0,1,-10);
  }
  private cube(parent:T.Object3D, mat:T.Material, x:number,y:number,z:number,sx:number,sy:number,sz:number) {
    const mesh = new T.Mesh(this.box,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;
  }
  private sphere(parent:T.Object3D,mat:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number) {
    const mesh=new T.Mesh(this.ball,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;
  }
  private limb(parent:T.Object3D,mat:T.Material,a:number[],b:number[],radius:number) {
    const va=new T.Vector3(...a as [number,number,number]),vb=new T.Vector3(...b as [number,number,number]);
    const m=new T.Mesh(this.capsule,mat);m.position.copy(va).add(vb).multiplyScalar(.5);
    m.scale.set(radius/.16,va.distanceTo(vb)/.82,radius/.16);
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vb.sub(va).normalize());parent.add(m);
  }
  private makeRider() {
    this.cube(this.rider,this.white,-.13,.4,.12,.21,.15,.48);
    this.cube(this.rider,this.white,.14,.4,.52,.21,.15,.43);
    this.limb(this.rider,this.dark,[-.13,.5,.12],[-.17,.92,.29],.135);
    this.limb(this.rider,this.dark,[-.17,.92,.29],[-.15,1.43,.26],.16);
    this.limb(this.rider,this.dark,[.14,.5,.52],[.22,.93,.6],.135);
    this.limb(this.rider,this.dark,[.22,.93,.6],[.15,1.43,.26],.16);
    this.upper.position.set(0,1.4,.25);this.rider.add(this.upper);
    this.sphere(this.upper,this.shirt,0,.35,0,.36,.5,.25);
    this.cube(this.upper,this.dark,0,-.02,.02,.49,.26,.3);
    this.sphere(this.upper,this.skin,0,.91,-.07,.235,.29,.23);
    this.sphere(this.upper,this.hair,0,1.06,-.025,.25,.22,.235);
    this.sphere(this.upper,this.white,0,1.14,-.04,.28,.18,.27); // Helmet on every rider.
    this.cube(this.upper,this.cyan,0,1.12,.195,.14,.055,.025);
    this.limb(this.upper,this.dark,[-.23,.96,-.02],[-.18,.72,-.13],.025);
    this.limb(this.upper,this.dark,[.23,.96,-.02],[.18,.72,-.13],.025);
    for(const side of [-1,1]){
      this.limb(this.upper,this.shirt,[side*.27,.64,-.015],[side*.39,.39,-.35],.125);
      this.limb(this.upper,this.skin,[side*.39,.39,-.35],[side*.4,.32,-.75],.09);
      this.sphere(this.upper,this.skin,side*.4,.32,-.75,.1,.09,.1);
    }
    this.cube(this.upper,this.dark,0,.45,.22,.38,.57,.14); // Compact backpack.
    this.cube(this.upper,this.cyan,0,.48,.3,.12,.04,.01);
    for(const id of ['lia','kai','ravi']){
      const group=new T.Group();this.upper.add(group);this.accessories.set(id,group);
      if(id==='lia'){
        for(const side of [-1,1]){
          for(let i=0;i<5;i++)this.sphere(group,this.hair,side*(.2+i*.008),.95-i*.105,.16+i*.025,.065,.08,.065);
          this.sphere(group,this.shirt,side*.23,.48,.27,.075,.04,.075);
        }
      }else if(id==='kai'){
        this.cube(group,this.dark,0,.91,-.28,.41,.09,.055);
        for(const side of [-1,1])this.cube(group,this.cyan,side*.105,.91,-.314,.15,.06,.025);
        this.cube(group,this.cyan,.17,.28,.31,.035,.28,.025);
      }else{
        for(let i=0;i<7;i++)this.sphere(group,this.hair,Math.sin(i*.9)*.22,.92+Math.cos(i)*.04,.15,.095,.095,.095);
        this.cube(group,this.orange,0,.44,.31,.23,.35,.025);
        this.cube(group,this.white,0,.45,.328,.13,.035,.01);
      }
    }
  }
  private async loadScooter() {
    try {
      const loader = new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
      const {scene:model}=await loader.loadAsync('/product/jet-rig.glb');
      if(this.disposed){this.disposeObject(model);return;}
      model.updateMatrixWorld(true);
      const pivots:[string,number[],number][]=[['wheel_front',[-.435,.142,0],.1425],['wheel_rear',[.435,.118,0],.1185],['kickstand',[-.0197,.184,-.1051],0]];
      for(const [prefix,pos]of pivots){
        const g=new T.Group();g.position.fromArray(pos);model.add(g);g.updateMatrixWorld(true);
        const parts:T.Object3D[]=[];model.traverse(o=>{if((o as T.Mesh).isMesh&&o.name.startsWith(prefix))parts.push(o);});parts.forEach(o=>g.attach(o));
        if(prefix==='kickstand')g.rotation.z=118*Math.PI/180;else this.wheels.push(g);
      }
      model.traverse(o=>{const mesh=o as T.Mesh;if(!mesh.isMesh)return;
        this.geometries.add(mesh.geometry);
        for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
          this.materials.add(mat);
          for(const value of Object.values(mat))if(value instanceof T.Texture)this.textures.add(value);
        }
      });
      model.rotation.y=-Math.PI/2;model.scale.setScalar(1.8);this.player.add(model);this.hasModel=true;
    }catch{this.makeFallbackScooter();}
  }
  private makeFallbackScooter() {
    if(this.disposed)return;
    const tire=new T.TorusGeometry(.25,.075,8,18);this.geometries.add(tire);
    for(const z of [-.78,.78]){const w=new T.Mesh(tire,this.dark);w.rotation.y=Math.PI/2;w.position.set(0,.26,z);this.player.add(w);}
    this.cube(this.player,this.car,0,.34,.1,.34,.15,1.5);
    this.limb(this.player,this.car,[0,.3,-.78],[0,1.75,-.61],.08);
    this.limb(this.player,this.dark,[-.47,1.75,-.61],[.47,1.75,-.61],.045);
  }
  private label(text:string,bg:string,fg:string,w=512,h=160) {
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d')!;
    x.fillStyle=bg;x.fillRect(0,0,w,h);x.fillStyle=fg;x.font='800 58px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(text,w/2,h/2);
    const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;this.textures.add(texture);
    const mat=new T.MeshBasicMaterial({map:texture});this.materials.add(mat);return mat;
  }
  private makeWorld() {
    const road=new T.MeshStandardMaterial({color:'#425c68',roughness:1});
    const pavement=new T.MeshStandardMaterial({color:'#d6d5c6',roughness:1});
    const laneMat=new T.MeshStandardMaterial({color:'#e5eedf',roughness:1});
    const grass=new T.MeshStandardMaterial({color:'#a7c9a3',roughness:1});this.materials.add(grass);
    this.cube(this.scene,grass,0,-.3,-85,220,.3,200);
    this.cube(this.scene,road,0,-.13,-85,8.8,.25,200);
    for(const side of [-1,1]){
      this.cube(this.scene,pavement,side*6,-.06,-85,3.1,.25,200);
      this.cube(this.scene,this.cyan,side*4.35,.01,-85,.08,.04,200);
    }
    for(let i=0;i<45;i++)for(const x of [-LANE/2,LANE/2])this.cube(this.lanes,laneMat,x,.015,-i*5,.065,.025,2.1);
    this.scene.add(this.lanes,this.city);
    const rng=seeded(777);
    for(let type=0;type<4;type++){
      const material=new T.MeshStandardMaterial({color:palettes[0].buildings[type],roughness:.9});
      this.buildingMats.push(material);this.materials.add(material);
      const count=30,inst=new T.InstancedMesh(this.box,material,count),dummy=new T.Object3D();
      for(let i=0;i<count;i++){
        const height=5+rng()*18,side=i%2?1:-1,z=-Math.floor(i/2)*13-type*2;
        dummy.position.set(side*(11+type*7+rng()*4),height/2,z);
        dummy.scale.set(4+rng()*5,height,5+rng()*5);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);
      }this.buildings.push(inst);this.city.add(inst);
    }
    const treeMat=new T.MeshStandardMaterial({color:'#52856a',roughness:1}),bark=new T.MeshStandardMaterial({color:'#6a6653',roughness:1});
    this.materials.add(treeMat);this.materials.add(bark);
    for(let i=0;i<24;i++){
      const side=i%2?1:-1,z=-Math.floor(i/2)*16;
      this.cube(this.city,bark,side*6,1,z,.24,2,.24);
      this.sphere(this.city,treeMat,side*6,3,z,1.3,1.7,1.2);
      const pole=new T.Group();this.cube(pole,this.dark,side*4.9,2.6,z,.09,5.2,.09);
      this.cube(pole,this.dark,side*4.5,5.2,z,.85,.08,.1);
      this.cube(pole,this.white,side*4.15,5.17,z,.4,.035,.17);this.city.add(pole);
    }
    const banner=this.label('GOJET  /  FLOW','#2864ac','#ffffff');
    for(let i=0;i<4;i++){const geo=new T.PlaneGeometry(5.3,1.65);this.geometries.add(geo);const sign=new T.Mesh(geo,banner);sign.position.set(i%2?9:-9,4.7,-i*45-12);sign.rotation.y=i%2?-.25:.25;this.city.add(sign);}
    this.cityRepeat=this.city.clone(true);this.cityRepeat.position.z=-192;this.scene.add(this.cityRepeat);
    const sunGeo=new T.SphereGeometry(7,16,12);this.geometries.add(sunGeo);
    const sunMat=new T.MeshBasicMaterial({color:'#fff1ca',fog:false});this.materials.add(sunMat);
    const sun=new T.Mesh(sunGeo,sunMat);sun.position.set(-48,35,-145);this.scene.add(sun);
    for(const m of [road,pavement,laneMat,this.shirt,this.skin,this.hair,this.dark,this.white,this.cyan,this.gold,this.orange,this.car,this.glass])this.materials.add(m);
    for(const g of [this.box,this.ball,this.capsule,this.coinGeo])this.geometries.add(g);
  }
  private setPalette(index:number) {
    if(index===this.phase)return;this.phase=index;
    const p=palettes[index];this.scene.background=new T.Color(p.sky);(this.scene.fog as T.Fog).color.set(p.fog);
    this.key.color.set(p.light);this.key.intensity=index===2?2.1:3.3;
    this.ambient.intensity=index===2?1.9:2.2;this.buildingMats.forEach((m,i)=>m.color.set(p.buildings[i]));
  }
  private entity(e:Entity) {
    const g=new T.Group();
    if(e.kind==='coin'){
      const ring=new T.Mesh(this.coinGeo,this.gold);g.add(ring);
      this.cube(g,this.gold,0,0,0,.065,.27,.06);
    }else if(e.kind==='battery'){
      this.cube(g,this.shirt,0,0,0,.52,.65,.32);this.cube(g,this.white,0,.37,0,.23,.09,.18);
      this.cube(g,this.white,0,0,.17,.28,.07,.02);this.cube(g,this.white,0,0,.17,.07,.28,.02);
    }else if(e.kind==='magnet'){
      const torus=new T.Mesh(this.coinGeo,this.cyan);g.add(torus);this.sphere(g,this.white,0,0,0,.13,.13,.13);
    }else if(e.kind==='barrier'){
      this.cube(g,this.orange,0,.48,0,1.85,.55,.45);
      for(const x of [-.7,.7])this.cube(g,this.dark,x,.2,0,.16,.4,.55);
      for(let i=0;i<3;i++){const m=this.cube(g,this.white,-.55+i*.55,.48,.235,.16,.52,.015);m.rotation.z=-.35;}
    }else if(e.kind==='gate'){
      for(const x of [-1,1])this.cube(g,this.orange,x,1.6,0,.12,3.2,.15);
      this.cube(g,this.orange,0,2.85,0,2.2,.5,.28);
      this.cube(g,this.white,0,2.85,.15,.8,.09,.02);
    }else{
      this.cube(g,this.car,0,.85,0,1.95,1.25,3.1);
      this.cube(g,this.car,0,1.65,-.1,1.85,.8,2.1);
      this.cube(g,this.glass,0,1.7,1,1.6,.48,.03);
      for(const side of [-1,1]){this.cube(g,this.dark,side*.96,.3,.9,.2,.5,.5);this.cube(g,this.dark,side*.96,.3,-.9,.2,.5,.5);this.cube(g,this.orange,side*.7,.75,1.57,.25,.16,.025);}
    }
    this.scene.add(g);this.active.set(e.id,g);return g;
  }
  update(engine:FlowEngine,look:Look,dt:number,idle=false) {
    if(this.disposed)return;
    this.time+=Math.min(dt,.05);
    const s=engine.state,d=s.distance*SCALE,phase=Math.floor(s.distance/500)%3;this.setPalette(phase);
    this.shirt.color.set(look.color);this.skin.color.set(look.skin);
    const rider=RIDERS.find(x=>x.id===look.rider)!;this.hair.color.set(rider.hair);this.accessories.forEach((g,id)=>{g.visible=id===look.rider;});
    this.player.position.set(s.x*LANE,jumpHeight(s)*1.8,0);
    this.player.rotation.z=(s.lane-s.x)*-.18;
    this.player.rotation.x=idle?Math.sin(this.time*1.8)*.008:0;
    this.upper.rotation.x=s.duck>0?-.63:0;this.upper.position.y=s.duck>0?1.17:1.4;
    this.player.visible=s.invincible<=0||Math.floor(this.time*16)%2===0;
    this.shadow.position.x=s.x*LANE;
    this.shadow.scale.set(.8-jumpHeight(s)*.18,1.45-jumpHeight(s)*.25,1);
    this.wheels.forEach((w,i)=>w.rotation.z=-(s.distance/(i===0?.1425:.1185)));
    this.city.position.z=d%192;this.cityRepeat.position.z=this.city.position.z-192;this.lanes.position.z=d%5;
    const seen=new Set<number>();
    for(const e of engine.entities){
      if(e.handled||e.distance-s.distance>76||e.distance-s.distance<-3)continue;
      seen.add(e.id);const g=this.active.get(e.id)||this.entity(e);
      const pickup=e.kind==='coin'||e.kind==='battery'||e.kind==='magnet';
      g.position.set(e.lane*LANE,pickup?1.05+Math.sin(this.time*3+e.id)*.12:0,-(e.distance-s.distance)*SCALE);
      if(pickup)g.rotation.y=this.time*2+e.id;
    }
    for(const [id,g]of this.active)if(!seen.has(id)){this.scene.remove(g);this.active.delete(id);}
    const chaseMat=this.chase.material as T.MeshBasicMaterial;chaseMat.opacity=.025+s.pressure*.17;
    this.chase.position.z=7-s.pressure*4.4;this.chase.position.y=1.5+Math.sin(this.time*2)*.3;
    if(!this.reduced&&!idle){this.camera.position.x+=(s.x*.38-this.camera.position.x)*Math.min(1,dt*3);this.camera.lookAt(s.x*.15,1,-10);}
    this.renderer.render(this.scene,this.camera);
  }
  private disposeObject(root:T.Object3D) {
    root.traverse(o=>{const m=o as T.Mesh;if(!m.isMesh)return;m.geometry.dispose();for(const mat of Array.isArray(m.material)?m.material:[m.material]){for(const v of Object.values(mat))if(v instanceof T.Texture)v.dispose();mat.dispose();}});
  }
  dispose() {
    this.disposed=true;this.observer.disconnect();this.renderer.domElement.removeEventListener('webglcontextlost',this.contextLost);
    this.geometries.forEach(g=>g.dispose());this.materials.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());this.environment?.dispose();
    this.renderer.dispose();this.renderer.domElement.remove();this.active.clear();
  }
}
