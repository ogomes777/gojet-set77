import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Vehicle, type Kind } from './engine';

type Paint = 'body' | 'chrome' | 'rubber' | 'glass' | 'front' | 'rear' | 'cargo' | 'seat';
type Station = [z: number, width: number, bottom: number, top: number];
const PAINTS = ['#1a698e', '#9a453a', '#bdc6cc', '#46596e', '#77a295'];
const ROTATION = new T.Matrix4().makeRotationZ(Math.PI / 2);

function shell(stations: Station[]) {
  const vertices: number[] = [], indices: number[] = [];
  for (const [z, width, bottom, top] of stations) {
    const w = width / 2, mid = top - (top - bottom) * .18;
    vertices.push(-w*.84,bottom,z, w*.84,bottom,z, w,bottom+(top-bottom)*.27,z, w,mid,z,
      w*.77,top,z, -w*.77,top,z, -w,mid,z, -w,bottom+(top-bottom)*.27,z);
  }
  for (let row = 0; row < stations.length - 1; row++) {
    for (let face = 0; face < 8; face++) {
      const a = row * 8 + face, b = row * 8 + (face + 1) % 8;
      indices.push(a, b, a+8, b, b+8, a+8);
    }
  }
  const end = (stations.length - 1) * 8;
  for (let i = 1; i < 7; i++) indices.push(0,i+1,i,end,end+i,end+i+1);
  const buffer = new T.BufferGeometry();
  buffer.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));buffer.setIndex(indices);
  const flat = buffer.toNonIndexed();buffer.dispose();flat.computeVertexNormals();return flat;
}

class VehicleParts {
  private readonly parts = new Map<Paint, T.BufferGeometry[]>();
  add(paint: Paint, geometry: T.BufferGeometry) {
    let list = this.parts.get(paint);
    if (!list) this.parts.set(paint, list = []);
    if (geometry.index) {
      list.push(geometry.toNonIndexed());
      geometry.dispose();
    } else list.push(geometry);
  }

  box(paint: Paint, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(paint, new T.BoxGeometry(w, h, d).translate(x, y, z));
  }

  wheel(x: number, y: number, z: number, radius: number, width: number) {
    this.add('rubber', new T.CylinderGeometry(radius, radius, width, 14).applyMatrix4(ROTATION).translate(x, y, z));
    this.add('chrome', new T.CylinderGeometry(radius*.65, radius*.65, width + .018, 10).applyMatrix4(ROTATION).translate(x, y, z));
    this.add('seat', new T.CylinderGeometry(radius*.25, radius*.25, width + .035, 8).applyMatrix4(ROTATION).translate(x, y, z));
  }

  finish() {
    const parts = new Map<Paint, T.BufferGeometry>();
    for (const [paint, list] of this.parts) {
      // Procedural lofts and stock geometry have different attributes. Only normals
      // and positions are used on the solid paint passes.
      list.forEach(geometry => geometry.deleteAttribute('uv'));
      parts.set(paint, mergeGeometries(list));
      list.forEach(geometry => geometry.dispose());
    }
    return parts;
  }
}

function vehicleForm(kind: Vehicle) {
  const p = new VehicleParts();
  if (kind === 'bike') {
    p.wheel(0,.34,.76,.34,.23);p.wheel(0,.34,-.70,.34,.25);
    p.add('body', shell([[-.88,.34,.45,.58],[-.48,.48,.51,.79],[.11,.57,.48,.96],[.42,.40,.52,.86],[.65,.36,.63,.71]]));
    p.box('seat',0,.83,-.38,.36,.11,.61);
    p.box('chrome',0,.55,.51,.17,.18,.9);
    p.box('chrome',0,.95,.43,.70,.065,.06);
    p.box('front',0,.77,.62,.32,.13,.065);
    p.box('rear',0,.73,-.88,.29,.085,.045);
    p.add('seat', new T.CapsuleGeometry(.22,.30,3,8).rotateX(.42).translate(0,1.00,-.19));
    p.add('glass', new T.SphereGeometry(.17,10,8).translate(0,1.34,.025));
    return p.finish();
  }
  const tall = kind === 'truck', van = kind === 'van';
  const width = tall ? 2.32 : van ? 2.02 : 1.88;
  const half = tall ? 3.45 : van ? 2.1 : 1.91;
  const wheelRadius = tall ? .46 : .34;
  const axle = tall ? [-2.3,-1.53,1.80] : [-half+.65,half-.60];
  for (const x of [-width*.46,width*.46]) {
    for (const z of axle) p.wheel(x,wheelRadius,z,wheelRadius,tall?.33:.22);
  }
  p.add('body', shell([[-half,width*.87,.25,.72],[-half+.34,width,.26,.91],
    [half-.42,width,.26,.98],[half,width*.90,.28,.75]]));
  if (tall) {
    p.add('cargo', shell([[-3.39,2.27,.79,2.75],[.77,2.27,.79,2.75]]));
    p.add('body', shell([[.91,2.13,.72,2.31],[2.09,2.18,.67,2.36],[3.11,2.11,.67,2.26],[3.4,2.00,.64,1.98]]));
    p.box('glass',0,1.86,3.285,1.78,.48,.08);
    p.box('chrome',0,.88,3.458,1.39,.26,.04);
    for (let i=0;i<8;i++) {
      const z=-3.26+i*.49;
      for(const side of [-1,1]) p.box('chrome',side*1.14,1.59,z,.02,1.55,.024);
    }
  } else if (van) {
    p.add('body', shell([[-2.03,1.89,.66,2.08],[.62,1.87,.69,2.11],[1.17,1.82,.67,2.03],[1.79,1.85,.65,1.44]]));
    p.box('glass',0,1.6,-2.06,1.49,.39,.07);
    p.box('chrome',0,1.21,-2.09,.025,.54,.04);
  } else {
    p.add('glass', shell([[-1.21,1.71,.76,.86],[-.50,1.57,.81,1.40],[.44,1.54,.83,1.40],[1.08,1.73,.76,.86]]));
    p.add('body', shell([[-.50,1.59,1.34,1.415],[.41,1.56,1.34,1.415]]));
    p.box('chrome',0,.48,1.921,1.13,.14,.045);
    for (const x of [-.80,.80]) p.box('body',x,1.04,.02,.074,.43,.11);
  }
  for (const x of [-width*.33,width*.33]) {
    p.box('front',x,.69,half+.018,width*.21,.14,.04);
    p.box('rear',x,.62,-half-.015,width*.19,.115,.05);
  }
  p.box('chrome',0,.42,-half-.02,.37,.13,.043);
  return p.finish();
}

export class FlowTraffic {
  private readonly styles = new Map<Vehicle, Map<Paint,T.BufferGeometry>>();
  private readonly paint: Record<Exclude<Paint,'body'>,T.MeshStandardMaterial> = {
    chrome: new T.MeshStandardMaterial({color:'#88969f',metalness:.51,roughness:.35}),
    rubber: new T.MeshStandardMaterial({color:'#171e25',roughness:.98}),
    glass: new T.MeshStandardMaterial({color:'#284557',metalness:.39,roughness:.23}),
    front: new T.MeshStandardMaterial({color:'#fff1d7',emissive:'#ffe1ae',emissiveIntensity:1.38}),
    rear: new T.MeshStandardMaterial({color:'#ef5941',emissive:'#fb3b29',emissiveIntensity:.87}),
    cargo: new T.MeshStandardMaterial({color:'#b9c1c3',metalness:.25,roughness:.53}),
    seat: new T.MeshStandardMaterial({color:'#303948',roughness:.87}),
  };
  private readonly colors = PAINTS.map(color=>new T.MeshStandardMaterial({color,roughness:.25,metalness:.48}));
  private readonly blocker = new T.BoxGeometry(1,1,1);
  private readonly obstaclePaint = {
    metal: new T.MeshStandardMaterial({color:'#444e56',metalness:.23,roughness:.68}),
    white: new T.MeshStandardMaterial({color:'#e4e1d6',roughness:.64}),
    orange: new T.MeshStandardMaterial({color:'#d97b22',roughness:.66}),
    amber: new T.MeshStandardMaterial({color:'#fff077',emissive:'#ff973a',emissiveIntensity:1.45}),
    red: new T.MeshStandardMaterial({color:'#fa5940',emissive:'#fa3d24',emissiveIntensity:.7}),
  };
  private readonly pool = new Map<Kind,T.Group[]>();

  get(kind: Vehicle | 'gate' | 'barrier', id: number) {
    const pooled = this.pool.get(kind)?.pop();
    if (pooled) {
      if (kind !== 'gate' && kind !== 'barrier')
        ((pooled.children[0] as T.Mesh).material = this.colors[id % this.colors.length]);
      return pooled;
    }
    const g = new T.Group();
    if (kind === 'gate' || kind === 'barrier') {
      const p = this.obstaclePaint;
      const box=(m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>{
        const mesh=new T.Mesh(this.blocker,m);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);g.add(mesh);return mesh;
      };
      if (kind === 'gate') {
        for (const side of [-1,1]) {
          box(p.metal,side*1.37,1.24,0,.102,2.48,.14);
          box(p.orange,side*1.37,.12,0,.28,.24,.25);
          box(p.red,side*1.12,2.26,.211,.23,.10,.042);
        }
        box(p.metal,0,2.27,0,2.86,.45,.32);
        box(p.orange,0,2.281,.17,2.52,.28,.025);
        for(let i=0;i<7;i++)box(p.white,-.96+i*.32,2.28,.20,.095,.28,.027).rotation.z=-.49;
      } else {
        for(const x of [-.88,.88])box(p.metal,x,.13,0,.20,.26,.52);
        box(p.orange,0,.44,0,2.03,.54,.27);
        for(let i=0;i<6;i++)box(p.white,-.84+i*.335,.44,.147,.10,.50,.035).rotation.z=-.47;
        for(const x of [-.89,.89])box(p.amber,x,.78,0,.13,.16,.14);
      }
      return g;
    }
    let form = this.styles.get(kind);
    if (!form) { form = vehicleForm(kind);this.styles.set(kind,form); }
    // Body is first so the paint stays correct when models are reused.
    const body = new T.Mesh(form.get('body'), this.colors[id % this.colors.length]);
    g.add(body);
    for (const [paint,geo] of form) if (paint !== 'body') g.add(new T.Mesh(geo,this.paint[paint]));
    return g;
  }

  release(kind: Kind, instance: T.Group) {
    let pool = this.pool.get(kind);
    if (!pool) this.pool.set(kind,pool=[]);
    pool.push(instance);
  }

  dispose() {
    this.styles.forEach(style=>style.forEach(geometry=>geometry.dispose()));
    Object.values(this.paint).forEach(material=>material.dispose());
    Object.values(this.obstaclePaint).forEach(material=>material.dispose());
    this.colors.forEach(material=>material.dispose());
    this.blocker.dispose();this.pool.clear();
  }
}
