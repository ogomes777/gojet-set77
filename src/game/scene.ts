import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FlowCity, LANE_WIDTH } from './city';
import { altitude, DUCK_TIME, gapToEntity, HZ, isPickup, isVehicle, JUMP_TIME, type FlowEngine, type Entity, type Kind, type State } from './engine';
import { FlowTraffic } from './traffic';
import { RIDERS, type Look } from './riders';

const UP = new T.Vector3(0,1,0);
const ROUGH = { roughness: .82 };
const TRAIL_NODES = 39;
const MOBILE_WIDTH = 650;
type Mesh = T.Mesh<T.BufferGeometry, T.Material>;
type PoseSide = {
  calf: Mesh; thigh: Mesh; upperArm: Mesh; forearm: Mesh;
  shoe: T.Vector3; grip: T.Vector3; knee: T.Vector3; hip: T.Vector3;
  shoulder: T.Vector3; elbow: T.Vector3; palm: Mesh;
};
type TrailPoint = { distance: number; x: number; altitude: number; boost: boolean };
type ViewEntity = { group: T.Group; kind: Kind };

export class FlowScene {
  readonly renderer: T.WebGLRenderer;
  readonly ready: Promise<void>;
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(54, 1, .13, 520);
  private readonly observer: ResizeObserver;
  private readonly geometries = new Set<T.BufferGeometry>();
  private readonly materials = new Set<T.Material>();
  private readonly textures = new Set<T.Texture>();
  private readonly city: FlowCity;
  private readonly traffic = new FlowTraffic();
  private readonly player = new T.Group();
  private readonly upper = new T.Group();
  private readonly drone = new T.Group();
  private readonly rotors = new Array<T.Group>();
  private readonly accessories = new Map<string,T.Group>();
  private readonly wheels: T.Group[] = [];
  private readonly limbs: PoseSide[] = [];
  private readonly entities = new Map<number,ViewEntity>();
  private readonly pickupPool = new Map<Kind,T.Group[]>();
  private readonly shadow: T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  private readonly trailGeometry = new T.BufferGeometry();
  private readonly trailMaterial = new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.76,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});
  private readonly trailVertices = new Float32Array(TRAIL_NODES * 6);
  private readonly trailColors = new Float32Array(TRAIL_NODES * 6);
  private readonly trail: TrailPoint[] = [];
  private readonly environment?: T.Texture;
  private readonly axis = new T.Vector3();
  private readonly baseCamera = new T.Vector3();
  private readonly ink = new T.Color('#26aed3');
  private readonly turbo = new T.Color('#59fffb');
  private readonly airtime = new T.Color('#db8aff');
  private readonly box = this.geometry(new T.BoxGeometry(1,1,1));
  private readonly ball = this.geometry(new T.SphereGeometry(1,14,11));
  private readonly pipe = this.geometry(new T.CapsuleGeometry(1,1,5,9));
  private readonly torus = this.geometry(new T.TorusGeometry(.32,.061,7,20));
  private readonly ring = this.geometry(new T.TorusGeometry(.44,.035,6,20));
  private readonly shirt = this.paint('#b5f36b');
  private readonly skin = this.paint('#b87950');
  private readonly hair = this.paint('#271b24');
  private readonly dark = this.paint('#172839');
  private readonly sole = this.paint('#f5ede2');
  private readonly gear = this.paint('#8495a3', {metalness:.28,roughness:.46});
  private readonly waist = this.paint('#40576b',{roughness:.94});
  private readonly cyan = this.paint('#66d7f4',{emissive:'#167edb',emissiveIntensity:.56});
  private readonly gold = this.paint('#ffd470',{metalness:.59,roughness:.27,emissive:'#c87718',emissiveIntensity:.45});
  private readonly green = this.paint('#b3fc72',{emissive:'#66da27',emissiveIntensity:.79});
  private readonly violet = this.paint('#d7a7ff',{emissive:'#ab50f6',emissiveIntensity:1.13});
  private readonly red = this.paint('#f88171',{emissive:'#f4343a',emissiveIntensity:.94});
  private disposed = false;
  private mobile = false;
  private time = 0;
  private lastDistance = -1;
  private tuck = 0;
  private landing = 0;
  private lastAltitude = 0;
  onLoss?: () => void;

  constructor(private readonly host: HTMLElement, private readonly reduced = false) {
    this.renderer = new T.WebGLRenderer({ alpha: false, antialias: !reduced && devicePixelRatio < 1.4, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = !reduced;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.domElement.setAttribute('aria-label','Circuito urbano 3D GOJET FLOW');
    this.renderer.domElement.setAttribute('role','img');
    this.renderer.domElement.addEventListener('webglcontextlost',this.contextLost);
    host.appendChild(this.renderer.domElement);
    const pmrem = new T.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room,.06).texture;
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = .33;
    pmrem.dispose();room.dispose();
    this.scene.fog = new T.Fog('#bcadaa',56,192);
    const ambient = new T.HemisphereLight('#e0f3ff','#887a72',1.36), key = new T.DirectionalLight('#fff1dc',2.15);
    const shadowSize=host.clientWidth<MOBILE_WIDTH?512:1024;
    key.castShadow=!reduced;
    key.shadow.mapSize.set(shadowSize,shadowSize);
    key.shadow.camera.left=-21;key.shadow.camera.right=21;
    key.shadow.camera.top=22;key.shadow.camera.bottom=-22;
    key.shadow.camera.near=.2;key.shadow.camera.far=119;
    key.shadow.normalBias=.045;key.shadow.bias=-.00025;key.shadow.radius=2.1;
    key.target.position.set(0,0,-17);
    this.scene.add(ambient,key,key.target);
    this.city = new FlowCity(this.scene,key,ambient);
    this.player.add(this.upper);this.scene.add(this.player);
    this.makeRider();
    this.makeDrone();
    this.makeTrail();

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 64;
    const ctx = shadowCanvas.getContext('2d')!;
    const mask = ctx.createRadialGradient(32,32,3,32,32,31);
    mask.addColorStop(0,'rgba(14,22,33,.94)');mask.addColorStop(.62,'rgba(14,22,33,.42)');mask.addColorStop(1,'rgba(14,22,33,0)');
    ctx.fillStyle=mask;ctx.fillRect(0,0,64,64);
    const shadowMap = new T.CanvasTexture(shadowCanvas);this.textures.add(shadowMap);
    const shadowMat = new T.MeshBasicMaterial({ map:shadowMap,transparent:true,opacity:.62,depthWrite:false });
    this.materials.add(shadowMat);
    this.shadow = new T.Mesh(this.geometry(new T.PlaneGeometry(1,1)),shadowMat);
    this.shadow.rotation.x=-Math.PI/2;this.shadow.position.y=.021;this.scene.add(this.shadow);
    this.observer = new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize();
    this.ready = this.loadScooter();
  }

  private contextLost = (e: Event) => { e.preventDefault(); if (!this.disposed) this.onLoss?.(); };

  private resize() {
    const width=this.host.clientWidth,height=this.host.clientHeight;
    if (!width||!height) return;
    this.mobile=width<MOBILE_WIDTH;
    const portrait=width/height<.88;
    this.camera.aspect=width/height;
    this.camera.fov=portrait?59:51;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,this.reduced?1:this.mobile?1.45:1.75));
    this.renderer.setSize(width,height);
    this.baseCamera.set(0,portrait?5.42:4.54,portrait?12.35:8.6);
    this.camera.position.copy(this.baseCamera);
    this.camera.lookAt(0,1.49,-9.2);
  }

  private geometry<G extends T.BufferGeometry>(geometry:G) {
    this.geometries.add(geometry);
    return geometry;
  }

  private paint(color:string, parameters:T.MeshStandardMaterialParameters=ROUGH) {
    const material=new T.MeshStandardMaterial({color,...parameters});
    this.materials.add(material);return material;
  }

  private shape(parent:T.Object3D, geometry:T.BufferGeometry, mat:T.Material, x=0,y=0,z=0,sx=1,sy=1,sz=1): Mesh {
    const mesh=new T.Mesh(geometry,mat);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);
    return mesh;
  }

  private placeBone(mesh:Mesh, from:T.Vector3, to:T.Vector3, radius:number) {
    this.axis.subVectors(to,from);
    const length=this.axis.length();
    mesh.position.copy(from).lerp(to,.5);
    mesh.scale.set(radius, length/3 + .025, radius);
    mesh.quaternion.setFromUnitVectors(UP,this.axis.normalize());
  }

  private makeRider() {
    this.shape(this.upper,this.ball,this.shirt,0,.281,.015,.343,.48,.226);
    this.shape(this.upper,this.ball,this.shirt,0,.055,-.036,.295,.24,.189);
    this.shape(this.upper,this.ball,this.skin,0,.704,-.07,.124,.21,.127);
    this.shape(this.upper,this.ball,this.skin,0,.916,-.134,.218,.267,.224);
    this.shape(this.upper,this.ball,this.hair,0,1.007,-.126,.233,.181,.224);
    this.shape(this.upper,this.ball,this.sole,0,1.074,-.126,.263,.191,.262);
    this.shape(this.upper,this.ball,this.gear,0,1.012,-.167,.249,.104,.263);
    this.shape(this.upper,this.box,this.cyan,0,1.061,.122,.128,.041,.024);
    this.shape(this.upper,this.ball,this.dark,0,.31,.232,.253,.367,.121);
    this.shape(this.upper,this.box,this.gear,0,.32,.349,.233,.058,.028);
    this.shape(this.upper,this.box,this.cyan,0,.32,.367,.105,.026,.016);
    this.shape(this.upper,this.ball,this.waist,0,-.067,.037,.263,.16,.173);
    for (const side of [-1,1]) {
      const shoe=new T.Vector3(side*.14,.44,side===-1?-.011:.42);
      this.shape(this.player,this.ball,this.dark,shoe.x,.363,shoe.z-.053,.108,.103,.258);
      this.shape(this.player,this.ball,this.sole,shoe.x,.312,shoe.z-.07,.113,.048,.261);
      const grip=new T.Vector3(side*.405,1.78,-.614);
      this.limbs.push({
        shoe,grip,knee:new T.Vector3(),hip:new T.Vector3(),shoulder:new T.Vector3(),elbow:new T.Vector3(),
        calf:this.shape(this.player,this.pipe,this.waist),
        thigh:this.shape(this.player,this.pipe,this.waist),
        upperArm:this.shape(this.player,this.pipe,this.shirt),
        forearm:this.shape(this.player,this.pipe,this.skin),
        palm:this.shape(this.player,this.ball,this.dark,grip.x,grip.y,grip.z,.091,.073,.103),
      });
    }
    for (const rider of RIDERS) {
      const detail=new T.Group();this.upper.add(detail);this.accessories.set(rider.id,detail);
      if (rider.id === 'lia') {
        for (const side of [-1,1]) {
          for (let i=0;i<4;i++) this.shape(detail,this.ball,this.hair,side*(.194+i*.018),.89-i*.109,.055+i*.023,.058,.092,.061);
          this.shape(detail,this.ball,this.cyan,side*.255,.478,.14,.058,.028,.049);
        }
      } else if (rider.id === 'kai') {
        this.shape(detail,this.ball,this.dark,0,.951,-.269,.208,.079,.116);
        this.shape(detail,this.box,this.cyan,0,.939,-.369,.275,.036,.014);
        this.shape(detail,this.box,this.cyan,.131,.292,.345,.037,.37,.026).rotation.z=-.15;
      } else {
        for (let i=0;i<7;i++) this.shape(detail,this.ball,this.hair,Math.sin(i*.93)*.188,.893+Math.cos(i)*.056,.059,.080,.091,.078);
        this.shape(detail,this.box,this.red,0,.43,.332,.205,.095,.038);
      }
    }
  }

  private async loadScooter() {
    try {
      const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
      const {scene:model}=await loader.loadAsync('/product/jet-rig.glb');
      if (this.disposed) { this.disposeObject(model);return; }
      model.updateMatrixWorld(true);
      const pivots:[string,number[]][]=[['wheel_front',[-.435,.142,0]],['wheel_rear',[.435,.118,0]],['kickstand',[-.0197,.184,-.1051]]];
      for (const [prefix,pos] of pivots) {
        const pivot=new T.Group();pivot.position.fromArray(pos);model.add(pivot);pivot.updateMatrixWorld(true);
        const parts:T.Object3D[]=[];
        model.traverse(object=>{if ((object as T.Mesh).isMesh&&object.name.startsWith(prefix)) parts.push(object);});
        parts.forEach(object=>pivot.attach(object));
        if (prefix==='kickstand') pivot.rotation.z=118*Math.PI/180;else this.wheels.push(pivot);
      }
      model.traverse(object=>{
        const mesh=object as T.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow=true;
        this.geometries.add(mesh.geometry);
        for (const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]) {
          this.materials.add(mat);
          for (const value of Object.values(mat)) if (value instanceof T.Texture) this.textures.add(value);
        }
      });
      model.rotation.y=-Math.PI/2;model.scale.setScalar(1.8);this.player.add(model);
    } catch {
      if (this.disposed) return;
      const tire=this.geometry(new T.TorusGeometry(.25,.075,8,18));
      const deck=this.paint('#53a4e2',{roughness:.4,metalness:.27});
      for (const z of [-.78,.78]) this.shape(this.player,tire,this.dark,0,.26,z).rotation.y=Math.PI/2;
      this.shape(this.player,this.box,deck,0,.25,.1,.31,.14,1.45);
      this.placeBone(this.shape(this.player,this.pipe,deck),new T.Vector3(0,.31,-.78),new T.Vector3(0,1.77,-.65),.074);
      this.shape(this.player,this.box,this.dark,0,1.77,-.64,.93,.075,.08);
    }
  }

  private makeDrone() {
    this.shape(this.drone,this.ball,this.dark,0,0,0,.57,.19,.39);
    this.shape(this.drone,this.ball,this.gear,0,.084,0,.37,.153,.30);
    this.shape(this.drone,this.ball,this.violet,0,-.092,-.11,.175,.090,.193);
    this.shape(this.drone,this.box,this.cyan,0,.032,.351,.176,.043,.020);
    for (const side of [-1,1]) {
      this.shape(this.drone,this.box,this.gear,side*.56,.016,.044,.62,.070,.14);
      this.shape(this.drone,this.box,this.red,side*.35,.01,.292,.142,.047,.034);
      const unit=new T.Group();unit.position.set(side*.72,.043,.07);this.drone.add(unit);
      this.shape(unit,this.ring,this.gear,0,0,0,.81,.81,.74).rotation.x=Math.PI/2;
      this.shape(unit,this.ball,this.dark,0,-.03,0,.148,.10,.148);
      const rotor=new T.Group();unit.add(rotor);this.rotors.push(rotor);
      this.shape(rotor,this.box,this.gear,0,.018,0,.648,.026,.081);
      this.shape(rotor,this.box,this.gear,0,.018,0,.081,.026,.648);
    }
    this.scene.add(this.drone);
  }

  private makeTrail() {
    const index:number[]=[];
    for (let i=0;i<TRAIL_NODES-1;i++) {
      const t=i*2;index.push(t,t+1,t+2,t+1,t+3,t+2);
    }
    this.trailGeometry.setIndex(index);
    this.trailGeometry.setAttribute('position',new T.BufferAttribute(this.trailVertices,3).setUsage(T.DynamicDrawUsage));
    this.trailGeometry.setAttribute('color',new T.BufferAttribute(this.trailColors,3).setUsage(T.DynamicDrawUsage));
    this.trailGeometry.setDrawRange(0,0);
    this.geometries.add(this.trailGeometry);this.materials.add(this.trailMaterial);
    const mesh=new T.Mesh(this.trailGeometry,this.trailMaterial);
    mesh.frustumCulled=false;this.scene.add(mesh);
  }

  private updateTrail(s:State,height:number,idle:boolean) {
    if(s.distance<this.lastDistance||idle) this.trail.length=0;
    const current={distance:s.distance,x:s.x*LANE_WIDTH,altitude:height,boost:s.nitro>0};
    if (!idle && (!this.trail.length || s.distance-this.trail[0].distance>=.26)) {
      this.trail.unshift(current);
      if (this.trail.length>TRAIL_NODES-1) this.trail.pop();
    }
    const count=idle?0:this.trail.length+1;
    this.trailGeometry.setDrawRange(0,Math.max(0,(count-1)*6));
    for(let i=0;i<count;i++){
      const p=i?this.trail[i-1]:current, age=1-(i/(count+.2));
      const width=(p.boost?.39:.145)*age;
      const y=p.altitude+.043;
      const z=s.distance-p.distance+.77;
      this.trailVertices.set([p.x-width,y,z,p.x+width,y,z],i*6);
      const color=p.altitude>2.85?this.airtime:p.boost?this.turbo:this.ink;
      const alpha=age*age;
      this.trailColors.set([color.r*alpha,color.g*alpha,color.b*alpha,color.r*alpha,color.g*alpha,color.b*alpha],i*6);
    }
    this.trailGeometry.attributes.position.needsUpdate=true;this.trailGeometry.attributes.color.needsUpdate=true;
  }

  private makePickup(kind: Kind) {
    const existing=this.pickupPool.get(kind)?.pop();
    if (existing) return existing;
    const group=new T.Group();
    if (kind==='coin') {
      this.shape(group,this.torus,this.gold);
      this.shape(group,this.ball,this.gold,0,0,0,.258,.258,.055);
      this.shape(group,this.box,this.sole,0,0,.06,.071,.29,.025).rotation.z=-.31;
    } else {
      const mat=kind==='battery'?this.green:kind==='lift'?this.violet:kind==='nitro'?this.cyan:this.red;
      this.shape(group,this.ring,mat,0,0,0,1.27,1.27,1);
      this.shape(group,this.ball,this.dark,0,0,0,.414,.414,.131);
      if (kind==='battery') {
        this.shape(group,this.box,mat,0,0,.15,.38,.46,.07);
        this.shape(group,this.box,mat,0,.25,.15,.16,.083,.068);
        this.shape(group,this.box,this.dark,0,.025,.194,.22,.055,.016);
        this.shape(group,this.box,this.dark,0,.025,.194,.060,.22,.016);
      } else if (kind==='lift') {
        this.shape(group,this.box,mat,-.121,.087,.18,.32,.090,.069).rotation.z=.63;
        this.shape(group,this.box,mat,.121,.087,.18,.32,.090,.069).rotation.z=-.63;
        this.shape(group,this.box,mat,0,-.117,.183,.134,.130,.064).rotation.z=Math.PI/4;
      } else if (kind==='nitro') {
        this.shape(group,this.box,mat,-.041,.114,.176,.108,.246,.069).rotation.z=-.39;
        this.shape(group,this.box,mat,.048,-.055,.176,.110,.239,.069).rotation.z=-.39;
      } else {
        const hook=this.shape(group,this.torus,mat,0,-.085,.178,.66,.70,1);
        hook.rotation.z=Math.PI/2;
        this.shape(group,this.box,this.sole,.194,.129,.193,.09,.11,.058);
        this.shape(group,this.box,this.sole,-.194,.129,.193,.09,.11,.058);
      }
    }
    return group;
  }

  private syncEntities(engine:FlowEngine) {
    const s=engine.state, visible=new Set<number>();
    for (const entity of engine.entities) {
      const gap=gapToEntity(entity,s.distance);
      const pickup=isPickup(entity.kind);
      if (gap>154 || gap<-5.5 || (entity.handled&&pickup)) continue;
      if (entity.airborne&&s.flight<=0) continue;
      visible.add(entity.id);
      const group=this.entities.get(entity.id)?.group ?? this.addEntity(entity);
      let y=0;
      if (pickup) y=(entity.airborne?5.67:entity.height??1.09)+Math.sin(this.time*4+entity.id)*.13;
      group.position.set(entity.lane*LANE_WIDTH,y,-gap);
      group.rotation.set(0,pickup?Math.sin(this.time*2.7+entity.id)*.81:0,entity.kind==='bike'?Math.sin(this.time*3.3+entity.id)*.062:0);
    }
    for (const [id,entity] of this.entities) {
      if (visible.has(id)) continue;
      entity.group.removeFromParent();this.entities.delete(id);
      if (isPickup(entity.kind)) {
        const pool=this.pickupPool.get(entity.kind)??[];
        pool.push(entity.group);this.pickupPool.set(entity.kind,pool);
      } else this.traffic.release(entity.kind,entity.group);
    }
  }

  private addEntity(entity:Entity) {
    const group=isPickup(entity.kind)?this.makePickup(entity.kind):this.traffic.get(entity.kind,entity.id);
    if (isVehicle(entity.kind) && !group.getObjectByName('contact-shadow')) {
      group.children.forEach(object=>{object.castShadow=true;});
      const shadow=new T.Mesh(this.shadow.geometry,this.shadow.material.clone());
      shadow.name='contact-shadow';shadow.rotation.x=-Math.PI/2;
      shadow.material.opacity=.49;this.materials.add(shadow.material);
      shadow.position.y=.020;
      shadow.scale.set(entity.kind==='bike'?1.3:3.6,entity.kind==='truck'?8.8:entity.kind==='bike'?2.7:5.1,1);
      group.add(shadow);
    }
    this.scene.add(group);this.entities.set(entity.id,{group,kind:entity.kind});
    return group;
  }

  private pose(s:State,height:number,dt:number,idle:boolean) {
    const steering=s.lane-s.x;
    const jump=s.jump>0?Math.sin((1-s.jump/JUMP_TIME)*Math.PI):0;
    const duck=s.duck>0?Math.min(1,(DUCK_TIME-s.duck)/.09,s.duck/.16):0;
    if (this.lastAltitude>.09&&height<=.09) this.landing=.22;
    this.lastAltitude=height;
    this.landing=Math.max(0,this.landing-dt);
    this.tuck=T.MathUtils.damp(this.tuck,duck+this.landing*.80,14,dt);
    const sway=(idle?.020:.009)*Math.sin(this.time*5);
    this.player.position.set(s.x*LANE_WIDTH,height,0);
    this.player.rotation.set(jump*.12 - this.landing*.16, steering*.096, -steering*.27);
    this.upper.position.set(sway+steering*.095,1.21-this.tuck*.38-jump*.128,.23+this.tuck*.28);
    this.upper.rotation.set(-.17 - this.tuck*.78 - s.nitro*.027 + jump*.10,steering*.14,steering*.21);
    this.upper.updateMatrix();
    for (let i=0;i<this.limbs.length;i++) {
      const side=i===0?-1:1, leg=this.limbs[i];
      leg.hip.set(side*.147,-.084,.008).applyMatrix4(this.upper.matrix);
      leg.knee.set(side*(.192+this.tuck*.106), .82-this.tuck*.18+i*.031, leg.shoe.z-.20-this.tuck*.285-jump*.06);
      leg.shoulder.set(side*.262,.548,-.032).applyMatrix4(this.upper.matrix);
      leg.elbow.copy(leg.shoulder).lerp(leg.grip,.50);
      leg.elbow.x+=side*(.115+this.tuck*.13);leg.elbow.y-=.13+this.tuck*.12;
      this.placeBone(leg.thigh,leg.hip,leg.knee,.163);
      this.placeBone(leg.calf,leg.knee,leg.shoe,.125);
      this.placeBone(leg.upperArm,leg.shoulder,leg.elbow,.114);
      this.placeBone(leg.forearm,leg.elbow,leg.grip,.089);
    }
    this.shadow.position.x=s.x*LANE_WIDTH;
    this.shadow.material.opacity=.72/(1+height*.95);
    this.shadow.scale.set(1.35+height*.28,2.58+height*.31,1);
    this.wheels.forEach((wheel,i)=>wheel.rotation.z=-s.distance/(i===0?.1425:.1185));
  }

  update(engine:FlowEngine,look:Look,dt:number,idle=false) {
    if (this.disposed) return;
    this.time+=Math.min(dt,.07);
    const s=engine.state,height=altitude(s);
    this.city.update(s.distance,s.tick/HZ);
    this.shirt.color.set(look.color);this.skin.color.set(look.skin);
    this.hair.color.set((RIDERS.find(rider=>rider.id===look.rider)??RIDERS[0]).hair);
    this.accessories.forEach((group,id)=>{group.visible=id===look.rider;});
    this.pose(s,height,dt,idle);
    this.syncEntities(engine);
    this.updateTrail(s,height,idle);
    this.lastDistance=s.distance;
    this.drone.visible=!idle&&s.distance>3;
    this.drone.position.set(s.x*LANE_WIDTH*.64-1.05+Math.sin(this.time*2.3)*.26,1.12+s.pressure*.45+height*.27+Math.sin(this.time*6)*.11,6.2-s.pressure*4.6);
    this.drone.rotation.z=Math.sin(this.time*3)*.12;
    this.rotors.forEach((rotor,i)=>rotor.rotation.y=this.time*(i?54:-54));
    const motion=this.reduced?0:1, speed=Math.min(1, s.speed/24);
    const cameraX=(s.x*(this.mobile?.58:.87)*motion)+(this.mobile?.13:.64);
    const cameraY=this.baseCamera.y+height*.62;
    const cameraZ=this.baseCamera.z+motion*(speed*.52+Math.min(s.nitro,.75)*.57);
    this.camera.position.x=T.MathUtils.damp(this.camera.position.x,cameraX,4.6,dt);
    this.camera.position.y=T.MathUtils.damp(this.camera.position.y,cameraY,5,dt);
    this.camera.position.z=T.MathUtils.damp(this.camera.position.z,cameraZ,4.6,dt);
    this.camera.lookAt(s.x*.65,1.33+height*.42,-10.5);
    this.renderer.render(this.scene,this.camera);
  }

  private disposeObject(root:T.Object3D) {
    root.traverse(object=>{
      const mesh=object as T.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]) {
        for (const value of Object.values(mat)) if (value instanceof T.Texture) value.dispose();
        mat.dispose();
      }
    });
  }

  dispose() {
    this.disposed=true;this.observer.disconnect();this.renderer.domElement.removeEventListener('webglcontextlost',this.contextLost);
    this.city.dispose();this.traffic.dispose();
    this.geometries.forEach(geometry=>geometry.dispose());
    this.materials.forEach(material=>material.dispose());
    this.textures.forEach(tex=>tex.dispose());this.environment?.dispose();
    this.renderer.dispose();this.renderer.domElement.remove();this.entities.clear();this.pickupPool.clear();this.scene.clear();
  }
}
