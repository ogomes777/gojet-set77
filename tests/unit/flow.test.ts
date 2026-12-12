import { describe, expect, it } from 'vitest';
import { altitude, courseSpeed, FlowEngine, gapToEntity, HZ, isPickup, MAX_TICKS, replay, type Action, type Entity, type Input, type Kind } from '../../src/game/engine';
import { replay as replayV1 } from '../../src/game/engine-v1';

function makeEntity(kind:Kind, distance:number, lane=0, airborne=false):Entity {
  return { id:999,kind,lane,distance,airborne,handled:false };
}
function step(engine:FlowEngine,ticks:number) {
  for(let i=0;i<ticks;i++) engine.step();
}
function encounter(kind:Kind, action?:Action) {
  const game=new FlowEngine(1);
  game.entities=[makeEntity(kind,5.9)];
  game.state.speed=6.5;
  if(action)game.dispatch(action);
  step(game,69);
  return game.state;
}

describe('GOJET FLOW urban circuit',()=>{
  it('replays an input stream to exactly the same state',()=>{
    const game=new FlowEngine(1977);
    for(let i=0;i<4500&&!game.state.over;i++){
      if(i%120===0)game.dispatch('right');
      if(i%120===60)game.dispatch('left');
      if(i%91===0)game.dispatch('jump');
      if(i%137===0)game.dispatch('duck');
      game.step();
    }
    expect(replay(game.seed,game.inputs,game.state.tick)).toEqual(game.state);
  });

  it('keeps v1 replay scoring available for old tickets',()=>{
    expect(replayV1(77,[],120).score).toBe(50);
    expect(replay(77,[],120).score).toBeGreaterThan(100);
  });

  it('always builds a connected unblocked route through traffic',()=>{
    const game=new FlowEngine(77);
    let previousSafe=new Set([-1,0,1]);
    let previousRow=0;
    const rows=new Map<number,Set<number>>();
    for(let distance=0;distance<15000;distance+=110) {
      game.state.distance=distance;
      game.state.pressure=.1;
      game.state.battery=100;
      game.step();
      for(const entity of game.entities.filter(e=>!isPickup(e.kind)&&e.distance>previousRow)) {
        if(!rows.has(entity.distance))rows.set(entity.distance,new Set());
        rows.get(entity.distance)!.add(entity.lane);
      }
      for (const [row,blocked] of rows) {
        const reachable=[-1,0,1].filter(lane=>!blocked.has(lane)&&[...previousSafe].some(from=>Math.abs(from-lane)<=1));
        expect(reachable.length).toBeGreaterThan(0);
        previousSafe=new Set(reachable);
        previousRow=row;
      }
      rows.clear();
    }
  });

  it('accelerates with distance and score while keeping a finite arcade ceiling',()=>{
    const initial=courseSpeed(0,0);
    expect(initial*3.6).toBeCloseTo(23);
    expect(courseSpeed(850,55000)).toBeGreaterThan(courseSpeed(850,0));
    expect(courseSpeed(6200,500000)*3.6).toBeGreaterThan(85);
    expect(courseSpeed(100000,5000000)*3.6).toBeLessThanOrEqual(92);
  });

  it('closes on oncoming traffic faster than the road and on the van more slowly',()=>{
    for(const kind of ['car','bike','truck'] as const)expect(gapToEntity(makeEntity(kind,60),0)).toBeGreaterThan(60);
    expect(gapToEntity(makeEntity('van',60),0)).toBeLessThan(60);
    expect(gapToEntity(makeEntity('car',60),60)).toBe(0);
  });

  it('clears a low car with a timed jump and keeps trucks as sidestep hazards',()=>{
    expect(encounter('car').hits).toBe(1);
    expect(encounter('car','jump').hits).toBe(0);
    expect(encounter('truck','jump').hits).toBe(1);
    expect(encounter('truck','right').hits).toBe(0);
  });

  it('clears a lowered gate by ducking and allows fast landing into a slide',()=>{
    expect(encounter('gate').hits).toBe(1);
    const game=new FlowEngine(4);
    game.entities=[makeEntity('gate',4.1)];
    game.state.speed=6;
    game.dispatch('jump');
    step(game,12);
    expect(altitude(game.state)).toBeGreaterThan(1);
    expect(game.dispatch('duck')).toBe(true);
    expect(altitude(game.state)).toBe(0);
    step(game,41);
    expect(game.state.hits).toBe(0);
  });

  it('makes nitro faster and clears traffic without raising drone pressure',()=>{
    const game=new FlowEngine(1);
    game.entities=[makeEntity('nitro',0),{...makeEntity('truck',10),id:1000}];
    const control=new FlowEngine(1);
    control.entities=[];
    step(game,HZ*2);step(control,HZ*2);
    expect(game.state.nitro).toBeGreaterThan(0);
    expect(game.state.speed).toBeGreaterThan(control.state.speed*1.15);
    expect(game.state.hits).toBe(0);
    expect(game.state.pressure).toBeLessThan(control.state.pressure);
  });

  it('collects sky coins only during flight and lands after the power ends',()=>{
    const powered=new FlowEngine(12), control=new FlowEngine(12);
    const skyCoin={...makeEntity('coin',10,0,true),id:1000};
    powered.entities=[makeEntity('lift',0),skyCoin];
    control.entities=[{...skyCoin}];
    step(powered,2*HZ);step(control,2*HZ);
    expect(altitude(powered.state)).toBeGreaterThan(5);
    expect(powered.state.coins).toBeGreaterThan(control.state.coins);
    expect(control.state.coins).toBe(0);
    step(powered,5*HZ);
    expect(powered.state.flight).toBe(0);
    expect(altitude(powered.state)).toBe(0);
  });

  it('consumes a shield on impact, then ends when the drone reaches the rider',()=>{
    const game=new FlowEngine(1);
    game.state.pressure=.90;
    game.entities=[makeEntity('battery',0),{...makeEntity('truck',.4),id:1000}];
    expect(game.state.guard).toBe(false);
    game.step();
    expect(game.state.guard).toBe(false);
    expect(game.state.hits).toBe(0);
    expect(game.events.map(event=>event.type)).toContain('guard');
    step(game,90);
    game.entities=[makeEntity('truck',game.state.distance+1)];
    game.step();
    expect(game.state.hits).toBe(1);
    expect(game.state.reason).toBe('static');
    const end={...game.state};
    game.step();
    expect(game.state).toEqual(end);
  });

  it('rejects impossible commands and invalid replay durations',()=>{
    expect(()=>replay(1,[{tick:0,action:'left'},{tick:0,action:'left'}],300)).toThrow();
    expect(()=>replay(1,[{tick:500,action:'right'}],300)).toThrow();
    expect(()=>replay(1,[{tick:1,action:'teleport'} as unknown as Input],300)).toThrow();
    expect(()=>replay(1,[],MAX_TICKS+1)).toThrow();
    expect(()=>replay(1,[{tick:9,action:'left'},{tick:2,action:'right'}],300)).toThrow();
  });
});
