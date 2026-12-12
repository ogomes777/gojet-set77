/**
 * GOJET FLOW ruleset 1. Pure, deterministic 60 Hz simulation shared by browser and server.
 * Distances in metres; speed in m/s. No DOM, clocks, random(), network or renderer here.
 * All riders share the same hitbox and abilities. Cosmetics never affect the score.
 */
export const RULESET = 1;
export const HZ = 60;
export const DT = 1 / HZ;
export const MAX_TICKS = 20 * 60 * HZ;
export type Action = 'left' | 'right' | 'jump' | 'duck';
export type Kind = 'coin' | 'battery' | 'magnet' | 'barrier' | 'gate' | 'van';
export type EndReason = 'static' | 'battery' | 'complete';
export interface Input { tick: number; action: Action }
export interface Entity { id: number; kind: Kind; lane: number; distance: number; handled: boolean }
export interface State {
  tick: number; distance: number; speed: number; lane: number; x: number;
  jump: number; duck: number; battery: number; pressure: number; invincible: number;
  magnet: number; score: number; coins: number; hits: number; streak: number; bestStreak: number;
  cleared: number; level: number; over: boolean; reason?: EndReason;
}
export interface GameEvent { type: 'coin' | 'battery' | 'magnet' | 'hit' | 'clear' | 'end'; value?: number }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function jumpHeight(s: State) { return s.jump > 0 ? Math.sin((1 - s.jump / 0.85) * Math.PI) * 0.86 : 0; }
export class FlowEngine {
  readonly seed: number;
  state: State = { tick: 0, distance: 0, speed: 0, lane: 0, x: 0, jump: 0, duck: 0, battery: 100,
    pressure: 0.16, invincible: 0, magnet: 0, score: 0, coins: 0, hits: 0, streak: 0, bestStreak: 0,
    cleared: 0, level: 1, over: false };
  entities: Entity[] = [];
  inputs: Input[] = [];
  events: GameEvent[] = [];
  private rng: () => number;
  private nextRow = 24;
  private row = 0;
  private id = 0;
  private slow = 0;
  private lastLane = -10;
  constructor(seed: number) { this.seed = seed >>> 0; this.rng = seeded(this.seed); this.populate(); }
  dispatch(action: Action): boolean {
    const s = this.state;
    if (s.over || this.inputs.length >= 12000) return false;
    if (action === 'left' || action === 'right') {
      if (s.tick - this.lastLane < 6) return false;
      const lane = clamp(s.lane + (action === 'left' ? -1 : 1), -1, 1);
      if (lane === s.lane) return false;
      s.lane = lane; this.lastLane = s.tick;
    } else if (action === 'jump') {
      if (s.jump > 0 || s.duck > 0) return false;
      s.jump = 0.85;
    } else if (action === 'duck') {
      if (s.jump > 0 || s.duck > 0) return false;
      s.duck = 0.76;
    } else return false;
    this.inputs.push({ tick: s.tick, action });
    return true;
  }
  private add(kind: Kind, lane: number, distance: number) {
    this.entities.push({ id: this.id++, kind, lane, distance, handled: false });
  }
  private populate() {
    while (this.nextRow < this.state.distance + 145) {
      const d = this.nextRow, safe = Math.floor(this.rng() * 3) - 1;
      // Every row ALWAYS has a completely open lane. Difficulty never removes the escape route.
      for (const lane of [-1, 0, 1]) {
        if (lane === safe) continue;
        const roll = this.rng();
        const kind: Kind = d > 200 && roll > 0.73 ? 'van' : d > 80 && roll > 0.45 ? 'gate' : 'barrier';
        this.add(kind, lane, d);
      }
      for (let c = 0; c < 4; c++) this.add('coin', safe, d - 5 + c * 1.5);
      if (this.row % 10 === 6) this.add('battery', safe, d + 2.5);
      if (this.row % 17 === 10) this.add('magnet', safe, d + 2.5);
      this.row++;
      this.nextRow += Math.max(8.4, 13.5 - d / 400) + this.rng() * 2.5;
    }
  }
  step() {
    const s = this.state;
    this.events = [];
    if (s.over) return;
    s.tick++;
    this.slow = Math.max(0, this.slow - DT);
    s.invincible = Math.max(0, s.invincible - DT);
    s.jump = Math.max(0, s.jump - DT);
    s.duck = Math.max(0, s.duck - DT);
    s.magnet = Math.max(0, s.magnet - DT);
    s.x += (s.lane - s.x) * Math.min(1, DT * 17);
    const target = Math.min(20, 11 + s.distance / 60) / 3.6 * (this.slow > 0 ? 0.48 : 1);
    s.speed += (target - s.speed) * DT * 2.8;
    s.distance += s.speed * DT;
    s.level = 1 + Math.floor(s.distance / 250);
    s.battery = Math.max(0, s.battery - DT * 0.35);
    s.pressure = Math.min(1, s.pressure + DT * 0.003);
    const h = jumpHeight(s);
    for (const e of this.entities) {
      if (e.handled) continue;
      const ahead = e.distance - s.distance;
      const pickup = e.kind === 'coin' || e.kind === 'battery' || e.kind === 'magnet';
      const near = Math.abs(s.x - e.lane) < (pickup ? (s.magnet > 0 ? 2.1 : 0.42) : 0.38);
      if (ahead < 0.68 && ahead > -0.65 && near) {
        if (pickup) {
          e.handled = true;
          if (e.kind === 'coin') { s.coins++; s.pressure = Math.max(0.06, s.pressure - 0.003); }
          if (e.kind === 'battery') s.battery = Math.min(100, s.battery + 22);
          if (e.kind === 'magnet') s.magnet = 8;
          this.events.push({ type: e.kind as 'coin' | 'battery' | 'magnet' });
        } else {
          const avoided = (e.kind === 'barrier' && h > 0.38) || (e.kind === 'gate' && s.duck > 0);
          if (!avoided && s.invincible <= 0) {
            e.handled = true; s.hits++; s.streak = 0;
            s.pressure = Math.min(1, s.pressure + 0.37); s.battery = Math.max(0, s.battery - 8);
            s.invincible = 1.35; this.slow = 1.4; this.events.push({ type: 'hit' });
          }
        }
      }
      if (!pickup && ahead < -0.7 && !e.handled) {
        e.handled = true; s.cleared++; s.streak++;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        s.pressure = Math.max(0.06, s.pressure - 0.012);
        this.events.push({ type: 'clear' });
      }
      if (pickup && ahead < -1) e.handled = true;
    }
    this.entities = this.entities.filter(e => e.distance > s.distance - 4);
    this.populate();
    s.score = Math.floor(s.distance * 10) + s.coins * 25 + s.cleared * 15;
    if (s.pressure >= 1 || s.battery <= 0 || s.tick >= MAX_TICKS) {
      s.over = true; s.reason = s.pressure >= 1 ? 'static' : s.battery <= 0 ? 'battery' : 'complete';
      this.events.push({ type: 'end' });
    }
  }
}
export function replay(seed: number, inputs: Input[], ticks: number) {
  if (!Number.isInteger(ticks) || ticks < 1 || ticks > MAX_TICKS || inputs.length > 12000) throw new Error('Invalid duration');
  const engine = new FlowEngine(seed);
  let i = 0, previous = -1;
  for (const input of inputs) {
    if (!Number.isInteger(input.tick) || input.tick < previous || input.tick < 0 || input.tick >= ticks ||
      !['left', 'right', 'jump', 'duck'].includes(input.action)) throw new Error('Invalid input');
    previous = input.tick;
  }
  for (let tick = 0; tick < ticks; tick++) {
    while (i < inputs.length && inputs[i].tick === tick) {
      if (!engine.dispatch(inputs[i++].action)) throw new Error('Impossible input');
    }
    if (engine.state.over) throw new Error('Run already ended');
    engine.step();
  }
  if (i !== inputs.length) throw new Error('Unconsumed input');
  return engine.state;
}
