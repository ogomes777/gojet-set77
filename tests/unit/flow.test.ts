import {describe,it,expect} from 'vitest';
import {FlowEngine,replay,HZ,jumpHeight,MAX_TICKS,type Input} from '../../src/game/engine';
describe('GOJET FLOW simulation',()=>{
 it('replays an actual input stream to exactly the same state',()=>{
  const e=new FlowEngine(1977);
  for(let i=0;i<4500&&!e.state.over;i++){
   if(i%120===0)e.dispatch('right');
   if(i%120===60)e.dispatch('left');
   if(i%91===0)e.dispatch('jump');
   if(i%137===0)e.dispatch('duck');
   e.step();
  }
  expect(replay(e.seed,e.inputs,e.state.tick)).toEqual(e.state);
 });
 it('never generates a fully blocked row over a long city',()=>{
  const e=new FlowEngine(77);
  for(let d=0;d<30000;d+=120){
   e.state.distance=d;e.state.pressure=.1;e.state.battery=100;e.step();
   const rows=new Map<number,Set<number>>();
   for(const o of e.entities.filter(x=>['barrier','gate','van'].includes(x.kind))){
    if(!rows.has(o.distance))rows.set(o.distance,new Set());
    rows.get(o.distance)!.add(o.lane);
   }
   for(const lanes of rows.values())expect(lanes.size).toBeLessThan(3);
  }
 });
 it('caps scooter speed at 20 km/h',()=>{
  const e=new FlowEngine(1);e.state.distance=5000;e.state.speed=0;
  for(let i=0;i<HZ*20;i++){e.entities=[];e.step();}
  expect(e.state.speed*3.6).toBeLessThanOrEqual(20);
 });
 it('rejects impossible commands and invalid replay durations',()=>{
  expect(()=>replay(1,[{tick:0,action:'left'},{tick:0,action:'left'}],300)).toThrow();
  expect(()=>replay(1,[{tick:500,action:'right'}],300)).toThrow();
  expect(()=>replay(1,[{tick:1,action:'teleport'} as unknown as Input],300)).toThrow();
  expect(()=>replay(1,[],MAX_TICKS+1)).toThrow();
  expect(()=>replay(1,[{tick:9,action:'left'},{tick:2,action:'right'}],300)).toThrow();
 });
 it('recovers a collectible once and applies real wheel-distance units',()=>{
  const e=new FlowEngine(1);
  e.entities=[{id:999,kind:'coin',lane:0,distance:0,handled:false}];
  for(let i=0;i<10;i++)e.step();
  expect(e.state.coins).toBe(1);expect(e.state.distance).toBeGreaterThan(0);
 });
 it('distinguishes jumping, ducking and blocked vehicles',()=>{
  const make=(kind:'barrier'|'gate'|'van',action?:'jump'|'duck')=>{
   const e=new FlowEngine(1);e.entities=[{id:999,kind,lane:0,distance:1.6,handled:false}];e.state.speed=4;
   if(action)e.dispatch(action);for(let i=0;i<35;i++)e.step();return e;
  };
  expect(make('barrier').state.hits).toBe(1);
  expect(make('barrier','jump').state.hits).toBe(0);
  expect(make('gate','duck').state.hits).toBe(0);
  expect(make('van','jump').state.hits).toBe(1);
  const e=make('barrier','jump');expect(jumpHeight(e.state)).toBeGreaterThanOrEqual(0);
 });
 it('does not award points or simulate further after a run ends',()=>{
  const e=new FlowEngine(1);e.state.pressure=1;e.step();
  const state={...e.state};e.dispatch('right');e.step();expect(e.state).toEqual(state);
 });
 it('counts overlapping colliders once during invulnerability',()=>{
  const e=new FlowEngine(999);
  e.entities=[{id:900,kind:'barrier',lane:0,distance:.4,handled:false},{id:901,kind:'van',lane:0,distance:.4,handled:false}];
  e.step();expect(e.state.hits).toBe(1);expect(e.state.invincible).toBeGreaterThan(1);
 });
});
